// cloud Wave 4: rides (defineVehicle) and the kart layer. Kart pieces here are franchise PROP pieces that act on any kart (the kit's
// kart_racer, rivals and class-kart vehicles all speak isKart / boost(k, t, src) / hitReact(kind)); lay them on kt_* road pieces
// (surface + theme 'cloud' give the cloud road). The full track "Jetstream Jubilee" is built from kt_* pieces with layChain.
//   Rides: Gale Racer (drift kart with a sail: tailwinds and Wind Lanes feed it boost), Cadet Frigate (class airship: ballast and
//          burner altitude, broadside), Thermal Sailplane (glider with the longest glide in the game; climbs only in updrafts).
//   Kart pieces: Gale Ribbon (a wind lane over the road: with it = boost, against it = drag; can flip every lap), Updraft Ring
//          (boost + hang time), Storm Eye (timed lightning on scorch marks: spin-out), Cloud Cushion (soft hump: launch hop),
//          Mast Slalom (pass masts on alternating sides to chain boosts), Supply Balloon (drops an item box on a timer),
//          Cloud Verge (a puffy soft barrier that bumps karts back), Jetstream Arch (start / finish arch with propellers).
import * as THREE from 'three';
import { defineVehicle } from '../../systems/vehicles/index.js';
import { BUILDERS } from '../../systems/vehicles/models.js';
import { box, cyl, ellipsoid } from '../../collision/shapes.js';
import { Mech, num, bool, str } from '../../parts/mech_util.js';
import { layChain, closeChain, pieceGeom, localToWorld, dirToWorld, DECK_Y } from '../../parts/kit_kart_track.js';
import { CK, puff, balloon, propeller, sail, boltMesh, ball, cylC, coneC, torusC } from './models.js';
import { mech, skyState } from './common.js';
import { N, B, S, T, C } from './skyway.js';
import { trackPiece, closeFit } from './retro.js';

const _v = new THREE.Vector3();
const TAU = Math.PI * 2;
const r3 = (v) => Math.round(v * 1000) / 1000;

// ================================================================== rides
const galeRacerRec = { id: 'cloud_gale_racer', label: 'Gale Racer', class: 'kart', model: { style: 'pennant', c: 0xd8342c, a: 0xf6f2e6, d: 0x3a4658, t: 0xc87a3a },
  stats: { top: 21, acc: 3.3, turn: 1.85, mass: 4, hull: 4 }, traits: ['kite'], tags: ['cloud', 'sail', 'wind', 'kart'],
  description: 'Gale Racer: the academy drift kart with a deployable sail. Hop and hold Jump while steering to drift; any tailwind or Wind Lane fills the sail for free boost (headwinds slow it), and it unfolds a kite on every jump. Press Interact next to it to get in' };
function sailOn(o, kit) { const F = CK(kit); const m = kit.cyl(0.04, 0.04, 1.4, F.m('copper'), 6); m.position.set(0, 0.6, -0.5); o.add(m); const s = sail(kit, 0.9, 1.0, 'canvas', 'cadet'); s.name = 'sail'; s.position.set(0, 0.75, -0.45); s.scale.setScalar(0.9); o.add(s); return o; }
const galeRacerDef = defineVehicle({ ...galeRacerRec, buildMesh: (kit, part) => sailOn(BUILDERS.kart(kit, galeRacerRec.model, part, galeRacerRec), kit) });
if (galeRacerDef) {
  const base = galeRacerDef.create;
  galeRacerDef.create = (part, ctx) => {
    const e = base(part, ctx); const up = e.update?.bind(e);
    // the sail: a tailwind (level wind along the heading) or riding inside any Wind Lane tops up the boost a little every step
    e.update = (dt, c) => { up?.(dt, c); try {
      if (!e.ridden && !e._ai) return; const w = ctx.weather?.windVec; const f = Math.sin(e.yaw ?? 0) * (w?.x || 0) + Math.cos(e.yaw ?? 0) * (w?.z || 0);
      const inLane = [...(skyState(ctx).lanes || [])].some((l) => l.on !== false && typeof l.closest === 'function' && l.pw?.length > 1 && l.closest(e.pos) < num(l.part, 'width', 1.6) + 0.8);
      if (f > 2 || inLane) e.boost?.(inLane ? 0.6 : 0.3, 0.25, 'sail'); else if (f < -4 && e.speed > 6) e.speed *= 1 - 0.15 * dt;
    } catch (err) {} };
    return e;
  };
}
const frigateDef = defineVehicle({ id: 'cloud_cadet_frigate', label: 'Cadet Frigate', class: 'airship', model: { style: 'galleon', c: 0x9a6a40, a: 0xf6f2e6, d: 0x3a4658, t: 0xd8342c },
  stats: { top: 11, acc: 7, turn: 0.65, mass: 9, hull: 16, climb: 2.4 }, traits: ['galleon', 'engines'], tags: ['cloud', 'academy', 'ship', 'convoy'],
  body: { radius: 2.1, height: 2.3 }, camScale: 1.7,
  description: 'Cadet Frigate: the academy training airship. Jump = burner, Crouch = vent: climb into faster wind layers, sink into calm ones; slow yaw, lots of momentum, Attack fires a broadside. Press Interact next to it to take the wheel' });
