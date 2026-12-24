// The rules of chess and a small opponent. No picture, no page: chess.js draws it, chess_brain.js thinks with it away from the game's own thread.
// Squares are 0 (a8) to 63 (h1). A piece is a letter, big for White. A move is { from, to, piece, take, promo, castle, ep }.
export const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
export const name = (s) => 'abcdefgh'[s & 7] + (8 - (s >> 3)); export const square = (n) => 'abcdefgh'.indexOf(n[0]) + (8 - n[1]) * 8;
const white = (p) => p < 'a'; const DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]]; const LINE = [[1, 0], [-1, 0], [0, 1], [0, -1]]; const JUMP = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]]; const WAYS = { b: DIAG, r: LINE, q: [...DIAG, ...LINE], k: [...DIAG, ...LINE], n: JUMP };
const VALUE = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
export class Game {
  constructor(fen = START) {
    const [b, turn, castle, ep, half] = fen.split(' '); this.b = []; for (const c of b) if (c !== '/') if (c > '0' && c < '9') for (let i = +c; i--;) this.b.push(''); else this.b.push(c);
    this.w = turn === 'w'; this.castle = castle === '-' ? '' : castle; this.ep = ep === '-' ? -1 : square(ep); this.half = Number(half) || 0; this.past = []; this.seen = [this.key()];
  }
  key() { return this.b.map((p) => p || '.').join('') + (this.w ? 'w' : 'b') + this.castle + (this.ep >= 0 && this.epCan() ? this.ep : ''); }
  epCan() { const r = this.ep + (this.w ? 8 : -8); const p = this.w ? 'P' : 'p'; const f = this.ep & 7; return (f > 0 && this.b[r - 1] === p) || (f < 7 && this.b[r + 1] === p); }
  /** is square s attacked by that side? */
  hit(s, byWhite) {
    const { b } = this; const x = s & 7; const y = s >> 3; const mine = (p, k) => p && white(p) === byWhite && p.toLowerCase() === k; const dy = byWhite ? 1 : -1;
    for (const dx of [-1, 1]) if (x + dx >= 0 && x + dx < 8 && y + dy >= 0 && y + dy < 8 && mine(b[s + dy * 8 + dx], 'p')) return true;
    for (const [dx, d] of JUMP) if (x + dx >= 0 && x + dx < 8 && y + d >= 0 && y + d < 8 && mine(b[s + d * 8 + dx], 'n')) return true;
    for (const [ways, k] of [[DIAG, 'b'], [LINE, 'r']]) for (const [dx, d] of ways) for (let i = 1; ; i++) { const X = x + dx * i; const Y = y + d * i; if (X < 0 || X > 7 || Y < 0 || Y > 7) break; const p = b[Y * 8 + X]; if (!p) continue; if (white(p) === byWhite) { const t = p.toLowerCase(); if (t === k || t === 'q' || (t === 'k' && i === 1)) return true; } break; }
    return false;
  }
  check(w = this.w) { return this.hit(this.b.indexOf(w ? 'K' : 'k'), !w); }
  /** every move the pieces can make; the king may still be left in check */
  raw(takes = false) {
    const { b, w } = this; const out = []; const add = (from, to, o) => out.push({ from, to, piece: b[from], take: b[to], ...o });
    for (let s = 0; s < 64; s++) { const p = b[s]; if (!p || white(p) !== w) continue; const x = s & 7; const y = s >> 3; const k = p.toLowerCase();
      if (k === 'p') { const d = w ? -8 : 8; const last = y === (w ? 1 : 6); const go = (to, o) => { if (last) for (const q of 'qrbn') add(s, to, { ...o, promo: w ? q.toUpperCase() : q }); else add(s, to, o); };
        if (!b[s + d]) { if (!takes || last) go(s + d); if (!takes && y === (w ? 6 : 1) && !b[s + 2 * d]) add(s, s + 2 * d); }
        for (const dx of [-1, 1]) { if (x + dx < 0 || x + dx > 7) continue; const t = s + d + dx; if (b[t] ? white(b[t]) !== w : false) go(t); else if (t === this.ep && !b[t]) add(s, t, { ep: true, take: w ? 'p' : 'P' }); } continue; }
      for (const [dx, dy] of WAYS[k]) for (let i = 1; ; i++) { const X = x + dx * i; const Y = y + dy * i; if (X < 0 || X > 7 || Y < 0 || Y > 7) break; const t = Y * 8 + X; if (b[t]) { if (white(b[t]) !== w) add(s, t); break; } if (!takes) add(s, t); if (k === 'n' || k === 'k') break; }
      if (k === 'k' && !takes && this.castle) { const r = w ? 56 : 0; if (s === r + 4 && !this.hit(s, !w)) { if (this.castle.includes(w ? 'K' : 'k') && !b[r + 5] && !b[r + 6] && !this.hit(r + 5, !w)) add(s, r + 6, { castle: 'k' }); if (this.castle.includes(w ? 'Q' : 'q') && !b[r + 1] && !b[r + 2] && !b[r + 3] && !this.hit(r + 3, !w)) add(s, r + 2, { castle: 'q' }); } }
    } return out;
  }
  moves(takes = false) { return this.raw(takes).filter((m) => { this.do(m); const bad = this.check(!this.w); this.undo(); return !bad; }); }
  do(m) {
    const { b, w } = this; this.past.push({ m, castle: this.castle, ep: this.ep, half: this.half }); b[m.to] = m.promo || m.piece; b[m.from] = ''; if (m.ep) b[m.to + (w ? 8 : -8)] = ''; if (m.castle) { const r = w ? 56 : 0; const [f, t] = m.castle === 'k' ? [r + 7, r + 5] : [r, r + 3]; b[t] = b[f]; b[f] = ''; }
    const k = m.piece.toLowerCase(); if (this.castle) for (const [s, c] of [[60, 'KQ'], [4, 'kq'], [63, 'K'], [56, 'Q'], [7, 'k'], [0, 'q']]) if (m.from === s || m.to === s) this.castle = [...this.castle].filter((q) => !c.includes(q)).join('');
    this.ep = k === 'p' && Math.abs(m.to - m.from) === 16 ? (m.to + m.from) / 2 : -1; this.half = k === 'p' || m.take ? 0 : this.half + 1; this.w = !w;
  }
  undo() { const { m, castle, ep, half } = this.past.pop(); this.w = !this.w; const { b, w } = this; b[m.from] = m.piece; b[m.to] = m.ep ? '' : m.take; if (m.ep) b[m.to + (w ? 8 : -8)] = m.take; if (m.castle) { const r = w ? 56 : 0; const [f, t] = m.castle === 'k' ? [r + 7, r + 5] : [r, r + 3]; b[f] = b[t]; b[t] = ''; } Object.assign(this, { castle, ep, half }); }
  /** a real move on the board: it also counts for threefold repetition */
  play(m) { this.do(m); this.seen.push(this.key()); } back() { this.undo(); this.seen.pop(); }
  find(from, to, promo = 'q') { return this.moves().find((m) => m.from === from && m.to === to && (!m.promo || m.promo.toLowerCase() === promo)); }
  /** null while it goes on, else 'mate', 'stalemate', 'fifty', 'three' or 'few' */
  over() {
    if (!this.moves().length) return this.check() ? 'mate' : 'stalemate'; if (this.half >= 100) return 'fifty'; const k = this.seen.at(-1); if (this.seen.filter((x) => x === k).length > 2) return 'three';
    const left = this.b.map((p, i) => [p.toLowerCase(), i]).filter(([p]) => p && p !== 'k'); if (!left.length || (left.length === 1 && 'nb'.includes(left[0][0])) || (left.every(([p]) => p === 'b') && new Set(left.map(([, i]) => ((i >> 3) + i) & 1)).size === 1)) return 'few'; return null;
  }
  get log() { return this.past.map(({ m }) => name(m.from) + name(m.to) + (m.promo || '').toLowerCase()); }
  static from(log) { const g = new Game(); for (const t of log) { const m = g.find(square(t.slice(0, 2)), square(t.slice(2, 4)), t[4]); if (!m) break; g.play(m); } return g; }
}
// ---------- thinking ----------
const near = (s) => 3.5 - Math.max(Math.abs((s & 7) - 3.5), Math.abs((s >> 3) - 3.5));
/** how good it looks for whoever moves next, in hundredths of a pawn */
function worth(g) {
  let v = 0; let heavy = 0; const kings = []; for (let s = 0; s < 64; s++) { const p = g.b[s]; if (!p) continue; const w = white(p); const k = p.toLowerCase(); const up = w ? 7 - (s >> 3) : s >> 3; let a = VALUE[k]; const c = near(s); if (k === 'k') { kings.push([w, s, up, c]); continue; } if (k !== 'p') heavy += a;
    if (k === 'p') a += up * up * 1.5 + (c >= 2 ? 14 * (c - 1) : 0); else if (k === 'n') a += c * 14 - (up ? 0 : 14); else if (k === 'b') a += c * 7 - (up ? 0 : 12); else if (k === 'r') a += up === 6 ? 18 : 0; else a += c * 2; v += w ? a : -a; }
  for (const [w, s, up, c] of kings) { const a = heavy > 2600 ? (up ? -28 * up : (s & 7) > 5 || (s & 7) < 3 ? 26 : 0) : c * 13; v += w ? a : -a; } return g.w ? v : -v;
}
const order = (l) => l.sort((a, b) => (b.take ? VALUE[b.take.toLowerCase()] * 10 - VALUE[b.piece.toLowerCase()] : 0) + (b.promo ? 8000 : 0) - (a.take ? VALUE[a.take.toLowerCase()] * 10 - VALUE[a.piece.toLowerCase()] : 0) - (a.promo ? 8000 : 0));
class Late extends Error {}
function search(g, depth, a, b, ply, end) {
  if (g.half >= 100) return 0; if (performance.now() > end) throw new Late(); const inCheck = g.check(); if (inCheck && ply < 8) depth = Math.max(depth, 1); const calm = depth <= 0; if (calm) { const v = worth(g); if (v >= b || ply > 12) return v; if (v > a) a = v; }
  let any = false; for (const m of order(g.raw(calm))) { g.do(m); if (g.check(!g.w)) { g.undo(); continue; } any = true; let v; try { v = -search(g, depth - 1, -b, -a, ply + 1, end); } finally { g.undo(); } if (v > a) { a = v; if (a >= b) return a; } }
  return any || calm ? a : inCheck ? ply - 30000 : 0;
}
/** level: { depth, slip }: slip is how far off their judgement can be, in hundredths of a pawn */
export function think(g, { depth = 2, slip = 0 }, rnd = Math.random, ms = 1500) {
  let list = order(g.moves()).map((m) => ({ m, v: 0 })); const end = performance.now() + ms;
  for (let d = 1; d <= depth; d++) { const now = []; try { let top = -1e9; for (const { m } of list) { g.play(m); let v; try { const k = g.seen.at(-1); v = g.seen.filter((x) => x === k).length > 2 ? 0 : -search(g, d - 1, -1e9, slip ? 1e9 : -(top - 1), 1, d === 1 ? Infinity : end); } finally { g.back(); } top = Math.max(top, v); now.push({ m, v }); } } catch (e) { if (!(e instanceof Late)) throw e; break; } list = now.sort((x, y) => y.v - x.v); }
  if (!slip) return list[0]?.m; return list.map((x) => ({ m: x.m, v: x.v + (x.v > 20000 ? 0 : (rnd() + rnd() - 1) * slip) })).sort((x, y) => y.v - x.v)[0]?.m;
}
