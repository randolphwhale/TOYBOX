// W3-22 vendors (stream W3-npc): vendor stalls sell for coins (ctx.game.coins, GameState).
// makeStall({id, franchise, label, title, stock, keeper, keeperName, keeperLines}) -> part def (category 'contraptions').
// Props: title, stock (text: "gear_realm_short_sword:30, spell_realm_fireball:25, heart:5, key:10, mana:8, auto, auto"; an
//   entry is <give>:<price>[x<qty>], or clothes:hat:cap:20 and clothes:outfit:<id>:50 for something to wear; give = gear_<weapon> | spell_<spell> | heart | key | mana | any part id (spawned in front of
//   the stall, e.g. a mount); 'auto' fills a slot with a gear / spell of the stall's franchise), style (franchise palette),
//   keeper (townsfolk part id spawned behind the counter, '' = none). Up to 4 slots show on the buy card.
// Action near the stall (or "Show me!" with its keeper) opens the buy card (hub.shop, ui/hud/shop.js):
//   A/D or W/S choose, 1-4 pick, E / LMB buy, Space / Shift close. Per-level economy: nothing persists.
// give 'rpg:<item id>' sells an item for the bag (systems/items/items.js; price defaults to its value) in any level, into ctx.bag or the RPG
//   kit's bag (ctx.kits.rpg.addItem); 'auto' slots pick consumables when the RPG kit is on; every price is multiplied by
//   ctx.kits.rpg.priceMul() (Haggler skills). Without the RPG kit an rpg: entry is skipped.
import { itemInfo } from './items/items.js';
import { matchesSchedule } from './calendar.js';
import * as THREE from 'three';
import { step as navStep } from '../ui/hud/menunav.js';
import { Entity } from '../play/Entity.js';
import { box } from '../collision/shapes.js';
import { fkit } from '../franchises/_shared/fkit.js';
import { getWeapon, getSpell } from './api.js';
import { SPELL_PART } from './spells.js';
import { npcHub } from './npc.js';
import { garmentOf } from '../play/player/ladwear.js';
import { FRANCHISE_IDS } from '../core/constants.js';

const hex = (c) => '#' + ((+c >>> 0) & 0xffffff).toString(16).padStart(6, '0');
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const PRICES = { heart: 5, key: 10, mana: 6 };

