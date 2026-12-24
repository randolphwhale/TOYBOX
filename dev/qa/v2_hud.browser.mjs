// V2-10 HUD shell in the real build: plays the sample level at 1280x720 and 1024x640, piles every HUD widget on at once
// (coins, toasts with glyph tokens, knack badge, powerups, boss bar with phases, level time limit, rule countdown + counter,
// several goals, air meter, hints) and checks with HudLayout.overlaps() that no two region members intersect. Also checks:
// prompts follow rebinding (controls card + toast tokens), the controls card / editor hint fade on the wall clock, the boss bar
// stamps "Defeated!", the win card navigates with the keyboard (one step per tap), the lose card, the pause card restyle, and
// that the page logs no errors. Screenshots go to --out (default /tmp/V2-10/shots); look at them.
// Usage: node dev/qa/v2_hud.browser.mjs [--dist /tmp/v2-10/dist] [--out dir] [--json]
import fs from 'fs';
import path from 'path';
import { openApp, opt, sleep, finish, log } from './lib.mjs';

const dist = opt('dist', '/tmp/v2-10/dist'); const out = opt('out', '/tmp/V2-10/shots'); fs.mkdirSync(out, { recursive: true });
let pass = 0, fail = 0; const offenders = []; const metrics = {}; const notes = [];
const FOREIGN = [/\.escape is not a function/]; // editor Palette thumb pump (another stream), not the HUD
const ok = (c, m) => { if (c) { pass++; log('  PASS ' + m); } else { fail++; offenders.push(m); log('  FAIL ' + m); } };

// a level with several goals, a rule counter shown on the HUD and a time limit
const LEVEL_PATCH = (lvl) => {
  lvl.settings = { ...(lvl.settings || {}), timeLimit: 95, objectives: [{ type: 'collect', count: 30, label: 'Collect 30 coins' }, { type: 'defeat', count: 3, label: 'Bop 3 baddies' }, { type: 'reach_goal', label: 'Reach the {action} goal flag' }], objectiveMode: 'all' };
  lvl.ext = { ...(lvl.ext || {}), vars: { gems: { value: 2, max: 5, hud: { label: 'Gems', icon: 'sparkle' } } } };
  return lvl;
};

