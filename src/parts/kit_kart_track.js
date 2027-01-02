// Wave 3 stream W3-02 (Kart track and physics): palette parts of the kart track toolkit (CONTRACTS3 section 17, docs/design/kart.md
// sections 2, 3, 7, 8). Always loaded (app.js); the runtime lives in src/kits/kart/{track,physics}/ (chunk kit-kart) and reaches these
// defs only through the exports below. Nothing here imports src/kits/** statically (that would pull the chunk into app.js).
//
// What is here
//   * ~120 track pieces `kt_*`: ribbon pieces (straights, curves, hills, banks, loops, corkscrews, pipes, mag-rail, jumps, water,
//     splits) built by a turtle (ops line / turn / pitch / roll / helix / bez) into baked segments, plus prop pieces (pads and surface
//     patches, zones: updraft, wind ring, cannon, bounce cap, bumper post, spinner ring; hazards; scenery; markers).
//   * `kart_racer`: the drivable kart (body / wheels / kite choice with the six stats of kart.md section 7).
//   * Editor flow: selection actions "Next piece" (append snapped to the open end), "Snap to track", "Close the loop" (a fitted
//     connector), "Drive from here"; the code is lazy (src/kits/kart/track/editor.js, loaded on first use).
//   * Showcase level `showcase` (Pebble Ring: every family of piece on one closed circuit) and `starterTrack()` (one-click template).
//
// Exports used by the kit (src/kits/kart/**):
//   SURFACES, SURF (name -> id), FLAG (bit names), xsParams(prof, w), xsAt(xp, u, out)   cross-section math (flat / halfpipe / bowl / tube)
//   pieceGeom(part) -> {segs:[Seg], sockets:[Socket], zones:[Zone], extras}   local piece space (cached by props)
//     Seg = {P,T,U,L:[[x,y,z]], W:[full width], S:[arc length], n, len, flags:Uint16Array, surf:Uint8Array, kg, kn (curvatures),
//            prof:{kind,r}, edgeL, edgeR, verge, name, role:'main'|'branch'|'shortcut', open:{start, end}, gateBit?}
//     Socket = {type:'in'|'out', pos, t, u, w, seg}  (local);  Zone = {kind, pos, size:[w,h,d], yaw, ...data} (local)
//   pieceSockets(part) -> world sockets; KT_PIECES (palette metadata: id, family, label); KT_FAMILIES
//   KART_BODIES / KART_WHEELS / KART_KITES / DRIVER_CLASSES (stat deltas, traits), KART_STATS (names)
//   setKartCore(core) / getKartCore(): the physics module registers itself here at load; kart_racer.create() asks it.
//   registerTrackPiece(spec) / registerKartProp(def) / OPS (Wave 4: franchise track pieces), kartZoneOf(part, def?) (def fallback),
//   starterTrack(at, yaw) (balanced: closes on itself with a short straight connector; never self-overlapping), STARTER_CLOSE.
//   fx_kart: pieces end on their EXACT heading (trace() tangents), corkscrew spirals ease in / out (no 48 degree kink), coplanar
//   decks get a stable depth priority (deckPriority), surface 'snow' (appended: surface ids are indices).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import '../packs/heads/kart.js'; // G0.5: its editor registrations (selection actions, commands) live in the app-chunk head
import { sweepProfileGeo, pathPoints } from '../gfx/curvekit.js';
import { sweptSection } from '../collision/sweptSection.js';
import { ribbonColliders } from '../terrain/ribbon.js';
import { OWN_KARTS } from './ownKarts.js';
import { KART_MODELS, ownKartMesh } from '../gfx/kartModels.js';
import { flowProps, airWalls, PIPE_CUTS } from './kart_flow.js';
import { box, cyl, poly, sensor, waterVolume, archShell, surface } from '../collision/shapes.js';

// ================================================================== small vector helpers (arrays, three.js-free)
const DEG = Math.PI / 180;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const fin = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const vlen = (a) => Math.hypot(a[0], a[1], a[2]);
const norm = (a) => { const l = vlen(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
// Rodrigues: rotate v about unit axis k by angle a (right-handed)
function rot(v, k, a) {
  const c = Math.cos(a), s = Math.sin(a), d = dot(k, v), kx = cross(k, v);
  return [v[0] * c + kx[0] * s + k[0] * d * (1 - c), v[1] * c + kx[1] * s + k[1] * d * (1 - c), v[2] * c + kx[2] * s + k[2] * d * (1 - c)];
}
const smooth = (q) => q * q * (3 - 2 * q);
const r3 = (v) => Math.round(v * 1000) / 1000;
// signed angle from a to b about axis k (all unit-ish)
const signedAngle = (a, b, k) => Math.atan2(dot(cross(a, b), k), dot(a, b));

// ================================================================== surfaces (kart.md 2.9)
// top: top-speed factor, grip 0..1.2, offroad (boosts ignore the slowdown), style: soil style for the deck top, tint: kerb / pad colour
export const SURFACES = [
  { id: 'tarmac', label: 'Tarmac', top: 1, grip: 1, style: 'asphalt' },
  { id: 'cobble', label: 'Cobbles', top: 0.97, grip: 0.95, style: 'stone', rumble: 1 },
  { id: 'grass', label: 'Grass verge', top: 0.7, grip: 0.85, offroad: 1, style: 'grass', dust: 0x6cc24a },
  { id: 'sand', label: 'Sand', top: 0.6, grip: 0.8, offroad: 1, style: 'sand', dust: 0xe8cf8a },
  { id: 'mud', label: 'Mud', top: 0.55, grip: 0.7, offroad: 1, style: 'mud', dust: 0x6b4a2a, sticky: 2 },
  { id: 'ice', label: 'Ice', top: 1, grip: 0.35, style: 'ice', iceCharge: 1.5 },
  { id: 'rubber', label: 'Rubber', top: 1, grip: 1, style: 'candy', bounce: 0.55, hop: 2 },
  { id: 'tar', label: 'Tar', top: 0.45, grip: 1.2, offroad: 1, style: 'lava', cancelBoost: 1, dust: 0x222222 },
  { id: 'glass', label: 'Glass', top: 1, grip: 1, style: 'crystal' },
  { id: 'cloud', label: 'Cloud', top: 1, grip: 1, style: 'cloud' },
  { id: 'rainbow', label: 'Rainbow', top: 1, grip: 1, style: 'neon' },
  { id: 'conveyor', label: 'Conveyor', top: 1, grip: 1, style: 'metal', conveyor: 8 },
  { id: 'boost', label: 'Boost pad', top: 1, grip: 1, style: 'neon', pad: 1 },
  { id: 'strip', label: 'Boost strip', top: 1, grip: 1, style: 'neon', strip: 1 },
  { id: 'kerb', label: 'Rumble kerb', top: 1, grip: 0.9, style: 'checker', rumble: 1 },
  { id: 'mag', label: 'Mag rail', top: 1, grip: 1, style: 'metal' },
  { id: 'snow', label: 'Snow', top: 0.9, grip: 0.8, style: 'snow', dust: 0xf4f8ff, powder: 1 }, // Wave 4 (w4_frost): packed snow, powder spray
  { id: 'path', label: 'Unpaved path', top: 0.96, grip: 0.9, style: 'dirt', dust: 0xc89a62 }, // a road all the same: a little looser, never a brake
];
export const SURF = Object.fromEntries(SURFACES.map((s, i) => [s.id, i]));
export const SURFACE_IDS = SURFACES.map((s) => s.id);
const PAINTABLE = ['tarmac', 'cobble', 'grass', 'sand', 'mud', 'ice', 'rubber', 'tar', 'glass', 'cloud', 'rainbow', 'conveyor', 'mag', 'snow'];
export const FLAG = { STICK: 1, MAG: 2, TRICK: 4, KITE: 8, WATER: 16, SKIM: 32, NORESPAWN: 64, GRID: 128, BOOST: 256, STRIP: 512, SHORTCUT: 1024, CURRENT: 2048, LIFT: 4096, FINISH: 8192 };
export const EDGES = ['rail', 'wall', 'bumper', 'kerb', 'verge', 'open', 'ghost'];
export const THEMES = ['auto', 'asphalt', 'stone', 'castle', 'candy', 'ice', 'neon', 'wood', 'metal', 'sand', 'cloud', 'crystal', 'paper', 'brick', 'jungle'];
export const DECK_Y = 0.35; // local height of the deck top above the part origin (the slab below sinks into the ground, never coplanar with it)
export const DECK_T = 0.6;

// ================================================================== cross-sections (physics + mesh share them)
// prof = {kind:'flat'|'halfpipe'|'bowl'|'tube', r?}. u = arc length across the surface (0 = centre, + = left, the ribbon R side).
// A half-pipe may have one wall (prof.side 1 left, -1 right) and may rise out of a flat road and settle into one (prof.rise, prof.settle:
// metres); q is how far it has risen at a place (easeAt). left / right: how far the surface reaches to either side, along itself.
export function easeAt(prof, s, len) {
  if (!prof?.rise && !prof?.settle) return 1;
  const a = prof.rise ? s / prof.rise : 1, b = prof.settle ? (len - s) / prof.settle : 1, t = clamp(Math.min(a, b), 0, 1); return t * t * (3 - 2 * t);
}
export function xsParams(prof, w, q = 1) {
  const k = prof?.kind || 'flat'; const h = w / 2, full = (o) => { o.left = o.right = o.umax; return o; };
  if (k === 'halfpipe') {
    const r = clamp(fin(prof.r, Math.min(4, w * 0.4)), 0.5, h * 0.95), phi = Math.max(0.01, (q * Math.PI) / 2), f = Math.max(0.25, h - r * Math.sin(phi)), o = full({ kind: k, f, r, phi, umax: f + r * phi, wrap: false });
    if (prof.side) { o.side = prof.side; if (prof.side > 0) o.right = h; else o.left = h; }
    return o;
  }
  if (k === 'bowl') { const phi = 50 * DEG, r = h / Math.sin(phi); return full({ kind: k, f: 0, r, phi, umax: r * phi, wrap: false }); }
  if (k === 'tube') return full({ kind: k, f: 0, r: h, phi: Math.PI, umax: h * Math.PI, wrap: true });
  return full({ kind: 'flat', f: h, r: 1, phi: 0, umax: h, wrap: false });
}
const xsOf = (s, i, w = s.W[i]) => xsParams(s.prof, w, easeAt(s.prof, s.S[i], s.len)); // at a sample of a piece
// -> out {l, y, dl, dy, k} (position in the (L, U) plane, unit tangent d/du, concave curvature k)
export function xsAt(x, u, out = {}) {
  if (x.wrap) { const P = 2 * x.umax; u = ((((u + x.umax) % P) + P) % P) - x.umax; }
  const a = Math.abs(u), sg = u < 0 ? -1 : 1;
  if (x.kind === 'flat' || a <= x.f || (x.side && sg !== x.side)) { out.l = u; out.y = 0; out.dl = 1; out.dy = 0; out.k = 0; return out; }
  const ph = Math.min(x.phi, (a - x.f) / x.r);
  out.l = sg * (x.f + x.r * Math.sin(ph)); out.y = x.r * (1 - Math.cos(ph)); out.dl = Math.cos(ph); out.dy = sg * Math.sin(ph); out.k = 1 / x.r;
  return out;
}

// ================================================================== the turtle (piece -> local centre line + frames)
// op constructors. Common options: rise (m, along the base up), shape ('smooth'|'linear'|'bump'|'waves'|'kick'|fn), waves (count),
// lat (m sideways), bank (deg, + tilts the left side down = into a left turn; {deg, in, out, hold}), w0 / w1 (width multipliers),
// tags {stick, mag, water, skim, norespawn, grid, current, lift, shortcut} , surf (surface id name), lip ('trick'|'kite').
const line = (L, o = {}) => ({ k: 'line', L, ...o });
const turn = (deg, R, o = {}) => ({ k: 'turn', a: deg * DEG, R, ...o });
const pitch = (deg, R, o = {}) => ({ k: 'pitch', a: deg * DEG, R, ...o });
const roll = (deg, L, o = {}) => ({ k: 'roll', a: deg * DEG, L, ...o });
const helix = (turns, r, L, dir, o = {}) => ({ k: 'helix', turns, r, L, dir, ...o });
const bez = (end, yawDeg = 0, o = {}) => ({ k: 'bez', end, yaw: yawDeg * DEG, ...o });
// Parallel lanes joined with equal opposite arcs. Even curvature prevents
// the folded inside edges of a short, tight cubic without moving the sockets.
function laneShift(offset, length) {
  if (Math.abs(offset) < 1e-5) return [line(length)];
  const radius = (length * length + offset * offset) / (4 * Math.abs(offset));
  const angle = 2 * Math.atan2(offset, length) / DEG;
  return [turn(angle, radius), turn(-angle, radius)];
}
const SHAPES = {
  linear: (q) => q, smooth, bump: (q) => (1 - Math.cos(2 * Math.PI * q)) / 2, kick: (q) => q * q, arch: (q) => Math.sin(Math.PI * q),
};
function shapeFn(o) {
  if (typeof o.shape === 'function') return o.shape;
  if (o.shape === 'waves') { const n = Math.max(1, o.waves || 3); return (q) => (1 - Math.cos(2 * Math.PI * n * q)) / 2; }
  return SHAPES[o.shape] || smooth;
}
function opLen(op) {
  switch (op.k) {
    case 'line': return Math.abs(op.L);
    case 'turn': case 'pitch': return Math.abs(op.a) * op.R + (op.rise ? Math.abs(op.rise) * 0.3 : 0);
    case 'roll': return Math.abs(op.L);
    case 'helix': return Math.hypot(op.L, 2 * Math.PI * op.r * op.turns);
    case 'bez': return vlen(op.end) * 1.25;
    default: return 1;
  }
}
const FLAGBIT = { stick: FLAG.STICK, mag: FLAG.MAG, water: FLAG.WATER, skim: FLAG.SKIM, norespawn: FLAG.NORESPAWN, grid: FLAG.GRID, current: FLAG.CURRENT, lift: FLAG.LIFT, shortcut: FLAG.SHORTCUT, boost: FLAG.BOOST, strip: FLAG.STRIP, finish: FLAG.FINISH };
// trace(ops, start) -> raw samples {P, Ub, bank, wm, flags, surf}
const HELIX_EASE = (q) => q - Math.sin(2 * Math.PI * q) / (2 * Math.PI); // e(0)=0, e(1)=1, e'(0)=e'(1)=0
function trace(ops, start, step = 0.5) {
  let p = [...start.p], t = norm(start.t), u = norm(start.u);
  const P = [[...p]], Ub = [[...u]], Tx = [[...t]], bank = [0], wm = [1], flags = [0], surf = [-1], lipAt = [];
  for (const op of ops) {
    const p0 = [...p], t0 = [...t], u0 = [...u], l0 = cross(u0, t0);
    const N = Math.max(2, Math.ceil(opLen(op) / step));
    const sh = shapeFn(op), rise = fin(op.rise, 0), lat = fin(op.lat, 0);
    let fl = 0; for (const k in (op.tags || {})) if (op.tags[k] && FLAGBIT[k]) fl |= FLAGBIT[k];
    const sid = op.surf != null && SURF[op.surf] != null ? SURF[op.surf] : -1;
    const bk = op.bank == null ? null : typeof op.bank === 'number' ? { deg: op.bank, in: 0.25, out: 0.25 } : { in: 0.25, out: 0.25, ...op.bank };
    const w0 = fin(op.w0, 1), w1 = fin(op.w1, w0);
    let pe = null, te = null, ue = null, m0 = null, m1 = null, D = 0;
    if (op.k === 'bez') {
      pe = add(p0, add(mul(l0, op.end[0]), add(mul(u0, op.end[1]), mul(t0, op.end[2]))));
      te = rot(t0, u0, op.yaw); ue = u0;
      if (op.endPitch) {
        const axis = cross(te, u0);
        te = rot(te,axis,op.endPitch*DEG); ue = rot(u0,axis,op.endPitch*DEG);
      }
      if (op.endRoll) ue = rot(ue,te,op.endRoll*DEG); D = vlen(sub(pe, p0)) * (op.tension ?? 1.0); m0 = mul(t0, D); m1 = mul(te, D);
    }
    // the op as a function of q in [0, 1] -> {pos, tb, ub} (turtle frame + rise / lat offsets); sampled below, and evaluated a hair
    // either side of each sample for an EXACT tangent (bakeSeg uses it at the piece's ends: a one-sided chord there tilts it by half a
    // sample, 0.65 degrees per 22 m curve, enough for a chain of pieces to miss its own start and fold a closing connector over itself)
    const at = (q) => {
      let pb = p0, tb = t0, ub = u0;
      switch (op.k) {
        case 'line': pb = add(p0, mul(t0, op.L * q)); break;
        case 'turn': { const sg = Math.sign(op.a) || 1; const c = add(p0, mul(l0, op.R * sg)); pb = add(c, rot(sub(p0, c), u0, op.a * q)); tb = rot(t0, u0, op.a * q); break; }
        case 'pitch': { const sg = Math.sign(op.a) || 1; const c = add(p0, mul(u0, op.R * sg)); const ax = mul(l0, -1); pb = add(c, rot(sub(p0, c), ax, op.a * q)); tb = rot(t0, ax, op.a * q); ub = rot(u0, ax, op.a * q); break; }
        case 'roll': pb = add(p0, mul(t0, op.L * q)); ub = rot(u0, t0, op.a * q); break;
        case 'helix': {
          // eased phase (e'(0) = e'(1) = 0): the road starts and ends its spiral heading straight on, instead of a 48 degree kink
          // where the straight lead-in met the spiral (karts arriving off the racing line hit the rail there and stuck)
          const e = op.ease === false ? q : HELIX_EASE(q);
          const ph = op.dir * 2 * Math.PI * op.turns * e;
          // road faces the helix axis: u = (axis - pos) / r
          pb = add(p0, add(mul(t0, op.L * q), add(mul(u0, op.r * (1 - Math.cos(ph))), mul(l0, op.r * Math.sin(ph)))));
          ub = sub(mul(u0, Math.cos(ph)), mul(l0, Math.sin(ph))); break;
        }
        case 'bez': {
          const q2 = q * q, q3 = q2 * q; const h00 = 2 * q3 - 3 * q2 + 1, h10 = q3 - 2 * q2 + q, h01 = -2 * q3 + 3 * q2, h11 = q3 - q2;
          pb = add(add(mul(p0, h00), mul(m0, h10)), add(mul(pe, h01), mul(m1, h11)));
          const d00 = 6 * q2 - 6 * q, d10 = 3 * q2 - 4 * q + 1, d01 = -6 * q2 + 6 * q, d11 = 3 * q2 - 2 * q;
          tb = norm(add(add(mul(p0, d00), mul(m0, d10)), add(mul(pe, d01), mul(m1, d11))));
          ub = norm(lerp3(u0, ue, smooth(q))); break;
        }
        default: break;
      }
      const d = add(mul(u0, rise * sh(q)), mul(l0, lat * smooth(q)));
      return { pos: add(pb, op.k === 'pitch' ? mul(l0, lat * smooth(q)) : d), tb, ub };
    };
    const EPS = 1e-4;
    const tanAt = (q, fb) => { const a = at(Math.max(0, q - EPS)).pos, b = at(Math.min(1, q + EPS)).pos; const d = sub(b, a); return vlen(d) > 1e-9 ? norm(d) : fb; };
    if (Tx.length === 1 && P.length === 1) Tx[0] = tanAt(0, Tx[0]);
    let tb = t0, ub = u0;
    for (let j = 1; j <= N; j++) {
      const q = j / N; const e = at(q); tb = e.tb; ub = e.ub;
      P.push(e.pos); Tx.push(tanAt(q, tb));
      Ub.push(ub);
      let b = 0; if (bk) { const ri = bk.hold === 'start' ? 1 : bk.in > 0 ? smooth(clamp(q / bk.in, 0, 1)) : 1; const ro = bk.hold === 'end' ? 1 : bk.out > 0 ? smooth(clamp((1 - q) / bk.out, 0, 1)) : 1; b = bk.deg * Math.min(ri, ro); }
      bank.push(b); wm.push(w0 + (w1 - w0) * smooth(q)); flags.push(fl); surf.push(sid);
    }
    if (op.lip) lipAt.push([P.length - 1, op.lip === 'kite' ? FLAG.KITE | FLAG.TRICK : FLAG.TRICK]);
    p = P[P.length - 1]; t = op.k === 'bez' ? te : tb; u = ub;
  }
  return { P, Ub, Tx, bank, wm, flags, surf, lipAt, end: { p, t, u } };
}
// bake raw samples into a Seg
function bakeSeg(raw, o) {
  const { P, Ub, bank, wm } = raw; const n = P.length;
  const S = new Array(n); S[0] = 0; for (let i = 1; i < n; i++) S[i] = S[i - 1] + vlen(sub(P[i], P[i - 1]));
  const T = new Array(n), U = new Array(n), L = new Array(n);
  for (let i = 0; i < n; i++) {
    // interior: central differences (the frames every piece's physics was tuned on); the two ENDS: the exact tangent from trace()
    // (a one-sided chord there is half a sample off, and the error accumulated along a chain of pieces until it missed its start)
    let t; if ((i === 0 || i === n - 1) && raw.Tx?.[i]) t = raw.Tx[i]; else { const a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)]; t = sub(b, a); }
    if (vlen(t) < 1e-6) t = i > 0 ? T[i - 1] : [0, 0, 1]; T[i] = norm(t);
    let u = sub(Ub[i], mul(T[i], dot(Ub[i], T[i]))); if (vlen(u) < 1e-4) u = i > 0 ? U[i - 1] : [0, 1, 0]; u = norm(u);
    let l = norm(cross(u, T[i]));
    const bk = bank[i] * DEG; if (bk) { const c = Math.cos(bk), s = Math.sin(bk); const u2 = norm(add(mul(u, c), mul(l, s))); l = norm(sub(mul(l, c), mul(u, s))); u = u2; }
    U[i] = u; L[i] = l;
  }
  const W = wm.map((m) => Math.max(2, o.width * m));
  const kg = new Float32Array(n), kn = new Float32Array(n);
  for (let i = 0; i < n; i++) { const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1); const ds = S[b] - S[a]; if (ds < 1e-6) continue; const dT = mul(sub(T[b], T[a]), 1 / ds); kg[i] = dot(dT, L[i]); kn[i] = dot(dT, U[i]); }
  const flags = new Uint16Array(n), surf = new Uint8Array(n);
  const base = SURF[o.surface] ?? 0;
  for (let i = 0; i < n; i++) { flags[i] = raw.flags[i] | (o.flags || 0); surf[i] = raw.surf[i] >= 0 ? raw.surf[i] : base; }
  for (const [i, bit] of raw.lipAt) for (let k = i; k >= 0 && S[i] - S[k] <= 1.6; k--) flags[k] |= bit;
  // stick: explicit, or automatic where the road leans past 55 degrees from world up (loops, corkscrews, wall rides, pipes)
  const stick = o.stick || 'auto';
  if (stick === 'always') for (let i = 0; i < n; i++) flags[i] |= FLAG.STICK;
  else if (stick === 'auto') {
    const want = new Uint8Array(n); for (let i = 0; i < n; i++) if ((U[i][1] < 0.57 && (kn[i] > 0.015 || Math.abs(L[i][1]) > 0.5 || U[i][1] < -0.2)) || (flags[i] & FLAG.MAG)) want[i] = 1; // concave or rolled: a steep convex drop (kicker back) never sticks
    if (o.prof?.kind === 'tube' || o.prof?.kind === 'halfpipe') want.fill(1);
    for (let i = 0; i < n; i++) if (want[i]) for (let k = i; k >= 0 && S[i] - S[k] <= 3; k--) flags[k] |= FLAG.STICK;
    for (let i = n - 1; i >= 0; i--) if (want[i]) for (let k = i; k < n && S[k] - S[i] <= 3; k++) flags[k] |= FLAG.STICK;
  } else for (let i = 0; i < n; i++) flags[i] &= ~FLAG.STICK;
  for (let i = 0; i < n; i++) if (flags[i] & FLAG.STICK) flags[i] |= FLAG.NORESPAWN;
  return { P, T, U, L, W, S, n, len: S[n - 1], flags, surf, kg, kn, prof: o.prof || { kind: 'flat' }, edgeL: o.edgeL, edgeR: o.edgeR, verge: o.verge ?? 2,
    name: o.name || 'main', role: o.role || 'main', open: { start: o.openStart !== false, end: o.openEnd !== false }, gateBit: o.gateBit ?? -1, wallH: o.wallH ?? 1.1 };
}

// ================================================================== props helpers
const numP = (label, def, soft, hard = soft, step = 0.5, tip) => ({ type: 'number', label, default: def, min: hard[0], max: hard[1], soft: [...soft], hard: [...hard], step, tip });
const selP = (label, options, def, tip) => ({ type: 'select', label, options, default: def, tip });
const boolP = (label, def, tip) => ({ type: 'bool', label, default: def, tip });
const COMMON = (o = {}) => ({
  width: numP('Width', o.width ?? 12, [6, 24], [4, 40], 0.5, 'Road width in metres (twelve karts race comfortably on 12 m)'),
  surface: selP('Surface', PAINTABLE, o.surface ?? 'tarmac', 'What the road is made of: grip and top speed come from it (grass, sand, mud and tar are off-road; ice is slippery)'),
  edgeL: selP('Left edge', EDGES, o.edgeL ?? 'kerb', 'Left side: rail, wall and bumper keep karts on; kerb and verge are rideable; open lets them fall off; ghost is an invisible wall'),
  edgeR: selP('Right edge', EDGES, o.edgeR ?? o.edgeL ?? 'kerb', 'Right side: rail, wall and bumper keep karts on; kerb and verge are rideable; open lets them fall off; ghost is an invisible wall'),
  verge: numP('Verge width', o.verge ?? 2.5, [0.5, 8], [0.5, 40], 0.5, 'Width of a grass verge edge (off-road: slower unless boosting)'),
  theme: selP('Theme', THEMES, 'auto', 'Look of walls, sides and supports (auto follows the surface)'),
  pitchIn: numP('Start slope', 0, [-90,90], [-90,90], 1, 'Entry angle. Snap sets this automatically.'),
  rollIn: numP('Start roll', o.rollIn ?? 0, [-180, 180], [-180, 180], 5, 'Rolls the whole piece about its entry; snapping sets it (180 = upside down after a twist)'),
  stick: selP('Stick to road', ['auto', 'always', 'never'], 'auto', 'Auto: karts cling wherever the road leans past 55 degrees (loops, corkscrews, wall rides) while fast enough'),
  supports: selP('Supports', ['auto', 'none'], o.supports ?? 'auto', 'Auto adds pillars under raised road down to the ground'),
  aiSpeed: numP('AI speed hint', 100, [40, 120], [20, 150], 5, 'Percent of top speed racers aim for here (100 = let them work it out)'),
});
const dirP = (d = 'left') => ({ dir: selP('Turns', ['left', 'right'], d, 'Which way the piece bends') });
const sgn = (p) => (p.dir === 'right' ? -1 : 1);
function trapShape(e) { e = clamp(e, 0.01, 0.45); const A = 1 - e; return (q) => (q < e ? (q * q) / (2 * e) / A : q > 1 - e ? 1 - ((1 - q) * (1 - q)) / (2 * e) / A : (q - e / 2) / A); }

// ================================================================== the track pieces (kart.md section 2)
// family ids drive the editor picker
export const KT_FAMILIES = [
  ['basics', 'Road', 'Straights, curves, chicanes, the start grid'], ['elevation', 'Hills', 'Ramps, crests, rollers, spirals, bridges'],
  ['banks', 'Banks', 'Banked and bowl turns, wall rides'], ['stunt', 'Stunts', 'Loops, corkscrews, pipes, twists, vertical walls'],
  ['mag', 'Mag-rail', 'Anti-gravity ribbons: karts cling to any angle'], ['jumps', 'Jumps & glide', 'Kickers, gaps, kite launches, cannons'],
  ['water', 'Water', 'Shores, underwater roads, currents, skim strips'], ['splits', 'Splits', 'Forks, merges, crossings, shortcuts, junctions'],
  ['pads', 'Pads & patches', 'Boost pads and surface paint on any road'], ['marks', 'Markers', 'Respawns, sectors, AI hints, banners'],
  ['hazards', 'Hazards', 'Timed obstacles with learnable rhythms'], ['scenery', 'Edges & scenery', 'Rails, tyre walls, stands, arches'],
];
const RIB = []; // ribbon pieces: {id, fam, label, desc, props, geom(p)}
const rib = (id, fam, label, desc, props, geom, more = {}) => RIB.push({ id, fam, label, desc, props, geom, ...more });
const one = (ops, o = {}) => ({ segs: [{ ops, ...o }] });

