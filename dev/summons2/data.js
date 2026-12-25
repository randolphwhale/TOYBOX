// SUM MONS, second prototype: every creature, move, card, building and item. Numbers only, no logic (that is rules.js).
// Colours come in two rings. Each beats the ground of the next: red > green > yellow > blue > red, and black > pink > white > black.
// The second ring's ground also does something to whoever stands on it. 0 is plain.
export const RED = 1, GREEN = 2, YELLOW = 3, BLUE = 4, BLACK = 5, WHITE = 6, PINK = 7;
export const COLOURS = [null,
  { id: 'red', name: 'Red', ground: 'embers', beats: GREEN, why: 'Fire burns clover', hex: '#e8452f', light: '#ff8d62', deep: '#a92318' },
  { id: 'green', name: 'Green', ground: 'tall grass', beats: YELLOW, why: 'Roots earth static', special: 'Slow going: 2 vim a step, but half price for animals.', hex: '#2fa84a', light: '#7ddc6a', deep: '#1b6f3c' },
  { id: 'yellow', name: 'Yellow', ground: 'static', beats: BLUE, why: 'Sparks run through puddles', hex: '#f5b50f', light: '#ffe063', deep: '#a86c00' },
  { id: 'blue', name: 'Blue', ground: 'puddle', beats: RED, why: 'Water puts out embers', hex: '#2b86e0', light: '#72c6ff', deep: '#1a4fa0', special: 'Fiery creatures lose 1 HP for wading through.' },
  { id: 'black', name: 'Black', ground: 'shadow', beats: PINK, why: 'Shadow dries up gum', hex: '#463d5c', light: '#8d80ad', deep: '#241d33', special: 'Hides you: nobody more than 2 tiles away can hit you.' },
  { id: 'white', name: 'White', ground: 'ice', beats: BLACK, why: 'Ice glitters in the dark', hex: '#eef8ff', light: '#ffffff', deep: '#8fb4d2', special: 'Slippery: step on or get pushed on, and you slide for free until you are off it.' },
  { id: 'pink', name: 'Pink', ground: 'gum', beats: WHITE, why: 'Gum sticks to ice', hex: '#ff85bd', light: '#ffc0dd', deep: '#c23f83', special: 'Sticky: you can’t be moved, but stepping off costs 2 extra vim.' }];
export const HUES = [1, 2, 3, 4, 5, 6, 7];
export const beatenBy = (g) => COLOURS.findIndex((c) => c && c.beats === g);

// Shapes a move can have:
//   touch  one of the 4 tiles beside you          line r   straight, stops at the first thing in the way
//   diag r the same on diagonals                  beam r   straight, through everything
//   lob    any tile min to max steps away, over things (plus: also the 4 tiles round it)
//   ring   all 8 tiles round you                  fan      the 3 tiles in front of you
//   dash r run straight, hit what stops you       leap     jump like a chess knight
//   pull r drag the first thing in a line to you  flip     throw a neighbour over your shoulder
//   hurl r throw a neighbour away from you        swap r   trade places with a friend
//   burrow go underground   hop jump over a neighbour   barrier a 2 by 2 shield   suplex throw a neighbour at somebody   order change who goes when
//   fling throw your item   trap hide a trap   make build whatever is next in the queue   step shove and follow
//   stance change to the other set of moves        goo    leave your Colour behind you as you walk this turn
//   blink r jump to any shadow tile within r
//   aid r  help a friend (or yourself)            build r  put something on an empty tile
const R = RED, G = GREEN, Y = YELLOW, B = BLUE, K = BLACK, W = WHITE, P = PINK;
const mv = (name, colour, cost, shape, o = {}) => ({ name, colour, cost, shape, dmg: 0, ...o });

