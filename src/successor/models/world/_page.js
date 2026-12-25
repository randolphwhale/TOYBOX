// The loose page of a readable book lifts now and then, so players can tell there is something to read. No imports, so play code can use it.
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export function liftPage(page, t) {
  const k = ((t % 3.2) + 3.2) % 3.2, after = Math.max(0, k - 1.7);
  page.rotation.z = 0.75 * sstep(0.2, 0.9, k) * (1 - sstep(1.1, 1.7, k)) + 0.1 * Math.sin(after * 9) * Math.max(0, 1 - after / 0.35);
}
