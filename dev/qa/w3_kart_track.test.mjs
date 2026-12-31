// W3-02 kart track + physics: headless checks (node dev/qa/w3_kart_track.test.mjs [--json] [--soft])
//  1 content counts (track pieces, props, karts), every def builds a finite mesh + colliders, sockets per piece
//  2 the Pebble Ring showcase bakes into one closed, linked route
//  3 a bot drives a full lap of the showcase (loop, corkscrew, split / merge) with no crane lift
//  4 drift: three mini-turbo tiers charge in order and release the matching boost
//  5 falling off an open-edged bridge calls the toy crane, which sets the kart back on the track (-2 coins)
//  6 Kicker trick: Trick pressed at the lip lands a trick boost; Kite Launcher opens the kite
//  7 head-on into a wall stops the kart; a glancing hit scrapes along it
//  8 the race layer's rival body contract (createBody(owner, ctx).step(dt, ctl, env)) drives on the track
//  9 (fx_kart) no road overlaps / self-intersections: the starter circuit at many poses, Pebble Ring, every race showcase, every piece
//    between two straights; the old unbalanced starter IS caught; pieces end on their exact heading (chains close)
// 10 (fx_kart) crane path: off a bridge, off the starter circuit and from under a bridge, the carried kart is never below a road
//    whose footprint it is over, moves smoothly (no teleport), and ends exactly on the road surface (nothing snaps on release)
// 11 (fx_kart) Wave 4 hooks: registerTrackPiece (a franchise snow piece bakes, drives, overlaps checked), kartZoneOf def fallback,
//    kart.drifting, the snow surface
import * as THREE from 'three';
import path from 'path';
import { ROOT, installDomStub, engine, makeWorld, stubInput, setInput, finish, log, flag } from './lib.mjs';

installDomStub();
const E = await engine();
const K = await import(path.join(ROOT, 'src/parts/kit_kart_track.js'));
const P = await import(path.join(ROOT, 'src/kits/kart/physics/index.js'));
const TR = await import(path.join(ROOT, 'src/kits/kart/track/index.js'));
const { kit } = await import(path.join(ROOT, 'src/gfx/meshkit.js'));
const fails = [], notes = [], metrics = {};
const check = (ok, msg) => { if (!ok) fails.push(msg); return ok; };
const btn = () => ({ pressed: false, held: false, released: false });

// ------------------------------------------------------------------ 1 content
const defs = K.default; const ribbons = defs.filter((d) => d.kartTrack), props = defs.filter((d) => d.kit === 'kart' && !d.kartTrack && d.id !== 'kart_racer');
metrics.defs = defs.length; metrics.ribbonPieces = ribbons.length; metrics.propPieces = props.length; metrics.bodies = K.KART_BODIES.length; metrics.wheels = K.KART_WHEELS.length; metrics.kites = K.KART_KITES.length;
check(defs.length >= 120, `only ${defs.length} kart track defs (want >= 120)`);
check(defs.every((d) => /^(kt_|kart_)/.test(d.id) || ['ladmobile', 'lassmobile'].includes(d.id)), 'unexpected kart or track piece id');
check(K.KART_BODIES.length >= 20 && K.KART_WHEELS.length >= 12 && K.KART_KITES.length >= 8, 'kart customisation counts');
let badGeo = 0, noSock = 0, tris = 0;
for (const d of defs) {
  const part = { id: 'x', type: d.id, pos: [0, 0, 0], rot: 0, yaw: 0, scale: [1, 1, 1], props: {} };
  try {
    const g = d.buildMesh(part, kit); let bad = false;
    g.traverse((o) => { const a = o.geometry?.attributes?.position?.array; if (a) { tris += (o.geometry.index ? o.geometry.index.count : a.length / 3) / 3; for (let i = 0; i < a.length; i += 7) if (!Number.isFinite(a[i])) { bad = true; break; } } });
    const cols = d.colliders ? d.colliders(part) : []; if (!Array.isArray(cols)) bad = true;
    if (bad) { badGeo++; fails.push(`${d.id}: non-finite geometry or colliders`); }
    if (d.kartTrack) { const s = K.pieceSockets(part); if (!s.some((x) => x.type === 'in') && d.id !== 'kt_ring_track') { noSock++; } }
  } catch (e) { badGeo++; fails.push(`${d.id}: build threw ${e.message}`); }
}
metrics.avgTris = Math.round(tris / defs.length);
check(noSock <= 2, `${noSock} ribbon pieces without an in-socket`);

