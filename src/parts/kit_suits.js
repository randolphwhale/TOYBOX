import {pickupFields} from '../systems/tuning.js';
// W3-10 Power suits: maker parts (docs/design/mech_combat.md B8). Always loaded (pre-wired in src/franchises/meadow/index.js).
//   suit_<id> x24      the suit pickups (a floating suit capsule: the suit's own hat and back piece on a little bust in a glass
//                      bubble). Props: hits (level default / 1-3 / never), duration, respawn; `temp` (s) is set on pop-out copies.
//   suit_wardrobe      a cabinet: Interact cycles through the maker's list of suits and puts the shown one on
//   suit_stripper      a shimmering arch: walking through takes the suit off (bounds a section)
//   surface helpers    the tags the suits react to: soil bed (soft + soil), metal panel (metal), power wire (wire), hook ring
//                      (hook), cling ceiling (cling), shade canopy (shade zone), lamp post light (light zone), letterbox slot
//                      (thin gap: only Foldling passes), grow dot (Thimble toggle), mouse-hole wall, glass pane (shatters to
//                      Echo Bell / Stomper), phase block (solid while Echo Bell rings), ice block (Ember melts it), suit torch
//                      (Ember lights it: channel ON), mirror line (Twinling), bramble patch (plant; hurts anyone but Thornvine)
// Engine: src/play/player/suits.js (+ suitdefs.js, suitlook.js, suithud.js). Level settings: level.ext.suits {hitsToLose, duration,
// keepOnCheckpoint, reserveSlot, popOut, soilAnywhere, freeToggle}. Showcase: suitsShowcase ("Suit Up Park").
import {iceSurface} from '../gfx/ice.js';
import * as THREE from 'three';
import { sensorCyl, sensor, box, cyl } from '../collision/shapes.js';
import { Collectible, toWorld, burst, sound, playerTouches } from '../gfx/partkit.js';
import { Mech, num, str, bool, chan } from './mech_util.js';
import { materialRotation } from '../play/movingPose.js';
import { consumePress, hintOnce } from '../play/Input.js';
import { glyphText } from '../input/glyphs.js';
import { SUITS, SUIT_IDS, suitPid, makeWire } from '../play/player/suits.js';
import { BUILTIN_SUIT_IDS } from '../play/player/suitdefs.js';
import { suitLayer } from '../play/player/suitlook.js';
import { registerTriggers } from '../logic/vocab.js';
import { registerAction } from '../logic/actions.js';

const TAU = Math.PI * 2;
// rule vocabulary (HOOKS3 W3-10; the player fires these with {id, power, reason}). The suit slot (value) blank = any suit.
const suitIs = (w, p) => { const v = String(w.value ?? w.suit ?? '').trim().toLowerCase().replace(/^suit_/, ''); return !v || v === 'any' || v === String(p.id || '').toLowerCase(); };
registerTriggers({
  suitGained: { fam: 'Game', label: 'the hero puts on SUIT', slots: ['value'], match: suitIs },
  suitLost: { fam: 'Game', label: 'the hero loses SUIT', slots: ['value'], match: suitIs },
  suitAction: { fam: 'Game', label: 'the hero uses the power of SUIT', slots: ['value'], match: suitIs },
}, ['suitGained', 'suitLost', 'suitAction']);
registerAction('giveSuit', (X, a) => { const id = String(a.value ?? a.suit ?? '').toLowerCase().replace(/^suit_/, ''); if (id && X.ctx.player?.giveSuit) X.ctx.player.giveSuit(id); });
registerAction('takeSuit', (X) => { X.ctx.player?.takeSuit?.('rule'); });
const _v = new THREE.Vector3(), _w = new THREE.Vector3();
const hexStr = (c) => '#' + ((+c || 0) & 0xffffff).toString(16).padStart(6, '0');
const player = (ctx) => ctx?.player || null;
const signal = (ctx, ch, on) => { if (!ch) return; try { ctx.signals?.set?.(ch, on); } catch (e) {} };
const sigOn = (ctx, ch) => { try { return !!ctx?.signals?.get?.(ch); } catch (e) { return false; } };
const press = (ctx) => consumePress(ctx?.input, 'action');
const hint = (ctx, key, tpl) => { let t = tpl; try { t = glyphText(tpl, { html: false }); } catch (e) {} hintOnce(ctx, key, t); };

// a PlayerModel-style look builder (B) over the shared kit, so the suit hats / backs from suitlook.js dress the pickups too
function kitB(kit) {
  const mesh = (geo, hex, par, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) => {
    const m = new THREE.Mesh(geo, typeof hex === 'object' ? hex : kit.mat(hex)); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.castShadow = true; par.add(m); return m;
  };
  return {
    mesh, glow: (hex) => kit.glow(hex),
    sph: (r, hex, par, x, y, z, sx = 1, sy = 1, sz = 1, seg = 14) => mesh(new THREE.SphereGeometry(r, seg, Math.max(6, (seg * 0.7) | 0)), hex, par, x, y, z, sx, sy, sz),
    hemi: (r, hex, par, x, y, z, sx = 1, sy = 1, sz = 1) => mesh(new THREE.SphereGeometry(r, 22, 10, 0, TAU, 0, Math.PI / 2), hex, par, x, y, z, sx, sy, sz),
    box: (w, h, d, hex, par, x, y, z) => mesh(new THREE.BoxGeometry(w, h, d), hex, par, x, y, z),
    cyl: (rt, rb, h, hex, par, x, y, z, seg = 18) => mesh(new THREE.CylinderGeometry(rt, rb, h, seg), hex, par, x, y, z),
    cone: (r, h, hex, par, x, y, z, seg = 16) => mesh(new THREE.ConeGeometry(r, h, seg), hex, par, x, y, z),
    tor: (r, t, hex, par, x, y, z, arc = TAU) => { const m = mesh(new THREE.TorusGeometry(r, t, 8, 26, arc), hex, par, x, y, z); m.rotation.x = Math.PI / 2; return m; },
    group: (par, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); par.add(g); return g; },
  };
}
const BASE_L = { skin: 0xffcf9e, cheek: 0xff9a8a, hat: 0x1fbfae, hatDark: 0x11907f, hatStripe: 0xffffff, pom: 0xffd23f, shirt: 0xff8a3d, shorts: 0x34449a, scarf: 0xe8434b, mitten: 0xffe066, boot: 0x8a4b2a, hair: 0x7a3f1d, badge: 0xffd23f };

// the suit bust: shirt-coloured shoulders, a head in the suit's hat, the back piece, all at 0.55 scale
function suitBust(kit, id, scale = 0.55) {
  const g = new THREE.Group(); const lay = suitLayer(id), L = { ...BASE_L, ...(lay?.colors || {}) };
  const B = kitB(kit); const s = B.group(g, 0, 0, 0); s.scale.setScalar(scale);
  B.sph(0.36, L.shirt, s, 0, 0.36, 0, 1, 0.8, 0.9, 20);
  B.tor(0.2, 0.07, L.scarf, s, 0, 0.6, 0);
  B.sph(0.07, L.badge, s, 0, 0.4, 0.3, 1, 1, 0.35, 10);
  const head = B.group(s, 0, 0.72, 0);
  B.sph(0.34, L.skin, head, 0, 0.3, 0, 1, 0.96, 0.96, 22);
  for (const sx of [-1, 1]) { B.sph(0.085, 0xffffff, head, sx * 0.12, 0.32, 0.27, 0.78, 1.08, 0.5, 12); B.sph(0.048, 0x15152a, head, sx * 0.115, 0.315, 0.31, 0.85, 1.1, 0.5, 10); }
  B.sph(0.045, L.cheek, head, 0, 0.24, 0.33, 1.1, 0.9, 0.8, 8);
  const hatG = B.group(head, 0, 0.3, 0);
  try { if (lay?._look?.hat) lay._look.hat(B, hatG, L); else B.hemi(0.38, L.hat, hatG, 0, 0.02, 0); } catch (e) { console.error('[suit bust hat ' + id + ']', e); }
  const backG = B.group(s, 0, 0.62, -0.3);
  try { lay?._look?.back?.(B, backG, L); } catch (e) { console.error('[suit bust back ' + id + ']', e); }
  return g;
}

