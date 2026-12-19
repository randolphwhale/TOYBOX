// W3-08 RPG layer: real-build screenshots at 1280x720 (puppeteer) of the Thistlewick showcase: HUD, quest offer, the journal's six
// tabs, damage numbers + level badges in the keep, a chest burst with rarity beams, the level-up moment, the editor's RPG window.
//   node dev/qa/w3_rpg.shots.mjs [--dist /tmp/w3_rpg/dist] [--build] [--out /tmp/w3_rpg/shots] [--json]
import fs from 'fs';
import { openApp, ensureDist, sleep, finish, log, opt, ROOT, engine, installDomStub } from './lib.mjs';

const OUT = opt('out', '/tmp/w3_rpg/shots'); fs.mkdirSync(OUT, { recursive: true });
const dist = ensureDist();
installDomStub(); await engine(); // registry first (kit_rpg.js sits in a franchise import cycle)
const kr = await import(ROOT + '/src/parts/kit_rpg.js');
const level = kr.rpgShowcase();
const res = { name: 'w3_rpg.shots', status: 'PASS', summary: '', metrics: {}, offenders: [], notes: [] };
const bad = (m) => { res.offenders.push(m); res.status = 'FAIL'; log('  FAIL ' + m); };
const app = await openApp(dist, { width: 1280, height: 720 });
const { pg } = app; let n = 0;
const shot = async (name) => { await sleep(350); const f = `${OUT}/${String(++n).padStart(2, '0')}_${name}.png`; await pg.screenshot({ path: f }); log('  shot ' + f); };
const ev = (fn, ...a) => pg.evaluate(fn, ...a);
try {
  await ev((lvl) => app.enterPlay({ level: lvl }), level);
  await pg.waitForFunction(() => !!app.world?.ctx?.kits?.rpg, { timeout: 60000 }); await sleep(1500);
  await pg.keyboard.press('Enter'); await sleep(800);
  const ok = await ev(() => { const r = app.world.ctx.kits.rpg; return { lvl: r.level, ui: !!r.ui?.el, enemies: r.enemies.size }; });
  log('  rpg', JSON.stringify(ok)); if (!ok.ui) bad('RPG HUD missing');
  await shot('village_start_hud');
  // walk up to the baker and talk: the quest offer
  await ev(() => { const w = app.world, p = w.player; const b = w.ctx.entities.find((e) => e.displayName === 'Baker Hollis'); p.pos.set(b.pos.x - 2.2, b.pos.y + 0.1, b.pos.z); p.yaw = Math.PI / 2; p.vel?.set?.(0, 0, 0); });
  await sleep(700); await shot('baker_marker_prompt');
  await ev(() => { const b = app.world.ctx.entities.find((e) => e.displayName === 'Baker Hollis'); b.interact(); }); await sleep(1500);
  await pg.keyboard.press('KeyE'); await sleep(1600); await shot('quest_offer_dialogue');
  await pg.keyboard.press('KeyE'); await sleep(600); await pg.keyboard.press('KeyE'); await sleep(900); await pg.keyboard.press('KeyE'); await sleep(600);
  const st = await ev(() => app.world.ctx.kits.rpg.questState('sticky_errand')); log('  quest state after the talk', st);
  if (st !== 'active') { await ev(() => { app.world.ctx._npcHub?.closePanel?.(); app.world.ctx.kits.rpg.startQuest('sticky_errand'); }); res.notes.push('quest accepted by script (dialogue keys did not land on the accept choice)'); }
  await sleep(600); await shot('quest_tracker');
  // the journal: six tabs (journal key, then tabs by click)
  await ev(() => { const r = app.world.ctx.kits.rpg; r.giveXp(260); r.addItem('heart_tonic', 4); r.addItem('fish_pie', 2); r.addItem('fuse_bomb', 5); r.addItem('honeycomb', 2); r.addItem('mana_fizz', 1); r.addItem('magnet_brew', 1);
    for (const d of r.roll('treasure_l', { level: 5 })) r.pickup(d); });
  await sleep(2500);
  // the giver's closing line may still be up: finish it (the journal does not open over a conversation)
  if (await ev(() => !!app.world.ctx._npcHub?.talking || !!document.querySelector('.dlg, .dialogue, [class*=dialog]'))) { await pg.keyboard.press('KeyE'); await sleep(700); }
  await pg.keyboard.press('KeyG'); await sleep(900);
  const open = await ev(() => !!document.querySelector('.rpg-book-back')); if (!open) { bad('journal key did not open the book'); await ev(() => app.world.ctx.kits.rpg.openBook('char')); await sleep(600); }
  await shot('journal_character');
  for (const tab of ['skills', 'bag', 'quests', 'map', 'party']) {
    const clicked = await ev((t) => { const b = document.querySelector(`.rpg-book [data-tab="${t}"]`); if (b) { b.click(); return true; } const r = app.world.ctx.kits.rpg; r.ui?.book?.setTab?.(t); return false; }, tab);
    await sleep(700); await shot('journal_' + tab + (clicked ? '' : '_api'));
  }
  await pg.keyboard.press('Escape'); await sleep(700);
  const closed = await ev(() => !document.querySelector('.rpg-book-back')); if (!closed) bad('Escape did not close the journal');
  // recruit a companion, then fight in the keep courtyard: damage numbers, level badges
  await ev(() => { const w = app.world, r = w.ctx.kits.rpg; const k = w.ctx.entities.find((e) => e.isRecruit && e.archId === 'retired_knight'); r.dialogueAction({ do: 'rpgJoin' }, k); });
  await sleep(1500); await shot('companion_joined');
  await ev(() => { const w = app.world, p = w.player; p.pos.set(-2, 1.1, -50); p.yaw = Math.PI; p.vel?.set?.(0, 0, 0); });
  await sleep(2500);
  await ev(() => { const w = app.world, r = w.ctx.kits.rpg, P = w.player; let k = 0; for (const [e] of r.enemies) { if (e.dead || e.pos.distanceTo(P.pos) > 22) continue; for (let i = 0; i < 2; i++) e.onHit({ kind: 'slash', damage: 1, from: P, owner: P, dir: e.pos.clone().sub(P.pos).normalize() }, w.ctx); if (++k > 4) break; } });
  await sleep(250); await shot('keep_damage_numbers_badges');
  // a chest burst (royal: rarity beams)
  await ev(() => { const w = app.world, p = w.player; const c = w.ctx.entities.find((e) => e.isChest && e.part.$pid === 'ch_locked'); w.ctx.game.addKey(); p.pos.set(c.pos.x - 2.4, c.pos.y + 0.1, c.pos.z + 1.5); p.yaw = 2.2; c.interact(); });
  await sleep(700); await shot('chest_burst_beams');
  await sleep(2500); await shot('loot_feed');
  // level-up moment
  await ev(() => { const r = app.world.ctx.kits.rpg; r.giveXp(r.xpNext - r.xp + 5); });
  await sleep(1300); await shot('level_up');
  const errs = app.errors.filter((e) => /rpg|kit-rpg/i.test(e)); if (errs.length) bad('page errors: ' + errs.slice(0, 3).join(' | '));
  // the editor: the RPG window over the showcase
  await ev(() => app.exitPlay()); await sleep(1200);
  await ev((lvl) => app.editor.ui.loadShowcase({ franchise: 'meadow', level: lvl, key: 'rpg' }), level); await sleep(2000);
  await ev(() => app.editor.ui.openPanel('rpg')); await sleep(2500); await shot('editor_rpg_quests');
  await ev(() => { const b = [...document.querySelectorAll('.rpe-tabs button')].find((x) => /Loot/.test(x.textContent)); b?.click(); }); await sleep(500);
  await ev(() => { const b = [...document.querySelectorAll('.rpe button')].find((x) => /Roll 100/.test(x.textContent)); b?.click(); }); await sleep(600); await shot('editor_rpg_loot');
  await ev(() => { const b = [...document.querySelectorAll('.rpe-tabs button')].find((x) => /Settings/.test(x.textContent)); b?.click(); }); await sleep(500); await shot('editor_rpg_settings');
  res.metrics.pageErrors = app.errors.length; res.notes.push(...app.errors.slice(0, 8));
} catch (e) { bad('crash: ' + (e.stack || e).toString().slice(0, 300)); }
await app.close();
res.summary = `${n} shots in ${OUT}`;
finish(res);
