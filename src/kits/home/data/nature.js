// W3-07 Home kit data: 64 fish, 64 bugs, 30 dig finds, 24 crops (all original; docs/design/cards_home_rpg.md 3.6-3.9).
// fish:  { id, name, fr, hab (water habitat), when (any|dawn|day|dusk|night), wx (any|rain|storm|snow|fog|clear), pat (fight pattern),
//          size 1..6 (shadow size), cm [min, max], value, rarity (common|uncommon|rare|legend), color, fact }
// bug:   { id, name, fr, cls (behaviour class), host (flower|grass|tree|rock|lamp|water|crop|sand|snow|any), when, wx, value, rarity, color, fact }
// find:  { id, name, group (fossil|relic|goods), set?, value, fact }
// crop:  { id, name, days, regrow (0 = no), sell, seed (price), yield [min,max], soil (any|sand|snow|water|shade|heat), color, special }
import { FISH_EXTRA, BUGS_EXTRA, onKitData } from '../../../systems/kitdata.js';
export const HABITATS = ['pond', 'river', 'sea', 'lake', 'bog', 'canal', 'ice', 'oasis', 'soup', 'ink', 'sky'];
export const HABITAT_LABEL = { pond: 'Pond', river: 'River', sea: 'Sea', lake: 'Lake', bog: 'Bog', canal: 'Canal', ice: 'Ice hole', oasis: 'Oasis', soup: 'Soup pot', ink: 'Ink pool', sky: 'Sky pool' };
export const TIMES = ['any', 'dawn', 'day', 'dusk', 'night'];
export const WEATHERS = ['any', 'clear', 'rain', 'storm', 'snow', 'fog'];
export const PATTERNS = { tugger: 'Tugger', dasher: 'Dasher', diver: 'Diver', leaper: 'Leaper', zigzag: 'Zigzag', anchor: 'Anchor' };
export const RARITY = ['common', 'uncommon', 'rare', 'legend'];
export const RARITY_LABEL = { common: 'Common', uncommon: 'Uncommon', rare: 'Rare', legend: 'Legendary' };
const rarityOf = (v) => (v >= 400 ? 'legend' : v >= 120 ? 'rare' : v >= 40 ? 'uncommon' : 'common');
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');

