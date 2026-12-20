// W3-07 Home and cosy life (stream w3_home). Palette part defs for the Home kit (src/kits/home/**, chunk assets/kit-home.js).
// Always loaded (imported by src/franchises/meadow/index.js), so this file stays light: the furniture CATALOGUE (ids, labels,
// sizes, layers, verbs, prices: 400 pieces = 16 franchise sets x 20 + 80 base), the cosy parts and the 4 tools. Every model,
// engine and data table (fish, bugs, finds, crops, villagers, finishes) lives in the kit chunk and is reached through
// getKit('home') / ctx.kits.home (CONTRACTS3 section 17).
//
// Parts (every type starts with home_, so a level that uses one loads the kit):
//   home_plot          the player's plot: decorate zone (grid / free placement, rotate, stack, wall items, rugs, finishes, undo),
//                      day clock, starting sparks, tools, starter layout. A level with a plot is a cosy game.
//   home_room          an indoor room shell (cut-away front wall, door gap) with wall / floor finishes; decorate inside it
//   home_f_<piece>     400 furniture pieces (decor for any level; placed by players in decorate mode with working verbs:
//                      sleep, sit, light, store, display, music, cook, bounce, daily gifts, aquariums...)
//   home_fishing_spot  a pond (or a marker on your own water) where fish shadows swim; rod to fish (bite timing + reel)
//   home_bug_spot      flowers / stump / rock / lamp / reeds where bugs appear by time and weather; net to catch
//   home_dig_field     an area that grows star cracks each day; shovel to dig fossils, relics and treasure
//   home_garden_bed    tilled tiles: plant seeds, water, harvest over in-game days
//   home_shop          a stall with a keeper: rotating stock (furniture, finishes, seeds, tools, travelling cart) + a sell counter
//   home_museum        curator desk: donate catches and finds, see the collection log; home_museum_tank / _vivarium / _plinth show them
//   home_villager      a villager with a personality, a daily schedule over named spots, requests, gifts and friendship
//   home_spot          a named place villagers go to (home, plaza, pond, shop, museum, garden, bench...)
//   home_noticeboard   shows today's requests, the day, weather and the hot item
//   home_mailbox       letters and gifts arrive each morning
//   gear_home_rod / gear_home_net / gear_home_shovel / gear_home_can   the cosy tools (also handed out by a plot)
// Saves: ctx.save.data.home (inside a game) or a per-level memory fallback (editor test play).
import { COLLECTIONS, collectionFurniture } from './home_collections.js';
export { COLLECTIONS };
import { roomFaces, roomColliders } from './homePlan.js';
import { architectureDefs } from './home_architecture.js';
import {padHeight,padRadius} from './homePlay.js';
import { customFurniture } from './homeFinish.js';
import * as THREE from 'three';
import { defineWeapon } from '../systems/api.js';
import { box, sensorCyl, cyl } from '../collision/shapes.js';
import { registerTrigger } from '../logic/vocab.js';
import { registerAction } from '../logic/actions.js';
registerAction('awardHomeFinish',(X,a)=>{
  const D=X.ctx.kits?.home?.decor;
  const set=String(a.value??'village');
  if(!D)X.log?.('Add a Home piece to enable furniture rewards','warn');
  else if(set!=='all'&&!Object.hasOwn(COLLECTIONS,set))X.log?.('Unknown furniture collection','warn');
  else D.awardFinish(set);
},{fam:'Home',label:'award the fair finish for VALUE',slots:[
  {key:'value',type:'select',default:'village',options:[...Object.entries(COLLECTIONS).map(([k,[v]])=>[k,v]),['all','All collections']]}
]});
for (const [key, label] of Object.entries({ caught:'catch a specimen', harvested:'harvest a crop', placedFurniture:'place furniture', donated:'donate to the museum', newDay:'a new day begins', slept:'sleep until morning' })) {
  registerTrigger(key, {fam:'Home', label, slots:[]}, {repeat:true});
}
import { Entity } from '../play/Entity.js';
import { getKit, ensureKits, isKitLoaded } from '../kits/load.js';
import { FURNITURE_EXTRA, onKitData, setFurnitureHooks } from '../systems/kitdata.js';
import { forgetThumbnails } from '../gfx/thumbnails.js';

