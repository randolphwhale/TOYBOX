// W3-10 suit course (docs/design/mech_combat.md B8 test `suit.course`): one micro-course per power suit (all 24), each built
// from the kit_suits helper parts the suit needs, driven headless at 60 fps with scripted input. Every suit must: be picked up
// from its suit_<id> part, dress the hero (suit look pieces on the model), do its signature verb on its course, and come off
// on a hit like a classic power-up. Plus: wardrobe, stripper gate, pop-out on swap, keepOnCheckpoint, reserve slot, rules hooks.
// Run: node dev/qa/w3_suits.course.mjs [suitId]   (exit 1 on any failure)
import * as THREE from 'three';
const { registry } = await import('../../src/registry.js');
const { kit } = await import('../../src/gfx/meshkit.js');
const { World } = await import('../../src/play/World.js');
const { SUIT_IDS, SUITS } = await import('../../src/play/player/suits.js');
const ONLY = process.argv[2] && !process.argv[2].startsWith('-') ? process.argv[2] : null;
let fails = 0, passes = 0;
const ok = (c, name, info = '') => { if (c) passes++; else fails++; console.log(`  ${c ? 'PASS' : 'FAIL'} ${name}${info ? '  (' + info + ')' : ''}`); };
const f2 = (v) => (+v).toFixed(2);
let pid = 0;
const P = (type, pos, o = {}) => ({ id: 'q' + pid++, type, pos, rot: 0, yaw: o.yaw ?? 0, scale: o.scale ?? [1, 1, 1], props: o.props ?? {} });
const btn = () => ({ pressed: false, held: false, released: false });
const KEYS = ['jump', 'crouch', 'action', 'respawn', 'attack', 'aim', 'cast', 'swap', 'drop', 'whistle', 'tiptoe', 'trick', 'recentre', 'lookBack'];
function mkInput() {
  const i = { move: { x: 0, z: 0 }, moveTap: { x: 0, z: 0 }, spellSel: -1, spellCycle: 0, look: { x: 0, y: 0 }, zoom: 0, poll() {}, dispose() {} };
  for (const k of KEYS) i[k] = btn();
  i.clearEdges = () => { for (const k of KEYS) { i[k].pressed = false; i[k].released = false; } };
  i.press = (k) => { i[k].pressed = true; i[k].held = true; }; i.release = (k) => { i[k].held = false; i[k].released = true; };
  return i;
}
const quiet = (fn) => { const oe = console.error, ow = console.warn, ol = console.log; const errs = []; console.error = (...a) => errs.push(a.map((x) => x?.stack || String(x)).join(' ')); console.warn = () => {}; console.log = () => {}; try { return [fn(), errs]; } finally { console.error = oe; console.warn = ow; console.log = ol; } };
const flat = () => [P('block', [0, -1, 0], { scale: [30, 1, 30] })];
function world(parts, start = [0, 0.05, 0], ext = {}) {
  const level = { version: 1, name: 'suits', settings: { killY: -30 }, ext, parts: [P('start', start), ...parts] };
  const [w, errs] = quiet(() => new World(level, { scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), dom: null, registry, kit, sfx: { play() {}, setListener() {} }, particles: { burst() {} } }));
  const inp = mkInput(); w.input = inp; w.ctx.input = inp;
  const p = w.player; const log = []; const allErr = [...errs];
  for (const ev of ['playerMove', 'suitGained', 'suitLost', 'suitAction']) w.ctx.events?.on?.(ev, (e) => log.push(ev + ':' + (e?.name || e?.id || '') + (e?.reason ? ':' + e.reason : '')));
  const run = (frames, fn) => { for (let f = 0; f < frames; f++) { fn?.(f, p, inp); w.camera.yaw = 0; const [, e] = quiet(() => w.update(1 / 60)); allErr.push(...e); inp.clearEdges(); } };
  run(10);
  return { w, p, inp, run, log, errs: allErr };
}
const tap = (i, k, f, at, len = 2) => { if (f === at) i.press(k); else if (f === at + len) i.release(k); };
const has = (log, s) => log.some((l) => l.includes(s));

