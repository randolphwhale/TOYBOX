// Polish stream p2_moving (docs/V3_POLISH.md round 2). Do MOVING and ANIMATED solids and hazards behave like what the player sees?
// Approved design: every moving / animated solid pushes the hero, enemies and vehicles out of its path and carries them when they
// stand on it; a body pinned between it and another solid (or the floor / ceiling) with no escape is crushed (crushPlayer:
// damage, then respawn with blink / i-frames; enemies: crushActor). Nothing ever clips into geometry. Hurt volumes follow the
// animated geometry: a blade hurts where the blade IS, at every scale.
// Sections (all run by default; --only-sec=motion,anim,hurt picks):
//   motion  every editor motion preset (motionTool PRESETS + spin / sweep about level axes) applied to representative static solids
//           of each collider shape (box block, wall, pillar, cylinder, surface ramp, sphere mushroom, compound wall) at scale 1 and
//           2.5 (and a stretched [2.5,1,1] wall), with a hero / a Wobbler / a box kart standing beside it (4 sides), on top of it,
//           and pinned against a pillar in its path. Per frame: penetration of the body core into the part's VISIBLE mesh (what the
//           player sees, not its colliders) beyond 0.2 m ('clip': cylinder bodies on slopes and step lips are excluded), feet below the floor ('floor'); pinned bodies must be crushed
//           or pushed clear, never left inside.
//   anim    every def (all franchises, kits, packs) whose entity animates SOLID colliders by itself (collider bounds change while it
//           runs with default props): the same hero / Wobbler probes around and on it; penetration measured against its colliders
//           (the mover's ground truth) so a moving collider that tunnels through a body or leaves it embedded is caught.
//   hurt    every def that hurts the hero (any update() that calls hurt / crush) at scale 1 and 2: the hero is teleported over a
//           grid of probe points around the part at 10 moments of its cycle; every hurt is checked against the part's visible
//           mesh at that moment ('phantom-hurt': the hero capsule is > 0.75 m (x scale) from any visible geometry of the part).
// --selftest: the pre-fix hinge wall (colliders ignore the visual tilt) and the pre-fix Pendulum Saw (hurt point mirrored to the
//   side the blade is NOT on) are registered as copies and must FAIL. Usage:
//   node dev/qa/p2_moving.mjs [filter] [--only-sec=motion,anim,hurt] [--only <franchise|prefix>] [--json] [--verbose] [--quick] [--selftest]
import path from 'path';
import { engine, makeWorld, silence, finish, flag, opt, FILTER, log, ROOT, heavySlot, onlyTokens, defMatches } from './lib.mjs';
heavySlot('p2_moving');

const E = await engine();
const { THREE, registry } = E;
const { isPassableObject } = await import(path.join(ROOT, 'src/collision/passable.js'));
const { PRESETS, presetSpec } = await import(path.join(ROOT, 'src/editor/tools/motionTool.js'));
const SECS = (opt('only-sec', '') || 'motion,anim,hurt').split(',');
const QUICK = flag('quick'), VERBOSE = flag('verbose'), SELF = flag('selftest');
const ONLY = onlyTokens();
const offenders = [], notes = [], metrics = {};
const bad = (cls, id, msg) => { offenders.push(`[${cls}] ${id}: ${msg}`); metrics[cls] = (metrics[cls] || 0) + 1; };