const sailplaneDef = defineVehicle({ id: 'cloud_thermal_sailplane', label: 'Thermal Sailplane', class: 'glider', model: { style: 'gull', c: 0xf6f2e6, a: 0xd8342c, d: 0x3a4658 },
  stats: { top: 17, turn: 1.4, mass: 1, hull: 2, ratio: 8.5, stall: 4.5 }, traits: [], tags: ['cloud', 'glider', 'thermal', 'soaring'],
  description: 'Thermal Sailplane: the longest glide in the game. No engine: dive for speed, and climb only in updrafts, Thermals and Wind Lanes, so plan a route between them. Press Interact next to it to climb in' });
export const RIDES = [galeRacerDef, frigateDef, sailplaneDef].filter(Boolean);

// ================================================================== kart pieces
const karts = (ctx, pos, r) => { try { return ctx.world?.entitiesInRadius?.(pos, r, (e) => e?.isKart && e.alive !== false) || []; } catch (e) { return []; } };
const kpiece = (id, label, description, size, extra, buildMesh, colliders, Cls) => mech(id, label, description, size, { category: 'sports', tags: ['kart', 'track', 'race', 'cloud', ...(extra.tags || [])], props: extra.props, tier: 1, scaleMode: 'none' }, buildMesh, colliders, Cls);
// local frame helpers
function toLocal(ent, p) { const dx = p.x - ent.pos.x, dz = p.z - ent.pos.z, c = Math.cos(-ent.yaw), s = Math.sin(-ent.yaw); return { x: dx * c + dz * s, y: p.y - ent.pos.y, z: -dx * s + dz * c }; }

// 1. Gale Ribbon
class GaleRibbon extends Mech {
  // Wave 4B: acts through kartHit (the kart physics calls it for every kart body near the piece: the player's AND the rivals')
  constructor(part, ctx) { super(part, ctx); this.dir = 1; this.ribbon = this.refs.ribbon; this.off = (() => { try { return ctx.events?.on?.('kartLap', (ev) => { if (ev?.player && bool(this.part, 'flip', true)) this.dir = (ev.lap || 1) % 2 ? 1 : -1; }); } catch (e) { return null; } })(); }
  step() { const L = num(this.part, 'length', 24); if (this.ribbon) { this.ribbon.rotation.y = this.dir > 0 ? 0 : Math.PI; this.ribbon.children.forEach((c, i) => { c.position.z = ((this.t * 9 + i * 2.4) % L) - L / 2; }); } }
  kartHit(l, k) {
    const L = num(this.part, 'length', 24), W = num(this.part, 'width', 6); if (Math.abs(l.x) > W / 2 || l.z < 0 || l.z > L || l.y < -1 || l.y > 4) return null;
    const f = k.fwd; if (!f) return null; const along = f.x * Math.sin(this.yaw) * this.dir + f.z * Math.cos(this.yaw) * this.dir;
    if (along > 0.4) k.boost?.(num(this.part, 'power', 0.5), 0.3, 'wind'); else if (along < -0.4 && k.speed > 5) k.speed *= 1 - num(this.part, 'drag', 0.25) / 60;
    return null;
  }
  dispose() { try { this.off?.(); } catch (e) {} }
}
const galeRibbon = kpiece('cloud_kt_gale_ribbon', 'Gale Ribbon', 'A wind lane laid over the road: karts driving WITH its arrows get a steady boost, karts against it are dragged back. With Flip on, the wind turns round every lap, so the fast line changes.', [6, 1, 24],
  { tags: ['wind', 'boost', 'lane'], props: { length: N('Length (m)', 24, 6, 80, 1, 'Along +Z'), width: N('Width (m)', 6, 2, 20, 0.5, 'Across the road'), power: N('Boost', 0.5, 0.1, 1.5, 0.05, 'Boost strength with the wind'), drag: N('Drag', 0.25, 0, 1, 0.05, 'Speed lost per second against it'), flip: B('Flip every lap', true, 'The wind reverses on each new lap of the player') } },
  (part, kit) => { const F = CK(kit); const L = num(part, 'length', 24), W = num(part, 'width', 6); const g = kit.group(); const r = kit.group(); r.name = 'ribbon'; r.position.z = L / 2; g.add(r); const m = kit.mat(0xbfeeff, { transparent: true, opacity: 0.55, depthWrite: false, emissive: 0x5fb8e8, emissiveIntensity: 0.6 });
    for (let i = 0; i < Math.ceil(L / 2.4); i++) { const a = new THREE.Mesh(new THREE.ConeGeometry(W * 0.22, 1.1, 3).rotateX(Math.PI / 2).scale(1, 0.08, 1), m); a.position.set(0, 0.45, -L / 2 + i * 2.4); a.castShadow = false; r.add(a); }
    for (const sx of [-1, 1]) { const p = kit.cyl(0.08, 0.08, 1.6, F.m('copper'), 6); p.position.set(sx * (W / 2 + 0.3), 0, 0.3); g.add(p); const f = kit.box(0.04, 0.4, 0.7, F.m('sky')); f.position.set(sx * (W / 2 + 0.3), 1.4, 0.7); g.add(f); }
    return g; }, () => [], GaleRibbon);
