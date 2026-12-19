// fold Wave 4 kart layer: eight Paperfold trackside pieces (franchise props that act on any kart through the kart contract:
// isKart / speed / boost(k, t, src) / hitReact(kind) / jump(v); a Corrugator folded flat (k.folded) slips through the cutting
// hazards) and the full track "Origami Overpass" laid from kt_* pieces (theme 'paper') with layChain.
// Lay the pieces on a kt_* road; their origin sits on the road base (deck at DECK_Y). Road runs along local +Z.
//   Unfolding Road    a blank sheet lies flat across the road; when a kart comes near, its edges crease up into guard banks
//   Page-Turn Fork    a giant book page stands on the centre line and turns from one half of the road to the other on a clock:
//                     the half it lies across is shut (bump), so the route alternates
//   Scissor Gate      giant scissors across the road snip shut on the beat: spin-out if caught (folded-flat karts slip through)
//   Ink Slick Corner  a spilled ink pool: tyres slide (wobble) and drip ink for 2 s
//   Pop-Up Jump       a pop-up card ramp that springs up on a beat: hit it raised for a big jump and a boost
//   Flat Tunnel       a slit in a paper wall: one kart wide, pulls you onto the line, a little boost for threading it clean
//   Paper Tube Run    a rolled paper tube over the road with a spiral stripe: the draught inside boosts fast karts
//   Fan Updraft       a desk fan blows up through a grille in the road: karts are lifted into a long glide hop
import * as THREE from 'three';
import { Mech, num } from '../../parts/mech_util.js';
import { box, archShell, ellipsoid } from '../../collision/shapes.js';
import { layChain, closeChain, pieceGeom, localToWorld, dirToWorld, DECK_Y } from '../../parts/kit_kart_track.js';
import { C, sheet, tri, crane } from './models.js';
import { trackPiece, closeFit } from './retro.js';
import { kartsAndWalkers } from '../../systems/hazards.js';

const TAU = Math.PI * 2;
const r3 = (v) => Math.round(v * 1000) / 1000;
const N = (label, d, min, max, step, tip) => ({ type: 'number', label, default: d, min, max, step, tip });
// karts + class vehicles + kart-shaped stand-ins for the hero on foot and enemies (systems/hazards.js): every actor meets the piece
const karts = (ctx, pos, r) => kartsAndWalkers(ctx, pos, r);
function toLocal(ent, p) { const dx = p.x - ent.pos.x, dz = p.z - ent.pos.z, c = Math.cos(-ent.yaw), s = Math.sin(-ent.yaw); return { x: dx * c + dz * s, y: p.y - ent.pos.y, z: -dx * s + dz * c }; }
const mine = (ctx, k) => k.isPlayer || k === ctx.player?.mount || k === ctx.player?.mounted || k.rider === ctx.player || k.driver === ctx.player;
const flat = (k) => !!(k.folded || k.flatT > 0);
const beat = (ctx, part, P) => (((ctx.time || 0) + num(part, 'phase', 0) * P) % P) / P; // 0..1 through the cycle
const kpiece = (id, label, description, size, o, buildMesh, colliders, Cls) => ({
  id, category: 'sports', label, description, size, scaleMode: 'none', tier: 1, kits: ['kart'],
  tags: ['fold', 'paper', 'kart', 'track', 'race', ...(o.tags || [])], props: o.props || {},
  buildMesh, colliders: colliders || (() => []), create: Cls ? (part, ctx) => new Cls(part, ctx) : undefined,
});
class KPiece extends Mech { constructor(part, ctx) { super(part, ctx); this.cd = new WeakMap(); } ready(k, t) { const now = this.ctx.time || this.t; if ((this.cd.get(k) || 0) > now) return false; this.cd.set(k, now + t); return true; } }
const ease = (x) => x * x * (3 - 2 * x);

