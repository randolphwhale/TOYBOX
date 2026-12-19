// volt Wave 4 EXPLORATION (Metroidvania) pieces on the quest kit (src/parts/kit_quest.js factories; runtime via ctx.kits.quest).
//   Gate style  'volt' (Neon shutter: asphalt frame, magenta trim, cyan glow; bursts in sparks)
//   Abilities   volt_circuit (Circuit Suit: wears the suit; Circuit Locks open for it), volt_skater (Skater Rig: wears the suit;
//               Speed Shutters lift for it), volt_hack (Root Access: Firewall Gates drop for you)
//   Key items   volt_metro_card (Turnstile Gates), volt_mixtape_master (the Club Door)
//   Parts       mv_volt_turnstile, mv_volt_club_door, mv_volt_firewall_gate, mv_volt_circuit_lock, mv_volt_speed_shutter,
//               mv_volt_glass_floor (crack floor: Anvil Drop), mv_volt_vent_crawl (mini tunnel), mv_volt_billboard_panel (secret wall),
//               mv_volt_rush_glass (rush panel: Comet Dash), shrines + pickups (Root Access, Circuit Suit, Skater Rig, Metro Card,
//               Master Mixtape, Battery Heart)
import { defineAbility, defineKeyItem, registerGateStyle, mvGate, mvPickup, mvBreakable } from '../../parts/kit_quest.js';

const FR = 'volt';
registerGateStyle(FR, { label: 'Neon shutter', frame: 0x2a2a36, trim: 0xff2fa8, glow: 0x2ff3ff, stone: 'metal', shape: 'slab', breakFx: 'sparks', sound: 'zap' });
export const HACK_AB = defineAbility({ id: 'volt_hack', label: 'Root Access', color: 0x2ff3ff, icon: 'move', kind: 'passive', franchise: FR, gateWord: 'firewalls',
  verb: 'Walk up to a Firewall Gate: your root access drops it', blurb: 'A stolen admin key burned into your glove. Firewall Gates drop for you.' });
export const CIRCUIT_AB = defineAbility({ id: 'volt_circuit', label: 'Circuit Suit', color: 0x2ff3ff, icon: 'suit', kind: 'suit', suit: 'volt_circuit', franchise: FR, gateWord: 'circuit locks',
  verb: 'Press {action} in mid-air for a neon air-dash; wall-runs last twice as long; Circuit Locks open for you', blurb: 'A glowing circuit bodysuit: longer wall-runs, an air-dash, and every Circuit Lock reads you as staff.' });
export const SKATER_AB = defineAbility({ id: 'volt_skater', label: 'Skater Rig', color: 0xe8ff3a, icon: 'suit', kind: 'suit', suit: 'volt_skater', franchise: FR, gateWord: 'speed shutters',
  verb: 'Press {action} for a kickflip ollie; you roll fast and keep your speed; Speed Shutters lift for you', blurb: 'Always-on skates and a helmet. Speed Shutters only open for something this fast.' });
defineKeyItem({ id: 'volt_metro_card', label: 'Metro Card', color: 0x2ff3ff, icon: 'key', franchise: FR, blurb: 'A holographic Metro Card. Turnstile Gates spin for it.' });
defineKeyItem({ id: 'volt_mixtape_master', label: 'Master Mixtape', color: 0xff2fa8, icon: 'key', franchise: FR, blurb: 'DJ Lark\'s master tape. The Club Door opens for whoever carries it.' });

