// Sound effects that are real recordings (made by dev/audio/takes.py into rec/, every source Creative Commons 0). Each has several takes,
// played in turn, so that a step or a splash is not the same sound twice. Until the file is there, and where it cannot be had, the formula of the
// same name in sfxLib.js sounds instead.
//   fetchFor(name)   asks for the recordings behind an effect; a level with water asks as it loads
//   takeOf(name)     -> { id, make(out, t, p) } the next take, or null
// p, the pitch, is the size of the thing here: higher is smaller, so a bit faster and sooner over. A splash at double speed would sound like a toy.
import { unpack } from './instruments.js';
import { unhook } from './core.js';

const FILES = { water: () => import('./rec/water.js') };
// vol: how loud. ring: how soon it dies away, in seconds. soft: treble above this (Hz) is turned down. rise: how long it takes to begin.
// Understated on purpose (w, 1 Jan 2027: "It all needs to be more understated, esp walking in shallow water").
const EFFECTS = { splash: { file: 'water', vol: 0.1, ring: 0.28, soft: 3800, rise: 0.006 }, water_step: { file: 'water', vol: 0.031, ring: 0.07, soft: 2600, rise: 0.012 } };
const files = new Map(); // file -> { takes, asked }
export const isRecordedFx = (name) => Object.hasOwn(EFFECTS, name);
export function fetchFor(name) {
  const fx = isRecordedFx(name) && EFFECTS[name]; if (!fx || !(globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext)) return Promise.resolve();
  let f = files.get(fx.file); if (f) return f.asked; files.set(fx.file, f = { takes: null });
  return f.asked = FILES[fx.file]().then(async ({ default: set }) => { f.takes = await Promise.all(set.map(async ({ mp3, ...take }) => ({ ...take, ...await unpack(mp3) }))); })
    .catch((e) => { console.warn('sound recording', fx.file, e); });
}
const turns = new Map();
export function takeOf(name) {
  if (!isRecordedFx(name)) return null; const fx = EFFECTS[name], f = files.get(fx.file); if (!f) fetchFor(name); if (!f?.takes) return null;
  const takes = f.takes.filter((x) => x.kind === name), i = turns.get(name) || 0; turns.set(name, (i + 1) % takes.length); const take = takes[i];
  return { id: i, make(out, t, p = 1) {
    const c = out.context, s = c.createBufferSource(), g = c.createGain(), low = c.createBiquadFilter(); s.buffer = take.buffer; s.playbackRate.value = Math.min(1.5, Math.max(0.7, p ** 0.6));
    low.type = 'lowpass'; low.Q.value = 0.5; low.frequency.value = fx.soft;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(fx.vol * take.k, t + fx.rise); g.gain.setTargetAtTime(0, t + 0.07, fx.ring / Math.max(1, p * p)); s.connect(low); low.connect(g); g.connect(out); unhook([s], [low, g]); s.start(t, Math.max(0, take.on - 0.004));
  } };
}