// ------------------------------------------------------------------ catalogue
// The 16 franchise sets: [setId, franchise, name, word (label prefix), accent colour, slot noun overrides, sigA, sigB]
// sig = [key, label, [w, h, d], layer, verb, price, description]
export const HOME_SETS = [
  ['clover', 'meadow', 'Clover Cottage', 'Clover', 0x7fc65a, { music: 'Music Box', window: 'Daisy Window', art: 'Meadow Sampler', stove: 'Cottage Range' },
    ['springsofa', 'Springy Sofa', [2, 0.95, 0.9], 'floor', 'bounce', 2400, 'A sofa with real springs: a bounce pad you can nap on'],
    ['beehive', 'Beehive Box', [0.7, 1.2, 0.7], 'floor', 'daily', 2200, 'Collect honey daily. Harvest one extra crop per nearby bed each day.']],
  ['bunk9', 'star', 'Bunkroom Nine', 'Orbit', 0x5aa8ff, { window: 'Porthole', stove: 'Ration Heater', music: 'Synth Pod', art: 'Star Chart', plant: 'Hydro Pod' },
    ['gravpad', 'Grav-Lift Pad', [1.5, 0.3, 1.5], 'rug', 'bounce', 2600, 'Floats you up high: reach the top of tall shelves'],
    ['hologlobe', 'Hologlobe', [0.8, 1.3, 0.8], 'floor', 'hint', 2400, 'A glowing globe that tells you what is biting and buzzing right now']],
  ['ember', 'realm', 'Emberhold Hall', 'Ember', 0xc8412e, { stove: 'Great Hearth', art: 'Crest Banner', music: 'Lute Stand', window: 'Arrow-slit Window', chest: 'Strongbox' },
    ['armour', 'Armour Stand', [0.8, 2.0, 0.6], 'floor', 'wardrobe', 2500, 'Displays a suit of armour; opens the costume workshop'],
    ['secretcase', 'Secret Bookcase', [1.2, 2.2, 0.5], 'floor', 'toy', 2800, 'Pull the right book and it swings aside']],
  ['cabin', 'tide', "Captain's Cabin", 'Driftwood', 0x2f9bb8, { window: 'Ship Porthole', art: 'Ship in a Frame', music: 'Squeezebox', chest: 'Sea Chest', stove: 'Galley Stove', plant: 'Kelp Jar' },
    ['aquawall', 'Aquarium Wall', [2, 1.6, 0.6], 'floor', 'aquarium', 3200, 'A big tank: shows up to 6 fish you caught, swimming'],
    ['hammock', 'Hammock', [2.2, 1.4, 1], 'floor', 'nap', 1800, 'A nap here skips three hours instead of the whole night']],
  ['brass', 'gulch', 'Brass Parlour', 'Brass', 0xc8923a, { music: 'Gramophone', art: 'Gauge Panel', clock: 'Pressure Clock', stove: 'Boiler Stove', lamp: 'Gas Lamp' },
    ['railway', 'Model Railway', [2, 0.5, 2], 'floor', 'toy', 2600, 'A tiny steam train chuffs round its loop'],
    ['piano', 'Player Piano', [1.5, 1.4, 0.7], 'floor', 'music', 3000, 'Plays a tune all by itself']],
  ['manor', 'gloom', 'Crooked Manor', 'Crooked', 0x8a4fc8, { lamp: 'Candelabra', art: 'Gloomy Landscape', music: 'Haunted Organ', window: 'Moonlit Window', plant: 'Nightshade Pot' },
    ['portrait', 'Watching Portrait', [0.8, 1.0, 0.08], 'wall', 'hint', 2200, 'Its eyes follow you; it whispers where villagers are'],
    ['cauldron', 'Bubbling Cauldron', [0.9, 0.9, 0.9], 'floor', 'cook', 2400, 'Brews tonics from your catches and crops']],
  ['canopy', 'fern', 'Canopy Lodge', 'Canopy', 0x3e9a4a, { stove: 'Stone Hearth', art: 'Leaf Mask', music: 'Log Drum', plant: 'Giant Fern', window: 'Leafy Screen' },
    ['vineswing', 'Vine Swing', [2.1, 2.9, 1], 'floor', 'bounce', 2200, 'A rope swing that flings you up when you hop on'],
    ['terrawall', 'Terrarium Wall', [2, 1.6, 0.6], 'floor', 'terrarium', 3200, 'A glass habitat: shows up to 6 bugs you caught']],
  ['neon', 'volt', 'Neon Loft', 'Neon', 0xff3fbf, { lamp: 'LED Tube Lamp', art: 'Neon Sign', music: 'Synth Deck', clock: 'Digital Clock', window: 'Glass Block Window' },
    ['arcade', 'Arcade Cabinet', [0.8, 1.8, 0.8], 'floor', 'arcade', 3000, 'Plays Spark Stack, a timing game with a saved high score'],
    ['discofloor', 'Colour-cycle Floor', [2, 0.06, 2], 'rug', 'toy', 2600, 'Floor tiles that pulse through colours']],
  ['club', 'champ', 'Clubhouse', 'Pennant', 0xffb020, { art: 'Team Pennant', chest: 'Kit Locker', music: 'Stadium Radio', lamp: 'Floodlight Lamp', plant: 'Turf Tub' },
    ['trophycase', 'Trophy Cabinet', [1.2, 1.9, 0.5], 'floor', 'display', 2600, 'Shows a trophy for every museum milestone you reach'],
    ['hoop', 'Mini Hoop', [1, 2.4, 0.8], 'floor', 'hoop', 2000, 'A working hoop: sink shots for a score']],
  ['nook', 'crumb', 'Biscuit Nook', 'Biscuit', 0xd89a5a, { stove: 'Toasty Oven', art: 'Recipe Card', music: 'Jelly Organ', chest: 'Cookie Tin', plant: 'Candy Sprout', lamp: 'Gumdrop Lamp' },
    ['teapot', 'Teapot Fountain', [1.6, 1.6, 1.6], 'floor', 'fish', 3400, 'A giant teapot pouring into a basin: you can fish in it (soup fish)'],
    ['cakestand', 'Cake Stand', [0.6, 0.9, 0.6], 'surface', 'daily', 1600, 'Serves a free slice every morning: eat it for a heart']],
  ['chalet', 'frost', "Fiddler's Chalet", 'Pine', 0x6ac8e8, { bed: 'Quilt Bed', stove: 'Woodburner', art: 'Ice Antlers', music: 'Fiddle Stand', plant: 'Frosted Fir', window: 'Frosty Window' },
    ['hearth', 'Roaring Hearth', [1.6, 1.8, 0.7], 'floor', 'cook', 2600, 'Warms the room and cooks meals'],
    ['snowglobe', 'Snow Globe', [0.5, 0.6, 0.5], 'surface', 'snow', 1800, 'Shake it: snow falls (shake again to stop)']],
  ['studio', 'fold', 'Paper Studio', 'Paper', 0xff8a7a, { lamp: 'Paper Lantern', art: 'Ink Print', music: 'Paper Chimes', window: 'Shoji Screen', plant: 'Paper Bonsai' },
    ['foldbed', 'Folding Screen Bed', [1.5, 1.6, 2], 'floor', 'sleep', 2200, 'A bed that folds into its screen'],
    ['mobile', 'Origami Mobile', [0.8, 0.9, 0.8], 'ceiling', 'forecast', 1800, 'Its shape forecasts tomorrow\'s weather']],
  ['suite', 'dune', 'Sunscript Suite', 'Sunscript', 0xe8b840, { lamp: 'Oil Lamp', art: 'Glyph Tablet', music: 'Sand Harp', plant: 'Date Palm Pot', chest: 'Gilded Casket' },
    ['sunmirror', 'Sun Mirror', [0.8, 1.6, 0.6], 'floor', 'grow', 2400, 'Once a day it beams sunlight on your crops: they grow a day'],
    ['sarcophagus', 'Sarcophagus Wardrobe', [0.9, 2.1, 0.6], 'floor', 'wardrobe', 2600, 'A grand wardrobe that opens the costume workshop']],
  ['tinytown', 'stomp', 'Tiny Town', 'Toytown', 0xe84a4a, { art: 'City Map', shelf: 'Skyscraper Shelf', music: 'Boombox', lamp: 'Street Lamp', rug: 'Road Rug' },
    ['playmat', 'City Playmat', [2.5, 0.2, 2], 'rug', 'toy', 2000, 'A little city of blocks: hop on the towers to topple them'],
    ['robot', 'Robot Butler', [0.7, 1.4, 0.7], 'floor', 'butler', 3000, 'Waters every garden crop each morning']],
  ['bigtop', 'carni', 'Big Top Boudoir', 'Big Top', 0xe83a5a, { lamp: 'Bulb Lamp', art: 'Circus Poster', music: 'Calliope', chest: 'Prop Trunk', plant: 'Balloon Tree' },
    ['carousel', 'Carousel Horse', [1, 2.2, 1.4], 'floor', 'ride', 2600, 'Hop on: it spins round and plays a merry tune'],
    ['fortune', 'Fortune Booth', [1, 2, 0.8], 'floor', 'hint', 2400, 'Tells you which rare catch is about right now']],
  ['cadet', 'cloud', 'Cadet Quarters', 'Cadet', 0x8ab8ff, { lamp: 'Cloud Lamp', art: 'Flight Map', music: 'Wind Chimes', window: 'Sky Window', plant: 'Air Fern' },
    ['cloudbed', 'Cloud Bed', [1.6, 1.0, 2], 'floor', 'weather', 2800, 'Sleep here and choose tomorrow\'s weather'],
    ['telescope', 'Brass Telescope', [0.8, 1.6, 0.8], 'floor', 'hint', 2200, 'Spots rare bugs and fish around the village']],
];
// The 20 slots every set fills: [slot, noun, [w, h, d], layer, verb, price, top height (surface items stack on it) | 0]
export const HOME_SLOTS = [
  ['bed', 'Bed', [1.5, 1.1, 2], 'floor', 'sleep', 1200, 0], ['sofa', 'Sofa', [2, 0.95, 0.9], 'floor', 'sit', 900, 0],
  ['chair', 'Chair', [0.6, 1.0, 0.6], 'floor', 'sit', 300, 0], ['table', 'Dining Table', [1.5, 0.78, 1], 'floor', '', 700, 0.78],
  ['side', 'Side Table', [0.6, 0.6, 0.6], 'floor', '', 350, 0.6], ['desk', 'Desk', [1.2, 0.8, 0.6], 'floor', 'desk', 800, 0.78],
  ['shelf', 'Bookcase', [1, 1.8, 0.4], 'floor', 'display', 750, 1.8], ['wardrobe', 'Wardrobe', [1, 2, 0.6], 'floor', 'wardrobe', 1100, 2],
  ['lamp', 'Floor Lamp', [0.5, 1.7, 0.5], 'floor', 'light', 450, 0], ['tlamp', 'Table Lamp', [0.35, 0.5, 0.35], 'surface', 'light', 280, 0],
  ['rug', 'Rug', [2, 0.03, 1.5], 'rug', '', 400, 0], ['art', 'Wall Art', [0.8, 0.6, 0.06], 'wall', '', 500, 0],
  ['clock', 'Clock', [0.45, 0.45, 0.08], 'wall', 'clock', 450, 0], ['plant', 'Plant', [0.5, 1.1, 0.5], 'floor', '', 300, 0],
  ['stove', 'Stove', [0.8, 1.0, 0.6], 'floor', 'cook', 1000, 0.95], ['chest', 'Chest', [0.9, 0.6, 0.5], 'floor', 'store', 600, 0.6],
  ['music', 'Radio', [0.5, 0.45, 0.3], 'surface', 'music', 700, 0], ['window', 'Window', [1, 1, 0.08], 'wall', '', 600, 0],
];
// The 80 base pieces: [key, label, builder, [w, h, d], layer, verb, price, top, group]
export const HOME_BASE = [
  // plain essentials (16)
  ['pine_bed', 'Pine Bed', 'bed', [1.5, 1.0, 2], 'floor', 'sleep', 800, 0, 'essentials'], ['bunk_bed', 'Bunk Bed', 'bunk', [1.2, 2.0, 2], 'floor', 'sleep', 1400, 0, 'essentials'],
  ['cot', 'Camp Cot', 'cot', [0.9, 0.5, 2], 'floor', 'sleep', 400, 0, 'essentials'], ['plain_sofa', 'Plain Sofa', 'sofa', [2, 0.9, 0.9], 'floor', 'sit', 600, 0, 'essentials'],
  ['armchair', 'Armchair', 'armchair', [0.9, 1.0, 0.9], 'floor', 'sit', 500, 0, 'essentials'], ['bean_bag', 'Bean Bag', 'beanbag', [0.9, 0.7, 0.9], 'floor', 'sit', 300, 0, 'essentials'],
  ['stool', 'Stool', 'stool', [0.45, 0.6, 0.45], 'floor', 'sit', 150, 0.6, 'essentials'], ['bench', 'Bench', 'bench', [1.5, 0.5, 0.5], 'floor', 'sit', 300, 0, 'essentials'],
  ['dining_table', 'Dining Table', 'table', [1.5, 0.78, 1], 'floor', '', 500, 0.78, 'essentials'], ['round_table', 'Round Table', 'roundtable', [1, 0.75, 1], 'floor', '', 450, 0.75, 'essentials'],
  ['plain_desk', 'Writing Desk', 'desk', [1.2, 0.8, 0.6], 'floor', 'desk', 550, 0.78, 'essentials'], ['bookcase', 'Bookcase', 'shelf', [1, 1.8, 0.4], 'floor', 'display', 500, 1.8, 'essentials'],
  ['dresser', 'Dresser', 'dresser', [1.2, 0.9, 0.5], 'floor', 'store', 600, 0.9, 'essentials'], ['wardrobe', 'Wardrobe', 'wardrobe', [1, 2, 0.6], 'floor', 'wardrobe', 800, 2, 'essentials'],
  ['chest', 'Storage Chest', 'chest', [0.9, 0.6, 0.5], 'floor', 'store', 400, 0.6, 'essentials'], ['coat_stand', 'Coat Stand', 'coatstand', [0.5, 1.8, 0.5], 'floor', '', 250, 0, 'essentials'],
  // kitchen and bath (12)
  ['stove', 'Kitchen Stove', 'stove', [0.8, 1.0, 0.6], 'floor', 'cook', 800, 0.95, 'kitchen'], ['fridge', 'Fridge', 'fridge', [0.8, 1.8, 0.7], 'floor', 'store', 900, 1.8, 'kitchen'],
  ['sink', 'Kitchen Sink', 'sink', [1, 0.95, 0.6], 'floor', '', 500, 0.95, 'kitchen'], ['counter', 'Counter', 'counter', [1, 0.95, 0.6], 'floor', '', 400, 0.95, 'kitchen'],
  ['island', 'Kitchen Island', 'island', [1.6, 0.95, 0.9], 'floor', '', 900, 0.95, 'kitchen'], ['kettle', 'Kettle', 'kettle', [0.3, 0.3, 0.3], 'surface', 'toy', 120, 0, 'kitchen'],
  ['toaster', 'Toaster', 'toaster', [0.35, 0.25, 0.25], 'surface', 'daily', 220, 0, 'kitchen'], ['bathtub', 'Bathtub', 'bathtub', [1.7, 0.7, 0.8], 'floor', 'bath', 1200, 0, 'kitchen'],
  ['shower', 'Shower', 'shower', [1, 2.2, 1], 'floor', 'bath', 1100, 0, 'kitchen'], ['basin', 'Wash Basin', 'basin', [0.6, 1.6, 0.45], 'floor', '', 400, 0, 'kitchen'],
  ['laundry', 'Laundry Basket', 'laundry', [0.5, 0.6, 0.5], 'floor', '', 150, 0, 'kitchen'], ['towel_rail', 'Towel Rail', 'towelrail', [0.8, 0.9, 0.3], 'floor', '', 200, 0, 'kitchen'],
  // lighting (8)
  ['ceiling_lamp', 'Ceiling Lamp', 'ceilinglamp', [0.6, 0.8, 0.6], 'ceiling', 'light', 400, 0, 'lighting'], ['fairy_lights', 'Fairy Lights', 'fairylights', [1.6, 0.4, 0.08], 'wall', 'light', 300, 0, 'lighting'],
  ['candle', 'Candle Trio', 'candle', [0.3, 0.3, 0.3], 'surface', 'light', 100, 0, 'lighting'], ['lantern', 'Lantern', 'lantern', [0.35, 0.55, 0.35], 'surface', 'light', 200, 0, 'lighting'],
  ['desk_lamp', 'Desk Lamp', 'desklamp', [0.35, 0.55, 0.35], 'surface', 'light', 250, 0, 'lighting'], ['floor_lamp', 'Floor Lamp', 'lamp', [0.5, 1.7, 0.5], 'floor', 'light', 350, 0, 'lighting'],
  ['night_light', 'Night Light', 'nightlight', [0.25, 0.3, 0.25], 'surface', 'light', 120, 0, 'lighting'], ['disco_ball', 'Disco Ball', 'discoball', [0.6, 0.9, 0.6], 'ceiling', 'toy', 900, 0, 'lighting'],
  // hobby and display (14)
  ['tank_s', 'Fish Bowl', 'fishbowl', [0.5, 0.45, 0.4], 'surface', 'aquarium', 400, 0, 'display'], ['tank_m', 'Fish Tank', 'fishtank', [1, 0.7, 0.5], 'surface', 'aquarium', 900, 0, 'display'],
  ['tank_l', 'Grand Fish Tank', 'fishtank', [1.6, 1.4, 0.6], 'floor', 'aquarium', 1800, 0, 'display'], ['terrarium', 'Bug Terrarium', 'terrarium', [0.8, 0.7, 0.5], 'surface', 'terrarium', 800, 0, 'display'],
  ['plinth', 'Relic Plinth', 'plinth', [0.6, 1.1, 0.6], 'floor', 'display', 600, 1.1, 'display'], ['glass_case', 'Glass Case', 'glasscase', [0.8, 1.5, 0.5], 'floor', 'display', 900, 0, 'display'],
  ['card_frame', 'Card Frame', 'cardframe', [0.35, 0.45, 0.05], 'wall', '', 250, 0, 'display'], ['card_wall', 'Card Wall', 'cardwall', [1.2, 1.2, 0.06], 'wall', '', 900, 0, 'display'],
  ['trophy_shelf', 'Trophy Shelf', 'trophyshelf', [1.2, 0.5, 0.3], 'wall', 'display', 700, 0, 'display'], ['sticker_board', 'Sticker Board', 'stickerboard', [1, 0.8, 0.05], 'wall', '', 400, 0, 'display'],
  ['photo_frame', 'Photo Frame', 'photoframe', [0.3, 0.35, 0.15], 'surface', '', 200, 0, 'display'], ['easel', 'Easel', 'easel', [0.8, 1.7, 0.7], 'floor', '', 500, 0, 'display'],
  ['mannequin', 'Mannequin', 'mannequin', [0.6, 1.8, 0.5], 'floor', 'wardrobe', 700, 0, 'display'], ['globe', 'Globe', 'globe', [0.5, 0.9, 0.5], 'floor', 'hint', 600, 0, 'display'],
  // play (10)
  ['toy_chest', 'Toy Chest', 'toychest', [0.9, 0.6, 0.6], 'floor', 'store', 500, 0.6, 'play'], ['game_table', 'Game Table', 'gametable', [1.2, 0.8, 1.2], 'floor', 'arcade', 900, 0.8, 'play'],
  ['rocking_horse', 'Rocking Horse', 'rockinghorse', [0.5, 1.0, 1.2], 'floor', 'ride', 700, 0, 'play'], ['trampoline', 'Trampoline', 'trampoline', [1.6, 0.6, 1.6], 'floor', 'bounce', 1200, 0, 'play'],
  ['slide', 'Slide', 'slide', [0.8, 1.6, 2.5], 'floor', 'toy', 1100, 0, 'play'], ['swing_set', 'Swing Set', 'swingset', [2.4, 2.2, 1.4], 'floor', 'bounce', 1300, 0, 'play'],
  ['ball_pit', 'Ball Pit', 'ballpit', [1.6, 0.6, 1.6], 'floor', 'toy', 900, 0, 'play'], ['sandbox', 'Sandbox', 'sandbox', [1.5, 0.35, 1.5], 'floor', 'daily', 700, 0, 'play'],
  ['dartboard', 'Dartboard', 'dartboard', [0.5, 0.5, 0.06], 'wall', 'toy', 300, 0, 'play'], ['blocks', 'Building Blocks', 'blocks', [0.8, 0.6, 0.8], 'floor', 'toy', 250, 0, 'play'],
  // utility (10)
  ['workbench', 'Workbench', 'workbench', [1.5, 0.95, 0.7], 'floor', 'desk', 900, 0.95, 'utility'], ['shed', 'Storage Shed', 'shed', [2, 2.4, 1.6], 'floor', 'store', 2000, 0, 'utility'],
  ['mailbox', 'Mailbox', 'mailbox', [0.4, 1.3, 0.4], 'floor', 'mail', 300, 0, 'utility'], ['noticeboard', 'Noticeboard', 'noticeboard', [1, 0.8, 0.06], 'wall', 'desk', 350, 0, 'utility'],
  ['calendar', 'Calendar', 'calendar', [0.4, 0.55, 0.04], 'wall', 'clock', 150, 0, 'utility'], ['wall_clock', 'Wall Clock', 'clock', [0.45, 0.45, 0.08], 'wall', 'clock', 300, 0, 'utility'],
  ['map_table', 'Map Table', 'maptable', [1.2, 0.9, 0.9], 'floor', 'hint', 900, 0.9, 'utility'], ['diary', 'Save Diary', 'diary', [0.35, 0.15, 0.3], 'surface', 'save', 200, 0, 'utility'],
  ['doorbell', 'Doorbell', 'doorbell', [0.2, 0.25, 0.08], 'wall', 'toy', 100, 0, 'utility'], ['safe', 'Safe', 'safe', [0.7, 0.8, 0.6], 'floor', 'store', 900, 0.8, 'utility'],
  // outdoor (10)
  ['picket_fence', 'Picket Fence', 'fence', [2, 0.9, 0.2], 'floor', '', 150, 0, 'outdoor'], ['hedge', 'Hedge', 'hedge', [2, 1.1, 0.7], 'floor', '', 200, 0, 'outdoor'],
  ['gate', 'Garden Gate', 'gate', [1.5, 1.2, 0.2], 'floor', '', 250, 0, 'outdoor'], ['garden_bench', 'Garden Bench', 'gardenbench', [1.6, 0.9, 0.6], 'floor', 'sit', 400, 0, 'outdoor'],
  ['picnic', 'Picnic Blanket', 'picnic', [2, 0.25, 1.6], 'rug', 'sit', 300, 0, 'outdoor'], ['campfire', 'Campfire', 'campfire', [1, 0.6, 1], 'floor', 'cook', 300, 0, 'outdoor'],
  ['well', 'Wishing Well', 'well', [1.4, 2.2, 1.4], 'floor', 'daily', 1500, 0, 'outdoor'], ['scarecrow', 'Scarecrow', 'scarecrow', [0.8, 1.9, 0.4], 'floor', '', 400, 0, 'outdoor'],
  ['bird_bath', 'Bird Bath', 'birdbath', [0.7, 0.9, 0.7], 'floor', '', 450, 0, 'outdoor'], ['lamp_post', 'Lamp Post', 'lamppost', [0.5, 2.8, 0.5], 'floor', 'light', 600, 0, 'outdoor'],
];
export const BASE_GROUPS = { essentials: 'Plain essentials', kitchen: 'Kitchen and bath', lighting: 'Lighting', display: 'Hobby and display', play: 'Play', utility: 'Utility', outdoor: 'Outdoor' };
export const VERB_LABEL = { sleep: 'Sleep', nap: 'Nap', sit: 'Sit', light: 'Switch', store: 'Open', display: 'Look', music: 'Play', cook: 'Cook', clock: 'Check time', desk: 'Collection log',
  wardrobe: 'Dress up', bounce: 'Bounce', daily: 'Collect', aquarium: 'Look', terrarium: 'Look', hint: 'Ask', weather: 'Sleep', ride: 'Ride', toy: 'Play', arcade: 'Play',
  hoop: 'Shoot', fish: 'Fish', snow: 'Shake', forecast: 'Look', grow: 'Shine', butler: 'Instruct', bath: 'Wash', mail: 'Check mail', save: 'Write diary' };

