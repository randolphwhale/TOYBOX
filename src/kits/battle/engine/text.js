// Plain-language text: move descriptions generated from primitives (plus hand-written overrides), ability / item text,
// and one log line per battle event.
import { MOVES } from '../data/moves.js';
import { ABILITIES } from '../data/abilities.js';
import { ITEMS, BAG_ITEMS } from '../data/items.js';
import { SPECIES } from '../data/species.js';
import { STATUSES, FIELDS, HAZARDS, SCREENS, TAGS, STAT_NAMES, TYPES } from '../data/types.js';

const pct = (n) => `${n}%`;
const stats = (st) => Object.entries(st).map(([k, v]) => `${STAT_NAMES[k] || k} ${v > 0 ? '+' : ''}${v}`).join(', ');
const chance = (f) => (f.chance && f.chance < 100 ? `${f.chance}% chance to ` : '');
const SCREEN_TXT = { both: 'a Strike wall and a Flair wall', strikeWall: 'a Strike wall', flairWall: 'a Flair wall', ward: 'a Status ward', tailwind: 'a Tailwind', steadfast: 'Steadfast' };
const PHRASE = {
  hit: () => '',
  multiHit: (f) => (f.party ? 'Hits once for each healthy party member.' : f.powers ? `Hits ${f.n} times with rising power (${f.powers.join(', ')}).` : f.rise ? `Hits ${f.n} times, +${f.rise} power each hit.` : f.n ? `Hits ${f.n} times.` : `Hits ${f.min}-${f.max} times.`),
  fixed: (f) => (f.level ? "Deals damage equal to the user's level." : f.halfHp ? "Halves the target's current HP." : 'Sets both pets to the average of their HP.'),
  critUp: (f) => (f.stages ? 'High critical-hit ratio.' : f.self ? `Raises the user's critical-hit stage by ${f.self}.` : "The user's next move cannot miss and always crits."),
  drain: (f) => `Heals the user by ${pct(f.pct)} of the damage dealt.`,
  recoil: (f) => (f.onMiss ? `If it misses, the user loses ${pct(f.onMiss)} of its max HP.` : `The user takes ${pct(f.pct)} of the damage dealt as recoil.`),
  charge: (f) => (f.after ? 'The user must recharge next turn.' : f.vanish ? `Two-turn move: the user goes ${f.vanish === 'sky' ? 'up into the sky' : f.vanish === 'underground' ? 'underground' : f.vanish === 'underwater' ? 'underwater' : 'into the shadows'} first and is hard to hit.` : `Charges for a turn first${f.skipIf ? ` (no charge in ${FIELDS[f.skipIf].name})` : ''}.`),
  powerBy: (f) => (f.hpLow ? 'More powerful the lower the user\'s HP.' : f.foeHp ? "More powerful the more HP the target has left." : f.hpHigh ? "Weaker as the user's HP drops." : f.zipRatio === 'user' ? 'More powerful the faster the user is than the target.' : f.zipRatio === 'foe' ? 'More powerful the faster the target is than the user.' : f.status ? `Double power against a ${STATUSES[f.status].name} target.` : f.anyStatus ? 'Double power if the target has any status.' : f.boosts ? '+20 power for each raised stat stage on the user.' : f.fainted ? '+30 power for each extra fainted ally on your side.' : f.maxHpRatio ? 'Stronger the bigger the user is than the target.' : ''),
  revenge: (f) => `Power x${f.mul} if the user was hit this turn.`,
  rampUp: () => 'Power doubles on each consecutive successful use.',
  lockIn: (f) => `The user rampages for ${f.min}-${f.max} turns, then becomes ${STATUSES[f.then].name}.`,
  mercy: () => 'Always leaves the target with at least 1 HP.',
  gate: (f) => (f.firstTurn ? 'Only works on the first turn after entering.' : f.foeAttacking ? 'Only works if the target is about to attack.' : f.notHit ? 'Fails if the user is hit before it moves.' : f.usedAll ? "Only works after the user has used each of its other moves." : f.once ? 'Works once per battle.' : f.weather ? `Only works in ${FIELDS[f.weather].name}.` : ''),
  chase: (f) => `If the target switches out, strikes it first for x${f.mul}.`,
  counter: (f) => `Returns x${f.mul} the ${f.cat === 'any' ? '' : f.cat === 'S' ? 'Strike ' : 'Flair '}damage taken this turn.`,
  delayedHit: (f) => `Lands ${f.turns === 1 ? 'next turn' : `${f.turns} turns later`}${f.power ? ` for ${f.power} power` : ''} on whoever is there.`,
  pierce: (f) => [f.guard && 'Hits through guards.', f.screens && 'Ignores screens' + (f.removeScreens ? ' and shatters them.' : '.'), f.decoy && 'Passes through decoys.', f.boosts && "Ignores the target's stat boosts.", f.guardPct && `Deals ${f.guardPct}% damage through guards.`].filter(Boolean).join(' '),
  useStat: (f) => (f.atk ? `Uses the user's ${STAT_NAMES[f.atk]} to attack.` : `Hits the target's ${STAT_NAMES[f.def]} instead.`),
  statSelf: (f) => `${chance(f) ? chance(f).replace(/to $/, 'to change') : ''}${f.onKo ? 'If it knocks out the target: ' : ''}User: ${stats(f.st)}${f.hpCost ? ` (costs ${f.hpCost}% HP)` : ''}${f.inField ? ' (doubled in ' + Object.keys(f.inField).map((k) => FIELDS[k].name).join('/') + ')' : ''}${f.later ? `; then ${stats(f.later.st)} after ${f.later.turns} turns` : ''}.`,
  statFoe: (f) => `${chance(f) ? f.chance + '% chance: ' : ''}Target: ${stats(f.st)}.`,
  statReset: (f) => (f.who === 'both' ? 'Resets every stat change on both pets.' : "Resets the target's stat changes."),
  statSwap: (f) => ({ swapAll: 'Swaps all stat changes with the target.', copy: "Copies the target's stat changes.", invert: "Inverts the target's stat changes.", swapAtk: 'Swaps Might and Flair changes with the target.', rawZip: 'Swaps raw Zip with the target until one leaves.', ownStats: "Swaps the user's Might with Flair and Guard with Will." }[f.mode]),
  status: (f) => (f.self ? `The user falls ${STATUSES[f.id].name.toLowerCase()}${f.turns ? ` for ${f.turns} turns` : ''}.` : `${f.chance ? f.chance + '% chance to make' : 'Makes'} the target ${STATUSES[f.id].name}.`),
  flinch: (f) => (f.chance >= 100 ? 'Makes the target flinch.' : `${f.chance}% chance to make the target flinch.`),
  cure: (f) => (f.party ? 'Cures the whole party.' : 'Cures the user of its status.'),
  guard: (f) => (f.kind === 'endure' ? 'Survives any hit this turn with at least 1 HP.' : f.kind === 'bounce' ? "Reflects the foe's Support move back at it." : 'Blocks moves this turn' + (f.onContact ? (f.onContact.chip ? '; contact attackers lose 1/8 HP' : f.onContact.status ? `; contact attackers become ${STATUSES[f.onContact.status].name}` : f.onContact.st ? `; contact attackers: ${stats(f.onContact.st)}` : '') : '') + (f.onBlock ? (f.onBlock.tag ? `; attackers become ${TAGS[f.onBlock.tag].name}` : f.onBlock.seal ? '; the blocked move is sealed for 2 turns' : '') : '') + '. Less reliable if used in a row.'),
  decoy: (f) => `Pays ${f.hpCost}% HP to make a decoy that soaks hits.`,
  screen: (f) => `Puts up ${SCREEN_TXT[f.id]} for ${f.turns || 5} turns.`,
  pivot: (f) => 'The user switches out afterwards' + (f.noHazards ? '; the ally ignores hazards.' : '.'),
  forceOut: (f) => (f.pick === 'last' ? 'Drags in the foe that last switched out.' : 'Forces the target out for a random ally.'),
  baton: () => 'Switches out and passes stat changes and decoys to the ally.',
  sacrifice: (f) => ({ compost: 'The user faints; the next ally enters fully healed and cured.', revive: 'The user faints to revive a fainted ally at 50%.', grudge: 'If the user is knocked out before it moves again, the attacker faints too.', faint: 'The user faints.', hpDamage: "Deals damage equal to the user's HP; the user faints." }[f.effect]),
  weather: (f) => `Summons ${FIELDS[f.id].name} for 5 turns.`,
  ground: (f) => `Covers the ground in ${FIELDS[f.id].name} for 5 turns.`,
  hazard: (f) => `Lays ${HAZARDS[f.id].name} on the foe's side.`,
  sweep: (f) => 'Clears ' + [f.ownHazards && 'hazards on your side', f.allHazards && 'hazards on both sides', f.weather && 'the weather', f.ground && 'the ground effect', f.grounds && f.grounds.map((g) => FIELDS[g].name).join(' and '), f.foeScreens && "the foe's screens", f.allScreens && 'all screens', f.decoy && 'decoys', f.tags && 'all combo tags'].filter(Boolean).join(', ') + '.',
  heal: (f) => (f.party ? `Heals ${f.pct}% to every party pet.` : f.delay ? `Heals ${f.pct}%${f.cure ? ' and cures' : ''} whoever is out ${f.delay === 1 ? 'at the end of next turn' : `in ${f.delay} turns`}.` : `Heals ${f.pct}% of max HP${f.weather ? ' (more in Heatwave, less in other weather)' : ''}${f.field ? ' (more in ' + Object.keys(f.field).map((k) => FIELDS[k].name).join('/') + ')' : ''}.`),
  encore: (f) => `The target must repeat its last move for ${f.turns} turns.`,
  seal: (f) => (f.pp ? `The target's last move loses ${f.pp} PP.` : `Seals the target's last move for ${f.turns} turns.`),
  callMove: (f) => (f.random ? 'Uses a random move.' : "Copies the target's last move."),
  itemOp: (f) => ({ destroy: "Burns up the target's snack.", lock: "Locks the target's item for 5 turns.", fling: "Throws the user's held item; power depends on the item.", restore: "Restores the user's used-up item.", knock: "Knocks the target's item away (x1.5 if it had one).", steal: "Steals the target's item if the user has none.", swap: 'Swaps held items with the target.', eat: "Eats the target's snack." }[f.op]),
  abilityOp: (f) => ({ swap: 'Swaps abilities with the target.', copy: "Copies the target's ability.", suppress: "Suppresses the target's ability until it leaves." }[f.op]),
  typeChange: (f) => (f.firstMove ? 'The user becomes the type of its first move.' : `The target becomes pure ${TYPES[f.type].name}.`),
  typeFlex: (f) => (f.weather ? 'Takes the weather\'s type and doubles in power in any weather.' : f.dual ? `Counts as Sugar and ${TYPES[f.dual].name}; uses the better matchup.` : 'Takes a random type each use.'),
  tag: (f) => (f.remove ? `Removes the user's ${TAGS[f.id].name} tag.` : `${f.chance ? f.chance + '% chance to tag' : 'Tags'} ${f.who === 'self' ? 'the user' : 'the target'} ${TAGS[f.id].name}${f.stacks ? ` (stacks to ${f.max})` : f.turns ? ` for ${f.turns} turns` : ''}.`),
  payoff: (f) => `${f.tag ? (f.self ? 'If the user is ' : 'If the target is ') + TAGS[f.tag].name : f.field ? 'In ' + FIELDS[f.field].name : ''}${f.vanish ? (f.tag ? ' or ' : 'If the target is ') + f.vanish : ''}: ${[f.mul && `x${f.mul} power`, f.perStack && `+${f.perStack} power per stack`, f.noMiss && 'never misses', f.sureCrit && 'always crits', f.drain && `drains ${f.drain}%`, f.status && `makes it ${STATUSES[f.status].name}`, f.flinch && 'makes it flinch', f.endField && 'ends the field effect', f.cure && 'also cures the user', f.removeTag && 'knocks it down'].filter(Boolean).join(', ')}${f.consume ? ' (uses up the tag)' : ''}.`,
  loot: (f) => `Scatters ${f.coins} x level coins (once per battle).`,
};
export function describeMove(id) {
  const mv = MOVES[id]; if (!mv) return '';
  if (mv.desc) return mv.desc;
  const parts = [];
  if (mv.damaging && !mv.fx.some((f) => ['fixed', 'counter', 'delayedHit'].includes(f.p) || (f.p === 'sacrifice' && f.effect === 'hpDamage'))) parts.push(mv.contact ? 'A contact attack.' : mv.cat === 'S' ? 'A ranged Strike.' : 'A Flair attack.');
  if (mv.acc == null && mv.target === 'foe') parts.push('Never misses.');
  if (mv.pri) parts.push(`Priority ${mv.pri > 0 ? '+' : ''}${mv.pri}.`);
  for (const f of mv.fx) { const t = PHRASE[f.p]?.(f); if (t) parts.push(t); }
  if (mv.hitsVanish.length) parts.push(`Can hit pets that are ${mv.hitsVanish.join(' or ')}.`);
  if (mv.flags.sound) parts.push('Sound: passes decoys.');
  return parts.join(' ').replace(/\s+/g, ' ').trim();
}
export const describeAbility = (id) => ABILITIES[id]?.desc || '';
export const describeItem = (id) => ITEMS[id]?.desc || BAG_ITEMS[id]?.desc || '';

