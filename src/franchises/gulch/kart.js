import { cyl } from '../../collision/shapes.js';
import { beam, place } from '../../collision/trackSolids.js';
// gulch Wave 4 racing layer (docs/V3_WAVE4.md): three rides (defineVehicle), eight REAL ribbon track pieces (registerTrackPiece:
// the road comes with its machine) and the full track "Brasswater Canyon Run".
//   Rides: Rattletrap Racer (kart), Iron Pony (one-seat locomotive: rail class, loco + ram: the gulch's class-unique ride),
//          Brass Velocipede (penny-farthing bike).
//   Pieces: Trestle Run (timber bridge over a drop), Canyon Hairpin (red-rock U-turn), Mine Tunnel (timbered tunnel with lanterns),
//           Rail Crossing (an ore cart rattles across on a beat: tumble), Mesa Hop (a real gap between two mesas), Boardwalk Bank
//           (banked plank turn), Steam Strip (boost strip between hissing vents), Piston Pass (stamp pistons punch up in turn: spin).
// Hazard pieces set def.hazard and answer kartHit(local, kart) in the piece's frame (kart kit physics/_hazardStep).
import { defineVehicle } from '../../systems/vehicles/index.js';
import { BUILDERS } from '../../systems/vehicles/models.js';
import { registerTrackPiece, layChain, closeChain, pieceGeom, localToWorld, dirToWorld, DECK_Y } from '../../parts/kit_kart_track.js';
import { Mech } from '../../parts/mech_util.js';
import { C, cog, stack, barrel, bulb, wagonWheel, plank } from './models.js';

const r3 = (v) => Math.round(v * 1000) / 1000;
const N = (label, d, min, max, step, tip) => ({ type: 'number', label, default: d, min, max, step, tip });
const num = (part, k, d) => { const v = +part?.props?.[k]; return Number.isFinite(v) ? v : d; };

// ================================================================== rides
const rattleRec = { id: 'gulch_vh_rattletrap', label: 'Rattletrap Racer', class: 'kart', franchise: 'gulch', model: { style: 'sprocket', c: C.rust, a: C.brass, d: C.iron },
  stats: { top: 20, acc: 3, turn: 1.9, mass: 4, hull: 5 }, traits: [], tier: 1, tags: ['gulch', 'kart', 'steam', 'racer'],
  description: 'Rattletrap Racer: a riveted rust-red steam kart with a brass smokestack and a cowcatcher. Hop and hold Jump while steering to drift. Press {action} next to it to get in' };
export const rattletrap = defineVehicle({ ...rattleRec, buildMesh: (kit, part) => {
  const o = BUILDERS.kart(kit, rattleRec.model, part, rattleRec);
  const s = stack(kit, 0.12, 0.7, C.iron, C.brass); s.position.set(0, 0.7, -0.7); o.add(s);
  const cc = kit.cone(0.45, 0.5, C.brass, 4); cc.rotation.set(Math.PI / 2, Math.PI / 4, 0); cc.scale.set(1.4, 1, 0.5); cc.position.set(0, 0.35, 1.1); o.add(cc); return o; } });
const ponyRec = { id: 'gulch_vh_iron_pony', label: 'Iron Pony', class: 'rail', franchise: 'gulch', model: { style: 'loco', c: C.rust, a: C.iron, t: C.brass },
  stats: { top: 17, acc: 2.2, mass: 8, hull: 10, safe: 40 }, traits: ['loco', 'ram'], tier: 2, railShape: 'bend', tags: ['gulch', 'train', 'locomotive', 'rail', 'steam'],
  description: 'Iron Pony: a one-seat steam locomotive on its own rail. Heavy: it rams anything on the line and throws brake sparks. Throttle to build steam, lean into bends. Press {action} next to it to climb aboard' };
export const ironPony = defineVehicle({ ...ponyRec, buildMesh: (kit, part) => {
  const o = BUILDERS.rail(kit, ponyRec.model, part, ponyRec);
  const g = cog(kit, 0.35, 0.08, C.brass, 10); g.rotation.z = Math.PI / 2; g.position.set(0.75, 1.0, 0); o.add(g);
  const b = bulb(kit, 0.14); b.position.set(0, 1.5, 1.5); o.add(b); return o; } });
