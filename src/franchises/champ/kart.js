import { box, cyl } from '../../collision/shapes.js';
import { beam, place } from '../../collision/trackSolids.js';
// champ Wave 4B kart layer: eight REAL track pieces (registerTrackPiece: the kart kit bakes them, karts drive on them, Next piece /
// Snap / Close the loop / Track Doctor know them), two rides (defineVehicle) and the full stadium track "Champions' Circuit".
//   Stadium Home Straight  grid slots + the finish line between two grandstands and a scoreboard
//   Running-Track Bend     a 180 on springy tartan (rubber surface: karts hop on every bump) with painted lanes
//   Hurdle Strip           a straight of hurdle humps, each with a trick lip: time a trick on every one for boosts
//   Ski-Jump Glide         drop down the in-run, launch off a kite lip and glide over a gap to the landing slope
//   Skate-Park Snake       an S-bend carved as a halfpipe: ride the walls, carry speed through
//   Ice Rink Chicane       a tight S on ice inside rink boards (bumper edges): slide, bounce, keep it neat
//   Pit Lane Split         the road splits: a short straight main lane or the longer pit lane with a boost strip, rejoining
//   Podium Climb           three stepped rises (3rd, 2nd, 1st) under a medal arch, then a drop: big air off the top step
// Rides: Podium Racer (kart, kite trait: the pennant spoiler opens as a kite on any jump) and the CLASS-UNIQUE Stadium Blimp (airship
// with engines: the broadcast blimp; fly over the stadium, steer by height and the engines).
import { registerTrackPiece, layChain, closeChain, pieceGeom, localToWorld, dirToWorld, DECK_Y } from '../../parts/kit_kart_track.js';
import { defineVehicle } from '../../systems/vehicles/index.js';
import { BUILDERS } from '../../systems/vehicles/models.js';
import { C, trophyCup, pole } from './models.js';

const r3 = (v) => Math.round(v * 1000) / 1000;
const NP = (label, d, min, max, step = 0.5, tip) => ({ type: 'number', label, default: d, min, max, soft: [min, max], hard: [min, max], step, tip });
const DIR = { type: 'select', label: 'Turns', options: ['left', 'right'], default: 'left' };
const TAGS = ['champ', 'sports', 'stadium'];
const sg = (p) => (p.dir === 'right' ? -1 : 1);
const glow = (kit, c, k = 0.8) => kit.mat(c, { emissive: c, emissiveIntensity: k });
// decoration helper: points along a segment of the baked geometry (piece-local)
function along(geom, n, fn, seg = 0) { const s = geom?.segs?.[seg]; if (!s) return; for (let i = 0; i < n; i++) { const k = Math.round(((i + 0.5) / n) * (s.n - 1)); fn(s.P[k], s.L[k], s.W[k], i, s.T[k]); } }
const put = (o, P, L, lat, dy = 0) => { o.position.set(P[0] + L[0] * lat, P[1] + L[1] * lat + dy, P[2] + L[2] * lat); return o; };
const face = (o, T) => { o.rotation.y = Math.atan2(T[0], T[2]); return o; };

function stand(kit, len, rows = 4) { // a little grandstand block, front faces +x
  const g = kit.group(); for (let i = 0; i < rows; i++) { const s = kit.box(1.2, 0.7 + i * 0.7, len, i % 2 ? C.foam : C.navy); s.position.set(i * 1.2, 0, 0); g.add(s); }
  for (let i = 0; i < Math.floor(len / 1.6); i++) for (let r = 0; r < rows; r++) { const fan = kit.sphere(0.26, [C.red, C.yellow, C.lime, C.pink, C.chalk][(i + r * 2) % 5]); fan.position.set(r * 1.2, 0.95 + r * 0.7, -len / 2 + 0.8 + i * 1.6); g.add(fan); }
  const roof = kit.box(rows * 1.2 + 0.6, 0.15, len + 0.4, C.chalk); roof.position.set((rows - 1) * 0.6, rows * 0.7 + 2.2, 0); g.add(roof); return g;
}
function floodlight(kit, h = 12) { const g = kit.group(); g.add(kit.cyl(0.18, 0.28, h, C.silver, 8)); const head = kit.box(2, 1.2, 0.3, C.black); head.position.y = h; g.add(head); for (let i = 0; i < 6; i++) { const l = kit.box(0.5, 0.4, 0.06, 0xfff8d0, { emissive: 0xfff8d0, emissiveIntensity: 1.2 }); l.position.set(-0.6 + (i % 3) * 0.6, h + 0.2 + Math.floor(i / 3) * 0.5, 0.17); g.add(l); } return g; }

