// W3-03 Kart race rules: static data (docs/design/kart.md sections 3.3, 3.8, 3.11, 4, 5.2, 6). Pure, no three.js.
// ITEMS (24 originals, ids + labels + kinds + glyph colours), ITEM_BANDS (position-weighted odds A..E, each column sums to 100),
// ITEM_SETS (maker presets), PERSONALITIES (12 AI drivers), CLASSES (speed classes), HIT (hit reactions), BOOST (boost sources),
// GP_POINTS, CUPS (default cup names), BATTLE_MODES, RACE_MODES. Everything here is original.

// ------------------------------------------------------------------ items
// kind: boost | projectile | homing | hunter | trap | area | bomb | defence | power | global | catchup | vision | economy | skill | theft | mobility | terrain
// uses: presses per pickup. hold: can be trailed behind as a shield. icon: short glyph for the HUD slot.
export const ITEMS = [
  { id: 'fizz_bottle', label: 'Fizz Bottle', kind: 'boost', uses: 1, icon: '⇑', color: '#3fc6ff', tip: 'One big boost (+40% for 1.6 s). Breaks breakable walls.' },
  { id: 'fizz_crate', label: 'Fizz Crate', kind: 'boost', uses: 3, icon: '⇈', color: '#1fa3ff', tip: 'Three Fizz Bottles, one per press.' },
  { id: 'golden_fizz', label: 'Golden Fizz', kind: 'boost', uses: 99, timed: 7, icon: '✦', color: '#ffc61a', tip: 'Unlimited boosts for 7 s: every press kicks again.' },
  { id: 'bonk_nut', label: 'Bonk Nut', kind: 'projectile', uses: 1, hold: true, icon: '●', color: '#b0703a', tip: 'Flies straight at 1.6x top speed and bounces off walls 5 times. Hold to trail it as a shield.' },
  { id: 'bonk_trio', label: 'Bonk Trio', kind: 'projectile', uses: 3, orbit: true, icon: '⁂', color: '#8a5a2e', tip: 'Three nuts orbit your kart, blocking hits; fire one per press.' },
  { id: 'seeker_wasp', label: 'Seeker Wasp', kind: 'homing', uses: 1, hold: true, icon: '✜', color: '#ffb000', tip: 'Follows the track to the next racer ahead and tumbles them.' },
  { id: 'tax_collector', label: 'Tax Collector', kind: 'hunter', uses: 1, icon: '¤', color: '#ff7ab8', tip: 'A flying piggy bank cruises to 1st place, hovers 3 s, then slams whoever leads: tumble and lose all coins.' },
  { id: 'soap_bar', label: 'Soap Bar', kind: 'trap', uses: 1, hold: true, icon: '▱', color: '#a8f0ff', tip: 'Drop it behind you or lob it ahead. Anyone who drives over it spins.' },
  { id: 'jack_box', label: 'Jack-in-the-Box', kind: 'trap', uses: 1, hold: true, icon: '¿', color: '#ff5a8a', tip: 'Looks like an item box (look closer: it spins the wrong way). Springs the victim 6 m up.' },
  { id: 'gum_glob', label: 'Gum Glob', kind: 'area', uses: 1, icon: '◍', color: '#ff8ad8', tip: 'Lobbed ahead: a sticky 5 m puddle for 20 s that slows everything, projectiles too.' },
  { id: 'pop_keg', label: 'Pop Keg', kind: 'bomb', uses: 1, hold: true, icon: '✹', color: '#ff4d3d', tip: 'Throw it far or drop it. Blows up after 2.5 s or on contact: tumble inside 3 m, spin to 6 m. Mind yourself.' },
  { id: 'bubble_shield', label: 'Bubble Shield', kind: 'defence', uses: 1, icon: '◯', color: '#7fe8ff', tip: 'Absorbs one hit within 12 s. Popping it gives you a little hop.' },
  { id: 'starburst', label: 'Starburst', kind: 'power', uses: 1, icon: '★', color: '#ffd23f', tip: '7.5 s invincible, +20% speed, off-road immune; tumbles anyone you touch.' },
  { id: 'wobble_gong', label: 'Wobble Gong', kind: 'global', uses: 1, icon: '♒', color: '#c99bff', tip: 'Every racer ahead of you wobbles for 4 s and drops the item they hold.' },
  { id: 'jumbo_juice', label: 'Jumbo Juice', kind: 'power', uses: 1, icon: '⬆', color: '#5fd35f', tip: '8 s giant: +10% speed, heaviest weight, squash karts and crush traps.' },
  { id: 'tow_kite', label: 'Tow Kite', kind: 'catchup', uses: 1, icon: '◇', color: '#ff9e3d', tip: 'Autopilot along the racing line at 1.6x for up to 6 s (ends early in 4th). Knocks racers aside.' },
  { id: 'fog_horn', label: 'Fog Horn', kind: 'vision', uses: 1, icon: '≋', color: '#9aa6c2', tip: 'Racers ahead get a fog bank for 5 s (rivals drive wider and slower in corners).' },
  { id: 'coin_purse', label: 'Coin Purse', kind: 'economy', uses: 1, icon: '◎', color: '#ffcf3a', tip: '+3 coins now, and a 6 m coin magnet for 6 s. Each coin is +1% top speed (max 10).' },
  { id: 'grapple_hook', label: 'Grapple Hook', kind: 'skill', uses: 1, icon: '⚓', color: '#6f86ff', tip: 'Latches the nearest racer ahead (30 m, narrow cone), reels you to +45% and slings you past.' },
  { id: 'magpie', label: 'Magpie', kind: 'theft', uses: 1, icon: '✈', color: '#3a4258', tip: 'Steals the item of the nearest racer ahead within 60 m (or 2 coins if they hold nothing).' },
  { id: 'pogo_spring', label: 'Pogo Spring', kind: 'mobility', uses: 1, icon: '⌇', color: '#38d6a0', tip: 'A 4 m jump on demand. Always trick-ready; clears traps and dodges the Tax slam.' },
  { id: 'wingding', label: 'Wingding', kind: 'projectile', uses: 3, icon: '⟲', color: '#ff6a3d', tip: 'Boomerang: flies 25 m out and comes back, hitting both ways. Three throws.' },
  { id: 'honk_blast', label: 'Honk Blast', kind: 'defence', uses: 2, icon: '◉', color: '#ff4f9a', tip: '8 m shockwave: destroys projectiles and traps (Wasps and the Tax Collector too) and spins racers. Two uses.' },
  { id: 'ice_tray', label: 'Ice Tray', kind: 'terrain', uses: 1, icon: '❄', color: '#bfefff', tip: 'Freezes the 30 m of road behind you for 15 s. Lovely for drifters, awful for everyone else.' },
];
export const ITEM_IDS = ITEMS.map((i) => i.id);
export const ITEM_BY_ID = Object.fromEntries(ITEMS.map((i) => [i.id, i]));

