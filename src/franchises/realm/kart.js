import { box, cyl } from '../../collision/shapes.js';
import { beam, place, coneRoof } from '../../collision/trackSolids.js';
// realm Wave 4B kart layer: eight REAL track pieces (registerTrackPiece: baked by the kart kit, karts drive on them, Next piece /
// Snap / Close the loop / Track Doctor know them) and the full track "Grimgate Gauntlet".
//   Drawbridge Jump      up the lowered drawbridge, over the moat, down into the gatehouse
//   Portcullis Row       a straight under a row of raised portcullises (spikes overhead, never down)
//   Wall-Walk Straight   along the top of the curtain wall between crenels: walls both sides, towers at the ends
//   Spiral Tower Climb   a banked spiral round the outside of a round tower
//   Throne Hall Run      a straight down the great hall: the red carpet in the middle is a boost strip
//   Courtyard Roundabout a bowl-shaped U-turn round the castle well: ride high for the fast line
//   Moat Tunnel          a flooded culvert under the walls: water over the road, arches overhead
//   Tilt-Yard Chicane    an S through the jousting yard on churned mud, round the tilt barrier
import { registerTrackPiece, layChain, closeChain, pieceGeom, localToWorld, dirToWorld, DECK_Y, archAcross } from '../../parts/kit_kart_track.js';
import { C } from './common.js';

const r3 = (v) => Math.round(v * 1000) / 1000;
const NP = (label, d, min, max, step = 0.5, tip) => ({ type: 'number', label, default: d, min, max, soft: [min, max], hard: [min, max], step, tip });
const TAGS = ['realm', 'castle', 'medieval'];
const FR = 'realm';
const at = (o, x, y, z, rx = 0, ry = 0, rz = 0) => { o.position.set(x, y, z); o.rotation.set(rx, ry, rz); return o; };
function along(geom, n, fn) { const s = geom?.segs?.[0]; if (!s) return; for (let i = 0; i < n; i++) { const k = Math.round(((i + 0.5) / n) * (s.n - 1)); fn(s.P[k], s.L[k], s.W[k], i, s.T[k]); } }
const put = (o, P, L, lat, dy = 0) => { o.position.set(P[0] + L[0] * lat, P[1] + L[1] * lat + dy, P[2] + L[2] * lat); return o; };
const face = (o, T) => { o.rotation.y = Math.atan2(T[0], T[2]); return o; };
const banner = (kit, c) => { const g = kit.group(); g.add(at(kit.cyl(0.06, 0.06, 4, C.woodDark, 5), 0, 0, 0)); g.add(at(kit.box(0.9, 1.6, 0.05, c), 0.5, 2.2, 0)); g.add(at(kit.box(0.3, 0.3, 0.06, C.gold), 0.5, 2.5, 0)); return g; };

export const drawbridgeJump = registerTrackPiece({ id: 'realm_kt_drawbridge_jump', label: 'Drawbridge Jump', fam: 'jumps', franchise: FR, surface: 'cobble', theme: 'wood', tags: TAGS,
  desc: 'Up the lowered drawbridge, over the moat and down into the gatehouse passage', props: { gap: NP('Moat', 8, 3, 24, 0.5, 'Width of the moat (m)'), height: NP('Lip height', 2.4, 1, 6, 0.1, 'Height of the take-off (m)') },
  geom: (p, O) => ({ segs: [
    { ops: [O.line(6), O.line(10, { rise: p.height, shape: 'kick', lip: 'trick' })], openEnd: false },
    { ops: [O.line(8, { rise: -(p.height * 0.5) }), O.line(8)], start: { p: [0, O.DECK_Y + p.height * 0.5, 16 + p.gap] }, openStart: false },
  ] }),
  decorColliders: (part,g)=>{
    const out=[];
    const z=20+(+part.props?.gap||8);
    for(const x of [-9,9]) out.push(cyl(2.1,9,[x,-3,z]),coneRoof(2.5,2.4,[x,6,z]));
    return out;
  },
  decorate: (part, kit) => { const d = kit.group(); const gap = +part.props?.gap || 8;
    const moat = kit.box(30, 0.2, gap, kit.mat(0x2f6f8a, { transparent: true, opacity: 0.85 })); moat.position.set(0, -2.5, 16 + gap / 2); d.add(moat);
    for (const sx of [-1, 1]) { const ch = kit.cyl(0.06, 0.06, 7, C.steelDark, 5); ch.position.set(sx * 6.5, 2, 12); ch.rotation.x = 0.9; d.add(ch); d.add(at(kit.cyl(2, 2.2, 9, C.stone, 12), sx * 9, -3, 16 + gap + 4)); d.add(at(kit.cone(2.5, 2.4, C.red, 12), sx * 9, 6, 16 + gap + 4)); }
    return d; } });

