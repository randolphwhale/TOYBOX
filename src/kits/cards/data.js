// W3-06 Cards kit: static data for the trading cards and the original tabletop game "Shelf Scuffle" (docs/design/cards_home_rpg.md
// section 2). Pure data + tiny helpers, no DOM, no three.js. Everything named here is original.
//
// Exports
//   RARITIES [{id, label, gem, odds, limit, shred, craft, color}], RARITY (by id), RARITY_ORDER
//   KEYWORDS [{id, name, text, pts, n (takes a number), kind:'static'|'trigger'}] (41 implemented), KW (by id)
//   SCENES {kind: {name, text}} (global rules a Scene card sets), FRANCHISE_PLANS {fr: {plan, lead:[kw]}}
//   BASICS (30 hand-authored Shelf Basics), TOKENS (cards that only exist in play), STARTERS (4 x 10 ids, two copies each)
//   PACK_LINES [{id, label, desc, slots, filter, how}], DUELISTS (20) [{id, name, fr, deck, ai, quirk, lines, reward}], QUIRKS
//   SET_REWARDS (18 / 30 / 36 owned), TABLE_SKINS, SLEEVES
export const RARITIES = [
  { id: 'C', label: 'Common', gem: 'button', odds: 0.70, limit: 2, shred: 5, craft: 20, color: '#9aa1ad' },
  { id: 'U', label: 'Uncommon', gem: 'button', odds: 0.22, limit: 2, shred: 10, craft: 50, color: '#3fbf5f' },
  { id: 'R', label: 'Rare', gem: 'marble', odds: 0.065, limit: 2, shred: 25, craft: 120, color: '#3f8cff' },
  { id: 'E', label: 'Epic', gem: 'jewel', odds: 0.013, limit: 2, shred: 60, craft: 300, color: '#a35bff' },
  { id: 'L', label: 'Legendary', gem: 'star', odds: 0.002, limit: 1, shred: 150, craft: 800, color: '#ffb81f' },
];
export const RARITY = Object.fromEntries(RARITIES.map((r) => [r.id, r]));
export const RARITY_ORDER = { C: 0, U: 1, R: 2, E: 3, L: 4 };
export const FOIL_ODDS = 1 / 12;
export const TYPES = { toy: 'Toy', trick: 'Trick', gadget: 'Gadget', scene: 'Scene' };

