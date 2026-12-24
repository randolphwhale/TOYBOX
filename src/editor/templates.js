// Stream F. Prefab groups ("Templates") that place several parts at once.
// Positions are relative to the template origin (bottom-centre, front = +Z). Parts whose type is not registered
// are skipped, and a template is hidden when fewer than half of its parts exist, so this stays generic.
import { newestPart } from '../systems/pieceEra.js';
const P = (type, pos, extra = {}) => newestPart({ type, pos, rot: extra.rot ?? 0, yaw: extra.yaw ?? 0, scale: extra.scale ?? [1, 1, 1], props: extra.props ?? {} });

export const TEMPLATES = [
  {
    id: 'tpl_coin_arch', label: 'Coin Arch', icon: 'coin', color: '#e5a000',
    description: 'Seven coins in a rainbow arch. Great over gaps and jumps.',
    parts: () => { const out = []; for (let i = 0; i <= 6; i++) { const a = (i / 6) * Math.PI; out.push(P('coin', [r(-Math.cos(a) * 3), r(Math.sin(a) * 2.6), 0])); } return out; },
  },
  {
    id: 'tpl_staircase', label: 'Staircase', icon: 'layers', color: '#3fb950',
    description: 'Four grassy steps climbing toward the front, a coin on each.',
    parts: () => { const out = []; for (let i = 0; i < 4; i++) { out.push(P('grass_block', [0, 0, i * 2], { scale: [1, i + 1, 1] })); out.push(P('coin', [0, i + 1.2, i * 2])); } return out; },
  },
  {
    id: 'tpl_gauntlet', label: 'Platform Gauntlet', icon: 'contraptions', color: '#8a5cf6',
    description: 'Two pads joined by three moving platforms swinging side to side over lava.',
    parts: () => [
      P('grass_block', [0, 0, 0], { scale: [1.5, 1, 1.5] }),
      P('moving_platform', [-2, 0.5, 4.5], { props: { offset: [4, 0, 0], speed: 3 } }),
      P('moving_platform', [2, 0.5, 8], { props: { offset: [-4, 0, 0], speed: 3.5 } }),
      P('moving_platform', [0, 0.5, 11.5], { props: { offset: [0, 2, 0], speed: 2.5 } }),
      P('grass_block', [0, 0, 16], { scale: [1.5, 1, 1.5] }),
      P('lava', [0, -1.5, 8], { scale: [2.5, 1, 2] }),
      P('coin', [0, 2.2, 4.5]), P('coin', [0, 2.2, 8]), P('coin', [0, 3.4, 11.5]),
    ],
  },
  {
    id: 'tpl_ambush', label: 'Enemy Ambush', icon: 'enemies', color: '#ef4b4b',
    description: 'A big field guarded by three Wobblers and a Ramrod, with a surprise box to help.',
    parts: () => [
      P('ground_slab', [0, 0, 0], { scale: [1.5, 1, 1.5] }),
      P('enemy_walker', [-3, 1, 2]), P('enemy_walker', [3, 1, 2]), P('enemy_walker', [0, 1, 4]),
      P('enemy_charger', [0, 1, -3.5], { rot: 0 }),
      P('item_box', [0, 3.5, -1]),
      P('coin', [-4, 1.2, -4]), P('coin', [4, 1.2, -4]), P('coin', [-4, 1.2, 4.5]), P('coin', [4, 1.2, 4.5]),
    ],
  },
  {
    id: 'tpl_island', label: 'Small Island', icon: 'water', color: '#1fa2f0',
    description: 'A round grassy island in a little lake, with a tree, flowers and coins.',
    parts: () => [
      P('water', [0, -0.5, 0], { scale: [4, 1, 4] }),
      P('cylinder', [0, -1, 0], { scale: [2.5, 1, 2.5] }),
      P('tree', [-1.2, 1, -1]), P('bush', [1.8, 1, 0.8]), P('flowers', [0.5, 1, 2]), P('flowers', [-2, 1, 1.4]),
      P('coin', [1.5, 1.6, -1.6]), P('coin', [0, 1.6, -2.6]), P('coin', [-0.2, 1.6, 0.6]),
    ],
  },
  {
    id: 'tpl_spring_hop', label: 'Spring Hop', icon: 'up', color: '#16a99c',
    description: 'A spring pad that launches you up to a floating ledge with a coin ring.',
    parts: () => [
      P('grass_block', [0, 0, 0], { scale: [2, 1, 2] }),
      P('spring', [0, 1, 1]),
      P('grass_block', [0, 6, -1], { scale: [1.5, 0.5, 1.5] }),
      P('coin_ring', [0, 3.5, 1]),
      P('heart', [0, 6.5, -1.5]),
    ],
  },
  {
    id: 'tpl_finish', label: 'Finish Podium', icon: 'flag', color: '#ff9a2e',
    description: 'A checkpoint flag and a stepped podium with the Goal Star on top.',
    parts: () => [
      P('grass_block', [0, 0, 0], { scale: [2, 1, 2] }),
      P('grass_block', [0, 1, 0.5], { scale: [1, 1, 1] }),
      P('goal_star', [0, 2, 0.5]),
      P('checkpoint', [-3, 1, 3]),
      P('big_coin', [2.5, 1.2, 3]),
    ],
  },
];
function r(v) { return Math.round(v * 100) / 100; }

// templates whose parts exist in this registry (unknown parts filtered out)
export function availableTemplates(registry) {
  const out = [];
  for (const t of TEMPLATES) {
    const all = t.parts(); const parts = all.filter((p) => registry.getDef(p.type) && !registry.getDef(p.type).hidden);
    if (parts.length && parts.length >= all.length / 2) out.push({ ...t, category: 'templates', isTemplate: true, parts });
  }
  return out;
}
