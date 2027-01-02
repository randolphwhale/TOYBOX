// W7-05 Satchel and crafting bench. Runtime system attached by the first satchel part that spawns (ensureSatchel(ctx)).
// Bag: material counts (MATERIALS: 10 materials) + items ('brick', 'trap_<gadget id>'), in Lad's one bag (play/bag.js), saved with his game.
//   Where the older RPG kit runs they are kept on ctx, for this play session.
// Drops (only while a satchel system is live, i.e. the level has any satchel part):
//   * breakables: systems/breakables.js calls ctx.satchel.onBreak(block, centre) when a crumble block breaks -> BREAK_DROPS
//     by the block's material style, scaled by its size
//   * enemies: ctx.events 'enemyDied' -> FOE_DROPS by the foe's franchise (+ a gem now and then, bosses drop a big pile)
//   Drops are satchel_<material> pickups that pop out, then fly to you when you come close.
// Bench (satchel_bench, franchises/_base/w7_satchel.js): action next to it opens the crafting panel (ui/hud/satchel.js):
//   A/D or 1-6 = tab, W/S = recipe, E / X / LMB = craft, Space / Shift = close. RECIPES give bricks, ammo, pal & mount treats,
//   Trap Kit gadgets, potions / heart charms and gadgets (real existing parts spawned on the bench tray, or gear given to you).
// Building: systems/making.js (Wand of Making + Trap Kit) is owned by this system: S.making.
// HUD: ui/hud/satchel.js (self-mounting) driven from frameUpdate.
import * as THREE from 'three';
import { satchelUI } from '../ui/hud/satchel.js';
import { createMaking, GADGETS } from './making.js';
import { getWeapon } from './api.js';
import { registerItems } from './items/items.js';
import { gearHere, idFor } from './pieceEra.js';
import { lockInput } from './npc.js';
import { panelNav, step as navStep } from '../ui/hud/menunav.js';

export const MATERIALS = {
  wood: { label: 'Wood', color: 0xc48a52, rare: false },
  stone: { label: 'Stone', color: 0xa8b0bc },
  metal: { label: 'Scrap Metal', color: 0x8fa6c4 },
  cloth: { label: 'Cloth', color: 0xe8577a },
  goo: { label: 'Goo', color: 0x7ee05a },
  spark: { label: 'Spark Dust', color: 0xffd23f },
  feather: { label: 'Feather', color: 0x9fd8ff },
  shell: { label: 'Shell', color: 0xffa58a },
  bone: { label: 'Bone', color: 0xefe6cf },
  gem: { label: 'Gem', color: 0x39e6ff, rare: true },
};
export const MAT_IDS = Object.keys(MATERIALS);
export const ITEMS = { brick: { label: 'Bricks', color: 0xd9663a } };
for (const g of GADGETS) ITEMS['trap_' + g.id] = { label: g.label, color: g.color, trap: true };
registerItems([...Object.entries(MATERIALS), ...Object.entries(ITEMS)].map(([id, m]) => ({ id, group: 'material', label: m.label, desc: m.trap ? 'Place it with the Trap Kit' : id === 'brick' ? 'For the Wand of Making' : 'For the crafting bench', color: m.color, value: m.rare ? 10 : 1 })));
export const labelOf = (id) => MATERIALS[id]?.label || ITEMS[id]?.label || id;

// [material, min, max, chance=1]
export const BREAK_DROPS = {
  crate: [['wood', 2, 3]], stone: [['stone', 1, 2]], glass: [['metal', 1, 1], ['spark', 1, 1, 0.6]], sand: [['shell', 1, 2], ['stone', 1, 1, 0.4]],
  powder: [['spark', 2, 2], ['wood', 1, 1]], crypt: [['bone', 1, 2], ['stone', 1, 1, 0.5]], amber: [['goo', 1, 2], ['gem', 1, 1, 0.35]],
  neon: [['spark', 1, 1], ['metal', 1, 1]], foam: [['cloth', 1, 2]],
};
export const FOE_DROPS = {
  meadow: ['feather', 'goo'], star: ['metal', 'spark'], realm: ['metal', 'cloth'], tide: ['shell', 'goo'], gulch: ['metal', 'wood'],
  gloom: ['bone', 'goo'], fern: ['bone', 'feather'], volt: ['spark', 'metal'], champ: ['cloth', 'stone'],
};
const FALLBACK_POOL = ['goo', 'cloth', 'feather', 'bone', 'metal', 'spark', 'shell', 'stone'];

