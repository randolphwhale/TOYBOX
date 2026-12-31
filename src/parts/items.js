import {pickupFields} from '../systems/tuning.js';
import { featureProps } from '../core/features.js';
import { whoPlays } from '../game/Areas.js';
import { standingLad } from '../play/player/ladStand.js';
// Stream D owns. Items: start marker, goal star, coins, keys, checkpoint, heart, item box.
import * as THREE from 'three';
import { box, sensorCyl } from '../collision/shapes.js';
import { Entity } from '../play/Entity.js';
import { Collectible, toWorld, playerTouches, burst, sound, P } from '../gfx/partkit.js';
import { COLORS } from '../core/constants.js';
import { insideOf } from './insideRules.js';
import { idFor } from '../systems/pieceEra.js';
import extra from './items_extra.js';
import { spinProxy, bindInstance } from '../gfx/instancing.js';

const _w = new THREE.Vector3(), _cp = new THREE.Vector3();
const spinWrap = (kit, obj, y = 0) => { const s = kit.group(obj); s.name = 'spin'; s.position.y = y; return kit.group(s); };

function keyMesh(kit) {
  const g = kit.group(); const c = 0xffc61a;
  const ring = kit.mesh(new THREE.TorusGeometry(0.2, 0.07, 10, 24), c, { emissive: 0x442800 }); ring.position.y = 0.62; g.add(ring);
  g.add(kit.at(kit.mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.5, 10), c, { emissive: 0x442800 }), 0, 0.2, 0));
  g.add(kit.at(kit.box(0.18, 0.08, 0.08, c, { emissive: 0x442800 }), 0.1, 0.0, 0));
  g.add(kit.at(kit.box(0.14, 0.08, 0.08, c, { emissive: 0x442800 }), 0.08, 0.14, 0));
  g.add(kit.at(kit.sphere(0.07, 0x4d8dff), 0, 0.55, 0.02));
  g.children.forEach((m) => { m.position.y += 0.0; });
  return g;
}

function boxMesh(kit, used = false) {
  const g = kit.group(); const body = kit.group(); body.name = 'body'; g.add(body);
  if (used) { body.add(kit.roundedBox(1, 1, 1, 0.08, 0xa07850)); body.add(kit.at(kit.roundedBox(1.02, 0.14, 1.02, 0.04, 0x8a6440), 0, 0.43, 0)); return g; }
  const c = 0x9b6bff; body.add(kit.roundedBox(1, 1, 1, 0.1, c, { emissive: 0x1a0a40 }));
  body.add(kit.at(kit.box(1.03, 1.03, 0.2, 0xffd23f), 0, -0.015, 0)); body.add(kit.at(kit.box(0.2, 1.03, 1.03, 0xffd23f), 0, -0.015, 0));
  const bow = kit.group(); bow.position.y = 1.0;
  bow.add(kit.at(kit.blob(0.16, 0xffd23f, undefined, 1.4, 0.7, 0.8), -0.16, 0, 0, 0, 0, 0.4));
  bow.add(kit.at(kit.blob(0.16, 0xffd23f, undefined, 1.4, 0.7, 0.8), 0.16, 0, 0, 0, 0, -0.4));
  bow.add(kit.sphere(0.09, 0xffb000)); body.add(bow);
  for (const [x, z, ry] of [[0.3, 0.505, 0], [-0.3, 0.505, 0], [0.505, 0.3, Math.PI / 2], [0.505, -0.3, Math.PI / 2], [-0.3, -0.505, Math.PI], [0.3, -0.505, Math.PI], [-0.505, 0.3, -Math.PI / 2], [-0.505, -0.3, -Math.PI / 2]]) {
    const st = kit.star(0.13, 0.03, 0xffffff, { emissive: 0x333333 }); st.position.set(x, 0.65, z); st.rotation.y = ry; body.add(st);
  }
  return g;
}