// FURNITURE: one flat list, every entry { id (catalogue id), part ('home_f_' + id), label, set ('base' | set id), fr, slot, builder,
//   size [w,h,d] metres, layer: floor | surface | wall | rug | ceiling, verb, price, top, group, accent, desc }
export const FURNITURE = [];
export const FURN = new Map();
const lc = (s) => s.charAt(0).toLowerCase() + s.slice(1);
for (const [setId, fr, name, word, accent, nouns, sigA, sigB] of HOME_SETS) {
  for (const [slot, noun, size, layer, verb, price, top] of HOME_SLOTS) {
    const nn = nouns[slot] || noun; const label = nn.toLowerCase().startsWith(word.toLowerCase() + ' ') ? nn : `${word} ${nn}`;
    FURNITURE.push({ id: setId + '_' + slot, label, set: setId, fr, slot, builder: slot, size, layer, verb, price, top, group: setId, accent,
      desc: `${nouns[slot] || noun} from the ${name} set${verb ? ` (${lc(VERB_LABEL[verb] || verb)})` : ''}` });
  }
  for (const [i, s] of [sigA, sigB].entries()) {
    const [key, label, size, layer, verb, price, desc] = s;
    FURNITURE.push({ id: setId + '_' + key, label, set: setId, fr, slot: i ? 'sigB' : 'sigA', builder: key, size, layer, verb, price, top: 0, group: setId, accent, desc: desc + ` (${name} signature)`, signature: true });
  }
}
for (const [key, label, builder, size, layer, verb, price, top, group] of HOME_BASE) {
  FURNITURE.push({ id: 'base_' + key, label, set: 'base', fr: 'meadow', slot: builder, builder, size, layer, verb, price, top, group, accent: 0xc48a52,
    desc: `${BASE_GROUPS[group]}: ${lc(label)}${verb ? ` (${lc(VERB_LABEL[verb] || verb)})` : ''}` });
}
FURNITURE.push(...collectionFurniture(VERB_LABEL));
for (const f of FURNITURE) { f.part = 'home_f_' + f.id; FURN.set(f.id, f); }
export const furn = (id) => FURN.get(id) || FURN.get(String(id || '').replace(/^home_f_/, '')) || null;
export const SET_NAME = Object.fromEntries([['base', 'Base range'], ...Object.entries(COLLECTIONS).map(([id,row])=>[id,row[0]]), ...HOME_SETS.map((s) => [s[0], s[2]])]);

