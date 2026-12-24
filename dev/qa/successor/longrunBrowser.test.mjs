// Left running, in the real app with the browser's real sound: hidden tab, sleep, Music Room level, weather after a night, and nothing
// that grows each time a level is played.
//   npx vite build --outDir /tmp/qa/dist && node dev/qa/successor/longrunBrowser.test.mjs [--dist DIR]
import assert from 'node:assert/strict';
import { openApp, DIST, opt, sleep, finish, log } from '../lib.mjs';

const { pg, errors, close } = await openApp(opt('dist', DIST), { width: 640, height: 400 });
const offenders = []; let n = 0;
const test = async (name, fn) => { n++; try { await fn(); log('  PASS', name); } catch (e) { offenders.push(`${name}: ${String(e.message).slice(0, 200)}`); log('  FAIL', name, e.message); } };
const ev = (f, a) => pg.evaluate(f, a);
const until = async (f, a, ms = 30000) => { for (const t = Date.now(); Date.now() - t < ms; await sleep(100)) if (await ev(f, a)) return; throw new Error('waited for ' + f); };
await ev(() => {
  window.L = (parts = [], settings = {}) => ({ version: 1, name: 'T', settings: { sky: 'day', ...settings }, parts: [['start', [0, 0.1, 0]], ['terrain_block', [0, -1, 0], {}, [6, 1, 6]], ...parts].map(([type, pos, props = {}, scale = [1, 1, 1]], i) => ({ id: 'p' + (i + 1), type, pos, props, scale, rot: 0, yaw: 0 })) });
  window.A = () => { const { S, engine: E } = __tbAudio, d = E.mainDeck(); return { state: S.ctx?.state, t: S.ctx?.currentTime, renewals: S.renewals, why: S.renewedFor, step: d?.step, playing: E.isPlaying(), errors: E.engineState.errors, gate: S.gate?.gain.value }; };
  window.loud = () => new Promise((res) => { const { S } = __tbAudio, an = S.ctx.createAnalyser(); an.fftSize = 32768; S.gate.connect(an); setTimeout(() => { const b = new Float32Array(32768); an.getFloatTimeDomainData(b); S.gate.disconnect(an); res(Math.sqrt(b.reduce((s, v) => s + v * v, 0) / b.length)); }, 900); });
  window.hide = (on) => { Object.defineProperty(document, 'hidden', { value: on, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); };
});
const load = async (parts = [], st = {}) => { await ev(([p, s]) => { if (app.mode === 'play') app.exitPlay(); app.store.load(L(p, s)); app.editor.clearSelection(); }, [parts, st]); await sleep(300); };
const play = async () => { await ev(() => { app.enterPlay(); }); await until(() => app.mode === 'play' && !!app.world); await sleep(500); };
const stop = async () => { await ev(() => app.exitPlay()); await sleep(250); };

try {
  await pg.keyboard.press('ShiftLeft'); await load(); await play();
  await test('music plays, and goes quiet while the tab is hidden', async () => {
    await until(() => A().playing && A().state === 'running'); await sleep(2500); assert.ok(await ev(() => loud()) > 0.001, 'silent');
    await ev(() => hide(true)); await until(() => A().state === 'suspended'); await sleep(400); /* the step already being written may still land */ const a = await ev(() => A()); await sleep(1500); const b = await ev(() => A()); assert.equal(b.step, a.step);
    await ev(() => hide(false)); await until(() => A().state === 'running'); await sleep(2500); const c = await ev(() => A()); assert.ok(c.step > b.step && c.renewals === 0, JSON.stringify(c)); assert.ok(await ev(() => loud()) > 0.001, 'silent after coming back');
  });
  await test('an hour asleep: fresh sound, same place in the tune, effects too', async () => {
    const a = await ev(() => { const r = Date.now.bind(Date); Date.now = () => r() + 3600e3; return A(); }); await until(() => A().renewals === 1); await sleep(2500);
    const b = await ev(() => A()); assert.equal(b.why, 'stalled'); assert.equal(b.state, 'running'); assert.ok(b.step >= a.step - 16 && b.step < a.step + 80, `${a.step} -> ${b.step}`); assert.equal(b.errors, 0); assert.ok(await ev(() => loud()) > 0.001, 'silent');
    assert.ok(await ev(async () => { __tbAudio.sfx.music(false); await new Promise((r) => setTimeout(r, 1800)); const quiet = await loud(); const p = loud(); for (let i = 0; i < 6; i++) setTimeout(() => __tbAudio.sfx.play('coin'), i * 130); const l = await p; __tbAudio.sfx.music(true); return l > quiet + 0.002; }), 'no effects');
  });
  await stop();
  await test('the Music Room is as loud with the game music at zero', async () => {
    await ev(() => { window.was = __tbAudio.mixer.music; }); const levels = [];
    for (const m of [0.7, 0]) levels.push(await ev(async (v) => { const { S, mixer } = __tbAudio; mixer.set('music', v); await new Promise((r) => setTimeout(r, 500)); return [S.previewVol.gain.value, S.musicVol.gain.value]; }, m));
    await ev(() => __tbAudio.mixer.set('music', window.was)); assert.ok(Math.abs(levels[0][0] - levels[1][0]) < 0.002 && levels[1][0] > 0.1 && levels[1][1] < 0.001, JSON.stringify(levels));
  });
  await test('rain after a night: a change of wind does not fling the drops about', async () => {
    const r = await ev(() => { const env = app.env; let u = null; app.scene.traverse((o) => { if (o.material?.uniforms?.drift) u = o.material.uniforms; }); u.time.value = 6283; env.setWeather({ rain: 1, wind: [0, 0] }); const go = (k) => { for (let i = 0; i < k; i++) env.update(1 / 60, null); }; go(200); const wrapped = u.time.value;
      env.setWeather({ rain: 1, wind: [8, -5] }); let worst = 0, p = u.drift.value.clone(); for (let i = 0; i < 300; i++) { go(1); const d = u.drift.value; for (const k of ['x', 'y', 'z', 'w']) { let s = Math.abs(d[k] - p[k]); s = Math.min(s, 56 - s); worst = Math.max(worst, s); } p = d.clone(); } env.setWeather(null); return { wrapped, worst, moved: p.length() }; });
    assert.ok(r.wrapped < 10 && r.worst < 0.3 && r.moved > 1, JSON.stringify(r));
  });
  await test('playing a level over and over leaves nothing on the graphics card', async () => {
    await load([['pu_boots', [2, 0, 2]], ['pu_cape', [4, 0, 2]], ['realm_trebuchet', [-6, 0, -6], { period: 3 }], ['coin', [3, 1, 3]]]); const mem = [];
    for (let i = 0; i < 9; i++) { await play(); await ev(() => { for (let k = 0; k < 400; k++) app.world.update(1 / 60); }); await sleep(250); await stop(); await sleep(150); mem.push(await ev(() => ({ ...app.renderer.info.memory }))); }
    log('    ' + mem.map((m) => `${m.geometries}/${m.textures}`).join(' ')); const g = mem.at(-1).geometries - mem[3].geometries, t = mem.at(-1).textures - mem[3].textures; assert.ok(g <= 2 && t <= 1, `over five plays: ${g} shapes, ${t} textures more`);
  });
  await test('no errors', async () => assert.deepEqual(errors, []));
} finally { await close(); }
finish({ name: 'longrunBrowser', status: offenders.length ? 'FAIL' : 'PASS', summary: `${n - offenders.length}/${n}`, metrics: {}, offenders, notes: [] });
process.exit(offenders.length ? 1 : 0);