// ---------- entities ----------
// V1-11: coins, keys and hearts render as GPU instances (gfx/instancing.js spinProxy): the entity animates a light proxy
// node and one shared instance per (world, type) follows it, so 200 coins (moving on $motion paths or not) are one draw
// call. Level settings.noInstancing falls back to one mesh per entity.
const proxyOf = (part, ctx, key = part.type) => part.props?.$look ? null : spinProxy(ctx, key, () => ctx.registry.getDef(part.type).buildMesh(part, ctx.kit));
const withProxy = (v, o) => (v ? { ...o, object3D: v.object3D } : o);
class CoinEntity extends Collectible {
  constructor(part, ctx, n = 1) { const v = proxyOf(part, ctx); super(part, ctx, withProxy(v, { spinRate: 4, bobAmp: 0.06, radius: n > 1 ? 0.8 : 0.45, centerY: n > 1 ? 0.8 : 0.5 })); this.n = Math.min(999,Math.max(1,Math.round(+part.props?.worth||n))); this._iv = v; }
  dispose() { this._iv?.dispose(); }
  onCollect(ctx) {
    try { ctx.game?.addCoins?.(this.n); } catch (e) {}
    const p = toWorld(this, 0, this.centerY, 0);
    sound(ctx, 'coin', { pitch: this.n > 1 ? 0.75 : 1, pos: p }); burst(ctx, 'sparkle', p, { count: this.n > 1 ? 18 : 7 });
    if (this.n > 1) burst(ctx, 'ring', p, { color: 0xffd23f });
  }
}

class KeyEntity extends Collectible {
  constructor(part, ctx) { const v = proxyOf(part, ctx); super(part, ctx, withProxy(v, { spinRate: 2.2, bobAmp: 0.12, radius: 0.5, centerY: 0.55 })); this._iv = v; }
  dispose() { this._iv?.dispose(); }
  onCollect(ctx) { try { ctx.game?.addKey?.(); } catch (e) {} const p = toWorld(this, 0, 0.5, 0); sound(ctx, 'key', { pos: p }); burst(ctx, 'sparkle', p, { count: 12, color: 0xffe066 }); }
}

class HeartEntity extends Collectible {
  constructor(part, ctx) { const v = proxyOf(part, ctx); super(part, ctx, withProxy(v, { spinRate: 2, bobAmp: 0.12, radius: 0.5, centerY: 0.55 })); this._iv = v; }
  dispose() { this._iv?.dispose(); }
  onCollect(ctx) { try { ctx.game?.heal?.(Math.min(99,Math.max(1,Math.round(+this.part.props?.healing||1)))); } catch (e) {} const p = toWorld(this, 0, 0.5, 0); sound(ctx, 'oneup', { pos: p }); burst(ctx, 'sparkle', p, { count: 10, color: 0xff7ab8 }); }
}

class GoalStarEntity extends Collectible {
  constructor(part, ctx) { super(part, ctx, { spinRate: 1.6, bobAmp: 0.15, radius: 0.9, centerY: 1.0 }); this.ringT = 0; }
  update(dt, ctx) {
    super.update(dt, ctx);
    if(this.hideLocked){this.halo??=this.object3D.getObjectByName('goalHalo');if(this.halo)this.halo.visible=this.spinNode.visible;}
    if (!this.collected && this.spinNode.visible) { this.ringT += dt; if (this.ringT > 0.5) { this.ringT = 0; burst(ctx, 'sparkle', toWorld(this, 0, 1, 0), { count: 2, speed: 0.6 }); } }
  }
  // R2: while level goals are unfinished the star stays put (GameState.win() refuses and toasts "Finish the goals first",
  // itself on a 2 s cooldown); we only re-ask every 0.6 s while the hero stands in it, with a soft 'nope' blip.
  collect(ctx) {
    if (!this.canCollect(ctx)) return;
    const g = ctx?.game;
    if (g && !g.finished && typeof g.win === 'function') {
      const now = ctx.time ?? 0;
      if (this._gateT != null && now < this._gateT) return;
      let ok = true; try { ok = g.win() !== false || !!g.finished; } catch (e) { console.error(e); }
      if (!ok) { this._gateT = now + 0.6; if (!(this._blipT > now)) { this._blipT = now + 2; sound(ctx, 'empty', { pos: toWorld(this, 0, 1, 0), volume: 0.5 }); } return; }
    }
    super.collect(ctx);
  }
  onCollect(ctx) {
    if (!ctx.game?.finished && this.part.props?.$dies !== 'back') ctx.rewind?.save?.(); // play goes on (a mode with more stars): progress is saved
    const p = toWorld(this, 0, 1, 0);
    sound(ctx, 'star', { pos: p }); burst(ctx, 'star', p, { count: 10 }); burst(ctx, 'confetti', p, { count: 40 }); burst(ctx, 'ring', p, { color: 0xffd23f, size: 2 });
  }
  afterCollect(dt) { this.ct += dt; const n = this.spinNode; n.rotation.y += dt * 14; n.position.y += dt * 2; if (this.ct > 0.6) n.scale.multiplyScalar(Math.max(0, 1 - dt * 8)); if (this.ct > 1.0) this.gone(); }
}

