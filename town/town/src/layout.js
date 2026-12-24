// Town layout: the ONE source for roads, sidewalks, buildings, lots and props outside Fennimore's property.
// Plain data + pure functions (no three.js) so tools/gen_roads.mjs can run it in Node to write data/roads.json.
// Game world coordinates (CONTRACTS.md): metres, x = east, z = south, ground y = GROUND (-0.15). Yaw 0 = facing -z.
// Fictional town slice of Pierceton, Indiana. The shop property (core) is x -40..40, z -27.5..42.

export const GROUND = -0.15;
export const BOUNDS = { x0: -200, z0: -200, x1: 200, z1: 200 };
export const PROPERTY = { x0: -40, z0: -27.5, x1: 40, z1: 42 }; // core owns everything inside
export const MPH = 0.44704;

// ---------------- road network ----------------
// nodes: intersections, ends, driveways, rail crossings. ctl = intersection control for vehicles:
//   'signal' (see SIGNALS), 'stop:<edgeIds>' = those approaches stop, 'allstop', 'rail' (crossing), 'end' (map edge)
export const NODES = [
  { id: 'T_W', x: -200, z: -32, ctl: 'end' },
  { id: 'T_ELM', x: -100, z: -32, ctl: 'stop', stopFrom: ['elm_s'] },
  { id: 'T_LOT', x: -4, z: -32, ctl: 'stop', stopFrom: ['drv_lot'] },
  { id: 'T_EAST', x: 13, z: -32, ctl: 'stop', stopFrom: ['drv_east'] },
  { id: 'T_MILL', x: 60, z: -32, ctl: 'stop', stopFrom: ['mill_n'] },
  { id: 'T_HWY', x: 110, z: -32, ctl: 'signal' },
  { id: 'T_E', x: 200, z: -32, ctl: 'end' },
  { id: 'H_N', x: 110, z: -200, ctl: 'end' },
  { id: 'H_CH', x: 110, z: -110, ctl: 'stop', stopFrom: ['church_e'] },
  { id: 'H_DEP', x: 110, z: 40, ctl: 'stop', stopFrom: ['depot'] },
  { id: 'H_RAIL', x: 110, z: 95, ctl: 'rail' },
  { id: 'H_S', x: 110, z: 200, ctl: 'end' },
  { id: 'E_N', x: -100, z: -200, ctl: 'end' },
  { id: 'E_CH', x: -100, z: -110, ctl: 'allstop' },
  { id: 'M_DEP', x: 60, z: 40, ctl: 'stop', stopFrom: ['depot'] },
  { id: 'M_RAIL', x: 60, z: 95, ctl: 'rail' },
  { id: 'M_END', x: 60, z: 132, ctl: 'end' },
  { id: 'P_LOT', x: -4, z: -24, ctl: 'end', property: true },   // hands over to the core lot (events routes use it)
  { id: 'P_EAST', x: 13, z: -24, ctl: 'end', property: true },  // the truck drive along the east side of the shop
];

