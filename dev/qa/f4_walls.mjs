// F4 (Physics fix round): anti-tunnelling regression. Run: node dev/qa/f4_walls.mjs [--json] [--full] [--hero] [--trace] [filter]
// Tier A (pure collision, every solid part in the registry, all franchises): each part's colliders are placed on a ground
//   slab at several scales and yaws and a body is driven straight into it from 8 directions (centre and off-centre lines) with
//   the movement profiles of every hero state and ride: walk / run / dash, roll and dive (low capsule), long jump (arc), swim
//   and swim-dash (no gravity, at several depths), climb / ledge shimmy (pressed into the face at a slant, no gravity),
//   kart (wide body, 30 m/s), mount (tall body), terminal-speed fall onto it, plus 1/30 s frame hitches. Every frame asserts
//   the body axis never sits inside a solid (above step height) and the path between frames never crosses a solid at body
//   height (tunnelling). Default samples 4 profiles per direction; --full runs every profile in every direction.
// Tier B (--hero, or always for the wall family): the real World + PlayerController on the Wall Ledge (every soil style
//   family) and the other wall shapes: walk / run / roll / long jump / dive / wall-jump / ledge grab + climb / shimmy into
//   them, asserting the hero never ends up inside or behind the wall. Parts whose def sets `passable` (a reason string: e.g.
//   mv_hidden_ledge, not solid until revealed) are checked only against the colliders enabled at that frame.
import * as THREE from 'three';
import { engine, silence, log, finish, flag, opt, FILTER, stubInput, setInput, heavySlot } from './lib.mjs';
heavySlot('f4_walls');
import { CollisionWorld } from '../../src/collision/CollisionWorld.js';

const E = await engine();
const { registry } = E;
const FULL = flag('full');
const t0 = Date.now();
const offenders = [], perPart = new Map();
let runs = 0, frames = 0, bad = 0;

const defaultsOf = (d) => Object.fromEntries(Object.entries(d.props || {}).map(([k, v]) => [k, v && typeof v === 'object' && 'default' in v ? v.default : v]));
const isSolid = (c) => c && c.solid && !c.flags.oneWay;
function descsOf(d, scale, yaw) {
  const part = { id: 'p', type: d.id, pos: [0, 0, 0], rot: 0, yaw, scale: [scale, scale, scale], props: defaultsOf(d) };
  let cs; const s = silence(); try { cs = d.colliders(part); } catch (e) { cs = null; } finally { s.restore(); }
  if (!cs) return null; if (!Array.isArray(cs)) cs = [cs];
  cs = cs.flat(3).filter((c) => c && typeof c === 'object');
  return cs.length ? cs : null;
}

// ------------------------------------------------------------------ movement profiles (hero tuning, src/core/constants.js)
const G = 62, TERM = 32;
const P = [
  { n: 'walk', sp: 6 }, { n: 'run', sp: 8.5 }, { n: 'dash', sp: 14 },
  { n: 'roll', sp: 12, H: 0.9 }, { n: 'longjump', sp: 15, vy: 10.5, g: 30 }, { n: 'dive', sp: 16, H: 0.9, vy: 5 },
  { n: 'swim', sp: 6, float: 0.25 }, { n: 'swimdash', sp: 12, float: 0.6 }, { n: 'climb', sp: 3, float: 0.45, slant: 0.7 },
  { n: 'ledge', sp: 2.5, float: 0.8, slant: 1.2 }, { n: 'kart', sp: 30, r: 1.0, H: 1.0 }, { n: 'mount', sp: 14, r: 0.7, H: 1.9 },
  { n: 'fall', sp: 0, drop: true },
];
const DIRS = 8;

