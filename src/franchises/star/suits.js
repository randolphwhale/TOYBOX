// Starhopper Squadron power suits (src/play/player/suits.js defineSuit) + their pickup parts (the shared suit pickups are built
// from SUIT_IDS when kit_suits.js loads, before this lazy chunk, so the franchise ships its own pickups that call giveSuit).
//   Comet Suit     Action in the air: a short blazing dash along your heading that smashes through enemies. Every enemy you
//                  dash through refunds the dash, so a line of foes becomes a chain. Limit: no ground pound.
//   Moonwalk Suit  your own low gravity: floaty high jumps and soft landings, and Action in the air is one Moon Kick (a fresh
//                  jump from nothing). Limit: you cannot fall fast (no dive, no ground pound) and wind pushes you around more.
import * as THREE from 'three';
import { defineSuit } from '../../play/player/suits.js';
import { Collectible, toWorld, burst, sound } from '../../gfx/partkit.js';
import { sensorCyl } from '../../collision/shapes.js';
import { SF, glowMat, at, ringFlat, CYAN, ORANGE, VIOLET } from './models.js';

const _c = new THREE.Vector3();
const isAir = (p) => !p.grounded || p._isAir(p.state);
const chest = (p) => _c.set(p.pos.x, p.pos.y + 0.8 * (p.scale || 1), p.pos.z);

defineSuit({
  id: 'star_comet', label: 'Comet Suit', color: 0xff8a1f, accent: 0x39e6ff, P: 1, aspects: ['fire'],
  verb: 'Action in mid-air: a blazing 6 m dash along your heading that smashes through enemies. Each enemy you dash through gives the dash back',
  actionHint: 'Comet dash (air only; one per air time, refunded by every enemy it hits)', limit: 'No ground pound',
  course: 'Lines of floating foes over pits: chain dashes enemy to enemy', noMoves: ['groundPound'],
  gain(p) { p.suit.data.ready = true; },
  gauge: (p) => (p.suit.data.ready ? 1 : 0),
  step(p) { if (p.grounded && !p._isAir(p.state) && p.state !== 'rocket') p.suit.data.ready = true; return false; },
  action(p, input) {
    const d = p.suit.data; if (!isAir(p) || !d.ready || p.state === 'rocket') return false;
    const w = p._w, f = w && w.mag > 0.25 ? new THREE.Vector3(w.x, 0, w.z).normalize() : new THREE.Vector3(Math.sin(p.yaw), 0, Math.cos(p.yaw));
    d.dir = f; d.left = 6; d.hits = new Set(); d.ready = false; p.yaw = Math.atan2(f.x, f.z); p.setState('rocket');
    p._audio('whoosh', { pitch: 1.5 }); p._audio('fire', { pitch: 1.6, volume: 0.4 }); p._burst('ring', chest(p), { count: 1, size: 1.2, color: 0xff8a1f });
    return true;
  },
  states: {
    rocket(p, dt, input, w, t) {
      const d = p.suit.data, R = d.dir; p.vel.set(R.x * 22, 0, R.z * 22);
      const n = p.suitHitAround(1.4, 'dash', { skip: d.hits, at: chest(p), up: 0.4, damage: 2 });
      if (n > 0) { d.ready = true; p._audio('crit', { pitch: 1.3, volume: 0.5 }); p._shake?.(0.12, 80); }
      if ((d.fx = (d.fx || 0) - dt) <= 0) { d.fx = 0.03; p._burst('sparkle', chest(p), { count: 2, color: 0xffb347 }); }
      p._suitMove(dt, input, t);
      if (p.state !== 'rocket') return;
      d.left -= 22 * dt;
      if (p.wallT === 0 || d.left <= 0) { p.vel.multiplyScalar(0.35); p.vel.y = 2; p.jumpCutDone = true; p.setState('fall'); }
    },
  },
  land(p, impact, prev) { if (prev === 'rocket') p.suit.data.ready = true; return false; },
});

