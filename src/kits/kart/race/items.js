// W3-03 Kart race: the 24 items at run time (kart.md 4). Position-weighted rolls with distance-to-leader blending, the
// roulette, every item's behaviour, trailing shields, orbiting nuts, projectiles (track-space when a race track exists, world
// space otherwise, so items also work on any kart in any level), traps, zones (gum, ice), loose coins and status effects.
//   const items = new ItemSystem(race)
//   items.weightsFor(rec) -> {id: weight} ; items.roll(rec) -> id ; items.startRoulette(rec, fixedId?) ; items.give(rec, id)
//   items.press(rec, {back}) (use / stop the roulette) ; items.holdStart(rec) / holdEnd(rec, {back}) (trail as a shield)
//   items.update(dt) ; items.clearFor(rec) ; items.dispose()
//   race.hitRacer(rec, kind, src) is the single hit entry (shields, star, invulnerability are checked there).
import * as THREE from 'three';
import { clamp } from '../../../core/math.js';
import { ITEMS, ITEM_BY_ID, ITEM_BANDS, ITEM_SETS, ITEM_IDS, BOOST } from './data.js';

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();
const sfx = (ctx, n, o) => { try { ctx?.audio?.play?.(n, o || {}); } catch (e) {} };
const fx = (ctx, k, p, o) => { try { ctx?.particles?.burst?.(k, p.clone ? p.clone() : p, o || {}); } catch (e) {} };
const hexN = (c) => parseInt(String(c).replace('#', ''), 16) || 0xffffff;

// p12: place mapped onto a 12-racer field (1..12); band index: 1 -> A(0), 2-3 -> B(1), 4-6 -> C(2), 7-9 -> D(3), 10-12 -> E(4)
export function bandFor(place, n, gapSec = 0) {
  n = Math.max(1, n); const p12 = n <= 1 ? 1 : 1 + (place - 1) * (11 / (n - 1));
  let band = p12 <= 1.0001 ? 0 : p12 < 3.5 ? 1 + (p12 - 2) / 1.5 * 0.5 : p12 < 6.5 ? 2 + (p12 - 4) / 2.5 * 0.5 : p12 < 9.5 ? 3 + (p12 - 7) / 2.5 * 0.5 : 4;
  band = Math.min(band, 4);
  if (place > 1) band += clamp((gapSec - 2) / 6, -0.6, 1); // close to the leader: a better band; far behind: one band lower
  return clamp(band, 0, 4);
}
export function bandWeights(band, ids, flat = false) {
  const out = {}; const i0 = Math.floor(band), i1 = Math.min(4, i0 + 1), f = band - i0;
  for (const id of ids) { const row = ITEM_BANDS[id]; if (!row) continue; out[id] = flat ? 1 : row[i0] * (1 - f) + row[i1] * f; }
  return out;
}

