// dune Wave 4 RACING: three rides (defineVehicle) + eight themed kart-track pieces + the full track "Solstice Sprint".
// Rides (each has one thing no other ride does):
//   Scarab Speedster  drift kart (class kart, rally trait: handbrake drifts on sand). Shell banks sunlight: every second in direct sun
//                     tops up a small boost; shade drains it.
//   Sunsail Skimmer   class-unique hover skiff whose top speed follows the light where it is: 55% in shade or at night, 100% in sun,
//                     115% inside a sunbeam. Race it across a Sun Wheel courtyard.
//   Dune Board        sand board (class sled, gravity powered): glides on sand and dunes, tuck to gain speed downhill.
// Kart pieces (franchise PROP pieces that act on any kart: isKart / boost / hitReact; lay them on kt_* road pieces):
//   Quicksand Pit     a sinking patch: karts are dragged and sink unless they hit it boosting (or hop over).
//   Beam Chicane      two sun pylons fire beams across the road in turn on a beat: touch a beam = spin-out.
//   Sun Glyph Strip   boost glyphs that only fire while the strip is in SUNLIGHT (moving shadows, Sun Wheel, night turn them off).
//   Sandfall Gate     a pouring curtain over the road on a duty cycle: through the pour = big slow-down, through the gap = clean.
//   Crusher Tunnel    tomb tunnel with ceiling slabs that slam in sequence: under a slab when it lands = flattened (stuck).
//   Dune Crest        a wind-carved sand crest: launch + air-trick boost, but a sideways landing slides you off line.
//   Scarab Roller     a giant scarab rolling its sand ball across the road and back: hit the ball = tumble, the scarab = bump.
//   Pyramid Gate      start / finish arch: two stepped pyramids and a sun disc banner.
// (The Boulder Run mechanism also spins karts out and is used on the downhill.)
import * as THREE from 'three';
import { defineVehicle } from '../../systems/vehicles/index.js';
import { BUILDERS } from '../../systems/vehicles/models.js';
import { box, cyl, ellipsoid } from '../../collision/shapes.js';
import { Mech, num, bool, str } from '../../parts/mech_util.js';
import { layChain, closeChain, pieceGeom, localToWorld, dirToWorld, DECK_Y } from '../../parts/kit_kart_track.js';
import { D, C, glyph, sunDisc, ball, cylC, coneC, torusC, tombBlock, scarabBody, palmTree, obelisk } from './models.js';
import { mech, NUM, BOOL } from './common.js';
import { lightAt } from './sun.js';
import { BeamDraw } from './beams.js';
import { trackPiece, closeFit } from './retro.js';

const r3 = (v) => Math.round(v * 1000) / 1000;
const _v = new THREE.Vector3(), _w = new THREE.Vector3();
const driven = (e) => !!(e.rider || e.driver || e.occupied || e.ctx?.player?.mounted === e);

// ================================================================== rides
const speedsterRec = { id: 'dune_scarab_speedster', label: 'Scarab Speedster', class: 'kart', franchise: 'dune', model: { style: 'sprocket', c: 0x2a4fa8, a: 0xf2b632, d: 0x23202a },
  stats: { top: 20, acc: 3.1, turn: 1.9, mass: 5, hull: 5 }, traits: ['rally'], tags: ['dune', 'kart', 'scarab', 'sand', 'solar'], tier: 1,
  description: 'Scarab Speedster: a drift kart under a lapis scarab shell. Handbrake drifts on sand. The shell banks sunlight: driving in direct sun keeps topping up a little boost, shade drains it. Press Interact next to it to get in' };
function shellOn(o, kit) { const F = D(kit); const s = scarabBody(kit, 0.7, 'lapis', { trim: 'gold' }); s.position.set(0, 0.55, -0.35); s.scale.set(1, 0.6, 1); o.add(s); const d = sunDisc(kit, 0.3); d.position.set(0, 1.25, -0.6); o.add(d); return o; }
const speedsterDef = defineVehicle({ ...speedsterRec, buildMesh: (kit, part) => shellOn(BUILDERS.kart(kit, speedsterRec.model, part, speedsterRec), kit) });
if (speedsterDef) {
  const base = speedsterDef.create;
  speedsterDef.create = (part, ctx) => {
    const e = base(part, ctx); const up = e.update?.bind(e); let acc = 0, bank = 0;
    e.update = (dt, c) => { up?.(dt, c); try {
      if (!driven(e)) return; acc -= dt; if (acc > 0) return; acc = 0.5;
      const L = lightAt(ctx, e.pos, e); bank = L >= 1 ? Math.min(3, bank + 0.5) : Math.max(0, bank - 0.5);
      if (bank >= 1 && e.speed > 4) { e.boost?.(0.25 + bank * 0.1, 0.5, 'sun'); }
    } catch (err) {} };
    return e;
  };
}
const skimmerRec = { id: 'dune_sunsail_skimmer', label: 'Sunsail Skimmer', class: 'hover', franchise: 'dune', model: { style: 'skiff', c: 0xd8b25a, a: 0xf2b632, d: 0x2a4fa8 },
  stats: { top: 22, acc: 3.4, turn: 1.6, mass: 3, hull: 4 }, traits: ['sail'], tags: ['dune', 'hover', 'sail', 'solar', 'light', 'signature'], tier: 1,
  description: 'Sunsail Skimmer: a hover skiff that runs on light. Top speed follows the light where it is: 55% in shade or at night, full in direct sun, 115% inside a sunbeam. Race it through moving shadows. Press Interact next to it to get in' };
