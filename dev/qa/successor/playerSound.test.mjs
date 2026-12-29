// The one player (src/audio/player.js): what it keeps of a note is the note, for every instrument, drum and effect; what comes out of the
// mixer comes at the right time, on the right bus and as loud; and playing the same things again makes no new nodes.
//   node dev/qa/successor/playerSound.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { puppeteer } from '../lib.mjs';
import { code } from '../../../src/audio/mixerCode.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..'), esbuild = createRequire(createRequire(path.join(ROOT, 'package.json')).resolve('vite'))('esbuild');
const js = esbuild.buildSync({ stdin: { contents: "export * as core from './src/audio/core.js'; export * as E from './src/audio/musicEngine.js'; export * as X from './src/audio/Sfx.js'; export * as P from './src/audio/player.js'; export { R } from './src/audio/sfxLib.js'; export { ready } from './src/audio/instruments.js';", resolveDir: ROOT }, bundle: true, format: 'iife', globalName: 'T', write: false, logLevel: 'error', define: { 'import.meta.url': 'globalThis.home' } }).outputFiles[0].text;
const file = { '/b.js': js, '/sound-mixer.js': code }; // /strict is a page that may only load its own files, as a published one
const srv = http.createServer((q, s) => { s.setHeader('content-type', file[q.url] ? 'text/javascript' : 'text/html'); if (q.url === '/strict') s.setHeader('content-security-policy', "script-src 'self' 'unsafe-inline'"); s.end(file[q.url] || '<!doctype html><body><script>home = location.origin + "/b.js"</script><script src="/b.js"></script>'); }).listen(0);
const b = await (await puppeteer()).launch({ headless: 'shell', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] }), p = await b.newPage(), errors = []; p.on('pageerror', (e) => errors.push(e.message)); p.on('console', (m) => { if (/warn|error/.test(m.type())) errors.push(m.text()); });
let failed = 0; const test = async (name, fn) => { try { const r = await fn(); console.log('PASS', name, r || ''); } catch (e) { failed++; console.log('FAIL', name, '-', e.message.slice(0, 900)); } };
await p.goto(`http://localhost:${srv.address().port}/`);
await p.evaluate(async () => { T.core.S.gestured = true; T.core.ensure(); await T.core.S.ctx.resume(); await T.ready(T.E.MUSIC_VOICES);
  window.settle = async () => { await new Promise((r) => setTimeout(r, 60)); while (!T.P.idle()) await new Promise((r) => setTimeout(r, 20)); };
  window.loud = (d, a = 0, z = d.length) => { let s = 0; for (let i = a; i < z; i++) s += d[i] * d[i]; return Math.sqrt(s / 48000); }; // energy, whatever the length
  window.direct = async (make, secs = 9) => { const c = new OfflineAudioContext(1, secs * T.core.S.ctx.sampleRate, T.core.S.ctx.sampleRate); make(c.destination, 0.01); return (await c.startRendering()).getChannelData(0).slice(Math.round(0.01 * c.sampleRate)); }; });