// width = paved width (m); lanes = total lanes (1 each way); lane centres are +-laneOff from the centreline,
// traffic keeps RIGHT. speed in m/s. parkingLane: parallel parking allowed on both shoulders.
const R = (id, a, b, name, cls, width, mph, o = {}) => ({ id, a, b, name, cls, width, lanes: 2, laneOff: o.laneOff ?? (width >= 10 ? 1.8 : 1.7), speed: +(mph * MPH).toFixed(2), mph, ...o });
export const EDGES = [
  R('tam_w2', 'T_W', 'T_ELM', 'Tamworth Rd', 'county', 8, 45),
  R('tam_w1', 'T_ELM', 'T_LOT', 'Tamworth Rd', 'county', 8, 40),
  R('tam_shop', 'T_LOT', 'T_EAST', 'Tamworth Rd', 'county', 8, 40),
  R('tam_e1', 'T_EAST', 'T_MILL', 'Tamworth Rd', 'county', 8, 40),
  R('tam_town', 'T_MILL', 'T_HWY', 'Tamworth Rd', 'county', 8, 30),
  R('tam_e2', 'T_HWY', 'T_E', 'Tamworth Rd', 'county', 8, 45),
  R('hwy_n2', 'H_N', 'H_CH', 'Marlow Pike (SR 213)', 'state', 10.8, 55),
  R('hwy_n1', 'H_CH', 'T_HWY', 'Marlow Pike (SR 213)', 'state', 10.8, 35, { parkingLane: true }),
  R('hwy_s1', 'T_HWY', 'H_DEP', 'Marlow Pike (SR 213)', 'state', 10.8, 35),
  R('hwy_s2', 'H_DEP', 'H_RAIL', 'Marlow Pike (SR 213)', 'state', 10.8, 35),
  R('hwy_s3', 'H_RAIL', 'H_S', 'Marlow Pike (SR 213)', 'state', 10.8, 55),
  R('elm_n', 'E_N', 'E_CH', 'Elm St', 'local', 10, 25, { parkingLane: true }),
  R('elm_s', 'E_CH', 'T_ELM', 'Elm St', 'local', 10, 25, { parkingLane: true }),
  R('church_e', 'E_CH', 'H_CH', 'Church St', 'local', 10, 25, { parkingLane: true }),
  R('mill_n', 'T_MILL', 'M_DEP', 'Mill St', 'local', 8, 30),
  R('mill_s', 'M_DEP', 'M_RAIL', 'Mill St', 'local', 8, 25),
  R('mill_end', 'M_RAIL', 'M_END', 'Mill St', 'local', 8, 20),
  R('depot', 'M_DEP', 'H_DEP', 'Depot St', 'local', 8, 25),
  R('drv_lot', 'T_LOT', 'P_LOT', 'Fennimore lot drive', 'drive', 7, 10),
  R('drv_east', 'T_EAST', 'P_EAST', 'Fennimore truck drive', 'drive', 7, 10),
];

// traffic signal at Tamworth x Marlow Pike: span-wire heads. Phases in REAL seconds (vehicles run in real time).
export const SIGNALS = [{ node: 'T_HWY', phases: [
  { ns: 'green', ew: 'red', s: 26 }, { ns: 'yellow', ew: 'red', s: 4 }, { ns: 'red', ew: 'red', s: 2 },
  { ns: 'red', ew: 'green', s: 20 }, { ns: 'red', ew: 'yellow', s: 4 }, { ns: 'red', ew: 'red', s: 2 }],
  ns: ['hwy_n1', 'hwy_s1'], ew: ['tam_town', 'tam_e2'], nightFlash: { from: '23:30', to: '05:00', ns: 'yellow', ew: 'red' } }];

// ---------------- rail ----------------
export const RAIL = {
  z: 95, x0: -330, x1: 330, name: 'Lakeshore & Wabash Railway (single track)',
  siding: { z: 101, x0: 26, x1: 100, from: 14 },   // stub-ended grain elevator siding south of the main (turnout at x = from)
  crossings: [{ id: 'X_MILL', node: 'M_RAIL', x: 60, z: 95, road: 'mill_s/mill_end', width: 8 }, { id: 'X_HWY', node: 'H_RAIL', x: 110, z: 95, road: 'hwy_s2/hwy_s3', width: 10.8 }],
  // freight trains by GAME time (they then move in real time at speedMs). dir +1 = eastbound (+x)
  schedule: [{ at: '04:40', dir: 1, cars: 38 }, { at: '08:15', dir: -1, cars: 52 }, { at: '11:35', dir: 1, cars: 30 }, { at: '15:05', dir: -1, cars: 46 },
    { at: '18:20', dir: 1, cars: 60 }, { at: '21:50', dir: -1, cars: 34 }],
  speedMs: 13.4, warnSeconds: 22, clearSeconds: 4,
};

