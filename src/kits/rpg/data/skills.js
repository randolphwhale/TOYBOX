// W3-08 RPG layer: skill trees, 17 heroes x 12 nodes (cards_home_rpg 4.8). Every tree has 3 branches x 4 tiers: Move (traversal
// and stomp/move attacks, never movement tuning), Fight (combat) and Knack (utility, loot, companions). Tier 1 costs 1 point,
// tiers 2-3 cost 2, tier 4 (capstone) costs 3 and needs hero level 15: a full tree is 24 points. A node needs the node below it.
// The hero's existing passive (systems/heroes.js PASSIVES) is the free root and is unchanged.
// Node effects use the engine's modifier vocabulary only (engine.js applyMods / fx), and the node text is GENERATED from the
// effect (describeEffect), so what the book says is exactly what the node does.
//   stats {might..luck}; mods {melee ranged spell move all crit critDmg def hp regen lifesteal thorns xp sparks luck magnet dodge cd mana comp}
//   fx: element {el, family, chance} | stompWave {r, dmg} | execute {pct} | firstStrike {pct} | killHeal {n} | echo | guard {every}
//       | revive | discount {pct} | lootRoll | compHeal {n, every} | manaOnKill {n} | burst {r, every}
export const BRANCHES = [['move', 'Move'], ['fight', 'Fight'], ['knack', 'Knack']];
export const TIER_COST = [1, 2, 2, 3];
export const CAPSTONE_LEVEL = 15;
const S = (o) => ({ stats: o }), Md = (o) => ({ mods: o }), F = (fx, o = {}) => ({ fx, ...o });
const mix = (...a) => Object.assign({}, ...a, { stats: Object.assign({}, ...a.map((x) => x.stats || {})), mods: Object.assign({}, ...a.map((x) => x.mods || {})) });