function goldSail(o, kit) { const F = D(kit); const m = cylC(kit, 0.05, 0.05, 2.2, F.m('clay'), 6); m.position.set(0, 1.3, 0.1); o.add(m); const s = kit.box(0.04, 1.5, 1.1, F.g('glow', 0.5)); s.name = 'sail'; s.position.set(0, 1.6, -0.3); o.add(s); return o; }
const skimmerDef = defineVehicle({ ...skimmerRec, buildMesh: (kit, part) => goldSail(BUILDERS.hover(kit, skimmerRec.model, part, skimmerRec), kit) });
if (skimmerDef) {
  const base = skimmerDef.create;
  skimmerDef.create = (part, ctx) => {
    const e = base(part, ctx); const up = e.update?.bind(e); let acc = 0, S0 = null, top0 = 0, f = 1;
    e.update = (dt, c) => { try {
      if (e.S !== S0) { S0 = e.S; top0 = e.S.top; }
      acc -= dt; if (acc <= 0) { acc = 0.25; const L = lightAt(ctx, e.pos, e); f = L >= 1.5 ? 1.15 : L >= 1 ? 1 : 0.55; }
      e.S.top = top0 * f; e.solar = f;
    } catch (err) {} up?.(dt, c); };
    return e;
  };
}
const boardDef = defineVehicle({ id: 'dune_dune_board', label: 'Dune Board', class: 'sled', franchise: 'dune', model: { style: 'board', c: 0xf2b632, a: 0x2a4fa8 },
  stats: { top: 24, acc: 3, turn: 2.3, mass: 1, hull: 2 }, traits: ['carve'], glide: ['sand', 'grass'], riderPose: 'stand', tags: ['dune', 'board', 'sand', 'sled'], tier: 0,
  description: 'Dune Board: a lacquered sand board. Gravity powered: it glides on sand, dunes and grass; tuck (Crouch) downhill, carve clean turns to keep speed. Press Interact next to it to hop on' });
export const RIDES = [speedsterDef, skimmerDef, boardDef].filter(Boolean);

// ================================================================== kart pieces
const karts = (ctx, pos, r) => { try { return ctx.world?.entitiesInRadius?.(pos, r, (e) => e?.isKart && e.alive !== false) || []; } catch (e) { return []; } };
const kpiece = (id, label, description, size, extra, buildMesh, colliders, Cls) => mech(id, label, description, size, { category: 'sports', tags: ['kart', 'track', 'race', 'dune', ...(extra.tags || [])], props: extra.props, tier: 1, scaleMode: 'none' }, buildMesh, colliders, Cls);
function toLocal(ent, p) { const dx = p.x - ent.pos.x, dz = p.z - ent.pos.z, c = Math.cos(-ent.yaw), s = Math.sin(-ent.yaw); return { x: dx * c + dz * s, y: p.y - ent.pos.y, z: -dx * s + dz * c }; }
const N = (label, d, min, max, step, tip) => ({ type: 'number', label, default: d, min, max, step, tip });
// beat phase helpers: deterministic from ctx.time
const phaseOf = (ctx, period, offset = 0) => ((((ctx.time || 0) / period + offset) % 1) + 1) % 1;

// 1. Quicksand Pit
// Wave 4B (w4_retro): the pieces act through kartHit (the kart physics calls it for every kart body near: player AND rivals)
class QuickPit extends Mech {
  constructor(part, ctx) { super(part, ctx); this.swirl = this.refs.swirl; }
  step(dt) { if (this.swirl) this.swirl.rotation.y += dt * 0.8; }
  kartHit(l, k) {
    const W = num(this.part, 'width', 7), Lz = num(this.part, 'length', 7); if (Math.abs(l.x) > W / 2 || Math.abs(l.z) > Lz / 2 || l.y > DECK_Y + 0.8 || k.airborne) return null;
    if ((k.boostT || 0) > 0) return null; // boosting skims over the top
    if (k.speed > 6) k.speed = Math.max(6, k.speed * (1 - num(this.part, 'drag', 1.6) / 120)); if (((this.ctx.time || 0) * 10 | 0) % 4 === 0) this.burst('dust', this.world(l.x, 0.4, l.z), { count: 1, color: 0xd9b77a });
    return null;
  }
}
const quickPit = kpiece('dune_kt_quicksand_pit', 'Quicksand Pit', 'A sinking patch of quicksand on the road: karts rolling through are dragged nearly to a stop, unless they hit it while boosting (a mini-turbo or a Sun Glyph) or hop clean over it.', [7, 0.6, 7],
  { tags: ['sand', 'hazard', 'off-road', 'slow'], props: { width: N('Width (m)', 7, 2, 20, 0.5, 'Across the road (X)'), length: N('Length (m)', 7, 2, 30, 0.5, 'Along the road (Z)'), drag: N('Drag', 1.6, 0.3, 4, 0.1, 'How hard it drags') } },
  (part, kit) => { const F = D(kit); const W = num(part, 'width', 7), L = num(part, 'length', 7); const g = kit.group(); const pit = kit.mesh(new THREE.CircleGeometry(0.5, 28).rotateX(-Math.PI / 2), kit.mat(0xc9a25e, { roughness: 1 })); pit.scale.set(W, 1, L); pit.position.y = DECK_Y + 0.03; pit.receiveShadow = true; g.add(pit);
    const sw = kit.group(); sw.name = 'swirl'; sw.position.y = DECK_Y + 0.05; g.add(sw); for (let i = 0; i < 3; i++) { const t = torusC(kit, 0.12 + i * 0.12, 0.02, F.m('sandDark'), undefined, 20, Math.PI * 1.3); t.rotation.x = Math.PI / 2; t.rotation.z = i * 2; t.scale.set(W, L, 1); sw.add(t); }
    g.userData.refs = { swirl: sw }; return g; }, () => [], QuickPit);