const compare = (list) => p.evaluate(async (list) => { // -> what differs
  const { E, X, P, R, core } = T, bus = core.S.sfxBus, bad = []; let n = 0;
  for (const [kind, id, f, d] of list) {
    P.forgetAll(); const make = kind === 'voice' ? (o, t) => E.playVoice(id, o, t, f, d, 0.1) : (o, t) => R[id](o, t, f);
    if (kind === 'voice') make(bus, core.S.ctx.currentTime + 0.05); else P.play('x', bus, core.S.ctx.currentTime + 0.05, make);
    await settle(); const kept = [...P.notes.values()][0]?.takes[0]; if (!kept) { bad.push(`${id}: not kept`); continue; }
    const a = kept.pcm.length && Float32Array.from(kept.pcm, (x) => x * kept.scale), b = await direct(make), la = loud(a), lb = loud(b), db = 20 * Math.log10(la / lb); n++;
    const spread = kind === 'voice' ? 0.9 : 2.5; if (!(Math.abs(db) < spread)) bad.push(`${id} ${f} ${d}: ${db.toFixed(2)} dB`);
    const tail = loud(b, a.length) / lb; if (tail > 0.01) bad.push(`${id}: cut off at ${a.length / 48000} s, ${(tail * 100).toFixed(2)} % is missing`); if (a.some((x) => !Number.isFinite(x))) bad.push(id + ': not a number');
  }
  return { bad, n };
}, list);
try {
  const [voices, fx] = await p.evaluate(() => [T.E.MUSIC_VOICES, Object.keys(T.R)]);
  await test('every instrument is kept as it sounds, short and long, low and high', async () => { const r = await compare(voices.flatMap((v) => [['voice', v, 220, 0.25], ['voice', v, 660, 1.1]])); assert.deepEqual(r.bad, []); return r.n; });
  await test('every effect is kept as it sounds', async () => { const r = await compare(fx.map((x) => ['fx', x, 1])); assert.deepEqual(r.bad, []); return r.n; });
  await test('the mixer: on time, as loud as the note itself, on its own bus, and gone when the bus is given back', async () => {
    const r = await p.evaluate(async () => {
      const { core, P } = T, c = core.S.ctx, rate = c.sampleRate; await c.audioWorklet.addModule(URL.createObjectURL(new Blob(["registerProcessor('ear', class extends AudioWorkletProcessor { process([a, b]) { this.port.postMessage([currentFrame, a[0]?.slice(), b[0]?.slice()]); return true; } })"], { type: 'text/javascript' })));
      const one = c.createGain(), two = c.createGain(), ear = new AudioWorkletNode(c, 'ear', { numberOfInputs: 2, numberOfOutputs: 0 }), heard = []; one.connect(ear, 0, 0); two.connect(ear, 0, 1); ear.port.onmessage = (e) => heard.push(e.data);
      P.claim(one); P.claim(two);
      const make = (o, t, g = 1) => core.tone(o, t, { type: 'sine', f: 500, dur: 0.2, vol: 0.5 * g, attack: 0.002 }); P.play('beep', one, c.currentTime + 0.05, make); await settle(); await new Promise((r) => setTimeout(r, 400)); heard.length = 0;
      const t = c.currentTime + 0.2, before = { ...P.stats }; P.play('beep', two, t, make, { gain: 0.5 }); P.play('beep', one, t + 0.3, make); P.play('beep', one, t + 0.9, make); await new Promise((r) => setTimeout(r, 700)); P.release(one); await new Promise((r) => setTimeout(r, 700));
      const track = (k) => { const first = heard[0][0], out = new Float32Array(heard.at(-1)[0] - first + 128); for (const m of heard) if (m[k]) out.set(m[k], m[0] - first); return { first, out }; }, a = track(1), z = track(2), when = ({ first, out }) => (first + out.findIndex((x) => Math.abs(x) > 1e-3)) / rate - t;
      const ref = await direct((o, at) => make(o, at), 1); return { one: when(a), two: when(z), la: loud(a.out) / loud(ref), lz: loud(z.out) / loud(ref), live: P.stats.live - before.live, sourced: P.stats.sourced - before.sourced, mixer: P.stats.mixer }; });
    assert.equal(r.mixer, 'on'); assert.ok(Math.abs(r.two) < 0.002 && Math.abs(r.one - 0.3) < 0.002, JSON.stringify(r)); assert.ok(Math.abs(r.la - 1) < 0.02 && Math.abs(r.lz - 0.5) < 0.01, JSON.stringify(r)); assert.deepEqual([r.live, r.sourced], [0, 0]);
  });
  await test('the same tune and steps, once known, make no new nodes', async () => {
    const r = await p.evaluate(async () => { const { core, E, X, P } = T; let made = 0; for (const k of ['createOscillator', 'createBufferSource', 'createGain', 'createBiquadFilter']) { const real = core.S.ctx[k]; core.S.ctx[k] = function () { made++; return real.call(this); }; }
      E.setTrack('meadow'); E.play(); const walk = setInterval(() => X.sfx.play('land', { volume: 0.08, pitch: 1.7 + Math.random() * 0.35 }), 280), was = []; for (let i = 0; i < 9; i++) { await new Promise((r) => setTimeout(r, 5000)); was.push(made); made = 0; } clearInterval(walk); E.stop(0); return was; });
    assert.ok(r[0] > 100 && r.at(-1) + r.at(-2) < r[0] * 0.15, `nodes made per 5 s: ${r}`); return r.join(' ');
  });
  await test('without the mixer (a page that forbids it) and without either, notes still sound', async () => {
    const r = await p.evaluate(async () => { const { core, P } = T; Object.defineProperty(AudioContext.prototype, 'audioWorklet', { value: null, configurable: true }); core.renew('test'); await core.S.ctx.resume(); const make = (o, t) => core.tone(o, t, { f: 300 }), out = P.claim(core.S.sfxBus), a = { ...P.stats };
      P.play('low', out, core.S.ctx.currentTime + 0.05, make); await settle(); P.play('low', out, core.S.ctx.currentTime + 0.05, make); const b = { ...P.stats }; delete globalThis.OfflineAudioContext; globalThis.OfflineAudioContext = undefined; P.play('new', out, core.S.ctx.currentTime + 0.05, make); P.play('new', out, core.S.ctx.currentTime + 0.05, make); return [b.live - a.live, b.sourced - a.sourced, P.stats.live - b.live]; });
    assert.deepEqual(r, [1, 1, 2]);
  });
  await test('no errors', async () => assert.deepEqual(errors, []));
  await test('a page that may only load its own files has the mixer too', async () => {
    await p.goto(`http://localhost:${srv.address().port}/strict`); const how = await p.evaluate(async () => { const { core, P } = T; core.S.gestured = true; core.ensure(); P.play('a', core.S.sfxBus, 0, (o, t) => core.tone(o, t, {})); for (let i = 0; i < 40 && P.stats.mixer === 'none'; i++) await new Promise((r) => setTimeout(r, 50)); return P.stats.mixer; });
    assert.equal(how, 'on'); assert.match(fs.readFileSync(path.join(ROOT, 'vite.config.js'), 'utf8'), /assets\/sound-mixer\.js', source: mixerCode/);
  });
} finally { await b.close(); srv.close(); }
console.log(failed ? `${failed} FAILED` : 'All passed'); process.exit(failed ? 1 : 0);