export const MONS = {
  heximp: { name: 'Heximp', model: 'pet_heximp', colour: R, hp: 13, vim: 6, speed: 8, cower: 2, role: 'back', hands: 1, learns: ['barrier', 'fireball', 'thunder', 'lights', 'vault'], line: 'Tosses embers, then hops out of sight.',
    moves: [mv('Cinder Toss', R, 3, 'lob', { min: 2, max: 4, dmg: 2 }), mv('Hex Hop', R, 2, 'leap', { dmg: 1 }), mv('Candle Row', R, 4, 'beam', { r: 4, dmg: 2 }), mv('Campfire', R, 4, 'build', { r: 1, what: 'campfire' })] },
  ramrod: { name: 'Ramrod', model: 'enemy_charger', colour: R, hp: 15, vim: 6, speed: 6, cower: 3, role: 'front', hands: 1, learns: ['shove', 'fireball', 'vines', 'sweep', 'rally'], line: 'Charges like a rook. Longer run, harder hit.',
    moves: [mv('Ram Rush', 0, 4, 'dash', { r: 5, dmg: 2, run: 1, push: 2 }), mv('Headbutt', 0, 2, 'touch', { dmg: 2, push: 1 }), mv('Hot Hooves', R, 3, 'ring', { dmg: 1 }), mv('Skid', R, 2, 'dash', { r: 3, dmg: 1, trail: true })] },
  king: { name: 'King Grumble', model: 'boss_core', colour: R, hp: 21, vim: 5, speed: 2, cower: 3, role: 'front', hands: 2, learns: ['suplex', 'shove', 'fireball', 'gumbomb', 'sweep', 'rally'], heavy: true, line: 'Slow and enormous. Throws people.',
    moves: [mv('Haymaker', 0, 4, 'fan', { dmg: 4 }), mv('Hurl', 0, 3, 'hurl', { r: 3, dmg: 2 }), mv('Bellow', 0, 2, 'beam', { r: 3, dmg: 0, push: 1 }), mv('Belly Flop', R, 4, 'leap', { dmg: 3 })] },
  tumblet: { name: 'Tumblet', model: 'pet_tumblet', colour: G, hp: 14, vim: 6, speed: 7, cower: 3, role: 'mid', hands: 1, learns: ['burrow', 'leapfrog', 'vines', 'bubble', 'gumbomb', 'vault', 'switcheroo'], line: 'Rolls out a road of clover for its friends.',
    moves: [mv('Tumble', G, 3, 'dash', { r: 4, dmg: 2, trail: true, push: 1 }), mv('Ear Slap', 0, 2, 'touch', { dmg: 2 }), mv('Pollen Puff', G, 3, 'lob', { min: 1, max: 3, plus: true, dmg: 0, heal: 2 }), mv('Sprout', G, 4, 'build', { r: 1, what: 'sprout' })] },
  spitter: { name: 'Spitter', model: 'enemy_turret', colour: G, hp: 13, vim: 6, speed: 4, cower: 3, role: 'back', hands: 1, learns: ['barrier', 'vines', 'splash', 'switcheroo', 'rally'], step: 2, line: 'A potted sharpshooter. Walking costs it double.',
    moves: [mv('Seed Shot', G, 3, 'line', { r: 6, dmg: 3 }), mv('Root Reel', G, 2, 'pull', { r: 4, dmg: 1 }), mv('Bramble Lob', G, 3, 'lob', { min: 2, max: 4, plus: true, dmg: 1 }), mv('Seedling', G, 5, 'build', { r: 2, what: 'seedling' })] },
  flipshell: { name: 'Flipshell', model: 'cw_flipshell', colour: G, hp: 18, vim: 5, speed: 3, cower: 5, role: 'front', hands: 0, learns: ['barrier', 'shove', 'bubble', 'vines', 'splash', 'sweep'], line: 'A wall with a face. Hides better than anyone.',
    moves: [mv('Shell Shove', 0, 2, 'touch', { dmg: 1, push: 3 }), mv('Moss Stomp', G, 3, 'ring', { dmg: 2 }), mv('Snap', G, 3, 'touch', { dmg: 3 }), mv('Shell Shelter', 0, 2, 'aid', { r: 2, shield: 3 })] },
  deckcrab: { name: 'Deckcrab', model: 'pet_deckcrab', colour: B, hp: 16, vim: 6, speed: 5, cower: 4, role: 'front', hands: 2, learns: ['shove', 'suplex', 'fling', 'splash', 'bubble', 'sweep', 'switcheroo'], line: 'Snips, then flips you behind its lines.',
    moves: [mv('Snip', B, 3, 'touch', { dmg: 3 }), mv('Heave-Ho', 0, 2, 'flip', { dmg: 1 }), mv('Bubble Lob', B, 3, 'lob', { min: 2, max: 3, plus: true, dmg: 1 }), mv('Sandcastle', B, 3, 'build', { r: 1, what: 'castle' })] },
  shellby: { name: 'Shellby', model: 'enemy_shell', colour: B, hp: 15, vim: 6, speed: 6, cower: 4, role: 'mid', hands: 1, learns: ['freeze', 'burrow', 'splash', 'coldsnap', 'vault', 'rally'], line: 'Tucks in and becomes a cannonball.',
    moves: [mv('Shell Spin', B, 3, 'dash', { r: 6, dmg: 2, push: 2 }), mv('Bonk', 0, 2, 'touch', { dmg: 2 }), mv('Slosh', B, 3, 'fan', { dmg: 2 }), mv('Slipstream', B, 2, 'dash', { r: 3, dmg: 1, trail: true })] },
  toad: { name: 'Bounder Toad', model: 'travel_bounder', colour: B, hp: 15, vim: 6, speed: 7, cower: 3, role: 'mid', hands: 1, learns: ['leapfrog', 'fling', 'splash', 'thunder', 'vault', 'sweep'], line: 'Leaps like a knight, and that tongue!',
    moves: [mv('Big Leap', B, 3, 'leap', { dmg: 2 }), mv('Tongue', 0, 2, 'pull', { r: 4, dmg: 1 }), mv('Big Croak', 0, 3, 'ring', { dmg: 1, push: 1 }), mv('Puddle Spit', B, 3, 'line', { r: 4, dmg: 2 })] },
  zoomstrut: { name: 'Zoomstrut', model: 'travel_zoomstrut', colour: Y, hp: 13, vim: 7, speed: 10, cower: 2, role: 'mid', hands: 1, learns: ['leapfrog', 'thunder', 'coldsnap', 'vault', 'sweep'], line: 'First to move, first in trouble.',
    moves: [mv('Peck', 0, 2, 'touch', { dmg: 2 }), mv('Static Sprint', Y, 3, 'dash', { r: 5, dmg: 2, trail: true }), mv('Big Kick', 0, 3, 'touch', { dmg: 1, push: 4 }), mv('Spark Shake', Y, 4, 'ring', { dmg: 2 })] },
  flit: { name: 'Flit', model: 'enemy_flyer', colour: Y, hp: 11, vim: 7, speed: 9, cower: 2, role: 'mid', hands: 0, learns: ['hurry', 'thunder', 'lights', 'switcheroo', 'vault'], fly: true, line: 'Flies over everything. Strikes like a bishop.',
    moves: [mv('Zap Dive', Y, 3, 'diag', { r: 4, dmg: 3 }), mv('Gust', 0, 2, 'fan', { dmg: 0, push: 2 }), mv('Dazzle', Y, 3, 'lob', { min: 1, max: 3, dmg: 1, startle: true }), mv('Airlift', 0, 2, 'swap', { r: 4 })] },
  slime: { name: 'Blue Slime', model: 'slime', colour: B, hp: 15, vim: 6, speed: 4, cower: 4, role: 'mid', hands: 1, learns: ['freeze', 'splash', 'fireball', 'gumbomb', 'sweep', 'rally'], line: 'Straight from the drawing. Leaves ice wherever it goes.',
    moves: [mv('Slime Pellet', B, 3, 'line', { r: 4, dmg: 2 }), mv('Bite', 0, 2, 'touch', { dmg: 2 }), mv('Frost Trail', W, 0, 'goo'), mv('Splat', B, 4, 'leap', { dmg: 2 })] },
  mossy: { name: 'Green Slime', colour: G, hp: 16, vim: 6, speed: 4, cower: 4, role: 'mid', hands: 1, learns: ['vines', 'bubble', 'barrier', 'sweep', 'rally', 'suplex'], line: 'Tall grass springs up behind it. Slow going for everyone else.',
    moves: [mv('Seed Spit', G, 3, 'line', { r: 4, dmg: 2 }), mv('Bite', 0, 2, 'touch', { dmg: 2 }), mv('Grass Trail', G, 0, 'goo'), mv('Splat', G, 4, 'leap', { dmg: 2 })] },
  robinette: { name: 'Robinette', colour: R, hp: 11, vim: 6, speed: 9, cower: 2, role: 'back', hands: 1, learns: ['fireball', 'vines', 'vault', 'hurry'], line: 'A robin with a bow. Her Arrow Rain comes from above, so nothing blocks it.',
    moves: [mv('Arrow', 0, 3, 'line', { r: 7, dmg: 3 }), mv('Arrow Rain', R, 4, 'lob', { min: 2, max: 5, plus: true, dmg: 1, sky: true }), mv('Set Snare', 0, 3, 'trap', { r: 3 }), mv('Flutter Back', 0, 1, 'leap', { dmg: 0 })] },
  mole: { name: 'Moletrician', colour: Y, hp: 15, vim: 6, speed: 4, cower: 3, role: 'mid', hands: 2, learns: ['thunder', 'burrow', 'suplex', 'fling', 'delay'], line: 'Builds crates. Mostly. Goes under things rather than round them.',
    moves: [mv('Wrench', 0, 2, 'touch', { dmg: 2 }), mv('Jump Leads', Y, 3, 'beam', { r: 3, dmg: 2 }), mv('Build Crate', 0, 2, 'make', { r: 1, what: 'crate' }), mv('Burrow', 0, 3, 'burrow', { dmg: 2 })] },
  gloomp: { name: 'Gloomp', model: 'gloomp', colour: K, hp: 13, vim: 6, speed: 8, cower: 2, role: 'mid', hands: 1, learns: ['delay', 'lights', 'thunder', 'vault', 'switcheroo'], line: 'Slips from shadow to shadow. Its throw turns into a bite up close.',
    moves: [mv('Shade Toss', K, 3, 'lob', { min: 2, max: 4, dmg: 2, near: mv('Shade Bite', K, 3, 'touch', { dmg: 4, pierce: true }) }), mv('Shadow Step', K, 2, 'blink', { r: 7, dmg: 1 }), mv('Dusk', K, 3, 'lob', { min: 0, max: 2, plus: true, dmg: 0 }), mv('Dark Lantern', K, 4, 'build', { r: 1, what: 'lantern' })] },
  hocus: { name: 'Old Hocus', model: 'hocus', colour: K, hp: 12, vim: 7, speed: 5, cower: 2, role: 'back', hands: 0, spells: 4, learns: ['barrier', 'freeze', 'delay', 'hurry', 'fireball', 'vines', 'thunder', 'splash', 'bubble', 'lights', 'coldsnap', 'gumbomb', 'switcheroo'], line: 'Can fill all four moves with spells.',
    moves: [mv('Ink Bolt', K, 3, 'diag', { r: 4, dmg: 3 }), mv('Staff Poke', 0, 2, 'touch', { dmg: 1, push: 2 }), mv('Curtain', K, 4, 'beam', { r: 4, dmg: 1 }), mv('Second Wind', 0, 3, 'aid', { r: 3, vim: 3, notSelf: true })] },
  flurry: { name: 'Flurry', model: 'flurry', colour: W, hp: 20, vim: 5, speed: 3, cower: 3, role: 'front', heavy: true, hands: 2, learns: ['freeze', 'suplex', 'shove', 'coldsnap', 'bubble', 'sweep', 'rally'], line: 'A big snowball with two free hands. Send somebody skating.',
    moves: [mv('Snow Shove', W, 3, 'touch', { dmg: 2, push: 2 }), mv('Deep Freeze', W, 4, 'line', { r: 3, dmg: 0, freeze: 5 }), mv('Rink', W, 3, 'beam', { r: 4, dmg: 0 }), mv('Snowman', W, 4, 'build', { r: 1, what: 'snowman' })] },
  knight: { name: 'Tin Knight', model: 'knight', colour: W, hp: 16, vim: 6, speed: 6, cower: 4, role: 'front', hands: 1, learns: ['shove', 'leapfrog', 'coldsnap', 'thunder', 'sweep', 'vault', 'rally'], line: 'Two stances, seven moves. Swap between sword and shield.', stances: ['Sword', 'Shield'],
    moves: [mv('Change Stance', 0, 1, 'stance'), mv('Slice', W, 3, 'fan', { dmg: 3 }), mv('Lunge', 0, 3, 'dash', { r: 3, dmg: 2, run: 1 }), mv('Glint', W, 3, 'line', { r: 4, dmg: 2 })],
    other: [mv('Change Stance', 0, 1, 'stance'), mv('Shield Bash', 0, 2, 'touch', { dmg: 1, push: 2 }), mv('Stand Guard', 0, 3, 'aid', { r: 2, shield: 4 }), mv('Frost Ring', W, 3, 'ring', { dmg: 1 })] },
  gumbo: { name: 'Gumbo', model: 'gumbo', colour: P, hp: 16, vim: 6, speed: 4, cower: 3, role: 'mid', hands: 1, learns: ['barrier', 'shove', 'gumbomb', 'bubble', 'vines', 'switcheroo', 'rally'], line: 'A kind pig with too much bubblegum. Pins foes, patches up friends.',
    moves: [mv('Gum Shot', P, 3, 'line', { r: 5, dmg: 2, startle: true }), mv('Snout', 0, 2, 'touch', { dmg: 2, push: 1 }), mv('Big Bubble', P, 3, 'lob', { min: 1, max: 3, plus: true, dmg: 1, heal: 2 }), mv('Gumball Jar', P, 4, 'build', { r: 1, what: 'gumjar' })] },
  munch: { name: 'Munch', model: 'munch', colour: P, hp: 17, vim: 5, speed: 5, cower: 5, role: 'front', hands: 0, bag: 3, learns: ['fling', 'gumbomb', 'fireball', 'vault', 'sweep'], line: 'A chest that bites. Carries three items at once.',
    moves: [mv('Chomp', P, 3, 'touch', { dmg: 3 }), mv('Long Tongue', P, 2, 'pull', { r: 4, dmg: 1 }), mv('Rummage', 0, 4, 'find'), mv('Lid Slam', 0, 3, 'fan', { dmg: 2, push: 1 })] },
  wobbler: { name: 'Wobbler', model: 'enemy_walker', colour: Y, hp: 14, vim: 6, speed: 5, cower: 3, role: 'back', hands: 1, learns: ['barrier', 'hurry', 'thunder', 'bubble', 'gumbomb', 'switcheroo', 'rally'], line: 'Everyone’s first friend. Hands out the energy.',
    moves: [mv('Bop', 0, 2, 'touch', { dmg: 2 }), mv('Jolt', Y, 3, 'beam', { r: 3, dmg: 2 }), mv('Pep Talk', 0, 3, 'aid', { r: 3, vim: 3, notSelf: true }), mv('Spark Rod', Y, 4, 'build', { r: 1, what: 'rod' })] },
};
// Nimble creatures hop out of the way of the first shot aimed at them each round (1: up, down or sideways, 2: also corner to corner).
// Tags decide how ground treats them.
const EVA = { heximp: 1, tumblet: 1, toad: 1, zoomstrut: 2, flit: 2, gloomp: 2, robinette: 2 };
const TAGS = { heximp: 'fire', ramrod: 'animal', tumblet: 'animal', deckcrab: 'animal', shellby: 'animal', flipshell: 'animal', toad: 'animal', zoomstrut: 'animal', flit: 'animal', robinette: 'animal', mole: 'animal', gumbo: 'animal', slime: 'ice slime', mossy: 'slime', flurry: 'ice', knight: 'ice', gloomp: 'spirit', munch: 'object' };
for (const k in MONS) Object.assign(MONS[k], { id: k, eva: EVA[k] || 0, tags: (TAGS[k] || '').split(' ').filter(Boolean) });

