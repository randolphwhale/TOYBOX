// Firefox: does a long session wear the sound out? Finished notes cost nothing in Chromium, whatever is done with them. In Firefox a source
// without its onended (core.js unhook) stays in the sound thread for good: the work grows with every note until the sound crackles.
//   FIREFOX=/path/to/firefox node dev/qa/successor/longrunFirefox.test.mjs [--root DIR] [--secs 80]
// Plays notes and effects some thirty times as thickly as a level does and watches the processor time of the sound thread. Linux only (it
// reads /proc). Without FIREFOX it says so and passes: the gate's machines have none. One way to get it, without installing anything:
//   micromamba create -p /tmp/firefox -c conda-forge firefox      (then FIREFOX=/tmp/firefox/bin/firefox)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const opt = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const HOME = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..'), ROOT = path.resolve(opt('root', HOME)), exe = process.env.FIREFOX;
if (!exe || process.platform !== 'linux') { console.log('SKIPPED: set FIREFOX to a Firefox on Linux to run this'); process.exit(0); }
const need = createRequire(path.join(HOME, 'package.json')), esbuild = createRequire(need.resolve('vite'))('esbuild');
let puppeteer; for (const d of [HOME, process.env.QA_TOOLS || '/home/user/tools']) { try { puppeteer = createRequire(path.join(d, 'package.json'))('puppeteer'); break; } catch (e) {} }
assert.ok(puppeteer, 'puppeteer is missing: see gate.mjs');
const js = esbuild.buildSync({ stdin: { contents: "export * as core from './src/audio/core.js'; export * as E from './src/audio/musicEngine.js'; export { sfx } from './src/audio/Sfx.js';", resolveDir: ROOT }, bundle: true, format: 'iife', globalName: 'T', write: false, logLevel: 'error' }).outputFiles[0].text;
const srv = http.createServer((q, s) => { s.setHeader('content-type', q.url === '/b.js' ? 'text/javascript' : 'text/html'); s.end(q.url === '/b.js' ? js : '<!doctype html><body><script src="/b.js"></script>'); }).listen(0);
const b = await puppeteer.launch({ browser: 'firefox', executablePath: exe, headless: true, extraPrefsFirefox: { 'media.autoplay.default': 0, 'media.autoplay.blocking_policy': 0 } });
const stat = (f) => fs.readFileSync(f, 'utf8').split(') ').at(-1).split(' ');
const ours = (pid) => { for (let i = 0; i < 8 && +pid > 1; i++) { if (+pid === b.process().pid) return true; pid = stat(`/proc/${pid}/stat`)[1]; } return false; };
const spent = () => { let ticks = 0; for (const p of fs.readdirSync('/proc')) { if (!/^\d+$/.test(p)) continue; try { if (!ours(p)) continue; for (const t of fs.readdirSync(`/proc/${p}/task`)) { const f = `/proc/${p}/task/${t}/stat`; if (/\((GraphRunner|MediaTrackGrph|AudioIPC)/.test(fs.readFileSync(f, 'utf8'))) { const s = stat(f); ticks += +s[11] + +s[12]; } } } catch (e) {} } return ticks; };
let failed = null;
try {
  const p = await b.newPage(); await p.goto(`http://localhost:${srv.address().port}/`);
  await p.evaluate(() => {
    const { core, E, sfx } = T; core.S.gestured = true; const c = core.ensure(); E.play(); let i = 0; window.made = 0;
    const V = ['marimba', 'flute', 'brass', 'sub', 'pluck', 'theremin', 'square_lead', 'piano', 'violin', 'choir', 'pad', 'bell'], fx = ['land', 'jump', 'coin', 'bump'];
    globalThis.nodes = 0; for (const k of ['createOscillator', 'createBufferSource', 'createGain', 'createBiquadFilter']) { const real = c[k]; c[k] = function () { nodes++; return real.call(this); }; }
    setInterval(() => { for (let k = 0; k < 8; k++) { made++; i++; E.playVoice(V[i % V.length], core.S.sfxBus, c.currentTime + 0.05 + k * 0.01, 220 * 2 ** ((i * 7 % 24) / 12), 0.12, 0.004); } sfx.play(fx[i / 8 & 3], { volume: 0.05 }); }, 50);
  });
  const each = 10, load = [], live = []; let was = spent();
  for (let t = 0; t < +opt('secs', 80); t += each) { await new Promise((r) => setTimeout(r, each * 1000)); const n = spent(); load.push((n - was) / each); was = n; live.push(await p.evaluate(() => nodes)); }
  const end = await p.evaluate(() => ({ at: T.core.S.ctx.currentTime, made, errors: T.E.engineState.errors, broken: T.core.S.renewals, player: globalThis.__tbAudio.player })), early = Math.max(...load.slice(0, 2)), late = Math.max(...load.slice(-3));
  console.log(`sound thread, % of a processor per ${each} s: ${load.map((x) => x.toFixed(1)).join(' ')}   (${end.made} notes) ${JSON.stringify(end.player)}`);
  assert.ok(end.at > 1 && !end.broken && early > 0.5 && end.errors === 0, `the sound did not run: ${JSON.stringify(end)}`);
  assert.ok(live.at(-1) - live.at(-3) < live[1] * 0.1, `it goes on making new nodes for notes it knows: ${live}`);
  assert.ok(late < early * 1.25, `the work grew from ${early.toFixed(1)} to ${late.toFixed(1)}: finished notes stay behind`);
} catch (e) { failed = e; }
await b.close(); srv.close();
console.log(failed ? 'FAIL ' + failed.message : 'PASS the sound thread does no more work after thousands of notes than at the start'); process.exit(failed ? 1 : 0);