// ================================================================== 1. Unfolding Road
class Unfolding extends KPiece {
  constructor(part, ctx) { super(part, ctx); this.k = 0; }
  step(dt, ctx) {
    const W = num(this.part, 'width', 14), L = num(this.part, 'length', 16);
    let near = false; for (const k of karts(ctx, this.world(0, 0, L / 2), L)) { const l = toLocal(this, k.pos); if (l.z > -6 && l.z < L + 2 && Math.abs(l.x) < W) { near = true; break; } }
    if (near) this._hold = 4; else this._hold = Math.max(0, (this._hold || 0) - dt);
    const want = this._hold > 0 ? 1 : 0, was = this.k; this.k += Math.sign(want - this.k) * Math.min(Math.abs(want - this.k), dt * 2.5);
    if (was < 0.5 && this.k >= 0.5) this.sfx('paper', { pitch: 0.8, volume: 0.7 });
    for (const f of this.refs.flaps || []) f.rotation.z = f.userData.s * ease(this.k) * 1.15;
    this.setColEnabled(0, this.k > 0.6); this.setColEnabled(1, this.k > 0.6);
  }
}
const unfoldingRoad = kpiece('fold_kt_unfolding_road', 'Unfolding Road', 'A blank sheet laid flat across the road. When the lead kart comes near, its edges crease up into guard banks (and fold flat again once the pack has passed), so the first kart through gets the safest line.', [16, 3, 16],
  { tags: ['fold', 'crease', 'bank', 'guard'], props: { width: N('Road width (m)', 14, 6, 30, 0.5, 'Width between the creases'), length: N('Length (m)', 16, 6, 40, 0.5, 'Along the road (+Z)') } },
  (part, kit) => { const W = num(part, 'width', 14), L = num(part, 'length', 16); const g = kit.group(); const flaps = [];
    const base = sheet(kit, W, 0.04, L, C.paper, 0.01); base.position.set(0, DECK_Y + 0.02, L / 2); g.add(base);
    for (let i = 1; i < 4; i++) { const c = kit.box(0.04, 0.012, L, C.kraftDark); c.position.set(-W / 2 + (W * i) / 4, DECK_Y + 0.05, L / 2); g.add(c); }
    for (const s of [-1, 1]) { const piv = kit.group(); piv.position.set(s * W / 2, DECK_Y + 0.04, L / 2); piv.userData.s = s; g.add(piv); flaps.push(piv);
      const f = sheet(kit, 1.6, 0.06, L, s < 0 ? C.blue : C.red, 0.01); f.position.x = s * 0.8; piv.add(f);
      for (let z = 0; z < L; z += 2) { const st = kit.box(0.6, 0.07, 0.25, C.paper); st.position.set(s * 0.8, 0.01, -L / 2 + z + 1); piv.add(st); } }
    g.userData.refs = { flaps }; return g; },
  (part) => { const W = num(part, 'width', 14), L = num(part, 'length', 16); return [box(0.3, 1.4, L, [-(W / 2 + 0.2), DECK_Y, L / 2]), box(0.3, 1.4, L, [W / 2 + 0.2, DECK_Y, L / 2])]; }, Unfolding);

// ================================================================== 2. Page-Turn Fork
class PageTurn extends KPiece {
  // Wave 4B: the fork is real road now (two branches with gate bits 0 = left / 1 = right, see the fold_kt_page_turn ribbon piece). The
  // open branch follows each kart's OWN lap (lap 1 left, lap 2 right, ...): the track service asks gateBlocked(bit, kart) when a kart
  // reaches the fork. The page shows the player's lap (or the leader's while nobody is driving) and turns over when that lap changes.
  race() { return this.ctx.kits?.kart?.race || null; }
  openBit(ent) { const R = this.race(); let lap = 0; try { lap = R?.lapOf?.(ent) || 0; } catch (e) { lap = 0; } return lap <= 1 ? 0 : (lap - 1) % 2; }
  gateBlocked(bit, ent) { return bit >= 0 && bit !== this.openBit(ent); }
  shownLap() { const R = this.race(); if (!R?.racers?.length) return 0; const r = R.playerRec || R.racers.reduce((a, b) => ((b.lap || 0) > (a.lap || 0) ? b : a), R.racers[0]); return r?.lap || 0; }
  step(dt) {
    const lap = this.shownLap(), open = lap <= 1 ? 0 : (lap - 1) % 2, want = open === 0 ? -1 : 1; // page lies over the CLOSED half (-1 = right, -X)
    if (this.a === undefined) { this.a = want; this._want = want; }
    if (this._want !== want) { this._want = want; this.sfx('paper', { pitch: 0.6, volume: 0.8 }); }
    if (this.a !== want) this.a += Math.sign(want - this.a) * Math.min(Math.abs(want - this.a), dt * 2);
    if (this.refs.page) this.refs.page.rotation.z = -this.a * (Math.PI / 2 - 0.06);
  }
}
const pageTurn = kpiece('fold_kt_page_turn', 'Page-Turn Fork', 'A giant storybook page on the centre line of a forked road. It lies across one branch and turns over every lap: lap 1 the left branch is open, lap 2 the right, and so on (each kart follows its own lap).', [16, 8, 7],
  { tags: ['book', 'page', 'fork', 'route', 'lap'], props: { width: N('Road width (m)', 14, 6, 30, 0.5, 'Road width') } },
  (part, kit) => { const W = num(part, 'width', 14); const g = kit.group();
    const spine = kit.cyl(0.25, 0.25, 6.4, C.red, 10); spine.rotation.x = Math.PI / 2; spine.position.set(0, DECK_Y + 0.25, 3); g.add(spine);
    const page = kit.group(); page.name = 'page'; page.position.set(0, DECK_Y + 0.25, 3); g.add(page);
    const leaf = sheet(kit, 0.08, W / 2 - 0.4, 6, C.cream, 0.02); leaf.position.y = (W / 2 - 0.4) / 2; page.add(leaf);
    for (let i = 0; i < 6; i++) { const ln = kit.box(0.1, 0.06, 4.6, C.inkBlue); ln.position.set(0, 1 + i * ((W / 2 - 2) / 6), 0); page.add(ln); }
    const pic = crane(kit, C.red, 0.9, C.yellow); pic.position.set(0.12, W / 4, 0); pic.rotation.y = Math.PI / 2; page.add(pic);
    for (const s of [-1, 1]) { const arrow = tri(kit, 1.2, 1.2, C.yellow); arrow.rotation.x = -Math.PI / 2; arrow.rotation.z = s > 0 ? 0 : Math.PI; arrow.position.set(s * W / 4, DECK_Y + 0.05, -2); g.add(arrow); }
    g.userData.refs = { page }; return g; }, null, PageTurn);

