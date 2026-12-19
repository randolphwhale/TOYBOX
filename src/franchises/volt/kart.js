import { beam, place } from '../../collision/trackSolids.js';
// volt Wave 4 racing layer (docs/V3_WAVE4.md): three rides (defineVehicle), eight REAL ribbon track pieces (registerTrackPiece:
// the road comes with its machine) and the full track "Rush Hour Ring".
//   Rides: Neon Drifter (kart), Grid Glider (hover / mag-lev: the volt class-unique ride, it sticks to metal roads),
//          Courier Van (buggy van: sweeps traffic cones aside).
//   Pieces: Skyway (elevated highway on pylons), Neon Tunnel (rings that light up in a chasing wave), Parking Spiral (a helix down a
//           car park), Rooftop Gap (a real jump between two roofs), Billboard Bank (a banked turn wrapped round a giant ad screen),
//           Laser Toll (a beam wall across the road with one open lane that hops lanes on the beat: spin), Beat Strip (boost strip
//           whose chevrons pulse to the music), Rush Hour Lane (holo traffic cruises in your lane: weave or spin).
// Hazard pieces set def.hazard and answer kartHit(local, kart) in the piece's frame; their timing is a pure function of ctx.time.
import { defineVehicle } from '../../systems/vehicles/index.js';
import { BUILDERS } from '../../systems/vehicles/models.js';
import { registerTrackPiece, layChain, closeChain, pieceGeom, localToWorld, dirToWorld, DECK_Y } from '../../parts/kit_kart_track.js';
import { Mech } from '../../parts/mech_util.js';
import { levelBpm } from '../../systems/behaviors.js';
import { C, glowM, texPlane, adTex, windowTex } from './models.js';

const r3 = (v) => Math.round(v * 1000) / 1000;
const N = (label, d, min, max, step, tip) => ({ type: 'number', label, default: d, min, max, step, tip });
const num = (part, k, d) => { const v = +part?.props?.[k]; return Number.isFinite(v) ? v : d; };

// ================================================================== rides
const drifterRec = { id: 'volt_vh_neon_drifter', label: 'Neon Drifter', class: 'kart', franchise: 'volt', model: { style: 'pennant', c: C.dark, a: C.magenta, d: C.asphalt },
  stats: { top: 21, acc: 3.3, turn: 2.1, mass: 3, hull: 4 }, traits: ['blaze'], tier: 1, tags: ['volt', 'kart', 'neon', 'racer'],
  description: 'Neon Drifter: a low black street kart with magenta underglow and a cyan spoiler. Mini-turbos charge faster. Hop and hold Jump while steering to drift. Press {action} next to it to get in' };
export const neonDrifter = defineVehicle({ ...drifterRec, buildMesh: (kit, part) => {
  const o = BUILDERS.kart(kit, drifterRec.model, part, drifterRec);
  const under = kit.box(1.5, 0.04, 2.0, C.magenta); under.material = glowM(kit, 'magenta', 1.4); under.position.set(0, 0.12, 0); o.add(under);
  const sp = kit.box(1.4, 0.08, 0.35, C.cyan); sp.material = glowM(kit, 'cyan'); sp.position.set(0, 1.0, -0.95); o.add(sp);
  for (const sx of [-1, 1]) { const st = kit.box(0.06, 0.35, 0.06, C.dark); st.position.set(sx * 0.5, 0.68, -0.95); o.add(st); }
  return o; } });
const gliderRec = { id: 'volt_vh_grid_glider', label: 'Grid Glider', class: 'hover', franchise: 'volt', model: { style: 'maglev', c: C.cyan, a: C.violet },
  stats: { top: 19, acc: 3.6, turn: 2.4, mass: 2, hull: 3 }, traits: ['maglev'], tier: 2, tags: ['volt', 'hover', 'maglev', 'board', 'grid'],
  description: 'Grid Glider: a mag-lev sled that clamps to metal roads, rails and skyways, even upside down. Floats over puddles and tar. Press {action} next to it to hop on' };
export const gridGlider = defineVehicle({ ...gliderRec, buildMesh: (kit, part) => {
  const o = BUILDERS.hover(kit, gliderRec.model, part, gliderRec);
  for (const sx of [-1, 1]) { const fin = kit.box(0.05, 0.3, 0.9, C.violet); fin.material = glowM(kit, 'violet'); fin.position.set(sx * 0.55, 0.25, -0.4); o.add(fin); }
  return o; } });
