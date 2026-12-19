// meadow Wave 4 kart layer: eight REAL ribbon track pieces (registerTrackPiece) + the full track "Windmill Whirl".
// meadow lives in app.js and the kart track toolkit is a lazy pack, so nothing here imports it: meadowKartPieces(ns) takes the
// loaded kit_kart_track namespace (v4/index.js calls it from onPackLoaded('kart'), or at once in Node where packs are eager).
// The track level is baked from the pieces by dev/qa/w4_meadow_kart_bake.mjs into kart_track.gen.js (plain data).
//   Hay-Bale Chicane    left-right-left flick between stacked hay bales
//   Barn Run            straight through a red barn: doors open at both ends, lanterns inside
//   Windmill Bend       a sweeping 45 degree curve round the big windmill
//   Brook Ford          the road dips through a shallow brook: a muddy splash in the middle (off-road)
//   Molehill Whoops     rollers; moles pop up on a clock in three spots (the glowing molehill is next): a kart on one spins out
//   Hedge Lane          a hedge-walled S-bend: walls both sides, no shortcuts
//   Log Leap            kick off a fallen log ramp over the brook: a real gap
//   Sunflower Hairpin   a lightly banked 180 lined with giant sunflowers
import { box, cyl, poly, surface } from '../../../collision/shapes.js';
import { Mech } from '../../../parts/mech_util.js';
import { MW, flower, hedge, mound, at } from './common.js';

const N = (label, d, min, max, step, tip) => ({ type: 'number', label, default: d, min, max, step, tip });
const num = (part, k, d) => { const v = +part?.props?.[k]; return Number.isFinite(v) ? v : d; };
const DIR = { dir: { type: 'select', label: 'Turns', options: ['left', 'right'], default: 'left', tip: 'Which way it bends' } };
const sg = (p) => (p.dir === 'right' ? -1 : 1);
// sample a segment at fraction f (local position, left vector, width, tangent yaw)
const segAt = (geom, f, si = 0) => { const s = geom?.segs?.[si]; if (!s) return null; const i = Math.max(0, Math.min(s.n - 1, Math.round(f * (s.n - 1)))); return { p: s.P[i], l: s.L[i], w: s.W?.[i] ?? 12, yaw: Math.atan2(s.T[i][0], s.T[i][2]) }; };
const put = (o, k, lat = 0, dy = 0, dyaw = 0) => { o.position.set(k.p[0] + k.l[0] * lat, k.p[1] + k.l[1] * lat + dy, k.p[2] + k.l[2] * lat); o.rotation.y = k.yaw + dyaw; return o; };
// Track-local decoration and contact share the exact sampled frame.
const position = (k,lat,dy=0) => k.p.map((v,i)=>v+k.l[i]*lat+(i===1?dy:0));
const oriented = (k,lat,dy,yaw,w,h,d) => {
  const c=Math.cos(k.yaw+yaw),s=Math.sin(k.yaw+yaw);
  return poly([[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,z])=>[(x*w*c+z*d*s)/2,(z*d*c-x*w*s)/2]),h,position(k,lat,dy));
};
const deco = (kit) => { const g = kit.group(); g.name = 'mkDeco'; return g; };
const hayBale = (kit) => { const g = kit.group(); const b = kit.roundedBox(1.6, 1, 1, 0.12, MW.hay); g.add(b); for (const x of [-0.4, 0.4]) g.add(at(kit.box(0.06, 1.02, 1.02, MW.wood), x, 0, 0)); return g; };
const sunflower = (kit, h) => { const g = kit.group(); g.add(at(kit.cyl(0.12, 0.16, h, MW.stem, 6), 0, h / 2, 0)); const f = flower(kit, 0.9, MW.sun, MW.bark, 12); f.rotation.x = -1.2; f.position.set(0, h, 0.2); g.add(f); return g; };

