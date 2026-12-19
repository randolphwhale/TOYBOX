// champ arena scenery (static parts: no create unless they animate). Turf green, track red, chalk white, trophy gold.
import * as THREE from 'three';
import { box, cyl, ramp, quarterPipe, oneWay, waterVolume, surface, stairs, climbVolume } from '../../collision/shapes.js';
import { Mech, num, str, burst, sfx, toLocal } from '../../parts/mech_util.js';
import { C, F, chalkLine, netGrid, pole, trophyCup, turfSlab } from './models.js';
import { hypeOf, hypeTick } from './hype.js';
import { stepsFor, stairMeshes, partScale } from '../../terrain/index.js';


// ------------------------------------------------------------------ slick surfaces: props barely slow down on ice / lanes / air tables
// (PhysProp friction ignores collider flags, so these parts give back most of the rolling/sliding friction to props on top)
const _sl = new THREE.Vector3();
class Slick extends Mech {
  constructor(part, ctx, o) { super(part, ctx); this.o = o; this.r = Math.hypot(o.hx * this.scale.x, o.hz * this.scale.z) + 0.5; this.scanT = 0; this.list = []; }
  step(dt, ctx) {
    if ((this.scanT -= dt) <= 0) { this.scanT = 0.25; this.list = ctx.world?.entitiesInRadius?.(this.pos, this.r, (e) => e.isProp && !e.carriedBy) || []; }
    for (const e of this.list) {
      const b = e.body; if (!b || !b.grounded || e.carriedBy || e.alive === false) continue;
      toLocal(this, e.pos, _sl); if (Math.abs(_sl.x) > this.o.hx || Math.abs(_sl.z) > this.o.hz || _sl.y < this.o.top - 0.3 || _sl.y > this.o.top + 1) continue;
      const h = Math.hypot(b.vel.x, b.vel.z); if (h < 0.4) continue;
      const fr = (e.rec?.roll ? 3 : 9) * this.o.keep; const k = (h + fr * dt) / h; b.vel.x *= k; b.vel.z *= k; e.sleepT = 0;
    }
  }
}
const slick = (hx, hz, top, keep) => (part, ctx) => new Slick(part, ctx, { hx, hz, top, keep });
const S = (o) => ({ franchise: 'champ', category: 'land', scaleMode: 'xyz', tier: 0, props: {}, ...o, tags: ['scenery', 'sports', ...(o.tags || [])] });

export const turf = S({ id: 'champ_turf_slab', label: 'Turf Slab', description: 'Springy turf slab with chalk lines and a gold corner flag', size: [4, 0.5, 4], tags: ['grass', 'pitch', 'field'],
  buildMesh(part, kit) {
    const f = F(kit); const g = kit.group(); g.add(f.panel(4, 0.5, 4, 'turf', 0.08));
    for (let i = 0; i < 4; i++) { const s = kit.box(1, 0.01, 4, i % 2 ? C.turfDark : C.turf); s.position.set(-1.5 + i, 0.5, 0); s.castShadow = false; g.add(s); }
    g.add(chalkLine(kit, 4, 0.515, 0, 0)); const ring = kit.torus(0.8, 0.04, C.chalk); ring.geometry.translate(0, -0.84, 0); ring.rotation.x = Math.PI / 2; ring.position.y = 0.52; g.add(ring);
    const pl = kit.cyl(0.04, 0.04, 1.1, C.chalk, 8); pl.position.set(1.8, 0.5, 1.8); g.add(pl);
    const flag = kit.box(0.04, 0.3, 0.45, C.gold); flag.position.set(1.8, 1.25, 1.6); g.add(flag);
    return g;
  }, colliders: () => [box(4, 0.5, 4)] });
export const pitch = S({ id: 'champ_pitch', label: 'Soccer Pitch', description: 'Big striped turf pitch (16 x 10) with full chalk markings. Pair with two Soccer Goals.', size: [16, 0.4, 10], tier: 0, tags: ['soccer', 'field', 'grass'],
  buildMesh(part, kit) {
    const f = F(kit); const g = kit.group(); g.add(f.panel(16, 0.4, 10, 'turf', 0.08));
    for (let i = 0; i < 8; i++) { const s = kit.box(2, 0.01, 9.8, i % 2 ? C.turfDark : C.turf); s.position.set(-7 + i * 2, 0.4, 0); s.castShadow = false; g.add(s); }
    const y = 0.415; g.add(chalkLine(kit, 15.6, y, 0, 4.7)); g.add(chalkLine(kit, 15.6, y, 0, -4.7)); g.add(chalkLine(kit, 9.4, y, 7.75, 0, Math.PI / 2)); g.add(chalkLine(kit, 9.4, y, -7.75, 0, Math.PI / 2)); g.add(chalkLine(kit, 9.4, y, 0, 0, Math.PI / 2));
    const c = kit.torus(1.6, 0.05, C.chalk); c.geometry.translate(0, -1.65, 0); c.rotation.x = Math.PI / 2; c.position.y = y; g.add(c);
    for (const sx of [-1, 1]) { g.add(chalkLine(kit, 4.6, y, sx * 6.5, 0, Math.PI / 2)); g.add(chalkLine(kit, 2.5, y, sx * 7.0, 2.3)); g.add(chalkLine(kit, 2.5, y, sx * 7.0, -2.3)); const sp = kit.cyl(0.12, 0.12, 0.02, C.chalk, 10); sp.position.set(sx * 5.8, y - 0.005, 0); g.add(sp); }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const p = kit.cyl(0.03, 0.03, 1, C.chalk, 6); p.position.set(sx * 7.8, 0.4, sz * 4.8); g.add(p); const fl = kit.box(0.02, 0.25, 0.35, C.gold); fl.position.set(sx * 7.8, 1.15, sz * 4.8 - sz * 0.17); g.add(fl); }
    return g;
  }, colliders: () => [box(16, 0.4, 10)] });
export const clay = S({ id: 'champ_clay_court', label: 'Clay Court', description: 'Orange clay tennis court slab with white lines (8 x 4).', size: [8, 0.3, 4], tags: ['tennis', 'court'],
  buildMesh(part, kit) { const g = kit.group(); g.add(F(kit).panel(8, 0.3, 4, C.clay, 0.05)); const y = 0.31; g.add(chalkLine(kit, 7.6, y, 0, 1.8)); g.add(chalkLine(kit, 7.6, y, 0, -1.8)); g.add(chalkLine(kit, 7.6, y, 0, 1.4)); g.add(chalkLine(kit, 7.6, y, 0, -1.4)); g.add(chalkLine(kit, 3.6, y, 3.8, 0, Math.PI / 2)); g.add(chalkLine(kit, 3.6, y, -3.8, 0, Math.PI / 2)); g.add(chalkLine(kit, 2.8, y, 2, 0, Math.PI / 2)); g.add(chalkLine(kit, 2.8, y, -2, 0, Math.PI / 2)); g.add(chalkLine(kit, 4, y, 0, 0)); return g; },
  colliders: () => [box(8, 0.3, 4)] });