const vanRec = { id: 'volt_vh_courier_van', label: 'Courier Van', class: 'buggy', franchise: 'volt', model: { style: 'van', c: C.acid, a: C.dark, t: C.cyan },
  stats: { top: 16, acc: 2.6, turn: 1.5, mass: 7, hull: 9 }, traits: ['sweeper'], tier: 1, tags: ['volt', 'van', 'delivery', 'truck', 'courier'],
  description: 'Courier Van: the acid-yellow Bolt Express delivery van. Heavy: it sweeps cones, crates and props out of the road. Press {action} next to it to climb in' };
export const courierVan = defineVehicle({ ...vanRec, buildMesh: (kit, part) => {
  const o = BUILDERS.buggy(kit, vanRec.model, part, vanRec);
  const bar = kit.box(1.4, 0.12, 0.16, C.cyan); bar.material = glowM(kit, 'cyan'); bar.position.set(0, 2.05, 0.6); o.add(bar);
  return o; } });
export const RIDES2 = [neonDrifter, gridGlider, courierVan].filter(Boolean);

// ================================================================== track pieces
const segAt = (geom, f, si = 0) => { const s = geom?.segs?.[si]; if (!s) return null; const i = Math.max(0, Math.min(s.n - 1, Math.round(f * (s.n - 1)))); return { p: s.P[i], t: s.T[i], l: s.L[i], w: s.W?.[i] ?? 12, yaw: Math.atan2(s.T[i][0], s.T[i][2]) }; };
const put = (o, k, lat = 0, dy = 0, dyaw = 0) => { o.position.set(k.p[0] + k.l[0] * lat, k.p[1] + k.l[1] * lat + dy, k.p[2] + k.l[2] * lat); o.rotation.y = k.yaw + dyaw; return o; };
const glow = (kit, w, h, d, c, k = 1) => { const m = kit.box(w, h, d, C[c] ?? C.magenta); m.material = glowM(kit, c, k); m.castShadow = false; return m; };
const pylon = (kit, h) => { const g = kit.group(); const p = kit.box(1.2, h, 1.2, C.mid); g.add(p); const s = glow(kit, 1.24, 0.12, 1.24, 'cyan'); s.position.y = h * 0.7; g.add(s); return g; };
const kp = (o) => registerTrackPiece({ franchise: 'volt', theme: 'neon', ...o, tags: ['volt', 'neon', 'track piece', ...(o.tags || [])], extraDef: { franchise: 'volt', tier: 1, w4: true, kartPiece: true, ...(o.extraDef || {}) } });

// hazard / animated host: ribbon entity locked to the level's beat (ctx.time * bpm, so the timing is learnable)
class VoltRib extends Mech {
  constructor(part, ctx) { super(part, ctx); this.kartPiece = true; this.alwaysActive = true; this.deco = this.object3D.getObjectByName('vkDeco')?.userData?.refs || {}; this._hurtT = 0; }
  get beats() { return ((this.ctx.time ?? this.t) * levelBpm(this.ctx)) / 60 + num(this.part, 'offset', 0); }
  step(dt) { this._hurtT -= dt; const b = this.beats; this.anim?.(dt, b); const p = this.playerLocal(); if (p && this._hurtT <= 0 && this.footHit?.(p, b)) { this._hurtT = 1.2; try { this.player?.hurt?.(1, { from: this.world(p.x, p.y, p.z - 1) }); } catch (e) { /* */ } } }
}
const BEAT = { every: N('Beats per hop', 2, 1, 8, 1, 'How many beats between changes'), offset: N('Beat offset', 0, 0, 8, 0.25, 'Shift the timing (beats)') };