// coin_ring / coin_line: each coin is an instance bound to an empty proxy node (same layout as the built mesh)
function multiCoinProxy(part, ctx) {
  if(part.props?.$look)return null;
  if (!ctx.root || ctx.settings?.noInstancing) return null;
  const lay = COIN_LAYOUTS[part.type]; if (!lay) return null;
  const root = new THREE.Group(), coins = new THREE.Group(); coins.name = 'coins'; root.add(coins);
  const hs = [];
  for (const [x, y, z] of lay(part)) {
    const n = new THREE.Group(); n.position.set(x, y, z); coins.add(n);
    hs.push(bindInstance(ctx.root, 'coin:0.35', () => ctx.kit.coinMesh(0.35), n, { merge: true }));
  }
  return { object3D: root, handles: hs, dispose() { for (const h of hs) h?.dispose(); hs.length = 0; } };
}
const COIN_LAYOUTS = {
  coin_ring(part) {
    const n = Math.max(1, Math.round(P(part).count ?? 8)), r = P(part).radius ?? 2, up = !!P(part).vertical, out = [];
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; out.push([Math.cos(a) * r, up ? r + Math.sin(a) * r : 0, up ? 0 : Math.sin(a) * r]); }
    return out;
  },
  coin_line(part) {
    const n = Math.max(1, Math.round(P(part).count ?? 5)), s = P(part).spacing ?? 1.5, arc = P(part).arc ?? 0, out = [];
    for (let i = 0; i < n; i++) { const t = n > 1 ? i / (n - 1) : 0.5; out.push([0, arc * Math.sin(t * Math.PI), (i - (n - 1) / 2) * s]); }
    return out;
  },
};
const coinsGroup = (kit, pts) => { const coins = kit.group(); coins.name = 'coins'; for (const [x, y, z] of pts) { const c = kit.coinMesh(0.35); c.position.set(x, y, z); coins.add(c); } return kit.group(coins); };
class MultiCoinEntity extends Entity {
  constructor(part, ctx) {
    const v = multiCoinProxy(part, ctx);
    super(part, ctx, v ? { object3D: v.object3D } : {}); this._iv = v;
    this.coins = (this.object3D.getObjectByName('coins')?.children || []).map((n) => ({ n, got: false, local: n.position.clone(), t: 0 }));
    this.time = 0;
  }
  dispose() { this._iv?.dispose(); }
  update(dt, ctx) {
    this.time += dt;
    const w = _w; let left = 0;
    for (const c of this.coins) {
      if (c.got) { if (c.t < 0.3) { c.t += dt; c.n.position.y += dt * 4; c.n.scale.multiplyScalar(Math.max(0, 1 - dt * 6)); if (c.t >= 0.3) c.n.visible = false; } continue; }
      left++;
      c.n.rotation.y = this.time * 4 + c.local.x;
      toWorld(this, c.local.x, c.local.y + 0.5, c.local.z, w);
      if (playerTouches(ctx, w, 0.45)) this.take(c, w, ctx);
    }
    if (left === 0 && !this.allDone && this.coins.length) { this.allDone = true; }
  }
  take(c, w, ctx) {
    c.got = true; try { ctx.game?.addCoins?.(1); } catch (e) {}
    sound(ctx, 'coin', { pos: w.clone() }); burst(ctx, 'sparkle', w.clone(), { count: 6 });
  }
  // something he threw comes past (systems/discus.js): the coins within `reach` of it are his
  gather(at, reach, ctx) { for (const c of this.coins) if (!c.got && toWorld(this, c.local.x, c.local.y + 0.5, c.local.z, _w).distanceTo(at) < reach) this.take(c, _w, ctx); }
}