export const rink = S({ id: 'champ_ice_rink', label: 'Ice Rink', description: 'Slippery ice slab with low boards around the edge (8 x 5). Pucks and stones glide.', size: [8, 0.8, 5], tags: ['ice', 'hockey', 'skate', 'slippery'],
  buildMesh(part, kit) {
    const g = kit.group(); g.add(kit.roundedBox(8, 0.25, 5, 0.05, C.ice, { emissive: 0x112233 }));
    const y = 0.255; g.add(chalkLine(kit, 4.8, y, 0, 0, Math.PI / 2, 0.14, C.track)); for (const sx of [-1, 1]) g.add(chalkLine(kit, 4.8, y, sx * 1.4, 0, Math.PI / 2, 0.12, C.foam));
    const c = kit.torus(0.9, 0.04, C.foam); c.geometry.translate(0, -0.94, 0); c.rotation.x = Math.PI / 2; c.position.y = y; g.add(c);
    for (const sz of [-1, 1]) { const b = kit.roundedBox(8, 0.55, 0.12, 0.04, C.chalk); b.position.set(0, 0.25, sz * 2.44); g.add(b); const t = kit.box(8, 0.08, 0.14, C.track); t.position.set(0, 0.72, sz * 2.44); g.add(t); }
    for (const sx of [-1, 1]) { const b = kit.roundedBox(0.12, 0.55, 5, 0.04, C.chalk); b.position.set(sx * 3.94, 0.25, 0); g.add(b); const t = kit.box(0.14, 0.08, 5, C.track); t.position.set(sx * 3.94, 0.72, 0); g.add(t); }
    return g;
  }, colliders: () => [box(8, 0.25, 5, [0, 0, 0], { ice: true }), box(8, 0.8, 0.12, [0, 0, 2.44]), box(8, 0.8, 0.12, [0, 0, -2.44]), box(0.12, 0.8, 5, [3.94, 0, 0]), box(0.12, 0.8, 5, [-3.94, 0, 0])], create: slick(3.9, 2.4, 0.25, 0.85) });
export const hardwood = S({ id: 'champ_hardwood_floor', label: 'Hardwood Court', description: 'Polished basketball court floor (8 x 6) with key and arc lines.', size: [8, 0.3, 6], tags: ['basketball', 'gym', 'court', 'wood'],
  buildMesh(part, kit) {
    const g = kit.group(); g.add(F(kit).panel(8, 0.3, 6, C.wood, 0.04));
    for (let i = 0; i < 10; i++) { const s = kit.box(0.02, 0.005, 6, C.woodDark); s.position.set(-3.6 + i * 0.8, 0.3, 0); s.castShadow = false; g.add(s); }
    const y = 0.31; g.add(chalkLine(kit, 6, y, 0, 0, Math.PI / 2, 0.08)); const c = kit.torus(0.9, 0.04, C.chalk); c.geometry.translate(0, -0.94, 0); c.rotation.x = Math.PI / 2; c.position.y = y; g.add(c);
    for (const sx of [-1, 1]) { const k = kit.box(1.8, 0.01, 1.6, C.track); k.position.set(sx * 3.1, y - 0.005, 0); k.castShadow = false; g.add(k); const ag = new THREE.TorusGeometry(2.4, 0.04, 6, 24, Math.PI); ag.rotateX(-Math.PI / 2); ag.rotateY(sx * Math.PI / 2); const a = kit.mesh(ag, C.chalk); a.castShadow = false; a.position.set(sx * 4, y, 0); g.add(a); } // half arc: stays on the floor
    return g;
  }, colliders: () => [box(8, 0.3, 6)] });
const trackLanes = (kit, g, len, w, y, curve) => { for (let i = 0; i <= 4; i++) { const z = -w / 2 + 0.1 + (i * (w - 0.2)) / 4; g.add(chalkLine(kit, len, y, 0, z, 0, 0.06)); } };
export const trackStraight = S({ id: 'champ_track_straight', label: 'Running Track', description: 'Red rubber track straight (6 long, 4 lanes).', size: [6, 0.3, 3], tags: ['athletics', 'track', 'race', 'running'],
  buildMesh(part, kit) { const g = kit.group(); g.add(F(kit).panel(6, 0.3, 3, 'track', 0.04)); trackLanes(kit, g, 6, 3, 0.31); for (let i = 0; i < 4; i++) { const n = kit.box(0.24, 0.01, 0.3, C.chalk); n.position.set(-2.7, 0.31, -1.05 + i * 0.7); g.add(n); } return g; },
  colliders: () => [box(6, 0.3, 3)] });
export const trackCurve = S({ id: 'champ_track_curve', label: 'Track Curve', description: 'Quarter-circle track bend (outer radius 6).', size: [6, 0.3, 6], scaleMode: 'uniform', tags: ['athletics', 'track', 'race', 'bend'],
  buildMesh(part, kit) {
    const g = kit.group(); const sh = new THREE.Shape(); sh.absarc(0, 0, 6, 0, Math.PI / 2, false); sh.absarc(0, 0, 3, Math.PI / 2, 0, true); sh.closePath();
    const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.3, bevelEnabled: false, curveSegments: 20 }); geo.rotateX(-Math.PI / 2); geo.translate(-3, 0, 3);
    g.add(kit.mesh(geo, C.track));
    for (let i = 1; i < 4; i++) { const r = 3 + (i * 3) / 4; const t = new THREE.TorusGeometry(r, 0.03, 4, 24, Math.PI / 2); t.rotateX(-Math.PI / 2); t.translate(-3, 0.31, 3); g.add(kit.mesh(t, C.chalk)); }
    return g;
  }, colliders: () => { const out = []; for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { const x = -3 + (i + 0.5) * 0.75, z = -3 + (j + 0.5) * 0.75; const r = Math.hypot(x + 3, z - 3); if (r > 2.8 && r < 6.1) out.push(box(0.75, 0.3, 0.75, [x, 0, z])); } return out; } });