// 2. Updraft Ring
class UpRing extends Mech {
  constructor(part, ctx) { super(part, ctx); this.cd = new WeakMap(); this.ring = this.refs.ring; }
  step(dt) { if (this.ring) this.ring.rotation.z += dt * 0.8; }
  kartHit(l, k) { const R = num(this.part, 'radius', 3.5); if (Math.abs(l.z) > 1.4 || Math.hypot(l.x, l.y - R - 0.4) > R) return null; const now = this.ctx.time || 0; if ((this.cd.get(k) || 0) > now) return null; this.cd.set(k, now + 1.2); k.boost?.(num(this.part, 'power', 1.2), 1.1, 'ring'); this.sfx('kart_boost', { pitch: 1.2 }); this.burst('ring', this.world(0, R + 0.4, 0), { color: 0xbfeeff, size: R }); return null; }
}
const updraftRing = kpiece('cloud_kt_updraft_ring', 'Updraft Ring', 'A copper ring held up by a whirling updraft: drive or glide through the middle for a big boost and a lift off the road (stand it over a jump or a glide gap).', [7, 8, 1],
  { tags: ['ring', 'boost', 'glide', 'jump'], props: { radius: N('Radius (m)', 3.5, 1.5, 8, 0.25, 'Ring radius'), power: N('Boost', 1.2, 0.2, 3, 0.1, 'Boost strength') } },
  (part, kit) => { const F = CK(kit); const R = num(part, 'radius', 3.5); const g = kit.group(); const ring = kit.group(); ring.name = 'ring'; ring.position.y = R + 0.4; g.add(ring); const t = torusC(kit, R, 0.2, F.m('copper'), undefined, 36); ring.add(t); for (let i = 0; i < 6; i++) { const f = kit.box(0.5, 0.12, 0.3, F.m('cadet')); const a = (i / 6) * TAU; f.position.set(Math.cos(a) * R, Math.sin(a) * R, 0); f.rotation.z = a; ring.add(f); } const v = puff(kit, 2, 0.5, 2, F.t('cloud', 0.6), false); g.add(v); return g; }, () => [], UpRing);