// ---- 2.1 road basics (16)
rib('kt_straight_short', 'basics', 'Short Straight', 'An 8 m straight: the filler piece', { length: numP('Length', 8, [2, 40], [1, 400], 0.5, 'Length (m)') }, (p) => one([line(p.length)]));
rib('kt_straight', 'basics', 'Straight', 'A 16 m straight road', { length: numP('Length', 16, [4, 80], [1, 400], 0.5, 'Length (m)') }, (p) => one([line(p.length)]));
rib('kt_straight_long', 'basics', 'Long Straight', 'A 40 m straight for top speed and slipstream battles', { length: numP('Length', 40, [16, 200], [1, 400], 1, 'Length (m)') }, (p) => one([line(p.length)]));
for (const [id, label, a, R, desc] of [
  ['kt_curve_15', 'Gentle Curve 15', 15, 40, 'A barely-there 15 degree bend'], ['kt_curve_30', 'Gentle Curve 30', 30, 32, 'A 30 degree sweeper'],
  ['kt_curve_45_wide', 'Wide Curve 45', 45, 40, 'A fast, wide 45 degree curve'], ['kt_curve_45_tight', 'Tight Curve 45', 45, 14, 'A tight 45 degree kink'],
  ['kt_curve_90_wide', 'Wide Curve 90', 90, 36, 'A wide right angle: flat out with a light drift'], ['kt_curve_90', 'Curve 90', 90, 22, 'A medium right angle: the classic drift corner'],
  ['kt_curve_90_tight', 'Tight Curve 90', 90, 12, 'A tight right angle: brake or drift hard'], ['kt_hairpin', 'Hairpin', 180, 12, 'A 180 degree hairpin: the best place for a Blaze mini-turbo'],
]) rib(id, 'basics', label, desc, { ...dirP(), angle: numP('Angle', a, [5, 360], [1, 720], 1, 'How far it turns (degrees)'), radius: numP('Radius', R, [6, 120], [4, 400], 0.5, 'Radius of the centre line (m)'), bank: numP('Bank', 0, [-20, 60], [-85, 85], 1, 'Tilt into the turn (degrees); negative tilts outward') },
  (p) => one([turn(sgn(p) * p.angle, p.radius, { bank: sgn(p) * p.bank })]));
rib('kt_s_bend', 'basics', 'S-Bend', 'Shifts the road sideways in a smooth S', { ...dirP(), length: numP('Length', 28, [8, 80], [4, 300], 0.5, 'Length (m)'), offset: numP('Offset', 10, [2, 40], [0, 200], 0.5, 'How far sideways it moves (m)') },
  (p) => one([bez([sgn(p) * p.offset, 0, p.length], 0)]));
rib('kt_chicane', 'basics', 'Chicane', 'Left-right-left flick that keeps the line', { ...dirP(), radius: numP('Radius', 16, [6, 60], [4, 200], 0.5, 'Bend radius (m)'), angle: numP('Flick', 30, [10, 60], [5, 80], 1, 'Angle of each flick (degrees)') },
  (p) => one([turn(sgn(p) * p.angle, p.radius), turn(-2 * sgn(p) * p.angle, p.radius), turn(sgn(p) * p.angle, p.radius)]));
rib('kt_taper_narrow', 'basics', 'Taper In', 'Road narrows: squeeze the pack', { length: numP('Length', 16, [6, 60], [2, 200], 0.5, 'Length (m)'), widthB: numP('End width', 7, [4, 24], [3, 40], 0.5, 'Width at the end (m)') },
  (p) => one([line(p.length, { w0: 1, w1: p.widthB / p.width })]));
rib('kt_taper_wide', 'basics', 'Taper Out', 'Road widens: room to overtake', { length: numP('Length', 16, [6, 60], [2, 200], 0.5, 'Length (m)'), widthB: numP('End width', 18, [6, 40], [3, 60], 0.5, 'Width at the end (m)') },
  (p) => one([line(p.length, { w0: 1, w1: p.widthB / p.width })]));
rib('kt_grid', 'basics', 'Start Grid', 'Start/finish straight with grid slots and the line (the race start gate goes on it)', { gridSlots: numP('Grid slots', 12, [2, 12], [1, 24], 1, 'How many starting boxes'), stagger: numP('Stagger', 3, [1.5, 6], [1, 12], 0.25, 'Gap between rows (m)'), length: numP('Length', 30, [16, 80], [10, 300], 1, 'Length (m)') },
  (p) => ({ segs: [{ ops: [line(p.length, { tags: { grid: 1 } })] }], extras: [{ kind: 'grid', slots: p.gridSlots, stagger: p.stagger, s: p.length - 4 }] }), { width: 14 });

// ---- 2.2 elevation (12)
const rampP = (rise, L) => ({ length: numP('Length', L, [6, 60], [2, 300], 0.5, 'Length (m)'), rise: numP('Rise', rise, [-20, 20], [-120, 120], 0.25, 'Height gained (m); negative goes down') });
rib('kt_ramp_up', 'elevation', 'Ramp Up', 'A smooth climb', rampP(4, 18), (p) => one([line(p.length, { rise: p.rise })]));
rib('kt_ramp_up_steep', 'elevation', 'Steep Ramp Up', 'A short, steep climb', rampP(6, 12), (p) => one([line(p.length, { rise: p.rise })]));
rib('kt_ramp_down', 'elevation', 'Ramp Down', 'A smooth descent', rampP(-4, 18), (p) => one([line(p.length, { rise: p.rise })]));
rib('kt_ramp_down_steep', 'elevation', 'Steep Ramp Down', 'A short, steep drop: hold on', rampP(-6, 12), (p) => one([line(p.length, { rise: p.rise })]));
rib('kt_crest', 'elevation', 'Crest', 'A hump: fast karts get light at the top', { length: numP('Length', 20, [6, 60], [2, 300], 0.5, 'Length (m)'), height: numP('Height', 2.2, [0.5, 8], [0.1, 40], 0.1, 'Height of the hump (m)') },
  (p) => one([line(p.length, { rise: p.height, shape: 'bump', lip: undefined })]));
rib('kt_dip', 'elevation', 'Dip', 'A dip that compresses the suspension', { length: numP('Length', 20, [6, 60], [2, 300], 0.5, 'Length (m)'), depth: numP('Depth', 2.2, [0.5, 8], [0.1, 40], 0.1, 'Depth of the dip (m)') },
  (p) => one([line(p.length, { rise: -p.depth, shape: 'bump' })]));
rib('kt_rollers', 'elevation', 'Rollers', 'A row of humps: pump them for speed', { length: numP('Length', 36, [12, 120], [4, 400], 1, 'Length (m)'), count: numP('Humps', 3, [1, 8], [1, 40], 1, 'Number of humps'), amp: numP('Height', 1.2, [0.2, 4], [0.05, 20], 0.1, 'Hump height (m)') },
  (p) => one([line(p.length, { rise: p.amp, shape: 'waves', waves: p.count })]));
rib('kt_climb_s', 'elevation', 'Climbing S', 'An S-bend that climbs as it snakes', { ...dirP(), radius: numP('Radius', 20, [8, 60], [4, 200], 0.5, 'Bend radius (m)'), rise: numP('Rise', 5, [-16, 16], [-80, 80], 0.25, 'Height gained (m)') },
  (p) => one([turn(sgn(p) * 60, p.radius, { rise: p.rise / 2 }), turn(-sgn(p) * 60, p.radius, { rise: p.rise / 2 })]));
for (const [id, label, down] of [['kt_spiral_up', 'Spiral Up', 1], ['kt_spiral_down', 'Spiral Down', -1]])
  rib(id, 'elevation', label, down > 0 ? 'Corkscrew climb: as many turns as you like (up to 12)' : 'Spiral descent: as many turns as you like (up to 12)', { ...dirP(), turns: numP('Turns', 1, [0.25, 12], [0.25, 40], 0.25, 'Full turns'), radius: numP('Radius', 18, [8, 60], [6, 200], 0.5, 'Radius (m)'), risePer: numP('Rise per turn', 8, [3, 16], [1, 60], 0.25, 'Height per full turn (m); keep it above the road height plus 4 m'), bank: numP('Bank', 12, [0, 45], [-60, 85], 1, 'Tilt into the turn (degrees)') },
    (p) => one([turn(sgn(p) * 360 * p.turns, p.radius, { rise: down * p.turns * p.risePer, shape: trapShape(0.25 / Math.max(1, p.turns * 2)), bank: { deg: sgn(p) * p.bank, in: 0.08, out: 0.08 } })]));
rib('kt_arch_bridge', 'elevation', 'Arch Bridge', 'A humped bridge over a gap or another road', { length: numP('Length', 32, [12, 120], [6, 400], 1, 'Span (m)'), height: numP('Height', 5, [1, 16], [0.5, 60], 0.25, 'Height at the middle (m)') },
  (p) => ({ segs: [{ ops: [line(p.length, { rise: p.height, shape: 'bump' })] }], extras: [{ kind: 'arch' }] }), { edgeL: 'rail' });
rib('kt_washboard', 'elevation', 'Washboard', 'Rumbling ripples: steady hands', { length: numP('Length', 20, [6, 60], [2, 200], 0.5, 'Length (m)'), ripples: numP('Ripples', 12, [4, 30], [1, 100], 1, 'Number of ripples') },
  (p) => one([line(p.length, { rise: 0.16, shape: 'waves', waves: p.ripples })]), { surface: 'cobble' });

// ---- 2.3 banking (9)
for (const [id, label, a, R, bank, desc] of [['kt_bank_45', 'Banked 45', 45, 24, 18, 'A banked 45 degree turn'], ['kt_bank_90', 'Banked 90', 90, 24, 24, 'A banked right angle: carry speed through'], ['kt_bank_180', 'Banked 180', 180, 24, 30, 'A banked U-turn'], ['kt_velodrome', 'Velodrome End', 180, 18, 42, 'Steep stadium banking: the high line is faster']])
  rib(id, 'banks', label, desc, { ...dirP(), angle: numP('Angle', a, [15, 360], [1, 720], 1, 'How far it turns (degrees)'), radius: numP('Radius', R, [8, 120], [4, 400], 0.5, 'Radius (m)'), bank: numP('Bank', bank, [0, 60], [-85, 85], 1, 'Tilt into the turn (degrees)') },
    (p) => one([turn(sgn(p) * p.angle, p.radius, { bank: sgn(p) * p.bank })]), id === 'kt_velodrome' ? { width: 16, edgeL: 'wall' } : {});
rib('kt_bowl_turn', 'banks', 'Bowl Turn', 'A dish-shaped U-turn: ride high for a faster line', { ...dirP(), angle: numP('Angle', 180, [45, 360], [1, 720], 1, 'How far it turns (degrees)'), radius: numP('Radius', 22, [10, 80], [6, 300], 0.5, 'Radius (m)') },
  (p) => one([turn(sgn(p) * p.angle, p.radius)], { prof: { kind: 'bowl' } }), { width: 16, edgeL: 'open' });
rib('kt_wallride', 'banks', 'Wall-Ride Curve', 'Banked almost vertical: karts cling while fast', { ...dirP(), angle: numP('Angle', 120, [30, 360], [1, 720], 1, 'How far it turns (degrees)'), radius: numP('Radius', 20, [10, 80], [6, 300], 0.5, 'Radius (m)'), bank: numP('Bank', 75, [50, 85], [0, 89], 1, 'Wall angle (degrees)') },
  (p) => one([turn(sgn(p) * p.angle, p.radius, { bank: { deg: sgn(p) * p.bank, in: 0.2, out: 0.2 } })]), { edgeL: 'rail' });
rib('kt_camber_twist', 'banks', 'Camber Twist', 'The road leans one way then levels again', { ...dirP(), length: numP('Length', 24, [8, 80], [4, 300], 0.5, 'Length (m)'), bank: numP('Lean', 30, [5, 60], [0, 85], 1, 'Most lean (degrees)') },
  (p) => one([line(p.length, { bank: { deg: sgn(p) * p.bank, in: 0.45, out: 0.45 } })]));
rib('kt_bank_esses', 'banks', 'Banked Esses', 'An S-bend whose banking flips with each turn', { ...dirP(), radius: numP('Radius', 22, [8, 80], [4, 300], 0.5, 'Radius (m)'), bank: numP('Bank', 20, [0, 50], [0, 80], 1, 'Bank of each turn (degrees)') },
  (p) => one([turn(sgn(p) * 45, p.radius, { bank: sgn(p) * p.bank }), turn(-sgn(p) * 45, p.radius, { bank: -sgn(p) * p.bank })]));
rib('kt_offcamber', 'banks', 'Off-Camber Curve', 'Banked the WRONG way: a deliberate test of nerve', { ...dirP(), angle: numP('Angle', 90, [15, 180], [1, 360], 1, 'How far it turns (degrees)'), radius: numP('Radius', 20, [8, 80], [4, 300], 0.5, 'Radius (m)'), bank: numP('Lean out', 14, [4, 30], [0, 60], 1, 'Outward lean (degrees)') },
  (p) => one([turn(sgn(p) * p.angle, p.radius, { bank: -sgn(p) * p.bank })]));

// ---- 2.4 stunts and 3D (13)
// Gravity runs are saved as a compact sequence in local road space.
// Lengths and radii are metres. Positive turns go left and positive pitch climbs.
export const gravityPresets = {
  'Sky bridge': 'line 12; pitch 60 14; line 15; pitch -60 14; line 20; pitch -60 14; line 15; pitch 60 14; line 12',
  'Ceiling run': 'line 10; roll 180 42; line 32; roll -180 42; line 10',
  'Wall slalom': 'line 12; roll 90 30; turn 45 22; turn -90 22; turn 45 22; roll -90 30; line 12',
  'Vertical switchback': 'line 10; pitch 90 16; line 22; pitch 90 16; line 30; roll 180 40; line 10',
  'Double spiral': 'line 12; spiral 2 12 86; line 12',
  'Sky loop': 'line 14; pitch 360 15 22; line 14',
  'Blank straight': 'line 24'
};
export function parseGravity(text, width = 12) {
  const rows = String(text || '').slice(0,4096).split(/[;\n]+/).map(x=>x.trim()).filter(Boolean);
  const steps = [], errors = [];
  let length = 0;
  if (!rows.length || rows.length > 48) errors.push('Use 1 to 48 steps per piece.');
  for (const row of rows.slice(0,48)) {
    const [name,...args] = row.toLowerCase().split(/\s+/);
    const [a,b,c=0] = args.map(Number);
    const bad = msg => errors.push('Step ' + (steps.length+1) + ' · ' + msg);
    let op;
    if (name==='line' && args.length===1 && a>=1 && a<=300) op=line(a);
    else if (name==='turn' && args.length===2 && Math.abs(a)>=1 && Math.abs(a)<=350 && b>=width/2+2 && b<=180) op=turn(a,b);
    else if (name==='pitch' && (args.length===2 || args.length===3) && Math.abs(a)>=1 && Math.abs(a)<=720 && b>=6 && b<=180 && Math.abs(c)<=150) op=pitch(a,b,{lat:c});
    else if (name==='roll' && args.length===2 && Math.abs(a)>=1 && Math.abs(a)<=720 && b>=Math.max(4,Math.abs(a)*width/108) && b<=300) op=roll(a,b);
    else if (name==='spiral' && args.length===3 && Number.isInteger(a) && Math.abs(a)>=1 && Math.abs(a)<=4 && b>=width/2+3 && b<=60 && c>=Math.abs(a)*(width+4)*2 && c<=400) op=helix(Math.abs(a),b,c,Math.sign(a));
    else { bad('Check angle, length and clearance for this width.'); break; }
    length += opLen(op) + Math.abs(op.lat || 0);
    if (length>1200) { bad('Start a new piece after 1,200 m.'); break; }
    steps.push(op);
  }
  return {steps,errors};
}
rib('kt_gravity_run','stunt','Gravity Run','Use Shape road to build a custom sequence of climbs, turns, twists and spirals. Each step follows the road’s current orientation.',{
  route: {type:'text',label:'Road steps',default:gravityPresets['Sky bridge'],tip:'Select Shape road for a live preview. Separate commands with semicolons.'},
  grip:selP('Gravity',['magnetic','speed'],'magnetic','Magnetic holds at low speed. Speed requires momentum.'),
  minSpeed:numP('Release speed',9,[0,24],[0,40],0.5,'Minimum speed for speed-based adhesion')
},p=>{
  const {steps}=parseGravity(p.route,p.width);
  const magnetic=p.grip!=='speed';
  return one(steps.length?steps:[line(12)],{stick:'always',minSpeed:magnetic?0:p.minSpeed,magnetic});
},{edgeL:'rail',supports:'none'});

rib('kt_loop', 'stunt', 'Loop', 'A full loop: keep above the minimum speed or peel off', { radius: numP('Radius', 9, [6, 40], [4, 120], 0.5, 'Loop radius (m)'), minSpeed: numP('Min speed', 9, [4, 16], [0, 40], 0.5, 'Below this speed karts peel off (m/s)') },
  (p) => ({ segs: [{ ops: [line(3), pitch(360, p.radius, { lat: p.width + 1.5 }), line(3)], minSpeed: p.minSpeed }], extras: [{ kind: 'loopFrame', r: p.radius }] }), { edgeL: 'rail' });
rib('kt_loop_tilted', 'stunt', 'Tilted Loop', 'A loop whose exit comes out well to the side', { radius: numP('Radius', 10, [6, 40], [4, 120], 0.5, 'Loop radius (m)'), offset: numP('Side offset', 14, [0, 40], [0, 120], 0.5, 'Extra sideways offset of the exit (m)'), minSpeed: numP('Min speed', 9, [4, 16], [0, 40], 0.5, 'Peel-off speed (m/s)') },
  (p) => ({ segs: [{ ops: [line(3), pitch(360, p.radius, { lat: p.width + 1.5 + p.offset }), line(3)], minSpeed: p.minSpeed }], extras: [{ kind: 'loopFrame', r: p.radius }] }), { edgeL: 'rail' });
for (const [id, label, dir] of [['kt_corkscrew_l', 'Corkscrew Left', 1], ['kt_corkscrew_r', 'Corkscrew Right', -1]])
  rib(id, 'stunt', label, 'The road spirals round its own axis: you drive upside down halfway', { length: numP('Length', 34, [16, 120], [8, 400], 1, 'Length (m)'), turns: numP('Turns', 1, [1, 4], [1, 12], 1, 'Full rolls'), radius: numP('Radius', 6, [3, 16], [2, 60], 0.25, 'Spiral radius (m)') },
    (p) => one([line(2), helix(p.turns, p.radius, p.length, dir), line(2)]), { edgeL: 'rail' });
rib('kt_barrel_tube', 'stunt', 'Barrel Tube', 'A closed tube: drive on the floor, the walls or the ceiling', { length: numP('Length', 30, [8, 120], [4, 400], 1, 'Length (m)') },
  (p) => one([line(p.length)], { prof: { kind: 'tube' } }), { width: 10, edgeL: 'open' });
rib('kt_halfpipe', 'stunt', 'Half-Pipe', 'An open U: ride high, drop in, trick off the lip', { length: numP('Length', 30, [8, 120], [4, 400], 1, 'Length (m)'), radius: numP('Wall radius', 4, [2, 10], [1, 30], 0.25, 'Radius of the curved walls (m)') },
  (p) => one([line(p.length)], { prof: { kind: 'halfpipe', r: p.radius } }), { width: 16, edgeL: 'open' });
// the successor's own (w, 27 December 2026: "half-pipes"; how they should feel is in the Kart racing plan); how a kart flies off its lip: kits/kart/drive/pipe.js
rib('kt_trick_pipe', 'stunt', 'Half-Pipe', 'Ride up a blue wall and fly off its lip, do a trick, and drop back in with a boost', {
  length: numP('Length', 48, [24, 120], [12, 400], 1, 'Length (m)'), bend: numP('Bend', 0, [-120, 120], [-360, 360], 5, 'How far it turns over its length (degrees); + turns left'),
  walls: selP('Walls', ['both', 'left', 'right'], 'both', 'A wall on both sides, or on one side with the road open on the other'), radius: numP('Wall height', 4.5, [3, 7], [2, 12], 0.25, 'Height of the walls (m)'),
  rise: boolP('Rises at the start', true, 'The walls grow out of a flat road. Switch it off to join it to the half-pipe before it'), settle: boolP('Settles at the end', true, 'The walls sink back into a flat road. Switch it off to join it to the half-pipe after it'),
}, (p) => { const ease = Math.min(p.length * 0.35, p.radius * 2.4); return { segs: [{ ops: [p.bend ? turn(p.bend, p.length / Math.abs(p.bend * DEG)) : line(p.length)], prof: { kind: 'halfpipe', r: p.radius, side: p.walls === 'left' ? 1 : p.walls === 'right' ? -1 : 0, rise: p.rise ? ease : 0, settle: p.settle ? ease : 0 } }], extras: [{ kind: 'airWalls' }] }; }, { width: 18, edgeL: 'open' });
rib('kt_pipe_curve', 'stunt', 'Pipe Curve', 'A tube that also turns', { ...dirP(), angle: numP('Angle', 90, [15, 360], [1, 720], 1, 'How far it turns (degrees)'), radius: numP('Radius', 24, [10, 80], [6, 300], 0.5, 'Radius (m)') },
  (p) => one([turn(sgn(p) * p.angle, p.radius)], { prof: { kind: 'tube' } }), { width: 10, edgeL: 'open' });
rib('kt_twist_180', 'stunt', 'Twist 180', 'The road rolls over: you leave it upside down (pair with Inverted Straight)', { ...dirP(), length: numP('Length', 26, [10, 80], [4, 300], 1, 'Length (m)') },
  (p) => one([roll(sgn(p) * 180, p.length)]), { edgeL: 'rail' });
rib('kt_inverted', 'stunt', 'Inverted Straight', 'A ceiling road (snaps upside down after a twist)', { length: numP('Length', 16, [4, 80], [1, 300], 0.5, 'Length (m)') },
  (p) => one([line(p.length)]), { rollIn: 180, edgeL: 'rail' });
rib('kt_wall_to_ceiling', 'stunt', 'Quarter Roll', 'A quarter roll from floor to wall (twice for the ceiling)', { ...dirP(), length: numP('Length', 18, [8, 60], [4, 200], 1, 'Length (m)') },
  (p) => one([roll(sgn(p) * 90, p.length)]), { edgeL: 'rail' });
rib('kt_helix_tower', 'stunt', 'Helix Tower', 'A stacked spiral with a clinging surface', { ...dirP(), turns: numP('Turns', 2, [1, 12], [0.5, 40], 0.5, 'Full turns'), radius: numP('Radius', 14, [8, 40], [6, 120], 0.5, 'Radius (m)'), risePer: numP('Rise per turn', 7, [4, 14], [2, 40], 0.25, 'Height per turn (m)') },
  (p) => one([turn(sgn(p) * 360 * p.turns, p.radius, { rise: p.turns * p.risePer, shape: trapShape(0.25 / Math.max(1, p.turns * 2)), bank: { deg: sgn(p) * 38, in: 0.06, out: 0.06 }, tags: { stick: 1 } })], { stick: 'always' }), { edgeL: 'wall', surface: 'mag' });
rib('kt_vertical_climb', 'stunt', 'Vertical Climb', 'Straight up a wall and over a rounded lip', { height: numP('Wall height', 10, [2, 40], [0, 200], 0.5, 'Straight vertical part (m)'), radius: numP('Lip radius', 6, [3, 16], [2, 60], 0.25, 'Radius of the curves (m)') },
  (p) => one([line(3), pitch(90, p.radius), line(p.height), pitch(-90, p.radius), line(3)], { stick: 'always' }), { edgeL: 'rail' });
rib('kt_vertical_dive', 'stunt', 'Vertical Dive', 'Over the edge and straight down', { height: numP('Wall height', 10, [2, 40], [0, 200], 0.5, 'Straight vertical part (m)'), radius: numP('Lip radius', 6, [3, 16], [2, 60], 0.25, 'Radius of the curves (m)') },
  (p) => one([line(3), pitch(-90, p.radius), line(p.height), pitch(90, p.radius), line(3)], { stick: 'always' }), { edgeL: 'rail' });

// ---- 2.5 mag-rail (6 ribbons + 2 props below)
const MAG = { tags: { mag: 1 }, surf: 'mag' };
rib('kt_mag_gate_in', 'mag', 'Mag Gate In', 'Wheels fold into hover pads: from here karts cling at any angle and bumps give boosts', { length: numP('Length', 14, [8, 40], [4, 120], 0.5, 'Length (m)') },
  (p) => ({ segs: [{ ops: [line(p.length * 0.45), line(p.length * 0.55, MAG)] }], extras: [{ kind: 'magGate', at: 0.45 }] }), { edgeL: 'rail' });
rib('kt_mag_gate_out', 'mag', 'Mag Gate Out', 'Hover pads fold away: back to normal driving', { length: numP('Length', 14, [8, 40], [4, 120], 0.5, 'Length (m)') },
  (p) => ({ segs: [{ ops: [line(p.length * 0.55, MAG), line(p.length * 0.45)] }], extras: [{ kind: 'magGate', at: 0.55 }] }), { edgeL: 'rail' });
rib('kt_mag_straight', 'mag', 'Mag Ribbon', 'Glowing anti-gravity ribbon', { length: numP('Length', 24, [8, 120], [2, 400], 1, 'Length (m)') }, (p) => one([line(p.length, MAG)]), { edgeL: 'ghost', surface: 'mag' });
rib('kt_mag_curve', 'mag', 'Mag Curve', 'Anti-gravity curve', { ...dirP(), angle: numP('Angle', 90, [15, 360], [1, 720], 1, 'How far it turns (degrees)'), radius: numP('Radius', 20, [8, 80], [4, 300], 0.5, 'Radius (m)'), bank: numP('Bank', 15, [0, 85], [-85, 85], 1, 'Bank (degrees)') },
  (p) => one([turn(sgn(p) * p.angle, p.radius, { ...MAG, bank: sgn(p) * p.bank })]), { edgeL: 'ghost', surface: 'mag' });
rib('kt_mag_wall', 'mag', 'Mag Wall', 'Roll up onto a vertical wall, race along it, roll back down', { ...dirP(), length: numP('Wall length', 16, [4, 80], [0, 300], 1, 'Length on the wall (m)') },
  (p) => one([roll(sgn(p) * 90, 12, MAG), line(p.length, MAG), roll(-sgn(p) * 90, 12, MAG)]), { edgeL: 'ghost', surface: 'mag' });
rib('kt_planetoid', 'mag', 'Planetoid Wrap', 'The road wraps right round a tiny planet', { radius: numP('Planet radius', 12, [6, 40], [4, 120], 0.5, 'Radius of the planet (m)') },
  (p) => ({ segs: [{ ops: [line(3, MAG), pitch(-360, p.radius, { ...MAG, lat: p.width + 2 }), line(3, MAG)] }], extras: [{ kind: 'planet', r: p.radius }] }), { edgeL: 'ghost', surface: 'mag' });

// ---- 2.6 jumps and glide (9 ribbons + 3 props below)
const kickOps = (p, lip) => [line(p.length * 0.35), line(p.ramp, { rise: p.height, shape: 'kick', lip }), line(0.6, { rise: -p.height, shape: 'linear' }), line(Math.max(1, p.length * 0.65 - p.ramp - 0.6))];
const kickP = (h, ramp, L) => ({ height: numP('Lip height', h, [0.4, 4], [0.1, 12], 0.1, 'Height of the kicker lip (m)'), ramp: numP('Ramp length', ramp, [2, 10], [1, 30], 0.25, 'Length of the slope (m)'), length: numP('Length', L, [10, 40], [6, 120], 0.5, 'Length of the piece (m)') });
rib('kt_kicker', 'jumps', 'Kicker Ramp', 'A small launch ramp: press Hop or Trick as you leave it for a trick boost', kickP(1.1, 4.5, 18), (p) => ({ segs: [{ ops: kickOps(p, 'trick') }], extras: [{ kind: 'kicker' }] }));
rib('kt_kicker_big', 'jumps', 'Big Kicker', 'A big launch: enough air for a flip trick', kickP(2.4, 7, 26), (p) => ({ segs: [{ ops: kickOps(p, 'trick') }], extras: [{ kind: 'kicker' }] }));
rib('kt_trick_ramp', 'jumps', 'Trick Ramp', 'A ramp with a glowing lip: the trick window is generous here', kickP(1.6, 5, 20), (p) => ({ segs: [{ ops: kickOps(p, 'trick') }], extras: [{ kind: 'kicker', glow: 1 }] }));
rib('kt_gap_jump', 'jumps', 'Gap Jump', 'Ramp, a real gap, and a landing slope', { gap: numP('Gap', 8, [3, 20], [1, 60], 0.5, 'Length of the gap (m)'), height: numP('Ramp height', 2.2, [1, 5], [0.5, 15], 0.1, 'Height of the take-off (m)') },
  (p) => ({ segs: [
    { ops: [line(6), line(9, { rise: p.height, shape: 'kick', lip: 'trick' })], openEnd: false },
    { ops: [line(10, { rise: -(p.height * 0.55) }), line(4)], start: { p: [0, DECK_Y + p.height * 0.55, 15 + p.gap] }, openStart: false },
  ] }));