// 1. Skyway: an elevated highway on neon pylons with a gentle crest, open on one side
const skyway = kp({ id: 'volt_kt_skyway', fam: 'elevation', label: 'Skyway', surface: 'tarmac', desc: 'An elevated highway high above the streets on neon pylons, with a gentle crest. One side is open air: hold the racing line.',
  props: { length: N('Length', 40, 12, 90, 1, 'Length (m)'), height: N('Crest', 1.2, 0, 6, 0.1, 'Height of the hump (m)'), drop: N('Pylon depth', 12, 2, 40, 0.5, 'How far the pylons reach down (m)') },
  edgeL: 'rail', edgeR: 'kerb', ops: (p, O) => [O.line(p.length, { rise: p.height, shape: 'bump' })], tags: ['highway', 'bridge', 'elevated'],
  decorate: (part, kit, geom) => { const g = kit.group(); g.name = 'vkDeco'; const D = num(part, 'drop', 12); const n = Math.max(2, Math.round(num(part, 'length', 40) / 8));
    for (let i = 0; i <= n; i++) { const k = segAt(geom, i / n); if (!k) continue; const pl = pylon(kit, D); put(pl, k, 0, -D - 0.4); g.add(pl);
      for (const sx of [-1, 1]) { const lamp = glow(kit, 0.2, 0.2, 0.9, sx > 0 ? 'magenta' : 'cyan'); put(lamp, k, sx * (k.w / 2 + 0.3), 0.4); g.add(lamp); } }
    return g; } });

// 2. Neon Tunnel: glowing rings that light in a chasing wave toward the exit (on the beat)
class NeonTunnel extends VoltRib { anim(dt, b) { const R = this.deco.rings || []; const n = R.length || 1; const head = Math.floor(b * 2) % n; R.forEach((m, i) => { m.visible = ((i - head + n) % n) < 2 || i % 3 === 0; }); } }
const tunnel = kp({ id: 'volt_kt_neon_tunnel', fam: 'scenery', label: 'Neon Tunnel', surface: 'tarmac', width: 11, edgeL: 'wall', edgeR: 'wall', desc: 'An underpass ringed with neon hoops that chase toward the exit on the beat: the light wave shows the rhythm of the track.',
  props: { length: N('Length', 30, 10, 80, 1, 'Length (m)'), rise: N('Rise', -1.5, -8, 8, 0.25, 'Height gained (m)'), colour: { type: 'select', label: 'Neon', options: ['magenta', 'cyan', 'acid', 'violet'], default: 'magenta', tip: 'Ring colour' } },
  geom: (p, O) => ({ segs: [{ ops: [O.line(p.length, { rise: p.rise })] }], extras: [{ kind: 'tunnel' }] }), tags: ['tunnel', 'underpass', 'lights'],
  create: (part, ctx) => new NeonTunnel(part, ctx),
  decorate: (part, kit, geom) => { const g = kit.group(); g.name = 'vkDeco'; const n = Math.max(4, Math.round(num(part, 'length', 30) / 3)); const c = part.props?.colour || 'magenta'; const rings = [];
    for (let i = 0; i <= n; i++) { const k = segAt(geom, i / n); if (!k) continue; const r = kit.group(); const W = k.w / 2 + 0.4;
      for (const sx of [-1, 1]) { const s = glow(kit, 0.18, 4.4, 0.18, c); s.position.set(sx * W, 2.2, 0); r.add(s); } const t = glow(kit, 2 * W + 0.18, 0.18, 0.18, c); t.position.y = 4.4; r.add(t);
      put(r, k, 0, 0); g.add(r); rings.push(r); }
    const mouth = segAt(geom, 0); if (mouth) { const sign = texPlane(kit, 6, 1.2, adTex(2)); put(sign, mouth, 0, 5.4, Math.PI); g.add(sign); }
    g.userData.refs = { rings }; return g; } });

// 3. Parking Spiral: a helix down (or up) a multi-storey car park
const spiral = kp({ id: 'volt_kt_parking_spiral', fam: 'stunt', label: 'Parking Spiral', surface: 'tarmac', theme: 'metal', width: 10, edgeL: 'wall', edgeR: 'rail', desc: 'The spiral ramp of a multi-storey car park: a tight, gently banked turn that winds down (or up) a storey or more. Keep it pinned to the outside wall.',
  props: { dir: { type: 'select', label: 'Turns', options: ['left', 'right'], default: 'left', tip: 'Which way it spirals' }, turns: N('Turns', 1, 0.5, 4, 0.5, 'Full turns'), radius: N('Radius', 13, 8, 30, 0.5, 'Radius (m)'), drop: N('Height change', -8, -30, 30, 0.5, 'Height gained (m), negative goes down') },
  ops: (p, O) => { const sg = p.dir === 'right' ? -1 : 1; return [O.line(2), O.turn(sg * 360 * p.turns, p.radius, { rise: p.drop, bank: sg * 8 }), O.line(2)]; }, tags: ['spiral', 'car park', 'garage', 'ramp'],
  decorate: (part, kit, geom) => { const g = kit.group(); g.name = 'vkDeco';
    for (let i = 0; i <= 8; i++) { const k = segAt(geom, i / 8); if (!k) continue; const col = kit.box(0.6, 4, 0.6, C.light); put(col, k, k.w / 2 + 0.9, -0.3); g.add(col); const lv = glow(kit, 0.6, 0.3, 0.62, i % 2 ? 'acid' : 'cyan'); put(lv, k, k.w / 2 + 0.9, 2.8); g.add(lv); }
    return g; } });