const veloRec = { id: 'gulch_vh_velocipede', label: 'Brass Velocipede', class: 'bike', franchise: 'gulch', model: { style: 'tall', c: C.brass, a: C.leather },
  stats: { top: 16, acc: 3.4, turn: 2.4, mass: 1, hull: 2 }, traits: [], tier: 1, tags: ['gulch', 'bike', 'penny-farthing', 'velocipede'],
  description: 'Brass Velocipede: a clockwork penny-farthing with a wind-up spring hub. Nimble and light: pop wheelies off boardwalk edges. Press {action} next to it to hop on' };
export const velocipede = defineVehicle({ ...veloRec, buildMesh: (kit, part) => BUILDERS.bike(kit, veloRec.model, part, veloRec) });
export const RIDES2 = [rattletrap, ironPony, velocipede].filter(Boolean);

// ================================================================== track pieces
// decorate helpers: sample a segment at fraction f (local position, tangent yaw, left vector)
const segAt = (geom, f, si = 0) => { const s = geom?.segs?.[si]; if (!s) return null; const i = Math.max(0, Math.min(s.n - 1, Math.round(f * (s.n - 1)))); return { p: s.P[i], t: s.T[i], l: s.L[i], w: s.W?.[i] ?? 12, yaw: Math.atan2(s.T[i][0], s.T[i][2]) }; };
const put = (o, k, lat = 0, dy = 0, dyaw = 0) => { o.position.set(k.p[0] + k.l[0] * lat, k.p[1] + k.l[1] * lat + dy, k.p[2] + k.l[2] * lat); o.rotation.y = k.yaw + dyaw; return o; };
const timber = (kit, h, c = C.woodDark) => kit.box(0.35, h, 0.35, c);
const lantern = (kit) => { const g = kit.group(); const p = kit.cyl(0.05, 0.05, 2.6, C.iron, 6); g.add(p); const l = bulb(kit, 0.16, C.glow); l.position.y = 2.6; g.add(l); const cap = kit.cone(0.22, 0.2, C.iron, 6); cap.position.y = 2.9; g.add(cap); return g; };
const rockSpire = (kit, h, c = C.rust) => { const g = kit.group(); const a = kit.blob(1.6, c, undefined, 1, h / 1.6, 1); g.add(a); const b = kit.blob(1.1, C.sandDark, undefined, 1.1, 0.25, 1.1); b.position.y = h * 1.9; g.add(b); return g; };
const kp = (o) => registerTrackPiece({ franchise: 'gulch', theme: 'wood', ...o, tags: ['gulch', 'track piece', ...(o.tags || [])], extraDef: { franchise: 'gulch', tier: 1, w4: true, kartPiece: true, ...(o.extraDef || {}) } });

// hazard host: ribbon entity with a beat
class GulchRib extends Mech {
  constructor(part, ctx) { super(part, ctx); this.kartPiece = true; this.alwaysActive = true; this.deco = this.object3D.getObjectByName('gkDeco')?.userData?.refs || {}; this.period = Math.max(0.6, num(part, 'period', 3)); this.phase = num(part, 'phase', 0); this._hurtT = 0; }
  get cycle() { const t = (this.ctx.time ?? this.t) / this.period + this.phase; return t - Math.floor(t); }
  step(dt) { this._hurtT -= dt; this.anim?.(dt, this.cycle); const p = this.playerLocal(); if (p && this._hurtT <= 0 && this.footHit?.(p, this.cycle)) { this._hurtT = 1.2; try { this.player?.hurt?.(1, { from: this.world(p.x, p.y, p.z - 1) }); } catch (e) { /* */ } } }
}
const RHYTHM = { period: N('Period (s)', 3, 0.8, 12, 0.1, 'Length of one cycle'), phase: N('Phase', 0, 0, 1, 0.05, 'Offset in the cycle (0-1)') };

// 1. Trestle Run: a timber trestle bridge with a gentle crest over a drop
const trestle = kp({ id: 'gulch_kt_trestle_run', fam: 'elevation', label: 'Trestle Run', desc: 'A long timber trestle bridge with a gentle crest: no walls on one side and a long drop below. Hold the racing line.',
  props: { length: N('Length', 36, 12, 80, 1, 'Length (m)'), height: N('Crest', 1.5, 0, 6, 0.1, 'Height of the hump (m)'), drop: N('Leg depth', 9, 2, 30, 0.5, 'How far the trestle legs reach down (m)') },
  edgeL: 'rail', edgeR: 'kerb', ops: (p, O) => [O.line(p.length, { rise: p.height, shape: 'bump' })], tags: ['bridge', 'trestle', 'wood'],
  decorate: (part, kit, geom) => { const g = kit.group(); g.name = 'gkDeco'; const D = num(part, 'drop', 9); const n = Math.max(2, Math.round(num(part, 'length', 36) / 5));
    for (let i = 0; i <= n; i++) { const k = segAt(geom, i / n); if (!k) continue; const W = k.w / 2 + 0.2;
      for (const sx of [-1, 1]) { const leg = timber(kit, D + k.p[1]); put(leg, k, sx * W, -D); leg.rotation.z = sx * 0.08; g.add(leg); }
      const cross = kit.box(k.w + 0.8, 0.3, 0.3, C.wood); put(cross, k, 0, -D * 0.45); g.add(cross); const cap = kit.box(k.w + 1, 0.35, 0.4, C.woodDark); put(cap, k, 0, -0.6); g.add(cap); }
    return g; } });

