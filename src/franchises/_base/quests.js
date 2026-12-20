// Wave 3 content file (stream W3-npc): townsfolk (defineNPC, 2+ per franchise), vendor stalls (Sparks shops), quest items
// (collect-for-NPC), deliverable props (carry to an NPC), quest flags (escort goals), the Snap Camera (photo quests) and the
// "Town" showcase level exported as `townShowcase`.
// Default export: array of part defs (shown under franchise 'meadow' unless a def sets franchise).
import * as THREE from 'three';
import { defineNPC } from '../../systems/npc.js';
import { npcHub } from '../../systems/npc.js';
import { makeStall } from '../../systems/shop.js';
import { defineProp, defineWeapon } from '../../systems/api.js';
import { Collectible, toWorld, burst, sound } from '../../gfx/partkit.js';
import { Entity } from '../../play/Entity.js';
import { sensorCyl } from '../../collision/shapes.js';
import { fkit } from '../_shared/fkit.js';

// ================================================================== townsfolk (2+ per franchise)
const N = (id, franchise, label, look, o = {}) => defineNPC({ id: 'npc_' + id, franchise, label, look, ...o });
const SKIN = [0xffd9b3, 0xf2c19a, 0xd99a6c, 0xa86b45, 0x7a4a2e];
export const NPC_DEFS = [
  // meadow "Wobble Meadows"
  N('meadow_baker', 'meadow', 'Baker Bun', { shape: 'round', body: 0xfff4e0, legs: 0x8a5a2e, accent: 'accent', hat: 'chef', extras: ['apron', 'mustache'], apron: 0xffffff, hair: 0x8a5a2e, prop: 'tray', skin: SKIN[0] },
    { idle: 'bob', voice: { pitch: 1.05 }, bark: 'Fresh buns! Still warm!', lines: 'Morning, sunshine! Nothing beats the smell of fresh bread.|Have you tried my honey buns? Everyone says they wobble!' }),
  N('meadow_farmer', 'meadow', 'Farmer Tilly', { shape: 'bean', body: 0x4d8dff, legs: 0x3a5fb0, sleeves: 0xffd23f, accent: 0xff5a5a, hat: 'straw', hatC: 0xff5a5a, hair: 0xd9a040, prop: 'basket', skin: SKIN[1], extras: ['scarf'], scarfC: 0xff5a5a },
    { idle: 'sway', voice: { pitch: 1.15 }, lines: 'The carrots are extra wobbly this year.|Mind the sheep. They bite. Only a little.' }),
  N('meadow_kid', 'meadow', 'Pip the Kid', { shape: 'bean', h: 1.1, body: 0x6cd24a, legs: 0x4f6a8a, accent: 0xff9a2e, hat: 'cap', hatC: 0xff9a2e, hair: 0x3a2a24, prop: 'ball', skin: SKIN[2] },
    { idle: 'hop', height: 1.1, voice: { pitch: 1.55, rate: 1.2 }, bark: 'I\'m lost...', lines: 'I chased a butterfly and now I don\'t know where I am!|Can you take me home? {Follow me!>C>Yay! Lead the way!}{Not now}' }),
  // star "Starhopper Squadron"
  N('star_mechanic', 'star', 'Wrench-7', { shape: 'robot', body: 'hull', legs: 'navy', accent: 'accent', sleeves: 'navy', hands: 'metal', headC: 'hull', extras: ['antenna', 'glow_core', 'shoulder'], hat: 'none', prop: 'wrench' },
    { idle: 'tap', voice: { pitch: 0.7, rate: 1.25 }, bark: 'Beep. Hull integrity: wobbly.', lines: 'GREETINGS, ORGANIC. I fix ships. And toasters.|Would you like a joke? {Yes>>Why did the robot cross the road? It was programmed to. HA. HA.}{No>>Understandable. Humor module sad.}' }),
  N('star_cadet', 'star', 'Cadet Nova', { shape: 'bean', body: 'navy', legs: 'navy', sleeves: 'hull', accent: 'accent', hat: 'helmet', hatC: 'hull', hatC2: 'accent', extras: ['belt', 'collar'], beltC: 'accent', hair: 0xffd23f, skin: SKIN[3] },
    { idle: 'bob', voice: { pitch: 1.2 }, lines: 'Cadet Nova, Starhopper Squadron! First week on the job.|I\'m supposed to log the locals. Want to help? {Sure!>D>Great! Go say hi to Old Mossbeard and Cap\'n Barnaby for me!}{Busy, sorry}' }),
  // realm "Emberhold"
  N('realm_smith', 'realm', 'Mistress Ember', { shape: 'stout', body: 'green', legs: 'dark', accent: 'ember', extras: ['apron', 'belt'], apron: 0x6b4a32, beltC: 'metal', hair: 0xd8432e, hat: 'bandana', hatC: 'ember', prop: 'hammer', skin: SKIN[1] },
    { idle: 'tap', voice: { pitch: 0.95 }, bark: 'Clang! Clang!', lines: 'Need something sharpened? Bring sparks, not sob stories.|Every blade I forge is a tiny bit wobbly. On purpose.' }),
  N('realm_wizard', 'realm', 'Old Mossbeard', { shape: 'tall', body: 'purple', legs: 'purple', sleeves: 'purple', accent: 'purple', hatC: 'purple', hatC2: 'ember', hat: 'wizard', extras: ['beard', 'cape'], capeC: 'green', beardC: 0xf2f2f2, hair: 0xd0d0d0, prop: 'staff', skin: SKIN[0] },
    { idle: 'sway', voice: { pitch: 0.72, rate: 0.85 }, bark: 'Hmm? Hmmmm.', lines: 'Ah, a young adventurer! I was young once. Tuesday, I think.|Magic is easy. Remembering where you left your hat is hard.' }),
  N('realm_squire', 'realm', 'Squire Wren', { shape: 'bean', h: 1.3, body: 'stone', legs: 'dark', sleeves: 'metal', accent: 'purple', hat: 'helmet', hatC: 'metal', hatC2: 'purple', extras: ['cape'], capeC: 'purple', hair: 0x8a5a2e, prop: 'flag', skin: SKIN[2] },
    { idle: 'bob', height: 1.3, voice: { pitch: 1.35 }, lines: 'One day I\'ll be a real knight! I already have the helmet.|It is slightly too big.' }),
  // tide "Brinebeard Bay"
  N('tide_captain', 'tide', 'Cap\'n Barnaby', { shape: 'stout', body: 'dark', legs: 0x3b4450, sleeves: 'dark', accent: 'coral', hat: 'tricorn', hatC: 0x262c35, hatC2: 'brass', extras: ['beard', 'eyepatch', 'belt'], beltC: 'brass', beardC: 0x3a2a24, hair: 0x3a2a24, skin: SKIN[1] },
    { idle: 'sway', voice: { pitch: 0.78 }, bark: 'Yarr! Fine weather!', lines: 'Arr, I sailed the Seven Puddles, I did!|Never trust a crab with a monocle. Trust me.' }),
  N('tide_fishmonger', 'tide', 'Marlo the Fishmonger', { shape: 'bean', body: 'sea', legs: 'wood', accent: 'coral', hat: 'bandana', hatC: 'coral', extras: ['apron'], apron: 0xf3ead2, hair: 0x2a2340, prop: 'fish', skin: SKIN[3] },
    { idle: 'bob', voice: { pitch: 1.0 }, bark: 'Fish! Fresh-ish fish!', lines: 'Today\'s catch: one fish. It\'s a very good fish.|Smell it? No? Good. That means it\'s fresh.' }),
  // gulch "Brasswater Gulch"
  N('gulch_sheriff', 'gulch', 'Sheriff Dusty', { shape: 'tall', body: 0xf5ead8, legs: 0x4a4f58, sleeves: 0xf5ead8, accent: 'rust', hat: 'cowboy', hatC: 0x7a4a2a, hatC2: 'brass', extras: ['vest', 'mustache', 'belt'], beltC: 0x7a4a2a, beardC: 0x5a3a22, hair: 0x5a3a22, skin: SKIN[2] },
    { idle: 'tap', voice: { pitch: 0.85, rate: 0.9 }, bark: 'Howdy, partner.', lines: 'This town ain\'t big enough for the... no wait, it\'s plenty big.|Keep your boots clean and your coins shiny.' }),
  N('gulch_tinker', 'gulch', 'Cogsby the Tinker', { shape: 'round', body: 'brass', legs: 'dark', accent: 'rust', hat: 'tophat', hatC: 0x2a2228, hatC2: 'brass', extras: ['goggles', 'pack'], hair: 0xf5f5f0, prop: 'wrench', skin: SKIN[0] },
    { idle: 'bob', voice: { pitch: 1.1, rate: 1.15 }, lines: 'Steam! Gears! Springs! Isn\'t it all marvelous?|I built a machine that builds machines. It keeps building me hats.' }),
  // gloom "Gloomwick Hollow"
  N('gloom_ghost', 'gloom', 'Wisp Widdershins', { shape: 'ghost', body: 0xf2eeff, eyes: 'button', hat: 'none', hands: 0xf2eeff, sleeves: 0xf2eeff, extras: ['scarf'], scarfC: 'pumpkin' },
    { idle: 'float', voice: { pitch: 1.3, rate: 0.9 }, bark: 'Boo! ...was that scary?', ouch: ['That went right through me!', 'Hey! Ghosts have feelings!'], lines: 'Oooo-hello! Don\'t be scared, I\'m mostly harmless.|I lost my sheet in the wash. This is my spare.' }),
  N('gloom_witch', 'gloom', 'Auntie Hazel', { shape: 'bean', body: 'violet', legs: 'dark', accent: 'pumpkin', hat: 'witch', hatC: 'dark', hatC2: 'pumpkin', extras: ['nose_long', 'skirt'], hair: 0x8cff6a, prop: 'broom', skin: 0xc8e6b0 },
    { idle: 'sway', voice: { pitch: 1.05 }, bark: 'Hee hee hee!', lines: 'Cackle cackle! Oh pardon me, force of habit.|My potions need moonpetals. Will you pick 3 for me? {Of course!>B>Lovely! They glow, you can\'t miss them.}{Maybe later}' }),
  // fern "Thunderfern Valley"
  N('fern_elder', 'fern', 'Elder Fernback', { shape: 'stout', body: 'jungle', legs: 'dark', accent: 'clay', hat: 'headband', hatC: 'clay', extras: ['beard'], beardC: 'bone', hair: 'bone', prop: 'staff', skin: SKIN[3] },
    { idle: 'sway', voice: { pitch: 0.8, rate: 0.85 }, lines: 'The great beasts walked here long ago... and some still do.|Listen to the ferns. They are mostly saying "rustle".' }),
  N('fern_explorer', 'fern', 'Ranger Jun', { shape: 'bean', body: 0xe8c98a, legs: 0x8a5a36, accent: 'clay', hat: 'cowboy', hatC: 0xa89a80, hatC2: 'clay', extras: ['pack', 'scarf'], scarfC: 'jungle', hair: 0x2b2230, prop: 'lantern', skin: SKIN[2] },
    { idle: 'bob', voice: { pitch: 1.15 }, bark: 'Found any fossils?', lines: 'I map the jungle. The jungle keeps moving. It\'s rude.|Always pack a snack. Raptors respect snacks.' }),
  // volt "Voltage City"
  N('volt_hacker', 'volt', 'Glitch', { shape: 'bean', body: 'asphalt', legs: 'dark', sleeves: 'asphalt', accent: 'magenta', hat: 'hood', hatC: 'magenta', eyes: 'glow', extras: ['glow_core'], hair: 0x16161e, skin: SKIN[1] },
    { idle: 'tap', voice: { pitch: 1.25, rate: 1.35 }, bark: '01001000 01101001', lines: 'Shh. I\'m hacking the mainframe. It\'s a toaster, but still.|Password is "password". Don\'t tell anyone.' }),
  N('volt_courier', 'volt', 'Zip Zoom', { shape: 'tall', body: 'cyan', legs: 'asphalt', sleeves: 'asphalt', accent: 'acid', hat: 'cap', hatC: 'acid', hatC2: 'magenta', extras: ['scarf', 'pack'], scarfC: 'magenta', hair: 0xff2fa8, skin: SKIN[0] },
    { idle: 'hop', voice: { pitch: 1.3, rate: 1.5 }, wander: 6, walkSpeed: 1.6, lines: 'Delivery! Delivery! Oh, not for you. Sorry! Gotta zoom!' }),
  // champ "Champions' Playground"
  N('champ_coach', 'champ', 'Coach Bellows', { shape: 'stout', body: 'track', legs: 0x23306b, sleeves: 'track', accent: 'gold', hat: 'cap', hatC: 'gold', hatC2: 0x23306b, extras: ['collar', 'mustache'], hair: 0x9a5a2c, beardC: 0x9a5a2c, prop: 'clipboard', skin: SKIN[2] },
    { idle: 'tap', voice: { pitch: 0.85, rate: 1.1 }, bark: 'Hustle! Hustle!', lines: 'Give me twenty laps! Or two. Two is fine.|Winners never quit and quitters never get snacks!' }),
  N('champ_mascot', 'champ', 'Bouncy the Mascot', { shape: 'round', h: 1.7, body: 'foam', legs: 'foam', sleeves: 'foam', hands: 0xffffff, accent: 'gold', hat: 'sweatband', hatC: 'gold', extras: ['ears_round', 'tail'], hair: 'foam', noHair: true, skin: 'foam', eyes: 'button', tailC: 0xffffff },
    { idle: 'hop', height: 1.7, voice: { pitch: 1.4 }, bark: 'GO TEAM!', lines: 'Bouncy says: you\'re doing GREAT!|*does a little dance*' }),
];

