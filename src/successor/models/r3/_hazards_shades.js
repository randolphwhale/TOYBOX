// A copy of shadeOf from src/gfx/paletteShades.js: the gallery does not carry that file. Import the original again when the hazards go into the game.
import * as THREE from 'three';
const isHex = (k) => /^[0-9a-f]{6}$/.test(k);
const norm = (h) => { const s = typeof h === 'number' ? h.toString(16).padStart(6, '0') : String(h || '').replace('#', '').toLowerCase(); return isHex(s) ? s : null; };

// ---- OKLab
export function lab(hex) {
  const c = new THREE.Color(hex), f = Math.cbrt;
  const l = f(0.4122214708 * c.r + 0.5363325363 * c.g + 0.0514459929 * c.b), m = f(0.2119034982 * c.r + 0.6806995451 * c.g + 0.1073969566 * c.b), s = f(0.0883024619 * c.r + 0.2817188376 * c.g + 0.6299787005 * c.b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
function fromLab([L, a, b]) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const cl = (x) => Math.min(1, Math.max(0, x));
  return '#' + new THREE.Color(cl(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s), cl(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s), cl(-0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s)).getHexString();
}
// The step from a design colour to a maker's colour (both '#rrggbb'). Null when nothing changes.
export function paletteShift(designHex, pickedHex) {
  if (!/^#[0-9a-f]{6}$/i.test(pickedHex || '') || pickedHex.toLowerCase() === designHex.toLowerCase()) return null;
  const a = lab(designHex), b = lab(pickedHex), d = a[1] * a[1] + a[2] * a[2] || 1e-6;
  let x = (b[1] * a[1] + b[2] * a[2]) / d, y = (b[2] * a[1] - b[1] * a[2]) / d; const k = Math.hypot(x, y); if (k > 1.3) { x *= 1.3 / k; y *= 1.3 / k; }
  return { from: a, to: b, turn: [x, y, Math.min(1.15, Math.max(0.45, b[0] / a[0]))], key: designHex + pickedHex.toLowerCase(), picked: pickedHex, design: designHex };
}
// one colour moved by such a step: the same sum terrainMaterial.js does per pixel
export function shiftColour(hex, s) {
  if (!s) return hex;
  const c = lab(hex), x = c[1] - s.from[1], y = c[2] - s.from[2];
  return fromLab([s.to[0] + (c[0] - s.from[0]) * s.turn[2], s.to[1] + x * s.turn[0] - y * s.turn[1], s.to[2] + x * s.turn[1] + y * s.turn[0]]);
}
// for models that paint their own textures or vertex colours: `hex` as it looks now, as a shade of `design` when the maker picked `picked`
export const shadeOf = (hex, design, picked) => shiftColour('#' + norm(hex), paletteShift('#' + norm(design), picked));