export const portcullisRow = registerTrackPiece({ id: 'realm_kt_portcullis_row', label: 'Portcullis Row', fam: 'basics', franchise: FR, surface: 'cobble', theme: 'castle', edgeL: 'wall', tags: TAGS,
  desc: 'A straight under a row of raised portcullises: iron spikes overhead, banners between', props: { length: NP('Length', 30, 10, 120, 1, 'Length (m)') },
  ops: (p, O) => [O.line(p.length)],
  decorColliders: (part,g)=>{
    const out=[];
    along(g,Math.max(2,Math.round((+part.props?.length||30)/8)),(P,L,W)=>{
      out.push(box(W+3,1.2,1.2,place(P,L,0,6-DECK_Y)));
      for(const sx of [-1,1]) out.push(box(1.2,6,1.2,place(P,L,sx*(W/2+0.9),-DECK_Y)));
    });
    return out;
  },
  decorate: (part, kit, g) => { const d = kit.group(); along(g, Math.max(2, Math.round((+part.props?.length || 30) / 8)), (P, L, W, i, T) => {
    const a = kit.group(); a.add(at(kit.box(W + 3, 1.2, 1.2, C.stone), 0, 6, 0)); for (const sx of [-1, 1]) a.add(at(kit.box(1.2, 6, 1.2, C.stone), sx * (W / 2 + 0.9), 0, 0));
    const n = Math.max(4, Math.round(W / 0.9)); for (let k = 0; k < n; k++) { a.add(at(kit.box(0.12, 1.4, 0.12, C.steelDark), -W / 2 + (k + 0.5) * (W / n), 5.0, 0)); a.add(at(kit.cone(0.1, 0.35, C.steelDark, 4), -W / 2 + (k + 0.5) * (W / n), 4.95, 0, Math.PI)); }
    face(put(a, P, L, 0, -DECK_Y), T); d.add(a); }); return d; } });

export const wallWalk = registerTrackPiece({ id: 'realm_kt_wall_walk', label: 'Wall-Walk Straight', fam: 'elevation', franchise: FR, surface: 'cobble', theme: 'castle', edgeL: 'wall', tags: TAGS,
  desc: 'High along the top of the curtain wall between the crenels, with a round tower at each end', props: { length: NP('Length', 36, 12, 140, 1, 'Length (m)'), height: NP('Wall height', 8, 2, 30, 0.5, 'How high the wall stands (m)') },
  ops: (p, O) => [O.line(p.length)], supports: 'none',
  decorColliders: (part,g)=>{
    const out=[];
    const h=+part.props?.height||8,len=+part.props?.length||36,s=g.segs[0];
    along(g,Math.max(3,Math.round(len/3)),(P,L,W)=>{
      for(const sx of [-1,1]) out.push(box(1,0.9,0.6,place(P,L,sx*(W/2+0.6),0.6)));
    });
    along(g,1,(P,L,W)=>out.push(box(W+2.4,h,len,place(P,L,0,0.02-h-DECK_Y))));
    for(const k of [0,s.n-1]) {
      const lat=(s.W[k]/2+4)*(k?1:-1);
      out.push(cyl(3.1,h+6,place(s.P[k],s.L[k],lat,-h-DECK_Y)),coneRoof(3.6,3,place(s.P[k],s.L[k],lat,6-DECK_Y)));
    }
    return out;
  },
  decorate: (part, kit, g) => { const d = kit.group(); const H = +part.props?.height || 8; const n = Math.max(3, Math.round((+part.props?.length || 36) / 3));
    along(g, n, (P, L, W, i) => { for (const sx of [-1, 1]) d.add(put(kit.box(1, 0.9, 0.6, C.stone), P, L, sx * (W / 2 + 0.6), 0.6)); });
    along(g, 1, (P, L, W, i, T) => { const wall = kit.box(W + 2.4, H, (+part.props?.length || 36), C.stone); face(put(wall, P, L, 0, -H - DECK_Y + 0.02), T); wall.position.y += 0; d.add(wall); });
    const s = g?.segs?.[0]; if (s) for (const k of [0, s.n - 1]) { const t = kit.cyl(3, 3.2, H + 6, C.stone, 14); put(t, s.P[k], s.L[k], (s.W[k] / 2 + 4) * (k ? 1 : -1), -H - DECK_Y); d.add(t); const r = kit.cone(3.6, 3, C.red, 14); put(r, s.P[k], s.L[k], (s.W[k] / 2 + 4) * (k ? 1 : -1), 6 - DECK_Y); d.add(r); }
    return d; } });