// ------------------------------------------------------------------ keywords (rule text shown on chips / tooltips)
// kind 'trigger' = an "X: effect" line (the effect lives in card.fx); 'static' = a property of the Toy (card.kw).
export const KEYWORDS = [
  { id: 'unbox', name: 'Unbox', text: 'Does its effect when played from your hand.', pts: 0, kind: 'trigger' },
  { id: 'topple', name: 'Topple', text: 'Does its effect when this Toy is defeated.', pts: 0, kind: 'trigger' },
  { id: 'windup', name: 'Wind-up', n: true, text: 'Gains a key-turn at each of your Winds; on the Nth it does its effect and starts again.', pts: 0, kind: 'trigger' },
  { id: 'encore', name: 'Encore', text: 'Does its effect after it attacks, if it is still on the shelf.', pts: 0, kind: 'trigger' },
  { id: 'combo', name: 'Combo', text: 'Bonus effect if you already played another card this turn.', pts: 0, kind: 'trigger' },
  { id: 'zippy', name: 'Zippy', text: 'Not Boxed when played: it attacks the turn it arrives.', pts: 2 },
  { id: 'guard', name: 'Guard', text: 'Enemy Toys in the two neighbouring lanes must attack this Toy instead of their own lane.', pts: 2 },
  { id: 'armour', name: 'Armour', n: true, text: 'Every hit on it is reduced by N.', pts: 2 },
  { id: 'pierce', name: 'Pierce', text: 'Ignores Armour and Bubble.', pts: 1 },
  { id: 'bubble', name: 'Bubble', text: 'The first damage it would take is ignored, then the bubble pops.', pts: 2 },
  { id: 'floaty', name: 'Floaty', text: 'Its attacks fly over the Toy opposite and hit the Toybox, unless that Toy is Floaty or has Reach.', pts: 2 },
  { id: 'reach', name: 'Reach', text: 'Blocks Floaty attackers.', pts: 1 },
  { id: 'trample', name: 'Trample', text: 'Damage beyond the defender\'s Health carries on to the Toybox.', pts: 1 },
  { id: 'sweep', name: 'Sweep', text: 'Also deals its Power to enemy Toys in the neighbouring lanes.', pts: 3 },
  { id: 'zap', name: 'Zap', n: true, text: 'At the start of your Scuffle it deals N to the Toy opposite (never the Toybox).', pts: 1 },
  { id: 'prickly', name: 'Prickly', n: true, text: 'Deals N to any Toy that attacks it.', pts: 1 },
  { id: 'sticky', name: 'Sticky', text: 'Toys it damages become Stuck (cannot be moved until their owner\'s next Tidy).', pts: 1 },
  { id: 'freeze', name: 'Freeze', text: 'Toys it damages become Frozen (they skip their next attack).', pts: 3 },
  { id: 'soak', name: 'Soak', text: 'Toys it damages become Soggy (-1 Power, +2 damage from Zap) and stop Burning.', pts: 1 },
  { id: 'scorch', name: 'Scorch', n: true, text: 'Toys it damages start Burning for N turns (1 damage at each of their owner\'s Winds).', pts: 1 },
  { id: 'shove', name: 'Shove', n: true, text: 'After it hits, the Toy opposite slides N slots toward the nearer edge, pushing neighbours. Past the edge it falls off the shelf.', pts: 2 },
  { id: 'gust', name: 'Gust', text: 'Unbox: moves the Toy opposite one slot into an empty slot (never off the shelf).', pts: 1 },
  { id: 'anchored', name: 'Anchored', text: 'Cannot be Shoved, Gusted, Nudged or Bounced.', pts: 1 },
  { id: 'bounce', name: 'Bounce', text: 'Unbox: returns the Toy opposite to its owner\'s hand.', pts: 3 },
  { id: 'hidden', name: 'Hidden', text: 'Cannot be chosen by enemy Tricks or hit by Zap until it has attacked once.', pts: 1 },
  { id: 'cheer', name: 'Cheer', text: 'Friendly Toys in the neighbouring slots have +1 Power.', pts: 2 },
  { id: 'grow', name: 'Grow', text: '+1 Power at each of your Winds.', pts: 2 },
  { id: 'drain', name: 'Drain', text: 'Damage it deals to the Toybox also restores that much of your Stuffing.', pts: 2 },
  { id: 'haunt', name: 'Haunt', text: 'The first time it Topples, a 1/1 Ghost copy with its keywords goes to your hand (cost 1).', pts: 2 },
  { id: 'lucky', name: 'Lucky', text: 'Once: when it would Topple, flip a coin; heads, it stays at 1 Health.', pts: 1 },
  { id: 'juggle', name: 'Juggle', text: 'After it attacks it swaps slots with a neighbouring friendly Toy, for free.', pts: 1 },
  { id: 'rally', name: 'Rally', text: '+1 Power this turn each time you play another Toy.', pts: 1 },
  { id: 'snack', name: 'Snack', n: true, text: 'Unbox: add N Snacks to your hand (0-cost Trick: heal a Toy 2 and give it +1 Power this turn).', pts: 1 },
  { id: 'scrap', name: 'Scrap', n: true, text: 'Topple: gain N extra Batteries at your next Wind.', pts: 1 },
  { id: 'bank', name: 'Bank', n: true, text: 'While it is on your shelf, up to N unspent Batteries carry over to your next turn.', pts: 1 },
  { id: 'smash', name: 'Smash', text: 'When it attacks, it wrecks the enemy Gadget in its lane.', pts: 1 },
  { id: 'mirror', name: 'Mirror', text: 'The first enemy Trick that targets it hits one of the caster\'s own Toys instead.', pts: 2 },
  { id: 'rummage', name: 'Rummage', n: true, text: 'Unbox: draw N cards, then put your highest-cost card back under your deck.', pts: 1 },
  { id: 'laststand', name: 'Last Stand', text: '+2 Power while your Toybox has 8 Stuffing or less.', pts: 1 },
  { id: 'echo', name: 'Echo', text: 'Tricks only: the first time you play it, it comes back to your hand costing 2 more.', pts: 0 },
  { id: 'teamup', name: 'Team-up', text: '+1/+1 while you have another Toy from its world on your shelf.', pts: 1 },
];
export const KW = Object.fromEntries(KEYWORDS.map((k) => [k.id, k]));
export const STATUSES = {
  boxed: { name: 'Boxed', text: 'Just arrived: cannot attack this turn.' },
  soggy: { name: 'Soggy', text: '-1 Power; takes +2 damage from Zap. Dries at its owner\'s next Tidy.' },
  burning: { name: 'Burning', text: 'Takes 1 damage at its owner\'s Wind for the shown number of turns.' },
  frozen: { name: 'Frozen', text: 'Skips its next attack.' },
  stuck: { name: 'Stuck', text: 'Cannot be Nudged, Shoved, Gusted or Bounced until its owner\'s next Tidy.' },
  dented: { name: 'Dented', text: 'Fell off the shelf once: costs 1 more for the rest of the game.' },
};

