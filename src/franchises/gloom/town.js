// gloom Wave 4 townsfolk + RPG layer + cards + cosy data. Six townsfolk of Gloomwick Hollow (defineNPC) with branching Story
// conversations (level.ext.dialogues), the six-quest chain "The Thirteenth Hour" (level.ext.rpg; each quest requires the one before),
// gloom loot tables (registered for every level by the index), six Legendary cards (defineLegendCard) and six signature "Crooked Manor"
// furniture pieces that join the home kit's 20-piece 'manor' set (kit_home.js). The home kit already has the gloom fish and bugs.
import { defineNPC } from '../../systems/npc.js';
import { defineLootTable, defineLegendCard, defineFurniture } from '../../systems/kitdata.js';
import * as THREE from 'three';
import {mergeByMaterial} from '../../parts/homeMerge.js';
import { GL } from './models.js';

const NP = (o) => defineNPC({ franchise: 'gloom', ...o, tags: ['gloom', 'spooky', 'townsfolk', ...(o.tags || [])] });
export const TOWNSFOLK = [
  NP({ id: 'npc_gloom_mope', label: 'Mr. Mope', height: 1.85, idle: 'sway', voice: { pitch: 0.7, rate: 0.8 }, bark: 'The master is... indisposed.', tags: ['butler', 'manor'],
    look: { shape: 'tall', body: 0x1e1a2a, legs: 0x1e1a2a, sleeves: 0x1e1a2a, accent: GL.bone, hat: 'none', hair: 0x8a8a9a, extras: ['vest', 'collar'], prop: 'scroll', skin: 0xc8c0d8 },
    description: 'Mr. Mope has buttled Gloomwick Manor for three hundred years and has never once smiled. The great clock stopped at a quarter to thirteen.',
    lines: 'Do wipe your feet. The floor is haunted enough.|Tea will be served at the thirteenth hour.' }),
  NP({ id: 'npc_gloom_hazel', label: 'Witch Hazel', height: 1.5, idle: 'bob', voice: { pitch: 1.2, rate: 1.1 }, bark: 'Eye of newt? No, dear, it is just a grape.', tags: ['witch', 'shop', 'potions'],
    look: { shape: 'round', body: GL.violet, legs: GL.deep, sleeves: GL.violet, accent: GL.slime, hat: 'witch', hatC: GL.deep, hatC2: GL.pumpkin, hair: 0x9ad06a, extras: ['apron', 'nose_long'], apron: GL.plum, prop: 'mug', skin: 0xb8e0a8 },
    description: 'Witch Hazel brews friendly potions in the hut by the bog and runs the only shop in the Hollow that takes candy corn.',
    lines: 'A pinch of moonlight, a dash of bat.|Mind the cauldron, it bites.' }),
  NP({ id: 'npc_gloom_ned', label: 'Gravedigger Ned', height: 1.6, idle: 'tap', voice: { pitch: 0.85, rate: 0.95 }, bark: 'Dig, dig, dig. Never a dull moment. Lots of dull moments.', tags: ['gravedigger', 'graveyard'],
    look: { shape: 'stout', body: 0x4a4a3a, legs: 0x3a2a26, sleeves: 0x4a4a3a, accent: GL.moss, hat: 'cap', hatC: 0x3a2a26, hair: 0x6a5a4a, extras: ['beard', 'belt'], beardC: 0x6a5a4a, prop: 'wrench', skin: 0xd8b8a0 },
    description: 'Gravedigger Ned keeps the Gloomwick graveyard tidy and knows which graves are only pretending to be graves.',
    lines: 'Every hole has a story.|That one is a tunnel. Shh.' }),
  NP({ id: 'npc_gloom_quill', label: 'Miss Quill', height: 1.6, idle: 'tap', voice: { pitch: 1.15, rate: 1.05 }, bark: 'Shhh! This is a LIBRARY.', tags: ['librarian', 'books'],
    look: { shape: 'tall', body: 0x2a4a4a, legs: GL.deep, sleeves: 0x2a4a4a, accent: GL.gold, hat: 'none', hair: 0x2a1a1a, extras: ['collar', 'goggles', 'skirt'], prop: 'scroll', skin: 0xf0d8c8 },
    description: 'Miss Quill is the manor librarian. She reads by candlelight only, because the books bite in the dark.',
    lines: 'Return your books before midnight.|Overdue fines are paid in candles.' }),
  NP({ id: 'npc_gloom_odette', label: 'Farmer Odette', height: 1.5, idle: 'bob', voice: { pitch: 1.05, rate: 1.0 }, bark: 'Biggest pumpkin in the Hollow. Do not wake it.', tags: ['farmer', 'pumpkin'],
    look: { shape: 'round', body: GL.pumpkinDark, legs: 0x3a4a6a, sleeves: GL.candle, accent: GL.moss, hat: 'cowboy', hatC: 0xc8a050, hair: 0xd8873a, extras: ['apron', 'scarf'], apron: 0x3a4a6a, scarfC: GL.red, prop: 'flag', skin: 0xffd9b3 },
    description: 'Farmer Odette grows pumpkins the size of carriages in the patch behind the manor, and talks to the ravens that guard it.',
    lines: 'Pumpkins like a bit of moonlight.|The ravens are my best scarecrows.' }),
  NP({ id: 'npc_gloom_cat', label: 'The Cat', height: 0.9, idle: 'sway', voice: { pitch: 1.5, rate: 0.9 }, bark: 'Mrrrow. (It knows something.)', tags: ['cat', 'pet', 'mystery'],
    look: { shape: 'round', body: 0x1a1426, legs: 0x1a1426, sleeves: 0x1a1426, accent: GL.slime, hat: 'none', hair: 0x1a1426, extras: ['ears_cat', 'tail', 'collar'], tailC: 0x1a1426, eyes: 'slit', skin: 0x1a1426 },
    description: 'Nobody owns the Cat. The Cat owns the manor. It walks through walls, or near enough, and it always knows the way.',
    lines: 'Mrrp.|...|(The Cat stares at a portrait. Then at you.)' }),
].filter(Boolean);
export const NPC_DIALOGUE = { npc_gloom_mope: 'mope_talk', npc_gloom_hazel: 'hazel_talk', npc_gloom_ned: 'ned_talk', npc_gloom_quill: 'quill_talk', npc_gloom_odette: 'odette_talk', npc_gloom_cat: 'cat_talk' };