// 4. Rooftop Gap: kick off one roof, fly a real gap over the street, land on the next roof
const roofGap = kp({ id: 'volt_kt_rooftop_gap', fam: 'jumps', label: 'Rooftop Gap', surface: 'tarmac', desc: 'Kick off a rooftop edge, sail across a real gap over the street and land on the next roof. Trick in the air for a landing boost.',
  props: { gap: N('Gap', 9, 4, 18, 0.5, 'Length of the gap (m)'), height: N('Lip height', 2, 1, 4, 0.1, 'Height of the take-off (m)') },
  geom: (p, O) => ({ segs: [{ ops: [O.line(6), O.line(9, { rise: p.height, shape: 'kick', lip: 'trick' })], openEnd: false }, { ops: [O.line(10, { rise: -(p.height * 0.55) }), O.line(4)], start: { p: [0, O.DECK_Y + p.height * 0.55, 15 + p.gap] }, openStart: false }] }),
  tags: ['jump', 'rooftop', 'gap', 'trick'],
  decorate: (part, kit, geom) => { const g = kit.group(); g.name = 'vkDeco';
    for (const [si, f] of [[0, 0.95], [1, 0.05]]) { const k = segAt(geom, f, si); if (!k) continue; const roof = kit.box(k.w + 4, 14, 3, C.asphalt); put(roof, k, 0, -14.3); g.add(roof); const edge = glow(kit, k.w + 4.1, 0.15, 0.15, 'acid'); put(edge, k, 0, -0.35); g.add(edge);
      const win = texPlane(kit, k.w + 3, 12, windowTex()); put(win, k, 0, -13.5, si ? Math.PI : 0); win.position.y += 0; g.add(win); }
    return g; } });

// 5. Billboard Bank: a banked 90 wrapped around a giant ad screen
const billboard = kp({ id: 'volt_kt_billboard_bank', fam: 'banks', label: 'Billboard Bank', surface: 'tarmac', desc: 'A steep banked 90 degree turn wrapped around a three-storey ad screen. Ride high on the outside and the screen lights your line.',
  props: { dir: { type: 'select', label: 'Turns', options: ['left', 'right'], default: 'left', tip: 'Which way it bends' }, radius: N('Radius', 22, 10, 60, 0.5, 'Radius (m)'), bank: N('Bank', 24, 0, 45, 1, 'Banking (deg)') },
  edgeL: 'rail', edgeR: 'wall', ops: (p, O) => { const s = p.dir === 'right' ? -1 : 1; return [O.turn(s * 90, p.radius, { bank: s * p.bank })]; }, tags: ['billboard', 'bank', 'ad'],
  decorate: (part, kit, geom) => { const g = kit.group(); g.name = 'vkDeco'; const s = part.props?.dir === 'right' ? -1 : 1; const k = segAt(geom, 0.5); if (!k) return g;
    const frame = kit.group(); const scr = texPlane(kit, 12, 7, adTex(1)); scr.position.y = 7.5; frame.add(scr); const back = kit.box(12.4, 7.4, 0.4, C.dark); back.position.set(0, 4, -0.25); frame.add(back);
    for (const sx of [-1, 1]) { const leg = kit.box(0.5, 4, 0.5, C.mid); leg.position.set(sx * 5, 0, -0.3); frame.add(leg); }
    put(frame, k, s * (k.w / 2 + 6), -0.5, s > 0 ? -Math.PI / 2 : Math.PI / 2); g.add(frame);
    for (const f of [0.15, 0.4, 0.65, 0.9]) { const q = segAt(geom, f); if (!q) continue; const ch = glow(kit, 0.3, 0.9, 0.08, 'acid'); put(ch, q, -s * (q.w / 2 + 0.4), 0.5); g.add(ch); }
    return g; } });

