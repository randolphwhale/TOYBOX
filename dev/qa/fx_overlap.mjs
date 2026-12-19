// fx_overlap (engine-wide overlap / coplanar robustness). Run: node dev/qa/fx_overlap.mjs [--json] [--render] [--only=col|render] [filter]
// A maker can place any two parts overlapping, duplicated or touching. That must never glitch:
//   (a) render (--render, browser): pairs / clusters of many part types placed overlapping with coplanar tops (and a few mm
//       apart) at several scales, viewed from several camera distances, each frame rendered twice with a sub-pixel camera
//       jitter. Pixels that change colour by a lot between the two frames inside the overlap region are flicker (z-fight /
//       shadow acne): a stable winner must give near-identical frames. Fails on any shot above the flicker budget.
//   (b) collision (default, headless): the real hero (World + PlayerController) runs, walks diagonally, jumps and stands
//       across seams and overlaps of many part pairs (blocks, shapes, terrain_poly / ribbon / patch, kart road, curve paths,
//       ramps, stairs, water edges, franchise floors; duplicates, half overlaps, butt joints, mm height mismatch, yawed) and a
//       bridge over a road. Fails on snags (wall contact / speed loss on a floor seam), pops (height jumps), sideways pushes,
//       jitter while standing, falling through, or the wrong ground (bridge vs road).
import * as THREE from 'three';
import fs from 'fs';
import path from 'path';
import { engine, silence, log, finish, flag, opt, FILTER, stubInput, setInput, ensureDist, openApp, sleep } from './lib.mjs';

const ONLY = opt('only', flag('render') ? 'render' : 'col');
const result = { name: 'fx_overlap', status: 'PASS', summary: '', metrics: {}, offenders: [], notes: [] };