class CheckpointEntity extends Entity {
  constructor(part, ctx) { super(part, ctx); this.flag = this.object3D.getObjectByName('flag'); this.cloth = this.object3D.getObjectByName('cloth'); this.on = false; this.t = 0; this.raise = 0; }
  update(dt, ctx) {
    this.t += dt;
    if (!this.on && playerTouches(ctx, toWorld(this, 0, 1.2, 0, _cp), 0.6*this.scale.x)) this.activate(ctx);
    if (this.on && this.raise < 1) this.raise = Math.min(1, this.raise + dt * 1.6);
    if (this.flag) { const k = 1 - Math.pow(1 - this.raise, 3); this.flag.position.y = 0.55 + k * 1.55; }
    if (this.cloth) this.cloth.rotation.y = Math.sin(this.t * 5) * (this.on ? 0.25 : 0.08);
  }
  onPlayerContact(player, contact, ctx) { if (contact?.kind === 'overlap') this.activate(ctx); }
  activate(ctx) {
    const props=P(this.part);
    if (this.on || (props.flagUnlock&&!ctx.signals?.get(props.flagUnlock))) return;
    this.on = true;
    if(props.flagHeal>0)ctx.game?.heal?.(Math.min(20,Math.floor(props.flagHeal)));
    if(props.flagOutput)ctx.signals?.set(props.flagOutput,true);
    if (this.cloth) this.cloth.traverse((o) => { if (o.isMesh) o.material = ctx.kit.mat(COLORS.green); });
    const p = toWorld(this, 0, 2.2, 0);
    try { ctx.game?.setCheckpoint?.(this.pos.clone(), this.yaw); } catch (e) {}
    sound(ctx, 'checkpoint', { pos: p }); burst(ctx, 'confetti', p, { count: 24 }); burst(ctx, 'sparkle', p, { count: 8 });
  }
}

class StartEntity extends Entity {
  constructor(part, ctx) { super(part, ctx); this.object3D.visible = false; }
}

class ItemBoxEntity extends Entity {
  constructor(part, ctx) {
    super(part, ctx); this.used = false; this.bumpT = 0; this.queue = []; this.t = Math.random() * 5;
    this.body = this.object3D.getObjectByName('body');
  }
  update(dt, ctx) {
    this.t += dt;
    if (this.bumpT > 0) { this.bumpT = Math.max(0, this.bumpT - dt); const k = this.bumpT / 0.25; if (this.body) { this.body.position.y = Math.sin(k * Math.PI) * 0.3; const s = 1 + Math.sin(k * Math.PI) * 0.12; this.body.scale.set(s, 1 / s, s); } }
    else if (this.body && !this.used) { this.body.rotation.y = Math.sin(this.t * 1.5) * 0.05; this.body.position.y = 0; }
    for (const q of this.queue) q.t -= dt;
    while (this.queue.length && this.queue[0].t <= 0) { const q = this.queue.shift(); this.spawnContent(ctx, q.type, q.props); }
  }
  spawnContent(ctx, type, props) {
    const p = toWorld(this, 0, 1.0, 0);
    try { ctx.spawn?.(type, { pos: [p.x, p.y, p.z], props, rot: 0, yaw: 0 }); } catch (e) { console.warn('item_box spawn failed', type, e); }
  }
  open(ctx) {
    if (this.used) { if (this.bumpT <= 0) { this.bumpT = 0.25; sound(ctx, 'kick', { pitch: 0.6 }); } return; }
    if (this.part.props?.$inside) { if (!ctx.inside?.fire(this, 'bumped', toWorld(this, 0, 1.05, 0), this.showing?.()) && this.bumpT <= 0) { this.bumpT = 0.25; sound(ctx, 'kick', { pitch: 0.6 }); } return; }
    this.used = true; this.bumpT = 0.25;
    const content = P(this.part).contents ?? 'coins';
    const top = toWorld(this, 0, 1.05, 0);
    burst(ctx, 'sparkle', top, { count: 10 }); sound(ctx, 'switch', { pitch: 1.2, pos: top });
    if (content === 'coins') { for (let i = 0; i < 5; i++) this.queue.push({ t: i * 0.12, type: 'coin', props: { pop: true, autoCollect: true, popHeight: 1.8 } }); }
    else { const { gives, colours, dress } = P(this.part); this.queue.push({ t: 0.05, type: content, props: { pop: true, popHeight: 0.25, ...(content === 'clothes_item' && { gives, colours, dress }) } }); }
    this.showUsed(ctx);
  }
  // swap to the used look
  showUsed(ctx, used = true) { if (this.body) { const m = boxMesh(ctx.kit, used).getObjectByName('body'); this.body.clear(); for (const c of [...m.children]) this.body.add(c); } }
  // what the maker put inside came out, or it is full again (systems/inside.js)
  onInside(out) { this.used = out; if (out) { this.bumpT = 0.25; burst(this.ctx, 'sparkle', toWorld(this, 0, 1.05, 0), { count: 10 }); sound(this.ctx, 'switch', { pitch: 1.2, pos: this.pos.clone() }); } this.showUsed(this.ctx, out); }
  onPlayerContact(player, contact, ctx) { if (contact?.kind === 'head') this.open(ctx); else if (contact?.kind === 'ground' && player?.isPounding) this.open(ctx); }
  onHit(hit, ctx) { if (['head', 'pound', 'dive', 'shell', 'explosion', 'crush', 'fire', 'star', 'spin', 'slash', 'blunt', 'shot'].includes(hit?.kind)) this.open(ctx); }
}