// pick the suit up from its part (walk into it), then run the course
function course(id, parts, fn, start) {
  const s = world([...flat(), P('suit_' + id, [0, 0, 2]), ...parts], start);
  s.run(40, (f, p, i) => { i.move.z = f < 22 ? 0.5 : 0; });
  const got = s.p.suit?.id === id;
  const look = s.p.model?._suitId === id && (s.p.model?._lookObjs?.length || 0) > 0;
  const r = { seen: new Set(), maxY: -99, maxZ: -99, minZ: 99 };
  const res = fn(s, r) || {};
  return { s, got, look, ...res };
}
const trace = (s, r, frames, fn) => s.run(frames, (f, p, i) => { fn?.(f, p, i); r.seen.add(p.state); r.maxY = Math.max(r.maxY, p.pos.y); r.maxZ = Math.max(r.maxZ, p.pos.z); r.minZ = Math.min(r.minZ, p.pos.z); });

const COURSES = {
  springtail: () => course('springtail', [], (s, r) => { trace(s, r, 160, (f, p, i) => { if (f === 0) i.press('crouch'); if (f === 90) { i.release('crouch'); i.press('jump'); } }); return { pass: r.maxY > 6.5, info: `coil apex ${f2(r.maxY)}` }; }),
  gecko: () => course('gecko', [P('block', [0, 0, 6], { scale: [4, 5, 0.5] })], (s, r) => { trace(s, r, 150, (f, p, i) => { i.move.z = 1; }); return { pass: r.seen.has('wallcrawl') && r.maxY > 3, info: `crawled to ${f2(r.maxY)}` }; }),
  drillmole: () => course('drillmole', [P('suit_soil_bed', [0, 0, 6], { scale: [2, 1, 2] })], (s, r) => { trace(s, r, 120, (f, p, i) => { i.move.z = p.pos.z < 6 ? 1 : 0; if (f === 50) i.press('crouch'); if (f === 70) i.release('crouch'); }); return { pass: r.seen.has('burrow'), info: `states ${[...r.seen].join(',')}` }; }),
  kite: () => course('kite', [P('block', [0, 6, 6], { scale: [2, 1, 2] })], (s, r) => { s.p.pos.set(0, 7.05, 6); trace(s, r, 200, (f, p, i) => { i.move.z = 1; if (f === 5) i.press('jump'); }); return { pass: r.seen.has('kite') && r.maxZ > 18, info: `reach ${f2(r.maxZ)}` }; }),
  anchor: () => course('anchor', [P('water', [0, 0, 10], { scale: [2, 2, 2] })], (s, r) => { trace(s, r, 90, (f, p, i) => { i.move.z = p.pos.z < 10 ? 1 : 0; }); return { pass: !r.seen.has('swim') && s.p.water && s.p.grounded, info: `states ${[...r.seen].join(',')}, in water ${!!s.p.water}` }; }),
  bubble: () => course('bubble', [], (s, r) => { trace(s, r, 120, (f, p, i) => { if (f === 0) i.press('jump'); }); return { pass: r.seen.has('bubble'), info: `states ${[...r.seen].join(',')}` }; }),
  ember: () => course('ember', [P('suit_ice_block', [0, 0, 22])], (s, r) => { let lit = false; trace(s, r, 240, (f, p, i) => { i.move.z = 1; if (p.suit?.data?.lit) lit = true; }); const ice = s.w.entities?.find?.((e) => e.part?.type === 'suit_ice_block') || [...(s.w.ctx.entities || [])].find((e) => e.part?.type === 'suit_ice_block'); return { pass: lit && ice && ice.melt !== 0, info: `ignited ${lit}, ice melt ${ice?.melt}` }; }),
  rime: () => course('rime', [P('block', [0, -4, 0], { scale: [30, 1, 30] }), P('water', [0, -3.5, 14], { scale: [6, 2.25, 6] }), P('block', [0, -2, 26], { scale: [6, 1, 4] })], (s, r) => { trace(s, r, 200, (f, p, i) => { i.move.z = 1; }); return { pass: !r.seen.has('swim') && s.p.pos.z > 22, info: `z ${f2(s.p.pos.z)}, swam ${r.seen.has('swim')}` }; }),
  sparkplug: () => course('sparkplug', [P('suit_wire', [0, 0, 6], { props: { length: 12, height: 2.2, sag: 0 } })], (s, r) => { trace(s, r, 120, (f, p, i) => { i.move.z = f < 40 ? 1 : 0; if (f === 14) i.press('jump'); }); return { pass: r.seen.has('spark'), info: `states ${[...r.seen].join(',')}` }; }),
  lodestone: () => course('lodestone', [P('suit_metal_panel', [0, 0, 6], { scale: [2, 2.5, 1] })], (s, r) => { trace(s, r, 150, (f, p, i) => { i.move.z = 1; }); return { pass: r.seen.has('wallcrawl') && r.maxY > 2, info: `states ${[...r.seen].join(',')}, top ${f2(r.maxY)}` }; }),
  umbra: () => course('umbra', [P('suit_shade_canopy', [1.5, 0, 5])], (s, r) => { trace(s, r, 90, (f, p, i) => { i.move.z = p.pos.z < 5 ? 1 : 0; if (f === 50) i.press('action'); if (f === 52) i.release('action'); }); return { pass: r.seen.has('shade') && s.p.unseen !== undefined, info: `states ${[...r.seen].join(',')}` }; }),
  foldling: () => course('foldling', [P('suit_slot_wall', [0, 0, 6])], (s, r) => { trace(s, r, 120, (f, p, i) => { i.move.z = 1; }); return { pass: s.p.pos.z > 8, info: `z ${f2(s.p.pos.z)} (slot wall at 6)` }; }),
  thimble: () => course('thimble', [P('suit_mouse_hole', [0, 0, 7]), P('suit_grow_dot', [0, 0, 10])], (s, r) => { const small0 = !!s.p.suit?.data?.small; trace(s, r, 240, (f, p, i) => { i.move.z = p.pos.z < 10 ? 0.6 : 0; if (f === 200) i.press('action'); if (f === 202) i.release('action'); }); const big = !s.p.suit?.data?.small; return { pass: small0 && s.p.pos.z > 8 && big, info: `starts small ${small0}, through the 0.7 m door to z ${f2(s.p.pos.z)}, grew back on the dot ${big}` }; }),
  stomper: () => course('stomper', [], (s, r) => { s.run(40); return { pass: s.p.scale > 1.8, info: `scale ${f2(s.p.scale)}` }; }),
  lasher: () => course('lasher', [P('suit_hook_ring', [0, 3, 8], { props: { hanging: true } })], (s, r) => { trace(s, r, 120, (f, p, i) => { i.move.z = 1; if (f === 0) i.press('jump'); if (f === 12) i.press('action'); if (f === 14) i.release('action'); if (f === 50) i.release('jump'); }); return { pass: r.seen.has('swing'), info: `states ${[...r.seen].join(',')}` }; }),
  fizzrocket: () => course('fizzrocket', [], (s, r) => { trace(s, r, 160, (f, p, i) => { if (f === 2) i.press('action'); if (f === 50) i.release('action'); i.jump.held = f > 40 && f < 80; }); return { pass: r.seen.has('rocket') && r.maxY > 6, info: `apex ${f2(r.maxY)}` }; }),
  ticktock: () => course('ticktock', [], (s, r) => { s.run(260, (f, p, i) => { i.move.z = f < 200 ? 1 : 0; }); const z0 = s.p.pos.z; s.run(20, (f, p, i) => tap(i, 'action', f, 2)); return { pass: s.p.pos.z < z0 - 5, info: `rewound ${f2(z0)} -> ${f2(s.p.pos.z)}` }; }),
  twinling: () => course('twinling', [P('suit_mirror_line', [3, 0, 4], { yaw: 90 })], (s, r) => { s.run(30); const twin = s.p.suitPropsOf('twin')[0]; const x0 = s.p.pos.x; s.run(20, (f, p, i) => tap(i, 'action', f, 2)); return { pass: !!twin && Math.abs(s.p.pos.x - x0) > 1, info: `twin ${!!twin}, swapped x ${f2(x0)} -> ${f2(s.p.pos.x)}` }; }),
  lilyhop: () => course('lilyhop', [P('water', [0, 0, 14], { scale: [3, 2, 4] })], (s, r) => { let maxSp = 0; trace(s, r, 240, (f, p, i) => { i.move.z = 1; if (p.state === 'swim') maxSp = Math.max(maxSp, p.hSpeed); }); return { pass: r.seen.has('swim') && maxSp > 7, info: `swim speed ${f2(maxSp)}` }; }),
  nimbus: () => course('nimbus', [], (s, r) => { let puffY = null; s.run(120, (f, p, i) => { if (f === 0) i.press('jump'); if (f === 24) i.press('action'); if (f === 25) i.release('action'); if (f > 60 && p.grounded && puffY === null && p.pos.y > 1) puffY = p.pos.y; }); return { pass: puffY > 1, info: `stood on a cloud at ${puffY === null ? '-' : f2(puffY)}` }; }),
  pillbug: () => course('pillbug', [], (s, r) => { trace(s, r, 120, (f, p, i) => { i.move.z = 1; tap(i, 'action', f, 10); }); return { pass: r.seen.has('curl') && s.p.hSpeed > 5, info: `speed ${f2(s.p.hSpeed)}` }; }),
  thornvine: () => course('thornvine', [P('suit_soil_bed', [0, 0, 7], { scale: [2, 1, 2] })], (s, r) => { s.run(90, (f, p, i) => { i.move.z = p.pos.z < 7 ? 1 : 0; if (f === 40) i.press('action'); if (f === 65) i.release('action'); }); const v = s.p.suitPropsOf('vine').length; return { pass: v > 0, info: `vines ${v}` }; }),
  echobell: () => course('echobell', [P('suit_phase_block', [0, 0, 6])], (s, r) => { s.run(20, (f, p, i) => tap(i, 'action', f, 2)); const ph = [...(s.w.ctx.entities || [])].find((e) => e.part?.type === 'suit_phase_block'); return { pass: ph && ph.solidT > 0 && ph.colliders.every((c) => c.enabled), info: `phase solid ${f2(ph?.solidT ?? -1)} s` }; }),
  orbit: () => course('orbit', [P('block', [0, 4, 0], { scale: [8, 1, 8] })], (s, r) => { trace(s, r, 120, (f, p, i) => tap(i, 'action', f, 4)); return { pass: r.seen.has('ceilwalk'), info: `states ${[...r.seen].join(',')}` }; }),
};