// ====================================================================================================== (b) collision
async function collision() {
  const E = await engine();
  const { registry } = E;
  const t0 = Date.now();
  const mkWorld = (parts) => {
    const level = { version: 1, name: 'fx_overlap', settings: { killY: -30 }, parts: [{ id: 's', type: 'start', pos: [0, 0, -60], rot: 0, yaw: 0, scale: [1, 1, 1], props: {} }, ...parts] };
    const s = silence(); let w = null;
    try { w = new E.World(level, { scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), dom: null, registry, kit: E.kit, sfx: { play() {}, setListener() {} }, particles: { burst() {}, clear() {} } }); } catch (e) { w = null; } finally { s.restore(); }
    return w;
  };
  const dispose = (w) => { const s = silence(); try { w?.dispose?.(); } catch (e) {} s.restore(); };
  const P = (id, type, pos, scale = [1, 1, 1], yaw = 0, props = {}) => ({ id, type, pos, rot: 0, yaw, scale, props });
  // walkable top of the parts with ids in `ids` at (x, z)
  const topOf = (w, ids, x, z) => { let best = -Infinity; for (const c of w.col.all) { if (!c.solid || !ids.includes(c.owner?.part?.id)) continue; const l = c.toLocal(x, z, [0, 0]); if (c.closestLocal(l[0], l[1], [0, 0]) > 1e-6) continue; best = Math.max(best, c.topLocal(l[0], l[1])); } return best; };

  // flat-topped floors: [type, scale] (scaled so the footprint is >= ~5 m)
  const FLOORS = [
    ['block', [4, 1, 4]], ['grass_block', [3, 1, 3]], ['shape_block', [3, 1, 3]], ['shape_slab', [3, 1, 3]], ['shape_plate', [3, 1, 3]],
    ['shape_disc', [2, 1, 2]], ['shape_hex', [4, 0.5, 4]], ['shape_octagon', [3, 0.5, 3]], ['ground_slab', [1, 1, 1]], ['ice_floor', [2, 1, 2]],
    ['gulch_desert_floor', [1, 1, 1]], ['star_hangar_floor', [1, 1, 1]], ['shape_ground', [1, 1, 1]], ['terrain_poly', [1, 1, 1]], ['terrain_patch', [1, 1, 1]],
    ['kt_straight', [1, 1, 1]], ['fern_mossy_slab', [2, 1, 2]], ['champ_hardwood_floor', [1, 1, 1]],
  ].filter(([t]) => registry.getDef(t));
  const offenders = [], perCase = new Map();
  let runs = 0, bad = 0;
  const fail = (key, msg) => { bad++; const r = perCase.get(key) || { n: 0, first: msg }; r.n++; perCase.set(key, r); };

  // one hero run across a composite floor. dir: heading (rad, 0 = +x); mode: run | walk | jump | stand
  function heroRun(parts, key, start, dir, mode, expect) {
    const ux = Math.cos(dir), uz = Math.sin(dir), camYaw = Math.atan2(ux, uz);
    const kart = mode === 'kart';
    const w = mkWorld(kart ? [...parts, P('ride', 'kart', [start[0], start[1] + 0.05, start[2]], [1, 1, 1], (camYaw * 180) / Math.PI)] : parts); if (!w) return;
    const inp = stubInput(); inp.tiptoe = { pressed: false, held: false, released: false }; setInput(w, inp);
    const hero = w.player; hero.pos.set(start[0], start[1] + 0.02, start[2]); hero.vel?.set?.(0, 0, 0);
    let p = hero;
    if (kart) { const ride = w.entities.find((e) => e.part?.id === 'ride'); const s5 = silence(); try { hero.mount(ride); } catch (e) {} finally { s5.restore(); } if (hero.mounted !== ride) { dispose(w); return null; } p = { get pos() { return ride.pos; }, get body() { return ride.body; }, get grounded() { return !!ride.body?.grounded; }, get state() { return 'kart'; } }; }
    runs++;
    const N = mode === 'stand' ? 90 : kart ? 200 : 140;
    let prev = null, sp = [], wallHits = 0, pops = 0, maxLat = 0, ys = [], groundIds = [], fell = false, fails = [];
    for (let f = 0; f < N; f++) {
      inp.clearEdges(); inp.move.x = 0; inp.move.z = 0;
      if (mode !== 'stand') inp.move.z = mode === 'walk' ? 0.5 : 1;
      if (kart) { inp.move.z = 1; inp.accel = inp.jump; }
      if (mode === 'jump') { if (f % 24 === 10) inp.jump.pressed = true; inp.jump.held = f % 24 >= 10 && f % 24 < 18; }
      w.camera.yaw = camYaw; if (w.cam) w.cam.yaw = camYaw;
      const s = silence(); try { w.update(1 / 60); } catch (e) {} finally { s.restore(); }
      const b = p.body, gid = b.groundCollider?.owner?.part?.id || null;
      const along = (p.pos.x - start[0]) * ux + (p.pos.z - start[2]) * uz, lat = -(p.pos.x - start[0]) * uz + (p.pos.z - start[2]) * ux;
      if (expect.endAlong != null && along > expect.endAlong) break;
      if (p.pos.y < expect.floorY - 0.6) { fell = true; break; }
      if (f > 3) maxLat = Math.max(maxLat, Math.abs(lat));
      // wall contacts against the floor parts while on the floor (a seam must never act like a wall)
      if (b.wallCollider && expect.ids.includes(b.wallCollider.owner?.part?.id) && p.pos.y > expect.floorY - 0.05) wallHits++;
      // height check: grounded on the floor parts, the feet must sit at the highest walkable top under the support disc
      // (0.6 r) of the parts' own surfaces: anything else is a pop / sink / wrong ground between overlapping parts
      if (p.grounded && prev?.g && expect.ids.includes(gid) && !kart) {
        let want = -Infinity; const sr = 0.24;
        for (const [ox, oz] of [[0, 0], [sr, 0], [-sr, 0], [0, sr], [0, -sr], [sr * 0.7, sr * 0.7], [-sr * 0.7, sr * 0.7], [sr * 0.7, -sr * 0.7], [-sr * 0.7, -sr * 0.7]]) { const t = topOf(w, expect.ids, p.pos.x + ox, p.pos.z + oz); if (t <= p.pos.y + 0.36) want = Math.max(want, t); }
        if (Number.isFinite(want) && Math.abs(p.pos.y - want) > expect.popTol) { pops++; if (process.env.FX_TRACE) log(`   height ${p.pos.y.toFixed(4)} want ${want.toFixed(4)}`); }
      }
      if (kart && prev && p.grounded && prev.g && Math.abs(p.pos.y - prev.y) > expect.popTol) pops++;
      if (prev && p.grounded && prev.g) {
        if (f > (kart ? 60 : 25) && mode !== 'stand' && mode !== 'jump') sp.push(Math.hypot(p.pos.x - prev.x, p.pos.z - prev.z) * 60);
      }
      if (p.grounded) { ys.push(p.pos.y); groundIds.push(gid); }
      if (expect.ground && p.grounded && f > 8) { const g = expect.ground(p.pos); if (g && gid && !g.includes(gid)) fails.push(`wrong ground ${gid} at (${p.pos.x.toFixed(2)},${p.pos.y.toFixed(2)},${p.pos.z.toFixed(2)})`); }
      if (process.env.FX_TRACE && key.includes(process.env.FX_TRACE) && mode === (process.env.FX_MODE || 'run')) log(`  f${f} (${p.pos.x.toFixed(3)},${p.pos.y.toFixed(3)},${p.pos.z.toFixed(3)}) g=${p.grounded}:${gid} wall=${b.wallCollider?.owner?.part?.id || ''}${b.wallNormal ? '(' + b.wallNormal.x.toFixed(2) + ',' + b.wallNormal.z.toFixed(2) + ')' : ''} st=${p.state}`);
      prev = { x: p.pos.x, y: p.pos.y, z: p.pos.z, g: p.grounded };
    }
    let maxDy = 0; for (let i = 1; i < ys.length; i++) maxDy = Math.max(maxDy, Math.abs(ys[i] - ys[i - 1]));
    let spRatio = 1; if (sp.length > 10) { const mx = Math.max(...sp), mn = Math.min(...sp.slice(2)); spRatio = mn / mx; }
    if (process.env.FX_TRACE && key.includes(process.env.FX_TRACE)) log(`  [${key} ${mode}] speeds ${sp.map((v) => v.toFixed(1)).join(' ')}`);
    let standRange = 0, flips = 0;
    if (mode === 'stand' && ys.length > 20) { const t = ys.slice(20); standRange = Math.max(...t) - Math.min(...t); for (let i = 21; i < groundIds.length; i++) if (groundIds[i] !== groundIds[i - 1]) flips++; }
    dispose(w);
    return { fell, wallHits, pops, maxLat, spRatio, standRange, flips, maxDy, fails };
  }
  // thresholds are relative to a reference run (part A alone, stretched over the same span: no overlap) where there is one,
  // so what a single part does by itself (ice drift, a kerb, a hilly patch) is not blamed on the overlap
  function check(parts, ref, key, start, dir, mode, expect) { return check2(parts, [ref], key, start, dir, mode, expect); }
  function check2(parts, refs, key, start, dir, mode, expect) {
    let R = null;
    for (const ref of refs) { if (!ref) continue; const r = heroRun(ref, key + ':ref', start, dir, mode, expect); if (!r) continue; if (!R) R = r; else { R = { ...R, fell: R.fell || r.fell, wallHits: Math.max(R.wallHits, r.wallHits), pops: Math.max(R.pops, r.pops), maxLat: Math.max(R.maxLat, r.maxLat), spRatio: Math.min(R.spRatio, r.spRatio), standRange: Math.max(R.standRange, r.standRange) }; } }
    const e2 = { ...expect };
    const S = heroRun(parts, key, start, dir, mode, e2); if (!S) return;
    const fails = [...S.fails];
    if (S.fell && !R?.fell) fails.push('fell through');
    if (S.wallHits > (R ? R.wallHits : 0)) fails.push(`snag: ${S.wallHits} wall contacts on the floor seam${R ? ' (ref ' + R.wallHits + ')' : ''}`);
    if (S.pops > (R ? R.pops : 0)) fails.push(`pop: ${S.pops} frames off the floor height by > ${e2.popTol.toFixed(3)} m${R ? ' (ref ' + R.pops + ')' : ''}`);
    if (!expect.wall && !expect.noLat && S.maxLat > (R ? R.maxLat + 0.03 : 0.05)) fails.push(`pushed sideways ${S.maxLat.toFixed(3)} m${R ? ' (ref ' + R.maxLat.toFixed(3) + ')' : ''}`);
    if (S.spRatio < Math.min(0.8, (R ? R.spRatio : 1) - 0.1)) fails.push(`speed loss ${(100 - S.spRatio * 100).toFixed(0)}% (snag)`);
    if (mode === 'stand') { if (S.standRange > Math.max(0.0015, R ? R.standRange * 2 : 0)) fails.push(`jitter ${S.standRange.toFixed(4)} m standing`); if (S.flips > 4) fails.push(`ground flips ${S.flips}x standing`); }
    if (fails.length) fail(key, `${key} ${mode} dir ${dir.toFixed(2)}: ${fails.join('; ')}`);
  }

  // ---------- pairs of flat floors: duplicate, half overlap, butt joint, mm mismatch, yawed
  const filt = (k) => !FILTER || k.includes(FILTER);
  const pairs = [];
  // hilly / kerbed floors (terrain_patch, kart road crossed sideways) only pair with themselves (kart road: SPECIAL below)
  const SELF = new Set(['terrain_patch', 'kt_straight']);
  for (let i = 0; i < FLOORS.length; i++) {
    if (SELF.has(FLOORS[i][0])) { pairs.push([FLOORS[i], FLOORS[i], 'dup'], [FLOORS[i], FLOORS[i], 'half'], [FLOORS[i], FLOORS[i], 'mm+']); continue; }
    pairs.push([FLOORS[i], FLOORS[i], 'dup']);
    const pick = (k) => { while (SELF.has(FLOORS[k % FLOORS.length][0])) k++; return k % FLOORS.length; };
    const j = pick(i * 7 + 3), k2 = pick(i * 5 + 1);
    pairs.push([FLOORS[i], FLOORS[i], 'half']);
    pairs.push([FLOORS[i], FLOORS[j], 'half']);
    pairs.push([FLOORS[i], FLOORS[k2], 'butt']);
    pairs.push([FLOORS[i], FLOORS[j], 'mm+']);
    pairs.push([FLOORS[i], FLOORS[k2], 'mm-']);
    pairs.push([FLOORS[i], FLOORS[j], 'yaw']);
  }
  for (const [[ta, sa], [tb, sb], cfg] of pairs) {
    const key = `${ta}+${tb}:${cfg}`; if (!filt(key)) continue;
    // measure each alone
    const wa = mkWorld([P('a', ta, [0, 0, 0], sa)]); const wb = mkWorld([P('b', tb, [0, 0, 0], sb, cfg === 'yaw' ? 30 : 0)]);
    if (!wa || !wb) { dispose(wa); dispose(wb); continue; }
    const box = (w, id) => { const b = { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity }; for (const c of w.col.all) if (c.solid && c.owner?.part?.id === id) { b.x0 = Math.min(b.x0, c.minX); b.x1 = Math.max(b.x1, c.maxX); b.z0 = Math.min(b.z0, c.minZ); b.z1 = Math.max(b.z1, c.maxZ); } return b; };
    const A = box(wa, 'a'), B = box(wb, 'b');
    const acx = (A.x0 + A.x1) / 2, acz = (A.z0 + A.z1) / 2, bcx = (B.x0 + B.x1) / 2, bcz = (B.z0 + B.z1) / 2;
    const ta0 = topOf(wa, ['a'], acx, acz), tb0 = topOf(wb, ['b'], bcx, bcz);
    dispose(wa); dispose(wb);
    if (!Number.isFinite(ta0) || !Number.isFinite(tb0)) continue;
    const dY = cfg === 'mm+' ? 0.002 : cfg === 'mm-' ? -0.003 : 0;
    const wA = A.x1 - A.x0, wB = B.x1 - B.x0;
    // B's offset: dup = same spot; half = B's centre at A's +x edge region (half overlap); butt = B's min x at A's max x
    let ox = cfg === 'dup' ? acx - bcx : cfg === 'butt' ? A.x1 - B.x0 : A.x1 - wB * 0.5 - bcx + Math.min(wA, wB) * 0.0;
    if (cfg === 'dup' && ta !== tb) continue;
    const oz = acz - bcz, oy = ta0 - tb0 + dY;
    const parts = [P('a', ta, [0, 0, 0], sa), P('b', tb, [ox, oy, oz], sb, cfg === 'yaw' ? 30 : 0)];
    const x0 = A.x0 + 0.9, x1 = Math.max(A.x1, B.x1 + ox) - 0.9, zc = acz, zHalf = Math.min(A.z1 - A.z0, B.z1 - B.z0) / 2;
    const exp = { ids: ['a', 'b'], floorY: Math.min(ta0, ta0 + dY), popTol: 0.006, endAlong: x1 - x0 };
    // reference floor: A's type alone, stretched in x over the same run (no overlap)
    const tx0 = Math.min(A.x0, B.x0 + ox), tx1 = Math.max(A.x1, B.x1 + ox), k = (tx1 - tx0) / wA;
    const ref = [P('a', ta, [(tx0 + tx1) / 2 - acx * k, 0, 0], [sa[0] * k, sa[1], sa[2]])];
    const kb = (tx1 - tx0) / wB, refB = ta === tb ? null : [P('a', tb, [(tx0 + tx1) / 2 - bcx * kb, oy, oz], [sb[0] * kb, sb[1], sb[2]])];
    const check = (parts, ref, key, start, dir, mode, e) => check2(parts, [ref, refB], key, start, dir, mode, e);
    for (const lat of [0, zHalf * 0.45]) {
      for (const mode of ['run', 'jump']) check(parts, ref, key, [x0, ta0, zc + lat], 0, mode, exp);
    }
    check(parts, ref, key, [x0, ta0, zc - zHalf * 0.3], 0.5, 'walk', { ...exp, endAlong: Math.min(x1 - x0, zHalf * 1.1) });
    // stand on the seam / overlap
    const seamX = cfg === 'butt' ? A.x1 : cfg === 'dup' ? acx : (A.x1 + (A.x1 - wB)) / 2;
    check(parts, ref, key, [seamX, ta0 + Math.max(0, dY), zc], 0, 'stand', exp);
  }

  // ---------- special overlaps: ramps / stairs / slopes / terrain shapes into a floor, water edges, bridge over road
  const SPECIAL = [];
  // a slope / ramp whose high edge meets a block top at the same height, overlapping it by 0.5 m
  for (const [t, sc] of [['ramp', [3, 1, 3]], ['shape_slope15', [2, 1, 2]], ['shape_slope30', [2, 1, 2]], ['make_ramp', [2, 1, 2]], ['sand_ramp', [2, 1, 2]], ['shape_stairs', [3, 1, 3]], ['stairs', [3, 1, 3]], ['shape_hill', [1, 1, 1]]]) {
    if (!registry.getDef(t)) continue;
    SPECIAL.push({ key: `${t}->block`, build() {
      const w0 = mkWorld([P('r', t, [0, 0, 0], sc)]); if (!w0) return null;
      let zMax = -Infinity, zMin = Infinity, xC = 0, cnt = 0; for (const c of w0.col.all) if (c.solid && c.owner?.part?.id === 'r') { zMax = Math.max(zMax, c.maxZ); zMin = Math.min(zMin, c.minZ); xC += (c.minX + c.maxX) / 2; cnt++; }
      xC /= cnt || 1;
      // top along the +z centre line: where the slope is highest near its +z end
      const zTop = zMax - 0.35, top = topOf(w0, ['r'], xC, zTop); dispose(w0);
      if (!Number.isFinite(top)) return null;
      const blk = P('k', 'block', [xC, top - 1, zMax - 0.5 + 3], [1.5, 1, 3]);
      return { parts: [P('r', t, [0, 0, 0], sc), blk, P('g', 'block', [xC, -1, (zMin + zMax) / 2], [20, 1, 40])], start: [xC, 0, zMin - 1.2], dir: Math.PI / 2, endAlong: zMax - zMin + 1.2 + 4, floorY: -0.05, ids: ['r', 'k'], popTol: 0.4 };
    } });
  }
  // water edge: a pool overlapping a floor, its surface coplanar with (and a few mm off) the floor top
  for (const dY of [0, 0.002, -0.003]) SPECIAL.push({ key: `water_edge${dY}`, build: () => ({ parts: [P('k', 'block', [0, -1, 0], [16, 1, 8]), P('wt', 'water', [3, -0.6 + dY, 0], [1.5, 0.6 / 1, 1.5])], start: [-6, 0, 0], dir: 0, endAlong: 12, floorY: -0.05, ids: ['k'], popTol: 0.012 }) });
  // bridge over a road: walk the road under the bridge (stay on the road) and the bridge over the road (stay on the bridge)
  SPECIAL.push({ key: 'bridge_over_road:under', build: () => ({ parts: [P('road', 'block', [0, -0.2, 0], [3, 0.2, 24]), P('br', 'arc_bridge', [0, 0, 0], [4, 2.2, 1], 90)], start: [0, 0, -9], dir: Math.PI / 2, walkSlant: 0.05, endAlong: 17, floorY: -0.05, ids: ['road'], popTol: 0.012, ground: () => ['road'] }) });
  SPECIAL.push({ key: 'bridge_over_road:over', build: () => ({ parts: [P('road', 'block', [0, -0.2, 0], [3, 0.2, 24]), P('br', 'arc_bridge', [0, 0, 0], [4, 1, 1], 90), P('g', 'block', [0, -1.2, 0], [30, 1, 30])], start: [-3.6, 0, 0], dir: 0, endAlong: 7.2, floorY: -0.05, ids: ['br'], popTol: 0.2, ground: (p) => (Math.abs(p.x) < 3.2 ? ['br'] : null) }) });
  // kart road (the user's report): duplicate straights, straights overlapping lengthwise (+/- mm), a straight across a curve.
  // The hero runs and the kart drives along the road.
  for (const [nm, extra] of [['dup', [P('k2', 'kt_straight', [0, 0, 0])]], ['half', [P('k2', 'kt_straight', [0, 0, 6])]], ['mm', [P('k2', 'kt_straight', [0, 0.003, 5])]], ['curve', [P('k2', 'kt_curve_90', [0, 0, 4])]], ['yaw', [P('k2', 'kt_straight', [0.5, 0, 5], [1, 1, 1], 12)]]]) {
    SPECIAL.push({ key: 'kart_road:' + nm, kart: true, build: () => ({ parts: [P('k1', 'kt_straight', [0, 0, 0]), P('k0', 'kt_straight', [0, 0, -12]), ...extra], start: [0, 0, -10], dir: Math.PI / 2, endAlong: 19, floorY: -0.05, ids: ['k0', 'k1', 'k2'], popTol: 0.02 }) });
  }
  // walls: two walls overlapping / butted with flush faces (and a few mm proud): slide along the combined face pressing into it
  for (const [wt, ws] of [['block', [1, 2, 0.5]], ['shape_wall', [1, 1, 1]], ['shape_block', [1, 2, 0.5]], ['realm_castle_block', [1, 2, 0.5]]]) {
    if (!registry.getDef(wt)) continue;
    for (const [nm, dz, dx] of [['flush', 0, 0.5], ['butt', 0, 1], ['proud2mm', -0.002, 0.5], ['sunk3mm', 0.003, 0.5], ['dup', 0, 0], ['proud2mm_butt', -0.002, 1]]) {
      SPECIAL.push({ key: `wall_${wt}:${nm}`, wall: true, build() {
        const w0 = mkWorld([P('w1', wt, [0, 0, 0], ws)]); if (!w0) return null; let b = null;
        for (const c of w0.col.all) if (c.solid && c.owner?.part?.id === 'w1') b = b ? { x0: Math.min(b.x0, c.minX), x1: Math.max(b.x1, c.maxX), z0: Math.min(b.z0, c.minZ) } : { x0: c.minX, x1: c.maxX, z0: c.minZ };
        dispose(w0); if (!b) return null; const wd = b.x1 - b.x0;
        // the face at z = b.z0 (facing -z); the hero runs along it in +x at z = z0 - r, pressing a little into it
        const k = 1 + Math.max(0, dx), ref = [P('g', 'block', [0, -1, 0], [20, 1, 20]), P('w1', wt, [(dx * wd) / 2 - ((b.x0 + b.x1) / 2) * (k - 1), 0, 0], [ws[0] * k, ws[1], ws[2]])];
        return { ref, parts: [P('g', 'block', [0, -1, 0], [20, 1, 20]), P('w1', wt, [0, 0, 0], ws), P('w2', wt, [dx * wd, 0, dz], ws)], start: [b.x0 - 1.5, 0, b.z0 - 0.42], dir: 0.06, endAlong: wd * (1 + dx) + 1, floorY: -0.05, ids: ['g'], wallIds: ['w1', 'w2'], wall: true, popTol: 0.4 };
      } });
    }
  }
  // overlapping ceilings (two slabs at the same height overhead, and 3 mm apart): jump into the seam
  for (const dY of [0, 0.003]) SPECIAL.push({ key: `ceiling_seam${dY}`, build: () => ({ parts: [P('g', 'block', [0, -1, 0], [20, 1, 20]), P('c1', 'shape_slab', [-1.5, 2.6, 0], [2, 1, 2]), P('c2', 'shape_slab', [1.5, 2.6 + dY, 0], [2, 1, 2])], start: [-5, 0, 0], dir: 0, endAlong: 9, floorY: -0.05, ids: ['g'], popTol: 0.012 }) });
  // a terrain ribbon road laid over a block floor at the same height (road decal-like overlap)
  SPECIAL.push({ key: 'ribbon_on_floor', build() {
    const w0 = mkWorld([P('rb', 'terrain_ribbon', [0, 0, 0])]); if (!w0) return null; let xs = 0, zs = 0, n = 0, top = -Infinity, cx = 0, cz = 0;
    for (const c of w0.col.all) if (c.solid && c.owner?.part?.id === 'rb') { xs += (c.minX + c.maxX) / 2; zs += (c.minZ + c.maxZ) / 2; n++; }
    if (n) { cx = xs / n; cz = zs / n; top = topOf(w0, ['rb'], cx, cz); } dispose(w0); if (!Number.isFinite(top)) return null;
    return { parts: [P('k', 'block', [cx, top - 1, cz], [20, 1, 20]), P('rb', 'terrain_ribbon', [0, 0, 0])], start: [cx - 7, top, cz + 0.3], dir: 0, endAlong: 14, floorY: top - 0.05, ids: ['k', 'rb'], popTol: 0.4, noLat: true }; // the ribbon is a gentle cross-sloped road (drifts by itself)
  } });
  for (const sp of SPECIAL) {
    if (!filt(sp.key)) continue;
    const s = sp.build(); if (!s) continue;
    for (const mode of ['run', 'jump', 'walk', ...(sp.kart ? ['kart'] : [])]) check(s.parts, s.ref || null, sp.key, s.start, s.dir + (mode === 'walk' ? s.walkSlant ?? 0.25 : 0), mode, s);
  }

  for (const [, r] of [...perCase].sort((a, b) => b[1].n - a[1].n)) offenders.push(`${r.n}x ${r.first}`);
  const secs = +((Date.now() - t0) / 1000).toFixed(1);
  log(`collision: ${runs} hero runs over ${pairs.length + SPECIAL.length} overlap cases, ${bad} bad runs on ${perCase.size} cases (${secs} s)`);
  return { runs, bad, cases: perCase.size, secs, offenders };
}

// ------------------------------------------------------------------ main
if (ONLY === 'col' || ONLY === 'all') {
  const c = await collision();
  result.metrics.collision = { runs: c.runs, bad: c.bad, cases: c.cases, secs: c.secs };
  result.offenders.push(...c.offenders);
  if (c.bad) result.status = 'FAIL';
  result.summary += `collision ${c.bad}/${c.runs} bad runs on ${c.cases} cases. `;
}
if (ONLY === 'render' || ONLY === 'all') {
  const { flickerRender } = await import('./fx_overlap.render.mjs');
  const r = await flickerRender();
  result.metrics.render = r.metrics; result.offenders.push(...r.offenders);
  if (r.bad) result.status = 'FAIL';
  result.summary += `render ${r.bad}/${r.shots} shots flicker (worst ${r.worst} px). `;
}
finish(result);
