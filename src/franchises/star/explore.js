// Starhopper Squadron exploration pieces on the quest (Metroidvania) kit. Owner: w4_star.
// Uses ONLY the franchise-facing API in src/parts/kit_quest.js (never the kit chunk). Every id is mv_star_* so a level using one
// loads the quest kit. Abilities: the two power suits double as abilities (pickup = suit + ability kept for gates).
import { defineAbility, defineKeyItem, registerGateStyle, mvGate, mvPickup, mvBreakable } from '../../parts/kit_quest.js';

registerGateStyle('star', { label: 'Starship hull', frame: 0xe6ebf3, trim: 0x3a4a86, glow: 0x39e6ff, stone: 'metal', shape: 'slab', breakFx: 'sparks', sound: 'clank' });

defineAbility({ id: 'star_comet', label: 'Comet Suit', color: 0xff8a2a, icon: 'dash', kind: 'suit', suit: 'star_comet', franchise: 'star',
  verb: 'Press {action} in mid-air to streak 6 m ahead; hitting a foe refunds the dash', blurb: 'A flight suit with a tail of comet-fire: an air dash that bowls foes over.', gateWord: 'thruster gaps' });
defineAbility({ id: 'star_moonwalk', label: 'Moonwalk Suit', color: 0x9ad8ff, icon: 'double_jump', kind: 'suit', suit: 'star_moonwalk', franchise: 'star',
  verb: 'Jumps go higher and fall slower; press {jump} again in mid-air for one Moon Kick', blurb: 'Low-gravity boots and a bubble helmet. Reaches gravity-locked ledges.', gateWord: 'gravity locks' });

defineKeyItem({ id: 'star_ion_key', label: 'Ion Keycard', color: 0x39e6ff, icon: 'key', franchise: 'star', blurb: 'A humming keycard. Opens cyan airlock seals.' });
defineKeyItem({ id: 'star_black_box', label: 'Black Box', color: 0xff9a3a, icon: 'save', franchise: 'star', blurb: 'The flight recorder of a lost scout. Its signal unseals the reactor deck.' });

const F = 'star';
export const EXPLORE = [
  mvGate({ id: 'mv_star_airlock', label: 'Airlock Seal', franchise: F, kind: 'door', need: 'item:star_ion_key', size: [4, 4.4], tags: ['star', 'airlock', 'keycard'],
    description: 'A heavy hull airlock that slides down when the hero carries the Ion Keycard' }),
  mvGate({ id: 'mv_star_gravity_lock', label: 'Gravity Lock', franchise: F, kind: 'barrier', need: 'ability:star_moonwalk', size: [4, 5], tags: ['star', 'gravity', 'suit'],
    description: 'A shimmering gravity field: only a hero who has found the Moonwalk Suit can wade through' }),
  mvGate({ id: 'mv_star_reactor_seal', label: 'Reactor Seal', franchise: F, kind: 'door', need: 'item:star_black_box + ability:star_comet', size: [5, 5], tags: ['star', 'reactor'],
    description: 'Needs the Black Box signal and the Comet Suit to unseal' }),
  mvGate({ id: 'mv_star_boss_hatch', label: 'Boss Hatch', franchise: F, kind: 'seal', need: 'boss:The Hollow Moon', size: [4.5, 4.5], tags: ['star', 'boss'],
    description: 'Opens once the Hollow Moon is defeated' }),
  mvGate({ id: 'mv_star_hull_breach', label: 'Hull Breach Plate', franchise: F, kind: 'crack_floor', tags: ['star', 'floor', 'pound'],
    description: 'Cracked deck plating: a ground pound punches through to the deck below' }),
  mvGate({ id: 'mv_star_thruster_panel', label: 'Thruster Panel', franchise: F, kind: 'rush_panel', tags: ['star', 'dash'],
    description: 'A loose orange thruster cowling: dash into it to blow it out' }),
  mvPickup({ id: 'mv_star_comet_pod', base: 'pod', label: 'Comet Suit Pod', franchise: F, grant: 'ability:star_comet', tags: ['star', 'suit'], description: 'Grants the Comet Suit (and its air dash) for good' }),
  mvPickup({ id: 'mv_star_moonwalk_pod', base: 'pod', label: 'Moonwalk Suit Pod', franchise: F, grant: 'ability:star_moonwalk', tags: ['star', 'suit'], description: 'Grants the Moonwalk Suit (low gravity, Moon Kick) for good' }),
  mvPickup({ id: 'mv_star_ion_key', look: 'card', label: 'Ion Keycard', franchise: F, grant: 'item:star_ion_key', tags: ['star', 'key'], description: 'Opens Airlock Seals' }),
  mvPickup({ id: 'mv_star_black_box', look: 'black_box', label: 'Black Box', franchise: F, grant: 'item:star_black_box', tags: ['star', 'key'], description: 'Opens the Reactor Seal together with the Comet Suit' }),
  mvPickup({ id: 'mv_star_power_cell', label: 'Spare Power Cell', franchise: F, grant: 'energy', tags: ['star'], description: '+1 suit energy' }),
  mvBreakable({ id: 'mv_star_loose_plate', label: 'Loose Hull Plate', franchise: F, by: 'any', size: [3, 3, 0.8], look: 'metal', face: 'hull', tags: ['star', 'secret'],
    description: 'A rattling hull plate hiding a crawlspace: hit it any way to knock it out' }),
];
