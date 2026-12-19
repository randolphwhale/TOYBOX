// v3 Wave 1 stream V1-01 (Camera) owns. camera.md 9.1: the `cam_volume` part.
// A named, invisible box or cylinder (scale it freely; accepts $motion, $group, $hidden). While the hero's centre is inside,
// it pushes an authored camera hint (ctx.camera.hint(spec) -> id, src/play/camera/volumes.js); the hero must get 0.5 m
// outside before it lets go (no flicker on the edge), then ctx.camera.clearHint(id) blends back to the follow rig at the
// shot's yaw. Overlaps: higher priority wins, ties -> the smaller volume (size = its volume in m^3), then the newest.
// Modes: hintYaw tilt zoom lookAt fixed rail side2d topdown tower (table in camera.md 9.1).
//   yaw       part yaw + the `yaw` prop (degrees): hintYaw / side2d / topdown direction (the gizmo arrow)
//   camera    fixed: the marker (camX, camY, camZ) in volume space; rail without a track rides the volume's long axis at
//             the marker's side / height
//   channel   only active while that channel is on; once = only the first visit (reveals)
// In the editor: tinted wire volume + camera glyph + yaw arrow (+ the fixed camera marker). Nothing renders in play.
// F5 maker camera control (hide secrets): every cam_volume can also LIMIT the camera while the hero is inside (any shot;
// shot 'limits' = only the limits): turn limit (± deg around the arrow), lowest / highest view, max / min distance,
// player look (allowManual), and See-through 'never' (nothing dithered away, no hero silhouette, the lens never looks
// through walls). The editor preview draws the allowed turn wedge, the pitch fan and the distance ring.
// cam_blocker: an invisible box the camera can't enter or pass (unless the hero is inside it); with "Hides what's inside"
// nothing inside it is ever dithered or ghosted either. cam_curtain: a visible drape / vine / hedge curtain the hero walks
// through and the camera never sees through (no dither, no silhouette through it). Any part: the Camera section of the
// part settings has "Camera can't see through" ($camSolid): a secret wall that never dithers and that the lens never
// looks through. The runtime side lives in play/camera (collision.secretHit / boxes, CameraRig._secrets / _applyLimits) and
// gfx (occluderFade safe boxes, silhouette).
import * as THREE from 'three';
import { Entity } from '../play/Entity.js';

const SIZE = [8, 4, 8];
const MODES = ['hintYaw', 'tilt', 'zoom', 'lookAt', 'fixed', 'rail', 'side2d', 'topdown', 'tower', 'limits'];
const EXIT_PAD = 0.5;
const DEG = Math.PI / 180;
const num = (v, d) => (v === '' || v === null || v === undefined || !Number.isFinite(+v) ? d : +v);
const N = (label, def, min, max, step, tip) => ({ type: 'number', label, default: def, min, max, step, tip });
const S = (label, options, def, tip) => ({ type: 'select', label, options, default: def, tip });
const B = (label, def, tip) => ({ type: 'bool', label, default: def, tip });
const T = (label, def, tip) => ({ type: 'text', label, default: def, tip });
const MODE_COLOR = { hintYaw: 0x5ec8ff, tilt: 0x7fd0c0, zoom: 0x9ee06a, lookAt: 0xffc542, fixed: 0xff8a5c, rail: 0xd889ff, side2d: 0x6f8cff, topdown: 0x55e0b0, tower: 0xff6fa8, limits: 0xff5a7a };
// limit props' 'no limit' values
const NO_PITCH_LO = -30, NO_PITCH_HI = 85;

// mode defaults the props fall back to (0 / 'auto' in the props = "use the mode default")
const AUTO_PITCH = -30;