// ------------------------------------------------------------------ Story conversations (branching)
const Q = (quest, state) => ({ quest, state });
export const DIALOGUES = {
  mope_talk: { start: 'a', nodes: [
    { id: 'a', say: 'Welcome to Gloomwick Manor. The great clock has stopped at a quarter to thirteen, and the master will not wake until it strikes.', if: Q('th_thirteenth', 'done'), else: 'b' },
    { id: 'done', say: 'Thirteen strokes. The master stirs, the candles dance... and I believe I am almost smiling. Almost. Do take this.', emote: 'happy', do: [{ do: 'give', value: 'gloom_pumpkin_pie' }], goto: '$end' },
    { id: 'b', say: 'How may I be of service?', choices: [
      { label: 'Why did the clock stop?', goto: 'clock' }, { label: 'Who lives here?', goto: 'who' }, { label: 'Just looking around', goto: 'bye' }] },
    { id: 'clock', say: 'The Grandfather Clock in the tower is sulking. It wants its key, its hands, and its thirteenth chime. Miss Quill keeps the clockwork books.', goto: '$end' },
    { id: 'who', say: 'The master, the staff, a cat, several hundred ghosts and Madame Cobwebb in the attic. We do not speak of Madame Cobwebb.', emote: 'worried', goto: '$end' },
    { id: 'bye', say: 'Do not touch the portraits. They touch back.', goto: '$end' }] },
  hazel_talk: { start: 'a', nodes: [
    { id: 'a', say: 'Customers! Or snacks? No, customers. What will it be, dearie?', choices: [
      { label: 'Something to mend me', goto: 'heal', do: [{ do: 'heal' }] }, { label: 'What is a Snuffer?', goto: 'snuff' }, { label: 'Any gossip?', goto: 'goss' }] },
    { id: 'heal', say: 'Moonberry tonic! Fizzy, purple, only slightly haunted. Hearts mended.', emote: 'happy', goto: '$end' },
    { id: 'snuff', say: 'Little hooded things that blow out every candle they find. Keep a match handy, or relight the candle right behind them.', goto: '$end' },
    { id: 'goss', say: 'Ned found a grave that goes DOWN. Very down. Crypt down. And he has lost the key, the silly man.', goto: '$end' }] },
  ned_talk: { start: 'a', nodes: [
    { id: 'a', say: 'The crypt key? Aye, I had it. Dropped it in the dark under the old chapel. Cannot see a thing down there.', if: { item: 'gloom_crypt_key', n: 1 }, else: 'b' },
    { id: 'key', say: 'You found it! The crypt door is past the weeping willow. Mind the grabby hands in the soil, they mean well.', emote: 'happy', goto: '$end' },
    { id: 'b', say: 'What do you need, friend?', choices: [{ label: 'How do I see in the dark?', goto: 'dark' }, { label: 'Which graves are tunnels?', goto: 'tun' }, { label: 'Nothing', goto: '$end' }] },
    { id: 'dark', say: 'Carry a candle. Dark Floors only firm up where the light touches them. Drop the candle and, well. Dig, dig, dig.', goto: '$end' },
    { id: 'tun', say: 'The ones that whistle. Stomp the rotten boards in the chapel and you will see.', goto: '$end' }] },
  quill_talk: { start: 'a', nodes: [
    { id: 'a', say: 'Shh. Whisper, please. The books are sleeping.', if: { flag: 'ability:gloom_lamplighter' }, else: 'b' },
    { id: 'lamp', say: 'The Lamplighter Coat! Oh, you lovely creature. Every wick in the manor will catch for you. The Wick Seal on the tower stair will open now.', emote: 'love', goto: '$end' },
    { id: 'b', say: '(whispering) What do you seek?', choices: [{ label: 'The clockwork books', goto: 'clock' }, { label: 'Why do books bite?', goto: 'bite' }] },
    { id: 'clock', say: 'The clock tower stair is sealed with wicks. Only the old Lamplighter Coat can light them, and it hangs in the gallery the Wardens patrol. Stay out of their lanterns.', goto: '$end' },
    { id: 'bite', say: 'They are hungry for readers. Keep them lit and they purr.', emote: 'happy', goto: '$end' }] },
  odette_talk: { start: 'a', nodes: [
    { id: 'a', say: 'The ravens took a liking to you. Did you know they guard the old doors?', choices: [{ label: 'How do I win them over?', goto: 'win' }, { label: 'Nice pumpkins', goto: 'pump' }] },
    { id: 'win', say: 'Find the raven perch on the roof of the barn. Sit a while. They will give you Raven Sight, and the Raven Doors will know you.', goto: '$end' },
    { id: 'pump', say: 'Thank you! That big one is called Gerald. Gerald is asleep. Let\'s keep it that way.', emote: 'happy', set: [{ flag: 'met_gerald' }], goto: '$end' }] },
  cat_talk: { start: 'a', nodes: [
    { id: 'a', say: 'Mrrrow.', choices: [{ label: 'Pet the cat', goto: 'pet' }, { label: 'Where should I go?', goto: 'tip' }] },
    { id: 'pet', say: 'Purrrrr. (The Cat allows it. Just this once.)', emote: 'love', do: [{ do: 'heal' }], goto: '$end' },
    { id: 'tip', say: '(The Cat walks up to a crooked portrait in the hall and taps it with one paw. It sounds hollow.)', goto: '$end' }] },
};

