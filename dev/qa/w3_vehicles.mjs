// W3-01 Vehicles: headless checks for the vehicle class framework (src/systems/vehicles, src/parts/kit_vehicles.js).
//   roster     90 machines, 15 classes x 6, every def has a label, description, tagged class and props with tips
//   drive      every machine: get in, 2.5 s throttle + steer + hop, get out; no NaN / errors, sane speed, HUD state, re-mount
//   feel       one signature behaviour per class (drift boost, lean, handbrake yaw, strafe, planing, ballast dive, take-off,
//              collective climb + cyclic inertia, glide ratio, turret / torso follow the camera, rail lock, kick push, burner, thrust)
//   variety    per-class driving signatures (top speed, 0-to-10 time, turn rate) differ: no two classes alike
//   water      float / dive classes stay at the waterline on a deep sea; land machines dunk and pop home; walkers tread water
//   migrate    every legacy id in a `was` list builds the class entity (mesh kept) and drives
//   systems    garage class parts add traits + setGarage multiplies stats; rule verbs lock / unlock / repair / eject;
//              NPC driver (chase); kart duck API (aiControl, boost, freeze, respawnAt); thermal lift; service pad repair
//   showcase   Motor Meadow + the starter template build and run 3 s with no errors
// Usage: node dev/qa/w3_vehicles.mjs [--json] [--only=drive,feel]
import { finish, log, opt } from './lib.mjs';
import { mkWorld, P, flat, registry, quiet, THREE } from '../A/movement.lib.mjs';

await registry.ensureAll?.();
const veh = await import('../../src/systems/vehicles/index.js');
const kitV = await import('../../src/parts/kit_vehicles.js');
const { MIGRATED, allVehicles, getClass } = await import('../../src/systems/vehicles/registry.js');
const garage = await import('../../src/systems/garage.js');

const ONLY = (opt('only', '') || '').split(',').filter(Boolean);
const want = (s) => !ONLY.length || ONLY.includes(s);
const fin = (v) => !!v && Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z);
const tap = (s, k) => s.run(2, (f) => (f === 0 ? s.inp.press(k) : s.inp.release(k)));
const dispose = (w) => quiet(() => w.dispose());
const hs = (v) => Math.hypot(v.body.vel.x, v.body.vel.z);
const offenders = []; const metrics = {}; const sections = [];
const section = (name, fn) => {
  if (!want(name)) return; const t0 = Date.now(); const bad = []; let n = 0;
  try { n = fn(bad) || 0; } catch (e) { bad.push('section threw: ' + (e.stack || e).toString().slice(0, 300)); }
  const secs = ((Date.now() - t0) / 1000).toFixed(0); sections.push({ name, n, bad: bad.length }); metrics[name] = { checked: n, bad: bad.length, secs: +secs };
  log(`${bad.length ? 'FAIL' : 'PASS'} ${name}: ${n} checked, ${bad.length} bad (${secs} s)`); for (const b of bad) { log('   - ' + b); offenders.push(name + ': ' + b); }
};
const VDEFS = registry.allDefs().filter((d) => d.vehicleId);
// a world with one vehicle; the hero mounted on it (teleport next to it + Interact)
function ride(id, parts, at = [0, 0, 2.2], o = {}) {
  const s = mkWorld([...(parts || flat(400)), P(id, at, { yaw: o.yaw ?? 0, props: o.props || {} })], o.start || [0, 0.05, 0], 0, { silent: true, settings: o.settings });
  const e = s.w.entities.find((x) => x.part?.type === id); s.e = e;
  if (e && o.mount !== false) { s.run(o.settle ?? 10); s.p.teleport([e.pos.x, e.pos.y + 0.05, e.pos.z - 1.3], 0); s.run(3); tap(s, 'action'); s.run(3); }
  return s;
}
const CLASSES = ['kart', 'bike', 'buggy', 'hover', 'boat', 'sub', 'plane', 'heli', 'glider', 'tank', 'mech', 'rail', 'sled', 'airship', 'rocket'];

