// ARUNIKA ISLES — the island itself: terrain, districts, landmarks,
// roads, buildings, trees, townsfolk, traffic and the quest chain.
// Everything is placed deterministically from one seed, so every visit
// (and every screenshot) shows the same island.

export const WORLD = { w: 2600, h: 1800, cx: 1300, cy: 900, rx: 1160, ry: 770 };

function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const rng = mulberry(20261224);

// 0..1 distance from island centre in ellipse space; >1 is open sea.
export function islandDist(x, y) {
  const dx = (x - WORLD.cx) / WORLD.rx, dy = (y - WORLD.cy) / WORLD.ry;
  return Math.sqrt(dx * dx + dy * dy);
}
export const onLand = (x, y) => islandDist(x, y) < 0.985;

// Named places. `kind` picks the landmark drawing in render.js.
export const PLACES = [
  { id: 'plaza', name: 'Old Town Plaza', x: 1300, y: 900, kind: 'clocktower' },
  { id: 'market', name: 'Market Row', x: 1620, y: 880, kind: 'market' },
  { id: 'harbor', name: 'Harbour', x: 1180, y: 1520, kind: 'lighthouse' },
  { id: 'forest', name: 'Pine Forest', x: 560, y: 820, kind: 'forest' },
  { id: 'castle', name: 'Castle Hill', x: 720, y: 430, kind: 'castle' },
  { id: 'snow', name: 'Snow Peak', x: 1280, y: 300, kind: 'snowpeak' },
  { id: 'volcano', name: 'Volcano Shrine', x: 1960, y: 430, kind: 'volcano' },
  { id: 'observatory', name: 'Observatory', x: 1760, y: 300, kind: 'observatory' },
  { id: 'cave', name: 'Crystal Cave', x: 2180, y: 900, kind: 'cave' },
  { id: 'farm', name: 'Sunfield Farm', x: 1780, y: 1330, kind: 'farm' },
  { id: 'windmill', name: 'Windmill Point', x: 2050, y: 1240, kind: 'windmill' },
  { id: 'beach', name: 'Shell Beach', x: 900, y: 1560, kind: 'beach' },
];
export const place = (id) => PLACES.find((p) => p.id === id);

// Ring road + spokes. Cars drive the ring; the route line follows it loosely.
export const RING = [];
for (let i = 0; i < 48; i++) {
  const a = (i / 48) * Math.PI * 2;
  RING.push({ x: WORLD.cx + Math.cos(a) * 820, y: WORLD.cy + Math.sin(a) * 500 });
}
export const SPOKES = [
  [{ x: 1300, y: 900 }, { x: 1180, y: 1520 }],           // plaza -> harbour
  [{ x: 1300, y: 900 }, { x: 1620, y: 880 }, { x: 2180, y: 900 }], // plaza -> market -> cave
  [{ x: 1300, y: 900 }, { x: 720, y: 430 }],              // plaza -> castle
  [{ x: 1300, y: 900 }, { x: 1280, y: 300 }],             // plaza -> snow peak
  [{ x: 1620, y: 880 }, { x: 1960, y: 430 }],             // market -> volcano
  [{ x: 1620, y: 880 }, { x: 1780, y: 1330 }, { x: 2050, y: 1240 }], // market -> farm -> windmill
  [{ x: 1300, y: 900 }, { x: 560, y: 820 }],              // plaza -> forest
  [{ x: 1960, y: 430 }, { x: 1760, y: 300 }],             // volcano -> observatory
];

const ROOFS = ['#c8553d', '#588157', '#3d5a80', '#bc6c25', '#7f5539', '#9d4edd', '#2a9d8f', '#e76f51'];
const WALLS = ['#f4ead5', '#efe3c8', '#e8dcc3', '#f7f0dd', '#e6d7b8'];

// Buildings clustered around the settled districts.
export const BUILDINGS = [];
function cluster(cx, cy, n, spread, tall) {
  for (let i = 0; i < n; i++) {
    const a = rng() * Math.PI * 2, r = 40 + rng() * spread;
    const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r * 0.72;
    if (!onLand(x, y)) continue;
    if (PLACES.some((p) => Math.hypot(x - p.x, y - p.y) < (p.id === 'plaza' ? 235 : 125))) continue;
    BUILDINGS.push({
      x, y, w: 46 + rng() * 44, d: 36 + rng() * 30,
      h: (tall ? 70 : 38) + rng() * (tall ? 90 : 46),
      roof: ROOFS[(rng() * ROOFS.length) | 0],
      wall: WALLS[(rng() * WALLS.length) | 0],
      windows: 2 + ((rng() * 4) | 0),
    });
  }
}
cluster(1300, 900, 26, 300, true);    // Old Town
cluster(1620, 880, 16, 200, false);   // Market Row
cluster(1180, 1460, 12, 190, false);  // Harbour town
cluster(1780, 1330, 6, 150, false);   // Farm barns
cluster(720, 520, 7, 150, false);     // Castle village
cluster(560, 900, 5, 130, false);     // Forest cabins

