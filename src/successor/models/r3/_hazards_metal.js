import { THREE, M, paint, softBlobs, rng, css, wrapDraw } from '../worldkit.js';
// Metals of the remade hazards. One painted sky-and-ground picture with a hard bright horizon gives them a sheen that slides over
// the bevels as the camera moves; the painted texture gives each metal its own hand-made surface. Nothing else in the family shines like this.
//   steel()  bright polished blades and points     iron(c)  dark cast or forged body metal, only a dull sheen
//   brass()  warm caps, collars, rivets            enamel(c) painted metal: clean colour, crisp highlight
const envs = {};
function env(kind) {
  if (envs[kind]) return envs[kind];
  const stops = { // from straight up to straight down
    steel: [[0, '#5f86bd'], [0.2, '#a9cdf0'], [0.36, '#f4fbff'], [0.47, '#ffffff'], [0.5, '#fff4d8'], [0.515, '#4c5878'], [0.62, '#66718f'], [0.8, '#a3aec6'], [1, '#c5cde0']],
    brass: [[0, '#b98a3c'], [0.25, '#ffe08a'], [0.44, '#fffbe0'], [0.5, '#fff2b8'], [0.52, '#8a5420'], [0.68, '#b57a30'], [1, '#e8b860']],
  }[kind];
  const t = paint('hzEnv-' + kind, 256, 128, 0, (g, w, h) => {
    const q = g.createLinearGradient(0, 0, 0, h); for (const [a, c] of stops) q.addColorStop(a, c); g.fillStyle = q; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,255,255,0.75)'; for (const [x, y, l, k] of [[20, 40, 60, 5], [120, 30, 84, 7], [210, 44, 40, 4]]) { g.beginPath(); g.ellipse(x + l / 2, y, l / 2, k, 0, 0, 7); g.fill(); }
  }, { repeat: false });
  if (t) t.mapping = THREE.EquirectangularReflectionMapping; return (envs[kind] = t);
}
const own = new Map();
function metal(key, color, { tex, kind, mix, shine, spec, glow = 0, rim = 0.3 }) {
  const k = key + color; if (own.has(k)) return own.get(k);
  const m = M(color, { kind: 'gloss', tex, rim, glow, offset: 0 }).clone(); // cloned so the shared material stays as it was
  const src = M(color, { kind: 'gloss', tex, rim, glow, offset: 0 }); m.onBeforeCompile = src.onBeforeCompile; m.customProgramCacheKey = src.customProgramCacheKey; // Material.copy drops the rim
  m.envMap = env(kind); m.combine = THREE.MixOperation; m.reflectivity = mix; m.shininess = shine; m.specular.set(spec); m.userData = { ...src.userData }; own.set(k, m); return m;
}
// long soft strokes across a pale ground, in metres: tile = metres per repeat. Grain runs along U.
const brushed = () => paint('hzBrushed', 128, 128, 1, (g, w, h) => { g.fillStyle = '#eef1f7'; g.fillRect(0, 0, w, h); const R = rng(31);
  for (let i = 0; i < 26; i++) { const y = R() * h, x = R() * w, l = 50 + R() * 70, k = 2 + R() * 4; g.fillStyle = i % 2 ? 'rgba(255,255,255,0.5)' : 'rgba(92,108,156,0.13)'; wrapDraw(g, w, h, () => { g.beginPath(); g.ellipse(x, y, l / 2, k / 2, 0, 0, 7); g.fill(); }); } });
// cast metal: a few broad patches in two hues, no speckle
const cast = () => paint('hzCast', 128, 128, 1.6, (g, w, h) => { g.fillStyle = '#f0eef4'; g.fillRect(0, 0, w, h); softBlobs(g, w, h, 6, 12, 16, 34, ['#8e86b4', '#ffffff', '#c8b4b0'], 0.3); });
export const STEEL = 0xcfd9ea, IRON = 0x5a6488, BRASS = 0xffc23a;
export const steel = (c = STEEL) => metal('steel', c, { tex: brushed(), kind: 'steel', mix: 0.42, shine: 80, spec: 0x99a4b8 });
export const iron = (c = IRON) => metal('iron', c, { tex: cast(), kind: 'steel', mix: 0.12, shine: 24, spec: 0x3c4460, rim: 0.35 });
export const brass = (c = BRASS) => metal('brass', c, { tex: null, kind: 'brass', mix: 0.32, shine: 70, spec: 0x9a7a3a, glow: 0.08 });
export const enamel = (c) => metal('enamel', c, { tex: null, kind: 'steel', mix: 0.05, shine: 90, spec: 0x777777, glow: 0.08 });
export { css };
