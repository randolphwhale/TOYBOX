// 40 held-item kinds (docs/design/battle.md section 9; Type Badge and Resist Wafer are 16-variant families, so 70 item ids),
// bag items usable in battle, and befriending tools (section 11). Data only; behaviour lives in engine/mech.js.
import { TYPE_IDS, TYPES } from './types.js';

const K = [
  ['badge', 'Type Badge', 'Boost', "Holder's moves of the badge's type deal x1.2."],
  ['bold_bandana', 'Bold Bandana', 'Boost', 'Strike moves x1.5, but the holder is locked into the first move it uses until it switches.'],
  ['thinking_cap', 'Thinking Cap', 'Boost', 'Flair moves x1.5, but the holder is locked into the first move it uses.'],
  ['racing_stripe', 'Racing Stripe', 'Boost', 'Zip x1.5, but the holder is locked into the first move it uses.'],
  ['glass_gem', 'Glass Gem', 'Boost', 'All damage dealt x1.3; the holder loses 10% max HP after each attack.'],
  ['chunky_vest', 'Chunky Vest', 'Bulk', 'Will x1.5; the holder cannot choose Support moves.'],
  ['handmedown_shell', 'Hand-me-down Shell', 'Bulk', 'Guard and Will x1.5 if the holder can still evolve.'],
  ['spyglass', 'Spyglass', 'Boost', 'Accuracy x1.1.'],
  ['lucky_clover', 'Lucky Clover', 'Boost', 'Critical-hit stage +1.'],
  ['wise_monocle', 'Wise Monocle', 'Boost', 'Super-effective hits deal x1.2.'],
  ['sturdy_sash', 'Sturdy Sash', 'Bulk', 'Survives one knock-out hit from full HP at 1 HP, then is used up.'],
  ['leftover_crumbs', 'Leftover Crumbs', 'Sustain', 'Heals 1/16 max HP at end of turn.'],
  ['echo_shell', 'Echo Shell', 'Sustain', 'Heals 1/8 of the damage the holder deals.'],
  ['prickly_pad', 'Prickly Pad', 'Punish', 'Attackers that make contact lose 1/6 max HP.'],
  ['heavy_boots', 'Heavy Boots', 'Field', 'Holder ignores all entry hazards.'],
  ['kite_string', 'Kite String', 'Field', 'Holder is Airborne until it takes a damaging hit, then the string snaps.'],
  ['training_weights', 'Training Weights', 'Growth', 'Zip x0.5 in battle; holder earns x1.5 XP.'],
  ['long_forecast', 'Long Forecast', 'Field', 'Weather and ground effects the holder sets last 8 turns instead of 5.'],
  ['stagehand_tape', 'Stagehand Tape', 'Field', 'Screens the holder sets last 8 turns instead of 5.'],
  ['quick_whistle', 'Quick Whistle', 'Tempo', '20% chance to move first within its priority bracket.'],
  ['lagging_hourglass', 'Lagging Hourglass', 'Tempo', 'Holder always moves last within its priority bracket, and its moves deal x1.3 for the wait.'],
  ['eject_spring', 'Eject Spring', 'Tempo', 'When the holder is hit, it switches out to a chosen ally. Used up.'],
  ['red_flag', 'Red Flag', 'Tempo', 'When the holder is hit, the attacker is forced out. Used up.'],
  ['hot_coal', 'Hot Coal', 'Combo', 'Holder becomes Singed at end of turn (pairs with Sore Loser, Molt, Brinewash).'],
  ['zap_cell', 'Zap Cell', 'Combo', 'Holder becomes Jolted at end of turn; each time the jolt stuns it, it becomes Charged.'],
  ['cureall_cookie', 'Cure-all Cookie', 'Snack', 'Cures any status the moment it is applied. Used up.'],
  ['juice_box', 'Juice Box', 'Snack', 'Heals 25% when HP falls to 50% or less. Used up.'],
  ['fizzy_pop', 'Fizzy Pop', 'Snack', 'Zip +1 stage when HP falls to 25% or less. Used up.'],
  ['spice_drop', 'Spice Drop', 'Snack', 'Might +1 stage when HP falls to 25% or less. Used up.'],
  ['brain_freeze', 'Brain Freeze', 'Snack', 'Flair +1 stage when HP falls to 25% or less. Used up.'],
  ['wafer', 'Resist Wafer', 'Snack', "Halves one super-effective hit of the wafer's type. Used up."],
  ['thermos', 'Thermos', 'Snack', 'Restores 10 PP to the first move that runs dry. Used up.'],
  ['spring_coil', 'Spring Coil', 'Tempo', 'Skips the charge turn of one charge move. Used up.'],
  ['tag_pin', 'Tag Pin', 'Combo', 'Tags the holder applies last 2 extra turns.'],
  ['mirror_shard', 'Mirror Shard', 'Punish', 'Reflects the first stat drop back at the foe. Used up.'],
  ['rubber_gloves', 'Rubber Gloves', 'Bulk', 'Holder ignores the secondary effects of foe moves and contact abilities.'],
  ['grip_tape', 'Grip Tape', 'Field', 'Snares the holder sets last 7 turns and chip 1/6 instead of 1/8.'],
  ['lucky_coin', 'Lucky Coin', 'Reward', 'Doubles trainer prize coins if the holder entered the battle.'],
  ['share_bell', 'Share Bell', 'Growth', 'Holder earns a full XP share without entering battle.'],
  ['loaded_dice', 'Loaded Dice', 'Boost', 'Multi-hit moves roll at least 4 hits when they can.'],
];
// fling power for Spanner Throw (30-130 by item)
const FLING = { glass_gem: 130, chunky_vest: 100, training_weights: 120, heavy_boots: 110, sturdy_sash: 30, kite_string: 30, lucky_coin: 60, loaded_dice: 90, spyglass: 70, hot_coal: 80, zap_cell: 80, prickly_pad: 100, echo_shell: 70 };
export const ITEM_KINDS = K.map((k) => k[0]);
export const ITEMS = {};
for (const [id, name, group, desc] of K) {
  if (id === 'badge' || id === 'wafer') {
    for (const t of TYPE_IDS) {
      const tid = id + '_' + t;
      ITEMS[tid] = { id: tid, kind: id, family: id, type: t, name: `${TYPES[t].name} ${id === 'badge' ? 'Badge' : 'Wafer'}`, group, fling: 30,
        desc: id === 'badge' ? `${TYPES[t].name} moves deal x1.2.` : `Halves one super-effective ${TYPES[t].name} hit. Used up.` };
    }
  } else ITEMS[id] = { id, kind: id, name, group, desc, fling: FLING[id] || (group === 'Snack' ? 30 : 60) };
}
export const getItem = (id) => ITEMS[id] || null;
export const isSnack = (id) => ITEMS[id]?.group === 'Snack';

