// carni power suits (defineSuit, src/play/player/suits.js) and their pickups (carni_suit_*):
//   Big Top Acrobat  move: a jump taken ON THE BEAT is 20% higher and grants one extra air flip; every enemy stomp in a chain
//                    (without touching the ground) bounces 10% higher (up to five). action: in the air a somersault kick
//                    along your facing (hits what it meets); on the ground a cartwheel. limit: off-beat jumps are ordinary.
//   Mainspring Suit  hold Action on the ground to wind your own key (up to three turns, ticking); let go to ZOOM forward like a
//                    wind-up toy, smashing foes, crates and Poster Walls (rush panels). Action next to any carni wind-up key winds
//                    it for free (does not spend the level's wind allowance). limit: you can't jump while winding.
import { diveBtn } from '../../input/diveButton.js';
import * as THREE from 'three';
import { sensorCyl } from '../../collision/shapes.js';
import { Collectible, burst, sound } from '../../gfx/partkit.js';
import { defineSuit } from '../../play/player/suits.js';
import { K, C, ball, cylC, coneC, torusC, windKey, stripeCyl } from './models.js';
import { beatsNow } from './mechs2.js';
import { windables, toast, tellOnce } from './windup.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const fwd = (p) => p.forward || V(Math.sin(p.yaw || 0), 0, Math.cos(p.yaw || 0));
const onBeat = (ctx) => { const b = beatsNow(ctx), ph = b - Math.floor(b); return ph < 0.2 || ph > 0.86; };
const GROUND_JUMPS = new Set(['jump', 'jump2', 'jump3', 'sideflip', 'backflip']);
// hit everything in front of p within r (actors, breakables, quest panels); kind as given
function sweepHit(p, r, kind, dmg, seen) {
  const ctx = p.ctx, f = fwd(p);
  for (const e of ctx.world?.entitiesInRadius?.(p.pos, r, (e) => e !== p && !e.dead && e.alive !== false && typeof e.onHit === 'function') || []) {
    if (seen?.has(e)) continue; const dx = e.pos.x - p.pos.x, dz = e.pos.z - p.pos.z; if (dx * f.x + dz * f.z < -0.4) continue;
    if (e.isPal || e.friendly) continue;
    try { e.onHit({ kind, damage: dmg, knock: 7, dir: V(dx, 0, dz).normalize(), from: p, pos: p.pos.clone() }, ctx); } catch (err) { /* */ }
    seen?.add(e);
  }
}

defineSuit({
  id: 'carni_acrobat', label: 'Big Top Acrobat', color: C.purple, accent: C.gold, P: 1, aspects: ['air'], tags: ['acrobat', 'rhythm', 'circus'],
  verb: 'Jump on the beat: 20% higher plus an extra air flip. Chain stomps without landing: each bounce 10% higher (up to 5)',
  actionHint: 'In the air: a somersault kick along your facing. On the ground: a quick cartwheel',
  limit: 'Off-beat jumps are ordinary; the chain resets when you land', course: 'Beat blocks, teeter boards and enemy-bounce chains',
  gain(p) { p.suit.data.chain = 0; tellOnce(p.ctx, 'acrobat', 'Big Top Acrobat: jump ON THE BEAT for height and a bonus flip!'); },
  gauge: (p) => Math.min(1, (p.suit.data.chain || 0) / 5),
  jump(p, kind) {
    if (!GROUND_JUMPS.has(kind) || !onBeat(p.ctx)) return;
    if (p.vel.y > 0) p.vel.y *= 1.2; p.airJumpsLeft = (p.airJumpsLeft || 0) + 1;
    p._burst?.('sparkle', p.pos, { count: 8, color: C.gold }); p._audio?.('bell', { pitch: 1.6, volume: 0.5 });
  },
  bounce(p) { const d = p.suit.data; d.chain = Math.min(5, (d.chain || 0) + 1); if (p.vel.y > 0) p.vel.y *= 1 + 0.1 * d.chain; p._burst?.('star', p.pos, { count: 3 + d.chain }); if (d.chain >= 3) p._audio?.('cheer', { volume: 0.4 }); },
  land(p) { const d = p.suit.data; d.encore=d.chain>0?.24:0;d.bonus=Math.min(5,d.chain||0);d.chain = 0; d.kick = 0; d.kicked = false; return false; },
  step(p, dt) { const d = p.suit.data; if (d.kick > 0) { d.kick -= dt; sweepHit(p, 1.6, 'dive', 1, d.kseen); } return false; },
  action(p) {
    const d = p.suit.data, f = fwd(p);
    if (p.grounded) { p.vel.x = f.x * 10; p.vel.z = f.z * 10; p.vel.y = Math.max(p.vel.y, 4); p._audio?.('whoosh', { pitch: 1.4 }); p.model?.squash?.(1.15); return true; }
    if (d.kicked) { p._audio?.('ui', { pitch: 0.5, volume: 0.3 }); return true; }
    d.kicked = true; d.kick = 0.45; d.kseen = new Set(); p.vel.x = f.x * 14; p.vel.z = f.z * 14; p.vel.y = Math.max(p.vel.y, 3);
    p._audio?.('whoosh', { pitch: 1.1 }); p._burst?.('ring', p.pos, { count: 1, size: 1.2, color: C.gold }); return true;
  },
});

