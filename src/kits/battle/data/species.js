// 180 original pet species (docs/design/battle.md section 10): 16 franchises x 11 (branched line A of 5, lines B and C of 2,
// a solo and an apex) plus 4 mythic Keepers. Stats come from the archetype spread x line scale with a small per-species tilt.
// Row: [name, model part id, line, 'Type/Type', archetype, 'Ability / Ability', almanac entry]
import { slug } from './moves.js';
import { ARCHETYPES, LINE } from './archetypes.js';

export const FRANCHISE_TYPE = { meadow: 'bloom', star: 'astral', realm: 'ember', tide: 'brine', gulch: 'gear', gloom: 'gloam', fern: 'primal', volt: 'spark',
  champ: 'grit', crumb: 'sugar', frost: 'frost', fold: 'paper', dune: 'sand', stomp: 'titan', carni: 'trick', cloud: 'gale' };
export const FIELD_SKILL = { meadow: 'fetch', star: 'carry', realm: 'light', tide: 'ferry', gulch: 'dig', gloom: 'light', fern: 'smash', volt: 'zap',
  champ: 'fetch', crumb: 'carry', frost: 'dig', fold: 'gust', dune: 'dig', stomp: 'smash', carni: 'fetch', cloud: 'gust' };

const R = {
  meadow: [
    ['Tumblet', 'enemy_walker', 'A0', 'Bloom', 'Allround', 'Home Turf / Shake It Off', 'Rolls downhill on purpose and sprouts clover wherever it stops.'],
    ['Emberoll', 'enemy_walker', 'F1', 'Bloom/Ember', 'Striker', 'Home Turf / Hot Shell', 'Its leaves crackle like kindling when it is excited.'],
    ['Blazeroll', 'enemy_walker', 'F2', 'Bloom/Ember', 'Striker', 'Sunspot / Hot Shell', 'Leaves a trail of warm ash rings that bloom after rain.'],
    ['Budroll', 'enemy_walker', 'G1', 'Bloom/Sugar', 'Support', 'Caretaker / Shake It Off', 'Hums softly to wilted plants until they stand up again.'],
    ['Bloomroll', 'enemy_walker', 'G2', 'Bloom/Sugar', 'Support', 'Caretaker / Groundskeeper', 'Wears a crown of petals that smells of honey and cut grass.'],
    ['Digby', 'enemy_mole', 'B0', 'Bloom/Sand', 'Bruiser', 'Tidy Paws / Coin Nose', 'Keeps its burrows spotless and hoards shiny pebbles.'],
    ['Moundlord', 'enemy_golem', 'B1', 'Bloom/Sand', 'Wall', 'Thick Hide / Stubborn', 'A walking hill; birds nest in the moss on its shoulders.'],
    ['Flitwing', 'enemy_flyer', 'C0', 'Bloom/Gale', 'Caster', 'Hoverer / Momentum', 'Rides the first warm breeze of morning to scatter seeds.'],
    ['Nimbloom', 'enemy_cloud', 'C1', 'Bloom/Gale', 'Cannon', 'Squall Caller / Weather Sponge', 'A drifting raincloud that waters gardens it likes.'],
    ['Chestnip', 'enemy_mimic', 'S', 'Bloom/Trick', 'Trickster', 'Decoy Skin / Magpie', 'Pretends to be a picnic hamper and nibbles the sandwiches.'],
    ['Old Thornback', 'enemy_boss', 'X', 'Bloom/Primal', 'Tank', 'Bristles / Root Drink', 'The oldest thing in the meadow. Its roots reach the river.'],
  ],
  star: [
    ['Cometpup', 'star_comet_pup', 'A0', 'Astral', 'Allround', 'Momentum / Scout', 'Chases its own glowing tail in circles until it falls asleep.'],
    ['Blazetail', 'star_comet_pup', 'F1', 'Astral/Ember', 'Glass', 'Momentum / Kiln Heart', 'Its tail burns hotter the faster it runs.'],
    ['Novatail', 'star_comet_pup', 'F2', 'Astral/Ember', 'Glass', 'Momentum / All In', 'Sprints so fast it leaves a streak of light in the air.'],
    ['Glimtail', 'star_comet_pup', 'G1', 'Astral/Gale', 'Pivot', 'Relay / Hoverer', 'Floats a hand above the ground and guides lost travellers.'],
    ['Halotail', 'star_comet_pup', 'G2', 'Astral/Gale', 'Pivot', 'Relay / Fresh Start', 'A ring of soft starlight circles its head while it rests.'],
    ['Swarmlet', 'star_swarmling', 'B0', 'Astral/Gear', 'Striker', 'Many Hands / Fine Tuning', 'Never alone: there are always three more just behind it.'],
    ['Hivemind', 'star_swarm_hive', 'B1', 'Astral/Gear', 'Tank', 'Many Hands / Looming', 'A humming hive that thinks with a thousand tiny voices.'],
    ['Pebblemite', 'star_rock_mite', 'C0', 'Astral/Sand', 'Wall', 'Stubborn / Thick Hide', 'Fell from the sky as a pebble and decided to stay.'],
    ['Meteormole', 'star_meteor_mole', 'C1', 'Astral/Sand', 'Bruiser', 'Slow Burner / Stubborn', 'Digs craters for fun and naps in the warm ones.'],
    ['Gravijel', 'star_gravi_jelly', 'S', 'Astral/Brine', 'Ward', 'Gravity Core / Sponge', 'Small objects slowly orbit this jelly wherever it drifts.'],
    ['Voidlure', 'star_void_angler', 'X', 'Astral/Gloam', 'Cannon', 'Web Spinner / Looming', 'Dangles a tiny star in the dark between worlds.'],
  ],
  realm: [
    ['Heximp', 'realm_hex_imp', 'A0', 'Ember/Gloam', 'Allround', 'Prompt / Home Turf', 'Practises spells that mostly make smoke rings.'],
    ['Scorchimp', 'realm_hex_imp', 'F1', 'Ember/Gloam', 'Caster', 'Home Turf / All In', 'Its spellbook is charred at every corner.'],
    ['Infernimp', 'realm_hex_imp', 'F2', 'Ember/Gloam', 'Caster', 'Sunspot / All In', 'Writes its name in fire across the castle walls.'],
    ['Charmimp', 'realm_hex_imp', 'G1', 'Ember/Sugar', 'Support', 'Prompt / Caretaker', 'Brews warm cocoa in its cauldron for tired knights.'],
    ['Hearthimp', 'realm_hex_imp', 'G2', 'Ember/Sugar', 'Support', 'Prompt / Warm Blooded', 'Wherever it sits becomes the cosiest seat in the room.'],
    ['Slimelet', 'realm_bog_slimelet', 'B0', 'Brine/Bloom', 'Tank', 'Gooey / Catnap', 'Burbles happily in puddles and swallows lost buttons.'],
    ['Bogslime', 'realm_bog_slime', 'B1', 'Brine/Bloom', 'Tank', 'Gooey / Catnap', 'A whole bog in one body, lilies and all.'],
    ['Gobbin', 'realm_gobbin', 'C0', 'Ember/Grit', 'Striker', 'Magpie / Sore Loser', 'Steals torches and runs off cackling.'],
    ['Bridgetroll', 'realm_troll_bridgekeeper', 'C1', 'Ember/Titan', 'Bruiser', 'Unshaken / Catnap', 'Charges a toll of one riddle to cross its bridge.'],
    ['Gargrim', 'realm_stone_gargoyle', 'S', 'Ember/Sand', 'Wall', 'Decoy Skin / Stubborn', 'Sits so still on rooftops that pigeons argue over it.'],
    ['Emberjaw', 'realm_wyrm_emberjaw', 'X', 'Ember/Primal', 'Cannon', 'Kiln Heart / Grand Entrance', 'A wyrm that sleeps on a bed of glowing coals.'],
  ],
  tide: [
    ['Deckcrab', 'tide_deckhand_crab', 'A0', 'Brine', 'Allround', 'Thick Hide / Home Turf', 'Scrubs ship decks with its claws and expects a salute.'],
    ['Snapclaw', 'tide_deckhand_crab', 'F1', 'Brine/Grit', 'Bruiser', 'Bullseye / Thick Hide', 'Spars with barnacles to keep its pincers sharp.'],
    ['Cutlaw', 'tide_deckhand_crab', 'F2', 'Brine/Grit', 'Bruiser', 'Bullseye / Snowballer', 'Wears a captain hat it insists it earned.'],
    ['Pearlcrab', 'tide_deckhand_crab', 'G1', 'Brine/Bloom', 'Wall', 'Sponge / Weather Sponge', 'Grows a tiny kelp garden on its shell.'],
    ['Reefcrab', 'tide_deckhand_crab', 'G2', 'Brine/Bloom', 'Wall', 'Sponge / Squall Caller', 'A living reef; small fish shelter under its legs.'],
    ['Urchlet', 'tide_urchin', 'B0', 'Brine/Primal', 'Wall', 'Bristles / Stubborn', 'Rolls along the seabed like a spiky marble.'],
    ['Puffbomb', 'tide_pufferbomb', 'B1', 'Brine/Ember', 'Glass', 'Pop! / Bristles', 'Puffs up with hot air when startled. Give it space.'],
    ['Dartle', 'tide_eel_dart', 'C0', 'Brine/Spark', 'Striker', 'Weather Runner / Static Fur', 'A zippy eel that crackles when it changes direction.'],
    ['Hammerjaw', 'tide_hammerhead', 'C1', 'Brine/Primal', 'Striker', 'Weather Runner / Blunt', 'Knocks on hull planks to say hello.'],
    ['Lanternjel', 'tide_jelly_lantern', 'S', 'Brine/Gloam', 'Ward', 'Sponge / Clear Head', 'Lights the way for ships lost in night fog.'],
    ['Maelkraken', 'tide_maelstrom_kraken', 'X', 'Brine/Titan', 'Tank', 'Web Spinner / Many Hands', 'Stirs whirlpools when it turns over in its sleep.'],
  ],
  gulch: [
    ['Rattlecoil', 'gulch_rattle_coil', 'A0', 'Gear', 'Allround', 'Wound Tight / Rustproof', 'A clockwork snake that rattles when it needs winding.'],
    ['Fusecoil', 'gulch_rattle_coil', 'F1', 'Gear/Ember', 'Striker', 'Wound Tight / Pop!', 'Its tail is a lit fuse that never quite burns down.'],
    ['Boilercoil', 'gulch_rattle_coil', 'F2', 'Gear/Ember', 'Bruiser', 'Wound Tight / Hot Shell', 'Whistles steam from every joint when it charges.'],
    ['Chimecoil', 'gulch_rattle_coil', 'G1', 'Gear/Trick', 'Pivot', 'Combo Artist / Rustproof', 'Plays a little tune each time it is wound up.'],
    ['Carilloncoil', 'gulch_rattle_coil', 'G2', 'Gear/Trick', 'Pivot', 'Combo Artist / Prompt', 'Its bells ring out the hour across the canyon.'],
    ['Minebat', 'gulch_mine_bat', 'B0', 'Gear/Gale', 'Striker', 'Hoverer / Magpie', 'Steals miners\' lamps to light its roost.'],
    ['Vanevulture', 'gulch_vulture_vane', 'B1', 'Gear/Gale', 'Pivot', 'Hoverer / Weather Runner', 'Always faces into the wind, like a rooftop vane.'],
    ['Tumblethorn', 'gulch_tumble_rustler', 'C0', 'Sand/Bloom', 'Trickster', 'Bristles / Dust Wake', 'Bowls along the trail and tangles in fences on purpose.'],
    ['Cactojack', 'gulch_cactus_jack', 'C1', 'Sand/Bloom', 'Tank', 'Bristles / Root Drink', 'Stores a whole season of rain in its arms.'],
    ['Telespider', 'gulch_telegraph_spider', 'S', 'Gear/Spark', 'Caster', 'Web Spinner / Ground Wire', 'Taps messages along the wires it spins between poles.'],
    ['Goldgolem', 'gulch_gold_golem', 'X', 'Gear/Sand', 'Wall', 'Coin Nose / Stubborn', 'Built from the mine\'s last gold seam, and it knows it.'],
  ],
  gloom: [
    ['Pumpkhop', 'gloom_pumpkin_hopper', 'A0', 'Gloam', 'Allround', 'Home Turf / Clear Head', 'Hops between gourd patches, grinning at nothing.'],
    ['Jackoflare', 'gloom_pumpkin_hopper', 'F1', 'Gloam/Ember', 'Caster', 'Hot Shell / Home Turf', 'A candle flickers inside it; the grin got wider.'],
    ['Lanternking', 'gloom_pumpkin_hopper', 'F2', 'Gloam/Ember', 'Cannon', 'Hot Shell / Grand Entrance', 'Leads the harvest parade with a crown of flame.'],
    ['Gourdling', 'gloom_pumpkin_hopper', 'G1', 'Gloam/Bloom', 'Support', 'Catnap / Root Drink', 'Sprouts vines that tuck sleepy pets into bed.'],
    ['Harvestkin', 'gloom_pumpkin_hopper', 'G2', 'Gloam/Bloom', 'Support', 'Catnap / Groundskeeper', 'Its patch grows the plumpest gourds in the valley.'],
    ['Waxwick', 'gloom_candle_imp', 'B0', 'Gloam/Ember', 'Glass', 'Prompt / Kiln Heart', 'Drips wax footprints down every hallway.'],
    ['Polterwick', 'gloom_poltergeist', 'B1', 'Gloam/Trick', 'Trickster', 'Prompt / Illusionist', 'Rearranges the furniture at night, then denies it.'],
    ['Shylight', 'gloom_shylight', 'C0', 'Gloam/Spark', 'Ward', 'Decoy Skin / Scout', 'Glows faintly, then hides when anyone notices.'],
    ['Lampmoth', 'gloom_lamp_moth', 'C1', 'Gloam/Gale', 'Caster', 'Hoverer / Slow Burner', 'Circles lamps in slow, dusty spirals.'],
    ['Tomebite', 'gloom_tome_biter', 'S', 'Gloam/Paper', 'Striker', 'Blunt / Magpie', 'A library book that bites anyone who dog-ears it.'],
    ['Coachwraith', 'gloom_headless_coachman', 'X', 'Gloam/Grit', 'Striker', 'Looming / Unshaken', 'Drives an empty coach along roads that no longer exist.'],
  ],
  fern: [
    ['Compy', 'fern_compy', 'A0', 'Primal', 'Allround', 'Momentum / Sore Loser', 'Small, quick and convinced it is the apex predator.'],
    ['Raptorch', 'fern_compy', 'F1', 'Primal/Ember', 'Striker', 'Momentum / Snowballer', 'Basks on volcanic rocks until its scales glow.'],
    ['Pyroraptor', 'fern_compy', 'F2', 'Primal/Ember', 'Striker', 'Momentum / Snowballer', 'Hunts at dusk, its crest smouldering like an ember.'],
    ['Fernling', 'fern_compy', 'G1', 'Primal/Bloom', 'Pivot', 'Relay / Root Drink', 'Hides in ferns, then pops up to say hello.'],
    ['Frondraptor', 'fern_compy', 'G2', 'Primal/Bloom', 'Pivot', 'Relay / Groundskeeper', 'Plants the seeds it carries in its feathers.'],
    ['Sabrecub', 'fern_sabre_cub', 'B0', 'Primal/Grit', 'Striker', 'Bullseye / Grand Entrance', 'Practises its roar on puddles.'],
    ['Grumblejaw', 'fern_grumblejaw', 'B1', 'Primal/Titan', 'Bruiser', 'Grand Entrance / Padded', 'Its stomach rumbles louder than its growl.'],
    ['Trilobowl', 'fern_trilo_roller', 'C0', 'Primal/Sand', 'Wall', 'Stubborn / Rustproof', 'Curls into a perfect ball and rolls downstream.'],
    ['Ankylobash', 'fern_ankylo_basher', 'C1', 'Primal/Sand', 'Wall', 'Thick Hide / Bristles', 'Swings a tail club that rings like a gong.'],
    ['Tarblub', 'fern_tar_blob', 'S', 'Primal/Gloam', 'Tank', 'Gooey / Web Spinner', 'An ancient tar pool that learned to walk.'],
    ['Dreadbeak', 'fern_terror_bird', 'X', 'Primal/Gale', 'Glass', 'Blunt / Snowballer', 'Its footsteps shake the ferns a valley away.'],
  ],
  volt: [
    ['Volthound', 'volt_volt_hound', 'A0', 'Spark', 'Allround', 'Static Fur / Momentum', 'Its fur stands on end when it wags.'],
    ['Surgehound', 'volt_volt_hound', 'F1', 'Spark/Ember', 'Striker', 'Static Fur / All In', 'Sparks fly from its paws on every turn.'],
    ['Thunderhound', 'volt_volt_hound', 'F2', 'Spark/Ember', 'Striker', 'Ground Wire / All In', 'Its bark arrives a moment after the flash.'],
    ['Glowhound', 'volt_volt_hound', 'G1', 'Spark/Trick', 'Pivot', 'Relay / Scout', 'Blinks in patterns only other hounds understand.'],
    ['Neonhound', 'volt_volt_hound', 'G2', 'Spark/Trick', 'Pivot', 'Relay / Illusionist', 'Changes colour like a city sign at night.'],
    ['Courierbot', 'volt_courier_bot', 'B0', 'Spark/Gear', 'Pivot', 'Relay / Hoarder', 'Delivers parcels exactly on time, every time.'],
    ['Riotbot', 'volt_riot_bot', 'B1', 'Spark/Gear', 'Wall', 'Rustproof / Unshaken', 'Stands guard behind a shield that hums.'],
    ['Dataleech', 'volt_data_leech', 'C0', 'Spark/Gloam', 'Ward', 'Magpie / Looming', 'Sips stray signals from forgotten cables.'],
    ['Hackspider', 'volt_hack_spider', 'C1', 'Spark/Gloam', 'Trickster', 'Mimic Coat / Web Spinner', 'Weaves webs of code that trap curious pets.'],
    ['Glitch', 'volt_glitch', 'S', 'Spark/Trick', 'Glass', 'Pigment / Butterfingers Field', 'Flickers between three shapes at once.'],
    ['Mechabounce', 'volt_mecha_bouncer', 'X', 'Spark/Gear', 'Bruiser', 'Ground Wire / Padded', 'Guards the city\'s top club. Nobody gets past.'],
  ],
  champ: [
    ['Puckpup', 'champ_puck_pup', 'A0', 'Grit', 'Allround', 'Momentum / Sore Loser', 'Slides across any smooth floor it can find.'],
    ['Slapshot', 'champ_puck_pup', 'F1', 'Grit/Frost', 'Striker', 'Fine Tuning / Sore Loser', 'Practises on frozen ponds before sunrise.'],
    ['Hattrick', 'champ_puck_pup', 'F2', 'Grit/Frost', 'Striker', 'Fine Tuning / Snowballer', 'Celebrates every win with a spin on the ice.'],
    ['Mascub', 'champ_puck_pup', 'G1', 'Grit/Sugar', 'Support', 'Caretaker / Grand Entrance', 'Cheers for both teams, just to be safe.'],
    ['Cheerhound', 'champ_puck_pup', 'G2', 'Grit/Sugar', 'Support', 'Caretaker / Grand Entrance', 'Its chant can lift a whole stadium.'],
    ['Hurdlet', 'champ_hurdle_hopper', 'B0', 'Grit', 'Striker', 'Momentum / Unshaken', 'Jumps over anything taller than itself.'],
    ['Linebrute', 'champ_linebacker_lug', 'B1', 'Grit/Titan', 'Bruiser', 'Padded / Unshaken', 'Built like a wall and just as hard to move.'],
    ['Birdie', 'champ_shuttle_birdie', 'C0', 'Grit/Gale', 'Glass', 'Hoverer / Fine Tuning', 'Floats in slow arcs over the net.'],
    ['Paddlewhack', 'champ_pingpong_paddle', 'C1', 'Grit/Gale', 'Pivot', 'Many Hands / Fine Tuning', 'Returns every serve, whether you like it or not.'],
    ['Sumobump', 'champ_sumo_bumper', 'S', 'Grit/Sand', 'Tank', 'Thick Hide / Unshaken', 'Stamps twice and refuses to leave the ring.'],
    ['Laurelord', 'champ_grand_champion', 'X', 'Grit/Astral', 'Allround', 'Wholehearted / Snowballer', 'Wears a laurel woven from every trophy it has won.'],
  ],
  crumb: [
    ['Sugarmite', 'crumb_sugar_mite', 'A0', 'Sugar', 'Allround', 'Sweet Tooth / Hoarder', 'Follows the smell of baking for miles.'],
    ['Chilimite', 'crumb_sugar_mite', 'F1', 'Sugar/Ember', 'Striker', 'Hot Shell / Sore Loser', 'Ate one spicy sweet and was never the same.'],
    ['Scovillite', 'crumb_sugar_mite', 'F2', 'Sugar/Ember', 'Glass', 'Hot Shell / All In', 'Its sting tastes sweet, then very, very hot.'],
    ['Honeymite', 'crumb_sugar_mite', 'G1', 'Sugar/Bloom', 'Support', 'Gooey / Caretaker', 'Drips honey on hurt friends to make them better.'],
    ['Nectarmite', 'crumb_sugar_mite', 'G2', 'Sugar/Bloom', 'Support', 'Gooey / Caretaker', 'Keeps a pantry of nectar for the whole hive.'],
    ['Wobblet', 'crumb_jelly_wobbler', 'B0', 'Sugar/Brine', 'Tank', 'Gooey / Fresh Start', 'Wobbles for a full minute after each hop.'],
    ['Gingerguard', 'crumb_gingerbread_guard', 'B1', 'Sugar/Grit', 'Wall', 'Stubborn / Rustproof', 'Stands at the bakery door with an icing spear.'],
    ['Peapod', 'crumb_pea_pod', 'C0', 'Sugar/Bloom', 'Caster', 'Many Hands / Root Drink', 'Fires peas at pigeons and never runs out.'],
    ['Peppergrind', 'crumb_pepper_grinder', 'C1', 'Sugar/Gear', 'Cannon', 'Wound Tight / Slow Burner', 'Turns its own head to grind a fiery cloud.'],
    ['Lollybat', 'crumb_ice_lolly_bat', 'S', 'Sugar/Gale', 'Trickster', 'Hoverer / Magpie', 'Hangs upside down in freezers, licking frost.'],
    ['Fridgeyeti', 'crumb_fridge_yeti', 'X', 'Frost/Sugar', 'Tank', 'Snowherald / Sweet Tooth', 'Lives in the walk-in cold room and guards the ice cream.'],
  ],
  frost: [
    ['Nipfox', 'frost_frostbite_fox', 'A0', 'Frost', 'Allround', 'Weather Runner / Home Turf', 'Nips at snowflakes and leaves tiny blue prints.'],
    ['Fangfox', 'frost_frostbite_fox', 'F1', 'Frost/Primal', 'Striker', 'Weather Runner / Bullseye', 'Hunts through blizzards by sound alone.'],
    ['Glacierfang', 'frost_frostbite_fox', 'F2', 'Frost/Primal', 'Striker', 'Weather Runner / Snowballer', 'Its fangs are clear ice that never melts.'],
    ['Snowkit', 'frost_frostbite_fox', 'G1', 'Frost/Astral', 'Caster', 'Weather Sponge / Scout', 'Watches the northern sky all night long.'],
    ['Aurorafox', 'frost_frostbite_fox', 'G2', 'Frost/Astral', 'Caster', 'Snowherald / Weather Sponge', 'Its tail paints ribbons of light over the snow.'],
    ['Cragmot', 'frost_crag_marmot', 'B0', 'Frost/Sand', 'Wall', 'Catnap / Thick Hide', 'Whistles a warning, then dives for its burrow.'],
    ['Frostram', 'frost_frost_ram', 'B1', 'Frost/Grit', 'Bruiser', 'Padded / Unshaken', 'Its horns ring like bells when it charges.'],
    ['Snowimp', 'frost_snowball_imp', 'C0', 'Frost', 'Trickster', 'Prompt / Many Hands', 'Throws snowballs first and apologises never.'],
    ['Snowgolem', 'frost_snow_golem', 'C1', 'Frost/Titan', 'Tank', 'Snowherald / Slow Burner', 'Grows a little taller after every snowfall.'],
    ['Parcelguin', 'frost_penguin_courier', 'S', 'Frost/Brine', 'Pivot', 'Relay / Hoarder', 'Slides parcels across the ice to faraway camps.'],
    ['Yodelyeti', 'frost_yodel_yeti', 'X', 'Frost/Gale', 'Cannon', 'Grand Entrance / Warm Blooded', 'Its yodel can start an avalanche three peaks away.'],
  ],
  fold: [
    ['Crumplet', 'fold_crumple_ball', 'A0', 'Paper', 'Allround', 'Decoy Skin / Fine Tuning', 'A crumpled letter that rolled away before it was read.'],
    ['Shredball', 'fold_crumple_ball', 'F1', 'Paper/Gear', 'Striker', 'Fine Tuning / Bullseye', 'Its edges are folded sharp as a blade.'],
    ['Shurikrump', 'fold_crumple_ball', 'F2', 'Paper/Gear', 'Glass', 'Many Hands / Bullseye', 'Spins through the air in a whirl of creases.'],
    ['Foldlet', 'fold_crumple_ball', 'G1', 'Paper/Bloom', 'Support', 'Catnap / Pigment', 'Unfolds into a little paper flower when happy.'],
    ['Lotusfold', 'fold_crumple_ball', 'G2', 'Paper/Bloom', 'Support', 'Catnap / Pigment', 'Floats on ponds like a lantern at festival time.'],
    ['Inkblot', 'fold_ink_blot', 'B0', 'Paper/Gloam', 'Caster', 'Gooey / Mimic Coat', 'Everyone sees a different shape in it.'],
    ['Lanternyokai', 'fold_lantern_yokai', 'B1', 'Paper/Gloam', 'Cannon', 'Mimic Coat / Clear Head', 'A paper lantern that winks at passers-by.'],
    ['Cranelet', 'fold_origami_crane', 'C0', 'Paper/Gale', 'Pivot', 'Hoverer / Relay', 'Folded for luck, it carries wishes on the wind.'],
    ['Kamikatana', 'fold_paper_samurai', 'C1', 'Paper/Grit', 'Striker', 'Bullseye / Blunt', 'Bows before every duel and after every win.'],
    ['Fortunesnap', 'fold_fortune_snapper', 'S', 'Paper/Trick', 'Trickster', 'Scout / Backwards', 'Snaps open to tell a fortune, usually a rude one.'],
    ['Shredshogun', 'fold_shredder_shogun', 'X', 'Paper/Gear', 'Bruiser', 'Blunt / Looming', 'Commands an army of paper cuts from its folding throne.'],
  ],
  dune: [
    ['Canopip', 'dune_canopic_hopper', 'A0', 'Sand', 'Allround', 'Stubborn / Home Turf', 'A little jar that hops after travellers for company.'],
    ['Scorchjar', 'dune_canopic_hopper', 'F1', 'Sand/Ember', 'Cannon', 'Kiln Heart / Home Turf', 'Holds the noon sun inside its lid.'],
    ['Solarn', 'dune_canopic_hopper', 'F2', 'Sand/Ember', 'Cannon', 'Sunspot / Kiln Heart', 'Opening its lid releases a dazzling heat.'],
    ['Oasisjar', 'dune_canopic_hopper', 'G1', 'Sand/Brine', 'Ward', 'Sponge / Caretaker', 'Always cool to the touch and full of water.'],
    ['Lotusurn', 'dune_canopic_hopper', 'G2', 'Sand/Brine', 'Ward', 'Sponge / Caretaker', 'A lily grows from its rim in the hottest desert.'],
    ['Sunwisp', 'dune_sun_wisp', 'B0', 'Sand/Astral', 'Caster', 'Sunspot / Hoverer', 'A shimmer of light that dances over the dunes.'],
    ['Miragemini', 'dune_mirage_twin', 'B1', 'Sand/Trick', 'Trickster', 'Illusionist / Deadpan', 'Two of them, or maybe one and a reflection.'],
    ['Lapisbat', 'dune_lapis_bat', 'C0', 'Sand/Gale', 'Striker', 'Hoverer / Bullseye', 'Its wings are flecked with blue stone dust.'],
    ['Duneglider', 'dune_vulture_glider', 'C1', 'Sand/Gale', 'Pivot', 'Dust Wake / Weather Runner', 'Glides on rising heat for days without a flap.'],
    ['Coilcharm', 'dune_basket_cobra', 'S', 'Sand/Trick', 'Caster', 'Web Spinner / Shake It Off', 'Sways out of its basket to any catchy tune.'],
    ['Obsidigol', 'dune_obsidian_golem', 'X', 'Sand/Ember', 'Wall', 'Dust Wake / Thick Hide', 'Carved from cooled lava, it guards the tomb gate.'],
  ],
  stomp: [
    ['Conehop', 'stomp_cone_hopper', 'A0', 'Titan', 'Allround', 'Unshaken / Stubborn', 'Hops around roadworks, directing traffic badly.'],
    ['Sirenhop', 'stomp_cone_hopper', 'F1', 'Titan/Spark', 'Caster', 'Static Fur / Grand Entrance', 'Its light flashes red and blue when it is upset.'],
    ['Blarecone', 'stomp_cone_hopper', 'F2', 'Titan/Spark', 'Cannon', 'Static Fur / Grand Entrance', 'Its siren can be heard across the whole city.'],
    ['Parkcone', 'stomp_cone_hopper', 'G1', 'Titan/Bloom', 'Tank', 'Root Drink / Tidy Paws', 'Grows a flowerbed on its head in springtime.'],
    ['Plazacone', 'stomp_cone_hopper', 'G2', 'Titan/Bloom', 'Tank', 'Groundskeeper / Tidy Paws', 'Pigeons gather in the little park on its back.'],
    ['Gulpling', 'stomp_gulpling', 'B0', 'Titan/Brine', 'Tank', 'Sweet Tooth / Sponge', 'Swallows fountains whole, then burps rainbows.'],
    ['Gulpgantua', 'stomp_gulpgantua', 'B1', 'Titan/Brine', 'Tank', 'Sponge / Looming', 'Could drink a lake and still ask for more.'],
    ['Windmech', 'stomp_windup_mecha', 'C0', 'Titan/Gear', 'Bruiser', 'Wound Tight / Rustproof', 'A toy robot that grew up a lot.'],
    ['Drilltank', 'stomp_drill_tank', 'C1', 'Titan/Gear', 'Bruiser', 'Blunt / Rustproof', 'Drills through walls instead of using doors.'],
    ['Lumawing', 'stomp_lumawing', 'S', 'Titan/Gale', 'Cannon', 'Hoverer / Fresh Start', 'A giant moth whose wingbeats rattle windows.'],
    ['Krabbadon', 'stomp_krabbadon', 'X', 'Titan/Primal', 'Bruiser', 'Thick Hide / Padded', 'A crab the size of a harbour, grumpy since dawn.'],
  ],
  carni: [
    ['Balloonpup', 'carni_balloon_hound', 'A0', 'Trick', 'Allround', 'Pop! / Hoverer', 'Bobs along on a string, squeaking happily.'],
    ['Poppup', 'carni_balloon_hound', 'F1', 'Trick/Ember', 'Glass', 'Pop! / All In', 'Bursts with confetti and a puff of hot air.'],
    ['Bangpoodle', 'carni_balloon_hound', 'F2', 'Trick/Ember', 'Glass', 'Pop! / All In', 'Every bark is a firework.'],
    ['Twistpup', 'carni_balloon_hound', 'G1', 'Trick/Gale', 'Pivot', 'Hoverer / Relay', 'Twists itself into new shapes to make children laugh.'],
    ['Rainbowhound', 'carni_balloon_hound', 'G2', 'Trick/Gale', 'Pivot', 'Hoverer / Relay', 'Trails ribbons of every colour as it floats.'],
    ['Jugglejack', 'carni_juggle_jack', 'B0', 'Trick/Grit', 'Striker', 'Many Hands / Combo Artist', 'Juggles anything it can grab, including you.'],
    ['Cannonclown', 'carni_cannon_clown', 'B1', 'Trick/Ember', 'Cannon', 'Slow Burner / Backwards', 'Fires itself across the big top twice a night.'],
    ['Ropetabby', 'carni_tightrope_tabby', 'C0', 'Trick/Primal', 'Striker', 'Clear Head / Momentum', 'Never falls, never looks down, never shares.'],
    ['Hooplion', 'carni_hoop_lion', 'C1', 'Trick/Primal', 'Bruiser', 'Grand Entrance / Kiln Heart', 'Leaps through flaming hoops with a bored yawn.'],
    ['Mirrormime', 'carni_mirror_mime', 'S', 'Trick/Gloam', 'Trickster', 'Mimic Coat / Illusionist', 'Copies your every move, a beat too early.'],
    ['Strongbot', 'carni_strongbot', 'X', 'Trick/Gear', 'Bruiser', 'Wholehearted / Padded', 'Lifts the strongman\'s weights with one finger.'],
  ],
  cloud: [
    ['Puffling', 'cloud_puffling', 'A0', 'Gale', 'Allround', 'Hoverer / Fresh Start', 'A little cloud that follows you like a puppy.'],
    ['Squallpuff', 'cloud_puffling', 'F1', 'Gale/Spark', 'Caster', 'Static Fur / Weather Runner', 'Grumbles with distant thunder when teased.'],
    ['Stormpuff', 'cloud_puffling', 'F2', 'Gale/Spark', 'Caster', 'Squall Caller / Static Fur', 'A thunderhead with a temper and a heart of gold.'],
    ['Cirrupuff', 'cloud_puffling', 'G1', 'Gale/Brine', 'Support', 'Weather Sponge / Caretaker', 'Drifts high and rains on thirsty fields.'],
    ['Nimbupuff', 'cloud_puffling', 'G2', 'Gale/Brine', 'Support', 'Squall Caller / Weather Sponge', 'Brings gentle rain wherever it naps.'],
    ['Propimp', 'cloud_propeller_imp', 'B0', 'Gale/Gear', 'Striker', 'Momentum / Magpie', 'Spins its propeller hat and zooms off with your snack.'],
    ['Cannongrem', 'cloud_cannon_gremlin', 'B1', 'Gale/Gear', 'Cannon', 'Slow Burner / All In', 'Mans a sky-ship cannon all by itself.'],
    ['Gustsprite', 'cloud_gust_sprite', 'C0', 'Gale', 'Pivot', 'Prompt / Tidy Paws', 'Sweeps leaves into neat piles, then scatters them.'],
    ['Stormpetrel', 'cloud_storm_petrel', 'C1', 'Gale/Frost', 'Striker', 'Weather Runner / Blunt', 'Skims the crests of icy storm waves.'],
    ['Thundereel', 'cloud_thunder_eel', 'S', 'Gale/Spark', 'Glass', 'Ground Wire / Momentum', 'Swims through clouds as if they were water.'],
    ['Ballastbrute', 'cloud_ballast_brute', 'X', 'Gale/Titan', 'Tank', 'Gravity Core / Unshaken', 'Keeps the sky-ship from floating away. Heavily.'],
  ],
  mythic: [
    ['Mainframe Prime', 'volt_overlord_mainframe', 'M', 'Spark/Astral', 'Cannon', 'Looming / Deadpan', 'A thinking engine that dreams in starlight. One of the Four Keepers.'],
    ['Duskess', 'gloom_countess_vesper', 'M', 'Gloam/Frost', 'Caster', 'Looming / Prompt', 'Keeper of the long night; frost follows her shadow.'],
    ['Quintitan', 'stomp_titan_bot_five', 'M', 'Titan/Gear', 'Bruiser', 'Unshaken / Wholehearted', 'Five machines that chose to become one. A Keeper of the city.'],
    ['Overwind', 'carni_ringmaster_overwind', 'M', 'Trick/Gear', 'Trickster', 'Wound Tight / Combo Artist', 'The Keeper who winds the world like a music box.'],
  ],
};
export const FRANCHISES = Object.keys(FRANCHISE_TYPE);
const TEMPER = ['timid', 'curious', 'bold', 'territorial'];
const tilt = (id) => { let h = 2166136261; for (let i = 0; i < id.length; i++) { h ^= id.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const SK = ['hp', 'mgt', 'grd', 'flr', 'wil', 'zip'];
// balance trims from the W3-04 simulator (dev/qa/w3_battle_engine.sim.mjs): negative = off the top stat, positive = HP + attack
const TRIM = { infernimp: -18, novatail: -20, lanternking: -18, pyroraptor: -16, grumblejaw: -12, stormpuff: -30, aurorafox: -16, snowgolem: -14,
  cutlaw: -8, duneglider: -10, lollybat: 16, coilcharm: 16, carilloncoil: 12, miragemini: 12, telespider: 10, hackspider: 10 };

export const SPECIES = {};
export const SPECIES_LIST = [];
let num = 0;
for (const fr of [...FRANCHISES, 'mythic']) {
  const rows = R[fr];
  const ids = rows.map((r) => slug(r[0]));
  rows.forEach((r, i) => {
    const [name, model, line, types, arch, abil, entry] = r;
    const id = ids[i]; const L = LINE[line]; const A = ARCHETYPES[arch];
    const h = tilt(id);
    const base = {}; for (const k of SK) base[k] = Math.round(A[k] * L.scale);
    // per-species tilt: +6..10 to one stat, the same amount off another (keeps the BST)
    const up = SK[h % 6], dn = SK[(h >>> 3) % 6]; const amt = 6 + ((h >>> 6) % 5);
    if (up !== dn && base[dn] - amt >= 20) { base[up] += amt; base[dn] -= amt; }
    const tr = TRIM[id];
    if (tr < 0) { const top = SK.slice(1).reduce((a, k) => (base[k] > base[a] ? k : a), 'mgt'); base[top] += tr; }
    else if (tr > 0) { base.hp += Math.ceil(tr / 2); base[base.mgt >= base.flr ? 'mgt' : 'flr'] += Math.floor(tr / 2); }
    const sp = {
      id, num: ++num, name, fr, model, line, stage: L.stage, lineKind: L.kind, types: types.toLowerCase().split('/'), archetype: arch, base,
      bst: SK.reduce((s, k) => s + base[k], 0), abilities: abil.split(' / ').map(slug), ease: L.ease, yield: L.yield, evolves: [], from: null,
      favouriteFood: fr === 'mythic' ? null : 'pal_treat_' + fr, fieldSkill: FIELD_SKILL[fr] || 'carry', temperament: TEMPER[(h >>> 9) % 4],
      height: +((L.h * (0.8 + ((h >>> 12) % 50) / 100))).toFixed(1), weight: +((L.w * (0.7 + ((h >>> 18) % 70) / 100))).toFixed(1), entry,
      static: line === 'X' || line === 'M', quest: line === 'M',
    };
    SPECIES[id] = sp; SPECIES_LIST.push(sp);
  });
  // evolution links
  const at = (code) => rows.findIndex((r) => r[2] === code);
  const link = (a, b, lv, branch) => { if (a < 0 || b < 0) return; const s = SPECIES[ids[a]], t = SPECIES[ids[b]]; s.evolves.push({ to: t.id, lv, ...(branch ? { branch } : {}) }); t.from = s.id; };
  link(at('A0'), at('F1'), 16, 'fiery'); link(at('A0'), at('G1'), 16, 'gentle');
  link(at('F1'), at('F2'), 32); link(at('G1'), at('G2'), 32);
  link(at('B0'), at('B1'), 24); link(at('C0'), at('C1'), 28);
}
export const getSpecies = (id) => SPECIES[id] || null;