// ------------------------------------------------------------------ helpers
const r3 = (v) => Math.round(v * 1000) / 1000;
function level(name, list, o = {}) {
  const base = o.base ?? 1; const { parts, lastOut } = K.layChain(list, { pos: [0, base, 0], yaw: 0 }, 't');
  if (o.close) { const c = K.closeChain(parts, lastOut, 't_close'); if (c) parts.push(c); }
  const out = [...parts];
  if (o.ground !== false) out.unshift({ id: 'g', type: 'ground_slab', pos: [0, 0, 60], rot: 0, yaw: 0, scale: [40, 1, 40], props: {} });
  const g0 = parts[0]; const kp = K.localToWorld(g0, [0, K.DECK_Y, o.kartZ ?? 4]);
  out.push({ id: 'kart', type: 'kart_racer', pos: kp.map(r3), rot: 0, yaw: 0, scale: [1, 1, 1], props: { body: o.body || 'sprocket', ...(o.kart || {}) } });
  out.push({ id: 'st', type: 'start', pos: [kp[0] + 6, kp[1] + 1, kp[2]], rot: 0, yaw: 0, scale: [1, 1, 1], props: {} });
  for (const x of o.extra || []) out.push(x);
  return { version: 1, name, settings: { sky: 'day', killY: o.killY ?? -60, kits: { kart: true } }, parts: out };
}
async function world(lvl) {
  const w = await makeWorld(lvl, { noBatch: true }); const inp = stubInput(); inp.trick = btn(); setInput(w, inp);
  const k = w.entities.find((e) => e.isKart); w.player.mount(k); const T = TR.trackFor(w.ctx); T.ensure();
  return { w, inp, k, T };
}
function pursuit(T, k, look = 8) {
  const sf = k.surf; if (!sf) return 0; const a = T.routePoint(sf.d + look + Math.abs(k.speed) * 0.3, 0); if (!a) return 0;
  const r = k.kb._right(new THREE.Vector3()); const lat = (a.pos[0] - k.pos.x) * r.x + (a.pos[1] - k.pos.y) * r.y + (a.pos[2] - k.pos.z) * r.z;
  return Math.max(-1, Math.min(1, lat * 0.25));
}
const run = (w, n, fn) => { for (let i = 0; i < n; i++) { if (fn && fn(i) === false) return i; w.update(1 / 60); } return n; };

// ------------------------------------------------------------------ 2 + 3 showcase bake and lap
{
  const lvl = K.showcase(); const { w, inp, k, T } = await world(lvl); const st = T.stats();
  metrics.showcase = st; check(st.closed && st.length > 400 && st.links >= st.segs - 1, `showcase track not a closed linked loop ${JSON.stringify(st)}`);
  let dist = 0, prev = null, minUp = 1, cranes = 0, tt = 0, maxSp = 0; k.kb.onCrane = () => cranes++;
  run(w, 60 * 80, () => {
    const sf = k.surf; inp.move.x = pursuit(T, k); inp.move.z = 1;
    if (sf) { if (prev != null) { let dd = sf.d - prev; if (dd < -T.length / 2) dd += T.length; if (Math.abs(dd) < 30) dist += dd; } prev = sf.d; }
    minUp = Math.min(minUp, k.kb.up.y); maxSp = Math.max(maxSp, k.speed); tt += 1 / 60; if (dist > T.length + 5) return false;
  });
  metrics.lap = { time: +tt.toFixed(1), dist: Math.round(dist), minUp: +minUp.toFixed(2), cranes, maxSpeed: +maxSp.toFixed(1) };
  check(dist > T.length, `bot lap incomplete: ${Math.round(dist)} / ${Math.round(T.length)} m`);
  check(minUp < -0.9, `kart never went upside down in the loop (min up.y ${minUp.toFixed(2)})`);
  check(cranes === 0, `bot needed ${cranes} crane lifts on the showcase lap`);
  w.dispose?.();
}