defineSuit({
  id: 'carni_mainspring', label: 'Mainspring Suit', color: C.brass, accent: C.crimson, P: 2, aspects: ['clockwork'], tags: ['windup', 'dash', 'clockwork'],
  verb: 'Hold Action on the ground to wind your own key (three turns), let go to ZOOM ahead, smashing foes, crates and Poster Walls',
  actionHint: 'Next to any wind-up key: wind it for free. Otherwise hold to wind yourself up',
  limit: 'No jumping while you wind; the zoom goes straight', course: 'Poster walls, wind-up rides and long boardwalks',
  gain(p) { p.suit.data.wind = 0; tellOnce(p.ctx, 'mainspring', 'Mainspring Suit: HOLD Action to wind up, let go to zoom!'); },
  gauge: (p) => Math.min(1, (p.suit.data.wind || 0) / 3),
  action(p) {
    // a wind-up key in reach: wind it, free
    const ctx = p.ctx; let best = null, bd = 2.2;
    try { for (const w of windables(ctx)) { if (!w.canInteract?.()) continue; const d = w.keyPos().distanceTo(p.pos); if (d < bd) { bd = d; best = w; } } } catch (e) { /* */ }
    if (best) { best.wind('item', true); p._audio?.('switch', { pitch: 1.3 }); p.suit.data.used = true; return true; }
    p.suit.data.used = false; return true;
  },
  hold(p, dt, input) {
    const d = p.suit.data;
    if (diveBtn(input).held && p.grounded && !d.used && !(d.zoom > 0)) {
      const was = Math.floor(d.wind || 0); d.wind = Math.min(3, (d.wind || 0) + dt * 1.5); d.winding = true;
      if (Math.floor(d.wind) > was) { p._audio?.('switch', { pitch: 0.9 + Math.floor(d.wind) * 0.25 }); p._burst?.('sparkle', p.pos.clone().setY(p.pos.y + 1.2), { count: 5, color: C.bulb }); }
      const brake=Math.pow(.8,dt*60);p.vel.x*=brake;p.vel.z*=brake;
    } else if (d.winding) {
      d.winding = false; const w = d.wind || 0; d.wind = 0;
      if (w >= 0.6) { d.zoom = 0.35 + w * 0.2; d.zv = 13 + w * 4; d.seen = new Set(); p._audio?.('spring', { pitch: 1.2 }); p._burst?.('ring', p.pos, { count: 1, size: 1.5, color: C.brass }); try { p.ctx.events?.emit?.('suitAction', { id: 'carni_mainspring', kind: 'zoom' }); } catch (e) {} }
    }
  },
  step(p, dt) {
    const d = p.suit.data;
    if (d.zoom > 0) { d.zoom -= dt; const f = fwd(p); p.vel.x = f.x * d.zv; p.vel.z = f.z * d.zv; sweepHit(p, 1.8, 'dash', 2, d.seen); if ((d.fx = (d.fx || 0) - dt) <= 0) { d.fx = 0.06; p._burst?.('smoke', p.pos, { count: 1 }); } }
    return false;
  },
  jump(p) { const d = p.suit.data; if (d.winding) { p.vel.y *= 0.5; } },
});

