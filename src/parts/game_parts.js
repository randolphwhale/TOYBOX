// V1-09 Game-layer parts (PLAN3 3.7, mech_world 10.2). Imported by src/franchises/meadow/index.js.
//   entry_point    a named arrival spot: doors / link targets 'game:<levelId>#<name>' put the hero here, facing the arrow. Invisible in play.
//   progress_door  a Level Door for games: leads to one of the game's levels (props.target = level id, props.entrance optional). A plaque
//                  above shows the level name, stars earned / total and a tick once cleared; while the level is locked the door is barred
//                  and says what it needs ("Needs 3 ★"). Coming back out of that level puts you in front of this door.
//                  Outside a running game it still works as a Level Link to a saved level or showcase (same targets as link_door).
//   bonus_star     a star that does not end the level: each one adds a star to the level's total in the save (set a $pid so it stays
//                  collected; the editor assigns one automatically, and the game layer gives one to any that lack it).
//   star_gate      bars across a path that drop once the save holds N stars (in a game) or N stars were collected (in a single level).
import { fitLine } from '../gfx/signText.js';
import * as THREE from 'three';
import { Mech, num, str, bool, toLocal } from './mech_util.js';
import { Collectible, toWorld, burst, sound } from '../gfx/partkit.js';
import { box, sensorCyl } from '../collision/shapes.js';
import { fitHubLabel, activeRunner, describeTarget, travelVia, goneThrough, snapshotCarry, ensureHub, targetOptions } from '../systems/hub.js';

const hasDom = () => typeof document !== 'undefined' && !!document.createElement && !document.__qaStub;
const css = (c) => '#' + ((c ?? 0) >>> 0).toString(16).padStart(6, '0').slice(-6);
const lighten = (c, k) => new THREE.Color(c).lerp(new THREE.Color(0xffffff), k).getHex();
const darken = (c, k) => new THREE.Color(c).lerp(new THREE.Color(0x000000), k).getHex();
function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
function fit(g, text, max, size, weight = 900) { return fitLine(g, text, max, { size, min: Math.max(16, Math.round(size * 0.5)), weight }).text; } // fx_signs: shrink, then "…"

