// The Wooden Sword's shape and painted texture, without anything of the gallery's. pieces/gear_base_wooden_sword.js shows it;
// src/gfx/itemModels.js puts it in the game. Origin in the middle of the fist, blade along +Y, broad face toward +Z.
import * as K from '../kit.js';
const { V3, TAU, THREE, mix, sstep } = K;

export const TIP = [0, 0.995, 0], BASE = [0, 0.33, 0];
export const COLOURS = { blade: '#eac891', guard: '#8f5730', grip: '#a34d41' };

// ---------- the painted texture: three upright strips, all with the grain running up the picture
const S = 128, Y0 = 0.19, YH = 0.82; // the blade's strip covers y 0.19 to 1.01
const STRIP = { blade: [28, 280], guard: [76, 0], leather: [111, 0] }; // centre in pixels; blade also has pixels per metre across
// a soft-edged stroke: a few see-through strokes on top of each other, thin at both ends
function grain(g, x, y0, y1, w, color, a, bend = 0) {
  for (let k = 3; k >= 1; k--) {
    const h = w * k / 3 / 2, m = (y0 + y1) / 2, l = (y1 - y0) * (0.8 + 0.2 * k / 3) / 2;
    K.poly(g, [[x, m - l], [x + bend + h * 2, m, x, m + l], [x + bend - h * 2, m, x, m - l]], K.hex(color, a / 3));
  }
}
// `dye(part, colour)` turns each colour into the maker's shade of it
export function paintSword(g, dye = (part, c) => c) {
  const blade = (c) => dye('blade', c), guard = (c) => dye('guard', c), grip = (c) => dye('grip', c);
  const strip = (x0, x1, fn) => { g.save(); g.beginPath(); g.rect(x0, 0, x1 - x0, S); g.clip(); fn(); g.restore(); };
  const across = (x0, x1, stops) => { const q = g.createLinearGradient(x0, 0, x1, 0); for (const [t, c] of stops) q.addColorStop(t, c); g.fillStyle = q; g.fillRect(x0, 0, x1 - x0, S); };
  const down = (x0, x1, y0, y1, color, a) => { const q = g.createLinearGradient(0, y0, 0, y1); q.addColorStop(0, K.hex(color, 0)); q.addColorStop(1, K.hex(color, a)); g.fillStyle = q; g.fillRect(x0, Math.min(y0, y1), x1 - x0, Math.abs(y1 - y0)); };
  strip(0, 56, () => { // blade: the half right of the ridge is a shade deeper; edges are worn lighter
    g.fillStyle = blade(COLOURS.blade); g.fillRect(0, 0, 56, S); g.fillStyle = K.hex(blade('#b0723a'), 0.26); g.fillRect(28, 0, 28, S);
    grain(g, 14, 20, 122, 8, blade('#c08a4c'), 0.36, 3); grain(g, 20, -30, 60, 6, blade('#fff2cc'), 0.5, -2);
    grain(g, 41, 36, 150, 8, blade('#a86c34'), 0.34, -3); grain(g, 36, -30, 66, 6, blade('#ffe8bc'), 0.4, 2);
    K.line(g, [[26.6, 0], [26.6, S]], K.hex(blade('#fff6da'), 0.55), 2.2); K.line(g, [[29.4, 0], [29.4, S]], K.hex(blade('#8f5626'), 0.3), 1.8);
    across(0, 10, [[0, K.hex(blade('#fff0cc'), 0.6)], [0.45, K.hex(blade('#fff0cc'), 0.55)], [1, K.hex(blade('#fff0cc'), 0)]]); across(46, 56, [[0, K.hex(blade('#fff0cc'), 0)], [0.55, K.hex(blade('#fff0cc'), 0.4)], [1, K.hex(blade('#fff0cc'), 0.4)]]);
    down(0, 56, 96, 122, blade('#8a4a20'), 0.55); // soft shade where the blade meets the guard
  });
  strip(56, 96, () => { // guard and pommel
    g.fillStyle = guard(COLOURS.guard); g.fillRect(56, 0, 40, S);
    grain(g, 67, 0, 90, 8, guard('#5c2f18'), 0.6, 2); grain(g, 84, 44, 140, 8, guard('#5c2f18'), 0.6, -2);
    grain(g, 73, 56, 130, 6, guard('#cf9058'), 0.6, 1); grain(g, 80, -10, 62, 6, guard('#cf9058'), 0.6, -1);
  });
  strip(96, S, () => { g.fillStyle = grip(COLOURS.grip); g.fillRect(96, 0, 32, S); down(96, S, 30, 0, grip('#4c1a18'), 0.5); down(96, S, 98, S, grip('#4c1a18'), 0.45); });
}

