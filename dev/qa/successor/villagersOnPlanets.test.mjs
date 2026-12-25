// Villagers, quest givers and companions stand on planets as enemies do, under the planet's one switch ("Turn enemies and villagers").
//   node villagersOnPlanets.test.mjs
import { engine, makeWorld, stubInput, setInput } from '../lib.mjs';
const { registry, THREE } = await engine(); await registry.ensureAll();
const V = THREE.Vector3, Q = THREE.Quaternion, UP = new V(0, 1, 0); let bad = 0, n = 0;
const ok = (yes, name, more = '') => { n++; if (!yes) bad++; console.log(yes ? '  ok  ' : '  FAIL', name, more); };
const part = (id, type, pos, props = {}, scale = [1, 1, 1]) => ({ id, type, pos, rot: 0, yaw: 0, scale, props });
const FOLK = registry.allDefs().filter((d) => d.npc || /^rpg_(quest_giver|companion_recruit)$/.test(d.id)).map((d) => d.id);
const sit = (parts, settings = {}) => makeWorld({ name: 'v', version: 1, settings: { killY: -400, ...settings }, ext: { home: { v: 1 } }, parts: [part('s', 'start', [0, .1, 60]), part('g', 'terrain_block', [0, -1, 60], {}, [2, 1, 2]), ...parts] }, { noBatch: true });
const run = (w, s, each) => { for (let i = 0; i < s * 60; i++) { w.update(1 / 60); each?.(i); } };
const get = (w, id) => w.entities.find((e) => e.part?.id === id), feet = (e) => UP.clone().applyQuaternion(e.gravityFrame?.q || new Q());
// ---- everybody, all over a ball: on top, on its sides, underneath
const R = 8, mid = new V(0, 20, 0), ball = (props = {}, type = 'gravity_planetoid') => part('p', type, [0, 12, 0], { enemies: true, ...props });
const spots = [[0, 1, 0], [1, 0, 0], [0, 0, 1], [-.7, -.7, 0], [0, -1, 0]].map((d) => new V(...d).normalize());
{
  const fell = [], tilted = []; let seen = 0;
  for (let k = 0; k < FOLK.length; k += 5) {
    const ids = FOLK.slice(k, k + 5), w = await sit([ball(), ...ids.map((t, i) => part('n' + i, t, spots[(i + k / 5) % 5].clone().multiplyScalar(R + .05).add(mid).toArray()))]);
    const folk = ids.map((_, i) => get(w, 'n' + i)), off = folk.map(() => 0); folk.forEach((e) => { e.alwaysActive = true; });
    run(w, 6, () => folk.forEach((e, i) => { off[i] = Math.max(off[i], e.pos.distanceTo(mid) - R); }));
    folk.forEach((e, i) => { seen++; if (!(off[i] < 1.2 && e.pos.distanceTo(mid) > R - .3)) fell.push(`${ids[i]} ${off[i].toFixed(1)}`); if (feet(e).dot(e.pos.clone().sub(mid).normalize()) < .97) tilted.push(ids[i]); }); w.dispose?.();
  }
  ok(seen > 20 && !fell.length, `all ${seen} characters stay on a Planetoid, whichever side they start on`, fell.slice(0, 6).join('; ')); ok(!tilted.length, 'and stand up straight on it', tilted.slice(0, 6).join('; '));
}
const WHO = 'npc_meadow_baker', under = [0, 12 - .05, 0];
for (const [name, field] of [['a piece made into a planet', part('p', 'land_donut', [0, 12, 0], { planet: true })], ['a Gravity Shape round a block', null], ['a Planetoid', ball()]]) {
  const parts = field ? [field] : [part('b', 'terrain_block', [0, 12, 0], {}, [1, 6, 1]), part('p', 'gravity_shape', [0, 12, 0], {}, [1.5, 1.5, 1.5])];
  const w = await sit([...parts, part('n', WHO, name.includes('made') ? [4, 11.9, 0] : under)]), e = get(w, 'n'); e.alwaysActive = true; const at = e.pos.clone(); run(w, 8);
  ok(e.body.grounded && e.pos.distanceTo(at) < 9 && e.pos.y > 5, `under ${name}: stands there`, `${e.pos.toArray().map((v) => v.toFixed(1))}`); w.dispose?.();
}
// ---- the switch, and levels from the old game
for (const [name, field, settings, stays] of [
  ['switched off, he falls', ball({ enemies: false }), {}, false],
  ['an old game\'s planet leaves him alone, as before', ball({}, 'gravity_planet'), { pieces: { v: 10, from: 'legacy' } }, false],
  ['a planet of today in an old level holds him', part('p', 'terrain_block', [0, 12, 0], { planet: true }, [1, 6, 1]), { pieces: { v: 10, from: 'legacy' } }, true]]) {
  const w = await sit([field, part('n', WHO, under)], settings), e = get(w, 'n'); if (e) e.alwaysActive = true; run(w, 3); ok(stays === (!!e?.alive && e.pos.y > 8), name, e?.pos.y.toFixed(1)); w.dispose?.();
}
// ---- newly placed, a Planetoid holds everyone (the editor writes the usual values in). One that says nothing is from before that, and does not
{
  const spec = registry.getDef('gravity_planetoid').props.enemies, old = part('p', 'gravity_planetoid', [0, 12, 0]);
  ok(spec.default === true && spec.defaultFor(old) === false && registry.getDef('gravity_planet').props.enemies.default === false, 'the switch starts On for a new Planetoid, and shows Off on an older one');
  for (const [name, p, stays] of [['on a newly placed Planetoid he stays', part('p', 'gravity_planetoid', [0, 12, 0], { enemies: spec.default }), true], ['off one from before he falls, as he did', old, false]]) {
    const w = await sit([p, part('n', WHO, under)]), e = get(w, 'n'); if (e) e.alwaysActive = true; run(w, 3); ok(stays === (!!e?.alive && e.pos.y > 8), name, e?.pos.y.toFixed(1)); w.dispose?.();
  }
}
// ---- one on the ordinary ground a planet stands on stays on that ground
{
  const w = await sit([part('l', 'terrain_block', [0, -1, 0], {}, [4, 1, 4]), part('p', 'land_acorn', [0, 0, 0], { planet: true }), part('n', WHO, [6, .05, 0], { wander: 0 })]), e = get(w, 'n'); e.alwaysActive = true; run(w, 4);
  ok(Math.abs(e.pos.y) < .1 && feet(e).y > .99, 'on the ground beside a planet he keeps standing on the ground', e.pos.toArray().map((v) => v.toFixed(1)).join()); w.dispose?.();
}
// ---- wandering, talking to Lad, being hit, all head down
{
  const w = await sit([ball(), part('n', WHO, under, { wander: 6 })]), e = get(w, 'n'), p = w.player, si = stubInput(); setInput(w, si); e.alwaysActive = true; p.invincible = true;
  let far = 0, walked = 0; const last = e.pos.clone(); run(w, 40, () => { walked += e.pos.distanceTo(last); last.copy(e.pos); far = Math.max(far, Math.abs(e.pos.distanceTo(mid) - R)); });
  ok(walked > 3 && far < .4, 'underneath, he takes his walks', `${walked.toFixed(1)} m, never more than ${far.toFixed(2)} m off the ground`);
  const u = feet(e), side = new V(1, 0, 0).applyQuaternion(e.gravityFrame.q); const beside = () => { p.pos.copy(mid).add(e.pos.clone().sub(mid).addScaledVector(side, 1.3).setLength(R + .05)); p.vel.set(0, 0, 0); }; e.wanderR = 0; beside(); run(w, 1); beside(); run(w, .3);
  si.action.pressed = si.action.held = true; w.update(1 / 60); si.action.pressed = si.action.held = false; run(w, .5);
  ok(e.talking && feet(p).dot(u) > .9, 'Lad talks to him there', `talking ${e.talking}, ${p.pos.distanceTo(e.pos).toFixed(1)} m apart, near ${!!w.ctx._npcHub?.near}, upright ${feet(p).dot(u).toFixed(2)}, ${p.state}`); w.ctx._npcHub?.closePanel(); run(w, .5);
  e.onHit({ kind: 'punch', from: p, damage: 1 }, w.ctx); far = 0; run(w, 5, () => { far = Math.max(far, e.pos.distanceTo(mid) - R); }); ok(far < 2 && e.body.grounded, 'hit, he runs off and stays on the planet', far.toFixed(2)); w.dispose?.();
}
// ---- the home system's Villager, who follows a day of her own
{
  const at = (x, y, z) => new V(x, y, z).setLength(R + .02).add(mid).toArray();
  const w = await sit([ball(), part('n', 'home_villager', at(.3, -1, 0)), ...['plaza', 'bench', 'garden', 'field', 'pond', 'shop', 'home', 'museum'].map((kind, i) => part('q' + i, 'home_spot', at(-.8, -.6, .3), { kind }))]), e = get(w, 'n'), from = e.pos.clone(); let off = 0, tilt = 1;
  run(w, 14, () => { off = Math.max(off, Math.abs(e.pos.distanceTo(mid) - R)); tilt = Math.min(tilt, feet(e).dot(e.pos.clone().sub(mid).normalize())); });
  ok(from.distanceTo(e.pos) > 3 && off < .3 && tilt > .97, 'a Villager with a day of her own walks to where she is due, over the underside', `${from.distanceTo(e.pos).toFixed(1)} m, ${off.toFixed(2)} m off the ground`); w.dispose?.();
}
console.log(bad ? `villagersOnPlanets: ${bad} of ${n} FAILED` : `villagersOnPlanets: all ${n} ok`); process.exit(bad ? 1 : 0);