// plaque: {title, line2, color, locked, cleared}; cached by content
const plaqueMats = new Map();
function plaqueSprite(info) {
  if (!hasDom()) return null;
  const key = JSON.stringify(info);
  let m = plaqueMats.get(key);
  if (!m) {
    const c = document.createElement('canvas'); c.width = 640; c.height = 220; const g = c.getContext('2d');
    const col = css(info.color);
    g.fillStyle = '#00000055'; rr(g, 18, 30, 604, 160, 44); g.fill();
    g.fillStyle = info.locked ? '#3a3350' : '#2b1e16'; rr(g, 12, 14, 616, 164, 44); g.fill();
    g.lineWidth = 9; g.strokeStyle = info.locked ? '#8d86a6' : col; rr(g, 12, 14, 616, 164, 44); g.stroke();
    // badge
    g.fillStyle = info.locked ? '#8d86a6' : info.cleared ? '#52c76a' : col; g.beginPath(); g.arc(96, 96, 56, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    if (info.locked) { g.fillStyle = '#ffd23f'; rr(g, 72, 92, 48, 38, 8); g.fill(); g.lineWidth = 9; g.strokeStyle = '#ffd23f'; g.beginPath(); g.arc(96, 90, 15, Math.PI, 0); g.stroke(); g.fillStyle = '#5a3200'; g.fillRect(92, 102, 8, 14); }
    else { g.font = '900 60px system-ui, sans-serif'; g.fillText(info.cleared ? '✔' : '★', 96, 100); }
    g.textAlign = 'left'; g.fillStyle = '#fff'; g.fillText(fit(g, info.title, 440, 50), 172, info.line2 ? 74 : 96);
    if (info.line2) { g.fillStyle = info.locked ? '#d8d0f0' : '#ffdcae'; g.fillText(fit(g, info.line2, 440, 34, 800), 174, 126); }
    g.fillStyle = info.locked ? '#3a3350' : '#2b1e16'; g.beginPath(); g.moveTo(300, 177); g.lineTo(340, 177); g.lineTo(320, 206); g.closePath(); g.fill();
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    m = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
    plaqueMats.set(key, m);
  }
  const s = new THREE.Sprite(m); s.scale.set(4.2, 1.44, 1); s.name = 'plaque'; s.renderOrder = 3; s.raycast = () => {}; s.userData.noClone = true;
  return fitHubLabel(s);
}

// ------------------------------------------------------------------ entry_point
const ARROW = (() => { const s = new THREE.Shape(); s.moveTo(-0.18, -0.3); s.lineTo(0.18, -0.3); s.lineTo(0.18, 0.02); s.lineTo(0.36, 0.02); s.lineTo(0, 0.42); s.lineTo(-0.36, 0.02); s.lineTo(-0.18, 0.02); s.closePath(); return s; })();
class EntryPoint extends Mech {
  constructor(part, ctx) { super(part, ctx); this.object3D.visible = false; this.name = str(part, 'name', 'entrance').trim() || 'entrance'; }
}
const entryPoint = {
  id: 'entry_point', category: 'logic', label: 'Entrance', tier: 0, tags: ['entrance', 'arrival', 'spawn', 'door', 'game', 'hub', 'link', 'warp target'],
  description: 'A named arrival spot. A door that arrives here puts the hero on it, facing the arrow. Invisible in play',
  size: [1.4, 0.3, 1.4], scaleMode: 'none',
  props: { name: { type: 'text', label: 'Entrance name', default: 'door1', tip: 'Doors and links pick this name to arrive here (for example "from-castle")' } },
  buildMesh: (part, kit) => {
    const g = kit.group();
    const pad = kit.cyl(0.7, 0.72, 0.1, 0xff7aa8, 28); g.add(pad);
    const ring = kit.torus(0.62, 0.05, 0xffffff); ring.rotation.x = Math.PI / 2; ring.position.y = 0.11; g.add(ring);
    const arrow = new THREE.Mesh(new THREE.ShapeGeometry(ARROW), kit.glow(0xffffff)); arrow.rotation.x = -Math.PI / 2; arrow.position.y = 0.13; g.add(arrow);
    const post = kit.cyl(0.04, 0.04, 1.2, 0xffffff, 8); post.position.set(0.55, 0.1, -0.35); g.add(post);
    const flag = kit.box(0.45, 0.3, 0.04, 0xff7aa8); flag.position.set(0.32, 1.0, -0.35); g.add(flag);
    const sp = plaqueSprite({ title: str(part, 'name', 'door1') || 'entrance', line2: 'Entrance', color: 0xff7aa8 });
    if (sp) { sp.position.set(0, 1.9, 0); sp.scale.multiplyScalar(0.55); g.add(sp); }
    return g;
  },
  create: (part, ctx) => new EntryPoint(part, ctx),
};

// ------------------------------------------------------------------ progress_door
const DW = 2.6, DH = 3.4, DD = 0.9;
function doorInfoFor(part, ctx) {
  const target = str(part, 'target', '').trim(); const custom = str(part, 'label', '').trim();
  const R = ctx ? activeRunner(ctx) : null;
  if (R && R.levelExists(target)) {
    const d = R.doorInfo(target);
    return { game: true, ok: true, locked: !d.unlocked, title: custom || d.name, line2: !d.unlocked ? d.reason : d.cleared ? `★ ${d.stars} / ${d.starsMax}  ·  Cleared` : `★ ${d.stars} / ${d.starsMax}`, cleared: d.cleared, reason: d.reason, color: d.color ?? num(part, 'color', 0x9b6bff) };
  }
  if (/^[A-Za-z0-9_-]+$/.test(target) && !R) {
    // editor / single level: either a game level id (unknown here) or a showcase / saved level name
    const dd = describeTarget(target);
    return { game: false, ok: dd.ok, locked: false, title: custom || (dd.ok ? dd.label : target), line2: dd.ok ? dd.sub : 'Game level: opens in the game', color: num(part, 'color', 0x9b6bff) };
  }
  if (!target) return { game: false, ok: false, locked: false, title: custom || 'Door', line2: 'Leads nowhere', color: num(part, 'color', 0x9b6bff) };
  const dd = describeTarget(target);
  return { game: false, ok: dd.ok, locked: false, title: custom || dd.label, line2: dd.sub, color: num(part, 'color', 0x9b6bff) };
}
function progressDoorMesh(part, kit, info) {
  info = info || doorInfoFor(part, null);
  const col = info.color ?? num(part, 'color', 0x9b6bff), stone = 0xe9dcc6, stoneD = 0xb9a888, gold = 0xffd23f;
  const g = kit.group();
  // stepped plinth and an arched stone frame
  const step = kit.roundedBox(DW + 1.2, 0.18, DD + 1.2, 0.06, stoneD); g.add(step);
  for (const sx of [-1, 1]) {
    const p = kit.roundedBox(0.5, DH - 0.4, DD, 0.08, stone); p.position.set(sx * (DW / 2 + 0.05), 0.18, 0); g.add(p);
    const cap = kit.roundedBox(0.66, 0.24, DD + 0.16, 0.06, stoneD); cap.position.set(sx * (DW / 2 + 0.05), DH - 0.3, 0); g.add(cap);
    const lampM = kit.sphere(0.16, info.locked ? 0x8d86a6 : gold, { emissive: info.locked ? 0x000000 : 0x6a4a00 }); lampM.position.set(sx * (DW / 2 + 0.05), DH, 0.0); lampM.castShadow = false; lampM.name = 'lamp' + (sx > 0 ? 'R' : 'L'); g.add(lampM);
  }
  const arch = kit.mesh(new THREE.TorusGeometry(DW / 2 + 0.05, 0.26, 10, 24, Math.PI), stone); arch.position.set(0, DH - 0.5, 0); arch.scale.z = DD / 0.52; g.add(arch);
  const key = kit.roundedBox(0.5, 0.56, DD + 0.1, 0.08, col); key.position.set(0, DH + 0.62, 0); g.add(key);
  // the doorway: a glowing swirl when open, two wooden leaves with bars when locked
  const inner = kit.group(); inner.name = 'inner'; inner.position.set(0, 0.18, 0); g.add(inner);
  const back = kit.box(DW - 0.1, DH - 0.6, 0.12, darken(col, 0.55)); back.position.set(0, 0, -0.2); inner.add(back);
  const top = kit.mesh(new THREE.CircleGeometry(DW / 2 - 0.05, 24, 0, Math.PI), kit.mat(darken(col, 0.55))); top.position.set(0, DH - 0.68, -0.13); inner.add(top);
  const sw = kit.mesh(new THREE.CircleGeometry(1.05, 32), kit.glow(lighten(col, 0.25), { transparent: true, opacity: 0.85, side: THREE.DoubleSide })); sw.name = 'swirl'; sw.position.set(0, 1.45, -0.1); sw.scale.set(1, 1.35, 1); inner.add(sw);
  const sw2 = kit.mesh(new THREE.RingGeometry(0.35, 0.62, 5, 1), kit.glow(0xffffff, { transparent: true, opacity: 0.55, side: THREE.DoubleSide })); sw2.name = 'swirl2'; sw2.position.set(0, 1.45, -0.08); sw2.scale.set(1, 1.35, 1); inner.add(sw2);
  const bars = kit.group(); bars.name = 'bars'; bars.visible = !!info.locked; g.add(bars);
  for (let i = 0; i < 5; i++) { const b = kit.cyl(0.07, 0.07, DH - 0.55, 0x5d6673, 8); b.position.set(-DW / 2 + 0.35 + i * ((DW - 0.7) / 4), 0.18, DD / 2 - 0.05); bars.add(b); }
  for (const y of [0.7, 2.1]) { const r = kit.box(DW - 0.4, 0.12, 0.12, 0x4a525e); r.position.set(0, y, DD / 2 - 0.05); bars.add(r); }
  const pad = kit.roundedBox(1.0, 0.55, 0.16, 0.06, gold); pad.position.set(0, 1.3, DD / 2 + 0.03); bars.add(pad);
  const mat = kit.roundedBox(DW - 0.2, 0.04, 1.2, 0.03, col); mat.position.set(0, 0.18, DD / 2 + 0.6); mat.castShadow = false; g.add(mat);
  const sp = plaqueSprite({ title: info.title, line2: info.line2, color: col, locked: info.locked, cleared: info.cleared });
  if (sp) { sp.position.set(0, DH + 2.0, 0); g.add(sp); }
  return g;
}
class ProgressDoor extends Mech {
  constructor(part, ctx) {
    super(part, ctx);
    this.target = str(part, 'target', '').trim(); this.entrance = str(part, 'entrance', '').trim();
    this.info = doorInfoFor(part, ctx);
    this.look(this.info.game);
    this.armed = false; this.used = false; this.warnT = 0; this.promptR = 4.5; this.promptHeight = DH - .5;
    this.hub = ensureHub(ctx); if (this.target) this.hub?.add(this);
  }
  look(rebuild) {
    if (rebuild) { // with what the save says now (plaque, bars)
      const fresh = progressDoorMesh(this.part, this.ctx.kit, this.info);
      for (const c of [...this.object3D.children]) this.object3D.remove(c);
      for (const c of [...fresh.children]) this.object3D.add(c);
    }
    this.r = { swirl: this.object3D.getObjectByName('swirl'), swirl2: this.object3D.getObjectByName('swirl2'), plaque: this.object3D.getObjectByName('plaque'), bars: this.object3D.getObjectByName('bars') };
    this.unbatchedNodes = new Set([this.r.swirl, this.r.swirl2, this.r.plaque]);
    if (this.r.swirl) this.r.swirl.visible = !this.info.locked && this.info.ok !== false;
    if (this.r.swirl2) this.r.swirl2.visible = !this.info.locked && this.info.ok !== false;
    if (this.info.locked) this.setColEnabled(3, true); else this.setColEnabled(3, false);
    if (this.r.plaque && !this.target && !str(this.part, 'label', '').trim()) this.r.plaque.visible = false; // a door for show says nothing
    this.plY = this.r.plaque?.position.y ?? 0;
  }
  // a star taken in this very level may be the one that opens the door (or be gone again after a death)
  check() {
    const now = doorInfoFor(this.part, this.ctx), was = this.info;
    if (['locked', 'cleared', 'line2', 'title'].every((k) => now[k] === was[k]) && (!this.r.bars || this.r.bars.parent === this.object3D)) return;
    if (this._batched) { try { this.ctx.worldRef._batch.unbatch(this); } catch (e) { /* drawn by itself already */ } }
    this.info = now; this.look(true);
    if (was.locked && !now.locked) { this.sfx('unlock'); this.burst('sparkle', this.world(0, 1.6, 0.4), { count: 30, color: now.color }); }
  }
  arrived() { this.armed = false; }
  promptInfo() {
    const i = this.info;
    return { title: i.title, sub: i.locked ? i.reason || 'Locked' : i.line2 || '', glyph: i.locked ? '✖' : i.cleared ? '✔' : '★', color: i.locked ? 0x8d86a6 : i.color, tag: i.locked ? 'Locked' : i.ok === false ? 'Not linked' : 'Walk in!', closed: i.locked || i.ok === false };
  }
  step(dt, ctx) {
    if (!this.hub || this.hub.disposed) { this.hub = ensureHub(ctx); if (this.target) this.hub?.add(this); }
    if (this.info.game && (this.checkT = (this.checkT || 0) + dt) > 0.4) { this.checkT = 0; this.check(); }
    const r = this.r;
    if (r.swirl?.visible) r.swirl.rotation.z -= dt * 1.5; if (r.swirl2?.visible) r.swirl2.rotation.z += dt * 2.4;
    if (r.plaque) r.plaque.position.y = this.plY + Math.sin(this.t * 1.6 + this.pos.x) * 0.08;
    if (this.warnT > 0) this.warnT -= dt;
    const l = this.playerLocal(); if (!l || this.used) return;
    const ride = this.player.mounted, at = ride?.body && ride.pos ? toLocal(this, ride.pos) : l, reach = at === l ? 0 : (ride.body.radius || 0) * 0.35; // riding, his seat is behind the nose of what he rides
    const inside = Math.abs(at.x) < DW / 2 - 0.25 && at.z < DD / 2 + 0.25 + reach && at.z > -DD / 2 && at.y > -0.6 && at.y < this.promptHeight;
    if (!inside) { if (this.t > 0.4) this.armed = true; return; }
    if (!this.armed || !this.target || this.player?.dead) return;
    if (this.info.locked || this.info.ok === false) {
      if (this.warnT <= 0) { this.warnT = 2.2; this.sfx('empty'); try { ctx.game?.toast?.(this.info.locked ? `${this.info.title}: ${this.info.reason || 'locked'}` : 'This door does not open: choose where it leads in the editor'); } catch (e) {} }
      return;
    }
    const front = this.world(0, 0.2, DD / 2 + 2.6), ahead = this.world(0, 0.2, DD / 2 + 3.6); // return spot: room for the camera
    const yaw = Math.atan2(ahead.x - front.x, ahead.z - front.z);
    this.burst('sparkle', this.world(0, 1.5, 0.2), { count: 26, color: this.info.color }); this.burst('ring', this.world(0, 0.2, 0.4), { size: 1.8, color: this.info.color });
    this.sfx('powerup', { pitch: 1.15 });
    const R = activeRunner(ctx);
    if (this.info.game && R) this.used = R.travelTo('game:' + this.target + (this.entrance ? '#' + this.entrance : ''), { from: { pos: [front.x, front.y, front.z], yaw }, carry: bool(this.part, 'carry', false) ? snapshotCarry(ctx) : null }) !== false;
    else this.used = goneThrough(travelVia(ctx, this.target, { entrance:this.entrance, carry: bool(this.part, 'carry', false), color: this.info.color, title: this.info.title, from: 'door' }), this.target);
    if (!this.used) this.armed = false;
  }
  dispose() { this.hub?.remove?.(this); super.dispose?.(); }
}
const doorProps = {
  target: { type: 'select', label: 'Leads to', default: '', hidden: true }, // hidden: shown together as Leads to (editor/leadsTo.js)
  entrance: { type: 'text', label: 'Arrive at', default: '', hidden: true },
  label: { type: 'text', label: 'Label (blank = level name)', default: '', tip: 'Text on the plaque above the door; leave blank to show the level name' },
  color: { type: 'color', label: 'Door colour', default: 0x9b6bff, tip: 'Colour of the keystone and the swirl (in a game the world colour is used)' },
  carry: { type: 'bool', label: 'Bring gear, spells & pals', default: false, hidden: true },
};
Object.defineProperty(doorProps.target, 'options', { get() { try { return targetOptions({ blank: 'Nowhere', game: true }); } catch (e) { return []; } }, enumerable: true });
const progressDoor = {
  id: 'progress_door', category: 'logic', label: 'Level Door', tier: 0, tags: ['door', 'level', 'game', 'hub', 'world', 'unlock', 'stars', 'progress', 'portal', 'link'],
  doorway: { front: 2.6 },
  description: 'A door with a plaque. When it leads to a level, it shows your stars there, and it is barred while that level is locked',
  size: [DW + 1.2, DH + 1, DD + 1.2], scaleMode: 'none', props: doorProps,
  buildMesh: (part, kit) => progressDoorMesh(part, kit, null),
  colliders: () => [box(DW + 1.2, 0.18, DD + 1.2), box(0.5, DH - 0.4, DD, [-(DW / 2 + 0.05), 0.18, 0]), box(0.5, DH - 0.4, DD, [DW / 2 + 0.05, 0.18, 0]),
    box(DW, DH - 0.6, 0.3, [0, 0.18, DD / 2 - 0.05]), box(DW + 1.2, 0.6, DD, [0, DH - 0.35, 0]),
    box(DW, DH - 0.6, 0.25, [0, 0.18, -DD / 2 + 0.12])], // [3] bars (locked only); [5] the doorway's back wall: the camera never slips through
  create: (part, ctx) => new ProgressDoor(part, ctx),
};

// ------------------------------------------------------------------ bonus_star
class BonusStar extends Collectible {
  constructor(part, ctx) { super(part, ctx, { spinRate: 2.2, bobAmp: 0.16, radius: 0.75, centerY: 0.9 }); this.sp = 0; this.color = 0x7ad7ff; }
  update(dt, ctx) {
    super.update(dt, ctx);
    if (!this.collected) { this.sp += dt; if (this.sp > 0.4) { this.sp = 0; burst(ctx, 'sparkle', toWorld(this, 0, 0.9, 0), { count: 2, speed: 0.5, color: this.ghost ? 0x9fdcff : 0xbff0ff }); } }
  }
  onCollect(ctx) {
    const p = toWorld(this, 0, 0.9, 0);
    burst(ctx, 'confetti', p, { count: 30 }); burst(ctx, 'sparkle', p, { count: 26, color: 0x7ad7ff }); burst(ctx, 'ring', p, { size: 2, color: 0x7ad7ff });
    sound(ctx, 'star', { pos: p });
    try { if (!this.ghost) ctx.game?.addStar?.({ keep: this.part.props?.$dies !== 'back' }); } catch (e) {}
    try { ctx.game?.toast?.(this.ghost ? 'You already have this star' : (this.label || 'Star get!')); } catch (e) {}
    try { ctx.camera?.shake?.(0.08, 160); } catch (e) {}
  }
  afterCollect(dt) { this.ct += dt; const n = this.spinNode; n.position.y += dt * 3; n.rotation.y += dt * 26; const k = Math.max(0, 1 - Math.max(0, this.ct - 0.35) * 4); n.scale.setScalar(k); if (this.ct > 0.6) this.gone(); }
}
const bonusStar = {
  id: 'bonus_star', category: 'items', label: 'Bonus Star', tier: 0, tags: ['star', 'collectible', 'game', 'progress', 'secret', 'reward', 'unlock'],
  description: 'A star that does not end the level: in a game each one adds a star to the save (stars open doors and worlds). Collected stars come back as see-through ghosts',
  size: [1.4, 1.9, 1.4], scaleMode: 'none', persistId: true, // the editor gives each placed copy its own $pid (saved forever)
  props: { label: { type: 'text', label: 'Star name', default: '', tip: 'Shown when collected and on the level-clear card (blank = "Star get!")' } },
  buildMesh: (part, kit) => {
    const st = kit.star(0.62, 0.3, 0x7ad7ff, { emissive: 0x0d4a6a }); const inner = kit.star(0.34, 0.34, 0xe6fbff, { emissive: 0x3a7a90 }); inner.position.y = 0.25;
    const spin = kit.group(st, inner); for (const x of [-0.11, 0.11]) { const e = kit.capsule(0.04, 0.1, 0x1b2a44); e.position.set(x, 0.58, 0.22); spin.add(e); }
    const s = kit.group(spin); s.name = 'spin'; s.position.y = 0.25;
    const root = kit.group(s); const halo = kit.sparkleRing(0.8, 0xbff0ff); halo.position.y = 0.05; root.add(halo);
    return root;
  },
  colliders: () => [sensorCyl(0.75, 1.9)],
  create: (part, ctx) => { const e = new BonusStar(part, ctx); e.label = str(part, 'label', '').trim(); return e; },
};

// ------------------------------------------------------------------ star_gate
const GW = 4, GH = 3.2;
class StarGate extends Mech {
  constructor(part, ctx) {
    super(part, ctx);
    this.need = Math.max(1, Math.round(num(part, 'stars', 3)));
    this.r = { bars: this.object3D.getObjectByName('bars') };
    this.open = false; this.k = 0; this.promptR = 4.2; this.warnT = 0;
    this.hub = ensureHub(ctx); this.hub?.add(this);
    if (this.have() >= this.need) { this.open = true; this.k = 1; this.apply(); this.hub?.remove(this); }
  }
  have() { const s = this.ctx.save; return s?.active ? s.stars() : (this.ctx.game?.stars | 0); }
  promptInfo() { return this.open ? null : { title: `Star Gate: ${this.need} ★`, sub: `You have ${Math.min(this.have(), this.need)} of ${this.need}`, glyph: '★', color: 0xffc61a, tag: 'Locked', closed: true }; }
  apply() { if (this.r.bars) this.r.bars.position.y = -this.k * (GH - 0.3); this.setColEnabled(2, this.k < 0.6); }
  step(dt, ctx) {
    if (!this.open && (!this.hub || this.hub.disposed)) { this.hub = ensureHub(ctx); this.hub?.add(this); }
    if (!this.open && this.have() >= this.need) { this.open = true; this.sfx('door', { pitch: 0.8 }); this.sfx('unlock'); this.burst('sparkle', this.world(0, 1.6, 0), { count: 30, color: 0xffd23f }); try { ctx.game?.toast?.('The Star Gate opens!'); } catch (e) {} this.hub?.remove(this); }
    if (this.open && this.k < 1) { this.k = Math.min(1, this.k + dt * 0.8); this.apply(); }
  }
  dispose() { this.hub?.remove?.(this); super.dispose?.(); }
}
const starGate = {
  id: 'star_gate', category: 'logic', label: 'Star Gate', tier: 0, tags: ['gate', 'stars', 'lock', 'unlock', 'game', 'hub', 'progress', 'barrier'],
  description: 'Bars across a path that drop once you have enough stars (stars in the save during a game, stars collected in this level otherwise)',
  size: [GW + 1, GH + 0.8, 1], scaleMode: 'none',
  props: { stars: { type: 'number', label: 'Stars needed', default: 3, min: 1, max: 999, step: 1, soft: [1, 60], tip: 'How many stars open the gate' } },
  buildMesh: (part, kit) => {
    const g = kit.group(); const need = Math.max(1, Math.round(num(part, 'stars', 3)));
    for (const sx of [-1, 1]) { const p = kit.roundedBox(0.5, GH + 0.3, 0.7, 0.08, 0xe9dcc6); p.position.x = sx * (GW / 2 + 0.25); g.add(p); const st = kit.star(0.24, 0.1, 0xffd23f, { emissive: 0x6a4a00 }); st.position.set(sx * (GW / 2 + 0.25), GH + 0.35, 0); g.add(st); }
    const lin = kit.roundedBox(GW + 1, 0.4, 0.8, 0.08, 0xb9a888); lin.position.y = GH + 0.3; g.add(lin);
    const bars = kit.group(); bars.name = 'bars'; g.add(bars);
    for (let i = 0; i < 7; i++) { const b = kit.cyl(0.08, 0.08, GH, 0xffc61a, 8); b.position.set(-GW / 2 + 0.3 + i * ((GW - 0.6) / 6), 0, 0); bars.add(b); const tip = kit.cone(0.14, 0.3, 0xffc61a, 8); tip.position.set(b.position.x, GH - 0.05, 0); bars.add(tip); }
    for (const y of [0.6, 2.2]) { const r = kit.box(GW - 0.3, 0.14, 0.14, 0xe0a010); r.position.y = y; bars.add(r); }
    const sp = plaqueSprite({ title: `${need} ★`, line2: 'Star Gate', color: 0xffc61a });
    if (sp) { sp.position.set(0, GH + 1.5, 0); sp.scale.multiplyScalar(0.7); g.add(sp); }
    return g;
  },
  colliders: () => [box(0.5, GH + 0.3, 0.7, [-(GW / 2 + 0.25), 0, 0]), box(0.5, GH + 0.3, 0.7, [GW / 2 + 0.25, 0, 0]), box(GW, GH, 0.3, [0, 0, 0])],
  create: (part, ctx) => new StarGate(part, ctx),
};

class AreaGateway extends Mech {
  constructor(part,ctx,mode){
    super(part,ctx);this.mode=mode;this.wait=0;
    this.object3D.visible=!!part.props?.visible;
  }
  arrived(){this.wait=0;this.last=null}
  step(dt,ctx){
    if(this.used||this.player?.dead||ctx.paused)return;
    const v=this.playerLocal();if(!v)return;
    const p=this.part.props||{},last=this.last;
    this.last={x:v.x,y:v.y,z:v.z};
    const inside=Math.abs(v.x)<=2&&Math.abs(v.z)<=1&&v.y>=-.25&&v.y<=3;
    const powered=!p.channel||ctx.signals.get(p.channel);
    if(this.mode==='signal'){
      const on=p.channel&&powered,fire=on&&this.high===false;
      this.high=!!on;if(!fire)return;
    }else{
      if(!last){this.ready=!inside||!!p.onArrival;return}
      if(!this.ready){if(!inside)this.ready=true;return}
      if(!powered){this.wait=0;return}
      if(this.mode==='edge'){
        const forward=last.z<0&&v.z>=0,reverse=last.z>0&&v.z<=0;
        if(!(forward&&p.direction!=='backward'||reverse&&p.direction!=='forward'))return;
        const u=last.z/(last.z-v.z),y=last.y+(v.y-last.y)*u;
        if(Math.abs(last.x+(v.x-last.x)*u)>2||y<-.25||y>3)return;
      }else{
        // A seated player is grounded even in midair. A Departure Pad needs the ride itself to land.
        const ride=this.player.mounted;
        const grounded=ride?.kb?.body?.grounded ?? ride?.body?.grounded ?? this.player.grounded;
        if(!inside||this.mode==='stand'&&!grounded){this.wait=0;return}
        this.wait+=dt;
        if(this.wait<(p.delay??(this.mode==='stand'?.75:0)))return;
      }
      this.ready=false;this.wait=0;
    }
    if(!p.target){ctx.game.toast?.('Choose a gateway destination');return}
    this.used=goneThrough(travelVia(ctx,p.target,{entrance:p.entrance?.trim(),carry:p.carry,from:'gateway'}),p.target);
    if(p.target==='@here')this.last=null;
  }
}
function gateway(mode,label,description,colour){
 const props={target:doorProps.target,entrance:doorProps.entrance,
    channel:{type:'channel',default:mode==='signal'?'A':'',label:mode==='signal'?'Travel on signal':'Require signal',tip:'Leave blank for no lock.'},
    visible:{type:'bool',label:'Show in play',default:false},carry:doorProps.carry};
 if(mode!=='signal')props.onArrival={type:'bool',label:'Allow on arrival',default:false,tip:'Off prevents a return trip until Lad exits the gateway.'};
 if(mode==='edge')props.direction={type:'select',label:'Crossing',default:'both',options:['both','forward','backward']};
 if(['stand','enter'].includes(mode))props.delay={type:'number',label:'Wait (seconds)',default:mode==='stand'?.75:0,min:0,max:60,step:.05};
 return {id:'gateway_'+mode,label,description,doorway:{front:0},category:'logic',tier:0,tags:['travel','area','sublevel','warp','interior','portal','door','transfer','zone'],props,
   size:[4,3,2],scaleMode:'xyz',noBatch:true,
   buildMesh(part,k){
    const g=k.group(),bar=(w,h,d,x,y,z,c)=>{const m=k.box(w,h,d,c);m.position.set(x,y,z);g.add(m)};
    const trim=0xfff4cd;
    for(const side of [-1,1]){
      bar(.055,.04,2,side*1.97,.025,0,colour);
      bar(3.86,.04,.06,0,.025,side*.97,colour);
      if(mode!=='stand'){
        bar(.12,2.74,.12,side*1.93,.06,0,colour);
        bar(.18,.16,.18,side*1.93,2.81,0,trim);
      }
    }
    if(mode==='stand'||mode==='signal'){
      const ring=k.mesh(new THREE.TorusGeometry(.71,.06,8,32),colour);ring.rotation.x=Math.PI/2;ring.position.y=.095;g.add(ring);
      if(mode==='signal')for(let i=0;i<3;i++)bar(.19,.25+i*.21,.2,i*.32-.32,.04,0,trim);
    }else{
      bar(3.72,.08,.09,0,2.86,0,colour);
      for(const side of [-1,1]){
        const m=k.box(.72,.04,.16,trim);m.position.set(.26*side,.07,0);m.rotation.y=side*(part.props?.direction==='backward'?-.72:.72);g.add(m);
      }
    }
    return g;
   },create:(part,ctx)=>new AreaGateway(part,ctx,mode)};
}
export default [entryPoint, progressDoor, bonusStar, starGate,
 gateway('enter','Travel Zone','Enter this volume to travel. Add a delay to require staying inside.',0x40ccbf),
 gateway('stand','Departure Pad','Stand on solid ground inside the pad until the wait ends.',0xf68b36),
 gateway('edge','Crossing Gate','Pass through the centre plane in either direction or follow the arrow.',0x5196ef),
 gateway('signal','Signal Portal','Travel from anywhere when the chosen signal turns on.',0xad71ff)];
