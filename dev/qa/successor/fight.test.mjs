// Lad's combo attacks (player/fight.js) and what they do to foes (systems/brawl.js), on a real World with simulated keys.
//   node dev/qa/successor/fight.test.mjs [--v]
import * as THREE from 'three';
const store = new Map();
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => { store.set(k, String(v)); }, removeItem: (k) => store.delete(k) };
const { registry } = await import('../../../src/registry.js');
const { kit } = await import('../../../src/gfx/meshkit.js');
const { World } = await import('../../../src/play/World.js');
const { Input } = await import('../../../src/play/Input.js');
const { createBindings } = await import('../../../src/input/Bindings.js');
await registry.ensureAll?.();
const V = process.argv.includes('--v'), DT = 1 / 60, A = 2, Q = 0; // right mouse button attacks, left one spins
let pass = 0, fail = 0, n = 0;
const ok = (c, name, info = '') => { c ? pass++ : fail++; if (!c || V) console.log(`  ${c ? 'PASS' : 'FAIL'} ${name}${info !== '' ? `  (${info})` : ''}`); };
const f2 = (v) => (+v).toFixed(2);
const quiet = (fn) => { const e = console.error, w = console.warn, i = console.info, errs = []; console.error = (...a) => errs.push(a.map((x) => x?.stack || String(x)).join(' ')); console.warn = console.info = () => {}; try { return [fn(), errs]; } finally { console.error = e; console.warn = w; console.info = i; } };
const P = (type, pos, props = {}, scale = [1, 1, 1]) => ({ id: 'r' + n++, type, pos, rot: 0, yaw: 0, scale, props });
const W = (x, z, props = {}) => P('enemy_walker', [x, 0, z], { behavior: 'stand', speed: 0, chase: false, ...props });
function stage(parts = [], { moves, settings = {}, floor = [60, 1, 60] } = {}) {
  const level = { version: 1, name: 'fight', settings: { killY: -30, ...settings }, ext: moves ? { player: { moves } } : {}, parts: [P('start', [0, 0.1, 0]), P('block', [0, -1, 0], {}, floor), ...parts] };
  const sounds = [];
  const [w, e0] = quiet(() => new World(level, { scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), dom: null, registry, kit, sfx: { play: (k, o) => sounds.push([k, o]), setListener() {} }, particles: { burst() {} } }));
  const i = new Input(null, { bindings: createBindings({ v: 3, binds: { foot: { run: { a: 'KeyC' } } } }) }); i.testPointerLock = true; w.input = i; w.ctx.input = i; i.player = w.player;
  const p = w.player, S = { w, i, p, ctx: w.ctx, sounds, errs: [...e0], moves: [], hits: [], bowled: 0 };
  S.foes = w.entities.filter((e) => e.isActor && !e.isPlayer && e !== p);
  for (const e of S.foes) { if (e.props?.hp) e.hp = e.props.hp; const o = e.onHit; e.onHit = function (h, c) { const r = o.call(this, h, c); S.hits.push([S.foes.indexOf(e), h.brawl || h.kind, h.damage]); return r; }; }
  w.ctx.events.on('playerMove', (m) => S.moves.push(m.name)); w.ctx.events.on('foeBowled', () => S.bowled++);
  S.run = (frames, fn) => { for (let f = 0; f < frames; f++) { fn?.(f); w.camera.yaw = 0; const [, e] = quiet(() => w.update(DT)); S.errs.push(...e); } return S; };
  S.key = (c, d = true) => i.simulateKey(c, d); S.mouse = (b, d = true) => i.simulateMouse(b, d);
  S.click = (b, k = 2) => { S.mouse(b); S.run(k); S.mouse(b, false); };
  S.until = (fn, max = 200) => { let f = 0; while (!fn() && f++ < max) S.run(1); return f; };
  S.run(30); S.moves.length = S.hits.length = sounds.length = 0; p.yaw = 0; return S;
}
const clean = (S, name) => ok(!S.errs.length, name + ': no errors', S.errs[0]?.slice(0, 500) ?? '');
const hard = (hp) => ({ hp });