// 2. Canyon Hairpin: a 180 degree banked U-turn between red rock spires
const hairpin = kp({ id: 'gulch_kt_canyon_hairpin', fam: 'banks', label: 'Canyon Hairpin', theme: 'sand', desc: 'A red-rock U-turn hemmed in by hoodoo spires, lightly banked: brake late, drift hard and fire a mini-turbo out of it.',
  props: { dir: { type: 'select', label: 'Turns', options: ['left', 'right'], default: 'left', tip: 'Which way the hairpin bends' }, radius: N('Radius', 16, 8, 40, 0.5, 'Radius (m)'), bank: N('Bank', 12, 0, 30, 1, 'Banking (deg)') },
  edgeL: 'wall', edgeR: 'wall', ops: (p, O) => { const s = p.dir === 'right' ? -1 : 1; return [O.turn(s * 180, p.radius, { bank: s * p.bank })]; }, tags: ['canyon', 'hairpin', 'rock'],
  decorate: (part, kit, geom) => { const g = kit.group(); g.name = 'gkDeco';
    for (const [f, side, h] of [[0.15, 1, 3], [0.5, 1, 4.2], [0.85, 1, 3.4], [0.3, -1, 2.6], [0.7, -1, 3]]) { const k = segAt(geom, f); if (!k) continue; const r = rockSpire(kit, h, side > 0 ? C.rust : C.rustDark); put(r, k, side * (k.w / 2 + 3.2), -0.5); g.add(r); }
    const c = segAt(geom, 0.5); if (c) { const sign = kit.group(); const post = kit.box(0.2, 2.4, 0.2, C.wood); post.position.y = 1.2; sign.add(post); const bd = kit.box(1.8, 0.7, 0.1, C.woodLight); bd.position.y = 2.2; sign.add(bd); const ar = kit.cone(0.3, 0.5, C.red, 3); ar.rotation.z = -Math.PI / 2; ar.position.set(0, 2.2, 0.08); sign.add(ar); put(sign, c, -(c.w / 2 + 1.2), 0, Math.PI); g.add(sign); }
    return g; } });

// 3. Mine Tunnel: timbered tunnel through the mesa with swinging lanterns, a slight descent
const tunnel = kp({ id: 'gulch_kt_mine_tunnel', fam: 'scenery', label: 'Mine Tunnel', theme: 'stone', surface: 'cobble', width: 10, edgeL: 'wall', edgeR: 'wall', desc: 'A timber-shored mine tunnel bored through the mesa, lit by lanterns, dipping slightly: the dark hides the apex.',
  props: { length: N('Length', 28, 10, 80, 1, 'Length (m)'), rise: N('Rise', -2, -8, 8, 0.25, 'Height gained (m)') },
  geom: (p, O) => ({ segs: [{ ops: [O.line(p.length, { rise: p.rise })] }], extras: [{ kind: 'tunnel' }] }), tags: ['tunnel', 'mine', 'cave'],
  decorate: (part, kit, geom) => { const g = kit.group(); g.name = 'gkDeco'; const n = Math.max(2, Math.round(num(part, 'length', 28) / 6));
    for (let i = 0; i <= n; i++) { const k = segAt(geom, i / n); if (!k) continue; const W = k.w / 2 + 0.3;
      for (const sx of [-1, 1]) { const post = timber(kit, 4.2); put(post, k, sx * W, 0); g.add(post); } const beam = kit.box(k.w + 1, 0.4, 0.4, C.woodDark); put(beam, k, 0, 3.9); g.add(beam);
      if (i % 2 === 0 && i < n) { const l = bulb(kit, 0.18, C.glow); put(l, k, 0, 3.4); g.add(l); } }
    const mouth = segAt(geom, 0); if (mouth) { const sign = kit.box(4, 0.8, 0.2, C.woodLight); put(sign, mouth, 0, 5.1); g.add(sign); }
    return g; } });