// parse + resolve the stock list for a stall entity
export function resolveStock(ctx, stockStr, franchise, seed = 'x') {
  const out = []; const reg = ctx.registry;
  const entries = String(stockStr || '').split(/[,;\n]+/).map((s) => s.trim()).filter(Boolean);
  let autoPool = null, ai = 0;
  for (const [slot, entry] of entries.entries()) {
    const [e, window] = entry.split('@', 2).map(s => s.trim());
    if (window && !matchesSchedule(window, ctx.clock, ctx.weather?.kind, ctx.save)) continue;
    if (out.length >= 4) break;
    let [give, rest] = e.split(':').map((x) => x.trim());
    if (give === 'rpg') { const m = /^rpg:([^:]+)(?::(.*))?$/.exec(e.replace(/\s+/g, '')); give = 'rpg:' + (m?.[1] || ''); rest = m?.[2] || ''; }
    if (give === 'clothes') { const m = /^clothes:(\w+:[\w-]+)(?::(.*))?$/.exec(e.replace(/\s+/g, '')); give = 'clothes:' + (m?.[1] || ''); rest = m?.[2] || ''; }
    if (give === 'auto' && ctx.kits?.rpg?.shopAuto && out.length >= 2) give = ctx.kits.rpg.shopAuto(seed + ':' + out.length, out.map((o) => o.give));
    if (give === 'auto') {
      if (!autoPool) {
        let defs = []; try { defs = (reg?.query?.({ franchise: franchise || 'meadow' }) || []).filter((d) => !d.hidden && (d.category === 'gear' || d.category === 'spells') && /^(gear|spell)_/.test(d.id)); } catch (er) {}
        autoPool = defs.map((d) => d.id).sort((a, b) => (hash(a + seed) % 997) - (hash(b + seed) % 997));
      }
      while (ai < autoPool.length && out.some((o) => o.give === autoPool[ai])) ai++;
      if (ai >= autoPool.length) continue;
      give = autoPool[ai++]; rest = rest || '';
    }
    let price = NaN, qty = Infinity;
    if (rest) { const m = /^(\d+)\s*(?:x\s*(\d+))?$/i.exec(rest); if (m) { price = +m[1]; if (m[2]) qty = +m[2]; } }
    const it = describeGive(ctx, give); if (!it) continue;
    if (!Number.isFinite(price)) price = it.price;
    const balance=ctx.level?.ext?.balance;
    const mul=(+ctx.kits?.rpg?.priceMul?.()||1)*(balance?.price??1);
    if(Number.isFinite(qty)&&qty>0)qty=Math.max(1,Math.round(qty*(balance?.stock??1)));
    out.push({ ...it, slot, window, give, price: Math.max(0, Math.round(price * mul)), qty, sold: 0 });
  }
  return out;
}
export function describeGive(ctx, give) {
  if (!give) return null;
  if (give === 'heart') return { kind: 'heart', label: 'Heart', blurb: ctx.game?.healthKind?.points ? `Heals ${ctx.game.healthText()}` : 'Heals one heart', color: 0xff5a7a, glyph: '♥', price: PRICES.heart };
  if (give === 'key') return { kind: 'key', label: 'Key', blurb: 'Opens a locked door', color: 0xffc61a, glyph: '⚿', price: PRICES.key };
  if (give === 'mana') return { kind: 'mana', label: 'Mana Tonic', blurb: 'Refills your mana', color: 0x4d8dff, glyph: '✦', price: PRICES.mana };
  if (/^rpg:/.test(give)) {
    const id = give.slice(4), info = ctx.kits?.rpg ? ctx.kits.rpg.itemInfo?.(id) : itemInfo(id); if (!info) return null;
    return { kind: 'rpg', label: info.label, blurb: (ctx.bag ? ctx.bag.does(id).text : info.desc) || 'Goes in your bag', color: info.color ?? 0xffb84d, glyph: info.glyph || '✚', price: Math.max(1, Math.round(info.value || 8)) };
  }
  if (/^clothes:/.test(give)) {
    const W = ctx.wardrobe, [, slot, id] = give.split(':'), o = slot === 'outfit' ? W?.rec.outfits?.[id] : garmentOf(slot, id); if (!o) return null;
    return { kind: 'clothes', label: o.name && slot === 'outfit' ? o.name : o.label, blurb: slot === 'outfit' ? 'A whole outfit' : 'To wear', color: 0xff8a3d, glyph: '★', price: slot === 'outfit' ? 40 : 15 };
  }
  const def = ctx.registry?.getDef?.(give);
  if (/^gear_/.test(give)) {
    const w = getWeapon(give.slice(5)); if (!w && !def) return null;
    return { kind: 'gear', label: w?.label || def?.label || give, blurb: w ? `${w.kind === 'ranged' ? 'Ranged' : w.kind === 'tool' ? 'Tool' : 'Melee'}${w.slot === 'back' ? ' (back)' : ''}` : 'Gear', color: frColor(w?.franchise || def?.franchise), glyph: w?.kind === 'ranged' ? '➹' : w?.kind === 'tool' ? '⚙' : '⚔', price: w?.kind === 'tool' ? 20 : 25, franchise: w?.franchise || def?.franchise };
  }
  if (/^spell_/.test(give)) {
    const s = getSpell(give.replace(SPELL_PART, '')); if (!s && !def) return null;
    return { kind: 'spell', label: s?.label || def?.label || give, blurb: `Spell card · ${s?.mana ?? '?'} mana`, color: s?.color ?? 0x9b6bff, glyph: s?.glyph || '✶', price: 20, franchise: s?.franchise || def?.franchise };
  }
  if (!def) return null;
  return { kind: 'part', label: def.label || give, blurb: def.category === 'mounts' ? 'A trusty ride' : 'Delivered right here', color: frColor(def.franchise), glyph: '★', price: def.category === 'mounts' || def.category === 'vehicles' ? 40 : 15, franchise: def.franchise };
}
const FR_COL = { meadow: 0x6cd24a, star: 0x39e6ff, realm: 0x6b3fa0, tide: 0x1fa6a8, gulch: 0xb5482a, gloom: 0x8a5cf6, fern: 0x2f8f3a, volt: 0xff2fa8, champ: 0xffc61a };
const frColor = (f) => FR_COL[f] ?? 0x4d8dff;

