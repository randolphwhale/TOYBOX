// Hats, boots, charms and outfits that loot can give, each with what it does. `gives` says that as effects (play/effects.js), for every level;
// stats and mods are the RPG kit's own way of saying it. A charm is not worn: it works from the bag.
import { getCostume, allCostumes } from '../api.js';
import { asEffects } from './items.js';

// built-in wearables (original names). Outfits also come from every defineCostume record (see wearableFor()).
// wear: how it looks on Lad, a garment of the shared wardrobe (successor/models/wardrobe): [slot on his body, garment, colours]. Until a
// piece has a model of its own it borrows the nearest one there is. Charms are too small to see.
const W = (id, slot, label, wear, stats, mods, lvl = 1) => ({ id, slot, label, wear, stats, mods: mods || {}, lvl, gives: asEffects(stats, mods) });
export const WEARABLES = [
  // hats (10)
  W('hat_felt_cap', 'hat', 'Felt Cap', ['hat', 'cap', '#8a5a2e'], { grit: 1 }), W('hat_bucket_helm', 'hat', 'Bucket Helm', ['hat', 'helmet', ['#b9c2cf', '#8f9db5']], { grit: 3 }, { def: 1 }, 4),
  W('hat_reading_specs', 'hat', 'Reading Specs', ['face', 'roundglasses', '#4a3a2c'], { spark: 2, aim: 1 }), W('hat_pinwheel_beanie', 'hat', 'Pinwheel Beanie', ['hat', 'bobble', ['#ff5a4d', '#4d8dff', '#ffd23f', '#6cd24a']], { zip: 3 }, {}, 3),
  W('hat_lucky_bow', 'hat', 'Lucky Bow', ['neck', 'kerchief', '#ff7ab8'], { luck: 3 }), W('hat_brass_goggles', 'hat', 'Brass Goggles', ['face', 'roundglasses', '#c98a24'], { aim: 3 }, { crit: 0.02 }, 6),
  W('hat_crown_of_bottlecaps', 'hat', 'Bottlecap Crown', ['hat', 'pointy', '#ffd23f'], { luck: 4, might: 2 }, {}, 10), W('hat_storm_hood', 'hat', 'Storm Hood', ['hat', 'pointy', '#3a4d7c'], { spark: 4, zip: 2 }, {}, 12),
  W('hat_iron_pot', 'hat', 'Iron Pot', ['hat', 'helmet', ['#4b5262', '#2f3440']], { grit: 5 }, { def: 2 }, 15), W('hat_starlit_circlet', 'hat', 'Starlit Circlet', ['hat', 'plumehelmet', ['#e8eeff', '#8f7bff']], { spark: 6, luck: 2 }, {}, 20),
  // boots (8)
  W('boots_sandals', 'boots', 'Rope Sandals', ['shoes', 'boots', '#d9b26a'], { zip: 1 }), W('boots_galoshes', 'boots', 'Puddle Galoshes', ['shoes', 'boots', '#ffd23f'], { grit: 2 }, {}, 2),
  W('boots_sprinters', 'boots', 'Tin Sprinters', ['shoes', 'boots', '#b9c2cf'], { zip: 3 }, {}, 5), W('boots_stompers', 'boots', 'Stompers', ['shoes', 'boots', '#4a3a2c'], { might: 3 }, { move: 0.1 }, 6),
  W('boots_moss_slippers', 'boots', 'Moss Slippers', ['shoes', 'boots', '#6f9a3a'], { luck: 2, zip: 2 }, {}, 8), W('boots_cinder_treads', 'boots', 'Cinder Treads', ['shoes', 'boots', '#c8452e'], { grit: 3, might: 2 }, {}, 12),
  W('boots_feather_steps', 'boots', 'Feather Steps', ['shoes', 'boots', '#eaf4ff'], { zip: 5 }, { dodge: 0.03 }, 16), W('boots_quake_boots', 'boots', 'Quake Boots', ['shoes', 'boots', '#7a5a9a'], { might: 5, grit: 3 }, { move: 0.2 }, 22),
  // charms (12)
  W('charm_button', 'charm', 'Lucky Button', null, { luck: 1 }), W('charm_acorn', 'charm', 'Acorn Locket', null, { grit: 2 }),
  W('charm_marble', 'charm', 'Swirl Marble', null, { aim: 2 }), W('charm_thimble', 'charm', 'Brave Thimble', null, { might: 2 }),
  W('charm_firefly_jar', 'charm', 'Firefly Jar', null, { spark: 2 }, { mana: 0.1 }, 3), W('charm_wind_chime', 'charm', 'Wind Chime', null, { zip: 2 }, { cd: 0.04 }, 4),
  W('charm_piggy_bank', 'charm', 'Piggy Bank', null, {}, { sparks: 0.15 }, 5), W('charm_ink_feather', 'charm', 'Ink Feather', null, { spark: 3 }, { xp: 0.05 }, 7),
  W('charm_whetstone', 'charm', 'Pocket Whetstone', null, { might: 3 }, { crit: 0.02 }, 9), W('charm_sea_glass', 'charm', 'Sea Glass', null, { grit: 2, spark: 2 }, { regen: 0.25 }, 11),
  W('charm_clockwork_heart', 'charm', 'Clockwork Heart', null, { grit: 4 }, { hp: 10 }, 14), W('charm_comet_shard', 'charm', 'Comet Shard', null, { luck: 4, aim: 3 }, { critDmg: 0.15 }, 18),
];
export const WEARABLE = Object.fromEntries(WEARABLES.map((w) => [w.id, w]));

// the top that comes nearest to an old costume, in its own colour
const TOPS = [[/knight|guard|armou?r|paladin|soldier|robot|mech/i, 'breastplate'], [/wizard|witch|mage|monk|priest|sage|druid|ghost/i, 'robe'], [/pirate|captain|ranger|detective|explorer|doctor|scientist|cowboy|vampire/i, 'longcoat'], [/chef|baker|cook|farmer|gardener/i, 'smock'], [/pilot|racer|space|astro|star|diver/i, 'highcollar']];
const costumeTop = (c) => ['top', TOPS.find(([re]) => re.test(c.id + ' ' + c.label))?.[1] || 'cardigan', '#' + (c.colors.body >>> 0).toString(16).padStart(6, '0').slice(-6)];
// a costume record -> an outfit wearable
export function costumeWearable(id) {
  const c = getCostume(id); if (!c) return null;
  let h = 0; for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  const keys = ['might', 'aim', 'spark', 'grit', 'zip', 'luck']; const a = keys[h % 6], b = keys[(h >> 3) % 6];
  const stats = { [a]: 3 }; stats[b] = (stats[b] || 0) + 2; stats.grit = (stats.grit || 0) + 1;
  return { id: 'costume:' + id, slot: 'outfit', label: c.label, stats, mods: { def: 1 }, gives: asEffects(stats, { def: 1 }), lvl: 1 + (h % 12), costume: id, wear: costumeTop(c) };
}
export function wearableFor(id) { if (!id) return null; if (id.startsWith('costume:')) return costumeWearable(id.slice(8)); return WEARABLE[id] || null; }
export const allCostumeWearables = () => allCostumes().map((c) => costumeWearable(c.id)).filter(Boolean);
