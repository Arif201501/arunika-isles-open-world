// ARUNIKA ISLES — game loop, weighted movement, vehicles, quest chain,
// district discovery, vista points, Islander level, shards, townsfolk,
// traffic and input. Rendering lives in render.js, HUD in hud.js,
// sound in audio.js, the island itself in world.js.

import { WORLD, PLACES, NPCS, CARS, SHARDS, QUESTS, VISTAS, ANIMALS, SAILBOATS, place, onLand, islandDist } from './world.js';
import { drawScene } from './render.js';
import { startIslandMusic, playShardChime, playDiscoverySting, playQuestFanfare, playUiBlip } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
let W = 1280, H = 720;
function resize() {
  W = canvas.width = window.innerWidth;
  H = canvas.height = window.innerHeight;
}
window.addEventListener('resize', resize); resize();

const params = new URLSearchParams(location.search);
const shot = params.get('shot');

const S = {
  w: W, h: H, t: 0, dayT: 0.32, zoom: 0.92, mapOpen: false, helpOpen: !shot,
  // Staged screenshot scene: render.js applies the no-fragment rule to
  // ambient entities (whole and clear, or not drawn) in this mode and
  // behind the Welcome card; normal gameplay is untouched.
  staged: !!shot,
  // Welcome backdrop is offset east so the Pine Forest gate and its
  // townsfolk sit fully out of frame instead of peeking in truncated.
  cam: { x: 1420, y: 920 },
  hero: { x: 1300, y: 1065, z: 0, vz: 0 },
  jeep: { x: 1405, y: 1060, ang: -0.4 },
  boat: { x: 1060, y: 1645, ang: 0.2 },
  mode: 'foot', waypoint: null, quest: 0, shardsGot: 0,
  questTarget: null, questCard: { title: '', text: '' }, questPlaceName: '',
  toast: '', toastUntil: 0, nearNpc: null, clock: '09:41', finished: false,
  discovered: new Set(['plaza']), vistas: new Set(), level: 1,
  heading: -Math.PI / 2, speed: 0, vel: { x: 0, y: 0 },
};
const keys = new Set();
function blip(freq = 660) { playUiBlip(freq); }
function toast(msg, secs = 3.2) { S.toast = msg; S.toastUntil = S.t + secs; }

// Islander level: quests, shards, districts and vistas all feed it, so
// every route choice and detour visibly pays off.
function islanderLevel() {
  const xp = S.quest * 30 + S.shardsGot * 6 + S.discovered.size * 14 + S.vistas.size * 22;
  return 1 + Math.floor(xp / 90);
}
function refreshLevel() {
  const lv = islanderLevel();
  if (lv > S.level) toast(`★ Islander level ${lv}! The island knows your name.`, 4);
  S.level = lv;
}

function setQuest(i) {
  S.quest = i;
  if (i >= QUESTS.length) {
    S.finished = true; S.questTarget = null;
    S.questCard = { title: '★ Islander of Arunika ★', text: `All 8 errands done · ${S.shardsGot}/24 shards · free-roam the island!` };
    return;
  }
  const q = QUESTS[i], p = place(q.at);
  S.questTarget = { x: p.x, y: p.y + 30 };
  S.questPlaceName = p.name;
  S.questCard = { title: `Quest ${i + 1}/8 — ${q.title}`, text: q.text };
}
setQuest(0);

// Restore progress (never in screenshot scenes: those are staged states)
if (!shot) {
  try {
    const saved = JSON.parse(localStorage.getItem('arunika-isles') || 'null');
    if (saved) {
      S.shardsGot = saved.shardsGot || 0;
      (saved.taken || []).forEach((i) => { if (SHARDS[i]) SHARDS[i].taken = true; });
      (saved.discovered || []).forEach((id) => S.discovered.add(id));
      (saved.vistas || []).forEach((id) => S.vistas.add(id));
      setQuest(Math.min(saved.quest || 0, QUESTS.length));
      refreshLevel();
    }
  } catch { /* fresh island */ }
}
function save() {
  if (shot) return;
  try {
    localStorage.setItem('arunika-isles', JSON.stringify({
      quest: S.quest, shardsGot: S.shardsGot,
      taken: SHARDS.map((s, i) => (s.taken ? i : -1)).filter((i) => i >= 0),
      discovered: [...S.discovered], vistas: [...S.vistas],
    }));
  } catch { /* private mode */ }
}