// ------------------------------------------------------------------ Scenes (one in play; a new one replaces it)
export const SCENES = {
  rain: { name: 'Rain', text: 'Floaty does nothing. Zap deals +1.' },
  snow: { name: 'Snow', text: 'Toys that cost 5 or more arrive Frozen.' },
  wind: { name: 'Wind', text: 'After each Scuffle every Toy drifts one slot toward slot 4 when it can.' },
  night: { name: 'Night', text: 'Toys that cost 2 or less are Hidden.' },
  ice: { name: 'Ice', text: 'Every Shove pushes 1 slot further.' },
  mud: { name: 'Mud', text: 'Nobody can Nudge.' },
  grass: { name: 'Tall Grass', text: 'Toys in slots 1 and 4 are Hidden.' },
  sun: { name: 'Sunshine', text: 'Toys in the two middle lanes have +1 Power.' },
  fog: { name: 'Fog', text: 'Toys deal 1 less damage to the Toybox (minimum 1).' },
  feast: { name: 'Feast', text: 'At each Wind, the active player heals every one of their Toys by 1.' },
  storm: { name: 'Storm', text: 'At each Wind, lightning deals 1 damage to a random Toy on each shelf.' },
  market: { name: 'Market Day', text: 'Tricks cost 1 less (minimum 0).' },
  manor: { name: 'Haunted Manor', text: 'The first Toy each player loses each turn returns to their hand costing 0.' },
};

// ------------------------------------------------------------------ franchise plans (what each of the 16 sets is for)
export const FRANCHISE_PLANS = {
  meadow: { plan: 'Go wide with cheap critters', lead: ['rally', 'cheer', 'bounce'], scene: 'sun' },
  star: { plan: 'Evasion and lane sniping', lead: ['floaty', 'zap', 'pierce'], scene: 'night' },
  realm: { plan: 'Walls, then a siege turn', lead: ['armour', 'guard', 'laststand'], scene: 'grass' },
  tide: { plan: 'Flood lanes, shove things overboard', lead: ['soak', 'shove', 'drain'], scene: 'rain' },
  gulch: { plan: 'Clockwork that pays off on a timer', lead: ['windup', 'scrap', 'bank'], scene: 'wind' },
  gloom: { plan: 'Things that will not stay gone', lead: ['haunt', 'hidden', 'drain'], scene: 'manor' },
  fern: { plan: 'Huge bodies, overrun', lead: ['trample', 'grow', 'armour'], scene: 'mud' },
  volt: { plan: 'Cheap tricks, chained turns', lead: ['zippy', 'combo', 'echo'], scene: 'storm' },
  champ: { plan: 'Formations and team buffs', lead: ['cheer', 'teamup', 'juggle'], scene: 'sun' },
  crumb: { plan: 'Feed and fatten', lead: ['snack', 'grow', 'bubble'], scene: 'feast' },
  frost: { plan: 'Stall and snowball', lead: ['freeze', 'bubble', 'grow'], scene: 'snow' },
  fold: { plan: 'Flexible cards and copies', lead: ['mirror', 'bounce', 'gust'], scene: 'wind' },
  dune: { plan: 'Bluffs, reflection and heat', lead: ['hidden', 'mirror', 'scorch'], scene: 'fog' },
  stomp: { plan: 'Wreck fixtures, own two lanes', lead: ['smash', 'sweep', 'trample'], scene: 'ice' },
  carni: { plan: 'Controlled chaos, position swaps', lead: ['juggle', 'lucky', 'gust'], scene: 'market' },
  cloud: { plan: 'Wind control of both shelves', lead: ['gust', 'floaty', 'shove'], scene: 'wind' },
};

