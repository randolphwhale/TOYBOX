// Stream 0D (QA skeleton). Shared helpers for the dev/qa harnesses (PLAN3 section 6).
// Every harness:  node dev/qa/<name>.mjs [--json] [filter] [...own flags]
//   - prints a human readable report; with --json also prints ONE line `QA_RESULT {json}` (parsed by run-all.mjs)
//   - result shape: { name, status: 'PASS'|'FAIL'|'WARN'|'INFO'|'SKIP', summary, metrics:{}, offenders:[string], notes:[string] }
// Headless (node) harnesses build the real World with the real registry (like dev/A/*.mjs); browser harnesses build the app
// to /tmp/qa/dist (never dist/) and drive it with puppeteer from /home/user/tools/node_modules (pattern of tools/shot.mjs).
import fs from 'fs';
import path from 'path';
import http from 'http';
import { createRequire } from 'module';
import { execSync } from 'child_process';
import { fileURLToPath } from 'url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const QA_DIR = path.join(ROOT, 'dev/qa');
export const DIST = process.env.QA_DIST || '/tmp/qa/dist';
export const ARGS = process.argv.slice(2);
export const flag = (n) => ARGS.includes('--' + n);
export const opt = (n, d) => { const i = ARGS.findIndex((a) => a === '--' + n || a.startsWith('--' + n + '=')); if (i < 0) return d; const a = ARGS[i]; return a.includes('=') ? a.split('=').slice(1).join('=') : ARGS[i + 1] ?? d; };
const VALUE_FLAGS = new Set(['frames', 'out', 'dist', 'seed', 'heap', 'fps', 'mode', 'file', 'secs', 'only', 'sample', 'report', 'ids']);
export const FILTER = (() => { const skip = new Set(); ARGS.forEach((a, i) => { if (a.startsWith('--') && !a.includes('=') && ARGS[i + 1] && !ARGS[i + 1].startsWith('--') && VALUE_FLAGS.has(a.slice(2))) skip.add(i + 1); }); return ARGS.find((a, i) => !a.startsWith('--') && !skip.has(i)) || ''; })();