rib('kt_kite_launcher', 'jumps', 'Kite Launcher', 'A steep lip that pops the kite open: glide to a landing strip down range', { height: numP('Lip height', 3, [1.5, 8], [0.5, 30], 0.25, 'Height of the lip (m)'), range: numP('Landing range', 50, [20, 120], [10, 400], 1, 'Where the next piece snaps (m ahead)') },
  (p) => ({ segs: [{ ops: [line(6), line(11, { rise: p.height, shape: 'kick', lip: 'kite' })], openEnd: false }], virtualOut: { p: [0, DECK_Y, 17 + p.range] }, extras: [{ kind: 'kiteFlags' }] }), { edgeL: 'rail' });
rib('kt_kite_landing', 'jumps', 'Kite Landing Strip', 'A wide strip to land the kite on', { length: numP('Length', 30, [12, 80], [6, 300], 1, 'Length (m)') }, (p) => ({ segs: [{ ops: [line(p.length)] }], extras: [{ kind: 'arrows', a: 0.1, b: 0.5 }] }), { width: 22 });
rib('kt_cliff_drop', 'jumps', 'Cliff Drop', 'The road ends at a ledge; the next stretch is far below', { drop: numP('Drop', 6, [2, 30], [1, 120], 0.5, 'Height of the drop (m)'), run: numP('Run-out gap', 8, [3, 30], [1, 80], 0.5, 'Gap before the lower road (m)') },
  (p) => ({ segs: [{ ops: [line(10)], openEnd: false }, { ops: [line(22)], start: { p: [0, DECK_Y - p.drop, 10 + p.run] }, openStart: false }] }));
rib('kt_split_jump', 'jumps', 'Split-Level Jump', 'Launch, then land on the high road or the low road', { gap: numP('Gap', 7, [3, 16], [1, 40], 0.5, 'Gap (m)'), height: numP('Ramp height', 2.6, [1, 6], [0.5, 15], 0.1, 'Take-off height (m)') },
  (p) => ({ segs: [
    { ops: [line(6), line(9, { rise: p.height, shape: 'kick', lip: 'trick' })], openEnd: false },
    { ops: [line(16)], start: { p: [p.width * 0.3, DECK_Y + p.height + 0.6, 15 + p.gap] }, openStart: false, width: p.width * 0.55, name: 'high', role: 'branch' },
    { ops: [line(16)], start: { p: [-p.width * 0.3, DECK_Y - 1.5, 15 + p.gap] }, openStart: false, width: p.width * 0.55, name: 'low', role: 'branch' },
  ] }));
rib('kt_ski_jump', 'jumps', 'Ski Jump', 'A long downhill run-up curling into a launch', { height: numP('Drop', 6, [2, 20], [1, 60], 0.5, 'How far the run-up drops (m)') },
  (p) => ({ segs: [{ ops: [line(18, { rise: -p.height }), line(8, { rise: 1.6, shape: 'kick', lip: 'trick' })], openEnd: false }, { ops: [line(24, { rise: -2.5 })], start: { p: [0, DECK_Y - p.height - 0.6, 30 + p.height * 0.6] }, openStart: false }] }));

// ---- 2.7 water (9 ribbons + 2 props)
const WET = { tags: { water: 1 } };
rib('kt_shore_ramp', 'water', 'Shore Ramp', 'Down the beach and under the water: the propeller comes out', { length: numP('Length', 24, [10, 60], [4, 200], 0.5, 'Length (m)'), depth: numP('Depth', 5, [2, 16], [1, 60], 0.5, 'How deep it goes (m)') },
  (p) => ({ segs: [{ ops: [line(p.length, { rise: -p.depth })] }], water: { top: DECK_Y - 1.2 } }), { surface: 'sand' });
rib('kt_shore_exit', 'water', 'Shore Exit', 'Up out of the water onto the beach', { length: numP('Length', 24, [10, 60], [4, 200], 0.5, 'Length (m)'), depth: numP('Height', 5, [2, 16], [1, 60], 0.5, 'How far it climbs (m)') },
  (p) => ({ segs: [{ ops: [line(p.length, { rise: p.depth })] }], water: { top: DECK_Y + p.depth - 1.2 } }), { surface: 'sand' });
rib('kt_underwater_straight', 'water', 'Underwater Road', 'A road on the sea floor (floaty hops, bubble trails)', { length: numP('Length', 24, [6, 120], [2, 400], 1, 'Length (m)'), depth: numP('Water depth', 6, [3, 20], [2, 80], 0.5, 'Water above the road (m)') },
  (p) => ({ segs: [{ ops: [line(p.length, WET)] }], water: { top: DECK_Y + p.depth }, extras: [{ kind: 'seabed' }] }), { surface: 'sand', edgeL: 'open' });
rib('kt_underwater_curve', 'water', 'Underwater Curve', 'A curve on the sea floor', { ...dirP(), angle: numP('Angle', 90, [15, 180], [1, 360], 1, 'How far it turns (degrees)'), radius: numP('Radius', 22, [8, 60], [4, 200], 0.5, 'Radius (m)'), depth: numP('Water depth', 6, [3, 20], [2, 80], 0.5, 'Water above the road (m)') },
  (p) => ({ segs: [{ ops: [turn(sgn(p) * p.angle, p.radius, WET)] }], water: { top: DECK_Y + p.depth }, extras: [{ kind: 'seabed' }] }), { surface: 'sand', edgeL: 'open' });
rib('kt_kelp_tunnel', 'water', 'Kelp Tunnel', 'An underwater avenue lined with swaying kelp', { length: numP('Length', 30, [10, 80], [4, 300], 1, 'Length (m)') },
  (p) => ({ segs: [{ ops: [line(p.length, WET)] }], water: { top: DECK_Y + 7 }, extras: [{ kind: 'kelp' }, { kind: 'seabed' }] }), { surface: 'sand', edgeL: 'open' });
rib('kt_bubble_lift', 'water', 'Bubble Lift', 'A bubble column lifts karts up to a higher road', { lift: numP('Lift height', 8, [3, 20], [1, 60], 0.5, 'How high it lifts (m)') },
  (p) => ({ segs: [{ ops: [line(12, WET)], openEnd: false }, { ops: [line(14, WET)], start: { p: [0, DECK_Y + p.lift, 17] }, openStart: false }], water: { top: DECK_Y + p.lift + 4 },
    zones: [{ kind: 'lift', pos: [0, DECK_Y, 14.5], size: [p.width, p.lift + 3, 5], vy: 9, push: 6 }], extras: [{ kind: 'bubbles', z: 14.5, h: p.lift + 3 }] }), { surface: 'sand', edgeL: 'open' });
rib('kt_current_lane', 'water', 'Current Lane', 'A strong current pushes karts along (or against them)', { length: numP('Length', 30, [10, 80], [4, 300], 1, 'Length (m)'), force: numP('Current', 7, [-14, 14], [-40, 40], 0.5, 'Current speed along the road (m/s); negative pushes back') },
  (p) => ({ segs: [{ ops: [line(p.length, { tags: { water: 1, current: 1 } })], current: p.force }], water: { top: DECK_Y + 5 }, extras: [{ kind: 'currentArrows', force: p.force }, { kind: 'seabed' }] }), { surface: 'sand', edgeL: 'open' });
rib('kt_skim_strip', 'water', 'Skim Strip', 'Keep above the skim speed to hydroplane across; slower karts sink to the slow road below', { length: numP('Length', 30, [10, 80], [4, 300], 1, 'Length (m)'), skimSpeed: numP('Skim speed', 15, [8, 22], [0, 40], 0.5, 'Minimum speed to stay on top (m/s)') },
  (p) => ({ segs: [
    { ops: [line(p.length, { tags: { skim: 1 } })], skimSpeed: p.skimSpeed },
    { ops: [line(p.length - 9, WET), line(9, { rise: 5, tags: { water: 1 } })], start: { p: [0, DECK_Y - 5, 0] }, openStart: false, openEnd: false, name: 'under', role: 'branch' },
  ], water: { top: DECK_Y - 0.06 }, extras: [{ kind: 'skim' }] }), { surface: 'glass', edgeL: 'open' });
rib('kt_airlock', 'water', 'Air-Lock Gate', 'A bubble gate between dry road and the deep: pass through either way', { length: numP('Length', 14, [8, 30], [4, 80], 0.5, 'Length (m)') },
  (p) => ({ segs: [{ ops: [line(p.length * 0.5), line(p.length * 0.5, WET)] }], water: { top: DECK_Y + 6, from: 0.5 }, extras: [{ kind: 'airlock' }] }), { edgeL: 'wall' });

// ---- 2.8 splits and shortcuts (8 ribbons + 2 props)
rib('kt_split_y', 'splits', 'Y-Split', 'The road forks in two: either branch rejoins with a Y-Merge', { length: numP('Length', 26, [12, 60], [6, 200], 0.5, 'Length of the branches (m)'), spread: numP('Spread', 1.6, [1, 4], [1, 10], 0.1, 'How far apart the branches end (times the width)') },
  (p) => { const bw = p.width * 0.5, end = (p.width * p.spread) / 2; return { segs: [
    { ops: [line(6)], name: 'trunk', openEnd: false },
    { ops: [bez([end - bw / 2, 0, p.length], 0), line(3)], start: { p: [bw / 2, DECK_Y, 6] }, width: bw, name: 'left', role: 'main', openStart: false, edgeR: 'wall' },
    { ops: [bez([-(end - bw / 2), 0, p.length], 0), line(3)], start: { p: [-bw / 2, DECK_Y, 6] }, width: bw, name: 'right', role: 'branch', openStart: false, edgeL: 'wall' },
  ] }; });
rib('kt_merge_y', 'splits', 'Y-Merge', 'Two roads join into one', { length: numP('Length', 26, [12, 60], [6, 200], 0.5, 'Length of the branches (m)'), spread: numP('Spread', 1.6, [1, 4], [1, 10], 0.1, 'How far apart the branches start (times the width)') },
  (p) => { const bw = p.width * 0.5, end = (p.width * p.spread) / 2, d = end - bw / 2; return { segs: [
    { ops: [line(3), bez([-d, 0, p.length], 0)], width: bw, name: 'left', role: 'main', openEnd: false, edgeR: 'wall' },
    { ops: [line(3), bez([d, 0, p.length], 0)], start: { p: [-2 * end, DECK_Y, 0] }, width: bw, name: 'right', role: 'branch', openEnd: false, edgeL: 'wall' },
    { ops: [line(6)], start: { p: [-end, DECK_Y, p.length + 3] }, name: 'trunk', openStart: false },
  ] }; });
rib('kt_split_3', 'splits', 'Three-Way Split', 'Three branches: safe, fast and risky', { length: numP('Length', 28, [12, 60], [6, 200], 0.5, 'Length (m)') },
  (p) => { const bw = p.width / 3; return { segs: [
    { ops: [line(6)], name: 'trunk', openEnd: false },
    { ops: [bez([bw * 1.4, 0, p.length], 0), line(3)], start: { p: [bw, DECK_Y, 6] }, width: bw, name: 'left', role: 'branch', openStart: false, edgeR: 'wall' },
    { ops: [line(p.length + 3)], start: { p: [0, DECK_Y, 6] }, width: bw, name: 'middle', role: 'main', openStart: false, edgeL: 'wall', edgeR: 'wall' },
    { ops: [bez([-bw * 1.4, 0, p.length], 0), line(3)], start: { p: [-bw, DECK_Y, 6] }, width: bw, name: 'right', role: 'branch', openStart: false, edgeL: 'wall' },
  ] }; });
rib('kt_crossover', 'splits', 'Over/Under Crossover', 'Two roads cross: one bridges over the other (figure-8 tracks)', { length: numP('Length', 44, [24, 100], [16, 300], 1, 'Length of each road (m)'), clearance: numP('Clearance', 6.5, [4.5, 12], [3, 40], 0.25, 'Height of the bridge (m)') },
  (p) => ({ segs: [
    { ops: [line(p.length, { rise: p.clearance, shape: 'bump' })], name: 'over' },
    { ops: [line(p.length)], start: { p: [p.length / 2, DECK_Y, p.length / 2], t: [-1, 0, 0] }, name: 'under', role: 'main' },
  ] }));
rib('kt_crossing', 'splits', 'Crossroads', 'Two roads cross at the same level: watch for traffic', { length: numP('Length', 40, [16, 100], [12, 300], 1, 'Length of each road (m)') },
  (p) => ({ segs: [
    { ops: [line(p.length)], name: 'a' },
    { ops: [line(p.length)], start: { p: [p.length / 2, DECK_Y - 0.012, p.length / 2], t: [-1, 0, 0] }, name: 'b', role: 'main' },
  ] }));
rib('kt_boost_cut', 'splits', 'Boost Cut', 'A corner with a wide grass apron inside: cut it only with a boost', { ...dirP(), angle: numP('Angle', 90, [30, 180], [10, 360], 1, 'How far it turns (degrees)'), radius: numP('Radius', 26, [14, 80], [8, 300], 0.5, 'Radius (m)') },
  (p) => one([turn(sgn(p) * p.angle, p.radius)], sgn(p) > 0 ? { edgeL: 'verge', vergeL: p.radius * 0.6 } : { edgeR: 'verge', vergeR: p.radius * 0.6 }));
rib('kt_secret_tunnel', 'splits', 'Secret Tunnel', 'A dark tunnel (use it as a hidden shortcut behind a breakable wall)', { length: numP('Length', 24, [8, 80], [4, 300], 1, 'Length (m)') },
  (p) => ({ segs: [{ ops: [line(p.length)] }], extras: [{ kind: 'tunnel' }] }), { width: 8, edgeL: 'wall', surface: 'cobble' });
rib('kt_switch_junction', 'splits', 'Switch Junction', 'A fork with a barrier: rules, channels or laps choose the open branch', { length: numP('Length', 26, [12, 60], [6, 200], 0.5, 'Length (m)'), open: selP('Open branch', ['left', 'right'], 'left', 'Branch open at the start'), switchOn: selP('Switches', ['lap', 'channel', 'rule'], 'lap', 'Lap: flips every lap; channel: follows a channel; rule: only rule actions (open / close / toggle)'), channel: { type: 'channel', label: 'Channel', default: 'A', tip: 'Channel that flips it (when Switches = channel)' } },
  (p) => { const bw = p.width * 0.5, end = p.width * 0.8; return { segs: [
    { ops: [line(6)], name: 'trunk', openEnd: false },
    { ops: [bez([end - bw / 2, 0, p.length], 0), line(3)], start: { p: [bw / 2, DECK_Y, 6] }, width: bw, name: 'left', role: 'main', openStart: false, edgeR: 'wall', gateBit: 0 },
    { ops: [bez([-(end - bw / 2), 0, p.length], 0), line(3)], start: { p: [-bw / 2, DECK_Y, 6] }, width: bw, name: 'right', role: 'branch', openStart: false, edgeL: 'wall', gateBit: 1 },
  ], extras: [{ kind: 'switchGate' }] }; });
// connector: the spline piece "Close the loop" fits (also a free-form road: type its end pose)
rib('kt_connector', 'basics', 'Connector', 'A free-form road to any end point and heading: "Close the loop" fits one for you', { end: { type: 'vec3', label: 'End point', default: [0, 0, 24], tip: 'Where it ends, relative to its start (x left, y up, z forward)' }, endPitch: numP('Exit slope',0,[-90,90],[-90,90],1,'Exit angle relative to entry'), endYaw: numP('End heading', 0, [-180, 180], [-180, 180], 1, 'Heading at the end relative to the start (degrees, + = left)'), endRoll: numP('End roll', 0, [-180, 180], [-180, 180], 5, 'Roll at the end (degrees)'), tension: numP('Tension', 1, [0.3, 2], [0.1, 4], 0.05, 'How round the curve is') },
  (p) => { const e = Array.isArray(p.end) ? p.end.map((v) => fin(+v, 0)) : [0, 0, 24]; return one([bez([e[0], e[1], e[2]], p.endYaw, { endPitch:p.endPitch, endRoll: p.endRoll, tension: p.tension })]); });

// ================================================================== piece -> geometry (cached)
const RIB_BY_ID = new Map(RIB.map((r) => [r.id, r]));
const PROP_CACHE = new Map();
export function pieceProps(def, props = {}) {
  let o = PROP_CACHE.get(def); if (!o) { o = {}; for (const k in def.props || {}) if (def.props[k]?.default !== undefined) o[k] = def.props[k].default; PROP_CACHE.set(def, o); }
  const p = { ...o }; for (const k in props) if (props[k] !== undefined && k[0] !== '$') p[k] = props[k];
  for (const k in def.props || {}) { const sp = def.props[k]; if (sp?.type === 'number') { const v = +p[k]; p[k] = Number.isFinite(v) ? clamp(v, sp.min ?? -Infinity, sp.max ?? Infinity) : sp.default; } }
  return p;
}
const GEO_CACHE = new Map();
// W4K: a start-grid piece: kt_grid, or any registered piece flagged as a grid (spec / def `grid: true`, or a geom extra kind 'grid':
// themed start pieces of the franchises). The track service takes it as the start (kt_grid first when a level has both).
export function isGridPiece(part) {
  const t = part?.type; if (!t) return false; if (t === 'kt_grid') return true;
  const r = RIB_BY_ID.get(t); if (!r) return false;
  if (r.grid === true || DEF_BY_ID.get(t)?.grid === true) return true;
  try { return !!pieceGeom(part)?.extras?.some((e) => e?.kind === 'grid'); } catch (e) { return false; }
}
export function pieceGeom(part) {
  const r = RIB_BY_ID.get(part?.type); if (!r) return null;
  const def = DEF_BY_ID.get(part.type); const p = pieceProps(def, part.props || {});
  const key = part.type + JSON.stringify(p);
  let g = GEO_CACHE.get(key); if (g) return g;
  g = buildGeom(r, p);
  if (GEO_CACHE.size > 160) GEO_CACHE.delete(GEO_CACHE.keys().next().value);
  GEO_CACHE.set(key, g);
  return g;
}
function buildGeom(r, p) {
  const g0 = r.geom(p) || { segs: [] };
  const rollA = fin(p.rollIn, 0) * DEG, Z = [0, 0, 1], pivot = [0, DECK_Y, 0];
  const slope = fin(p.pitchIn, 0) * DEG;
  const R = (v) => {
    const rolled = rollA ? rot(v, Z, rollA) : v;
    return slope ? rot(rolled, [-1,0,0], slope) : rolled;
  };
  const RP = (q) => rollA || slope ? add(pivot, R(sub(q, pivot))) : q;
  const segs = [];
  for (const sp of g0.segs) {
    const st = sp.start || {}; const t0 = norm(st.t || [0, 0, 1]); const u0 = st.u ? norm(st.u) : [0, 1, 0];
    const start = { p: RP(st.p || [0, DECK_Y, 0]), t: R(t0), u: R(u0) };
    const raw = trace(sp.ops, start);
    const seg = bakeSeg(raw, {
      width: sp.width ?? p.width, surface: sp.surface ?? p.surface, edgeL: sp.edgeL ?? p.edgeL, edgeR: sp.edgeR ?? p.edgeR, prof: sp.prof, stick: sp.stick || p.stick,
      name: sp.name, role: sp.role, openStart: sp.openStart, openEnd: sp.openEnd, gateBit: sp.gateBit,
    });
    if (sp.magnetic) for (let i=0;i<seg.n;i++) seg.flags[i] |= FLAG.MAG | FLAG.STICK;
    seg.vergeL = sp.vergeL ?? p.verge; seg.vergeR = sp.vergeR ?? p.verge;
    seg.minSpeed = sp.minSpeed ?? 9; seg.skimSpeed = sp.skimSpeed ?? 0; seg.current = sp.current ?? 0; seg.aiSpeed = (p.aiSpeed ?? 100) / 100;
    segs.push(seg);
  }
  // internal links (B starts inside A's end cross-section, same heading)
  const near = (A, B) => { const i = A.n - 1; const d = sub(B.P[0], A.P[i]); return Math.abs(dot(d, A.L[i])) <= A.W[i] / 2 + 0.25 && Math.abs(dot(d, A.U[i])) < 0.6 && Math.abs(dot(d, A.T[i])) < 0.75 && dot(A.T[i], B.T[0]) > 0.9; };
  segs.forEach((A, ia) => { A.next = []; A.prev = []; });
  segs.forEach((A, ia) => segs.forEach((B, ib) => { if (ia !== ib && near(A, B)) { A.next.push(ib); B.prev.push(ia); } }));
  const sockets = [];
  segs.forEach((s, i) => {
    if (s.open.start && !s.prev.length) sockets.push({ type: 'in', pos: s.P[0], t: s.T[0], u: s.U[0], w: s.W[0], seg: i });
    if (s.open.end && !s.next.length) sockets.push({ type: 'out', pos: s.P[s.n - 1], t: s.T[s.n - 1], u: s.U[s.n - 1], w: s.W[s.n - 1], seg: i, role: s.role });
  });
  if (g0.virtualOut) sockets.push({ type: 'out', pos: RP(g0.virtualOut.p), t: R([0, 0, 1]), u: R([0, 1, 0]), w: p.width, seg: -1, virtual: true });
  // water volume (the piece carries real water: swimming heroes, ctx.world.waterAt, underwater kart handling)
  const zones = (g0.zones || []).map((z) => ({ ...z, pos: RP(z.pos), size: [...z.size] }));
  let water = null;
  if (g0.water) {
    let mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
    for (const s of segs) { const i0 = Math.floor((g0.water.from || 0) * (s.n - 1)); for (let i = i0; i < s.n; i++) { const w = s.W[i] / 2 + 2; for (const k of [0, 2]) { mn[k] = Math.min(mn[k], s.P[i][k] - w); mx[k] = Math.max(mx[k], s.P[i][k] + w); } mn[1] = Math.min(mn[1], s.P[i][1] - DECK_T - 0.4); } }
    water = { min: mn, max: [mx[0], g0.water.top, mx[2]] };
    for (const s of segs) for (let i = 0; i < s.n; i++) if (s.P[i][1] < g0.water.top - 0.4 && s.P[i][2] >= mn[2] - 0.01) s.flags[i] |= FLAG.WATER;
  }
  const extras = g0.extras || [];
  let bmin = [Infinity, Infinity, Infinity], bmax = [-Infinity, -Infinity, -Infinity];
  for (const s of segs) for (let i = 0; i < s.n; i = i < s.n - 1 ? Math.min(i + 2, s.n - 1) : s.n) for (const side of [-1, 1]) { const q = add(s.P[i], mul(s.L[i], side * (s.W[i] / 2 + 0.6))); for (let k = 0; k < 3; k++) { bmin[k] = Math.min(bmin[k], q[k]); bmax[k] = Math.max(bmax[k], q[k]); } }
  if (water) for (let k = 0; k < 3; k++) { bmin[k] = Math.min(bmin[k], water.min[k]); bmax[k] = Math.max(bmax[k], water.max[k]); }
  bmin[1] = Math.min(bmin[1] - DECK_T, 0); bmax[1] = Math.max(bmax[1] + 1.2, 1);
  return { segs, sockets, zones, water, extras, bounds: { min: bmin, max: bmax }, props: p, family: r.fam };
}

// world placement of a part (pos, yaw) applied to a local point / direction (pieces never scale: scaleMode 'none')
const pyaw = (part) => ((part.rot || 0) * Math.PI) / 2 + ((part.yaw || 0) * Math.PI) / 180;
export function localToWorld(part, q) { const y = pyaw(part), c = Math.cos(y), s = Math.sin(y); const P = part.pos || [0, 0, 0]; return [P[0] + q[0] * c + q[2] * s, P[1] + q[1], P[2] - q[0] * s + q[2] * c]; }
export function dirToWorld(part, d) { const y = pyaw(part), c = Math.cos(y), s = Math.sin(y); return [d[0] * c + d[2] * s, d[1], -d[0] * s + d[2] * c]; }
export function pieceSockets(part) {
  const g = pieceGeom(part); if (!g) return [];
  return g.sockets.map((k) => ({ ...k, pos: localToWorld(part, k.pos), t: dirToWorld(part, k.t), u: dirToWorld(part, k.u) }));
}
// placement for a piece whose primary entry should sit on socket k (world): -> {pos, yaw (deg), rollIn (deg)}
export function placeOnSocket(k, type, props = {}) {
  const t = norm(k.t), flat = Math.hypot(t[0], t[2]);
  const yaw = flat < 1e-7 ? 0 : Math.atan2(t[0], t[2]);
  const pitchIn = Math.atan2(t[1],flat) / DEG;
  const up0 = [-Math.sin(yaw)*t[1], flat, -Math.cos(yaw)*t[1]];
  let rollIn = signedAngle(up0, norm(k.u), t) / DEG;
  if (Math.abs(rollIn)<0.001) rollIn=0;
  // the trace starts at (0, DECK_Y, 0) rolled about the local Z axis through that point: same point in any roll
  const pos = [k.pos[0], k.pos[1] - DECK_Y, k.pos[2]];
  // primary entry of the new piece may not be its origin (merges): shift by its first 'in' socket
  const def = DEF_BY_ID.get(type); let shift = [0, 0, 0];
  if (def && RIB_BY_ID.has(type)) { const g = pieceGeom({ type, props: { ...props, rollIn, pitchIn } }); const first = g?.sockets.find((s) => s.type === 'in'); if (first) shift = sub(first.pos, [0, DECK_Y, 0]); }
  const c = Math.cos(yaw), s = Math.sin(yaw);
  pos[0] -= shift[0] * c + shift[2] * s; pos[1] -= shift[1]; pos[2] -= -shift[0] * s + shift[2] * c;
  return { pos: pos.map(r3), yaw: r3(yaw / DEG), rollIn: r3(rollIn), pitchIn:r3(pitchIn) };
}