// bleachers: crowd fills & cheers with Hype
class Bleachers extends Mech {
  constructor(part, ctx) { super(part, ctx); this.fans = this.refs.fans || []; }
  step(dt, ctx) {
    hypeTick(ctx, dt);
    const H = hypeOf(ctx); const v = H ? (H.golden > 0 ? 100 : H.value) : 30; const pp=this.part.props||{}, base=Math.min(4,Math.max(0,Math.round(pp.rows??1)));
    // Seat complete rows. A drop in hype should never pick off individual spectators.
    const count=this.fans.length/4;
    const rows=pp.hypeCrowd===false?base:base+Math.round((4-base)*Math.max(0,Math.min(100,v))/100);
    const show=rows*count;
    for (let i = 0; i < this.fans.length; i++) {
      const f = this.fans[i]; f.visible = i < show;
      if (f.visible) { const jump = v > 60 || H?.golden > 0 ? Math.max(0, Math.sin(this.t * 9 + i * 1.7)) * 0.25 : Math.max(0, Math.sin(this.t * 3 + i)) * 0.05; f.position.y = f.userData.y0 + jump; const arm = f.userData.arms; if (arm) arm.rotation.z = v > 40 ? Math.sin(this.t * 8 + i) * 0.4 : 0; }
    }
  }
}
export const bleachers = S({ id: 'champ_bleachers', label: 'Bleachers', props:{
    hypeCrowd:{type:'bool',label:'Hype fills seats',default:true},
    rows:{type:'number',label:'Seated rows',min:0,max:4,step:1,default:1},
    seatCount:{type:'number',label:'Fans per row',min:1,max:9,step:1,default:7},
  }, description: 'Stepped stands (walkable). The crowd fills up and cheers as your Hype grows!', size: [6, 2.4, 3], tier: 0, tags: ['stands', 'crowd', 'hype', 'seats'],
  buildMesh(part, kit) {
    const f = F(kit); const g = kit.group(); const fans = [];
    const cols = [C.track, C.foam, C.gold, C.chalk, C.purple, C.orange, C.teal];
    for (let i = 0; i < 4; i++) {
      const st = f.panel(6, 0.6 * (i + 1), 0.75, i % 2 ? 'chalk' : 'foam', 0.04); st.position.set(0, 0, -1.125 + i * 0.75); g.add(st);
      const seat = kit.box(6, 0.06, 0.3, C.track); seat.position.set(0, 0.6 * (i + 1), -1.25 + i * 0.75); g.add(seat);
      const seats=Math.min(9,Math.max(1,Math.round(part.props?.seatCount??7)));
      for (let k = 0; k < seats; k++) {
        const fan = kit.group(); const c = cols[(i * 3 + k * 2) % cols.length];
        const b = kit.mesh(new THREE.CapsuleGeometry(.15,.2,3,10).translate(0,.25,0),c); fan.add(b); const h = kit.mesh(new THREE.SphereGeometry(.14,12,9).translate(0,.14,0),C.skin); h.position.y = 0.42; fan.add(h);
        const arms = kit.box(0.6, 0.07, 0.07, c); arms.position.y = 0.38; fan.add(arms); const hat = kit.cyl(0.13, 0.15, 0.08, cols[(k + i) % cols.length], 8); hat.position.y = 0.66; fan.add(hat);
        fan.position.set((k-(seats-1)/2)*5.12/Math.max(1,seats-1)+(i%2)*0.14, 0.6 * (i + 1), -1.0 + i * 0.75); fan.userData.y0 = fan.position.y; fan.userData.arms = arms; g.add(fan); fans.push(fan);
      }
    }
    const rail = kit.box(6, 0.08, 0.08, C.gold); rail.position.set(0, 3.1, 1.6); g.add(rail);
    g.userData.refs = { fans, ...fans }; return g;
  }, colliders: () => [0, 1, 2, 3].map((i) => box(6, 0.6 * (i + 1), 0.75, [0, 0, -1.125 + i * 0.75])).concat(box(6, 0.08, 0.08, [0, 3.1, 1.6])), create: (part, ctx) => new Bleachers(part, ctx) });

// scoreboard tower: seven-segment player / rival scores, timer dot
const SEG = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcfgd' };
function digit(kit, s, c) {
  const g = kit.group(); const segs = {}; const L = 0.42 * s, T = 0.08 * s;
  const def = { a: [0, 0.9, 1], g: [0, 0.45, 1], d: [0, 0, 1], f: [-0.24, 0.68, 0], b: [0.24, 0.68, 0], e: [-0.24, 0.22, 0], c: [0.24, 0.22, 0] };
  for (const [k, [x, y, h]] of Object.entries(def)) { const m = h ? kit.box(L, T, T, c, { emissive: c }) : kit.box(T, L, T, c, { emissive: c }); m.position.set(x * s, (y - (h ? 0 : 0.21)) * s, 0); m.castShadow = false; g.add(m); segs[k] = m; }
  g.userData.segs = segs; return g;
}
const setDigit = (d, n) => { const on = SEG[n] || ''; for (const k in d.userData.segs) d.userData.segs[k].visible = on.includes(k); };
class Scoreboard extends Mech {
  step(dt, ctx) {
    hypeTick(ctx, dt);
    const sc = ctx.game?.score; const pl = sc?.get ? sc.get('player') | 0 : ctx.game?._champScore?.player | 0; const rv = sc?.get ? sc.get('rival') | 0 : ctx.game?._champScore?.rival | 0;
    if (pl !== this.pl || rv !== this.rv) { this.pl = pl; this.rv = rv; const d = this.refs.digits; if (d) { setDigit(d[0], ((pl / 10) | 0) % 10); setDigit(d[1], pl % 10); setDigit(d[2], ((rv / 10) | 0) % 10); setDigit(d[3], rv % 10); } this.flash = 1; }
    if (this.flash > 0) { this.flash -= dt; const b = this.refs.bulbs; if (b) for (let i = 0; i < b.length; i++) b[i].visible = Math.sin(this.t * 20 + i) > 0 || this.flash <= 0; }
  }
}
export const scoreboard = S({ id: 'champ_scoreboard', label: 'Scoreboard Tower', description: 'Big tower with live HOME (you) vs AWAY (rival) scores. Faces +Z.', size: [4, 6, 1], scaleMode: 'uniform', tags: ['score', 'display', 'stadium'],
  buildMesh(part, kit) {
    const f = F(kit); const g = kit.group();
    for (const sx of [-1, 1]) { const l = f.panel(0.35, 3.6, 0.35, 'metal', 0.05); l.position.x = sx * 1.3; g.add(l); }
    const board = f.panel(4, 2.4, 0.5, 'dark', 0.1); board.position.y = 3.5; g.add(board);
    const face = kit.box(3.6, 1.6, 0.05, 0x101418); face.position.set(0, 3.7, 0.25); g.add(face);
    const homeL = kit.box(1.2, 0.18, 0.06, C.gold); homeL.position.set(-0.9, 5.4, 0.25); g.add(homeL); const awayL = kit.box(1.2, 0.18, 0.06, C.track); awayL.position.set(0.9, 5.4, 0.25); g.add(awayL);
    const digits = []; [[-1.25, C.gold], [-0.6, C.gold], [0.6, C.track], [1.25, C.track]].forEach(([x, c]) => { const d = digit(kit, 1.2, c); d.position.set(x, 3.95, 0.3); setDigit(d, 0); g.add(d); digits.push(d); });
    const sep = kit.box(0.1, 0.1, 0.05, C.chalk, { emissive: 0x888888 }); sep.position.set(0, 4.6, 0.3); g.add(sep);
    const cap = f.panel(4.2, 0.35, 0.6, 'track', 0.08); cap.position.y = 5.9 - 0.35 - 0.05; g.add(cap);
    const bulbs = []; for (let i = 0; i < 9; i++) { const b = kit.sphere(0.07, C.gold, { emissive: C.gold }); b.position.set(-1.8 + i * 0.45, 3.0, 0.3); b.castShadow = false; g.add(b); bulbs.push(b); }
    const trophy = trophyCup(kit, 0.8); trophy.position.y = 5.85; g.add(trophy);
    g.userData.refs = { digits, bulbs }; return g;
  }, colliders: () => [box(0.35, 3.6, 0.35, [-1.3, 0, 0]), box(0.35, 3.6, 0.35, [1.3, 0, 0]), box(4, 2.4, 0.5, [0, 3.5, 0])], create: (part, ctx) => new Scoreboard(part, ctx) });

