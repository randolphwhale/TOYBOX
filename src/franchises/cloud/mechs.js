// cloud mechanisms: Bounce Cloud, Fading Cloud, Drift Cloud (path / circle / rides the level wind), Rigging Net (climb), Weak Deck
// (breaks under pounds, brutes and ballast), Deck Cannon (E to fire), Balloon Lift, Storm Cloud (lightning hazard) and the
// GALLEON AIRSHIP: a big walkable-deck ship (moving platform) with a helm you take (action) to steer: throttle, turn, climb /
// sink, attack = broadside. It can cruise a patrol circle on its own and Wind Lanes push it.
import * as THREE from 'three';
import { box, cyl, oneWay, climbVolume } from '../../collision/shapes.js';
import { Mech, num, bool, str, liveSet, spawnPart } from '../../parts/mech_util.js';
import { Entity } from '../../play/Entity.js';
import { CK, C, puff, hullMesh, railing, balloon, propeller, sail, ropeCoil, boltMesh, ball, cylC, coneC, torusC } from './models.js';
import { mech, sig, setSig, toast, CH, CH0, NUM, BOOL, SEL, linkInteract, unlinkInteract, skyState, levelWind } from './common.js';
import { spawnFx } from './spells.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3();
const ease = (k) => 0.5 - 0.5 * Math.cos(Math.PI * Math.max(0, Math.min(1, k)));

// ============================================================ BOUNCE CLOUD
class BounceCloud extends Mech {
  constructor(part, ctx) { super(part, ctx); this.sq = 0; this.cd = 0; }
  step(dt, ctx) {
    if (this.cd > 0) this.cd -= dt;
    const p = this.player; if (p && this.cd <= 0 && this.standing({ x: 0, z: 0, hx: 1.3, hz: 1.3, top: 0.7 })) { this.cd = 0.25; this.sq = 1; try { p.bounce?.(num(this.part, 'power', 20)); } catch (e) {} this.sfx('spring', { pitch: 0.8 }); this.burst('poof', this.world(0, 0.8, 0), { count: 8, color: 0xffffff }); }
    this.sq = Math.max(0, this.sq - dt * 4); const s = 1 - Math.sin(this.sq * Math.PI) * 0.35; this.object3D.scale.set(1 + (1 - s) * 0.5, s, 1 + (1 - s) * 0.5);
  }
}
export const bounceCloud = mech('cloud_bounce_cloud', 'Bounce Cloud', 'A springy cumulus: land on it and it boings you high into the sky (hold jump for even more)', [2.8, 0.8, 2.8],
  { tags: ['spring', 'trampoline', 'bounce', 'cloud', 'jump'], props: { power: NUM('Bounce power', 20, 8, 40, 1) } },
  (part, kit) => { const F = CK(kit); const g = kit.group(); const p = puff(kit, 2.8, 0.75, 2.8, F.m('pink')); g.add(p); const t = torusC(kit, 1.1, 0.06, F.g('glow', 0.7), undefined, 20); t.rotation.x = Math.PI / 2; t.position.y = 0.72; g.add(t); return g; },
  () => [box(2.6, 0.7, 2.6)], BounceCloud);

// ============================================================ FADING CLOUD
class FadingCloud extends Mech {
  constructor(part, ctx) { super(part, ctx); this.st = 'solid'; this.tm = 0; }
  step(dt) {
    const on = this.standing({ x: 0, z: 0, hx: 1.4, hz: 1.4, top: 0.7 });
    if (this.st === 'solid') { if (on) { this.st = 'fading'; this.tm = 0; this.sfx('whoosh', { pitch: 1.6, volume: 0.4 }); } this.object3D.scale.setScalar(1); }
    else if (this.st === 'fading') { this.tm += dt; const k = this.tm / num(this.part, 'delay', 1); this.object3D.position.x += Math.sin(this.t * 50) * 0.02 * k; this.object3D.scale.setScalar(1 - k * 0.25); if (Math.random() < dt * 12) this.burst('poof', this.world((Math.random() - 0.5) * 2, 0.4, (Math.random() - 0.5) * 2), { count: 1, color: 0xffffff }); if (k >= 1) { this.st = 'gone'; this.tm = 0; this.setColEnabled(0, false); this.object3D.visible = false; this.burst('poof', this.world(0, 0.4, 0), { count: 12, color: 0xffffff }); } }
    else if (this.st === 'gone') { this.tm += dt; if (this.tm >= num(this.part, 'respawn', 3)) { this.st = 'solid'; this.setColEnabled(0, true); this.object3D.visible = true; this.burst('sparkle', this.world(0, 0.4, 0), { count: 6, color: 0xffffff }); } }
  }
}
export const fadingCloud = mech('cloud_fading_cloud', 'Fading Cloud', 'A wisp of cloud that holds you for a moment, then evaporates (and re-forms a few seconds later). Keep moving!', [2.6, 0.7, 2.6],
  { tags: ['platform', 'crumble', 'falling', 'cloud', 'timed'], props: { delay: NUM('Holds you for (s)', 1, 0.2, 5, 0.1), respawn: NUM('Re-forms after (s)', 3, 0.5, 20, 0.5) } },
  (part, kit) => { const F = CK(kit); return puff(kit, 2.6, 0.6, 2.6, F.t('cloud', 0.75)); }, () => [box(2.4, 0.6, 2.4)], FadingCloud);