// ------------------------------------------------------------------ RPG data: quest chain + loot
export const LOOT = {
  gloom_coffin: { label: 'Coffin', rolls: 2, guaranteed: [{ give: 'gloom_candy_corn', w: 1, n: [2, 4] }], entries: [{ give: 'sparks', w: 40, n: [6, 14] }, { give: 'gloom_pumpkin_pie', w: 15 }, { give: 'gear:@gloom', w: 15 }, { give: 'table:pantry', w: 25 }] },
  gloom_treasure_crypt: { label: 'Crypt hoard', rolls: 3, pity: 2, guaranteed: [{ give: 'gear:@gloom', w: 1 }], entries: [{ give: 'sparks', w: 30, n: [20, 40] }, { give: 'wear:@any', w: 20 }, { give: 'grand_tonic', w: 15 }, { give: 'gear:@gloom', w: 20 }, { give: 'table:potions', w: 15 }] },
};
for (const [name, table] of Object.entries(LOOT)) defineLootTable('gloom', name, table);
export const CHAIN = [
  { id: 'th_stopped', name: 'The Clock Has Stopped', giver: 'Mr. Mope', summary: 'The great clock is stuck at a quarter to thirteen. Ask the librarian what it needs.',
    offer: 'Miss Quill keeps the clockwork books in the library. Ask her, then report back. Quietly.', steps: [{ type: 'talk', who: 'Miss Quill' }, { type: 'talk', who: 'Mr. Mope' }], rewards: { xp: 40, sparks: 10 } },
  { id: 'th_candles', name: 'Candles for the Hollow', giver: 'Mr. Mope', requires: 'th_stopped', summary: 'Snuffers have blown out the graveyard lanterns. Chase three of them off and reach the chapel.',
    offer: 'Those hooded little pests have darkened the whole graveyard. Shoo three of them, then find the old chapel.', steps: [{ type: 'defeat', enemy: 'gloom_snuffer', n: 3 }, { type: 'goto', where: 'chapel', radius: 6 }], rewards: { xp: 120, sparks: 30, table: 'gloom_coffin' } },
  { id: 'th_dig', name: 'Dig Deep', giver: 'Mr. Mope', requires: 'th_candles', summary: 'Find Gravedigger Ned\'s lost Crypt Key in the dark under the chapel, then show it to him.',
    offer: 'Ned has lost the crypt key again. It is under the chapel, in the dark. Take a candle.', steps: [{ type: 'goto', where: 'crypt_key', radius: 5 }, { type: 'talk', who: 'Gravedigger Ned' }], rewards: { xp: 120, sparks: 30 } },
  { id: 'th_ravens', name: 'The Ravens\' Riddle', giver: 'Mr. Mope', requires: 'th_dig', summary: 'The tower door is a Raven Door. Earn Raven Sight at the barn perch and tell Odette.',
    offer: 'The tower door has ravens carved on it. Farmer Odette speaks raven. Ask her, then earn their trust.', steps: [{ type: 'goto', where: 'raven_perch', radius: 5 }, { type: 'talk', who: 'Farmer Odette' }], rewards: { xp: 150, sparks: 40 } },
  { id: 'th_wicks', name: 'Light the Tower Stair', giver: 'Mr. Mope', requires: 'th_ravens', summary: 'Find the Lamplighter Coat in the gallery and light the Wick Seal on the tower stair.',
    offer: 'The tower stair is sealed with wicks. The Lamplighter Coat hangs in the gallery. Do not let the Wardens see you.', steps: [{ type: 'goto', where: 'lamplighter', radius: 5 }, { type: 'goto', where: 'tower_stair', radius: 5 }], rewards: { xp: 200, sparks: 60, table: 'gloom_treasure_crypt' } },
  { id: 'th_thirteenth', name: 'The Thirteenth Hour', giver: 'Mr. Mope', requires: 'th_wicks', summary: 'The Grandfather has woken in the clock tower. Stop it and let the clock strike thirteen.',
    offer: 'The Grandfather Clock itself is the trouble, I fear. It has grown legs. Stop it, and the thirteenth hour will come. Level 4 at least, I should think.', steps: [{ type: 'defeat', enemy: 'gloom_the_grandfather', n: 1 }, { type: 'talk', who: 'Mr. Mope' }], rewards: { xp: 300, sparks: 80, table: 'boss', skill: 1 } },
];
export const GLOOM_RPG = { enemyLevel: 'auto', spread: 1, xpRate: 1.2, lootRate: 1, loot: LOOT, quests: CHAIN };

