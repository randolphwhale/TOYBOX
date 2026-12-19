// fern Wave 4 kart layer: eight Thunderfern trackside pieces (franchise props that act on any kart through the kart contract:
// isKart / speed / boost(k, t, src) / hitReact(kind) / jump(v)) and the full track "Stampede Run" laid from kt_* pieces
// (theme 'jungle') with layChain. Lay the pieces on a kt_* road; their origin sits on the road base (deck at DECK_Y).
//   Stampede Crossing  a herd crosses the road on a clock (dust + rumble first): a kart in the herd lane tumbles
//   Rib Arch Run       giant ribcage arches over the road: every arch driven through in order adds to a boost chain
//   Liana Sling        a looped liana across the road: hit it at speed and it slings the kart into a hop with a boost
//   Mud Wallow         a wallow that drags karts; a snoozing dino surfaces in one of three spots on a clock and bumps them
//   Ptero Drop         a ptero circles overhead and drops rocks onto glowing marks in turn: a kart under one is squashed
//   Snapjaw Gate       two giant carnivines flank the road and snap shut on the beat: spin-out if caught between them
//   Spore Puffers      pods along the verge puff spore clouds over the road in a wave: driving through one wobbles you
//   Totem Arch         start / finish arch: twin painted totems and a drum that thumps every lap
import * as THREE from 'three';
import { Mech, num, bool } from '../../parts/mech_util.js';
import { box, cyl, archShell } from '../../collision/shapes.js';
import { layChain, closeChain, pieceGeom, localToWorld, dirToWorld, DECK_Y } from '../../parts/kit_kart_track.js';
import { FERN, F_, dino, frond } from './models.js';
import { trackPiece, closeFit } from './retro.js';
import { kartsAndWalkers } from '../../systems/hazards.js';

const TAU = Math.PI * 2;
const r3 = (v) => Math.round(v * 1000) / 1000;
const N = (label, d, min, max, step, tip) => ({ type: 'number', label, default: d, min, max, step, tip });
const B = (label, d, tip) => ({ type: 'bool', label, default: d, tip });
// karts + class vehicles + kart-shaped stand-ins for the hero on foot and enemies (systems/hazards.js): every actor meets the piece
const karts = (ctx, pos, r) => kartsAndWalkers(ctx, pos, r);
function toLocal(ent, p) { const dx = p.x - ent.pos.x, dz = p.z - ent.pos.z, c = Math.cos(-ent.yaw), s = Math.sin(-ent.yaw); return { x: dx * c + dz * s, y: p.y - ent.pos.y, z: -dx * s + dz * c }; }
const mine = (ctx, k) => k.isPlayer || k === ctx.player?.mount || k.rider === ctx.player || k.driver === ctx.player;
const kpiece = (id, label, description, size, o, buildMesh, colliders, Cls) => ({
  id, category: 'sports', label, description, size, scaleMode: 'none', tier: 1, kits: ['kart'],
  tags: ['fern', 'jungle', 'kart', 'track', 'race', ...(o.tags || [])], props: o.props || {},
  buildMesh, colliders: colliders || (() => []), create: Cls ? (part, ctx) => new Cls(part, ctx) : undefined,
});
// cooldown per kart so one pass = one hit
class KPiece extends Mech { constructor(part, ctx) { super(part, ctx); this.cd = new WeakMap(); } ready(k, t) { const now = this.ctx.time || this.t; if ((this.cd.get(k) || 0) > now) return false; this.cd.set(k, now + t); return true; } }

