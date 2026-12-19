// cloud exploration pieces on the Wave 4 quest kit (ability-gated exploration). Data API only (src/parts/kit_quest.js, app chunk):
// the gates, shrines and breakables below run on the quest kit, which loads on demand when a level uses an mv_ part.
//   abilities  cloud_galecape (Gale Cape suit: glide + tack air-dash), cloud_stormcaller (Stormcaller suit: lightning pound)
//   key items  cloud_commission (Captain's Commission), cloud_star_compass (Star Compass)
//   gate style 'cloud' (academy brass and cadet red, round arch)
import * as KQ from '../../parts/kit_quest.js';

const FR = 'cloud';
const ok = typeof KQ.mvGate === 'function' && typeof KQ.defineAbility === 'function';

if (ok) {
  KQ.registerGateStyle(FR, { label: 'Academy brass', frame: 0xc87a3a, trim: 0xd8342c, glow: 0x9fe8ff, stone: 'metal', shape: 'round', breakFx: 'sparks', sound: 'clang' });
  KQ.defineAbility({ id: 'cloud_galecape', label: 'Gale Cape', color: 0x9fe8ff, icon: 'glide', kind: 'suit', suit: 'cloud_galecape', franchise: FR, gateWord: 'crosswind gaps',
    verb: 'Hold {jump} while falling to glide; press {action} in mid-air to tack (air dash, twice)', blurb: 'The academy flight cape: glide, tack twice in the air and puff a palm gust. Opens Gale Doors.' });
  KQ.defineAbility({ id: 'cloud_stormcaller', label: 'Stormcaller Coat', color: 0xfff36a, icon: 'energy', kind: 'suit', suit: 'cloud_stormcaller', franchise: FR, gateWord: 'storm locks',
    verb: 'Press {crouch} in mid-air for a Lightning Pound; it charges clouds and storm locks', blurb: 'A heavy storm-cloth coat: lightning pound, shock immunity and spark bolts. Opens Storm Locks.' });
  KQ.defineKeyItem({ id: 'cloud_commission', label: 'Captain\'s Commission', color: 0xd8342c, icon: 'flag', franchise: FR, blurb: 'Signed by the Headmaster: opens the Captains\' Gate.' });
  KQ.defineKeyItem({ id: 'cloud_star_compass', label: 'Star Compass', color: 0xf2c14e, icon: 'map', franchise: FR, blurb: 'Points at the far islands: opens sky-chart doors.' });
}

const defs = ok ? [
  KQ.mvGate({ id: 'cloud_gale_door', label: 'Gale Door', franchise: FR, kind: 'door', need: 'ability:cloud_galecape', size: [3, 3.6], tags: ['cloud', 'wind'],
    description: 'A brass academy door with a wind-rose emblem: it only opens for a cadet wearing the Gale Cape.' }),
  KQ.mvGate({ id: 'cloud_storm_lock', label: 'Storm Lock', franchise: FR, kind: 'barrier', need: 'ability:cloud_stormcaller', size: [4, 3.4], tags: ['cloud', 'storm'],
    description: 'A crackling storm barrier wired to a lightning rod. The Stormcaller Coat grounds it and lets you through.' }),
  KQ.mvGate({ id: 'cloud_captains_gate', label: 'Captains\' Gate', franchise: FR, kind: 'door', need: 'item:cloud_commission', size: [3.4, 4], tags: ['cloud', 'academy'],
    description: 'The gate to the captains\' quarterdeck. Show your Captain\'s Commission to pass.' }),
  KQ.mvGate({ id: 'cloud_chart_door', label: 'Sky-chart Door', franchise: FR, kind: 'door', need: 'item:cloud_star_compass', size: [3, 3.4], tags: ['cloud', 'map'],
    description: 'An observatory door with a star map for a lock: the Star Compass turns it.' }),
  KQ.mvGate({ id: 'cloud_examiners_seal', label: 'Examiner\'s Seal', franchise: FR, kind: 'seal', need: 'boss:Headmaster Nimbostratus', size: [4, 4], tags: ['cloud', 'academy', 'boss'],
    description: 'A thundercloud seal over the graduation hall: it lifts once Headmaster Nimbostratus has passed you.' }),
  KQ.mvGate({ id: 'cloud_squall_panel', label: 'Squall Panel', franchise: FR, kind: 'rush_panel', size: [3, 3], tags: ['cloud', 'dash'],
    description: 'A paper-thin storm shutter: an air dash or tack bursts straight through it.' }),
  KQ.mvGate({ id: 'cloud_thunder_deck', label: 'Thundercracked Deck', franchise: FR, kind: 'crack_floor', size: [3, 3], tags: ['cloud', 'pound'],
    description: 'A lightning-split deck plank: a ground pound (or Lightning Pound) drops you to the deck below.' }),
  KQ.mvGate({ id: 'cloud_mist_veil', label: 'Mist Veil', franchise: FR, kind: 'phase_veil', size: [3, 3.4], tags: ['cloud', 'phase'],
    description: 'A curtain of solid sea-mist. Only a cadet who can step half out of the world walks through.' }),
  KQ.mvPickup({ id: 'cloud_galecape_shrine', base: 'locker', label: 'Gale Cape Locker', franchise: FR, grant: 'ability:cloud_galecape', look: 'shrine',
    description: 'The flight-locker holding the Gale Cape: open it to gain the cape and the ability to pass Gale Doors.' }),
  KQ.mvPickup({ id: 'cloud_stormcaller_shrine', base: 'locker', label: 'Stormcaller Locker', franchise: FR, grant: 'ability:cloud_stormcaller', look: 'shrine',
    description: 'A lightning-rod locker holding the Stormcaller Coat: gain the coat and pass Storm Locks.' }),
  KQ.mvPickup({ id: 'cloud_commission_scroll_key', look: 'scroll', label: 'Captain\'s Commission (key)', franchise: FR, grant: 'item:cloud_commission', 
    description: 'The rolled and ribboned commission that opens the Captains\' Gate.' }),
  KQ.mvPickup({ id: 'cloud_star_compass_key', look: 'compass', label: 'Star Compass', franchise: FR, grant: 'item:cloud_star_compass', 
    description: 'A gimballed brass compass that points at the far islands; opens Sky-chart Doors.' }),
  KQ.mvPickup({ id: 'cloud_heart_balloon', look: 'heart_balloon', label: 'Heart Balloon', franchise: FR, grant: 'heart', 
    description: 'A heart-shaped hot-air balloon: one more heart for the rest of the adventure.' }),
  KQ.mvPickup({ id: 'cloud_sky_pearl_shard', look: 'pearl', label: 'Sky Pearl Shard', franchise: FR, grant: 'shard', 
    description: 'A pearl that formed in a thundercloud: collect every one in an area.' }),
  KQ.mvBreakable({ id: 'cloud_cracked_hull', label: 'Cracked Hull Plate', franchise: FR, by: 'pound', size: [3, 3, 0.6], look: 'wood', face: 'hull',
    description: 'A rotten hull plate on an old wreck: pound or blast it open to find what is hidden behind.' }),
] : [];

export const EXPLORE = defs;
export const EXPLORE_OK = ok;