export const lockers = S({ id: 'champ_lockers', label: 'Locker Row', description: 'A row of vinyl-blue gym lockers (solid wall, 3 wide).', size: [3, 2.2, 0.6], tags: ['gym', 'wall'],
  buildMesh(part, kit) { const g = kit.group(); for (let i = 0; i < 5; i++) { const l = kit.roundedBox(0.58, 2.1, 0.6, 0.04, i % 2 ? C.foam : 0x3a74de); l.position.x = -1.2 + i * 0.6; g.add(l); for (let k = 0; k < 3; k++) { const v = kit.box(0.3, 0.03, 0.02, 0x22305a); v.position.set(-1.2 + i * 0.6, 1.7 + k * 0.08, 0.3); g.add(v); } const h = kit.box(0.04, 0.16, 0.05, C.silver); h.position.set(-1.0 + i * 0.6, 1.0, 0.3); g.add(h); const n = kit.box(0.14, 0.08, 0.02, C.chalk); n.position.set(-1.2 + i * 0.6, 1.95, 0.31); g.add(n); } const b = kit.box(3, 0.1, 0.62, 0x1c2a52); b.position.y = 2.1; g.add(b); return g; },
  colliders: () => [box(3, 2.2, 0.6)] });

// medal podium: standing on #1 finishes the level when props.winOnTop (and objectives allow)
class Podium extends Mech {
  step(dt, ctx) {
    hypeTick(ctx, dt);
    const t = this.refs.trophy; if (t) t.rotation.y += dt * 1.2;
    if (!this.winOn || this.done) return;
    if (this.standing({ x: 0, hx: 0.7, z: 0, hz: 0.7, top: 1.5 })) { this.done = true; burst(ctx, 'confetti', this.world(0, 3, 0), { count: 80, speed: 9 }); sfx(ctx, 'cheer', this.pos); try { ctx.objectives?.report?.('reach_goal', { tag: 'podium' }); ctx.game?.win?.(); } catch (e) {} }
  }
}
export const podium = S({ id: 'champ_podium', label: 'Medal Podium', description: 'Gold-silver-bronze winners podium. Prop winOnTop: standing on #1 wins the level.', size: [4.2, 1.5, 1.6], scaleMode: 'uniform', props: { winOnTop: { type: 'bool', label: 'Standing on #1 wins the level', default: false } }, tags: ['medal', 'win', 'trophy', 'finish'],
  buildMesh(part, kit) {
    const f = F(kit); const g = kit.group();
    const tiers = [[0, 1.5, 'gold', '1'], [-1.45, 1.0, C.silver, '2'], [1.45, 0.65, 0xcd7f32, '3']];
    for (const [x, h, c] of tiers) { const b = f.panel(1.4, h, 1.6, 'chalk', 0.06); b.position.x = x; g.add(b); const band = kit.box(1.42, 0.18, 1.62, typeof c === 'string' ? C.gold : c); band.position.set(x, h - 0.3, 0); g.add(band); }
    for (const [x, h, , n] of tiers) { for (let i = 0; i < +n; i++) { const d = kit.sphere(0.07, C.track); d.position.set(x + (i - (+n - 1) / 2) * 0.2, h * 0.4, 0.8); g.add(d); } }
    const tr = trophyCup(kit, 0.9); tr.position.set(0, 1.5, -0.4); g.add(tr);
    g.userData.refs = { trophy: tr }; return g;
  }, colliders: () => [box(1.4, 1.5, 1.6), box(1.4, 1.0, 1.6, [-1.45, 0, 0]), box(1.4, 0.65, 1.6, [1.45, 0, 0])],
  create: (part, ctx) => { const e = new Podium(part, ctx); e.winOn = !!part.props?.winOnTop; return e; } });

export const foamPit = S({ id: 'champ_foam_pit', label: 'Foam Pit', description: 'Soft pit of foam cubes: springy landing that bounces you gently out.', size: [4, 0.8, 4], tags: ['gym', 'soft', 'bounce', 'trampoline'],
  buildMesh(part, kit) { const f = F(kit); const g = kit.group(); for (const [x, z, w, d] of [[0, 1.9, 4, 0.2], [0, -1.9, 4, 0.2], [1.9, 0, 0.2, 4], [-1.9, 0, 0.2, 4]]) { const r = f.panel(w, 0.8, d, 'foam', 0.08); r.position.set(x, 0, z); g.add(r); } g.add(kit.box(3.6, 0.55, 3.6, C.foam)); const cols = [C.track, C.gold, C.foam, C.chalk, C.purple, C.lime]; let k = 0; for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) { const c = kit.roundedBox(0.5, 0.42, 0.5, 0.1, cols[(k++ * 7) % cols.length]); c.position.set(-1.45 + i * 0.58, 0.2 + ((i * 3 + j * 5) % 4) * 0.04, -1.45 + j * 0.58); c.rotation.y = ((i + j) % 5) * 0.3; c.userData.passable = "compressible foam over the spring mat"; g.add(c); } return g; },
  colliders: () => [box(4, 0.4, 4, [0, 0.15, 0], { bouncy: 9 }), box(4, 0.8, 0.2, [0, 0, 1.9]), box(4, 0.8, 0.2, [0, 0, -1.9]), box(0.2, 0.8, 4, [1.9, 0, 0]), box(0.2, 0.8, 4, [-1.9, 0, 0])] });
export const climbWall = S({ id: 'champ_climbing_wall', label: 'Climbing Wall', description: 'Tall vinyl wall studded with colourful holds you can stand on (wall-jump it!).', size: [3, 6, 1], tags: ['climb', 'wall', 'gym'],
  buildMesh(part, kit) { const f = F(kit); const g = kit.group(); g.add(f.panel(3, 6, 0.5, 'foam', 0.06)); const cols = [C.track, C.gold, C.lime, C.pink, C.orange]; for (let i = 0; i < 18; i++) { const x = -1.2 + ((i * 7) % 5) * 0.6, y = 0.5 + i * 0.3; const h = kit.blob(0.14 + (i % 3) * 0.03, cols[i % cols.length], undefined, 1.3, 0.8, 0.9); h.position.set(x, y, 0.3); g.add(h); } for (let i = 0; i < 4; i++) { const ledge = f.panel(0.8, 0.12, 0.5, 'gold', 0.04); ledge.position.set(i % 2 ? 0.8 : -0.8, 1.5 + i * 1.2, 0.5); g.add(ledge); } return g; },
  colliders: () => [box(3, 6, 0.5), ...[0, 1, 2, 3].map((i) => oneWay(0.8, 0.12, 0.5, [i % 2 ? 0.8 : -0.8, 1.5 + i * 1.2, 0.5]))] });