console.log('1. every suit: pick up, look, verb, lost on a hit');
// the 24 built-in suits (franchise suits from Wave 4 are covered by their franchise tests, dev/qa/w4_<fr>.mjs)
const { BUILTIN_SUIT_IDS } = await import('../../src/play/player/suitdefs.js');
const CORE_IDS = BUILTIN_SUIT_IDS; // W4-INT: built-ins = defined in suitdefs.js (franchise suits may lack a franchise tag)
for (const id of CORE_IDS) {
  if (ONLY && ONLY !== id) continue;
  const c = COURSES[id]; if (!c) { ok(false, id + ': has a course'); continue; }
  let res; try { res = c(); } catch (e) { ok(false, id, 'threw ' + (e?.stack || e).toString().slice(0, 300)); continue; }
  const { s, got, look, pass, info } = res;
  // a hit takes it off (unless the suit is immune right now: leave suit states first)
  s.p.iframes = 0; if (s.p.suit && s.p.suit.id === id) { s.p._suitExitState(); }
  const wore = !!s.p.suit; s.p.hurt(1, { from: new THREE.Vector3(s.p.pos.x, s.p.pos.y, s.p.pos.z + 1) });
  const lost = wore ? !s.p.suit : true;
  const errs = s.errs.filter((e) => !/unknown part type|THREE\./.test(e));
  ok(got && look && pass && lost && !errs.length, `${id.padEnd(10)} ${SUITS[id].label}`, `picked ${got}, look ${look}, ${info}, lost on hit ${lost}${errs.length ? ', errors: ' + errs[0].slice(0, 200) : ''}`);
}

