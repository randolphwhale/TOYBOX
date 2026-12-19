import { softGlassShadows } from '../_shared/fkit.js';
// Franchise module, wired by the integrator after wave 2.
// Franchise stream "star" owns everything under src/franchises/star/ ("Starhopper Squadron"). See CONTRACTS2.md.
// Phase S0 scaffold: one sample scenery part using the franchise palette (fkit). Replace / extend freely.
import { box } from '../../collision/shapes.js';
import { fkit } from '../_shared/fkit.js';

import { ENEMIES as enemies_ENEMIES } from './enemies.js';
import { WEAPONS as gear_WEAPONS } from './gear.js';
import { SPELLS as gear_SPELLS } from './gear.js';
import { ITEMS as items_ITEMS } from './items.js';
import { PROPS as items_PROPS } from './items.js';
import { LAND as land_LAND } from './land.js';
import { MECHS as mechs_MECHS } from './mechs.js';
import { PROJECTILES as projectiles_PROJECTILES } from './projectiles.js';
import { COSTUMES as COSTUMES_ } from './gear.js';
import vehicles_default, { costumes as vehicleCostumes } from './vehicles.js';
import { showcase } from './showcase.js';
import { COURSE } from './course.js';
import { SHAPES } from './shapes.js';
import { VOID } from './void.js';
import { GRAVITY } from './gravity.js';
import { RIDES } from './rides.js';
import { SUIT_PICKUPS } from './suits.js';
import { CREW, BOSSES } from './crew.js';
import { EXPLORE } from './explore.js';
import { starLevels } from './levels.js';
import { KART_PIECES } from './kart.js';
import { applyRetro } from './retro_data.js';

export { showcase };
export const showcases = () => starLevels();

const sample = {
  id: 'star_hull_plate', category: 'land', label: 'Hull Plate', description: 'Riveted white hull plate with signal-orange trim and a cyan glow strip',
  size: [4, 1, 4], scaleMode: 'xyz', tier: 0, tags: ['scenery'], props: {},
  buildMesh(part, kit) {
    const F = fkit(kit, 'star');
    const g = kit.group();
    g.add(F.panel(4, 0.9, 4, 'hull', 0.08));
    for (const s of [-1, 1]) { const t = F.trim(4.04, 0.12, 0.16, 'accent'); t.position.set(0, 0.7, s * 1.94); g.add(t); }
    const strip = F.glowStrip(3.2, 'glow', 0.07); strip.position.set(0, 0.9, 0); g.add(strip);
    const navy = F.panel(1.4, 0.06, 1.4, 'navy', 0.03); navy.position.set(1.0, 0.9, -1.0); g.add(navy);
    for (const [x, z] of [[-1.7, -1.7], [1.7, -1.7], [-1.7, 1.7], [1.7, 1.7]]) { const r = kit.sphere(0.07, F.m('metal')); r.position.set(x, 0.86, z); g.add(r); }
    return g;
  },
  colliders: () => [box(4, 0.9, 4)],
};

const ALL = [sample, ...COURSE, ...SHAPES, ...VOID, ...GRAVITY, ...RIDES, ...KART_PIECES, ...SUIT_PICKUPS, ...CREW, ...BOSSES, ...EXPLORE, ...vehicles_default, ...(Array.isArray(enemies_ENEMIES) ? enemies_ENEMIES : Object.values(enemies_ENEMIES || {})), ...(Array.isArray(gear_WEAPONS) ? gear_WEAPONS : Object.values(gear_WEAPONS || {})), ...(Array.isArray(gear_SPELLS) ? gear_SPELLS : Object.values(gear_SPELLS || {})), ...(Array.isArray(items_ITEMS) ? items_ITEMS : Object.values(items_ITEMS || {})), ...(Array.isArray(items_PROPS) ? items_PROPS : Object.values(items_PROPS || {})), ...(Array.isArray(land_LAND) ? land_LAND : Object.values(land_LAND || {})), ...(Array.isArray(mechs_MECHS) ? mechs_MECHS : Object.values(mechs_MECHS || {})), ...(Array.isArray(projectiles_PROJECTILES) ? projectiles_PROJECTILES : Object.values(projectiles_PROJECTILES || {}))];
applyRetro(ALL); // Wave 4B registry data: legends, suit looks, structural clockwork, quest givers, boss-bar names (w4_retro)
softGlassShadows(ALL);
export default { id: 'star', defs: ALL, weapons: [], spells: [], costumes: [...(Array.isArray(COSTUMES_) ? COSTUMES_ : []), ...vehicleCostumes].filter(Boolean), showcase };
