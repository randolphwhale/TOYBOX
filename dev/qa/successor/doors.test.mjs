// Doors, entrances and exits: every piece that leads somewhere uses the one "Leads to" (src/game/doorways.js, src/editor/leadsTo.js).
// In the real editor and game: a door to another door in the same area and back, to another area, to another level of the same game; a level is
// turned into a game before levels connect; copies lead to each other; no piece offers a saved level or a showcase; every kind of piece can be
// gone through and does not take Lad straight back.
// Run: node dev/qa/successor/doors.test.mjs [--dist DIR] [--shots DIR] [--skip kinds]
import fs from 'fs';
import path from 'path';
import { openApp, ensureDist, sleep, opt } from '../lib.mjs';
const shots = opt('shots', null); if (shots) fs.mkdirSync(shots, { recursive: true });
const A = await openApp(ensureDist(), { width: 1280, height: 800 }), { pg } = A, K = pg.keyboard;
let pass = 0, fail = 0; const ok = (c, m, x = '') => { if (c) pass++; else fail++; console.log(c ? '  PASS' : '  FAIL', m, c ? '' : JSON.stringify(x)); return !!c; };
const ev = (f, ...a) => pg.evaluate(f, ...a), shot = (n) => (shots ? pg.screenshot({ path: path.join(shots, n + '.png') }) : null);
const until = async (f, ms = 40000, ...a) => { const t = Date.now(); let v; do { v = await ev(f, ...a); if (v) return v; await sleep(80); } while (Date.now() - t < ms); return v; };
const P = (id, type, pos, props = {}, yaw = 0) => ({ id, type, pos, rot: 0, yaw, scale: type === 'terrain_block' ? [24, 1, 24] : [1, 1, 1], props });
const level = (name, ...parts) => ({ version: 1, name, settings: { sky: 'day', killY: -30 }, parts: [P('g', 'terrain_block', [0, 0, 0]), P('st', 'start', [0, 1, 0]), ...parts] });
const load = (l) => ev((l) => { const e = app.editor; e.ui.modal?.close?.(); e.replaceLevel(l, 'doors test'); e.setTool('select'); e.setLayer?.(0); document.activeElement?.blur?.(); }, l);
const select = async (...ids) => { await ev((ids) => { app.editor.setSelection(ids); app.editor.ui.renderPanel(); }, ids); await sleep(120); };
const click = async (sel) => { const y = await ev((s) => { const b = document.querySelector('[data-sec="leadsTo"] ' + s); b?.click(); return !!b; }, sel); await sleep(250); return y; };
const props = (id) => ev((id) => app.editor.store.byId.get(id)?.props, id);
const choices = () => ev(() => [...document.querySelectorAll('[data-sec="leadsTo"] select')].map((s) => [...s.options].map((o) => o.textContent)));
const text = () => ev(() => document.querySelector('[data-sec="leadsTo"]')?.innerText || '');
const play = async () => { await ev(() => document.activeElement?.blur?.()); await K.press('p'); return until(() => app.mode === 'play' && !app._travelling && app.world?.ctx.time > 0.6); };
const stop = async () => { await ev(() => app.exitPlay()); await until(() => app.mode === 'edit'); };
const at = () => ev(() => { const p = app.world.player.pos; return [p.x, p.y, p.z].map((x) => +x.toFixed(2)); });
const near = (a, b, r = 1.2) => Math.hypot(a[0] - b[0], a[2] - b[2]) < r;
// Same-area movement advances on the world clock. In a software browser even the
// 0.75 s Departure Pad can take over six real seconds. A stalled clock still fails.
const gameTime = () => ev(() => app.world.ctx.time);
const passage = async (start, side) => {
  const result = await until((start, side) => {
    const { ctx, player } = app.world, elapsed = ctx.time - start;
    if (elapsed > 1.5) return 'late';
    return player.pos.x * side > 3 ? 'arrived' : false;
  }, 30000, start, side);
  if (result !== 'arrived') console.log('door timing', result || 'stalled', (await gameTime()) - start, await at());
  return result === 'arrived';
};
const advance = async (seconds) => {
  const start = await gameTime();
  return until((start, seconds) => app.world.ctx.time - start >= seconds, 30000, start, seconds);
};
// A different area or level starts a new clock, so those journeys keep their own deadline.
// put Lad in front of a piece and walk him in
const walkIn = async (id, destination, ms = 20000) => {
  await ev((id) => { const p = app.world.player, d = app.world.entities.find((e) => e.part?.id === id), t = d.world(0, 0.2, 3.2); p.teleport(t, d.yaw + Math.PI); app.world.ctx.camera?.snapBehind?.(); }, id);
  await sleep(500); await K.down('w');
  try {
    if (typeof destination === 'function') return await until(destination, ms);
    if (destination === 0) return await advance(2);
    return await passage(await gameTime(), destination);
  } finally { await K.up('w'); }
};
await pg.waitForFunction(() => !!window.app?.editor, { timeout: 90000 });

