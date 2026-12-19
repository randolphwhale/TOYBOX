// S3 sweep (parts, visuals, showcases). Every showcase (specials + all franchise showcases) in the REAL browser build at
// 1280x720: load it from the Showcases list, press Play, wait for its lazy franchise chunks, play ~4 s with both control
// modes (keyboard only: arrows + Space; keyboard + mouse: WASD + mouse look), screenshot, leave play. A showcase fails when:
//   - the page logs an error / pageerror while it loads or plays (lazy-chunk failures included)
//   - Play never starts (chunk never arrived) or the World is missing parts: level parts whose def is still a stub, unknown
//     types, or entities with no object3D
//   - the player is missing, falls out of the level (y below killY / NaN) or the frame renders (almost) nothing
//     (canvas sampled: one flat colour = blank)
// Screenshots: --out (default /tmp/s3/shots); look at them. Usage: node dev/qa/s3_showcases.browser.mjs [--dist /tmp/s3/dist]
//   [--out dir] [--secs 4] [filter] [--json]
import fs from 'fs';
import path from 'path';
import { openApp, sleep, opt, finish, log, flag, FILTER, PAGE_SHOWCASES, PAGE_LOAD_SHOWCASE, ensureDist } from './lib.mjs';

const dist = ensureDist({ rebuild: flag('build') }); const out = opt('out', '/tmp/s3/shots'); fs.mkdirSync(out, { recursive: true });
const secs = +opt('secs', 4);
const A = await openApp(dist, { width: 1280, height: 720 }); const { pg } = A;
const ev = (fn, ...a) => pg.evaluate(fn, ...a);
const keys = (await ev(PAGE_SHOWCASES)).filter((k) => !FILTER || k.toLowerCase().includes(FILTER.toLowerCase()));
log(`s3_showcases: ${keys.length} showcases`);
const rows = []; const offenders = [];
for (let i = 0; i < keys.length; i++) {
  const key = keys[i]; const e0 = A.errors.length; const t0 = Date.now(); const prob = [];
  try {
    const ok = await ev(PAGE_LOAD_SHOWCASE(key));
    if (!ok) { prob.push('not found'); throw new Error('skip'); }
    await sleep(150);
    await ev(() => app.editor.play());
    await pg.waitForFunction(() => app.mode === 'play' && !!app.world && !!app.world.ctx?.player, { timeout: 45000 }).catch(() => prob.push('play never started'));
    await sleep(700);
    const mouseMode = i % 2 === 1; // alternate the two control modes
    const hold = async (k, ms) => { await pg.keyboard.down(k); await sleep(ms); await pg.keyboard.up(k); };
    if (mouseMode) {
      await pg.mouse.move(640, 360); await pg.mouse.down({ button: 'right' }); await pg.mouse.move(760, 340, { steps: 8 }); await pg.mouse.up({ button: 'right' });
      await hold('w', secs * 300); await pg.keyboard.press('Space'); await hold('a', secs * 150); await pg.mouse.click(640, 360);
    } else {
      await hold('ArrowUp', secs * 300); await pg.keyboard.press('Space'); await hold('ArrowRight', secs * 150);
    }
    await sleep(secs * 150);
    const st = await ev(() => {
      const w = app.world; const reg = app.editor.registry || window.__tbRegistry; const lvl = w.level;
      const getDef = (t) => (w.deps.registry.getDef(t));
      const stubs = [...new Set(lvl.parts.filter((p) => getDef(p.type)?.stub).map((p) => p.type))];
      const unknown = [...new Set(lvl.parts.filter((p) => !getDef(p.type)).map((p) => p.type))];
      const noObj = w.entities.filter((e) => !e.object3D).map((e) => e.part?.type).slice(0, 5);
      const p = w.ctx.player; const pos = p ? [p.pos.x, p.pos.y, p.pos.z] : null;
      // blank-frame check: sample the WebGL canvas
      const c = app.renderer.domElement; let flat = 1;
      try { const o = document.createElement('canvas'); o.width = 64; o.height = 36; const x = o.getContext('2d'); app.renderer.render(app.scene, app.camera); x.drawImage(c, 0, 0, 64, 36); const d = x.getImageData(0, 0, 64, 36).data; const seen = new Set(); for (let i = 0; i < d.length; i += 16) seen.add((d[i] >> 4) + ',' + (d[i + 1] >> 4) + ',' + (d[i + 2] >> 4)); flat = seen.size; } catch (e) { flat = -1; }
      return { parts: lvl.parts.length, ents: w.entities.length, stubs, unknown, noObj, pos, killY: lvl.settings?.killY ?? -30, colours: flat, mode: app.mode, name: lvl.name };
    });
    if (st.stubs.length) prob.push('stub defs in play: ' + st.stubs.slice(0, 4).join(','));
    if (st.unknown.length) prob.push('unknown types: ' + st.unknown.slice(0, 4).join(','));
    if (st.noObj.length) prob.push('entities without object3D: ' + st.noObj.join(','));
    if (!st.pos || !st.pos.every(Number.isFinite)) prob.push('no player / NaN position');
    else if (st.pos[1] < st.killY) prob.push('player below killY');
    if (st.colours >= 0 && st.colours < 6) prob.push(`blank frame (${st.colours} colours)`);
    await pg.screenshot({ path: path.join(out, String(i).padStart(2, '0') + '_' + key.replace(/[^\w.-]+/g, '_').slice(0, 60) + '.png') });
    const errs = A.errors.slice(e0);
    if (errs.length) prob.push(errs.length + ' console errors: ' + errs[0]);
    rows.push({ key, ms: Date.now() - t0, ...st, mouseMode, prob });
  } catch (err) { if (String(err.message) !== 'skip') prob.push('harness: ' + String(err.message).slice(0, 160)); rows.push({ key, prob }); }
  try { await ev(() => { try { app.exitPlay(); } catch (e) {} }); await sleep(250); } catch (e) {}
  const r = rows[rows.length - 1];
  log(`${r.prob.length ? 'FAIL' : 'ok  '} ${key.padEnd(48)} ents ${String(r.ents ?? '-').padStart(4)} ${r.prob.join(' | ')}`);
  if (r.prob.length) offenders.push(`${key}: ${r.prob.join(' | ')}`);
}
await A.close();
fs.writeFileSync(path.join(out, 's3_showcases.json'), JSON.stringify(rows, null, 1));
finish({ name: 's3_showcases', status: offenders.length ? 'FAIL' : 'PASS', summary: `${keys.length - offenders.length}/${keys.length} showcases load and play cleanly in the build (screens in ${out})`, metrics: { showcases: keys.length, failed: offenders.length }, offenders });
