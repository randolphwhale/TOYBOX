import { box, cyl, archShell, ellipsoid } from '../../collision/shapes.js';
// tide Wave 4B kart layer: eight REAL track pieces (registerTrackPiece: the kart kit bakes them, karts drive on them, Next piece /
// Snap / Close the loop / Track Doctor know them) and the full track "Low Tide Lap".
//   Pier Boardwalk       plank road on stilts over the shallows (rumbling planks, rails of rope)
//   Ship-Deck Jump       ramp off one ship's deck, a gap of open sea, land on the next deck
//   Sandbar S-Curve      an S over a sandbar barely above the water: the sea laps the road
//   Sea-Cave Run         a straight through a flooded sea cave (water over the road, rock roof, glow anemones)
//   Seabed Current       a sea-floor lane with a current that shoves karts along it (bubble streaks)
//   Cannon Barrel Launch kick-ramp out of a giant cannon barrel over a gap
//   Whirlpool Bowl       a dish-shaped U-turn round a whirlpool: ride high for the fast line
//   Shipwreck Corkscrew  the road rolls through the ribs of a wrecked hull
import * as THREE from 'three';
import { registerTrackPiece, layChain, closeChain, pieceGeom, localToWorld, dirToWorld, DECK_Y, archAcross } from '../../parts/kit_kart_track.js';
import { C, ball, barrel, coralBranch, kelpStrand, rope } from './models.js';

const r3 = (v) => Math.round(v * 1000) / 1000;
const NP = (label, d, min, max, step = 0.5, tip) => ({ type: 'number', label, default: d, min, max, soft: [min, max], hard: [min, max], step, tip });
const WET = { tags: { water: 1 } };
const TAGS = ['tide', 'pirate', 'sea'];
const glow = (kit, c, k = 0.8) => kit.mat(c, { emissive: c, emissiveIntensity: k });
// decoration helper: points along the first segment of the baked geometry (piece-local)
function along(geom, n, fn) { const s = geom?.segs?.[0]; if (!s) return; for (let i = 0; i < n; i++) { const k = Math.round(((i + 0.5) / n) * (s.n - 1)); fn(s.P[k], s.L[k], s.W[k], i); } }
const put = (o, P, L, lat, dy = 0) => { o.position.set(P[0] + L[0] * lat, P[1] + L[1] * lat + dy, P[2] + L[2] * lat); return o; };

export const pierBoardwalk = registerTrackPiece({ id: 'tide_kt_pier_boardwalk', label: 'Pier Boardwalk', fam: 'basics', franchise: 'tide', surface: 'cobble', theme: 'wood', edgeL: 'rail', tags: TAGS,
  desc: 'A plank road on stilts over the shallows: the planks rumble, the rails are rope and bollards', props: { length: NP('Length', 24, 4, 200, 1, 'Length (m)') },
  ops: (p, O) => [O.line(p.length)],
  decorate: (part, kit, g) => { const d = kit.group(); along(g, Math.max(2, Math.round((+part.props?.length || 24) / 6)), (P, L, W) => { for (const sx of [-1, 1]) { const post = kit.cyl(0.2, 0.24, 4, C.darkwood, 8); put(post, P, L, sx * (W / 2 + 0.5), -4.2); d.add(post); const b = kit.cyl(0.2, 0.25, 0.5, C.ironDark, 8); put(b, P, L, sx * (W / 2 + 0.5), -0.2); d.add(b); } }); return d; } });

// A pair of forward arrows marks the launch strip even inside the cannon.
function launchMarks(kit, group, z) {
  const marks = [];
  for (const y of [-0.7, 0.7]) {
    const path = new THREE.Shape();
    path.moveTo(-1.7, y - 0.15);
    path.lineTo(0, y - 0.92);
    path.lineTo(1.7, y - 0.15);
    path.lineTo(1.7, y + 0.38);
    path.lineTo(0, y - 0.39);
    path.lineTo(-1.7, y + 0.38);
    path.closePath();
    marks.push(path);
  }
  const mesh = new THREE.Mesh(new THREE.ShapeGeometry(marks), glow(kit, 0xffdb46));
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(0, DECK_Y + 0.035, z);
  group.add(mesh);
}