// 6. Laser Toll: a wall of beams across the road with ONE open lane; the gap hops lanes every N beats (the arrow shows the next)
class LaserToll extends VoltRib {
  lanes() { return Math.max(3, Math.round(num(this.part, 'lanes', 4))); }
  open(b) { const n = this.lanes(); const k = Math.floor(b / Math.max(1, num(this.part, 'every', 2))); return ((k * 7 + 3) % n); }
  laneX(i) { const W = num(this.part, 'width', 14), n = this.lanes(); return -W / 2 + (i + 0.5) * (W / n); }
  anim(dt, b) { const o = this.open(b), nx = this.open(b + Math.max(1, num(this.part, 'every', 2))); (this.deco.beams || []).forEach((m, i) => { m.visible = i !== o; }); (this.deco.arrows || []).forEach((m, i) => { m.visible = i === nx && (b % 1) < 0.5; }); }
  hitAt(l, b, r) { const z = num(this.part, 'length', 16) * 0.55; if (Math.abs(l.z - z) > r || l.y > 3.2) return false; const W = num(this.part, 'width', 14), n = this.lanes(); const i = Math.floor((l.x + W / 2) / (W / n)); return i >= 0 && i < n && i !== this.open(b); }
  kartHit(l) { return this.hitAt(l, this.beats, 0.9) ? 'spin' : null; }
  footHit(p, b) { return this.hitAt(p, b, 0.5); }
}
const laserToll = kp({ id: 'volt_kt_laser_toll', fam: 'hazards', label: 'Laser Toll', desc: 'A toll gantry fires a wall of lasers across the road with one open lane. The gap hops lanes on the beat; a flashing arrow marks where it goes next.',
  props: { length: N('Length', 16, 10, 40, 1, 'Length (m)'), lanes: N('Lanes', 4, 3, 6, 1, 'How many lanes the beams split into'), ...BEAT }, ops: (p, O) => [O.line(p.length)], tags: ['laser', 'toll', 'hazards', 'beat'], extraDef: { hazard: 'volt_laser_toll' },
  create: (part, ctx) => new LaserToll(part, ctx),
  decorColliders: (part, g) => {
    const k = segAt(g, 0.55);
    if (!k) return [];
    const out = [-1, 1].map(s => beam(0.6, 5, 0.6, place(k.p, k.l, s * (k.w / 2 + 0.5)), k.yaw));
    out.push(beam(k.w + 1.6, 0.8, 0.8, place(k.p, k.l, 0, 5), k.yaw));
    return out;
  },
  decorate: (part, kit, geom) => { const g = kit.group(); g.name = 'vkDeco'; const k = segAt(geom, 0.55); if (!k) return g; const W = k.w, n = Math.max(3, Math.round(num(part, 'lanes', 4))); const beams = [], arrows = [];
    for (const sx of [-1, 1]) { const post = kit.box(0.6, 5, 0.6, C.mid); put(post, k, sx * (W / 2 + 0.5), 0); g.add(post); }
    const top = kit.box(W + 1.6, 0.8, 0.8, C.dark); put(top, k, 0, 5); g.add(top); const lbl = texPlane(kit, 4, 0.7, adTex(3)); put(lbl, k, 0, 5.05, Math.PI); lbl.position.y += 0.4; g.add(lbl);
    for (let i = 0; i < n; i++) { const x = -W / 2 + (i + 0.5) * (W / n); const lane = kit.group();
      for (const y of [0.5, 1.2, 1.9, 2.6]) { const bm = glow(kit, W / n - 0.15, 0.07, 0.07, 'red', 1.6); bm.userData.passable = 'timed laser light'; bm.position.y = y; lane.add(bm); }
      put(lane, k, x, 0); g.add(lane); beams.push(lane);
      const ar = kit.cone(0.35, 0.6, C.acid, 3); ar.userData.passable = 'lane indicator'; ar.material = glowM(kit, 'acid'); ar.rotation.x = Math.PI; put(ar, k, x, 4.2); ar.rotation.x = Math.PI; g.add(ar); arrows.push(ar); }
    g.userData.refs = { beams, arrows }; return g; } });

