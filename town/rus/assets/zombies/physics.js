// What the house game's bodies need from its physics: only the falling bodies are simulated here.
import RAPIER from './rapier.js';
export { RAPIER };
export const DT = 1 / 120;
const g = (m, f) => ((m << 16) | f) >>> 0;
export const G = { STATIC: g(1, 2), RAGDOLL: g(2, 3), FIXED: 0 };