// ================================================================== vendor stalls (one generic + one per franchise)
const ST = (fr, label, title, keeper, stock, extra = {}) => makeStall({ id: fr === 'meadow' && label === 'Vendor Stall' ? 'vendor_stall' : 'shop_' + fr, franchise: fr, label, title, keeper, stock, ...extra });
export const STALL_DEFS = [
  ST('meadow', 'Vendor Stall', 'Corner Shop', '', 'heart, key, auto, auto', { description: 'Vendor stall: sells anything for Sparks. Set its stock (gear_*, spell_*, heart, key, mana, any part id) and an optional shopkeeper.' }),
  ST('star', 'Supply Depot', 'Starhopper Supply Depot', 'npc_star_mechanic', 'auto, auto, mana, heart', { keeperLines: 'WELCOME, CUSTOMER. All items are 100% space-certified.|{Show me!>shop}{Bye}' }),
  ST('realm', 'Smithy Stall', 'The Ember Anvil', 'npc_realm_smith', 'auto, auto, auto, heart'),
  ST('tide', 'Dockside Stall', 'Barnacle Bargains', 'npc_tide_fishmonger', 'auto, auto, heart, key'),
  ST('gulch', 'Trading Post', 'Brasswater Trading Post', 'npc_gulch_tinker', 'auto, auto, key, heart'),
  ST('gloom', 'Potion Stall', 'Hazel\'s Hexes', 'npc_gloom_witch', 'auto, auto, mana, heart'),
  ST('fern', 'Jungle Stall', 'Ranger Supply Hut', 'npc_fern_explorer', 'auto, auto, heart, mana'),
  ST('volt', 'Neon Kiosk', 'Glitch\'s Gadget Kiosk', 'npc_volt_hacker', 'auto, auto, auto, heart'),
  ST('champ', 'Pro Shop', 'Coach\'s Pro Shop', 'npc_champ_coach', 'auto, auto, heart, key'),
];

