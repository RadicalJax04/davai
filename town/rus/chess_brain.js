// Thinks about chess moves in a thread of its own, so the game does not stutter.
import { Game, think } from './chess_rules.js';
onmessage = ({ data: { id, log, level } }) => { const m = think(Game.from(log), level); postMessage({ id, move: m || null }); };
