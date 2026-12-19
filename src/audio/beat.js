// W3-11 Beat Clock (docs/design/mech_modes.md 11.1). One per play World: ctx.beat. Pure function of game time (ctx.time),
// so beat-synced parts (beat blocks, rhythm enemies, sequencers, `sync:'beat'` clockwork) are deterministic and replay-safe;
// the music engine phase-locks to it (musicEngine.lock), never the other way round.
//
//   ctx.beat = createBeatClock(ctx, { bpm = 120, sig = 4, swing = 0 })
//     .bpm (60..200)  .sig (3 | 4)  .swing (0..0.5)
//     .beats   float beats since time 0          .beat  whole beat inside the bar (0..sig-1)
//     .bar     whole bars                       .phase 0..1 inside the current beat
//     .n       whole beats since time 0
//     .at(t) -> beats at game time t             .timeOf(beats) -> game time of a beat position
//     .quantize(t = ctx.time, div = 1) -> the first game time >= t on the div-beat grid (div 0.5 = eighths, sig = bars)
//     .timeTo(div = 1) -> seconds until the next div-beat boundary
//     .on(div, fn) -> off()   fn({n, beat, bar, div, time}) each time the clock crosses a multiple of div beats
//     .setBpm(b) (re-anchors so the beat never jumps), .setSig(3|4), .setSwing(s)
//     .update(h) is driven by World as a system (or by the music director); it fires on() listeners and emits
//       ctx.events 'beat' {n, beat, bar, time} on every whole beat (and 'bar' {bar, time} on the downbeat).
//   Headless-safe: no audio needed.
export function createBeatClock(ctx, o = {}) {
  const clampBpm = (b) => { b = +b; return Number.isFinite(b) && b > 0 ? Math.max(60, Math.min(200, b)) : 120; };
  let bpm = clampBpm(o.bpm), sig = +o.sig === 3 ? 3 : 4, swing = Math.max(0, Math.min(0.5, +o.swing || 0));
  let anchorT = 0, anchorB = 0; // beats(t) = anchorB + (t - anchorT) * bpm / 60
  const subs = []; let lastBeats = null;
  const T = () => (ctx && Number.isFinite(ctx.time) ? ctx.time : 0);
  const at = (t) => anchorB + (t - anchorT) * bpm / 60;
  const clock = {
    get bpm() { return bpm; }, get sig() { return sig; }, get swing() { return swing; },
    get beats() { return at(T()); },
    get n() { return Math.floor(at(T()) + 1e-9); },
    get beat() { return ((Math.floor(at(T()) + 1e-9) % sig) + sig) % sig; },
    get bar() { return Math.floor((at(T()) + 1e-9) / sig); },
    get phase() { const b = at(T()); return b - Math.floor(b); },
    at, beatsAt: () => at(T()),
    timeOf(b) { return anchorT + (b - anchorB) * 60 / bpm; },
    quantize(t = T(), div = 1) { div = div > 0 ? div : 1; const b = at(t); const q = Math.ceil(b / div - 1e-9) * div; return clock.timeOf(q); },
    timeTo(div = 1) { return Math.max(0, clock.quantize(T(), div) - T()); },
    on(div, fn) {
      if (typeof fn !== 'function') return () => {};
      const s = { div: Math.max(1 / 16, +div || 1), fn }; subs.push(s);
      return () => { const i = subs.indexOf(s); if (i >= 0) subs.splice(i, 1); };
    },
    setBpm(b) { const t = T(); anchorB = at(t); anchorT = t; bpm = clampBpm(b); try { clock.onBpm?.(bpm); } catch (e) {} return bpm; },
    setSig(s) { sig = +s === 3 ? 3 : 4; return sig; },
    setSwing(s) { swing = Math.max(0, Math.min(0.5, +s || 0)); return swing; },
    update() {
      const t = T(), b = at(t);
      if (lastBeats == null || b < lastBeats - 1e-6 || b - lastBeats > 64) { lastBeats = b; return; } // first tick / restart / big jump
      const prev = lastBeats; lastBeats = b;
      const n0 = Math.floor(prev + 1e-9), n1 = Math.floor(b + 1e-9);
      if (n1 > n0) {
        const ev = ctx?.events;
        for (let n = n0 + 1; n <= n1; n++) {
          const beat = ((n % sig) + sig) % sig, bar = Math.floor(n / sig), time = clock.timeOf(n);
          try { ev?.emit?.('beat', { n, beat, bar, time }); if (beat === 0) ev?.emit?.('bar', { bar, time }); } catch (e) {}
        }
      }
      for (const s of subs.slice()) {
        const a = Math.floor(prev / s.div + 1e-9), z = Math.floor(b / s.div + 1e-9);
        for (let k = a + 1; k <= z && k - a <= 8; k++) {
          const nb = k * s.div; const n = Math.floor(nb + 1e-9);
          try { s.fn({ n: k, beat: ((n % sig) + sig) % sig, bar: Math.floor(n / sig), div: s.div, time: clock.timeOf(nb) }); } catch (e) { console.error('[beat.on]', e); }
        }
      }
    },
    dispose() { subs.length = 0; },
  };
  return clock;
}