// Recipes. give: {bag:{id:n}} | {ammo:n} | {spawn:partId | [ids], n} | {gear:weaponId} | {heal:n} | {maxHeart:1}
export const TABS = [
  { id: 'build', label: 'Build', color: 0xd9663a },
  { id: 'ammo', label: 'Ammo', color: 0x8fa6c4 },
  { id: 'treats', label: 'Treats', color: 0xff8ab8 },
  { id: 'traps', label: 'Traps', color: 0xff4fa0 },
  { id: 'potions', label: 'Potions', color: 0x7ee05a },
  { id: 'gadgets', label: 'Gadgets', color: 0xffd23f },
];
const PAL_TREATS = ['pal_treat_meadow', 'pal_treat_star', 'pal_treat_realm', 'pal_treat_tide', 'pal_treat_gulch', 'pal_treat_gloom', 'pal_treat_fern', 'pal_treat_volt', 'pal_treat_champ'];
export const SEASONAL_RECIPES = [
  { id:'spring_bundle', tab:'traps', season:'spring', label:'Sprout Launchers ×3', desc:'Spring sap gives three reusable spring traps.', cost:{wood:1,goo:1}, give:{bag:{trap_spring:3}} },
  { id:'summer_bundle', tab:'traps', season:'summer', label:'Tidal Shields ×3', desc:'Shape summer shells into three bubble walls.', cost:{shell:2,goo:1}, give:{bag:{trap_bubble:3}} },
  { id:'autumn_bundle', tab:'traps', season:'autumn', label:'Harvest Boom ×4', desc:'Gather ripe boom berries for four blast traps.', cost:{spark:1,wood:1}, give:{bag:{trap_boom:4}} },
  { id:'winter_bundle', tab:'traps', season:'winter', label:'Snow Fort Kit', desc:'A decoy and two snares for a winter ambush.', cost:{cloth:2,wood:1}, give:{bag:{trap_snare:2,trap_decoy:1}} },
  { id:'spring_brew', tab:'potions', season:'spring', label:'Petal Tonic', desc:'Restore two hearts with fresh spring sap.', cost:{goo:2}, give:{heal:2} },
  { id:'summer_brew', tab:'potions', season:'summer', label:'Sea Breeze', desc:'Craft wings from a feather and a summer shell.', cost:{shell:1,feather:1}, give:{spawn:'pu_wings',n:1} },
  { id:'autumn_brew', tab:'potions', season:'autumn', label:'Orchard Cider', desc:'A warm harvest drink restores all hearts.', cost:{wood:1,goo:2}, give:{heal:9} },
  { id:'winter_brew', tab:'potions', season:'winter', label:'Frost Dash', desc:'Turn a winter spark into Zoom Boots.', cost:{spark:1}, give:{spawn:'pu_boots',n:1} },
];
export const RECIPES = [
  { id: 'wand', tab: 'build', label: 'Wand of Making', desc: 'Build tool: 8 pieces that spend bricks', cost: { wood: 2, spark: 1 }, give: { gear: 'making_wand' } },
  { id: 'bricks', tab: 'build', label: 'Brick Bundle', desc: '4 bricks for the Wand of Making', cost: { wood: 1, stone: 1 }, give: { bag: { brick: 4 } } },
  { id: 'bricks_big', tab: 'build', label: 'Mortar Pile', desc: '10 bricks, glued with goo', cost: { stone: 2, goo: 1 }, give: { bag: { brick: 10 } } },
  { id: 'bricks_bone', tab: 'build', label: 'Bone Bricks', desc: '5 sturdy bricks', cost: { bone: 2 }, give: { bag: { brick: 5 } } },
  { id: 'ammo_pebbles', tab: 'ammo', label: 'Pebble Pouch', desc: '+15 ammo for every ranged weapon you hold (or a slingshot)', cost: { stone: 2 }, give: { ammo: 15 } },
  { id: 'ammo_cells', tab: 'ammo', label: 'Spark Cells', desc: '+40 ammo for every ranged weapon you hold', cost: { spark: 1, metal: 1 }, give: { ammo: 40 } },
  { id: 'ammo_bombs', tab: 'ammo', label: 'Fuse Bombs x3', desc: 'Three throwable fuse bombs', cost: { spark: 1, cloth: 1 }, give: { spawn: 'base_bomb', n: 3 } },
  { id: 'treat_pal', tab: 'treats', label: 'Pal Treat', desc: 'A random pet treat: throw it near a critter to tame it', cost: { goo: 1, feather: 1 }, give: { spawn: PAL_TREATS, n: 1 } },
  { id: 'treat_pal3', tab: 'treats', label: 'Treat Basket', desc: 'Three random pet treats', cost: { goo: 2, cloth: 1, feather: 1 }, give: { spawn: PAL_TREATS, n: 3 } },
  { id: 'treat_apple', tab: 'treats', label: 'Mount Apple', desc: 'Toss it to a tamed mount for bond', cost: { wood: 1, goo: 1 }, give: { spawn: 'stable_apple', n: 1 } },
  { id: 'treat_sugar', tab: 'treats', label: 'Sugar Cube', desc: 'A big bond boost for mounts', cost: { shell: 1, spark: 1 }, give: { spawn: 'stable_sugar_cube', n: 1 } },
  { id: 'trap_spring', tab: 'traps', label: 'Spring Trap x2', desc: 'Bounces you high, flings foes', cost: { metal: 1, goo: 1 }, give: { bag: { trap_spring: 2 } } },
  { id: 'trap_snare', tab: 'traps', label: 'Rope Snare x2', desc: 'Ties up the next 3 foes that step in', cost: { cloth: 2 }, give: { bag: { trap_snare: 2 } } },
  { id: 'trap_decoy', tab: 'traps', label: 'Decoy Toy', desc: 'Foes chase it instead of you', cost: { cloth: 1, wood: 1, feather: 1 }, give: { bag: { trap_decoy: 1 } } },
  { id: 'trap_spikes', tab: 'traps', label: 'Spike Mat x2', desc: 'Pokes foes that walk over it', cost: { metal: 1, bone: 1 }, give: { bag: { trap_spikes: 2 } } },
  { id: 'trap_bubble', tab: 'traps', label: 'Bubble Wall x2', desc: 'A solid bubble barrier for 14 s', cost: { goo: 2, shell: 1 }, give: { bag: { trap_bubble: 2 } } },
  { id: 'trap_boom', tab: 'traps', label: 'Boom Berry x2', desc: 'Bursts when a foe comes close', cost: { spark: 2, goo: 1 }, give: { bag: { trap_boom: 2 } } },
  { id: 'potion_heart', tab: 'potions', label: 'Heart Tonic', desc: 'Heals one heart right away', cost: { goo: 1, shell: 1 }, give: { heal: 1 } },
  { id: 'potion_full', tab: 'potions', label: 'Grand Tonic', desc: 'Heals all your hearts', cost: { goo: 2, gem: 1 }, give: { heal: 9 } },
  { id: 'potion_charm', tab: 'potions', label: 'Heart Charm', desc: '+1 max heart (up to 6)', cost: { gem: 2, cloth: 1 }, give: { maxHeart: 1 } },
  { id: 'potion_boots', tab: 'potions', label: 'Zoom Brew', desc: 'A Zoom Boots power-up', cost: { feather: 1, spark: 1 }, give: { spawn: 'pu_boots', n: 1 } },
  { id: 'potion_wings', tab: 'potions', label: 'Wing Brew', desc: 'A Wing Charm power-up', cost: { feather: 2, gem: 1 }, give: { spawn: 'pu_wings', n: 1 } },
  { id: 'gadget_trapkit', tab: 'gadgets', label: 'Trap Kit', desc: 'Tool that places your crafted traps', cost: { wood: 1, cloth: 1 }, give: { gear: 'making_trap_kit' } },
  { id: 'gadget_sling', tab: 'gadgets', label: 'Slingshot', desc: 'A trusty slingshot with 50 pebbles', cost: { wood: 2, cloth: 1 }, give: { gear: 'base_slingshot' } },
  { id: 'gadget_hook', tab: 'gadgets', label: 'Grappling Hook', desc: 'Zip to walls and ledges', cost: { metal: 2, cloth: 2 }, give: { gear: 'base_grappling_hook' } },
  { id: 'gadget_jet', tab: 'gadgets', label: 'Jetpack', desc: 'Short bursts of flight (back slot)', cost: { metal: 3, spark: 2 }, give: { gear: 'base_jetpack' } },
  { id: 'gadget_cape', tab: 'gadgets', label: 'Glide Cape', desc: 'A Glide Cape power-up', cost: { cloth: 3, feather: 2 }, give: { spawn: 'pu_cape', n: 1 } },
];

