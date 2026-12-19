// cloud Wave 4B data (w4_retro): four legend cards beyond the frozen picks (Quartermaster Squall is frozen there), the two suit looks,
// townsfolk givers and boss-bar names. Called once from index.js.
import { retroData } from './retro.js';

export const LEGENDS = [
  { id: 'cloud_legend_admiral_cumulo', name: 'Admiral Cumulo', cost: 8, power: 6, hp: 10, keyword: 'Flagship', text: 'Your other Toys have +1/+1 while it is on the shelf.', kw: { cheer: true, guard: true }, art: 'cloud_admiral_cumulo', flavour: 'He has never lost a ship. He has lost several crews.' },
  { id: 'cloud_legend_anvilhead', name: 'The Anvilhead', cost: 9, power: 7, hp: 12, keyword: 'Broadside', text: 'Attacks all four enemy slots for half its Power.', kw: { sweep: true, armour: 1 }, art: 'cloud_anvilhead', flavour: 'Four engines, one thundercloud, no manners.' },
  { id: 'cloud_legend_nimbostratus', name: 'Headmaster Nimbostratus', cost: 6, power: 4, hp: 9, keyword: 'Exam', text: 'Reveal the top card of each deck: the higher cost one is played for free.', kw: { reach: true }, art: 'cloud_headmaster_nimbostratus', flavour: 'Three trials. Fail one and you repeat it.' },
  { id: 'cloud_legend_sky_whale', name: 'Sky Whale', cost: 7, power: 4, hp: 13, keyword: 'Carry', text: 'Move with an adjacent friendly Toy to any two empty slots.', kw: { floaty: true, juggle: true }, art: 'cloud_sky_whale', flavour: 'The oldest island in the sky is still swimming.' },
];
const GALE = { colors: { shirt: 0xd8342c, shorts: 0x7a1a16, hat: 0xf6f2e6, hatDark: 0xc9c2ae, pom: 0xd8342c, scarf: 0xf6f2e6, mitten: 0xf6f2e6, boot: 0x5a3a24, badge: 0xffd23f },
  hat(B, g, L) { B.hemi(0.42, L.hat, g, 0, 0, 0, 1, 0.8, 1.05); for (const sx of [-1, 1]) B.tor(0.11, 0.035, 0x5a3a24, g, sx * 0.17, 0.2, 0.33); B.box(0.5, 0.06, 0.06, 0x5a3a24, g, 0, 0.2, 0.36); },
  back(B, g) { const c = B.group(g, 0, 0, -0.12); for (let i = 0; i < 3; i++) { const s = B.box(0.62 - i * 0.08, 0.32, 0.03, i % 2 ? 0xf6f2e6 : 0xd8342c, c, 0, -0.15 - i * 0.3, -0.05 * i); s.rotation.x = 0.25; } } };
const STORM = { colors: { shirt: 0x3a4658, shorts: 0x232b38, hat: 0x3a4658, hatDark: 0x232b38, pom: 0xfff36a, scarf: 0xfff36a, mitten: 0x232b38, boot: 0x232b38, badge: 0xfff36a },
  hat(B, g, L) { B.hemi(0.43, L.hat, g, 0, 0, 0, 1, 0.85, 1); for (let i = 0; i < 4; i++) B.sph(0.15, 0x8e9cb2, g, -0.24 + i * 0.16, 0.36, -0.05 + (i % 2) * 0.1); const z = B.box(0.06, 0.24, 0.04, B.glow(0xfff36a), g, 0.1, 0.1, 0.4); z.rotation.z = 0.5; },
  back(B, g) { for (let i = 0; i < 5; i++) B.sph(0.16 + (i % 2) * 0.05, 0x8e9cb2, g, -0.28 + i * 0.14, -0.05 + (i % 2) * 0.06, -0.2); const bolt = B.box(0.05, 0.36, 0.04, B.glow(0xfff36a), g, 0.05, -0.32, -0.22); bolt.rotation.z = 0.4; } };
export const applyRetro = (defs) => retroData('cloud', defs, { legends: LEGENDS, looks: { cloud_galecape: GALE, cloud_stormcaller: STORM } });
