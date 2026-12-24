// ARUNIKA ISLES — all drawing: sea, terrain, roads, extruded buildings,
// landmark art, people, vehicles, HUD, minimap and the full island map.
// Pure canvas, no images, no library.

import { WORLD, PLACES, RING, SPOKES, BUILDINGS, TREES, SHARDS, NPCS, CARS, ringPoint, groundColor, islandDist, place } from './world.js';

const TAU = Math.PI * 2;
function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, ((n >> 16) & 255) * f), g = Math.min(255, ((n >> 8) & 255) * f), b = Math.min(255, (n & 255) * f);
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}

export function drawScene(ctx, S) {
  const { w, h, cam, zoom, t } = S;
  // Sea
  const sea = ctx.createLinearGradient(0, 0, 0, h);
  sea.addColorStop(0, '#1d6f8e'); sea.addColorStop(1, '#124e6b');
  ctx.fillStyle = sea; ctx.fillRect(0, 0, w, h);
  ctx.save();
  ctx.translate(w / 2, h / 2); ctx.scale(zoom, zoom); ctx.translate(-cam.x, -cam.y);
  const vx0 = cam.x - w / zoom / 2 - 90, vx1 = cam.x + w / zoom / 2 + 90;
  const vy0 = cam.y - h / zoom / 2 - 90, vy1 = cam.y + h / zoom / 2 + 90;
  const vis = (x, y, m = 120) => x > vx0 - m && x < vx1 + m && y > vy0 - m && y < vy1 + m;

  // Wave sparkles on the sea
  ctx.strokeStyle = 'rgba(255,255,255,0.20)'; ctx.lineWidth = 2 / zoom;
  for (let i = 0; i < 90; i++) {
    const x = vx0 + ((i * 397.3 + Math.sin(t * 0.7 + i) * 14) % (vx1 - vx0));
    const y = vy0 + ((i * 613.7) % (vy1 - vy0));
    if (islandDist(x, y) < 1.02) continue;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 22, y); ctx.stroke();
  }

  // Terrain tiles
  const TILE = 64;
  for (let gy = Math.floor(vy0 / TILE) * TILE; gy < vy1; gy += TILE) {
    for (let gx = Math.floor(vx0 / TILE) * TILE; gx < vx1; gx += TILE) {
      const c = groundColor(gx + TILE / 2, gy + TILE / 2);
      if (!c) continue;
      const v = 0.96 + (((gx * 31 + gy * 17) % 7) / 7) * 0.08;
      ctx.fillStyle = shade(c, v);
      ctx.fillRect(gx - 1, gy - 1, TILE + 2, TILE + 2);
    }
  }
  // Farm crop rows
  ctx.strokeStyle = 'rgba(90,110,30,0.35)'; ctx.lineWidth = 3;
  for (let i = -6; i <= 6; i++) {
    ctx.beginPath(); ctx.moveTo(1780 + i * 34, 1120); ctx.lineTo(1780 + i * 34, 1540); ctx.stroke();
  }

  // Roads: spokes then ring, with centre dashes
  const road = (pts, close) => {
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.strokeStyle = '#8d7b63'; ctx.lineWidth = 34;
    ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    if (close) ctx.closePath();
    ctx.stroke();
    ctx.strokeStyle = '#a68f6d'; ctx.lineWidth = 27; ctx.stroke();
    ctx.strokeStyle = 'rgba(255,244,214,0.75)'; ctx.lineWidth = 3; ctx.setLineDash([18, 16]); ctx.stroke(); ctx.setLineDash([]);
  };
  for (const s of SPOKES) road(s, false);
  road(RING, true);
  // Plaza paving
  ctx.fillStyle = '#d9c49a'; ctx.beginPath(); ctx.arc(1300, 900, 118, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#b39b6d'; ctx.lineWidth = 4; ctx.stroke();
  ctx.beginPath(); ctx.arc(1300, 900, 74, 0, TAU); ctx.stroke();

  // Route line to the quest marker
  if (S.questTarget) {
    ctx.strokeStyle = 'rgba(255,209,102,0.9)'; ctx.lineWidth = 5; ctx.setLineDash([4, 14]); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(S.hero.x, S.hero.y); ctx.lineTo(S.questTarget.x, S.questTarget.y); ctx.stroke(); ctx.setLineDash([]);
  }
  if (S.waypoint) {
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(S.waypoint.x, S.waypoint.y, 14 + Math.sin(t * 5) * 3, 0, TAU); ctx.stroke();
    ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.arc(S.waypoint.x, S.waypoint.y, 5, 0, TAU); ctx.fill();
  }

  // Depth-sorted world objects
  const objs = [];
  for (const b of BUILDINGS) if (vis(b.x, b.y)) objs.push({ y: b.y + b.d / 2, f: () => drawBuilding(ctx, b, t) });
  for (const tr of TREES) if (vis(tr.x, tr.y)) objs.push({ y: tr.y, f: () => drawTree(ctx, tr, t) });
  for (const p of PLACES) if (vis(p.x, p.y, 340)) objs.push({ y: p.y + 30, f: () => drawLandmark(ctx, p, t, S) });
  for (const s of SHARDS) if (!s.taken && vis(s.x, s.y)) objs.push({ y: s.y, f: () => drawShard(ctx, s, t) });
  for (const n of NPCS) if (vis(n.x, n.y)) objs.push({ y: n.y, f: () => drawPerson(ctx, n.x, n.y, n.hue, t + n.phase, n, S) });
  for (const c of CARS) {
    const p = ringPoint(c.t), q = ringPoint(c.t + 0.004 * c.dir);
    if (vis(p.x, p.y)) objs.push({ y: p.y, f: () => drawCar(ctx, p.x, p.y, Math.atan2(q.y - p.y, q.x - p.x), c.color) });
  }
  if (vis(S.jeep.x, S.jeep.y)) objs.push({ y: S.jeep.y, f: () => drawJeep(ctx, S.jeep, t) });
  if (vis(S.boat.x, S.boat.y)) objs.push({ y: S.boat.y, f: () => drawBoat(ctx, S.boat, t) });
  if (S.mode === 'foot') objs.push({ y: S.hero.y, f: () => drawPerson(ctx, S.hero.x, S.hero.y - S.hero.z, 0.02, t * 2, null, S, true) });
  objs.sort((a, b) => a.y - b.y).forEach((o) => o.f());
  for (const p of PLACES) if (vis(p.x, p.y, 340)) drawPlaceLabel(ctx, p, S);
  if (S.nearNpc && vis(S.nearNpc.x, S.nearNpc.y)) drawSpeech(ctx, S.nearNpc);

  // Quest marker beacon
  if (S.questTarget) {
    const q = S.questTarget, bob = Math.sin(t * 3) * 8;
    ctx.fillStyle = 'rgba(255,209,102,0.25)';
    ctx.beginPath(); ctx.ellipse(q.x, q.y + 6, 44, 15, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ffd166'; ctx.strokeStyle = '#8a5a00'; ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(q.x, q.y - 96 + bob); ctx.lineTo(q.x + 17, q.y - 124 + bob);
    ctx.lineTo(q.x, q.y - 152 + bob); ctx.lineTo(q.x - 17, q.y - 124 + bob);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#5c3d00'; ctx.font = 'bold 26px system-ui'; ctx.textAlign = 'center';
    ctx.fillText('!', q.x, q.y - 115 + bob);
  }

  // Gulls over the harbour
  ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 2.5 / zoom;
  for (let i = 0; i < 9; i++) {
    const a = t * 0.25 + i * 1.7, gx = 1180 + Math.cos(a) * (150 + i * 26), gy = 1500 + Math.sin(a * 1.3) * 90 - 60;
    if (!vis(gx, gy)) continue;
    const flap = Math.sin(t * 9 + i * 2) * 6;
    ctx.beginPath(); ctx.moveTo(gx - 11, gy + flap); ctx.quadraticCurveTo(gx, gy - 5, gx + 11, gy + flap); ctx.stroke();
  }
  ctx.restore();

  // Day-cycle tint (kept gentle so screenshots stay readable)
  const dayF = 0.5 + 0.5 * Math.sin(S.dayT * TAU - Math.PI / 2); // 1 = noon
  if (dayF < 0.92) {
    ctx.fillStyle = `rgba(24,32,86,${(0.92 - dayF) * 0.34})`;
    ctx.fillRect(0, 0, w, h);
  }
  drawHud(ctx, S);
  if (S.mapOpen) drawFullMap(ctx, S);
}

function drawBuilding(ctx, b, t) {
  const x0 = b.x - b.w / 2, y0 = b.y - b.d / 2, lift = b.h;
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.beginPath(); ctx.ellipse(b.x + 8, b.y + b.d / 2 + 4, b.w * 0.62, 12, 0, 0, TAU); ctx.fill();
  // south wall
  ctx.fillStyle = shade(b.wall, 0.82);
  ctx.fillRect(x0, y0 + b.d - lift, b.w, lift);
  // east wall (slanted top edge gives the 2.5D read)
  ctx.fillStyle = shade(b.wall, 0.66);
  ctx.beginPath();
  ctx.moveTo(x0 + b.w, y0 + b.d - lift); ctx.lineTo(x0 + b.w + 14, y0 + b.d - 14 - lift);
  ctx.lineTo(x0 + b.w + 14, y0 + b.d - 14); ctx.lineTo(x0 + b.w, y0 + b.d);
  ctx.closePath(); ctx.fill();
  // roof
  ctx.fillStyle = b.roof;
  ctx.beginPath();
  ctx.moveTo(x0 - 5, y0 + b.d - lift); ctx.lineTo(x0 + b.w / 2, y0 - lift - 16);
  ctx.lineTo(x0 + b.w + 19, y0 + b.d - 14 - lift); ctx.lineTo(x0 + b.w + 5, y0 + b.d + 4 - lift);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = shade(b.roof, 1.18);
  ctx.beginPath();
  ctx.moveTo(x0 - 5, y0 + b.d - lift); ctx.lineTo(x0 + b.w / 2, y0 - lift - 16);
  ctx.lineTo(x0 + b.w + 5, y0 + b.d + 4 - lift); ctx.closePath(); ctx.fill();
  // door + windows
  ctx.fillStyle = '#5b3a29';
  ctx.fillRect(b.x - 7, y0 + b.d - 26, 14, 26);
  ctx.fillStyle = '#ffe9a8';
  for (let i = 0; i < b.windows; i++) {
    const wx = x0 + 8 + (i % 3) * (b.w / 3), wy = y0 + b.d - lift + 14 + Math.floor(i / 3) * 30;
    if (wy < y0 + b.d - 34) ctx.fillRect(wx, wy, 11, 14);
  }
}

function drawTree(ctx, tr, t) {
  const s = tr.s, sway = Math.sin(t * 1.6 + tr.x * 0.05) * 2;
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  ctx.beginPath(); ctx.ellipse(tr.x + 5, tr.y + 3, 17 * s, 6 * s, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#6b4a2f'; ctx.lineWidth = 5 * s; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(tr.x, tr.y); ctx.lineTo(tr.x + sway * 0.4, tr.y - 22 * s); ctx.stroke();
  if (tr.kind === 'pine') {
    for (let i = 0; i < 3; i++) {
      const wdt = (30 - i * 7) * s, yy = tr.y - (16 + i * 17) * s;
      ctx.fillStyle = shade('#2d6a4f', 0.85 + i * 0.14 + tr.hue * 0.1);
      ctx.beginPath(); ctx.moveTo(tr.x + sway - wdt / 2, yy); ctx.lineTo(tr.x + sway, yy - 30 * s); ctx.lineTo(tr.x + sway + wdt / 2, yy); ctx.closePath(); ctx.fill();
    }
  } else if (tr.kind === 'palm') {
    ctx.strokeStyle = '#2a9d8f'; ctx.lineWidth = 4 * s;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + sway * 0.02;
      ctx.beginPath(); ctx.moveTo(tr.x + sway, tr.y - 34 * s);
      ctx.quadraticCurveTo(tr.x + sway + Math.cos(a) * 24 * s, tr.y - 34 * s + Math.sin(a) * 10 * s - 9 * s,
        tr.x + sway + Math.cos(a) * 34 * s, tr.y - 34 * s + Math.sin(a) * 16 * s + 8 * s);
      ctx.stroke();
    }
  } else {
    ctx.fillStyle = shade('#40916c', 0.9 + tr.hue * 0.25);
    ctx.beginPath(); ctx.arc(tr.x + sway, tr.y - 36 * s, 21 * s, 0, TAU); ctx.fill();
    ctx.fillStyle = shade('#52b788', 0.95 + tr.hue * 0.2);
    ctx.beginPath(); ctx.arc(tr.x + sway - 9 * s, tr.y - 46 * s, 14 * s, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(tr.x + sway + 11 * s, tr.y - 44 * s, 12 * s, 0, TAU); ctx.fill();
  }
}

function drawShard(ctx, s, t) {
  const bob = Math.sin(t * 2.6 + s.x) * 5, y = s.y - 26 + bob;
  ctx.fillStyle = 'rgba(255,209,102,0.30)';
  ctx.beginPath(); ctx.ellipse(s.x, s.y + 4, 20, 7, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#ffd166'; ctx.strokeStyle = '#b07d10'; ctx.lineWidth = 2;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i / 10) * TAU, r = i % 2 ? 7 : 16;
    const px = s.x + Math.cos(a) * r, py = y + Math.sin(a) * r;
    i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
  }
  ctx.closePath(); ctx.fill(); ctx.stroke();
}

const SKIN = ['#f2c79b', '#c68642', '#8d5524', '#ffdbac'];
function drawPerson(ctx, x, y, hue, t, npc, S, hero = false) {
  const step = Math.sin(t * 7) * 4;
  ctx.fillStyle = 'rgba(0,0,0,0.20)';
  ctx.beginPath(); ctx.ellipse(x, y + 3, 13, 5, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#33415c'; ctx.lineWidth = 6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x, y - 16); ctx.lineTo(x - 6 + step, y); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x, y - 16); ctx.lineTo(x + 6 - step, y); ctx.stroke();
  const coat = hero ? '#d90429' : `hsl(${(hue * 360) | 0},62%,48%)`;
  ctx.fillStyle = coat;
  ctx.beginPath(); ctx.roundRect(x - 10, y - 40, 20, 27, 7); ctx.fill();
  ctx.strokeStyle = coat; ctx.lineWidth = 5.5;
  ctx.beginPath(); ctx.moveTo(x - 9, y - 34); ctx.lineTo(x - 14, y - 20 + step * 0.7); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x + 9, y - 34); ctx.lineTo(x + 14, y - 20 - step * 0.7); ctx.stroke();
  ctx.fillStyle = SKIN[((hue * 4) | 0) % 4];
  ctx.beginPath(); ctx.arc(x, y - 49, 10, 0, TAU); ctx.fill();
  ctx.fillStyle = hero ? '#ffd166' : '#3a2e2a';
  ctx.beginPath(); ctx.arc(x, y - 53, 10, Math.PI, TAU); ctx.fill();
  if (hero) { ctx.fillStyle = '#ffd166'; ctx.fillRect(x - 10, y - 55, 20, 4); }
}

function drawCar(ctx, x, y, ang, color) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
  ctx.fillStyle = 'rgba(0,0,0,0.20)'; ctx.beginPath(); ctx.ellipse(3, 5, 30, 13, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = color; ctx.beginPath(); ctx.roundRect(-28, -13, 56, 26, 9); ctx.fill();
  ctx.fillStyle = shade(color, 1.25); ctx.beginPath(); ctx.roundRect(-14, -10, 28, 20, 6); ctx.fill();
  ctx.fillStyle = '#bde0fe'; ctx.fillRect(-10, -8, 9, 16); ctx.fillRect(3, -8, 9, 16);
  ctx.fillStyle = '#222';
  for (const [wx, wy] of [[-17, -14], [17, -14], [-17, 14], [17, 14]]) { ctx.beginPath(); ctx.arc(wx, wy, 6, 0, TAU); ctx.fill(); }
  ctx.fillStyle = '#fff3b0'; ctx.fillRect(25, -9, 4, 6); ctx.fillRect(25, 3, 4, 6);
  ctx.restore();
}
function drawJeep(ctx, j, t) {
  ctx.save(); ctx.translate(j.x, j.y); ctx.rotate(j.ang);
  ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.beginPath(); ctx.ellipse(3, 6, 34, 15, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#e76f51'; ctx.beginPath(); ctx.roundRect(-32, -15, 64, 30, 8); ctx.fill();
  ctx.fillStyle = '#c1442e'; ctx.beginPath(); ctx.roundRect(-18, -12, 30, 24, 5); ctx.fill();
  ctx.fillStyle = '#bde0fe'; ctx.fillRect(4, -10, 8, 20);
  ctx.fillStyle = '#ffe9a8'; ctx.fillRect(-30, -11, 12, 22); // cargo crate (the parcel)
  ctx.strokeStyle = '#8a5a2b'; ctx.lineWidth = 2; ctx.strokeRect(-30, -11, 12, 22);
  ctx.fillStyle = '#1d1d1d';
  for (const [wx, wy] of [[-20, -16], [20, -16], [-20, 16], [20, 16]]) { ctx.beginPath(); ctx.arc(wx, wy, 8, 0, TAU); ctx.fill(); }
  ctx.fillStyle = '#fff3b0'; ctx.fillRect(29, -11, 4, 7); ctx.fillRect(29, 4, 4, 7);
  ctx.fillStyle = '#f2c79b'; ctx.beginPath(); ctx.arc(-2, 0, 9, 0, TAU); ctx.fill();
  ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.arc(-2, 0, 9, Math.PI, TAU); ctx.fill();
  ctx.restore();
}
function drawBoat(ctx, b, t) {
  const bob = Math.sin(t * 2 + b.x * 0.01) * 3;
  ctx.save(); ctx.translate(b.x, b.y + bob); ctx.rotate(b.ang);
  ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.beginPath(); ctx.ellipse(-6, 8, 44, 13, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#7f5539';
  ctx.beginPath(); ctx.moveTo(-38, -13); ctx.lineTo(30, -13); ctx.lineTo(46, 0); ctx.lineTo(30, 13); ctx.lineTo(-38, 13); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#a47148'; ctx.fillRect(-34, -10, 62, 20);
  ctx.strokeStyle = '#5b3a29'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(2, 0); ctx.lineTo(2, -52); ctx.stroke();
  ctx.fillStyle = '#fff8e7';
  ctx.beginPath(); ctx.moveTo(5, -50); ctx.lineTo(5, -8); ctx.lineTo(34, -8); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#d90429';
  ctx.beginPath(); ctx.moveTo(2, -52); ctx.lineTo(20, -46); ctx.lineTo(2, -40); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#f2c79b'; ctx.beginPath(); ctx.arc(-16, 0, 9, 0, TAU); ctx.fill();
  ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.arc(-16, 0, 9, Math.PI, TAU); ctx.fill();
  ctx.restore();
}

function drawPlaceLabel(ctx, p, S) {
  ctx.font = '700 19px system-ui'; ctx.textAlign = 'center';
  const tw = ctx.measureText(p.name).width + 20;
  // Suppress labels that would be clipped by the frame edge or hidden
  // under a HUD panel: a half-readable label is worse than none.
  const sx = S.w / 2 + (p.x - S.cam.x) * S.zoom, sy = S.h / 2 + (p.y + 44 - S.cam.y) * S.zoom;
  const hw = (tw / 2) * S.zoom, hh = 27 * S.zoom;
  if (sx - hw < 6 || sx + hw > S.w - 6 || sy < 6 || sy + hh > S.h - 6) return;
  const hud = [[8, 8, 354, 116], [S.w / 2 - 273, 8, 546, 116], [S.w - 264, 8, 256, 192], [8, S.h - 116, 494, 108]];
  if (hud.some(([hx, hy, hw2, hh2]) => sx + hw > hx && sx - hw < hx + hw2 && sy + hh > hy && sy < hy + hh2)) return;
  ctx.fillStyle = 'rgba(20,26,38,0.72)';
  ctx.beginPath(); ctx.roundRect(p.x - tw / 2, p.y + 44, tw, 27, 8); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.fillText(p.name, p.x, p.y + 63);
}
function drawSpeech(ctx, npc) {
  ctx.font = '600 15px system-ui'; ctx.textAlign = 'center';
  const label = `${npc.name}: \u201C${npc.line}\u201D`;
  const wdt = ctx.measureText(label).width + 22;
  ctx.fillStyle = 'rgba(20,26,38,0.92)';
  ctx.beginPath(); ctx.roundRect(npc.x - wdt / 2, npc.y - 108, wdt, 30, 9); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.fillText(label, npc.x, npc.y - 88);
}
function drawLandmark(ctx, p, t, S) {
  const { x, y } = p;
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  ctx.beginPath(); ctx.ellipse(x + 10, y + 26, 74, 18, 0, 0, TAU); ctx.fill();
  if (p.kind === 'clocktower') {
    ctx.fillStyle = '#e8dcc3'; ctx.fillRect(x - 30, y - 190, 60, 216);
    ctx.fillStyle = '#cbb98f'; ctx.fillRect(x + 18, y - 190, 12, 216);
    ctx.fillStyle = '#3d5a80';
    ctx.beginPath(); ctx.moveTo(x - 42, y - 190); ctx.lineTo(x, y - 262); ctx.lineTo(x + 42, y - 190); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.arc(x, y - 268, 7, 0, TAU); ctx.fill();
    ctx.fillStyle = '#fff8e7'; ctx.beginPath(); ctx.arc(x, y - 148, 25, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#33415c'; ctx.lineWidth = 4; ctx.stroke();
    ctx.lineWidth = 4; ctx.lineCap = 'round';
    const [hh, mm] = (S?.clock || '09:41').split(':').map(Number);
    const ha = ((hh % 12) + mm / 60) / 12 * TAU - Math.PI / 2, ma = mm / 60 * TAU - Math.PI / 2;
    ctx.beginPath(); ctx.moveTo(x, y - 148); ctx.lineTo(x + Math.cos(ha) * 13, y - 148 + Math.sin(ha) * 13); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x, y - 148); ctx.lineTo(x + Math.cos(ma) * 19, y - 148 + Math.sin(ma) * 19); ctx.stroke();
    ctx.fillStyle = '#5b3a29'; ctx.beginPath(); ctx.roundRect(x - 13, y - 52, 26, 78, 12); ctx.fill();
    // fountain in front
    ctx.fillStyle = '#7fc8bc'; ctx.beginPath(); ctx.ellipse(x, y + 66, 52, 17, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#e9f5f2'; ctx.lineWidth = 3;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath(); ctx.moveTo(x, y + 40);
      ctx.quadraticCurveTo(x + i * 16, y + 8 + Math.sin(t * 4 + i) * 3, x + i * 22, y + 62); ctx.stroke();
    }
  } else if (p.kind === 'lighthouse') {
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = i % 2 ? '#d90429' : '#fff8e7';
      const wdt = 54 - i * 5;
      ctx.fillRect(x - wdt / 2, y - 34 - i * 42, wdt, 42);
    }
    ctx.fillStyle = '#33415c'; ctx.fillRect(x - 24, y - 272, 48, 30);
    ctx.fillStyle = '#ffe66d'; ctx.beginPath(); ctx.arc(x, y - 257, 13, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,230,109,0.30)';
    const a = t * 0.5;
    ctx.beginPath(); ctx.moveTo(x, y - 257);
    ctx.lineTo(x + Math.cos(a) * 330, y - 257 + Math.sin(a) * 120 - 46);
    ctx.lineTo(x + Math.cos(a) * 330, y - 257 + Math.sin(a) * 120 + 46);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#33415c';
    ctx.beginPath(); ctx.moveTo(x - 32, y - 272); ctx.lineTo(x, y - 312); ctx.lineTo(x + 32, y - 272); ctx.closePath(); ctx.fill();
    // pier + moored boats
    ctx.fillStyle = '#8a6a48'; ctx.fillRect(x - 150, y + 92, 300, 20);
    ctx.strokeStyle = '#6b4a2f'; ctx.lineWidth = 3;
    for (let i = 0; i < 8; i++) { ctx.beginPath(); ctx.moveTo(x - 140 + i * 40, y + 92); ctx.lineTo(x - 140 + i * 40, y + 112); ctx.stroke(); }
  } else if (p.kind === 'volcano') {
    ctx.fillStyle = '#5d4a42';
    ctx.beginPath(); ctx.moveTo(x - 240, y + 60); ctx.lineTo(x - 60, y - 250); ctx.lineTo(x + 60, y - 250); ctx.lineTo(x + 240, y + 60); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#6f594d';
    ctx.beginPath(); ctx.moveTo(x, y - 250); ctx.lineTo(x + 60, y - 250); ctx.lineTo(x + 240, y + 60); ctx.lineTo(x + 60, y + 60); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ff6b35'; ctx.beginPath(); ctx.ellipse(x, y - 248, 58, 15, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.ellipse(x, y - 250, 34, 9, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#ff6b35'; ctx.lineWidth = 9; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x - 18, y - 238); ctx.quadraticCurveTo(x - 52, y - 120, x - 96, y + 30); ctx.stroke();
    ctx.strokeStyle = '#ffb703'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(x - 18, y - 238); ctx.quadraticCurveTo(x - 52, y - 120, x - 96, y + 30); ctx.stroke();
    for (let i = 0; i < 5; i++) {
      const sy = y - 285 - ((t * 26 + i * 34) % 150);
      ctx.fillStyle = `rgba(240,240,240,${0.5 - (y - 285 - sy) / 340})`;
      ctx.beginPath(); ctx.arc(x + Math.sin(t + i * 2) * 16 + (y - 285 - sy) * 0.24, sy, 17 + (y - 285 - sy) * 0.13, 0, TAU); ctx.fill();
    }
    // shrine gate + brazier at the foot
    ctx.fillStyle = '#b23a48';
    ctx.fillRect(x - 86, y + 6, 13, 74); ctx.fillRect(x + 73, y + 6, 13, 74);
    ctx.fillRect(x - 104, y - 8, 208, 15); ctx.fillRect(x - 88, y + 22, 176, 10);
    ctx.fillStyle = '#3a2e2a'; ctx.beginPath(); ctx.ellipse(x, y + 74, 26, 10, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ff9f1c';
    ctx.beginPath(); ctx.moveTo(x - 13, y + 72); ctx.quadraticCurveTo(x, y + 30 + Math.sin(t * 8) * 6, x + 13, y + 72); ctx.closePath(); ctx.fill();
  } else if (p.kind === 'castle') {
    ctx.fillStyle = '#9aa5b1'; ctx.fillRect(x - 120, y - 120, 240, 150);
    ctx.fillStyle = '#7d8794'; ctx.fillRect(x + 70, y - 120, 50, 150);
    for (const tx of [-120, 84]) {
      ctx.fillStyle = '#aeb8c2'; ctx.fillRect(x + tx, y - 196, 52, 226);
      ctx.fillStyle = '#3d5a80';
      ctx.beginPath(); ctx.moveTo(x + tx - 8, y - 196); ctx.lineTo(x + tx + 26, y - 262); ctx.lineTo(x + tx + 60, y - 196); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#d90429';
      ctx.beginPath(); ctx.moveTo(x + tx + 26, y - 262); ctx.lineTo(x + tx + 58, y - 252 + Math.sin(t * 5 + tx) * 3); ctx.lineTo(x + tx + 26, y - 242); ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = '#8d99ae';
    for (let i = 0; i < 8; i++) ctx.fillRect(x - 118 + i * 31, y - 140, 17, 22);
    ctx.fillStyle = '#3a2e2a'; ctx.beginPath(); ctx.roundRect(x - 30, y - 66, 60, 96, 26); ctx.fill();
    ctx.fillStyle = '#ffe9a8';
    for (const [wx, wy] of [[-86, -92], [-40, -92], [40, -92], [86, -92], [-94, -160], [110, -160]]) ctx.fillRect(x + wx, y + wy, 13, 19);
  } else if (p.kind === 'snowpeak') {
    ctx.fillStyle = '#a8c3d1';
    ctx.beginPath(); ctx.moveTo(x - 230, y + 70); ctx.lineTo(x, y - 300); ctx.lineTo(x + 230, y + 70); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#8fb0c2';
    ctx.beginPath(); ctx.moveTo(x, y - 300); ctx.lineTo(x + 230, y + 70); ctx.lineTo(x + 40, y + 70); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.moveTo(x - 74, y - 182); ctx.lineTo(x, y - 300); ctx.lineTo(x + 74, y - 182);
    ctx.lineTo(x + 36, y - 206); ctx.lineTo(x + 4, y - 178); ctx.lineTo(x - 34, y - 208); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#d90429'; ctx.fillRect(x - 3, y - 336, 6, 38);
    ctx.beginPath(); ctx.moveTo(x + 3, y - 336); ctx.lineTo(x + 34, y - 328 + Math.sin(t * 6) * 3); ctx.lineTo(x + 3, y - 318); ctx.closePath(); ctx.fill();
  } else if (p.kind === 'observatory') {
    ctx.fillStyle = '#e8e4da'; ctx.fillRect(x - 76, y - 92, 152, 122);
    ctx.fillStyle = '#c9c2b2'; ctx.fillRect(x + 40, y - 92, 36, 122);
    ctx.fillStyle = '#5e7a8a';
    ctx.beginPath(); ctx.arc(x, y - 92, 82, Math.PI, TAU); ctx.fill();
    ctx.fillStyle = '#48626f'; ctx.fillRect(x - 13, y - 196, 26, 108);
    ctx.save(); ctx.translate(x, y - 150); ctx.rotate(-0.62);
    ctx.fillStyle = '#d9d9d9'; ctx.fillRect(0, -13, 128, 26);
    ctx.fillStyle = '#8d99ae'; ctx.fillRect(104, -16, 24, 32);
    ctx.restore();
    ctx.fillStyle = '#5b3a29'; ctx.fillRect(x - 14, y - 44, 28, 74);
    ctx.fillStyle = '#ffe9a8'; ctx.fillRect(x - 58, y - 66, 16, 20); ctx.fillRect(x + 44, y - 66, 16, 20);
  } else if (p.kind === 'windmill') {
    ctx.fillStyle = '#f1e6cf';
    ctx.beginPath(); ctx.moveTo(x - 44, y + 40); ctx.lineTo(x - 26, y - 150); ctx.lineTo(x + 26, y - 150); ctx.lineTo(x + 44, y + 40); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#bc6c25';
    ctx.beginPath(); ctx.moveTo(x - 34, y - 150); ctx.lineTo(x, y - 196); ctx.lineTo(x + 34, y - 150); ctx.closePath(); ctx.fill();
    ctx.save(); ctx.translate(x, y - 138); ctx.rotate(t * 0.55);
    for (let i = 0; i < 4; i++) {
      ctx.rotate(Math.PI / 2);
      ctx.fillStyle = '#fff8e7'; ctx.strokeStyle = '#8a6a48'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(14, -104); ctx.lineTo(40, -104); ctx.lineTo(16, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
    ctx.fillStyle = '#5b3a29'; ctx.beginPath(); ctx.arc(x, y - 138, 10, 0, TAU); ctx.fill();
    ctx.fillRect(x - 12, y - 6, 24, 46);
  } else if (p.kind === 'cave') {
    ctx.fillStyle = '#6c757d';
    ctx.beginPath(); ctx.moveTo(x - 150, y + 50); ctx.quadraticCurveTo(x - 120, y - 150, x, y - 170);
    ctx.quadraticCurveTo(x + 130, y - 150, x + 150, y + 50); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#212529';
    ctx.beginPath(); ctx.moveTo(x - 52, y + 50); ctx.quadraticCurveTo(x - 46, y - 84, x, y - 92);
    ctx.quadraticCurveTo(x + 46, y - 84, x + 52, y + 50); ctx.closePath(); ctx.fill();
    const cry = (cx, cy, s, col) => {
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.moveTo(cx, cy - 44 * s); ctx.lineTo(cx + 13 * s, cy); ctx.lineTo(cx - 13 * s, cy); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.beginPath(); ctx.moveTo(cx, cy - 44 * s); ctx.lineTo(cx + 6 * s, cy); ctx.lineTo(cx - 4 * s, cy); ctx.closePath(); ctx.fill();
    };
    cry(x - 92, y + 44, 1.25, '#9d4edd'); cry(x + 96, y + 46, 1.05, '#4cc9f0');
    cry(x - 66, y + 52, 0.8, '#f72585'); cry(x + 70, y + 54, 0.7, '#9d4edd');
    cry(x - 26, y + 40, 0.55, '#4cc9f0');
  } else if (p.kind === 'market') {
    for (let i = 0; i < 5; i++) {
      const sx = x - 150 + i * 74, sy = y + (i % 2) * 56 - 10;
      const col = ['#d90429', '#2a9d8f', '#f4a261', '#4361ee', '#e9c46a'][i];
      ctx.fillStyle = '#8a6a48'; ctx.fillRect(sx - 30, sy, 60, 30);
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.moveTo(sx - 40, sy - 6); ctx.lineTo(sx, sy - 44); ctx.lineTo(sx + 40, sy - 6); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      for (let k = -2; k <= 2; k++) { ctx.beginPath(); ctx.moveTo(sx + k * 15 - 6, sy - 6 - (2 - Math.abs(k)) * 8); ctx.lineTo(sx + k * 15 + 6, sy - 6 - (2 - Math.abs(k)) * 8); ctx.lineTo(sx + k * 15, sy - 20 - (2 - Math.abs(k)) * 8); ctx.closePath(); ctx.fill(); }
      ctx.fillStyle = ['#ffb703', '#90e0a8', '#ff8fa3', '#ffd6a5', '#caffbf'][i];
      for (let k = 0; k < 5; k++) { ctx.beginPath(); ctx.arc(sx - 20 + k * 10, sy + 12, 5.5, 0, TAU); ctx.fill(); }
    }
    ctx.strokeStyle = '#5b3a29'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(x - 190, y - 96); ctx.quadraticCurveTo(x, y - 56, x + 190, y - 96); ctx.stroke();
    for (let i = 0; i < 11; i++) {
      const fx = x - 180 + i * 36, fy = y - 92 + Math.sin((i / 10) * Math.PI) * 26;
      ctx.fillStyle = ['#d90429', '#ffd166', '#2a9d8f', '#4361ee'][i % 4];
      ctx.beginPath(); ctx.moveTo(fx, fy); ctx.lineTo(fx + 15, fy + 2); ctx.lineTo(fx + 7, fy + 17); ctx.closePath(); ctx.fill();
    }
  } else if (p.kind === 'farm') {
    ctx.fillStyle = '#b23a48'; ctx.fillRect(x - 86, y - 96, 172, 126);
    ctx.fillStyle = '#8c2f39'; ctx.fillRect(x + 48, y - 96, 38, 126);
    ctx.fillStyle = '#6d6875';
    ctx.beginPath(); ctx.moveTo(x - 100, y - 96); ctx.lineTo(x, y - 168); ctx.lineTo(x + 100, y - 96); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fff8e7'; ctx.fillRect(x - 30, y - 58, 60, 88);
    ctx.strokeStyle = '#b23a48'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(x - 30, y - 58); ctx.lineTo(x + 30, y + 30); ctx.moveTo(x + 30, y - 58); ctx.lineTo(x - 30, y + 30); ctx.stroke();
    ctx.fillStyle = '#c9c2b2'; ctx.fillRect(x + 118, y - 150, 44, 180);
    ctx.fillStyle = '#8d99ae'; ctx.beginPath(); ctx.arc(x + 140, y - 150, 24, Math.PI, TAU); ctx.fill();
    // hay bales
    ctx.fillStyle = '#e9c46a';
    for (const [hx, hy] of [[-150, 46], [-112, 62], [150, 58]]) {
      ctx.beginPath(); ctx.ellipse(x + hx, y + hy, 26, 17, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#c9a227'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.ellipse(x + hx, y + hy, 15, 9, 0, 0, TAU); ctx.stroke();
    }
  } else if (p.kind === 'forest') {
    ctx.fillStyle = '#7f5539'; ctx.fillRect(x - 12, y - 60, 24, 92);
    ctx.fillStyle = '#5b3a29'; ctx.fillRect(x - 66, y - 116, 132, 18);
    ctx.fillStyle = '#ffe9a8'; ctx.font = 'bold 21px system-ui'; ctx.textAlign = 'center';
    ctx.fillText('PINE FOREST', x, y - 102);
  } else if (p.kind === 'beach') {
    for (let i = 0; i < 4; i++) {
      const ux = x - 120 + i * 78, uy = y + (i % 2) * 34;
      ctx.strokeStyle = '#8a6a48'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(ux, uy + 26); ctx.lineTo(ux + 6, uy - 26); ctx.stroke();
      ctx.fillStyle = ['#ef476f', '#ffd166', '#06d6a0', '#118ab2'][i];
      ctx.beginPath(); ctx.moveTo(ux - 40, uy - 22); ctx.quadraticCurveTo(ux + 6, uy - 58, ux + 52, uy - 22);
      ctx.quadraticCurveTo(ux + 28, uy - 34, ux + 6, uy - 24); ctx.quadraticCurveTo(ux - 16, uy - 34, ux - 40, uy - 22); ctx.fill();
    }
  }

}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(16,22,34,0.78)';
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 1.5; ctx.stroke();
}

function drawHud(ctx, S) {
  const { w, h } = S;
  // Title + progress, top-left
  panel(ctx, 16, 16, 330, 92);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd166'; ctx.font = '800 27px system-ui';
  ctx.fillText('ARUNIKA ISLES', 34, 52);
  ctx.fillStyle = '#e8edf5'; ctx.font = '600 16px system-ui';
  ctx.fillText(`★ ${S.shardsGot}/24 shards    Quest ${Math.min(S.quest + 1, 8)}/8    ${S.clock}`, 34, 82);
  // Quest card, top-centre
  const q = S.questCard;
  panel(ctx, w / 2 - 265, 16, 530, 92);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd166'; ctx.font = '800 21px system-ui';
  ctx.fillText(q.title, w / 2, 50);
  ctx.fillStyle = '#e8edf5'; ctx.font = '500 16.5px system-ui';
  ctx.fillText(q.text, w / 2, 80);
  // Controls, bottom-left
  panel(ctx, 16, h - 108, 478, 92);
  ctx.textAlign = 'left'; ctx.fillStyle = '#cdd6e4'; ctx.font = '500 14.5px system-ui';
  ctx.fillText('WASD / arrows — move      Shift — sprint      Space — jump', 32, h - 76);
  ctx.fillText('E — jeep / boat / talk      Click — waypoint      Wheel — zoom', 32, h - 50);
  ctx.fillText('M — island map      H — help', 32, h - 24);
  // Mode chip, bottom-centre
  if (S.toast) {
    ctx.font = '700 19px system-ui'; ctx.textAlign = 'center';
    const tw = ctx.measureText(S.toast).width + 40;
    panel(ctx, w / 2 - tw / 2, h - 152, tw, 46);
    ctx.fillStyle = '#fff'; ctx.fillText(S.toast, w / 2, h - 122);
  }
  drawMinimap(ctx, S);
  if (S.helpOpen) {
    panel(ctx, w / 2 - 330, h / 2 - 210, 660, 420);
    ctx.textAlign = 'center'; ctx.fillStyle = '#ffd166'; ctx.font = '800 30px system-ui';
    ctx.fillText('Welcome to Arunika Isles', w / 2, h / 2 - 158);
    ctx.fillStyle = '#e8edf5'; ctx.font = '500 19px system-ui';
    const lines = [
      'One island, twelve named places, eight errands, 24 star shards.',
      'Follow the golden beacon and the dotted route to each errand.',
      'Take the orange jeep on land and the sailboat on the water (E).',
      'Click anywhere to walk or drive there. Scroll to zoom.',
      'Press M for the full island map. Talk to townsfolk with E.',
      'Finish all eight errands at Castle Hill to become an islander.',
      '', 'Press H or click to start exploring.',
    ];
    lines.forEach((l, i) => ctx.fillText(l, w / 2, h / 2 - 106 + i * 36));
  }
}

function islandPath(ctx, ox, oy, scale) {
  ctx.beginPath();
  for (let i = 0; i <= 64; i++) {
    const a = (i / 64) * TAU;
    const px = ox + (WORLD.cx + Math.cos(a) * WORLD.rx) * scale;
    const py = oy + (WORLD.cy + Math.sin(a) * WORLD.ry) * scale;
    i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
  }
  ctx.closePath();
}

function drawMinimap(ctx, S) {
  const mw = 232, mh = 168, x0 = S.w - mw - 16, y0 = 16, sc = mw / WORLD.w;
  panel(ctx, x0 - 8, y0 - 8, mw + 16, mh + 16);
  ctx.fillStyle = '#175d7d'; ctx.fillRect(x0, y0, mw, mh);
  islandPath(ctx, x0, y0, sc); ctx.fillStyle = '#7fb069'; ctx.fill();
  ctx.strokeStyle = '#a68f6d'; ctx.lineWidth = 2.5;
  ctx.beginPath();
  RING.forEach((p, i) => (i ? ctx.lineTo(x0 + p.x * sc, y0 + p.y * sc) : ctx.moveTo(x0 + p.x * sc, y0 + p.y * sc)));
  ctx.closePath(); ctx.stroke();
  for (const p of PLACES) {
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x0 + p.x * sc, y0 + p.y * sc, 3, 0, TAU); ctx.fill();
  }
  if (S.questTarget) {
    ctx.fillStyle = '#ffd166'; ctx.strokeStyle = '#8a5a00'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(x0 + S.questTarget.x * sc, y0 + S.questTarget.y * sc, 6.5, 0, TAU); ctx.fill(); ctx.stroke();
  }
  ctx.fillStyle = '#d90429'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(x0 + S.hero.x * sc, y0 + S.hero.y * sc, 5.5, 0, TAU); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#fff'; ctx.font = '800 14px system-ui'; ctx.textAlign = 'left';
  ctx.fillText('N ↑', x0 + 6, y0 + 18);
}

function drawFullMap(ctx, S) {
  const { w, h } = S;
  ctx.fillStyle = 'rgba(8,14,24,0.72)'; ctx.fillRect(0, 0, w, h);
  const mw = Math.min(w - 120, (h - 176) * (WORLD.w / WORLD.h)), mh = mw * (WORLD.h / WORLD.w);
  const x0 = (w - mw) / 2, y0 = (h - mh) / 2 + 16, sc = mw / WORLD.w;
  panel(ctx, x0 - 18, y0 - 64, mw + 36, mh + 92);
  ctx.textAlign = 'center'; ctx.fillStyle = '#ffd166'; ctx.font = '800 30px system-ui';
  ctx.fillText('ARUNIKA ISLES — ISLAND MAP', w / 2, y0 - 24);
  ctx.fillStyle = '#175d7d'; ctx.fillRect(x0, y0, mw, mh);
  islandPath(ctx, x0, y0, sc); ctx.fillStyle = '#7fb069'; ctx.fill();
  ctx.strokeStyle = '#ecd9a0'; ctx.lineWidth = 7; ctx.stroke();
  // zone tints
  const tint = (id, r, col) => { const p = place(id); ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x0 + p.x * sc, y0 + p.y * sc, r * sc, 0, TAU); ctx.fill(); };
  tint('volcano', 230, 'rgba(107,90,82,0.75)'); tint('snow', 210, 'rgba(238,243,246,0.9)');
  tint('forest', 340, 'rgba(45,106,79,0.55)'); tint('farm', 260, 'rgba(183,194,94,0.65)');
  tint('plaza', 330, 'rgba(203,185,143,0.6)');
  ctx.strokeStyle = '#8d7b63'; ctx.lineWidth = 5; ctx.lineJoin = 'round';
  for (const s of SPOKES) {
    ctx.beginPath(); s.forEach((p, i) => (i ? ctx.lineTo(x0 + p.x * sc, y0 + p.y * sc) : ctx.moveTo(x0 + p.x * sc, y0 + p.y * sc))); ctx.stroke();
  }
  ctx.beginPath();
  RING.forEach((p, i) => (i ? ctx.lineTo(x0 + p.x * sc, y0 + p.y * sc) : ctx.moveTo(x0 + p.x * sc, y0 + p.y * sc)));
  ctx.closePath(); ctx.stroke();
  // route
  if (S.questTarget) {
    ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 4; ctx.setLineDash([3, 10]); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x0 + S.hero.x * sc, y0 + S.hero.y * sc);
    ctx.lineTo(x0 + S.questTarget.x * sc, y0 + S.questTarget.y * sc); ctx.stroke(); ctx.setLineDash([]);
  }
  const LABEL_OFF = { plaza: [0, -40], market: [6, 12], beach: [-8, -40], harbor: [10, 12], snow: [0, 12], observatory: [0, -40] };
  for (const p of PLACES) {
    const px = x0 + p.x * sc, py = y0 + p.y * sc;
    ctx.fillStyle = '#fff'; ctx.strokeStyle = '#33415c'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(px, py, 6, 0, TAU); ctx.fill(); ctx.stroke();
  }
  ctx.fillStyle = '#d90429'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(x0 + S.hero.x * sc, y0 + S.hero.y * sc, 8, 0, TAU); ctx.fill(); ctx.stroke();
  for (const p of PLACES) {
    const px = x0 + p.x * sc, py = y0 + p.y * sc;
    const [ox, oy] = LABEL_OFF[p.id] || [0, 12];
    ctx.font = '700 16px system-ui'; ctx.textAlign = 'center';
    const tw = ctx.measureText(p.name).width + 14;
    ctx.fillStyle = 'rgba(16,22,34,0.82)';
    ctx.beginPath(); ctx.roundRect(px + ox - tw / 2, py + oy, tw, 24, 7); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.fillText(p.name, px + ox, py + oy + 17);
  }
  if (S.questTarget) {
    const qx = x0 + S.questTarget.x * sc, qy = y0 + S.questTarget.y * sc;
    ctx.fillStyle = '#ffd166'; ctx.strokeStyle = '#8a5a00'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(qx, qy - 34); ctx.lineTo(qx + 13, qy - 14); ctx.lineTo(qx, qy + 2); ctx.lineTo(qx - 13, qy - 14); ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  ctx.fillStyle = '#cdd6e4'; ctx.font = '600 16px system-ui'; ctx.textAlign = 'center';
  ctx.fillText(`★ ${S.shardsGot}/24 shards · Quest ${Math.min(S.quest + 1, 8)}/8 · Press M to close`, w / 2, y0 + mh + 24);
}
