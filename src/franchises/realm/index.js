// Franchise module, wired by the integrator after wave 2.
// Franchise stream "realm" owns everything under src/franchises/realm/ ("Emberhold"). See CONTRACTS2.md.
// Phase S0 scaffold: one sample scenery part using the franchise palette (fkit). Replace / extend freely.
import { box } from '../../collision/shapes.js';
import { fkit } from '../_shared/fkit.js';

import { BOSSES as bosses_BOSSES } from './bosses.js';
import { ENEMIES as enemies_ENEMIES } from './enemies.js';
import { PROJECTILES as gear_PROJECTILES } from './gear.js';
import { WEAPONS as gear_WEAPONS } from './gear.js';
import { LAND as land_LAND } from './land.js';
import { SPELL_PROJECTILES as spells_SPELL_PROJECTILES } from './spells.js';
import { SPELLS as spells_SPELLS } from './spells.js';
import { SUMMONS as summons_SUMMONS } from './summons.js';
import { ITEMS as items_ITEMS } from './items.js';
import { MECHS as mechs_MECHS } from './mechs.js';
import { MOUNTS as mounts_MOUNTS, COSTUMES as mounts_COSTUMES } from './mounts.js';
import { showcase as baseShowcase } from './showcase.js';
import { rampartRun, emberholdKeep, sunkenDungeon, siegeOfGrimgate } from './showcases2.js';
import { ENEMIES2, REACTIVE, HELPERS } from './enemies2.js';
import { QUEST_PARTS, DUNGEON, PUZZLE_SKINS } from './dungeon.js';
import { SIEGE } from './siege.js';
import { SUIT_DEFS } from './suits.js';
import { BOSSES2 } from './bosses2.js';
import { RIDES2 } from './rides.js';
import { SHAPES, LAND2 } from './land2.js';
import { KART_PIECES, grimgateGauntlet } from './kart.js';
import { TOWNSFOLK, REALM_RPG } from './town.js';
import { defineLootTable } from '../../systems/kitdata.js';
// W4: the realm loot tables work in every level (rpg kit lookup: level.ext.rpg.loot, then these, then built-ins)
for (const [name, table] of Object.entries(REALM_RPG.loot || {})) defineLootTable('realm', name, table);
let _sc = null;
// cached: The Ember Crown first (unchanged), then the Wave 4 showcases: tight course, ability-gated exploration + RPG town, the two
// signature genres (top-down dungeon, siege defence) and the kart track
export const showcase = () => (_sc ||= [...[].concat(baseShowcase), rampartRun(), emberholdKeep(), sunkenDungeon(), siegeOfGrimgate(), grimgateGauntlet()]);

const sample = {
  id: 'realm_rune_stone', category: 'land', label: 'Rune Stone', description: 'Old standing stone carved with a glowing purple rune',
  size: [1.2, 2.2, 0.8], scaleMode: 'xyz', tier: 0, tags: ['scenery'], props: {},
  buildMesh(part, kit) {
    const F = fkit(kit, 'realm');
    const g = kit.group();
    const st = F.panel(1.1, 2.1, 0.7, 'stone', 0.2); g.add(st);
    const cap = F.panel(1.2, 0.2, 0.8, 'dark', 0.06); cap.position.y = 2.0; g.add(cap);
    const rune = kit.box(0.12, 0.9, 0.04, F.m('purple', { emissive: F.pal.purple, emissiveIntensity: 0.9 })); rune.position.set(0, 0.6, 0.36); g.add(rune);
    for (const s of [-1, 1]) { const arm = kit.box(0.5, 0.1, 0.04, F.m('purple', { emissive: F.pal.purple, emissiveIntensity: 0.9 })); arm.position.set(0, 1.1, 0.36); arm.rotation.z = s * 0.6; g.add(arm); }
    const moss = kit.blob(0.35, F.m('green'), undefined, 1.4, 0.4, 1.2); moss.position.set(-0.2, 0, 0.1); g.add(moss);
    return g;
  },
  colliders: () => [box(1.1, 2.2, 0.7)],
};

const ALL = [sample, ...(Array.isArray(bosses_BOSSES) ? bosses_BOSSES : Object.values(bosses_BOSSES || {})), ...(Array.isArray(enemies_ENEMIES) ? enemies_ENEMIES : Object.values(enemies_ENEMIES || {})), ...(Array.isArray(gear_PROJECTILES) ? gear_PROJECTILES : Object.values(gear_PROJECTILES || {})), ...(Array.isArray(gear_WEAPONS) ? gear_WEAPONS : Object.values(gear_WEAPONS || {})), ...(Array.isArray(land_LAND) ? land_LAND : Object.values(land_LAND || {})), ...(Array.isArray(spells_SPELL_PROJECTILES) ? spells_SPELL_PROJECTILES : Object.values(spells_SPELL_PROJECTILES || {})), ...(Array.isArray(spells_SPELLS) ? spells_SPELLS : Object.values(spells_SPELLS || {})), ...(Array.isArray(summons_SUMMONS) ? summons_SUMMONS : Object.values(summons_SUMMONS || {})), ...items_ITEMS, ...mechs_MECHS, ...mounts_MOUNTS, ...ENEMIES2, ...REACTIVE, ...HELPERS, ...QUEST_PARTS, ...DUNGEON, ...PUZZLE_SKINS, ...SIEGE, ...SUIT_DEFS, ...BOSSES2, ...RIDES2, ...SHAPES, ...LAND2, ...KART_PIECES, ...TOWNSFOLK].filter(Boolean);
export default { id: 'realm', defs: ALL, weapons: [], spells: [], costumes: mounts_COSTUMES.filter(Boolean), showcase };