// ================================================================== meshes for ribbon pieces
const THEME_STYLE = { auto: null, asphalt: 'stone', stone: 'stone', castle: 'castle', candy: 'candy', ice: 'ice', neon: 'neon', wood: 'wood', metal: 'metal', sand: 'sandstone', cloud: 'cloud', crystal: 'crystal', paper: 'paper', brick: 'brick', jungle: 'jungle' };
const AUTO_SIDE = { tarmac: 'stone', cobble: 'castle', grass: 'dirt', sand: 'sandstone', mud: 'dirt', ice: 'ice', rubber: 'candy', tar: 'rock', glass: 'crystal', cloud: 'cloud', rainbow: 'neon', conveyor: 'metal', mag: 'metal', boost: 'neon', strip: 'neon', kerb: 'stone', snow: 'snow' };
const sideStyle = (p) => THEME_STYLE[p.theme] || AUTO_SIDE[p.surface] || 'stone';
// evenly spaced frames along a segment: [{pos, L, U, T, i}] at lateral l / height y (pitch in metres)
function alongSeg(s, pitch, l = 0, y = 0, { a = 0, b = s.len, start = 0.5 } = {}) {
  const out = []; const L = b - a; if (!(L > 0.01)) return out; const k = Math.max(1, Math.round(L / pitch)); let j = 0;
  for (let q = 0; q < k + (start === 0 ? 1 : 0); q++) {
    const sv = a + (start === 0 ? (L * q) / k : (L * (q + start)) / k); while (j < s.n - 2 && s.S[j + 1] < sv) j++;
    const t = clamp((sv - s.S[j]) / Math.max(1e-9, s.S[j + 1] - s.S[j]), 0, 1);
    const P = lerp3(s.P[j], s.P[j + 1], t), Lv = norm(lerp3(s.L[j], s.L[j + 1], t)), U = norm(lerp3(s.U[j], s.U[j + 1], t)), T = norm(lerp3(s.T[j], s.T[j + 1], t));
    out.push({ pos: add(P, add(mul(Lv, l), mul(U, y))), L: Lv, U, T, i: j, s: sv });
  }
  return out;
}
const _m4 = new THREE.Matrix4(), _o3 = new THREE.Object3D();
function instAlong(g, geom, mat, frames, o = {}) {
  if (!frames.length) return null;
  const im = new THREE.InstancedMesh(geom, mat, frames.length);
  frames.forEach((f, k) => {
    _m4.makeBasis(new THREE.Vector3(...f.L), new THREE.Vector3(...f.U), new THREE.Vector3(...f.T)); _o3.position.set(...f.pos); _o3.quaternion.setFromRotationMatrix(_m4);
    _o3.scale.set(1, f.sy || 1, 1); _o3.updateMatrix(); im.setMatrixAt(k, _o3.matrix);
    if (o.colors) im.setColorAt(k, new THREE.Color(o.colors[k % o.colors.length]));
  });
  im.castShadow = o.shadow !== false; im.receiveShadow = true; im.computeBoundingSphere(); g.add(im); return im;
}
// One indexed strip per edge. The shared cross-sections follow the deck
// even on tapered roads, inside bends and inverted sections. A repeating strip
// of paint gives sharp colour changes up close and a stable mip chain at distance.
const edgePaint = new Map();
function stripedEdge(s, sign, bumper, kit) {
  const kind = bumper ? 'bumper' : 'kerb';
  let map = edgePaint.get(kind);
  if (!map) {
    const data = new Uint8Array(128 * 4);
    const red = bumper ? [255, 90, 74, 255] : [255, 77, 77, 255];
    for (let i = 0; i < 128; i++) data.set(i < 64 ? red : [255, 255, 255, 255], i * 4);
    map = new THREE.DataTexture(data, 128, 1);
    map.colorSpace = THREE.SRGBColorSpace; map.wrapS = THREE.RepeatWrapping;
    map.magFilter = THREE.LinearFilter; map.minFilter = THREE.LinearMipmapLinearFilter;
    map.generateMipmaps = true; map.needsUpdate = true;
    edgePaint.set(kind, map);
  }
  const width = bumper ? 0.7 : 0.6, height = bumper ? 0.7 : 0.06;
  const pos = [], uv = [], idx = [], path = [];
  let len = 0, prev;
  for (let i = 0; i < s.n; i++) {
    const center = add(s.P[i], mul(s.L[i], sign * (s.W[i] + width) * 0.5));
    if (prev) len += vlen(sub(center, prev));
    path.push(len); prev = center;
  }
  // Whole colour pairs at the sockets. Use the actual edge length so both
  // the inside and the outside of a bend get the same size markings.
  const repeats = Math.max(1, Math.round(len / (bumper ? 3.6 : 2.4)));
  for (let i = 0; i < s.n; i++) {
    const x = sign * (s.W[i] + width) * 0.5;
    const a = add(s.P[i], mul(s.L[i], x - width / 2)), b = add(s.P[i], mul(s.L[i], x + width / 2));
    const lift = mul(s.U[i], height), A = add(a, lift), B = add(b, lift);
    // Duplicate corners for crisp normals. Only the bumper needs a bottom:
    // the kerb is flush against the slab, so a bottom face would z-fight.
    const points = bumper ? [a,A,A,B,B,b,b,a] : [a,A,A,B,B,b];
    const n = points.length;
    for (let j = 0; j < n; j++) {
      const k = pos.length / 3;
      pos.push(...points[j]); uv.push(path[i] * repeats / Math.max(len, 1e-6), j % 2);
      if (i && !(j % 2)) idx.push(k-n, k, k-n+1, k-n+1, k, k+1);
    }
  }
  // Close exposed ends with separate normals. At a join the caps face away
  // from one another, so the renderer draws at most one.
  const stride = bumper ? 8 : 6;
  for (const end of [false, true]) {
    const off = end ? (s.n - 1) * stride : 0, k = pos.length / 3;
    for (const j of end ? [0, 5, 4, 1] : [0, 1, 4, 5]) {
      const base = (off + j) * 3;
      pos.push(pos[base], pos[base+1], pos[base+2]); uv.push(end ? 0.75 : 0.25, 0.5);
    }
    idx.push(k, k+1, k+2, k, k+2, k+3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx); geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, kit.mat(0xffffff, { map }));
  m.userData.trackEdge = kind; m.receiveShadow = true; m.castShadow = bumper;
  return m;
}
// sweep a loop function over samples [i0, i1] of a segment
function sweepRange(s, i0, i1, loopsAt, mats, o = {}) {
  i0 = clamp(i0, 0, s.n - 1); i1 = clamp(i1, 0, s.n - 1); if (i1 - i0 < 1) return null;
  const P = s.P.slice(i0, i1 + 1), R = s.L.slice(i0, i1 + 1), U = s.U.slice(i0, i1 + 1);
  const geo = sweepProfileGeo(P, R, U, (k) => loopsAt(i0 + k), { scale: 1, topTile: o.topTile ?? 2, sideTile: o.sideTile ?? 2, caps: o.caps !== false });
  const m = new THREE.Mesh(geo, mats); m.castShadow = o.shadow !== false; m.receiveShadow = true; return m;
}
const RECT = (l0, l1, y0, y1, top = true) => [{ pts: [[l0, y1], [l1, y1], [l1, y0], [l0, y0]], closed: true, top: [top, false, false, false] }];
// deck cross-section loops at sample i (surface on top, slab or fill below)
const _wMax = new WeakMap(); const wMaxOf = (s) => { let w = _wMax.get(s); if (w == null) { w = 0; for (const x of s.W) w = Math.max(w, x); _wMax.set(s, w); } return w; };
function deckLoops(s, i, xp, fill) {
  const h = s.W[i] / 2, T = DECK_T;
  if (xp.kind === 'tube') {
    const k = 28, Rr = xp.r, out = [], inn = [];
    for (let j = 0; j < k; j++) { const a = Math.PI / 2 - (j / k) * Math.PI * 2; out.push([Math.cos(a) * (Rr + T), Rr + Math.sin(a) * (Rr + T)]); }
    for (let j = 0; j < k; j++) { const a = -Math.PI / 2 + (j / k) * Math.PI * 2; inn.push([Math.cos(a) * Rr, Rr + Math.sin(a) * Rr]); }
    // walkable/visible top: the whole bore (karts drive on every face)
    return [{ pts: out, closed: true, top: out.map(() => false) }, { pts: inn, closed: true, top: inn.map(() => true), inner: true }];
  }
  if (xp.kind === 'flat') {
    const lipL = s.edgeL === 'kerb' ? 0.6 : 0, lipR = s.edgeR === 'kerb' ? 0.6 : 0;
    const bot = -T - (fill ? fill[i] : 0);
    // p2_reds (p1_texture): the top and underside are split every ~2 m across, so a curve's conformal UVs (curvekit sweepProfileGeo)
    // follow the inside edge's shorter length instead of one triangle smearing the whole width
    const x0 = -h - lipR, x1 = h + lipL, k = Math.max(1, Math.ceil((wMaxOf(s) + lipL + lipR) / 2)); const tp = [], bp = []; // same count at every sample
    for (let q = 0; q <= k; q++) { tp.push([x0 + ((x1 - x0) * q) / k, 0]); bp.push([x1 - ((x1 - x0) * q) / k, bot]); }
    const pts = [...tp, ...bp];
    return [{ pts, closed: true, top: pts.map((_, j) => j < k) }];
  }
  // halfpipe / bowl: sample the cross-section, offset by the thickness for the underside
  // (a Half-Pipe of kt_trick_pipe has its samples where its blue walls have theirs, so the two never cross)
  const x = xsOf(s, i), own = s.prof.side != null, m = own ? 24 : 18, sf = [], q = {}, W = PIPE_CUTS, lo = own && x.side !== 1 ? W : 0, hi = own && x.side !== -1 ? W : 0, mid = m - lo - hi, fl = lo ? x.f : x.right, fr = hi ? x.f : x.left;
  for (let j = 0; j <= m; j++) { const u = j < lo ? -x.right + ((x.right - fl) * j) / lo : j > m - hi ? fr + ((x.left - fr) * (j - m + hi)) / hi : -fl + ((fl + fr) * (j - lo)) / mid; xsAt(x, u, q); sf.push([q.l, q.y, q.dl, q.dy]); }
  const top = sf.map((v) => [v[0], v[1]]); const lip = 0.5;
  const tl = top[top.length - 1], tr = top[0];
  const pts = [[tr[0] - lip, tr[1]], ...top, [tl[0] + lip, tl[1]], [tl[0] + lip, -T], [tr[0] - lip, -T]];
  return [{ pts, closed: true, top: pts.map((_, j) => j <= top.length) }];
}
const MATS = {};
// Coplanar road decks never flicker: each piece's deck top gets a stable depth priority (polygon offset UNITS 0..-3 picked from its
// id, factor 0), so where two decks share a plane one always wins the depth test instead of trading pixels frame to frame. Decals and
// trims on a deck (layered(): factor -1, units -4 and up) stay above every deck. The track service / editor reject such overlaps
// (findOverlaps), so this is the safety net for a maker who drags a piece into another by hand.
const _deckVar = new WeakMap();
function deckPriority(m, part) {
  const id = String(part?.id ?? ''); let h = 0; for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0; const n = ((h % 4) + 4) % 4;
  if (!n || !m?.isMaterial || m.polygonOffset) return m;
  let byN = _deckVar.get(m); if (!byN) _deckVar.set(m, (byN = new Map())); let v = byN.get(n);
  if (!v) { v = m.clone(); v.polygonOffset = true; v.polygonOffsetFactor = 0; v.polygonOffsetUnits = -n; v.userData = { ...m.userData, deckPriority: n }; byN.set(n, v); }
  return v;
}
const glowMat = (kit, c) => kit.glow ? kit.glow(c) : kit.mat(c, { emissive: c });
function supportPosts(g0, s, si, baseY) {
  return alongSeg(s, 8, 0, -DECK_T).filter((f) => f.U[1] > 0.7 && baseY + f.pos[1] > 1.4 && !g0.segs.some((o, oi) => oi !== si && o.P.some((q) => Math.hypot(q[0] - f.pos[0], q[2] - f.pos[2]) < o.W[0] / 2 + 1.2 && q[1] < f.pos[1])));
}
function deckFill(s, i, lo) {
  return s.U[i][1] > 0.85 ? clamp(s.P[i][1] - lo, 0, 3.5) : 0;
}
function ribbonMesh(part, kit) {
  const g0 = pieceGeom(part); const grp = kit.group(); if (!g0) return grp;
  const p = g0.props; const side = kit.soilInfo(sideStyle(p));
  const baseY = fin(+(part.pos || [])[1], 0);
  g0.segs.forEach((s, si) => {
    const xp = xsParams(s.prof, s.W[0]);
    // fill below raised upright deck (hills / kickers look solid instead of a floating slab)
    const lo = Math.min(s.P[0][1], s.P[s.n - 1][1]);
    const fill = new Float32Array(s.n); if (xp.kind === 'flat') for (let i = 0; i < s.n; i++) fill[i] = deckFill(s, i, lo);
    // runs of one surface
    let a = 0;
    for (let i = 1; i <= s.n; i++) {
      if (i < s.n && s.surf[i] === s.surf[a]) continue;
      const sf = SURFACES[s.surf[a]] || SURFACES[0]; const top = kit.soilInfo(sf.style);
      const deckTop = deckPriority(sf.id === 'glass' ? kit.mat(0xbfefff, { transparent: true, opacity: 0.55 }) : top.top, part);
      const m = sweepRange(s, Math.max(0, a - (a > 0 ? 1 : 0)), i - 1, (k) => deckLoops(s, k, xp, fill), [deckTop, side.side], { topTile: top.topTile, sideTile: side.sideTile });
      if (m) { if (s.P[0][1] < DECK_Y - 0.005) m.renderOrder = 1; grp.add(m); }
      a = i;
    }
    if (xp.kind !== 'flat') return;
    // edges
    for (const [sideK, sg] of [['edgeL', 1], ['edgeR', -1]]) {
      const e = s[sideK]; const vw = sg > 0 ? s.vergeL : s.vergeR;
      const hAt = (i) => s.W[i] / 2;
      if (e === 'wall') { const wm = kit.soilInfo(THEME_STYLE[p.theme] || 'castle'); const m = sweepRange(s, 0, s.n - 1, (i) => (sg > 0 ? RECT(hAt(i), hAt(i) + 0.45, -DECK_T, s.wallH) : RECT(-hAt(i) - 0.45, -hAt(i), -DECK_T, s.wallH)), [wm.top, wm.side], { topTile: 1, sideTile: wm.sideTile }); if (m) grp.add(m); }
      if (e === 'rail') {
        const posts = alongSeg(s, 2.5, 0, 0, { start: 0 }).map((f) => {
          const u = (f.s - s.S[f.i]) / Math.max(1e-9, s.S[f.i + 1] - s.S[f.i]);
          const half = hAt(f.i) * (1 - u) + hAt(f.i + 1) * u;
          return { ...f, pos: add(f.pos, mul(f.L, sg * (half + 0.2))) };
        });
        instAlong(grp, new THREE.CylinderGeometry(0.07, 0.08, 0.8, 6).translate(0, 0.4, 0), kit.mat(0x8a96a8), posts);
        const rm = kit.mat(0xd8dee8); const m = sweepRange(s, 0, s.n - 1, (i) => (sg > 0 ? RECT(hAt(i) + 0.12, hAt(i) + 0.28, 0.5, 0.78) : RECT(-hAt(i) - 0.28, -hAt(i) - 0.12, 0.5, 0.78)), [rm, rm], {}); if (m) grp.add(m);
      }
      if (e === 'bumper' || e === 'kerb') grp.add(stripedEdge(s, sg, e === 'bumper', kit));
      if (e === 'verge') { const gm = kit.soilInfo('grass'); const m = sweepRange(s, 0, s.n - 1, (i) => (sg > 0 ? RECT(hAt(i), hAt(i) + vw, -DECK_T - fill[i], -0.02) : RECT(-hAt(i) - vw, -hAt(i), -DECK_T - fill[i], -0.02)), [gm.top, gm.side], { topTile: gm.topTile, sideTile: gm.sideTile }); if (m) grp.add(m); }
      if (e === 'ghost' || (s.flags[0] & FLAG.MAG)) { const gm = glowMat(kit, 0x7ff3ff); const m = sweepRange(s, 0, s.n - 1, (i) => (sg > 0 ? RECT(hAt(i) - 0.05, hAt(i) + 0.12, 0.005, 0.05) : RECT(-hAt(i) - 0.12, -hAt(i) + 0.05, 0.005, 0.05)), [gm, gm], { shadow: false }); if (m) { m.castShadow = false; grp.add(m); } }
    }
    // centre dashes on plain tarmac; chevrons on boost samples; glow on mag
    if (s.surf[0] === SURF.tarmac && s.W[0] >= 7) instAlong(grp, new THREE.BoxGeometry(0.22, 0.02, 1.8).translate(0, 0.012, 0), kit.layered ? kit.layered(kit.mat(0xfff4c8)) : kit.mat(0xfff4c8), alongSeg(s, 5, 0, 0), { shadow: false });
    if (s.flags.some((f) => f & FLAG.MAG)) { const mags = alongSeg(s, 3, 0, 0.015).filter((f) => s.flags[f.i] & FLAG.MAG); instAlong(grp, new THREE.BoxGeometry(1, 0.02, 0.5).translate(0, 0.01, 0), glowMat(kit, 0x9b6bff), mags.flatMap((f) => [-1, 1].map((sg) => ({ ...f, pos: add(f.pos, mul(f.L, sg * s.W[f.i] * 0.3)) }))), { shadow: false }); }
    // supports down to the ground (world y = 0) under raised upright road, away from other segments
    if (p.supports !== 'none' && !g0.water) {
      const posts = supportPosts(g0, s, si, baseY);
      if (posts.length) {
        // Supports have different heights. Bake the taper and vertical repeats
        // before batching to keep the stone courses level in a single draw.
        const w = Math.max(1, s.W[0] / 10);
        const pillars = posts.map(({ pos: [x, y, z] }) => {
          const h = baseY + y;
          const geo = new THREE.CylinderGeometry(0.45*w, 0.6*w, h, 10);
          kit.boxUV(geo, 1, side.sideTile, { mode: 'cyl', radius: 0.525*w });
          return geo.translate(x, h/2 - baseY, z);
        });
        const supports = new THREE.Mesh(mergeGeometries(pillars), side.side);
        supports.castShadow = supports.receiveShadow = true;
        grp.add(supports);
      }
    }
  });
  addExtras(grp, g0, kit, part);
  if (g0.water) {
    const { min, max } = g0.water; const w = max[0] - min[0], h = max[1] - min[1], d = max[2] - min[2];
    const wm = kit.mat(0x2f8fe0, { transparent: true, opacity: 0.42 }); const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d).translate((min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2), wm); b.castShadow = false; b.receiveShadow = false; b.renderOrder = 2; grp.add(b);
  }
  grp.userData.kartPiece = true;
  return grp;
}
function addExtras(grp, g0, kit, part) {
  const p = g0.props, s0 = g0.segs[0];
  for (const ex of g0.extras) {
    switch (ex.kind) {
      case 'grid': {
        const s = s0; const rows = Math.ceil(ex.slots / 2); const marks = [];
        for (let k = 0; k < ex.slots; k++) { const row = Math.floor(k / 2), lane = k % 2 ? -1 : 1; const sv = ex.s - 3 - row * ex.stagger * 2 - (k % 2) * ex.stagger; if (sv < 1) continue; const f = alongSeg(s, 1, 0, 0, { a: sv, b: sv + 0.01, start: 0 })[0]; if (f) marks.push({ ...f, pos: add(f.pos, mul(f.L, lane * s.W[0] * 0.22)) }); }
        const wm = kit.layered ? kit.layered(kit.mat(0xffffff)) : kit.mat(0xffffff);
        instAlong(grp, new THREE.BoxGeometry(2.2, 0.02, 0.18).translate(0, 0.011, 1.1), wm, marks, { shadow: false });
        instAlong(grp, new THREE.BoxGeometry(0.18, 0.02, 2.2).translate(1.1, 0.011, 0), wm, marks, { shadow: false });
        instAlong(grp, new THREE.BoxGeometry(0.18, 0.02, 2.2).translate(-1.1, 0.011, 0), wm, marks, { shadow: false });
        const fl = alongSeg(s, 1, 0, 0, { a: ex.s, b: ex.s + 0.01, start: 0 })[0];
        if (fl) { const cells = Math.max(4, Math.round(s.W[0] / 0.6)), cw = s.W[0] / cells; const fr = []; for (let c = 0; c < cells; c++) for (let r = 0; r < 2; r++) fr.push({ ...fl, pos: add(fl.pos, add(mul(fl.L, -s.W[0] / 2 + cw * (c + 0.5)), mul(fl.T, (r - 0.5) * 0.6))) }); instAlong(grp, new THREE.BoxGeometry(cw, 0.02, 0.6).translate(0, 0.012, 0), wm, fr, { colors: [0x1d1d22, 0xffffff, 0xffffff, 0x1d1d22], shadow: false }); }
        void rows; break;
      }
      case 'airWalls': grp.add(airWalls(s0, (i, u) => { const x = xsOf(s0, i), o = xsAt(x, u, {}); return add(s0.P[i], add(mul(s0.L[i], o.l), mul(s0.U[i], o.y))); }, (i) => xsOf(s0, i))); break;
      case 'arch': { const s = s0; const fr = alongSeg(s, s.len / 8, 0, -DECK_T); instAlong(grp, kit.boxUV(new THREE.BoxGeometry(s.W[0] * 0.9, 0.5, 0.6), 1, kit.soilInfo(sideStyle(p)).sideTile).translate(0, -0.25, 0), kit.soilInfo(sideStyle(p)).side, fr); break; }
      case 'loopFrame': {
        const s = s0; const c = add(s.P[0], [0, ex.r, 3]); const m = kit.mat(0x8a96a8);
        for (const sg of [-1, 1]) { const leg = kit.cyl(0.25, 0.35, ex.r, m, 8); leg.position.set((sg > 0 ? p.width + 1.5 + s.W[0] / 2 + 1 : -s.W[0] / 2 - 1), DECK_Y - DECK_T, c[2]); grp.add(leg); }
        break;
      }
      case 'magGate': { const s = s0; const f = alongSeg(s, 1, 0, 0, { a: s.len * ex.at, b: s.len * ex.at + 0.01, start: 0 })[0]; if (!f) break; const gm = glowMat(kit, 0x7ff3ff); const ring = new THREE.Mesh(new THREE.TorusGeometry(s.W[0] / 2 + 0.6, 0.18, 8, 32, Math.PI), gm); ring.position.set(...f.pos); ring.rotation.y = Math.atan2(f.T[0], f.T[2]) + Math.PI / 2; ring.rotation.order = 'YXZ'; ring.castShadow = false; grp.add(ring); break; }
      case 'planet': { const s = s0; const c = sub(s.P[0], [0, ex.r, -3]); c[0] += (p.width + 2) / 2; const pl = new THREE.Mesh(kit.boxUV(new THREE.IcosahedronGeometry(Math.max(1, ex.r - DECK_T - 0.6), 3), 1, 3), kit.soilInfo('crystal').top); pl.position.set(...c); pl.castShadow = true; pl.receiveShadow = true; grp.add(pl); break; }
      case 'kicker': { if (ex.glow) { const s = s0; const lip = s.flags.findIndex((f) => f & FLAG.TRICK); if (lip >= 0) { const f = { pos: add(s.P[lip], mul(s.U[lip], 0.02)), L: s.L[lip], U: s.U[lip], T: s.T[lip] }; instAlong(grp, new THREE.BoxGeometry(s.W[lip], 0.04, 0.5), glowMat(kit, 0xffd23f), [f], { shadow: false }); } } break; }
      case 'kiteFlags': { const s = s0; for (const sg of [-1, 1]) { const f = s.n - 1; const pole = kit.cyl(0.06, 0.06, 3.4, 'metal', 6); pole.position.set(...add(s.P[f], mul(s.L[f], sg * (s.W[f] / 2 + 0.6)))); grp.add(pole); const fl = kit.box(0.05, 0.9, 1.3, sg > 0 ? 0xff8a1f : 0x4d8dff); fl.position.set(pole.position.x, pole.position.y + 2.4, pole.position.z - 0.65); grp.add(fl); } break; }
      case 'arrows': case 'currentArrows': { const s = s0; const back = ex.force < 0; const fr = alongSeg(s, 3, 0, 0.012, { a: s.len * (ex.a ?? 0.1), b: s.len * (ex.b ?? 0.9) }).map((f) => (back ? { ...f, T: mul(f.T, -1), L: mul(f.L, -1) } : f)); const gm = kit.layered ? kit.layered(kit.mat(ex.kind === 'arrows' ? 0xffd23f : 0x7fe3ff)) : kit.mat(0xffd23f); for (const sg of [-1, 1]) instAlong(grp, new THREE.BoxGeometry(0.35, 0.02, 1.6).translate(0, 0, 0).rotateY(sg * 0.6).translate(sg * 0.45, 0, 0), gm, fr, { shadow: false }); break; }
      case 'kelp': { const s = s0; const fr = []; for (const sg of [-1, 1]) for (const f of alongSeg(s, 2.2, 0, 0)) fr.push({ ...f, pos: add(s.P[f.i], mul(f.L, sg * (s.W[f.i] / 2 + 0.8 + ((f.i * 7) % 5) * 0.2))), sy: 1 + ((f.i * 13) % 7) / 6 }); instAlong(grp, new THREE.ConeGeometry(0.35, 3.2, 5).translate(0, 1.6, 0), kit.mat(0x2f9e52), fr); break; }
      case 'seabed': { const s = s0; const fr = alongSeg(s, 3.5, 0, 0).flatMap((f, k) => [-1, 1].map((sg) => ({ ...f, pos: add(s.P[f.i], mul(f.L, sg * (s.W[f.i] / 2 + 1.4 + (k % 3)))) }))); instAlong(grp, new THREE.DodecahedronGeometry(0.5, 0).translate(0, 0.2, 0), kit.mat(0xd6b98a), fr); break; }
      case 'bubbles': { const s = s0; const bm = kit.mat(0xcff6ff, { transparent: true, opacity: 0.5 }); const fr = []; for (let k = 0; k < 18; k++) fr.push({ pos: [((k * 37) % 11) / 11 * p.width - p.width / 2, DECK_Y + (k / 18) * ex.h, ex.z + ((k * 17) % 7) / 7 * 4 - 2], L: [1, 0, 0], U: [0, 1, 0], T: [0, 0, 1], sy: 1 }); const im = instAlong(grp, new THREE.SphereGeometry(0.35, 8, 6), bm, fr, { shadow: false }); if (im) im.userData.bubbles = true; void s; break; }
      case 'skim': { const s = s0; instAlong(grp, new THREE.BoxGeometry(s.W[0] * 0.8, 0.02, 0.3), kit.layered ? kit.layered(kit.mat(0xffffff)) : kit.mat(0xffffff), alongSeg(s, 2.5, 0, 0.012), { shadow: false }); break; }
      case 'airlock': case 'tunnel': {
        const s = s0; const shell = kit.soilInfo(ex.kind === 'tunnel' ? 'castle' : 'metal');
        if (ex.kind === 'tunnel') { const m = sweepRange(s, 0, s.n - 1, (i) => { const h = s.W[i] / 2 + 0.45, H = 4.2; const k = 12, outer = [], inner = []; for (let j = 0; j <= k; j++) { const a = Math.PI - (j / k) * Math.PI; outer.push([Math.cos(a) * (h + 0.5), Math.sin(a) * (H + 0.5)]); inner.push([Math.cos(a) * h, Math.sin(a) * H]); } return [{ pts: [...outer, ...inner.reverse()], closed: true, top: [] }]; }, [shell.side, shell.side], {}); if (m) grp.add(m); }
        else { const f = alongSeg(s, 1, 0, 0, { a: s.len * 0.5, b: s.len * 0.5 + 0.01, start: 0 })[0]; if (f) { const ring = new THREE.Mesh(new THREE.TorusGeometry(s.W[0] / 2 + 0.6, 0.35, 8, 28, Math.PI), shell.side); ring.position.set(...f.pos); ring.rotation.y = Math.atan2(f.T[0], f.T[2]) + Math.PI / 2; grp.add(ring); const film = new THREE.Mesh(new THREE.CircleGeometry(s.W[0] / 2 + 0.4, 28, 0, Math.PI), kit.mat(0xbfefff, { transparent: true, opacity: 0.25, side: THREE.DoubleSide })); film.position.copy(ring.position); film.rotation.y = Math.atan2(f.T[0], f.T[2]); film.castShadow = false; grp.add(film); } }
        break;
      }
      case 'switchGate': {
        const refs = {}; for (const s of g0.segs) { if (s.gateBit < 0) continue; const f = alongSeg(s, 1, 0, 0, { a: 1.5, b: 1.51, start: 0 })[0]; if (!f) continue; const gate = kit.group(); for (let k = -1; k <= 1; k++) { const b = kit.roundedBox(s.W[0] / 3 - 0.1, 0.9, 0.5, 0.12, k === 0 ? 0xffd23f : 0x2b2b33); b.position.set((k * s.W[0]) / 3, 0, 0); gate.add(b); } gate.position.set(...f.pos); gate.rotation.y = Math.atan2(f.T[0], f.T[2]); grp.add(gate); refs['gate' + s.gateBit] = gate; }
        grp.userData.refs = { ...(grp.userData.refs || {}), ...refs }; break;
      }
      default: break;
    }
  }
}

