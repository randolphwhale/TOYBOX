// W3-07 Home kit data: villager personalities (8), schedule templates, activities (16), request templates (12), gift tastes,
// barks and a pool of original villager names and looks. Spots are named places (home_spot parts or built-in anchors:
// home, plaza, shop, museum, pond, garden, bench, field); a schedule block is [fromHour, toHour, spot, activity].
export const ACTIVITIES = {
  idle: 'Taking it easy', sit: 'Sitting down', sleep: 'Asleep', sweep: 'Sweeping', water: 'Watering plants', fish: 'Fishing', net: 'Netting bugs',
  read: 'Reading', sing: 'Singing', exercise: 'Exercising', shop: 'Browsing the shop', keep: 'Minding the shop', chat: 'Chatting', eat: 'Having a snack',
  stargaze: 'Stargazing', nap: 'Napping',
};
// [id, label, schedule blocks, loves (item kinds / tags), typical request kinds, bark pool]
export const PERSONALITIES = {
  sunny: { label: 'Sunny', loves: ['crop', 'flower', 'fruit'], requests: ['grow', 'deliver', 'crop', 'decorate'],
    day: [[0, 6, 'home', 'sleep'], [6, 9, 'garden', 'water'], [9, 12, 'plaza', 'exercise'], [12, 14, 'bench', 'eat'], [14, 17, 'pond', 'net'], [17, 20, 'plaza', 'chat'], [20, 24, 'home', 'sleep']],
    barks: ['What a day!', 'Smell those flowers!', 'Morning! Or is it?', 'I could hug a tree.', 'Sunshine makes everything grow.'] },
  snoozy: { label: 'Snoozy', loves: ['good', 'crop', 'sit'], requests: ['crop', 'lost', 'fish', 'cook'],
    day: [[0, 10, 'home', 'sleep'], [10, 12, 'bench', 'eat'], [12, 14, 'home', 'nap'], [14, 17, 'shop', 'shop'], [17, 21, 'plaza', 'sit'], [21, 24, 'home', 'sleep']],
    barks: ['*yawn*', 'Is it lunch yet?', 'Five more minutes...', 'Naps are a hobby.', 'Cosy is a lifestyle.'] },
  brainy: { label: 'Brainy', loves: ['find', 'bug', 'read'], requests: ['bug', 'find', 'donate', 'fish'],
    day: [[0, 7, 'home', 'sleep'], [7, 11, 'museum', 'read'], [11, 13, 'bench', 'read'], [13, 17, 'field', 'net'], [17, 20, 'museum', 'chat'], [20, 23, 'plaza', 'stargaze'], [23, 24, 'home', 'sleep']],
    barks: ['Did you know fish can hear?', 'Fascinating!', 'The museum has a new exhibit.', 'I measured a beetle today.', 'Science is cosy.'] },
  sporty: { label: 'Sporty', loves: ['good', 'fish', 'toy'], requests: ['fish', 'bug', 'deliver', 'set'],
    day: [[0, 5, 'home', 'sleep'], [5, 9, 'plaza', 'exercise'], [9, 12, 'pond', 'fish'], [12, 14, 'bench', 'eat'], [14, 18, 'field', 'exercise'], [18, 21, 'plaza', 'chat'], [21, 24, 'home', 'sleep']],
    barks: ['Feel the burn!', 'One more lap!', 'Stretch first!', 'Race you to the pond!', 'Protein is key.'] },
  fancy: { label: 'Fancy', loves: ['furniture', 'flower', 'good'], requests: ['decorate', 'set', 'crop', 'deliver'],
    day: [[0, 8, 'home', 'sleep'], [8, 11, 'shop', 'shop'], [11, 14, 'plaza', 'chat'], [14, 17, 'garden', 'water'], [17, 22, 'home', 'sit'], [22, 24, 'home', 'sleep']],
    barks: ['Darling, that outfit!', 'Is that a new rug?', 'Style is everything.', 'I simply must redecorate.', 'Elegance takes effort.'] },
  grumbly: { label: 'Grumbly', loves: ['fish', 'find', 'junk'], requests: ['fish', 'lost', 'cook', 'donate'],
    day: [[0, 6, 'home', 'sleep'], [6, 11, 'pond', 'fish'], [11, 14, 'home', 'sit'], [14, 18, 'pond', 'fish'], [18, 21, 'bench', 'sit'], [21, 24, 'home', 'sleep']],
    barks: ['Hmph.', 'Fish were bigger in my day.', 'Kids these days...', 'Mind the line.', 'Fine weather, I suppose.'] },
  tinker: { label: 'Tinker', loves: ['find', 'junk', 'good'], requests: ['find', 'deliver', 'set', 'cook'],
    day: [[0, 7, 'home', 'sleep'], [7, 10, 'shop', 'keep'], [10, 13, 'field', 'idle'], [13, 16, 'home', 'read'], [16, 19, 'shop', 'shop'], [19, 23, 'plaza', 'chat'], [23, 24, 'home', 'sleep']],
    barks: ['Got any spare cogs?', 'I can fix that.', 'Measure twice!', 'Ooh, is that driftwood?', 'Everything is a project.'] },
  dreamy: { label: 'Dreamy', loves: ['flower', 'bug', 'music'], requests: ['bug', 'grow', 'decorate', 'donate'],
    day: [[0, 3, 'plaza', 'stargaze'], [3, 11, 'home', 'sleep'], [11, 14, 'garden', 'sing'], [14, 18, 'pond', 'idle'], [18, 21, 'field', 'net'], [21, 24, 'plaza', 'stargaze']],
    barks: ['The stars are humming.', 'I dreamt of a blue fish.', 'Do clouds get tired?', 'La la la...', 'Moonflowers are my favourite.'] },
};
export const PERSONALITY_IDS = Object.keys(PERSONALITIES);
// rain override: everyone heads home except grumbly (still fishing) and dreamy (loves rain at the pond)
export const RAIN_OVERRIDE = { grumbly: null, dreamy: 'pond' };