// [name, fr, hab, when, wx, pattern, size, value, color, fact]
const FISH_SRC = [
  ['Dapple Minnow', 'meadow', 'pond', 'any', 'any', 'tugger', 1, 8, 0xc8b890, 'Swims in shy little schools under lily pads.'],
  ['Clover Carp', 'meadow', 'pond', 'day', 'any', 'tugger', 3, 25, 0x7ab85a, 'Its scales have a faint four-leaf pattern.'],
  ['Honey Trout', 'meadow', 'river', 'dawn', 'any', 'dasher', 3, 60, 0xe8b040, 'Glows golden in the first light of morning.'],
  ['Old Mossback', 'meadow', 'pond', 'any', 'rain', 'anchor', 6, 400, 0x5a7a4a, 'A pond legend with a garden growing on its back.'],
  ['Comet Guppy', 'star', 'sky', 'any', 'any', 'zigzag', 1, 15, 0x9ae8ff, 'Leaves a tiny sparkling trail as it darts.'],
  ['Rivet Ray', 'star', 'lake', 'any', 'any', 'diver', 4, 90, 0x8fa0b8, 'Its wings are dotted like riveted hull plates.'],
  ['Nebula Eel', 'star', 'sky', 'night', 'any', 'dasher', 4, 120, 0x8a5ad8, 'Swirls of purple and pink drift along its body.'],
  ['Void Angler', 'star', 'sky', 'night', 'clear', 'anchor', 6, 600, 0x2a2a4a, 'Its lure looks exactly like a distant star.'],
  ['Moat Perch', 'realm', 'pond', 'day', 'any', 'tugger', 2, 15, 0x8a9a6a, 'Common in castle moats; bold and hungry.'],
  ['Cinder Koi', 'realm', 'pond', 'any', 'clear', 'leaper', 3, 90, 0xe85a2a, 'Warm to the touch, even fresh from the water.'],
  ['Knightfish', 'realm', 'river', 'dusk', 'any', 'dasher', 4, 150, 0xb8c0cc, 'Armoured scales and a fin like a helmet plume.'],
  ['Wyrmling Pike', 'realm', 'lake', 'night', 'any', 'anchor', 6, 500, 0x4a6a3a, 'Some say it hatched from an egg, not spawn.'],
  ['Bilge Sprat', 'tide', 'sea', 'any', 'any', 'tugger', 1, 6, 0xa8b8c8, 'Found everywhere ships go. Everywhere.'],
  ['Parrot Wrasse', 'tide', 'sea', 'day', 'clear', 'zigzag', 2, 40, 0x3ac8a8, 'Chatters with clicks when it is caught.'],
  ['Doubloon Flounder', 'tide', 'sea', 'any', 'any', 'diver', 3, 110, 0xe8c040, 'Lies flat on the sea floor like a dropped coin.'],
  ['Krakenlet', 'tide', 'sea', 'any', 'storm', 'anchor', 6, 800, 0xc84a6a, 'Small for a kraken. Enormous for a fish.'],
  ['Rust Chub', 'gulch', 'river', 'any', 'any', 'tugger', 2, 12, 0xb86a3a, 'Copper-coloured and very fond of old rails.'],
  ['Canyon Catfish', 'gulch', 'river', 'dusk', 'any', 'diver', 4, 80, 0x7a5a3a, 'Its whiskers can taste the river a mile away.'],
  ['Brass Gar', 'gulch', 'lake', 'day', 'any', 'dasher', 4, 140, 0xd8a040, 'Gleams like polished brass in the sun.'],
  ['Steamwhistle Sturgeon', 'gulch', 'lake', 'day', 'clear', 'anchor', 6, 450, 0x6a6a72, 'Lets out a whistle of bubbles when hooked.'],
  ['Wisp Tetra', 'gloom', 'bog', 'night', 'any', 'zigzag', 1, 20, 0xc8a0ff, 'Glows faintly, like a lantern far away.'],
  ['Pumpkinseed', 'gloom', 'bog', 'dusk', 'any', 'tugger', 2, 35, 0xe88a2a, 'Round, orange and suspiciously seasonal.'],
  ['Lantern Loach', 'gloom', 'bog', 'night', 'any', 'diver', 3, 95, 0xffd27a, 'Carries a tiny light on a stalk above its head.'],
  ['The Pale Gulper', 'gloom', 'bog', 'night', 'fog', 'anchor', 5, 550, 0xd8d8e8, 'Only rises on foggy nights. Mouth like a cave.'],
  ['Fossil Fry', 'fern', 'river', 'any', 'any', 'tugger', 1, 10, 0xa89a7a, 'Unchanged since the age of giant ferns.'],
  ['Vine Snapper', 'fern', 'river', 'day', 'any', 'leaper', 3, 70, 0x4aa84a, 'Leaps to snatch bugs off overhanging vines.'],
  ['Thunder Lungfish', 'fern', 'river', 'any', 'storm', 'dasher', 5, 220, 0x5a6a8a, 'Breathes air and loves a good storm.'],
  ['Magma Coelacanth', 'fern', 'lake', 'any', 'any', 'anchor', 6, 700, 0xc8402a, 'Lives in hot springs older than the hills.'],
  ['Pixel Tetra', 'volt', 'canal', 'night', 'any', 'zigzag', 1, 18, 0x5af0ff, 'Its stripes look like a row of lit pixels.'],
  ['Neon Betta', 'volt', 'canal', 'night', 'any', 'dasher', 2, 55, 0xff3fbf, 'Fins like a flowing neon sign.'],
  ['Cable Eel', 'volt', 'canal', 'any', 'rain', 'leaper', 4, 160, 0x3a3a4a, 'Coils like a cable and gives a tiny tingle.'],
  ['Chrome Marlin', 'volt', 'lake', 'night', 'any', 'dasher', 6, 650, 0xd8dce8, 'So shiny you can see your face in its side.'],
  ['Relay Roach', 'champ', 'pond', 'any', 'any', 'dasher', 2, 14, 0x8a9a8a, 'Swims laps of the pond, never resting.'],
  ['Hoop Bass', 'champ', 'pond', 'day', 'any', 'leaper', 3, 65, 0xff8a2a, 'Jumps clean through floating rings.'],
  ['Medal Mackerel', 'champ', 'pond', 'any', 'clear', 'zigzag', 3, 100, 0xe8c040, 'Has a round golden mark like a medal.'],
  ['Trophy Tuna', 'champ', 'lake', 'day', 'any', 'anchor', 6, 500, 0x3a5aa8, 'The catch every angler wants on the wall.'],
  ['Noodle Eel', 'crumb', 'soup', 'any', 'any', 'zigzag', 2, 22, 0xf2d898, 'Long, wiggly and smells faintly of broth.'],
  ['Crouton Cod', 'crumb', 'soup', 'day', 'any', 'tugger', 3, 45, 0xd8a050, 'Crunchy scales, soft heart.'],
  ['Jelly Jumper', 'crumb', 'soup', 'any', 'any', 'leaper', 2, 85, 0xff6a8a, 'Wobbles every time it lands.'],
  ['Stockpot Leviathan', 'crumb', 'soup', 'any', 'rain', 'anchor', 6, 600, 0xa86a3a, 'Bigger than the pot it lives in, somehow.'],
  ['Ice Smelt', 'frost', 'ice', 'any', 'any', 'tugger', 1, 12, 0xd8f0ff, 'Nearly see-through; smells of cucumber.'],
  ['Fiddle Flounder', 'frost', 'lake', 'day', 'any', 'diver', 3, 75, 0xa8b8c8, 'Shaped a little like a fiddle body.'],
  ['Aurora Char', 'frost', 'ice', 'night', 'clear', 'dasher', 3, 130, 0x5ad8a8, 'Its colours shift like northern lights.'],
  ['Glacier Grandpa', 'frost', 'ice', 'any', 'snow', 'anchor', 6, 520, 0x9ab8d8, 'Frosty whiskers and a slow, wise stare.'],
  ['Origami Koi', 'fold', 'ink', 'day', 'any', 'tugger', 2, 30, 0xff8a7a, 'Creased fins that unfold in the water.'],
  ['Papercut Piranha', 'fold', 'ink', 'any', 'any', 'dasher', 2, 60, 0xf8f4ec, 'Sharp edges. Handle with care.'],
  ['Inkblot Squid', 'fold', 'ink', 'night', 'any', 'diver', 4, 140, 0x2a2a3a, 'Every blot it leaves is a different picture.'],
  ['Foldwing Flier', 'fold', 'ink', 'dawn', 'any', 'leaper', 5, 480, 0x7ab8d8, 'Glides out of the water on paper wings.'],
  ['Sand Skipper', 'dune', 'oasis', 'day', 'clear', 'leaper', 1, 16, 0xe8c890, 'Skips over the water like a flat stone.'],
  ['Scarab Carp', 'dune', 'oasis', 'any', 'any', 'tugger', 3, 50, 0x3a8a8a, 'Shimmers blue-green like a beetle shell.'],
  ['Mirage Ray', 'dune', 'oasis', 'day', 'clear', 'zigzag', 4, 170, 0xf2e8c8, 'Sometimes there are two. Sometimes neither.'],
  ['Sphinx Sturgeon', 'dune', 'lake', 'night', 'any', 'anchor', 6, 620, 0xc8a050, 'It is said to ask anglers a riddle.'],
  ['Gutter Guppy', 'stomp', 'canal', 'any', 'rain', 'tugger', 1, 8, 0x8a9aa8, 'Appears in puddles after every shower.'],
  ['Hydrant Trout', 'stomp', 'river', 'day', 'any', 'leaper', 3, 60, 0xe84a4a, 'Bright red and full of pressure.'],
  ['Sewer Gar', 'stomp', 'canal', 'any', 'any', 'diver', 5, 240, 0x5a6a4a, 'Toothy, tough and secretly a softie.'],
  ['Harbour Titan', 'stomp', 'sea', 'any', 'any', 'anchor', 6, 750, 0x4a5a6a, 'As long as a city bus, give or take.'],
  ['Prize Goldfish', 'carni', 'pond', 'any', 'any', 'tugger', 1, 10, 0xff9a2a, 'Won at a fair long ago and set free.'],
  ['Candyfloss Puffer', 'carni', 'pond', 'dusk', 'any', 'zigzag', 2, 70, 0xffb8d8, 'Puffs up pink and fluffy when startled.'],
  ['Clockwork Carp', 'carni', 'pond', 'any', 'any', 'dasher', 3, 120, 0xd8a040, 'You can hear it ticking underwater.'],
  ['Ringmaster Ray', 'carni', 'lake', 'dusk', 'clear', 'leaper', 5, 520, 0xe83a5a, 'Leaps through the air as if bowing to a crowd.'],
  ['Mist Minnow', 'cloud', 'sky', 'any', 'any', 'tugger', 1, 14, 0xe8f4ff, 'Made, as far as anyone can tell, of mist.'],
  ['Kite Fish', 'cloud', 'sky', 'day', 'clear', 'leaper', 3, 90, 0xff6a6a, 'Its tail streams out like a kite string.'],
  ['Thunderhead Tuna', 'cloud', 'sky', 'any', 'storm', 'dasher', 5, 300, 0x5a6a8a, 'Rides storm clouds; crackles when it bites.'],
  ['Sky Whale Calf', 'cloud', 'sky', 'dawn', 'any', 'anchor', 6, 900, 0x8ab8ff, 'A baby, apparently. Its mother is a cloud bank.'],
];
const CM = [[0, 0], [4, 9], [10, 22], [20, 45], [38, 80], [70, 140], [120, 320]];
export const FISH = FISH_SRC.map(([name, fr, hab, when, wx, pat, size, value, color, fact]) => ({ id: 'fish_' + slug(name), name, fr, hab, when, wx, pat, size, cm: CM[size], value, rarity: rarityOf(value), color, fact, kind: 'fish' }));