// give the item to the hero; returns '' on success or a reason string
export function grant(ctx, stall, it) {
  const g = ctx.game;
  switch (it.kind) {
    case 'heart': if (g.hearts >= g.maxHearts) return g.healthKind?.points ? 'Your health is already full!' : "You're already full of hearts!"; g.heal(1); return '';
    case 'key': g.addKey(); return '';
    case 'mana': { const S = ctx.spells; if (!S || !(S.maxMana > 0)) return 'You have no spells yet!'; if (S.mana >= S.maxMana - 0.5) return 'Your mana is already full!'; if (typeof S.addMana === 'function') S.addMana(S.maxMana); else S.mana = S.maxMana; return ''; }
    case 'clothes': { const W = ctx.wardrobe, key = it.give.slice(8); if (!W) return 'Out of stock'; if (W.owns(key)) return 'You already have this!'; W.give(key, { wear: true }); return ''; }
    case 'gear': return ctx.equipment?.give?.(it.give.slice(5), null, { found: true }) ? '' : "Can't carry that right now";
    case 'spell': return ctx.spells?.add?.(it.give.replace(SPELL_PART, '')) ? '' : 'Your spell deck is full!';
    case 'rpg': return (ctx.kits?.rpg ? ctx.kits.rpg.addItem?.(it.give.slice(4), 1) : ctx.bag?.add(it.give.slice(4), 1, { quiet: true })) ? '' : 'Your bag is full of those!';
    default: {
      const p = stall.world(0, 0, 2.4);
      const e = ctx.spawn?.(it.give, { pos: [p.x, p.y + 0.2, p.z], yawRad: stall.yaw });
      if (!e) return 'Out of stock';
      try { ctx.particles?.burst('poof', p, { count: 12 }); } catch (er) {}
      return '';
    }
  }
}