// ================================================================== 3. Scissor Gate
class Scissor extends KPiece {
  step(dt, ctx) {
    const P = num(this.part, 'period', 2.8), W = num(this.part, 'width', 14), u = beat(ctx, this.part, P);
    const shut = u > 0.72 && u < 0.86; const warn = u > 0.55 && u <= 0.72; const k = u < 0.55 ? 0 : u < 0.72 ? (u - 0.55) / 0.17 * 0.3 : u < 0.8 ? 0.3 + (u - 0.72) / 0.08 * 0.7 : u < 0.86 ? 1 : 1 - (u - 0.86) / 0.14;
    const open = 0.75 * (1 - k); if (this.refs.a) { this.refs.a.rotation.y = open; this.refs.b.rotation.y = -open; }
    if (warn && !this._w) { this._w = true; this.sfx('click', { pitch: 1.4, volume: 0.5 }); } if (!warn) this._w = false;
    if (shut && !this._s) { this._s = true; this.sfx('crusher', { pitch: 1.6, volume: 0.7 }); } if (!shut) this._s = false;
    if (!shut) return;
    for (const kt of karts(ctx, this.pos, W)) { const l = toLocal(this, kt.pos); if (Math.abs(l.x) > W / 2 || Math.abs(l.z) > 1.3 || l.y > 3) continue; if (flat(kt)) continue; if (this.ready(kt, 1)) { kt.hitReact?.('spin'); if (mine(ctx, kt)) this.sfx('slash'); } }
  }
}
function blade(kit, len, c) { const g = kit.group(); const b = kit.box(len, 0.5, 0.12, C.steel); b.position.x = len / 2; g.add(b); const edge = kit.box(len, 0.08, 0.14, C.paper); edge.position.set(len / 2, -0.25, 0); g.add(edge); const tip = tri(kit, 0.5, 0.6, C.steel); tip.rotation.z = -Math.PI / 2; tip.position.set(len + 0.3, 0, 0); g.add(tip); const ring = kit.mesh(new THREE.TorusGeometry(0.6, 0.16, 8, 18), c); ring.position.set(-0.7, 0, 0); g.add(ring); return g; }
const scissorGate = kpiece('fold_kt_scissor_gate', 'Scissor Gate', 'A pair of giant scissors lies across the road and snips shut on a steady beat (they click open wider first). A kart caught in the blades spins out; a Corrugator folded flat slips right through.', [16, 3, 3],
  { tags: ['scissors', 'cut', 'timed', 'hazard', 'beat'], props: { width: N('Road width (m)', 14, 6, 30, 0.5, 'Blade length across the road'), period: N('Snip every (s)', 2.8, 1.2, 10, 0.1, 'Seconds per snip'), phase: N('Phase', 0, 0, 1, 0.05, 'Offset in the cycle (0-1)') } },
  (part, kit) => { const W = num(part, 'width', 14); const g = kit.group();
    const hub = kit.group(); hub.position.set(-W / 2 - 0.4, DECK_Y + 0.4, 0); g.add(hub);
    const a = blade(kit, W, C.red); a.name = 'a'; a.position.y = 0.08; hub.add(a); const b = blade(kit, W, C.blue); b.name = 'b'; b.position.y = -0.08; hub.add(b);
    const pin = kit.cyl(0.22, 0.22, 0.6, C.gold, 10); pin.position.set(0, -0.3, 0); hub.add(pin);
    const post = kit.cyl(0.3, 0.4, DECK_Y + 0.2, C.kraftDark, 8); post.position.set(-W / 2 - 0.4, 0, 0); g.add(post);
    g.userData.refs = { a, b }; return g; },
  (part) => [box(0.8, DECK_Y + 0.8, 0.8, [-(num(part, 'width', 14) / 2 + 0.4), 0, 0])], Scissor);