export const homeStraight = registerTrackPiece({ id: 'champ_kt_home_straight', label: 'Stadium Home Straight', fam: 'basics', franchise: 'champ', surface: 'tarmac', theme: 'metal', edgeL: 'wall', width: 14, tags: TAGS,
  desc: 'Grid slots and the finish line between two grandstands, a scoreboard and floodlights: start a race here', props: { length: NP('Length', 36, 20, 120, 1, 'Length (m)'), gridSlots: NP('Grid slots', 8, 2, 12, 1, 'Starting places') },
  geom: (p, O) => ({ segs: [{ ops: [O.line(p.length, { tags: { grid: 1 } })] }], extras: [{ kind: 'grid', slots: p.gridSlots, stagger: 1, s: p.length - 4 }] }),
  decorColliders: (part,g)=>{
    const out=[];
    const len=Math.min(30,(+part.props?.length||36)-4);
    along(g,1,(P,L,W)=>{
      for(const sx of [-1,1]){
        for(let i=0;i<4;i++) out.push(box(1.2,0.7*(i+1),len,place(P,L,sx*(W/2+2.2+i*1.2),-0.4)));
        out.push(box(5.4,0.15,len+0.4,place(P,L,sx*(W/2+4),4.6)));
      }
      out.push(box(8,4,0.4,place(P,L,W/2+4,9)));
    });
    along(g,2,(P,L,W)=>{
      for(const sx of [-1,1])out.push(cyl(0.23,12,place(P,L,sx*(W/2+7),-0.4)),box(2,1.2,0.3,place(P,L,sx*(W/2+7),11.6)));
    });
    return out;
  },
  decorate: (part, kit, g) => { const d = kit.group(); const L = +part.props?.length || 36; along(g, 1, (P, Lx, W, i, T) => { for (const sx of [-1, 1]) { const s = face(stand(kit, Math.min(30, L - 4)), T); const a = s.rotation.y; if ((Math.cos(a) * Lx[0] - Math.sin(a) * Lx[2]) * sx < 0) s.rotation.y += Math.PI; put(s, P, Lx, sx * (W / 2 + 2.2), -0.4); d.add(s); }
    const sb = kit.box(8, 4, 0.4, C.black); face(sb, T); put(sb, P, Lx, W / 2 + 4, 9); d.add(sb); const sc = kit.box(7.2, 3.2, 0.1, C.gold, { emissive: 0x553300 }); face(sc, T); put(sc, P, Lx, W / 2 + 4, 9.4); sc.position.y += 0.4; d.add(sc); });
    along(g, 2, (P, Lx, W, i, T) => { for (const sx of [-1, 1]) { const f = face(floodlight(kit), T); put(f, P, Lx, sx * (W / 2 + 7), -0.4); d.add(f); } }); return d; } });

export const runningBend = registerTrackPiece({ id: 'champ_kt_running_bend', label: 'Running-Track Bend', fam: 'banks', franchise: 'champ', surface: 'rubber', theme: 'tile', edgeL: 'kerb', width: 16, tags: TAGS,
  desc: 'A U-turn on springy tartan with painted lanes: karts hop on every bump, so take the bend smoothly', props: { dir: DIR, radius: NP('Radius', 24, 12, 80, 0.5, 'Radius (m)'), angle: NP('Angle', 180, 45, 270, 5, 'How far it turns (degrees)') },
  geom: (p, O) => ({ segs: [{ ops: [O.turn(sg(p) * p.angle, p.radius, { bank: sg(p) * 8 })] }] }),
  decorate: (part, kit, g) => { const d = kit.group(); along(g, 16, (P, L, W, i, T) => { for (let k = 1; k < 4; k++) { const ln = kit.box(0.08, 0.03, 1.2, C.chalk); face(ln, T); put(ln, P, L, -W / 2 + (k * W) / 4, 0.02); d.add(ln); } }); return d; } });