// ================================================================== 1. Stampede Crossing
class Crossing extends KPiece {
  step(dt, ctx) {
    const P = num(this.part, 'period', 7), W = num(this.part, 'width', 14); const t = ((ctx.time || 0) + num(this.part, 'phase', 0) * P) % P;
    const runT = 2.6, warnT = 1.2; const run = t < runT; const u = t / runT; const warn = t > P - warnT;
    const herd = this.refs.herd; if (herd) { herd.visible = run; herd.position.x = -W / 2 - 4 + u * (W + 8); herd.children.forEach((d, i) => { d.position.y = Math.abs(Math.sin((ctx.time || 0) * 12 + i)) * 0.25; }); }
    if (this.refs.dust) this.refs.dust.forEach((d, i) => { d.scale.setScalar(warn ? 0.6 + 0.4 * Math.sin((ctx.time || 0) * 20 + i) : run ? 1 : 0.01); });
    if (warn && Math.floor(t * 4) !== this._w) { this._w = Math.floor(t * 4); this.sfx('rumble', { pitch: 0.6 }); }
    if (!run) return; const hx = -W / 2 - 4 + u * (W + 8);
    for (const k of karts(ctx, this.pos, W)) { const l = toLocal(this, k.pos); if (l.y > 3) continue; /* the herd: lead grazer at hx, the others 2.4 / 4.8 m behind, staggered across the lane (z -1.3 / 0 / 1.3): hit by a grazer, not the empty corners of their bounding box */ let hit = false; for (let i = 0; i < 3 && !hit; i++) { const dx = l.x - (hx - i * 2.4), dz = l.z - (i - 1) * 1.3; hit = dx < 1.4 && dx > -1.9 && Math.abs(dz) < 1.5; } if (!hit) continue; if (this.ready(k, 1.5)) { k.hitReact?.('tumble'); if (mine(ctx, k)) this.sfx('roar', { pitch: 0.8 }); } }
  }
}
const stampedeCrossing = kpiece('fern_kt_stampede_crossing', 'Stampede Crossing', 'A herd of horn-faced grazers thunders across the road on a steady clock. The road shakes and kicks up dust just before each run: a kart caught in the herd lane tumbles. Cross between runs (Phase staggers neighbours).', [16, 4, 5],
  { tags: ['stampede', 'herd', 'timed', 'hazard', 'dino'], props: { width: N('Road width (m)', 14, 6, 30, 0.5, 'How far the herd runs across'), period: N('Every (s)', 7, 3, 20, 0.5, 'Seconds between runs'), phase: N('Phase', 0, 0, 1, 0.05, 'Offset in the cycle (0-1)') } },
  (part, kit) => { const W = num(part, 'width', 14); const g = kit.group(); const herd = kit.group(); herd.name = 'herd'; herd.position.y = DECK_Y; g.add(herd);
    for (let i = 0; i < 3; i++) { const d = dino(kit, { color: [0x7a8a4a, 0x8a7a4a, 0x6a8a5a][i], accent: FERN.clay, belly: FERN.sand, r: 0.62, len: 1.2, sy: 0.85, legH: 0.55, legR: 0.18, head: 0.42, snout: 0.25, tail: 1, horns: 3, frill: true, eyes: 'angry' }).g; d.rotation.y = Math.PI / 2; d.position.set(-i * 2.4, 0, (i - 1) * 1.3); herd.add(d); }
    const dust = []; for (const sx of [-1, 1]) for (let i = 0; i < 2; i++) { const p = kit.blob(0.9, FERN.sand, undefined, 1.3, 0.5, 1); p.position.set(sx * (W / 2 + 1.2), DECK_Y, (i - 0.5) * 2.4); p.scale.setScalar(0.01); p.userData.passable='stampede dust'; g.add(p); dust.push(p); }
    for (const sx of [-1, 1]) { const sign = kit.box(0.2, 1.6, 0.2, FERN.mud); sign.position.set(sx * (W / 2 + 0.8), 0, 2.6 * sx); g.add(sign); const board = kit.box(1, 0.8, 0.1, FERN.sand); board.position.set(sx * (W / 2 + 0.8), 1.4, 2.6 * sx); board.rotation.z = Math.PI / 4; g.add(board); const dot = kit.sphere(0.18, FERN.clay); dot.position.set(sx * (W / 2 + 0.8), 1.6, 2.6 * sx + 0.06); g.add(dot); }
    g.userData.refs = { herd, dust }; return g; },
  part=>[-1,1].flatMap(sx=>{
    const x=sx*(num(part,'width',14)/2+0.8),z=2.6*sx;
    return [box(0.2,1.6,0.2,[x,0,z]),box(1,0.9,0.1,[x-0.28,1.1,z])];
  }), Crossing);

// ================================================================== 2. Rib Arch Run
class RibRun extends KPiece {
  constructor(part, ctx) { super(part, ctx); this.st = new WeakMap(); }
  step(dt, ctx) {
    const n = Math.max(2, Math.round(num(this.part, 'ribs', 5))), gap = num(this.part, 'gap', 4), W = num(this.part, 'width', 12);
    for (const k of karts(ctx, this.world(0, 0, (n - 1) * gap / 2), (n - 1) * gap / 2 + W)) {
      const l = toLocal(this, k.pos); if (Math.abs(l.x) > W / 2 - 1 || l.y > 4) continue; const i = Math.round(l.z / gap); if (i < 0 || i >= n || Math.abs(l.z - i * gap) > 0.9) continue;
      const s = this.st.get(k) || { next: 0, chain: 0 }; if (i === s.next) { s.chain++; s.next++; k.boost?.(0.15 + 0.1 * s.chain, 0.5, 'ribs'); if (mine(ctx, k)) this.sfx('bell', { pitch: 0.8 + s.chain * 0.1 }); if (s.next >= n) { s.next = 0; s.chain = 0; } } else if (i === 0) { s.next = 1; s.chain = 1; }
      this.st.set(k, s);
    }
  }
}
const ribArch = kpiece('fern_kt_rib_arch', 'Rib Arch Run', 'The ribcage of a long-gone giant arches over the road. Drive through every rib in order without leaving the road between them: each one adds a bigger boost to the chain (the bones chime).', [14, 9, 18],
  { tags: ['bones', 'fossil', 'boost', 'arch', 'chain'], props: { ribs: N('Ribs', 5, 2, 10, 1, 'Arches in the run'), gap: N('Gap (m)', 4, 2, 10, 0.5, 'Distance between ribs (along +Z)'), width: N('Width (m)', 12, 6, 30, 0.5, 'Inside width') } },
  (part, kit) => { const n = Math.max(2, Math.round(num(part, 'ribs', 5))), gap = num(part, 'gap', 4), W = num(part, 'width', 12); const g = kit.group(); const H = W * 0.6;
    const spine = kit.cyl(0.35, 0.35, (n - 1) * gap + 2, FERN.bone, 8); spine.rotation.x = Math.PI / 2; spine.position.set(0, H + 0.9, -1); g.add(spine);
    for (let i = 0; i < n; i++) { const tor = new THREE.Mesh(new THREE.TorusGeometry(W / 2, 0.28, 8, 24, Math.PI), kit.mat(FERN.bone)); tor.position.set(0, 0.2, i * gap); tor.scale.y = (H + 0.7) / (W / 2); tor.castShadow = true; g.add(tor);
      const vert = kit.blob(0.45, FERN.bone, undefined, 1.2, 0.8, 1); vert.position.set(0, H + 0.7, i * gap); g.add(vert); }
    return g; },
  (part) => { const n = Math.max(2, Math.round(num(part, 'ribs', 5))), gap = num(part, 'gap', 4), W = num(part, 'width', 12); const out = [box(0.65,0.7,(n-1)*gap+2,[0,W*0.6+0.55,(n-1)*gap/2])];
    for (let i=0;i<n;i++) out.push(...archShell(W-0.56,0.2,W*0.6+0.42,0.56,0.56,[0,0,i*gap]));
    return out; }, RibRun);

