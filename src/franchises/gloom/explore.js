// gloom Wave 4 EXPLORATION (Metroidvania) pieces on the quest kit (src/parts/kit_quest.js factories; runtime via ctx.kits.quest).
//   Gate style  'gloom' (Haunted manor: black iron frame, violet trim, green wisp glow; bursts into ghostly sparkles)
//   Abilities   gloom_ghost_sheet (Ghost Sheet: wears the suit; Sheeted Doors let a ghost through), gloom_lamplighter (Lamplighter
//               Coat: wears the suit; Wick Seals light and open), gloom_raven_sight (Raven Sight: passive; Raven Doors know you)
//   Key items   gloom_crypt_key (Crypt Doors), gloom_attic_key (Attic Hatch)
//   Parts       mv_gloom_crypt_door, mv_gloom_attic_hatch, mv_gloom_sheeted_door, mv_gloom_wick_seal, mv_gloom_raven_door,
//               mv_gloom_rotten_floor (crack floor: Anvil Drop), mv_gloom_mousehole (mini tunnel), mv_gloom_veil_curtain (phase veil),
//               mv_gloom_hidden_shelf (hidden ledge: Truesight), mv_gloom_portrait_wall (secret wall), shrines + pickups
import { defineAbility, defineKeyItem, registerGateStyle, mvGate, mvPickup, mvBreakable } from '../../parts/kit_quest.js';

const FR = 'gloom';
registerGateStyle(FR, { label: 'Haunted manor', frame: 0x241638, trim: 0x6b3fa0, glow: 0x8cff6a, stone: 'wood', shape: 'arch', breakFx: 'shards', sound: 'chime' });
export const GHOST_AB = defineAbility({ id: 'gloom_ghost_sheet', label: 'Ghost Sheet', color: 0xf2eeff, icon: 'suit', kind: 'suit', suit: 'gloom_ghost_sheet', franchise: FR, gateWord: 'sheeted doors',
  verb: 'Hold {jump} to float down; press {action} to phase through Ghost Walls; stand still and watchers cannot see you', blurb: 'A bedsheet with two eye holes. Ghosts wave you through their doors.' });
export const LAMP_AB = defineAbility({ id: 'gloom_lamplighter', label: 'Lamplighter Coat', color: 0xffc24a, icon: 'suit', kind: 'suit', suit: 'gloom_lamplighter', franchise: FR, gateWord: 'wick seals',
  verb: 'You are a walking light: Dark Floors firm up round you, candles you touch catch. Press {action} to light-dash. Wick Seals open', blurb: 'The old lamplighter\'s coat and pole. Every wick in the manor wants to burn for you.' });
export const RAVEN_AB = defineAbility({ id: 'gloom_raven_sight', label: 'Raven Sight', color: 0x6a5aa8, icon: 'reveal', kind: 'passive', franchise: FR, gateWord: 'raven doors',
  verb: 'The ravens of the manor know you: Raven Doors open as you walk up', blurb: 'A raven feather tucked behind your ear. The birds that guard the old doors let you pass.' });
defineKeyItem({ id: 'gloom_crypt_key', label: 'Crypt Key', color: 0x8cff6a, icon: 'key', franchise: FR, blurb: 'A green-rusted iron key shaped like a bat. Opens Crypt Doors.' });
defineKeyItem({ id: 'gloom_attic_key', label: 'Attic Key', color: 0xff8c1a, icon: 'key', franchise: FR, blurb: 'A tiny brass key on a pumpkin ribbon. The Attic Hatch drops its ladder for it.' });