// ================================================================== colliders for ribbon pieces (heroes on foot, enemies, items)
// closed (l, y) loop of a curved deck section: the riding surface across -umax..umax, then the same offset down by the thickness
function sectionLoops(xp, thick) {
  const k = 24, top = [], o = {};
  for (let i = 0; i <= k; i++) { xsAt(xp, -xp.right + ((xp.left + xp.right) * i) / k, o); top.push([o.l, o.y]); }
  const bot = top.map(([l, y]) => [l, y - thick]).reverse();
  const pts = [...top, ...bot];
  return [{ pts, closed: true, top: pts.map((_, i) => i < k), inner: false }];
}
function solidDeck(out,s) {
  const lo=Math.min(s.P[0][1],s.P[s.n-1][1]);
  const lip = (e,v) => e==='kerb' ? 0.6 : e==='verge' ? v : 0;
  const left=lip(s.edgeL,s.vergeL),right=lip(s.edgeR,s.vergeR);
  const section=(i,sg=0) => {
    const point=(l,y)=>add(s.P[i],add(mul(s.L[i],l),mul(s.U[i],y)));
    const half=s.W[i]/2;
    let a=-half-right,b=half+left,top=0,bot=-DECK_T-deckFill(s,i,lo);
    if(sg) {
      const edge=sg>0?s.edgeL:s.edgeR;
      a=sg*half;
      b=a+sg*(edge==='wall'?0.45:edge==='rail'?0.28:0.7);
      top=edge==='wall'?s.wallH:edge==='rail'?0.78:0.7;
      bot=edge==='wall'?-DECK_T:0;
      if(edge==='rail') a+=sg*0.12;
    }
    return [point(a,top),point(b,top),point(b,bot),point(a,bot)];
  };
  for(let i=0;i<s.n-1;){
    let j=i+1;
    while(j<s.n-1 && s.S[j+1]-s.S[i] <= Math.max(1.25,s.len/180) && dot(s.U[i],s.U[j+1])>0.99) j++;
    sweptSection(out,section(i),section(j),{kartDeck:true});
    for(const sg of [-1,1]) {
      const edge=sg>0?s.edgeL:s.edgeR;
      if(['wall','rail','bumper'].includes(edge)) sweptSection(out,section(i,sg),section(j,sg),{bouncy:edge==='bumper'});
    }
    i=j;
  }
}
function ribbonCollidersOf(part) {
  const g0 = pieceGeom(part); if (!g0) return [];
  const out = [];
  for (const s of g0.segs) {
    const xp = xsParams(s.prof, s.W[0]);
    if (g0.props.supports !== 'none' && !g0.water) {
      const baseY=fin(+(part.pos||[])[1],0);
      for (const {pos:[x,y,z]} of supportPosts(g0,s,g0.segs.indexOf(s),baseY)) {
        out.push(cyl(0.525*Math.max(1,s.W[0]/10),baseY+y,[x,-baseY,z]));
      }
    }
    if (xp.kind==='flat' && (s.U.some(u=>u[1]<0.99999) || s.edgeL==='rail' || s.edgeR==='rail')) {
      solidDeck(out,s);
      continue;
    }
    const plain = !s.prof.side && !s.prof.rise && !s.prof.settle;
    if (xp.kind==='halfpipe' && plain) {
      const last=s.n-1, half=s.W[0]/2, length=s.P[last][2]-s.P[0][2];
      const radius=xp.r, rise=radius+DECK_T;
      if (length>0 && s.P.every(p=>Math.abs(p[0])<0.001 && Math.abs(p[1]-s.P[0][1])<0.001)) {
        out.push(surface(2*half+1,rise,length,(u)=>{
          const x=clamp(Math.abs(u)*(half+0.5)-xp.f,0,radius);
          return (rise-Math.sqrt(Math.max(0,radius*radius-x*x)))/rise;
        },[0,s.P[0][1]-DECK_T,s.P[0][2]+length/2],{kartDeck:true}));
        continue;
      }
    }
    // On snaking pipes the inner disc chain stops short of the concrete
    // coping. Sweep both raised lips along the same turn as the road.
    if(xp.kind==='halfpipe') {
      for(const side of [-1,1]){
        if(s.prof.side && s.prof.side!==side) continue;
        const rim=i=>{
          const x=xsOf(s,i),half=x.f+x.r*Math.sin(x.phi),y=x.r*(1-Math.cos(x.phi));
          const pt=(l,h)=>add(s.P[i],add(mul(s.L[i],l*side),mul(s.U[i],h)));
          return [pt(half,y),pt(half+0.5,y),pt(half+0.5,-DECK_T),pt(half,-DECK_T)];
        };
        for(let i=0;i<s.n-1;i++)sweptSection(out,rim(i),rim(i+1),{kartDeck:true});
      }
    }
    const profile = xp.kind === 'tube' ? 'tube' : xp.kind === 'flat' ? 'road' : 'halfpipe';
    // disc chains overhang a road's ends by half its width: flat roads use exact prisms for their first / last half width
    // (so a lift column or a gap next to an open end stays clear), discs in between
    let i0 = 0, i1 = s.n - 1;
    if (xp.kind === 'flat') { const hw = s.W[0] / 2 + 0.2; while (i0 < s.n - 1 && s.S[i0] < hw) i0++; while (i1 > 0 && s.S[i1] > s.len - hw) i1--; }
    // p1_collide: exact flat-topped prisms only where the deck IS flat (a banked / pitched end got a flat lid at its high corner,
    // an invisible shelf over the low side); elsewhere the disc chain runs to the very end (ribbonColliders clips it there)
    const flatAt = (j) => s.U[j][1] >= 0.97 && Math.abs(s.L[j][1]) * s.W[j] <= 0.3;
    if (xp.kind === 'flat') { for (let j = 0; j <= i0; j++) if (!flatAt(j)) { i0 = 0; break; } for (let j = i1; j < s.n; j++) if (!flatAt(j)) { i1 = s.n - 1; break; } }
    if (i1 - i0 >= 2) {
      const sl = (a) => a.slice(i0, i1 + 1); const S0 = s.S[i0];
      const spec = { profile, width: s.W[i0], thick: DECK_T, height: xp.kind === 'halfpipe' ? xp.r : 1, supports: 'none', path: { P: sl(s.P), S: sl(s.S).map((v) => v - S0), length: s.S[i1] - S0 }, frames: { R: sl(s.L), U: sl(s.U), W: sl(s.W), bank: new Array(i1 - i0 + 1).fill(0) } };
      // p1_collide: curved sections (halfpipe / bowl) collide on the drawn cross-section (xsAt), not on a generic halfpipe of
      // another radius (a bowl used to get a 1 m lip: its 3.5 m rim was see-through from above)
      if (xp.kind === 'halfpipe' || xp.kind === 'bowl') spec.loops = (j) => sectionLoops(xsOf(s, i0 + j), DECK_T);
      try { out.push(...ribbonColliders(spec, { maxColliders: 260, flags: { kartDeck: true } })); } catch (e) { /* degenerate */ }
    } else { i0 = s.n - 1; i1 = s.n - 1; }
    if (xp.kind === 'flat') {
      const prism = (a, b) => {
        if (s.U[a][1] < 0.8 || s.U[b][1] < 0.8) return;
        const c = [add(s.P[a], mul(s.L[a], s.W[a] / 2)), add(s.P[b], mul(s.L[b], s.W[b] / 2)), add(s.P[b], mul(s.L[b], -s.W[b] / 2)), add(s.P[a], mul(s.L[a], -s.W[a] / 2))];
        const y1 = Math.max(...c.map((q) => q[1])), y0 = Math.min(...c.map((q) => q[1])) - DECK_T; const cx = (c[0][0] + c[2][0]) / 2, cz = (c[0][2] + c[2][2]) / 2;
        out.push(poly(c.map((q) => [q[0] - cx, q[2] - cz]), y1 - y0, [cx, y0, cz], { solid: true }));
      };
      const run = (from, to) => { for (let a = from; a < to;) { let b = a; while (b < to && s.S[b] - s.S[a] < 1.5) b++; if (b === a) break; prism(a, b); a = b; } };
      run(0, Math.min(i0, s.n - 1)); if (i1 < s.n - 1) run(i1, s.n - 1);
    }
    if (xp.kind !== 'flat') continue;
    for (const [sideK, sg] of [['edgeL', 1], ['edgeR', -1]]) {
      const e = s[sideK]; if (e !== 'wall' && e !== 'rail' && e !== 'bumper') continue;
      const H = e === 'wall' ? s.wallH : 0.8; const th = e === 'bumper' ? 0.8 : 0.45;
      for (let a = 0; a < s.n - 1;) {
        let b = a; while (b < s.n - 1 && s.S[b] - s.S[a] < 3) b++;
        if (s.U[a][1] > 0.8 && s.U[b][1] > 0.8) {
          const pa = add(s.P[a], mul(s.L[a], sg * s.W[a] / 2)), pb = add(s.P[b], mul(s.L[b], sg * s.W[b] / 2)), qa = add(pa, mul(s.L[a], sg * th)), qb = add(pb, mul(s.L[b], sg * th));
          const y0 = Math.min(pa[1], pb[1]) - DECK_T, y1 = Math.max(pa[1], pb[1]) + H;
          const cx = (pa[0] + qb[0]) / 2, cz = (pa[2] + qb[2]) / 2;
          out.push(poly([[pa[0] - cx, pa[2] - cz], [pb[0] - cx, pb[2] - cz], [qb[0] - cx, qb[2] - cz], [qa[0] - cx, qa[2] - cz]], y1 - y0, [cx, y0, cz], { solid: true, bouncy: e === 'bumper' || undefined }));
        }
        a = b;
      }
    }
  }
  // p1_collide: the stone vault of a tunnel extra (kt_secret_tunnel, franchise tunnels) is solid outside and on top, clear inside;
  // same section as the mesh (outer / inner half-ellipses over the deck)
  for (const ex of g0.extras || []) {
    if (ex?.kind !== 'tunnel') continue;
    for (const s of g0.segs) {
      const H = 4.2, k = 12;
      const loops = (j) => { const h = s.W[j] / 2 + 0.45; const outer = [], inner = []; for (let q = 0; q <= k; q++) { const a = Math.PI - (q / k) * Math.PI; outer.push([Math.cos(a) * (h + 0.5), Math.sin(a) * (H + 0.5)]); inner.push([Math.cos(a) * h, Math.sin(a) * H]); } const pts = [...outer, ...inner.reverse()]; return [{ pts, closed: true, top: pts.map((_, q) => q < k), bot: pts.map((_, q) => q > k && q < 2 * k + 1) }]; };
      const spec = { profile: 'road', width: s.W[0], thick: 0.5, height: 1, supports: 'none', loops, path: { P: s.P, S: s.S, length: s.len }, frames: { R: s.L, U: s.U, W: s.W, bank: new Array(s.n).fill(0) } };
      try { out.push(...ribbonColliders(spec, { maxColliders: 120 })); } catch (e) { /* degenerate */ }
    }
  }
  if (g0.water) { const { min, max } = g0.water; out.push(waterVolume(max[0] - min[0], max[1] - min[1], max[2] - min[2], [(min[0] + max[0]) / 2, min[1], (min[2] + max[2]) / 2])); }
  return out;
}

// ================================================================== prop pieces (pads, zones, hazards, markers, scenery)
// def.kartZone(part) -> local zone {kind, pos:[x,y,z] (bottom centre), size:[w,h,d], ...} read by the track service (world pose from the
// entity every query, so pieces on $motion paths work). Hazard entities also expose kartHit(localPos) -> null | 'spin'|'tumble'|'squash'|{launch}.
const PROPS = [];
const prop = (id, fam, label, desc, o) => PROPS.push({ id, fam, label, desc, ...o });
const layeredMat = (kit, m) => (kit.layered ? kit.layered(m, 2) : m);
function padMesh(kit, w, d, surf, o = {}) {
  const g = kit.group(); const sf = SURFACES[SURF[surf]] || SURFACES[0];
  const base = sf.pad || sf.strip ? kit.mat(0x2a2f6a) : kit.soilInfo(sf.style).top;
  const slab = new THREE.Mesh(kit.boxUV(new THREE.BoxGeometry(w, 0.05, d).translate(0, 0.025, 0), 1, sf.pad || sf.strip ? 1 : kit.soilInfo(sf.style).topTile), layeredMat(kit, base)); slab.receiveShadow = true; g.add(slab); // p1_texture: metre tiles at any Width / Length
  const rim = kit.mat(sf.pad || sf.strip ? 0x7ff3ff : 0xffffff, sf.pad || sf.strip ? { emissive: 0x2ad0ff } : undefined);
  for (const sx of [-1, 1]) { const r = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.06, d).translate(sx * (w / 2 - 0.06), 0.03, 0), layeredMat(kit, rim)); g.add(r); }
  if (sf.pad || sf.strip) { const n = Math.max(1, Math.round(d / 1.4)); const cm = glowMat(kit, 0xffd23f); for (let k = 0; k < n; k++) for (const sx of [-1, 1]) { const c = new THREE.Mesh(new THREE.BoxGeometry(Math.min(0.35, w * 0.12), 0.02, Math.min(1.4, w * 0.4)).rotateY(sx * 0.6).translate(sx * Math.min(0.4, w * 0.14), 0.062, -d / 2 + (d * (k + 0.5)) / n), cm); c.castShadow = false; g.add(c); } }
  if (surf === 'conveyor') { const n = Math.max(2, Math.round(d / 0.8)); for (let k = 0; k < n; k++) { const b = new THREE.Mesh(new THREE.BoxGeometry(w - 0.3, 0.02, 0.12).translate(0, 0.06, -d / 2 + (d * (k + 0.5)) / n), kit.mat(0x30343c)); g.add(b); } }
  if (surf === 'kerb') { g.clear(); const n = Math.max(2, Math.round(d / 1.2)); for (let k = 0; k < n; k++) { const b = kit.box(w, 0.08, d / n, k % 2 ? 0xffffff : 0xff4d4d); b.position.z = -d / 2 + (d * (k + 0.5)) / n; g.add(b); } }
  return g;
}
const sizeProps = (w, d) => ({ w: numP('Width', w, [1, 24], [0.5, 60], 0.25, 'Width across the road (m)'), d: numP('Length', d, [1, 40], [0.5, 200], 0.25, 'Length along the road (m)') });
for (const [id, label, surf, w, d, desc] of [
  ['kt_boost_pad', 'Boost Pad', 'boost', 3, 3.5, 'One kick of +35% speed for a second'], ['kt_boost_strip', 'Boost Strip', 'strip', 3, 14, 'Boosts for as long as you stay on it'],
  ['kt_patch_ice', 'Ice Patch', 'ice', 8, 10, 'Slippery: drifts charge faster but are hard to hold'], ['kt_patch_mud', 'Mud Patch', 'mud', 8, 8, 'Off-road gloop that clings for two seconds'],
  ['kt_patch_sand', 'Sand Trap', 'sand', 8, 8, 'Off-road sand: slow unless boosting'], ['kt_patch_grass', 'Grass Patch', 'grass', 8, 8, 'Off-road grass'],
  ['kt_patch_tar', 'Tar Pool', 'tar', 6, 6, 'Sticky tar: very slow and it cancels boosts'], ['kt_patch_rubber', 'Rubber Mat', 'rubber', 8, 8, 'Bouncy: landings rebound and hops are twice as high'],
  ['kt_patch_cobble', 'Cobble Patch', 'cobble', 8, 10, 'Rumbly cobbles (a little slower)'], ['kt_patch_conveyor', 'Conveyor Patch', 'conveyor', 6, 12, 'Moves karts along it (Speed sets the direction)'],
  ['kt_patch_glass', 'Glass Panel', 'glass', 8, 10, 'See-through road panel (cosmetic)'], ['kt_patch_snow', 'Snow Drift', 'snow', 8, 10, 'Packed snow: a little slower and slidier, with a powder spray'], ['kt_kerb_rumble', 'Rumble Kerb', 'kerb', 1.2, 10, 'A rumble strip: shakes the camera, a touch less grip'],
]) prop(id, 'pads', label, desc, { size: [w, 0.1, d], props: { ...sizeProps(w, d), ...(surf === 'conveyor' ? { speed: numP('Speed', 8, [-16, 16], [-40, 40], 0.5, 'Conveyor speed along the patch (m/s); negative runs backward') } : {}) },
  sizeFor: (part) => [P(part, 'w', w), 0.1, P(part, 'd', d)], mesh: (part, kit) => padMesh(kit, P(part, 'w', w), P(part, 'd', d), surf),
  kartZone: (part) => ({ kind: 'surface', surf: SURF[surf], pos: [0, 0, 0], size: [P(part, 'w', w), 3, P(part, 'd', d)], speed: P(part, 'speed', 8) }) });
function P(part, k, d) { const v = +part?.props?.[k]; return Number.isFinite(v) ? v : d; }

// zones
prop('kt_mag_bumper', 'mag', 'Mag Bumper Post', 'Bump it while magnetised for a spin-bump boost (aim at it!)', { size: [1.6, 2, 1.6], props: {},
  mesh: (part, kit) => { const g = kit.group(); g.add(kit.cyl(0.75, 0.85, 0.25, 0x30343c, 16)); const c = kit.cyl(0.55, 0.6, 1.5, 0x6b5bd6, 16); c.position.y = 0.25; g.add(c); const r = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.08, 8, 24).rotateX(Math.PI / 2).translate(0, 1.2, 0), glowMat(kit, 0x7ff3ff)); g.add(r); const top = kit.sphere(0.45, 0xff8a1f); top.position.y = 1.55; g.add(top); return g; },
  colliders: () => [cyl(0.7, 1.8)], kartZone: () => ({ kind: 'bumper', pos: [0, 0, 0], size: [2.6, 2.5, 2.6], round: 1.3 }) });
prop('kt_spinner_ring', 'mag', 'Spinner Ring', 'Drive through: a boost and a one-second barrel roll', { size: [12, 7, 2], props: { width: numP('Width', 12, [6, 24], [4, 40], 0.5, 'Road width it spans (m)') },
  sizeFor: (part) => [P(part, 'width', 12) + 1, P(part, 'width', 12) / 2 + 1.5, 1.2],
  mesh: (part, kit) => { const w = P(part, 'width', 12); const g = kit.group(); const r = new THREE.Mesh(new THREE.TorusGeometry(w / 2 + 0.3, 0.3, 10, 40, Math.PI), kit.mat(0x6b5bd6)); g.add(r); const i = new THREE.Mesh(new THREE.TorusGeometry(w / 2 - 0.05, 0.1, 6, 40, Math.PI), glowMat(kit, 0x7ff3ff)); g.add(i); for (let k = 0; k < 8; k++) { const a = (k / 7) * Math.PI; const f = kit.box(0.5, 0.5, 0.7, k % 2 ? 0xffd23f : 0xff8a1f); f.position.set(Math.cos(a) * (w / 2 + 0.3), Math.sin(a) * (w / 2 + 0.3) - 0.25, 0); f.rotation.z = a; g.add(f); } return g; },
  colliders: (part) => { const R = P(part, 'width', 12) / 2 + 0.3; return archShell(2 * (R - 0.3), 0, R - 0.3, 0.6, 0.6); }, // p1_collide: the ring frame
  kartZone: (part) => ({ kind: 'spinner', pos: [0, 0, 0], size: [P(part, 'width', 12), 4, 2.5] }) });
prop('kt_updraft', 'jumps', 'Updraft Fan', 'A column of rising air: kites climb in it', { size: [6, 16, 6], props: { height: numP('Height', 16, [4, 40], [2, 120], 0.5, 'Height of the column (m)'), radius: numP('Radius', 3, [1.5, 8], [0.5, 30], 0.25, 'Radius (m)') },
  sizeFor: (part) => [P(part, 'radius', 3) * 2, P(part, 'height', 16), P(part, 'radius', 3) * 2],
  mesh: (part, kit) => { const r = P(part, 'radius', 3), h = P(part, 'height', 16); const g = kit.group(); g.add(kit.cyl(r, r + 0.2, 0.5, 0x5b6170, 24)); const grill = new THREE.Mesh(new THREE.TorusGeometry(r * 0.7, 0.06, 6, 24).rotateX(Math.PI / 2).translate(0, 0.52, 0), kit.mat(0x30343c)); g.add(grill); for (let k = 0; k < 4; k++) { const bl = kit.box(r * 1.6, 0.05, 0.4, 0xd8dee8); bl.position.y = 0.4; bl.rotation.y = (k * Math.PI) / 4; g.add(bl); } const col = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 24, 1, true).translate(0, h / 2 + 0.5, 0), kit.mat(0xe8fbff, { transparent: true, opacity: 0.16, side: THREE.DoubleSide })); col.castShadow = false; g.add(col); for (let k = 0; k < 6; k++) { const s = new THREE.Mesh(new THREE.TorusGeometry(r * 0.6, 0.04, 4, 16).rotateX(Math.PI / 2).translate(0, 2 + (k * (h - 2)) / 6, 0), kit.mat(0xffffff, { transparent: true, opacity: 0.4 })); s.castShadow = false; s.userData.passable = 'air current'; g.add(s); } return g; },
  colliders: (part) => [cyl(P(part, 'radius', 3) + 0.2, 0.5)], kartZone: (part) => ({ kind: 'updraft', pos: [0, 0.5, 0], size: [P(part, 'radius', 3) * 2, P(part, 'height', 16), P(part, 'radius', 3) * 2], round: P(part, 'radius', 3), lift: 26 }) });
prop('kt_wind_ring', 'jumps', 'Wind Ring', 'A floating ring: glide through it for an air boost', { size: [6, 6, 1], props: { radius: numP('Radius', 3, [1.5, 8], [1, 20], 0.25, 'Ring radius (m)') },
  sizeFor: (part) => [P(part, 'radius', 3) * 2 + 0.6, P(part, 'radius', 3) * 2 + 0.6, 0.6],
  mesh: (part, kit) => { const r = P(part, 'radius', 3); const g = kit.group(); const t = new THREE.Mesh(new THREE.TorusGeometry(r, 0.22, 10, 40).translate(0, r + 0.3, 0), kit.mat(0x7fe3ff, { emissive: 0x1a8fbf })); g.add(t); const s = new THREE.Mesh(new THREE.TorusGeometry(r - 0.35, 0.05, 6, 40).translate(0, r + 0.3, 0), glowMat(kit, 0xffffff)); s.castShadow = false; g.add(s); return g; },
  colliders: (part) => {
    const r=P(part,'radius',3), ro=r+0.22, ri=r-0.22;
    const arc=(u,R)=>Math.sqrt(Math.max(0,R*R-u*u*ro*ro));
    return [surface(2*ro,ro,0.44,u=>arc(u,ro)/ro,[0,r+0.3,0],{},u=>arc(u,ri)/ro),
      surface(2*ro,ro,0.44,u=>1-arc(u,ri)/ro,[0,r+0.3-ro,0],{},u=>1-arc(u,ro)/ro)];
  },
  kartZone: (part) => ({ kind: 'windRing', pos: [0, 0.3, 0], size: [P(part, 'radius', 3) * 2, P(part, 'radius', 3) * 2, 2], ring: P(part, 'radius', 3) }) });
prop('kt_cannon', 'jumps', 'Kart Cannon', 'Drive in and get fired along an arc to a far-off landing (stitch track islands together)', { size: [5, 4, 6], props: { target: { type: 'vec3', label: 'Landing point', default: [0, 0, 60], tip: 'Where the kart lands, relative to the cannon (x left, y up, z forward)' }, flight: numP('Flight time', 2.4, [1, 5], [0.5, 12], 0.1, 'Seconds in the air') },
  mesh: (part, kit) => { const g = kit.group(); const base = kit.roundedBox(4.6, 1.2, 4.6, 0.3, 0x3a3f4c); g.add(base); const b = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 2.1, 5.5, 20, 1, true).rotateX(Math.PI / 2 - 0.45).translate(0, 2.4, 0.8), kit.mat(0x2b2b33, { side: THREE.DoubleSide })); b.castShadow = true; g.add(b); const band = new THREE.Mesh(new THREE.TorusGeometry(1.85, 0.18, 8, 24).rotateX(-0.45).translate(0, 3.5, 3.0), kit.mat(0xffd23f)); g.add(band); const ramp = kit.wedge(4, 1.2, 3, 0x5b6170); ramp.position.z = -3.6; g.add(ramp); return g; },
  colliders: () => {
    const out=[box(4.6,1.2,4.6),surface(4,1.2,3,(_,v)=>(1+v)/2,[0,0,-3.6])];
    // Match the open, tilted barrel. Keep the bore clear at both ends.
    const ring=(end,i)=>{
      const a=i*Math.PI/10,c=Math.cos(0.45),s=Math.sin(0.45);
      const point=r=>[Math.cos(a)*r,2.4+end*2.75*s-Math.sin(a)*r*c,0.8+end*2.75*c+Math.sin(a)*r*s];
      const radius=1.9-end*0.2;
      return [point(radius+0.06),point(radius-0.06)];
    };
    for(let i=0;i<20;i++) {
      const section=end=>[...ring(end,i),...ring(end,i+1).reverse()];
      sweptSection(out,section(-1),section(1),{});
    }
    return out;
  }, kartZone: (part) => { const t = Array.isArray(part?.props?.target) ? part.props.target.map((v) => fin(+v, 0)) : [0, 0, 60]; return { kind: 'cannon', pos: [0, 0, -1], size: [4.4, 3, 5], target: t, flight: P(part, 'flight', 2.4) }; },
  editorGizmo: (part, kit) => { const t = Array.isArray(part?.props?.target) ? part.props.target.map((v) => fin(+v, 0)) : [0, 0, 60]; const T = P(part, 'flight', 2.4); const pts = []; for (let k = 0; k <= 30; k++) { const q = (k / 30) * T; const g = 40; const vy = (t[1] + 0.5 * g * T * T) / T; pts.push(new THREE.Vector3((t[0] * q) / T, 3 + vy * q - 0.5 * g * q * q - (3 * q) / T, (t[2] * q) / T)); } const geo = new THREE.BufferGeometry().setFromPoints(pts); const ln = new THREE.Line(geo, new THREE.LineDashedMaterial({ color: 0xffb347, dashSize: 1, gapSize: 0.6 })); ln.computeLineDistances(); void kit; return ln; } });
prop('kt_bounce_cap', 'jumps', 'Bounce Cap', 'A springy dome that launches karts high (trick off it)', { size: [4, 1.4, 4], props: { power: numP('Power', 16, [8, 30], [4, 60], 0.5, 'Launch speed (m/s)') },
  mesh: (part, kit) => { const g = kit.group(); const s = new THREE.Mesh(new THREE.SphereGeometry(2, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.6, 1), kit.mat(0xff5aa8)); s.castShadow = s.receiveShadow = true; g.add(s); for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; const d = kit.sphere(0.28, 0xffffff); d.position.set(Math.cos(a) * 1.2, 0.75, Math.sin(a) * 1.2); g.add(d); } g.add(kit.cyl(2.05, 2.1, 0.15, 0x7a3a5a, 24)); return g; },
  colliders: () => [cyl(1.9, 1.1, [0, 0, 0], { bouncy: true })], kartZone: (part) => ({ kind: 'bounce', pos: [0, 0, 0], size: [4, 2.2, 4], round: 2, vy: P(part, 'power', 16) }) });
prop('kt_whirlpool', 'water', 'Whirlpool', 'A swirling vortex: it drags karts in and spins them out at the middle', { size: [10, 0.4, 10], props: { radius: numP('Radius', 5, [2, 14], [1, 40], 0.25, 'Radius (m)'), pull: numP('Pull', 6, [1, 14], [0, 40], 0.5, 'How hard it drags (m/s)') },
  sizeFor: (part) => [P(part, 'radius', 5) * 2, 0.4, P(part, 'radius', 5) * 2],
  mesh: (part, kit) => { const r = P(part, 'radius', 5); const g = kit.group(); for (let k = 0; k < 4; k++) { const ring = new THREE.Mesh(new THREE.TorusGeometry(r * (1 - k * 0.22), 0.12, 6, 32, Math.PI * 1.6).rotateX(Math.PI / 2).rotateY(k * 0.9).translate(0, 0.08 + k * 0.02, 0), kit.mat(0xcff6ff, { transparent: true, opacity: 0.7 })); ring.castShadow = false; g.add(ring); } const d = new THREE.Mesh(new THREE.CircleGeometry(r, 32).rotateX(-Math.PI / 2).translate(0, 0.05, 0), kit.mat(0x1c5f9e, { transparent: true, opacity: 0.6 })); d.castShadow = false; g.add(d); g.userData.refs = { spin: g }; return g; },
  kartZone: (part) => ({ kind: 'whirl', pos: [0, -1, 0], size: [P(part, 'radius', 5) * 2, 4, P(part, 'radius', 5) * 2], round: P(part, 'radius', 5), pull: P(part, 'pull', 6) }) });
prop('kt_waterfall_curtain', 'water', 'Waterfall Curtain', 'A sheet of falling water across the road: it hides what is behind', { size: [12, 6, 1], props: { width: numP('Width', 12, [4, 30], [2, 80], 0.5, 'Width (m)'), height: numP('Height', 6, [3, 20], [1, 60], 0.5, 'Height (m)') },
  sizeFor: (part) => [P(part, 'width', 12), P(part, 'height', 6), 1.2],
  mesh: (part, kit) => { const w = P(part, 'width', 12), h = P(part, 'height', 6); const g = kit.group(); const sheet = new THREE.Mesh(new THREE.PlaneGeometry(w, h).translate(0, h / 2, 0), kit.mat(0x9fdcff, { transparent: true, opacity: 0.55, side: THREE.DoubleSide })); sheet.castShadow = false; sheet.userData.passable = 'water curtain'; g.add(sheet); const lip = kit.box(w + 1, 0.6, 1.2, 0x6f7a86); lip.position.y = h; g.add(lip); for (let k = 0; k < Math.round(w / 1.5); k++) { const st = new THREE.Mesh(new THREE.BoxGeometry(0.08, h, 0.05).translate(-w / 2 + 0.75 + k * 1.5, h / 2, 0.03), kit.mat(0xffffff, { transparent: true, opacity: 0.5 })); st.castShadow = false; st.userData.passable = 'water curtain'; g.add(st); } for (const sx of [-1, 1]) { const p2 = kit.box(0.8, h, 1.2, 0x6f7a86); p2.position.x = sx * (w / 2 + 0.4); g.add(p2); } return g; },
  colliders: (part) => [...[-1, 1].map((sx) => box(0.8, P(part, 'height', 6), 1.2, [sx * (P(part, 'width', 12) / 2 + 0.4), 0, 0])), box(P(part, 'width', 12) + 1, 0.6, 1.2, [0, P(part, 'height', 6), 0])] }); // + the stone lip (the falling sheet stays passable)
