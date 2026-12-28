// Rails, bounce walls and wings with the new kart driving (kits/kart/drive/flow.js), at 20, 60 and 144 pictures a second.
import { engine, makeWorld, stubInput, setInput } from '../lib.mjs';
const { registry, THREE } = await engine(); await registry.ensureAll(); const V = (x, y, z) => new THREE.Vector3(x, y, z);
const { replay } = await import('../../../src/kits/kart/drive/record.js'), { SURFACES } = await import('../../../src/parts/kit_kart_track.js');
let n = 0, bad = 0; const check = (what, ok, saw) => { n++; if (!ok) { bad++; console.log('FAIL', what, saw); } };
const base = (extra) => ({ version: 1, settings: { kartDrive: 'new' }, parts: [{ id: 's', type: 'start', pos: [40, 0, 0] }, { id: 'g', type: 'terrain_block', pos: [0, -2, 0], scale: [150, 2, 150], props: {} }, { id: 'k', type: 'kart_racer', pos: [0, 0.1, 0] }, ...extra] });
const mk = async (extra) => { const w = await makeWorld(base(extra), { noBatch: true, scene: false }), I = stubInput(); setInput(w, I); const e = w.entities.find((x) => x.isKart); w.player.mount(e); w.update(1 / 60); return { w, I, e, k: e.kb }; };
// from: where and which way; hold(t, k) -> { d: drift key, x: steer, tilt, side }; see(k, t) after each step
async function go(extra, from, secs, fps, hold = () => ({}), see = () => {}) {
  const { w, I, e, k } = await mk(extra); e.respawnAt(from.at, from.yaw || 0); k.speed = from.speed || 20; k.recorder.parts = []; k.recorder.now = null; let t = 0, worst = 0, was = k.pos.clone(), wasV = 0;
  for (let i = 0; i < secs * fps; i++) { const c = hold(t, k) || {}; I.kart = { go: 1, brake: 0, steer: c.x || 0, drift: !!c.d, tilt: c.tilt || 0, side: c.side || 0 }; wasV = Math.max(k.speed, 22); w.update(1 / fps); t += 1 / fps; worst = Math.max(worst, k.pos.distanceTo(was) - (Math.max(wasV, k.speed) * 1.25 + Math.abs(k.v3.y)) / fps); was = k.pos.clone(); see(k, t); }
  check(`${fps}: never jumps from place to place`, worst < 0.75, worst); check(`${fps}: stays in the world`, Number.isFinite(k.pos.x + k.speed) && k.pos.y > -1, k.pos.toArray()); return { w, e, k };
}
const rail = (o = {}, id = 'r', pos = [0, 0, 20]) => ({ id, type: 'kt_grind_rail', pos, props: { length: 40, ...o } });
const kick = [{ id: 't', type: 'kt_straight', pos: [0, -0.1, -40], props: { length: 40, width: 16 } }, { id: 'j', type: 'kt_trick_ramp', pos: [0, -0.1, 0], props: { width: 16 } }];
const ends = {};
const run = async (fps) => {
  for (const x of [0, 0.9, -0.9]) for (const bend of [0, 60, -60]) { // onto the low end, a little beside it, to the far end
    let on = 0, left = null, tier = 0, off = 0; await go([rail({ bend })], { at: V(x, 0.1, 5) }, 4, fps, undefined, (k, t) => { if (k.mode === 'rail') { on += 1 / fps; tier = Math.max(tier, k.tier); off = Math.max(off, k.gapT > 0 ? 0 : 0); } else if (on && left === null) left = { v: k.speed, boost: k.boostT }; });
    check(`${fps}: drives onto a rail ${x} m beside it, bend ${bend}`, on > 1.5 && on < 2.3 && tier >= 2 && left?.boost > 0.5 && left.v > 19, { on, tier, left });
  }
  { let on = 0; await go([rail()], { at: V(2.2, 0.1, 5) }, 3, fps, undefined, (k) => { on += k.mode === 'rail'; }); check(`${fps}: passing beside a rail leaves him alone`, !on, on); }
  { let on = 0; await go([rail()], { at: V(-14, 0.1, 40), yaw: Math.PI / 2 }, 2, fps, undefined, (k) => { on += k.mode === 'rail'; }); check(`${fps}: driving across a rail does not take him`, !on, on); }
  for (const side of [-1, 1]) for (const how of ['button', 'steer']) { // a jump to a side, onto a second rail or the ground
    const second = rail({ length: 60, ends: 'high' }, 'r2', [-side * 5, 0, 25]); let seen = [], trick = 0, hop = null; await go([rail(), second], { at: V(0, 0.1, 5) }, 3.4, fps, (t, k) => ({ d: k.railId === 'r' && k.railS > 14 && k.railS < 20, side: how === 'button' ? side : 0, x: how === 'steer' && k.railId === 'r' ? side : 0 }), (k) => { const m = k.mode === 'rail' ? k.railId : k.airborne ? 'air' : 'ground'; if (m !== seen.at(-1)) seen.push(m); trick ||= k.tricked; });
    check(`${fps}: jumps off to the ${side < 0 ? 'left' : 'right'} by ${how} and lands on the rail beside`, trick && seen.join(' ').includes('r air r2'), seen);
  }
  { let hops = 0, stays = true, paid = 0; await go([rail()], { at: V(0, 0.1, 5) }, 2.4, fps, (t, k) => ({ d: k.mode === 'rail' && k.railS > 10 && k.railS < 14 }), (k) => { hops = Math.max(hops, k.lift); if (k.railS > 12 && k.railS < 35 && k.mode !== 'rail') stays = false; if (k.mode === 'rail') paid = Math.max(paid, k.boostT); }); check(`${fps}: a trick on the rail stays on the rail and gives a boost`, hops > 0.8 && stays && paid > 0.4, { hops, stays, paid }); }
  // walls: from a ramp, along it, and off with a leap, or down by itself
  const wall = (x, z, id = 'w', o = {}) => ({ id, type: 'kt_wall_run', pos: [x, 0, z], props: { length: 40, ...o } });
  for (const leap of [true, false]) {
    let on = 0, hits = 0, was = '', top = 0, after = null, low = 99; const r = await go([...kick, wall(-7.2, 30)], { at: V(-2.6, 0.3, -12), yaw: -0.12 }, 3.4, fps, (t, k) => ({ d: leap && k.mode === 'wall' && k.wallRunT > 0.45 }), (k) => { if (k.mode === 'wall') { on += 1 / fps; if (was !== 'wall') hits++; top = Math.max(top, k.pos.y); low = Math.min(low, k.speed); } else if (on && !k.airborne && !after) after = { x: k.pos.x, v: k.speed, boost: k.boostT }; was = k.mode; });
    check(`${fps}: runs along a wall ${leap ? 'and leaps off it with a boost' : 'for a moment and comes down by itself'}`, hits === 1 && low > 17 && (leap ? on > 0.4 && on < 0.65 && after?.x > -3 && after.boost > 0.4 : on > 1.2 && on < 3.2 && after && after.boost <= 0) && after.v > 17, { on, hits, low, top, after }); void r;
  }
  { let hops = []; await go([...kick, wall(-7.2, 30), wall(-0.4, 48, 'w2', { height: 10 })], { at: V(-2.6, 0.3, -12), yaw: -0.12 }, 3.6, fps, (t, k) => ({ d: k.mode === 'wall' && k.wallRunT > 0.4 }), (k) => { const m = k.mode === 'wall' ? (k.wallN.x > 0 ? 'left' : 'right') : 'off'; if (m !== hops.at(-1)) hops.push(m); }); check(`${fps}: leaps from one wall to the one across`, hops.join(' ').startsWith('off left off right off'), hops); }
  for (const x of [0, 1]) { let on = 0; await go([...kick, wall(-5, 30)], { at: V(0, 0.3, -12) }, 2.4, fps, (t, k) => ({ x: x && k.airborne ? 1 : 0 }), (k) => { on += k.mode === 'wall'; }); check(`${fps}: a wall 4 m beside his jump ${x ? 'draws him in when he steers at it' : 'leaves him alone while he flies straight'}`, !!on === !!x, on); }
  { let on = 0; await go([wall(-7.2, 30)], { at: V(-3, 0.1, 5), yaw: -0.25 }, 2, fps, undefined, (k) => { on += k.mode === 'wall'; }); check(`${fps}: a wall touched from the ground is only a wall`, !on, on); }
  { let on = 0; await go([...kick, { id: 'b', type: 'terrain_block', pos: [0, 0, 24], scale: [10, 8, 1], props: {} }], { at: V(0, 0.3, -12) }, 2, fps, undefined, (k) => { on += k.mode === 'wall'; }); check(`${fps}: head on it is only a wall`, !on, on); }
  { let on = 0, top = 0; await go([...kick, wall(-7.2, 50, 'w', { length: 120, height: 12 })], { at: V(-2.6, 0.3, -12), yaw: -0.12 }, 6, fps, (t, k) => ({ x: k.mode === 'wall' ? 1 : 0 }), (k) => { if (k.mode === 'wall') { on += 1 / fps; top = Math.max(top, k.pos.y); } }); check(`${fps}: steering into a long wall climbs it, and he stays for three seconds at most`, on > 2.8 && on < 3.2 && top > 4, { on, top }); }
  // the charged jump
  for (const [hold, x, n] of [[0.95, 0, 1], [1.7, 1, 2], [2.6, -1, 3], [0.4, 0, 0]]) {
    let top = 0, air = 0, tier = 0, boost = 0, down = false, at = null; await go([], { at: V(0, 0.1, 5) }, 4.5, fps, (t, k) => ({ d: t < hold + 0.5 && t > 0.5, x: t > hold + 0.5 - 1.5 / fps && t < hold + 0.55 ? x : 0 }), (k) => { if (k.airborne) { air += 1 / fps; top = Math.max(top, k.pos.y); at = Math.atan2(k.v3.x, k.v3.z); } else if (air > 0.2) { down = true; boost = Math.max(boost, k.boostT); } tier = Math.max(tier, k.tier); });
    check(`${fps}: held ${hold} s driving straight, let go: ${n ? 'a jump at level ' + n : 'no jump'}`, tier === n && (n ? top > 1.2 && top < 5 && down && boost > 0.4 && (x ? Math.sign(at) === -x : Math.abs(at) < 0.02) : air < 0.1), { top, air, tier, boost, at });
  }
  // wings
  const panel = (o = {}) => [{ id: 'p', type: 'kt_glide_panel', pos: [0, 0, 20], props: o }]; const fly = async (tilt, x = 0, extra = {}, more = []) => { let air = 0, top = 0, land = null, opened = 0, turn = 0, v = 0; await go([...panel(extra), ...more], { at: V(0, 0.1, 5) }, 12, fps, (t, k) => ({ tilt, x: k.gliding && k.glideT < 0.7 ? x : 0, d: extra.tuck && k.gliding }), (k) => { if (k.gliding) { opened = 1; air += 1 / fps; top = Math.max(top, k.pos.y); turn = Math.atan2(k.v3.x, k.v3.z); v = k.speed; } else if (opened && !land) land = { z: k.pos.z, x: k.pos.x, v: k.speed, was: v, mode: k.mode, air: k.airborne }; }); return { air, top, land, opened, turn }; };
  const level = await fly(0), up = await fly(1), down = await fly(-1), right = await fly(0, 1), left = await fly(0, -1), tuck = await fly(0, 0, { tuck: 1 }); (ends[fps] = [level.land?.z, up.land?.z, up.top, level.top, down.land?.z, right.land?.x]);
  check(`${fps}: the panel opens the wings, and he lands at the speed he flew`, level.opened && level.air > 2 && level.air < 5 && level.land && !level.land.air && level.land.v > level.land.was * 0.95, level);
  check(`${fps}: nose up flies higher and further, but only a little higher`, up.top > level.top + 2 && up.top < level.top + 9 && up.land.z > level.land.z + 15 && up.air < 8.5, [up, level]);
  check(`${fps}: nose down and tucked wings come down sooner`, down.land.z < level.land.z - 15 && tuck.land.z < level.land.z - 8, [down, tuck, level]);
  check(`${fps}: he steers both ways alike`, right.land.x < -10 && left.land.x > 10 && Math.abs(right.land.x + left.land.x) < 1.5, [right, left]);
  { const f = await fly(0, 0, {}, [{ id: 'w', type: 'kt_wall_run', pos: [2, 0, 70], yaw: 20, props: { length: 60, height: 12 } }]); check(`${fps}: a wall in his way turns him along it`, f.land && f.land.v > 12, f); }
  { let g = 0; await go(kick, { at: V(0, 0.3, -12) }, 3, fps, undefined, (k) => { g += k.gliding; }); check(`${fps}: an ordinary ramp opens no wings`, !g, g); }
  { let g = 0; await go([{ id: 't', type: 'kt_straight', pos: [0, -0.1, -10], props: { length: 90, width: 16 } }, ...panel()], { at: V(0, 0.3, 5) }, 3, fps, undefined, (k) => { g += k.gliding; }); check(`${fps}: a panel works on a track piece too`, g > 20 * fps / 20 * 0.5, g); }
};
const only = +process.argv[2]; for (const fps of only ? [only] : [20, 60, 144]) await run(fps);
if (!only) for (const f of [20, 144]) ends[f].forEach((v, i) => check(`the same flight at ${f} pictures a second (${i})`, Math.abs(v - ends[60][i]) < Math.max(1, Math.abs(ends[60][i]) * 0.06), [v, ends[60][i]]));
if (!only || only === 60) { // a saved drive over all three plays back exactly, whichever moment it starts from
  const lv = [...kick, rail({ length: 30 }, 'r', [1.9, 0, 60]), { id: 'w', type: 'kt_wall_run', pos: [-7.2, 0, 30], props: { length: 40 } }, { id: 'p', type: 'kt_glide_panel', pos: [0, 0, 100], props: {} }], from = { at: V(-2.6, 0.3, -12), yaw: -0.12 };
  const a = await go(lv, from, 9, 60, (t, k) => ({ d: k.mode === 'wall' && k.wallRunT > 0.4, x: t > 1.6 && k.mode === 'free' && !k.airborne ? Math.max(-1, Math.min(1, (k.pos.x + 20 * Math.sin(k.yaw)) * 0.4)) : 0, tilt: Math.sin(t * 2) })), b = await mk(lv), data = JSON.parse(JSON.stringify(a.k.recorder.save(a.k, {})));
  const modes = new Set(); check('a saved drive over all three replays exactly', replay(b.k, data, SURFACES, (k) => modes.add(k.gliding ? 'wings' : k.mode)) < 1e-6 && modes.has('wall') && modes.has('rail') && modes.has('wings'), [...modes]);
  for (const cut of [1, 2, 3, 4, 5, 6, 7]) { const c = await mk(lv), part = { ...data, parts: data.parts.slice(cut) }; const off = replay(c.k, part, SURFACES); check(`and from second ${cut}`, off < 1e-6, off); }
}
console.log(`${n - bad} of ${n} ok`); process.exit(bad ? 1 : 0);
