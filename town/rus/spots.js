// Who lives here, where they spend time, and what things are called. Plain data; indoor places are filled in once the rooms exist.
const PI = Math.PI; // face = the way somebody looks: 0 is south (+z), PI is north, PI/2 is east
export const spots = {
  bench: { x: 96.45, z: -61.9, face: PI, seat: true, via: { x: 96.45, z: -62.9 } }, bench2: { x: 97.35, z: -61.9, face: PI, seat: true, via: { x: 97.35, z: -62.9 } },
  nina: { x: 89.2, z: -61.4, face: PI, seat: true, via: { x: 89.2, z: -62.4 } }, nina2: { x: 90.1, z: -61.4, face: PI, seat: true, via: { x: 90.1, z: -62.4 } },
  chess: { x: 93.5, z: -64.15, face: PI, seat: true, via: { x: 92.7, z: -63.6 } }, chess2: { x: 93.5, z: -66.05, face: 0, seat: true, via: { x: 92.7, z: -66.6 } },
  garages: { x: 88.2, z: -67.6, face: PI }, garages2: { x: 91.4, z: -70.2, face: PI }, kiosk: { x: 97.4, z: -71.1, face: PI }, kiosk2: { x: 99.2, z: -70.6, face: PI },
  music: { x: 101.6, z: -58.6, face: PI / 2 }, music2: { x: 102.9, z: -61.2, face: 0 }, stop: { x: 101.5, z: -97.9, face: PI / 2 }, stop2: { x: 102.6, z: -101.9, face: PI / 2 },
  yard: { x: 95, z: -68.6, face: PI / 2 }, yard2: { x: 100.6, z: -65.8, face: PI / 2 }, home: { x: 102.4, z: -126, face: -PI / 2 }, walk: { x: 102.8, z: -84, face: PI / 2 },
};
const person = (id, name, home, body, o = {}) => ({ id, name, home, body, speed: 1.25, walks: [home], ...o });
const P = 'models/people/'; const S = 'places/models/staff/'; const T = 'vehicles/models/people/';
export const people = [
  person('galya', 'Тётя Га́ля', 'till', S + 'S01.glb', { fixed: true, wear: { kerchief: '#b3202e', apron: '#f1ece0' } }),
  person('bear', 'Ми́ша', 'bench', P + 'P03.glb', { walks: ['bench', 'bench', 'chess2', 'kiosk2', 'garages2', 'cafe3'], speed: 1.05, wear: { bear: true } }),
  { id: 'dasha', name: 'Да́ша', fairy: true },
  person('lyosha', 'Лёша', 'bar', P + 'P05.glb', { fixed: true, wear: { apron: '#3a2a20' } }),
  person('rustam', 'Руста́м', 'grill', P + 'P07.glb', { fixed: true, wear: { coat: '#22262c', puffer: true, beanie: '#17181b', apron: '#a8121f' } }),
  person('nina', 'Ба́ба Ни́на', 'nina', T + 'T01.glb', { walks: ['nina', 'nina', 'shop', 'yard', 'bench2'], speed: 0.8, size: 0.93, wear: { coat: '#5e3f63', long: 0.86, fur: '#6b5a4a', kerchief: '#c9b48a', print: '#a3202c' } }),
  person('tolya', 'Дя́дя То́ля', 'garages', P + 'P11.glb', { walks: ['garages', 'garages', 'kiosk', 'garages2', 'bench2'], wear: { coat: '#4c5138', puffer: true, ushanka: '#4a4038', scarf: '#6a6a66' } }),
  person('vika', 'Ви́ка', 'kiosk2', S + 'S03.glb', { walks: ['kiosk2', 'cafe', 'shop2', 'home', 'garages2', 'stop', 'yard2'], speed: 1.9, wear: { coat: '#f0b400', puffer: true, hair: '#b5501c', bag: '#f0b400', scarf: '#20232a' } }),
  person('arkady', 'Арка́дий Льво́вич', 'chess', S + 'S05.glb', { walks: ['chess', 'chess', 'cafe2', 'nina2', 'yard'], speed: 1, wear: { coat: '#4a3b2e', long: 0.6, scarf: '#8c2f2f', papakha: '#3c3a3a', glasses: true } }),
  person('igor', 'И́горь', 'yard', S + 'S09.glb', { walks: ['yard', 'kiosk', 'stop2', 'garages2', 'music2', 'bench2', 'yard2'], speed: 1.2, wear: { coat: '#1b2438', puffer: true, ushanka: '#2b2f38', badge: '#e0b457', back: 'ПОЛИЦИЯ' } }),
  person('kostya', 'Ко́стя', 'music', S + 'S11.glb', { walks: ['music', 'music', 'cafe3', 'stop', 'music2'], wear: { coat: '#5b2434', beanie: '#24303c', scarf: '#c2b59a', guitar: true } }),
];
/** passers-by get ordinary winter clothes */
export const passers = { T02: { coat: '#2d3440', puffer: true, beanie: '#1d1f24' }, T03: { coat: '#39434a', puffer: true, scarf: '#777d84', beanie: '#5a2a2a' }, T04: { coat: '#d9d2c6', puffer: true, long: 0.62, beanie: '#c9788a', scarf: '#c9788a' }, T05: { coat: '#33302c', long: 0.6, ushanka: '#3a2d22' }, T06: { coat: '#7a2636', puffer: true, long: 0.62, beanie: '#efe9dd', fur: '#c8b9a4' } };
export const things = [
  ['кофе́йня', 'kaféynya', 'coffee shop', 100.4, 3.5, -51, 2.4], ['магази́н', 'magazín', 'store', 137, 3.5, -59.6, 2.4], ['шаурма́', 'shaurmá', 'shawarma', 98.4, 2.55, -72.2, 1], ['скаме́йка', 'skaméyka', 'bench', 97, 0.4, -61.9, 0.4],
  ['ша́хматы', 'shákhmaty', 'chess', 93.5, 0.7, -65.1, 0.4], ['гара́ж', 'garásh', 'garage', 89.6, 1.2, -72.4, 1.4], ['маши́на', 'mashýna', 'car', 88, 0.7, -69.6, 1], ['остано́вка', 'astanófka', 'bus stop', 101.2, 2.3, -99, 1.1],
  ['це́рковь', 'tsérkaf\u2019', 'church', -79, 14, -118, 9], ['дом', 'dom', 'building', 93, 14, -119.6, 6], ['хозтова́ры', 'khastaváry', 'hardware store', 119.8, 5.4, -91, 2.4], ['рю́мочная', 'ryúmachnaya', 'shot bar', 119.8, 3.6, -128, 2], ['сберка́сса', 'zberkássa', 'savings bank', 100.2, 4.3, -86, 2.2],
  ['снег', 'snyek', 'snow', 94.6, 0.05, -70.6, 0.5],
].filter((t) => t[6]).map(([ru, tr, en, x, y, z, r]) => ({ ru, tr, en, x, y, z, r }));
export const bottles = [0, 1, 2, 3, 4, 5].map((i) => ({ x: 86.6 + i * 0.62, y: 0.78, z: -59.05 }));
export const where = { bench: 'on the bench', bench2: 'on the bench', nina: "on Nina's bench", nina2: "on Nina's bench", chess: 'at the chess table', chess2: 'at the chess table', garages: 'by the garages', garages2: 'by the garages', kiosk: 'at the shawarma stand', kiosk2: 'at the shawarma stand', music: 'on the corner where Kostya plays', music2: 'on the corner where Kostya plays', stop: 'at the bus stop', stop2: 'at the bus stop' };
/** the shop's side of a reply: returns the new state and what went wrong, if anything */
export { shop } from '../../sim/world.js';
