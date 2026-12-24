// ARUNIKA ISLES — all world drawing: sea and offshore islets, smooth
// wobbled coastline, soft zone terrain, roads, props and animals,
// extruded buildings, landmark art, people and vehicles. Pure canvas,
// no images, no library. HUD and maps live in hud.js.

import { WORLD, PLACES, RING, SPOKES, BUILDINGS, TREES, SHARDS, NPCS, CARS, PROPS, ANIMALS, ISLETS, SAILBOATS, VISTAS, ringPoint, islandDist } from './world.js';
import { drawHud, drawFullMap } from './hud.js';

const TAU = Math.PI * 2;
function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, ((n >> 16) & 255) * f), g = Math.min(255, ((n >> 8) & 255) * f), b = Math.min(255, (n & 255) * f);
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}
// Deterministic hash so meadow detail is identical every visit.
function hash2(x, y) {
  let n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

// A text sign half-clipped by the frame or half-hidden under a HUD
// panel (or the Welcome card) reads as a defect, not depth — the same
// rule place labels already follow. Signs draw only when their whole
// board is inside the frame and clear of every panel.
function signVisible(S, x0, y0, x1, y1) {
  if (S.mapOpen) return true; // map backdrop is dimmed; leave it as-is
  const sx0 = S.w / 2 + (x0 - S.cam.x) * S.zoom, sx1 = S.w / 2 + (x1 - S.cam.x) * S.zoom;
  const sy0 = S.h / 2 + (y0 - S.cam.y) * S.zoom, sy1 = S.h / 2 + (y1 - S.cam.y) * S.zoom;
  if (sx0 < 2 || sy0 < 2 || sx1 > S.w - 2 || sy1 > S.h - 2) return false;
  const panels = S.helpOpen
    ? [[S.w / 2 - 330, S.h / 2 - 216, 660, 432]]
    : [[14, 14, 252, 94], [S.w / 2 - 238, 14, 476, 72], [S.w - 230, 8, 216, 162],
       [14, S.h - 52, 404, 38], [S.w - 354, S.h - 52, 340, 38]];
  return !panels.some(([px, py, pw, ph]) => sx1 > px && sx0 < px + pw && sy1 > py && sy0 < py + ph);
}

// --- Staged-frame no-fragment rule -------------------------------------
// In a staged screenshot scene (?shot=…) and behind the Welcome card,
// every ambient entity — townsfolk, traffic cars, animals, vista
// markers, shards, signposts and upright props, the scarecrow, the
// forest name board, ski cabins, sailboats and the moored boat — must
// read whole: fully inside the frame, clear of every HUD panel, toast,
// place label and the quest beacon, and not partly hidden behind
// anything painted after it (building, tree, landmark, prop, or
// another character/vehicle/animal in front). Anything that would
// show as a fragment — a head over a roof, wheels behind a silo, a
// cat peeking past a townsman — is simply not drawn in that staging.
// Normal gameplay never applies this: there, walking behind a house
// is depth, not a defect, and hiding people would pop.
// Occluder boxes per landmark, relative to the place. Sub-boxes hug
// the solid parts (tower, barn, silo, cone) instead of one big
// rectangle, so an entity standing in the empty sky beside a roof
// peak is not falsely counted as hidden. Bunting, blades, sparkles
// and other sparse dressing do not occlude.
const LANDMARK_BOXES = {
  clocktower: [[-44, -284, 44, 27], [-58, 40, 58, 90]],
  lighthouse: [[-33, -324, 33, 27], [-168, 88, 168, 147], [188, -62, 205, 93]],
  volcano: [[-250, -92, 250, 84], [-132, -258, 132, -90], [-110, -12, 110, 84]],
  castle: [[-140, -302, 152, 34], [-26, 56, 26, 122]],
  snowpeak: [[-240, -92, 240, 74], [-122, -348, 122, -90]],
  observatory: [[-86, -164, 114, 73]],
  windmill: [[-47, -206, 47, 44]],
  cave: [[-158, -92, 158, 58], [-92, -180, 92, -90]],
  market: [[-200, -62, 200, 48]],
  farm: [[-106, -178, 106, 34], [120, -183, 170, 34], [-228, -82, -164, 32]],
  forest: [[-114, -124, 114, -78], [-94, -90, -73, 32], [73, -90, 94, 32]],
  beach: [[126, -38, 212, 58], [-172, -64, 170, 30]],
};
const rotBox = (x, y, ang, hx, hy) => {
  const c = Math.abs(Math.cos(ang)), s = Math.abs(Math.sin(ang));
  const ex = hx * c + hy * s, ey = hx * s + hy * c;
  return [x - ex, y - ey, x + ex, y + ey];
};
const personBox = (x, y, hero = false) =>
  hero ? [x - 22, y - 90, x + 22, y + 13] : [x - 20, y - 81, x + 20, y + 9];
const carBoxAt = (c) => {
  const p = ringPoint(c.t), q = ringPoint(c.t + 0.004 * c.dir);
  return { box: rotBox(p.x, p.y, Math.atan2(q.y - p.y, q.x - p.x), 37, 26), y: p.y };
};
function animalBox(a, t) {
  const wx = a.x + Math.sin(t * 0.22 + a.phase * 2) * 14;
  const wy = a.y + Math.cos(t * 0.17 + a.phase) * 6;
  if (a.kind === 'sheep') return [wx - 24, wy - 27, wx + 29, wy + 18];
  if (a.kind === 'duck') return [wx - 16, wy - 18, wx + 28, wy + 12];
  return [wx - 26, wy - 30, wx + 25, wy + 16]; // cat
}
function propBox(p) {
  switch (p.kind) {
    case 'lamp': return [p.x - 10, p.y - 62, p.x + 10, p.y + 7];
    case 'crate': return [p.x - 17, p.y - 18, p.x + 17, p.y + 17];
    case 'barrel': return [p.x - 14, p.y - 26, p.x + 14, p.y + 17];
    case 'signpost': return [p.x - 32, p.y - 70, p.x + 36, p.y + 3];
    case 'fence': return [p.x - 21, p.y - 27, p.x + 21, p.y + 5];
    case 'towel': return [p.x - 26, p.y - 17, p.x + 26, p.y + 17];
    case 'flowers': return [p.x - 22, p.y - 13, p.x + 22, p.y + 14];
    default: return [p.x - 18, p.y - 25, p.x + 18, p.y + 9]; // rock
  }
}
function treeBoxes(tr) {
  const s = tr.s, sway = 3;
  if (tr.kind === 'pine') return [
    [tr.x - 19 * s - sway, tr.y - 52 * s, tr.x + 19 * s + sway, tr.y + 5],
    [tr.x - 11 * s - sway, tr.y - 87 * s, tr.x + 11 * s + sway, tr.y - 50 * s]];
  if (tr.kind === 'palm') return [
    [tr.x - 31 * s - sway, tr.y - 69 * s, tr.x + 31 * s + sway, tr.y - 23 * s],
    [tr.x - 5, tr.y - 38 * s, tr.x + 5, tr.y + 5]];
  return [
    [tr.x - 25 * s - sway, tr.y - 65 * s, tr.x + 27 * s + sway, tr.y - 15 * s],
    [tr.x - 5, tr.y - 27 * s, tr.x + 5, tr.y + 5]];
}
// World box of a place label that will actually draw, else null —
// shared by the audit (labels paint over ambient entities) and by
// drawPlaceLabel itself, so the two can never disagree.
function labelBox(ctx, p, S) {
  ctx.font = '700 17px system-ui';
  const label = S.discovered?.has(p.id) ? `${p.name} ✓` : p.name;
  const tw = ctx.measureText(label).width + 18;
  const dy = p.id === 'plaza' ? 118 : p.id === 'volcano' ? 100 : p.id === 'observatory' ? 92 : 46;
  const sx = S.w / 2 + (p.x - S.cam.x) * S.zoom, sy = S.h / 2 + (p.y + dy - S.cam.y) * S.zoom;
  const hw = (tw / 2) * S.zoom, hh = 26 * S.zoom;
  if (sx - hw < 6 || sx + hw > S.w - 6 || sy < 6 || sy + hh > S.h - 6) return null;
  const hud = [[8, 8, 320, 116], [S.w / 2 - 246, 8, 492, 84], [S.w - 240, 8, 232, 172], [8, S.h - 60, 468, 52], [S.w - 280, S.h - 60, 268, 52]];
  if (hud.some(([hx, hy, hw2, hh2]) => sx + hw > hx && sx - hw < hx + hw2 && sy + hh > hy && sy < hy + hh2)) return null;
  return { box: [p.x - tw / 2, p.y + dy, p.x + tw / 2, p.y + dy + 26], tw, dy, label };
}
function buildAudit(ctx, S) {
  const { w, h, cam, zoom, t } = S;
  // Screen-space panels the entity must not slide under.
  let panels;
  if (S.mapOpen) {
    const mw = Math.min(w - 140, (h - 190) * (WORLD.w / WORLD.h)), mh = mw * (WORLD.h / WORLD.w);
    panels = [[(w - mw) / 2 - 18, (h - mh) / 2 + 22 - 66, mw + 36, mh + 104]];
  } else if (S.helpOpen) {
    panels = [[w / 2 - 330, h / 2 - 216, 660, 432]];
  } else {
    panels = [[14, 14, 252, 62], [14, 84, 252, 24], [w / 2 - 238, 14, 476, 72],
      [w - 236, 8, 228, 162], [14, h - 52, 404, 38], [w - 354, h - 52, 340, 38]];
    if (S.toast) {
      ctx.font = '700 16.5px system-ui';
      const ttw = ctx.measureText(S.toast).width + 36;
      panels.push([w / 2 - ttw / 2, h - 104, ttw, 40]);
    }
  }
  // World occluders with their depth-sort y: only what paints after
  // the entity (greater sort y) can hide part of it.
  const vx0 = cam.x - w / zoom / 2 - 320, vx1 = cam.x + w / zoom / 2 + 320;
  const vy0 = cam.y - h / zoom / 2 - 320, vy1 = cam.y + h / zoom / 2 + 320;
  const occ = [];
  const add = (box, sortY) => {
    if (box[2] > vx0 && box[0] < vx1 && box[3] > vy0 && box[1] < vy1) occ.push({ box, sortY });
  };
  for (const b of BUILDINGS) {
    const x0 = b.x - b.w / 2, y0 = b.y - b.d / 2;
    // Wall block plus the narrower roof mass; the sky beside the
    // roof peak does not occlude.
    add([x0 - 2, y0 + b.d - b.h - 4, x0 + b.w + 17, y0 + b.d + 7], b.y + b.d / 2);
    add([x0 + b.w * 0.16, y0 - b.h - 19, x0 + b.w * 0.84 + 15, y0 + b.d - b.h + 3], b.y + b.d / 2);
  }
  for (const tr of TREES) for (const box of treeBoxes(tr)) add(box, tr.y);
  for (const p of PLACES) {
    for (const lb of LANDMARK_BOXES[p.kind] || []) {
      add([p.x + lb[0], p.y + lb[1], p.x + lb[2], p.y + lb[3]], p.y + 30);
    }
  }
  for (const p of PROPS) add(propBox(p), p.y);
  for (const v of VISTAS) if (!S.vistas?.has(v.id)) add([v.x - 31, v.y - 33, v.x + 31, v.y + 23], v.y);
  for (const a of ANIMALS) add(animalBox(a, t), a.y);
  for (const n of NPCS) add(personBox(n.x, n.y), n.y);
  for (const c of CARS) { const cb = carBoxAt(c); add(cb.box, cb.y); }
  add(rotBox(S.jeep.x, S.jeep.y, S.jeep.ang, 42, 32), S.jeep.y);
  add(rotBox(S.boat.x, S.boat.y, S.boat.ang, 56, 40), S.boat.y);
  if (S.mode === 'foot') add(personBox(S.hero.x, S.hero.y - S.hero.z, true), S.hero.y);
  if (!S.mapOpen && !S.helpOpen) {
    for (const p of PLACES) { const lb = labelBox(ctx, p, S); if (lb) add(lb.box, Infinity); }
  }
  if (S.questTarget) {
    const q = S.questTarget;
    add([q.x - 20, q.y - 162, q.x + 20, q.y - 94], Infinity); // beacon diamond
  }
  return {
    // Whole and clear? Frame (6px margin), panels, and every occluder
    // painted after sortY covering a real share of the entity.
    clear(box, sortY) {
      const sx0 = w / 2 + (box[0] - cam.x) * zoom, sx1 = w / 2 + (box[2] - cam.x) * zoom;
      const sy0 = h / 2 + (box[1] - cam.y) * zoom, sy1 = h / 2 + (box[3] - cam.y) * zoom;
      if (sx0 < 6 || sy0 < 6 || sx1 > w - 6 || sy1 > h - 6) return false;
      for (const [px, py, pw, ph] of panels) {
        if (sx1 > px - 2 && sx0 < px + pw + 2 && sy1 > py - 2 && sy0 < py + ph + 2) return false;
      }
      const ew = box[2] - box[0], eh = box[3] - box[1];
      for (const o of occ) {
        if (o.sortY <= sortY) continue;
        const ow = Math.min(box[2], o.box[2]) - Math.max(box[0], o.box[0]);
        if (ow <= 4) continue;
        const oh = Math.min(box[3], o.box[3]) - Math.max(box[1], o.box[1]);
        if (oh <= 4) continue;
        // Labels and the beacon are UI painted on top: any overlap
        // fragments the entity. World occluders must cover a real
        // share of it — a foot behind a roof edge or an arm behind
        // leaves still reads whole, a head over a roof, a body split
        // by a pine or a band across the middle does not.
        if (o.sortY === Infinity) return false;
        if (ow > 0.25 * ew && oh > 0.28 * eh) return false;
        if (oh > 0.7 * eh && ow > 0.16 * ew) return false;
        if (ow > 0.7 * ew && oh > 0.16 * eh) return false;
      }
      return true;
    },
  };
}

export function drawScene(ctx, S) {
  const { w, h, cam, zoom, t } = S;
  // Sea with a sunlit gradient
  const sea = ctx.createLinearGradient(0, 0, w * 0.4, h);
  sea.addColorStop(0, '#2a86a8'); sea.addColorStop(0.55, '#1d6f8e'); sea.addColorStop(1, '#124e6b');
  ctx.fillStyle = sea; ctx.fillRect(0, 0, w, h);
  ctx.save();
  ctx.translate(w / 2, h / 2); ctx.scale(zoom, zoom); ctx.translate(-cam.x, -cam.y);
  const vx0 = cam.x - w / zoom / 2 - 110, vx1 = cam.x + w / zoom / 2 + 110;
  const vy0 = cam.y - h / zoom / 2 - 110, vy1 = cam.y + h / zoom / 2 + 110;
  const vis = (x, y, m = 140) => x > vx0 - m && x < vx1 + m && y > vy0 - m && y < vy1 + m;
  // No-fragment audit for staged scenes and the Welcome backdrop.
  const audit = (S.staged || S.helpOpen) ? buildAudit(ctx, S) : null;

  drawSeaDetail(ctx, S, vx0, vx1, vy0, vy1, vis, audit);
  drawIslandTerrain(ctx, S, vx0, vx1, vy0, vy1);
  drawRoadsAndPlazas(ctx, S);
  drawQuestRoute(ctx, S);

  // Depth-sorted world objects: everything stands on the ground plane
  // and is painted back-to-front so tall landmarks overlap correctly.
  const objs = [];
  // Ambient entities pass the no-fragment audit in staged scenes;
  // ground detail (flowers, rocks, towels, fence runs) is scenery
  // like terrain and stays, as do buildings, trees and landmarks.
  const whole = (box, sortY) => !audit || audit.clear(box, sortY);
  for (const p of PROPS) if (vis(p.x, p.y, 60)) objs.push({ y: p.y, f: () => drawProp(ctx, p, t, S, audit) });
  for (const b of BUILDINGS) if (vis(b.x, b.y)) objs.push({ y: b.y + b.d / 2, f: () => drawBuilding(ctx, b, t, S) });
  for (const tr of TREES) if (vis(tr.x, tr.y)) objs.push({ y: tr.y, f: () => drawTree(ctx, tr, t) });
  for (const p of PLACES) if (vis(p.x, p.y, 380)) objs.push({ y: p.y + 30, f: () => drawLandmark(ctx, p, t, S, audit) });
  for (const v of VISTAS) {
    if (!S.vistas?.has(v.id) && vis(v.x, v.y) && whole([v.x - 31, v.y - 33, v.x + 31, v.y + 23], v.y)) {
      objs.push({ y: v.y, f: () => drawVistaMarker(ctx, v, t) });
    }
  }
  for (const s of SHARDS) {
    if (!s.taken && vis(s.x, s.y) && whole([s.x - 22, s.y - 51, s.x + 22, s.y + 13], s.y)) {
      objs.push({ y: s.y, f: () => drawShard(ctx, s, t) });
    }
  }
  for (const a of ANIMALS) {
    if (vis(a.x, a.y, 60) && whole(animalBox(a, t), a.y)) objs.push({ y: a.y, f: () => drawAnimal(ctx, a, t) });
  }
  for (const n of NPCS) {
    if (vis(n.x, n.y) && whole(personBox(n.x, n.y), n.y)) {
      objs.push({ y: n.y, f: () => drawPerson(ctx, n.x, n.y, n.hue, t + n.phase, n, S) });
    }
  }
  for (const c of CARS) {
    const p = ringPoint(c.t), q = ringPoint(c.t + 0.004 * c.dir);
    if (vis(p.x, p.y) && whole(carBoxAt(c).box, p.y)) {
      objs.push({ y: p.y, f: () => drawCar(ctx, p.x, p.y, Math.atan2(q.y - p.y, q.x - p.x), c.color) });
    }
  }
  if (vis(S.jeep.x, S.jeep.y)) objs.push({ y: S.jeep.y, f: () => drawJeep(ctx, S.jeep, t, S) });
  if (vis(S.boat.x, S.boat.y) && (S.mode === 'boat' || whole(rotBox(S.boat.x, S.boat.y, S.boat.ang, 56, 40), S.boat.y))) {
    objs.push({ y: S.boat.y, f: () => drawBoat(ctx, S.boat, t) });
  }
  if (S.mode === 'foot') objs.push({ y: S.hero.y, f: () => drawPerson(ctx, S.hero.x, S.hero.y - S.hero.z, 0.02, t * 2, null, S, true) });
  objs.sort((a, b) => a.y - b.y).forEach((o) => o.f());
  // No place labels under the map or Welcome card: a half-hidden label
  // peeking past a panel edge reads as a defect, not depth.
  if (!S.mapOpen && !S.helpOpen) for (const p of PLACES) if (vis(p.x, p.y, 380)) drawPlaceLabel(ctx, p, S);
  if (S.nearNpc && vis(S.nearNpc.x, S.nearNpc.y)) drawSpeech(ctx, S.nearNpc);
  drawQuestBeacon(ctx, S);
  drawGullsAndCloudShadows(ctx, S, vis);
  ctx.restore();

  // Day-cycle tint plus a warm vignette so the frame reads as a place,
  // not a diagram. Kept gentle so screenshots stay readable.
  const dayF = 0.5 + 0.5 * Math.sin(S.dayT * TAU - Math.PI / 2); // 1 = noon
  if (dayF < 0.92) {
    ctx.fillStyle = `rgba(24,32,86,${(0.92 - dayF) * 0.32})`;
    ctx.fillRect(0, 0, w, h);
  }
  const vig = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.max(w, h) * 0.72);
  vig.addColorStop(0, 'rgba(0,0,0,0)'); vig.addColorStop(1, 'rgba(10,18,30,0.20)');
  ctx.fillStyle = vig; ctx.fillRect(0, 0, w, h);
  // The full map replaces the HUD outright: drawing both left the quest
  // card, tracker and minimap ghosting behind the map panel.
  if (S.mapOpen) drawFullMap(ctx, S); else drawHud(ctx, S);
}