// 7. Beat Strip: a boost strip whose chevrons pulse to the music (hit it on the pulse: the strip is a real boost surface)
class BeatStrip extends VoltRib { anim(dt, b) { const ph = b % 1; (this.deco.chev || []).forEach((m, i) => { const on = ((Math.floor(b * 2) + i) % 4) === 0; m.scale.setScalar(on ? 1.25 : 1); m.visible = on || ph < 0.25 || i % 2 === 0; }); } }
const beatStrip = kp({ id: 'volt_kt_beat_strip', fam: 'pads', label: 'Beat Strip', desc: 'A neon straight with a boost strip down the middle; chevrons on both kerbs pulse forward with the beat so you can see the music.',
  props: { length: N('Length', 26, 10, 60, 1, 'Length (m)') }, ops: (p, O) => [O.line(4), O.line(Math.max(4, p.length - 8), { surf: 'strip' }), O.line(4)], tags: ['boost', 'beat', 'strip', 'music'],
  create: (part, ctx) => new BeatStrip(part, ctx),
  decorate: (part, kit, geom) => { const g = kit.group(); g.name = 'vkDeco'; const chev = []; const n = Math.max(4, Math.round(num(part, 'length', 26) / 3));
    for (let i = 1; i < n; i++) { const k = segAt(geom, i / n); if (!k) continue; for (const sx of [-1, 1]) { const c = kit.cone(0.45, 0.9, C.cyan, 3); c.userData.passable = 'pulsing beat indicator'; c.material = glowM(kit, i % 2 ? 'cyan' : 'magenta'); c.rotation.x = Math.PI / 2; const h = kit.group(); h.add(c); put(h, k, sx * (k.w / 2 + 0.9), 0.4); g.add(h); chev.push(h); } }
    g.userData.refs = { chev }; return g; } });

// 8. Rush Hour Lane: holo-traffic cars cruise down the road in your direction at half speed: weave through them or spin out
class RushHour extends VoltRib {
  carPos(i, b) { const L = num(this.part, 'length', 40), W = num(this.part, 'width', 14), n = 2; const sp = num(this.part, 'traffic', 6) / ((levelBpm(this.ctx) / 60) || 2); const z = (((b * sp + i * L / n) % L) + L) % L; return { x: (i % 2 ? 1 : -1) * W / 4, z }; }
  anim(dt, b) { (this.deco.cars || []).forEach((m, i) => { const q = this.carPos(i, b); m.position.x = q.x; m.position.z = q.z; }); }
  hitAt(l, b, r) { for (let i = 0; i < 2; i++) { const q = this.carPos(i, b); if (Math.abs(l.x - q.x) < 1.1 + r && Math.abs(l.z - q.z) < 2.2 + r && l.y < 2.4) return true; } return false; }
  kartHit(l) { return this.hitAt(l, this.beats, 0.3) ? 'spin' : null; }
  footHit(p, b) { return this.hitAt(p, b, 0.2); }
}
const rushHour = kp({ id: 'volt_kt_rush_hour', fam: 'hazards', label: 'Rush Hour Lane', desc: 'Two holo-taxis cruise down the outside lanes at commuter pace. They never change lanes: thread the middle or slip past, or bump one and spin.',
  props: { length: N('Length', 40, 20, 90, 1, 'Length (m)'), traffic: N('Traffic speed', 6, 2, 14, 0.5, 'How fast the taxis drive (m/s)'), offset: BEAT.offset }, ops: (p, O) => [O.line(p.length)], tags: ['traffic', 'cars', 'hazards', 'taxi'], extraDef: { hazard: 'volt_rush_hour' },
  create: (part, ctx) => new RushHour(part, ctx),
  decorate: (part, kit, geom) => { const g = kit.group(); g.name = 'vkDeco'; const cars = []; const k0 = segAt(geom, 0); if (!k0) return g; const hold = kit.group(); put(hold, k0, 0, 0); g.add(hold);
    for (let i = 0; i < 2; i++) { const car = kit.group(); const body = kit.roundedBox ? kit.roundedBox(2.2, 1.0, 4.2, 0.25, C.acid) : kit.box(2.2, 1.0, 4.2, C.acid); body.material = glowM(kit, i === 1 ? 'cyan' : 'acid', 0.5); body.position.y = 0.5; car.add(body);
      const cab = kit.box(1.8, 0.7, 2, C.dark); cab.position.set(0, 1.0, -0.2); car.add(cab); const sign = glow(kit, 0.9, 0.3, 0.3, 'magenta'); sign.position.set(0, 1.85, -0.2); car.add(sign); hold.add(car); cars.push(car); }
    g.userData.refs = { cars, traffic: hold }; return g; } });