// Position bands (12 racers): A 1st, B 2nd-3rd, C 4th-6th, D 7th-9th, E 10th-12th. Percent chance; each column sums to 100.
//                       A   B   C   D   E
export const ITEM_BANDS = {
  fizz_bottle:   [0, 8, 12, 10, 4],
  fizz_crate:    [0, 0, 5, 12, 16],
  golden_fizz:   [0, 0, 0, 5, 12],
  bonk_nut:      [12, 14, 9, 3, 0],
  bonk_trio:     [0, 6, 8, 5, 0],
  seeker_wasp:   [0, 8, 11, 8, 3],
  tax_collector: [0, 0, 2, 5, 6],
  soap_bar:      [24, 12, 5, 0, 0],
  jack_box:      [10, 7, 3, 0, 0],
  gum_glob:      [8, 8, 5, 2, 0],
  pop_keg:       [0, 5, 6, 5, 2],
  bubble_shield: [12, 7, 4, 2, 0],
  starburst:     [0, 0, 2, 7, 13],
  wobble_gong:   [0, 0, 0, 3, 7],
  jumbo_juice:   [0, 0, 4, 7, 6],
  tow_kite:      [0, 0, 0, 5, 14],
  fog_horn:      [0, 3, 5, 4, 2],
  coin_purse:    [22, 8, 3, 0, 0],
  grapple_hook:  [0, 5, 6, 5, 3],
  magpie:        [0, 2, 4, 5, 5],
  pogo_spring:   [4, 4, 3, 2, 1],
  wingding:      [0, 3, 3, 3, 2],
  honk_blast:    [8, 0, 0, 0, 2],
  ice_tray:      [0, 0, 0, 2, 2],
};
export const BAND_NAMES = ['A', 'B', 'C', 'D', 'E'];

