// Publishing (dev/build/publish.mjs): returning visitors never mix files of two builds, and a build that cannot start is refused.
//   npx vite build --outDir /tmp/qa/dist && QA_DIST=/tmp/qa/dist node dev/qa/successor/publish.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { publish, HEAL } from '../../build/publish.mjs';
import { startCheck } from '../../build/startCheck.mjs';
import { DIST } from '../lib.mjs';
let pw; try { pw = createRequire(import.meta.url)('playwright'); } catch { pw = createRequire(path.join(execSync('npm root -g').toString().trim(), 'x.js'))('playwright'); }

const T = fs.mkdtempSync(path.join(os.tmpdir(), 'publish-')), at = (n) => path.join(T, n), copy = (n) => { fs.cpSync(DIST, at(n), { recursive: true }); return at(n); };
let n = 0, first = null; const ok = (what) => { n++; console.log('  ok   ' + what); };
let root = copy('old'); // what the site serves now; `first` is an index.html the browser had saved, given out once
const srv = http.createServer((q, r) => {
  const p = q.url.split('?')[0]; r.setHeader('content-type', p.endsWith('.js') ? 'text/javascript' : p.endsWith('.css') ? 'text/css' : 'text/html');
  if (p === '/' && first) { r.end(first); first = null; return; }
  const f = path.join(root, p === '/' ? 'index.html' : p); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } fs.createReadStream(f).pipe(r);
}); await new Promise((d) => srv.listen(0, d)); const live = `http://localhost:${srv.address().port}/`;
const page = (d) => fs.readFileSync(path.join(d, 'index.html'), 'utf8'), none = async () => {};
const b = await pw.chromium.launch({ args: ['--webgl-antialiasing-mode=none', '--enable-unsafe-swiftshader'] });
const visit = async (saved) => { // opens the site with that saved page; returns the folder the game ended up running from
  const x = await b.newContext({ viewport: { width: 320, height: 200 } }), pg = await x.newPage(); first = saved;
  await pg.goto(live); await pg.waitForFunction(() => window.app?.editor, null, { timeout: 60000 });
  const src = await pg.evaluate(() => document.querySelector('script[type=module]').getAttribute('src')); await x.close(); return src;
};
try {
  const oldPage = page(root), A = copy('a'); await publish({ dir: A, id: 'aaa', live, check: none });
  assert.equal(fs.readFileSync(path.join(A, 'assets/app.js'), 'utf8'), HEAL); assert.ok(fs.existsSync(path.join(A, 'assets/meadow.js'))); assert.ok(!page(A).includes('./assets/')); root = A; ok('the first publish keeps the old addresses');
  const B = copy('b'); await publish({ dir: B, id: 'bbb', live, check: none }); const list = JSON.parse(fs.readFileSync(path.join(B, 'builds.json'), 'utf8'));
  assert.deepEqual(list.map((x) => x.id), ['bbb', 'aaa', 'fixed-names']); assert.equal(fs.readdirSync(path.join(B, 'assets-aaa')).length, fs.readdirSync(path.join(B, 'assets-bbb')).length); ok('the next one keeps the build before it');
  let again = B; for (const id of ['c', 'd', 'e', 'f', 'g']) { root = again; again = copy(id); await publish({ dir: again, id, live, check: none }); } assert.equal(JSON.parse(fs.readFileSync(path.join(again, 'builds.json'), 'utf8')).length, 6); assert.ok(!fs.existsSync(path.join(again, 'assets-aaa'))); ok('and only the last six');
  root = B;
  assert.equal(await visit(null), './assets-bbb/app.js'); ok('a new visitor');
  assert.equal(await visit(page(A)), './assets-aaa/app.js'); ok('a saved page of the build before still runs, whole');
  assert.equal(await visit(oldPage), './assets-bbb/app.js'); ok('a saved page from before 2026-12-23 moves on to the new build');
  assert.equal(await visit(page(A).replaceAll('assets-aaa', 'assets-gone')), './assets-bbb/app.js'); ok('so does a saved page whose build is gone');
  { // a tab left open: its own files still load while its build is on the site; once it is gone he is told, and his level survives the reload
    root = A; const x = await b.newContext({ viewport: { width: 900, height: 600 } }), pg = await x.newPage(), late = () => pg.evaluate(() => { /* a toy set: nothing fetches it beforehand */ const r = app.editor.registry; return r.ensure(['volt']).catch(() => {}).then(() => r.loadedFranchises().includes('volt') ? 'loaded' : 'gone'); });
    const open = async () => { await pg.goto(live + '?notitle'); await pg.waitForFunction(() => window.app?.editor, null, { timeout: 60000 }); };
    await open(); root = B; assert.equal(await late(), 'loaded'); assert.equal(await pg.locator('.tb-stale').count(), 0); ok('a tab left open over an update still loads the rest of its own build');
    root = A; await open(); root = at('later'); fs.cpSync(B, root, { recursive: true }); fs.rmSync(path.join(root, 'assets-aaa'), { recursive: true });
    await pg.evaluate(() => app.editor.liveEdit && app.store.getLevel() && app.editor.replaceLevel({ version: 1, name: 'Mine', settings: {}, parts: [{ id: 's', type: 'start', pos: [0, 0, 0], rot: 0, yaw: 0, scale: [1, 1, 1], props: {} }] }, 'test'));
    assert.equal(await late(), 'gone'); await pg.getByText('newer version of Toybox').waitFor({ timeout: 30000 }); await pg.screenshot({ path: path.join(os.tmpdir(), 'toybox-stale.jpg'), type: 'jpeg', quality: 85 });
    await pg.locator('.tb-stale button', { hasText: 'Reload' }).click(); await pg.waitForFunction(() => window.app?.editor && document.querySelector('script[type=module]').getAttribute('src').includes('bbb'), null, { timeout: 60000 });
    assert.equal(await pg.evaluate(() => app.store.getLevel().name), 'Mine'); await x.close(); root = B; ok('when its build is gone he is told, and reloading keeps his level');
  }
  const bad = copy('bad'); fs.appendFileSync(path.join(bad, 'assets/meadow.js'), '\nclass Broken extends 7 {}\n'); await assert.rejects(startCheck(bad, 20000), /7/); ok('a build that cannot start is refused');
  await startCheck(B); ok('a good one passes');
  console.log(`\n${n} of 11 checks passed`);
} finally { await b.close(); srv.close(); fs.rmSync(T, { recursive: true, force: true }); }
process.exit(0);