prop('kt_breakable_wall', 'splits', 'Breakable Wall', 'A crate wall over a shortcut: boosting into it (or a Fizz item) smashes it for everyone behind', { size: [8, 3, 1], props: { width: numP('Width', 8, [3, 20], [1, 40], 0.5, 'Width (m)'), regrow: numP('Rebuilds after', 20, [0, 120], [0, 600], 1, 'Seconds until it rebuilds (0 = never)') },
  sizeFor: (part) => [P(part, 'width', 8), 3, 1],
  mesh: (part, kit) => { const w = P(part, 'width', 8); const g = kit.group(); const n = Math.max(1, Math.round(w / 1.4)); const cw = w / n; for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) { const c = kit.box(cw - 0.06, 1.42, 0.96, (i + j) % 2 ? 0xc48a4a : 0xb0773c); c.position.set(-w / 2 + cw * (i + 0.5), j * 1.46, 0); g.add(c); const x1 = kit.box(cw * 0.9, 0.12, 1, 0x6e4422); x1.position.set(c.position.x, j * 1.46 + 0.65, 0); x1.rotation.z = 0.7; g.add(x1); } return g; },
  colliders: (part) => [box(P(part, 'width', 8), 2.9, 1)], kartZone: (part) => ({ kind: 'breakable', pos: [0, 0, -0.8], size: [P(part, 'width', 8), 3, 2.6] }), create: true });
prop('kt_toll_gate', 'splits', 'Toll Gate', 'Opens only for racers holding enough coins', { size: [10, 3, 1], props: { width: numP('Width', 10, [4, 24], [2, 40], 0.5, 'Width (m)'), coins: numP('Coins needed', 5, [1, 10], [0, 10], 1, 'Coins a racer must hold to pass') },
  sizeFor: (part) => [P(part, 'width', 10) + 1, 3.2, 1],
  mesh: (part, kit) => { const w = P(part, 'width', 10); const g = kit.group(); for (const sx of [-1, 1]) { const b = kit.roundedBox(0.7, 2.6, 0.7, 0.1, 0x5b6170); b.position.x = sx * (w / 2 + 0.35); g.add(b); } const arm = kit.group(); const bar = kit.box(w, 0.25, 0.25, 0xffffff); for (let k = 0; k < Math.round(w / 1.2); k++) { const st = kit.box(0.6, 0.27, 0.27, 0xff4d4d); st.position.x = -w / 2 + 0.6 + k * 1.2; arm.add(st); } arm.add(bar); arm.position.y = 1.2; g.add(arm); const coin = kit.coinMesh ? kit.coinMesh(0.5) : kit.cyl(0.5, 0.5, 0.1, 'gold'); coin.position.set(-(w / 2 + 0.35), 2.7, 0); g.add(coin); g.userData.refs = { arm }; return g; },
  colliders: (part) => [-1, 1].map((sx) => box(0.7, 2.6, 0.7, [sx * (P(part, 'width', 10) / 2 + 0.35), 0, 0])), kartZone: (part) => ({ kind: 'toll', pos: [0, 0, -0.6], size: [P(part, 'width', 10), 3, 2.4], coins: P(part, 'coins', 5) }), create: true });
// markers
prop('kt_respawn_marker', 'marks', 'Respawn Marker', 'Karts that fall off after passing here are craned back to this spot', { size: [1.2, 2.4, 1.2], props: {},
  mesh: (part, kit) => { const g = kit.group(); g.add(kit.cyl(0.5, 0.6, 0.2, 0x30343c, 12)); const p2 = kit.cyl(0.06, 0.06, 2.2, 'metal', 6); g.add(p2); const f = kit.box(0.04, 0.6, 0.9, 0x34c768); f.position.set(0, 1.7, 0.45); g.add(f); const hook = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.05, 6, 12, Math.PI * 1.3).translate(0, 2.3, 0), kit.mat(0xffd23f)); g.add(hook); return g; },
  colliders: () => [cyl(0.55,0.2),cyl(0.06,2.3)],
  kartZone: () => ({ kind: 'respawn', pos: [0, 0, 0], size: [14, 4, 3] }) });
prop('kt_sector_gate', 'marks', 'Sector Gate', 'A timing gate: splits show at each one (karts must pass them in order)', { size: [12, 5, 0.5], props: { width: numP('Width', 12, [4, 30], [2, 60], 0.5, 'Width (m)'), index: numP('Sector', 1, [1, 9], [1, 30], 1, 'Order of this gate') },
  sizeFor: (part) => [P(part, 'width', 12) + 0.8, 5, 0.5],
  mesh: (part, kit) => { const w = P(part, 'width', 12); const g = kit.group(); for (const sx of [-1, 1]) { const p2 = kit.cyl(0.18, 0.2, 4.6, 0xd8dee8, 8); p2.position.x = sx * (w / 2 + 0.3); g.add(p2); } const bar = kit.box(w + 0.8, 0.5, 0.25, 0x4d8dff); bar.position.y = 4.4; g.add(bar); const strip = new THREE.Mesh(new THREE.BoxGeometry(w, 0.02, 0.4).translate(0, 0.012, 0), layeredMat(kit, kit.mat(0x4d8dff))); g.add(strip); return g; },
  colliders: (part) => { const w = P(part, 'width', 12); return [...[-1, 1].map((sx) => cyl(0.2, 4.6, [sx * (w / 2 + 0.3), 0, 0])), box(w + 0.8, 0.5, 0.25, [0, 4.4, 0])]; }, // p1_collide: posts + bar
  kartZone: (part) => ({ kind: 'sector', pos: [0, 0, 0], size: [P(part, 'width', 12), 5, 2], index: P(part, 'index', 1) }) });
prop('kt_ai_hint', 'marks', 'AI Hint', 'Tells racers where to drive here: lane, speed, and whether a shortcut is allowed', { size: [4, 0.2, 4], props: { lane: numP('Lane', 0, [-1, 1], [-1, 1], 0.05, 'Preferred line across the road: -1 right edge, 0 centre, +1 left edge'), speed: numP('Speed', 100, [30, 120], [10, 150], 5, 'Percent of top speed to aim for'), shortcut: selP('Shortcut', ['allow', 'boost only', 'never'], 'allow', 'Whether racers may take a shortcut that starts here') },
  mesh: (part, kit) => { const g = kit.group(); const m = layeredMat(kit, kit.mat(0xb06bff, { transparent: true, opacity: 0.7 })); const r = new THREE.Mesh(new THREE.RingGeometry(1.4, 1.7, 24).rotateX(-Math.PI / 2).translate(0, 0.02, 0), m); r.castShadow = false; g.add(r); const ar = kit.cone(0.5, 1.1, 0xb06bff, 4); ar.rotation.x = Math.PI / 2; ar.position.set(0, 0.3, 0.6); g.userData.passable = 'editor direction indicator'; g.add(ar); return g; },
  kartZone: (part) => ({ kind: 'aiHint', pos: [0, 0, 0], size: [4, 3, 4], lane: P(part, 'lane', 0), speed: P(part, 'speed', 100) / 100, shortcut: part?.props?.shortcut || 'allow' }), editorOnly: true });
prop('kt_lap_banner', 'marks', 'Lap Banner', 'An overhead banner across the road', { size: [12, 6, 1], props: { width: numP('Width', 12, [4, 30], [2, 60], 0.5, 'Width (m)'), color: { type: 'color', label: 'Colour', default: '#ff4d4d', tip: 'Banner colour' } },
  sizeFor: (part) => [P(part, 'width', 12) + 1, 6, 1],
  mesh: (part, kit) => { const w = P(part, 'width', 12); const g = kit.group(); const col = new THREE.Color(part?.props?.color || '#ff4d4d').getHex(); for (const sx of [-1, 1]) { const p2 = kit.cyl(0.2, 0.25, 6, 0x8a96a8, 8); p2.position.x = sx * (w / 2 + 0.4); g.add(p2); } const b = kit.box(w, 1.3, 0.1, col); b.position.y = 4.2; g.add(b); for (let k = 0; k < Math.round(w / 1.2); k++) { const c = kit.box(0.55, 0.55, 0.12, k % 2 ? 0x1d1d22 : 0xffffff); c.position.set(-w / 2 + 0.6 + k * 1.2, 4.55 - (k % 2) * 0.0, 0.01); if (k % 2 === 0) g.add(c); } return g; },
  colliders: (part) => [...[-1, 1].map((sx) => cyl(0.25, 6, [sx * (P(part, 'width', 12) / 2 + 0.4), 0, 0])), box(P(part, 'width', 12), 1.3, 0.12, [0, 4.2, 0])] }); // + the banner board
// hazards (kart.md 2.11): clockwork, a pure function of ctx.time so their timing is learnable
const hazP = (period) => ({ period: numP('Period', period, [1, 8], [0.5, 30], 0.1, 'Seconds per cycle'), phase: numP('Phase', 0, [0, 1], [0, 1], 0.05, 'Offset within the cycle (0..1)') });
prop('kt_pendulum_mallet', 'hazards', 'Pendulum Mallet', 'A giant mallet swings across the road: tumble if it hits', { size: [12, 8, 2], props: { width: numP('Width', 12, [6, 24], [4, 40], 0.5, 'Road width it spans (m)'), ...hazP(3) },
  sizeFor: (part) => [P(part, 'width', 12) + 1, 8, 2],
  mesh: (part, kit) => { const w = P(part, 'width', 12); const g = kit.group(); for (const sx of [-1, 1]) { const p2 = kit.box(0.6, 7.6, 0.6, 0x6f4a2a); p2.position.x = sx * (w / 2 + 0.3); g.add(p2); } const top = kit.box(w + 1.2, 0.6, 0.8, 0x6f4a2a); top.position.y = 7.4; g.add(top); const piv = kit.group(); piv.position.y = 7.4; const arm = kit.cyl(0.12, 0.12, 5.4, 0x8a96a8, 6); arm.position.y = -5.4; piv.add(arm); const head = kit.roundedBox(2.4, 1.4, 1.4, 0.25, 0xd04a3a); head.rotation.z = Math.PI / 2; head.position.y = -6.1; piv.add(head); g.add(piv); g.userData.refs = { piv }; return g; },
  colliders: (part) => [...[-1, 1].map((sx) => box(0.6, 7.6, 0.6, [sx * (P(part, 'width', 12) / 2 + 0.3), 0, 0])), box(P(part, 'width', 12) + 1.2, 0.6, 0.8, [0, 7.4, 0])], create: true, hazard: 'mallet' }); // + the static top beam
prop('kt_crusher_gate', 'hazards', 'Crusher Gate', 'A heavy block drops across the road on a beat: squashed if caught', { size: [12, 6, 3], props: { width: numP('Width', 12, [6, 24], [4, 40], 0.5, 'Road width (m)'), ...hazP(3.2) },
  sizeFor: (part) => [P(part, 'width', 12) + 1.2, 6.5, 3],
  mesh: (part, kit) => { const w = P(part, 'width', 12); const g = kit.group(); for (const sx of [-1, 1]) { const p2 = kit.box(0.7, 6.4, 2.4, 0x5b6170); p2.position.x = sx * (w / 2 + 0.35); g.add(p2); } const blk = kit.group(); const b = kit.roundedBox(w, 2.2, 2.2, 0.2, 0x8a96a8); blk.add(b); for (let k = 0; k < Math.round(w / 1.6); k++) { const s = kit.box(0.8, 0.3, 2.25, k % 2 ? 0x1d1d22 : 0xffd23f); s.position.set(-w / 2 + 0.8 + k * 1.6, 0.1, 0); blk.add(s); } blk.position.y = 4; g.add(blk); g.userData.refs = { blk }; return g; },
  colliders: (part) => [-1, 1].map((sx) => box(0.7, 6.4, 2.4, [sx * (P(part, 'width', 12) / 2 + 0.35), 0, 0])), create: true, hazard: 'crusher' });
prop('kt_flame_jet', 'hazards', 'Flame Jet', 'A nozzle at the road edge blasts flame across on a timer', { size: [1.5, 1.5, 1.5], props: { reach: numP('Reach', 8, [3, 20], [1, 40], 0.5, 'How far the flame reaches (m)'), ...hazP(2.6) },
  mesh: (part, kit) => { const g = kit.group(); g.add(kit.roundedBox(1.4, 1.2, 1.4, 0.15, 0x3a3f4c)); const nz = kit.cyl(0.3, 0.4, 0.8, 0x8a96a8, 12); nz.rotation.x = Math.PI / 2; nz.rotation.z = Math.PI / 2; nz.position.set(-0.7, 0.6, 0); g.add(nz); const fl = kit.group(); const f = new THREE.Mesh(new THREE.ConeGeometry(0.7, 1, 10).rotateZ(Math.PI / 2).translate(-0.5, 0, 0), kit.mat(0xff7a1a, { emissive: 0xff4a00, transparent: true, opacity: 0.85 })); f.castShadow = false; fl.add(f); fl.position.set(-1.1, 0.6, 0); fl.visible = false; g.add(fl); g.userData.refs = { fl }; return g; },
  colliders: () => [box(1.4, 1.2, 1.4)], create: true, hazard: 'flame' });
prop('kt_geyser', 'hazards', 'Geyser', 'Erupts on a timer and launches karts sky high: a risky shortcut', { size: [3, 0.5, 3], props: { power: numP('Power', 20, [8, 34], [4, 60], 0.5, 'Launch speed (m/s)'), ...hazP(4) },
  mesh: (part, kit) => { const g = kit.group(); g.add(kit.cyl(1.5, 1.7, 0.35, 0x7a6a5a, 16)); const hole = kit.cyl(0.7, 0.7, 0.37, 0x2a2420, 16); g.add(hole); const jet = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.9, 1, 12, 1, true).translate(0, 0.5, 0), kit.mat(0xe8fbff, { transparent: true, opacity: 0.65 })); jet.castShadow = false; jet.visible = false; g.add(jet); g.userData.refs = { jet }; return g; },
  create: true, hazard: 'geyser' });
prop('kt_swing_gate', 'hazards', 'Swing Gate', 'A gate arm sweeps across the road', { size: [10, 2, 1], props: { length: numP('Arm length', 8, [3, 16], [1, 40], 0.5, 'Arm length (m)'), ...hazP(3) },
  mesh: (part, kit) => { const L = P(part, 'length', 8); const g = kit.group(); g.add(kit.cyl(0.4, 0.5, 1.6, 0x5b6170, 12)); const piv = kit.group(); piv.position.y = 1; const arm = kit.box(0.4, 0.5, L, 0xffffff); arm.position.z = L / 2; piv.add(arm); for (let k = 0; k < Math.round(L / 1.2); k++) { const s = kit.box(0.42, 0.52, 0.6, 0xff4d4d); s.position.z = 0.6 + k * 1.2; piv.add(s); } g.add(piv); g.userData.refs = { piv }; return g; },
  colliders: () => [cyl(0.5, 1.6)], create: true, hazard: 'swing' });
prop('kt_boulder_lane', 'hazards', 'Rolling Boulder', 'A boulder rolls across the road again and again', { size: [16, 3, 3], props: { span: numP('Span', 16, [6, 40], [2, 80], 0.5, 'Distance it rolls across (m)'), radius: numP('Size', 1.4, [0.6, 3], [0.3, 8], 0.1, 'Boulder radius (m)'), ...hazP(4) },
  sizeFor: (part) => [P(part, 'span', 16), P(part, 'radius', 1.4) * 2, P(part, 'radius', 1.4) * 2],
  mesh: (part, kit) => { const g = kit.group(); const b = new THREE.Mesh(kit.boxUV(new THREE.DodecahedronGeometry(P(part, 'radius', 1.4), 1), 1, 2), kit.soilInfo('rock').top); b.castShadow = true; const h = kit.group(); h.add(b); g.add(h); g.userData.refs = { boulder: h, rock: b }; return g; },
  create: true, hazard: 'boulder' });
// scenery and edges (2.12)
const lenP = (d) => ({ length: numP('Length', d, [2, 40], [1, 200], 0.5, 'Length (m)') });
prop('kt_guard_rail', 'scenery', 'Guard Rail', 'A free-standing steel rail', { size: [0.5, 0.9, 8], props: lenP(8), sizeFor: (part) => [0.5, 0.9, P(part, 'length', 8)],
  mesh: (part, kit) => { const L = P(part, 'length', 8); const g = kit.group(); const n = Math.max(2, Math.round(L / 2.5) + 1); for (let k = 0; k < n; k++) { const p2 = kit.cyl(0.07, 0.08, 0.8, 0x8a96a8, 6); p2.position.z = -L / 2 + (L * k) / (n - 1); g.add(p2); } const r = kit.box(0.12, 0.28, L, 0xd8dee8); r.position.y = 0.5; g.add(r); return g; }, colliders: (part) => {
    const length=P(part,'length',8), n=Math.max(2,Math.round(length/2.5)+1);
    return [box(0.12,0.28,length,[0,0.5,0]),...Array.from({length:n},(_,i)=>cyl(0.08,0.8,[0,0,-length/2+i*length/(n-1)]))];
  } });
prop('kt_tyre_wall', 'scenery', 'Tyre Wall', 'Stacked tyres: soft-ish, classic', { size: [1, 1.2, 6], props: lenP(6), sizeFor: (part) => [1, 1.2, P(part, 'length', 6)],
  mesh: (part, kit) => { const L = P(part, 'length', 6); const g = kit.group(); const n = Math.max(1, Math.round(L / 0.95)); const geo = new THREE.TorusGeometry(0.34, 0.15, 8, 16).rotateX(Math.PI / 2); for (let k = 0; k < n; k++) for (let j = 0; j < 3; j++) { const t = new THREE.Mesh(geo, kit.mat(j === 1 && k % 3 === 0 ? 0xff4d4d : 0x22252b)); t.position.set(0, 0.15 + j * 0.3, -L / 2 + (L * (k + 0.5)) / n); t.castShadow = true; g.add(t); } return g; }, colliders: (part) => [box(0.95, 1.0, P(part, 'length', 6), [0, 0, 0], { bouncy: true })] });
prop('kt_soft_bumper', 'scenery', 'Soft Bumper', 'A padded cushion wall that bounces karts back gently', { size: [0.8, 0.8, 6], props: lenP(6), sizeFor: (part) => [0.8, 0.8, P(part, 'length', 6)],
  mesh: (part, kit) => { const L = P(part, 'length', 6); const g = kit.group(); const n = Math.max(1, Math.round(L / 1.8)); for (let k = 0; k < n; k++) { const b = kit.roundedBox(0.75, 0.75, L / n - 0.05, 0.2, k % 2 ? 0xffffff : 0xff5a4a); b.position.z = -L / 2 + (L * (k + 0.5)) / n; g.add(b); } return g; }, colliders: (part) => [box(0.75, 0.75, P(part, 'length', 6), [0, 0, 0], { bouncy: true })] });
prop('kt_tunnel_shell', 'scenery', 'Tunnel Shell', 'A stone tunnel to drop over any straight road', { size: [14, 6, 12], props: { width: numP('Width', 13, [6, 30], [4, 60], 0.5, 'Inside width (m)'), ...lenP(12) }, sizeFor: (part) => [P(part, 'width', 13) + 1.5, P(part, 'width', 13) * 0.45 + 1.5, P(part, 'length', 12)],
  mesh: (part, kit) => { const w = P(part, 'width', 13), L = P(part, 'length', 12); const g = kit.group(); const m = kit.soilInfo('castle'); const sh = new THREE.Shape(); const H = w * 0.45; sh.moveTo(-w / 2 - 0.7, 0); sh.lineTo(-w / 2 - 0.7, H * 0.6); sh.absellipse(0, H * 0.6, w / 2 + 0.7, H * 0.4 + 0.7, Math.PI, 0, true); sh.lineTo(w / 2 + 0.7, 0); sh.lineTo(w / 2, 0); sh.absellipse(0, H * 0.6, w / 2, H * 0.4, 0, Math.PI, false); sh.lineTo(-w / 2, 0); const geo = new THREE.ExtrudeGeometry(sh, { depth: L, bevelEnabled: false, curveSegments: 16 }); geo.translate(0, 0, -L / 2); const ms = new THREE.Mesh(geo, m.side); ms.castShadow = ms.receiveShadow = true; g.add(ms); return g; },
  colliders: (part) => { const w = P(part, 'width', 13), H = w * 0.45; return archShell(w, H * 0.6, H * 0.4, P(part, 'length', 12), 0.7); } }); // p1_collide: the vault you see is solid
prop('kt_grandstand', 'scenery', 'Grandstand', 'Tiered seats with a cheering crowd', { size: [12, 5, 5], props: lenP(12), sizeFor: (part) => [P(part, 'length', 12), 5, 5],
  mesh: (part, kit) => { const L = P(part, 'length', 12); const g = kit.group(); for (let r = 0; r < 4; r++) { const st = kit.box(L, 0.6 + r * 0.9, 1.1, r % 2 ? 0xd8dee8 : 0xb8c0cc); st.position.z = -1.6 + r * 1.1; g.add(st); } const roof = kit.box(L + 0.4, 0.2, 5, 0x4d8dff); roof.position.set(0, 4.8, -0.1); g.add(roof); for (const sx of [-1, 1]) { const p2 = kit.cyl(0.12, 0.12, 4.8, 0x8a96a8, 6); p2.position.set(sx * L / 2, 0, 1.9); g.add(p2); } const cols = [0xff5a4a, 0xffd23f, 0x4d8dff, 0x34c768, 0xff8ad8, 0xffffff]; const n = Math.max(1, Math.round(L / 0.9)); const geo = new THREE.SphereGeometry(0.3, 8, 6); const im = new THREE.InstancedMesh(geo, kit.mat(0xffffff), n * 4); let c = 0; for (let r = 0; r < 4; r++) for (let k = 0; k < n; k++) { _o3.position.set(-L / 2 + (L * (k + 0.5)) / n, 0.6 + r * 0.9 + 0.35, -1.6 + r * 1.1); _o3.quaternion.identity(); _o3.scale.set(1, 1.3, 1); _o3.updateMatrix(); im.setMatrixAt(c, _o3.matrix); im.setColorAt(c, new THREE.Color(cols[(k * 7 + r * 3) % cols.length])); c++; } im.castShadow = true; im.computeBoundingSphere(); g.add(im); return g; },
  colliders: (part) => [box(P(part, 'length', 12), 3.3, 4.4, [0, 0, 0]), box(P(part, 'length', 12) + 0.4, 0.2, 5, [0, 4.8, -0.1])] }); // + the roof
prop('kt_banner_arch', 'scenery', 'Banner Arch', 'An inflatable arch over the road', { size: [13, 6, 1.5], props: { width: numP('Width', 12, [4, 30], [2, 60], 0.5, 'Width (m)') }, sizeFor: (part) => [P(part, 'width', 12) + 1.6, P(part, 'width', 12) / 2 + 1, 1.5],
  mesh: (part, kit) => {
    const w=P(part,'width',12),g=kit.group();
    // Butt three arcs together instead of putting a second torus over the first.
    for(let j=0;j<3;j++){
      const geo=new THREE.TorusGeometry(w/2+.4,.7,12,12,Math.PI/3).rotateZ(j*Math.PI/3);
      const band=new THREE.Mesh(geo,kit.mat(j===1?0xff4d4d:0xffd23f));
      band.castShadow=true;g.add(band);
    }
    return g;
  },
  colliders: (part) => { const R = P(part, 'width', 12) / 2 + 0.4; return archShell(2 * (R - 0.7), 0, R - 0.7, 1.4, 1.4); } }); // p1_collide: the whole inflatable half-ring
prop('kt_arrow_board', 'scenery', 'Arrow Board', 'A chevron sign that shows which way the corner goes', { size: [3, 2, 0.3], props: { dir: selP('Points', ['left', 'right'], 'left', 'Arrow direction') },
  mesh: (part, kit) => { const g = kit.group(); for (const sx of [-1, 1]) { const p2 = kit.cyl(0.06, 0.06, 1, 0x8a96a8, 6); p2.position.x = sx; g.add(p2); } const b = kit.box(3, 1, 0.1, 0x1d1d22); b.position.y = 1; g.add(b); const sg = part?.props?.dir === 'right' ? -1 : 1; for (let k = 0; k < 3; k++) for (const v of [-1, 1]) { const c = kit.box(0.14, 0.5, 0.04, 0xffd23f); c.position.set(sg * (0.9 - k * 0.6), 1.5 + v * 0.17, 0.07); c.rotation.z = sg * v * 0.7; g.add(c); } return g; },
  colliders: () => [box(3, 2, 0.3)] });
prop('kt_lamp_posts', 'scenery', 'Floodlights', 'A pair of floodlights for night races', { size: [14, 7, 1], props: { width: numP('Spread', 14, [4, 30], [2, 60], 0.5, 'Distance between the poles (m)') }, sizeFor: (part) => [P(part, 'width', 14) + 1, 7, 1],
  mesh: (part, kit) => { const w = P(part, 'width', 14); const g = kit.group(); for (const sx of [-1, 1]) { const p2 = kit.cyl(0.12, 0.18, 6.5, 0x5b6170, 8); p2.position.x = sx * w / 2; g.add(p2); const hd = kit.box(1.2, 0.5, 0.4, 0x30343c); hd.position.set(sx * w / 2 - sx * 0.4, 6.5, 0); g.add(hd); const l = new THREE.Mesh(new THREE.BoxGeometry(1, 0.3, 0.05).translate(sx * w / 2 - sx * 0.4, 6.6, 0.22), glowMat(kit, 0xfff4c8)); l.castShadow = false; g.add(l); } return g; },
  colliders: (part) => [-1, 1].map((sx) => cyl(0.2, 6.5, [sx * P(part, 'width', 14) / 2, 0, 0])) });

flowProps(prop); // rail, wall, glide panel