// Maker presets (kart.md 4.2). 'custom' uses the controller's tick list.
export const ITEM_SETS = {
  all: { label: 'All items', ids: ITEM_IDS },
  skill: { label: 'Skill only (no Gong, Tax Collector or Tow Kite)', ids: ITEM_IDS.filter((i) => !['wobble_gong', 'tax_collector', 'tow_kite'].includes(i)) },
  boosts: { label: 'Boosts only', ids: ['fizz_bottle', 'fizz_crate', 'golden_fizz', 'coin_purse', 'pogo_spring'] },
  traps: { label: 'Traps only', ids: ['soap_bar', 'jack_box', 'gum_glob', 'pop_keg', 'ice_tray'] },
  shooters: { label: 'Shooters (nuts, wasps, wingdings)', ids: ['bonk_nut', 'bonk_trio', 'seeker_wasp', 'wingding', 'bubble_shield', 'honk_blast'] },
  chaos: { label: 'Chaos (every item equally likely)', ids: ITEM_IDS, flat: true },
  none: { label: 'No items', ids: [] },
};
export const ITEM_SET_KEYS = Object.keys(ITEM_SETS);

// ------------------------------------------------------------------ boosts and hits (kart.md 3.3, 3.8)
export const BOOST = {
  startPerfect: { k: 0.30, t: 1.5 }, startGood: { k: 0.20, t: 0.8 },
  spark: { k: 0.20, t: 0.5 }, flare: { k: 0.25, t: 1.0 }, blaze: { k: 0.30, t: 1.6 },
  trick: { k: 0.22, t: 0.7 }, pad: { k: 0.35, t: 1.0 }, slip: { k: 0.18, t: 1.5 }, ring: { k: 0.25, t: 0.8 }, fizz: { k: 0.40, t: 1.6 },
  grapple: { k: 0.45, t: 1.2 },
};
// spin / tumble / squash / wobble / stuck / launch: duration (s), speed multiplier applied at the hit, top-speed cap while it lasts, coins lost
export const HIT = {
  spin: { t: 1.0, speedTo: 0.35, cap: 0.6, coins: 3, dropItem: false },
  tumble: { t: 1.6, speedTo: 0, cap: 0.3, coins: 3, dropItem: true },
  squash: { t: 2.0, speedTo: 0.6, cap: 0.6, coins: 0, dropItem: false },
  wobble: { t: 4.0, speedTo: 1, cap: 0.75, coins: 0, dropItem: false, lag: 0.2 },
  stuck: { t: 1.5, speedTo: 0.5, cap: 0.5, coins: 0, dropItem: false },
  launch: { t: 1.3, speedTo: 0.2, cap: 0.4, coins: 1, dropItem: false, up: 11 },
  bump: { t: 0.35, speedTo: 0.8, cap: 0.85, coins: 0, dropItem: false },
};
export const INVULN_AFTER_HIT = 1.5;