// 3. Storm Eye
class StormEye extends Mech {
  constructor(part, ctx) { super(part, ctx); this.marks = this.refs.marks; this.cloud = this.refs.cloud; this.k = -1; this.strike = null; }
  step(dt, ctx) {
    const P = num(this.part, 'period', 3), n = Math.max(1, Math.round(num(this.part, 'marks', 3))); const t = ctx.time || 0; const i = Math.floor(t / P) % n, u = (t % P) / P;
    if (this.marks) this.marks.children.forEach((m, j) => { m.material.opacity = j === i ? 0.25 + 0.55 * u : 0.15; });
    if (i !== this.k && this.k >= 0) { const m = this.marks?.children[this.k]; if (m) { const at = this.world(m.position.x, 0, m.position.z); this.strike = { x: m.position.x, z: m.position.z, t }; try { const b = boltMesh(ctx.kit, num(this.part, 'height', 10)); b.position.copy(at); (ctx.root || ctx.scene)?.add(b); this._b = { o: b, t: 0.2 }; } catch (e) {} this.burst('sparkle', at, { count: 14, color: 0xfff36a }); this.sfx('thunder', { volume: 0.5 }); } }
    this.k = i; if (this._b) { this._b.t -= dt; if (this._b.t <= 0) { this._b.o.parent?.remove(this._b.o); this._b = null; } }
    if (this.cloud) this.cloud.rotation.y += dt * 0.4;
  }
  kartHit(l) { const s = this.strike; if (!s || (this.ctx.time || 0) - s.t > 0.2) return null; return Math.hypot(l.x - s.x, l.z - s.z) < 2.2 && l.y < 3 ? 'spin' : null; }
}
const stormEye = kpiece('cloud_kt_storm_eye', 'Storm Eye', 'A storm cloud parked over the road: lightning strikes its scorch marks one after another on a steady rhythm (the next mark glows brighter). A kart on a mark when it strikes spins out.', [10, 10, 10],
  { tags: ['lightning', 'hazard', 'timed', 'storm'], props: { marks: N('Marks', 3, 1, 6, 1, 'Scorch marks across the road (struck in order)'), spread: N('Spread (m)', 3.5, 1, 8, 0.25, 'Distance between marks (across X)'), period: N('Strike every (s)', 3, 0.8, 10, 0.1, 'Seconds between strikes'), height: N('Cloud height (m)', 10, 4, 30, 0.5, 'Height of the storm cloud') } },
  (part, kit) => { const F = CK(kit); const g = kit.group(); const n = Math.max(1, Math.round(num(part, 'marks', 3))), sp = num(part, 'spread', 3.5), H = num(part, 'height', 10); const marks = kit.group(); marks.name = 'marks'; g.add(marks); for (let i = 0; i < n; i++) { const m = new THREE.Mesh(new THREE.CircleGeometry(1.4, 20).rotateX(-Math.PI / 2), kit.mat(0x2a2430, { transparent: true, opacity: 0.2, depthWrite: false })); m.position.set((i - (n - 1) / 2) * sp, DECK_Y + 0.04, 0); m.castShadow = false; marks.add(m); } const cl = puff(kit, n * sp + 3, 2, 5, F.m('storm'), false); cl.name = 'cloud'; cl.position.y = H; g.add(cl); g.userData.refs = { marks, cloud: cl }; return g; }, () => [], StormEye);
// 4. Cloud Cushion
class Cushion extends Mech {
  constructor(part, ctx) { super(part, ctx); this.cd = new WeakMap(); this.sq = 0; }
  step(dt) { this.sq = Math.max(0, this.sq - dt * 3); this.object3D.scale.y = 1 - Math.sin(this.sq * Math.PI) * 0.4; }
  kartHit(l, k) { const W = num(this.part, 'width', 8); if (Math.abs(l.x) > W / 2 || Math.abs(l.z) > 1.6 || l.y > 2.5) return null; const now = this.ctx.time || 0; if ((this.cd.get(k) || 0) > now) return null; this.cd.set(k, now + 1.5); k.boost?.(0.4, 0.5, 'cushion'); this.sq = 1; this.sfx('bounce', { pitch: 0.8 }); return { launch: 7 }; }
}
const cushion = kpiece('cloud_kt_cloud_cushion', 'Cloud Cushion', 'A soft hump of packed cloud across the road: hitting it bounces the kart into a floaty hop (press Hop or Trick in the air for the trick boost).', [8, 1, 3],
  { tags: ['bump', 'jump', 'cloud', 'trick'], props: { width: N('Width (m)', 8, 3, 20, 0.5, 'Across the road') } },
  (part, kit) => { const F = CK(kit); const W = num(part, 'width', 8); const p = puff(kit, W, 0.7, 2.8, F.m('cloud')); p.position.y = DECK_Y - 0.1; return kit.group(p); }, part=>[ellipsoid(num(part,'width',8)*0.43,0.34,1.25,[0,DECK_Y-0.1,0])], Cushion);
