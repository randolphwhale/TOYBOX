// Running, punching, the two mouse buttons, spell selection and saved-control migration, on a real World driven by the real Input
// (simulated keys and mouse buttons).   node dev/qa/successor/run_punch.test.mjs [--v]
import * as THREE from 'three';
const store = new Map();
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => { store.set(k, String(v)); }, removeItem: (k) => store.delete(k) };
const { registry } = await import('../../../src/registry.js');
const { kit } = await import('../../../src/gfx/meshkit.js');
const { World } = await import('../../../src/play/World.js');
const { Input } = await import('../../../src/play/Input.js');
const { createBindings } = await import('../../../src/input/Bindings.js');
const { MOVE_NAMES, REQUIREMENTS } = await import('../../../src/play/player/states.js');
const { MOVE_INFO } = await import('../../../src/editor/LevelSettings.js').catch(() => ({ MOVE_INFO: null }));

const V = process.argv.includes('--v'), DT = 1 / 60;
let pass = 0, fail = 0;
const ok = (c, name, info = '') => { c ? pass++ : fail++; if (!c || V) console.log(`  ${c ? 'PASS' : 'FAIL'} ${name}${info !== '' ? `  (${info})` : ''}`); };
const f2 = (v) => (+v).toFixed(2);
const quiet = (fn) => { const e = console.error, w = console.warn, i = console.info, errs = []; console.error = (...a) => errs.push(a.map(String).join(' ')); console.warn = console.info = () => {}; try { return [fn(), errs]; } finally { console.error = e; console.warn = w; console.info = i; } };
let n = 0;
const P = (type, pos, props = {}, scale = [1, 1, 1]) => ({ id: 'r' + n++, type, pos, rot: 0, yaw: 0, scale, props });
function stage(parts = [], { moves, settings = {}, opts = {} } = {}) {
  const level = { version: 1, name: 'run', settings: { killY: -30, ...settings }, ext: moves ? { player: { moves } } : {}, parts: [P('start', [0, 0.1, 0]), P('block', [0, -1, 0], {}, [60, 1, 60]), ...parts] };
  const bursts = [];
  const [w, e0] = quiet(() => new World(level, { scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), dom: null, registry, kit, sfx: { play() {}, setListener() {} }, particles: { burst: (k, pos, o) => bursts.push([k, o]) } }));
  const i = new Input(null, { bindings: createBindings({ v: 3, opts, binds: { foot: { run: { a: 'KeyC' } } } }) }); i.testPointerLock = true; w.input = i; w.ctx.input = i; i.player = w.player;
  const p = w.player, S = { w, i, p, ctx: w.ctx, bursts, errs: [...e0], moves: [] };
  w.ctx.events.on('playerMove', (m) => S.moves.push(m.name));
  S.run = (frames, fn) => { for (let f = 0; f < frames; f++) { fn?.(f); w.camera.yaw = 0; const [, e] = quiet(() => w.update(DT)); S.errs.push(...e); } return S; };
  S.key = (c, d = true) => i.simulateKey(c, d); S.mouse = (b, d = true) => i.simulateMouse(b, d);
  S.tap = (c) => { S.key(c); S.run(2); S.key(c, false); }; S.click = (b, k = 2) => { S.mouse(b); S.run(k); S.mouse(b, false); };
  S.run(30); S.moves.length = 0; bursts.length = 0;
  return S;
}
const clean = (S, name) => ok(!S.errs.length, name + ': no errors', S.errs[0]?.slice(0, 200) ?? '');