// ================================================================== 4. Ink Slick Corner
class InkSlick extends KPiece {
  step(dt, ctx) {
    const R = num(this.part, 'radius', 4);
    for (const k of karts(ctx, this.pos, R + 2)) { const l = toLocal(this, k.pos); if (Math.hypot(l.x / 1.4, l.z) > R || l.y > 1.5) continue; if (this.ready(k, 2)) { k.hitReact?.('wobble'); k.inkT = 2; if (mine(ctx, k)) this.sfx('splash', { pitch: 0.6 }); } }
  }
}
const inkSlick = kpiece('fold_kt_ink_slick', 'Ink Slick Corner', 'A pool of spilled ink on the apex. Tyres that touch it slide (a wobble) and drip ink for two seconds: take the long way round or hop over it.', [12, 1, 8],
  { tags: ['ink', 'slick', 'slide', 'hazard'], props: { radius: N('Size (m)', 4, 1.5, 10, 0.25, 'Pool radius (wider across X)') } },
  (part, kit) => { const R = num(part, 'radius', 4); const g = kit.group(); const m = kit.mat(C.ink, { roughness: 0.1, metalness: 0.2 });
    const pool = kit.mesh(new THREE.CylinderGeometry(R, R, 0.04, 28), m); pool.scale.x = 1.4; pool.position.y = DECK_Y + 0.03; g.add(pool);
    for (let i = 0; i < 7; i++) { const a = i * 2.3, rr = R * (0.9 + (i % 3) * 0.12); const s = kit.mesh(new THREE.CylinderGeometry(0.35 + (i % 2) * 0.25, 0.4, 0.04, 12), m); s.position.set(Math.cos(a) * rr * 1.4, DECK_Y + 0.03, Math.sin(a) * rr); g.add(s); }
    const bottle = kit.cyl(0.6, 0.8, 1.2, C.inkBlue, 10); bottle.rotation.z = Math.PI / 2; bottle.position.set(R * 1.4 + 1, DECK_Y + 0.8, 0); g.add(bottle);
    return g; }, part=>[ellipsoid(0.6,0.7,0.7,[num(part,'radius',4)*1.4+0.4,DECK_Y+0.1,0])], InkSlick);

// ================================================================== 5. Pop-Up Jump
class PopJump extends KPiece {
  step(dt, ctx) {
    const P = num(this.part, 'period', 3), W = num(this.part, 'width', 10), u = beat(ctx, this.part, P);
    const up = u < 0.6 ? Math.min(1, u / 0.08) : Math.max(0, 1 - (u - 0.6) / 0.1); if (this.refs.ramp) this.refs.ramp.rotation.x = -up * 0.42;
    if (up > 0.95 && !this._p) { this._p = true; this.sfx('paper', { pitch: 1.3, volume: 0.6 }); } if (up < 0.1) this._p = false;
    if (up < 0.8) return;
    for (const k of karts(ctx, this.pos, W)) { const l = toLocal(this, k.pos); if (Math.abs(l.x) > W / 2 || l.z < 1.2 || l.z > 3.4 || l.y > 2.2) continue; if ((k.speed || 0) < 5 || !this.ready(k, 1.2)) continue; k.jump?.(num(this.part, 'hop', 11)); k.boost?.(1, 1, 'popup'); if (mine(ctx, k)) this.sfx('spring', { pitch: 1.1 }); }
  }
}
const popupJump = kpiece('fold_kt_popup_jump', 'Pop-Up Jump', 'A pop-up card ramp that springs up off the road on a beat and lies flat between. Hit it while raised for a big jump and a boost (Trick in the air for more); flat, it is just road.', [12, 3, 4],
  { tags: ['popup', 'jump', 'ramp', 'beat', 'boost'], props: { width: N('Width (m)', 10, 4, 24, 0.5, 'Ramp width'), period: N('Beat (s)', 3, 1.5, 10, 0.1, 'Seconds per rise'), hop: N('Hop', 11, 5, 20, 0.5, 'Launch strength'), phase: N('Phase', 0, 0, 1, 0.05, 'Offset in the cycle (0-1)') } },
  (part, kit) => { const W = num(part, 'width', 10); const g = kit.group();
    const ramp = kit.group(); ramp.name = 'ramp'; ramp.position.set(0, DECK_Y + 0.02, 1); g.add(ramp);
    const card = sheet(kit, W, 0.08, 2.6, C.yellow, 0.02); card.position.z = 1.3; ramp.add(card);
    for (let i = 0; i < 3; i++) { const ch = tri(kit, 1.1, 0.9, C.red); ch.rotation.x = -Math.PI / 2; ch.position.set(-W / 3 + (i * W) / 3, 0.06, 1.3); ramp.add(ch); }
    for (const s of [-1, 1]) { const tab = sheet(kit, 0.1, 0.5, 2.2, C.kraftDark); tab.position.set(s * (W / 2 - 0.3), 0.25, 1.4); ramp.add(tab); }
    return g; }, null, PopJump);