// bugs: [name, fr, cls, host, when, wx, value, color, fact]
const BUG_SRC = [
  ['Buttercup Flit', 'meadow', 'flutter', 'flower', 'day', 'any', 10, 0xffe03a, 'Never lands on the same flower twice.'],
  ['Clover Hopper', 'meadow', 'hopper', 'grass', 'any', 'any', 15, 0x6ac84a, 'Can jump forty times its own length.'],
  ['Bumblebob', 'meadow', 'rider', 'crop', 'day', 'clear', 40, 0xffc83a, 'Bobs along on crops, humming a little tune.'],
  ['Emperor Dewwing', 'meadow', 'flutter', 'flower', 'dawn', 'rain', 350, 0x5ab8e8, 'Its wings hold drops of dew like jewels.'],
  ['Rivet Mite', 'star', 'skitter', 'rock', 'any', 'any', 15, 0x8fa0b8, 'Nibbles on loose bolts. Mostly harmless.'],
  ['Static Moth', 'star', 'glow', 'lamp', 'night', 'any', 45, 0x9ae8ff, 'Crackles faintly when it flutters past.'],
  ['Orbit Beetle', 'star', 'flutter', 'any', 'any', 'clear', 110, 0x3a5aa8, 'Flies in perfect little circles.'],
  ['Starlight Mantis', 'star', 'lurker', 'tree', 'night', 'clear', 500, 0xc8e8ff, 'Sits so still it is mistaken for a constellation.'],
  ['Tapestry Moth', 'realm', 'lurker', 'tree', 'any', 'any', 20, 0xa83a3a, 'Its wings look woven, thread by thread.'],
  ['Ember Ant', 'realm', 'skitter', 'rock', 'day', 'clear', 30, 0xe85a2a, 'Marches in lines near any warm fire.'],
  ['Squire Beetle', 'realm', 'burrower', 'rock', 'any', 'any', 90, 0x6a6a72, 'Hides under stones until a hero lifts them.'],
  ['Dragonfly Regent', 'realm', 'flutter', 'water', 'dusk', 'any', 420, 0x3aa86a, 'Rules the moat at sunset, wings blazing.'],
  ['Deck Louse', 'tide', 'skitter', 'sand', 'any', 'any', 8, 0x8a7a6a, 'Scuttles between planks and pebbles.'],
  ['Hermit Hopper', 'tide', 'hopper', 'sand', 'day', 'any', 35, 0xe8a070, 'Carries a tiny shell like a backpack.'],
  ['Rigging Spider', 'tide', 'lurker', 'tree', 'any', 'any', 100, 0x5a5a4a, 'Spins webs that look like little nets.'],
  ['Pearl Skimmer', 'tide', 'flutter', 'water', 'dawn', 'clear', 450, 0xf2f2f8, 'Skims the waves at dawn, white as a pearl.'],
  ['Cog Cricket', 'gulch', 'hopper', 'grass', 'any', 'any', 18, 0xb8923a, 'Chirps in a rhythm like turning gears.'],
  ['Dust Devil Gnat', 'gulch', 'swarm', 'sand', 'day', 'clear', 40, 0xd8b880, 'Travels in little whirling clouds.'],
  ['Copper Scarab', 'gulch', 'burrower', 'rock', 'any', 'any', 120, 0xc87a3a, 'Polished by the sand into a perfect shine.'],
  ['Sunset Cicada', 'gulch', 'lurker', 'tree', 'dusk', 'clear', 380, 0xe8783a, 'Sings only while the sun goes down.'],
  ['Candle Moth', 'gloom', 'glow', 'lamp', 'night', 'any', 22, 0xffd27a, 'Drawn to candles, but never singed.'],
  ['Grave Grub', 'gloom', 'burrower', 'rock', 'night', 'any', 30, 0xe8e0c8, 'Wriggles out of freshly dug soil.'],
  ['Pumpkin Weevil', 'gloom', 'rider', 'crop', 'dusk', 'any', 85, 0xe88a2a, 'Lives inside pumpkins and wears one as a hat.'],
  ['Ghostwing', 'gloom', 'flutter', 'any', 'night', 'fog', 520, 0xe8e8ff, 'Passes straight through nets. Almost.'],
  ['Fern Aphid', 'fern', 'rider', 'crop', 'any', 'any', 12, 0x8ad85a, 'Tiny, green and very fond of leaves.'],
  ['Amber Wasp', 'fern', 'swarm', 'tree', 'day', 'any', 60, 0xe8a030, 'Builds nests that harden into amber.'],
  ['Raptor Mantis', 'fern', 'lurker', 'grass', 'day', 'any', 150, 0x5a8a3a, 'Hunts other bugs with lightning strikes.'],
  ['Thunder Atlas Moth', 'fern', 'glow', 'lamp', 'night', 'storm', 600, 0xc8a050, 'The size of a dinner plate. Loves lightning.'],
  ['Glitch Fly', 'volt', 'flutter', 'lamp', 'night', 'any', 25, 0x5af0ff, 'Blinks from place to place in little hops.'],
  ['Circuit Roach', 'volt', 'skitter', 'rock', 'night', 'any', 30, 0x3a4a3a, 'Its back looks like a tiny circuit board.'],
  ['Neon Firefly', 'volt', 'glow', 'lamp', 'night', 'any', 95, 0xff3fbf, 'Glows pink, blue or green depending on mood.'],
  ['Chrome Stag', 'volt', 'lurker', 'tree', 'night', 'clear', 480, 0xd8dce8, 'Mirror-bright antlers; a collector\'s dream.'],
  ['Turf Hopper', 'champ', 'hopper', 'grass', 'day', 'any', 12, 0x4ac86a, 'Bounds across pitches with great energy.'],
  ['Whistle Cicada', 'champ', 'lurker', 'tree', 'day', 'clear', 50, 0xc8c8a8, 'Its call sounds exactly like a referee.'],
  ['Baton Bug', 'champ', 'skitter', 'grass', 'any', 'any', 110, 0xe8483a, 'Runs laps and hands off to its friends.'],
  ['Golden Laurel Beetle', 'champ', 'rider', 'any', 'day', 'clear', 400, 0xe8c040, 'Sits on winners and nobody else.'],
  ['Sugar Ant', 'crumb', 'skitter', 'any', 'day', 'any', 8, 0xf8f0e0, 'Can carry a sugar cube ten times its size.'],
  ['Fruit Fly', 'crumb', 'swarm', 'crop', 'any', 'any', 20, 0xc85a3a, 'Appears from nowhere near ripe fruit.'],
  ['Butter-fly', 'crumb', 'flutter', 'flower', 'day', 'clear', 90, 0xfff0a0, 'Leaves a faint buttery smell behind.'],
  ['Royal Jelly Bee', 'crumb', 'rider', 'flower', 'day', 'clear', 430, 0xffd23f, 'Wears a tiny crown of crystallised honey.'],
  ['Snow Flea', 'frost', 'hopper', 'snow', 'any', 'snow', 14, 0x3a3a4a, 'Dark specks that hop across fresh snow.'],
  ['Frost Midge', 'frost', 'swarm', 'snow', 'any', 'snow', 35, 0xd8f0ff, 'Glitters in the air like falling frost.'],
  ['Icicle Stick-bug', 'frost', 'lurker', 'tree', 'any', 'any', 120, 0xb8d8f0, 'Hangs from eaves pretending to be an icicle.'],
  ['Aurora Lacewing', 'frost', 'glow', 'lamp', 'night', 'clear', 560, 0x5ad8a8, 'Its wings shimmer with every colour of the sky.'],
  ['Paper Mite', 'fold', 'skitter', 'any', 'any', 'any', 10, 0xf2ece0, 'Eats one letter from every book it finds.'],
  ['Ink Skater', 'fold', 'skitter', 'water', 'any', 'any', 45, 0x2a2a3a, 'Walks on water, leaving inky footprints.'],
  ['Confetti Moth', 'fold', 'flutter', 'flower', 'day', 'any', 130, 0xff8a7a, 'Bursts into decoy scraps when startled.'],
  ['Folded Emperor', 'fold', 'lurker', 'tree', 'any', 'any', 500, 0xe8483a, 'Looks like a paper crane until it moves.'],
  ['Sand Flea', 'dune', 'hopper', 'sand', 'any', 'any', 12, 0xd8c090, 'Bounces across hot dunes on tiny legs.'],
  ['Sun Scarab', 'dune', 'skitter', 'sand', 'day', 'clear', 70, 0x3a8a8a, 'Rolls a ball of sand toward the light.'],
  ['Mirage Dragonfly', 'dune', 'flutter', 'water', 'day', 'clear', 160, 0x5ab8e8, 'Flies beside a twin that is not really there.'],
  ['Tomb Jewel', 'dune', 'burrower', 'rock', 'night', 'any', 540, 0x3ac8a8, 'Gleams green deep inside old urns and stones.'],
  ['Pavement Ant', 'stomp', 'skitter', 'rock', 'any', 'any', 8, 0x3a3a3a, 'Knows every crack in the pavement by name.'],
  ['Taxi Wasp', 'stomp', 'swarm', 'any', 'day', 'any', 30, 0xffd23f, 'Yellow, quick and always in a hurry.'],
  ['Skyscraper Spider', 'stomp', 'lurker', 'tree', 'any', 'any', 105, 0x5a5a6a, 'Builds webs between the tallest things around.'],
  ['Kaiju Moth', 'stomp', 'flutter', 'lamp', 'night', 'any', 620, 0xc8a060, 'Enormous. Gentle. Loves lamp posts.'],
  ['Popcorn Weevil', 'carni', 'hopper', 'grass', 'any', 'any', 16, 0xfff4c8, 'Pops into the air when startled.'],
  ['Ticket Moth', 'carni', 'flutter', 'flower', 'day', 'any', 40, 0xe8483a, 'Its wings are stamped like fairground tickets.'],
  ['Clockwork Ladybird', 'carni', 'skitter', 'any', 'any', 'any', 140, 0xe83a3a, 'Has a tiny wind-up key on its back.'],
  ['Spotlight Beetle', 'carni', 'glow', 'lamp', 'dusk', 'any', 460, 0xfff0a0, 'Shines a little beam wherever it looks.'],
  ['Breeze Gnat', 'cloud', 'swarm', 'any', 'any', 'clear', 18, 0xe8f4ff, 'Drifts in clouds on the slightest breeze.'],
  ['Kite Hopper', 'cloud', 'hopper', 'grass', 'day', 'any', 55, 0xff6a6a, 'Uses its wings like a kite to hop far.'],
  ['Cumulus Caterpillar', 'cloud', 'rider', 'any', 'any', 'any', 125, 0xffffff, 'Fluffy as a cloud and twice as soft.'],
  ['Zephyr Swallowtail', 'cloud', 'flutter', 'flower', 'any', 'clear', 580, 0x8ab8ff, 'Rides the gusts high over rooftops.'],
];
export const BUGS = BUG_SRC.map(([name, fr, cls, host, when, wx, value, color, fact]) => ({ id: 'bug_' + slug(name), name, fr, cls, host, when, wx, value, rarity: rarityOf(value), color, fact, kind: 'bug' }));
export const BUG_CLASSES = { flutter: 'Flutter', hopper: 'Hopper', skitter: 'Skitter', lurker: 'Lurker', burrower: 'Burrower', glow: 'Glow', swarm: 'Swarm', rider: 'Rider' };
export const BUG_HOSTS = ['flower', 'grass', 'tree', 'rock', 'lamp', 'water', 'crop', 'sand', 'snow'];
export const BUG_HOST_LABEL = { flower: 'Flower patch', grass: 'Long grass', tree: 'Tree stump', rock: 'Rocks', lamp: 'Lamp', water: 'Reeds by water', crop: 'Crop row', sand: 'Sandy patch', snow: 'Snowdrift' };