// 2. Beam Chicane
class BeamChicane extends Mech {
  constructor(part, ctx) { super(part, ctx); this.draw = null; this.cd = new WeakMap(); this.lamps = [this.refs.l0, this.refs.l1]; this.on = false; this.z = 0; }
  step(dt, ctx) {
    const W = num(this.part, 'width', 12), gap = num(this.part, 'gap', 6), P = num(this.part, 'period', 2.4); const u = phaseOf(ctx, P, num(this.part, 'phase', 0));
    const which = u < 0.5 ? 0 : 1, local = (u % 0.5) / 0.5, on = local > 0.3; // 30% of each half is the warm-up glow
    this.draw ||= new BeamDraw(ctx); this.draw.begin();
    const z = which ? gap / 2 : -gap / 2; this.on = on; this.z = z;
    if (on) this.draw.add(this.world(-W / 2, 1.0, z), this.world(W / 2, 1.0, z), 'gold', 1.4, ctx.time || 0);
    this.draw.end();
    this.lamps.forEach((l, i) => { if (l) l.scale.setScalar(i === which ? (on ? 1.3 : 0.7 + local * 1.5) : 0.6); });
  }
  kartHit(l, k) {
    const W = num(this.part, 'width', 12); if (!this.on || Math.abs(l.x) > W / 2 || Math.abs(l.z - this.z) > 0.9 || l.y > 2.5) return null;
    const now = this.ctx.time || 0; if ((this.cd.get(k) || 0) > now) return null; this.cd.set(k, now + 1.2); this.burst('sparkle', this.world(l.x, 1, l.z), { count: 8, color: 0xffd65a }); return 'spin';
  }
  dispose() { this.draw?.dispose(); }
}
const beamChicane = kpiece('dune_kt_beam_chicane', 'Beam Chicane', 'Two pairs of sun pylons across the road fire a sunbeam in turn on a steady beat (the next one glows first). Drive through the dark one: touching a live beam spins you out.', [14, 3, 8],
  { tags: ['beam', 'light', 'timed', 'hazard', 'chicane'], props: { width: N('Width (m)', 12, 6, 24, 0.5, 'Road width between the pylons'), gap: N('Gap (m)', 6, 2, 16, 0.5, 'Distance between the two beams (Z)'), period: N('Beat (s)', 2.4, 1, 8, 0.1, 'Seconds for both beams to take a turn'), phase: N('Phase', 0, 0, 1, 0.05, 'Offset in the beat (sync several)') } },
  (part, kit) => { const F = D(kit); const W = num(part, 'width', 12), gap = num(part, 'gap', 6); const g = kit.group(); const refs = {};
    [-gap / 2, gap / 2].forEach((z, i) => { for (const sx of [-1, 1]) { const p = obelisk(kit, 2.4, 0.6); p.position.set(sx * (W / 2 + 0.5), 0, z); g.add(p); } const lamp = sunDisc(kit, 0.35); lamp.position.set(-(W / 2 + 0.5), 1.0, z); lamp.rotation.y = Math.PI / 2; g.add(lamp); refs['l' + i] = lamp; });
    g.userData.refs = refs; return g; },
  (part) => { const W = num(part, 'width', 12), gap = num(part, 'gap', 6); const o = []; for (const z of [-gap / 2, gap / 2]) for (const sx of [-1, 1]) {
    const x = sx * (W / 2 + 0.5);
    o.push(box(1.02, 0.5, 1.02, [x, 0, z]), box(0.50, 0.7, 0.50, [x, 0.5, z]), box(0.39, 1.13, 0.39, [x, 1.2, z]));
  } return o; }, BeamChicane);
