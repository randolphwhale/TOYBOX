// SUM MONS prototype: every creature, move, card, building and item. Numbers only, no logic (that is rules.js).
// Colours: each one beats the ground of the next: red > green > yellow > blue > red. 0 is plain.
export const RED = 1, GREEN = 2, YELLOW = 3, BLUE = 4;
export const COLOURS = [null,
  { id: 'red', name: 'Red', ground: 'embers', beats: GREEN, why: 'Fire burns clover', hex: '#e8452f', light: '#ff8d62', deep: '#a92318' },
  { id: 'green', name: 'Green', ground: 'clover', beats: YELLOW, why: 'Roots earth static', hex: '#2fa84a', light: '#7ddc6a', deep: '#1b6f3c' },
  { id: 'yellow', name: 'Yellow', ground: 'static', beats: BLUE, why: 'Sparks run through puddles', hex: '#f5b50f', light: '#ffe063', deep: '#a86c00' },
  { id: 'blue', name: 'Blue', ground: 'puddle', beats: RED, why: 'Water puts out embers', hex: '#2b86e0', light: '#72c6ff', deep: '#1a4fa0' }];
export const beatenBy = (g) => COLOURS.findIndex((c) => c && c.beats === g);

// Shapes a move can have:
//   touch  one of the 4 tiles beside you          line r   straight, stops at the first thing in the way
//   diag r the same on diagonals                  beam r   straight, through everything
//   lob    any tile min to max steps away, over things (plus: also the 4 tiles round it)
//   ring   all 8 tiles round you                  fan      the 3 tiles in front of you
//   dash r run straight, hit what stops you       leap     jump like a chess knight
//   pull r drag the first thing in a line to you  flip     throw a neighbour over your shoulder
//   hurl r throw a neighbour away from you        swap r   trade places with a friend
//   aid r  help a friend (or yourself)            build r  put something on an empty tile
const R = RED, G = GREEN, Y = YELLOW, B = BLUE;
const mv = (name, colour, cost, shape, o = {}) => ({ name, colour, cost, shape, dmg: 0, ...o });