// ------------------------------------------------------------------ prop helpers and option lists (ids mirror the kit data)
const T = (label, d, tip) => ({ type: 'text', label, default: d, tip });
const N = (label, d, min, max, step, tip) => ({ type: 'number', label, default: d, min, max, step, tip });
const S = (label, options, d, tip) => ({ type: 'select', label, options, default: d, tip });
const BO = (label, d, tip) => ({ type: 'bool', label, default: d, tip });
const opts = (s) => s.split(';').map((x) => { const [value, label] = x.split('='); return { value, label: label || value }; });
const FINISH_IDS = 'wall_cream=Cream Plain;wall_mint=Mint Plain;wall_sky=Sky Plain;wall_blush=Blush Plain;wall_lemon=Lemon Plain;wall_slate=Slate Plain;wall_stripe=Candy Stripe;wall_gingham=Gingham;wall_polka=Polka Dot;wall_brick=Red Brick;wall_timber=Half Timber;wall_tile=Kitchen Tile;wall_stone=Stone Wall;wall_clover=Daisy Paper;wall_bunk9=Hull Panels;wall_ember=Castle Blocks;wall_cabin=Ship Planks;wall_brass=Copper Pipes;wall_manor=Velvet Damask;wall_canopy=Bamboo Wall;wall_neon=Neon Grid;wall_club=Locker Stripes;wall_nook=Biscuit Tiles;wall_chalet=Log Cabin;wall_studio=Shoji Grid;wall_suite=Glyph Sandstone;wall_tinytown=Skyline Print;wall_bigtop=Big Top Stripes;wall_cadet=Cloud Paper;wall_star=Starry Night;floor_pine=Pine Planks;floor_oak=Oak Planks;floor_walnut=Walnut Planks;floor_white=Whitewash Planks;floor_carpet_red=Red Carpet;floor_carpet_blue=Blue Carpet;floor_carpet_green=Moss Carpet;floor_carpet_cream=Cream Carpet;floor_checker=Checker Tile;floor_tile=Terracotta Tile;floor_stone=Flagstone;floor_weave=Woven Mat;floor_grass=Lawn;floor_sand=Sand;floor_clover=Meadow Boards;floor_bunk9=Deck Plating;floor_ember=Great Hall Stone;floor_cabin=Deck Boards;floor_brass=Parlour Parquet;floor_manor=Haunted Boards;floor_canopy=Leaf Litter;floor_neon=Light-up Tiles;floor_club=Court Floor;floor_nook=Gingerbread Tile;floor_chalet=Snowy Rug Boards;floor_studio=Tatami Weave;floor_suite=Sun Mosaic;floor_tinytown=Road Map;floor_bigtop=Sawdust Ring;floor_cadet=Cloud Carpet';
const FIN_OPTS = opts(FINISH_IDS);
export const HOME_WALL_OPTS = FIN_OPTS.filter((o) => o.value.startsWith('wall_')), HOME_FLOOR_OPTS = FIN_OPTS.filter((o) => o.value.startsWith('floor_'));
const WATER_OPTS = opts('pond=Pond;river=River;sea=Sea;lake=Lake;bog=Bog;canal=Canal;ice=Ice hole;oasis=Oasis;soup=Soup pot;ink=Ink pool;sky=Sky pool');
const HOST_OPTS = opts('flower=Flower patch;grass=Long grass;tree=Tree stump;rock=Rocks;lamp=Lamp;water=Reeds by water;crop=Crop row;sand=Sand;snow=Snow');
const VILLAGER_NAMES = ['Pippa', 'Bramble', 'Tock', 'Juniper', 'Dash', 'Marigold', 'Nimbus', 'Wren', 'Fennel', 'Cobble', 'Quill', 'Sprocket', 'Thistle', 'Pearl', 'Moss', 'Wick', 'Bobbin', 'Pith', 'Burr', 'Drift', 'Finch', 'Fable', 'Nib', 'Clover'];
const PERS_OPTS = opts('auto=From the name;sunny=Sunny;snoozy=Snoozy;brainy=Brainy;sporty=Sporty;fancy=Fancy;grumbly=Grumbly;tinker=Tinker;dreamy=Dreamy');
const SPOT_OPTS = opts('home=Home (sleeps here);plaza=Plaza;bench=Bench;pond=Pond;garden=Garden;shop=Shop;museum=Museum;field=Field');
const CROP_OPTS = opts('=Empty;crop_turnip=Turnip;crop_carrot=Carrot;crop_potato=Potato;crop_tomato=Tomato;crop_pumpkin=Pumpkin;crop_strawberry=Strawberry;crop_sunflower=Sunflower;crop_wheat=Wheat;crop_corn=Corn;crop_apple_tree=Apple Tree;crop_moonflower=Moonflower');

// ------------------------------------------------------------------ meshes: from the kit (placeholder + kit load while it is not loaded yet)
let kitAsked = false;
const askKit = () => { if (kitAsked) return; kitAsked = true; try { ensureKits(['home'])?.catch?.(() => { kitAsked = false; }); } catch (e) { kitAsked = false; } };
function placeholder(part, kit, size) {
  const [w, h, d] = size; const g = new THREE.Group();
  try { const m = kit.roundedBox(Math.max(0.2, w), Math.max(0.05, h), Math.max(0.2, d), Math.min(0.08, h / 3, w / 4), 0xe8d4b0); g.add(m); } catch (e) {}
  g.userData.homeStub = true; return g;
}
const meshFor = (sizeOf) => (part, kit) => {
  const K = getKit('home');
  if (K?.partMesh) { try { const m = K.partMesh(part.type, part, kit); if (m) return m; } catch (e) { console.error('[home mesh ' + part.type + ']', e); } }
  else askKit();
  return placeholder(part, kit, sizeOf(part));
};
const P = (part) => part?.props || {};
const pn = (part, k, d, lo, hi) => { const v = Number(P(part)[k]); return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d; };

// ------------------------------------------------------------------ the entity: a thin shell, the kit controller does the work
class HomeThing extends Entity {
  constructor(part, ctx, kind) {
    const shell=kind==='structure'||(kind==='room'&&part.type?.startsWith('home_house_'));
    const object3D=shell?ctx?.kits?.home?.structureMesh?.(part,ctx):undefined;
    super(part, ctx,{object3D});
    if(shell)this.noBatch=true;
    this.isHome = true; this.homeKind = kind; this.c = null;
    try { this.c = ctx?.kits?.home?.attach?.(kind, this) || null; } catch (e) { console.error('[home attach ' + kind + ']', e); }
  }
  get interact() { return this.c?.interact || null; }
  dispose() { try { this.c?.dispose?.(); } catch (e) {} this.c = null; }
}
const make = (kind) => (part, ctx) => new HomeThing(part, ctx, kind);
const TAGS = (...t) => ['home', 'cosy', 'kit:home', ...t];
const KIT = 'home';