// 5. Mast Slalom
class Slalom extends Mech {
  constructor(part, ctx) { super(part, ctx); this.state = new WeakMap(); }
  kartHit(l, k) {
    const n = Math.max(2, Math.round(num(this.part, 'masts', 4))), gap = num(this.part, 'gap', 8), off = num(this.part, 'offset', 2.5);
    const i = Math.round(l.z / gap); if (i < 0 || i >= n || Math.abs(l.z - i * gap) > 1) return null;
    const st = this.state.get(k) || { next: 0, chain: 0 }; if (i !== st.next) { if (i === 0) { st.next = 0; st.chain = 0; } else return null; }
    const mastX = (i % 2 ? 1 : -1) * off; const want = i % 2 ? -1 : 1; // pass each mast on the far side from it
    if (Math.sign(l.x - mastX) === want) { st.chain++; k.boost?.(0.25 + 0.12 * st.chain, 0.6, 'slalom'); } else st.chain = 0;
    st.next = i + 1; if (st.next >= n) { st.next = 0; st.chain = 0; } this.state.set(k, st); return null;
  }
}
const mastSlalom = kpiece('cloud_kt_mast_slalom', 'Mast Slalom', 'A row of pennant masts down the road, staggered left and right. Weave past each mast on the side away from it: every clean pass adds a bigger boost to the chain.', [8, 6, 24],
  { tags: ['slalom', 'boost', 'skill', 'masts'], props: { masts: N('Masts', 4, 2, 10, 1, 'Masts in the row'), gap: N('Gap (m)', 8, 4, 20, 0.5, 'Distance between masts (along +Z)'), offset: N('Stagger (m)', 2.5, 0.5, 6, 0.25, 'How far each mast sits off the centre line') } },
  (part, kit) => { const F = CK(kit); const g = kit.group(); const n = Math.max(2, Math.round(num(part, 'masts', 4))), gap = num(part, 'gap', 8), off = num(part, 'offset', 2.5); for (let i = 0; i < n; i++) { const x = (i % 2 ? 1 : -1) * off; const m = kit.cyl(0.14, 0.18, 5, F.m('woodDark'), 8); m.position.set(x, DECK_Y, i * gap); g.add(m); const f = kit.box(0.05, 0.6, 1.1, F.m(i % 2 ? 'gold' : 'cadet')); f.position.set(x, DECK_Y + 4.4, i * gap - 0.55); g.add(f); const a = coneC(kit, 0.4, 0.8, F.g(i % 2 ? 'gold' : 'cadet', 0.5), 3); a.rotation.z = (i % 2 ? 1 : -1) * Math.PI / 2; a.position.set(x - (i % 2 ? 1 : -1) * 1.2, DECK_Y + 0.6, i * gap); g.add(a); } return g; },
  (part) => { const n = Math.max(2, Math.round(num(part, 'masts', 4))), gap = num(part, 'gap', 8), off = num(part, 'offset', 2.5); return Array.from({ length: n }, (_, i) => cyl(0.25, 5, [(i % 2 ? 1 : -1) * off, DECK_Y, i * gap])); }, Slalom);
// 6. Supply Balloon
class SupplyBalloon extends Mech {
  constructor(part, ctx) { super(part, ctx); this.box = null; this.n = -1; this.bal = this.refs.bal; }
  step(dt, ctx) {
    const P = num(this.part, 'period', 8); const n = Math.floor((ctx.time || 0) / P); const u = ((ctx.time || 0) % P) / P;
    if (this.bal) this.bal.position.y = 6 + Math.sin(this.t * 0.8) * 0.3;
    if (n !== this.n) { this.n = n; const alive = this.box && this.box.alive !== false && !this.box._removed && !this.box.collected; if (!alive) { try { this.box = ctx.spawn?.('kart_item_box', { pos: [this.pos.x, this.pos.y + DECK_Y + 0.6, this.pos.z], props: {} }); } catch (e) { this.box = null; } this.burst('poof', this.world(0, 5, 0), { count: 8, color: 0xffffff }); this.sfx('pop', { pitch: 1.2 }); } }
    void u;
  }
}
const supplyBalloon = kpiece('cloud_kt_supply_balloon', 'Supply Balloon', 'A cadet supply balloon that hovers over the road and drops a fresh kart item box under itself every few seconds whenever the last one has been taken.', [3, 8, 3],
  { tags: ['items', 'item box', 'balloon', 'supply'], props: { period: N('Drop every (s)', 8, 2, 60, 0.5, 'Seconds between drops (only when the old box is gone)') } },
  (part, kit) => { const F = CK(kit); const g = kit.group(); const bal = kit.group(); bal.name = 'bal'; bal.position.y = 6; g.add(bal); const b = balloon(kit, 0.9, 'cadet', 'canvas', 1.1); bal.add(b); const crate = kit.box(0.8, 0.6, 0.8, F.m('woodLight')); crate.position.y = -0.8; bal.add(crate); g.userData.refs = { bal }; return g; }, () => [], SupplyBalloon);