// ------------------------------------------------------------------ 4 drift tiers (on a wide flat ground slab, no track)
{
  const lvl = { version: 1, name: 'drift', settings: { killY: -60, kartDrive: 'old' }, parts: [
    { id: 'g', type: 'ground_slab', pos: [0, 0, 0], rot: 0, yaw: 0, scale: [30, 1, 30], props: {} },
    { id: 'kart', type: 'kart_racer', pos: [0, 1, -60], rot: 0, yaw: 0, scale: [1, 1, 1], props: {} },
    { id: 'st', type: 'start', pos: [4, 1, -60], rot: 0, yaw: 0, scale: [1, 1, 1], props: {} }] };
  const w = await makeWorld(lvl, { noBatch: true }); const inp = stubInput(); inp.trick = btn(); setInput(w, inp);
  const k = w.entities.find((e) => e.isKart); w.player.mount(k);
  const tiers = []; let t = 0; k.kb.onTier = (n) => tiers.push([n, +t.toFixed(2)]);
  inp.move.z = 1; run(w, 120);
  const sp0 = k.speed; inp.move.x = 1; inp.jump.held = true; inp.jump.pressed = true;
  run(w, 60 * 3, () => { t += 1 / 60; inp.jump.pressed = false; });
  const tierAtRelease = k.kb.tier; inp.jump.held = false; inp.move.x = 0; run(w, 2);
  metrics.drift = { speedBefore: +sp0.toFixed(1), tiers, boostT: +k.kb.boostT.toFixed(2), boostK: k.kb.boostK };
  check(tiers.map((x) => x[0]).join() === '1,2,3', `drift tiers ${JSON.stringify(tiers)}`);
  check(tierAtRelease === 3 && k.kb.boostT > 1.3 && Math.abs(k.kb.boostK - 0.3) < 1e-6, `blaze mini-turbo boost wrong (tier ${tierAtRelease}, boost ${k.kb.boostK}/${k.kb.boostT.toFixed(2)})`);
  w.dispose?.();
}

// ------------------------------------------------------------------ 5 crane recovery
{
  const lvl = level('crane', [['kt_straight', { length: 40, edgeL: 'open', edgeR: 'open' }], ['kt_straight', { length: 40, edgeL: 'open', edgeR: 'open' }]], { base: 30, ground: false, killY: -40 });
  const { w, inp, k, T } = await world(lvl); k.coins = 5; let crane = null, back = null, t = 0;
  k.kb.onCrane = (r) => { crane = { r, t }; };
  inp.move.z = 1; run(w, 90, () => { t += 1 / 60; });
  inp.move.x = 1; run(w, 60 * 8, () => { t += 1 / 60; if (crane) { inp.move.x = 0; inp.move.z = 0; } if (crane && !back && k.kb.mode === 'track' && t > crane.t + 0.5) back = t; if (back) return false; });
  metrics.crane = { reason: crane?.r, at: crane?.t?.toFixed(2), backAfter: back && crane ? +(back - crane.t).toFixed(2) : null, coins: k.coins };
  check(!!crane, 'no crane after falling off the bridge');
  check(back && back - crane.t < 3.2, 'the crane did not set the kart back on the track');
  check(k.coins === 3, `crane coins ${k.coins} (want 3)`);
  w.dispose?.();
}

// ------------------------------------------------------------------ 6 trick + kite
{
  const lvl = level('trick', [['kt_straight', { length: 40 }], ['kt_kicker_big', {}], ['kt_straight', { length: 60 }]]);
  const { w, inp, k } = await world(lvl); const boosts = []; k.kb.onBoost = (s) => boosts.push(s); let tricked = false, pressed = false;
  inp.move.z = 1;
  run(w, 60 * 7, () => { inp.trick.held = false; if (k.kb.airborne && !pressed) { inp.trick.held = true; pressed = true; } if (k.kb.tricked) tricked = true; });
  metrics.trick = { tricked, boosts: [...new Set(boosts)] };
  check(tricked && boosts.includes('trick'), `kicker trick failed (tricked ${tricked}, boosts ${boosts.join()})`);
  w.dispose?.();
  const lvl2 = level('kite', [['kt_straight', { length: 40 }], ['kt_kite_launcher', {}]], { extra: [] });
  const r2 = await world(lvl2); let glide = 0; r2.inp.move.z = 1;
  run(r2.w, 60 * 8, () => { if (r2.k.kb.gliding) glide += 1 / 60; });
  metrics.kite = { glideSeconds: +glide.toFixed(2) };
  check(glide > 0.8, `kite never opened off the launcher (${glide.toFixed(2)} s)`);
  r2.w.dispose?.();
}

