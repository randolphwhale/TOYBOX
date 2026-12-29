// The Music Room's catalogue and old songs, without a browser. The sounds themselves: musicVoices.test.mjs. In use: musicPlay.test.mjs.
//   node dev/qa/successor/musicLevels.test.mjs
import assert from 'node:assert/strict';
import { MUSIC_VOICES, KIT_NAMES, TRACKS, registerSongs } from '../../../src/audio/musicEngine.js';
import { LEVEL, DRUM_LEVEL, SONG, oldLane, oldDrum } from '../../../src/audio/levels.js';
import { KITS } from '../../../src/audio/instruments.js';
import { cleanScore, freshScore, scoreMidi, compileScore, DRUM_VOICES, DRUMS } from '../../../src/audio/score.js';
import { importMidi } from '../../../src/audio/songFile.js';
import { NOTE_VOICES } from '../../../src/audio/Sfx.js';
import { VOICE_OPTIONS } from '../../../src/systems/music.js';
import { attachWorld } from '../../../src/audio/director.js';
import { VOICE_GROUPS } from '../../../src/editor/MusicRoom.js';
let failed = 0; const test = (name, fn) => { try { fn(); console.log('PASS', name); } catch (e) { failed++; console.log('FAIL', name, '-', e.message.split('\n').slice(0, 3).join(' ')); } };

test('every instrument has a measured level, a name and a place in the voice list', () => {
  const listed = VOICE_GROUPS.flatMap(([, g]) => Object.keys(g)), all = [...MUSIC_VOICES, ...DRUM_VOICES, 'custom'];
  assert.deepEqual([...listed].sort(), [...all].sort()); assert.deepEqual([...MUSIC_VOICES, 'custom'].filter((v) => !(LEVEL[v] > 0)), []);
  assert.deepEqual([...KIT_NAMES, 'drum'].sort(), [...DRUM_VOICES].sort()); for (const k of KIT_NAMES) assert.equal(KITS[k].drums.length, DRUMS.length);
  assert.deepEqual(VOICE_OPTIONS.map((o) => o.value), NOTE_VOICES);
});
const old = () => ({ version: 2, name: 'Old', order: [0], tracks: [['harpsi', 1], ['pad', 0.85], ['drum', 0.85]].map(([voice, volume]) => ({ voice, volume, notes: [{ pattern: 0, step: 0, pitch: 2, length: 2, velocity: 1 }] })) });
test('a song from before the levelling keeps its mix, once', () => {
  const a = cleanScore(old()), near = (x, y) => assert.ok(Math.abs(x - y) < 1e-9, `${x} is not ${y}`);
  near(a.tracks[0].volume, oldLane('harpsi')); near(a.tracks[0].volume * LEVEL.harpsi * SONG, 1); near(a.tracks[1].volume * LEVEL.pad * SONG, 0.85 * 0.8);
  near(a.tracks[2].volume, 0.85); near(a.tracks[2].notes[0].velocity * DRUM_LEVEL[2] * SONG, 1); near(oldDrum(10), oldDrum(2));
  assert.equal(a.levels, 1); assert.deepEqual(cleanScore(a), a); assert.deepEqual(cleanScore(structuredClone(a)), a);
  assert.equal(cleanScore({ ...old(), levels: 1 }).tracks[0].volume, 1); assert.equal(freshScore().levels, 1);
  registerSongs({ old: old() }); assert.equal(TRACKS['song:old'].score.tracks[0].volume, a.tracks[0].volume);
});
test('the new instruments and kits survive a trip through MIDI', () => {
  const s = freshScore('Trip'), want = ['piano', 'guitar', 'electric_guitar', 'electric_bass', 'violin', 'trumpet', 'sax', 'clarinet', 'music_box', 'kalimba', 'steel_drum'];
  s.tracks = want.map((voice, i) => ({ ...s.tracks[0], voice, notes: [{ pattern: 0, step: i, pitch: 0, length: 2, velocity: 1, delay: 0 }] })); assert.deepEqual(importMidi(scoreMidi(s)).score.tracks.map((t) => t.voice), want);
  for (const voice of DRUM_VOICES) { s.tracks = [{ ...s.tracks[0], voice, notes: DRUMS.map((_, i) => ({ pattern: 0, step: i, pitch: i, length: 1, velocity: 1, delay: 0 })) }]; const back = importMidi(scoreMidi(s)).score.tracks; assert.deepEqual(back.map((t) => t.voice), ['drum']); assert.equal(back[0].notes.length, 8); }
});
test('a missing or unknown voice still plays something', () => { const s = compileScore({ version: 2, levels: 1, tracks: [{ voice: 'gone', notes: [{ pattern: 0, step: 0, pitch: 0 }] }] }); assert.equal(s.steps[0].length, 1); });
test('riding along the bottom muffles the music as swimming does', () => {
  let deep = false; const ctx = { level: { parts: [], settings: {} }, time: 0, player: { pos: { x: 0, y: 0, z: 0 }, state: 'idle', mounted: {} }, events: { on: () => () => {}, emit() {} }, entities: [], water: { sample: (p) => { assert.ok(p.y > 0.5, 'his head, not his feet'); return deep ? { inWater: true } : null; } } };
  const m = attachWorld(ctx), run = (s) => { for (let i = 0; i < s * 60; i++) m.frameUpdate(1 / 60); return ctx.music.layers.water; };
  assert.equal(run(1), 0); deep = true; assert.ok(run(2) > 0.95); ctx.player.mounted = null; assert.ok(run(3) < 0.05, 'standing in it is not under it'); m.dispose();
});
console.log(failed ? `${failed} FAILED` : 'All passed'); process.exit(failed ? 1 : 0);
