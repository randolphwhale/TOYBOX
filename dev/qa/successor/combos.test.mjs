// Options that are fine one at a time and wrong together (PIECE-CHECKLIST.md).
//   node dev/qa/successor/combos.test.mjs
//   node dev/qa/successor/combos.test.mjs --looked=tree,brick --found="what you saw on the sheets, and what became of it"
// 1. Every piece whose model is new in the successor has a record in combosLooked.json that somebody looked at its sheets
//    (node dev/remodel/combos.mjs <id>). A script can't tell a strange picture from a good one, so this only makes sure that the looking was
//    done, and done again when the piece gets another look, colour or way of resizing. Write a record only after opening every sheet.
// 2. Faults found on those sheets that a machine can recognise stay fixed.
import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path';
import { ROOT, engine, installDomStub, silence, opt } from '../lib.mjs';
const { registry, THREE, kit } = await engine(); { const s = silence(); await registry.ensureAll(); s.restore(); }
const { ensureKits } = await import('../../../src/kits/load.js'); await ensureKits(['home']);
const { dress } = await import('../../../src/gfx/appearance.js');
const { lab, paletteShift, shiftColour } = await import('../../../src/gfx/paletteShades.js');

const FILE = path.join(ROOT, 'dev/qa/successor/combosLooked.json'), book = JSON.parse(fs.existsSync(FILE) ? fs.readFileSync(FILE, 'utf8') : '{}');
// Remade pieces: those whose model file the game imports, and those that are built in src/gfx
const SHOWN = { _foliage: ['land_tree'], _bush: ['land_bush', 'bush_hideout'], _crate: ['wooden_crate'], _sword: ['gear_wooden_sword'], _ride_ball: ['ride_ball'], _zoom_boots: ['pu_zoom_boots'], _zoom_boots_worn: ['pu_zoom_boots'], _gilded_cape: ['pu_gilded_cape'], _gilded_cape_worn: ['pu_gilded_cape'], spring: ['spring_pad'], locked_door: ['padlock_door'], lectern: ['home_f_base_lectern'], home_noticeboard: ['village_noticeboard'],
  enemy_walker: ['wobbler'], npc_meadow_baker: ['townsfolk_baker'],
  gear_base_bow: ['gear_bow'], gear_base_slingshot: ['gear_slingshot'], gear_base_toy_mallet: ['gear_squeaky_mallet'], gear_base_toy_blaster: ['gear_toy_blaster'], gear_base_grappling_hook: ['gear_grappling_hook'], gear_gallery_pump: ['gear_boardwalk_shotgun'], _spells_paper: ['spell_scroll_fireball', 'spell_scroll_shield_bubble'], _spells_ink: ['spell_scroll_fireball', 'spell_scroll_shield_bubble'] }, PARTS = new Set(['_page', '_plain']);