// ================================================================== 3. Liana Sling
class Sling extends KPiece {
  step(dt, ctx) {
    const W = num(this.part, 'width', 12); const min = num(this.part, 'minSpeed', 8); this.flex = Math.max(0, (this.flex || 0) - dt * 2);
    for (const k of karts(ctx, this.pos, W)) { const l = toLocal(this, k.pos); if (Math.abs(l.x) > W / 2 || Math.abs(l.z) > 0.9 || l.y > 2.5) continue; if ((k.speed || 0) < min || !this.ready(k, 1.2)) continue; k.jump?.(num(this.part, 'hop', 9)); k.boost?.(0.8, 0.8, 'sling'); this.flex = 1; if (mine(ctx, k)) this.sfx('spring', { pitch: 0.8 }); }
    if (this.refs.loop) this.refs.loop.rotation.x = -this.flex * 0.8;
  }
}
const lianaSling = kpiece('fern_kt_liana_sling', 'Liana Sling', 'A thick liana looped low across the road between two palms. Hit it fast enough and it slings the kart up into a hop with a boost (press Trick in the air for more); too slow and it just brushes past.', [14, 7, 2],
  { tags: ['vine', 'jump', 'boost', 'trick'], props: { width: N('Width (m)', 12, 6, 30, 0.5, 'Across the road'), minSpeed: N('Needs speed', 8, 0, 30, 1, 'Slower karts just pass under'), hop: N('Hop', 9, 4, 18, 0.5, 'Launch strength') } },
  (part, kit) => { const W = num(part, 'width', 12); const g = kit.group();
    for (const sx of [-1, 1]) { const t = kit.cyl(0.28, 0.4, 6, FERN.mud, 8); t.position.x = sx * (W / 2 + 0.6); t.rotation.z = sx * 0.08; g.add(t); const c = frond(kit, 1.6, FERN.jungle, 7); c.position.set(sx * (W / 2 + 0.85), 5.9, 0); g.add(c); }
    const loop = kit.group(); loop.name = 'loop'; loop.position.y = 4.2; g.add(loop);
    const pts = []; for (let i = 0; i <= 16; i++) { const u = i / 16; pts.push(new THREE.Vector3(-W / 2 + u * W, -Math.sin(u * Math.PI) * 3.4, 0)); }
    const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 32, 0.13, 6), kit.mat(FERN.jungle)); tube.castShadow = true; loop.add(tube);
    for (let i = 1; i < 12; i++) { const u = i / 12; const l = kit.blob(0.2, i % 2 ? FERN.leaf : FERN.moss, undefined, 1, 0.25, 1.8); l.position.set(-W / 2 + u * W, -Math.sin(u * Math.PI) * 3.4, 0.1); loop.add(l); }
    return g; },
  (part) => { const W = num(part, 'width', 12); return [cyl(0.4, 6, [-(W / 2 + 0.6), 0, 0]), cyl(0.4, 6, [W / 2 + 0.6, 0, 0])]; }, Sling);

