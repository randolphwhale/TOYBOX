// S4 Editor & scale owns (Phase S0 baseline by the integrator). Franchise visual identity helpers.
// const F = fkit(kit, 'star')  -> {
//   id, pal,                         palette: common keys base, dark, light, accent, glow, trim, metal, + franchise extras (see PALETTES)
//   m(name | hex, opts?)             cached toon material (kit.mat) for a palette key or a colour; 'glow' keys get emissive
//   panel(w, h, d, name='base', r)   rounded box mesh (bottom-centre origin) in a palette colour
//   trim(w, h=0.08, d=0.08, name='trim')  thin bar mesh (bottom-centre) for edges / bands
//   glowStrip(len, name='glow', t=0.06)   emissive bar along X (bottom-centre), shadowless
//   eyes(style='round')              Group of 2 eyes centred at origin facing +Z; styles: round, angry, visor, slit, button, glow
//   rigBase(h=1)                     enemy rig {root, base, spin, inner} (enemies_models.makeRig); add meshes to rig.inner, return rig.root
// }
// Materials come from kit.mat's global cache: never mutate them (clone for flashes). Nothing here runs at import time.
import { getFranchise } from '../../core/constants.js';
import { makeRig, bigEyes } from '../../parts/enemies_models.js';

export const PALETTES = {
  meadow: { base: 0x6cd24a, dark: 0x4fae35, light: 0xf4f8ff, accent: 0xffd23f, glow: 0xfff6a0, trim: 0xc98a4b, metal: 0x9aa6b5, dirt: 0xc98a4b, leaf: 0x3fbf4f },
  star: { base: 0xf2f5fa, dark: 0x1f2a5c, light: 0xffffff, accent: 0xff8a1f, glow: 0x39e6ff, trim: 0xff8a1f, metal: 0x8d9ab0, navy: 0x1f2a5c, hull: 0xe6ebf3, rock: 0x9a96a8, dust: 0xcfc9d8 },
  realm: { base: 0xd9c9a3, dark: 0x6b5a48, light: 0xf2e6c8, accent: 0x6b3fa0, glow: 0xff7a2a, trim: 0x2f7a3a, metal: 0xa7aab5, stone: 0xbfb49a, purple: 0x6b3fa0, green: 0x2f7a3a, ember: 0xff7a2a, wood: 0x8a5a2e },
  tide: { base: 0x1fa6a8, dark: 0x0d5f73, light: 0xe8dcc2, accent: 0xff7f6e, glow: 0x7ff5e8, trim: 0xc9a43a, metal: 0xc9a43a, sea: 0x1fa6a8, coral: 0xff7f6e, wood: 0xd8c9a8, brass: 0xc9a43a, sand: 0xf2d98d },
  gulch: { base: 0xe2b27a, dark: 0x7a3a22, light: 0xf5ead8, accent: 0xb5482a, glow: 0xffcf6e, trim: 0xd9a53a, metal: 0xd9a53a, rust: 0xb5482a, sandstone: 0xe2b27a, brass: 0xd9a53a, steam: 0xf5f5f0, wood: 0x8a5a2e },
  gloom: { base: 0x4a2d7a, dark: 0x241638, light: 0xe8e0d0, accent: 0xff8c1a, glow: 0x8cff6a, trim: 0xe8e0d0, metal: 0x5d5670, violet: 0x4a2d7a, pumpkin: 0xff8c1a, bone: 0xe8e0d0, slime: 0x8cff6a, wood: 0x5a4038 },
  fern: { base: 0x2f8f3a, dark: 0x1d5a26, light: 0xf0e8d6, accent: 0xd9692b, glow: 0xff6a1a, trim: 0xf0e8d6, metal: 0x8a8070, jungle: 0x2f8f3a, clay: 0xd9692b, bone: 0xf0e8d6, lava: 0xff5a1f, stone: 0xa89a80, amber: 0xffb02e },
  volt: { base: 0x2a2a36, dark: 0x16161e, light: 0xd8dce8, accent: 0xff2fa8, glow: 0x2ff3ff, trim: 0xe8ff3a, metal: 0x5a5f70, asphalt: 0x2a2a36, magenta: 0xff2fa8, cyan: 0x2ff3ff, acid: 0xe8ff3a },
  champ: { base: 0x3aa64a, dark: 0x1f6b2c, light: 0xffffff, accent: 0xe0453a, glow: 0xffe066, trim: 0xffc61a, metal: 0xc0c8d4, turf: 0x3aa64a, track: 0xe0453a, chalk: 0xffffff, gold: 0xffc61a, foam: 0x4d8dff },
  // W5: the wave-4 worlds (their models.js still patch these in locally; identical values, harmless)
  crumb: { base: 0xf7d774, dark: 0x9e1f33, light: 0xf7f4ee, accent: 0xd8344a, glow: 0xffb347, trim: 0x8fe3c4, metal: 0xc3cad4, butter: 0xf7d774, jam: 0xd8344a, mint: 0x8fe3c4, porcelain: 0xf7f4ee, cookie: 0xd9a05b, steel: 0xc3cad4 },
  frost: { base: 0x9fdcf5, dark: 0x24405a, light: 0xf4f9ff, accent: 0xd23c3c, glow: 0x3ddc84, trim: 0xf2c14e, metal: 0x9aa8b8, ice: 0x9fdcf5, pine: 0x2f6b4a, wool: 0xd23c3c, aurora: 0x3ddc84, snow: 0xf4f9ff, wood: 0x8a5a36, rock: 0x8d97a6 },
  fold: { base: 0xc8a26b, dark: 0x1e1e26, light: 0xf7f3ea, accent: 0xe8443a, glow: 0xffd35a, trim: 0x2b6cff, metal: 0xb8c0cc, kraft: 0xc8a26b, card: 0xb98a52, paper: 0xf7f3ea, cream: 0xfff6dc, ink: 0x1e1e26, gold: 0xffd35a, wood: 0xd9a066 },
  dune: { base: 0xe2b874, dark: 0x23202a, light: 0xf4e7c8, accent: 0x2a4fa8, glow: 0xffd65a, trim: 0xf2b632, metal: 0xf2b632, sand: 0xedcf8e, stone: 0xd9a868, gold: 0xf2b632, lapis: 0x2a4fa8, turq: 0x2fc6b8, obsidian: 0x23202a, clay: 0xb8743a, linen: 0xf0e6cc, palm: 0x4f9a3a, water: 0x3fd0d8 },
  stomp: { base: 0xd6c2ff, dark: 0x3b2f5a, light: 0xfff8ee, accent: 0xffd23f, glow: 0xb6ff4a, trim: 0xffd23f, metal: 0xb5bccb, pink: 0xffb8d2, mint: 0xa8e6cf, sky: 0xa9d6ff, lemon: 0xfff1a8, hazard: 0xffd23f, ink: 0x2b2b3a, green: 0x5fd35a, purple: 0x8a52e0, corps: 0x3f7fd8, asphalt: 0x5a5d6e },
  // W7 worlds
  carni: { base: 0xf4e6cc, dark: 0x173a44, light: 0xfff6e6, accent: 0xc8283c, glow: 0xffd23a, trim: 0xc9963a, metal: 0xc9963a, crimson: 0xc8283c, cream: 0xf4e6cc, brass: 0xc9963a, teal: 0x1f5f6b, bulb: 0xffd23a, wood: 0x8a5a36, canvas: 0xfff0d8 },
  cloud: { base: 0xeaf4ff, dark: 0x3a4658, light: 0xffffff, accent: 0xd8342c, glow: 0x9fe8ff, trim: 0xc87a3a, metal: 0xc87a3a, sky: 0x8cc8f5, canvas: 0xf6f2e6, cadet: 0xd8342c, copper: 0xc87a3a, storm: 0x5a6678, wood: 0x9a6a40, gold: 0xf2c14e },
};
const GLOWY = new Set(['glow', 'cyan', 'magenta', 'acid', 'slime', 'lava', 'ember']);