// ================================================================== quest items (collect-for-NPC) — report 'collect' {tag}
const QI_GEO = new Map();
const qg = (k, make) => { let g = QI_GEO.get(k); if (!g) { g = make(); g.userData.shared = true; QI_GEO.set(k, g); } return g; };
function questItemMesh(kit, look, color) {
  const root = new THREE.Group(); const spin = new THREE.Group(); spin.name = 'spin'; spin.position.y = 0.5; root.add(spin);
  const m = (c, glow) => (glow ? kit.mat(c, { emissive: c, emissiveIntensity: 0.5 }) : kit.mat(c));
  const add = (geo, c, x = 0, y = 0, z = 0, glow = false) => { const o = new THREE.Mesh(geo, m(c, glow)); o.position.set(x, y, z); o.castShadow = true; spin.add(o); return o; };
  switch (look) {
    case 'flower': { add(qg('stem', () => new THREE.CylinderGeometry(0.03, 0.03, 0.5, 6)), 0x3fbf4f, 0, -0.1); for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; add(qg('petal', () => new THREE.SphereGeometry(0.1, 8, 6)), color, Math.cos(a) * 0.13, 0.2 + Math.sin(a) * 0.13, 0, true); } add(qg('fc', () => new THREE.SphereGeometry(0.08, 8, 6)), 0xffd23f, 0, 0.2, 0.04, true); break; }
    case 'gem': add(qg('gem', () => new THREE.OctahedronGeometry(0.25, 0)), color, 0, 0, 0, true).scale.set(0.8, 1.2, 0.8); break;
    case 'shell': { const s = add(qg('shell', () => { const g = new THREE.ConeGeometry(0.25, 0.4, 7); g.rotateX(Math.PI / 2); return g; }), color); s.scale.set(1, 0.6, 1); break; }
    case 'cog': add(qg('cog', () => new THREE.TorusGeometry(0.2, 0.08, 6, 8)), color); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; add(qg('tooth', () => new THREE.BoxGeometry(0.1, 0.1, 0.12)), color, Math.cos(a) * 0.3, Math.sin(a) * 0.3); } break;
    case 'mushroom': add(qg('mstem', () => new THREE.CylinderGeometry(0.08, 0.1, 0.25, 8)), 0xf4f0e0, 0, -0.1); add(qg('mcap', () => new THREE.SphereGeometry(0.22, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2)), color, 0, 0.02); break;
    case 'feather': add(qg('feather', () => { const g = new THREE.SphereGeometry(0.12, 8, 6); g.scale(0.6, 2.4, 0.2); return g; }), color, 0, 0, 0, true).rotation.z = 0.4; break;
    case 'scroll': { const s = add(qg('scroll', () => new THREE.CylinderGeometry(0.1, 0.1, 0.4, 10)), 0xf2e6c8); s.rotation.z = Math.PI / 2; add(qg('sribbon', () => new THREE.TorusGeometry(0.105, 0.02, 4, 12)), color).rotation.y = Math.PI / 2; break; }
    case 'bone': { add(qg('bone', () => new THREE.CylinderGeometry(0.05, 0.05, 0.45, 6)), 0xf0e8d6).rotation.z = Math.PI / 2; for (const sx of [-1, 1]) for (const sy of [-1, 1]) add(qg('bknob', () => new THREE.SphereGeometry(0.07, 8, 6)), 0xf0e8d6, sx * 0.24, sy * 0.05); break; }
    case 'chip': add(qg('chip', () => new THREE.BoxGeometry(0.4, 0.06, 0.3)), 0x2a2a36).rotation.x = 0.4; add(qg('chipg', () => new THREE.BoxGeometry(0.3, 0.07, 0.04)), color, 0, 0.02, 0, true).rotation.x = 0.4; break;
    default: add(qg('orb', () => new THREE.SphereGeometry(0.22, 12, 10)), color, 0, 0, 0, true);
  }
  return root;
}
class QuestItem extends Collectible {
  constructor(part, ctx, spec) { super(part, ctx, { spinRate: 2.2, radius: 0.55, centerY: 0.5 }); this.spec = spec; this.qtag = String(part.props?.tag || spec.tag); }
  onCollect(ctx) {
    const p = toWorld(this, 0, 0.5, 0);
    sound(ctx, 'coin', { pos: p, pitch: 1.5 }); sound(ctx, 'key', { pos: p, volume: 0.4, pitch: 1.3 });
    burst(ctx, 'sparkle', p, { count: 12, color: this.spec.color });
    try { ctx.objectives?.report?.('collect', { tag: this.qtag, tags: [this.qtag, this.part.type, 'quest_item'] }); } catch (e) {}
    try { const g = ctx.game; g.questItems = g.questItems || {}; g.questItems[this.qtag] = (g.questItems[this.qtag] || 0) + 1; ctx.game?.toast?.(`${this.spec.label} (${g.questItems[this.qtag]})`); } catch (e) {}
  }
}
const QI = [
  ['flower', 'Moonpetal', 0xb79cff], ['gem', 'Glimmer Gem', 0x39e6ff], ['shell', 'Swirl Shell', 0xff7f6e], ['cog', 'Lost Cog', 0xd9a53a],
  ['mushroom', 'Puffcap', 0xff5a5a], ['feather', 'Sky Feather', 0xffd23f], ['scroll', 'Old Letter', 0x6b3fa0], ['bone', 'Fossil Bone', 0xf0e8d6], ['chip', 'Data Chip', 0xff2fa8],
];
export const QUEST_ITEM_DEFS = QI.map(([look, label, color]) => ({
  id: 'quest_' + look, category: 'items', label, tags: ['quest', 'quest_item', 'collect', look], description: `${label}: a quest item. Collect it for a "Collect for someone" goal (tag "${look}").`,
  size: [1, 1, 1], scaleMode: 'none', props: { tag: { type: 'text', label: 'Quest tag', default: look } },
  buildMesh: (part, kit) => questItemMesh(kit, look, color),
  colliders: () => [sensorCyl(0.55, 1)],
  create: (part, ctx) => new QuestItem(part, ctx, { tag: look, label, color }),
}));