// Staged screenshot states: real gameplay positions, quest steps and clocks.
function stage(name) {
  S.helpOpen = false;
  const know = (ids, vistaIds) => {
    ids.forEach((id) => S.discovered.add(id));
    vistaIds.forEach((id) => S.vistas.add(id));
    refreshLevel();
  };
  const cats = ANIMALS.filter((a) => a.kind === 'cat');
  const putCats = (spots) => spots.forEach(([x, y], i) => { cats[i].x = x; cats[i].y = y; });
  if (name === 'cover') {
    // Hero and jeep on the plaza cobbles, clock tower behind, Market Row
    // and its golden beacon ahead: character, vehicle, route, landmarks,
    // task and minimap in one frame.
    setQuest(2); S.shardsGot = 7;
    SHARDS.slice(0, 7).forEach((s) => (s.taken = true));
    know(['plaza', 'harbor', 'beach', 'forest', 'market', 'farm', 'castle'], ['vista-beach', 'vista-castle']);
    // Hero in the open east of the fountain, whole body clear of every
    // roof; cats staged south-east so none sits in the basin over his
    // arm; townsfolk on open cobbles, farm hands out from behind the
    // barn; camera east enough that the Pine Forest gate and the
    // purple townsman below it are fully out of frame, not truncated.
    S.hero.x = 1500; S.hero.y = 970; S.jeep.x = 1190; S.jeep.y = 880; S.jeep.ang = -0.12;
    NPCS[0].x = 1350; NPCS[0].y = 1010; NPCS[8].x = 1150; NPCS[8].y = 1180;
    NPCS[3].x = 1650; NPCS[3].y = 1180; NPCS[11].x = 1600; NPCS[11].y = 1120;
    putCats([[1520, 1040], [1300, 380], [1350, 350], [1550, 1080]]);
    CARS[2].t = 0.5; CARS[4].t = 0.75; CARS[5].t = 0.78; // edge-fragment cars out of frame
    S.heading = -0.35;
    S.cam.x = 1430; S.cam.y = 900; S.zoom = 0.82; S.dayT = 0.34; S.t = 12.4; S.clock = '08:10';
    toast('⌂ Old Town Plaza discovered · 7/12 districts', 999);
  } else if (name === 'harbor') {
    setQuest(1); S.shardsGot = 3;
    SHARDS.slice(0, 3).forEach((s) => (s.taken = true));
    know(['plaza', 'forest', 'beach'], ['vista-beach']);
    // Jeep on the harbour road itself (the plaza→harbour spoke), well
    // north of the lighthouse so it never overlaps the lamp or roof,
    // nose toward it so the dotted route runs along the road. Speed
    // under the dust threshold: dust puffs trailed into the quest card.
    // Camera high enough that the sea is a strip, not half the frame;
    // the player's boat and the ambient sailboat both fully out of
    // frame (no hull fragment through the controls panel), cats down
    // in the harbour town instead of truncated along the top edge.
    S.mode = 'jeep'; S.speed = 55; S.jeep.x = 1248; S.jeep.y = 1175; S.jeep.ang = 1.76;
    S.hero.x = S.jeep.x; S.hero.y = S.jeep.y; S.heading = 1.76;
    S.boat.x = 1850; S.boat.y = 1850;
    SAILBOATS[0].cx = 150;
    NPCS[10].x = 1245; NPCS[10].y = 1585; NPCS[15].x = 965; NPCS[15].y = 1598;
    NPCS[3].x = 1650; NPCS[3].y = 1180; NPCS[11].x = 1600; NPCS[11].y = 1120;
    putCats([[1100, 1400], [1300, 700], [1350, 680], [1400, 1550]]);
    CARS[0].t = 0.85; // half-car on the right edge, out of frame
    S.cam.x = 1240; S.cam.y = 1385; S.zoom = 0.92; S.dayT = 0.42; S.t = 20.2; S.clock = '10:05';
    toast('Driving the harbour road — E to hop out', 999);
  } else if (name === 'volcano') {
    setQuest(5); S.shardsGot = 14;
    SHARDS.slice(0, 14).forEach((s) => (s.taken = true));
    know(['plaza', 'harbor', 'market', 'farm', 'windmill', 'forest', 'beach', 'castle', 'snow'], ['vista-beach', 'vista-castle', 'vista-windmill']);
    // Jeep parked near-level at the shrine foot (a steep diagonal read
    // as overturned); shrine townsfolk clear of the label pill and the
    // gate posts; town townsfolk out of frame instead of half-hidden
    // behind the controls panel and rooftops along the bottom edge.
    // Camera a touch north so the lowered observatory dome, telescope
    // and sparkles all sit below the quest card.
    S.hero.x = 1888; S.hero.y = 632; S.jeep.x = 1805; S.jeep.y = 670; S.jeep.ang = 0.12;
    NPCS[6].x = 1830; NPCS[6].y = 545; NPCS[14].x = 2100; NPCS[14].y = 590;
    NPCS[0].x = 1300; NPCS[0].y = 1150; NPCS[8].x = 1350; NPCS[8].y = 1180;
    NPCS[1].x = 1620; NPCS[1].y = 1150; NPCS[9].x = 1680; NPCS[9].y = 1180;
    CARS[6].t = 0.12; CARS[5].t = 0.7; // toast-panel and tree-hidden cars out of frame
    S.heading = -0.9;
    S.cam.x = 1952; S.cam.y = 448; S.zoom = 0.8; S.dayT = 0.55; S.t = 30.7; S.clock = '13:12';
    toast('Volcano Shrine — Quest 6 of 8', 999);
  } else if (name === 'map') {
    setQuest(4); S.shardsGot = 11;
    SHARDS.slice(0, 11).forEach((s) => (s.taken = true));
    know(['plaza', 'harbor', 'market', 'farm', 'forest', 'beach', 'castle', 'snow'], ['vista-beach', 'vista-castle', 'vista-snow']);
    S.hero.x = 1450; S.hero.y = 1020; S.mapOpen = true;
    S.cam.x = 1620; S.cam.y = 950; S.zoom = 0.9; S.dayT = 0.38; S.t = 8.1; S.clock = '09:07';
  }
}
if (shot) stage(shot);