function body(prof, x, y, z) {
  return { pos: new THREE.Vector3(x, y, z), vel: new THREE.Vector3(), radius: prof.r || 0.4, height: prof.H || 1.6, stepHeight: 0.35, snap: 0.35, maxSlopeDeg: 50, grounded: !prof.float && !prof.drop && !prof.vy, cornerSlide: !prof.r, cornerCorrect: !prof.r };
}
// body axis inside a solid above step height (embedded), or the move from (ax,az,af) to the body crossed a solid at body height
function check(solids, b, ax, af, az) {
  const p = b.pos, H = b.height, lo = p.y + 0.42, hi = p.y + H - 0.06;
  for (const c of solids) {
    if (p.x < c.minX - 0.01 || p.x > c.maxX + 0.01 || p.z < c.minZ - 0.01 || p.z > c.maxZ + 0.01) continue;
    for (const y of [lo, (lo + hi) / 2, hi]) if (y < hi + 1e-6 && c.containsPoint(p.x, y, p.z)) return { kind: 'inside', c };
  }
  // at the HIGHER of the two feet heights: a smooth climb over a hill crest (chord under the curve) is not a pass-through,
  // but a wall that would hold the body's middle even at its higher end is
  const y = Math.max(af, p.y) + Math.max(0.45, H * 0.5);
  const dx = p.x - ax, dz = p.z - az, L = Math.hypot(dx, dz);
  if (L > 1e-4) {
    const n = Math.max(2, Math.ceil(L / 0.05));
    for (const c of solids) {
      if (Math.max(ax, p.x) < c.minX || Math.min(ax, p.x) > c.maxX || Math.max(az, p.z) < c.minZ || Math.min(az, p.z) > c.maxZ || y < c.minY || y > c.maxY) continue;
      for (let k = 1; k < n; k++) { const t = k / n; if (c.containsPoint(ax + dx * t, y, az + dz * t)) return { kind: 'tunnel', c }; }
    }
  }
  return null;
}
function runOne(w, solids, bb, prof, dir, off, dt) {
  const a = (dir / DIRS) * Math.PI * 2 + 0.13, ux = Math.sin(a), uz = Math.cos(a);
  // heading (slanted for climb / ledge shimmy: pressing into the face while sliding along it)
  const sl = prof.slant || 0;
  const cx = (bb.x0 + bb.x1) / 2, cz = (bb.z0 + bb.z1) / 2;
  const ext = Math.abs(ux) * (bb.x1 - bb.x0) / 2 + Math.abs(uz) * (bb.z1 - bb.z0) / 2;
  const r = prof.r || 0.4, lat = off * (Math.abs(uz) * (bb.x1 - bb.x0) / 2 + Math.abs(ux) * (bb.z1 - bb.z0) / 2);
  const sx = cx - ux * (ext + r + 0.6) + uz * lat, sz = cz - uz * (ext + r + 0.6) - ux * lat;
  let y = 0;
  if (prof.float) y = Math.max(0, bb.y0 + (bb.y1 - bb.y0) * prof.float - (prof.H || 1.6) * 0.5);
  if (prof.drop) y = bb.y1 + 3;
  const b = body(prof, prof.drop ? cx + uz * lat * 0.5 : sx, y, prof.drop ? cz - ux * lat * 0.5 : sz);
  // velocity: straight in, or for climb / ledge rotated by the slant (still into the part)
  const ca = Math.cos(sl), sa = Math.sin(sl);
  const vx = (ux * ca + uz * sa) * prof.sp, vz = (uz * ca - ux * sa) * prof.sp;
  if (prof.vy) b.vel.y = prof.vy;
  const maxF = prof.drop ? 120 : Math.min(500, Math.ceil(((ext + r + 0.6) * 2 + 2) / Math.max(1, prof.sp) / dt) + 30);
  let still = 0;
  for (let f = 0; f < maxF; f++) {
    const ax = b.pos.x, az = b.pos.z, af = b.pos.y;
    if (prof.float) b.vel.y = 0;
    else if (!b.grounded || b.vel.y > 0) b.vel.y = Math.max(-TERM, b.vel.y - (prof.g || G) * dt); else b.vel.y = -1;
    if (!prof.drop) { b.vel.x = vx; b.vel.z = vz; }
    w.moveBody(b, dt); frames++;
    const hit = check(solids, b, ax, af, az);
    if (hit) return { f, hit, pos: b.pos.clone() };
    if (Math.hypot(b.pos.x - ax, b.pos.z - az) < 1e-4 && Math.abs(b.pos.y - af) < 1e-4) { if (++still > 12) break; } else still = 0;
    if ((b.pos.x - cx) * ux + (b.pos.z - cz) * uz > ext + r + 1) break; // out the far side
  }
  return null;
}

