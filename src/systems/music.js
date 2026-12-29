// W3-fun (W3-15 Jam Band). Shared music helpers for note blocks, instruments, the sequencer and the melody lock.
// Notes are pentatonic scale DEGREES 0..9 (C D E G A, then the octave above): degToSemi(d) -> semitones from C4.
// playNote(ctx, deg, {voice, pos, octave, volume, dur, color}) plays it (sfx.note), pops a coloured sparkle at pos and
// emits ctx.events 'note' {deg, voice, pos, semi} so melody locks (or anything) can listen.
// parseMelody('C E G A') / ('0 2 4 3') -> [degrees | null for rests '-'].  stickDegree(input) -> 0..4 from the move stick.
// W3-11 Beat Clock helpers (ctx.beat is built by the audio director; these fall back to a time-based clock so parts work in
// tests and in levels where the director is not attached):
//   beatClock(ctx) -> ctx.beat or a fallback clock with the same API (bpm from settings.bpm, else 120)
//   onBeat(ctx, div, fn) -> off()        fn({n, beat, bar, div, time}) every `div` beats (0.5 = eighths, 4 = bars in 4/4)
//   beatPhase(ctx, beats = 1, offset = 0) -> 0..1 position inside a cycle of `beats` beats (pure function of ctx.time)
//   onBeatNow(ctx, beats = 1, offset = 0) -> cycle index (integer): changes exactly on the beat (beat blocks: index % 2)
//   quantizeToBeat(ctx, div = 1) -> next game time on the grid
//   SCALE_OPTIONS / scaleSemis(name) for songs: pentatonic (default), major, minor, blues, chromatic
import { sfx, ROOM_NOTES } from '../audio/Sfx.js';
import { createBeatClock } from '../audio/beat.js';

const _fallback = new WeakMap();
export function beatClock(ctx) {
  if (ctx?.beat && typeof ctx.beat.on === 'function') return ctx.beat;
  if (!ctx || typeof ctx !== 'object') return createBeatClock(null, { bpm: 120 });
  let c = _fallback.get(ctx);
  if (!c) {
    const st = ctx.level?.settings || ctx.settings || {};
    c = createBeatClock(ctx, { bpm: +st.bpm || +ctx.music?.bpm || 120, sig: st.timeSig, swing: st.swing }); _fallback.set(ctx, c);
    // drive it from a tiny system when the world supports one
    try { ctx.registerSystem?.({ name: 'beatFallback', update: () => c.update() }, { phase: 'world', builtin: true }); } catch (e) {}
  }
  return c;
}
export function onBeat(ctx, div, fn) { return beatClock(ctx).on(div, fn); }
export function beatPhase(ctx, beats = 1, offset = 0) { const b = beatClock(ctx).beats / Math.max(1e-3, beats) - offset; return b - Math.floor(b); }
export function onBeatNow(ctx, beats = 1, offset = 0) { return Math.floor(beatClock(ctx).beats / Math.max(1e-3, beats) - offset + 1e-9); }
export function quantizeToBeat(ctx, div = 1) { const c = beatClock(ctx); return c.quantize(ctx?.time ?? 0, div); }
export const SCALE_OPTIONS = [{ value: 'pentatonic', label: 'Pentatonic' }, { value: 'major', label: 'Major' }, { value: 'minor', label: 'Minor' }, { value: 'blues', label: 'Blues' }, { value: 'chromatic', label: 'Chromatic' }];
const SCALE_SEMIS = { pentatonic: [0, 2, 4, 7, 9], major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], blues: [0, 3, 5, 6, 7, 10], chromatic: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] };
export const scaleSemis = (name) => SCALE_SEMIS[name] || SCALE_SEMIS.pentatonic;

export const PENTA = [0, 2, 4, 7, 9];
export const NOTE_NAMES = ['C', 'D', 'E', 'G', 'A', 'C2', 'D2', 'E2', 'G2', 'A2'];
export const NOTE_COLORS = [0xff4d4d, 0xff9a2e, 0xffd23f, 0x52d06a, 0x2ec4b6, 0x4d8dff, 0x7a6bff, 0xb05cff, 0xff6ad5, 0xffffff];
export const VOICE_OPTIONS = ['bell', 'marimba', 'synth', 'flute', 'bass', 'pluck', 'horn', 'drum', 'organ', 'chip', ...ROOM_NOTES].map((value) => ({ value, label: value.replaceAll('_', ' ').replace(/^./, (c) => c.toUpperCase()) }));
export const NOTE_OPTIONS = NOTE_NAMES.map((n, i) => ({ value: i, label: n }));

export const degToSemi = (d) => { d = Math.round(+d || 0); return PENTA[((d % 5) + 5) % 5] + 12 * Math.floor(d / 5); };
export const noteColor = (d) => NOTE_COLORS[((Math.round(+d || 0) % 10) + 10) % 10];
export const noteName = (d) => NOTE_NAMES[((Math.round(+d || 0) % 10) + 10) % 10];

export function playNote(ctx, deg, o = {}) {
  const semi = degToSemi(deg) + 12 * (o.octave || 0);
  try { sfx.note(semi, o.voice || 'bell', { pos: o.pos, volume: o.volume ?? 1, dur: o.dur ?? 0.35 }); } catch (e) {}
  if (o.pos && o.fx !== false) {
    try { ctx?.particles?.burst?.('sparkle', o.pos, { count: 5, speed: 0.7, size: 0.8, color: o.color ?? noteColor(deg) }); } catch (e) {}
  }
  try { ctx?.events?.emit?.('note', { deg: ((Math.round(deg) % 10) + 10) % 10, voice: o.voice || 'bell', pos: o.pos || null, semi }); } catch (e) {}
  return semi;
}

// 'C E G A', 'c-e-g-a', '0 2 4 3', 'C,D,E2' ; '-' or '.' = rest. Returns an array of degrees / null.
export function parseMelody(str, max = 16) {
  if (Array.isArray(str)) return str.slice(0, max).map((v) => (v == null || v === '-' ? null : +v));
  const out = [];
  const s = String(str || '').toUpperCase().replace(/,/g, ' ');
  const toks = s.includes(' ') ? s.split(/\s+/) : s.match(/[CDEGA]2?|[0-9]|[-.]/g) || [];
  for (const t of toks) {
    if (!t) continue;
    if (t === '-' || t === '.') { out.push(null); continue; }
    const i = NOTE_NAMES.indexOf(t);
    if (i >= 0) out.push(i); else if (/^[0-9]$/.test(t)) out.push(+t);
    if (out.length >= max) break;
  }
  return out;
}

// pick a pentatonic degree 0..4 from the stick direction (neutral = 0, then up/right/down/left around the circle)
export function stickDegree(input) {
  const m = input?.move; if (!m) return 0;
  const mag = Math.hypot(m.x || 0, m.z || 0); if (mag < 0.35) return 0;
  const a = Math.atan2(m.x || 0, m.z || 0); // 0 = forward, +pi/2 = right
  const k = Math.round(((a + Math.PI * 2) % (Math.PI * 2)) / (Math.PI / 2)) % 4; // 0 fwd,1 right,2 back,3 left
  return [4, 2, 1, 3][k];
}