export const hurdleStrip = registerTrackPiece({ id: 'champ_kt_hurdle_strip', label: 'Hurdle Strip', fam: 'elevation', franchise: 'champ', surface: 'tarmac', theme: 'tile', edgeL: 'rail', tags: TAGS,
  desc: 'A straight of hurdle humps, each ending in a trick lip: trick off every one for a chain of boosts', props: { hurdles: NP('Hurdles', 4, 1, 10, 1, 'Number of humps'), spacing: NP('Spacing', 9, 6, 20, 0.5, 'Run-up between humps (m)'), height: NP('Hump height', 0.8, 0.3, 2, 0.05, 'Height of each hurdle hump (m)') },
  geom: (p, O) => { const ops = []; for (let i = 0; i < p.hurdles; i++) ops.push(O.line(p.spacing), O.line(2.5, { rise: p.height, shape: 'kick', lip: 'trick' }), O.line(3, { rise: -p.height })); ops.push(O.line(4)); return { segs: [{ ops }] }; },
  decorate: (part, kit, g) => { const d = kit.group(); const n = Math.round(+part.props?.hurdles || 4); along(g, n * 2, (P, L, W, i, T) => { if (i % 2) return; for (const sx of [-1, 1]) { const h = kit.group(); h.add(kit.box(0.08, 1, 0.08, C.chalk)); const bar = kit.box(1.4, 0.18, 0.08, C.track); bar.position.set(-0.7 * sx, 0.9, 0); h.add(bar); face(h, T); put(h, P, L, sx * (W / 2 + 1), -0.2); d.add(h); } }); return d; } });

export const skiJump = registerTrackPiece({ id: 'champ_kt_ski_jump', label: 'Ski-Jump Glide', fam: 'jumps', franchise: 'champ', surface: 'snow', theme: 'snow', edgeL: 'rail', tags: TAGS,
  desc: 'Climb the jump hill, launch off a kite lip and glide over the gap to the landing slope: kite karts fly furthest', props: { gap: NP('Gap', 14, 6, 34, 0.5, 'Gap before the landing (m)'), height: NP('Hill height', 5, 2, 12, 0.25, 'Height of the jump hill (m)') },
  geom: (p, O) => ({ segs: [
    { ops: [O.line(4), O.line(22, { rise: p.height, shape: 'kick', lip: 'kite' })], openEnd: false },
    { ops: [O.line(18, { rise: -p.height * 0.6 }), O.line(6)], start: { p: [0, O.DECK_Y + p.height * 0.6, 26 + p.gap] }, openStart: false },
  ] }),
  decorate: (part, kit) => { const d = kit.group(); const gap = +part.props?.gap || 14, h = +part.props?.height || 5; const t = kit.box(3, h + 4, 3, C.chalk); t.position.set(8.5, -2, 24); d.add(t); const roof = kit.box(3.4, 0.3, 3.4, C.track); roof.position.set(8.5, h + 2, 24); d.add(roof);
    for (const sx of [-1, 1]) for (let i = 0; i < 4; i++) { const f = kit.box(0.08, 1.4, 0.9, i % 2 ? C.track : C.foam); f.position.set(sx * 7.5, DECK_Y + h * 0.6 - i * 1.1, 30 + gap + i * 4); d.add(f); } return d; } });

export const skateSnake = registerTrackPiece({ id: 'champ_kt_skate_snake', label: 'Skate-Park Snake', fam: 'stunt', franchise: 'champ', surface: 'tarmac', theme: 'stone', edgeL: 'open', width: 16, tags: TAGS,
  desc: 'A snaking slalom carved as a concrete halfpipe: swing out and back, riding high on the walls to carry speed', props: { dir: DIR, length: NP('Length', 40, 20, 100, 1, 'Length (m)'), offset: NP('Swing', 8, 0, 30, 0.5, 'How far it swings out (m); it comes back to its own line') },
  geom: (p, O) => ({ segs: [{ ops: [O.bez([sg(p) * p.offset, 0, p.length / 2], 0), O.bez([-sg(p) * p.offset, 0, p.length / 2], 0)], prof: { kind: 'halfpipe', r: 3.5 } }] }),
  decorColliders: (part,g)=>{
    const out=[];
    along(g,4,(P,L,W,i)=>out.push(cyl(0.5,0.8,place(P,L,(i%2?1:-1)*(W/2+2.5),-0.2))));
    return out;
  },
  decorate: (part, kit, g) => { const d = kit.group(); along(g, 4, (P, L, W, i) => { const c = kit.cyl(0.5, 0.5, 0.8, [C.track, C.yellow, C.foam, C.lime][i], 10); put(c, P, L, (i % 2 ? 1 : -1) * (W / 2 + 2.5), -0.2); d.add(c); }); return d; } });