const T = (o) => ({ ...o, franchise: FR, tags: ['gloom', 'spooky', 'exploration', ...(o.tags || [])] });
export const QUEST_PARTS = [
  mvGate(T({ id: 'mv_gloom_crypt_door', label: 'Crypt Door', kind: 'door', need: 'item:gloom_crypt_key', size: [3, 4], tags: ['door', 'key', 'crypt'],
    description: 'A carved stone crypt door with a bat-shaped keyhole: opens for the Crypt Key (change Needs for any other lock)' })),
  mvGate(T({ id: 'mv_gloom_attic_hatch', label: 'Attic Hatch', kind: 'portcullis', need: 'item:gloom_attic_key', size: [3, 3.5], tags: ['attic', 'key', 'hatch'],
    description: 'A barred attic hatch: the bars lift for the Attic Key' })),
  mvGate(T({ id: 'mv_gloom_sheeted_door', label: 'Sheeted Door', kind: 'barrier', need: 'ability:gloom_ghost_sheet', size: [3, 4], tags: ['ghost', 'suit', 'sheet'],
    description: 'A doorway hung with a thick ghostly drape: only someone wearing the Ghost Sheet is let through' })),
  mvGate(T({ id: 'mv_gloom_wick_seal', label: 'Wick Seal', kind: 'seal', need: 'ability:gloom_lamplighter', size: [3, 3.5], tags: ['light', 'candle', 'suit'],
    description: 'A door sealed by a ring of dead wicks: the Lamplighter Coat lights them and the seal opens' })),
  mvGate(T({ id: 'mv_gloom_raven_door', label: 'Raven Door', kind: 'door', need: 'ability:gloom_raven_sight', size: [3, 4], tags: ['raven', 'bird'],
    description: 'An old oak door with two carved ravens: they open it for anyone with Raven Sight' })),
  mvGate(T({ id: 'mv_gloom_rotten_floor', label: 'Rotten Floorboards', kind: 'crack_floor', tags: ['floor', 'pound', 'cellar'],
    description: 'Worm-eaten floorboards over the cellar: an Anvil Drop crashes through to the room below' })),
  mvGate(T({ id: 'mv_gloom_mousehole', label: 'Mousehole', kind: 'mini_tunnel', tags: ['tunnel', 'small', 'mouse'],
    description: 'An arched mousehole in the skirting board: only a small hero (Pocket Charm) fits through' })),
  mvGate(T({ id: 'mv_gloom_veil_curtain', label: 'Veil Curtain', kind: 'phase_veil', tags: ['veil', 'ghost', 'curtain'],
    description: 'A curtain of shimmering violet veil between rooms: Veilstep walks straight through it' })),
  mvGate(T({ id: 'mv_gloom_hidden_shelf', label: 'Hidden Shelf', kind: 'hidden_ledge', tags: ['secret', 'shelf', 'ledge'],
    description: 'A bookshelf ledge that is only there in true light: the Truesight Lantern shows it' })),
  mvBreakable(T({ id: 'mv_gloom_portrait_wall', label: 'Portrait Wall', by: 'any', size: [3, 3, 0.6], look: 'brick', face: 'portrait', tags: ['secret', 'portrait', 'wall'],
    description: 'A wall behind a suspicious portrait: any attack or dash knocks it in. Hides shortcuts and secret rooms' })),
  mvPickup(T({ id: 'mv_gloom_ghost_sheet_shrine', base: 'linen_chest', label: 'Ghost Sheet Linen Chest', grant: 'ability:gloom_ghost_sheet', tags: ['suit', 'ghost'], description: 'Grants the Ghost Sheet (float, phase, vanish; Sheeted Doors)' })),
  mvPickup(T({ id: 'mv_gloom_lamplighter_shrine', base: 'stand', label: 'Lamplighter Coat Stand', grant: 'ability:gloom_lamplighter', tags: ['suit', 'light'], description: 'Grants the Lamplighter Coat (walking light, light-dash; Wick Seals)' })),
  mvPickup(T({ id: 'mv_gloom_raven_shrine', base: 'perch', label: 'Raven Perch', grant: 'ability:gloom_raven_sight', tags: ['raven'], description: 'Grants Raven Sight: Raven Doors open for you' })),
  mvPickup(T({ id: 'mv_gloom_crypt_key', label: 'Crypt Key', grant: 'item:gloom_crypt_key', tags: ['key item'], description: 'Key item: opens Crypt Doors' })),
  mvPickup(T({ id: 'mv_gloom_attic_key', label: 'Attic Key', grant: 'item:gloom_attic_key', tags: ['key item'], description: 'Key item: opens the Attic Hatch' })),
  mvPickup(T({ id: 'mv_gloom_heart_locket', look: 'locket', label: 'Heart Locket', grant: 'heart', tags: ['heart'], description: '+1 max heart: a silver locket that still beats' })),
].filter(Boolean);
