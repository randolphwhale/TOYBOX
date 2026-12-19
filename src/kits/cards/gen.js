// W3-06 Cards kit: card generation from the live part registry (design 2.2). Every franchise contributes a 36-card set made from
// its own parts (art = the part, name = the part label), plus the 30 hand-authored Shelf Basics: 606 collectible cards.
// The pick (which part ids, their card type and rarity) is frozen in picks.gen.js (dev/qa/w3_cards_freeze.mjs rewrites it) so a save
// never loses cards when franchises gain parts; stats, keywords and rule text are derived here deterministically from part metadata
// that lazy-chunk stubs also carry (label, category, tags, size, tier, description), so Node and the browser build the same cards.
//
// API
//   allCards() -> [card]   (606 collectible, set order)      getCard(id) -> card | null (also tokens)
//   setIds() -> ['basics', ...16 franchises]                cardsOfSet(set) -> [card]      SETS [{id, label, color, accent, glyph, size}]
//   cardText(card) -> rule text (plain)                     scoreDefForCard(def), pickSet(fr, defs) -> [[id, type, rarity]] (freeze tool)
//   card = { id, set, n, of, name, type, cost, pow?, hp?, kw:{id:n}, fx:[...], tgt?, g?, scene?, sp?, rarity, fr, art?, fig?, text, flavour }
import { FRANCHISES } from '../../core/constants.js';
import { registry } from '../../registry.js';
import { BASICS, TOKENS, KW, SCENES, FRANCHISE_PLANS } from './data.js';
import { PICKS } from './picks.gen.js';
import { LEGEND_CARDS, kitDataVersion } from '../../systems/kitdata.js';

const hash = (s) => { let h = 0x811c9dc5; s = String(s); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return h >>> 0; };
const hasAny = (tags, list) => list.some((t) => tags.includes(t));
const FR_WORDS = new Set(FRANCHISES.map((f) => f.id));
const words = (d) => ' ' + [d.id.replace(/_/g, ' '), d.label || '', ...(d.tags || [])].join(' ').toLowerCase().split(/\s+/).filter((x) => !FR_WORDS.has(x)).join(' ') + ' ';
const has = (w, list) => list.some((t) => w.includes(' ' + t + ' ') || w.includes(' ' + t + 's '));
const hex = (n) => '#' + ((n >>> 0) & 0xffffff).toString(16).padStart(6, '0');

export const SETS = [
  { id: 'basics', label: 'Shelf Basics', color: '#ffb13d', accent: '#7a4bd8', glyph: '\u2665', size: 30 },
  ...FRANCHISES.map((f) => ({ id: f.id, label: f.label, color: hex(f.color), accent: hex(f.accent), glyph: f.glyph, size: 36 })),
];
export const SET = Object.fromEntries(SETS.map((s) => [s.id, s]));