// Molehill Whoops host: moles pop on a clock (ctx.time), three spots, one at a time
class MoleRib extends Mech {
  constructor(part, ctx) { super(part, ctx); this.kartPiece = true; this.alwaysActive = true; this.refs = this.object3D.getObjectByName('mkDeco')?.userData?.refs || {}; this.period = Math.max(0.8, num(part, 'period', 3)); this.phase = num(part, 'phase', 0); this._hurt = 0; }
  get q() { const t = (this.ctx.time ?? this.t) / this.period + this.phase; return t - Math.floor(t); }
  up(i, q) { if (Math.floor(q * 3) % 3 !== i) return 0; const f = (q * 3) % 1; return f < 0.35 ? 0 : f < 0.45 ? (f - 0.35) / 0.1 : f < 0.85 ? 1 : (1 - f) / 0.15; }
  hitAt(l, r) { const q = this.q; const sp = this.refs.spots || []; for (let i = 0; i < sp.length; i++) { if (this.up(i, q) < 0.6) continue; if (Math.hypot(l.x - sp[i][0], l.z - sp[i][2]) < r && l.y - sp[i][1] < 2.5) return true; } return false; }
  kartHit(l) { return this.hitAt(l, 2) ? 'spin' : null; }
  step(dt) {
    const q = this.q; this._hurt -= dt;
    (this.refs.moles || []).forEach((m, i) => { m.position.y = (this.refs.spots?.[i]?.[1] ?? 0) - 0.9 + this.up(i, q) * 1.0; });
    (this.refs.lamps || []).forEach((m, i) => { m.visible = Math.floor(q * 3 + 1) % 3 === i; });
    const p = this.playerLocal(); if (p && this._hurt <= 0 && this.hitAt(p, 1.2)) { this._hurt = 1.2; try { this.player?.bounce?.(10); } catch (e) { /* */ } }
  }
}

// ids of the pieces (the browser registers bare stubs under them until the kart pack lands; see v4/index.js)
export const KART_IDS = ['kt_meadow_hay_chicane', 'kt_meadow_barn_run', 'kt_meadow_windmill_bend', 'kt_meadow_brook_ford', 'kt_meadow_molehill_whoops', 'kt_meadow_hedge_lane', 'kt_meadow_log_leap', 'kt_meadow_sunflower_hairpin'];

