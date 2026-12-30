// Lass (player/lass.js) is Lad with her own hair, figure and skirt: every garment goes on her and comes off without a trace, nothing on her tears
// when she moves, she costs about what he does, and he is untouched by any of it. Run: node dev/qa/successor/lass.test.mjs
import * as THREE from 'three';
import { engine, log } from '../lib.mjs';
const { kit, registry } = await engine(), { PlayerModel } = await import('../../../src/play/PlayerModel.js'), { WARDROBE } = await import('../../../src/successor/models/wardrobe/index.js');
const { SLOTS, cleanWear, wardrobeOf } = await import('../../../src/play/player/ladwear.js');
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
{ // her own skirt: hers to colour, and on Lad it means his own shorts
  const c = '#d8437a', wear = cleanWear({ bottom: ['bellskirt', c] }), at = (m) => '#' + m.material.color.getHexString(); lass.setOutfit({ wear }); lad.setOutfit({ wear }); const hers = lass.skirt.visible && at(lass.skirt) === c, his = lad.wearParts.bottom.every((o) => o.visible); lass.setOutfit(null); lad.setOutfit(null);
  ok('her skirt takes a colour, and only she can choose it', hers && his && at(lass.skirt) !== c && Object.keys(wardrobeOf('bottom', 'lass'))[0] === 'bellskirt' && !('bellskirt' in wardrobeOf('bottom', 'lad'))); }
{ const { createWardrobe } = await import('../../../src/systems/wardrobe.js'), has = (who, from) => { const W = createWardrobe({ level: { parts: [{ type: 'start', props: { who } }], settings: { wardrobe: { from } } }, player: { model: { who, setWear() {} } } }); return [W.choices('bottom').map((v) => v[0]), W.wearing('bottom:' + (who === 'lass' ? 'bellskirt' : 'shorts')), W.owns('bottom:shorts')]; };
  const [a, on, sh] = has('lass', 'found'), [b, onb, shb] = has('lad', 'found'), [c] = has('lass', 'all'), [d] = has('lad', 'all'); ok('in play her own is her skirt and shorts are something to find, and his own are his shorts', a.join() === 'bellskirt' && on && !sh && b.join() === 'shorts' && onb && shb && c.includes('shorts') && d[0] === 'shorts' && !d.includes('bellskirt'), [a, b, c.length, d.length].join(' | ')); }
{ // a garment is only itself, so that anything can be worn with anything: it stays on its own part of the body, and nothing of it is another garment
  const { garment, put, wide } = await import('../../../src/successor/models/wardrobe/parts.js'), K = await import('../../../src/successor/models/kit.js'), OWNS = { hat: /hat|H$/, face: /H$/, neck: /spine/, back: /spine/, top: /spine|arm/, hands: /hand/, bottom: /hips|spine|leg/, legs: /leg/, shoes: /foot/ }, wrong = [];
  const worn = (fn, trousers) => { const l = [], J = new Proxy({}, { get: (o, k) => k }), P = { D: { hip: 0.345, neck: 0.755, shX: 0.205, shY: 0.655, a1: 0.11, a2: 0.1, hipX: 0.128, t1: 0.11, ankle: 0.115, head: 0.35 }, J, G: { H: 'H', hat: new THREE.Group() }, over: 0, trousers, each(f) { f('L', -1); f('R', 1); }, add(g, m, at) { l.push([typeof at === 'string' ? at : 'hat', m.color.getHexString()]); return new THREE.Mesh(g, m); } }; fn(P, fn.colours); return l; };
  const check = (slot, id, fn) => { const l = worn(fn, false), skin = 'ffcf9e'; for (const [at] of l) if (!OWNS[slot].test(at)) wrong.push(`${id} reaches the ${at}`);
    const cloth = (re) => new Set(l.filter(([at, c]) => re.test(at) && c !== skin).map((x) => x[1])), body = cloth(/spine|hips/); for (const c of cloth(/^(arm|leg)/)) if (body.size && !body.has(c) && !body.has('ffffff')) wrong.push(`${id} has ${slot === 'bottom' ? 'tights or trousers' : 'a shirt'} of its own under it`);
    if (slot === 'bottom' && fn.leaves.includes('legs') === cloth(/^leg/).size > 0) wrong.push(`${id}: a skirt says leaves: ['legs'], trousers do not`); };
  for (const slot in WARDROBE) for (const id in WARDROBE[slot]) check(slot, id, WARDROBE[slot][id]);
  ok('every garment is only itself', !wrong.length, wrong.join(' | '));
  // under everything: black shorts for both and a sports top for her, the same whatever they wear
  const BLACK = '2b2b36', shapes = (pm, wear) => { pm.setOutfit({ wear }); const n = look(pm).filter((o) => o.material.color.getHexString() === BLACK).length; pm.setOutfit(null); return n; }, T = WARDROBE.top;
  const band = () => garment('Test top', ['#d8437a'], (P, [c], b) => put(P, K.loft(wide([[0.1, 0.3, 0.28], [0.3, 0.23, 0.21]], b), { seg: 14, rings: 3 }), c, P.J.spine), { leaves: ['body'] });
  T.t_a = band(); const see = [[lass, null], [lad, null], [lass, ['t_a']], [lad, ['t_a']], [lass, ['tee']]].map(([pm, top]) => shapes(pm, { top }) - shapes(pm, {})); delete T.t_a;
  ok('her sports top is on under every top and he has a bare chest', see.join() === '1,0,1,0,0', see.join());
  ok('no clothes at all: shorts for him, briefs for her', shapes(lad, { bottom: null }) === 3 && shapes(lass, { bottom: null }) === 1, [shapes(lad, { bottom: null }), shapes(lass, { bottom: null })].join()); }
{ // her hair is closed over the top of her head: no holes for the scalp to flicker through (where one lock lies over the next, too)
  const { lassHair } = await import('../../../src/play/player/lass.js'), holes = [];
  for (const { part, geo } of lassHair()) { const p = geo.attributes.position, ix = geo.index.array, id = new Map(), m = new Map(), at = [];
    const v = (i) => { const k = [p.getX(i), p.getY(i), p.getZ(i)].map((x) => Math.round(x * 1e4)).join(); if (!id.has(k)) { id.set(k, id.size); at.push(p.getY(i)); } return id.get(k); };
    for (let t = 0; t < ix.length; t += 3) for (let e = 0; e < 3; e++) { const a = v(ix[t + e]), b = v(ix[t + (e + 1) % 3]), k = Math.min(a, b) + ',' + Math.max(a, b); m.set(k, (m.get(k) || 0) + 1); }
    const open = [...m].filter(([k, c]) => c === 1 && k.split(',').every((q) => at[q] > 0.27)).length; if (open) holes.push(`${part}: ${open} open edges`); }
  ok('her hair has no holes over the top of her head', !holes.length, holes.join(', ')); }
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
{ // folded legs: her skirt goes out over them as one piece of cloth (no separate pieces round her legs), and it is an ordinary skirt again when she stands
  lass.setOutfit(null); const p = { pos: new THREE.Vector3(), vel: new THREE.Vector3(), yaw: 0, state: 'idle', stateTime: 0, grounded: true, scale: 1, iframes: 0, model: null }, d = lass.cloth.drapes[0];
  const go = (state) => { p.state = state; p.stateTime = 0; for (let i = 0; i < 60; i++) { lass.update(1 / 60, p); p.stateTime += 1 / 60; } return Math.max(...[0, 1, 23].map((k) => d.ang[k] - d.rest[k])); }, own = new Set(); lass.legs.forEach((g) => g.traverse((x) => { if (x.isMesh) own.add(x); }));
  const a = go('idle'), b = go('crouch'), c = go('idle'), extra = lass.legs.some((g) => { let x = false; g.traverse((o) => { if (o.isMesh && !own.has(o)) x = true; }); return x; });
  ok('her skirt goes out over her knees when she crouches, as one piece, and falls back when she stands', a < 0.05 && b > 0.5 && c < 0.05 && !extra && !('lap' in lass), [a, b, c].map((x) => x.toFixed(2)).join()); }
{ // Shallow clipping in the one-heart idle can fall between the samples below.
  // Trace the outer panel edges in both directions to catch a leg crossing either way.
  const m = new PlayerModel(kit, {}, 'lass'), p = { hearts: 1, pos: new THREE.Vector3(), vel: new THREE.Vector3(), yaw: 0, state: 'idle', stateTime: 0, grounded: true, scale: 1, iframes: 0 };
  const legs = m.limbs.leg.map(l => l.mesh), P = m.skirt.geometry.attributes.position, rows = 9;
  const ray = new THREE.Raycaster(), a = new THREE.Vector3(), b = new THREE.Vector3();
  const crosses = (i, j) => {
    a.fromBufferAttribute(P, i).applyMatrix4(m.skirt.matrixWorld);
    b.fromBufferAttribute(P, j).applyMatrix4(m.skirt.matrixWorld);
    ray.far = a.distanceTo(b);
    ray.set(a, ray.ray.direction.subVectors(b, a).normalize());
    if (ray.intersectObjects(legs, false).length) return true;
    ray.set(b, ray.ray.direction.negate());
    return ray.intersectObjects(legs, false).length > 0;
  };
  let hits = 0;
  for (let f = 0; f < 960; f++) {
    p.stateTime += 1 / 60; m.update(1 / 60, p);
    if (f % 7) continue;
    m.root.updateMatrixWorld(true);
    for (const l of legs) { l.geometry.computeBoundingSphere(); l.geometry.computeBoundingBox(); }
    for (let col = 0; col < P.count - rows; col += rows) for (let r = 1; r <= 4; r++) {
      const i = col + r;
      if (crosses(i, i + rows) || (r < 4 && (crosses(i, i + 1) || crosses(i, i + rows + 1)))) hits++;
    }
  }
  ok('one-heart panting keeps both legs inside the skirt as breathing slows', m.mien === 'tired' && !hits, String(hits));
  m.dispose();
}
{ // a boot that is kicked up lifts her skirt and does not come through it: from just outside, a leg lies in front of the cloth at hardly any of its points (between the corners of its faces, too).
  // (a frame's touch of a boot at the back of a fast run's heel kick is the ordinary kind of thing in a game: under 2% of the points)
  lass.setOutfit(null); const ray = new THREE.Raycaster(), [v, n, o, q] = [0, 1, 2, 3].map(() => new THREE.Vector3()), out = [], ROWS = 9; ray.far = 0.072;
  const at = (A, c, r, u, w, to) => { to.set(0, 0, 0); for (const [dc, dr, k] of [[0, 0, (1 - u) * (1 - w)], [1, 0, u * (1 - w)], [0, 1, (1 - u) * w], [1, 1, u * w]]) to.addScaledVector(q.fromBufferAttribute(A, (c + dc) * ROWS + r + dr), k); return to; };
  for (const [state, y, z] of [['run', 0, 9], ['run', 0, 13], ['jump', 6, 7], ['walljump', 5, 5], ['fall', -6, 5], ['crouch', 0, 0], ['crouch', 0, 1.5]]) {
    const p = { pos: new THREE.Vector3(), vel: new THREE.Vector3(0, y, z), yaw: 0, state, stateTime: 0, grounded: !y, scale: 1, iframes: 0, model: null }; let hit = 0, all = 0;
    for (let i = 0; i < 50; i++) {
      p.stateTime += 1 / 60; lass.update(1 / 60, p); if (i < 8 || i % 3) continue; lass.root.updateMatrixWorld(true); const legs = []; lass.legs.forEach((g) => g.traverseVisible((x) => { if (x.isMesh) legs.push(x); })); const { position: P, normal: N } = lass.skirt.geometry.attributes;
      for (let c = 0; c < P.count / ROWS - 1; c++) for (let r = 1; r < 4; r++) for (const u of [0.2, 0.7]) for (const w of [0.2, 0.7]) { lass.skirt.localToWorld(at(P, c, r, u, w, v)); at(N, c, r, u, w, n).normalize().transformDirection(lass.skirt.matrixWorld); ray.set(o.copy(v).addScaledVector(n, 0.08), n.negate()); all++; if (ray.intersectObjects(legs, false).length) hit++; }
    }
    if (hit > all * 0.02) out.push(`${state} ${hit} of ${all}`);
  }
  ok('legs clear her skirt during running, jumping, falling, crouching and crawling', !out.length, out.join()); }
{ // her briefs are cut high over the hips: the leg openings come up at the sides in a smooth curve, and down to a narrow middle in front and behind
  const { briefs } = await import('../../../src/successor/models/wardrobe/parts.js'), P = briefs([[-0.13, 0.08, 0.08], [-0.115, 0.185, 0.175], [-0.03, 0.28, 0.26], [0.03, 0.268, 0.248]], {seg:48}).attributes.position;
  // Follow the cut along the last row. The short seam now crosses the centre
  // line, so an angle measured from the origin puts it in the side bin.
  const edge = P.count - 49, at = (a) => P.getY(edge + a / 7.5);
  const smooth = [0,180,360].every(a => [1,-1].every(s => a+s*90<0 || a+s*90>360 ||
    [30,45,60,75,90].every(d => at(a+s*d)>at(a+s*(d-15)))));
  const width = Math.abs(P.getX(edge+2)-P.getX(edge+46));
  const joined = [-2,-1,0,1,2].every(i => new THREE.Vector3().fromBufferAttribute(P,edge+(48+i)%48)
    .distanceTo(new THREE.Vector3().fromBufferAttribute(P,edge+24-i))<1e-5);
  ok('a narrow continuous strip joins the front and back', joined && width>0.05 && width<0.1, width.toFixed(3));
  ok('her briefs are cut high over the hips and come down in front and behind', at(90) - at(0) > 0.1 && at(45) - at(0) > 0.03 && smooth, [0, 45, 90].map((a) => at(a).toFixed(3)).join()); }
{ const hung = (top) => { lass.setOutfit({ wear: { top: [top], bottom: ['skirt'] } }); return lass.cloth.drapes.filter((d) => d.mesh !== lass.skirt).map((d) => +(d.air > 0)).join(''); }, got = ['robe', 'smock', 'longcoat', 'tee'].map(hung).join(); lass.setOutfit(null);
  ok('a skirt under a robe is out of sight, a smock or a long coat keeps clear of the skirt under it, and her own skirt is as before', !lass.cloth.drapes[0].air && got === '0,10,10,0', got); }
{ await registry.ensureAll?.(); const { SUITS } = await import('../../../src/play/player/suits.js'), ids = ['anchor', 'realm_knight', 'star_comet', 'star_moonwalk', 'pearl_diver', 'volt_circuit'], hair = () => Object.keys(lass.hair).filter((k) => lass.hair[k][0].visible).join();
  lass.setOutfit(null); const was = hair(), out = ids.filter((id) => { if (!SUITS[id]) return true; lass.setSuit(id); return hair(); }); lass.setSuit(null); ok('all her hair is inside a closed suit helmet, and it comes back', !out.length && was && hair() === was, [...out, was, hair()].join()); }
{ // the button of her own sweater shows on a bib, as it does on him, and goes back when the bib comes off
  const z = lass.badge.position.z, out = (id) => { lass.setOutfit({ wear: { top: ['sweater', '#ffd23f'], bottom: [id] } }); lass.root.updateMatrixWorld(true); const b = lass.badge.getWorldPosition(new THREE.Vector3()), f = new THREE.Vector3(0, 0, 1).transformDirection(lass.torso.matrixWorld), r = new THREE.Raycaster(b.clone().addScaledVector(f, 1), f.clone().negate(), 0, 1.2); for (const o of look(lass)) o.geometry.computeBoundingSphere(); return r.intersectObjects(look(lass), false)[0]?.object === lass.badge; };
  const ids = ['dungarees', 'bibdungarees'].filter((id) => WARDROBE.bottom[id]), hid = ids.filter((id) => !out(id)); lass.setOutfit(null);
  ok('the button of her sweater shows on dungarees', ids.length === 2 && !hid.length && lass.badge.position.z === z, [ids, hid].join(' | ')); }
ok('no errors', !errs.length, errs.slice(0, 3).join(' | '));
log(bad ? `\n${bad} of ${n} FAILED` : `\nAll ${n} checks passed.`); process.exit(bad ? 1 : 0);