// ------------------------------------------------------------------ speed classes (kart.md 3.11)
export const CLASSES = {
  breezy: { label: 'Breezy', speed: 0.8, ai: 0.85, noTax: true, autoDrift: true, tip: 'Gentle: slower karts, softer rivals, no Tax Collector.' },
  brisk: { label: 'Brisk', speed: 1.0, ai: 1.0, tip: 'The standard class.' },
  blazing: { label: 'Blazing', speed: 1.25, ai: 1.12, tip: 'Fast karts and sharp rivals.' },
  mirror: { label: 'Mirror', speed: 1.25, ai: 1.12, mirror: true, tip: 'Blazing speed on the mirrored track.' },
  bonkers: { label: 'Bonkers', speed: 1.5, ai: 1.18, brakeDrift: true, tip: 'Absurd speed; braking while drifting tightens the slide.' },
};
export const CLASS_KEYS = Object.keys(CLASSES);
export const BASE_TOP = 20; // m/s, Brisk class, stat 5

// ------------------------------------------------------------------ AI personalities (kart.md 5.2)
// line, drift, aggro, itemIQ, risk, steady: 1..10. Extra behaviour flags are read by race/ai.js.
export const PERSONALITIES = [
  { id: 'pacer', name: 'Metronome Mabel', arche: 'The Pacer', line: 9, drift: 6, aggro: 2, itemIQ: 6, risk: 2, steady: 10, color: '#4d8dff', body: 'sprocket', tip: 'Perfect clean laps, never fights: the benchmark to beat.' },
  { id: 'bully', name: 'Bash Brannigan', arche: 'The Bully', line: 5, drift: 4, aggro: 10, itemIQ: 4, risk: 5, steady: 6, color: '#ff5a3d', body: 'brick', weight: 9, tip: 'Heavy kart; swerves to shove you and saves big items for packs.' },
  { id: 'drifter', name: 'Slidey Sol', arche: 'The Drifter', line: 7, drift: 10, aggro: 3, itemIQ: 5, risk: 6, steady: 7, color: '#ff9e3d', body: 'tub', straightMul: 0.97, tip: 'Drifts everything, always to the top tier; weaker on straights.' },
  { id: 'sniper', name: 'Deadeye Dot', arche: 'The Sniper', line: 6, drift: 5, aggro: 7, itemIQ: 10, risk: 3, steady: 8, color: '#38d6a0', body: 'needle', tip: 'Holds projectiles until she has a clean straight shot, and leads her targets.' },
  { id: 'hoarder', name: 'Pocket Percy', arche: 'The Hoarder', line: 6, drift: 5, aggro: 2, itemIQ: 9, risk: 2, steady: 8, color: '#b0703a', body: 'soapbox', trails: true, tip: 'Always trails an item as a shield and saves Honk Blasts for the perfect moment.' },
  { id: 'rabbit', name: 'Flash Fenna', arche: 'The Rabbit', line: 8, drift: 7, aggro: 4, itemIQ: 4, risk: 7, steady: 4, color: '#ffd23f', body: 'pipsqueak', perfectStart: true, fade: 0.06, tip: 'Nails every start boost and leads lap 1, then fades by the last lap.' },
  { id: 'closer', name: 'Slowburn Bo', arche: 'The Closer', line: 6, drift: 6, aggro: 5, itemIQ: 7, risk: 5, steady: 9, color: '#9b6bff', body: 'roller', closer: true, tip: 'Starts slow and gains every lap: dangerous on the final lap.' },
  { id: 'shortcut', name: 'Cutty Quill', arche: 'The Shortcutter', line: 6, drift: 6, aggro: 4, itemIQ: 6, risk: 10, steady: 5, color: '#5fd35f', body: 'buggy', tip: 'Takes every shortcut, saves boosts for them, and sometimes fails spectacularly.' },
  { id: 'clown', name: 'Wobbles McGee', arche: 'The Clown', line: 3, drift: 3, aggro: 5, itemIQ: 2, risk: 8, steady: 2, color: '#ff6ab8', body: 'trolley', instantItems: true, honks: true, tip: 'Uses items instantly, hits his own traps and honks constantly. A soft, funny opponent.' },
  { id: 'leech', name: 'Shadow Shay', arche: 'The Leech', line: 7, drift: 6, aggro: 3, itemIQ: 7, risk: 4, steady: 8, color: '#3a4258', body: 'dart', drafts: true, tip: 'Sits in the slipstream of whoever is ahead (often you) and passes at the line.' },
  { id: 'showboat', name: 'Flip Fizzwick', arche: 'The Showboat', line: 6, drift: 7, aggro: 3, itemIQ: 5, risk: 9, steady: 5, color: '#2ec4b6', body: 'cycle', tricks: true, tip: 'Tricks off everything and fumbles about one landing in six.' },
  { id: 'blocker', name: 'Gatekeeper Gru', arche: 'The Blocker', line: 7, drift: 5, aggro: 8, itemIQ: 8, risk: 2, steady: 8, color: '#c03a5a', body: 'coach', blocks: true, weight: 8, tip: 'Mirrors the lane of the racer behind him and drops traps on the racing line.' },
];
export const PERSONALITY_IDS = PERSONALITIES.map((p) => p.id);
export const PERSONALITY_BY_ID = Object.fromEntries(PERSONALITIES.map((p) => [p.id, p]));