export function meadowKartPieces(ns) {
  if (!ns?.registerTrackPiece) return [];
  const kp = (o) => ns.registerTrackPiece({ franchise: 'meadow', theme: 'wood', ...o, tags: ['meadow', 'wobble meadows', 'track piece', ...(o.tags || [])], extraDef: { franchise: 'meadow', tier: 1, w4: true, kartPiece: true, ...(o.extraDef || {}) } });
  const out = [];
  // 1. Hay-Bale Chicane
  out.push(kp({ id: 'kt_meadow_hay_chicane', fam: 'basics', label: 'Hay-Bale Chicane', desc: 'A left-right-left flick between stacks of hay bales on the farm track: keep a smooth line and do not brake.',
    props: { ...DIR, radius: N('Radius', 18, 8, 40, 0.5, 'Bend radius (m)'), angle: N('Flick', 28, 10, 50, 1, 'Angle of each flick (deg)') }, edgeL: 'kerb', edgeR: 'kerb', tags: ['hay', 'farm', 'chicane'],
    ops: (p, O) => [O.turn(sg(p) * p.angle, p.radius), O.turn(-2 * sg(p) * p.angle, p.radius), O.turn(sg(p) * p.angle, p.radius)],
    decorColliders: (part,geom)=>[[0.18,-1],[0.5,1],[0.82,-1]].flatMap(([f,s])=>{
      const k=segAt(geom,f),side=s*sg(part.props||{});
      return [0,1,2].map(i=>oriented(k,side*(k.w/2+1.4+(i%2)*1.1),i===2?1:0,0.3*i,1.6,1,1));
    }),
    decorate: (part, kit, geom) => { const g = deco(kit); for (const [f, s] of [[0.18, -1], [0.5, 1], [0.82, -1]]) { const k = segAt(geom, f); if (!k) continue; const side = s * (part.props?.dir === 'right' ? -1 : 1);
      for (let i = 0; i < 3; i++) { const b = hayBale(kit); put(b, k, side * (k.w / 2 + 1.4 + (i % 2) * 1.1), 0, 0.3 * i); b.position.y += i === 2 ? 1 : 0; g.add(b); } } return g; } }));
  // 2. Barn Run
  out.push(kp({ id: 'kt_meadow_barn_run', fam: 'scenery', label: 'Barn Run', desc: 'Straight through a big red barn: both doors open, lanterns along the beams, hay in the loft.',
    props: { length: N('Length', 24, 14, 40, 1, 'Length (m)') }, edgeL: 'wall', edgeR: 'wall', tags: ['barn', 'farm', 'tunnel'], ops: (p, O) => [O.line(p.length)],
    decorColliders: (part,geom)=>{
      const a=segAt(geom,0.2),b=segAt(geom,0.8),m=segAt(geom,0.5),W=m.w/2+0.8,L=b.p[2]-a.p[2];
      const reach=W*1.30*Math.cos(0.55)/2, rise=reach*Math.tan(0.55),H=2*rise+0.35;
      return [
        ...[-1,1].flatMap(sx=>[
          box(0.4,5,L,position(m,sx*W,-0.2)),
          surface(2*reach,H,L+1.6,u=>(0.35+(1-sx*u)*rise)/H,position(m,sx*W*0.55,4.8),{},u=>(1-sx*u)*rise/H)
        ]),
        ...[a,b].flatMap(k=>[box(2*W+0.6,0.5,0.5,position(k,0,4.6)),...[-1,1].map(sx=>box(0.5,5.1,0.5,position(k,sx*W,-0.3)))])
      ];
    },
    decorate: (part, kit, geom) => { const g = deco(kit); const a = segAt(geom, 0.2), b = segAt(geom, 0.8), m = segAt(geom, 0.5); if (!a || !m) return g; const W = m.w / 2 + 0.8;
      const L = Math.hypot(b.p[0] - a.p[0], b.p[2] - a.p[2]);
      for (const sx of [-1, 1]) { const wall = kit.box(0.4, 5, L, MW.red); put(wall, m, sx * W, -0.2); g.add(wall); }
      for (const k of [a, b]) for (const sx of [-1, 1]) { const tr = kit.box(0.5, 5.1, 0.5, MW.cream); put(tr, k, sx * W, -0.3); g.add(tr); }
      for (const k of [a, b]) { const beam = kit.box(2 * W + 0.6, 0.5, 0.5, MW.cream); put(beam, k, 0, 4.6); g.add(beam); }
      for (const sx of [-1, 1]) { const roof = kit.box(W * 1.30, 0.3, L + 1.6, MW.dark); put(roof, m, sx * W * 0.55, 4.8 + 0.65 * W * Math.sin(0.55)); roof.rotation.z = -sx * 0.55; g.add(roof); }
      for (const f of [0.35, 0.5, 0.65]) { const k = segAt(geom, f); const l = kit.sphere(0.25, MW.sun, { emissive: 0xc09010 }); put(l, k, 0, 5.4); g.add(l); }
      return g; } }));
  // 3. Windmill Bend
  out.push(kp({ id: 'kt_meadow_windmill_bend', fam: 'basics', label: 'Windmill Bend', desc: 'A wide 45 degree sweeper round the big windmill on the hill: flat out with a light drift.',
    props: { ...DIR, radius: N('Radius', 32, 16, 60, 0.5, 'Radius (m)') }, edgeL: 'verge', edgeR: 'kerb', tags: ['windmill', 'curve'],
    ops: (p, O) => [O.turn(sg(p) * 45, p.radius, { bank: sg(p) * 4 })],
    decorColliders: (part,geom)=>{
      const k=segAt(geom,0.5),lat=sg(part.props||{})*(k.w/2+9);
      return [
        {...cyl(3.2,10,position(k,lat,-0.5)),top:(u,v)=>Math.min(1,3.2*(1-Math.hypot(u,v)))},
        {...cyl(2.8,3,position(k,lat,9.5)),top:(u,v)=>1-Math.hypot(u,v)}
      ];
    },
    decorate: (part, kit, geom) => { const g = deco(kit); const k = segAt(geom, 0.5); if (!k) return g; const s = part.props?.dir === 'right' ? -1 : 1; const mill = kit.group();
      mill.add(at(kit.cyl(2.2, 3.2, 10, MW.cream, 10), 0, 0, 0)); mill.add(at(kit.cone(2.8, 3, MW.red, 10), 0, 10, 0)); const hub = kit.group(); hub.position.set(0, 9.6, 3);
      for (let i = 0; i < 4; i++) { const arm = kit.box(1.2, 6.5, 0.1, MW.plank); arm.position.y = 0.1; const piv = kit.group(); piv.rotation.z = i * Math.PI / 2 + 0.4; piv.add(arm); hub.add(piv); } mill.add(hub);
      put(mill, k, s * (k.w / 2 + 9), -0.5, s * Math.PI / 2); g.add(mill); return g; } }));
  // 4. Brook Ford
  out.push(kp({ id: 'kt_meadow_brook_ford', fam: 'water', label: 'Brook Ford', desc: 'The road dips through a shallow brook: a muddy splash in the middle slows anyone without a boost. Stepping stones beside it.',
    props: { length: N('Length', 26, 16, 50, 1, 'Length (m)'), depth: N('Depth', 1.2, 0.4, 3, 0.1, 'How far the road dips (m)') }, edgeL: 'verge', edgeR: 'verge', tags: ['brook', 'ford', 'water', 'mud'],
    ops: (p, O) => [O.line(p.length * 0.3, { rise: -p.depth }), O.line(p.length * 0.4, { surf: 'mud' }), O.line(p.length * 0.3, { rise: p.depth })],
    decorate: (part, kit, geom) => { const g = deco(kit); const k = segAt(geom, 0.5); if (!k) return g;
      for (const sx of [-1, 1]) { const w = kit.box(16, 0.06, 7, 0x6ab8e8, { transparent: true, opacity: 0.75 }); put(w, k, sx * (k.w / 2 + 8), 0.25); g.add(w); }
      for (let i = 0; i < 5; i++) { const st = kit.blob(0.5, MW.stone, undefined, 1, 0.4, 1); put(st, k, (i - 2) * 2.2, 0.1); st.position.z += 3.8; g.add(st); }
      for (const f of [0.15, 0.85]) { const r = segAt(geom, f); for (const sx of [-1, 1]) { const reed = kit.cyl(0.05, 0.05, 1.8, MW.stem, 5); put(reed, r, sx * (r.w / 2 + 1), 0.9); g.add(reed); } }
      return g; } }));
  // 5. Molehill Whoops (hazard)
  out.push(kp({ id: 'kt_meadow_molehill_whoops', fam: 'hazards', label: 'Molehill Whoops', desc: 'A run of rolling humps where moles pop out of three molehills on a steady clock; the glowing molehill is next. A kart on a popped mole spins out.',
    props: { length: N('Length', 32, 20, 60, 1, 'Length (m)'), period: N('Period (s)', 3, 0.8, 12, 0.1, 'Length of one cycle'), phase: N('Phase', 0, 0, 1, 0.05, 'Offset in the cycle (0-1)') }, tags: ['mole', 'molehill', 'rollers', 'hazards'],
    ops: (p, O) => [O.line(p.length, { rise: 0.8, shape: 'waves', waves: 4 })], extraDef: { hazard: 'meadow_moles' }, create: (part, ctx) => new MoleRib(part, ctx),
    decorColliders: (part,geom)=>[-1,1,0].map((sign,i)=>{
      const k=segAt(geom,0.3+i*0.2);
      return {...cyl(1.2,0.7,position(k,sign*k.w/4,-0.05)),top:(u,v)=>0.5+0.5*Math.sqrt(Math.max(0,1-u*u-v*v))};
    }),
    decorate: (part, kit, geom) => { const g = deco(kit); const moles = [], lamps = [], spots = [];
      for (let i = 0; i < 3; i++) { const k = segAt(geom, 0.3 + i * 0.2); if (!k) continue; const x = [-1, 1, 0][i] * k.w / 4; const pos = [k.p[0] + k.l[0] * x, k.p[1] + k.l[1] * x, k.p[2] + k.l[2] * x]; spots.push(pos);
        const hill = mound(kit, 1.2, 0.35, MW.dirt); hill.position.set(pos[0], pos[1] - 0.05, pos[2]); g.add(hill);
        const mole = kit.group(); mole.add(at(kit.blob(0.55, 0x5a4a5a, undefined, 1, 1.2, 1), 0, 0.5, 0)); mole.add(at(kit.sphere(0.14, 0xff9ab8), 0, 0.75, 0.48)); mole.position.set(pos[0], pos[1] - 0.9, pos[2]); g.add(mole); moles.push(mole);
        const lamp = kit.sphere(0.22, MW.sun, { emissive: 0xc09010 }); lamp.position.set(pos[0], pos[1] + 0.45, pos[2]); lamp.visible = false; g.add(lamp); lamps.push(lamp); }
      g.userData.refs = { moles, lamps, spots }; return g; } }));
  // 6. Hedge Lane
  out.push(kp({ id: 'kt_meadow_hedge_lane', fam: 'basics', label: 'Hedge Lane', desc: 'A narrow S-bend between clipped hedge walls: no shortcuts, no room to overtake, just a clean line.',
    props: { ...DIR, length: N('Length', 30, 16, 60, 1, 'Length (m)'), offset: N('Offset', 8, 2, 20, 0.5, 'Sideways shift (m)') }, width: 10, edgeL: 'wall', edgeR: 'wall', tags: ['hedge', 's-bend', 'garden'],
    ops: (p, O) => [O.bez([sg(p) * p.offset, 0, p.length], 0)],
    decorColliders: (part,geom)=>Array.from({length:7},(_,i)=>segAt(geom,i/6)).flatMap(k=>
      [-1,1].map(sx=>oriented(k,sx*(k.w/2+0.9),-0.1,0,1.2,2.2,4.6))),
    decorate: (part, kit, geom) => { const g = deco(kit); for (let i = 0; i <= 6; i++) { const k = segAt(geom, i / 6); if (!k) continue; for (const sx of [-1, 1]) { const h = hedge(kit, 1.2, 2.2, 4.6); put(h, k, sx * (k.w / 2 + 0.9), -0.1); g.add(h); } } return g; } }));
  // 7. Log Leap (real gap)
  out.push(kp({ id: 'kt_meadow_log_leap', fam: 'jumps', label: 'Log Leap', desc: 'Kick off a fallen-log ramp, sail over the brook and land on the far bank. Trick in the air for a boost on landing.',
    props: { gap: N('Gap', 8, 4, 16, 0.5, 'Length of the gap (m)'), height: N('Lip height', 1.8, 1, 4, 0.1, 'Height of the take-off (m)') }, tags: ['jump', 'log', 'gap', 'brook', 'trick'],
    geom: (p, O) => ({ segs: [{ ops: [O.line(6), O.line(9, { rise: p.height, shape: 'kick', lip: 'trick' })], openEnd: false }, { ops: [O.line(10, { rise: -(p.height * 0.55) }), O.line(4)], start: { p: [0, O.DECK_Y + p.height * 0.55, 15 + p.gap] }, openStart: false }] }),
    decorColliders: (part,geom)=>{
      const k=segAt(geom,0.85);
      return [surface(k.w+2,1.6,1.6,(_,v)=>0.5+0.5*Math.sqrt(1-v*v),position(k,0,-1.4),{},(_,v)=>0.5-0.5*Math.sqrt(1-v*v))];
    },
    decorate: (part, kit, geom) => { const g = deco(kit); const k = segAt(geom, 0.85, 0); if (k) { const log = kit.cyl(0.8, 0.8, k.w + 2, MW.bark, 12); put(log, k, k.w / 2 + 1, -0.6); log.rotation.z = Math.PI / 2; g.add(log); }
      const e = segAt(geom, 1, 0); if (e) { const w = kit.box(e.w + 12, 0.08, num(part, 'gap', 8) + 2, 0x6ab8e8, { transparent: true, opacity: 0.8 }); put(w, e, 0, -2.5); w.translateZ(num(part, 'gap', 8) / 2); g.add(w); }
      return g; } }));
  // 8. Sunflower Hairpin
  out.push(kp({ id: 'kt_meadow_sunflower_hairpin', fam: 'banks', label: 'Sunflower Hairpin', desc: 'A lightly banked U-turn ringed by giant sunflowers that all watch you go round. Brake late, drift hard, fire the mini-turbo out.',
    props: { ...DIR, radius: N('Radius', 15, 8, 40, 0.5, 'Radius (m)'), bank: N('Bank', 10, 0, 30, 1, 'Banking (deg)') }, edgeL: 'kerb', edgeR: 'rail', tags: ['sunflower', 'hairpin', 'bank'],
    ops: (p, O) => [O.turn(sg(p) * 180, p.radius, { bank: sg(p) * p.bank })],
    decorate: (part, kit, geom) => { const g = deco(kit); const s = part.props?.dir === 'right' ? -1 : 1; for (let i = 0; i <= 8; i++) { const k = segAt(geom, i / 8); if (!k) continue; const f = sunflower(kit, 3 + (i % 3) * 0.7); put(f, k, -s * (k.w / 2 + 2.2), -0.2, s * Math.PI / 2); g.add(f); } return g; } }));
  return out.filter(Boolean);
}

// the chain for "Windmill Whirl" (baked by dev/qa/w4_meadow_kart_bake.mjs)
export const WHIRL_LIST = [
  ['kt_grid', { surface: 'tarmac', theme: 'wood', length: 30, gridSlots: 8, edgeL: 'rail', edgeR: 'rail' }], ['kt_meadow_barn_run', { length: 24 }],
  ['kt_meadow_windmill_bend', { radius: 32 }], ['kt_meadow_hay_chicane', { radius: 18, angle: 26 }], ['kt_curve_90', { theme: 'wood', radius: 24 }], ['kt_curve_45_wide', { theme: 'wood', radius: 40 }],
  ['kt_meadow_molehill_whoops', { length: 32, period: 3 }], ['kt_meadow_log_leap', { gap: 8, height: 1.8 }], ['kt_meadow_brook_ford', { length: 26, depth: 1.2 }],
  ['kt_meadow_hedge_lane', { dir: 'left', length: 30, offset: 13 }], ['kt_meadow_sunflower_hairpin', { radius: 32, bank: 8 }],
];