// ------------------------------------------------------------------ helpers
const toast = (ctx, t) => { try { ctx.game?.toast?.(t); } catch (e) {} };
const sfx = (ctx, n, pos, o) => { try { ctx.audio?.play(n, { pos, ...(o || {}) }); } catch (e) {} };
const fx = (ctx, k, pos, o) => { try { ctx.particles?.burst(k, pos, o || {}); } catch (e) {} };
const rint = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const hashStr = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
export const costText = (cost) => Object.entries(cost).map(([k, n]) => `${n} ${labelOf(k)}`).join(' + ');

// ------------------------------------------------------------------ the system
export function ensureSatchel(ctx) {
  if (!ctx) return null;
  // ctx.combat is rebuilt on every World restart: a stale system is replaced (the bag itself lives on ctx)
  if (ctx.satchel && ctx.satchel._gen === ctx.combat && !ctx.satchel.disposed) return ctx.satchel;
  try { ctx.satchel?.dispose?.(); } catch (e) {}
  const S = createSatchel(ctx);
  ctx.satchel = S;
  try { S._offs.push(ctx.registerSystem?.(S, { phase: 'post', name: 'satchel', pausable: false })); } catch (e) {}
  try { S._offs.push(ctx.registerSystem?.(S._pre, { phase: 'pre', name: 'satchelBench', pausable: false, builtin: true })); } catch (e) {}
  return S;
}

