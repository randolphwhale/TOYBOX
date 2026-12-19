// crumb Wave 4B data (w4_retro): four legend cards beyond the frozen picks (the Head Chef's Gloves and the Fridge Yeti are frozen
// there), the two suit looks, structural clockwork, townsfolk givers and boss-bar names. Called once from index.js.
import { retroData } from './retro.js';

export const LEGENDS = [
  { id: 'crumb_legend_souffle_sultan', name: 'Souffle Sultan', cost: 6, power: 3, hp: 8, keyword: 'Rise', text: '+1/+1 at each of your Winds while it was not attacked; resets when hit.', kw: { grow: true }, art: 'crumb_souffle_sultan', flavour: 'Do not open the oven door. Do NOT open the oven door.' },
  { id: 'crumb_legend_blender_baron', name: 'The Blender Baron', cost: 8, power: 6, hp: 10, keyword: 'Puree', text: 'Unbox: shuffles all four enemy Toys into random slots.', kw: { sweep: true }, art: 'crumb_blender_baron', flavour: 'Pulse. Pulse. PULSE.' },
  { id: 'crumb_legend_golden_spoon', name: 'The Golden Spoon', cost: 2, power: 1, hp: 3, keyword: 'Serve', text: 'Unbox: give any friendly Toy +2 Power until the end of the turn.', kw: { snack: 1 }, art: 'crumb_wooden_spoon', flavour: 'Every recipe in the kingdom was stirred with it once.' },
  { id: 'crumb_legend_nana_nibbles', name: 'Nana Nibbles', cost: 5, power: 2, hp: 8, keyword: 'Second Helping', text: 'Unbox: replay the last non-legend Toy that Toppled from your shelf.', kw: { snack: 2, cheer: true }, art: 'crumb_nana_nibbles', flavour: 'Nobody leaves her kitchen hungry. Nobody leaves.' },
];
const JELLY = { colors: { shirt: 0xff5f8f, shorts: 0xc43a68, hat: 0xff5f8f, hatDark: 0xc43a68, pom: 0x9be35a, scarf: 0x9be35a, mitten: 0xff5f8f, boot: 0xc43a68, badge: 0x9be35a },
  hat(B, g, L) { const j = B.sph(0.46, L.hat, g, 0, 0.05, 0, 1, 0.85, 1); if (j.material) { j.material.transparent = true; j.material.opacity = 0.7; } for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; B.sph(0.07, L.hatDark, g, Math.cos(a) * 0.4, -0.2, Math.sin(a) * 0.4); } B.sph(0.09, 0xd2263c, g, 0, 0.48, 0); B.cyl(0.015, 0.015, 0.14, 0x2f7a2a, g, 0, 0.6, 0, 6); },
  back(B, g) { for (let i = 0; i < 3; i++) B.sph(0.15 - i * 0.03, i % 2 ? 0x9be35a : 0xff5f8f, g, 0, -0.08 - i * 0.2, -0.22 + i * 0.02); } };
const SAUCE = { colors: { shirt: 0xe0452e, shorts: 0x8a2418, hat: 0xe0452e, hatDark: 0x8a2418, pom: 0xf7d774, scarf: 0xf7d774, mitten: 0x8a2418, boot: 0x3a1a10, badge: 0xf7d774 },
  hat(B, g, L) { B.hemi(0.42, L.hat, g, 0, 0, 0, 1, 0.85, 1); for (let i = 0; i < 5; i++) { const f = B.cone(0.08, 0.26 + (i % 2) * 0.1, i % 2 ? L.pom : 0xff8a1f, g, -0.2 + i * 0.1, 0.42, 0, 6); f.rotation.z = (i - 2) * 0.15; } },
  back(B, g) { B.cyl(0.14, 0.16, 0.48, 0xe0452e, g, 0, -0.25, -0.22, 12); B.cyl(0.06, 0.08, 0.16, 0xf7d774, g, 0, 0.06, -0.22, 10); B.box(0.2, 0.18, 0.02, 0xf4ecd8, g, 0, -0.25, -0.37); } };
export const applyRetro = (defs) => retroData('crumb', defs, { legends: LEGENDS, looks: { crumb_jelly: JELLY, crumb_hot_sauce: SAUCE },
  structural: ['crumb_rolling_pin_patrol', 'crumb_toast_popper', 'crumb_pea_stream', 'crumb_meatball_orbit', 'crumb_kettle_puffer', 'crumb_cleaver_chopper', 'crumb_sugar_caravan'] });
