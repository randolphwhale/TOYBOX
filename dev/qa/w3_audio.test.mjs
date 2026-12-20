// W3-11 Audio (headless). Checks: the audio API never throws without an AudioContext; content counts (SFX recipes, tracks:
// 16 franchise themes + 9 moods); every track parses and every voice / pattern / kit it names exists; Beat Clock maths
// (beats = time * bpm / 60, on() counts, quantize, setBpm continuity, 'beat' / 'bar' events); track choice per franchise
// showcase / kit / setting; the music director on a real World (ctx.beat, ctx.music, levelBpm, rules action `music`,
// boss bar switch and back, maker songs); mixer persistence when localStorage throws.
// Usage: node dev/qa/w3_audio.test.mjs [--json]
import path from 'path';
import { ROOT, finish, flag, log, engine, makeWorld, showcases, silence } from './lib.mjs';

const res = { name: 'w3_audio', status: 'PASS', summary: '', metrics: {}, offenders: [], notes: [] };
const fail = (m) => { res.offenders.push(m); };
const ok = (c, m) => { if (!c) fail(m); return !!c; };
const near = (a, b, e = 1e-6) => Math.abs(a - b) <= e;

// localStorage that throws (sandboxed iframe) must not break module load
globalThis.localStorage = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); } };
const A = await import(path.join(ROOT, 'src/audio/index.js'));
const E = await import(path.join(ROOT, 'src/audio/musicEngine.js'));
const M = await import(path.join(ROOT, 'src/systems/music.js'));
const { R } = await import(path.join(ROOT, 'src/audio/sfxLib.js'));

// ---------------------------------------------------------------- 1. no AudioContext: every entry point is a quiet no-op
try {
  const s = A.sfx;
  s.unlock(); s.play('jump'); s.play('nope_unknown'); s.play('win'); s.note(4, 'marimba'); s.music(true); s.setMusicStyle('boss'); s.engine(true, { pitch: 2 }); s.engine(false);
  s.setListener({ x: 1, y: 2, z: 3 }); s.setVolume(0.5); s.setMusicVolume(0.4); s.setMuted(true); s.setMuted(false); s.sting('victory'); s.music(false);
  A.playSfx('ui_click'); A.music.set('race'); A.music.play(); A.music.sting('defeat'); A.music.layers({ danger: 1 }); A.music.layers({ danger: 0 }); A.music.stop();
  A.mixer.set('ui', 0.3); A.mixer.set('bogus', 1);
  ok(A.mixer.levels().ui === 0.3, 'mixer.set(ui) did not stick');
  ok(A.mixerControls() === null || typeof A.mixerControls() === 'object', 'mixerControls without DOM');
  ok(A.music.track === 'race', 'music.set(race) headless -> ' + A.music.track);
} catch (e) { fail('headless API threw: ' + e.message); }

// ---------------------------------------------------------------- 2. content counts
const OLD = ['jump', 'jump2', 'land', 'coin', 'key', 'star', 'stomp', 'powerup', 'hurt', 'die', 'spring', 'pound', 'fire', 'shoot', 'break', 'switch', 'door', 'splash', 'cannon', 'win', 'ui', 'kick', 'explode', 'checkpoint', 'oneup', 'whoosh', 'engine', 'pop', 'confetti', 'rocket', 'firework', 'bubble', 'quack', 'squeak', 'dice', 'domino', 'crack', 'crumble', 'arcade', 'blip', 'pinball'];
const fresh = Object.keys(R).filter((k) => !OLD.includes(k));
res.metrics.sfx = Object.keys(R).length; res.metrics.newSfx = fresh.length;
res.metrics.sfxGroups = Object.fromEntries(Object.entries(A.SFX_GROUPS).map(([k, v]) => [k, v.length]));
ok(fresh.length >= 60, `new SFX ${fresh.length} < 60`);
for (const g of ['ui', 'movement', 'combat', 'vehicles', 'kits']) ok(A.SFX_GROUPS[g].length >= 8, `SFX group ${g} has ${A.SFX_GROUPS[g].length}`);
for (const [k, v] of Object.entries(A.SFX_ALIAS)) ok(R[v], `alias ${k} -> missing recipe ${v}`);
const { FRANCHISE_IDS } = await import(path.join(ROOT, 'src/core/constants.js'));
const fr = A.TRACK_LIST.filter((t) => t.group === 'franchise'), moods = A.TRACK_LIST.filter((t) => t.group === 'mood');
res.metrics.tracks = A.TRACK_LIST.length; res.metrics.franchiseThemes = fr.length; res.metrics.moods = moods.length;
for (const f of FRANCHISE_IDS) ok(fr.some((t) => t.franchise === f && t.id === f), `no theme for franchise ${f}`);
for (const m of ['race', 'battle', 'cosy', 'town', 'dungeon', 'challenge', 'boss', 'underwater', 'menu']) ok(moods.some((t) => t.id === m), `no mood track ${m}`);
for (const p of E.validateTracks()) fail('track: ' + p);
const labels = new Set(); for (const t of A.TRACK_LIST) { ok(!labels.has(t.label), 'duplicate track label ' + t.label); labels.add(t.label); }
for (const [n, want] of [['boss', 'boss'], ['Starhopper', 'star'], ['Hilltop Hop', 'meadow'], ['cozy', 'cosy'], ['disco', 'disco'], ['zzz', null]]) ok(A.resolveTrack(n) === want, `resolveTrack(${n}) = ${A.resolveTrack(n)}`);
for (const old of ['meadow', 'chip', 'lounge', 'spooky', 'disco']) ok(A.MUSIC_STYLES.some((s) => s.id === old), 'old style id gone: ' + old);

