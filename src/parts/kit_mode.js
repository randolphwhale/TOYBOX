// Wave 4K kit 'mode' palette parts (prefix md_; CONTRACTS3.md 21). Owner: k2_mode. The body of the 'mode' pack (assets/kit-mode.js); the
// app keeps stubs (src/packs/manifest.gen.js) and the rule / editor / template registrations in the head src/packs/heads/mode.js.
// Runtime: every def's create() hands over to ctx.kits.mode.create(part, ctx) (src/kits/mode/parts.js); never import src/kits/** here.
//
// Parts (15):
//   zones     md_goal_zone (Finish Zone: reach it to win, or score when the mode is not "reach the goal"), md_score_zone (net / hoop /
//             pad; team Player or Rival; balls, props, the hero or enemies score), md_capture_point (stand in it to own it; owned
//             points tick score), md_bumper_scorer (pinball bumper that scores and feeds combos), md_guard_target (Guard Core:
//             enemies chip its HP; "protect the target" loses when it falls)
//   waves     md_spawner (Wave Spawner: wave table, cap on the field, path, difficulty ramp, endless loop, rewards)
//   economy   md_producer (makes goods over time; walk through to pick up), md_seller (sells what you carry for the currency),
//             md_upgrade_station (spend currency: speed / capacity / value / a helper that picks for you)
//   HUD       md_hud_counter, md_hud_timer, md_hud_bar, md_hud_message, md_hud_icon_row (bound to rule counters; placed with anchors in
//             the HUD layout panel; drawn on screen in play, a small screen card in the editor)
// Export modeShowcase: the four template levels (Pebble Ring Siege, Goal Rush, Bumper Bash, Berry Market).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { cyl, box } from '../collision/shapes.js';
import { ANCHORS, ANCHOR_LABEL, MD_ICON_IDS, arenaLevel, sportsLevel, scoreLevel, tycoonLevel } from '../packs/heads/mode.js';
import '../packs/heads/mode.js';
import { ENDS_PALETTE, finishZoneCols, finishZoneMesh } from '../gfx/endModels.js';
import { drawSignText } from '../gfx/signText.js';