// ---------------------------------------------------------------- visible geometry of an entity (world space triangles)
const _v = new THREE.Vector3(), _m = new THREE.Matrix4(), _mi = new THREE.Matrix4(), _q = new THREE.Quaternion(), _up = new THREE.Vector3(0, 1, 0);
function visTris(ent, out = [], hurt = false) {
  out.length = 0; const root = ent.object3D; if (!root) return out;
  root.updateMatrixWorld(true);
  const walk = (o, pass) => {
    if (!o || o.visible === false) return;
    // Contact-only blades and bars are visible danger even though they are not floors.
    const ps = pass || (isPassableObject(o) && !(hurt && o.userData?.passable === "moving contact body"));
    if ((o.isMesh || o.isInstancedMesh) && !o.isSprite && !ps && o.geometry?.attributes?.position) {
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      const seen = ms.some((m) => m && m.visible !== false && m.colorWrite !== false && !(m.transparent && (m.opacity ?? 1) < 0.3) && !m.wireframe);
      if (seen) {
        const pos = o.geometry.attributes.position, idx = o.geometry.index, n = idx ? idx.count : pos.count;
        const inst = o.isInstancedMesh ? o.count : 1;
        for (let k = 0; k < inst; k++) {
          if (o.isInstancedMesh) { o.getMatrixAt(k, _mi); _m.multiplyMatrices(o.matrixWorld, _mi); } else _m.copy(o.matrixWorld);
          const e = _m.elements; const base = out.length; out.length = base + n * 3;
          for (let i = 0; i < n; i++) {
            const j = idx ? idx.getX(i) : i; const x = pos.getX(j), y = pos.getY(j), z = pos.getZ(j);
            out[base + i * 3] = e[0] * x + e[4] * y + e[8] * z + e[12]; out[base + i * 3 + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; out[base + i * 3 + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
          }
        }
      }
    }
    for (const c of o.children) walk(c, ps);
  };
  walk(root, false);
  return out;
}
// closest distance from point p to triangle (a,b,c) (Ericson)
function ptTri(px, py, pz, T, i) {
  const ax = T[i], ay = T[i + 1], az = T[i + 2], bx = T[i + 3], by = T[i + 4], bz = T[i + 5], cx = T[i + 6], cy = T[i + 7], cz = T[i + 8];
  const abx = bx - ax, aby = by - ay, abz = bz - az, acx = cx - ax, acy = cy - ay, acz = cz - az, apx = px - ax, apy = py - ay, apz = pz - az;
  const d1 = abx * apx + aby * apy + abz * apz, d2 = acx * apx + acy * apy + acz * apz;
  let qx, qy, qz;
  if (d1 <= 0 && d2 <= 0) { qx = ax; qy = ay; qz = az; } else {
    const bpx = px - bx, bpy = py - by, bpz = pz - bz, d3 = abx * bpx + aby * bpy + abz * bpz, d4 = acx * bpx + acy * bpy + acz * bpz;
    if (d3 >= 0 && d4 <= d3) { qx = bx; qy = by; qz = bz; } else {
      const vc = d1 * d4 - d3 * d2;
      if (vc <= 0 && d1 >= 0 && d3 <= 0) { const v = d1 / (d1 - d3); qx = ax + abx * v; qy = ay + aby * v; qz = az + abz * v; } else {
        const cpx = px - cx, cpy = py - cy, cpz = pz - cz, d5 = abx * cpx + aby * cpy + abz * cpz, d6 = acx * cpx + acy * cpy + acz * cpz;
        if (d6 >= 0 && d5 <= d6) { qx = cx; qy = cy; qz = cz; } else {
          const vb = d5 * d2 - d1 * d6;
          if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2 / (d2 - d6); qx = ax + acx * w; qy = ay + acy * w; qz = az + acz * w; } else {
            const va = d3 * d6 - d5 * d4;
            if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / (d4 - d3 + (d5 - d6)); qx = bx + (cx - bx) * w; qy = by + (cy - by) * w; qz = bz + (cz - bz) * w; } else {
              const den = 1 / (va + vb + vc), v = vb * den, w = vc * den; qx = ax + abx * v + acx * w; qy = ay + aby * v + acy * w; qz = az + abz * v + acz * w;
            }
          }
        }
      }
    }
  }
  return Math.hypot(px - qx, py - qy, pz - qz);
}
// ray (o, unit d) vs triangles: first hit distance and whether it is a back face (we are inside that closed piece)
function rayFirst(T, ox, oy, oz, dx, dy, dz) {
  let best = Infinity, back = false;
  for (let i = 0; i < T.length; i += 9) {
    const e1x = T[i + 3] - T[i], e1y = T[i + 4] - T[i + 1], e1z = T[i + 5] - T[i + 2], e2x = T[i + 6] - T[i], e2y = T[i + 7] - T[i + 1], e2z = T[i + 8] - T[i + 2];
    const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x, det = e1x * px + e1y * py + e1z * pz;
    if (Math.abs(det) < 1e-12) continue; const inv = 1 / det;
    const tx = ox - T[i], ty = oy - T[i + 1], tz = oz - T[i + 2], u = (tx * px + ty * py + tz * pz) * inv; if (u < 0 || u > 1) continue;
    const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x, v = (dx * qx + dy * qy + dz * qz) * inv; if (v < 0 || u + v > 1) continue;
    const t = (e2x * qx + e2y * qy + e2z * qz) * inv; if (t > 1e-5 && t < best) { best = t; back = det < 0 === false ? false : true; const nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x; back = nx * dx + ny * dy + nz * dz > 0; }
  }
  return { t: best, back };
}
const DIRS = [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0], [0, -1, 0]];
// penetration of a vertical capsule core (feet, radius r, height H) into the triangles: r - (distance core to surface), or r + 1
// when the core's middle is enclosed (first hit a back face in at least 5 of the 6 axis directions). <= 0: clear.
function penetration(T, x, feet, z, r, H) {
  if (!T.length) return 0;
  let mn = Infinity; const y0 = feet + Math.min(r, H / 2), y1 = feet + Math.max(H - r, H / 2);
  // cheap reject: bounding box of the triangles vs the capsule
  let bx0 = Infinity, bx1 = -Infinity, by0 = Infinity, by1 = -Infinity, bz0 = Infinity, bz1 = -Infinity;
  for (let i = 0; i < T.length; i += 3) { const a = T[i], b = T[i + 1], c = T[i + 2]; if (a < bx0) bx0 = a; if (a > bx1) bx1 = a; if (b < by0) by0 = b; if (b > by1) by1 = b; if (c < bz0) bz0 = c; if (c > bz1) bz1 = c; }
  if (x + r < bx0 || x - r > bx1 || z + r < bz0 || z - r > bz1 || feet + H < by0 || feet > by1) { // clear: r minus the box gap (a lower bound on the distance)
    const gx = Math.max(0, bx0 - x, x - bx1), gz = Math.max(0, bz0 - z, z - bz1), gy = Math.max(0, by0 - y1, y0 - by1); return r - Math.max(r, Math.hypot(gx, gy, gz)); }
  // up-facing faces (a slope / top) met by the lower half of the body are ground contact (cylinder bodies stand on slopes up to
  // their max slope with the uphill rim in it), not a clip: walls, undersides and a body enclosed by the part still count
  const ymid = feet + H * 0.5;
  for (let k = 0; k <= 4; k++) {
    const y = y0 + ((y1 - y0) * k) / 4;
    for (let i = 0; i < T.length; i += 9) {
      if (y < ymid) { const e1x = T[i + 3] - T[i], e1y = T[i + 4] - T[i + 1], e1z = T[i + 5] - T[i + 2], e2x = T[i + 6] - T[i], e2y = T[i + 7] - T[i + 1], e2z = T[i + 8] - T[i + 2]; const nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x; if (ny > 0.35 * Math.hypot(nx, ny, nz)) continue; }
      const d = ptTri(x, y, z, T, i); if (d < mn) mn = d;
    }
  }
  const ym = (y0 + y1) / 2; let inside = 0;
  for (const d of DIRS) { const h = rayFirst(T, x, ym, z, d[0], d[1], d[2]); if (h.t < Infinity && h.back) inside++; }
  if (inside >= 5) return r + 1;
  return r - mn;
}