// ------------------------------------------------------------------ pick (used by the freeze tool, and as a fallback)
const KIT_PREFIX_RE = /^(card_|kart_|kt_|bt_|home_|rpg_|ch_|garage_|stable_|travel_landing|travel_hitching|shop_|vendor_|tinker_|hatch_|satchel_|make_|mg_|logic_|hub_|mod_|terrain_|shape_|path_|cam_|climb_|formation|territory|water_|entry_|progress_|star_gate|bonus_star|wave_|cutscene|boss_intro|sticker_|box_|ath_|dog_|dogfight)/;
const JUNK = ['cosmetic', 'paint', 'dye', 'tint', 'saddle', 'shop', 'vendor', 'stall', 'garage', 'kit', 'treat', 'pad', 'post', 'hurdle', 'fence', 'bale', 'refuel', 'checkpoint', 'logic', 'signal', 'trigger', 'spawn', 'marker', 'camera', 'hidden', 'stable', 'mod', 'tinker', 'whistle', 'hatchery', 'athletics', 'spawner', 'formation', 'shape', 'curve', 'egg', 'medal', 'satchel', 'upgrade'];
const TOY_CATS = ['enemies', 'characters', 'mounts', 'vehicles'];
const TRICK_CATS = ['gear', 'spells', 'powerups', 'items'];
const GADGET_CATS = ['contraptions', 'obstacles', 'sports'];
const SCENE_CATS = ['land', 'water'];
const usable = (d) => d && !d.hidden && !KIT_PREFIX_RE.test(d.id) && !hasAny(d.tags || [], JUNK) && typeof d.label === 'string' && d.label.length > 1 && d.label.length <= 26 && !/[:\/]/.test(d.label);
export function scoreDefForCard(d) {
  const t = d.tags || [], w = words(d); let s = (hash(d.id) % 1000) / 100; // 0..10 jitter (stable)
  if (TOY_CATS.includes(d.category)) {
    s += { enemies: 50, mounts: 40, vehicles: 38, characters: 30 }[d.category] || 0;
    if (/boss/.test(w) && !/mini/.test(w)) s += 100; else if (/mini/.test(w)) s += 80;
    if (d.category === 'enemies') { const z = d.size || [1, 1, 1]; s += Math.min(30, z[0] * z[1] * z[2] * 2); }
    if (t.includes('signature')) s += 12;
  } else if (TRICK_CATS.includes(d.category)) { s += { gear: 40, spells: 38, powerups: 30, items: 20 }[d.category] || 0; if (has(w, ['coin', 'key', 'token'])) s -= 8; }
  else if (GADGET_CATS.includes(d.category)) { s += { contraptions: 40, obstacles: 34, sports: 26 }[d.category] || 0; if (has(w, ['turret', 'cannon', 'spring', 'wall', 'gate', 'conveyor', 'fan', 'trap'])) s += 10; }
  else if (SCENE_CATS.includes(d.category)) { s += (t.includes('landmark') ? 30 : 0) + (t.includes('signature') ? 20 : 0) + Math.min(20, (d.size?.[0] || 1) * (d.size?.[2] || 1) / 4); }
  return s + (d.tier || 0) * 6;
}
// -> [[id, type, rarity]] x 36: 20 toys (7C 5U 3R 3E 2L), 8 tricks (4C 2U 1R 1E), 6 gadgets (3C 2U 1R), 2 scenes (1U 1R)
export function pickSet(fr, defs) {
  const mine = defs.filter((d) => d.franchise === fr && usable(d));
  const by = (cats) => mine.filter((d) => cats.includes(d.category)).sort((a, b) => scoreDefForCard(b) - scoreDefForCard(a) || (a.id < b.id ? -1 : 1));
  const used = new Set();
  const take = (list, n, caps = null) => {
    const out = []; const cnt = {};
    for (const d of list) {
      if (out.length >= n) break; if (used.has(d.id)) continue;
      const k = caps ? caps.key(d) : null; if (k && (cnt[k] || 0) >= caps.max[k]) continue;
      if (out.some((o) => o.label === d.label)) continue;
      out.push(d); used.add(d.id); if (k) cnt[k] = (cnt[k] || 0) + 1;
    }
    return out;
  };
  const toyCaps = { key: (d) => (d.category === 'characters' ? 'chr' : d.category === 'mounts' || d.category === 'vehicles' ? 'ride' : null), max: { chr: 3, ride: 6 } };
  let toys = take(by(TOY_CATS), 20, toyCaps); if (toys.length < 20) toys = toys.concat(take(by(TOY_CATS), 20 - toys.length));
  let tricks = take(by(TRICK_CATS), 8); let gadgets = take(by(GADGET_CATS), 6); let scenes = take(by(SCENE_CATS), 2);
  const fill = (arr, n) => { if (arr.length < n) arr.push(...take(mine.slice().sort((a, b) => scoreDefForCard(b) - scoreDefForCard(a)), n - arr.length)); return arr; };
  fill(toys, 20); fill(tricks, 8); fill(gadgets, 6); fill(scenes, 2);
  const rar = (list, plan) => list.map((d, i) => [d.id, plan[i] || 'C']);
  return [
    ...rar(toys, ['L', 'L', 'E', 'E', 'E', 'R', 'R', 'R', 'U', 'U', 'U', 'U', 'U', 'C', 'C', 'C', 'C', 'C', 'C', 'C']).map(([id, r]) => [id, 'toy', r]),
    ...rar(tricks, ['E', 'R', 'U', 'U', 'C', 'C', 'C', 'C']).map(([id, r]) => [id, 'trick', r]),
    ...rar(gadgets, ['R', 'U', 'U', 'C', 'C', 'C']).map(([id, r]) => [id, 'gadget', r]),
    ...rar(scenes, ['R', 'U']).map(([id, r]) => [id, 'scene', r]),
  ];
}

