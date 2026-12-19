// dune Wave 4B data (w4_retro): four legend cards beyond the frozen picks (Pharaoh Solstice and the Sphinx of Riddles are frozen
// there), the two suit looks, structural clockwork, townsfolk givers and boss-bar names. Called once from index.js.
import { retroData } from './retro.js';

export const LEGENDS = [
  { id: 'dune_legend_sundial_sentinel', name: 'The Sundial Sentinel', cost: 6, power: 4, hp: 10, keyword: 'Shadow', text: 'The Toy opposite cannot attack on odd turns.', kw: { guard: true, armour: 1 }, art: 'dune_sundial_sentinel', flavour: 'Its shadow keeps time. Its blade keeps order.' },
  { id: 'dune_legend_dune_leviathan', name: 'Dune Leviathan', cost: 9, power: 8, hp: 11, keyword: 'Swallow', text: 'Unbox: removes an enemy Toy of lower cost; it returns when the Leviathan leaves.', kw: { hidden: true, trample: true }, art: 'dune_dune_leviathan', flavour: 'The dunes move. Sometimes the dunes are hungry.' },
  { id: 'dune_legend_sun_orb', name: 'The Sun Orb', cost: 4, power: 3, hp: 5, keyword: 'Beam', text: 'Damage it deals to one slot also hits the slot behind.', kw: { pierce: true, scorch: 1 }, art: 'dune_sun_orb', flavour: 'Point it at a mirror and stand clear.' },
  { id: 'dune_legend_archivist_nefret', name: 'Archivist Nefret', cost: 3, power: 2, hp: 5, keyword: 'Decipher', text: 'Unbox: look at the foe\'s hand.', kw: { rummage: 1 }, art: 'dune_npc_tomb_keeper', flavour: 'Every glyph is a story. Most of them are warnings.' },
];
const MIRROR = { colors: { shirt: 0xf2b632, shorts: 0x9a6a1a, hat: 0xf2b632, hatDark: 0x9a6a1a, pom: 0x9fd8ff, scarf: 0x9fd8ff, mitten: 0xf4e6c4, boot: 0x9a6a1a, badge: 0x9fd8ff },
  hat(B, g, L) { B.hemi(0.42, L.hat, g, 0, 0, 0, 1, 0.85, 1); const d = B.cyl(0.16, 0.16, 0.03, B.glow(0x9fd8ff), g, 0, 0.32, 0.26, 20); d.rotation.x = 1.1; for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; const r = B.box(0.03, 0.12, 0.02, 0xffe08a, g, Math.cos(a) * 0.24, 0.32 + Math.sin(a) * 0.24 * 0.45, 0.26 + Math.sin(a) * 0.1); r.rotation.z = a; } },
  back(B, g) { const m = B.cyl(0.3, 0.3, 0.04, 0xffe08a, g, 0, -0.2, -0.22, 24); m.rotation.x = Math.PI / 2; const s = B.cyl(0.24, 0.24, 0.05, B.glow(0x9fd8ff), g, 0, -0.2, -0.24, 24); s.rotation.x = Math.PI / 2; } };
const CALLER = { colors: { shirt: 0xd9a54e, shorts: 0x7a5424, hat: 0x2a4fa8, hatDark: 0x1a2f68, pom: 0xd9a54e, scarf: 0x2a4fa8, mitten: 0xd9a54e, boot: 0x7a5424, badge: 0x2a4fa8 },
  hat(B, g, L) { B.hemi(0.43, L.hat, g, 0, 0, 0, 1, 0.9, 1); B.box(0.86, 0.1, 0.1, L.hatDark, g, 0, 0.12, 0.3); for (const sx of [-1, 1]) B.box(0.1, 0.5, 0.3, L.hat, g, sx * 0.4, -0.15, -0.05); },
  back(B, g) { const h = B.cyl(0.07, 0.12, 0.6, 0xd9a54e, g, 0.16, -0.15, -0.2, 10); h.rotation.z = 0.6; B.cone(0.14, 0.2, 0x2a4fa8, g, 0.34, 0.1, -0.2, 10).rotation.z = -0.9; } };
export const applyRetro = (defs) => retroData('dune', defs, { legends: LEGENDS, looks: { sunmirror: MIRROR, dunecaller: CALLER },
  structural: ['dune_pendulum_censer', 'dune_glyph_crusher', 'dune_sun_sentry', 'dune_canopic_jumper', 'dune_dust_devil', 'dune_shadow_hand'] });
