// Keeps the graphics card under the limit Jax set: never more than 60 percent. Aims lower, so there is room for a spike.
//   own  = the card time our pictures take, measured on the card, as a share of every second
//   all  = the whole card, from /api/gpu, once a second (watts too: a card can sit at 60 percent and still run hot)
// Steps down at once, steps up slowly, and starts low instead of finding out the hard way.
export const STEPS = [[60, 1], [50, 1], [40, 1], [40, 0.85], [30, 0.85], [30, 0.7], [30, 0.6], [24, 0.5]];
export const LIMIT = { own: 45, all: 52, watts: 65 };
export class Cap {
  constructor(size) { this.size = size; this.at = 5; this.calm = 0; this.all = null; this.watts = null; this.own = 0; this.ms = []; this.t = 0; this.quiet = 0; }
  get fps() { return STEPS[this.at][0]; }
  get scale() { return STEPS[this.at][1]; }
  /** one picture took this many ms on the card */
  drew(ms) {
    this.ms.push(ms); if (this.ms.length > 20) this.ms.shift(); const l = this.ms.slice(-3); if (l.length < 3) return;
    const now = Math.min(...l) * Math.min(this.fps, 1000 / Math.max(1, ms)) / 10; if (now > 55) this.go(this.at + (now > 80 ? 3 : 1)); // a sudden heavy scene: don't wait for the next second
  }
  go(i) { i = Math.max(0, Math.min(STEPS.length - 1, i)); if (i === this.at) return; const s = this.scale; this.at = i; this.calm = 0; this.quiet = 2; this.ms.length = 0; if (s !== this.scale) this.size(this.scale); }
  /** once a second: what the card says, and how many pictures were really drawn */
  second(card, drawn) {
    this.all = card.load ?? null; this.watts = card.watts ?? null; const mean = [...this.ms].sort((a, b) => a - b)[this.ms.length >> 1] || 0; // the middle one: a single hitch while something loads says nothing
    this.own = (mean * drawn) / 10;
    const over = Math.max(this.own / LIMIT.own, (this.all ?? 0) / LIMIT.all, (this.watts ?? 0) / LIMIT.watts);
    if (this.quiet-- > 0 && over < 1.15) return; // the numbers still show the last step
    if (over > 1) return this.go(this.at + (over > 1.3 ? 3 : over > 1.12 ? 2 : 1));
    // up only if the next step would still fit: more pictures and more pixels cost in proportion
    const up = STEPS[this.at - 1]; if (!up) return; const grow = (up[0] * up[1] ** 2) / (this.fps * this.scale ** 2);
    this.calm = over * grow < 0.88 ? this.calm + 1 : 0; if (this.calm >= (over * grow < 0.5 ? 2 : 5)) this.go(this.at - 1); // plenty of room: get sharp again soon
  }
}