// Buildings and scenery. Every building spreads its Colour to the 4 tiles beside it when a round starts, then does its own thing.
export const THINGS = {
  rock: { name: 'Boulder', hp: 9, line: 'In the way. Shove somebody into it.' },
  steel: { name: 'Steel Crate', hp: 10, line: 'Hard to shift. Good cover.' },
  iceblock: { name: 'Ice Block', hp: 5, line: 'Hit it and it slides until it bumps into something.' },
  oil: { name: 'Oil Barrel', hp: 3, line: 'Blows up when it breaks, or at once if red hits it: 3 damage all round, and embers.' },
  vending: { name: 'Vending Machine', hp: 8, line: 'Stand beside it and click it: 3 vim buys the next item.' },
  tree: { name: 'Tree', hp: 7, line: 'Blocks the way and stops shots.' },
  chest: { name: 'Treasure', hp: 6, line: 'Three items spill out when it breaks.' },
  crate: { name: 'Crate', hp: 2, line: 'Something is inside. Break it open.' },
  campfire: { name: 'Campfire', hp: 4, colour: R, line: 'Each round: spreads embers and burns enemies beside it for 2.' },
  sprout: { name: 'Sprout', hp: 4, colour: G, line: 'Each round: spreads clover and heals friends beside it by 2.' },
  seedling: { name: 'Seedling', hp: 3, colour: G, line: 'Each round: spreads clover and shoots the nearest enemy within 4 for 2.' },
  castle: { name: 'Sandcastle', hp: 6, colour: B, line: 'Each round: spreads puddles and gives friends beside it a shield of 1.' },
  lantern: { name: 'Dark Lantern', hp: 4, colour: K, line: 'Each round: spreads shadow and takes 2 vim from enemies beside it.' },
  snowman: { name: 'Snowman', hp: 6, colour: W, line: 'Each round: spreads ice and shoves enemies beside it away by 2.' },
  gumjar: { name: 'Gumball Jar', hp: 4, colour: P, line: 'Each round: spreads gum, and heals friends beside it by 1 with 1 vim.' },
  rod: { name: 'Spark Rod', hp: 4, colour: Y, line: 'Each round: spreads static and gives friends beside it 2 vim.' },
};

