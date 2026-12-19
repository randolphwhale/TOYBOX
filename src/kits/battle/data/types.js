// Pet battle types, effectiveness chart and the battle vocabulary (statuses, fields, hazards, screens, tags).
// docs/design/battle.md sections 4-5. All names are original.

export const TYPE_IDS = ['bloom', 'ember', 'brine', 'spark', 'frost', 'gale', 'sand', 'gear', 'gloam', 'primal', 'grit', 'sugar', 'paper', 'titan', 'trick', 'astral'];

export const TYPES = {
  bloom: { name: 'Bloom', color: '#5fbf4a', icon: 'leaf', blurb: 'Attrition: drains, Leeched, Thornbed and sleepy spores.' },
  ember: { name: 'Ember', color: '#f06a2a', icon: 'flame', blurb: 'Burst damage with costs: Singed, Heatwave and self-drop nukes.' },
  brine: { name: 'Brine', color: '#2f8fe0', icon: 'drop', blurb: 'Bulky pivoting: Drenched, Downpour, stage swaps and forced switches.' },
  spark: { name: 'Spark', color: '#f2c81e', icon: 'bolt', blurb: 'Tempo: speed control, Jolted, pivots and Charged bursts.' },
  frost: { name: 'Frost', color: '#7fd6f0', icon: 'flake', blurb: 'Control: Chilled slows foes, Whiteout, twin walls and punishers.' },
  gale: { name: 'Gale', color: '#a7c8e8', icon: 'swirl', blurb: 'Mobility and cleanup: Tailwind, Airborne, field sweeps.' },
  sand: { name: 'Sand', color: '#d8b46a', icon: 'dune', blurb: 'Trapping and denial: Snared, Duststorm chip, item locks.' },
  gear: { name: 'Gear', color: '#9aa1a8', icon: 'cog', blurb: 'Build then release: Wound-Up stacks, Caltrops, Guard as a weapon.' },
  gloam: { name: 'Gloam', color: '#6b4fa0', icon: 'moon', blurb: 'Disruption: Marked, Rattled, Fogbank and delayed hits.' },
  primal: { name: 'Primal', color: '#8a5a32', icon: 'claw', blurb: 'Raw aggression: rampages, crits, low-HP power and pursuit.' },
  grit: { name: 'Grit', color: '#c0443a', icon: 'fist', blurb: 'Fundamentals: priority, guards, counters and endurance.' },
  sugar: { name: 'Sugar', color: '#f28ac0', icon: 'candy', blurb: 'Team support: heals, party cures, Syrup and Sugared combos.' },
  paper: { name: 'Paper', color: '#efe6d2', icon: 'fold', blurb: 'Finesse: Creased stacks, crits, type and ability rewriting.' },
  titan: { name: 'Titan', color: '#6e7a52', icon: 'foot', blurb: 'Sheer size: recharge nukes, hazard crushing, flinches.' },
  trick: { name: 'Trick', color: '#e0457b', icon: 'star4', blurb: 'Chaos with a plan: copied moves, item swaps, Spotlit, decoys.' },
  astral: { name: 'Astral', color: '#3a3f8f', icon: 'comet', blurb: 'Rules-bending: Zero-G, delayed meteors, HP halving.' },
};
for (const id of TYPE_IDS) TYPES[id].id = id;