const TAU = Math.PI * 2;
const num = (part, k, d) => { const v = part?.props?.[k]; return v === '' || v == null || !Number.isFinite(+v) ? d : +v; };
const str = (part, k, d) => { const v = part?.props?.[k]; return typeof v === 'string' && v !== '' ? v : d; };
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const N = (label, def, min, max, step, tip) => ({ type: 'number', label, default: def, min, max, step, tip });
const S = (label, options, def, tip) => ({ type: 'select', label, options, default: def, tip });
const T = (label, def, tip, placeholder) => ({ type: 'text', label, default: def, tip, placeholder });
const B = (label, def, tip) => ({ type: 'bool', label, default: def, tip });
const C = (label, def, tip) => ({ type: 'color', label, default: def, tip });
export const colorOf = (v, d) => { if (typeof v === 'number' && Number.isFinite(v)) return v >>> 0; if (typeof v === 'string' && /^#?[0-9a-f]{6}$/i.test(v.trim())) return parseInt(v.trim().replace('#', ''), 16); return d; };
const lighten = (c, k) => { const col = new THREE.Color(c); col.lerp(new THREE.Color(0xffffff), k); return col.getHex(); };
const darken = (c, k) => { const col = new THREE.Color(c); col.multiplyScalar(1 - k); return col.getHex(); };
const glow = (c, i = 0.9) => ({ emissive: c, emissiveIntensity: i });
export const MD_COL = { player: 0xffc61a, rival: 0xff4d5a, neutral: 0xc9d3ee, ink: 0x22283e, steel: 0xb8c2cf, dark: 0x3a4058, wood: 0xb5793f, woodDark: 0x7a4e2a, grass: 0x5cbf4a, cream: 0xfff3d6 };
export const teamColor = (t) => (t === 'rival' ? MD_COL.rival : t === 'none' ? MD_COL.neutral : MD_COL.player);

// ------------------------------------------------------------------ merged mesh builder (one mesh per colour + material options)
class MB {
  constructor() { this.parts = new Map(); }
  add(geo, color, o) { const key = String(color) + '|' + (o ? JSON.stringify(o) : ''); let e = this.parts.get(key); if (!e) { e = { color, o, geos: [] }; this.parts.set(key, e); } e.geos.push(geo); return this; }
  _x(g, x, y, z, rx = 0, ry = 0, rz = 0) { if (rx) g.rotateX(rx); if (ry) g.rotateY(ry); if (rz) g.rotateZ(rz); g.translate(x, y, z); return g; }
  box(w, h, d, x, y, z, c, ry = 0, o) { return this.add(this._x(new THREE.BoxGeometry(w, h, d), x, y, z, 0, ry, 0), c, o); }
  cyl(rt, rb, h, x, y, z, c, seg = 20, o, rx = 0, rz = 0) { return this.add(this._x(new THREE.CylinderGeometry(rt, rb, h, seg), x, y, z, rx, 0, rz), c, o); }
  ball(r, x, y, z, c, seg = 14, o) { return this.add(this._x(new THREE.SphereGeometry(r, seg, Math.max(6, (seg * 0.7) | 0)), x, y, z), c, o); }
  cone(r, h, x, y, z, c, seg = 12, o, rx = 0, rz = 0) { return this.add(this._x(new THREE.ConeGeometry(r, h, seg), x, y, z, rx, 0, rz), c, o); }
  torus(R, r, x, y, z, c, rx = 0, ry = 0, seg = 28, o, arc = TAU) { return this.add(this._x(new THREE.TorusGeometry(R, r, 8, seg, arc), x, y, z, rx, ry, 0), c, o); }
  build(kit, target) {
    const g = target || new THREE.Group();
    for (const e of this.parts.values()) {
      if (!e.geos.length) continue;
      const list = e.geos.map((q) => { for (const k of Object.keys(q.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') q.deleteAttribute(k); return q; });
      const geos = list.every((q) => q.index) ? list : list.map((q) => (q.index ? q.toNonIndexed() : q));
      const geo = geos.length === 1 ? geos[0] : mergeGeometries(geos, false); if (!geo) continue;
      g.add(kit.mesh(geo, e.color, e.o));
    }
    this.parts.clear(); return g;
  }
}
const grp = (...c) => { const g = new THREE.Group(); for (const o of c) if (o) g.add(o); return g; };
const at = (o, x = 0, y = 0, z = 0) => { o.position.set(x, y, z); return o; };

// ------------------------------------------------------------------ canvas label plates (node-safe: plain colour without a DOM)
const hasDom = () => typeof document !== 'undefined' && !!document.createElement && !document.__qaStub;
const TEX = new Map(); const PLATE_MAT = new WeakMap();
function labelTex(text, fg = '#ffffff', bg = '#22283e', w = 256, h = 96) {
  const key = [text, fg, bg, w, h].join('|'); if (TEX.has(key)) return TEX.get(key);
  let tex = null;
  if (hasDom()) {
    try {
      const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
      g.fillStyle = bg; g.fillRect(0, 0, w, h);
      // the shared sign text layout (src/gfx/signText.js): wrap, fit, an ellipsis when it still does not fit; never past the edge
      g.textBaseline = 'middle'; drawSignText(g, text, { x: w * 0.05, y: h * 0.06, w: w * 0.9, h: h * 0.88 }, { max: Math.floor(h * 0.62), min: 12, weight: 900, ink: fg });
      tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; tex.userData.shared = true;
    } catch (e) { tex = null; }
  }
  if (TEX.size > 200) TEX.clear();
  TEX.set(key, tex); return tex;
}
// a double-sided label plate (w x h m) facing +z and -z, lifted off its backing by 4 mm
function plate(kit, text, w, h, fg, bg) {
  const tex = labelTex(text, fg, bg, 256, Math.round(256 * h / w));
  let m = tex ? PLATE_MAT.get(tex) : null; if (tex && !m) { m = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }); PLATE_MAT.set(tex, m); }
  const geo = new THREE.PlaneGeometry(w, h); geo.userData.shared = false;
  const a = m ? new THREE.Mesh(geo, m) : kit.mesh(geo, colorOf(bg, MD_COL.ink));
  const b = a.clone(); b.rotation.y = Math.PI;
  return grp(at(a, 0, 0, 0.004), at(b, 0, 0, -0.004));
}

// ------------------------------------------------------------------ shared prop sets
const NAME = T('Name', '', 'Rules use this name: "a point is scored at <name>", appear / vanish, Upgrade Station targets');
const TEAM = S('Scores for', [{ value: 'player', label: 'Player (you)' }, { value: 'rival', label: 'Rival team' }], 'player', 'Who gets the points: rival points count toward "Beat the rival"');
const kitCreate = (part, ctx) => { const k = ctx?.kits?.mode; return k?.create ? k.create(part, ctx) : undefined; };
const ACCEPTS = ['appear', 'vanish', 'toggle', 'open', 'close'];
const MD = (o) => ({ scaleMode: 'none', tier: 0, accepts: ACCEPTS, emits: [], create: kitCreate, ...o, tags: ['game mode', 'mode', ...(o.tags || [])], kit: 'mode' });

// ================================================================================================================ zones
function goalZoneMesh(part, kit) {
  const w = clamp(num(part, 'width', 4), 2, 24), d = clamp(num(part, 'depth', 4), 2, 24); const col = colorOf(part?.props?.color, 0x52d06a);
  const mb = new MB(); const n = Math.max(2, Math.min(16, Math.round(w / 0.8))), m = Math.max(2, Math.min(16, Math.round(d / 0.8))); const tw = w / n, td = d / m;
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) mb.box(tw, 0.08, td, -w / 2 + tw * (i + 0.5), 0.05, -d / 2 + td * (j + 0.5), (i + j) % 2 ? 0x1e2233 : 0xf4f6fa);
  mb.box(w + 0.3, 0.06, 0.15, 0, 0.04, -d / 2 - 0.08, col); mb.box(w + 0.3, 0.06, 0.15, 0, 0.04, d / 2 + 0.08, col);
  mb.box(0.15, 0.06, d, -w / 2 - 0.08, 0.04, 0, col); mb.box(0.15, 0.06, d, w / 2 + 0.08, 0.04, 0, col);
  // finish arch: two posts and a banner beam
  const ah = 3.4;
  for (const sx of [-1, 1]) { mb.cyl(0.16, 0.2, ah, sx * (w / 2 + 0.1), ah / 2, 0, MD_COL.steel, 12); mb.cyl(0.32, 0.36, 0.2, sx * (w / 2 + 0.1), 0.1, 0, MD_COL.dark, 14); mb.ball(0.22, sx * (w / 2 + 0.1), ah + 0.1, 0, col, 12, glow(col, 0.5)); }
  mb.box(w + 0.5, 0.18, 0.18, 0, ah - 0.15, 0, MD_COL.steel);
  const g = mb.build(kit);
  const ban = plate(kit, part?.props?.label || 'FINISH', Math.min(w, 5), 0.7, '#ffffff', '#' + col.toString(16).padStart(6, '0')); at(ban, 0, ah - 0.62, 0); g.add(ban);
  const flag = new MB(); for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) flag.box(0.22, 0.2, 0.02, 0.22 * i + 0.11, -0.2 * j - 0.1, 0, (i + j) % 2 ? 0x1e2233 : 0xffffff);
  const fl = flag.build(kit); fl.name = 'flag'; at(fl, w / 2 + 0.1, ah + 0.05, 0); g.add(fl);
  g.userData.refs = { flag: fl };
  return g;
}
// score zone shapes: net (box goal), hoop (vertical ring on two posts, ball passes through), pad (floor target)
// the net's mouth is where the piece is placed, and it reaches back from there
const netDeep = (h) => clamp(h * 0.6, 1.2, 3), zoneShape = (part) => str(part, 'shape', 'net');
const zoneWide = (part) => clamp(num(part, 'width', { hoop: 2.4, pad: 3 }[zoneShape(part)] || 6), 1, 20), zoneHigh = (part) => clamp(num(part, 'height', 2.6), 0.8, 8);
const scoreZoneSize = {
  measures: (part) => ({ hoop: { x: 'width', y: 'width' }, pad: { x: 'width', z: 'width' } })[zoneShape(part)] || { x: 'width', y: 'height' },
  sizeFor: (part) => { const w = zoneWide(part), h = zoneHigh(part), s = zoneShape(part); return s === 'hoop' ? [w + 1.2, w + 1, 0.7] : s === 'pad' ? [w, 0.7, w] : [w, h, netDeep(h)]; },
  baseFor: (part) => (zoneShape(part) === 'net' ? [0, 0, netDeep(zoneHigh(part)) / 2] : [0, 0, 0]),
};
function scoreZoneMesh(part, kit) {
  const shape = str(part, 'shape', 'net'); const team = str(part, 'team', 'player');
  const col = colorOf(part?.props?.color, teamColor(team)); const w = clamp(num(part, 'width', shape === 'hoop' ? 2.4 : shape === 'pad' ? 3 : 6), 1, 20), h = clamp(num(part, 'height', shape === 'hoop' ? 3.2 : 2.6), 0.8, 8);
  const pts = Math.round(num(part, 'points', 1));
  const mb = new MB(); const refs = {};
  if (shape === 'hoop') {
    const r = w / 2, cy = 0.25 + r;
    mb.torus(r, 0.12, 0, cy, 0, col, 0, 0, 40, glow(col, 0.35)); mb.torus(r + 0.13, 0.035, 0, cy, 0, lighten(col, 0.5), 0, 0, 40);
    for (const sx of [-1, 1]) { mb.cyl(0.1, 0.12, cy + 0.2, sx * (r + 0.25), (cy + 0.2) / 2, 0, MD_COL.steel, 10); mb.box(0.36, 0.08, 0.1, sx * (r + 0.12), cy, 0, MD_COL.steel); mb.cyl(0.3, 0.34, 0.16, sx * (r + 0.25), 0.08, 0, MD_COL.dark, 14); }
    const g = mb.build(kit); const p = plate(kit, '+' + pts, 0.9, 0.45, '#ffffff', '#' + darken(col, 0.35).toString(16).padStart(6, '0')); at(p, 0, cy + r + 0.55, 0); g.add(p);
    mb.cyl(0.03, 0.03, 0.5, 0, cy + r + 0.17, 0, MD_COL.steel, 6); mb.build(kit, g);
    const disc = kit.mesh(new THREE.CircleGeometry(r - 0.1, 36), col, { transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false }); disc.position.y = cy; disc.name = 'disc'; g.add(disc); refs.disc = disc;
    g.userData.refs = refs; return g;
  }
  if (shape === 'pad') {
    const n = 3; for (let i = n; i >= 1; i--) { const r = (w / 2) * (i / n); mb.cyl(r, r, 0.06, 0, 0.03 + (n - i) * 0.012, 0, i % 2 ? col : 0xf4f6fa, 32); }
    for (let i = 0; i < 4; i++) { const a = i * TAU / 4 + TAU / 8; mb.cyl(0.08, 0.1, 0.5, Math.cos(a) * (w / 2 + 0.2), 0.25, Math.sin(a) * (w / 2 + 0.2), MD_COL.steel, 8); mb.ball(0.13, Math.cos(a) * (w / 2 + 0.2), 0.55, Math.sin(a) * (w / 2 + 0.2), col, 10, glow(col, 0.6)); }
    const g = mb.build(kit); const p = plate(kit, '+' + pts, 0.8, 0.4, '#ffffff', '#' + darken(col, 0.35).toString(16).padStart(6, '0')); p.rotation.set(-Math.PI / 2, 0, Math.PI); at(p, 0, 0.1, 0); g.add(p);
    g.userData.refs = refs; return g;
  }
  // net: posts + crossbar on the mouth (local z = 0, facing -z), a frame sloping back to depth D, a net of thin bars
  const D = netDeep(h);
  for (const sx of [-1, 1]) { mb.cyl(0.1, 0.1, h, sx * w / 2, h / 2, 0, 0xf4f6fa, 12); mb.cyl(0.05, 0.05, Math.hypot(D, h * 0.4), sx * w / 2, h * 0.8, D / 2, MD_COL.steel, 8, null, -Math.atan2(D, h * 0.4)); mb.cyl(0.05, 0.05, h * 0.6, sx * w / 2, h * 0.3, D, MD_COL.steel, 8); mb.cyl(0.05, 0.05, D, sx * w / 2, 0.05, D / 2, MD_COL.steel, 8, null, Math.PI / 2); }
  mb.cyl(0.1, 0.1, w, 0, h, 0, 0xf4f6fa, 12, null, 0, Math.PI / 2); mb.cyl(0.05, 0.05, w, 0, h * 0.6, D, MD_COL.steel, 8, null, 0, Math.PI / 2); mb.cyl(0.05, 0.05, w, 0, 0.05, D, MD_COL.steel, 8, null, 0, Math.PI / 2);
  const netC = lighten(col, 0.55), nx = Math.max(3, Math.round(w / 0.5)), ny = Math.max(3, Math.round(h / 0.5));
  for (let i = 1; i < nx; i++) { const x = -w / 2 + (w * i) / nx; mb.box(0.025, h * 0.6, 0.025, x, h * 0.3, D - 0.01, netC); mb.box(0.025, 0.025, D, x, 0.04, D / 2, netC); }
  for (let j = 1; j < ny; j++) { const y = (h * 0.6 * j) / ny; mb.box(w, 0.025, 0.025, 0, y, D - 0.01, netC); }
  mb.box(w, 0.04, 0.12, 0, 0.02, -0.06, col); // goal line
  const g = mb.build(kit); const p = plate(kit, (str(part, 'name', '') || (team === 'rival' ? 'RIVAL' : 'GOAL')).toUpperCase() + '  +' + pts, Math.min(w * 0.8, 3), 0.5, '#ffffff', '#' + darken(col, 0.3).toString(16).padStart(6, '0'));
  at(p, 0, h + 0.45, 0); g.add(p); g.add(at(kit.mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.4, 6).translate(0, 0.2, 0), MD_COL.steel), -Math.min(w * 0.8, 3) / 2 + 0.1, h, 0));
  g.add(at(kit.mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.4, 6).translate(0, 0.2, 0), MD_COL.steel), Math.min(w * 0.8, 3) / 2 - 0.1, h, 0));
  g.userData.refs = refs; return g;
}
function scoreZoneColliders(part) {
  const shape = str(part, 'shape', 'net'); const w = clamp(num(part, 'width', shape === 'hoop' ? 2.4 : 6), 1, 20), h = clamp(num(part, 'height', 2.6), 0.8, 8);
  if (shape === 'pad') return [];
  if (shape === 'hoop') { const r = w / 2, cy = 0.25 + r; return [cyl(0.14, cy + 0.2, [-(r + 0.25), 0, 0]), cyl(0.14, cy + 0.2, [r + 0.25, 0, 0])]; }
  const D = netDeep(h);
  return [cyl(0.12, h, [-w / 2, 0, 0]), cyl(0.12, h, [w / 2, 0, 0]), box(w + 0.2, 0.2, 0.2, [0, h - 0.1, 0]), box(w, h * 0.6, 0.1, [0, 0, D]), box(0.1, h * 0.6, D, [-w / 2, 0, D / 2]), box(0.1, h * 0.6, D, [w / 2, 0, D / 2])];
}
function captureMesh(part, kit) {
  const r = clamp(num(part, 'radius', 3), 1.5, 10); const col = colorOf(part?.props?.color, MD_COL.neutral);
  const mb = new MB();
  mb.torus(r, 0.09, 0, 0.09, 0, MD_COL.dark, Math.PI / 2, 0, 48); mb.cyl(r - 0.05, r - 0.05, 0.04, 0, 0.03, 0, darken(col, 0.55), 40, { transparent: true, opacity: 0.45, depthWrite: false });
  mb.cyl(0.4, 0.5, 0.3, 0, 0.15, 0, MD_COL.dark, 16); mb.cyl(0.06, 0.06, 3, 0, 1.6, 0, MD_COL.steel, 8); mb.ball(0.12, 0, 3.12, 0, MD_COL.player, 10);
  const g = mb.build(kit);
  // progress ring: 16 segments that light up in the owner / capturer colour
  const segs = []; const sg = new THREE.TorusGeometry(r - 0.28, 0.12, 6, 6, TAU / 16 - 0.04);
  for (let i = 0; i < 16; i++) { const s = kit.mesh(sg, MD_COL.neutral, glow(MD_COL.neutral, 0.2)); s.rotation.set(-Math.PI / 2, 0, (i / 16) * TAU); s.position.y = 0.1; g.add(s); segs.push(s); }
  const flag = kit.mesh(new THREE.BoxGeometry(1.1, 0.7, 0.04).translate(0.55, -0.35, 0), col); flag.position.set(0.06, 3, 0); flag.name = 'flag'; g.add(flag);
  g.userData.refs = { segs, flag };
  return g;
}
function bumperMesh(part, kit) {
  const col = colorOf(part?.props?.color, 0xff4d8d); const pts = Math.round(num(part, 'points', 10));
  const g = new THREE.Group(); const mb = new MB();
  mb.cyl(1.02, 1.08, 0.25, 0, 0.125, 0, MD_COL.dark, 24); mb.build(kit, g);
  const body = new THREE.Group(); body.position.y = 0.25; body.name = 'body'; g.add(body);
  const b = new MB(); b.cyl(0.86, 0.86, 0.7, 0, 0.35, 0, col, 24); b.cyl(0.92, 0.92, 0.16, 0, 0.3, 0, 0xf4f6fa, 24); b.cyl(0.76, 0.95, 0.2, 0, 0.8, 0, lighten(col, 0.35), 24); b.build(kit, body);
  const lamps = []; const lg = new THREE.SphereGeometry(0.09, 8, 6);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; const l = kit.mesh(lg, i % 2 ? 0xffd23f : 0xffffff, glow(i % 2 ? 0xffd23f : 0xffffff, 0.9)); l.position.set(Math.sin(a) * 0.93, 0.56, Math.cos(a) * 0.93); body.add(l); lamps.push(l); }
  if (pts > 0) { const p = plate(kit, String(pts), 0.62, 0.62, '#ffffff', '#' + darken(col, 0.35).toString(16).padStart(6, '0')); p.rotation.set(-Math.PI / 2, 0, Math.PI); at(p, 0, 0.92, 0); body.add(p); }
  g.userData.refs = { body, lamps };
  return g;
}
function guardMesh(part, kit) {
  const col = colorOf(part?.props?.color, 0x7fe3ff);
  const mb = new MB(); mb.cyl(1.2, 1.4, 0.4, 0, 0.2, 0, MD_COL.dark, 8); mb.cyl(0.95, 1.1, 0.3, 0, 0.55, 0, MD_COL.steel, 8);
  for (let i = 0; i < 4; i++) { const a = i * TAU / 4 + TAU / 8; mb.box(0.2, 1.2, 0.2, Math.cos(a) * 1.05, 1.1, Math.sin(a) * 1.05, MD_COL.steel, -a); mb.ball(0.14, Math.cos(a) * 1.05, 1.78, Math.sin(a) * 1.05, col, 10, glow(col, 0.8)); }
  const g = mb.build(kit);
  const gem = kit.mesh(new THREE.OctahedronGeometry(0.7, 0).scale(1, 1.5, 1), col, { emissive: col, emissiveIntensity: 0.55, transparent: true, opacity: 0.92, flatShading: true }); gem.position.y = 1.9; gem.name = 'gem'; g.add(gem);
  const barBg = kit.mesh(new THREE.BoxGeometry(1.6, 0.16, 0.06), MD_COL.ink); barBg.position.y = 3.35; g.add(barBg);
  const bar = kit.mesh(new THREE.BoxGeometry(1.5, 0.1, 0.08).translate(0.75, 0, 0), 0x52d06a, glow(0x52d06a, 0.5)); bar.position.set(-0.75, 3.35, 0); g.add(bar);
  g.userData.refs = { gem, bar, barBg };
  return g;
}