// Trees: pine forest dense, scattered elsewhere, palms on the beach ring.
export const TREES = [];
for (let i = 0; i < 900 && TREES.length < 420; i++) {
  const x = 120 + rng() * (WORLD.w - 240), y = 110 + rng() * (WORLD.h - 220);
  const d = islandDist(x, y);
  if (d > 0.97) continue;
  const forestBias = Math.hypot(x - 560, y - 820) < 330 ? 0.92 : 0.34;
  if (rng() > forestBias) continue;
  if (PLACES.some((p) => Math.hypot(x - p.x, y - p.y) < 95)) continue;
  if (BUILDINGS.some((b) => Math.abs(x - b.x) < 60 && Math.abs(y - b.y) < 55)) continue;
  const palm = d > 0.86;
  const pine = !palm && (Math.hypot(x - 560, y - 820) < 360 || y < 560);
  TREES.push({ x, y, s: 0.75 + rng() * 0.7, kind: palm ? 'palm' : pine ? 'pine' : 'round', hue: rng() });
}

// Star shards: off-road collectibles, a few at every landmark.
export const SHARDS = [];
for (const p of PLACES) {
  SHARDS.push({ x: p.x + 70, y: p.y + 46, taken: false });
  SHARDS.push({ x: p.x - 84, y: p.y - 30, taken: false });
}

// Townsfolk who wander their home district and talk.
const LINES = [
  'Fine morning for the ring road!', 'The lighthouse keeper owes me a story.',
  'Shards glint near every landmark, they say.', 'Market Row opens at dawn.',
  'Mind the jeep, it bites on hills.', 'Snow Peak is cold even in summer.',
  'The volcano shrine keeper loves visitors.', 'Fresh bread at the farm today!',
  'Gulls stole my sandwich again.', 'Crystal Cave hums when the wind turns.',
  'Eight errands make a proper islander.', 'The boat is faster than walking. Mostly.',
];
export const NPCS = [];
const HOMES = ['plaza', 'market', 'harbor', 'farm', 'castle', 'forest', 'volcano', 'beach'];
for (let i = 0; i < 16; i++) {
  const home = place(HOMES[i % HOMES.length]);
  NPCS.push({
    x: home.x + (rng() - 0.5) * 220, y: home.y + (rng() - 0.5) * 150,
    hx: home.x, hy: home.y, tx: 0, ty: 0, wait: rng() * 3,
    hue: rng(), line: LINES[i % LINES.length], name: ['Mira', 'Tomas', 'Aya', 'Bram', 'Sinta', 'Rudi', 'Lena', 'Omar', 'Nia', 'Dimas', 'Rara', 'Eko', 'Tari', 'Bimo', 'Sari', 'Agus'][i],
    phase: rng() * 6.28,
  });
}

// Traffic on the ring road.
export const CARS = [];
for (let i = 0; i < 7; i++) {
  CARS.push({ t: i / 7 + 0.035, speed: 0.0085 + rng() * 0.004, color: ROOFS[i % ROOFS.length], dir: i % 2 ? 1 : -1 });
}
export function ringPoint(t) {
  const n = RING.length, f = ((t % 1) + 1) % 1 * n, i = Math.floor(f), j = (i + 1) % n, k = f - i;
  return { x: RING[i].x + (RING[j].x - RING[i].x) * k, y: RING[i].y + (RING[j].y - RING[i].y) * k };
}

// The 8-step errand chain that carries the player across the whole island.
export const QUESTS = [
  { at: 'plaza', title: 'Meet Elder Mira', text: 'Elder Mira waits by the clock tower in Old Town Plaza.' },
  { at: 'harbor', title: 'Deliver the parcel', text: 'Carry Mira\u2019s parcel south to the Harbour lighthouse keeper.' },
  { at: 'market', title: 'Buy lamp oil', text: 'The keeper needs lamp oil from Market Row, east of the plaza.' },
  { at: 'farm', title: 'Collect the harvest crate', text: 'Sunfield Farm has a crate ready for the windmill.' },
  { at: 'windmill', title: 'Raise the windmill sail', text: 'Take the crate to Windmill Point and help raise the sail.' },
  { at: 'volcano', title: 'Light the shrine brazier', text: 'Carry the windmill ember north to the Volcano Shrine.' },
  { at: 'observatory', title: 'Chart the new star', text: 'The Observatory astronomer wants the shrine\u2019s star chart.' },
  { at: 'castle', title: 'Ring the castle bell', text: 'Finish at Castle Hill: ring the bell and become an islander.' },
];

// Terrain colour for a ground tile, by zone.
export function groundColor(x, y) {
  const d = islandDist(x, y);
  if (d > 1.0) return null; // sea, drawn separately
  if (d > 0.93) return '#ecd9a0'; // beach sand
  if (Math.hypot(x - 1960, y - 430) < 230) return '#6b5a52'; // volcano ash
  if (Math.hypot(x - 1280, y - 300) < 210) return '#eef3f6'; // snow
  if (Math.hypot(x - 1780, y - 1330) < 260) return '#b7c25e'; // farm fields
  if (Math.hypot(x - 560, y - 820) < 340) return '#5d8a4e'; // pine forest floor
  if (Math.hypot(x - 1300, y - 900) < 330) return '#cbb98f'; // old town stone
  if (Math.hypot(x - 1620, y - 880) < 230) return '#d8c08d'; // market dust
  return '#7fb069'; // meadow
}