const CONTENTS = ['coins', 'coin', 'pu_grow', 'pu_wings', 'pu_boots', 'pu_blaster', 'pu_starshine', 'pu_cape', 'pu_zoom_boots', 'pu_gilded_cape', 'heart', 'key', 'big_coin', 'gem', 'balloon_1up', 'time_clock', 'star_shard', 'blue_coin', 'clothes_item'];
const POOLS = {
  powerups: ['pu_grow', 'pu_wings', 'pu_boots', 'pu_blaster', 'pu_starshine', 'pu_cape'],
  goodies: ['coins', 'heart', 'gem', 'big_coin', 'balloon_1up'],
  everything: ['coins', 'pu_grow', 'heart', 'pu_wings', 'gem', 'pu_boots', 'pu_blaster', 'balloon_1up', 'pu_starshine', 'pu_cape'],
};

const poolOf = (name, level) => (POOLS[name] || POOLS.powerups).map((id) => idFor(id, level)); // a level made in legacy keeps the legacy powerups

// a prize in the old settings, as a piece inside
const itemsOf = (list, props) => list.map((piece) => (piece === 'coins' ? { piece: 'coin', count: 5 } : { piece, ...(props && { props: JSON.parse(JSON.stringify(props)) }) }));
// cycles through its pool; the item showing when you bonk it is what you get
class MysteryBoxEntity extends ItemBoxEntity {
  constructor(part, ctx) {
    super(part, ctx);
    this.own = insideOf(this.def, P(part)); if (!this.own?.own) this.own = null; // the maker's own prizes instead of a set
    this.pool = this.own ? this.own.items.map((i) => i.piece) : poolOf(P(part).pool, ctx.level); this.idx = 0; this.cycT = 0; this.rate = P(part).speed ?? 0.6;
    this.stage = this.object3D.getObjectByName('stage'); this.previews = [];
    const ph = this.object3D.getObjectByName('placeholder'); if (ph) ph.visible = false;
    if (this.stage) for (const type of this.pool) {
      let m = null;
      try { if (type === 'coins') m = ctx.kit.coinMesh(0.35); else m = ctx.registry?.getDef?.(type)?.buildMesh?.({ type, pos: [0, 0, 0], rot: 0, yaw: 0, scale: [1, 1, 1], props: {} }, ctx.kit) || null; } catch (e) { m = null; }
      if (!m) m = ctx.kit.sphere(0.2, 0xffffff);
      m.scale.setScalar(0.55); m.position.y = 0.15; m.visible = false; m.traverse((o) => { o.castShadow = false; }); this.stage.add(m); this.previews.push(m);
    }
    this.show(0);
  }
  showing() { return this.own && this.own.pick === 'one' ? this.idx : null; }
  onInside(out) { super.onInside(out); if (this.stage) { this.stage.visible = !out; if (!out) this.body?.add(this.stage); } }
  showUsed(ctx, used = true) { if (used) return super.showUsed(ctx, used); if (this.body) { const m = mysteryMesh(ctx.kit).getObjectByName('body'); this.body.clear(); for (const c of [...m.children]) if (c.name !== 'stage') this.body.add(c); } }
  show(i) { this.idx = i % Math.max(1, this.pool.length); this.previews.forEach((m, k) => { m.visible = k === this.idx; }); if (!this.own) this.part.props = { ...(this.part.props || {}), contents: this.pool[this.idx] }; }
  update(dt, ctx) {
    if (!this.used) {
      this.cycT += dt; if (this.cycT >= this.rate) { this.cycT = 0; this.show(this.idx + 1); }
      if (this.stage) this.stage.rotation.y += dt * 2.5;
    }
    super.update(dt, ctx);
  }
  open(ctx) {
    const first = !this.used;
    super.open(ctx);
    if (first && this.used && this.stage) { this.stage.visible = false; burst(ctx, 'confetti', toWorld(this, 0, 1.1, 0), { count: 12 }); }
  }
}