export const poolLane = S({ id: 'champ_pool_lane', props:{floatCount:{type:'number',label:'Floats per rope',default:20,min:0,max:32,step:1},laneGap:{type:'number',label:'Rope spacing',default:1,min:.3,max:2.6,step:.1}}, label: 'Pool Lane', description: 'Swimming pool section (8 x 3) with lane ropes and tile edge. Swim through it!', size: [8, 1.6, 3], tags: ['swim', 'water', 'pool'],
  buildMesh(part, kit) { const f = F(kit); const g = kit.group(); g.add(f.panel(8, 0.2, 3, 0x7fd4f0, 0.02)); for (const sz of [-1, 1]) { const w = f.panel(8, 1.6, 0.25, 'chalk', 0.04); w.position.z = sz * 1.62; g.add(w); } for (const sx of [-1, 1]) { const w = f.panel(0.25, 1.6, 3.5, 'chalk', 0.04); w.position.x = sx * 4.12; g.add(w); } const water = kit.box(8, 1.25, 3, 0x2fa8f0, { transparent: true, opacity: 0.55 }); water.position.y = 0.2; water.castShadow = false; g.add(water); const gap=(part.props?.laneGap??1)*.5,count=Math.min(32,Math.round(part.props?.floatCount??20));for (const z of [-gap,gap]) { for (let i = 0; i < count; i++) { const b = kit.mesh(new THREE.SphereGeometry(.06,12,9).translate(0,.06,0),i % 4 < 2 ? C.track : C.chalk); b.position.set(-4 + (i+.5)*8/count, 1.38, z); b.castShadow = false; g.add(b); } } const lane = kit.box(7.5, 0.01, 0.15, C.navy); lane.position.y = 0.21; g.add(lane); return g; },
  colliders: () => [box(8, 0.2, 3), box(8, 1.6, 0.25, [0, 0, 1.62]), box(8, 1.6, 0.25, [0, 0, -1.62]), box(0.25, 1.6, 3.5, [4.12, 0, 0]), box(0.25, 1.6, 3.5, [-4.12, 0, 0]), waterVolume(8, 1.25, 3, [0, 0.2, 0])] });
export const skiRamp = S({ id: 'champ_ski_ramp', label: 'Ski Ramp', description: 'Snowy launch ramp rising toward +Z (4 high) with a lip for big air.', size: [3, 4, 8], tags: ['ski', 'snow', 'ramp', 'jump', 'trick'],
  buildMesh(part, kit) { const g = kit.group(); g.add(kit.wedge(3, 4, 8, 0xf4f8ff)); for (const sx of [-1, 1]) { const r = kit.box(0.12, 0.3, 8.2, C.track); const piv = kit.group(r); piv.rotation.x = -Math.atan2(4, 8); piv.position.set(sx * 1.45, 0.05, -4); r.position.z = 4.1; g.add(piv); } const lip = kit.box(3, 0.25, 0.4, C.chalk); lip.position.set(0, 3.9, 3.8); g.add(lip); return g; },
  colliders: () => [ramp(3, 4, 8)] });
export const courtLines = S({ id: 'champ_court_lines', label: 'Court Lines Decal', description: 'Flat chalk court markings to lay on any floor (no collision).', size: [6, 0.02, 4], tags: ['decal', 'lines', 'paint'],
  buildMesh(part, kit) { const g = kit.group(); g.add(chalkLine(kit, 6, 0.01, 0, 1.95)); g.add(chalkLine(kit, 6, 0.01, 0, -1.95)); g.add(chalkLine(kit, 3.9, 0.01, 2.95, 0, Math.PI / 2)); g.add(chalkLine(kit, 3.9, 0.01, -2.95, 0, Math.PI / 2)); g.add(chalkLine(kit, 3.9, 0.01, 0, 0, Math.PI / 2)); const c = kit.torus(0.7, 0.05, C.chalk); c.geometry.translate(0, -0.75, 0); c.rotation.x = Math.PI / 2; c.position.y = 0.01; g.add(c); return g; },
  colliders: () => [] });
export const trophyStatue = S({ id: 'champ_trophy_statue', label: 'Trophy Statue', description: 'Giant golden trophy on a plinth.', size: [2, 4.2, 2], scaleMode: 'uniform', tags: ['trophy', 'gold', 'statue', 'decor'],
  buildMesh(part, kit) { const f = F(kit); const g = kit.group(); g.add(f.panel(2, 1, 2, 'dark', 0.1)); const pl = kit.box(1.2, 0.2, 0.05, C.gold); pl.position.set(0, 0.4, 1.0); g.add(pl); const t = trophyCup(kit, 3.6); t.position.y = 1; g.add(t); return g; },
  colliders: () => [box(2, 1, 2), cyl(0.9, 3.2, [0, 1, 0])] });
export const halfPipe = S({ id: 'champ_half_pipe', label: 'Half-Pipe', description: 'Skate half-pipe (two 3 m quarter pipes facing each other across a flat). Ride up the walls for big air tricks!', size: [6, 3, 12], tags: ['skate', 'trick', 'ramp', 'bmx', 'pipe'],
  buildMesh(part, kit) {
    const g = kit.group(); const f = F(kit);
    const a = kit.quarterPipe(6, 3, 4, C.foam); a.position.z = 4; g.add(a);
    const b = kit.quarterPipe(6, 3, 4, C.foam); b.rotation.y = Math.PI; b.position.z = -4; g.add(b);
    g.add(f.panel(6, 0.15, 4, 'chalk', 0.03));
    for (const sz of [-1, 1]) { const c = kit.cyl(0.08, 0.08, 6, C.silver, 10); c.rotation.z = Math.PI / 2; c.position.set(3, 3, sz * 6); g.add(c); const d = f.panel(6, 0.2, 1, 'track', 0.04); d.position.set(0, 2.85, sz * 6.5); g.add(d); }
    return g;
  }, colliders: () => [quarterPipe(6, 3, 4, [0, 0, 4]), surface(6, 3, 4, (u, v) => { const t = Math.min(1, (1 - v) / 2); return 1 - Math.sqrt(Math.max(0, 1 - t * t)); }, [0, 0, -4]), box(6, 0.15, 4), box(6, 3.05, 1, [0, 0, 6.5]), box(6, 3.05, 1, [0, 0, -6.5])] });
export const grindRail = S({ id: 'champ_grind_rail', label: 'Skate Grind Rail', description: 'Chunky rail on posts (6 long). Land on it and balance along!', size: [0.4, 1, 6], tags: ['skate', 'rail', 'trick', 'balance'],
  buildMesh(part, kit) { const g = kit.group(); const r = kit.cyl(0.1, 0.1, 6, C.gold, 12, { emissive: 0x332200 }); r.rotation.x = Math.PI / 2; r.position.set(0, 0.9, -3); g.add(r); for (const z of [-2.6, 0, 2.6]) { const p = kit.cyl(0.06, 0.06, 0.9, C.black, 8); p.position.z = z; g.add(p); const f = kit.cyl(0.25, 0.28, 0.08, C.black, 12); f.position.z = z; g.add(f); } return g; },
  colliders: () => [box(0.3, 1.0, 6, [0, 0, 0])] });