// ============================================================ DRIFT CLOUD (moving platform)
class DriftCloud extends Mech {
  constructor(part, ctx) { super(part, ctx); this.off = new THREE.Vector3(); this.fade = 1; }
  step(dt, ctx) {
    const mode = str(this.part, 'mode', 'line'); const D = num(this.part, 'distance', 6), T = Math.max(1, num(this.part, 'period', 6)); const ph = (this.t / T) * Math.PI * 2;
    const ch = str(this.part, 'channel', ''); if (ch && !sig(ctx, ch)) { this.tm = (this.tm ?? 0); return; }
    if (mode === 'line') this.off.set(0, 0, Math.sin(ph) * D * 0.5);
    else if (mode === 'vertical') this.off.set(0, (0.5 - 0.5 * Math.cos(ph)) * D, 0);
    else if (mode === 'circle') this.off.set(Math.sin(ph) * D * 0.5, 0, Math.cos(ph) * D * 0.5 - D * 0.5);
    else { // wind: drift with the level wind (or along +Z if calm), loop back to home past `distance`
      const w = levelWind(ctx); const sp = num(this.part, 'speed', 2); const l = Math.hypot(w.x, w.z);
      const lx = l > 0.3 ? (w.x / l) : Math.sin(this.yaw0), lz = l > 0.3 ? (w.z / l) : Math.cos(this.yaw0); const k = Math.max(0.5, Math.min(2, l / 6 || 1));
      this.off.x += lx * sp * k * dt; this.off.z += lz * sp * k * dt;
      const d = Math.hypot(this.off.x, this.off.z); const p = this.player; const onMe = this.standing({ x: 0, z: 0, hx: 2, hz: 2, top: 0.8 });
      if (d > D && !onMe) { this.fade -= dt * 2; if (this.fade <= 0) { this.off.set(0, 0, 0); this.fade = 0.01; this.burst('poof', this.home.clone(), { count: 10, color: 0xffffff }); } } else this.fade = Math.min(1, this.fade + dt * 2);
      this.object3D.scale.setScalar(Math.max(0.05, this.fade)); this.setColEnabled(0, this.fade > 0.5);
    }
    this.setPose(_v.set(this.home.x + this.off.x * Math.cos(this.yaw0) + this.off.z * Math.sin(this.yaw0), this.home.y + this.off.y, this.home.z - this.off.x * Math.sin(this.yaw0) + this.off.z * Math.cos(this.yaw0)), this.yaw0);
  }
}
export const driftCloud = mech('cloud_drift_cloud', 'Drift Cloud', 'A cloud platform that drifts: back and forth (line), up and down, round in a circle, or WITH THE LEVEL WIND (it floats off downwind and re-forms at home). Riders are carried', [3.2, 0.8, 3.2],
  { tags: ['moving platform', 'platform', 'cloud', 'wind', 'elevator'], props: { mode: SEL('Mode', ['line', 'vertical', 'circle', 'wind'], 'line'), distance: NUM('Distance (m)', 6, 1, 40, 0.5), period: NUM('Period (s)', 6, 1, 40, 0.5), speed: NUM('Wind drift speed', 2, 0.2, 10, 0.1), channel: CH0 } },
  (part, kit) => { const F = CK(kit); const g = puff(kit, 3.2, 0.8, 3.2); const arr = coneC(kit, 0.2, 0.4, F.m('sky'), 3); arr.rotation.x = Math.PI / 2; arr.position.set(0, 0.85, 1.2); g.add(arr); return g; }, () => [box(3, 0.75, 3)], DriftCloud);

// ============================================================ RIGGING NET (climb)
class RiggingNet extends Mech {
  constructor(part, ctx) { super(part, ctx); this.hint = false; }
  step(dt, ctx) {
    // climbing itself is the unified net climb (climbVolume collider); this only shows a one-time hint
    if (this.hint) return; const p = this.player; if (!p || p.mounted) return; const l = this.playerLocal(); const w = num(this.part, 'width', 3), h = num(this.part, 'height', 5);
    if (Math.abs(l.x) < w / 2 && Math.abs(l.z) < 0.9 && l.y > -0.3 && l.y < h - 0.2) { this.hint = true; toast(ctx, 'Rigging: jump onto the net to grab it, jump to leap off, crouch to let go'); }
  }
}
export const riggingNet = mech('cloud_rigging_net', 'Rigging Net', 'A rope cargo net on a frame: jump onto it to grab and climb in any direction, jump to leap off, crouch to let go, vault over the top', [3.2, 5, 0.6],
  { tags: ['climb', 'ladder', 'net', 'rope', 'ship', 'rigging'], props: { width: NUM('Width (m)', 3, 1, 3, 0.5), height: NUM('Height (m)', 5, 2, 5, 0.5) } },
  (part, kit) => { const F = CK(kit); const g = kit.group(); for (const sx of [-1, 1]) { const p = kit.cyl(0.08, 0.1, 5.2, F.m('woodDark'), 8); p.position.x = sx * 1.55; g.add(p); } const top = cylC(kit, 0.07, 0.07, 3.2, F.m('wood'), 6); top.rotation.z = Math.PI / 2; top.position.y = 5; g.add(top);
    for (let i = 0; i < 9; i++) { const r = kit.box(3.0, 0.04, 0.04, F.m('rope')); r.position.y = 0.3 + i * 0.58; g.add(r); } for (let i = 0; i < 7; i++) { const r = kit.box(0.04, 4.8, 0.04, F.m('rope')); r.position.set(-1.35 + i * 0.45, 0.15, 0); g.add(r); } return g; },
  (part) => [cyl(0.12, 5.2, [-1.55, 0, 0]), cyl(0.12, 5.2, [1.55, 0, 0]), climbVolume('net', num(part, 'width', 3), num(part, 'height', 5), 0.6, [0, 0, 0])], RiggingNet);