// dig finds (30): 5 skeletons x 4 pieces, 6 relics, 4 buried goods
const SKELETONS = [['Thunderjaw', ['Skull', 'Ribs', 'Tail', 'Claw']], ['Fernback', ['Plates', 'Spine', 'Leg', 'Skull']], ['Skywhisk', ['Wing', 'Beak', 'Crest', 'Talon']],
  ['Deepfin', ['Jaw', 'Flipper', 'Vertebrae', 'Paddle Tail']], ['Burrowbeast', ['Tusk', 'Skull', 'Paw', 'Shell']]];
export const FINDS = [];
SKELETONS.forEach(([sk, parts], i) => parts.forEach((p, j) => FINDS.push({ id: 'find_' + slug(sk + ' ' + p), name: `${sk} ${p}`, group: 'fossil', set: slug(sk), setName: sk, value: 120 + i * 40 + j * 20, kind: 'find',
  fact: `Part of the ${sk} skeleton (${j + 1} of 4). Donate all four to see it stand again.` })));
for (const [name, value, fact] of [['Cracked Crown', 300, 'Worn by a forgotten toy king.'], ['Sun Dial Shard', 180, 'Still casts a shadow at noon.'], ['Tin Soldier Captain', 220, 'Stands to attention, even buried.'],
  ['Mossy Music Box', 260, 'Wind it and it plays a lost village tune.'], ['Painted Urn', 240, 'Painted with fish nobody has ever seen.'], ['Lost Compass', 200, 'Points not north, but toward something you have not found.']])
  FINDS.push({ id: 'find_' + slug(name), name, group: 'relic', value, fact, kind: 'find' });