// Wobbled coastline: the same harmonic wobble the minimap uses, so the
// map matches the world the player walks.
function coastPath(ctx, scale, dy = 0) {
  ctx.beginPath();
  for (let i = 0; i <= 96; i++) {
    const a = (i / 96) * TAU;
    const wob = 1 + 0.018 * Math.sin(a * 3 + 1.2) + 0.012 * Math.sin(a * 7);
    const px = WORLD.cx + Math.cos(a) * WORLD.rx * wob * scale;
    const py = WORLD.cy + Math.sin(a) * WORLD.ry * wob * scale + dy;
    i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
  }
  ctx.closePath();
}

function drawSeaDetail(ctx, S, vx0, vx1, vy0, vy1, vis, audit) {
  const t = S.t;
  // Wave sparkles
  ctx.strokeStyle = 'rgba(255,255,255,0.20)'; ctx.lineWidth = 2 / S.zoom;
  for (let i = 0; i < 110; i++) {
    const x = vx0 + ((i * 397.3 + Math.sin(t * 0.7 + i) * 16) % (vx1 - vx0));
    const y = vy0 + ((i * 613.7) % (vy1 - vy0));
    if (islandDist(x, y) < 1.04) continue;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 24, y); ctx.stroke();
  }
  // Offshore islets with palms: a horizon to sail toward
  for (const isl of ISLETS) {
    if (!vis(isl.x, isl.y, 220)) continue;
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.beginPath(); ctx.ellipse(isl.x, isl.y + isl.r * 0.34, isl.r * 1.18, isl.r * 0.34, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ecd9a0';
    ctx.beginPath(); ctx.ellipse(isl.x, isl.y, isl.r, isl.r * 0.52, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#7fb069';
    ctx.beginPath(); ctx.ellipse(isl.x, isl.y - 6, isl.r * 0.78, isl.r * 0.4, 0, 0, TAU); ctx.fill();
    for (let i = 0; i < isl.palms; i++) {
      drawTree(ctx, { x: isl.x + (i - (isl.palms - 1) / 2) * 34, y: isl.y - 4 + (i % 2) * 12, s: 0.95, kind: 'palm', hue: i * 0.3 }, t);
    }
  }
  // Passing sailboats on slow elliptical courses
  for (const sb of SAILBOATS) {
    const a = t * sb.speed + sb.phase;
    const x = sb.cx + Math.cos(a) * sb.rx, y = sb.cy + Math.sin(a) * sb.ry;
    if (!vis(x, y, 120)) continue;
    const ang = Math.atan2(Math.cos(a) * sb.ry * Math.sign(sb.speed), -Math.sin(a) * sb.rx * Math.sign(sb.speed));
    // Painted before everything else, so any occluder can fragment it.
    if (audit && !audit.clear(rotBox(x, y, ang, 34, 42), -Infinity)) continue;
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang); ctx.scale(0.8, 0.8);
    ctx.fillStyle = 'rgba(255,255,255,0.3)';
    ctx.beginPath(); ctx.ellipse(-16, 4, 40, 9, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = `hsl(${(sb.hue * 360) | 0},55%,42%)`;
    ctx.beginPath(); ctx.moveTo(-34, -10); ctx.lineTo(28, -10); ctx.lineTo(42, 0); ctx.lineTo(28, 10); ctx.lineTo(-34, 10); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#5b3a29'; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -46); ctx.stroke();
    ctx.fillStyle = '#fff8e7';
    ctx.beginPath(); ctx.moveTo(3, -44); ctx.lineTo(3, -6); ctx.lineTo(30, -6); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
}

// Smooth island: cliff shadow, sand ring, grass, soft radial zone
// tints and hashed meadow detail. No checkerboard tiles anywhere.
function drawIslandTerrain(ctx, S, vx0, vx1, vy0, vy1) {
  const t = S.t;
  ctx.fillStyle = 'rgba(8,40,60,0.35)';
  coastPath(ctx, 1.012, 16); ctx.fill();
  // Animated foam ring at the waterline
  ctx.strokeStyle = `rgba(255,255,255,${0.35 + 0.14 * Math.sin(t * 1.6)})`;
  ctx.lineWidth = 7; coastPath(ctx, 1.008); ctx.stroke();
  ctx.fillStyle = '#ecd9a0'; coastPath(ctx, 1.0); ctx.fill();
  ctx.fillStyle = '#e2cd8e'; coastPath(ctx, 0.982); ctx.fill();
  const grass = ctx.createRadialGradient(WORLD.cx, WORLD.cy - 200, 200, WORLD.cx, WORLD.cy, 1250);
  grass.addColorStop(0, '#8cbc6d'); grass.addColorStop(0.6, '#7fb069'); grass.addColorStop(1, '#6da35c');
  ctx.fillStyle = grass; coastPath(ctx, 0.962); ctx.fill();

  ctx.save(); coastPath(ctx, 0.962); ctx.clip();
  const zone = (x, y, r, col) => {
    const g = ctx.createRadialGradient(x, y, r * 0.25, x, y, r);
    g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  };
  zone(560, 820, 380, 'rgba(70,120,66,0.85)');      // pine forest floor
  zone(1300, 900, 370, 'rgba(203,185,143,0.9)');    // old town stone
  zone(1620, 880, 260, 'rgba(216,192,141,0.85)');   // market dust
  zone(1780, 1330, 300, 'rgba(183,194,94,0.9)');    // farm fields
  zone(1960, 430, 280, 'rgba(107,90,82,0.95)');     // volcano ash
  zone(1280, 300, 250, 'rgba(238,243,246,0.97)');   // snowfield
  zone(720, 430, 240, 'rgba(150,168,120,0.7)');     // castle hill
  zone(2180, 900, 220, 'rgba(120,130,140,0.65)');   // crystal cave rock
  zone(900, 1560, 240, 'rgba(236,217,160,0.8)');    // shell beach sand
  // Farm crop rows inside the field tint
  ctx.strokeStyle = 'rgba(90,110,30,0.32)'; ctx.lineWidth = 4;
  for (let i = -6; i <= 6; i++) {
    ctx.beginPath(); ctx.moveTo(1780 + i * 36, 1110); ctx.lineTo(1780 + i * 36, 1550); ctx.stroke();
  }
  // Meadow detail: grass tufts, clover dots and wildflower specks on a
  // hashed jitter grid — dense up close, calm at distance.
  const STEP = 54;
  for (let gy = Math.floor(vy0 / STEP) * STEP; gy < vy1; gy += STEP) {
    for (let gx = Math.floor(vx0 / STEP) * STEP; gx < vx1; gx += STEP) {
      const h1 = hash2(gx, gy), h2 = hash2(gy, gx * 1.7);
      const x = gx + h1 * STEP, y = gy + h2 * STEP;
      if (islandDist(x, y) > 0.955) continue;
      if (h1 > 0.62) {
        ctx.strokeStyle = 'rgba(46,94,44,0.5)'; ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x, y); ctx.lineTo(x - 4, y - 9);
        ctx.moveTo(x + 3, y); ctx.lineTo(x + 3, y - 11);
        ctx.moveTo(x + 6, y); ctx.lineTo(x + 10, y - 8);
        ctx.stroke();
      } else if (h2 > 0.86) {
        ctx.fillStyle = ['#ffd166', '#ff8fa3', '#ffffff', '#c77dff'][((h1 * 40) | 0) % 4];
        ctx.beginPath(); ctx.arc(x, y, 3, 0, TAU); ctx.fill();
        ctx.beginPath(); ctx.arc(x + 7, y + 4, 2.4, 0, TAU); ctx.fill();
      }
    }
  }
  ctx.restore();
}

function drawRoadsAndPlazas(ctx, S) {
  const road = (pts, close) => {
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(90,72,50,0.55)'; ctx.lineWidth = 40;
    ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y + 5) : ctx.moveTo(p.x, p.y + 5)));
    if (close) ctx.closePath();
    ctx.stroke();
    ctx.strokeStyle = '#8d7b63'; ctx.lineWidth = 37;
    ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    if (close) ctx.closePath();
    ctx.stroke();
    ctx.strokeStyle = '#b09672'; ctx.lineWidth = 30; ctx.stroke();
    ctx.strokeStyle = 'rgba(255,244,214,0.8)'; ctx.lineWidth = 3.5; ctx.setLineDash([20, 17]); ctx.stroke(); ctx.setLineDash([]);
  };
  for (const s of SPOKES) road(s, false);
  road(RING, true);
  // Plaza cobbles: concentric rings with radial joints and a fountain court
  ctx.fillStyle = '#ddc69c'; ctx.beginPath(); ctx.arc(1300, 900, 132, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#b39b6d'; ctx.lineWidth = 4;
  for (const r of [132, 98, 64]) { ctx.beginPath(); ctx.arc(1300, 900, r, 0, TAU); ctx.stroke(); }
  ctx.lineWidth = 2.5;
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU;
    ctx.beginPath();
    ctx.moveTo(1300 + Math.cos(a) * 64, 900 + Math.sin(a) * 64);
    ctx.lineTo(1300 + Math.cos(a) * 132, 900 + Math.sin(a) * 132);
    ctx.stroke();
  }
  // Market square paving
  ctx.fillStyle = 'rgba(221,198,156,0.85)';
  ctx.beginPath(); ctx.ellipse(1620, 905, 215, 105, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#b39b6d'; ctx.lineWidth = 3.5; ctx.stroke();
}