// ================================================================== 6. Flat Tunnel
class FlatTunnel extends KPiece {
  step(dt, ctx) {
    const gap = num(this.part, 'gap', 3.2), D = num(this.part, 'depth', 6);
    for (const k of karts(ctx, this.world(0, 0, D / 2), D + 4)) { const l = toLocal(this, k.pos); if (l.z < -0.5 || l.z > D + 0.5 || Math.abs(l.x) > gap / 2 + 0.5 || l.y > 3) continue;
      // pull onto the centre line (2D: one kart wide, pure line)
      const b = k.body; if (b?.vel) { const c = Math.cos(this.yaw), s = Math.sin(this.yaw); const lat = b.vel.x * c - b.vel.z * s; b.vel.x -= c * lat * Math.min(1, dt * 8); b.vel.z += s * lat * Math.min(1, dt * 8); }
      if (this.ready(k, 2)) { k.boost?.(0.5, 0.6, 'slit'); if (mine(ctx, k)) this.sfx('whoosh', { pitch: 1.6, volume: 0.5 }); } }
  }
}
const flatTunnel = kpiece('fold_kt_flat_tunnel', 'Flat Tunnel', 'A paper wall across the road with one narrow slit. Karts go through single file and the slit holds you on the line (no overtaking inside), with a small boost for threading it. The wall outside the slit is solid.', [16, 6, 6],
  { tags: ['flat', 'slit', 'tunnel', 'line', '2d'], props: { width: N('Road width (m)', 14, 6, 30, 0.5, 'Wall width'), gap: N('Slit (m)', 3.2, 2.2, 6, 0.1, 'Slit width'), depth: N('Depth (m)', 6, 2, 16, 0.5, 'Wall thickness along the road') } },
  (part, kit) => { const W = num(part, 'width', 14), gap = num(part, 'gap', 3.2), D = num(part, 'depth', 6); const g = kit.group(); const sw = (W - gap) / 2;
    for (const s of [-1, 1]) { const w = sheet(kit, sw, 4.5, D, s < 0 ? C.paper : C.cream, 0.05); w.position.set(s * (gap / 2 + sw / 2), DECK_Y, D / 2); g.add(w);
      for (let i = 0; i < 4; i++) { const d = kit.box(0.6, 0.6, 0.06, [C.red, C.blue, C.yellow, C.green][i]); d.position.set(s * (gap / 2 + 0.8 + i * (sw - 1.4) / 3), DECK_Y + 3.2, -0.04); d.rotation.z = Math.PI / 4; g.add(d); } }
    const lintel = sheet(kit, gap + 0.4, 1.5, D, C.kraft); lintel.position.set(0, DECK_Y + 3.0, D / 2); g.add(lintel);
    for (let z = 0.5; z < D; z += 1.2) { const ln = kit.box(0.25, 0.02, 0.6, C.paper); ln.position.set(0, DECK_Y + 0.02, z); g.add(ln); }
    return g; },
  (part) => { const W = num(part, 'width', 14), gap = num(part, 'gap', 3.2), D = num(part, 'depth', 6), sw = (W - gap) / 2; return [box(sw, DECK_Y + 4.5, D, [-(gap / 2 + sw / 2), 0, D / 2]), box(sw, DECK_Y + 4.5, D, [gap / 2 + sw / 2, 0, D / 2]), box(gap+0.4,1.5,D,[0,DECK_Y+3,D/2])]; }, FlatTunnel);