// ------------------------------------------------------------------ the cosy parts
const PLOT = {
  id: 'home_plot', category: 'items', kit: KIT, label: 'Home Plot', tags: TAGS('plot', 'decorate', 'house', 'garden'),
  description: 'Your home. Players decorate it in play: grid or free placement, turning, stacking on tables, wall items, rugs, wall and floor finishes, undo. It also runs the day clock, hands out the cosy tools and a starting purse.',
  size: [12, 0.9, 10], scaleMode: 'none', max: 4, editorHint: 'Size it with the Width / Depth props; put furniture inside to make the starting layout',
  sizeFor: (part) => [pn(part, 'w', 12, 4, 32), 0.9, pn(part, 'd', 10, 4, 32)],
  props: {
    name: T('Name', 'My Plot', 'Shown on the sign and in Decorate. A duplicate name gets a numbered layout.'),
    w: N('Width (m)', 12, 4, 32, 0.5, 'Inside size, left to right'), d: N('Depth (m)', 10, 4, 32, 0.5, 'Inside size, front to back'),
    fence: BO('Picket fence', true, 'A fence on three sides (the front stays open); wall items can hang on it'),
    layout: S('Starting layout', opts('none=Empty;starter=Starter (bed, table, chest, campfire);cosy=Cosy cottage (Clover set)'), 'starter', 'Applied on first entry to an empty plot. Extra pieces that do not fit go into Storage.'),
    furniture: S('Furniture', opts('owned=Bought pieces only (game);free=Every piece, free (sandbox)'), 'owned', 'Game: players place what they bought or were given. Sandbox: the whole catalogue is free to place'),
    storage: S('Start storage', opts('starter=Starter pieces;empty=Empty'), 'starter', 'A few starter pieces in storage on the first visit'),
    sparks: N('Starting sparks', 500, 0, 99999, 50, 'Given once per save, to spend at the shops'),
    tools: S('Tools', opts('all=All four;none=None (buy them);rod=Fishing rod;net=Bug net;shovel=Shovel;can=Watering can'), 'all', 'Cosy tools handed out at the start (players can also buy them at a general store)'),
    dayMinutes: N('Day length (min)', 24, 0, 240, 1, 'Real minutes per in-game day; 0 = the clock stands still. Sleeping in a bed always skips to morning'),
    startHour: N('Start hour', 8, 0, 23, 1, 'Time of day when play starts'),
    weather: S('Weather', opts('daily=A new weather every day;level=Keep the level weather'), 'daily', 'Rain grows crops and brings rain-only fish and bugs'),
    climate: S('Climate', opts('mild=Mild (rain, fog, wind);snowy=Snowy;dry=Dry (mostly sunny)'), 'mild', 'Which weathers the days roll'),
    sets: T('Shop sets', 'all', 'Furniture sets shops sell here: all, or a list like clover, cabin, neon (base pieces always)'),
    maxItems: N('Max pieces', 80, 5, 200, 5, 'How many pieces one home holds (keeps big homes fast)'),
    decorate: BO('Decorate anywhere inside', true, 'Show the Decorate prompt anywhere in the plot (else only rooms)'),
    adopt: BO('Adopt furniture inside', true, 'Furniture you put inside in the editor becomes the movable starting layout'),
  },
  buildMesh: meshFor((part) => [pn(part, 'w', 12, 4, 32), 0.9, pn(part, 'd', 10, 4, 32)]),
  colliders: () => [],
  create: make('plot'),
};
const ROOM = {
  id: 'home_room', category: 'items', kit: KIT, label: 'Room', tags: TAGS('room', 'house', 'interior', 'wallpaper', 'floor'),
  description: 'An indoor room with a cut-away front wall and a door gap. Decorate inside it in play; wallpaper and flooring change its walls and floor.',
  size: [8, 3.2, 6], scaleMode: 'none', editorHint: 'Size with Width / Depth / Height; furniture you put inside is its starting layout',
  sizeFor: (part) => [pn(part, 'w', 8, 4, 24), .2+pn(part, 'h', 3, 2.4, 8), pn(part, 'd', 6, 4, 24)],
  props: {
    name: T('Name', 'Room', 'Shown in decorate mode. Rooms from old saves retain name-based layouts.'),
    independent: BO('Independent layout', true, 'New rooms and copies keep separate furnishings. Turn off to share by name.'),
    shareName: {...T('Layout name', '', 'Use the same label on each room to share a layout. Blank uses the room name.'),showIf:p=>p.props?.independent===false},
    w: N('Width (m)', 8, 4, 24, 0.5, 'Outside width'), d: N('Depth (m)', 6, 4, 24, 0.5, 'Outside depth'), h: N('Height (m)', 3, 2.4, 8, 0.1, 'Wall height'),
    door: S('Door', opts('front=Front;back=Back;left=Left;right=Right;none=No door'), 'front', 'Where the doorway is'),
    cutaway: BO('Cut-away front', true, 'A low front wall so the camera sees in'),
    wall: S('Wallpaper', HOME_WALL_OPTS, 'wall_cream', 'Starting wallpaper (players can change it with finishes)'),
    ...roomFaces(HOME_WALL_OPTS),
    floor: S('Flooring', HOME_FLOOR_OPTS, 'floor_oak', 'Starting floor'),
    furniture: S('Furniture',opts('plot=Follow the plot;owned=Owned pieces;free=Every piece, free'),'plot','Follow the first plot when present, use storage and shopping, or decorate for free.'),
    sets:T('Catalogue sets','plot','Follow the plot, use all, or list sets such as village, luxury. Base pieces are always included.'),
    maxItems:N('Max pieces',0,0,200,1,'Zero follows the plot limit, or 80 without a plot. Existing furniture stays in place.'),
    decorate: BO('Decorate inside', true, 'Players can decorate this room'),
    adopt: BO('Adopt furniture inside', true, 'Furniture inside becomes the movable starting layout'),
  },
  buildMesh: meshFor((part) => [pn(part, 'w', 8, 4, 24), 0.2, pn(part, 'd', 6, 4, 24)]),
  colliders: (part) => roomColliders(part,box),
  create: make('room'),
};