// ------------------------------------------------------------------ roster
section('roster', (bad) => {
  // the 90 built-in machines (6 per class); franchise vehicles (Wave 4 defineVehicle, ids <fr>_*) are extra and checked below too
  const core = allVehicles().filter((r) => r.id.startsWith('vh_'));
  const per = {}; for (const r of core) (per[r.class] ||= []).push(r.id);
  if (core.length !== 90) bad.push('expected 90 built-in vehicles, got ' + core.length);
  for (const c of CLASSES) { if (!getClass(c)) bad.push('class missing: ' + c); if ((per[c] || []).length !== 6) bad.push(`class ${c}: ${(per[c] || []).length} machines (want 6)`); }
  if (VDEFS.filter((d) => d.id.startsWith('vh_')).length !== 90) bad.push('built-in vehicle part defs: ' + VDEFS.length);
  for (const d of VDEFS) {
    if (d.category !== 'vehicles') bad.push(d.id + ': category ' + d.category);
    if (!d.label || !d.description || d.description.length < 30) bad.push(d.id + ': label / description');
    for (const [k, p] of Object.entries(d.props || {})) if (!p.tip) bad.push(d.id + ': prop ' + k + ' has no tip');
    const r = veh.getVehicle(d.id); if (!r?.traits || !r.stats?.top) bad.push(d.id + ': record');
  }
  for (const id of ['vh_thermal', 'vh_service_pad', 'vh_wind_sock', 'vh_supply_crate', 'vh_bolt', 'vh_shell', 'vh_mortar', 'vh_missile', 'vh_pea', 'vh_water', 'vh_cannonball', 'vh_fist']) if (!registry.getDef(id)) bad.push('missing part ' + id);
  metrics.counts = { vehicles: allVehicles().length, classes: CLASSES.length, migrated: MIGRATED.size, kitParts: kitV.default.length };
  return VDEFS.length;
});