// ------------------------------------------------------------------ pickups
const HITS_OPTS = [{ value: 'level', label: 'Level default' }, { value: '1', label: '1 hit (classic)' }, { value: '2', label: '2 hits' }, { value: '3', label: '3 hits' }, { value: 'never', label: 'Never (hits cost hearts)' }];
const pickupProps = () => ({
  hits: { type: 'select', label: 'Lost after', default: 'level', options: HITS_OPTS, tip: 'How many hits take the suit off. "Never" keeps it on and hits cost hearts instead. Level default comes from Level settings > Suits' },
  duration: { type: 'number', label: 'Time limit (s)', default: 0, min: 0, max: 300, step: 5, tip: 'Seconds the suit lasts before it wears off. 0 = no limit (or the level default)' },
  respawn: { type: 'number', label: 'Comes back after (s)', default: 8, min: 0, max: 120, step: 1, tip: 'Seconds until the pickup reappears after being taken, so a player who lost the suit can grab it again. 0 = once only' },
});
function capsuleMesh(kit, id) {
  const def = SUITS[id], c = def?.color ?? 0xffffff, a = def?.accent ?? 0xffffff;
  const root = new THREE.Group();
  const spin = new THREE.Group(); spin.name = 'spin'; spin.position.y = 0.18; root.add(spin);
  const bust = suitBust(kit, id, 0.5); bust.position.y = 0.12; spin.add(bust);
  const shell = new THREE.Mesh(new THREE.SphereGeometry(0.62, 24, 16), kit.mat(c, { transparent: true, opacity: 0.2, depthWrite: false })); shell.position.y = 0.6; shell.castShadow = false; spin.add(shell);
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.035, 8, 40), kit.glow(a)); band.rotation.x = Math.PI / 2; band.position.y = 0.6; band.name = 'band'; spin.add(band);
  const base = kit.cyl(0.42, 0.5, 0.14, c, 28); base.position.y = -0.02; base.receiveShadow = true; root.add(base);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.04, 8, 32), kit.glow(a)); rim.rotation.x = Math.PI / 2; rim.position.y = 0.12; root.add(rim);
  const halo = kit.sparkleRing(0.7, c); halo.name = 'halo'; halo.position.y = 0.05; root.add(halo);
  return root;
}
class SuitPickup extends Collectible {
  constructor(part, ctx, id) {
    super(part, ctx, { spinRate: 1.4, bobAmp: 0.1, radius: 0.7, centerY: 0.6 });
    this.suitId = id; this.def = SUITS[id]; this.sp = 0;
    this.temp = num(part, 'temp', 0); this.respawnT = num(part, 'respawn', 8);
    this.halo = this.object3D.getObjectByName('halo'); this.band = this.object3D.getObjectByName('band');
    this.away = 0; this.suitTags = ['suitPickup'];
  }
  update(dt, ctx) {
    if (this.away > 0) { this.away -= dt; if (this.away <= 0) this._back(ctx); return; }
    const p = player(ctx);
    if (p?.suit?.id === this.suitId && !this.collected) { this.t += dt; this.spinNode.rotation.y += dt*this.spinRate/1.4; if (this.halo) this.halo.visible = false; return; } // already wearing it: just float
    if (this.halo) this.halo.visible = true;
    super.update(dt, ctx);
    if (this.collected) return;
    if (this.halo) { this.halo.rotation.y += dt; this.halo.scale.setScalar(1 + Math.sin(this.t * 4) * 0.06); }
    if (this.band) this.band.rotation.z = Math.sin(this.t * 1.7) * 0.3;
    if (this.temp > 0) { this.temp -= dt; if (this.temp < 2) this.object3D.visible = Math.floor(this.temp * 10) % 2 === 0; if (this.temp <= 0) { this.gone(); return; } }
    this.sp += dt; if (this.sp > 0.5) { this.sp = 0; burst(ctx, 'sparkle', toWorld(this, 0, 0.7, 0), { count: 1, color: this.def?.color ?? 0xffffff, speed: 0.4 }); }
  }
  collect(ctx) { const p = player(ctx); if (p?.suit?.id === this.suitId) return; super.collect(ctx); }
  onCollect(ctx) {
    const p = player(ctx), pr = this.part.props || {};
    const o = {}; if (pr.hits && pr.hits !== 'level') o.hits = pr.hits === 'never' ? 0 : +pr.hits; if (+pr.duration > 0) o.duration = +pr.duration;
    try { p?.giveSuit?.(this.suitId, o); } catch (e) { console.error(e); }
    const at = toWorld(this, 0, 0.7, 0);
    sound(ctx, 'powerup', { pos: at, pitch: 0.95 }); burst(ctx, 'sparkle', at, { count: 18, color: this.def?.color }); burst(ctx, 'ring', at, { color: this.def?.accent ?? 0xffffff, size: 1.4 });
  }
  afterCollect(dt) {
    this.ct += dt; const n = this.spinNode; n.position.y += dt * 4; n.rotation.y += dt * 20; n.scale.multiplyScalar(Math.max(0, 1 - dt * 6));
    if (this.ct > 0.3) { if (this.respawnT > 0 && !this.part.spawned && !(num(this.part, 'temp', 0) > 0)) { this.object3D.visible = false; this.away = this.respawnT; } else this.gone(); }
  }
  _back(ctx) {
    this.collected = false; this.object3D.visible = true; this.spinNode.scale.setScalar(1); this.spinNode.position.y = this.baseY; this.spinNode.rotation.y = 0;
    try { this.setCollidersEnabled(true); } catch (e) {}
    burst(ctx, 'sparkle', toWorld(this, 0, 0.6, 0), { count: 10, color: this.def?.color }); sound(ctx, 'pop', { pos: this.pos, volume: 0.4 });
  }
}
// suitPickupDef(suitId, over?) -> the standard capsule pickup def ('suit_<id>') for any suit, including franchise suits defined
// after this file loaded: a franchise puts it in its own defs (e.g. defs: [...mine, suitPickupDef('sunmirror')]).
export function suitPickupDef(id, over = {}) {
  const d = SUITS[id]; if (!d) return null;
  return {
    id: suitPid(id), category: 'powerups', label: d.label + ' Suit', tags: ['suit', 'power suit', 'costume', id, ...(d.aspects || [])],
    description: `Power suit. ${d.verb}. Action: ${d.actionHint || d.actionText || d.verb}. Lost on a hit unless the level says otherwise`,
    size: [1.4, 1.5, 1.4], scaleMode:'uniform',scaleLimits:[.25,12],props:{...pickupProps(),...pickupFields()},
    buildMesh: (part, kit) => capsuleMesh(kit, id),
    colliders: () => [sensorCyl(0.7, 1.4)],
    create: (part, ctx) => new SuitPickup(part, ctx, id),
    ...over,
  };
}
// the built-in suits defined when this file loads (Suit Up Park and the palette use exactly these, in Node and in the browser)
const CORE_SUIT_IDS = BUILTIN_SUIT_IDS.filter((id) => SUITS[id]);
const pickups = CORE_SUIT_IDS.map((id) => suitPickupDef(id));

// ------------------------------------------------------------------ wardrobe
const listOf = (part) => { const raw = str(part, 'suits', ''); const ids = raw.split(/[\s,]+/).map((s) => s.trim().toLowerCase()).filter((s) => SUITS[s]); return ids.length ? ids : SUIT_IDS.slice(); };
class Wardrobe extends Mech {
  constructor(part, ctx) {
    super(part, ctx);
    this.list = listOf(part); this.i = 0; this.door = this.object3D.getObjectByName('wDoorL'); this.door2 = this.object3D.getObjectByName('wDoorR');
    this.slot = this.object3D.getObjectByName('wSlot'); this.shown = this.list[0]; this.open = 0;
  }
  _show(id) {
    if (!this.slot || this.shown === id) return; this.shown = id;
    for (const c of [...this.slot.children]) { this.slot.remove(c); c.traverse((o) => { if (o.isMesh) o.geometry?.dispose?.(); }); }
    const kit = this.ctx.kit; if (!kit) return;
    try { const b = suitBust(kit, id, 0.8); this.slot.add(b); } catch (e) {}
    const lab = this.object3D.getObjectByName('wGem'); if (lab?.material?.color) { lab.material = lab.material.clone(); lab.material.color.setHex(SUITS[id]?.color ?? 0xffffff); }
  }
  step(dt, ctx) {
    const p = player(ctx); if (!p) return;
    const l = this.playerLocal(); const near = l && Math.abs(l.x) < 1.6 && l.z > 0 && l.z < 3 && Math.abs(l.y) < 1.5;
    this.open += ((near ? 1 : 0) - this.open) * Math.min(1, dt * 6);
    if (this.door) this.door.rotation.y = -this.open * 1.9; if (this.door2) this.door2.rotation.y = this.open * 1.9;
    if (this.slot) this.slot.rotation.y = Math.sin(this.t * 0.8) * 0.4;
    if (!near) return;
    const next = this.list[this.i % this.list.length];
    this._show(next);
    hint(ctx, 'suit_wardrobe', '{action} Wear the suit on show (again for the next one)');
    try { ctx.heroes?.prompt?.('Wear ' + (SUITS[next]?.label || next)); } catch (e) {}
    if (press(ctx)) {
      p.giveSuit(next); this.i = (this.i + 1) % this.list.length; this._show(this.list[this.i]);
      this.sfx('equip'); this.burst('confetti', toWorld(this, 0, 2, 0.6), { count: 16 });
    }
  }
}
const wardrobe = {
  id: 'suit_wardrobe', category: 'powerups', label: 'Suit Wardrobe', tags: ['suit', 'wardrobe', 'costume', 'closet', 'choose'],
  description: 'A tall cabinet of power suits. Walk up, and Interact puts on the suit on show; press again for the next one in the list',
  size: [2.4, 3.2, 1.2], scaleMode: 'none',
  props: { suits: { type: 'text', label: 'Suits on the rail', default: '', tip: 'Suit names separated by commas (springtail, gecko, kite...). Empty = all 24' } },
  buildMesh: (part, kit) => {
    const g = kit.group(), wood = 0x9a6a3e, dark = 0x6b4122, trim = 0xffd23f;
    const body = kit.roundedBox(2.2, 3, 1, 0.08, wood); g.add(body);
    const top = kit.roundedBox(2.4, 0.22, 1.15, 0.06, dark); top.position.y = 3; g.add(top);
    const crown = kit.box(1.2, 0.35, 0.1, dark); crown.position.set(0, 3.2, 0.45); g.add(crown);
    const gem = kit.sphere(0.13, kit.mat(0xff5a5f, { emissive: 0x401010 })); gem.position.set(0, 3.22, 0.5); gem.name = 'wGem'; g.add(gem);
    const inner = kit.box(1.9, 2.5, 0.05, 0x3a2a4a); inner.position.set(0, 0.3, 0.46); g.add(inner);
    const rail = kit.cyl(0.03, 0.03, 1.8, 0xc8d0da, 8); rail.rotation.z = Math.PI / 2; rail.position.set(0.9, 2.55, 0.3); g.add(rail);
    for (const sx of [-1, 1]) {
      const pv = new THREE.Group(); pv.position.set(sx * 1.0, 0.3, 0.52); pv.name = sx < 0 ? 'wDoorL' : 'wDoorR'; g.add(pv);
      const d = kit.roundedBox(0.98, 2.5, 0.08, 0.03, wood); d.position.set(-sx * 0.49, 0, 0); pv.add(d);
      const pan = kit.roundedBox(0.7, 1.9, 0.04, 0.02, dark); pan.position.set(-sx * 0.49, 0.3, 0.05); pv.add(pan);
      const knob = kit.sphere(0.05, trim); knob.position.set(-sx * 0.85, 1.2, 0.08); pv.add(knob);
    }
    for (const sx of [-1, 1]) { const f = kit.cyl(0.12, 0.09, 0.2, dark, 10); f.position.set(sx * 0.9, -0.15, 0.35); g.add(f); }
    const slot = new THREE.Group(); slot.position.set(0, 0.55, 0.15); slot.name = 'wSlot'; g.add(slot);
    slot.add(suitBust(kit, listOf(part)[0], 0.8));
    const mat = new THREE.Mesh(new THREE.CircleGeometry(1.1, 28).rotateX(-Math.PI / 2), kit.mat(0xd8342c)); mat.position.set(0, 0.02, 1.6); mat.receiveShadow = true; g.add(mat);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.04, 6, 32), kit.glow(trim)); ring.rotation.x = Math.PI / 2; ring.position.set(0, 0.04, 1.6); g.add(ring);
    return g;
  },
  colliders: () => [box(2.2, 3.2, 1, [0, 0, 0])],
  create: (part, ctx) => new Wardrobe(part, ctx),
};

