// Wave 3 stream W3-09 (Challenge, vertical and obstacle-course kit). Owner: w3_challenge. PLAN3 section 4 "Challenge and vertical
// kit", docs/design/mech_combat.md section C (clockwork enemies 17-40), mech_modes.md section 16 (medals, ghosts, clear conditions).
//
// What lives here (always loaded, pre-wired in src/franchises/meadow/index.js):
//   - every `ch_` part def: label, description, props with tips, meshes (merged per colour: a whole course stays cheap in draw calls),
//     colliders and editor gizmos. Runtime behaviour lives in the kit chunk (src/kits/challenge/**, loaded on demand because a
//     `ch_` part makes the level use the kit): create() hands the part to ctx.kits.challenge.create(part, ctx).
//   - the 24 remaining clockwork obstacle-course enemies (cw_bobwing .. cw_afterimp, designs 17-40): self-contained (cw_ parts do
//     not load the kit), built on the Clockwork base of src/parts/enemies_more.js (designs 1-16).
//   - the challenge-course showcase pack (challengeShowcase: 6 short levels).
// Conventions: bottom-centre origin, +Z front, props {type, label, default, tip}. Clockwork rule: every pattern is a pure function of
// the part clock T = ctx.time (+ phase), rule verbs motionStart / motionStop / motionReverse / setSpeed drive it, `$motion` moves the
// whole part (patterns are anchored on the part, so a saw route rides on a moving platform).
import { layoutSignText, drawLayout, readInfo, signProps, plainSignText } from '../gfx/signText.js';
import * as THREE from 'three';
import { Collectible, burst, sound } from '../gfx/partkit.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { box, cyl, oneWay, hazardVolume, sensor, sensorCyl, climbVolume } from '../collision/shapes.js';
import { EnemyBase, fwd, yawOf, num as eNum } from './enemies_base.js';
import { kartOf } from '../play/contactShape.js';
import { shaftContact } from './clockworkContacts.js';
import { Clockwork, ClockworkRig, routePath, routeLocalPts } from './enemies_more.js';
import * as Mdl from './enemies_models.js';
import { Clock, levelBpm, bounceVy, buildTimeline, evalTimeline } from '../systems/behaviors.js';
import { makePath } from '../motion/Path.js';
import { clamp } from '../core/math.js';
import { laneBeats, spikeDimension } from '../audio/beatPattern.js';
import '../packs/heads/challenge.js';

const TAU = Math.PI * 2;
const DEG = Math.PI / 180;
export const num = (part, k, d) => { const v = part?.props?.[k]; return v === '' || v == null || !Number.isFinite(+v) ? d : +v; };
export const bool = (part, k, d) => { const v = part?.props?.[k]; return v == null ? d : !!v; };
export const str = (part, k, d, allowed) => { const v = part?.props?.[k]; if (typeof v !== 'string') return d; return allowed && !allowed.includes(v) ? d : v; };
const P = (part, k, d, a, b) => clamp(num(part, k, d), a, b);

// ------------------------------------------------------------------ prop spec helpers
const N = (label, def, min, max, step, tip, extra) => ({ type: 'number', label, default: def, min, max, step, tip, ...(extra || {}) });
const B = (label, def, tip) => ({ type: 'bool', label, default: def, tip });
const S = (label, options, def, tip) => ({ type: 'select', label, options, default: def, tip });
const T = (label, def, tip) => ({ type: 'text', label, default: def, tip });
const CH = (label = 'Signal channel', def = '', tip = 'Channel to pulse (leave empty for none). Rules can listen for it') => ({ type: 'text', label, default: def, tip, channel: true });
// shared clock props (every timed ch_ part)
const clockProps = (period = 2, o = {}) => ({
  ...(o.noPeriod ? {} : { period: N(o.periodLabel || 'Cycle (s)', period, 0.25, 60, 0.05, o.periodTip || 'Seconds for one full cycle') }),
  phase: N('Phase', 0, 0, 1, 0.05, 'Where in its cycle it starts (0 to 1). Neighbours at 0, 0.5 or 1/N make alternating or wave patterns'),
  ...(o.noWarn ? {} : { warn: N('Warning (s)', 0.4, 0, 1.5, 0.05, 'Flash and tick time before each change') }),
  sync: S('Timing', ['time', 'beat'], 'time', 'Beat: one cycle lasts the set number of beats of the level tempo (Beat Conductor)'),
  beats: N('Beats per cycle', o.beats ?? 4, 0.5, 64, 0.5, 'Used when Timing is Beat'),
});
// route props (saws, scanners, shuttles): line / loop / circle / track
const routeProps = (len = 8) => ({
  shape: S('Route', ['line', 'loop', 'circle', 'track'], 'line', 'Line: straight ahead. Loop: rectangle. Circle: round the part. Track: a named Path Track'),
  length: N('Line length (m)', len, 1, 64, 0.5, 'Length of the Line route'),
  width: N('Loop width (m)', 6, 1, 64, 0.5, 'Width of the Loop route'),
  depth: N('Loop depth (m)', 4, 1, 64, 0.5, 'Depth of the Loop route'),
  radius: N('Circle radius (m)', 3, 0.5, 32, 0.25, 'Radius of the Circle route'),
  track: T('Track name', '', 'Name of a Path Track part (Route = Track)'),
  speed: N('Speed (m/s)', 4, 0.2, 20, 0.1, 'Travel speed along the route'),
  pause: N('Pause at ends (s)', 0.3, 0, 5, 0.05, 'Rest at each end of a Line route'),
});
const ACCEPTS = ['motionStart', 'motionStop', 'motionReverse', 'setSpeed', 'appear', 'vanish', 'toggle'];
const kitCreate = (part, ctx) => { const k = ctx?.kits?.challenge; if (!k?.create) return undefined; return k.create(part, ctx); };
// A clockwork clam can be the only challenge-family piece in a level.
// Its prize still needs a real pickup when no course kit is installed.
class ShellGem extends Collectible {
  constructor(part, ctx) {
    super(part, ctx, { spinRate: 2.5, bobAmp: .08, radius: .4, centerY: 0 });
    this.spinNode = this.object3D.userData.refs.spin;
    this.spinNode.position.y = this.baseY = 0;
  }
  onCollect(ctx) {
    const kit = ctx.kits?.challenge;
    if (kit) { kit.addScore(100); kit.gemGot?.(this); }
    else ctx.game?.score?.add?.('player', 100, 'challenge');
    ctx.rules?.groups?.markCollected?.(this);
    sound(ctx, 'coin', { pitch: 1.5, pos: this.pos }); burst(ctx, 'sparkle', this.pos, { count: 12 });
  }
}
// ch_ def factory: category, tags, description sanity, kit create, rule vocabulary
const CHD = (o) => ({
  scaleMode: 'none', tier: 0, accepts: ACCEPTS, emits: [], create: kitCreate,
  ...o, tags: ['challenge', 'course', ...(o.tags || [])], challenge: true,
});

