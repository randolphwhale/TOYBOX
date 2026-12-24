// Lad in clothes from the shared wardrobe (src/play/player/ladwear.js): every garment goes on, bends with him, comes off without a trace,
// and stays affordable. Run: node dev/qa/successor/lad_wear.test.mjs
import * as THREE from 'three';
import { engine, log } from '../lib.mjs';
const { kit } = await engine(), { PlayerModel } = await import('../../../src/play/PlayerModel.js'), { WARDROBE, OUTFITS } = await import('../../../src/successor/models/wardrobe/index.js');
const { cleanWear, SLOTS, OWN } = await import('../../../src/play/player/ladwear.js');
const { SUITS } = await import('../../../src/play/player/suits.js');
let bad = 0, n = 0; const ok = (what, yes, extra = '') => { n++; if (!yes) bad++; log(`  ${yes ? 'ok  ' : 'FAIL'} ${what}${extra ? '  (' + extra + ')' : ''}`); };
const errs = []; console.error = (...a) => errs.push(a.map((x) => x?.message || String(x)).join(' '));
const pm = new PlayerModel(kit, {}), look = () => { const l = []; pm.root.traverseVisible((o) => { if (o.isMesh) l.push(o); }); return l; }, tris = () => look().reduce((t, o) => t + (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3, 0);
const seen = () => look().map((o) => o.uuid + o.material.color.getHex()).join(), before = seen(), mats = pm.mats.length, own = tris();
const wrong = [], black = [], heavy = [];
for (const slot of SLOTS) for (const id in WARDROBE[slot]) {
  pm.setOutfit({ wear: { [slot]: [id] } });
  if (OWN[slot]?.[0] !== id && seen() === before) wrong.push(id);
  for (const o of look()) if (!!o.material.vertexColors !== !!o.geometry.attributes.color && (o.material.vertexColors || o.geometry.attributes.color)) black.push(id);
  if (tris() > own * 1.15) heavy.push(`${id} ${tris()}`);
  pm.setOutfit(null); if (seen() !== before || pm.mats.length !== mats || pm.limbs.arm[0].worn?.length) wrong.push(id + ' leaves something behind');
}
ok('every garment goes on and comes off without a trace', !wrong.length, wrong.join()); ok('no shape loses its colours', !black.length, black.join()); ok('nobody gets much heavier than Lad himself', !heavy.length, heavy.join() || `${own} at most x1.15`);
for (const k in OUTFITS) pm.setOutfit({ wear: OUTFITS[k] }); ok('outfits follow each other', !errs.length, errs[0]);

{ // sleeves end at the wrist however far he bends
  pm.setOutfit({ wear: { top: ['longcoat'], bottom: ['bibdungarees'] } }); const far = [];
  for (const b of [0, 1, 2.5]) for (const s of [0.7, 1, 1.8]) for (const [kind, i] of [['arm', 0], ['arm', 1], ['leg', 0]]) { const L = pm.limbs[kind][i]; L.set(b, s); for (const w of L.worn || []) { const p = w.mesh.geometry.attributes.position, v = new THREE.Vector3(); let d = 9; for (let j = 0; j < p.count; j++) d = Math.min(d, v.fromBufferAttribute(p, j).distanceTo(L.end.position)); if (d > 0.14) far.push(`${kind} ${b} ${s}: ${d.toFixed(2)}`); } }
  ok('sleeves and trouser legs bend with him', pm.limbs.arm[0].worn?.length > 0 && pm.limbs.leg[0].worn?.length > 0 && !far.length, far.join()); }
{ const shows = (p) => pm.hair[p][0].visible, hat = (v) => { pm.setOutfit({ wear: { hat: v } }); return ['loose', 'pressed', 'fringe', 'top'].filter(shows).join(); };
  ok('hair follows the hat', hat(null) === 'loose,fringe,top' && hat(['cap']) === 'pressed' && hat(['floppystraw']) === 'pressed,fringe' && hat(['bobble']) === 'pressed,fringe', [hat(null), hat(['cap']), hat(['floppystraw'])].join(' | ')); }
{ pm.setOutfit({ wear: { hat: null, neck: null, top: null, hands: null, shoes: null, bottom: null } }); ok('with everything off he keeps his shorts', pm.wearParts.bottom.every((o) => o.visible) && !pm.scarfRing.visible && !pm.hat.visible); }
{ pm.setOutfit({ wear: { top: ['longcoat'], hat: ['cap'] } }); pm.setSuit(Object.keys(SUITS)[0]); const suit = pm._suitId, w = !pm._undress; pm.setSuit(null); ok('a power suit is worn instead of clothes, and they come back', suit && w && !!pm._undress); }
{ pm.setOutfit({ wear: { hat: ['bobble', '#123456'] } }); ok('his own clothes change colour', pm.hat.visible && pm.M.hat.color.getHex() === 0x123456); }
ok('a damaged record is tidied', JSON.stringify(cleanWear({ hat: ['nope'], top: ['longcoat', 'red'], neck: null, junk: 1, shoes: 'boots', back: 7 })) === '{"neck":null,"top":["longcoat"],"shoes":["boots"]}', JSON.stringify(cleanWear({ hat: ['nope'], top: ['longcoat', 'red'], neck: null, junk: 1, shoes: 'boots', back: 7 })));
ok('no errors', !errs.length, errs.slice(0, 3).join(' | '));
log(bad ? `\n${bad} of ${n} FAILED` : `\nAll ${n} checks passed.`); process.exit(bad ? 1 : 0);