// 4. Rail Crossing: an ore cart rattles across the road on a beat (crossbuck lamps flash first)
class RailCrossing extends GulchRib {
  cartX(q) { const W = num(this.part, 'width', 14) / 2 + 5; return q < 0.6 ? W + 2 : W - ((q - 0.6) / 0.4) * 2 * W; }
  anim(dt, q) { const c = this.deco.cart; if (c) c.position.x = this.cartX(q); const warn = q > 0.4; (this.deco.lamps || []).forEach((m, i) => { m.visible = warn && ((Math.floor((this.ctx.time ?? this.t) * 4) + i) % 2 === 0); });
    if (q > 0.6 && !this._rang) { this._rang = 1; this.sfx('clank', { pitch: 0.8 }); } if (q < 0.6) this._rang = 0; }
  hitAt(l, q, r) { const z = num(this.part, 'length', 16) / 2; return q > 0.6 && Math.abs(l.x - this.cartX(q)) < r + 1.2 && Math.abs(l.z - z) < r && l.y < 3; }
  kartHit(l) { return this.hitAt(l, this.cycle, 1.6) ? 'tumble' : null; }
  footHit(p, q) { return this.hitAt(p, q, 1.0); }
}
const crossing = kp({ id: 'gulch_kt_rail_crossing', fam: 'hazards', label: 'Rail Crossing', surface: 'cobble', desc: 'A level crossing: the crossbuck lamps flash, then an ore cart rattles across the road. Time it or tumble.',
  props: { length: N('Length', 16, 10, 40, 1, 'Length (m)'), ...RHYTHM }, ops: (p, O) => [O.line(p.length)], tags: ['rail', 'crossing', 'hazards', 'minecart'], extraDef: { hazard: 'gulch_rail_crossing' },
  create: (part, ctx) => new RailCrossing(part, ctx),
  decorColliders: (part,g)=>{
    const out=[];
    const k=segAt(g,0.5),width=k.w+14;
    for(const sx of [-1,1]) {
      const rail=place(k.p,k.l,0,0.02);
      rail[2]+=sx*0.7;
      const p=place(k.p,k.l,sx*(k.w/2+1));
      p[2]-=sx*1.6;
      out.push(beam(width,0.15,0.12,rail,k.yaw),cyl(0.08,3.4,p));
      const board=[p[0],p[1]+3,p[2]];
      out.push(beam(1.4,0.35,0.06,board,k.yaw));

    }
    for(let x=-width/2;x<=width/2;x+=1.2)out.push(beam(0.3,0.08,2,place(k.p,k.l,x),k.yaw));
    return out;
  },
  decorate: (part, kit, geom) => { const g = kit.group(); g.name = 'gkDeco'; const k = segAt(geom, 0.5); if (!k) return g; const W = k.w / 2 + 7; const lamps = [];
    for (const sx of [-1, 1]) { const r = kit.box(2 * W, 0.15, 0.12, C.steel); put(r, k, 0, 0.02); r.position.z += sx * 0.7; g.add(r); }
    for (let x = -W; x <= W; x += 1.2) { const tie = kit.box(0.3, 0.08, 2, C.woodDark); put(tie, k, x, 0); g.add(tie); }
    for (const sx of [-1, 1]) { const cb = kit.group(); const post = kit.cyl(0.08, 0.08, 3.4, C.cream, 8); cb.add(post); for (const a of [0.6, -0.6]) { const x = kit.box(1.6, 0.22, 0.06, C.cream); x.position.y = 3; x.rotation.z = a; cb.add(x); }
      for (const lx of [-0.35, 0.35]) { const m = bulb(kit, 0.14, C.red); m.position.set(lx, 2.3, 0.1); cb.add(m); lamps.push(m); } put(cb, k, sx * (k.w / 2 + 1), 0, sx < 0 ? 0 : Math.PI); cb.position.z += sx * -1.6; g.add(cb); }
    const cart = kit.group(); const body = kit.roundedBox(2.2, 1.2, 1.6, 0.12, C.iron); body.position.y = 0.45; cart.add(body); const ore = kit.blob(0.8, C.gold, undefined, 1.2, 0.5, 0.9); ore.position.y = 1.6; cart.add(ore);
    for (const x of [-0.7, 0.7]) for (const z of [-0.8, 0.8]) { const w = wagonWheel(kit, 0.32, 0.1, C.iron, C.brass); w.position.set(x, 0.32, z); cart.add(w); }
    const kc = segAt(geom, 0.5); const holder = kit.group(); put(holder, kc, 0, 0.1); holder.add(cart); g.add(holder);
    g.userData.refs = { cart, lamps }; return g; } });