async function scenario(size) {
  const [W, H] = size; const tag = `${W}x${H}`;
  log(`-- ${tag}`);
  const A = await openApp(dist, { width: W, height: H }); const { pg } = A;
  if(process.argv.includes('--software-layout'))await pg.evaluate(()=>app.renderer.setPixelRatio(.2));
  const shot = (n) => pg.screenshot({ path: path.join(out, `${tag}_${n}.png`) });
  const overlaps = () => pg.evaluate(() => { app.hud.layout.relayout(); return app.hud.layout.overlaps(); });
  try {
    await pg.evaluate(`(() => { const l = structuredClone(app.store.getLevel()); (${LEVEL_PATCH.toString()})(l); app.enterPlay({ level: l }); })()`);
    await sleep(1800);
    ok(await pg.evaluate(() => !document.querySelector('.hud').classList.contains('tb-hidden')), `${tag} HUD attached`);
    ok(await pg.evaluate(() => (app.hud.controlsFresh || !document.querySelector('.hud-controls').classList.contains('fade')) && /Jump/.test(document.querySelector('.hud-controls').textContent)), `${tag} controls card up on the first visit`);
    await shot('01_start');
    let ov = await overlaps(); ok(ov.length === 0, `${tag} start: no HUD overlaps ${JSON.stringify(ov)}`);
    // prompts follow rebinding: jump -> K
    const reb = await pg.evaluate(() => { const b = app.world.input.bindings; const before = document.querySelector('.hud-controls').textContent; b.assign('jump', 'KeyK', { context: 'foot', slot: 'a', mode: 'replace' }); const after = document.querySelector('.hud-controls').textContent; app.hud.toast('{jump} Hop over it', 2000); const t = [...document.querySelectorAll('.hud-toast')].pop()?.textContent || ''; b.resetAction?.('jump', 'foot'); return { changed: before !== after, k: /\bK Jump/.test(after), toastKbd: t === 'K Hop over it' }; });
    ok(reb.changed && reb.k, `${tag} controls card re-renders on rebinding (shows K)`);
    ok(reb.toastKbd, `${tag} toast tokens expand to the live key glyph`);
    await sleep(6000);
    ok(await pg.evaluate(() => document.querySelector('.hud-controls').classList.contains('fade')), `${tag} controls card fades on the wall clock`);
    ok(await pg.evaluate(() => document.querySelector('.hud-tabhint').classList.contains('dim')), `${tag} editor hint dims`);
    ok(await pg.evaluate(() => document.querySelector('.hx-obj')?.classList.contains('mini')), `${tag} goal tracker compacts when idle`);
    // pile everything on
    await pg.evaluate(() => {
      const c = app.world.ctx;
      c.game.addCoins?.(12); c.game.addStar?.(); c.game.addKey?.();
      c.events.emit('toast', 'Bridge appears!'); c.events.emit('toast', { text: '{action} Open the gate' }); c.events.emit('toast', 'New sticker: wow');
      c.events.emit('playerKnack', { name: 'wallKick', on: true });
      c.events.emit('powerup', { id: 'wings', duration: 12 }); c.events.emit('powerup', { id: 'boots', duration: 20 });
      c.bossBar?.show('Grumblejaw the Unshaken', 9, 10, { subtitle: 'Warden of the Summit', phases: [0.66, 0.33] });
      c.rules?.startTimer?.({ name: 'Bridge', seconds: 25, label: 'Bridge' });
      c.rules?.vars?.add?.('gems', 1);
      c.hud.setMeter('qa', { label: 'Flow', value: 0.6, color: '#ff2fa8' });
    });
    await sleep(450);
    const badgeGap=await pg.evaluate(()=>{
      const badge=document.querySelector('.hz-knack.on'),toast=document.querySelector('.hud-toasts');
      return badge&&toast?toast.getBoundingClientRect().top-badge.getBoundingClientRect().bottom:-1;
    });
    ok(badgeGap>=10,tag+' room for a sliding toast below the move card ('+badgeGap+'px)');
    await sleep(450); await shot('02_busy');
    ov = await overlaps(); metrics[`overlaps_${tag}`] = ov.length; ok(ov.length === 0, `${tag} busy: no HUD overlaps ${JSON.stringify(ov)}`);
    const busy = await pg.evaluate(() => ({
      knack: document.querySelector('.hz-knack.on')?.textContent || '', rt: document.querySelector('.hz-rtimer')?.textContent || '', rc: document.querySelector('.hud-count.rule')?.textContent || '',
      timer: !document.querySelector('.hud-timer').classList.contains('tb-hidden'), boss: document.querySelector('.hx-boss.on .hh-text')?.textContent || '', notches: app.hud.widgets.find((w) => w.st)?.st.phases.length,
      overlayPills: [...document.querySelectorAll('.tbr .tm, .tbr .cn')].some((e) => getComputedStyle(e).display !== 'none'),
    }));
    ok(/New move/i.test(busy.knack) && /Wall Kick/.test(busy.knack), `${tag} knack badge shows the move (${busy.knack.slice(0, 40)})`);
    ok(/Bridge/.test(busy.rt) && /0:2\d/.test(busy.rt), `${tag} rule countdown drawn in the top-centre stack (${busy.rt})`);
    ok(/Gems/.test(busy.rc) && /3 \/ 5/.test(busy.rc), `${tag} rule counter "Show on HUD" in the counters row (${busy.rc})`);
    ok(busy.timer, `${tag} level time limit counts down`);
    ok(/Warden of the Summit/.test(busy.boss) && busy.notches === 2, `${tag} boss bar subtitle + phase notches`);
    ok(!busy.overlayPills, `${tag} logic/overlay.js pills step aside (no double timer)`);
    // boss phase + defeat
    await pg.evaluate(() => { const c = app.world.ctx; c.bossBar.update(6); });
    await sleep(200); ok(await pg.evaluate(() => document.querySelector('.hx-boss').classList.contains('phase')), `${tag} crossing a phase notch flashes the bar`);
    await pg.evaluate(() => app.world.ctx.bossBar.update(0)); await sleep(500); await shot('03_boss_defeated');
    ok(await pg.evaluate(() => document.querySelector('.hx-boss').classList.contains('dead') && /Defeated!/.test(document.querySelector('.hx-boss .hh-text').textContent)), `${tag} boss bar says Defeated!`);
    await pg.evaluate(() => app.world.ctx.bossBar.hide());
    // air meter beside the hero
    await pg.evaluate(() => { const p = app.world.ctx.player; p.airMax = 10; p.airLeft = 2.2; });
    await sleep(500); await shot('04_air');
    const air = await pg.evaluate(() => { const a = document.querySelector('.hz-air'); return { on: a.classList.contains('on'), low: a.classList.contains('low'), n: a.querySelector('.n').textContent, r: a.getBoundingClientRect().toJSON() }; });
    ok(air.on && air.low && air.n === '3', `${tag} air meter: on, low, seconds left (${air.n})`);
    ok(air.r.left > 0 && air.r.right < W && air.r.top > 0 && air.r.bottom < H, `${tag} air meter on screen`);
    await pg.evaluate(() => { const p = app.world.ctx.player; p.airLeft = p.airMax; }); await pg.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
    ok(await pg.evaluate(() => !document.querySelector('.hz-air').classList.contains('on')), `${tag} air meter hides at full air`);
    // pause card
    await pg.evaluate(() => app.pauseGame()); await sleep(500); await shot('05_pause');
    ok(await pg.evaluate(() => { const c = document.querySelector('.pause-pane'); return c.width > 0 && c.getContext('2d').getImageData(c.width >> 1, c.height >> 1, 1, 1).data[3] === 255; }), `${tag} pause menu is drawn in the middle`);
    await pg.evaluate(() => app.pause.resume()); await sleep(300);
    // lose card
    await pg.evaluate(() => app.hud.showLose({ title: 'Out of tries!', sub: 'Back you go. Have another run at it!' })); await sleep(600);
    const lose = await pg.evaluate(() => !!document.querySelector('.hud-lose .ban')); // check before the (slow) screenshot: the card leaves by itself at 2.4 s
    await shot('06_lose'); ok(lose, `${tag} lose card`);
    await pg.evaluate(() => app.hud.hideLose());
    // win card + keyboard nav
    await pg.evaluate(() => app.world.ctx.game.win({ force: true })); await sleep(1400); await shot('07_win');
    ok(await pg.evaluate(() => document.querySelectorAll('.hud-win .hz-mi').length === 2 && document.querySelector('.hud-win .hz-mi.sel')?.textContent.includes('Play again')), `${tag} win card with Play again selected`);
    await pg.keyboard.down('ArrowDown'); await sleep(60); await pg.keyboard.up('ArrowDown');
    // The card consumes taps on animation frames. Observe two completed frames
    // even when a single software WebGL draw takes longer than 250 ms.
    await pg.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
    ok(await pg.evaluate(() => document.querySelector('.hud-win .hz-mi.sel')?.textContent.includes('Back to editor')), `${tag} win card: one tap moves one step`);
    ok(await pg.evaluate(() => document.querySelector('.hud').classList.contains('hz-dim')), `${tag} HUD dims behind the card`);
    ok(await pg.evaluate(() => { const c = document.querySelector('.hud-win .result-pane'); return !!c?.width && c.getContext('2d').getImageData(0, 0, c.width, c.height).data.some((v, i) => i % 4 === 3 && v); }), `${tag} win card is drawn`);
  } catch (e) { ok(false, `${tag} exception: ${e.message}`); }
  // errors from other streams' work in progress (editor palette etc.) are listed as notes, not HUD failures
  const foreign = A.errors.filter((e) => FOREIGN.some((r) => r.test(e))); const mine = A.errors.filter((e) => !foreign.includes(e));
  if (foreign.length) notes.push(`${tag}: ${foreign.length} page error(s) outside the HUD: ${[...new Set(foreign)].slice(0, 2).join(' | ')}`);
  ok(mine.length === 0, `${tag} no page errors ${mine.slice(0, 3).join(' | ')}`);
  await A.close();
}

for (const s of [[1280, 720], [1024, 640]]) await scenario(s);
finish({ name: 'v2_hud.browser', status: fail ? 'FAIL' : 'PASS', summary: `${pass}/${pass + fail} checks pass (HUD overlaps 1280x720: ${metrics['overlaps_1280x720'] ?? '?'}, 1024x640: ${metrics['overlaps_1024x640'] ?? '?'})`, metrics, offenders, notes: [`screenshots in ${out}`, ...notes] });