export const towerSpiral = registerTrackPiece({ id: 'realm_kt_tower_spiral', label: 'Spiral Tower Climb', fam: 'elevation', franchise: FR, surface: 'cobble', theme: 'castle', edgeL: 'rail', tags: TAGS,
  desc: 'A banked ramp spiralling up the outside of a round tower: one full turn and a storey higher', props: { dir: { type: 'select', label: 'Turns', options: ['left', 'right'], default: 'left' }, radius: NP('Radius', 16, 10, 40, 0.5, 'Radius (m)'), rise: NP('Rise', 8, 4, 16, 0.25, 'Height gained (m)') },
  geom: (p, O) => ({ segs: [{ ops: [O.turn((p.dir === 'right' ? -1 : 1) * 360, p.radius, { rise: p.rise, shape: 'linear', bank: { deg: (p.dir === 'right' ? -1 : 1) * 10, in: 0.08, out: 0.08 } })] }] }),
  decorColliders: (part,g)=>{
    const out=[];
    const r=+part.props?.radius||16,h=+part.props?.rise||8,x=part.props?.dir==='right'?-r:r;
    const radius=Math.max(1,r-(+part.props?.width||12)/2-1);
    out.push(cyl(radius+0.2,h+10,[x,-4,0]),coneRoof(radius+1,6,[x,h+6,0]),cyl(0.08,3,[x,h+11.5,0]));
    return out;
  },
  decorate: (part, kit) => { const d = kit.group(); const R = +part.props?.radius || 16, H = +part.props?.rise || 8; const sg = part.props?.dir === 'right' ? -1 : 1;
    const radius = Math.max(1,R - (+part.props?.width||12)/2 - 1); const tw = kit.cyl(radius, radius + 0.4, H + 10, C.stone, 20); tw.position.set(sg * R, -4, 0); d.add(tw); const roof = kit.cone(radius + 1, 6, C.purple, 20); roof.position.set(sg * R, H + 6, 0); d.add(roof);
    const f = kit.box(0.1, 1.6, 2.4, C.gold); f.position.set(sg * R, H + 13, 1.2); d.add(f); d.add(at(kit.cyl(0.08, 0.08, 3, C.woodDark, 5), sg * R, H + 11.5, 0)); return d; } });

export const throneHall = registerTrackPiece({ id: 'realm_kt_throne_hall', label: 'Throne Hall Run', fam: 'basics', franchise: FR, surface: 'cobble', theme: 'castle', edgeL: 'wall', tags: TAGS,
  desc: 'A straight down the great hall between pillars and banners; the red carpet in the middle third is a boost strip', props: { length: NP('Length', 36, 18, 120, 1, 'Length (m)') },
  geom: (p, O) => ({ segs: [{ ops: [O.line(p.length / 3), O.line(p.length / 3, { tags: { boost: 1 } }), O.line(p.length / 3)] }] }),
  decorColliders: (part,g)=>{
    const out=[];
    along(g,Math.max(3,Math.round((+part.props?.length||36)/7)),(P,L,W)=>{
      for(const sx of [-1,1]) out.push(cyl(0.85,9,place(P,L,sx*(W/2+1.6),-DECK_Y)));
    });
    const s=g.segs[0],i=s.n-1,[x,y,z]=place(s.P[i],s.L[i],s.W[i]/2+5,-DECK_Y);
    out.push(box(3,1,2,[x,y,z]),box(2.4,4,0.5,[x,y+1,z-0.8]),box(2.6,0.5,0.6,[x,y+5,z-0.8]));
    return out;
  },
  decorate: (part, kit, g) => { const d = kit.group(); const s = g?.segs?.[0]; if (!s) return d; const n = Math.max(3, Math.round((+part.props?.length || 36) / 7));
    along(g, n, (P, L, W, i, T) => { for (const sx of [-1, 1]) { d.add(put(kit.cyl(0.8, 0.9, 9, C.stone, 10), P, L, sx * (W / 2 + 1.6), -DECK_Y)); const b = banner(kit, i % 2 ? C.purple : C.red); face(put(b, P, L, sx * (W / 2 + 0.6), 3), T); d.add(b); } });
    const k = s.n - 1; const th = kit.group(); th.add(at(kit.box(3, 1, 2, C.stoneDark), 0, 0, 0)); th.add(at(kit.box(2.4, 4, 0.5, C.red), 0, 1, -0.8)); th.add(at(kit.box(2.6, 0.5, 0.6, C.gold), 0, 5, -0.8));
    put(th, s.P[k], s.L[k], s.W[k] / 2 + 5, -DECK_Y); d.add(th); return d; } });