// ============================================================ WEAK DECK
class WeakDeck extends Mech {
  constructor(part, ctx) { super(part, ctx); this.broken = false; this.standT = 0; this.tm = 0; this.hittable = true; liveSet(ctx, 'cloud_weak_deck').add(this); this.planks = this.object3D.getObjectByName('planks'); }
  onHit(hit) { const k = hit?.kind; if (k === 'pound' || k === 'explosion' || k === 'crush' || (k === 'blunt' && (hit.damage ?? 1) >= 3)) this.crack(true); else if (!this.broken) { this.sfx('clang', { pitch: 0.6, volume: 0.4 }); this.wob = 0.3; } }
  crack(full) {
    if (this.broken) return; this.broken = true; this.tm = 0; this.setColEnabled(0, false); if (this.planks) this.planks.visible = false;
    this.sfx('break'); this.burst('debris', this.world(0, 0.2, 0), { count: 16, color: 0x9a6a40 }); this.burst('dust', this.world(0, 0.2, 0), { count: 8 });
    const ch = str(this.part, 'channel', ''); if (ch) setSig(this.ctx, ch, true);
  }
  step(dt) {
    const p = this.player;
    if (!this.broken) {
      if (this.standing({ x: 0, z: 0, hx: 1.5, hz: 1.5, top: 0.3 })) { if (p?.state === 'pound') this.crack(true); this.standT += dt; const lim = num(this.part, 'standTime', 0); if (lim > 0 && this.standT > lim) this.crack(true); else if (lim > 0) { this.wob = 0.1; if (Math.random() < dt * 3) this.sfx('switch', { pitch: 0.4, volume: 0.3 }); } } else this.standT = Math.max(0, this.standT - dt);
      if (this.wob > 0) { this.wob -= dt; if (this.planks) this.planks.rotation.z = Math.sin(this.t * 40) * 0.02; } else if (this.planks) this.planks.rotation.z = 0;
    } else { this.tm += dt; const r = num(this.part, 'respawn', 0); if (r > 0 && this.tm > r) { this.broken = false; this.setColEnabled(0, true); if (this.planks) this.planks.visible = true; this.burst('sparkle', this.world(0, 0.3, 0), { count: 6, color: 0xc89a66 }); const ch = str(this.part, 'channel', ''); if (ch) setSig(this.ctx, ch, false); } }
  }
  dispose() { liveSet(this.ctx, 'cloud_weak_deck').delete(this); }
}
export const weakDeck = mech('cloud_weak_deck', 'Weak Deck', 'Rotten cracked planks: ground-pound it, drop a Ballast Sack, or lure a Ballast Brute to SMASH through (optionally creaks and breaks when stood on). Breaking it pulses its channel', [3, 0.3, 3],
  { tags: ['breakable', 'floor', 'trapdoor', 'deck', 'secret', 'puzzle'], props: { standTime: NUM('Breaks after standing (s, 0 = never)', 0, 0, 10, 0.25), respawn: NUM('Repairs after (s, 0 = never)', 0, 0, 60, 1), channel: CH0 } },
  (part, kit) => { const F = CK(kit); const g = kit.group(); const pl = kit.group(); pl.name = 'planks'; g.add(pl); for (let i = 0; i < 5; i++) { const b = kit.box(0.56, 0.3, 3, F.m(i % 2 ? 'woodDark' : 'wood')); b.position.x = -1.2 + i * 0.6; b.rotation.y = (i % 3 - 1) * 0.03; pl.add(b); }
    for (let i = 0; i < 4; i++) { const c = kit.box(0.04, 0.02, 0.8, F.m('stormDark')); c.position.set(-1 + i * 0.7, 0.31, (i % 2 ? 0.6 : -0.5)); c.rotation.y = 0.5 * (i % 2 ? 1 : -1); pl.add(c); } const x = kit.box(0.5, 0.02, 0.08, F.m('cadet')); x.position.set(0.9, 0.31, 1.0); x.rotation.y = 0.78; pl.add(x); const x2 = x.clone(); x2.rotation.y = -0.78; pl.add(x2); return g; },
  () => [box(3, 0.3, 3)], WeakDeck);