// Animated marching route with chevrons and a distance pill, so the
// task and the way to it read at a glance in every screenshot.
function drawQuestRoute(ctx, S) {
  const t = S.t;
  if (S.questTarget) {
    const a = S.hero, b = S.questTarget;
    ctx.strokeStyle = 'rgba(120,74,0,0.55)'; ctx.lineWidth = 8; ctx.lineCap = 'round';
    ctx.setLineDash([2, 17]); ctx.lineDashOffset = -t * 46;
    ctx.beginPath(); ctx.moveTo(a.x, a.y + 3); ctx.lineTo(b.x, b.y + 3); ctx.stroke();
    ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 5.5;
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    ctx.setLineDash([]);
    const dist = Math.hypot(b.x - a.x, b.y - a.y);
    const ang = Math.atan2(b.y - a.y, b.x - a.x);
    ctx.fillStyle = '#ffd166';
    for (let d = 90 + ((t * 46) % 120); d < dist - 40; d += 120) {
      const cx = a.x + Math.cos(ang) * d, cy = a.y + Math.sin(ang) * d;
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(ang);
      ctx.beginPath(); ctx.moveTo(11, 0); ctx.lineTo(-7, -9); ctx.lineTo(-2, 0); ctx.lineTo(-7, 9); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    if (dist > 500) {
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2 - 46;
      const label = `${S.questPlaceName ?? 'Quest'} · ${Math.round(dist / 6)} m`;
      ctx.font = '700 16px system-ui'; ctx.textAlign = 'center';
      const tw = ctx.measureText(label).width + 22;
      ctx.fillStyle = 'rgba(20,26,38,0.78)';
      ctx.beginPath(); ctx.roundRect(mx - tw / 2, my - 15, tw, 28, 9); ctx.fill();
      ctx.fillStyle = '#ffd166'; ctx.fillText(label, mx, my + 5);
    }
  }
  if (S.waypoint) {
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(S.waypoint.x, S.waypoint.y, 15 + Math.sin(t * 5) * 3, 0, TAU); ctx.stroke();
    ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.arc(S.waypoint.x, S.waypoint.y, 5.5, 0, TAU); ctx.fill();
  }
}

function drawQuestBeacon(ctx, S) {
  if (!S.questTarget) return;
  const q = S.questTarget, t = S.t, bob = Math.sin(t * 3) * 8;
  const beam = ctx.createLinearGradient(0, q.y - 300, 0, q.y);
  beam.addColorStop(0, 'rgba(255,209,102,0)');
  beam.addColorStop(1, 'rgba(255,209,102,0.34)');
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(q.x - 13, q.y); ctx.lineTo(q.x - 30, q.y - 300);
  ctx.lineTo(q.x + 30, q.y - 300); ctx.lineTo(q.x + 13, q.y);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(255,209,102,0.75)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(q.x, q.y + 6, 40 + Math.sin(t * 3.4) * 7, 14, 0, 0, TAU); ctx.stroke();
  ctx.fillStyle = '#ffd166'; ctx.strokeStyle = '#8a5a00'; ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(q.x, q.y - 98 + bob); ctx.lineTo(q.x + 18, q.y - 128 + bob);
  ctx.lineTo(q.x, q.y - 158 + bob); ctx.lineTo(q.x - 18, q.y - 128 + bob);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#5c3d00'; ctx.font = 'bold 27px system-ui'; ctx.textAlign = 'center';
  ctx.fillText('!', q.x, q.y - 119 + bob);
}

function drawGullsAndCloudShadows(ctx, S, vis) {
  const t = S.t;
  ctx.strokeStyle = 'rgba(255,255,255,0.92)'; ctx.lineWidth = 2.6 / S.zoom; ctx.lineCap = 'round';
  for (let i = 0; i < 9; i++) {
    const a = t * 0.25 + i * 1.7, gx = 1180 + Math.cos(a) * (150 + i * 26), gy = 1500 + Math.sin(a * 1.3) * 90 - 60;
    if (!vis(gx, gy)) continue;
    const flap = Math.sin(t * 9 + i * 2) * 6;
    ctx.beginPath(); ctx.moveTo(gx - 12, gy + flap); ctx.quadraticCurveTo(gx, gy - 6, gx + 12, gy + flap); ctx.stroke();
  }
  // Drifting cloud shadows give the flat island moving depth
  for (let i = 0; i < 5; i++) {
    const cx = ((i * 743 + t * 22) % (WORLD.w + 700)) - 350;
    const cy = 260 + i * 330 + Math.sin(t * 0.11 + i * 2) * 60;
    if (!vis(cx, cy, 420)) continue;
    const g = ctx.createRadialGradient(cx, cy, 40, cx, cy, 300);
    g.addColorStop(0, 'rgba(20,40,60,0.13)'); g.addColorStop(1, 'rgba(20,40,60,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.ellipse(cx, cy, 320, 150, 0.2, 0, TAU); ctx.fill();
  }
}

function drawProp(ctx, p, t, S, audit) {
  const { x, y } = p;
  // Upright props follow the no-fragment rule in staged scenes.
  if (audit && ['lamp', 'crate', 'barrel', 'signpost'].includes(p.kind) && !audit.clear(propBox(p), p.y)) return;
  if (p.kind === 'lamp') {
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    ctx.beginPath(); ctx.ellipse(x + 4, y + 2, 10, 4, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#33415c'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - 46); ctx.stroke();
    const dusk = 0.5 + 0.5 * Math.sin(S.dayT * TAU - Math.PI / 2) < 0.75;
    if (dusk) {
      const g = ctx.createRadialGradient(x, y - 52, 2, x, y - 52, 46);
      g.addColorStop(0, 'rgba(255,230,150,0.55)'); g.addColorStop(1, 'rgba(255,230,150,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y - 52, 46, 0, TAU); ctx.fill();
    }
    ctx.fillStyle = '#ffe66d'; ctx.strokeStyle = '#33415c'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(x, y - 52, 8, 0, TAU); ctx.fill(); ctx.stroke();
  } else if (p.kind === 'crate') {
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath(); ctx.ellipse(x + 3, y + 12, 19, 6, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = shade('#c89b6a', 0.9 + p.hue * 0.25);
    ctx.fillRect(x - 15, y - 16, 30, 28);
    ctx.strokeStyle = '#8a6a48'; ctx.lineWidth = 2.5;
    ctx.strokeRect(x - 15, y - 16, 30, 28);
    ctx.beginPath(); ctx.moveTo(x - 15, y - 16); ctx.lineTo(x + 15, y + 12);
    ctx.moveTo(x + 15, y - 16); ctx.lineTo(x - 15, y + 12); ctx.stroke();
  } else if (p.kind === 'barrel') {
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath(); ctx.ellipse(x + 3, y + 13, 14, 5, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = shade('#9a6a44', 0.9 + p.hue * 0.25);
    ctx.beginPath(); ctx.roundRect(x - 12, y - 24, 24, 36, 8); ctx.fill();
    ctx.strokeStyle = '#5b3a29'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(x - 12, y - 14); ctx.lineTo(x + 12, y - 14);
    ctx.moveTo(x - 12, y + 2); ctx.lineTo(x + 12, y + 2); ctx.stroke();
  } else if (p.kind === 'signpost') {
    if (!audit && !signVisible(S, x - 31, y - 68, x + 34, y - 30)) return;
    ctx.strokeStyle = '#6b4a2f'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - 52); ctx.stroke();
    ctx.fillStyle = '#8a6a48';
    ctx.beginPath();
    ctx.moveTo(x - 30, y - 68); ctx.lineTo(x + 22, y - 68); ctx.lineTo(x + 34, y - 59);
    ctx.lineTo(x + 22, y - 50); ctx.lineTo(x - 30, y - 50); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#a47148';
    ctx.beginPath();
    ctx.moveTo(x + 26, y - 46); ctx.lineTo(x - 20, y - 46); ctx.lineTo(x - 31, y - 38);
    ctx.lineTo(x - 20, y - 30); ctx.lineTo(x + 26, y - 30); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffd166'; ctx.font = '700 11px system-ui'; ctx.textAlign = 'center';
    ctx.fillText('★', x - 4, y - 55);
  } else if (p.kind === 'flowers') {
    ctx.fillStyle = 'rgba(46,94,44,0.45)';
    ctx.beginPath(); ctx.ellipse(x, y + 5, 21, 8, 0, 0, TAU); ctx.fill();
    const cols = ['#ff8fa3', '#ffd166', '#c77dff', '#ffffff', '#ff6b6b'];
    for (let i = 0; i < 8; i++) {
      const fx = x + Math.cos(i * 2.4 + p.hue * 6) * (5 + i * 2.4);
      const fy = y + Math.sin(i * 2.4 + p.hue * 6) * (3 + i * 1.5);
      ctx.fillStyle = cols[(i + ((p.hue * 10) | 0)) % cols.length];
      ctx.beginPath(); ctx.arc(fx, fy, 3.8, 0, TAU); ctx.fill();
      ctx.fillStyle = '#fff3b0';
      ctx.beginPath(); ctx.arc(fx, fy, 1.4, 0, TAU); ctx.fill();
    }
  } else if (p.kind === 'rock') {
    ctx.fillStyle = 'rgba(0,0,0,0.15)';
    ctx.beginPath(); ctx.ellipse(x + 4, y + 6, 17, 6, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = shade('#8d99ae', 0.85 + p.hue * 0.3);
    ctx.beginPath();
    ctx.moveTo(x - 16, y + 6); ctx.lineTo(x - 9, y - 12 - p.hue * 8);
    ctx.lineTo(x + 6, y - 16 - p.hue * 6); ctx.lineTo(x + 17, y + 6);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath(); ctx.moveTo(x - 9, y - 12 - p.hue * 8); ctx.lineTo(x + 6, y - 16 - p.hue * 6); ctx.lineTo(x + 2, y + 2); ctx.closePath(); ctx.fill();
  } else if (p.kind === 'fence') {
    ctx.fillStyle = '#a47148';
    ctx.fillRect(x - 4, y - 26, 8, 30);
    ctx.fillRect(x - 21, y - 20, 42, 6);
    ctx.fillRect(x - 21, y - 8, 42, 6);
  } else if (p.kind === 'towel') {
    ctx.save(); ctx.translate(x, y); ctx.rotate(p.hue * 1.2 - 0.6);
    ctx.fillStyle = ['#ef476f', '#ffd166', '#06d6a0', '#118ab2'][((p.hue * 20) | 0) % 4];
    ctx.fillRect(-22, -11, 44, 22);
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.fillRect(-22, -4, 44, 4); ctx.fillRect(-22, 4, 44, 4);
    ctx.restore();
  }
}

function drawAnimal(ctx, a, t) {
  const graze = Math.sin(t * 0.9 + a.phase) * 3;
  const wander = Math.sin(t * 0.22 + a.phase * 2) * 14;
  const x = a.x + wander, y = a.y + Math.cos(t * 0.17 + a.phase) * 6;
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  ctx.beginPath(); ctx.ellipse(x + 3, y + 8, 17, 6, 0, 0, TAU); ctx.fill();
  if (a.kind === 'sheep') {
    ctx.strokeStyle = '#4a4238'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x - 10, y + 2); ctx.lineTo(x - 10, y + 10);
    ctx.moveTo(x + 10, y + 2); ctx.lineTo(x + 10, y + 10); ctx.stroke();
    ctx.fillStyle = '#f7f3e8';
    for (const [ox, oy, r] of [[-12, -6, 11], [0, -11, 14], [12, -6, 11], [0, -2, 13]]) {
      ctx.beginPath(); ctx.arc(x + ox, y + oy, r, 0, TAU); ctx.fill();
    }
    ctx.fillStyle = '#4a4238';
    ctx.beginPath(); ctx.ellipse(x + 20, y - 4 + graze, 8, 6.5, 0.4, 0, TAU); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x + 23, y - 6 + graze, 1.8, 0, TAU); ctx.fill();
  } else if (a.kind === 'duck') {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.ellipse(x, y, 15, 10, 0, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(x + 13, y - 9 + graze * 0.5, 7, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ffb703';
    ctx.beginPath(); ctx.moveTo(x + 18, y - 10 + graze * 0.5); ctx.lineTo(x + 27, y - 7 + graze * 0.5); ctx.lineTo(x + 18, y - 5 + graze * 0.5); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#dfe7ee';
    ctx.beginPath(); ctx.ellipse(x - 3, y - 2, 9, 6, -0.3, 0, TAU); ctx.fill();
  } else { // cat
    const tail = Math.sin(t * 2.4 + a.phase) * 6;
    ctx.strokeStyle = shade('#e08a3c', 0.85 + a.hue * 0.3); ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x - 13, y - 4);
    ctx.quadraticCurveTo(x - 24, y - 16, x - 20 + tail, y - 28); ctx.stroke();
    ctx.fillStyle = shade('#f0a04b', 0.9 + a.hue * 0.2);
    ctx.beginPath(); ctx.ellipse(x, y - 5, 16, 10, 0, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(x + 15, y - 13, 8.5, 0, TAU); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x + 9, y - 19); ctx.lineTo(x + 11, y - 27); ctx.lineTo(x + 15, y - 20);
    ctx.moveTo(x + 17, y - 20); ctx.lineTo(x + 21, y - 27); ctx.lineTo(x + 22, y - 18);
    ctx.closePath(); ctx.fill();
  }
}

function drawVistaMarker(ctx, v, t) {
  const bob = Math.sin(t * 2.2 + v.x) * 4;
  ctx.fillStyle = 'rgba(76,201,240,0.25)';
  ctx.beginPath(); ctx.ellipse(v.x, v.y + 4, 30, 11, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#33415c'; ctx.lineWidth = 4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(v.x, v.y); ctx.lineTo(v.x - 9, v.y + 20);
  ctx.moveTo(v.x, v.y); ctx.lineTo(v.x + 9, v.y + 20); ctx.stroke();
  ctx.fillStyle = '#4cc9f0'; ctx.strokeStyle = '#175d7d'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.roundRect(v.x - 16, v.y - 26 + bob, 32, 15, 6); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#e0f6ff';
  ctx.beginPath(); ctx.arc(v.x - 8, v.y - 18 + bob, 4.5, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.arc(v.x + 8, v.y - 18 + bob, 4.5, 0, TAU); ctx.fill();
}

function drawBuilding(ctx, b, t, S) {
  const x0 = b.x - b.w / 2, y0 = b.y - b.d / 2, lift = b.h;
  ctx.fillStyle = 'rgba(0,0,0,0.20)';
  ctx.beginPath(); ctx.ellipse(b.x + 12, b.y + b.d / 2 + 6, b.w * 0.68, 13, 0, 0, TAU); ctx.fill();
  // south wall + east wall (slanted top edge gives the 2.5D read)
  ctx.fillStyle = shade(b.wall, 0.86);
  ctx.fillRect(x0, y0 + b.d - lift, b.w, lift);
  ctx.fillStyle = shade(b.wall, 0.68);
  ctx.beginPath();
  ctx.moveTo(x0 + b.w, y0 + b.d - lift); ctx.lineTo(x0 + b.w + 15, y0 + b.d - 15 - lift);
  ctx.lineTo(x0 + b.w + 15, y0 + b.d - 15); ctx.lineTo(x0 + b.w, y0 + b.d);
  ctx.closePath(); ctx.fill();
  // roof with sunlit slope and ridge line
  ctx.fillStyle = b.roof;
  ctx.beginPath();
  ctx.moveTo(x0 - 6, y0 + b.d - lift); ctx.lineTo(x0 + b.w / 2, y0 - lift - 18);
  ctx.lineTo(x0 + b.w + 21, y0 + b.d - 15 - lift); ctx.lineTo(x0 + b.w + 6, y0 + b.d + 5 - lift);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = shade(b.roof, 1.22);
  ctx.beginPath();
  ctx.moveTo(x0 - 6, y0 + b.d - lift); ctx.lineTo(x0 + b.w / 2, y0 - lift - 18);
  ctx.lineTo(x0 + b.w + 6, y0 + b.d + 5 - lift); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = shade(b.roof, 0.72); ctx.lineWidth = 3; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x0 + b.w / 2, y0 - lift - 18); ctx.lineTo(x0 + b.w + 6, y0 + b.d + 5 - lift); ctx.stroke();
  // chimney with drifting smoke on some houses
  if (b.windows % 2 === 0) {
    const cx = x0 + b.w * 0.72, cy = y0 + b.d * 0.4 - lift - 12;
    ctx.fillStyle = '#9a6a5a'; ctx.fillRect(cx - 6, cy - 20, 12, 24);
    for (let i = 0; i < 3; i++) {
      const sy = cy - 30 - ((t * 14 + i * 17 + b.x) % 46);
      ctx.fillStyle = `rgba(245,245,245,${0.42 - (cy - 30 - sy) / 130})`;
      ctx.beginPath(); ctx.arc(cx + Math.sin(t + i + b.y) * 4 + (cy - 30 - sy) * 0.22, sy, 6 + (cy - 30 - sy) * 0.16, 0, TAU); ctx.fill();
    }
  }
  // door, awning, warm windows and flower boxes
  ctx.fillStyle = '#5b3a29';
  ctx.beginPath(); ctx.roundRect(b.x - 8, y0 + b.d - 30, 16, 30, 6); ctx.fill();
  ctx.fillStyle = shade(b.roof, 1.05);
  ctx.beginPath();
  ctx.moveTo(b.x - 16, y0 + b.d - 32); ctx.lineTo(b.x + 16, y0 + b.d - 32);
  ctx.lineTo(b.x + 11, y0 + b.d - 22); ctx.lineTo(b.x - 11, y0 + b.d - 22);
  ctx.closePath(); ctx.fill();
  const dusk = 0.5 + 0.5 * Math.sin(S.dayT * TAU - Math.PI / 2) < 0.72;
  ctx.fillStyle = dusk ? '#ffe66d' : '#bde0fe';
  ctx.strokeStyle = 'rgba(91,58,41,0.7)'; ctx.lineWidth = 1.6;
  for (let i = 0; i < b.windows; i++) {
    const wx = x0 + 8 + (i % 3) * (b.w / 3), wy = y0 + b.d - lift + 15 + Math.floor(i / 3) * 32;
    if (wy < y0 + b.d - 40) {
      ctx.fillRect(wx, wy, 12, 15); ctx.strokeRect(wx, wy, 12, 15);
      ctx.fillStyle = '#e76f8a';
      ctx.beginPath(); ctx.arc(wx + 3, wy + 18, 2.6, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(wx + 9, wy + 18, 2.6, 0, TAU); ctx.fill();
      ctx.fillStyle = dusk ? '#ffe66d' : '#bde0fe';
    }
  }
}

function drawTree(ctx, tr, t) {
  const s = tr.s, sway = Math.sin(t * 1.6 + tr.x * 0.05) * 2.2;
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.beginPath(); ctx.ellipse(tr.x + 7, tr.y + 4, 19 * s, 7 * s, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#6b4a2f'; ctx.lineWidth = 5.5 * s; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(tr.x, tr.y); ctx.lineTo(tr.x + sway * 0.4, tr.y - 24 * s); ctx.stroke();
  if (tr.kind === 'pine') {
    for (let i = 0; i < 3; i++) {
      const wdt = (34 - i * 8) * s, yy = tr.y - (16 + i * 18) * s;
      ctx.fillStyle = shade('#2d6a4f', 0.82 + i * 0.16 + tr.hue * 0.1);
      ctx.beginPath(); ctx.moveTo(tr.x + sway - wdt / 2, yy); ctx.lineTo(tr.x + sway, yy - 32 * s); ctx.lineTo(tr.x + sway + wdt / 2, yy); ctx.closePath(); ctx.fill();
    }
    if (tr.y < 520) { // snow dusting on northern pines
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath(); ctx.moveTo(tr.x + sway - 7 * s, tr.y - 66 * s); ctx.lineTo(tr.x + sway, tr.y - 84 * s); ctx.lineTo(tr.x + sway + 7 * s, tr.y - 66 * s); ctx.closePath(); ctx.fill();
    }
  } else if (tr.kind === 'palm') {
    ctx.strokeStyle = '#2a9d8f'; ctx.lineWidth = 4.5 * s;
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * TAU + sway * 0.02;
      ctx.beginPath(); ctx.moveTo(tr.x + sway, tr.y - 36 * s);
      ctx.quadraticCurveTo(tr.x + sway + Math.cos(a) * 26 * s, tr.y - 36 * s + Math.sin(a) * 10 * s - 10 * s,
        tr.x + sway + Math.cos(a) * 37 * s, tr.y - 36 * s + Math.sin(a) * 17 * s + 9 * s);
      ctx.stroke();
    }
    ctx.fillStyle = '#8a6a48';
    ctx.beginPath(); ctx.arc(tr.x + sway - 5 * s, tr.y - 32 * s, 4.5 * s, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(tr.x + sway + 5 * s, tr.y - 31 * s, 4.5 * s, 0, TAU); ctx.fill();
  } else {
    ctx.fillStyle = shade('#40916c', 0.88 + tr.hue * 0.28);
    ctx.beginPath(); ctx.arc(tr.x + sway, tr.y - 38 * s, 23 * s, 0, TAU); ctx.fill();
    ctx.fillStyle = shade('#52b788', 0.95 + tr.hue * 0.22);
    ctx.beginPath(); ctx.arc(tr.x + sway - 10 * s, tr.y - 49 * s, 15 * s, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(tr.x + sway + 12 * s, tr.y - 47 * s, 13 * s, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.20)';
    ctx.beginPath(); ctx.arc(tr.x + sway - 8 * s, tr.y - 52 * s, 8 * s, 0, TAU); ctx.fill();
    if (tr.hue > 0.55) { // fruit dots on some round trees
      ctx.fillStyle = '#ff8fa3';
      for (let i = 0; i < 5; i++) {
        ctx.beginPath();
        ctx.arc(tr.x + sway + Math.cos(i * 2.5 + tr.hue * 9) * 15 * s, tr.y - 40 * s + Math.sin(i * 2.5) * 11 * s, 3 * s, 0, TAU);
        ctx.fill();
      }
    }
  }
}

function drawShard(ctx, s, t) {
  const bob = Math.sin(t * 2.6 + s.x) * 5, y = s.y - 28 + bob;
  const glow = ctx.createRadialGradient(s.x, y, 2, s.x, y, 34);
  glow.addColorStop(0, 'rgba(255,209,102,0.5)'); glow.addColorStop(1, 'rgba(255,209,102,0)');
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(s.x, y, 34, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(255,209,102,0.32)';
  ctx.beginPath(); ctx.ellipse(s.x, s.y + 4, 21, 7.5, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#ffd166'; ctx.strokeStyle = '#b07d10'; ctx.lineWidth = 2;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i / 10) * TAU, r = i % 2 ? 7.5 : 17;
    const px = s.x + Math.cos(a) * r, py = y + Math.sin(a) * r;
    i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
  }
  ctx.closePath(); ctx.fill(); ctx.stroke();
}

const SKIN = ['#f2c79b', '#c68642', '#8d5524', '#ffdbac'];
// Bigger, readable people: hero in red with a gold cap, scarf and
// backpack; townsfolk in varied coats. Walk bob sells the movement.
function drawPerson(ctx, x, y, hue, t, npc, S, hero = false) {
  const sc = hero ? 1.32 : 1.16;
  const step = Math.sin(t * 7) * 4.5;
  const bob = Math.abs(Math.sin(t * 7)) * 2;
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath(); ctx.ellipse(x, y + 3, 14 * sc, 5.5 * sc, 0, 0, TAU); ctx.fill();
  ctx.save(); ctx.translate(x, y - bob); ctx.scale(sc, sc); ctx.translate(-x, -y);
  ctx.strokeStyle = '#33415c'; ctx.lineWidth = 6.5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x, y - 16); ctx.lineTo(x - 6.5 + step, y); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x, y - 16); ctx.lineTo(x + 6.5 - step, y); ctx.stroke();
  const coat = hero ? '#d90429' : `hsl(${(hue * 360) | 0},62%,48%)`;
  if (hero) { // backpack behind the coat
    ctx.fillStyle = '#2a9d8f';
    ctx.beginPath(); ctx.roundRect(x - 15, y - 38, 9, 22, 4); ctx.fill();
  }
  ctx.fillStyle = coat;
  ctx.beginPath(); ctx.roundRect(x - 11, y - 42, 22, 29, 8); ctx.fill();
  ctx.strokeStyle = coat; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.moveTo(x - 10, y - 36); ctx.lineTo(x - 15.5, y - 21 + step * 0.7); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x + 10, y - 36); ctx.lineTo(x + 15.5, y - 21 - step * 0.7); ctx.stroke();
  if (hero) { // gold scarf
    ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(x - 8, y - 40); ctx.quadraticCurveTo(x, y - 34, x + 9, y - 40); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x + 7, y - 38); ctx.lineTo(x + 12 + Math.sin(t * 5) * 2, y - 26); ctx.stroke();
  }
  ctx.fillStyle = SKIN[((hue * 4) | 0) % 4];
  ctx.beginPath(); ctx.arc(x, y - 52, 11, 0, TAU); ctx.fill();
  ctx.fillStyle = hero ? '#ffd166' : '#3a2e2a';
  ctx.beginPath(); ctx.arc(x, y - 56.5, 11, Math.PI, TAU); ctx.fill();
  if (hero) { ctx.fillStyle = '#e8a812'; ctx.fillRect(x - 11, y - 58.5, 22, 4.5); }
  ctx.restore();
  if (hero) { // soft ring so the player is never lost in a crowd
    ctx.strokeStyle = 'rgba(255,209,102,0.65)'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.ellipse(x, y + 4, 20, 8, 0, 0, TAU); ctx.stroke();
  }
}

function drawCar(ctx, x, y, ang, color) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(ang); ctx.scale(1.12, 1.12);
  ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.beginPath(); ctx.ellipse(3, 6, 31, 14, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = color; ctx.beginPath(); ctx.roundRect(-29, -14, 58, 28, 10); ctx.fill();
  ctx.fillStyle = shade(color, 1.28); ctx.beginPath(); ctx.roundRect(-15, -11, 30, 22, 7); ctx.fill();
  ctx.fillStyle = '#bde0fe'; ctx.fillRect(-11, -9, 10, 18); ctx.fillRect(3, -9, 10, 18);
  ctx.fillStyle = '#222';
  for (const [wx, wy] of [[-18, -15], [18, -15], [-18, 15], [18, 15]]) { ctx.beginPath(); ctx.arc(wx, wy, 6.5, 0, TAU); ctx.fill(); }
  ctx.fillStyle = '#fff3b0'; ctx.fillRect(26, -10, 4, 7); ctx.fillRect(26, 3, 4, 7);
  ctx.restore();
}

function drawJeep(ctx, j, t, S) {
  // Dust puffs while driving sell speed and weight
  if (S.mode === 'jeep' && S.speed > 60) {
    for (let i = 0; i < 4; i++) {
      const back = 40 + i * 17 + ((t * 90) % 17);
      const px = j.x - Math.cos(j.ang) * back + Math.sin(i * 3 + t * 6) * 6;
      const py = j.y - Math.sin(j.ang) * back + 8;
      ctx.fillStyle = `rgba(216,192,141,${0.4 - i * 0.09})`;
      ctx.beginPath(); ctx.arc(px, py, 8 + i * 4, 0, TAU); ctx.fill();
    }
  }
  ctx.save(); ctx.translate(j.x, j.y); ctx.rotate(j.ang); ctx.scale(1.22, 1.22);
  ctx.fillStyle = 'rgba(0,0,0,0.24)'; ctx.beginPath(); ctx.ellipse(3, 7, 35, 16, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#e76f51'; ctx.beginPath(); ctx.roundRect(-33, -16, 66, 32, 9); ctx.fill();
  ctx.fillStyle = '#c1442e'; ctx.beginPath(); ctx.roundRect(-19, -13, 32, 26, 6); ctx.fill();
  ctx.fillStyle = '#bde0fe'; ctx.fillRect(5, -11, 9, 22);
  ctx.fillStyle = '#ffe9a8'; ctx.fillRect(-31, -12, 13, 24); // cargo crate (the parcel)
  ctx.strokeStyle = '#8a5a2b'; ctx.lineWidth = 2; ctx.strokeRect(-31, -12, 13, 24);
  ctx.strokeStyle = '#7a3b26'; ctx.lineWidth = 4; // roll bar
  ctx.beginPath(); ctx.moveTo(-14, -13); ctx.lineTo(-14, 13); ctx.stroke();
  ctx.fillStyle = '#1d1d1d';
  for (const [wx, wy] of [[-21, -17], [21, -17], [-21, 17], [21, 17]]) {
    ctx.beginPath(); ctx.arc(wx, wy, 8.5, 0, TAU); ctx.fill();
    ctx.fillStyle = '#8d99ae'; ctx.beginPath(); ctx.arc(wx, wy, 3.4, 0, TAU); ctx.fill();
    ctx.fillStyle = '#1d1d1d';
  }
  ctx.fillStyle = '#fff3b0'; ctx.fillRect(30, -12, 4.5, 8); ctx.fillRect(30, 4, 4.5, 8);
  ctx.fillStyle = '#f2c79b'; ctx.beginPath(); ctx.arc(-2, 0, 9.5, 0, TAU); ctx.fill();
  ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.arc(-2, 0, 9.5, Math.PI, TAU); ctx.fill();
  ctx.restore();
}

function drawBoat(ctx, b, t) {
  const bob = Math.sin(t * 2 + b.x * 0.01) * 3;
  ctx.save(); ctx.translate(b.x, b.y + bob); ctx.rotate(b.ang); ctx.scale(1.15, 1.15);
  ctx.fillStyle = 'rgba(255,255,255,0.28)'; ctx.beginPath(); ctx.ellipse(-8, 9, 46, 14, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#7f5539';
  ctx.beginPath(); ctx.moveTo(-39, -14); ctx.lineTo(31, -14); ctx.lineTo(48, 0); ctx.lineTo(31, 14); ctx.lineTo(-39, 14); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#a47148'; ctx.fillRect(-35, -11, 64, 22);
  ctx.strokeStyle = '#5b3a29'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(2, 0); ctx.lineTo(2, -55); ctx.stroke();
  ctx.fillStyle = '#fff8e7';
  ctx.beginPath(); ctx.moveTo(5, -53); ctx.lineTo(5, -8); ctx.lineTo(36, -8); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#f1e6cf';
  ctx.beginPath(); ctx.moveTo(-1, -50); ctx.lineTo(-1, -8); ctx.lineTo(-26, -8); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#d90429';
  ctx.beginPath(); ctx.moveTo(2, -55); ctx.lineTo(21, -49); ctx.lineTo(2, -42); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#f2c79b'; ctx.beginPath(); ctx.arc(-17, 0, 9.5, 0, TAU); ctx.fill();
  ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.arc(-17, 0, 9.5, Math.PI, TAU); ctx.fill();
  ctx.restore();
}

function drawPlaceLabel(ctx, p, S) {
  // Suppress labels clipped by the frame or hidden under a HUD panel:
  // a half-readable label is worse than none. Plaza and volcano
  // labels sit lower so they clear the fountain basin and the shrine
  // gate instead of covering them (offsets live in labelBox).
  const lb = labelBox(ctx, p, S);
  if (!lb) return;
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(20,26,38,0.72)';
  ctx.beginPath(); ctx.roundRect(p.x - lb.tw / 2, p.y + lb.dy, lb.tw, 26, 8); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.fillText(lb.label, p.x, p.y + lb.dy + 18);
}

function drawSpeech(ctx, npc) {
  ctx.font = '600 15px system-ui'; ctx.textAlign = 'center';
  const label = `${npc.name}: \u201C${npc.line}\u201D`;
  const wdt = ctx.measureText(label).width + 22;
  ctx.fillStyle = 'rgba(20,26,38,0.92)';
  ctx.beginPath(); ctx.roundRect(npc.x - wdt / 2, npc.y - 112, wdt, 30, 9); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.fillText(label, npc.x, npc.y - 92);
}

// Twelve landmark drawings, one per district, each tall enough to pull
// the eye across the island and distinct at screenshot distance.
function drawLandmark(ctx, p, t, S, audit) {
  const { x, y } = p;
  ctx.fillStyle = 'rgba(0,0,0,0.17)';
  ctx.beginPath(); ctx.ellipse(x + 12, y + 28, 78, 19, 0, 0, TAU); ctx.fill();
  if (p.kind === 'clocktower') {
    ctx.fillStyle = '#e8dcc3'; ctx.fillRect(x - 31, y - 196, 62, 222);
    ctx.fillStyle = '#cbb98f'; ctx.fillRect(x + 18, y - 196, 13, 222);
    ctx.strokeStyle = 'rgba(120,96,64,0.5)'; ctx.lineWidth = 2;
    for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.moveTo(x - 31, y - 160 + i * 42); ctx.lineTo(x + 31, y - 160 + i * 42); ctx.stroke(); }
    ctx.fillStyle = '#3d5a80';
    ctx.beginPath(); ctx.moveTo(x - 44, y - 196); ctx.lineTo(x, y - 270); ctx.lineTo(x + 44, y - 196); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.arc(x, y - 276, 7.5, 0, TAU); ctx.fill();
    ctx.fillStyle = '#fff8e7'; ctx.beginPath(); ctx.arc(x, y - 152, 26, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#33415c'; ctx.lineWidth = 4; ctx.stroke();
    ctx.lineCap = 'round';
    const [hh, mm] = (S?.clock || '09:41').split(':').map(Number);
    const ha = ((hh % 12) + mm / 60) / 12 * TAU - Math.PI / 2, ma = mm / 60 * TAU - Math.PI / 2;
    ctx.beginPath(); ctx.moveTo(x, y - 152); ctx.lineTo(x + Math.cos(ha) * 14, y - 152 + Math.sin(ha) * 14); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x, y - 152); ctx.lineTo(x + Math.cos(ma) * 20, y - 152 + Math.sin(ma) * 20); ctx.stroke();
    ctx.fillStyle = '#5b3a29'; ctx.beginPath(); ctx.roundRect(x - 14, y - 54, 28, 80, 13); ctx.fill();
    // festival bunting from the tower to two plaza poles
    for (const dir of [-1, 1]) {
      ctx.strokeStyle = '#5b3a29'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(x, y - 120); ctx.quadraticCurveTo(x + dir * 95, y - 74, x + dir * 178, y - 104); ctx.stroke();
      for (let i = 1; i < 8; i++) {
        const k = i / 8, fx = x + dir * 178 * k, fy = y - 120 + 46 * Math.sin(k * Math.PI) + 16 * k;
        ctx.fillStyle = ['#d90429', '#ffd166', '#2a9d8f', '#4361ee'][i % 4];
        ctx.beginPath(); ctx.moveTo(fx, fy); ctx.lineTo(fx + dir * 15, fy + 2); ctx.lineTo(fx + dir * 7, fy + 17); ctx.closePath(); ctx.fill();
      }
    }
    // fountain in front
    ctx.fillStyle = '#9aa5b1'; ctx.beginPath(); ctx.ellipse(x, y + 70, 58, 19, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#7fc8bc'; ctx.beginPath(); ctx.ellipse(x, y + 67, 52, 16, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#e9f5f2'; ctx.lineWidth = 3;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath(); ctx.moveTo(x, y + 42);
      ctx.quadraticCurveTo(x + i * 17, y + 8 + Math.sin(t * 4 + i) * 3, x + i * 23, y + 64); ctx.stroke();
    }
  } else if (p.kind === 'lighthouse') {
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = i % 2 ? '#d90429' : '#fff8e7';
      const wdt = 56 - i * 5;
      ctx.fillRect(x - wdt / 2, y - 34 - i * 43, wdt, 43);
    }
    ctx.fillStyle = '#33415c'; ctx.fillRect(x - 25, y - 280, 50, 31);
    ctx.fillStyle = '#ffe66d'; ctx.beginPath(); ctx.arc(x, y - 264, 13.5, 0, TAU); ctx.fill();
    const beam = ctx.createLinearGradient(x, y - 264, x + Math.cos(t * 0.5) * 360, y - 264);
    beam.addColorStop(0, 'rgba(255,230,109,0.38)'); beam.addColorStop(1, 'rgba(255,230,109,0)');
    ctx.fillStyle = beam;
    const a = t * 0.5;
    ctx.beginPath(); ctx.moveTo(x, y - 264);
    ctx.lineTo(x + Math.cos(a) * 360, y - 264 + Math.sin(a) * 130 - 48);
    ctx.lineTo(x + Math.cos(a) * 360, y - 264 + Math.sin(a) * 130 + 48);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#33415c';
    ctx.beginPath(); ctx.moveTo(x - 33, y - 280); ctx.lineTo(x, y - 322); ctx.lineTo(x + 33, y - 280); ctx.closePath(); ctx.fill();
    // pier, moored fishing boats and harbour crane
    ctx.fillStyle = '#8a6a48'; ctx.fillRect(x - 165, y + 94, 330, 21);
    ctx.strokeStyle = '#6b4a2f'; ctx.lineWidth = 3;
    for (let i = 0; i < 9; i++) { ctx.beginPath(); ctx.moveTo(x - 155 + i * 40, y + 94); ctx.lineTo(x - 155 + i * 40, y + 115); ctx.stroke(); }
    for (const [bx, col] of [[-120, '#4361ee'], [96, '#2a9d8f'], [150, '#e76f51']]) {
      const bob = Math.sin(t * 2 + bx) * 3;
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.moveTo(x + bx - 30, y + 128 + bob); ctx.lineTo(x + bx + 30, y + 128 + bob);
      ctx.lineTo(x + bx + 20, y + 142 + bob); ctx.lineTo(x + bx - 20, y + 142 + bob); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#5b3a29'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(x + bx, y + 128 + bob); ctx.lineTo(x + bx, y + 92 + bob); ctx.stroke();
    }
    ctx.strokeStyle = '#7d8794'; ctx.lineWidth = 7; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x + 196, y + 92); ctx.lineTo(x + 196, y - 60); ctx.lineTo(x + 110, y - 60); ctx.stroke();
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(x + 126, y - 60); ctx.lineTo(x + 126, y - 18 + Math.sin(t * 1.2) * 4); ctx.stroke();
    ctx.fillStyle = '#c89b6a'; ctx.fillRect(x + 112, y - 18 + Math.sin(t * 1.2) * 4, 28, 24);
  } else if (p.kind === 'volcano') {
    ctx.fillStyle = '#5d4a42';
    ctx.beginPath(); ctx.moveTo(x - 248, y + 62); ctx.lineTo(x - 62, y - 256); ctx.lineTo(x + 62, y - 256); ctx.lineTo(x + 248, y + 62); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#6f594d';
    ctx.beginPath(); ctx.moveTo(x, y - 256); ctx.lineTo(x + 62, y - 256); ctx.lineTo(x + 248, y + 62); ctx.lineTo(x + 62, y + 62); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(40,28,24,0.45)'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    for (const off of [-150, -96, 110, 168]) {
      ctx.beginPath(); ctx.moveTo(x + off * 0.32, y - 190); ctx.quadraticCurveTo(x + off * 0.7, y - 60, x + off, y + 52); ctx.stroke();
    }
    const lavaGlow = ctx.createRadialGradient(x, y - 252, 6, x, y - 252, 120);
    lavaGlow.addColorStop(0, 'rgba(255,140,40,0.55)'); lavaGlow.addColorStop(1, 'rgba(255,140,40,0)');
    ctx.fillStyle = lavaGlow; ctx.beginPath(); ctx.arc(x, y - 252, 120, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ff6b35'; ctx.beginPath(); ctx.ellipse(x, y - 254, 60, 16, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.ellipse(x, y - 256, 35, 9.5, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#ff6b35'; ctx.lineWidth = 10;
    ctx.beginPath(); ctx.moveTo(x - 18, y - 244); ctx.quadraticCurveTo(x - 54, y - 120, x - 100, y + 32); ctx.stroke();
    ctx.strokeStyle = '#ffb703'; ctx.lineWidth = 4.5;
    ctx.beginPath(); ctx.moveTo(x - 18, y - 244); ctx.quadraticCurveTo(x - 54, y - 120, x - 100, y + 32); ctx.stroke();
    for (let i = 0; i < 6; i++) { // smoke plume
      const sy = y - 292 - ((t * 27 + i * 36) % 160);
      ctx.fillStyle = `rgba(242,242,242,${0.5 - (y - 292 - sy) / 360})`;
      ctx.beginPath(); ctx.arc(x + Math.sin(t + i * 2) * 17 + (y - 292 - sy) * 0.26, sy, 18 + (y - 292 - sy) * 0.14, 0, TAU); ctx.fill();
    }
    for (let i = 0; i < 14; i++) { // rising embers
      const ey = y - 40 - ((t * 42 + i * 53) % 230);
      const ex = x + Math.sin(t * 2 + i * 2.7) * 70;
      ctx.fillStyle = `rgba(255,${150 + (i % 4) * 24},60,${0.85 - (y - 40 - ey) / 300})`;
      ctx.beginPath(); ctx.arc(ex, ey, 3, 0, TAU); ctx.fill();
    }
    // shrine gate, stone lanterns and brazier at the foot
    ctx.fillStyle = '#b23a48';
    ctx.fillRect(x - 88, y + 6, 14, 76); ctx.fillRect(x + 74, y + 6, 14, 76);
    ctx.fillRect(x - 108, y - 10, 216, 16); ctx.fillRect(x - 90, y + 22, 180, 11);
    for (const dir of [-1, 1]) {
      ctx.fillStyle = '#8d99ae';
      ctx.fillRect(x + dir * 128 - 9, y + 34, 18, 42);
      ctx.fillStyle = '#ffe66d'; ctx.fillRect(x + dir * 128 - 6, y + 42, 12, 12);
      ctx.fillStyle = '#6c757d';
      ctx.beginPath(); ctx.moveTo(x + dir * 128 - 15, y + 34); ctx.lineTo(x + dir * 128, y + 20); ctx.lineTo(x + dir * 128 + 15, y + 34); ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = '#3a2e2a'; ctx.beginPath(); ctx.ellipse(x, y + 76, 27, 10.5, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ff9f1c';
    ctx.beginPath(); ctx.moveTo(x - 14, y + 74); ctx.quadraticCurveTo(x, y + 28 + Math.sin(t * 8) * 7, x + 14, y + 74); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffd166';
    ctx.beginPath(); ctx.moveTo(x - 7, y + 74); ctx.quadraticCurveTo(x, y + 44 + Math.sin(t * 9) * 5, x + 7, y + 74); ctx.closePath(); ctx.fill();
  } else if (p.kind === 'castle') {
    // moat ring and drawbridge
    ctx.strokeStyle = 'rgba(38,120,160,0.75)'; ctx.lineWidth = 17;
    ctx.beginPath(); ctx.ellipse(x, y + 34, 196, 62, 0, 0.15, Math.PI - 0.15); ctx.stroke();
    ctx.fillStyle = '#a47148'; ctx.fillRect(x - 24, y + 58, 48, 62);
    ctx.strokeStyle = '#7a5230'; ctx.lineWidth = 3;
    for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(x - 24, y + 72 + i * 15); ctx.lineTo(x + 24, y + 72 + i * 15); ctx.stroke(); }
    ctx.fillStyle = '#9aa5b1'; ctx.fillRect(x - 124, y - 124, 248, 156);
    ctx.fillStyle = '#7d8794'; ctx.fillRect(x + 72, y - 124, 52, 156);
    ctx.strokeStyle = 'rgba(90,100,112,0.55)'; ctx.lineWidth = 2;
    for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(x - 124, y - 88 + i * 36); ctx.lineTo(x + 124, y - 88 + i * 36); ctx.stroke(); }
    for (const tx of [-124, 86]) {
      ctx.fillStyle = '#aeb8c2'; ctx.fillRect(x + tx, y - 202, 54, 234);
      ctx.fillStyle = '#3d5a80';
      ctx.beginPath(); ctx.moveTo(x + tx - 9, y - 202); ctx.lineTo(x + tx + 27, y - 272); ctx.lineTo(x + tx + 63, y - 202); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#33415c'; ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.moveTo(x + tx + 27, y - 272); ctx.lineTo(x + tx + 27, y - 300); ctx.stroke();
      ctx.fillStyle = '#d90429';
      ctx.beginPath(); ctx.moveTo(x + tx + 27, y - 300); ctx.lineTo(x + tx + 62, y - 290 + Math.sin(t * 5 + tx) * 3.5); ctx.lineTo(x + tx + 27, y - 278); ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = '#8d99ae';
    for (let i = 0; i < 8; i++) ctx.fillRect(x - 122 + i * 32, y - 145, 18, 23);
    // bell arch above the gate — the final quest target
    ctx.fillStyle = '#aeb8c2'; ctx.fillRect(x - 34, y - 196, 68, 58);
    ctx.fillStyle = '#33415c'; ctx.beginPath(); ctx.roundRect(x - 20, y - 190, 40, 46, 18); ctx.fill();
    ctx.fillStyle = '#ffd166';
    ctx.beginPath(); ctx.moveTo(x - 13, y - 152); ctx.quadraticCurveTo(x - 13, y - 178, x, y - 182);
    ctx.quadraticCurveTo(x + 13, y - 178, x + 13, y - 152); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#3a2e2a'; ctx.beginPath(); ctx.roundRect(x - 31, y - 68, 62, 100, 27); ctx.fill();
    ctx.fillStyle = '#ffe9a8';
    for (const [wx, wy] of [[-88, -96], [-42, -96], [42, -96], [88, -96], [-97, -166], [113, -166]]) ctx.fillRect(x + wx, y + wy, 13, 20);
    for (const dir of [-1, 1]) { // banners
      ctx.fillStyle = dir < 0 ? '#4361ee' : '#d90429';
      ctx.fillRect(x + dir * 62 - 11, y - 118, 22, 58);
      ctx.beginPath(); ctx.moveTo(x + dir * 62 - 11, y - 60); ctx.lineTo(x + dir * 62, y - 46); ctx.lineTo(x + dir * 62 + 11, y - 60); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffd166'; ctx.font = '700 15px system-ui'; ctx.textAlign = 'center';
      ctx.fillText('★', x + dir * 62, y - 84);
    }
  } else if (p.kind === 'snowpeak') {
    ctx.fillStyle = '#a8c3d1';
    ctx.beginPath(); ctx.moveTo(x - 238, y + 72); ctx.lineTo(x, y - 308); ctx.lineTo(x + 238, y + 72); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#8fb0c2';
    ctx.beginPath(); ctx.moveTo(x, y - 308); ctx.lineTo(x + 238, y + 72); ctx.lineTo(x + 42, y + 72); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x - 40, y - 210); ctx.quadraticCurveTo(x - 90, y - 90, x - 150, y + 40); ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.moveTo(x - 76, y - 188); ctx.lineTo(x, y - 308); ctx.lineTo(x + 76, y - 188);
    ctx.lineTo(x + 37, y - 212); ctx.lineTo(x + 4, y - 184); ctx.lineTo(x - 35, y - 214); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#d90429'; ctx.fillRect(x - 3, y - 346, 6, 40);
    ctx.beginPath(); ctx.moveTo(x + 3, y - 346); ctx.lineTo(x + 36, y - 337 + Math.sin(t * 6) * 3); ctx.lineTo(x + 3, y - 326); ctx.closePath(); ctx.fill();
    // ski lift cabins crossing the slope
    ctx.strokeStyle = 'rgba(51,65,92,0.7)'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(x - 210, y + 30); ctx.lineTo(x + 30, y - 250); ctx.stroke();
    for (let i = 0; i < 3; i++) {
      const k = ((t * 0.03 + i / 3) % 1);
      const cx = x - 210 + 240 * k, cy = y + 30 - 280 * k;
      if (audit ? !audit.clear([cx - 14, cy + 5, cx + 14, cy + 29], p.y + 30)
                : !signVisible(S, cx - 13, cy + 6, cx + 13, cy + 28)) continue;
      ctx.fillStyle = ['#d90429', '#4361ee', '#ffb703'][i];
      ctx.beginPath(); ctx.roundRect(cx - 13, cy + 6, 26, 22, 5); ctx.fill();
      ctx.fillStyle = '#bde0fe'; ctx.fillRect(cx - 9, cy + 10, 18, 9);
    }
    for (let i = 0; i < 16; i++) { // falling snow near the peak
      const sx = x - 190 + ((i * 67 + t * 24) % 380);
      const sy = y - 300 + ((i * 89 + t * 38) % 330);
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath(); ctx.arc(sx, sy, 2.6, 0, TAU); ctx.fill();
    }
  } else if (p.kind === 'observatory') {
    // Sits lower on its hill than the other landmarks so the dome and
    // telescope clear the quest card when the volcano fills the frame.
    ctx.fillStyle = '#e8e4da'; ctx.fillRect(x - 79, y - 55, 158, 126);
    ctx.fillStyle = '#c9c2b2'; ctx.fillRect(x + 42, y - 55, 37, 126);
    ctx.fillStyle = '#5e7a8a';
    ctx.beginPath(); ctx.arc(x, y - 55, 85, Math.PI, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(x, y - 55, 62, Math.PI * 1.08, Math.PI * 1.55); ctx.stroke();
    ctx.fillStyle = '#48626f'; ctx.fillRect(x - 14, y - 162, 28, 112);
    ctx.save(); ctx.translate(x, y - 114); ctx.rotate(-0.5);
    ctx.fillStyle = '#d9d9d9'; ctx.fillRect(0, -13, 104, 26);
    ctx.fillStyle = '#8d99ae'; ctx.fillRect(88, -16, 24, 32);
    ctx.fillStyle = '#ffd166'; ctx.fillRect(104, -16, 8, 32);
    ctx.restore();
    // star sparkles above the dome — the new star of quest 7
    for (let i = 0; i < 7; i++) {
      const sx = x - 130 + i * 44, sy = y - 170 - Math.sin(t * 2 + i * 1.8) * 9 - (i % 3) * 18;
      const r = 5 + Math.sin(t * 3.4 + i * 2.2) * 2.2;
      ctx.fillStyle = '#ffe66d';
      ctx.beginPath();
      ctx.moveTo(sx, sy - r * 1.8); ctx.lineTo(sx + r * 0.45, sy - r * 0.45); ctx.lineTo(sx + r * 1.8, sy);
      ctx.lineTo(sx + r * 0.45, sy + r * 0.45); ctx.lineTo(sx, sy + r * 1.8); ctx.lineTo(sx - r * 0.45, sy + r * 0.45);
      ctx.lineTo(sx - r * 1.8, sy); ctx.lineTo(sx - r * 0.45, sy - r * 0.45);
      ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = '#5b3a29'; ctx.fillRect(x - 15, y - 6, 30, 77);
    ctx.fillStyle = '#ffe9a8'; ctx.fillRect(x - 60, y - 28, 17, 21); ctx.fillRect(x + 46, y - 28, 17, 21);
  } else if (p.kind === 'windmill') {
    // flower field at its foot
    for (let i = 0; i < 26; i++) {
      const fx = x - 150 + (i * 47) % 300, fy = y + 44 + ((i * 31) % 56);
      ctx.fillStyle = ['#ff8fa3', '#ffd166', '#ffffff', '#c77dff'][i % 4];
      ctx.beginPath(); ctx.arc(fx, fy, 4, 0, TAU); ctx.fill();
    }
    ctx.fillStyle = '#f1e6cf';
    ctx.beginPath(); ctx.moveTo(x - 46, y + 42); ctx.lineTo(x - 27, y - 156); ctx.lineTo(x + 27, y - 156); ctx.lineTo(x + 46, y + 42); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e2d3b4';
    ctx.beginPath(); ctx.moveTo(x + 8, y - 156); ctx.lineTo(x + 27, y - 156); ctx.lineTo(x + 46, y + 42); ctx.lineTo(x + 16, y + 42); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#bc6c25';
    ctx.beginPath(); ctx.moveTo(x - 36, y - 156); ctx.lineTo(x, y - 204); ctx.lineTo(x + 36, y - 156); ctx.closePath(); ctx.fill();
    ctx.save(); ctx.translate(x, y - 144); ctx.rotate(t * 0.55);
    for (let i = 0; i < 4; i++) {
      ctx.rotate(Math.PI / 2);
      ctx.fillStyle = '#fff8e7'; ctx.strokeStyle = '#8a6a48'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(15, -110); ctx.lineTo(43, -110); ctx.lineTo(17, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = 'rgba(138,106,72,0.6)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(8, -36); ctx.lineTo(26, -36); ctx.moveTo(11, -72); ctx.lineTo(34, -72); ctx.stroke();
    }
    ctx.restore();
    ctx.fillStyle = '#5b3a29'; ctx.beginPath(); ctx.arc(x, y - 144, 10.5, 0, TAU); ctx.fill();
    ctx.fillRect(x - 13, y - 6, 26, 48);
    ctx.fillStyle = '#ffe9a8'; ctx.fillRect(x - 9, y - 96, 18, 22);
  } else if (p.kind === 'cave') {
    ctx.fillStyle = '#6c757d';
    ctx.beginPath(); ctx.moveTo(x - 156, y + 52); ctx.quadraticCurveTo(x - 124, y - 158, x, y - 178);
    ctx.quadraticCurveTo(x + 136, y - 158, x + 156, y + 52); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#868e96';
    ctx.beginPath(); ctx.moveTo(x - 156, y + 52); ctx.quadraticCurveTo(x - 124, y - 158, x, y - 178);
    ctx.quadraticCurveTo(x - 40, y - 90, x - 52, y + 52); ctx.closePath(); ctx.fill();
    const mouthGlow = ctx.createRadialGradient(x, y - 10, 8, x, y - 10, 130);
    mouthGlow.addColorStop(0, 'rgba(157,78,221,0.5)'); mouthGlow.addColorStop(1, 'rgba(157,78,221,0)');
    ctx.fillStyle = mouthGlow; ctx.beginPath(); ctx.arc(x, y - 10, 130, 0, TAU); ctx.fill();
    ctx.fillStyle = '#171a21';
    ctx.beginPath(); ctx.moveTo(x - 54, y + 52); ctx.quadraticCurveTo(x - 48, y - 88, x, y - 96);
    ctx.quadraticCurveTo(x + 48, y - 88, x + 54, y + 52); ctx.closePath(); ctx.fill();
    const cry = (cx, cy, s, col) => {
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.moveTo(cx, cy - 48 * s); ctx.lineTo(cx + 14 * s, cy); ctx.lineTo(cx - 14 * s, cy); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.beginPath(); ctx.moveTo(cx, cy - 48 * s); ctx.lineTo(cx + 6 * s, cy); ctx.lineTo(cx - 4 * s, cy); ctx.closePath(); ctx.fill();
    };
    cry(x - 96, y + 46, 1.35, '#9d4edd'); cry(x + 100, y + 48, 1.12, '#4cc9f0');
    cry(x - 68, y + 54, 0.85, '#f72585'); cry(x + 72, y + 56, 0.75, '#9d4edd');
    cry(x - 27, y + 42, 0.6, '#4cc9f0'); cry(x + 30, y + 44, 0.5, '#f72585');
    for (let i = 0; i < 8; i++) { // crystal motes drifting from the mouth
      const mx = x + Math.sin(t * 0.9 + i * 2.4) * 52;
      const my = y + 30 - ((t * 20 + i * 31) % 110);
      ctx.fillStyle = `rgba(199,125,255,${0.8 - (y + 30 - my) / 150})`;
      ctx.beginPath(); ctx.arc(mx, my, 2.8, 0, TAU); ctx.fill();
    }
  } else if (p.kind === 'market') {
    for (let i = 0; i < 5; i++) {
      const sx = x - 156 + i * 78, sy = y + (i % 2) * 58 - 12;
      const col = ['#d90429', '#2a9d8f', '#f4a261', '#4361ee', '#e9c46a'][i];
      ctx.fillStyle = 'rgba(0,0,0,0.16)';
      ctx.beginPath(); ctx.ellipse(sx + 4, sy + 34, 36, 9, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#8a6a48'; ctx.fillRect(sx - 32, sy, 64, 32);
      ctx.fillStyle = '#a47148'; ctx.fillRect(sx - 32, sy, 64, 9);
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.moveTo(sx - 43, sy - 7); ctx.lineTo(sx, sy - 48); ctx.lineTo(sx + 43, sy - 7); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.88)';
      for (let k = -2; k <= 2; k++) {
        ctx.beginPath();
        ctx.moveTo(sx + k * 16 - 6.5, sy - 7 - (2 - Math.abs(k)) * 8.5);
        ctx.lineTo(sx + k * 16 + 6.5, sy - 7 - (2 - Math.abs(k)) * 8.5);
        ctx.lineTo(sx + k * 16, sy - 22 - (2 - Math.abs(k)) * 8.5);
        ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = ['#ffb703', '#90e0a8', '#ff8fa3', '#ffd6a5', '#caffbf'][i];
      for (let k = 0; k < 6; k++) { ctx.beginPath(); ctx.arc(sx - 24 + k * 10, sy + 17, 5.8, 0, TAU); ctx.fill(); }
      ctx.fillStyle = '#6b4a2f';
      ctx.fillRect(sx - 30, sy - 4, 5, 36); ctx.fillRect(sx + 25, sy - 4, 5, 36);
    }
    // double bunting with string lights over the square
    for (const lift of [0, 34]) {
      ctx.strokeStyle = '#5b3a29'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(x - 198, y - 104 - lift); ctx.quadraticCurveTo(x, y - 58 - lift, x + 198, y - 104 - lift); ctx.stroke();
      for (let i = 0; i < 12; i++) {
        const k = i / 11, fx = x - 190 + k * 380, fy = y - 102 - lift + Math.sin(k * Math.PI) * 34;
        ctx.fillStyle = ['#d90429', '#ffd166', '#2a9d8f', '#4361ee'][i % 4];
        ctx.beginPath(); ctx.moveTo(fx, fy); ctx.lineTo(fx + 16, fy + 2); ctx.lineTo(fx + 8, fy + 18); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#ffe66d';
        ctx.beginPath(); ctx.arc(fx + 8, fy + 22, 3, 0, TAU); ctx.fill();
      }
    }
  } else if (p.kind === 'farm') {
    ctx.fillStyle = '#b23a48'; ctx.fillRect(x - 89, y - 100, 178, 132);
    ctx.fillStyle = '#8c2f39'; ctx.fillRect(x + 50, y - 100, 39, 132);
    ctx.strokeStyle = 'rgba(255,248,231,0.5)'; ctx.lineWidth = 3;
    for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(x - 89, y - 66 + i * 32); ctx.lineTo(x + 89, y - 66 + i * 32); ctx.stroke(); }
    ctx.fillStyle = '#6d6875';
    ctx.beginPath(); ctx.moveTo(x - 104, y - 100); ctx.lineTo(x, y - 176); ctx.lineTo(x + 104, y - 100); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#8d8595';
    ctx.beginPath(); ctx.moveTo(x - 104, y - 100); ctx.lineTo(x, y - 176); ctx.lineTo(x + 20, y - 100); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fff8e7'; ctx.fillRect(x - 31, y - 60, 62, 92);
    ctx.strokeStyle = '#b23a48'; ctx.lineWidth = 6.5;
    ctx.beginPath(); ctx.moveTo(x - 31, y - 60); ctx.lineTo(x + 31, y + 32); ctx.moveTo(x + 31, y - 60); ctx.lineTo(x - 31, y + 32); ctx.stroke();
    ctx.fillStyle = '#fff8e7'; ctx.fillRect(x - 16, y - 142, 32, 28);
    ctx.strokeStyle = '#b23a48'; ctx.lineWidth = 3.5; ctx.strokeRect(x - 16, y - 142, 32, 28);
    ctx.fillStyle = '#c9c2b2'; ctx.fillRect(x + 122, y - 156, 46, 188);
    ctx.fillStyle = '#8d99ae'; ctx.beginPath(); ctx.arc(x + 145, y - 156, 25, Math.PI, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(120,110,96,0.6)'; ctx.lineWidth = 2.5;
    for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(x + 122, y - 110 + i * 42); ctx.lineTo(x + 168, y - 110 + i * 42); ctx.stroke(); }
    ctx.fillStyle = '#e9c46a';
    for (const [hx, hy] of [[-156, 48], [-116, 66], [156, 60], [196, 40]]) {
      ctx.beginPath(); ctx.ellipse(x + hx, y + hy, 27, 18, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#c9a227'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.ellipse(x + hx, y + hy, 16, 10, 0, 0, TAU); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(x + hx, y + hy, 7, 4.5, 0, 0, TAU); ctx.stroke();
    }
    // Scarecrow watching the crops — a person-shaped ambient entity,
    // so in staged scenes it draws only whole and clear (it used to
    // hang truncated off the Welcome backdrop's bottom edge).
    if (!audit || audit.clear([x - 228, y - 82, x - 164, y + 32], p.y + 30)) {
      ctx.strokeStyle = '#6b4a2f'; ctx.lineWidth = 5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x - 196, y + 30); ctx.lineTo(x - 196, y - 52); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x - 226, y - 34); ctx.lineTo(x - 166, y - 40); ctx.stroke();
      ctx.fillStyle = '#4361ee'; ctx.fillRect(x - 210, y - 46, 28, 34);
      ctx.fillStyle = '#f2c79b'; ctx.beginPath(); ctx.arc(x - 196, y - 58, 11, 0, TAU); ctx.fill();
      ctx.fillStyle = '#e9c46a';
      ctx.beginPath(); ctx.ellipse(x - 196, y - 66, 19, 6, 0, 0, TAU); ctx.fill();
      ctx.fillRect(x - 206, y - 80, 20, 15);
    }
  } else if (p.kind === 'forest') {
    // carved gateway arch into the pines
    ctx.fillStyle = '#7f5539';
    ctx.fillRect(x - 92, y - 88, 17, 118); ctx.fillRect(x + 75, y - 88, 17, 118);
    // The name board draws only when fully in frame and clear of panels
    // (and, in staged scenes, of anything painted over it): a
    // truncated "…EST" at the edge was a QC defect in two shots.
    if (audit ? audit.clear([x - 112, y - 122, x + 112, y - 98], p.y + 30)
              : signVisible(S, x - 112, y - 122, x + 112, y - 98)) {
      ctx.fillStyle = '#5b3a29'; ctx.fillRect(x - 112, y - 122, 224, 24);
      ctx.fillStyle = '#ffe9a8'; ctx.font = 'bold 22px system-ui'; ctx.textAlign = 'center';
      ctx.fillText('PINE FOREST', x, y - 105);
    }
    ctx.fillStyle = '#6b4a2f'; ctx.fillRect(x - 96, y - 92, 192, 13);
    for (const dir of [-1, 1]) { // lanterns on the gate posts
      const lx = x + dir * 84;
      ctx.fillStyle = '#ffe66d'; ctx.strokeStyle = '#5b3a29'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.roundRect(lx - 8, y - 74, 16, 20, 4); ctx.fill(); ctx.stroke();
    }
    // mushroom ring at the gate
    for (let i = 0; i < 6; i++) {
      const mx = x - 60 + i * 24, my = y + 44 + (i % 2) * 12;
      ctx.fillStyle = '#fff8e7'; ctx.fillRect(mx - 3, my - 8, 6, 9);
      ctx.fillStyle = '#d90429';
      ctx.beginPath(); ctx.arc(mx, my - 8, 9, Math.PI, TAU); ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(mx - 3, my - 12, 1.8, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(mx + 3.5, my - 10, 1.5, 0, TAU); ctx.fill();
    }
  } else if (p.kind === 'beach') {
    for (let i = 0; i < 4; i++) {
      const ux = x - 126 + i * 82, uy = y + (i % 2) * 36;
      ctx.fillStyle = 'rgba(0,0,0,0.14)';
      ctx.beginPath(); ctx.ellipse(ux + 8, uy + 28, 34, 8, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#8a6a48'; ctx.lineWidth = 4.5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(ux, uy + 28); ctx.lineTo(ux + 7, uy - 28); ctx.stroke();
      ctx.fillStyle = ['#ef476f', '#ffd166', '#06d6a0', '#118ab2'][i];
      ctx.beginPath(); ctx.moveTo(ux - 43, uy - 24); ctx.quadraticCurveTo(ux + 7, uy - 63, ux + 57, uy - 24);
      ctx.quadraticCurveTo(ux + 31, uy - 37, ux + 7, uy - 26); ctx.quadraticCurveTo(ux - 17, uy - 37, ux - 43, uy - 24); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.beginPath(); ctx.moveTo(ux - 14, uy - 31); ctx.quadraticCurveTo(ux + 7, uy - 52, ux + 28, uy - 31);
      ctx.quadraticCurveTo(ux + 7, uy - 38, ux - 14, uy - 31); ctx.fill();
    }
    // sandcastle with a flag
    const cx = x + 168, cy = y + 52;
    ctx.fillStyle = '#e8d29a';
    ctx.fillRect(cx - 30, cy - 26, 60, 30);
    ctx.fillRect(cx - 42, cy - 44, 20, 48); ctx.fillRect(cx + 22, cy - 44, 20, 48);
    ctx.fillRect(cx - 12, cy - 58, 24, 62);
    ctx.fillStyle = '#d9bd7f';
    for (const tx of [-42, 22]) for (let i = 0; i < 3; i++) ctx.fillRect(cx + tx + i * 7, cy - 52, 5, 9);
    ctx.strokeStyle = '#8a6a48'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(cx, cy - 58); ctx.lineTo(cx, cy - 88); ctx.stroke();
    ctx.fillStyle = '#ef476f';
    ctx.beginPath(); ctx.moveTo(cx, cy - 88); ctx.lineTo(cx + 24, cy - 81 + Math.sin(t * 6) * 2.5); ctx.lineTo(cx, cy - 73); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#b39b6d'; ctx.beginPath(); ctx.roundRect(cx - 8, cy - 20, 16, 24, 7); ctx.fill();
    // shells scattered on the sand
    for (let i = 0; i < 9; i++) {
      const sx = x - 170 + i * 42, sy = y + 66 + (i % 3) * 13;
      ctx.fillStyle = ['#ffb3c6', '#ffffff', '#ffd6a5'][i % 3];
      ctx.beginPath(); ctx.arc(sx, sy, 6, Math.PI, TAU); ctx.fill();
    }
  }
}