export const roundabout = registerTrackPiece({ id: 'realm_kt_courtyard_roundabout', label: 'Courtyard Roundabout', fam: 'banks', franchise: FR, surface: 'cobble', theme: 'stone', width: 16, edgeL: 'open', tags: TAGS,
  desc: 'A bowl-shaped U-turn round the castle well in the cobbled courtyard: ride high for the fast line', props: { dir: { type: 'select', label: 'Turns', options: ['left', 'right'], default: 'left' }, radius: NP('Radius', 20, 10, 60, 0.5, 'Radius (m)') },
  geom: (p, O) => ({ segs: [{ ops: [O.turn((p.dir === 'right' ? -1 : 1) * 180, p.radius)], prof: { kind: 'bowl' } }] }),
  decorate: (part, kit) => { const d = kit.group(); const R = +part.props?.radius || 20; const sg = part.props?.dir === 'right' ? -1 : 1;
    const w = kit.group(); w.add(kit.cyl(2, 2.2, 1.2, C.stone, 14)); w.add(at(kit.cyl(1.6, 1.6, 0.05, kit.mat(0x2f6f8a), 14), 0, 1.1, 0)); for (const sx of [-1, 1]) w.add(at(kit.box(0.2, 2.6, 0.2, C.woodDark), sx * 1.6, 1, 0)); w.add(at(kit.cone(2.6, 1.6, C.red, 4), 0, 3.4, 0, 0, Math.PI / 4));
    w.position.set(sg * R, 0, 0); d.add(w);
    for (let i = 0; i < 5; i++) { const a = (i / 4) * Math.PI; const hb = kit.group(); hb.add(kit.blob(0.7, C.straw, undefined, 1.3, 0.8, 1)); hb.position.set(sg * (R - Math.cos(a) * (R - 6)), 0, Math.sin(a) * (R - 6)); d.add(hb); }
    return d; } });

export const moatTunnel = registerTrackPiece({ id: 'realm_kt_moat_tunnel', label: 'Moat Tunnel', fam: 'water', franchise: FR, surface: 'cobble', theme: 'stone', edgeL: 'wall', tags: TAGS,
  desc: 'A flooded culvert under the castle walls: the moat runs over the road (floaty hops) under stone arches', props: { length: NP('Length', 28, 10, 100, 1, 'Length (m)'), depth: NP('Water depth', 5, 2, 16, 0.5, 'Water above the road (m)') },
  geom: (p, O) => ({ segs: [{ ops: [O.line(p.length, { tags: { water: 1 } })] }], water: { top: O.DECK_Y + p.depth } }),
  decorColliders: (part, g) => { const out = []; const dep = +part.props?.depth || 5; along(g, Math.max(2, Math.round((+part.props?.length || 28) / 7)), (P, L, W) => out.push(archAcross(W + 4, dep + 3, 2.5, 1.2, [P[0], P[1] - DECK_Y, P[2]]))); return out; },
  decorate: (part, kit, g) => { const d = kit.group(); const dep = +part.props?.depth || 5;
    along(g, Math.max(2, Math.round((+part.props?.length || 28) / 7)), (P, L, W, i, T) => { const a = kit.archX(W + 4, dep + 3, 2.5, 1.2, kit.soilInfo('stone')?.side || C.stone); face(put(a, P, L, 0, -DECK_Y), T); d.add(a);
      const gr = kit.box(1.2, 1.2, 0.1, C.steelDark); face(put(gr, P, L, (i % 2 ? 1 : -1) * (W / 2 + 1.5), dep * 0.5), T); d.add(gr); }); return d; } });