// ------------------------------------------------------------------ editor mesh
function camGlyph(color) {
  const g = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color });
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.38, 0.32), mat); g.add(body);
  const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 0.22, 14).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x2a2f3a }));
  lens.position.z = 0.26; g.add(lens);
  const r1 = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.08, 14).rotateZ(Math.PI / 2), mat); r1.position.set(-0.12, 0.3, 0); g.add(r1);
  const r2 = r1.clone(); r2.position.x = 0.14; g.add(r2);
  return g;
}
function wireVolume(cyl, w, h, d, color) {
  const g = new THREE.Group();
  const geo = cyl ? new THREE.CylinderGeometry(0.5, 0.5, 1, 40, 1, true) : new THREE.BoxGeometry(1, 1, 1);
  geo.translate(0, 0.5, 0); geo.scale(w, h, d);
  const fill = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.08, depthWrite: false, side: THREE.DoubleSide }));
  fill.renderOrder = 3; g.add(fill);
  const eg = cyl ? new THREE.CylinderGeometry(0.5, 0.5, 1, 40, 1).translate(0, 0.5, 0).scale(w, h, d) : geo;
  g.add(new THREE.LineSegments(new THREE.EdgesGeometry(eg, 20), new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.9 })));
  return g;
}
function camVolumeMesh(part) {
  const pp = part?.props || {}, mode = MODES.includes(pp.mode) ? pp.mode : 'hintYaw', col = MODE_COLOR[mode];
  const [w, h, d] = SIZE;
  const g = wireVolume(pp.shape === 'cyl', w, h, d, col);
  // camera glyph floating above the centre, facing the shot direction
  const yawOff = num(pp.yaw, 0) * DEG;
  const glyph = camGlyph(col); glyph.scale.setScalar(2.4); glyph.position.set(0, h + 0.9, 0); glyph.rotation.y = yawOff; g.add(glyph);
  // yaw arrow on the floor: the direction hintYaw / side2d / topdown look along
  const arrow = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.04, d * 0.36), new THREE.MeshBasicMaterial({ color: col })); shaft.position.z = d * 0.18; arrow.add(shaft);
  const head = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.9, 3).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: col })); head.position.z = d * 0.36 + 0.4; arrow.add(head);
  arrow.position.y = 0.06; arrow.rotation.y = yawOff; g.add(arrow);
  if (mode === 'fixed' || mode === 'rail') {
    // the camera marker (fixed) / rail line (rail without a track)
    const mk = camGlyph(0xffffff); mk.scale.setScalar(1.8);
    const cx = num(pp.camX, 0), cy = num(pp.camY, 5), cz = num(pp.camZ, -6);
    if (mode === 'fixed') {
      mk.position.set(cx, cy, cz); mk.lookAt(0, h * 0.4, 0); g.add(mk);
      g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(cx, cy, cz), new THREE.Vector3(0, h * 0.4, 0)]), new THREE.LineDashedMaterial({ color: 0xffffff, dashSize: 0.5, gapSize: 0.35 })).computeLineDistances());
    }
    else if (!String(pp.track || '').trim()) {
      const pts = [new THREE.Vector3(cx, cy, -d / 2), new THREE.Vector3(cx, cy, d / 2)];
      g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0xffffff })));
    }
  }
  limitPreview(g, pp, w, h, d, yawOff);
  // the parts stay invisible in play: Entity gets an empty group (see CamVolume)
  return g;
}
// F5: what the limits allow, drawn on the volume: a floor wedge of the directions the camera may look along (the arrow ±
// turn limit), a vertical fan of the allowed view angles at the camera glyph, a dashed ring at the max distance and a
// crossed-out eye for 'never see through'
function limitPreview(g, pp, w, h, d, yawOff) {
  const yr = num(pp.yawRange, 0), plo = num(pp.pitchLo, NO_PITCH_LO), phi = num(pp.pitchHi, NO_PITCH_HI), zmax = num(pp.zoomMax, 0);
  const col = 0xff5a7a, R = Math.min(w, d) * 0.45;
  if (yr > 0 && yr < 180) {
    // camera yaw convention: yaw 0 looks along +Z; the wedge shows where the camera may look
    const wedge = new THREE.Mesh(new THREE.CircleGeometry(R, 40, -yr * DEG, 2 * yr * DEG).rotateX(-Math.PI / 2).rotateY(Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide }));
    wedge.position.y = 0.04; wedge.rotation.y = yawOff; wedge.renderOrder = 4; g.add(wedge);
    for (const sgn of [-1, 1]) {
      const a = yawOff + sgn * yr * DEG;
      g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0.06, 0), new THREE.Vector3(Math.sin(a) * R, 0.06, Math.cos(a) * R)]), new THREE.LineBasicMaterial({ color: col })));
    }
  }
  if (plo > NO_PITCH_LO || phi < NO_PITCH_HI) {
    // pitch fan in the vertical plane through the arrow: the camera looks down at angles between lo and hi
    const lo = Math.max(-30, plo) * DEG, hi = Math.min(85, Math.max(plo, phi)) * DEG, r2 = 2.2;
    const fan = new THREE.Mesh(new THREE.CircleGeometry(r2, 24, Math.PI + lo, hi - lo), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide }));
    // circle in the XY plane, angle measured from +X; rotate so +X points back along -arrow (where the camera sits)
    const holder = new THREE.Group(); holder.position.set(0, h + 0.9, 0); holder.rotation.y = yawOff + Math.PI / 2; holder.add(fan);
    fan.scale.x = -1; g.add(holder);
  }
  if (zmax >= 2) {
    const pts = []; for (let i = 0; i <= 64; i++) { const a = (i / 64) * Math.PI * 2; pts.push(new THREE.Vector3(Math.sin(a) * zmax, 0.08, Math.cos(a) * zmax)); }
    g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineDashedMaterial({ color: col, dashSize: 0.6, gapSize: 0.4 })).computeLineDistances());
  }
  if (pp.seeThrough === 'never') { const eye = noSeeGlyph(col); eye.position.set(0, h + 2.4, 0); g.add(eye); }
}
// an eye crossed out (camera can't see through)
function noSeeGlyph(color) {
  const g = new THREE.Group(), mat = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide });
  const eye = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.56, 32), mat); eye.scale.y = 0.6; g.add(eye);
  const pupil = new THREE.Mesh(new THREE.CircleGeometry(0.2, 20), mat); g.add(pupil);
  const bar = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.13), mat); bar.rotation.z = Math.PI / 4; g.add(bar);
  // face both ways
  const back = g.clone(); back.rotation.y = Math.PI; const out = new THREE.Group(); out.add(g, back); out.scale.setScalar(1.3);
  return out;
}