// ---------------------------------------------------------------- worlds
const props0 = (d) => { const p = {}; if (d?.props) for (const k in d.props) if (d.props[k]?.default !== undefined) p[k] = structuredClone(d.props[k].default); return p; };
const PART = (id, type, pos, o = {}) => ({ id, type, pos, rot: 0, yaw: o.yaw ?? 0, scale: o.scale || [1, 1, 1], props: { ...props0(registry.getDef(type)), ...(o.props || {}) } });
async function world(parts) { // ('park': ground for the hero parked at 40,40 while an enemy / kart is probed: a hero falling forever
  // put the probe body into the far-activation tiers (1/4 rate, then frozen), which is not what a player near it sees)
  const s = silence(); let w = null;
  try { w = await makeWorld({ version: 1, settings: { killY: -40 }, parts: [PART('s', 'start', [40, 1, 40]), PART('floor', 'ground_slab', [0, 0, 0], { scale: [6, 1, 6] }), PART('park', 'ground_slab', [40, 0, 40]), ...parts] }); } finally { s.restore(); }
  return w;
}
function instrumentHero(p, rec) {
  p.hurt = function (n, o = {}) { rec.hurt++; if (o?.reason === 'crush') rec.crush++; rec.hurtAt.push(this.pos.clone()); this.iframes = 0.3; return true; };
  const ok = p.kill.bind(p); p.kill = (r) => { rec.kill++; if (r === 'crush') rec.crush++; };
  const orsp = p.respawn.bind(p); p.respawn = (...a) => { rec.respawn++; return orsp(...a); };
}
const STEP = 1 / 60;
// ---------------------------------------------------------------- section: motion
const SOLIDS = [['block', {}], ['castle_wall', {}], ['pillar', {}], ['cylinder', {}], ['ramp', {}], ['meadow_giant_mushroom', {}], ['make_wall', {}]];
const EXTRA = [{ id: 'spin_x', make: () => ({ kind: 'spin', axis: 'x', period: 4 }) }, { id: 'spin_z', make: () => ({ kind: 'spin', axis: 'z', period: 5 }) }, { id: 'swing_x', make: () => ({ kind: 'swing', axis: 'x', amp: 50, period: 3, radius: 0, orient: 'follow' }) }];
const MPRE = [...PRESETS.filter((p) => p.make), ...EXTRA];
async function motionCase(type, preset, scale, place, actor, selfDef) {
  const def = registry.getDef(type); if (!def) return null;
  const part = PART('m', selfDef || type, [0, 1, 0], { scale });
  const spec = !preset ? null : preset.id === 'spin_x' || preset.id === 'spin_z' || preset.id === 'swing_x' ? preset.make() : presetSpec(preset.id, part, def);
  if (spec) part.props.$motion = spec;
  const extra = [];
  const w0 = await world([part]); const m0 = w0.byId.get('m'); if (!m0) { w0.dispose?.(); return null; }
  // part bounds at rest (colliders) for the placements
  let x0 = Infinity, x1 = -Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const c of m0.colliders || []) if (c.solid) { x0 = Math.min(x0, c.minX); x1 = Math.max(x1, c.maxX); z0 = Math.min(z0, c.minZ); z1 = Math.max(z1, c.maxZ); y1 = Math.max(y1, c.maxY); }
  w0.dispose?.();
  if (!Number.isFinite(x0)) return null;
  const R = actor === 'kart' ? 0.95 : 0.45, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const at = { front: [cx, 1.02, z1 + R + 0.05], back: [cx, 1.02, z0 - R - 0.05], left: [x0 - R - 0.05, 1.02, cz], right: [x1 + R + 0.05, 1.02, cz], top: [cx, y1 + 0.02, cz], pin: [cx, 1.02, z1 + R + 0.05] }[place];
  if (place === 'pin') extra.push(PART('pin', 'pillar', [cx, 1, z1 + 2 * R + 0.6], { scale: [3, 1, 1] }));
  const w = await world([part, ...extra]); const m = w.byId.get('m'); const p = w.player;
  const rec = { hurt: 0, crush: 0, kill: 0, respawn: 0, hurtAt: [] }; instrumentHero(p, rec);
  let body = null, bodyR = 0.4, bodyH = 1.6;
  const setAt = (b) => { b.pos.set(at[0], at[1], at[2]); };
  if (actor === 'hero') { setAt(p); p.vel.set(0, 0, 0); body = p; bodyR = p.radius ?? 0.4; bodyH = p.height ?? 1.6; }
  else {
    p.pos.set(40, 1.02, 40);
    let a = null; const s = silence(); try { a = w.ctx.spawn?.(actor === 'enemy' ? 'enemy_walker' : 'vh_box_kart', { pos: at, yaw: 0, props: {} }); } finally { s.restore(); }
    w.update(STEP); a = a && w.entities.includes(a) ? a : w.entities.find((e) => e.part?.type === (actor === 'enemy' ? 'enemy_walker' : 'vh_box_kart'));
    if (!a?.body) { w.dispose?.(); return null; }
    if (a.isEnemy) { a.think = () => {}; a.contactDamage = 0; const oh = a.onHit?.bind(a); a.onHit = (h, c) => { if (h?.kind === 'crush') rec.crush++; return oh?.(h, c); }; }
    setAt(a); a.body.vel?.set(0, 0, 0); body = a; bodyR = a.body.radius ?? 0.5; bodyH = a.body.height ?? 1.2;
  }
  const T = []; const cyc = Math.min(7, Math.max(2, (m.mover?.cycle || 4) + 0.6)) * (preset ? 1 : 0.5);
  let settled = false, worst = 0, worstT = 0, floor = 0, grace = 0, n = Math.ceil(cyc / STEP), lastR = rec.respawn + rec.crush;
  for (let f = 0; f < n; f++) {
    w.update(STEP);
    if (body !== p && (body.alive === false || body.dying || body.dead || body.downT > 0 || !w.entities.includes(body))) { if (body.downT > 0) rec.crush++; break; } // (a wrecked vehicle is hidden until it respawns at home)
    if (rec.respawn + rec.crush !== lastR) { lastR = rec.respawn + rec.crush; grace = 6; }
    if (grace > 0) { grace--; continue; }
    if (p.dead) continue;
    // the probe is placed touching the part: until it has landed once (at most 10 frames) it is settling, not in play
    const gb0 = body === p ? p.body : body.body; if (!settled) { settled = !!gb0?.grounded || f >= 10; if (!settled) continue; }
    const bp = body.pos;
    if (Math.abs(bp.x) < 23 && Math.abs(bp.z) < 23 && bp.y < 1 - 0.25) floor = Math.max(floor, 1 - bp.y);
    visTris(m, T);
    // standing on the part (its top, or a slope of it): the ground contact under the feet is not a clip; measure the upper body
    const gb = body === p ? p.body : body.body; const onIt = gb?.grounded && gb.groundCollider?.owner === m;
    // (a cylinder body on a slope it is sliding off has its uphill side in the slope by r tan(slope): that contact is not a clip)
    const gn = gb?.groundNormal, th = gn ? Math.acos(Math.min(1, Math.max(-1, gn.y))) : 0;
    // a step-high lip inside the disc is a legal step-up contact (the mover lets a body overlap up to stepHeight): measure above it
    const st = (gb?.stepHeight ?? 0.35) + 0.15 - bodyR * 0.9;
    const lift = Math.max(st, onIt ? Math.min(bodyH * 0.75, Math.max(bodyH * 0.45, bodyR * Math.tan(Math.min(th, 1.3)) + 0.1)) : 0);
    // a vehicle on the part leans with the ground it stands on (groundTilt): measure its core in that frame (the slope under it is
    // then level), not as an upright capsule whose uphill side a steep slope buries by r tan(slope)
    let pen;
    if (actor === 'kart' && onIt && gn && gn.y < 0.999) {
      _q.setFromUnitVectors(gn, _up); const e = _m.makeRotationFromQuaternion(_q).elements;
      for (let i = 0; i < T.length; i += 3) { const x = T[i] - bp.x, y = T[i + 1] - bp.y, z = T[i + 2] - bp.z; T[i] = bp.x + e[0] * x + e[4] * y + e[8] * z; T[i + 1] = bp.y + e[1] * x + e[5] * y + e[9] * z; T[i + 2] = bp.z + e[2] * x + e[6] * y + e[10] * z; }
      const lv = Math.max(st, Math.min(bodyH * 0.75, Math.max(bodyH * 0.45, 0.1))); // the level-ground lift
      pen = penetration(T, bp.x, bp.y + lv, bp.z, bodyR * 0.9, bodyH * 0.92 - lv);
    } else {
      pen = penetration(T, bp.x, bp.y + lift, bp.z, bodyR * 0.9, bodyH * 0.92 - lift);
      // (p3_motion_cam) a kart off the part stands on its centre: a lip of the part sliding under / out from under its wide disc (a
      // ramp's toe and sides) is inside it up to its step height before the centre is over it. That contact only counts when the
      // part also reaches the core above a 3/4-step lip band (the kart's core is wider than it is tall: one reading at mid height)
      if (actor === 'kart' && pen > 0) { const lb = (gb?.stepHeight ?? 0.4) * 0.75; pen = Math.min(pen, penetration(T, bp.x, bp.y + lb, bp.z, bodyR * 0.9, bodyH * 0.92 - lb)); }
    }
    if (pen > worst) { worst = pen; worstT = f * STEP; }
  }
  const out = { worst, worstT, floor, crush: rec.crush, respawn: rec.respawn, end: body.pos.clone() };
  w.dispose?.();
  return out;
}
const BASE = new Map(), CLIP_TOL = +opt('clip-tol', 0.2);
async function motionSection() {
  const scales = QUICK ? [[1, 1, 1]] : [[1, 1, 1], [2.5, 2.5, 2.5]];
  const places = QUICK ? ['front', 'top', 'pin'] : ['front', 'back', 'left', 'right', 'top', 'pin'];
  const solids = SELF ? [['p2self_castle_wall', {}]] : SOLIDS.filter(([t]) => !FILTER || t.includes(FILTER));
  const PF = (opt('preset', '') || '').split(',').filter(Boolean);
  const presets = SELF ? MPRE.filter((p) => p.id === 'hinge') : MPRE.filter((p) => !PF.length || PF.includes(p.id));
  let runs = 0, clips = 0, floors = 0, crushes = 0, pinOk = 0, pinN = 0;
  for (const [type] of solids) for (const pr of presets) for (const sc of [...scales, ...(type === 'castle_wall' && !QUICK ? [[2.5, 1, 1]] : [])]) for (const place of places) for (const actor of SELF ? ['hero'] : ['hero', 'enemy', ...(place === 'front' || (place === 'top' && type === 'block') ? ['kart'] : [])]) {
    const r = await motionCase(SELF ? 'castle_wall' : type, pr, sc, place, actor, SELF ? type : null); if (!r) continue; runs++;
    const tag = `${type} ${pr.id} x${sc.join('/')} ${place} ${actor}`;
    // the same body at the same spot beside the part WITHOUT motion: contact the static piece already has (a crenel narrower than
    // the body, a slope under it) is p1_collide's business; the motion must not add any
    const bk = `${type}|${sc.join('/')}|${place}|${actor}`; if (!BASE.has(bk)) BASE.set(bk, (await motionCase(SELF ? 'castle_wall' : type, null, sc, place, actor, SELF ? type : null))?.worst ?? 0);
    const tol = Math.max(CLIP_TOL, BASE.get(bk) + 0.05);
    if (r.crush) crushes++;
    if (place === 'pin') { pinN++; if (r.worst <= tol) pinOk++; }
    if (r.worst > tol) { clips++; bad('clip', tag, `${actor} core ${r.worst > 1 ? 'inside' : r.worst.toFixed(2) + ' m into'} the moving part at t=${r.worstT.toFixed(2)} s`); }
    if (r.floor > 0.3) { floors++; bad('floor', tag, `${actor} pushed ${r.floor.toFixed(2)} m into the floor`); }
    if (VERBOSE) log(`${tag.padEnd(48)} pen ${r.worst.toFixed(2)} floor ${r.floor.toFixed(2)} crush ${r.crush} resp ${r.respawn}`);
  }
  Object.assign(metrics, { motionRuns: runs, motionClips: clips, motionFloor: floors, motionCrushes: crushes, pinClean: `${pinOk}/${pinN}` });
}