export const vertRamp = S({ id: 'champ_vert_ramp', label: 'Vert Ramp', description: 'Tall 5 m quarter pipe (rises toward +Z, vertical at the top) with a deck.', size: [5, 5, 6], tags: ['skate', 'trick', 'ramp', 'bmx'],
  buildMesh(part, kit) { const g = kit.group(); const q = kit.quarterPipe(5, 5, 5, C.track); q.position.z = -0.5; g.add(q); const d = F(kit).panel(5, 0.3, 1, 'chalk', 0.04); d.position.set(0, 4.7, 2.5); g.add(d); const c = kit.cyl(0.1, 0.1, 5, C.silver, 10); c.rotation.z = Math.PI / 2; c.position.set(2.5, 5, 2); g.add(c); return g; },
  colliders: () => [quarterPipe(5, 5, 5, [0, 0, -0.5]), box(5, 5, 1, [0, 0, 2.5])] });
export const warpedWall = S({ id: 'champ_warped_wall', label: 'Warped Wall', description: 'Obstacle-course curved wall: sprint up and grab the top (4.5 m).', size: [3, 4.5, 4], tags: ['obstacle', 'ninja', 'wall', 'course'],
  buildMesh(part, kit) { const g = kit.group(); const qp = kit.quarterPipe(3, 4.5, 3, C.foam); qp.position.z = -0.5; g.add(qp); const d = F(kit).panel(3, 4.5, 1, 'dark', 0.06); d.position.z = 1.5; g.add(d); const t = kit.box(3, 0.12, 0.12, C.gold); t.position.set(0, 4.45, 1.0); /* centred on the 4 m footprint, matches colliders */ g.add(t); return g; },
  colliders: () => [quarterPipe(3, 4.5, 3, [0, 0, -0.5]), box(3, 4.5, 1, [0, 0, 1.5])] });
export const balanceBeam = S({ id: 'champ_balance_beam', label: 'Balance Beam', description: 'Narrow gym beam on legs (5 long, 1.2 high).', size: [0.35, 1.3, 5], tags: ['gym', 'balance', 'obstacle'],
  buildMesh(part, kit) { const g = kit.group(); const b = F(kit).panel(0.3, 0.2, 5, C.wood, 0.05); b.position.y = 1.1; g.add(b); for (const z of [-2, 2]) { const l = kit.cyl(0.06, 0.06, 1.1, C.silver, 8); l.position.z = z; g.add(l); const f = kit.box(0.9, 0.08, 0.2, C.silver); f.position.z = z; g.add(f); } return g; },
  colliders: () => [box(0.3, 0.2, 5, [0, 1.1, 0]), box(0.15, 1.1, 0.15, [0, 0, -2]), box(0.15, 1.1, 0.15, [0, 0, 2])] });
export const tyreRun = S({ id: 'champ_tyre_run', label: 'Tyre Run', description: 'Two rows of chunky tyres to high-step through.', size: [2, 0.4, 5], tags: ['obstacle', 'course', 'tyres'],
  buildMesh(part, kit) { const g = kit.group(); for (let i = 0; i < 5; i++) for (const sx of [-1, 1]) { const t = kit.torus(0.32, 0.15, C.rubber); t.geometry.translate(0, -0.47, 0); t.rotation.x = Math.PI / 2; t.position.set(sx * 0.5, 0.15, -2 + i); g.add(t); const r = kit.torus(0.32, 0.03, i % 2 ? C.gold : C.track); r.geometry.translate(0, -0.35, 0); r.rotation.x = Math.PI / 2; r.position.set(sx * 0.5, 0.3, -2 + i); g.add(r); } return g; },
  colliders: () => { const out = []; for (let i = 0; i < 5; i++) for (const sx of [-1, 1]) for (const [dx, dz] of [[0.36, 0], [-0.36, 0], [0, 0.36], [0, -0.36]]) out.push(box(Math.abs(dx) > 0 ? 0.15 : 0.5, 0.3, Math.abs(dz) > 0 ? 0.15 : 0.5, [sx * 0.5 + dx, 0, -2 + i + dz])); return out; } });
export const monkeyBars = S({ id: 'champ_monkey_bars', label: 'Monkey Bars', description: 'Overhead ladder on posts (top is walkable for daredevils).', size: [1.4, 2.6, 5], tags: ['obstacle', 'playground', 'climb'],
  buildMesh(part, kit) { const g = kit.group(); for (const sx of [-0.6, 0.6]) { const r = kit.cyl(0.06, 0.06, 5, C.track, 8); r.rotation.x = Math.PI / 2; r.position.set(sx, 2.5, -2.5); g.add(r); for (const z of [-2.4, 2.4]) { const p = kit.cyl(0.07, 0.07, 2.5, C.foam, 8); p.position.set(sx, 0, z); g.add(p); } } for (let i = 0; i < 10; i++) { const b = kit.cyl(0.04, 0.04, 1.2, C.gold, 8); b.rotation.z = Math.PI / 2; b.position.set(0.6, 2.5, -2.25 + i * 0.5); g.add(b); } return g; },
  colliders: () => [...[-0.6, 0.6].map(x => box(0.12, 0.12, 5, [x, 2.44, 0])), ...Array.from({ length: 10 }, (_, i) => box(1.2, 0.08, 0.08, [0, 2.46, -2.25 + i * 0.5])), box(0.15, 2.5, 0.15, [-0.6, 0, -2.4]), box(0.15, 2.5, 0.15, [0.6, 0, -2.4]), box(0.15, 2.5, 0.15, [-0.6, 0, 2.4]), box(0.15, 2.5, 0.15, [0.6, 0, 2.4]), { ...climbVolume('bars', 1.2, 2.3, 4.8, [0, 0.5, 0]), grip: 0.3 }] });
export const ropeNet = S({ id: 'champ_rope_net', label: 'Cargo Net Climb', description: 'A-frame rope net: scramble up the slope to the top bar.', size: [3, 3, 4], tags: ['obstacle', 'climb', 'net', 'course'],
  buildMesh(part, kit) { const g = kit.group(); for (const s of [-1, 1]) { const n = netGrid(kit, 3, Math.hypot(2, 3), 0.25, 0xf2e2b8, 0.05); n.rotation.x = -s * Math.atan2(2, 3); n.position.z = s * 2; g.add(n); } const top = kit.cyl(0.08, 0.08, 3.2, C.wood, 8); top.rotation.z = Math.PI / 2; top.position.set(1.6, 3, 0); g.add(top); for (const sx of [-1.55, 1.55]) for (const sz of [-1.9, 1.9]) { const p = kit.cyl(0.07, 0.07, 3.0, C.wood, 8); p.rotation.x = sz > 0 ? -0.58 : 0.58; p.position.set(sx, 0, sz); g.add(p); } return g; },
  colliders: () => [surface(3, 3, 2, (u, v) => (v + 1) / 2, [0, 0, -1], {}, (u, v) => Math.max(0, (v + 1) / 2 - 0.05)), surface(3, 3, 2, (u, v) => (1 - v) / 2, [0, 0, 1], {}, (u, v) => Math.max(0, (1 - v) / 2 - 0.05))] });