// ================================================================== 4. Mud Wallow
class Wallow extends KPiece {
  step(dt, ctx) {
    const W = num(this.part, 'width', 12), L = num(this.part, 'length', 10), P = num(this.part, 'period', 3); const t = ctx.time || 0; const i = Math.floor(t / P) % 3, u = (t % P) / P;
    const spots = [-W / 3, 0, W / 3]; const up = u > 0.55 && u < 0.85;
    if (this.refs.heads) this.refs.heads.forEach((h, j) => { const on = j === i; h.position.y = DECK_Y - 0.9 + (on ? (u < 0.55 ? u / 0.55 * 0.4 : up ? 1.1 : 1.1 * (1 - (u - 0.85) / 0.15)) : 0); });
    if (this.refs.bubbles) this.refs.bubbles.forEach((b, j) => { b.scale.setScalar(j === i && u < 0.55 ? 0.6 + 0.4 * Math.sin(t * 18 + j) : 0.01); });
    for (const k of karts(ctx, this.pos, Math.max(W, L))) { const l = toLocal(this, k.pos); if (Math.abs(l.x) > W / 2 || Math.abs(l.z) > L / 2 || l.y > 2) continue;
      if (!k.boosting && k.speed > 6) k.speed *= 1 - num(this.part, 'drag', 0.6) * dt;
      if (up && Math.abs(l.x - spots[i]) < 1.8 && Math.abs(l.z) < 1.8 && this.ready(k, 1)) { k.hitReact?.('bump'); if (mine(ctx, k)) this.sfx('boing', { pitch: 0.6 }); } }
  }
}
const mudWallow = kpiece('fern_kt_mud_wallow', 'Mud Wallow', 'A sticky mud wallow across the road that drags karts back (a boost carries you through clean). A snoozing dino surfaces in one of three spots in turn, bubbles first: drive over it and you get bumped.', [12, 2, 10],
  { tags: ['mud', 'slow', 'timed', 'dino'], props: { width: N('Width (m)', 12, 4, 30, 0.5, 'Across the road'), length: N('Length (m)', 10, 4, 30, 0.5, 'Along +Z'), drag: N('Drag', 0.6, 0, 2, 0.05, 'How hard the mud holds'), period: N('Surface every (s)', 3, 1, 10, 0.25, 'Seconds per surfacing') } },
  (part, kit) => { const W = num(part, 'width', 12), L = num(part, 'length', 10); const g = kit.group();
    const mud = kit.box(W, 0.06, L, FERN.mud, { roughness: 0.4 }); mud.geometry.translate(0, 0, 0); mud.position.y = DECK_Y + 0.01; mud.castShadow = false; g.add(mud);
    for (let i = 0; i < 7; i++) { const b = kit.blob(0.5, 0x4a3420, undefined, 1.4, 0.2, 1); b.position.set(-W / 2 + ((i * 0.618) % 1) * W, DECK_Y + 0.02, -L / 2 + ((i * 0.371) % 1) * L); b.castShadow = false; g.add(b); }
    const heads = [], bubbles = []; for (const x of [-W / 3, 0, W / 3]) { const h = kit.group(); h.position.set(x, DECK_Y - 0.9, 0); g.add(h); const sk = kit.blob(0.9, 0x6a7a4a, undefined, 1.2, 0.55, 1.4); h.add(sk); for (const sx of [-1, 1]) { const e = kit.sphere(0.14, 0xffffff); e.position.set(sx * 0.35, 0.45, 0.6); h.add(e); const p = kit.sphere(0.07, 0x111111); p.position.set(sx * 0.35, 0.5, 0.72); h.add(p); } heads.push(h);
      const bb = kit.group(); bb.position.set(x, DECK_Y, 0); for (let k = 0; k < 4; k++) { const s = kit.sphere(0.14 + k * 0.03, 0x7a5a3a); s.position.set(Math.sin(k * 2) * 0.6, 0, Math.cos(k * 2) * 0.6); bb.add(s); } bb.scale.setScalar(0.01); g.add(bb); bubbles.push(bb); }
    g.userData.refs = { heads, bubbles }; return g; }, null, Wallow);

// ================================================================== 5. Ptero Drop
class PteroDrop extends KPiece {
  step(dt, ctx) {
    const n = Math.max(1, Math.round(num(this.part, 'marks', 3))), sp = num(this.part, 'spread', 4), P = num(this.part, 'period', 2.5); const t = ctx.time || 0; const i = Math.floor(t / P) % n, u = (t % P) / P;
    const R = this.refs; const mx = (j) => (j - (n - 1) / 2) * sp;
    if (R.ptero) { R.ptero.position.set(mx(i) * u + mx((i + n - 1) % n) * (1 - u) * 0, 9, 0); R.ptero.position.x = Math.sin(t * 0.8) * sp; R.ptero.rotation.z = Math.sin(t * 3) * 0.2; if (R.wings) R.wings.forEach((w, k) => { w.rotation.z = (k ? -1 : 1) * Math.sin(t * 8) * 0.5; }); }
    if (R.marks) R.marks.forEach((m, j) => { m.material.opacity = j === i ? 0.2 + 0.6 * u : 0.12; });
    if (R.rock) { R.rock.visible = u > 0.75; R.rock.position.set(mx(i), DECK_Y + 9 * (1 - (u - 0.75) / 0.25), 0); }
    if (i !== this.k && this.k != null) { const x = mx(this.k); this.burst('debris', this.world(x, DECK_Y + 0.3, 0), { count: 8, color: FERN.stone });
      for (const k of karts(ctx, this.pos, n * sp)) { const l = toLocal(this, k.pos); if (Math.abs(l.x - x) < 1.7 && Math.abs(l.z) < 1.7 && l.y < 2.5 && this.ready(k, 1)) { k.hitReact?.('squash'); if (mine(ctx, k)) this.sfx('pound'); } } }
    this.k = i;
  }
}
const pteroDrop = kpiece('fern_kt_ptero_drop', 'Ptero Drop', 'A ptero circles over the road with a rock, dropping it on glowing marks in turn (the next mark brightens before the drop). A kart under the rock is squashed flat for a moment.', [14, 10, 4],
  { tags: ['ptero', 'timed', 'hazard', 'rock'], props: { marks: N('Marks', 3, 1, 6, 1, 'Drop marks across the road'), spread: N('Spread (m)', 4, 2, 8, 0.25, 'Between marks (across X)'), period: N('Drop every (s)', 2.5, 1, 8, 0.25, 'Seconds per drop') } },
  (part, kit) => { const n = Math.max(1, Math.round(num(part, 'marks', 3))), sp = num(part, 'spread', 4); const g = kit.group(); const marks = [];
    for (let j = 0; j < n; j++) { const m = new THREE.Mesh(new THREE.CircleGeometry(1.5, 20).rotateX(-Math.PI / 2), kit.mat(0xff6a2a, { transparent: true, opacity: 0.15, emissive: kit.col(0xff6a2a) })); m.position.set((j - (n - 1) / 2) * sp, DECK_Y + 0.04, 0); m.castShadow = false; g.add(m); marks.push(m); }
    const ptero = kit.group(); ptero.position.y = 9; g.add(ptero); const body = kit.blob(0.5, 0x9a6a4a, undefined, 0.8, 0.6, 1.6); ptero.add(body); const head = kit.cone(0.22, 1.2, 0xc88a4a, 6); head.rotation.x = Math.PI / 2; head.position.set(0, 0.3, 0.6); ptero.add(head); const crest = kit.cone(0.12, 0.8, FERN.clay, 5); crest.rotation.x = -Math.PI / 2.4; crest.position.set(0, 0.5, 0.3); ptero.add(crest);
    const wings = []; for (const sx of [-1, 1]) { const w = kit.group(); w.position.set(sx * 0.3, 0.35, 0); const m = kit.box(2.4, 0.06, 1.1, 0xb87a5a); m.position.x = sx * 1.2; w.add(m); ptero.add(w); wings.push(w); }
    const rock = kit.blob(0.8, FERN.stoneDark, undefined, 1, 0.9, 1); rock.visible = false; g.add(rock);
    g.userData.refs = { marks, ptero, wings, rock }; return g; }, null, PteroDrop);

