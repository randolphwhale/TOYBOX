// W3-06 Trading cards palette parts (kit 'cards'; prefix card_). Always loaded (pre-wired in src/franchises/meadow/index.js); the
// card data, Shelf Scuffle engine, collection and UI live in the lazy kit chunk and are reached only through ctx.kits.cards
// (src/kits/cards/index.js header). Placing any card_ part makes the level load the kit.
//   card_pack       Card Pack pickup: a foil booster (any of the 24 lines). Touch it: it goes to your pack shelf (or opens at once).
//                   Once per save by default (collected packs come back as see-through ghosts)
//   card_shop       Card Shop kiosk: boosters for Sparks, three featured singles for Lint
//   card_duelist    Duellist NPC: one of 20 rivals (own deck, difficulty and house rule) or your own; challenge on E; rewards
//                   a pack and Lint the first time, Lint on rematches; pulses channels / sets a flag on a win
//   card_table      Scuffle Table: a practice table; sit down for a duel against any rival you pick in its props
//   card_binder     Binder Station: opens your binder (collection, set completion, deck builder, pack shelf)
//   card_swap_board Swap Board: today's trades (spares for cards you lack, Lint deals)
//   card_figurine   Toy Figurine: decor, one of the 26 Shelf Basics toys on a stand
// Rule vocabulary added at load (runtime install until docs/HOOKS3.md "Wave 3 requests" W3-06 lands): triggers duelWon, duelLost
// (group = duellist name), setComplete (group = set id), packOpened (group = pack line), cardGot (group = card id / set); actions
// giveCardPack {value: line, n}, giveCard {value: card id}, giveLint {n}, openBinder, startDuel (on a duellist / table, like startBattle).
// Export cardsShowcase: "Shelf Scuffle Club", a small card-collecting hub (binder, shop, swap board, four rivals, packs to find).
import * as THREE from 'three';
import { Mech, num, str, bool, chan, distToPlayer } from './mech_util.js';
import { box, cyl, sensorCyl } from '../collision/shapes.js';
import { npcHub, townsfolk } from '../systems/npc.js';
import { actionGlyph } from '../ui/hud/menunav.js';
import '../packs/heads/cards.js';
import { FRANCHISES } from '../core/constants.js';
// the kit loader is reached through a dynamic import: a static one would close the registry -> load.js -> kit -> registry cycle
// when this file is the first module imported (Node tests); in the browser load.js is already in the main chunk
let LOAD = null; const loadP = import('../kits/load.js').then((m) => (LOAD = m)).catch(() => null);
const getKit = (n) => LOAD?.getKit?.(n) || null;
const ensureKits = (names) => loadP.then((m) => m?.ensureKits?.(names));

const K = (ctx) => ctx?.kits?.cards || null;
const T = (label, d, tip) => ({ type: 'text', label, default: d, tip });
const N = (label, d, min, max, step, tip) => ({ type: 'number', label, default: d, min, max, step, tip });
const S = (label, options, d, tip) => ({ type: 'select', label, options, default: d, tip });
const BO = (label, d, tip) => ({ type: 'bool', label, default: d, tip });
const anyOpen = () => typeof document !== 'undefined' && !!document.querySelector('.scx');
const hexN = (s) => (typeof s === 'number' ? s : parseInt(String(s).replace('#', ''), 16) || 0x9b6bff);

// ------------------------------------------------------------------ small copies of kit tables (palette props only; the kit is the truth)
const THEMED = [['basics', 'Shelf Basics Pack', 0xffb13d], ['any', 'Toybox Booster', 0x9b6bff], ['critter', 'Critter Pack', 0x52d06a], ['workshop', 'Workshop Pack', 0xff8a3d],
  ['postcard', 'Postcard Pack', 0x4dc3ff], ['lucky', 'Lucky Dip Pack', 0xff5fa8], ['boss', 'Boss Pack', 0xe0384f], ['deluxe', 'Deluxe Pack', 0xffd23f]];