// ------------------------------------------------------------------ stripper gate
class Stripper extends Mech {
  constructor(part, ctx) { super(part, ctx); this.cd = 0; this.curtain = this.object3D.getObjectByName('sCurtain'); }
  step(dt, ctx) {
    if (this.curtain) { this.curtain.material.opacity = 0.25 + Math.sin(this.t * 5) * 0.08; this.curtain.position.y = 1.5 + Math.sin(this.t * 2) * 0.02; }
    if (this.cd > 0) { this.cd -= dt; return; }
    const p = player(ctx); if (!p?.suit && !(bool(this.part, 'reserve', true) && p?.suitReserve)) return;
    const w = num(this.part, 'width', 3), l = this.playerLocal(); if (!l) return;
    if (Math.abs(l.x) < w / 2 && Math.abs(l.z) < 0.5 && l.y > -0.5 && l.y < 3) {
      const id = p.suit?.id; if (id) p.takeSuit('stripper'); if (bool(this.part, 'reserve', true)) p.suitReserve = null;
      this.cd = 0.8; this.sfx('powerdown', { pitch: 1.2 }); this.burst('sparkle', toWorld(this, 0, 1.5, 0), { count: 20, color: 0xbfe6ff });
      signal(ctx, str(this.part, 'channel', ''), true);
      if (id) hint(ctx, 'suit_stripper', 'Suit removed: this gate takes power suits off');
    }
  }
}
const stripper = {
  id: 'suit_stripper', category: 'powerups', label: 'Suit Stripper', tags: ['suit', 'gate', 'remove', 'arch', 'section'],
  description: 'A shimmering arch: walking through it takes the power suit off. Bounds a section that must be played without suits',
  size: [3.6, 3.4, 0.8], scaleMode: 'none',
  props: {
    width: { type: 'number', label: 'Width (m)', default: 3, min: 1.5, max: 8, step: 0.5, tip: 'Opening width; posts stand at each side' },
    reserve: { type: 'bool', label: 'Clear reserve too', default: true, tip: 'Also empties the reserve suit slot (if the level uses one)' },
    channel: { type: 'channel', label: 'Channel', default: '', tip: 'Turns this channel ON when it removes a suit (optional)' },
  },
  buildMesh: (part, kit) => {
    const w = num(part, 'width', 3), g = kit.group(), post = 0xb9c2cf, trim = 0x8fe0ff;
    for (const sx of [-1, 1]) {
      const p = kit.roundedBox(0.4, 3.2, 0.5, 0.08, post); p.position.set(sx * (w / 2 + 0.2), 0, 0); g.add(p);
      const cap = kit.sphere(0.24, kit.glow(trim)); cap.position.set(sx * (w / 2 + 0.2), 3.2, 0); g.add(cap);
      for (let i = 0; i < 3; i++) { const b = kit.box(0.42, 0.08, 0.52, 0x5d6673); b.position.set(sx * (w / 2 + 0.2), 0.6 + i * 0.9, 0); g.add(b); }
    }
    const top = kit.roundedBox(w + 0.8, 0.3, 0.5, 0.08, post); top.position.y = 3.1; g.add(top);
    const sign = kit.roundedBox(1.4, 0.4, 0.08, 0.05, 0x2a2a4a); sign.position.set(0, 3.15, 0.28); g.add(sign);
    for (let i = 0; i < 3; i++) { const s = kit.sphere(0.06, kit.glow([0xff5a5f, 0xffd23f, 0x3ccf8e][i])); s.position.set(-0.4 + i * 0.4, 3.3, 0.33); g.add(s); }
    const cm = new THREE.MeshBasicMaterial({ color: 0xbfe6ff, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false });
    const cur = new THREE.Mesh(new THREE.PlaneGeometry(w, 3, 1, 1), cm); cur.position.y = 1.5; cur.name = 'sCurtain'; g.add(cur);
    return g;
  },
  colliders: (part) => { const w = num(part, 'width', 3); return [box(0.4, 3.2, 0.5, [-(w / 2 + 0.2), 0, 0]), box(0.4, 3.2, 0.5, [w / 2 + 0.2, 0, 0]), box(w + 0.8, 0.3, 0.5, [0, 3.1, 0]), sensor(w, 3, 0.6, [0, 0, 0])]; },
  create: (part, ctx) => new Stripper(part, ctx),
};

// ------------------------------------------------------------------ surface helpers
const tagged = (tags, extra = {}) => ({ tags, ...extra });
const simple = (id, label, description, size, scaleMode, buildMesh, colliders, o = {}) => ({ id, category: 'contraptions', label, description, size, scaleMode, tags: ['suit', ...(o.tags || [])], props: o.props || {}, buildMesh, colliders, create: o.create });
class Tagged extends Mech { constructor(part, ctx, tags) { super(part, ctx); this.suitTags = tags; } }

const soilBed = simple('suit_soil_bed', 'Soil Bed', 'Soft, rich soil: Drillmole burrows in it, Thornvine sows vines in it. Walkable for everyone', [4, 0.25, 4], 'xz',
  (part, kit) => {
    const g = kit.group(); const sc = part.scale || [1, 1, 1];
    for(const side of [-1,1]){
      const rail=kit.box(.15,.22,4,0x8a5a2e),end=kit.box(3.7,.22,.15,0x8a5a2e);
      rail.position.x=end.position.z=1.925*side;g.add(rail,end);
    }
    const soil = kit.box(3.7, 0.25, 3.7, 0x5a3a1e); soil.position.y = 0; g.add(soil);
    const n = Math.min(30, Math.max(4, Math.round(6 * (sc[0] || 1) * (sc[2] || 1)))), cg = new THREE.SphereGeometry(0.12, 8, 5, 0, TAU, 0, Math.PI / 2);
    for (let i = 0; i < n; i++) { const a = i * 2.39996, r = 0.4 + (i * 0.618 % 1) * 1.3; const c = kit.mesh(cg, i % 3 ? 0x6b4122 : 0x7a4f2a); c.scale.set(1.3 / (sc[0] || 1), 0.5, 1 / (sc[2] || 1)); c.position.set(Math.cos(a) * r, 0.232, Math.sin(a) * r); g.add(c); }
    for (let i = 0; i < 3; i++) { const sp = kit.group(); sp.position.set(-1.2 + i * 1.2, 0.25, (i % 2 ? 1 : -1) * 1.1); for (const sx of [-1, 1]) { const l = kit.blob(0.07, 0x6cd24a, undefined, 1.6, 0.4, 0.8); l.position.set(sx * 0.06, 0.08, 0); l.rotation.z = sx * -0.5; sp.add(l); } g.add(sp); }
    return g;
  },
  () => [box(4, 0.25, 4, [0, 0, 0], { tags: ['soft', 'soil'] })],
  { tags: ['soil', 'dirt', 'garden'], create: (part, ctx) => new Tagged(part, ctx, ['soft', 'soil']) });

