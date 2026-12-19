// stomp Wave 4 EXPLORATION (Metroidvania) pieces, on the quest kit (src/parts/kit_quest.js factories; runtime via ctx.kits.quest).
//   Gate style  'stomp' (Toy-town: hazard-striped road barrier, traffic-light glow, collapses into toy blocks)
//   Abilities   kaiju_heart (Kaiju Heart: Brittle Facades crumble for you even at toy size), plus the built-in shrink (Pocket
//               Charm: mini tunnels, dollhouse doors, storm vents) and ground_pound (Anvil Drop: manhole covers)
//   Key items   city_seal (Key to the City: City Hall doors), corps_keycard (Corps Keycard: Corps barriers)
//   Quest parts mv_stomp_city_hall_door, mv_stomp_corps_barrier, mv_stomp_drain_pipe (mini tunnel), mv_stomp_manhole (crack floor),
//               mv_stomp_billboard_wall (secret wall), shrines and pickups (kaiju heart, pocket charm, anvil drop, the two key items,
//               a Hot-Dog Heart container)
import { defineAbility, defineKeyItem, registerGateStyle, mvGate, mvPickup, mvBreakable } from '../../parts/kit_quest.js';

const FR = 'stomp';
registerGateStyle(FR, { label: 'Toy-town barrier', frame: 0xffd23f, trim: 0x2b2b3a, glow: 0xff3b3b, stone: 'asphalt', shape: 'arch', breakFx: 'rubble', sound: 'crumble' });
export const KAIJU_HEART = defineAbility({ id: 'kaiju_heart', label: 'Kaiju Heart', color: 0x5fd35a, icon: 'ground_pound', kind: 'passive', franchise: FR, gateWord: 'brittle facades',
  verb: 'Barge into a cracked Brittle Facade at any size: it crumbles for you',
  blurb: 'A little green heart that beats like a giant\'s. Brittle Facades (cracked plaster shop fronts) give way when you barge into them.' });
defineKeyItem({ id: 'city_seal', label: 'Key to the City', color: 0xffd23f, icon: 'key', franchise: FR, blurb: 'A giant golden key from Mayor Plumtree. Opens City Hall doors.' });
defineKeyItem({ id: 'corps_keycard', label: 'Corps Keycard', color: 0x3f7fd8, icon: 'key', franchise: FR, blurb: 'A striped Defence Corps keycard. Opens Corps barriers.' });

const T = (o) => ({ ...o, franchise: FR, tags: ['stomp', 'exploration', ...(o.tags || [])] });
export const EXPLORE = [
  mvGate(T({ id: 'mv_stomp_city_hall_door', label: 'City Hall Door', kind: 'door', need: 'item:city_seal', size: [3, 4], tags: ['door', 'key', 'city hall'],
    description: 'The grand doors of City Hall: open for the Key to the City (change Needs for any other lock)' })),
  mvGate(T({ id: 'mv_stomp_corps_barrier', label: 'Corps Barrier', kind: 'barrier', need: 'item:corps_keycard', size: [4, 3], tags: ['barrier', 'corps', 'keycard'],
    description: 'A Defence Corps boom gate with a card reader: the Corps Keycard lifts it' })),
  mvGate(T({ id: 'mv_stomp_drain_pipe', label: 'Drain Pipe', kind: 'mini_tunnel', tags: ['tunnel', 'pipe', 'tiny'],
    description: 'A storm-drain pipe at kerb level: only a small hero (Pocket Charm) fits through' })),
  mvGate(T({ id: 'mv_stomp_manhole', label: 'Loose Manhole', kind: 'crack_floor', tags: ['manhole', 'pound', 'sewer'],
    description: 'A rattling manhole cover: an Anvil Drop knocks it through to the sewer below' })),
  mvBreakable(T({ id: 'mv_stomp_billboard_wall', label: 'Billboard Wall', by: 'any', size: [3, 3, 0.6], look: 'wood', face: 'poster', tags: ['secret', 'billboard'],
    description: 'A flimsy poster hoarding: any attack or dash tears it down. Hides alleys and secret rooms' })),
  mvPickup(T({ id: 'mv_stomp_kaiju_heart', label: 'Kaiju Heart Shrine', grant: 'ability:kaiju_heart', tags: ['ability', 'facade'], description: 'Grants the Kaiju Heart: Brittle Facades crumble for you at any size' })),
  mvPickup(T({ id: 'mv_stomp_pocket_charm', label: 'Pocket Charm Pedestal', grant: 'ability:shrink', tags: ['ability', 'tiny', 'shrink'], description: 'Grants the Pocket Charm (shrink at will): drain pipes, dollhouse doors and storm vents' })),
  mvPickup(T({ id: 'mv_stomp_anvil_drop', label: 'Anvil Drop Pedestal', grant: 'ability:ground_pound', tags: ['ability', 'pound'], description: 'Grants the Anvil Drop (ground pound): loose manholes give way' })),
  mvPickup(T({ id: 'mv_stomp_city_seal', label: 'Key to the City', grant: 'item:city_seal', tags: ['key item'], description: 'Key item: opens City Hall doors' })),
  mvPickup(T({ id: 'mv_stomp_corps_keycard', look: 'card', label: 'Corps Keycard', grant: 'item:corps_keycard', tags: ['key item'], description: 'Key item: opens Corps barriers' })),
  mvPickup(T({ id: 'mv_stomp_hotdog_heart', look: 'hotdog', label: 'Hot-Dog Heart', grant: 'heart', tags: ['heart'], description: '+1 max heart: the boulevard\'s famous foot-long' })),
];