// ================================================================================================================ spawner
function spawnerMesh(part, kit) {
  const col = colorOf(part?.props?.color, 0xff6b4a);
  const mb = new MB();
  mb.cyl(1.6, 1.75, 0.3, 0, 0.15, 0, MD_COL.dark, 10); mb.cyl(1.3, 1.3, 0.06, 0, 0.32, 0, darken(col, 0.5), 32);
  mb.torus(1.3, 0.09, 0, 0.32, 0, MD_COL.steel, Math.PI / 2, 0, 40);
  // the gate: an arch of stones with a keystone lamp
  for (let i = 0; i <= 8; i++) { const a = Math.PI * (i / 8); mb.box(0.42, 0.42, 0.5, Math.cos(a) * 1.35, 0.35 + Math.sin(a) * 2.2, 0, i === 4 ? col : i % 2 ? 0x8a8fa3 : 0x9aa0b4, 0, i === 4 ? glow(col, 0.6) : undefined); }
  for (const sx of [-1, 1]) mb.box(0.5, 0.4, 0.6, sx * 1.35, 0.5, 0, MD_COL.dark);
  const g = mb.build(kit);
  const swirl = kit.mesh(new THREE.CircleGeometry(1.15, 32), col, { emissive: col, emissiveIntensity: 0.8, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false });
  swirl.scale.set(1, 1.6, 1); swirl.position.y = 1.85; swirl.name = 'swirl'; g.add(swirl);
  const pips = []; const pg = new THREE.SphereGeometry(0.08, 8, 6);
  for (let i = 0; i < 5; i++) { const p = kit.mesh(pg, 0x555a6e, glow(0x333344, 0.2)); p.position.set(-0.5 + i * 0.25, 0.42, 0.62); g.add(p); pips.push(p); }
  g.userData.refs = { swirl, pips };
  return g;
}