// ================================================================== karts: bodies, wheels, kites (kart.md section 7)
export const KART_STATS = ['speed', 'accel', 'weight', 'handling', 'grip', 'turbo'];
// [id, label, style, spd, acc, wgt, hnd, grp, trb, trait text, traits]
const BODY_ROWS = [
  ['sprocket', 'Standard Sprocket', 'slide', 0, 0, 0, 0, 0, 0, 'Balanced baseline', {}],
  ['pipsqueak', 'Pipsqueak', 'slide', -2, 2, -2, 2, 0, 1, 'Tiny and nimble', {}],
  ['brick', 'Brick Wagon', 'slide', 1, -2, 3, -2, 1, -1, 'Heavy: shoves others aside', {}],
  ['needle', 'Needle Nose', 'slide', 3, -1, -1, -2, -1, 0, 'Fastest straight-line speed', {}],
  ['dune', 'Dune Hopper', 'slide', -1, 0, 1, 0, 3, -1, 'Off-road penalty halved', { offroad: 0.5 }],
  ['zipcycle', 'Zip Cycle', 'carve', 0, 1, -2, 2, -1, 0, 'Bike: carves tight, wheelies on straights', { bike: 1 }],
  ['chopper', 'Chopper Hog', 'carve', 2, -1, 1, -1, 0, -1, 'Bike: long wheelies, wide carve', { bike: 1 }],
  ['bathtub', 'Bathtub', 'slide', -1, 1, 0, 0, -2, 3, 'Best mini-turbos', {}],
  ['soapbox', 'Soapbox Classic', 'slide', -1, 2, -1, 1, 0, 0, 'Quick off the line', {}],
  ['triwheel', 'Tri-Wheeler', 'slide', 1, 0, -1, 1, -2, 1, 'Tight, quick hops', { hop: 1.25 }],
  ['roller', 'Steam Roller', 'slide', 0, -3, 4, -1, 2, 0, 'Crushes traps without spinning', { crush: 1 }],
  ['windup', 'Wind-Up Mouse', 'slide', -2, 3, -3, 1, 0, 2, 'Start-boost window doubled', { startWindow: 2 }],
  ['dart', 'Paper Dart', 'slide', 2, 0, -3, 0, -1, 0, 'Kite sinks 20% slower', { kiteSink: 0.8 }],
  ['shellback', 'Shellback', 'slide', -1, -1, 2, 0, 1, 0, 'No underwater slowdown', { water: 0 }],
  ['rocketsled', 'Rocket Sled', 'slide', 3, -2, 0, -3, -2, 2, 'Boosts last 10% longer', { boostTime: 1.1 }],
  ['trolley', 'Shopping Trolley', 'slide', 0, 1, -1, -2, -3, 3, 'Comedy pick: coins drift toward it', { magnet: 2 }],
  ['coach', 'Royal Coach', 'slide', 1, -2, 3, -1, 0, 0, 'Stately and heavy', {}],
  ['saucer', 'Hover Saucer', 'slide', 0, 0, -1, 1, -3, 1, 'Ignores surface grip (always 0.8)', { hover: 1 }],
  ['icecream', 'Ice Cream Van', 'slide', -1, -1, 2, 0, 1, 1, 'Its horn plays a tune', { tune: 1 }],
  ['gold', 'Gold Standard', 'slide', 1, 1, 1, 1, 1, 1, 'Reward for all gold trophies', {}],
];
const deltas = (r, o = 3) => Object.fromEntries(KART_STATS.map((k, i) => [k, r[o + i]]));
export const KART_BODIES = BODY_ROWS.map((r) => ({ id: r[0], label: r[1], style: r[2], d: deltas(r), trait: r[9], traits: r[10] }));
const WHEEL_ROWS = [
  ['standard', 'Standard', {}, 'No change', {}], ['slicks', 'Slicks', { speed: 1, grip: -1 }, '+Speed, slippery off-road', { offroadGrip: -0.1 }], ['chunkies', 'Chunkies', { grip: 2, speed: -1 }, 'Big grip', {}],
  ['rollers', 'Rollers', { accel: 2, speed: -1 }, 'Tiny and punchy', {}], ['monsters', 'Monsters', { weight: 2, handling: -1 }, 'Off-road penalty halved', { offroad: 0.5 }],
  ['wooden', 'Wooden', { turbo: 1, grip: -1 }, 'Rattly, better mini-turbos', {}], ['buttons', 'Buttons', { accel: 1, handling: 1, weight: -2 }, 'Light and twitchy', {}],
  ['sponge', 'Sponge', { grip: 1 }, '+5% speed underwater', { waterSpeed: 0.05 }], ['iceblades', 'Ice Blades', { grip: -2 }, 'Ice grips like tarmac', { iceGrip: 1 }],
  ['cloudpuffs', 'Cloud Puffs', { weight: -1 }, 'Kite turns 20% faster', { kiteTurn: 1.2 }], ['cogs', 'Cogs', { turbo: 2, accel: -1 }, 'Strong mini-turbos', {}], ['gilded', 'Gilded', {}, 'Sparkles (reward)', { sparkle: 1 }],
];
export const KART_WHEELS = WHEEL_ROWS.map((r) => ({ id: r[0], label: r[1], d: r[2], trait: r[3], traits: r[4] }));
const KITE_ROWS = [
  ['standard', 'Standard Kite', {}, 'Balanced glide'], ['parasol', 'Parasol', { sink: 0.75, speed: 0.95 }, 'Floats longer, a little slower'], ['plane', 'Paper Plane', { speed: 1.08, sink: 1.15 }, 'Fast, sinks quicker'],
  ['leaf', 'Leaf', { turn: 1.3 }, 'Turns sharply'], ['batwing', 'Bat Wing', { dive: 1.5 }, 'Dives build more speed'], ['tuft', 'Cloud Tuft', { updraft: 1.5 }, 'Updrafts lift 50% more'],
  ['balloons', 'Balloon Bunch', { sink: 0.55, speed: 0.88 }, 'The longest, slowest float'], ['banner', 'Royal Banner', {}, 'Reward: balanced, regal'],
];
export const KART_KITES = KITE_ROWS.map((r) => ({ id: r[0], label: r[1], k: r[2], trait: r[3] }));
export const DRIVER_CLASSES = { feather: { accel: 1, handling: 1, weight: -2 }, middle: {}, hefty: { speed: 1, weight: 2, accel: -1, handling: -1 } };
export const KART_CLASSES = { breezy: { label: 'Breezy', scale: 0.8, autoDrift: true }, brisk: { label: 'Brisk', scale: 1 }, blazing: { label: 'Blazing', scale: 1.25 }, mirror: { label: 'Mirror', scale: 1.25, mirror: true }, bonkers: { label: 'Bonkers', scale: 1.5, brakeDrift: true } };
// stats(body, wheels, kite, driver) -> {speed..turbo (1..10), traits, style, kite}
export function kartStats(body = 'sprocket', wheels = 'standard', kite = 'standard', driver = 'middle') {
  const B = OWN_KARTS[body] || KART_BODIES.find((b) => b.id === body) || KART_BODIES[0], W = KART_WHEELS.find((w) => w.id === wheels) || KART_WHEELS[0], K = KART_KITES.find((k) => k.id === kite) || KART_KITES[0], D = DRIVER_CLASSES[driver] || {};
  const out = {}; for (const k of KART_STATS) out[k] = clamp(5 + (B.d[k] || 0) + (W.d[k] || 0) + (D[k] || 0), 1, 10);
  if (OWN_KARTS[body]) for (const k of ['offroad', 'arsenal']) out[k] = clamp(5 + (B.d[k] || 0), 1, 10);
  out.traits = { ...W.traits, ...B.traits, offroad: (B.traits.offroad ?? 1) * (W.traits.offroad ?? 1) }; out.style = B.style; out.kite = { sink: 1, speed: 1, turn: 1, dive: 1, updraft: 1, ...K.k }; out.body = B.id; out.wheels = W.id; out.kiteId = K.id;
  return out;
}
const PAINTS = { red: 0xe8453c, blue: 0x3f7fe8, green: 0x34c768, yellow: 0xffc61a, purple: 0x9b6bff, orange: 0xff8a1f, pink: 0xff6fb5, teal: 0x2fc6c0, white: 0xf2f2f2, black: 0x2b2d33 };
function wheelMesh(kit, id, r, w) {
  const g = kit.group(); const spin = kit.group(); g.add(spin);
  const tyreC = { wooden: 0x8a5a32, sponge: 0xffe15a, cloudpuffs: 0xffffff, gilded: 0xd8a62a, buttons: 0xff6fb5, cogs: 0x8a96a8, iceblades: 0xbfefff }[id] ?? 0x23252b;
  let tyre;
  if (id === 'cogs') { tyre = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w, 10).rotateZ(Math.PI / 2), kit.mat(tyreC)); }
  else if (id === 'cloudpuffs') { tyre = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8).scale(w / r / 1.2, 1, 1), kit.mat(tyreC)); }
  else if (id === 'iceblades') { tyre = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w * 0.35, 18).rotateZ(Math.PI / 2), kit.mat(tyreC, { emissive: 0x1a6f9f })); }
  else tyre = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w, id === 'monsters' ? 12 : 16).rotateZ(Math.PI / 2), kit.mat(tyreC));
  tyre.castShadow = true; spin.add(tyre);
  if (id !== 'cloudpuffs') { const hub = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.45, r * 0.45, w + 0.03, 8).rotateZ(Math.PI / 2), kit.mat(id === 'gilded' ? 0xffd23f : id === 'buttons' ? 0xffffff : 0xd8dee8)); spin.add(hub); }
  if (id === 'buttons') for (const a of [0, Math.PI / 2, Math.PI, Math.PI * 1.5]) { const hole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, w + 0.05, 6).rotateZ(Math.PI / 2), kit.mat(0x2b2d33)); hole.position.set(0, Math.cos(a) * r * 0.2, Math.sin(a) * r * 0.2); spin.add(hole); }
  if (id === 'monsters' || id === 'chunkies') for (let k = 0; k < 8; k++) { const lug = new THREE.Mesh(new THREE.BoxGeometry(w * 1.02, 0.06, 0.1), kit.mat(0x1a1b20)); const a = (k / 8) * Math.PI * 2; lug.position.set(0, Math.cos(a) * r, Math.sin(a) * r); lug.rotation.x = -a; spin.add(lug); }
  return { g, spin };
}
// layout of wheel pivots per body: [x, z, front?, r, w]
const WHEEL_LAYOUT = { zipcycle: [[0, 0.75, 1, 0.34, 0.22], [0, -0.75, 0, 0.36, 0.26]], chopper: [[0, 1.1, 1, 0.34, 0.2], [0, -0.8, 0, 0.4, 0.3]], triwheel: [[0, 0.85, 1, 0.3, 0.26], [-0.78, -0.75, 0, 0.34, 0.34], [0.78, -0.75, 0, 0.34, 0.34]], saucer: [], roller: [[-0.8, -0.75, 0, 0.38, 0.34], [0.8, -0.75, 0, 0.38, 0.34]] };
const DEFAULT_LAYOUT = [[-0.78, 0.8, 1, 0.3, 0.3], [0.78, 0.8, 1, 0.3, 0.3], [-0.8, -0.8, 0, 0.34, 0.38], [0.8, -0.8, 0, 0.34, 0.38]];
function bodyParts(kit, id, c, vis) {
  const add2 = (m, x, y, z, rx = 0, ry = 0, rz = 0) => { m.position.set(x, y, z); m.rotation.set(rx, ry, rz); vis.add(m); return m; };
  const dark = 0x2b2d33, trim = 0xffd23f, metal = 0xd8dee8;
  switch (id) {
    case 'pipsqueak': add2(kit.blob(0.62, c, undefined, 1.1, 0.6, 1.3), 0, 0.12, 0); add2(kit.roundedBox(0.7, 0.4, 0.3, 0.1, dark), 0, 0.55, -0.45); break;
    case 'brick': add2(kit.roundedBox(1.6, 0.6, 2.4, 0.08, c), 0, 0.18, 0); add2(kit.box(1.66, 0.12, 2.46, dark), 0, 0.5, 0); add2(kit.roundedBox(0.9, 0.55, 0.35, 0.1, dark), 0, 0.78, -0.6); add2(kit.box(1.7, 0.3, 0.2, metal), 0, 0.25, 1.25); break;
    case 'needle': add2(kit.roundedBox(1.0, 0.34, 2.2, 0.12, c), 0, 0.2, -0.2); add2(kit.cone(0.32, 1.4, c, 12), 0, 0.37, 1.55, Math.PI / 2); add2(kit.box(1.8, 0.07, 0.4, trim), 0, 0.95, -1.15); add2(kit.roundedBox(0.7, 0.5, 0.3, 0.1, dark), 0, 0.5, -0.6); break;
    case 'dune': add2(kit.roundedBox(1.3, 0.35, 2.0, 0.1, c), 0, 0.3, 0); for (const sx of [-1, 1]) { add2(kit.cyl(0.05, 0.05, 1.3, metal, 6), sx * 0.55, 0.6, -0.3, 0.3); add2(kit.cyl(0.05, 0.05, 1.3, metal, 6), sx * 0.55, 0.6, 0.45, -0.5); } add2(kit.box(1.2, 0.06, 0.06, metal), 0, 1.75, 0); add2(kit.roundedBox(0.75, 0.5, 0.3, 0.1, dark), 0, 0.62, -0.5); break;
    case 'zipcycle': case 'chopper': { const L = id === 'chopper' ? 1.9 : 1.5; add2(kit.roundedBox(0.45, 0.35, L, 0.12, c), 0, 0.42, 0); add2(kit.roundedBox(0.4, 0.22, 0.6, 0.08, dark), 0, 0.72, -0.25); const fork = kit.cyl(0.04, 0.04, 0.9, metal, 6); add2(fork, 0, 0.45, L / 2 + (id === 'chopper' ? 0.15 : 0), id === 'chopper' ? -0.6 : -0.3); add2(kit.box(0.9, 0.05, 0.05, metal), 0, 1.15, L / 2 - 0.15); break; }
    case 'bathtub': { const tub = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.7, 0.6, 20, 1, true).scale(0.9, 1, 1.4).translate(0, 0.55, 0), kit.mat(0xffffff, { side: THREE.DoubleSide })); tub.castShadow = true; vis.add(tub); add2(kit.cyl(0.6, 0.6, 0.06, 0xffffff, 20), 0, 0.27, 0).scale.set(0.9, 1, 1.35); const rim = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.07, 8, 28).rotateX(Math.PI / 2).scale(0.9, 1, 1.4).translate(0, 0.85, 0), kit.mat(0xffffff)); vis.add(rim); add2(kit.cyl(0.04, 0.04, 0.4, metal, 6), 0, 0.85, 1.0); add2(kit.sphere(0.25, 0x9fdcff), 0.25, 0.75, 0.4); add2(kit.sphere(0.12, 0xffd23f), -0.3, 0.8, -0.6); break; }
    case 'soapbox': add2(kit.roundedBox(1.2, 0.5, 2.0, 0.04, 0xb0773c), 0, 0.25, 0); add2(kit.box(1.24, 0.08, 2.04, 0x6e4422), 0, 0.6, 0); add2(kit.box(0.9, 0.3, 0.05, c), 0, 0.5, 1.02); add2(kit.cyl(0.05, 0.05, 0.6, dark, 6), 0, 0.55, 0.65, -0.6); break;
    case 'triwheel': add2(kit.roundedBox(1.0, 0.4, 2.0, 0.15, c), 0, 0.25, -0.1).scale.set(1, 1, 1); add2(kit.cone(0.4, 0.8, c, 12), 0, 0.45, 0.85, Math.PI / 2); add2(kit.roundedBox(0.75, 0.5, 0.3, 0.1, dark), 0, 0.55, -0.6); break;
    case 'roller': { add2(kit.roundedBox(1.4, 0.7, 1.6, 0.12, c), 0, 0.3, -0.3); const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 1.7, 20).rotateZ(Math.PI / 2), kit.mat(0x5b6170)); drum.position.set(0, 0.5, 1.0); drum.castShadow = true; vis.add(drum); vis.userData.drum = drum; add2(kit.cyl(0.14, 0.17, 0.9, dark, 10), 0.4, 1.0, -0.6); add2(kit.box(1.6, 0.1, 0.4, trim), 0, 1.02, 0.95); break; }
    case 'windup': { add2(kit.blob(0.7, 0xb8c0cc, undefined, 1, 0.75, 1.4), 0, 0.15, 0); for (const sx of [-1, 1]) add2(kit.cyl(0.28, 0.28, 0.05, 0xffb0c8, 14), sx * 0.4, 1.0, 0.75, Math.PI / 2); add2(kit.sphere(0.1, dark), 0, 0.55, 1.05); const key = kit.group(); key.add(kit.cyl(0.04, 0.04, 0.5, trim, 6)); const b2 = kit.box(0.5, 0.25, 0.05, trim); b2.position.y = 0.5; key.add(b2); add2(key, 0, 0.6, -1.0, -Math.PI / 2); vis.userData.key = key; add2(new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.03, 6, 16, Math.PI), kit.mat(0xffb0c8)), 0, 0.5, -1.0); break; }
    case 'dart': { const s = new THREE.Shape(); s.moveTo(0, 1.4); s.lineTo(0.85, -1.1); s.lineTo(0, -0.7); s.lineTo(-0.85, -1.1); s.closePath(); const geo = new THREE.ExtrudeGeometry(s, { depth: 0.12, bevelEnabled: false }); geo.rotateX(-Math.PI / 2); const m = new THREE.Mesh(geo, kit.mat(0xf8f4e8)); m.position.y = 0.35; m.castShadow = true; vis.add(m); add2(kit.box(0.05, 0.5, 1.6, c), 0, 0.45, -0.1); add2(kit.roundedBox(0.6, 0.4, 0.3, 0.1, dark), 0, 0.55, -0.6); break; }
    case 'shellback': { const sh = new THREE.Mesh(new THREE.SphereGeometry(0.95, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(0.85, 0.65, 1.25).translate(0, 0.3, 0), kit.mat(0x3f8a4a)); sh.castShadow = true; vis.add(sh); for (let k = 0; k < 5; k++) add2(kit.cyl(0.22, 0.22, 0.06, 0xb7d36a, 6), Math.cos(k * 1.26) * 0.35, 0.86, Math.sin(k * 1.26) * 0.5); add2(kit.sphere(0.25, 0x8ac26a), 0, 0.35, 1.25); break; }
    case 'rocketsled': { add2(kit.roundedBox(1.1, 0.3, 2.2, 0.1, c), 0, 0.2, 0); const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.4, 1.4, 14).rotateX(Math.PI / 2), kit.mat(metal)); tube.position.set(0, 0.65, -0.55); tube.castShadow = true; vis.add(tube); add2(kit.cone(0.35, 0.5, 0xff4d4d, 14), 0, 0.65, 0.4, Math.PI / 2); for (const sx of [-1, 1]) add2(kit.wedge(0.06, 0.45, 0.5, 0xff4d4d), sx * 0.38, 0.6, -1.0); add2(kit.box(1.3, 0.05, 2.4, metal), 0, 0.05, 0); break; }
    case 'trolley': { const m = kit.mat(metal); for (let k = 0; k <= 5; k++) add2(new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.03, 0.03), m), 0, 0.35 + k * 0.13, -0.8 + k * 0.02); for (let k = 0; k <= 6; k++) add2(new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 1.8), m), -0.6 + k * 0.2, 0.35, 0); for (const sx of [-1, 1]) add2(new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.7, 1.8), m), sx * 0.6, 0.65, 0); add2(new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.7, 0.03), m), 0, 0.65, 0.9); add2(kit.cyl(0.04, 0.04, 1.2, 0xff4d4d, 6), 0, 1.15, -1.05, 0, 0, Math.PI / 2); add2(kit.box(1.2, 0.04, 1.8, 0x8a96a8), 0, 0.3, 0); break; }
    case 'coach': { add2(kit.roundedBox(1.4, 0.9, 1.9, 0.3, c), 0, 0.3, 0); add2(kit.box(1.5, 0.08, 2.0, trim), 0, 1.2, 0); for (const sx of [-1, 1]) add2(kit.box(0.04, 0.4, 0.6, 0xbfefff), sx * 0.71, 0.75, 0.2); const crown = kit.group(); crown.add(kit.cyl(0.25, 0.3, 0.15, trim, 10)); for (let k = 0; k < 5; k++) { const sp = kit.cone(0.06, 0.18, trim, 6); sp.position.set(Math.cos(k * 1.26) * 0.25, 0.15, Math.sin(k * 1.26) * 0.25); crown.add(sp); } add2(crown, 0, 1.28, 0.3); break; }
    case 'saucer': { const d = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 1.15, 0.35, 24).translate(0, 0.45, 0), kit.mat(c)); d.castShadow = true; vis.add(d); const dome = new THREE.Mesh(new THREE.SphereGeometry(0.55, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 0.62, -0.1), kit.mat(0xbfefff, { transparent: true, opacity: 0.55 })); dome.castShadow = false; vis.add(dome); const ring = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.06, 6, 28).rotateX(Math.PI / 2).translate(0, 0.32, 0), glowMat(kit, 0x7ff3ff)); vis.add(ring); for (let k = 0; k < 6; k++) add2(kit.sphere(0.08, 0xffd23f), Math.cos(k * 1.05) * 0.9, 0.5, Math.sin(k * 1.05) * 0.9); break; }
    case 'icecream': { add2(kit.roundedBox(1.4, 1.0, 2.2, 0.15, 0xfff4e0), 0, 0.25, 0); add2(kit.box(1.44, 0.3, 2.24, 0xff9ac8), 0, 0.5, 0); add2(kit.box(0.05, 0.5, 0.9, 0x9fdcff), 0.72, 0.85, -0.2); const cone = kit.cone(0.28, 0.6, 0xd8a65a, 10); cone.rotation.x = Math.PI; add2(cone, 0, 1.85, -0.5); add2(kit.sphere(0.32, 0xff9ac8), 0, 1.75, -0.5); add2(kit.box(1.2, 0.35, 0.05, 0x9fdcff), 0, 0.95, 1.12); break; }
    case 'gold': c = 0xffc61a; // fall through: a gilded standard kart
    // falls through
    case 'sprocket': default: {
      add2(kit.roundedBox(1.4, 0.38, 2.3, 0.12, c), 0, 0.22, 0); add2(kit.roundedBox(1.1, 0.3, 0.6, 0.1, trim), 0, 0.26, 1.2); add2(kit.box(1.5, 0.16, 0.2, dark), 0, 0.24, 1.5);
      add2(kit.roundedBox(0.8, 0.55, 0.35, 0.1, dark), 0, 0.55, -0.55); add2(kit.box(1.5, 0.08, 0.35, trim), 0, 1.0, -1.05);
      for (const sx of [-1, 1]) { add2(kit.box(0.08, 0.42, 0.12, dark), sx * 0.5, 0.58, -1.0); add2(kit.cyl(0.08, 0.1, 0.35, metal, 8), sx * 0.3, 0.35, -1.15, -Math.PI / 2 + 0.3); }
      break;
    }
  }
  return c;
}
function kiteMesh(kit, id, c) {
  const g = kit.group(); const span = id === 'balloons' ? 1.8 : 3.2;
  if (id === 'balloons') { const cols = [0xff5a4a, 0xffd23f, 0x4d8dff, 0x34c768, 0xff8ad8]; cols.forEach((cc, k) => { const b = kit.sphere(0.42, cc); b.position.set(Math.cos(k * 1.26) * 0.55, 1.2 + (k % 2) * 0.3, Math.sin(k * 1.26) * 0.55); g.add(b); }); for (let k = 0; k < 5; k++) { const st = kit.cyl(0.01, 0.01, 1.2, 0xffffff, 4); st.position.set(Math.cos(k * 1.26) * 0.27, 0, Math.sin(k * 1.26) * 0.27); g.add(st); } return g; }
  if (id === 'parasol') { const top = new THREE.Mesh(new THREE.ConeGeometry(1.7, 0.6, 12, 1, true).translate(0, 1.9, 0), kit.mat(c, { side: THREE.DoubleSide })); top.castShadow = true; g.add(top); g.add(kit.cyl(0.03, 0.03, 1.9, 0x5b3a22, 6)); return g; }
  const shape = new THREE.Shape();
  if (id === 'batwing') { shape.moveTo(0, 0.4); for (let k = 0; k <= 6; k++) { const x = (k / 6) * span / 2; shape.lineTo(x, 0.4 - (k % 2 ? 0.45 : 0.1) - k * 0.05); } shape.lineTo(0, -0.4); for (let k = 6; k >= 0; k--) { const x = -(k / 6) * span / 2; shape.lineTo(x, 0.4 - (k % 2 ? 0.45 : 0.1) - k * 0.05); } }
  else if (id === 'leaf') { shape.moveTo(0, 0.9); shape.quadraticCurveTo(span / 2, 0.3, 0, -0.9); shape.quadraticCurveTo(-span / 2, 0.3, 0, 0.9); }
  else if (id === 'plane') { shape.moveTo(0, 1.0); shape.lineTo(span / 2, -0.6); shape.lineTo(0, -0.3); shape.lineTo(-span / 2, -0.6); shape.closePath(); }
  else if (id === 'tuft') { const cl = kit.cloud ? kit.cloud(1.1) : kit.sphere(0.8, 0xffffff); cl.position.y = 1.3; g.add(cl); return g; }
  else { shape.moveTo(0, 0.6); shape.lineTo(span / 2, 0); shape.lineTo(0, -0.5); shape.lineTo(-span / 2, 0); shape.closePath(); }
  const geo = new THREE.ShapeGeometry(shape); geo.rotateX(-Math.PI / 2 + 0.25); geo.translate(0, 1.7, -0.2);
  const m = new THREE.Mesh(geo, kit.mat(id === 'banner' ? 0x9b2a4a : id === 'leaf' ? 0x5bbf4a : c, { side: THREE.DoubleSide })); m.castShadow = true; g.add(m);
  for (const sx of [-1, 1]) { const st = kit.cyl(0.015, 0.015, 1.5, 0xffffff, 4); st.position.set(sx * 0.4, 0.2, -0.1); st.rotation.z = -sx * 0.35; g.add(st); }
  if (id === 'banner') { const t = kit.box(span * 0.5, 0.05, 0.25, 0xffd23f); t.position.set(0, 1.75, 0.25); g.add(t); }
  return g;
}
export function kartMesh(part, kit) {
  const pr = part?.props || {}; const body = pr.body || 'sprocket'; const c = new THREE.Color(PAINTS[pr.paint] ?? (typeof pr.paint === 'string' && pr.paint[0] === '#' ? pr.paint : PAINTS.red)).getHex();
  const g = kit.group(); const vis = kit.group(); g.add(vis); const bodyG = kit.group(); vis.add(bodyG);
  bodyParts(kit, body, c, bodyG);
  const wheels = [], fronts = []; const lay = WHEEL_LAYOUT[body] || DEFAULT_LAYOUT; const wid = pr.wheels || 'standard';
  const wsc = wid === 'monsters' ? 1.35 : wid === 'rollers' ? 0.7 : 1;
  for (const [x, z, f, r, w] of lay) { const piv = kit.group(); piv.position.set(x * (wid === 'monsters' ? 1.08 : 1), r * wsc, z); vis.add(piv); const wm = wheelMesh(kit, wid, r * wsc, w * (wid === 'monsters' ? 1.2 : 1)); piv.add(wm.g); wheels.push(wm.spin); if (f) fronts.push(piv); }
  if (wid === 'monsters') bodyG.position.y = 0.2;
  if (body === 'saucer') { bodyG.position.y = 0.15; for (const k of [0, 1, 2]) { const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 0.12, 12), glowMat(kit, 0x7ff3ff)); pad.position.set(Math.cos(k * 2.09) * 0.6, 0.1, Math.sin(k * 2.09) * 0.6); vis.add(pad); } }
  const gear = kartGear(vis, kit);
  const kite = kiteMesh(kit, pr.kite || 'standard', c); kite.position.set(0, 0.6, -0.2); kite.scale.setScalar(0.01); kite.visible = false; vis.add(kite);
  const number = Number.isFinite(+pr.number) && +pr.number > 0 ? +pr.number : 0;
  if (number) { const plate = kit.roundedBox(0.5, 0.36, 0.06, 0.05, 0xffffff); plate.position.set(0, 0.35, 1.52); vis.add(plate); }
  g.userData.refs = { vis, body: bodyG, wheels, fronts, ...gear, kite, drum: bodyG.userData.drum, key: bodyG.userData.key };
  return g;
}
// hover pads that fold out on mag-rail and a propeller for underwater, both hidden until then
function kartGear(vis, kit, tail = -1.35) {
  const pads = kit.group(); for (const [x, z] of [[-0.75, 0.8], [0.75, 0.8], [-0.75, -0.8], [0.75, -0.8]]) { const p2 = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.1, 12), glowMat(kit, 0x9b6bff)); p2.position.set(x, 0.08, z); pads.add(p2); } pads.visible = false; vis.add(pads);
  const prop2 = kit.group(); const hubp = kit.cyl(0.08, 0.08, 0.25, 0x8a96a8, 8); hubp.rotation.x = Math.PI / 2; prop2.add(hubp); for (let k = 0; k < 3; k++) { const bl = kit.box(0.08, 0.5, 0.04, 0xffd23f); bl.position.y = 0.2; const pv = kit.group(); pv.rotation.z = (k * Math.PI * 2) / 3; pv.add(bl); prop2.add(pv); } prop2.position.set(0, 0.35, tail); prop2.visible = false; vis.add(prop2);
  return { pads, prop: prop2 };
}

// ================================================================== kit core registry (physics module registers itself; no static import)
let CORE = null; let coreLoading = null;
export function setKartCore(core) { CORE = core || null; }
export function getKartCore() { return CORE; }
// browser: the first kart part shown in the editor starts loading the kit chunk, so play never waits on it (index.js also imports it)
function warmCore() { if (CORE || coreLoading || typeof window === 'undefined') return; try { coreLoading = import('../kits/kart/physics/index.js').catch((e) => { coreLoading = null; console.warn('[kart] kit failed to load', e); }); } catch (e) { coreLoading = null; } }