export const BAG_ITEMS = {
  potion: { name: 'Potion', kind: 'heal', amount: 20, desc: 'Restores 20 HP to one pet.' },
  super_potion: { name: 'Super Potion', kind: 'heal', amount: 50, desc: 'Restores 50 HP to one pet.' },
  mega_potion: { name: 'Mega Potion', kind: 'heal', amount: 120, desc: 'Restores 120 HP to one pet.' },
  full_potion: { name: 'Full Potion', kind: 'heal', amount: 9999, desc: 'Fully restores one pet.' },
  tonic: { name: 'Tonic', kind: 'cure', desc: 'Cures one pet of every status.' },
  revive_bell: { name: 'Revive Bell', kind: 'revive', desc: 'Revives a fainted pet at 50% HP.' },
  pp_tea: { name: 'PP Tea', kind: 'pp', amount: 10, desc: 'Restores 10 PP to every move of one pet.' },
  smoke_pellet: { name: 'Smoke Pellet', kind: 'flee', desc: 'Guarantees escape from a wild battle.' },
};
for (const k in BAG_ITEMS) BAG_ITEMS[k].id = k;

export const BEFRIEND_TOOLS = {
  treat: { name: 'Plain Treat', hearts: 0.5, desc: 'A simple snack sold in shops.' },
  treat_fr: { name: 'Franchise Treat', hearts: 0.75, favouriteMul: 2, desc: 'Twice as good on a species that loves it (pal_treat_<franchise>).' },
  spicy_treat: { name: 'Spicy Treat', hearts: 0.75, upbringing: 'spicy', desc: 'Also nudges the new pet toward the fiery branch.' },
  sweet_treat: { name: 'Sweet Treat', hearts: 0.75, upbringing: 'sweet', desc: 'Also nudges the new pet toward the gentle branch.' },
  net: { name: 'Bug Net', hearts: 0.6, netMul: 1.5, reusable: true, desc: 'Reusable; x1.5 on a Dozing, Snared or Tangled pet.' },
  feast: { name: 'Feast Basket', hearts: 2.0, desc: 'A rare banquet.' },
  golden: { name: 'Golden Treat', hearts: 3.0, sure: true, desc: 'Always works, except on apex and mythic pets.' },
};
for (const k in BEFRIEND_TOOLS) BEFRIEND_TOOLS[k].id = k;
