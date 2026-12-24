// fold Wave 4B data (w4_retro): four of the six design legend cards (the frozen picks carry two fold Toys, not legends), the two
// suit looks, structural clockwork, townsfolk givers and boss-bar names. Called once from index.js.
import { retroData } from './retro.js';

export const LEGENDS = [
  { id: 'fold_legend_great_unraveller', name: 'The Great Unraveller', cost: 9, power: 7, hp: 12, keyword: 'Unravel', text: 'Unbox: removes every keyword from one enemy Toy for good.', kw: { pierce: true, armour: 1 }, art: 'fold_great_unraveller', flavour: 'Pull one thread and the whole kingdom comes apart.' },
  { id: 'fold_legend_empress_kirigami', name: 'Empress Kirigami', cost: 8, power: 6, hp: 9, keyword: 'Cut', text: 'Unbox: splits an enemy Toy into two Toys with half its stats each.', kw: { sweep: true }, art: 'fold_empress_kirigami', flavour: 'Every snip is a decree.' },
  { id: 'fold_legend_shredder_shogun', name: 'Shredder Shogun', cost: 6, power: 6, hp: 6, keyword: 'Shred', text: 'Each time it attacks, the foe discards the top 2 cards of their deck.', kw: { trample: true }, art: 'fold_shredder_shogun', flavour: 'Paper in, confetti out.' },
  { id: 'fold_legend_golden_crane', name: 'Golden Crane', cost: 5, power: 2, hp: 7, keyword: 'Wish', text: 'After three of your turns on the shelf, wins the next slot contest outright.', kw: { floaty: true, lucky: true }, art: 'fold_crane', flavour: 'Fold a thousand and one of them will grant a wish.' },
];
const CRANE = { colors: { shirt: 0xf7f3ea, shorts: 0xd8d0bc, hat: 0xf7f3ea, hatDark: 0xd8d0bc, pom: 0xe8443a, scarf: 0xe8443a, mitten: 0xf7f3ea, boot: 0xe8443a, badge: 0xe8443a },
  hat(B, g, L) { const c = B.cone(0.52, 0.5, L.hat, g, 0, 0.42, 0, 4); c.rotation.y = Math.PI / 4; const bk = B.cone(0.07, 0.36, L.pom, g, 0, 0.24, 0.5, 4); bk.rotation.x = Math.PI / 2; B.box(0.2, 0.06, 0.2, L.pom, g, 0, 0.68, 0).rotation.y = Math.PI / 4; },
  back(B, g) { for (const sx of [-1, 1]) { const w = B.cone(0.3, 0.9, sx < 0 ? 0xf7f3ea : 0xefe8d6, g, sx * 0.45, -0.05, -0.18, 3); w.rotation.z = sx * Math.PI / 2; w.rotation.x = -0.2; } } };
const POPUP = { colors: { shirt: 0xe8443a, shorts: 0x9a2a22, hat: 0xfff6dc, hatDark: 0xd8c8a0, pom: 0xe8443a, scarf: 0xfff6dc, mitten: 0xfff6dc, boot: 0x9a2a22, badge: 0xfff6dc },
  hat(B, g, L) { B.box(0.66, 0.06, 0.66, L.hatDark, g, 0, 0.3, 0); for (let i = 0; i < 3; i++) { const p = B.box(0.5 - i * 0.12, 0.22, 0.03, i % 2 ? L.pom : L.hat, g, 0, 0.44 + i * 0.12, 0.12 - i * 0.12); p.rotation.x = -0.3; } },
  back(B, g) { const bk = B.group(g, 0, -0.2, -0.2); B.box(0.5, 0.6, 0.06, 0xe8443a, bk, -0.12, 0, 0).rotation.y = 0.35; B.box(0.5, 0.6, 0.06, 0xe8443a, bk, 0.12, 0, 0).rotation.y = -0.35; B.box(0.3, 0.3, 0.03, 0xfff6dc, bk, 0, 0.05, -0.12); } };
export const applyRetro = (defs) => retroData('fold', defs, { legends: LEGENDS, looks: { fold_crane: CRANE, fold_popup: POPUP },
  structural: ['fold_cw_pinwheel', 'fold_cw_orbit', 'fold_cw_notes', 'fold_cw_plane', 'fold_cw_punch', 'fold_cw_shredder'] });