// 3. Sun Glyph Strip
class SunStrip extends Mech {
  constructor(part, ctx) { super(part, ctx); this.cd = new WeakMap(); this.lit = true; this.acc = 0; this.glyphs = this.refs.glyphs; this.glyphs?.children.forEach((c) => { if (c.material) c.material = c.material.clone(); }); }
  step(dt, ctx) { this.acc -= dt; if (this.acc <= 0) { this.acc = 0.3; const L = lightAt(ctx, this.world(0, DECK_Y + 0.2, 0), this); const was = this.lit; this.lit = L >= 1; if (was !== this.lit && this.glyphs) this.glyphs.children.forEach((c) => { if (c.material) c.material.emissiveIntensity = this.lit ? 1 : 0.05; }); } }
  kartHit(l, k) {
    if (!this.lit) return null; const W = num(this.part, 'width', 4), Lz = num(this.part, 'length', 4); if (Math.abs(l.x) > W / 2 || Math.abs(l.z) > Lz / 2 || l.y > 2) return null;
    const now = this.ctx.time || 0; if ((this.cd.get(k) || 0) > now) return null; this.cd.set(k, now + 0.8); k.boost?.(num(this.part, 'power', 1.2), 1, 'glyph'); this.sfx('boost', { pitch: 1.2 }); return null;
  }
}
const sunStrip = kpiece('dune_kt_sun_strip', 'Sun Glyph Strip', 'Golden boost glyphs set in the road that fire only while they lie in SUNLIGHT. Put them where an obelisk shadow sweeps over, under a Sun Wheel, or on the night side of a track: the fast line changes with the light.', [4, 0.4, 4],
  { tags: ['boost', 'light', 'sun', 'pad'], props: { width: N('Width (m)', 4, 2, 12, 0.5, 'Across'), length: N('Length (m)', 4, 2, 12, 0.5, 'Along'), power: N('Boost', 1.2, 0.3, 3, 0.1, 'Boost strength') } },
  (part, kit) => { const W = num(part, 'width', 4), L = num(part, 'length', 4); const g = kit.group(); const gl = kit.group(); gl.name = 'glyphs'; g.add(gl); const base = kit.box(W, 0.05, L, D(kit).m('lapis')); base.position.y = DECK_Y + 0.02; g.add(base);
    for (let i = 0; i < 3; i++) { const a = kit.mesh(new THREE.ConeGeometry(W * 0.28, L * 0.25, 3).rotateX(Math.PI / 2).scale(1, 0.06, 1), kit.mat(0xffd65a, { emissive: 0xffb020, emissiveIntensity: 1 })); a.position.set(0, DECK_Y + 0.06, -L / 3 + i * (L / 3)); gl.add(a); }
    g.userData.refs = { glyphs: gl }; return g; }, () => [], SunStrip);
// 4. Sandfall Gate
class SandGate extends Mech {
  constructor(part, ctx) { super(part, ctx); this.cd = new WeakMap(); this.fall = this.refs.fall; this.pour = false; }
  step(dt, ctx) {
    const P = num(this.part, 'period', 3), duty = num(this.part, 'duty', 0.55); const u = phaseOf(ctx, P, num(this.part, 'phase', 0)); const pour = u < duty; const warn = !pour && u > 0.85; this.pour = pour;
    if (this.fall) { this.fall.visible = pour || warn; this.fall.scale.y = pour ? 1 : 0.25; this.fall.children.forEach((c, i) => { c.position.y = ((this.t * 3 + i * 0.5) % 1) * -0.4; }); }
  }
  kartHit(l, k) {
    const W = num(this.part, 'width', 12); if (!this.pour || Math.abs(l.x) > W / 2 || Math.abs(l.z) > 1 || l.y > 4) return null;
    const now = this.ctx.time || 0; if ((this.cd.get(k) || 0) > now) return null; this.cd.set(k, now + 1); k.speed *= 0.35; this.burst('dust', this.world(l.x, 1, l.z), { count: 12, color: 0xe0c084 }); return 'wobble';
  }
}
const sandGate = kpiece('dune_kt_sandfall_gate', 'Sandfall Gate', 'A carved lintel over the road that pours a curtain of sand on a steady rhythm (it trickles just before it pours). Drive through the gap; through the pour you lose most of your speed.', [14, 6, 2],
  { tags: ['sand', 'timed', 'gate', 'curtain', 'hazard'], props: { width: N('Width (m)', 12, 6, 24, 0.5, 'Inside width'), period: N('Cycle (s)', 3, 1, 10, 0.1, 'Pour + gap'), duty: N('Pour share', 0.55, 0.2, 0.85, 0.05, 'Part of the cycle it pours'), phase: N('Phase', 0, 0, 1, 0.05, 'Offset') } },
  (part, kit) => { const F = D(kit); const W = num(part, 'width', 12); const g = kit.group(); for (const sx of [-1, 1]) { const t = tombBlock(kit, 1.2, 5, 1.6, { band: true }); t.position.x = sx * (W / 2 + 0.6); g.add(t); } const lin = tombBlock(kit, W + 2.4, 1, 1.8, { band: true }); lin.position.y = 5; g.add(lin);
    const fall = kit.group(); fall.name = 'fall'; fall.position.y = 5; g.add(fall); const m = kit.mat(0xe6c27a, { transparent: true, opacity: 0.8, roughness: 1 }); for (let i = 0; i < 2; i++) { const s = kit.mesh(new THREE.PlaneGeometry(W, 5).translate(0, -2.5, 0), m); s.position.z = i ? 0.15 : -0.15; s.castShadow = false; fall.add(s); }
    g.userData.refs = { fall }; return g; },
  (part) => { const W = num(part, 'width', 12); return [box(1.2, 5, 1.6, [-(W / 2 + 0.6), 0, 0]), box(1.2, 5, 1.6, [W / 2 + 0.6, 0, 0])]; }, SandGate);
