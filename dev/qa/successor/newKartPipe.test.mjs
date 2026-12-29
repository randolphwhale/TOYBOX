// Half-pipes with the new kart driving (kits/kart/drive/pipe.js), at 20, 60 and 144 pictures a second: node newKartPipe.test.mjs [fps]
import { engine, makeWorld, stubInput, setInput } from '../lib.mjs';
const { registry, THREE } = await engine(); await registry.ensureAll(); const V = (x, y, z) => new THREE.Vector3(x, y, z);
const { replay } = await import('../../../src/kits/kart/drive/record.js'), { SURFACES } = await import('../../../src/parts/kit_kart_track.js');
let n = 0, bad = 0; const check = (what, ok, saw) => { n++; if (!ok) { bad++; console.log('FAIL', what, JSON.stringify(saw)); } };
const part = (id, type, pos, props = {}, yaw = 0) => ({ id, type, pos, yaw, props });
async function go(parts, from, secs, fps, hold = () => ({}), see = () => {}) {
  const w = await makeWorld({ version: 1, settings: { kartDrive: 'new' }, parts: [part('s', 'start', [60, 0, 0]), { ...part('g', 'terrain_block', [0, -2, 0]), scale: [200, 2, 200] }, part('k', 'kart_racer', [0, 0.1, -30]), ...parts] }, { noBatch: true, scene: false }), I = stubInput(); setInput(w, I);
  const e = w.entities.find((x) => x.isKart); w.player.mount(e); w.update(1 / 60); const k = e.kb; e.respawnAt(V(...from.at), from.yaw || 0); k.speed = from.speed || 20; if (k.recorder) { k.recorder.parts = []; k.recorder.now = null; }
  let t = 0, worst = 0; const was = k.pos.clone();
  for (let i = 0; i < secs * fps; i++) { const c = hold(t, k) || {}; I.kart = { go: c.go ?? 1, brake: 0, steer: c.x || 0, drift: !!c.d, tilt: 0, side: 0 }; w.update(1 / fps); t += 1 / fps; if (!from.placed || t > 0.5) worst = Math.max(worst, k.pos.distanceTo(was) - Math.max(k.speed, 26) / fps); was.copy(k.pos); see(k, t, w); }
  check(`${fps}: never jumps from place to place`, worst < 0.3, worst); check(`${fps}: stays in the world`, Number.isFinite(k.pos.x + k.speed) && k.pos.y > -1, k.pos.toArray()); return { w, k };
}
const road = [part('a', 'kt_straight', [0, 0, -40], { length: 40, width: 18 }), part('b', 'kt_straight', [0, 0, 90], { length: 60, width: 18 })], pipe = (o = {}, type = 'kt_trick_pipe') => [...road, part('p', type, [0, 0, 0], { length: 90, ...o })];
// steer to a side until he flies; press for a trick or not. What the first flight was, and what came of it
async function fly(parts, side, fps, { trick = false, x = 0.6, at = 0, speed = 20, late = 5, start = 8, more } = {}) {
  const o = { flew: 0, top: 0, air: 0, modes: [] }; let was = '';
  const r = await go(parts, { at: [at, 0.1, -8], speed }, late, fps, (t, k) => ({ x: k.mode === 'track' && !o.flew && k.pos.z > start ? side * x : 0, d: trick && k.mode === 'pipe' && k.airT > 0.15 && k.airT < 0.3 }), (k, t, w) => {
    if (k.mode === 'pipe') { if (was !== 'pipe') { o.flew++; o.from ??= [k.s, k.pipeSide, k.pipeFly]; } if (o.flew === 1) { o.air += 1 / fps; o.top = Math.max(o.top, k.pos.y); } } else if (was === 'pipe' && !o.land) o.land = { mode: k.mode, side: -Math.sign(k.u), v: k.speed, boost: k.boostT, on: k.s - o.from[0], down: k.fwd.y };
    if (k.mode !== was) o.modes.push(was = k.mode); more?.(k, t, w); }); return { ...o, ...r };
}
const run = async (fps) => {
  for (const side of [-1, 1]) for (const trick of [false, true]) {
    const o = await fly(pipe(), side, fps, { trick }); const L = o.land;
    check(`${fps}: flies off the ${side < 0 ? 'left' : 'right'} lip${trick ? ' with a trick' : ''}, high and long enough to enjoy`, o.flew >= 1 && o.top > 7 && o.air > 0.8 && o.air < 1.9, o.air + ' ' + o.top);
    check(`${fps}: comes down on the wall he left, further on, no slower, nose down`, L?.mode === 'track' && L.side === side && L.on > 4 && L.v >= o.from[2] - 0.5 && L.down < -0.1, [L, o.from]);
    check(`${fps}: ${trick ? 'a trick pays the long boost' : 'landing pays a short boost'}`, trick ? L?.boost > 1 : L?.boost > 0.3 && L.boost < 0.7, L);
  }
  { const o = await fly(pipe({ bend: 90 }), -1, fps, { x: 0.8 }), q = await fly(pipe({ bend: -90 }), -1, fps, { x: 0.5 }); check(`${fps}: the same where the pipe bends, on the inside and the outside`, [o, q].every((r) => r.land?.mode === 'track' && r.land.on > 3 && r.top > 6), [o.land, q.land]); }
  { const o = await fly([...road, part('p', 'kt_trick_pipe', [0, 0, 0], { length: 45, settle: false }), part('p2', 'kt_trick_pipe', [0, 0, 45], { length: 45, rise: false })], 1, fps, { x: 0.45, start: 16 }); check(`${fps}: flies over the join of two half-pipes`, o.land?.mode === 'track' && o.top > 7, [o.land, o.from, o.modes]); }
  { const o = await fly(pipe({ length: 50 }), 1, fps, { x: 0.55, start: 14 }); let end = o.k; check(`${fps}: flying out over the end he lands on, and near, the road`, end.pos.y < 1 && Math.abs(end.pos.x) < 12 && end.pos.z > 55, [end.pos.toArray(), o.modes]); }
  for (const walls of ['left', 'right']) { const s = walls === 'left' ? -1 : 1, o = await fly(pipe({ walls }), s, fps), q = await fly(pipe({ walls }), -s, fps, { late: 2.6 }); check(`${fps}: one wall only: he flies off the ${walls}, and drives off the open side`, o.land?.mode === 'track' && o.top > 7 && !q.flew && q.k.pos.y < 0.6, [o.land, q.modes, q.k.pos.toArray()]); }
  { let on = 0, push = 0, set = false; const o = await go(pipe({ length: 200, rise: false, settle: false }), { at: [0, 0.1, 5], placed: true }, 4, fps, (t, k) => { // put near the top, going along it and barely up
    if (!set && t > 0.3 && k.mode === 'track') { set = true; const T = k.track, xp = T.xp(T.segs[k.seg], 0, k.s); k.u = xp.left - 0.2; k.up.set(-1, 0, 0); k.fwd.set(0, 0.06, 1).normalize(); k.speed = 20; k.lat = 0; } return { x: set ? -0.12 : 0 }; }, (k) => { if (k.coping) { on += 1 / fps; push = Math.max(push, k.speed); } });
    check(`${fps}: reaching the lip gently he rides along the top, pushed on`, on > 0.4 && push > 21, [on, push, o.k.mode, o.k.u]); }
  { let last = null; await go(pipe({ length: 56.5, bend: 180, walls: 'right', width: 16, radius: 4 }), { at: [0, 0.1, 2] }, 3.35, fps, () => ({ x: 0 }), (k) => { if (k.mode === 'track' && k.s > 53) { const f = k.track.frame(k.track.segs[k.seg], k.s, {}); last = [k.u, k.fwd.dot(new k.fwd.constructor(...f.L))]; } });
    check(`${fps}: hands off round a one-sided bend, the wall hands him on along the road`, last && Math.abs(last[0]) < 8 && Math.abs(last[1]) < 0.15, last); }
  { const o = await fly(pipe({}, 'kt_halfpipe'), 1, fps); check(`${fps}: the older half-pipe piece does it too`, o.land?.mode === 'track' && o.top > 5, [o.land, o.top, o.modes]); }
  { const o = await go(pipe(), { at: [0, 0.1, 20], speed: 0 }, 5, fps, () => ({ go: 1, x: 1 })); check(`${fps}: a slow start with full steering never leaves him stuck`, o.k.speed > 8, [o.k.speed, o.k.pos.toArray(), o.k.mode]); }
  { const o = await go(pipe(), { at: [0, 0.1, 20], speed: 20 }, 3, fps, (t) => ({ go: t < 0.9 ? 1 : 0, x: t < 0.9 ? 0.6 : 0 })); check(`${fps}: letting go he rolls back down into the pipe`, o.k.pos.y < 5.5, o.k.pos.toArray()); }
  { const o = await fly(pipe(), 1, fps, { trick: true }); check(`${fps}: the last 30 seconds play back exactly`, !o.k.recorder?.parts?.length || replay(o.k, o.k.recorder.save(o.k), SURFACES) < 1e-6, 0); }
};
for (const fps of process.argv[2] ? [+process.argv[2]] : [20, 60, 144]) await run(fps);
console.log(`${n - bad} of ${n} ok`); process.exit(bad ? 1 : 0);