// ================================================================================================================ economy
const PRODUCT_COL = { berries: 0xe8305a, honey: 0xffb000, gems: 0x7fe3ff, apples: 0xe84a3a, milk: 0xf4f6fa, wool: 0xf1ead8, eggs: 0xfff3d6, ore: 0x9aa0b4 };
export const productColor = (name, over) => colorOf(over, PRODUCT_COL[String(name || '').toLowerCase()] ?? 0xff9a2e);
function producerMesh(part, kit) {
  const look = str(part, 'look', 'bush'); const pc = productColor(str(part, 'product', 'Berries'), part?.props?.color); const cap = clamp(Math.round(num(part, 'cap', 6)), 1, 12);
  const mb = new MB(); const g = new THREE.Group();
  mb.cyl(1.9, 1.9, 0.05, 0, 0.035, 0, darken(pc, 0.55), 36, { transparent: true, opacity: 0.5, depthWrite: false });
  mb.torus(1.9, 0.05, 0, 0.06, 0, lighten(pc, 0.3), Math.PI / 2, 0, 44, glow(pc, 0.35));
  if (look === 'hive') {
    mb.box(1.6, 0.25, 1.6, 0, 0.3, 0, MD_COL.woodDark); for (const [x, z] of [[-0.65, -0.65], [0.65, -0.65], [-0.65, 0.65], [0.65, 0.65]]) mb.box(0.16, 0.3, 0.16, x, 0.15, z, MD_COL.woodDark);
    for (let i = 0; i < 4; i++) mb.cyl(0.7 - i * 0.12, 0.75 - i * 0.12, 0.38, 0, 0.62 + i * 0.36, 0, i % 2 ? 0xf2b33d : 0xe39b22, 18);
    mb.cyl(0.14, 0.14, 0.12, 0, 0.8, 0.66, 0x3a2410, 12, null, Math.PI / 2); mb.cone(0.3, 0.3, 0, 2.2, 0, 0xc9821a, 18);
  } else if (look === 'mine') {
    mb.ball(1.0, 0, 0.6, 0, 0x8a8fa3, 9); mb.ball(0.7, 0.6, 0.45, 0.3, 0x9aa0b4, 8); mb.ball(0.6, -0.55, 0.4, -0.3, 0x7d8296, 8);
    for (let i = 0; i < 5; i++) { const a = i * 1.3; mb.cone(0.14, 0.4, Math.cos(a) * 0.7, 1.15 + (i % 2) * 0.2, Math.sin(a) * 0.6, pc, 6, glow(pc, 0.6), 0.3 * Math.sin(a), 0.3 * Math.cos(a)); }
  } else if (look === 'crate') {
    mb.box(1.4, 1.0, 1.4, 0, 0.55, 0, MD_COL.wood); mb.box(1.46, 0.12, 1.46, 0, 0.12, 0, MD_COL.woodDark); mb.box(1.46, 0.12, 1.46, 0, 1.0, 0, MD_COL.woodDark);
    mb.box(0.12, 1.0, 1.5, -0.4, 0.55, 0, MD_COL.woodDark); mb.box(0.12, 1.0, 1.5, 0.4, 0.55, 0, MD_COL.woodDark); mb.cyl(0.1, 0.1, 1.2, 0, 1.6, 0, MD_COL.steel, 8); mb.box(0.9, 0.12, 0.12, 0, 2.2, 0, MD_COL.steel);
  } else { // bush
    mb.cyl(0.22, 0.3, 0.5, 0, 0.25, 0, MD_COL.woodDark, 8);
    for (const [x, y, z, r] of [[0, 0.9, 0, 0.8], [0.55, 0.75, 0.2, 0.55], [-0.55, 0.78, -0.1, 0.58], [0.1, 0.8, -0.55, 0.55], [-0.1, 1.35, 0.15, 0.55]]) mb.ball(r, x, y, z, MD_COL.grass, 12);
    mb.ball(0.5, 0.15, 0.72, 0.55, 0x4aa63a, 12);
  }
  mb.build(kit, g);
  // stock: up to 12 product tokens on a little tray in front (shown by the runtime as goods pile up)
  const tray = new MB(); tray.box(1.6, 0.1, 0.6, 0, 0.32, 1.35, MD_COL.wood); tray.box(0.1, 0.32, 0.1, -0.7, 0.16, 1.35, MD_COL.woodDark); tray.box(0.1, 0.32, 0.1, 0.7, 0.16, 1.35, MD_COL.woodDark); tray.build(kit, g);
  const items = []; const ig = look === 'mine' ? new THREE.OctahedronGeometry(0.13, 0) : look === 'hive' ? new THREE.CylinderGeometry(0.11, 0.13, 0.26, 10) : new THREE.SphereGeometry(0.13, 10, 8);
  for (let i = 0; i < cap; i++) { const it = kit.mesh(ig, pc, glow(pc, 0.15)); it.position.set(-0.62 + (i % 6) * 0.25, 0.5 + Math.floor(i / 6) * 0.24, 1.35 + (Math.floor(i / 6) ? -0.08 : 0.08)); g.add(it); items.push(it); }
  const fill = kit.mesh(new THREE.BoxGeometry(1.5, 0.08, 0.06).translate(0.75, 0, 0), pc, glow(pc, 0.4)); fill.position.set(-0.75, 0.32, 1.68); fill.name = 'fill'; g.add(fill);
  g.userData.refs = { items, fill };
  return g;
}
function sellerMesh(part, kit) {
  const col = colorOf(part?.props?.color, 0xff5a7a);
  const mb = new MB();
  mb.box(3, 1.0, 1.1, 0, 0.5, 0, MD_COL.wood); mb.box(3.1, 0.1, 1.2, 0, 1.05, 0, MD_COL.woodDark);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) mb.box(0.12, 2.6, 0.12, sx * 1.42, 1.3, sz * 0.5, MD_COL.woodDark);
  for (let i = 0; i < 6; i++) mb.box(0.5, 0.1, 1.5, -1.25 + i * 0.5, 2.68 - Math.abs(i - 2.5) * 0.02, 0.1, i % 2 ? 0xf4f6fa : col, 0);
  for (let i = 0; i < 6; i++) mb.box(0.5, 0.3, 0.04, -1.25 + i * 0.5, 2.5, 0.86, i % 2 ? 0xf4f6fa : col);
  mb.cyl(0.32, 0.32, 0.08, -0.9, 1.15, 0.1, 0xffc61a, 16, glow(0xffc61a, 0.3)); mb.cyl(0.26, 0.26, 0.08, -0.5, 1.15, -0.15, 0xffc61a, 16, glow(0xffc61a, 0.3));
  mb.box(0.6, 0.35, 0.45, 0.8, 1.28, 0, 0x8a5a3c);
  // sell pad in front
  mb.cyl(1.4, 1.4, 0.05, 0, 0.035, 1.9, darken(0xffc61a, 0.5), 32, { transparent: true, opacity: 0.5, depthWrite: false }); mb.torus(1.4, 0.05, 0, 0.06, 1.9, 0xffc61a, Math.PI / 2, 0, 40, glow(0xffc61a, 0.4));
  const g = mb.build(kit);
  const p = plate(kit, str(part, 'name', '') || 'SELL', 1.6, 0.42, '#3a2410', '#fff3d6'); at(p, 0, 2.1, 0.62); g.add(p);
  return g;
}
const STAT_ICON = { speed: '\u00BB', cap: '+', value: '$', helper: '\u263A' };
function upgradeMesh(part, kit) {
  const stat = str(part, 'stat', 'speed'); const col = colorOf(part?.props?.color, { speed: 0x4d8dff, cap: 0x52d06a, value: 0xffc61a, helper: 0x9b6bff }[stat] || 0x4d8dff);
  const mb = new MB(); mb.cyl(0.9, 1.0, 0.3, 0, 0.15, 0, MD_COL.dark, 16); mb.cyl(0.14, 0.14, 2.0, 0, 1.2, 0, MD_COL.steel, 10);
  mb.box(1.5, 1.0, 0.12, 0, 2.0, 0, MD_COL.ink); mb.cone(0.32, 0.4, 0, 2.85, 0, col, 4, glow(col, 0.6)); mb.box(0.16, 0.22, 0.16, 0, 2.55, 0, col, 0, glow(col, 0.6));
  const g = mb.build(kit);
  const p = plate(kit, STAT_ICON[stat] || '+', 0.5, 0.5, '#ffffff', '#' + col.toString(16).padStart(6, '0')); at(p, -0.42, 2.05, 0.03); g.add(p);
  const p2 = plate(kit, 'UP', 0.75, 0.4, '#ffffff', '#22283e'); at(p2, 0.3, 2.05, 0.03); g.add(p2);
  const pips = []; const pg = new THREE.SphereGeometry(0.07, 8, 6);
  for (let i = 0; i < 5; i++) { const s = kit.mesh(pg, 0x555a6e); s.position.set(-0.5 + i * 0.25, 1.58, 0.1); g.add(s); pips.push(s); }
  g.userData.refs = { pips, col };
  return g;
}