// original villager names + looks for the townsfolk rig (src/systems/npc.js townsfolk(kit, look))
export const VILLAGER_POOL = [
  ['Pippa', 'sunny', { body: 0xff8ab0, hat: 'flower', hair: 0xc86a3a, shape: 'bean', extras: ['apron'] }],
  ['Bramble', 'grumbly', { body: 0x6a8a4a, hat: 'straw', hair: 0x8a8a8a, shape: 'stout', extras: ['beard'] }],
  ['Tock', 'tinker', { body: 0xc8923a, hat: 'cap', hair: 0x3a2a1a, shape: 'box', extras: ['goggles', 'belt'] }],
  ['Juniper', 'brainy', { body: 0x5a7ac8, hat: 'none', hair: 0x2a1a3a, shape: 'tall', extras: ['scarf'] }],
  ['Dash', 'sporty', { body: 0xe8483a, hat: 'headband', hair: 0xffd23f, shape: 'bean', extras: [] }],
  ['Marigold', 'fancy', { body: 0xc85ac8, hat: 'tophat', hair: 0xe8c890, shape: 'tall', extras: ['bow'] }],
  ['Nimbus', 'dreamy', { body: 0x8ab8ff, hat: 'beanie', hair: 0xf2f2ff, shape: 'round', extras: ['scarf'] }],
  ['Wren', 'snoozy', { body: 0xe8b070, hat: 'hood', hair: 0x6a4a2a, shape: 'round', extras: [] }],
  ['Fennel', 'sunny', { body: 0x7ac85a, hat: 'straw', hair: 0x3a2a1a, shape: 'bean', extras: ['vest'] }],
  ['Cobble', 'grumbly', { body: 0x8a8a9a, hat: 'beanie', hair: 0xd8d8d8, shape: 'stout', extras: ['mustache'] }],
  ['Quill', 'brainy', { body: 0xf2ead8, hat: 'wizard', hair: 0x5a3a24, shape: 'tall', extras: [] }],
  ['Sprocket', 'tinker', { body: 0x3a6a8a, hat: 'miner', hair: 0x2a2a2a, shape: 'robot', extras: [] }],
  ['Thistle', 'sunny', { body: 0xba7acd, hat: 'flower', hair: 0xc86a3a, shape: 'bean', extras: ['apron'] }],
  ['Pearl', 'grumbly', { body: 0xf6998e, hat: 'straw', hair: 0x8a8a8a, shape: 'stout', extras: ['beard'] }],
  ['Moss', 'tinker', { body: 0x718c51, hat: 'cap', hair: 0x3a2a1a, shape: 'box', extras: ['goggles', 'belt'] }],
  ['Wick', 'brainy', { body: 0xe6a041, hat: 'none', hair: 0x2a1a3a, shape: 'tall', extras: ['scarf'] }],
  ['Bobbin', 'sporty', { body: 0x689fab, hat: 'headband', hair: 0xffd23f, shape: 'bean', extras: [] }],
  ['Pith', 'fancy', { body: 0xc06845, hat: 'tophat', hair: 0xe8c890, shape: 'tall', extras: ['bow'] }],
  ['Burr', 'dreamy', { body: 0x8a8050, hat: 'beanie', hair: 0xf2f2ff, shape: 'round', extras: ['scarf'] }],
  ['Drift', 'snoozy', { body: 0x679ce4, hat: 'hood', hair: 0x6a4a2a, shape: 'round', extras: [] }],
  ['Finch', 'sunny', { body: 0xe6a0bb, hat: 'straw', hair: 0x3a2a1a, shape: 'bean', extras: ['vest'] }],
  ['Fable', 'grumbly', { body: 0xb088ff, hat: 'beanie', hair: 0xd8d8d8, shape: 'stout', extras: ['mustache'] }],
  ['Nib', 'brainy', { body: 0xc88186, hat: 'wizard', hair: 0x5a3a24, shape: 'tall', extras: [] }],
  ['Clover', 'tinker', { body: 0x83bc4a, hat: 'miner', hair: 0x2a2a2a, shape: 'robot', extras: [] }],
];
export const LOOK_BY_NAME = Object.fromEntries(VILLAGER_POOL.map(([n, p, l]) => [n.toLowerCase(), { personality: p, look: l }]));

