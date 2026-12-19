// meadow Wave 4 layer (stream w4_meadow, docs/V3_WAVE4.md + PLAN4 section 3): the challenge canon of classic obstacle courses,
// beanstalks and burrows. meadow/index.js spreads this list once; everything new lives under src/franchises/meadow/v4/**.
//   clockwork.js  11 course clockwork (enemy table at the top)      foes.js   3 foes + 2 minibosses + 2 bosses (Boss Builder cores)
//   mechs.js      19 mechanisms (beanstalk, burrow, bloom ... )        land.js   42 signature land / decor pieces + 3 soils
//   items.js      13 items, 2 power suits, 6 rides                    town.js   3 townsfolk, dialogues, quest chain, loot, 6 legend cards
//   kart.js       8 ribbon track pieces (registered when the kart pack lands; meadow is app.js and never imports a pack body)
//   showcases.js  Clockwork Clover (course), Tilly's Acres (explore), Sproutling Trail (starter pet-battle route), Windmill Whirl (kart)
import { extendPack, ensurePacks } from '../../../packs/index.js';
import { packNS } from '../../../packs/ns.js';
import { defineLootTable } from '../../../systems/kitdata.js';
import { CLOCKWORK_DEFS } from './clockwork.js';
import { FOE_DEFS, BOSS_DEFS } from './foes.js';
import { MECH_DEFS } from './mechs.js';
import { LAND_DEFS } from './land.js';
import { ITEM_DEFS, SUIT_DEFS, VEHICLE_DEFS } from './items.js';
import { TOWNSFOLK, LOOT, LEGENDS } from './town.js';
import { meadowKartPieces, KART_IDS } from './kart.js';

for (const [name, table] of Object.entries(LOOT)) defineLootTable('meadow', name, table);
export const MEADOW_LEGENDS = LEGENDS();

// kart pieces: browser -> when the kart pack lands, hand them to the registry's own pack listener as one more pack "file"
// (extensions run before registration); Node -> packs are eager, register at once
let kart = null;
const kartDefs = (ns) => (kart ||= meadowKartPieces(ns));
extendPack(({ pack, files }) => { if (pack === 'kart' && files?.kit_kart_track) files.meadow_v4_kart = { default: kartDefs(files.kit_kart_track) }; });
// until then the browser lists bare stubs (like src/packs/index.js packStubs) so levels keep their kt_meadow_* parts (LevelStore drops
// unknown types) and registry.ensureFor loads the kart pack; the registry swaps each stub for the real def when the pack lands
function stubBuild() { ensurePacks(['kart']); return null; }
const kartStubs = () => KART_IDS.map((id) => ({ id, label: id, category: 'stub', franchise: 'meadow', hidden: true, stub: true, pack: 'kart', kit: 'kart', buildMesh: stubBuild }));
const eagerKart = () => { const ns = packNS('kit_kart_track'); return ns?.registerTrackPiece ? kartDefs(ns) : kartStubs(); };

export const V4_DEFS = [...CLOCKWORK_DEFS, ...FOE_DEFS, ...BOSS_DEFS, ...MECH_DEFS, ...LAND_DEFS, ...ITEM_DEFS, ...SUIT_DEFS, ...VEHICLE_DEFS, ...TOWNSFOLK, ...eagerKart()].filter(Boolean);
export default V4_DEFS;