window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  keys.add(k);
  startIslandMusic();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
  if (['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright'].includes(k)) S.helpOpen = false;
  if (k === 'm') { S.mapOpen = !S.mapOpen; blip(520); }
  if (k === 'h') S.helpOpen = !S.helpOpen;
  if (k === ' ' && S.mode === 'foot' && S.hero.z === 0) { S.hero.vz = 460; blip(380, 0.07); }
  if (k === 'e') interact();
});
window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  S.zoom = Math.max(0.42, Math.min(1.7, S.zoom * (e.deltaY < 0 ? 1.1 : 0.9)));
}, { passive: false });
canvas.addEventListener('pointerdown', (e) => {
  startIslandMusic();
  if (S.helpOpen) { S.helpOpen = false; return; }
  if (S.mapOpen) { S.mapOpen = false; return; }
  const wx = S.cam.x + (e.clientX - W / 2) / S.zoom;
  const wy = S.cam.y + (e.clientY - H / 2) / S.zoom;
  S.waypoint = { x: wx, y: wy };
  blip(740, 0.05);
});

function interact() {
  if (S.mode !== 'foot') {
    const v = S.mode === 'jeep' ? S.jeep : S.boat;
    let spot = null;
    for (let r = 52; r <= 190 && !spot; r += 23) {
      for (let i = 0; i < 16 && !spot; i++) {
        const a = (i / 16) * Math.PI * 2;
        const px = v.x + Math.cos(a) * r, py = v.y + Math.sin(a) * r;
        if (onLand(px, py)) spot = { x: px, y: py };
      }
    }
    if (!spot) { toast(S.mode === 'boat' ? 'Too far from shore — sail closer to land' : 'No room to hop out here'); blip(300); return; }
    S.hero.x = spot.x; S.hero.y = spot.y;
    toast(S.mode === 'jeep' ? 'Out of the jeep' : 'Ashore from the boat');
    S.mode = 'foot'; S.vel.x = 0; S.vel.y = 0; blip(440); return;
  }
  if (Math.hypot(S.hero.x - S.jeep.x, S.hero.y - S.jeep.y) < 78) {
    S.mode = 'jeep'; S.waypoint = null; S.vel.x = 0; S.vel.y = 0; toast('Driving the jeep — E to hop out'); blip(560); return;
  }
  if (Math.hypot(S.hero.x - S.boat.x, S.hero.y - S.boat.y) < 92) {
    S.mode = 'boat'; S.waypoint = null; S.vel.x = 0; S.vel.y = 0; toast('Sailing — E to come ashore'); blip(600); return;
  }
  if (S.nearNpc) { toast(`${S.nearNpc.name}: \u201C${S.nearNpc.line}\u201D`, 4); blip(820, 0.06); }
}

