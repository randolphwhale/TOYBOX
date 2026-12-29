// Sound over a long session, on a pretend sound device whose clock the test turns: hours take seconds.
//   node dev/qa/successor/longrunAudio.test.mjs
// Holds: the tune never skips about when the game runs slowly, nothing piles up on the audio graph, a hidden tab stops cleanly, and a
// stale sound device (sleep, lost headset, starved buffer) is replaced with the tune carrying on. Real browser: longrunBrowser.test.mjs.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
process.chdir(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..'));

// ---- the pretend browser
let clock = 1e9, asleep = false; const timers = new Map(); let ids = 0;
const T0 = clock, now = () => (clock - T0) / 1000;
Date.now = () => clock;
globalThis.setInterval = (fn, ms) => { timers.set(++ids, { fn, ms, at: clock + ms, every: true }); return ids; };
globalThis.setTimeout = (fn, ms = 0) => { timers.set(++ids, { fn, ms, at: clock + ms }); return ids; };
globalThis.clearInterval = globalThis.clearTimeout = (id) => timers.delete(id);
const contexts = []; let live = 0, automations = 0; const ended = [];
class Param { constructor(c, v) { this.context = c; this.value = v; }
  setValueAtTime(v) { this.value = v; automations++; } linearRampToValueAtTime(v) { this.value = v; automations++; } exponentialRampToValueAtTime(v) { this.value = v; automations++; }
  setTargetAtTime(v) { this.value = v; automations++; } cancelScheduledValues() {} }
class Node { constructor(c) { this.context = c; this.to = new Set(); this.from = new Set(); for (const k of ['gain', 'frequency', 'Q', 'detune', 'pan', 'delayTime', 'threshold', 'knee', 'ratio', 'attack', 'release', 'playbackRate']) this[k] = new Param(c, 0); }
  connect(n) { if (n.context !== this.context) throw new Error('connected to a node of another sound device'); this.to.add(n); (n.from ||= new Set()).add(this); return n; }
  disconnect() { for (const n of this.to) n.from.delete(this); this.to.clear(); }
  start(t) { if (this.context.dead) throw new Error('note on a closed sound device'); this.context.notes.push(t); live++; } stop(t) { this.context.ends.push({ t, node: this }); } }
class FakeContext { constructor(o) { this.o = o; this.state = 'running'; this.base = now(); this.lost = 0; this.held = null; this.notes = []; this.ends = []; this.sampleRate = 8000; this.destination = new Node(this); this.playbackStats = { underrunDuration: 0 }; contexts.push(this); }
  get currentTime() { return (this.held ?? now()) - this.base - this.lost; }
  stall(on) { if (on) this.held ??= now(); else if (this.held != null) { this.lost += now() - this.held; this.held = null; } }
  suspend() { this.state = 'suspended'; this.stall(true); return Promise.resolve(); }
  resume() { this.state = 'running'; if (!asleep) this.stall(false); return Promise.resolve(); }
  close() { this.dead = true; this.state = 'closed'; return Promise.resolve(); }
  createBuffer(ch, n) { const d = new Float32Array(n); return { getChannelData: () => d }; } }
for (const k of ['Gain', 'Oscillator', 'BiquadFilter', 'BufferSource', 'DynamicsCompressor', 'WaveShaper', 'Delay', 'Convolver', 'StereoPanner']) FakeContext.prototype['create' + k] = function () { return new Node(this); };
Node.prototype.setPeriodicWave = () => {}; FakeContext.prototype.createPeriodicWave = () => ({}); // the synths' own waves
FakeContext.prototype.createConstantSource = function () { const n = new Node(this); n.offset = new Param(this, 1); n.start = () => { n.lifelong = true; }; return n; }; // runs for the device's whole life: not a note
const events = {}; let hidden = false;
globalThis.window = { AudioContext: FakeContext, addEventListener() {} };
globalThis.document = { get hidden() { return hidden; }, addEventListener: (n, f) => { const was = events[n]; events[n] = () => { was?.(); f(); }; } };
const step = (ms) => { // wall time passes
  clock += ms;
  for (const [id, t] of [...timers]) if (timers.has(id) && clock >= t.at) { if (t.every) t.at = clock + (hidden ? Math.max(1000, t.ms) : t.ms); else timers.delete(id); t.fn(); }
  for (const c of contexts) { if (!c.ends.length) continue; const at = c.currentTime; c.ends = c.ends.filter((e) => { if (e.t > at && !c.dead) return true; live--; e.node.onended?.(); ended.push(e.node); return false; }); }
};

const core = await import('../../../src/audio/core.js'), E = await import('../../../src/audio/musicEngine.js'), { sfx, noteSound, NOTE_VOICES, SFX_NAMES } = await import('../../../src/audio/Sfx.js'), { attachWorld } = await import('../../../src/audio/director.js');
const { S, mixer } = core;
S.gestured = true;
const settle = (s) => { for (let i = 0; i < s * 40; i++) step(25); };
const visible = (on) => { hidden = !on; events.visibilitychange(); };
const world = () => { const ctx = { time: 0, level: { parts: [], settings: {} }, events: { on: () => () => {}, emit() {} }, player: { pos: { x: 0, y: 0, z: 0 } }, entities: [] }; const s = attachWorld(ctx); let t = now();
  return { frame() { const real = now() - t; t = now(); const dt = Math.min(real, 1 / 20); ctx.time += dt; s.update(dt); s.frameUpdate(dt); }, idle() { t = now(); }, ctx, dispose: () => s.dispose() }; };
// play for `secs` at `fps` and list every place where the tune did not simply go on to its next note
function listen(w, secs, fps) {
  const jumps = []; let tf = now(), prev = null; const end = now() + secs;
  while (now() < end) { step(5); if (now() >= tf) { tf += 1 / fps; w.frame(); }
    const d = E.mainDeck(); if (prev && d === prev.d && d.step !== prev.step) { const off = (d.next - prev.next) - (d.step - prev.step) * 15 / d.bpm / d.rate; if (Math.abs(off) > 0.05 || d.step < prev.step) jumps.push(+now().toFixed(1)); } prev = { d, step: d.step, next: d.next }; }
  return jumps;
}
const inbound = () => E.engineState.decks.reduce((n, d) => n + Object.values(d.stems).reduce((m, s) => m + s.from.size, 0), 0);

let failed = 0;
const test = (name, fn) => { try { fn(); console.log('PASS', name); } catch (e) { failed++; console.log('FAIL', name, '-', e.message.split('\n')[0]); } };

let w;
test('the tune plays straight through at any frame rate', () => {
  E.setTrack('meadow'); E.play(); w = world(); listen(w, 5, 60);
  for (const fps of [60, 30, 18, 15, 10, 4]) { listen(w, 6, fps); const j = listen(w, 40, fps); assert.equal(j.length, 0, `${fps} frames a second: the tune jumped at ${j.slice(0, 5)}`); }
});
test('it is back on the beat within seconds of a slow spell', () => {
  listen(w, 12, 60); const d = E.mainDeck(), e = (w.ctx.beat.beats * d.bpm / w.ctx.beat.bpm - E.deckBeat(d, S.ctx.currentTime)) % 4, off = Math.min(Math.abs(e), 4 - Math.abs(e));
  assert.ok(off < 0.3, `off by ${off.toFixed(2)} beats`);
});
// the Zoom Boots: the world at 0.12, and back over 1.5 s. The level's clock slows with it; the tune plays at half its tempo and never skips
test('a slowed world: half tempo at once, no skip, and back on the beat with no lurch', () => {
  for (const [track, secs] of [['meadow', 13], ['meadow', 7.3], ['castle', 13.7], ['meadow', 1.1]]) {
    E.setTrack(track, { now: true }); const v = world(); E.setTrack(track, { now: true }); const go = v.ctx; go.worldRef = { pace: 1 }; listen(v, 6, 60);
    const steps = []; let prev = null, tf = now(), start = now();
    const run = (len, pace) => { const t0 = now(), end = t0 + len; while (now() < end) { step(5); if (now() >= tf) { tf += 1 / 60; go.worldRef.pace = pace(now() - t0); const was = go.time; v.frame(); go.time = was + (go.time - was) * go.worldRef.pace; }
      const d = E.mainDeck(); if (prev && prev.d === d && d.step !== prev.step) { assert.equal(d.step - prev.step > 0 && d.step - prev.step <= 3, true, `${track}: the tune jumps ${d.step - prev.step} notes`); steps.push([now() - start, (d.next - prev.next) / (d.step - prev.step) / (15 / d.bpm)]); } prev = { d, step: d.step, next: d.next }; } };
    run(secs, () => 0.12); const half = steps.filter(([t]) => t > 0.5 && t < secs).map(([, x]) => x); assert.ok(half.length === 0 || (Math.min(...half) > 1.98 && Math.max(...half) < 2.02), `${track}: not at half tempo (${Math.min(...half).toFixed(2)} to ${Math.max(...half).toFixed(2)})`);
    run(1.5, (t) => 0.12 + 0.88 * Math.min(1, t / 1.5)); const woke = now() - start; run(9, () => 1);
    const back = steps.filter(([t]) => t > woke + 0.3).map(([, x]) => x); assert.ok(Math.min(...back) > 0.92 && Math.max(...back) < 1.09, `${track}: lurches after it (${Math.min(...back).toFixed(2)} to ${Math.max(...back).toFixed(2)})`);
    const d = E.mainDeck(), k = Math.max(1, d.bpm / go.beat.bpm), off = ((go.beat.beats * d.bpm / go.beat.bpm - E.deckBeat(d, S.ctx.currentTime)) % k + k * 1.5) % k - k / 2; assert.ok(Math.abs(off) < 0.1, `${track}: ${off.toFixed(2)} beats off the beat`);
    v.dispose();
  }
  w = world(); E.setTrack('meadow', { now: true }); settle(3);
});
test('an hour of play leaves nothing behind on the graph', () => {
  settle(30); const a = [live, inbound(), S.sfxBus.from.size]; const m0 = automations, n0 = S.ctx.notes.length;
  for (let k = 0; k < 60; k++) { for (let i = 0; i < 1200; i++) { step(50); if (i % 10 === 0) sfx.play('coin'); } if (S.ctx.notes.length > 5000) S.ctx.notes.length = 0; }
  settle(5); const b = [live, inbound(), S.sfxBus.from.size];
  assert.ok(b[0] <= a[0] + 60 && b[1] <= a[1] + 60 && b[2] <= 4, `sounding / on the stems / on the effects bus went ${a} -> ${b}`);
  assert.equal(S.renewals, 0, 'healthy sound is left alone'); assert.ok(m0 && n0);
});
// Firefox keeps a finished source in its sound thread unless its onended is still set, and crackles after some minutes of them (core.js unhook)
test('only src/audio makes sound: everything else asks sfx or the music engine, which keep each note', () => {
  const all = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? all(`${dir}/${f.name}`) : /\.m?js$/.test(f.name) ? [`${dir}/${f.name}`] : []));
  const own = all('src').filter((f) => !f.startsWith('src/audio/') && /createOscillator|createBufferSource|createGain|new \w*AudioContext\b|new Audio\(/.test(fs.readFileSync(f, 'utf8'))); assert.deepEqual(own, []);
});
test('every source, of every instrument and effect, keeps its onended and is taken apart', () => {
  const failedNotes = [], left = () => { const at = ended.length; settle(0.2); return ended.slice(0, at).filter((n) => !n.onended || n.to.size).length; };
  for (const [id, play] of [...E.MUSIC_VOICES.map((v) => [v, (t, out) => E.playVoice(v, out, t, 330, 0.5, 0.1)]), ...NOTE_VOICES.map((v) => [v, (t, out) => noteSound(v)(out, t, 330, 0.5, 0.1)]), ...SFX_NAMES.map((n) => [n, () => sfx.play(n)])]) {
    ended.length = 0; const out = S.ctx.createGain(); try { play(S.ctx.currentTime + 0.1, out); } catch (e) { failedNotes.push(id + ': ' + e.message); } settle(9); const n = left(); assert.equal(n, 0, `${id} leaves ${n} behind`); }
  assert.deepEqual(failedNotes, []); E.setInputs({ danger: 1, speed: 1, water: 1, intensity: 1 }); settle(60); E.setInputs({ danger: 0, speed: 0, water: 0, intensity: 0 }); settle(5); assert.equal(left(), 0);
});
test('pausing and going on again: the tune never skips, and is on the beat', () => {
  listen(w, 6, 60); for (const s of [0.4, 1.3, 3.1, 7.7, 20.2, 61.9]) {
    const d0 = E.mainDeck(); let at = d0.step, hop = 0; const end = now() + s; while (now() < end) { step(5); w.idle(); const d = E.mainDeck(); hop = Math.max(hop, d.step - at); at = d.step; }
    assert.ok(hop <= 4, 'skips while paused'); assert.deepEqual(listen(w, 9, 60), [], `the tune skipped after a pause of ${s} s`);
    const d = E.mainDeck(), e = w.ctx.beat.beats * d.bpm / w.ctx.beat.bpm - E.deckBeat(d, S.ctx.currentTime), off = Math.abs(e - Math.round(e)); assert.ok(off < 0.1, `${off.toFixed(2)} beats off after a pause of ${s} s`); }
});
test('a steady layer level is set once, not 20 times a second', () => {
  const g = E.mainDeck().stems.water.gain; let n = 0; const real = g.setTargetAtTime; g.setTargetAtTime = (...a) => { n++; real.apply(g, a); }; settle(60); delete g.setTargetAtTime; assert.ok(n <= 1, n + ' changes in a minute');
});
test('a hidden tab fades out and stops, a short absence carries on where it was', () => {
  w.idle(); listen(w, 12, 60); const s = E.mainDeck().step, c = S.ctx; visible(false); assert.equal(S.gate.gain.value, 0); settle(20); assert.equal(c.state, 'suspended');
  assert.ok(E.mainDeck().step - s < 8, 'the tune ran on unheard'); w.idle(); visible(true); assert.equal(S.ctx, c); assert.equal(c.state, 'running'); assert.equal(S.gate.gain.value, 1); assert.equal(listen(w, 10, 60).length, 0);
});
test('hours away: a fresh sound device, the old one closed, music and effects both sound', () => {
  const old = S.ctx, s = E.mainDeck().step; visible(false); settle(2); clock += 8 * 3600e3; step(1000); w.idle(); visible(true);
  assert.notEqual(S.ctx, old); assert.equal(old.state, 'closed'); assert.equal(S.renewedFor, 'away'); assert.ok(E.mainDeck().step >= s, 'the tune started over');
  listen(w, 3, 60); const n = S.ctx.notes.length; assert.ok(n > 10, 'no music'); E.stop(0); settle(2); const m = S.ctx.notes.length; sfx.play('coin'); assert.ok(S.ctx.notes.length > m, 'effects are mute: they still wait for the old clock'); E.play();
});
test('the computer sleeps with the game on screen', () => {
  listen(w, 40, 60); const old = S.ctx; old.stall(true); clock += 3600e3; old.stall(false); w.idle(); settle(2); assert.notEqual(S.ctx, old); assert.equal(S.renewedFor, 'stalled'); assert.equal(listen(w, 10, 60).length <= 1, true);
});
test('a sound device that stopped dead is replaced, but never over and over', () => {
  listen(w, 130, 60); const n = S.renewals; const F = FakeContext.prototype.resume; asleep = true; S.ctx.stall(true); settle(8); assert.equal(S.renewals, n + 1);
  for (let i = 0; i < 600; i++) { S.ctx.stall(true); step(1000); } assert.ok(S.renewals - n <= 7, `${S.renewals - n} replacements in ten minutes`); asleep = false; void F; S.ctx.stall(false); settle(3000 / 10);
});
test('steady crackling asks for a bigger buffer', () => {
  settle(1300); const c = S.ctx; for (let i = 0; i < 25; i++) { if (S.ctx === c) c.playbackStats.underrunDuration += 0.1; step(1000); } assert.notEqual(S.ctx, c); assert.equal(S.renewedFor, 'crackle'); assert.equal(S.ctx.o.latencyHint, S.latency); assert.ok(S.latency >= 0.06);
});
test('Music Room previews keep their level when the game music is turned down, and survive a new device', () => {
  const song = { version: 2, name: 'T', bpm: 120, sig: 4, order: [0], tracks: [{ voice: 'marimba', notes: [0, 4, 8, 12, 16, 20, 24, 28].map((s) => ({ pattern: 0, pitch: 0, step: s, length: 2, velocity: 1, delay: 0 })) }] };
  mixer.set('music', 0.7); const usual = S.previewVol.gain.value; mixer.set('music', 0); assert.equal(S.previewVol.gain.value, usual); assert.ok(usual > 0); assert.equal(S.musicVol.gain.value, 0); mixer.set('music', 1); assert.ok(S.previewVol.gain.value > usual); mixer.set('music', 0.7);
  E.stop(0); settle(12); const stop = E.previewScore(song); const heard = () => [...S.previewVol.from].filter((n) => !n.lifelong).length; assert.equal(heard(), 1); assert.equal([...S.musicVol.from].filter((n) => n !== S.musicDuck).length, 0);
  core.renew('test'); const n = S.ctx.notes.length; settle(3); assert.ok(S.ctx.notes.length > n + 3, 'the preview went quiet'); stop(); settle(1); assert.equal(heard(), 0);
});
test('200 worlds in a row (the title screen left on its demo) leave one deck and no extra nodes', () => {
  E.play(); settle(3); const a = S.musicSum.from.size; w.dispose(); for (let i = 0; i < 200; i++) { const x = world(); listen(x, 2, 20); x.dispose(); } settle(12); assert.equal(E.engineState.decks.length, 1); assert.ok(S.musicSum.from.size <= a, `${a} -> ${S.musicSum.from.size}`);
});
assert.equal(E.engineState.errors, 0, 'notes that failed to play');
console.log(failed ? `${failed} FAILED` : 'All passed'); process.exit(failed ? 1 : 0);
