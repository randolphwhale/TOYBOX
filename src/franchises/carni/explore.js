// carni exploration pieces on the Wave 4 quest kit (ability-gated exploration). Data API only (src/parts/kit_quest.js): the gates,
// shrines and breakables run on the quest kit, which loads on demand when a level uses an mv_ part.
//   abilities  carni_acrobat (Big Top Acrobat suit: on-beat jumps + extra flip, stomp chains) -> opens Trapeze Curtains
//              carni_mainspring (Mainspring Suit: wind up and zoom) -> smashes Poster Walls (rush panels), any dash does too
//   key items  carni_wristband (All-Rides Wristband) -> Ride Turnstiles; carni_master_key (Master Winding Key) -> the Funhouse Door
//   gate style 'carni' (brass frame, crimson trim, bulb glow, round big-top arch)
import * as KQ from '../../parts/kit_quest.js';

const FR = 'carni';
const ok = typeof KQ.mvGate === 'function' && typeof KQ.defineAbility === 'function';

if (ok) {
  KQ.registerGateStyle(FR, { label: 'Big-top brass', frame: 0xc9963a, trim: 0xc8283c, glow: 0xffd23a, stone: 'wood', shape: 'round', breakFx: 'confetti', sound: 'bell' });
  KQ.defineAbility({ id: 'carni_acrobat', label: 'Big Top Acrobat', color: 0x6a3a8a, icon: 'double_jump', kind: 'suit', suit: 'carni_acrobat', franchise: FR, gateWord: 'trapeze curtains',
    verb: 'Press {jump} on the beat for a higher jump and a bonus air flip; press {action} in mid-air for a somersault kick', blurb: 'The spangled acrobat\'s leotard: rhythm jumps and stomp chains. Opens Trapeze Curtains.' });
  KQ.defineAbility({ id: 'carni_mainspring', label: 'Mainspring Suit', color: 0xc9963a, icon: 'dash', kind: 'suit', suit: 'carni_mainspring', franchise: FR, gateWord: 'poster walls',
    verb: 'Hold {action} to wind yourself up, release to zoom ahead; it smashes Poster Walls and winds keys for free', blurb: 'A brass wind-up suit with a key on the back. Smashes Poster Walls.' });
  KQ.defineKeyItem({ id: 'carni_wristband', label: 'All-Rides Wristband', color: 0xc8283c, icon: 'key', franchise: FR, blurb: 'A striped paper wristband: every Ride Turnstile lets you through.' });
  KQ.defineKeyItem({ id: 'carni_master_key', label: 'Master Winding Key', color: 0xffd23a, icon: 'key', franchise: FR, blurb: 'The ringmaster\'s own key: opens the Funhouse Door.' });
}

const defs = ok ? [
  KQ.mvGate({ id: 'carni_trapeze_curtain', label: 'Trapeze Curtain', franchise: FR, kind: 'door', need: 'ability:carni_acrobat', size: [3, 3.6], tags: ['carni', 'acrobat'],
    description: 'A heavy striped curtain to the performers\' rigging. Only a Big Top Acrobat is allowed backstage.' }),
  KQ.mvGate({ id: 'carni_ride_turnstile', label: 'Ride Turnstile', franchise: FR, kind: 'barrier', need: 'item:carni_wristband', size: [3, 2.6], tags: ['carni', 'ride'],
    description: 'A brass turnstile with a ticket slot. Flash the All-Rides Wristband and it clicks round for you.' }),
  KQ.mvGate({ id: 'carni_funhouse_door', label: 'Funhouse Door', franchise: FR, kind: 'door', need: 'item:carni_master_key', size: [3.4, 4], tags: ['carni', 'funhouse'],
    description: 'A grinning clown-mouth door with a giant keyhole. The Master Winding Key turns it.' }),
  KQ.mvGate({ id: 'carni_big_top_seal', label: 'Big Top Curtain Seal', franchise: FR, kind: 'seal', need: 'boss:Madame Auguri', size: [4, 4], tags: ['carni', 'boss'],
    description: 'The main-ring curtain, tied shut with a velvet rope and a fortune card. It falls once Madame Auguri\'s fortune is broken.' }),
  KQ.mvGate({ id: 'carni_poster_wall', label: 'Poster Wall', franchise: FR, kind: 'rush_panel', size: [3, 3], tags: ['carni', 'dash', 'poster'],
    description: 'A wall of pasted-up circus posters over thin boards: zoom (Mainspring Suit) or dash straight through it.' }),
  KQ.mvGate({ id: 'carni_stage_trapdoor', label: 'Stage Trapdoor', franchise: FR, kind: 'crack_floor', size: [3, 3], tags: ['carni', 'pound'],
    description: 'A magician\'s trapdoor in the stage boards: a ground pound springs it and drops you below.' }),
  KQ.mvGate({ id: 'carni_mirror_veil', label: 'Hall-of-Mirrors Veil', franchise: FR, kind: 'phase_veil', size: [3, 3.4], tags: ['carni', 'phase', 'mirror'],
    description: 'A shimmering funhouse mirror. Only a hero who can step half out of the world walks into it.' }),
  KQ.mvGate({ id: 'carni_clown_car_tunnel', label: 'Clown Car Tunnel', franchise: FR, kind: 'mini_tunnel', size: [1.4, 1.2], tags: ['carni', 'small'],
    description: 'A tiny painted tunnel built for a clown car: only a shrunken hero fits.' }),
  KQ.mvPickup({ id: 'carni_acrobat_trunk', base: 'trunk', label: 'Acrobat\'s Trunk', franchise: FR, grant: 'ability:carni_acrobat', look: 'shrine',
    description: 'A spangled costume trunk holding the Big Top Acrobat leotard: open it to gain the suit and pass Trapeze Curtains.' }),
  KQ.mvPickup({ id: 'carni_mainspring_trunk', base: 'trunk', label: 'Mainspring Trunk', franchise: FR, grant: 'ability:carni_mainspring', look: 'shrine',
    description: 'A brass-bound trunk holding the Mainspring Suit: open it to wind up, zoom and smash Poster Walls.' }),
  KQ.mvPickup({ id: 'carni_wristband_key', look: 'wristband', label: 'All-Rides Wristband', franchise: FR, grant: 'item:carni_wristband', 
    description: 'A striped paper wristband stamped ALL RIDES: opens Ride Turnstiles.' }),
  KQ.mvPickup({ id: 'carni_master_key_pickup', look: 'wind_key', label: 'Master Winding Key', franchise: FR, grant: 'item:carni_master_key', 
    description: 'The ringmaster\'s golden key, longer than your arm: opens the Funhouse Door.' }),
  KQ.mvPickup({ id: 'carni_prize_heart', label: 'Prize Heart', franchise: FR, grant: 'heart', look: 'orb',
    description: 'A plush prize heart from the top shelf: one more heart for the rest of the adventure.' }),
  KQ.mvPickup({ id: 'carni_ticket_stub', look: 'ticket', color: 0xf0c54a, label: 'Golden Ticket Stub', franchise: FR, grant: 'shard', 
    description: 'Half of a golden ticket: collect every stub hidden in an area.' }),
  KQ.mvBreakable({ id: 'carni_crate_wall', label: 'Prize Crate Wall', franchise: FR, by: 'pound', size: [3, 3, 1], look: 'wood', face: 'crates',
    description: 'A stack of flimsy prize crates hiding a passage: pound (or blast) it down.' }),
] : [];

export const EXPLORE = defs;
export const EXPLORE_OK = ok;