// ---------------- buildings ----------------
// rect [x0, z0, x1, z1], h = wall height; door: face 'n'|'s'|'e'|'w' + 'at' (x for n/s, z for e/w), w = opening width.
// enterable: the places module builds the interior (shell has a door opening + an empty floor). sign: text on the facade.
export const BUILDINGS = [
  { id: 'lakeview_diner', name: 'Кофе́йня', kind: 'diner', rect: [84, -58, 100, -44], h: 4.2, style: 'diner', door: { face: 'e', at: -50, w: 1.8 }, enterable: true, sign: 'КОФЕЙНЯ', hours: ['05:30', '21:00'] },
  { id: 'pantry_plus', name: 'Проду́кты', kind: 'gas', rect: [128, -72, 146, -60], h: 4.4, style: 'store', door: { face: 's', at: 134, w: 2.0 }, enterable: true, sign: 'ПРОДУКТЫ 24', hours: ['00:00', '24:00'], canopy: { x: 133, z: -47, w: 16, d: 9, h: 4.8 } },
  { id: 'lakeland_bank', name: 'Сберка́сса', kind: 'bank', rect: [86, -94, 100, -78], h: 5.0, style: 'bank', door: { face: 'e', at: -86, w: 1.8 }, enterable: true, sign: 'СБЕРКАССА', hours: ['09:00', '17:00'] },
  { id: 'post_office', name: 'Твой дом', kind: 'post', rect: [86, -136, 100, -120], h: 4.4, style: 'brick', door: { face: 'e', at: -128, w: 1.8 }, enterable: true, sign: 'ДОМ 5, ПОДЪЕЗД 1', hours: ['08:30', '16:30'] },
  { id: 'weller_hardware', name: 'Хозтова́ры', kind: 'hardware', rect: [120, -102, 142, -80], h: 5.2, style: 'brick2', door: { face: 'w', at: -91, w: 2.0 }, enterable: true, sign: 'ХОЗТОВАРЫ', hours: ['07:30', '18:00'] },
  { id: 'rusty_plow', name: 'Рю́мочная', kind: 'bar', rect: [120, -136, 134, -120], h: 4.2, style: 'bar', door: { face: 'w', at: -128, w: 1.6 }, enterable: true, sign: 'РЮМОЧНАЯ', hours: ['11:00', '02:00'] },
  { id: 'community_church', name: 'Храм', kind: 'church', rect: [-88, -142, -70, -120], h: 6.0, style: 'church', door: { face: 's', at: -79, w: 2.2 }, enterable: true, sign: 'ХРАМ', steeple: true, hours: ['08:00', '12:30'] },
  { id: 'kessler_machine', name: 'Кача́лка', kind: 'gym', rect: [70, -14, 88, 2], h: 4.4, style: 'store', door: { face: 'n', at: 79, w: 1.8 }, enterable: true, sign: 'КАЧАЛКА', hours: ['06:00', '23:00'] },
  { id: 'pelmennaya', name: 'Пельме́нная', kind: 'food', rect: [122, -22, 138, -6], h: 4.2, style: 'brick', door: { face: 'w', at: -14, w: 1.8 }, enterable: true, sign: 'ПЕЛЬМЕННАЯ', hours: ['08:00', '23:00'] },
  { id: 'bontrager_welding', name: 'Шиномонта́ж', kind: 'industrial', rect: [-104, -12, -82, 6], h: 6.0, style: 'tin', door: { face: 'n', at: -100, w: 1.1 }, enterable: true, sign: 'ШИНОМОНТАЖ', hours: ['07:00', '17:00'], rollups: [{ face: 'n', at: -90, w: 4.4, h: 4.4 }] },
  { id: 'grain_office', name: 'Элева́тор', kind: 'grain', rect: [64, 112, 74, 120], h: 3.2, style: 'tin', door: { face: 'w', at: 116, w: 1.0 }, enterable: true, sign: 'ЭЛЕВАТОР', hours: ['07:00', '16:00'] },
];
// the grain elevator itself (not enterable): concrete silos + headhouse + steel bins, next to the siding
export const ELEVATOR = { silos: [[80, 110], [88, 110], [80, 118], [88, 118]], siloR: 4.0, siloH: 30, headhouse: { x: 96, z: 114, w: 7, d: 9, h: 40 }, bins: [[80, 132, 7.5, 14], [97, 132, 7.5, 14]] };

// houses: x, z = centre; face = the street side ('n','s','e','w'); type 0..2; lit window schedule is randomised from the id
const H = [];
const house = (x, z, face, type) => H.push({ id: `house_${H.length + 1}`, x, z, face, type });
for (const z of [-48, -62, -76, -90, -128, -142, -156, -170]) house(-116, z, 'e', (H.length) % 3);   // Elm St, west side
for (const z of [-48, -62, -76, -90, -156, -170]) house(-84, z, 'w', (H.length + 1) % 3);           // Elm St, east side
for (const x of [-50, -34, -18, -2, 14, 30, 46, 62]) house(x, -124, 's', (H.length + 2) % 3);      // Church St, north side
for (const x of [2, 18, 34, 50]) house(x, -96, 'n', H.length % 3);                              // Church St, south side
for (const x of [10, 26, 42]) house(x, -50, 's', (H.length + 1) % 3);                               // Tamworth Rd, north side (across from the shop)
export const HOUSES = H;
export const HOUSE = { w: 14, d: 11.2, h: 14 }; // w along the street