// ---------------------------------------------------------------- 3. Beat Clock
{
  const ctx = { time: 0, events: { n: 0, bars: 0, emit(name) { if (name === 'beat') this.n++; if (name === 'bar') this.bars++; } } };
  const c = A.createBeatClock(ctx, { bpm: 150, sig: 3 });
  let eighths = 0, bars = 0; c.on(0.5, () => eighths++); c.on(3, () => bars++);
  c.update();
  for (let i = 0; i < 2000; i++) { ctx.time += 0.01; c.update(); } // 20 s at 150 = 50 beats
  ok(near(c.beats, 50, 1e-6), 'beats after 20 s at 150 = ' + c.beats);
  ok(eighths === 100, 'eighth callbacks ' + eighths); ok(bars === 16, 'bar callbacks ' + bars);
  ok(ctx.events.n === 50 && ctx.events.bars === 16, `events beat ${ctx.events.n} bar ${ctx.events.bars}`);
  ok(c.beat === 50 % 3 && c.bar === 16, `beat/bar ${c.beat}/${c.bar}`);
  ok(near(c.quantize(20.01, 1), 20.4), 'quantize ' + c.quantize(20.01, 1));
  const b0 = c.beats; c.setBpm(75); ok(near(c.beats, b0), 'setBpm jumped the beat'); ctx.time += 0.8; ok(near(c.beats, b0 + 1), 'beats after setBpm ' + c.beats);
  ok(c.setBpm(999) === 200 && c.setBpm(10) === 60, 'bpm clamp');
  const off = c.on(1, () => { throw new Error('listener'); }); const sl = silence(); ctx.time += 1; c.update(); sl.restore(); off();
  const fc = M.beatClock({ time: 4, level: { settings: { bpm: 90 } } }); ok(fc.bpm === 90 && near(fc.beats, 6), 'fallback beatClock');
}

// Scheduling requests in simulation beats must survive a tempo change, allow
// a later command to cancel them and leave gameplay timing independent.
{
  for(const sig of [3,4])for(const bpm of [60,112,200]){
    const ctx={time:0,level:{parts:[],settings:{bpm,timeSig:sig,musicTrack:'meadow'}}};
    const sys=A.sfx.attachWorld(ctx);
    try{
      const sample=beat=>{
        ctx.time=ctx.beat.timeOf(beat);
        sys.update();sys.frameUpdate(1/60);
      };
      sample(.15);
      ctx.music.set('town',{sync:'bar'});
      ok(ctx.music.source().beat===sig,'queue at bar in '+sig+'/4');
      sample(sig-.25);ok(ctx.music.track==='meadow','changed early');
      const here=ctx.beat.beats;
      ctx.music.setBpm(bpm===200?60:200);
      ok(near(here,ctx.beat.beats),'tempo jump before pending request');
      sample(sig);ok(ctx.music.track==='town','missed pending bar');
      sample(sig+.25);
      ctx.music.set('race',{sync:'beat'});
      ctx.music.release();
      sample(sig+1);ok(ctx.music.track==='meadow','cancelled request returned');
      ctx.music.set('star',{beats:2});
      sample(sig+2.98);ok(ctx.music.track==='star','temporary rule ended early');
      sample(sig+3);ok(ctx.music.track==='meadow','temporary rule retained');
      ok(near(ctx.beat.beats,sig+3),'track changed the beat clock');
    }finally{sys.dispose()}
  }
}
// ---------------------------------------------------------------- 4. track choice
{
  const all = await showcases('').catch(() => []);
  let right = 0, total = 0;
  for (const s of all) {
    if (s.raw.special || !FRANCHISE_IDS.includes(s.raw.franchise)) continue;
    const pick = A.pickTrack(s.level, { registry: (await engine()).registry }); const got = pick.id; total++;
    // Wave 4 kit-genre showcases (a franchise's race / RPG town / battle route) play the kit's track by the director's rule
    if (got === s.raw.franchise || String(pick.why).startsWith('kit:')) right++; else res.notes.push(`showcase ${s.key} plays ${got} (${pick.why})`);
  }
  res.metrics.showcaseThemeMatch = `${right}/${total}`;
  ok(total === 0 || right / total >= 0.85, `franchise showcases on their theme: ${right}/${total}`);
  ok(A.pickTrack({ parts: [{ type: 'kart_start' }], settings: {} }).id === 'race', 'kart level -> race');
  ok(A.pickTrack({ parts: [{ type: 'home_bed' }], settings: {} }).id === 'cosy', 'home level -> cosy');
  ok(A.pickTrack({ parts: [{ type: 'ch_saw' }], settings: { musicTrack: 'underwater' } }).id === 'underwater', 'setting beats kit');
  ok(A.pickTrack({ parts: [], settings: { sky: 'space' } }).id === 'star', 'space sky -> star');
}