// ------------------------------------------------------------------ play entity
export class CamVolume extends Entity {
  constructor(part, ctx) {
    super(part, ctx, { object3D: new THREE.Group(), colliders: [] });
    const pp = part.props || {};
    this.noSlow = true; this.alwaysActive = true; this.isCamVolume = true;
    this.name = String(pp.name ?? '').trim();
    this.shape = pp.shape === 'cyl' ? 'cyl' : 'box';
    this.mode = MODES.includes(pp.mode) ? pp.mode : 'hintYaw';
    this.channel = String(pp.channel ?? '').trim();
    this.once = !!pp.once;
    this.inside = false; this.hintId = 0; this.spent = false;
    this._v = new THREE.Vector3();
  }
  dims() { return { hx: (SIZE[0] * Math.abs(this.scale?.x || 1)) / 2, h: SIZE[1] * Math.abs(this.scale?.y || 1), hz: (SIZE[2] * Math.abs(this.scale?.z || 1)) / 2 }; }
  volume() { const d = this.dims(); return (this.shape === 'cyl' ? Math.PI : 4) * d.hx * d.hz * d.h; }
  toLocal(p, out = {}) {
    const dx = p.x - this.pos.x, dz = p.z - this.pos.z, c = Math.cos(this.yaw || 0), s = Math.sin(this.yaw || 0);
    out.x = dx * c - dz * s; out.y = p.y - this.pos.y; out.z = dx * s + dz * c; return out;
  }
  toWorld(x, y, z, out = new THREE.Vector3()) {
    const c = Math.cos(this.yaw || 0), s = Math.sin(this.yaw || 0);
    return out.set(this.pos.x + x * c + z * s, this.pos.y + y, this.pos.z - x * s + z * c);
  }
  // pad > 0: tolerance outside (exit hysteresis)
  contains(p, pad = 0) {
    if (!p) return false;
    const l = this.toLocal(p, this._l || (this._l = {})), d = this.dims();
    if (l.y < -pad || l.y > d.h + pad) return false;
    if (this.shape === 'cyl') { const rx = d.hx + pad, rz = d.hz + pad; return (l.x / rx) ** 2 + (l.z / rz) ** 2 <= 1; }
    return Math.abs(l.x) <= d.hx + pad && Math.abs(l.z) <= d.hz + pad;
  }
  spec() {
    const pp = this.part.props || {}, m = this.mode, d = this.dims();
    const am = ['full', 'limited', 'none'].includes(pp.allowManual) ? pp.allowManual : undefined;
    const pitch = num(pp.pitch, AUTO_PITCH), dist = num(pp.dist, 0), fov = num(pp.fov, 0);
    const h = {
      mode: m, priority: Math.round(num(pp.priority, 1)), blend: num(pp.blend, 0.6), allowManual: am,
      yaw: (this.yaw || 0) / DEG + num(pp.yaw, 0),
      pitch: pitch > AUTO_PITCH ? pitch : null, dist: dist >= 2 ? dist : null, fov: fov >= 30 ? fov : null,
      strength: num(pp.strength, 0.7), lead: num(pp.lead, 1.5), lane: ['off', 'line', 'path'].includes(pp.lane) ? pp.lane : 'line',
      dolly: num(pp.dolly, 0), outward: !!pp.outward, size: this.volume(), source: this, name: this.name,
    };
    // F5 limits
    const yr = num(pp.yawRange, 0), plo = num(pp.pitchLo, NO_PITCH_LO), phi = num(pp.pitchHi, NO_PITCH_HI), zmax = num(pp.zoomMax, 0);
    if (yr > 0 && yr < 180) { h.yawRange = yr; h.limitYaw = h.yaw; }
    if (plo > NO_PITCH_LO) h.pitchMin = plo;
    if (phi < NO_PITCH_HI) h.pitchMax = Math.max(plo, phi);
    if (zmax >= 2) h.distMax = zmax;
    if (pp.seeThrough === 'never') h.seeThrough = 'never';
    const target = String(pp.target ?? '').trim(); if (target) h.target = target;
    const cx = num(pp.camX, 0), cy = num(pp.camY, 5), cz = num(pp.camZ, -6);
    if (m === 'fixed') h.pos = this.toWorld(cx, cy, cz).toArray();
    if (m === 'rail') {
      const track = String(pp.track ?? '').trim();
      if (track) h.track = track;
      else h.pts = [this.toWorld(cx, cy, -d.hz).toArray(), this.toWorld(cx, cy, d.hz).toArray()];
    }
    if (m === 'tower') h.centre = [this.pos.x, this.pos.y, this.pos.z];
    return h;
  }
  enabled() {
    if (this.inactive || this.alive === false || this.spent) return false;
    if (this.channel) { try { return !!this.ctx.signals?.get?.(this.channel); } catch (e) { return false; } }
    return true;
  }
  update() {
    const cam = this.ctx.camera, p = this.ctx.player;
    if (!cam?.hint || !p?.pos) return;
    const c = this._v.set(p.pos.x, p.pos.y + 0.9, p.pos.z); // the hero's centre
    const on = this.enabled() && !p.dead && (this.inside ? this.contains(c, EXIT_PAD) : this.contains(c, 0));
    if (on && !this.inside) { this.inside = true; this.hintId = cam.hint(this.spec()) || 0; }
    else if (!on && this.inside) this._leave();
    else if (on && this.hintId && this.motionVel) this._follow(cam); // carried by $motion: the shot moves along
  }
  _follow(cam) {
    const h = cam.hints?.().find((x) => x.id === this.hintId); if (!h) return;
    const s = this.spec();
    if (h.pos && s.pos) h.pos.fromArray(s.pos);
    if (h.centre && s.centre) h.centre.fromArray(s.centre);
    if (s.pts) { h.pts = s.pts; h._path = undefined; }
  }
  _leave() {
    this.inside = false;
    if (this.hintId) { try { this.ctx.camera?.clearHint?.(this.hintId); } catch (e) { console.error(e); } this.hintId = 0; }
    if (this.once) this.spent = true;
  }
  onActiveChange(on) { if (!on && this.inside) this._leave(); }
  dispose() { if (this.inside) this._leave(); }
}

