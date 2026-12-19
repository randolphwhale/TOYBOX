// W3-10 visual check in the real build: loads the Suit Up Park showcase (kit_suits.js suitsShowcase), plays it at 1280x720,
// puts every suit on the hero in turn (screenshot each, HUD chip included), then a few suit moves in action, and hero
// signature moves. Writes PNGs to --out (default /tmp/w3_suits/shots) and reports page errors.
// Usage: node dev/qa/w3_suits.shots.mjs [--dist /tmp/w3_suits/dist] [--out dir] [--only id,id]
import fs from 'fs';
import path from 'path';
import { puppeteer, serve, sleep, opt, log } from './lib.mjs';
const { suitsShowcase } = await import('../../src/parts/kit_suits.js');
const { SUIT_IDS } = await import('../../src/play/player/suits.js');

const dist = opt('dist', '/tmp/w3_suits/dist'); const out = opt('out', '/tmp/w3_suits/shots'); fs.mkdirSync(out, { recursive: true });
const only = (opt('only', '') || '').split(',').filter(Boolean);
// own boot (like lib.openApp) with long timeouts: a single-chunk build on a busy software renderer can take minutes to load
async function boot() {
  const pp = await puppeteer(); const { srv, url } = serve(dist);
  const b = await pp.launch({ headless: 'shell', protocolTimeout: 600000, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1280, height: 720 }); pg.setDefaultTimeout(300000); pg.setDefaultNavigationTimeout(300000);
  const errors = []; pg.on('pageerror', (e) => errors.push('[pageerror] ' + e.message.slice(0, 200))); pg.on('console', (m) => { if (m.type() === 'error') errors.push('[error] ' + m.text().slice(0, 200)); });
  await pg.goto(url, { waitUntil: 'domcontentloaded' }); await pg.waitForFunction(() => !!window.app?.editor, { timeout: 300000, polling: 1000 });
  await sleep(800); await pg.keyboard.press('Escape'); await pg.evaluate(() => document.querySelectorAll('button').forEach((x) => { if (/Got it/.test(x.textContent)) x.click(); }));
  return { pg, errors, async close() { try { await b.close(); } catch (e) {} srv.close(); } };
}
const A = await boot(); const { pg } = A;
const ev = (fn, ...a) => pg.evaluate(fn, ...a);
const shot = async (name) => { const f = path.join(out, name + '.png'); await pg.screenshot({ path: f }); return f; };
const level = JSON.parse(JSON.stringify(suitsShowcase()));
await ev((lvl) => { app.editor.ui.loadShowcase({ franchise: 'meadow', level: lvl, key: 'w3suits' }); }, level);
await sleep(1500);
await shot('00_editor_overview');
await ev(() => app.editor.play());
await pg.waitForFunction(() => app.mode === 'play' && !!app.world?.ctx?.player, { timeout: 240000, polling: 1000 });
await sleep(1500);
await shot('01_play_start');
const hold = async (k, ms) => { await pg.keyboard.down(k); await sleep(ms); await pg.keyboard.up(k); };
// each suit: put on, turn the hero to face the camera a little, short idle, screenshot
for (const id of SUIT_IDS) {
  if (only.length && !only.includes(id)) continue;
  await ev((id) => { const p = app.world.ctx.player; p.takeSuit?.('test'); p.pos.set(0, 1.05, 6); p.vel.set(0, 0, 0); p.giveSuit(id); p.yaw = Math.PI * 0.82; }, id);
  await sleep(900);
  await shot('suit_' + id);
}
// moves in action
const act = async (name, setup, fn, wait = 600) => { await ev(setup); await sleep(200); await fn(); await sleep(wait); await shot(name); };
await act('move_kite', () => { const p = app.world.ctx.player; p.takeSuit(); p.giveSuit('kite'); p.pos.set(0, 14, 6); p.vel.set(0, 0, -6); p.setState('fall'); }, async () => { await pg.keyboard.down('Space'); await sleep(900); }, 100);
await pg.keyboard.up('Space');
await act('move_springtail_coil', () => { const p = app.world.ctx.player; p.takeSuit(); p.pos.set(0, 1.05, 6); p.vel.set(0, 0, 0); p.giveSuit('springtail'); }, async () => { await pg.keyboard.down('ShiftLeft'); await pg.keyboard.down('KeyC'); await sleep(1300); }, 0);
await pg.keyboard.up('ShiftLeft'); await pg.keyboard.up('KeyC');
await act('move_pillbug_curl', () => { const p = app.world.ctx.player; p.takeSuit(); p.pos.set(0, 1.05, 6); p.giveSuit('pillbug'); }, async () => { await pg.keyboard.press('KeyE'); await hold('KeyW', 700); }, 0);
await act('move_fizz_rocket', () => { const p = app.world.ctx.player; p.takeSuit(); p.pos.set(0, 1.05, 6); p.giveSuit('fizzrocket'); }, async () => { await pg.keyboard.down('KeyE'); await sleep(700); await pg.keyboard.up('KeyE'); await sleep(250); }, 0);
await act('move_umbra_shade', () => { const p = app.world.ctx.player; p.takeSuit(); p.giveSuit('umbra'); p.pos.set(0, 1.05, 6); p.setState('shade'); p.unseen = true; }, async () => {}, 300);
await act('move_orbit_flip', () => { const p = app.world.ctx.player; p.takeSuit(); p.pos.set(0, 1.05, 6); p.giveSuit('orbit'); }, async () => { await pg.keyboard.press('KeyE'); await sleep(500); }, 0);
// hero signature moves
await act('hero_nova_hover', () => { const p = app.world.ctx.player; p.takeSuit(); app.world.ctx.heroes?.set?.('nova', { quiet: true }); p.pos.set(0, 1.05, 6); }, async () => { await pg.keyboard.down('Space'); await sleep(1100); }, 0);
await pg.keyboard.up('Space');
await act('hero_skye_updraft', () => { const p = app.world.ctx.player; app.world.ctx.heroes?.set?.('skye', { quiet: true }); p.pos.set(0, 1.05, 6); p.vel.set(0, 0, 0); }, async () => { await sleep(300); await pg.keyboard.press('KeyE'); await sleep(900); }, 0);
const st = await ev(() => ({ suit: app.world.ctx.player.suit?.id || null, hero: app.world.ctx.player.heroMove, chip: !!document.querySelector('#ui .tb-suitchip') }));
log('state', JSON.stringify(st));
const errs = A.errors.filter((e) => !/favicon|404/.test(e));
log(`w3_suits.shots: ${fs.readdirSync(out).length} shots in ${out}; page errors ${errs.length}`); for (const e of errs.slice(0, 10)) log('  ' + e);
await A.close?.();
process.exit(0);