// ------------------------------------------------------------------ stall entity
const _a = new THREE.Vector3();
export class VendorStall extends Entity {
  constructor(part, ctx, spec) {
    super(part, ctx);
    const P = part.props || {};
    this.spec = spec; this.isStall = true;
    this.franchise = (FRANCHISE_IDS.includes(P.style) ? P.style : null) || spec.franchise || 'meadow';
    this.title = String(P.title || spec.title || spec.label || 'Vendor');
    this.stockStr = P.stock ?? spec.stock ?? 'heart, key, auto, auto';
    this.opening = String(P.opening || '').trim();
    this.variable = this.stockStr.includes('@');
    this.daily = !!P.restock;
    this.sold = {};
    this.items = null; this.talkRange = 2.7; this.bubbleY = 3.1; this.t = 0; this.bubble = null; this.bubbleT = 0;
    this.prompt = 'Shop'; this.hub = npcHub(ctx); this.hub.add(this);
    this.color = frColor(this.franchise);
    const kid = P.keeper ?? spec.keeper ?? '';
    if (kid && ctx.registry?.getDef?.(kid)) {
      const p = this.world(0, 0, -0.5);
      try {
        this.keeper = ctx.spawn(kid, { pos: [p.x, p.y, p.z], yawRad: this.yaw, props: { wander: 0, name: P.keeperName || spec.keeperName || '', lines: spec.keeperLines || `Welcome to ${this.title}! Coins only, no haggling.`, bark: spec.keeperBark || 'Bargains! Shiny bargains!', flee: true } });
        if (this.keeper) { this.keeper.stallRef = this; if (!P.keeperName && !spec.keeperName) this.keeper.displayName = this.keeper.displayName; }
      } catch (e) { console.error('[stall keeper]', e); }
    }
  }
  world(lx, ly, lz) { const c = Math.cos(this.yaw), s = Math.sin(this.yaw); return new THREE.Vector3(this.pos.x + lx * c + lz * s, this.pos.y + ly, this.pos.z - lx * s + lz * c); }
  get stock() {
    const ctx = this.ctx, cal = ctx.clock?.calendar;
    const slots = this.daily && cal && ctx.save?.active ? ctx.save.data.vars : this.sold;
    const key = '@stall/' + (ctx.gameInfo?.levelId || ctx.level?.name || '') + '/' + this.part.id + '/';
    if (this.daily && cal && (slots[key] == null || cal.serviceDay > slots[key])) {
      slots[key] = cal.serviceDay;
      for (const k of Object.keys(slots)) if (k !== key && k.startsWith(key)) delete slots[k];
      this.items = null;
    }
    if (!this.items || this.variable) {
      this.items = resolveStock(ctx, this.stockStr, this.franchise, this.part.id || this.part.type);
      for (const it of this.items) {
        it.sold = slots[key + it.slot] || 0;
        if (this.daily && cal && Number.isFinite(it.qty)) it.blurb += ' · Restocks ' + String(cal.reset).padStart(2, '0') + ':00';
      }
    }
    return this.items;
  }
  isOpen() { return !this.opening || matchesSchedule(this.opening, this.ctx.clock, this.ctx.weather?.kind, this.ctx.save); }
  interact() { this.openShop(); }
  openShop(by = null) {
    const ctx = this.ctx, hub = this.hub, self = this;
    if (!this.isOpen()) {
      const text = 'Open ' + this.opening;
      this.say(text, 3); ctx.game?.toast?.(text); return;
    }
    const items = this.stock;
    if (!items.length) { this.say('Sold out! Come back another day.'); return; }
    const S = { stall: this, title: this.title, franchise: this.franchise, color: this.color, items, sel: 0, msg: '', msgT: 0, flash: null, click: null, keeper: by || this.keeper || null };
    try { ctx.audio?.play('switch', { pitch: 1.4, volume: 0.6 }); } catch (e) {}
    hub.openPanel({
      kind: 'shop', owner: this,
      step(dt, k) {
        if (S.msgT > 0) S.msgT -= dt;
        const n = items.length;
        // V1-12: one row of slots: W/S and A/D both move (per render frame via MenuNav; a held repeat stops at the ends)
        const d = k.dx || k.dy || 0;
        if (d) { const s2 = navStep(S.sel, d, n, k.rep); if (s2 !== S.sel) { S.sel = s2; snd('ui', 1.2); } }
        if (S.hover != null) { if (S.hover >= 0 && S.hover < n && S.hover !== S.sel) { S.sel = S.hover; snd('ui', 1.2); } S.hover = null; }
        let buy = -1;
        if (k.digit >= 0 && k.digit < n) { S.sel = k.digit; buy = k.digit; }
        else if (k.act) buy = S.sel;
        if (S.click != null) { if (S.click === -1) { S.click = null; hub.closePanel(); return; } buy = S.click; S.sel = S.click; S.click = null; }
        if (buy >= 0) self.buy(buy);
        if (k.close) hub.closePanel();
      },
      onClose() { if (S.keeper && S.keeper.alive !== false) S.keeper.say?.(S.bought ? 'Pleasure doing business!' : 'Come back soon!', 2.2); },
    });
    hub.shop = S; // after openPanel: re-opening over an open shop closes the old one first (which clears hub.shop)
    const snd = (n, p) => { try { ctx.audio?.play(n, { pitch: p, volume: 0.5 }); } catch (e) {} };
  }
  buy(i) {
    const ctx = this.ctx, S = this.hub.shop, it = S?.items?.[i]; if (S?.stall !== this || !it) return false;
    const msg = (m, ok) => { S.msg = m; S.msgT = 2.2; S.flash = { i, ok, t: ctx.time }; };
    const current = this.stock.find(row => row.slot === it.slot);
    if (!this.isOpen() || !current || current.give !== it.give || current.price !== it.price) {
      msg('The stock changed. Open the shop again.', false); return false;
    }
    it.sold = current.sold;
    if (it.sold >= it.qty) { msg('Sold out!', false); ctx.audio?.play('empty'); return false; }
    if (!ctx.game?.canAfford?.(it.price)) { msg(`You need ${it.price} coin${it.price === 1 ? '' : 's'}`, false); ctx.audio?.play('empty'); return false; }
    const why = grant(ctx, this, it);
    if (why) { msg(why, false); ctx.audio?.play('empty'); return false; }
    ctx.game.spendCoins(it.price, String(it.give).startsWith('clothes:') ? 'owned' : null); it.sold++; S.bought = true;
    const slots = this.daily && ctx.clock?.calendar && ctx.save?.active ? ctx.save.data.vars : this.sold;
    slots['@stall/' + (ctx.gameInfo?.levelId || ctx.level?.name || '') + '/' + this.part.id + '/' + it.slot] = it.sold;
    msg(`Bought ${it.label}!`, true); ctx.inside?.fire(this, 'bought');
    try { ctx.audio?.play('coin', { pitch: 0.8 }); ctx.audio?.play('unlock', { volume: 0.6 }); const p = ctx.player?.pos; if (p) ctx.particles?.burst('sparkle', _a.set(p.x, p.y + 1.2, p.z), { count: 16, color: it.color }); } catch (e) {}
    try { ctx.events?.emit('purchase', { give: it.give, price: it.price, coins: ctx.game.coins }); } catch (e) {}
    S.keeper?.emote?.('smile', 1.2);
    return true;
  }
  say(text, t = 2.5) { this.bubble = text; this.bubbleT = t; }
  update(dt) {
    this.t += dt; this.hub.tick(dt);
    if (this.bubbleT > 0) { this.bubbleT -= dt; if (this.bubbleT <= 0) this.bubble = null; }
    const spin = this.object3D.userData.refs?.emblem; if (spin) spin.rotation.y += dt * 1.5;
  }
  dispose() { try { this.hub.remove(this); } catch (e) {} }
}