// 5. Crusher Tunnel
class Crushers extends Mech {
  constructor(part, ctx) { super(part, ctx); this.cd = new WeakMap(); this.slabs = this.refs.slabs?.children || []; this.down = []; }
  step(dt, ctx) {
    const n = this.slabs.length, P = num(this.part, 'period', 2), H = 4.2;
    for (let i = 0; i < n; i++) {
      const u = phaseOf(ctx, P, -i / n * num(this.part, 'wave', 0.5)); // a wave of slams down the tunnel
      const drop = u < 0.12 ? u / 0.12 : u < 0.3 ? 1 : u < 0.7 ? 1 - (u - 0.3) / 0.4 : 0; const s = this.slabs[i]; s.position.y = H - (H - DECK_Y - 0.6) * drop * drop; this.down[i] = drop > 0.95;
    }
  }
  kartHit(l, k) {
    const gap = num(this.part, 'gap', 6), W = num(this.part, 'width', 10); if (Math.abs(l.x) > W / 2 || l.y > 2.5) return null;
    for (let i = 0; i < this.slabs.length; i++) { if (!this.down[i] || Math.abs(l.z - i * gap) > 1.6) continue; const now = this.ctx.time || 0; if ((this.cd.get(k) || 0) > now) return null; this.cd.set(k, now + 1.5); k.speed = 0; this.sfx('stomp', { pitch: 0.7 }); this.burst('dust', this.world(l.x, 0.5, l.z), { count: 14, color: 0xd9b77a }); return 'squash'; }
    return null;
  }
}
const crusherTunnel = kpiece('dune_kt_crusher_tunnel', 'Crusher Tunnel', 'A tomb tunnel over the road with carved ceiling slabs that slam down one after another in a wave. Time your run between them: under a slab when it lands, you are flattened to a stop.', [12, 6, 20],
  { tags: ['tunnel', 'crusher', 'timed', 'tomb', 'hazard'], props: { slabs: N('Slabs', 3, 1, 6, 1, 'Slabs along +Z'), gap: N('Gap (m)', 6, 3, 12, 0.5, 'Between slabs'), width: N('Width (m)', 10, 6, 20, 0.5, 'Inside'), period: N('Cycle (s)', 2, 1, 6, 0.1, 'Each slab slams once per cycle'), wave: N('Wave', 0.5, 0, 1, 0.05, 'Delay share down the tunnel') } },
  (part, kit) => { const F = D(kit); const n = Math.max(1, Math.round(num(part, 'slabs', 3))), gap = num(part, 'gap', 6), W = num(part, 'width', 10); const g = kit.group(); const L = (n - 1) * gap + 4;
    for (const sx of [-1, 1]) { const w = tombBlock(kit, 1, 5, L, { band: true }); w.position.set(sx * (W / 2 + 0.5), 0, (n - 1) * gap / 2); g.add(w); } const roof = tombBlock(kit, W + 2, 0.8, L, {}); roof.position.set(0, 5, (n - 1) * gap / 2); g.add(roof);
    const sl = kit.group(); sl.name = 'slabs'; g.add(sl); for (let i = 0; i < n; i++) { const s = F.panel(W - 0.4, 0.6, 2.4, 'stone', 0.06); s.position.set(0, 4.2, i * gap); const gl = glyph(kit, 'eye', 0.8, 'lapis'); gl.rotation.x = -Math.PI / 2; gl.position.y = -0.01; s.add(gl); sl.add(s); }
    g.userData.refs = { slabs: sl }; return g; },
  (part) => { const n = Math.max(1, Math.round(num(part, 'slabs', 3))), gap = num(part, 'gap', 6), W = num(part, 'width', 10); const L = (n - 1) * gap + 4; return [box(1, 5, L, [-(W / 2 + 0.5), 0, (n - 1) * gap / 2]), box(1, 5, L, [W / 2 + 0.5, 0, (n - 1) * gap / 2]), box(W + 2, 0.8, L, [0, 5, (n - 1) * gap / 2])]; }, Crushers); // p1_collide: + the roof
// 6. Dune Crest
class Crest extends Mech {
  constructor(part, ctx) { super(part, ctx); this.cd = new WeakMap(); this.air = new Map(); }
  step(dt, ctx) {
    // a crooked landing (heading far off the crest's +Z) loses the line in the soft sand
    const now = ctx.time || 0;
    for (const [k, t0] of this.air) { if (now - t0 > 3) { this.air.delete(k); continue; } if (now - t0 > 0.3 && !k.airborne) { this.air.delete(k); const f = k.fwd; const off = f ? Math.abs(f.x * Math.cos(this.yaw) - f.z * Math.sin(this.yaw)) : 0; if (off > 0.5) { k.speed *= 0.6; this.burst('dust', k.pos?.clone?.(), { count: 8, color: 0xd9b77a }); } } }
  }
  kartHit(l, k) {
    const W = num(this.part, 'width', 10); if (Math.abs(l.x) > W / 2 || Math.abs(l.z) > 1.6 || l.y > 3.5 || k.airborne) return null;
    const now = this.ctx.time || 0; if ((this.cd.get(k) || 0) > now) return null; this.cd.set(k, now + 1.5); k.boost?.(0.6, 0.6, 'crest'); this.air.set(k, now); this.burst('dust', this.world(l.x, 0.5, l.z), { count: 10, color: 0xe8cf8a }); return { launch: 6 };
  }
}
const duneCrest = kpiece('dune_kt_dune_crest', 'Dune Crest', 'A wind-carved sand crest across the road: it launches you with a boost (trick in the air for more), but land square or the soft sand slews you off your line.', [10, 1.4, 4],
  { tags: ['jump', 'sand', 'crest', 'trick'], props: { width: N('Width (m)', 10, 4, 24, 0.5, 'Across') } },
  (part, kit) => { const F = D(kit); const W = num(part, 'width', 10); const g = kit.group(); const b = kit.blob(1, F.m('sand'), undefined, W / 2, 0.9, 2); b.position.y = DECK_Y - 0.2; g.add(b); return g; }, part=>[ellipsoid(num(part,'width',10)/2,0.9,2,[0,DECK_Y-0.2,0])], Crest);