// ================================================================== deliverables (carry overhead to an NPC who "wants" the tag)
const delivMesh = (kind) => (kit) => {
  const root = new THREE.Group(); const spin = new THREE.Group(); spin.name = 'spin'; root.add(spin);
  const add = (o, x, y, z) => { o.position.set(x, y, z); spin.add(o); return o; };
  if (kind === 'parcel') { add(kit.roundedBox(0.6, 0.5, 0.5, 0.05, 0xc98a4b), 0, 0, 0); add(kit.box(0.62, 0.52, 0.08, 0xff5a5a), 0, -0.01, 0); add(kit.box(0.08, 0.52, 0.52, 0xff5a5a), 0, -0.01, 0); }
  else if (kind === 'pie') { add(kit.cyl(0.34, 0.3, 0.16, 0xd9a040, 18), 0, 0, 0); add(kit.cyl(0.32, 0.32, 0.06, 0xf2c35e, 18), 0, 0.14, 0); for (let i = 0; i < 3; i++) add(kit.box(0.5, 0.03, 0.05, 0xc0782a), 0, 0.2, (i - 1) * 0.12); }
  else if (kind === 'lantern') { add(kit.cyl(0.2, 0.2, 0.06, 0x5a4038, 8), 0, 0, 0); add(kit.cyl(0.16, 0.16, 0.36, kit.mat(0xffc24a, { emissive: 0xffc24a, emissiveIntensity: 0.9 }), 8), 0, 0.06, 0); add(kit.cone(0.22, 0.16, 0x5a4038, 8), 0, 0.42, 0); }
  else if (kind === 'pot') { add(kit.cyl(0.24, 0.18, 0.3, 0xd9692b, 12), 0, 0, 0); for (let i = 0; i < 4; i++) { const a = i * 1.57; add(kit.sphere(0.09, i % 2 ? 0xff7ab8 : 0xffd23f), Math.cos(a) * 0.12, 0.32, Math.sin(a) * 0.12); } add(kit.sphere(0.1, 0x3fbf4f), 0, 0.3, 0); }
  else if (kind === 'crate') { add(kit.roundedBox(0.7, 0.6, 0.6, 0.04, 0x9a6a3a), 0, 0, 0); add(kit.box(0.72, 0.08, 0.62, 0x6a4a2a), 0, 0.26, 0); }
  return root;
};
export const DELIVERABLE_DEFS = [
  defineProp({ id: 'quest_parcel', franchise: 'meadow', label: 'Parcel', radius: 0.32, mass: 1, bounce: 0.2, shape: 'box', carry: 'overhead', kickable: false, tags: ['parcel', 'delivery', 'quest'], description: 'Carry it to a townsfolk who wants a "parcel"', buildMesh: delivMesh('parcel') }),
  defineProp({ id: 'quest_pie', franchise: 'meadow', label: 'Fresh Pie', radius: 0.32, mass: 0.6, bounce: 0.1, shape: 'box', carry: 'overhead', kickable: false, tags: ['pie', 'delivery', 'quest', 'food'], description: 'Carry it to a townsfolk who wants a "pie"', buildMesh: delivMesh('pie') }),
  defineProp({ id: 'quest_lantern', franchise: 'meadow', label: 'Lantern', radius: 0.25, mass: 0.6, bounce: 0.2, shape: 'box', carry: 'overhead', kickable: false, tags: ['lantern', 'delivery', 'quest'], description: 'Carry it to a townsfolk who wants a "lantern"', buildMesh: delivMesh('lantern') }),
  defineProp({ id: 'quest_flowerpot', franchise: 'meadow', label: 'Flower Pot', radius: 0.26, mass: 0.8, bounce: 0.1, shape: 'box', carry: 'overhead', kickable: false, tags: ['flowerpot', 'delivery', 'quest'], description: 'Carry it to a townsfolk who wants a "flowerpot"', buildMesh: delivMesh('pot') }),
  defineProp({ id: 'quest_crate', franchise: 'meadow', label: 'Supply Crate', radius: 0.36, mass: 2, bounce: 0.1, shape: 'box', carry: 'overhead', kickable: false, tags: ['supplies', 'delivery', 'quest'], description: 'Carry it to a townsfolk who wants "supplies"', buildMesh: delivMesh('crate') }),
].filter(Boolean);

