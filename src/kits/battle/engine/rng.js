// Deterministic RNG. createRng mirrors src/core/rng.js (mulberry32) so the engine stays import-free of the game core;
// battle state keeps its own uint32 stream in state.rng so a state is a plain, serialisable value.
export function hashSeed(v) {
  if (typeof v === 'number' && Number.isFinite(v)) return v >>> 0;
  const s = String(v ?? ''); let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return h >>> 0;
}
export function createRng(seed = 1) {
  const st = { a: hashSeed(seed) || 0x9e3779b9 };
  const rng = () => next(st);
  rng.int = (n) => Math.floor(rng() * Math.max(0, n | 0));
  rng.chance = (p = 0.5) => rng() < p;
  rng.pick = (arr) => (arr && arr.length ? arr[Math.floor(rng() * arr.length)] : undefined);
  return rng;
}
function next(st) {
  st.a = (st.a + 0x6d2b79f5) | 0; let t = st.a;
  t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
// state-backed stream: s.rng is the uint32 state
export function rnd(s) {
  const st = { a: s.rng | 0 }; const v = next(st); s.rng = st.a; return v;
}
export const rint = (s, n) => Math.floor(rnd(s) * n);
export const roll = (s, pct) => rnd(s) * 100 < pct;