// 5. Mesa Hop: kick ramp off one mesa, a real gap, landing on the next
const mesaHop = kp({ id: 'gulch_kt_mesa_hop', fam: 'jumps', label: 'Mesa Hop', theme: 'sand', desc: 'Kick off the edge of one mesa, sail over a real canyon gap and land on the next. Trick in the air for a boost on landing.',
  props: { gap: N('Gap', 9, 4, 18, 0.5, 'Length of the gap (m)'), height: N('Lip height', 2, 1, 4, 0.1, 'Height of the take-off (m)') },
  geom: (p, O) => ({ segs: [{ ops: [O.line(6), O.line(9, { rise: p.height, shape: 'kick', lip: 'trick' })], openEnd: false }, { ops: [O.line(10, { rise: -(p.height * 0.55) }), O.line(4)], start: { p: [0, O.DECK_Y + p.height * 0.55, 15 + p.gap] }, openStart: false }] }),
  tags: ['jump', 'mesa', 'gap', 'trick'],
  decorate: (part, kit, geom) => { const g = kit.group(); g.name = 'gkDeco'; const gap = num(part, 'gap', 9);
    for (const [si, f] of [[0, 0.95], [1, 0.05]]) { const k = segAt(geom, f, si); if (!k) continue; const cliff = kit.box(k.w + 4, 10, 2.5, si ? C.rustDark : C.rust); put(cliff, k, 0, -10.2); g.add(cliff); }
    const mid = segAt(geom, 1, 0); if (mid) { const pole = kit.group(); for (const sx of [-1, 1]) { const f = kit.box(0.8, 0.5, 0.05, sx < 0 ? C.red : C.brass); f.position.set(0.4, 2.2, 0); const p = kit.cyl(0.05, 0.05, 2.5, C.woodDark, 6); p.position.y = 1.25; const q = kit.group(); q.add(p); q.add(f); put(q, mid, sx * (mid.w / 2 + 0.6), 0); g.add(q); } void gap; }
    return g; } });

// 6. Boardwalk Bank: banked plank-deck 90 with hitching rails and barrels
const boardwalk = kp({ id: 'gulch_kt_boardwalk_bank', fam: 'banks', label: 'Boardwalk Bank', surface: 'cobble', desc: 'A banked 90 degree turn on rumbling boardwalk planks, lined with barrels and a hitching rail: carry speed high on the outside.',
  props: { dir: { type: 'select', label: 'Turns', options: ['left', 'right'], default: 'left', tip: 'Which way it bends' }, radius: N('Radius', 24, 10, 60, 0.5, 'Radius (m)'), bank: N('Bank', 22, 0, 45, 1, 'Banking (deg)') },
  edgeL: 'rail', edgeR: 'rail', ops: (p, O) => { const s = p.dir === 'right' ? -1 : 1; return [O.turn(s * 90, p.radius, { bank: s * p.bank })]; }, tags: ['boardwalk', 'bank', 'planks'],
  decorate: (part, kit, geom) => { const g = kit.group(); g.name = 'gkDeco'; const s = part.props?.dir === 'right' ? -1 : 1;
    for (const f of [0.1, 0.35, 0.6, 0.85]) { const k = segAt(geom, f); if (!k) continue; const b = barrel(kit, 0.45, 1.1); put(b, k, -s * (k.w / 2 + 1.6), -0.3); g.add(b); const pl = plank(kit, 0.2, 1.2, 0.2, C.woodDark); put(pl, k, s * (k.w / 2 + 1.4), -0.2); g.add(pl); }
    return g; } });