// 7. Cloud Verge
class Verge extends Mech {
  constructor(part, ctx) { super(part, ctx); this.cd = new WeakMap(); }
  kartHit(l, k) { const L = num(this.part, 'length', 12); if (Math.abs(l.z) > L / 2 || Math.abs(l.x) > 1.4 || l.y > 2.5) return null; const now = this.ctx.time || 0; if ((this.cd.get(k) || 0) > now) return null; this.cd.set(k, now + 0.8); this.sfx('bounce', { pitch: 1.3, volume: 0.4 }); this.burst('poof', this.world(l.x, 0.5, l.z), { count: 6, color: 0xffffff }); return 'bump'; }
}
const verge = kpiece('cloud_kt_cloud_verge', 'Cloud Verge', 'A soft barrier of puffy cloud along the road edge (along Z): karts that brush it bounce back with a puff instead of a crash. Line open track edges over the void with it.', [2.6, 1.4, 12],
  { tags: ['barrier', 'edge', 'verge', 'soft', 'scenery'], props: { length: N('Length (m)', 12, 4, 60, 1, 'Along +Z') } },
  (part, kit) => { const F = CK(kit); const L = num(part, 'length', 12); const g = kit.group(); for (let z = -L / 2 + 1; z <= L / 2 - 0.9; z += 2) { const p = puff(kit, 2.4, 1.2, 2.2, F.m((z | 0) % 4 ? 'cloud' : 'cloudShade'), false); p.position.set(0, DECK_Y - 0.1, z); g.add(p); } return g; }, (part) => [box(2, 1.2, num(part, 'length', 12), [0, DECK_Y, 0])], Verge);
// 8. Jetstream Arch
class JetArch extends Mech { constructor(part, ctx) { super(part, ctx); this.props_ = [this.refs.pl, this.refs.pr]; } step(dt) { for (const p of this.props_) if (p) p.rotation.z += dt * 12; } }
const jetArch = kpiece('cloud_kt_jetstream_arch', 'Jetstream Arch', 'The academy start-and-finish arch: twin propeller towers, a chequered banner and cadet pennants spanning the road.', [18, 9, 2],
  { tags: ['arch', 'start', 'finish', 'banner', 'scenery'], props: { width: N('Width (m)', 16, 8, 40, 0.5, 'Inside width (across X)') } },
  (part, kit) => { const F = CK(kit); const W = num(part, 'width', 16); const g = kit.group(); const refs = {};
    for (const sx of [-1, 1]) { const t = F.panel(1.2, 7, 1.2, 'canvas', 0.08); t.position.x = sx * (W / 2 + 0.6); g.add(t); const cap = kit.cone(0.9, 1.2, F.m('cadet'), 8); cap.position.set(sx * (W / 2 + 0.6), 7, 0); g.add(cap); const pr = propeller(kit, 1.2, 3); pr.position.set(sx * (W / 2 + 0.6), 5.4, 0.7); g.add(pr); refs[sx < 0 ? 'pl' : 'pr'] = pr; }
    const ban = kit.box(W + 1.2, 1.2, 0.2, F.m('navy')); ban.position.y = 6.2; g.add(ban); for (let i = 0; i < Math.floor(W); i++) { const c = kit.box(0.5, 0.5, 0.22, F.m(i % 2 ? 'canvas' : 'dark')); c.position.set(-W / 2 + 0.5 + i, 6.5, 0); g.add(c); }
    g.userData.refs = refs; return g; },
  (part) => { const W = num(part, 'width', 16); return [box(1.2, 7, 1.2, [-(W / 2 + 0.6), 0, 0]), box(1.2, 7, 1.2, [W / 2 + 0.6, 0, 0])]; }, JetArch);