function moveActor(dt) {
  let dx = 0, dy = 0;
  if (keys.has('a') || keys.has('arrowleft')) dx -= 1;
  if (keys.has('d') || keys.has('arrowright')) dx += 1;
  if (keys.has('w') || keys.has('arrowup')) dy -= 1;
  if (keys.has('s') || keys.has('arrowdown')) dy += 1;
  const actor = S.mode === 'jeep' ? S.jeep : S.mode === 'boat' ? S.boat : S.hero;
  if ((dx || dy) && S.waypoint) S.waypoint = null;
  if (!dx && !dy && S.waypoint) {
    const wx = S.waypoint.x - actor.x, wy = S.waypoint.y - actor.y;
    const dist = Math.hypot(wx, wy);
    if (dist < 16) S.waypoint = null;
    else { dx = wx / dist; dy = wy / dist; }
  }
  // Weighted movement: velocity eases toward the target speed, so the
  // hero leans into a run and the jeep and boat carry momentum.
  const len = Math.hypot(dx, dy);
  if (len > 0) { dx /= len; dy /= len; }
  const sprint = keys.has('shift') ? 1.65 : 1;
  const topSpeed = (S.mode === 'jeep' ? 450 : S.mode === 'boat' ? 350 : 242) * sprint;
  const grip = S.mode === 'foot' ? 9 : S.mode === 'jeep' ? 3.4 : 1.9;
  const ease = Math.min(1, dt * grip);
  S.vel.x += (dx * topSpeed - S.vel.x) * ease;
  S.vel.y += (dy * topSpeed - S.vel.y) * ease;
  S.speed = Math.hypot(S.vel.x, S.vel.y);
  if (S.speed < 4 && len === 0) { S.vel.x = 0; S.vel.y = 0; S.speed = 0; return; }
  if (S.speed > 24) S.heading = Math.atan2(S.vel.y, S.vel.x);
  const nx = actor.x + S.vel.x * dt, ny = actor.y + S.vel.y * dt;
  const ok = S.mode === 'boat'
    ? islandDist(nx, ny) > 0.965 && nx > 60 && nx < WORLD.w - 60 && ny > 60 && ny < WORLD.h - 60
    : onLand(nx, ny);
  if (ok) { actor.x = nx; actor.y = ny; }
  else if (onLand(nx, actor.y) && S.mode !== 'boat') { actor.x = nx; S.vel.y *= 0.4; }
  else if (onLand(actor.x, ny) && S.mode !== 'boat') { actor.y = ny; S.vel.x *= 0.4; }
  else { S.vel.x *= 0.3; S.vel.y *= 0.3; }
  if (S.mode !== 'foot') {
    if (S.speed > 24) actor.ang = S.heading;
    S.hero.x = actor.x; S.hero.y = actor.y;
  }
}