// park with a frozen pond
export const PARK = { id: 'millpond_park', name: 'Millpond Park', rect: [-70, -100, -10, -46], pond: { x: -40, z: -72, rx: 15, rz: 9 } };

// parking lots: rect + stall rows (stalls are generated). aisle 'x' = stalls in rows along x (cars face +-z)
export const LOTS = [
  { id: 'lot_diner', place: 'lakeview_diner', rect: [68, -60, 83, -40], rows: [{ x0: 69, x1: 82, z: -57, ry: 0 }, { x0: 69, x1: 82, z: -45.5, ry: Math.PI }] },
  { id: 'lot_gas', place: 'pantry_plus', rect: [118, -76, 150, -38], rows: [{ x0: 138, x1: 146, z: -56.8, ry: 0 }] },
  { id: 'lot_bank', place: 'lakeland_bank', rect: [72, -103, 85, -76], rows: [{ x0: 73, x1: 84, z: -93, ry: 0 }, { x0: 71, x1: 84, z: -79, ry: Math.PI }] },
  { id: 'lot_post', place: 'post_office', rect: [72, -138, 85, -118], rows: [{ x0: 73, x1: 84, z: -135, ry: 0 }, { x0: 73, x1: 84, z: -121, ry: Math.PI }] },
  { id: 'lot_hardware_drive', place: 'weller_hardware', rect: [118, -79, 160, -73], rows: [] },
  { id: 'lot_hardware', place: 'weller_hardware', rect: [143, -104, 160, -73], rows: [{ z0: -102, z1: -80, x: 157, ry: -Math.PI / 2 }] },
  { id: 'lot_bar_drive', place: 'rusty_plow', rect: [118, -143, 150, -138], rows: [] },
  { id: 'lot_bar', place: 'rusty_plow', rect: [135, -143, 150, -118], rows: [{ z0: -136, z1: -120, x: 147, ry: -Math.PI / 2 }] },
  { id: 'lot_church', place: 'community_church', rect: [-68, -146, -56, -118], rows: [{ z0: -144, z1: -120, x: -59, ry: -Math.PI / 2 }] },
  { id: 'lot_kessler', place: 'kessler_machine', rect: [66, -24, 102, -15], rows: [{ x0: 67, x1: 86, z: -17.5, ry: Math.PI }] },
  { id: 'lot_bontrager', place: 'bontrager_welding', rect: [-108, -24, -78, -13], rows: [{ x0: -107, x1: -98, z: -15.5, ry: Math.PI }] },
  { id: 'lot_grain', place: 'grain_office', rect: [64, 104, 104, 140], rows: [{ z0: 122, z1: 130, x: 66.5, ry: Math.PI / 2 }] },
];
// lot driveways onto the road (curb cuts): [lotId, x, z] points on the road edge
export const CURB_CUTS = [
  ['lot_diner', 76, -36], ['lot_gas', 124, -36], ['lot_gas', 116, -48], ['lot_gas', 116, -66], ['lot_bank', 78, -106], ['lot_post', 78, -114], ['lot_hardware_drive', 116, -76],
  ['lot_bar_drive', 116, -140.5], ['lot_church', -62, -114], ['lot_kessler', 80, -28], ['lot_kessler', 95, -28], ['lot_bontrager', -93, -28], ['lot_grain', 64, 128],
];
// street parking (parallel) along parkingLane edges: generated in tools/gen_roads.mjs