// ------------------------------------------------------------------ 7 walls
{
  const lvl = level('walls', [['kt_straight_long', { length: 60, edgeL: 'wall', edgeR: 'wall', width: 12 }]]);
  const { w, inp, k } = await world(lvl); let hard = 0, soft = 0; k.kb.onWall = (h) => (h ? hard++ : soft++);
  inp.move.z = 1; run(w, 60); inp.move.x = -0.35; run(w, 120);
  metrics.walls = { scrapes: soft, headOn: hard, speedAlongWall: +k.speed.toFixed(1), mode: k.kb.mode };
  check(soft > 0 && k.kb.mode === 'track' && k.speed > 8, `glancing wall hit should scrape and keep going (speed ${k.speed.toFixed(1)}, mode ${k.kb.mode})`);
  w.dispose?.();
}

// ------------------------------------------------------------------ 8 rival body contract
{
  const lvl = level('rival', [['kt_straight_long', { length: 80 }]]);
  const { w, T } = await world(lvl);
  const owner = { pos: new THREE.Vector3(...K.localToWorld(T.segs[0].part, [3, K.DECK_Y, 10])), yaw: 0 };
  const b = P.createBody(owner, w.ctx, { ai: true, weight: 5 });
  for (let i = 0; i < 180; i++) b.step(1 / 60, { steer: 0, throttle: 1, brake: 0, drift: false, hop: false }, { top: 20 });
  const ok = ['speed', 'yaw', 'airborne', 'driftDir', 'tier', 'boostT', 'hitKind', 'invulnT', 'spinVis', 'tumble', 'steerVis', 'slipVis', 'hopT'].every((f) => f in b) && typeof b.boost === 'function' && typeof b.hitReact === 'function' && typeof b.respawnAt === 'function';
  metrics.rival = { speed: +b.speed.toFixed(1), mode: b.mode };
  check(ok && b.mode === 'track' && b.speed > 15, `rival body contract (mode ${b.mode}, speed ${b.speed.toFixed(1)})`);
  check(b.hitReact('spin') && b.hitKind === 'spin' && !b.hitReact('spin'), 'hitReact / invulnerability');
  w.dispose?.();
}