// ------------------------------------------------------------------------------------------------ running
{
  const S = stage(), { p } = S;
  S.key('KeyW'); S.run(60); ok(Math.abs(p.hSpeed - 8.5) < 0.05 && !p.sprinting, 'walk speed is unchanged', f2(p.hSpeed)); ok(!S.moves.includes('run'), 'walking gives no run puff');
  S.key('KeyC'); S.run(1); ok(p.sprinting && S.bursts.some(([k]) => k === 'smoke'), 'a run key starts the run with a puff');
  let f = 0; while (p.hSpeed < 11.8 && f++ < 60) S.run(1); ok(Math.abs(p._t.sprintSpeed - 11.9) < 0.01 && f < 20, 'reaches run speed quickly', f + ' frames'); ok(p.state === 'run', 'state stays run');
  const before = S.bursts.filter(([k]) => k === 'smoke').length; S.run(60); ok(S.bursts.filter(([k]) => k === 'smoke').length === before, 'one puff per run');
  // turning keeps most of the speed
  S.key('KeyW', false); S.key('KeyD'); let lo = 99; S.run(30, () => { lo = Math.min(lo, p.hSpeed); }); ok(lo > 9.5 && p.state !== 'skid', 'a 90 degree turn at a run keeps its speed', f2(lo));
  S.run(20);
  S.key('KeyD', false); S.key('KeyA'); S.run(2); ok(p.state === 'skid' && p.skidHard && !p.sprinting, 'turning right round skids hard', p.state);
  let sk = 0; while (p.state === 'skid' && sk++ < 60) S.run(1); S.run(25); ok(sk >= 8 && sk < 26 && p.sprinting && p.hSpeed > 11, 'and the run picks up again', `${sk} frames, ${f2(p.hSpeed)}`);
  S.key('KeyC', false); S.run(2); ok(!p.sprinting && p.hSpeed > 10.5, 'letting go eases down', f2(p.hSpeed)); S.run(30); ok(Math.abs(p.hSpeed - 8.5) < 0.05, 'to a walk', f2(p.hSpeed));
  S.key('KeyA', false); S.run(30); ok(p.hSpeed < 0.05, 'stops'); clean(S, 'running');
}
{ // jumps
  const jump = (run) => { const S = stage(); S.key('KeyW'); if (run) S.key('KeyC'); S.run(50); const z0 = S.p.pos.z, x0 = S.p.pos.x; S.key('Space'); let top = 0; S.run(1); while (!S.p.grounded) { S.run(1); top = Math.max(top, S.p.pos.y); } return { d: Math.hypot(S.p.pos.z - z0, S.p.pos.x - x0), top, S }; };
  const a = jump(false), b = jump(true);
  ok(b.d > a.d * 1.3 && b.d < a.d * 1.5, 'a jump from a run goes further', `${f2(a.d)} m, ${f2(b.d)} m`); ok(Math.abs(a.top - b.top) < 0.02, 'but not higher', `${f2(a.top)} ${f2(b.top)}`); ok(b.S.p.sprinting, 'the run carries on after landing');
  const S = stage([], { moves: { run: false } }); S.key('KeyC'); S.key('KeyW'); S.run(60); ok(Math.abs(S.p.hSpeed - 8.5) < 0.05, 'run can be taken away', f2(S.p.hSpeed));
}
{ // double tap: the way to run
  const S = stage(), { p, i } = S, dbl = (s, k, a = 5, b = 6) => { s.key(k); s.run(a); s.key(k, false); s.run(b); s.key(k); };
  dbl(S, 'KeyW'); S.run(30); ok(p.sprinting, 'double tap runs'); S.key('KeyD'); S.key('KeyW', false); S.run(20); ok(p.sprinting, 'and keeps running through turns');
  S.key('KeyD', false); S.run(3); S.key('KeyA'); S.run(40); ok(p.sprinting, 'turning round with a gap between the keys keeps the run');
  S.key('Space'); S.run(4); S.key('Space', false); S.run(60); ok(p.sprinting && p.grounded, 'so does a jump');
  S.key('ShiftLeft'); S.run(6); ok(!p.sprinting && i.crouch.held, 'Shift crouches out of the run'); S.key('ShiftLeft', false); S.run(50); ok(p.sprinting, 'and the run goes on after it', p.state);
  S.key('KeyA', false); S.run(40); S.key('KeyW'); S.run(30); ok(!p.sprinting && !i.run.held, 'until Lad stands still');
  S.key('KeyW', false); S.run(4); dbl(S, 'KeyW'); S.run(20); ok(p.sprinting, 'tapping twice while already walking runs too'); S.key('KeyW', false); S.run(40);
  S.key('KeyW'); S.run(40); dbl(S, 'KeyD', 4, 4); S.run(20); ok(!p.sprinting, 'steering with two taps to the side while walking forward does not'); S.key('KeyW', false); S.key('KeyD', false); S.run(40);
  S.key('KeyW'); S.run(1); S.key('KeyD'); S.run(4); S.key('KeyW', false); S.key('KeyD', false); S.run(6); S.key('KeyD'); S.run(1); S.key('KeyW'); S.run(30); ok(p.sprinting, 'two keys tapped twice together run diagonally'); S.key('KeyW', false); S.key('KeyD', false); S.run(40);
  S.moves.length = 0; for (let k = 0; k < 6; k++) { S.key('KeyW'); S.run(3); S.key('KeyW', false); S.run(6); } S.run(20); ok(!S.moves.includes('run'), 'a string of quick nudges never starts a run');
  for (const [l, r] of [['KeyA', 'KeyD'], ['KeyW', 'KeyS']]) { S.moves.length = 0; for (let k = 0; k < 3; k++) for (const c of [l, r]) { S.key(c); S.run(4); S.key(c, false); S.run(2); } S.key(l); S.run(40); ok(!S.moves.includes('run') && !p.sprinting, `dodging ${l === 'KeyA' ? 'left and right' : 'forward and back'} only walks`); S.key(l, false); S.run(40); }
  S.key('KeyW'); S.run(5); S.key('KeyW', false); S.run(20); S.key('KeyW'); S.run(30); ok(!p.sprinting, 'two slow taps only walk'); S.key('KeyW', false); S.run(40); clean(S, 'double tap');
  const T = stage([], { opts: { doubleTapRun: false } }); dbl(T, 'KeyW'); T.run(20); ok(!T.p.sprinting, 'the option turns it off'); T.key('KeyC'); T.run(10); ok(T.p.sprinting, 'without losing a run key');
  const M = stage([], { moves: { run: false } }); dbl(M, 'KeyW'); M.run(30); ok(!M.p.sprinting, 'the maker can take running away');
  const C = createBindings(); ok(!C.codesFor('run').length && !C.actionsFor('Tab').length && C.codesFor('crouch').join() === 'ShiftLeft', 'by default Shift crouches, Run has no key and Tab does nothing');
  const G = stage([], { opts: { runToggle: true } }); G.key('KeyW'); G.run(10); G.tap('KeyC'); G.run(20); ok(G.p.sprinting, 'run toggle'); G.tap('KeyC'); G.run(5); ok(!G.p.sprinting, 'run toggle off');
}
// ------------------------------------------------------------------------------------------------ punches
{
  const S = stage(), { p } = S; const seen = [];
  S.run(70, (f) => { if (f % 16 === 0 && f < 40) S.mouse(2); if (f % 16 === 3) S.mouse(2, false); if (p.punch && seen.at(-1) !== p.punch.n) seen.push(p.punch.n); });
  ok(seen.slice(0, 3).join() === '1,2,3', 'left, right, left hook', seen.join()); ok(!S.moves.includes('spin'), 'right button never spins empty-handed');
  S.run(40); seen.length = 0; S.click(2); S.run(1); ok(p.punch?.n === 1, 'a pause starts again at the left'); S.run(60); ok(!p.punch, 'the punch ends'); clean(S, 'punching');
  S.moves.length = 0; S.click(0); ok(p.state === 'spin', 'left button spins', p.state); S.run(40);
  S.moves.length = 0; S.click(2); S.run(7); S.click(0); S.run(12); ok(S.moves.includes('spin'), 'a spin can follow a punch', S.moves.join()); S.run(14); S.click(2); S.run(8); ok(p.punch?.n === 2, 'and the combo carries on after it', p.punch?.n);
}
{ // targets, air, toggles
  const S = stage([P('enemy_walker', [0, 0, 1.6], { behavior: 'stand', speed: 0 })]); const foe = S.w.entities.find((e) => e.isActor && !e.isPlayer);
  let hits = []; if (foe) { const o = foe.onHit; foe.onHit = function (h, c) { hits.push(h); return o.call(this, h, c); }; }
  S.p.yaw = 0; S.click(2); S.run(12); ok(foe && hits.length === 1 && hits[0].kind === 'blunt' && hits[0].punch === 1 && hits[0].damage === 1, 'a punch lands once on a foe in front', JSON.stringify(hits.map((h) => [h.kind, h.damage, h.punch])));
  { const U = stage([P('enemy_walker', [0, 0, 1.2], { behavior: 'stand', speed: 0, hp: 9 })]), e = U.w.entities.find((x) => x.isActor && !x.isPlayer); const got = []; const o = e.onHit; e.onHit = function (h, c) { got.push([h.punch, h.launch]); return o.call(this, { ...h, damage: 0.01 }, c); };
    U.p.yaw = 0; let top = 0; for (let k = 0; k < 3; k++) { U.click(2); U.run(14, () => { top = Math.max(top, e.pos.y); if (V) console.log(k, U.p.punch?.n, f2(U.p.punch?.t || 0), 'lad', f2(U.p.pos.z), 'foe', f2(e.pos.z), f2(e.pos.y), 'stop', f2(e.stopT || 0), 'inv', e.invT, e.invuln, e.iframes, U.p.yaw.toFixed(2)); }); } U.run(40, () => { top = Math.max(top, e.pos.y); });
    ok(got.map((g) => g[0]).join() === '1,2,3' && got[2][1] > 5 && top > 0.5, 'left, right and upper hook all land, and the third lifts the foe', JSON.stringify(got) + ' rose ' + f2(top) + ' m'); }
  const far = stage([P('enemy_walker', [0, 0, 3.4], { behavior: 'stand', speed: 0 })]); const f2e = far.w.entities.find((e) => e.isActor && !e.isPlayer); let k = 0; if (f2e) { const o = f2e.onHit; f2e.onHit = function (h, c) { k++; return o.call(this, h, c); }; f2e.speed = 0; }
  far.p.yaw = 0; far.click(2); far.run(10); ok(k === 0, 'it does not land from three metres');
  const jumpFar = (punch) => { const A = stage(); A.key('KeyW'); A.run(40); const z = A.p.pos.z; A.key('Space'); A.run(6); if (punch) A.click(2); A.run(1); while (!A.p.grounded) A.run(1); return [A.p.pos.z - z, A]; };
  const [d0] = jumpFar(false), [d1, A] = jumpFar(true); ok(A.moves.includes('airPunch') && Math.abs(d0 - d1) < 0.15, 'an air punch adds no distance', `${f2(d0)} ${f2(d1)}`);
  const off = stage([], { moves: { punch: false } }); off.click(2); off.run(2); ok(!off.p.punch && off.p.state === 'spin', 'with punches off, attack spins', off.p.state);
  const one = stage([], { moves: { punchCombo: false } }); let top = 0; one.run(90, (f) => { if (f % 16 === 0) one.mouse(2); if (f % 16 === 3) one.mouse(2, false); top = Math.max(top, one.p.punch?.n || 0); }); ok(top === 1, 'without the combo only the left punches', top);
}
// ------------------------------------------------------------------------------------------------ the spin's two swipes
{ // they hardly turn once they are drawn: turning with him they jumped so far each frame that they looked like four or six (w: "multiplied")
  for (const air of [false, true]) { const S = stage(); if (air) { S.key('Space'); S.run(12); } const sw = S.p.model.lad.swoosh; S.mouse(0); let last = null, most = 0, total = 0, seen = 0;
    S.run(40, (f) => { if (f === 2) S.mouse(0, false); if (!(sw.k > 0) || !sw.mesh.visible) return; const a = Math.atan2(sw.pos[0], sw.pos[2]); if (last !== null) { const d = Math.abs(Math.atan2(Math.sin(a - last), Math.cos(a - last))); most = Math.max(most, d); total += d; } last = a; seen++; });
    ok(seen > 8 && most < 0.72 && total < 4.6, (air ? 'air' : 'ground') + ' spin: its swipes go round once at most, in small steps', `${seen} frames, step ${f2(most)}, all ${f2(total)}`); ok(!sw.mesh.visible, 'and are gone afterwards'); clean(S, 'swipes'); }
}
// ------------------------------------------------------------------------------------------------ weapon + spin
{
  const S = stage(), { p, ctx } = S; ctx.equipment.give('wooden_sword'); S.run(5);
  S.click(2); S.run(1); ok(p.loadout.swing && !p.punch, 'right button swings the weapon');
  S.click(0); S.run(14); ok(S.moves.includes('spin') && p.isSpinning, 'left button spins with a weapon in hand', S.moves.join()); const c = p.loadout.comboI;
  S.mouse(2); S.run(1); S.mouse(2, false); let sp = 0; while (p.isSpinning && sp++ < 30) S.run(1); S.run(2); ok(p.loadout.swing, 'attack during the spin follows with a swing', sp); ok(p.loadout.swing?.i === c && c > 0, 'which is the next step of the combo', `${p.loadout.swing?.i} ${c}`);
  const N = stage([], { moves: { weaponSpin: false } }); N.ctx.equipment.give('wooden_sword'); N.run(5); N.click(0); N.run(4); ok(!N.moves.includes('spin'), 'spinning with a weapon can be taken away'); clean(S, 'weapon and spin');
}
// ------------------------------------------------------------------------------------------------ spells
{
  const S = stage(), { ctx } = S, D = ctx.spells; const casts = []; ctx.events.on('spell', (e) => { if (e.cast) casts.push(e.cast); });
  D.add('fireball'); D.add('spring_leap'); ctx.equipment.give('wooden_sword'); S.run(5);
  S.tap('Digit1'); S.run(3); ok(D.armed && D.selected === 0 && !casts.length, 'a number key selects without casting');
  S.click(2); S.run(4); ok(casts.join() === 'fireball' && !S.p.loadout.swing, 'the right button then casts instead of swinging', casts.join()); ok(D.armed, 'and the spell stays selected');
  S.click(0); S.run(2); ok(S.p.isSpinning, 'the left button still spins'); S.run(40);
  S.tap('Digit2'); S.run(2); ok(D.armed && D.selected === 1, 'another number switches'); S.tap('Digit2'); S.run(2); ok(!D.armed, 'the same number puts it away');
  casts.length = 0; S.click(2); S.run(3); ok(S.p.loadout.swing && !casts.length, 'attack is the weapon again');
  S.run(60); S.tap('BracketRight'); S.run(2); ok(D.armed && D.selected === 0, 'cycling arms the first card'); S.tap('BracketRight'); S.run(2); S.tap('BracketRight'); S.run(2); ok(!D.armed, 'and ends with none');
  S.key('KeyF'); S.run(2); S.key('KeyF', false); S.run(3); ok(casts.length === 1, 'F still casts the marked card', casts.join()); clean(S, 'spells');
  { // aiming for a spell: the crosshair is up for nothing else, so attack casts the marked card without a number key first
    const aimed = (setup, { sameFrame = false, opts } = {}) => {
      const A = stage([], { opts }), got = []; A.ctx.events.on('spell', (e) => { if (e.cast) got.push(e.cast); }); setup(A); A.run(5); A.moves.length = 0;
      A.mouse(1); if (!sameFrame) A.run(15); A.click(2); let shots = 0; A.run(12, () => { shots = Math.max(shots, A.ctx.projectiles?.length || 0); }); return { A, got: got.join(), shots };
    };
    const a = aimed((s) => s.ctx.spells.add('fireball')); ok(a.got === 'fireball' && a.shots === 1 && !a.A.ctx.spells.armed, 'aim and attack shoots a spell nobody selected', `${a.got} ${a.shots}`);
    a.A.mouse(1, false); a.A.run(40); a.A.moves.length = 0; a.A.click(2); a.A.run(3); ok(a.got === 'fireball' && a.A.moves.includes('punch'), 'and attack is a punch again afterwards', a.A.moves.join()); clean(a.A, 'aimed spell');
    const b = aimed((s) => s.ctx.spells.add('fireball'), { sameFrame: true }); ok(b.got === 'fireball', 'also when both buttons go down together', b.got);
    const g = aimed((s) => s.ctx.spells.add('fireball'), { opts: { aimMode: 'toggle' } }); ok(g.got === 'fireball', 'also with aim as a switch', g.got);
    const c = aimed((s) => { s.ctx.spells.add('fireball'); s.ctx.equipment.give('wooden_sword'); }); ok(c.got === 'fireball' && !c.A.p.loadout.swing, 'also with a sword, which cannot be aimed', c.got);
    const d = aimed((s) => { s.ctx.spells.add('fireball'); s.ctx.equipment.give('base_toy_blaster'); }); ok(!d.got && d.shots > 0, 'a blaster still shoots itself', `${d.got} ${d.shots}`);
    const e = aimed(() => {}); ok(!e.got && e.A.moves.includes('punch'), 'without a spell, attack is still the punch', e.A.moves.join());
    const { allSpells } = await import('../../../src/systems/api.js'), dead = [];
    for (const r of allSpells()) { const x = stage(); let heard = false; x.ctx.events.on('spell', (ev) => { if (ev.cast || ev.fail) heard = true; }); if (!x.ctx.spells.add(r.id)) continue; x.mouse(1); x.run(4); x.click(2); x.run(3); if (!heard) dead.push(r.id); }
    ok(allSpells().length > 100 && !dead.length, 'every spell answers aim and attack, by casting or by saying why not', dead.join() || allSpells().length);
  }
  const O = stage(); O.ctx.spells.add('fireball'); let over = 0; O.ctx.events.on('spell', (e) => { if (e.overcast) over++; }); O.tap('Digit1'); O.run(2); O.mouse(2); O.run(75); O.mouse(2, false); O.run(3); ok(over === 1, 'holding attack overcasts', over);
}
// ------------------------------------------------------------------------------------------------ the step of a punch stops at a ledge, as tiptoe does
{
  const V3 = THREE.Vector3, top = () => [P('block', [0, 3, 0], {}, [3, 1, 3])];
  const edge = (S, y) => { let z = 0; while (S.w.ctx.world.groundAt(0, z, y + 0.3, 0.6)?.y > y - 0.3) z += 0.01; return z; };
  const put = (S, z, y) => { const { p } = S; p.teleport(new V3(0, y + 0.02, z)); p.yaw = 0; p.vel.set(0, 0, 0); S.run(10); p.yaw = 0; };
  const Y = 4, S0 = stage(top()); put(S0, 0, Y); const y = S0.p.pos.y, e = edge(S0, y); ok(y > 1 && e > 0.5 && e < 9, 'the test ledge is there', `${f2(y)} ${f2(e)}`);
  let fell = 0, min = 9, steps = 0; for (const gap of [0.02, 0.1, 0.2, 0.35, 0.5, 0.8, 1.2]) { const S = stage(top()), { p } = S; put(S, e - gap, y); const z0 = p.pos.z; for (let k = 0; k < 9; k++) { S.click(2); S.run(8); } S.run(30); if (!p.grounded || p.pos.y < y - 0.05) fell++; min = Math.min(min, e - p.pos.z); if (p.pos.z - z0 > 0.05) steps++; }
  ok(!fell && min > 0, 'nine punches at a ledge never carry him off it', `fell ${fell}, closest ${f2(min)} m`); ok(steps >= 4, 'and he still steps in where there is room', steps);
  const F = stage([...top(), P('block', [0, 3, 2 * e + 0.9], {}, [3, 1, 3]), P('enemy_walker', [0, y, e + 1.0], { behavior: 'stand', speed: 0, hp: 50 })]); put(F, e - 0.3, y); for (let k = 0; k < 6; k++) { F.click(2); F.run(8); } F.run(20); ok(F.p.grounded && F.p.pos.y > y - 0.05 && F.p.pos.z < e, 'nor does the longer step towards a foe across a gap', `${f2(F.p.pos.z)} of ${f2(e)}`);
  const R = stage(top()); put(R, e - 2.2, y); R.key('KeyW'); R.w.camera.yaw = 0; R.p.vel.z = 8.5; R.run(6); R.click(2); R.run(40); ok(R.p.pos.z > e || R.p.pos.y < y - 0.1, 'running off by himself still works while punching', `${f2(R.p.pos.z)}`);
  const L = stage([P('block', [0, 0.4 - 1, 0], {}, [3, 1, 3])]), ly = L.p.pos.y; if (ly > 0.2 && ly < 0.6) { put(L, edge(L, ly) - 0.1, ly); for (let k = 0; k < 6; k++) { L.click(2); L.run(8); } L.run(20); ok(L.p.pos.y < ly - 0.1, 'a low step down does not stop him', f2(L.p.pos.y)); } else ok(false, 'the low step is there', f2(ly));
  clean(S0, 'ledges');
}
// ------------------------------------------------------------------------------------------------ recordings, saved controls, names
{
  const S = stage(); S.ctx.spells.add('fireball'); let casts = 0; S.ctx.events.on('spell', (e) => { if (e.cast) casts++; });
  S.w.sim.play({ v: 1, dt: DT, seed: 1, hashes: [], frames: [...Array(5).fill([0, 0, 0, 0, 0]), ...Array(5).fill([0, 0, 8, 0, 0]), ...Array(30).fill([0, 0, 0, 0, 0])] }, { restart: false });
  S.run(8); ok(S.p.state === 'spin', 'an old recording still spins on attack', S.p.state); S.run(40);
  const R = stage(); R.w.sim.record({}); R.key('KeyW'); R.key('KeyC'); R.run(40); R.click(2); R.run(10); R.click(0); R.run(30); const rec = R.w.sim.stopRecording(), end = R.p.pos.clone();
  const T = stage(); T.w.sim.play(rec, { restart: false }); T.run(rec.frames.length); ok(rec.scheme === 2 && T.p.pos.distanceTo(end) < 0.01 && T.moves.includes('run') && T.moves.includes('spin'), 'a new recording plays back running and spinning', `${f2(T.p.pos.distanceTo(end))} m, ${T.moves.join()}`);
  const b = (binds) => createBindings({ v: 1, binds });
  ok(b({ foot: { jump: { a: 'KeyC' } } }).conflicts().every((c) => c.context === 'vehicle') && b({ foot: { jump: { a: 'KeyC' } } }).slots('jump').a === 'KeyC', 'old saves: a chosen key keeps its job');
  const q = b({ foot: { action: { a: 'ShiftLeft' }, swap: { a: 'KeyC' }, journal: { m: 'Mouse2' } } }); ok(q.conflicts().length === 0 && q.slots('crouch').a && q.slots('action').a === 'ShiftLeft', 'old saves: displaced moves find a free key', JSON.stringify([q.slots('run'), q.slots('crouch'), q.slots('attack'), q.conflicts()]));
  const own = b({ foot: { attack: { m: 'Mouse0' }, aim: { m: 'Mouse2' } } }); ok(own.conflicts().length === 0 && own.slots('attack').m === 'Mouse0', 'old saves: a chosen mouse button keeps its job', JSON.stringify([own.slots('spin'), own.conflicts()]));
  for (const m of ['run', 'punch', 'punchCombo', 'airPunch', 'weaponSpin']) ok(MOVE_NAMES.includes(m) && (!MOVE_INFO || MOVE_INFO[m]) && (['run', 'punch'].includes(m) || REQUIREMENTS[m]), 'move toggle ' + m);
}
console.log(`\n[run_punch] ${fail ? 'FAIL' : 'PASS'}: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
