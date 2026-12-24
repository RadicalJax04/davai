// Game clock + calendar + the sun (CONTRACTS.md section 8).
// t = game minutes since Mon 2027-01-04 00:00 local (EST). The sun is computed for Pierceton, IN (41.2 N, 85.7 W).
import * as THREE from 'three';

const BASE = Date.UTC(2027, 0, 4); const LAT = 41.2 * Math.PI / 180; const LON = -85.7;
const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const pad = (n) => String(n).padStart(2, '0');
export const hm = (s) => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export class Clock {
  constructor(bus, calendar) {
    this.bus = bus; this.calendar = calendar; this.t = 360; this.speed = 1; this.pauses = new Set(); this._lastMin = null; this._lastDay = null;
    this.sun = { dir: new THREE.Vector3(0, 1, 0), elevation: 0, azimuth: 180, day: 0 };
    this.shiftMarks = [['05:45', null], ['06:00', 'floor-open'], ['07:00', 'office-open'], ['07:00', 'dock-open'], ['11:30', 'lunch'], ['14:30', 'floor-close'], ['15:00', 'dock-close'], ['15:30', 'office-close']].filter((x) => x[1]);
    this.updateSun();
  }
  get paused() { return this.pauses.size > 0; }
  pause(reason = 'user') { const was = this.paused; this.pauses.add(reason); if (!was) this.bus.emit('game:pause', { reason }); }
  resume(reason = 'user') { this.pauses.delete(reason); if (!this.paused) this.bus.emit('game:resume', { reason }); }
  setSpeed(x) { this.speed = Math.max(0, Math.min(120, x)); }
  dateObj(t = this.t) { return new Date(BASE + t * 60000); }
  date(t = this.t) { const d = this.dateObj(t); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`; }
  time(t = this.t) { const m = Math.floor(((t % 1440) + 1440) % 1440); return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`; }
  weekday(t = this.t) { return WD[this.dateObj(t).getUTCDay()]; }
  stamp(t = this.t) { return `${this.date(t)} ${this.time(t)}`; }
  minuteOfDay(t = this.t) { return ((t % 1440) + 1440) % 1440; }
  at(date, time = '00:00') { const [y, mo, d] = date.split('-').map(Number); return (Date.UTC(y, mo - 1, d) - BASE) / 60000 + hm(time); }
  isOpenDay(t = this.t) { const day = this.calendar.on(this.date(t)); if (day) return !!day.open; const w = this.weekday(t); return w !== 'Sat' && w !== 'Sun'; }
  set(t) { this.t = t; this._lastMin = Math.floor(t); this._lastDay = Math.floor(t / 1440); this.updateSun(); this.bus.emit('clock:set', { t }); }
  payload(t) { return { t, date: this.date(t), time: this.time(t), weekday: this.weekday(t) }; }
  tick(dt) {
    if (this.paused) return;
    const t0 = this.t; this.t += dt * this.speed; this.updateSun();
    if (this._lastMin == null) { this._lastMin = Math.floor(t0); this._lastDay = Math.floor(t0 / 1440); this.fireDay(); }
    const m1 = Math.floor(this.t);
    for (let m = this._lastMin + 1; m <= m1 && m - this._lastMin < 2000; m++) {
      if (Math.floor(m / 1440) !== this._lastDay) { this._lastDay = Math.floor(m / 1440); this.fireDay(m); }
      this.bus.emit('clock:minute', this.payload(m));
      if (m % 60 === 0) this.bus.emit('clock:hour', this.payload(m));
      const tm = this.time(m); for (const [s, what] of this.shiftMarks) if (s === tm && this.isOpenDay(m)) this.bus.emit('clock:shift', { t: m, what });
    }
    this._lastMin = m1;
  }
  fireDay(t = this.t) { const date = this.date(t); const day = this.calendar.on(date); this.bus.emit('clock:day', { t, date, weekday: this.weekday(t), open: day ? !!day.open : this.isOpenDay(t), holiday: day?.holiday || null }); }
  // NOAA-style low-precision solar position
  updateSun() {
    const d = this.dateObj(); const n = Math.floor((d - Date.UTC(d.getUTCFullYear(), 0, 0)) / 86400000);
    const decl = -23.44 * Math.cos((2 * Math.PI / 365) * (n + 10)) * Math.PI / 180;
    const B = 2 * Math.PI * (n - 81) / 364; const eot = 9.87 * Math.sin(2 * B) - 7.53 * Math.cos(B) - 1.5 * Math.sin(B);
    const solarMin = this.minuteOfDay() + 4 * (LON - -75) + eot; const H = (solarMin / 60 - 12) * 15 * Math.PI / 180;
    const sinEl = Math.sin(LAT) * Math.sin(decl) + Math.cos(LAT) * Math.cos(decl) * Math.cos(H); const el = Math.asin(sinEl);
    const az = Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(LAT) - Math.tan(decl) * Math.cos(LAT)) + Math.PI;
    this.sun.elevation = el * 180 / Math.PI; this.sun.azimuth = az * 180 / Math.PI;
    this.sun.dir.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)).normalize();
    this.sun.day = sstep(-6, 8, this.sun.elevation);
  }
  // shop lamps: on through the working day on open days, a low night level otherwise
  lampLevel() { const m = this.minuteOfDay(); if (!this.isOpenDay()) return 0.06; return m >= hm('05:30') && m < hm('17:00') ? 1 : 0.06; }
  toJSON() { return { t: this.t, speed: this.speed }; }
}

export class Calendar {
  constructor(seed) {
    this.days = (seed.calendar?.days || []).map((d) => ({ ...d, events: [...(d.events || [])] }));
    this.shift = { floor: ['06:00', '14:30'], office: ['07:00', '15:30'], dock: ['07:00', '15:00'] };
    this.deliveries = seed.deliveries || [];
  }
  on(date) { return this.days.find((d) => d.date === date) || null; }
  add(date, event) { let d = this.on(date); if (!d) { d = { date, weekday: null, open: true, holiday: null, events: [] }; this.days.push(d); this.days.sort((a, b) => a.date.localeCompare(b.date)); } d.events.push(event); return event; }
  upcoming(n = 5, fromDate = '0000') { const out = []; for (const d of this.days) { if (d.date < fromDate) continue; for (const e of d.events) out.push({ date: d.date, event: e }); } return out.slice(0, n); }
}