const metalPanel = simple('suit_metal_panel', 'Metal Panel', 'Riveted steel: Lodestone sticks to it (walls and ceilings) and pulls or pushes off it. Scale it into walls, floors or ceilings', [2, 2, 0.3], 'xyz',
  (part, kit) => {
    const g = kit.group(); const sc = part.scale || [1, 1, 1];
    const p = kit.roundedBox(2, 2, 0.3, 0.04, 0x8d96a3); g.add(p);
    const fr = kit.box(1.8, 1.8, 0.04, 0xa8b0bb); fr.position.set(0, 0.1, 0.15); g.add(fr);
    const sx = sc[0] || 1, sy = sc[1] || 1, nx = Math.min(10, Math.max(2, Math.round(2 * sx))), ny = Math.min(10, Math.max(2, Math.round(2 * sy)));
    const rg = new THREE.SphereGeometry(0.05, 8, 6), rm = kit.mat(0x5d6673);
    const rivet = (x, y) => { const r = kit.mesh(rg, rm); r.scale.set(1 / sx, 1 / sy, 1); r.position.set(x, y, 0.16); g.add(r); };
    for (let i = 0; i < nx; i++) for (const y of [0.1, 1.8]) rivet(-0.85 + (1.7 * i) / (nx - 1), y);
    for (let j = 1; j < ny - 1; j++) for (const x of [-0.85, 0.85]) rivet(x, 0.1 + (1.7 * j) / (ny - 1));
    const stripe = kit.box(1.8, 0.12, 0.05, 0xffd23f); stripe.position.set(0, 1.0, 0.16); g.add(stripe);
    return g;
  },
  () => [box(2, 2, 0.3, [0, 0, 0], { tags: ['metal'] })],
  { tags: ['metal', 'steel', 'magnet'], create: (part, ctx) => new Tagged(part, ctx, ['metal']) });

function wireCurve(L,h,sag) {
  const pts = [];
  for (let i = 0; i <= 24; i++) {
    const u = i / 24;
    pts.push(new THREE.Vector3(-L / 2 + L * u, h - sag * 4 * u * (1 - u), 0));
  }
  return new THREE.CatmullRomCurve3(pts);
}
const wireTurn = new THREE.Quaternion();
class WireEnt extends Mech {
  constructor(part, ctx) {
    super(part, ctx);
    // The very same 48 chords that make the tube. A rider holds distance
    // along this path while the owner is free to turn and translate.
    const curve = wireCurve(num(part,'length',12), num(part,'height',3.2), num(part,'sag',.4));
    this.nodes = curve.getSpacedPoints(48).map(pt=>pt.multiply(this.scale));
    this.lastWirePos = this.pos.clone(); this.lastWireTurn = materialRotation(this);
    this.wire = makeWire(this.nodes.map(pt=>pt.clone().applyQuaternion(this.lastWireTurn).add(this.pos)), this);
    this.suitTags = ['wire']; this.live = !str(part, 'channel', ''); this.wire.dead = !this.live;
    this.glowM = this.object3D.getObjectByName('wireLine')?.material || null;
  }
  syncWire(dt) {
    const W=this.wire, q=materialRotation(this,wireTurn);
    if (this.lastWirePos.equals(this.pos) && this.lastWireTurn.equals(q)) {
      W.moving=false;
    } else {
      W.moving=this.wireSampled && dt>0;
      if (W.moving) W.velocity ||= this.nodes.map(()=>new THREE.Vector3());
      this.nodes.forEach((pt,i)=>{
        const at=W.pts[i], v=W.moving && W.velocity[i];
        if (v) v.copy(at);
        at.copy(pt).applyQuaternion(q).add(this.pos);
        if (v) {
          v.subVectors(at,v);
          if (v.lengthSq()>4) v.set(0,0,0); else v.divideScalar(dt);
        }
      });
      this.lastWirePos.copy(this.pos); this.lastWireTurn.copy(q);
    }
    this.wireSampled=true;
  }
  step(dt, ctx) {
    this.syncWire(dt);
    const ch = str(this.part, 'channel', '');
    const on = !ch || sigOn(ctx, ch);
    this.inactiveWire = !on; this.wire.dead = !on;
    if (this.glowM) this.glowM.color.setHex(on ? 0x9ff3ff : 0x445566);
    if (on && (this._st = (this._st || 0) - dt) <= 0) { this._st = 0.6 + Math.random() * 0.4; const s = Math.random() * this.wire.len; const i = Math.min(this.wire.pts.length - 1, Math.floor((s / this.wire.len) * (this.wire.pts.length - 1))); burst(ctx, 'sparkle', this.wire.pts[i], { count: 1, color: 0x9ff3ff, speed: 0.3 }); }
  }
  onSpark(p, on) { if (on) signal(this.ctx, str(this.part, 'out', ''), true); }
}
const wire = simple('suit_wire', 'Power Wire', 'A humming cable between two poles: Sparkplug rides it as a spark at 14 m/s. A channel can switch the power off', [12, 3.6, 0.5], 'none',
  (part, kit) => {
    const L = num(part, 'length', 12), h = num(part, 'height', 3.2), sag = num(part, 'sag', 0.4), g = kit.group();
    for (const sx of [-1, 1]) {
      const pole = kit.cyl(0.1, 0.13, h + 0.4, 0x8a5a2e, 10); pole.position.set(sx * L / 2, 0, 0); g.add(pole);
      const arm = kit.box(0.7, 0.08, 0.12, 0x6b4122); arm.position.set(sx * L / 2, h + 0.05, 0); g.add(arm);
      for (const ox of [-0.25, 0.25]) { const ins = kit.cyl(0.05, 0.06, 0.14, 0x8fe0ff, 8); ins.position.set(sx * L / 2 + ox, h + 0.12, 0); g.add(ins); }
      const base = kit.cyl(0.3, 0.35, 0.12, 0x5d6673, 12); base.position.set(sx * L / 2, 0, 0); g.add(base);
    }
    const curve = wireCurve(L,h,sag);
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 48, 0.05, 6, false), kit.mat(0x2a2a3a)); tube.userData.passable="ridden by Sparkplug"; g.add(tube);
    const line = new THREE.Mesh(new THREE.TubeGeometry(curve, 48, 0.022, 5, false), new THREE.MeshBasicMaterial({ color: 0x9ff3ff })); line.name = 'wireLine'; line.userData.passable='wire glow'; line.position.y = 0.035; g.add(line);
    return g;
  },
  (part) => { const L = num(part, 'length', 12), h = num(part, 'height', 3.2); return [cyl(0.15, h + 0.4, [-L / 2, 0, 0]), cyl(0.15, h + 0.4, [L / 2, 0, 0])]; },
  { tags: ['wire', 'cable', 'rail', 'spark'], create: (part, ctx) => new WireEnt(part, ctx),
    props: {
      length: { type: 'number', label: 'Length (m)', default: 12, min: 3, max: 60, step: 1, tip: 'Distance between the two poles' },
      height: { type: 'number', label: 'Height (m)', default: 3.2, min: 1, max: 20, step: 0.2, tip: 'Height of the cable at the poles' },
      sag: { type: 'number', label: 'Sag (m)', default: 0.4, min: 0, max: 4, step: 0.1, tip: 'How far the middle hangs below the poles' },
      channel: { type: 'channel', label: 'Power channel', default: '', tip: 'When set, the wire only carries sparks while this channel is ON' },
      out: { type: 'channel', label: 'Ride channel', default: '', tip: 'Turned ON when a spark rides onto the wire' },
    } });

class HookEnt extends Mech { constructor(part, ctx) { super(part, ctx); this.suitTags = ['hook']; this.ring = this.object3D.getObjectByName('hookRing'); } hookPoint(out) { return toWorld(this, 0, 2.6, 0, out); } step(dt) { if (this.ring) this.ring.rotation.z = Math.sin(this.t * 2) * 0.15; } }
const hookRing = simple('suit_hook_ring', 'Hook Ring', 'A bright ring on a post or hung in the air: Lasher latches and swings from it, Kipa whips to it', [1, 3, 1], 'none',
  (part, kit) => {
    const g = kit.group(), hang = bool(part, 'hanging', false);
    if (!hang) { const post = kit.cyl(0.09, 0.12, 2.3, 0x6b4122, 10); g.add(post); const foot = kit.cyl(0.35, 0.4, 0.12, 0x5d6673, 14); g.add(foot); }
    else { const ch = kit.cyl(0.025, 0.025, 1.2, 0x5d6673, 6); ch.position.y = 2.9; g.add(ch); }
    const r = new THREE.Group(); r.position.y = 2.6; r.name = 'hookRing'; g.add(r);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.06, 10, 28), kit.mat(0xffc61a, { emissive: 0x403000 })); r.add(ring);
    const glow = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.1, 6, 28), kit.glow(0xfff0a0, { opacity: 0.35 })); r.add(glow);
    return g;
  },
  (part) => (bool(part, 'hanging', false) ? [] : [cyl(0.12, 2.3)]),
  { tags: ['hook', 'swing', 'grapple', 'latch'], create: (part, ctx) => new HookEnt(part, ctx), props: { hanging: { type: 'bool', label: 'Hanging (no post)', default: false, tip: 'Hide the post: the ring floats where you put it (lift it up for swing lines)' } } });