// Wave 4B (w4_retro): each piece is a REAL ribbon track piece (registerTrackPiece): sky road + its machine
const TH = { theme: 'cloud', surface: 'cloud', edgeL: 'rail', edgeR: 'rail' };
export const KART_PIECES = [
  trackPiece(galeRibbon, { ...TH, extraDef: { hazard: 'cloud_galeRibbon' }, fam: 'pads', length: 24, mounts: () => [{ f: 0 }] }),
  trackPiece(updraftRing, { ...TH, extraDef: { hazard: 'cloud_updraftRing' }, fam: 'jumps', desc: 'A kicker into a copper ring held up by a whirling updraft: fly through the middle for a big boost.',
    props: { height: N('Lip height', 1.4, 0.4, 3, 0.1, 'Height of the kicker lip (m)') },
    ops: (p, O) => [O.line(6), O.line(5, { rise: p.height, shape: 'kick', lip: 'trick' }), O.line(0.6, { rise: -p.height, shape: 'linear' }), O.line(10)], mounts: () => [{ f: 0.62, dy: -1 }] }),
  trackPiece(stormEye, { ...TH, extraDef: { hazard: 'cloud_stormEye' }, length: 24 }),
  trackPiece(cushion, { ...TH, extraDef: { hazard: 'cloud_cushion' }, fam: 'jumps', length: 12 }),
  trackPiece(mastSlalom, { ...TH, extraDef: { hazard: 'cloud_mastSlalom' }, fam: 'basics', props: { masts: N('Masts', 3, 2, 8, 1, 'Masts in the row'), gap: N('Gap (m)', 7, 4, 14, 0.5, 'Distance between masts') },
    ops: (p, O) => [O.line(Math.max(12, (p.masts - 1) * p.gap + 6))], mounts: () => [{ at: [0, 0, 3] }] }),
  trackPiece(supplyBalloon, { ...TH, fam: 'pads', length: 14, mounts: () => [{ f: 0.5, lat: 3 }, { f: 0.5, lat: -3 }] }),
  trackPiece(verge, { ...TH, extraDef: { hazard: 'cloud_verge' }, fam: 'scenery', edgeL: 'open', edgeR: 'open', length: 12, mounts: (p) => [{ f: 0.5, lat: p.width / 2 + 1 }, { f: 0.5, lat: -(p.width / 2 + 1) }] }),
  trackPiece(jetArch, { ...TH, id: 'cloud_kt_jetstream_arch', fam: 'basics', label: 'Jetstream Arch (finish line)', desc: 'A short straight whose jetstream arch stands over the start / finish line: lay it right after a Start Grid (the arch rises 4 m back, on the line). The race needs the kit Start Grid for its line and slots.', width: 14,
    props: { length: N('Length', 10, 6, 40, 1) },
    geom: (p, O) => ({ segs: [{ ops: [O.line(p.length)] }] }), mounts: () => [{ at: [0, 0, -4] }] }),
];