const LINES = [...THEMED.map(([id, label]) => ({ value: id, label })), ...FRANCHISES.map((f) => ({ value: f.id, label: f.label + ' Booster' }))];
const LINE_COL = Object.fromEntries([...THEMED.map(([id, , c]) => [id, c]), ...FRANCHISES.map((f) => [f.id, f.color])]);
const LINE_ACC = Object.fromEntries([...THEMED.map(([id]) => [id, 0xffffff]), ...FRANCHISES.map((f) => [f.id, f.accent])]);
// id: [name, franchise, hair, body, tier, hat, prop]
const DUELISTS = {
  nan_thimble: ['Nan Thimble', 'meadow', 0xdcdcdc, 0x9b6bff, 1, 'flower', 'book'], burr: ['Burr the Gardener', 'meadow', 0x8a5a2e, 0x52a03a, 1, 'straw', 'basket'],
  ensign_quill: ['Ensign Quill', 'star', 0x2a2a3a, 0x2b4a9a, 2, 'visor', 'clipboard'], dame_hollis: ['Dame Hollis Ironpot', 'realm', 0xb0b0b8, 0x6b3fa0, 2, 'helmet', 'spear'],
  scupper_jo: ['Scupper Jo', 'tide', 0xc84a2a, 0x1fa6a8, 2, 'tricorn', 'fish'], tock_maldoon: ['Tock Maldoon', 'gulch', 0x4a3a2a, 0xb5482a, 2, 'cowboy', 'wrench'],
  miss_wickery: ['Miss Wickery', 'gloom', 0x2a1a3a, 0x4a2d7a, 2, 'witch', 'lantern'], gran_raptor: ['Old Gran Raptor', 'fern', 0xdcdcdc, 0x2f8f3a, 2, 'bandana', 'staff'],
  zed9: ['Zed-9', 'volt', 0xff2fa8, 0x222244, 3, 'headband', 'none'], coach_bellweather: ['Coach Bellweather', 'champ', 0x8a5a2e, 0xe0453a, 2, 'cap', 'whistle'],
  chef_ladle: ['Chef Ladle', 'crumb', 0xffffff, 0xf2c94c, 2, 'chef', 'tray'], yorrin: ['Yorrin Frostfiddle', 'frost', 0xeaf6ff, 0x7fc8f0, 3, 'beanie', 'none'],
  crease: ['Crease', 'fold', 0x2b6cff, 0xc8a26b, 3, 'none', 'scroll'], keeper_anhet: ['Keeper Anhet', 'dune', 0x2a2a2a, 0xe0b04a, 3, 'headband', 'staff'],
  big_marla: ['Big Marla', 'stomp', 0xff8a1f, 0x7a4bd8, 2, 'miner', 'hammer'], fandango: ['The Great Fandango', 'carni', 0x2a2a2a, 0xc8283c, 2, 'tophat', 'none'],
  cadet_wren: ['Cadet Pilot Wren', 'cloud', 0x6a4a2a, 0x5aa8e8, 3, 'helmet', 'flag'], hob_nob: ['The Twins Hob and Nob', 'gloom', 0x3a2a4a, 0x8a3a9a, 3, 'hood', 'lantern'],
  curator_vesper: ['Curator Vesper', 'dune', 0xb0b0c8, 0x2a9db0, 3, 'none', 'book'], lady_topshelf: ['Lady Topshelf', 'champ', 0xffd23f, 0xffc61a, 3, 'crown', 'none'],
};
const DUELIST_OPTS = Object.entries(DUELISTS).map(([id, d]) => ({ value: id, label: `${d[0]} (${['', 'easy', 'tricky', 'tough'][d[4]]})` }));
const QUIRK_OPTS = ['auto', 'none', 'tutorial', 'sprouts', 'lane4', 'walls', 'wet', 'clock', 'night', 'quick', 'rush', 'bestof', 'snacks', 'icy', 'mirror', 'heat', 'wide', 'rotate', 'windy', 'twins', 'singleton', 'gauntlet'];
const FIGS = ['mouse', 'boat', 'drummer', 'puppet', 'marble', 'golem', 'kite', 'popgun', 'jack', 'yoyo', 'teddy', 'gremlin', 'horse', 'butler', 'bunny', 'dino', 'pillow', 'sticker', 'broom', 'juice', 'glove', 'box', 'tantrum', 'piggy', 'cake', 'battery'];