// ================================================================================================================ HUD widgets (editor card)
const HUD_GLYPH = { md_hud_checklist: '✓', md_hud_counter: '123', md_hud_timer: '0:30', md_hud_bar: '\u25AE\u25AE\u25AE\u25AF', md_hud_message: 'Aa', md_hud_icon_row: '\u2665\u2665\u2665' };
function hudMesh(part, kit) {
  const col = colorOf(part?.props?.color, 0xffd23f);
  const mb = new MB(); mb.box(1.3, 0.8, 0.1, 0, 0.75, 0, MD_COL.ink); mb.box(1.36, 0.06, 0.14, 0, 1.17, 0, col); mb.cyl(0.04, 0.05, 0.4, 0, 0.18, 0, MD_COL.steel, 6); mb.cyl(0.25, 0.3, 0.06, 0, 0.03, 0, MD_COL.dark, 14);
  const g = mb.build(kit);
  const p = plate(kit, HUD_GLYPH[part?.type] || 'HUD', 1.12, 0.6, '#' + col.toString(16).padStart(6, '0'), '#22283e'); at(p, 0, 0.72, 0.05); g.add(p);
  return g;
}
const ANCHOR_OPTS = ANCHORS.map((a) => ({ value: a, label: ANCHOR_LABEL[a] }));
const ICON_OPTS = MD_ICON_IDS.map((i) => ({ value: i, label: i[0].toUpperCase() + i.slice(1) }));
const HUD_COMMON = (anchor, x, y) => ({
  anchor: S('Anchor', ANCHOR_OPTS, anchor, 'Which screen corner / edge it sticks to (the HUD layout panel shows them all)'),
  x: N('Offset X (px)', x, -640, 640, 2, 'Sideways from the anchor, in pixels of a 1280 x 720 screen'), y: N('Offset Y (px)', y, -360, 360, 2, 'Down from the anchor, in pixels of a 1280 x 720 screen'),
  size: S('Size', [{ value: 's', label: 'Small' }, { value: 'm', label: 'Medium' }, { value: 'l', label: 'Large' }], 'm'),
  color: C('Colour', '#ffd23f'), label: T('Label', '', 'Small caption above the value (empty = none)'),
});
const VAR = (d) => T('Counter', d, 'The rule counter it shows (Rules \u25B8 counters). Mode counters: Score, Rival, Lives, Round, Combo, Time, Defeated, Wave, Gold');
const HUD = (o) => MD({ category: 'logic', size: [1.4, 1.25, 0.3], buildMesh: hudMesh, colliders: () => [], hud: true, ...o, tags: ['hud', 'widget', 'screen', 'ui', ...(o.tags || [])] });
export const HUD_DEFS = [
  HUD({ id: 'md_hud_checklist', label: 'HUD Checklist', tags: ['tasks','goals','school'], description: 'Tick off tasks as their rule counters reach each target',
    props: { ...HUD_COMMON('tl',12,80), rows: T('Tasks', 'Collect coins | Coins | 5; Find the key | Key | 1', 'Label | counter | target. Separate up to eight tasks with semicolons.') } }),
  HUD({ id: 'md_hud_counter', label: 'HUD Counter', tags: ['counter', 'score', 'number'], description: 'Shows a rule counter on screen (Score, Gold, Lives...) with an icon; set Target to show "12 / 20"',
    props: { ...HUD_COMMON('tr', -12, 16), var: VAR('Score'), icon: S('Icon', ICON_OPTS, 'star'), target: N('Target (0 = none)', 0, 0, 99999, 1, 'Shows "value / target" and fills a bar') } }),
  HUD({ id: 'md_hud_timer', label: 'HUD Timer', tags: ['timer', 'clock', 'countdown'], description: 'The mode clock (time left, or time so far without a limit) or any counter as m:ss; flashes under Warn',
    props: { ...HUD_COMMON('tc', 0, 8), source: S('Shows', [{ value: 'mode', label: 'The mode clock' }, { value: 'var', label: 'A counter (seconds)' }], 'mode'), var: VAR('Time'), warn: N('Warn under (s)', 10, 0, 120, 1, 'Turns red and pulses') } }),
  HUD({ id: 'md_hud_bar', label: 'HUD Bar', tags: ['bar', 'meter', 'health', 'progress'], description: 'A bar filled by a counter: health, a capture meter, progress to a goal',
    props: { ...HUD_COMMON('tc', 0, 70), var: VAR('CoreHP'), max: N('Full at', 10, 1, 99999, 1), maxVar: T('Full at counter', '', 'Optional: another counter holds the maximum'), icon: S('Icon', [{ value: '', label: 'None' }, ...ICON_OPTS], '') } }),
  HUD({ id: 'md_hud_message', label: 'HUD Message', tags: ['message', 'text', 'banner', 'tip'], description: 'Text on screen. [Score] shows a counter, {jump} a key. Show it always, while a signal is on, or while a counter test passes',
    props: { ...HUD_COMMON('bc', 0, -86), text: T('Text', 'Score [Score]!', 'Counters in [brackets], keys in {braces}'), show: S('Show', [{ value: 'always', label: 'Always' }, { value: 'signal', label: 'While a signal is on' }, { value: 'var', label: 'While a counter test passes' }, { value: 'start', label: 'First 6 seconds' }], 'always'),
      channel: { type: 'channel', label: 'Signal', default: 'A', showIf: (p) => p?.props?.show === 'signal' }, var: { ...VAR('Score'), showIf: (p) => p?.props?.show === 'var' }, op: S('Test', ['>=', '<=', '==', '>', '<', '!='], '>='), value: N('Value', 1, -99999, 99999, 1),
      style: S('Style', [{ value: 'chip', label: 'Chip' }, { value: 'banner', label: 'Big banner' }, { value: 'plain', label: 'Plain text' }], 'chip') } }),
  HUD({ id: 'md_hud_icon_row', label: 'HUD Icon Row', tags: ['icons', 'lives', 'hearts', 'pips'], description: 'A row of icons for a small counter: lives, keys, combo pips. Lit icons = the counter, dim ones up to Max',
    props: { ...HUD_COMMON('tl', 12, 112), var: VAR('Lives'), icon: S('Icon', ICON_OPTS, 'heart'), max: N('Max icons', 3, 1, 12, 1) } }),
];

