// carni Wave 4B data (w4_retro): the four legend cards picks.gen.js lacks (Ringmaster Overwind and the Carousel Cavalry are frozen
// there), the two suit looks, structural clockwork, townsfolk givers and boss-bar names. Called once from index.js.
import { retroData } from './retro.js';

export const LEGENDS = [
  { id: 'carni_legend_maestro_metronome', name: 'Maestro Metronome', cost: 7, power: 5, hp: 10, keyword: 'Tempo', text: 'You choose whether this round resolves fastest-first or slowest-first.', kw: { guard: true, cheer: true }, art: 'carni_maestro_metronome', flavour: 'Tick. Tock. Everybody dances when he says.' },
  { id: 'carni_legend_madame_auguri', name: 'Madame Auguri', cost: 5, power: 3, hp: 7, keyword: 'Foretell', text: 'Look at the top 3 cards of either deck and put them back in any order.', kw: { hidden: true, rummage: 1 }, art: 'carni_madame_auguri', flavour: 'She saw you coming. She always does.' },
  { id: 'carni_legend_golden_ticket', name: 'The Golden Ticket', cost: 2, power: 1, hp: 4, keyword: 'Admit One', text: 'Unbox: play any one card from your hand for free.', kw: { lucky: true }, art: 'carni_ticket_stub', flavour: 'Good for one ride. Any ride.' },
  { id: 'carni_legend_tilly_sprocket', name: 'Tilly Sprocket', cost: 4, power: 3, hp: 6, keyword: 'Tinker', text: 'Unbox: give a friendly Toy a random keyword and +1/+1.', kw: { teamup: true }, art: 'carni_npc_keysmith', flavour: 'Hand her a spanner and stand well back.' },
];
const ACRO = { colors: { shirt: 0x6a3a8a, shorts: 0x3a1f4f, hat: 0xffc23a, hatDark: 0xb8860b, pom: 0xffc23a, scarf: 0xffc23a, mitten: 0xf4ecd8, boot: 0x3a1f4f, badge: 0xffc23a },
  hat(B, g, L) { B.cyl(0.36, 0.4, 0.12, L.hatDark, g, 0, 0.24, 0, 20); B.cone(0.3, 0.42, L.hat, g, 0, 0.5, 0, 14); B.sph(0.08, L.pom, g, 0, 0.74, 0); for (let i = 0; i < 6; i++) B.sph(0.04, 0xfff3c4, g, Math.cos(i) * 0.38, 0.26, Math.sin(i) * 0.38); },
  back(B, g) { const c = B.group(g, 0, -0.05, -0.12); for (let i = 0; i < 5; i++) { const s = B.box(0.12, 0.7, 0.03, i % 2 ? 0xffc23a : 0x6a3a8a, c, -0.24 + i * 0.12, -0.3, -0.02 * Math.abs(i - 2)); s.rotation.x = 0.12; } } };
const SPRING = { colors: { shirt: 0xc9963a, shorts: 0x6b4a1f, hat: 0xc9963a, hatDark: 0x7a5a24, pom: 0xc8283c, scarf: 0xc8283c, mitten: 0x6b4a1f, boot: 0x3a2a14, badge: 0xc8283c },
  hat(B, g, L) { B.hemi(0.42, L.hat, g, 0, 0.02, 0, 1, 0.9, 1); B.tor(0.32, 0.04, L.hatDark, g, 0, 0.3, 0).rotation.x = Math.PI / 2; B.cyl(0.05, 0.05, 0.2, L.hatDark, g, 0, 0.42, 0, 8); B.sph(0.07, L.pom, g, 0, 0.55, 0); },
  back(B, g) { const k = B.group(g, 0, -0.1, -0.2); B.cyl(0.05, 0.05, 0.3, 0x7a5a24, k, 0, 0, -0.1, 8).rotation.x = Math.PI / 2; for (const sx of [-1, 1]) { const w = B.tor(0.13, 0.04, 0xc9963a, k, sx * 0.14, 0, -0.26); w.rotation.y = Math.PI / 2; } } };
export const applyRetro = (defs) => retroData('carni', defs, { legends: LEGENDS, looks: { carni_acrobat: ACRO, carni_mainspring: SPRING },
  structural: ['carni_cw_hoop_roller', 'carni_cw_strongbot_press', 'carni_cw_steamroller', 'carni_cw_charger', 'carni_cw_tin_top'] });