// ================================================================== 7. Paper Tube Run
class Tube extends KPiece {
  step(dt, ctx) {
    const L = num(this.part, 'length', 18), R = num(this.part, 'radius', 6), min = num(this.part, 'minSpeed', 10);
    const stripe = this.refs.stripe;
    if (stripe) {
      stripe.rotation.z += dt * 1.5;
      const c = Math.cos(stripe.rotation.z), s = Math.sin(stripe.rotation.z);
      // Only the upper half of the tunnel exists. Hide the underside of
      // the spiral as it rotates off the rim.
      for (const tile of stripe.children) tile.visible = tile.position.x * s + tile.position.y * c >= 0;
    }
    for (const k of karts(ctx, this.world(0, 0, L / 2), L)) { const l = toLocal(this, k.pos); if (l.z < 0 || l.z > L || Math.abs(l.x) > R) continue; if ((k.speed || 0) < min || !this.ready(k, 0.6)) continue; k.boost?.(0.35, 0.6, 'tube'); }
  }
}
const paperTube = kpiece('fold_kt_paper_tube', 'Paper Tube Run', 'A rolled paper tube over the road with a turning spiral stripe. The draught inside pushes fast karts along: hold top speed through it for a steady boost.', [14, 14, 18],
  { tags: ['tube', 'tunnel', 'boost', 'draught'], props: { length: N('Length (m)', 18, 6, 50, 0.5, 'Along the road (+Z)'), radius: N('Radius (m)', 6, 4, 14, 0.25, 'Tube radius'), minSpeed: N('Needs speed', 10, 0, 30, 1, 'Slower karts get no draught') } },
  (part, kit) => { const L = num(part, 'length', 18), R = num(part, 'radius', 6); const g = kit.group();
    const shell = kit.mesh(new THREE.CylinderGeometry(R, R, L, 28, 1, true, -Math.PI / 2 - 0.2, Math.PI + 0.4).rotateX(-Math.PI / 2), kit.mat(C.paper, { side: THREE.DoubleSide })); shell.position.set(0, DECK_Y + 0.1, L / 2); g.add(shell);
    const stripe = kit.group(); stripe.name = 'stripe'; stripe.position.set(0, DECK_Y + 0.1, 0); g.add(stripe); g.userData.refs = { stripe };
    for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU * 2, z = (i / 24) * L; const s = kit.box(1.3, 0.3, 0.9, i % 2 ? C.red : C.blue); s.position.set(Math.cos(a) * (R - 0.1), Math.sin(a) * (R - 0.1), z); s.rotation.z = a + Math.PI / 2; s.visible = Math.sin(a) >= 0; stripe.add(s); }
    for (const z of [0, L]) { const rim = kit.mesh(new THREE.TorusGeometry(R, 0.25, 8, 32, Math.PI + 0.4), kit.mat(C.kraftDark)); rim.rotation.z = -0.2; rim.position.set(0, DECK_Y + 0.1, z); g.add(rim); }
    return g; }, part=>{
    const r=num(part,'radius',6),len=num(part,'length',18);
    return archShell(2*r-0.32,0,r-0.16,len,0.32,[0,DECK_Y+0.1,len/2]);
  }, Tube);

// ================================================================== 8. Fan Updraft
class FanUp extends KPiece {
  step(dt, ctx) {
    const W = num(this.part, 'width', 10); if (this.refs.blades) this.refs.blades.rotation.y += dt * 14;
    for (const k of karts(ctx, this.pos, W)) { const l = toLocal(this, k.pos); if (Math.abs(l.x) > W / 2 || Math.abs(l.z) > 2 || l.y > 4) continue; if (!this.ready(k, 1.5)) continue; k.jump?.(num(this.part, 'lift', 14)); k.boost?.(0.6, 1.5, 'updraft'); if (mine(ctx, k)) this.sfx('whoosh', { pitch: 0.7 }); }
    const t = ctx.time || 0; for (const [i, s] of (this.refs.streams || []).entries()) { s.position.y = DECK_Y + ((t * 4 + i * 0.7) % 5); s.material && (s.material.opacity = 0.5); }
  }
}
const fanUpdraft = kpiece('fold_kt_fan_updraft', 'Fan Updraft', 'A desk fan in a pit blows straight up through a grille in the road. Every kart that crosses it is lifted into a long floaty glide hop with a boost: line up the landing (and a Dart Glider would love it).', [12, 6, 5],
  { tags: ['fan', 'updraft', 'glide', 'jump', 'wind'], props: { width: N('Width (m)', 10, 4, 24, 0.5, 'Grille width'), lift: N('Lift', 14, 6, 24, 0.5, 'Launch strength') } },
  (part, kit) => { const W = num(part, 'width', 10); const g = kit.group();
    for (let i = 0; i <= 8; i++) { const bar = kit.box(0.12, 0.1, 3.6, C.steelDark); bar.position.set(-W / 2 + (i * W) / 8, DECK_Y + 0.05, 0); g.add(bar); }
    for (const z of [-1.8, 1.8]) { const rail = kit.box(W, 0.12, 0.12, C.steelDark); rail.position.set(0, DECK_Y + 0.06, z); g.add(rail); }
    const blades = kit.group(); blades.name = 'blades'; blades.position.y = DECK_Y - 0.4; g.add(blades);
    for (let i = 0; i < 4; i++) { const b = sheet(kit, W * 0.42, 0.05, 1.2, i % 2 ? C.teal : C.paper); b.position.x = W * 0.22; const arm = kit.group(); arm.rotation.y = (i / 4) * TAU; b.rotation.x = 0.35; arm.add(b); blades.add(arm); }
    const streams = []; for (let i = 0; i < 6; i++) { const s = kit.mesh(new THREE.PlaneGeometry(0.15, 1.2), kit.mat(0xffffff, { transparent: true, opacity: 0.5, side: THREE.DoubleSide })); s.position.set(-W / 2 + 0.8 + i * (W - 1.6) / 5, DECK_Y + 1, (i % 2 ? 0.8 : -0.8)); s.userData.passable = 'updraft air'; g.add(s); streams.push(s); }
    g.userData.refs = { blades, streams }; return g; }, null, FanUp);