// ================================================================== runtime entities for prop pieces (hazards, breakable wall, toll gate)
import { Entity } from '../play/Entity.js';
class KtProp extends Entity {
  constructor(part, ctx) {
    super(part, ctx); this.refs = this.object3D.userData?.refs || {}; this.t = 0; this.kartPiece = true;
    const pr = part.props || {}; this.period = Math.max(0.3, P(part, 'period', 3)); this.phase = P(part, 'phase', 0); this.broken = 0; this.alwaysActive = true;
    void pr;
  }
  get cycle() { const t = (this.ctx.time || 0) / this.period + this.phase; return t - Math.floor(t); }
  update(dt) {
    this.t += dt; const q = this.cycle, h = this.def?.hazard, r = this.refs;
    if (h === 'mallet' && r.piv) r.piv.rotation.z = Math.sin(q * Math.PI * 2) * 1.05;
    if (h === 'crusher' && r.blk) r.blk.position.y = this._crushY(q);
    if (h === 'flame' && r.fl) { const on = q > 0.55 && q < 0.85; r.fl.visible = on; if (on) r.fl.scale.set(P(this.part, 'reach', 8) * (0.9 + 0.1 * Math.sin(this.t * 40)), 1 + 0.15 * Math.sin(this.t * 31), 1 + 0.15 * Math.sin(this.t * 27)); }
    if (h === 'geyser' && r.jet) { const on = q > 0.7 && q < 0.9; r.jet.visible = on; if (on) r.jet.scale.set(1, 6 + 4 * Math.sin(this.t * 20), 1); }
    if (h === 'swing' && r.piv) r.piv.rotation.y = Math.sin(q * Math.PI * 2) * 1.2 - 0.2;
    if (h === 'boulder' && r.boulder) { const span = P(this.part, 'span', 16), rr = P(this.part, 'radius', 1.4); const x = (q * 1.25 - 0.125) * span - span / 2; r.boulder.position.set(-x, rr, 0); r.rock.rotation.z = x / rr; r.boulder.visible = Math.abs(x) < span / 2 + rr; }
    if (this.def?.id === 'kt_breakable_wall' && this.broken > 0) { this.broken -= dt; if (this.broken <= 0 && P(this.part, 'regrow', 20) > 0) this.setBroken(false); }
    if (this.def?.id === 'kt_toll_gate' && r.arm) { this._open = Math.max(0, (this._open || 0) - dt); r.arm.rotation.z = Math.min(1.4, (r.arm.rotation.z || 0) + (this._open > 0 ? 6 : -6) * dt); if (r.arm.rotation.z < 0) r.arm.rotation.z = 0; }
  }
  _crushY(q) { return q < 0.5 ? 4 : q < 0.58 ? 4 - ((q - 0.5) / 0.08) * 4 : q < 0.78 ? 0 : 4 * ((q - 0.78) / 0.22); }
  // local point (part frame, unscaled) of a kart -> hit kind or null
  kartHit(l, body) {
    const h = this.def?.hazard; const q = this.cycle;
    if (h === 'mallet') { const a = Math.sin(q * Math.PI * 2) * 1.05; const hx = Math.sin(a) * 6.1, hy = 7.4 - Math.cos(a) * 6.1; return Math.hypot(l.x - hx, l.y + 0.6 - hy) < 1.6 && Math.abs(l.z) < 1.3 ? 'tumble' : null; }
    if (h === 'crusher') { const y = this._crushY(q); return y < 1.1 && Math.abs(l.z) < 1.3 && Math.abs(l.x) < P(this.part, 'width', 12) / 2 ? 'squash' : null; }
    if (h === 'flame') { const on = q > 0.55 && q < 0.85; return on && l.x < -0.6 && l.x > -1 - P(this.part, 'reach', 8) && Math.abs(l.z) < 1 && l.y < 2 ? 'spin' : null; }
    if (h === 'geyser') { const on = q > 0.7 && q < 0.9; return on && Math.hypot(l.x, l.z) < 1.6 ? { launch: P(this.part, 'power', 20) } : null; }
    if (h === 'swing') { const a = Math.sin(q * Math.PI * 2) * 1.2 - 0.2; const L = P(this.part, 'length', 8); const ax = Math.sin(a), az = Math.cos(a); const t = clamp(l.x * ax + l.z * az, 0, L); return Math.hypot(l.x - ax * t, l.z - az * t) < 1.1 && l.y < 1.8 ? 'spin' : null; }
    if (h === 'boulder') { const span = P(this.part, 'span', 16), rr = P(this.part, 'radius', 1.4); const x = -((q * 1.25 - 0.125) * span - span / 2); return Math.hypot(l.x - x, l.z, l.y + 0.5 - rr) < rr + 0.9 ? 'tumble' : null; }
    void body; return null;
  }
  setBroken(on) {
    if (on) { this.broken = Math.max(0.01, P(this.part, 'regrow', 20)) || 9999; this.object3D.visible = false; this.setCollidersEnabled(false); try { this.ctx.particles?.burst?.('debris', this.pos.clone().setY(this.pos.y + 1), { count: 24, color: 0xc48a4a }); this.ctx.audio?.play?.('break', { pos: this.pos }); } catch (e) { /* */ } }
    else { this.broken = 0; this.object3D.visible = true; this.setCollidersEnabled(true); try { this.ctx.particles?.burst?.('poof', this.pos.clone().setY(this.pos.y + 1), { count: 10 }); } catch (e) { /* */ } }
  }
  openToll() { this._open = 1.2; }
  onRuleAction(verb) { if (this.def?.id === 'kt_breakable_wall') { if (verb === 'open' || verb === 'vanish') { this.setBroken(true); return true; } if (verb === 'close' || verb === 'appear') { this.setBroken(false); return true; } } return false; }
}
// ribbon piece entity: static road, plus the switch junction's gate state
class KtRibbon extends Entity {
  constructor(part, ctx) {
    super(part, ctx); this.kartPiece = true; this.refs = this.object3D.userData?.refs || {};
    const pr = part.props || {}; this.gateOpen = pr.open === 'right' ? 1 : 0; this._lap = 0; this.switchOn = pr.switchOn || 'lap'; this.channel = pr.channel || 'A';
    this._applyGate();
  }
  _applyGate() { const g0 = this.refs.gate0, g1 = this.refs.gate1; if (g0) g0.visible = this.gateOpen !== 0; if (g1) g1.visible = this.gateOpen !== 1; }
  // which branch gate bits are closed (the track service asks): bit index -> true when blocked
  gateBlocked(bit) { return this.part.type === 'kt_switch_junction' && bit >= 0 && bit !== this.gateOpen; }
  flip() { this.gateOpen = 1 - this.gateOpen; this._applyGate(); try { this.ctx.audio?.play?.('switch', { pos: this.pos }); } catch (e) { /* */ } }
  onSignal(ch, on) { if (this.part.type === 'kt_switch_junction' && this.switchOn === 'channel' && ch === this.channel) { const want = on ? 1 - (this.part.props?.open === 'right' ? 1 : 0) : (this.part.props?.open === 'right' ? 1 : 0); if (want !== this.gateOpen) this.flip(); } }
  onLap(n) { if (this.part.type === 'kt_switch_junction' && this.switchOn === 'lap' && n !== this._lap) { this._lap = n; this.flip(); } }
  onRuleAction(verb, args) { if (this.part.type !== 'kt_switch_junction') return false; if (verb === 'toggle') { this.flip(); return true; } if (verb === 'open' || verb === 'close') { const want = (verb === 'open') === (String(args?.value || '') !== 'right') ? 0 : 1; if (want !== this.gateOpen) this.flip(); return true; } return false; }
}
class KartFallback extends Entity {
  constructor(part, ctx) { super(part, ctx); if (!KartFallback.warned) { KartFallback.warned = true; console.warn('[kart] kart_racer: the kart kit is not loaded (src/kits/kart/index.js must import src/kits/kart/physics/index.js)'); } }
}

// ================================================================== editor: socket gizmo, selection actions (lazy code)
function socketGizmo(part, kit) {
  const g = new THREE.Group(); const k = pieceGeom(part); if (!k) return g;
  for (const s of k.sockets) {
    const col = s.type === 'in' ? 0x34c768 : 0xff8a1f; const dir = new THREE.Vector3(...s.t); const at = new THREE.Vector3(...s.pos).addScaledVector(new THREE.Vector3(...s.u), 0.25);
    const ah = new THREE.ArrowHelper(dir, at.clone().addScaledVector(dir, s.type === 'in' ? -2.2 : 0), 2.2, col, 0.8, 0.6); g.add(ah);
    const ring = new THREE.Mesh(new THREE.RingGeometry(s.w / 2 - 0.15, s.w / 2, 24), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthTest: false }));
    ring.position.copy(at); ring.lookAt(at.clone().add(dir)); g.add(ring);
  }
  void kit; return g;
}
export const isRibPiece = (p) => !!p && RIB_BY_ID.has(p.type);

// ================================================================== defs
const KIT = 'kart';
const low = (b, i) => (i === 1 ? Math.min(0, b.min[1]) : b.min[i]);
function ribbonDef(r) {
  const props = { ...COMMON({ width: r.width, edgeL: r.edgeL, edgeR: r.edgeR, surface: r.surface, rollIn: r.rollIn, supports: r.supports }), ...r.props };
  return {
    id: r.id, category: 'sports', kit: KIT, label: r.label, description: r.desc, tags: ['kart', 'track', 'road', r.fam, 'kit:kart'], family: r.fam, scaleMode: 'none', size: [12, 2, 16],
    props, kartTrack: true, editorHint: 'Select it and use Next piece to keep building',
    // a road starts where it is placed, so its outline lies ahead of that point
    measures: { x: 'width', z: props.length ? 'length' : props.radius ? 'radius' : null, also: ['rise', 'risePer', 'height', 'depth', 'amp', 'offset', 'widthB', 'radius'] },
    sizeFor: (part) => { const b = pieceGeom(part)?.bounds; return b ? [0, 1, 2].map((i) => Math.max(0.05, r3(b.max[i] - low(b, i)))) : [12, 2, 16]; },
    baseFor: (part) => { const b = pieceGeom(part)?.bounds; return b ? [r3((b.min[0] + b.max[0]) / 2), r3(low(b, 1)), r3((b.min[2] + b.max[2]) / 2)] : [0, 0, 0]; },
    buildMesh: (part, kit) => { warmCore(); const g = ribbonMesh(part, kit); if (r.decorate) { try { const d = r.decorate(part, kit, pieceGeom(part)); if (d) g.add(d); } catch (e) { console.warn('[kart] decorate ' + r.id, e); } } return g; },
    colliders: (part) => { const out = ribbonCollidersOf(part); if (r.decorColliders) { try { out.push(...(r.decorColliders(part, pieceGeom(part)) || [])); } catch (e) { /* degenerate */ } } return out; },
    create: r.create || ((part, ctx) => new KtRibbon(part, ctx)),
    editorGizmo: (part, kit) => socketGizmo(part, kit),
    accepts: r.id === 'kt_switch_junction' ? ['toggle', 'open', 'close'] : r.accepts,
    ...(r.extraDef || {}),
  };
}
const ribbonDefs = RIB.map(ribbonDef);
const propDefs = PROPS.map((o) => ({
  id: o.id, category: 'sports', kit: KIT, label: o.label, description: o.desc, tags: ['kart', 'track', o.fam, 'kit:kart'], family: o.fam, scaleMode: 'none', size: o.size, props: o.props || {},
  sizeFor: o.sizeFor, buildMesh: (part, kit) => { warmCore(); const g=o.mesh(part, kit); if(o.editorOnly&&g)g.userData.editorOnly=true; return g; }, colliders: o.colliders, kartZone: o.kartZone, hazard: o.hazard, editorGizmo: o.editorGizmo,
  create: o.create ? (part, ctx) => new KtProp(part, ctx) : undefined, accepts: o.id === 'kt_breakable_wall' ? ['open', 'close'] : undefined, ...(o.extra || {}),
}));
const bodyOpts = KART_BODIES.map((b) => b.id), wheelOpts = KART_WHEELS.map((w) => w.id), kiteOpts = KART_KITES.map((k) => k.id);
const kartDef = {
  id: 'kart_racer', category: 'vehicles', kit: KIT, label: 'Racing Kart', description: 'Hop in and race: hold Hop while turning to drift and charge a mini-turbo (blue, orange, violet), press Trick off ramps for a boost. Sticks to loops and mag rails; a toy crane fetches it if it falls',
  tags: ['kart', 'vehicle', 'drift', 'race', 'kit:kart'], scaleMode: 'none', size: [1.8, 1.3, 2.8], isKart: true,
  props: {
    body: selP('Body', bodyOpts, 'sprocket', KART_BODIES.map((b) => `${b.label}: ${b.trait}`).join(' | ')),
    wheels: selP('Wheels', wheelOpts, 'standard', KART_WHEELS.map((w) => `${w.label}: ${w.trait}`).join(' | ')),
    kite: selP('Kite', kiteOpts, 'standard', KART_KITES.map((k) => `${k.label}: ${k.trait}`).join(' | ')),
    paint: selP('Paint', Object.keys(PAINTS), 'red', 'Body colour'),
    driver: selP('Driver size', ['auto', 'feather', 'middle', 'hefty'], 'auto', 'Feather: quicker and lighter; hefty: faster and heavier; auto follows the hero'),
    cc: selP('Speed class', Object.keys(KART_CLASSES), 'brisk', 'Breezy (gentle, auto-drift), Brisk, Blazing, Mirror, Bonkers'),
    autoDrift: boolP('Auto-drift', false, 'Assist for young players: drifts start by themselves on hard steering (max tier Flare)'),
    number: numP('Number', 0, [0, 99], [0, 99], 1, 'Race number on the nose (0 = none)'),
  },
  buildMesh: (part, kit) => { warmCore(); return kartMesh(part, kit); },
  create: (part, ctx) => { const c = CORE; if (c?.createKart) { try { return c.createKart(part, ctx); } catch (e) { console.error('[kart] createKart', e); } } return new KartFallback(part, ctx); },
};
// a kart of the successor: the same kart to drive, with its own look and its own handling
const ownKart = (id, description) => {
  const M = KART_MODELS[id], { driver, cc, autoDrift } = kartDef.props;
  return {
    ...kartDef, id, label: M.label, description, size: M.size, rideGroup: 'kart', inside: false, props: { driver, cc, autoDrift }, palette: M.palette, hideWash: true,
    buildMesh: (part, kit) => { warmCore(); const g = ownKartMesh(part, id), r = g.userData.refs; Object.assign(r, kartGear(r.vis, kit, -M.size[2] / 2)); return g; },
  };
};
const ownKarts = [
  ownKart('ladmobile', 'The basic kart, good at everything. Hop in and race: drift through turns for a boost, do tricks in the air, ride rails and walls'),
  ownKart('lassmobile', 'A small, nimble kart: quick off the line, tight in turns and with longer drift boosts, but with a lower top speed'),
];
const ALL_DEFS = [...ribbonDefs, ...propDefs, kartDef, ...ownKarts];
const DEF_BY_ID = new Map(ALL_DEFS.map((d) => [d.id, d]));
export const KT_PIECES = [...RIB.map((r) => ({ id: r.id, family: r.fam, label: r.label, ribbon: true })), ...PROPS.map((o) => ({ id: o.id, family: o.fam, label: o.label, ribbon: false }))];
export const isTrackPiece = (type) => RIB_BY_ID.has(type);
export const isPropPiece = (type) => PROPS.some((o) => o.id === type);
// kart zone of any part: kt_ defs and registered franchise pieces first, else the part's own def (`def.kartZone(part)`), so a
// franchise prop with a kartZone (boost / slow surface, updraft, respawn...) acts on karts without registering (Wave 4 hooks)
export function kartZoneOf(part, def) { const d = DEF_BY_ID.get(part?.type) || def; try { return d?.kartZone ? d.kartZone(part) : null; } catch (e) { return null; } }

// ================================================================== Wave 4: franchise track pieces (docs/HOOKS3.md w4_star / fold / frost / ...)
// registerTrackPiece(spec) -> part def. A franchise adds a real ribbon track piece: the track service bakes it (karts drive on it,
// stick to its loops, the race follows it), Next piece / Snap / Close the loop / Track Doctor / overlap checks know it, and its mesh
// is the kit's road (deck, edges, themes, supports) plus the franchise's own decoration. Register the returned def in the franchise's
// part list (like any part). Idempotent by id (first wins).
//   spec = { id, label, desc?, fam? ('basics'... or any KT_FAMILIES id), props? ({name: numP / selP...} on top of the common road
//            props: width, surface, edges, theme, roll, stick, supports, aiSpeed),
//            geom(p, OPS) -> {segs: [{ops, width?, surface?, edgeL?, edgeR?, prof?, role?, name?, start?, openStart?, openEnd?}],
//                              zones?: [{kind, pos, size, ...}] (piece zones: lifts, updrafts, surfaces), extras?, water?},
//            or ops(p, OPS) -> [op] for a one-segment piece,
//            width?, surface? (any SURFACE_IDS id, e.g. 'snow'), edgeL?, edgeR?, theme?, decorate?(part, kit, geom) -> Object3D,
//            kartZone?(part) (a zone for the whole piece), create?(part, ctx), extraDef? (merged into the def), tags?,
//            decorColliders?(part, geom) -> [collider] (p2_reds: solid decoration, e.g. archAcross() for each kit.archX arch) }
//   OPS = { line(L, o), turn(deg, R, o), pitch(deg, R, o), roll(deg, L, o), helix(turns, r, L, dir, o), bez(end, yawDeg, o), laneShift(offset, length), DECK_Y }
// registerKartProp(def) -> def: a trackside / zone part (def.kartZone, def.hazard + entity kartHit) known to the kart kit by id.
export const OPS = { line, turn, pitch, roll, helix, bez, laneShift, DECK_Y };
// p2_reds: the collider of a kit.archX(span, h, depth, t) arch across the road (local X), bottom centre at `at`: the same cosine
// profile as the mesh (meshkit archGeo), solid on top and in its legs, clear underneath (drive / walk through, stand on the roof)
export const archAcross = (span, h, depth, t, at = [0, 0, 0]) => surface(span, h, depth, (u) => Math.cos((u * Math.PI) / 2), at, {}, (u) => Math.max(0, Math.cos((u * Math.PI) / 2) - t / h));
export function registerTrackPiece(spec) {
  if (!spec?.id) throw new Error('registerTrackPiece: id required');
  const have = DEF_BY_ID.get(spec.id); if (have) return have;
  const geom = typeof spec.geom === 'function' ? (p) => spec.geom(p, OPS) : (p) => ({ segs: [{ ops: spec.ops(p, OPS) }] });
  const fam = KT_FAMILIES.some(([f]) => f === spec.fam) ? spec.fam : 'basics';
  const r = { id: spec.id, fam, label: spec.label || spec.id, desc: spec.desc || spec.label || '', props: spec.props || {}, geom, width: spec.width, edgeL: spec.edgeL, edgeR: spec.edgeR, surface: spec.surface, rollIn: spec.rollIn, supports: spec.supports,
    decorate: spec.decorate, decorColliders: spec.decorColliders, create: spec.create, accepts: spec.accepts, extraDef: { ...(spec.kartZone ? { kartZone: spec.kartZone } : {}), ...(spec.tags ? { tags: ['kart', 'track', 'road', fam, 'kit:kart', ...spec.tags] } : {}), ...(spec.extraDef || {}) } };
  RIB.push(r); RIB_BY_ID.set(r.id, r);
  const def = ribbonDef(r); if (spec.theme && def.props.theme) def.props.theme = { ...def.props.theme, default: spec.theme };
  DEF_BY_ID.set(def.id, def); KT_PIECES.push({ id: def.id, family: fam, label: def.label, ribbon: true, franchise: spec.franchise || null });
  return def;
}
export function registerKartProp(def) {
  if (!def?.id) return def; if (DEF_BY_ID.has(def.id)) return DEF_BY_ID.get(def.id);
  DEF_BY_ID.set(def.id, def); KT_PIECES.push({ id: def.id, family: def.family || 'scenery', label: def.label || def.id, ribbon: false, franchise: def.franchise || null }); return def;
}
export { DEF_BY_ID as KT_DEFS };

// ================================================================== chains, loop closing, showcase and starter
// connector props that join out socket `a` (world) to in socket `b` (world): {end:[left, up, fwd], endYaw, endRoll}
export function connectorBetween(a, b) {
  const t = norm(a.t), u = norm(a.u), l = norm(cross(u, t)); const d = sub(b.pos, a.pos);
  const tb = norm(b.t), yaw = Math.atan2(dot(tb,l),dot(tb,t));
  const slope = Math.asin(clamp(dot(tb,u),-1,1));
  const upEnd = rot(u, cross(rot(t,u,yaw),u), slope);
  const roll = signedAngle(upEnd,norm(b.u),tb);
  return { end: [r3(dot(d, l)), r3(dot(d, u)), r3(dot(d, t))], endYaw: r3(yaw / DEG), endPitch:r3(slope/DEG), endRoll: r3(roll / DEG) };
}
// lay pieces end to end from {pos, yaw}: list of [type, props] -> parts (each snapped to the previous piece's first open out socket)
export function layChain(list, start = { pos: [0, 0, 0], yaw: 0 }, idp = 'kt') {
  const parts = []; let sock = null; let n = 0;
  for (const [type, props = {}, extra = {}] of list) {
    let place;
    if (!sock) place = { pos: start.pos, yaw: start.yaw, rollIn: 0 };
    else place = placeOnSocket(sock, type, props);
    const part = { id: idp + ++n, type, pos: place.pos, rot: 0, yaw: place.yaw, scale: [1, 1, 1], props: { ...props } };
    if (place.pitchIn) part.props.pitchIn = place.pitchIn;
    if (place.rollIn) part.props.rollIn = place.rollIn;
    parts.push(part);
    const outs = pieceSockets(part).filter((k) => k.type === 'out');
    sock = (extra.out != null ? outs[extra.out] : outs.find((k) => !k.virtual && k.role === 'main') || outs.find((k) => !k.virtual) || outs[0]) || null;
    if (!sock) break;
  }
  return { parts, lastOut: sock };
}
export function closeChain(parts, lastOut, idp = 'ktc') {
  const first = parts.find((p) => RIB_BY_ID.has(p.type)); if (!first || !lastOut) return null;
  const ins = pieceSockets(first).filter((k) => k.type === 'in'); if (!ins.length) return null;
  const props = connectorBetween(lastOut, ins[0]);
  const place = placeOnSocket(lastOut, 'kt_connector', props);
  return { id: idp, type: 'kt_connector', pos: place.pos, rot: 0, yaw: place.yaw, scale: [1, 1, 1], props: { ...props, ...(place.pitchIn ? {pitchIn:place.pitchIn} : {}), ...(place.rollIn ? { rollIn: place.rollIn } : {}) } };
}
function decorate(P, add) {
  // trees / flowers around the outside (deterministic)
  void P; void add;
}
function buildShowcase() {
  const base = 1; // ground slab top
  const list = [
    ['kt_grid', { length: 34, gridSlots: 8, edgeL: 'wall', edgeR: 'wall' }], ['kt_straight', { length: 10 }],
    ['kt_curve_90', { radius: 26, bank: 8 }], ['kt_kicker', {}], ['kt_straight', { length: 8 }], ['kt_bank_90', { radius: 24, bank: 26, edgeL: 'rail' }],
    ['kt_straight', { length: 12 }], ['kt_loop', { radius: 9 }], ['kt_straight_long', { length: 36 }], ['kt_split_y', { length: 26 }], ['kt_merge_y', { length: 26 }],
    ['kt_curve_90', { radius: 24 }], ['kt_ramp_up', { rise: 4, length: 18 }], ['kt_corkscrew_l', { length: 34, radius: 6 }], ['kt_ramp_down', { rise: -4, length: 18 }],
    ['kt_crest', { height: 1.8 }], ['kt_hairpin', { radius: 16, angle: 90 }],
  ];
  const { parts, lastOut } = layChain(list, { pos: [0, base, 0], yaw: 0 }, 'pr');
  const close = closeChain(parts, lastOut, 'pr_close'); if (close) parts.push(close);
  // bounds -> ground slab
  let mn = [Infinity, Infinity], mx = [-Infinity, -Infinity];
  for (const p of parts) for (const s of pieceGeom(p)?.segs || []) for (let i = 0; i < s.n; i += 4) { const w = localToWorld(p, s.P[i]); mn = [Math.min(mn[0], w[0]), Math.min(mn[1], w[2])]; mx = [Math.max(mx[0], w[0]), Math.max(mx[1], w[2])]; }
  const cx = (mn[0] + mx[0]) / 2, cz = (mn[1] + mx[1]) / 2, sx = Math.min(64, Math.ceil((mx[0] - mn[0] + 60) / 8)), sz = Math.min(64, Math.ceil((mx[1] - mn[1] + 60) / 8));
  const out = [{ id: 'pr_ground', type: 'ground_slab', pos: [r3(cx), 0, r3(cz)], rot: 0, yaw: 0, scale: [sx, 1, sz], props: {} }, ...parts];
  let n = 0; const add = (type, pos, o = {}) => out.push({ id: 'prx' + ++n, type, pos: pos.map(r3), rot: 0, yaw: r3(o.yaw || 0), scale: [1, 1, 1], props: o.props || {} });
  // the karts on the grid, the hero next to the front one
  const grid = parts[0]; const gy = (grid.yaw * Math.PI) / 180; const gp = (l, f) => localToWorld(grid, [l, DECK_Y, f]);
  add('kart_racer', gp(3, 24), { yaw: grid.yaw, props: { body: 'sprocket', wheels: 'standard', kite: 'standard', paint: 'red', number: 1 } });
  add('kart_racer', gp(-3, 20), { yaw: grid.yaw, props: { body: 'bathtub', wheels: 'wooden', kite: 'parasol', paint: 'blue', number: 2 } });
  add('kart_racer', gp(3, 16), { yaw: grid.yaw, props: { body: 'zipcycle', wheels: 'slicks', kite: 'plane', paint: 'green', number: 3 } });
  add('kart_racer', gp(-3, 12), { yaw: grid.yaw, props: { body: 'windup', wheels: 'buttons', kite: 'leaf', paint: 'pink', number: 4 } });
  add('start', gp(7.5, 24), { yaw: grid.yaw });
  // pads and patches on the pieces (positions from the pieces' own frames)
  const onPiece = (idx, sFrac, lat = 0, seg = 0) => { const p = parts[idx]; const s = pieceGeom(p).segs[seg]; const i = Math.round(sFrac * (s.n - 1)); const q = add3(s.P[i], mul(s.L[i], lat)); const t = dirToWorld(p, s.T[i]); return { pos: localToWorld(p, q), yaw: (Math.atan2(t[0], t[2]) * 180) / Math.PI }; };
  const add3 = add_;
  const put = (type, idx, sFrac, lat = 0, props = {}, seg = 0) => { const k = onPiece(idx, sFrac, lat, seg); add(type, k.pos, { yaw: k.yaw, props }); };
  put('kt_boost_pad', 8, 0.25, -2.5); put('kt_boost_pad', 8, 0.55, 2.5); put('kt_boost_strip', 1, 0.5, 0, { d: 8 });
  put('kt_patch_sand', 2, 0.5, -8, { w: 4, d: 10 }); put('kt_arrow_board', 2, 0.5, 10); put('kt_arrow_board', 11, 0.5, 9.5); put('kt_arrow_board', 16, 0.5, 9.5);
  put('kt_boost_pad', 9, 0.5, 0, {}, 2); put('kt_patch_mud', 9, 0.6, 0, { w: 5, d: 6 }, 1);
  put('kt_respawn_marker', 7, 0.95, 7.5); put('kt_respawn_marker', 13, 0.98, 7.5);
  put('kt_banner_arch', 0, 0.88, 0, { width: 15 }); put('kt_sector_gate', 8, 0.05, 0, { width: 13, index: 1 }); put('kt_sector_gate', 12, 0.05, 0, { width: 13, index: 2 });
  put('kt_grandstand', 0, 0.45, -11, { length: 22 }); put('kt_grandstand', 8, 0.5, 11, { length: 20 });
  { const k = onPiece(0, 0.45, -11); out[out.length - 2].yaw = r3(k.yaw + 90); }
  { const k = onPiece(8, 0.5, 11); out[out.length - 1].yaw = r3(k.yaw - 90); }
  put('kt_lamp_posts', 8, 0.2, 0, { width: 15 }); put('kt_tyre_wall', 2, 0.6, 9, { length: 8 });
  for (const [i, f, l] of [[2, 0.5, -26], [5, 0.4, -26], [8, 0.8, -20], [12, 0.5, -16], [15, 0.5, 18], [11, 0.3, -24]]) { const k = onPiece(i, f, l); add('tree', [k.pos[0], base, k.pos[2]]); }
  decorate(out, add);
  return { version: 1, name: 'Kart Kit: Pebble Ring', franchise: 'meadow', settings: { sky: 'day', killY: -40, timeLimit: 0, gravity: 1, kits: { kart: true }, objectives: [], objectiveMode: 'all' }, ext: { v: 3, kart: { track: { name: 'Pebble Ring' } } }, parts: out };
}
function add_(a, b) { return add(a, b); }
let _show = null;
export const showcase = () => (_show ||= buildShowcase());
export const kartTrackShowcase = showcase;
// one-click starter: grid, four bends, a kicker, closed with a fitted connector (parts relative to `at`).
// The layout is BALANCED so it closes on itself: the side with the kicker is matched by a straight of the same length opposite it,
// and the grid side is matched by the long straight minus the closing connector, so "Close the loop" fits a short straight (never
// the sideways S that folded back over the grid when the sides did not match). Pieces now end on their exact heading (trace()),
// so the chain meets its start to within millimetres. dev/qa/w3_kart_track.test.mjs checks every yaw for overlaps.
export const STARTER_CLOSE = 12; // length of the closing connector (m)
export function starterTrack(at = [0, 0, 0], yaw = 0) {
  const ks = pieceGeom({ type: 'kt_kicker', props: {} })?.segs?.[0]; const kick = ks ? ks.P[ks.n - 1][2] - ks.P[0][2] : 18; const side = 20, grid = 30, R = 22; // kick: the kicker's forward reach
  const { parts, lastOut } = layChain([
    ['kt_grid', { length: grid, gridSlots: 8 }], ['kt_curve_90', { radius: R }], ['kt_straight', { length: side }], ['kt_kicker', {}], ['kt_curve_90', { radius: R }],
    ['kt_straight_long', { length: r3(grid + STARTER_CLOSE) }], ['kt_curve_90', { radius: R }], ['kt_straight', { length: r3(side + kick) }], ['kt_curve_90', { radius: R }],
  ], { pos: at, yaw }, 'st');
  const c = closeChain(parts, lastOut, 'st_close'); if (c) parts.push(c);
  const g = parts[0]; parts.push({ id: 'st_kart', type: 'ladmobile', pos: localToWorld(g, [3, DECK_Y, 20]).map(r3), rot: 0, yaw: g.yaw, scale: [1, 1, 1], props: {} });
  return parts;
}

export default ALL_DEFS;