// 7. Scarab Roller
class Roller extends Mech {
  constructor(part, ctx) { super(part, ctx); this.cd = new WeakMap(); this.ballN = this.refs.ball; this.bug = this.refs.bug; this.x = 0; this.dir = 1; }
  step(dt, ctx) {
    const W = num(this.part, 'width', 12), P = num(this.part, 'period', 6); const u = phaseOf(ctx, P, num(this.part, 'phase', 0)); const s = u < 0.5 ? u * 2 : 2 - u * 2; const k01 = s * s * (3 - 2 * s); const x = -W / 2 + 1.2 + (W - 2.4) * k01; const dir = u < 0.5 ? 1 : -1;
    this.x = x; this.dir = dir;
    if (this.ballN) { this.ballN.position.x = x; this.ballN.rotation.z = -x / 1.1; }
    if (this.bug) { this.bug.position.x = x - dir * 1.5; this.bug.rotation.y = dir > 0 ? Math.PI / 2 : -Math.PI / 2; }
  }
  kartHit(l, k) {
    if (Math.abs(l.z) > 1.5 || l.y > 2.6) return null; const dx = l.x - this.x; if (Math.abs(dx) > 1.6 && Math.abs(l.x - (this.x - this.dir * 1.5)) > 1) return null;
    const now = this.ctx.time || 0; if ((this.cd.get(k) || 0) > now) return null; this.cd.set(k, now + 1.2); return Math.abs(dx) <= 1.6 ? 'tumble' : 'bump';
  }
}
const scarabRoller = kpiece('dune_kt_scarab_roller', 'Scarab Roller', 'A giant scarab rolling its sand ball across the road and back on a steady rhythm. Hit the ball and you tumble; clip the scarab and you are bumped aside.', [12, 3, 3],
  { tags: ['scarab', 'moving', 'hazard', 'timed'], props: { width: N('Width (m)', 12, 6, 24, 0.5, 'Road width it crosses'), period: N('Cycle (s)', 6, 2, 16, 0.5, 'Across and back'), phase: N('Phase', 0, 0, 1, 0.05, 'Offset') } },
  (part, kit) => { const F = D(kit); const g = kit.group(); const b = kit.group(); b.name = 'ball'; b.position.y = DECK_Y + 1.1; g.add(b); b.add(ball(kit, 1.1, F.m('sandDark'))); for (let i = 0; i < 5; i++) { const p = ball(kit, 0.2, F.m(i % 2 ? 'stone' : 'clay')); p.position.set(Math.sin(i * 2.3), Math.cos(i * 1.7), Math.sin(i) * 0.4); b.add(p); }
    const bug = kit.group(); bug.name = 'bug'; bug.position.y = DECK_Y; g.add(bug); const s = scarabBody(kit, 0.7, 'lapis', { trim: 'gold' }); s.position.y = 0.4; bug.add(s); g.userData.refs = { ball: b, bug }; return g; }, () => [], Roller);
// 8. Pyramid Gate
const pyramidGate = kpiece('dune_kt_pyramid_gate', 'Pyramid Gate', 'The start / finish gate: two stepped pyramids with a sun-disc banner hung between them across the road.', [20, 10, 6],
  { tags: ['arch', 'start', 'finish', 'banner', 'scenery'], props: { width: N('Width (m)', 16, 8, 40, 0.5, 'Inside width') } },
  (part, kit) => { const F = D(kit); const W = num(part, 'width', 16); const g = kit.group();
    for (const sx of [-1, 1]) for (let i = 0; i < 4; i++) { const s = 5 - i * 1.1; const b = F.panel(s, 1.6, s, i % 2 ? 'sand' : 'stone', 0.05); b.position.set(sx * (W / 2 + 2.6), i * 1.6, 0); g.add(b); }
    const ban = kit.box(W + 2, 1.4, 0.2, F.m('lapis')); ban.position.y = 7; g.add(ban); for (let i = 0; i < Math.floor(W); i++) { const c = kit.box(0.5, 0.5, 0.22, F.m(i % 2 ? 'gold' : 'obsidian')); c.position.set(-W / 2 + 0.5 + i, 7.3, 0); g.add(c); }
    const d = sunDisc(kit, 1.1); d.position.set(0, 8.6, 0.1); g.add(d); for (const sx of [-1, 1]) { const r = cylC(kit, 0.08, 0.08, 1.4, F.m('gold'), 6); r.position.set(sx * (W / 2 + 0.6), 6.4, 0); g.add(r); }
    return g; },
  (part) => { const W = num(part, 'width', 16); const out=[box(W+2,1.4,0.2,[0,7,0])];
    for(const sx of [-1,1]) for(let i=0;i<4;i++){
      const width=5-i*1.1;
      out.push(box(width,1.6,width,[sx*(W/2+2.6),1.6*i,0]));
    }
    return out; }, null);
