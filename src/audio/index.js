// W3-11 Audio: the stable public API for every stream. Import from here (src/audio/index.js); Sfx.js stays as the
// back-compatible facade for older code. Everything is procedural Web Audio: no audio files, no network. Audio starts only
// after a real user gesture; without an AudioContext (node tests) every call is a silent no-op that never throws.
//
// SOUND EFFECTS
//   playSfx(name, {pitch=1, volume=1, pos:[x,y,z]|Vector3, bus:'sfx'|'ui'})   (same as sfx.play)
//   SFX_NAMES (every recipe), SFX_GROUPS {ui, movement, combat, vehicles, kits, world}, SFX_ALIAS (forgiving extra names)
//   Rate limited per recipe + a global voice budget; ui_* (and a few menu blips) go to the UI bus / UI volume.
//   sfx.note(semiOrHz, voice, opts) for instruments (NOTE_VOICES); sfx.engine(on, {pitch}) vehicle hum.
//
// MUSIC (adaptive)
//   music.set(track, {fade=1.6, now=false}) -> resolved id   track = id | alias | label ('boss', 'race', 'Starhopper', 'auto')
//   music.play() / music.stop(fade) / music.track / music.playing / music.sting(kind)
//     sting kinds: 'victory' | 'boss_clear' | 'levelup' | 'defeat' | 'discover' | 'secret' | 'danger' | 'start'
//   music.layers({danger, speed, water, intensity}) -> current inputs. Manual layer floors 0..1: each layer plays at
//     max(manual, automatic) where the director computes the automatic values from play; pass 0 to release a floor.
//   TRACKS: TRACK_LIST [{id, label, group:'franchise'|'mood'|'classic', franchise, bpm}]  (16 franchise + 9 mood + 4 classic)
//   resolveTrack(name) -> id | null ; pickTrack(level, {registry, kits}) -> {id, why} (what a level plays by default)
//   Level settings read: musicTrack (id), bpm (60-200), timeSig (3|4), swing (0-0.5), music (false = silent), bossMusic (false
//   = keep the level track during boss fights).
//
// IN A PLAY WORLD (World registers sfx.attachWorld(ctx) as a system: docs/HOOKS3.md "W3-11 Audio")
//   ctx.beat  Beat Clock (beat.js): bpm, sig, swing, beats, n, beat, bar, phase, at(t), timeOf(b), quantize(t, div),
//             timeTo(div), on(div, fn) -> off, setBpm(b); emits ctx.events 'beat' {n, beat, bar, time} and 'bar' {bar, time}.
//             Pure function of ctx.time (deterministic); the music phase-locks to it.
//   ctx.music { bpm, track, level, playing, layers, tracks, set(name, opts), auto(), play(), stop(), sting(kind),
//               intensity(v), setBpm(b) }
//   Rules: action {do:'music', value:<track|'silence'|'on'|'auto'>, intensity?} (logic/actions.js -> sfx.setMusicStyle).
//
// MIXER
//   mixer.levels() -> {muted, master, music, sfx, ui}; mixer.set('master'|'music'|'sfx'|'ui'|'muted', v); mixer.onChange(fn)
//   Persisted in localStorage 'toybox.audio.v1' (try/catch). mixerControls({compact}) -> HTMLElement with four sliders and a
//   mute toggle, ready to drop into a pause / settings panel.
import { sfx, NOTE_VOICES, MUSIC_STYLES, SFX_NAMES } from './Sfx.js';
import { mixer, audioAvailable } from './core.js';
import { SFX_GROUPS, SFX_ALIAS } from './sfxLib.js';
import * as E from './musicEngine.js';
import { pickTrack, attachWorld, directorActive, worldRequest } from './director.js';
import { createBeatClock } from './beat.js';
export { mixerControls } from './mixerUi.js';

export { sfx, mixer, NOTE_VOICES, MUSIC_STYLES, SFX_NAMES, SFX_GROUPS, SFX_ALIAS, pickTrack, attachWorld, createBeatClock, audioAvailable };
export const TRACK_LIST = E.TRACK_LIST;
export const TRACKS = E.TRACK_LIST;
export const resolveTrack = E.resolveTrack;
export const MUSIC_VOICES = E.MUSIC_VOICES;
export function playSfx(name, opts) { try { sfx.play(name, opts || {}); } catch (e) {} }
export const music = {
  set: (track, o) => {
    if(directorActive())return worldRequest(track,o);
    const s = String(track ?? '').toLowerCase();
    if (s === 'silence' || s === 'off' || s === 'stop') { E.stop(); return null; }
    if (s === 'auto' || s === 'level') return sfx.setMusicStyle(s);
    const r = E.resolveTrack(track); return r ? E.setTrack(r, o || {}) : null;
  },
  play: () => E.play(),
  stop: (fade) => E.stop(fade),
  sting: (kind, o) => E.sting(kind, o),
  layers: (o) => { if (o) E.setManual(o); return { ...E.engineState.inputs }; },
  get track() { return E.currentTrack(); },
  get playing() { return E.isPlaying(); },
  get tracks() { return E.TRACK_LIST; },
};
// global beat outside a play world (title screen, editor audition): beats of the playing deck at the current audio time
export const beat = {
  get bpm() { const d = E.mainDeck(); return d ? d.bpm : 0; },
  get beats() { const d = E.mainDeck(); try { return d ? E.deckBeat(d, d.gain.context.currentTime) : 0; } catch (e) { return 0; } },
  on: (fn) => E.onEngineBeat(fn),
};