export const ITEMS = {
  bun: { name: 'Jam Bun', line: 'Heal 5.', shape: 'self', heal: 5 },
  fizz: { name: 'Fizz', line: 'Gain 4 vim.', shape: 'self', vim: 4 },
  bomb: { name: 'Cherry Bomb', line: 'Throw it 1 to 4 tiles: 3 damage there and beside it.', shape: 'lob', min: 1, max: 4, plus: true, dmg: 3 },
  pot: { name: 'Paint Pot', line: 'Splash your own Colour on a tile up to 3 away and all 8 round it.', shape: 'lob', min: 0, max: 3, square: true, own: true, dmg: 0 },
  pasta: { name: 'Perfect Pasta', line: 'Heal 3. Every later healing item heals this creature 2 more.', shape: 'self', heal: 3, later: 2 },
  burger: { name: 'Big Burger', line: 'Heal 8. Every later healing item heals this creature 2 less.', shape: 'self', heal: 8, later: -2 },
  ether: { name: 'Star Tea', line: 'Your side gains 4 mana.', shape: 'self', mana: 4 },
  snare: { name: 'Snare', line: 'Hide a trap up to 3 tiles away. It does 3 and stops whoever steps on it, friend or foe.', shape: 'trap', r: 3, dmg: 0 },
  glass: { name: 'Spyglass', line: 'Find and clear every trap within 4, and see through invisibility there.', shape: 'spy', r: 4, dmg: 0 },
  whistle: { name: 'Whistle', line: 'Pull a friend up to 5 away to your side.', shape: 'call', r: 5, dmg: 0 },
};