const camVolume = {
  id: 'cam_volume', category: 'logic', label: 'Camera Volume', scaleMode: 'xyz', size: SIZE,
  tags: ['camera', 'cam', 'volume', 'shot', 'view', 'zoom', 'side', '2d', 'topdown', 'rail', 'fixed', 'look', 'vista', 'corridor', 'tower', 'logic'],
  description: 'Invisible area that directs the camera while the hero is inside: turn it along the arrow, zoom out for a vista, look at a target, fixed stage shots, rails, side-on or top-down stretches. Scale it to fit.',
  props: {
    name: T('Name', '', 'Rules and glances can point at it by this name'),
    shape: S('Shape', ['box', 'cyl'], 'box', 'Box or round (cylinder) trigger area'),
    mode: S('Shot', MODES, 'hintYaw', 'hintYaw: gently turn along the arrow. tilt: look up / down. zoom: closer or farther. lookAt: keep the target in view. fixed: a stage camera at the marker. rail: slide along a track. side2d: side-on run. topdown: look straight down. tower: circle the middle. limits: the normal camera, only held inside the limits below (works with any other volume overlapping it)'),
    priority: N('Priority', 1, 0, 9, 1, 'Higher wins where volumes overlap (ties: the smaller one)'),
    blend: N('Blend (s)', 0.6, 0, 3, 0.1, 'Seconds to blend in and out. 0 = cut'),
    allowManual: S('Player can look around', ['auto', 'full', 'limited', 'none'], 'auto', 'auto: what suits the shot. limited: a little around the authored view, springs back'),
    yaw: N('Direction (deg)', 0, -180, 180, 5, 'Turns the arrow (adds to the part yaw): the direction hintYaw / side2d / topdown look along'),
    pitch: N('Pitch (deg)', AUTO_PITCH, AUTO_PITCH, 80, 1, 'How far the camera looks down. -30 = the shot\'s default'),
    dist: N('Distance (m)', 0, 0, 40, 0.5, 'How far the camera sits. 0 = the shot\'s default'),
    fov: N('Field of view', 0, 0, 80, 1, 'Wider or narrower lens. 0 = the shot\'s default'),
    strength: N('Strength', 0.7, 0, 1, 0.05, 'hintYaw / tilt / lookAt: how strongly the shot pulls'),
    target: T('Look at', '', 'lookAt / fixed: name or group of a part to keep in view'),
    track: T('Rail track', '', 'rail: name of a Path Track (blank = along this volume at the camera marker)'),
    lead: N('Rail lead (m)', 1.5, -5, 5, 0.25, 'rail: how far ahead of the hero the camera rides'),
    lane: S('Side-on lane', ['line', 'path', 'off'], 'line', 'side2d: keep the hero on a line (needs the movement stream) or let them roam'),
    camX: N('Camera X (m)', 0, -60, 60, 0.5, 'fixed / rail: camera marker, sideways from the centre'),
    camY: N('Camera height (m)', 5, -10, 60, 0.5, 'fixed / rail: camera marker height above the floor of the volume'),
    camZ: N('Camera Z (m)', -6, -60, 60, 0.5, 'fixed: camera marker, back (-) or front (+) of the centre'),
    dolly: N('Dolly (m)', 0, 0, 2, 0.1, 'fixed: drift up to this far toward the hero'),
    outward: B('Tower: look outward', false, 'tower: look from the middle out instead of in at it'),
    yawRange: N('Turn limit (± deg)', 0, 0, 180, 5, 'The camera stays within this many degrees either side of the arrow, whatever the player does: point the arrow away from a secret and nobody can turn to look at it. 0 = no limit (any shot)'),
    pitchLo: N('Lowest view (deg)', NO_PITCH_LO, NO_PITCH_LO, 85, 1, 'The camera never looks from lower than this (0 = level with the hero, 45 = from well above). -30 = no limit. Raise it so players can\'t peek under a floor or ledge'),
    pitchHi: N('Highest view (deg)', NO_PITCH_HI, NO_PITCH_LO, NO_PITCH_HI, 1, 'The camera never looks from higher than this. 85 = no limit. Lower it so players can\'t peek over a wall into a secret'),
    zoomMax: N('Max distance (m)', 0, 0, 40, 0.5, 'The camera never pulls back farther than this (zoom included). 0 = no limit. Keeps a wide view from showing what lies beyond a wall'),
    seeThrough: S('See-through', ['auto', 'never'], 'auto', 'never: while the hero is inside, nothing is faded away in front of the camera, the hero\'s silhouette is not shown through walls, and the camera never looks through a wall. Use it around secrets'),
    once: B('Only once', false, 'Works the first visit only (reveals)'),
    channel: T('Only while channel on', '', 'Channel name: the shot is active only while this channel is on (rules can switch shots)'),
  },
  emits: [], accepts: ['appear', 'vanish', 'toggle'],
  buildMesh: (part) => camVolumeMesh(part),
  create: (part, ctx) => new CamVolume(part, ctx),
};


