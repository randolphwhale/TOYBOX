// Lad's hair, one head of hair for the game and the gallery. It is modelled all the way over the skull, so nothing is missing under a hat.
//   hairParts(lock) -> [{ part, geo }]   in the head's own space (centre of the head at 0, face toward +Z)
// part: 'loose' or 'pressed' is the whole head of hair (crown, sideburns and the back, which ends at the nape in three broad overlapping
//   lobes): show 'loose' on a bare head and 'pressed' under any hat, never both. 'fringe' goes when the hat covers the forehead, 'top' under any hat.
import * as THREE from 'three';
const V3 = (x, y, z) => new THREE.Vector3(x, y, z), RAD = Math.PI / 180;
const R = [0.4, 0.37, 0.37]; // the head: the same radii, jaw and cheeks as headGeo in ladkit.js
export const onHead = (a, y, out) => { // a = degrees round the head from the nape, + toward his left; y = height; out = 1 on the skin
  const n = Math.max(-0.999, Math.min(0.999, y / R[1])), s = Math.sqrt(1 - n * n), ux = Math.sin(a * RAD) * s, uz = -Math.cos(a * RAD) * s, lo = Math.max(0, -n);
  const x = ux * (1 - 0.02 * lo * lo) + Math.sign(ux) * 0.06 * Math.exp(-(((n + 0.36) / 0.26) ** 2)) * Math.min(1, Math.abs(ux) * 1.6);
  return V3(x * R[0] * out, y * (n > 0 ? out : 1), uz * R[2] * out);
};
// The hem: [degrees from the nape, height, how far the lobe's edge stands off]. Two entries at one angle are the step where one lobe lies over the next.
const FRONT = [[93, 0.09], [100, 0.055], [105, -0.01], [110, -0.035], [115, -0.01], [121, 0.075], [130, 0.17], [141, 0.205], [153, 0.225], [166, 0.231]];
const HEM = [
  [-180, 0.232], ...FRONT.map(([a, y]) => [-a, y]).reverse(), [-83, 0.07], [-74, 0], [-66, -0.085], [-58, -0.17], [-50, -0.235], [-41, -0.277], [-32, -0.292], [-24, -0.286, 0.02], [-18, -0.264, 0.05], [-14, -0.215, 0.07],
  [-14, -0.226, -0.025], [-8, -0.246], [1, -0.263], [10, -0.262], [18, -0.242], [25, -0.212, -0.025],
  [25, -0.2, 0.07], [28, -0.244, 0.05], [34, -0.27, 0.015], [41, -0.268], [48, -0.246], [54, -0.205], [61, -0.14], [68, -0.065], [75, 0.01], [83, 0.07], ...FRONT, [180, 0.232],
];
// rows from the crown to the hem: [how far down, how far out]. Loose hair stands off the skull; pressed hair lies flat as far down as a hat reaches.
const LOOSE = [[0.17, 1.075], [0.35, 1.09], [0.53, 1.095], [0.7, 1.1], [0.85, 1.105], [0.96, 1.085], [1, 0.995]];
function shell(pressed) {
  const pos = [], idx = [], W = LOOSE.length;
  pos.push(0, R[1] * (pressed ? 1.03 : 1.07), 0);
  const column = ([a, y, lift = 0]) => { for (const [t, out] of LOOSE) {
    const h = R[1] * Math.cos(t * Math.acos(y / R[1])), k = Math.min(1, Math.max(0, (t - 0.79) / 0.14)), flat = pressed ? Math.min(1, Math.max(0, (h + 0.03) / 0.08)) : 0;
    const p = onHead(a, h, (out + lift * k) * (1 - flat) + Math.min(out, 1.032) * flat); pos.push(p.x, p.y, p.z);
  } };
  const strip = (a, b, top) => { if (top) idx.push(0, b, a); for (let j = 0; j < W - 1; j++) idx.push(a + j, b + j, b + j + 1, a + j, b + j + 1, a + j + 1); };
  let prev = 0;
  HEM.forEach((h, i) => {
    const at = pos.length / 3; column(h);
    if (i && HEM[i - 1][0] === h[0]) { const e = pos.length / 3; column(HEM[i - 1]); column(h); strip(e, e + W, false); } // the step has its own corners, so that its edge stays crisp
    else if (i) strip(prev, at, true);
    prev = at;
  });
  // the lobes that stand off his neck get an underside, from their edge in to the skin: from low down you would look up into them. Its corners are its own, so the edge stays crisp
  HEM.forEach(([a, y, lift = 0], i) => {
    const [a0, y0, lift0 = 0] = HEM[i - 1] || []; if (a0 === undefined || a0 === a || (lift <= 0 && lift0 <= 0)) return;
    const at = pos.length / 3; for (const [q, h, out] of [[a0, y0, 0.995 + lift0], [a0, y0, 0.96], [a, y, 0.995 + lift], [a, y, 0.96]]) { const p = onHead(q, h, out); pos.push(p.x, p.y, p.z); }
    idx.push(at, at + 2, at + 3, at, at + 3, at + 1);
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.setIndex(idx); g.computeVertexNormals();
  // the first and last columns meet at the forehead: share their normals so that no seam shows
  const n = g.attributes.normal, last = prev; for (let j = 0; j < W; j++) { const s = V3().fromBufferAttribute(n, 1 + j).add(V3().fromBufferAttribute(n, last + j)).normalize(); n.setXYZ(1 + j, s.x, s.y, s.z); n.setXYZ(last + j, s.x, s.y, s.z); }
  return g;
}
// The locks of the fringe stand off his forehead. This fills the space behind them down to the skin, so that nothing shows through from below or from
// the side. It keeps just behind their lower edges, so from the front the fringe looks the same. [x, their lower edge, how far forward they are there, 1 where a hat's brim comes down over the gap: there the fill stays low, under the brim]
const BEHIND = [
  [-0.285, 0.15, 0.275], [-0.26, 0.141, 0.303], [-0.23, 0.146, 0.322], [-0.2, 0.159, 0.336], [-0.17, 0.174, 0.345], [-0.14, 0.174, 0.366], [-0.1, 0.173, 0.376], [-0.05, 0.173, 0.383],
  [0, 0.182, 0.388, 1], [0.05, 0.188, 0.388, 1], [0.1, 0.189, 0.384, 1], [0.15, 0.187, 0.372, 1], [0.18, 0.185, 0.362, 1], [0.2, 0.181, 0.353, 1], [0.22, 0.177, 0.34, 1], [0.24, 0.17, 0.322, 1], [0.265, 0.165, 0.266], [0.295, 0.165, 0.235],
];
function behindFringe() {
  const pos = [], idx = [], W = 5, skin = (x, y) => R[2] * Math.sqrt(Math.max(0.02, 1 - (x / R[0]) ** 2 - (y / R[1]) ** 2));
  const column = (x, y, z, low = 0) => { // from the skin forward to the locks' lower edge, then up behind them and back into the hair
    for (const [dy, k] of [[low ? 0.02 : 0.045, -0.04], [0.014, 1], [0.04, 0.88], [0.08, 0.6], [0.12, -0.1]]) { const w = R[0] * Math.sqrt(0.88 - ((y + dy) / R[1]) ** 2), u = Math.max(-w, Math.min(w, x)), s = skin(u, y + dy); pos.push(u, y + dy, s + (Math.max(z, s + 0.004) - s) * k - (k < 0 ? 0.012 : 0)); }
  };
  const [first, last] = [BEHIND[0], BEHIND[BEHIND.length - 1]];
  for (const [x, y, z, low] of [[first[0] - 0.004, first[1] + 0.03, 0], ...BEHIND, [last[0] + 0.004, last[1] + 0.03, 0]]) column(x, y, z, low);
  for (let i = 0; i < pos.length / 3 / W - 1; i++) for (let j = 0; j < W - 1; j++) { const a = i * W + j, b = a + W; idx.push(a, b, b + 1, a, b + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
export function hairParts(lock) { // lock(points, width, thickness) comes from the caller, which has its own level of detail
  const L = (part, w, th, ...p) => ({ part, geo: lock(p.map((c) => V3(...c)), w, th) });
  return [{ part: 'loose', geo: shell(false) }, { part: 'pressed', geo: shell(true) },
    // a fringe swept across from his left
    L('fringe', 0.12, 0.05, [0.17, 0.33, 0.19], [0.06, 0.275, 0.33], [-0.14, 0.17, 0.375]),
    L('fringe', 0.1, 0.045, [0.05, 0.345, 0.19], [-0.12, 0.27, 0.315], [-0.285, 0.13, 0.3]),
    L('fringe', 0.09, 0.045, [0.14, 0.34, 0.17], [0.235, 0.265, 0.265], [0.305, 0.13, 0.275]),
    { part: 'fringe', geo: behindFringe() },
    // a small tuft at the crown, falling the same way as the fringe
    L('top', 0.105, 0.07, [0.09, 0.32, 0.07], [0.045, 0.425, -0.02], [-0.07, 0.47, -0.17]),
  ];
}