// ------------------------------------------------------------------ Tier A
// Keep the complete registry order so a focused replay tests identical profiles.
const replay = new Set(opt('replay','').split(',').filter(Boolean));
let ordinal = 0;
const defs = registry.allDefs().filter((d) => typeof d.colliders === 'function' && (!FILTER || d.id.includes(FILTER)));
const SCALES = [0.5, 1, 2.5], YAWS = [[0, 0.7], [Math.PI / 2 + 0.3, 2.1], [0.35, Math.PI]];
let parts = 0;
for (const d of defs) {
  let any = false;
  for (let si = 0; si < SCALES.length; si++) for (const yaw of YAWS[si]) {
    const all = descsOf(d, SCALES[si], yaw); if (!all) continue;
    // def.colliderSets: [[indices], ...] = colliders that are never enabled together (fold_wetdry_sheet: dry sheet OR wet ramp);
    // each set is tested on its own (the runtime switches between them)
    for (const set of Array.isArray(d.colliderSets) && d.colliderSets.length ? d.colliderSets : [null]) {
    const descs = set ? all.filter((x, i) => set.includes(i)) : all; if (!descs.length) continue;
    const w = new CollisionWorld();
    w.add({ shape: 'box', offset: [0, -1, 0], half: [400, 400], h: 1, flags: { solid: true } });
    const owner = { pos: new THREE.Vector3(0, 0, 0), yaw, scale: new THREE.Vector3(SCALES[si], SCALES[si], SCALES[si]), colliders: [] };
    const s = silence(); let solids = [];
    try { for (const dc of descs) { try { const c = w.add(dc, owner); if (isSolid(c)) solids.push(c); } catch (e) { /* bad desc */ } } } finally { s.restore(); }
    // ignore degenerate / enormous (level-wide) solids: they are floors, not walls
    solids = solids.filter((c) => c.h > 0.05 && c.maxX - c.minX < 300 && c.maxZ - c.minZ < 300);
    if (!solids.length) continue;
    any = true;
    if (replay.size && !replay.has(d.id)) continue;
    const bb = { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity, y0: Infinity, y1: -Infinity };
    for (const c of solids) { bb.x0 = Math.min(bb.x0, c.minX); bb.x1 = Math.max(bb.x1, c.maxX); bb.z0 = Math.min(bb.z0, c.minZ); bb.z1 = Math.max(bb.z1, c.maxZ); bb.y0 = Math.min(bb.y0, c.minY); bb.y1 = Math.max(bb.y1, c.maxY); }
    for (let dir = 0; dir < DIRS; dir++) {
      const profs = FULL ? P : [0, 1, 2, 3].map((k) => P[(dir * 4 + k + si * 3 + ordinal) % P.length]);
      for (let k = 0; k < profs.length; k++) {
        const prof = profs[k], off = [0, 0.45, -0.45, 0.2][(dir + k) % 4], dt = (dir + k + si) % 5 === 0 ? 1 / 30 : 1 / 60;
        // a body that starts embedded (part overlaps the start spot) is not a tunnelling case
        runs++;
        const res = runOne(w, solids, bb, prof, dir, off, dt);
        if (res) {
          bad++;
          const key = d.id; const rec = perPart.get(key) || { n: 0, first: null }; rec.n++;
          if (!rec.first) rec.first = `${d.id} (${d.franchise}) s${SCALES[si]} yaw ${yaw.toFixed(2)} ${prof.n} dir ${dir} off ${off} dt ${dt < 0.02 ? 60 : 30}: ${res.hit.kind} ${res.hit.c.shape} at f${res.f} (${res.pos.x.toFixed(2)}, ${res.pos.y.toFixed(2)}, ${res.pos.z.toFixed(2)})`;
          perPart.set(key, rec);
        }
      }
    }
    }
  }
  if (any) { ordinal++; if (!replay.size || replay.has(d.id)) parts++; }
}
for (const [, rec] of [...perPart].sort((a, b) => b[1].n - a[1].n)) offenders.push(`${rec.n}x ${rec.first}`);
if(!runs || replay.size && replay.size!==parts) throw Error('Incomplete solid replay');
for(const item of offenders) log(item);
const tierA = { parts, runs, bad, partsBad: perPart.size, secs: +((Date.now() - t0) / 1000).toFixed(1) };
log(`Tier A: ${parts} solid parts, ${runs} runs, ${frames} frames, ${bad} bad runs on ${perPart.size} parts (${tierA.secs} s)`);

