import { softGlassShadows } from '../_shared/fkit.js';
// Franchise module, wired by the integrator after wave 2.
// Franchise stream "volt" owns everything under src/franchises/volt/ ("Voltage City"). See CONTRACTS2.md.
// Phase S0 scaffold: one sample scenery part using the franchise palette (fkit). Replace / extend freely.
import { box } from '../../collision/shapes.js';
import { fkit } from '../_shared/fkit.js';

import enemies_default from './enemies.js';
import gear_default from './gear.js';
import items_default from './items.js';
import land_default from './land.js';
import mechs_default from './mechs.js';
import spells_default from './spells.js';
import vehicles_default, { costumes as vehicleCostumes } from './vehicles.js';
import props_default from './props.js';
import { buildShowcase } from './showcase.js';
// Wave 4 (w4_volt): clockwork roster, rails / wall-run / beat mechanisms, universal shapes + signature land, bosses, suits, quest
// gates, town, racing and the Wave 4 showcases
import { CLOCKWORK } from './cw.js';
import { RAILS } from './rails.js';
import { SHAPES, LAND2 } from './land2.js';
import { BOSSES2, ITEMS2 } from './bosses2.js';
import { SUIT_DEFS } from './suits.js';
import { QUEST_PARTS } from './explore.js';
import { TOWNSFOLK, LOOT, FURNITURE } from './town.js';
import { RIDES2, KART_PIECES, rushHourRing } from './kart.js';
import { lineOfTheNight, voltageCentral, basslineBoulevard } from './showcases2.js';
import { defineLootTable } from '../../systems/kitdata.js';
// the franchise loot tables work in every level (rpg kit lookup: level.ext.rpg.loot, then these, then built-ins)
for (const [name, table] of Object.entries(LOOT || {})) defineLootTable('volt', name, table);

const sample = {
  id: 'volt_neon_barrier', category: 'land', label: 'Neon Barrier', description: 'Asphalt-black traffic barrier lined with magenta and cyan neon',
  size: [3, 1, 0.8], scaleMode: 'xyz', tier: 0, tags: ['scenery'], props: {},
  buildMesh(part, kit) {
    const F = fkit(kit, 'volt');
    const g = kit.group();
    const base = F.panel(3, 0.3, 0.8, 'asphalt', 0.05); g.add(base);
    const wall = F.panel(2.9, 0.7, 0.35, 'dark', 0.06); wall.position.y = 0.3; g.add(wall);
    const a = F.glowStrip(2.8, 'magenta', 0.07); a.position.set(0, 0.85, 0.18); g.add(a);
    const b = F.glowStrip(2.8, 'cyan', 0.07); b.position.set(0, 0.55, 0.18); g.add(b);
    for (const x of [-1.2, 1.2]) { const s = F.trim(0.2, 0.72, 0.37, 'acid'); s.position.set(x, 0.3, 0); g.add(s); }
    return g;
  },
  colliders: () => [box(3, 0.3, 0.8), box(2.9, 1, 0.37)],
};

const flat = (a) => (Array.isArray(a) ? a : Object.values(a || {})).filter(Boolean);
// <fr>_token / <fr>_token_capsule are provided for every franchise by _base/magic.js (registered first); skip ours
const SHARED = new Set(['volt_token', 'volt_token_capsule']);
const ALL = [...new Set([sample, ...flat(props_default), ...flat(enemies_default), ...flat(gear_default), ...flat(items_default), ...flat(land_default), ...flat(mechs_default), ...flat(spells_default), ...flat(vehicles_default),
  ...flat(CLOCKWORK), ...flat(RAILS), ...flat(SHAPES), ...flat(LAND2), ...flat(BOSSES2), ...flat(ITEMS2), ...flat(SUIT_DEFS), ...flat(QUEST_PARTS), ...flat(TOWNSFOLK), ...flat(FURNITURE), ...flat(RIDES2), ...flat(KART_PIECES)])].filter((d) => d && !SHARED.has(d.id));
softGlassShadows(ALL);
let _sc = null;
// cached: Voltage City rooftop run first (unchanged), then the Wave 4 showcases: tight course, exploration + RPG town, side-scroller
// rhythm run, kart race
export const showcase = () => (_sc ||= [buildShowcase(), lineOfTheNight(), voltageCentral(), basslineBoulevard(), rushHourRing()]);
export default { id: 'volt', defs: ALL, weapons: [], spells: [], costumes: (vehicleCostumes || []).filter(Boolean), showcase };