// 7. Steam Strip: a boost strip down the middle between hissing vents
class SteamStrip extends GulchRib {
  anim() { if ((this.ctx.time ?? this.t) - (this._pt || 0) > 0.5) { this._pt = this.ctx.time ?? this.t; for (const v of this.deco.vents || []) { try { const w = v.getWorldPosition(v.position.clone()); this.ctx.particles?.burst?.('steam', w, { count: 2 }); } catch (e) { /* */ } } } }
}
const steamStrip = kp({ id: 'gulch_kt_steam_strip', fam: 'pads', label: 'Steam Strip', theme: 'metal', desc: 'A riveted iron straight with a boost strip down the middle, fed by hissing steam vents along both kerbs. Stay on the strip.',
  props: { length: N('Length', 24, 10, 60, 1, 'Length (m)') }, ops: (p, O) => [O.line(4), O.line(Math.max(4, p.length - 8), { surf: 'strip' }), O.line(4)], tags: ['boost', 'steam', 'strip'],
  create: (part, ctx) => new SteamStrip(part, ctx),
  decorColliders: (part,g)=>{
    const out=[];
    for(const f of [0.25,0.5,0.75]){
      const k=segAt(g,f);
      for(const sx of [-1,1]){
        const lat=sx*(k.w/2+1);
        out.push(cyl(0.27,1.4,place(k.p,k.l,lat,-0.2)),cyl(0.36,0.168,place(k.p,k.l,lat,1.2)));
      }
    }
    return out;
  },
  decorate: (part, kit, geom) => { const g = kit.group(); g.name = 'gkDeco'; const vents = [];
    for (const f of [0.25, 0.5, 0.75]) { const k = segAt(geom, f); if (!k) continue; for (const sx of [-1, 1]) { const v = stack(kit, 0.25, 1.4, C.iron, C.brass); put(v, k, sx * (k.w / 2 + 1), -0.2); g.add(v); vents.push(v); } }
    g.userData.refs = { vents }; return g; } });

// 8. Piston Pass: three stamp-mill pistons punch up through the road in turn (the next one's gauge glows)
class PistonPass extends GulchRib {
  slot(q) { return Math.floor(q * 3) % 3; }
  up(i, q) { if (this.slot(q) !== i) return 0; const f = (q * 3) % 1; return f < 0.5 ? 0 : f < 0.6 ? (f - 0.5) / 0.1 : f < 0.85 ? 1 : (1 - f) / 0.15; }
  spot(i) { const L = num(this.part, 'length', 22), W = num(this.part, 'width', 14); return { x: [-1, 1, 0][i] * W / 4, z: L * (0.3 + i * 0.2) }; }
  anim(dt, q) { (this.deco.pistons || []).forEach((p, i) => { p.position.y = (this.deco.base?.[i] ?? 0) - 1.6 + this.up(i, q) * 2.2; }); (this.deco.gauges || []).forEach((m, i) => { m.visible = this.slot(q) === i; }); }
  hitAt(l, q, r) { for (let i = 0; i < 3; i++) { if (this.up(i, q) < 0.6) continue; const s = this.spot(i); if (Math.abs(l.x - s.x) < r && Math.abs(l.z - s.z) < r && l.y < 3) return true; } return false; }
  kartHit(l) { return this.hitAt(l, this.cycle, 2.2) ? 'spin' : null; }
  footHit(p, q) { return this.hitAt(p, q, 1.4); }
}
const pistonPass = kp({ id: 'gulch_kt_piston_pass', fam: 'hazards', label: 'Piston Pass', theme: 'metal', desc: 'Three stamp-mill pistons punch up through the road one after another; the glowing gauge marks the next one. Weave through or spin out.',
  props: { length: N('Length', 22, 14, 40, 1, 'Length (m)'), ...RHYTHM }, ops: (p, O) => [O.line(p.length)], tags: ['piston', 'stamp', 'hazards'], extraDef: { hazard: 'gulch_pistons' },
  create: (part, ctx) => new PistonPass(part, ctx),
  decorColliders: (part,g)=>{
    const out=[];
    for(let i=0;i<3;i++){
      const k=segAt(g,0.3+i*0.2),x=[-1,1,0][i]*k.w/4;
      out.push(cyl(1.5,0.06,place(k.p,k.l,x,0.01)));
      for(const dx of [-1.8,1.8]) out.push(beam(0.3,3.4,0.3,place(k.p,k.l,x+dx),k.yaw));
      out.push(beam(3.9,0.3,0.3,place(k.p,k.l,x,3.4),k.yaw));
    }
    return out;
  },
  decorate: (part, kit, geom) => { const g = kit.group(); g.name = 'gkDeco'; const L = num(part, 'length', 22); const pistons = [], gauges = [], base = [], moving=kit.group(); g.add(moving);
    for (let i = 0; i < 3; i++) { const f = 0.3 + i * 0.2; const k = segAt(geom, f); if (!k) continue; const W = k.w; const x = [-1, 1, 0][i] * W / 4;
      const plate = kit.cyl(1.5, 1.5, 0.06, C.brassDark, 16); put(plate, k, x, 0.01); g.add(plate);
      const head = kit.group(); const shaft = kit.cyl(1.3, 1.3, 1.6, C.steel, 16); head.add(shaft); const cap = kit.cyl(1.4, 1.4, 0.2, C.brass, 16); cap.position.y = 1.6; head.add(cap); put(head, k, x, -1.6); moving.add(head); pistons.push(head); base.push(k.p[1]);
      const gz = bulb(kit, 0.25, C.glow); put(gz, k, x, 3.2); g.add(gz); gauges.push(gz);
      const frame = kit.box(0.3, 3.4, 0.3, C.iron); put(frame, k, x + 1.8, 0); g.add(frame); const top = kit.box(3.9, 0.3, 0.3, C.iron); put(top, k, x, 3.4); g.add(top); const frame2 = kit.box(0.3, 3.4, 0.3, C.iron); put(frame2, k, x - 1.8, 0); g.add(frame2); }
    void L; g.userData.refs = { pistons, gauges, base, moving }; return g; } });

