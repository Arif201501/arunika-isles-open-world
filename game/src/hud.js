// ARUNIKA ISLES — heads-up display: compact title and quest cards,
// compass strip, discovery tracker, detailed minimap and the full
// island map. Kept deliberately small so the world fills the frame.

import { WORLD, PLACES, RING, SPOKES, VISTAS, place } from './world.js';

const TAU = Math.PI * 2;

export function panel(ctx, x, y, w, h, alpha = 0.72) {
  ctx.fillStyle = `rgba(14,20,32,${alpha})`;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.20)'; ctx.lineWidth = 1.2; ctx.stroke();
}

function questPips(ctx, cx, y, done) {
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = i < done ? '#ffd166' : 'rgba(255,255,255,0.28)';
    ctx.beginPath(); ctx.arc(cx + (i - 3.5) * 17, y, 4.6, 0, TAU); ctx.fill();
  }
}

// Compass strip: cardinal points slide with the hero's heading, and a
// gold diamond marks the bearing to the current quest target.
function drawCompassStrip(ctx, S) {
  // Top-left under the title card, clear of the quest card and of any
  // landmark centred in frame (the volcano crater used to sit under it).
  const wdt = 252, x0 = 14, y0 = 84, cxStrip = x0 + wdt / 2;
  panel(ctx, x0, y0, wdt, 24, 0.55);
  const heading = S.heading ?? -Math.PI / 2;
  const pts = [['N', -Math.PI / 2], ['E', 0], ['S', Math.PI / 2], ['W', Math.PI]];
  ctx.font = '800 13px system-ui'; ctx.textAlign = 'center';
  for (const [label, ang] of pts) {
    let d = ang - heading;
    while (d > Math.PI) d -= TAU;
    while (d < -Math.PI) d += TAU;
    if (Math.abs(d) > 1.35) continue;
    ctx.fillStyle = label === 'N' ? '#ffd166' : '#e8edf5';
    ctx.fillText(label, cxStrip + (d / 1.35) * (wdt / 2 - 16), y0 + 17);
  }
  if (S.questTarget) {
    const bearing = Math.atan2(S.questTarget.y - S.hero.y, S.questTarget.x - S.hero.x);
    let d = bearing - heading;
    while (d > Math.PI) d -= TAU;
    while (d < -Math.PI) d += TAU;
    const cx = cxStrip + Math.max(-1, Math.min(1, d / 1.35)) * (wdt / 2 - 16);
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.moveTo(cx, y0 + 4); ctx.lineTo(cx + 6, y0 + 12); ctx.lineTo(cx, y0 + 20); ctx.lineTo(cx - 6, y0 + 12);
    ctx.closePath(); ctx.fill();
  }
}

export function drawHud(ctx, S) {
  const { w, h } = S;
  // Welcome/help is a modal: no HUD ghosting around or through it.
  if (S.helpOpen) { drawHelpCard(ctx, S); return; }
  // Title + progress, top-left (compact)
  panel(ctx, 14, 14, 252, 62);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd166'; ctx.font = '800 21px system-ui';
  ctx.fillText('ARUNIKA ISLES', 28, 41);
  ctx.fillStyle = '#e8edf5'; ctx.font = '600 13.5px system-ui';
  ctx.fillText(`Lv ${S.level ?? 1} Islander · ${S.clock} · ${S.mode === 'jeep' ? 'Jeep' : S.mode === 'boat' ? 'Sailboat' : 'On foot'}`, 28, 63);
  // Quest card, top-centre, with progress pips
  const q = S.questCard;
  panel(ctx, w / 2 - 238, 14, 476, 72);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd166'; ctx.font = '800 18px system-ui';
  ctx.fillText(q.title, w / 2, 38);
  ctx.fillStyle = '#e8edf5'; ctx.font = '500 13.5px system-ui';
  ctx.fillText(q.text, w / 2, 58);
  questPips(ctx, w / 2, 76, Math.min(S.quest, 8));
  drawCompassStrip(ctx, S);
  // Discovery tracker, bottom-right: shards, districts, vistas
  const tw = 340;
  panel(ctx, w - tw - 14, h - 52, tw, 38);
  ctx.textAlign = 'center'; ctx.font = '700 13.5px system-ui'; ctx.fillStyle = '#e8edf5';
  ctx.fillText(`★ ${S.shardsGot}/24 shards   ⌂ ${S.discovered?.size ?? 0}/12 districts   ◎ ${S.vistas?.size ?? 0}/6 vistas`, w - tw / 2 - 14, h - 28);
  // Controls, one quiet line bottom-left
  panel(ctx, 14, h - 52, 404, 38, 0.55);
  ctx.textAlign = 'left'; ctx.fillStyle = '#cdd6e4'; ctx.font = '500 13px system-ui';
  ctx.fillText('WASD move · E jeep/boat/talk · Click waypoint · M map · H help', 26, h - 28);
  // Toast, bottom-centre
  if (S.toast) {
    ctx.font = '700 16.5px system-ui'; ctx.textAlign = 'center';
    const ttw = ctx.measureText(S.toast).width + 36;
    panel(ctx, w / 2 - ttw / 2, h - 104, ttw, 40, 0.82);
    ctx.fillStyle = '#fff'; ctx.fillText(S.toast, w / 2, h - 78);
  }
  drawMinimap(ctx, S);
}