// ------------------------------------------------------------------ Shelf Basics (30, hand-authored). fig = figurine art (art.js)
// or art = an existing part id. fx: [{when, do, n, tgt, ...}] (engine.js verbs). Gadget g: {pad|wall|turret|engine|conveyor, ...}
const T = (n, name, cost, pow, hp, kw, rarity, art, fx, flavour) => ({ id: 'basic_' + n, n, name, type: 'toy', cost, pow, hp, kw: kw || {}, rarity, ...art, fx: fx || [], flavour });
const K = (n, name, cost, rarity, art, fx, tgt, flavour) => ({ id: 'basic_' + n, n, name, type: 'trick', cost, rarity, ...art, fx, tgt, flavour });
const G = (n, name, cost, rarity, art, g, flavour) => ({ id: 'basic_' + n, n, name, type: 'gadget', cost, rarity, ...art, g, flavour });
const S = (n, name, cost, rarity, art, scene, flavour) => ({ id: 'basic_' + n, n, name, type: 'scene', cost, rarity, ...art, scene, flavour });
export const BASICS = [
  T(1, 'Wind-up Mouse', 1, 1, 1, { zippy: 1 }, 'C', { fig: 'mouse' }, null, 'Wound tight, aimed at nothing in particular.'),
  T(2, 'Paper Boat', 1, 1, 2, {}, 'C', { fig: 'boat' }, null, 'Folded from yesterday\'s homework.'),
  T(3, 'Tin Drummer', 2, 1, 3, { cheer: 1 }, 'C', { fig: 'drummer' }, null, 'Keeps the whole shelf in step.'),
  T(4, 'Sock Puppet', 2, 2, 3, {}, 'C', { fig: 'puppet' }, null, 'Has opinions. Loud ones.'),
  T(5, 'Marble Roller', 2, 3, 1, { trample: 1 }, 'C', { fig: 'marble' }, null, 'Once it starts rolling, it does not stop.'),
  T(6, 'Bath Duck', 2, 1, 3, {}, 'C', { art: 'fun_rubber_duck' }, [{ when: 'unbox', do: 'status', status: 'soggy', tgt: 'opp' }], 'Squeak means splash.'),
  T(7, 'Block Golem', 3, 2, 3, { guard: 1 }, 'C', { fig: 'golem' }, null, 'Stacked by a toddler, guarded by a giant.'),
  T(8, 'Kite Tail', 3, 2, 3, { floaty: 1 }, 'C', { fig: 'kite' }, null, 'Rides the draught from the window.'),
  T(9, 'Pop-gun Sentry', 3, 1, 4, { zap: 1 }, 'C', { fig: 'popgun' }, null, 'Pop. Pop. Pop.'),
  T(10, 'Jack-in-a-Crate', 3, 3, 2, {}, 'U', { fig: 'jack' }, [{ when: 'unbox', do: 'shove', n: 1, tgt: 'opp' }], 'Nobody ever expects the spring.'),
  T(11, 'Yo-yo Ace', 4, 3, 4, { juggle: 1 }, 'U', { fig: 'yoyo' }, null, 'Walks the dog, then walks the shelf.'),
  T(12, 'Teddy Brawler', 4, 4, 5, {}, 'C', { fig: 'teddy' }, null, 'Soft on the outside. Also soft on the inside.'),
  T(13, 'Glue Gremlin', 4, 2, 6, { sticky: 1 }, 'U', { fig: 'gremlin' }, null, 'Leaves a trail of craft paste.'),
  T(14, 'Rocking Stallion', 5, 5, 4, { zippy: 1 }, 'U', { fig: 'horse' }, null, 'Rocks forward, never back.'),
  T(15, 'Robo Butler', 5, 3, 6, {}, 'R', { fig: 'butler' }, [{ when: 'windup', every: 2, do: 'draw', amount: 1 }], 'Will that be all? (It never is.)'),
  T(16, 'Dust Bunny King', 6, 5, 6, {}, 'R', { fig: 'bunny' }, [{ when: 'topple', do: 'token', card: 'token_dustbunny', amount: 2 }], 'Rules everything under the bed.'),
  T(17, 'Big Blocksaurus', 7, 7, 7, { trample: 1 }, 'E', { fig: 'dino' }, null, 'The last thing built before bedtime.'),
  K(18, 'Pillow Whack', 1, 'C', { fig: 'pillow' }, [{ do: 'dmg', n: 2 }], 'enemy', 'Feathers everywhere.'),
  K(19, 'Sticker Star', 1, 'C', { fig: 'sticker' }, [{ do: 'buff', pow: 1, hp: 2 }], 'friend', 'Gold star for effort.'),
  K(20, 'Tidy Up', 2, 'U', { fig: 'broom' }, [{ do: 'bounce', max: 3 }], 'anyToy', 'Everything back in the box.'),
  K(21, 'Juice Box', 2, 'C', { fig: 'juice' }, [{ do: 'healBox', n: 3 }, { do: 'draw', amount: 1 }], 'none', 'Bendy straw included.'),
  K(22, 'Big Shove', 2, 'U', { fig: 'glove' }, [{ do: 'shove', n: 2 }], 'enemy', 'Two hands. Full push.'),
  K(23, 'Rummage Sale', 3, 'U', { fig: 'box' }, [{ do: 'rummage', n: 3 }], 'none', 'Everything must go (back in the deck).'),
  K(24, 'Tantrum', 4, 'R', { fig: 'tantrum' }, [{ do: 'aoe', n: 2, side: 'enemy' }], 'none', 'It is not fair!'),
  G(25, 'Spring Pad', 2, 'U', { art: 'spring' }, { kind: 'pad', kw: 'zippy' }, 'Boing.'),
  G(26, 'Brick Wall', 2, 'C', { art: 'brick' }, { kind: 'wall', n: 5 }, 'Two bricks thick, one brick high.'),
  G(27, 'Spike Mat', 2, 'C', { art: 'make_trap_spikes' }, { kind: 'pad', kw: 'prickly', n: 1 }, 'Watch your step.'),
  G(28, 'Piggy Bank', 3, 'R', { fig: 'piggy' }, { kind: 'bank', n: 2 }, 'Clink.'),
  S(29, 'Rainy Day', 2, 'U', { art: 'rain_cloud' }, 'rain', 'Indoor games only.'),
  S(30, 'Bedtime', 3, 'E', { art: 'night_lamp' }, 'night', 'Lights out. Small ones hide.'),
];
// cards that only exist during a duel (never collected)
export const TOKENS = [
  { id: 'token_dustbunny', name: 'Dust Bunny', type: 'toy', cost: 1, pow: 1, hp: 1, kw: {}, fig: 'bunny', token: true },
  { id: 'token_sprout', name: 'Sprout', type: 'toy', cost: 1, pow: 1, hp: 1, kw: {}, art: 'flowers', token: true },
  { id: 'token_slice', name: 'Cake Slice', type: 'toy', cost: 1, pow: 1, hp: 1, kw: { snack: 0 }, fig: 'cake', token: true },
  { id: 'token_snack', name: 'Snack', type: 'trick', cost: 0, fx: [{ do: 'heal', n: 2 }, { do: 'pep', pow: 1 }], tgt: 'friend', fig: 'cake', token: true },
  { id: 'token_spare', name: 'Spare Battery', type: 'trick', cost: 0, fx: [{ do: 'battery', n: 1 }], tgt: 'none', fig: 'battery', token: true },
  { id: 'token_mound', name: 'Mound', type: 'toy', cost: 1, pow: 0, hp: 2, kw: { anchored: 1 }, fig: 'box', token: true },
];
// starter decks: two copies of each of 10 basics
export const STARTERS = [
  { id: 'quick_paws', name: 'Quick Paws', plan: 'Hit first; win the edges with shoves', cards: [1, 5, 4, 8, 11, 14, 19, 18, 25, 22] },
  { id: 'block_fort', name: 'Block Fort', plan: 'Wall up, chip with Zap, finish with a 7-drop', cards: [3, 7, 9, 13, 15, 17, 26, 21, 24, 18] },
  { id: 'bath_time', name: 'Bath Time', plan: 'Soggy and Zap; bounce and shove for tempo', cards: [2, 6, 9, 10, 11, 12, 20, 22, 29, 23] },
  { id: 'toy_parade', name: 'Toy Parade', plan: 'Fill the shelf, bank Batteries, out-value', cards: [1, 3, 4, 12, 15, 16, 19, 21, 28, 30] },
].map((s) => ({ ...s, cards: s.cards.flatMap((n) => ['basic_' + n, 'basic_' + n]) }));

