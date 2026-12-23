// Bush: five plump clumps of fat curled leaves. Nodes: low0, low1 (the skirts) and crown, each with its pivot at the ground.
import { Model, V3, M, TAU, rng } from '../worldkit.js';
import { Leaves, clump, onClump, inside, leafMat, blossom, berries } from './_bush.js';

const build = (opts = {}) => {
  const seed = opts.seed ?? 1, deco = opts.deco ?? 'flowers', R = rng(seed * 131 + 7), j = (k) => (R() - 0.5) * k, flip = R() < 0.5 && seed !== 1 ? -1 : 1, turn = seed === 1 ? 0 : j(1.6);
  const Q = [ // centre, axis, radius, height; which node it sways with
    { c: V3(-0.03, 0.52, -0.06), n: V3(0.06 + j(0.2), 1, 0.05), r: 0.43, h: 0.41, g: 2 },
    { c: V3(0.38, 0.27, 0.12), n: V3(0.35, 1, 0.2), r: 0.32 + j(0.04), h: 0.34 + j(0.07), g: 0 },
    { c: V3(-0.38, 0.31, 0.1), n: V3(-0.35, 1, 0.15), r: 0.33 + j(0.04), h: 0.36 + j(0.07), g: 1 },
    { c: V3(0.0, 0.2, 0.42), n: V3(0, 1, 0.45), r: 0.3 + j(0.03), h: 0.28 + j(0.05), g: 0 },
    { c: V3(0.1, 0.27, -0.38), n: V3(0.1, 1, -0.4), r: 0.34 + j(0.03), h: 0.34 + j(0.06), g: 1 },
  ];
  for (const q of Q) for (const v of [q.c, q.n]) { v.x *= flip; v.applyAxisAngle(V3(0, 1, 0), turn); }
  const m = new Model(), foliage = leafMat(), toy = M(0xffffff, { kind: 'gloss', reflect: 0.03 }), nodes = ['low0', 'low1', 'crown'].map((n) => m.node(n)), bags = nodes.map(() => new Leaves());
  Q.forEach((q, i) => clump(bags[q.g], q, { L: 0.29, W: 0.28, reach: i ? 1.95 : 1.9, others: Q.filter((o) => o !== q), top: 1.02, R, droop: 0.3, dense: 1.2 }));
  bags.forEach((b, i) => m.add(b.geo(), foliage, { in: nodes[i] }));
  // ornaments: spread over the outside, never two close together
  if (deco !== 'plain') {
    const want = deco === 'berries' ? 7 : 6, got = []; let tries = 0;
    while (got.length < want && tries++ < 500) {
      const i = got.length % Q.length, q = Q[i], o = onClump(q, 0.35 + R() * 0.95, R() * TAU, 0.05);
      if (o.p.y < 0.24 || o.N.y < 0.05 || Q.some((x) => x !== q && inside(x, o.p, 1.16)) || got.some((g) => g.distanceTo(o.p) < 0.36 - tries * 0.0003)) continue;
      got.push(o.p); const N = o.N.clone().add(V3(0, 0.25, 0.1)).normalize(), k = 0.95 + R() * 0.3;
      if (deco === 'berries') berries(m, toy, nodes[q.g], o.p, N, k, 0xff3b46, R() * 6); else blossom(m, toy, nodes[q.g], o.p, N, k * 0.95, got.length % 3 === 2 ? 0xfffaf0 : 0xff8fc0, 0xffd02c, R() * 6);
    }
  }
  return m.done({ ao: 0.36 });
};

// A lazy breeze, and a quick shiver running through the leaves every four seconds.
export function rustle(group, t, names, k = 1) {
  const q = t % 4, burst = q < 1 ? Math.sin(q * Math.PI) ** 2 : 0;
  names.forEach((n, i) => { const o = group.getObjectByName(n); if (!o) return; const s = Math.sin(t * TAU / 4 + i * 1.9), f = Math.sin(q * TAU * 5 + i * 2.1) * burst;
    o.rotation.set((0.016 * Math.sin(t * TAU / 4 + i * 2.4 + 1) + 0.02 * f) * k, 0, (0.022 * s - 0.028 * f) * k); o.scale.set(1 + (0.008 * s + 0.012 * f) * k, 1 - (0.012 * s + 0.02 * f) * k, 1 + (0.008 * s + 0.012 * f) * k); });
}

export default {
  id: 'bush', label: 'Bush', family: 'Scenery', size: [1.6, 1.1, 1.6], build,
  animate: (group, t) => rustle(group, t, ['low0', 'low1', 'crown']),
  variants: [{ label: 'With flowers', opts: { deco: 'flowers' } }, { label: 'With berries', opts: { deco: 'berries' } }, { label: 'Plain', opts: { deco: 'plain' } }, { label: 'Flowers, another shape', opts: { deco: 'flowers', seed: 4 } }, { label: 'Berries, another shape', opts: { deco: 'berries', seed: 7 } }],
  hitbox: [
    { type: 'cylinder', size: [0.68, 0.5], pos: [0, 0, 0], note: 'solid, soft leaves push you back' },
    { type: 'sphere', size: [0.52], pos: [0, 0.5, -0.04], bouncy: true, note: 'springy crown: a small bounce when you land on it' },
  ],
  notes: 'A plump little bush built from five round clumps, each covered in fat curled leaves that go from cool green at the bottom to sunny lime on top. It comes with pink and white blossoms, with red berries, or plain, and a seed number gives each one a different shape. It sways and shivers in the breeze; the body is solid now and the top gives a small bounce.',
};
