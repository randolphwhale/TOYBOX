import { softGlassShadows } from '../_shared/fkit.js';
// Franchise module, wired by the integrator after wave 2.
// Franchise stream "gloom" owns everything under src/franchises/gloom/ ("Gloomwick Hollow"). See CONTRACTS2.md.
// Phase S0 scaffold: one sample scenery part using the franchise palette (fkit). Replace / extend freely.
import { box } from '../../collision/shapes.js';
import { fkit } from '../_shared/fkit.js';

import { ENEMIES as enemies_ENEMIES } from './enemies.js';
import { FX as fx_FX } from './fx.js';
import { PROJECTILES as gear_PROJECTILES } from './gear.js';
import { WEAPONS as gear_WEAPONS } from './gear.js';
import { PROPS as gear_PROPS } from './gear.js';
import { ITEMS as items_ITEMS } from './items.js';
import { LAND as land_LAND } from './land.js';
import { SPELLS as spells_SPELLS } from './spells.js';
import { MOUNTS as vehicles_MOUNTS } from './vehicles.js';
import { COSTUMES as COSTUMES_ } from './vehicles.js';
import { MECHS as mechs_MECHS } from './mechs.js';
import { buildShowcase } from './showcase.js';
// Wave 4 (w4_gloom): light rules + mansion mechanisms, clockwork roster, universal shapes + signature land, bosses, suits, quest
// gates, puzzle skins, town + RPG + cards + furniture, racing, showcases (docs/V3_WAVE4.md). Never import src/parts/kit_* or
// src/kits/** here (the non-index files do, following the gulch pattern).
import { MANOR } from './manor.js';
import { CLOCKWORK } from './cw.js';
import { SHAPES, LAND2 } from './land2.js';
import { BOSSES2, ITEMS2 } from './bosses2.js';
import { SUIT_DEFS } from './suits.js';
import { QUEST_PARTS } from './explore.js';
import { PUZZLE_SKINS } from './puzzle.js';
import { TOWNSFOLK, LOOT, FURNITURE } from './town.js';
import { RIDES2, KART_PIECES, midnightManor } from './kart.js';
import { candleDash, gloomwickManor, moonbeamGallery } from './showcases2.js';
import { defineLootTable } from '../../systems/kitdata.js';
// the franchise loot tables work in every level (rpg kit lookup: level.ext.rpg.loot, then these, then built-ins)
for (const [name, table] of Object.entries(LOOT || {})) defineLootTable('gloom', name, table);

const sample = {
  id: 'gloom_gravestone', category: 'land', label: 'Gravestone', description: 'Friendly crooked gravestone with a soft green wisp glow',
  size: [1.2, 1.5, 0.6], scaleMode: 'xyz', tier: 0, tags: ['scenery'], props: {},
  buildMesh(part, kit) {
    const F = fkit(kit, 'gloom');
    const g = kit.group();
    const slab = F.panel(1.0, 1.1, 0.3, 'metal', 0.12); slab.rotation.z = 0.08; g.add(slab);
    const top = kit.cyl(0.5, 0.5, 0.3, F.m('metal'), 16); top.rotation.x = Math.PI / 2; top.position.set(-0.04, 1.1, -0.15); g.add(top);
    const mark = kit.box(0.5, 0.08, 0.04, F.m('bone')); mark.position.set(0, 0.75, 0.16); g.add(mark);
    const mark2 = kit.box(0.08, 0.4, 0.04, F.m('bone')); mark2.position.set(0, 0.6, 0.16); g.add(mark2);
    const wisp = kit.sphere(0.12, F.m('slime')); wisp.position.set(0.45, 1.3, 0.2); wisp.castShadow = false; g.add(wisp);
    const mound = kit.blob(0.5, F.m('dark'), undefined, 1.3, 0.3, 1); mound.position.z = 0.25; g.add(mound);
    const pump = kit.blob(0.16, F.m('pumpkin'), undefined, 1.2, 0.85, 1.2); pump.position.set(-0.45, 0, 0.35); g.add(pump);
    return g;
  },
  colliders: () => [box(1.0, 1.4, 0.4)],
};

const ALL = [sample, ...(Array.isArray(enemies_ENEMIES) ? enemies_ENEMIES : Object.values(enemies_ENEMIES || {})), ...(Array.isArray(fx_FX) ? fx_FX : Object.values(fx_FX || {})), ...(Array.isArray(gear_PROJECTILES) ? gear_PROJECTILES : Object.values(gear_PROJECTILES || {})), ...(Array.isArray(gear_WEAPONS) ? gear_WEAPONS : Object.values(gear_WEAPONS || {})), ...(Array.isArray(gear_PROPS) ? gear_PROPS : Object.values(gear_PROPS || {})), ...(Array.isArray(items_ITEMS) ? items_ITEMS : Object.values(items_ITEMS || {})), ...(Array.isArray(land_LAND) ? land_LAND : Object.values(land_LAND || {})), ...(Array.isArray(spells_SPELLS) ? spells_SPELLS : Object.values(spells_SPELLS || {})), ...(Array.isArray(vehicles_MOUNTS) ? vehicles_MOUNTS : Object.values(vehicles_MOUNTS || {})), ...mechs_MECHS,
  ...MANOR, ...CLOCKWORK, ...SHAPES, ...LAND2, ...BOSSES2, ...ITEMS2, ...SUIT_DEFS, ...QUEST_PARTS, ...PUZZLE_SKINS, ...TOWNSFOLK, ...FURNITURE, ...RIDES2, ...KART_PIECES].filter(Boolean);
// <fr>_token / <fr>_token_capsule are provided for every franchise by _base/magic.js (registered first); skip ours. Dedupe by id.
const SHARED = new Set(['gloom_token', 'gloom_token_capsule']);
const _seen = new Set();
const ALL_DEFS = ALL.filter((d) => d?.id && !SHARED.has(d.id) && !_seen.has(d.id) && _seen.add(d.id));
softGlassShadows(ALL_DEFS);
let _sc = null;
// cached: Lanterns & the Veil first (unchanged), then the Wave 4 showcases: tight course, exploration + RPG town, stealth + puzzle rooms, race
export const showcase = () => (_sc ||= [buildShowcase(), candleDash(), gloomwickManor(), moonbeamGallery(), midnightManor()]);
export default { id: 'gloom', defs: ALL_DEFS, weapons: [], spells: [], costumes: Array.isArray(COSTUMES_) ? COSTUMES_ : [], showcase };
