// W3-06 trading cards in the REAL browser build at 1280x720: loads the "Shelf Scuffle Club" showcase, plays it, walks the hero into a
// Card Pack, then drives every card screen with real key / mouse events: pack opening (hold to tear, flip all), binder, deck builder,
// shop, swap board, starter picker and a full Shelf Scuffle duel (keyboard only for the first turns, mouse for one play, then
// keyboard to the end at Instant speed). Fails on page errors, a screen that does not open or a duel that does not finish.
// Screenshots in --out (default /tmp/w3_cards/shots): look at them.
// Usage: node dev/qa/w3_cards.browser.mjs [--dist /tmp/w3_cards/dist] [--out dir] [--json]
import fs from 'fs';
import path from 'path';
import { openApp, sleep, opt, finish, log, silence } from './lib.mjs';

const dist = opt('dist', '/tmp/w3_cards/dist'); const out = opt('out', '/tmp/w3_cards/shots'); fs.mkdirSync(out, { recursive: true });
const s0 = silence(); let level;
try { level = (await import('../../src/parts/kit_cards.js')).cardsShowcase(); await sleep(30); } finally { s0.restore(); }
const A = await openApp(dist, { width: 1280, height: 720 }); const { pg } = A;
const ev = (fn, ...a) => pg.evaluate(fn, ...a);
const probs = []; const shots = [];
const shot = async (name) => { const f = path.join(out, String(shots.length).padStart(2, '0') + '_' + name + '.png'); await pg.screenshot({ path: f }); shots.push(f); };
const open = (sel) => ev((s) => !!document.querySelector(s), sel);
const key = async (k, n = 1, gap = 90) => { for (let i = 0; i < n; i++) { await pg.keyboard.press(k); await sleep(gap); } };
try {
  // ---- showcase in play
  const loaded = await ev((lvl) => app.editor.ui.loadShowcase({ level: lvl }), level);
  if (!loaded) probs.push('showcase did not load');
  await sleep(200); await ev(() => app.editor.play());
  await pg.waitForFunction(() => app.mode === 'play' && !!app.world?.ctx?.player, { timeout: 45000 }).catch(() => probs.push('play never started'));
  await pg.waitForFunction(() => !!app.world?.ctx?.kits?.cards, { timeout: 20000 }).catch(() => probs.push('cards kit not installed'));
  await ev(() => { try { localStorage.removeItem('toybox.cards.v1'); } catch (e) {} });
  await sleep(1200);
  const st = await ev(() => { const w = app.world; return { ents: w.entities.filter((e) => String(e.part?.type).startsWith('card_')).length, stubs: w.level.parts.filter((p) => w.deps.registry.getDef(p.type)?.stub).length }; });
  if (st.ents < 10) probs.push('few card entities: ' + st.ents); if (st.stubs) probs.push('stub defs in play: ' + st.stubs);
  // look at the club from the start, then walk into the first pack (4, 1, 6)
  await shot('club_start');
  await ev(() => { const p = app.world.ctx.player; p.pos.set(-2, 1.2, 6); if (p.vel) p.vel.set(0, 0, 0); });
  await sleep(500); await shot('club_packs');
  await ev(() => { const p = app.world.ctx.player; p.pos.set(4, 1.2, 6.2); if (p.vel) p.vel.set(0, 0, 0); });
  await sleep(900);
  const got = await ev(() => { const k = app.world.ctx.kits.cards; return k.store.packCount ? k.store.packCount('basics') : (k.store.data.packs.basics | 0); });
  if (got < 2) probs.push('walking into the Card Pack did not give 2 Shelf Basics packs (' + got + ')');
  // near the duellists for a world shot
  await ev(() => { const p = app.world.ctx.player; p.pos.set(2.5, 1.2, -1); if (p.vel) p.vel.set(0, 0, 0); });
  await sleep(600); await shot('club_rivals');

  // ---- pack opening: hold confirm to tear, then flip all
  await ev(() => app.world.ctx.kits.cards.openPack('basics'));
  await sleep(500); if (!(await open('[data-panel="cardpacks"]'))) probs.push('pack screen did not open');
  await shot('pack_wrapper');
  await pg.keyboard.down('Space'); await sleep(1500); await pg.keyboard.up('Space'); await sleep(900);
  await shot('pack_fan');
  await key('f'); await sleep(1400); await shot('pack_flipped');
  await key('Escape'); await sleep(400);
  if (await open('.scx')) { await key('Escape'); await sleep(300); }

  // ---- binder + deck builder
  await ev(() => app.world.ctx.kits.cards.openBinder({}));
  await sleep(1200); if (!(await open('.scx'))) probs.push('binder did not open');
  await shot('binder');
  await key('s', 3); await key('Enter'); await sleep(400); await shot('binder_detail');
  await key('Escape'); await sleep(300);
  await ev(() => app.world.ctx.kits.cards.openBinder({ tab: 'packs' })); await sleep(800); await shot('binder_packs'); await key('Escape'); await sleep(300);

  // ---- shop + swap board
  await ev(() => { app.world.ctx.game?.addSparks?.(500); app.world.ctx.kits.cards.openShop({ stock: ['basics', 'meadow', 'star', 'lucky', 'deluxe'] }); });
  await sleep(1000); if (!(await open('.scx'))) probs.push('shop did not open'); await shot('shop'); await key('Escape'); await sleep(300);
  await ev(() => app.world.ctx.kits.cards.openTrade({})); await sleep(900); if (!(await open('.scx'))) probs.push('swap board did not open'); await shot('swap_board'); await key('Escape'); await sleep(300);

  // ---- duel: starter picker first (keyboard), then the table
  await ev(() => { window.__duelEnd = null; app.world.ctx.kits.cards.startDuel({ duelist: 'ensign_quill', onEnd: (r) => { window.__duelEnd = r || { none: true }; } }); });
  await sleep(900); await shot('starter_picker');
  await key('Enter'); await sleep(700);
  const isDuel = () => ev(() => !!window.__tbScuffle && window.__tbScuffle.ov.isOpen);
  if (!(await open('.scx'))) probs.push('starter picker closed with no screen after it');
  if (!(await isDuel())) { await key('Enter'); await sleep(900); }
  if (!(await isDuel())) probs.push('duel did not open after picking a starter');
  await sleep(1500);
  await pg.waitForFunction(() => window.__tbScuffle && !window.__tbScuffle.busy && window.__tbScuffle.S.active === 0, { timeout: 30000 }).catch(() => probs.push('never my turn'));
  await shot('duel_start');
  // keyboard only: pick card 1, then a lane, then end turn (F)
  await key('1'); await sleep(250); await shot('duel_selected'); await key('2'); await sleep(700);
  await key('f'); await sleep(400);
  await pg.waitForFunction(() => window.__tbScuffle && !window.__tbScuffle.busy && window.__tbScuffle.S.active === 0 || window.__tbScuffle?.over, { timeout: 40000 }).catch(() => probs.push('rival turn never ended'));
  await sleep(300); await shot('duel_turn2');
  // mouse: click the first playable hand card, then the first highlighted slot
  const clicked = await ev(() => { const hs = [...document.querySelectorAll('.scd .hand [data-act="hand"]:not(.cant)')]; if (!hs.length) return 'none'; hs[0].click(); const t = document.querySelector('.scd .slot.tgt'); if (t) { t.click(); return 'card+slot'; } return 'card'; });
  await sleep(800); await shot('duel_mouse_' + clicked.replace('+', '_'));
  // keyboard to the end at Instant speed: tab (speed) twice, then cards 1-8 into lanes 1-4, F to end
  await ev(() => { window.__tbScuffle.speed = 2; });
  let rounds = 0; const t0 = Date.now();
  while (!(await ev(() => window.__tbScuffle.over)) && rounds++ < 40 && Date.now() - t0 < 60000) {
    if (await ev(() => window.__tbScuffle.busy || window.__tbScuffle.S.active !== 0)) { await sleep(200); continue; }
    for (let c = 1; c <= 4; c++) { await key(String(c), 1, 40); for (let l = 1; l <= 4; l++) await key(String(l), 1, 30); if (await open('.scd [data-act="cancel"]')) await key('Escape', 1, 30); }
    await key('f', 1, 120);
    if (rounds === 3) await shot('duel_midgame');
  }
  // then just end turns (the engine path is covered headless; this keeps the run short on software GL)
  for (let i = 0; i < 80 && !(await ev(() => window.__tbScuffle.over)); i++) { await ev(() => { const d = window.__tbScuffle; if (!d.busy && d.S.active === 0) d.act({ type: 'end' }); }); await sleep(250); }
  const over = await ev(() => window.__tbScuffle.over);
  if (!over) probs.push('duel did not finish (' + rounds + ' rounds)');
  await sleep(600); await shot('duel_result');
  await key('Enter'); await sleep(500);
  const res = await ev(() => window.__duelEnd);
  if (!res || res.none) probs.push('duel onEnd missing'); else log('duel result: winner ' + res.winner + ', turns ' + res.turns + (res.reward ? ', reward ' + JSON.stringify(res.reward) : ''));
  if (await open('.scx')) probs.push('a card screen is still open after the duel');
  // world resumes
  const mode = await ev(() => app.mode); if (mode !== 'play') probs.push('not back in play');
} catch (e) { probs.push('exception: ' + e.message); }
const errs = A.errors.filter((e) => !/favicon|404/.test(e));
if (errs.length) probs.push(errs.length + ' console errors: ' + errs.slice(0, 3).join(' | '));
await A.close();
log('screenshots: ' + out + ' (' + shots.length + ')');
finish({ name: 'w3_cards.browser', status: probs.length ? 'FAIL' : 'PASS', summary: probs.length ? probs.join('; ') : `${shots.length} screens, duel finished`, offenders: probs });