// ------------------------------------------------------------------ meshes
const G = new Map();
const geo = (k, make) => { let g = G.get(k); if (!g) { g = make(); g.userData.shared = true; G.set(k, g); } return g; };
const put = (parent, o, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { o.position.set(x, y, z); o.rotation.set(rx, ry, rz); parent.add(o); return o; };
// a booster pack facing +Z, origin bottom-centre (w x h, crimped ends)
function packBody(kit, col, acc, w = 0.7, h = 1.0) {
  const g = new THREE.Group();
  const d = 0.1;
  put(g, kit.roundedBox(w, h * 0.84, d, 0.04, col, { roughness: 0.25, metalness: 0.35 }), 0, h * 0.08, 0);
  for (const y of [0, h * 0.92]) put(g, kit.box(w * 1.03, h * 0.08, d * 0.45, 0xf2f2f8, { roughness: 0.3, metalness: 0.5 }), 0, y, 0);
  put(g, kit.box(w * 0.86, h * 0.18, 0.012, 0xffffff), 0, h * 0.62, d / 2);
  put(g, kit.box(w * 0.7, h * 0.07, 0.014, acc === 0xffffff ? col : acc), 0, h * 0.67, d / 2 + 0.002);
  const st = kit.star(w * 0.26, 0.04, acc === 0xffffff ? 0xffd23f : acc, { emissive: kit.col(0x332200) }); put(g, st, 0, h * 0.18, d / 2);
  put(g, kit.box(w * 0.86, 0.02, 0.01, 0xffffff, { opacity: 0.5, transparent: true }), 0, h * 0.86, d / 2 + 0.003);
  return g;
}
function packMesh(part, kit) {
  const line = str(part, 'line', 'basics'); const col = LINE_COL[line] ?? 0x9b6bff, acc = LINE_ACC[line] ?? 0xffffff;
  const root = new THREE.Group(); const spin = new THREE.Group(); spin.name = 'spin'; spin.position.y = 0.35; root.add(spin);
  const n = Math.max(1, Math.min(3, Math.round(num(part, 'count', 1))));
  for (let i = 0; i < n; i++) { const p = packBody(kit, col, acc); p.position.set((i - (n - 1) / 2) * 0.22, 0, -i * 0.06); p.rotation.z = (i - (n - 1) / 2) * -0.18; spin.add(p); }
  const halo = kit.sparkleRing(0.62, col); halo.position.y = 0.06; root.add(halo); halo.name = 'halo';
  root.userData.refs = { spin, halo };
  return root;
}
function shopMesh(part, kit) {
  const root = new THREE.Group();
  const body = 0x2a9db0, trim = 0xffd23f, white = 0xfffaf0;
  put(root, kit.roundedBox(2.0, 0.2, 1.1, 0.05, 0x22606a), 0, 0, 0);
  put(root, kit.roundedBox(1.9, 2.1, 1.0, 0.12, body), 0, 0.2, 0);
  // glass window with rows of packs
  put(root, kit.box(1.5, 1.2, 0.04, 0xbfefff, { opacity: 0.35, transparent: true }), 0, 0.95, 0.52);
  put(root, kit.box(1.56, 1.26, 0.02, 0x1d5a66), 0, 0.92, 0.48);
  const cols = [0xffb13d, 0x9b6bff, 0x52d06a, 0xff5fa8, 0x4dc3ff, 0xe0384f, 0xffd23f, 0xff8a3d];
  for (let r = 0; r < 3; r++) { put(root, kit.box(1.5, 0.03, 0.3, white), 0, 0.95 + r * 0.38, 0.36); for (let c = 0; c < 5; c++) { const p = kit.roundedBox(0.2, 0.3, 0.05, 0.02, cols[(r * 5 + c) % cols.length], { metalness: 0.35, roughness: 0.3 }); put(root, p, -0.6 + c * 0.3, 0.98 + r * 0.38, 0.4, -0.1); put(p, kit.box(0.16, 0.06, 0.01, 0xffffff), 0, 0.17, 0.026); } }
  // coin slot, tray, sign
  put(root, kit.box(0.5, 0.36, 0.1, 0x1d5a66), 0.55, 0.42, 0.5);
  put(root, kit.box(0.08, 0.16, 0.02, 0x111111), 0.68, 0.5, 0.56);
  put(root, kit.box(0.9, 0.22, 0.3, 0x1d5a66), -0.35, 0.32, 0.5);
  put(root, kit.roundedBox(2.2, 0.55, 0.3, 0.1, white), 0, 2.35, 0.1);
  const sign = new THREE.Group(); put(root, sign, 0, 2.38, 0.27);
  for (let i = 0; i < 3; i++) { const c = kit.roundedBox(0.3, 0.42, 0.03, 0.04, [0xff5fa8, 0xffd23f, 0x52d06a][i]); put(sign, c, -0.35 + i * 0.35, 0.02, 0.02 + i * 0.01, 0, 0, (i - 1) * 0.25); }
  for (let i = 0; i < 8; i++) put(root, kit.box(0.275, 0.12, 0.34, i % 2 ? white : trim), -0.96 + i * 0.275, 2.9, 0.12);
  const spin = new THREE.Group(); spin.name = 'spin'; put(root, spin, 0, 3.25, 0.1); spin.add(kit.star(0.22, 0.06, trim, { emissive: kit.col(0x5a4000) }));
  root.userData.refs = { spin };
  return root;
}
function cardFan(kit, cols, s = 1) {
  const g = new THREE.Group();
  cols.forEach((c, i) => { const k = (i - (cols.length - 1) / 2); const card = kit.roundedBox(0.2 * s, 0.28 * s, 0.012, 0.02, c); put(g, card, k * 0.06 * s, 0, k * 0.004, 0, 0, -k * 0.3); put(card, kit.box(0.15 * s, 0.11 * s, 0.004, 0xfffaf0), 0, 0.12 * s, 0.008); });
  return g;
}
function duelistMesh(part, kit) {
  const id = str(part, 'duelist', 'nan_thimble'); const d = DUELISTS[id] || DUELISTS.nan_thimble;
  const fr = FRANCHISES.find((f) => f.id === d[1]) || FRANCHISES[0];
  const root = townsfolk(kit, { fr: d[1], hair: d[2], body: d[3], hat: d[5], prop: d[6] === 'none' ? undefined : d[6], accent: fr.accent, extras: id === 'lady_topshelf' ? ['cape'] : id === 'fandango' ? ['vest', 'mustache'] : [] });
  const refs = root.userData.refs || (root.userData.refs = {});
  const fan = cardFan(kit, [fr.color, fr.accent, 0xffffff, fr.color]); fan.position.set(-0.32, 0.95, 0.26); fan.rotation.set(-0.3, 0.3, 0.2); root.add(fan);
  // a floating crown shown once beaten
  const crown = new THREE.Group(); crown.name = 'crown'; crown.visible = false; crown.position.y = (root.userData.npcHeight || 1.9) + 0.35; root.add(crown);
  crown.add(kit.cyl(0.16, 0.16, 0.1, 0xffd23f, 12, { emissive: kit.col(0x4a3000) }));
  for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; const sp = kit.cone(0.04, 0.12, 0xffd23f, 6); sp.position.set(Math.cos(a) * 0.14, 0.1, Math.sin(a) * 0.14); crown.add(sp); }
  refs.crown = crown;
  return root;
}
function tableMesh(part, kit) {
  const root = new THREE.Group();
  const wood = 0xb57a43, dark = 0x8a5a2e, felt = { felt: 0x2f8f5a, night: 0x3a3a7a, wood: 0xc98a4b }[str(part, 'table', 'felt')] ?? 0x2f8f5a;
  for (const [x, z] of [[-0.8, -0.45], [0.8, -0.45], [-0.8, 0.45], [0.8, 0.45]]) put(root, kit.cyl(0.06, 0.07, 0.72, dark, 10), x, 0, z);
  put(root, kit.roundedBox(2.0, 0.1, 1.2, 0.04, wood), 0, 0.72, 0);
  put(root, kit.box(1.8, 0.02, 1.0, felt), 0, 0.82, 0);
  for (const z of [-0.26, 0.26]) for (let i = 0; i < 4; i++) { const sl = kit.box(0.26, 0.005, 0.34, 0xffffff, { opacity: 0.25, transparent: true }); put(root, sl, -0.5 + i * 0.33, 0.84, z); }
  const cols = [0xff5fa8, 0xffd23f, 0x4dc3ff, 0x52d06a, 0xff8a3d];
  [[-0.5, 0.26], [0.16, 0.26], [-0.17, -0.26], [0.49, -0.26]].forEach(([x, z], i) => { const c = kit.roundedBox(0.22, 0.012, 0.3, 0.02, cols[i]); put(root, c, x, 0.85, z, 0, (i - 1.5) * 0.08); put(c, kit.box(0.17, 0.004, 0.12, 0xfffaf0), 0, 0.012, -0.06); });
  for (let i = 0; i < 6; i++) put(root, kit.box(0.22, 0.014, 0.3, 0x7a4bd8), 0.82, 0.84 + i * 0.014, 0.05 + (i % 2) * 0.005);
  for (const z of [-1.0, 1.0]) { put(root, kit.cyl(0.24, 0.2, 0.06, 0xe0384f, 16), 0, 0.46, z); put(root, kit.cyl(0.05, 0.08, 0.46, dark, 8), 0, 0, z); }
  return root;
}
function binderMesh(part, kit) {
  const root = new THREE.Group();
  const wood = 0xb57a43, dark = 0x8a5a2e, cover = 0x7a4bd8, page = 0xfffaf0;
  put(root, kit.cyl(0.5, 0.6, 0.16, dark, 20), 0, 0, 0);
  put(root, kit.cyl(0.12, 0.16, 0.92, wood, 12), 0, 0.16, 0);
  const top = new THREE.Group(); top.position.set(0, 1.14, 0); top.rotation.x = -0.45; root.add(top);
  put(top, kit.box(1.4, 0.07, 0.95, wood), 0, -0.04, 0);
  for (const s of [-1, 1]) {
    put(top, kit.box(0.66, 0.04, 0.88, cover), s * 0.34, 0.03, 0, 0, 0, -s * 0.05);
    put(top, kit.box(0.6, 0.03, 0.82, page), s * 0.33, 0.07, 0, 0, 0, -s * 0.05);
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
      const k = (r * 3 + c + (s > 0 ? 9 : 0)); const filled = (k * 7) % 5 !== 0;
      const cc = filled ? [0xff5fa8, 0xffd23f, 0x4dc3ff, 0x52d06a, 0xff8a3d, 0x9b6bff][k % 6] : 0xe8dcc8;
      put(top, kit.box(0.15, 0.012, 0.21, cc), s * (0.14 + c * 0.18) - (s < 0 ? 0 : 0), 0.09 - c * 0.012 * s * 0, -0.25 + r * 0.25, 0, 0, -s * 0.05);
    }
  }
  for (let i = 0; i < 3; i++) put(top, kit.torus(0.05, 0.012, 0xd8d8e0), 0, 0.04, -0.28 + i * 0.28, 0, Math.PI / 2, 0);
  const spin = new THREE.Group(); spin.name = 'spin'; put(root, spin, 0, 1.95, 0);
  spin.add(kit.roundedBox(0.36, 0.5, 0.03, 0.04, 0xffd23f, { emissive: kit.col(0x3a2a00) })); put(spin, kit.star(0.1, 0.02, 0xffffff), 0, 0.17, 0.02);
  root.userData.refs = { spin };
  return root;
}
function boardMesh(part, kit) {
  const root = new THREE.Group();
  for (const x of [-1.05, 1.05]) put(root, kit.box(0.14, 2.3, 0.14, 0x8a5a2e), x, 0, 0);
  put(root, kit.box(2.3, 1.5, 0.1, 0xc98a4b), 0, 0.75, 0);
  put(root, kit.box(2.1, 1.3, 0.04, 0xe8c48c), 0, 0.85, 0.06);
  put(root, kit.roundedBox(2.4, 0.36, 0.16, 0.06, 0x52d06a), 0, 2.2, 0);
  const cols = [0xff5fa8, 0xffd23f, 0x4dc3ff, 0x52d06a, 0xff8a3d, 0x9b6bff, 0xe0384f, 0xffb13d];
  for (let i = 0; i < 8; i++) {
    const x = -0.78 + (i % 4) * 0.52, y = 1.0 + Math.floor(i / 4) * 0.58;
    const c = kit.roundedBox(0.3, 0.42, 0.012, 0.03, cols[i]); put(root, c, x, y, 0.09, 0, 0, ((i * 37) % 9 - 4) * 0.03);
    put(c, kit.box(0.23, 0.17, 0.004, 0xfffaf0), 0, 0.2, 0.008);
    put(root, kit.sphere(0.03, 0xe0384f), x, y + 0.38, 0.1);
  }
  // two swap arrows on the header
  for (const s of [-1, 1]) { const a = new THREE.Group(); put(root, a, s * 0.35, 2.38, 0.1); put(a, kit.box(0.4, 0.07, 0.03, 0xffffff), 0, 0, 0); const h = kit.cone(0.08, 0.14, 0xffffff, 3); put(a, h, s * 0.22, 0.035, 0, 0, 0, -s * Math.PI / 2); a.position.y += s * 0.06; }
  return root;
}
function figurineMesh(part, kit) {
  const name = str(part, 'figure', 'mouse');
  const root = new THREE.Group();
  const stand = bool(part, 'stand', true);
  if (stand) { put(root, kit.cyl(0.62, 0.7, 0.14, 0xfff3dc, 28), 0, 0, 0); put(root, kit.cyl(0.66, 0.66, 0.03, 0xffd23f, 28), 0, 0.14, 0); }
  const m = getKit('cards'); let fig = null;
  try { fig = m?.figure ? m.figure(kit, name) : null; } catch (e) { fig = null; }
  if (!fig) { // the kit is not loaded yet (editor palette): a friendly stand-in until the next rebuild
    fig = new THREE.Group(); put(fig, kit.capsule(0.32, 0.5, 0xffb13d), 0, 0, 0); const e = kit.eyes(0.08, 0.13); e.position.set(0, 0.72, 0.3); fig.add(e);
    ensureKits(['cards']).catch(() => {});
  }
  fig.position.y = stand ? 0.17 : 0; root.add(fig); fig.name = 'fig';
  root.userData.refs = { fig };
  return root;
}