// ============================================================ DECK CANNON (player)
class DeckCannon extends Mech {
  constructor(part, ctx) { super(part, ctx); this.cd = 0; this.talkRange = 2.2; this.bubbleY = 1.8; this.barrel = this.object3D.getObjectByName('barrel'); this.recoil = 0; }
  get prompt() { return 'Fire the cannon'; }
  interact() { this.fire(); }
  fire() {
    if (this.cd > 0) return; this.cd = num(this.part, 'reload', 1.5); this.recoil = 0.35;
    const el = (num(this.part, 'elevation', 15) * Math.PI) / 180; const dir = _v.set(Math.sin(this.yaw) * Math.cos(el), Math.sin(el), Math.cos(this.yaw) * Math.cos(el)).clone();
    const from = this.world(0, 1.0, 1.4); try { this.ctx.combat?.fire?.('cloud_cannonball', { from, dir, owner: this.ctx.player, speedMul: num(this.part, 'power', 1.4) }); } catch (e) {}
    this.sfx('cannon'); this.burst('smoke', from, { count: 10 }); this.burst('fire', from, { count: 6 }); try { this.ctx.camera?.shake?.(0.15, 120); } catch (e) {}
  }
  step(dt, ctx) { if (this.cd > 0) this.cd -= dt; if (this.recoil > 0) this.recoil -= dt; if (this.barrel) this.barrel.position.z = 0.3 - Math.max(0, this.recoil) * 0.8; const ch = str(this.part, 'channel', ''); if (ch) { const on = sig(ctx, ch); if (on && !this._p) this.fire(); this._p = on; } linkInteract(this, ctx, dt, this.cd > 0 ? 'Reloading...' : 'E: FIRE!'); }
  dispose() { unlinkInteract(this); }
}
export const deckCannon = mech('cloud_deck_cannon', 'Airship Deck Cannon', 'Brass deck cannon on a wooden carriage: press Action to fire a cannonball along +Z (or pulse its channel). Knocks down corsairs, engines and weak decks', [1.6, 1.4, 2.2],
  { tags: ['cannon', 'weapon', 'ship', 'turret', 'fire'], props: { elevation: NUM('Elevation (deg)', 15, -10, 60, 1), power: NUM('Power (x)', 1.4, 0.5, 3, 0.1), reload: NUM('Reload (s)', 1.5, 0.3, 10, 0.1), channel: CH0 } },
  (part, kit) => { const F = CK(kit); const g = kit.group(); g.add(F.panel(1.2, 0.45, 1.6, 'wood', 0.05)); for (const sx of [-1, 1]) for (const z of [-0.5, 0.5]) { const w = cylC(kit, 0.22, 0.22, 0.12, F.m('woodDark'), 10); w.rotation.z = Math.PI / 2; w.position.set(sx * 0.66, 0.22, z); g.add(w); }
    const b = kit.group(); b.name = 'barrel'; b.position.set(0, 0.75, 0.3); g.add(b); const bar = cylC(kit, 0.22, 0.3, 1.6, F.m('gold'), 12); bar.rotation.x = Math.PI / 2 - 0.2; b.add(bar); const m = torusC(kit, 0.22, 0.05, F.m('copperDark'), undefined, 12); m.rotation.x = -0.2; m.position.set(0, 0.16, 0.78); b.add(m); const kn = ball(kit, 0.1, F.m('gold')); kn.position.set(0, -0.12, -0.82); b.add(kn);
    const pile = kit.group(); pile.position.set(0.8, 0, -0.9); g.add(pile); for (let i = 0; i < 3; i++) { const c = ball(kit, 0.14, F.m('iron')); c.position.set((i - 1) * 0.2, 0.14, 0); pile.add(c); } return g; },
  () => [box(1.4, 0.45, 1.6), box(0.6, 0.7, 1.6, [0, 0.45, 0.3])], DeckCannon); // carriage + barrel