// ================================================================== 6. Snapjaw Gate
class SnapGate extends KPiece {
  step(dt, ctx) {
    const W = num(this.part, 'width', 10), P = num(this.part, 'period', 2.4); const t = ((ctx.time || 0) + num(this.part, 'phase', 0) * P) % P, u = t / P; const shut = u > 0.8 && u < 0.92; const rear = u > 0.6 && u <= 0.8;
    const R = this.refs; if (R.heads) R.heads.forEach((h, k) => { const sx = k ? 1 : -1; h.position.x = sx * (shut ? 1 : W / 2 - 0.6 - (rear ? 0.4 * Math.sin(t * 40) * 0.2 : 0)); if (h.userData.jaw) h.userData.jaw.rotation.z = sx * (shut ? 0 : rear ? 0.9 : 0.4); });
    if (!shut) return;
    for (const k of karts(ctx, this.pos, W)) { const l = toLocal(this, k.pos); if (Math.abs(l.x) > W / 2 - 0.5 || Math.abs(l.z) > 1.4 || l.y > 3) continue; if (this.ready(k, 1)) { k.hitReact?.('spin'); if (mine(ctx, k)) this.sfx('crusher', { pitch: 1.2 }); } }
  }
}
const snapjawGate = kpiece('fern_kt_snapjaw_gate', 'Snapjaw Gate', 'Two giant carnivines root on either side of the road and lunge in to snap shut on a steady beat (they rear and open wide first). A kart caught between them spins out. Phase staggers a row of gates.', [12, 5, 3],
  { tags: ['carnivine', 'plant', 'timed', 'gate', 'beat'], props: { width: N('Width (m)', 10, 5, 24, 0.5, 'Across the road'), period: N('Snap every (s)', 2.4, 1, 8, 0.1, 'Seconds per snap'), phase: N('Phase', 0, 0, 1, 0.05, 'Offset in the cycle (0-1)') } },
  (part, kit) => { const W = num(part, 'width', 10); const g = kit.group(); const heads = [];
    for (const sx of [-1, 1]) { const pot = kit.cyl(0.9, 1.1, 0.8, FERN.moss, 12); pot.position.x = sx * (W / 2 + 1); g.add(pot); const fr = frond(kit, 1.2, FERN.jungle, 6); fr.position.set(sx * (W / 2 + 1), 0.7, 0); g.add(fr);
      const h = kit.group(); h.position.set(sx * (W / 2 - 0.6), DECK_Y + 1.2, 0); g.add(h); const top = kit.blob(0.8, FERN.berry, undefined, 0.8, 1, 1); h.add(top); const jaw = kit.group(); h.add(jaw); const jb = kit.blob(0.75, 0xa82c42, undefined, 0.8, 0.9, 0.95); jb.position.x = sx * 0.4; jaw.add(jb); h.userData.jaw = jaw;
      for (let k = 0; k < 5; k++) { const tooth = kit.cone(0.08, 0.3, FERN.bone, 5); tooth.rotation.z = sx * Math.PI / 2; tooth.position.set(-sx * 0.65, 0.4 + k * 0.2 - 0.4, -0.4 + k * 0.2); h.add(tooth); }
      const neck = kit.cyl(0.22, 0.3, 1.4, FERN.jungle, 8); neck.rotation.z = sx * 1.1; neck.position.set(sx * (W / 2 + 0.5), 0.5, 0); g.add(neck); heads.push(h); }
    g.userData.refs = { heads }; return g; },
  (part) => { const W = num(part, 'width', 10); return [cyl(1.1, 0.8, [-(W / 2 + 1), 0, 0]), cyl(1.1, 0.8, [W / 2 + 1, 0, 0])]; }, SnapGate);

