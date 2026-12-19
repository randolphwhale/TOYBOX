// V1-06 Rules: real-build visual check. Builds to /tmp/v106/dist (never dist/), plays a rules demo level at 1280x720 and saves
// screenshots to /tmp/v106/shots: editor view, play start (signs, zone, poof outline, timer HUD), after the coins (bridge appears,
// reward), and the F9 rule log. Run: node dev/qa/v1_rules_shots.mjs [--build]
import fs from 'fs';
import { execSync } from 'child_process';
import { openApp, sleep, flag, log, ROOT } from './lib.mjs';
const OUT = '/tmp/v106/shots'; fs.mkdirSync(OUT, { recursive: true });
const dist = '/tmp/v106/dist';
if (flag('build') || !fs.existsSync(dist + '/index.html')) execSync(`npx vite build --outDir ${dist} --emptyOutDir --logLevel error`, { cwd: ROOT, stdio: ['ignore', 'ignore', 'inherit'] });
const P = (id, type, pos, props = {}, o = {}) => ({ id, type, pos, rot: 0, yaw: o.yaw || 0, scale: o.scale || [1, 1, 1], props });
export const DEMO = {
  version: 1, name: 'Rules Demo', settings: { killY: -30, sky: 'day' },
  parts: [
    P('s', 'start', [0, 0.2, -6]),
    P('g1', 'ground_slab', [0, -1, 2], {}, { scale: [5, 1, 4] }),
    P('c1', 'coin', [-2, 0.8, 0], { $group: 'Bridge coins' }), P('c2', 'coin', [0, 0.8, 0], { $group: 'Bridge coins' }), P('c3', 'coin', [2, 0.8, 0], { $group: 'Bridge coins' }),
    P('sign', 'counter_display', [-4.5, 0, 2], { group: 'Bridge coins', label: 'Bridge coins' }, { yaw: 0 }),
    P('score', 'var_display', [4.5, 0, 2], { var: 'Score', label: 'Score', hud: true, max: 3 }),
    P('b1', 'block', [-1.5, 0, 8], { $group: 'Bridge', $hidden: true }), P('b2', 'block', [0, 0, 8], { $group: 'Bridge', $hidden: true }), P('b3', 'block', [1.5, 0, 8], { $group: 'Bridge', $hidden: true }),
    P('zone', 'trigger_zone', [0, 0, 4], { name: 'Gate zone', showInPlay: true }),
    P('poof', 'poof_block', [-4, 0, 6], { when: 'signal', channel: 'Lamp' }),
    P('rew', 'reward_spot', [4, 0, 6], { watch: 'Bridge coins', when: 'collectedAll', reward: 'heart', showIt: false }),
    P('clock', 'rule_timer', [0, 0, 11], { name: 'Dash', seconds: 30, startOn: 'levelStart', hud: true }),
  ],
  ext: { v: 3, vars: { Score: { value: 0, hud: true } }, rules: [
    { id: 'r1', name: 'Coins build the bridge', when: { on: 'collectedAll', group: 'Bridge coins' }, then: [{ do: 'appear', group: 'Bridge' }, { do: 'say', text: 'The bridge appears!' }] },
    { id: 'r2', name: 'Score a coin', when: { on: 'collectedAny', group: 'Bridge coins' }, then: [{ do: 'addVar', var: 'Score', value: 1 }], once: false },
    { id: 'r3', name: 'Zone lights the lamp', when: { on: 'enter', zone: 'Gate zone' }, then: [{ do: 'setChannel', channel: 'Lamp', value: true }] },
    { id: 'r4', name: 'Key check', when: { on: 'enter', zone: 'Gate zone' }, if: [{ item: 'key' }], then: [{ do: 'toast', text: 'Key!' }] },
  ] },
};
const app = await openApp(dist, { width: 1280, height: 720 });
const { pg, errors } = app;
let info = {};
try {
  await pg.evaluate((lvl) => { app.store.load(structuredClone(lvl)); }, DEMO);
  await sleep(1200); await pg.screenshot({ path: OUT + '/editor.png' });
  await pg.evaluate((lvl) => app.enterPlay({ level: structuredClone(lvl) }), DEMO);
  await sleep(1500);
  await pg.evaluate(() => { const p = app.world?.player; if (p) p.teleport(p.pos.clone().set(0, 0.2, -6)); app.world?.camera?.snapBehind?.(); });
  await sleep(1500); await pg.screenshot({ path: OUT + '/play_start.png' });
  await pg.evaluate(() => { const w = app.world; for (const e of w.ctx.rules.groups.get('Bridge coins')) e.collect?.(w.ctx); });
  await sleep(6000); await pg.screenshot({ path: OUT + '/play_coins.png' });
  await pg.evaluate(() => { const p = app.world?.player; p.teleport(p.pos.clone().set(0, 0.2, 4)); });
  await sleep(1200);
  await pg.keyboard.press('F9'); await sleep(600); await pg.screenshot({ path: OUT + '/play_log.png' });
  info = await pg.evaluate(() => { const R = app.world.ctx.rules; return { rules: R.rules.length, fired: R.stats.fired, score: R.vars.get('Score'), bridge: R.groups.get('Bridge').filter((e) => !e.inactive).length, lamp: app.world.ctx.signals.get('Lamp'), log: R.debugLog.map((r) => r.text).slice(-8) }; });
  log('rules', JSON.stringify(info));
} finally {
  log('errors', errors.length ? errors.slice(0, 8).join('\n') : 'none');
  await app.close();
}
log('shots in', OUT);