// ------------------------------------------------------------------ behaviour
// interactable station (npc hub: prompt bubble, press the action key)
class Station extends Mech {
  constructor(part, ctx, prompt, range = 2.6) { super(part, ctx); this.talkRange = range; this.bubbleY = 2.4; this.prompt = prompt; this.bubble = null; this.hub = npcHub(ctx); this.hub.add(this); }
  canInteract() { return !anyOpen(); }
  verb() { return this.prompt; }
  step(dt, ctx) {
    const hub = npcHub(ctx); if (hub !== this.hub) { this.hub = hub; hub.add(this); }
    hub.tick(dt);
    const near = hub.near === this && !hub.panel;
    this.bubble = near ? actionGlyph('action') + '  ' + this.verb() : null;
    const sp = this.refs.spin; if (sp) { sp.rotation.y += dt * 1.4; sp.position.y += Math.sin(this.t * 2.2) * 0.002; }
  }
  interact() {
    const k = K(this.ctx);
    if (!k) { try { this.ctx.game?.toast?.('The card kit is still loading...'); } catch (e) {} ensureKits(['cards']).catch(() => {}); return; }
    if (anyOpen()) return;
    this.sfx('switch', { pitch: 1.3 });
    try { this.use(k); } catch (e) { console.error('[cards part]', e); }
  }
  use() {}
  dispose() { try { this.hub?.remove(this); } catch (e) {} super.dispose?.(); }
}
class Shop extends Station {
  constructor(part, ctx) { super(part, ctx, str(part, 'title', 'Card Shop') || 'Card Shop', 2.8); }
  verb() { return 'Browse the ' + (str(this.part, 'title', 'Card Shop') || 'Card Shop'); }
  use(k) {
    let stock = str(this.part, 'stock', '').split(/[,\s]+/).map((s) => s.trim()).filter(Boolean);
    if (!stock.length) { const fr = this.ctx.level?.franchise || this.ctx.level?.settings?.franchise; stock = ['basics', 'any', 'critter', 'workshop']; if (fr && LINE_COL[fr]) stock.splice(1, 0, fr); }
    k.openShop({ stock, priceMul: num(this.part, 'priceMul', 1), title: str(this.part, 'title', 'Card Shop'), lintShop: bool(this.part, 'singles', true) });
  }
}
class Binder extends Station {
  constructor(part, ctx) { super(part, ctx, 'Open your binder', 2.6); }
  use(k) { k.openBinder({ tab: str(this.part, 'tab', 'binder') }); }
}
class SwapBoard extends Station {
  constructor(part, ctx) { super(part, ctx, 'Check the Swap Board', 2.8); }
  use(k) { k.openTrade({ title: str(this.part, 'title', 'Swap Board') }); }
}
// duellist NPC and practice table share the challenge logic
function challenge(self, k, o = {}) {
  const P = self.part; const id = o.duelist || str(P, 'duelist', 'nan_thimble');
  const name = str(P, 'name', '') || DUELISTS[id]?.[0] || 'Rival';
  const aiS = str(P, 'ai', 'auto'); const q = str(P, 'quirk', 'auto');
  const winCh = str(P, 'onWin', ''), loseCh = str(P, 'onLose', ''), flag = str(P, 'flag', '');
  const lines = {}; for (const key of ['intro', 'win', 'lose']) { const v = str(P, 'line_' + key, ''); if (v) lines[key] = v; }
  self.busy = true;
  const practice = !!o.table && !!P.props?.practice;
  if (practice) lines.intro = 'Practice only. Replay the same deal without stakes or prizes.';
  k.startDuel({ practice, seed: practice ? num(P, 'practiceSeed', 1) : undefined, duelist: id, name, deck: str(P, 'deck', '') || undefined, ai: aiS === 'auto' ? undefined : +aiS, quirk: q === 'auto' ? undefined : q, lines, table: o.table,
    onEnd: (res) => {
      self.busy = false; if (practice || !res || res.conceded) return;
      const won = res.winner === 0;
      try { if (won && winCh) self.ctx.signals?.pulse?.(winCh); if (!won && loseCh) self.ctx.signals?.pulse?.(loseCh); } catch (e) {}
      try { if (won && flag) self.ctx.rules?.flags?.set?.(flag, true); } catch (e) {}
      if (won) { self.burst?.('confetti', self.world(0, 2, 0), { count: 40 }); self.sfx?.('win', { pitch: 1.1 }); }
      self.onResult?.(won);
    } });
}
class Duelist extends Station {
  constructor(part, ctx) {
    super(part, ctx, 'Duel', 2.6); this.alwaysActive = true; this.isNPC = false; this.busy = false; this.chk = 0;
    this.bubbleY = (this.object3D.userData.npcHeight || 1.9) + 0.3;
    this.displayName = str(part, 'name', '') || DUELISTS[str(part, 'duelist', 'nan_thimble')]?.[0] || 'Rival';
  }
  canInteract() { return !anyOpen() && !this.busy; }
  verb() { const k = K(this.ctx); const n = k?.store?.beaten?.(str(this.part, 'duelist', 'nan_thimble')) | 0; return `Duel ${this.displayName}${n ? ` (won ${n}x)` : ''}`; }
  step(dt, ctx) {
    super.step(dt, ctx);
    const b = this.refs.bod; if (b) b.position.y = Math.sin(this.t * 2) * 0.012;
    // face the hero when close
    const p = ctx.player; if (p?.pos && this.hub.near === this) { const want = Math.atan2(p.pos.x - this.pos.x, p.pos.z - this.pos.z); let d = want - this.object3D.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); this.object3D.rotation.y += d * Math.min(1, dt * 6); }
    if ((this.chk -= dt) <= 0) { this.chk = 1; const k = K(ctx); const c = this.refs.crown; if (c) c.visible = !!(k?.store?.beaten?.(str(this.part, 'duelist', 'nan_thimble'))); }
    if (this.refs.crown?.visible) this.refs.crown.rotation.y += dt * 1.5;
  }
  use(k) { challenge(this, k); }
  onRuleAction(verb, a, ctx) { if (verb !== 'startDuel') return false; const k = K(ctx); if (k && !anyOpen() && !this.busy) challenge(this, k); return true; }
}
class Table extends Station {
  constructor(part, ctx) { super(part, ctx, 'Sit down for a duel', 2.4); this.busy = false; }
  canInteract() { return !anyOpen() && !this.busy; }
  verb() { const id = str(this.part, 'duelist', 'nan_thimble'); return `${this.part.props?.practice ? 'Practice' : 'Scuffle'} vs ${str(this.part, 'name', '') || DUELISTS[id]?.[0] || 'a rival'}`; }
  use(k) { challenge(this, k, { table: str(this.part, 'table', 'felt') }); }
  onRuleAction(verb, a, ctx) { if (verb !== 'startDuel') return false; const k = K(ctx); if (k && !anyOpen() && !this.busy) challenge(this, k, { table: str(this.part, 'table', 'felt') }); return true; }
}
class Pack extends Mech {
  constructor(part, ctx) {
    super(part, ctx); this.taken = false; this.ghost = false; this.checked = false; this.k = 1; this.cool = 0;
    const q = Array.isArray(part?.pos) ? part.pos : [0, 0, 0];
    this.pid = String(part?.$pid || part?.props?.$pid || `${ctx?.gameInfo?.levelId || ctx?.level?.name || 'level'}@${q.map((v) => Math.round((+v || 0) * 10)).join(',')}`);
  }
  markGhost() {
    this.ghost = true;
    this.object3D.traverse((o) => { if (o.isMesh && o.material) { o.material = o.material.clone(); o.material.transparent = true; o.material.opacity = 0.3; o.material.depthWrite = false; o.castShadow = false; } });
  }
  step(dt, ctx) {
    const k = K(ctx);
    if (!this.checked && k) { this.checked = true; if (bool(this.part, 'once', true) && k.store.data.found?.[this.pid]) this.markGhost(); }
    const sp = this.refs.spin; if (sp) { sp.rotation.y += dt * (this.taken ? 14 : 1.8); sp.position.y = 0.35 + Math.sin(this.t * 2.4) * 0.1 + (this.taken ? (1 - this.k) * 2 : 0); }
    if (this.taken) { this.k = Math.max(0, this.k - dt * 2.5); this.object3D.scale.setScalar(Math.max(0.001, this.k)); if (this.k <= 0) this.object3D.visible = false; return; }
    if ((this.cool -= dt) > 0) return;
    if (distToPlayer(ctx, this.world(0, 0.8, 0)) < 0.45) this.collect(ctx, k);
  }
  collect(ctx, k) {
    if (!k) { this.cool = 1; ensureKits(['cards']).catch(() => {}); return; }
    if (this.ghost) { this.cool = 3; try { ctx.game?.toast?.('You already found this pack'); } catch (e) {} return; }
    this.taken = true;
    const line = str(this.part, 'line', 'basics'), n = Math.max(1, Math.min(10, Math.round(num(this.part, 'count', 1))));
    if (bool(this.part, 'once', true)) { const d = k.store.data; d.found ||= {}; d.found[this.pid] = 1; }
    this.burst('confetti', this.world(0, 0.9, 0), { count: 30 }); this.burst('sparkle', this.world(0, 0.9, 0), { count: 20, color: LINE_COL[line] ?? 0xffd23f }); this.sfx('star', { pitch: 1.2 });
    try { if (this.part.props?.channel) ctx.signals?.pulse?.(chan(this.part, 'channel', '')); } catch (e) {}
    k.givePack(line, n, { open: bool(this.part, 'open', false) });
  }
}
class Figurine extends Mech {
  step(dt) { const f = this.refs.fig; if (f && bool(this.part, 'spin', false)) f.rotation.y += dt * 0.8; }
}