export const deckJump = registerTrackPiece({ id: 'tide_kt_deck_jump', label: 'Ship-Deck Jump', fam: 'jumps', franchise: 'tide', surface: 'cobble', theme: 'wood', tags: TAGS,
  desc: 'Off one ship\'s deck over a gap of open sea and down onto the next deck', props: { gap: NP('Gap', 9, 3, 30, 0.5, 'Open water between the decks (m)'), height: NP('Lip height', 2.2, 1, 6, 0.1, 'Height of the take-off (m)') },
  geom: (p, O) => ({ segs: [
    // Give karts coming off slow sand enough runway to clear the open water.
    { ops: [O.line(4), O.line(4, { surf: 'boost' }), O.line(8, { rise: p.height, shape: 'kick', lip: 'trick' })], openEnd: false },
    { ops: [O.line(10, { rise: -(p.height * 0.55) }), O.line(6)], start: { p: [0, O.DECK_Y + p.height * 0.55, 16 + p.gap] }, openStart: false },
  ] }),
  decorColliders: (part,g)=>{
    const out=[];
    const gap=+part.props?.gap||9;
    for(const z of [8,24+gap]) out.push(ellipsoid(7,2.45,8,[0,-4.7,z]),box(14.4,0.4,14.4,[0,-1.1,z]));
    out.push(cyl(0.275,9,[7.5,0,4]));
    return out;
  },
  decorate: (part, kit) => { const d = kit.group(); launchMarks(kit, d, 6); const gap = +part.props?.gap || 9; for (const [z, L] of [[8, 16], [16 + gap + 8, 16]]) { const hull = kit.blob(7, C.darkwood, undefined, 1, 0.35, L / 14); hull.position.set(0, -4.7, z); d.add(hull); const band = kit.box(14.4, 0.4, L * 0.9, C.stripe); band.position.set(0, -1.1, z); d.add(band); } const m = kit.cyl(0.25, 0.3, 9, C.darkwood, 8); m.position.set(7.5, 0, 4); d.add(m); return d; } });

export const sandbarS = registerTrackPiece({ id: 'tide_kt_sandbar_s', label: 'Sandbar S-Curve', fam: 'water', franchise: 'tide', surface: 'sand', theme: 'sand', edgeL: 'open', tags: TAGS,
  desc: 'An S-bend over a sandbar barely above the sea: soft sand, water lapping both sides', props: { length: NP('Length', 32, 8, 120, 0.5, 'Length (m)'), offset: NP('Offset', 10, 0, 60, 0.5, 'Sideways shift (m)') },
  geom: (p, O) => ({ segs: [{ ops: [O.bez([p.offset, 0, p.length], 0)] }], water: { top: O.DECK_Y - 0.25 } }),
  decorate: (part, kit, g) => { const d = kit.group(); along(g, 4, (P, L, W, i) => { const c = coralBranch(kit, 0.6, i % 2 ? 'coral' : C.coral2, i + 2); put(c, P, L, (i % 2 ? 1 : -1) * (W / 2 + 1.2), -0.3); d.add(c); }); return d; } });

export const seaCave = registerTrackPiece({ id: 'tide_kt_sea_cave', label: 'Sea-Cave Run', fam: 'water', franchise: 'tide', surface: 'sand', theme: 'stone', edgeL: 'wall', tags: TAGS,
  desc: 'A straight through a flooded sea cave: water over the road (floaty hops), a rock roof and glowing anemones', props: { length: NP('Length', 30, 10, 120, 1, 'Length (m)'), depth: NP('Water depth', 6, 3, 20, 0.5, 'Water above the road (m)') },
  geom: (p, O) => ({ segs: [{ ops: [O.line(p.length, WET)] }], water: { top: O.DECK_Y + p.depth }, extras: [{ kind: 'seabed' }] }),
  decorColliders: (part, g) => { const out = []; const dep = +part.props?.depth || 6; along(g, Math.max(2, Math.round((+part.props?.length || 30) / 8)), (P, L, W) => out.push(archAcross(W + 4, dep + 3, 3, 1.2, [P[0], P[1] - 0.3, P[2]]))); return out; },
  decorate: (part, kit, g) => { const d = kit.group(); const dep = +part.props?.depth || 6; along(g, Math.max(2, Math.round((+part.props?.length || 30) / 8)), (P, L, W, i) => { const arch = kit.archX(W + 4, dep + 3, 3, 1.2, kit.soilInfo('rock')?.side || C.rock); put(arch, P, L, 0, -0.3); arch.rotation.y = Math.atan2(L[2], -L[0]) || 0; d.add(arch); const a = ball(kit, 0.25, glow(kit, i % 2 ? 0x7ff5e8 : 0xffb0e0, 1)); put(a, P, L, (i % 2 ? 1 : -1) * (W / 2 - 0.5), 0); d.add(a); }); return d; } });