// ---------- shapes
const setUV = (g, fn) => { const p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) { const [x, y] = fn(p.getX(i), p.getY(i), p.getZ(i), i); uv.setXY(i, x / S, y); } return g; };
// one half of the blade, from the front ridge round the edge to the back ridge. The halves are separate, so the ridge stays crisp
function halfBlade(side) {
  const R = [[0.2, 0.086, 0.05], [0.775, 0.082, 0.045], [0.84, 0.071, 0.041], [0.905, 0.049, 0.033], [0.965, 0.021, 0.019], [0.988, 0.008, 0.009], [0.995, 0, 0]], C = [[0, 1], [0.76, 0.5], [0.94, 0.3], [1, 0], [0.94, -0.3], [0.76, -0.5], [0, -1]], n = C.length, pos = [], idx = [];
  for (const [y, w, d] of R) for (const [x, z] of C) pos.push(side * x * w, y, z * d);
  for (let j = 0; j < R.length - 1; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i, b = a + 1, c = a + n, d = c + 1; idx.push(a, b, d); if (j < R.length - 1) idx.push(a, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.setIndex(idx); if (side < 0) K.flip(g);
  const [cx, k] = STRIP.blade; g.computeVertexNormals(); setUV(g, (x, y) => [cx + x * k, (y - Y0) / YH]); return K.weld(g);
}
// around a round part, front half left to right and back half right to left, so there is no seam
const wrapX = (a, cx, half) => cx + Math.sin(a) * half;
function guardGeo() {
  const N = 10, V = [-1, -0.94, -0.72, -0.26, 0.26, 0.72, 0.94, 1], mid = (t) => V3(t * 0.205, 0.224 + 0.05 * t * t, 0), last = V.length - 1;
  const g = K.skinGrid(N, last, (u, v) => {
    const t = V[Math.round(v * last)], q = Math.abs(t), end = q === 1 ? 0.5 : q > 0.9 ? 0.86 : 1, r = mix(0.07, 0.042, sstep(0.05, 0.9, q)) * end, c = mid(t), T = V3(0.205, 0.1 * t, 0).normalize(), a = u * TAU;
    return c.addScaledVector(V3(-T.y, T.x, 0), Math.cos(a) * r).add(V3(0, 0, Math.sin(a) * r * 1.22));
  }, { capA: true, capB: true });
  const p = g.attributes.position; return setUV(g, (x, y, z) => { const t = x / 0.205, up = (y - 0.224 - 0.05 * t * t) / 0.07; return [STRIP.guard[0] + up * 15, 0.5 + x * 1.22]; });
}
const gripGeo = () => setUV(K.lathe([[0.042, -0.17], [0.055, -0.08], [0.055, 0.05], [0.047, 0.2]], { seg: 10, smoothing: 1 }), (x, y, z) => [wrapX(Math.atan2(x, z), STRIP.leather[0], 12), (y + 0.19) / 0.4]);
const pommelGeo = () => setUV(K.lathe([[0, -0.274], [0.042, -0.262], [0.068, -0.226], [0.068, -0.19], [0.047, -0.158], [0.03, -0.15]], { seg: 10, smoothing: 1 }), (x, y, z) => [wrapX(Math.atan2(x, z), STRIP.guard[0], 13), 0.62 + (y + 0.21) * 1.22]);
export const LOOK = { finish: 'matte', spec: 0.02 };
export const swordGeo = () => K.merge([halfBlade(1), halfBlade(-1), guardGeo(), gripGeo(), pommelGeo()]);