export const iceChicane = registerTrackPiece({ id: 'champ_kt_ice_chicane', label: 'Ice Rink Chicane', fam: 'basics', franchise: 'champ', surface: 'ice', theme: 'ice', edgeL: 'bumper', tags: TAGS,
  desc: 'A tight S on rink ice inside padded boards: slide through, bounce off the boards, mini-turbos charge on ice', props: { dir: DIR, length: NP('Length', 30, 14, 80, 1, 'Length (m)'), offset: NP('Offset', 10, 4, 30, 0.5, 'Sideways shift (m)') },
  geom: (p, O) => ({ segs: [{ ops: [...O.laneShift(sg(p) * p.offset, p.length / 2), ...O.laneShift(-sg(p) * p.offset, p.length / 2)] }] }),
  decorate: (part, kit, g) => { const d = kit.group(); along(g, 2, (P, L, W, i, T) => { const net = kit.group(); const fr = kit.box(1.8, 1.2, 0.1, C.track); net.add(fr); const m = kit.box(1.6, 1, 0.9, C.net); m.position.z = -0.5; net.add(m); face(net, T); put(net, P, L, (i ? 1 : -1) * (W / 2 + 2), -0.1); d.add(net); }); return d; } });

export const pitLane = registerTrackPiece({ id: 'champ_kt_pit_lane', label: 'Pit Lane Split', fam: 'splits', franchise: 'champ', surface: 'tarmac', theme: 'metal', edgeL: 'wall', width: 14, tags: TAGS,
  desc: 'The road splits: the short main lane, or the longer pit lane with a boost strip past the garages; both rejoin', props: { length: NP('Length', 40, 30, 100, 1, 'Length of the split (m)'), swing: NP('Pit swing', 8, 4, 20, 0.5, 'How far the pit lane swings out (m)') },
  geom: (p, O) => { const bw = p.width * 0.5, L = p.length; return { segs: [
    { ops: [O.line(6)], name: 'trunk', openEnd: false },
    { ops: [O.line(L)], start: { p: [-bw / 2, O.DECK_Y, 6] }, width: bw, name: 'main', role: 'main', openStart: false, openEnd: false, edgeL: 'wall' },
    { ops: [...O.laneShift(p.swing, 10), O.line(L - 20, { tags: { strip: 1 }, surf: 'strip' }), ...O.laneShift(-p.swing, 10)], start: { p: [bw / 2, O.DECK_Y, 6] }, width: bw, name: 'pit', role: 'branch', openStart: false, openEnd: false, edgeR: 'wall' },
    { ops: [O.line(6)], start: { p: [0, O.DECK_Y, 6 + L] }, name: 'exit', openStart: false },
  ] }; },
  decorColliders: (part,g)=>{
    const out=[];
    along(g,4,(P,L,W,i,T)=>out.push(beam(5,3.6,4,place(P,L,W/2+3.5,-0.3),Math.atan2(T[0],T[2]))),2);
    return out;
  },
  decorate: (part, kit, g) => { const d = kit.group(); along(g, 4, (P, L, W, i, T) => { const gar = kit.box(5, 3.6, 4, i % 2 ? C.chalk : C.silver); face(gar, T); put(gar, P, L, W / 2 + 3.5, -0.3); d.add(gar); const door = kit.box(3.6, 2.6, 0.1, [C.track, C.foam, C.gold, C.lime][i]); face(door, T); door.rotation.y -= Math.PI / 2; put(door, P, L, W / 2 + 0.95, -0.3); d.add(door); }, 2); return d; } });