// ================================================================== full track: Jetstream Jubilee
// launch deck grid -> cloud road -> kicker jump through an updraft ring -> banked sweeper over the convoy -> the storm eye straight ->
// slalom -> cushion crest -> rainbow-ish mag arc home. Wind flips every lap on the Gale Ribbons.
export function jetstreamJubilee() {
  const R = { surface: 'cloud', theme: 'cloud', edgeL: 'rail', edgeR: 'rail' }; // a sky track: rails all round (no ground below)
  const list = [
    ['kt_grid', { ...R, length: 24, gridSlots: 8 }], ['cloud_kt_jetstream_arch', { ...R, length: 10 }], ['cloud_kt_gale_ribbon', { ...R, length: 18 }],
    ['kt_curve_90_wide', { ...R, radius: 34, bank: 10 }], ['kt_ramp_up', { ...R, rise: 5, length: 22 }], ['cloud_kt_updraft_ring', { ...R }],
    ['cloud_kt_supply_balloon', { ...R, length: 14 }], ['kt_bank_90', { ...R, radius: 26, bank: 28 }], ['cloud_kt_gale_ribbon', { ...R, length: 24 }], ['cloud_kt_storm_eye', { ...R, length: 24, marks: 3, spread: 4, period: 2.4, height: 12 }], ['kt_straight', { ...R, length: 6 }],
    ['kt_curve_90', { ...R, radius: 24 }], ['cloud_kt_mast_slalom', { ...R, masts: 3, gap: 7 }], ['kt_straight', { ...R, length: 6 }], ['kt_ramp_down', { ...R, rise: -5, length: 22 }], ['kt_hairpin', { ...R, radius: 18, angle: 90 }],
    ['cloud_kt_cloud_verge', { ...R, length: 10 }], ['cloud_kt_cloud_cushion', { ...R, length: 10 }],
  ];
  closeFit(list, layChain, closeChain, { pos: [0, 4, 0], yaw: 0 }, 'jj', { back: 10, side: 13 }); // index 1 is the finish arch
  const { parts, lastOut } = layChain(list, { pos: [0, 4, 0], yaw: 0 }, 'jj');
  const close = closeChain(parts, lastOut, 'jj_close'); if (close) { close.props = { ...close.props, ...R }; parts.push(close); }
  const out = [...parts]; let n = 0;
  const add = (type, pos, o = {}) => { out.push({ id: 'jjx' + ++n, type, pos: pos.map(r3), rot: 0, yaw: r3(o.yaw || 0), scale: o.scale || [1, 1, 1], props: o.props || {} }); };
  const byIdx = parts.filter((q) => q.type !== 'cloud_kt_jetstream_arch'); // placement indices below skip the finish arch piece
  const on = (idx, f, lat = 0, seg = 0) => { const p = byIdx[idx]; const s = pieceGeom(p)?.segs?.[seg]; if (!s) return null; const i = Math.round(f * (s.n - 1)); const q = [s.P[i][0] + s.L[i][0] * lat, s.P[i][1] + s.L[i][1] * lat, s.P[i][2] + s.L[i][2] * lat]; const t = dirToWorld(p, s.T[i]); return { pos: localToWorld(p, q), yaw: (Math.atan2(t[0], t[2]) * 180) / Math.PI }; };
  const put = (type, idx, f, lat = 0, props = {}, dy = 0, dyaw = 0) => { const k = on(idx, f, lat); if (k) add(type, [k.pos[0], k.pos[1] - DECK_Y + dy, k.pos[2]], { yaw: k.yaw + dyaw, props }); return k; };
  // race controller + arch on the grid, the cadet start deck around it
  const g = on(0, 0.88); if (g) add('kart_race_controller', g.pos, { yaw: g.yaw, props: { trackName: 'Jetstream Jubilee', laps: 3, racers: 8, width: 16, rival: 'closer' } });
  for (const [i, f] of [[1, 0.6], [7, 0.6]]) { const q = on(i, f, 0); if (q) add('kart_item_row', [q.pos[0], q.pos[1] + 0.6, q.pos[2]], { yaw: q.yaw + 90, props: { count: 4, spacing: 2.6 } }); }
  { const q = on(13, 0.5, 0); if (q) add('kart_coin_line', [q.pos[0], q.pos[1] + 0.6, q.pos[2]], { yaw: q.yaw, props: { count: 5, shape: 'zigzag' } }); }
  // scenery: a convoy of sloops circling under the long straight, academy towers, islands, clouds
  let mn = [Infinity, Infinity], mx = [-Infinity, -Infinity];
  for (const p of parts) for (const s of pieceGeom(p)?.segs || []) for (let i = 0; i < s.n; i += 4) { const w = localToWorld(p, s.P[i]); mn = [Math.min(mn[0], w[0]), Math.min(mn[1], w[2])]; mx = [Math.max(mx[0], w[0]), Math.max(mx[1], w[2])]; }
  const cx = (mn[0] + mx[0]) / 2, cz = (mn[1] + mx[1]) / 2;
  for (let i = 0; i < 3; i++) add('cloud_convoy_sloop', [cx - 10, -6, cz - 10], { props: { radius: 26, speed: 5, slot: i / 3, flag: ['red', 'gold', 'teal'][i] } });
  for (const [dx, dz, s] of [[-1, -1, 1.4], [1, -1, 1.2], [-1, 1, 1], [1, 1, 1.6], [0, -1.2, 1.1], [1.2, 0, 1.3]]) add('cloud_cumulonimbus_tower', [cx + dx * (mx[0] - mn[0]) * 0.62, -18, cz + dz * (mx[1] - mn[1]) * 0.62], { scale: [s, s, s] });
  { const k = on(0, 0.4, -14); if (k) { add('cloud_sky_island', [k.pos[0], k.pos[1] - DECK_Y - 1, k.pos[2]], { scale: [3, 1, 4] }); add('cloud_academy_tower', [k.pos[0] - 3, k.pos[1] - DECK_Y, k.pos[2]]); add('cloud_lecture_dome', [k.pos[0] - 2, k.pos[1] - DECK_Y, k.pos[2] + 9]); add('kart_grandstand', [k.pos[0] + 3, k.pos[1] - DECK_Y, k.pos[2] - 6], { yaw: k.yaw + 90, props: { length: 18 } }); } }
  { const k = on(0, 0.5, -14); if (k) add('start', [k.pos[0] + 2, k.pos[1] - DECK_Y + 0.2, k.pos[2]], { yaw: k.yaw }); } // on the academy island beside the grid
  return {
    version: 1, name: 'Cloudcastle Cadets: Jetstream Jubilee', franchise: 'cloud',
    settings: { sky: 'day', killY: -40, timeLimit: 0, gravity: 1, kits: { kart: true }, weather: { wind: [4, 0, 0] }, objectives: [{ type: 'race', label: 'Finish the Jetstream Jubilee in the top 3' }], objectiveMode: 'all' },
    ext: { v: 3, kart: { track: { name: 'Jetstream Jubilee' } } }, parts: out,
  };
}