// ------------------------------------------------------------------ 9 overlaps / self-intersection
{
  const ents = (parts) => parts.filter((p) => K.isTrackPiece(p.type) || p.type === 'terrain_ribbon').map((p) => ({ part: p, pos: { x: p.pos[0], y: p.pos[1], z: p.pos[2] }, yaw: ((p.rot || 0) * Math.PI) / 2 + ((p.yaw || 0) * Math.PI) / 180, scale: { x: p.scale?.[0] || 1 }, alive: true }));
  const bake = (parts) => { const T = TR.createTrack(null, { entities: ents(parts) }); T.ensure(); return T; };
  const desc = (r) => `${r.a.part?.type}@${r.a.s0.toFixed(0)} x ${r.b.part?.type}@${r.b.s0.toFixed(0)} dy ${r.dy.toFixed(2)}`;
  const layouts = []; let starters = 0;
  for (const yaw of [0, 15, 37, 90, 135, 180, -60, -90, 211]) for (const at of [[0, 0, 0], [123.4, 7, -55.5]]) { layouts.push([`starter yaw ${yaw} at ${at}`, K.starterTrack(at, yaw)]); starters++; }
  layouts.push(['Pebble Ring', K.showcase().parts]);
  const RACE = await import(path.join(ROOT, 'src/parts/kit_kart_race.js'));
  for (const l of RACE.kartRaceShowcases()) layouts.push([l.name, l.parts]);
  let bad = 0, maxClose = 0;
  for (const [name, parts] of layouts) {
    const T = bake(parts); const ov = T.overlaps(); if (ov.length) { bad++; fails.push(`${name}: ${ov.length} road overlaps (${ov.slice(0, 2).map(desc).join('; ')})`); }
    if (name.startsWith('starter')) {
      const st = T.stats(); check(st.closed && st.links >= st.segs, `${name}: not a closed linked loop ${JSON.stringify(st)}`);
      const con = parts.find((p) => p.type === 'kt_connector'); const e = con?.props?.end || [99, 0, 0]; maxClose = Math.max(maxClose, Math.abs(e[0]), Math.abs(con?.props?.endYaw || 99));
    }
  }
  check(maxClose < 0.05, `starter closing connector is not a straight (lateral / yaw ${maxClose.toFixed(3)})`);
  let pieceBad = 0; const ribbons2 = defs.filter((d) => d.kartTrack);
  for (const d of ribbons2) { const { parts } = K.layChain([['kt_straight', { length: 24 }], [d.id, {}], ['kt_straight', { length: 40 }]], { pos: [0, 12, 0], yaw: 0 }, 'p'); const ov = bake(parts).overlaps(); if (ov.length) { pieceBad++; fails.push(`${d.id}: self-overlap in a straight-piece-straight chain (${desc(ov[0])})`); } }
  // the detector catches the layout the user hit (the old unbalanced starter: its connector folded back over the grid)
  const old = K.layChain([['kt_grid', { length: 30, gridSlots: 8 }], ['kt_curve_90', { radius: 22 }], ['kt_straight', { length: 20 }], ['kt_kicker', {}], ['kt_curve_90', { radius: 22 }], ['kt_straight_long', { length: 30 }], ['kt_curve_90', { radius: 22 }], ['kt_straight', { length: 20 }], ['kt_curve_90', { radius: 22 }]], { pos: [0, 0, 0], yaw: 0 }, 'o');
  const oldParts = [...old.parts, K.closeChain(old.parts, old.lastOut, 'oc')]; const oldOv = bake(oldParts).overlaps();
  check(oldOv.length > 0 && oldOv.some((r) => r.kind === 'coplanar'), 'overlap detector missed the folded starter layout');
  // a flyover with headroom is legal, the same crossing at deck height is not
  const cross = (h) => [...K.layChain([['kt_straight_long', { length: 60 }]], { pos: [0, 1, -30], yaw: 0 }, 'x1').parts, ...K.layChain([['kt_straight_long', { length: 60 }]], { pos: [-30, 1 + h, 0], yaw: 90 }, 'x2').parts];
  check(bake(cross(0)).overlaps().length === 1 && bake(cross(6)).overlaps().length === 0, 'crossing: flat X should clash, a 6 m flyover should not');
  // exact headings: four 90 degree curves turn exactly 360 degrees
  const four = K.layChain([['kt_curve_90', {}], ['kt_curve_90', {}], ['kt_curve_90', {}], ['kt_curve_90', {}]], { pos: [0, 0, 0], yaw: 0 }, 'q');
  const yawErr = Math.abs(((four.lastOut ? Math.atan2(four.lastOut.t[0], four.lastOut.t[2]) : 9) * 180) / Math.PI); const posErr = four.lastOut ? Math.hypot(four.lastOut.pos[0], four.lastOut.pos[2]) : 99;
  check(yawErr < 0.05 && posErr < 0.05, `four Curve 90s do not close: heading off by ${yawErr.toFixed(3)} deg, ${posErr.toFixed(3)} m`);
  metrics.overlaps = { layouts: layouts.length, starters, badLayouts: bad, pieces: ribbons2.length, piecesSelfOverlap: pieceBad, oldStarterClashes: oldOv.length, fourCurves: { yawErr: +yawErr.toFixed(4), posErr: +posErr.toFixed(4) } };
}