for (const [name, value, fact] of [['Spark Pouch', 0, 'Full of sparks! Opened on the spot.'], ['Gem Geode', 350, 'Crack it open for a sparkle.'], ['Old Card Tin', 150, 'Holds a few faded picture cards.'], ['Time Capsule', 100, 'A villager buried it years ago.']])
  FINDS.push({ id: 'find_' + slug(name), name, group: 'goods', value, fact, kind: 'find' });
export const SKELETON_SETS = SKELETONS.map(([sk, parts]) => ({ id: slug(sk), name: sk, pieces: parts.map((p) => 'find_' + slug(sk + ' ' + p)) }));

// crops (24): [name, days, regrow, sell, seedPrice, yield, soil, color, special]
const CROP_SRC = [
  ['Turnip', 2, 0, 20, 8, [1, 1], 'any', 0xf2f2f8, 'Starter crop: quick and reliable'], ['Carrot', 3, 0, 35, 14, [1, 2], 'any', 0xff8a2a, 'Mounts love them'],
  ['Potato', 4, 0, 45, 18, [2, 4], 'any', 0xc8a060, 'Yields two to four'], ['Tomato', 5, 2, 30, 24, [2, 3], 'any', 0xe83a3a, 'Regrows every two days'],
  ['Pumpkin', 7, 0, 150, 50, [1, 1], 'any', 0xff9a2a, 'One in eight grows giant'], ['Strawberry', 4, 2, 28, 22, [2, 3], 'any', 0xff3a5a, 'Sweet pal treat; regrows'],
  ['Pepper', 5, 3, 40, 26, [1, 3], 'any', 0xe8482a, 'Spicy pal treat; regrows'], ['Wheat', 3, 0, 15, 6, [2, 3], 'any', 0xe8c870, 'Ground into flour'],
  ['Corn', 6, 3, 45, 30, [1, 2], 'any', 0xffd23f, 'Tall stalks; regrows'], ['Sunflower', 5, 0, 60, 24, [1, 1], 'any', 0xffc83a, 'Turns to face the sun'],
  ['Beanstalk Bean', 8, 0, 120, 60, [1, 1], 'any', 0x5ac85a, 'Grows a huge climbable vine'], ['Bounce Melon', 6, 0, 90, 40, [1, 1], 'any', 0x6ad86a, 'Ripe melons are bounce pads'],
  ['Glowcap Mushroom', 3, 1, 25, 18, [1, 2], 'shade', 0xc8a0ff, 'Glows at night; regrows daily'], ['Frostberry', 5, 3, 55, 30, [2, 3], 'snow', 0x8ad8ff, 'Only grows on snow'],
  ['Ember Chilli', 6, 3, 70, 36, [1, 3], 'heat', 0xff4a1a, 'Only grows near heat'], ['Brine Kelp', 4, 2, 30, 16, [2, 3], 'water', 0x3a8a5a, 'Planted under water'],
  ['Cactus Pear', 6, 4, 65, 30, [1, 2], 'sand', 0xff6a9a, 'Sand only; never needs water'], ['Cotton Puff', 5, 0, 40, 20, [1, 2], 'any', 0xf8f8ff, 'Gives soft cloth'],
  ['Spark Root', 7, 0, 120, 55, [1, 1], 'any', 0xffe03a, 'Crackles with energy'], ['Honey Clover', 2, 0, 10, 4, [1, 2], 'any', 0x8ad85a, 'Helps neighbouring crops grow'],
  ['Apple Tree', 10, 3, 35, 120, [3, 3], 'any', 0xe8383a, 'A fruit tree: shake for apples'], ['Plum Tree', 10, 3, 35, 120, [3, 3], 'any', 0x8a3aa8, 'A fruit tree: shake for plums'],
  ['Peach Tree', 10, 3, 35, 120, [3, 3], 'any', 0xffb08a, 'A fruit tree: shake for peaches'], ['Moonflower', 6, 0, 200, 80, [1, 1], 'any', 0xe8e8ff, 'Opens only at night: the best gift'],
];
export const CROPS = CROP_SRC.map(([name, days, regrow, sell, seed, yld, soil, color, special]) => ({ id: 'crop_' + slug(name), seedId: 'seed_' + slug(name), name, days, regrow, sell, seed, yield: yld, soil, color, special, kind: 'crop', tree: /Tree$/.test(name) }));

