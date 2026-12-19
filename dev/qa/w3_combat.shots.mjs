// W3-12 Combat depth: real-build screenshots at 1280x720 (puppeteer) of the Proving Grounds showcase: armory of 16 gear cases, a
// family drill (string + heavy), the rank bench panel, the deck table panel, spell casts (shapes / surfaces), the surface walk with
// reactions, the drill yard telegraphs, the Boss Builder duel with its boss bar.
//   node dev/qa/w3_combat.shots.mjs [--dist /tmp/w3_combat/dist] [--out /tmp/w3_combat/shots] [--json]
import fs from 'fs';
import { openApp, ensureDist, sleep, finish, log, opt, ROOT, engine, installDomStub } from './lib.mjs';

const OUT = opt('out', '/tmp/w3_combat/shots'); fs.mkdirSync(OUT, { recursive: true });
const dist = ensureDist();
installDomStub(); await engine();
const kc = await import(ROOT + '/src/parts/kit_combat.js');
const level = kc.combatShowcase();
const res = { name: 'w3_combat.shots', status: 'PASS', summary: '', metrics: {}, offenders: [], notes: [] };
const bad = (m) => { res.offenders.push(m); res.status = 'FAIL'; log('  FAIL ' + m); };
const app = await openApp(dist, { width: 1280, height: 720 });
const { pg } = app; let n = 0; const errors = [];
pg.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
pg.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)); });
const shot = async (name) => { await sleep(300); const f = `${OUT}/${String(++n).padStart(2, '0')}_${name}.png`; await pg.screenshot({ path: f }); log('  shot ' + f); };
const ev = (fn, ...a) => pg.evaluate(fn, ...a);
const closePanel = async () => { if (await ev(() => !!document.querySelector('.cb-panel'))) { await pg.keyboard.press('Escape'); await sleep(500); } if (await ev(() => !!app.world?.paused || !!app.paused)) { await pg.keyboard.press('Enter'); await sleep(400); } };
const put = (x, y, z, yaw) => ev((a) => { const p = app.world.player; p.teleport ? p.teleport(new p.pos.constructor(a[0], a[1], a[2]), a[3]) : p.pos.set(a[0], a[1], a[2]); p.yaw = a[3]; p.vel?.set?.(0, 0, 0); if (app.world.ctx.game) app.world.ctx.game.hearts = 3; }, [x, y, z, yaw]);
try {
  await pg.waitForFunction(() => typeof window.app?.enterPlay === 'function', { timeout: 90000 });
  await ev((lvl) => app.enterPlay({ level: lvl }), level);
  await pg.waitForFunction(() => !!app.world?.ctx?.combat && !!app.world?.player, { timeout: 60000 }); await sleep(2000);
  await pg.keyboard.press('Enter'); await sleep(600);
  const info = await ev(() => { const c = app.world.ctx; return { ents: c.entities.length, cases: c.entities.filter((e) => e.part?.type === 'cb_gear_case').length, foes: c.entities.filter((e) => e.part?.type === 'cb_foe').length, boss: !!c.entities.find((e) => e.part?.type === 'boss_core') }; });
  res.metrics.showcase = info; log('  showcase', JSON.stringify(info)); if (info.cases !== 16) bad(`gear cases ${info.cases} != 16`);
  await put(0, 1.1, 9, Math.PI); await sleep(900); await shot('armory_start');
  await put(-17.5, 1.1, 6.5, Math.PI); await sleep(600); await shot('gear_case_close');
  // take a weapon and run a string + heavy against a role foe
  await ev(() => { const c = app.world.ctx; c.equipment.give('base_steel_sword'); });
  await put(-4, 1.1, -61, Math.PI); await sleep(1500); await shot('drill_yard_squads');
  for (let i = 0; i < 4; i++) { await pg.mouse.click(640, 360); await sleep(220); }
  await shot('blade_string');
  await sleep(1200); await shot('telegraph_rims');
  // rank bench panel
  await put(18.6, 1.1, 8, Math.PI / 2); await sleep(700); await pg.keyboard.press('KeyE');
  await sleep(800); const benchOpen = await ev(() => !!document.querySelector('.cb-panel')); if (!benchOpen) bad('bench panel did not open with the action key'); await shot('rank_bench_panel');
  await closePanel();
  // spells: give cards, cast some shapes at the crosshair
  await put(0, 1.1, -14, Math.PI); await sleep(500);
  await ev(() => { const s = app.world.ctx.spells; s.mana = s.maxMana = 200; for (const id of ['cb_beanstalk', 'cb_springcap', 'cb_rime_floe', 'cb_sunspot']) s.add(id); });
  for (let i = 0; i < 4; i++) { await ev((k) => { const s = app.world.ctx.spells; s.mana = 200; const p = app.world.player; p.yaw = Math.PI + (k - 1.5) * 0.35; s.cast(s.deck.findIndex((d) => d.id === ['cb_beanstalk', 'cb_springcap', 'cb_rime_floe', 'cb_sunspot'][k])); }, i); await sleep(400); }
  await sleep(500); await shot('spell_shapes');
  await put(-6, 1.1, -16.6, Math.PI); await sleep(700); await pg.keyboard.press('KeyE');
  await sleep(800); await shot('deck_table_panel'); await closePanel();
  // surface walk with reactions
  await put(-2, 1.1, -38, Math.PI); await sleep(800); await shot('surface_walk');
  await ev(() => { const c = app.world.ctx, E = c.elements; for (const s of E.surfaces()) { if (s.kind === 'oil') E.react(s, 'fire'); if (s.kind === 'puddle') E.react(s, 'ice'); } });
  await sleep(700); await shot('surface_reactions');
  // boss
  await put(0, 1.1, -97, Math.PI); await sleep(3500); await shot('boss_wake_bar');
  await ev(() => { const b = app.world.ctx.entities.find((e) => e.part?.type === 'boss_core'); b.open?.('missed'); for (let i = 0; i < 6; i++) { b.invuln = 0; b.onHit({ kind: 'slash', damage: 1, from: app.world.player, pos: b.pos.clone() }, app.world.ctx); } });
  await sleep(1500); await shot('boss_phase2');
  const bar = await ev(() => { const el = [...document.querySelectorAll('div')].find((d) => /Gauntlet Warden/.test(d.textContent || '') && d.children.length < 12); return !!el; });
  if (!bar) res.notes.push('boss bar text not found in DOM (may be canvas)');
} catch (e) { bad('script: ' + String(e.stack || e).slice(0, 300)); }
res.metrics.pageErrors = errors.length; if (errors.length) { res.notes.push('page errors: ' + errors.slice(0, 5).join(' || ')); }
res.summary = `${n} shots in ${OUT}` + (errors.length ? `, ${errors.length} page errors` : '');
await app.close?.();
finish(res);
process.exit(0);
