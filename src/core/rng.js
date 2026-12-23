// Stream 0B owns. Seeded, forkable PRNG for deterministic play (PLAN3 3.1/3.3/6 replay). Pure, no deps.
//   const rng = createRng(seed)   seed: number | string (strings are hashed)
//   rng()            -> float in [0, 1)
//   rng.int(n)       -> integer in [0, n)
//   rng.range(a, b)  -> float in [a, b)
//   rng.chance(p)    -> boolean (true with probability p)
//   rng.pick(arr)    -> random element (undefined for empty arrays)
//   rng.fork(key)    -> independent child stream seeded from (seed, key); same key => same sequence, regardless of how many
//                       numbers the parent drew. Use one fork per entity (e.g. ctx.rng.fork(part.$pid || part.id)) so adding a
//                       part to a level does not reshuffle every other part's randomness.
//   rng.seed         -> the numeric seed (read-only use)
//   rng.reset()      -> rewind to the start of the sequence
// World: ctx.rng = createRng(level.settings.seed ?? hashSeed(level.name)), recreated on restart (same sequence every run).
export function hashSeed(v) {
  if (typeof v === 'number' && Number.isFinite(v)) return v >>> 0;
  const s = String(v ?? ''); let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return h >>> 0;
}
export function createRng(seed = 1) {
  const s0 = hashSeed(seed); let a = s0 || 0x9e3779b9;
  const rng = () => { // mulberry32
    a = (a + 0x6d2b79f5) | 0; let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  rng.seed = s0;
  rng.int = (n) => Math.floor(rng() * Math.max(0, n | 0));
  rng.range = (lo = 0, hi = 1) => lo + rng() * (hi - lo);
  rng.chance = (p = 0.5) => rng() < p;
  rng.pick = (arr) => (arr && arr.length ? arr[Math.floor(rng() * arr.length)] : undefined);
  rng.fork = (key) => createRng(hashSeed(s0 + ':' + String(key ?? '')));
  rng.reset = () => { a = s0 || 0x9e3779b9; };
  rng.state = () => a; rng.setState = (v) => { a = v | 0; };
  return rng;
}