// ------------------------------------------------------------------ defs
const common = { category: 'items', tier: 0, kits: ['cards'] };
const duelProps = (table) => ({
  duelist: S('Rival', DUELIST_OPTS, 'nan_thimble', 'Who you play: each rival has a deck, a difficulty and a house rule (Nan Thimble teaches the game with open hands)'),
  name: T('Name', '', 'Shown in the duel and used by rules ("wins a card duel against NAME"). Empty = the rival\'s own name'),
  deck: T('Deck (optional)', '', 'Empty = the rival\'s deck. Or "theme:star" (a world), "starter:quick_paws", "mix:gloom+carni", "legend", "champion", or "cards:id,id,..."'),
  ai: S('Difficulty', ['auto', '1', '2', '3'], 'auto', 'Auto = the rival\'s own. 1 easy (greedy), 2 tricky (plans the turn), 3 tough (also thinks about your reply)'),
  quirk: S('House rule', QUIRK_OPTS, 'auto', 'Auto = the rival\'s own. tutorial: open hands; walls: walls on every lane; wide: 5 slots; night: cheap Toys hide... (shown on the table)'),
  onWin: T('Signal on win', '', 'Channel pulsed when you win (doors, lifts...)'),
  onLose: T('Signal on loss', '', 'Channel pulsed when you lose'),
  flag: T('Game flag on win', '', 'Remembered in the save (e.g. "beat_quill"): use it in rules, doors and objectives'),
  ...(table ? {
    practice: BO('Practice only', false, 'Replay the same deal without rewards, records or rule events. Borrow a starter if needed.'),
    practiceSeed: N('Practice deal', 1, 1, 99999, 1, 'Use the same number and decks to repeat an opening.'),
    table: S('Table cloth', ['felt', 'wood', 'night'], 'felt', 'Colour of the table and of the duel board') } : {
    line_intro: T('Intro line', '', 'Said when the duel opens (empty = the rival\'s own line)'),
    line_win: T('Line when it wins', '', 'Shown when you lose'), line_lose: T('Line when you win', '', 'Shown when you win') }),
});
const defs = [
  {
    ...common, id: 'card_pack', label: 'Card Pack', size: [1.2, 1.5, 1.2], scaleMode: 'uniform', scaleLimits: [0.5, 3], persistId: true,
    tags: ['cards', 'card', 'pack', 'booster', 'collectible', 'pickup', 'reward', 'trading cards', 'scuffle'],
    description: 'A foil booster pack to find. Touch it: it goes to your pack shelf (open it from the binder or a card shop), or opens at once. Found once per save',
    props: {
      line: S('Pack', LINES, 'basics', 'Shelf Basics (30 basics), a world booster (only that world\'s 36 cards), Critter (Toys), Workshop (Tricks + Gadgets), Postcard (Scenes), Lucky Dip (two foil chances), Boss (3 Rares), Deluxe (a sure foil), Toybox (everything)'),
      count: N('How many packs', 1, 1, 10, 1, 'Packs given at once (the model shows up to 3)'),
      open: BO('Open at once', false, 'Plays the pack-opening right away instead of storing the pack'),
      once: BO('Once per save', true, 'Off: the pack is there again every time the level starts'),
      channel: T('Signal when found', '', 'Optional channel pulsed when picked up'),
    },
    emits: ['packOpened'], accepts: ['appear', 'vanish', 'toggle'],
    buildMesh: (part, kit) => packMesh(part, kit),
    colliders: () => [sensorCyl(0.6, 1.4)],
    create: (part, ctx) => new Pack(part, ctx),
  },
  {
    ...common, id: 'card_shop', label: 'Card Shop', size: [2.2, 3.4, 1.2], scaleMode: 'uniform', scaleLimits: [0.6, 2.5],
    tags: ['cards', 'card', 'shop', 'store', 'booster', 'kiosk', 'vending', 'trading cards', 'sparks', 'lint'],
    description: 'A booster kiosk: buy packs with Sparks (opened on the spot with all the fanfare) and three featured singles a day with Lint',
    props: {
      title: T('Name', 'Card Shop', 'Shown on the shop screen'),
      stock: T('Packs on sale', '', 'Comma separated pack ids, e.g. "basics, star, lucky, deluxe". Empty = Shelf Basics, the level\'s world, Toybox, Critter and Workshop'),
      priceMul: N('Price x', 1, 0.25, 4, 0.25, 'Multiplies every pack price (Shelf Basics 30, world boosters 60, Deluxe 220 Sparks)'),
      singles: BO('Sell singles for Lint', true, 'Three featured cards a day for Lint (the dust you get from extra copies)'),
    },
    accepts: ['appear', 'vanish', 'toggle'],
    buildMesh: (part, kit) => shopMesh(part, kit),
    colliders: () => [box(2.0, 2.4, 1.1)],
    create: (part, ctx) => new Shop(part, ctx),
  },
  {
    ...common, id: 'card_duelist', label: 'Card Duellist', size: [1, 1.9, 1], scaleMode: 'none', npc: true,
    tags: ['cards', 'card', 'duel', 'duellist', 'rival', 'npc', 'game', 'scuffle', 'tabletop', 'challenge', 'people'],
    description: 'A Shelf Scuffle rival: press Action to duel. 20 rivals from easy to tough, each with a deck and a house rule. First win: a pack and Lint. Rules: "wins a card duel against NAME"',
    props: duelProps(false),
    emits: ['duelWon', 'duelLost'], accepts: ['startDuel', 'appear', 'vanish', 'toggle'],
    buildMesh: (part, kit) => duelistMesh(part, kit),
    colliders: () => [cyl(0.4, 1.6)],
    create: (part, ctx) => new Duelist(part, ctx),
  },
  {
    ...common, id: 'card_table', label: 'Scuffle Table', size: [2, 1, 2.6], scaleMode: 'uniform', scaleLimits: [0.6, 2],
    tags: ['cards', 'card', 'table', 'duel', 'game', 'scuffle', 'tabletop', 'practice', 'furniture'],
    description: 'A card table with two stools: sit down for a Shelf Scuffle against the rival set in its props (great for practice rooms and cafes)',
    props: duelProps(true),
    emits: ['duelWon', 'duelLost'], accepts: ['startDuel', 'appear', 'vanish', 'toggle'],
    buildMesh: (part, kit) => tableMesh(part, kit),
    colliders: () => [box(2.0, 0.86, 1.2)],
    create: (part, ctx) => new Table(part, ctx),
  },
  {
    ...common, id: 'card_binder', label: 'Binder Station', size: [1.4, 2.3, 1.1], scaleMode: 'uniform', scaleLimits: [0.6, 2.5],
    tags: ['cards', 'card', 'binder', 'album', 'collection', 'deck', 'deck builder', 'lectern', 'trading cards'],
    description: 'A lectern with a big ring binder: your 606-card collection by set, set rewards, the deck builder and your unopened packs',
    props: { tab: S('Open at', ['binder', 'decks', 'packs'], 'binder', 'Binder: the collection. Decks: the deck builder. Packs: your pack shelf') },
    accepts: ['appear', 'vanish', 'toggle'],
    buildMesh: (part, kit) => binderMesh(part, kit),
    colliders: () => [box(1.2, 1.3, 0.9)],
    create: (part, ctx) => new Binder(part, ctx),
  },
  {
    ...common, id: 'card_swap_board', label: 'Swap Board', size: [2.4, 2.6, 0.4], scaleMode: 'uniform', scaleLimits: [0.6, 2.5],
    tags: ['cards', 'card', 'trade', 'swap', 'board', 'noticeboard', 'trading cards', 'exchange'],
    description: 'A cork board of today\'s card swaps: trade your spare copies for cards you are missing, or for Lint. New offers every day',
    props: { title: T('Name', 'Swap Board', 'Shown on the trade screen') },
    accepts: ['appear', 'vanish', 'toggle'],
    buildMesh: (part, kit) => boardMesh(part, kit),
    colliders: () => [box(2.3, 1.85, 0.24, [0, 0.72, 0]), box(0.16, 0.75, 0.16, [-1.05, 0, 0]), box(0.16, 0.75, 0.16, [1.05, 0, 0])],
    create: (part, ctx) => new SwapBoard(part, ctx),
  },
  {
    ...common, id: 'card_figurine', label: 'Toy Figurine', size: [1.4, 1.6, 1.4], scaleMode: 'uniform', scaleLimits: [0.3, 6],
    tags: ['cards', 'figure', 'figurine', 'toy', 'decor', 'statue', 'shelf', 'collectible'],
    description: 'One of the 26 Shelf Basics toys on a stand (the same models as the card art). Scale it up for a giant statue',
    props: {
      figure: S('Toy', FIGS, 'mouse', 'Wind-up mouse, paper boat, tin drummer, sock puppet, block golem, teddy, rocking horse, robo butler, block dinosaur, piggy bank...'),
      stand: BO('Stand', true, 'A round display stand under the toy'),
      spin: BO('Turntable', false, 'Slowly spins the toy'),
    },
    accepts: ['appear', 'vanish', 'toggle'],
    buildMesh: (part, kit) => figurineMesh(part, kit),
    colliders: () => [cyl(0.62, 1.2)],
    create: (part, ctx) => new Figurine(part, ctx),
  },
];