export const tiltChicane = registerTrackPiece({ id: 'realm_kt_tilt_chicane', label: 'Tilt-Yard Chicane', fam: 'basics', franchise: FR, surface: 'mud', theme: 'wood', edgeL: 'rail', tags: TAGS,
  desc: 'An S through the jousting yard on churned mud, round the striped tilt barrier and the stands', props: { length: NP('Length', 34, 12, 120, 0.5, 'Length (m)'), offset: NP('Offset', 9, 0, 40, 0.5, 'Sideways shift (m)') },
  geom: (p, O) => ({ segs: [{ ops: [O.bez([p.offset, 0, p.length], 0)] }] }),
  decorColliders: (part,g)=>{
    const out=[];
    along(g,6,(P,L,W,i,T)=>{
      const lat=(i%2?1:-1)*(W/2+1.5),yaw=Math.atan2(T[0],T[2]);
      out.push(beam(0.2,1.2,0.2,place(P,L,lat,-DECK_Y),yaw),beam(0.14,0.25,3,place(P,L,lat,1.1-DECK_Y),yaw));
      if(i%3===1)out.push(cyl(0.06,4,place(P,L,-lat*1.3,-DECK_Y)));
    });
    return out;
  },
  decorate: (part, kit, g) => { const d = kit.group(); along(g, 6, (P, L, W, i, T) => { const lat = (i % 2 ? 1 : -1) * (W / 2 + 1.5);
    const bar = kit.group(); bar.add(at(kit.box(0.2, 1.2, 0.2, C.woodDark), 0, 0, 0)); bar.add(at(kit.box(0.14, 0.25, 3, i % 2 ? C.red : C.cream), 0, 1.1, 0)); face(put(bar, P, L, lat, -DECK_Y), T); d.add(bar);
    if (i % 3 === 1) { const b = banner(kit, i % 2 ? C.red : C.purple); face(put(b, P, L, -lat * 1.3, -DECK_Y), T); d.add(b); } }); return d; } });

export const KART_PIECES = [drawbridgeJump, portcullisRow, wallWalk, towerSpiral, throneHall, roundabout, moatTunnel, tiltChicane].filter(Boolean);