// ================================================================== quest flag (escort destination)
class QuestFlag extends Entity {
  constructor(part, ctx) {
    super(part, ctx);
    this.flagTag = String(part.props?.tag || '').trim(); this.radius = Math.max(1, +part.props?.radius || 2.5); this.t = 0;
    this.hub = npcHub(ctx); this.hub.flags.add(this);
    this.cloth = this.object3D.getObjectByName('cloth');
  }
  onArrive() { this.t = -1.5; try { this.ctx.particles?.burst('confetti', this.pos.clone().setY(this.pos.y + 3), { count: 30 }); } catch (e) {} }
  update(dt) { this.t += dt; if (this.cloth) { this.cloth.rotation.y = Math.sin(this.t * 3) * 0.25; this.cloth.scale.y = this.t < 0 ? 1.3 : 1; } }
  dispose() { this.hub?.flags.delete(this); }
}
export const QUEST_FLAG_DEF = {
  id: 'quest_flag', category: 'items', label: 'Quest Flag', tags: ['quest', 'escort', 'flag', 'destination'],
  description: 'Escort goal: a following townsfolk whose tag matches (blank = anyone) arrives here and completes "Escort".',
  size: [1, 3, 1], scaleMode: 'none', props: { tag: { type: 'text', label: 'For townsfolk (tag)', default: '' }, radius: { type: 'number', label: 'Arrive radius', default: 2.5, min: 1, max: 8, step: 0.5 } },
  buildMesh: (part, kit) => {
    const F = fkit(kit, 'meadow'); const g = new THREE.Group();
    const pole = kit.cyl(0.06, 0.06, 2.8, kit.mat(0xf4f8ff), 8); g.add(pole);
    const cloth = new THREE.Group(); cloth.name = 'cloth'; cloth.position.y = 2.3; g.add(cloth);
    const c = kit.box(0.9, 0.5, 0.04, kit.mat(0x5ef07a, { emissive: 0x2a8a3a, emissiveIntensity: 0.3 })); c.position.x = 0.45; cloth.add(c);
    const top = kit.sphere(0.1, F.m('accent')); top.position.y = 2.8; g.add(top);
    const r = Math.max(1, +part?.props?.radius || 2.5);
    const ring = new THREE.Mesh(new THREE.RingGeometry(r - 0.12, r, 32), kit.mat(0x5ef07a, { transparent: true, opacity: 0.55, emissive: 0x5ef07a, emissiveIntensity: 0.4 })); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.03; ring.castShadow = false; g.add(ring);
    return g;
  },
  create: (part, ctx) => new QuestFlag(part, ctx),
};