// Station grid: start / finish straight under the Brasswater depot sign
const grid = kp({ id: 'gulch_kt_depot_grid', fam: 'basics', label: 'Depot Start Grid', width: 14, desc: 'The start / finish straight in front of Brasswater depot: grid slots, a water tower and the chequered depot banner.',
  props: { gridSlots: N('Grid slots', 8, 2, 12, 1, 'Starting boxes'), length: N('Length', 34, 16, 80, 1, 'Length (m)') },
  geom: (p, O) => ({ segs: [{ ops: [O.line(p.length, { tags: { grid: 1 } })] }], extras: [{ kind: 'grid', slots: p.gridSlots, stagger: 3, s: p.length - 4 }] }), tags: ['start', 'finish', 'grid', 'depot'],
  decorColliders: (part,g)=>{
    const out=[];
    const k=segAt(g,0.82);
    for(const sx of [-1,1]) out.push(beam(0.35,7,0.35,place(k.p,k.l,sx*(k.w/2+0.6)),k.yaw));
    out.push(beam(k.w+1.4,1.2,0.2,place(k.p,k.l,0,6.2),k.yaw));
    return out;
  },
  decorate: (part, kit, geom) => { const g = kit.group(); g.name = 'gkDeco'; const k = segAt(geom, 0.82); if (!k) return g; const W = k.w;
    for (const sx of [-1, 1]) { const t = timber(kit, 7, C.wood); put(t, k, sx * (W / 2 + 0.6), 0); g.add(t); }
    const ban = kit.box(W + 1.4, 1.2, 0.2, C.rust); put(ban, k, 0, 6.2); g.add(ban); for (let i = 0; i < Math.floor(W); i++) { const c = kit.box(0.5, 0.5, 0.22, i % 2 ? C.cream : C.black); put(c, k, -W / 2 + 0.5 + i, 6.55); g.add(c); }
    return g; } });

export const KART_PIECES = [trestle, hairpin, tunnel, crossing, mesaHop, boardwalk, steamStrip, pistonPass, grid].filter(Boolean);

