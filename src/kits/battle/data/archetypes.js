// Base stat archetypes, line stages and archetype move picks (docs/design/battle.md 10.2 and 13.4).
export const ARCHETYPES = {
  Striker: { hp: 70, mgt: 110, grd: 65, flr: 60, wil: 65, zip: 130, role: 'Fast physical attacker', picks: ['Quick Jab', 'Rend', 'Hunt Down', 'Jet Stream'] },
  Caster: { hp: 65, mgt: 50, grd: 60, flr: 120, wil: 80, zip: 125, role: 'Fast special attacker', picks: ['Shooting Star', 'Star Chart', 'Arc Lance', 'Wild Card'] },
  Bruiser: { hp: 95, mgt: 108, grd: 85, flr: 55, wil: 77, zip: 80, role: 'Slow, hard-hitting, sturdy', picks: ['Huddle', 'Body Check', 'Tonnage', 'Kaiju Clash'] },
  Cannon: { hp: 85, mgt: 50, grd: 70, flr: 135, wil: 95, zip: 65, role: 'Slow special nuke', picks: ['Bellows Breath', 'Plasma Lance', 'Meltdown', 'Telescope'] },
  Wall: { hp: 100, mgt: 80, grd: 130, flr: 55, wil: 95, zip: 40, role: 'Physical wall', picks: ['Iron Plating', 'Sandcastle', 'Bulwark Ram', 'Hold the Line'] },
  Ward: { hp: 105, mgt: 45, grd: 85, flr: 95, wil: 130, zip: 40, role: 'Special wall', picks: ['Pack Snow', 'Cake Wall', 'Even the Scales', 'Pearl Polish'] },
  Tank: { hp: 145, mgt: 78, grd: 82, flr: 65, wil: 82, zip: 48, role: 'HP sponge', picks: ['Mend Scales', 'Tower Over', 'Foot Fall', 'Hibernate'] },
  Pivot: { hp: 85, mgt: 90, grd: 75, flr: 85, wil: 75, zip: 90, role: 'Balanced, quick, switch tools', picks: ['Burr Bounce', 'Relay Jump', 'Headwind', 'Trapdoor'] },
  Support: { hp: 110, mgt: 55, grd: 90, flr: 85, wil: 105, zip: 55, role: 'Bulky healer and buffer', picks: ['Frosting Mend', 'Spoonful', 'Pep Rally', 'Share a Slice'] },
  Trickster: { hp: 90, mgt: 80, grd: 80, flr: 95, wil: 85, zip: 70, role: 'Fast utility and disruption', picks: ['Sleight of Hand', 'One More Time!', 'Body Double', 'Mime Along'] },
  Glass: { hp: 60, mgt: 125, grd: 50, flr: 120, wil: 50, zip: 95, role: 'Mixed attacker, very frail', picks: ['Hotfoot', 'Clover Luck', 'Last Ember', 'Supernova'] },
  Allround: { hp: 85, mgt: 85, grd: 80, flr: 85, wil: 80, zip: 85, role: 'No weakness, no peak', picks: ['Pulled Punch', 'Huddle', 'Star Chart', 'Tag Out'] },
};
export const ARCHETYPE_PICK_LEVELS = [12, 22, 34, 44];
// line stages: scale of the archetype spread, befriend ease, XP yield, almanac size hints
export const LINE = {
  A0: { kind: 'A', stage: 0, scale: 0.6, ease: 1.0, yield: 30, h: 0.4, w: 6 },
  F1: { kind: 'A', stage: 1, scale: 0.8, ease: 0.7, yield: 60, h: 0.9, w: 22, branch: 'fiery' },
  F2: { kind: 'A', stage: 2, scale: 1.0, ease: 0.45, yield: 90, h: 1.5, w: 60, branch: 'fiery' },
  G1: { kind: 'A', stage: 1, scale: 0.8, ease: 0.7, yield: 60, h: 0.9, w: 20, branch: 'gentle' },
  G2: { kind: 'A', stage: 2, scale: 1.0, ease: 0.45, yield: 90, h: 1.4, w: 55, branch: 'gentle' },
  B0: { kind: 'B', stage: 0, scale: 0.64, ease: 1.0, yield: 30, h: 0.5, w: 9 },
  B1: { kind: 'B', stage: 1, scale: 0.98, ease: 0.45, yield: 90, h: 1.6, w: 80 },
  C0: { kind: 'C', stage: 0, scale: 0.64, ease: 1.0, yield: 30, h: 0.5, w: 8 },
  C1: { kind: 'C', stage: 1, scale: 0.98, ease: 0.45, yield: 90, h: 1.5, w: 70 },
  S: { kind: 'S', stage: 0, scale: 0.92, ease: 0.6, yield: 70, h: 1.1, w: 40 },
  X: { kind: 'X', stage: 0, scale: 1.12, ease: 0.25, yield: 140, h: 3.2, w: 400 },
  M: { kind: 'M', stage: 0, scale: 1.2, ease: 0.15, yield: 200, h: 4.0, w: 900 },
};