function drawHelpCard(ctx, S) {
  const { w, h } = S;
  // Dim the world and keep the card near-opaque so no label ghosts
  // through it or peeks truncated past its edge.
  ctx.fillStyle = 'rgba(8,14,24,0.72)'; ctx.fillRect(0, 0, w, h);
  panel(ctx, w / 2 - 330, h / 2 - 216, 660, 432, 0.97);
  ctx.textAlign = 'center'; ctx.fillStyle = '#ffd166'; ctx.font = '800 30px system-ui';
  ctx.fillText('Welcome to Arunika Isles', w / 2, h / 2 - 162);
  ctx.fillStyle = '#e8edf5'; ctx.font = '500 18px system-ui';
  const lines = [
    'One island, twelve named districts, eight chained errands.',
    'Follow the golden beacon, compass diamond and dotted route.',
    'Drive the orange jeep, sail the boat, or cross on foot (E).',
    'Collect 24 star shards, discover all 12 districts, and stand',
    'at 6 vista points to raise your Islander level.',
    'Talk to townsfolk, mind the ring-road traffic, watch the day turn.',
    '', 'WASD move · Click waypoint · M island map · H help',
    'Press H or click to start exploring.',
  ];
  lines.forEach((l, i) => ctx.fillText(l, w / 2, h / 2 - 112 + i * 35));
}

function islandPath(ctx, ox, oy, scale) {
  ctx.beginPath();
  for (let i = 0; i <= 64; i++) {
    const a = (i / 64) * TAU;
    const wob = 1 + 0.018 * Math.sin(a * 3 + 1.2) + 0.012 * Math.sin(a * 7);
    const px = ox + (WORLD.cx + Math.cos(a) * WORLD.rx * wob) * scale;
    const py = oy + (WORLD.cy + Math.sin(a) * WORLD.ry * wob) * scale;
    i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
  }
  ctx.closePath();
}

const ZONE_TINTS = [
  ['volcano', 230, 'rgba(107,90,82,0.8)'], ['snow', 210, 'rgba(238,243,246,0.95)'],
  ['forest', 340, 'rgba(45,106,79,0.6)'], ['farm', 260, 'rgba(183,194,94,0.7)'],
  ['plaza', 330, 'rgba(203,185,143,0.65)'], ['market', 220, 'rgba(216,192,141,0.6)'],
];
function paintIslandBase(ctx, x0, y0, sc) {
  ctx.fillStyle = '#175d7d'; ctx.fillRect(x0, y0, WORLD.w * sc, WORLD.h * sc);
  islandPath(ctx, x0, y0, sc); ctx.fillStyle = '#ecd9a0'; ctx.fill();
  ctx.save();
  islandPath(ctx, x0, y0, sc); ctx.clip();
  ctx.fillStyle = '#7fb069'; ctx.fillRect(x0, y0, WORLD.w * sc, WORLD.h * sc);
  for (const [id, r, col] of ZONE_TINTS) {
    const p = place(id);
    const g = ctx.createRadialGradient(x0 + p.x * sc, y0 + p.y * sc, r * sc * 0.3, x0 + p.x * sc, y0 + p.y * sc, r * sc);
    g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x0 + p.x * sc, y0 + p.y * sc, r * sc, 0, TAU); ctx.fill();
  }
  ctx.restore();
  islandPath(ctx, x0, y0, sc);
  ctx.strokeStyle = 'rgba(236,217,160,0.9)'; ctx.lineWidth = Math.max(2, 7 * sc); ctx.stroke();
}

