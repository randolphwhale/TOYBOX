// gulch Wave 4 EXPLORATION (Metroidvania) pieces on the quest kit (src/parts/kit_quest.js factories; runtime via ctx.kits.quest).
//   Gate style  'gulch' (Brass vault: riveted iron frame, brass trim, steam glow; bursts in sparks)
//   Abilities   gulch_blasting (Blasting License: Rockfalls give way to you), gulch_steamjack (Steamjack Rig: wears the suit;
//               Steam Valve gates turn for it), gulch_marshal (Marshal's Duster: wears the suit; Marshal's Seals open)
//   Key items   gulch_vault_key (Vault doors), gulch_rail_pass (Rail Gates)
//   Parts       mv_gulch_vault_door, mv_gulch_rail_gate, mv_gulch_rockfall, mv_gulch_steam_valve, mv_gulch_marshal_seal,
//               mv_gulch_rotten_boards (crack floor: Anvil Drop), mv_gulch_mine_crawl (mini tunnel), mv_gulch_saloon_panel (secret
//               wall), shrines + pickups (blasting license, steamjack rig, marshal's duster, vault key, rail pass, canteen heart)
import { defineAbility, defineKeyItem, registerGateStyle, mvGate, mvPickup, mvBreakable } from '../../parts/kit_quest.js';

const FR = 'gulch';
registerGateStyle(FR, { label: 'Brass vault', frame: 0x6a707a, trim: 0xd9a53a, glow: 0xffcf6e, stone: 'metal', shape: 'slab', breakFx: 'sparks', sound: 'clank' });
export const BLASTING = defineAbility({ id: 'gulch_blasting', label: 'Blasting License', color: 0xd8432e, icon: 'move', kind: 'passive', franchise: FR, gateWord: 'rockfalls',
  verb: 'Walk up to a Rockfall: you set a charge and it blows clear', blurb: 'A stamped, singed licence from the Mining Office. Rockfalls clear for you.' });
export const STEAMJACK_AB = defineAbility({ id: 'gulch_steamjack', label: 'Steamjack Rig', color: 0xd9a53a, icon: 'suit', kind: 'suit', suit: 'gulch_steamjack', franchise: FR, gateWord: 'steam valves',
  verb: 'Press {action} in mid-air for a steam-burst jump; Steam Valve gates turn for you', blurb: 'A boiler backpack: one steam-burst jump in mid-air, and steam valves open at your touch.' });
export const MARSHAL_AB = defineAbility({ id: 'gulch_marshal', label: "Marshal's Duster", color: 0x7a4a2a, icon: 'suit', kind: 'suit', suit: 'gulch_marshal', franchise: FR, gateWord: "marshal's seals",
  verb: 'Press {action} to throw a bola; Marshal\'s Seals open for the star you wear', blurb: 'The marshal\'s long coat and star. Bolas, and the town lets you through its sealed doors.' });
defineKeyItem({ id: 'gulch_vault_key', label: 'Vault Key', color: 0xffc61a, icon: 'key', franchise: FR, blurb: 'A heavy brass key with a combination dial. Opens Vault Doors.' });
defineKeyItem({ id: 'gulch_rail_pass', label: 'Rail Pass', color: 0x3aa6a0, icon: 'key', franchise: FR, blurb: 'A stamped tin pass of the Brasswater line. Rail Gates swing open for it.' });

const T = (o) => ({ ...o, franchise: FR, tags: ['gulch', 'western', 'exploration', ...(o.tags || [])] });
export const QUEST_PARTS = [
  mvGate(T({ id: 'mv_gulch_vault_door', label: 'Vault Door', kind: 'door', need: 'item:gulch_vault_key', size: [3, 4], tags: ['door', 'key', 'vault', 'bank'],
    description: 'A round-cornered bank vault door with a brass wheel: opens for the Vault Key (change Needs for any other lock)' })),
  mvGate(T({ id: 'mv_gulch_rail_gate', label: 'Rail Gate', kind: 'portcullis', need: 'item:gulch_rail_pass', size: [4, 4], tags: ['gate', 'rail', 'key'],
    description: 'A railyard gate of iron bars: it rises for the Rail Pass' })),
  mvGate(T({ id: 'mv_gulch_rockfall', label: 'Rockfall', kind: 'barrier', need: 'ability:gulch_blasting', size: [4, 4], tags: ['rock', 'blast', 'dynamite'],
    description: 'Fallen rock blocking a tunnel: only someone with a Blasting License can clear it' })),
  mvGate(T({ id: 'mv_gulch_steam_valve', label: 'Steam Valve Gate', kind: 'seal', need: 'ability:gulch_steamjack', size: [3, 3.5], tags: ['steam', 'valve', 'suit'],
    description: 'A pressure-sealed hatch: the Steamjack Rig turns its valve' })),
  mvGate(T({ id: 'mv_gulch_marshal_seal', label: "Marshal's Seal", kind: 'door', need: 'ability:gulch_marshal', size: [3, 4], tags: ['law', 'seal', 'suit'],
    description: 'The jailhouse door: it opens for whoever wears the Marshal\'s Duster' })),
  mvGate(T({ id: 'mv_gulch_rotten_boards', label: 'Rotten Boards', kind: 'crack_floor', tags: ['floor', 'pound', 'mine'],
    description: 'Worm-eaten mine boards over a shaft: an Anvil Drop crashes through to the level below' })),
  mvGate(T({ id: 'mv_gulch_mine_crawl', label: 'Mine Crawlway', kind: 'mini_tunnel', tags: ['tunnel', 'small', 'mine'],
    description: 'A rat-sized crawlway between mine shafts: only a small hero (Pocket Charm) fits' })),
  mvBreakable(T({ id: 'mv_gulch_saloon_panel', label: 'Loose Saloon Panel', by: 'any', size: [3, 3, 0.6], look: 'wood', face: 'planks', tags: ['secret', 'wood', 'wall'],
    description: 'A loose wall panel in a saloon or shack: any attack or dash knocks it in. Hides shortcuts and secret rooms' })),
  mvPickup(T({ id: 'mv_gulch_blasting_shrine', base: 'desk', label: 'Blasting License Desk', grant: 'ability:gulch_blasting', tags: ['blast'], description: 'Grants the Blasting License: Rockfalls clear for you' })),
  mvPickup(T({ id: 'mv_gulch_steamjack_shrine', base: 'stand', label: 'Steamjack Rig Stand', grant: 'ability:gulch_steamjack', tags: ['suit', 'steam'], description: 'Grants the Steamjack Rig (steam-burst jump, Steam Valve gates)' })),
  mvPickup(T({ id: 'mv_gulch_marshal_shrine', base: 'rack', label: "Marshal's Duster Rack", grant: 'ability:gulch_marshal', tags: ['suit', 'law'], description: "Grants the Marshal's Duster (bolas, Marshal's Seals)" })),
  mvPickup(T({ id: 'mv_gulch_vault_key', label: 'Vault Key', grant: 'item:gulch_vault_key', tags: ['key item'], description: 'Key item: opens Vault Doors' })),
  mvPickup(T({ id: 'mv_gulch_rail_pass', look: 'ticket', label: 'Rail Pass', grant: 'item:gulch_rail_pass', tags: ['key item'], description: 'Key item: opens Rail Gates' })),
  mvPickup(T({ id: 'mv_gulch_canteen_vessel', look: 'canteen', label: 'Bottomless Canteen', grant: 'heart', tags: ['heart'], description: '+1 max heart: a canteen that never runs dry' })),
].filter(Boolean);