// ------------------------------------------------------------------ stats
// tag words -> keyword (first matches win; order = priority)
const KW_RULES = [
  ['floaty', ['flying', 'flyer', 'fly', 'hover', 'bird', 'floater', 'balloon', 'glide', 'glider', 'kite', 'saucer', 'drone', 'bat', 'wing']],
  ['armour', ['shield', 'armour', 'armored', 'armoured', 'knight', 'golem', 'tank', 'shell', 'turtle', 'stone']],
  ['guard', ['guard', 'guardian', 'sentry', 'wall', 'keeper', 'goalie']],
  ['zap', ['turret', 'cannon', 'shooter', 'thrower', 'laser', 'blaster', 'ranged', 'archer', 'spitter', 'gun']],
  ['zippy', ['fast', 'dash', 'runner', 'speed', 'racer', 'zoom', 'rocket', 'jet', 'ninja', 'courier', 'scooter', 'bike', 'skate']],
  ['prickly', ['spiky', 'spikes', 'spike', 'thorn', 'cactus', 'urchin', 'needle', 'porcupine']],
  ['freeze', ['ice', 'snow', 'frost', 'frozen', 'yeti', 'icicle', 'blizzard']],
  ['scorch', ['fire', 'lava', 'flame', 'ember', 'burn', 'torch', 'magma', 'dragon', 'wyrm']],
  ['soak', ['squirt', 'water', 'swimmer', 'undersea', 'fish', 'jelly', 'squid', 'ink', 'bubble', 'soap', 'eel']],
  ['haunt', ['ghost', 'spirit', 'undead', 'zombie', 'skeleton', 'phantom', 'mummy', 'spooky']],
  ['sticky', ['sticky', 'goo', 'web', 'glue', 'slime', 'jam', 'honey', 'tar', 'syrup']],
  ['hidden', ['stealth', 'hidden', 'ambush', 'sneak', 'mole', 'burrow', 'camo', 'mimic', 'thief']],
  ['shove', ['charge', 'charger', 'ram', 'stampede', 'push', 'brute', 'bull', 'rhino', 'bulldozer', 'dozer', 'anchor']],
  ['trample', ['giant', 'boss', 'dino', 'rex', 'heavy', 'mammoth', 'titan']],
  ['mirror', ['mirror', 'reflect', 'crystal', 'prism', 'mimic']],
  ['cheer', ['team', 'band', 'drum', 'music', 'cheer', 'parade', 'mascot']],
  ['snack', ['food', 'treat', 'cake', 'cookie', 'candy', 'pie', 'sweet', 'bread', 'soup']],
  ['grow', ['plant', 'grow', 'seed', 'vine', 'flower', 'tree', 'sprout', 'mushroom']],
  ['drain', ['vampire', 'leech', 'drain', 'tick', 'mosquito', 'siren']],
  ['sweep', ['spin', 'whirl', 'top', 'tail', 'sweep', 'blade', 'scythe']],
  ['smash', ['smash', 'hammer', 'wrecking', 'crusher', 'stomp', 'robot', 'mech']],
  ['juggle', ['juggler', 'juggle', 'acrobat', 'clown', 'tumbler']],
  ['lucky', ['lucky', 'clover', 'dice', 'coin', 'fortune']],
  ['bubble', ['bubble', 'balloon', 'puff', 'puffer']],
  ['reach', ['tall', 'giraffe', 'tower', 'pole', 'net', 'tentacle', 'neck', 'lancer', 'lance', 'spear']],
  ['pierce', ['spear', 'lance', 'lancer', 'drill', 'arrow', 'needle', 'harpoon']],
];
const NUM_KW = { armour: 1, zap: 1, prickly: 1, scorch: 1, shove: 1, snack: 1, scrap: 1, bank: 1, rummage: 2 };
const kwPts = (k, n) => (KW[k]?.pts || 0) * (KW[k]?.n ? Math.max(1, n || 1) : 1);
const COSTS = { C: [1, 2, 2, 3, 3, 4, 5], U: [2, 3, 4, 4, 5], R: [3, 4, 6], E: [5, 6, 7], L: [7, 8] };
const heft = (d) => { const s = d.size || [1, 1, 1]; return s[0] * s[1] * s[2] + (d.tier || 0) * 0.8 + (hash(d.id + 'h') % 100) / 400; };
const tanky = (d, w) => has(w, ['heavy', 'brute', 'golem', 'tank', 'shell', 'turtle', 'armour', 'knight', 'stone', 'guardian', 'giant', 'wall']) || (d.size && d.size[1] > Math.max(d.size[0], d.size[2]) * 1.6);
const glass = (d, w) => has(w, ['fast', 'dash', 'flyer', 'bird', 'sword', 'blade', 'ninja', 'bomb', 'spitter', 'shooter', 'jet', 'rocket']);
function draftKeywords(d, w, max, lead) {
  const kw = {};
  for (const [k, list] of KW_RULES) { if (Object.keys(kw).length >= max) break; if (has(w, list) && !(k in kw)) kw[k] = NUM_KW[k] || 1; }
  for (const k of lead) { if (Object.keys(kw).length >= max) break; if (!(k in kw) && KW[k] && KW[k].kind !== 'trigger' && k !== 'echo') kw[k] = NUM_KW[k] || 1; }
  return kw;
}
// bespoke Rare / Epic effect lines per franchise (magnitude scales with cost)
const RARE_FX = {
  meadow: (c) => ({ when: 'unbox', do: 'token', card: 'token_sprout', amount: 1 }),
  star: (c) => ({ when: 'unbox', do: 'dmg', n: Math.max(1, c - 2), tgt: 'opp' }),
  realm: (c) => ({ when: 'unbox', do: 'buff', pow: 0, hp: 2, tgt: 'neighbours' }),
  tide: (c) => ({ when: 'encore', do: 'shove', n: 1, tgt: 'opp' }),
  gulch: (c) => ({ when: 'windup', every: 2, do: 'battery', n: 2 }),
  gloom: (c) => ({ when: 'topple', do: 'drainBox', n: Math.max(2, c - 1) }),
  fern: (c) => ({ when: 'windup', every: 2, do: 'buff', pow: 2, hp: 2, tgt: 'self' }),
  volt: (c) => ({ when: 'combo', do: 'dmg', n: Math.max(1, c - 2), tgt: 'opp' }),
  champ: (c) => ({ when: 'unbox', do: 'pep', pow: 2, tgt: 'allFriend' }),
  crumb: (c) => ({ when: 'unbox', do: 'token', card: 'token_snack', amount: 2 }),
  frost: (c) => ({ when: 'unbox', do: 'status', status: 'frozen', tgt: 'opp' }),
  fold: (c) => ({ when: 'topple', do: 'draw', amount: 2 }),
  dune: (c) => ({ when: 'unbox', do: 'status', status: 'burning', n: 2, tgt: 'allEnemy' }),
  stomp: (c) => ({ when: 'unbox', do: 'smashLane' }),
  carni: (c) => ({ when: 'encore', do: 'gust', tgt: 'randEnemy' }),
  cloud: (c) => ({ when: 'unbox', do: 'gust', tgt: 'opp' }),
};
const EPIC_FX = {
  meadow: (c) => ({ when: 'unbox', do: 'token', card: 'token_sprout', amount: 3 }),
  star: (c) => ({ when: 'encore', do: 'face', n: 2 }),
  realm: (c) => ({ when: 'unbox', do: 'giveKw', kw: 'armour', n: 1, tgt: 'allFriend' }),
  tide: (c) => ({ when: 'unbox', do: 'shove', n: 1, tgt: 'allEnemy' }),
  gulch: (c) => ({ when: 'windup', every: 1, do: 'battery', n: 1 }),
  gloom: (c) => ({ when: 'unbox', do: 'dmg', n: 2, tgt: 'allEnemy' }),
  fern: (c) => ({ when: 'unbox', do: 'buff', pow: 2, hp: 0, tgt: 'allFriend' }),
  volt: (c) => ({ when: 'unbox', do: 'draw', amount: 2 }),
  champ: (c) => ({ when: 'unbox', do: 'buff', pow: 1, hp: 1, tgt: 'allFriend' }),
  crumb: (c) => ({ when: 'windup', every: 1, do: 'heal', n: 2, tgt: 'allFriend' }),
  frost: (c) => ({ when: 'unbox', do: 'status', status: 'frozen', tgt: 'allEnemy' }),
  fold: (c) => ({ when: 'unbox', do: 'bounce', tgt: 'opp' }),
  dune: (c) => ({ when: 'encore', do: 'status', status: 'burning', n: 2, tgt: 'opp' }),
  stomp: (c) => ({ when: 'encore', do: 'dmg', n: 2, tgt: 'oppNeighbours' }),
  carni: (c) => ({ when: 'unbox', do: 'swapEnemy' }),
  cloud: (c) => ({ when: 'unbox', do: 'gust', tgt: 'allEnemy' }),
};
// the franchise signature rule-breaker (first Legendary of each set)
const SIGNATURE = {
  meadow: 'sprouter', star: 'saucer', realm: 'keep', tide: 'kraken', gulch: 'loco', gloom: 'manor', fern: 'rex', volt: 'courier',
  champ: 'trophy', crumb: 'cake', frost: 'avalanche', fold: 'crane', dune: 'sphinx', stomp: 'combiner', carni: 'ringmaster', cloud: 'galleon',
};
export const SIGNATURE_TEXT = {
  sprouter: 'At your Wind, a 1/1 Sprout pops up in one of your empty slots.',
  saucer: 'Its attack also hits the Toybox for 1 through every enemy lane with no Toy.',
  keep: 'Your other Toys have Armour 1.',
  kraken: 'At your Wind, every enemy Toy is Shoved 1 toward the nearer edge.',
  loco: 'At your Wind it moves one lane to the right (wrapping round). It attacks twice.',
  manor: 'Your Toys that Topple return to your hand costing 0 (once each).',
  rex: 'When an enemy Toy is played into the lane opposite, it bites it for its Power.',
  courier: 'Your Tricks cost 1 less.',
  trophy: 'At your Wind, if every one of your slots is full, deal 4 to the enemy Toybox.',
  cake: 'Topple: add as many 1/1 Cake Slices to your hand as its Power (up to 3).',
  avalanche: 'Unbox: Shove 1 every other Toy on both shelves toward the nearer edge.',
  crane: 'Unbox: copies the Power, Health and keywords of the Toy opposite, if they are better.',
  sphinx: 'Unbox: Bounce the Toy opposite. While it is Hidden it has +2 Power.',
  combiner: 'Unbox: absorbs your neighbouring Toys, gaining their Power and Health.',
  ringmaster: 'At your Wind, your Toys each move one slot to the right, wrapping round.',
  galleon: 'At your Wind, every enemy Toy drifts one slot toward the last slot (never falls).',
};
function fxPts(f) {
  if (!f) return 0; const n = f.n || f.amount || 0;
  const base = { dmg: n, face: n * 1.2, heal: n * 0.6, healBox: n * 0.4, buff: (f.pow || 0) + (f.hp || 0) * 0.7, pep: (f.pow || 0) * 0.6, status: 2, shove: 2 * n, bounce: 3, gust: 1, draw: 2 * n, battery: 1.5 * n,
    token: 1.5 * n, giveKw: 2, aoe: 2 * n, drainBox: n * 0.8, smashLane: 1.5, swapEnemy: 2 }[f.do] || 1;
  const mult = { allEnemy: 2.2, allFriend: 2, neighbours: 1.5, oppNeighbours: 1.6 }[f.tgt] || 1;
  const w = { unbox: 1, topple: 0.7, windup: 0.8, encore: 1.2, combo: 0.6 }[f.when] || 1;
  return base * mult * w;
}
function makeToy(d, fr, rarity, cost) {
  const w = words(d), lead = FRANCHISE_PLANS[fr]?.lead || [];
  const maxKw = { C: 1, U: 2, R: 1, E: 2, L: 3 }[rarity];
  const kw = draftKeywords(d, w, maxKw, rarity === 'C' ? [] : lead);
  const fx = [];
  if (rarity === 'R') fx.push(RARE_FX[fr]?.(cost));
  if (rarity === 'E') fx.push(EPIC_FX[fr]?.(cost));
  let sp = null;
  if (rarity === 'L') {
    const isFirst = (PICK_INDEX.get(d.id) ?? 0) === 0;
    if (isFirst) sp = SIGNATURE[fr]; else fx.push(EPIC_FX[fr]?.(cost));
  }
  if (lead.includes('windup') && rarity === 'U' && !fx.length) fx.push({ when: 'windup', every: 2, do: 'battery', n: 1 });
  if (kw.snack) { fx.push({ when: 'unbox', do: 'token', card: 'token_snack', amount: kw.snack }); }
  if (kw.bounce) { fx.push({ when: 'unbox', do: 'bounce', tgt: 'opp', max: cost - 1 }); }
  if (kw.gust) { fx.push({ when: 'unbox', do: 'gust', tgt: 'opp' }); }
  if (kw.rummage) { fx.push({ when: 'unbox', do: 'rummage', n: kw.rummage }); }
  let budget = 2 * cost + 1 + ({ L: 3, E: 2, R: 1 }[rarity] || 0);
  let kp = 0; for (const [k, n] of Object.entries(kw)) kp += kwPts(k, n);
  let fp = 0; for (const f of fx) fp += fxPts(f);
  budget -= Math.min(kp, cost + 1) + Math.min(fp, Math.max(1, cost * 0.5)) + (sp ? Math.min(3, cost * 0.4) : 0);
  budget = Math.max(2, Math.round(budget));
  const lean = tanky(d, w) ? 0.38 : glass(d, w) ? 0.62 : 0.5;
  let pow = Math.max(kw.zap || kw.guard ? 0 : 1, Math.round(budget * lean)); let hp = Math.max(1, budget - pow);
  if (pow === 0 && !kw.zap) pow = 1;
  return { type: 'toy', cost, pow, hp, kw, fx: fx.filter(Boolean), sp };
}
function makeTrick(d, fr, rarity, i) {
  const w = words(d); const cost = { C: [1, 1, 2, 2], U: [2, 3], R: [3], E: [4] }[rarity][i % ({ C: 4, U: 2, R: 1, E: 1 }[rarity])] || 2;
  let fx, tgt;
  if (has(w, ['bomb', 'explosive', 'boom', 'cannon', 'dynamite', 'blast', 'mortar'])) { fx = [{ do: 'dmg', n: cost + 1 }, { do: 'smashLane' }]; tgt = 'lane'; }
  else if (has(w, ['heal', 'heart', 'tonic', 'potion', 'medkit', 'bandage', 'food', 'cake', 'apple'])) { fx = cost >= 3 ? [{ do: 'heal', n: 99 }, { do: 'buff', pow: 0, hp: cost - 1 }] : [{ do: 'healBox', n: cost * 2 + 1 }, { do: 'draw', amount: cost >= 2 ? 1 : 0 }]; tgt = cost >= 3 ? 'friend' : 'none'; }
  else if (has(w, ['bow', 'laser', 'gun', 'blaster', 'shooter', 'pistol', 'slingshot', 'dart', 'ranged', 'arrow', 'staff', 'wand'])) { fx = [{ do: 'volley', n: 1, k: cost + 1 }]; tgt = 'none'; }
  else if (has(w, ['fire', 'flame', 'lava', 'ember'])) { fx = [{ do: 'dmg', n: cost }, { do: 'status', status: 'burning', n: 2 }]; tgt = 'enemy'; }
  else if (has(w, ['ice', 'frost', 'snow', 'freeze', 'chill'])) { fx = [{ do: 'dmg', n: Math.max(1, cost - 1) }, { do: 'status', status: 'frozen' }]; tgt = 'enemy'; }
  else if (has(w, ['water', 'bubble', 'splash', 'squirt', 'wave', 'tide'])) { fx = [{ do: 'dmg', n: cost }, { do: 'status', status: 'soggy' }]; tgt = 'enemy'; }
  else if (has(w, ['sticky', 'goo', 'web', 'glue', 'net', 'rope', 'lasso'])) { fx = [{ do: 'dmg', n: Math.max(1, cost - 1) }, { do: 'status', status: 'stuck' }, { do: 'draw', amount: cost >= 3 ? 1 : 0 }]; tgt = 'enemy'; }
  else if (has(w, ['spring', 'fan', 'wind', 'gust', 'grapple', 'hook', 'magnet', 'boot', 'kick', 'jump'])) { fx = cost >= 3 ? [{ do: 'bounce' }] : [{ do: 'shove', n: cost }]; tgt = 'enemy'; }
  else if (has(w, ['key', 'map', 'token', 'coin', 'gem', 'book', 'scroll', 'compass', 'note', 'letter', 'chest', 'treasure', 'drone', 'helper', 'pet', 'radar', 'scanner'])) { fx = cost >= 4 ? [{ do: 'draw', amount: 3 }] : cost === 3 ? [{ do: 'draw', amount: 2 }, { do: 'battery', n: 1 }] : cost === 2 ? [{ do: 'draw', amount: 2 }] : [{ do: 'draw', amount: 1 }, { do: 'battery', n: 1 }]; tgt = 'none'; }
  else if (has(w, ['powerup', 'upgrade', 'mushroom', 'shield', 'armor', 'armour', 'crown', 'boost', 'cape', 'helmet', 'hat', 'suit'])) { fx = [{ do: 'buff', pow: cost, hp: cost }]; tgt = 'friend'; }
  else if (has(w, ['hammer', 'mallet', 'club', 'bat', 'blunt', 'fist', 'glove'])) { fx = [{ do: 'dmg', n: cost + 1 }, { do: 'shove', n: 1 }]; tgt = 'enemy'; }
  else { fx = [{ do: 'dmg', n: cost + 1 }]; tgt = 'enemy'; } // swords, spells, everything else: Whack
  if (rarity === 'E') { fx = fx.map((f) => (f.do === 'dmg' && tgt === 'enemy' ? { ...f, do: 'dmg' } : f)); if (tgt === 'enemy') { tgt = 'none'; fx = [{ do: 'aoe', n: Math.max(2, cost - 1), side: 'enemy' }, ...fx.filter((f) => f.do === 'status').map((f) => ({ ...f, tgt: 'allEnemy' }))]; } else if (!fx.some((f) => f.do === 'draw')) fx.push({ do: 'draw', amount: 1 }); }
  if (rarity === 'R' && !fx.some((f) => f.do === 'draw')) fx.push({ do: 'draw', amount: 1 });
  const kw = {};
  if (FRANCHISE_PLANS[fr]?.lead.includes('echo') && rarity !== 'C') kw.echo = 1;
  return { type: 'trick', cost, fx: fx.filter((f) => !(f.do === 'draw' && !f.amount)), tgt, kw };
}
function makeGadget(d, fr, rarity, i) {
  const w = words(d); const cost = { C: [1, 2, 2], U: [2, 3], R: [3] }[rarity]?.[i % ({ C: 3, U: 2, R: 1 }[rarity])] || 2;
  let g;
  if (has(w, ['turret', 'cannon', 'laser', 'shooter', 'launcher', 'catapult', 'ballista'])) g = { kind: 'turret', n: Math.max(1, cost - 1) };
  else if (has(w, ['spring', 'bounce', 'trampoline', 'boost', 'jump', 'pad', 'launch'])) g = { kind: 'pad', kw: 'zippy' };
  else if (has(w, ['spike', 'spikes', 'saw', 'thorn', 'blade', 'trap', 'cactus', 'fire', 'flame'])) g = { kind: 'pad', kw: 'prickly', n: Math.max(1, cost - 1) };
  else if (has(w, ['shield', 'barrier', 'armour', 'bumper'])) g = { kind: 'pad', kw: 'armour', n: 1 };
  else if (has(w, ['tower', 'ladder', 'pole', 'net', 'lookout', 'mast', 'goal', 'hoop'])) g = { kind: 'pad', kw: 'reach', also: 'pow' };
  else if (has(w, ['conveyor', 'belt', 'fan', 'wind', 'current', 'rail', 'track', 'moving', 'roller'])) g = { kind: 'conveyor' };
  else if (has(w, ['generator', 'clock', 'gear', 'engine', 'machine', 'spawner', 'battery', 'reactor', 'dynamo', 'mill', 'pump', 'oven', 'factory'])) g = { kind: 'engine', every: 2, give: cost >= 3 ? 'draw' : 'battery' };
  else g = { kind: 'wall', n: cost * 2 + 1 }; // walls, gates, crates, doors, blocks, everything solid
  if (rarity === 'R' && g.kind === 'wall') g.n += 2;
  if (rarity === 'R' && g.kind === 'turret') g.n += 1;
  return { type: 'gadget', cost, g, kw: {} };
}
const SCENE_TAGS = [['snow', ['snow', 'frost', 'ice', 'glacier']], ['ice', ['ice', 'slide', 'slick']], ['rain', ['water', 'sea', 'lake', 'river', 'pool', 'rain']],
  ['night', ['night', 'spooky', 'moon', 'grave', 'haunted']], ['fog', ['sand', 'desert', 'dune', 'fog', 'mist']], ['mud', ['mud', 'swamp', 'jungle', 'bog']],
  ['wind', ['cloud', 'wind', 'sky', 'airship']], ['grass', ['grass', 'meadow', 'field', 'hedge', 'garden']], ['feast', ['kitchen', 'food', 'cake', 'table', 'bakery']],
  ['market', ['market', 'town', 'carnival', 'fair', 'stall']], ['storm', ['neon', 'city', 'storm', 'lightning', 'power']], ['sun', ['beach', 'sun', 'stadium', 'field', 'plaza']]];
