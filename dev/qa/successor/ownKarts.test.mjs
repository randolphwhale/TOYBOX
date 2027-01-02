// The Ladmobile and the Lassmobile: pieces of their own beside the legacy Racing Kart.
import { engine, makeWorld, stubInput, setInput } from '../lib.mjs';
const { registry } = await engine(); await registry.ensureAll();
const { sortPieces, PIECES_VERSION } = await import('../../../src/systems/pieceEra.js'), { kitsFor } = await import('../../../src/kits/load.js'), { diagnose } = await import('../../../src/kits/kart/track/editor.js'), { OWN_KARTS } = await import('../../../src/parts/ownKarts.js');
let bad = 0, n = 0; const check = (what, ok, saw = '') => { n++; if (!ok) { bad++; console.log('FAIL', what, saw); } };
const part = (id, type, pos, props = {}, scale = [1, 1, 1]) => ({ id, type, pos, rot: 0, yaw: 0, scale, props }), IDS = Object.keys(OWN_KARTS);
// ---- old levels
const level = (from, props) => sortPieces({ version: 1, settings: { pieces: { v: 11, from } }, parts: [part('k', 'kart_racer', [0, 0, 0], props)] }, () => false).parts[0];
check('a legacy level keeps its kart', level('legacy', { paint: 'blue', number: 3 }).type === 'kart_racer');
const blue = level('successor', { body: 'sprocket', paint: 'blue', number: 3, cc: 'blazing' });
check('a level made here gets the Ladmobile, in its colour and at its speed', blue.type === 'ladmobile' && blue.props.$look.palette.shell === '#2468e6' && blue.props.cc === 'blazing' && !('body' in blue.props) && !('number' in blue.props), JSON.stringify(blue.props));
for (const p of [{ body: 'bathtub' }, { wheels: 'cogs' }, { kite: 'leaf' }]) check('a kart built from other parts stays as it is', level('successor', p).type === 'kart_racer' && PIECES_VERSION >= 12, JSON.stringify(p));
// ---- driving
const drive = async (type, kartDrive = 'new') => {
  const w = await makeWorld({ version: 1, settings: { kartDrive }, parts: [part('s', 'start', [3, 0, 0]), part('g', 'terrain_block', [0, -2, 0], {}, [300, 2, 300]), part('k', type, [0, 0, 0])] });
  const I = stubInput(); setInput(w, I); const e = w.entities.find((x) => x.isKart), k = e.kb, go = (s, f) => { for (let i = 0; i < Math.round(s * 60); i++) { w.update(1 / 60); f?.(); } }; w.update(1 / 60); w.player.mount(e); w.update(1 / 60);
  I.move.z = 1; let t = 0, quick = 0; go(6, () => { t += 1 / 60; if (!quick && k.speed > 15) quick = t; }); const top = k.speed, spun = e.refs.wheels.map((x) => x.rotation.x);
  I.move.x = 1; go(0.1); I.jump.held = true; let tier = 0; t = 0; go(1.3, () => { t += 1 / 60; if (!tier && k.tier) tier = t; }); const helm = e.refs.helm?.rotation.z; I.jump.held = false; go(0.05); return { top, quick, tier, boost: k.boostT, helm, spun, e };
};
const [old, lad, lass] = [await drive('kart_racer'), await drive('ladmobile'), await drive('lassmobile')];
check('the Ladmobile drives as the basic kart does', Math.abs(lad.top - old.top) < 0.01 && Math.abs(lad.quick - old.quick) < 0.01, [lad.top, old.top, lad.quick, old.quick]);
check('the Lassmobile has a lower top speed', lass.top < lad.top * 0.96 && lass.top > lad.top * 0.9, [lass.top, lad.top]);
check('and pulls away markedly quicker', lass.quick < lad.quick * 0.8, [lass.quick, lad.quick]);
check('and gets its drift sparks sooner and its boost for longer', lass.tier > 0 && lass.tier < lad.tier - 0.1 && lass.boost > lad.boost + 0.04, [lass.tier, lad.tier, lass.boost, lad.boost]);
for (const [id, r] of [['ladmobile', lad], ['lassmobile', lass]]) {
  check(`${id}: small wheels turn faster than large ones, and the steering wheel turns`, r.spun[0] > r.spun[2] * 1.1 && Math.abs(r.helm) > 0.5, [r.spun, r.helm]);
  const w = await drive(id, 'old'); check(`${id}: the old driving works with it too`, w.top > 15, w.top);
}
// The shell covers the shoes while driving. The driver needs them back
// on the trick frame and on foot, even if the ride was interrupted.
for (const [id, r] of [['ladmobile', lad], ['lassmobile', lass]]) {
  const p = r.e.ctx.player, m = p.model;
  const boots = visible => m.boots.length === 2 && m.boots.every(b => b.visible === visible);
  check(id + ' hides seated boots', boots(false));
  r.e.heroTrick = { q: 0.5, up: 1 }; m.update(1 / 60, p);
  check(id + ' shows trick boots', boots(true));
  r.e.heroTrick = null; m.update(1 / 60, p);
  check(id + ' covers boots again after landing', boots(false));
  p.dismount(); m.update(1 / 60, p);
  check(id + ' restores boots when leaving', boots(true));
}
// ---- everything that looks for a kart finds these
for (const id of IDS) {
  const l = { version: 1, settings: {}, parts: [part('k', id, [0, 0, 0])] };
  check(`${id}: brings the kart kit`, kitsFor(l, true, true).includes('kart')); check(`${id}: the Track Doctor sees a kart`, !diagnose({ ...l, parts: [...l.parts, part('r', 'kt_grid', [0, 0, 0])] }).issues.some((i) => i.kind === 'kart'));
}
console.log(`${n - bad} of ${n} ok`); process.exit(bad ? 1 : 0);