console.log('every piece that leads somewhere');
const defs = await ev(() => app.editor.registry.allDefs().filter((d) => d.doorway || (d.props?.entrance && (d.props.target || d.props.showcase))).map((d) => { const k = d.doorway?.prop || 'target', s = d.props[k]; return { id: d.id, way: !!d.doorway, hidden: !!(s?.hidden && d.props.entrance?.hidden), dflt: s?.default, off: (s?.options || []).filter((o) => /^(slot:|mode:|@latest)/.test(o.value) || /showcase|saved/i.test(o.label)).length }; }));
ok(defs.length >= 9, 'the doors, portals, travel zones and warps are found', defs.map((d) => d.id));
for (const d of defs) ok(d.way && d.hidden && d.dflt === '' && !d.off, `${d.id} uses the shared Leads to and offers nothing outside the game`, d);

console.log('another door in the same area');
await load(level('Home', P('a', 'progress_door', [-6, 1, 6], {}, 180), P('b', 'progress_door', [6, 1, 6], {}, 180)));
await select('a'); ok(/only for show/.test(await text()), 'a new door leads nowhere and says so', await text()); await shot('1_nowhere');
await click('[data-kind="here"]'); let p = await props('a');
ok(p.target === '@here' && p.entrance === '@b', 'This area picks the other door', p); await shot('2_this_area');
await click('[data-do="back"]'); p = await props('b'); ok(p.target === '@here' && p.entrance === '@a', 'one press makes that door lead back', p);
await ev(() => app.editor.undo()); ok(!(await props('b')).target, 'undo takes the way back away'); await ev(() => app.editor.redo());
await select('a', 'b'); await ev(() => app.editor.duplicate()); await sleep(200);
const dup = await ev(() => app.editor.store.parts.filter((p) => p.type === 'progress_door' && !['a', 'b'].includes(p.id)).map((p) => [p.id, p.props.entrance]));
ok(dup.length === 2 && dup[0][1] === '@' + dup[1][0] && dup[1][1] === '@' + dup[0][0], 'copies of the pair lead to each other', dup);
await ev(() => app.editor.undo()); await play();
ok(await walkIn('a', 1), 'walking in brings him to the other door', await at()); await sleep(1200);
let s = await at(); ok(near(s, [6, 1, 3.4], 2), 'he stands in front of it and is not taken back', s);
ok(await ev(() => { const c = app.camera.position, p = app.world.player.pos, d = app.world.entities.find((e) => e.part?.id === 'b').pos; return Math.hypot(c.x - d.x, c.z - d.z) > Math.hypot(p.x - d.x, p.z - d.z); }), 'the door is behind him, so he is in sight'); await shot('3_arrived');
ok(await walkIn('b', -1), 'and the way back works', await at());
ok(await walkIn('a', 1), 'and the first door works a second time', await at()); await stop();

console.log('through his own eyes, and a door for show');
const eyesLevel = level('Eyes', P('a', 'link_door', [-6, 1, 6], { target: '@here', entrance: '@b' }, 180), P('b', 'link_door', [6, 1, 0], { target: '@here', entrance: '@a' }, 90), P('shut', 'link_door', [0, 1, -6]));
await load({ ...eyesLevel, ext: { view: { preset: 'first' } } }); await play(); await until(() => app.world.ctx.firstPerson?.active);
await ev(() => { const w = app.world, d = w.entities.find((e) => e.part?.id === 'a'); w.player.teleport(d.world(0, 0.2, 3.2), d.yaw + Math.PI); w.ctx.firstPerson.yaw = d.yaw + Math.PI; });
await sleep(400); await K.down('w'); const eyes = await passage(await gameTime(), 1); await K.up('w'); await sleep(300);
s = await ev(() => { const w = app.world, d = w.entities.find((e) => e.part?.id === 'b'), t = w.ctx.firstPerson.yaw - d.yaw; return { active: w.ctx.firstPerson.active, off: Math.abs(Math.atan2(Math.sin(t), Math.cos(t))) }; });
ok(eyes && s.active && s.off < 0.1, 'in first person he looks away from the door he came out of', s); await shot('3_first_person');
await stop(); await load(eyesLevel); await play();
const pushed = await walkIn('shut', 0); s = await ev(() => { const d = app.world.entities.find((e) => e.part?.id === 'shut'), p = app.world.player.pos; return p.z - d.pos.z; });
ok(pushed && s > 0.2 && s < 1.5, 'a door that leads nowhere is shut and solid', s); await stop();