// ============================================================ BALLOON LIFT
class BalloonLift extends Mech {
  constructor(part, ctx) { super(part, ctx); this.k = 0; this.dir = 0; this.hold = 0; this.flame = this.object3D.getObjectByName('flame'); }
  step(dt, ctx) {
    const T = Math.max(1, num(this.part, 'time', 5)); const ch = str(this.part, 'channel', '');
    if (ch) { const on = sig(ctx, ch); this.dir = on ? (this.k < 1 ? 1 : 0) : (this.k > 0 ? -1 : 0); }
    else { const on = this.standing({ x: 0, z: 0, hx: 1, hz: 1, top: 0.7 }); if (this.dir === 0 && this.hold <= 0) { if (this.k <= 0 && on) { this.dir = 1; this.sfx('fire', { pitch: 0.6 }); } else if (this.k >= 1 && !on) this.hold = num(this.part, 'wait', 2), this.dir = -2; }
      if (this.dir === -2) { this.hold -= dt; if (this.hold <= 0) this.dir = -1; if (on) this.dir = -2, this.hold = num(this.part, 'wait', 2); } }
    if (this.dir === 1 || this.dir === -1) { this.k = Math.max(0, Math.min(1, this.k + (this.dir * dt) / T)); if (this.k >= 1 || this.k <= 0) this.dir = 0; }
    if (this.flame) { this.flame.visible = this.dir === 1 || (this.dir === 0 && this.k > 0 && this.k < 1); this.flame.scale.y = 0.8 + Math.sin(this.t * 30) * 0.2; }
    this.setPose(_v.set(this.home.x + Math.sin(this.t * 0.7) * 0.05 * this.k, this.home.y + num(this.part, 'rise', 8) * ease(this.k), this.home.z), this.yaw0);
  }
}
export const balloonLift = mech('cloud_balloon_lift', 'Balloon Lift', 'A hot-air balloon basket: step in and the burner roars as it rises (rise m), waits while you hop off, then sinks back. Or drive it with a channel', [2.4, 5, 2.4],
  { tags: ['lift', 'elevator', 'balloon', 'moving platform', 'vertical'], props: { rise: NUM('Rise (m)', 8, 1, 40, 0.5), time: NUM('Travel time (s)', 5, 1, 30, 0.5), wait: NUM('Wait at top (s)', 2, 0, 20, 0.5), channel: CH0 } },
  (part, kit) => { const F = CK(kit); const g = kit.group(); g.userData.fitSolids = 'replace'; const fl = kit.cyl(1.0, 0.9, 0.2, F.m('woodDark'), 12); g.add(fl); const wall = kit.cyl(1.05, 0.95, 0.7, F.m('woodLight'), 12); g.add(wall); for (let i = 0; i < 2; i++) { const b = torusC(kit, 1.05, 0.04, F.m('copper'), undefined, 16); b.rotation.x = Math.PI / 2; b.position.y = 0.3 + i * 0.4; g.add(b); }
    for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + 0.78; const r = kit.cyl(0.02, 0.02, 2.4, F.m('rope'), 4); r.position.set(Math.cos(a) * 0.95, 0.7, Math.sin(a) * 0.95); g.add(r); }
    const burner = kit.cyl(0.18, 0.22, 0.25, F.m('iron'), 8); burner.position.y = 2.6; g.add(burner); const flame = kit.group(); flame.name = 'flame'; flame.visible = false; flame.position.y = 2.85; g.add(flame); const fc = kit.cone(0.15, 0.5, F.g(0xff8a2a, 1), 8); fc.castShadow = false; flame.add(fc);
    const b = balloon(kit, 1.5, 'cadet', 'gold'); b.position.y = 2.95; g.add(b); return g; },
  () => [box(1.8, 0.2, 1.8), cyl(0.15, 0.7, [0.95, 0, 0]), cyl(0.15, 0.7, [-0.95, 0, 0])], BalloonLift);

// ============================================================ STORM CLOUD (lightning hazard)
class StormCloud extends Mech {
  constructor(part, ctx) { super(part, ctx); this.cd = num(part, 'delay', 1.5); this.glowO = this.object3D.getObjectByName('flash'); this.off = new THREE.Vector3(); }
  step(dt, ctx) {
    const ch = str(this.part, 'channel', ''); const on = ch ? sig(ctx, ch) !== bool(this.part, 'invert', false) : true;
    const p = this.player; const R = num(this.part, 'leash', 6);
    if (bool(this.part, 'hunt', false) && p && on) { const dx = p.pos.x - this.home.x - this.off.x, dz = p.pos.z - this.home.z - this.off.z; const d = Math.hypot(dx, dz); if (d > 0.3 && Math.hypot(p.pos.x - this.home.x, p.pos.z - this.home.z) < R + 8) { this.off.x += (dx / d) * Math.min(d, 1.6 * dt); this.off.z += (dz / d) * Math.min(d, 1.6 * dt); } const o = Math.hypot(this.off.x, this.off.z); if (o > R) this.off.multiplyScalar(R / o); }
    this.setPose(_v.set(this.home.x + this.off.x, this.home.y + Math.sin(this.t * 0.8) * 0.2, this.home.z + this.off.z), this.yaw0);
    if (this.glowO) this.glowO.visible = this.cd < 0.6 && on && Math.sin(this.t * 35) > 0;
    if (!on) return;
    if ((this.cd -= dt) <= 0) { this.cd = num(this.part, 'period', 4);
      let y = this.pos.y - 20; try { const g = ctx.world?.groundAt?.(this.pos.x, this.pos.z, this.pos.y - 0.5, 60); if (g) y = g.y; } catch (e) {}
      spawnFx(ctx, _w.set(this.pos.x, y, this.pos.z), { kind: 'strike', delay: 0.9, r: num(this.part, 'radius', 1.8), dmg: 1 }); this.sfx('rumble', { pitch: 1.2, volume: 0.6 }); }
    if (Math.random() < dt * 3) this.burst('poof', this.world((Math.random() - 0.5) * 3, 0, (Math.random() - 0.5) * 3), { count: 1, color: 0x5a6678 });
  }
}
export const stormCloud = mech('cloud_storm_cloud', 'Storm Cloud', 'A brooding thunderhead: every few seconds it marks the ground below with a ring, then a lightning bolt strikes there (hurts you, shocks foes, powers Spark Coils). Can hunt you within a leash', [4, 2, 4],
  { tags: ['hazard', 'lightning', 'storm', 'cloud', 'timed', 'trap'], tier: 1, props: { period: NUM('Strike period (s)', 4, 1, 20, 0.5), delay: NUM('First strike after (s)', 1.5, 0, 20, 0.5), radius: NUM('Strike radius (m)', 1.8, 0.8, 5, 0.1), hunt: BOOL('Drifts after you', false), leash: NUM('Hunt leash (m)', 6, 0, 30, 1), channel: CH0, invert: BOOL('Invert channel', false) } },
  (part, kit) => { const F = CK(kit); const g = kit.group(); g.userData.fitSolids = 'replace'; const c = puff(kit, 4, 1.8, 4, F.m('stormDark'), false); g.add(c); const c2 = puff(kit, 3, 1.2, 3, F.m('storm'), false); c2.position.set(0.5, 0.9, 0.3); g.add(c2);
    const fl = kit.group(); fl.name = 'flash'; fl.visible = false; g.add(fl); for (let i = 0; i < 2; i++) { const b = boltMesh(kit, 1.2); b.position.set(i ? 0.8 : -0.6, -1, 0); fl.add(b); } return g; },
  undefined, StormCloud);