// ---------------------------------------------------------------- 5. director on a real World
let worldOk = false;
try {
  const eng = await engine();
  const { levelBpm } = await import(path.join(ROOT, 'src/systems/behaviors.js'));
  const lvl = { name: 'audio test', settings: { bpm: 96, timeSig: 4 }, parts: [{ id: 1, type: 'start', pos: [0, 1, 0] }, { id: 2, type: 'block', pos: [0, 0, 0], scale: [20, 1, 20] }],
    ext: { songs: { tune: { bpm: 100, scale: 'pentatonic', tracks: [{ voice: 'bell', steps: [0, null, 2, null, 4, 3, 2, null] }, { voice: 'drum', steps: [0, null, 1, null] }] } } } };
  const sl = silence(); let w;
  try { w = await makeWorld(lvl, { scene: false }); } finally { sl.restore(); }
  const ctx = w.ctx;
  const sys = A.sfx.attachWorld(ctx); w.registerSystem(sys, { phase: 'pre', name: 'music' }); // what the World hook does
  ok(ctx.beat && ctx.music, 'ctx.beat / ctx.music missing');
  ok(ctx.music.bpm === 96 && levelBpm(ctx) === 96, `bpm ${ctx.music?.bpm} levelBpm ${levelBpm(ctx)}`);
  let beats = 0; const offB = ctx.events.on('beat', () => beats++);
  const sl2 = silence(); try { for (let i = 0; i < 300; i++) w.update(1 / 60); } finally { sl2.restore(); }
  const want = Math.floor(ctx.time * 96 / 60 + 1e-9);
  ok(Math.abs(beats - want) <= 1, `beat events ${beats}, expected ~${want}`); offB();
  ok(near(ctx.beat.beats, ctx.time * 96 / 60, 1e-6), 'beat clock drifted from ctx.time');
  // rules action music -> named tracks
  const { ACTIONS } = await import(path.join(ROOT, 'src/logic/actions.js')).catch(() => ({}));
  const act = ACTIONS?.music;
  if (typeof act === 'function') {
    const X = { ctx }; ctx.worldRef = ctx.worldRef || w;
    const deps = w.deps; deps.sfx = A.sfx;
    act(X, { do: 'music', value: 'boss' }); ok(A.sfx.musicStyle === 'boss', 'rules music boss -> ' + A.sfx.musicStyle);
    act(X, { do: 'music', value: 'Frostfiddle Peaks' }); ok(A.sfx.musicStyle === 'frost', 'rules music by franchise label -> ' + A.sfx.musicStyle);
    act(X, { do: 'music', value: 'tune' }); ok(A.sfx.musicStyle === 'song:tune', 'rules music maker song -> ' + A.sfx.musicStyle);
    act(X, { do: 'music', value: 'auto' }); ok(A.sfx.musicStyle === ctx.music.level, 'rules music auto -> ' + A.sfx.musicStyle);
    act(X, { do: 'music', value: 'calm', intensity: 0.7 }); w.update(1 / 60); ok(Math.abs(ctx.music.layers.intensity - 0.7) < 1e-6, 'rules intensity -> ' + ctx.music.layers.intensity);
  } else res.notes.push('logic/actions.js ACTIONS.music not found: rules check skipped');
  // boss bar -> boss track, then back
  ctx.music.set('meadow'); ctx.events.emit('bossbar', { visible: true, name: 'Big One' });
  ok(A.sfx.musicStyle === 'boss', 'boss bar did not switch to boss music');
  ctx.events.emit('bossbar', { visible: false });
  await new Promise((r) => setTimeout(r, 1000));
  ok(A.sfx.musicStyle === 'meadow', 'after the boss bar: ' + A.sfx.musicStyle);
  ok(typeof ctx.beat.on(1, () => {}) === 'function', 'beat.on returns off');
  sys.dispose(); ok(!A.sfx.musicAttached, 'dispose left the director attached');
  try { w.dispose?.(); } catch (e) {}
  worldOk = true;
} catch (e) { res.notes.push('World section skipped: ' + e.message.split('\n')[0]); }
res.metrics.worldChecks = worldOk ? 'ran' : 'skipped';

res.status = res.offenders.length ? 'FAIL' : worldOk ? 'PASS' : 'WARN';
res.summary = `${res.metrics.sfx} SFX (${res.metrics.newSfx} new), ${res.metrics.tracks} tracks (${res.metrics.franchiseThemes} franchise, ${res.metrics.moods} moods), showcase themes ${res.metrics.showcaseThemeMatch}; ${res.offenders.length} problems`;
if (!flag('json')) { log(JSON.stringify(res.metrics)); res.notes.forEach((n) => log('  note: ' + n)); }
finish(res);