const POND = {
  id: 'home_fishing_spot', category: 'water', kit: KIT, label: 'Fishing Pond', tags: TAGS('fishing', 'fish', 'pond', 'water'),
  description: 'A pond (or a marker on your own water) where fish shadows swim. Equip the Fishing Rod: hold attack to cast, wait for the bite, press, then reel. Which fish come depends on the water, the time and the weather.',
  size: [6, 0.4, 6], scaleMode: 'none',
  sizeFor: (part) => { const r = pn(part, 'radius', 3, 1.5, 12); return [r * 2, 0.4, r * 2]; },
  props: {
    radius: N('Radius (m)', 3, 1.5, 12, 0.5, 'Size of the pond (or of the fishing area on your own water)'),
    water: S('Water', WATER_OPTS, 'pond', 'Which fish live here: each of the 11 waters has its own fish'),
    pond: BO('Draw a pond', true, 'Off: just a fishing marker, for a lake or river you built from water parts'),
    stock: N('Shadows', 4, 1, 12, 1, 'How many fish shadows swim at once (more in rain)'),
    pool: T('Fish list', 'auto', 'auto = by water; a franchise (e.g. tide) for its fish only; or fish ids separated by commas'),
    guaranteed: T('Special fish', '', 'A fish id that turns up a quarter of the time (e.g. fish_moon_koi)'),
  },
  buildMesh: meshFor((part) => { const r = pn(part, 'radius', 3, 1.5, 12); return [r * 2, 0.3, r * 2]; }),
  colliders: () => [],
  create: make('pond'),
};
const BUGSPOT = {
  id: 'home_bug_spot', category: 'items', kit: KIT, label: 'Bug Spot', tags: TAGS('bugs', 'insects', 'net', 'catch'),
  description: 'Flowers, a stump, rocks, a lamp or reeds where bugs turn up by time and weather. Walk up slowly (or tiptoe) and swing the Bug Net.',
  size: [2, 1, 2], scaleMode: 'uniform',
  props: { host: S('Kind', HOST_OPTS, 'flower', 'Different bugs like different spots'), count: N('Bugs at once', 2, 1, 6, 1, 'Up to this many bugs here at a time') },
  buildMesh: meshFor(() => [2, 0.8, 2]),
  colliders: (part) => (P(part).host === 'rock' ? [box(1.6, 0.5, 1.2)] : P(part).host === 'tree' ? [cyl(0.5, 0.7)] : P(part).host === 'lamp' ? [cyl(0.15, 2.4)] : []),
  create: make('bugs'),
};
const DIG = {
  id: 'home_dig_field', category: 'items', kit: KIT, label: 'Dig Field', tags: TAGS('dig', 'shovel', 'fossil', 'treasure'),
  description: 'Star-shaped cracks appear here every morning. Dig them with the Shovel for fossils (five skeletons), relics and treasure.',
  size: [8, 0.1, 6], scaleMode: 'none', sizeFor: (part) => [pn(part, 'w', 8, 2, 32), 0.1, pn(part, 'd', 6, 2, 32)],
  props: { w: N('Width (m)', 8, 2, 32, 0.5, 'Field size'), d: N('Depth (m)', 6, 2, 32, 0.5, 'Field size'), cracks: N('Cracks a day', 3, 1, 12, 1, 'New star cracks each morning') },
  buildMesh: meshFor((part) => [pn(part, 'w', 8, 2, 32), 0.06, pn(part, 'd', 6, 2, 32)]),
  colliders: () => [],
  create: make('dig'),
};
const GARDEN = {
  id: 'home_garden_bed', category: 'items', kit: KIT, label: 'Garden Bed', tags: TAGS('garden', 'farm', 'crops', 'plant', 'seeds'),
  description: 'Tilled tiles for the 24 crops: plant seeds, water them with the can (rain waters everything), harvest after a few in-game days.',
  size: [4.3, 0.3, 2.3], scaleMode: 'none', sizeFor: (part) => [pn(part, 'cols', 4, 1, 12) + 0.3, 0.3, pn(part, 'rows', 2, 1, 12) + 0.3],
  props: {
    cols: N('Columns', 4, 1, 12, 1, 'Tiles across (1 m each)'), rows: N('Rows', 2, 1, 12, 1, 'Tiles deep'),
    soil: S('Soil', opts('grass=Garden soil;sand=Sand (cactus pears);snow=Snow (frostberries);dirt=Plain dirt'), 'grass', 'Some crops only grow in special soil'),
    crop: S('Already growing', CROP_OPTS, '', 'Start with this crop planted in every tile'),
    name: T('Name', 'bed', 'Beds with different names keep separate crops'),
  },
  buildMesh: meshFor((part) => [pn(part, 'cols', 4, 1, 12) + 0.3, 0.3, pn(part, 'rows', 2, 1, 12) + 0.3]),
  colliders: () => [],
  create: make('garden'),
};
const SHOP = {
  id: 'home_shop', category: 'items', kit: KIT, label: 'Village Shop', tags: TAGS('shop', 'store', 'buy', 'sell', 'furniture'),
  description: 'A stall with a shopkeeper. Its stock changes every day (furniture, finishes, seeds, tools, or a travelling cart of signature pieces) and it buys your catches: one Hot Item a day sells for 1.5x.',
  size: [3, 2.6, 2], scaleMode: 'none',
  props: {
    name: T('Name', 'Shop', 'Shown on the sign'), preset: S('Sells', opts('furniture=Furniture;seasonal=Seasonal furnishings;general=General store (tools, seeds);seeds=Seeds;finishes=Wallpaper and flooring;travelling=Travelling cart (rare)'), 'furniture', 'What the stock is drawn from'),
    keeper: S('Shopkeeper', VILLAGER_NAMES, 'Tock', 'Who stands behind the counter'),
    rotate: S('New stock', opts('day=Every day;never=Never (fixed stock)'), 'day', 'Rotating stock gives players a reason to come back'),
    stock: T('Extra stock', '', 'Always for sale: ids with prices, e.g. clover_bed:900, seed_pumpkin:40'),
    discount: N('Discount %', 0, 0, 90, 5, 'Cheaper prices'), open: N('Opens at', 6, 0, 23, 1, 'Hour'), close: N('Closes at', 22, 1, 24, 1, 'Hour'),
  },
  buildMesh: meshFor(() => [3, 2.6, 2]),
  colliders: () => [box(3, 1.05, 0.8, [0, 0, 0.35])],
  create: make('shop'),
};
const MUSEUM = {
  id: 'home_museum', category: 'items', kit: KIT, label: 'Museum Desk', tags: TAGS('museum', 'donate', 'collection'),
  description: 'The curator takes donations of every new fish, bug and find, keeps the collection log and hands out rewards at milestones (10, 25, 50, 80, 110, all).',
  size: [2.4, 1.2, 1.4], scaleMode: 'none',
  props: { name: T('Name', 'Village Museum', 'Shown on the sign'), curator: S('Curator', VILLAGER_NAMES, 'Quill', 'Who sits at the desk') },
  buildMesh: meshFor(() => [2.4, 1.2, 1.4]),
  colliders: () => [box(2.2, 1.05, 0.7, [0, 0, 0.3])],
  create: make('museum'),
};
const exhibit = (id, label, kind, desc) => ({
  id, category: 'items', kit: KIT, label, tags: TAGS('museum', 'exhibit', kind), description: desc,
  size: [3, 2, 1.2], scaleMode: 'none', sizeFor: (part) => [pn(part, 'w', 3, 1.5, 12), 2, 1.2],
  props: { w: N('Width (m)', 3, 1.5, 12, 0.5, 'Exhibit width'), show: T('Show', 'auto', 'auto = the newest donations; or one id to show only that') },
  buildMesh: meshFor((part) => [pn(part, 'w', 3, 1.5, 12), 2, 1.2]),
  colliders: (part) => [box(pn(part, 'w', 3, 1.5, 12), 2, 1.1)],
  create: make(kind),
});
const TANK = exhibit('home_museum_tank', 'Museum Fish Tank', 'tank', 'A long tank where donated fish swim.');
const VIV = exhibit('home_museum_vivarium', 'Museum Vivarium', 'vivarium', 'A glass case where donated bugs flutter and crawl.');
const PLINTH = exhibit('home_museum_plinth', 'Museum Plinths', 'plinth', 'Plinths that show donated fossils, relics and treasure.');
const VILLAGER = {
  id: 'home_villager', category: 'characters', kit: KIT, label: 'Villager', tags: TAGS('villager', 'npc', 'friend', 'neighbour'), npc: true,
  description: 'A neighbour with a personality and a daily schedule (sleep, garden, fish, chat...). Talk every day, give gifts and do their requests to raise friendship (10 hearts); friends send mail and gifts.',
  size: [0.8, 1.7, 0.8], scaleMode: 'uniform',
  props: {
    name: S('Who', VILLAGER_NAMES, 'Pippa', 'Each name has its own look and personality (or type any name in a level file)'),
    personality: S('Personality', PERS_OPTS, 'auto', 'Sets their schedule, what they like and what they ask for'),
    arrive: N('Move in on day', 1, 1, 365, 1, 'This neighbour appears at dawn on this day'),
    home: T('Home spot', '', 'Name of a Villager Spot of kind Home where they sleep (else where you placed them)'),
  },
  buildMesh: meshFor(() => [0.8, 1.7, 0.8]),
  colliders: () => [],
  create: make('villager'),
};
const SPOT = {
  id: 'home_spot', category: 'items', kit: KIT, label: 'Villager Spot', tags: TAGS('villager', 'spot', 'schedule', 'marker'),
  description: 'A named place villagers walk to on their schedules: home, plaza, bench, pond, garden, shop, museum or field. Invisible in play.',
  size: [1, 0.2, 1], scaleMode: 'none',
  props: { kind: S('Kind', SPOT_OPTS, 'plaza', 'Which schedule blocks use it'), name: T('Name', 'plaza', 'A villager whose Home spot is this name sleeps here') },
  buildMesh: meshFor(() => [1, 0.2, 1]), colliders: () => [], create: make('spot'),
};
const BOARD = {
  id: 'home_noticeboard', category: 'items', kit: KIT, label: 'Noticeboard', tags: TAGS('noticeboard', 'requests', 'news'),
  description: 'Shows the day, tomorrow\'s weather, the shops\' Hot Item and every villager\'s request.',
  size: [1.6, 2.2, 0.4], scaleMode: 'uniform', props: {
    town: BO('Town goals', false, 'Enable daily tasks and a shared town rank. Gives tools on levels without a plot.'),
    ceremony: BO('Rank 3 ceremony', false, 'Offer a level victory at this board when the town reaches rank 3'),
    festivalDays: N('Days between festivals', 7, 1, 60, 1, 'Fish, bug, dig and harvest contests in rotation'),
    reward: N('Daily task sparks', 50, 1, 9999, 1, 'Reward per task'),
    dayMinutes: N('Minutes per day', 20, 1, 240, 1, 'Used in towns without a Home Plot'),
  },
  buildMesh: meshFor(() => [1.6, 2.2, 0.4]), colliders: () => [box(1.4, 2, 0.2)], create: make('board'),
};
const MAILBOX = {
  id: 'home_mailbox', category: 'items', kit: KIT, label: 'Mailbox', tags: TAGS('mail', 'letters', 'gifts'),
  description: 'Letters and gifts from villagers who like you arrive each morning.',
  size: [0.4, 1.3, 0.4], scaleMode: 'uniform', props: {},
  buildMesh: meshFor(() => [0.4, 1.3, 0.4]), colliders: () => [cyl(0.2, 1.2)], create: make('mailbox'),
};