export const ALL_CATCH = [...FISH, ...BUGS, ...FINDS];
// Count the base collection before optional packs register their catches.
// A pouch opens on discovery and never enters the bag.
export const SPARK_POUCH='find_spark_pouch';
export const EXHIBIT_FINDS=FINDS.filter(f=>f.id!==SPARK_POUCH);
export const BASE_MUSEUM_TOTAL=FISH.length+BUGS.length+EXHIBIT_FINDS.length;
const BY_ID = new Map([...FISH, ...BUGS, ...FINDS, ...CROPS].map((x) => [x.id, x]));
for (const c of CROPS) BY_ID.set(c.seedId, { ...c, id: c.seedId, name: c.name + (c.tree ? ' Sapling' : ' Seeds'), kind: 'seed', value: Math.round(c.seed / 2) });
export const itemInfo = (id) => BY_ID.get(id) || null;
// W4-INT: franchise fish / bugs (defineFish / defineBug, src/systems/kitdata.js) join FISH / BUGS / ALL_CATCH in place, now and
// whenever a franchise chunk registers more, so every module holding these arrays sees them.
function addCatch(x) {
  if (!x?.id || BY_ID.has(x.id)) return;
  (x.kind === 'bug' ? BUGS : FISH).push(x); ALL_CATCH.push(x); BY_ID.set(x.id, x);
}
for (const x of [...FISH_EXTRA, ...BUGS_EXTRA]) addCatch(x);
onKitData((kind, x) => { if (kind === 'fish' || kind === 'bug') addCatch(x); });
export const sellValue = (id) => { const x = BY_ID.get(id); return x ? (x.kind === 'crop' ? x.sell : x.value || 0) : 0; };
export const FRANCHISE_OF = (x) => x?.fr || 'meadow';