// rows attack, columns defend (section 4.2): strong (x2), weak (x0.5), none (x0).
// Balance deltas from the W3-04 simulator (docs/design/battle.md 4.2 + three resists): Paper resists Spark, Trick resists Sugar,
// Sand resists Frost, and Gear is neutral on Paper. Every type still hits 3-4 hard, is resisted by 3-5 and resists 2-5.
const CHART_SRC = {
  bloom: { s: 'brine sand gear', w: 'bloom ember frost gale' },
  ember: { s: 'bloom frost gear paper', w: 'ember brine sand titan' },
  brine: { s: 'ember sand sugar paper', w: 'bloom brine frost' },
  spark: { s: 'brine gale gear', w: 'bloom spark gloam paper', z: 'sand' },
  frost: { s: 'bloom brine gale primal', w: 'ember frost gear sand' },
  gale: { s: 'gloam paper trick', w: 'spark primal titan' },
  sand: { s: 'ember spark sugar', w: 'bloom brine frost', z: 'gale' },
  gear: { s: 'frost primal sugar', w: 'ember brine spark gear' },
  gloam: { s: 'gloam primal grit astral', w: 'sugar paper trick' },
  primal: { s: 'bloom sugar trick', w: 'gear gloam grit titan' },
  grit: { s: 'frost gear titan', w: 'gale sugar trick astral', z: 'gloam' },
  sugar: { s: 'spark gloam primal grit', w: 'brine sugar titan trick' },
  paper: { s: 'sand gloam trick astral', w: 'ember gear primal grit' },
  titan: { s: 'bloom spark sand', w: 'gale gloam grit astral' },
  trick: { s: 'grit titan astral', w: 'primal paper trick', z: 'gear' },
  astral: { s: 'ember gale titan', w: 'sand paper astral' },
};
export const CHART = {};
for (const a of TYPE_IDS) {
  CHART[a] = {}; for (const d of TYPE_IDS) CHART[a][d] = 1;
  const r = CHART_SRC[a];
  for (const d of r.s.split(' ')) CHART[a][d] = 2;
  for (const d of r.w.split(' ')) CHART[a][d] = 0.5;
  if (r.z) for (const d of r.z.split(' ')) CHART[a][d] = 0;
}
// inverse rule variant: 2 <-> 1/2, 0 -> 2
export function single(atk, def, inverse = false) {
  const m = CHART[atk]?.[def] ?? 1;
  if (!inverse) return m;
  return m === 2 ? 0.5 : m === 0.5 ? 2 : m === 0 ? 2 : 1;
}
export function effectiveness(atk, defTypes, opts = {}) {
  let m = 1;
  for (const d of defTypes || []) m *= single(atk, d, !!opts.inverse);
  return m;
}

export const STATUSES = {
  singed: { name: 'Singed', kind: 'major', desc: 'Loses 1/16 max HP each turn; its Strike damage is x0.7. Ember types are immune.' },
  chilled: { name: 'Chilled', kind: 'major', desc: 'Zip halved and cannot use priority moves; an Ember hit thaws it. Frost types are immune.' },
  jolted: { name: 'Jolted', kind: 'major', desc: '25% chance to lose the turn; Spark moves cannot miss it. Spark and Sand types are immune.' },
  dozing: { name: 'Dozing', kind: 'major', desc: 'Cannot act for up to 2 turns; a hit wakes it early and deals x1.5.' },
  blighted: { name: 'Blighted', kind: 'major', desc: 'Loses 1/16, then 2/16, 3/16... each turn (resets on switch). Gear types are immune.' },
  dizzy: { name: 'Dizzy', kind: 'volatile', desc: '33% chance to hit itself for 2-4 turns.' },
  rattled: { name: 'Rattled', kind: 'volatile', desc: 'Can only choose damaging moves for 3 turns.' },
  snared: { name: 'Snared', kind: 'volatile', desc: 'Cannot switch and loses 1/8 per turn for 4 turns. Gloam types can still switch.' },
  leeched: { name: 'Leeched', kind: 'volatile', desc: 'Loses 1/8 per turn and the foe heals that much. Bloom types are immune.' },
  marked: { name: 'Marked', kind: 'volatile', desc: 'The next damaging hit on it cannot miss and deals x1.3.' },
};
export const MAJOR = ['singed', 'chilled', 'jolted', 'dozing', 'blighted'];
export const VOLATILE = ['dizzy', 'rattled', 'snared', 'leeched', 'marked'];