export const MONS = {
  heximp: { name: 'Heximp', model: 'pet_heximp', colour: R, hp: 12, vim: 6, speed: 8, cower: 2, role: 'back', line: 'Lobs embers over walls, then hops away.',
    moves: [mv('Cinder Toss', R, 3, 'lob', { min: 2, max: 4, dmg: 2 }), mv('Hex Hop', R, 2, 'leap', { dmg: 1 }), mv('Candle Row', R, 4, 'beam', { r: 4, dmg: 2 }), mv('Campfire', R, 4, 'build', { r: 1, what: 'campfire' })] },
  ramrod: { name: 'Ramrod', model: 'enemy_charger', colour: R, hp: 16, vim: 6, speed: 6, cower: 3, role: 'front', line: 'Charges like a rook. Longer run, harder hit.',
    moves: [mv('Ram Rush', 0, 4, 'dash', { r: 5, dmg: 2, run: 1, push: 2 }), mv('Headbutt', 0, 2, 'touch', { dmg: 2, push: 1 }), mv('Hot Hooves', R, 3, 'ring', { dmg: 1 }), mv('Skid', R, 2, 'dash', { r: 3, dmg: 1, trail: true })] },
  king: { name: 'King Grumble', model: 'boss_core', colour: R, hp: 21, vim: 5, speed: 2, cower: 3, role: 'front', heavy: true, line: 'Slow and enormous. Throws people.',
    moves: [mv('Haymaker', 0, 4, 'fan', { dmg: 4 }), mv('Hurl', 0, 3, 'hurl', { r: 3, dmg: 2 }), mv('Bellow', 0, 2, 'beam', { r: 3, dmg: 0, push: 1 }), mv('Belly Flop', R, 4, 'leap', { dmg: 3 })] },
  tumblet: { name: 'Tumblet', model: 'pet_tumblet', colour: G, hp: 14, vim: 6, speed: 7, cower: 3, role: 'mid', line: 'Rolls out a road of clover for its friends.',
    moves: [mv('Tumble', G, 3, 'dash', { r: 4, dmg: 2, trail: true, push: 1 }), mv('Ear Slap', 0, 2, 'touch', { dmg: 2 }), mv('Pollen Puff', G, 3, 'lob', { min: 1, max: 3, plus: true, dmg: 0, heal: 2 }), mv('Sprout', G, 4, 'build', { r: 1, what: 'sprout' })] },
  spitter: { name: 'Spitter', model: 'enemy_turret', colour: G, hp: 13, vim: 6, speed: 4, cower: 3, role: 'back', step: 2, line: 'A potted sharpshooter. Walking costs it double.',
    moves: [mv('Seed Shot', G, 3, 'line', { r: 6, dmg: 3 }), mv('Root Reel', G, 2, 'pull', { r: 4, dmg: 1 }), mv('Bramble Lob', G, 3, 'lob', { min: 2, max: 4, plus: true, dmg: 1 }), mv('Seedling', G, 5, 'build', { r: 2, what: 'seedling' })] },
  flipshell: { name: 'Flipshell', model: 'cw_flipshell', colour: G, hp: 18, vim: 5, speed: 3, cower: 5, role: 'front', line: 'A wall with a face. Hides better than anyone.',
    moves: [mv('Shell Shove', 0, 2, 'touch', { dmg: 1, push: 3 }), mv('Moss Stomp', G, 3, 'ring', { dmg: 2 }), mv('Snap', G, 3, 'touch', { dmg: 3 }), mv('Shell Shelter', 0, 2, 'aid', { r: 2, shield: 3 })] },
  deckcrab: { name: 'Deckcrab', model: 'pet_deckcrab', colour: B, hp: 16, vim: 6, speed: 5, cower: 4, role: 'front', line: 'Snips, then flips you behind its lines.',
    moves: [mv('Snip', B, 3, 'touch', { dmg: 3 }), mv('Heave-Ho', 0, 2, 'flip', { dmg: 1 }), mv('Bubble Lob', B, 3, 'lob', { min: 2, max: 3, plus: true, dmg: 1 }), mv('Sandcastle', B, 3, 'build', { r: 1, what: 'castle' })] },
  shellby: { name: 'Shellby', model: 'enemy_shell', colour: B, hp: 15, vim: 6, speed: 6, cower: 4, role: 'mid', line: 'Tucks in and becomes a cannonball.',
    moves: [mv('Shell Spin', B, 3, 'dash', { r: 6, dmg: 2, push: 2 }), mv('Bonk', 0, 2, 'touch', { dmg: 2 }), mv('Slosh', B, 3, 'fan', { dmg: 2 }), mv('Slipstream', B, 2, 'dash', { r: 3, dmg: 1, trail: true })] },
  toad: { name: 'Bounder Toad', model: 'travel_bounder', colour: B, hp: 15, vim: 6, speed: 7, cower: 3, role: 'mid', line: 'Leaps like a knight, and that tongue!',
    moves: [mv('Leapfrog', B, 3, 'leap', { dmg: 2 }), mv('Tongue', 0, 2, 'pull', { r: 4, dmg: 1 }), mv('Big Croak', 0, 3, 'ring', { dmg: 1, push: 1 }), mv('Puddle Spit', B, 3, 'line', { r: 4, dmg: 2 })] },
  zoomstrut: { name: 'Zoomstrut', model: 'travel_zoomstrut', colour: Y, hp: 13, vim: 7, speed: 10, cower: 2, role: 'mid', line: 'First to move, first in trouble.',
    moves: [mv('Peck', 0, 2, 'touch', { dmg: 2 }), mv('Static Sprint', Y, 3, 'dash', { r: 5, dmg: 2, trail: true }), mv('Big Kick', 0, 3, 'touch', { dmg: 1, push: 4 }), mv('Spark Shake', Y, 4, 'ring', { dmg: 2 })] },
  flit: { name: 'Flit', model: 'enemy_flyer', colour: Y, hp: 11, vim: 7, speed: 9, cower: 2, role: 'mid', fly: true, line: 'Flies over everything. Strikes like a bishop.',
    moves: [mv('Zap Dive', Y, 3, 'diag', { r: 4, dmg: 3 }), mv('Gust', 0, 2, 'fan', { dmg: 0, push: 2 }), mv('Dazzle', Y, 3, 'lob', { min: 1, max: 3, dmg: 1, startle: true }), mv('Airlift', 0, 2, 'swap', { r: 4 })] },
  wobbler: { name: 'Wobbler', model: 'enemy_walker', colour: Y, hp: 14, vim: 6, speed: 5, cower: 3, role: 'back', line: 'Everyone’s first friend. Hands out the energy.',
    moves: [mv('Bop', 0, 2, 'touch', { dmg: 2 }), mv('Jolt', Y, 3, 'beam', { r: 3, dmg: 2 }), mv('Pep Talk', 0, 3, 'aid', { r: 3, vim: 3, notSelf: true }), mv('Spark Rod', Y, 4, 'build', { r: 1, what: 'rod' })] },
};
for (const k in MONS) MONS[k].id = k;

// Buildings and scenery. Every building spreads its Colour to the 4 tiles beside it when a round starts, then does its own thing.
export const THINGS = {
  rock: { name: 'Boulder', hp: 9, line: 'In the way. Shove somebody into it.' },
  crate: { name: 'Crate', hp: 2, line: 'Something is inside. Break it open.' },
  campfire: { name: 'Campfire', hp: 4, colour: R, line: 'Each round: spreads embers and burns enemies beside it for 2.' },
  sprout: { name: 'Sprout', hp: 4, colour: G, line: 'Each round: spreads clover and heals friends beside it by 2.' },
  seedling: { name: 'Seedling', hp: 3, colour: G, line: 'Each round: spreads clover and shoots the nearest enemy within 4 for 2.' },
  castle: { name: 'Sandcastle', hp: 6, colour: B, line: 'Each round: spreads puddles and gives friends beside it a shield of 1.' },
  rod: { name: 'Spark Rod', hp: 4, colour: Y, line: 'Each round: spreads static and gives friends beside it 2 vim.' },
};