// ================================================================== Snap Camera (photo objectives)
const _o = new THREE.Vector3(), _d = new THREE.Vector3();
function snapSubject(player, ctx, aim) {
  if (aim?.entity && aim.entity !== player && aim.entity.alive !== false) return aim.entity;
  const yaw = player.yaw; _o.set(player.pos.x, player.pos.y + 1, player.pos.z);
  let best = null, bs = Infinity;
  for (const e of ctx.world?.entitiesInRadius?.(_o, 22, (e) => e !== player && e.pos && e.alive !== false && !e.isProjectile && !e._static) || []) {
    _d.set(e.pos.x - _o.x, 0, e.pos.z - _o.z); const d = _d.length(); if (d < 0.8) continue;
    const ang = Math.abs(Math.atan2(Math.sin(Math.atan2(_d.x, _d.z) - yaw), Math.cos(Math.atan2(_d.x, _d.z) - yaw)));
    if (ang > 0.45) continue; const s = d + ang * 20; if (s < bs) { bs = s; best = e; }
  }
  return best;
}
export const SNAP_CAMERA = defineWeapon({
  id: 'snap_camera', franchise: 'meadow', label: 'Snap Camera', kind: 'tool', fireRate: 1.5, tags: ['camera', 'photo', 'quest'],
  description: 'Point and press attack to take a photo (for "Take a photo" goals). Hold aim for precision.',
  onUse(player, ctx, aim) {
    const e = snapSubject(player, ctx, aim);
    try { ctx.audio?.play('switch', { pitch: 1.8 }); ctx.audio?.play('ui', { pitch: 2.2 }); } catch (er) {}
    const pos = e ? e.pos.clone().setY(e.pos.y + (e.body?.height ?? 1) * 0.6) : player.pos.clone().setY(player.pos.y + 1.2);
    try { ctx.particles?.burst('sparkle', pos, { count: 18, color: 0xffffff }); ctx.particles?.burst('ring', pos, { color: 0xffffff, size: 1.2 }); } catch (er) {}
    try { ctx.events?.emit('photo', { entity: e || null }); } catch (er) {}
    if (!e) { ctx.game?.toast?.('Snap! (nothing in frame)'); return; }
    const d = e.def; const tags = [e.part?.type, ...(d?.tags || []), ...(Array.isArray(e.tags) ? e.tags : []), d?.category, d?.franchise].filter(Boolean);
    if (e.isBoss) tags.push('boss');
    const ok = ctx.objectives?.report?.('photo', { tag: e.tag || e.part?.type, tags });
    ctx.game?.toast?.(`Snap! ${e.displayName || d?.label || 'Nice shot'}${ok ? ' ✔' : ''}`);
    if (e.isNPC) { e.emote?.('note', 1.4); e.say?.('Say cheese!', 1.6); }
  },
  buildMesh: (kit) => {
    const g = new THREE.Group();
    g.add(kit.roundedBox(0.34, 0.22, 0.18, 0.04, 0x24262e));
    const lens = kit.cyl(0.08, 0.08, 0.1, kit.mat(0x9feaff, { emissive: 0x39e6ff, emissiveIntensity: 0.3 }), 14); lens.rotation.x = Math.PI / 2; lens.position.set(0, 0.11, 0.102); g.add(lens);
    const barrel=kit.cyl(.092,.097,.09,0x48536b,16);
    barrel.rotation.x=Math.PI/2;barrel.position.set(0,.11,.071);g.add(barrel);
    const fl = kit.box(0.08, 0.05, 0.04, kit.mat(0xffffff, { emissive: 0xffffff, emissiveIntensity: 0.4 })); fl.position.set(0.1, 0.22, 0.04); g.add(fl);
    return g;
  },
});