// ------------------------------------------------------------------ merged mesh builder (one mesh per colour / material)
export class MB {
  constructor() { this.parts = new Map(); }
  add(geo, color, o) {
    const key = String(color) + '|' + (o ? JSON.stringify(o) : '');
    let e = this.parts.get(key); if (!e) { e = { color, o, geos: [] }; this.parts.set(key, e); }
    e.geos.push(geo); return this;
  }
  _x(g, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) { if (sx !== 1 || sy !== 1 || sz !== 1) g.scale(sx, sy, sz); if (rx) g.rotateX(rx); if (ry) g.rotateY(ry); if (rz) g.rotateZ(rz); g.translate(x, y, z); return g; }
  // centred primitives
  box(w, h, d, x, y, z, c, rx, ry, rz, o) { return this.add(this._x(new THREE.BoxGeometry(w, h, d), x, y, z, rx, ry, rz), c, o); }
  cyl(rt, rb, h, x, y, z, c, seg = 16, rx, ry, rz, o) { return this.add(this._x(new THREE.CylinderGeometry(rt, rb, h, seg), x, y, z, rx, ry, rz), c, o); }
  ball(r, x, y, z, c, seg = 14, sx = 1, sy = 1, sz = 1, o) { return this.add(this._x(new THREE.SphereGeometry(r, seg, Math.max(6, (seg * 0.7) | 0)), x, y, z, 0, 0, 0, sx, sy, sz), c, o); }
  cone(r, h, x, y, z, c, seg = 10, rx, ry, rz, o) { return this.add(this._x(new THREE.ConeGeometry(r, h, seg), x, y, z, rx, ry, rz), c, o); }
  torus(R, r, x, y, z, c, rx, ry, rz, seg = 24, o, arc = TAU) { return this.add(this._x(new THREE.TorusGeometry(R, r, 8, seg, arc), x, y, z, rx, ry, rz), c, o); }
  // yellow / dark hazard stripes around a box (w x h x d centred at x,y,z), stripes along x
  stripes(w, h, d, x, y, z, n = 6, c1 = 0xffc61a, c2 = 0x2b2b3a) {
    const sw = w / n; for (let i = 0; i < n; i++) this.box(sw * 1.001, h, d, x - w / 2 + sw * (i + 0.5), y, z, i % 2 ? c2 : c1);
    return this;
  }
  build(kit, target) {
    const g = target || new THREE.Group();
    for (const e of this.parts.values()) {
      if (!e.geos.length) continue;
      const list = e.geos.map((q) => { for (const k of Object.keys(q.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') q.deleteAttribute(k); return q.index ? q : q; });
      const allIdx = list.every((q) => q.index), geos = allIdx ? list : list.map((q) => (q.index ? q.toNonIndexed() : q));
      const geo = geos.length === 1 ? geos[0] : mergeGeometries(geos, false);
      if (!geo) continue;
      const m = kit.mesh(geo, e.color, e.o); g.add(m);
    }
    this.parts.clear();
    return g;
  }
}
const grp = (...c) => { const g = new THREE.Group(); for (const o of c) if (o) g.add(o); return g; };
const at = (o, x = 0, y = 0, z = 0, ry = 0) => { o.position.set(x, y, z); if (ry) o.rotation.y = ry; return o; };
// palette
export const COL = { steel: 0xb8c2cf, steelDark: 0x5d6678, dark: 0x2b3045, ink: 0x1b1d2a, red: 0xff4d5a, yellow: 0xffc61a, orange: 0xff8a3d, teal: 0x2ec4b6, blue: 0x4d8dff, green: 0x52d06a, purple: 0x9b6bff, pink: 0xff6fae, white: 0xf4f6fa, gold: 0xffcf3a, laser: 0xff3355, wood: 0xb5793f };
const glow = (c, i = 1.2) => ({ emissive: c, emissiveIntensity: i });
const LANE = { red: 0xff4d5a, blue: 0x4d8dff, yellow: 0xffc61a, green: 0x52d06a };

// ------------------------------------------------------------------ canvas signs (node-safe: a plain plane without a DOM)
const canDraw = () => { const d = globalThis.document; return !!(d?.createElement && !d.__qaStub); };
export function signPanel(w, h, px = 256, bg = 0x16203a) {
  const mat = new THREE.MeshBasicMaterial({ color: bg, toneMapped: false });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  let cv = null, tex = null;
  if (canDraw()) {
    cv = globalThis.document.createElement('canvas'); cv.width = px; cv.height = Math.max(32, Math.round((px * h) / w));
    tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; mat.map = tex; mat.color.set(0xffffff);
  }
  const api = {
    mesh, last: '',
    draw(lines, o = {}) { // lines: [{t, size (fraction of height), color, bold}] centred vertically
      const key = JSON.stringify(lines) + (o.bg || ''); if (key === api.last || !cv) return; api.last = key;
      const c = cv.getContext('2d'); if (!c) return; const W = cv.width, H = cv.height;
      c.fillStyle = o.bg || '#16203a'; c.fillRect(0, 0, W, H);
      c.strokeStyle = o.edge || 'rgba(255,255,255,0.25)'; c.lineWidth = Math.max(2, H * 0.03); c.strokeRect(c.lineWidth / 2, c.lineWidth / 2, W - c.lineWidth, H - c.lineWidth);
      api.info = drawLines(c, lines, W, H); // fx_signs: shared wrap / fit / "…" (was fillText(maxWidth): squashed past ~20 letters)
      tex.needsUpdate = true;
    },
  };
  mesh.userData.sign = api;
  return api;
}
// lines [{t, size (fraction of H), color, bold}] stacked and centred: each wraps at its size; all shrink together (to 75 %) when the
// stack is too tall; past that each line gets its share of the height and ends in "…". -> {truncated}
function drawLines(c, lines, W, H) {
  const pad = Math.round(H * 0.07), w = W * 0.92, avail = H - pad * 2; const lay = (k, share) => lines.map((l) => {
    const px = Math.max(8, Math.round((l.size || 0.2) * H * k)); const o = { max: px, min: px, weight: l.bold === false ? 600 : 900, lh: 1.08 };
    return layoutSignText(c, String(l.t ?? ''), w, share ? Math.max(px, avail * share(l)) : Infinity, o);
  });
  const height = (L) => L.reduce((s, x) => s + (x.empty ? 0 : x.height) + (x.px || 0) * 0.15, 0);
  let L = null;
  for (let k = 1; k >= 0.749; k -= 0.05) { L = lay(k); if (height(L) <= avail) break; } // never below 75 %: legible from the path, the rest is "…" + Read
  if (height(L) > avail) { // lines that fit their share keep their natural height; the others split what is left and end in "…"
    const nat = L.map((x) => (x.empty ? 0 : x.height + x.px * 0.15)); const tot = lines.reduce((s, l) => s + (l.size || 0.2), 0) || 1;
    const keep = nat.map((h, i) => h <= avail * ((lines[i].size || 0.2) / tot)); const used = nat.reduce((s, h, i) => s + (keep[i] ? h : 0), 0);
    const rest = lines.reduce((s, l, i) => s + (keep[i] ? 0 : l.size || 0.2), 0) || 1;
    L = lay(0.75, (l) => { const i = lines.indexOf(l); return keep[i] ? nat[i] / avail : ((avail - used) * ((l.size || 0.2) / rest) - (l.size || 0.2) * H * 0.75 * 0.15) / avail; });
  }
  let y = (H - Math.min(avail, height(L))) / 2;
  L.forEach((x, i) => { if (x.empty) return; drawLayout(c, x, { x: (W - w) / 2, y, w, h: x.height }, { ink: lines[i].color || '#fff', weight: lines[i].bold === false ? 600 : 900, valign: 'top' }); y += x.height + x.px * 0.15; });
  return { truncated: L.some((x) => x.truncated) };
}
// big digit badge (numbers on sequence blocks, countdown platforms): a canvas sprite-like plane
export function digitPlane(size, text, color = '#ffffff', bg = null) {
  const s = signPanel(size, size, 128);
  s.mesh.material.transparent = !bg; if (!bg) s.mesh.material.color.set(canDraw() ? 0xffffff : 0x000000);
  s.set = (t, c = color) => {
    const key = t + c; if (s.last === key) return; s.last = key;
    const cv = s.mesh.material.map?.image; if (!cv) return; const g = cv.getContext('2d'); if (!g) return;
    g.clearRect(0, 0, cv.width, cv.height); if (bg) { g.fillStyle = bg; g.fillRect(0, 0, cv.width, cv.height); }
    g.font = `900 ${cv.height * 0.78}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = cv.height * 0.09; g.strokeStyle = 'rgba(20,24,40,0.85)'; g.strokeText(String(t), cv.width / 2, cv.height * 0.54); g.fillStyle = c; g.fillText(String(t), cv.width / 2, cv.height * 0.54);
    s.mesh.material.map.needsUpdate = true;
  };
  if (!canDraw()) s.mesh.visible = false;
  s.set(text);
  return s;
}

// ------------------------------------------------------------------ editor gizmo helpers (part-local)
function gMat(color) { return new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.85, depthTest: false }); }
export function gLine(pts, color = 0x7fd3ff, closed = false) {
  const v = pts.map((p) => (p.isVector3 ? p : new THREE.Vector3(p[0], p[1], p[2]))); if (closed && v.length) v.push(v[0].clone());
  return new THREE.Line(new THREE.BufferGeometry().setFromPoints(v), gMat(color));
}
function gCircle(R, y = 0.1, color = 0x7fd3ff, n = 48, plane = 'xz') { const p = []; for (let i = 0; i <= n; i++) { const a = (i / n) * TAU; p.push(plane === 'xy' ? [Math.cos(a) * R, y + Math.sin(a) * R, 0] : [Math.cos(a) * R, y, Math.sin(a) * R]); } return gLine(p, color); }
function gRoute(part, color = 0xff6a6a, y = 0.15) { const r = routeLocalPts(part.props || {}); return gLine(r.pts.map(([x, yy, z]) => [x, yy + y, z]), color, r.closed); }
const gGroup = (...c) => grp(...c);

// ------------------------------------------------------------------ shared small meshes
function sawBladeMB(mb, R, x, y, z, axis = 'x', c = COL.steel) { // blade disc in the plane normal to axis
  const rx = axis === 'y' ? 0 : axis === 'x' ? 0 : Math.PI / 2, rz = axis === 'x' ? Math.PI / 2 : 0;
  mb.cyl(R * 0.86, R * 0.86, 0.08, x, y, z, c, 28, rx, 0, rz);
  mb.cyl(R * 0.25, R * 0.25, 0.16, x, y, z, COL.steelDark, 16, rx, 0, rz);
  const n = Math.max(10, Math.round(R * 14));
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU, ca = Math.cos(a), sa = Math.sin(a);
    if (axis === 'x') mb.cone(0.07 * Math.max(1, R), 0.24 * Math.max(0.8, R * 0.7), x, y + ca * R * 0.92, z + sa * R * 0.92, COL.white, 4, a, 0, 0);
    else if (axis === 'z') mb.cone(0.07 * Math.max(1, R), 0.24 * Math.max(0.8, R * 0.7), x + sa * R * 0.92, y + ca * R * 0.92, z, COL.white, 4, 0, 0, -a);
    else mb.cone(0.07 * Math.max(1, R), 0.24 * Math.max(0.8, R * 0.7), x + sa * R * 0.92, y, z + ca * R * 0.92, COL.white, 4, Math.PI / 2, a, 0);
  }
  return mb;
}
export function sawBlade(kit, R = 0.8, axis = 'x') { const mb = new MB(); sawBladeMB(mb, R, 0, 0, 0, axis); return mb.build(kit); }
function postMB(mb, h, x, z, c = COL.steelDark, r = 0.12) { mb.cyl(r, r * 1.15, h, x, h / 2, z, c, 12); mb.cyl(r * 2.2, r * 2.6, 0.14, x, 0.07, z, COL.dark, 14); return mb; }
function plateMB(mb, w, d, y = 0, c = COL.dark) { mb.box(w, 0.12, d, 0, y + 0.06, 0, c); return mb; }
function gateArch(kit, w, h, c1, c2, mb = new MB()) {
  for (const sx of [-1, 1]) { mb.box(0.4, h, 0.4, sx * w / 2, h / 2, 0, c1); mb.box(0.7, 0.24, 0.7, sx * w / 2, 0.12, 0, COL.dark); }
  mb.box(w + 0.8, 0.5, 0.5, 0, h + 0.25, 0, c2);
  return mb;
}

// =====================================================================================================================
// 1. Course parts: start / goal / splits, records, tempo, timer bells, gem rings, hoops, stopwatches
// =====================================================================================================================
export const CLEAR_MODES = ['reach', 'collect', 'nohit', 'gems', 'thrift', 'pacifist', 'score'];
const CLEAR_TIP = 'Reach: get to the goal. Collect: every part of the Collect group first. No-hit: one touch fails the run. Gems: clear every gem ring / timer bell first. Thrift: fewest jumps (medals count jumps). Pacifist: defeat nothing. Score: points from coins, gems and bells (medals count points, higher is better)';
function startGateMesh(part, kit) {
  const w = P(part, 'width', 6, 2, 24), h = 4.2, mb = gateArch(kit, w, h, COL.green, COL.dark);
  for (let i = 0; i < Math.round(w / 0.5); i++) mb.box(0.5, 0.03, 0.6, -w / 2 + 0.25 + i * 0.5, 0.015, 0, i % 2 ? COL.white : COL.green);
  mb.ball(0.22, -w / 2, h + 0.1, 0, COL.yellow); mb.ball(0.22, w / 2, h + 0.1, 0, COL.yellow);
  const g = mb.build(kit);
  const lamps = []; for (let i = 0; i < 3; i++) { const l = kit.mesh(new THREE.SphereGeometry(0.16, 12, 8), 0x553333, glow(0x000000, 0)); l.position.set(-0.5 + i * 0.5, h + 0.25, 0.3); g.add(l); lamps.push(l); }
  const s = signPanel(Math.min(w * 0.6, 3.4), 0.42, 256); s.mesh.position.set(0, h + 0.25, -0.26); s.mesh.rotation.y = Math.PI; g.add(s.mesh); s.draw([{ t: 'START', size: 0.7, color: '#7dff9a' }]);
  g.userData.refs = { lamps, sign: s };
  return g;
}
function goalGateMesh(part, kit) {
  const w = P(part, 'width', 6, 2, 24), h = 4.6, mb = new MB();
  for (const sx of [-1, 1]) { const n = 9; for (let i = 0; i < n; i++) mb.box(0.42, h / n, 0.42, sx * w / 2, (i + 0.5) * h / n, 0, i % 2 ? COL.ink : COL.white); mb.box(0.8, 0.24, 0.8, sx * w / 2, 0.12, 0, COL.dark); }
  const cells = Math.round((w + 0.8) / 0.4); for (let i = 0; i < cells; i++) for (let j = 0; j < 2; j++) mb.box(0.4, 0.3, 0.52, -(w + 0.8) / 2 + 0.2 + i * 0.4, h + 0.15 + j * 0.3, 0, (i + j) % 2 ? COL.ink : COL.white);
  for (let i = 0; i < Math.round(w / 0.5); i++) for (let j = 0; j < 2; j++) mb.box(0.5, 0.03, 0.3, -w / 2 + 0.25 + i * 0.5, 0.015, -0.15 + j * 0.3, (i + j) % 2 ? COL.ink : COL.white);
  mb.cone(0.3, 0.6, -w / 2, h + 1.0, 0, COL.gold, 6); mb.cone(0.3, 0.6, w / 2, h + 1.0, 0, COL.gold, 6);
  const g = mb.build(kit);
  for (const sgn of [1, -1]) { const s = signPanel(Math.min(w * 0.55, 3.2), 0.5, 256); s.mesh.position.set(0, h + 1.0, 0.02 * sgn); if (sgn < 0) s.mesh.rotation.y = Math.PI; g.add(s.mesh); s.draw([{ t: 'GOAL', size: 0.72, color: '#ffd84a' }]); }
  g.userData.refs = {};
  return g;
}
function goalFlagMesh(part, kit) {
  const H = P(part, 'height', 8, 3, 32), mb = new MB();
  mb.box(1.6, 0.6, 1.6, 0, 0.3, 0, COL.dark); mb.box(1.3, 0.2, 1.3, 0, 0.7, 0, COL.steelDark);
  mb.cyl(0.09, 0.09, H, 0, H / 2 + 0.6, 0, COL.white, 12); mb.ball(0.24, 0, H + 0.75, 0, COL.gold, 14);
  const g = mb.build(kit);
  const flag = new MB(); flag.box(1.5, 1.0, 0.05, 0.8, -0.5, 0, COL.green); flag.box(0.5, 0.36, 0.06, 0.8, -0.5, 0, COL.white);
  const f = flag.build(kit); f.position.set(0, H + 0.4, 0); g.add(f);
  g.userData.refs = { flag: f };
  return g;
}
function splitGateMesh(part, kit) {
  const w = P(part, 'width', 6, 2, 24), h = 3.8, mb = gateArch(kit, w, h, COL.blue, COL.dark);
  for (let i = 0; i < Math.round(w / 0.5); i++) mb.box(0.5, 0.03, 0.4, -w / 2 + 0.25 + i * 0.5, 0.015, 0, i % 2 ? COL.white : COL.blue);
  const g = mb.build(kit);
  const s = signPanel(Math.min(w * 0.5, 2.6), 0.42, 256); s.mesh.position.set(0, h + 0.25, 0.26); g.add(s.mesh); s.draw([{ t: 'SPLIT', size: 0.68, color: '#9fd0ff' }]);
  const s2 = signPanel(Math.min(w * 0.5, 2.6), 0.42, 256); s2.mesh.position.set(0, h + 0.25, -0.26); s2.mesh.rotation.y = Math.PI; g.add(s2.mesh); s2.draw([{ t: 'SPLIT', size: 0.68, color: '#9fd0ff' }]);
  const lamp = kit.mesh(new THREE.SphereGeometry(0.2, 12, 8), 0x334466, glow(0x000000, 0)); lamp.position.set(0, h + 0.75, 0); g.add(lamp);
  g.userData.refs = { sign: s, sign2: s2, lamp };
  return g;
}
function boardMesh(part, kit) {
  const mb = new MB(); postMB(mb, 2.0, -1.3, 0); postMB(mb, 2.0, 1.3, 0); mb.box(3.0, 1.9, 0.18, 0, 2.55, -0.05, COL.dark); mb.box(3.2, 0.16, 0.3, 0, 3.55, -0.05, COL.gold);
  const g = mb.build(kit); const s = signPanel(2.8, 1.7, 512); s.mesh.position.set(0, 2.55, 0.05); g.add(s.mesh);
  s.draw([{ t: str(part, 'course', '') || 'Course', size: 0.16 }, { t: 'Best  --:--.--', size: 0.14, color: '#ffd84a' }, { t: 'Gold / Silver / Bronze', size: 0.1, color: '#cfd6ff', bold: false }]);
  g.userData.refs = { sign: s };
  return g;
}
function conductorMesh(part, kit) {
  const mb = new MB(); mb.box(1.2, 0.5, 1.2, 0, 0.25, 0, COL.dark); mb.box(0.9, 0.12, 0.9, 0, 0.56, 0, COL.gold);
  // metronome body: a tapered wooden pyramid
  mb.add(new THREE.CylinderGeometry(0.18, 0.55, 1.8, 4).rotateY(Math.PI / 4).translate(0, 1.52, 0), COL.wood);
  mb.box(0.5, 0.06, 0.02, 0, 1.0, 0.37, COL.white); for (let i = 0; i < 5; i++) mb.box(0.18, 0.02, 0.02, 0, 1.2 + i * 0.15, 0.31 - i * 0.04, COL.ink);
  const g = mb.build(kit);
  const arm = new MB(); arm.box(0.05, 1.5, 0.05, 0, 0.75, 0, COL.steel); arm.box(0.18, 0.18, 0.08, 0, 1.15, 0, COL.gold);
  const a = arm.build(kit); a.position.set(0, 0.9, 0.42); g.add(a);
  const lamp = kit.mesh(new THREE.SphereGeometry(0.14, 12, 8), 0x553322, glow(0x000000, 0)); lamp.position.set(0, 2.5, 0); g.add(lamp);
  g.userData.refs = { arm: a, lamp };
  return g;
}
function courseSignMesh(part, kit) {
  const mb = new MB(); postMB(mb, 1.4, 0, -0.05, COL.wood, 0.1); mb.box(2.2, 1.3, 0.12, 0, 1.95, -0.05, COL.wood); mb.box(2.36, 0.1, 0.18, 0, 2.62, -0.05, COL.dark);
  const g = mb.build(kit); const s = signPanel(2.0, 1.1, 512, 0x2a2016); s.mesh.position.set(0, 1.95, 0.02); g.add(s.mesh);
  const lines = String(str(part, 'text', '') || 'Reach the goal!').split('|').map((t, i) => ({ t, size: i ? 0.14 : 0.18, color: i ? '#f3e7cf' : '#ffd84a', bold: !i }));
  s.draw(lines, { bg: '#3a2a1a' });
  g.userData.refs = { sign: s };
  const txt = str(part, 'text', ''); const parts = txt.split('|');
  if (txt) g.userData.signRead = readInfo(part, { text: parts.length > 1 ? parts.slice(1).join('|') : txt, title: parts.length > 1 ? parts[0] : '', info: s.info || { truncated: plainSignText(txt).length > 90 }, bubbleY: 2.8, color: 0x8a5a2b, label: 'Course Sign' });
  return g;
}
function ghostLampMesh(part, kit) {
  const mb = new MB(); postMB(mb, 1.6, 0, 0, COL.steelDark, 0.08); mb.box(0.5, 0.08, 0.5, 0, 1.64, 0, COL.dark); mb.cone(0.36, 0.3, 0, 2.35, 0, COL.dark, 4, 0, Math.PI / 4, 0);
  const g = mb.build(kit);
  const glass = kit.mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.5, 10), 0x9fe8ff, { transparent: true, opacity: 0.55, emissive: 0x3fb8ff, emissiveIntensity: 0.9 }); glass.position.set(0, 1.95, 0); g.add(glass);
  g.userData.refs = { glass };
  return g;
}
function bellMesh(part, kit) {
  const mb = new MB(); for (const sx of [-1, 1]) mb.box(0.16, 2.4, 0.16, sx * 0.8, 1.2, 0, COL.wood); mb.box(1.9, 0.18, 0.24, 0, 2.45, 0, COL.wood); mb.box(1.8, 0.2, 0.6, 0, 0.1, 0, COL.dark);
  const g = mb.build(kit);
  const bell = new MB(); bell.cyl(0.18, 0.5, 0.75, 0, -0.42, 0, COL.gold, 18); bell.torus(0.5, 0.05, 0, -0.8, 0, COL.gold, Math.PI / 2, 0, 0, 20); bell.ball(0.1, 0, -0.85, 0, COL.steelDark, 10); bell.box(0.1, 0.12, 0.1, 0, -0.02, 0, COL.steelDark);
  const b = bell.build(kit); b.position.set(0, 2.36, 0); g.add(b);
  g.userData.refs = { bell: b };
  return g;
}
function coinMesh(kit, c = COL.blue, r = 0.42) {
  const mb = new MB(); mb.cyl(r, r, 0.1, 0, 0, 0, c, 20, Math.PI / 2, 0, 0); mb.cyl(r * 0.68, r * 0.68, 0.13, 0, 0, 0, COL.white, 16, Math.PI / 2, 0, 0); mb.box(r * 0.16, r * 0.8, 0.15, 0, 0, 0, c);
  const g = mb.build(kit); const spin = grp(g); spin.position.y = 0.8; return spin;
}
function gemMesh(kit, c = COL.green, s = 0.45) {
  const mb = new MB(); mb.add(new THREE.OctahedronGeometry(s, 0).scale(0.8, 1.15, 0.8), c, { flat: true, emissive: c, emissiveIntensity: 0.35 });
  const g = mb.build(kit); const spin = grp(g); spin.position.y = 0.9; return spin;
}
function ringMesh(part, kit, R = 1.6, c = COL.green) {
  const mb = new MB(); mb.torus(R, 0.16, 0, 0, 0, c, 0, 0, 0, 40, glow(c, 0.5)); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; mb.ball(0.12, Math.cos(a) * R, Math.sin(a) * R, 0, COL.white, 8); }
  const r = mb.build(kit); const g = grp(r); r.position.y = R + 0.6; g.userData.refs = { ring: r }; return g;
}
function stopwatchMesh(kit) {
  const mb = new MB(); mb.cyl(0.42, 0.42, 0.18, 0, 0, 0, COL.gold, 24, Math.PI / 2, 0, 0); mb.cyl(0.34, 0.34, 0.2, 0, 0, 0, COL.white, 20, Math.PI / 2, 0, 0);
  mb.box(0.12, 0.16, 0.12, 0, 0.5, 0, COL.gold); mb.box(0.24, 0.08, 0.14, 0, 0.6, 0, COL.red); mb.box(0.04, 0.26, 0.22, 0, 0.1, 0, COL.ink); mb.box(0.18, 0.04, 0.22, 0.08, 0, 0, COL.ink);
  const g = mb.build(kit); const spin = grp(g); spin.position.y = 0.9; return spin;
}
function clockSwitchMesh(part, kit) {
  const mb = new MB(); mb.cyl(0.9, 1.0, 0.25, 0, 0.125, 0, COL.dark, 24); const g = mb.build(kit);
  const cap = new MB(); cap.cyl(0.7, 0.75, 0.3, 0, 0.15, 0, COL.blue, 24); cap.box(0.08, 0.04, 0.5, 0, 0.31, 0.1, COL.white); cap.box(0.35, 0.04, 0.08, 0.12, 0.31, 0, COL.white);
  const c = cap.build(kit); c.position.y = 0.2; g.add(c); g.userData.refs = { cap: c }; return g;
}
function timeGateMesh(part, kit) {
  const w = P(part, 'width', 3, 1, 12), h = P(part, 'height', 3, 1, 12), mb = new MB();
  for (const sx of [-1, 1]) mb.box(0.4, h + 0.4, 0.5, sx * (w / 2 + 0.2), (h + 0.4) / 2, 0, COL.steelDark); mb.box(w + 0.8, 0.4, 0.5, 0, h + 0.6, 0, COL.dark);
  const g = mb.build(kit);
  const door = new MB(); const n = Math.max(2, Math.round(w / 0.5)); for (let i = 0; i < n; i++) door.box(0.1, h, 0.1, -w / 2 + (i + 0.5) * w / n, h / 2, 0, COL.gold); door.box(w, 0.14, 0.14, 0, h * 0.3, 0, COL.steel); door.box(w, 0.14, 0.14, 0, h * 0.75, 0, COL.steel);
  const d = door.build(kit); g.add(d);
  const s = signPanel(Math.min(w, 2), 0.4, 256); s.mesh.position.set(0, h + 0.6, 0.26); g.add(s.mesh); s.draw([{ t: 'TIME GATE', size: 0.6, color: '#ffd84a' }]);
  g.userData.refs = { door: d, sign: s };
  return g;
}
const gatePosts = (part) => { const w = P(part, 'width', 6, 2, 24); return [box(0.4, 4.2, 0.4, [-w / 2, 0, 0]), box(0.4, 4.2, 0.4, [w / 2, 0, 0])]; };
const COURSE_T = T('Course name', '', 'Gates, boards and medals with the same course name belong together (empty = the level\'s only course)');

const COURSE_DEFS = [
  CHD({ id: 'ch_start_gate', category: 'logic', label: 'Course Start', tags: ['start', 'timer', 'medals', 'time trial'], size: [6.8, 4.7, 0.7],
    description: 'Starting gate of a timed course: the clock starts when you run through it (or at level start). Pick the clear condition, the medal times and instant retry here; your best run comes back as a ghost to race',
    props: { course: COURSE_T, width: N('Width (m)', 6, 2, 24, 0.5, 'Distance between the posts'),
      startOn: S('Clock starts', ['cross', 'levelStart', 'move'], 'cross', 'Cross: when you run through the gate. Level start: right away (a 3-2-1 countdown if on). Move: on your first step'),
      countdown: B('3-2-1 countdown', true, 'With Clock starts = Level start: freeze the hero through a 3-2-1-GO'),
      clear: S('Clear condition', CLEAR_MODES, 'reach', CLEAR_TIP), collect: T('Collect group', '', 'Group (or #part_type) that must all be collected first (Clear = Collect). Empty: every coin'),
      maker: N('Maker', 0, 0, 3600, 0.01, 'Optional target beyond gold. Set to 0 for three medals.'),
      gold: N('Gold', 0, 0, 3600, 0.5, 'Seconds (or jumps for Thrift, points for Score) for gold. 0 = worked out from the course length'),
      silver: N('Silver', 0, 0, 3600, 0.5, 'Silver threshold. 0 = gold x 1.25'), bronze: N('Bronze', 0, 0, 3600, 0.5, 'Bronze threshold. 0 = gold x 1.65'),
      retry: S('Retry key', ['instant', 'checkpoint'], 'instant', 'Instant: the Retry key restarts the whole course in an instant. Checkpoint: back to the last split / checkpoint'),
      ghost: S('Ghost', ['best', 'medal', 'off'], 'best', 'Best: race your best run. Medal: a pacer running exactly the next medal time. Off: no ghost'),
      limit: N('Time limit (s)', 0, 0, 3600, 1, 'Fail the run when the clock passes this (0 = no limit)'),
      channel: CH('Start signal', '', 'Pulsed when the clock starts') },
    buildMesh: startGateMesh, colliders: gatePosts, emits: ['courseStart'],
    editorGizmo: (part) => { const w = P(part, 'width', 6, 2, 24); return gLine([[-w / 2, 0.1, 0], [w / 2, 0.1, 0], [0, 0.1, 0], [0, 0.1, 1.5]], 0x7dff9a); } }),
  CHD({ id: 'ch_goal_gate', category: 'logic', label: 'Course Goal', tags: ['goal', 'finish', 'medals'], size: [6.8, 5.6, 0.8],
    description: 'Finish line: running through it stops the clock, awards the medal and saves your best time and ghost. Optional: win the level',
    props: { course: COURSE_T, width: N('Width (m)', 6, 2, 24, 0.5, 'Distance between the posts'), winLevel: B('Wins the level', true, 'Off: the course clears (medal, signal) and play goes on'),
      channel: CH('Clear signal', '', 'Pulsed when the course is cleared'), medalChannel: CH('Gold signal', '', 'Pulsed when the run earns gold or better (unlock a bonus room)') },
    buildMesh: goalGateMesh, colliders: gatePosts, emits: ['courseClear'],
    editorGizmo: (part) => { const w = P(part, 'width', 6, 2, 24); return gLine([[-w / 2, 0.1, 0], [w / 2, 0.1, 0]], 0xffd84a); } }),
  CHD({ id: 'ch_goal_flag', category: 'logic', label: 'Goal Pole', tags: ['goal', 'flag', 'finish', 'pole'], size: [1.6, 9, 1.6],
    description: 'Grab the pole to finish the course: the higher you catch it, the bigger the score bonus. The flag slides down as you clear',
    props: { course: COURSE_T, height: N('Pole height (m)', 8, 3, 32, 0.5, 'Taller poles reward bigger jumps'), bonus: N('Top bonus (points)', 1000, 0, 10000, 50, 'Score for grabbing the very top (scaled by height)'),
      winLevel: B('Wins the level', true, 'Off: the course clears and play goes on'), channel: CH('Clear signal', '', 'Pulsed when the course is cleared') },
    buildMesh: goalFlagMesh, colliders: (part) => [box(1.6, 0.6, 1.6, [0, 0, 0]), cyl(0.12, P(part, 'height', 8, 3, 32) + 0.6, [0, 0, 0])], emits: ['courseClear'] }),
  CHD({ id: 'ch_split_gate', category: 'logic', label: 'Split Gate', tags: ['checkpoint', 'split', 'timer'], size: [6.8, 4.3, 0.7],
    description: 'Midway gate: shows your split time against your best (green ahead, red behind) and can act as a checkpoint for the Retry key',
    props: { course: COURSE_T, width: N('Width (m)', 6, 2, 24, 0.5, 'Distance between the posts'), checkpoint: B('Checkpoint', true, 'Retry (checkpoint mode) and falls bring you back here'), channel: CH('Split signal', '', 'Pulsed when you pass') },
    buildMesh: splitGateMesh, colliders: gatePosts }),
  CHD({ id: 'ch_record_board', category: 'logic', label: 'Record Board', tags: ['records', 'medals', 'sign', 'best time'], size: [3.2, 3.7, 0.5],
    description: 'Big board that shows the course\'s medal times, your best time and medal, and the last run',
    props: { course: COURSE_T }, buildMesh: boardMesh, colliders: () => [box(0.3, 3.6, 0.3, [-1.3, 0, 0]), box(0.3, 3.6, 0.3, [1.3, 0, 0])] }),
  CHD({ id: 'ch_beat_conductor', category: 'logic', label: 'Beat Conductor', tags: ['beat', 'tempo', 'bpm', 'rhythm', 'music'], size: [1.2, 2.7, 1.2],
    description: 'Sets the level tempo every beat block, beat spike and beat-timed enemy follows. Ticks along so you can feel the beat; can pulse a channel each bar',
    props: { bpm: N('Tempo (BPM)', 0, 0, 240, 1, '0 = the tempo of the level music (120 without music)'), perBar: S('Beats per bar', ['4', '3', '2'], '4', 'Time signature'),
      click: B('Audible tick', true, 'Soft tick each beat, a brighter one on the bar'), channel: CH('Bar signal', '', 'Pulsed at the start of each bar') },
    buildMesh: conductorMesh, colliders: () => [box(1.2, 0.6, 1.2, [0, 0, 0])], emits: ['beat'] }),
  CHD({ id: 'ch_course_sign', category: 'logic', label: 'Course Sign', tags: ['sign', 'rules', 'hint'], size: [2.4, 2.7, 0.3],
    description: 'Wooden sign for the course rules or a hint. Separate lines with |. Leave empty to show the course\'s clear condition and medal times',
    props: { text: T('Text', '', 'Heading, then lines, separated by | (empty = the course rules, filled in automatically). Long text ends in … and is read in full with the interact key'), course: COURSE_T, ...signProps({ only: ['read', 'mustRead', 'readChannel'] }) },
    buildMesh: courseSignMesh, colliders: () => [box(0.25, 2.6, 0.25, [0, 0, -0.05])] }),
  CHD({ id: 'ch_ghost_lamp', category: 'logic', label: 'Ghost Lantern', tags: ['ghost', 'replay', 'race'], size: [0.8, 2.6, 0.8],
    description: 'Touch it to pick what races you: your best run, a medal pacer or nobody. The lantern shows the choice',
    props: { course: COURSE_T }, buildMesh: ghostLampMesh, colliders: () => [box(0.3, 1.6, 0.3, [0, 0, 0]), sensor(1.2, 2.4, 1.2, [0, 0, 0])] }),
  CHD({ id: 'ch_timer_bell', category: 'logic', label: 'Timer Bell', tags: ['timer', 'bell', 'coins', 'challenge'], size: [2, 2.7, 0.6],
    description: 'Ring it (touch, hit or stomp) to start a countdown: every Timer Coin of its set appears and must be grabbed before time runs out. Clear it for the reward; miss and the coins vanish until you ring again',
    props: { set: T('Coin set', 'bell', 'Timer Coins with this set name belong to the bell'), seconds: N('Seconds', 10, 2, 120, 0.5, 'Time to collect every coin'),
      reward: S('Reward', ['none', 'star', 'heart', 'coin'], 'star', 'Something that pops out of the bell when the set is cleared'),
      group: T('Show group', '', 'Group that appears when cleared (a bridge, a door)'), channel: CH('Clear signal', '', 'Pulsed when the set is cleared'), points: N('Points', 500, 0, 10000, 50, 'Score for a clear (Score courses)') },
    buildMesh: bellMesh, colliders: () => [box(0.2, 2.5, 0.2, [-0.8, 0, 0]), box(0.2, 2.5, 0.2, [0.8, 0, 0]), box(1.8, 0.2, 0.6, [0, 0, 0])], accepts: [...ACCEPTS, 'start', 'reset'], emits: ['bellRung', 'bellClear', 'bellFail'] }),
  CHD({ id: 'ch_timer_coin', category: 'items', label: 'Timer Coin', tags: ['coin', 'timer', 'bell'], size: [0.9, 1.3, 0.3], collectible: true,
    description: 'Outlined until its Timer Bell is rung, then solid and collectible until the countdown ends',
    props: { set: T('Coin set', 'bell', 'The set name of the Timer Bell that wakes it') }, buildMesh: (part, kit) => { const g = grp(coinMesh(kit, COL.pink)); g.userData.refs = { spin: g.children[0] }; return g; } }),
  CHD({ id: 'ch_gem_ring', category: 'logic', label: 'Gem Ring', tags: ['ring', 'gems', 'timer', 'challenge'], size: [3.6, 4.4, 0.4],
    description: 'Jump through the ring: a pattern of gems bursts out around it. Grab them all before the timer runs out for the reward',
    props: { count: N('Gems', 8, 2, 24, 1, 'How many gems'), pattern: S('Pattern', ['circle', 'line', 'arc', 'tower', 'zigzag'], 'circle', 'Shape the gems form'),
      spread: N('Spread (m)', 4, 1, 24, 0.5, 'Radius / length of the pattern'), seconds: N('Seconds', 8, 2, 60, 0.5, 'Time to grab them all'),
      reward: S('Reward', ['none', 'star', 'heart', 'coin'], 'star', 'Pops out of the ring when cleared'), group: T('Show group', '', 'Group that appears when cleared'), channel: CH('Clear signal', '', 'Pulsed when cleared'), points: N('Points', 500, 0, 10000, 50, 'Score for a clear (Score courses)') },
    buildMesh: (part, kit) => ringMesh(part, kit, 1.6, COL.green), accepts: [...ACCEPTS, 'start', 'reset'], emits: ['ringClear', 'ringFail'],
    editorGizmo: (part) => { const pat = str(part, 'pattern', 'circle'), R = P(part, 'spread', 4, 1, 24); return pat === 'circle' ? gCircle(R, 1, 0x52d06a) : gLine([[0, 1, 0], [0, 1, R]], 0x52d06a); } }),
  CHD({ id: 'ch_gem', category: 'items', label: 'Course Gem', tags: ['gem', 'collect'], size: [0.8, 1.6, 0.8], collectible: true,
    create: (part, ctx) => part.props?.shellPrize ? new ShellGem(part, ctx) : kitCreate(part, ctx),
    description: 'A gem worth points. Gems placed by hand count for Collect and Score courses; ring gems are spawned by a Gem Ring',
    props: { value: N('Points', 100, 0, 5000, 10, 'Score for this gem'), color: S('Colour', ['green', 'blue', 'pink', 'gold'], 'green', 'Gem colour') },
    buildMesh: (part, kit) => { const c = { green: COL.green, blue: COL.blue, pink: COL.pink, gold: COL.gold }[str(part, 'color', 'green')] || COL.green; const g = grp(gemMesh(kit, c)); g.userData.refs = { spin: g.children[0] }; return g; } }),
  CHD({ id: 'ch_hoop', category: 'logic', label: 'Numbered Hoop', tags: ['hoop', 'ring', 'order', 'sequence'], size: [3, 3.8, 0.4],
    description: 'Fly through every hoop of its set in number order (each within the gap time of the last) for the reward. The next hoop glows',
    props: { set: T('Hoop set', 'hoops', 'Hoops with the same set name form one chain'), order: N('Number', 1, 1, 99, 1, 'Position in the chain'),
      gap: N('Gap time (s)', 6, 1, 60, 0.5, 'Seconds allowed between hoops (the chain resets after)'), radius: N('Radius (m)', 1.3, 0.6, 6, 0.1, 'Hoop size'),
      reward: S('Reward', ['none', 'star', 'heart', 'coin'], 'star', 'Pops out of the last hoop'), group: T('Show group', '', 'Group that appears when the chain is done'), channel: CH('Done signal', '', 'Pulsed when the chain is done') },
    buildMesh: (part, kit) => { const R = P(part, 'radius', 1.3, 0.6, 6); const g = ringMesh(part, kit, R, COL.orange); const d = digitPlane(R * 0.9, String(Math.round(num(part, 'order', 1)))); d.mesh.position.set(0, R + 0.6, 0); g.add(d.mesh); g.userData.refs.digit = d; return g; },
    emits: ['hoopsDone'] }),
  CHD({ id: 'ch_stopwatch', category: 'items', label: 'Stopwatch', tags: ['time', 'bonus', 'timer'], size: [0.9, 1.5, 0.3], collectible: true,
    description: 'Grab it to take seconds off the course clock (or add seconds to a running countdown)', props: { seconds: N('Seconds', 3, 0.5, 60, 0.5, 'Seconds saved') },
    buildMesh: (part, kit) => { const g = grp(stopwatchMesh(kit)); g.userData.refs = { spin: g.children[0] }; return g; } }),
  CHD({ id: 'ch_clock_switch', category: 'contraptions', label: 'Clock Switch', tags: ['switch', 'timer', 'button'], size: [2, 0.6, 2],
    description: 'Stomp it to switch its channel on (and show / hide a group) for a few seconds while it ticks down. Race to use what it opened',
    props: { seconds: N('Seconds', 6, 1, 120, 0.5, 'How long it stays on'), channel: CH('Channel', 'A', 'Held on while the switch runs'), group: T('Show group', '', 'Group that appears while it runs (and hides after)'), hide: T('Hide group', '', 'Group that hides while it runs') },
    buildMesh: clockSwitchMesh, colliders: () => [cyl(1.0, 0.3, [0, 0, 0]), cyl(0.75, 0.5, [0, 0, 0])], emits: ['switchOn', 'switchOff'] }),
  CHD({ id: 'ch_time_gate', category: 'contraptions', label: 'Time Gate', tags: ['door', 'timer', 'medal'], size: [3.8, 3.8, 0.5],
    description: 'Bars that stay open only while the course clock is under the limit (or open only after it): a shortcut for fast runners',
    props: { limit: N('Limit (s)', 20, 1, 3600, 0.5, 'Course time when it changes'), mode: S('Mode', ['openUntil', 'openAfter'], 'openUntil', 'Open until: shuts at the limit. Open after: opens at the limit'),
      width: N('Width (m)', 3, 1, 12, 0.5, 'Opening width'), height: N('Height (m)', 3, 1, 12, 0.5, 'Opening height') },
    buildMesh: timeGateMesh, colliders: (part) => { const w = P(part, 'width', 3, 1, 12), h = P(part, 'height', 3, 1, 12); return [box(0.4, h + 0.4, 0.5, [-(w / 2 + 0.2), 0, 0]), box(0.4, h + 0.4, 0.5, [w / 2 + 0.2, 0, 0]), box(w, h, 0.2, [0, 0, 0])]; } }),
];

// =====================================================================================================================
// 2. Saws (a blade group per saw: the kit moves `refs.blades[i]`, spins `refs.spins[i]`)
// =====================================================================================================================
function bladeUnit(kit, R, axis) { const s = sawBlade(kit, R, axis); const g = grp(s); g.userData.bladeAxis = axis; return { g, s }; }
function routeRail(mb, part, y = 0.02, c = COL.dark, w = 0.3) {
  const r = routeLocalPts(part.props || {}); if (str(part, 'shape', 'line') === 'track') return mb;
  const pts = r.closed ? [...r.pts, r.pts[0]] : r.pts;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], dx = b[0] - a[0], dz = b[2] - a[2], L = Math.hypot(dx, dz); if (L < 1e-3) continue;
    mb.box(w, 0.04, L + w, (a[0] + b[0]) / 2, y, (a[2] + b[2]) / 2, c, 0, Math.atan2(dx, dz), 0);
  }
  return mb;
}
function sawMeshFor(kind) {
  return (part, kit) => {
    const g = new THREE.Group(), mb = new MB(), blades = [], spins = [];
    const add = (R, axis, x, y, z) => { const u = bladeUnit(kit, R, axis); u.g.position.set(x, y, z); g.add(u.g); blades.push(u.g); spins.push(u.s); return u; };
    if (kind === 'path') { routeRail(mb, part); add(P(part, 'size', 0.8, 0.3, 3), 'x', 0, P(part, 'height', 0.8, 0, 8), 0); }
    else if (kind === 'groove') { const L = P(part, 'length', 8, 1, 64); mb.box(1.0, 0.1, L + 1.0, 0, 0.05, L / 2, COL.dark); mb.box(0.16, 0.11, L + 0.4, 0, 0.06, L / 2, COL.ink); mb.stripes(1.0, 0.11, 0.2, 0, 0.06, -0.4, 4); mb.stripes(1.0, 0.11, 0.2, 0, 0.06, L + 0.4, 4); add(P(part, 'size', 0.9, 0.3, 3), 'x', 0, 0.18, 0); }
    else if (kind === 'wall') { const L = P(part, 'length', 6, 1, 64); mb.box(0.35, L + 1.2, 0.12, 0, (L + 1.2) / 2, -0.06, COL.dark); mb.box(0.1, L + 1.0, 0.14, 0, (L + 1.2) / 2, -0.02, COL.ink); add(P(part, 'size', 0.8, 0.3, 3), 'z', 0, 0.6, 0.12); }
    else if (kind === 'orbit') { const R = P(part, 'radius', 3, 0.5, 24), h = P(part, 'height', 0.8, 0, 8), n = Math.round(P(part, 'count', 3, 1, 12)); postMB(mb, h + 0.4, 0, 0); mb.ball(0.28, 0, h + 0.4, 0, COL.red, 12); mb.torus(R, 0.03, 0, 0.03, 0, COL.dark, Math.PI / 2, 0, 0, 48); for (let i = 0; i < n; i++) { const a = (i / n) * TAU; add(P(part, 'size', 0.6, 0.3, 3), 'y', Math.sin(a) * R, h, Math.cos(a) * R); } }
    else if (kind === 'pendulum') { const L = P(part, 'length', 4, 1, 16), H = L + P(part, 'size', 0.9, 0.3, 3) + 0.5; for (const sx of [-1, 1]) mb.box(0.25, H + 0.3, 0.25, sx * 1.0, (H + 0.3) / 2, 0, COL.steelDark); mb.box(2.4, 0.3, 0.3, 0, H + 0.3, 0, COL.dark); const piv = new THREE.Group(); piv.position.set(0, H, 0); g.add(piv); const arm = new MB(); arm.box(0.12, L, 0.12, 0, -L / 2, 0, COL.steel); arm.ball(0.2, 0, 0, 0, COL.dark, 10); piv.add(arm.build(kit)); const u = bladeUnit(kit, P(part, 'size', 0.9, 0.3, 3), 'x'); u.g.position.set(0, -L, 0); piv.add(u.g); blades.push(u.g); spins.push(u.s); g.userData.piv = piv; }
    else if (kind === 'giant') { const L = P(part, 'length', 12, 2, 64), R = P(part, 'size', 2.2, 1, 6); mb.box(R * 0.9, 0.1, L + R * 2, 0, 0.05, L / 2, COL.dark); mb.box(0.3, 0.11, L + R * 2, 0, 0.06, L / 2, COL.ink); add(R, 'x', 0, R * 0.72, 0); }
    else if (kind === 'hop') { routeRail(mb, { props: { shape: 'line', length: P(part, 'length', 9, 1, 64) } }); add(P(part, 'size', 0.6, 0.3, 3), 'x', 0, 0.6, 0); }
    else if (kind === 'arm') { const L = P(part, 'length', 4, 1, 16), h = P(part, 'height', 0.7, 0, 6); postMB(mb, h + 0.2, 0, 0, COL.steelDark, 0.25); mb.torus(L, 0.03, 0, 0.03, 0, COL.dark, Math.PI / 2, 0, 0, 48); const arm = new THREE.Group(); arm.position.y = h; g.add(arm); const a = new MB(); a.box(0.2, 0.2, L, 0, 0, L / 2, COL.steel); a.stripes(0.22, 0.22, 0.6, 0, 0, L * 0.4, 2); arm.add(a.build(kit)); const u = bladeUnit(kit, P(part, 'size', 0.8, 0.3, 3), 'y'); u.g.position.set(0, 0, L); arm.add(u.g); blades.push(u.g); spins.push(u.s); g.userData.arm = arm; }
    mb.build(kit, g);
    g.userData.refs = { blades, spins, piv: g.userData.piv, arm: g.userData.arm };
    return g;
  };
}
const SAW_DESC_TAIL = ' Same every attempt; follows a Motion path too.';
const sizeP = (d, tip = 'Blade radius') => N('Blade size (m)', d, 0.3, 3, 0.05, tip);
const SAW_DEFS = [
  CHD({ id: 'ch_path_saw', category: 'obstacles', label: 'Path Saw', tags: ['saw', 'blade', 'route', 'hazard'], size: [1.8, 1.8, 8],
    description: 'Buzz saw that rides its route (line, loop, circle or a named Path Track) at a steady speed.' + SAW_DESC_TAIL,
    props: { ...routeProps(8), repeat: S('Line ends', ['pingpong', 'loop'], 'pingpong', 'Pingpong: back and forth. Loop: jumps back to the start (closed routes always loop)'), size: sizeP(0.8), height: N('Height (m)', 0.8, 0, 8, 0.1, 'Blade centre height above the route'), ...clockProps(2, { noPeriod: true, noWarn: true }) },
    buildMesh: sawMeshFor('path'), editorGizmo: (part) => gRoute(part) }),
  CHD({ id: 'ch_groove_saw', category: 'obstacles', label: 'Groove Saw', tags: ['saw', 'floor', 'slot', 'hazard'], size: [1, 1.2, 9],
    description: 'Blade half-sunk in a floor slot, zipping up and down the groove. Jump it as it passes.' + SAW_DESC_TAIL,
    props: { length: N('Groove length (m)', 8, 1, 64, 0.5, 'Length of the slot'), speed: N('Speed (m/s)', 5, 0.2, 20, 0.1, 'Blade speed'), pause: N('Pause at ends (s)', 0.2, 0, 5, 0.05, 'Rest at each end'), size: sizeP(0.9), ...clockProps(2, { noPeriod: true, noWarn: true }) },
    buildMesh: sawMeshFor('groove'), colliders: (part) => { const L = P(part, 'length', 8, 1, 64); return [box(1.0, 0.1, L + 1.0, [0, 0, L / 2])]; }, editorGizmo: (part) => gLine([[0, 0.3, 0], [0, 0.3, P(part, 'length', 8, 1, 64)]], 0xff6a6a) }),
  CHD({ id: 'ch_wall_saw', category: 'obstacles', label: 'Wall Saw', tags: ['saw', 'wall', 'vertical', 'climb', 'hazard'], size: [1.8, 7, 0.5],
    description: 'Blade riding a vertical track on a wall: put it beside ladders, nets and wall-kick shafts to time the climb.' + SAW_DESC_TAIL,
    props: { length: N('Track height (m)', 6, 1, 64, 0.5, 'How far it travels up'), speed: N('Speed (m/s)', 3, 0.2, 20, 0.1, 'Blade speed'), pause: N('Pause at ends (s)', 0.4, 0, 5, 0.05, 'Rest at top and bottom'), size: sizeP(0.8), ...clockProps(2, { noPeriod: true, noWarn: true }) },
    buildMesh: sawMeshFor('wall'), editorGizmo: (part) => gLine([[0, 0.6, 0.2], [0, 0.6 + P(part, 'length', 6, 1, 64), 0.2]], 0xff6a6a) }),
  CHD({ id: 'ch_saw_ring', category: 'obstacles', label: 'Saw Ring', tags: ['saw', 'orbit', 'circle', 'hazard'], size: [7, 1.6, 7],
    description: 'Flat blades circling a post. Time a dash between them or jump over.' + SAW_DESC_TAIL,
    props: { count: N('Blades', 3, 1, 12, 1, 'How many blades, evenly spaced'), radius: N('Radius (m)', 3, 0.5, 24, 0.25, 'Circle radius'), height: N('Height (m)', 0.8, 0, 8, 0.1, 'Blade height'), dir: S('Direction', ['ccw', 'cw'], 'ccw', 'Turning direction seen from above'), size: sizeP(0.6), ...clockProps(4, { noWarn: true, periodLabel: 'Seconds per turn' }) },
    buildMesh: sawMeshFor('orbit'), colliders: () => [cyl(0.2, 1.2, [0, 0, 0])], editorGizmo: (part) => gCircle(P(part, 'radius', 3, 0.5, 24), P(part, 'height', 0.8, 0, 8), 0xff6a6a) }),
  CHD({ id: 'ch_saw_pendulum', category: 'obstacles', label: 'Pendulum Saw', tags: ['saw', 'pendulum', 'swing', 'hazard'], size: [2.6, 6, 0.5],
    description: 'A blade on a long arm swinging through the lane like a clock pendulum (ideal timing, never random).' + SAW_DESC_TAIL,
    props: { length: N('Arm length (m)', 4, 1, 16, 0.25, 'Pivot to blade'), angle: N('Swing (deg)', 60, 5, 85, 1, 'Swing to each side'), size: sizeP(0.9), ...clockProps(3, { noWarn: true, periodLabel: 'Seconds per swing' }) },
    buildMesh: sawMeshFor('pendulum'), colliders: (part) => { const H = P(part, 'length', 4, 1, 16) + P(part, 'size', 0.9, 0.3, 3) + 0.8; return [box(0.25, H, 0.25, [-1, 0, 0]), box(0.25, H, 0.25, [1, 0, 0])]; },
    editorGizmo: (part) => { const L = P(part, 'length', 4, 1, 16), H = L + P(part, 'size', 0.9, 0.3, 3) + 0.5, A = P(part, 'angle', 60, 5, 85) * DEG, p = []; for (let i = 0; i <= 24; i++) { const a = -A + (2 * A * i) / 24; p.push([0, H - Math.cos(a) * L, Math.sin(a) * L]); } return gLine(p, 0xff6a6a); } }),
  CHD({ id: 'ch_giant_saw', category: 'obstacles', label: 'Giant Saw', tags: ['saw', 'giant', 'big', 'hazard'], size: [4.4, 4, 16],
    description: 'A huge blade rolling up and down a long trench. You cannot jump it: duck into a side alcove or outrun it.' + SAW_DESC_TAIL,
    props: { length: N('Trench length (m)', 12, 2, 64, 0.5, 'How far it rolls'), speed: N('Speed (m/s)', 3.5, 0.2, 16, 0.1, 'Rolling speed'), pause: N('Pause at ends (s)', 0.8, 0, 6, 0.1, 'Rest at each end'), size: sizeP(2.2, 'Blade radius (1 to 6 m)'), ...clockProps(2, { noPeriod: true, noWarn: true }) },
    buildMesh: sawMeshFor('giant'), editorGizmo: (part) => gLine([[0, 0.3, 0], [0, 0.3, P(part, 'length', 12, 2, 64)]], 0xff6a6a) }),
  CHD({ id: 'ch_hopping_saw', category: 'obstacles', label: 'Hopping Saw', tags: ['saw', 'hop', 'bounce', 'hazard'], size: [1.6, 3, 9],
    description: 'Blade that bounces along its lane in fixed arcs: run under it at the top of a hop.' + SAW_DESC_TAIL,
    props: { length: N('Lane length (m)', 9, 1, 64, 0.5, 'Lane length (rounded to whole hops)'), hopLen: N('Hop length (m)', 3, 0.5, 12, 0.25, 'Distance per hop'), hop: N('Hop height (m)', 2.2, 0.3, 8, 0.1, 'Arc height'), speed: N('Speed (m/s)', 3, 0.2, 16, 0.1, 'Horizontal speed'), size: sizeP(0.6), ...clockProps(2, { noPeriod: true, noWarn: true }) },
    buildMesh: sawMeshFor('hop'), editorGizmo: (part) => { const L = P(part, 'length', 9, 1, 64), hl = P(part, 'hopLen', 3, 0.5, 12), H = P(part, 'hop', 2.2, 0.3, 8), p = []; for (let s = 0; s <= L + 1e-6; s += 0.2) { const f = (s / hl) % 1; p.push([0, 0.6 + H * 4 * f * (1 - f), s]); } return gLine(p, 0xff6a6a); } }),
  CHD({ id: 'ch_saw_arm', category: 'obstacles', label: 'Saw Arm', tags: ['saw', 'arm', 'sweep', 'rotating', 'hazard'], size: [8, 1.6, 8],
    description: 'A rotating arm with a blade on the end, sweeping a full circle around its post.' + SAW_DESC_TAIL,
    props: { length: N('Arm length (m)', 4, 1, 16, 0.25, 'Post to blade'), height: N('Height (m)', 0.7, 0, 6, 0.1, 'Arm height'), dir: S('Direction', ['ccw', 'cw'], 'ccw', 'Turning direction'), size: sizeP(0.8), ...clockProps(4, { noWarn: true, periodLabel: 'Seconds per turn' }) },
    buildMesh: sawMeshFor('arm'), colliders: () => [cyl(0.3, 1.0, [0, 0, 0])], editorGizmo: (part) => gCircle(P(part, 'length', 4, 1, 16), P(part, 'height', 0.7, 0, 6), 0xff6a6a) }),
];

// =====================================================================================================================
// 3. Crushers (timed; head colliders slide through desc.offset so riders are carried)
// =====================================================================================================================
function faceMB(mb, w, y, z, angry = true) { // two square eyes + brows on a crusher face (+Z)
  for (const sx of [-1, 1]) { mb.box(w * 0.18, w * 0.22, 0.06, sx * w * 0.2, y, z, COL.white); mb.box(w * 0.09, w * 0.12, 0.08, sx * w * 0.18, y - w * 0.02, z + 0.01, COL.ink); if (angry) mb.box(w * 0.26, w * 0.06, 0.08, sx * w * 0.2, y + w * 0.16, z + 0.01, COL.ink, 0, 0, -sx * 0.4); }
  mb.box(w * 0.4, w * 0.06, 0.08, 0, y - w * 0.2, z + 0.01, COL.ink);
}
function crusherMesh(kind) {
  return (part, kit) => {
    const g = new THREE.Group(), base = new MB(), head = new MB(); const W = P(part, 'size', 2.4, 1, 8);
    let headG = null, head2G = null;
    if (kind === 'drop' || kind === 'spike') {
      const H = P(part, 'height', 4, 1, 32), hh = W * 0.66;
      head.box(W, hh, W, 0, hh / 2, 0, kind === 'spike' ? 0x8a6fb0 : 0x7d8aa6); head.box(W * 1.04, hh * 0.18, W * 1.04, 0, hh * 0.85, 0, COL.steelDark); head.box(W * 1.04, hh * 0.12, W * 1.04, 0, hh * 0.1, 0, COL.steelDark);
      for (const r of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) { const cz = Math.cos(r) * W / 2, cx = Math.sin(r) * W / 2; for (const sx of [-1, 1]) for (const yy of [0.1, 0.85]) head.ball(0.07 * W / 2.4, cx + Math.cos(r) * sx * W * 0.4, hh * yy, cz - Math.sin(r) * sx * W * 0.4, COL.steel, 6); }
      faceMB(head, W, hh * 0.5, W / 2 + 0.03);
      if (kind === 'spike') { const n = Math.max(2, Math.round(W / 0.6)); for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) head.cone(0.18 * W / 2.4, 0.4, -W / 2 + (i + 0.5) * W / n, -0.18, -W / 2 + (j + 0.5) * W / n, COL.white, 6, Math.PI, 0, 0); }
      head.cyl(0.14, 0.14, 0.6, 0, hh + 0.3, 0, COL.steel, 10);
      headG = head.build(kit); headG.position.y = H; g.add(headG);
      base.box(W * 0.6, 0.04, W * 0.6, 0, 0.02, 0, COL.ink, 0, Math.PI / 4, 0); base.stripes(W, 0.03, 0.18, 0, 0.015, W / 2 + 0.1, 6); base.stripes(W, 0.03, 0.18, 0, 0.015, -W / 2 - 0.1, 6);
      // ceiling mount + rod housing so it never floats
      base.box(W * 0.6, 0.3, W * 0.6, 0, H + hh + 0.75, 0, COL.dark); base.cyl(0.22, 0.22, 0.5, 0, H + hh + 0.45, 0, COL.steelDark, 12);
    } else if (kind === 'wall') {
      const R = P(part, 'reach', 3, 0.5, 16), h = P(part, 'height', 2.4, 0.5, 12);
      base.box(W + 0.6, h + 0.6, 1.2, 0, (h + 0.6) / 2, -0.6, COL.dark); base.stripes(W + 0.6, 0.2, 1.22, 0, h + 0.5, -0.6, 8);
      head.box(W, h, 0.9, 0, h / 2 + 0.3, 0.45, 0x7d8aa6); faceMB(head, Math.min(W, h), h / 2 + 0.3, 0.92); for (let i = 0; i < 3; i++) head.box(0.2, 0.2, R + 0.3, -W * 0.3 + i * W * 0.3, h / 2 + 0.3, -R / 2 - 0.1, COL.steel);
      headG = head.build(kit); g.add(headG); g.userData.reach = R;
    } else if (kind === 'clap') {
      const gap = P(part, 'gap', 4, 1.5, 16), h = P(part, 'height', 3, 0.5, 12), d = P(part, 'depth', 2.4, 0.5, 12);
      for (const sx of [-1, 1]) { const m = new MB(); m.box(0.9, h, d, 0, h / 2, 0, 0x8a96b0); m.stripes(0.92, 0.3, d * 1.01, 0, h - 0.2, 0, 1); for (let i = 0; i < 3; i++) m.cone(0.14, 0.35, -sx * 0.5, h * (0.25 + i * 0.25), 0, COL.white, 6, 0, 0, sx * Math.PI / 2); const o = m.build(kit); o.position.x = sx * (gap / 2 + 0.45); g.add(o); if (sx < 0) headG = o; else head2G = o; }
      base.box(gap + 2.6, 0.04, d, 0, 0.02, 0, COL.dark);
    } else if (kind === 'column') {
      const H = P(part, 'height', 3, 0.5, 24);
      base.box(W + 0.4, 0.14, W + 0.4, 0, 0.07, 0, COL.dark); base.stripes(W + 0.4, 0.15, 0.2, 0, 0.075, W / 2 + 0.1, 6);
      head.box(W, 0.4, W, 0, -0.2, 0, COL.teal); head.box(W * 0.98, 0.06, W * 0.98, 0, 0.02, 0, COL.white); head.box(W * 0.7, H, W * 0.7, 0, -0.4 - H / 2, 0, COL.steelDark); for (let i = 1; i < 4; i++) head.box(W * 0.72, 0.06, W * 0.72, 0, -0.4 - (H * i) / 4, 0, COL.steel);
      headG = head.build(kit); g.add(headG);
    } else if (kind === 'hammer') {
      const L = P(part, 'length', 3.5, 1.5, 12);
      base.box(1.0, 0.9, 1.0, 0, 0.45, 0, COL.dark); base.box(0.3, 0.3, 1.2, 0, 0.9, 0, COL.steel);
      const piv = new THREE.Group(); piv.position.set(0, 0.9, 0); g.add(piv);
      head.box(0.22, L, 0.22, 0, L / 2, 0, COL.wood); head.box(1.5, 0.9, 0.9, 0, L, 0, 0x9a6b3f); head.box(1.56, 0.2, 0.96, 0, L - 0.3, 0, COL.steelDark); head.box(1.56, 0.2, 0.96, 0, L + 0.3, 0, COL.steelDark);
      piv.add(head.build(kit)); headG = piv;
      base.box(1.6, 0.03, 1.0, 0, 0.015, L, COL.ink); base.stripes(1.8, 0.035, 0.2, 0, 0.02, L + 0.65, 5);
    }
    base.build(kit, g);
    g.userData.refs = { head: headG, head2: head2G };
    return g;
  };
}
const crushTiming = (period = 4) => ({ ...clockProps(period, { periodLabel: 'Cycle (s)' }) });
const CRUSH_DEFS = [
  CHD({ id: 'ch_crusher', category: 'obstacles', label: 'Timed Crusher', tags: ['crusher', 'press', 'slam', 'timed', 'platform'], size: [2.4, 6, 2.4],
    description: 'A grumpy block that slams down on a timer: eyes flash, it drops, rests (ride the top) and climbs back. Never waits for you, so learn the beat',
    props: { height: N('Drop height (m)', 4, 1, 32, 0.25, 'How high it hangs above the floor'), size: N('Size (m)', 2.4, 1, 8, 0.1, 'Block width'), rest: N('Rest (s)', 1, 0.1, 10, 0.1, 'Time on the floor (the top is a platform)'), dropSpeed: N('Drop speed (m/s)', 18, 4, 60, 1, 'How fast it slams'), riseSpeed: N('Rise speed (m/s)', 2.5, 0.5, 20, 0.1, 'How fast it climbs back'), ...crushTiming(4) },
    buildMesh: crusherMesh('drop'), colliders: (part) => { const W = P(part, 'size', 2.4, 1, 8); return [box(W, W * 0.66, W, [0, P(part, 'height', 4, 1, 32), 0])]; }, emits: ['slam'] }),
  CHD({ id: 'ch_spike_press', category: 'obstacles', label: 'Spike Press', tags: ['crusher', 'spikes', 'press', 'timed'], size: [2.4, 6, 2.4],
    description: 'A spiked crusher: faster than the plain one, and its underside hurts even when it only grazes you',
    props: { height: N('Drop height (m)', 4, 1, 32, 0.25, 'How high it hangs'), size: N('Size (m)', 2.4, 1, 8, 0.1, 'Block width'), rest: N('Rest (s)', 0.6, 0.1, 10, 0.1, 'Time on the floor'), dropSpeed: N('Drop speed (m/s)', 26, 4, 60, 1, 'How fast it slams'), riseSpeed: N('Rise speed (m/s)', 4, 0.5, 20, 0.1, 'How fast it climbs back'), ...crushTiming(3) },
    buildMesh: crusherMesh('spike'), colliders: (part) => { const W = P(part, 'size', 2.4, 1, 8); return [box(W, W * 0.66, W, [0, P(part, 'height', 4, 1, 32), 0])]; }, emits: ['slam'] }),
  CHD({ id: 'ch_side_crusher', category: 'obstacles', label: 'Side Crusher', tags: ['crusher', 'piston', 'wall', 'push', 'timed'], size: [3, 3, 4],
    description: 'A piston face that punches out of its housing along the arrow and pulls back. Shoves you off ledges; squashes you against walls',
    props: { reach: N('Reach (m)', 3, 0.5, 16, 0.25, 'How far it punches out'), size: N('Width (m)', 2.4, 1, 8, 0.1, 'Face width'), height: N('Face height (m)', 2.4, 0.5, 12, 0.1, 'Face height'), out: N('Hold out (s)', 0.6, 0, 10, 0.1, 'Time fully out'), ...crushTiming(3) },
    buildMesh: crusherMesh('wall'), colliders: (part) => { const W = P(part, 'size', 2.4, 1, 8), h = P(part, 'height', 2.4, 0.5, 12); return [box(W + 0.6, h + 0.6, 1.2, [0, 0, -0.6]), box(W, h, 0.9, [0, 0.3, 0.45])]; },
    editorGizmo: (part) => gLine([[0, 1, 0.9], [0, 1, 0.9 + P(part, 'reach', 3, 0.5, 16)]], 0xff6a6a) }),
  CHD({ id: 'ch_clap_walls', category: 'obstacles', label: 'Clap Walls', tags: ['crusher', 'walls', 'clap', 'timed'], size: [6, 3, 2.4],
    description: 'Two spiked walls that clap shut across the lane and spring apart. Dash through while they are open',
    props: { gap: N('Open gap (m)', 4, 1.5, 16, 0.25, 'Distance between the walls when open'), height: N('Height (m)', 3, 0.5, 12, 0.1, 'Wall height'), depth: N('Depth (m)', 2.4, 0.5, 12, 0.1, 'Wall thickness along the lane'), shut: N('Shut (s)', 0.5, 0.1, 5, 0.05, 'Time closed'), ...crushTiming(3) },
    buildMesh: crusherMesh('clap'), colliders: (part) => { const gap = P(part, 'gap', 4, 1.5, 16), h = P(part, 'height', 3, 0.5, 12), d = P(part, 'depth', 2.4, 0.5, 12); return [box(0.9, h, d, [-(gap / 2 + 0.45), 0, 0]), box(0.9, h, d, [gap / 2 + 0.45, 0, 0])]; } }),
  CHD({ id: 'ch_piston_column', category: 'contraptions', label: 'Piston Column', tags: ['piston', 'platform', 'lift', 'timed', 'vertical'], size: [2.4, 3.4, 2.4],
    description: 'A column that pumps up out of its floor plate and sinks back on a timer: ride it up to a ledge, or cross a row of them in rhythm',
    props: { height: N('Rise (m)', 3, 0.5, 24, 0.25, 'How high the top rises'), size: N('Size (m)', 2.4, 1, 8, 0.1, 'Top width'), up: N('Hold up (s)', 1.2, 0, 20, 0.1, 'Time at the top'), down: N('Hold down (s)', 1.2, 0, 20, 0.1, 'Time sunk'), travel: N('Travel (s)', 0.7, 0.1, 10, 0.05, 'Rise and fall time'), ...crushTiming(4) },
    buildMesh: crusherMesh('column'), colliders: (part) => { const W = P(part, 'size', 2.4, 1, 8), H = P(part, 'height', 3, 0.5, 24); return [box(W, H + 0.4, W, [0, -H - 0.4, 0])]; } }),
  CHD({ id: 'ch_mallet', category: 'obstacles', label: 'Slam Mallet', tags: ['hammer', 'mallet', 'slam', 'timed'], size: [1.6, 5, 5],
    description: 'A giant mallet that stands upright, tips forward and slams the striped spot in front of it, then lifts again',
    props: { length: N('Handle (m)', 3.5, 1.5, 12, 0.25, 'Handle length (the strike spot is this far ahead)'), down: N('Hold down (s)', 0.8, 0.1, 10, 0.1, 'Time lying on the floor'), ...crushTiming(3.5) },
    buildMesh: crusherMesh('hammer'), colliders: () => [box(1.0, 0.9, 1.0, [0, 0, 0])], emits: ['slam'],
    editorGizmo: (part) => { const L = P(part, 'length', 3.5, 1.5, 12), p = []; for (let i = 0; i <= 16; i++) { const a = (i / 16) * Math.PI / 2; p.push([0, 0.9 + Math.cos(a) * L, Math.sin(a) * L]); } return gLine(p, 0xff6a6a); } }),
];

// =====================================================================================================================
// 4. Lasers (beams are unit cylinders along +X the kit scales; `refs.beams[i]` + `refs.aims[i]` warning lines)
// =====================================================================================================================
const BEAM_MAT = (kit, c = COL.laser) => kit.mat(c, { emissive: c, emissiveIntensity: 2.2, transparent: true, opacity: 0.9 });
function beamMesh(kit, r = 0.07, c = COL.laser) { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 1, 8).rotateZ(Math.PI / 2).translate(0.5, 0, 0), BEAM_MAT(kit, c)); m.castShadow = false; m.receiveShadow = false; return m; }
function aimMesh(kit, c = COL.laser) { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1, 4).rotateZ(Math.PI / 2).translate(0.5, 0, 0), kit.mat(c, { emissive: c, emissiveIntensity: 1, transparent: true, opacity: 0.35 })); m.castShadow = false; m.visible = false; return m; }
function emitterMB(mb, x, y, z, h) { postMB(mb, h, x, z, COL.dark, 0.14); mb.box(0.36, 0.3, 0.36, x, y, z, COL.steelDark); mb.ball(0.1, x, y, z, COL.red, 8); }
function laserMesh(kind) {
  return (part, kit) => {
    const g = new THREE.Group(), mb = new MB(), beams = [], aims = []; let rot = null;
    const beam = (x, y, z, len, parent = g, ry = 0) => { const b = beamMesh(kit), a = aimMesh(kit); for (const m of [b, a]) { m.position.set(x, y, z); m.rotation.y = ry; m.scale.x = len; parent.add(m); } beams.push(b); aims.push(a); };
    if (kind === 'beam') {
      const w = P(part, 'width', 4, 1, 32), h = P(part, 'height', 1, 0.2, 12), n = Math.round(P(part, 'count', 1, 1, 6)), sp = P(part, 'spacing', 0.9, 0.3, 4);
      for (const sx of [-1, 1]) { postMB(mb, h + (n - 1) * sp + 0.4, sx * w / 2, 0, COL.dark, 0.14); for (let i = 0; i < n; i++) { mb.box(0.36, 0.26, 0.36, sx * w / 2, h + i * sp, 0, COL.steelDark); mb.ball(0.09, sx * (w / 2 - 0.18), h + i * sp, 0, COL.red, 8); } }
      for (let i = 0; i < n; i++) beam(-w / 2 + 0.18, h + i * sp, 0, w - 0.36);
    } else if (kind === 'seq') {
      const w = P(part, 'width', 4, 1, 32), h = P(part, 'height', 0.9, 0.2, 12), n = Math.round(P(part, 'count', 4, 2, 12)), gap = P(part, 'gap', 2, 0.5, 12);
      for (let i = 0; i < n; i++) { for (const sx of [-1, 1]) emitterMB(mb, sx * w / 2, h, i * gap, h + 0.3); beam(-w / 2 + 0.18, h, i * gap, w - 0.36); }
      mb.box(w + 0.6, 0.04, (n - 1) * gap + 1, 0, 0.02, (n - 1) * gap / 2, COL.ink);
    } else if (kind === 'sweep' || kind === 'cross') {
      const L = P(part, 'length', 5, 1, 24), h = P(part, 'height', 0.6, 0.2, 8);
      postMB(mb, h + 0.5, 0, 0, COL.dark, 0.25); mb.ball(0.32, 0, h, 0, COL.steelDark, 14);
      rot = new THREE.Group(); rot.position.y = h; g.add(rot);
      const arms = kind === 'cross' ? 4 : (str(part, 'sides', 'one') === 'two' ? 2 : 1);
      for (let i = 0; i < arms; i++) { const a = (i / arms) * TAU; const b = beamMesh(kit), m = aimMesh(kit); for (const q of [b, m]) { q.rotation.y = a - Math.PI / 2; q.position.set(0, 0, 0); q.scale.x = L; rot.add(q); } beams.push(b); aims.push(m); const tip = new MB(); tip.ball(0.13, 0, 0, 0, COL.red, 8); const t = tip.build(kit); t.position.set(Math.sin(a) * 0.4, 0, Math.cos(a) * 0.4); rot.add(t); }
      mb.torus(L, 0.02, 0, 0.02, 0, COL.ink, Math.PI / 2, 0, 0, 48);
    } else if (kind === 'scan') {
      const L = P(part, 'length', 8, 1, 64), w = P(part, 'width', 4, 1, 24), h = P(part, 'height', 0.5, 0.2, 8);
      for (const sx of [-1, 1]) { mb.box(0.3, 0.3, L + 0.6, sx * w / 2, 0.15, L / 2, COL.dark); mb.box(0.12, 0.08, L + 0.6, sx * w / 2, 0.34, L / 2, COL.steel); }
      rot = new THREE.Group(); g.add(rot);
      const c = new MB(); for (const sx of [-1, 1]) { c.box(0.4, h + 0.3, 0.4, sx * w / 2, (h + 0.3) / 2 + 0.3, 0, COL.steelDark); c.ball(0.1, sx * (w / 2 - 0.2), h + 0.3, 0, COL.red, 8); } rot.add(c.build(kit));
      const b = beamMesh(kit), a = aimMesh(kit); for (const q of [b, a]) { q.position.set(-w / 2 + 0.2, h + 0.3, 0); q.scale.x = w - 0.4; rot.add(q); } beams.push(b); aims.push(a);
    } else if (kind === 'grid') {
      const nx = Math.round(P(part, 'cols', 4, 1, 12)), nz = Math.round(P(part, 'rows', 4, 1, 12)), c = P(part, 'cell', 1.6, 0.6, 6);
      mb.box(nx * c + 0.3, 0.16, nz * c + 0.3, 0, 0.08, 0, COL.ink);
      for (let i = 0; i <= nx; i++) mb.box(0.06, 0.18, nz * c, -nx * c / 2 + i * c, 0.09, 0, COL.steelDark);
      for (let j = 0; j <= nz; j++) mb.box(nx * c, 0.18, 0.06, 0, 0.09, -nz * c / 2 + j * c, COL.steelDark);
      const tile = new THREE.BoxGeometry(c * 0.9, 0.05, c * 0.9);
      const lit = new THREE.InstancedMesh(tile, kit.mat(COL.laser, { emissive: COL.laser, emissiveIntensity: 1.6 }), nx * nz);
      const warnT = new THREE.InstancedMesh(tile, kit.mat(0xffb020, { emissive: 0xffb020, emissiveIntensity: 0.7, transparent: true, opacity: 0.6 }), nx * nz);
      const m4 = new THREE.Matrix4(); let k = 0; for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { m4.makeTranslation(-nx * c / 2 + (i + 0.5) * c, 0.19, -nz * c / 2 + (j + 0.5) * c); lit.setMatrixAt(k, m4); warnT.setMatrixAt(k, m4); k++; }
      lit.castShadow = warnT.castShadow = false; g.add(lit, warnT); g.userData.tiles = { lit, warn: warnT, nx, nz, c };
    } else if (kind === 'trip') {
      const w = P(part, 'width', 4, 1, 32), h = P(part, 'height', 0.4, 0.1, 6);
      for (const sx of [-1, 1]) { postMB(mb, h + 0.25, sx * w / 2, 0, COL.dark, 0.07); mb.ball(0.08, sx * w / 2, h, 0, 0x55ffaa, 8); }
      const b = beamMesh(kit, 0.025, 0x55ffaa); b.material.opacity = 0.45; b.position.set(-w / 2, h, 0); b.scale.x = w; g.add(b); beams.push(b);
    }
    mb.build(kit, g);
    g.userData.refs = { beams, aims, rot, tiles: g.userData.tiles };
    return g;
  };
}
const LASER_TAIL = ' Flickers before it fires; same every attempt.';
const LASER_DEFS = [
  CHD({ id: 'ch_laser', category: 'obstacles', label: 'Laser Beam', tags: ['laser', 'beam', 'timed', 'hazard'], size: [4.4, 1.6, 0.4],
    description: 'A beam between two posts that switches on and off on a timer. Stack several beams to make a fence with gaps.' + LASER_TAIL,
    props: { width: N('Width (m)', 4, 1, 32, 0.25, 'Distance between the posts'), height: N('Height (m)', 1, 0.2, 12, 0.1, 'Height of the lowest beam'), count: N('Beams', 1, 1, 6, 1, 'Stacked beams'), spacing: N('Spacing (m)', 0.9, 0.3, 4, 0.05, 'Gap between stacked beams'),
      on: N('On share', 0.5, 0.05, 1, 0.05, 'Fraction of each cycle the beam is on (1 = always on)'), ...clockProps(3) },
    buildMesh: laserMesh('beam'), colliders: (part) => { const w = P(part, 'width', 4, 1, 32), h = P(part, 'height', 1, 0.2, 12) + (P(part, 'count', 1, 1, 6) - 1) * P(part, 'spacing', 0.9, 0.3, 4) + 0.4; return [box(0.3, h, 0.3, [-w / 2, 0, 0]), box(0.3, h, 0.3, [w / 2, 0, 0])]; } }),
  CHD({ id: 'ch_laser_sequence', category: 'obstacles', label: 'Laser Sequence', tags: ['laser', 'sequence', 'pattern', 'hazard'], size: [4.4, 1.4, 7],
    description: 'A run of parallel beams firing in a pattern (wave, alternate, pairs, inward or your own). Read the pattern and walk the gap.' + LASER_TAIL,
    props: { count: N('Beams', 4, 2, 12, 1, 'Beams in the run'), gap: N('Gap (m)', 2, 0.5, 12, 0.25, 'Distance between beams along the arrow'), width: N('Width (m)', 4, 1, 32, 0.25, 'Beam length'), height: N('Height (m)', 0.9, 0.2, 12, 0.1, 'Beam height'),
      pattern: S('Pattern', ['wave', 'alternate', 'pairs', 'inward', 'chase', 'custom'], 'wave', 'Which beams fire at each step'), custom: T('Custom steps', '1000 0100 0010 0001', 'Steps separated by spaces, one 1/0 per beam (Pattern = Custom)'),
      ...clockProps(1, { periodLabel: 'Seconds per step' }) },
    buildMesh: laserMesh('seq'), editorGizmo: (part) => gLine([[0, 0.1, 0], [0, 0.1, (P(part, 'count', 4, 2, 12) - 1) * P(part, 'gap', 2, 0.5, 12)]], 0xff3355) }),
  CHD({ id: 'ch_laser_sweep', category: 'obstacles', label: 'Sweep Laser', tags: ['laser', 'sweep', 'rotating', 'hazard'], size: [10, 1.2, 10],
    description: 'A low beam spinning (or sweeping back and forth) around its post. Jump it as it passes.' + LASER_TAIL,
    props: { length: N('Length (m)', 5, 1, 24, 0.25, 'Beam length'), height: N('Height (m)', 0.6, 0.2, 8, 0.1, 'Beam height (0.6 = jump it, 2.2 = only hits jumpers)'), sides: S('Beams', ['one', 'two'], 'one', 'One beam or two opposite ones'),
      mode: S('Motion', ['spin', 'sweep'], 'spin', 'Spin: full circles. Sweep: back and forth over the arc'), arc: N('Sweep arc (deg)', 180, 10, 350, 5, 'Arc for Sweep'), dir: S('Direction', ['ccw', 'cw'], 'ccw', 'Turning direction'), ...clockProps(4, { noWarn: true, periodLabel: 'Seconds per turn' }) },
    buildMesh: laserMesh('sweep'), colliders: () => [cyl(0.3, 1.0, [0, 0, 0])], editorGizmo: (part) => gCircle(P(part, 'length', 5, 1, 24), P(part, 'height', 0.6, 0.2, 8), 0xff3355) }),
  CHD({ id: 'ch_laser_scanner', category: 'obstacles', label: 'Laser Scanner', tags: ['laser', 'scanner', 'moving', 'hazard'], size: [4.4, 1.2, 9],
    description: 'A beam carried along two rails, sweeping the lane end to end. Jump over it as it scans past, or outrun it.' + LASER_TAIL,
    props: { length: N('Rail length (m)', 8, 1, 64, 0.5, 'How far it scans'), width: N('Width (m)', 4, 1, 24, 0.25, 'Beam length'), height: N('Height (m)', 0.5, 0.2, 8, 0.1, 'Beam height above the carriages'),
      speed: N('Speed (m/s)', 3, 0.2, 20, 0.1, 'Scan speed'), pause: N('Pause at ends (s)', 0.5, 0, 6, 0.05, 'Rest at each end'), ...clockProps(2, { noPeriod: true, noWarn: true }) },
    buildMesh: laserMesh('scan'), colliders: (part) => { const L = P(part, 'length', 8, 1, 64), w = P(part, 'width', 4, 1, 24); return [box(0.3, 0.3, L + 0.6, [-w / 2, 0, L / 2]), box(0.3, 0.3, L + 0.6, [w / 2, 0, L / 2])]; } }),
  CHD({ id: 'ch_laser_floor', category: 'obstacles', label: 'Laser Floor', tags: ['laser', 'floor', 'grid', 'pattern', 'hazard'], size: [6.6, 0.3, 6.6],
    description: 'A walkable grid whose tiles light up in a pattern (checker, rows, columns, rings, snake): stand only on dark tiles. Tiles glow amber just before they fire',
    props: { cols: N('Columns', 4, 1, 12, 1, 'Tiles across'), rows: N('Rows', 4, 1, 12, 1, 'Tiles along the arrow'), cell: N('Tile (m)', 1.6, 0.6, 6, 0.1, 'Tile size'),
      pattern: S('Pattern', ['checker', 'rows', 'cols', 'rings', 'snake'], 'checker', 'Which tiles light at each step'), ...clockProps(1.6, { periodLabel: 'Seconds per step' }) },
    buildMesh: laserMesh('grid'), colliders: (part) => { const c = P(part, 'cell', 1.6, 0.6, 6); return [box(Math.round(P(part, 'cols', 4, 1, 12)) * c + 0.3, 0.2, Math.round(P(part, 'rows', 4, 1, 12)) * c + 0.3, [0, 0, 0])]; } }),
  CHD({ id: 'ch_laser_cross', category: 'obstacles', label: 'Cross Laser', tags: ['laser', 'cross', 'rotating', 'hazard'], size: [10, 1.2, 10],
    description: 'Four beams in a plus shape turning around a hub. Hop each beam as it comes round.' + LASER_TAIL,
    props: { length: N('Length (m)', 4, 1, 24, 0.25, 'Beam length'), height: N('Height (m)', 0.6, 0.2, 8, 0.1, 'Beam height'), mode: S('Motion', ['spin', 'sweep'], 'spin', 'Spin or sweep back and forth'), arc: N('Sweep arc (deg)', 90, 10, 350, 5, 'Arc for Sweep'), dir: S('Direction', ['ccw', 'cw'], 'ccw', 'Turning direction'), ...clockProps(6, { noWarn: true, periodLabel: 'Seconds per turn' }) },
    buildMesh: laserMesh('cross'), colliders: () => [cyl(0.3, 1.0, [0, 0, 0])], editorGizmo: (part) => gCircle(P(part, 'length', 4, 1, 24), P(part, 'height', 0.6, 0.2, 8), 0xff3355) }),
  CHD({ id: 'ch_tripwire', category: 'logic', label: 'Tripwire', tags: ['laser', 'tripwire', 'alarm', 'sensor'], size: [4.2, 0.8, 0.3],
    description: 'A faint green beam that never hurts: crossing it pulses its channel (alarm, trap, door), or fails a No-hit run, or sends you back to the course start',
    props: { width: N('Width (m)', 4, 1, 32, 0.25, 'Distance between the posts'), height: N('Height (m)', 0.4, 0.1, 6, 0.05, 'Beam height'),
      effect: S('Effect', ['signal', 'fail', 'restart'], 'signal', 'Signal: pulse the channel. Fail: ends a running course run. Restart: back to the course start'), channel: CH('Channel', 'A', 'Pulsed when crossed') },
    buildMesh: laserMesh('trip'), emits: ['tripped'] }),
];

// =====================================================================================================================
// 5. Rotating bars (one rotor group `refs.rot` the kit turns; hit shapes are computed from the props)
// =====================================================================================================================
function spinMesh(kind) {
  return (part, kit) => {
    const g = new THREE.Group(), mb = new MB(), rots = [];
    const L = P(part, 'length', 4, 1, 16);
    const rotor = (y) => { const r = new THREE.Group(); r.position.y = y; g.add(r); rots.push(r); return r; };
    if (kind === 'bar' || kind === 'double') {
      const h = P(part, 'height', 0.5, 0.2, 6), two = str(part, 'sides', 'two') === 'two' || kind === 'double';
      postMB(mb, (kind === 'double' ? P(part, 'high', 2.5, 1.6, 6) : h) + 0.45, 0, 0, COL.steelDark, 0.28);
      const mk = (y, c) => { const r = rotor(y), m = new MB(); m.cyl(0.11, 0.11, two ? 2 * L : L, 0, 0, two ? 0 : L / 2, c, 10, Math.PI / 2, 0, 0); const n = Math.round(L / 0.6); for (let i = 0; i < n; i++) for (const sgn of two ? [-1, 1] : [1]) m.cyl(0.13, 0.13, 0.25, 0, 0, sgn * (0.5 + i * 0.6), i % 2 ? COL.ink : COL.yellow, 10, Math.PI / 2, 0, 0); m.ball(0.26, 0, 0, 0, COL.red, 12); r.add(m.build(kit)); };
      mk(h, COL.steel); if (kind === 'double') { const r2h = P(part, 'high', 2.5, 1.6, 6); mk(r2h, COL.steel); rots[1].rotation.y = Math.PI / 2; }
      mb.torus(L, 0.02, 0, 0.02, 0, COL.ink, Math.PI / 2, 0, 0, 48);
    } else if (kind === 'chain') {
      const h = P(part, 'height', 1, 0.3, 8), n = Math.max(2, Math.round(L / 0.55));
      postMB(mb, h + 0.3, 0, 0, COL.dark, 0.3); mb.ball(0.38, 0, h, 0, COL.dark, 14);
      for (let k = 0; k < 2; k++) { const r = rotor(h), m = new MB(); for (let i = 1; i <= n; i++) m.ball(0.24, 0, 0, (i / n) * L * (k ? -1 : 1), i % 2 ? 0xff7a1a : 0xffc02a, 10, 1, 1, 1, glow(0xff5a00, 1.1)); r.add(m.build(kit)); }
    } else if (kind === 'paddle') {
      const h = P(part, 'height', 0.9, 0.3, 6);
      postMB(mb, h + 0.5, 0, 0, COL.steelDark, 0.3);
      const r = rotor(h), m = new MB(); m.box(0.5, 0.7, 2 * L, 0, 0, 0, COL.pink); m.box(0.56, 0.12, 2 * L + 0.06, 0, 0.3, 0, COL.white); m.box(0.56, 0.12, 2 * L + 0.06, 0, -0.3, 0, COL.white); m.cyl(0.4, 0.4, 0.9, 0, 0, 0, COL.dark, 16); r.add(m.build(kit));
    } else if (kind === 'hammer') {
      const h = P(part, 'height', 1.1, 0.5, 6), arms = Math.round(P(part, 'arms', 3, 1, 6));
      postMB(mb, h + 0.6, 0, 0, COL.dark, 0.3); mb.cyl(0.5, 0.5, 0.5, 0, h + 0.3, 0, COL.steelDark, 16);
      const r = rotor(h), m = new MB(); for (let i = 0; i < arms; i++) { const a = (i / arms) * TAU, s = Math.sin(a), c = Math.cos(a); m.box(0.16, 0.16, L, s * L / 2, 0.3, c * L / 2, COL.wood, 0, a, 0); m.box(1.0, 0.9, 0.8, s * L, 0.1, c * L, 0x9a6b3f, 0, a, 0); m.box(1.06, 0.16, 0.86, s * L, 0.35, c * L, COL.steelDark, 0, a, 0); } r.add(m.build(kit));
    } else if (kind === 'turnstile') {
      const arms = Math.round(P(part, 'arms', 4, 2, 8)), w = P(part, 'armWidth', 1.4, 0.6, 4);
      mb.cyl(0.6, 0.7, 0.6, 0, 0.3, 0, COL.dark, 18);
      const r = rotor(0.6), m = new MB(); m.cyl(0.9, 0.9, 0.3, 0, -0.15, 0, COL.teal, 24); for (let i = 0; i < arms; i++) { const a = (i / arms) * TAU, s = Math.sin(a), c = Math.cos(a); m.box(w, 0.3, L, s * (L / 2 + 0.5), -0.15, c * (L / 2 + 0.5), COL.wood, 0, a, 0); m.box(w + 0.08, 0.06, 0.12, s * (L + 0.5), -0.02, c * (L + 0.5), COL.yellow, 0, a, 0); } r.add(m.build(kit));
    }
    mb.build(kit, g);
    g.userData.refs = { rots };
    return g;
  };
}
const turnstilePads = (part) => { const L = P(part, 'length', 4, 1, 16), arms = Math.round(P(part, 'arms', 4, 2, 8)), w = P(part, 'armWidth', 1.4, 0.6, 4), out = [cyl(0.9, 0.6, [0, 0.3, 0])]; const n = Math.max(1, Math.ceil(L / w)); for (let i = 0; i < arms; i++) { const a = (i / arms) * TAU; for (let k = 0; k < n; k++) { const d = 0.5 + (k + 0.5) * (L / n); out.push(cyl(w / 2, 0.3, [Math.sin(a) * d, 0.3, Math.cos(a) * d], { turnstile: true })); } } return out; };
const SPIN_TAIL = ' Turns at a constant rate (or to the beat), never randomly.';
const SPIN_DEFS = [
  CHD({ id: 'ch_spin_bar', category: 'obstacles', label: 'Spinning Bar', tags: ['bar', 'rotating', 'jump', 'hazard'], size: [8, 1, 8],
    description: 'A striped bar sweeping round at ankle height: jump it every time it comes by.' + SPIN_TAIL,
    props: { length: N('Length (m)', 4, 1, 16, 0.25, 'Hub to tip'), height: N('Height (m)', 0.5, 0.2, 6, 0.05, 'Bar height'), sides: S('Sides', ['two', 'one'], 'two', 'Bar on both sides of the hub or one'), dir: S('Direction', ['ccw', 'cw'], 'ccw', 'Turning direction'), ...clockProps(4, { noWarn: true, periodLabel: 'Seconds per turn' }) },
    buildMesh: spinMesh('bar'), colliders: () => [cyl(0.3, 0.9, [0, 0, 0])], editorGizmo: (part) => gCircle(P(part, 'length', 4, 1, 16), P(part, 'height', 0.5, 0.2, 6), 0xffc61a) }),
  CHD({ id: 'ch_double_bar', category: 'obstacles', label: 'Double Bar', tags: ['bar', 'rotating', 'jump', 'duck', 'hazard'], size: [8, 3, 8],
    description: 'A low bar to jump and a high bar a quarter turn behind it that catches anyone still in the air. Jump short!' + SPIN_TAIL,
    props: { length: N('Length (m)', 4, 1, 16, 0.25, 'Hub to tip'), height: N('Low bar (m)', 0.45, 0.2, 2, 0.05, 'Low bar height'), high: N('High bar (m)', 2.5, 1.6, 6, 0.05, 'High bar height'), dir: S('Direction', ['ccw', 'cw'], 'ccw', 'Turning direction'), ...clockProps(5, { noWarn: true, periodLabel: 'Seconds per turn' }) },
    buildMesh: spinMesh('double'), colliders: (part) => [cyl(0.3, P(part, 'high', 2.5, 1.6, 6) + 0.4, [0, 0, 0])], editorGizmo: (part) => gCircle(P(part, 'length', 4, 1, 16), 0.5, 0xffc61a) }),
  CHD({ id: 'ch_spark_chain', category: 'obstacles', label: 'Spark Chain', tags: ['fire', 'chain', 'rotating', 'hazard'], size: [8, 1.6, 8],
    description: 'Two chains of sparks turning opposite ways from one hub; their length can breathe in and out.' + SPIN_TAIL,
    props: { length: N('Length (m)', 4, 1, 16, 0.25, 'Chain length'), height: N('Height (m)', 1, 0.3, 8, 0.1, 'Chain height'), breathe: N('Breathe (m)', 0, 0, 8, 0.25, 'How much the chains grow and shrink'), ...clockProps(5, { noWarn: true, periodLabel: 'Seconds per turn' }) },
    buildMesh: spinMesh('chain'), colliders: () => [cyl(0.35, 1.2, [0, 0, 0])], editorGizmo: (part) => gCircle(P(part, 'length', 4, 1, 16), P(part, 'height', 1, 0.3, 8), 0xff8a3d) }),
  CHD({ id: 'ch_paddle_sweeper', category: 'obstacles', label: 'Paddle Sweeper', tags: ['paddle', 'push', 'rotating', 'sweeper'], size: [8, 1.6, 8],
    description: 'A soft padded paddle that never hurts but sweeps you clean off the platform. Jump it or ride it out at the hub.' + SPIN_TAIL,
    props: { length: N('Length (m)', 4, 1, 16, 0.25, 'Hub to tip'), height: N('Height (m)', 0.9, 0.3, 6, 0.1, 'Paddle height'), push: N('Push (m/s)', 9, 2, 30, 0.5, 'How hard it shoves'), dir: S('Direction', ['ccw', 'cw'], 'ccw', 'Turning direction'), ...clockProps(5, { noWarn: true, periodLabel: 'Seconds per turn' }) },
    buildMesh: spinMesh('paddle'), colliders: () => [cyl(0.4, 1.4, [0, 0, 0])], editorGizmo: (part) => gCircle(P(part, 'length', 4, 1, 16), P(part, 'height', 0.9, 0.3, 6), 0xff6fae) }),
  CHD({ id: 'ch_hammer_carousel', category: 'obstacles', label: 'Hammer Carousel', tags: ['hammer', 'rotating', 'knockback', 'hazard'], size: [9, 2.2, 9],
    description: 'Wooden hammers on spokes going round and round: they knock you flying (and hurt) if you are in the way.' + SPIN_TAIL,
    props: { length: N('Length (m)', 4, 1.5, 16, 0.25, 'Hub to hammer'), height: N('Height (m)', 1.1, 0.5, 6, 0.1, 'Hammer height'), arms: N('Hammers', 3, 1, 6, 1, 'How many hammers'), dir: S('Direction', ['ccw', 'cw'], 'ccw', 'Turning direction'), ...clockProps(5, { noWarn: true, periodLabel: 'Seconds per turn' }) },
    buildMesh: spinMesh('hammer'), colliders: (part) => [cyl(0.5, P(part, 'height', 1.1, 0.5, 6) + 0.6, [0, 0, 0])], editorGizmo: (part) => gCircle(P(part, 'length', 4, 1.5, 16), P(part, 'height', 1.1, 0.5, 6), 0xffc61a) }),
  CHD({ id: 'ch_turnstile', category: 'contraptions', label: 'Turnstile Platform', tags: ['platform', 'rotating', 'ride', 'spokes'], size: [9, 0.6, 9],
    description: 'Plank spokes turning around a hub: ride a spoke round to the next ledge. Pairs well with a beat tempo.' + SPIN_TAIL,
    props: { length: N('Spoke length (m)', 4, 1, 16, 0.25, 'Hub to tip'), arms: N('Spokes', 4, 2, 8, 1, 'How many spokes'), armWidth: N('Spoke width (m)', 1.4, 0.6, 4, 0.1, 'Plank width'), dir: S('Direction', ['ccw', 'cw'], 'ccw', 'Turning direction'), ...clockProps(10, { noWarn: true, periodLabel: 'Seconds per turn' }) },
    buildMesh: spinMesh('turnstile'), colliders: turnstilePads, editorGizmo: (part) => gCircle(P(part, 'length', 4, 1, 16) + 0.5, 0.7, 0x2ec4b6) }),
];

// =====================================================================================================================
// 6. Sequence, beat and flip blocks; course platforms
// =====================================================================================================================
const ghostMat = (kit, c) => kit.mat(c, { transparent: true, opacity: 0.16, depthWrite: false });
function blockPair(kit, w, h, d, c, extra) { // solid look + ghost outline look (toggled by the kit)
  // Split the edge bands vertically. The former full white top sat on
  // exactly the same plane as the coloured face, hiding the lane colour.
  const s=new MB();
  s.box(w,h*.68,d,0,h*.46,0,c);
  s.box(w,h*.12,d,0,h*.06,0,COL.dark);
  s.box(w,h*.10,d,0,h*.85,0,COL.white);
  s.box(w,h*.10,d,0,h*.95,0,c);
  if(extra)extra(s);
  const solid = s.build(kit);
  const ghost = new THREE.Group(); const gm = new THREE.Mesh(new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0), ghostMat(kit, c)); gm.castShadow = false; ghost.add(gm);
  const edges = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(w, h, d)).translate(0, h / 2, 0), new THREE.LineBasicMaterial({ color: c, transparent: true, opacity: 0.7 })); ghost.add(edges);
  ghost.visible = false;
  return { solid, ghost };
}
function seqBlockMesh(part, kit) {
  const w = P(part, 'width', 2, 0.5, 12), d = P(part, 'depth', 2, 0.5, 12), h = 0.5, c = COL.purple;
  const { solid, ghost } = blockPair(kit, w, h, d, c); const g = grp(solid, ghost);
  const dg = digitPlane(Math.min(w, d) * 0.6, String(Math.round(num(part, 'order', 1)))); dg.mesh.rotation.x = -Math.PI / 2; dg.mesh.position.y = h + 0.02; g.add(dg.mesh);
  g.userData.refs = { solids: [solid], ghosts: [ghost], digit: dg };
  return g;
}
function seqRowMesh(kind) {
  return (part, kit) => {
    const g = new THREE.Group(), solids = [], ghosts = [];
    const n = Math.round(P(part, 'count', 6, 2, 32)), w = P(part, 'width', 1.8, 0.5, 8);
    for (let i = 0; i < n; i++) {
      const { solid, ghost } = blockPair(kit, w, 0.45, w, kind === 'stair' ? COL.teal : COL.purple); const u = grp(solid, ghost);
      if (kind === 'stair') { const R = P(part, 'radius', 3, 1, 16), rise = P(part, 'rise', 0.9, 0.2, 3), a = i * (P(part, 'turn', 40, 10, 120) * DEG); u.position.set(Math.sin(a) * R, i * rise, Math.cos(a) * R); u.rotation.y = a; }
      else u.position.set(0, 0, i * (w + P(part, 'gap', 0.4, 0, 8)));
      g.add(u); solids.push(solid); ghosts.push(ghost);
    }
    if (kind === 'stair') { const mb = new MB(); const H = (n - 1) * P(part, 'rise', 0.9, 0.2, 3) + 1; mb.cyl(0.35, 0.45, H, 0, H / 2, 0, COL.steelDark, 14); mb.build(kit, g); }
    g.userData.refs = { solids, ghosts };
    return g;
  };
}
const seqRowPos = (part, i) => { const w = P(part, 'width', 1.8, 0.5, 8); return [0, 0, i * (w + P(part, 'gap', 0.4, 0, 8))]; };
const seqStairPos = (part, i) => { const R = P(part, 'radius', 3, 1, 16), rise = P(part, 'rise', 0.9, 0.2, 3), a = i * (P(part, 'turn', 40, 10, 120) * DEG); return [Math.sin(a) * R, i * rise, Math.cos(a) * R]; };
function beatBlockMesh(lane) {
  return (part, kit) => {
    // Older files with omitted dimensions had 3 m colliders. Newly placed
    // blocks carry explicit 2 m dimensions. Render the actual landing area.
    const w=slabSpan(part,'width'),d=slabSpan(part,'depth'),h=.6,c=LANE[lane];
    const size=Math.min(w,d,4),edge=Math.min(.115,size*.058);
    const {solid,ghost}=blockPair(kit,w,h,d,c,s=>{
      // Four inset corner catches surround the playing surface.
      for(const sx of [-1,1])for(const sz of [-1,1]){
        const x=sx*(w*.5-edge*1.6),z=sz*(d*.5-edge*1.6);
        s.cyl(edge*.72,edge,.028,x,h+.012,z,COL.white,8);
      }
    });
    const outline=new MB();
    for(const sx of [-1,1])for(const sz of [-1,1]){
      // Solid corner outlines stay visible against both water and sky.
      // The open centre distinguishes the ghost even without colour.
      for(const [r,y,v] of [[edge,.012,COL.dark],[edge*.54,.038,c]]){
        const x=sx*(w-edge)*.5,z=sz*(d-edge)*.5;
        const tx=w*.23-edge/2,tz=d*.23-edge/2;
        outline.box(tx+r,.03,r,x-sx*tx/2,h+y,z,v);
        outline.box(r,.03,tz-r/2,x,h+y,z-sz*(tz+r/2)/2,v);
      }
    }
    outline.build(kit,ghost);
    const count=laneBeats(lane),radius=size*(count===1?.135:.11);
    const face=new MB(),pips=[];
    for(let i=0;i<count;i++){
      const x=(i-(count-1)/2)*radius*2.75;
      face.cyl(radius*1.21,radius*1.3,.052,x,h+.021,0,COL.dark,16);
      const lamp=kit.mesh(new THREE.CylinderGeometry(radius*.93,radius,.034,16),COL.white,glow(COL.white,.26));
      lamp.position.set(x,h+.066,0);pips.push(lamp);
    }
    const g=grp(solid,ghost,face.build(kit),...pips);
    g.userData.refs={solids:[solid],ghosts:[ghost],pips};
    return g;
  };
}

function beatSpikesMesh(part,kit){
  const w=spikeDimension(part.props,'width'),d=spikeDimension(part.props,'depth');
  const nx=Math.max(1,Math.round(w/.5)),nz=Math.max(1,Math.round(d/.5));
  const base=new MB(),rail=new MB(),pins=new MB();
  base.box(w,.17,d,0,.085,0,COL.ink);
  base.box(w-.05,.035,d-.05,0,.1825,0,0x535276);
  const inset=Math.min(w,d,1)*.055;
  for(const side of [-1,1]){
    const z=side*(d/2-inset*.6);
    rail.box(w,.054,inset,0,.19,z,COL.orange);
    rail.box(inset,.054,d-2.2*inset,side*(w/2-inset*.6),.19,0,COL.orange);
    // A repeated pattern visible when the plate is flush with the floor.
    for(let i=0;i<nx;i++){
      const x=((i+.5)/nx-.5)*w;
      base.box(w/nx*.42,.02,inset*1.5,x,.217,z-side*inset*.4,COL.yellow);
    }
  }
  const radius=Math.min(w/nx,d/nz)*.315;
  for(let i=0;i<nx;i++)for(let j=0;j<nz;j++){
    const x=((i+.5)/nx-.5)*w,z=((j+.5)/nz-.5)*d;
    base.cyl(radius*1.12,radius*1.22,.03,x,.208,z,COL.ink,8);
    pins.cone(radius,.65,x,.325,z,COL.white,6);
    pins.cyl(radius*.78,radius*.96,.105,x,.129,z,0xea4654,6);
  }
  const g=base.build(kit),spikes=pins.build(kit),lamps=rail.build(kit);
  spikes.position.y=.2;
  g.add(lamps,spikes);
  g.userData.refs={spikes,warning:lamps.children[0]};
  return g;
}
function padMesh(part, kit, c = COL.orange, r = 1.1) {
  const mb = new MB(); mb.cyl(r, r * 1.08, 0.4, 0, 0.2, 0, COL.dark, 24); mb.torus(r * 0.98, 0.09, 0, 0.42, 0, COL.yellow, Math.PI / 2, 0, 0, 28);
  const g = mb.build(kit); const top = new MB(); top.cyl(r * 0.9, r * 0.9, 0.12, 0, 0.06, 0, c, 24); top.ball(r * 0.3, 0, 0.1, 0, COL.white, 12, 1, 0.25, 1);
  const t = top.build(kit); t.position.y = 0.38; g.add(t); g.userData.refs = { top: t }; return g;
}
function liftMesh(part, kit) {
  const w = P(part, 'width', 2.4, 0.5, 12), steps = Math.round(P(part, 'steps', 4, 1, 16)), st = P(part, 'step', 0.8, 0.1, 4), mb = new MB();
  for (const sx of [-1, 1]) mb.box(0.18, steps * st + 0.8, 0.18, sx * (w / 2 + 0.15), (steps * st + 0.8) / 2, 0, COL.steelDark);
  for (let i = 0; i <= steps; i++) for (const sx of [-1, 1]) mb.box(0.24, 0.05, 0.24, sx * (w / 2 + 0.15), i * st + 0.4, 0, i % 2 ? COL.yellow : COL.white);
  const g = mb.build(kit); const p = new MB(); p.box(w, 0.4, w, 0, 0.2, 0, COL.blue); p.box(w * 1.01, 0.08, w * 1.01, 0, 0.36, 0, COL.white);
  const plat = p.build(kit); g.add(plat); g.userData.refs = { plat }; return g;
}
function burnerMesh(part,kit){
  const base=new MB(),H=P(part,'height',3,.5,12);
  base.cyl(.5,.56,.41,0,.205,0,COL.dark,16);
  base.cyl(.54,.55,.095,0,.12,0,COL.gold,16);
  base.cyl(.43,.48,.18,0,.49,0,COL.steelDark,16);
  base.cyl(.31,.34,.05,0,.575,0,COL.ink,16);
  for(let i=0;i<8;i++){
    const a=i*TAU/8;
    base.box(.11,.18,.088,.5*Math.sin(a),.29,.5*Math.cos(a),COL.orange,0,a);
  }
  const warning=kit.mesh(new THREE.TorusGeometry(.394,.071,6,24),COL.gold,glow(COL.gold,.6));
  warning.rotation.x=Math.PI/2;warning.position.y=.55;
  const g=base.build(kit),f=new MB();
  f.cone(.35,H,0,H*.5,0,0xffe86f,10,0,0,0,glow(0xffb51a,.58));
  // The outer wisps reach the visible edge of the jet. The inner tongue
  // marks the full height even on the first damaging frame.
  for(let i=0;i<6;i++){
    const a=TAU*i/6,y=H*(i%2?.71:.46);
    f.cone(.19,y,.30*Math.sin(a),y*.5,.30*Math.cos(a),0xff611e,6,0,0,0,glow(0xff4017,.52));
  }
  const flame=f.build(kit);flame.position.y=.6;
  g.add(flame,warning);g.userData.refs={flame,warning};
  return g;
}
function beatGateMesh(part, kit) {
  const w = P(part, 'width', 3, 1, 12), h = P(part, 'height', 2.5, 0.5, 8), mb = new MB();
  for (const sx of [-1, 1]) mb.box(0.4, h + 0.3, 0.6, sx * (w / 2 + 0.2), (h + 0.3) / 2, 0, COL.dark); mb.box(w + 0.8, 0.3, 0.6, 0, h + 0.45, 0, COL.dark);
  const g = mb.build(kit); const bars = new MB(); const n = Math.max(2, Math.round(w / 0.45)); for (let i = 0; i < n; i++) bars.box(0.14, h, 0.14, -w / 2 + (i + 0.5) * w / n, h / 2, 0, i % 2 ? COL.purple : COL.pink);
  const b = bars.build(kit); g.add(b); g.userData.refs = { bars: b }; return g;
}
function flipPanelMesh(part, kit, w = P(part, 'width', 2, 0.5, 8), d = P(part, 'depth', 2, 0.5, 8)) {
  const piv = new THREE.Group(); piv.position.y = 0.15; const mb = new MB();
  mb.box(w, 0.3, d, 0, 0, 0, COL.teal); mb.box(w * 1.01, 0.04, d * 1.01, 0, 0.15, 0, COL.white); mb.box(w * 0.5, 0.045, 0.1, 0, 0.155, 0, COL.dark);
  const nx = Math.max(1, Math.round(w / 0.45)), nz = Math.max(1, Math.round(d / 0.45)); for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) mb.cone(0.12, 0.34, -w / 2 + (i + 0.5) * w / nx, -0.32, -d / 2 + (j + 0.5) * d / nz, COL.steel, 6, Math.PI, 0, 0);
  mb.build(kit, piv); return piv;
}
function flipFrame(mb, w, d) { for (const sx of [-1, 1]) { mb.box(0.16, 0.5, 0.16, sx * (w / 2 + 0.1), 0.25, 0, COL.steelDark); mb.cyl(0.06, 0.06, 0.2, sx * (w / 2 + 0.02), 0.15, 0, COL.steel, 8, 0, 0, Math.PI / 2); } }
function flipMesh(kind) {
  return (part, kit) => {
    const g = new THREE.Group(), mb = new MB(), pivs = [];
    if (kind === 'panel' || kind === 'jump') { const w = P(part, 'width', 2, 0.5, 8), d = P(part, 'depth', 2, 0.5, 8); flipFrame(mb, w, d); const p = flipPanelMesh(part, kit, w, d); g.add(p); pivs.push(p); if (kind === 'jump') { mb.box(0.3, 0.06, 0.3, w / 2 + 0.1, 0.53, 0, COL.yellow); } }
    else if (kind === 'bridge') { const n = Math.round(P(part, 'count', 5, 2, 24)), w = P(part, 'width', 2, 0.5, 8), d = P(part, 'depth', 1.6, 0.5, 8); for (let i = 0; i < n; i++) { const p = flipPanelMesh(part, kit, w, d); p.position.z = i * (d + 0.1); g.add(p); pivs.push(p); } for (const sx of [-1, 1]) mb.box(0.16, 0.2, n * (d + 0.1), sx * (w / 2 + 0.1), 0.1, (n - 1) * (d + 0.1) / 2, COL.steelDark); }
    else if (kind === 'trap') { const w = P(part, 'width', 2, 0.5, 8), d = P(part, 'depth', 2, 0.5, 8); mb.box(w + 0.5, 0.3, 0.25, 0, 0.15, -d / 2 - 0.12, COL.dark); mb.box(w + 0.5, 0.3, 0.25, 0, 0.15, d / 2 + 0.12, COL.dark); for (const sx of [-1, 1]) mb.box(0.25, 0.3, d + 0.5, sx * (w / 2 + 0.12), 0.15, 0, COL.dark); mb.stripes(w + 0.5, 0.31, 0.1, 0, 0.16, d / 2 + 0.2, 6);
      for (const sx of [-1, 1]) { const p = new THREE.Group(); p.position.set(sx * w / 2, 0.25, 0); const m = new MB(); m.box(w / 2, 0.1, d, -sx * w / 4, 0, 0, COL.wood); for (let i = 0; i < 3; i++) m.box(w / 2, 0.11, 0.06, -sx * w / 4, 0, -d / 3 + i * d / 3, COL.steelDark); p.add(m.build(kit)); g.add(p); pivs.push(p); } }
    else if (kind === 'wall') { const w = P(part, 'width', 2.5, 0.5, 8), h = P(part, 'height', 2.6, 0.5, 8); mb.box(0.3, h + 0.3, 0.3, 0, (h + 0.3) / 2, 0, COL.steelDark); mb.cyl(0.3, 0.3, 0.15, 0, h + 0.38, 0, COL.dark, 12); const p = new THREE.Group(); const m = new MB(); m.box(w, h, 0.2, w / 2 + 0.15, h / 2, 0, COL.orange); m.stripes(w, 0.25, 0.22, w / 2 + 0.15, h - 0.2, 0, 6); m.box(0.12, h * 0.5, 0.24, w + 0.1, h / 2, 0, COL.dark); p.add(m.build(kit)); g.add(p); pivs.push(p); }
    mb.build(kit, g); g.userData.refs = { pivs }; return g;
  };
}
function platMesh(kind) {
  return (part, kit) => {
    const g = new THREE.Group(), mb = new MB(), refs = {};
    const w = P(part, 'width', 3, 0.5, 16), d = P(part, 'depth', 3, 0.5, 16);
    const slab = (c, h = 0.5, extra) => { const s = new MB(); s.box(w, h, d, 0, h / 2, 0, c); s.box(w * 1.01, h * 0.18, d * 1.01, 0, h * 0.9, 0, COL.white); s.box(w * 1.01, h * 0.12, d * 1.01, 0, h * 0.06, 0, COL.dark); if (extra) extra(s); return s.build(kit); };
    if (kind === 'countdown') { refs.body = slab(COL.orange); g.add(refs.body); refs.digit = digitPlane(Math.min(w, d) * 0.7, '3', '#ffffff'); refs.digit.mesh.rotation.x = -Math.PI / 2; refs.digit.mesh.position.y = 0.52; refs.body.add(refs.digit.mesh); }
    else if (kind === 'shrink') { const R = P(part, 'radius', 1.6, 0.5, 8), s = new MB(); s.cyl(R, R, 0.4, 0, 0.2, 0, COL.green, 28); s.cyl(R * 1.01, R * 1.01, 0.08, 0, 0.37, 0, COL.white, 28); s.ball(R * 0.25, 0, 0.4, 0, COL.yellow, 10, 1, 0.3, 1); refs.body = s.build(kit); g.add(refs.body); mb.cyl(0.25, 0.32, 0.12, 0, 0.06, 0, COL.dark, 12); }
    else if (kind === 'blink') { const { solid, ghost } = blockPair(kit, w, 0.5, d, COL.blue); g.add(solid, ghost); refs.solids = [solid]; refs.ghosts = [ghost]; }
    else if (kind === 'jumpRed' || kind === 'jumpBlue') { const c = kind === 'jumpRed' ? COL.red : COL.blue; const { solid, ghost } = blockPair(kit, w, 0.6, d, c, (s) => { s.cone(Math.min(w, d) * 0.18, 0.3, 0, 0.75, 0, COL.white, 4, 0, Math.PI / 4, 0); }); g.add(solid, ghost); refs.solids = [solid]; refs.ghosts = [ghost]; }
    else if (kind === 'dash') { const L = P(part, 'length', 2, 1, 8); mb.box(w, 0.08, L, 0, 0.04, L / 2, COL.dark); refs.arrows = []; for (let i = 0; i < 3; i++) { const a = new MB(); a.add(new THREE.ConeGeometry(Math.min(w, 2) * 0.35, L * 0.25, 3).rotateX(Math.PI / 2).scale(1, 0.15, 1).translate(0, 0.09, 0), COL.yellow, glow(0xffb000, 1)); const am = a.build(kit); am.position.z = L * (0.2 + i * 0.3); g.add(am); refs.arrows.push(am); } }
    else if (kind === 'launch') { mb.box(w, 0.3, d, 0, 0.15, 0, COL.dark); const t = new MB(); t.box(w * 0.9, 0.15, d * 0.9, 0, 0.075, 0, COL.red); t.add(new THREE.ConeGeometry(Math.min(w, d) * 0.3, 0.5, 3).rotateX(Math.PI / 2).scale(1, 0.25, 1).translate(0, 0.17, 0.05), COL.white); refs.top = t.build(kit); refs.top.position.y = 0.3; refs.top.rotation.x = -0.25; g.add(refs.top); }
    else if (kind === 'bounce') { refs.body = slab(COL.pink, 1, (s) => { s.ball(Math.min(w, d) * 0.3, 0, 1.0, 0, COL.white, 14, 1, 0.3, 1); for (const sx of [-1, 1]) for (const sz of [-1, 1]) s.cyl(0.12, 0.12, 1.02, sx * (w / 2 - 0.2), 0.5, sz * (d / 2 - 0.2), COL.yellow, 8); }); g.add(refs.body); }
    else if (kind === 'cloud') { const s = new MB(); s.box(w,0.22,d,0,0.44,0,COL.white); const n = Math.max(3, Math.round(w * d / 2)); for (let i = 0; i < n; i++) { const a = i * 2.39996, r = Math.sqrt((i + 0.5) / n); s.ball(0.55 + ((i * 7) % 5) * 0.06, Math.cos(a) * r * (w / 2 - 0.4), 0.3 + ((i * 3) % 4) * 0.04, Math.sin(a) * r * (d / 2 - 0.4), COL.white, 10, 1, 0.65, 1); } refs.body = s.build(kit); g.add(refs.body); const e = new MB(); for (const sx of [-1, 1]) { e.ball(0.08, sx * 0.25, 0.62, d / 2 - 0.15, COL.ink, 8); } e.build(kit, refs.body); }
    else if (kind === 'spikes') { mb.box(w, 0.2, d, 0, 0.1, 0, COL.dark); mb.stripes(w, 0.21, 0.12, 0, 0.1, d / 2 - 0.06, Math.max(2, Math.round(w * 2))); const nx = Math.max(1, Math.round(w / 0.5)), nz = Math.max(1, Math.round(d / 0.5)); for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) mb.cyl(0.08, 0.08, 0.05, -w / 2 + (i + 0.5) * w / nx, 0.22, -d / 2 + (j + 0.5) * d / nz, COL.ink, 8); const sp = new MB(); for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) sp.cone(0.14, 0.6, -w / 2 + (i + 0.5) * w / nx, 0.3, -d / 2 + (j + 0.5) * d / nz, COL.steel, 6); refs.spikes = sp.build(kit); refs.spikes.position.y = -0.5; g.add(refs.spikes); }
    else if (kind === 'drop') { refs.body = slab(0xc9a06a, 0.6, (s) => { for (let i = 0; i < 3; i++) s.box(w * 0.9, 0.62, 0.05, 0, 0.3, -d / 3 + i * d / 3, 0x8a6a3a); }); g.add(refs.body); }
    else if (kind === 'slip') { const s = new MB(); s.box(w, 0.5, d, 0, 0.25, 0, 0xbfeaff, 0, 0, 0, { roughness: 0.1, metalness: 0.1 }); s.box(w * 1.01, 0.06, d * 1.01, 0, 0.47, 0, COL.white, 0, 0, 0, { roughness: 0.05 }); s.build(kit, g); }
    else if (kind === 'ledge') { const s = new MB(); s.box(w, 0.2, d, 0, 0.1, 0, COL.wood); for (let i = 0; i < Math.round(w / 0.6); i++) s.box(0.04, 0.21, d * 1.01, -w / 2 + (i + 0.5) * w / Math.round(w / 0.6), 0.1, 0, 0x8a5a2a); s.build(kit, g); }
    else if (kind === 'gust') { const L = P(part, 'length', 6, 1, 32), h = P(part, 'height', 3, 1, 12); mb.box(0.8, h, d, -0.4, h / 2, 0, COL.dark); const f = new MB(); f.cyl(Math.min(h, d) * 0.4, Math.min(h, d) * 0.4, 0.2, 0, 0, 0, COL.steel, 20, 0, 0, Math.PI / 2); for (let i = 0; i < 4; i++) f.box(0.05, Math.min(h, d) * 0.75, 0.2, 0.05, 0, 0, COL.steelDark, i * Math.PI / 4, 0, 0); refs.fan = f.build(kit); refs.fan.position.set(0.05, h / 2, 0); g.add(refs.fan); refs.streaks = []; for (let i = 0; i < 5; i++) { const s = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.04, 0.04), kit.mat(COL.white, { transparent: true, opacity: 0.5 })); s.position.set(1 + (i * L) / 5, h * (0.25 + (i % 3) * 0.25), -d / 3 + (i % 2) * d / 3); s.visible = false; s.castShadow = false; g.add(s); refs.streaks.push(s); } }
    else if (kind === 'turntable') { const R = P(part, 'radius', 3, 1, 16), s = new MB(); s.cyl(R, R, 0.4, 0, 0.2, 0, COL.yellow, 40); s.cyl(R * 1.005, R * 1.005, 0.06, 0, 0.38, 0, COL.white, 40); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; s.box(0.18, 0.05, R * 0.85, Math.sin(a) * R * 0.45, 0.42, Math.cos(a) * R * 0.45, COL.orange, 0, a, 0); } s.cyl(R * 0.15, R * 0.15, 0.1, 0, 0.45, 0, COL.dark, 16); refs.body = s.build(kit); g.add(refs.body); mb.cyl(R * 0.98, R * 1.0, 0.04, 0, 0.02, 0, COL.dark, 40); }
    else if (kind === 'swing') { const L = P(part, 'length', 4, 1, 16); for (const sx of [-1, 1]) mb.box(0.25, L + 1.4, 0.25, sx * (w / 2 + 0.6), (L + 1.4) / 2, 0, COL.steelDark); mb.box(w + 1.5, 0.3, 0.3, 0, L + 1.4, 0, COL.dark); refs.piv = new THREE.Group(); refs.piv.position.y = L + 1.3; g.add(refs.piv); const s = new MB(); for (const sx of [-1, 1]) s.box(0.06, L - 0.2, 0.06, sx * (w / 2 - 0.1), -(L - 0.2) / 2, 0, COL.steel); refs.ropes = s.build(kit); refs.piv.add(refs.ropes); refs.body = slab(COL.wood, 0.3); g.add(refs.body); refs.body.position.y = 1.0; }
    else if (kind === 'bumper') { const R = P(part, 'radius', 0.8, 0.3, 4), h = P(part, 'height', 1.2, 0.3, 6), s = new MB(); s.cyl(R, R * 1.1, h, 0, h / 2, 0, COL.red, 24); for (let i = 0; i < 3; i++) s.torus(R * 1.02, 0.06, 0, h * (0.25 + i * 0.25), 0, COL.white, Math.PI / 2, 0, 0, 28); s.ball(R * 0.6, 0, h, 0, COL.yellow, 14, 1, 0.5, 1); refs.body = s.build(kit); g.add(refs.body); }
    else if (kind === 'firering') { const R = P(part, 'radius', 1.5, 0.6, 6); for (const sx of [-1, 1]) mb.box(0.2, R + 0.9, 0.2, sx * (R + 0.3), (R + 0.9) / 2, 0, COL.dark); const f = new MB(); f.torus(R, 0.18, 0, 0, 0, 0xff6a1a, 0, 0, 0, 40, glow(0xff4a00, 1.5)); for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; f.cone(0.14, 0.45, Math.cos(a) * R, Math.sin(a) * R + 0.2, 0, 0xffd04a, 6, 0, 0, 0, glow(0xffa000, 1.6)); } refs.ring = f.build(kit); refs.ring.position.y = R + 0.9; g.add(refs.ring); }
    else if (kind === 'conveyor') { const L = P(part, 'length', 6, 1, 32); mb.box(w + 0.3, 0.4, L + 0.3, 0, 0.2, 0, COL.dark); for (const sz of [-1, 1]) mb.cyl(0.22, 0.22, w + 0.1, 0, 0.3, sz * L / 2, COL.steel, 12, 0, 0, Math.PI / 2); refs.belt = new MB(); refs.belt.box(w, 0.06, L, 0, 0.43, 0, COL.ink); const bt = refs.belt.build(kit); g.add(bt); refs.chev = []; const n = Math.max(2, Math.round(L / 1.2)); for (let i = 0; i < n; i++) { const c = new MB(); c.add(new THREE.ConeGeometry(w * 0.28, 0.5, 3).rotateX(Math.PI / 2).scale(1, 0.12, 1).translate(0, 0.47, 0), COL.yellow, glow(0xffb000, 0.6)); const cm = c.build(kit); cm.position.z = -L / 2 + (i + 0.5) * L / n; g.add(cm); refs.chev.push(cm); } refs.L = L; }
    else if (kind === 'sidespring') { const h = P(part, 'height', 2, 0.6, 8); mb.box(w, h, 0.4, 0, h / 2, -0.2, COL.dark); const s = new MB(); s.box(w * 0.9, h * 0.85, 0.2, 0, h / 2, 0, COL.yellow); s.box(w * 0.5, h * 0.12, 0.22, 0, h / 2, 0.01, COL.red); refs.face = s.build(kit); refs.face.position.z = 0.05; g.add(refs.face); for (let i = 0; i < 3; i++) mb.torus(0.15, 0.04, -w / 3 + i * w / 3, h / 2, 0.05, COL.steel, 0, 0, 0, 12); }
    else if (kind === 'pistons') { const n = Math.round(P(part, 'count', 5, 2, 16)), st = P(part, 'step', 0.8, 0.2, 4), sw = P(part, 'width', 2, 0.6, 8); refs.heads = []; for (let i = 0; i < n; i++) { mb.box(sw + 0.3, 0.12, sw + 0.3, 0, 0.06, i * sw, COL.dark); const H = (i + 1) * st; const s = new MB(); s.box(sw, 0.35, sw, 0, -0.175, 0, i % 2 ? COL.teal : 0x26a69a); s.box(sw * 0.98, 0.05, sw * 0.98, 0, 0.01, 0, COL.white); s.box(sw * 0.7, H, sw * 0.7, 0, -0.35 - H / 2, 0, COL.steelDark); const hm = s.build(kit); hm.position.set(0, 0.12, i * sw); g.add(hm); refs.heads.push(hm); } }
    mb.build(kit, g); g.userData.refs = refs; return g;
  };
}
const slabSpan=(part,key)=>P(part,key,3,.5,16);
const slabCol=(part,h=.5)=>[box(slabSpan(part,'width'),h,slabSpan(part,'depth'),[0,0,0])];
const beatWarning={
  warnBeats:N('Warning lead (beats)',.5,.25,1,.25,'Amber lights and an optional chime cue the next attack. Music Room can copy this lead into a bell lane.'),
  chime:B('Warning chime',false,'Play a short high tone at each warning. Leave off if a bell lane already cues this part.')
};
const wdProps = (w = 3, d = 3) => ({ width: N('Width (m)', w, 0.5, 16, 0.25, 'Size across'), depth: N('Depth (m)', d, 0.5, 16, 0.25, 'Size along the arrow') });
const BLOCK_DEFS = [
  // ---- sequence
  CHD({ id: 'ch_seq_block', category: 'contraptions', label: 'Sequence Block', tags: ['sequence', 'order', 'timed', 'block'], size: [2, 0.5, 2],
    description: 'Numbered blocks of one set turn solid one after another (1, 2, 3...) while the others are outlines. Place them as stepping stones that lead you on',
    props: { set: T('Set', 'seq', 'Sequence Blocks with the same set name share one sequence'), order: N('Number', 1, 1, 64, 1, 'Position in the sequence'),
      show: N('Solid at once', 2, 1, 16, 1, 'How many consecutive blocks are solid at the same time'), ...wdProps(2, 2), ...clockProps(1, { periodLabel: 'Seconds per step' }) },
    buildMesh: seqBlockMesh, colliders: (part) => slabCol(part, 0.5) }),
  CHD({ id: 'ch_seq_row', category: 'contraptions', label: 'Sequence Row', tags: ['sequence', 'snake', 'timed', 'bridge'], size: [1.8, 0.5, 13],
    description: 'A row of blocks that light up in a moving window: a solid snake crawls along the row and you ride its head across',
    props: { count: N('Blocks', 6, 2, 32, 1, 'Blocks in the row'), width: N('Block size (m)', 1.8, 0.5, 8, 0.1, 'Block width'), gap: N('Gap (m)', 0.4, 0, 8, 0.1, 'Space between blocks'), show: N('Solid at once', 3, 1, 16, 1, 'Length of the solid snake'),
      repeat: S('At the end', ['loop', 'pingpong'], 'loop', 'Loop: starts over. Pingpong: crawls back'), ...clockProps(0.6, { periodLabel: 'Seconds per step' }) },
    buildMesh: seqRowMesh('row'), colliders: (part) => { const n = Math.round(P(part, 'count', 6, 2, 32)), w = P(part, 'width', 1.8, 0.5, 8), out = []; for (let i = 0; i < n; i++) out.push(box(w, 0.45, w, seqRowPos(part, i))); return out; } }),
  CHD({ id: 'ch_trail_block', category: 'contraptions', label: 'Trail Block', tags: ['sequence', 'trail', 'chain', 'block'], size: [2, 0.5, 2],
    description: 'Only number 1 starts solid. Standing on a trail block makes the next number appear; each one crumbles a moment after you leave it. Keep moving!',
    props: { set: T('Set', 'trail', 'Trail Blocks with the same set name form one chain'), order: N('Number', 1, 1, 64, 1, 'Position in the chain'), life: N('Crumble after (s)', 1.2, 0.2, 10, 0.1, 'Seconds after you step off before it goes'), reset: N('Reset after (s)', 3, 0.5, 30, 0.5, 'The chain resets this long after it breaks'), ...wdProps(2, 2) },
    buildMesh: seqBlockMesh, colliders: (part) => slabCol(part, 0.5) }),
  CHD({ id: 'ch_seq_stair', category: 'contraptions', label: 'Sequence Stair', tags: ['sequence', 'stair', 'spiral', 'vertical'], size: [7, 6, 7],
    description: 'A spiral staircase around a pole whose steps appear in a climbing wave: keep up with it to reach the top',
    props: { count: N('Steps', 8, 2, 32, 1, 'Number of steps'), radius: N('Radius (m)', 3, 1, 16, 0.25, 'Spiral radius'), rise: N('Rise (m)', 0.9, 0.2, 3, 0.05, 'Height per step'), turn: N('Turn per step (deg)', 40, 10, 120, 5, 'Angle between steps'), width: N('Step size (m)', 1.8, 0.5, 8, 0.1, 'Step width'),
      show: N('Solid at once', 3, 1, 16, 1, 'Steps solid at once'), repeat: S('At the top', ['loop', 'pingpong'], 'loop', 'Loop: starts again at the bottom. Pingpong: the wave comes back down'), ...clockProps(0.8, { periodLabel: 'Seconds per step' }) },
    buildMesh: seqRowMesh('stair'), colliders: (part) => { const n = Math.round(P(part, 'count', 8, 2, 32)), w = P(part, 'width', 1.8, 0.5, 8), out = [cyl(0.4, (n - 1) * P(part, 'rise', 0.9, 0.2, 3) + 1, [0, 0, 0])]; for (let i = 0; i < n; i++) out.push(box(w, 0.45, w, seqStairPos(part, i))); return out; } }),
  // ---- beat
  ...[['red', 'Beat Block (Red)', 'Solid for the first half of each cycle (beats 1 and 2 of a 4-beat bar), an outline for the second half. Pairs with Blue'],
    ['blue', 'Beat Block (Blue)', 'Solid for the second half of each cycle (beats 3 and 4), an outline for the first half. Pairs with Red'],
    ['yellow', 'Beat Block (Yellow)', 'Fast lane: solid on the on-beats (1 and 3), outline on the off-beats. Pairs with Green'],
    ['green', 'Beat Block (Green)', 'Fast lane: solid on the off-beats (2 and 4), outline on the on-beats. Pairs with Yellow']].map(([lane, label, desc]) => CHD({
    id: 'ch_beat_' + lane, category: 'contraptions', label, tags: ['beat', 'rhythm', 'tempo', 'block', lane], size: [2, 0.6, 2],
    description: desc + '. Lamps count down to the next switch. A solid tile turns amber before disappearing. Cycles continue across bar lines.',
    props: { ...wdProps(2, 2), offset: N('Beat offset', 0, -8, 8, 1, 'Shift its timing by whole beats') },
    buildMesh: beatBlockMesh(lane), colliders: (part) => slabCol(part, 0.6) })),
  CHD({ id: 'ch_beat_spikes', category: 'obstacles', label: 'Beat Spikes', tags: ['beat', 'spikes', 'rhythm', 'hazard'], size: [2, 0.9, 2],
    description: 'Floor spikes rise on each x. Amber edge lights warn before the tips rise and turn red while dangerous.',
    props: { ...wdProps(2, 2), wideGrate:{...B('Allow up to 16 m',false,'Old grates retain their 12 m limit until enabled. Extends the floor, pins and damage together.'),placementDefault:true},
      ...beatWarning, pattern: T('Pattern', 'x...', 'One character per beat, x spikes up and . down. Loops'), offset: N('Beat offset', 0, -16, 16, 1, 'Shift by whole beats') },
    buildMesh: beatSpikesMesh, colliders: part=>[box(spikeDimension(part.props,'width'),.2,spikeDimension(part.props,'depth'),[0,0,0])] }),
  CHD({ id: 'ch_beat_pad', category: 'contraptions', label: 'Beat Pad', tags: ['beat', 'bounce', 'rhythm', 'spring'], size: [2.2, 0.5, 2.2],
    description: 'Bounce pad that pumps on the beat: land within a moment of a beat for a big launch, off-beat for a small hop',
    props: { small: N('Off-beat height (m)', 2.5, 0.5, 20, 0.25, 'Bounce height off the beat'), big: N('On-beat height (m)', 7, 1, 40, 0.25, 'Bounce height on the beat'), window: N('Beat window (s)', 0.14, 0.04, 0.4, 0.01, 'How close to the beat counts') },
    buildMesh: (part, kit) => padMesh(part, kit, COL.purple), colliders: () => [cyl(1.15, 0.5, [0, 0, 0])] }),
  CHD({ id: 'ch_beat_lift', category: 'contraptions', label: 'Beat Lift', tags: ['beat', 'lift', 'elevator', 'rhythm', 'vertical'], size: [2.8, 4, 2.8],
    description: 'A platform that climbs one notch every beat up its posts, then drops back to the bottom and starts again',
    props: { width: N('Size (m)', 2.4, 0.5, 12, 0.1, 'Platform size'), steps: N('Notches', 4, 1, 16, 1, 'Beats it climbs before dropping'), step: N('Notch (m)', 0.8, 0.1, 4, 0.05, 'Height per beat'), offset: N('Beat offset', 0, -16, 16, 1, 'Shift by whole beats') },
    buildMesh: liftMesh, colliders: (part) => { const w = P(part, 'width', 2.4, 0.5, 12); return [box(w, 0.4, w, [0, 0, 0])]; } }),
  CHD({ id: 'ch_beat_flame', category: 'obstacles', label: 'Beat Flame', tags: ['beat', 'fire', 'flame', 'rhythm', 'hazard'], size: [1.2, 3.6, 1.2],
    description: 'The brass ring glows amber before each jet of fire. Red means the jet can hurt.',
    props: { ...beatWarning, height: N('Flame height (m)', 3, 0.5, 12, 0.25, 'Column height'), pattern: T('Pattern', 'x.x.', 'One character per beat, x fire and . quiet'), offset: N('Beat offset', 0, -16, 16, 1, 'Shift by whole beats') },
    buildMesh: burnerMesh, colliders: () => [cyl(0.55, 0.6, [0, 0, 0])] }),
  CHD({ id: 'ch_beat_gate', category: 'contraptions', label: 'Beat Gate', tags: ['beat', 'gate', 'door', 'rhythm'], size: [3.8, 2.9, 0.6],
    description: 'Bars that drop open on the beats of their pattern (o = open, x = shut) and slam shut on the rest',
    props: { width: N('Width (m)', 3, 1, 12, 0.25, 'Opening width'), height: N('Height (m)', 2.5, 0.5, 8, 0.1, 'Opening height'), pattern: T('Pattern', 'oxxx', 'One character per beat: o open, x shut'), offset: N('Beat offset', 0, -16, 16, 1, 'Shift by whole beats') },
    buildMesh: beatGateMesh, colliders: (part) => { const w = P(part, 'width', 3, 1, 12), h = P(part, 'height', 2.5, 0.5, 8); return [box(0.4, h + 0.3, 0.6, [-(w / 2 + 0.2), 0, 0]), box(0.4, h + 0.3, 0.6, [w / 2 + 0.2, 0, 0]), box(w + 0.8, 0.3, 0.6, [0, h + 0.3, 0]), box(w, h, 0.2, [0, 0, 0])]; } }),
  CHD({ id: 'ch_beat_conveyor', category: 'contraptions', label: 'Beat Conveyor', tags: ['beat', 'conveyor', 'belt', 'rhythm'], size: [2.3, 0.5, 6.3],
    description: 'A conveyor belt that flips direction every few beats: ride it forward, brace when it turns',
    props: { width: N('Width (m)', 2, 0.5, 12, 0.25, 'Belt width'), length: N('Length (m)', 6, 1, 32, 0.5, 'Belt length'), speed: N('Speed (m/s)', 3, 0.5, 12, 0.25, 'Belt speed'), beats: N('Beats per direction', 4, 1, 32, 1, 'Beats before it reverses'), offset: N('Beat offset', 0, -16, 16, 1, 'Shift by whole beats') },
    buildMesh: platMesh('conveyor'), colliders: (part) => [box(P(part, 'width', 2, 0.5, 12) + 0.3, 0.46, P(part, 'length', 6, 1, 32) + 0.3, [0, 0, 0], { conveyor: [0, 0] })] }),
  // ---- flip
  CHD({ id: 'ch_flip_panel', category: 'contraptions', label: 'Flip Panel', tags: ['flip', 'panel', 'spikes', 'timed'], size: [2.3, 0.5, 2],
    description: 'A panel that flips over on a timer: one face is safe, the other is spikes. Stand on it only while the safe side is up',
    props: { ...wdProps(2, 2), ...clockProps(4, { periodLabel: 'Seconds per cycle (two flips)' }) },
    buildMesh: flipMesh('panel'), colliders: (part) => [box(P(part, 'width', 2, 0.5, 8), 0.3, P(part, 'depth', 2, 0.5, 8), [0, 0, 0])] }),
  CHD({ id: 'ch_flip_jumper', category: 'contraptions', label: 'Jump Flipper', tags: ['flip', 'panel', 'jump', 'spikes'], size: [2.3, 0.5, 2],
    description: 'Flips over every time you jump: think before you hop, and land on it safe side up. Start face chooses which side is up first',
    props: { ...wdProps(2, 2), start: S('Starts', ['safe', 'spikes'], 'safe', 'Which face is up at the start') },
    buildMesh: flipMesh('jump'), colliders: (part) => [box(P(part, 'width', 2, 0.5, 8), 0.3, P(part, 'depth', 2, 0.5, 8), [0, 0, 0])] }),
  CHD({ id: 'ch_flip_bridge', category: 'contraptions', label: 'Flip Bridge', tags: ['flip', 'bridge', 'wave', 'spikes'], size: [2.3, 0.5, 9],
    description: 'A bridge of flip panels turning over in a travelling wave: walk with the wave on the safe faces',
    props: { count: N('Panels', 5, 2, 24, 1, 'Panels in the bridge'), width: N('Width (m)', 2, 0.5, 8, 0.25, 'Panel width'), depth: N('Panel depth (m)', 1.6, 0.5, 8, 0.1, 'Panel length along the arrow'), wave: N('Wave step', 0.15, 0, 0.5, 0.01, 'Phase step between neighbours (0 = all together)'), ...clockProps(4, { periodLabel: 'Seconds per cycle (two flips)' }) },
    buildMesh: flipMesh('bridge'), colliders: (part) => { const n = Math.round(P(part, 'count', 5, 2, 24)), w = P(part, 'width', 2, 0.5, 8), d = P(part, 'depth', 1.6, 0.5, 8), out = []; for (let i = 0; i < n; i++) out.push(box(w, 0.3, d, [0, 0, i * (d + 0.1)])); return out; } }),
  CHD({ id: 'ch_trapdoor', category: 'contraptions', label: 'Trapdoor', tags: ['trapdoor', 'floor', 'drop', 'timed'], size: [2.5, 0.3, 2.5],
    description: 'Double doors in the floor that rattle and swing open on a timer (or when stood on), dropping whatever is on them',
    props: { ...wdProps(2, 2), trigger: S('Opens', ['timer', 'step'], 'timer', 'Timer: on its cycle. Step: a moment after you land on it'), open: N('Open share', 0.4, 0.05, 0.95, 0.05, 'Fraction of the cycle it stays open (Timer)'), ...clockProps(4) },
    buildMesh: flipMesh('trap'), colliders: (part) => { const w = P(part, 'width', 2, 0.5, 8), d = P(part, 'depth', 2, 0.5, 8); return [box(w, 0.3, d, [0, 0, 0]), box(w + 0.5, 0.3, 0.25, [0, 0, -d / 2 - 0.12]), box(w + 0.5, 0.3, 0.25, [0, 0, d / 2 + 0.12])]; } }),
  CHD({ id: 'ch_flip_wall', category: 'contraptions', label: 'Swing Wall', tags: ['flip', 'wall', 'gate', 'door', 'timed'], size: [2.8, 2.9, 0.4],
    description: 'A wall panel hinged on a post that swings a quarter turn open and shut on a timer: slip through while it is open',
    props: { width: N('Width (m)', 2.5, 0.5, 8, 0.25, 'Panel width'), height: N('Height (m)', 2.6, 0.5, 8, 0.1, 'Panel height'), open: N('Open share', 0.5, 0.05, 0.95, 0.05, 'Fraction of the cycle it stays open'), ...clockProps(4) },
    buildMesh: flipMesh('wall'), colliders: (part) => { const w = P(part, 'width', 2.5, 0.5, 8), h = P(part, 'height', 2.6, 0.5, 8); return [box(0.3, h + 0.3, 0.3, [0, 0, 0]), box(w, h, 0.2, [w / 2 + 0.15, 0, 0])]; } }),
  // ---- course platforms
  CHD({ id: 'ch_countdown_plat', category: 'contraptions', label: 'Countdown Platform', tags: ['platform', 'timer', 'falling'], size: [3, 0.5, 3],
    description: 'Shows a number when you land on it and counts down; at zero it drops away. Comes back after a while',
    props: { ...wdProps(3, 3), count: N('Count from', 3, 1, 9, 1, 'Seconds shown'), respawn: N('Comes back after (s)', 3, 0.5, 30, 0.5, 'Time before it returns') },
    buildMesh: platMesh('countdown'), colliders: (part) => slabCol(part) }),
  CHD({ id: 'ch_shrink_plat', category: 'contraptions', label: 'Shrinking Platform', tags: ['platform', 'shrink', 'timed'], size: [3.2, 0.4, 3.2],
    description: 'A round platform that shrinks to nothing and grows back on a timer. Its edge is honest: what you see is what holds you',
    props: { radius: N('Radius (m)', 1.6, 0.5, 8, 0.1, 'Full radius'), gone: N('Gone share', 0.25, 0, 0.8, 0.05, 'Fraction of the cycle it is fully gone'), ...clockProps(4) },
    buildMesh: platMesh('shrink'), colliders: (part) => [cyl(P(part, 'radius', 1.6, 0.5, 8), 0.4, [0, 0, 0])] }),
  CHD({ id: 'ch_blink_plat', category: 'contraptions', label: 'Blink Platform', tags: ['platform', 'blink', 'pattern', 'timed'], size: [3, 0.5, 3],
    description: 'Solid on the steps of its pattern (1 = solid, 0 = outline), flickering before each change. Rows with shifted patterns make timing paths',
    props: { ...wdProps(3, 3), pattern: T('Pattern', '1100', 'One character per step: 1 solid, 0 gone. Loops'), ...clockProps(0.75, { periodLabel: 'Seconds per step' }) },
    buildMesh: platMesh('blink'), colliders: (part) => slabCol(part) }),
  CHD({ id: 'ch_jump_block_red', category: 'contraptions', label: 'Jump Block (Red)', tags: ['jump', 'toggle', 'block', 'switch'], size: [3, 0.6, 3],
    description: 'Every jump you make swaps all red and blue jump blocks: red starts solid. Plan each hop so the next block is there when you land', props: { ...wdProps(2, 2) },
    buildMesh: platMesh('jumpRed'), colliders: (part) => slabCol(part, 0.6) }),
  CHD({ id: 'ch_jump_block_blue', category: 'contraptions', label: 'Jump Block (Blue)', tags: ['jump', 'toggle', 'block', 'switch'], size: [3, 0.6, 3],
    description: 'Every jump you make swaps all red and blue jump blocks: blue starts as an outline', props: { ...wdProps(2, 2) },
    buildMesh: platMesh('jumpBlue'), colliders: (part) => slabCol(part, 0.6) }),
  CHD({ id: 'ch_dash_panel', category: 'contraptions', label: 'Dash Panel', tags: ['boost', 'speed', 'dash', 'arrow'], size: [2, 0.1, 2],
    description: 'Glowing arrows in the floor: step on them and you are flung forward along the arrow at speed',
    props: { width: N('Width (m)', 2, 0.5, 8, 0.25, 'Pad width'), length: N('Length (m)', 2, 1, 8, 0.25, 'Pad length'), speed: N('Boost (m/s)', 16, 4, 40, 0.5, 'Speed it gives you') },
    buildMesh: platMesh('dash'), colliders: (part) => [sensor(P(part, 'width', 2, 0.5, 8), 0.5, P(part, 'length', 2, 1, 8), [0, 0, P(part, 'length', 2, 1, 8) / 2])] }),
  CHD({ id: 'ch_launch_pad', category: 'contraptions', label: 'Launch Pad', tags: ['launch', 'cannon', 'jump', 'arc'], size: [2, 0.5, 2],
    description: 'Fires you in an exact arc to a landing spot ahead (the gizmo shows the arc and the target): perfect for gap jumps that must always land',
    props: { ...wdProps(2, 2), distance: N('Distance (m)', 10, 1, 80, 0.5, 'How far ahead you land'), rise: N('Rise (m)', 0, -40, 40, 0.5, 'Landing spot height relative to the pad'), apex: N('Arc height (m)', 4, 0.5, 40, 0.25, 'Peak height above the higher end') },
    buildMesh: platMesh('launch'), colliders: (part) => [box(P(part, 'width', 2, 0.5, 16), 0.3, P(part, 'depth', 2, 0.5, 16), [0, 0, 0])],
    editorGizmo: (part) => { const D = P(part, 'distance', 10, 1, 80), R = P(part, 'rise', 0, -40, 40), A = P(part, 'apex', 4, 0.5, 40), top = Math.max(0, R) + A, p = []; for (let i = 0; i <= 32; i++) { const u = i / 32; const y = arcY(u, R, top); p.push([0, 0.4 + y, D * u]); } return gGroup(gLine(p, 0xff4d5a), gCircle(0.8, 0.45 + R, 0xff4d5a)); } }),
  CHD({ id: 'ch_bounce_block', category: 'contraptions', label: 'Bounce Block', tags: ['bounce', 'spring', 'block'], size: [3, 1, 3],
    description: 'A rubbery block: landing on top springs you up to its bounce height (hold jump for a little extra)',
    props: { ...wdProps(2, 2), height: N('Bounce (m)', 5, 1, 30, 0.25, 'How high it throws you') },
    buildMesh: platMesh('bounce'), colliders: (part) => slabCol(part, 1) }),
  CHD({ id: 'ch_puff_cloud', category: 'contraptions', label: 'Puff Cloud', tags: ['cloud', 'platform', 'one way', 'temporary'], size: [3, 0.8, 3],
    description: 'A jump-through cloud that puffs away a moment after you stand on it and drifts back together later',
    props: { ...wdProps(3, 3), life: N('Holds for (s)', 1.5, 0.2, 20, 0.1, 'Standing time before it puffs'), respawn: N('Reforms after (s)', 3, 0.5, 30, 0.5, 'Time before it returns') },
    buildMesh: platMesh('cloud'), colliders: (part) => [oneWay(P(part, 'width', 3, 0.5, 16), 0.55, P(part, 'depth', 3, 0.5, 16), [0, 0, 0])] }),
  CHD({ id: 'ch_spike_trap', category: 'obstacles', label: 'Spike Trap', tags: ['spikes', 'trap', 'floor', 'timed', 'hazard'], size: [2, 0.9, 2],
    description: 'Floor plate whose spikes shoot up on a timer; they peek out first so you can see it coming',
    props: { ...wdProps(2, 2), up: N('Up share', 0.4, 0.05, 1, 0.05, 'Fraction of the cycle the spikes are up'), ...clockProps(3) },
    buildMesh: platMesh('spikes'), colliders: (part) => [box(P(part, 'width', 2, 0.5, 16), 0.2, P(part, 'depth', 2, 0.5, 16), [0, 0, 0])] }),
  CHD({ id: 'ch_drop_block', category: 'contraptions', label: 'Drop Block', tags: ['falling', 'platform', 'crumble'], size: [2, 0.6, 2],
    description: 'Shakes when you land on it, then falls. It returns to its spot after a few seconds',
    props: { ...wdProps(2, 2), delay: N('Shake (s)', 0.5, 0, 5, 0.05, 'Time before it falls'), respawn: N('Comes back after (s)', 4, 0.5, 30, 0.5, 'Time before it returns') },
    buildMesh: platMesh('drop'), colliders: (part) => slabCol(part, 0.6) }),
  CHD({ id: 'ch_slip_tile', category: 'contraptions', label: 'Slip Tile', tags: ['ice', 'slippery', 'floor'], size: [3, 0.5, 3], create: undefined,
    description: 'Polished ice tile: you keep sliding where you were going. Great before a gap', props: { ...wdProps(3, 3) },
    buildMesh: platMesh('slip'), colliders: (part) => [box(P(part, 'width', 3, 0.5, 16), 0.5, P(part, 'depth', 3, 0.5, 16), [0, 0, 0], { ice: true })] }),
  CHD({ id: 'ch_thin_ledge', category: 'contraptions', label: 'Thin Ledge', tags: ['ledge', 'one way', 'platform', 'jump through'], size: [3, 0.2, 1], create: undefined,
    description: 'A plank you can jump up through from below and stand on from above', props: { ...wdProps(3, 1) },
    buildMesh: platMesh('ledge'), colliders: (part) => [oneWay(P(part, 'width', 3, 0.5, 16), 0.2, P(part, 'depth', 1, 0.5, 16), [0, 0, 0])] }),
  CHD({ id: 'ch_gust_gate', category: 'obstacles', label: 'Gust Gate', tags: ['wind', 'gust', 'fan', 'push', 'timed'], size: [1, 3, 3],
    description: 'A wall fan that blasts a gust across its lane on a timer, pushing you sideways (off narrow paths). Streaks show the gust',
    props: { length: N('Reach (m)', 6, 1, 32, 0.5, 'How far the gust blows'), height: N('Height (m)', 3, 1, 12, 0.25, 'Gust height'), depth: N('Width (m)', 3, 0.5, 16, 0.25, 'Gust width'), push: N('Push (m/s)', 7, 1, 30, 0.5, 'Gust strength'), on: N('On share', 0.5, 0.05, 1, 0.05, 'Fraction of the cycle it blows'), ...clockProps(3) },
    buildMesh: platMesh('gust'), colliders: (part) => [box(0.8, P(part, 'height', 3, 1, 12), P(part, 'depth', 3, 0.5, 16), [-0.4, 0, 0])] }),
  CHD({ id: 'ch_turntable', category: 'contraptions', label: 'Turntable', tags: ['rotating', 'platform', 'disc', 'spin'], size: [6, 0.4, 6],
    description: 'A big disc platform turning at a steady rate (it can reverse every cycle): it carries you round, so aim your jumps',
    props: { radius: N('Radius (m)', 3, 1, 16, 0.25, 'Disc radius'), dir: S('Direction', ['ccw', 'cw', 'reverse'], 'ccw', 'Reverse: turns one way for a cycle, then back'), ...clockProps(8, { noWarn: true, periodLabel: 'Seconds per turn' }) },
    buildMesh: platMesh('turntable'), colliders: (part) => [cyl(P(part, 'radius', 3, 1, 16), 0.4, [0, 0, 0])] }),
  CHD({ id: 'ch_swing_plat', category: 'contraptions', label: 'Swing Platform', tags: ['swing', 'pendulum', 'platform', 'ride'], size: [4.5, 5.5, 3],
    description: 'A plank hanging from a frame that swings like a pendulum and stays level: ride it across the gap',
    props: { width: N('Width (m)', 3, 0.5, 16, 0.25, 'Plank width'), depth: N('Depth (m)', 2, 0.5, 16, 0.25, 'Plank depth'), length: N('Rope length (m)', 4, 1, 16, 0.25, 'Pivot to plank'), angle: N('Swing (deg)', 45, 5, 80, 1, 'Swing to each side'), ...clockProps(4, { noWarn: true, periodLabel: 'Seconds per swing' }) },
    buildMesh: platMesh('swing'), colliders: (part) => { const w = P(part, 'width', 3, 0.5, 16), L = P(part, 'length', 4, 1, 16); return [box(w, 0.3, P(part, 'depth', 2, 0.5, 16), [0, 1.0, 0]), box(0.25, L + 1.4, 0.25, [-(w / 2 + 0.6), 0, 0]), box(0.25, L + 1.4, 0.25, [w / 2 + 0.6, 0, 0]), box(w + 1.5, 0.3, 0.3, [0, L + 1.25, 0])]; },
    editorGizmo: (part) => { const L = P(part, 'length', 4, 1, 16), A = P(part, 'angle', 45, 5, 80) * DEG, piv = L + 1.3, p = []; for (let i = 0; i <= 20; i++) { const a = -A + (2 * A * i) / 20; p.push([0, piv - Math.cos(a) * (L - 0.3) + 0.2, Math.sin(a) * (L - 0.3)]); } return gLine(p, 0x2ec4b6); } }),
  CHD({ id: 'ch_bumper_post', category: 'contraptions', label: 'Bumper Post', tags: ['bumper', 'bounce', 'knockback', 'pinball'], size: [1.8, 1.4, 1.8],
    description: 'A springy post that bats you away when you touch it. Use it to bounce between ledges, or as a nasty edge guard',
    props: { radius: N('Radius (m)', 0.8, 0.3, 4, 0.05, 'Post radius'), height: N('Height (m)', 1.2, 0.3, 6, 0.1, 'Post height'), push: N('Push (m/s)', 12, 2, 40, 0.5, 'How hard it bats you') },
    buildMesh: platMesh('bumper'), colliders: (part) => [cyl(P(part, 'radius', 0.8, 0.3, 4), P(part, 'height', 1.2, 0.3, 6), [0, 0, 0])] }),
  CHD({ id: 'ch_fire_ring', category: 'obstacles', label: 'Fire Ring', tags: ['fire', 'ring', 'hoop', 'jump'], size: [3.6, 4, 0.5],
    description: 'A blazing hoop: jump cleanly through the middle for points (and its signal), touch the rim and you get singed',
    props: { radius: N('Radius (m)', 1.5, 0.6, 6, 0.1, 'Hoop radius'), points: N('Points', 200, 0, 5000, 10, 'Score for a clean pass'), channel: CH('Pass signal', '', 'Pulsed on a clean pass') },
    buildMesh: platMesh('firering'), colliders: (part) => { const R = P(part, 'radius', 1.5, 0.6, 6); return [box(0.2, R + 0.9, 0.2, [-(R + 0.3), 0, 0]), box(0.2, R + 0.9, 0.2, [R + 0.3, 0, 0])]; } }),
  CHD({ id: 'ch_side_spring', category: 'contraptions', label: 'Wall Spring', tags: ['spring', 'wall', 'bounce', 'launch'], size: [2, 2, 0.5],
    description: 'A spring face on a wall: touch it and it boings you away along the arrow and up. Chain two facing each other for a zig-zag climb',
    props: { width: N('Width (m)', 2, 0.5, 8, 0.25, 'Face width'), height: N('Height (m)', 2, 0.6, 8, 0.25, 'Face height'), push: N('Push (m/s)', 12, 2, 40, 0.5, 'Sideways speed'), lift: N('Lift (m/s)', 10, 0, 40, 0.5, 'Upward speed') },
    buildMesh: platMesh('sidespring'), colliders: (part) => [box(P(part, 'width', 2, 0.5, 8), P(part, 'height', 2, 0.6, 8), 0.4, [0, 0, -0.2])] }),
  CHD({ id: 'ch_piston_steps', category: 'contraptions', label: 'Piston Steps', tags: ['piston', 'stairs', 'sequence', 'vertical'], size: [2.3, 4, 10],
    description: 'A row of pistons that rise one after another into a staircase, hold, then sink back from the top. Climb while the stair exists',
    props: { count: N('Steps', 5, 2, 16, 1, 'Number of pistons'), width: N('Step size (m)', 2, 0.6, 8, 0.1, 'Step width (and spacing)'), step: N('Rise per step (m)', 0.8, 0.2, 4, 0.05, 'Each step is this much higher'), hold: N('Hold (s)', 2, 0, 20, 0.25, 'Time the whole stair stands'), ...clockProps(0.35, { periodLabel: 'Seconds per step' }) },
    buildMesh: platMesh('pistons'), colliders: (part) => { const n = Math.round(P(part, 'count', 5, 2, 16)), sw = P(part, 'width', 2, 0.6, 8), st = P(part, 'step', 0.8, 0.2, 4), out = []; for (let i = 0; i < n; i++) { const H = (i + 1) * st; out.push(box(sw, H + 0.35, sw, [0, -H - 0.35 + 0.12, i * sw])); } return out; } }),
];
// launch arc helper (shared with the kit): height at fraction u for rise R and apex height top (both relative to the pad)
export function arcY(u, R, top) {
  const vt = Math.sqrt(Math.max(0, top)), vr = Math.sqrt(Math.max(0, top - R)), tA = vt + vr > 0 ? vt / (vt + vr) : 0.5; // share of flight time spent rising
  if (u <= tA) { const k = tA > 0 ? u / tA : 1; return top * (1 - (1 - k) * (1 - k)); }
  const k = (u - tA) / Math.max(1e-6, 1 - tA); return top - (top - R) * k * k;
}

// =====================================================================================================================
// 7. Clockwork obstacle-course enemies 17-40 (mech_combat.md C.4-C.8). Designs 1-16 live in enemies_more.js.
//    Positions are pure functions of the clock T (plus the level geometry); 37-40 react to the hero by one stated rule.
// =====================================================================================================================
const { makeRig, ball, cylC, coneC, torusC, sc, bigEyes, cheeks, alertMark } = Mdl;
const at3 = (o, x, y, z, rx = 0, ry = 0, rz = 0) => { o.position.set(x, y, z); o.rotation.set(rx, ry, rz); return o; };
const cwMod = (a, n) => (n > 0 ? ((a % n) + n) % n : 0);
const sm = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const LOC = (yaw, lx, lz) => [lx * Math.cos(yaw) + lz * Math.sin(yaw), -lx * Math.sin(yaw) + lz * Math.cos(yaw)];
const _cv = new THREE.Vector3(), _cv2 = new THREE.Vector3();
function keyW(kit, c = 0xffc94d) { const g = new THREE.Group(); g.add(at3(cylC(kit, 0.04, 0.04, 0.26, c, 8), 0, 0, -0.13, Math.PI / 2, 0, 0)); for (const sx of [-1, 1]) g.add(at3(sc(torusC(kit, 0.09, 0.03, c, undefined, 14), 1, 1, 0.6), sx * 0.1, 0, -0.28, 0, Math.PI / 2, 0)); return g; }
// capsule-vs-point helpers for the hero
export function heroDist(ctx, x, y, z) { const p = ctx.player; if (!p?.pos || p.dead) return Infinity; const h = p.height ?? 1.6, r = p.radius ?? 0.4; const yy = clamp(y, p.pos.y + r * 0.5, p.pos.y + h - r * 0.5); return Math.hypot(x - p.pos.x, y - yy, z - p.pos.z) - r; }
// segment A-B (world) vs hero capsule axis: closest distance minus hero radius
export function heroSegDist(ctx, ax, ay, az, bx, by, bz) {
  const p = ctx.player; if (!p?.pos || p.dead) return Infinity; const h = p.height ?? 1.6, r = p.radius ?? 0.4;
  const cx = p.pos.x, cy0 = p.pos.y + r * 0.5, cz = p.pos.z, cy1 = p.pos.y + h - r * 0.5;
  // sample along AB (cheap and robust for beams up to ~40 m): nearest of 24 samples refined once
  const L = Math.hypot(bx - ax, by - ay, bz - az) || 1e-6; let best = Infinity, bu = 0; const n = Math.min(48, Math.max(8, Math.ceil(L * 2)));
  for (let i = 0; i <= n; i++) { const u = i / n, x = ax + (bx - ax) * u, y = ay + (by - ay) * u, z = az + (bz - az) * u; const yy = clamp(y, cy0, cy1); const d = Math.hypot(x - cx, y - yy, z - cz); if (d < best) { best = d; bu = u; } }
  for (const du of [-0.5 / n, 0.5 / n]) { const u = clamp(bu + du, 0, 1), x = ax + (bx - ax) * u, y = ay + (by - ay) * u, z = az + (bz - az) * u; const yy = clamp(y, cy0, cy1); best = Math.min(best, Math.hypot(x - cx, y - yy, z - cz)); }
  return best - r;
}
const TOUCH_TEXT = { S: 'Stomp it.', B: 'Bounce pad: stomping springs you up, it is never defeated.', P: 'Safe to ride on top.', H: 'Harmful: dodge it.', X: 'Cannot be defeated.' };
const CN2 = (label, def, min, max, step, tip) => ({ type: 'number', label, default: def, min, max, step, tip });
function cwProps2(o) {
  const p = {
    phase: CN2('Phase', 0, 0, 1, 0.05, 'Where in its cycle it starts (0 to 1). Give neighbours 0, 0.5 or 1/N steps for alternating or wave patterns'),
    warn: CN2('Warning time (s)', 0.4, 0, 1.5, 0.05, 'How long it squashes, glows and ticks before each change'),
    sync: S('Timing', ['time', 'beat'], 'time', 'Beat: one cycle lasts the set number of beats of the level tempo'),
    beats: CN2('Beats per cycle', 4, 1, 32, 1, 'Used when Timing is Beat'),
    respawn: S('Comes back', ['never', 'seconds'], 'never', 'Seconds: returns to its slot after the respawn time (it always comes back on retry)'),
    respawnTime: CN2('Respawn after (s)', 5, 1, 60, 1, 'Used when Comes back is Seconds'),
    combat: B('Weapons defeat it', false, 'Off: a pure stomp-and-dodge obstacle that weapons bounce off'),
  };
  if (o.bounce != null) p.bounce = CN2('Bounce height (m)', o.bounce, 1, 12, 0.5, 'How high it springs you when you land on it');
  if (o.noSync) { delete p.sync; delete p.beats; }
  return p;
}
const CWD2 = (o) => ({
  category: 'enemies', scaleMode: 'uniform', hidden: false, clockwork: o.reactive ? false : true, course: true,
  emits: ['defeated', 'stomped', 'cycle'], accepts: ['motionStart', 'motionStop', 'motionReverse', 'appear', 'vanish', 'toggle'],
  ...o, description: o.description + (o.touch ? ' ' + o.touch.split('').map((t) => TOUCH_TEXT[t]).join(' ') : '') + (o.reactive ? ' Reacts by one fixed rule, never randomly.' : ' Same every attempt.'),
  tags: ['clockwork', 'obstacle course', 'course', 'pattern', ...(o.reactive ? ['reactive', 'puzzle'] : []), ...(o.tags || [])],
  props: { ...(o.props || {}), ...cwProps2(o) },
});
const lineG = (pts, c = 0x7fd3ff) => gLine(pts, c);

// ---------- 17 Bobwing: hovering springboard bird
function buildBobwing(kit) {
  const r = makeRig(kit, 0.9), I = r.inner; const body = at3(sc(ball(kit, 0.42, 0x8fd3ff), 1, 0.9, 1), 0, 0.45, 0); I.add(body);
  I.add(at3(sc(ball(kit, 0.3, 0xffffff), 1, 0.7, 0.8), 0, 0.33, 0.15)); const eyes = at3(bigEyes(kit, 0.1, 0.13), 0, 0.58, 0.34); I.add(eyes); I.add(at3(cheeks(kit, 0.24, 0.05), 0, 0.46, 0.36));
  I.add(at3(coneC(kit, 0.07, 0.16, 0xffb020, 8), 0, 0.48, 0.47, Math.PI / 2, 0, 0)); const wings = []; for (const sx of [-1, 1]) { const w = new THREE.Group(); w.position.set(sx * 0.38, 0.55, -0.02); w.add(at3(sc(ball(kit, 0.16, 0xdff4ff), 1.3, 0.3, 0.8), sx * 0.15, 0, 0)); I.add(w); wings.push(w); }
  I.add(at3(sc(ball(kit, 0.12, 0x6fb8e8), 1, 1.4, 0.6), 0, 0.88, -0.05)); const key = keyW(kit); key.position.set(0, 0.5, -0.42); I.add(key);
  Object.assign(r, { body, eyes, wings, key }); return r.root;
}
class Bobwing extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.42, height: 0.9, bounce: 4 }); const pp = this.props; this.amp = Math.max(0, eNum(pp.amp, 1)); this.periodS = Math.max(0.3, eNum(pp.period, 2.5)); this.dip = 0; this.unkillable = true; this.stompWindow = 0.3; }
  cycleLen() { return this.period(this.periodS); }
  clockStep(T, dt) { this.dip = Math.max(0, this.dip - dt * 1.6); const y = this.home.y + this.amp * Math.sin(TAU * T / this._cycleLen) - this.dip; this.place(this.home.x, y, this.home.z, this.homeYaw, dt, { turnRate: Infinity, air: true }); }
  onStomp() { this.dip = 0.5; this.springStomp(this.bounceH); }
  onTouch() { this.gentlePush?.(this.ctx.player, 6); }
  animate(dt) { const r = this.rig; r.wings.forEach((w, i) => { w.rotation.z = (i ? -1 : 1) * (0.3 + Math.sin(this.t * 22) * 0.6); }); r.key.rotation.z += dt * 4; this.eyeAnim(r.eyes); }
}
// ---------- 18 Penduloon: spiked balloon on an invisible string
function buildPenduloon(kit, part) {
  const r = makeRig(kit, 1.1), I = r.inner; const bal = at3(sc(ball(kit, 0.5, 0xff5d7a), 1, 1.1, 1), 0, 0.55, 0); I.add(bal);
  for (let i = 0; i < 14; i++) { const a = i * 2.39996, y = 1 - (i + 0.5) / 7, rr = Math.sqrt(Math.max(0, 1 - y * y)); if (y > 0.75 && part?.props?.cap) continue; I.add(at3(coneC(kit, 0.06, 0.22, 0xf4f6fa, 6), Math.cos(a) * rr * 0.52, 0.55 + y * 0.55, Math.sin(a) * rr * 0.52, Math.atan2(Math.hypot(Math.cos(a) * rr, Math.sin(a) * rr), y) * (Math.sin(a) > 0 ? 1 : -1) * 0, 0, 0)); }
  if (part?.props?.cap) I.add(at3(sc(ball(kit, 0.32, 0xffd23f), 1, 0.4, 1), 0, 1.1, 0));
  const eyes = at3(bigEyes(kit, 0.11, 0.15, { angry: true }), 0, 0.62, 0.46); I.add(eyes); I.add(at3(coneC(kit, 0.08, 0.12, 0xd04060, 8), 0, 0.02, 0, Math.PI, 0, 0));
  const str2 = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1, 4).translate(0, 0.5, 0), kit.mat(0xffffff, { transparent: true, opacity: 0.5 })); str2.position.y = 1.1; I.add(str2);
  Object.assign(r, { bal, eyes, str: str2 }); return r.root;
}
class Penduloon extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.5, height: 1.1 }); const pp = this.props; this.L = Math.max(0.5, eNum(pp.length, 4)); this.maxA = clamp(eNum(pp.maxAngle, 60), 1, 85) * DEG; this.periodS = Math.max(0.4, eNum(pp.period, 3)); this.cap = !!pp.cap; this.stompable = this.cap; this.piv = { x: this.home.x, y: this.home.y + this.L + 1.1, z: this.home.z }; }
  cycleLen() { return this.period(this.periodS); }
  clockStep(T, dt) { const a = this.maxA * Math.cos(TAU * T / this._cycleLen), [dx, dz] = LOC(this.homeYaw, 0, Math.sin(a) * this.L); this.place(this.home.x + dx, this.home.y + (1-Math.cos(a))*this.L, this.home.z + dz, this.homeYaw, dt, { turnRate: Infinity, air: true }); this.ang = a; }
  onStomp(player, ctx) { if (this.cap) return super.onStomp(player, ctx); this.hurtPlayer(1); }
  animate() { const r = this.rig; r.str.scale.y = this.L; r.spin.rotation.x = -(this.ang || 0); this.eyeAnim(r.eyes); }
}
// ---------- 19 Zoom Hatch + Zoomer (pooled members, pure f(T))
function buildZoomer(kit) {
  const r = makeRig(kit, 0.6), I = r.inner; const body = at3(sc(ball(kit, 0.32, 0x7a5cff), 0.9, 0.7, 1.4), 0, 0.3, 0); I.add(body);
  I.add(at3(sc(ball(kit, 0.22, 0xb9a6ff), 1, 0.6, 1.2), 0, 0.42, -0.05)); const gog = new THREE.Group(); gog.position.set(0, 0.42, 0.34); for (const sx of [-1, 1]) { gog.add(at3(torusC(kit, 0.09, 0.03, 0xffc94d, undefined, 12), sx * 0.11, 0, 0)); gog.add(at3(ball(kit, 0.07, 0x9fe8ff, undefined, 8), sx * 0.11, 0, -0.01)); } I.add(gog);
  const wings = []; for (const sx of [-1, 1]) { const w = at3(sc(ball(kit, 0.22, 0xe8f6ff, { transparent: true, opacity: 0.7 }), 1.2, 0.12, 0.5), sx * 0.3, 0.5, -0.05); I.add(w); wings.push(w); }
  Object.assign(r, { body, wings }); return r.root;
}
function buildHatch(kit) { const mb = new MB(); mb.box(1.4, 1.2, 1.2, 0, 0.6, 0, COL.dark); mb.cyl(0.42, 0.42, 0.3, 0, 0.6, 0.6, COL.ink, 16, Math.PI / 2, 0, 0); mb.torus(0.45, 0.06, 0, 0.6, 0.62, COL.yellow, 0, 0, 0, 20); mb.box(1.5, 0.15, 1.3, 0, 1.25, 0, COL.purple); mb.ball(0.1, 0.5, 1.4, -0.3, COL.red, 8); return mb.build(kit); }
class PoolRig extends ClockworkRig { // launcher that keeps `live` members cycling through launch slots
  constructor(part, ctx, mesh) { super(part, ctx, { object3D: mesh }); this.periodS = Math.max(0.2, eNum(this.props.period, 2.5)); }
  get flight() { return 1; }
  periodNow() { return this.props.sync === 'beat' ? Math.max(0.25, eNum(this.props.beats, 4)) * 60 / levelBpm(this.ctx) : this.periodS; }
  liveN() { return clamp(Math.ceil(this.flight / this.periodNow()) + 1, 1, 24); }
  spawnAll() { this.P = this.periodNow(); this.clock.T0 = this.phase * this.P; const n = this.liveN(); for (let i = 0; i < n; i++) { const e = this.spawnMember(this.memberType, this.pos, this.yaw, this.memberProps?.() || {}); if (e) { e.slot = i; e.poolN = n; } } }
  fires(n) { return true; } // pattern hook: launch number n happens?
  slot(T, i, n, out) { // newest launch k with k = i (mod n), k*P <= T
    const P = this.P, kNow = Math.floor(T / P); let k = kNow - cwMod(kNow - i, n); out.k = k; out.age = T - k * P;
    out.on = k >= 0 && out.age < this.flight && this.fires(k) || (k < 0 && false); return out;
  }
}
class ZoomHatch extends PoolRig {
  constructor(part, ctx) { super(part, ctx, buildHatch(ctx.kit)); this.speed = Math.max(0.5, eNum(this.props.speed, 6)); this.range = Math.max(1, eNum(this.props.range, 20)); this.memberType = 'cw_zoomer'; }
  get flight() { return this.range / this.speed; }
  memberProps() { return { bounce: this.props.bounce ?? 3.5 }; }
  pose(age, out) { const d = this.speed * age, [dx, dz] = LOC(this.yaw, 0, 0.9 + d); out.x = this.pos.x + dx; out.y = this.pos.y + 0.35; out.z = this.pos.z + dz; out.yaw = this.yaw; return out; }
}
class Zoomer extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.34, height: 0.6, bounce: 3.5 }); this.q = {}; this.p = {}; this.stompedK = null; this.stompT = 0; this.object3D.visible = false; this.noContact = true; }
  clockStep(T, dt) {
    const c = this.ctrl; if (!c?.slot) return; const q = c.slot(T, this.slot, this.poolN, this.q);
    const on = q.on && !(this.stompedK === q.k && q.age > this.stompT + 1.0);
    this.object3D.visible = on; this.noContact = !on || this.stompedK === q.k; this.stompable = true;
    if (!on) {
      if (this._was) { this.fx('poof', this.center(), { count: 8 }); this._was = false; }
      // Inactive pool members return to their launcher rather than hovering
      // just short of the last flight endpoint in nearby-target queries.
      this.place(c.pos.x,c.pos.y,c.pos.z,c.yaw,dt,{air:true,snap:true});
      return;
    }
    if (!this._was) { this._was = true; this.sfx('whoosh', { pitch: 1.6, volume: 0.35 }); }
    c.pose(q.age, this.p); let y = this.p.y; if (this.stompedK === q.k) y -= Math.min(2, (q.age - this.stompT) * 4);
    this.place(this.p.x, y, this.p.z, this.p.yaw, dt, { turnRate: Infinity, air: true, snap: q.age < 0.05 });
  }
  onStomp() { const q = this.q; this.stompedK = q.k; this.stompT = q.age; this.springStomp(this.bounceH); this.fx('star', this.center(), { count: 4 }); }
  onTouch() { if (this.stompedK !== this.q.k) this.hurtPlayer(1); }
  animate(dt) { const r = this.rig; r.wings.forEach((w, i) => { w.rotation.z = (i ? -1 : 1) * Math.sin(this.t * 40) * 0.5; }); }
}
// ---------- 20 Flitter: ribbon dragonfly, wave fixed in space
function buildFlitter(kit) {
  const r = makeRig(kit, 0.6), I = r.inner; for (let i = 0; i < 5; i++) I.add(at3(ball(kit, 0.12 - i * 0.012, i % 2 ? 0x2ec4b6 : 0x7fffd4, undefined, 10), 0, 0.32, -i * 0.17));
  I.add(at3(ball(kit, 0.17, 0x2ec4b6), 0, 0.34, 0.16)); const eyes = at3(bigEyes(kit, 0.07, 0.08), 0, 0.4, 0.28); I.add(eyes);
  const wings = []; for (const sx of [-1, 1]) for (const zz of [0.02, -0.18]) { const w = at3(sc(ball(kit, 0.24, 0xe8ffff, { transparent: true, opacity: 0.6 }), 1.4, 0.06, 0.4), sx * 0.3, 0.42, zz); I.add(w); wings.push(w); }
  Object.assign(r, { eyes, wings }); return r.root;
}
class Flitter extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.32, height: 0.6 }); const pp = this.props; this.speed = Math.max(0.2, eNum(pp.speed, 3)); this.range = Math.max(0.5, eNum(pp.range, 10)); this.amp = Math.max(0, eNum(pp.amp, 1.5)); this.wl = Math.max(0.5, eNum(pp.wavelength, 4)); this.vertical = pp.plane === 'vertical'; }
  cycleLen() { return 2 * this.range / this.speed; }
  clockStep(T, dt) {
    const m = cwMod(this.speed * T, 2 * this.range), d = m <= this.range ? m : 2 * this.range - m, dir = m <= this.range ? 1 : -1, w = this.amp * Math.sin(TAU * d / this.wl);
    const [dx, dz] = LOC(this.homeYaw, this.vertical ? 0 : w, d); this.place(this.home.x + dx, this.home.y + (this.vertical ? w : 0), this.home.z + dz, dir > 0 ? this.homeYaw + Math.atan2(this.vertical ? 0 : (TAU * this.amp / this.wl) * Math.cos(TAU * d / this.wl), 1) : this.homeYaw + Math.PI - Math.atan2(this.vertical ? 0 : (TAU * this.amp / this.wl) * Math.cos(TAU * d / this.wl), 1), dt, { turnRate: 16, air: true });
  }
  animate() { this.rig.wings.forEach((w, i) => { w.rotation.z = (i < 2 ? 1 : -1) * Math.sin(this.t * 34 + i) * 0.5; }); this.eyeAnim(this.rig.eyes); }
}
// ---------- 21 Plumbob: lowers on a climbable thread from its ceiling anchor
function buildPlumbob(kit) {
  const r = makeRig(kit, 0.9), I = r.inner; const body = at3(sc(ball(kit, 0.42, 0x3a3f5a), 1, 1.05, 1), 0, 0.45, 0); I.add(body);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU, sx = Math.cos(a), sz = Math.sin(a); I.add(at3(cylC(kit, 0.03, 0.02, 0.5, 0x2b2b3a, 5), sx * 0.45, 0.25, sz * 0.45, sz * 0.9, 0, -sx * 0.9)); }
  const eyes = at3(bigEyes(kit, 0.09, 0.13, { pupil: 0xff3355 }), 0, 0.5, 0.38); I.add(eyes); I.add(at3(torusC(kit, 0.1, 0.03, 0xffd23f, undefined, 12), 0, 0.92, 0, Math.PI / 2, 0, 0));
  const thread = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1, 5).translate(0, 0.5, 0), kit.mat(0xe8e8f0)); thread.position.y = 0.92; I.add(thread);
  Object.assign(r, { body, eyes, thread }); return r.root;
}
class Plumbob extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.44, height: 0.9 }); const pp = this.props; this.drop = Math.max(0.5, eNum(pp.drop, 4)); this.hang = Math.max(0, eNum(pp.hang, 1)); this.rest = Math.max(0, eNum(pp.rest, 1)); this.anchorY = this.home.y + this.drop + 1.2; this.stompable = false; }
  cycleLen() { return Math.max(this.period(1 + this.hang + 2 + this.rest), 3.05); }
  clockStep(T, dt) {
    const c = cwMod(T, this._cycleLen), d1 = 1, d2 = d1 + this.hang, d3 = d2 + 2; let ext;
    if (c < d1) ext = sm(c / d1); else if (c < d2) ext = 1; else if (c < d3) ext = 1 - (c - d2) / 2; else ext = 0;
    this.anchorY=this.home.y+this.drop+1.2; this.ext = ext; const y = this.anchorY - 0.95 - ext * this.drop; this.place(this.home.x, y, this.home.z, this.homeYaw, dt, { turnRate: Infinity, air: true });
    this.telegraph(c > this._cycleLen - this.warnT ? (c - (this._cycleLen - this.warnT)) / Math.max(1e-3, this.warnT) : 0);
    const d = this.colliderDescs?.[0]; if (d) { const len = Math.max(0.3, this.anchorY - (y + 0.92)); d.h = len; d.offset[1] = 0.92 / this.sc; this.ctx.world?._refreshOwner?.(this); const h = this.colliders?.[0]; if (h) h.enabled = len > 1.2; }
  }
  onStomp() { this.hurtPlayer(1); }
  animate() { const r = this.rig; r.thread.scale.y = Math.max(0.05, this.anchorY - (this.pos.y + 0.92)) / this.sc; this.eyeAnim(r.eyes); }
}
// ---------- 22 Wallcreep: flat beetle sliding up and down a wall face
function buildWallcreep(kit) {
  const r = makeRig(kit, 0.6), I = r.inner; const sh = at3(sc(ball(kit, 0.38, 0x8a4fff), 1.1, 1, 0.45), 0, 0.3, 0); I.add(sh);
  for (let i = 0; i < 5; i++) I.add(at3(coneC(kit, 0.06, 0.2, 0xf4f6fa, 6), -0.24 + i * 0.12, 0.3 + Math.sin(i) * 0.1, 0.17, Math.PI / 2, 0, 0));
  const eyes = at3(bigEyes(kit, 0.07, 0.1), 0, 0.52, 0.12); I.add(eyes); const legs = []; for (let i = 0; i < 6; i++) { const l = at3(cylC(kit, 0.025, 0.02, 0.22, 0x2b2b3a, 5), (i % 2 ? 1 : -1) * 0.38, 0.12 + Math.floor(i / 2) * 0.18, 0, 0, 0, (i % 2 ? -1 : 1) * 1.2); I.add(l); legs.push(l); }
  Object.assign(r, { eyes, legs }); return r.root;
}
class Wallcreep extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.36, height: 0.6 }); const pp = this.props; this.range = Math.max(0.5, eNum(pp.range, 5)); this.speed = Math.max(0.2, eNum(pp.speed, 2)); this.pause = 0.4; this.horiz = pp.axis === 'horizontal'; this.stompable = false; }
  cycleLen() { return 2 * (this.range / this.speed + this.pause); }
  clockStep(T, dt) {
    const c = cwMod(T, this._cycleLen), m = this.range / this.speed; let u;
    if (c < m) u = c / m; else if (c < m + this.pause) u = 1; else if (c < 2 * m + this.pause) u = 1 - (c - m - this.pause) / m; else u = 0;
    const d = u * this.range; if (this.horiz) { const [dx, dz] = LOC(this.homeYaw, d, 0); this.place(this.home.x + dx, this.home.y, this.home.z + dz, this.homeYaw, dt, { turnRate: Infinity, air: true }); } else this.place(this.home.x, this.home.y + d, this.home.z, this.homeYaw, dt, { turnRate: Infinity, air: true });
    const wait = (c >= m && c < m + this.pause) || c >= 2 * m + this.pause; this.telegraph(wait ? 0.5 : 0); this.moving = !wait;
  }
  onStomp(player, ctx) { const p = this.ctx.player; if (p && p.pos.y > this.pos.y + 0.5) return super.onStomp(player, ctx); this.hurtPlayer(1); }
  animate() { const r = this.rig; r.legs.forEach((l, i) => { l.rotation.x = this.moving ? Math.sin(this.t * 20 + i * 2) * 0.5 : 0; }); this.rig.spin.rotation.z = this.horiz ? Math.PI / 2 : 0; this.eyeAnim(r.eyes); }
}
// ---------- 23 Stalacto: ceiling bat that drops when you pass beneath (reactive, deterministic)
function buildStalacto(kit) {
  const r = makeRig(kit, 0.9), I = r.inner; const body = at3(new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.9, 7), kit.mat(0x8c8a9a, { flat: true })), 0, 0.45, 0, Math.PI, 0, 0); I.add(body);
  const wings = []; for (const sx of [-1, 1]) { const w = at3(sc(coneC(kit, 0.3, 0.6, 0x5a5870, 3), 1, 1, 0.2), sx * 0.45, 0.7, 0, 0, 0, sx * 1.2); I.add(w); wings.push(w); }
  const eyes = at3(bigEyes(kit, 0.08, 0.11, { angry: true }), 0, 0.55, 0.3); I.add(eyes); I.add(Mdl.dizzyStars(kit, 1.1)); I.add(alertMark(kit, 1.2));
  Object.assign(r, { body, wings, eyes }); r.dizzy = I.getObjectByName('dizzy'); r.alert = I.getObjectByName('alert'); return r.root;
}
class Stalacto extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.42, height: 0.9 }); const pp = this.props; this.range = Math.max(0, eNum(pp.range, 4)); this.speed = Math.max(0.2, eNum(pp.speed, 1.5)); this.sense = Math.max(0.2, eNum(pp.sense, 0.7)); this.stun = Math.max(0.2, eNum(pp.stun, 1.5)); this.seq = null; this.stompable = false; }
  init() { this.ceilY = this.home.y; this.floor = this.groundY(this.home.x, this.home.z, this.home.y - 0.5, 0.2, 40) ?? this.home.y - 6; }
  cycleLen() { return Math.max(0.1, 2 * this.range / this.speed); }
  paceAt(T) { if (this.range <= 0) return 0; const m = cwMod(this.speed * T, 2 * this.range); return (m <= this.range ? m : 2 * this.range - m) - this.range / 2; }
  clockStep(T, dt) {
    const s = this.seq;
    if (!s) {
      const u = this.paceAt(T), [dx, dz] = LOC(this.homeYaw, 0, u), x = this.home.x + dx, z = this.home.z + dz; this.place(x, this.ceilY, z, this.homeYaw, dt, { turnRate: 10, air: true });
      const p = this.ctx.player; this.stompable = false; this.rig.spin.rotation.z = Math.PI;
      if (p?.pos && !p.dead && Math.hypot(p.pos.x - x, p.pos.z - z) < this.sense + 0.2 && p.pos.y < this.ceilY && p.pos.y > this.floor - 1) { this.seq = { t: 0, x, z, floor: this.groundY(x, z, this.ceilY - 0.5, 0.2, 40) ?? this.floor }; this.clock.stop(); this.showAlert(0.4); this.sfx('blip', { pitch: 1.6 }); }
      return;
    }
    s.t += dt; const fallT = (this.ceilY - s.floor) / 18; let y, ph;
    if (s.t < 0.4) { y = this.ceilY; ph = 'warn'; } else if (s.t < 0.4 + fallT) { y = this.ceilY - 18 * (s.t - 0.4); ph = 'fall'; } else if (s.t < 0.4 + fallT + this.stun) { y = s.floor; ph = 'stun'; } else { y = Math.min(this.ceilY, s.floor + 3 * (s.t - 0.4 - fallT - this.stun)); ph = 'up'; }
    if (ph === 'stun' && this._ph === 'fall') { this.sfx('pound', { pitch: 1.4 }); this.fx('dust', this.pos, { count: 8 }); }
    this._ph = ph; this.stompable = ph === 'stun'; this.rig.dizzy.visible = ph === 'stun'; this.rig.spin.rotation.z = ph === 'stun' ? 0 : Math.PI; this.telegraph(ph === 'warn' ? s.t / 0.4 : 0);
    this.place(s.x, y, s.z, this.yaw, dt, { turnRate: Infinity, air: ph !== 'stun' });
    if (ph === 'fall' || (ph === 'stun' && s.t < 0.5 + fallT)) { const p = this.ctx.player; if (p?.pos && !p.dead && Math.hypot(p.pos.x - s.x, p.pos.z - s.z) < 0.75 && p.pos.y < y + 0.2 && p.pos.y > y - 2.2 && !(this._crT > this.t)) { this._crT = this.t + 0.8; this.crushHero(this.pos.clone().setY(y + 1)); } } // p1_function: it drops ON you
    if (ph === 'up' && y >= this.ceilY) { this.seq = null; this.clock.start(); }
  }
  onStomp(player, ctx) { if (this.stompable) return super.onStomp(player, ctx); this.hurtPlayer(1); }
  animate() { const r = this.rig; r.wings.forEach((w, i) => { w.rotation.z = (i ? -1 : 1) * (this._ph === 'up' ? 1.2 + Math.sin(this.t * 30) * 0.5 : 1.2); }); this.eyeAnim(r.eyes); }
}
// ---------- 24 Railbug: follows a route / path track (saddle = living platform)
function buildRailbug(kit, part) {
  const r = makeRig(kit, 0.7), I = r.inner; const shell = at3(sc(ball(kit, 0.42, 0xff8a3d), 1, 0.7, 1.2), 0, 0.38, 0); I.add(shell);
  const wheels = []; for (const sx of [-1, 1]) for (const sz of [-0.3, 0.3]) { const w = at3(torusC(kit, 0.11, 0.045, 0x2b2b3a, undefined, 14), sx * 0.36, 0.12, sz, 0, Math.PI / 2, 0); I.add(w); wheels.push(w); }
  const eyes = at3(bigEyes(kit, 0.08, 0.12), 0, 0.5, 0.45); I.add(eyes);
  if (part?.props?.saddle) { I.add(at3(kit.box(1.1, 0.12, 1.3, COL.wood), 0, 0.66, 0)); I.add(at3(kit.box(1.14, 0.04, 1.34, COL.yellow), 0, 0.78, 0)); }
  else for (let i = 0; i < 4; i++) I.add(at3(coneC(kit, 0.07, 0.24, 0xf4f6fa, 6), 0, 0.7, -0.3 + i * 0.2));
  Object.assign(r, { eyes, wheels }); return r.root;
}
class Railbug extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.42, height: 0.75 }); const pp = this.props; this.speed = Math.max(0.2, eNum(pp.speed, 3)); this.mode = ['loop', 'pingpong', 'once'].includes(pp.mode) ? pp.mode : 'loop'; this.saddle = !!pp.saddle; if (this.saddle) { this.noContact = true; this.stompable = false; this.contactDamage = 0; } else this.stompable = false; }
  init() { this.path = routePath(this.ctx, { props: { ...this.props, shape: this.props.track ? 'track' : (this.props.shape || 'loop') } }, this.home, this.homeYaw); this.L = Math.max(0.01, this.path.length); }
  cycleLen() { return (this.path?.closed || this.mode === 'loop' ? 1 : 2) * this.L / this.speed; }
  clockStep(T, dt) {
    const u = this.speed * T; let s, dir = 1;
    if (this.mode === 'once') s = clamp(u, 0, this.L); else if (this.path.closed || this.mode === 'loop') s = cwMod(u, this.L); else { const m = cwMod(u, 2 * this.L); s = m <= this.L ? m : 2 * this.L - m; dir = m <= this.L ? 1 : -1; }
    const p = this.path.at(s, _cv), t = this.path.tangentAt(s, _cv2); this.place(p.x, p.y, p.z, Math.hypot(t.x, t.z) > 1e-3 ? yawOf(t.x * dir, t.z * dir) : this.yaw, dt, { turnRate: 14, air: true });
  }
  onStomp(player, ctx) { if (this.saddle) return; this.hurtPlayer(1); }
  animate(dt) { this.rig.wheels.forEach((w) => { w.rotation.x += dt * this.speed * 6; }); this.eyeAnim(this.rig.eyes); }
}
// ---------- 25 Peekaboo: accordion snake punching out of a wall pipe
function buildPeekaboo(kit) {
  const g = new THREE.Group(); const mb = new MB(); mb.cyl(0.55, 0.55, 0.3, 0, 0.6, 0.15, COL.steelDark, 18, Math.PI / 2, 0, 0); mb.cyl(0.42, 0.42, 0.32, 0, 0.6, 0.16, COL.ink, 16, Math.PI / 2, 0, 0); mb.build(kit, g);
  const r = makeRig(kit, 1.2); g.add(r.root); r.root.userData.rig = r; g.userData.rig = r;
  const body = new THREE.Group(); r.inner.add(body); const segs = []; for (let i = 0; i < 8; i++) { const s = at3(cylC(kit, 0.3, 0.3, 0.32, i % 2 ? 0x52d06a : 0x2e9e4e, 14), 0, 0.6, 0, Math.PI / 2, 0, 0); body.add(s); segs.push(s); }
  const head = new THREE.Group(); body.add(head); head.add(at3(sc(ball(kit, 0.38, 0x52d06a), 1, 0.9, 1.1), 0, 0.6, 0)); head.add(at3(bigEyes(kit, 0.09, 0.14, { angry: true }), 0, 0.78, 0.3)); head.add(at3(kit.box(0.4, 0.06, 0.1, COL.red), 0, 0.5, 0.4));
  Object.assign(r, { body, segs, head }); return g;
}
class Peekaboo extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.4, height: 1.2 }); const pp = this.props; this.reach = Math.max(0.5, eNum(pp.reach, 2.5)); this.hold = Math.max(0, eNum(pp.hold, 0.8)); this.rest = Math.max(0, eNum(pp.rest, 1.5)); this.flat = pp.flatBack !== false; this.noContact = true; this.stompable = false; this.ext = 0; }
  cycleLen() { return this.period(0.25 + this.hold + 0.5 + this.rest); }
  clockStep(T, dt) {
    const c = cwMod(T, this._cycleLen), t1 = 0.25, t2 = t1 + this.hold, t3 = t2 + 0.5; let e;
    if (c < t1) e = sm(c / t1); else if (c < t2) e = 1; else if (c < t3) e = 1 - sm((c - t2) / 0.5); else e = 0;
    this.ext = e * this.reach; this.place(this.home.x, this.home.y, this.home.z, this.homeYaw, dt, { turnRate: Infinity, air: true });
    this.telegraph(c > this._cycleLen - this.warnT ? (c - (this._cycleLen - this.warnT)) / Math.max(1e-3, this.warnT) : 0);
    const d = this.colliderDescs?.[0]; if (d) { d.offset[2] = (this.ext - this.reach / 2 - 0.35) / this.sc; const h = this.colliders?.[0]; if (h) h.enabled = this.flat && this.ext > 0.4; }
    if (this.ext > 0.2) { const [hx, hz] = LOC(this.homeYaw, 0, this.ext + 0.1); if (heroDist(this.ctx, this.home.x + hx, this.home.y + 0.6 * this.sc, this.home.z + hz) < 0.35 * this.sc) this.hurtPlayer(1, 1, _cv.set(this.home.x, this.home.y, this.home.z)); }
  }
  animate() { const r = this.rig; const e = this.ext / this.sc; r.segs.forEach((s, i) => { s.position.z = e * (i / 8) - 0.2; s.visible = e > 0.05; }); r.head.position.z = e; r.head.visible = e > 0.05; }
}
// ---------- 26 On-Off Imp: solid (harmful) / ghost (passable) on a timer; can walk a route
function buildImp(kit) {
  const r = makeRig(kit, 1.0), I = r.inner; const body = at3(sc(ball(kit, 0.4, 0xb06bff, { transparent: true, opacity: 0.95 }), 1, 1.15, 0.9), 0, 0.48, 0); I.add(body);
  const eyes = at3(bigEyes(kit, 0.09, 0.13), 0, 0.62, 0.32); I.add(eyes); for (const sx of [-1, 1]) I.add(at3(coneC(kit, 0.08, 0.25, 0x8a3cff, 6), sx * 0.22, 0.95, 0, 0, 0, -sx * 0.3));
  const sw = new THREE.Group(); sw.position.set(0.42, 0.5, 0.15); sw.add(at3(kit.box(0.2, 0.3, 0.1, COL.dark), 0, 0, 0)); const lever = at3(kit.box(0.05, 0.2, 0.05, COL.red), 0, 0.15, 0); sw.add(lever); I.add(sw);
  Object.assign(r, { body, eyes, lever }); return r.root;
}
class OnOffImp extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.42, height: 1.0 }); const pp = this.props; this.on = Math.max(0.2, eNum(pp.on, 2)); this.off = Math.max(0.2, eNum(pp.off, 2)); this.unkillable = true; this.stompable = false; this.speed = Math.max(0, eNum(pp.speed, 0)); this.solid = true; }
  init() { if (this.speed > 0) { this.path = routePath(this.ctx, this.part, this.home, this.homeYaw); this.L = Math.max(0.01, this.path.length); } }
  cycleLen() { return this.period(this.on + this.off); }
  clockStep(T, dt) {
    const c = cwMod(T, this._cycleLen), k = this._cycleLen / (this.on + this.off), on = c < this.on * k; this.solid = on;
    const toChange = on ? this.on * k - c : this._cycleLen - c; this.flick = toChange < 0.5 ? Math.sin(toChange * 60) > 0 : false;
    this.noContact = !on; let x = this.home.x, y = this.home.y, z = this.home.z, yaw = this.homeYaw;
    if (this.path) { const m = cwMod(this.speed * T, (this.path.closed ? 1 : 2) * this.L), s = this.path.closed ? m : (m <= this.L ? m : 2 * this.L - m); const p = this.path.at(s, _cv); x = p.x; y = p.y; z = p.z; }
    this.place(x, y, z, yaw, dt, { turnRate: 10, air: true });
  }
  onStomp() { if (this.solid) this.hurtPlayer(1); }
  onTouch() { if (this.solid) this.hurtPlayer(1); }
  animate() { const r = this.rig; const op = this.solid ? (this.flick ? 0.45 : 0.95) : (this.flick ? 0.7 : 0.22); r.body.material.opacity = op; r.body.material.transparent = true; r.lever.rotation.z = this.solid ? 0.6 : -0.6; r.eyes.visible = this.solid || this.flick; }
}
// ---------- 27 Flipshell: turtle that rolls over: spikes up / smooth up (ridable)
function buildFlipshell(kit) {
  const r = makeRig(kit, 0.8), I = r.inner; const roll = new THREE.Group(); roll.position.y = 0.4; I.add(roll);
  roll.add(at3(sc(ball(kit, 0.55, 0x3fb37a), 1, 0.45, 1.1), 0, 0.08, 0)); roll.add(at3(sc(ball(kit, 0.5, 0xffe08a), 1, 0.25, 1.05), 0, -0.12, 0));
  for (let i = 0; i < 7; i++) { const a = i * 2.4, rr = 0.15 + (i % 3) * 0.13; roll.add(at3(coneC(kit, 0.08, 0.28, 0xf4f6fa, 6), Math.cos(a) * rr, 0.3, Math.sin(a) * rr)); }
  const head = at3(ball(kit, 0.2, 0x5ed18a), 0, 0.32, 0.58); I.add(head); const eyes = at3(bigEyes(kit, 0.07, 0.09), 0, 0.42, 0.72); I.add(eyes); const key = keyW(kit); key.position.set(0, 0.45, -0.6); I.add(key);
  Object.assign(r, { roll, head, eyes, key }); return r.root;
}
class Flipshell extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.55, height: 0.8 }); const pp = this.props; this.range = Math.max(0.5, eNum(pp.range, 5)); this.speed = Math.max(0.2, eNum(pp.speed, 1.5)); this.flip = Math.max(0.5, eNum(pp.flip, 2)); this.startSmooth = pp.startUp !== 'spike'; this.stompable = false; }
  cycleLen() { return 2 * this.range / this.speed; }
  clockStep(T, dt) {
    const m = cwMod(this.speed * T, 2 * this.range), d = m <= this.range ? m : 2 * this.range - m, dir = m <= this.range ? 1 : -1;
    const [dx, dz] = LOC(this.homeYaw, 0, d), x = this.home.x + dx, z = this.home.z + dz, y = this.groundY(x, z, this.pos.y) ?? this.home.y;
    this.place(x, y, z, dir > 0 ? this.homeYaw : this.homeYaw + Math.PI, dt, { turnRate: 10 });
    const P = this.props.sync === 'beat' ? this.period(this.flip) : this.flip, k = Math.floor(T / P), f = cwMod(T, P);
    const smooth = (k % 2 === 0) === this.startSmooth; this.rollA = (smooth ? 0 : Math.PI) + (f > P - 0.3 ? sm((f - (P - 0.3)) / 0.3) * Math.PI : 0); this.smoothUp = smooth && f < P - 0.3;
    this.telegraph(f > P - 0.3 - this.warnT && f < P - 0.3 ? 0.6 : 0);
    const h = this.colliders?.[0]; if (h) h.enabled = this.smoothUp;
  }
  onStomp() { if (this.smoothUp) return; this.hurtPlayer(1); }
  onTouch() { const p = this.ctx.player; if (this.smoothUp && p && p.pos.y > this.pos.y + this.body.height * 0.6) return; this.hurtPlayer(1); }
  animate(dt) { const r = this.rig; r.roll.rotation.z = this.rollA || 0; r.key.rotation.z += dt * 4; this.eyeAnim(r.eyes); }
}
// ---------- 28 Swellfish: inflating puffer (bouncy small, harmful big)
function buildSwellfish(kit) {
  const r = makeRig(kit, 1.0), I = r.inner; const body = new THREE.Group(); body.position.y = 0.5; I.add(body);
  body.add(ball(kit, 0.5, 0xffc94d)); body.add(at3(sc(ball(kit, 0.42, 0xfff1c4), 1, 0.8, 1), 0, -0.12, 0.08)); for (let i = 0; i < 16; i++) { const a = i * 2.39996, y = 1 - (i + 0.5) / 8, rr = Math.sqrt(Math.max(0, 1 - y * y)); const c = coneC(kit, 0.06, 0.2, 0xf4f6fa, 5); c.position.set(Math.cos(a) * rr * 0.5, y * 0.5, Math.sin(a) * rr * 0.5); c.lookAt(c.position.clone().multiplyScalar(2)); c.rotateX(Math.PI / 2); body.add(c); }
  body.add(at3(bigEyes(kit, 0.1, 0.16), 0, 0.12, 0.42)); body.add(at3(torusC(kit, 0.06, 0.02, 0xd05040, undefined, 10), 0, -0.12, 0.48));
  Object.assign(r, { body }); return r.root;
}
class Swellfish extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.5, height: 1.0, bounce: 3 }); const pp = this.props; this.big = Math.max(0.6, eNum(pp.big, 1.6)); this.small = Math.max(0.2, eNum(pp.small, 2)); this.hold = Math.max(0, eNum(pp.hold, 1)); this.R = 0.5; this.unkillable = true; this.r0 = this.body.radius; this.h0 = this.body.height; }
  cycleLen() { return this.period(this.small + 0.3 + this.hold + 0.5); }
  clockStep(T, dt) {
    const c = cwMod(T, this._cycleLen), a = this.small, b = a + 0.3, d = b + this.hold; let R;
    if (c < a) R = 0.5; else if (c < b) R = 0.5 + (this.big - 0.5) * sm((c - a) / 0.3); else if (c < d) R = this.big; else R = this.big - (this.big - 0.5) * sm((c - d) / 0.5);
    this.R = R; const k = R / 0.5; this.body.radius = this.r0 * k; this.body.height = this.h0 * k;
    this.place(this.home.x, this.home.y - (k - 1) * 0.5 * this.sc, this.home.z, this.homeYaw, dt, { turnRate: Infinity, air: true });
    this.telegraph(c > a - this.warnT && c < a ? (c - (a - this.warnT)) / Math.max(1e-3, this.warnT) : 0);
  }
  onStomp() { if (this.R < 0.8) return this.springStomp(this.bounceH); this.hurtPlayer(1); }
  onTouch() { if (this.R >= 0.8) this.hurtPlayer(1); }
  animate() { this.rig.body.scale.setScalar(this.R / 0.5); this.rig.body.position.y = 0.5 * this.R / 0.5; }
}
// ---------- 29 Huffkin: kettle idol breathing a jet (fire / frost hurt, wind / water push)
const JET_COL = { fire: 0xff6a1a, frost: 0x9fe8ff, wind: 0xe8f6ff, water: 0x4fb4ff };
function buildHuffkin(kit, part) {
  const el = part?.props?.element || 'fire', g = new THREE.Group(), mb = new MB();
  mb.cyl(0.55, 0.65, 0.9, 0, 0.45, 0, 0x8a7a6a, 16); mb.cyl(0.3, 0.45, 0.4, 0, 1.1, 0, 0x8a7a6a, 14); mb.ball(0.14, 0, 1.38, 0, COL.gold, 10); mb.cyl(0.14, 0.2, 0.5, 0, 0.6, 0.6, 0x6e6052, 10, Math.PI / 2, 0, 0); mb.torus(0.4, 0.05, 0.55, 0.75, 0, 0x6e6052, 0, Math.PI / 2, 0, 12, undefined, Math.PI);
  for (const sx of [-1, 1]) { mb.box(0.14, 0.06, 0.05, sx * 0.2, 0.95, 0.56, COL.ink, 0, 0, sx * 0.3); mb.ball(0.07, sx * 0.2, 0.85, 0.55, COL.white, 8); }
  mb.build(kit, g); const r = makeRig(kit, 1.4); g.add(r.root); g.userData.rig = r;
  const jet = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1, 10, 1, true).rotateX(-Math.PI / 2).translate(0, 0, 0.5), kit.mat(JET_COL[el] || 0xff6a1a, { emissive: el === 'fire' ? 0xff4a00 : 0x000000, emissiveIntensity: 1.4, transparent: true, opacity: el === 'wind' ? 0.3 : 0.75, side: THREE.DoubleSide, depthWrite: false }));
  jet.position.set(0, 0.6, 0.85); jet.visible = false; jet.castShadow = false; r.inner.add(jet); r.jet = jet;
  const glowB = ball(kit, 0.12, JET_COL[el] || 0xff6a1a, { emissive: JET_COL[el] || 0xff6a1a, emissiveIntensity: 0 }, 8); glowB.position.set(0, 0.6, 0.86); r.inner.add(glowB); r.glowB = glowB;
  return g;
}
class Huffkin extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.6, height: 1.4 }); const pp = this.props; this.L = Math.max(0.5, eNum(pp.length, 4)); this.on = Math.max(0.1, eNum(pp.on, 1.5)); this.off = Math.max(0.1, eNum(pp.off, 1.5)); this.turn = eNum(pp.turn, 0) * DEG; this.sweep = eNum(pp.sweep, 0) * DEG; this.el = ['fire', 'frost', 'wind', 'water'].includes(pp.element) ? pp.element : 'fire'; this.unkillable = true; this.stompable = false; this.contactDamage = 0; this.noContact = true; }
  cycleLen() { return this.period(this.on + this.off); }
  clockStep(T, dt) {
    const P = this._cycleLen, c = cwMod(T, P), k = Math.floor(T / P), sh = P / (this.on + this.off), onT = this.on * sh; const firing = c < onT;
    const yaw = this.homeYaw + (this.sweep ? this.sweep * T : this.turn * k); this.place(this.home.x, this.home.y, this.home.z, yaw, dt, { turnRate: Infinity });
    this.firing = firing; this.glowW = !firing && c > P - 0.5 ? (c - (P - 0.5)) / 0.5 : 0; this.telegraph(this.glowW);
    if (firing) {
      const fx = Math.sin(yaw), fz = Math.cos(yaw), y = this.pos.y + 0.6 * this.sc, x0 = this.pos.x + fx * 0.85 * this.sc, z0 = this.pos.z + fz * 0.85 * this.sc;
      const p = this.ctx.player, length = this.L * this.sc;
      const start = _cv.set(x0, y, z0), end = _cv2.set(x0 + fx * length, y, z0 + fz * length);
      if (shaftContact(this.ctx, p, start, end, 0.1 * this.sc, 0.45 * this.sc)) {
        if (this.el === 'wind' || this.el === 'water') {
          // addExternalVelocity consumes metres per second, independent of dt.
          if (!p.mounted) p.addExternalVelocity?.({ x: fx * 1.2, y: 0, z: fz * 1.2 });
        } else this.hurtPlayer(1, 1, start);
      }
    }
  }
  animate() { const r = this.rig; r.jet.visible = !!this.firing; if (this.firing) { r.jet.scale.set(1 + Math.sin(this.t * 40) * 0.08, 1 + Math.sin(this.t * 33) * 0.08, this.L); } if (r.glowB.material.emissiveIntensity !== undefined) r.glowB.material.emissiveIntensity = (this.glowW || 0) * 2 + (this.firing ? 1.5 : 0); }
}
// ---------- 30 Metrognome: one program action per beat (F step, L/R turn, J hop, W wait, A spike burst)
function buildGnome(kit) {
  const r = makeRig(kit, 1.1), I = r.inner; I.add(at3(sc(ball(kit, 0.36, 0x4d8dff), 1, 1.1, 1), 0, 0.38, 0)); I.add(at3(ball(kit, 0.26, 0xffd9b8), 0, 0.8, 0.02));
  I.add(at3(sc(ball(kit, 0.2, 0xffffff), 1.2, 0.8, 0.8), 0, 0.66, 0.16)); const eyes = at3(bigEyes(kit, 0.06, 0.09), 0, 0.86, 0.22); I.add(eyes);
  const hat = new THREE.Group(); hat.position.y = 1.02; hat.add(at3(coneC(kit, 0.26, 0.5, COL.red, 12), 0, 0.2, 0)); const pend = new THREE.Group(); pend.position.y = 0.42; pend.add(at3(cylC(kit, 0.015, 0.015, 0.35, COL.gold, 5), 0, -0.17, 0)); pend.add(at3(ball(kit, 0.06, COL.gold, undefined, 8), 0, -0.36, 0)); hat.add(pend); I.add(hat);
  const spikes = new THREE.Group(); for (let i = 0; i < 5; i++) spikes.add(at3(coneC(kit, 0.12, 0.6, 0xf4f6fa, 6), -0.4 + i * 0.2, 0.3, 0)); spikes.visible = false; spikes.position.z = 1; r.root.add(spikes);
  Object.assign(r, { eyes, pend, spikes }); return r.root;
}
class Metrognome extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.38, height: 1.1 }); const pp = this.props; this.cell = Math.max(0.25, eNum(pp.cell, 1)); this.stepTime = Math.max(0.15, eNum(pp.stepTime, 0.6)); this.program = String(pp.program ?? 'FFJFWRR').toUpperCase().replace(/[^FLRJWAB]/g, '') || 'W'; this._gy = new Map(); }
  init() {
    const dirs = [[0, 1], [1, 0], [0, -1], [-1, 0]]; let x = 0, z = 0, h = 0; const keys = [];
    const run = () => { for (const ch of this.program) { const k = { x0: x, z0: z, h0: h, act: ch }; if (ch === 'L') h = (h + 1) % 4; else if (ch === 'R') h = (h + 3) % 4; else if (ch === 'F' || ch === 'J') { x += dirs[h][0]; z += dirs[h][1]; } else if (ch === 'B') { x -= dirs[h][0]; z -= dirs[h][1]; } k.x1 = x; k.z1 = z; k.h1 = h; keys.push(k); } };
    let closed = false; for (let rep = 0; rep < 4; rep++) { run(); if (!x && !z && !h) { closed = true; break; } }
    if (!closed) { keys.length = 0; x = z = h = 0; run(); keys.push(...keys.slice().reverse().map((k) => ({ x0: k.x1, z0: k.z1, x1: k.x0, z1: k.z0, h0: (k.h1 + 2) % 4, h1: (k.h0 + 2) % 4, act: k.act === 'L' ? 'R' : k.act === 'R' ? 'L' : k.act }))); }
    this.keys = keys;
  }
  cycleLen() { return this.keys.length * (this.props.sync === 'beat' ? 60 / levelBpm(this.ctx) : this.stepTime); }
  cellY(cx, cz) { const key = cx + ',' + cz; let y = this._gy.get(key); if (y !== undefined) return y; const [dx, dz] = LOC(this.homeYaw, cx * this.cell, cz * this.cell); y = this.groundY(this.home.x + dx, this.home.z + dz, this.home.y + 1.2, 0.2, 3) ?? this.home.y; this._gy.set(key, y); return y; }
  clockStep(T, dt) {
    const st = this._cycleLen / this.keys.length, i = Math.floor(cwMod(T, this._cycleLen) / st), f = cwMod(T, st) / st, k = this.keys[i];
    const u = k.act === 'W' || k.act === 'A' || k.act === 'L' || k.act === 'R' ? 0 : sm(Math.min(1, f * 1.6));
    const cx = k.x0 + (k.x1 - k.x0) * u, cz = k.z0 + (k.z1 - k.z0) * u, y0 = this.cellY(k.x0, k.z0), y1 = this.cellY(k.x1, k.z1);
    const [dx, dz] = LOC(this.homeYaw, cx * this.cell, cz * this.cell); const hop = k.act === 'J' ? 1.1 * 4 * u * (1 - u) : 0;
    const headA = (h) => this.homeYaw + (h === 1 ? Math.PI / 2 : h === 2 ? Math.PI : h === 3 ? -Math.PI / 2 : 0);
    const ya = k.h0 === k.h1 ? headA(k.h0) : headA(k.h0) + ((k.h1 - k.h0 + 4) % 4 === 1 ? 1 : -1) * (Math.PI / 2) * sm(f * 1.6);
    this.place(this.home.x + dx, y0 + (y1 - y0) * u + hop, this.home.z + dz, ya, dt, { turnRate: Infinity, air: hop > 0.05 });
    this.attacking = k.act === 'A' && f < 0.5; const r = this.rig; r.spikes.visible = this.attacking;
    if (this.attacking) { const [ax, az] = LOC(ya, 0, this.cell); r.spikes.position.set(this.pos.x + ax, this.pos.y, this.pos.z + az); r.spikes.rotation.y = ya; r.spikes.scale.y = sm(f * 4); if (heroDist(this.ctx, this.pos.x + ax, this.pos.y + 0.3, this.pos.z + az) < this.cell * 0.45) this.hurtPlayer(1); }
    this.telegraph(f > 0.75 && this.keys[(i + 1) % this.keys.length].act === 'A' ? 0.8 : 0); this.pendA = Math.sin(f * Math.PI * 2) * 0.6;
  }
  animate() { const r = this.rig; r.pend.rotation.z = this.pendA || 0; this.eyeAnim(r.eyes); if (r.spikes.parent !== (this.ctx.root || this.ctx.scene) && r.spikes.parent === r.root) { r.root.remove(r.spikes); this.addFx(r.spikes); } }
}
// ---------- shared jump counter (Hopsync, Mirrormite, jump blocks, flip jumpers): counts take-offs by jumping, once per step
const JUMP_STATES = new Set(['jump', 'jump2', 'jump3', 'airjump', 'backflip', 'sideflip', 'longjump', 'walljump', 'poundjump']);
export function jumpCount(ctx) {
  let J = ctx.__chJumps; if (!J) J = ctx.__chJumps = { n: 0, last: null, t: -1, frame: -1 };
  const t = ctx.time ?? 0; if (t === J.t) return J.n; J.t = t;
  const p = ctx.player, s = p?.state; if (s !== J.last) { if (JUMP_STATES.has(s) && !(J.last && JUMP_STATES.has(J.last) && s === J.last)) J.n++; J.last = s; }
  return J.n;
}
// ---------- 31 Lighthouse Eye: rotating beam cone; standing in it (not in shadow) longer than grace triggers the effect
function buildLighthouse(kit, part) {
  const g = new THREE.Group(), mb = new MB(); mb.cyl(0.5, 0.6, 0.3, 0, 0.15, 0, COL.steelDark, 16); mb.cyl(0.12, 0.16, 1.7, 0, 1.15, 0, 0xc8ccd8, 10); mb.cyl(0.42, 0.3, 0.2, 0, 2.0, 0, COL.steelDark, 14); mb.build(kit, g);
  const r = makeRig(kit, 2.6); g.add(r.root); g.userData.rig = r; const head = new THREE.Group(); head.position.y = 2.45; r.inner.add(head);
  head.add(ball(kit, 0.42, 0xffffff)); head.add(at3(sc(ball(kit, 0.24, 0x3a7bff), 1, 1, 0.5), 0, 0, 0.32)); head.add(at3(sc(ball(kit, 0.12, 0x111111), 1, 1, 0.5), 0, 0, 0.42)); head.add(at3(torusC(kit, 0.44, 0.05, COL.gold, undefined, 20), 0, 0, 0, 0, 0, 0));
  const len = clamp(num(part, 'length', 8), 1, 40), wdt = clamp(num(part, 'width', 30), 5, 120) * DEG;
  const beam = new THREE.Mesh(new THREE.ConeGeometry(Math.tan(wdt / 2), 1, 20, 1, true).translate(0, -0.5, 0).rotateX(Math.PI / 2).scale(1, 0.35, 1), kit.mat(0xfff3a0, { emissive: 0xfff3a0, emissiveIntensity: 0.6, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false }));
  beam.rotation.x = Math.PI; beam.position.z = 0.4; beam.scale.setScalar(len); beam.castShadow = false; beam.receiveShadow = false; head.add(beam);
  Object.assign(r, { head, beam }); return g;
}
class LighthouseEye extends Clockwork {
  constructor(part, ctx) {
    super(part, ctx, { radius: 0.5, height: 2.9 }); const pp = this.props; this.rate = eNum(pp.rate, 45) * DEG; this.arc = clamp(eNum(pp.arc, 0), 0, 360) * DEG; this.halfW = clamp(eNum(pp.width, 30), 5, 120) * DEG / 2; this.L = clamp(eNum(pp.length, 8), 1, 40);
    this.effect = ['hurt', 'checkpoint', 'signal', 'wake'].includes(pp.effect) ? pp.effect : 'hurt'; this.channel = pp.channel || ''; this.grace = Math.max(0, eNum(pp.grace, 0.3)); this.inBeam = 0; this.cool = 0; this.unkillable = true; this.stompable = false; this.noContact = true;
  }
  cycleLen() { return this.arc > 0 ? 2 * this.arc / Math.max(1e-3, Math.abs(this.rate)) : TAU / Math.max(1e-3, Math.abs(this.rate)); }
  beamYaw(T) { if (this.arc > 0) { const m = cwMod(Math.abs(this.rate) * T, 2 * this.arc), a = m <= this.arc ? m : 2 * this.arc - m; return this.homeYaw - this.arc / 2 + a; } return this.homeYaw + this.rate * T; }
  clockStep(T, dt) {
    this.place(this.home.x, this.home.y, this.home.z, this.homeYaw, dt, { turnRate: Infinity }); const by = this.beamYaw(T); this.by = by; this.cool = Math.max(0, this.cool - dt);
    const p = this.ctx.player, ey = this.pos.y + 2.45 * this.sc; let lit = false;
    if (p?.pos && !p.dead) {
      const dx = p.pos.x - this.pos.x, dz = p.pos.z - this.pos.z, d = Math.hypot(dx, dz);
      if (d < this.L * this.sc && d > 0.2 && p.pos.y < ey + 1.5 && p.pos.y > ey - this.L * 0.6) {
        let da = Math.atan2(dx, dz) - by; da = Math.atan2(Math.sin(da), Math.cos(da));
        if (Math.abs(da) < this.halfW + Math.atan2(0.35, d)) {
          const cy = p.pos.y + 0.9, o = _cv.set(this.pos.x, ey, this.pos.z), dir = _cv2.set(dx, cy - ey, dz), dist = dir.length();
          let hit = null; try { hit = this.ctx.world?.raycast?.(o.clone().addScaledVector(dir.clone().normalize(), 0.6), dir, Math.max(0.1, dist - 0.9)); } catch (e) { hit = null; }
          lit = !hit;
        }
      }
    }
    this.lit = lit; this.inBeam = lit ? this.inBeam + dt : 0;
    if (lit && this.inBeam > this.grace && this.cool <= 0) { this.cool = 1.2; this.inBeam = 0; this.trip(); }
  }
  trip() {
    const ctx = this.ctx; this.sfx('alarm', { volume: 0.5 }); this.showAlert(0.6);
    try { ctx.events?.emit?.('lighthouseSpotted', { entity: this }); } catch (e) {}
    if (this.channel) { try { ctx.signals?.pulse?.(this.channel); } catch (e) {} }
    if (this.effect === 'hurt') this.hurtPlayer(1, 1, _cv.set(this.pos.x, this.pos.y, this.pos.z));
    else if (this.effect === 'checkpoint') { try { const p = ctx.player; p.hurt?.(0, {}); p.respawn?.(); } catch (e) {} }
    else if (this.effect === 'wake') { try { ctx.rules?.fire?.('alarm', { entity: this, channel: this.channel }); } catch (e) {} }
  }
  onStomp() { this.clangStomp(); }
  animate(dt) { const r = this.rig; r.head.rotation.y = (this.by ?? this.yaw) - this.yaw; r.beam.material.opacity = this.lit ? 0.4 + Math.sin(this.t * 30) * 0.1 : 0.22; r.beam.material.color?.setHex?.(this.lit ? 0xff6a4a : 0xfff3a0); }
}
// ---------- 32 Spitpod: pod plant that fires seeds along its facing (pattern of launch slots); seeds are hazards or bounce stones
function buildSpitpod(kit) {
  const g = new THREE.Group(), mb = new MB(); mb.cyl(0.55, 0.7, 0.4, 0, 0.2, 0, 0x6b4a2e, 14); for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; mb.cone(0.22, 0.7, Math.cos(a) * 0.5, 0.35, Math.sin(a) * 0.5, 0x3fae5a, 6, Math.sin(a) * 0.9, 0, -Math.cos(a) * 0.9); } mb.build(kit, g);
  const r = makeRig(kit, 1.6); g.add(r.root); g.userData.rig = r; const pod = new THREE.Group(); pod.position.y = 0.9; r.inner.add(pod);
  pod.add(at3(sc(ball(kit, 0.5, 0x52c46a), 1, 1.1, 1), 0, 0.1, 0)); pod.add(at3(cylC(kit, 0.26, 0.3, 0.4, 0x2e8a4a, 14), 0, 0.12, 0.45, Math.PI / 2, 0, 0)); pod.add(at3(torusC(kit, 0.28, 0.06, 0xffd23f, undefined, 16), 0, 0.12, 0.66));
  pod.add(at3(cylC(kit, 0.18, 0.18, 0.05, 0x1a1a1a, 12), 0, 0.12, 0.67, Math.PI / 2, 0, 0)); pod.add(at3(bigEyes(kit, 0.08, 0.11, { angry: true }), 0, 0.5, 0.3));
  Object.assign(r, { pod }); return g;
}
function buildSeed(kit, part) { const r = makeRig(kit, 0.6), I = r.inner, b = part?.props?.seedTouch === 'B'; I.add(at3(sc(ball(kit, 0.32, b ? 0xffd23f : 0x8a5a2e), 1, 0.9, 1.1), 0, 0.3, 0)); I.add(at3(sc(ball(kit, 0.2, b ? 0xfff1a8 : 0xc08850), 1, 0.4, 1), 0, 0.5, 0)); if (!b) for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; I.add(at3(coneC(kit, 0.05, 0.16, 0xf4f6fa, 5), Math.cos(a) * 0.3, 0.3, Math.sin(a) * 0.3, Math.sin(a) * 1.57, 0, -Math.cos(a) * 1.57)); } return r.root; }
class Spitpod extends PoolRig {
  constructor(part, ctx) { super(part, ctx, buildSpitpod(ctx.kit)); const pp = this.props; this.shot = Math.max(0.5, eNum(pp.shotSpeed, 5)); this.range = Math.max(1, eNum(pp.range, 12)); this.arc = !!pp.arc; this.pattern = String(pp.pattern || '').replace(/[^xX.\-o]/g, '').toLowerCase(); this.memberType = 'cw_spit_seed'; if (this.pattern) this.periodS /= 2; this.fireT = 0; }
  get flight() { return this.range / this.shot; }
  periodNow() { const p = super.periodNow(); return this.pattern && this.props.sync === 'beat' ? p / 2 : p; }
  fires(k) { if (!this.pattern) return true; const c = this.pattern[cwMod(k, this.pattern.length)]; return c === 'x' || c === 'o'; }
  memberProps() { return { seedTouch: this.props.seedTouch === 'B' ? 'B' : 'H', bounce: this.props.bounce ?? 3 }; }
  pose(age, out) { const u = clamp(age / this.flight, 0, 1), d = this.range * u, [dx, dz] = LOC(this.yaw, 0, 0.75 + d); out.x = this.pos.x + dx; out.z = this.pos.z + dz; out.y = this.pos.y + 0.75 + (this.arc ? Math.max(1.5, this.range * 0.35) * 4 * u * (1 - u) - 0.75 * u : 0); out.yaw = this.yaw; return out; }
  tick(dt) { const T = this.clock.now(), P = this.P || this.periodNow(), k = Math.floor(T / P), f = T - k * P; const r = this.object3D.userData.rig; if (r?.pod) { const nxt = this.fires(k + 1); r.pod.scale.set(1, 1 + (nxt && f > P - 0.4 ? (f - (P - 0.4)) * 0.6 : 0), 1); } if (k !== this._k) { if (this._k != null && this.fires(k)) { try { this.ctx.audio?.play?.('pop', { pitch: 0.8, volume: 0.4 }); } catch (e) {} } this._k = k; } }
}
class SpitSeed extends Zoomer {
  constructor(part, ctx) { super(part, ctx); this.bouncy = this.props.seedTouch === 'B'; this.radius0 = 0.32; }
  onStomp() { const q = this.q; if (!this.bouncy) { this.hurtPlayer(1); return; } this.springStomp(this.bounceH); this.poke(-0.8); void q; }
  onTouch() { if (!this.bouncy) this.hurtPlayer(1); else this.gentlePush?.(this.ctx.player, 3); }
  animate(dt) { this.rig.spin.rotation.x += dt * 8; }
}
// ---------- 33 Arcfin: leaps A -> B on a fixed parabola, swims back under the surface
function buildArcfin(kit) {
  const r = makeRig(kit, 0.7), I = r.inner; const body = new THREE.Group(); body.position.y = 0.35; I.add(body);
  body.add(sc(ball(kit, 0.36, 0xc8d6e8), 0.8, 0.8, 1.6)); body.add(at3(sc(ball(kit, 0.3, 0xf4f8ff), 0.7, 0.5, 1.4), 0, -0.1, 0)); body.add(at3(coneC(kit, 0.18, 0.4, 0x8aa0c0, 4), 0, 0.3, -0.05, -0.3, 0, 0));
  body.add(at3(sc(coneC(kit, 0.25, 0.4, 0x8aa0c0, 4), 1, 1, 0.2), 0, 0, -0.65, -Math.PI / 2, 0, 0)); body.add(at3(bigEyes(kit, 0.07, 0.09), 0, 0.12, 0.42)); body.add(at3(coneC(kit, 0.06, 0.16, 0xff6a6a, 6), 0, 0.02, 0.6, Math.PI / 2, 0, 0));
  const pad = at3(sc(ball(kit, 0.2, 0xffd23f), 1, 0.25, 1.4), 0, 0.3, 0); body.add(pad); Object.assign(r, { body }); return r.root;
}
class Arcfin extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.36, height: 0.7, bounce: 3 }); const pp = this.props; this.H = Math.max(0.5, eNum(pp.height, 3)); this.under = Math.max(0.2, eNum(pp.under, 1.8)); this.span = Math.max(1, eNum(pp.span, 6)); this.air = 1.2; this.unkillable = true; this.u = 0; this.inAir = false; }
  cycleLen() { return this.period(this.air + this.under); }
  clockStep(T, dt) {
    const P = this._cycleLen, k = P / (this.air + this.under), air = this.air * k, c = cwMod(T, P);
    const [bx, bz] = LOC(this.homeYaw, 0, this.span); let x, y, z, yaw, pitch = 0;
    if (c < air) { const u = c / air; this.u = u; x = this.home.x + bx * u; z = this.home.z + bz * u; y = this.home.y + this.H * 4 * u * (1 - u); yaw = this.homeYaw; pitch = -Math.atan2(this.H * 4 * (1 - 2 * u), this.span); this.inAir = true; }
    else { const u = (c - air) / (P - air); x = this.home.x + bx * (1 - u); z = this.home.z + bz * (1 - u); y = this.home.y - 1.2; yaw = this.homeYaw + Math.PI; this.inAir = false; this.u = 0; }
    this.place(x, y, z, yaw, dt, { turnRate: Infinity, air: true }); this.pitch = pitch; this.noContact = !this.inAir; this.object3D.visible = this.inAir || this.ctx.world?.collision?.waterAt?.(x, y + 0.3, z) != null;
    if (this.inAir && !this._wasAir) { this.fx('splash', this.pos, { count: 8 }); this.sfx('splash', { volume: 0.4 }); } this._wasAir = this.inAir;
  }
  onStomp() { if (this.inAir) return this.springStomp(this.bounceH); }
  onTouch() { if (!this.inAir) return; const p = this.ctx.player; if (p && p.pos.y > this.pos.y + 0.35) return; this.hurtPlayer(1); }
  animate() { this.rig.spin.rotation.x = this.pitch || 0; this.rig.body.rotation.y = Math.sin(this.t * 14) * 0.15; }
}
// ---------- 34 Bellyjelly: pulses up, sinks slowly; bouncy bell, stinging tentacles
function buildJelly(kit) {
  const r = makeRig(kit, 1.2), I = r.inner; const bell = at3(sc(ball(kit, 0.5, 0xff8ad8, { transparent: true, opacity: 0.85 }), 1, 0.65, 1), 0, 0.95, 0); I.add(bell);
  I.add(at3(sc(ball(kit, 0.32, 0xffd0f0), 1, 0.5, 1), 0, 0.88, 0)); I.add(at3(bigEyes(kit, 0.07, 0.1), 0, 1.0, 0.42)); const tents = [];
  for (let i = 0; i < 6; i++) { const a = i / 6 * TAU, t = new THREE.Group(); t.position.set(Math.cos(a) * 0.3, 0.75, Math.sin(a) * 0.3); t.add(at3(cylC(kit, 0.04, 0.02, 0.7, 0xc040a0, 5), 0, -0.35, 0)); I.add(t); tents.push(t); }
  Object.assign(r, { bell, tents }); return r.root;
}
class Bellyjelly extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.5, height: 1.2, bounce: 3.5 }); const pp = this.props; this.rise = Math.max(0.2, eNum(pp.rise, 2)); this.periodS = Math.max(0.8, eNum(pp.period, 3)); this.unkillable = true; }
  cycleLen() { return this.period(this.periodS); }
  clockStep(T, dt) { const P = this._cycleLen, up = Math.min(0.6, P * 0.25), c = cwMod(T, P); const h = c < up ? sm(c / up) : 1 - sm((c - up) / (P - up)); this.pulse = c < up ? c / up : 0; this.place(this.home.x, this.home.y + h * this.rise, this.home.z, this.homeYaw, dt, { turnRate: Infinity, air: true }); this.telegraph(c > P - this.warnT ? 0.5 : 0); }
  onStomp() { this.springStomp(this.bounceH); }
  onTouch() { const p = this.ctx.player; if (p && p.pos.y > this.pos.y + 0.75 * this.sc) return this.gentlePush?.(p, 3); this.hurtPlayer(1); }
  animate() { const r = this.rig, s = this.pulse > 0 ? 1 - Math.sin(this.pulse * Math.PI) * 0.25 : 1; r.bell.scale.set(s, 0.65 / s, s); r.tents.forEach((t, i) => { t.rotation.x = Math.sin(this.t * 3 + i) * 0.25; t.rotation.z = (this.pulse > 0 ? 0.6 : 0.1) * Math.cos(i); }); }
}
// ---------- 35 Snapclam: opens (safe inside, pearl), rattles, snaps shut (hurts and ejects), closed top is a platform
function buildClam(kit, part) {
  const g = new THREE.Group(), mb = new MB(); mb.cyl(1.3, 1.4, 0.5, 0, 0.25, 0, 0x8a7ab8, 22); mb.cyl(1.15, 1.15, 0.06, 0, 0.5, 0, 0xffd8e8, 22); mb.build(kit, g);
  const r = makeRig(kit, 1.4); g.add(r.root); g.userData.rig = r; const lid = new THREE.Group(); lid.position.set(0, 0.5, -1.2); r.inner.add(lid);
  const lm = new MB(); lm.ball(1.3, 0, 0, 1.2, 0x9a8ac8, 22, 1, 0.4, 1); for (let i = -3; i <= 3; i++) lm.box(0.08, 0.06, 2.4, i * 0.3, 0.45 - Math.abs(i) * 0.04, 1.2, 0x7a6aa8); lm.build(kit, lid);
  lid.add(at3(bigEyes(kit, 0.1, 0.14), 0, 0.4, 2.35)); const pearl = at3(ball(kit, 0.28, 0xfff6ff, { emissive: 0xffe8ff, emissiveIntensity: 0.3 }), 0, 0.8, 0); pearl.visible = (part?.props?.holds || 'pearl') === 'pearl'; r.inner.add(pearl);
  Object.assign(r, { lid, pearl }); return g;
}
class Snapclam extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 1.3, height: 1.3 }); const pp = this.props; this.openT = Math.max(0.3, eNum(pp.open, 2)); this.shutT = Math.max(0.3, eNum(pp.shut, 2)); this.holds = ['pearl', 'coin', 'gem', 'none'].includes(pp.holds) ? pp.holds : 'pearl'; this.unkillable = true; this.stompable = false; this.noContact = true; this.contactDamage = 0; }
  init() {
    if (this.holds !== 'coin' && this.holds !== 'gem') return;
    const gem = this.holds === 'gem';
    this.prize = this.ctx.spawn?.(gem ? 'ch_gem' : 'coin', {
      pos: [this.home.x, this.home.y + (gem ? .9 : .5) * this.sc, this.home.z],
      props: gem ? { shellPrize: true } : {}
    });
    if (this.prize && this.gravityFrame) this.ctx.worldRef.gravity.select(this.prize);
  }
  onActiveChange(on) {
    if (this.prize?.alive && !this.prize.collected) this.prize.setActive(on && !this.dead && this.open >= .15, { fx: false });
  }
  onDeath() { this.onActiveChange(false); }
  onRevive() { this.onActiveChange(true); }
  dispose() {
    if (this.prize?.alive && !this.prize.collected) this.prize.destroy();
    super.dispose();
  }
  cycleLen() { return this.period(0.4 + this.openT + 0.5 + 0.1 + this.shutT); }
  clockStep(T, dt) {
    const P = this._cycleLen, k = P / (0.4 + this.openT + 0.5 + 0.1 + this.shutT), c = cwMod(T, P) / k, a = 0.4, b = a + this.openT, r2 = b + 0.5, s = r2 + 0.1; let open, ph;
    if (c < a) { open = sm(c / a); ph = 'opening'; } else if (c < b) { open = 1; ph = 'open'; } else if (c < r2) { open = 1 - 0.06 * Math.abs(Math.sin(c * 40)); ph = 'rattle'; } else if (c < s) { open = 1 - (c - r2) / 0.1; ph = 'snap'; } else { open = 0; ph = 'shut'; }
    this.open = open; this.place(this.home.x, this.home.y, this.home.z, this.homeYaw, dt, { turnRate: Infinity }); this.telegraph(ph === 'rattle' ? (c - b) / 0.5 : 0);
    const lid = this.colliders?.[1]; if (lid) lid.enabled = open < 0.15;
    if (this.prize?.alive && !this.prize.collected && !!this.prize.inactive !== (open < .15)) this.onActiveChange(true);
    if (ph === 'snap') {
      if (this._ph !== 'snap') this.sfx('slam', { pitch: 1.3 });
      const p = this.ctx.player, kart = kartOf(p), at = kart?.pos || p?.pos;
      // The jaw moves for the entire snap. Catch a late arrival once,
      // including the chassis edge, before the lid becomes a solid deck.
      if (!this.bit && at && !p.dead && (!p.mounted || kart) &&
        at.y > this.pos.y + 0.2 * this.sc && at.y < this.pos.y + 2 * this.sc &&
        Math.hypot(at.x - this.pos.x, at.z - this.pos.z) < 1.25 * this.sc + (kart?.body.radius || 0)) {
        this.bit = true;
        this.hurtPlayer(1, 1, this.pos);
        const f = fwd(this.yaw);
        if (!p.mounted) p.launch?.({ x: f.x * 8, y: 9, z: f.z * 8 }, { lockMs: 300 });
      }
    } else this.bit = false;
    this._ph = ph;
  }
  animate() { const r = this.rig; r.lid.rotation.x = -this.open * 1.15; r.pearl.position.y = 0.8 + Math.sin(this.t * 2) * 0.05; }
}
// ---------- 36 Lungeel: hidden in a hole; bubbles, lunges straight out, holds, retracts
function buildLungeel(kit) {
  const g = new THREE.Group(), mb = new MB(); mb.cyl(0.62, 0.7, 0.35, 0, 0.7, 0.1, 0x6a6a72, 18, Math.PI / 2, 0, 0); mb.cyl(0.46, 0.46, 0.37, 0, 0.7, 0.11, COL.ink, 16, Math.PI / 2, 0, 0); mb.build(kit, g);
  const r = makeRig(kit, 1.4); g.add(r.root); g.userData.rig = r; const body = new THREE.Group(); r.inner.add(body); const segs = [];
  for (let i = 0; i < 10; i++) { const s = at3(sc(ball(kit, 0.3, i % 2 ? 0x2f7a8a : 0x3a9aa8, undefined, 10), 1, 1, 1.4), 0, 0.7, 0); body.add(s); segs.push(s); }
  const head = new THREE.Group(); body.add(head); head.add(at3(sc(ball(kit, 0.36, 0x3a9aa8), 1, 0.85, 1.4), 0, 0.7, 0)); head.add(at3(bigEyes(kit, 0.08, 0.12, { angry: true }), 0, 0.88, 0.3)); for (const sx of [-1, 1]) head.add(at3(coneC(kit, 0.05, 0.15, 0xf4f6fa, 5), sx * 0.12, 0.58, 0.45, Math.PI, 0, 0));
  const bub = new THREE.Group(); for (let i = 0; i < 4; i++) bub.add(at3(ball(kit, 0.08 + i * 0.02, 0xdff6ff, { transparent: true, opacity: 0.6 }, 8), (i - 1.5) * 0.15, 0.8 + i * 0.1, 0.4)); bub.visible = false; r.inner.add(bub);
  Object.assign(r, { body, segs, head, bub }); return g;
}
class Lungeel extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.4, height: 1.4 }); const pp = this.props; this.reach = Math.max(0.5, eNum(pp.reach, 4)); this.periodS = Math.max(2.2, eNum(pp.period, 3.5)); this.unkillable = true; this.stompable = false; this.noContact = true; this.contactDamage = 0; this.ext = 0; }
  cycleLen() { return Math.max(2.2, this.period(this.periodS)); }
  clockStep(T, dt) {
    const c = cwMod(T, this._cycleLen), t0 = 0.6, t1 = t0 + 0.3, t2 = t1 + 0.4, t3 = t2 + 0.8; let e;
    if (c < t0) e = 0; else if (c < t1) e = (c - t0) / 0.3; else if (c < t2) e = 1; else if (c < t3) e = 1 - sm((c - t2) / 0.8); else e = 0;
    this.bubbling = c < t0; this.ext = e * this.reach; this.place(this.home.x, this.home.y, this.home.z, this.homeYaw, dt, { turnRate: Infinity });
    if (c >= t0 && c < t0 + dt + 1e-4) this.sfx('whoosh', { pitch: 0.8, volume: 0.4 });
    if (this.ext > 0.2) { const [hx, hz] = LOC(this.homeYaw, 0, this.ext * this.sc), y = this.home.y + 0.7 * this.sc; if (heroSegDist(this.ctx, this.home.x, y, this.home.z, this.home.x + hx, y, this.home.z + hz) < 0.32 * this.sc) this.hurtPlayer(1, 1, _cv.set(this.home.x, this.home.y, this.home.z)); }
  }
  animate() { const r = this.rig, e = this.ext; r.segs.forEach((s, i) => { s.position.z = e * (i / 10) - 0.15; s.visible = e > 0.05; }); r.head.position.z = e; r.head.visible = e > 0.02 || this.bubbling; if (!(e > 0.02)) r.head.position.z = -0.3; r.bub.visible = !!this.bubbling; if (this.bubbling) r.bub.children.forEach((b, i) => { b.position.y = 0.8 + ((this.t * 1.5 + i * 0.25) % 1) * 0.8; }); }
}
// ---------- 37 Mirrormite (reactive): mirrors the hero's horizontal movement across an axis, inside its zone
function buildMirrormite(kit) {
  const r = makeRig(kit, 0.9), I = r.inner; I.add(at3(sc(ball(kit, 0.4, 0x5a4a8a), 1, 0.75, 1), 0, 0.32, 0));
  const mask = new THREE.Group(); mask.position.set(0, 0.55, 0); mask.add(at3(sc(ball(kit, 0.34, 0xffffff), 1, 1.1, 0.35), 0, 0, 0.28)); mask.add(at3(sc(ball(kit, 0.34, 0x1a1a1a), 1, 1.1, 0.35), 0, 0, -0.28));
  mask.add(at3(bigEyes(kit, 0.07, 0.1), 0, 0.06, 0.4)); const back = at3(bigEyes(kit, 0.07, 0.1, { angry: true }), 0, 0.06, -0.4); back.rotation.y = Math.PI; mask.add(back); I.add(mask);
  const legs = []; for (let i = 0; i < 6; i++) { const l = at3(cylC(kit, 0.03, 0.02, 0.3, 0x2b2b3a, 5), (i % 2 ? 1 : -1) * 0.35, 0.12, -0.2 + Math.floor(i / 2) * 0.2, 0, 0, (i % 2 ? -1 : 1) * 1.1); I.add(l); legs.push(l); }
  Object.assign(r, { mask, legs }); return r.root;
}
class Mirrormite extends Clockwork {
  constructor(part, ctx) {
    super(part, ctx, { radius: 0.4, height: 0.9 }); const pp = this.props; this.axis = ['x', 'z', 'both', 'none'].includes(pp.axis) ? pp.axis : 'x'; this.gain = clamp(eNum(pp.gain, 1), 0, 3); this.mJump = pp.mirrorJump !== false; this.soft = !!pp.soft;
    this.zw = Math.max(0.5, eNum(pp.zoneWidth, 8)) / 2; this.zd = Math.max(0.5, eNum(pp.zoneDepth, 8)) / 2; this.stompable = this.soft; this.lx = 0; this.lz = 0; this.hopT = -1; this.run = true;
  }
  init() { this.j0 = jumpCount(this.ctx); this.gy0 = this.home.y; }
  clockStep(T, dt) {
    const p = this.ctx.player; let vx = 0, vz = 0;
    if (this.run && p?.vel && !p.dead) { const c = Math.cos(this.homeYaw), s = Math.sin(this.homeYaw), lvx = p.vel.x * c - p.vel.z * s, lvz = p.vel.x * s + p.vel.z * c; vx = (this.axis === 'x' || this.axis === 'both' ? -lvx : lvx) * this.gain; vz = (this.axis === 'z' || this.axis === 'both' ? -lvz : lvz) * this.gain; }
    this.lx = clamp(this.lx + vx * dt, -this.zw, this.zw); this.lz = clamp(this.lz + vz * dt, -this.zd, this.zd);
    const j = jumpCount(this.ctx); if (this.mJump && this.run && j !== this.j0 && this.hopT < 0) this.hopT = 0; this.j0 = j;
    let hop = 0; if (this.hopT >= 0) { this.hopT += dt; const u = this.hopT / 0.6; hop = 1.3 * 4 * u * (1 - u); if (u >= 1) { this.hopT = -1; hop = 0; } }
    const [dx, dz] = LOC(this.homeYaw, this.lx, this.lz), x = this.home.x + dx, z = this.home.z + dz, gy = this.groundY(x, z, this.pos.y + 0.2) ?? this.home.y;
    const sp = Math.hypot(vx, vz); this.moving = sp > 0.3; this.place(x, gy + hop, z, sp > 0.3 ? this.homeYaw + Math.atan2(vx, vz) : this.yaw, dt, { turnRate: 14, air: hop > 0.02 });
  }
  onRuleAction(verb, args) { if (verb === 'motionStop') { this.run = false; return true; } if (verb === 'motionStart') { this.run = true; return true; } if (verb === 'motionReverse') { this.gain = -this.gain; return true; } return super.onRuleAction(verb, args); }
  onStomp(player, ctx) { if (this.soft) return super.onStomp(player, ctx); this.hurtPlayer(1); }
  animate() { const r = this.rig; r.legs.forEach((l, i) => { l.rotation.x = this.moving ? Math.sin(this.t * 24 + i * 2) * 0.5 : 0; }); r.mask.rotation.y = Math.sin(this.t * 1.5) * 0.1; }
}
// ---------- 38 Hopsync (reactive): one hop along its route per jump the hero makes
function buildHopsync(kit, part) {
  const r = makeRig(kit, 1.0), I = r.inner; I.add(at3(sc(ball(kit, 0.45, 0x3fbf6a), 1.1, 0.8, 1), 0, 0.36, 0)); I.add(at3(sc(ball(kit, 0.32, 0xd8f8c8), 1, 0.6, 0.9), 0, 0.28, 0.12));
  for (const sx of [-1, 1]) { I.add(at3(ball(kit, 0.15, 0x3fbf6a), sx * 0.22, 0.72, 0.15)); I.add(at3(ball(kit, 0.08, 0xffffff, undefined, 8), sx * 0.22, 0.78, 0.26)); I.add(at3(ball(kit, 0.04, 0x111111, undefined, 6), sx * 0.22, 0.8, 0.33)); }
  const drum = new THREE.Group(); drum.position.y = 0.72; drum.add(at3(cylC(kit, 0.42, 0.42, 0.22, 0xd04040, 16), 0, 0.12, -0.05)); drum.add(at3(cylC(kit, 0.43, 0.43, 0.03, 0xfff4e0, 16), 0, 0.24, -0.05)); if (part?.props?.flatHead) drum.scale.set(1.6, 0.6, 1.6); I.add(drum);
  Object.assign(r, { drum }); return r.root;
}
class Hopsync extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.45, height: 1.0 }); const pp = this.props; this.n = clamp(Math.round(eNum(pp.hops, 6)), 2, 64); this.loop = pp.repeat === 'loop'; this.per = clamp(Math.round(eNum(pp.perJump, 1)), 1, 8); this.flat = !!pp.flatHead; this.idx = 0; this.dir = 1; this.hopT = -1; this.run = true; if (this.flat) { this.noContact = true; this.stompable = false; this.contactDamage = 0; } }
  init() { this.path = routePath(this.ctx, this.part, this.home, this.homeYaw); this.L = Math.max(0.01, this.path.length); this.closed = !!this.path.closed || this.loop; this.j0 = jumpCount(this.ctx); this.from = this.idx; this.to = this.idx; }
  ptAt(i, out) { const steps = this.path.closed ? this.n : this.n - 1, s = this.L * (i / Math.max(1, steps)); return this.path.at(Math.min(this.L, s), out); }
  nextIdx(i) { if (this.path.closed) return (i + 1) % this.n; if (this.loop) return (i + 1) % this.n; let j = i + this.dir; if (j >= this.n || j < 0) { this.dir = -this.dir; j = i + this.dir; } return j; }
  clockStep(T, dt) {
    const j = jumpCount(this.ctx); if (this.run && j !== this.j0) { for (let k = 0; k < (j - this.j0) * this.per; k++) this.to = this.nextIdx(this.to); if (this.hopT < 0) { this.hopT = 0; this.from = this.idx; } this.sfx('blip', { pitch: 0.7, volume: 0.35 }); } this.j0 = j;
    let x, y, z, yaw = this.yaw;
    if (this.hopT >= 0) { this.hopT += dt; const u = clamp(this.hopT / 0.5, 0, 1), a = this.ptAt(this.from, _cv), ax = a.x, ay = a.y, az = a.z, b = this.ptAt(this.to, _cv2); x = ax + (b.x - ax) * u; z = az + (b.z - az) * u; y = ay + (b.y - ay) * u + 1.0 * 4 * u * (1 - u); if (Math.hypot(b.x - ax, b.z - az) > 0.01) yaw = yawOf(b.x - ax, b.z - az); if (u >= 1) { this.idx = this.to; this.hopT = -1; this.poke(-0.4); } }
    else { const a = this.ptAt(this.idx, _cv); x = a.x; y = a.y; z = a.z; }
    this.place(x, y, z, yaw, dt, { turnRate: 16, air: this.hopT >= 0 });
  }
  onRuleAction(verb, args) { if (verb === 'motionStop') { this.run = false; return true; } if (verb === 'motionStart') { this.run = true; return true; } if (verb === 'motionReverse') { this.dir = -this.dir; return true; } return super.onRuleAction(verb, args); }
  onStomp(player, ctx) { if (this.flat) return; return super.onStomp(player, ctx); }
  animate() { const r = this.rig; r.drum.rotation.z = this.hopT >= 0 ? Math.sin(this.hopT * 20) * 0.1 : 0; }
}
// ---------- 39 Bashful Blot (reactive): creeps toward the hero only while the hero looks away
function buildBlot(kit) {
  const r = makeRig(kit, 1.1), I = r.inner; const body = at3(sc(ball(kit, 0.5, 0x2a2a4a, { transparent: true, opacity: 0.92 }), 1, 1.1, 1), 0, 0.6, 0); I.add(body);
  for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; I.add(at3(sc(ball(kit, 0.18, 0x2a2a4a, undefined, 8), 1, 1.4, 1), Math.cos(a) * 0.34, 0.14, Math.sin(a) * 0.34)); }
  const eyes = at3(bigEyes(kit, 0.1, 0.14), 0, 0.72, 0.42); I.add(eyes); const hands = []; for (const sx of [-1, 1]) { const h = at3(sc(ball(kit, 0.15, 0x3a3a60), 1, 1.2, 0.6), sx * 0.45, 0.5, 0.3); I.add(h); hands.push(h); }
  I.add(at3(cheeks(kit, 0.26, 0.05), 0, 0.6, 0.46)); Object.assign(r, { body, eyes, hands }); return r.root;
}
class BashfulBlot extends Clockwork {
  constructor(part, ctx) { super(part, ctx, { radius: 0.5, height: 1.1 }); const pp = this.props; this.speed = Math.max(0.2, eNum(pp.speed, 2.5)); this.leash = Math.max(1, eNum(pp.leash, 12)); this.look = pp.look === 'camera' ? 'camera' : 'facing'; this.unkillable = true; this.stompable = false; this.run = true; this.shy = true; }
  init() { this.at = this.home.clone(); }
  facingYaw() { const p = this.ctx.player; if (this.look === 'camera') { const cam = this.ctx.camera?.camera || this.ctx.camera; if (cam?.getWorldDirection) { cam.getWorldDirection(_cv2); return Math.atan2(_cv2.x, _cv2.z); } } return p?.yaw ?? 0; }
  clockStep(T, dt) {
    const p = this.ctx.player, a = this.at; let mode = 'freeze';
    if (this.run && p?.pos && !p.dead) {
      const tx = p.pos.x, ty = p.pos.y + 0.4, tz = p.pos.z, toB = Math.atan2(a.x - p.pos.x, a.z - p.pos.z); let da = toB - this.facingYaw(); da = Math.atan2(Math.sin(da), Math.cos(da)); const away = Math.abs(da) > Math.PI / 2;
      const homeD = Math.hypot(a.x - this.home.x, a.z - this.home.z), tHome = Math.hypot(tx - this.home.x, tz - this.home.z);
      if (tHome > this.leash + 0.5) mode = homeD > 0.05 ? 'home' : 'freeze'; else if (away) mode = 'chase';
      if (mode === 'chase') { const dx = tx - a.x, dy = ty - a.y, dz = tz - a.z, d = Math.hypot(dx, dy, dz); if (d > 0.3) { const k = Math.min(d, this.speed * dt) / d; a.x += dx * k; a.y += dy * k; a.z += dz * k; } }
    } else if (Math.hypot(a.x - this.home.x, a.z - this.home.z) > 0.05) mode = 'home';
    if (mode === 'home') { const dx = this.home.x - a.x, dy = this.home.y - a.y, dz = this.home.z - a.z, d = Math.hypot(dx, dy, dz); if (d > 1e-3) { const k = Math.min(d, this.speed * dt) / d; a.x += dx * k; a.y += dy * k; a.z += dz * k; } }
    const dh = Math.hypot(a.x - this.home.x, a.z - this.home.z); if (dh > this.leash) { a.x = this.home.x + (a.x - this.home.x) * this.leash / dh; a.z = this.home.z + (a.z - this.home.z) * this.leash / dh; }
    this.shy = mode === 'freeze' && !!p?.pos; const face = p?.pos ? yawOf(p.pos.x - a.x, p.pos.z - a.z) : this.yaw;
    this.place(a.x, a.y + Math.sin(this.t * 2) * 0.06, a.z, face, dt, { turnRate: 6, air: true }); this.mode = mode;
  }
  onRuleAction(verb, args) { if (verb === 'motionStop') { this.run = false; return true; } if (verb === 'motionStart') { this.run = true; return true; } return super.onRuleAction(verb, args); }
  onStomp() { this.hurtPlayer(1); }
  onRevive() { this.at = this.home.clone(); }
  animate() { const r = this.rig; const k = this.shy ? 1 : 0; r.hands.forEach((h, i) => { h.position.y = 0.5 + k * 0.25; h.position.x = (i ? 1 : -1) * (0.45 - k * 0.27); h.position.z = 0.3 + k * 0.15; }); r.body.material.opacity = this.mode === 'chase' ? 0.95 : 0.8; }
}
// ---------- 40 Afterimp (reactive): delayed scribble copies of the hero replay its path while it stays in the zone
function buildScribble(kit) {
  const g = new THREE.Group(), m = kit.mat(0x2a1a5a, { transparent: true, opacity: 0.55, depthWrite: false }); const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 0.7, 4, 10), m); body.position.y = 0.65; g.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), m); head.position.y = 1.35; g.add(head);
  const lm = kit.mat(0xb08aff, { emissive: 0x8a5aff, emissiveIntensity: 0.6 }); for (let i = 0; i < 3; i++) { const t = new THREE.Mesh(new THREE.TorusGeometry(0.36 - i * 0.04, 0.015, 4, 18), lm); t.position.y = 0.4 + i * 0.4; t.rotation.set(Math.PI / 2 + (i - 1) * 0.4, 0, i * 0.7); g.add(t); }
  for (const sx of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), kit.mat(0xffffff, { emissive: 0xffffff, emissiveIntensity: 0.8 })); e.position.set(sx * 0.1, 1.4, 0.24); g.add(e); }
  g.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } }); return g;
}
function buildAfterimpZone(kit, part) {
  const g = new THREE.Group(), mb = new MB(); mb.cyl(0.5, 0.6, 0.2, 0, 0.1, 0, 0x3a2a6a, 16); mb.torus(0.45, 0.04, 0, 0.22, 0, 0xb08aff, Math.PI / 2, 0, 0, 20); mb.box(0.1, 1.4, 0.1, 0, 0.8, 0, 0x3a2a6a); mb.box(0.8, 0.5, 0.06, 0, 1.6, 0, 0xfff4e0); mb.build(kit, g);
  const s = buildScribble(kit); s.scale.setScalar(0.35); s.position.set(0, 1.42, 0.04); g.add(s); const r = makeRig(kit, 1.9); g.add(r.root); g.userData.rig = r; return g;
}
class Afterimp extends Clockwork {
  constructor(part, ctx) {
    super(part, ctx, { radius: 0.5, height: 1.9 }); const pp = this.props; this.delay = clamp(eNum(pp.delay, 2), 0.3, 10); this.count = clamp(Math.round(eNum(pp.count, 3)), 1, 6); this.zw = Math.max(1, eNum(pp.zoneWidth, 16)) / 2; this.zd = Math.max(1, eNum(pp.zoneDepth, 16)) / 2; this.zh = Math.max(1, eNum(pp.zoneHeight, 8));
    this.endCh = pp.end || ''; this.unkillable = true; this.stompable = false; this.noContact = true; this.contactDamage = 0; this.buf = []; this.copies = []; this.tIn = -1; this.endN = 0;
  }
  init() { this.endN = this.endCh ? this.ctx.signals?.count?.(this.endCh) || 0 : 0; }
  inZone(p) { const dx = p.pos.x - this.home.x, dz = p.pos.z - this.home.z, c = Math.cos(this.homeYaw), s = Math.sin(this.homeYaw), lx = dx * c - dz * s, lz = dx * s + dz * c; return Math.abs(lx) <= this.zw && Math.abs(lz) <= this.zd && p.pos.y >= this.home.y - 1 && p.pos.y <= this.home.y + this.zh; }
  ensureCopies() { if (this.copies.length) return; for (let i = 0; i < this.count; i++) { const m = buildScribble(this.ctx.kit); m.visible = false; this.addFx(m); this.copies.push(m); } }
  clockStep(T, dt) {
    this.place(this.home.x, this.home.y, this.home.z, this.homeYaw, dt, { turnRate: Infinity }); const p = this.ctx.player; this.ensureCopies();
    const ended = this.endCh && (this.ctx.signals?.count?.(this.endCh) || 0) !== this.endN; if (ended) { this.endN = this.ctx.signals.count(this.endCh); this.done = true; }
    const inside = !!(p?.pos && !p.dead && this.inZone(p)) && !this.done;
    if (!inside) { if (this.tIn >= 0) { this.tIn = -1; this.buf.length = 0; for (const c of this.copies) if (c.visible) { this.fx('poof', c.position, { count: 6 }); c.visible = false; } } if (!(p?.pos && this.inZone(p))) this.done = false; return; }
    if (this.tIn < 0) this.tIn = 0; this.tIn += dt; this.buf.push({ t: this.tIn, x: p.pos.x, y: p.pos.y, z: p.pos.z, yaw: p.yaw ?? 0 });
    const keep = this.tIn - this.delay * this.count - 0.5; let drop = 0; while (drop < this.buf.length - 2 && this.buf[drop + 1].t < keep) drop++; if (drop) this.buf.splice(0, drop);
    for (let i = 0; i < this.copies.length; i++) {
      const m = this.copies[i], tt = this.tIn - this.delay * (i + 1); if (tt < 0) { m.visible = false; continue; }
      let a = this.buf[0]; for (let k = this.buf.length - 1; k >= 0; k--) if (this.buf[k].t <= tt) { a = this.buf[k]; break; }
      if (!m.visible) { m.visible = true; this.fx('poof', _cv.set(a.x, a.y + 0.8, a.z), { count: 6 }); } m.position.set(a.x, a.y, a.z); m.rotation.y = a.yaw;
      if (heroDist(this.ctx, a.x, a.y + 0.8, a.z) < 0.35) this.hurtPlayer(1, 1, _cv.set(a.x, a.y, a.z));
    }
  }
  onRuleAction(verb, args) { if (verb === 'motionStop') { this.done = true; return true; } if (verb === 'motionStart') { this.done = false; return true; } return super.onRuleAction(verb, args); }
  animate() { for (const c of this.copies) if (c.visible) c.children.forEach((o, i) => { if (o.geometry?.type === 'TorusGeometry') o.rotation.z += 0.05 * (i % 2 ? 1 : -1); }); }
  dispose() { for (const c of this.copies) c.parent?.remove(c); this.copies.length = 0; super.dispose?.(); }
}

// ------------------------------------------------------------------ clockwork defs 17-40 (+ hidden pooled members)
const CN3 = (label, def, min, max, step, tip) => N(label, def, min, max, step, tip);
const fLine = (len, c = 0x7fd3ff) => gLine([[0, 0.1, 0], [0, 0.1, len]], c);
const pnum = (part, k, d) => num(part, k, d);
// Unkillable clockwork still breaks to a blast (bomb / explosion) or a star: every enemy has some hero answer, and
// hidden pool/spit members are left alone. Pattern timing is untouched; only the defeat rule widens.
const BLAST_HITS = new Set(['explosion', 'star']);
for (const C of [Bobwing, Penduloon, Flitter, Plumbob, Wallcreep, Stalacto, Railbug, Peekaboo, OnOffImp, Flipshell, Swellfish, Huffkin, Metrognome, LighthouseEye, Spitpod, Arcfin, Bellyjelly, Snapclam, Lungeel, Mirrormite, Hopsync, BashfulBlot, Afterimp]) {
  const own = Object.prototype.hasOwnProperty.call(C.prototype, 'onHit') ? C.prototype.onHit : null;
  C.prototype.onHit = function (hit, ctx = this.ctx) {
    if (this.unkillable && BLAST_HITS.has(hit?.kind) && !this.dying && !this.dead) {
      const keep = [this.combat, this.noContact]; this.unkillable = false; this.combat = true; this.noContact = false;
      try { return (own || Clockwork.prototype.onHit).call(this, hit, ctx); } finally { if (!this.dying && !this.dead) { this.unkillable = true; [this.combat, this.noContact] = keep; } }
    }
    return (own || Clockwork.prototype.onHit).call(this, hit, ctx);
  };
}

export const CW_DEFS = [
  CWD2({ id: 'cw_bobwing', label: 'Bobwing', touch: 'B', size: [1, 1, 1], bounce: 4, tags: ['bird', 'hover', 'springboard', 'bridge'],
    description: 'Wind-up bird hovering up and down on a sine wave. Land on it to spring up; a row with phase steps makes a moving staircase.',
    props: { amp: CN3('Bob height (m)', 1, 0, 8, 0.25, 'How far above and below its spot it bobs'), period: CN3('Period (s)', 2.5, 0.3, 20, 0.1, 'Seconds per bob') },
    buildMesh: (part, kit) => buildBobwing(kit), create: (part, ctx) => new Bobwing(part, ctx),
    editorGizmo: (part) => { const a = pnum(part, 'amp', 1); return gLine([[0, 0.45 - a, 0], [0, 0.45 + a, 0]]); } }),
  CWD2({ id: 'cw_penduloon', label: 'Penduloon', touch: 'H', size: [1.1, 1.1, 1.1], tags: ['balloon', 'pendulum', 'spikes', 'swing'],
    description: 'Spiky balloon on a long invisible string, swinging like a pendulum through its spot. With Safe cap on, its top can be stomped.',
    props: { length: CN3('String length (m)', 4, 0.5, 20, 0.25, 'Distance from the hidden pivot (above) to the balloon'), maxAngle: CN3('Swing angle', 60, 1, 85, 1, 'Degrees each side of straight down'), period: CN3('Period (s)', 3, 0.4, 20, 0.1, 'Seconds for a full swing there and back'), cap: B('Safe cap', false, 'On: a smooth yellow cap on top you can stomp') },
    buildMesh: (part, kit) => buildPenduloon(kit, part), create: (part, ctx) => new Penduloon(part, ctx),
    editorGizmo: (part) => { const L = pnum(part, 'length', 4), A = pnum(part, 'maxAngle', 60) * DEG, pts = []; for (let i = 0; i <= 24; i++) { const a = -A + 2 * A * i / 24; pts.push([0, L + 1.1 - Math.cos(a) * L, Math.sin(a) * L]); } return gGroup(gLine(pts), gLine([[0, L + 1.1, 0], [0, 1.1, 0]], 0xffffff)); } }),
  CWD2({ id: 'cw_zoom_hatch', label: 'Zoom Hatch', touch: 'S', size: [1.5, 1.4, 1.3], scaleMode: 'none', bounce: 3.5, tags: ['launcher', 'flyer', 'goggles', 'spawner', 'bridge'],
    description: 'Hatch that launches a goggled Zoomer every cycle: each flies straight out of the hatch for the set range and vanishes. Stomp them, or hop across them like stepping stones.',
    props: { period: CN3('Every (s)', 2.5, 0.25, 30, 0.05, 'Seconds between launches'), speed: CN3('Flight speed (m/s)', 6, 0.5, 30, 0.5, 'How fast each Zoomer flies'), range: CN3('Range (m)', 20, 1, 80, 1, 'How far each one flies before it vanishes') },
    colliders: () => [box(1.4, 1.3, 1.2, [0, 0, 0])],
    buildMesh: (part, kit) => buildHatch(kit), create: (part, ctx) => new ZoomHatch(part, ctx), editorGizmo: (part) => fLine(pnum(part, 'range', 20), 0xffd23f) }),
  CWD2({ id: 'cw_zoomer', label: 'Zoomer', touch: 'S', hidden: true, size: [0.7, 0.6, 0.9], description: 'Goggled flyer launched by a Zoom Hatch.', buildMesh: (part, kit) => buildZoomer(kit), create: (part, ctx) => new Zoomer(part, ctx) }),
  CWD2({ id: 'cw_flitter', label: 'Flitter', touch: 'S', size: [0.8, 0.6, 1], tags: ['dragonfly', 'wave', 'ribbon', 'flyer'],
    description: 'Ribbon dragonfly gliding back and forth along a wavy line that stays fixed in space, so you can learn where its crests are.',
    props: { range: CN3('Range (m)', 10, 0.5, 60, 0.5, 'Length of its flight line'), speed: CN3('Speed (m/s)', 3, 0.2, 20, 0.1, 'Flight speed'), amp: CN3('Wave height (m)', 1.5, 0, 8, 0.25, 'Size of the wave'), wavelength: CN3('Wavelength (m)', 4, 0.5, 30, 0.25, 'Distance between crests'), plane: S('Wave plane', ['horizontal', 'vertical'], 'horizontal', 'Horizontal: weaves side to side. Vertical: up and down') },
    buildMesh: (part, kit) => buildFlitter(kit), create: (part, ctx) => new Flitter(part, ctx),
    editorGizmo: (part) => { const R = pnum(part, 'range', 10), a = pnum(part, 'amp', 1.5), w = pnum(part, 'wavelength', 4), v = part.props?.plane === 'vertical', pts = []; for (let i = 0; i <= 64; i++) { const d = R * i / 64, s = a * Math.sin(TAU * d / w); pts.push([v ? 0 : s, 0.3 + (v ? s : 0), d]); } return gLine(pts); } }),
  CWD2({ id: 'cw_plumbob', label: 'Plumbob', touch: 'H', size: [0.9, 0.9, 0.9], tags: ['spider', 'drop', 'thread', 'climb', 'ceiling'],
    description: 'Ceiling spider that lowers itself on a silk thread, hangs, climbs back up and rests. The thread is climbable while it is long.',
    props: { drop: CN3('Drop (m)', 4, 0.5, 30, 0.25, 'How far it lowers (it starts at the bottom: place it where it should reach, the anchor is above)'), hang: CN3('Hang (s)', 1, 0, 10, 0.1, 'Time at the bottom'), rest: CN3('Rest (s)', 1, 0, 10, 0.1, 'Time at the top') },
    colliders: () => [climbVolume('rope', 0.4, 1, 0.4, [0, 0.92, 0])],
    buildMesh: (part, kit) => buildPlumbob(kit), create: (part, ctx) => new Plumbob(part, ctx), editorGizmo: (part) => gLine([[0, 0.5, 0], [0, pnum(part, 'drop', 4) + 1.2, 0]], 0xffffff) }),
  CWD2({ id: 'cw_wallcreep', label: 'Wallcreep', touch: 'H', size: [0.8, 0.6, 0.4], tags: ['beetle', 'wall', 'climb', 'shaft'],
    description: 'Flat spiny beetle crawling up and down (or side to side) on a wall face, pausing at each end. Pairs well with climbing walls and wall-kick shafts.',
    props: { range: CN3('Range (m)', 5, 0.5, 30, 0.5, 'How far it crawls'), speed: CN3('Speed (m/s)', 2, 0.2, 10, 0.1, 'Crawl speed'), axis: S('Direction', ['vertical', 'horizontal'], 'vertical', 'Vertical: up the wall. Horizontal: along it') },
    buildMesh: (part, kit) => buildWallcreep(kit), create: (part, ctx) => new Wallcreep(part, ctx),
    editorGizmo: (part) => { const R = pnum(part, 'range', 5); return part.props?.axis === 'horizontal' ? gLine([[0, 0.3, 0], [R, 0.3, 0]]) : gLine([[0, 0.3, 0], [0, 0.3 + R, 0]]); } }),
  CWD2({ id: 'cw_stalacto', label: 'Stalacto', touch: 'HS', reactive: true, size: [0.9, 0.9, 0.9], tags: ['bat', 'ceiling', 'drop', 'stalactite'],
    description: 'Stone bat pacing under a ceiling. When you pass right beneath it, it flashes, drops straight down, sits dizzy (stomp it now) and flies back up.',
    props: { range: CN3('Pace (m)', 4, 0, 30, 0.5, 'Back-and-forth distance along the ceiling (0 = hangs still)'), speed: CN3('Pace speed (m/s)', 1.5, 0.2, 8, 0.1, 'Pacing speed'), sense: CN3('Sense radius (m)', 0.7, 0.2, 4, 0.1, 'How close beneath it you must pass'), stun: CN3('Dizzy time (s)', 1.5, 0.2, 8, 0.1, 'Time on the floor before it climbs back') },
    buildMesh: (part, kit) => buildStalacto(kit), create: (part, ctx) => new Stalacto(part, ctx),
    editorGizmo: (part) => { const h = pnum(part, 'range', 4) / 2; return gGroup(gLine([[0, 0.9, -h], [0, 0.9, h]]), gLine([[0, 0, 0], [0, -6, 0]], 0xff6b6b)); } }),
  CWD2({ id: 'cw_railbug', label: 'Railbug', touch: 'HP', size: [0.9, 0.8, 1.2], tags: ['rail', 'track', 'route', 'platform', 'ride'],
    description: 'Wheeled bug that rolls along a route or a Path Track forever. Spiked by default; with Saddle on it becomes a ridable moving platform.',
    props: { ...routeProps(8), speed: CN3('Speed (m/s)', 3, 0.2, 20, 0.1, 'Rolling speed'), mode: S('Ends', ['loop', 'pingpong', 'once'], 'pingpong', 'What it does at the end of an open route'), saddle: B('Saddle (ridable)', false, 'On: a flat wooden saddle you can ride; it never hurts') },
    colliders: (part) => (part?.props?.saddle ? [box(1.1, 0.14, 1.3, [0, 0.64, 0])] : []),
    buildMesh: (part, kit) => buildRailbug(kit, part), create: (part, ctx) => new Railbug(part, ctx), editorGizmo: (part) => gRoute(part, 0x7fd3ff) }),
  CWD2({ id: 'cw_peekaboo', label: 'Peekaboo', touch: 'HP', size: [1.2, 1.3, 0.6], tags: ['snake', 'pipe', 'wall', 'punch', 'gate'],
    description: 'Accordion snake that punches out of a wall pipe, holds, and pulls back. Its head hurts; with Flat back on you can stand on it while it is out.',
    props: { reach: CN3('Reach (m)', 2.5, 0.5, 10, 0.25, 'How far it punches out'), hold: CN3('Hold (s)', 0.8, 0, 10, 0.1, 'Time fully out'), rest: CN3('Rest (s)', 1.5, 0, 10, 0.1, 'Time hidden'), flatBack: B('Flat back', true, 'On: its stretched body is a platform') },
    colliders: (part) => [box(0.6, 0.3, Math.max(0.5, pnum(part, 'reach', 2.5)), [0, 0.8, 0])],
    buildMesh: (part, kit) => buildPeekaboo(kit), create: (part, ctx) => new Peekaboo(part, ctx), editorGizmo: (part) => fLine(pnum(part, 'reach', 2.5), 0xff6b6b) }),
  CWD2({ id: 'cw_onoff_imp', label: 'On-Off Imp', touch: 'HX', size: [0.9, 1.1, 0.9], tags: ['ghost', 'toggle', 'timer', 'gate', 'phase'],
    description: 'Imp with a lever on its belt: solid and harmful while the lever is up, a passable ghost while it is down. Flickers for half a second before it switches. Can walk a route.',
    props: { on: CN3('Solid (s)', 2, 0.2, 20, 0.1, 'Time solid'), off: CN3('Ghost (s)', 2, 0.2, 20, 0.1, 'Time passable'), ...routeProps(6), speed: CN3('Walk speed (m/s)', 0, 0, 10, 0.1, '0 = stays put; otherwise walks the route') },
    buildMesh: (part, kit) => buildImp(kit), create: (part, ctx) => new OnOffImp(part, ctx), editorGizmo: (part) => (pnum(part, 'speed', 0) > 0 ? gRoute(part, 0x7fd3ff) : gCircle(.45,.07,0x7fd3ff)) }),
  CWD2({ id: 'cw_flipshell', label: 'Flipshell', touch: 'HP', size: [1.2, 0.8, 1.2], tags: ['turtle', 'flip', 'spikes', 'platform'],
    description: 'Wind-up turtle walking back and forth that rolls over on a timer: smooth shell up (ride it) or spiky belly up (avoid it). It wobbles before each flip.',
    props: { range: CN3('Walk distance (m)', 5, 0.5, 30, 0.5, 'Back-and-forth distance'), speed: CN3('Speed (m/s)', 1.5, 0.2, 8, 0.1, 'Walking speed'), flip: CN3('Flip every (s)', 2, 0.5, 20, 0.1, 'Seconds per side'), startUp: S('Starts', ['smooth', 'spike'], 'smooth', 'Which side is up at the start') },
    colliders: () => [box(1.0, 0.2, 1.1, [0, 0.62, 0])],
    buildMesh: (part, kit) => buildFlipshell(kit), create: (part, ctx) => new Flipshell(part, ctx), editorGizmo: (part) => fLine(pnum(part, 'range', 5)) }),
  CWD2({ id: 'cw_swellfish', label: 'Swellfish', touch: 'BH', size: [1, 1, 1], bounce: 3, tags: ['puffer', 'fish', 'inflate', 'gate'],
    description: 'Puffer that floats in place and inflates on a timer. Small: a bouncy cushion. Big: spikes everywhere. Gulps air just before it swells.',
    props: { big: CN3('Big radius (m)', 1.6, 0.6, 4, 0.1, 'Size when inflated'), small: CN3('Small time (s)', 2, 0.2, 20, 0.1, 'Time small and safe'), hold: CN3('Big time (s)', 1, 0, 20, 0.1, 'Time fully inflated') },
    buildMesh: (part, kit) => buildSwellfish(kit), create: (part, ctx) => new Swellfish(part, ctx), editorGizmo: (part) => gCircle(pnum(part, 'big', 1.6), 0.5, 0xff6b6b) }),
  CWD2({ id: 'cw_huffkin', label: 'Huffkin', touch: 'X', size: [1.3, 1.5, 1.6], scaleMode: 'none', tags: ['kettle', 'jet', 'fire', 'frost', 'wind', 'water', 'turret'],
    description: 'Kettle idol that breathes a jet on a timer. Fire and frost jets hurt; wind and water jets push you. It can turn a set angle after each breath or sweep slowly.',
    props: { element: S('Jet', ['fire', 'frost', 'wind', 'water'], 'fire', 'Fire / frost hurt. Wind / water push'), length: CN3('Jet length (m)', 4, 0.5, 20, 0.25, 'Reach of the jet'), on: CN3('Breath (s)', 1.5, 0.1, 10, 0.1, 'Time the jet is on'), off: CN3('Pause (s)', 1.5, 0.1, 10, 0.1, 'Time between breaths (glows for the last 0.5 s)'), turn: CN3('Turn per breath', 0, -180, 180, 15, 'Degrees it turns after each cycle (90 = four directions)'), sweep: CN3('Sweep (deg/s)', 0, -180, 180, 5, 'Constant turning speed instead (0 = off)') },
    colliders: () => [cyl(0.6, 1.4, [0, 0, 0])],
    buildMesh: (part, kit) => buildHuffkin(kit, part), create: (part, ctx) => new Huffkin(part, ctx), editorGizmo: (part) => { const g = fLine(pnum(part, 'length', 4) + 0.85, 0xff6b6b); g.position.y = 0.5; return g; } }),
  CWD2({ id: 'cw_metrognome', label: 'Metrognome', touch: 'S', size: [0.8, 1.6, 0.8], tags: ['gnome', 'beat', 'program', 'grid', 'metronome'],
    description: 'Gnome with a metronome hat that does one program letter per beat: F step, B back, L / R turn, J hop, W wait, A spike burst one cell ahead (it ticks first).',
    props: { program: T('Program', 'FFJFWRR', 'Letters F B L R J W A, repeated. A program that does not return home plays back and forth'), cell: CN3('Cell (m)', 1, 0.25, 4, 0.25, 'Length of one step'), stepTime: CN3('Step time (s)', 0.6, 0.15, 3, 0.05, 'Seconds per letter (Timing = Beat: one beat per letter)') },
    buildMesh: (part, kit) => buildGnome(kit), create: (part, ctx) => new Metrognome(part, ctx),
    editorGizmo: (part) => { const prog = String(part.props?.program ?? 'FFJFWRR').toUpperCase(), c = pnum(part, 'cell', 1), dirs = [[0, 1], [1, 0], [0, -1], [-1, 0]]; let x = 0, z = 0, h = 0; const pts = [[0, 0.1, 0]]; for (let rep = 0; rep < 4; rep++) { for (const ch of prog) { if (ch === 'L') h = (h + 1) % 4; if (ch === 'R') h = (h + 3) % 4; if (ch === 'F' || ch === 'J') { x += dirs[h][0]; z += dirs[h][1]; } if (ch === 'B') { x -= dirs[h][0]; z -= dirs[h][1]; } pts.push([x * c, 0.1, z * c]); } if (!x && !z && !h) break; } return gLine(pts); } }),
  CWD2({ id: 'cw_lighthouse', label: 'Lighthouse Eye', touch: 'X', size: [1.2, 2.9, 1.2], scaleMode: 'none', tags: ['searchlight', 'beam', 'stealth', 'alarm', 'eye'],
    description: 'Eyeball lamp on a post turning a beam of light. Stay in the beam longer than the grace time and it triggers: hurt, send you back to the checkpoint, pulse an alarm channel or wake enemies. Walls cast safe shadows.',
    props: { rate: CN3('Turn speed (deg/s)', 45, -360, 360, 5, 'Negative turns the other way'), arc: CN3('Sweep arc', 0, 0, 360, 5, '0 = turns all the way round. Otherwise sweeps back and forth over this many degrees'), width: CN3('Beam width', 30, 5, 120, 1, 'Degrees'), length: CN3('Beam length (m)', 8, 1, 40, 0.5, 'Reach'),
      effect: S('When it spots you', ['hurt', 'checkpoint', 'signal', 'wake'], 'hurt', 'Hurt; Checkpoint (back to last checkpoint); Signal (pulse the channel only); Wake (fire the alarm rule trigger)'), channel: CH('Alarm channel'), grace: CN3('Grace (s)', 0.3, 0, 3, 0.05, 'How long you can be in the beam before it reacts') },
    colliders: () => [cyl(0.35, 2.4, [0, 0, 0])],
    buildMesh: (part, kit) => buildLighthouse(kit, part), create: (part, ctx) => new LighthouseEye(part, ctx),
    editorGizmo: (part) => { const L = pnum(part, 'length', 8), w = pnum(part, 'width', 30) * DEG / 2, arc = pnum(part, 'arc', 0) * DEG, pts = [[0, 0.1, 0]], a0 = arc > 0 ? -arc / 2 - w : -Math.PI, a1 = arc > 0 ? arc / 2 + w : Math.PI; for (let i = 0; i <= 32; i++) { const a = a0 + (a1 - a0) * i / 32; pts.push([Math.sin(a) * L, 0.1, Math.cos(a) * L]); } pts.push([0, 0.1, 0]); return gLine(pts, 0xfff3a0); } }),
  CWD2({ id: 'cw_spitpod', label: 'Spitpod', touch: 'X', size: [1.4, 1.6, 1.4], scaleMode: 'none', bounce: 3, tags: ['plant', 'shooter', 'seeds', 'stepping stones', 'pattern'],
    description: 'Pod plant that spits a seed along its facing every cycle. Seeds fly straight (or in a fixed lob) for the range. Thorny seeds hurt; golden seeds are bouncy stepping stones. A pattern like x.x.xx.. sets bursts (one letter per half cycle).',
    props: { period: CN3('Every (s)', 2, 0.25, 20, 0.05, 'Seconds between seeds (half that per pattern letter)'), pattern: T('Pattern', '', 'x = spit, . = skip, one letter per half cycle (empty = every cycle)'), shotSpeed: CN3('Seed speed (m/s)', 5, 0.5, 30, 0.5, 'Flight speed'), range: CN3('Range (m)', 12, 1, 60, 0.5, 'Flight distance'), arc: B('Lob', false, 'On: seeds fly a fixed arc and land exactly at the range'), seedTouch: S('Seeds', ['H', 'B'], 'H', 'H: thorny seeds hurt. B: golden seeds you can bounce on') },
    colliders: () => [cyl(0.6, 1.4, [0, 0, 0])],
    buildMesh: (part, kit) => buildSpitpod(kit), create: (part, ctx) => new Spitpod(part, ctx),
    editorGizmo: (part) => { const R = pnum(part, 'range', 12), lob = !!part.props?.arc, pts = []; for (let i = 0; i <= 24; i++) { const u = i / 24; pts.push([0, 0.75 + (lob ? Math.max(1.5, R * 0.35) * 4 * u * (1 - u) - 0.75 * u : 0), 0.75 + R * u]); } return gLine(pts, 0xffd23f); } }),
  CWD2({ id: 'cw_spit_seed', label: 'Spit Seed', touch: 'H', hidden: true, size: [0.6, 0.6, 0.6], description: 'Seed spat by a Spitpod.', buildMesh: (part, kit) => buildSeed(kit, part), create: (part, ctx) => new SpitSeed(part, ctx) }),
  CWD2({ id: 'cw_arcfin', label: 'Arcfin', touch: 'BH', size: [0.8, 0.7, 1.3], bounce: 3, tags: ['fish', 'leap', 'water', 'arch', 'bridge'],
    description: 'Silver fish that leaps from its spot to a point ahead on a fixed arc, then swims back under the surface. Its back is a springboard near the top of the arc; its snout hurts. Phase a few for a moving arch.',
    props: { span: CN3('Leap length (m)', 6, 1, 30, 0.5, 'Distance from take-off to landing'), height: CN3('Leap height (m)', 3, 0.5, 12, 0.25, 'Apex of the arc'), under: CN3('Swim back (s)', 1.8, 0.2, 10, 0.1, 'Time under the surface (air time is 1.2 s)') },
    buildMesh: (part, kit) => buildArcfin(kit), create: (part, ctx) => new Arcfin(part, ctx),
    editorGizmo: (part) => { const S2 = pnum(part, 'span', 6), H = pnum(part, 'height', 3), pts = []; for (let i = 0; i <= 24; i++) { const u = i / 24; pts.push([0, 0.35 + H * 4 * u * (1 - u), S2 * u]); } return gLine(pts); } }),
  CWD2({ id: 'cw_bellyjelly', label: 'Bellyjelly', touch: 'BH', size: [1, 1.2, 1], bounce: 3.5, tags: ['jellyfish', 'water', 'pulse', 'springboard'],
    description: 'Bell jellyfish that pulses up quickly and sinks back slowly. The bell is a springboard; the tentacles below sting.',
    props: { rise: CN3('Rise (m)', 2, 0.2, 10, 0.25, 'How high each pulse lifts it'), period: CN3('Period (s)', 3, 0.8, 20, 0.1, 'Seconds per pulse (a quarter of it rising, at most 0.6 s)') },
    buildMesh: (part, kit) => buildJelly(kit), create: (part, ctx) => new Bellyjelly(part, ctx), editorGizmo: (part) => gLine([[0, 1, 0], [0, 1 + pnum(part, 'rise', 2), 0]]) }),
  CWD2({ id: 'cw_snapclam', label: 'Snapclam', touch: 'PH', size: [2.8, 1.6, 2.8], scaleMode: 'none', tags: ['clam', 'pearl', 'platform', 'snap', 'trap'],
    description: 'A giant clam opens, rattles, then snaps shut. Step inside to collect a coin or gem. The pearl is decorative. Get out before the snap or it hurts and throws you out. The closed shell is a platform.',
    props: { open: CN3('Open (s)', 2, 0.3, 20, 0.1, 'Time fully open'), shut: CN3('Shut (s)', 2, 0.3, 20, 0.1, 'Time closed'), holds: S('Holds', ['pearl', 'coin', 'gem', 'none'], 'pearl', 'Pearl: just a decoration. Coin / Gem: a real pickup placed inside') },
    colliders: () => [cyl(1.3, 0.5, [0, 0, 0]), box(2.4, 0.6, 2.4, [0, 0.5, 0])],
    buildMesh: (part, kit) => buildClam(kit, part), create: (part, ctx) => new Snapclam(part, ctx), editorGizmo: () => gCircle(1.25, 0.6, 0xff6b6b) }),
  CWD2({ id: 'cw_lungeel', label: 'Lungeel', touch: 'H', size: [1.4, 1.4, 0.5], tags: ['eel', 'hole', 'lunge', 'wall', 'water', 'gate'],
    description: 'Eel hiding in a rock hole. Bubbles rise for 0.6 s, then it lunges straight out, holds and slides back. Works in or out of water.',
    props: { reach: CN3('Reach (m)', 4, 0.5, 12, 0.25, 'How far it lunges'), period: CN3('Period (s)', 3.5, 2.2, 30, 0.1, 'Seconds per lunge (2.1 s of it is the lunge itself)') },
    buildMesh: (part, kit) => buildLungeel(kit), create: (part, ctx) => new Lungeel(part, ctx), editorGizmo: (part) => { const g = fLine(pnum(part, 'reach', 4), 0xff6b6b); g.position.y = 0.6; return g; } }),
  CWD2({ id: 'cw_mirrormite', label: 'Mirrormite', touch: 'H', reactive: true, size: [0.9, 0.9, 0.9], tags: ['mask', 'mirror', 'puzzle', 'copy'],
    description: 'Two-faced mask bug that moves only when you move: your sideways steps mirrored across its axis, inside its zone. Hops when you jump. Stop moving and it stops too. With Soft on you can stomp it.',
    props: { axis: S('Mirror axis', ['x', 'z', 'both', 'none'], 'x', 'Which of your movements it reverses (in its own frame): x side to side, z forward/back, both, or none (copies you)'), gain: CN3('Gain', 1, 0, 3, 0.1, 'Its speed as a multiple of yours'), mirrorJump: B('Mirror jumps', true, 'Hops when you jump'), soft: B('Soft (stompable)', false, 'On: it can be stomped'), zoneWidth: CN3('Zone width (m)', 8, 0.5, 60, 0.5, 'Its territory, side to side'), zoneDepth: CN3('Zone depth (m)', 8, 0.5, 60, 0.5, 'Its territory, front to back') },
    buildMesh: (part, kit) => buildMirrormite(kit), create: (part, ctx) => new Mirrormite(part, ctx),
    editorGizmo: (part) => { const w = pnum(part, 'zoneWidth', 8) / 2, d = pnum(part, 'zoneDepth', 8) / 2; return gLine([[-w, 0.1, -d], [w, 0.1, -d], [w, 0.1, d], [-w, 0.1, d]], 0xb08aff, true); } }),
  CWD2({ id: 'cw_hopsync', label: 'Hopsync', touch: 'SP', reactive: true, size: [1, 1, 1], tags: ['frog', 'drum', 'jump', 'puzzle', 'platform'],
    description: 'Drum-frog that stands still until you jump, then hops to the next point of its route (evenly spaced stops). With Flat head on it is a platform you can ride by jumping.',
    props: { ...routeProps(8), hops: CN3('Stops', 6, 2, 64, 1, 'Number of evenly spaced stops on the route'), repeat: S('At the end', ['pingpong', 'loop'], 'pingpong', 'Open routes: turn back, or jump back to the first stop'), perJump: CN3('Hops per jump', 1, 1, 8, 1, 'Stops it advances for each jump you make'), flatHead: B('Flat head (platform)', false, 'On: a wide drum head you can ride; it never hurts') },
    colliders: (part) => (part?.props?.flatHead ? [box(1.3, 0.16, 1.3, [0, 0.82, 0])] : []),
    buildMesh: (part, kit) => buildHopsync(kit, part), create: (part, ctx) => new Hopsync(part, ctx), editorGizmo: (part) => gRoute(part, 0x7fd3ff) }),
  CWD2({ id: 'cw_bashful_blot', label: 'Bashful Blot', touch: 'HX', reactive: true, size: [1, 1.2, 1], tags: ['ghost', 'ink', 'shy', 'look', 'puzzle'],
    description: 'Shy ink ghost: it drifts toward you only while you are facing away from it, and freezes with its hands over its eyes the moment you face it. Never strays past its leash from home.',
    props: { speed: CN3('Speed (m/s)', 2.5, 0.2, 10, 0.1, 'Drift speed'), leash: CN3('Leash (m)', 12, 1, 60, 0.5, 'How far from home it may go'), look: S('Facing means', ['facing', 'camera'], 'facing', 'Facing: where the hero faces. Camera: where the camera looks') },
    buildMesh: (part, kit) => buildBlot(kit), create: (part, ctx) => new BashfulBlot(part, ctx), editorGizmo: (part) => gCircle(pnum(part, 'leash', 12), 0.1, 0xb08aff) }),
  CWD2({ id: 'cw_afterimp', label: 'Afterimp', touch: 'HX', reactive: true, size: [1, 1.9, 1], scaleMode: 'none', tags: ['copy', 'echo', 'replay', 'puzzle', 'zone'],
    description: 'Signpost that records you inside its zone: after the delay a scribbled copy of you replays your exact path, then another, up to the count. Touching a copy hurts. Leaving the zone (or the end channel pulsing) erases them.',
    props: { delay: CN3('Delay (s)', 2, 0.3, 10, 0.1, 'How far behind you each copy runs'), count: CN3('Copies', 3, 1, 6, 1, 'Copies, each one delay further behind'), zoneWidth: CN3('Zone width (m)', 16, 1, 80, 1, 'Recording zone around the signpost'), zoneDepth: CN3('Zone depth (m)', 16, 1, 80, 1, 'Recording zone around the signpost'), zoneHeight: CN3('Zone height (m)', 8, 1, 40, 1, 'Height of the zone'), end: CH('End channel', '', 'When this channel pulses the copies vanish until you leave and re-enter') },
    buildMesh: (part, kit) => buildAfterimpZone(kit, part), create: (part, ctx) => new Afterimp(part, ctx),
    editorGizmo: (part) => { const w = pnum(part, 'zoneWidth', 16) / 2, d = pnum(part, 'zoneDepth', 16) / 2; return gLine([[-w, 0.1, -d], [w, 0.1, -d], [w, 0.1, d], [-w, 0.1, d]], 0xb08aff, true); } }),
];

// =====================================================================================================================
// 8. Showcase: "Challenge Course Pack" (6 short courses). Each uses the course gates (timer, medals, ghost, instant retry)
//    and a different family of parts. Listed through getSpecialShowcases once the integrator adds 'challengeShowcase'.
// =====================================================================================================================
function courseLevel(name, sky, build, extra = {}) {
  const P = []; let n = 0; const tag = name.toLowerCase().replace(/[^a-z]+/g, '').slice(0, 6);
  const add = (type, pos, o = {}) => { const p = { id: tag + ++n, type, pos, rot: 0, yaw: o.yaw || 0, scale: o.scale || [1, 1, 1], props: o.props || {} }; P.push(p); return p; };
  build(add);
  return { version: 1, name, franchise: 'meadow', settings: { sky, killY: -14, timeLimit: 0, gravity: 1, ...(extra.settings || {}) }, ext: extra.ext || {}, parts: P };
}
const slab = (add, x, z, sx, sz, y = 0) => add('ground_slab', [x, y, z], { scale: [sx, 1, sz] });
function buildChallengeShowcase() {
  const L = [];
  // 1 Saw Sprint: saws on every kind of track, a split, a goal gate
  L.push(courseLevel('Saw Sprint', 'day', (add) => {
    slab(add, 0, 4, 1.5, 2); slab(add, 0, 20, 1.5, 2); slab(add, 0, 34, 0.6, 1.5); slab(add, 0, 45, 1.5, 1);
    add('start', [0, 1, 0]); add('ch_start_gate', [0, 1, 3], { props: { course: 'Saw Sprint', clear: 'reach', startOn: 'cross' } });
    add('ch_course_sign', [-4.4, 1, 5], { yaw: 160, props: { text: 'Saw Sprint|Saws never change their timing.|Learn them, then go for gold!', course: 'Saw Sprint' } });
    add('ch_record_board', [4.4, 1, 5], { yaw: 200, props: { course: 'Saw Sprint' } }); add('ch_ghost_lamp', [-5, 1, 1], { props: { course: 'Saw Sprint' } });
    add('ch_groove_saw', [-4, 1, 8], { yaw: 90, props: { length: 8, speed: 5 } }); add('ch_groove_saw', [4, 1, 11], { yaw: -90, props: { length: 8, speed: 5, phase: 0.5 } });
    add('ch_saw_ring', [0, 1, 17], { props: { radius: 3.4, count: 3, period: 4 } });
    add('ch_split_gate', [0, 1, 22], { props: { course: 'Saw Sprint' } });
    add('ch_path_saw', [-4, 1, 25], { yaw: 90, props: { shape: 'line', length: 8, speed: 5 } }); add('ch_hopping_saw', [4, 1, 27], { yaw: -90, props: { length: 8, hopLen: 2, hop: 2 } });
    add('ch_saw_pendulum', [0, 1, 31], { yaw: 90, props: { length: 4, angle: 50, period: 2.6 } }); add('ch_saw_pendulum', [0, 1, 36], { yaw: 90, props: { length: 4, angle: 50, period: 2.6, phase: 0.5 } });
    add('ch_wall_saw', [2.5, 1, 33.5], { yaw: -90, props: { length: 3, speed: 2 } });
    add('ch_goal_gate', [0, 1, 46], { props: { course: 'Saw Sprint' } });
    for (const z of [9.5, 14, 20, 24, 29, 38]) add('coin', [0, 1.6, z]);
  }));
  // 2 Beat Street: beat blocks, spikes, lift and gate on a 100 BPM conductor
  L.push(courseLevel('Beat Street', 'sunset', (add) => {
    slab(add, 0, 2, 1, 1); slab(add, 0, 30, 1, 1); slab(add, 0, 46, 1, 1, 2);
    add('start', [0, 1, 0]); add('ch_start_gate', [0, 1, 3.4], { props: { course: 'Beat Street', clear: 'reach', width: 5 } });
    add('ch_beat_conductor', [-3, 1, 1], { props: { bpm: 100, channel: '' } }); add('ch_record_board', [3.2, 1, 1], { yaw: 200, props: { course: 'Beat Street' } });
    // red / blue stepping blocks over the gap z 6..26
    const lanes = ['ch_beat_red', 'ch_beat_blue', 'ch_beat_red', 'ch_beat_blue', 'ch_beat_yellow', 'ch_beat_green', 'ch_beat_yellow', 'ch_beat_green'];
    lanes.forEach((t, i) => add(t, [i % 2 ? 0.8 : -0.8, 0.4, 7.5 + i * 2.5], { props: { width: 2, depth: 2 } }));
    add('ch_beat_spikes', [0, 1, 28], { props: { width: 6, depth: 2, pattern: 'x...' } }); add('ch_beat_flame', [-2, 1, 31.5], { props: { pattern: 'x.x.', height: 2.5 } }); add('ch_beat_flame', [2, 1, 31.5], { props: { pattern: '.x.x', height: 2.5 } });
    add('ch_beat_lift', [0, 1, 36], { props: { width: 2.4, steps: 3, step: 0.8 } }); add('ch_beat_gate', [0, 3, 41], { props: { pattern: 'oxxx', width: 3 } }); add('ch_beat_pad', [3.5, 1, 33], { props: { small: 2, big: 5 } });
    add('ch_goal_flag', [0, 3, 47], { props: { course: 'Beat Street', height: 6 } });
  }, { settings: { bpm: 100 } }));
  // 3 Laser Lab: no-hit run through beams, a sequence, a laser floor and a sweeper
  L.push(courseLevel('Laser Lab', 'night', (add) => {
    slab(add, 0, 8, 0.75, 3); slab(add, 0, 32, 0.75, 3);
    add('start', [0, 1, 0]); add('ch_start_gate', [0, 1, 2], { props: { course: 'Laser Lab', clear: 'nohit', width: 5 } });
    add('ch_course_sign', [-2.4, 1, 0.5], { yaw: 150, props: { course: 'Laser Lab' } });
    add('ch_laser', [0, 1, 6], { props: { width: 5.6, count: 2, spacing: 1.2, period: 2.4 } }); add('ch_laser', [0, 1, 9], { props: { width: 5.6, height: 0.5, period: 2.4, phase: 0.5 } });
    add('ch_laser_sequence', [0, 1, 12], { props: { count: 5, gap: 1.6, width: 5.6, pattern: 'wave', period: 0.8 } });
    add('ch_split_gate', [0, 1, 21], { props: { course: 'Laser Lab', width: 5.6 } });
    add('ch_laser_floor', [0, 1, 26], { props: { cols: 3, rows: 4, cell: 1.6, pattern: 'rows', period: 1.2 } });
    add('ch_laser_sweep', [0, 1, 34], { props: { length: 2.8, height: 0.6, period: 3.5 } }); add('ch_tripwire', [0, 1, 39], { props: { width: 5.6, height: 1.8, effect: 'signal', channel: 'lab_alarm' } });
    add('ch_laser_scanner', [-2.8, 1, 40.5], { yaw: 0, props: { length: 2.5, width: 5.6, speed: 1.2 } });
    add('ch_goal_gate', [0, 1, 44], { props: { course: 'Laser Lab', width: 5 } });
  }));
  // 4 Clock Tower: a vertical climb past crushers, a sequence stair, rope ladder and wall saws
  L.push(courseLevel('Clock Tower', 'day', (add) => {
    slab(add, 0, 4, 1.5, 1.5); add('block', [4, 1, 10], { scale: [2, 4, 2] }); add('block', [-2, 1, 14], { scale: [3, 7, 1.5] });
    add('start', [0, 1, 0]); add('ch_start_gate', [0, 1, 2], { props: { course: 'Clock Tower', clear: 'reach' } });
    add('ch_piston_steps', [-4, 1, 4], { props: { count: 4, width: 2, step: 0.9, hold: 2 } });
    add('ch_crusher', [0, 1, 7], { props: { height: 4, size: 2.4, period: 3 } }); add('ch_piston_column', [4, 1, 6.5], { props: { height: 3.6, size: 2, up: 1.5, down: 1.2 } });
    add('ch_rope_ladder', [4, 5, 11.2], { yaw: 180 }); add('ch_seq_stair', [-2, 5, 8], { props: { count: 8, radius: 2.6, rise: 0.9, turn: 40, show: 4, period: 0.7 } });
    add('ch_wall_saw', [0.6, 1, 15.6], { yaw: 180, props: { length: 5, speed: 2 } });
    add('ch_goal_flag', [-2, 8, 14], { props: { course: 'Clock Tower', height: 4, bonus: 500 } });
  }));
  // 5 Gem Garden: clear every gem ring, timer bell and hoop chain, then reach the goal
  L.push(courseLevel('Gem Garden', 'day', (add) => {
    slab(add, 0, 8, 2.5, 3);
    add('start', [0, 1, -3]); add('ch_start_gate', [0, 1, -1], { props: { course: 'Gem Garden', clear: 'gems', startOn: 'cross', width: 8 } });
    add('ch_course_sign', [-5, 1, -2], { yaw: 160, props: { course: 'Gem Garden' } });
    add('ch_gem_ring', [-5, 1, 6], { props: { count: 8, pattern: 'circle', spread: 3, seconds: 9 } });
    add('ch_timer_bell', [5, 1, 4], { props: { set: 'garden', seconds: 10 } }); for (const [x, z] of [[8, 8], [8, 13], [3, 16], [-2, 18], [9, 19]]) add('ch_timer_coin', [x, 1, z], { props: { set: 'garden' } });
    [[-6, 12], [-3, 16], [0, 13]].forEach(([x, z], i) => add('ch_hoop', [x, 1, z], { yaw: 45 * i, props: { set: 'gardenhoops', order: i + 1, gap: 6 } }));
    add('cw_bobwing', [-8, 2.2, 15], { props: { amp: 0.8, period: 2.4 } }); add('cw_hopsync', [4, 1, 10], { yaw: 90, props: { shape: 'line', length: 5, hops: 4, flatHead: true } });
    add('ch_goal_gate', [0, 1, 20], { props: { course: 'Gem Garden', width: 8 } });
  }));
  // 6 Clockwork Alley: the obstacle-course enemies as timing gates and bridges
  L.push(courseLevel('Clockwork Alley', 'sunset', (add) => {
    slab(add, 0, 6, 1, 2); slab(add, 0, 30, 1, 2); slab(add, 0, 50, 1, 1.5);
    add('start', [0, 1, 0]); add('ch_start_gate', [0, 1, 2], { props: { course: 'Clockwork Alley', clear: 'reach', width: 6 } });
    add('cw_swellfish', [0, 1.4, 6], { props: { big: 1.8, small: 1.6, hold: 1 } }); add('cw_onoff_imp', [-2.4, 1, 10], { props: { on: 1.5, off: 1.5 } }); add('cw_onoff_imp', [2.4, 1, 10], { props: { on: 1.5, off: 1.5, phase: 0.5 } });
    add('cw_peekaboo', [-4, 1, 13], { yaw: 90, props: { reach: 3.5 } }); add('ch_jump_block_red', [0, 0.6, 16], { props: { width: 2, depth: 2 } }); add('ch_jump_block_blue', [0, 0.6, 19], { props: { width: 2, depth: 2 } });
    for (let i = 0; i < 3; i++) add('cw_bobwing', [0, 1.4, 21.5 + i * 2.2], { props: { amp: 0.7, period: 2.4, phase: i / 3 } });
    add('ch_split_gate', [0, 1, 26], { props: { course: 'Clockwork Alley', width: 6 } });
    add('cw_metrognome', [-2, 1, 29], { yaw: 90, props: { program: 'FFFFAWRRFFFFAWRR', stepTime: 0.5 } }); add('cw_lungeel', [3.9, 1, 33], { yaw: -90, props: { reach: 4, period: 3 } });
    add('cw_mirrormite', [0, 1, 36], { props: { axis: 'x', zoneWidth: 6, zoneDepth: 3 } }); add('cw_flipshell', [-2, 1, 41], { yaw: 90, props: { range: 4, speed: 1.2, flip: 2 } });
    add('cw_spitpod', [3.8, 1, 45], { yaw: -90, props: { period: 1.6, range: 8, shotSpeed: 4, seedTouch: 'B', arc: false } });
    add('ch_goal_gate', [0, 1, 52], { props: { course: 'Clockwork Alley', width: 6 } });
  }));
  return L;
}
let _chShow = null;
export const challengeShowcase = () => (_chShow ||= buildChallengeShowcase());
// starter template for makers (one start + goal + sign + board), used by tests and docs
export const challengeStarter = () => courseLevel('My Course', 'day', (add) => {
  slab(add, 0, 8, 1.5, 3); add('start', [0, 1, 0]); add('ch_start_gate', [0, 1, 3], { props: { course: '' } }); add('ch_course_sign', [-4, 1, 4], { yaw: 160 });
  add('ch_record_board', [4.4, 1, 4], { yaw: 200 }); add('ch_crusher', [0, 1, 10]); add('ch_spin_bar', [0, 1, 15]); add('ch_goal_gate', [0, 1, 19]);
});

export default [...COURSE_DEFS, ...SAW_DEFS, ...CRUSH_DEFS, ...LASER_DEFS, ...SPIN_DEFS, ...BLOCK_DEFS, ...CW_DEFS];