export const seabedCurrent = registerTrackPiece({ id: 'tide_kt_seabed_current', label: 'Seabed Current', fam: 'water', franchise: 'tide', surface: 'sand', edgeL: 'open', tags: TAGS,
  desc: 'A sea-floor lane where a current shoves karts along (or, set negative, holds them back): ride the bubble streaks', props: { length: NP('Length', 30, 10, 120, 1, 'Length (m)'), force: NP('Current', 7, -14, 14, 0.5, 'Current speed along the road (m/s)') },
  geom: (p, O) => ({ segs: [{ ops: [O.line(p.length, { tags: { water: 1, current: 1 } })], current: p.force }], water: { top: O.DECK_Y + 5 }, extras: [{ kind: 'currentArrows', force: p.force }, { kind: 'seabed' }, { kind: 'kelp' }] }) });

export const cannonLaunch = registerTrackPiece({ id: 'tide_kt_cannon_launch', label: 'Cannon Barrel Launch', fam: 'jumps', franchise: 'tide', surface: 'tarmac', theme: 'metal', edgeL: 'wall', tags: TAGS,
  desc: 'Drive into a giant iron cannon barrel and kick out of its muzzle over a gap', props: { gap: NP('Gap', 10, 3, 30, 0.5, 'Gap after the muzzle (m)'), height: NP('Lip height', 2.6, 1, 6, 0.1, 'Height of the take-off (m)') },
  geom: (p, O) => ({ segs: [
    { ops: [O.line(6), O.line(4, { surf: 'boost' }), O.line(8, { rise: p.height, shape: 'kick', lip: 'trick' })], openEnd: false },
    { ops: [O.line(10, { rise: -(p.height * 0.55) }), O.line(6)], start: { p: [0, O.DECK_Y + p.height * 0.55, 18 + p.gap] }, openStart: false },
  ] }),
  decorColliders: (part,g)=>{
    const out=[];
    const r=(+part.props?.width||12)/2+0.4;
    const [roof]=archShell(2*(r-0.3),0,r-0.3,16,0.6,[0,0,9]);
    // The barrel continues underneath the deck. Mirror the shell instead
    // of closing its hollow middle with a cylinder collider.
    out.push(roof,{...roof,offset:[0,-roof.h,9],top:u=>1-roof.bottom(u),bottom:u=>1-roof.top(u)},
      cyl(1.2,2.4,[r+2.6,0,4]));
    return out;
  },
  decorate: (part, kit) => { const d = kit.group(); launchMarks(kit, d, 8); // The small prop cannon is capped at both ends. The drive-through version needs an open bore.
    const r=(+part.props?.width||12)/2+0.4;
    const shell=kit.mesh(new THREE.CylinderGeometry(r,r,16,40,1,true).rotateX(Math.PI/2),kit.mat(C.iron,{side:THREE.DoubleSide}));
    shell.position.z=9; d.add(shell);
    for(const z of [1,9,17]){
      const band=kit.mesh(new THREE.TorusGeometry(r,0.3,8,40),C.stripe);
      band.position.z=z; d.add(band);
    } const k = barrel(kit, 1.2, 2.4); k.position.set(r+2.6, 0, 4); d.add(k); return d; } });

export const whirlBowl = registerTrackPiece({ id: 'tide_kt_whirlpool_bowl', label: 'Whirlpool Bowl', fam: 'banks', franchise: 'tide', surface: 'tarmac', theme: 'stone', width: 16, edgeL: 'open', tags: TAGS,
  desc: 'A dish-shaped U-turn wrapped round a whirlpool: ride high for the fast line, drop low and the spray slows you', props: { dir: { type: 'select', label: 'Turns', options: ['left', 'right'], default: 'left' }, radius: NP('Radius', 22, 10, 80, 0.5, 'Radius (m)') },
  geom: (p, O) => ({ segs: [{ ops: [O.turn((p.dir === 'right' ? -1 : 1) * 180, p.radius)], prof: { kind: 'bowl' } }] }),
  decorate: (part, kit) => { const d = kit.group(); const R = +part.props?.radius || 22; const sgn = part.props?.dir === 'right' ? -1 : 1; for (let i = 0; i < 4; i++) { const t = kit.torus(R * 0.55 - i * 1.6, 0.25, kit.mat(i % 2 ? 0x9ff5ff : 0x1fa6a8, { transparent: true, opacity: 0.7 })); t.rotation.x = Math.PI / 2; t.position.set(sgn * R, -1.5 - i * 0.6, 0); t.castShadow = false; d.add(t); } return d; } });