// ------------------------------------------------------------------ F5: camera blocker (invisible, lens-only box)
const BLK = [4, 4, 4];
const _c = new THREE.Vector3();
// world AABB of a yawed box of half extents hx, hz and height hgt standing on pos (bottom-centre origin)
function yawBox(pos, yaw, hx, hgt, hz, out, pad = 0) {
  const c = Math.abs(Math.cos(yaw || 0)), s = Math.abs(Math.sin(yaw || 0));
  const ex = hx * c + hz * s + pad, ez = hx * s + hz * c + pad;
  out.min.set(pos.x - ex, pos.y - pad, pos.z - ez); out.max.set(pos.x + ex, pos.y + hgt + pad, pos.z + ez);
  return out;
}
function blockerMesh(part) {
  const pp = part?.props || {}, view = pp.blocksView !== false;
  const col = view ? 0xff4d6d : 0xffa24d;
  const [w, h, d] = BLK;
  const g = wireVolume(false, w, h, d, col);
  // diagonal hazard stripes on the four sides so it reads as "no camera here"
  const stripes = new THREE.Group(), sm = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide });
  for (let i = -3; i <= 3; i++) {
    for (const [x, z, ry] of [[0, d / 2, 0], [0, -d / 2, 0], [w / 2, 0, Math.PI / 2], [-w / 2, 0, Math.PI / 2]]) {
      const st = new THREE.Mesh(new THREE.PlaneGeometry(0.3, h * 1.3), sm); st.position.set(x, h / 2, z); st.rotation.set(0, ry, 0.6); st.translateX(i * 0.65); st.scale.y = 0.75; stripes.add(st);
    }
  }
  g.add(stripes);
  const glyph = camGlyph(col); glyph.scale.setScalar(2); glyph.position.set(0, h + 0.8, 0); g.add(glyph);
  const bar = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.16, 0.16), new THREE.MeshBasicMaterial({ color: 0xffffff })); bar.rotation.z = Math.PI / 4; bar.position.set(0, h + 0.8, 0.45); g.add(bar);
  if (view) { const eye = noSeeGlyph(col); eye.position.set(0, h + 2.4, 0); g.add(eye); }
  return g;
}
export class CamBlocker extends Entity {
  constructor(part, ctx) {
    super(part, ctx, { object3D: new THREE.Group(), colliders: [] });
    const pp = part.props || {};
    this.noSlow = true; this.alwaysActive = true; this.isCamBlocker = true;
    this.blocksView = pp.blocksView !== false; this.channel = String(pp.channel ?? '').trim();
    this.name = String(pp.name ?? '').trim();
  }
  // world AABB for the rig (collision.boxes / safe boxes); false while off
  camBox(b) {
    if (this.inactive || this.alive === false) return false;
    if (this.channel) { let on = false; try { on = !!this.ctx.signals?.get?.(this.channel); } catch (e) { on = false; } if (!on) return false; }
    const sx = Math.abs(this.scale?.x || 1), sy = Math.abs(this.scale?.y || 1), sz = Math.abs(this.scale?.z || 1);
    yawBox(this.pos, this.yaw, (BLK[0] * sx) / 2, BLK[1] * sy, (BLK[2] * sz) / 2, b, 0);
    b.lens = true; b.view = this.blocksView;
    return true;
  }
}
const camBlocker = {
  id: 'cam_blocker', category: 'logic', label: 'Camera Blocker', scaleMode: 'xyz', size: BLK,
  tags: ['camera', 'cam', 'blocker', 'secret', 'hide', 'wall', 'limit', 'invisible', 'logic', 'view'],
  description: 'Invisible box the camera can\'t enter or look through. The hero walks through it freely. Wrap it around a secret room so nobody can peek in, or use it to keep the camera out of places it should not go.',
  props: {
    name: T('Name', '', 'Rules can switch it by this name or its group'),
    blocksView: B('Hides what\'s inside', true, 'On: nothing inside is ever faded away for the camera and the hero\'s silhouette is not shown through it. Off: it only keeps the camera out'),
    channel: T('Only while channel on', '', 'Channel name: it works only while this channel is on (blank = always). Switch it off when the secret is found'),
  },
  emits: [], accepts: ['appear', 'vanish', 'toggle'],
  buildMesh: (part) => blockerMesh(part),
  create: (part, ctx) => new CamBlocker(part, ctx),
};