// Wave 4B (w4_retro): every piece is a REAL ribbon track piece now (registerTrackPiece): the road comes with its paper machine. Rig
// pieces that started at their origin (unfolding sheet, tunnel wall, tube) mount at the piece start and take the piece's length.
const TH = { theme: 'paper' };
export const KART_PIECES = [
  trackPiece(unfoldingRoad, { ...TH, length: 18, mounts: () => [{ f: 0 }], solid: false }),
  trackPiece(pageTurn, { ...TH, fam: 'splits', props: { length: N('Branch length (m)', 16, 8, 40, 0.5, 'Length of the two branches beside the page') },
    geom: (p, O) => { const bw = p.width * 0.5, L = p.length; return { segs: [
      { ops: [O.line(6)], name: 'trunk', openEnd: false },
      { ops: [O.line(L)], start: { p: [bw / 2, O.DECK_Y, 6] }, width: bw, name: 'left', role: 'main', openStart: false, openEnd: false, edgeR: 'wall', gateBit: 0 },
      { ops: [O.line(L)], start: { p: [-bw / 2, O.DECK_Y, 6] }, width: bw, name: 'right', role: 'branch', openStart: false, openEnd: false, edgeL: 'wall', gateBit: 1 },
      { ops: [O.line(4)], start: { p: [0, O.DECK_Y, 6 + L] }, name: 'exit', openStart: false },
    ] }; },
    mounts: (p) => [{ at: [0, 0, 6 + p.length / 2 - 3] }], solid: false }),
  trackPiece(scissorGate, { ...TH, length: 14 }),
  trackPiece(inkSlick, { ...TH, length: 20, props: { radius: N('Size (m)', 3.5, 1.5, 6, 0.25, 'Pool radius (wider across the road)') }, mounts: () => [{ f: 0.5, lat: 3 }] }),
  trackPiece(popupJump, { ...TH, fam: 'jumps', length: 16, mounts: () => [{ f: 0.3 }] }),
  trackPiece(flatTunnel, { ...TH, length: 14, map: { depth: 'depth' }, props: { gap: N('Slit (m)', 3.6, 2.2, 6, 0.1, 'Slit width') }, mounts: () => [{ f: 0.3 }] }),
  trackPiece(paperTube, { ...TH, length: 22, props: { radius: N('Radius (m)', 6.5, 4, 14, 0.25, 'Tube radius') }, mounts: () => [{ f: 0 }] }),
  trackPiece(fanUpdraft, { ...TH, fam: 'jumps', length: 18, mounts: () => [{ f: 0.35 }] }),
];