// Cards that take the place of a creature's own move: a weapon for each hand, one spell and one technique. Spells and techniques must be
// on the creature's list (`learns`). two: needs both hands. pierce: cowering doesn't help.
export const CARDS = {
  sword: { kind: 'weapon', uses: 5, ...mv('Wooden Sword', 0, 3, 'fan', { dmg: 3 }) },
  sling: { kind: 'weapon', uses: 4, ...mv('Slingshot', 0, 3, 'line', { r: 5, dmg: 3 }) },
  mallet: { kind: 'weapon', uses: 3, ...mv('Toy Mallet', 0, 4, 'touch', { dmg: 4, push: 2 }) },
  wand: { kind: 'weapon', uses: 5, ...mv('Fire Wand Blast', R, 4, 'line', { r: 5, dmg: 3 }) },
  hammer: { kind: 'weapon', uses: 3, two: true, ...mv('Giant Hammer', 0, 5, 'fan', { dmg: 5, push: 1, pierce: true }) },
  broom: { kind: 'weapon', uses: 5, ...mv('Broom', 0, 2, 'fan', { dmg: 1, push: 2 }) },
  katana: { kind: 'weapon', uses: 5, parry: true, ...mv('Katana', 0, 3, 'touch', { dmg: 3 }) },
  fireball: { kind: 'spell', ...mv('Fireball', R, 4, 'lob', { min: 2, max: 4, dmg: 3 }) },
  vines: { kind: 'spell', ...mv('Vine Rope', G, 2, 'pull', { r: 4, dmg: 1 }) },
  thunder: { kind: 'spell', ...mv('Thunderclap', Y, 4, 'ring', { dmg: 2 }) },
  splash: { kind: 'spell', ...mv('Bucket Splash', B, 3, 'lob', { min: 1, max: 3, plus: true, dmg: 1 }) },
  lights: { kind: 'spell', ...mv('Lights Out', K, 3, 'lob', { min: 1, max: 3, plus: true, dmg: 1 }) },
  coldsnap: { kind: 'spell', ...mv('Cold Snap', W, 3, 'beam', { r: 4, dmg: 1, push: 1 }) },
  gumbomb: { kind: 'spell', ...mv('Gum Bomb', P, 3, 'lob', { min: 1, max: 3, plus: true, dmg: 1 }) },
  freeze: { kind: 'spell', ...mv('Freeze', W, 3, 'line', { r: 4, dmg: 0, freeze: 4 }) },
  barrier: { kind: 'spell', ...mv('Barrier', 0, 4, 'barrier') },
  bubble: { kind: 'spell', ...mv('Shield Bubble', 0, 3, 'aid', { r: 4, shield: 4 }) },
  switcheroo: { kind: 'technique', ...mv('Switcheroo', 0, 1, 'swap', { r: 5 }) },
  vault: { kind: 'technique', ...mv('Vault', 0, 2, 'leap', { dmg: 0 }) },
  shove: { kind: 'technique', ...mv('Shove', 0, 2, 'step', { dmg: 1 }) },
  leapfrog: { kind: 'technique', ...mv('Leapfrog', 0, 2, 'hop') },
  burrow: { kind: 'technique', ...mv('Burrow', 0, 3, 'burrow', { dmg: 2 }) },
  suplex: { kind: 'technique', ...mv('Suplex Throw', 0, 4, 'suplex', { r: 4, dmg: 3 }) },
  fling: { kind: 'technique', ...mv('Fling', 0, 2, 'fling', { r: 5, dmg: 2 }) },
  hurry: { kind: 'technique', ...mv('Hurry Up', 0, 1, 'order', { side: 0 }) },
  delay: { kind: 'technique', ...mv('Hold On', 0, 2, 'order', { side: 1 }) },
  rally: { kind: 'technique', ...mv('Rally', 0, 3, 'aid', { r: 4, vim: 3, notSelf: true }) },
  sweep: { kind: 'technique', ...mv('Leg Sweep', 0, 3, 'ring', { dmg: 1, push: 1 }) },
};
for (const k in CARDS) CARDS[k].id = k;