// [hero id, [12 x [name, effect]]] in order move1-4, fight1-4, knack1-4
const TREES = {
  pip: [['Pom-pom Bounce', mix(S({ zip: 2 }), Md({ move: 0.15 }))], ['Bop Ring', F('stompWave', { r: 2.5, dmg: 1 })], ['Quick Feet', Md({ dodge: 0.05, magnet: 3 })], ['Bop Chain', mix(F('stompWave', { r: 4, dmg: 2 }), Md({ move: 0.3 }))],
    ['Scrappy', S({ might: 2 })], ['Lucky Punch', Md({ crit: 0.05 })], ['Second Breath', F('killHeal', { n: 4 })], ['Never Give Up', F('revive')],
    ['Pocket Change', Md({ sparks: 0.1 })], ['Fast Learner', Md({ xp: 0.08 })], ['Good Company', Md({ comp: 0.2 })], ['Jack of All', S({ might: 3, aim: 3, spark: 3, grit: 3, zip: 3, luck: 3 })]],
  clover: [['Springy Step', Md({ move: 0.15, dodge: 0.03 })], ['Puddle Pop', F('stompWave', { r: 3, dmg: 1, el: 'water' })], ['Dandelion Drift', Md({ magnet: 4, dodge: 0.04 })], ['Sky Hop', mix(F('stompWave', { r: 4.5, dmg: 2, el: 'water' }), Md({ move: 0.25 }))],
    ['Seed Sling', Md({ ranged: 0.12 })], ['Bloom Burst', F('element', { el: 'water', family: 'ranged', chance: 0.3 })], ['Thorny Hedge', Md({ thorns: 0.3 })], ['Seed Scatter', F('burst', { r: 4, every: 6, dmg: 2 })],
    ['Green Thumb', S({ luck: 2 })], ['Picnic Pro', Md({ regen: 0.5 })], ['Meadow Friends', Md({ comp: 0.2 })], ['Clover Field', mix(Md({ luck: 6 }), F('lootRoll'))]],
  nova: [['Thruster Kick', Md({ move: 0.2 })], ['Hatch Breaker', S({ might: 3 })], ['Evasive Roll', Md({ dodge: 0.06 })], ['Afterburner', mix(F('stompWave', { r: 3.5, dmg: 2, el: 'fire' }), Md({ move: 0.2 }))],
    ['Blaster Drills', Md({ ranged: 0.12 })], ['Target Lock', Md({ crit: 0.06 })], ['Overcharge', Md({ critDmg: 0.3 })], ['Lock-on Volley', F('echo')],
    ['Salvage Kit', Md({ sparks: 0.12 })], ['Flight Log', Md({ xp: 0.1 })], ['Wingmate', Md({ comp: 0.25 })], ['Salvager', mix(F('lootRoll'), Md({ luck: 5 }))]],
  tamsin: [['Shield Charge', Md({ move: 0.2 })], ['Armoured Landing', F('stompWave', { r: 3, dmg: 1 })], ['Steady Stance', Md({ def: 2 })], ['Shield Surf', mix(F('stompWave', { r: 4, dmg: 2 }), Md({ def: 2 }))],
    ['Sword Drills', Md({ melee: 0.12 })], ['Cleave', Md({ melee: 0.1, critDmg: 0.2 })], ['Riposte', Md({ thorns: 0.4 })], ['Bulwark', F('guard', { every: 12 })],
    ['Squire\'s Oath', S({ grit: 3 })], ['Field Dressing', Md({ regen: 0.6 })], ['Rally', Md({ comp: 0.2 })], ['Quartermaster', mix(S({ grit: 5 }), Md({ hp: 20 }))]],
  marlo: [['Belly Flop', Md({ move: 0.2 })], ['Splash Down', F('stompWave', { r: 3, dmg: 1, el: 'water' })], ['Sea Legs Plus', Md({ dodge: 0.05 })], ['Tidal Slam', mix(F('stompWave', { r: 5, dmg: 2, el: 'water' }), Md({ move: 0.2 }))],
    ['Cutlass Drills', Md({ melee: 0.12 })], ['Salt Spray', F('element', { el: 'water', family: 'all', chance: 0.25 })], ['Boarding Party', F('firstStrike', { pct: 0.5 })], ['Whirlpool', F('burst', { r: 4.5, every: 7, dmg: 2, el: 'water' })],
    ['Old Salt', S({ luck: 2, grit: 1 })], ['Sea Shanty', Md({ xp: 0.08 })], ['Crew', Md({ comp: 0.2 })], ['Treasure Sense', mix(F('lootRoll'), Md({ sparks: 0.2 }))]],
  dusty: [['Spur Kick', Md({ move: 0.15 })], ['Dust Devil', F('stompWave', { r: 3, dmg: 1 })], ['Quickdraw Step', Md({ dodge: 0.05 })], ['Rail Rider', mix(F('stompWave', { r: 4, dmg: 2, el: 'shock' }), Md({ move: 0.2 }))],
    ['Lasso Drills', Md({ ranged: 0.1, melee: 0.05 })], ['Ricochet', Md({ crit: 0.05, critDmg: 0.2 })], ['Hot Lead', F('element', { el: 'fire', family: 'ranged', chance: 0.3 })], ['Fan the Hammer', F('echo')],
    ['Gold Nose', Md({ sparks: 0.15 })], ['Assay', Md({ luck: 3 })], ['Posse', Md({ comp: 0.2 })], ['Prospector', mix(F('lootRoll'), F('discount', { pct: 0.15 }))]],
  wisp: [['Phase Step', Md({ dodge: 0.06 })], ['Spook Drop', F('stompWave', { r: 3, dmg: 1, el: 'magic' })], ['Candle Glide', Md({ magnet: 4 })], ['Bat Blink', mix(Md({ dodge: 0.08 }), F('stompWave', { r: 4, dmg: 2, el: 'magic' }))],
    ['Hex Study', Md({ spell: 0.12 })], ['Quick Hex Plus', Md({ cd: 0.1 })], ['Witchfire', F('element', { el: 'fire', family: 'spell', chance: 0.4 })], ['Hex Chain', F('burst', { r: 5, every: 6, dmg: 2, el: 'magic' })],
    ['Night Owl', S({ spark: 2, luck: 1 })], ['Moon Tea', Md({ mana: 0.4 })], ['Spirit Friends', Md({ comp: 0.2 })], ['Soul Harvest', mix(F('manaOnKill', { n: 15 }), F('killHeal', { n: 3 }))]],
  kipa: [['Vine Swing', Md({ move: 0.15 })], ['Canopy Drop', F('stompWave', { r: 3, dmg: 1 })], ['Jungle Sense', Md({ dodge: 0.05 })], ['Vine Whip', mix(F('stompWave', { r: 4.5, dmg: 2 }), Md({ move: 0.2 }))],
    ['Boomerang Drills', Md({ ranged: 0.12 })], ['Raptor Instinct', F('firstStrike', { pct: 0.4 })], ['Venom Tips', F('element', { el: 'magic', family: 'ranged', chance: 0.3 })], ['Stampede', F('execute', { pct: 0.6 })],
    ['Tracker', S({ aim: 2 })], ['Foraging', Md({ regen: 0.4, luck: 2 })], ['Beast Friend', Md({ comp: 0.3 })], ['Temple Sense', mix(F('lootRoll'), Md({ xp: 0.1 }))]],
  zip: [['Neon Dash', Md({ move: 0.2 })], ['Grind Spark', F('stompWave', { r: 3, dmg: 1, el: 'shock' })], ['Afterimage', Md({ dodge: 0.07 })], ['Wall Runner', mix(F('stompWave', { r: 4, dmg: 2, el: 'shock' }), Md({ dodge: 0.05 }))],
    ['Katana Drills', Md({ melee: 0.12 })], ['Flash Cut', Md({ crit: 0.07 })], ['Live Wire', F('element', { el: 'shock', family: 'melee', chance: 0.3 })], ['Overclock', F('echo')],
    ['Hacker', S({ zip: 3 })], ['Data Mine', Md({ xp: 0.1 })], ['Crew Link', Md({ comp: 0.2 })], ['Backdoor', F('discount', { pct: 0.2 })]],
  rally: [['Bounce Back Plus', Md({ move: 0.2 })], ['Slam Dunk', F('stompWave', { r: 3, dmg: 1 })], ['Footwork', Md({ dodge: 0.05 })], ['Pole Vault', mix(F('stompWave', { r: 4.5, dmg: 2 }), Md({ move: 0.25 }))],
    ['Racket Drills', Md({ melee: 0.08, ranged: 0.08 })], ['Power Serve', Md({ critDmg: 0.35 })], ['Hustle', F('killHeal', { n: 4 })], ['Match Point', F('execute', { pct: 0.75 })],
    ['Team Spirit', S({ grit: 2, zip: 1 })], ['Sports Drink', Md({ regen: 0.6 })], ['Team Captain', Md({ comp: 0.3 })], ['Trophy Case', mix(Md({ sparks: 0.2 }), F('lootRoll'))]],
  muffin: [['Rolling Pin Roll', Md({ move: 0.2 })], ['Dough Slam', F('stompWave', { r: 3.5, dmg: 1 })], ['Butter Feet', Md({ dodge: 0.04, magnet: 3 })], ['Butter Slide', mix(F('stompWave', { r: 5, dmg: 2 }), Md({ move: 0.2 }))],
    ['Spoon Drills', Md({ melee: 0.12 })], ['Hot Oven', F('element', { el: 'fire', family: 'melee', chance: 0.3 })], ['Sugar Rush', Md({ crit: 0.05 })], ['Dough Wrap', F('execute', { pct: 0.6 })],
    ['Taste Test', S({ grit: 3 })], ['Second Helping', Md({ hp: 15 })], ['Bake Sale', Md({ sparks: 0.15 })], ['Head Chef', mix(Md({ regen: 1 }), Md({ hp: 15 }))]],
  pinna: [['Ice Skate', Md({ move: 0.15 })], ['Frost Stomp', F('stompWave', { r: 3, dmg: 1, el: 'ice' })], ['Snow Treads Plus', Md({ dodge: 0.05 })], ['Ice Path', mix(F('stompWave', { r: 4.5, dmg: 2, el: 'ice' }), Md({ move: 0.2 }))],
    ['Sling Drills', Md({ ranged: 0.12 })], ['Brr-illiant', F('element', { el: 'ice', family: 'ranged', chance: 0.35 })], ['Cold Snap', Md({ crit: 0.05, critDmg: 0.2 })], ['Snowball Roll', F('burst', { r: 4.5, every: 7, dmg: 2, el: 'ice' })],
    ['Cosy Scarf', S({ grit: 2 })], ['Hot Cocoa', Md({ regen: 0.5 })], ['Fiddle Tune', Md({ comp: 0.2, xp: 0.05 })], ['Cosy Soul', mix(F('guard', { every: 15 }), Md({ hp: 10 }))]],
  origa: [['Paper Glide', Md({ dodge: 0.05 })], ['Crease Drop', F('stompWave', { r: 3, dmg: 1 })], ['Slip Through', Md({ dodge: 0.05, magnet: 3 })], ['Paper Plane', mix(F('stompWave', { r: 4, dmg: 2 }), Md({ move: 0.25 }))],
    ['Fan Drills', Md({ melee: 0.12 })], ['Paper Cut', Md({ crit: 0.07 })], ['Crane Flock', F('burst', { r: 4, every: 6, dmg: 1 })], ['Thousand Cuts', F('echo')],
    ['Scribe', S({ spark: 2, luck: 1 })], ['Margin Notes', Md({ xp: 0.12 })], ['Origami Pals', Md({ comp: 0.2 })], ['Pop-up Book', mix(F('lootRoll'), F('discount', { pct: 0.1 }))]],
  sefi: [['Sun Step', Md({ move: 0.15 })], ['Sand Burst', F('stompWave', { r: 3, dmg: 1, el: 'fire' })], ['Mirage', Md({ dodge: 0.06 })], ['Sand Swim', mix(F('stompWave', { r: 4.5, dmg: 2, el: 'fire' }), Md({ dodge: 0.04 }))],
    ['Staff Study', Md({ spell: 0.14 })], ['Sun Glyph', F('element', { el: 'fire', family: 'spell', chance: 0.4 })], ['Solar Focus', Md({ critDmg: 0.3 })], ['Sunbeam', F('burst', { r: 5, every: 6, dmg: 2, el: 'fire' })],
    ['Tomb Reader', S({ spark: 2, luck: 1 })], ['Sun Battery Plus', Md({ mana: 0.5 })], ['Caravan', Md({ comp: 0.2 })], ['Glyph Hoard', mix(F('manaOnKill', { n: 20 }), F('lootRoll'))]],
  bruno: [['Big Step', Md({ move: 0.2 })], ['Monster Stomp', F('stompWave', { r: 3.5, dmg: 1 })], ['Thick Hide', Md({ def: 2 })], ['Grow Stomp', mix(F('stompWave', { r: 5.5, dmg: 3 }), Md({ move: 0.2 }))],
    ['Claw Drills', Md({ melee: 0.12 })], ['Roar', Md({ critDmg: 0.3 })], ['Wrecking Charge', F('firstStrike', { pct: 0.5 })], ['Rampage', F('killHeal', { n: 6 })],
    ['Monster Fan', S({ might: 2, grit: 1 })], ['Snack Break', Md({ hp: 15 })], ['Monster Mash', Md({ comp: 0.2 })], ['Demolition Expert', mix(F('lootRoll'), Md({ sparks: 0.15 }))]],
  tilly: [['Somersault', Md({ move: 0.15, dodge: 0.03 })], ['Ring Toss', F('stompWave', { r: 3, dmg: 1 })], ['Tightrope', Md({ dodge: 0.06 })], ['Trapeze', mix(F('stompWave', { r: 4, dmg: 2 }), Md({ dodge: 0.05 }))],
    ['Juggling', Md({ ranged: 0.08, melee: 0.08 })], ['Showstopper', Md({ crit: 0.06 })], ['Encore', F('echo')], ['Grand Finale', F('burst', { r: 5, every: 8, dmg: 3 })],
    ['Crowd Pleaser', Md({ sparks: 0.15 })], ['Ticket Stub', Md({ luck: 3 })], ['Troupe', Md({ comp: 0.25 })], ['Lucky Coin Flip', mix(F('lootRoll'), Md({ luck: 5 }))]],
  skye: [['Tailwind', Md({ move: 0.15 })], ['Downdraft', F('stompWave', { r: 3, dmg: 1 })], ['Weathervane', Md({ dodge: 0.05 })], ['Updraft', mix(F('stompWave', { r: 4.5, dmg: 2, el: 'shock' }), Md({ move: 0.2 }))],
    ['Gust Drills', Md({ spell: 0.1, ranged: 0.05 })], ['Static Charge', F('element', { el: 'shock', family: 'all', chance: 0.25 })], ['Sky Ace', Md({ crit: 0.06 })], ['Gale Burst', F('burst', { r: 5, every: 7, dmg: 2 })],
    ['Navigator', S({ zip: 2, luck: 1 })], ['Clear Skies', Md({ xp: 0.1 })], ['Flight Crew', Md({ comp: 0.2 })], ['Jet Stream', mix(Md({ cd: 0.15 }), F('guard', { every: 18 }))]],
};
const STAT_WORD = { might: 'Might', aim: 'Aim', spark: 'Spark', grit: 'Grit', zip: 'Zip', luck: 'Luck' };
const MOD_TEXT = {
  melee: (v) => `melee damage +${p(v)}`, ranged: (v) => `ranged damage +${p(v)}`, spell: (v) => `spell damage +${p(v)}`, move: (v) => `stomp, pound and dive damage +${p(v)}`,
  all: (v) => `all damage +${p(v)}`, crit: (v) => `crit chance +${p(v)}`, critDmg: (v) => `crit damage +${p(v)}`, def: (v) => `defence +${v}`, hp: (v) => `max HP +${v}`,
  regen: (v) => `regenerate ${v} HP a second`, lifesteal: (v) => `heal ${p(v)} of damage dealt`, thorns: (v) => `attackers take ${p(v)} of their hit back`,
  xp: (v) => `XP +${p(v)}`, sparks: (v) => `sparks +${p(v)}`, luck: (v) => `loot luck +${v}`, magnet: (v) => `pick up coins and drops from ${v} m away`, dodge: (v) => `dodge chance +${p(v)}`,
  cd: (v) => `spell cooldowns -${p(v)}`, mana: (v) => `mana regen +${p(v)}`, comp: (v) => `companions deal +${p(v)} damage`,
};
const p = (v) => Math.round(v * 100) + '%';
const FX_TEXT = {
  element: (e) => `${Math.round(e.chance * 100)}% of your ${e.family === 'all' ? '' : e.family + ' '}hits gain the ${e.el} element`,
  stompWave: (e) => `stomps and pounds send out a ${e.r} m shockwave${e.el ? ' of ' + e.el : ''} (${e.dmg * 10} damage)`,
  execute: (e) => `+${p(e.pct)} damage to foes under 30% HP`, firstStrike: (e) => `+${p(e.pct)} damage to unhurt foes`,
  killHeal: (e) => `heal ${e.n} HP on every defeat`, echo: () => 'every 5th hit lands twice', guard: (e) => `block the first hit every ${e.every} s`,
  revive: () => 'once per level, survive a knockout with 1 HP', discount: (e) => `shops are ${p(e.pct)} cheaper`, lootRoll: () => 'every chest and elite rolls one extra time',
  compHeal: (e) => `companions heal ${e.n} HP every ${e.every} s`, manaOnKill: (e) => `regain ${e.n} mana on every defeat`,
  burst: (e) => `every ${e.every} s in a fight, a ${e.r} m burst${e.el ? ' of ' + e.el : ''} hits nearby foes (${e.dmg * 10} damage)`,
};
export function describeEffect(e) {
  const parts = [];
  for (const [k, v] of Object.entries(e.stats || {})) if (v) parts.push(`${STAT_WORD[k] || k} +${v}`);
  for (const [k, v] of Object.entries(e.mods || {})) if (v && MOD_TEXT[k]) parts.push(MOD_TEXT[k](v));
  if (e.fx && FX_TEXT[e.fx]) parts.push(FX_TEXT[e.fx](e));
  const s = parts.join('; '); return s ? s[0].toUpperCase() + s.slice(1) + '.' : '';
}
// flatten: SKILL_NODES[heroId] = [{id, hero, branch, tier, cost, label, text, effect, needs}]
export const SKILL_NODES = {};
for (const [hero, list] of Object.entries(TREES)) {
  SKILL_NODES[hero] = list.map(([label, effect], i) => {
    const branch = BRANCHES[Math.floor(i / 4)][0], tier = (i % 4) + 1; const id = `${hero}.${branch}${tier}`;
    return { id, hero, branch, tier, cost: TIER_COST[tier - 1], label, effect, text: describeEffect(effect), needs: tier > 1 ? `${hero}.${branch}${tier - 1}` : null, minLevel: tier === 4 ? CAPSTONE_LEVEL : 1 };
  });
}
export const SKILL_HEROES = Object.keys(TREES);
export const nodeById = (id) => { const h = String(id).split('.')[0]; return (SKILL_NODES[h] || []).find((n) => n.id === id) || null; };
export const TREE_COST = TIER_COST.reduce((a, b) => a + b, 0) * 3; // 24