// Wave 4B (w4_retro): each piece is a REAL ribbon track piece (registerTrackPiece): the road comes with its machine
const TH = { theme: 'sand', surface: 'cobble' }; const HZ = (id) => ({ extraDef: { hazard: 'dune_' + id } });
export const KART_PIECES = [
  trackPiece(quickPit, { ...TH, ...HZ('quicksand'), length: 12, map: { width: 'pitW', length: 'pitL' }, props: { pitW: N('Pit width (m)', 6, 2, 20, 0.5, 'Across the road'), pitL: N('Pit length (m)', 8, 2, 30, 0.5, 'Along the road') }, mounts: () => [{ f: 0.5, lat: 3 }] }),
  trackPiece(beamChicane, { ...TH, ...HZ('beams'), length: 20 }),
  trackPiece(sunStrip, { ...TH, ...HZ('glyphs'), fam: 'pads', length: 22, map: { width: 'stripW', length: 'stripL' }, props: { stripW: N('Strip width (m)', 4, 2, 12, 0.5, 'Across'), stripL: N('Strip length (m)', 5, 2, 12, 0.5, 'Along') }, mounts: () => [{ f: 0.35, lat: -2.5 }, { f: 0.7, lat: 2.5 }] }),
  trackPiece(sandGate, { ...TH, ...HZ('sandfall'), length: 12 }),
  trackPiece(crusherTunnel, { ...TH, ...HZ('crushers'), edgeL: 'wall', edgeR: 'wall', ops: (p, O) => [O.line(Math.max(12, (p.slabs - 1) * p.gap + 12))], mounts: () => [{ at: [0, 0, 6] }] }),
  trackPiece(duneCrest, { ...TH, ...HZ('crest'), surface: 'sand', fam: 'jumps', props: { length: N('Length', 16, 10, 40, 1, 'Length (m)'), height: N('Height', 1.4, 0.4, 4, 0.1, 'Height of the crest (m)') },
    ops: (p, O) => [O.line(p.length, { rise: p.height, shape: 'bump' })], mounts: (p) => [{ f: 0.45, dy: -0.4 }] }),
  trackPiece(scarabRoller, { ...TH, ...HZ('scarab'), length: 12 }),
  trackPiece(pyramidGate, { ...TH, id: 'dune_kt_pyramid_gate', fam: 'basics', label: 'Pyramid Gate (finish line)', desc: 'A short straight whose pyramid gate stands over the start / finish line: lay it right after a Start Grid (the arch rises 4 m back, on the line). The race needs the kit Start Grid for its line and slots.', width: 14,
    props: { length: N('Length', 10, 6, 40, 1) },
    geom: (p, O) => ({ segs: [{ ops: [O.line(p.length)] }] }), mounts: () => [{ at: [0, 0, -4] }] }),
];

