// Lass (player/lass.js) is Lad with her own hair, figure and skirt: every garment goes on her and comes off without a trace, nothing on her tears
// when she moves, she costs about what he does, and he is untouched by any of it. Run: node dev/qa/successor/lass.test.mjs
import * as THREE from 'three';
import { engine, log } from '../lib.mjs';
const { kit } = await engine(), { PlayerModel } = await import('../../../src/play/PlayerModel.js'), { WARDROBE } = await import('../../../src/successor/models/wardrobe/index.js');
const { SLOTS } = await import('../../../src/play/player/ladwear.js');
let bad = 0, n = 0; const ok = (what, yes, extra = '') => { n++; if (!yes) bad++; log(`  ${yes ? 'ok  ' : 'FAIL'} ${what}${extra ? '  (' + extra + ')' : ''}`); };
const errs = []; console.error = (...a) => errs.push(a.map((x) => x?.message || String(x)).join(' '));
const lad = new PlayerModel(kit, {}), lass = new PlayerModel(kit, {}, 'lass');
const look = (pm) => { const l = []; pm.root.traverseVisible((o) => { if (o.isMesh) l.push(o); }); return l; }, tris = (pm) => look(pm).reduce((t, o) => t + (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3, 0);
ok('Lad has no skirt and no swinging hair', !lad.cloth && !lad.skirt && lad.who === 'lad');
ok('she costs about what he does', tris(lass) < tris(lad) * 1.25 && look(lass).length <= look(lad).length + 1, `${tris(lass)} triangles in ${look(lass).length} shapes, his ${tris(lad)} in ${look(lad).length}`);
ok('same skeleton', ['legs', 'arms', 'boots', 'mittens'].every((k) => lass[k].every((o, i) => o.position.equals(lad[k][i].position))) && lass.head.position.equals(lad.head.position));

const seen = () => look(lass).map((o) => o.uuid + o.material.color.getHex()).join(), before = seen(), mats = lass.mats.length, drapes = lass.cloth.drapes.length, wrong = [];
for (const slot of SLOTS) for (const id in WARDROBE[slot]) {
  lass.setOutfit({ wear: { [slot]: [id] } }); const on = seen();
  if (on === before && !['bobble', 'sweater', 'scarf', 'mittens', 'boots'].includes(id)) wrong.push(id + ' does not show');
  lass.setOutfit(null); if (seen() !== before || lass.mats.length !== mats || lass.cloth.drapes.length !== drapes || lass.limbs.arm[0].worn?.length) wrong.push(id + ' leaves something behind');
}
ok('every garment goes on her and comes off without a trace', !wrong.length, wrong.join());
{ const shown = (wear) => { lass.setOutfit({ wear }); return lass.skirt.visible; }; ok('a long coat or trousers take the place of her skirt, a short top does not', !shown({ top: ['longcoat'] }) && !shown({ top: ['robe'] }) && !shown({ bottom: ['shorts'] }) && shown({ top: ['tee'] }) && shown({ hat: ['cap'] })); }
{ const hair = (hat) => { lass.setOutfit({ wear: { hat } }); return Object.keys(lass.hair).filter((k) => lass.hair[k][0].visible).join(); }; ok('her hair follows the hat', hair(null) === 'loose' && hair(['cap']) === 'pressed' && hair(['plumehelmet']) === 'tucked', [hair(null), hair(['cap']), hair(['plumehelmet'])].join(' | ')); }

{ // through hard poses nothing flies off: every point of the skirt and hair stays near her
  lass.setOutfit(null); const far = [], v = new THREE.Vector3(), p = { pos: new THREE.Vector3(), vel: new THREE.Vector3(), yaw: 0, state: 'idle', stateTime: 0, grounded: true, scale: 1, iframes: 0, model: null };
  for (const [state, y, z, ground] of [['idle', 0, 0, 1], ['run', 0, 11, 1], ['jump', 9, 6, 0], ['fall', -25, 0, 0], ['crouch', 0, 2, 1], ['spin', 0, 0, 1], ['dive', -4, 12, 0], ['hurt', 3, -4, 0]]) {
    Object.assign(p, { state, stateTime: 0, grounded: !!ground, isSpinning: state === 'spin' }); p.vel.set(0, y, z);
    for (let i = 0; i < 40; i++) { p.yaw += state === 'spin' ? 0.6 : 0; lass.update(1 / 60, p); p.stateTime += 1 / 60; }
    for (const m of [lass.skirt, lass.hair.pressed[0]]) { const q = m.geometry.attributes.position; for (let i = 0; i < q.count; i++) if (!(v.fromBufferAttribute(q, i).length() < 0.85)) { far.push(state); break; } }
  }
  ok('skirt and hair stay on her in every pose', !far.length, far.join());
}
{ const f = lass.cloth.falls[0], P = f.mesh.geometry.attributes.position.array, front = (sg) => { let z = -9; for (let i = 0; i < P.length; i += 3) if (P[i] * sg > 0.2 && P[i + 1] < -0.2) z = Math.max(z, P[i + 2]); return z; };
  f.set(0, 0); const l = front(1), r = front(-1); f.set(0, 0, 1, 0); ok('her hair goes behind an arm she raises, and only on that side', front(1) < l - 0.1 && Math.abs(front(-1) - r) < 1e-6); f.set(0, 0); }
{ // who plays: the start piece says; an area that does not say follows the level's main area
  const { whoPlays, newRoom, room, switchRoom } = await import('../../../src/game/Areas.js'), L = (props) => ({ version: 1, settings: {}, ext: {}, parts: [{ id: 's', type: 'start', pos: [0, 0, 0], props }] });
  const l = L({ who: 'lass' }), id = newRoom(l, 'Loft'), at = [whoPlays(l)]; switchRoom(l, id); at.push(whoPlays(l)); l.parts = l.parts.filter((p) => p.type !== 'start'); at.push(whoPlays(l)); l.parts.push({ id: 'n', type: 'start', pos: [0, 0, 0], props: { who: 'lad' } }); at.push(whoPlays(l));
  ok('she stays herself in another area, unless it says otherwise', at.join() === 'lass,lass,lass,lad' && whoPlays(L({})) === 'lad' && whoPlays({}) === 'lad' && !!room(l, 'main'), at.join()); }
ok('no errors', !errs.length, errs.slice(0, 3).join(' | '));
log(bad ? `\n${bad} of ${n} FAILED` : `\nAll ${n} checks passed.`); process.exit(bad ? 1 : 0);