// ------------------------------------------------------------------ pack lines (16 franchise boosters + 8 themed)
// slots: 5 entries, each the minimum rarity of that slot. filter(card) limits the pool. foil: guaranteed foils.
export const PACK_THEMED = [
  { id: 'basics', label: 'Shelf Basics Pack', desc: 'The 30 Shelf Basics: the backbone of every deck.', color: '#ffb13d', slots: ['C', 'C', 'C', 'U', 'U'], how: 'Tutorial and the first duel wins' },
  { id: 'critter', label: 'Critter Pack', desc: 'Toys only, from any world.', color: '#52d06a', slots: ['C', 'C', 'C', 'U', 'R'], how: 'Taming pals and hatching eggs' },
  { id: 'workshop', label: 'Workshop Pack', desc: 'Tricks and Gadgets from any world.', color: '#ff8a3d', slots: ['C', 'C', 'C', 'U', 'R'], how: 'Crafting and garage milestones' },
  { id: 'postcard', label: 'Postcard Pack', desc: 'Scenes and landmark cards.', color: '#4dc3ff', slots: ['C', 'C', 'U', 'U', 'R'], how: 'Photo goals and museum gifts' },
  { id: 'boss', label: 'Boss Pack', desc: 'Three cards, all Rare or better.', color: '#e0384f', slots: ['R', 'R', 'R'], how: 'Beating a boss for the first time' },
  { id: 'lucky', label: 'Lucky Dip Pack', desc: 'Mixed worlds, two chances at a foil.', color: '#ff5fa8', slots: ['C', 'C', 'C', 'U', 'R'], foilOdds: 2 / 12, how: 'The Daily Box and lucky finds' },
  { id: 'deluxe', label: 'Deluxe Pack', desc: 'Five cards: one guaranteed foil and two Rare-or-better slots.', color: '#ffd23f', slots: ['C', 'C', 'U', 'R', 'R'], foil: 1, how: 'Gold medals, full sticker pages, maker rewards' },
  { id: 'any', label: 'Toybox Booster', desc: 'A booster from every world at once.', color: '#9b6bff', slots: ['C', 'C', 'C', 'U', 'R'], how: 'Card shops and treasure' },
];
export const FRANCHISE_PACK_NAMES = {
  meadow: 'Wobble Meadows Booster', star: 'Starhopper Booster', realm: 'Emberhold Booster', tide: 'Brinebeard Booster', gulch: 'Brasswater Booster',
  gloom: 'Gloomwick Booster', fern: 'Thunderfern Booster', volt: 'Voltage Booster', champ: 'Playground Booster', crumb: 'Crumb Kingdom Booster',
  frost: 'Frostfiddle Booster', fold: 'Paperfold Booster', dune: 'Sunscript Booster', stomp: 'Big Stomp Booster', carni: 'Cogwork Booster', cloud: 'Cloudcastle Booster',
};
export const PACK_PRICES = { basics: 30, any: 60, critter: 50, workshop: 50, postcard: 50, lucky: 70, boss: 150, deluxe: 220, franchise: 60 };
export const PITY = { L: 30, E: 8 };