export class ItemSystem {
  constructor(race) {
    this.race = race; this.ctx = race.ctx; this.objs = []; this.zones = []; this.coins = []; this.tax = null;
    this.rng = race.rng; this.root = this.ctx.root || this.ctx.scene || null; this.kit = this.ctx.kit || null;
  }
  get track() { return this.race.track; }
  allowed() {
    const R = this.race, set = ITEM_SETS[R.opts.items] || ITEM_SETS.all;
    let ids = set.ids;
    if (R.opts.items === 'custom' && Array.isArray(R.opts.itemList) && R.opts.itemList.length) ids = R.opts.itemList.filter((i) => ITEM_BY_ID[i]);
    return { ids, flat: !!set.flat || R.opts.items === 'custom' };
  }
  weightsFor(rec) {
    const R = this.race; const { ids, flat } = this.allowed();
    const n = Math.max(1, R.racers.length); const leader = R.order[0];
    const gap = leader && leader !== rec ? Math.max(0, (leader.prog - rec.prog) / Math.max(8, R.avgSpeed || 16)) : 0;
    const band = R.mode === 'balloon' || R.mode === 'coins' ? 2 : bandFor(rec.place || 1, n, gap);
    const w = bandWeights(band, ids, flat);
    const t = R.raceT || 0;
    const active = (id) => this.objs.some((o) => o.item === id) || R.racers.some((r) => r.fx[id === 'starburst' ? 'star' : id === 'tow_kite' ? 'tow' : '_'] > 0);
    if (t < 20 || this.tax) w.tax_collector = 0;
    if (t < 20 || this.objs.some((o) => o.type === 'gong')) w.wobble_gong = 0;
    if (R.cls?.noTax) w.tax_collector = 0;
    if (active('starburst')) w.starburst = 0;
    if (active('tow_kite')) w.tow_kite = 0;
    if (!R.track) { w.tow_kite = 0; w.tax_collector = 0; }
    if (R.mode === 'balloon' || R.mode === 'coins') { w.tow_kite = 0; w.tax_collector = 0; w.wobble_gong = 0; }
    if (rec.hitAt != null && t - rec.hitAt < 4 && w.coin_purse) { w.bubble_shield = (w.bubble_shield || 0) + w.coin_purse; w.coin_purse = 0; }
    return w;
  }
  roll(rec) {
    const w = this.weightsFor(rec); let sum = 0; for (const k in w) sum += w[k];
    if (sum <= 0) { const { ids } = this.allowed(); return ids.length ? ids[Math.floor(this.rng() * ids.length)] : null; }
    let r = this.rng() * sum; for (const k in w) { r -= w[k]; if (r <= 0) return k; }
    return Object.keys(w)[0];
  }
  startRoulette(rec, fixed = null) {
    if (rec.item || rec.roulette || rec.orbit > 0 || rec.trail) return false;
    const id = fixed && ITEM_BY_ID[fixed] ? fixed : this.roll(rec); if (!id) return false;
    rec.roulette = { t: rec.isPlayer ? 1.2 : 1.2, id, shown: ITEM_IDS[0], tick: 0 };
    return true;
  }
  give(rec, id) {
    const it = ITEM_BY_ID[id]; if (!it) return false;
    rec.roulette = null; rec.item = { id, uses: it.uses, t: it.timed || 0, got: this.race.raceT };
    if (id === 'bonk_trio') { rec.orbit = 3; rec.item = null; this._orbitMesh(rec); }
    this.race.emit('itemGot', rec, { item: id });
    return true;
  }
  // use button pressed: stop the roulette early, or use the held item
  press(rec, o = {}) {
    if (rec.roulette) { rec.roulette.t = Math.min(rec.roulette.t, 0.12); return; }
    if (rec.orbit > 0) { this._fireOrbit(rec, o.back); return; }
    if (rec.trail) return;
    if (rec.item) this.use(rec, o);
  }
  holdStart(rec) {
    const it = rec.item && ITEM_BY_ID[rec.item.id]; if (!it?.hold || rec.trail) return false;
    rec.trail = rec.item.id; rec.item = null; this._trailMesh(rec); return true;
  }
  holdEnd(rec, o = {}) {
    if (!rec.trail) return; const id = rec.trail; rec.trail = null; this._drop(rec.trailMesh); rec.trailMesh = null;
    this.use(rec, { ...o, id, fromTrail: true });
  }
  clearFor(rec) { rec.item = null; rec.roulette = null; rec.trail = null; this._drop(rec.trailMesh); rec.trailMesh = null; rec.orbit = 0; this._drop(rec.orbitMesh); rec.orbitMesh = null; }
  // ------------------------------------------------------------------ using items
  use(rec, o = {}) {
    const R = this.race, ctx = this.ctx, id = o.id || rec.item?.id; if (!id) return false;
    const h = rec.handle, back = !!o.back; if (!h) return false;
    const it = ITEM_BY_ID[id];
    const consume = () => { if (o.fromTrail) return; if (!rec.item) return; if (rec.item.id === 'golden_fizz') return; if (--rec.item.uses <= 0) rec.item = null; };
    const pos = h.pos;
    // Golden Fizz: unlimited squirts for 7 s, but one every 0.3 s, and only the first one counts as "item used" for rules
    let quiet = false;
    if (id === 'golden_fizz' && rec.goldenOn) { const t = R.raceT || 0; if (t - (rec.goldenLast ?? -9) < 0.3) return false; quiet = true; }
    if (id === 'golden_fizz') rec.goldenLast = R.raceT || 0;
    switch (id) {
      case 'fizz_bottle': case 'fizz_crate': case 'golden_fizz':
        h.boost(BOOST.fizz.k, BOOST.fizz.t, 'fizz'); sfx(ctx, 'whoosh', { pos, pitch: 1.4 }); fx(ctx, 'fire', this._behind(rec, 1.2), { count: 10 });
        if (id === 'golden_fizz' && rec.item && !rec.goldenOn) { rec.fx.golden = 7; rec.goldenOn = true; }
        R.breakWalls?.(rec);
        consume(); break;
      case 'bonk_nut': this._shoot(rec, 'nut', back, { bounces: 5, kind: 'spin', speedK: 1.6, life: 12 }); consume(); break;
      case 'seeker_wasp': if (back) this._shoot(rec, 'nut', true, { bounces: 2, kind: 'tumble', speedK: 1.2, life: 6, look: 'wasp' }); else this._wasp(rec); consume(); break;
      case 'wingding': this._wingding(rec); consume(); break;
      case 'tax_collector': this._taxLaunch(rec); consume(); break;
      case 'soap_bar': this._trap(rec, 'soap', back || o.fromTrail && !o.forward ? 'drop' : 'lob', 'spin'); consume(); break;
      case 'jack_box': this._trap(rec, 'jack', back || o.fromTrail && !o.forward ? 'drop' : 'lob', 'launch'); consume(); break;
      case 'pop_keg': this._keg(rec, back); consume(); break;
      case 'gum_glob': this._gum(rec, back); consume(); break;
      case 'bubble_shield': rec.fx.shield = 12; this._shieldMesh(rec); sfx(ctx, 'powerup', { pos, pitch: 1.5 }); consume(); break;
      case 'starburst': rec.fx.star = 7.5; h.boost(0.2, 7.5, 'star'); sfx(ctx, 'powerup', { pos, pitch: 1.1 }); fx(ctx, 'sparkle', pos, { count: 24, color: 0xffd23f }); consume(); break;
      case 'jumbo_juice': rec.fx.jumbo = 8; sfx(ctx, 'powerup', { pos, pitch: 0.6 }); fx(ctx, 'poof', pos, { count: 16 }); consume(); break;
      case 'wobble_gong': this._gong(rec); consume(); break;
      case 'tow_kite': if (R.track) { rec.fx.tow = 6; rec.towS = rec.s; sfx(ctx, 'whoosh', { pos, pitch: 0.8 }); } else h.boost(0.6, 2.5, 'tow'); consume(); break;
      case 'fog_horn': for (const r of R.racers) if (r !== rec && (r.place < rec.place || R.order.length <= 1)) r.fx.fog = 5; sfx(ctx, 'horn', { pos, pitch: 0.5 }); fx(ctx, 'smoke', pos, { count: 14 }); consume(); break;
      case 'coin_purse': R.addCoins(rec, 3); rec.fx.magnet = 6; sfx(ctx, 'coin', { pos }); fx(ctx, 'sparkle', pos, { count: 14, color: 0xffd23f }); consume(); break;
      case 'grapple_hook': this._grapple(rec); consume(); break;
      case 'magpie': this._magpie(rec); consume(); break;
      case 'pogo_spring': h.jump(11); rec.pogoT = 1.2; sfx(ctx, 'spring', { pos }); fx(ctx, 'ring', pos, { color: 0x38d6a0, size: 2 }); consume(); break;
      case 'honk_blast': this._honk(rec); consume(); break;
      case 'ice_tray': this._ice(rec); consume(); break;
      default: return false;
    }
    rec.itemsUsed = (rec.itemsUsed || 0) + 1;
    if (!quiet) R.emit('itemUsed', rec, { item: id, label: it?.label });
    return true;
  }
  // ------------------------------------------------------------------ helpers
  _fwd(rec, out = _a) { const y = rec.handle.yaw; return out.set(Math.sin(y), 0, Math.cos(y)); }
  _behind(rec, d, out = new THREE.Vector3()) { this._fwd(rec, _b); return out.copy(rec.handle.pos).addScaledVector(_b, -d).setY(rec.handle.pos.y + 0.5); }
  _groundY(x, z, yFrom) { try { const g = this.ctx.world?.groundAt?.(x, z, yFrom + 3, 12); const y = g && (g.y ?? g.height ?? (typeof g === 'number' ? g : null)); if (Number.isFinite(y)) return y; } catch (e) {} return null; }
  _add(mesh) { if (mesh && this.root) this.root.add(mesh); return mesh; }
  _drop(mesh) { if (!mesh) return; mesh.parent?.remove(mesh); mesh.traverse?.((o) => { if (o.isMesh && !o.geometry?.userData?.shared) o.geometry?.dispose?.(); }); }
  _mesh(look) {
    const k = this.kit; if (!k) return null; const g = k.group();
    switch (look) {
      case 'nut': { const s = k.sphere(0.36, 0xb0703a); s.position.y = -0.36; g.add(s); const cap = k.sphere(0.3, 0x6e4426); cap.scale.set(1.1, 0.5, 1.1); cap.position.y = 0.05; g.add(cap); const st = k.cyl(0.04, 0.05, 0.16, 0x4a2e18, 6); st.position.y = 0.25; g.add(st); break; }
      case 'wasp': { const bd = k.sphere(0.28, 0xffb000); bd.scale.set(0.8, 0.8, 1.5); bd.position.y = -0.22; g.add(bd); for (const z of [-0.12, 0.12]) { const b = k.cyl(0.24, 0.24, 0.08, 0x1c1c1c, 12); b.rotation.x = Math.PI / 2; b.position.set(0, 0, z); g.add(b); } for (const s of [-1, 1]) { const w = k.roundedBox(0.5, 0.03, 0.26, 0.03, 0xe6f7ff, { transparent: true, opacity: 0.7 }); w.position.set(s * 0.3, 0.2, 0); w.name = 'wing'; g.add(w); } const st = k.cone(0.07, 0.2, 0x1c1c1c, 6); st.rotation.x = -Math.PI / 2; st.position.set(0, 0, -0.42); g.add(st); break; }
      case 'pig': { const bd = k.sphere(0.9, 0xff9ac8); bd.scale.set(1, 0.85, 1.2); bd.position.y = -0.8; g.add(bd); const sn = k.cyl(0.32, 0.32, 0.22, 0xff7ab8, 14); sn.rotation.x = Math.PI / 2; sn.position.set(0, -0.05, 1.05); g.add(sn); for (const s of [-1, 1]) { const ear = k.cone(0.2, 0.35, 0xff7ab8, 8); ear.position.set(s * 0.45, 0.55, 0.4); g.add(ear); const wg = k.roundedBox(0.9, 0.06, 0.5, 0.05, 0xffffff); wg.position.set(s * 1.1, 0.2, -0.1); wg.rotation.z = s * 0.4; wg.name = 'wing'; g.add(wg); const eye = k.sphere(0.08, 0x1c2238); eye.position.set(s * 0.3, 0.2, 0.85); g.add(eye); } const slot = k.box(0.5, 0.06, 0.12, 0x5a2a40); slot.position.y = 0.72; g.add(slot); const coin = k.cyl(0.25, 0.25, 0.06, 0xffd23f, 16); coin.rotation.z = Math.PI / 2; coin.position.y = 0.75; g.add(coin); break; }
      case 'soap': { const s = k.roundedBox(1.0, 0.32, 0.6, 0.14, 0xa8f0ff, { emissive: 0x2a8aa8, emissiveIntensity: 0.15 }); g.add(s); for (let i = 0; i < 4; i++) { const b = k.sphere(0.09 + i * 0.02, 0xffffff, { transparent: true, opacity: 0.75 }); b.position.set(-0.3 + i * 0.2, 0.3, (i % 2) * 0.2 - 0.1); g.add(b); } break; }
      case 'jack': { const sp = k.group(); sp.name = 'spin'; sp.position.y = 0.9; const c = k.roundedBox(1, 1, 1, 0.16, 0xff5a8a, { emissive: 0xff5a8a, emissiveIntensity: 0.3, transparent: true, opacity: 0.85 }); c.position.y = -0.5; sp.add(c); const q = ['010', '000', '110', '100', '111']; for (const ry of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) { const f = k.group(); f.rotation.y = ry; q.forEach((row, r) => [...row].forEach((ch, cc) => { if (ch !== '1') return; const px = k.box(0.14, 0.14, 0.05, 0xffffff); px.position.set((cc - 1) * 0.15, 0.3 - r * 0.15 - 0.07, 0.52); f.add(px); })); sp.add(f); } g.add(sp); break; }
      case 'keg': { const b = k.cyl(0.42, 0.42, 0.9, 0xff4d3d, 14); b.position.y = -0.45; g.add(b); for (const y of [-0.3, 0.25]) { const h = k.cyl(0.44, 0.44, 0.08, 0x2a2e3a, 14); h.position.y = y; g.add(h); } const fu = k.cyl(0.03, 0.03, 0.3, 0x2a2e3a, 6); fu.position.y = 0.45; g.add(fu); const sp = k.sphere(0.08, 0xffd23f, { emissive: 0xffa000, emissiveIntensity: 1 }); sp.position.y = 0.72; sp.name = 'spark'; g.add(sp); break; }
      case 'wing': { const sh = new THREE.Shape(); sh.moveTo(-0.6, 0); sh.quadraticCurveTo(0, 0.55, 0.6, 0); sh.lineTo(0.45, -0.05); sh.quadraticCurveTo(0, 0.32, -0.45, -0.05); sh.closePath(); const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.08, bevelEnabled: false }); geo.rotateX(-Math.PI / 2); const m = k.mesh(geo, 0xff6a3d); g.add(m); break; }
      case 'gum': { const d = k.cyl(2.5, 2.6, 0.06, 0xff8ad8, 24, { transparent: true, opacity: 0.85 }); g.add(k.shadowless(d)); for (let i = 0; i < 6; i++) { const b = k.sphere(0.25 + (i % 3) * 0.1, 0xff6ac8); b.scale.y = 0.4; const a = i * 1.1; b.position.set(Math.cos(a) * 1.4, 0, Math.sin(a) * 1.4); g.add(b); } break; }
      case 'coin': { const c = k.cyl(0.32, 0.32, 0.08, 0xffd23f, 16, { emissive: 0xb08000, emissiveIntensity: 0.4 }); c.rotation.x = Math.PI / 2; c.position.y = 0.4; c.name = 'spin'; g.add(c); break; }
      case 'shield': { const s = k.sphere(1.5, 0x7fe8ff, { transparent: true, opacity: 0.28, emissive: 0x2ab8ff, emissiveIntensity: 0.4 }); s.position.y = -0.4; g.add(k.shadowless(s)); break; }
      case 'bird': { const bd = k.sphere(0.3, 0x2a3044); bd.scale.set(0.8, 0.8, 1.3); g.add(bd); const bel = k.sphere(0.2, 0xffffff); bel.position.set(0, 0.05, 0.12); g.add(bel); const bk = k.cone(0.08, 0.25, 0xffc61a, 6); bk.rotation.x = Math.PI / 2; bk.position.set(0, 0.32, 0.4); g.add(bk); for (const s of [-1, 1]) { const w = k.roundedBox(0.6, 0.04, 0.28, 0.03, 0x1c2030); w.position.set(s * 0.4, 0.35, 0); w.name = 'wing'; g.add(w); } break; }
      default: { const s = k.sphere(0.3, 0xffffff); g.add(s); }
    }
    return g;
  }
  // ------------------------------------------------------------------ projectiles
  _shoot(rec, type, back, o) {
    const R = this.race, T = this.track, h = rec.handle; const top = Math.max(16, R.baseTop);
    const look = o.look || type; const mesh = this._add(this._mesh(look));
    const ob = { type: 'proj', item: look === 'wasp' ? 'seeker_wasp' : 'bonk_nut', look, owner: rec, kind: o.kind, life: o.life, bounces: o.bounces, mesh, safe: 0.35, r: 0.9 };
    if (T && rec.s != null) { ob.track = true; ob.s = rec.s + (back ? -2.2 : 2.2); ob.u = rec.u || 0; ob.vs = back ? -top * 0.9 : top * o.speedK; ob.vu = 0; }
    else { this._fwd(rec, _a); ob.pos = h.pos.clone().addScaledVector(_a, back ? -2 : 2).setY(h.pos.y + 0.5); ob.vel = _a.clone().multiplyScalar(back ? -top * 0.9 : top * o.speedK); }
    this.objs.push(ob); sfx(this.ctx, 'throw', { pos: h.pos }); return ob;
  }
  _wasp(rec) {
    const R = this.race; const tgt = R.racerAhead(rec);
    const ob = this._shoot(rec, 'nut', false, { bounces: 99, kind: 'tumble', speedK: 2.0, life: 15, look: 'wasp' });
    ob.item = 'seeker_wasp'; ob.home = tgt || null; ob.homing = true; sfx(this.ctx, 'buzz', { pos: rec.handle.pos });
  }
  _wingding(rec) {
    const h = rec.handle; this._fwd(rec, _a); const mesh = this._add(this._mesh('wing'));
    this.objs.push({ type: 'boomer', item: 'wingding', owner: rec, kind: 'spin', mesh, pos: h.pos.clone().setY(h.pos.y + 0.8), dir: _a.clone(), out: 0, back: false, life: 5, safe: 0.4, r: 1.1, hitSet: new Set() });
    sfx(this.ctx, 'whoosh', { pos: h.pos, pitch: 1.6 });
  }
  _trap(rec, look, how, kind) {
    const R = this.race, T = this.track, h = rec.handle; const mesh = this._add(this._mesh(look));
    const ob = { type: 'trap', item: look === 'soap' ? 'soap_bar' : 'jack_box', look, owner: rec, kind, mesh, life: 60, safe: how === 'drop' ? 0.8 : 0.2, r: look === 'jack' ? 1.1 : 0.9 };
    if (how === 'lob') { ob.flight = 0.55; ob.from = h.pos.clone().setY(h.pos.y + 0.8); }
    if (T && rec.s != null) { ob.track = true; ob.s = rec.s + (how === 'drop' ? -2.6 : 12); ob.u = rec.u || 0; T.world(ob.s, ob.u, _c); ob.pos = _c.clone(); }
    else { this._fwd(rec, _a); ob.pos = h.pos.clone().addScaledVector(_a, how === 'drop' ? -2.6 : 12); const y = this._groundY(ob.pos.x, ob.pos.z, h.pos.y); if (y != null) ob.pos.y = y; }
    this.objs.push(ob); sfx(this.ctx, how === 'drop' ? 'drop' : 'throw', { pos: h.pos });
  }
  _keg(rec, back) {
    const h = rec.handle; const mesh = this._add(this._mesh('keg')); const T = this.track;
    const ob = { type: 'keg', item: 'pop_keg', owner: rec, mesh, fuse: 2.5, life: 3, safe: 0.6, r: 1.2 };
    if (T && rec.s != null) { ob.track = true; ob.s = rec.s + (back ? -3 : 24); ob.u = rec.u || 0; T.world(ob.s, ob.u, _c); ob.pos = _c.clone(); }
    else { this._fwd(rec, _a); ob.pos = h.pos.clone().addScaledVector(_a, back ? -3 : 24); const y = this._groundY(ob.pos.x, ob.pos.z, h.pos.y); if (y != null) ob.pos.y = y; }
    if (!back) { ob.flight = 0.9; ob.from = h.pos.clone().setY(h.pos.y + 1); }
    this.objs.push(ob); sfx(this.ctx, 'throw', { pos: h.pos, pitch: 0.7 });
  }
  _gum(rec, back) {
    const T = this.track, h = rec.handle; let p;
    if (T && rec.s != null) p = T.world(rec.s + (back ? -3 : 12), rec.u || 0, new THREE.Vector3());
    else { this._fwd(rec, _a); p = h.pos.clone().addScaledVector(_a, back ? -3 : 12); const y = this._groundY(p.x, p.z, h.pos.y); if (y != null) p.y = y; }
    const mesh = this._add(this._mesh('gum')); if (mesh) mesh.position.copy(p).setY(p.y + 0.03);
    this.zones.push({ type: 'gum', pos: p, r: 2.6, t: 20, mesh, owner: rec }); sfx(this.ctx, 'splat', { pos: p });
  }
  _ice(rec) {
    const T = this.track; const h = rec.handle; const k = this.kit;
    if (!T || rec.s == null) { this.zones.push({ type: 'ice', pos: h.pos.clone(), r: 6, t: 15, owner: rec }); return; }
    const s1 = rec.s, s0 = s1 - 30; let mesh = null;
    if (k) { // translucent ice ribbon over the road
      const n = 16, pos = [], idx = []; const p = new THREE.Vector3();
      for (let i = 0; i <= n; i++) { const s = s0 + (i / n) * 30, hw = T.halfWidth(s); for (const u of [-hw, hw]) { T.world(s, u, p); pos.push(p.x, p.y + 0.06, p.z); } if (i < n) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
      mesh = new THREE.Mesh(geo, k.mat(0xbfefff, { transparent: true, opacity: 0.55, emissive: 0x4aa8d8, emissiveIntensity: 0.25, side: THREE.DoubleSide })); mesh.receiveShadow = true; this._add(mesh);
    }
    this.zones.push({ type: 'ice', s0, s1, t: 15, mesh, owner: rec }); sfx(this.ctx, 'freeze', { pos: h.pos }); fx(this.ctx, 'snowpuff', h.pos, { count: 16 });
  }
  _gong(rec) {
    const R = this.race; let n = 0;
    for (const r of R.racers) {
      if (r === rec || r.finished || !(r.place < rec.place)) continue;
      if (R.hitRacer(r, 'wobble', rec, { item: 'wobble_gong', unblockable: true })) n++;
      const held = r.item?.id || r.trail; if (held) { this.clearFor(r); this._dropBox(r, held); }
    }
    this.objs.push({ type: 'gong', item: 'wobble_gong', life: 1.5, owner: rec });
    sfx(this.ctx, 'gong', { pos: rec.handle.pos }); try { this.ctx.camera?.shake?.(0.15, 300); } catch (e) {}
    return n;
  }
  // a held item knocked onto the road: a little crate anyone can grab
  _dropBox(r, id) {
    const p = r.handle.pos.clone(); const mesh = this._add(this._mesh('jack')); if (mesh) { mesh.scale.setScalar(0.6); mesh.position.copy(p); }
    this.objs.push({ type: 'loot', item: id, mesh, pos: p, life: 20, safe: 0.8, owner: r, r: 1.3 });
  }
  _grapple(rec) {
    const R = this.race, h = rec.handle; this._fwd(rec, _a); let best = null, bd = 30;
    for (const r of R.racers) { if (r === rec || r.finished || !r.handle) continue; _b.subVectors(r.handle.pos, h.pos); const d = _b.length(); if (d > bd || d < 1) continue; const cos = (_b.x * _a.x + _b.z * _a.z) / d; if (cos < Math.cos(20 * Math.PI / 180)) continue; best = r; bd = d; }
    this.objs.push({ type: 'rope', item: 'grapple_hook', owner: rec, target: best, life: best ? 0.7 : 0.35, mesh: this._ropeMesh() });
    if (best) { h.boost(BOOST.grapple.k, BOOST.grapple.t, 'grapple'); best.handle.setSpeed(best.handle.speed * 0.95); sfx(this.ctx, 'zip', { pos: h.pos }); }
    else sfx(this.ctx, 'whiff', { pos: h.pos });
  }
  _ropeMesh() { const k = this.kit; if (!k) return null; const m = k.cyl(0.04, 0.04, 1, 0x6f86ff, 6); m.geometry.translate(0, -0.5, 0); m.geometry.rotateX(Math.PI / 2); const g = k.group(m); return this._add(g); }
  _magpie(rec) {
    const R = this.race; let best = null, bd = 60;
    for (const r of R.racers) { if (r === rec || r.finished || !r.handle || !(r.place < rec.place || R.racers.length <= 2)) continue; const d = r.handle.pos.distanceTo(rec.handle.pos); if (d < bd) { bd = d; best = r; } }
    const mesh = this._add(this._mesh('bird'));
    this.objs.push({ type: 'bird', item: 'magpie', owner: rec, target: best, mesh, t: 0, life: 1.6, pos: rec.handle.pos.clone().setY(rec.handle.pos.y + 2), done: false });
    sfx(this.ctx, 'caw', { pos: rec.handle.pos });
  }
  _honk(rec) {
    const R = this.race, p = rec.handle.pos; let n = 0;
    for (const o of this.objs) { if (o.dead || !o.pos && !o.track || o.type === 'rope' || o.type === 'gong' || o.type === 'loot') continue; const op = this._objPos(o, _a); if (op.distanceTo(p) < 8) { o.dead = true; fx(this.ctx, 'poof', op, { count: 8 }); n++; } }
    if (this.tax && this.tax.pos.distanceTo(p) < 12) { this.tax.dead = true; fx(this.ctx, 'poof', this.tax.pos, { count: 20 }); this.tax = null; }
    for (const r of R.racers) if (r !== rec && r.handle && r.handle.pos.distanceTo(p) < 8) R.hitRacer(r, 'spin', rec, { item: 'honk_blast' });
    fx(this.ctx, 'ring', p.clone().setY(p.y + 0.5), { color: 0xff4f9a, size: 8, life: 0.5 }); fx(this.ctx, 'ring', p.clone().setY(p.y + 1), { color: 0xffffff, size: 6 });
    sfx(this.ctx, 'horn', { pos: p, pitch: 0.7 }); try { this.ctx.camera?.shake?.(0.12, 200); } catch (e) {}
    return n;
  }
  _taxLaunch(rec) {
    const R = this.race; if (!R.track) return;
    const mesh = this._add(this._mesh('pig'));
    this.tax = { item: 'tax_collector', owner: rec, s: rec.s, mesh, pos: rec.handle.pos.clone().setY(rec.handle.pos.y + 6), hover: 0, state: 'cruise', target: null, life: 30 };
    sfx(this.ctx, 'oink', { pos: rec.handle.pos }); R.flashAll?.('TAX COLLECTOR!', 'warn');
  }
  _orbitMesh(rec) {
    const k = this.kit; if (!k) return; this._drop(rec.orbitMesh); const g = k.group();
    for (let i = 0; i < 3; i++) { const n = this._mesh('nut'); n.name = 'n' + i; n.scale.setScalar(0.8); g.add(n); }
    rec.orbitMesh = this._add(g);
  }
  _trailMesh(rec) { this._drop(rec.trailMesh); const id = rec.trail; const look = { bonk_nut: 'nut', seeker_wasp: 'wasp', soap_bar: 'soap', jack_box: 'jack', pop_keg: 'keg' }[id] || 'nut'; rec.trailMesh = this._add(this._mesh(look)); if (rec.trailMesh && look === 'jack') rec.trailMesh.scale.setScalar(0.55); }
  _shieldMesh(rec) { this._drop(rec.shieldMesh); rec.shieldMesh = this._add(this._mesh('shield')); }
  _fireOrbit(rec, back) {
    rec.orbit--; this._shoot(rec, 'nut', back, { bounces: 5, kind: 'spin', speedK: 1.6, life: 12 });
    if (rec.orbitMesh) { const n = rec.orbitMesh.getObjectByName('n' + rec.orbit); if (n) n.visible = false; }
    if (rec.orbit <= 0) { this._drop(rec.orbitMesh); rec.orbitMesh = null; }
    this.race.emit('itemUsed', rec, { item: 'bonk_trio', label: 'Bonk Trio' });
  }
  _objPos(o, out) { if (o.track && this.track && o.type !== 'trap' && o.type !== 'keg') return this.track.world(o.s, o.u, out).setY(this.track.world(o.s, o.u, out).y + 0.5); return out.copy(o.pos || _c.set(0, -999, 0)); }
  // coins spilled on the road (re-collectable)
  spillCoins(rec, n) {
    const p = rec.handle?.pos; if (!p || n <= 0) return;
    for (let i = 0; i < n; i++) {
      const a = this.rng() * Math.PI * 2, d = 1.5 + this.rng() * 2.5; const q = p.clone().add(_a.set(Math.cos(a) * d, 0, Math.sin(a) * d));
      const y = this._groundY(q.x, q.z, p.y); if (y != null) q.y = y; else q.y = p.y;
      const mesh = this._add(this._mesh('coin')); if (mesh) mesh.position.copy(q);
      this.coins.push({ pos: q, mesh, t: 8, safe: 0.6, from: rec, arc: 0.4, start: p.clone() });
    }
  }
  // ------------------------------------------------------------------ update
  update(dt) {
    const R = this.race, T = this.track, ctx = this.ctx; const time = ctx.time || 0;
    // roulettes, timed items, trails, orbits, shields
    for (const r of R.racers) {
      if (r.roulette) { const ro = r.roulette; ro.t -= dt; ro.tick -= dt; if (ro.tick <= 0) { ro.tick = 0.07; ro.shown = ITEM_IDS[Math.floor(this.rng() * ITEM_IDS.length)]; if (r.isPlayer) sfx(ctx, 'tick', { pitch: 1.6, volume: 0.3 }); } if (ro.t <= 0) { this.give(r, ro.id); if (r.isPlayer) sfx(ctx, 'powerup', { pitch: 1.3 }); } }
      if (r.goldenOn && !(r.fx.golden > 0)) { r.goldenOn = false; if (r.item?.id === 'golden_fizz') r.item = null; }
      const h = r.handle; if (!h) continue;
      if (r.trailMesh) { this._behind(r, 1.7, _c); r.trailMesh.position.copy(_c); r.trailMesh.rotation.y = h.yaw; }
      if (r.orbitMesh) { r.orbitMesh.position.copy(h.pos).setY(h.pos.y + 0.7); r.orbitMesh.children.forEach((n, i) => { const a = time * 4 + (i / 3) * Math.PI * 2; n.position.set(Math.cos(a) * 1.6, 0.36, Math.sin(a) * 1.6); }); }
      if (r.shieldMesh) { if (!(r.fx.shield > 0)) { this._drop(r.shieldMesh); r.shieldMesh = null; } else { r.shieldMesh.position.copy(h.pos).setY(h.pos.y + 0.9 + 0.4); const s = 1 + Math.sin(time * 6) * 0.04; r.shieldMesh.scale.setScalar(s); } }
    }
    // tax collector
    if (this.tax) this._stepTax(dt);
    // objects
    for (const o of this.objs) {
      if (o.dead) continue;
      o.life -= dt; if (o.safe > 0) o.safe -= dt; if (o.life <= 0 && o.type !== 'keg') { o.dead = true; if (o.mesh && o.type !== 'gong') fx(ctx, 'poof', this._objPos(o, _a), { count: 6 }); continue; }
      switch (o.type) {
        case 'proj': this._stepProj(o, dt); break;
        case 'boomer': this._stepBoomer(o, dt); break;
        case 'trap': case 'loot': this._stepTrap(o, dt); break;
        case 'keg': this._stepKeg(o, dt); break;
        case 'rope': this._stepRope(o, dt); break;
        case 'bird': this._stepBird(o, dt); break;
      }
    }
    for (let i = this.objs.length - 1; i >= 0; i--) if (this.objs[i].dead) { this._drop(this.objs[i].mesh); this.objs.splice(i, 1); }
    // zones
    for (const z of this.zones) {
      z.t -= dt;
      if (z.mesh && z.t < 1) { z.mesh.traverse((m) => { if (m.material) { m.material = m.material; } }); z.mesh.scale.setScalar(Math.max(0.05, z.t)); }
      for (const r of R.racers) {
        const h = r.handle; if (!h || r.fx.star > 0 || r.fx.jumbo > 0) continue;
        if (z.type === 'gum') { if (h.pos.distanceTo(z.pos) < z.r && Math.abs(h.pos.y - z.pos.y) < 2) r.gumT = 0.25; }
        else if (z.type === 'ice') { if (z.s0 != null ? (r.s != null && R.track && R.track.delta(z.s0, r.s) >= 0 && R.track.delta(r.s, z.s1) >= 0 && Math.abs(r.u) < R.track.halfWidth(r.s) + 1) : h.pos.distanceTo(z.pos) < z.r) r.iceT = 0.25; }
      }
    }
    for (let i = this.zones.length - 1; i >= 0; i--) if (this.zones[i].t <= 0) { this._drop(this.zones[i].mesh); this.zones.splice(i, 1); }
    // loose coins
    for (const c of this.coins) {
      c.t -= dt; if (c.safe > 0) c.safe -= dt;
      if (c.arc > 0) { c.arc -= dt; }
      if (c.mesh) { c.mesh.position.copy(c.pos); const sp = c.mesh.getObjectByName('spin'); if (sp) sp.rotation.z = time * 5; c.mesh.visible = c.t > 2 || Math.floor(time * 8) % 2 === 0; }
      for (const r of R.racers) {
        const h = r.handle; if (!h || r.finished) continue; if (c.safe > 0 && r === c.from) continue;
        const rad = r.fx.magnet > 0 ? 6 : 1.6; const d = h.pos.distanceTo(c.pos);
        if (r.fx.magnet > 0 && d < rad && d > 1.2) c.pos.lerp(_a.copy(h.pos), Math.min(1, dt * 8));
        if (d < 1.6) { c.t = 0; R.addCoins(r, 1); if (r.isPlayer) sfx(ctx, 'coin', { pos: c.pos }); break; }
      }
    }
    for (let i = this.coins.length - 1; i >= 0; i--) if (this.coins[i].t <= 0) { this._drop(this.coins[i].mesh); this.coins.splice(i, 1); }
  }
  // kart vs object contact; returns the racer hit or null
  _touch(o, p, r0) {
    const R = this.race;
    for (const r of R.racers) {
      const h = r.handle; if (!h || r.finished && R.mode !== 'balloon') continue; if (r.out) continue;
      if (r === o.owner && o.safe > 0) continue;
      const rad = (r0 ?? o.r ?? 1) + (r.fx.jumbo > 0 ? 1.2 : 0.6);
      const dx = h.pos.x - p.x, dz = h.pos.z - p.z, dy = h.pos.y + 0.5 - p.y;
      if (dx * dx + dz * dz < rad * rad && Math.abs(dy) < 2) return r;
    }
    return null;
  }
  _stepProj(o, dt) {
    const T = this.track, R = this.race;
    let slow = 1; for (const z of this.zones) if (z.type === 'gum') { const p = this._objPos(o, _b); if (p.distanceTo(z.pos) < z.r) slow = 0.5; }
    if (o.track && T) {
      if (o.homing && o.home && !o.home.finished && o.home.s != null) {
        const ds = T.delta(o.s, o.home.s); // steer along the track toward the target, then straight in
        if (Math.abs(ds) < 7) { o.u += (o.home.u - o.u) * Math.min(1, dt * 6); o.vs = Math.sign(ds || 1) * Math.max(Math.abs(o.vs), (o.home.handle?.speed || 10) + 10); }
        else o.u += (T.lineU(o.s) - o.u) * Math.min(1, dt * 2);
      }
      o.s += o.vs * dt * slow; o.u += o.vu * dt;
      const hw = T.halfWidth(o.s) - 0.4;
      if (!T.closed && (o.s < 0 || o.s > T.L)) { o.dead = true; return; }
      if (Math.abs(o.u) > hw && !o.homing) { o.u = Math.sign(o.u) * hw; o.vu = -o.vu; if (--o.bounces < 0) { o.dead = true; return; } }
      // a little zig so straight shots bounce between the walls like a puck
      if (!o.homing && o.vu === 0) o.vu = (this.rng() - 0.5) * 6;
      T.world(o.s, o.u, _a); _a.y += 0.5;
      if (o.mesh) { o.mesh.position.copy(_a); o.mesh.rotation.y = T.heading(o.s) + (o.vs < 0 ? Math.PI : 0); if (o.look === 'nut') o.mesh.rotation.x += dt * 12; const w = o.mesh.children.filter((c) => c.name === 'wing'); for (const x of w) x.rotation.z = Math.sin(this.ctx.time * 60) * 0.5; }
      o.pos = _a.clone();
    } else {
      o.pos.addScaledVector(o.vel, dt * slow);
      const gy = this._groundY(o.pos.x, o.pos.z, o.pos.y); if (gy != null) o.pos.y = gy + 0.5;
      // walls: reflect
      try { const hit = this.ctx.world?.sweepSphere?.(o.pos, _b.copy(o.vel).normalize(), o.vel.length() * dt + 0.3, 0.3); if (hit && hit.normal) { const n = hit.normal; const d = o.vel.dot(n); o.vel.addScaledVector(n, -2 * d); o.vel.y = 0; if (--o.bounces < 0) { o.dead = true; return; } } } catch (e) {}
      if (o.mesh) { o.mesh.position.copy(o.pos); o.mesh.rotation.x += dt * 12; }
    }
    const r = this._touch(o, o.pos); if (r) { o.dead = true; R.hitRacer(r, o.kind, o.owner, { item: o.item, at: o.pos }); fx(this.ctx, 'star', o.pos, { count: 6 }); }
    // projectiles collide with traps (both gone)
    for (const t of this.objs) if (!t.dead && (t.type === 'trap' || t.type === 'keg') && t.pos && t.pos.distanceTo(o.pos) < 1.3 && !t.flight) { t.dead = true; o.dead = true; fx(this.ctx, 'poof', t.pos, { count: 8 }); if (t.type === 'keg') this._explode(t); break; }
  }
  _stepBoomer(o, dt) {
    const sp = 26, owner = o.owner.handle; o.t = (o.t || 0) + dt;
    if (!o.back) { o.pos.addScaledVector(o.dir, sp * dt); o.out += sp * dt; if (o.out > 25) { o.back = true; o.hitSet.clear(); } }
    else if (owner) { _a.copy(owner.pos).setY(owner.pos.y + 0.8).sub(o.pos); const d = _a.length(); if (d < 1.5) { o.dead = true; return; } o.pos.addScaledVector(_a.normalize(), (sp + 6) * dt); }
    if (o.mesh) { o.mesh.position.copy(o.pos); o.mesh.rotation.y += dt * 18; }
    const r = this._touch(o, o.pos); if (r && r !== o.owner && !o.hitSet.has(r)) { o.hitSet.add(r); this.race.hitRacer(r, 'spin', o.owner, { item: 'wingding', at: o.pos }); }
  }
  _stepTrap(o, dt) {
    if (o.flight > 0) { // lob arc
      o.flight -= dt; const k = 1 - Math.max(0, o.flight) / 0.55;
      if (o.mesh) { o.mesh.position.lerpVectors(o.from, o.pos, k); o.mesh.position.y += Math.sin(k * Math.PI) * 3; }
      return;
    }
    if (o.mesh) { o.mesh.position.copy(o.pos); const sp = o.mesh.getObjectByName('spin'); if (sp) { sp.rotation.y -= dt * 1.6; sp.position.y = 0.9 + Math.sin(this.ctx.time * 2.4) * 0.12; } }
    const r = this._touch(o, _a.copy(o.pos).setY(o.pos.y + 0.5)); if (!r) return;
    if (o.type === 'loot') { if (!r.item && !r.roulette && !r.trail) { this.give(r, o.item); o.dead = true; sfx(this.ctx, 'pickup', { pos: o.pos }); } return; }
    o.dead = true;
    if (r.fx.jumbo > 0) { fx(this.ctx, 'debris', o.pos, { count: 8 }); sfx(this.ctx, 'crunch', { pos: o.pos }); return; }
    if (r.pogoT > 0 && r.handle.airborne) return;
    if (o.kind === 'launch') { if (this.race.hitRacer(r, 'launch', o.owner, { item: o.item, at: o.pos })) sfx(this.ctx, 'spring', { pos: o.pos }); }
    else this.race.hitRacer(r, o.kind, o.owner, { item: o.item, at: o.pos });
  }
  _stepKeg(o, dt) {
    if (o.flight > 0) { o.flight -= dt; const k = 1 - Math.max(0, o.flight) / 0.9; if (o.mesh) { o.mesh.position.lerpVectors(o.from, o.pos, k); o.mesh.position.y += Math.sin(k * Math.PI) * 6; o.mesh.rotation.x += dt * 6; } return; }
    o.fuse -= dt; if (o.mesh) { o.mesh.position.copy(o.pos).setY(o.pos.y + 0.9); const sp = o.mesh.getObjectByName('spark'); if (sp) sp.visible = Math.floor(this.ctx.time * (o.fuse < 1 ? 16 : 6)) % 2 === 0; o.mesh.scale.setScalar(1 + (o.fuse < 0.6 ? (0.6 - o.fuse) * 0.6 : 0)); }
    const touch = o.safe <= 0 && this._touch(o, _a.copy(o.pos).setY(o.pos.y + 0.6));
    if (o.fuse <= 0 || touch) { o.dead = true; this._explode(o); }
  }
  _explode(o) {
    const p = o.pos, R = this.race;
    fx(this.ctx, 'fire', p, { count: 26, size: 2 }); fx(this.ctx, 'smoke', p, { count: 14 }); fx(this.ctx, 'ring', p.clone().setY(p.y + 0.4), { color: 0xffa040, size: 6 });
    sfx(this.ctx, 'boom', { pos: p }); try { this.ctx.camera?.shake?.(0.25, 300); } catch (e) {}
    for (const r of R.racers) { const h = r.handle; if (!h) continue; const d = h.pos.distanceTo(p); if (d < 3) R.hitRacer(r, 'tumble', o.owner, { item: 'pop_keg', at: p }); else if (d < 6) R.hitRacer(r, 'spin', o.owner, { item: 'pop_keg', at: p }); }
    for (const t of this.objs) if (!t.dead && t !== o && (t.type === 'trap' || t.type === 'keg') && t.pos && t.pos.distanceTo(p) < 6) { t.dead = true; if (t.type === 'keg') this._explode(t); }
  }
  _stepRope(o, dt) {
    const a = o.owner.handle?.pos; if (!a || !o.mesh) return;
    const b = o.target?.handle?.pos || _b.copy(a).addScaledVector(this._fwd(o.owner, _c), 12 * (1 - o.life / 0.35));
    o.mesh.position.copy(a).setY(a.y + 0.9); _c.copy(b).setY(b.y + 0.8); const d = Math.max(0.1, o.mesh.position.distanceTo(_c));
    o.mesh.lookAt(_c); o.mesh.scale.set(1, 1, d);
  }
  _stepBird(o, dt) {
    o.t += dt; const a = o.owner.handle?.pos, tgt = o.target?.handle?.pos;
    if (o.mesh) { const w = o.mesh.children.filter((c) => c.name === 'wing'); for (const x of w) x.rotation.z = Math.sin(this.ctx.time * 30) * 0.7 * Math.sign(x.position.x); }
    if (!o.done) {
      const goal = tgt || (a ? _a.copy(a).addScaledVector(this._fwd(o.owner, _b), 20) : o.pos);
      o.pos.lerp(_c.copy(goal).setY(goal.y + 1.8), Math.min(1, dt * 6));
      if (o.pos.distanceTo(_c) < 1.2 || o.t > 0.9) {
        o.done = true; const t = o.target;
        if (t) {
          const stolen = t.item?.id || t.trail;
          if (stolen) { this.clearFor(t); if (!o.owner.item && !o.owner.roulette) this.give(o.owner, stolen); }
          else { const n = Math.min(2, t.coins || 0); this.race.addCoins(t, -n); this.race.addCoins(o.owner, n); }
          this.race.emit('itemStolen', o.owner, { from: t.name, item: stolen || 'coins' });
          sfx(this.ctx, 'caw', { pos: o.pos, pitch: 1.3 }); fx(this.ctx, 'sparkle', o.pos, { count: 8 });
        }
      }
    } else if (a) o.pos.lerp(_c.copy(a).setY(a.y + 2.5), Math.min(1, dt * 5));
    if (o.mesh) { o.mesh.position.copy(o.pos); if (a) o.mesh.lookAt(tgt && !o.done ? tgt : a); }
  }
  _stepTax(dt) {
    const X = this.tax, R = this.race, T = this.track; X.life -= dt;
    if (X.dead || X.life <= 0 || !T) { this._drop(X.mesh); this.tax = null; return; }
    const leader = R.order.find((r) => !r.finished && !r.out);
    if (!leader) { X.dead = true; return; }
    if (X.state === 'cruise') {
      const ds = T.delta(X.s, leader.s ?? X.s) + (leader.lapIdx - (X.lap ?? leader.lapIdx)) * 0;
      X.s += clamp(ds, -999, 999) > 0 ? Math.min(ds, R.baseTop * 2.6 * dt) : R.baseTop * 2.6 * dt;
      T.world(X.s, T.lineU(X.s), _a); _a.y += 7;
      X.pos.lerp(_a, Math.min(1, dt * 4));
      if (leader.handle && X.pos.distanceTo(_b.copy(leader.handle.pos).setY(leader.handle.pos.y + 7)) < 6) { X.state = 'hover'; X.hover = 3; R.emit('taxIncoming', leader, {}); if (leader.isPlayer) R.flashPlayer?.('THE TAX COLLECTOR IS HERE!', 'warn'); sfx(this.ctx, 'oink', { pos: X.pos, pitch: 0.8 }); }
    } else if (X.state === 'hover') {
      X.hover -= dt; const lh = leader.handle;
      if (lh) X.pos.lerp(_a.copy(lh.pos).setY(lh.pos.y + 5 + Math.sin(this.ctx.time * 5) * 0.3), Math.min(1, dt * 6));
      if (X.hover <= 0) {
        X.state = 'slam'; const v = leader; // whoever leads at this moment
        if (v.handle && !(v.handle.airborne && v.pogoT > 0) && !v.handle.airborne) {
          if (this.race.hitRacer(v, 'tumble', X.owner, { item: 'tax_collector', at: X.pos })) { const n = v.coins || 0; this.race.addCoins(v, -n); this.spillCoins(v, n); try { this.ctx.hitstop?.(0.15); } catch (e) {} }
        }
        fx(this.ctx, 'ring', X.pos.clone().setY(X.pos.y - 5), { color: 0xff7ab8, size: 6 }); fx(this.ctx, 'star', X.pos, { count: 10 }); sfx(this.ctx, 'boom', { pos: X.pos, pitch: 1.3 });
        X.life = Math.min(X.life, 0.8);
      }
    } else { X.pos.y += dt * 12; }
    if (X.mesh) { X.mesh.position.copy(X.pos); X.mesh.rotation.y = T.heading(X.s); const w = X.mesh.children.filter((c) => c.name === 'wing'); for (const x of w) x.rotation.z = Math.sign(x.position.x) * (0.4 + Math.sin(this.ctx.time * 18) * 0.4); }
  }
  dispose() {
    for (const o of this.objs) this._drop(o.mesh); for (const z of this.zones) this._drop(z.mesh); for (const c of this.coins) this._drop(c.mesh);
    if (this.tax) this._drop(this.tax.mesh);
    for (const r of this.race.racers) { this._drop(r.trailMesh); this._drop(r.orbitMesh); this._drop(r.shieldMesh); r.trailMesh = r.orbitMesh = r.shieldMesh = null; }
    this.objs = []; this.zones = []; this.coins = []; this.tax = null;
  }
}
export { ITEMS };
