// Trainer classes (16 x 3 ranks), Type Captains (16), the Four Keepers and the Champion (docs/design/battle.md 14.2).
// Parties here are species lists; the engine fills moves/abilities/items with makePet + suggestMoves at the trainer's level.
import { SPECIES_LIST } from './species.js';
import { FRANCHISE_TYPE } from './species.js';

const CLASSES = [
  ['meadow', 'Meadow Rambler', ['Fern', 'Hollis', 'Briony', 'Wick']],
  ['star', 'Star Cadet', ['Orla', 'Juno', 'Pell', 'Vega']],
  ['realm', 'Realm Squire', ['Tamsin', 'Garet', 'Ysolde', 'Bram']],
  ['tide', 'Deckhand', ['Marlo', 'Coral', 'Finch', 'Skipper']],
  ['gulch', 'Gulch Prospector', ['Dusty', 'Clem', 'Ruby', 'Hank']],
  ['gloom', 'Lantern Keeper', ['Mabel', 'Corvin', 'Wren', 'Ashby']],
  ['fern', 'Fern Tracker', ['Rex', 'Kaya', 'Moss', 'Tegan']],
  ['volt', 'Volt Courier', ['Ziggy', 'Nova', 'Ampere', 'Kit']],
  ['champ', 'Champ Rookie', ['Dash', 'Penny', 'Rocco', 'Lulu']],
  ['crumb', 'Crumb Baker', ['Bun', 'Clementine', 'Basil', 'Treacle']],
  ['frost', 'Frost Skier', ['Sven', 'Aurora', 'Pip', 'Nils']],
  ['fold', 'Fold Scribe', ['Kiri', 'Sora', 'Inko', 'Haru']],
  ['dune', 'Dune Nomad', ['Zahra', 'Idris', 'Sefa', 'Kamal']],
  ['stomp', 'Stomp Fan', ['Duke', 'Mona', 'Boomer', 'Tess']],
  ['carni', 'Carni Barker', ['Ringo', 'Velvet', 'Sprocket', 'Dot']],
  ['cloud', 'Cloud Wingmate', ['Skye', 'Gale', 'Nimbus', 'Lark']],
];
export const TRAINER_RANKS = {
  novice: { count: [2, 2], stages: [0], items: 0, ai: 1, levelOffset: 0 },
  adept: { count: [3, 4], stages: [0, 1], items: 1, ai: 2, levelOffset: 2 },
  ace: { count: [5, 6], stages: [1, 2], items: 2, ai: 3, levelOffset: 4 },
};
const pool = (fr) => SPECIES_LIST.filter((s) => s.fr === fr && !s.static);
export const TRAINER_CLASSES = CLASSES.map(([fr, name, names]) => {
  const p = pool(fr);
  return { id: fr + '_' + name.toLowerCase().split(' ').pop(), fr, type: FRANCHISE_TYPE[fr], name, names,
    pools: { novice: p.filter((s) => s.stage === 0).map((s) => s.id), adept: p.filter((s) => s.stage <= 1).map((s) => s.id), ace: p.filter((s) => s.stage >= 1).map((s) => s.id) } };
});

const CAPTAIN_NAMES = { bloom: 'Captain Rosalind', ember: 'Captain Pyre', brine: 'Captain Marisol', spark: 'Captain Volta', frost: 'Captain Borealis', gale: 'Captain Zephyrine',
  sand: 'Captain Sahir', gear: 'Captain Cogsworth', gloam: 'Captain Nocturne', primal: 'Captain Talon', grit: 'Captain Brawna', sugar: 'Captain Bonbon',
  paper: 'Captain Origa', titan: 'Captain Colossa', trick: 'Captain Jester', astral: 'Captain Celestia' };
const GIMMICK = { bloom: { ground: 'overgrowth' }, ember: { sky: 'heatwave' }, brine: { sky: 'downpour' }, spark: { ground: 'livewire' }, frost: { sky: 'whiteout' },
  gale: { hazards: false, tailwind: true }, sand: { sky: 'duststorm' }, gear: { foeHazard: 'caltrops' }, gloam: { ground: 'fogbank' }, primal: { levelBonus: 2 },
  grit: { screen: 'steadfast' }, sugar: { foeHazard: 'syrup' }, paper: { foeHazard: 'talismans' }, titan: { screen: 'strikeWall' }, trick: { inverse: true }, astral: { ground: 'zerog' } };
export const CAPTAINS = Object.keys(CAPTAIN_NAMES).map((type) => {
  const finals = SPECIES_LIST.filter((s) => s.types.includes(type) && !s.static && (s.stage >= 1 || s.lineKind === 'S'));
  // prefer home-type primaries, then the rest, six max
  finals.sort((a, b) => (b.types[0] === type) - (a.types[0] === type) || b.bst - a.bst || a.num - b.num);
  return { id: 'captain_' + type, type, name: CAPTAIN_NAMES[type], title: 'Type Captain', ai: 3, gimmick: GIMMICK[type], badge: 'badge_' + type, party: finals.slice(0, 6).map((s) => s.id) };
});
export const KEEPERS = [
  { id: 'keeper_mainframe', name: 'Keeper Ada', species: 'mainframe_prime', party: ['mainframe_prime', 'telespider', 'riotbot', 'aurorafox', 'hivemind'] },
  { id: 'keeper_duskess', name: 'Keeper Morrow', species: 'duskess', party: ['duskess', 'lanternyokai', 'polterwick', 'glacierfang', 'lampmoth'] },
  { id: 'keeper_quintitan', name: 'Keeper Ironside', species: 'quintitan', party: ['quintitan', 'drilltank', 'linebrute', 'gulpgantua', 'snowgolem'] },
  { id: 'keeper_overwind', name: 'Keeper Calliope', species: 'overwind', party: ['overwind', 'carilloncoil', 'mirrormime', 'cannonclown', 'rainbowhound'] },
].map((k) => ({ ...k, ai: 3, title: 'Keeper' }));
export const CHAMPION = { id: 'champion', name: 'Champion Solenne', title: 'Champion', ai: 3, party: ['laurelord', 'pyroraptor', 'reefcrab', 'stormpuff', 'aurorafox', 'shurikrump'] };