// ------------------------------------------------------------------ stall mesh (bottom-centre, front +Z; counter at z 0.2..0.9)
const GEO = new Map();
function G(key, make) { let g = GEO.get(key); if (!g) { g = make(); g.userData.shared = true; GEO.set(key, g); } return g; }
export function stallMesh(kit, franchise) {
  const F = fkit(kit, franchise || 'meadow'), pal = F.pal;
  const root = new THREE.Group(); const refs = {};
  const add = (m, x, y, z) => { m.position.set(x, y, z); root.add(m); return m; };
  const wood = pal.wood ?? pal.trim, awn = pal.accent, awn2 = pal.light;
  // counter
  add(kit.roundedBox(3, 1.0, 0.7, 0.06, kit.mat(wood)), 0, 0, 0.55);
  add(F.trim(3.1, 0.1, 0.8, 'dark'), 0, 1.0, 0.55);
  add(kit.box(2.8, 0.5, 0.04, kit.mat(pal.dark)), 0, 0.3, 0.92);
  // posts
  for (const x of [-1.45, 1.45]) for (const z of [-0.95, 0.9]) add(kit.mesh(G('post', () => { const g = new THREE.CylinderGeometry(0.07, 0.07, 2.7, 8); g.translate(0, 1.35, 0); return g; }), kit.mat(pal.dark)), x, 0, z);
  // back wall + shelves
  add(kit.box(3, 2.2, 0.08, kit.mat(wood)), 0, 0, -1.0);
  add(kit.box(2.8, 0.06, 0.3, kit.mat(pal.dark)), 0, 1.5, -0.85);
  // striped awning
  const stripe = G('stripe', () => { const g = new THREE.BoxGeometry(0.375, 0.06, 2.4); g.translate(0, 0, 0); return g; });
  for (let i = 0; i < 8; i++) { const m = kit.mesh(stripe, kit.mat(i % 2 ? awn2 : awn)); m.position.set(-1.3125 + i * 0.375, 2.85, 0); m.rotation.x = -0.28; root.add(m); }
  const scal = G('scal', () => { const g = new THREE.CylinderGeometry(0.185, 0.185, 0.06, 12, 1, false, 0, Math.PI); g.rotateX(Math.PI / 2); g.rotateZ(Math.PI); return g; });
  for (let i = 0; i < 8; i++) { const m = kit.mesh(scal, kit.mat(i % 2 ? awn2 : awn)); m.position.set(-1.3125 + i * 0.375, 2.55, 1.18); root.add(m); }
  // emblem: a spinning spark over the awning
  const em = new THREE.Group(); em.position.set(0, 3.35, 0.4); root.add(em); refs.emblem = em;
  const sparkG = G('spark', () => new THREE.OctahedronGeometry(0.26, 0));
  const sp = new THREE.Mesh(sparkG, kit.mat(0xffd23f, { emissive: 0xffb000, emissiveIntensity: 0.6 })); sp.scale.set(0.8, 1.2, 0.8); em.add(sp);
  const ring = new THREE.Mesh(G('ring', () => new THREE.TorusGeometry(0.36, 0.04, 6, 20)), kit.mat(pal.accent)); em.add(ring);
  // wares on the counter and shelf
  const potG = G('pot', () => new THREE.SphereGeometry(0.11, 10, 8));
  const cols = [pal.glow, pal.accent, 0xff5a7a, 0x4d8dff, 0xffd23f];
  for (let i = 0; i < 5; i++) { const m = new THREE.Mesh(potG, kit.mat(cols[i % cols.length])); m.position.set(-1.0 + i * 0.5, 1.21, 0.55 + ((i % 2) - 0.5) * 0.2); m.castShadow = true; root.add(m); }
  const crateG = G('crate', () => { const g = new THREE.BoxGeometry(0.28, 0.24, 0.24); g.translate(0, 0.12, 0); return g; });
  for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(crateG, kit.mat(i % 2 ? pal.accent : pal.base)); m.position.set(-1.05 + i * 0.7, 1.56, -0.85); m.castShadow = true; root.add(m); }
  root.userData.refs = refs;
  return root;
}