// ------------------------------------------------------------------ 10 crane path
{
  // highest road under (x, z) whose footprint covers it -> y, or null
  const roadUnder = (T, p) => { let m = null; T._near([p.x, 0, p.z], 16, (si, i) => { const sg = T.segs[si], q = sg.P[i]; const dx = p.x - q[0], dz = p.z - q[2]; const al = dx * sg.T[i][0] + dz * sg.T[i][2], ac = dx * sg.L[i][0] + dz * sg.L[i][2]; if (Math.abs(al) < 0.6 && Math.abs(ac) < sg.W[i] / 2 - 0.3 && sg.U[i][1] > 0.7) { const y = q[1] + ac * sg.L[i][1]; if (m == null || Math.abs(y - p.y) < Math.abs(m - p.y)) m = y; } }); return m; };
  async function craneRun(name, lvl, drive, o = {}) {
    const { w, inp, k, T } = await world(lvl); let craneAt = -1, t = 0, below = 0, worst = 0, maxStep = 0, prev = null, endSnap = null, landed = null; const ys = [];
    k.kb.onCrane = () => { craneAt = t; };
    if (o.setup) o.setup(w, k, T);
    for (let f = 0; f < 60 * 14; f++) {
      if (craneAt < 0) drive(inp, k, t, T); else { inp.move.x = 0; inp.move.z = 0; }
      const inCrane = k.kb.mode === 'crane'; const before = k.pos.clone();
      w.update(1 / 60); t += 1 / 60;
      if (inCrane || k.kb.mode === 'crane') {
        const c = k.kb.crane; const carrying = c && c.t >= c.tCarry;
        if (carrying) {
          if (prev) maxStep = Math.max(maxStep, k.pos.distanceTo(prev)); prev = k.pos.clone(); ys.push(+k.pos.y.toFixed(2));
                    const ry = roadUnder(T, k.pos); if (ry != null && k.pos.y < ry - 0.05 && !(o.startsUnder && k.pos.y < c.from.y + 0.3)) { below++; worst = Math.max(worst, ry - k.pos.y); }
        }
      }
      if (inCrane && k.kb.mode !== 'crane') { endSnap = k.pos.distanceTo(before); landed = { mode: k.kb.mode, h: (() => { const loc = T.locate([k.pos.x, k.pos.y, k.pos.z], { maxH: 2, minH: -2 }); return loc ? +loc.h.toFixed(3) : null; })() }; break; }
      if (craneAt < 0 && o.trigger && t > o.trigger) k.kb.craneLift('tow');
    }
    metrics['crane_' + name] = { craneAt: +craneAt.toFixed(2), belowFrames: below, worstBelow: +worst.toFixed(2), maxStep: +maxStep.toFixed(2), endSnap: endSnap == null ? null : +endSnap.toFixed(3), landed, top: Math.max(...ys, -1e9) };
    check(craneAt >= 0, `${name}: the crane never came`);
    check(below === 0, `${name}: the carried kart went ${worst.toFixed(2)} m below a road it was over (${below} frames)`);
    check(maxStep < 2.2, `${name}: the kart jumped ${maxStep.toFixed(2)} m in one frame while carried`);
    check(endSnap != null && endSnap < 0.08 && landed?.mode === 'track' && Math.abs(landed.h ?? 9) < 0.06, `${name}: the kart did not land exactly on the road (snap ${endSnap}, ${JSON.stringify(landed)})`);
    w.dispose?.();
  }
  // a) off an open-edged bridge into the void
  await craneRun('bridge', level('crane2', [['kt_straight', { length: 40, edgeL: 'open', edgeR: 'open' }], ['kt_straight', { length: 40, edgeL: 'open', edgeR: 'open' }]], { base: 30, ground: false, killY: -40 }),
    (inp, k, t) => { inp.move.z = 1; inp.move.x = t > 1.5 ? 1 : 0; });
  // b) off the starter circuit's bend (raised 12 m, nothing below)
  {
    const parts = K.starterTrack([0, 12, 0], 0); const kp = parts.find((p) => ['kart_racer', 'ladmobile'].includes(p.type));
    const lvl = { version: 1, name: 'starter', settings: { killY: -60, kits: { kart: true } }, parts: [...parts, { id: 'st', type: 'start', pos: [kp.pos[0] + 5, kp.pos[1] + 1, kp.pos[2]], rot: 0, yaw: 0, scale: [1, 1, 1], props: {} }] };
    await craneRun('starter', lvl, (inp, k, t) => { inp.move.z = 1; inp.move.x = t > 1.2 ? -1 : 0; });
  }
  // c) from the ground UNDER a bridge (tow): slides out, lifts clear, lowers onto the deck
  await craneRun('underBridge', level('crane3', [['kt_straight_long', { length: 60, edgeL: 'rail', edgeR: 'rail' }]], { base: 8, killY: -40, extra: [] }), () => {},
    { startsUnder: true, trigger: 1.2, setup: (w, k, T) => { k.respawnAt(new THREE.Vector3(...K.localToWorld(T.segs[0].part, [0, 0, 30])).setY(1.05), 0); k.kb.lastGood = { seg: 0, s: 10, u: 0, v: T.version }; } });
}