// ---------------- sidewalks (pedestrian graph) ----------------
// polylines; gen_roads.mjs splits them into nodes every <=20 m, joins shared points, adds crosswalks + entrance spurs.
export const WALKS = [
  { id: 'tam_n', w: 1.6, pts: [[-106.1, -38.6], [-93.9, -38.6], [103.4, -38.6], [116.6, -38.6], [150, -38.6]] },   // Tamworth north side
  { id: 'tam_s', w: 1.6, pts: [[40, -25.6], [103.4, -25.6], [116.6, -25.6], [140, -25.6]] },                           // Tamworth south side (town)
  { id: 'hwy_w', w: 2.4, pts: [[103.4, -140], [103.4, -116.1], [103.4, -103.9], [103.4, -38.6]] },                     // downtown, west side
  { id: 'hwy_e', w: 2.4, pts: [[116.6, -140], [116.6, -116.1], [116.6, -103.9], [116.6, -38.6]] },                     // downtown, east side
  { id: 'hwy_se', w: 1.6, pts: [[116.6, -25.6], [116.6, 34]] },                                                         // south of Tamworth, east side
  { id: 'hwy_sw', w: 1.6, pts: [[103.4, -25.6], [103.4, 34]] },
  { id: 'elm_w', w: 1.4, pts: [[-106.1, -180], [-106.1, -116.1], [-106.1, -103.9], [-106.1, -38.6]] },
  { id: 'elm_e', w: 1.4, pts: [[-93.9, -180], [-93.9, -116.1], [-93.9, -103.9], [-93.9, -38.6]] },
  { id: 'church_n', w: 1.4, pts: [[-93.9, -116.1], [103.4, -116.1]] },
  { id: 'church_s', w: 1.4, pts: [[-93.9, -103.9], [103.4, -103.9]] },
  // park paths: around the pond and across to the sidewalks
  { id: 'park_loop', w: 2.0, path: 'gravel', pts: [[-58, -72], [-52, -84], [-40, -87], [-28, -84], [-22, -72], [-28, -60], [-40, -57], [-52, -60], [-58, -72]] },
  { id: 'park_in_s', w: 2.0, path: 'gravel', pts: [[-40, -38.6], [-40, -50], [-40, -57]] },
  { id: 'park_in_n', w: 2.0, path: 'gravel', pts: [[-40, -103.9], [-40, -94], [-40, -87]] },
  { id: 'park_in_w', w: 2.0, path: 'gravel', pts: [[-93.9, -72], [-66, -72], [-58, -72]] },
];
// crosswalks (pedestrians cross the road here; vehicles yield). Each joins two sidewalk points.
export const CROSSWALKS = [
  [[103.4, -38.6], [116.6, -38.6]], [[103.4, -25.6], [116.6, -25.6]], [[103.4, -38.6], [103.4, -25.6]], [[116.6, -38.6], [116.6, -25.6]], // T_HWY, 4 legs
  [[103.4, -116.1], [116.6, -116.1]], [[103.4, -103.9], [116.6, -103.9]], [[103.4, -116.1], [103.4, -103.9]],                                   // H_CH
  [[-106.1, -116.1], [-93.9, -116.1]], [[-106.1, -103.9], [-93.9, -103.9]], [[-106.1, -116.1], [-106.1, -103.9]], [[-93.9, -116.1], [-93.9, -103.9]], // E_CH
  [[-106.1, -38.6], [-93.9, -38.6]],                                                                                                             // T_ELM
  [[2, -38.6], [2, -26.5]],                                                                                                                      // across to the shop
  [[60, -38.6], [60, -25.6]], [[40, -38.6], [40, -25.6]],                                                                                        // Mill St / east of the shop
];
// hand-over points to the core's own nav grid (G.world.path works inside the property)
export const PROPERTY_LINKS = [{ id: 'shop_walk', x: 2, z: -26.5, note: 'G.world.path() from here reaches the shop main door (0.5, -10.2)' }];