const clingCeil = simple('suit_cling_ceiling', 'Cling Ceiling', 'A mossy overhead slab: Gecko clings and crawls under it. Raise it and scale it into tunnels and overhangs', [4, 0.5, 4], 'xz',
  (part, kit) => {
    const g = kit.group(); const s = kit.roundedBox(4, 0.5, 4, 0.08, 0x6a7a5a); g.add(s);
    const moss = kit.box(3.8, 0.06, 3.8, 0x4caf50); moss.position.y = -0.04; g.add(moss);
    for (let i = 0; i < 10; i++) { const a = i * 2.39996, r = 0.3 + (i * 0.618 % 1) * 1.5; const d = kit.blob(0.1, 0x3f8a2a, undefined, 1, 0.8, 1); d.position.set(Math.cos(a) * r, -0.12, Math.sin(a) * r); g.add(d); }
    return g;
  },
  () => [box(4, 0.5, 4, [0, 0, 0], { tags: ['cling'] })],
  { tags: ['cling', 'ceiling', 'overhang', 'moss'], create: (part, ctx) => new Tagged(part, ctx, ['cling']) });

class ShadeEnt extends Mech {
  constructor(part, ctx, kind) { super(part, ctx); this.kind = kind; this.R = num(part, 'radius', 3); }
  shadeZone(x, y, z) { return this.kind === 'shade' && Math.hypot(x - this.pos.x, z - this.pos.z) < this.R && y < this.pos.y + 2.6 && y > this.pos.y - 0.5; }
  lightZone(x, y, z) { return this.kind === 'light' && this.on !== false && Math.hypot(x - this.pos.x, z - this.pos.z) < this.R && y < this.pos.y + 4 && y > this.pos.y - 1; }
  step(dt, ctx) { if (this.kind === 'light') { const ch = str(this.part, 'channel', ''); this.on = !ch || sigOn(ctx, ch); const b = this.object3D.getObjectByName('bulb'); if (b) b.visible = this.on; } }
}
const shadeCanopy = simple('suit_shade_canopy', 'Shade Canopy', 'A striped awning casting a pool of shade: Umbra can sink into the shade under it', [6, 2.8, 6], 'none',
  (part, kit) => {
    const R = num(part, 'radius', 3), g = kit.group();
    const pole = kit.cyl(0.08, 0.1, 2.7, 0xf4f0e6, 10); g.add(pole);
    const cone = new THREE.ConeGeometry(R, 0.8, 16, 1, true); cone.translate(0, 2.8, 0);
    const cols = []; const pa = cone.attributes.position; for (let i = 0; i < pa.count; i++) { const a = Math.atan2(pa.getZ(i), pa.getX(i)); const k = Math.floor(((a + Math.PI) / TAU) * 16) % 2; const c = new THREE.Color(k ? 0x7a4bd8 : 0xf4f0e6); cols.push(c.r, c.g, c.b); }
    cone.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    const m = new THREE.Mesh(cone, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })); m.castShadow = true; g.add(m);
    const pool = new THREE.Mesh(new THREE.CircleGeometry(R, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x120a22, transparent: true, opacity: 0.35, depthWrite: false })); pool.position.y = 0.03; g.add(pool);
    const knob = kit.sphere(0.12, 0xffd23f); knob.position.y = 3.15; g.add(knob);
    return g;
  },
  // p1_collide: + the canopy cone (a parasol you can see the top of is a roof you can land on; the shade under it stays clear)
  (part) => { const R = num(part, 'radius', 3); return [cyl(0.1, 2.7), { shape: 'cyl', offset: [0, 2.4, 0], radius: R, h: 0.8, top: (u, v) => 1 - Math.min(1, Math.hypot(u, v)), bottom: (u, v) => Math.max(0, 1 - Math.min(1, Math.hypot(u, v)) - 0.15), flags: { solid: true } }]; },
  { tags: ['shade', 'shadow', 'umbrella'], create: (part, ctx) => new ShadeEnt(part, ctx, 'shade'), props: { radius: { type: 'number', label: 'Shade radius (m)', default: 3, min: 1, max: 8, step: 0.5, tip: 'Size of the shadow pool under the canopy' } } });
const lampPost = simple('suit_lamp', 'Sentry Lamp', 'A bright lamp: its light pool throws Umbra out of the shade and lights up the night. A channel can switch it', [1, 4, 1], 'none',
  (part, kit) => {
    const g = kit.group(), R = num(part, 'radius', 3);
    const pole = kit.cyl(0.08, 0.12, 3.6, 0x2a2a3a, 10); g.add(pole);
    const head = kit.cone(0.4, 0.35, 0x2a2a3a, 14); head.position.y = 3.6; g.add(head);
    const bulb = kit.sphere(0.2, kit.glow(0xfff0a0)); bulb.position.y = 3.35; bulb.name = 'bulb'; g.add(bulb);
    const pool = new THREE.Mesh(new THREE.CircleGeometry(R, 32).rotateX(-Math.PI / 2), kit.glow(0xfff6c8, { opacity: 0.22 })); pool.position.y = 0.03; bulb.add(pool); pool.position.y = -3.32;
    return g;
  },
  () => [cyl(0.12, 3.6)],
  { tags: ['light', 'lamp', 'night'], create: (part, ctx) => new ShadeEnt(part, ctx, 'light'), props: { radius: { type: 'number', label: 'Light radius (m)', default: 3, min: 1, max: 10, step: 0.5, tip: 'Size of the lit circle' }, channel: { type: 'channel', label: 'Channel', default: '', tip: 'When set, the lamp is only lit while this channel is ON' } } });

// letterbox slot: a wall with a thin slot; only a Foldling passes (its collider turns off for a Foldling nearby)
class Slot extends Mech {
  step(dt, ctx) {
    const p = player(ctx); const fold = p?.suit?.id === 'foldling' || p?.suit?.id === 'umbra' && p.state === 'shade';
    const l = fold ? this.playerLocal() : null; const near = l && Math.abs(l.x) < 2 && Math.abs(l.z) < 1.5;
    const h = this.handle(2); if (h) h.enabled = !near; // the middle section opens for a paper-thin hero
    const s = this.object3D.getObjectByName('slotGlow'); if (s) s.material.opacity = near ? 0.9 : 0.4 + Math.sin(this.t * 3) * 0.15;
  }
}
const slotWall = simple('suit_slot_wall', 'Letterbox Wall', 'A wall with a paper-thin slot: only Foldling (or Umbra as a shadow) slips through', [4, 3, 0.4], 'none',
  (part, kit) => {
    const g = kit.group();
    const lo = kit.roundedBox(4, 1.1, 0.4, 0.06, 0xd8c4a6); g.add(lo);
    const hi = kit.roundedBox(4, 1.7, 0.4, 0.06, 0xd8c4a6); hi.position.y = 1.3; g.add(hi);
    const slot = kit.box(3.2, 0.2, 0.3, 0x1a1a24); slot.position.y = 1.1; g.add(slot);
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.16), kit.glow(0xffffff, { opacity: 0.5 })); glow.position.set(0, 1.2, 0.21); glow.name = 'slotGlow'; glow.material = glow.material.clone(); g.add(glow);
    const brass = kit.box(3.4, 0.08, 0.44, 0xd9b84a); brass.position.y = 1.08; g.add(brass); const b2 = brass.clone(); b2.position.y = 1.3; g.add(b2);
    return g;
  },
  () => [box(0.4, 3, 0.4, [-1.8, 0, 0]), box(0.4, 3, 0.4, [1.8, 0, 0]), box(3.2, 3, 0.4, [0, 0, 0], { tags: ['thinGap'] })],
  { tags: ['thin gap', 'slot', 'paper'], create: (part, ctx) => new Slot(part, ctx) });

class GrowDot extends Mech {
  step(dt, ctx) {
    const p = player(ctx); const l = this.playerLocal(); const near = !!(l && Math.hypot(l.x, l.z) < 1.1 && Math.abs(l.y) < 1.2);
    const d = p?.suit?.id === 'thimble' ? p.suit.data : null;
    if (d) { if (near) { d.atDot = this; hint(ctx, 'suit_growdot', '{action} on a grow dot: shrink or grow (Thimble)'); } else if (d.atDot === this) d.atDot = false; }
    const r = this.object3D.getObjectByName('dotRing'); if (r) { r.rotation.z += dt * (near ? 4 : 1); r.scale.setScalar(1 + Math.sin(this.t * 3) * 0.05); }
  }
}
const growDot = simple('suit_grow_dot', 'Grow Dot', 'A glowing floor dot: a Thimble suit shrinks or grows back only while standing on one (unless the level allows it anywhere)', [1.6, 0.1, 1.6], 'none',
  (part, kit) => {
    const g = kit.group();
    const d = kit.cyl(0.75, 0.8, 0.06, 0xff8ab4, 32); g.add(d);
    const in1 = kit.cyl(0.5, 0.5, 0.07, 0xffffff, 32); g.add(in1);
    const in2 = kit.cyl(0.28, 0.28, 0.08, 0xffe066, 24); g.add(in2);
    const r = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.035, 6, 40, Math.PI * 1.6), kit.glow(0xff8ab4)); r.rotation.x = -Math.PI / 2; r.position.y = 0.06; r.name = 'dotRing'; g.add(r);
    for (const [s, x] of [[0.12, -0.15], [0.2, 0.15]]) { const a = kit.cone(s * 0.6, s, 0x8a4b9a, 3); a.position.set(x, 0.08, 0); g.add(a); }
    return g;
  },
  () => [],
  { tags: ['grow', 'shrink', 'thimble', 'dot'], create: (part, ctx) => new GrowDot(part, ctx) });