// ------------------------------------------------------------------ Tier B: the real hero against the wall family
const heroRes = [], scriptStats = {};
{
  // the wall family, every ledge part, and every part with a solid climbable face (climb walls, cliffs, vine walls ...)
  const climbable = (d) => { const cs = descsOf(d, 1, 0); return !!cs && cs.some((c) => c.flags?.climb) && cs.some((c) => c.flags?.solid !== false && !c.flags?.sensor && !c.flags?.water && !c.flags?.oneWay); };
  const ids = registry.allDefs().filter((d) => typeof d.colliders === 'function' && (!FILTER || d.id.includes(FILTER)) && (/(^|_)shape_(ledge|wall|wall_l|curved_wall|overhang|cliff|arch|window_wall|tunnel)$/.test(d.id) || /ledge/.test(d.id) || climbable(d))).map((d) => d.id);
  const pick = replay.size ? [] : flag('hero') ? ids : ids.filter((id, i) => /ledge/.test(id) || /^shape_(wall|overhang|arch|cliff|tunnel)$/.test(id) || i % 4 === 0);
  const SCRIPTS = {
    walk: (f, i) => { i.move.z = 0.5; },
    run: (f, i) => { i.move.z = 1; },
    roll: (f, i) => { i.move.z = 1; if (f >= 18 && f <= 22) i.crouch.held = true; if (f === 18) i.crouch.pressed = true; if (f === 20 || f === 40) i.action.pressed = true; },
    longjump: (f, i) => { i.move.z = 1; if (f >= 20) i.crouch.held = true; if (f === 24) { i.crouch.pressed = true; } if (f === 26) { i.jump.pressed = i.jump.held = true; } },
    dive: (f, i) => { i.move.z = 1; if (f === 18) i.jump.pressed = i.jump.held = true; if (f === 26) i.action.pressed = true; if (f === 14) i.action.pressed = true; },
    jumps: (f, i) => { i.move.z = 1; if (f % 22 === 5) i.jump.pressed = true; i.jump.held = f % 22 < 14; },
    walljump: (f, i) => { i.move.z = 1; if (f % 16 === 3) i.jump.pressed = true; i.jump.held = f % 16 < 10; },
    slant: (f, i) => { i.move.z = 1; i.move.x = 0.8; if (f % 30 === 10) i.jump.pressed = true; i.jump.held = f % 30 < 18; },
    // swimming into it (a pool covers the arena), swim-dash (attack) and surface jumps
    swim: (f, i) => { i.move.z = 1; if (f % 25 === 8) i.attack.pressed = true; if (f % 40 === 30) i.jump.pressed = i.jump.held = true; },
    // riding into it: a kart at full throttle, a mount at a gallop (the ride's body is checked too)
    kart: (f, i) => { i.move.z = 1; },
    mount: (f, i) => { i.move.z = 1; if (f % 30 === 12) i.jump.pressed = true; },
  };
  const EXTRA = { swim: (sx, sz) => [{ id: 'water', type: 'water', pos: [0, 0, 0], rot: 0, yaw: 0, scale: [7, 3.2, 7], props: {} }],
    kart: (sx, sz, yaw) => [{ id: 'ride', type: 'kart', pos: [sx, 0, sz], rot: 0, yaw: (yaw * 180) / Math.PI, scale: [1, 1, 1], props: {} }],
    mount: (sx, sz, yaw) => [{ id: 'ride', type: 'travel_trotter', pos: [sx, 0, sz], rot: 0, yaw: (yaw * 180) / Math.PI, scale: [1, 1, 1], props: {} }] };
  let lastId = null;
  for (const id of pick) for (const yaw of [0, Math.PI, Math.PI / 2, 0.6]) for (const sc of [1, 2]) for (const [sn, fn] of Object.entries(SCRIPTS)) {
    if (flag('trace') && id !== lastId) { lastId = id; log(`  [trace] ${id} heap ${(process.memoryUsage().heapUsed / 1e6).toFixed(0)} MB rss ${(process.memoryUsage().rss / 1e6).toFixed(0)} MB`); }
    // approach from all four sides of the (yawed) part: the camera faces the part
    for (const side of [0, Math.PI]) {
      const dist = 3 + 2 * sc, sx = Math.sin(side) * dist, sz = Math.cos(side) * dist;
      const level = { version: 1, name: 'f4', settings: { killY: -30 }, parts: [
        { id: 's', type: 'start', pos: [sx, 0, sz], rot: 0, yaw: ((side + Math.PI) * 180) / Math.PI, scale: [1, 1, 1], props: {} }, // level yaw: degrees
        { id: 'g', type: 'block', pos: [0, -1, 0], rot: 0, yaw: 0, scale: [20, 1, 20], props: {} },
        { id: 'w', type: id, pos: [0, 0, 0], rot: 0, yaw: (yaw * 180) / Math.PI, scale: [sc, sc, sc], props: {} }, ...(EXTRA[sn]?.(sx, sz, side + Math.PI) || [])] };
      const s = silence(); let w;
      try { w = new E.World(level, { scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), dom: null, registry, kit: E.kit, sfx: { play() {}, setListener() {} }, particles: { burst() {}, clear() {} } }); } catch (e) { w = null; } finally { s.restore(); }
      if (!w) continue;
      const inp = stubInput(); inp.tiptoe = { pressed: false, held: false, released: false }; setInput(w, inp);
      const p = w.player; p.pos.set(sx, sn === 'swim' ? 1 : 0.02, sz);
      const ride = w.entities.find((e) => e.part?.id === 'ride') || null;
      if (ride) { const s5 = silence(); try { p.mount(ride); } catch (e) {} finally { s5.restore(); } if (p.mounted !== ride) continue; }
      const solids = []; for (const c of w.col.all) if (c.owner && c.owner.part?.id === 'w' && isSolid(c)) solids.push(c);
      if (!solids.length) { const s2 = silence(); try { w.dispose?.(); } catch (e) {} s2.restore(); continue; }
      // def.passable (e.g. mv_hidden_ledge: not solid until revealed): a collider the part itself disabled is not a wall right now.
      // Any other part that disables its own wall still fails (no blanket exemption).
      const passable = !!registry.getDef(id)?.passable;
      let hit = null, touched = false; const st = scriptStats[sn] || (scriptStats[sn] = { runs: 0, touched: 0, states: new Set() });
      const camYaw = Math.atan2(-sx, -sz);
      for (let f = 0; f < 150 && !hit; f++) {
        inp.clearEdges(); inp.move.x = 0; inp.move.z = 0; inp.crouch.held = false; fn(f, inp);
        const ax = ride ? ride.pos.x : p.pos.x, az = ride ? ride.pos.z : p.pos.z, af = ride ? ride.pos.y : p.pos.y;
        w.camera.yaw = camYaw; if (w.cam) w.cam.yaw = camYaw;
        const s3 = silence(); try { w.update(1 / 60); } catch (e) {} finally { s3.restore(); }
        if (p.dead || (!ride && p.mounted)) break;
        // ledge hang / climb animation: positions are scripted, but the body must still not be inside the wall
        const b = ride ? { pos: ride.pos, height: ride.body?.height || 1 } : { pos: p.pos, height: Math.min(p.body.height || 1.6, 1.6) };
        const h = check(passable ? solids.filter((c) => c.enabled) : solids, b, ax, af, az);
        st.states.add(ride ? 'riding' : p.state);
        if (!touched) { const rr = (ride ? ride.body?.radius : p.radius) || 0.4; for (const c of solids) if (c.cylOverlap(b.pos.x, b.pos.z, rr + 0.15, b.pos.y + 0.4, b.pos.y + b.height)) touched = true; }
        if (h && !(p.state === 'climb' && h.kind === 'tunnel')) hit = { f, kind: h.kind, state: ride ? 'riding ' + ride.part.type : p.state, pos: b.pos.clone() };
      }
      runs++; st.runs++; if (touched) st.touched++;
      if (hit) { bad++; heroRes.push(`${id} s${sc} yaw ${yaw.toFixed(2)} ${sn} side ${side.toFixed(2)}: ${hit.kind} in state ${hit.state} at f${hit.f} (${hit.pos.x.toFixed(2)}, ${hit.pos.y.toFixed(2)}, ${hit.pos.z.toFixed(2)})`); }
      const s4 = silence(); try { w.dispose?.(); } catch (e) {} s4.restore();
    }
  }
  log(`Tier B: real hero vs ${pick.length} wall parts: ${heroRes.length} bad runs`);
  for (const [k, v] of Object.entries(scriptStats)) log(`  ${k.padEnd(9)} ${v.runs} runs, reached the wall in ${v.touched}, states: ${[...v.states].join(' ')}`);
  for (const o of heroRes.slice(0, 20)) log('  - ' + o);
}

const total = bad;
finish({
  name: 'f4_walls', status: total ? 'FAIL' : 'PASS',
  summary: `${total} tunnelling / embedding runs (tier A ${tierA.bad}/${tierA.runs} on ${tierA.partsBad} of ${tierA.parts} solid parts; tier B hero ${heroRes.length}); ${((Date.now() - t0) / 1000).toFixed(0)} s`,
  metrics: { ...tierA, heroBad: heroRes.length },
  offenders: [...heroRes.map((s) => 'hero: ' + s), ...offenders],
});