function update(dt) {
  S.t += dt;
  S.dayT = (S.dayT + dt / 300) % 1;
  const mins = Math.floor(S.dayT * 24 * 60);
  S.clock = `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;
  // Welcome is a modal: the world behind it stays put (camera, townsfolk
  // and traffic frozen) so nothing drifts into a truncated fragment at
  // the frame or card edge while the card is up. Ambient animation
  // (trees, fountain, windmill) still runs off S.t.
  if (S.helpOpen) {
    if (S.toast && S.t > S.toastUntil) S.toast = '';
    return;
  }
  if (!S.mapOpen) moveActor(dt);
  // jump physics
  if (S.hero.z > 0 || S.hero.vz > 0) {
    S.hero.z += S.hero.vz * dt; S.hero.vz -= 1500 * dt;
    if (S.hero.z <= 0) { S.hero.z = 0; S.hero.vz = 0; }
  }
  // camera follows with a soft lag, clamped to the island view
  S.cam.x += (S.hero.x - S.cam.x) * Math.min(1, dt * 4.5);
  S.cam.y += (S.hero.y - S.cam.y) * Math.min(1, dt * 4.5);
  // townsfolk wander
  S.nearNpc = null;
  for (const n of NPCS) {
    n.wait -= dt;
    if (n.wait <= 0) {
      n.tx = n.hx + (Math.random() - 0.5) * 300;
      n.ty = n.hy + (Math.random() - 0.5) * 200;
      n.wait = 2.5 + Math.random() * 4;
    }
    const dx = n.tx - n.x, dy = n.ty - n.y, d = Math.hypot(dx, dy);
    if (d > 8 && onLand(n.x + (dx / d) * 42 * dt, n.y + (dy / d) * 42 * dt)) {
      n.x += (dx / d) * 42 * dt; n.y += (dy / d) * 42 * dt;
    }
    if (Math.hypot(n.x - S.hero.x, n.y - S.hero.y) < 130) S.nearNpc = n;
  }
  for (const c of CARS) c.t = (c.t + c.speed * c.dir * dt) % 1;
  // shards
  for (const s of SHARDS) {
    if (!s.taken && Math.hypot(s.x - S.hero.x, s.y - S.hero.y) < 46) {
      s.taken = true; S.shardsGot++;
      toast(`★ Star shard ${S.shardsGot}/24`); playShardChime(); refreshLevel(); save();
      if (S.finished) setQuest(QUESTS.length);
    }
  }
  // district discovery: first arrival at each of the 12 named places
  for (const p of PLACES) {
    if (!S.discovered.has(p.id) && Math.hypot(p.x - S.hero.x, p.y - S.hero.y) < 240) {
      S.discovered.add(p.id);
      toast(`⌂ ${p.name} discovered · ${S.discovered.size}/12 districts`, 4);
      playDiscoverySting(); refreshLevel(); save();
    }
  }
  // vista points: scenic overlooks off the quest route
  for (const v of VISTAS) {
    if (!S.vistas.has(v.id) && Math.hypot(v.x - S.hero.x, v.y - S.hero.y) < 64) {
      S.vistas.add(v.id);
      toast(`◎ Vista found: ${v.name} · ${S.vistas.size}/6 vistas`, 4);
      playDiscoverySting(); refreshLevel(); save();
    }
  }
  // quest arrival
  if (S.questTarget && Math.hypot(S.questTarget.x - S.hero.x, S.questTarget.y - S.hero.y) < 86) {
    const done = QUESTS[S.quest];
    playQuestFanfare();
    setQuest(S.quest + 1); refreshLevel(); save();
    toast(S.finished ? '★ All 8 errands done — Islander of Arunika! ★' : `✓ ${done.title} — next errand marked`, 4.5);
  }
  if (S.toast && S.t > S.toastUntil) S.toast = '';
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  S.w = W; S.h = H;
  if (!shot) update(dt);
  else { S.w = W; S.h = H; }
  drawScene(ctx, S);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Test hook: lets the QC harness read state without touching the DOM.
window.__arunika = S;