function mysteryMesh(kit) {
  const g = kit.group(); const body = kit.group(); body.name = 'body'; g.add(body);
  body.add(kit.roundedBox(1, 1, 1, 0.12, kit.mat(0x7fd0ff, { transparent: true, opacity: 0.45, depthWrite: false, emissive: 0x103050 })));
  const frame = kit.mat(0xff9a2e, { emissive: 0x401800 });
  for (const [x, z] of [[-0.46, -0.46], [0.46, -0.46], [-0.46, 0.46], [0.46, 0.46]]) body.add(kit.at(kit.box(0.1, 1.0, 0.1, frame), x, 0, z));
  for (const y of [0, 0.92]) for (const [w, d, x, z] of [[1, 0.1, 0, -0.46], [1, 0.1, 0, 0.46], [0.1, 1, -0.46, 0], [0.1, 1, 0.46, 0]]) body.add(kit.at(kit.box(w, 0.08, d, frame), x, y, z));
  // question marks on four sides
  const q = new THREE.Shape(); q.absarc(0, 0.12, 0.13, Math.PI * 0.95, -Math.PI * 0.4, true); q.lineTo(0.03, -0.06); q.lineTo(0.03, -0.12); q.lineTo(-0.05, -0.12); q.lineTo(-0.05, -0.03); q.absarc(0, 0.12, 0.06, -Math.PI * 0.4, Math.PI * 0.95, false); q.closePath();
  const qg = new THREE.ShapeGeometry(q, 8); const dot = new THREE.CircleGeometry(0.045, 10).translate(-0.01, -0.22, 0);
  for (let i = 0; i < 4; i++) { const s = kit.group(new THREE.Mesh(qg, kit.glow(0xffffff)), new THREE.Mesh(dot, kit.glow(0xffffff))); s.position.set(Math.sin(i * Math.PI / 2) * 0.505, 0.62, Math.cos(i * Math.PI / 2) * 0.505); s.rotation.y = i * Math.PI / 2; s.scale.setScalar(0.9); body.add(s); }
  const stage = kit.group(); stage.name = 'stage'; stage.position.y = 0.2; body.add(stage);
  const ph = kit.star(0.22, 0.1, 0xffd23f, { emissive: 0x5a4200 }); ph.name = 'placeholder'; ph.position.y = 0.2; stage.add(ph);
  return g;
}