const mouseHole = simple('suit_mouse_hole', 'Mouse-Hole Wall', 'A wall with a tiny arched door at the bottom (0.7 m): only a shrunk Thimble fits', [4, 3, 0.5], 'none',
  (part, kit) => {
    const g = kit.group();
    for (const sx of [-1, 1]) { const w = kit.roundedBox(1.7, 3, 0.5, 0.05, 0xe8dcc0); w.position.x = sx * 1.15; g.add(w); }
    const top = kit.roundedBox(0.6, 2.3, 0.5, 0.04, 0xe8dcc0); top.position.y = 0.7; g.add(top);
    const arch = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.05, 8, 20, Math.PI), kit.mat(0x8a5a2e)); arch.position.set(0, 0.42, 0.26); g.add(arch);
    for (const sx of [-1, 1]) { const j = kit.box(0.08, 0.42, 0.1, 0x8a5a2e); j.position.set(sx * 0.3, 0, 0.26); g.add(j); }
    const dark = new THREE.Mesh(new THREE.CircleGeometry(0.3, 16, 0, Math.PI), kit.mat(0x1a1210)); dark.position.set(0, 0.42, 0.24); g.add(dark);
    const darkB = kit.box(0.6, 0.42, 0.02, 0x1a1210); darkB.position.set(0, 0, 0.24); g.add(darkB);
    const mat = kit.box(0.5, 0.02, 0.3, 0xd8342c); mat.position.set(0, 0, 0.45); g.add(mat);
    return g;
  },
  () => [box(1.7, 3, 0.5, [-1.15, 0, 0]), box(1.7, 3, 0.5, [1.15, 0, 0]), box(0.6, 2.3, 0.5, [0, 0.7, 0])],
  { tags: ['mouse hole', 'tiny', 'thimble', 'wall'] });

// glass pane: shatters for Echo Bell rings, Stomper, fizz launches (onHit crush / big)
class Glass extends Mech {
  constructor(part, ctx) { super(part, ctx); this.suitTags = ['glass']; this.broken = 0; }
  onHit(hit) { if (this.broken > 0) return; if (hit && (hit.big || hit.sonic || hit.kind === 'crush' || hit.kind === 'pound')) this._shatter(); }
  onEchoRing() { this._shatter(); }
  _shatter() {
    this.broken = num(this.part, 'regrow', 0) || -1; this.setCollidersEnabled(false); this.object3D.visible = false;
    this.sfx('glass', { pitch: 1.1 }); this.sfx('break'); this.burst('ice', toWorld(this, 0, 1.2, 0), { count: 24, speed: 4 });
    signal(this.ctx, str(this.part, 'out', ''), true);
  }
  step(dt) { if (this.broken > 0) { this.broken -= dt; if (this.broken <= 0) { this.broken = 0; this.setCollidersEnabled(true); this.object3D.visible = true; this.burst('sparkle', toWorld(this, 0, 1.2, 0), { count: 12, color: 0xbfeaff }); } } }
}
const glassPane = simple('suit_glass_pane', 'Glass Pane', 'A tall glass panel: Echo Bell\'s ring, Stomper and ground pounds shatter it', [2, 2.6, 0.2], 'none',
  (part, kit) => {
    const g = kit.group();
    const fr = kit.roundedBox(2, 0.14, 0.22, 0.03, 0x5d6673); g.add(fr); const ft = fr.clone(); ft.position.y = 2.46; g.add(ft);
    for (const sx of [-1, 1]) { const s = kit.box(0.12, 2.6, 0.22, 0x5d6673); s.position.x = sx * 0.94; g.add(s); }
    const gl = new THREE.Mesh(new THREE.BoxGeometry(1.76, 2.32, 0.06), kit.mat(0xbfeaff, { transparent: true, opacity: 0.4 })); gl.position.y = 1.3; g.add(gl);
    for (const [x, y, r] of [[-0.5, 1.9, 0.5], [0.3, 0.8, 0.35]]) { const sh = kit.box(0.05, r, 0.07, 0xffffff); sh.position.set(x, y, 0); sh.rotation.z = 0.6; g.add(sh); }
    return g;
  },
  () => [box(2, 2.6, 0.22, [0, 0, 0], { tags: ['glass'] })],
  { tags: ['glass', 'window', 'breakable'], create: (part, ctx) => new Glass(part, ctx), props: { regrow: { type: 'number', label: 'Repairs after (s)', default: 0, min: 0, max: 60, step: 1, tip: 'Seconds until the glass is whole again. 0 = stays broken' }, out: { type: 'channel', label: 'Break channel', default: '', tip: 'Turned ON when the glass shatters' } } });

// phase block: a ghost outline that turns solid for 4 s when an Echo Bell rings nearby (or while its channel is ON)
class Phase extends Mech {
  constructor(part, ctx) { super(part, ctx); this.solidT = 0; this.mesh = this.object3D.getObjectByName('phase'); this.setCollidersEnabled(false); }
  onEchoRing() { this.solidT = num(this.part, 'time', 4); this.sfx('bell', { pitch: 1.6, volume: 0.4 }); }
  step(dt, ctx) {
    const ch = str(this.part, 'channel', ''); const chOn = ch && sigOn(ctx, ch);
    if (this.solidT > 0) this.solidT -= dt;
    const on = this.solidT > 0 || chOn;
    if (on !== this._on) { this._on = on; this.setCollidersEnabled(on); }
    if (this.mesh) { const blink = this.solidT > 0 && this.solidT < 1 ? (Math.floor(this.solidT * 10) % 2 ? 0.5 : 1) : 1; this.mesh.material.opacity = on ? 0.92 * blink : 0.16 + Math.sin(this.t * 2.5) * 0.06; }
  }
}
const phaseBlock = simple('suit_phase_block', 'Phase Block', 'A ghostly outline block: solid for 4 s after an Echo Bell rings within 8 m, or while its channel is ON', [2, 2, 2], 'xyz',
  (part, kit) => {
    const g = kit.group();
    const m = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2).translate(0, 1, 0), new THREE.MeshLambertMaterial({ color: 0xd8b8ff, transparent: true, opacity: 0.2, depthWrite: false })); m.name = 'phase'; g.add(m);
    const e = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(2.02, 2.02, 2.02).translate(0, 1, 0)), new THREE.LineBasicMaterial({ color: 0xb98cff })); g.add(e);
    const bell = kit.cone(0.25, 0.3, kit.glow(0xffd23f), 12); bell.userData.passable = "Echo hologram"; bell.position.y = 0.85; g.add(bell);
    return g;
  },
  () => [box(2, 2, 2, [0, 0, 0])],
  { tags: ['phase', 'ghost', 'hidden', 'echo'], create: (part, ctx) => new Phase(part, ctx), props: { time: { type: 'number', label: 'Solid for (s)', default: 4, min: 1, max: 30, step: 0.5, tip: 'Seconds it stays solid after a ring' }, channel: { type: 'channel', label: 'Channel', default: '', tip: 'Also solid while this channel is ON (optional)' } } });

// ice block: Ember melts it on touch (also a flare dash)
class IceBlock extends Mech {
  constructor(part, ctx) { super(part, ctx); this.meltable = true; this.suitTags = ['ice']; this.melt = 0; }
  onEmber() { if (this.melt) return; this.melt = 0.6; this.sfx('steam'); this.sfx('splash', { pitch: 1.4 }); }
  onHit(hit) { if (hit?.element === 'fire' || hit?.kind === 'fire') this.onEmber(); }
  step(dt) {
    if (this.melt > 0) {
      this.melt -= dt; const k = Math.max(0, this.melt / 0.6); this.object3D.scale.y = Math.max(0.05, k) * (this.scale?.y || 1);
      if ((this._b = (this._b || 0) - dt) <= 0) { this._b = 0.08; this.burst('splash', toWorld(this, 0, 1, 0), { count: 3, speed: 2 }); }
      if (this.melt <= 0) { this.melt = -1; this.setCollidersEnabled(false); this.object3D.visible = false; this.regrowT = num(this.part, 'regrow', 0); signal(this.ctx, str(this.part, 'out', ''), true); }
    } else if (this.melt < 0 && this.regrowT > 0) { this.regrowT -= dt; if (this.regrowT <= 0) { this.melt = 0; this.setCollidersEnabled(true); this.object3D.visible = true; this.object3D.scale.y = this.scale?.y || 1; } }
  }
}
const iceBlock = simple('suit_ice_block', 'Melt-Ice Block', 'A clear block of ice: Ember melts it with a touch or a flare dash. Rime\'s frozen things look like this too', [2, 2, 2], 'xyz',
  (part, kit) => {
    const g = kit.group();
    const m = kit.roundedBox(2, 2, 2, 0.14, kit.mat(0xbfeeff, iceSurface(0.75))); g.add(m);
    const core = kit.roundedBox(1.3, 1.3, 1.3, 0.2, kit.mat(0x8fd8ff, { transparent: true, opacity: 0.5 })); core.position.y = 0.35; core.renderOrder = -1; g.add(core);
    for (const [x, y, z] of [[-0.6, 1.6, 1.01], [0.5, 0.5, 1.01]]) { const s = kit.box(0.4, 0.06, 0.02, 0xffffff); s.position.set(x, y, z); s.rotation.z = 0.5; g.add(s); }
    return g;
  },
  () => [box(2, 2, 2, [0, 0, 0], { ice: true, tags: ['ice'] })],
  { tags: ['ice', 'melt', 'ember', 'frozen'], create: (part, ctx) => new IceBlock(part, ctx), props: { regrow: { type: 'number', label: 'Refreezes after (s)', default: 0, min: 0, max: 60, step: 1, tip: 'Seconds until the block is back. 0 = melted for good' }, out: { type: 'channel', label: 'Melt channel', default: '', tip: 'Turned ON when the block melts' } } });