export const boxingRing = S({ id: 'champ_boxing_ring', label: 'Boxing Ring', description: 'Raised ring (6 x 6) with springy canvas and bouncy ropes.', size: [6, 2.2, 6], tags: ['boxing', 'arena', 'ring', 'bounce'],
  buildMesh(part, kit) { const f = F(kit); const g = kit.group(); g.add(f.panel(6, 0.8, 6, C.navy, 0.05)); const canvas = kit.box(5.8, 0.02, 5.8, 0xf2f0e8); canvas.position.y = 0.8; g.add(canvas); const logo = kit.cyl(1, 1, 0.02, C.gold, 24); logo.position.y = 0.815; g.add(logo); for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const p = kit.cyl(0.12, 0.12, 1.4, sx * sz > 0 ? C.track : C.foam, 10); p.position.set(sx * 2.8, 0.8, sz * 2.8); g.add(p); } for (let r = 0; r < 3; r++) { const y = 1.15 + r * 0.35, c = [C.track, C.chalk, C.foam][r]; for (const sz of [-1, 1]) { const rp = kit.cyl(0.035, 0.035, 5.6, c, 6); rp.rotation.z = Math.PI / 2; rp.position.set(2.8, y, sz * 2.8); g.add(rp); } for (const sx of [-1, 1]) { const rp = kit.cyl(0.035, 0.035, 5.6, c, 6); rp.rotation.x = Math.PI / 2; rp.position.set(sx * 2.8, y, -2.8); g.add(rp); } } return g; },
  colliders: () => [box(6, 0.8, 6, [0, 0, 0], { bouncy: 13 }), ...[-1,1].flatMap(s => [box(5.6, 0.77, 0.07, [0, 1.115, s * 2.8]), box(0.07, 0.77, 5.6, [s * 2.8, 1.115, 0]), ...[-1,1].map(t => cyl(0.12, 1.4, [s * 2.8, 0.8, t * 2.8]))])] });
export const bowlingLane = S({ id: 'champ_bowling_lane', label: 'Pro Bowling Lane', description: 'Glossy lane (2.4 x 14) with gutters and arrows. Put a Pin Rack at the +Z end.', size: [2.4, 0.3, 14], tags: ['bowling', 'lane', 'pins'],
  buildMesh(part, kit) { const g = kit.group(); g.add(F(kit).panel(1.8, 0.3, 14, 0xe8c48a, 0.02)); for (const sx of [-1, 1]) { const gu = kit.box(0.3, 0.15, 14, 0x9aa3b2); gu.position.x = sx * 1.05; g.add(gu); const rail = kit.box(0.08, 0.35, 14, C.foam); rail.position.x = sx * 1.22; g.add(rail); } for (let i = 0; i < 5; i++) { const a = kit.cone(0.08, 0.25, C.track, 3); a.rotation.x = -Math.PI / 2; a.position.set(-0.6 + i * 0.3, 0.31, -3 + Math.abs(i - 2) * 0.4); g.add(a); } for (let i = 0; i < 14; i++) { const s = kit.box(0.01, 0.005, 14, 0xd2ad74); s.position.set(-0.84 + i * 0.13, 0.3, 0); s.castShadow = false; g.add(s); } g.add(chalkLine(kit, 1.8, 0.31, 0, -6.6, 0, 0.06, C.track)); return g; },
  colliders: () => [box(1.8, 0.3, 14), box(0.3, 0.15, 14, [-1.05, 0, 0]), box(0.3, 0.15, 14, [1.05, 0, 0]), box(0.08, 0.35, 14, [-1.22, 0, 0]), box(0.08, 0.35, 14, [1.22, 0, 0])], create: slick(1.2, 7, 0.3, 0.85) });
export const divingBoard = S({ id: 'champ_diving_board', label: 'Diving Board', description: 'Springy board on a stand: bounce high off the tip into a pool!', size: [1, 2.2, 4], tags: ['swim', 'pool', 'spring', 'dive', 'bounce'],
  buildMesh(part, kit) { const g = kit.group(); const f = F(kit); const st = f.panel(1, 1.8, 1, 'metal', 0.05); st.position.z = -1.5; g.add(st); const ld = kit.group(); for (let i = 0; i < 4; i++) { const r = kit.cyl(0.03, 0.03, 0.9, C.silver, 6); r.rotation.z = Math.PI / 2; r.position.set(0.45, 0.4 + i * 0.4, -2.05); ld.add(r); } g.add(ld); const b = f.panel(0.7, 0.12, 3.6, 'foam', 0.05); b.position.set(0, 1.9, 0.3); g.add(b); const tip = kit.box(0.72, 0.13, 0.4, C.chalk); tip.position.set(0, 1.9, 1.9); g.add(tip); return g; },
  colliders: () => [box(1, 1.8, 1, [0, 0, -1.5]), box(0.7, 0.12, 2.5, [0, 1.9, -0.25]), box(0.7, 0.12, 1.1, [0, 1.9, 1.6], { bouncy: 20 })] });
export const airHockey = S({ id: 'champ_air_hockey_floor', label: 'Air-Hockey Floor', description: 'Giant frictionless air-hockey table floor (6 x 4) with bumper rails.', size: [6, 0.8, 4], tags: ['hockey', 'ice', 'slide', 'arcade'],
  buildMesh(part, kit) { const g = kit.group(); g.add(kit.roundedBox(6, 0.3, 4, 0.05, 0xeaf6ff, { emissive: 0x0a1a2a })); for (let i = 0; i < 12; i++) for (let j = 0; j < 8; j++) { const h = kit.cyl(0.03, 0.03, 0.01, 0x9fb6c8, 5); h.position.set(-2.75 + i * 0.5, 0.3, -1.75 + j * 0.5); h.castShadow = false; g.add(h); } g.add(chalkLine(kit, 3.8, 0.31, 0, 0, Math.PI / 2, 0.08, C.track)); for (const sz of [-1, 1]) { const r = kit.roundedBox(6, 0.5, 0.2, 0.08, C.track); r.position.set(0, 0.3, sz * 2.1); g.add(r); } for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const r = kit.roundedBox(0.2, 0.5, 1.3, 0.08, C.track); r.position.set(sx * 3.1, 0.3, sz * 1.4); g.add(r); } return g; },
  colliders: () => [box(6, 0.3, 4, [0, 0, 0], { ice: true }), box(6, 0.8, 0.2, [0, 0, 2.1]), box(6, 0.8, 0.2, [0, 0, -2.1]), box(0.2, 0.8, 1.3, [3.1, 0, 1.4]), box(0.2, 0.8, 1.3, [3.1, 0, -1.4]), box(0.2, 0.8, 1.3, [-3.1, 0, 1.4]), box(0.2, 0.8, 1.3, [-3.1, 0, -1.4])], create: slick(3, 2, 0.3, 0.95) });