export const podiumClimb = registerTrackPiece({ id: 'champ_kt_podium_climb', label: 'Podium Climb', fam: 'elevation', franchise: 'champ', surface: 'tarmac', theme: 'tile', edgeL: 'rail', tags: TAGS,
  desc: 'Three stepped rises, 3rd, 2nd then 1st, under a medal arch; fly off the top step for big air', props: { step: NP('Step height', 1.4, 0.5, 3, 0.1, 'Height of each podium step (m)') },
  geom: (p, O) => ({ segs: [{ ops: [O.line(4), O.line(5, { rise: p.step }), O.line(5), O.line(5, { rise: p.step }), O.line(5), O.line(5, { rise: p.step, shape: 'kick', lip: 'trick' }), O.line(14, { rise: -p.step * 3 }), O.line(5)] }] }),
  decorate: (part, kit) => { const d = kit.group(); const st = +part.props?.step || 1.4; for (const sx of [-1, 1]) { const p = pole(kit, DECK_Y + st * 3 + 6, 0.25, C.gold, C.chalk, 6); p.position.set(sx * 8, -0.3, 24); d.add(p); }
    const top = kit.box(16.5, 1.2, 0.8, C.navy); top.position.set(0, DECK_Y + st * 3 + 5.6, 24); d.add(top); for (let i = 0; i < 3; i++) { const m = kit.cyl(0.8, 0.8, 0.2, [C.gold, C.silver, C.clay][i], 20); m.rotation.x = Math.PI / 2; m.position.set(-4 + i * 4, DECK_Y + st * 3 + 6.2, 24.5); d.add(m); }
    const cup = trophyCup(kit, 1.6); cup.position.set(0, DECK_Y + st * 3 + 6.8, 24); d.add(cup); return d; } });

export const KART_PIECES = [homeStraight, runningBend, hurdleStrip, skiJump, skateSnake, iceChicane, pitLane, podiumClimb].filter(Boolean);

// ================================================================== rides
const racerRec = { id: 'champ_vh_podium_racer', label: 'Podium Racer', class: 'kart', franchise: 'champ', model: { style: 'sprocket', c: C.gold, a: C.navy },
  stats: { top: 21, acc: 3.2, turn: 1.9, mass: 4, hull: 4 }, traits: ['kite'], tier: 1, tags: ['champ', 'kart', 'race', 'trophy', 'kite'],
  description: 'Podium Racer: a gold trophy-cup kart whose pennant spoiler opens into a kite on any jump (hold Jump to float). Made for ski-jumps and podium steps. Press Interact next to it to get in' };
export const podiumRacer = defineVehicle({ ...racerRec, buildMesh: (kit, part) => { const o = BUILDERS.kart(kit, racerRec.model, part, racerRec);
  for (const sx of [-1, 1]) { const h = kit.torus(0.22, 0.05, C.gold); h.rotation.y = Math.PI / 2; h.position.set(sx * 0.72, 0.45, 0.1); o.add(h); }
  const f = kit.box(0.9, 0.36, 0.03, C.track); f.position.set(0, 1.25, -1.05); o.add(f); const n = kit.box(0.3, 0.24, 0.04, C.chalk); n.position.set(0, 1.25, -1.03); o.add(n); return o; } });

const blimpRec = { id: 'champ_vh_stadium_blimp', label: 'Stadium Blimp', class: 'airship', franchise: 'champ', model: { style: 'blimp', c: C.chalk, a: C.foam, d: C.navy, t: C.gold },
  stats: {}, traits: ['engines'], tier: 2, tags: ['champ', 'blimp', 'broadcast', 'airship', 'class unique'], camScale: 1.3,
  description: 'Stadium Blimp: the broadcast blimp of the Champions\' league. Jump fires the burner (lift builds slowly), the engines give real steering, so you can cruise over the stands and drop onto any roof. Press Interact next to the gondola to climb in' };
export const stadiumBlimp = defineVehicle({ ...blimpRec, buildMesh: (kit, part) => { const o = BUILDERS.airship(kit, blimpRec.model, part, blimpRec);
  const sc = kit.box(0.06, 1.1, 3.2, C.black); sc.position.set(1.55, 3.1, 0); o.add(sc); const sc2 = sc.clone(); sc2.position.x = -1.55; o.add(sc2);
  for (const s of [sc, sc2]) { const l = kit.box(0.02, 0.7, 2.6, C.gold, { emissive: 0x664400, emissiveIntensity: 0.8 }); l.position.copy(s.position); l.position.x += Math.sign(s.position.x) * 0.04; o.add(l); } return o; } });
export const RIDES2 = [podiumRacer, stadiumBlimp].filter(Boolean);