if (!ONLY) {
  console.log('2. wardrobe, stripper, swap pop-out, reserve slot, checkpoint keep, rules hooks');
  { const s = world([...flat(), P('suit_wardrobe', [0, 0, 3], { yaw: 180, props: { suits: 'gecko, kite' } })]);
    s.run(40, (f, p, i) => { i.move.z = p.pos.z < 1.2 ? 0.4 : 0; tap(i, 'action', f, 30); }); const a = s.p.suit?.id;
    s.run(20, (f, p, i) => tap(i, 'action', f, 5)); const b = s.p.suit?.id;
    ok(a === 'gecko' && b === 'kite', 'Suit Wardrobe cycles its list', `first ${a}, then ${b}`); }
  { const s = world([...flat(), P('suit_stripper', [0, 0, 4])]); s.p.giveSuit('kite'); s.run(70, (f, p, i) => { i.move.z = 1; });
    ok(!s.p.suit && has(s.log, 'suitLost:kite:stripper'), 'Suit Stripper takes the suit off', `suit ${s.p.suit?.id || '-'}`); }
  { const s = world(flat()); s.p.giveSuit('gecko'); s.p.giveSuit('kite'); s.run(5);
    const pop = [...(s.w.ctx.entities || [])].find((e) => e.part?.type === 'suit_gecko' && e.temp > 0);
    ok(s.p.suit?.id === 'kite' && !!pop, 'one suit at a time: the old one pops out as a 6 s pickup', `wearing ${s.p.suit?.id}, pop-out ${!!pop}`); }
  { const s = world(flat(), [0, 0.05, 0], { suits: { reserveSlot: true } }); s.p.giveSuit('gecko'); s.p.giveSuit('kite');
    const r0 = s.p.suitReserve; s.run(10, (f, p, i) => tap(i, 'swap', f, 2));
    ok(r0 === 'gecko' && s.p.suit?.id === 'gecko' && s.p.suitReserve === 'kite', 'reserve slot: Swap trades worn and reserve suits', `reserve ${r0}, now ${s.p.suit?.id}/${s.p.suitReserve}`); }
  { const s = world(flat(), [0, 0.05, 0], { suits: { keepOnCheckpoint: true } }); s.p.giveSuit('pillbug'); s.p.kill('fall'); s.run(140);
    ok(!s.p.dead && s.p.suit?.id === 'pillbug', 'keepOnCheckpoint: the suit comes back after a respawn', `suit ${s.p.suit?.id || '-'}`); }
  { const s = world(flat(), [0, 0.05, 0], { suits: { hitsToLose: 0 } }); s.p.giveSuit('springtail'); const hurts = []; s.w.ctx.events.on('playerHurt', (e) => hurts.push(e.amount)); s.p.hurt(1, { from: new THREE.Vector3(0, 0, 1) });
    ok(s.p.suit?.id === 'springtail' && hurts[0] === 1, 'hitsToLose 0 (never): hits cost hearts, the suit stays', `suit ${s.p.suit?.id}, hurt ${hurts.join(',')}`); }
  { const s = world(flat(), [0, 0.05, 0], { suits: { duration: 1 } }); s.p.giveSuit('springtail'); s.run(80);
    ok(!s.p.suit && has(s.log, 'suitLost:springtail:time'), 'duration: a timed suit wears off', `suit ${s.p.suit?.id || '-'}`); }
  { const s = world(flat()); const fired = []; const R = s.w.ctx.rules; const orig = R?.fire?.bind(R); if (R) R.fire = (n, d) => { fired.push(n); return orig?.(n, d); };
    s.p.giveSuit('echobell'); s.run(10, (f, p, i) => tap(i, 'action', f, 2)); s.p.takeSuit('rule');
    const pw = s.p.powerups.length; s.p.givePowerup('suit_kite'); const viaPower = s.p.suit?.id;
    ok(fired.includes('suitGained') && fired.includes('suitAction') && fired.includes('suitLost') && viaPower === 'kite' && pw === 0, 'rules hooks: suitGained / suitAction / suitLost fire, rule items power:suit_<id> give suits', `fired ${[...new Set(fired)].join(',')}, via power ${viaPower}`); }
  { // every helper part builds and runs with every suit worn for a moment (no errors)
    const helpers = ['suit_soil_bed', 'suit_metal_panel', 'suit_wire', 'suit_hook_ring', 'suit_cling_ceiling', 'suit_shade_canopy', 'suit_lamp', 'suit_slot_wall', 'suit_grow_dot', 'suit_mouse_hole', 'suit_glass_pane', 'suit_phase_block', 'suit_ice_block', 'suit_torch', 'suit_mirror_line', 'suit_bramble'];
    const s = world([...flat(), ...helpers.map((h, i) => P(h, [((i % 4) - 1.5) * 6, 0, 6 + Math.floor(i / 4) * 6]))]);
    for (const id of SUIT_IDS) { s.p.giveSuit(id); s.run(12, (f, p, i) => { i.move.z = 1; tap(i, 'action', f, 3); tap(i, 'jump', f, 6); }); }
    const errs = s.errs.filter((e) => !/unknown part type/.test(e));
    ok(!errs.length, 'helper parts x 24 suits run clean', errs[0]?.slice(0, 300) || `${helpers.length} helpers`); }
}
console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