// ================================================================== full track: Grimgate Gauntlet
// grid in the tilt-yard -> portcullis row -> tilt-yard chicane -> drawbridge jump -> courtyard roundabout -> throne hall run (carpet
// boost) -> moat tunnel -> arch bridge over the portcullis row -> spiral tower climb -> wall-walk -> down a ramp -> home.
export function grimgateGauntlet() {
  const R = { surface: 'cobble', theme: 'castle' };
  const list = [
    ['kt_grid', { ...R, length: 34, gridSlots: 8, edgeL: 'rail', edgeR: 'rail' }], ['realm_kt_portcullis_row', { length: 30 }],
    ['kt_curve_90_wide', { ...R, radius: 30 }], ['realm_kt_tilt_chicane', { length: 32, offset: 8 }], ['realm_kt_drawbridge_jump', { gap: 8 }],
    ['realm_kt_courtyard_roundabout', { radius: 22 }], ['kt_straight', { ...R, length: 12 }], ['realm_kt_throne_hall', { length: 30 }],
    ['realm_kt_moat_tunnel', { length: 26, depth: 5 }], ['kt_straight', { ...R, length: 10 }], ['kt_arch_bridge', { ...R, length: 48, height: 9 }],
    ['kt_curve_90', { ...R, radius: 20, dir: 'right' }], ['realm_kt_tower_spiral', { radius: 16, rise: 8, dir: 'left' }], ['kt_straight', { ...R, length: 26 }], ['realm_kt_wall_walk', { length: 30, height: 8 }],
    ['kt_ramp_down', { ...R, rise: -8, length: 32 }], ['kt_curve_90', { ...R, radius: 13, dir: 'right' }], ['kt_straight', { ...R, length: 18 }], ['kt_curve_90', { ...R, radius: 13, dir: 'right' }],
    ['kt_straight', { ...R, length: 64 }],
  ];
  const { parts, lastOut } = layChain(list, { pos: [0, 2, 0], yaw: 0 }, 'gg');
  const close = closeChain(parts, lastOut, 'gg_close'); if (close) { close.props = { ...close.props, ...R }; parts.push(close); }
  const out = [...parts]; let n = 0;
  const add = (type, pos, o = {}) => { out.push({ id: 'ggx' + ++n, type, pos: pos.map(r3), rot: 0, yaw: r3(o.yaw || 0), scale: o.scale || [1, 1, 1], props: o.props || {} }); };
  const on = (idx, f, lat = 0, seg = 0) => { const p = parts[idx]; const s = pieceGeom(p)?.segs?.[seg]; if (!s) return null; const i = Math.round(f * (s.n - 1)); const q = [s.P[i][0] + s.L[i][0] * lat, s.P[i][1] + s.L[i][1] * lat, s.P[i][2] + s.L[i][2] * lat]; const t = dirToWorld(p, s.T[i]); return { pos: localToWorld(p, q), yaw: (Math.atan2(t[0], t[2]) * 180) / Math.PI }; };
  const g = on(0, 0.88); if (g) add('kart_race_controller', g.pos, { yaw: g.yaw, props: { trackName: 'Grimgate Gauntlet', laps: 3, racers: 8, width: 16, rival: 'closer' } });
  for (const [i, f] of [[1, 0.5], [7, 0.2], [14, 0.5]]) { const q = on(i, f, 0); if (q) add('kart_item_row', [q.pos[0], q.pos[1] + 0.6, q.pos[2]], { yaw: q.yaw + 90, props: { count: 4, spacing: 2.6 } }); }
  { const q = on(9, 0.5, 0); if (q) add('kart_coin_line', [q.pos[0], q.pos[1] + 0.6, q.pos[2]], { yaw: q.yaw, props: { count: 6, shape: 'zigzag' } }); }
  // the countryside: a meadow under everything, oaks and hay, stands by the grid
  let mn = [Infinity, Infinity], mx = [-Infinity, -Infinity];
  for (const p of parts) for (const s of pieceGeom(p)?.segs || []) for (let i = 0; i < s.n; i += 4) { const w = localToWorld(p, s.P[i]); mn = [Math.min(mn[0], w[0]), Math.min(mn[1], w[2])]; mx = [Math.max(mx[0], w[0]), Math.max(mx[1], w[2])]; }
  const cx = (mn[0] + mx[0]) / 2, cz = (mn[1] + mx[1]) / 2, sx = mx[0] - mn[0] + 100, sz = mx[1] - mn[1] + 100;
  // Split the apron into editor-sized tiles. A single giant slab gets clamped on edit.
  const nx = Math.ceil(sx / 128), nz = Math.ceil(sz / 128);
  const dx = r3(sx / nx / 2) * 2, dz = r3(sz / nz / 2) * 2;
  for (let ix = 0; ix < nx; ix++) for (let iz = 0; iz < nz; iz++) {
    add('realm_shape_slab', [cx + (ix - (nx - 1) / 2) * dx, -0.5, cz + (iz - (nz - 1) / 2) * dz],
      { scale: [dx / 2, 1, dz / 2], props: { style: 'realm_meadow' } });
  }
  let seed = 23; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 16; i++) { const x = mn[0] - 30 + rnd() * (sx - 40), z = mn[1] - 30 + rnd() * (sz - 40); let near = false; for (const p of parts) { if (Math.hypot(p.pos[0] - x, p.pos[2] - z) < 26) { near = true; break; } } if (near) continue; const k = rnd(); add(k < 0.6 ? 'realm_great_oak' : 'realm_hay_bale', [x, 0, z], { yaw: Math.round(rnd() * 360) }); }
  { const k = on(0, 0.4, -18); if (k) { add('kart_grandstand', [k.pos[0], k.pos[1] - DECK_Y, k.pos[2]], { yaw: k.yaw + 90, props: { length: 18 } }); add('realm_tourney_tent', [k.pos[0] - 8, k.pos[1] - DECK_Y, k.pos[2] + 12], { yaw: k.yaw }); add('realm_banner_post', [k.pos[0] + 6, k.pos[1] - DECK_Y, k.pos[2] - 8], { yaw: k.yaw }); } }
  { const k = on(0, 0.3, 0); if (k) add('start', [k.pos[0], k.pos[1] + 0.5, k.pos[2]], { yaw: k.yaw }); }
  { const k = on(0, 0.15, 4); if (k) add('realm_vh_tourney_chariot', [k.pos[0], k.pos[1] + 0.3, k.pos[2]], { yaw: k.yaw }); }
  return {
    version: 1, name: 'Emberhold: Grimgate Gauntlet', franchise: FR,
    settings: { sky: 'day', killY: -30, timeLimit: 0, gravity: 1, kits: { kart: true }, objectives: [{ type: 'race', label: 'Finish the Grimgate Gauntlet in the top 3' }], objectiveMode: 'all' },
    ext: { v: 3, kart: { track: { name: 'Grimgate Gauntlet' } } }, parts: out,
  };
}