// ------------------------------------------------------------------ showcase: Shelf Scuffle Club
function buildShowcase() {
  const P = []; let n = 0;
  const add = (type, pos, o = {}) => { const p = { id: 'scf' + ++n, type, pos, rot: 0, yaw: o.yaw || 0, scale: o.scale || [1, 1, 1], props: o.props || {} }; if (o.pid) p.$pid = o.pid; P.push(p); return p; };
  add('ground_slab', [0, 0, 0], { scale: [4, 1, 4] }); //   club floor x -16..16, z -16..16
  add('ground_slab', [0, 0, -26], { scale: [2, 1, 1.4] }); // back room behind the door
  add('start', [0, 1, 13], { yaw: 180 });
  add('signpost', [2.5, 1, 11], { props: { text: 'Shelf Scuffle Club! Grab the packs, build a deck at the binder, then beat three rivals to open the back room.' } });
  // left wall: collection corner
  add('card_binder', [-7, 1, 9], { yaw: 90 });
  add('card_shop', [-11, 1, 2], { yaw: 90, props: { title: 'Club Kiosk', stock: 'basics, meadow, star, any, lucky' } });
  add('card_swap_board', [-12, 1, -6], { yaw: 90 });
  // packs to find
  add('card_pack', [4, 1, 6], { pid: 'scf_pack1', props: { line: 'basics', count: 2 } });
  add('card_pack', [10, 1, 10], { pid: 'scf_pack2', props: { line: 'meadow' } });
  add('card_pack', [-3, 1, -9], { pid: 'scf_pack3', props: { line: 'lucky' } });
  add('card_pack', [12, 1, -6], { pid: 'scf_pack4', props: { line: 'deluxe' } });
  // the rivals: tables down the middle
  add('card_table', [4, 1, 1], { yaw: 90, props: { duelist: 'nan_thimble', table: 'wood', practice: true } });
  add('card_duelist', [7, 1, 1], { yaw: -90, pid: 'scf_nan', props: { duelist: 'nan_thimble' } });
  add('card_duelist', [7, 1, -5], { yaw: -90, pid: 'scf_burr', props: { duelist: 'burr', flag: 'scf_burr' } });
  add('card_duelist', [-4, 1, -4], { yaw: 90, pid: 'scf_quill', props: { duelist: 'ensign_quill', flag: 'scf_quill' } });
  add('card_table', [1, 1, -11], { yaw: 0, props: { duelist: 'scupper_jo', table: 'night' } });
  // back room: the club champion behind a door that opens after three wins
  add('door', [0, 1, -16], { props: { channel: 'club_door', $group: 'club_door' } });
  add('signpost', [2.6, 1, -13.5], { props: { text: 'Members only: win three duels (Nan, Burr and Ensign Quill) to open the champion\'s room.' } });
  add('card_duelist', [0, 1, -30], { yaw: 0, pid: 'scf_top', props: { duelist: 'lady_topshelf' } });
  for (const [i, f] of ['teddy', 'dino', 'horse', 'butler'].entries()) add('card_figurine', [-6 + i * 4, 1, -33], { scale: [1.6, 1.6, 1.6], props: { figure: f, spin: true } });
  // dressing: giant toys on the club floor
  add('card_figurine', [-13, 1, 13], { scale: [3, 3, 3], props: { figure: 'mouse' } });
  add('card_figurine', [13, 1, 13], { scale: [2.6, 2.6, 2.6], props: { figure: 'drummer' } });
  add('card_figurine', [14, 1, 3], { scale: [2, 2, 2], props: { figure: 'golem' } });
  for (const [x, z] of [[-15, -15], [15, -15], [-15, 15], [15, 15]]) add('tree', [x, 1, z]);
  for (const [x, z] of [[-2, 8], [9, -10], [-8, -12]]) add('flowers', [x, 1, z]);
  return {
    version: 1, name: 'Shelf Scuffle Club', franchise: 'meadow',
    settings: { sky: 'day', killY: -20, timeLimit: 0, gravity: 1,
      objectives: [{ type: 'flag', tag: 'club_champion', label: 'Beat Lady Topshelf, the club champion', optional: false }], objectiveMode: 'all' },
    ext: {
      cards: { v: 1 },
      rules: [
        { id: 'r_door', name: 'Three wins open the back room', when: { on: 'gameFlag', flag: 'scf_quill' }, if: [{ flag: 'scf_burr' }], then: [{ do: 'open', group: 'club_door' }, { do: 'toast', text: 'The champion\'s room is open!' }] },
        { id: 'r_door2', name: '...in any order', when: { on: 'gameFlag', flag: 'scf_burr' }, if: [{ flag: 'scf_quill' }], then: [{ do: 'open', group: 'club_door' }, { do: 'toast', text: 'The champion\'s room is open!' }] },
        { id: 'r_champ', name: 'Champion = level goal', when: { on: 'duelWon', group: 'Lady Topshelf' }, then: [{ do: 'setGameFlag', flag: 'club_champion' }, { do: 'win' }] },
        { id: 'r_first', name: 'First pack opened', when: { on: 'packOpened' }, then: [{ do: 'toast', text: 'Nice pulls! Put them in a deck at the Binder Station.' }] },
      ],
    },
    parts: P,
  };
}
let _sc = null;
export const cardsShowcase = () => (_sc ||= buildShowcase());
export const showcase = cardsShowcase;
export default defs;