// Start grid: Voltage Plaza straight under the giant countdown screen
const grid = kp({ id: 'volt_kt_plaza_grid', fam: 'basics', label: 'Voltage Plaza Grid', width: 14, surface: 'tarmac', desc: 'The start / finish straight through Voltage Plaza: grid slots, a giant countdown screen and chequered neon.',
  props: { gridSlots: N('Grid slots', 8, 2, 12, 1, 'Starting boxes'), length: N('Length', 34, 16, 80, 1, 'Length (m)') },
  geom: (p, O) => ({ segs: [{ ops: [O.line(p.length, { tags: { grid: 1 } })] }], extras: [{ kind: 'grid', slots: p.gridSlots, stagger: 3, s: p.length - 4 }] }), tags: ['start', 'finish', 'grid', 'plaza'],
  decorColliders: (part,g)=>{
    const out=[];
    const k=segAt(g,0.82);
    for(const sx of [-1,1])out.push(beam(0.7,7,0.7,place(k.p,k.l,sx*(k.w/2+0.6)),k.yaw));
    out.push(beam(k.w+1.6,1.4,0.3,place(k.p,k.l,0,6.2),k.yaw));
    return out;
  },
  decorate: (part, kit, geom) => { const g = kit.group(); g.name = 'vkDeco'; const k = segAt(geom, 0.82); if (!k) return g; const W = k.w;
    for (const sx of [-1, 1]) { const t = kit.box(0.7, 7, 0.7, C.mid); put(t, k, sx * (W / 2 + 0.6), 0); g.add(t); const s = glow(kit, 0.74, 0.2, 0.74, 'magenta'); put(s, k, sx * (W / 2 + 0.6), 6.2); g.add(s); }
    const ban = kit.box(W + 1.6, 1.4, 0.3, C.dark); put(ban, k, 0, 6.2); g.add(ban);
    for (let i = 0; i < Math.floor(W); i++) { const c = glow(kit, 0.5, 0.5, 0.32, i % 2 ? 'cyan' : 'magenta', 0.8); put(c, k, -W / 2 + 0.5 + i, 6.55); g.add(c); }
    return g; } });

export const KART_PIECES = [skyway, tunnel, spiral, roofGap, billboard, laserToll, beatStrip, rushHour, grid].filter(Boolean);