function paintRoads(ctx, x0, y0, sc, width) {
  ctx.strokeStyle = '#8d7b63'; ctx.lineWidth = width; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  for (const s of SPOKES) {
    ctx.beginPath();
    s.forEach((p, i) => (i ? ctx.lineTo(x0 + p.x * sc, y0 + p.y * sc) : ctx.moveTo(x0 + p.x * sc, y0 + p.y * sc)));
    ctx.stroke();
  }
  ctx.beginPath();
  RING.forEach((p, i) => (i ? ctx.lineTo(x0 + p.x * sc, y0 + p.y * sc) : ctx.moveTo(x0 + p.x * sc, y0 + p.y * sc)));
  ctx.closePath(); ctx.stroke();
}

function paintRoute(ctx, S, x0, y0, sc, width, diamond = 11) {
  if (!S.questTarget) return;
  // Dark underlay first so the dotted gold route stays readable over
  // pale sand and zone tints, on the minimap as well as the full map.
  for (const [col, wd] of [['rgba(58,38,0,0.85)', width + 2.2], ['#ffd166', width]]) {
    ctx.strokeStyle = col; ctx.lineWidth = wd; ctx.setLineDash([2, 8]); ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x0 + S.hero.x * sc, y0 + S.hero.y * sc);
    ctx.lineTo(x0 + S.questTarget.x * sc, y0 + S.questTarget.y * sc);
    ctx.stroke(); ctx.setLineDash([]);
  }
  const qx = x0 + S.questTarget.x * sc, qy = y0 + S.questTarget.y * sc;
  ctx.fillStyle = '#ffd166'; ctx.strokeStyle = '#8a5a00'; ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(qx, qy - diamond); ctx.lineTo(qx + diamond * 0.64, qy); ctx.lineTo(qx, qy + diamond); ctx.lineTo(qx - diamond * 0.64, qy);
  ctx.closePath(); ctx.fill(); ctx.stroke();
}

// Detailed minimap: zone tints, ring road and spokes, coloured district
// dots (dim until discovered), vista ◎ marks, route and hero arrow.
function drawMinimap(ctx, S) {
  const mw = 216, mh = 150, x0 = S.w - mw - 14, y0 = 14, sc = mw / WORLD.w;
  panel(ctx, x0 - 6, y0 - 6, mw + 12, mh + 12);
  paintIslandBase(ctx, x0, y0, sc);
  paintRoads(ctx, x0, y0, sc, 2.2);
  for (const p of PLACES) {
    const known = S.discovered?.has(p.id);
    ctx.fillStyle = known ? '#ffffff' : 'rgba(255,255,255,0.45)';
    ctx.strokeStyle = '#33415c'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(x0 + p.x * sc, y0 + p.y * sc, 3.2, 0, TAU); ctx.fill(); ctx.stroke();
  }
  ctx.fillStyle = '#4cc9f0';
  for (const v of VISTAS) {
    if (S.vistas?.has(v.id)) continue;
    ctx.beginPath(); ctx.arc(x0 + v.x * sc, y0 + v.y * sc, 2.4, 0, TAU); ctx.fill();
  }
  paintRoute(ctx, S, x0, y0, sc, 3.1, 6.5);
  const hx = x0 + S.hero.x * sc, hy = y0 + S.hero.y * sc, ha = S.heading ?? -Math.PI / 2;
  ctx.fillStyle = '#d90429'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(hx + Math.cos(ha) * 8, hy + Math.sin(ha) * 8);
  ctx.lineTo(hx + Math.cos(ha + 2.5) * 6, hy + Math.sin(ha + 2.5) * 6);
  ctx.lineTo(hx + Math.cos(ha - 2.5) * 6, hy + Math.sin(ha - 2.5) * 6);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = 'rgba(14,20,32,0.82)';
  ctx.beginPath(); ctx.roundRect(x0 + 4, y0 + 4, 40, 20, 6); ctx.fill();
  ctx.fillStyle = '#ffd166'; ctx.font = '800 14px system-ui'; ctx.textAlign = 'left';
  ctx.fillText('N ↑', x0 + 10, y0 + 19);
}

