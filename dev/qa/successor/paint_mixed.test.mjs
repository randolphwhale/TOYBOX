// Recolouring several pieces together in Appearance, in the built editor. Pieces with their own named colours keep them when different kinds
// are selected (this used to repaint raw materials, which their own palettes could not show or put back), each pick reaches only the pieces
// that have that colour, and colours an older build left on such a piece can be put back.
// Run: node dev/qa/successor/paint_mixed.test.mjs [--dist DIR]
import { openApp, ensureDist, sleep } from '../lib.mjs';
const A = await openApp(ensureDist(), { width: 1280, height: 800 }), { pg } = A;
let pass = 0, fail = 0; const ok = (c, m, x = '') => { if (c) pass++; else fail++; console.log(c ? '  PASS' : '  FAIL', m, c ? '' : JSON.stringify(x)); };
const ev = (f, ...a) => pg.evaluate(f, ...a);
await pg.waitForFunction(() => !!window.app?.editor, { timeout: 90000 });
const P = (id, type, pos, props = {}) => ({ id, type, pos, rot: 0, yaw: 0, scale: [1, 1, 1], props });
await ev((parts) => { app.editor.ui.modal?.close?.(); app.editor.replaceLevel({ version: 1, name: 'Paint', settings: {}, parts }, 'test'); },
  [P('st', 'start', [0, 0, -12]), P('cone', 'land_cone', [0, 0, 0]), P('log', 'land_log', [-10, 0, 0]), P('ball', 'gravity_planetoid', [14, 0, 0]), P('tree', 'land_tree', [0, 0, 8]), P('old', 'land_cone', [0, 0, 18], { $look: { colors: { c88c46: '#3366ff' } } }), P('live', 'land_cone', [0, 0, 28], { $look: { palette: { c88c46: '#3366ff' } } })]);
const pick = async (...ids) => { // select, and open Appearance
  await ev((ids) => app.editor.setSelection(ids), ids); await sleep(500);
  await ev(() => { if (document.querySelector('.tb-paints')) return; [...document.querySelectorAll('.tb-props .tb-xsec-t')].find((e) => /^Appearance/.test(e.textContent)).click(); }); await sleep(400);
  return names();
};
const names = () => ev(() => [...document.querySelectorAll('.tb-paint .blob')].map((e) => e.dataset.tip));
const colour = async (name, hex) => { await ev((name, hex) => { const n = [...document.querySelectorAll('.tb-paint')].find((e) => e.querySelector('.blob').dataset.tip === name).querySelector('input');
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(n, hex); n.dispatchEvent(new Event('input', { bubbles: true })); n.dispatchEvent(new Event('change', { bubbles: true })); }, name, hex); await sleep(400); };
const back = async (name) => { await ev((name) => [...document.querySelectorAll('.tb-paint')].find((e) => e.querySelector('.blob').dataset.tip === name).querySelector('.undo').click(), name); await sleep(400); };
const look = (id) => ev((id) => JSON.stringify(app.editor.store.getLevel().parts.find((p) => p.id === id).props?.$look ?? null), id);

let n = await pick('cone', 'log'); ok(n.join() === 'Grass,Earth,Bark,Cut wood', 'a cone and a log together offer their own colours by name', n);
await colour('Bark', '#ffcc00'); ok(await look('cone') === 'null' && await look('log') === '{"palette":{"bark":"#ffcc00"}}', 'Bark recolours only the log', [await look('cone'), await look('log')]);
await back('Bark'); ok(await look('log') === 'null', 'and its arrow puts it back', await look('log'));
n = await pick('cone', 'ball'); await colour('Grass', '#ff7700');
ok(n.filter((x) => x === 'Grass').length === 1 && /ff7700/.test(await look('cone')) && /ff7700/.test(await look('ball')), 'a cone and a planet share one Grass', [n, await look('cone'), await look('ball')]);
await back('Grass'); ok(await look('cone') === 'null' && await look('ball') === 'null', 'its arrow puts both back', [await look('cone'), await look('ball')]);
n = await pick('ball', 'tree'); ok(n[0] === 'Grass' && n.length > 1, 'a tree beside it still offers its own main colours', n);
await colour(n[1], '#0000ff'); ok(await look('ball') === 'null' && /#0000ff/.test(await look('tree')), 'which recolour only the tree', [await look('ball'), await look('tree')]);
for (const [id, when] of [['old', 'an old level'], ['live', 'build 31c2d08']]) {
  n = await pick(id); ok(n.length === 3, `a colour left by ${when} is shown on the piece`, n);
  await back(n[2]); ok(await look(id) === 'null' && (await names()).join() === 'Grass,Earth', 'and can be put back', [await look(id), await names()]);
}
const errs = A.errors.filter((e) => !/favicon|404/.test(e)); ok(!errs.length, 'no page errors', errs.slice(0, 3)); await A.close();
console.log(`\n[paint_mixed] ${fail ? 'FAIL' : 'PASS'}: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
