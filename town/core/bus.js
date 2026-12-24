// Event bus (CONTRACTS.md section 2). Synchronous; handler errors are caught and logged.
export class Bus {
  constructor() { this.h = new Map(); this.trace = false; }
  on(name, fn) { if (!this.h.has(name)) this.h.set(name, new Set()); this.h.get(name).add(fn); return () => this.off(name, fn); }
  once(name, fn) { const off = this.on(name, (p, n) => { off(); fn(p, n); }); return off; }
  off(name, fn) { this.h.get(name)?.delete(fn); }
  emit(name, payload = {}) {
    if (this.trace) console.debug('[bus]', name, payload);
    for (const fn of [...(this.h.get(name) || [])]) { try { fn(payload, name); } catch (e) { console.error(`[bus] ${name} handler failed`, e); } }
    for (const fn of [...(this.h.get('*') || [])]) { try { fn(name, payload); } catch (e) { console.error('[bus] * handler failed', e); } }
  }
}