const BUILT = ['terrain_block', 'gravity_planetoid', 'land_log', 'land_donut', 'land_cone', 'land_acorn'];
const js = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? js(path.join(d, e.name)) : e.name.endsWith('.js') ? [path.join(d, e.name)] : []));
const live = js(path.join(ROOT, 'src')).filter((f) => !f.includes(path.join('successor', 'models'))).flatMap((f) => [...fs.readFileSync(f, 'utf8').matchAll(/successor\/models\/(?:world|pieces)\/(\w+)\.js['"]/g)].map((m) => m[1])).filter((m) => !PARTS.has(m));
const pieces = [...new Set([...BUILT, ...live.flatMap((m) => SHOWN[m] || [m])])].sort();
// what the sheets of a piece show: its looks, its colours and how it resizes
const shows = (d) => [...Object.entries(d.props || {}).filter(([k, q]) => !q.legacy && (q.type === 'faces' || k === 'planet')).map(([k]) => k),
  ...(d.appearanceOptions || []).filter((o) => !d.props?.[o.key]?.legacy).map((o) => `${o.key}=${(o.options || []).map((v) => (Array.isArray(v) ? v[0] : v?.value ?? v)).join('/')}`),
  ...(Array.isArray(d.palette) ? d.palette.map((s) => 'colour ' + s.key) : []), 'size ' + (d.scaleMode || 'uniform')].join(', ');

const looked = opt('looked', ''), found = opt('found', '');
if (looked) {
  assert(found.trim().length >= 15, 'say with --found what you saw on the sheets');
  for (const id of looked.split(',')) { assert(registry.getDef(id), 'no piece ' + id); book[id] = { shows: shows(registry.getDef(id)), found: found.trim() }; }
  fs.writeFileSync(FILE, JSON.stringify(Object.fromEntries(Object.entries(book).sort(([a], [b]) => (a < b ? -1 : 1))), null, 1) + '\n');
}
let bad = 0; const fail = (t) => { bad++; console.log('FAIL ' + t); }, ok = (t) => console.log('ok ' + t);
for (const id of pieces) {
  const d = registry.getDef(id), r = book[id]; if (!d) { fail(`${id}: no such piece. Name the piece that shows this model in SHOWN, at the top of this check`); continue; }
  const how = `Run node dev/remodel/combos.mjs ${id}, open every sheet, then --looked=${id} --found="..."`;
  if (!r?.found) fail(`${id}: nobody has looked at its options in combination. ${how}`);
  else if (r.shows !== shows(d)) fail(`${id}: it has changed since somebody looked (then: ${r.shows}; now: ${shows(d)}). ${how}`);
}
if (!bad) ok(`${pieces.length} remade pieces were looked at in every combination`);

const attempt = (name, f) => { try { f(); ok(name); } catch (e) { fail(name + ': ' + e.message.split('\n')[0]); } };
const build = (id, props = {}, scale = [1, 1, 1]) => { const g = registry.getDef(id).buildMesh({ id: 'x', type: id, pos: [0, 0, 0], scale, props }, kit); g.scale.set(...scale); g.updateMatrixWorld(true); return g; };
attempt('black still shows light and shade', () => {
  for (const design of ['#35bd2d', '#b9793f', '#ffffff', '#222233']) for (const pick of ['#000000', '#050505']) {
    const l = lab(shiftColour(design, paletteShift(design, pick)))[0]; assert(l > 0.25 && l < 0.35, `${design} painted ${pick} has lightness ${l.toFixed(2)}`);
  }
});
attempt('every remade piece painted black keeps some light in its main colours', () => {
  const stub = installDomStub(); try { for (const id of pieces) { const d = registry.getDef(id); if (!Array.isArray(d.palette)) continue;
    const look = { palette: Object.fromEntries(d.palette.map((s) => [s.key, '#000000'])) }, p = { id: 'x', type: id, pos: [0, 0, 0], scale: [1, 1, 1], props: { $look: look } }, g = d.buildMesh(p, kit); dress(g, look, d, p);
    let best = 0; g.traverse((o) => { if (!o.isMesh || o.name === 'grass-blades') return; const vc = o.geometry.attributes.color;
      for (const m of [].concat(o.material)) { if (!m.color || m.userData.terrain) continue; let k = 1; if (m.vertexColors && vc) { k = 0; for (let i = 0; i < vc.count; i++) k = Math.max(k, vc.getX(i), vc.getY(i), vc.getZ(i)); } best = Math.max(best, k * Math.max(m.color.r, m.color.g, m.color.b)); } });
    if (best) assert(best > 0.006, `${id} is pure black (${best.toFixed(4)})`); } } finally { if (stub) delete globalThis.document; } // some pieces have a painted canvas
});
attempt('a grey log is grey', () => { // terrainMaterial.js warms painted-in colours: red to the power 0.75, green 0.9
  let seen = 0; build('land_log', { $look: { palette: { bark: '#707070', wood: '#707070' } } }).traverse((o) => { const c = o.isMesh && o.geometry.attributes.color; if (!c) return; seen++;
    let far = 0; for (let i = 0; i < c.count; i++) { const v = [c.getX(i) ** 0.75, c.getY(i) ** 0.9, c.getZ(i)]; far = Math.max(far, Math.max(...v) / Math.min(...v)); } assert(far < 1.35, `its red and blue differ ${far.toFixed(2)} times`); }); assert(seen, 'no colours found');
});
attempt('a colour wash tints blades of grass as it tints the ground', () => {
  const blades = (props) => { let m = null; build('terrain_block', props, [3, 1, 3]).traverse((o) => { if (o.name === 'grass-blades') m = o.material; }); assert(m, 'no blades on a large block'); return m.color; };
  const top = (props) => { let c = null; build('terrain_block', props, [3, 1, 3]).traverse((o) => { if (!c && o.isMesh && o.name !== 'grass-blades' && [].concat(o.material)[0].userData.terrain) c = [].concat(o.material)[0].color; }); assert(c, 'no ground'); return c; };
  const plain = blades({}), ground = top({});
  for (const tone of ['lagoon', 'sherbet', 'midnight', 'honey']) { const b = blades({ paletteWash: tone }), t = top({ paletteWash: tone });
    for (const k of ['r', 'g', 'b']) assert(Math.abs(b[k] / plain[k] - t[k] / ground[k]) < 0.02, `${tone}: blades ${(b[k] / plain[k]).toFixed(2)}, ground ${(t[k] / ground[k]).toFixed(2)} of their ${k}`); }
});
attempt('sprinkles shrink with a small donut', () => {
  for (const s of [0.3, 1]) { let g = null; build('land_donut', {}, [s, s, s]).traverse((o) => { if (o.isMesh) g = o; }); // the sprinkles come last
    const q = g.geometry.attributes.position, box = new THREE.Box3(), v = new THREE.Vector3(); const per = new THREE.CapsuleGeometry(1, 1, 1, 6).attributes.position.count;
    for (let i = 0; i < per; i++) box.expandByPoint(v.fromBufferAttribute(q, i).multiplyScalar(s)); const long = box.getSize(v).length(); assert(long < (s < 1 ? 0.36 : 0.95), `size ${s}: a sprinkle is ${long.toFixed(2)} m long`); }
});
console.log(bad ? bad + ' faults' : 'all well'); process.exit(bad ? 1 : 0);
