// star Wave 4B data (w4_retro): four legend cards beyond the frozen picks (Admiral Quasar is frozen there), the two suit looks, the
// franchise loot tables (star_salvage / star_cache were level-only), structural clockwork, townsfolk givers and boss-bar names.
import { defineLootTable } from '../../systems/kitdata.js';
import { retroData } from './retro.js';

export const LEGENDS = [
  { id: 'star_legend_hollow_moon', name: 'The Hollow Moon', cost: 10, power: 7, hp: 16, keyword: 'Eclipse', text: 'While it is on the shelf, enemy Floaty Toys lose Floaty.', kw: { reach: true, armour: 1 }, art: 'star_hollow_moon', flavour: 'Knock and something knocks back.' },
  { id: 'star_legend_warden_halo', name: 'Warden Halo', cost: 6, power: 5, hp: 7, keyword: 'Ring Shield', text: 'The first attack on each friendly Toy each turn is ignored.', kw: { bubble: true, guard: true }, art: 'star_warden_halo', flavour: 'Its rings never stop turning. Neither does it.' },
  { id: 'star_legend_star_whale', name: 'Star Whale Matriarch', cost: 8, power: 4, hp: 14, keyword: 'Ferry', text: 'Unbox: move each friendly Toy to any empty slot.', kw: { floaty: true, juggle: true }, art: 'star_star_whale', flavour: 'She sings, and the planetoids drift a little closer.' },
  { id: 'star_legend_chrono_cadet', name: 'Chrono Cadet Zero', cost: 4, power: 3, hp: 4, keyword: 'Rewind', text: 'Once: when a friendly Toy Topples, it returns to your hand instead.', kw: { zippy: true, lucky: true }, art: 'star_chrono_cadet', flavour: 'First in the squadron. Also last. Also first again.' },
];
const COMET = { colors: { shirt: 0xff8a1f, shorts: 0x1f2a5c, hat: 0xe6ebf3, hatDark: 0x8d9ab0, pom: 0x39e6ff, scarf: 0x39e6ff, mitten: 0x1f2a5c, boot: 0x1f2a5c, badge: 0x39e6ff }, scarf: false,
  hat(B, g, L) { B.sph(0.47, L.hat, g, 0, 0, 0, 1, 1, 1); const v = B.box(0.46, 0.16, 0.1, B.glow(0x39e6ff), g, 0, 0.02, 0.42); v.rotation.x = -0.1; for (const sx of [-1, 1]) B.cyl(0.08, 0.08, 0.12, L.hatDark, g, sx * 0.46, 0, 0, 10).rotation.z = Math.PI / 2; const fin = B.box(0.04, 0.22, 0.4, 0xff8a1f, g, 0, 0.45, -0.05); fin.rotation.x = 0.3; },
  back(B, g) { for (const sx of [-1, 1]) { B.cyl(0.1, 0.12, 0.42, 0xe6ebf3, g, sx * 0.13, -0.2, -0.2, 10); B.cone(0.1, 0.22, B.glow(0xff8a1f), g, sx * 0.13, -0.52, -0.2, 8).rotation.x = Math.PI; } } };
const MOON = { colors: { shirt: 0xe6ebf3, shorts: 0x8d9ab0, hat: 0xe6ebf3, hatDark: 0x8d9ab0, pom: 0xa77bff, scarf: 0xa77bff, mitten: 0x8d9ab0, boot: 0x8d9ab0, badge: 0xa77bff }, scarf: false,
  hat(B, g, L) { B.sph(0.48, L.hat, g, 0, 0, 0, 1, 1, 1); B.sph(0.36, B.glow(0xa77bff), g, 0, 0.02, 0.16, 1, 0.8, 0.8); B.tor(0.47, 0.04, L.hatDark, g, 0, -0.3, 0).rotation.x = Math.PI / 2; B.cyl(0.02, 0.02, 0.3, L.hatDark, g, 0.2, 0.5, -0.1, 6); B.sph(0.05, B.glow(0xff8a1f), g, 0.2, 0.66, -0.1); },
  back(B, g) { B.box(0.5, 0.56, 0.22, 0xe6ebf3, g, 0, -0.22, -0.22); for (let i = 0; i < 3; i++) B.box(0.08, 0.08, 0.02, B.glow(i === 1 ? 0xff8a1f : 0xa77bff), g, -0.12 + i * 0.12, -0.1, -0.34); } };
// the salvage tables Dead Reckoning used level-locally, now franchise-wide (a level table of the same name still wins)
defineLootTable('star', 'star_salvage', { label: 'Star salvage', rolls: 2, entries: [{ give: 'gear:@star', w: 20, n: [1, 1] }, { give: 'spark_cracker', w: 30, n: [1, 2] }, { give: 'heart_tonic', w: 30, n: [1, 2] }, { give: 'zoom_brew', w: 20, n: [1, 1] }] });
defineLootTable('star', 'star_cache', { label: 'Squadron supply cache', rolls: 3, entries: [{ give: 'gear:@star', w: 25, n: [1, 1] }, { give: 'spark_cracker', w: 25, n: [2, 3] }, { give: 'heart_tonic', w: 30, n: [1, 2] }, { give: 'zoom_brew', w: 20, n: [1, 2] }] });
export const applyRetro = (defs) => retroData('star', defs, { legends: LEGENDS, looks: { star_comet: COMET, star_moonwalk: MOON },
  structural: ['star_pulse_pylon', 'star_laser_skimmer', 'star_comet_chunk', 'star_comet_head', 'star_sweepbot', 'star_pulsar_press', 'star_sparklet_swarm'] });