export function createSatchel(ctx) {
  const own = (ctx._satchelBag ||= {}), B = () => ctx.bag?.things ?? own; // Lad's one bag (play/bag.js)
  const ui = satchelUI();
  const offs = [];
  const gains = {}; // id -> {n, t} recent gain flash for the HUD
  const nav = panelNav({ input: () => ctx.input, id: 'bench' }); // V1-12: W/S recipe, A/D or E / R tab, Q craft, Esc leave (per render frame)
  let nearText = '', nearT = 0, flashT = 0, flashText = '', hintT = 0;
  const bench = { open: false, owner: null, tab: 0, sel: 0, msg: '', msgOk: true, msgT: 0, click: null, cool: 0, made: 0 };

  const count = (id) => Math.max(0, B()[id] | 0);
  const can = (cost) => { for (const k in cost) if (count(k) < cost[k]) return false; return true; };
  function add(id, n = 1, pos = null, quiet = false) {
    if (!(n > 0)) return;
    B()[id] = count(id) + n; if (ctx.bag) ctx.bag.version++;
    const g = (gains[id] ||= { n: 0, t: 0 }); g.n += n; g.t = 1.6;
    if (!quiet) {
      const p = ctx.player?.pos;
      sfx(ctx, 'pickup', pos || p, { pitch: MATERIALS[id]?.rare ? 1.6 : 1.15 + Math.random() * 0.2, volume: 0.6 });
      if (MATERIALS[id]?.rare) { sfx(ctx, 'coin', pos || p, { pitch: 1.4 }); }
    }
    try { ctx.events?.emit('satchel', { id, n, count: count(id) }); } catch (e) {}
  }
  function spend(cost) { if (!can(cost)) return false; for (const k in cost) B()[k] = count(k) - cost[k]; try { ctx.events?.emit('satchel', { spent: cost }); } catch (e) {} return true; }
  const flash = (t) => { flashText = t; flashT = 2.2; };

  // ---- drops
  function dropAt(pos, list, spread = 2.2) {
    let k = 0;
    for (const [id, n] of list) {
      for (let i = 0; i < n; i++, k++) {
        const a = Math.random() * Math.PI * 2, s = spread * (0.5 + Math.random() * 0.5);
        try { ctx.spawn('satchel_' + id, { pos: [pos.x, pos.y + 0.3, pos.z], props: { count: 1 }, vel: [Math.cos(a) * s, 6.5 + Math.random() * 2.5, Math.sin(a) * s] }); } catch (e) { console.error('[satchel drop]', e); }
        if (k > 14) return;
      }
    }
  }
  function roll(table, mult = 1) {
    const out = [];
    for (const [id, a, b, ch = 1] of table) { if (Math.random() > ch) continue; const n = Math.max(1, Math.round(rint(a, b) * mult)); out.push([id, n]); }
    return out;
  }
  function onBreak(b, c) {
    if (S.disposed || !b) return;
    const style = b.M?.style || 'crate', t = BREAK_DROPS[style] || BREAK_DROPS.crate;
    const vol = (b.dims?.[0] ?? 1) * (b.dims?.[1] ?? 1) * (b.dims?.[2] ?? 1);
    const mult = vol >= 7 ? 1.6 : vol >= 3 ? 1.3 : 1;
    dropAt(c || b.pos, roll(t, mult));
  }
  function onFoe(d) {
    if (S.disposed) return;
    const e = d?.entity; if (!e || e.quietDeath || e.isPal || e.tamed || e.noDrops || e.part?.props?.noDrops) return;
    if (e.rpg && ctx.kits?.rpg) return; // W3-08: the RPG loot tables drop for levelled foes instead
    const fr = e.def?.franchise || e.part?.franchise || 'meadow';
    const pool = FOE_DROPS[fr] || [FALLBACK_POOL[hashStr(fr) % FALLBACK_POOL.length], FALLBACK_POOL[(hashStr(fr) >> 4) % FALLBACK_POOL.length]];
    const boss = !!(e.isBoss || e.def?.boss);
    const list = [[pool[0], boss ? 4 : 1]];
    if (boss || Math.random() < 0.55) list.push([pool[1], boss ? 3 : 1]);
    if (boss || Math.random() < 0.08) list.push(['gem', boss ? 2 : 1]);
    const pos = (d.pos || e.pos).clone ? (d.pos || e.pos).clone() : new THREE.Vector3();
    pos.y += 0.4;
    dropAt(pos, list, boss ? 3.5 : 2);
  }
  offs.push(ctx.events?.on?.('enemyDied', onFoe));

  // ---- crafting
  const tabRecipes = (i) => {
    const list = RECIPES.filter(r => r.tab === TABS[i].id);
    const season = ctx.clock?.calendar?.season;
    if (season) for (const recipe of SEASONAL_RECIPES) if (recipe.tab === TABS[i].id && recipe.season === season) list.push(recipe);
    return list;
  };
  function owned(r) { return !!(r.give.gear && ctx.equipment?.has?.(r.give.gear)); }
  function blockedWhy(r) {
    if (r.season && r.season !== ctx.clock?.calendar?.season) return 'Available in ' + r.season;
    if (owned(r)) return 'Already have it';
    const g = ctx.game;
    if (r.give.heal && g && g.hearts >= g.maxHearts) return g.healthKind?.points ? 'Health already full' : 'Hearts already full';
    if (r.give.maxHeart && g && g.baseHearts >= g.mostHearts) return g.healthKind?.points ? 'Most health reached' : 'Max hearts reached';
    if (r.give.gear && !getWeapon(r.give.gear)) return 'Not available';
    return '';
  }
  function trayPos(owner) {
    if (owner?.world) { try { return owner.world(0, 1.25, 1.1).clone(); } catch (e) {} }
    const p = ctx.player?.pos; return p ? p.clone().setY(p.y + 1) : new THREE.Vector3();
  }
  function give(r, owner) {
    const G = r.give, p = ctx.player;
    if (G.bag) for (const k in G.bag) add(k, G.bag[k], null, true);
    // first gadget crafted: hand over a Trap Kit so it can be placed
    if (G.bag && Object.keys(G.bag).some((k) => k.startsWith('trap_')) && !ctx.equipment?.has?.('making_trap_kit') && getWeapon('making_trap_kit')) { try { ctx.equipment.give('making_trap_kit'); bench.msgExtra = ' + a Trap Kit to place it (Attack)'; } catch (e) {} }
    if (G.gear) { try { ctx.equipment?.give?.(gearHere(ctx.level, G.gear), null, { found: true }); } catch (e) { console.error(e); } }
    if (G.heal) { try { ctx.game?.heal?.(G.heal); } catch (e) {} if (p) fx(ctx, 'sparkle', p.pos.clone().setY(p.pos.y + 1.2), { count: 18, color: 0xff5f8f }); sfx(ctx, 'heal', p?.pos); }
    if (G.maxHeart) { const g = ctx.game; if (g) { g.addHeart(); g.heal(1); } sfx(ctx, 'oneup', p?.pos); }
    if (G.ammo) {
      const eq = ctx.equipment; let n = 0;
      for (const id of [...(eq?.list || []), eq?.back].filter(Boolean)) { const w = getWeapon(id); if (w && w.kind === 'ranged' && Number.isFinite(eq.ammo(id))) { eq.addAmmo(id, G.ammo); n++; } }
      if (!n && getWeapon('base_slingshot')) { eq?.give?.(gearHere(ctx.level, 'base_slingshot'), null, { found: true }); bench.msgExtra = ' (you had no ammo weapon: here is a Slingshot!)'; }
      sfx(ctx, 'reload', p?.pos);
    }
    if (G.spawn) {
      const reg = ctx.registry; const ids = (Array.isArray(G.spawn) ? G.spawn : [G.spawn]).map((id) => idFor(id, ctx.level)).filter((id) => reg?.getDef?.(id));
      const at = trayPos(owner), toP = p ? new THREE.Vector3(p.pos.x - at.x, 0, p.pos.z - at.z) : new THREE.Vector3(0, 0, 1);
      if (toP.lengthSq() > 1e-4) toP.normalize();
      for (let i = 0; i < (G.n || 1) && ids.length; i++) {
        const id = ids[Math.floor(Math.random() * ids.length)];
        const s = 2.2 + i * 0.4, side = (i - ((G.n || 1) - 1) / 2) * 1.2;
        try { ctx.spawn(id, { pos: [at.x, at.y, at.z], vel: [toP.x * s - toP.z * side, 5.5, toP.z * s + toP.x * side] }); } catch (e) { console.error('[satchel spawn]', e); }
      }
    }
  }
  function craft(r) {
    const owner = bench.owner, why = blockedWhy(r);
    if (why) { bench.msg = why; bench.msgOk = false; bench.msgT = 2.4; sfx(ctx, 'empty', owner?.pos); return false; }
    if (!can(r.cost)) {
      const miss = Object.entries(r.cost).filter(([k, n]) => count(k) < n).map(([k, n]) => `${n - count(k)} ${labelOf(k)}`).join(', ');
      bench.msg = 'Need ' + miss; bench.msgOk = false; bench.msgT = 2.4; sfx(ctx, 'empty', owner?.pos);
      try { owner?.shake?.(); } catch (e) {}
      return false;
    }
    spend(r.cost); bench.msgExtra = '';
    if (r.give.gear === 'making_wand') bench.msgExtra = ' Aim picks a piece, Attack builds';
    give(r, owner);
    bench.msg = `Made: ${r.label}!` + (bench.msgExtra || ''); bench.msgOk = true; bench.msgT = 2.6; bench.made++;
    const at = trayPos(owner);
    fx(ctx, 'sparkle', at, { count: 20, color: TABS.find((t) => t.id === r.tab)?.color ?? 0xffd23f }); fx(ctx, 'star', at, { count: 6 }); fx(ctx, 'dust', at, { count: 6 });
    sfx(ctx, 'clang', at, { pitch: 1.3 }); sfx(ctx, 'unlock', at, { pitch: 1.1, volume: 0.7 });
    try { owner?.hammer?.(); } catch (e) {}
    try { ctx.events?.emit('crafted', { id: r.id, recipe: r }); ctx.objectives?.report?.('craft', { tag: r.id, n: 1 }); } catch (e) {}
    return true;
  }
  function openBench(owner) {
    if (bench.open || bench.cool > 0 || S.disposed) return false;
    bench.open = true; bench.owner = owner; bench.msg = 'Pick a recipe and craft!'; bench.msgOk = true; bench.msgT = 0; bench.click = null;
    nav.open(); // keys held while opening (the E that opened it) must be released first
    try { ctx.events?.emit('dialogue', { open: true, kind: 'bench' }); } catch (e) {}
    sfx(ctx, 'door', owner?.pos, { pitch: 1.4, volume: 0.6 }); sfx(ctx, 'ui', owner?.pos, { pitch: 1.2 });
    return true;
  }
  function closeBench() {
    if (!bench.open) return;
    bench.open = false; bench.owner = null; bench.cool = 0.35; nav.close();
    try { ctx.events?.emit('dialogue', { open: false, kind: 'bench' }); } catch (e) {}
    sfx(ctx, 'ui', ctx.player?.pos, { pitch: 0.8 });
  }
  // per substep: only the number-key tab pick (a press edge); navigation runs once per render frame in benchFrame()
  function readKeys(inp) { return { digit: inp && Number.isInteger(inp.spellSel) ? inp.spellSel : -1 }; }
  function setTab(t) { if (t === bench.tab) return; bench.tab = t; bench.sel = 0; sfx(ctx, 'ui', bench.owner?.pos, { pitch: 1.3 }); }
  function benchFrame(dt) {
    if (!bench.open) return;
    const k = nav.update(dt), o = bench.owner;
    if (k.dx) setTab(navStep(bench.tab, k.dx, TABS.length, k.rx));
    if (k.tabPrev || k.tabNext) setTab(navStep(bench.tab, k.tabNext ? 1 : -1, TABS.length, false));
    if (k.pick >= 0 && k.pick < TABS.length) setTab(k.pick);
    if (k.dy) { const n = tabRecipes(bench.tab).length; const s2 = navStep(Math.min(bench.sel, n - 1), k.dy, n, k.ry); if (s2 !== bench.sel) { bench.sel = s2; sfx(ctx, 'ui', o?.pos, { pitch: 1.5, volume: 0.5 }); } }
    if (k.back) { closeBench(); return; }
    if (k.confirm) { const r = tabRecipes(bench.tab)[bench.sel]; if (r) craft(r); }
  }
  function benchStep(dt) {
    if (bench.cool > 0) bench.cool -= dt;
    if (bench.msgT > 0) bench.msgT -= dt;
    if (!bench.open) return;
    const p = ctx.player, o = bench.owner;
    if (!p || p.dead || !o || o.alive === false || p.pos.distanceTo(o.pos) > 6) { closeBench(); return; }
    const k = readKeys(ctx.input); lockInput(ctx.input);
    if (k.digit >= 0 && k.digit < TABS.length) setTab(k.digit);
    const c = bench.click; bench.click = null;
    if (c) {
      if (c.close) { closeBench(); return; }
      if (c.tab != null) setTab(c.tab);
      if (c.hover != null) { if (c.hover !== bench.sel) { bench.sel = c.hover; sfx(ctx, 'ui', o.pos, { pitch: 1.5, volume: 0.35 }); } }
      else if (c.craft != null) { bench.sel = c.craft; const r = tabRecipes(bench.tab)[bench.sel]; if (r) craft(r); }
    }
  }

  // ---- HUD state
  function hudState() {
    const mats = [];
    for (const id of MAT_IDS) mats.push({ id, label: MATERIALS[id].label, n: count(id), gain: gains[id]?.t > 0 ? gains[id].n : 0 });
    const traps = GADGETS.map((g) => ({ id: 'trap_' + g.id, label: g.label, n: count('trap_' + g.id), gain: gains['trap_' + g.id]?.t > 0 ? gains['trap_' + g.id].n : 0 })).filter((t) => t.n > 0);
    let panel = null;
    if (bench.open) {
      const list = tabRecipes(bench.tab);
      panel = {
        tab: bench.tab, sel: Math.min(bench.sel, list.length - 1), msg: bench.msgT > 0 || !bench.made ? bench.msg : '', msgOk: bench.msgOk,
        tabs: TABS.map((t, i) => ({ label: t.label, color: t.color, on: i === bench.tab, ready: tabRecipes(i).some((r) => can(r.cost) && !blockedWhy(r)) })),
        recipes: list.map((r) => ({ id: r.id, label: r.label, desc: r.desc, cost: Object.entries(r.cost).map(([k, n]) => ({ id: k, n, have: count(k) })), can: can(r.cost), why: blockedWhy(r), give: r.give })),
      };
    }
    return {
      mats, bricks: count('brick'), brickGain: gains.brick?.t > 0 ? gains.brick.n : 0, traps,
      bench: panel, near: !bench.open && nearT > 0 && !ctx.paused ? nearText : null,
      build: S.making.hud(), flash: flashT > 0 ? flashText : null, hint: hintT > 0,
    };
  }

  const S = {
    name: 'satchel', _gen: ctx.combat, disposed: false, get bag() { return B(); }, _offs: offs,
    count, can, add, spend, dropAt, onBreak, flash, craft, openBench, closeBench,
    get bench() { return bench; },
    get recipeCount() { return bench.open ? tabRecipes(bench.tab).length : 0; },
    benchNear(b) { nearText = 'Craft'; nearT = 0.25; },
    prompt(text) { nearText = String(text || ''); nearT = 0.25; },
    pickupFx(id, pos) {
      const c = MATERIALS[id]?.color ?? 0xffffff;
      fx(ctx, 'sparkle', pos, { count: MATERIALS[id]?.rare ? 14 : 6, color: c });
    },
    update(dt) {
      if (S.disposed) return;
      if (nearT > 0) nearT -= dt;
      if (flashT > 0) flashT -= dt;
      for (const k in gains) if (gains[k].t > 0) { gains[k].t -= dt; if (gains[k].t <= 0) gains[k].n = 0; }
      try { S.making.update(dt); } catch (e) { if (!S._merr) { S._merr = true; console.error('[making]', e); } }
    },
    frameUpdate(dt) {
      if (S.disposed) return;
      try { benchFrame(dt || 0); } catch (e) { console.error('[satchel bench]', e); }
      try { S.making.frame(dt || 0.016); } catch (e) {}
      try { ui.update(hudState(), S); } catch (e) { if (!S._uerr) { S._uerr = true; console.error('[satchel hud]', e); } }
    },
    dispose() {
      if (S.disposed) return; S.disposed = true;
      if (bench.open) closeBench();
      try { nav.dispose(); } catch (e) {}
      for (const off of offs) { try { off?.(); } catch (e) {} }
      try { S.making.dispose(); } catch (e) {}
      try { ui.hide(); } catch (e) {}
      if (ctx.satchel === S) ctx.satchel = null;
    },
  };
  S._pre = { name: 'satchelBench', update: (dt) => { if (!S.disposed) benchStep(dt); } };
  S.making = createMaking(ctx, S);
  ctx.rewind?.add({ name: 'satchel', roots: [own, gains, bench], get: () => [nearText, nearT, flashT, flashText, hintT], set: (v) => { [nearText, nearT, flashT, flashText, hintT] = v; } }); // checkpoint rewind (play/rewind.js)
  return S;
}