// ------------------------------------------------------------------ legend cards (cards kit: appended to the Gloomwick set)
export const LEGENDS = [
  defineLegendCard('gloom', { id: 'gloom_legend_countess', name: 'Countess Vesper', cost: 8, power: 8, hp: 10, keyword: 'Night Court', text: 'When played, every enemy toy in an unlit row loses 2 power.', art: 'gloom_countess_vesper', flavour: 'She has never seen a sunrise. She does not intend to.' }),
  defineLegendCard('gloom', { id: 'gloom_legend_coachman', name: 'Headless Coachman', cost: 7, power: 7, hp: 9, keyword: 'Midnight Run', text: 'Charges down its row: hits every enemy toy in it for 2.', art: 'gloom_headless_coachman', flavour: 'Always on time. Never looking where he is going.' }),
  defineLegendCard('gloom', { id: 'gloom_legend_grandfather', name: 'The Grandfather', cost: 6, power: 5, hp: 11, keyword: 'Thirteenth Hour', text: 'Every 3rd turn, all enemy toys skip their attack.', art: 'gloom_the_grandfather', flavour: 'Tick. Tock. Tick. BONG.' }),
  defineLegendCard('gloom', { id: 'gloom_legend_cobwebb', name: 'Madame Cobwebb', cost: 5, power: 4, hp: 8, keyword: 'Brood', text: 'When played, summons two 1/1 Cobweb Shuttles.', art: 'gloom_madame_cobwebb', flavour: 'She knits. You do not want to know with what.' }),
  defineLegendCard('gloom', { id: 'gloom_legend_veil_bell', name: 'The Veil Bell', cost: 3, power: 0, hp: 6, keyword: 'Toll', text: 'Freeze every clockwork toy in play until your next turn.', art: 'gloom_spirit_bell', flavour: 'One ring and even the clocks hold their breath.' }),
  defineLegendCard('gloom', { id: 'gloom_legend_last_candle', name: 'The Last Candle', cost: 2, power: 1, hp: 3, keyword: 'Kindle', text: 'Your other toys cannot be targeted by Watchers while it stands.', art: 'gloom_carry_candle', flavour: 'As long as it burns, someone is still awake.' }),
].filter(Boolean);