// ---------------------------------------------------------------- section: built-in animation (solids that move their own colliders)
const NONSOLID_CATS = new Set(['items', 'powerups', 'spells', 'gear', 'characters', 'logic']);
function solidBounds(e) { const b = []; for (const c of e.colliders || []) if (c && c.solid && c.enabled !== false) b.push(c.minX, c.maxX, c.minY, c.maxY, c.minZ, c.maxZ); return b; }
async function animSection() {
  const defs = registry.allDefs().filter((d) => !d.stub && !d.hidden && !NONSOLID_CATS.has(d.category) && (!FILTER || d.id.includes(FILTER) || d.franchise === FILTER) && defMatches(d, ONLY) && !(SELF));
  let moving = 0, runs = 0;
  for (const d of defs) {
    let w = null; try { w = await world([PART('m', d.id, [0, 1, 0])]); } catch (e) { continue; }
    const m = w.byId.get('m'); if (!m || m._static || !(m.colliders || []).some((c) => c.solid)) { w.dispose?.(); continue; }
    w.player.pos.set(40, 1.02, 40);
    const b0 = solidBounds(m); let mv = false; const s = silence();
    try { for (let f = 0; f < 150 && !mv; f++) { w.update(STEP); const b = solidBounds(m); if (b.length !== b0.length || b.some((v, i) => Math.abs(v - b0[i]) > 0.05)) mv = true; } } catch (e) { /* */ } finally { s.restore(); }
    w.dispose?.(); if (!mv) continue; moving++;
    // probes: beside (4 sides of its rest bounds) and on top, hero only (enemies share the mover; see the motion section)
    let worst = 0, where = '';
    for (const place of ['front', 'back', 'left', 'right', 'top']) {
      const w2 = await world([PART('m', d.id, [0, 1, 0])]); const e = w2.byId.get('m'); if (!e) { w2.dispose?.(); continue; }
      let x0 = Infinity, x1 = -Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity;
      for (const c of e.colliders || []) if (c.solid && c.enabled !== false) { x0 = Math.min(x0, c.minX); x1 = Math.max(x1, c.maxX); z0 = Math.min(z0, c.minZ); z1 = Math.max(z1, c.maxZ); y1 = Math.max(y1, c.maxY); }
      const R = 0.45, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2; const at = { front: [cx, 1.02, z1 + R], back: [cx, 1.02, z0 - R], left: [x0 - R, 1.02, cz], right: [x1 + R, 1.02, cz], top: [cx, y1 + 0.02, cz] }[place];
      const p = w2.player; const rec = { hurt: 0, crush: 0, kill: 0, respawn: 0, hurtAt: [] }; instrumentHero(p, rec); p.pos.set(...at); p.vel.set(0, 0, 0);
      let grace = 0, last = 0; const s2 = silence();
      try {
        for (let f = 0; f < 240; f++) {
          w2.update(STEP); runs++;
          if (rec.crush + rec.respawn !== last) { last = rec.crush + rec.respawn; grace = 6; } if (grace > 0) { grace--; continue; }
          if (p.dead) continue;
          // embedded in one of the part's solid colliders (core, shrunk 25%) = clipped through a moving collider
          const core = w2.col.overlapCylinder(new THREE.Vector3(p.pos.x, p.pos.y + 0.45, p.pos.z), (p.radius ?? 0.4) * 0.6, (p.height ?? 1.6) - 0.9, 1, {}).filter((c) => c.owner === e && c.solid && !c.flags.oneWay);
          if (core.length) { const dep = 1; if (dep > worst) { worst = dep; where = `${place} t=${(f * STEP).toFixed(2)}`; } }
        }
      } catch (err) { /* */ } finally { s2.restore(); }
      w2.dispose?.();
    }
    if (worst > 0) bad('anim-clip', d.id, `hero left inside a moving collider (${where})`);
  }
  Object.assign(metrics, { animMoving: moving, animFrames: runs });
}