// availability: a catch is about now when time and weather match
export function timeMatches(when, phase) { return when === 'any' || when === phase; }
export function weatherMatches(wx, kind) { if (wx === 'any') return true; if (wx === 'clear') return kind === 'clear' || kind === 'wind' || !kind; if (wx === 'rain') return kind === 'rain' || kind === 'storm'; return wx === kind; }
// junk from fishing (with a use)
export const JUNK = [
  { id: 'junk_boot', name: 'Old Boot', value: 5, fact: 'Somebody is walking around with one cold foot.' },
  { id: 'junk_can', name: 'Tin Can', value: 4, fact: 'Recyclable, and a bit rusty.' },
  { id: 'junk_driftwood', name: 'Driftwood', value: 6, fact: 'Smooth and grey from a long trip.' },
  { id: 'junk_bottle', name: 'Message in a Bottle', value: 60, fact: 'The message says: "Keep fishing. Love, a friend".' },
];
for (const j of JUNK) BY_ID.set(j.id, { ...j, kind: 'junk' });
// extra goods the kit hands out (daily furniture gifts, cooking)
export const GOODS = [
  { id: 'good_honey', name: 'Jar of Honey', value: 60, fact: 'From your own beehive.' },
  { id: 'good_cake', name: 'Slice of Cake', value: 30, fact: 'Eat it for a heart, or sell it.' },
  { id: 'good_toast', name: 'Hot Toast', value: 12, fact: 'Golden and buttery.' },
  { id: 'good_meal', name: 'Cosy Meal', value: 120, fact: 'A hearty dish you cooked yourself.' },
  { id: 'good_tonic', name: 'Bubbling Tonic', value: 140, fact: 'Brewed in a cauldron. Fizzy.' },
  { id: 'good_wish', name: 'Wishing Coin', value: 80, fact: 'Tossed in a well; came back shinier.' },
  { id: 'good_clay', name: 'Clay', value: 8, fact: 'Dug from soft ground.' },
  { id: 'good_worm', name: 'Wriggly Worm', value: 3, fact: 'Fish love these. Used as bait automatically.' },
  { id: 'good_cider', name: 'Apple Cider', value: 100, fact: 'Press two apples. Sip it to restore up to two hearts.' },
  { id: 'good_ice', name: 'Fruit Ice', value: 66, fact: 'Made at a shaved ice cart. Restores one heart.' },
  { id: 'good_cloth', name: 'Soft Cloth', value: 25, fact: 'Spun from cotton puffs.' },
];
for (const j of GOODS) BY_ID.set(j.id, { ...j, kind: 'good' });
