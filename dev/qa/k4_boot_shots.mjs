// INT-4K: boot the build at 1280x720 (page errors counted from load), open the Wave 4K / 4B showcases, play each a few seconds and
// screenshot. node dev/qa/k4_boot_shots.mjs --dist /tmp/int4k/dist [--out /tmp/int4k/shots]
import fs from 'fs';
import path from 'path';
import { openApp, sleep, opt, log, finish, PAGE_SHOWCASES, PAGE_LOAD_SHOWCASE } from './lib.mjs';
const dist = opt('dist', '/tmp/int4k/dist'); const out = opt('out', '/tmp/int4k/shots'); fs.mkdirSync(out, { recursive: true });
const A = await openApp(dist, { width: 1280, height: 720 }); const { pg } = A; pg.setDefaultTimeout(180000);
const pageErrs = []; pg.on('pageerror', (e) => pageErrs.push(e.message.slice(0, 300)));
log('boot ' + A.bootMs + ' ms, errors at boot: ' + A.errors.length + (A.errors.length ? ' ' + A.errors.slice(0, 3).join(' | ') : ''));
await pg.screenshot({ path: path.join(out, '00_boot.png') });
const keys = await pg.evaluate(PAGE_SHOWCASES);
const WANT = [['side', 'Lanterntail_Run'], ['keep', 'Hollowbell_Keep'], ['puzzle', 'The_Twelve_Doors'], ['arena', 'Pebble_Ring_Siege'], ['tide', 'Brinebeard_Lagoon'], ['stomp', 'Rampage_Arena'], ['gulch', 'Strongbox_Run'], ['meadow', 'Clockwork_Clover']];
const fails = []; let i = 0;
for (const [tag, nm] of WANT) {
  i++; const key = keys.find((k) => k.endsWith(nm) || k.includes(':' + nm) || k.includes(nm)); if (!key) { fails.push(tag + ': showcase not found'); continue; }
  try {
    await pg.evaluate(() => { if (app.mode === 'play') app.exitPlay?.(); }); await sleep(400);
    const okL = await pg.evaluate(PAGE_LOAD_SHOWCASE(key)); if (!okL) { fails.push(tag + ': load failed'); continue; }
    await sleep(800);
    await pg.waitForFunction(() => { const ed = app.editor; const lvl = ed?.store?.getLevel?.(); return !lvl || !ed.registry?.isReady || ed.registry.isReady(lvl); }, { timeout: 60000 }).catch(() => {});
    await pg.evaluate(() => app.editor.play());
    await pg.waitForFunction(() => app.mode === 'play' && !!app.world?.player, { timeout: 60000 });
    await sleep(3500);
    await pg.screenshot({ path: path.join(out, `${String(i).padStart(2, '0')}_${tag}_a.png`) });
    await pg.keyboard.down('KeyW'); await sleep(1500); await pg.keyboard.up('KeyW'); await sleep(700);
    await pg.screenshot({ path: path.join(out, `${String(i).padStart(2, '0')}_${tag}_b.png`) });
    const st = await pg.evaluate(() => { const w = app.world, p = w.player; return { kits: Object.keys(w.ctx.kits || {}).join(','), pos: [p.pos.x, p.pos.y, p.pos.z].map((v) => +v.toFixed(1)), ents: w.entities.length, fov: +w.camera.camera.fov.toFixed(1) }; });
    log(`  ${tag} ${key} ${JSON.stringify(st)}`);
  } catch (e) { fails.push(tag + ': ' + e.message.slice(0, 160)); }
}
await A.close();
const errs = [...A.errors.filter((e) => e.startsWith('[pageerror]')), ...pageErrs.map((e) => '[pageerror] ' + e)];
const uniq = [...new Set(errs)];
log('console errors (all): ' + A.errors.length + (A.errors.length ? '\n  ' + [...new Set(A.errors)].slice(0, 8).join('\n  ') : ''));
finish({ name: 'k4_boot_shots', status: uniq.length || fails.length ? 'FAIL' : 'PASS', summary: `${WANT.length - fails.length}/${WANT.length} showcases played, ${uniq.length} page errors`, offenders: [...fails, ...uniq] });
process.exit(process.exitCode || 0);