function makeScene(d, fr, rarity, i) {
  const w = words(d); const plan = FRANCHISE_PLANS[fr]?.scene || 'sun';
  let scene = rarity === 'R' ? plan : null;
  if (!scene) for (const [k, list] of SCENE_TAGS) if (has(w, list) && k !== plan) { scene = k; break; }
  if (!scene) scene = ['sun', 'market', 'grass', 'fog', 'feast'][hash(d.id) % 5];
  return { type: 'scene', cost: rarity === 'R' ? 3 : 2, scene, kw: {} };
}

// ------------------------------------------------------------------ text
const tgtWord = { opp: 'the Toy opposite', allEnemy: 'every enemy Toy', allFriend: 'your Toys', neighbours: 'its neighbours', self: 'itself', randEnemy: 'a random enemy Toy', oppNeighbours: 'the enemy Toys beside the one opposite' };
function fxLine(f, card) {
  const T = tgtWord[f.tgt] || (card.type === 'trick' ? { enemy: 'an enemy Toy', friend: 'a friendly Toy', anyToy: 'a Toy', lane: 'the Toy in a lane' }[card.tgt] || 'a Toy' : 'a Toy');
  const n = f.n ?? f.amount;
  switch (f.do) {
    case 'dmg': return `Deal ${n} to ${T}.`;
    case 'face': return `Deal ${n} to the enemy Toybox.`;
    case 'aoe': return `Deal ${n} to ${f.side === 'all' ? 'every Toy' : 'every enemy Toy'}.`;
    case 'volley': return `Deal ${f.n} to a random enemy Toy, ${f.k} times.`;
    case 'heal': return n >= 99 ? `Fully heal ${T}.` : `Heal ${T} by ${n}.`;
    case 'healBox': return `Restore ${n} Stuffing to your Toybox.`;
    case 'drainBox': return `Deal ${n} to the enemy Toybox and restore ${n} to yours.`;
    case 'buff': return `Give ${T} ${f.pow ? '+' + f.pow : '+0'}/${f.hp ? '+' + f.hp : '+0'}.`;
    case 'pep': return `Give ${T} +${f.pow} Power this turn.`;
    case 'status': return `${T[0].toUpperCase() + T.slice(1)} ${f.tgt === 'allFriend' ? 'become' : 'becomes'} ${{ soggy: 'Soggy', frozen: 'Frozen', stuck: 'Stuck', burning: 'Burning' + (f.n ? ' for ' + f.n + ' turns' : '') }[f.status]}.`;
    case 'shove': return `Shove ${T} ${n}.`;
    case 'bounce': return `Bounce ${T}${f.max ? ` if it costs ${f.max} or less` : ''}.`;
    case 'gust': return `Move ${T} one slot into an empty slot.`;
    case 'draw': return `Draw ${n === 1 ? 'a card' : n + ' cards'}.`;
    case 'rummage': return `Rummage ${n}.`;
    case 'battery': return `Gain ${n} Batter${n === 1 ? 'y' : 'ies'} this turn.`;
    case 'token': { const c = getCard(f.card); return `Add ${n === 1 ? 'a' : n} ${c ? c.name + (n > 1 ? 's' : '') : 'token'} ${c?.type === 'toy' ? '(' + c.pow + '/' + c.hp + ', cost ' + c.cost + ')' : ''} to your hand.`.replace(' )', ')').replace('  ', ' '); }
    case 'giveKw': return `Give ${T} ${KW[f.kw]?.name || f.kw}${f.n && KW[f.kw]?.n ? ' ' + f.n : ''}.`;
    case 'smashLane': return card.type === 'trick' ? 'Wreck the enemy Gadget in that lane.' : 'Wreck the enemy Gadget in its lane.';
    case 'swapEnemy': return 'Swap the places of the two strongest enemy Toys.';
    default: return '';
  }
}
const WHEN = { unbox: 'Unbox', topple: 'Topple', encore: 'Encore', combo: 'Combo' };
const G_TEXT = (g) => ({
  pad: () => `Your Toy in this lane has ${KW[g.kw]?.name || g.kw}${g.n && KW[g.kw]?.n ? ' ' + g.n : ''}${g.also === 'pow' ? ' and +1 Power' : ''}.`,
  wall: () => `Wall ${g.n}: soaks up to ${g.n} damage aimed at your Toybox through this lane, then breaks.`,
  turret: () => `At the start of your Scuffle, deals ${g.n} to the enemy Toy in this lane.`,
  engine: () => `Every ${g.every} of your Winds: ${g.give === 'draw' ? 'draw a card' : 'gain 1 extra Battery'}.`,
  conveyor: () => 'At your Wind, moves your Toy in this lane one slot to the right if that slot is empty.',
  bank: () => `Up to ${g.n} unspent Batteries carry over to your next turn.`,
}[g.kind]?.() || '');
export function cardText(c) {
  if (!c) return '';
  const parts = [];
  const kws = Object.entries(c.kw || {}).filter(([k]) => KW[k] && !['snack', 'bounce', 'gust', 'rummage'].includes(k));
  if (kws.length) parts.push(kws.map(([k, n]) => KW[k].name + (KW[k].n ? ' ' + n : '')).join('. ') + '.');
  if (c.type === 'trick') parts.push((c.fx || []).map((f) => fxLine(f, c)).join(' '));
  else for (const f of c.fx || []) { const w = f.when === 'windup' ? `Wind-up ${f.every || 2}` : WHEN[f.when]; parts.push((w ? w + ': ' : '') + fxLine(f, c)); }
  if (c.sp) parts.push(SIGNATURE_TEXT[c.sp] || '');
  if (c.type === 'gadget' && c.g) parts.push(G_TEXT(c.g));
  if (c.type === 'scene' && c.scene) parts.push(`Scene: ${SCENES[c.scene]?.name}. ${SCENES[c.scene]?.text || ''}`);
  return parts.filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
}
const flavourOf = (d) => { let s = String(d?.description || '').replace(/\s*\([^)]*\)/g, '').split(/[:.;]/)[0].trim(); if (s.length > 70) s = s.slice(0, 70).replace(/\s+\S*$/, '') + '...'; if (s.toLowerCase() === String(d?.label || '').toLowerCase() || s.length < 4 || s === s.toUpperCase() || /^back (item|slot)$/i.test(s) || /^(attack|hand item)$/i.test(s)) s = ''; return s; };

