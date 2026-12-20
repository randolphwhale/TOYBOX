import {BASE_MUSEUM_TOTAL} from './nature.js';

// [donation threshold, furniture prize, Sparks awarded]
// Extra catches can substitute for a hard-to-find species, but adding a
// franchise to the level must never move the final target.
export const MILESTONES=[
  [10,'base_tank_m',500],
  [25,'base_glass_case',1000],
  [50,'club_trophycase',2000],
  [80,'cabin_aquawall',3000],
  [110,'canopy_terrawall',4000],
  [BASE_MUSEUM_TOTAL,'base_globe',10000],
];

// Existing profiles with the sixth reward already own their globe.
export const milestoneKey=at=>at===BASE_MUSEUM_TOTAL?'ms158':'ms'+at;