// Gear: one piece each, always on, never used up.
export const GEAR = {
  shoes: { name: 'Running Shoes', line: 'The first 2 steps of a turn are free.' },
  scarf: { name: 'Thick Scarf', line: 'A shield of 1 at the start of every round.' },
  battery: { name: 'Big Battery', line: '1 more vim every round.' },
  cleats: { name: 'Cleats', line: 'Can’t be shoved, pulled or thrown.' },
  collar: { name: 'Prickly Collar', line: 'Whoever hits you from the next tile takes 1.' },
  helmet: { name: 'Hard Hat', line: 'Bursts and collisions do 1 less.' },
  soles: { name: 'Painted Soles', line: 'Leaves your Colour where a walk ends.' },
  cloak: { name: 'Invisibility Cloak', line: 'Unseen until it uses a move or item or is hit. That hit does double. Ice and gum give it away, unless it flies.' },
  robe: { name: 'Sorcerer Robe', line: 'Spells cost 1 less and do 1 more. Techniques can’t be used.' },
  muscle: { name: 'Muscle Suit', line: 'Techniques cost 1 less and do 1 more. Attacks lose their extra effects, such as shoving.' },
  umbrella: { name: 'Umbrella', line: 'Nothing from above can hurt you, such as Arrow Rain.' },
  suit: { name: 'C-Suite Suit', line: 'Always the first of your side to go.' },
  pYellow: { name: 'Hypersonic Penumbra', pen: 3, line: 'Goes first every round, but every step slides until something stops it.' },
  pBlue: { name: 'Bind Penumbra', pen: 4, line: 'Full vim every round, but it can’t walk.' },
  pRed: { name: 'Phoenix Penumbra', pen: 1, line: 'Loses 1 HP after each of its turns. The first time it falls, it rises again with half its HP.' },
  pWhite: { name: 'Nova Penumbra', pen: 6, line: 'Its first attack does triple damage. Then it is out.' },
  pPink: { name: 'Sweetheart Penumbra', pen: 7, line: 'Heals 5 every turn, but can’t attack.' },
  pGreen: { name: 'Overgrowth Penumbra', pen: 2, line: 'Every turn it heals 1 and grass grows all round it. Bursts hurt it double.' },
  pBlack: { name: 'Eclipse Penumbra', pen: 5, line: 'Can’t be hit from more than 2 tiles away, but can’t hit anything further than 2 either.' },
};

