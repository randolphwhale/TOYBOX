// frost Wave 4B data (w4_retro): four legend cards beyond the frozen picks (Grandmother Glacier and Chief Yodelmop are frozen there),
// the two suit looks, structural clockwork, townsfolk givers and boss-bar names. Called once from index.js.
import { retroData } from './retro.js';

export const LEGENDS = [
  { id: 'frost_legend_aurora_stag', name: 'Aurora Stag', cost: 7, power: 5, hp: 9, keyword: 'Northlight', text: 'At each of your Winds, your Toys gain a random keyword until your next Wind.', kw: { zippy: true, cheer: true }, art: 'aurora_stag', flavour: 'Its antlers carry the whole night sky.' },
  { id: 'frost_legend_cornice_king', name: 'The Cornice King', cost: 9, power: 8, hp: 10, keyword: 'Avalanche', text: 'Topple: deals its Power to every Toy on the shelf.', kw: { armour: 2 }, art: 'frost_cornice_king', flavour: 'He sits on the overhang. The overhang does not like it.' },
  { id: 'frost_legend_snow_golem', name: 'Snow Golem', cost: 5, power: 4, hp: 7, keyword: 'Rebuild', text: 'Topple: returns at 1 Health if you have another Frostfiddle Toy on the shelf.', kw: { freeze: true, lucky: true }, art: 'frost_snow_golem', flavour: 'Knock it down and it just piles itself back up.' },
  { id: 'frost_legend_fiddler_fennick', name: 'Fiddler Fennick', cost: 4, power: 2, hp: 6, keyword: 'Reel', text: 'Unbox: swap any two Toys, on either side of the shelf.', kw: { juggle: true }, art: 'npc_frost_fiddler', flavour: 'One reel and the whole hall changes partners.' },
];
const PENGUIN = { colors: { shirt: 0x24405a, shorts: 0x15283a, hat: 0x24405a, hatDark: 0x15283a, pom: 0xf2c14e, scarf: 0xf2c14e, mitten: 0x24405a, boot: 0xf2c14e, badge: 0xf4f9ff }, scarf: false,
  hat(B, g, L) { B.hemi(0.44, L.hat, g, 0, 0, 0, 1, 1, 1.05); B.sph(0.3, 0xf4f9ff, g, 0, -0.05, 0.22, 1, 0.9, 0.6); const bk = B.cone(0.08, 0.2, L.pom, g, 0, 0.12, 0.47, 8); bk.rotation.x = Math.PI / 2; for (const sx of [-1, 1]) B.sph(0.05, 0x15152a, g, sx * 0.14, 0.22, 0.38); },
  back(B, g) { B.sph(0.32, 0x24405a, g, 0, -0.25, -0.16, 1, 1.3, 0.5); const t = B.cone(0.14, 0.24, 0x15283a, g, 0, -0.7, -0.2, 6); t.rotation.x = Math.PI; } };
const SMITH = { colors: { shirt: 0xf4f9ff, shorts: 0x8a9ab0, hat: 0xd23c3c, hatDark: 0x8a1f1f, pom: 0xf4f9ff, scarf: 0xd23c3c, mitten: 0x5a3a24, boot: 0x5a3a24, badge: 0xd23c3c },
  hat(B, g, L) { B.hemi(0.42, L.hat, g, 0, 0, 0, 1, 0.75, 1); B.tor(0.38, 0.06, L.pom, g, 0, 0.04, 0).rotation.x = Math.PI / 2; B.cone(0.2, 0.36, L.hat, g, 0.05, 0.42, -0.05, 12).rotation.z = -0.4; B.sph(0.09, L.pom, g, 0.2, 0.6, -0.05); },
  back(B, g) { const h = B.cyl(0.04, 0.04, 0.6, 0x7a5424, g, 0.12, -0.2, -0.2, 8); h.rotation.z = 0.5; B.box(0.26, 0.14, 0.14, 0x9fb4c8, g, 0.27, 0.06, -0.2).rotation.z = 0.5; } };
export const applyRetro = (defs) => retroData('frost', defs, { legends: LEGENDS, looks: { penguin: PENGUIN, snowsmith: SMITH },
  structural: ['frost_frost_breather', 'frost_flurry_devil'] });