// ------------------------------------------------------------------ F5: camera curtain (visible, walk-through, never see-through)
const CUR = [4, 3.5, 0.3];
const CURTAIN_LOOKS = ['drape', 'vines', 'hedge'];
const CURTAIN_COLORS = { drape: 0x9b3b5a, vines: 0x3f8f3a, hedge: 0x2f7d38 };
const curMat = (kit, color, opts) => (kit?.mat ? kit.mat(color, opts) : new THREE.MeshToonMaterial({ color, ...(opts || {}) }));
// strips hang from pivots at the top (y = h): the entity sways them when the hero walks through
function curtainMesh(part, kit) {
  const pp = part?.props || {}, look = CURTAIN_LOOKS.includes(pp.look) ? pp.look : 'drape';
  let col = typeof pp.color === 'string' && /^#?[0-9a-f]{6}$/i.test(pp.color) ? parseInt(pp.color.replace('#', ''), 16) : Number.isFinite(+pp.color) && pp.color !== '' && pp.color != null ? +pp.color : CURTAIN_COLORS[look];
  if (look !== 'drape' && col === CURTAIN_COLORS.drape) col = CURTAIN_COLORS[look];
  const [w, h] = CUR, g = new THREE.Group(); g.name = 'curtain';
  const c0 = new THREE.Color(col), dark = c0.clone().multiplyScalar(0.7).getHex(), light = c0.clone().lerp(new THREE.Color(look === 'drape' ? 0xffffff : 0xc8e65a), look === 'drape' ? 0.18 : 0.35).getHex();
  const strips = [];
  if (look === 'drape') {
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, w + 0.4, 10).rotateZ(Math.PI / 2), curMat(kit, 0xc9a35a)); rod.position.y = h + 0.05; g.add(rod);
    for (const sx of [-1, 1]) { const knob = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), curMat(kit, 0xe0bf6a)); knob.position.set(sx * (w / 2 + 0.22), h + 0.05, 0); g.add(knob); }
    const n = 8, sw = w / n;
    for (let i = 0; i < n; i++) {
      const geo = new THREE.PlaneGeometry(sw * 1.08, h - 0.05, 4, 6); const pa = geo.attributes.position;
      for (let k = 0; k < pa.count; k++) { const x = pa.getX(k); pa.setZ(k, Math.cos((x / sw) * Math.PI * 2) * 0.07); }
      geo.translate(0, -(h - 0.05) / 2, 0); geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, curMat(kit, i % 2 ? col : light, { side: THREE.DoubleSide })); m.position.set(-w / 2 + sw * (i + 0.5), h, 0); g.add(m); strips.push(m);
    }
    const hem = new THREE.Mesh(new THREE.BoxGeometry(w, 0.08, 0.05), curMat(kit, 0xe0bf6a)); hem.position.y = 0.06; strips[0] && g.add(hem); hem.visible = false;
  } else {
    // vines / hedge: a dense back sheet plus hanging strands with leaf clumps in front (no gaps to peek through)
    const back = new THREE.Mesh(new THREE.PlaneGeometry(w, h), curMat(kit, dark, { side: THREE.DoubleSide })); back.position.set(0, h / 2, -0.04);
    const n = look === 'hedge' ? 7 : 10, sw = w / n;
    if (look === 'vines') { g.add(back); strips.push(back); back.geometry.translate(0, h / 2, 0); back.position.y = 0; }
    for (let i = 0; i < n; i++) {
      const s0 = new THREE.Group(); s0.position.set(-w / 2 + sw * (i + 0.5), h, 0.02);
      const len = look === 'hedge' ? h : h * (0.85 + ((i * 37) % 11) / 70);
      if (look === 'vines') { const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, len, 5), curMat(kit, 0x5b6b2a)); stem.position.y = -len / 2; s0.add(stem); }
      const leaves = look === 'hedge' ? 6 : 7;
      for (let k = 0; k < leaves; k++) {
        const r = look === 'hedge' ? sw * 0.62 : 0.2 + ((i + k) % 3) * 0.04;
        const leaf = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 0), curMat(kit, (i + k) % 3 === 0 ? light : col));
        leaf.position.set((((i * 7 + k * 3) % 5) - 2) * 0.04, -((k + 0.5) / leaves) * len, look === 'hedge' ? 0.02 : 0.06); leaf.rotation.set(k, i, k * 0.5); s0.add(leaf);
      }
      g.add(s0); strips.push(s0);
    }
    if (look === 'hedge') { back.position.set(0, h / 2, 0); g.add(back); }
  }
  g.userData.strips = strips;
  return g;
}
export class CamCurtain extends Entity {
  constructor(part, ctx) {
    super(part, ctx, { colliders: [] });
    this.noSlow = true; this.camSolid = true; this.isCurtain = true; this.noBatch = true;
    this.strips = (this.object3D?.userData?.strips || []).map((m) => ({ m, a: 0, v: 0, z: 0, zv: 0 }));
    this._b = { min: new THREE.Vector3(), max: new THREE.Vector3(), lens: false, view: true };
  }
  dims() { return { hx: (CUR[0] * Math.abs(this.scale?.x || 1)) / 2, h: CUR[1] * Math.abs(this.scale?.y || 1), hz: Math.max(0.25, (CUR[2] * Math.abs(this.scale?.z || 1)) / 2) }; }
  camBox(b) { if (this.inactive || this.alive === false) return false; const d = this.dims(); yawBox(this.pos, this.yaw, d.hx, d.h, d.hz, b, 0.12); b.lens = false; b.view = true; return true; }
  update(dt) {
    const p = this.ctx.player; if (!p?.pos || !this.strips.length || !(dt > 0)) return;
    // sway: strips near the hero are pushed along his motion (local z) and spring back
    const d = this.dims(), c = Math.cos(this.yaw || 0), s = Math.sin(this.yaw || 0);
    const dx = p.pos.x - this.pos.x, dz = p.pos.z - this.pos.z, lx = dx * c - dz * s, lz = dx * s + dz * c, ly = p.pos.y - this.pos.y;
    const vz = p.vel.x * s + p.vel.z * c, near = Math.abs(lz) < 0.9 && ly > -1.5 && ly < d.h;
    const sx = Math.abs(this.scale?.x || 1) || 1;
    for (const st of this.strips) {
      const px = st.m.position.x * sx, push = near ? Math.max(0, 1 - Math.abs(px - lx) / 0.9) : 0;
      const tgt = push * Math.max(-0.9, Math.min(0.9, -vz * 0.12 + Math.sign(-lz || 1) * 0.25 * (near ? 1 : 0)));
      st.v += ((tgt - st.a) * 60 - st.v * 7) * dt; st.a += st.v * dt;
      st.m.rotation.x = st.a;
    }
  }
}
const camCurtain = {
  id: 'cam_curtain', category: 'land', decor: true, label: 'Secret Curtain', scaleMode: 'xyz', size: CUR, camSolid: true, noBatch: true,
  tags: ['camera', 'secret', 'curtain', 'drape', 'vines', 'hedge', 'hide', 'door', 'passage', 'decor'],
  description: 'A curtain, vine veil or hedge the hero walks straight through, that the camera never sees through: no fading, no silhouette behind it. Hang it over a secret passage.',
  props: {
    look: S('Look', CURTAIN_LOOKS, 'drape', 'drape: a cloth curtain on a rod. vines: hanging vines over a leafy sheet. hedge: a bushy wall of leaves'),
    color: { type: 'color', label: 'Colour', default: CURTAIN_COLORS.drape, tip: 'Main colour (vines and hedge keep their greens until you pick another colour)' },
  },
  emits: [], accepts: ['appear', 'vanish', 'toggle'],
  buildMesh: (part, kit) => curtainMesh(part, kit),
  create: (part, ctx) => new CamCurtain(part, ctx),
};