// Symbols that drop on the board. They work the moment somebody steps on them.
export const SYMBOLS = { hp: ['+4 HP', '#e8364f'], vim: ['+3 vim', '#ffc93c'], mana: ['+2 mana', '#8a5cf0'], atk: ['+1 attack', '#ff7a1a'], def: ['+1 defence', '#6f86a8'] };

export const SHAPE_WORDS = {
  touch: () => 'one tile beside you', line: (m) => `straight line, up to ${m.r}`, diag: (m) => `diagonal line, up to ${m.r}`, beam: (m) => `straight line of ${m.r}, goes through everything`,
  lob: (m) => `thrown ${m.min} to ${m.max} steps away${m.plus ? ', and the 4 tiles round it' : m.square ? ', and the 8 tiles round it' : ''}`, ring: () => 'all 8 tiles round you', fan: () => 'the 3 tiles in front of you',
  dash: (m) => `run straight, up to ${m.r}`, leap: (m) => `jump like a chess knight${m.dmg ? '; hits the 4 tiles round where you land' : ''}`, pull: (m) => `drag the first thing within ${m.r} to you`,
  flip: () => 'throw a neighbour over your shoulder', hurl: (m) => `throw a neighbour up to ${m.r} tiles away`, swap: (m) => `trade places with a friend within ${m.r}`, aid: (m) => `${m.notSelf ? 'a friend' : 'you or a friend'} within ${m.r}`,
  burrow: () => 'go underground and walk under anything. Use it again, or end the turn, to pop up: 2 damage to whoever is on top', hop: () => 'jump over a neighbour', barrier: () => 'a 2 by 2 barrier with you in one corner. It takes the hits for everyone inside; barriers that touch join up',
  suplex: (m) => `pick a neighbour, then throw them up to ${m.r} at somebody`, fling: (m) => `throw your item up to ${m.r}; it stays where it lands`, order: (m) => (m.side ? 'a rival still to go this round goes last instead' : 'a friend still to go this round goes right after you'),
  trap: (m) => `hide a trap on a tile within ${m.r}. The rival only sees dust`, make: () => 'whatever comes next: usually a wooden crate, sometimes steel, now and then something better', step: () => 'push a neighbour 1 tile and step into the space', spy: (m) => `everything within ${m.r}`,
  stance: () => 'swap your other three moves for a second set', goo: () => 'your steps leave your Colour behind for the rest of the turn', find: () => 'pull out the next item from the queue', blink: (m) => `vanish and step out of any shadow within ${m.r}; hits the 4 tiles round you`, call: (m) => `a friend within ${m.r}`,
  build: (m) => `build on an empty tile${m.r > 1 ? ` within ${m.r}` : ' beside you'}`, self: () => 'yourself' };