// ------------------------------------------------------------------ table quirks (house rules) and NPC duellists
// Each quirk patches the duel rules (engine.js reads rules.*). text = how the duellist explains it.
export const QUIRKS = {
  none: { label: 'Standard rules', text: 'Standard rules.', rules: {} },
  tutorial: { label: 'Open hands', text: 'Friendly game: both hands are played face up and every phase is explained.', rules: { open: true, coach: true } },
  sprouts: { label: 'Garden start', text: 'Both shelves start with a 1/1 Sprout in slot 2.', rules: { startToy: { slot: 1, card: 'token_sprout' } } },
  lane4: { label: 'Open window', text: 'Floaty hits through lane 4 deal double.', rules: { floatyDoubleLane: 3 } },
  walls: { label: 'Castle walls', text: 'Both Toyboxes start with a Brick Wall 3 in every lane.', rules: { startWalls: 3 } },
  wet: { label: 'Wet edges', text: 'The edges are wet: every Shove pushes 1 further.', rules: { shoveBonus: 1 } },
  clock: { label: 'Big batteries', text: 'Batteries go up to 10.', rules: { batteryCap: 10 } },
  night: { label: 'Endless night', text: 'The Night Scene is always in play.', rules: { scene: 'night' } },
  quick: { label: 'Short decks', text: 'Decks are trimmed to 16 cards and everything costs 1 less.', rules: { deckCut: 16, costMod: -1 } },
  rush: { label: 'Double draw', text: 'Each player draws 2 cards a turn; hand limit 5.', rules: { draw: 2, handMax: 5 } },
  bestof: { label: 'Tough crowd', text: 'Both Toyboxes have 25 Stuffing.', rules: { stuffing: 25 } },
  snacks: { label: 'Snack break', text: 'At the start of each turn the active player gets a Snack.', rules: { turnToken: 'token_snack' } },
  icy: { label: 'Icy corner', text: 'Slot 1 on both shelves is icy: Toys there cannot be Nudged, Shoved or Gusted.', rules: { anchorSlot: 0 } },
  mirror: { label: 'Mirror match', text: 'You play a copy of my deck.', rules: { mirrorMatch: true } },
  heat: { label: 'Heatwave', text: 'The sun is hot: every Toy arrives Burning for 1 turn.', rules: { arriveBurning: 1 } },
  wide: { label: 'Long shelf', text: 'Shelves are 5 slots wide.', rules: { width: 5 } },
  rotate: { label: 'Carousel', text: 'After each Scuffle both shelves turn one slot toward the last slot, wrapping round.', rules: { rotate: true } },
  windy: { label: 'Gale', text: 'The Wind Scene is always in play.', rules: { scene: 'wind' } },
  twins: { label: 'Two hands', text: 'We share a 30-card deck and 30 Stuffing.', rules: { foeStuffing: 30, foeDeck: 30 } },
  singleton: { label: 'One of each', text: 'Singleton: every card in my deck is different.', rules: {} },
  gauntlet: { label: 'Champion\'s table', text: 'My Toybox has 30 Stuffing and I start with 2 extra Batteries.', rules: { foeStuffing: 30, foeBattery: 2 } },
};
// deck: 'starter:<id>' | 'theme:<fr>' | 'legend' | 'mix:<fr>+<fr>' ; ai 1..3 ; reward: pack line + lint
export const DUELISTS = [
  { id: 'nan_thimble', name: 'Nan Thimble', fr: 'meadow', deck: 'starter:toy_parade', ai: 1, quirk: 'tutorial', reward: { pack: 'basics', lint: 25 }, look: { fr: 'meadow', hair: 0xdcdcdc, body: 0x9b6bff },
    lines: { intro: 'Pull up a stool, dear. Four slots, two edges, and mind you don\'t fall off!', win: 'Well played! You\'ll be a shelf champion yet.', lose: 'Not to worry. Again?', taunt: 'Oops-a-daisy, off the shelf it goes!' } },
  { id: 'burr', name: 'Burr the Gardener', fr: 'meadow', deck: 'theme:meadow', ai: 1, quirk: 'sprouts', reward: { pack: 'meadow', lint: 25 }, look: { fr: 'meadow', hair: 0x8a5a2e, body: 0x52a03a },
    lines: { intro: 'Everything grows if you let it. Even a shelf.', win: 'You pruned me proper.', lose: 'Weeded!', taunt: 'Back in the compost with you.' } },
  { id: 'ensign_quill', name: 'Ensign Quill', fr: 'star', deck: 'theme:star', ai: 2, quirk: 'lane4', reward: { pack: 'star', lint: 30 }, look: { fr: 'star', hair: 0x2a2a3a, body: 0x2b4a9a },
    lines: { intro: 'Shields up. Lane four is wide open, cadet.', win: 'Outflown. Logged and noted.', lose: 'Clean sweep. Dismissed!', taunt: 'Ejected into the void!' } },
  { id: 'dame_hollis', name: 'Dame Hollis Ironpot', fr: 'realm', deck: 'theme:realm', ai: 2, quirk: 'walls', reward: { pack: 'realm', lint: 30 }, look: { fr: 'realm', hair: 0xb0b0b8, body: 0x6b3fa0 },
    lines: { intro: 'The walls are up. Let us see you climb them.', win: 'The keep has fallen. Well struck.', lose: 'The gate holds!', taunt: 'Over the battlements!' } },
  { id: 'scupper_jo', name: 'Scupper Jo', fr: 'tide', deck: 'theme:tide', ai: 2, quirk: 'wet', reward: { pack: 'tide', lint: 30 }, look: { fr: 'tide', hair: 0xc84a2a, body: 0x1fa6a8 },
    lines: { intro: 'Mind the edges, matey. They\'re slippery.', win: 'Sunk me fair and square!', lose: 'Walk the plank!', taunt: 'Man overboard!' } },
  { id: 'tock_maldoon', name: 'Tock Maldoon', fr: 'gulch', deck: 'theme:gulch', ai: 2, quirk: 'clock', reward: { pack: 'gulch', lint: 30 }, look: { fr: 'gulch', hair: 0x4a3a2a, body: 0xb5482a },
    lines: { intro: 'Every gear turns in its time. Mine turn to ten.', win: 'Wound down. Reckon you earned it.', lose: 'Right on schedule.', taunt: 'Derailed!' } },
  { id: 'miss_wickery', name: 'Miss Wickery', fr: 'gloom', deck: 'theme:gloom', ai: 2, quirk: 'night', reward: { pack: 'gloom', lint: 30 }, look: { fr: 'gloom', hair: 0x2a1a3a, body: 0x4a2d7a },
    lines: { intro: 'It is always night at my table. The small ones like to hide.', win: 'How delightfully dreadful. You win.', lose: 'Boo.', taunt: 'Off into the dark it goes.' } },
  { id: 'gran_raptor', name: 'Old Gran Raptor', fr: 'fern', deck: 'theme:fern', ai: 2, quirk: 'quick', reward: { pack: 'fern', lint: 30 }, look: { fr: 'fern', hair: 0xdcdcdc, body: 0x2f8f3a },
    lines: { intro: 'Short decks, cheap cards, big bites. Ready?', win: 'Extinct! Hah. Good game.', lose: 'Stomped flat!', taunt: 'Off the cliff!' } },
  { id: 'zed9', name: 'Zed-9', fr: 'volt', deck: 'theme:volt', ai: 3, quirk: 'rush', reward: { pack: 'volt', lint: 40 }, look: { fr: 'volt', hair: 0xff2fa8, body: 0x222244 },
    lines: { intro: 'Two cards a turn. Five in hand. Keep up.', win: 'Signal lost. GG.', lose: 'Uploaded your defeat.', taunt: 'Disconnected!' } },
  { id: 'coach_bellweather', name: 'Coach Bellweather', fr: 'champ', deck: 'theme:champ', ai: 2, quirk: 'bestof', reward: { pack: 'champ', lint: 30 }, look: { fr: 'champ', hair: 0x8a5a2e, body: 0xe0453a },
    lines: { intro: 'Long game today, team. Pace yourself.', win: 'That is how you play as a team!', lose: 'Laps! Everyone!', taunt: 'Out of bounds!' } },
  { id: 'chef_ladle', name: 'Chef Ladle', fr: 'crumb', deck: 'theme:crumb', ai: 2, quirk: 'snacks', reward: { pack: 'crumb', lint: 30 }, look: { fr: 'crumb', hair: 0xffffff, body: 0xf2c94c },
    lines: { intro: 'Snacks for everyone! Fattening up the shelf is half the fun.', win: 'Delicious play.', lose: 'Order up!', taunt: 'Into the soup!' } },
  { id: 'yorrin', name: 'Yorrin Frostfiddle', fr: 'frost', deck: 'theme:frost', ai: 3, quirk: 'icy', reward: { pack: 'frost', lint: 40 }, look: { fr: 'frost', hair: 0xeaf6ff, body: 0x7fc8f0 },
    lines: { intro: 'Slot one is frozen solid. Nothing moves it. Nothing.', win: 'Thawed! A fine tune you played.', lose: 'Cold as the peaks.', taunt: 'Avalanche!' } },
  { id: 'crease', name: 'Crease', fr: 'fold', deck: 'theme:fold', ai: 3, quirk: 'mirror', reward: { pack: 'fold', lint: 40 }, look: { fr: 'fold', hair: 0x2b6cff, body: 0xc8a26b },
    lines: { intro: 'Same deck, same hand size. Only the folding differs.', win: 'Unfolded. Neatly done.', lose: 'Creased!', taunt: 'Folded away.' } },
  { id: 'keeper_anhet', name: 'Keeper Anhet', fr: 'dune', deck: 'theme:dune', ai: 3, quirk: 'heat', reward: { pack: 'dune', lint: 40 }, look: { fr: 'dune', hair: 0x2a2a2a, body: 0xe0b04a },
    lines: { intro: 'The sun bakes every Toy that steps onto my shelf.', win: 'The sands shift in your favour.', lose: 'Buried in the dunes.', taunt: 'Swallowed by sand!' } },
  { id: 'big_marla', name: 'Big Marla', fr: 'stomp', deck: 'theme:stomp', ai: 2, quirk: 'wide', reward: { pack: 'stomp', lint: 30 }, look: { fr: 'stomp', hair: 0xff8a1f, body: 0x7a4bd8 },
    lines: { intro: 'My shelf is five slots long. More room to stomp.', win: 'Toppled! Big respect.', lose: 'STOMP!', taunt: 'Kicked off the block!' } },
  { id: 'fandango', name: 'The Great Fandango', fr: 'carni', deck: 'theme:carni', ai: 2, quirk: 'rotate', reward: { pack: 'carni', lint: 30 }, look: { fr: 'carni', hair: 0x2a2a2a, body: 0xc8283c },
    lines: { intro: 'Round and round the shelf goes! Where it stops, nobody knows!', win: 'Bravo! Bravissimo!', lose: 'And the crowd goes wild!', taunt: 'Fired from the cannon!' } },
  { id: 'cadet_wren', name: 'Cadet Pilot Wren', fr: 'cloud', deck: 'theme:cloud', ai: 3, quirk: 'windy', reward: { pack: 'cloud', lint: 40 }, look: { fr: 'cloud', hair: 0x6a4a2a, body: 0x5aa8e8 },
    lines: { intro: 'Feel that? Gale off the port side. Everything drifts.', win: 'Blown away. Fair winds, flyer.', lose: 'Clear skies for me!', taunt: 'Over the side!' } },
  { id: 'hob_nob', name: 'The Twins Hob and Nob', fr: 'gloom', deck: 'mix:gloom+carni', ai: 3, quirk: 'twins', reward: { pack: 'deluxe', lint: 60 }, look: { fr: 'carni', hair: 0x3a2a4a, body: 0x8a3a9a },
    lines: { intro: 'We play together. Thirty cards, thirty Stuffing.', win: 'You beat both of us? Both of us!', lose: 'Two heads beat one.', taunt: 'Off! Off! Off!' } },
  { id: 'curator_vesper', name: 'Curator Vesper', fr: 'dune', deck: 'legend', ai: 3, quirk: 'singleton', reward: { pack: 'deluxe', lint: 80 }, look: { fr: 'dune', hair: 0xb0b0c8, body: 0x2a9db0 },
    lines: { intro: 'My collection: one of each, every one a treasure.', win: 'A worthy addition to history.', lose: 'Catalogued and filed.', taunt: 'Into the archive with you.' } },
  { id: 'lady_topshelf', name: 'Lady Topshelf', fr: 'champ', deck: 'champion', ai: 3, quirk: 'gauntlet', reward: { pack: 'deluxe', lint: 150 }, look: { fr: 'champ', hair: 0xffd23f, body: 0xffc61a },
    lines: { intro: 'So you want the top shelf. Everybody does. Nobody gets it.', win: 'The top shelf is yours. For now.', lose: 'That is why they call it the top.', taunt: 'Down you go, all the way to the floor!' } },
];
export const DUELIST = Object.fromEntries(DUELISTS.map((d) => [d.id, d]));

// ------------------------------------------------------------------ set completion rewards, cosmetics
export const SET_REWARDS = [
  { at: 18, kind: 'sleeve', label: 'Card sleeve', text: 'A card back in this world\'s colours for your decks.' },
  { at: 30, kind: 'mat', label: 'Play mat', text: 'A duel table mat in this world\'s style, plus a Deluxe Pack.' },
  { at: 36, kind: 'master', label: 'Master set', text: 'Foil copies of both Legendaries and the "Completed" seal.' },
];