// ================================================================== full track: Brasswater Canyon Run
// depot grid -> trestle over the dry wash -> canyon hairpin -> rail crossing -> mine tunnel -> mesa hop -> boardwalk bank ->
// steam strip -> piston pass -> sweep home. The loop is closed by closeChain.
export function brasswaterCanyonRun() {
  const R = { surface: 'tarmac', theme: 'sand' };
  const list = [
    ['gulch_kt_depot_grid', { ...R, length: 34, gridSlots: 8, edgeL: 'rail', edgeR: 'rail' }], ['kt_curve_90_wide', { ...R, radius: 30, bank: 6 }],
    ['gulch_kt_trestle_run', { theme: 'wood', length: 36, height: 1.5 }], ['kt_curve_90', { ...R, radius: 24 }], ['gulch_kt_rail_crossing', { length: 16, period: 4 }],
    ['gulch_kt_canyon_hairpin', { radius: 16, bank: 12 }], ['gulch_kt_mine_tunnel', { length: 28, rise: -2 }], ['gulch_kt_mesa_hop', { gap: 8, height: 2 }],
    ['gulch_kt_boardwalk_bank', { radius: 24, bank: 20 }], ['gulch_kt_steam_strip', { length: 24 }], ['kt_curve_90_wide', { ...R, radius: 30, bank: 6 }], ['gulch_kt_piston_pass', { length: 22, period: 3 }], ['kt_straight', { ...R, length: 20 }],
  ];
  const { parts, lastOut } = layChain(list, { pos: [0, 4, 0], yaw: 0 }, 'bw');
  const close = closeChain(parts, lastOut, 'bw_close'); if (close) { close.props = { ...close.props, ...R }; parts.push(close); }
  const out = [...parts]; let n = 0;
  const add = (type, pos, o = {}) => { out.push({ id: 'bwx' + ++n, type, pos: pos.map(r3), rot: 0, yaw: r3(o.yaw || 0), scale: o.scale || [1, 1, 1], props: o.props || {} }); };
  const on = (idx, f, lat = 0, seg = 0) => { const p = parts[idx]; const s = pieceGeom(p)?.segs?.[seg]; if (!s) return null; const i = Math.round(f * (s.n - 1)); const q = [s.P[i][0] + s.L[i][0] * lat, s.P[i][1] + s.L[i][1] * lat, s.P[i][2] + s.L[i][2] * lat]; const t = dirToWorld(p, s.T[i]); return { pos: localToWorld(p, q), yaw: (Math.atan2(t[0], t[2]) * 180) / Math.PI }; };
  const gk = on(0, 0.88); if (gk) add('kart_race_controller', gk.pos, { yaw: gk.yaw, props: { trackName: 'Brasswater Canyon Run', laps: 3, racers: 8, width: 16, rival: 'closer' } });
  for (const [i, f] of [[2, 0.3], [9, 0.9]]) { const q = on(i, f, 0); if (q) add('kart_item_row', [q.pos[0], q.pos[1] + 0.6, q.pos[2]], { yaw: q.yaw + 90, props: { count: 4, spacing: 2.6 } }); }
  { const q = on(12, 0.5, 0); if (q) add('kart_coin_line', [q.pos[0], q.pos[1] + 0.6, q.pos[2]], { yaw: q.yaw, props: { count: 5, shape: 'zigzag' } }); }
  // scenery: red desert floor below, hoodoos, cactus, the depot by the grid
  let mn = [Infinity, Infinity], mx = [-Infinity, -Infinity];
  for (const p of parts) for (const s of pieceGeom(p)?.segs || []) for (let i = 0; i < s.n; i += 4) { const w = localToWorld(p, s.P[i]); mn = [Math.min(mn[0], w[0]), Math.min(mn[1], w[2])]; mx = [Math.max(mx[0], w[0]), Math.max(mx[1], w[2])]; }
  const cx = (mn[0] + mx[0]) / 2, cz = (mn[1] + mx[1]) / 2, sx = mx[0] - mn[0] + 80, sz = mx[1] - mn[1] + 80;
  add('gulch_desert_floor', [cx, -6, cz], { scale: [r3(sx / 8), 1, r3(sz / 8)] });
  let seed = 11; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 22; i++) { const x = mn[0] - 30 + rnd() * (sx - 20), z = mn[1] - 30 + rnd() * (sz - 20); let near = false; for (const p of parts) { if (Math.hypot(p.pos[0] - x, p.pos[2] - z) < 24) { near = true; break; } } if (!near) add(rnd() < 0.5 ? 'gulch_hoodoo' : 'gulch_cactus', [x, -5, z], { scale: [1.3, 1.3, 1.3] }); }
  { const k = on(0, 0.4, -16); if (k) { add('gulch_station_platform', [k.pos[0], k.pos[1] - DECK_Y, k.pos[2]], { yaw: k.yaw + 90 }); add('kart_grandstand', [k.pos[0] + 4, k.pos[1] - DECK_Y, k.pos[2] - 8], { yaw: k.yaw + 90, props: { length: 18 } }); add('gulch_water_tank_spout', [k.pos[0] - 6, k.pos[1] - DECK_Y, k.pos[2] + 6], { yaw: k.yaw }); } }
  { const k = on(0, 0.3, 0); if (k) add('start', [k.pos[0], k.pos[1] + 0.5, k.pos[2]], { yaw: k.yaw }); }
  return {
    version: 1, name: 'Brasswater Gulch: Canyon Run', franchise: 'gulch',
    settings: { sky: 'sunset', killY: -30, timeLimit: 0, gravity: 1, kits: { kart: true }, objectives: [{ type: 'race', label: 'Finish the Brasswater Canyon Run in the top 3' }], objectiveMode: 'all' },
    ext: { v: 3, kart: { track: { name: 'Brasswater Canyon Run' } } }, parts: out,
  };
}
