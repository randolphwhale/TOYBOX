// The music in use, in the real app: in the Music Room every note is on time while the page is busy, a tapped note lands on the beat it
// aims at, and adding a clip does not lose the place; in a level the music muffles under water and slows with the Zoom Boots, for the
// theme, for a maker's song and for a speaker, and clears again. Recorded instruments are fetched when first wanted, and sound even then.
//   node dev/qa/successor/musicPlay.test.mjs [--dist DIR] [--only 'part of a name']      FIREFOX=/path/to/firefox runs it in Firefox
import assert from 'node:assert/strict';
import { openApp, ensureDist, sleep, finish, log } from '../lib.mjs';
const { pg, errors, close } = await openApp(ensureDist(), { width: 1100, height: 700 });
const offenders = []; let n = 0;
const only = process.argv.includes('--only') ? process.argv[process.argv.indexOf('--only') + 1] : '';
const test = async (name, fn) => { if (!name.includes(only)) return; n++; try { await fn(); log('  PASS', name); } catch (e) { offenders.push(`${name}: ${String(e.message).slice(0, 300)}`); log('  FAIL', name, e.message); } };
const ev = (f, a) => pg.evaluate(f, a);
const until = async (f, a, ms = 30000) => { for (const t = Date.now(); Date.now() - t < ms; await sleep(60)) if (await ev(f, a)) return; throw new Error('waited for ' + f); };
await pg.keyboard.press('ShiftLeft');
await ev(() => {
  // every note as the sound device gets it: when it was asked for, and when it is to sound
  window.notes = []; const P = AudioScheduledSourceNode.prototype, O = OscillatorNode.prototype;
  for (const p of [P, O, AudioBufferSourceNode.prototype]) if (Object.hasOwn(p, 'start')) { const start = p.start; p.start = function (t = 0, ...a) { if (this.context === __tbAudio.S.ctx) notes.push([this.context.currentTime, t, (this.buffer?.duration ?? 0) > 1.1]); return start.call(this, t, ...a); }; }
  window.busy = (ms) => { const end = performance.now() + ms; while (performance.now() < end); };
  // notes that are known already come from the one player (src/audio/player.js), told by a message
  const post = MessagePort.prototype.postMessage; MessagePort.prototype.postMessage = function (m, ...a) { if (m?.play) notes.push([__tbAudio.S.ctx.currentTime, m.t, /^piano/.test(m.play)]); return post.call(this, m, ...a); };
  window.song = (voices = ['marimba'], every = 2, bpm = 120, order = [0]) => ({ version: 2, levels: 1, name: 'Song', bpm, sig: 4, swing: 0, order, tracks: voices.map((voice, i) => ({ voice, volume: 0.85, notes: Array.from({ length: 32 / every }, (_, k) => ({ pattern: 0, pitch: i * 4, step: k * every, length: 1, velocity: 1, delay: 0 })) })) });
  window.L = (parts = [], settings = {}, songs = {}) => ({ version: 1, name: 'T', settings: { sky: 'day', ...settings }, ext: { songs }, parts: [['start', [0, 0.1, 0]], ['terrain_block', [0, -1, 0], {}, [6, 1, 6]], ...parts].map(([type, pos, props = {}, scale = [1, 1, 1]], i) => ({ id: 'p' + i, type, pos, props, scale, rot: 0, yaw: 0 })) });
  window.engine = () => { const { S, engine: E } = __tbAudio, d = E.mainDeck(); return { hz: S.musicFilter.frequency.value, duck: S.musicDuck.gain.value, step: d?.step, share: E.tempoShare(), dropped: E.engineState.dropped, errors: E.engineState.errors, id: d?.id, playing: E.isPlaying() }; };
});
const load = async (...a) => { await ev((a) => { if (app.mode === 'play') app.exitPlay(); app.store.load(L(...a)); app.editor.clearSelection(); }, a); await sleep(200); };
const play = async () => { await ev(() => { app.enterPlay(); }); await until(() => app.mode === 'play' && !!app.world && engine().playing); await sleep(700); };
// the gaps between notes, in steps of the song: a tune played right has nothing but whole ones
const offBeat = (list, sd) => { const at = [...new Set(list.map(([, t]) => Math.round(t * 2000) / 2000))].sort((a, b) => a - b); return at.slice(1).map((t, i) => (t - at[i]) / sd).filter((g) => Math.abs(g - Math.round(g)) > 0.02); };
const room = async (songs) => { await load([], { musicTrack: 'song:tune1' }, songs); await ev(async () => { app.editor.ui.runCommand?.('music.room') ?? 0; if (!document.getElementById('music-room')) [...document.querySelectorAll('button')].find((b) => /Open Music Room/.test(b.textContent))?.click(); }); await until(() => !!document.getElementById('music-room')); };
const button = (text) => ev((text) => [...document.querySelectorAll('#music-room button')].find((b) => b.textContent.includes(text)).click(), text);
const exported = () => ev(() => { const s = app.store.getLevel().ext.songs.tune1; return s; });
try {
  await test('the real recordings (ten of them) are fetched and sound as soon as they are asked for', async () => {
    // Use the same small level as the Music Room checks. Rendering the default level's
    // water on a software renderer can stall the analyser between samples.
    await load([]);
    const loud = await ev(async () => { const { S, engine: E } = __tbAudio, c = S.ctx, out = {}, wait = (ms) => new Promise((r) => setTimeout(r, ms));
      for (const v of ['violin', 'cat', 'kazoo', 'rubber_duck', 'choir', 'flute', 'bell', 'tuba', 'harp', 'organ']) { const an = c.createAnalyser(), g = c.createGain(); an.fftSize = 2048; g.connect(an); an.connect(S.musicSum); let m = 0; // a struck note or a word that would come too late is left out, so it is asked for again, as a player would
        for (let i = 0; i < 70 && m < 0.05; i++) { if (i % 20 === 0) E.playVoice(v, g, c.currentTime + 0.05, 440, 4, 0.3); await wait(50); const b = new Float32Array(2048); an.getFloatTimeDomainData(b); for (const x of b) m = Math.max(m, Math.abs(x)); } out[v] = m; } return out; });
    assert.ok(Object.values(loud).every((x) => x > 0.01), JSON.stringify(loud));
  });
  await test('the Music Room keeps time while the page is busy', async () => {
    await room({ tune1: await ev(() => song(['marimba', 'piano', 'guitar', 'club_drums'])) });
    await sleep(1500);
    // the pictures drawn just after Play can take a quarter of a second, before the engine knows how slow the page is
    await ev(async () => { notes.length = 0; [...document.querySelectorAll('#music-room button')].find((b) => b.textContent.includes('▶ Play')).click(); while (!notes.length) await new Promise((r) => setTimeout(r, 5)); busy(300); }); await sleep(500);
    const begin = await ev(() => [...new Set(notes.map(([, t]) => Math.round(t * 1000)))].sort((a, b) => a - b).slice(0, 3)); assert.ok(begin.length === 3 && begin[1] - begin[0] < 260 && begin[2] - begin[1] < 260, `a note was left out just after Play: ${begin}`);
    await ev(async () => { for (let i = 0; i < 14; i++) { busy([20, 90, 160, 60][i % 4]); await new Promise((r) => setTimeout(r, 90)); } });
    const list = await ev(() => notes); assert.ok(list.length > 40 /* a kept note counts once, however many sources it was made of */, `${list.length} notes`);
    const late = list.filter(([asked, t]) => t < asked - 0.001); assert.equal(late.length, 0, `${late.length} of ${list.length} notes were late, by ${late.map(([asked, t]) => Math.round((asked - t) * 1000))} ms, ${late.map((x) => (x[0] - list[0][0]).toFixed(2))} s after the first`);
    const off = offBeat(list, 0.125); assert.equal(off.length, 0, `gaps of ${off.slice(0, 5).map((x) => x.toFixed(2))} steps`);
  });
  await test('after a long wait it goes on in time instead of playing all it missed at once', async () => {
    await ev(() => { notes.length = 0; busy(900); }); await sleep(900); const list = await ev(() => notes), off = offBeat(list, 0.125);
    assert.equal(off.length, 0, `gaps of ${off.slice(0, 5).map((x) => x.toFixed(2))} steps`); assert.equal(list.filter(([asked, t]) => t < asked - 0.021).length, 0, 'late notes');
  });
  await test('a clip added while it plays does not move the tune to another place', async () => {
    await button('■ Stop'); await button('▶ Play'); await sleep(5600); // well into the second round of a four second loop
    const bar = () => ev(() => document.querySelector('#music-room output').textContent), where = (s) => { const [, b, k] = s.match(/Bar (\d+) · (\d+)/); return (b - 1) * 4 + +k - 1; };
    const a = where(await bar()), t = Date.now(); await button('Duplicate'); await sleep(350); const b = where(await bar()), beats = (Date.now() - t) / 500;
    assert.ok(b - a >= 0 && b - a <= beats + 1.2, `from beat ${a} to ${b} in ${beats.toFixed(1)} beats`); await button('■ Stop');
  });
  // The line has to reach a note's left edge when the note is heard (w, 30 Dec 2026: it came one step late). Read off the screen, not from the code.
  await test('the line meets every note as it sounds: plain, with swing, after a new tempo and after a count-in', async () => {
    const watch = (secs) => ev(async (secs) => {
      const c = __tbAudio.S.ctx, seen = [], line = document.querySelector('#music-room .playhead'), keys = document.querySelector('#music-room .key').offsetWidth;
      await new Promise((done) => { const end = performance.now() + secs * 1000, f = () => { if (line.offsetWidth) seen.push([c.currentTime - (c.outputLatency || c.baseLatency || 0), (line.getBoundingClientRect().left - line.parentNode.getBoundingClientRect().left - keys) / (line.parentNode.offsetWidth - keys) * 32]); performance.now() < end ? requestAnimationFrame(f) : done(); }; f(); });
      // Notes stand on steps 2, 6, 10 ... In the last picture before a note sounds the line must not be past it, in the first one after it not short of it. In steps.
      const off = [];
      for (const t of new Set(notes.map((x) => x[1]))) { const k = seen.findIndex((x) => x[0] >= t); if (k < 1 || seen[k][0] - seen[k - 1][0] > 0.3) continue; const to = (p) => { const d = ((p - 2) % 4 + 4) % 4; return d > 2 ? d - 4 : d; }, before = to(seen[k - 1][1]), after = to(seen[k][1]); off.push(+(before > 0 ? before : after < 0 ? after : 0).toFixed(2)); }
      return { off, seen: seen.length }; }, secs);
    const good = async (what, secs) => { const off = []; let seen = 0; for (let i = 0; i < 4 && (!i || off.length < 6); i++) { const r = await watch(secs); off.push(...r.off); seen += r.seen; } /* a slow machine draws few pictures: look longer */ log('   ', what, `${off.length} notes in ${seen} pictures, line ahead (+) or behind (-) by steps:`, off.join(' ')); assert.ok(off.length >= 4 && off.filter((x) => Math.abs(x) > 0.3).length <= off.length / 6, `${what}: ${off}`); };
    const again = async (s) => { await ev(() => document.querySelector('#music-room button.quiet')?.click()); await ev(() => [...document.querySelectorAll('#music-room .leave button')].at(-1)?.click()); await until(() => !document.getElementById('music-room')); await room({ tune1: s }); };
    const tune = await ev(() => { const s = song(['marimba'], 4, 100); for (const n of s.tracks[0].notes) n.step += 2; return s; });
    await again(tune); await button('▶ Play'); await sleep(400); await good('plain', 5);
    await ev(() => { const e = document.querySelector('#music-room [aria-label=BPM]'); e.value = 70; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(900); await good('new tempo', 5); await button('■ Stop');
    await again({ ...tune, swing: 0.33 }); await button('▶ Play'); await sleep(400); await good('swing', 5); await button('■ Stop');
    await again(tune); await ev(() => document.querySelector('#music-room .transport input').click()); await ev(() => { notes.length = 0; }); await button('Tap record'); await sleep(2800); await good('count-in', 4); await button('■ Stop'); await ev(() => document.querySelector('#music-room .transport input').click());
  });
  await test('a tapped note is written on the nearest step, early or late', async () => {
    await ev(() => document.querySelector('#music-room button.quiet')?.click()); await ev(() => [...document.querySelectorAll('#music-room .leave button')].at(-1)?.click()); await until(() => !document.getElementById('music-room'));
    await room({ tune1: await ev(() => song(['marimba'], 32, 60)) }); await ev(() => { notes.length = 0; }); await button('Tap record'); await until(() => notes.length > 0); // the first note, once its recording is here
    // the page's own idea of time: one beat is a second, a stamp is half a second; aim 90 ms before and after beats 3 and 5.
    // A press carries the time it was made. The page is kept busy, so it hears of both late, the second 300 ms: they still belong to their beats.
    await ev(async () => { const key = [...document.querySelectorAll('#music-room .key')].find((k) => k.textContent === 'E4');
      const c = __tbAudio.S.ctx, first = notes[0][1], lag = c.outputLatency || c.baseLatency || 0, wait = (s) => new Promise((r) => { const f = () => (c.currentTime - lag >= s ? r() : setTimeout(f, 2)); f(); });
      for (const [s, late] of [[first + 2 - 0.09, 40], [first + 4 + 0.09, 300]]) { await wait(s); const press = new PointerEvent('pointerdown', { button: 0, bubbles: true }), made = performance.now() - (c.currentTime - lag - s) * 1000; Object.defineProperty(press, 'timeStamp', { value: made }); busy(late); key.dispatchEvent(press); window.dispatchEvent(new PointerEvent('pointerup', { button: 0 })); } });
    await button('■ Stop'); await button('Save only'); const s = await exported(), got = s.tracks[0].notes.filter((x) => x.pitch === 4).map((x) => x.step); assert.deepEqual(got, [8, 16], `written at ${got}`);
  });
  await test('every voice in the list has a sound and a name of its own', async () => {
    await room({ tune1: await ev(() => song()) });
    const r = await ev(() => { const { engine: E } = __tbAudio, list = [...document.querySelectorAll('#music-room select[aria-label="Instrument"] option')].map((o) => [o.value, o.textContent]); return { list, all: [...E.MUSIC_VOICES, ...E.KIT_NAMES, 'drum', 'custom'] }; });
    const ids = r.list.map((x) => x[0]), names = r.list.map((x) => x[1]); assert.deepEqual([...ids].sort(), [...r.all].sort()); assert.equal(new Set(names).size, names.length, 'two voices share a name');
    await ev(() => document.querySelector('#music-room button.quiet').click()); await until(() => !document.getElementById('music-room'));
  });

  const pool = ['water', [30, -20, 0], {}, [12, 20, 12]];
  for (const [name, settings, songs, parts] of [['a theme', { musicTrack: 'meadow' }, {}, []], ["a maker's song", { musicTrack: 'song:mine' }, { mine: await ev(() => song(['piano', 'violin'])) }, []],
    ['a speaker in the level', { musicTrack: 'song:hush' }, { hush: await ev(() => song(['marimba'], 32)), mine: await ev(() => song(['piano'])) }, [['trigger_zone', [30, -30, 0], { musicCue: 'song:mine', musicSpatial: true }, [40, 60, 40]], ['trigger_zone', [0, -3, 0], { musicCue: 'song:mine', musicSpatial: true }, [20, 20, 20]]]]]) {
    await test(`${name}: muffled under water, clear again on land`, async () => {
      await load([pool, ...parts], settings, songs); await play(); await sleep(900); const dry = await ev(() => engine()); assert.ok(dry.hz > 15000, `on land ${dry.hz | 0} Hz`);
      await ev(() => { const p = app.world.player; p.teleport({ x: 30, y: -10, z: 0 }); }); await until(() => app.world.player.state === 'swim', null, 8000);
      await until(() => engine().hz < 1000, null, 8000); await ev(() => app.world.player.teleport({ x: 0, y: 0.2, z: 0 })); await until(() => engine().hz > 15000, null, 8000);
      const end = await ev(() => engine()); assert.equal(end.errors, 0); assert.ok(end.playing);
    });
    await test(`${name}: half speed and muffled in the Zoom Boots, then itself again`, async () => {
      // how fast the tune goes: a theme by its own count, a song by its piano's notes
      const gaps = async () => {
        if (name === 'a theme') return ev(async () => { const E = __tbAudio.engine, c = __tbAudio.S.ctx, at = () => { const d = E.mainDeck(); return [E.deckBeat(d, c.currentTime), c.currentTime]; }; const [b, t] = at(); await new Promise((r) => setTimeout(r, 2000)); const [b2, t2] = at(); return (t2 - t) / (b2 - b); });
        await ev(() => { notes.length = 0; }); await sleep(2600); const at = [...new Set((await ev(() => notes)).filter((x) => x[2]).map(([, t]) => Math.round(t * 200) / 200))].sort((a, b) => a - b); const g = at.slice(1).map((t, i) => t - at[i]).filter((x) => x > 0.02).sort((a, b) => a - b); return g[g.length >> 1];
      };
      const quick = await gaps(); await ev(() => app.world.player.givePowerup('boots', { worn: {} })); await until(() => engine().share < 0.51, null, 8000); await sleep(500);
      const slow = await gaps(), e = await ev(() => engine()); assert.ok(e.hz < 3000, `${e.hz | 0} Hz`); assert.ok(slow / quick > 1.7 && slow / quick < 2.3, `notes ${quick?.toFixed(3)} s apart, then ${slow?.toFixed(3)}`);
      await ev(() => app.world.player.removePowerup('boots')); await until(() => engine().share === 1 && engine().hz > 15000, null, 10000); assert.equal((await ev(() => engine())).errors, 0);
    });
  }
  await test('the menu under water is not clearer than the water', async () => {
    await ev(() => app.world.player.teleport({ x: 30, y: -10, z: 0 })); await until(() => engine().hz < 1000, null, 8000); const menu = async (on) => { for (let i = 0; i < 4 && (await ev(() => engine().duck < 0.5)) !== on; i++) { await pg.keyboard.press('Escape'); await sleep(900); } assert.equal(await ev(() => engine().duck < 0.5), on, 'the menu'); };
    await menu(true); const e = await ev(() => engine()); assert.ok(e.hz < 1000, `${e.hz | 0} Hz`); await menu(false);
  });
  await test('leaving the level leaves nothing slowed or muffled', async () => {
    await ev(() => app.world.player.givePowerup('boots', { worn: {} })); await sleep(700); await ev(() => app.exitPlay()); await sleep(700); await play(); await sleep(1200); const e = await ev(() => engine()); assert.ok(e.share === 1 && e.hz > 15000 && e.duck > 0.95, JSON.stringify(e));
  });
  await test('no errors', async () => assert.deepEqual(errors, []));
} finally { await close(); }
finish({ name: 'musicPlay', status: offenders.length ? 'FAIL' : 'PASS', summary: `${n - offenders.length}/${n}`, metrics: {}, offenders, notes: [] });
process.exit(offenders.length ? 1 : 0);