console.log('every kind of piece, to one of its own kind');
const kinds = opt('skip', '') === 'kinds' ? [] : defs.map((d) => d.id).filter((id) => id !== 'gateway_signal');
for (const type of kinds) {
  const prop = await ev((t) => app.editor.def(t).doorway.prop || 'target', type), z = 5;
  await load(level('Kinds', P('a', type, [-6, 1, z], { [prop]: '@here', entrance: '@b' }, 180), P('b', type, [6, 1, z], { [prop]: '@here', entrance: '@a' }, 180))); await play();
  let went;
  if (type === 'warp_tube' || type === 'teleporter') { const start = await ev(() => { const d = app.world.entities.find((e) => e.part?.id === 'a'); d.armed = true; app.world.player.teleport(d.world(0, 1.7, 0)); return app.world.ctx.time; }); if (type === 'warp_tube') { await sleep(500); await K.down('ShiftLeft'); } went = await passage(start, 1); await K.up('ShiftLeft'); }
  else if (type === 'gateway_stand') {
    const start = await ev(() => {
      const w = app.world, d = w.entities.find((e) => e.part?.id === 'a');
      w.player.teleport(d.world(0, 0.3, 0));
      return w.ctx.time;
    });
    went = await passage(start, 1);
  }
  else went = await walkIn('a', 1);
  const stayed = await advance(1.5); s = await at(); ok(went && stayed && s[0] > 3 && s[1] > 0.5, `${type}: through, and he stays there`, s); await stop();
}

console.log('another area');
await load(level('Home', P('a', 'link_door', [0, 1, 6], {}, 180))); await select('a'); await click('[data-kind="area"]');
ok(/one area so far/.test(await text()), 'with one area it offers to add one', await text()); await shot('4_add_area');
await click('[data-do="interior"]'); p = await props('a'); ok(/^area:room_/.test(p.target), '+ Interior adds it and the door leads there', p); await shot('5_area');
await ev(() => app.editor.undo()); ok(await ev(() => !app.editor.store.getLevel().ext?.atlas?.rooms?.length && !app.editor.store.byId.get('a').props.target), 'one undo takes back both'); await ev(() => app.editor.redo());
// a door inside that room, and both ways
await ev(() => { const l = app.editor.store.toJSON(), r = l.ext.atlas.rooms.find((x) => x.id !== 'main'); r.level.parts.push({ id: 'in', type: 'link_door', pos: [0, 1, 4], rot: 0, yaw: 180, scale: [1, 1, 1], props: { label: 'Inner door' } }); app.editor.replaceLevel(l, 'room door'); });
await select('a'); await ev(() => { const s = [...document.querySelectorAll('[data-sec="leadsTo"] select')].at(-1); s.selectedIndex = [...s.options].findIndex((o) => o.textContent === 'Inner door'); s.dispatchEvent(new Event('change')); }); await sleep(250);
p = await props('a'); ok(p.entrance === '@in', 'a door in the other area can be chosen', [p, await choices()]);
await click('[data-do="back"]'); ok(await ev(() => app.editor.store.getLevel().ext.atlas.rooms.find((r) => r.id !== 'main').level.parts.find((q) => q.id === 'in').props.entrance === '@a'), 'and made to lead back'); await shot('6_area_both_ways');
await play(); ok(await walkIn('a', () => app.world?.level.ext.atlas.current !== 'main' && !app._travelling && app.world.ctx.time > 0.5, 20000), 'the door leads into the other area');
s = await at(); ok(near(s, [0, 1, 1.8], 1.5), 'in front of the inner door', s);
ok(await walkIn('in', () => app.world?.level.ext.atlas.current === 'main' && !app._travelling && app.world.ctx.time > 0.5, 20000), 'and back out'); s = await at(); ok(near(s, [0, 1, 3.8], 1.5), 'in front of the outer door', s); await stop();