// Request templates (12). Each: kind, title(builder), what it asks for, check() runs in the kit against the bag / world.
//   catch   -> fish of a habitat or time       bug -> bug of a class            find -> any fossil / relic
//   crop    -> N of a crop                      grow -> harvest N of anything    cook -> a cooked meal or tonic
//   deliver -> carry a parcel to another villager             lost -> dig up their lost item (a crack marks it)
//   decorate-> place N pieces in your plot      set -> own 3 pieces of a set     donate -> donate N new things today
//   fish    -> any fish of size >= N
export const REQUEST_KINDS = ['catch', 'fish', 'bug', 'find', 'crop', 'grow', 'cook', 'deliver', 'lost', 'decorate', 'set', 'donate'];
export const REQUEST_LABEL = { catch: 'Catch', fish: 'Big fish', bug: 'Bug', find: 'Dig find', crop: 'Bring crops', grow: 'Harvest', cook: 'Cook', deliver: 'Deliver', lost: 'Lost item', decorate: 'Decorate', set: 'Furniture set', donate: 'Donate' };
export const LOST_ITEMS = ['Spectacles', 'Lucky Spoon', 'Pocket Watch', 'Locket', 'Toy Boat', 'Hair Ribbon', 'Pen Knife', 'Garden Key'];
export const GIFT_LINES = {
  love: ['Oh! For me? I love it!', 'This is perfect, thank you!', 'You really know me!'],
  like: ['How kind, thank you.', 'Oh, nice!', 'I will treasure this.'],
  meh: ['Oh... thanks, I suppose.', 'Hm. Well, it is the thought.', 'I will find a place for it.'],
};
export const HEART_LINES = [
  [0, 'Oh, hello. We have not really talked.'], [2, 'Hey {player}! Good to see you.'], [4, 'You are my favourite neighbour, {player}.'],
  [6, 'I was hoping you would come by!'], [8, 'Best friends, right, {player}?'], [10, 'I cannot imagine this village without you.'],
];