export function makeStall(spec) {
  const fr = spec.franchise || 'meadow';
  return {
    id: spec.id, category: 'contraptions', inside: { when: ['bought'] }, label: spec.label, franchise: fr, tier: spec.tier ?? 0,
    tags: ['shop', 'vendor', 'store', 'coins', 'stall', 'buy', ...(spec.tags || [])],
    description: spec.description || `${spec.label}: press Action at the counter to buy gear, spells, hearts and keys with coins.`,
    size: [3.2, 3.6, 2.4], scaleMode: 'none',
    props: {
      title: { type: 'text', label: 'Shop name', default: spec.title || spec.label },
      opening: { type:'text', label:'Opening hours', default:'', tip:'Leave blank for always open. Try 08:00-18:00, winter weekend or dusk | night.' },
      restock: { type:'bool', label:'Restock every day', default:false, tip:'In Calendar levels, limited items return at the Home reset hour. Sales persist across visits in a saved game.' },
      stock: { type: 'text', tip:'Separate items with commas. Add @ and a condition after the price, such as heart:4x2@winter, mana:3@night, key:9@flag:fair_open. Something to wear: clothes:hat:cap:20, or a whole outfit: clothes:outfit:outfit1:50', label: 'Stock (give:price, … or auto)', default: spec.stock || 'heart, key, auto, auto' },
      style: { type: 'select', label: 'Style', default: fr, options: FRANCHISE_IDS.map((f) => ({ value: f, label: f[0].toUpperCase() + f.slice(1) })) },
      keeper: { type: 'text', label: 'Shopkeeper (townsfolk id)', default: spec.keeper || '' },
    },
    buildMesh: (part, kit) => stallMesh(kit, FRANCHISE_IDS.includes(part?.props?.style) ? part.props.style : fr),
    colliders: () => [box(3, 1.1, 0.7, [0, 0, 0.55]), box(3, 2.2, 0.1, [0, 0, -1.0])],
    create: (part, ctx) => new VendorStall(part, ctx, spec),
  };
}
export { hex as shopHex };
