// Doors to other levels outside a built game, and the menus around them, with real key presses. A Level Link door and an Attic portal in the
// editor's own level bring up the next level (they used to leave an empty world), Backspace on a trip goes back to the Attic, the main menu
// cannot be scrolled sideways, and the first-visit card stays off the Field Guide.
// Run: node dev/qa/successor/door_travel.test.mjs [--dist DIR] [--shots DIR]
import fs from 'fs';
import path from 'path';
import { openApp, ensureDist, sleep, opt } from '../lib.mjs';
const shots = opt('shots', null); if (shots) fs.mkdirSync(shots, { recursive: true });
const A = await openApp(ensureDist(), { width: 1000, height: 620 }), { pg } = A, K = pg.keyboard;
let pass = 0, fail = 0; const ok = (c, m, x = '') => { if (c) pass++; else fail++; console.log(c ? '  PASS' : '  FAIL', m, c ? '' : JSON.stringify(x)); return !!c; };
const ev = (f, ...a) => pg.evaluate(f, ...a), shot = (n) => (shots ? pg.screenshot({ path: path.join(shots, n + '.png') }) : null);
const st = () => ev(() => ({ mode: app.mode, world: !!app.world, name: app.world?.level?.name || '', t: app.world?.ctx.time || 0, trip: !!app.trip, busy: !!(app._travelling || app._travelWait) }));
const until = async (f, ms = 40000) => { const t = Date.now(); let s; do { s = await st(); if (f(s)) return s; await sleep(80); } while (Date.now() - t < ms); return s; };
const P = (id, type, pos, props = {}, scale = [1, 1, 1]) => ({ id, type, pos, rot: 0, yaw: 0, scale, props });
const level = (name, ...parts) => ({ version: 1, name, settings: { sky: 'day', killY: -30 }, parts: [P('g', 'terrain_block', [0, 0, 0], {}, [12, 1, 12]), P('st', 'start', [0, 1, 0]), ...parts] });
const play = async (l) => { await ev((l) => { app.editor.ui.modal?.close?.(); app.editor.replaceLevel(l, 'door test'); document.activeElement?.blur?.(); }, l); await K.press('p'); return until((s) => s.mode === 'play' && s.t > 0.5); };
// walk Lad into the door from `side` (the portal box opens towards +z only)
const walkIn = async (id, side) => {
  await ev((id, side) => { const p = app.world.player, d = app.world.level.parts.find((x) => x.id === id); p.teleport(new p.pos.constructor(d.pos[0], 1.1, d.pos[2] + side * 2.6)); p.yaw = side > 0 ? Math.PI : 0; app.world.ctx.camera?.snapBehind?.(); }, id, side);
  await sleep(300); await K.down('w'); await until((s) => s.busy || s.name !== 'Home', 6000); await K.up('w');
};
await pg.waitForFunction(() => !!window.app?.editor, { timeout: 90000 });

for (const [type, props, what] of [['link_door', { target: 'meadow' }, 'a Level Link door'], ['hub_portal', { showcase: 'meadow' }, 'an Attic portal']]) {
  let s = await play(level('Home', P('d', type, [0, 1, 6], props)));
  if (!ok(s.mode === 'play' && s.name === 'Home', 'the level with the door plays', s)) continue;
  await walkIn('d', type === 'hub_portal' ? 1 : -1);
  s = await until((x) => !x.busy && x.name && x.name !== 'Home' && x.t > 0.4); await shot(type);
  ok(s.mode === 'play' && s.world && s.name && s.name !== 'Home', `${what} brings up the next level`, s);
  await K.press('Backspace');
  if (type === 'hub_portal') { s = await until((x) => !x.busy && x.name === 'Home' && x.t > 0.4); ok(s.mode === 'play' && s.name === 'Home', 'Backspace on a trip goes back to the level it began in', s); await K.press('Backspace'); }
  s = await until((x) => x.mode === 'edit', 8000); ok(s.mode === 'edit', 'Backspace goes back to the editor', s);
}

// the title screen and the first-visit card
await ev(() => localStorage.clear()); await pg.goto(pg.url().split(/[?#]/)[0] + '?title');
const button = (t) => ev((t) => { const b = [...document.querySelectorAll('button')].find((e) => e.offsetParent && e.textContent.includes(t)); b?.click(); return !!b; }, t);
const click = async (t) => { for (let i = 0; i < 100; i++) { if (await button(t)) return true; await sleep(100); } return false; };
await click('to start'); await click('Skip'); await sleep(400);
ok(await ev(() => { const f = document.querySelector('.tbf'); f.scrollLeft = 200; return f.scrollLeft === 0; }), 'the main menu cannot slide sideways');
ok(await click('Field Guide'), 'the Field Guide opens from the main menu');
await pg.waitForFunction(() => document.querySelector('.tb-school-offer') && document.querySelector('.tb-modal-back'), { timeout: 40000 }).catch(() => {}); await shot('field_guide');
const card = () => ev(() => { const c = document.querySelector('.tb-school-offer'); return { there: !!c, seen: !!c?.offsetWidth, guide: !!document.querySelector('.tb-modal-back') }; });
let c = await card(); ok(c.guide && c.there && !c.seen, 'the first-visit card waits while the Field Guide is open', c);
await K.press('Escape'); await sleep(400); c = await card(); ok(!c.guide && c.seen, 'and shows once it is closed', c);
const errs = A.errors.filter((e) => !/favicon|404/.test(e)); ok(!errs.length, 'no page errors', errs.slice(0, 3)); await A.close();
console.log(`\n[door_travel] ${fail ? 'FAIL' : 'PASS'}: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