// ================================================================== full track: Rush Hour Ring
// plaza grid -> skyway over the avenue -> laser toll -> neon tunnel -> billboard bank -> rush hour lane -> rooftop gap -> parking spiral
// -> beat strip home. The loop is closed by closeChain.
export function rushHourRing() {
  const R = { surface: 'tarmac', theme: 'neon' };
  const list = [
    ['volt_kt_plaza_grid', { ...R, length: 34, gridSlots: 8, edgeL: 'rail', edgeR: 'rail' }], ['kt_curve_90_wide', { ...R, radius: 30, bank: 6 }],
    ['volt_kt_skyway', { length: 40, height: 1.2 }], ['volt_kt_laser_toll', { length: 16, every: 2 }], ['kt_curve_90', { ...R, radius: 24 }],
    ['volt_kt_neon_tunnel', { length: 30, rise: -1.5 }], ['volt_kt_billboard_bank', { radius: 22, bank: 22 }], ['volt_kt_rush_hour', { length: 40, traffic: 6 }],
    ['volt_kt_rooftop_gap', { gap: 7, height: 2 }], ['volt_kt_parking_spiral', { turns: 0.5, radius: 14, drop: -3 }], ['volt_kt_beat_strip', { length: 26 }], ['kt_curve_90_wide', { ...R, radius: 30, bank: 6 }], ['kt_straight', { ...R, length: 18 }],
  ];
  const { parts, lastOut } = layChain(list, { pos: [0, 6, 0], yaw: 0 }, 'rh');
  const close = closeChain(parts, lastOut, 'rh_close'); if (close) { close.props = { ...close.props, ...R }; parts.push(close); }
  const out = [...parts]; let n = 0;
  const add = (type, pos, o = {}) => { out.push({ id: 'rhx' + ++n, type, pos: pos.map(r3), rot: 0, yaw: r3(o.yaw || 0), scale: o.scale || [1, 1, 1], props: o.props || {} }); };
  const on = (idx, f, lat = 0, seg = 0) => { const p = parts[idx]; const s = pieceGeom(p)?.segs?.[seg]; if (!s) return null; const i = Math.round(f * (s.n - 1)); const q = [s.P[i][0] + s.L[i][0] * lat, s.P[i][1] + s.L[i][1] * lat, s.P[i][2] + s.L[i][2] * lat]; const t = dirToWorld(p, s.T[i]); return { pos: localToWorld(p, q), yaw: (Math.atan2(t[0], t[2]) * 180) / Math.PI }; };
  const gk = on(0, 0.88); if (gk) add('kart_race_controller', gk.pos, { yaw: gk.yaw, props: { trackName: 'Rush Hour Ring', laps: 3, racers: 8, width: 16, rival: 'closer' } });
  for (const [i, f] of [[2, 0.3], [10, 0.5]]) { const q = on(i, f, 0); if (q) add('kart_item_row', [q.pos[0], q.pos[1] + 0.6, q.pos[2]], { yaw: q.yaw + 90, props: { count: 4, spacing: 2.6 } }); }
  { const q = on(12, 0.5, 0); if (q) add('kart_coin_line', [q.pos[0], q.pos[1] + 0.6, q.pos[2]], { yaw: q.yaw, props: { count: 5, shape: 'zigzag' } }); }
  // scenery: a street grid below, towers between the loops, the plaza by the grid
  let mn = [Infinity, Infinity], mx = [-Infinity, -Infinity];
  for (const p of parts) for (const s of pieceGeom(p)?.segs || []) for (let i = 0; i < s.n; i += 4) { const w = localToWorld(p, s.P[i]); mn = [Math.min(mn[0], w[0]), Math.min(mn[1], w[2])]; mx = [Math.max(mx[0], w[0]), Math.max(mx[1], w[2])]; }
  const cx = (mn[0] + mx[0]) / 2, cz = (mn[1] + mx[1]) / 2, sx = mx[0] - mn[0] + 80, sz = mx[1] - mn[1] + 80;
  add('volt_street', [cx, -8, cz], { scale: [r3(sx / 8), 1, r3(sz / 8)] });
  let seed = 23; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 20; i++) { const x = mn[0] - 30 + rnd() * (sx - 20), z = mn[1] - 30 + rnd() * (sz - 20); let near = false; for (const p of parts) { if (Math.hypot(p.pos[0] - x, p.pos[2] - z) < 26) { near = true; break; } } if (!near) add(rnd() < 0.6 ? 'volt_skyscraper' : 'volt_lowrise', [x, -8, z], { props: { neon: ['magenta', 'cyan', 'acid'][i % 3] } }); }
  { const k = on(0, 0.4, -16); if (k) { add('kart_grandstand', [k.pos[0] + 4, k.pos[1] - DECK_Y, k.pos[2] - 8], { yaw: k.yaw + 90, props: { length: 18 } }); add('volt_holo_kiosk', [k.pos[0] - 6, k.pos[1] - DECK_Y, k.pos[2] + 6], { yaw: k.yaw }); add('volt_noodle_stand', [k.pos[0] - 6, k.pos[1] - DECK_Y, k.pos[2] + 14], { yaw: k.yaw }); } }
  { const k = on(0, 0.15, 4); if (k) add('volt_vh_neon_drifter', [k.pos[0], k.pos[1] + 0.3, k.pos[2]], { yaw: k.yaw }); }
  { const k = on(0, 0.3, 0); if (k) add('start', [k.pos[0], k.pos[1] + 0.5, k.pos[2]], { yaw: k.yaw }); }
  return {
    version: 1, name: 'Voltage City: Rush Hour Ring', franchise: 'volt',
    settings: { sky: 'neon', killY: -30, timeLimit: 0, gravity: 1, music: 'volt', bpm: 124, kits: { kart: true }, objectives: [{ type: 'race', label: 'Finish the Rush Hour Ring in the top 3' }], objectiveMode: 'all' },
    ext: { v: 3, kart: { track: { name: 'Rush Hour Ring' } } }, parts: out,
  };
}