// ================================================================== "Town" showcase level
export function buildTownShowcase() {
  const P = [];
  const add = (type, pos, o = {}) => { const p = { id: o.id || 'tw' + (P.length + 1), type, pos, rot: 0, yaw: o.yaw || 0, scale: o.scale || [1, 1, 1], props: o.props || {} }; P.push(p); return p; };
  add('ground_slab', [0, 0, 0], { scale: [7, 1, 7] });
  add('start', [0, 1, -22]);
  // plaza ring of coins (sparks to spend)
  add('coin_ring', [0, 1, -12], { props: {} }); add('coin_line', [-8, 1, -16]); add('coin_line', [8, 1, -16]); add('coin_ring', [0, 1, 6]);
  add('coin_line', [-20, 1, 0]); add('coin_line', [20, 1, 0]); add('coin_ring', [14, 1, 18]); add('coin_ring', [-14, 1, 18]);
  // the town: trees, fences, lamps, flowers
  for (const [x, z] of [[-24, -24], [24, -24], [-24, 24], [24, 24], [-26, 0], [26, 0], [0, 26], [-12, 26], [12, 26]]) add('tree', [x, 1, z]);
  for (const [x, z] of [[-4, -18], [4, -18], [-4, 0], [4, 0], [-10, 10], [10, 10]]) add('lamp_post', [x, 1, z]);
  for (const [x, z] of [[-6, -6], [6, -6], [-16, -14], [16, -14], [-3, 14], [3, 14]]) add('flowers', [x, 1, z]);
  // market row (vendor stalls with shopkeepers)
  add('shop_realm', [-18, 1, -6], { yaw: 90, id: 'stall_realm' });
  add('shop_star', [-18, 1, 4], { yaw: 90, id: 'stall_star' });
  add('vendor_stall', [18, 1, -6], { yaw: -90, id: 'stall_corner', props: { title: 'Corner Shop', stock: 'gear_snap_camera:12, heart:5, key:10, mana:6', style: 'meadow', keeper: 'npc_tide_fishmonger' } });
  add('shop_champ', [18, 1, 4], { yaw: -90, id: 'stall_champ' });
  // Quest 1 (required): Baker Bun's pie -> Sheriff Dusty. Baker gives channel A; pie on the table; delivered => E opens the garden gate
  add('npc_meadow_baker', [-6, 1, -10], { yaw: 30, props: { name: 'Baker Bun', wander: 0, quest: 'A', lines: 'Oh dear, oh dear! Sheriff Dusty ordered a pie and my legs are too wobbly to deliver it.|Could you carry it to him? It\'s on the table right there. He\'s by the old well!', busy: 'Pick up the pie with E, then walk it over to Sheriff Dusty!', done: 'E', thanks: 'The Sheriff loved it? Hooray! Here, the garden gate key is yours.' } });
  add('block', [-9, 1, -11], { scale: [1, 0.5, 1], props: { color: 0xc98a4b } });
  add('quest_pie', [-9, 2, -11]);
  add('npc_gulch_sheriff', [10, 1, 12], { yaw: 200, props: { name: 'Sheriff Dusty', wander: 1, tag: 'sheriff', wants: 'pie', lines: 'Howdy. Waitin\' on a pie from the bakery. A sheriff can\'t work hungry.', thanks: 'Mighty fine pie. Mighty fine.' } });
  add('npc_gloom_ghost', [12, 1.2, 14], { props: { wander: 2, lines: 'I used to be a baker too. Then I became... floaty.' } });
  // Quest 2 (side): Auntie Hazel wants 3 moonpetals (fetch, channel B)
  add('npc_gloom_witch', [-14, 1, 12], { yaw: 120, props: { name: 'Auntie Hazel', tag: 'witch', wander: 1.5, quest: 'B', done: 'F', busy: 'Moonpetals glow at night... and in the day too, they\'re show-offs. Find 3!', thanks: 'My potions are bubbling beautifully. Bless you, dearie!' } });
  add('quest_flower', [-22, 1, 20]); add('quest_flower', [22, 1, 22]); add('quest_flower', [0, 1, 22]);
  // Quest 3 (required): escort Pip the Kid home to Farmer Tilly's house flag (channel C)
  add('npc_meadow_kid', [20, 1, -20], { yaw: -120, props: { name: 'Pip', tag: 'kid', quest: 'C', escort: true, wander: 0.5, thanks: 'I\'m home! Thanks for walking me!' } });
  add('quest_flag', [-20, 1, -20], { props: { tag: 'kid', radius: 3 } });
  add('npc_meadow_farmer', [-22, 1, -16], { yaw: 45, props: { name: 'Farmer Tilly', tag: 'farmer', lines: 'Have you seen my little Pip? He wandered off after a butterfly again...|Last I saw, he was over by the far corner.' } });
  // Quest 4 (side): Cadet Nova's census: talk to Old Mossbeard and Cap'n Barnaby (channel D)
  add('npc_star_cadet', [2, 1, -6], { yaw: 180, props: { name: 'Cadet Nova', wander: 2, quest: 'D', done: 'G', busy: 'Old Mossbeard is by the north trees, Cap\'n Barnaby near the north-east lamps!', thanks: 'Census complete! The Squadron thanks you, citizen!' } });
  add('npc_realm_wizard', [-10, 1, 20], { yaw: 160, props: { name: 'Old Mossbeard', tag: 'wizard', wander: 1 } });
  add('npc_tide_captain', [8, 1, 20], { yaw: 200, props: { name: 'Cap\'n Barnaby', tag: 'captain', wander: 1.5 } });
  // Quest 5 (side): photograph Bouncy the Mascot (buy the Snap Camera at the Corner Shop)
  add('npc_champ_mascot', [6, 1, 2], { props: { name: 'Bouncy', tag: 'mascot', wander: 4, lines: 'Bouncy LOVES photos! Get the Snap Camera at the Corner Shop and snap Bouncy!' } });
  // more townsfolk milling about
  add('npc_volt_courier', [0, 1, 10], { props: { wander: 8 } });
  add('npc_fern_elder', [-4, 1, 18], { yaw: 180, props: { wander: 0.5 } });
  add('npc_realm_squire', [-2, 1, -14], { props: { wander: 3 } });
  add('npc_gulch_tinker', [14, 1, -14], { props: { wander: 2 } });
  add('npc_fern_explorer', [-12, 1, 0], { props: { wander: 3 } });
  add('npc_volt_hacker', [12, 1, -2], { yaw: -90, props: { wander: 0 } });
  // garden behind the gate: reward chest area + goal star (channel E from the pie quest)
  add('fence', [-6, 1, 30], { scale: [4, 1, 1] }); add('fence', [6, 1, 30], { scale: [4, 1, 1] });
  add('door', [0, 1, 30], { props: { channel: 'E' } });
  // garden slab butts against the plaza slab (plaza ends at z = 28): z 28 .. 37.6, so the gate stands on solid ground
  add('ground_slab', [0, 0, 32.8], { scale: [3, 1, 1.2] });
  add('goal_star', [0, 1.5, 35.5]);
  add('coin_ring', [0, 1, 32.5]);
  return {
    version: 1, name: 'Town: Wobbleton Square',
    settings: {
      sky: 'day', killY: -30, timeLimit: 0, objectiveMode: 'all',
      objectives: [
        { type: 'deliver', tag: 'pie', to: 'sheriff', count: 1, group: 'Pie for the Sheriff', activate: 'A', reward: 'E', sparks: 10, label: 'Deliver the pie to Sheriff Dusty' },
        { type: 'escort', tag: 'kid', group: 'Lost Little Pip', activate: 'C', sparks: 20, label: 'Walk Pip home to the green flag' },
        { type: 'fetch', tag: 'flower', count: 3, to: 'witch', group: 'Moonpetals for Hazel', activate: 'B', reward: 'F', sparks: 15, optional: true, label: 'Bring 3 moonpetals to Auntie Hazel' },
        { type: 'talk', tag: 'wizard', group: 'Cadet Nova\'s Census', activate: 'D', sparks: 5, optional: true, label: 'Say hi to Old Mossbeard' },
        { type: 'talk', tag: 'captain', group: 'Cadet Nova\'s Census', activate: 'D', reward: 'G', sparks: 5, optional: true, label: 'Say hi to Cap\'n Barnaby' },
        { type: 'photo', tag: 'mascot', count: 1, group: 'Picture Perfect', optional: true, sparks: 10, label: 'Photograph Bouncy the Mascot' },
        { type: 'reach_goal', label: 'Open the garden gate and grab the star' },
      ],
    },
    parts: P,
  };
}
export const townShowcase = buildTownShowcase();

export default [...NPC_DEFS, ...STALL_DEFS, ...QUEST_ITEM_DEFS, ...DELIVERABLE_DEFS, QUEST_FLAG_DEF, SNAP_CAMERA].filter(Boolean);