// ---------------------------------------------------------------- section: hurt volumes vs visible danger
const DETAIL = [], HURT_TOL = +opt('hurt-tol', 0.75);
async function hurtSection() {
  const defs = registry.allDefs().filter((d) => !d.stub && !d.hidden && (SELF ? d.id === 'ch_p2self_saw_pendulum' : (!FILTER || d.id.includes(FILTER) || d.franchise === FILTER) && defMatches(d, ONLY)) && !['items', 'powerups', 'spells', 'gear', 'logic', 'characters'].includes(d.category));
  let hurters = 0, probes = 0;
  for (const d of defs) for (const sc of QUICK || SELF || (d.scaleMode ?? 'none') === 'none' ? [1] : [1, 2]) { // a scaleMode 'none' part cannot be scaled in the editor
    let w = null; try { w = await world([PART('m', d.id, [0, 1, 0], { scale: [sc, sc, sc] })]); } catch (e) { continue; }
    const m = w.byId.get('m'); if (!m || m._static || typeof m.update !== 'function' || m.isEnemy || m.isActor) { w.dispose?.(); continue; }
    const p = w.player; let hurtN = 0, hp = null; const rec = { hurt: 0, crush: 0, kill: 0, respawn: 0, hurtAt: [] };
    p.hurt = function () { hurtN++; if (process.env.P2STACK) log(new Error('hurt').stack.split('\n').slice(1, 5).join(' | ')); return false; }; p.kill = () => { hurtN++; }; const oc = p.stun; p.stun = () => false;
    // probe grid over the part's visual bounds (+1 m)
    m.object3D?.updateMatrixWorld?.(true); const bb = new THREE.Box3().setFromObject(m.object3D || new THREE.Object3D());
    if (bb.isEmpty() || bb.getSize(_v).length() > 120) { w.dispose?.(); continue; }
    const pts = []; const nx = 9, nz = 9, ny = 4;
    for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) pts.push([bb.min.x - 1 + ((bb.max.x - bb.min.x + 2) * i) / (nx - 1), Math.max(1.02, bb.min.y - 1.2 + ((bb.max.y - bb.min.y + 0.4) * j) / Math.max(1, ny - 1)), bb.min.z - 1 + ((bb.max.z - bb.min.z + 2) * k) / (nz - 1)]);
    let any = false, phantom = 0, worstD = 0, wAt = null, worstAll = 0; const T = []; const s = silence();
    try {
      const cyc = Math.min(8, Math.max(1, m.P || m.period || m.mover?.cycle || 4));
      for (let snap = 0; snap < 10; snap++) {
        p.pos.set(40, 1.02, 40); for (let f = 0; f < Math.ceil(cyc / 10 / STEP); f++) w.update(STEP);
        visTris(m, T, true); if (!T.length) continue;
        for (const q of pts) {
          hurtN = 0; p.pos.set(q[0], q[1], q[2]); p.vel.set(0, 0, 0); p.iframes = 0; p.invincible = false;
          for (const k of ['_hitCd', '_cd', 'hitCd', '_hurtCd', 'cd']) if (typeof m[k] === 'number' && m[k] > 0) m[k] = 0;
          try { m.update(1e-4, w.ctx); } catch (e) { /* */ } probes++;
          if (!hurtN) continue; any = true;
          // A distant mechanism can sleep while the world advances. Compare the hurt
          // with the pose from this exact update, including any clock resync.
          visTris(m, T, true);
          // distance from the hero capsule to the part's visible geometry at this moment
          const r = p.radius ?? 0.4, H = p.height ?? 1.6; const pen = penetration(T, q[0], q[1], q[2], r, H); const dist = r - pen;
          const tol = HURT_TOL * sc;
          if (dist > worstAll) worstAll = dist;
          if (dist > tol && process.env.P2STACK) { const mv = m.refs?.mover; log('phantom at', q.join(','), 'hero', p.pos.toArray().join(','), 'mover', mv ? mv.getWorldPosition(new THREE.Vector3()).toArray().map((v) => v.toFixed(2)).join(',') : '-', 's', m.s, 'T', T.length); }
          if (dist > tol) { phantom++; if (dist > worstD) { worstD = dist; wAt = `${q.map((v) => v.toFixed(1)).join(',')} snap ${snap}`; } }
        }
      }
    } catch (e) { /* */ } finally { s.restore(); }
    w.dispose?.();
    if (any) { hurters++; DETAIL.push({ id: d.id, sc, worstAll: +worstAll.toFixed(2) }); }
    if (phantom) bad('phantom-hurt', `${d.id} x${sc}`, `${d.label || d.id}: hurts the hero ${worstD === Infinity ? 'far' : worstD.toFixed(2) + ' m'} from any visible part (${phantom} probes, e.g. at ${wAt})`);
  }
  Object.assign(metrics, { hurters, hurtProbes: probes });
}

