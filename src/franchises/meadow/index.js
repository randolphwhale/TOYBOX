import gravityParts from '../../parts/gravity.js';
// S4 owns. Franchise #1 "Wobble Meadows" = the original PLAN.md parts (ids unprefixed, files stay in src/parts/).
import land from '../../parts/land.js';
import water from '../../parts/water.js';
import newWater from '../../parts/newWater.js';
import items from '../../parts/items.js';
import wardrobe from '../../parts/wardrobe.js';
import pickups from '../../parts/pickups.js';
import enemies from '../../parts/enemies.js';
import wobbler from '../../parts/wobbler.js';
import townsfolk from '../../parts/townsfolk.js';
import training from '../../parts/training.js';
import projectiles from '../../parts/projectiles.js';
import contraptions from '../../parts/contraptions.js';
import obstacles from '../../parts/obstacles.js';
import vehicles from '../../parts/vehicles.js';
import baseCombat from '../_base/combat.js';
import baseMagic from '../_base/magic.js';
import baseTravel from '../_base/travel.js';
import w3_logic from '../_base/logic.js';
import w3_quests from '../_base/quests.js';
import w3_games from '../_base/games.js';
import w3_worldfx from '../_base/worldfx.js';
import w3_fun from '../_base/fun.js';
import w3_creatures from '../_base/creatures.js';
/* @eager-begin: Node only (pack bodies, src/packs/config.js; vite strips every block of this file) */
import w6_party from '../_base/w6_party.js';
import w6_volley from '../_base/w6_volley.js';
import w6_scorecards from '../_base/w6_scorecards.js';
/* @eager-end */
import w6_mods from '../_base/w6_mods.js';
/* @eager-begin: Node only (pack bodies, src/packs/config.js; vite strips every block of this file) */
import w6_fusion from '../_base/w6_fusion.js';
import w6_style from '../_base/w6_style.js';
import w6_stable from '../_base/w6_stable.js';
/* @eager-end */
import w6_stickers from '../_base/w6_stickers.js';
/* @eager-begin: Node only (pack bodies, src/packs/config.js; vite strips every block of this file) */
import w6_boxgen from '../_base/w6_boxgen.js';
import w7_hub from '../_base/w7_hub.js';
import w7_garage from '../_base/w7_garage.js';
import w7_dogfight from '../_base/w7_dogfight.js';
import w7_satchel from '../_base/w7_satchel.js';
import w7_hatchery from '../_base/w7_hatchery.js';
import w7_athletics from '../_base/w7_athletics.js';
import w7_heroes from '../_base/w7_heroes.js';
/* @eager-end */
import v3_climb from '../../parts/climb.js';
import v3_camera_parts from '../../parts/camera_parts.js';
import schoolParts from '../../parts/school_parts.js';
import v3_motion_parts from '../../parts/motion_parts.js';
import v3_logic_parts from '../../parts/logic_parts.js';
import v3_volumes from '../../parts/volumes.js';
import v3_game_parts from '../../parts/game_parts.js';
import v3_terrain_parts from '../../parts/terrain_parts.js';
import kit_vehicles from '../../parts/kit_vehicles.js';
/* @eager-begin: Node only (pack bodies, src/packs/config.js; vite strips every block of this file) */
import kit_kart_track from '../../parts/kit_kart_track.js';
import kit_kart_race from '../../parts/kit_kart_race.js';
import kit_battle from '../../parts/kit_battle.js';
import kit_cards from '../../parts/kit_cards.js';
import kit_home from '../../parts/kit_home.js';
import kit_rpg from '../../parts/kit_rpg.js';
import kit_challenge from '../../parts/kit_challenge.js';
/* @eager-end */
import kit_suits from '../../parts/kit_suits.js';
import kit_combat from '../../parts/kit_combat.js';
/* @eager-begin: Node only (pack bodies, src/packs/config.js; vite strips every block of this file) */
import kit_quest from '../../parts/kit_quest.js';
import kit_view from '../../parts/kit_view.js';
import kit_mode from '../../parts/kit_mode.js';
import kit_puzzle from '../../parts/kit_puzzle.js';
/* @eager-end */
import { showcase } from './showcase.js';
import meadow_v4 from './v4/index.js';
/* @eager-begin: Node only */
const EAGER = { w6_party, w6_volley, w6_scorecards, w6_fusion, w6_style, w6_stable, w6_boxgen, w7_hub, w7_garage, w7_dogfight, w7_satchel, w7_hatchery, w7_athletics, w7_heroes, kit_kart_track, kit_kart_race, kit_battle, kit_cards, kit_home, kit_rpg, kit_challenge, kit_quest, kit_view, kit_mode, kit_puzzle };
/* @eager-end */
// G0.5: browser builds get the light stub defs of the pack files (their bodies load with the kit / extras chunks)
import { packStubs } from '../../packs/index.js';
const P = (key) => (EAGER ? EAGER[key] : packStubs(key) || []);

export { showcase };
// P3: meadow is the lazy chunk assets/meadow.js in the browser; src/franchises/index.js reads the special-showcase namespaces of the
// always-on part files from here (SPECIAL_SOURCES) instead of importing them itself (that kept them in app.js)
import * as quests_ns from '../_base/quests.js';
import * as games_ns from '../_base/games.js';
import * as logic_ns from '../_base/logic.js';
import * as w6_mods_ns from '../_base/w6_mods.js';
import * as w6_stickers_ns from '../_base/w6_stickers.js';
import * as kit_vehicles_ns from '../../parts/kit_vehicles.js';
import * as kit_suits_ns from '../../parts/kit_suits.js';
import * as kit_combat_ns from '../../parts/kit_combat.js';
export const SPECIAL_NS = { quests: quests_ns, games: games_ns, logic: logic_ns, w6_mods: w6_mods_ns, w6_stickers: w6_stickers_ns, kit_vehicles: kit_vehicles_ns, kit_suits: kit_suits_ns, kit_combat: kit_combat_ns };
export default { id: 'meadow', defs: [...gravityParts, ...land, ...water, ...newWater, ...items, ...wardrobe, ...pickups, ...enemies, ...wobbler, ...townsfolk, ...training, ...projectiles, ...contraptions, ...obstacles, ...vehicles, ...baseCombat, ...baseMagic, ...baseTravel, ...w3_logic, ...w3_quests, ...w3_games, ...w3_worldfx, ...w3_fun, ...w3_creatures, ...P('w6_party'), ...P('w6_volley'), ...P('w6_scorecards'), ...w6_mods, ...P('w6_fusion'), ...P('w6_style'), ...P('w6_stable'), ...w6_stickers, ...P('w6_boxgen'), ...P('w7_hub'), ...P('w7_garage'), ...P('w7_dogfight'), ...P('w7_satchel'), ...P('w7_hatchery'), ...P('w7_athletics'), ...P('w7_heroes'), ...v3_climb, ...v3_camera_parts, ...v3_motion_parts, ...schoolParts, ...v3_logic_parts, ...v3_volumes, ...v3_game_parts, ...v3_terrain_parts, ...kit_vehicles, ...P('kit_kart_track'), ...P('kit_kart_race'), ...P('kit_battle'), ...P('kit_cards'), ...P('kit_home'), ...P('kit_rpg'), ...P('kit_challenge'), ...kit_suits, ...kit_combat, ...P('kit_quest'), ...P('kit_view'), ...P('kit_mode'), ...P('kit_puzzle'), ...meadow_v4], weapons: [], spells: [], costumes: [] };