export default [
  {
    // the id is the old Start marker's, so every level made with one now has Lad standing there
    id: 'start', category: 'characters', label: 'Lad', description: 'The hero. He begins where he stands, looking the way he faces. Every level has one.', tags: ['lad', 'lass', 'start', 'hero', 'player', 'spawn', 'begin'], size: [0.9, 2.5, 0.9], scaleMode: 'none', max: 1, noSections: ['appearance', 'motion', 'behaviour', 'existence'], props: {
      who: { type: 'select', label: 'Hero', options: [{ value: 'lad', label: 'Lad' }, { value: 'lass', label: 'Lass' }], default: 'lad', defaultFor: (p, level) => whoPlays(level), tip: 'Who the player is in this level. Both have the same moves and wear the same clothes.' },
      ...featureProps,
      exploreDistance: { type:'number', label:'Discovery star distance (m)', default:0, min:0, max:500, step:1, tip:'In a game, earn the clear star by exploring this far from the entrance. Stay in the scene. Use 0 to disable. Hubs and finale levels are excluded.' }
    },
    buildMesh: (part, kit) => standingLad(kit, part?.props?.wear, part?.props?.who, part?.props),
    create: (part, ctx) => new StartEntity(part, ctx),
  },
  {
    id: 'goal_star', category: 'items', label: 'Goal Star', description: 'Touch it to win the level', size: [1.6, 2, 1.6], scaleMode:'uniform', scaleLimits:[.4,6], props:pickupFields(),
    buildMesh: (part, kit) => {
      const st = kit.star(0.8, 0.35, 0xffd23f, { emissive: 0x6a4a00 });
      const inner = kit.star(0.45, 0.4, 0xfff2a8, { emissive: 0x7a6a20 }); inner.position.y = 0.32; inner.scale.z = 1.15;
      const spin = kit.group(st, inner); const eyesY = 0.72;
      for (const x of [-0.14, 0.14]) { const e = kit.capsule(0.05, 0.12, 0x222233); e.position.set(x, eyesY, 0.25); spin.add(e); }
      const root = spinWrap(kit, spin, 0.2);
      const halo = kit.sparkleRing(0.95, 0xfff2a8); halo.position.y = 0.05; halo.name="goalHalo"; root.add(halo);
      return root;
    },
    colliders: () => [sensorCyl(0.9, 2)],
    create: (part, ctx) => new GoalStarEntity(part, ctx),
  },
  {
    id: 'coin', category: 'items', label: 'Coin', description: 'Collect for points', size: [1, 1, 1], scaleMode: 'none', props: {},
    buildMesh: (part, kit) => spinWrap(kit, kit.coinMesh(0.4), 0.1),
    colliders: () => [sensorCyl(0.45, 1)],
    create: (part, ctx) => new CoinEntity(part, ctx, 1),
  },
  {
    id: 'big_coin', category: 'items', label: 'Big Coin', description: 'Worth 10 coins', size: [1.6, 1.6, 1.6], scaleMode: 'none', props: {},
    buildMesh: (part, kit) => {
      const c = kit.coinMesh(0.7, 0xffb81a); const gem = kit.mesh(new THREE.OctahedronGeometry(0.2, 0), 0x52e0ff, { emissive: 0x0a3a50 }); gem.position.set(0, 0.7, 0.18); gem.scale.z = 0.5; c.add(gem);
      const gem2 = gem.clone(); gem2.position.z = -0.18; c.add(gem2);
      return spinWrap(kit, c, 0.1);
    },
    colliders: () => [sensorCyl(0.8, 1.6)],
    create: (part, ctx) => new CoinEntity(part, ctx, 10),
  },
  {
    id: 'coin_ring', category: 'items', label: 'Coin Ring', description: 'Circle of coins', size: [5, 1, 5], scaleMode: 'none',
    props: { count: { type: 'number', label: 'Coins', default: 8, min: 3, max: 24, step: 1 }, radius: { type: 'number', label: 'Radius', default: 2, min: 1, max: 8, step: 0.5 }, vertical: { type: 'bool', label: 'Upright', default: false } },
    buildMesh: (part, kit) => coinsGroup(kit, COIN_LAYOUTS.coin_ring(part)),
    create: (part, ctx) => new MultiCoinEntity(part, ctx),
  },
  {
    id: 'coin_line', category: 'items', label: 'Coin Line', description: 'Row of coins along Z', size: [1, 1, 6], scaleMode: 'none',
    props: { count: { type: 'number', label: 'Coins', default: 5, min: 2, max: 20, step: 1 }, spacing: { type: 'number', label: 'Spacing', default: 1.5, min: 0.8, max: 4, step: 0.1 }, arc: { type: 'number', label: 'Arc height', default: 0, min: 0, max: 6, step: 0.5 } },
    buildMesh: (part, kit) => coinsGroup(kit, COIN_LAYOUTS.coin_line(part)),
    create: (part, ctx) => new MultiCoinEntity(part, ctx),
  },
  {
    id: 'key', category: 'items', label: 'Key', description: 'Opens a locked door', size: [1, 1, 1], scaleMode: 'none', props: {},
    buildMesh: (part, kit) => spinWrap(kit, keyMesh(kit), 0.15),
    colliders: () => [sensorCyl(0.5, 1)],
    create: (part, ctx) => new KeyEntity(part, ctx),
  },
  {
    id: 'heart', category: 'items', label: 'Heart', description: 'Restores one heart', size: [1, 1, 1], scaleMode: 'none', props: {},
    buildMesh: (part, kit) => spinWrap(kit, kit.heart(0.35, 0xff4d6d, { emissive: 0x400010 }), 0.15),
    colliders: () => [sensorCyl(0.5, 1)],
    create: (part, ctx) => new HeartEntity(part, ctx),
  },
  {
    id: 'checkpoint', category: 'items', label: 'Checkpoint', description: 'Flag that saves your respawn point', size: [1, 2.6, 1], scaleMode:'uniform', scaleLimits:[.4,5], props:{
      flagUnlock:{type:'channel',label:'Unlock signal',default:'',tip:'Require this signal to save a new respawn point.'},
      flagOutput:{type:'channel',label:'Saved signal',default:'',tip:'Turn on this signal when the flag rises.'},
      flagHeal:{type:'number',label:'Hearts restored',default:0,min:0,max:20,step:1,tip:'Heal once when activating the flag.'}
    },
    buildMesh: (part, kit) => {
      const g = kit.group(kit.cyl(0.45, 0.5, 0.18, 0xc9ced8, 20));
      g.add(kit.at(kit.cyl(0.05, 0.05, 2.4, 'white', 10), 0, 0.18, 0));
      g.add(kit.at(kit.sphere(0.1, 'gold'), 0, 2.55, 0));
      const flag = kit.group(); flag.name = 'flag'; flag.position.set(0, 0.55, 0);
      const cloth = kit.group(); cloth.name = 'cloth';
      const s = new THREE.Shape(); s.moveTo(0, 0); s.lineTo(0.7, -0.05); s.lineTo(0.55, 0.17); s.lineTo(0.7, 0.4); s.lineTo(0, 0.38); s.closePath();
      const cm = kit.mesh(new THREE.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: false }).translate(0.04, 0, -0.015), 0xb0b6c2); cloth.add(cm);
      flag.add(cloth); g.add(flag);
      return g;
    },
    colliders: () => [sensorCyl(0.7, 2.4)],
    create: (part, ctx) => new CheckpointEntity(part, ctx),
  },
  {
    id: 'item_box', category: 'items', label: 'Surprise Box', description: 'Bonk from below or pound to pop out its contents', size: [1, 1, 1], scaleMode: 'none',
    inside: { when: ['bumped'], old: ({ contents = 'coins', gives, colours, dress }) => itemsOf([contents], contents === 'clothes_item' ? { gives, colours, dress } : undefined) },
    props: { contents: { type: 'select', label: 'Contents', options: CONTENTS, default: 'coins', showIf: () => false }, // set under Inside
       gives: { type: 'text', label: 'Clothes', default: 'hat:cap', hidden: true }, colours: { type: 'object', label: 'Colours', hidden: true }, dress: { type: 'object', label: 'What the outfit looks like', hidden: true } }, // the last three: parts/wardrobe.js
    buildMesh: (part, kit) => boxMesh(kit),
    colliders: () => [box(1, 1, 1, [0, 0, 0], { tag: 'item_box' })],
    create: (part, ctx) => new ItemBoxEntity(part, ctx),
  },
  {
    id: 'mystery_box', category: 'items', label: 'Mystery Box', description: 'Glass box whose prize keeps changing: bonk it to get what is showing', size: [1, 1, 1], scaleMode: 'none',
    inside: { when: ['bumped'], old: (p, level) => itemsOf(poolOf(p.pool, level)), oldPick: 'one', oneLabel: 'The one it is showing' },
    props: { pool: { type: 'select', label: 'Prizes', options: Object.keys(POOLS), default: 'powerups', showIf: (p) => !p.props?.$inside }, speed: { type: 'number', label: 'Cycle (s)', default: 0.6, min: 0.2, max: 2, step: 0.1 } },
    buildMesh: (part, kit) => mysteryMesh(kit),
    colliders: () => [box(1, 1, 1, [0, 0, 0], { tag: 'item_box' })],
    create: (part, ctx) => new MysteryBoxEntity(part, ctx),
  },
  ...extra,
];