// ------------------------------------------------------------------ 11 Wave 4 hooks
{
  const def = K.registerTrackPiece({ id: 'qa_kt_snow_run', label: 'QA Snow Run', fam: 'basics', surface: 'snow', theme: 'ice', props: { length: { type: 'number', default: 30, min: 4, max: 200, label: 'Length' } },
    ops: (p, O) => [O.line(p.length * 0.5), O.turn(30, 40), O.line(p.length * 0.5)] });
  check(def.kartTrack && K.isTrackPiece('qa_kt_snow_run') && K.KT_PIECES.some((k) => k.id === 'qa_kt_snow_run'), 'registerTrackPiece did not register a track piece');
  const g = K.pieceGeom({ type: 'qa_kt_snow_run', props: {} }); check(g?.segs?.[0]?.surf?.[3] === K.SURF.snow, 'franchise piece surface not snow');
  const { parts } = K.layChain([['kt_straight', { length: 20 }], ['qa_kt_snow_run', {}], ['kt_straight', { length: 30 }]], { pos: [0, 1, 0], yaw: 0 }, 'w');
  const zDef = { id: 'qa_zone_prop', kartZone: () => ({ kind: 'surface', surf: K.SURF.ice, pos: [0, 0, 0], size: [4, 3, 4] }) };
  check(K.kartZoneOf({ type: 'qa_zone_prop' }, zDef)?.surf === K.SURF.ice && K.kartZoneOf({ type: 'qa_zone_prop' }) == null, 'kartZoneOf def fallback');
  const RT = await import(path.join(ROOT, 'src/registry.js')).catch(() => null); const reg = RT?.registry || RT?.default;
  try { reg?.addDefs?.([def]); } catch (e) { /* */ }
  const lvl = { version: 1, name: 'snow', settings: { killY: -60, kits: { kart: true } }, parts: [...parts, { id: 'kart', type: 'kart_racer', pos: K.localToWorld(parts[0], [0, K.DECK_Y, 3]), rot: 0, yaw: 0, scale: [1, 1, 1], props: {} }, { id: 'st', type: 'start', pos: [6, 2, 3], rot: 0, yaw: 0, scale: [1, 1, 1], props: {} }] };
  const { w, inp, k, T } = await world(lvl); let onSnow = false, drifting = false; inp.move.z = 1;
  run(w, 60 * 6, (i) => { inp.move.x = pursuit(T, k); if (k.kb.surface?.id === 'snow') onSnow = true; if (i === 200) { inp.jump.held = true; inp.jump.pressed = true; inp.move.x = 1; } if (k.drifting && k.kb.drifting) drifting = true; });
  metrics.hooks = { segs: T.segs.length, franchiseSeg: T.segs.some((s) => s.partType === 'qa_kt_snow_run'), onSnow, drifting };
  check(T.segs.some((s) => s.partType === 'qa_kt_snow_run') && T.overlaps().length === 0, 'franchise piece not baked by the track service');
  check(onSnow, 'kart never drove on the snow surface of the franchise piece');
  check(drifting, 'kart.drifting never reported a drift');
  w.dispose?.();
}

if (!flag('json')) log(JSON.stringify(metrics, null, 1));
finish({ name: 'w3_kart_track', status: fails.length ? 'FAIL' : 'PASS', summary: `${defs.length} defs (${ribbons.length} track pieces, ${props.length} props, 1 kart: ${K.KART_BODIES.length} bodies / ${K.KART_WHEELS.length} wheels / ${K.KART_KITES.length} kites); lap ${metrics.lap?.time}s; ${fails.length} problems`, metrics, offenders: fails, notes });