// ================================================================== 7. Spore Puffers
class Puffers extends KPiece {
  step(dt, ctx) {
    const n = Math.max(2, Math.round(num(this.part, 'pods', 4))), gap = num(this.part, 'gap', 6), W = num(this.part, 'width', 12), P = num(this.part, 'period', 4); const t = ctx.time || 0;
    const R = this.refs; const on = (j) => { const u = ((t / P - j / n) % 1 + 1) % 1; return u; };
    if (R.clouds) R.clouds.forEach((c, j) => { const u = on(j); c.visible = u < 0.3; c.scale.set(Math.min(1, u * 8) * W * 0.5, 1 + u * 2, 1.4); c.material.opacity = 0.55 * (1 - u / 0.3); });
    if (R.pods) R.pods.forEach((p, j) => { const u = on(j); p.scale.setScalar(u > 0.8 ? 1 + (u - 0.8) * 2.5 : u < 0.1 ? 0.7 : 1); });
    for (const k of karts(ctx, this.world(0, 0, (n - 1) * gap / 2), (n - 1) * gap / 2 + W)) { const l = toLocal(this, k.pos); if (Math.abs(l.x) > W / 2 || l.y > 3) continue; const j = Math.round(l.z / gap); if (j < 0 || j >= n || Math.abs(l.z - j * gap) > 1.6 || on(j) > 0.25) continue; if (this.ready(k, 1)) { k.hitReact?.('wobble'); if (mine(ctx, k)) this.sfx('whoosh', { pitch: 0.7 }); } }
  }
}
const sporePuffers = kpiece('fern_kt_spore_puffers', 'Spore Puffers', 'Fat spore pods along the verge swell, then puff a golden cloud across the road, one after another in a rolling wave. Driving through a fresh cloud makes the kart wobble; time your run behind the wave.', [14, 3, 20],
  { tags: ['spores', 'plant', 'wave', 'timed'], props: { pods: N('Pods', 4, 2, 10, 1, 'Pods along the road'), gap: N('Gap (m)', 6, 3, 14, 0.5, 'Between pods (along +Z)'), width: N('Width (m)', 12, 6, 30, 0.5, 'Across the road'), period: N('Wave every (s)', 4, 1.5, 12, 0.25, 'Seconds per wave') } },
  (part, kit) => { const n = Math.max(2, Math.round(num(part, 'pods', 4))), gap = num(part, 'gap', 6), W = num(part, 'width', 12); const g = kit.group(); const pods = [], clouds = [];
    const cm = kit.mat(0xf2d860, { transparent: true, opacity: 0.5 });
    for (let j = 0; j < n; j++) { const sx = j % 2 ? 1 : -1; const p = kit.group(); p.position.set(sx * (W / 2 + 0.9), 0, j * gap); g.add(p); const stem = kit.cyl(0.12, 0.16, 0.8, FERN.jungle, 6); p.add(stem); const pod = kit.blob(0.6, 0xd8b84a, undefined, 1, 1.1, 1); pod.position.y = 0.7; p.add(pod); for (let k = 0; k < 6; k++) { const s = kit.sphere(0.08, 0xfff2a0); s.position.set(Math.sin(k) * 0.5, 1.1 + (k % 2) * 0.3, Math.cos(k) * 0.5); p.add(s); } pods.push(p);
      const c = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), cm.clone()); c.position.set(0, DECK_Y + 1, j * gap); c.visible = false; c.castShadow = false; g.add(c); clouds.push(c); }
    g.userData.refs = { pods, clouds }; return g; }, null, Puffers);

// ================================================================== 8. Totem Arch
class Totem extends Mech {
  constructor(part, ctx) { super(part, ctx); this.thump = 0; this.off = (() => { try { return ctx.events?.on?.('kartRace', (ev) => { if (ev?.type === 'lap') { this.thump = 1; this.sfx('pound', { pitch: 1.3 }); } }); } catch (e) { return null; } })(); }
  step(dt) { this.thump = Math.max(0, this.thump - dt * 2); if (this.refs.drum) this.refs.drum.scale.setScalar(1 + this.thump * 0.15 + 0.02 * Math.sin(this.t * 6)); if (this.refs.flags) this.refs.flags.forEach((f, i) => { f.rotation.y = Math.sin(this.t * 3 + i) * 0.3; }); }
  dispose() { try { this.off?.(); } catch (e) { /* ignore */ } super.dispose?.(); }
}
const totemArch = kpiece('fern_kt_totem_arch', 'Totem Arch', 'The Thunderfern start-and-finish arch: two painted dino totems hold a woven banner and a great hide drum that thumps every lap.', [18, 9, 2],
  { tags: ['arch', 'start', 'finish', 'banner', 'totem', 'scenery'], props: { width: N('Width (m)', 16, 8, 40, 0.5, 'Inside width (across X)') } },
  (part, kit) => { const W = num(part, 'width', 16); const g = kit.group(); const flags = [];
    const cols = [FERN.clay, FERN.sand, 0x3a8a6a, FERN.berry];
    for (const sx of [-1, 1]) { for (let k = 0; k < 4; k++) { const b = kit.box(1.4 - k * 0.08, 1.7, 1.4 - k * 0.08, cols[k]); b.position.set(sx * (W / 2 + 0.8), k * 1.7, 0); g.add(b); const eyeL = kit.box(0.3, 0.3, 0.1, 0x222222); eyeL.position.set(sx * (W / 2 + 0.8) - 0.3, k * 1.7 + 1.0, 0.72 - k * 0.04); g.add(eyeL); const eyeR = eyeL.clone(); eyeR.position.x += 0.6; g.add(eyeR); const mouth = kit.box(0.8, 0.15, 0.1, FERN.bone); mouth.position.set(sx * (W / 2 + 0.8), k * 1.7 + 0.4, 0.72 - k * 0.04); g.add(mouth); }
      const top = kit.cone(0.9, 1.4, FERN.amber, 4); top.position.set(sx * (W / 2 + 0.8), 6.8, 0); g.add(top); }
    const beam = kit.box(W + 2, 0.6, 0.6, FERN.mud); beam.position.y = 6.2; g.add(beam);
    const ban = kit.box(W - 2, 1.4, 0.1, FERN.sand); ban.position.set(0, 4.7, 0.2); g.add(ban); for (let i = 0; i < Math.floor(W - 2); i++) { const d = kit.box(0.5, 0.5, 0.12, i % 2 ? FERN.clay : 0x2a2a2a); d.position.set(-W / 2 + 1.5 + i, 5.0, 0.22); d.rotation.z = Math.PI / 4; g.add(d); }
    const drum = kit.group(); drum.position.set(0, 6.8, 0); g.add(drum); const dr = kit.cyl(0.9, 0.9, 1.2, FERN.clay, 16); dr.rotation.x = Math.PI / 2; dr.position.z = -0.6; drum.add(dr); for (const z of [-0.62, 0.62]) { const skin = kit.cyl(0.92, 0.92, 0.05, FERN.sand, 16); skin.rotation.x = Math.PI / 2; skin.position.z = z - 0.02; drum.add(skin); }
    for (let i = 0; i < 6; i++) { const f = kit.group(); f.position.set(-W / 2 + (i + 0.5) * (W / 6), 6.1, 0); const tri = kit.cone(0.3, 0.9, cols[i % 4], 3); tri.rotation.x = Math.PI; tri.position.y = -0.9; f.add(tri); g.add(f); flags.push(f); }
    g.userData.refs = { drum, flags }; return g; },
  (part) => { const W = num(part, 'width', 16); return [box(1.4, 6.8, 1.4, [-(W / 2 + 0.8), 0, 0]), box(1.4, 6.8, 1.4, [W / 2 + 0.8, 0, 0])]; }, Totem);