// ------------------------------------------------------------------ heavy-test semaphore (PLAN4 G0, CONTRACTS3 21)
// At most QA_SLOTS (default 2) heavy harnesses run at once on this machine, whichever stream starts them: s2_play, s3_parts,
// scale.sweep, f4_walls, camera.metrics and every browser harness (openApp() takes a slot). Slots are files
// /tmp/toybox-qa-lock/slot<i> created with O_EXCL and holding "pid name time"; a slot whose pid is gone is stale and taken over.
// heavySlot(name) blocks (synchronously, polling a FIFO queue; a line on stderr says it is waiting) until a slot is free and frees it
// when the process exits. Child processes inherit the slot (env TOYBOX_QA_SLOT), so a harness that spawns itself does not deadlock.
// QA_NO_LOCK=1 skips the lock; QA_LOCK_WAIT=<s> gives up after that many seconds (exit code 3; default: wait forever).
export const LOCK_DIR = process.env.QA_LOCK_DIR || (fs.existsSync('/tmp') ? '/tmp/toybox-qa-lock' : path.join(ROOT, 'node_modules/.qa-lock'));
let _slot = null;
const _alive = (pid) => { if (!(pid > 0)) return false; try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
const _nap = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
// Only the oldest live ticket can claim a free slot. Keep the slot files
// (including their contents) identical to the earlier semaphore so older
// checkouts, inherited child jobs and diagnostics share the same limit.
function waiting() {
  const tickets = [];
  for (const file of fs.readdirSync(LOCK_DIR)) {
    const match = /^wait-\d+-(\d+)$/.exec(file);
    if (!match) continue;
    if (_alive(Number(match[1]))) tickets.push(file);
    else try { fs.unlinkSync(path.join(LOCK_DIR, file)); } catch { /* another waiter pruned it */ }
  }
  return tickets.sort();
}

function claim(file, ticket) {
  try {
    // An atomic hard link avoids a momentarily empty slot, which a legacy
    // waiter could mistake for a dead process between open() and write().
    fs.linkSync(ticket, file);
    return true;
  } catch (err) {
    if (['ENOSYS', 'ENOTSUP', 'EPERM', 'EOPNOTSUPP'].includes(err.code)) {
      try { fs.copyFileSync(ticket, file, fs.constants.COPYFILE_EXCL); return true; }
      catch (copyErr) { if (copyErr.code !== 'EEXIST') throw copyErr; }
    } else if (err.code !== 'EEXIST') throw err;
  }
  try {
    const text = fs.readFileSync(file, 'utf8'), pid = parseInt(text, 10);
    // A legacy process may have just opened its file and not yet written.
    if (_alive(pid) || (!pid && Date.now() - fs.statSync(file).mtimeMs < 10000)) return false;
    if (fs.readFileSync(file, 'utf8') === text) fs.unlinkSync(file);
  } catch (err) { if (err.code !== 'ENOENT') throw err; }
  return false;
}

export function heavySlot(name = path.basename(process.argv[1] || 'qa')) {
  if (_slot || process.env.QA_NO_LOCK === '1' || process.env.TOYBOX_QA_SLOT) return _slot || process.env.TOYBOX_QA_SLOT || null;
  const n = Math.max(1, Math.floor(+process.env.QA_SLOTS || 2));
  const maxWait = +process.env.QA_LOCK_WAIT || 0, t0 = Date.now();
  fs.mkdirSync(LOCK_DIR, { recursive: true });
  // hrtime is monotonic across processes on the same machine.
  const key = 'wait-' + String(process.hrtime.bigint()).padStart(24, '0') + '-' + process.pid;
  const ticket = path.join(LOCK_DIR, key);
  fs.writeFileSync(ticket, `${process.pid} ${name} ${new Date().toISOString()}\n`, { flag: 'wx' });
  const dequeue = () => { try { fs.unlinkSync(ticket); } catch { /* already gone */ } };
  process.once('exit', dequeue);
  let said = false;
  try {
    for (;;) {
      const queue = waiting();
      if (!queue.includes(key)) throw Error('QA wait ticket disappeared: ' + key);
      if (queue[0] === key) for (let i = 0; i < n; i++) {
        const f = path.join(LOCK_DIR, 'slot' + i);
        if (!claim(f, ticket)) continue;
        process.env.TOYBOX_QA_SLOT = _slot = f;
        const free = () => {
          try { if (_slot && parseInt(fs.readFileSync(_slot, 'utf8'), 10) === process.pid) fs.unlinkSync(_slot); } catch { /* already gone */ }
          _slot = null;
        };
        process.once('exit', free);
        for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.once(sig, () => { free(); process.exit(130); });
        if (said) process.stderr.write(`[qa-lock] ${name}: got ${path.basename(_slot)} after ${((Date.now() - t0) / 1000).toFixed(0)} s\n`);
        return _slot;
      }
      if (!said) {
        said = true;
        const who = [];
        for (const file of fs.readdirSync(LOCK_DIR).filter(f => /^slot\d+$/.test(f))) {
          try { who.push(fs.readFileSync(path.join(LOCK_DIR, file), 'utf8').trim()); } catch { /* just finished */ }
        }
        process.stderr.write(`[qa-lock] ${name}: waiting for a heavy-test slot, queue position ${queue.indexOf(key) + 1} (${who.length} busy: ${who.join(' | ')})\n`);
      }
      const remaining = maxWait ? maxWait * 1000 - (Date.now() - t0) : Infinity;
      if (remaining <= 0) { process.stderr.write(`[qa-lock] ${name}: gave up after ${maxWait} s\n`); process.exit(3); }
      _nap(Math.min(remaining, queue[0] === key ? 180 : 320));
    }
  } finally {
    dequeue();
    process.removeListener('exit', dequeue);
  }
}
// --only <a,b,...> def sharding shared by s2_play / s3_parts: a token matches a def when it is its franchise id, or a prefix of its
// id (e.g. 'kart_', 'pz_'), or (for tokens ending in '_') its pack kit prefix. onlyTokens(skip) drops tokens that are section names.
export const onlyTokens = (skip = []) => (opt('only', '') || '').split(',').map((x) => x.trim()).filter((x) => x && !skip.includes(x));
export const defMatches = (d, tokens) => !tokens.length || tokens.some((t) => d?.franchise === t || String(d?.id || '').startsWith(t));

export function silence() {
  const o = { e: console.error, w: console.warn, l: console.log, i: console.info }; const errs = [];
  console.error = (...a) => { errs.push(a.map(String).join(' ')); }; console.warn = () => {}; console.log = () => {}; console.info = () => {};
  return { errs, restore() { console.error = o.e; console.warn = o.w; console.log = o.l; console.info = o.i; } };
}
export const log = (...a) => process.stdout.write(a.join(' ') + '\n'); // survives silence()

// ------------------------------------------------------------------ deterministic Math.random (until ctx.rng lands)
// Mulberry32. seedRandom(seed) swaps Math.random for a seeded stream; returns restore(). Code that reads performance.now()
// or Date.now() for gameplay is still non-deterministic (replay.mjs reports the divergence frame).
export function seedRandom(seed = 1) {
  const orig = Math.random; let a = seed >>> 0;
  Math.random = () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return () => { Math.random = orig; };
}

// ------------------------------------------------------------------ minimal DOM stub (canvas textures in node)
// materials.tex() paints CanvasTextures; in node it returns null (untextured). gallery.scale.mjs needs to know WHICH meshes
// carry a texture, so it installs this stub: document.createElement('canvas') returns a fake canvas with a no-op 2D context.
export function installDomStub() {
  if (globalThis.document) return false;
  const noop = () => {};
  const ctx2d = new Proxy({}, { get: (t, k) => (k in t ? t[k] : k === 'measureText' ? () => ({ width: 10 }) : /^create(Linear|Radial|Conic)Gradient$|^createPattern$/.test(k) ? () => ({ addColorStop: noop }) : k === 'getImageData' || k === 'createImageData' ? (x, y, w = 1, h = 1) => ({ data: new Uint8ClampedArray(4 * Math.max(1, w | 0) * Math.max(1, h | 0)), width: w, height: h }) : noop), set: (t, k, v) => ((t[k] = v), true) });
  const el = (tag) => ({ tagName: String(tag).toUpperCase(), width: 64, height: 64, style: { setProperty: noop, removeProperty: noop }, dataset: {}, children: [], getContext: () => ctx2d, addEventListener: noop, removeEventListener: noop, appendChild: noop, removeChild: noop, remove: noop, setAttribute: noop, append: noop, prepend: noop, before: noop, after: noop, insertBefore: noop, replaceChildren: noop, getBoundingClientRect: () => ({ x: 0, y: 0, width: 0, height: 0, left: 0, top: 0, right: 0, bottom: 0 }), contains: () => false, closest: () => null, querySelector: () => null, querySelectorAll: () => [], classList: { add: noop, remove: noop, toggle: noop, contains: () => false }, toDataURL: () => '' });
  globalThis.document = { createElement: el, createElementNS: (ns, t) => el(t), getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener: noop, removeEventListener: noop, body: null, __qaStub: true };
  return true;
}

// ------------------------------------------------------------------ engine (node)
let _eng = null;
export async function engine() {
  if (_eng) return _eng;
  const s = silence();
  try {
    const THREE = await import('three');
    const { registry } = await import(path.join(ROOT, 'src/registry.js'));
    const { kit } = await import(path.join(ROOT, 'src/gfx/meshkit.js'));
    const { World } = await import(path.join(ROOT, 'src/play/World.js'));
    const fr = await import(path.join(ROOT, 'src/franchises/index.js'));
    _eng = { THREE, registry, kit, World, getShowcases: fr.getShowcases, getSpecialShowcases: fr.getSpecialShowcases };
  } finally { s.restore(); }
  return _eng;
}
// Every showcase level: specials (w6/w7 systems) then the 16+ franchise showcases. key = stable id used in reports / snapshots.
export async function showcases(filter = FILTER) {
  const E = await engine();
  const list = [...E.getSpecialShowcases().map((s) => ({ ...s, special: true })), ...E.getShowcases()];
  const out = []; const seen = new Map();
  for (const s of list) {
    const lvl = typeof s.level === 'function' ? s.level() : s.level;
    let key = ((s.special ? (s.mode || s.modeLabel || s.key || 'special') : s.franchise) + ':' + (lvl?.name || s.key || '')).replace(/\s+/g, '_');
    const n = (seen.get(key) || 0) + 1; seen.set(key, n); if (n > 1) key += '#' + n;
    if (filter && !key.toLowerCase().includes(filter.toLowerCase())) continue;
    out.push({ key, level: lvl, raw: s });
  }
  return out;
}
const NOOP_SFX = { play() {}, setListener() {} }, NOOP_PARTICLES = { burst() {}, clear() {} };
// makeWorld(level, {scene, camera, aspect, noBatch}) -> World with the real Input (node: no listeners; simulateKey works).
export async function makeWorld(level, o = {}) {
  const E = await engine();
  const lvl = structuredClone(level);
  if (o.noBatch) lvl.settings = { ...(lvl.settings || {}), noBatch: true };
  if (process.env.KART) lvl.settings = { ...(lvl.settings || {}), kartDrive: process.env.KART }; // KART=new node some.test.mjs: any kart test, with the new driving
  const cam = new E.THREE.PerspectiveCamera(60, o.aspect || 16 / 9, 0.1, 600);
  return new E.World(lvl, { scene: o.scene === false ? null : o.scene || new E.THREE.Scene(), camera: cam, dom: null, registry: E.registry, kit: E.kit, sfx: NOOP_SFX, particles: NOOP_PARTICLES, hud: null, env: null, onExit() {}, save: o.save, ...o.deps });
}
// Scripted-input stub (same fields as play/Input.js). Harnesses that replay recorded input swap it in: w.input = w.ctx.input = stubInput().
export function stubInput() {
  const btn = () => ({ pressed: false, held: false, released: false });
  return { move: { x: 0, z: 0 }, moveTap: { x: 0, z: 0 }, jump: btn(), crouch: btn(), action: btn(), respawn: btn(), attack: btn(), aim: btn(), cast: btn(), swap: btn(), drop: btn(), whistle: btn(), spellSel: -1, spellCycle: 0, look: { dx: 0, dy: 0 }, zoom: 0, lookActive: false, usingGamepad: false, enabled: true,
    poll() {}, dispose() {}, consume(n = 'action') { const b = this[n]; if (!b?.pressed) return false; b.pressed = false; return true; },
    clearEdges() { for (const k of ['jump', 'crouch', 'action', 'respawn', 'attack', 'aim', 'cast', 'swap', 'drop', 'whistle']) { this[k].pressed = false; this[k].released = false; } this.spellSel = -1; this.spellCycle = 0; this.moveTap.x = 0; this.moveTap.z = 0; } };
}
export function setInput(w, inp) { w.input = inp; w.ctx.input = inp; }

// ------------------------------------------------------------------ stats / formatting
export const pct = (arr, p) => { if (!arr.length) return 0; const a = [...arr].sort((x, y) => x - y); return a[Math.min(a.length - 1, Math.floor((p / 100) * a.length))]; };
export const r2 = (v, d = 2) => (Number.isFinite(v) ? +v.toFixed(d) : v);
export function table(rows, cols) {
  cols = cols || Object.keys(rows[0] || {});
  const w = cols.map((c) => Math.max(c.length, ...rows.map((r) => String(r[c] ?? '').length)));
  const line = (r) => cols.map((c, i) => String(r[c] ?? '').padEnd(w[i])).join('  ');
  return [line(Object.fromEntries(cols.map((c) => [c, c]))), cols.map((c, i) => '-'.repeat(w[i])).join('  '), ...rows.map(line)].join('\n');
}
export function mdTable(rows, cols) {
  cols = cols || Object.keys(rows[0] || {});
  const esc = (v) => String(v ?? '').replace(/\|/g, '\\|');
  return ['| ' + cols.join(' | ') + ' |', '|' + cols.map(() => '---').join('|') + '|', ...rows.map((r) => '| ' + cols.map((c) => esc(r[c])).join(' | ') + ' |')].join('\n');
}
// finish(result): print summary (+ QA_RESULT line with --json), set exit code 1 on FAIL unless --soft
export function finish(res) {
  res.metrics = res.metrics || {}; res.offenders = res.offenders || []; res.notes = res.notes || [];
  log(`\n[${res.name}] ${res.status}: ${res.summary}`);
  if (res.offenders.length && !flag('json')) { log('top offenders:'); res.offenders.slice(0, 15).forEach((o) => log('  - ' + o)); }
  if (flag('json')) log('QA_RESULT ' + JSON.stringify(res));
  process.exitCode = res.status === 'FAIL' && !flag('soft') && !flag('json') ? 1 : 0;
}

// ------------------------------------------------------------------ browser (puppeteer + static server)
export function ensureDist({ rebuild = flag('build') } = {}) {
  const dist = opt('dist', DIST);
  if (rebuild || !fs.existsSync(path.join(dist, 'index.html'))) {
    execSync(`npx vite build --outDir ${dist} --emptyOutDir --logLevel error`, { cwd: ROOT, stdio: ['ignore', 'ignore', 'inherit'] });
  }
  return dist;
}
// Browser flags without a graphics card: never --use-angle=swiftshader. It draws the whole page in software through SwiftShader, not only the 3D view, which is
// several times the work: frames come so late that checks fail, and it brought w's computer to a standstill. --enable-unsafe-swiftshader is enough for WebGL.
export async function puppeteer() {
  heavySlot(); // a browser harness: take a heavy-test slot before launching chromium
  const req = createRequire('/home/user/tools/package.json');
  let entry;
  try { entry = createRequire(import.meta.url).resolve('puppeteer'); } catch { entry = req.resolve('puppeteer'); }
  const m = await import(entry);
  return m.default || m;
}
export function serve(dist) {
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.json': 'application/json', '.wasm': 'application/wasm' };
  const srv = http.createServer((q, r) => { let p = path.join(dist, decodeURIComponent(q.url.split('?')[0])); if (p.endsWith('/')) p += 'index.html'; fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' }); r.end(d); } }); }).listen(0);
  return { srv, url: `http://localhost:${srv.address().port}/` };
}
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// QA_DPR=0.5 draws the 3D view with a quarter of the pixels, for checks of play and panels on a machine without a graphics card. Layout and rules stay the same.
export const FEWER_PIXELS = (k) => Object.defineProperty(window, 'devicePixelRatio', { get: () => k, configurable: true });
// the sections of the level settings, and what the level gives Lad on his piece, are open, so that a check can reach every control
export const OPEN_SECTIONS = (key) => { try { const o = JSON.parse(localStorage.getItem(key) || '{}'); if (!o.propSecs) localStorage.setItem(key, JSON.stringify({ ...o, propSecs: Object.fromEntries(['area', 'level', 'goals', 'death', 'dying', 'foes', 'coins', 'map', 'achievements', 'water', 'music', 'systems', 'mutators', 'match', 'mode', 'view', 'game', 'areas', 'streaming', 'count'].map((k) => ['level:' + k, true]).concat(['heroHealth', 'heroGrow', 'heroStart', 'heroMoves'].map((k) => [k, true]))) })); } catch (e) { /* a page without storage */ } };
// openApp(dist) -> { b, pg, url, errors, close() }; page loaded, onboarding dismissed, window.app ready.
export async function openApp(dist, { width = 960, height = 560, gc = true } = {}) {
  heavySlot(); // every browser harness: at most QA_SLOTS heavy tests at once (see heavySlot)
  const pp = await puppeteer();
  const { srv, url } = serve(dist);
  // FIREFOX=/path/to/firefox runs a check there instead: some faults show in one browser only. On a machine without a graphics card it
  // needs a screen for WebGL: Xvfb :77 &  and then DISPLAY=:77 MOZ_X11_EGL=1 LIBGL_ALWAYS_SOFTWARE=1
  const b = process.env.FIREFOX ? await pp.launch({ browser: 'firefox', executablePath: process.env.FIREFOX, headless: !process.env.DISPLAY, extraPrefsFirefox: { 'media.autoplay.default': 0, 'media.autoplay.blocking_policy': 0, 'webgl.force-enabled': true } }) : await pp.launch({ headless: 'shell', args: ['--webgl-antialiasing-mode=none', '--enable-unsafe-swiftshader', '--no-sandbox', ...(gc ? ['--js-flags=--expose-gc'] : [])] });
  const pg = await b.newPage(); await pg.setViewport({ width, height });
  if (process.env.QA_DPR) await pg.evaluateOnNewDocument(FEWER_PIXELS, +process.env.QA_DPR);
  await pg.evaluateOnNewDocument(OPEN_SECTIONS, 'toybox.ui.v1');
  const errors = [];
  pg.on('pageerror', (e) => errors.push('[pageerror] ' + e.message.slice(0, 200)));
  pg.on('console', (m) => { if (m.type() === 'error') errors.push('[error] ' + m.text().slice(0, 200)); });
  const t0 = Date.now();
  await pg.goto(url, { waitUntil: 'load' });
  await pg.waitForFunction(() => !!window.app, { timeout: 60000 });
  const bootMs = Date.now() - t0;
  await sleep(600);
  await pg.keyboard.press('Escape'); await pg.evaluate(() => document.querySelectorAll('button').forEach((x) => { if (/Got it/.test(x.textContent)) x.click(); }));
  if (process.env.QA_SLOW && !process.env.FIREFOX) await pg.emulateCPUThrottling(+process.env.QA_SLOW); // a machine that many times slower
  return { b, pg, url, errors, bootMs, async close() { try { await b.close(); } catch (e) {} srv.close(); } };
}
// in-page: list showcases with the same keys as showcases() (node)
export const PAGE_SHOWCASES = `(() => { const ui = app.editor.ui; const seen = new Map(); const out = [];
  for (const [s, sp] of [...ui.specialShowcases().map((s) => [s, true]), ...ui.showcases().map((s) => [s, false])]) {
    const lvl = typeof s.level === 'function' ? s.level() : s.level;
    let key = ((sp ? (s.mode || s.modeLabel || s.key || 'special') : s.franchise) + ':' + (lvl?.name || s.key || '')).replace(/\\s+/g, '_');
    const n = (seen.get(key) || 0) + 1; seen.set(key, n); if (n > 1) key += '#' + n; out.push(key); }
  return out; })()`;
export const PAGE_LOAD_SHOWCASE = (key) => `(() => { const ui = app.editor.ui; const seen = new Map();
  for (const [s, sp] of [...ui.specialShowcases().map((s) => [s, true]), ...ui.showcases().map((s) => [s, false])]) {
    const lvl = typeof s.level === 'function' ? s.level() : s.level;
    let key = ((sp ? (s.mode || s.modeLabel || s.key || 'special') : s.franchise) + ':' + (lvl?.name || s.key || '')).replace(/\\s+/g, '_');
    const n = (seen.get(key) || 0) + 1; seen.set(key, n); if (n > 1) key += '#' + n;
    if (key === ${JSON.stringify(key)}) { ui.loadShowcase(s); return true; } }
  return false; })()`;

export function writeJSON(file, obj) { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify(obj, null, 1)); }
export function readJSON(file) { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { return null; } }
// Move the mouse to a point of the page, whether the browser's own cursor or the one the game draws (src/input/cursor.js) is showing. The
// drawn one only knows how far the mouse went, so the first time both are brought into the same corner.
export async function aim(pg, x, y) {
  const at = () => pg.evaluate(() => { const c = globalThis.__tbUi?.uiState?.().cursor; return c?.on ? [c.x, c.y, innerWidth, innerHeight] : null; });
  const near = (c) => Math.abs(c[0] - x) < 1.5 && Math.abs(c[1] - y) < 1.5;
  // the drawn cursor adds up how far the mouse went once a frame, so each leg has to be over before the next one starts
  const seen = () => pg.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
  await pg.mouse.move(x, y, { steps: 3 }); await seen(); let c = await at(); if (!c || near(c)) return;
  await pg.mouse.move(c[2] - 1, c[3] - 1, { steps: 3 }); await seen(); await pg.mouse.move(0, 0, { steps: 6 }); await seen(); await pg.mouse.move(x, y, { steps: 5 }); await seen(); c = await at();
  if (c && !near(c)) throw new Error(`the drawn cursor is at ${c[0]}, ${c[1]} instead of ${x}, ${y}`);
}