defineSuit({
  id: 'star_moonwalk', label: 'Moonwalk Suit', color: 0xe6ebf3, accent: 0xa77bff, P: 1, aspects: ['air'],
  verb: 'Your own moon gravity: jumps go much higher and land soft. Action in mid-air: one Moon Kick, a fresh jump from nothing',
  actionHint: 'Moon Kick (once per air time; any landing refills it)', limit: 'You cannot fall fast: no dive and no ground pound',
  course: 'Tall shafts, wide gaps, floating rocks far apart', noMoves: ['groundPound', 'dive'],
  tune(t) { t.gravityUp *= 0.55; t.gravityDown *= 0.5; if (t.maxFall) t.maxFall *= 0.6; },
  gain(p) { p.suit.data.kick = true; },
  gauge: (p) => (p.suit.data.kick ? 1 : 0),
  step(p) { if (p.grounded && !p._isAir(p.state)) p.suit.data.kick = true; return false; },
  action(p, input, t) {
    const d = p.suit.data; if (!isAir(p) || !d.kick) return false; d.kick = false;
    p.vel.y = (t.jumpVel || 14) * 0.85; p.grounded = false; p.jumpCutDone = true; p.setState('jump2');
    p._audio('jump2', { pitch: 0.7 }); p._burst('ring', p.pos, { count: 1, size: 1.4, color: 0xa77bff }); p._burst('sparkle', p.pos, { count: 8, color: 0xe6dcff });
    return true;
  },
});

// ------------------------------------------------------------------ pickups
class SuitPickup extends Collectible {
  constructor(part, ctx, suit) { super(part, ctx, { spinRate: 1.8, bobAmp: 0.15, radius: 0.7, centerY: 0.8 }); this.suit = suit; }
  onCollect(ctx) {
    const p = toWorld(this, 0, 0.8, 0, new THREE.Vector3());
    try { ctx.player?.giveSuit?.(this.suit); } catch (e) { console.error(e); }
    sound(ctx, 'powerup', { pos: p }); burst(ctx, 'ring', p, { color: this.suit === 'star_comet' ? ORANGE : VIOLET, size: 1.6 });
  }
}
function suitOrb(kit, c, a) {
  const F = SF(kit); const s = kit.group(); s.name = 'spin'; s.position.y = 0.4;
  const helm = kit.sphere(0.36, kit.mat(c)); helm.position.y = 0.05; s.add(helm);
  s.add(at(F.panel(0.5, 0.18, 0.08, a === CYAN ? 'glow' : 'navy', 0.04), 0, 0.42, 0.32));
  const r = ringFlat(kit, 0.55, 0.04, glowMat(kit, a, 1)); r.position.y = 0.4; r.rotation.x = 0.4; s.add(r);
  const g = kit.group(s); g.add(at(F.panel(0.8, 0.12, 0.8, 'navy', 0.05), 0, 0, 0)); return g;
}
const PU = (id, label, description, suit, c, a) => ({
  id: 'star_suit_' + id, category: 'items', label, description, size: [1.2, 1.6, 1.2], scaleMode: 'none', tier: 1, franchise: 'star',
  tags: ['star', 'space', 'suit', 'power', 'powerup', 'pickup'], props: {},
  buildMesh: (part, kit) => suitOrb(kit, c, a), colliders: () => [sensorCyl(0.7, 1.6)], create: (part, ctx) => new SuitPickup(part, ctx, suit),
  emits: ['collected'],
});
export const SUIT_PICKUPS = [
  PU('comet', 'Comet Suit', 'Power suit: Action in mid-air for a blazing dash that smashes through enemies; each hit gives the dash back. No ground pound', 'star_comet', ORANGE, CYAN),
  PU('moonwalk', 'Moonwalk Suit', 'Power suit: your own low gravity (huge floaty jumps) and one mid-air Moon Kick. No dive or ground pound', 'star_moonwalk', 0xe6ebf3, VIOLET),
];