// ================================================================================================================ part defs
const GOAL_ZONE = { // legacy: the Build 42 arch. The remade one is md_finish_zone, whose colours are in Appearance and which has no banner
  id: 'md_goal_zone', label: 'Finish Zone', category: 'items', size: [4.4, 3.6, 4.4], measures: { x: 'width', z: 'depth' }, tags: ['goal', 'finish', 'end', 'exit', 'zone', 'reach'],
  description: 'Reach it to win (How to win \u25B8 Reach the goal). In other modes it scores its Points each time the hero (or a ball) arrives',
  props: { width: N('Width', 4, 2, 24, 0.5), depth: N('Depth', 4, 2, 24, 0.5), who: S('Who', [{ value: 'hero', label: 'The hero' }, { value: 'ball', label: 'A ball' }, { value: 'any', label: 'Hero or ball' }], 'hero'),
    points: N('Points (other modes)', 0, 0, 999, 1, 'Scored when the mode is not "Reach the goal"'), label: T('Banner', 'FINISH'), color: C('Colour', '#52d06a'), name: NAME },
  buildMesh: goalZoneMesh, colliders: (part) => { const w = clamp(num(part, 'width', 4), 2, 24); return [cyl(0.22, 3.4, [-(w / 2 + 0.1), 0, 0]), cyl(0.22, 3.4, [w / 2 + 0.1, 0, 0])]; } };