// ------------------------------------------------------------------ drive (everything)
const SIG = {};
section('drive', (bad) => {
  let n = 0;
  for (const d of VDEFS) {
    const s = ride(d.id); const { p, inp, e } = s; n++;
    if (!e) { bad.push(d.id + ': no entity'); dispose(s.w); continue; }
    if (p.mounted !== e) { bad.push(d.id + ': cannot get in'); dispose(s.w); continue; }
    const p0 = e.pos.clone(); let maxV = 0, t10 = null, yawSum = 0, y0 = e.yaw, hudOk = true;
    s.run(150, (f) => { inp.move.z = 1; inp.move.x = 0; const v = hs(e); maxV = Math.max(maxV, v); if (t10 == null && v >= 10) t10 = f / 60; });
    s.run(60, (f) => { inp.move.z = 1; inp.move.x = 1; if (f === 0) y0 = e.yaw; });
    yawSum = Math.abs(((e.yaw - y0 + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
    tap(s, 'jump'); s.run(30, () => { inp.move.z = 1; inp.move.x = 0; }); inp.move.z = 0; s.run(20);
    try { const h = e.hudState(); if (!h || !Number.isFinite(h.speed) || !h.label || !Array.isArray(h.hints) || !h.hints.length) hudOk = false; } catch (er) { hudOk = false; }
    const moved = e.pos.distanceTo(p0);
    if (!fin(e.pos) || !fin(p.pos)) bad.push(d.id + ': NaN');
    if (moved < 1) bad.push(d.id + ': barely moved ' + moved.toFixed(2));
    if (maxV > Math.max(70, e.S.top * 1.8)) bad.push(d.id + ': speed blow-up ' + maxV.toFixed(1));
    if (!hudOk) bad.push(d.id + ': hudState');
    if (s.errs.length) bad.push(d.id + ': errors ' + s.errs[0].slice(0, 160));
    tap(s, 'action'); s.run(40); if (p.mounted) { s.run(40, () => { inp.action.held = true; }); inp.release('action'); s.run(5); }
    if (p.mounted) bad.push(d.id + ': cannot get out');
    else { s.run(60); const fy = e.yaw; p.teleport([e.pos.x - Math.sin(fy) * 1.2, e.pos.y + 0.05, e.pos.z - Math.cos(fy) * 1.2], fy); s.run(3); tap(s, 'action'); s.run(5); if (p.mounted !== e && e.downT <= 0 && (e.body.grounded || e.wet)) bad.push(d.id + ': cannot get back in'); }
    const cls = e.rec.class; (SIG[cls] ||= []).push({ id: d.id, maxV, t10: t10 ?? 9, turn: yawSum });
    dispose(s.w);
  }
  return n;
});

// ------------------------------------------------------------------ feel: one signature per class
const deep = () => [P('block', [0, -14, 0], { scale: [120, 1, 120] }), P('water_sea', [0, 0, 0])];
section('feel', (bad) => {
  let n = 0; const chk = (ok, msg) => { n++; if (!ok) bad.push(msg); };
  { // kart: hop + hold jump + steer at speed, release -> mini-turbo
    const s = ride('vh_sprocket'); const { inp, e } = s; s.run(120, () => { inp.move.z = 1; });
    s.inp.press('jump'); s.run(100, () => { inp.move.z = 1; inp.move.x = 1; }); const drifting = !!e.drift; s.inp.release('jump'); s.run(2);
    chk(drifting && e.boostT > 0, `kart drift -> mini-turbo (drift ${drifting}, boostT ${e.boostT.toFixed(2)})`); dispose(s.w);
  }
  { // bike: steering at speed leans the bike; wheelie (crouch + throttle) lifts the nose
    const s = ride('vh_dirt_hornet'); const { inp, e } = s; s.run(120, () => { inp.move.z = 1; }); s.run(20, () => { inp.move.z = 1; inp.move.x = 1; });
    const lean = Math.abs(e.lean || e.roll); s.run(30, () => { inp.move.x = 0; inp.move.z = 1; inp.crouch.held = true; }); const wheelie = e.wheelie || e.pitch < -0.1; inp.crouch.held = false;
    chk(lean > 0.12, 'bike leans into turns (' + lean.toFixed(2) + ')'); chk(!!wheelie, 'bike wheelie on crouch + throttle'); dispose(s.w);
  }
  { // buggy: handbrake (crouch held) turns harder than plain steering
    const yawAfter = (hb) => { const s = ride('vh_gravel_gremlin'); const { inp, e } = s; s.run(120, () => { inp.move.z = 1; }); const y0 = e.yaw; s.run(30, () => { inp.move.z = 1; inp.move.x = 1; inp.crouch.held = hb; }); inp.crouch.held = false; const d = Math.abs(e.yaw - y0); dispose(s.w); return d; };
    const a = yawAfter(false), b = yawAfter(true); chk(b > a * 1.15, `buggy handbrake pivots (${a.toFixed(2)} -> ${b.toFixed(2)} rad)`);
  }
  { // hover: Aim + steer = sideways thrust; it keeps drifting after you let go
    const s = ride('vh_hoverbike'); const { inp, e } = s; s.run(40, () => { inp.aim.held = true; inp.move.x = 1; }); inp.aim.held = false; inp.move.x = 0;
    const lat = Math.abs(-Math.cos(e.yaw) * e.body.vel.x + Math.sin(e.yaw) * e.body.vel.z); chk(lat > 2, 'hover strafes sideways (' + lat.toFixed(1) + ' m/s)');
    s.run(120, () => { inp.move.z = 1; }); inp.move.z = 0; s.run(30); chk(hs(e) > 4, 'hover glides on after throttle off (' + hs(e).toFixed(1) + ')'); dispose(s.w);
  }
  { // boat: fast on water, a crawl on land
    const s = ride('vh_motorboat', deep(), [0, 0.1, 4]); const { inp, e } = s; s.run(240, () => { inp.move.z = 1; }); const vw = hs(e); chk(vw > 8 && e.pos.y > -1, `boat planes on water (${vw.toFixed(1)} m/s, y ${e.pos.y.toFixed(2)})`); dispose(s.w);
    const t = ride('vh_motorboat'); t.run(120, () => { t.inp.move.z = 1; }); chk(hs(t.e) < 2.5, 'boat crawls on land (' + hs(t.e).toFixed(1) + ')'); dispose(t.w);
  }
  { // sub: crouch = ballast down, dives; jump surfaces
    const s = ride('vh_bathy_bulb', deep(), [0, 0.1, 4]); const { inp, e } = s; const y0 = e.pos.y; s.run(240, () => { inp.crouch.held = true; inp.move.z = 0.5; }); inp.crouch.held = false;
    chk(e.pos.y < y0 - 2.5, `sub dives (${y0.toFixed(1)} -> ${e.pos.y.toFixed(1)})`); const yd = e.pos.y; s.run(240, () => { inp.jump.held = true; }); inp.jump.held = false; chk(e.pos.y > yd + 1.5, 'sub surfaces on ballast up'); dispose(s.w);
  }
  { // plane: throttle up on the ground -> take-off; below stall speed it cannot climb
    const s = ride('vh_puddlejumper'); const { inp, e } = s; let top = 0; s.run(420, (f) => { inp.jump.held = true; inp.move.z = f > 200 && f < 240 ? -0.3 : 0; top = Math.max(top, e.pos.y); }); inp.jump.held = false;
    chk(top > 3, 'plane takes off (max alt ' + top.toFixed(1) + ', V ' + (e.V ?? 0).toFixed(1) + ')'); dispose(s.w);
    const t = ride('vh_comet_dart'); t.run(60, () => { t.inp.move.z = -1; }); chk(t.e.pos.y < 1.5, 'plane cannot climb from a standstill (stall)'); dispose(t.w);
  }
  { // heli: collective climbs; cyclic is acceleration, so speed carries on after the stick is centred
    const s = ride('vh_corps_chopper'); const { inp, e } = s; s.run(120, () => { inp.jump.held = true; }); inp.jump.held = false; chk(e.pos.y > 3, 'heli climbs on collective (' + e.pos.y.toFixed(1) + ')');
    s.run(90, () => { inp.move.z = 1; }); inp.move.z = 0; s.run(15); chk(hs(e) > 3, 'heli keeps momentum after cyclic release (' + hs(e).toFixed(1) + ')'); dispose(s.w);
  }
  { // glider: from 40 m it covers several times the height it loses
    const s = ride('vh_paper_glider', [...flat(400), P('block', [0, 38, 0], { scale: [3, 1, 3] })], [0, 40, 1], { start: [0, 40, -1] }); const { inp, e } = s;
    s.run(90, () => { inp.move.z = 1; inp.jump.held = !e.airT; }); inp.jump.held = false; const a = e.pos.clone(); s.run(240, () => { inp.move.z = 0; });
    const dh = a.y - e.pos.y, dx = Math.hypot(e.pos.x - a.x, e.pos.z - a.z); chk(dh > 0.5 && dx / dh > 2.5, `glider ratio ${(dx / Math.max(0.01, dh)).toFixed(1)}:1 (lost ${dh.toFixed(1)} m)`); dispose(s.w);
  }
  { // tank: turret follows the camera, hull does not
    const s = ride('vh_beam_tank'); const { e } = s; const hull0 = e.yaw; s.camYaw = Math.PI / 2; s.run(120); s.camYaw = 0;
    chk(Math.abs((e.turY ?? 0) - 0) > 0.6 && Math.abs(e.yaw - hull0) < 0.2, `tank turret follows the camera (turret ${(e.turY ?? 0).toFixed(2)}, hull ${e.yaw.toFixed(2)})`); dispose(s.w);
  }
  { // mech: torso follows the camera; jump jets lift
    const s = ride('vh_tall_order'); const { inp, e } = s; s.camYaw = -Math.PI / 2; s.run(90); chk(Math.abs(e.torso ?? 0) > 0.6, 'mech torso follows the camera (' + (e.torso ?? 0).toFixed(2) + ')'); s.camYaw = 0;
    s.run(40, () => { inp.jump.held = true; }); inp.jump.held = false; chk(e.pos.y > 1, 'mech jump jets (' + e.pos.y.toFixed(1) + ')'); dispose(s.w);
  }
  { // rail: stays on its rail while pumping and leaning
    const s = ride('vh_minecart', null, [0, 0, 2.2], { props: { railShape: 'wiggle', railLength: 40 } }); const { inp, e } = s; let off = 0;
    s.run(200, () => { inp.move.z = 1; inp.move.x = Math.sin(s.frame / 20); off = Math.max(off, e.path.nearest(e.pos).dist - e.hopY); });
    chk(off < 0.6 && Math.abs(e.vs) > 2, `rail cart locked to the rail (max off ${off.toFixed(2)}, v ${e.vs.toFixed(1)})`); dispose(s.w);
  }
  { // sled: a push on ice glides far; on rough ground it bleeds speed fast
    const glide = (ice) => { const s = ride('vh_toboggan', ice ? [...flat(400), P('ice_floor', [0, 0, 20], { scale: [8, 1, 20] })] : null); const { inp, e } = s; s.run(60, () => { inp.move.z = 1; }); inp.move.z = 0; s.run(90); const v = hs(e); dispose(s.w); return v; };
    const a = glide(true), b = glide(false); chk(a > b + 1, `sled glides on ice (${a.toFixed(1)} vs ${b.toFixed(1)} m/s)`);
  }
  { // airship: the burner lifts, with lag
    const s = ride('vh_driftbloom'); const { inp, e } = s; s.run(30, () => { inp.jump.held = true; }); const early = e.pos.y; s.run(360, () => { inp.jump.held = true; }); inp.jump.held = false;
    chk(e.pos.y > 2 && early < 0.5, `balloon burner lifts with lag (${early.toFixed(2)} -> ${e.pos.y.toFixed(1)})`); dispose(s.w);
  }
  { // rocket: finite burn
    const s = ride('vh_rocket_pod'); const { inp, e } = s; s.run(120, () => { inp.jump.held = true; }); chk(e.pos.y > 8, 'rocket pod thrust (' + e.pos.y.toFixed(1) + ')'); s.run(400, () => { inp.jump.held = true; });
    chk(e.burn <= 0.01, 'rocket burn runs out (' + (e.burn ?? 0).toFixed(2) + ')'); dispose(s.w);
  }
  return n;
});

// ------------------------------------------------------------------ variety: class signatures differ
section('variety', (bad) => {
  const sig = {};
  for (const c of CLASSES) { const L = SIG[c] || []; if (!L.length) continue; const avg = (k) => L.reduce((a, x) => a + x[k], 0) / L.length; sig[c] = [avg('maxV'), avg('t10'), avg('turn')]; }
  const keys = Object.keys(sig); let n = 0;
  for (let i = 0; i < keys.length; i++) for (let j = i + 1; j < keys.length; j++) {
    n++; const a = sig[keys[i]], b = sig[keys[j]];
    const d = Math.abs(a[0] - b[0]) / Math.max(1, a[0], b[0]) + Math.abs(a[1] - b[1]) / 9 + Math.abs(a[2] - b[2]) / Math.max(0.3, a[2], b[2]);
    if (d < 0.04) bad.push(`${keys[i]} and ${keys[j]} drive alike on the flat-ground test (${d.toFixed(3)})`);
  }
  metrics.signatures = Object.fromEntries(keys.map((k) => [k, sig[k].map((x) => +x.toFixed(2))]));
  // inside a class: no two machines identical
  for (const c of keys) { const L = SIG[c]; for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) { n++; const A = allVehicles().find((r) => r.id === L[i].id), B = allVehicles().find((r) => r.id === L[j].id); if (JSON.stringify(A.stats) === JSON.stringify(B.stats) && JSON.stringify(A.traits) === JSON.stringify(B.traits)) bad.push(`${L[i].id} and ${L[j].id}: same stats and traits`); } }
  return n;
});

// ------------------------------------------------------------------ water
section('water', (bad) => {
  let n = 0;
  for (const d of VDEFS) {
    const s = ride(d.id, deep(), [0, 0.1, 2.2], { mount: false, settle: 0, start: [0, 0.3, -3] }); const e = s.e; n++;
    s.run(90); const mode = e.waterMode, cls = e.rec.class;
    if (!fin(e.pos)) bad.push(d.id + ': NaN on water');
    else if (e.pos.y < -2.5 && !(cls === 'sub' && e.pos.y > -6)) bad.push(`${d.id} (${mode}): parked on the sea it sinks to ${e.pos.y.toFixed(1)}`);
    if (s.errs.length) bad.push(d.id + ': errors ' + s.errs[0].slice(0, 140));
    dispose(s.w);
  }
  return n;
});

// ------------------------------------------------------------------ migrate
section('migrate', (bad) => {
  let n = 0;
  for (const [old, vid] of MIGRATED) {
    const def = registry.getDef(old); if (!def || def.vehicleId || ['kart', 'hoverboard', 'boat', 'hang_glider', 'rocket_cart'].includes(old)) continue; // parts/vehicles.js ids: HOOKS3 request
    const s = ride(old); const e = s.e; n++;
    if (!e?.isClassVehicle) { bad.push(old + ': not on its class (' + vid + ')'); dispose(s.w); continue; }
    if (e.vid !== vid) bad.push(old + ': drives as ' + e.vid + ' not ' + vid);
    if (s.p.mounted !== e) bad.push(old + ': cannot get in');
    const p0 = e.pos.clone(); s.run(120, () => { s.inp.move.z = 1; s.inp.jump.held = e.isCraft; }); s.inp.jump.held = false;
    if (!fin(e.pos)) bad.push(old + ': NaN'); if (s.errs.length) bad.push(old + ': errors ' + s.errs[0].slice(0, 140));
    if (e.pos.distanceTo(p0) < 0.5 && !/boat|row|sloop|skiff|bulb|jet|wave|zipper/.test(old)) bad.push(old + ': does not move');
    dispose(s.w);
  }
  metrics.migratedChecked = n;
  return n;
});

// ------------------------------------------------------------------ systems
section('systems', (bad) => {
  let n = 0; const chk = (ok, msg) => { n++; if (!ok) bad.push(msg); };
  { // garage: class part row adds a handling trait; multipliers through setGarage
    const s = ride('vh_sprocket'); const e = s.e; const G = garage.ensureGarage ? garage.ensureGarage(s.w.ctx) : null;
    chk(garage.rideKind(e) === 'class', 'garage rideKind class');
    chk(Object.values(garage.CLASS_PARTS).some((p) => p.cls?.includes('kart') && p.trait === 'kite'), 'kart class parts listed');
    if (G) { s.run(5); const st = e._ga; chk(!!st, 'garage attaches to a class vehicle');
      if (st) { const top0 = e.S.top; G.applySetup?.(e, { ...st.setup, engine: 'turbo', part: 'kite_wing' }, false); s.run(3); chk(e.S.top > top0 * 1.1 || !G.applySetup, 'garage engine raises top speed (' + top0 + ' -> ' + e.S.top.toFixed(1) + ')'); chk(e.has('kite') || !G.applySetup, 'class part adds its trait'); } }
    dispose(s.w);
  }
  { // rule verbs
    const s = ride('vh_dune_hopper', null, undefined, { mount: false }); const e = s.e; s.run(5);
    e.onRuleAction('lock', {}, s.w.ctx); chk(!e.mountable, 'lock makes it unmountable'); e.onRuleAction('unlock', {}, s.w.ctx); chk(e.mountable, 'unlock');
    e.damage?.(2); const h = e.hp; e.onRuleAction('repair', {}, s.w.ctx); chk(e.hp > h || h === e.maxHull, 'repair'); dispose(s.w);
  }
  { // NPC driver: chase the hero
    const s = ride('vh_sprocket', null, [0, 0, 30], { mount: false, props: { driver: 'chase', aiSpeed: 0.8 } }); const e = s.e; const d0 = e.pos.distanceTo(s.p.pos); s.run(180);
    chk(e.pos.distanceTo(s.p.pos) < d0 - 8, `NPC chase driver closes in (${d0.toFixed(0)} -> ${e.pos.distanceTo(s.p.pos).toFixed(0)} m)`); dispose(s.w);
  }
  { // kart kit duck API
    const s = ride('vh_pennant_racer', null, undefined, { mount: false }); const e = s.e; e.aiControl = { steer: 0, throttle: 1, brake: 0 }; s.run(120); chk(e.speed > 8, 'aiControl drives (' + e.speed.toFixed(1) + ')');
    e.boost(1, 1); chk(e.boostT > 0.5, 'boost()'); e.freeze(true); s.run(10); chk(hs(e) < 0.5, 'freeze()'); e.freeze(false); e.respawnAt({ x: 5, y: 0, z: 5 }, 0); chk(Math.abs(e.pos.x - 5) < 0.01, 'respawnAt()');
    chk(e.topSpeed === e.S.top && e.isKart, 'isKart / topSpeed'); e.aiControl = null; dispose(s.w);
  }
  { // thermal lifts a glider; service pad repairs
    const s = ride('vh_hang_glider', [...flat(400), P('vh_thermal', [0, 0, 8], { props: { height: 40, strength: 10 } })], [0, 0, 2.2], { mount: false }); s.run(2);
    const up = s.e.env.lift(new THREE.Vector3(0, 10, 8)); chk(up > 5, 'thermal lift at its centre (' + up.toFixed(1) + ' m/s)'); dispose(s.w);
    const t = ride('vh_dune_hopper', [...flat(400), P('vh_service_pad', [0, 0, 2.2])], [0, 0.3, 2.2], { mount: false }); t.run(5); t.e.damage?.(2); t.e._padded = null; t.run(60); chk(t.e.hp === t.e.maxHull, 'service pad repairs (' + t.e.hp + '/' + t.e.maxHull + ')'); dispose(t.w);
  }
  return n;
});

// ------------------------------------------------------------------ showcase
section('showcase', (bad) => {
  let n = 0;
  for (const [name, lvl] of [['Motor Meadow', kitV.showcase()], ['starter', kitV.starterTemplate()]]) {
    n++; const unknown = lvl.parts.filter((p) => !registry.getDef(p.type)).map((p) => p.type); if (unknown.length) bad.push(name + ': unknown parts ' + [...new Set(unknown)].join(','));
    const s = mkWorld(lvl.parts.filter((p) => p.type !== 'start'), lvl.parts.find((p) => p.type === 'start')?.pos || [0, 1, 0], Math.PI, { silent: true, settings: lvl.settings });
    s.run(180); const vs = s.w.entities.filter((e) => e.isClassVehicle).length;
    if (s.errs.length) bad.push(name + ': errors ' + s.errs[0].slice(0, 160));
    if (vs < (name === 'starter' ? 3 : 40)) bad.push(name + ': only ' + vs + ' vehicles live');
    for (const e of s.w.entities.filter((x) => x.isClassVehicle)) if (!fin(e.pos) || e.pos.y < -5) bad.push(name + ': ' + e.vid + ' fell / NaN at ' + e.pos.y.toFixed(1));
    metrics[name === 'starter' ? 'starterVehicles' : 'showcaseVehicles'] = vs; dispose(s.w);
  }
  return n;
});

const bad = offenders.length, total = sections.reduce((a, s) => a + s.n, 0);
finish({ name: 'w3_vehicles', status: bad ? 'FAIL' : 'PASS', summary: `${total} checks in ${sections.length} sections, ${bad} bad (${allVehicles().length} vehicles, ${CLASSES.length} classes)`, metrics, offenders });