// torch: an unlit brazier Ember lights by passing; ON channel while lit
class SuitTorch extends Mech {
  constructor(part, ctx) { super(part, ctx); this.flame = this.object3D.getObjectByName('flame'); this.lit = bool(part, 'lit', false); if (this.flame) this.flame.visible = this.lit; }
  onEmber() { this.light(true); }
  onHit(hit) { if (hit?.element === 'fire' || hit?.kind === 'fire') this.light(true); else if (hit?.element === 'water' || hit?.element === 'ice') this.light(false); }
  light(on) {
    if (this.lit === on) return; this.lit = on; this._emberLit = on; if (this.flame) this.flame.visible = on;
    this.sfx(on ? 'fire' : 'steam'); this.burst(on ? 'fire' : 'smoke', toWorld(this, 0, 1.4, 0), { count: 10 });
    signal(this.ctx, chan(this.part, 'channel', ''), on);
  }
  step(dt) { if (this.flame && this.lit) { const k = 1 + Math.sin(this.t * 17) * 0.1 + Math.sin(this.t * 7.3) * 0.08; this.flame.scale.set(1, k, 1); if ((this._f = (this._f || 0) - dt) <= 0) { this._f = 0.25; this.burst('fire', toWorld(this, 0, 1.55, 0), { count: 1, size: 0.25 }); } } }
}
const torch = simple('suit_torch', 'Brazier Torch', 'An iron brazier: Ember lights it by running past (it turns its channel ON) and each lit torch refills the flare dash', [0.8, 1.6, 0.8], 'none',
  (part, kit) => {
    const g = kit.group();
    const leg = kit.cyl(0.07, 0.12, 1.1, 0x3a3a44, 8); g.add(leg);
    const foot = kit.cyl(0.3, 0.36, 0.1, 0x3a3a44, 12); g.add(foot);
    const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.36, 16, 8, 0, TAU, Math.PI / 2, Math.PI / 2), kit.mat(0x5d6673, { side: THREE.DoubleSide })); bowl.position.y = 1.35; g.add(bowl);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.04, 6, 20), kit.mat(0xd9b84a)); rim.rotation.x = Math.PI / 2; rim.position.y = 1.35; g.add(rim);
    const coal = kit.blob(0.22, 0x2a1a12, undefined, 1.4, 0.4, 1.4); coal.position.y = 1.2; g.add(coal);
    const fl = new THREE.Group(); fl.name = 'flame'; fl.position.y = 1.3; g.add(fl);
    for (const [x, h, c] of [[0, 0.6, 0xffd23f], [-0.12, 0.42, 0xff8a1a], [0.13, 0.45, 0xff5a1a]]) { const f = kit.cone(0.13, h, kit.glow(c), 8); f.position.x = x; fl.add(f); }
    return g;
  },
  () => [cyl(0.36, 1.4)],
  { tags: ['torch', 'brazier', 'fire', 'ember', 'light'], create: (part, ctx) => new SuitTorch(part, ctx), props: { lit: { type: 'bool', label: 'Starts lit', default: false, tip: 'Burning from the start' }, channel: { type: 'channel', label: 'Channel', default: 'A', tip: 'ON while the torch burns: open doors when every torch is lit' } } });

// mirror line (Twinling): the twin appears mirrored across this line
class Mirror extends Mech {
  mirrorLine() { const nx = Math.sin(this.yaw), nz = Math.cos(this.yaw); return { x: this.pos.x, z: this.pos.z, nx, nz }; }
  step(dt) { const p = this.object3D.getObjectByName('mPlane'); if (p) p.material.opacity = 0.18 + Math.sin(this.t * 2) * 0.06; }
}
const mirrorLine = simple('suit_mirror_line', 'Mirror Line', 'A shimmering line on the floor: a Twinling suit\'s twin copies your moves mirrored across it. Turn it to set the mirror', [8, 3, 0.3], 'none',
  (part, kit) => {
    const L = num(part, 'length', 8), g = kit.group();
    const strip = kit.box(L, 0.04, 0.3, kit.glow(0xd8c8ff)); g.add(strip);
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(L, 3), new THREE.MeshBasicMaterial({ color: 0xd8c8ff, transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false })); pl.position.y = 1.5; pl.name = 'mPlane'; g.add(pl);
    for (const sx of [-1, 1]) { const p = kit.cyl(0.08, 0.1, 3, 0xfaf6ec, 10); p.position.x = sx * L / 2; g.add(p); const k = kit.sphere(0.12, kit.glow(0xb98cff)); k.position.set(sx * L / 2, 3, 0); g.add(k); }
    return g;
  },
  (part) => { const L = num(part, 'length', 8); return [cyl(0.1, 3, [-L / 2, 0, 0]), cyl(0.1, 3, [L / 2, 0, 0])]; },
  { tags: ['mirror', 'twin', 'line'], create: (part, ctx) => new Mirror(part, ctx), props: { length: { type: 'number', label: 'Length (m)', default: 8, min: 2, max: 40, step: 1, tip: 'Width of the mirror plane between its posts' } } });

// bramble: a plant patch that hurts anyone but a Thornvine wearer (who can also climb bramble walls)
class Bramble extends Mech {
  constructor(part, ctx) { super(part, ctx); this.suitTags = ['plant', 'thorn']; this.cd = 0; }
  step(dt, ctx) {
    if (this.cd > 0) { this.cd -= dt; return; }
    const p = player(ctx); if (!p || p.dead) return; if (p.suit?.id === 'thornvine') return;
    const l = this.playerLocal(); const sx = (this.scale?.x || 1) * 2, sz = (this.scale?.z || 1) * 2;
    if (l && Math.abs(l.x) * (this.scale?.x || 1) < sx / 2 + 0.2 && Math.abs(l.z) * (this.scale?.z || 1) < sz / 2 + 0.2 && l.y < 1.1 && l.y > -0.3) { try { p.hurt(1, { from: this, reason: 'thorns' }); } catch (e) {} this.cd = 0.6; }
  }
}
const bramble = simple('suit_bramble', 'Bramble Patch', 'A thorny hedge: hurts to touch, but Thornvine walks and climbs it freely. Scale it into walls to climb', [2, 1, 2], 'xyz',
  (part, kit) => {
    const g = kit.group(); const sc = part.scale || [1, 1, 1];
    const base = kit.roundedBox(2,1,2,.16,0x2f6b2a); g.add(base);
    const n = Math.min(24, Math.max(6, Math.round(8 * (sc[0] || 1) * (sc[2] || 1))));
    for (let i = 0; i < n; i++) { const a = i * 2.39996, r = (i * 0.618 % 1) * 0.85; const b = kit.blob(0.35, i % 2 ? 0x3f8a2a : 0x2f6b2a, undefined, 1, 0.8, 1); b.position.set(Math.cos(a) * r, 0.3 + (i % 3) * 0.12, Math.sin(a) * r); g.add(b); const t = kit.cone(0.04, 0.16, 0xd8c4a6, 4); t.position.set(Math.cos(a) * (r + 0.3), 0.55 + (i % 3) * 0.12, Math.sin(a) * (r + 0.3)); t.rotation.z = Math.cos(a) * 1.2; t.rotation.x = -Math.sin(a) * 1.2; g.add(t); }
    for (let i = 0; i < 4; i++) { const b = kit.sphere(0.06, 0xb5285a); b.position.set(Math.cos(i * 1.7) * 0.6, 0.75, Math.sin(i * 1.7) * 0.6); g.add(b); }
    return g;
  },
  () => [box(2, 1, 2, [0, 0, 0], { tags: ['plant', 'thorn'] })],
  { tags: ['bramble', 'thorn', 'hedge', 'plant', 'hazard'], create: (part, ctx) => new Bramble(part, ctx) });