// ------------------------------------------------------------------ F5: "Camera can't see through" on any part
// A part settings section (editor only; loaded lazily so the play build never pulls the editor in): $camSolid on the part.
const CAM_OWN = new Set(['cam_volume', 'cam_blocker', 'cam_curtain']);
if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  setTimeout(() => {
    import('../editor/PropsPanel.js').then(({ registerPropSection }) => {
      registerPropSection({
        id: 'camsecret', title: 'Camera', icon: 'camera', order: 55,
        appliesTo: (c) => c.parts.length > 0 && c.parts.every((p) => !CAM_OWN.has(p.type) && (c.defs?.find?.((d) => d?.id === p.type)?.category ?? '') !== 'logic'),
        summary: (c) => { const v = c.values('$camSolid').filter(Boolean).length; return v ? (v === c.parts.length ? 'Camera can\'t see through' : `${v} hide from the camera`) : 'Normal'; },
        render(el, c) {
          const vs = c.values('$camSolid').map((v) => !!v);
          el.append(c.row('Camera can\'t see through', c.control({ type: 'bool' }, vs, { live() {}, commit: (v) => c.set('$camSolid', v ? true : undefined, v ? 'Camera can\'t see through' : 'Camera sees through') }), !vs.every((x) => x === vs[0]),
            'For secret walls: the camera never fades this part away, never shows the hero\'s silhouette through it and never looks through it. Hidden rooms behind it stay hidden. (Tip: a Camera Blocker around the room keeps the camera out too.)', { cls: 'tb-row-toggle' }));
        },
      });
    }).catch(() => {});
  }, 0);
}

export default [camVolume, camBlocker, camCurtain];