// ------------------------------------------------------------------ furniture parts (400)
function furnCols(f,part) {
  const mode=part?.props?.solidity;
  if(mode==='pass through')return [];
  if(mode==='full box')return [box(...f.size)];
  if(mode==='top only')return [box(f.size[0],.08,f.size[2],[0,(f.top||f.size[1])-.08,0],{oneWay:true})];
  const [w, h, d] = f.size;
  if(f.id==='stomp_city_model_table')return [box(1.56,.824,1.065)];
  if(f.verb==='bounce'&&part?.props?.springMode==='on landing'){
    const h=padHeight(f),y=h-.055;
    if(f.id==='canopy_vineswing')return [box(.832,.055,.351,[0,y,0],{oneWay:true})];
    if(f.id==='base_swing_set')return [-1,1].map(side=>box(.61,.055,.351,[side*.54,y,0],{oneWay:true}));
    if(f.id==='clover_springsofa')return [box(1.91,.055,.83,[0,y,0],{oneWay:true})];
    if(h>.06)return [cyl(padRadius(f),.055,[0,y,0],{oneWay:true})];
  }
  if(f.id==='stomp_bus_bed')return [box(1.466,1.205,2.274),box(1.25,.065,.453,[0,1.205,-.785])];
  if(f.id==='gloom_coffin_bed'){
    return [box(.969,.439,1.038,[0,0,-.589]),box(.721,.44,1.226,[0,0,.495]),
      box(.746,.339,.15,[0,.439,-1.047])];
  }
  if(f.id==='ember_secretcase'){
    return [...[-1,1].map(side=>box(.166,2.113,.459,[side*.517,0,0])),
      box(1.2,.087,.476,[0,2.113,0]),box(.87,2.113,.385,[0,0,-.019],{homeLeaf:true})];
  }
  if(f.id==='studio_foldbed'){
    return [box(1.5,1.6,.445,[0,0,-.777]),
      box(1.365,.491,1.549,[0,0,.212],{homeLeaf:true})];
  }
  if (f.layer === 'rug' || f.layer === 'wall' || f.layer === 'ceiling') return [];
  if (f.verb === 'bounce' || f.layer === 'surface' && h < 0.4) return [];
  if (f.builder==='sofa'||f.builder==='armchair'){
    return [box(w,.40,d),box(w-.4,.14,d-.3,[0,.4,.06]),box(w-.36,h-.02,.22,[0,0,-d/2+.11]),
      ...[-1,1].map(side=>box(.18,.72,d,[side*(w/2-.09),0,0]))];
  }
  if(f.builder==='chair')return [box(w,.46,d),box(w-.08,.06,d-.1,[0,.46,.01]),box(w-.06,h,.05,[0,0,-d/2+.04])];
  if(f.builder==='tlamp'){
    const shade=cyl(.15,.2,[0,h-.2,0]);
    shade.top=(u,v)=>Math.max(.08,Math.min(1,3.33*(1-Math.hypot(u,v))));
    return [cyl(.092,.2),cyl(.016,h-.19,[0,.19,0]),shade];
  }
  if(f.builder==='desk')return [box(w,f.top||h,d)];
  if (f.top > 0) return [box(w * 0.96, f.top, d * 0.96)];
  if (f.verb === 'sit' || f.verb === 'sleep' || f.verb === 'nap' || f.verb === 'weather') return [box(w * 0.9, Math.min(h, Math.max(0.35, h * 0.45)), d * 0.9)];
  return [box(w * 0.9, h * 0.98, d * 0.9)];
}
const beat=prop=>({...prop,showIf:p=>p.props?.cabinet==='Beat Tapper'});
const furnitureFields=f=>({
    solidity:S('Collision',['automatic','pass through','full box','top only'],'automatic','Use the furniture shape, walk through it, make it a block or jump up through the top.'),
    variant:f.builder==='collection'?
      S('Colours',opts('0=Classic;1=Alt colour;2=Bright;3=Fair'),0,'Makers can place a Fair piece directly. Award the finish in Rules to unlock it on other pieces.'):
      S('Colours',opts('0=Classic;1=Alt colour;2=Bright'),0,'Three colourways per piece'),
    ...(f.verb==='bounce'?{
      springMode:S('Trigger',['on use','on step','on landing'],'on use','Use always works. Step fires once per visit. Landing springs on each new touchdown.'),
      springPower:N('Launch speed',f.id==='bunk9_gravpad'?24:18,3,32,.5,'Upward launch speed in metres per second. Holding jump adds lift.'),
      springOutput:{type:'channel',label:'On launch',tip:'Pulse whenever the player launches from this piece.',default:''}
    }:{}),
    ...(f.id==='stomp_city_model_table'?{
      targetSignal:{type:'channel',label:'On stomp',tip:'Pulse on a landing or manual stomp.',default:''}
    }:{}),
    ...(f.id==='studio_foldbed'||f.id==='ember_secretcase'?{
      homeOpen:BO(f.id==='studio_foldbed'?'Start folded away':'Start open',false,'Automatic collision frees the opening when the hinges have parked. Full box stays solid.'),
      homeOutput:{type:'channel',label:'Folded state',tip:'Switch on when fully folded away and off when closed. Reserve this output for the moving piece.',default:''},
    }:{}),
    ...(f.id==='tinytown_playmat'?{
      targetSignal:{type:'channel',label:'City down',tip:'Pulse after toppling all five towers. Use the mat again to rebuild.',default:''},
    }:{}),
    ...(f.verb==='ride'||f.id==='base_slide'?{
      ...(f.verb==='ride'?{rideTime:N('Ride time (s)',6.4,2,24,.2,'Move, jump or use the ride again to hop off early.')}:{ }),
      rideDone:{type:'channel',label:'Finish ride',tip:'Pulse this channel after a full ride. Leaving early cancels the pulse.',default:''}
    }:{}),
    ...(f.id==='clover_beehive'?{
      pollinationRadius:N('Pollination reach (m)',4,0,20,.5,'Adds one crop to the first harvest in range from each bed per day. Extra hives extend coverage. Zero turns off the bonus.')
    }:{}),
    ...(f.verb==='arcade'?{
      cabinet:S('Game',['Spark Stack','Beat Tapper'],'Spark Stack','Play the timing game or a three-lane rhythm challenge.'),
      song:beat(T('Song or ID','','Mark a Beat Tapper lane in Music Room. Use @level for the selected level song or leave blank for the house chart.')),
      board:beat(T('Score board','','Use a common board name to share high scores with another cabinet.')),
      practicePercent:beat(N('Practice speed (%)',75,40,95,5,'Rehearsals run more slowly and do not submit scores.')),
      tapOffset:beat(N('Timing offset (ms)',0,-250,250,5,'Adjust this cabinet’s timing in addition to the player’s calibration.')),
      medals:beat(BO('Award medals',true,'Record medals with the score.')),
      tournament:beat(T('Tournament date','','Optional calendar date YYYY-MM-DD for a one-day board.')),
      target:beat(N('Target score',0,0,999999,1,'Reach the target to pulse a channel. Zero disables the target.')),
      targetSignal:beat({type:'channel',label:'Target channel',tip:'Pulse once per round when the player reaches the target score.',default:''}),
    }:{}),
    ...(f.verb==='music'?{
      song:T('Song','','Song name or ID from Music Room. Leave blank for the first song, or a music-box tune when none is saved.'),
      speaker:S('Playback',['level','local'],'level','Level replaces the background tune. Local keeps the level music running and fades with distance and walls.'),
      speakerRange:{...N('Hearing range (m)',8,2,45,.5,'Full volume near the instrument, silent beyond this distance.'),showIf:p=>p.props?.speaker==='local'},
      autoplay:{...BO('Play when nearby',false,'Start the local speaker on the first visit. The player can turn it off.'),showIf:p=>p.props?.speaker==='local'},
      ...(f.id==='luxury_piano'||f.builder==='piano'?{keyboard:BO('Playable keyboard',true,'Open the keys on use, or switch the saved song directly.')}:{})
    }:{}),
    ...(f.form==='stand'&&(f.model==='pie'||f.model==='loaf')?{
      recipe:T('Daily special',f.model==='pie'?'cake':'toast','Choose cake, toast, honey or meal. Unknown recipes serve the house special.')
    }:{}),
    ...(f.verb === 'light' ? { lit: BO('Lit', true, 'Initial state for manual lamps'),
      lightMode:S('Switch',['manual','after sunset','daytime','nearby','channel'],'manual','Automatic lamps follow the level clock, player or signal.'),
      lightChannel:{type:'channel',label:'Light channel',tip:'Keep the lamp lit while this channel is on.',default:'A',showIf:p=>p.props?.lightMode==='channel'},
      lightRange:{...N('Reach (m)',5,1,40,.5,'The lamp lights up when the player comes this close.'),showIf:p=>p.props?.lightMode==='nearby'},
      lightOutput:{type:'channel',label:'Send switch state',tip:'Switch this channel on or off when the player toggles the lamp.',default:'',showIf:p=>!p.props?.lightMode||p.props.lightMode==='manual'} } : {}),
});
const FURN_DEFS = FURNITURE.map((f) => ({
  id: f.part, category: 'items', kit: KIT, label: f.label, description: f.desc, homeFurniture: f.id,
  tags: TAGS('furniture', 'decor', f.set === 'base' ? f.group : f.set, f.slot, f.layer, f.verb || 'decor', f.fr,...[f.also,f.previous].filter(Boolean)),
  size: f.size.slice(), scaleMode: 'uniform', scaleLimits: [0.25, 6],
  props:furnitureFields(f),
  buildMesh: meshFor(() => f.size),
  colliders: (part) => furnCols(f,part),
  create: make('furniture'),
}));

// ------------------------------------------------------------------ the four cosy tools (gear_home_*): the kit reads attack while held
const noop = () => {};
const toolMesh = (kind) => (k) => {
  const g = new THREE.Group(); const wood = 0x9a6a3a;
  if(kind!=='can')g.add(k.cyl(0.025, 0.03, kind === 'rod' ? 1.3 : 0.9, wood, 8));
  if (kind === 'rod') { const reel = k.cyl(0.06, 0.06, 0.05, 0xd8d8e0, 12); reel.rotation.z = Math.PI / 2; reel.position.y = 0.25; g.add(reel); const tip = k.sphere(0.035, 0xe84a4a); tip.position.y = 1.3; g.add(tip); }
  else if (kind === 'net') { const ring = k.torus(0.2, 0.02, 0xd8d8e0); ring.position.y = 1.08; g.add(ring); const bag = k.cone(0.19, 0.35, 0xf2f2f2, 10); bag.rotation.x = Math.PI; bag.position.y = 1.08; g.add(bag); }
  else if (kind === 'shovel') { const blade = k.roundedBox(0.22, 0.28, 0.04, 0.03, 0xa8b0b8); blade.position.y = 0.9; g.add(blade); const grip = k.box(0.18, 0.04, 0.04, wood); grip.position.y = -0.02; g.add(grip); }
  else {
    // Grip the rear handle and point the spout toward the watered tile.
    const can=k.cyl(.13,.15,.24,0x5aa8e8,14);
    can.position.set(0,-.134,.145);
    const lid=k.cyl(.138,.138,.027,0x3a88c8,14);
    lid.position.set(0,.09,.145);
    const loop=k.torus(.09,.018,0x3a88c8);
    loop.rotation.y=Math.PI/2;loop.position.y=-.108;
    const spout=k.cyl(.021,.035,.3,0x5aa8e8,8);
    spout.rotation.x=1.06;spout.position.set(0,-.063,.245);
    const rose=k.cyl(.058,.02,.061,0xffc751,10);
    rose.rotation.x=1.06;rose.position.set(0,.073,.49);
    g.add(can,lid,loop,spout,rose);
  }
  return g;
};
const GEAR_ICON = { rod: 'ʃ', net: '⌗', shovel: '⛏', can: '∴' };
const GEAR = [
  ['rod', 'Fishing Rod', 'Equip, then hold attack to cast. Wait for a bite, press attack, then hold to reel (ease off when the line strains).', 0x5aa8e8],
  ['net', 'Bug Net', 'Equip and swing (attack) at bugs. Walk up slowly: running scares them.', 0x7fc65a],
  ['shovel', 'Shovel', 'Equip and dig (attack): star cracks hide fossils and treasure.', 0xc8a060],
  ['can', 'Watering Can', 'Equip and pour (attack) on the garden tiles in front of you.', 0x5ab8e8],
].map(([kind, label, description, color]) => defineWeapon({ id: 'home_' + kind, franchise: 'meadow', label, kind: 'tool', fireRate: 3, tags: ['home', 'cosy', 'tool', kind], color: '#' + color.toString(16).padStart(6, '0'), icon: GEAR_ICON[kind], description, onUse: noop, buildMesh: toolMesh(kind) }));