export function fkit(kit, franchiseId) {
  const fr = getFranchise(franchiseId);
  const pal = { ...(PALETTES[franchiseId] || PALETTES.meadow) };
  if (fr) { pal.color ??= fr.color; pal.accent2 ??= fr.accent; }
  const colorOf = (name) => (typeof name === 'number' ? name : pal[name] ?? kit.col?.(name) ?? 0xffffff);
  const m = (name = 'base', opts) => {
    const c = colorOf(name);
    if (opts) return kit.mat(c, opts);
    return GLOWY.has(name) ? kit.mat(c, { emissive: c, emissiveIntensity: 0.8 }) : kit.mat(c);
  };
  return {
    id: franchiseId, pal, m, kit,
    panel: (w = 1, h = 1, d = 1, name = 'base', r = 0.06) => kit.roundedBox(w, h, d, Math.min(r, w / 2 - 0.01, h / 2 - 0.01, d / 2 - 0.01), m(name)),
    trim: (w = 1, h = 0.08, d = 0.08, name = 'trim') => kit.box(w, h, d, m(name)),
    glowStrip: (len = 1, name = 'glow', t = 0.06) => { const b = kit.box(len, t, t, kit.mat(colorOf(name), { emissive: colorOf(name), emissiveIntensity: 1 })); b.castShadow = false; return b; },
    eyes(style = 'round') {
      switch (style) {
        case 'angry': return bigEyes(kit, 0.15, 0.17, { angry: true });
        case 'slit': return bigEyes(kit, 0.14, 0.17, { pupil: pal.accent, pupilScale: 0.35 });
        case 'button': return bigEyes(kit, 0.1, 0.14, { noShine: true, pupilScale: 0.9, white: pal.dark });
        case 'glow': return bigEyes(kit, 0.13, 0.16, { white: colorOf('glow'), whiteOpts: { emissive: colorOf('glow') }, pupilScale: 0.3 });
        case 'visor': {
          const g = kit.group(); const v = kit.roundedBox(0.5, 0.14, 0.08, 0.05, kit.mat(colorOf('glow'), { emissive: colorOf('glow') })); v.position.y = -0.07; v.castShadow = false; g.add(v);
          g.userData.pupils = []; return g;
        }
        default: return bigEyes(kit);
      }
    },
    rigBase: (h = 1) => makeRig(kit, h),
  };
}

// P4b: see-through glass / hologram meshes (0.05 < opacity <= 0.5) should not drop solid black shadows.
// softGlassShadows(defs) wraps each def.buildMesh once (any signature) and clears castShadow on such meshes.
// Fully invisible meshes (opacity ~0, e.g. the Shadow Bridge) keep their shadow on purpose.
export function softGlassShadows(defs) {
  for (const d of defs || []) {
    if (!d || typeof d.buildMesh !== 'function' || d.buildMesh.__softGlass) continue;
    const orig = d.buildMesh;
    const wrapped = function (...a) {
      const o = orig.apply(this, a);
      o?.traverse?.((m) => { if (!m.isMesh || !m.castShadow) return; const mt = Array.isArray(m.material) ? m.material[0] : m.material; if (mt && mt.transparent && mt.opacity > 0.05 && mt.opacity <= 0.5) m.castShadow = false; });
      return o;
    };
    wrapped.__softGlass = true; d.buildMesh = wrapped;
  }
  return defs;
}