const T = (o) => ({ ...o, franchise: FR, tags: ['volt', 'neon', 'exploration', ...(o.tags || [])] });
export const QUEST_PARTS = [
  mvGate(T({ id: 'mv_volt_turnstile', label: 'Turnstile Gate', kind: 'barrier', need: 'item:volt_metro_card', size: [3, 3], tags: ['gate', 'subway', 'key'],
    description: 'A subway turnstile row: it spins for the Metro Card (change Needs for any other lock)' })),
  mvGate(T({ id: 'mv_volt_club_door', label: 'Club Door', kind: 'door', need: 'item:volt_mixtape_master', size: [3, 4], tags: ['door', 'club', 'key', 'music'],
    description: 'The velvet-roped door of the Overdrive club: opens for the Master Mixtape' })),
  mvGate(T({ id: 'mv_volt_firewall_gate', label: 'Firewall Gate', kind: 'seal', need: 'ability:volt_hack', size: [4, 4], tags: ['firewall', 'hack', 'barrier'],
    description: 'A wall of crackling red code: only someone with Root Access can walk through it' })),
  mvGate(T({ id: 'mv_volt_circuit_lock', label: 'Circuit Lock', kind: 'door', need: 'ability:volt_circuit', size: [3, 4], tags: ['suit', 'lock', 'circuit'],
    description: 'A staff-only door: it opens for whoever wears the Circuit Suit' })),
  mvGate(T({ id: 'mv_volt_speed_shutter', label: 'Speed Shutter', kind: 'portcullis', need: 'ability:volt_skater', size: [4, 4], tags: ['suit', 'shutter', 'speed'],
    description: 'A roller shutter that only lifts for the Skater Rig (it reads the skates)' })),
  mvGate(T({ id: 'mv_volt_glass_floor', label: 'Cracked Skylight', kind: 'crack_floor', tags: ['floor', 'glass', 'pound', 'skylight'],
    description: 'A cracked rooftop skylight: an Anvil Drop crashes through into the room below' })),
  mvGate(T({ id: 'mv_volt_vent_crawl', label: 'Vent Crawl', kind: 'mini_tunnel', tags: ['vent', 'tunnel', 'small'],
    description: 'An air-con duct between buildings: only a small hero (Pocket Charm) fits' })),
  mvGate(T({ id: 'mv_volt_rush_glass', label: 'Shop Window', kind: 'rush_panel', tags: ['glass', 'dash', 'window'],
    description: 'A thin shop window: a Comet Dash smashes straight through it' })),
  mvBreakable(T({ id: 'mv_volt_billboard_panel', label: 'Loose Billboard Panel', by: 'any', size: [3, 3, 0.6], look: 'brick', face: 'poster', tags: ['secret', 'billboard', 'wall'],
    description: 'A loose ad panel on a wall: any attack or dash knocks it in. Hides alleys, shortcuts and secret rooms' })),
  mvPickup(T({ id: 'mv_volt_hack_shrine', base: 'terminal', label: 'Root Access Terminal', grant: 'ability:volt_hack', tags: ['hack', 'terminal'], description: 'Grants Root Access: Firewall Gates drop for you' })),
  mvPickup(T({ id: 'mv_volt_circuit_shrine', base: 'pod', label: 'Circuit Suit Pod', grant: 'ability:volt_circuit', tags: ['suit', 'circuit'], description: 'Grants the Circuit Suit (air-dash, long wall-runs, Circuit Locks)' })),
  mvPickup(T({ id: 'mv_volt_skater_shrine', base: 'locker', label: 'Skater Rig Locker', grant: 'ability:volt_skater', tags: ['suit', 'skate'], description: 'Grants the Skater Rig (kickflips, speed, Speed Shutters)' })),
  mvPickup(T({ id: 'mv_volt_metro_card', look: 'card', label: 'Metro Card', grant: 'item:volt_metro_card', tags: ['key item', 'subway'], description: 'Key item: opens Turnstile Gates' })),
  mvPickup(T({ id: 'mv_volt_master_mixtape', look: 'cassette', label: 'Master Mixtape', grant: 'item:volt_mixtape_master', tags: ['key item', 'music'], description: 'Key item: opens the Club Door' })),
  mvPickup(T({ id: 'mv_volt_battery_heart', look: 'battery', label: 'Spare Heart Battery', grant: 'heart', tags: ['heart'], description: '+1 max heart: a heart-shaped battery that never runs flat' })),
].filter(Boolean);