// ------------------------------------------------------------------ modes, points, cups (kart.md 6)
export const RACE_MODES = {
  race: { label: 'Race', tip: 'A single race: laps, rivals and items.' },
  gp: { label: 'Grand Prix', tip: 'One track of a 4-track cup: points carry over between the cup\'s levels.' },
  timetrial: { label: 'Time trial', tip: 'Solo against the clock with 3 Fizz Bottles and your best ghost.' },
  balloon: { label: 'Balloon Bash', tip: 'Battle: 3 balloons each; hits pop one; last kart with balloons wins.' },
  coins: { label: 'Coin Scramble', tip: 'Battle: grab the most coins before time runs out; hits spill half.' },
  tag: { label: 'Crown Tag', tip: 'Bump the holder to steal the crown. Most time wearing it wins.' },
  elimination: { label: 'Last Wheel', tip: 'Race where last place is towed away every 25 s.' },
};
export const RACE_MODE_KEYS = Object.keys(RACE_MODES);
export const GP_POINTS = [15, 12, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1];
const GP_EIGHT = [15, 12, 10, 8, 6, 4, 2, 1];
export const pointsFor = (place, count) => (count === 8 ? GP_EIGHT : GP_POINTS)[place - 1] ?? 0;
export const CUPS = [
  { id: 'acorn', name: 'Acorn Cup', color: '#c98a3a', tracks: ['Clover Loop', 'Trophy Park', 'Picnic Run', 'Sandal Coast'] },
  { id: 'clover', name: 'Clover Cup', color: '#4ba85b', tracks: ['Pebble Ring', 'Windmill Whirl', 'Sunday Roast Raceway', "Champions' Circuit"] },
  { id: 'brass', name: 'Brass Cup', color: '#c58c2e', tracks: ['Canyon Run', 'Stampede Run', 'Low Tide Lap', 'Copper Kettle'] },
  { id: 'lantern', name: 'Lantern Cup', color: '#ff9e3d', tracks: ['Midnight Manor', 'Origami Overpass', 'Solstice Sprint', 'Grimgate Gauntlet'] },
  { id: 'comet', name: 'Comet Cup', color: '#4d8dff', tracks: ['Rush Hour Ring', 'Ringside Run', 'Yodelhorn Descent', 'Northlight Bend'] },
  { id: 'crown', name: 'Crown Cup', color: '#ffd23f', tracks: ['Rush Hour Rampage', 'Calliope Loop', 'Jetstream Jubilee', 'Bell Tower Switchbacks'] },
];
export const TROPHY = (rank) => (rank === 1 ? 'gold' : rank === 2 ? 'silver' : rank === 3 ? 'bronze' : null);

// grid colours for racers without a personality colour, and the player's
export const RACER_COLORS = ['#ff5a5a', '#4d8dff', '#ffc61a', '#34c768', '#9b6bff', '#ff8a1f', '#2ec4b6', '#ff6ab8', '#c03a5a', '#5fd35f', '#3a4258', '#b0703a'];
export const PLAYER_COLOR = '#ffffff';