// ============================================================ GALLEON AIRSHIP (walkable moving deck + helm)
const DECK_Y = 2.2, QD_Y = 3.2; // main deck top / quarterdeck top (local)
const HELM = [0, QD_Y, -4.3];
class Galleon extends Mech {
  constructor(part, ctx) {
    super(part, ctx); this.isGalleon = true; this.v = 0; this.vy = 0; this.turn = 0; this.drift = new THREE.Vector3(); this.inp = null; this.ridden = false; this.mode = str(part, 'mode', 'patrol'); this.helm = null; this.cd = 0; this.ang = 0;
    this.props_ = this.object3D.getObjectByName('props'); this.wheel = this.object3D.getObjectByName('wheel'); this.curPos = this.pos.clone(); this.curYaw = this.yaw; this.yawRate = 0;
    const R = num(part, 'radius', 18); this.center = new THREE.Vector3(this.home.x + Math.cos(this.yaw) * R, this.home.y, this.home.z - Math.sin(this.yaw) * R);
  }
  get alwaysActive() { return true; }
  windPush(t, amt, dt) { this.drift.x += t.x * amt * dt * 3; this.drift.z += t.z * amt * dt * 3; this.drift.y += t.y * amt * dt * 2; }
  helmPos(out) { return toWorldYaw(this.curPos, this.curYaw, HELM[0], HELM[1], HELM[2], out); }
  broadside() {
    if (this.cd > 0) return; this.cd = 1.4; const ctx = this.ctx; const p = ctx.player;
    for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) { const z = -1.5 + i * 2.2; const from = toWorldYaw(this.curPos, this.curYaw, sx * 2.4, DECK_Y - 0.4, z, new THREE.Vector3()); const dir = new THREE.Vector3(Math.cos(this.curYaw) * sx, 0.12, -Math.sin(this.curYaw) * sx).normalize();
      try { ctx.combat?.fire?.('cloud_cannonball', { from, dir, owner: p, speedMul: 1.6 }); } catch (e) {} this.burst('smoke', from, { count: 4 }); }
    this.sfx('cannon'); this.sfx('explode', { pitch: 0.7, volume: 0.5 }); try { ctx.camera?.shake?.(0.25, 200); } catch (e) {} toast(ctx, 'BROADSIDE!');
  }
  step(dt, ctx) {
    if (!this.helm) { this.helm = spawnPart(ctx, 'cloud_galleon_helm', this.helmPos(_v), this.curYaw, {}) || false; if (this.helm) this.helm.ship = this; }
    if (this.cd > 0) this.cd -= dt;
    const p = ctx.player; this.ridden = !!(this.helm && p && p.mounted === this.helm);
    const sp = num(this.part, 'speed', 6), tr = num(this.part, 'turnRate', 0.5); const y0 = this.curYaw;
    if (this.ridden) {
      this.mode = 'helm'; const inp = this.inp || ctx.input || {}; const m = inp.move || { x: 0, z: 0 };
      this.v += ((m.z || 0) * sp * (m.z < 0 ? 0.4 : 1) - this.v) * Math.min(1, dt * 0.8); this.yawRate += (-(m.x || 0) * tr - this.yawRate) * Math.min(1, dt * 2);
      this.vy += ((inp.jump?.held ? 3 : inp.crouch?.held ? -3 : 0) - this.vy) * Math.min(1, dt * 2);
    } else if (this.mode === 'patrol') {
      const R = num(this.part, 'radius', 18); const w = sp / Math.max(4, R); this.ang += w * dt;
      // circle around center, clockwise seen from above (ship turns right)
      const r0x = this.home.x - this.center.x, r0z = this.home.z - this.center.z; const c = Math.cos(this.ang), s = Math.sin(this.ang);
      const tx = this.center.x + r0x * c + r0z * s, tz = this.center.z - r0x * s + r0z * c;
      const dx = tx - this.curPos.x, dz = tz - this.curPos.z; const d = Math.hypot(dx, dz);
      if (d > 0.01) { const ty = Math.atan2(dx, dz); let dy = ty - this.curYaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); this.yawRate = dy / Math.max(dt, 1e-3) * 0.2; this.yawRate = Math.max(-tr * 2, Math.min(tr * 2, this.yawRate)); }
      this.v = Math.min(sp, d / Math.max(dt, 1e-3)); this.vy += ((this.home.y - this.curPos.y) * 0.5 - this.vy) * Math.min(1, dt);
    } else { this.v *= Math.max(0, 1 - dt * 0.6); this.yawRate *= Math.max(0, 1 - dt * 2); this.vy *= Math.max(0, 1 - dt * 2); }
    this.curYaw += this.yawRate * dt;
    this.curPos.x += Math.sin(this.curYaw) * this.v * dt + this.drift.x * dt; this.curPos.z += Math.cos(this.curYaw) * this.v * dt + this.drift.z * dt;
    const minY = this.home.y + num(this.part, 'minAlt', -6), maxY = this.home.y + num(this.part, 'maxAlt', 20);
    this.curPos.y = Math.max(minY, Math.min(maxY, this.curPos.y + (this.vy + this.drift.y) * dt));
    this.drift.multiplyScalar(Math.max(0, 1 - dt * 1.5));
    const bob = Math.sin(this.t * 0.9) * 0.12;
    this.setPose(_v.set(this.curPos.x, this.curPos.y + bob, this.curPos.z), this.curYaw);
    if (this.helm && this.helm.alive !== false) this.helm.setPose(this.helmPos(_w), this.curYaw);
    if (this.props_) this.props_.children.forEach((c) => { c.rotation.z += dt * (4 + Math.abs(this.v) * 2); });
    if (this.wheel) this.wheel.rotation.z = -this.yawRate * 3;
    if (Math.abs(this.v) > 1 && Math.random() < dt * 4) this.burst('poof', toWorldYaw(this.curPos, this.curYaw, (Math.random() - 0.5) * 3, 1, -6.5, _w), { count: 1, color: 0xffffff, speed: 1 });
  }
  dispose() { try { if (this.helm && this.helm.alive !== false) this.ctx.despawn?.(this.helm); } catch (e) {} }
}
function toWorldYaw(pos, yaw, x, y, z, out) { const c = Math.cos(yaw), s = Math.sin(yaw); return out.set(pos.x + x * c + z * s, pos.y + y, pos.z - x * s + z * c); }
class GalleonHelm extends Entity {
  constructor(part, ctx) { super(part, ctx); this.mountable = true; this.seatOffset = [0, 0, -0.5]; this.riderPose = 'stand'; this.usesJump = true; this.usesAttack = true; this.allowLoadout = false; this.ship = null; this.isHelm = true; }
  drive(input) { if (this.ship) this.ship.inp = input; }
  onAttack() { this.ship?.broadside?.(); }
  onMount() { try { this.ctx.game?.toast?.('At the helm! WASD steer & throttle, Space climbs, Shift sinks, attack fires a BROADSIDE, E leaves'); } catch (e) {} }
  onDismount() { if (this.ship) this.ship.inp = null; }
  update() {}
}
export const galleonHelm = { id: 'cloud_galleon_helm', category: 'vehicles', label: 'Galleon Helm', hidden: true, size: [1, 1, 1], scaleMode: 'none', props: {}, buildMesh: (part, kit) => kit.group(), create: (part, ctx) => new GalleonHelm(part, ctx) };
function galleonMesh(part, kit) {
  const F = CK(kit); const g = kit.group(); const hull = hullMesh(kit, 13, 4.6, DECK_Y, { hull: 'wood', band: 'cadet' }); g.add(hull);
  const qd = F.panel(4.4, QD_Y, 3.4, 'woodDark', 0.05); qd.position.set(0, 0, -4.6); g.add(qd); const qtop = kit.box(4.3, 0.06, 3.3, F.m('woodLight')); qtop.position.set(0, QD_Y, -4.6); g.add(qtop);
  const step = kit.box(1.6, 0.5, 0.8, F.m('wood')); step.position.set(1.2, DECK_Y, -2.5); g.add(step); const step2 = kit.box(1.6, 0.5, 0.6, F.m('woodLight')); step2.position.set(1.2, DECK_Y + 0.5, -2.75); step2.scale.y = 1; g.add(step2);
  for (const sx of [-1, 1]) { const r = railing(kit, 9, 0.7); r.rotation.y = Math.PI / 2; r.position.set(sx * 2.15, DECK_Y, 1.2); g.add(r); const r2 = railing(kit, 3.2, 0.6); r2.rotation.y = Math.PI / 2; r2.position.set(sx * 2.1, QD_Y, -4.6); g.add(r2);
    for (let i = 0; i < 3; i++) { const cn = cylC(kit, 0.16, 0.2, 0.8, F.m('gold'), 10); cn.rotation.z = Math.PI / 2; cn.position.set(sx * 2.45, DECK_Y - 0.4, -1.5 + i * 2.2); g.add(cn); }
    const wing = sail(kit, 2.6, 1.4, 'canvas', 'cadet'); wing.rotation.set(0, sx * Math.PI / 2, sx * -1.3); wing.position.set(sx * 2.4, DECK_Y - 0.5, 1); g.add(wing); }
  for (const [z, h] of [[2.5, 8], [-1.2, 7]]) { const m = kit.cyl(0.16, 0.2, h, F.m('woodDark'), 10); m.position.set(0, DECK_Y, z); g.add(m); for (const [y, w] of [[DECK_Y + h * 0.35, 4.2], [DECK_Y + h * 0.7, 3.2]]) { const yd = cylC(kit, 0.07, 0.07, w + 0.3, F.m('wood'), 6); yd.rotation.z = Math.PI / 2; yd.position.set(0, y + h * 0.3, z); g.add(yd); const s = sail(kit, w, h * 0.3, 'canvas', 'cadet'); s.position.set(0, y, z + 0.1); g.add(s); }
    const flag = kit.box(0.02, 0.5, 0.9, F.m('cadet')); flag.position.set(0, DECK_Y + h + 0.05, z - 0.45); g.add(flag); }
  const env = kit.blob(1.4, F.m('canvas'), undefined, 1.2, 0.6, 3.4); env.position.set(0, DECK_Y + 7.8, 0.4); g.add(env);
  const pr = kit.group(); pr.name = 'props'; g.add(pr); for (const sx of [-1, 1]) { const pp = propeller(kit, 1.0, 3); pp.position.set(sx * 1.3, 1.4, -6.7); pr.add(pp); }
  const hw = kit.group(); hw.position.set(HELM[0], HELM[1] + 0.9, HELM[2]); g.add(hw); const post = kit.box(0.2, 0.9, 0.2, F.m('woodDark')); post.position.y = -0.9; hw.add(post); const wheel = kit.group(); wheel.name = 'wheel'; wheel.position.z = 0.15; hw.add(wheel);
  const rim = torusC(kit, 0.45, 0.05, F.m('wood'), undefined, 16); wheel.add(rim); for (let i = 0; i < 8; i++) { const sp = kit.box(0.04, 1.2, 0.04, F.m('woodLight')); sp.geometry.translate(0, 0, 0); sp.rotation.z = (i / 8) * Math.PI; sp.position.y = -0.0; wheel.add(sp); }
  const lamp = ball(kit, 0.15, F.g('gold', 0.9)); lamp.position.set(0, QD_Y + 1.6, -6.3); g.add(lamp);
  return g;
}
export const galleon = mech('cloud_galleon', 'Galleon Airship', 'A full-size flying galleon with a WALKABLE DECK (it carries everyone aboard). Climb to the quarterdeck and press action at the helm to sail it: WASD steers & throttles, jump climbs, crouch sinks, attack fires a broadside. Left alone it cruises a patrol circle (or holds still); Wind Lanes push it', [5, 11, 14],
  { category: 'vehicles', tier: 2, tags: ['ship', 'airship', 'galleon', 'vehicle', 'moving platform', 'boarding', 'flying', 'deck'], props: { mode: SEL('When nobody steers', ['patrol', 'hold'], 'patrol'), speed: NUM('Top speed', 6, 1, 20, 0.5), radius: NUM('Patrol circle radius (m)', 18, 6, 80, 1), turnRate: NUM('Turn rate', 0.5, 0.1, 2, 0.05), minAlt: NUM('Lowest (m below start)', -6, -40, 0, 1), maxAlt: NUM('Highest (m above start)', 20, 0, 80, 1) } },
  galleonMesh,
  () => [box(4.4, DECK_Y, 11.6, [0, 0, 0.6]), box(4.4, QD_Y, 3.4, [0, 0, -4.6]), box(1.6, DECK_Y + 0.5, 0.8, [1.2, 0, -2.5]), box(0.2, DECK_Y + 0.9, 9, [-2.2, 0, 1.2]), box(0.2, DECK_Y + 0.9, 9, [2.2, 0, 1.2]), box(0.2, QD_Y + 0.7, 3.2, [-2.15, 0, -4.6]), box(0.2, QD_Y + 0.7, 3.2, [2.15, 0, -4.6]), cyl(0.2, DECK_Y + 8, [0, 0, 2.5]), cyl(0.2, DECK_Y + 7, [0, 0, -1.2])], Galleon);

export const MECHS = [bounceCloud, fadingCloud, driftCloud, riggingNet, weakDeck, deckCannon, balloonLift, stormCloud, galleon, galleonHelm];