// ---------------------------------------------------------------- pickups
const player = (ctx) => ctx.player || null;
class SuitPickup extends Collectible {
  constructor(part, ctx, id) { super(part, ctx, { spinRate: 1.4, bobAmp: 0.1, radius: 0.7, centerY: 0.6 }); this.suitId = id; this.away = 0; }
  update(dt, ctx) { if (this.away > 0) { this.away -= dt; if (this.away <= 0) { this.collected = false; this.object3D.visible = true; const n = this.spinNode; if (n) { n.scale.setScalar(1); n.position.y = this.baseY; } try { this.setCollidersEnabled(true); } catch (e) {} } return; } if (player(ctx)?.suit?.id === this.suitId && !this.collected) return; super.update(dt, ctx); }
  onCollect(ctx) { const p = player(ctx); try { p?.giveSuit?.(this.suitId); } catch (e) { console.error(e); } sound(ctx, 'powerup', { pos: this.pos }); burst(ctx, 'confetti', this.pos.clone().setY(this.pos.y + 0.7), { count: 18 }); }
  afterCollect(dt) { this.ct = (this.ct || 0) + dt; const n = this.spinNode; if (n) { n.position.y += dt * 4; n.scale.multiplyScalar(Math.max(0, 1 - dt * 6)); } if (this.ct > 0.3) { const r = +(this.part.props?.respawn ?? 8); if (r > 0 && !this.part.spawned) { this.object3D.visible = false; this.away = r; this.ct = 0; } else this.gone?.(); } }
}
const suitPickup = (id, suit, label, description, look) => ({
  id, category: 'powerups', label, description, size: [1.2, 1.8, 1.2], scaleMode: 'none', tier: 1, franchise: 'carni', tags: ['suit', 'power suit', 'costume', 'carnival', 'ability', suit],
  props: { respawn: { type: 'number', label: 'Comes back after (s)', default: 8, min: 0, max: 120, step: 1, tip: '0 = once only' } },
  buildMesh: (part, kit) => { const F = K(kit); const g = kit.group(); const plinth = stripeCyl(kit, 0.6, 0.65, 0.3, 10, 'crimson', 'cream', 2); g.add(plinth); const rim = kit.cyl(0.67, 0.67, 0.05, F.m('brass'), 18); rim.position.y = 0.3; g.add(rim);
    const sp = kit.group(); sp.name = 'spin'; sp.position.y = 0.4; g.add(sp); look(kit, F, sp); return g; },
  colliders: () => [sensorCyl(0.7, 1.8)], create: (part, ctx) => new SuitPickup(part, ctx, suit),
});
const acrobatPickup = suitPickup('carni_suit_acrobat', 'carni_acrobat', 'Big Top Acrobat Suit', 'Power suit: a spangled purple leotard and gold cape. Jumps on the beat go 20% higher and add an air flip; chained stomps bounce higher each time; Action is a somersault kick (air) or a cartwheel (ground).',
  (kit, F, sp) => { const body = coneC(kit, 0.35, 0.8, F.m('purple'), 10); body.position.y = 0.45; sp.add(body); const cape = kit.box(0.6, 0.7, 0.04, F.m('gold')); cape.position.set(0, 0.45, -0.25); cape.rotation.x = 0.2; sp.add(cape); const st = ball(kit, 0.12, F.g('bulb', 1)); st.position.y = 1.0; sp.add(st); });
const mainspringPickup = suitPickup('carni_suit_mainspring', 'carni_mainspring', 'Mainspring Suit', 'Power suit: a brass wind-up suit with a big key on the back. Hold Action to wind yourself up, release to ZOOM ahead and smash foes, crates and Poster Walls. Action at any wind-up key winds it for free.',
  (kit, F, sp) => { const body = cylC(kit, 0.32, 0.36, 0.7, F.m('brass'), 14); body.position.y = 0.45; sp.add(body); const band = torusC(kit, 0.34, 0.05, F.m('crimson')); band.rotation.x = Math.PI / 2; band.position.y = 0.55; sp.add(band); const k = windKey(kit, 0.9); k.position.set(0, 0.5, -0.4); k.rotation.y = Math.PI; sp.add(k); });
export const SUIT_PICKUPS = [acrobatPickup, mainspringPickup];