export const FIELDS = {
  heatwave: { name: 'Heatwave', slot: 'sky', type: 'ember', desc: 'Ember x1.2, Brine x0.75; nobody can be Chilled.' },
  downpour: { name: 'Downpour', slot: 'sky', type: 'brine', desc: 'Brine x1.2, Ember x0.75; storm moves never miss; Brine hits leave pets Drenched.' },
  whiteout: { name: 'Whiteout', slot: 'sky', type: 'frost', desc: 'Frost x1.2; non-Frost pets lose 1/24 per turn.' },
  duststorm: { name: 'Duststorm', slot: 'sky', type: 'sand', desc: 'Sand x1.2; non-Sand/Gear/Titan pets lose 1/16 per turn; accuracy x0.9 except Sand types.' },
  overgrowth: { name: 'Overgrowth', slot: 'ground', type: 'bloom', desc: 'Bloom x1.3; grounded pets heal 1/16 per turn.' },
  livewire: { name: 'Livewire', slot: 'ground', type: 'spark', desc: 'Spark x1.3; grounded pets cannot doze; grounded Drenched pets lose 1/16 per turn.' },
  fogbank: { name: 'Fogbank', slot: 'ground', type: 'gloam', desc: 'Gloam x1.3; moves below 100 accuracy lose 15 points.' },
  zerog: { name: 'Zero-G', slot: 'ground', type: 'astral', desc: 'Slowest moves first within each priority bracket; everyone is Airborne.' },
};
for (const k in FIELDS) FIELDS[k].id = k;

export const HAZARDS = {
  caltrops: { name: 'Caltrops', type: 'gear', max: 3, desc: 'Grounded pets lose 1/8, 1/6 or 1/4 max HP on entry.' },
  thornbed: { name: 'Thornbed', type: 'bloom', max: 2, desc: 'Grounded pets become Blighted on entry; a Gear type entering crushes it.' },
  syrup: { name: 'Syrup', type: 'sugar', max: 1, desc: 'Grounded pets lose 1 Zip stage and become Sugared; an Ember type melts it.' },
  talismans: { name: 'Talismans', type: 'paper', max: 1, desc: 'Entering pets become Marked; a Gale type entering scatters them.' },
};
export const SCREENS = {
  strikeWall: { name: 'Strike wall', desc: 'Strike damage to this side x0.5.' },
  flairWall: { name: 'Flair wall', desc: 'Flair damage to this side x0.5.' },
  ward: { name: 'Status ward', desc: 'This side cannot gain new statuses.' },
  tailwind: { name: 'Tailwind', desc: "This side's Zip x2." },
  steadfast: { name: 'Steadfast', desc: 'This side cannot flinch, be forced out or be Snared.' },
};
export const TAGS = {
  drenched: { name: 'Drenched', on: 'foe', desc: 'Ember damage to it x0.75. Cashed in by Conduct, Brittle Strike and Livewire.' },
  tangled: { name: 'Tangled', on: 'foe', desc: 'Zip x0.75 and counts as grounded. Cashed in by Nectar Sip, Rend and Tremor.' },
  airborne: { name: 'Airborne', on: 'self', desc: 'Immune to Sand moves, ground hazards and ground effects.' },
  woundup: { name: 'Wound-Up', on: 'self', desc: 'Stacks 1-3. Spent by Spring Release (+35 power per stack) and Autorepair.' },
  spotlit: { name: 'Spotlit', on: 'foe', desc: 'Its evasion boosts are ignored and decoys are revealed. Cashed by Showstopper.' },
  sugared: { name: 'Sugared', on: 'foe', desc: 'Its contact moves lower its own Zip. Cashed by Sugar Crash, Smelt, Feeding Frenzy.' },
  creased: { name: 'Creased', on: 'foe', desc: 'Stacks 1-3; +10% Strike damage taken per stack. Cashed by Final Fold.' },
  charged: { name: 'Charged', on: 'self', desc: 'Its next Spark move deals x1.5.' },
};
export const STATS = ['hp', 'mgt', 'grd', 'flr', 'wil', 'zip'];
export const STAT_NAMES = { hp: 'Heart', mgt: 'Might', grd: 'Guard', flr: 'Flair', wil: 'Will', zip: 'Zip', acc: 'accuracy', eva: 'evasion' };
for (const t of [STATUSES, HAZARDS, SCREENS, TAGS]) for (const k in t) t[k].id = k;