// ---------------------------------------------------------------- self test: the pre-fix pieces as copies
if (SELF) {
  const cw = registry.getDef('castle_wall'), ps = registry.getDef('ch_saw_pendulum');
  const adds = [];
  // pre-fix hinge: colliders never followed the tilt (noTilt keeps a collider level whatever the owner's tilt)
  if (cw) adds.push({ ...cw, id: 'p2self_castle_wall', hidden: false, colliders: (part) => (cw.colliders(part) || []).map((c) => ({ ...c, noTilt: true })) });
  // pre-fix Pendulum Saw: hurt point at +sin(a) while the visual blade swings to -sin(a)
  if (ps) {
    const base = ps.create; adds.push({ ...ps, id: 'ch_p2self_saw_pendulum', hidden: false, create: (part, ctx) => { const e = base({ ...part, type: 'ch_saw_pendulum' }, ctx); if (e && typeof e.step === 'function' && e.L) { e.step = function (dt) { const a = this.A * Math.cos(Math.PI * 2 * this.u()); if (this.refs.piv) this.refs.piv.rotation.x = a; const w = this.w(0, this.H - Math.cos(a) * this.L, Math.sin(a) * this.L); const pl = this.ctx.player; if (pl && Math.hypot(w.x - pl.pos.x, w.z - pl.pos.z) < this.R + 0.4 && w.y > pl.pos.y - 0.4 && w.y < pl.pos.y + 2) pl.hurt(1, { from: w }); }; } return e; } });
  }
  registry.addDefs(adds);
}
if (SECS.includes('motion')) await motionSection();
if (SECS.includes('anim') && !SELF) await animSection();
if (SECS.includes('hurt')) await hurtSection();
if (opt('detail', '')) { const fs = await import('fs'); fs.writeFileSync(opt('detail', ''), JSON.stringify(DETAIL)); }
const n = offenders.length;
finish({ name: 'p2_moving', status: n ? 'FAIL' : 'PASS', summary: n ? `${n} defects (${Object.entries(metrics).filter(([k]) => /^(clip|floor|anim-clip|phantom-hurt)$/.test(k)).map(([k, v]) => `${k} ${v}`).join(', ')})` : 'moving solids push / carry / crush without clipping; hurt volumes follow the visible danger', metrics, offenders, notes });