// ================================================================== full track: Origami Overpass
// paper grid -> unfolding road -> wide sweeper -> page-turn fork on the straight -> ink slick hairpin -> climb with a pop-up jump ->
// the overpass: an arch bridge back over the first straight, scissor gate at the crest -> fan updraft gap jump -> flat tunnel ->
// paper tube on the banked return -> home. Three laps, eight racers; the infield is a desk scattered with stationery.
export function origamiOverpass() {
  const R = { theme: 'paper' };
  const list = [
    ['kt_grid', { ...R, length: 32, gridSlots: 8 }], ['fold_kt_unfolding_road', { ...R, length: 18 }],
    ['kt_curve_90_wide', { ...R, radius: 30, bank: 8 }], ['fold_kt_page_turn', { ...R, length: 16 }], ['fold_kt_scissor_gate', { ...R, length: 14 }], ['kt_hairpin', { ...R, radius: 16, angle: 180 }],
    ['kt_ramp_up', { ...R, rise: 5, length: 22 }], ['kt_arch_bridge', { ...R, length: 34, height: 4 }], ['kt_gap_jump', { ...R, gap: 7, height: 1.5 }],
    ['kt_ramp_down', { ...R, rise: -5, length: 22 }], ['kt_curve_90', { ...R, radius: 24, dir: 'right' }], ['fold_kt_ink_slick', { ...R, length: 20 }], ['fold_kt_flat_tunnel', { ...R, length: 14 }], ['kt_straight', { ...R, length: 30 }],
    ['kt_bank_90', { ...R, radius: 26, bank: 22, dir: 'right' }], ['fold_kt_paper_tube', { ...R, length: 22 }], ['kt_straight', { ...R, length: 4 }], ['kt_curve_90', { ...R, radius: 18, dir: 'right' }],
    ['fold_kt_popup_jump', { ...R, length: 16 }], ['fold_kt_fan_updraft', { ...R, length: 18 }],
  ];
  closeFit(list, layChain, closeChain, { pos: [0, 1, 0], yaw: 0 }, 'oo', { back: 13, side: 16 });
  const { parts, lastOut } = layChain(list, { pos: [0, 1, 0], yaw: 0 }, 'oo');
  const close = closeChain(parts, lastOut, 'oo_close'); if (close) { close.props = { ...close.props, ...R }; parts.push(close); }
  const out = [...parts]; let n = 0;
  const add = (type, pos, o = {}) => { out.push({ id: 'oox' + ++n, type, pos: pos.map(r3), rot: 0, yaw: r3(o.yaw || 0), scale: o.scale || [1, 1, 1], props: o.props || {} }); };
  const on = (idx, f, lat = 0, seg = 0) => { const p = parts[idx]; const s = p && pieceGeom(p)?.segs?.[seg]; if (!s) return null; const i = Math.round(f * (s.n - 1)); const q = [s.P[i][0] + s.L[i][0] * lat, s.P[i][1] + s.L[i][1] * lat, s.P[i][2] + s.L[i][2] * lat]; const t = dirToWorld(p, s.T[i]); return { pos: localToWorld(p, q), yaw: (Math.atan2(t[0], t[2]) * 180) / Math.PI }; };
  const put = (type, idx, f, lat = 0, props = {}, dy = 0) => { const k = on(idx, f, lat); if (k) add(type, [k.pos[0], k.pos[1] - DECK_Y + dy, k.pos[2]], { yaw: k.yaw, props }); return k; };
  const g = on(0, 0.88); if (g) add('kart_race_controller', g.pos, { yaw: g.yaw, props: { trackName: 'Origami Overpass', laps: 3, racers: 8, width: 16, rival: 'closer' } });
  for (const [i, f] of [[1, 0.8], [11, 0.2]]) { const q = on(i, f, 0); if (q) add('kart_item_row', [q.pos[0], q.pos[1] + 0.6, q.pos[2]], { yaw: q.yaw + 90, props: { count: 4, spacing: 2.6 } }); }
  { const q = on(4, 0.8, 0); if (q) add('kart_coin_line', [q.pos[0], q.pos[1] + 0.6, q.pos[2]], { yaw: q.yaw, props: { count: 5, shape: 'zigzag' } }); }
  // the desk: a cutting mat under everything, giant stationery around, paper planes looping overhead
  let mn = [Infinity, Infinity], mx = [-Infinity, -Infinity];
  for (const p of parts) for (const s of pieceGeom(p)?.segs || []) for (let i = 0; i < s.n; i += 4) { const w = localToWorld(p, s.P[i]); mn = [Math.min(mn[0], w[0]), Math.min(mn[1], w[2])]; mx = [Math.max(mx[0], w[0]), Math.max(mx[1], w[2])]; }
  const cx = (mn[0] + mx[0]) / 2, cz = (mn[1] + mx[1]) / 2, sx = mx[0] - mn[0], sz = mx[1] - mn[1];
  add('fold_craft_table', [cx, -1, cz], { scale: [Math.ceil((sx + 40) / 8), 1, Math.ceil((sz + 40) / 8)] }); // the desk: one giant cutting mat
  const deco = ['fold_w4_pencil_pot', 'fold_w4_card_tower', 'fold_w4_desk_lamp', 'fold_w4_quilled_flower', 'fold_w4_notebook', 'fold_w4_honeycomb_tree', 'fold_w4_open_book', 'fold_w4_stapler_arch'];
  for (let i = 0; i < 20; i++) { const a = (i / 20) * TAU; const rr = 0.66 + 0.1 * ((i * 0.618) % 1); add(deco[i % deco.length], [cx + Math.sin(a) * sx * rr, 0, cz + Math.cos(a) * sz * rr], { yaw: i * 41, scale: [1.6, 1.6, 1.6] }); }
  for (let i = 0; i < 3; i++) add('fold_cw_plane', [cx + (i - 1) * 8, 9 + i * 2, cz], { yaw: i * 120, props: { shape: 'loop', width: 22, depth: 14, phase: i / 3 } });
  add('fold_w4_backdrop', [cx, 0, mn[1] - 18], { scale: [3, 3, 3] });
  // the hero starts in the Corrugator on the grid (the race parks any kart the player drives on its slot)
  { const k = on(0, 0.55, 0); if (k) { add('start', [k.pos[0], k.pos[1] + 0.2, k.pos[2]], { yaw: k.yaw }); add('fold_vh_corrugator', [k.pos[0], k.pos[1] + 0.3, k.pos[2]], { yaw: k.yaw, props: { startOccupied: true } }); } }
  return {
    version: 1, name: 'Paperfold Kingdom: Origami Overpass', franchise: 'fold',
    settings: { sky: 'day', killY: -30, timeLimit: 0, gravity: 1, kits: { kart: true }, music: 'fold', objectives: [{ type: 'race', label: 'Finish Origami Overpass in the top 3' }], objectiveMode: 'all' },
    ext: { v: 3, kart: { track: { name: 'Origami Overpass' } } }, parts: out,
  };
}