// Full island map: every district labelled, discovered ones checked,
// vista points marked ◎, route drawn, compass rose and footer stats.
export function drawFullMap(ctx, S) {
  const { w, h } = S;
  ctx.fillStyle = 'rgba(8,14,24,0.74)'; ctx.fillRect(0, 0, w, h);
  const mw = Math.min(w - 140, (h - 190) * (WORLD.w / WORLD.h)), mh = mw * (WORLD.h / WORLD.w);
  const x0 = (w - mw) / 2, y0 = (h - mh) / 2 + 22, sc = mw / WORLD.w;
  panel(ctx, x0 - 18, y0 - 66, mw + 36, mh + 104, 0.97);
  ctx.textAlign = 'center'; ctx.fillStyle = '#ffd166'; ctx.font = '800 29px system-ui';
  ctx.fillText('ARUNIKA ISLES — ISLAND MAP', w / 2, y0 - 26);
  paintIslandBase(ctx, x0, y0, sc);
  paintRoads(ctx, x0, y0, sc, 4.5);
  paintRoute(ctx, S, x0, y0, sc, 4);
  for (const v of VISTAS) {
    const vx = x0 + v.x * sc, vy = y0 + v.y * sc;
    ctx.fillStyle = S.vistas?.has(v.id) ? '#ffd166' : '#4cc9f0';
    ctx.font = '700 15px system-ui'; ctx.textAlign = 'center';
    ctx.fillText('◎', vx, vy + 5);
  }
  const LABEL_OFF = { plaza: [0, -42], market: [8, 14], beach: [-10, -42], harbor: [12, 14], snow: [0, 14], observatory: [0, -42], forest: [0, 14], castle: [0, 14] };
  for (const p of PLACES) {
    const px = x0 + p.x * sc, py = y0 + p.y * sc;
    ctx.fillStyle = '#fff'; ctx.strokeStyle = '#33415c'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(px, py, 6, 0, TAU); ctx.fill(); ctx.stroke();
    if (S.discovered?.has(p.id)) {
      ctx.fillStyle = '#2a9d8f'; ctx.font = '800 13px system-ui'; ctx.textAlign = 'center';
      ctx.fillText('✓', px + 11, py - 6);
    }
  }
  ctx.fillStyle = '#d90429'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(x0 + S.hero.x * sc, y0 + S.hero.y * sc, 8, 0, TAU); ctx.fill(); ctx.stroke();
  for (const p of PLACES) {
    const px = x0 + p.x * sc, py = y0 + p.y * sc;
    const [ox, oy] = LABEL_OFF[p.id] || [0, 14];
    ctx.font = '700 15.5px system-ui'; ctx.textAlign = 'center';
    const label = S.discovered?.has(p.id) ? `${p.name} ✓` : p.name;
    const tw = ctx.measureText(label).width + 14;
    ctx.fillStyle = 'rgba(16,22,34,0.85)';
    ctx.beginPath(); ctx.roundRect(px + ox - tw / 2, py + oy, tw, 23, 7); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.fillText(label, px + ox, py + oy + 16);
  }
  // Compass rose, top-right of the map
  const rx = x0 + mw - 34, ry = y0 + 40;
  ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(rx, ry, 24, 0, TAU); ctx.stroke();
  ctx.fillStyle = '#ffd166';
  ctx.beginPath(); ctx.moveTo(rx, ry - 22); ctx.lineTo(rx + 6, ry); ctx.lineTo(rx - 6, ry); ctx.closePath(); ctx.fill();
  ctx.font = '800 14px system-ui'; ctx.textAlign = 'center'; ctx.fillText('N', rx, ry - 30);
  ctx.fillStyle = '#cdd6e4'; ctx.font = '600 15px system-ui';
  ctx.fillText(
    `★ ${S.shardsGot}/24 shards · ⌂ ${S.discovered?.size ?? 0}/12 districts · ◎ ${S.vistas?.size ?? 0}/6 vistas · Quest ${Math.min(S.quest + 1, 8)}/8 · Lv ${S.level ?? 1} · Press M to close`,
    w / 2, y0 + mh + 26);
}