export function describe(m) {
  const o = [];
  const big = (t) => t[0].toUpperCase() + t.slice(1);
  if (m.what && m.shape === 'build') return `${big(SHAPE_WORDS.build(m))}. ${THINGS[m.what].line}`;
  if ((m.dmg || m.run) && !['burrow'].includes(m.shape)) o.push(`${m.dmg} damage${m.run ? ', +1 for every 2 tiles run' : ''}`);
  if (m.heal) o.push(`heals friends ${m.heal}`);
  if (m.shield) o.push(`shield of ${m.shield}`);
  if (m.vim) o.push(`gives ${m.vim} vim`);
  if (m.push) o.push(`shoves ${m.push}`);
  if (m.freeze) o.push(`freezes them in a cube with ${m.freeze} HP`);
  if (m.sky) o.push('comes from above');
  if (m.parry) o.push('while it has uses left, it knocks shots back at the shooter');
  if (m.startle) o.push('startles: they lose 2 vim');
  if (m.pierce) o.push('cowering doesn’t help');
  if (m.trail) o.push('leaves a trail');
  if (m.near) return `${big(SHAPE_WORDS[m.shape](m))}. ${m.dmg} damage. Beside an enemy it becomes ${m.near.name}: ${m.near.dmg} damage, and cowering doesn’t help.`;
  return big(SHAPE_WORDS[m.shape](m)) + (o.length ? '. ' + big(o.join(', ')) : '') + '.';
}