// ================================================================== full track: Solstice Sprint
// pyramid gate grid -> desert straight with a sun strip -> beam chicane -> banked sweeper round an oasis -> dune crests ->
// crusher tunnel -> boulder downhill -> quicksand hairpin -> sandfall gate on the home straight.
export function solsticeSprint() {
  const R = { surface: 'sand', theme: 'sand' }, T = { surface: 'cobble', theme: 'sand' };
  const list = [
    ['kt_grid', { ...T, length: 24, gridSlots: 8, edgeL: 'rail', edgeR: 'rail' }], ['dune_kt_pyramid_gate', { ...T, length: 10 }], ['dune_kt_sun_strip', { ...T, length: 22 }],
    ['kt_curve_90_wide', { ...R, radius: 34, bank: 8 }], ['dune_kt_beam_chicane', { ...T, length: 20, gap: 7, period: 2.6 }], ['kt_straight', { ...T, length: 6 }], ['kt_bank_90', { ...T, radius: 26, bank: 24, edgeL: 'rail' }],
    ['dune_kt_scarab_roller', { ...T, length: 12, period: 6 }], ['dune_kt_dune_crest', { ...R, length: 16 }], ['dune_kt_dune_crest', { ...R, length: 16 }], ['kt_straight', { ...T, length: 6 }], ['kt_curve_90', { ...T, radius: 24 }],
    ['dune_kt_crusher_tunnel', { ...T, slabs: 3, gap: 6, period: 2.2 }],
    ['kt_ramp_down', { ...R, rise: -4, length: 24 }], ['kt_hairpin', { ...R, radius: 18, angle: 90 }], ['dune_kt_quicksand_pit', { ...T, length: 12 }], ['dune_kt_sandfall_gate', { ...T, length: 10, period: 3.2 }],
  ];
  closeFit(list, layChain, closeChain, { pos: [0, 4, 0], yaw: 0 }, 'ss', { back: 10, side: 5 }); // index 1 is the finish arch
  const { parts, lastOut } = layChain(list, { pos: [0, 4, 0], yaw: 0 }, 'ss');
  const close = closeChain(parts, lastOut, 'ss_close'); if (close) { close.props = { ...close.props, ...T }; parts.push(close); }
  const out = [...parts]; let n = 0;
  const add = (type, pos, o = {}) => { out.push({ id: 'ssx' + ++n, type, pos: pos.map(r3), rot: 0, yaw: r3(o.yaw || 0), scale: o.scale || [1, 1, 1], props: o.props || {} }); };
  const byIdx = parts.filter((q) => q.type !== 'dune_kt_pyramid_gate'); // placement indices below skip the finish arch piece
  const on = (idx, f, lat = 0, seg = 0) => { const p = byIdx[idx]; const s = pieceGeom(p)?.segs?.[seg]; if (!s) return null; const i = Math.round(f * (s.n - 1)); const q = [s.P[i][0] + s.L[i][0] * lat, s.P[i][1] + s.L[i][1] * lat, s.P[i][2] + s.L[i][2] * lat]; const t = dirToWorld(p, s.T[i]); return { pos: localToWorld(p, q), yaw: (Math.atan2(t[0], t[2]) * 180) / Math.PI }; };
  const put = (type, idx, f, lat = 0, props = {}, dy = 0, dyaw = 0) => { const k = on(idx, f, lat); if (k) add(type, [k.pos[0], k.pos[1] - DECK_Y + dy, k.pos[2]], { yaw: k.yaw + dyaw, props }); return k; };
  const g = on(0, 0.88); if (g) add('kart_race_controller', g.pos, { yaw: g.yaw, props: { trackName: 'Solstice Sprint', laps: 3, racers: 8, width: 16, rival: 'closer' } });
  put('dune_obelisk', 1, 0.52, 9.5, {}, 0); // its shadow swings over the second strip as the day turns
  put('dune_boulder_run', 12, 0.02, 0, { period: 3.5, length: 22 }, 0, 0);
  // kit trackside dressing: lamp posts down the long back straight and arrow boards before the turns
  put('kt_lamp_posts', 9, 0.3, 0, { width: 15 }); put('kt_arrow_board', 2, 0.5, -13); put('kt_arrow_board', 10, 0.5, -12);
  for (const [i, f] of [[1, 0.9], [6, 0.1]]) { const q = on(i, f, 0); if (q) add('kart_item_row', [q.pos[0], q.pos[1] + 0.6, q.pos[2]], { yaw: q.yaw + 90, props: { count: 4, spacing: 2.6 } }); }
  { const q = on(10, 0.5, 0); if (q) add('kart_coin_line', [q.pos[0], q.pos[1] + 0.6, q.pos[2]], { yaw: q.yaw, props: { count: 5, shape: 'arc' } }); }
  // scenery: palms and dunes along the sides, an oasis in the middle, a big pyramid on the horizon
  let mn = [Infinity, Infinity], mx = [-Infinity, -Infinity];
  for (const p of parts) for (const s of pieceGeom(p)?.segs || []) for (let i = 0; i < s.n; i += 4) { const w = localToWorld(p, s.P[i]); mn = [Math.min(mn[0], w[0]), Math.min(mn[1], w[2])]; mx = [Math.max(mx[0], w[0]), Math.max(mx[1], w[2])]; }
  const cx = (mn[0] + mx[0]) / 2, cz = (mn[1] + mx[1]) / 2;
  add('dune_oasis_pool', [cx, 0, cz], { scale: [2.4, 1, 2.4] });
  for (const [dx, dz] of [[-6, -3], [5, 4], [-2, 7], [7, -5]]) add('dune_palm', [cx + dx, 0, cz + dz]);
  for (const [idx, f, lat] of [[2, 0.5, -14], [5, 0.4, 14], [10, 0.5, -13], [13, 0.3, -14], [15, 0.6, 12], [8, 0.9, 12]]) { const k = on(idx, f, lat); if (k) add('dune_palm', [k.pos[0], k.pos[1] - DECK_Y, k.pos[2]]); }
  add('dune_step_pyramid', [cx + (mx[0] - mn[0]) * 0.9, 0, cz - (mx[1] - mn[1]) * 0.7], { scale: [3, 3, 3] });
  add('dune_step_pyramid', [cx - (mx[0] - mn[0]) * 0.95, 0, cz + (mx[1] - mn[1]) * 0.8], { scale: [2, 2, 2] });
  { const k = on(0, 0.35, 0); if (k) add('start', [k.pos[0], k.pos[1] + 0.2, k.pos[2]], { yaw: k.yaw }); } // on the deck: the track floats 4 m up
  return {
    version: 1, name: 'Sunscript Dunes: Solstice Sprint', franchise: 'dune',
    settings: { sky: 'day', killY: -40, timeLimit: 0, gravity: 1, kits: { kart: true }, objectives: [{ type: 'race', label: 'Finish the Solstice Sprint in the top 3' }], objectiveMode: 'all' },
    ext: { v: 3, kart: { track: { name: 'Solstice Sprint' } } }, parts: out,
  };
}