// W4-INT: franchise furniture (defineFurniture, src/systems/kitdata.js) joins the same catalogue: FURNITURE / FURN are shared with
// the kit, so the shop, decorate mode and the village see it as soon as the franchise chunk registers it.
setFurnitureHooks({ fields:furnitureFields, custom: customFurniture, colliders: furnCols, create: make('furniture'), mesh: (f) => meshFor(() => f.size) });
const addExtraFurniture = (f) => { if (!f?.id) return; const i = FURNITURE.findIndex((x) => x.id === f.id); if (i >= 0) FURNITURE[i] = f; else FURNITURE.push(f); FURN.set(f.id, f); };
for (const f of FURNITURE_EXTRA) addExtraFurniture(f);
onKitData((kind, f) => { if (kind === 'furniture') addExtraFurniture(f); });

export const defs = [PLOT, ROOM, ...architectureDefs({meshFor,make,ROOM,wallOpts:HOME_WALL_OPTS}), POND, BUGSPOT, DIG, GARDEN, SHOP, MUSEUM, TANK, VIV, PLINTH, VILLAGER, SPOT, BOARD, MAILBOX, ...FURN_DEFS, ...GEAR.filter(Boolean)];
export const HOME_PART_IDS = defs.map((d) => d.id);
// palette stub while the kit chunk is not loaded (thumbnails are not cached, the editor shows a loading tile)
for (const d of defs) if (d.id.startsWith('home_')) Object.defineProperty(d, 'stub', { get: () => !isKitLoaded('home'), configurable: true, enumerable: false });

// ------------------------------------------------------------------ editor: re-mesh home parts when the kit chunk arrives (request: HOOKS3)
if (typeof window !== 'undefined' && window.addEventListener) {
  window.addEventListener('toybox:kit', (e) => {
    if (e?.detail?.kit !== 'home') return;
    try { forgetThumbnails(HOME_PART_IDS); } catch (err) {}
    const ed = globalThis.app?.editor; if (!ed) return;
    try { for (const en of [...(ed.scene3d?.entries?.values?.() || [])]) if (String(en.part?.type || '').startsWith('home_')) ed.scene3d.add(en.part); if (ed.scene3d) ed.scene3d.ghostKey = ''; } catch (err) { console.warn('[home] editor re-mesh', err); }
    try { ed.ui?.renderGrid?.(); } catch (err) {}
  });
  // no idle warm-up: the kit chunk loads when a home part is first meshed (placed part or play), or when the palette shows a
  // home tile (Palette.requestThumb -> ensureKits([def.kit])), so levels without home parts never download kit-home
}

// ------------------------------------------------------------------ showcase: Thimble Green (a cosy village)
function buildShowcase() {
  const parts = []; let n = 0;
  const add = (type, pos, o = {}) => { const p = { id: 'thg' + ++n, type, pos, rot: 0, yaw: o.yaw || 0, scale: o.scale || [1, 1, 1], props: o.props || {} }; parts.push(p); return p; };
  add('ground_slab', [0, 0, 0], { scale: [6, 1, 6] }); // 48 x 48 m green
  add('start', [0, 1, 18], { yaw: 180 });
  add('signpost', [2.4, 1, 16.5], { props: { text: 'Welcome to Thimble Green! Your plot is on the left: step inside and press interact to decorate. Fish at the pond, net bugs, dig the field, grow crops, sell at the shops and fill the museum.' } });
  // your plot (cosy starting layout) and a cottage room with its own furniture (adopted on the first run)
  add('home_plot', [-12, 1, -2], { props: { name: 'Your Plot', w: 12, d: 10, layout: 'cosy', sparks: 800, dayMinutes: 20 } });
  add('home_mailbox', [-5, 1, 4]);
  add('home_room', [-12, 1, -16], { props: { name: 'Cottage', w: 9, d: 7, h: 3, wall: 'wall_clover', floor: 'floor_pine' } });
  for (const [t, x, z, y] of [['home_f_base_bunk_bed', -14.8, -18, 0], ['home_f_clover_desk', -9.5, -18.6, 0], ['home_f_clover_lamp', -8, -18.4, 0], ['home_f_base_tank_m', -9.5, -18.6, 0.78], ['home_f_clover_art', -12, -19.25, 1.4], ['home_f_clover_rug', -12, -15.5, 0], ['home_f_clover_stove', -15.3, -14.5, 0]])
    add(t, [x, 1.2 + y, z], { yaw: t.includes('stove') ? 90 : 0 });
  add('home_garden_bed', [-12, 1, 8], { props: { cols: 5, rows: 2, crop: 'crop_turnip' } });
  add('home_garden_bed', [-4.5, 1, 8], { props: { cols: 3, rows: 2, name: 'bed2' } });
  // water: a pond and a lake shore
  add('home_fishing_spot', [11, 1, 9], { props: { radius: 3.5, water: 'pond' } });
  add('home_fishing_spot', [15, 1, -14], { props: { radius: 4.5, water: 'lake', stock: 5 } });
  add('home_bug_spot', [6, 1, 14], { props: { host: 'flower', count: 3 } });
  add('home_bug_spot', [19, 1, 2], { props: { host: 'tree' } });
  add('home_bug_spot', [7, 1, 5], { props: { host: 'water' } });
  add('home_bug_spot', [-20, 1, 14], { props: { host: 'rock' } });
  add('home_bug_spot', [1, 1, -4], { props: { host: 'lamp' } });
  add('home_dig_field', [-17, 1, 16], { props: { w: 8, d: 5, cracks: 4 } });
  // the high street
  add('home_shop', [6, 1, -6], { yaw: 0, props: { name: 'Tock\'s Furniture', preset: 'furniture', keeper: 'Tock' } });
  add('home_shop', [11, 1, -6], { yaw: 0, props: { name: 'Sprocket\'s Store', preset: 'general', keeper: 'Sprocket' } });
  add('home_shop', [16, 1, -6], { yaw: 0, props: { name: 'Fennel\'s Seeds', preset: 'seeds', keeper: 'Fennel' } });
  add('home_shop', [21, 1, -6], { yaw: -90, props: { name: 'Marigold\'s Papers', preset: 'finishes', keeper: 'Marigold' } });
  // museum
  add('home_museum', [2, 1, -19], { props: { curator: 'Quill' } });
  add('home_museum_tank', [-3, 1, -21], { props: { w: 4 } });
  add('home_museum_vivarium', [7, 1, -21], { props: { w: 3 } });
  add('home_museum_plinth', [2, 1, -22.5], { props: { w: 4 } });
  // villagers and their spots
  add('home_noticeboard', [3, 1, 3]);
  for (const [kind, name, x, z] of [['plaza', 'plaza', 1, 1], ['bench', 'bench', -3, 12], ['pond', 'pond', 9, 12.5], ['garden', 'garden', -8, 10], ['shop', 'shop', 11, -3], ['museum', 'museum', 2, -15], ['field', 'field', -15, 13],
    ['home', 'Pippa home', 20, 18], ['home', 'Bramble home', 21, 12], ['home', 'Juniper home', -21, -8], ['home', 'Dash home', 21, 21]])
    add('home_spot', [x, 1, z], { props: { kind, name } });
  add('home_villager', [2, 1, 6], { yaw: 180, props: { name: 'Pippa', home: 'Pippa home' } });
  add('home_villager', [-2, 1, 1], { props: { name: 'Bramble', home: 'Bramble home' } });
  add('home_villager', [5, 1, -14], { props: { name: 'Juniper', home: 'Juniper home' } });
  add('home_villager', [8, 1, 1], { yaw: -90, props: { name: 'Dash', home: 'Dash home' } });
  // dressing (village furniture on the green)
  for (const [t, x, z, yaw] of [['home_f_base_lamp_post', -3, -6, 0], ['home_f_base_lamp_post', 4, 10, 0], ['home_f_base_garden_bench', -3, 13.5, 180], ['home_f_base_well', 4, -1, 0], ['home_f_base_bird_bath', -1, 9, 0],
    ['home_f_base_scarecrow', -14, 11, 0], ['home_f_base_hedge', 14.5, 17, 90], ['home_f_base_picnic', 13, 15, 0], ['home_f_bigtop_carousel', -20, 4, 0]])
    add(t, [x, 1, z], { yaw });
  for (const [x, z] of [[-22, -22], [22, 22], [-22, 22], [0, 22], [22, -22], [-22, 0], [12, 22], [-8, -23]]) add('tree', [x, 1, z]);
  for (const [x, z] of [[-6, 16], [9, 18], [-20, -4], [17, 6]]) add('flowers', [x, 1, z]);
  return {
    version: 1, name: 'Thimble Green', franchise: 'meadow',
    settings: { sky: 'day', killY: -20, timeLimit: 0, gravity: 1, objectives: [{ type: 'flag', tag: 'home_cosy', label: 'Make yourself at home (no rush: it never ends)', optional: true }], objectiveMode: 'all' },
    ext: { home: { v: 1 }, rules: [{ id: 'r_home1', name: 'First catch', when: { on: 'caught' }, then: [{ do: 'toast', text: 'Lovely! Take it to the museum, or sell it at a shop.' }] }] },
    parts,
  };
}
let _sc = null;
export const homeShowcase = () => (_sc ||= buildShowcase());
export const showcase = homeShowcase;

export { starterParts } from '../packs/heads/home.js';
export default defs;