export const ITEMS = {
  bun: { name: 'Jam Bun', line: 'Heal 5.', shape: 'self', heal: 5 },
  fizz: { name: 'Fizz', line: 'Gain 4 vim.', shape: 'self', vim: 4 },
  bomb: { name: 'Cherry Bomb', line: 'Throw it 1 to 4 tiles: 3 damage there and 3 beside it.', shape: 'lob', min: 1, max: 4, plus: true, dmg: 3 },
  pot: { name: 'Paint Pot', line: 'Splash your own Colour on a tile up to 3 away and all 8 round it.', shape: 'lob', min: 0, max: 3, square: true, own: true, dmg: 0 },
};

// Cards that take the place of a creature's own move: at most one weapon, one spell and one technique each.
export const CARDS = {
  sword: { kind: 'weapon', uses: 5, ...mv('Wooden Sword', 0, 3, 'fan', { dmg: 3 }) },
  sling: { kind: 'weapon', uses: 4, ...mv('Slingshot', 0, 3, 'line', { r: 5, dmg: 3 }) },
  mallet: { kind: 'weapon', uses: 3, ...mv('Toy Mallet', 0, 4, 'touch', { dmg: 4, push: 2 }) },
  fireball: { kind: 'spell', ...mv('Fireball', R, 4, 'lob', { min: 2, max: 4, dmg: 3 }) },
  vines: { kind: 'spell', ...mv('Vine Rope', G, 2, 'pull', { r: 4, dmg: 1 }) },
  thunder: { kind: 'spell', ...mv('Thunderclap', Y, 4, 'ring', { dmg: 2 }) },
  splash: { kind: 'spell', ...mv('Bucket Splash', B, 3, 'lob', { min: 1, max: 3, plus: true, dmg: 1 }) },
  bubble: { kind: 'spell', ...mv('Shield Bubble', 0, 3, 'aid', { r: 4, shield: 4 }) },
  switcheroo: { kind: 'technique', ...mv('Switcheroo', 0, 1, 'swap', { r: 5 }) },
  vault: { kind: 'technique', ...mv('Vault', 0, 2, 'leap', { dmg: 0 }) },
  sweep: { kind: 'technique', ...mv('Leg Sweep', 0, 3, 'ring', { dmg: 1, push: 1 }) },
};
for (const k in CARDS) CARDS[k].id = k;

export const SHAPE_WORDS = {
  touch: () => 'one tile beside you', line: (m) => `straight line, up to ${m.r}`, diag: (m) => `diagonal line, up to ${m.r}`, beam: (m) => `straight line of ${m.r}, goes through everything`,
  lob: (m) => `lobbed ${m.min} to ${m.max} steps away${m.plus ? ', and the 4 tiles round it' : m.square ? ', and the 8 tiles round it' : ''}`, ring: () => 'all 8 tiles round you', fan: () => 'the 3 tiles in front of you',
  dash: (m) => `run straight, up to ${m.r}`, leap: (m) => `jump like a chess knight${m.dmg ? '; hits the 4 tiles round where you land' : ''}`, pull: (m) => `drag the first thing within ${m.r} to you`,
  flip: () => 'throw a neighbour over your shoulder', hurl: (m) => `throw a neighbour up to ${m.r} tiles away`, swap: (m) => `trade places with a friend within ${m.r}`, aid: (m) => `${m.notSelf ? 'a friend' : 'you or a friend'} within ${m.r}`,
  build: (m) => `build on an empty tile${m.r > 1 ? ` within ${m.r}` : ' beside you'}`, self: () => 'yourself' };
export function describe(m) {
  const o = [];
  const big = (t) => t[0].toUpperCase() + t.slice(1);
  if (m.what) return `${big(SHAPE_WORDS.build(m))}. ${THINGS[m.what].line}`;
  if (m.dmg || m.run) o.push(`${m.dmg} damage${m.run ? ', +1 for every 2 tiles run' : ''}`);
  if (m.heal) o.push(`heals friends ${m.heal}`);
  if (m.shield) o.push(`shield of ${m.shield}`);
  if (m.vim) o.push(`gives ${m.vim} vim`);
  if (m.push) o.push(`shoves ${m.push}`);
  if (m.startle) o.push('startles: they lose 2 vim');
  if (m.trail) o.push('leaves a trail');
  return big(SHAPE_WORDS[m.shape](m)) + (o.length ? '. ' + big(o.join(', ')) : '') + '.';
}