console.log('another level');
await load(level('Home', P('a', 'progress_door', [0, 1, 6], {}, 180))); await select('a'); await click('[data-kind="level"]');
ok(/Turn this level into a game/.test(await text()) && !(await choices()).length, 'a level of its own offers no levels, only to become a game', await text()); await shot('7_turn_into_a_game');
await click('[data-do="game"]'); await sleep(300);
ok(await ev(() => __tbGameBoard.editingLevel() === 'l1' && !__tbGameBoard.boardOpen()), 'it becomes a game and the level stays open'); ok(/one level so far/.test(await text()), 'the panel goes on to the next step', await text()); await shot('8_add_level');
await click('[data-do="level"]'); p = await props('a'); ok(p.target === 'l2', '+ Level adds one and the door leads there', p); await shot('9_level');
ok(!/Closed at first/.test(await text()), 'the new level is open from the start', await text());
await ev(() => __tbGameBoard.editLevelParts('l2', 'door', (parts) => { const s = parts.find((p) => p.type === 'start').pos; parts.push({ id: 'back', type: 'hub_portal', pos: [s[0] - 5, s[1], s[2] - 1], rot: 0, yaw: 0, scale: [1, 1, 1], props: { showcase: '' } }); }));
await select('a'); await ev(() => { const s = [...document.querySelectorAll('[data-sec="leadsTo"] select')].at(-1); s.selectedIndex = [...s.options].findIndex((o) => /Portal/.test(o.textContent)); s.dispatchEvent(new Event('change')); }); await sleep(250); await click('[data-do="back"]');
const far = await ev(() => { __tbGameBoard.flush(); const g = __tbGameBoard.currentGame(); return JSON.stringify(g.levels.l2.min.p.at(-1)); }); ok(far.includes('"showcase":"l1"') && far.includes('"@a"'), 'the door in the other level leads back here', far); await shot('10_level_both_ways');
await ev(() => __tbGameBoard.playFrom('l1', 'fresh')); await until(() => app.mode === 'play' && !app._travelling && app.world?.ctx.time > 0.6);
ok(await walkIn('a', () => app.runner?.cur?.levelId === 'l2' && !app._travelling && app.world?.ctx.time > 0.5, 20000), 'the door leads into the other level'); await shot('11_other_level');
ok(await walkIn('back', () => app.runner?.cur?.levelId === 'l1' && !app._travelling && app.world?.ctx.time > 0.5, 20000), 'and the portal there leads back', await ev(() => { const e = app.world.entities.find((x) => x.part?.id === 'back'), l = e?.playerLocal(); return { local: l && [l.x, l.y, l.z], pos: e?.pos.toArray(), armed: e?.armed, used: e?.used, ok: e?.L, target: e?.target, state: app.world.player.state, grounded: app.world.player.grounded, toast: document.body.innerText.slice(-300) }; }));
s = await at(); ok(near(s, [0, 1, 3.4], 1.5), 'in front of the door he left by', s);
await ev(() => { app.runner?.dispose(); app.runner = null; app.exitPlay(); }); await until(() => app.mode === 'edit');

console.log('+ Level and older links');
await ev(() => app.editor.ui.openNew()); await sleep(200); ok(await ev(() => /In this game/.test(document.querySelector('.tb-modal-back')?.innerText || '')), '+ Level offers the open game, or a level of its own'); await shot('12_plus_level');
await ev(() => [...document.querySelectorAll('.tb-modal-back button')].find((b) => /In this game/.test(b.textContent)).click()); await sleep(300); ok(await ev(() => __tbGameBoard.editingLevel() === 'l3'), 'In this game adds one and opens it');
await ev(() => app.editor.ui.openNew()); await sleep(200); await ev(() => [...document.querySelectorAll('.tb-modal-back button')].find((b) => /On its own/.test(b.textContent)).click()); await sleep(300);
ok(await ev(() => !__tbGameBoard.editingLevel() && !app.editor.store.parts.length), 'On its own leaves the game');
await load(level('Old', P('a', 'link_door', [0, 1, 6], { target: 'meadow' }, 180))); await select('a'); ok(/not part of this game/.test(await text()) && (await props('a')).target === 'meadow', 'an older link outside a game is kept and named', await text()); await shot('13_older_link');
const errs = A.errors.filter((e) => !/favicon|404/.test(e)); ok(!errs.length, 'no page errors', errs.slice(0, 3)); await A.close();
console.log(`\n[doors] ${fail ? 'FAIL' : 'PASS'}: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