// ================================================================== full track: Champions' Circuit
// a stadium oval: grid on the home straight -> running-track bend -> back straight (hurdle strip, pit lane split, podium climb,
// skate-park snake) -> running-track bend -> ice rink chicane -> ski-jump glide -> home (Close the loop fits the straight connector).
export function championsCircuit() {
  const list = [
    ['champ_kt_home_straight', { length: 36 }], ['champ_kt_running_bend', { radius: 26, angle: 180 }], ['champ_kt_hurdle_strip', { hurdles: 3 }],
    ['champ_kt_pit_lane', { length: 40 }], ['champ_kt_podium_climb', { step: 1.2 }], ['champ_kt_skate_snake', { length: 40, offset: 7 }],
    ['champ_kt_running_bend', { radius: 26, angle: 180 }], ['champ_kt_ski_jump', { gap: 12, height: 5 }], ['champ_kt_ice_chicane', { length: 30, offset: 7 }],
  ];
  const { parts, lastOut } = layChain(list, { pos: [0, 1, 0], yaw: 0 }, 'cc');
  const close = closeChain(parts, lastOut, 'cc_close'); if (close) parts.push(close);
  const out = [...parts]; let n = 0;
  const add = (type, pos, o = {}) => { out.push({ id: 'ccx' + ++n, type, pos: pos.map(r3), rot: 0, yaw: r3(o.yaw || 0), scale: o.scale || [1, 1, 1], props: o.props || {} }); };
  const on = (idx, f, lat = 0, seg = 0) => { const p = parts[idx]; const s = pieceGeom(p)?.segs?.[seg]; if (!s) return null; const i = Math.round(f * (s.n - 1)); const q = [s.P[i][0] + s.L[i][0] * lat, s.P[i][1] + s.L[i][1] * lat, s.P[i][2] + s.L[i][2] * lat]; const t = dirToWorld(p, s.T[i]); return { pos: localToWorld(p, q), yaw: (Math.atan2(t[0], t[2]) * 180) / Math.PI }; };
  const g = on(0, 0.9); if (g) add('kart_race_controller', g.pos, { yaw: g.yaw, props: { trackName: "Champions' Circuit", laps: 3, racers: 8, width: 14, rival: 'closer' } });
  for (const [i, f] of [[1, 0.5], [5, 0.5], [7, 0.3]]) { const q = on(i, f, 0); if (q) add('kart_item_row', [q.pos[0], q.pos[1] + 0.6, q.pos[2]], { yaw: q.yaw + 90, props: { count: 4, spacing: 2.6 } }); }
  { const q = on(2, 0.2, 0); if (q) add('kart_coin_line', [q.pos[0], q.pos[1] + 0.6, q.pos[2]], { yaw: q.yaw, props: { count: 6, shape: 'line' } }); }
  // the stadium: a turf infield under everything, trees and floodlights around
  let mn = [Infinity, Infinity], mx = [-Infinity, -Infinity], lo = Infinity;
  for (const p of parts) for (const s of pieceGeom(p)?.segs || []) for (let i = 0; i < s.n; i += 4) { const w = localToWorld(p, s.P[i]); mn = [Math.min(mn[0], w[0]), Math.min(mn[1], w[2])]; mx = [Math.max(mx[0], w[0]), Math.max(mx[1], w[2])]; lo = Math.min(lo, w[1]); }
  const cx = (mn[0] + mx[0]) / 2, cz = (mn[1] + mx[1]) / 2, sx = mx[0] - mn[0] + 80, sz = mx[1] - mn[1] + 80;
  add('ground_slab', [cx, 0.3, cz], { scale: [r3(sx / 8), 1, r3(sz / 8)], props: { style: 'grass' } });
  { const k = on(0, 0.3, 0); if (k) add('start', [k.pos[0], k.pos[1] + 0.5, k.pos[2]], { yaw: k.yaw }); }
  { const k = on(0, 0.12, 4); if (k) add('champ_vh_podium_racer', [k.pos[0], k.pos[1] + 0.3, k.pos[2]], { yaw: k.yaw }); }
  { const k = on(0, 0.5, -30); if (k) add('champ_vh_stadium_blimp', [k.pos[0], k.pos[1] + 14, k.pos[2]], { yaw: k.yaw }); }
  return {
    version: 1, name: "Champions' Circuit", franchise: 'champ',
    settings: { sky: 'day', killY: -30, timeLimit: 0, gravity: 1, kits: { kart: true }, objectives: [{ type: 'race', label: "Finish the Champions' Circuit in the top 3" }], objectiveMode: 'all' },
    ext: { v: 3, kart: { track: { name: "Champions' Circuit" } } }, parts: out,
  };
}