// ------------------------------------------------------------------ "Crooked Manor" signature furniture (joins the manor set)
const at = (o, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { o.position.set(x, y, z); o.rotation.set(rx, ry, rz); return o; };
const glow = (kit, r, c) => { const m = kit.sphere(r, kit.mat(c, { emissive: c, emissiveIntensity: 0.9 })); m.castShadow = false; return m; };
const FU = (o) => defineFurniture('gloom', { set: 'manor', accent: GL.plum, ...o, tags: ['gloom', 'spooky', 'manor', ...(o.tags || [])] });
// A six-sided taper gives the coffin a shoulder and a narrow foot.
// The raised upper lid hinges under the pillow along the headboard.
function coffinBed(kit){
  const g=kit.group(),ruby=0x9a2548,lining=0xcb425c;
  function plank(points,h,color,y,bevel=0){
    const outline=new THREE.Shape(points.map(([x,z])=>new THREE.Vector2(x,-z)));
    const geo=new THREE.ExtrudeGeometry(outline,{depth:h,bevelEnabled:bevel>0,
      bevelThickness:bevel,bevelSize:bevel,bevelSegments:1});
    geo.rotateX(-Math.PI/2);
    const mesh=kit.mesh(geo,kit.mat(color));g.add(mesh);mesh.position.y=y;return mesh;
  }
  const hex=[[-.339,-1.114],[.339,-1.114],[.53,-.604],[.29,1.105],[-.29,1.105],[-.53,-.604]];
  const inset=s=>hex.map(([x,z])=>[x*s,z*s]);
  plank(inset(.967),.094,GL.woodDark,0);
  plank(hex,.029,GL.gold,.093);
  plank(inset(.98),.186,GL.wood,.123,.009);
  plank(hex,.04,GL.woodDark,.316,.012);
  plank(inset(.907),.019,GL.gold,.363);
  plank(inset(.838),.034,ruby,.367,.009);
  plank([[-.391,-.356],[.391,-.356],[.236,.918],[-.236,.918]],.034,lining,.404,.012);
  g.add(at(kit.roundedBox(.697,.135,.419,.06,GL.ghost),0,.404,-.62));
  g.add(at(kit.roundedBox(.781,.049,.106,.023,ruby),0,.427,-.304));
  for(const side of [-1,1]){
    for(const z of [-.145,.611]){
      const x=side*(.544-(z+.604)*.14);
      const handle=kit.group();g.add(at(handle,x,.173,z,0,-.14*side));
      for(const j of [-1,1])handle.add(at(kit.box(.099,.066,.059,GL.gold),0,0,j*.138));
      handle.add(at(kit.box(.031,.037,.314,GL.gold),side*.051,.012,0));
    }
    for(const z of [.032,.39,.758])g.add(at(kit.cyl(.029,.031,.022,ruby,8),.158*side,.437,z));
  }
  const lid=kit.group();g.add(at(lid,0,.317,-1.077,-1.223));
  lid.add(at(kit.roundedBox(.758,.049,.477,.023,GL.woodDark),0,0,.238));
  lid.add(at(kit.box(.659,.02,.386,GL.plum),0,-.018,.238));
  lid.add(at(kit.cyl(.092,.092,.021,GL.gold,8),0,-.037,.263));
  lid.add(at(kit.cyl(.077,.077,.019,GL.plum,8),.039,-.05,.265));
  return mergeByMaterial(g);
}
function batMat(kit){
  const g=kit.group();
  function layer(parent,points,color,y,d=.007){
    const outline=new THREE.Shape(points.map(([x,z])=>new THREE.Vector2(x,-z)));
    const geo=new THREE.ExtrudeGeometry(outline,{depth:d,bevelEnabled:false}).rotateX(-Math.PI/2);
    parent.add(at(kit.mesh(geo,kit.mat(color)),0,y,0));
  }
  const wings=[[.085,-.222],[.458,-.462],[.958,-.504],[.884,-.413],[.988,.117],
    [.821,.037],[.671,.063],[.603,.239],[.534,.155],[.388,.145],[.294,.393],[.187,.298],[.102,.32]];
  for(const side of [-1,1]){
    const wing=kit.group();
    wing.name=side<0?'animBatL':'animBatR';g.add(wing);
    layer(wing,wings.map(([x,z])=>[x*side,z]),GL.plum,0,.013);
    layer(wing,wings.map(([x,z])=>[(x*.938+.036)*side,z*.916]),GL.violet,.011,.01);
    for(const [x,z] of [[.91,.038],[.586,.162],[.299,.288]])layer(wing,[[.454,-.402],[x,z],[.489,-.401]].map(([u,v])=>[u*side,v]),GL.plum,.021);
    mergeByMaterial(wing);
  }
  layer(g,[[-.149,-.451],[0,-.359],[.149,-.451],[.211,-.148],[.127,.298],[0,.576],[-.127,.298],[-.211,-.148]],GL.deep,0,.031);
  for(const x of [-.081,.081]){
    g.add(at(kit.cyl(.034,.038,.009,GL.gold,8),x,.029,-.198));
    g.add(at(kit.cyl(.018,.018,.004,GL.deep,6),x,.036,-.193));
  }
  return mergeByMaterial(g);
}
function ravenPerch(kit){
  const g=kit.group(),ink=0x211b33;
  const oval=(x,y,z,w,h,d,color)=>{
    const o=kit.mesh(new THREE.SphereGeometry(.5,10,8),kit.mat(color));
    o.scale.set(w,h,d);g.add(at(o,x,y,z));return o;
  };
  g.add(kit.cyl(.226,.259,.055,GL.iron,12));
  g.add(at(kit.cyl(.132,.196,.081,GL.woodDark,12),0,.055,0));
  g.add(at(kit.cyl(.024,.041,1.107,GL.iron,8),0,.103,0));
  for(let j=0;j<4;j++){
    const a=j*Math.PI/2;
    g.add(at(kit.box(.197,.047,.037,GL.gold),0,.71+j*.047,0,0,a,.49));
  }
  for(const side of [-1,1]){
    g.add(at(kit.cyl(.015,.019,.314,GL.iron,6),0,.899,0,0,0,side*.614));
    g.add(at(kit.cyl(.026,.029,.055,GL.gold,7),.192*side,1.123,0));
    g.add(at(kit.box(.044,.073,.07,GL.gold),side*.069,1.182,.027));
    oval(side*.132,1.296,-.021,.107,.155,.329,GL.violet).rotation.x=-.628;
  }
  g.add(at(kit.roundedBox(.524,.075,.077,.031,GL.woodDark),0,1.136,0));
  oval(0,1.331,-.027,.286,.284,.338,ink);
  oval(0,1.451,.066,.267,.249,.247,ink);
  oval(0,1.402,.175,.136,.054,.201,GL.gold);
  const eyes=kit.group();eyes.name='animBlink';eyes.position.set(0,1.485,.18);g.add(eyes);
  for(const side of [-1,1]){
    const eye=kit.mesh(new THREE.SphereGeometry(.024,8,6),kit.glow(GL.slime));
    eyes.add(at(eye,side*.049,0,0));
  }
  return mergeByMaterial(g);
}
export const FURNITURE = [
  FU({ id: 'gloom_coffin_bed', label: 'Coffin Bed', size: [1.1, 0.8, 2.3], layer: 'floor', verb: 'sleep', price: 1800, desc: 'A velvet-lined coffin with a plump pillow, lid propped open. Surprisingly cosy',
    build:coffinBed }),
  FU({ id: 'gloom_jack_lamp', label: 'Jack-o\'-Lantern Lamp', size: [0.6, 1.2, 0.6], layer: 'floor', verb: 'light', price: 700, desc: 'A carved pumpkin on a crooked iron stand, grinning with candlelight',
    build: (kit) => { const g = kit.group(); g.add(kit.cyl(0.25, 0.28, 0.06, GL.iron, 12)); g.add(at(kit.cyl(0.04, 0.04, 0.8, GL.iron, 6), 0, 0, 0, 0, 0, 0.06)); g.add(at(kit.blob(0.26, GL.pumpkin, undefined, 1.2, 0.85, 1.2), 0.04, 0.8, 0));
      g.add(at(kit.cyl(.036,.045,.117,GL.moss,6),.04,1.193,0));
      const light=kit.group();light.name='glowLamp';g.add(light);
      for(const a of [-1,1]){
        g.add(at(kit.sphere(.048,GL.woodDark),.04+a*.102,.983,.271));
        light.add(at(glow(kit,.039,GL.flame),.04+a*.102,1.001,.289));
      }
      g.add(at(kit.box(.157,.044,.023,GL.woodDark),.04,.914,.295));
      light.add(at(kit.box(.122,.027,.012,kit.glow(GL.flame)),.04,.92,.306));
      return g; } }),
  FU({ id: 'gloom_crystal_ball_table', label: 'Crystal Ball Table', size: [0.9, 1.15, 0.9], layer: 'floor', verb: 'toy', price: 1500, desc: 'A round fortune-teller\'s table with a fringed cloth and a swirling crystal ball',
    build: (kit) => { const g = kit.group(); g.add(kit.cyl(0.08, 0.12, 0.75, GL.woodDark, 8)); g.add(at(kit.cyl(0.45, 0.45, 0.05, GL.wood, 20), 0, 0.75, 0)); g.add(at(kit.cyl(0.47, 0.42, 0.18, GL.violet, 20), 0, 0.6, 0));
      g.add(at(kit.cyl(0.12, 0.14, 0.06, GL.gold, 10), 0, 0.8, 0)); const b = kit.sphere(0.16, kit.mat(GL.lilac, { transparent: true, opacity: 0.7, emissive: GL.plum, emissiveIntensity: 0.6 })); b.position.y=.845;g.add(b);
      const swirl=kit.group();swirl.name='animCrystal';g.add(swirl);
      for(let j=0;j<3;j++){
        const a=j*2.094;
        swirl.add(at(glow(kit,.026,GL.lilac),Math.cos(a)*.089,.926+j*.051,Math.sin(a)*.089));
      } return g; } }),
  FU({ id: 'gloom_raven_perch', label: 'Raven Perch', size: [0.6, 1.6, 0.6], layer: 'floor', verb: 'display', price: 900, desc: 'A twisted iron perch with a sleepy stuffed raven that blinks when you are not looking',
    build:ravenPerch }),
  FU({ id: 'gloom_ghost_armoire', label: 'Ghostly Armoire', size: [1.3, 2.1, 0.7], layer: 'floor', verb: 'display', price: 2100, top: 2.05, desc: 'A tall crooked wardrobe; a friendly bedsheet ghost peeks out of the door',
    build: (kit) => { const g = kit.group(); const body = kit.roundedBox(1.3, 1.98, 0.7, 0.06, GL.woodDark); g.add(body); g.add(at(kit.box(1.36, 0.1, 0.76, GL.wood), 0, 1.95, 0));
      g.add(at(kit.box(0.58, 1.7, 0.04, GL.wood), -0.32, 0.15, 0.36)); const door = kit.box(0.58, 1.7, 0.04, GL.wood); at(door, 0.55, 0.15, 0.55, 0, -0.9); g.add(door);
      g.add(at(kit.blob(0.24, kit.mat(GL.ghost, { transparent: true, opacity: 0.85 }), undefined, 1, 1.4, 0.8), 0.25, 0.9, 0.3)); for (const sx of [-1, 1]) g.add(at(kit.sphere(0.035, GL.deep), 0.25 + sx * 0.08, 1.2, 0.48)); return g; } }),
  FU({ id: 'gloom_bat_rug', label: 'Bat-Wing Rug', size: [2, 0.04, 1.2], layer: 'rug', verb: 'bounce', price: 800, desc: 'A fluttering violet spring mat. Use it to bounce, or set it to spring on step or landing.',
    build:batMat }),
].filter(Boolean);