// ---------------- street furniture ----------------
// utility poles along Tamworth (north lawn, z = -37) continue the core's 5 poles (x = -44 .. 44, every 22 m)
export function utilityPoles() {
  const out = [];
  for (let k = -7; k <= 11; k++) { const x = -44 + 22 * k; const core = x >= -44 && x <= 44; if (Math.abs(x - 110) < 8 || Math.abs(x + 100) < 6) continue; out.push({ x, z: -37, line: 'tam', core }); }
  for (let z = -196; z <= 196; z += 30) { if (Math.abs(z + 32) < 8 || Math.abs(z - 95) < 8 || Math.abs(z + 110) < 7 || Math.abs(z - 40) < 7) continue; out.push({ x: 118.6, z, line: 'hwy' }); }
  for (let z = -190; z <= -40; z += 30) { if (Math.abs(z + 110) < 7) continue; out.push({ x: -108.6, z, line: 'elm' }); }
  for (let z = -22; z <= 128; z += 30) { if (Math.abs(z - 95) < 7 || Math.abs(z - 40) < 7) continue; out.push({ x: 64.6, z, line: 'mill' }); }
  return out;
}
// cobra-head street lights: on poles (town stretch) + at intersections
export function streetLights() {
  const L = [];
  for (const p of utilityPoles()) {
    if (p.line === 'tam' && ((p.x >= 44 && p.x <= 200) || (p.x >= -110 && p.x <= -60))) L.push({ x: p.x, z: p.z, armTo: [p.x, -33.5] });
    if (p.line === 'tam' && p.core && p.x === 0) L.push({ x: p.x, z: p.z, armTo: [p.x, -33.5] });
    if (p.line === 'hwy' && p.z >= -160 && p.z <= 60) L.push({ x: p.x, z: p.z, armTo: [112.5, p.z] });
    if (p.line === 'elm' && (p.z % 60 === -10 || p.z === -70 || p.z === -130 || p.z === -190)) L.push({ x: p.x, z: p.z, armTo: [-101.5, p.z] });
    if (p.line === 'mill') L.push({ x: p.x, z: p.z, armTo: [61.5, p.z] });
  }
  for (const [x, z, ax, az] of [[-93.5, -116.5, -98, -112], [-15, -116.5, -15, -111.5], [40, -103.5, 40, -108.5], [-60, -103.5, -60, -108.5], [104, 32, 108, 36], [56, 44, 58.5, 42]]) L.push({ x, z, armTo: [ax, az] });
  return L;
}
// street-name signs + stop signs at intersections: [x, z, names[], stop?, yaw of the stop sign face]
export const STREET_SIGNS = [
  { x: -94, z: -37.5, names: ['Tamworth Rd', 'Elm St'] }, { x: -94, z: -26.5, stop: true, yaw: Math.PI, names: [] },
  { x: 104, z: -37.5, names: ['Tamworth Rd', 'Marlow Pike'] }, { x: 116, z: -26.5, names: ['Tamworth Rd', 'SR 213'] },
  { x: -94.5, z: -104.5, names: ['Church St', 'Elm St'], stop: true, yaw: -Math.PI / 2 }, { x: -105.5, z: -115.5, stop: true, yaw: Math.PI / 2, names: [] },
  { x: -105.5, z: -104.5, stop: true, yaw: Math.PI, names: [] }, { x: -94.5, z: -115.5, stop: true, yaw: 0, names: [] },
  { x: 104.5, z: -104.5, names: ['Church St', 'Marlow Pike'], stop: true, yaw: -Math.PI / 2 },
  { x: 54.5, z: -26.5, names: ['Mill St', 'Tamworth Rd'], stop: true, yaw: Math.PI },
  { x: 104.5, z: 45.5, names: ['Depot St', 'Marlow Pike'], stop: true, yaw: -Math.PI / 2 }, { x: 65.5, z: 34.5, names: ['Depot St', 'Mill St'], stop: true, yaw: Math.PI / 2 },
  { x: -9.5, z: -27.8, stop: true, yaw: Math.PI, names: [] }, { x: 18, z: -27.8, stop: true, yaw: Math.PI, names: [] },
];
// pure helpers shared by runtime + generator
export const nodeById = (id) => NODES.find((n) => n.id === id);
export function edgeGeom(e) {
  const a = nodeById(e.a); const b = nodeById(e.b); const dx = b.x - a.x; const dz = b.z - a.z; const len = Math.hypot(dx, dz);
  return { a, b, len, dx: dx / len, dz: dz / len, nx: -dz / len, nz: dx / len };
}
export function houseRect(h) { const w = HOUSE.w; const d = HOUSE.d; return h.face === 'n' || h.face === 's' ? [h.x - w / 2, h.z - d / 2, h.x + w / 2, h.z + d / 2] : [h.x - d / 2, h.z - w / 2, h.x + d / 2, h.z + w / 2]; }
export function doorPoint(rect, face, at) { const [x0, z0, x1, z1] = rect; return face === 'n' ? { x: at, z: z0, yaw: 0 } : face === 's' ? { x: at, z: z1, yaw: Math.PI } : face === 'e' ? { x: x1, z: at, yaw: -Math.PI / 2 } : { x: x0, z: at, yaw: Math.PI / 2 }; }
export function houseDoor(h) { const r = houseRect(h); const c = h.face === 'n' || h.face === 's' ? h.x + 1.5 : h.z + 1.5; return doorPoint(r, h.face, c); }

// flats on top of the shops: the ground floor is the shop, the way it is in every Russian town
export const OVER = [{ id: 'lakeview_diner', floors: 4 }, { id: 'post_office', floors: 8 }, { id: 'weller_hardware', floors: 4 }, { id: 'rusty_plow', floors: 4 }];