const helpers = [soilBed, metalPanel, wire, hookRing, clingCeil, shadeCanopy, lampPost, slotWall, growDot, mouseHole, glassPane, phaseBlock, iceBlock, torch, mirrorLine, bramble];
for (const h of helpers) for (const [k, s] of Object.entries(h.props || {})) if (s && !s.tip) s.tip = `${s.label || k}`;

// ------------------------------------------------------------------ showcase: Suit Up Park
// A ring of 24 suit stations around a plaza, each with a small course made of the helper parts that suit needs, plus a
// wardrobe, a stripper gate and signs. Level settings: suits are kept through checkpoints and pop out when swapped.
function buildShowcase() {
  const P = []; let n = 0;
  const add = (type, pos, o = {}) => { P.push({ id: 'sui' + ++n, type, pos: pos.map((v) => +(+v).toFixed(2)), rot: 0, yaw: o.yaw || 0, scale: o.scale || [1, 1, 1], props: o.props || {} }); return P[P.length - 1]; };
  add('ground_slab', [0, 0, 0], { scale: [11, 1, 11] });
  add('start', [0, 1, 6], { yaw: 180 });
  add('suit_wardrobe', [0, 1, -4], { props: { suits: '' } });
  add('signpost', [3, 1, 3], { scale: [1.3, 1.3, 1.3], yaw: 200, props: { text: 'Suit Up Park: try every power suit. Hits take the suit off!' } });
  add('suit_stripper', [0, 1, 14], { props: { width: 4 } });
  add('checkpoint', [0, 1, 18]);
  // 24 stations on two rings
  const station = (i, id) => {
    const ring = i < 12 ? 0 : 1, k = i % 12, R = ring ? 34 : 20, a = (k / 12) * TAU + (ring ? TAU / 24 : 0);
    const x = Math.sin(a) * R, z = -Math.cos(a) * R, yaw = (a * 180) / Math.PI + 180, fx = Math.sin(a), fz = -Math.cos(a);
    const tx = -fz, tz = fx; // tangent
    const at = (f, s, y = 1) => [x + fx * f + tx * s, y, z + fz * f + tz * s];
    add(suitPid(id), at(0, 0), { props: { respawn: 4 } });
    const sign = add('signpost', at(-2, 2.2), { yaw, props: { text: `${SUITS[id].label}: ${SUITS[id].verb.split(/[:.;]/)[0]}` } }); void sign;
    const C = (f, s, y) => at(f, s, y);
    switch (id) {
      case 'springtail': add('block', C(5, 0, 1), { scale: [2, 3, 2], props: { color: '#7ad94a', pattern: 'checker' } }); add('coin', C(5, 0, 8.6)); break;
      case 'gecko': add('block', C(5, 0, 1), { yaw, scale: [3, 4, 0.5], props: { color: '#3ccf8e', pattern: 'stone' } }); add('coin', C(5, 0, 10)); add('suit_cling_ceiling', C(8, 0, 5), { yaw, scale: [1, 1, 1] }); break;
      case 'drillmole': add('suit_soil_bed', C(5, 0, 1), { yaw, scale: [1.5, 1, 1.5] }); add('coin', C(5, 0, 2.5)); break;
      case 'kite': add('block', C(4, 0, 1), { scale: [1.5, 4, 1.5], props: { color: '#ff5a5f' } }); add('coin', C(12, 0, 4)); break;
      case 'anchor': add('water', C(6, 0, 1), { yaw, scale: [1.2, 1.2, 1.2] }); add('coin', C(6, 0, 1.4)); break;
      case 'bubble': for (let s = -1; s <= 1; s++) add('spikes', C(5 + s * 2, 0, 1), { yaw }); add('coin', C(7, 0, 2.5)); break;
      case 'ember': add('suit_torch', C(4, -1.5, 1), { yaw, props: { channel: 'emberDoor' } }); add('suit_ice_block', C(7, 0, 1), { yaw }); add('coin', C(9, 0, 1.6)); break;
      case 'rime': add('water', C(7, 0, 0.6), { yaw, scale: [2, 0.4, 1.2] }); add('coin', C(7, 0, 2)); break;
      case 'sparkplug': add('suit_wire', C(6, 0, 1), { yaw: yaw + 90, props: { length: 10, height: 3 } }); add('coin', C(6, 4, 4.6)); break;
      case 'lodestone': add('suit_metal_panel', C(5, 0, 1), { yaw, scale: [1.5, 2, 1] }); add('suit_metal_panel', C(7, 0, 5), { yaw, scale: [2, 1.5, 1] }); add('coin', C(6, 0, 6.5)); break;
      case 'umbra': add('suit_shade_canopy', C(5, 0, 1), { yaw }); add('suit_lamp', C(9, 0, 1), { yaw }); add('coin', C(5, 0, 1.5)); break;
      case 'foldling': add('suit_slot_wall', C(5, 0, 1), { yaw }); add('coin', C(7, 0, 1.6)); break;
      case 'thimble': add('suit_grow_dot', C(3, 0, 1.02), { yaw }); add('suit_mouse_hole', C(6, 0, 1), { yaw }); add('coin', C(8, 0, 1.4)); break;
      case 'stomper': add('block', C(5, 0, 1), { yaw, scale: [1, 1, 1], props: { color: '#8c5ad8', pattern: 'checker' } }); add('suit_glass_pane', C(8, 0, 1), { yaw }); break;
      case 'lasher': add('suit_hook_ring', C(5, 0, 1), { yaw }); add('suit_hook_ring', C(10, 0, 1), { yaw }); add('coin', C(7.5, 0, 4)); break;
      case 'fizzrocket': add('block', C(6, 0, 1), { yaw, scale: [2, 4, 2], props: { color: '#ff3a6a' } }); add('coin', C(6, 0, 10.6)); break;
      case 'ticktock': add('logic_pressure_plate', C(5, 0, 1), { yaw, props: { out: 'tock' } }); add('coin', C(8, 0, 1.6)); break;
      case 'twinling': add('suit_mirror_line', C(5, 0, 1.02), { yaw }); add('coin', C(8, 0, 1.6)); break;
      case 'lilyhop': add('water', C(7, 0, 0.6), { yaw, scale: [2, 0.4, 1.2] }); add('coin', C(7, 0, 4)); break;
      case 'nimbus': add('block', C(10, 0, 1), { yaw, scale: [1.5, 3, 1.5], props: { color: '#f4f8ff' } }); add('coin', C(10, 0, 7.8)); break;
      case 'pillbug': add('ramp', C(6, 0, 1), { yaw: yaw + 180 }); add('coin', C(9, 0, 3)); break;
      case 'thornvine': add('suit_soil_bed', C(4, 0, 1), { yaw }); add('suit_bramble', C(8, 0, 1), { yaw, scale: [1.5, 3, 0.5] }); add('coin', C(8, 0, 8)); break;
      case 'echobell': add('suit_phase_block', C(5, 0, 1), { yaw }); add('suit_phase_block', C(7, 0, 3), { yaw }); add('coin', C(7, 0, 5.6)); add('suit_glass_pane', C(3, 2.5, 1), { yaw }); break;
      case 'orbit': add('block', C(6, 0, 6), { yaw, scale: [3, 0.5, 3], props: { color: '#2a2a6a', pattern: 'stone' } }); add('coin', C(6, 0, 5.2)); break;
      default: break;
    }
  };
  CORE_SUIT_IDS.forEach((id, i) => station(i, id)); // built-in suits only: franchise suits load with their chunk (no station)
  // stripper section reward: a goal star past the gate (played without suits)
  add('goal_star', [0, 1, 24]);
  for (const [x, z] of [[-14, 10], [14, 10], [-30, 30], [30, 30], [-42, -10], [42, -10], [0, -44]]) add('tree', [x, 1, z]);
  for (const [x, z] of [[-6, 6], [6, 6], [-8, -8], [8, -8]]) add('flowers', [x, 1, z]);
  for (const [x, z] of [[-4, 2], [4, 2]]) add('lamp_post', [x, 1, z]);
  return {
    version: 1, name: 'Suit Up Park', franchise: 'meadow',
    settings: { sky: 'day', killY: -20, timeLimit: 0, gravity: 1, objectiveMode: 'all', objectives: [{ type: 'reach_goal', label: 'Try the suits, then walk through the Suit Stripper and grab the Goal Star' }] },
    ext: { suits: { hitsToLose: 1, keepOnCheckpoint: true, popOut: true } },
    parts: P,
  };
}
let _sc = null;
export const suitsShowcase = () => (_sc ||= buildShowcase());
export const SUIT_HELPER_IDS = helpers.map((h) => h.id);

// Some themed suits use their own maker pickup ids. A dropped suit
// still needs the normal six-second pickup behaviour after a swap.
const droppedId = part => Object.hasOwn(SUITS,part.props?.suitId) ? part.props.suitId : 'springtail';
const droppedSuit = {
  id:'dropped_costume', hidden:true, category:'powerups', label:'Dropped costume',
  size:[1.4,1.5,1.4], scaleMode:'none', colliders:()=>[sensorCyl(.7,1.4)],
  buildMesh:(part,kit)=>capsuleMesh(kit,droppedId(part)),
  create:(part,ctx)=>new SuitPickup(part,ctx,droppedId(part))
};
export default [...pickups, droppedSuit, wardrobe, stripper, ...helpers];
