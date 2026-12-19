import { registry } from '../../registry.js';
export async function showcaseLevel(name) {
  const level = await registry.showcaseLevel(name);
  const counts = new Map();
  for (const p of level.parts) {
    const n = (counts.get(p.type) || 0) + 1;
    counts.set(p.type, n);
    if (/^(coin|bonus_star|star_coin|red_coin|gem|heart_piece)$/.test(p.type)) {
      (p.props ??= {}).$pid ||= p.type + '-' + n;
    }
  }
  return level;
}