// ------------------------------------------------------------------ build
let CARDS = null, builtAt = -1; const BY_ID = new Map(); const BY_SET = new Map(); const PICK_INDEX = new Map();
const cleanName = (s) => String(s || '').replace(/\s*\((mini-)?boss\)\s*/i, '').replace(/\s+/g, ' ').trim();
function build() {
  builtAt = kitDataVersion(); CARDS = []; BY_ID.clear(); BY_SET.clear();
  for (const t of TOKENS) BY_ID.set(t.id, { ...t, kw: t.kw || {}, fx: t.fx || [], rarity: 'C', set: 'token', n: 0, of: 0, text: '' });
  const basics = BASICS.map((b) => ({ ...b, kw: b.kw || {}, fx: b.fx || [], set: 'basics', of: 30, fr: 'basics' }));
  for (const c of basics) { c.text = cardText(c); BY_ID.set(c.id, c); }
  for (const t of BY_ID.values()) if (t.token) t.text = cardText(t);
  CARDS.push(...basics); BY_SET.set('basics', basics);
  const all = registry.allDefs();
  for (const f of FRANCHISES) {
    const fr = f.id;
    let pick = (PICKS && PICKS[fr]) ? PICKS[fr].filter(([id]) => { const d = registry.getDef(id); return d && !d.hidden; }) : [];
    if (pick.length < 36) { const have = new Set(pick.map((p) => p[0])); const extra = pickSet(fr, all).filter((p) => !have.has(p[0])); for (const p of extra) { if (pick.length >= 36) break; if (!pick.some((q) => q[1] === p[1] && q[2] === p[2]) || pick.filter((q) => q[1] === p[1]).length < { toy: 20, trick: 8, gadget: 6, scene: 2 }[p[1]]) pick.push(p); } }
    // costs: toys of each rarity get the rarity's cost curve in order of heft
    const toyCost = new Map();
    for (const r of ['C', 'U', 'R', 'E', 'L']) {
      const list = pick.filter((p) => p[1] === 'toy' && p[2] === r).map((p) => registry.getDef(p[0])).filter(Boolean).sort((a, b) => heft(a) - heft(b));
      list.forEach((d, i) => toyCost.set(d.id, COSTS[r][Math.min(i, COSTS[r].length - 1)] ?? 3));
    }
    const legs = pick.filter((p) => p[1] === 'toy' && p[2] === 'L');
    legs.forEach((p, i) => PICK_INDEX.set(p[0], i));
    const set = []; const idx = { trick: {}, gadget: {}, scene: {} };
    for (const [id, type, rarity] of pick) {
      const d = registry.getDef(id); if (!d) continue;
      let body;
      const i = (idx[type] ||= {})[rarity] = ((idx[type] || {})[rarity] ?? -1) + 1;
      if (type === 'toy') body = makeToy(d, fr, rarity, toyCost.get(id) || 3);
      else if (type === 'trick') body = makeTrick(d, fr, rarity, i);
      else if (type === 'gadget') body = makeGadget(d, fr, rarity, i);
      else body = makeScene(d, fr, rarity, i);
      set.push({ id, name: cleanName(d.label), ...body, rarity, set: fr, fr, art: id, flavour: flavourOf(d), of: 36 });
    }
    // hand-authored legends (defineLegendCard, src/systems/kitdata.js): Legendary toys after the frozen 36
    for (const L of LEGEND_CARDS) {
      if (L.fr !== fr || set.some((c) => c.id === L.id)) continue;
      const flav = L.keyword ? `${L.keyword}${L.text ? ': ' + L.text : ''}` : L.text;
      // the legend is often the Legendary edition of a character already in the frozen 36 (same art): keep binder names unique
      let name = L.name;
      if (set.some((c) => c.name === name)) { name += ' (Legend)'; if (name.length > 26) name = name.replace(/^The /, ''); }
      set.push({ id: L.id, name, type: 'toy', cost: L.cost, pow: L.pow, hp: L.hp, kw: { ...L.kw }, fx: L.fx.slice(), sp: null, rarity: 'L', set: fr, fr, art: registry.getDef(L.art) ? L.art : null, fig: registry.getDef(L.art) ? undefined : 'box', flavour: L.flavour, legendText: flav, legend: true, of: 36 });
    }
    const TO = { toy: 0, trick: 1, gadget: 2, scene: 3 };
    set.sort((a, b) => TO[a.type] - TO[b.type] || a.cost - b.cost || (a.name < b.name ? -1 : 1));
    set.forEach((c, i) => { c.n = i + 1; c.of = set.length; c.text = [cardText(c), c.legendText || ''].filter(Boolean).join(' '); BY_ID.set(c.id, c); });
    CARDS.push(...set); BY_SET.set(fr, set);
  }
}
// rebuilt when a franchise chunk registers legend cards after the first build
const fresh = () => { if (!CARDS || (builtAt !== kitDataVersion() && LEGEND_CARDS.length)) build(); };
export function allCards() { fresh(); return CARDS; }
export function getCard(id) { fresh(); return BY_ID.get(id) || null; }
export function cardsOfSet(set) { fresh(); return BY_SET.get(set) || []; }
export function setIds() { return SETS.map((s) => s.id); }
export function rebuildCards() { CARDS = null; build(); return CARDS; }