{ // sweep
  const S = stage([W(0, 1.3), W(-1.2, -0.4), W(1.1, -0.6), W(0, 3)]); S.key('ShiftLeft'); S.run(6); S.click(A); let low = 9; S.run(20, () => { low = Math.min(low, S.p.body.height); });
  ok(S.moves.includes('sweepKick'), 'Shift and attack: sweep kick', S.moves.join()); ok(S.foes.filter((e) => e.dead).length === 3 && !S.foes[3].dead, 'it beats the weak foes all round him, in reach only', S.foes.map((e) => !!e.dead).join());
  ok(low < 1, 'and he stays low', f2(low)); clean(S, 'sweep');
  const T = stage([W(0, 1.3, hard(6))]); const e = T.foes[0]; T.key('ShiftLeft'); T.run(6); T.click(A); T.key('ShiftLeft', false); T.until(() => e._brawl?.mode === 'down', 90);
  ok(!e.dead && e._brawl?.mode === 'down', 'a tough foe lands on its back', `${e.hp} hp, ${e._brawl?.mode}`); ok(Math.abs(e.rig.spin.rotation.x) > 0.3, 'lying'); const h = T.ctx.game?.hearts; T.p.pos.copy(e.pos); T.run(20); ok(T.ctx.game?.hearts === h, 'and is harmless there');
  T.p.pos.set(0, 0, -8); T.until(() => !e._brawl, 200); ok(!e._brawl && !e.dead && e.rig.spin.rotation.x === 0, 'then gets up again'); clean(T, 'down');
}
{ // jump kick
  const lone = (kick) => { const S = stage(); S.key('KeyW'); S.run(40); const z = S.p.pos.z; let top = 0; S.key('Space'); S.run(6); if (kick) S.click(A); S.run(1); while (!S.p.grounded) { S.run(1); top = Math.max(top, S.p.pos.y); } return [S.p.pos.z - z, top, S]; };
  const [d0, t0] = lone(false), [d1, t1] = lone(true); ok(Math.abs(d0 - d1) < 0.15 && t1 <= t0 + 0.01, 'a jump kick that misses gives no distance and no height', `${f2(d0)} ${f2(d1)}, ${f2(t0)} ${f2(t1)}`);
  const S = stage([W(0, 1.2, hard(20))]), e = S.foes[0]; S.key('Space'); S.run(4); let air = 0; for (let k = 0; k < 5; k++) { S.click(A); S.run(11, () => { if (!S.p.grounded) air++; }); }
  const kicks = S.hits.filter((h) => h[1] === 'kick'); ok(kicks.length === 3, 'three kicks land in one jump', JSON.stringify(S.hits)); ok(kicks[2]?.[2] === 2, 'the third is the strong one'); S.key('Space', false); S.until(() => S.p.grounded); ok(S.p._kicks === 0 || S.p.grounded, 'he comes down'); clean(S, 'kicks');
  const M = stage([W(0, 1.2, hard(20))]); M.key('Space'); M.run(4); let ay = 0; M.click(A); M.until(() => M.p.punch?.landed, 12); const y0 = M.p.pos.y; M.run(14); ay = M.p.pos.y - y0; ok(Math.abs(ay) < 0.45, 'a kick that lands holds him in the air', f2(ay)); ok(M.foes[0].pos.y > 0.2, 'and takes the foe up with him', f2(M.foes[0].pos.y));
}
{ // spin punch
  const S = stage([W(0, 1.4, hard(8)), W(0, -1.4)]); S.mouse(A); S.mouse(Q); S.run(2); S.mouse(A, false); S.mouse(Q, false); S.run(20); ok(S.moves.join() === 'spinPunch', 'both buttons at once: spin punch', S.moves.join()); ok(S.hits.length === 1 && S.hits[0][2] === 3, 'in front only, three damage', JSON.stringify(S.hits));
  const e = S.foes[0]; ok(Math.hypot(e.body.vel.x, e.body.vel.z) > 5 || e.pos.z > 1.8, 'and it shoves the foe away', f2(e.pos.z)); clean(S, 'spin punch');
  for (const [a, b, name] of [[A, Q, 'attack, then spin'], [Q, A, 'spin, then attack']]) { const T = stage(); T.mouse(a); T.run(3); T.mouse(b); T.run(2); T.mouse(a, false); T.mouse(b, false); T.run(20); ok(T.moves.includes('spinPunch'), name + ' a moment later counts too', T.moves.join()); }
  const L = stage(); L.click(Q); L.run(9); L.click(A); L.run(2); ok(L.moves.join() === 'spin,spinPunch', 'attack late in a spin as well', L.moves.join());
  const off = stage([], { moves: { spinPunch: false } }); off.mouse(A); off.mouse(Q); off.run(20); ok(!off.moves.includes('spinPunch'), 'the maker can take it away', off.moves.join());
  const air = stage([W(0, 1.4, hard(8))]); air.key('Space'); air.run(10); air.mouse(A); air.mouse(Q); air.run(1); const vy = air.p.vel.y; ok(air.p.state === 'airwhirl', 'in the air too', air.p.state); air.run(10); ok(air.p.vel.y < vy, 'without lift');
}
{ // combos: each blow depends on the ones before it, pressed as each one lands
  const SH = 'ShiftLeft', kick = (S) => { S.key(SH); S.click(A); S.key(SH, false); }, play = (S, seq, gap = 14) => { [...seq].forEach((c, k) => { if (k) S.run(gap); c === 'S' ? kick(S) : S.click(A); }); S.run(40); return S; };
  const names = { RRR: 'punch,punch,punchHook', RRS: 'punch,punch,burstKick', RS: 'punch,standKick', RSR: 'punch,standKick,downPunch', RSS: 'punch,standKick,flipKick' }, G = {};
  for (const [q, want] of Object.entries(names)) { const S = G[q] = play(stage([W(0, 1.2, hard(30))]), q); ok(S.moves.join() === want, `${q}: ${want}`, S.moves.join()); ok(S.hits.length === q.length, q + ': every blow lands', JSON.stringify(S.hits)); clean(S, q); }
  for (const gap of [12, 18, 24, 32]) ok(play(stage([W(0, 1.2, hard(30))]), 'RRR', gap).moves.join() === names.RRR, `pressed ${gap + 2} frames apart the combo still comes`);
  for (const gap of [3, 5, 7]) { const m = play(stage([W(0, 1.2, hard(30))]), 'RRRRRR', gap).moves; ok(m.length > 1 && m.every((x) => x === 'punch'), `hammered every ${gap + 2} frames it is only punches`, m.join()); }
  ok(play(stage(), 'SRR').moves.join() === 'sweepKick,punch,punch', 'a kick first is the sweep and starts no combo', play(stage(), 'SRR').moves.join());
  const pitch = G.RRR.sounds.filter(([k]) => k === 'kick').map(([, o]) => o.pitch); ok(pitch[1] > pitch[0], 'the notes climb', pitch.map(f2).join()); ok(G.RRR.sounds.some(([k]) => k === 'thump'), 'and the ending thumps'); ok(G.RRR.sounds.some(([k]) => k === 'beat_tick'), 'a press in time ticks');
  const aw = stage([W(0, 1.2, hard(30))]); aw.click(A); aw.run(14); aw.mouse(Q); aw.click(A); aw.mouse(Q, false); aw.run(30); ok(aw.moves.join() === 'punch,spinPunch', 'with spin: the spin punch', aw.moves.join());
  { const S = stage([W(0, 1.2, hard(30)), W(0.5, 2.4, hard(30)), W(-0.5, 3.4, hard(30))]), h = S.ctx.game?.hearts, z = S.p.pos.z; let thru = 0; S.click(A); S.run(14); S.click(A); S.run(14); kick(S); S.run(26, () => { if (S.p.strike) for (const e of S.foes) if (Math.hypot(e.pos.x - S.p.pos.x, e.pos.z - S.p.pos.z) < 0.6) thru++; });
    ok(S.p.pos.z - z > 1.8, 'the burst kick carries him forward', f2(S.p.pos.z - z)); ok(new Set(S.hits.filter((x) => x[2] >= 2 || x[1] === 'burst').map((x) => x[0])).size >= 2, 'and hits the crowd', JSON.stringify(S.hits)); ok(S.ctx.game?.hearts === h, 'unhurt', S.ctx.game?.hearts); }
  { const S = stage([W(0, 1.2, hard(30)), W(0, -1.3, hard(30))]), e = S.foes[0], z = S.p.pos.z; play(S, 'RSS'); ok(S.hits.some((x) => x[0] === 1), 'the flip kick reaches the foe behind too', JSON.stringify(S.hits)); S.run(20); ok(e.pos.z < S.p.pos.z - 1, 'and throws the one in front over his head', f2(e.pos.z)); ok(Math.abs(S.p.pos.z - z) < 1, 'in place', f2(S.p.pos.z - z)); }
  { const S = stage([W(0, 1.2, hard(30))]), e = S.foes[0]; play(S, 'RSR'); ok(e._brawl?.mode === 'buried' && e.rig.spin.position.y < 0.2, 'the hammer punch sticks the foe in the ground', `${e._brawl?.mode} ${f2(e.rig.spin.position.y)}`); S.until(() => !e._brawl, 200); S.run(5); ok(!e._brawl && !e.dead && e.rig.spin.position.y > 0.2, 'and it gets out by itself', f2(e.rig.spin.position.y)); clean(S, 'buried');
    const T = stage([W(0, 1.2, hard(30))]), g = T.foes[0]; play(T, 'RSR'); T.key('KeyQ'); T.run(10); ok(T.p.loadout.carry.item === g, 'Q plucks it out', g._brawl?.mode);
    const h = T.ctx.game?.hearts, f = T.until(() => !T.p.loadout.carry.item, 300) / 60; ok(f > 1.8 && f < 3, 'a foe not thrown in time hops free', f2(f) + ' s'); T.run(120); ok(!g._brawl && !g.dead && g.pos.y < 0.3 && T.ctx.game?.hearts === h, 'and carries on, without hurting him on the way', `${g._brawl?.mode} ${f2(g.pos.y)}`); clean(T, 'hop free'); }
  for (const m of ['burstKick', 'standKick', 'flyKick']) { const S = stage([], { moves: { [m]: false } }); if (m === 'flyKick') { S.key('KeyE'); S.click(A); S.key('KeyE', false); S.run(20); } else play(S, m === 'standKick' ? 'RS' : 'RRS'); ok(!S.moves.includes(m), 'the maker can take away ' + m, S.moves.join()); }
}
{ // flying kick, backflip kick, the skid that ends a run
  for (const [k, gap] of [[1, 0], [1, 4], [0, 0], [0, 4]]) { const S = stage([W(0, 3.2, hard(9))]), z = S.p.pos.z; const e = (d) => S.key('KeyE', d), a = (d) => S.mouse(A, d), [x, y] = k ? [e, a] : [a, e]; x(true); S.run(gap); y(true); S.run(2); x(false); y(false); S.run(40); ok(S.moves.includes('flyKick') && S.hits.some((h) => h[2] >= 2), `E and attack, ${k ? 'E' : 'attack'} first by ${gap} frames: flying kick`, S.moves.join() + JSON.stringify(S.hits)); ok(S.p.pos.z - z > 0.8 && S.p.grounded, 'forward and down again', f2(S.p.pos.z - z)); clean(S, 'flying kick'); }
  const J = stage(); J.key('Space'); J.run(12); J.key('KeyE'); J.click(A); J.key('KeyE', false); ok(J.p.state === 'flykick', 'from the air too', J.p.state); J.run(60); ok(J.p.grounded, 'and he lands');
  const B = stage([W(0, 1.1, hard(9)), W(0, -1.4, hard(9))]); B.key('ShiftLeft'); B.run(4); B.key('Space'); B.run(3); B.key('ShiftLeft', false); B.click(A); B.run(40); ok(B.moves.includes('backKick'), 'attack in a backflip: backflip kick', B.moves.join()); ok(B.hits.length >= 1, 'it lands', JSON.stringify(B.hits)); clean(B, 'backflip kick');
  const run = () => { const S = stage(); S.key('KeyC'); S.key('KeyW'); S.run(45); S.key('KeyW', false); S.key('KeyC', false); return S; };
  const R = run(), z = R.p.pos.z; R.run(3); ok(R.p.state === 'brake', 'letting go of a run: a short skid', R.p.state); R.run(40); const d = R.p.pos.z - z; ok(d > 1.5 && d < 3.5 && R.p.hSpeed < 0.05, 'two or three metres', f2(d)); clean(R, 'skid');
  const K = run(); K.run(4); K.click(A); K.run(30); ok(K.moves.includes('slideKick') && !K.moves.includes('punch'), 'attack in the skid: slide kick', K.moves.join());
  const Wk = stage(); Wk.key('KeyW'); Wk.run(45); Wk.key('KeyW', false); Wk.run(3); ok(Wk.p.state !== 'brake', 'a walk stops as before', Wk.p.state);
}
{ // the spin's two swipes hardly turn once they are drawn: turning with him they jumped so far each frame that they looked like four or six
  for (const air of [false, true]) { const S = stage(); if (air) { S.key('Space'); S.run(12); } const sw = Object.values(Object.values(S.p.model).find((x) => x?.hands && x.feet)).find((x) => x?.arc); S.mouse(Q); let last = null, most = 0, total = 0, seen = 0;
    S.run(40, (f) => { if (f === 2) S.mouse(Q, false); if (!(sw.k > 0) || !sw.mesh.visible) return; const a = Math.atan2(sw.pos[0], sw.pos[2]); if (last !== null) { const d = Math.abs(Math.atan2(Math.sin(a - last), Math.cos(a - last))); most = Math.max(most, d); total += d; } last = a; seen++; });
    ok(seen > 8 && most < 0.72 && total < 4.6, (air ? 'air' : 'ground') + ' spin: its swipes go round once at most, in small steps', `${seen} frames, step ${f2(most)}, all ${f2(total)}`); ok(!sw.mesh.visible, 'and are gone afterwards'); clean(S, 'swipes'); }
}
{ // spin and attack together a moment before he lands once left Lad without a place in the world, so nobody could see him
  let bad = 0; for (let f = 1; f < 44; f++) { const S = stage([W(0, 0.8, hard(9))]); S.key('Space'); S.run(3); S.key('Space', false); S.run(f); S.mouse(A); S.mouse(Q); S.run(2); S.mouse(A, false); S.mouse(Q, false); S.run(45); if (![...S.p.pos.toArray(), ...S.p.vel.toArray()].every(Number.isFinite)) bad++; } ok(!bad, 'both buttons at any moment of a jump leave him whole', bad);
}
{ // the hook up into the air
  // a jump right out of the hook, and kicks on the foe up there
  const J = stage([W(0, 1.2, hard(30))]); J.click(A); J.run(14); J.click(A); J.run(14); J.click(A); J.until(() => J.p.punch?.n === 3 && J.p.punch.landed, 30); J.key('Space'); J.run(4); for (let k = 0; k < 4; k++) { J.click(A); J.run(11); } ok(J.hits.filter((h) => h[1] === 'kick').length >= 2, 'the hook, a jump and kicks up there', JSON.stringify(J.hits)); clean(J, 'air combo');
}
{ // slide kick, running punch
  const S = stage([W(0, 7), W(0, 8.4), W(0, 9.8)]); S.key('KeyW'); S.until(() => S.p.pos.z > 5); S.key('ShiftLeft'); S.run(1); S.click(A); S.run(34); ok(S.moves.includes('slideKick'), 'Shift and attack at a run: slide kick', S.moves.join()); ok(S.foes.filter((e) => e.dead).length >= 2, 'through a line of foes', S.foes.map((e) => !!e.dead).join()); clean(S, 'slide');
  const R = stage([W(0, 13.5), W(0, 17, hard(4)), W(0.3, 20)]); R.key('KeyC'); R.key('KeyW'); R.until(() => R.p.pos.z > 11); R.click(A); R.run(60); ok(R.moves.includes('runPunch') && !R.moves.includes('punch'), 'attack while running: running punch', R.moves.join()); ok(R.foes[0].dead, 'it beats a plain foe', R.foes.map((e) => e.hp + (e.dead ? 'x' : '')).join()); clean(R, 'running punch');
  const E = stage([], { floor: [6, 1, 6] }); E.key('KeyC'); E.key('KeyW'); E.until(() => E.p.sprinting && E.p.pos.z > 0.6, 60); E.click(A); E.key('KeyW', false); E.key('KeyC', false); E.run(40); ok(E.p.grounded && E.p.pos.y > -0.2, 'it stops at an edge', E.p.pos.toArray().map(f2).join() + ' ' + E.moves.join());
  const J = stage([W(0, 1.5, hard(9))]); J.key('ShiftLeft'); J.run(6); J.click(A); J.until(() => J.p.strike?.landed, 30); J.key('ShiftLeft', false); J.run(1); J.key('Space'); J.run(3); ok(!J.p.grounded, 'a jump cuts a sweep short once it lands', J.p.state);
}
{ // lying down and standing up again: the body rests on the floor, then stands where it stood
  const S = stage([W(0, 1.3, hard(9))]), e = S.foes[0], y0 = e.rig.spin.position.y; S.key('ShiftLeft'); S.run(6); S.click(A); S.key('ShiftLeft', false); S.until(() => e._brawl?.mode === 'down', 90); S.run(20);
  ok(Math.abs(e.rig.spin.rotation.x + Math.PI / 2) < 0.2 && e.rig.spin.position.y > 0.25, 'a tripped foe lies on the floor, not in it', f2(e.rig.spin.position.y)); S.until(() => !e._brawl, 300); S.run(5); ok(Math.abs(e.rig.spin.position.y - y0) < 0.02, 'and gets up to its full height', f2(e.rig.spin.position.y));
}
{ // pick up and throw
  const S = stage([W(0, 1.3, hard(6)), W(0, 7), W(0.4, 8.4)]), e = S.foes[0]; S.p._startStrike('burstkick', S.p._t); S.until(() => e._brawl?.mode === 'down' && e.carryable, 90); S.p.pos.set(e.pos.x, 0, e.pos.z - 1); S.p.yaw = 0; S.run(3);
  S.key('KeyQ'); S.run(20); ok(S.p.loadout.carry.item === e, 'Q picks up a foe on its back', e._brawl?.mode); const hp = e.hp; S.key('KeyQ', false); S.run(90); ok(!S.p.loadout.carry.item && e.hp < hp, 'letting go throws it, and the landing hurts it', `${hp} ${e.hp}`); ok(S.bowled >= 1 || S.foes[1].dead, 'it bowls over the others', S.bowled); clean(S, 'throw');
  const N = stage([W(0, 1.3, hard(6))], { moves: { grabFoe: false } }); N.key('ShiftLeft'); N.run(6); N.click(A); N.key('ShiftLeft', false); N.until(() => N.foes[0].carryable, 90); N.key('KeyQ'); N.run(4); ok(!N.p.loadout.carry.item, 'unless the maker took that away');
}
{ // carrying things: hold Interact, let go to throw, attack to put down
  const crate = (extra = [], o) => { const S = stage([P('wooden_crate', [0, 0, 1.1]), ...extra], o); S.c = S.w.entities.find((e) => e.isProp); S.has = () => S.p.loadout.carry.item === S.c; S.key('KeyQ'); S.run(20); return S; }, dist = (S) => Math.hypot(S.c.pos.x - S.p.pos.x, S.c.pos.z - S.p.pos.z);
  { const S = crate(); ok(S.has(), 'hold Q: he picks the crate up'); S.run(300); ok(S.has(), 'and keeps it for as long as Q is down'); S.key('KeyQ', false); S.run(2); ok(!S.has() && S.c.body.vel.z > 5, 'let go: he throws it', f2(S.c.body.vel.z)); S.run(90); ok(!S.has() && dist(S) > 3, 'and it lands away from him', f2(dist(S))); clean(S, 'hold and throw'); }
  { const S = crate(); S.click(A); ok(!S.has() && S.c.body.vel.z < 2, 'right mouse button: he puts it down'); S.run(40); ok(dist(S) < 2 && !S.p.punch && !S.p.strike && !S.moves.some((m) => /punch|kick/i.test(m)), 'without a punch', S.moves.join()); const at = dist(S); S.run(60); ok(!S.has() && S.p.state === 'idle', 'Q still down does nothing more'); S.key('KeyQ', false); S.run(40); ok(Math.abs(dist(S) - at) < 0.1, 'nor does letting go'); S.click(A); S.run(6); ok(S.p.punch || S.moves.some((m) => /punch/i.test(m)), 'and the next press punches', S.moves.join()); }
  { const S = stage([P('wooden_crate', [0, 0, 1.1])]), c = S.w.entities.find((e) => e.isProp); S.key('KeyQ'); S.run(1); S.key('KeyQ', false); S.run(3); const up = S.p.loadout.carry.item === c; S.run(20); ok(up && !S.p.loadout.carry.item, 'a tap lifts it and throws it'); }
  { const S = crate(); S.i.simulateBlur(); S.run(60); ok(S.has(), 'leaving the window does not throw it'); S.key('KeyQ'); S.run(30); ok(S.has(), 'Q takes hold again'); S.key('KeyQ', false); S.run(3); ok(!S.has(), 'and letting go throws'); }
  { const S = stage([P('wooden_crate', [0, 0, 1.1])]), c = S.w.entities.find((e) => e.isProp); S.p.loadout.carry.pickUp(c); S.run(120); ok(S.p.loadout.carry.item === c, 'something put in his arms stays there without Q'); S.click(A); S.run(2); ok(!S.p.loadout.carry.item, 'and can be put down'); }
  { const S = crate(); S.key('KeyW'); S.run(20); S.key('Space'); S.run(8); S.key('KeyQ', false); S.run(3); ok(!S.has(), 'he throws it in a jump too', S.p.state); S.run(10); ok(S.p.state !== 'dive', 'without a dive'); }
}
{ // Interact held to carry leaves every other prompt alone
  const crate = (extra) => { const S = stage([P('wooden_crate', [0, 0, 1.1]), ...extra]); S.c = S.w.entities.find((e) => e.isProp); S.has = () => S.p.loadout.carry.item === S.c; S.key('KeyQ'); S.run(20); return S; }, talks = (S) => { const n = S.w.entities.find((e) => e.interact); S.n = 0; const o = n.interact; n.interact = function () { S.n++; return o.call(this); }; return n; };
  { const S = crate([P('npc_meadow_baker', [5, 0, 0], { lines: 'Hello there' })]), n = talks(S); S.p.pos.set(n.pos.x, 0, n.pos.z - 1.6); S.run(60); ok(S.has() && S.ctx._npcHub?.near === n && !S.n, 'walking up to someone with Q held does not start a talk', `${S.has()} ${S.ctx._npcHub?.near === n} ${S.n}`); S.p.yaw = Math.PI; S.run(2); S.key('KeyQ', false); S.run(40); ok(!S.has() && !S.n, 'nor does letting go'); S.p.pos.set(n.pos.x, 0, n.pos.z - 1.6); S.run(10); S.key('KeyQ'); S.run(3); S.key('KeyQ', false); S.run(3); ok(S.n === 1, 'the next press does', S.n); S.ctx._npcHub.closePanel?.(); S.run(2); }
  { const S = crate([P('npc_meadow_baker', [5, 0, 0], { wants: 'crate' })]), n = S.w.entities.find((e) => e.interact), wants = n.acceptsCarry?.(S.c); S.p.pos.set(n.pos.x, 0, n.pos.z - 2.1); S.run(3); S.key('KeyQ', false); S.run(20); ok(wants && !S.has() && n.delivered === 1, 'letting go beside someone who wants it hands it over', `${wants} ${n.delivered}`); }
  { const S = crate([P('kart', [6, 0, 0])]), m = S.w.entities.find((e) => e.mountable); if (m) { S.p.pos.set(m.pos.x - 1.2, 0, m.pos.z); S.run(40); ok(S.has() && !S.p.mounted, 'Q held beside a ride does not mount it'); S.key('Enter'); S.run(3); S.key('Enter', false); S.run(60); ok(S.p.mounted === m && S.has(), 'the second Interact key does, with the thing still in his arms', `${!!S.p.mounted} ${S.has()}`); S.key('KeyQ', false); S.run(10); ok(S.has() && S.p.mounted === m, 'in a kart letting go keeps it in his arms'); S.key('KeyQ'); S.run(3); S.key('KeyQ', false); S.run(60); ok(!S.p.mounted && S.has(), 'and getting off does not throw it', `${!!S.p.mounted} ${S.has()}`); S.p.pos.set(-8, 0, -8); S.run(5); S.key('KeyQ'); S.run(10); S.key('KeyQ', false); S.run(5); ok(!S.has(), 'until he takes hold and lets go'); } else ok(false, 'a ride to test with'); }
  // Interact (Q) and the dive (E) are two buttons: neither does the other's work (w, 28 Dec 2026)
  { const S = stage([P('wooden_crate', [0, 0, 1.1])]); S.key('KeyE'); S.run(8); S.key('KeyE', false); S.run(4); ok(!S.p.loadout.carry.item, 'E beside a crate leaves it alone');
    const J = stage(); J.key('KeyW'); J.run(20); J.key('Space'); J.run(8); J.key('KeyQ'); J.run(4); ok(!J.p.isDiving, 'Q in the air is no dive', J.p.state); J.key('KeyQ', false); J.key('KeyE'); J.run(3); ok(J.p.state === 'dive', 'E is', J.p.state); }
}
{ // the plain punch: farther ahead than the spin, a foe that runs into it is stopped, the same rhythm against the air
  const far = (b, d) => { const S = stage([W(0, d, hard(9))]); S.click(b); S.run(12); return S.hits.length > 0; }; ok(far(A, 1.65) && !far(Q, 1.65), 'a punch reaches farther ahead than a spin');
  const run = (gap, o = {}) => { const S = stage([P('enemy_walker', [0, 0, o.z || 5], { chase: true, hp: o.hp || 1 })]), e = S.foes[0]; let hurt = 0, pressed = 0; const h = S.p.hurt; S.p.hurt = function (...a) { const r = h.apply(this, a); if (r !== false && pressed < 35) hurt++; return r; }; if (o.heavy) e.heavy = true;
    S.run(150, () => { if (pressed > 40) return; if (!S.hits.length || o.heavy) { const l = Math.hypot(e.pos.x, e.pos.z) || 1; e.body.vel.x = -e.pos.x / l * 4.5; e.body.vel.z = -e.pos.z / l * 4.5; } if (pressed || Math.hypot(e.pos.x, e.pos.z) < gap) { if (!pressed++) S.mouse(A); if (pressed === 3) S.mouse(A, false); if (o.still) S.p.yaw = 0; } }); return [S.hits.length, hurt]; };
  for (const g of [2.1, 1.7, 1.3, 1.0]) { const [h, u] = run(g); ok(h && !u, `a foe running at him, punched at ${g} m: beaten, no harm`, `${h} ${u}`); } { const [h, u] = run(1.0, { hp: 9 }); ok(h && !u, 'one that lives through it is stopped too', `${h} ${u}`); }
  ok(run(1.0, { heavy: true, hp: 9 })[1] > 0, 'but a heavy one does not care');
  const beat = (parts, iv) => { const S = stage(parts), seq = []; for (const e of S.foes) e.hp = 90; let last = null; S.run(iv * 9, (f) => { if (f % iv === 0) S.mouse(A); if (f % iv === 2) S.mouse(A, false); if (S.p.punch && S.p.punch !== last) { last = S.p.punch; seq.push(last.n); } }); return seq.filter((n) => n === 3).length; };
  for (const iv of [8, 11, 13, 18, 24, 34]) { const a = beat([], iv), b = beat([W(0, 1.2, hard(90))], iv); ok(a === b, `a click every ${iv} frames: the same number of upper hooks against the air as on a foe`, `${a} ${b}`); }
  const play = (S, seq) => [...seq].forEach((c, k) => { if (k) S.run(14); if (c === 'S') S.key('ShiftLeft'); S.click(A); S.key('ShiftLeft', false); });
  for (const q of ['RRR', 'RRS', 'RSR', 'RSS']) { const S = stage([W(0, 1.6, hard(40))]); play(S, q); S.run(30); ok(S.hits.length >= 3, `${q}: begun at arm's length, every blow lands`, S.hits.map((h) => h[1]).join()); }
}
{ // the ground pound: harms what he lands on, not the crowd round it
  const pound = (parts) => { const S = stage(parts); S.at = S.foes.map((e) => e.pos.clone()); S.p.pos.set(0, 3, 0); S.p.setState('pound'); S.p.poundPhase = 1; S.p.vel.set(0, -30, 0); S.p.grounded = S.p.body.grounded = false; S.run(20); return S; }, ko = (e) => !!(e.dead || e.dying);
  const S = pound([W(0, 1.45), W(1.95, 0), W(0, -0.95)]); ok(!ko(S.foes[0]) && S.foes[0].pos.z > 1.6, 'a pound only rocks back a foe beside him', f2(S.foes[0].pos.z)); ok(!ko(S.foes[1]) && S.foes[1].pos.distanceTo(S.at[1]) < 0.05, 'one farther off feels nothing'); clean(S, 'pound');
  ok(ko(pound([W(0, 0.3)]).foes[0]), 'and it beats the foe he lands on');
}
{ // walking or running into a ball only nudges it; hitting it and throwing it are as strong as ever
  const go = (type, how) => { const S = stage([P(type, [0, 0.1, 3])], { floor: [120, 1, 120] }), b = S.w.entities.find((e) => e.isProp); let t = -1; if (how === 'run') S.key('KeyC'); if (how === 'punch') { S.p.pos.z = 1.9; S.run(2); S.click(A); } else S.key('KeyW');
    S.run(240, (f) => { if (t < 0 && f > 6 && Math.hypot(b.body.vel.x, b.body.vel.z) > 0.3) t = f; if (t > 0 && f === t + 3) { S.key('KeyW', false); S.key('KeyC', false); } }); return [S, b, Math.hypot(b.pos.x - S.p.pos.x, b.pos.z - S.p.pos.z)]; };
  for (const type of ['base_beach_ball', 'sport_ball', 'champ_basketball', 'champ_bowling_ball']) { const [S, b, d] = go(type, 'walk'); const far = go(type, 'run')[2]; ok(d > 1.5 && d < 4 && far > d && far < d + 2.5, `${type}: walked into, it stops close by, and a little farther when he runs`, `${f2(d)} ${f2(far)}`); S.key('KeyW'); S.until(() => S.p.loadout.carry.findNearby() === b, 90); S.key('KeyQ'); S.run(8); S.key('KeyW', false); ok(S.p.loadout.carry.item === b, 'and he walks up and picks it up'); const z = S.p.pos.z; S.run(20); S.key('KeyQ', false); S.run(60); ok(b.pos.distanceTo(S.p.pos) > 3.5, 'a throw still flies', f2(b.pos.distanceTo(S.p.pos))); clean(S, type); }
  ok(go('sport_ball', 'punch')[2] > 5, 'a punch still sends it off');
  for (const type of ['base_beach_ball', 'sport_ball']) { const hit = (f) => { const S = stage([P(type, [0, 0.5, 1.2])], { floor: [400, 1, 400] }), b = S.w.entities.find((e) => e.isProp); S.run(20); f(S); S.run(420); return Math.hypot(b.pos.x, b.pos.z - 1.2); };
    const walked = go(type, 'walk')[2], soft = hit((S) => S.click(A)), spin = hit((S) => S.click(Q)), both = hit((S) => { S.mouse(A); S.mouse(Q); S.run(2); S.mouse(A, false); S.mouse(Q, false); }), big = hit((S) => { S.mouse(A); S.run(60); S.mouse(A, false); }), dive = hit((S) => { S.p.pos.z = -3; S.key('KeyW'); S.run(6); S.key('KeyE'); S.run(2); S.key('KeyE', false); S.key('KeyW', false); });
    ok(soft > walked && spin > walked && both > soft && big > both && big < 45 && dive < 30 && soft > 11, `${type}: hit, it goes farther than bumped, and stays in the level`, [walked, soft, spin, both, big, dive].map(f2).join(' '));if (process.env.SAY) console.log(type, [walked, soft, spin, both, big, dive].map(f2).join(' ')); }
}
{ // the spin punch leaves him open for a moment: no attack until it has swung out, but he can walk, run and jump
  const whirl = (S) => { S.mouse(A); S.mouse(Q); S.run(2); S.mouse(A, false); S.mouse(Q, false); }, tap = (S, k) => { S.key(k); S.run(2); S.key(k, false); };
  const after = (S) => S.until(() => S.p._recover > 0 && !S.p.strike, 90), busy = (p) => p.punch || p.strike || p.isSpinning || p.state === 'dive' || p.state === 'roll';
  for (const [name, press, held] of [['the spin punch again', whirl], ['a punch', (S) => S.click(A)], ['a spin', (S) => S.click(Q)], ['a sweep', (S) => S.click(A), 'ShiftLeft'], ['a roll', (S) => tap(S, 'KeyE'), 'ShiftLeft'], ['a dive', (S) => tap(S, 'KeyE'), 'KeyW']]) {
    const S = stage([]); if (held) S.key(held); whirl(S); after(S); const t0 = S.p.time; for (let n = 0; n < 40 && !busy(S.p); n++) press(S), S.run(1); ok(S.p.time - t0 > 0.29, `right after it he can't start ${name}`, f2(S.p.time - t0)); if (!held) ok(S.p.time - t0 < 0.45, 'but as soon as it is over he can', f2(S.p.time - t0)); clean(S, name); }
  // no press is lost: whenever the second one comes, it is done as soon as he can, once
  for (const air of [false, true]) for (const at of [5, 10, 16, 22, 28, 34, 40]) { const S = stage([]), n = () => S.moves.filter((m) => m === 'spinPunch').length; if (air) { S.key('Space'); S.run(8); } whirl(S); S.run(at - 2); whirl(S); S.key('Space', false); S.run(150); ok(n() === 2, `both buttons twice, ${at} frames apart${air ? ', in the air' : ''}: two spin punches`, n()); clean(S, 'twice'); }
  { const S = stage([]); whirl(S); for (let i = 0; i < 8; i++) S.run(2), whirl(S); S.run(200); const n = S.moves.filter((m) => m === 'spinPunch').length; ok(n === 2, 'hammering keeps only one for afterwards', n); }
  for (const [name, press, want] of [['a punch', (S) => S.click(A), 'punch'], ['a spin', (S) => S.click(Q), 'spin'], ['a sweep', (S) => { S.key('ShiftLeft'); S.run(1); S.click(A); S.key('ShiftLeft', false); }, 'sweepKick']]) { const S = stage([]); whirl(S); S.run(12); press(S); S.run(60); ok(S.moves.filter((m) => m === want).length === 1, `${name} asked for during it comes after it`, S.moves.join(' ')); }
  { const S = stage([]); whirl(S); S.run(8); whirl(S); S.p.hurt(1, {}); S.run(150); const n = S.moves.filter((m) => m === 'spinPunch').length; ok(n === 1, 'but not if he was hurt in between', n); }
  { const S = stage([]); S.key('KeyW'); whirl(S); after(S); S.run(12); ok(S.p.state === 'run' && S.p.hSpeed > 4, 'he walks out of it', S.p.state + ' ' + f2(S.p.hSpeed)); }
  { const S = stage([]); whirl(S); after(S); S.key('Space'); S.run(3); ok(!S.p.grounded && S.p.vel.y > 3, 'he can jump out of it', S.p.state); S.click(A); S.run(1); ok(!S.p.punch, 'but not kick yet'); clean(S, 'jump'); }
  { const S = stage([]); S.key('Space'); S.run(10); whirl(S); S.key('Space', false); ok(after(S) && S.p._recover > 0.25, 'the same after one in the air', f2(S.p._recover)); }
  { const S = stage([]); whirl(S); after(S); ok(S.p.hurt(1, {}) !== false, 'and he can be hurt in it'); clean(S, 'recovery'); }
}
{ // the two buttons in a jump are the air spin attack, whichever comes first, and it goes all the way round
  for (const [name, one, two] of [['attack first', A, Q], ['spin first', Q, A]]) for (const gap of [0, 2, 4, 6]) {
    const S = stage([W(0, 1.2, hard(9)), W(0, -1.2, hard(9))]); S.key('Space'); S.run(3); S.key('Space', false); S.run(4); S.mouse(one); if (gap) S.run(gap); S.mouse(two); const f = S.until(() => S.p.state === 'airwhirl', 8); ok(f < 6 && !S.p.punch, `${name}, ${gap} frames apart: the air spin attack`, S.p.state + ' ' + f); S.run(20);
    const by = (k) => S.hits.some((h) => h[0] === k && h[1] === 'whirl'); ok(by(0) && by(1), 'it hits in front and behind', JSON.stringify(S.hits)); ok(!S.moves.includes('airSpin') || one === Q, 'no other move is left over', S.moves.join(' ')); clean(S, name); }
  const S = stage([W(0, 1.2, hard(9))]); S.key('Space'); S.run(3); S.key('Space', false); S.run(4); S.click(A); S.run(30); ok(S.hits[0]?.[1] === 'kick', 'attack alone is still the jump kick', JSON.stringify(S.hits));
}
{ // a foe that is hit alerts the calm ones round it; a slap out of tiptoeing does not
  const foe = (x, z, yaw = 0, props = {}) => ({ ...P('enemy_walker', [x, 0, z], { behavior: 'patrol', patrol: 0, speed: 0.01, chase: true, ...props }), yaw });
  const states = (S) => S.foes.map((e) => e.state).join(' '), far = [foe(1, 11.35), foe(-1, 11.35), foe(0, 22)];
  const run = (press, set = {}) => { const S = stage([W(0, 6.5, { hp: 3 }), ...far.map((x) => ({ ...x }))], { settings: set }); S.p.pos.z = 5.3; S.p.vel.set(0, 0, 0); S.p.yaw = 0; S.run(3); const calm = S.foes.slice(1).every((e) => e.state === 'patrol'); press(S); let bang = 0; S.run(70, () => { S.foes.forEach((e, i) => { if (e.alertT > 0) bang |= 1 << i; }); }); return [S, calm, bang]; };
  const loud = run((S) => S.click(A), {}); ok(loud[1] && loud[0].hits.length && (loud[2] & 6) === 6 && !(loud[2] & 8), 'a punch: the two foes near it look up, the far one does not', loud[2] + ' ' + states(loud[0])); ok(loud[0].foes[1].state === 'chase', 'and come for him', states(loud[0])); clean(loud[0], 'alarm');
  const off = run((S) => S.click(A), { foeAlarm: 0 }); ok(!off[0].foes.slice(1).some((e) => e._rouse > 0), 'the level can switch that off');
  const slap = run((S) => { S.key('KeyX'); S.run(4); S.click(Q); }, {}); ok(slap[0].hits[0]?.[1] === 'slap' && slap[0].moves.includes('slap') && !slap[0].moves.includes('spin'), 'tiptoeing, spin is a slap', JSON.stringify(slap[0].hits) + slap[0].moves); ok(!slap[0].foes.slice(1).some((e) => e._rouse > 0), 'and nobody hears it', slap[2] + ' ' + states(slap[0])); clean(slap[0], 'slap');
  const r = run((S) => { S.key('KeyX'); S.run(4); S.click(A); }, {}); ok(r[0].hits[0]?.[1] === 'slap', 'attack is the slap too', JSON.stringify(r[0].hits));
  // tiptoeing up to a foe that would have noticed him walking
  for (const [how, yaw, seen] of [['walking, behind it', 0, true], ['tiptoeing, behind it', 0, false], ['tiptoeing, in front of it', 180, false]]) { const S = stage([foe(0, 9, yaw)]); S.p.pos.z = 1.5; if (how[0] === 't') S.key('KeyX'); S.run(3); S.key('KeyW'); let up = 0; S.until(() => { up = Math.max(up, S.foes[0].alertT); return S.foes[0].pos.z - S.p.pos.z < 1.25; }, 240); ok((up > 0) === seen, `${how}: ${seen ? 'it notices him' : 'it does not'}`, f2(up) + ' ' + S.foes[0].state + ' yaw ' + f2(S.foes[0].yaw)); }
  // one that is after him stays after him when he starts to tiptoe, and one that he slaps knows him
  { const S = stage([foe(0, 5, 180, { speed: 2 })]); S.until(() => S.foes[0].state === 'chase', 120); S.key('KeyX'); S.run(10); let lost = 0, near = 9; S.run(200, () => { S.p.iframes = 9; if (S.foes[0].state !== 'chase') lost++; near = Math.min(near, S.foes[0].pos.distanceTo(S.p.pos)); }); ok(!lost && near < 1.3, 'tiptoeing does not shake off a foe that is after him', `${lost} ${f2(near)}`); clean(S, 'trail'); }
  { const S = stage([foe(0, 9, 0, { hp: 9 })]); S.key('KeyX'); S.run(6); S.p.pos.z = 7.8; S.run(60); ok(S.p.state === 'tiptoe' && S.foes[0].state === 'patrol' && !S.foes[0].plr(), 'standing right behind it on tiptoe, unnoticed', S.p.state + ' ' + S.foes[0].state); S.click(Q); S.run(30); ok(!!S.foes[0].plr(), 'the one he slaps knows about him', S.foes[0].state); }
  // giving up: it goes on for a while after he is out of its reach, and lets him go in the end
  { const S = stage([foe(0, 5, 180, { speed: 2 })]), e = S.foes[0]; S.until(() => e.state === 'chase', 120); S.run(30); let out = 0, seenOff = null; const z0 = S.p.pos.z; S.p.iframes = 99; S.run(480, (i) => { S.p.pos.z -= 5.5 / 60; const d = e.pos.distanceTo(S.p.pos); if (d > 9) { out++; const to = (S.p.pos.z - e.pos.z) * e.body.vel.z; if (to > 0 && Math.abs(e.body.vel.z) > 2) seenOff = out / 60; } }); ok(seenOff > 1.5 && seenOff < 4.5, 'he runs off: it follows for another two to four seconds, then stops', f2(seenOff ?? -1) + ' ' + e.state); }
  // one that stands guard (hardly any speed of its own) comes for him all the same
  { const S = stage([foe(0, 5, 180)]), e = S.foes[0]; S.until(() => e.state === 'chase', 120); S.run(60, () => { S.p.iframes = 9; }); ok(e.pos.distanceTo(S.p.pos) < 2, 'a standing guard that notices him comes for him', f2(e.pos.distanceTo(S.p.pos))); }
  // a lone foe never pauses to let others have a turn
  { const S = stage([foe(0, 5, 180, { speed: 2 })], { settings: { foeTurns: 2 } }), e = S.foes[0]; S.until(() => e.state === 'chase', 120); e.contactDamage = 0; let away = 0; S.run(400, () => { S.p.iframes = 9; S.p.pos.x += 3 / 60; if (e.pos.distanceTo(S.p.pos) > 2.6) away++; }); ok(away < 60, 'with turns on, a foe on its own keeps after him', away); }
}
{ // turns
  const ring = (foeTurns) => { const S = stage([0, 1, 2, 3, 4].map((k) => P('enemy_walker', [Math.sin(k * 1.25) * 4, 0, Math.cos(k * 1.25) * 4], hard(50))), { settings: { foeTurns } }); let most = 0, sum = 0; S.run(400, () => { S.p.iframes = 9; const near = S.foes.filter((e) => Math.hypot(e.pos.x - S.p.pos.x, e.pos.z - S.p.pos.z) < 1.5).length; most = Math.max(most, near); sum += near; }); return [sum / 400, S]; };
  const [a, S] = ring(2), [b] = ring(undefined); ok(a < 2.4 && b > 3.5, 'with turns on, about two are near him and the rest circle; without, all come', `${f2(a)} ${f2(b)}`); clean(S, 'turns');
}
{ // punching bag; its painted leather needs a canvas, which Node lacks
  const pen = new Proxy({}, { get: (o, k) => o[k] ?? (k === 'getImageData' ? (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) : () => ({ addColorStop() {} })), set: (o, k, v) => { o[k] = v; return true; } });
  globalThis.document = { createElement: () => ({ getContext: () => pen }) };
  const S = stage([P('punching_bag', [0, 0, 1.2])]), b = S.foes[0]; ok(!!b?.punchable, 'the punching bag is there'); const at = b.pos.clone(); let far = 0; for (let k = 0; k < 40; k++) { S.click(A); S.run(9, () => { far = Math.max(far, Math.hypot(b.tilt.x, b.tilt.z)); }); }
  ok(S.hits.length > 20 && !b.dead && b.alive !== false && b.pos.distanceTo(at) < 1e-6, 'it takes any number of hits and stays where it is', S.hits.length); const h = S.ctx.game?.hearts; ok(h == null || h >= 3, 'and never hurts him', h);
  S.run(400); far = 0; S.click(A); S.run(20, () => { far = Math.max(far, Math.hypot(b.tilt.x, b.tilt.z)); }); const soft = far; S.run(400); far = 0; S.mouse(A); S.mouse(Q); S.run(2); S.mouse(A, false); S.mouse(Q, false); S.run(60, () => { far = Math.max(far, Math.hypot(b.tilt.x, b.tilt.z)); });
  ok(soft < 0.12 && far > 0.4, 'a jab hardly rocks it, a spin punch rocks it far over', `${f2(soft)} ${f2(far)}`); S.run(500); ok(Math.hypot(b.tilt.x, b.tilt.z) < 0.01, 'and it stands up again'); S.key('ShiftLeft'); S.run(6); S.click(A); S.run(20); ok(S.hits.at(-1)[1] === 'sweep', 'sweeps reach it'); clean(S, 'bag'); delete globalThis.document;
}
{ // the two buttons are never pressed at the very same moment
  const both = (first, second, gap) => { const S = stage([W(0, 1.2, hard(30))]); S.mouse(first); if (gap) S.run(gap); S.mouse(second); S.run(5); S.mouse(first, false); S.mouse(second, false); S.run(60); return S.moves; };
  for (const g of [1, 3, 5, 7]) { const m = both(A, Q, g); ok(m.includes('spinPunch') && !m.includes('spin'), `attack, then spin ${g} frames later: spin punch`, m.join()); }
  for (const g of [1, 3, 5, 12]) ok(both(Q, A, g).includes('spinPunch'), `spin, then attack ${g} frames later: spin punch`);
  const late = both(A, Q, 14); ok(late.join() === 'spinPunch', 'attack still down, then spin: a spin punch', late.join());
}
{ // charge attacks: a button kept down after its blow, then let go
  const hold = (S, keys, frames) => { for (const k of keys) typeof k === 'string' ? S.key(k) : S.mouse(k); S.run(frames); for (const k of keys) typeof k === 'string' ? S.key(k, false) : S.mouse(k, false); S.run(1); };
  const tap = stage(); tap.click(A); tap.run(60); ok(tap.moves.join() === 'punch', 'a tap is still a plain punch', tap.moves.join());
  const far = (frames) => { const S = stage([W(0, 4, hard(30))]), e = S.foes[0]; S.mouse(A); S.run(frames - 1); e.pos.set(0, e.pos.y, 1.3); S.run(1); S.mouse(A, false); S.run(50); clean(S, `held ${frames}`); return [e.pos.z, S]; };
  const [z0, S0] = far(30), [z1, S1] = far(39), [z2, S2] = far(95); ok(S0.moves.join() === 'punch', 'let go after half a second, before it is charged: a punch', S0.moves.join() + ' ' + S0.p.state);
  ok(S1.moves.join() === 'bigPunch' && S2.moves.join() === 'bigPunch', 'held and let go: big punch, with no punch before it', S2.moves.join()); ok(Math.abs(z2 - z1) < 1 && z2 > 5 && z2 < 8, 'from the moment it is charged it has its full strength', `${f2(z1)} ${f2(z2)}`);
  const plain = stage([W(0, 1.3, hard(30))]); plain.click(A); plain.run(50); ok(z2 - 1.3 > 3 * (plain.foes[0].pos.z - 1.3), 'much farther than a plain punch', f2(plain.foes[0].pos.z));
  const row = stage([W(0, 4), W(0, 5.5), W(0.3, 7)]); row.mouse(A); row.run(90); row.foes[0].pos.z = 1.3; row.mouse(A, false); row.run(60); ok(row.bowled >= 1, 'and it takes others along', row.bowled);
  const walk = stage(); walk.mouse(A); walk.run(40); const zw = walk.p.pos.z; walk.key('KeyW'); walk.run(60); ok(walk.p.state === 'windup' && walk.p.pos.z - zw > 1.2 && walk.p.pos.z - zw < 3.2, 'he can walk slowly meanwhile', f2(walk.p.pos.z - zw));
  const edge = stage([], { floor: [6, 1, 6] }); edge.mouse(A); edge.run(30); edge.key('KeyW'); edge.run(150); ok(edge.p.grounded && edge.p.state === 'windup', 'and stops at an edge', f2(edge.p.pos.z)); edge.key('KeyW', false); edge.mouse(A, false); edge.run(60); ok(edge.p.grounded, 'the big punch as well', f2(edge.p.pos.z));
  const hop = stage(); hop.mouse(A); hop.run(60); hop.key('Space'); hop.run(4); ok(!hop.p.grounded && !hop.p._charge, 'a jump ends it', hop.p.state); hop.mouse(A, false); hop.run(3); ok(!hop.moves.includes('bigPunch'), 'and nothing is thrown', hop.moves.join());
  const ouch = stage([W(0, 5)]); ouch.mouse(A); ouch.run(60); ouch.p.hurt?.({ damage: 1, from: ouch.foes[0].pos, source: ouch.foes[0] }, ouch.ctx); ouch.run(3); ok(!ouch.p._charge && ouch.p.state !== 'windup', 'so does being hurt', ouch.p.state);
  const T = stage([W(0, 4, hard(30)), W(3, 0, hard(30)), W(-3, 0), W(0, -3)]); T.mouse(A); T.mouse(Q); T.run(90); ok(T.p.state === 'windup' && T.p._charge.kind === 'tornado', 'both buttons held: winding up the tornado', T.p.state);
  T.foes[0].pos.z = T.p.pos.z + 1.5; T.foes[1].pos.x = 1.5; T.foes[2].pos.x = -1.5; T.foes[3].pos.z = T.p.pos.z - 1.5; T.mouse(A, false); T.run(2); ok(T.p.state === 'tornado', 'the first of the two let go: tornado', T.p.state); T.mouse(Q, false); T.run(2); ok(T.p.state === 'tornado', 'the other one changes nothing', T.p.state);
  const zt = T.p.pos.z; T.key('KeyW'); T.until(() => !T.p.strike, 100); T.key('KeyW', false); ok(T.p.pos.z - zt > 1 && T.p.pos.z - zt < 4, 'it can be steered', f2(T.p.pos.z - zt)); ok(new Set(T.hits.filter((h) => h[1] === 'twister').map((h) => h[0])).size === 4, 'it hits everyone round him', JSON.stringify(T.hits)); clean(T, 'tornado');
  ok(!T.moves.includes('spinPunch') && !T.moves.includes('spin'), 'and no spin attack comes before it', T.moves.join());
  for (const [x, y, gap] of [[A, Q, 0], [A, Q, 3], [Q, A, 3]]) for (const len of [2, 5, 9, 14]) { const S = stage([W(0, 1.3, hard(30))]); S.mouse(x); S.run(gap); S.mouse(y); S.run(len); S.mouse(x, false); S.mouse(y, false); let f = 0; while (!S.hits.some((h) => h[1] === 'whirl') && f++ < 40) S.run(1); S.run(60); ok(f < 18 && S.moves.filter((m) => m === 'spinPunch').length === 1 && !S.moves.includes('tornado'), `both pressed for ${len} frames, ${gap} apart: one spin attack, soon after`, `${f} frames, ${S.moves}`); }
  const v = stage(); v.mouse(A); v.mouse(Q); v.run(90); v.mouse(A, false); v.mouse(Q, false); v.until(() => v.p._recover > 0, 90); ok(v.p._recover > 0.4, 'and he is open after it, longer than after the spin attack', f2(v.p._recover)); v.run(40); ok(v.p.state === 'idle', 'then all is over', v.p.state);
  const up = stage(); up.mouse(A); up.run(50); up.mouse(Q); up.run(30); ok(up.p._charge?.kind === 'tornado', 'spin added to the fist: tornado', up.p._charge?.kind);
  const K = stage([W(0, 4, hard(30))]), e = K.foes[0]; K.key('ShiftLeft'); K.run(4); K.mouse(A); K.run(95); ok(K.p._charge?.kind === 'skykick', 'crouch and attack held: the boot', K.p.state); e.pos.z = 1.2; const y0 = e.pos.y; K.mouse(A, false); K.key('ShiftLeft', false); let top = 0, me = 0, gap = 9; K.run(26, () => { top = Math.max(top, e.pos.y - y0); me = Math.max(me, K.p.pos.y); if (e.pos.y - y0 > 1.5) gap = Math.min(gap, Math.hypot(e.pos.x - K.p.pos.x, e.pos.z - K.p.pos.z)); });
  ok(K.moves.includes('bigKick') && top > 3 && me > 1.8, 'sky kick: foe and Lad go up', `foe ${f2(top)}, Lad ${f2(me)}, apart ${f2(gap)}`); const h0 = K.hits.length; for (let k = 0; k < 3; k++) { K.click(A); K.run(9); } ok(K.hits.slice(h0).some((h) => h[1] === 'kick'), 'and he can kick it again up there', JSON.stringify(K.hits)); clean(K, 'sky kick');
  ok(K.moves[0] === 'bigKick', 'with no sweep before it', K.moves.join()); const sw = stage([W(0, 1.3, hard(9))]); sw.key('ShiftLeft'); sw.run(5); sw.click(A, 5); let sf = 0; while (!sw.hits.length && sf++ < 30) sw.run(1); ok(sw.moves.join() === 'sweepKick' && sf < 8, 'a tap is still the sweep, at once', `${sw.moves} ${sf}`);
  for (const len of [2, 5, 8]) { const S = stage([W(0, 1.2, hard(9))]); S.mouse(A); S.run(len); S.mouse(A, false); let f = 0; while (!S.hits.length && f++ < 30) S.run(1); ok(f <= 3 && S.moves.join() === 'punch', `a tap of ${len} frames: the punch lands as he lets go`, `${f} ${S.moves}`); }
  const jk = stage(); jk.mouse(A); jk.run(3); jk.key('Space'); jk.run(8); ok(jk.moves.includes('airPunch'), 'a press just before a jump is a jump kick', jk.moves.join());
  const jog = stage(); jog.key('KeyW'); jog.run(40); const v0 = jog.p.hSpeed; jog.mouse(A); jog.run(6); const v1 = jog.p.hSpeed; jog.mouse(A, false); ok(v1 > v0 * 0.9, 'a tap while moving does not slow him', `${f2(v0)} ${f2(v1)}`);
  const au = stage(); au.p.hurt(1, {}); au.run(2); au.mouse(A); au.run(4); ok(!au.p._charge, 'hurt: no wind-up'); au.run(120); ok(au.p._charge?.kind === 'bigpunch', 'but a button held through it winds up as soon as he can', au.p.state);
  const go = stage(); go.key('KeyW'); go.key('KeyC'); go.run(40); go.mouse(A); go.run(3); ok(go.moves.includes('runPunch'), 'the running punch comes on the press', go.moves.join()); go.run(90); ok(!go.p._charge && !go.moves.includes('bigPunch'), 'and that press does not charge afterwards', go.p.state);
  // the boot, however he gets there: attack a moment before crouch, or out of a slide; and a tap in a slide is still the slide kick
  { const S = stage(); S.mouse(A); S.run(5); S.key('ShiftLeft'); S.run(60); S.mouse(A, false); S.run(5); ok(S.moves.join() === 'bigKick', 'attack first, then crouch: the sky kick', S.moves.join()); clean(S, 'late crouch'); }
  for (const [len, want] of [[4, 'slideKick'], [12, 'slideKick'], [60, 'bigKick']]) { const S = stage(); S.key('KeyW'); S.run(40); S.key('ShiftLeft'); S.run(4); S.mouse(A); S.run(len); S.mouse(A, false); S.run(6); ok(S.moves.join() === want, `sliding, attack for ${len} frames: ${want}`, S.moves.join()); clean(S, want); }
  const no = stage([], { moves: { bigPunch: false, tornado: false, bigKick: false } }); hold(no, [A], 80); hold(no, [A, Q], 80); hold(no, ['ShiftLeft', A], 80); ok(!no.moves.some((m) => /big|tornado/.test(m)), 'the maker can take all three away', no.moves.join());
  const alone = stage([], { moves: { tornado: false } }); hold(alone, [A, Q], 90); ok(!alone.errs.length, 'tornado off: no harm', alone.moves.join());
}
{ // the dive gets him somewhere, the flying kick hits, and both cost him his speed (w)
  const go = (keys, z, air) => { const S = stage(z ? [W(0, z, hard(9))] : [], { floor: [200, 1, 200] }); if (z) S.foes[0].update = () => {}; let hurt = 0; const o = S.p.hurt; S.p.hurt = function (...a) { hurt++; return o.apply(this, a); };
    S.key('KeyW'); S.run(z ? 20 : 40); if (air) { S.key('Space'); S.run(18); } const from = S.p.pos.z, seen = []; if (keys !== 'A') S.key('KeyE'); if (keys === 'E,A') S.run(4); if (keys !== 'E') S.mouse(A); S.run(2); S.key('KeyE', false); S.mouse(A, false); S.key('Space', false);
    let land = 0, still = 0; S.run(90, () => { if (seen.at(-1) !== S.p.state) seen.push(S.p.state); if (!land && S.p.grounded) land = Math.abs(S.p.pos.z - from); if (S.p.hSpeed < 1) still++; }); clean(S, 'dive ' + keys); return { S, land, still, far: Math.abs(S.p.pos.z - from), seen, hurt }; };
  const d = go('E', 4.6); ok(d.S.moves.includes('dive') && !d.S.hits.length && d.S.foes[0].hp === 9, 'a dive into a foe does it no harm', JSON.stringify(d.S.hits)); ok(d.hurt > 0, 'running into one is as bad in a dive as on foot', d.hurt);
  { const S = stage([W(0, 5, hard(9))], { floor: [200, 1, 200] }); S.foes[0].update = () => {}; let hurt = 0, rolled = 0; const o = S.p.hurt; S.p.hurt = function (...a) { hurt++; return o.apply(this, a); }; S.key('KeyW'); S.run(10); S.key('ShiftLeft'); S.run(2); S.key('KeyE'); S.run(2); S.key('KeyE', false); S.run(60, () => { if (S.p.state === 'roll') rolled++; }); ok(rolled > 5 && !S.hits.length && S.foes[0].hp === 9 && hurt > 0, 'a roll into a foe does it no harm, and is as bad for him as on foot', `${rolled} ${JSON.stringify(S.hits)} ${hurt}`); }
  const k = go('E+A', 4.6); ok(k.S.hits.some((h) => h[2] >= 2), 'the flying kick does', JSON.stringify(k.S.hits));
  for (const air of [false, true]) { const D = go('E', 0, air); for (const keys of ['E+A', 'E,A']) { const K = go(keys, 0, air), t = `${keys} ${air ? 'in the air' : 'on the ground'}`; ok(K.seen.includes('flykick') && K.seen.includes('slide') && K.still > 5, t + ': it ends in a slide, down to nothing', K.seen.join('>')); ok(K.land > (keys === 'E,A' ? D.land + 1.5 : D.land - 1), t + ': its full flight', `${f2(K.land)} ${f2(D.land)}`); ok(Math.abs(K.still - D.still) < 8, t + ': as long at a standstill as after a dive', `${K.still} ${D.still}`); } }
  for (const [name, gap, first] of [['both at once', 0, 'E'], ['E first', 4, 'E'], ['attack first', 4, 'A']]) { // begun in the skid that ends a run, it leaves him free to run on (w)
    const S = stage([], { floor: [400, 1, 400] }), e = (d) => S.key('KeyE', d), a = (d) => S.mouse(A, d), [x, y] = first === 'E' ? [e, a] : [a, e]; S.key('KeyW'); S.key('KeyC'); S.run(60); S.key('KeyW', false); S.key('KeyC', false); S.run(3); const skid = S.p.state === 'brake';
    x(true); S.run(gap); y(true); S.run(2); x(false); y(false); S.key('KeyW'); const kicked = S.until(() => S.p.state === 'flykick', 10) < 10; S.until(() => S.p.grounded, 60); S.run(3); ok(skid && kicked && S.p.state === 'run' && S.p.hSpeed > 7, `flying kick out of a skid, ${name}: he runs straight on`, `${skid} ${kicked} ${S.p.state} ${f2(S.p.hSpeed)}`); clean(S, 'skid kick');
    S.key('KeyW', false); e(true); a(true); S.run(2); e(false); a(false); S.until(() => S.p.grounded && S.p.state !== 'flykick', 60); ok(S.p.state === 'slide', '... the next one, out of a run, costs him again', S.p.state); }
  { const S = stage([], { floor: [400, 1, 400] }), kick = () => { S.key('KeyE'); S.mouse(A); S.run(2); S.key('KeyE', false); S.mouse(A, false); S.until(() => S.p.state !== 'flykick' && S.p.grounded, 60); }; S.key('KeyW'); S.key('KeyC'); S.run(60); S.key('KeyW', false); S.key('KeyC', false); S.run(3); kick(); ok(S.p.state === 'brake', 'without the stick he skids to a stop on his feet', S.p.state); kick(); ok(S.p.state === 'slide', 'and a kick out of that skid is an ordinary one', S.p.state); }
  { // the boots go on hitting while he slides or skids out of it
    const S = stage([W(0, 30, hard(60))], { floor: [400, 1, 400] }), f = S.foes[0]; f.update = () => {}; S.p.hurt = () => false; S.key('KeyE'); S.mouse(A); S.run(2); S.key('KeyE', false); S.mouse(A, false); S.until(() => S.p.state === 'slide', 60); S.run(6); f.pos.set(S.p.pos.x, S.p.pos.y, S.p.pos.z + 1.6); S.run(20); ok(S.hits.some((h) => h[1] === 'fly') && S.hits.length === 1, 'a foe in the way of the slide is kicked, once', JSON.stringify(S.hits)); clean(S, 'slide hits');
    S.until(() => S.p.state === 'slide' && S.p.hSpeed < 3, 60); S.hits.length = 0; f.pos.set(S.p.pos.x, S.p.pos.y, S.p.pos.z + 1.1); S.run(20); ok(!S.hits.length, 'nearly at a standstill it no longer is');
    const R = stage([W(0, 90, hard(60))], { floor: [400, 1, 400] }), g = R.foes[0]; g.update = () => {}; R.p.hurt = () => false; R.key('KeyW'); R.key('KeyC'); R.run(60); R.key('KeyW', false); R.key('KeyC', false); R.run(3); R.key('KeyE'); R.mouse(A); R.run(2); R.key('KeyE', false); R.mouse(A, false); R.until(() => R.p.state === 'brake' && R.p.grounded, 60); R.run(8); const v = R.p.hSpeed, way = Math.sign(R.p.vel.z); g.pos.set(R.p.pos.x, R.p.pos.y, R.p.pos.z + way * 1.5); R.run(15); ok(R.hits.some((h) => h[1] === 'fly'), 'out of a skid: the boots hit through the skid that follows', `${f2(v)} ${JSON.stringify(R.hits)}`); clean(R, 'skid hits');
    const N = stage([W(0, 90, hard(60))], { floor: [400, 1, 400] }), q = N.foes[0]; q.update = () => {}; N.p.hurt = () => false; N.key('KeyW'); N.key('KeyC'); N.run(60); N.key('KeyW', false); N.key('KeyC', false); N.run(3); q.pos.set(0, 0, 0); const plain = Math.sign(N.p.vel.z); q.pos.set(N.p.pos.x, N.p.pos.y, N.p.pos.z + plain * 1.5); N.run(12); ok(!N.hits.length, 'an ordinary skid hits nobody', JSON.stringify(N.hits)); }
  const J = stage([], { floor: [200, 1, 200] }); J.key('KeyE'); J.click(A); J.key('KeyE', false); J.until(() => J.p.state === 'slide'); J.run(8); J.key('Space'); J.run(3); J.key('Space', false); ok(J.p.state === 'slide', 'no jump cuts the slide short', J.p.state); ok(J.until(() => /^jump/.test(J.p.state), 90) < 80, '... it comes as he gets up');
}
{ // what each attack does to a foe that lives through it, and to one pressed up against his back (w)
  const C = 'ShiftLeft', hold = (S, b) => { for (const x of b) S.mouse(x); S.run(45); for (const x of b) S.mouse(x, false); }, tap = (S, ...b) => { for (const x of b) S.mouse(x); S.run(2); for (const x of b) S.mouse(x, false); };
  // name, its brawl word, how, off its feet?, behind him?
  const ALL = [['punch', 'punch', (S) => tap(S, A), 0, 0], ['big punch', 'smash', (S) => hold(S, [A]), 1, 0], ['sweep', 'sweep', (S) => { S.key(C); S.run(6); tap(S, A); }, 0, 1], ['spin punch', 'whirl', (S) => tap(S, A, Q), 0, 1], ['whirl', 'twister', (S) => hold(S, [A, Q]), 0, 1], ['sky kick', 'sky', (S) => { S.key(C); S.run(6); hold(S, [A]); }, 0, 0],
    ['flying kick', 'fly', (S) => { S.key('KeyE'); tap(S, A); S.key('KeyE', false); }, 0, 0]];
  const strike = (name, z) => { const S = stage([W(0, z, hard(60))]), f = S.foes[0]; f.update = () => {}; S.p.hurt = () => false; S.p._startStrike(name, S.p._t); const pin = () => { if (!f._hit) f.pos.set(S.p.pos.x + Math.sin(S.p.yaw) * z, S.p.pos.y, S.p.pos.z + Math.cos(S.p.yaw) * z); }; S.p.yaw = 0; S.run(40, pin); return S; };
  const list = [];
  for (const [name, word, how, off, back] of ALL) {
    const S = stage([W(0, name === 'flying kick' ? 2.4 : 1.1, { hp: 60 })]), f = S.foes[0]; f.hp = 60; S.p.hurt = () => false; how(S); let down = false; S.run(100, () => { if (f.carryable) down = true; }); ok(S.hits.some((h) => h[1] === word), name + ' lands', JSON.stringify(S.hits)); ok(down === !!off, `${name}: ${off ? 'lays it on its back, to be picked up' : 'leaves it nothing to pick up'}`, down); if (down) list.push(name); clean(S, name);
  }
  for (const [name, back] of [['bigpunch', 0], ['runpunch', 0], ['slidekick', 0], ['standkick', 0], ['downpunch', 0], ['flykick', 0], ['skykick', 0], ['sweep', 1], ['whirl', 1], ['tornado', 1], ['burstkick', 1], ['flipkick', 1], ['backkick', 1], ['airwhirl', 1]]) { const S = strike(name, -0.84); ok(S.hits.length > 0 === !!back, `${name}: a foe at his back is ${back ? 'struck' : 'left alone'}`, JSON.stringify(S.hits)); ok(strike(name, 0.84).hits.length > 0, name + ': one in front of him is'); }
  { const S = stage([W(0, -0.84, hard(60))]), f = S.foes[0]; f.update = () => {}; S.p.hurt = () => false; S.p._startStrike('flipkick', S.p._t); S.p.yaw = 0; let at = 9; S.run(40, () => { if (S.hits.length) at = Math.min(at, S.p.strike?.t ?? 9); else f.pos.set(S.p.pos.x, S.p.pos.y, S.p.pos.z - 0.84); }); ok(at < 0.12, 'the flip kick reaches behind him from its first moment', at); }
  { const S = stage([W(0, -0.84, hard(9))]), f = S.foes[0]; f.update = () => {}; S.p.hurt = () => false; S.p._faceFoe = () => null; S.p._startPunch(S.p._t, false); S.run(20, () => f.pos.set(S.p.pos.x, S.p.pos.y, S.p.pos.z - 0.84)); ok(!S.hits.length, 'a punch leaves a foe at his back alone'); }
  { const S = stage([W(0.84, 0, hard(9))]), f = S.foes[0]; f.update = () => {}; S.p.hurt = () => false; S.p._faceFoe = () => null; S.p._startPunch(S.p._t, false); S.run(20, () => f.pos.set(S.p.pos.x + 0.84, S.p.pos.y, S.p.pos.z)); ok(S.hits.length > 0, 'one right beside him is hit'); }
}
{ // the endings of the ground combos throw best (w): how far a foe that lives is sent, and whether he can pick it up
  const send = (n) => { const S = stage([W(0, 1, { hp: 60 })]), f = S.foes[0], z = f.pos.z; f.hp = 60; S.p.hurt = () => false; let grab = false; if (n === 'hook') S.p._startPunch(S.p._t, false, 3, 'RRR'); else if (n === 'kick3') { S.p.pos.y = 0.3; S.p.grounded = false; S.p._kicks = 2; S.p._startPunch(S.p._t, true); } else S.p._startStrike(n, S.p._t); S.run(150, () => { if (f.carryable) grab = true; }); return [Math.abs(f.pos.z - z), grab]; };
  const best = ['flipkick', 'burstkick'].map(send), least = Math.min(...best.map((b) => b[0])); ok(least > 5.5 && best.every((b) => b[1]), 'flip kick and burst kick throw far, and he can pick the foe up', best.join(' '));
  ok(send('downpunch')[1], 'the hammer punch leaves it to be picked up'); ok(!send('hook')[1], 'the upper hook throws it up, and it lands on its feet'); for (const n of ['bigpunch', 'kick3']) { const [d, g] = send(n); ok(g && d < least, n + ' does too, but not as far', f2(d)); }
  for (const n of ['whirl', 'airwhirl', 'runpunch', 'sweep', 'slidekick', 'backkick', 'flykick', 'tornado', 'skykick', 'standkick']) { const [d, g] = send(n); ok(!g && d < (n === 'backkick' ? 5.4 : 4.2), n + ': no throw', `${f2(d)} ${g}`); }
}
{ // an attack begun in a crouch keeps him low from start to finish (w: a spiky ceiling must not reach him), and the hitbox view shows what is really tested
  const { hitview } = await import('../../../src/systems/hitview.js');
  const crouched = (roof, buttons, held, move) => {
    const S = stage([W(1.2, 0.2, { hp: 90 })]), seen = { high: 0, names: new Set() }; S.key('ShiftLeft'); S.run(20);
    if (roof === 'spikes') S.ctx.world.addCollider({ shape: 'box', offset: [0, 1.02, 0], half: [6, 6], h: 0.5, flags: { solid: false, sensor: true, hazard: 'spike' } });
    else if (roof) S.ctx.world.addCollider({ shape: 'box', offset: [0, 1.02, 0], half: [6, 6], h: 0.5, flags: { solid: true } });
    let hurt = 0; const o = S.p.hurt; S.p.hurt = function (...a) { hurt++; return o.apply(this, a); }; const watch = () => { if (S.p.body.height > 0.95) seen.high++; }; hitview.on = true;
    const go = (k) => S.run(k, () => { watch(); for (const h of hitview.shapes) if (h.owner === S.p) seen.names.add(h.name); });
    for (const b of buttons) S.mouse(b); go(held); for (const b of buttons) S.mouse(b, false); go(80); hitview.on = false; hitview.shapes.length = 0;
    const tag = `${move}, ${roof || 'open'}`;
    ok(S.moves.includes(move), tag + ': the move comes', S.moves.join()); ok(!seen.high, tag + ': never at full height', seen.high + ' frames');
    ok(!hurt && !S.p.dead, tag + ': unhurt', hurt); ok(S.hits.length > 0, tag + ': it hits'); ok(seen.names.size > 0, tag + ': the view shows it', [...seen.names].join()); clean(S, tag);
  };
  for (const roof of ['', 'spikes', 'solid']) { crouched(roof, [A], 3, 'sweepKick'); crouched(roof, [Q], 3, 'spin'); crouched(roof, [A, Q], 60, 'tornado'); }
  crouched('solid', [A], 60, 'sweepKick'); // no room for the kick into the sky
  { const S = stage([]); S.key('ShiftLeft'); S.run(20); S.ctx.world.addCollider({ shape: 'box', offset: [0, 1.02, 0], half: [6, 6], h: 0.5, flags: { solid: false, sensor: true, hazard: 'spike' } }); let hurt = 0; const o = S.p.hurt; S.p.hurt = function (...a) { hurt++; return o.apply(this, a); }; S.run(20); ok(!hurt, 'crouched under them he is safe'); S.key('ShiftLeft', false); S.run(20); ok(hurt > 0, 'the spikes of this test do hurt when he stands up'); }
  { // the hitbox view outlives him, and starting the level over
    const { guides } = await import('../../../src/gfx/playDiagnostics.js'); const S = stage([W(0, 3)]), app = { world: S.w, bodyGuide: true }, G = () => { guides(app, true); return S.w._bodyLines.layer; }, seen = () => { const l = G(); return l.parent === S.w.root && l.visible && l.children[1].geometry.drawRange.count >= 144; };
    ok(seen(), 'hitbox view: Lad and the foe are outlined'); for (let i = 0; i < 2; i++) { S.p.kill('test'); S.run(200, G); ok(!S.p.dead && seen(), 'hitbox view: still there after death ' + (i + 1)); }
    S.w.restart(); S.run(5, G); ok(seen(), 'hitbox view: still there after a restart');
    S.mouse(Q); S.run(3, G); S.mouse(Q, false); S.run(2, G); ok(S.w._bodyLines.layer.children[0].geometry.drawRange.count > 0, 'hitbox view: and still draws attacks'); hitview.on = false; hitview.shapes.length = 0;
  }
  { // the picture and the hits agree: a foe is struck exactly when its body reaches the drawn slice
    for (const [x, z] of [[0, 1.4], [0, 1.9], [0, 2.6], [1.2, 0.6], [-1.6, 0], [0, -1.2]]) { const S = stage([W(x, z, { hp: 90 })]); S.p.yaw = 0; hitview.on = true; hitview.shapes.length = 0; let reach = false; const f = S.foes[0], see = () => { const h = hitview.shapes.find((s) => s.owner === S.p && s.name === 'spin'); if (h && Math.hypot(f.pos.x - h.x, f.pos.z - h.z) <= h.r) reach = true; }; S.mouse(Q); S.run(3, see); S.mouse(Q, false); S.run(20, see); hitview.on = false; ok(reach === S.hits.length > 0, `spin at ${x}, ${z}: drawn and struck agree`, `${reach} ${S.hits.length}`); }
  }
}
console.log(`\n[fight] ${fail ? 'FAIL' : 'PASS'}: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