const nameOf = (s, uid) => { if (!s) return 'It'; for (const sd of s.sides) for (const p of sd.party) if (p.uid === uid) return (sd.wild ? 'The wild ' : sd.id === 1 ? 'Foe ' : '') + p.name; return 'It'; };
const WHY = { dozing: 'is dozing', jolted: 'is jolted and cannot move', recharge: 'must recharge', flinch: 'flinched' };
export function formatEvent(e, s) {
  const N = (uid) => nameOf(s, uid);
  switch (e.t) {
    case 'turn': return `-- Turn ${e.n} --`;
    case 'switchIn': return e.reason === 'start' ? `${N(e.uid)} enters the battle!` : e.reason === 'forced' ? `${N(e.uid)} was dragged in!` : `${N(e.uid)}, go!`;
    case 'switchOut': return e.reason === 'forced' ? '' : `${N(e.uid)} comes back.`;
    case 'move': return e.called ? `...it became ${e.name}!` : `${N(e.uid)} used ${e.name}!`;
    case 'charge': return `${N(e.uid)} is getting ready${e.vanish ? ` (${e.vanish})` : ''}...`;
    case 'cant': return `${N(e.uid)} ${WHY[e.why] || 'cannot move'}!`;
    case 'flinch': return `${N(e.uid)} flinched!`;
    case 'miss': return e.why === 'immune' ? `It doesn't affect ${N(e.target)}...` : e.why === 'vanish' ? 'The target is out of reach!' : e.why === 'airborne' ? `${N(e.target)} floats above it!` : `${N(e.uid)}'s attack missed!`;
    case 'fail': return 'But it failed!';
    case 'damage': {
      if (e.src === 'move') return [e.crit && 'A critical hit!', e.eff >= 2 && "It's strong!", e.eff > 0 && e.eff < 1 && "It's weak...", e.amount === 0 && 'It held on!'].filter(Boolean).join(' ');
      const why = { recoil: 'is hurt by recoil', crash: 'crashed', weather: 'is buffeted by the weather', hazard: 'is hurt by the hazards', leech: 'is drained by the seed', status: `is hurt by ${e.status ? STATUSES[e.status].name : 'its status'}`, delayed: 'is hit by the delayed attack', self: 'paid the cost', item: 'is hurt by its item', ability: 'is hurt', stall: 'is worn out', guard: 'is hurt by the guard', field: 'is shocked by the live wire' }[e.src] || 'is hurt';
      return `${N(e.uid)} ${why}! (-${e.amount})`;
    }
    case 'heal': return e.revived ? `${N(e.uid)} was revived!` : `${N(e.uid)} recovered HP. (+${e.amount})`;
    case 'faint': return `${N(e.uid)} fainted!`;
    case 'status': return e.on ? `${N(e.uid)} is ${STATUSES[e.id].name}!` : `${N(e.uid)} is no longer ${STATUSES[e.id].name}.`;
    case 'stat': return e.stat === 'reset' ? `${N(e.uid)}'s stat changes vanished.` : e.stat === 'swap' ? 'Stats were switched around!' : e.by === 0 ? `${N(e.uid)}'s ${STAT_NAMES[e.stat] || e.stat} won't go any ${e.now >= 0 ? 'higher' : 'lower'}.` : `${N(e.uid)}'s ${e.stat === 'crit' ? 'focus' : STAT_NAMES[e.stat]} ${e.by > 0 ? 'rose' : 'fell'}${Math.abs(e.by) > 1 ? ' sharply' : ''}!`;
    case 'tag': return e.on ? `${N(e.uid)} is ${TAGS[e.id].name}${e.stacks > 1 ? ` x${e.stacks}` : ''}!` : `${N(e.uid)} is no longer ${TAGS[e.id].name}.`;
    case 'field': return e.on ? `${FIELDS[e.id].name} took over the ${e.slot === 'sky' ? 'sky' : 'ground'}!` : `The ${FIELDS[e.id].name} faded.`;
    case 'hazard': return e.on ? `${HAZARDS[e.id].name} cover the ground around ${s ? s.sides[e.side].name : 'the team'}${e.layers > 1 ? ` (x${e.layers})` : ''}!` : `The ${HAZARDS[e.id].name} are gone${e.by ? ` (${e.by})` : ''}.`;
    case 'screen': return e.on ? `${SCREENS[e.id].name} protects ${s ? s.sides[e.side].name : 'the team'}!` : `${SCREENS[e.id].name} wore off.`;
    case 'guard': return e.kind === 'bounce' ? 'The move was turned around!' : e.held ? `${N(e.uid)} dug deep and held on!` : `${N(e.uid)} braced itself!`;
    case 'blocked': return `${N(e.uid)} blocked the attack!`;
    case 'decoy': return e.on && e.hitBy ? 'The decoy took the hit!' : e.on ? `${N(e.uid)} made a decoy!` : 'The decoy broke!';
    case 'dizzyHit': return `${N(e.uid)} is dizzy and hurt itself!`;
    case 'ability': return e.hidden ? '' : `[${ABILITIES[e.id]?.name || e.id}] ${N(e.uid)}${e.text ? ' ' + e.text.replace(/^'/, "'") : ''}`;
    case 'item': return `${N(e.uid)}${/^['\s]/.test(e.text) ? '' : ' '}${e.text}`;
    case 'typeChange': return `${N(e.uid)} became ${e.types.map((t) => TYPES[t].name).join('/')}!`;
    case 'bag': return `${s ? s.sides[e.side].name : 'Trainer'} used ${BAG_ITEMS[e.id]?.name || e.id}${e.target ? ' on ' + N(e.target) : ''}.`;
    case 'befriend': return e.done ? 'The wild pet wants to join you!' : `The wild pet liked it! (${e.hearts.toFixed(2)} / 3 hearts)`;
    case 'flee': return e.wild ? 'The wild pet ran away!' : e.ok ? 'Got away safely!' : "Couldn't get away!";
    case 'coins': return `Coins scattered everywhere! (+${e.amount})`;
    case 'msg': return e.text;
    case 'end': return e.reason === 'befriend' ? 'Befriended!' : e.reason === 'flee' ? '' : e.winner == null ? 'The battle ended.' : `${s ? s.sides[e.winner].name : 'Side ' + e.winner} won!`;
    default: return '';
  }
}
export const speciesName = (id) => SPECIES[id]?.name || id;