export const wreckScrew = registerTrackPiece({ id: 'tide_kt_wreck_corkscrew', label: 'Shipwreck Corkscrew', fam: 'stunt', franchise: 'tide', surface: 'cobble', theme: 'wood', edgeL: 'rail', tags: TAGS,
  desc: 'The road rolls once through the bleached ribs of a wrecked hull: you drive upside down halfway', props: { length: NP('Length', 34, 16, 120, 1, 'Length (m)'), radius: NP('Radius', 6, 3, 16, 0.25, 'Spiral radius (m)') },
  geom: (p, O) => ({ segs: [{ ops: [O.line(2), O.helix(1, p.radius, p.length, 1), O.line(2)] }] }),
  decorate: (part, kit) => { const d = kit.group(); const L = +part.props?.length || 34, R = (+part.props?.radius || 6) + 3; for (let i = 0; i < 5; i++) { const rib = kit.torus(R, 0.3, 0xd8c9a8); rib.position.set(0, O0(R), 4 + (i * (L - 4)) / 4); d.add(rib); } return d; } });
function O0(R) { return DECK_Y - 0.3 - R; } // ribs centred on the corkscrew axis

export const KART_PIECES = [pierBoardwalk, deckJump, sandbarS, seaCave, seabedCurrent, cannonLaunch, whirlBowl, wreckScrew].filter(Boolean);

