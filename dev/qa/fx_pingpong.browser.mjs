// fx_pingpong in the real build (1280x720): Net Sports Park -> walk to the table tennis table -> {action} opens the minigame:
//   the camera moves to the close behind-the-paddle shot (table fills the view), the hero hides, the intro card offers the
//   rival levels, the match runs (a scripted paddle plays a few rallies), the HUD shows score / rally / hit flashes, keyboard
//   input moves the paddle, Esc leaves (camera back, hero visible, play input back). Screenshots go to --out: look at them.
// Usage: node dev/qa/fx_pingpong.browser.mjs [--dist /tmp/fx_pingpong/dist] [--out /tmp/fx_pingpong/shots] [--build]
import fs from 'fs';
import path from 'path';
import { openApp, opt, sleep, finish, log, ensureDist, PAGE_SHOWCASES, PAGE_LOAD_SHOWCASE } from './lib.mjs';

import { ARGS } from './lib.mjs';
if (!ARGS.includes('--dist')) ARGS.push('--dist', '/tmp/fx_pingpong/dist'); // the stream's own build, never the shared dist/
const dist = ensureDist({ rebuild: process.argv.includes('--build') || !fs.existsSync(path.join(opt('dist', '/tmp/fx_pingpong/dist'), 'index.html')) });
const out = opt('out', '/tmp/fx_pingpong/shots'); fs.mkdirSync(out, { recursive: true });
let pass = 0, fail = 0; const offenders = [], metrics = {};
const ok = (c, m) => { if (c) { pass++; log('  PASS ' + m); } else { fail++; offenders.push(m); log('  FAIL ' + m); } };
const A = await openApp(dist, { width: 1280, height: 720 }); const { pg } = A;
const ev = (fn, ...a) => pg.evaluate(fn, ...a);
const shot = (n) => pg.screenshot({ path: path.join(out, n + '.png') });
try {
  const key = (await ev(PAGE_SHOWCASES)).find((k) => /Net_Sports/i.test(k));
  ok(!!key, 'Net Sports showcase listed (' + key + ')');
  await ev(PAGE_LOAD_SHOWCASE(key)); await sleep(200);
  await ev(() => app.editor.play());
  await pg.waitForFunction(() => app.mode === 'play' && !!app.world?.ctx?.player, { timeout: 60000 });
  await sleep(1200);
  await ev(() => { const c = app.world.ctx; c.player.invincible = true; app.world.input.testPointerLock = true; const n = c.volley.nets.find((x) => x.court.sport === 'tabletennis'); const p = n.court.fromCourt(-n.court.D.halfLen - 1.2, 0, n.pos.y + 0.4); c.player.teleport(p, 0); });
  await sleep(1500);
  const st0 = await ev(() => { const c = app.world.ctx, a = c.volley.active; return { active: !!a, sport: a?.sport, miniOn: a?.miniOn, state: a?.state, prompt: !!document.querySelector('.mgp.on') }; });
  ok(st0.active && st0.sport === 'tabletennis' && st0.miniOn && st0.state === 'station', 'table tennis station active ' + JSON.stringify(st0));
  ok(st0.prompt, 'play prompt shown at the table');
  await shot('01_station_prompt');
  await pg.keyboard.press('KeyE'); await sleep(400);
  await pg.waitForFunction(() => !!app.world.ctx.volley.active?.mini, { timeout: 15000 }).catch(() => {});
  await sleep(1200);
  const st1 = await ev(() => { const c = app.world.ctx, m = c.volley.active.mini; return { mini: !!m, state: m?.state, card: !!document.querySelector('.ppg-card.on'), modal: document.body.dataset.uiModal || '', heroVis: c.player.object3D.visible, hint: (c.camera.rig?.hints?.() || []).some((h) => h.source === 'pingpong') }; });
  ok(st1.mini && st1.state === 'intro' && st1.card, 'minigame opens on the intro card ' + JSON.stringify(st1));
  ok(/pingpong/.test(st1.modal), 'uiStack modal pingpong open');
  ok(!st1.heroVis, 'hero hidden during the minigame');
  ok(st1.hint, 'camera hint pushed');
  await shot('02_intro_card');
  await pg.keyboard.press('KeyD'); await sleep(150); await pg.keyboard.press('KeyA'); await sleep(150); await pg.keyboard.press('KeyA'); await sleep(150); // medium -> hard -> medium -> easy (easy draws the path hint)
  await pg.keyboard.press('KeyE'); await sleep(600);
  const st2 = await ev(() => { const m = app.world.ctx.volley.active.mini; return { state: m.state, tier: m.tier, gstate: m.game?.state }; });
  ok((st2.state === 'play' || st2.state === 'ready') && st2.tier === 'easy', 'match started at the picked level ' + JSON.stringify(st2));
  // camera framing: table centre and both table ends project inside the view
  const fr = await ev(() => {
    const c = app.world.ctx, m = c.volley.active.mini, cam = c.camera.camera, T = m.root.position.constructor;
    const P = (x, y, z) => { const v = m._world(x, y, z, new T()).project(cam); return [+v.x.toFixed(2), +v.y.toFixed(2)]; };
    return { near: [P(-0.76, 0, -1.37), P(0.76, 0, -1.37)], far: [P(-0.76, 0, 1.37), P(0.76, 0, 1.37)], net: P(0, 0.15, 0) };
  });
  metrics.framing = fr;
  const inView = (p) => Math.abs(p[0]) <= 1.05 && Math.abs(p[1]) <= 1.05;
  ok(fr.far.every(inView) && inView(fr.net), 'far end + net in view ' + JSON.stringify(fr));
  ok(Math.abs(fr.far[0][0] - fr.far[1][0]) > 0.35, 'table fills the view (far end width ' + Math.abs(fr.far[0][0] - fr.far[1][0]).toFixed(2) + ' NDC)');
  // keys: the paddle moves with the bound left / right keys
  const [x0, t0] = await ev(() => { const g = app.world.ctx.volley.active.mini.game; return [g.paddles.player.x, g.t]; });
  await pg.keyboard.down('KeyA'); await sleep(900); await pg.keyboard.up('KeyA'); await sleep(100);
  const [x1, t1] = await ev(() => { const g = app.world.ctx.volley.active.mini.game; return [g.paddles.player.x, g.t]; });
  metrics.matchTimePerWallSecond = +((t1 - t0) / 1.0).toFixed(2);
  ok(x1 > x0 + 0.1, `keys move the paddle (A: x ${x0.toFixed(2)} -> ${x1.toFixed(2)} in ${(t1 - t0).toFixed(2)} s match time; left = +x)`);
  // mouse motion switches to the mouse scheme and moves the paddle target
  await pg.mouse.move(640, 400); await pg.mouse.move(700, 380, { steps: 6 }); await sleep(200);
  const ms = await ev(() => { const P = app.world.ctx.volley.active.mini.game.paddles.player; return { mode: P.mode, tx: P.tx }; });
  ok(ms.mode === 'mouse', 'mouse motion -> mouse scheme ' + JSON.stringify(ms));
  // scripted paddle: track the predicted meeting point (mouse model), serve when it is our serve
  await ev(() => {
    const m = app.world.ctx.volley.active.mini; window.__ppBot = setInterval(() => {
      const g = m.game; if (!g) return; const P = g.paddles.player; P.mode = 'mouse';
      if (g.state === 'serve' && g.rally.server === 'player' && g.stateT > 0.6) g.press('player', {});
      if (g.state === 'toss' && g.rally.server === 'player' && g.t - g.tossT > g.tossIdeal - 0.01) g.press('player', { back: true });
      const pr = g.pred.player; if (pr?.ok && g.rally.lastHitter === 'rival') { P.tx = pr.x; P.ty = pr.y - 0.04; P.mods = { top: Math.random() < 0.5 }; } else { P.tx = 0; P.ty = 0.25; }
    }, 16);
  });
  let flashSeen = false, rallySeen = 0, flashShot = false, pathShot = false;
  for (let i = 0; i < 40; i++) {
    await sleep(900);
    const s = await ev(() => ({ fl: !!document.querySelector('.ppg-flash.on'), r: +(document.querySelector('.ppg-rally b')?.textContent || 0) }));
    flashSeen ||= s.fl; rallySeen = Math.max(rallySeen, s.r);
    if (i > 8 && flashSeen && (await ev(() => { const g = app.world.ctx.volley.active.mini.game; return g.stats.hits.player + g.stats.hits.rival; })) >= 6) break;
    const path = await ev(() => app.world.ctx.volley.active.mini.pathM.visible);
    if (path && !pathShot) { pathShot = true; await shot('03_rally_easy_path'); }
    if (s.fl && !flashShot) { flashShot = true; await shot('03_rally_flash'); } else if (i === 9) await shot('03_rally_' + i);
  }
  const st3 = await ev(() => { const g = app.world.ctx.volley.active.mini.game; return { pts: g.score.pts, hits: g.stats.hits, points: g.stats.points.length, sb: document.querySelector('.ppg-sb .me .n')?.textContent }; });
  metrics.rally = st3;
  ok(st3.hits.player + st3.hits.rival >= 4, 'rallies happen (hits ' + JSON.stringify(st3.hits) + ')');
  ok(flashSeen, 'hit quality flash shown');
  ok(pathShot, 'easy: the path hint to your paddle is drawn');
  ok(st3.sb === String(st3.pts.player), 'scoreboard shows the points');
  // let the rival serve once / see a point banner
  await sleep(2500); await shot('04_point');
  await ev(() => clearInterval(window.__ppBot));
  // Esc leaves
  await pg.keyboard.press('Escape'); await sleep(1400);
  const st4 = await ev(() => { const c = app.world.ctx, a = c.volley.active; return { mini: !!a?.mini, state: a?.state, heroVis: c.player.object3D.visible, modal: document.body.dataset.uiModal || '', hud: !!document.querySelector('.ppg'), hint: (c.camera.rig?.hints?.() || []).some((h) => h.source === 'pingpong'), paused: !!document.querySelector('.pause-overlay.on, .po.on') }; });
  ok(!st4.mini && st4.state === 'station', 'Esc leaves the minigame ' + JSON.stringify(st4));
  ok(st4.heroVis && !/pingpong/.test(st4.modal) && !st4.hud && !st4.hint, 'hero, camera, HUD restored');
  await shot('05_after_exit');
  // play input works again
  const p0 = await ev(() => app.world.ctx.player.pos.x); await pg.keyboard.down('KeyD'); await sleep(500); await pg.keyboard.up('KeyD');
  const p1 = await ev(() => app.world.ctx.player.pos.x);
  ok(Math.abs(p1 - p0) > 0.3, `hero walks again after leaving (${p0.toFixed(2)} -> ${p1.toFixed(2)})`);
  ok(A.errors.length === 0, 'no console errors' + (A.errors.length ? ': ' + A.errors.slice(0, 3).join(' | ') : ''));
} catch (e) { ok(false, 'exception: ' + (e.stack || e).toString().slice(0, 300)); }
await A.close();
finish({ name: 'fx_pingpong.browser', status: fail ? 'FAIL' : 'PASS', summary: `${pass} passed, ${fail} failed`, metrics, offenders });
