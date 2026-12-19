// fern Wave 4B data (w4_retro): four legend cards beyond the frozen picks (Stegoshield and the tamed Monarch are frozen there), the
// two suit looks (hide / frond cloak), structural clockwork, townsfolk givers and boss-bar names. Called once from index.js.
import { retroData } from './retro.js';

export const LEGENDS = [
  { id: 'fern_legend_grumblejaw', name: 'Grumblejaw', cost: 8, power: 8, hp: 9, keyword: 'Thunder Roar', text: 'Unbox: every enemy Toy with less Power than it is Shoved one slot.', kw: { trample: true, shove: 1 }, art: 'fern_grumblejaw', flavour: 'When he yawns, the valley holds its breath.' },
  { id: 'fern_legend_mount_thunder', name: 'Mount Thunder', cost: 10, power: 7, hp: 15, keyword: 'Eruption', text: 'At each of your Winds, deals 1 to every enemy Toy.', kw: { anchored: true, scorch: 1 }, art: 'fern_mount_thunder', flavour: 'It has been asleep for a thousand years. Shh.' },
  { id: 'fern_legend_queen_carnivine', name: 'Queen Carnivine', cost: 6, power: 5, hp: 8, keyword: 'Snare', text: 'Toys it damages are Stuck and lose 1 Power.', kw: { sticky: true, reach: true }, art: 'fern_queen_carnivine', flavour: 'Beautiful, fragrant, and very, very hungry.' },
  { id: 'fern_legend_first_idol', name: 'The First Idol', cost: 3, power: 1, hp: 6, keyword: 'Relic', text: 'Your Toys from Thunderfern Valley have +1 Health.', kw: { teamup: true, bank: 1 }, art: 'fern_idol', flavour: 'Carved before anyone knew what gold was for.' },
];
const HIDE = { colors: { shirt: 0x3f8f6a, shorts: 0x2a5a44, hat: 0x3f8f6a, hatDark: 0x2a5a44, pom: 0xd9692b, scarf: 0xd9692b, mitten: 0x2a5a44, boot: 0x5a3a24, badge: 0xd9692b },
  hat(B, g, L) { B.hemi(0.43, L.hat, g, 0, 0, 0.02, 1, 0.9, 1.1); const s = B.cone(0.16, 0.3, 0xf4ecd8, g, 0, 0.12, 0.48, 6); s.rotation.x = Math.PI / 2; for (let i = 0; i < 4; i++) { const sp = B.cone(0.06, 0.18, L.pom, g, 0, 0.4 - i * 0.06, 0.1 - i * 0.14, 5); sp.rotation.x = -0.5; } },
  back(B, g) { for (let i = 0; i < 5; i++) { const sp = B.cone(0.07, 0.2, 0xd9692b, g, 0, -0.02 - i * 0.12, -0.2, 5); sp.rotation.x = -1.2; } const t = B.cone(0.12, 0.5, 0x3f8f6a, g, 0, -0.55, -0.3, 8); t.rotation.x = -2.2; } };
const FROND = { colors: { shirt: 0x5cc04a, shorts: 0x2f7a2a, hat: 0x5cc04a, hatDark: 0x2f7a2a, pom: 0xffb02e, scarf: 0xffb02e, mitten: 0x5cc04a, boot: 0x5a3a24, badge: 0xffb02e },
  hat(B, g, L) { for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; const f = B.box(0.14, 0.03, 0.42, i % 2 ? L.hat : L.hatDark, g, Math.cos(a) * 0.14, 0.36, Math.sin(a) * 0.14); f.rotation.y = -a + Math.PI / 2; f.rotation.x = -0.4; } B.sph(0.08, L.pom, g, 0, 0.42, 0); },
  back(B, g) { for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) { const f = B.box(0.6 - i * 0.12, 0.03, 0.22, i % 2 ? 0x5cc04a : 0x2f7a2a, g, sx * (0.3 + i * 0.05), -0.05 - i * 0.12, -0.18); f.rotation.z = sx * (0.3 + i * 0.25); } } };
export const applyRetro = (defs) => retroData('fern', defs, { legends: LEGENDS, looks: { fern_raptor_hide: HIDE, fern_frond_glider: FROND },
  structural: ['fern_cw_dragonfly', 'fern_cw_snapjaw', 'fern_cw_plummet_sloth', 'fern_cw_geyser_frog', 'fern_cw_lava_skipper', 'fern_cw_grazer_calf', 'fern_cw_stampeder', 'fern_cw_dung_ball'] });