// ================================================================== full track: Low Tide Lap
// grid on the harbour quay -> pier boardwalk -> sandbar S over the shallows -> ship-deck jump -> whirlpool bowl -> sea-cave run ->
// seabed current back up the shore -> cannon launch -> wreck corkscrew -> home along the quay. Barrel Buggies on the grid.
export function lowTideLap() {
  const R = { surface: 'tarmac', theme: 'wood' };
  const list = [
    ['kt_grid', { ...R, length: 34, gridSlots: 8, edgeL: 'rail', edgeR: 'rail' }], ['tide_kt_pier_boardwalk', { length: 30 }],
    ['kt_curve_90_wide', { ...R, radius: 30 }], ['tide_kt_sandbar_s', { length: 32, offset: 8 }], ['tide_kt_deck_jump', { gap: 8, edgeL: 'rail', edgeR: 'rail' }],
    ['tide_kt_whirlpool_bowl', { radius: 22 }], ['kt_straight', { ...R, length: 12 }], ['kt_shore_ramp', { length: 22, depth: 4 }],
    ['tide_kt_sea_cave', { length: 30, depth: 6 }], ['tide_kt_seabed_current', { length: 48, force: 7 }], ['kt_shore_exit', { length: 22, depth: 4 }],
    ['kt_curve_90', { ...R, radius: 24 }], ['tide_kt_cannon_launch', { gap: 9 }], ['tide_kt_wreck_corkscrew', { length: 34 }], ['kt_straight', { ...R, length: 20, edgeL: 'rail', edgeR: 'rail' }],
    // A single cubic back to the grid folds over itself at both ends. Round the
    // headland, run back down the outside of the bay and swing into the grid.
    ['kt_hairpin', { ...R, radius: 18, dir: 'right', edgeL: 'rail', edgeR: 'rail' }],
    ['kt_straight_long', { ...R, length: 179, edgeL: 'rail', edgeR: 'rail' }],
    ['kt_hairpin', { ...R, radius: 46, dir: 'right', edgeL: 'rail', edgeR: 'rail' }],
  ];
  const { parts, lastOut } = layChain(list, { pos: [0, 6, 0], yaw: 0 }, 'lt');
  const close = closeChain(parts, lastOut, 'lt_close'); if (close) { close.props = { ...close.props, ...R }; parts.push(close); }
  const out = [...parts]; let n = 0;
  const add = (type, pos, o = {}) => { out.push({ id: 'ltx' + ++n, type, pos: pos.map(r3), rot: 0, yaw: r3(o.yaw || 0), scale: o.scale || [1, 1, 1], props: o.props || {} }); };
  const on = (idx, f, lat = 0, seg = 0) => { const p = parts[idx]; const s = pieceGeom(p)?.segs?.[seg]; if (!s) return null; const i = Math.round(f * (s.n - 1)); const q = [s.P[i][0] + s.L[i][0] * lat, s.P[i][1] + s.L[i][1] * lat, s.P[i][2] + s.L[i][2] * lat]; const t = dirToWorld(p, s.T[i]); return { pos: localToWorld(p, q), yaw: (Math.atan2(t[0], t[2]) * 180) / Math.PI }; };
  const g = on(0, 0.88); if (g) add('kart_race_controller', g.pos, { yaw: g.yaw, props: { trackName: 'Low Tide Lap', laps: 3, racers: 8, width: 16, rival: 'closer' } });
  for (const [i, f] of [[1, 0.5], [6, 0.5], [14, 0.5], [16, 0.35]]) { const q = on(i, f, 0); if (q) add('kart_item_row', [q.pos[0], q.pos[1] + 0.6, q.pos[2]], { yaw: q.yaw + 90, props: { count: 4, spacing: 2.6 } }); }
  { const q = on(9, 0.5, 0); if (q) add('kart_coin_line', [q.pos[0], q.pos[1] + 0.6, q.pos[2]], { yaw: q.yaw, props: { count: 6, shape: 'zigzag' } }); }
  // the bay: a sea under everything, sand cays, palms, a lighthouse and the harbour by the grid
  let mn = [Infinity, Infinity], mx = [-Infinity, -Infinity];
  for (const p of parts) for (const s of pieceGeom(p)?.segs || []) for (let i = 0; i < s.n; i += 4) { const w = localToWorld(p, s.P[i]); mn = [Math.min(mn[0], w[0]), Math.min(mn[1], w[2])]; mx = [Math.max(mx[0], w[0]), Math.max(mx[1], w[2])]; }
  const cx = (mn[0] + mx[0]) / 2, cz = (mn[1] + mx[1]) / 2, sx = mx[0] - mn[0] + 120, sz = mx[1] - mn[1] + 120;
  add('tide_seabed_floor', [cx, -14, cz], { scale: [r3(sx / 10), 1, r3(sz / 10)] });
  add('water_sea', [cx, 4.4, cz], { props: { color: '#1fa6a8' } });
  let seed = 11; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 18; i++) { const x = mn[0] - 40 + rnd() * (sx - 30), z = mn[1] - 40 + rnd() * (sz - 30); let near = false; for (const p of parts) { if (Math.hypot(p.pos[0] - x, p.pos[2] - z) < 26) { near = true; break; } } if (near) continue; const k = rnd(); add(k < 0.45 ? 'tide_sand_cay' : k < 0.8 ? 'tide_rock_islet' : 'tide_palm', [x, k < 0.8 ? 3.6 : 4.4, z], { scale: k < 0.45 ? [2, 1, 2] : [1.5, 1.5, 1.5] }); }
  { const k = on(0, 0.4, -18); if (k) { add('kart_grandstand', [k.pos[0], k.pos[1] - DECK_Y, k.pos[2]], { yaw: k.yaw + 90, props: { length: 18 } }); add('tide_lighthouse', [k.pos[0] - 10, k.pos[1] - DECK_Y - 3, k.pos[2] + 14], { yaw: k.yaw }); add('tide_jolly_flag', [k.pos[0] + 6, k.pos[1] - DECK_Y, k.pos[2] - 8], { yaw: k.yaw }); } }
  { const k = on(0, 0.3, 0); if (k) add('start', [k.pos[0], k.pos[1] + 0.5, k.pos[2]], { yaw: k.yaw }); }
  { const k = on(0, 0.15, 4); if (k) add('tide_vh_barrel_buggy', [k.pos[0], k.pos[1] + 0.3, k.pos[2]], { yaw: k.yaw }); }
  return {
    version: 1, name: 'Brinebeard Bay: Low Tide Lap', franchise: 'tide',
    settings: { sky: 'day', killY: -40, timeLimit: 0, gravity: 1, kits: { kart: true }, objectives: [{ type: 'race', label: 'Finish the Low Tide Lap in the top 3' }], objectiveMode: 'all' },
    ext: { v: 3, kart: { track: { name: 'Low Tide Lap' } } }, parts: out,
  };
}
void THREE; void kelpStrand; void rope;