const { label: _banner, color: _colour, ...FINISH_PROPS } = GOAL_ZONE.props;
export const ZONE_DEFS = [
  MD(GOAL_ZONE),
  MD({ ...GOAL_ZONE, id: 'md_finish_zone', size: [6, 3.6, 4.4], palette: ENDS_PALETTE, props: FINISH_PROPS,
    buildMesh: finishZoneMesh, colliders: (part) => finishZoneCols(clamp(num(part, 'width', 4), 2, 24), clamp(num(part, 'depth', 4), 2, 24)) }),
  MD({ id: 'md_score_zone', label: 'Score Zone', category: 'sports', size: [6, 2.6, 1.6], ...scoreZoneSize, tags: ['score', 'goal', 'net', 'hoop', 'basket', 'target', 'sports', 'team'],
    description: 'A goal that scores: a Net (ball over the line), a Hoop (ball through the ring) or a floor Pad. Team decides who gets the points; the ball flies home after a goal',
    props: { shape: S('Shape', [{ value: 'net', label: 'Net (goal box)' }, { value: 'hoop', label: 'Hoop (ring)' }, { value: 'pad', label: 'Floor pad' }], 'net'), team: TEAM,
      points: N('Points', 1, 1, 100, 1), accepts: S('Scores', [{ value: 'ball', label: 'Balls' }, { value: 'prop', label: 'Any thrown thing' }, { value: 'hero', label: 'The hero' }, { value: 'enemy', label: 'Enemies' }], 'ball'),
      width: N('Width', 6, 1, 20, 0.5), height: { ...N('Height', 2.6, 0.8, 8, 0.1), showIf: (p) => zoneShape(p) === 'net' }, resetBall: B('Ball flies home', true, 'The scoring ball returns to where it was placed'), cooldown: N('Cooldown (s)', 0.8, 0, 10, 0.1),
      color: C('Colour', ''), name: NAME },
    buildMesh: scoreZoneMesh, colliders: scoreZoneColliders }),
  MD({ id: 'md_capture_point', label: 'Capture Point', category: 'sports', size: [6, 3.3, 6], measures: { x: { prop: 'radius', per: 2 }, z: { prop: 'radius', per: 2 } }, tags: ['capture', 'king of the hill', 'control', 'zone', 'flag'],
    description: 'Stand inside to capture it (enemies inside take it for the rival). While owned it ticks Points every second to its owner',
    props: { radius: N('Radius', 3, 1.5, 10, 0.5), time: N('Capture time (s)', 3, 0.5, 30, 0.5), points: N('Points / second', 1, 0, 100, 1), start: S('Starts owned by', [{ value: 'none', label: 'Nobody' }, { value: 'player', label: 'Player' }, { value: 'rival', label: 'Rival' }], 'none'),
      color: C('Colour', ''), name: NAME },
    buildMesh: captureMesh, colliders: () => [cyl(0.45, 0.3)] }),
  MD({ id: 'md_bumper_scorer', label: 'Bumper Scorer', category: 'sports', size: [2.2, 1.3, 2.2], tags: ['bumper', 'pinball', 'score', 'combo', 'bounce'],
    description: 'Pinball bumper: bonks the hero and balls away and scores its Points (combos multiply them). 0 points = just a bumper',
    props: { points: N('Points', 10, 0, 500, 1), power: N('Knock power', 15, 6, 30, 1), cooldown: N('Score cooldown (s)', 0.4, 0, 5, 0.1), color: C('Colour', '#ff4d8d'), name: NAME },
    buildMesh: bumperMesh, colliders: () => [cyl(0.95, 1.17)] }),
  MD({ id: 'md_guard_target', label: 'Guard Core', category: 'items', size: [2.8, 3.5, 2.8], tags: ['protect', 'defend', 'core', 'crystal', 'tower defense', 'target'],
    linkGroup:'receiver',description: 'Keep enemies away. A repair signal can restore the core and briefly shield it once per round. Its HP counter is <Name>HP.',
    props: { repair:N('Emergency repair',0,0,999,1,'Restores this much HP once per round on signal. Zero disables it.'),channel:{type:'channel',label:'Repair signal',default:'A',showIf:p=>p?.props?.repair>0},shield:{...N('Shield seconds',3,0,20,.5),showIf:p=>p?.props?.repair>0},hp: N('HP', 10, 1, 999, 1), regen: N('Heal per 10 s', 0, 0, 50, 1), chip: N('Seconds per hit', 1.5, 0.3, 10, 0.1, 'Each enemy touching it takes 1 HP this often'), color: C('Colour', '#7fe3ff'), name: T('Name', 'Core', 'Its HP counter is <Name>HP') },
    buildMesh: guardMesh, colliders: () => [cyl(1.3, 0.7)] }),
];
export const SPAWN_DEFS = [
  MD({ id: 'md_spawner', inside: { when: ['timer', 'cleared'], old: ({ reward }) => ({ items: reward === 'heart' ? [{ piece: 'heart' }] : reward === 'coin' ? [{ piece: 'big_coin' }] : [], ...(reward && reward !== 'none' && { when: 'cleared', again: 0.5 }) }) }, label: 'Wave Spawner', category: 'enemies', size: [3.5, 3, 3.5], tags: ['spawner', 'waves', 'horde', 'arena', 'survival', 'tower defense', 'gate'],
    description: 'Sends waves of enemies: a wave table ("enemy_walker*3 | enemy_bouncer*2"), a cap on how many are out at once, an optional path to walk, a difficulty ramp and endless looping',
    props: { waves: T('Wave table', 'enemy_walker*2 | enemy_walker*3 | enemy_walker*2, enemy_bouncer*2', 'Waves split by |, parts by commas, *N for counts. Any enemy part id works', 'enemy_walker*3 | enemy_bouncer*2'),
      start: S('Starts', [{ value: 'level', label: 'When play starts' }, { value: 'channel', label: 'When its signal turns on' }, { value: 'near', label: 'When the hero comes near' }], 'level'), channel: { type: 'channel', label: 'Signal', default: 'A' },
      cap: N('Max out at once', 5, 1, 40, 1, 'New spawns wait while this many of its enemies are alive'), interval: N('Gap between spawns (s)', 1, 0.2, 10, 0.1), rest: N('Rest between waves (s)', 5, 0, 60, 0.5),
      ramp: N('Difficulty ramp', 0.15, 0, 1, 0.05, 'Each wave (and each loop) adds this share of extra enemies and spawns a little faster'), loop: B('Loop forever', false, 'After the last wave, start again (harder)'),
      track: T('Walk a path', '', 'Name of a Path Track: spawned enemies walk it (tower defense)'),
      advance: S('Enemies head for', [{ value: 'target', label: 'The Guard Core (else the Start)' }, { value: 'none', label: 'Nowhere: they wander' }], 'target', 'Spawned enemies march there, and chase the hero when they spot you'), radius: N('Spread (m)', 1.2, 0, 6, 0.1),
      reward: { ...S('Wave reward', [{ value: 'none', label: 'None' }, { value: 'heart', label: 'A heart' }, { value: 'coin', label: 'A big coin' }], 'none'), showIf: (p) => !p.props?.$inside }, color: C('Colour', '#ff6b4a'), name: NAME },
    buildMesh: spawnerMesh, colliders: () => [cyl(1.6, 0.3), box(0.5, 2.8, 0.5, [-1.35, 0, 0]), box(0.5, 2.8, 0.5, [1.35, 0, 0])] }),
];
export const ECON_DEFS = [
  MD({ id: 'md_producer', label: 'Producer', category: 'characters', size: [3.8, 2.4, 4], tags: ['tycoon', 'economy', 'farm', 'produce', 'resource', 'generator'],
    description: 'Makes goods over time (Rate seconds each, up to its Capacity). Walk through its ring to pick them all up into your bag (a counter named after the product)',
    props: { product: T('Product', 'Berries', 'Also the bag counter it fills'), rate: N('Seconds per item', 3, 0.3, 120, 0.1), cap: N('Capacity', 6, 1, 12, 1), value: N('Value each', 4, 0, 9999, 1, 'What a Seller pays for one'),
      look: S('Look', [{ value: 'bush', label: 'Berry bush' }, { value: 'hive', label: 'Beehive' }, { value: 'mine', label: 'Gem rock' }, { value: 'crate', label: 'Workshop crate' }], 'bush'), color: C('Product colour', ''), name: NAME },
    buildMesh: producerMesh, colliders: () => [cyl(0.85, 1.6)] }),
  MD({ id: 'md_seller', label: 'Seller', category: 'characters', size: [3.2, 2.9, 4.2], tags: ['tycoon', 'economy', 'shop', 'market', 'sell', 'stall'],
    description: 'Step on its pad to sell what you carry for the currency (How to win \u25B8 currency, usually Gold). Price is a multiplier on each product\'s value',
    props: { product: T('Buys', 'any', 'A product name, or "any"'), price: N('Price multiplier', 1, 0.1, 10, 0.1), currency: T('Currency counter', '', 'Empty = the mode\'s currency'), color: C('Awning colour', '#ff5a7a'), name: NAME },
    buildMesh: sellerMesh, colliders: () => [box(3, 1.1, 1.1, [0, 0, 0])] }),
  MD({ id: 'md_upgrade_station', label: 'Upgrade Station', category: 'characters', size: [1.6, 3.1, 1.6], tags: ['tycoon', 'economy', 'upgrade', 'shop', 'level up'],
    description: 'Spend currency to upgrade a Producer (by name or product): faster, bigger, worth more, or a helper that picks for you. Price grows each level',
    props: { target: T('Upgrades', '', 'A Producer name or a product (empty = the nearest Producer)'), stat: S('Upgrade', [{ value: 'speed', label: 'Faster (rate x0.75)' }, { value: 'cap', label: 'Bigger (+3 capacity)' }, { value: 'value', label: 'Worth more (+50 %)' }, { value: 'helper', label: 'Helper picks for you' }], 'speed'),
      cost: N('Cost', 50, 0, 99999, 5), growth: N('Cost growth', 1.6, 1, 5, 0.1, 'Each level costs this many times the last'), max: N('Max level', 3, 1, 5, 1), currency: T('Currency counter', '', 'Empty = the mode\'s currency'), name: NAME },
    buildMesh: upgradeMesh, colliders: () => [cyl(0.95, 0.3), box(0.3, 2.2, 0.3, [0, 0, 0])] }),
];

export default [...ZONE_DEFS, ...SPAWN_DEFS, ...ECON_DEFS, ...HUD_DEFS];

// ================================================================================================================ showcase
let _show = null;
export const modeShowcase = () => (_show ||= [arenaLevel(), sportsLevel(), scoreLevel(), tycoonLevel()]);