export const refChair = S({ id: 'champ_referee_chair', label: 'Umpire Lookout Chair', description: 'Tall umpire chair with ladder; the seat is a nice lookout perch.', size: [1.2, 3, 1.2], tags: ['tennis', 'umpire', 'decor'],
  buildMesh(part, kit) { const g = kit.group(); for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const l = kit.cyl(0.05, 0.05, 2, C.chalk, 6); l.position.set(sx * 0.45, 0, sz * 0.45); g.add(l); } for (let i = 0; i < 5; i++) { const r = kit.box(0.9, 0.04, 0.04, C.chalk); r.position.set(0, 0.35 + i * 0.35, 0.5); g.add(r); } const seat = F(kit).panel(1.1, 0.15, 1.1, 'turf', 0.04); seat.position.y = 2; g.add(seat); const back = F(kit).panel(1.1, 0.8, 0.12, 'turf', 0.04); back.position.set(0, 2.1, -0.5); g.add(back); const um = kit.cyl(0.05, 0.05, 0.4, C.chalk, 6); um.position.set(0.5, 2.9, -0.5); g.add(um); const top = kit.cone(0.8, 0.35, C.track, 8); top.position.set(0, 3.2, -0.3); g.add(top); return g; },
  colliders: () => [box(1.1, 0.15, 1.1, [0, 2, 0]), box(1.1, 0.8, 0.12, [0, 2.1, -0.5]), ...[-0.45, 0.45].flatMap(x => [-0.45, 0.45].map(z => cyl(0.05, 2, [x,0,z]))), surface(1.6,0.35,1.6,(u,v)=>Math.max(0,1-Math.hypot(u,v)),[0,3.2,-0.3]), climbVolume('ladder', 0.9, 2.0, 0.3, [0, 0, 0.6])] });
export const snackBench = S({ id: 'champ_snack_stand', label: 'Concession Stand', description: 'Snack stand with striped awning (decor; pair with hearts!).', size: [3, 3, 2], tags: ['snack', 'food', 'stand', 'decor'],
  buildMesh(part, kit) { const f = F(kit); const g = kit.group(); g.add(f.panel(3, 1.1, 1.6, 'chalk', 0.06)); const c = f.panel(3.1, 0.12, 1.7, 'track', 0.04); c.position.y = 1.1; g.add(c); for (const sx of [-1, 1]) { const p = kit.cyl(0.06, 0.06, 1.6, C.silver, 8); p.position.set(sx * 1.4, 1.2, 0.7); g.add(p); } for (let i = 0; i < 6; i++) { const a = kit.box(0.5, 0.08, 1.2, i % 2 ? C.chalk : C.track); a.position.set(-1.25 + i * 0.5, 2.8, 0.3); a.rotation.x = 0.35; g.add(a); } const sign = f.panel(1.6, 0.45, 0.1, 'gold', 0.05); sign.position.set(0, 2.25, -0.75); g.add(sign); for (const [x, c2] of [[-0.9, C.orange], [-0.3, C.yellow], [0.4, C.pink]]) { const s = kit.cyl(0.12, 0.09, 0.3, c2, 10); s.position.set(x, 1.22, 0.3); g.add(s); } return g; },
  colliders: () => [box(3, 1.2, 1.6)] });
export const replayScreen = S({ id: 'champ_replay_screen', label: 'Replay Jumbotron', description: 'Giant screen on stilts that flashes highlights whenever someone scores.', size: [5, 5, 0.6], scaleMode: 'uniform', tags: ['screen', 'stadium', 'decor', 'replay'],
  buildMesh(part, kit) { const f = F(kit); const g = kit.group(); for (const sx of [-1, 1]) { const l = f.panel(0.3, 3, 0.3, 'metal', 0.04); l.position.x = sx * 1.8; g.add(l); } const fr = f.panel(5, 2.6, 0.4, 'dark', 0.1); fr.position.y = 2.8; g.add(fr); const scr = kit.box(4.6, 2.2, 0.05, 0x1f6b2c, { emissive: 0x0f3a18 }); scr.position.set(0, 3.0, 0.2); g.add(scr); const ball = kit.sphere(0.5, C.chalk, { emissive: 0x333333 }); ball.position.set(-0.8, 3.4, 0.25); g.add(ball); const st = kit.star(0.5, 0.05, C.gold, { emissive: 0x664400 }); st.position.set(1, 3.4, 0.25); g.add(st); const bar = kit.box(3.6, 0.2, 0.05, C.gold, { emissive: 0x664400 }); bar.position.set(0, 3.1, 0.24); g.add(bar); return g; },
  colliders: () => [box(0.3, 3, 0.3, [-1.8, 0, 0]), box(0.3, 3, 0.3, [1.8, 0, 0]), box(5, 2.6, 0.4, [0, 2.8, 0])] });
export const fenceLow = S({ id: 'champ_field_fence', label: 'Outfield Fence', description: 'Padded outfield fence section with gold top rail (4 wide).', size: [4, 1.6, 0.4], tags: ['fence', 'wall', 'baseball'],
  buildMesh(part, kit) { const f = F(kit); const g = kit.group(); g.add(f.panel(4, 1.5, 0.35, 'turf', 0.08)); const t = kit.box(4, 0.12, 0.4, C.gold); t.position.y = 1.5; g.add(t); const n = kit.box(0.6, 0.4, 0.02, C.chalk); n.position.set(0, 0.8, 0.18); g.add(n); return g; }, colliders: () => [box(4, 1.6, 0.35)] });
export const ministep = S({ id: 'champ_foam_steps', label: 'Foam Steps', description: 'Chunky soft-play stairs in bright vinyl (rise toward +Z).', size: [2, 2, 3], tags: ['stairs', 'soft', 'playground'],
  buildMesh(part, kit) { const g = kit.group(); const cols = [C.track, C.gold, C.foam, C.lime]; const n = stepsFor(part, 4); if (n > 8) { g.add(stairMeshes(kit, 2, 2, 3, n, cols.map((c) => kit.mat(c)), partScale(part))); return g; } for (let i = 0; i < n; i++) { const s = kit.roundedBox(2, (2 * (i + 1)) / n, 3 / n, 0.12, cols[i % 4]); s.position.z = -1.5 + (3 / n) * (i + 0.5); g.add(s); } return g; }, colliders: (part) => stairs(2, 2, 3, stepsFor(part, 4)) });

export const LAND = [turf, pitch, clay, rink, hardwood, trackStraight, trackCurve, bleachers, scoreboard, lockers, podium, foamPit, climbWall, poolLane, skiRamp, courtLines, trophyStatue, halfPipe, grindRail, vertRamp, warpedWall, balanceBeam, tyreRun, monkeyBars, ropeNet, boxingRing, bowlingLane, divingBoard, airHockey, refChair, snackBench, replayScreen, fenceLow, ministep];