// Wave 4B (w4_retro): each piece is a REAL ribbon track piece (registerTrackPiece): jungle road + its machine
const TH = { theme: 'jungle', edgeL: 'verge', edgeR: 'verge' };
export const KART_PIECES = [
  trackPiece(stampedeCrossing, { ...TH, length: 30, mounts: () => [{ f: 0.3 }, { f: 0.75, props: { phase: 0.5 } }] }),
  trackPiece(ribArch, { ...TH, fam: 'pads', ops: (p, O) => [O.line(Math.max(12, (p.ribs - 1) * p.gap + 6))], mounts: () => [{ at: [0, 0, 3] }] }),
  trackPiece(lianaSling, { ...TH, fam: 'jumps', length: 16 }),
  trackPiece(mudWallow, { ...TH, map: { length: 'mudL' }, props: { mudL: N('Mud length (m)', 8, 4, 30, 0.5, 'Along the road'), drag: N('Extra drag', 0, 0, 2, 0.05, 'On top of the mud surface') },
    ops: (p, O) => [O.line(3), O.line(p.mudL, { surf: 'mud' }), O.line(3)], mounts: () => [{ f: 0.5 }] }),
  trackPiece(pteroDrop, { ...TH, length: 18 }),
  trackPiece(snapjawGate, { ...TH, length: 22, mounts: () => [{ f: 0.3 }, { f: 0.7, props: { phase: 0.5 } }] }),
  trackPiece(sporePuffers, { ...TH, ops: (p, O) => [O.line(Math.max(12, (p.pods - 1) * p.gap + 6))], mounts: () => [{ at: [0, 0, 3] }] }),
  trackPiece(totemArch, { ...TH, id: 'fern_kt_totem_arch', fam: 'basics', label: 'Totem Arch (finish line)', desc: 'A short straight whose totem arch stands over the start / finish line: lay it right after a Start Grid (the arch rises 4 m back, on the line). The race needs the kit Start Grid for its line and slots.', width: 14,
    props: { length: N('Length', 10, 6, 40, 1) },
    geom: (p, O) => ({ segs: [{ ops: [O.line(p.length)] }] }), mounts: () => [{ at: [0, 0, -4] }] }),
];

