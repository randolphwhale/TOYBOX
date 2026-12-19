// champ Wave 4B EXPLORATION (Metroidvania) pieces on the quest kit (src/parts/kit_quest.js factories; runtime via ctx.kits.quest).
//   Gate style  'champ' (stadium steel: navy frame, gold trim, bursts into confetti)
//   Abilities   champ_pole_vaulter (Pole-Vaulter suit: a run-up vault to high ledges), champ_goalkeeper (Goalkeeper suit: catch and
//               return shots, so Shot Alleys of turrets and ball machines become walkable)
//   Key items   locker_key (Locker Doors), season_pass (Members' Turnstiles)
//   Quest parts mv_champ_locker_door, mv_champ_members_gate, mv_champ_hall_of_fame (needs 3 Village Medals: shards), mv_champ_high_bar
//               (Pole-Vaulter gate), mv_champ_shot_alley (Goalkeeper gate), mv_champ_cracked_court (pound through), mv_champ_banner_wall
//               (secret wall), shrines / pickups (Village Medals are quest shards of area 'village')
//   The champ backtracking twist is the Hype Turnstile (mechs2.js): come back once the crowd is behind you.
import { defineAbility, defineKeyItem, registerGateStyle, mvGate, mvPickup, mvBreakable } from '../../parts/kit_quest.js';
import { C } from './models.js';

const FR = 'champ';
registerGateStyle(FR, { label: 'Stadium steel', frame: C.navy, trim: C.gold, glow: C.yellow, stone: 'metal', shape: 'portcullis', breakFx: 'sparks', sound: 'clank' });
export const VAULT_AB = defineAbility({ id: 'champ_pole_vaulter', label: 'Pole-Vaulter Kit', color: C.track, icon: 'suit', kind: 'suit', suit: 'champ_pole_vaulter', franchise: FR, gateWord: 'high bars',
  verb: 'Run to fill your run-up, then press {action} to plant the pole and vault: a full run-up clears 8 m',
  blurb: 'A fibreglass pole and spikes. Long run-ups become great heights.' });
export const KEEP_AB = defineAbility({ id: 'champ_goalkeeper', label: 'Goalkeeper Gloves', color: C.lime, icon: 'suit', kind: 'suit', suit: 'champ_goalkeeper', franchise: FR, gateWord: 'shot alleys',
  verb: 'Hold {action} to set your feet and catch shots from the front; let go to throw them back. Tap {action} to dive',
  blurb: 'Padded keeper gloves. Turret alleys and ball machines become safe to walk through.' });
defineKeyItem({ id: 'locker_key', label: 'Locker Key', color: C.silver, icon: 'key', franchise: FR, blurb: 'A key on a numbered wristband. Opens Locker Doors.' });
defineKeyItem({ id: 'season_pass', label: 'Season Pass', color: C.gold, icon: 'map', franchise: FR, blurb: 'A gold members\' pass on a lanyard. Opens Members\' Gates.' });

const Cg = (o) => ({ ...o, franchise: FR, style: o.style || FR, tags: ['champ', 'sports', 'exploration', ...(o.tags || [])] });
export const EXPLORE = [
  mvGate(Cg({ id: 'mv_champ_locker_door', label: 'Locker Door', kind: 'door', need: 'item:locker_key', size: [2.4, 3.4], tags: ['door', 'key', 'locker'],
    description: 'A tall steel locker door with a number plate: opens for the Locker Key (change Needs for any other lock)' })),
  mvGate(Cg({ id: 'mv_champ_members_gate', label: 'Members\' Gate', kind: 'portcullis', need: 'item:season_pass', size: [4, 4.5], tags: ['gate', 'pass', 'members'],
    description: 'The members-only entrance: its bars rise for a hero holding the Season Pass' })),
  mvGate(Cg({ id: 'mv_champ_hall_of_fame', label: 'Hall of Fame Doors', kind: 'door', need: 'shards:village:3', size: [4, 5], tags: ['door', 'medals', 'collect'],
    description: 'Gold doors of the Hall of Fame: they open once you hold three Village Medals (shards of area "village")' })),
  mvGate(Cg({ id: 'mv_champ_high_bar', label: 'High Bar', kind: 'barrier', need: 'ability:champ_pole_vaulter', size: [4, 5], tags: ['vault', 'bar', 'suit'],
    description: 'A pole-vault bar strung across a high ledge: only a hero with the Pole-Vaulter Kit is let over' })),
  mvGate(Cg({ id: 'mv_champ_shot_alley', label: 'Shot Alley Gate', kind: 'barrier', need: 'ability:champ_goalkeeper', size: [4, 4], tags: ['keeper', 'catch', 'suit'],
    description: 'The keepers\' tunnel into a corridor of ball machines: only a hero with Goalkeeper Gloves is let in' })),
  mvGate(Cg({ id: 'mv_champ_cracked_court', label: 'Cracked Court', kind: 'crack_floor', tags: ['court', 'pound'],
    description: 'A worn court floor with a split down the middle: an Anvil Drop breaks through to the training rooms below' })),
  mvBreakable(Cg({ id: 'mv_champ_banner_wall', label: 'Banner Wall', by: 'any', size: [3, 3, 1], look: 'brick', face: 'banner', tags: ['secret', 'banner'],
    description: 'A giant team banner hiding a doorway: any attack tears it down. Hides shortcuts and trophy rooms' })),
  mvPickup(Cg({ id: 'mv_champ_vault_shrine', base: 'locker', label: 'Pole-Vaulter Locker', grant: 'ability:champ_pole_vaulter', tags: ['suit', 'vault'], description: 'Grants the Pole-Vaulter Kit: vault from a run-up' })),
  mvPickup(Cg({ id: 'mv_champ_keeper_shrine', base: 'locker', label: 'Goalkeeper Locker', grant: 'ability:champ_goalkeeper', tags: ['suit', 'catch'], description: 'Grants the Goalkeeper Gloves: catch and return shots' })),
  mvPickup(Cg({ id: 'mv_champ_locker_key', label: 'Locker Key', grant: 'item:locker_key', tags: ['key item'], description: 'Key item: opens Locker Doors' })),
  mvPickup(Cg({ id: 'mv_champ_season_pass', look: 'card', label: 'Season Pass', grant: 'item:season_pass', tags: ['key item'], description: 'Key item: opens Members\' Gates' })),
  mvPickup(Cg({ id: 'mv_champ_village_medal', look: 'medal', color: 0xf0c54a, label: 'Village Medal', grant: 'shard:village', tags: ['collectible', 'medal'], description: 'A Village Medal: three open the Hall of Fame (quest shard of area "village")' })),
  mvPickup(Cg({ id: 'mv_champ_heart_cup', look: 'cup', label: 'Heart Cup', grant: 'heart', tags: ['heart'], description: '+1 max heart: a small red loving cup' })),
];