// ================================================================== full track: Stampede Run
// totem grid -> jungle straight with a liana sling -> wide sweeper into the rib-arch run -> stampede crossing on the long straight
// -> mud wallow dip -> ramp up the basalt shelf, gap jump over the lava creek -> snapjaw gates on the bank -> spore puffer slalom ->
// ptero drop on the crest -> hairpin home. Three laps, eight racers.
export function stampedeRun() {
  const R = { theme: 'jungle' };
  const list = [
    ['kt_grid', { ...R, length: 24, gridSlots: 8 }], ['fern_kt_totem_arch', { ...R, length: 10 }], ['fern_kt_liana_sling', { ...R, length: 18 }],
    ['kt_curve_90_wide', { ...R, radius: 32, bank: 8 }], ['fern_kt_rib_arch', { ...R, ribs: 5, gap: 4 }], ['kt_straight', { ...R, length: 6 }], ['kt_curve_90', { ...R, radius: 26 }],
    ['fern_kt_stampede_crossing', { ...R, length: 44, period: 6 }], ['fern_kt_mud_wallow', { ...R, mudL: 8 }], ['kt_ramp_up', { ...R, rise: 4, length: 20 }], ['kt_gap_jump', { ...R, gap: 4, height: 2 }],
    ['kt_bank_90', { ...R, radius: 24, bank: 22, edgeL: 'rail' }], ['fern_kt_snapjaw_gate', { ...R, length: 26, period: 2.4 }], ['fern_kt_ptero_drop', { ...R, length: 20, marks: 3, spread: 4, period: 2.2 }], ['kt_straight', { ...R, length: 6 }],
    ['kt_ramp_down', { ...R, rise: -4, length: 20 }], ['kt_hairpin', { ...R, radius: 18, angle: 90 }], ['fern_kt_spore_puffers', { ...R, pods: 3, gap: 5, period: 3.5 }],
  ];
  closeFit(list, layChain, closeChain, { pos: [0, 1, 0], yaw: 0 }, 'sr', { back: 7, side: 5 }); // index 1 is the finish arch
  const { parts, lastOut } = layChain(list, { pos: [0, 1, 0], yaw: 0 }, 'sr');
  const close = closeChain(parts, lastOut, 'sr_close'); if (close) { close.props = { ...close.props, ...R }; parts.push(close); }
  const out = [...parts]; let n = 0;
  const add = (type, pos, o = {}) => { out.push({ id: 'srx' + ++n, type, pos: pos.map(r3), rot: 0, yaw: r3(o.yaw || 0), scale: o.scale || [1, 1, 1], props: o.props || {} }); };
  const byIdx = parts.filter((q) => q.type !== 'fern_kt_totem_arch'); // placement indices below skip the finish arch piece
  const on = (idx, f, lat = 0, seg = 0) => { const p = byIdx[idx]; const s = p && pieceGeom(p)?.segs?.[seg]; if (!s) return null; const i = Math.round(f * (s.n - 1)); const q = [s.P[i][0] + s.L[i][0] * lat, s.P[i][1] + s.L[i][1] * lat, s.P[i][2] + s.L[i][2] * lat]; const t = dirToWorld(p, s.T[i]); return { pos: localToWorld(p, q), yaw: (Math.atan2(t[0], t[2]) * 180) / Math.PI }; };
  const put = (type, idx, f, lat = 0, props = {}, dy = 0, dyaw = 0) => { const k = on(idx, f, lat); if (k) add(type, [k.pos[0], k.pos[1] - DECK_Y + dy, k.pos[2]], { yaw: k.yaw + dyaw, props }); return k; };
  const g = on(0, 0.88); if (g) add('kart_race_controller', g.pos, { yaw: g.yaw, props: { trackName: 'Stampede Run', laps: 3, racers: 8, width: 16, rival: 'closer' } });
  for (const [i, f] of [[1, 0.85], [6, 0.55], [11, 0.9]]) { const q = on(i, f, 0); if (q) add('kart_item_row', [q.pos[0], q.pos[1] + 0.6, q.pos[2]], { yaw: q.yaw + 90, props: { count: 4, spacing: 2.6 } }); }
  { const q = on(13, 0.5, 0); if (q) add('kart_coin_line', [q.pos[0], q.pos[1] + 0.6, q.pos[2]], { yaw: q.yaw, props: { count: 5, shape: 'zigzag' } }); }
  // scenery: jungle all round, a volcano on the skyline, grazing herd in the infield
  let mn = [Infinity, Infinity], mx = [-Infinity, -Infinity];
  for (const p of parts) for (const s of pieceGeom(p)?.segs || []) for (let i = 0; i < s.n; i += 4) { const w = localToWorld(p, s.P[i]); mn = [Math.min(mn[0], w[0]), Math.min(mn[1], w[2])]; mx = [Math.max(mx[0], w[0]), Math.max(mx[1], w[2])]; }
  const cx = (mn[0] + mx[0]) / 2, cz = (mn[1] + mx[1]) / 2, sx = mx[0] - mn[0], sz = mx[1] - mn[1];
  add('ground_slab', [cx, 0, cz], { scale: [Math.ceil((sx + 40) / 8), 1, Math.ceil((sz + 40) / 8)] });
  add('fern_volcano_cone', [cx + sx * 0.8, 1, cz - sz * 0.8], { scale: [3, 3, 3] });
  for (let i = 0; i < 26; i++) { const a = (i / 26) * TAU; const rr = 0.62 + 0.12 * ((i * 0.618) % 1); add(i % 3 ? 'fern_palm_tree' : i % 2 ? 'fern_cycad' : 'fern_giant_fern', [cx + Math.sin(a) * sx * rr, 1, cz + Math.cos(a) * sz * rr], { yaw: i * 37 }); }
  for (let i = 0; i < 3; i++) add('fern_cw_herd_grazer', [cx - 6 + i * 2, 1, cz], { yaw: 90, props: { shape: 'circle', radius: 8, phase: i / 3 } });
  { const k = on(0, 0.6, 9); if (k) add('start', [k.pos[0], k.pos[1] + 0.2, k.pos[2]], { yaw: k.yaw }); }
  return {
    version: 1, name: 'Thunderfern Valley: Stampede Run', franchise: 'fern',
    settings: { sky: 'day', killY: -30, timeLimit: 0, gravity: 1, kits: { kart: true }, music: 'fern', objectives: [{ type: 'race', label: 'Finish Stampede Run in the top 3' }], objectiveMode: 'all' },
    ext: { v: 3, kart: { track: { name: 'Stampede Run' } } }, parts: out,
  };
}
