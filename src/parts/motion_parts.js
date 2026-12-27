// v3 Wave 1 Motion stream (V1-05). Shared motion parts (imported by src/franchises/meadow/index.js).
//   path_track  — a named shared path anything can ride ($motion.track = name). Geometry: preset shape props or a drawn
//                 props.$path {pts, nodes, sharp} (path widget, Wave 2). Spawns N evenly spaced riders of any part type and
//                 spreads parts that ride it. Draws a dotted guide / rail / glow line in play (or nothing).
//   rider_ring  — N copies of any part orbiting a centre (flat carousel or upright wheel), evenly spaced.
//   motion_anchor — invisible group leader: give it a $group and $motion with rigid:true to move a whole build as one piece.
import * as THREE from 'three';
import { Entity } from '../play/Entity.js';
import { makePath } from '../motion/Path.js';
import { trackLocalSpec, trackName, TRACK_SHAPES } from '../motion/tracks.js';
import { line, arrowHead, unscaled } from './mech_gizmo.js';

const P = (part) => part?.props || {};
const num = (v, d) => (v !== null && v !== '' && v !== undefined && Number.isFinite(+v) ? +v : d);
const yawOf = (part) => ((part?.rot || 0) * Math.PI) / 2 + ((part?.yaw || 0) * Math.PI) / 180;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const TRACK_COLORS = { gold: 0xffd23f, sky: 0x52c8ff, mint: 0x52e0a0, pink: 0xff7ab8, white: 0xf4f6ff, ember: 0xff8a3d };
const NO_RIDE = new Set(['path_track', 'rider_ring', 'motion_anchor', 'start']);

function localPath(part) { const sp = trackLocalSpec(part); return makePath(sp); }

// play visual: dots / rail / glow along the local path (instanced; capped)
function trackVisual(path, style, color, kit) {
  const g = new THREE.Group(); g.name = 'trackVisual';
  if (style === 'none' || !(path.length > 0)) return g;
  const c = TRACK_COLORS[color] ?? TRACK_COLORS.gold;
  if (style === 'dots' || style === 'glow') {
    const step = style === 'glow' ? 0.6 : 1.0; const n = Math.min(3000, Math.max(2, Math.floor(path.length / step) + (path.closed ? 0 : 1)));
    const geo = new THREE.SphereGeometry(style === 'glow' ? 0.09 : 0.11, 8, 6);
    const m = style === 'glow' ? kit.glow(c) : kit.mat(c, { emissive: kit.col(c), emissiveIntensity: 0.35 });
    const im = new THREE.InstancedMesh(geo, m, n); const mt = new THREE.Matrix4(); const p = V(0, 0, 0);
    for (let i = 0; i < n; i++) { const s = path.closed ? (i / n) * path.length : (i / Math.max(1, n - 1)) * path.length; path.at(s, p); mt.makeTranslation(p.x, p.y + 0.05, p.z); im.setMatrixAt(i, mt); }
    im.instanceMatrix.needsUpdate = true; im.castShadow = false; im.receiveShadow = false; im.computeBoundingSphere?.(); g.add(im);
  }
  if (style === 'rail' || style === 'glow') {
    const curve = new THREE.Curve(); curve.getPoint = (t, out = V(0, 0, 0)) => path.at(Math.min(path.length, t * path.length) - (path.closed && t >= 1 ? 1e-6 : 0), out);
    const segs = Math.min(1200, Math.max(8, Math.ceil(path.length / 0.35)));
    const tube = new THREE.TubeGeometry(curve, segs, style === 'glow' ? 0.035 : 0.07, 6, path.closed);
    const mesh = new THREE.Mesh(tube, style === 'glow' ? kit.glow(c) : kit.mat(0x8f98a8, { metalness: 0.4, roughness: 0.45 })); mesh.castShadow = false; g.add(mesh);
    if (style === 'rail') { // sleepers every 1.2 m so speed reads at a glance
      const n = Math.min(1500, Math.floor(path.length / 1.2)); if (n > 0) {
        const geo = new THREE.BoxGeometry(0.42, 0.06, 0.12); const im = new THREE.InstancedMesh(geo, kit.mat(c), n); const mt = new THREE.Matrix4(), q = new THREE.Quaternion(), p = V(0, 0, 0), tg = V(0, 0, 1), one = V(1, 1, 1);
        for (let i = 0; i < n; i++) { const s = (i + 0.5) * (path.length / n); path.at(s, p); path.tangentAt(s, tg); q.setFromAxisAngle(V(0, 1, 0), Math.atan2(tg.x, tg.z)); mt.compose(p.setY(p.y - 0.06), q, one); im.setMatrixAt(i, mt); }
        im.instanceMatrix.needsUpdate = true; im.castShadow = false; im.computeBoundingSphere?.(); g.add(im);
      }
    }
  }
  return g;
}
// editor-only overlay: the curve, node knobs, a direction arrow, rider ghosts (hidden in play)
function trackEditorOverlay(part, path, kit) {
  const g = new THREE.Group(); g.name = 'editorOnly';
  const pts = path.sample(0.4).map((q) => V(q[0], q[1] + 0.08, q[2])); g.add(line(pts, 0x7ff3ff));
  const knob = kit.mat(0xffffff, { emissive: kit.col(0x7ff3ff), emissiveIntensity: 0.6 });
  const sp = trackLocalSpec(part);
  sp.pts.forEach((q, i) => { const m = new THREE.Mesh(new THREE.BoxGeometry(i === 0 ? 0.34 : 0.24, i === 0 ? 0.34 : 0.24, i === 0 ? 0.34 : 0.24), knob); m.position.set(+q[0] || 0, (+q[1] || 0) + 0.15, +q[2] || 0); g.add(m); });
  if (path.length > 0.5) { const s = Math.min(path.length * 0.5, 1.2); const a = path.at(s), t = path.tangentAt(s); g.add(arrowHead(kit, V(a.x, a.y + 0.3, a.z), V(t.x, t.y, t.z), 0x7ff3ff, 0.45)); }
  const n = Math.max(0, Math.min(64, Math.round(num(P(part).riders, 0)))); if (n && P(part).rider) {
    const dm = kit.mat(0xffd23f, { transparent: true, opacity: 0.55 });
    for (let i = 0; i < n; i++) { const s = path.closed ? (i / n) * path.length : (i / n) * path.length; const a = path.at(s); const d = new THREE.Mesh(new THREE.OctahedronGeometry(0.3, 0), dm); d.position.set(a.x, a.y + 0.5, a.z); g.add(d); }
  }
  return g;
}
function trackMarker(kit, color) {
  const g = new THREE.Group(); g.name = 'editorOnly';
  const c = TRACK_COLORS[color] ?? TRACK_COLORS.gold;
  g.add(kit.cyl(0.45, 0.5, 0.12, 0x3a4256, 20));
  const pole = kit.cyl(0.05, 0.05, 1.3, 'white', 8); pole.position.y = 0.12; g.add(pole);
  const flag = kit.box(0.55, 0.32, 0.04, c); flag.position.set(0.3, 1.05, 0); g.add(flag);
  const ar = kit.cone(0.22, 0.4, c, 3); ar.rotation.x = Math.PI / 2; ar.position.set(0, 0.2, 0.45); g.add(ar);
  return g;
}

class TrackEntity extends Entity {
  constructor(part, ctx) {
    super(part, ctx);
    this.object3D.traverse((o) => { if (o.name === 'editorOnly') o.visible = false; });
    this.name = trackName(part);
    this._riders = Math.max(0, Math.min(64, Math.round(num(P(part).riders, 0))));
    this._rider = typeof P(part).rider === 'string' ? P(part).rider : '';
  }
  get path() { return this.ctx.motion?.track?.(this.name) || null; }
  update() {
    // spawn riders once (after the level is built, so their $motion attaches through World._v3Entity)
    this.update = null;
    const type = this._rider, n = this._riders; if (!type || !n || NO_RIDE.has(type) || !this.ctx.registry?.getDef?.(type)) return;
    const path = this.path; if (!path) return;
    const pr = P(this.part); const groups = [this.name || 'track'];
    for (let i = 0; i < n; i++) {
      const ph = i / n, s = path.closed ? ph * path.length : (pr.mode === 'pingpong' || !pr.mode ? ph * path.length : ph * path.length);
      const a = path.at(s);
      const motion = { kind: 'path', track: this.name, phase: path.closed || pr.mode === 'loop' ? ph : ph * 0.5 };
      if (num(pr.lift, 0)) motion.offset = [0, num(pr.lift, 0), 0];
      try { this.ctx.spawn(type, { pos: [a.x, a.y + num(pr.lift, 0), a.z], yawRad: this.yaw, props: { $motion: motion, $group: groups } }); } catch (e) { console.error('[path_track] rider', e); }
    }
  }
}

// a ready-made route is sized by its settings, a drawn one by its points
const trackMeasures = (part) => {
  const s = P(part).shape || 'circle', y = { prop: 'rise', signed: true };
  return s === 'custom' && P(part).$path?.pts?.length ? {} : s === 'circle' ? { x: 'length', y, z: 'length' } : s === 'line' || s === 'custom' ? { y, z: 'length' } : s === 'helix' ? { x: 'width', y, z: 'width' } : { x: 'width', y, z: 'length' };
};
// the outline goes round the whole route and the marker it starts from
const boxes = new Map();
function trackBox(part) {
  const { shape, length, width, rise, turns, curve, radius, closed, $path } = P(part), key = JSON.stringify([shape, length, width, rise, turns, curve, radius, closed, $path]);
  let b = boxes.get(key); if (b) return b;
  const lo = [0, 0, 0], hi = [0, 0, 0]; let path = null; try { path = localPath(part); } catch (e) { /* a route with no points yet */ }
  if (path?.length > 0) for (let i = 0; i <= 96; i++) { const p = path.at((i / 96) * path.length); [p.x, p.y, p.z].forEach((v, k) => { lo[k] = Math.min(lo[k], v); hi[k] = Math.max(hi[k], v); }); }
  b = { size: [hi[0] - lo[0] + 0.6, hi[1] - lo[1] + 1.4, hi[2] - lo[2] + 0.6], base: [(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2] };
  if (boxes.size > 200) boxes.clear(); boxes.set(key, b); return b;
}
const pathTrack = {
  id: 'path_track', category: 'contraptions', label: 'Path Track', description: 'A named route that platforms, coins, enemies, hazards and water can follow. Pick riders here, or give any part a motion that rides this track.',
  size: [10.6, 1.4, 10.6], scaleMode: 'none', measures: trackMeasures, sizeFor: (part) => trackBox(part).size, baseFor: (part) => trackBox(part).base,
  tags: ['motion', 'path', 'track', 'rail', 'route', 'conveyor'],
  props: {
    name: { type: 'text', label: 'Track name', default: 'Track 1', tip: 'Parts ride a track by this name. Keep names unique in a level.' },
    shape: { type: 'select', label: 'Shape', options: TRACK_SHAPES, default: 'circle', tip: 'A ready-made route. Custom uses the points drawn with the path tool.' },
    length: { type: 'number', label: 'Length (m)', default: 10, min: 1, max: 200, step: 0.5, tip: 'Size of the route along its facing (circle: diameter).' },
    width: { type: 'number', label: 'Width (m)', default: 6, min: 0.5, max: 200, step: 0.5, tip: 'Size of the route side to side.' },
    rise: { type: 'number', label: 'Rise (m)', default: 0, min: -60, max: 60, step: 0.5, tip: 'How much higher the far side of the route is.' },
    turns: { type: 'number', label: 'Turns', default: 2, min: 0.25, max: 40, step: 0.25, tip: 'Helix and wave shapes: how many turns or wiggles.' },
    curve: { type: 'select', label: 'Corners', options: ['auto', 'line', 'smooth', 'round'], default: 'auto', tip: 'Straight lines, a smooth curve through every point, or straight lines with rounded corners.' },
    radius: { type: 'number', label: 'Corner radius (m)', default: 1.5, min: 0.1, max: 30, step: 0.1, tip: 'Rounded corners only.' },
    closed: { type: 'bool', label: 'Closed loop', default: true, tip: 'Custom routes: join the last point back to the first.' },
    rider: { type: 'parttype', label: 'Riders', default: '', tip: 'A part to put on the track when play starts (platforms, coins, enemies, saws, water blobs...).' },
    riders: { type: 'number', label: 'How many riders', default: 4, min: 0, max: 64, step: 1, tip: 'Riders are spread evenly along the track.' },
    lift: { type: 'number', label: 'Ride height (m)', default: 0, min: -10, max: 10, step: 0.25, tip: 'Riders travel this far above the line.' },
    speed: { type: 'number', label: 'Speed (m/s)', default: 3, min: 0, max: 40, step: 0.25, tip: 'Riders of this track move this fast unless they set their own speed.' },
    mode: { type: 'select', label: 'At the end', options: ['loop', 'pingpong', 'once', 'onSignal'], default: 'loop', tip: 'Loop round, go back and forth, stop at the end, or move only while the signal is on.' },
    orient: { type: 'select', label: 'Facing', options: ['keep', 'follow', 'bank'], default: 'keep', tip: 'Keep facing, face along the track, or face along and lean into turns.' },
    spread: { type: 'bool', label: 'Spread riders evenly', default: true, tip: 'Parts that ride this track are spaced evenly. Off: each starts where it was placed.' },
    channel: { type: 'text', label: 'Only while signal', default: '', tip: 'Riders move only while this signal is on (blank = always).' },
    show: { type: 'select', label: 'Show in play', options: ['dots', 'rail', 'glow', 'none'], default: 'dots', tip: 'How the route looks while playing.' },
    color: { type: 'select', label: 'Colour', options: Object.keys(TRACK_COLORS), default: 'gold', tip: 'Colour of the dots, glow or rail sleepers.' },
  },
  buildMesh: (part, kit) => {
    const pr = P(part); const path = localPath(part); const g = kit.group();
    g.add(trackVisual(path, pr.show || 'dots', pr.color, kit));
    g.add(trackMarker(kit, pr.color));
    g.add(trackEditorOverlay(part, path, kit));
    return g;
  },
  create: (part, ctx) => new TrackEntity(part, ctx),
  editorGizmo: (part, kit) => { const g = kit.group(); const path = localPath(part); const pts = path.sample(0.5).map((q) => V(q[0], q[1] + 0.12, q[2])); g.add(line(pts, 0xffffff)); return unscaled(g); },
};

// ------------------------------------------------------------------ rider ring
function ringLayout(part) {
  const pr = P(part); const n = Math.max(1, Math.min(48, Math.round(num(pr.count, 6)))), R = Math.max(0.5, num(pr.radius, 4)), up = pr.layout === 'upright';
  const out = [];
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; out.push(up ? [0, R + Math.cos(a + Math.PI) * R + num(pr.lift, 0), Math.sin(a) * R] : [Math.sin(a) * R, num(pr.lift, 0), Math.cos(a) * R]); }
  return { n, R, up, pts: out, center: up ? [0, R + num(pr.lift, 0), 0] : [0, num(pr.lift, 0), 0] };
}
class RingEntity extends Entity {
  constructor(part, ctx) { super(part, ctx); this.object3D.traverse((o) => { if (o.name === 'editorOnly') o.visible = false; }); }
  update() {
    this.update = null;
    const pr = P(this.part), type = typeof pr.rider === 'string' ? pr.rider : '';
    if (!type || NO_RIDE.has(type) || !this.ctx.registry?.getDef?.(type)) return;
    const L = ringLayout(this.part), yaw = this.yaw, c = Math.cos(yaw), s = Math.sin(yaw);
    const toW = (q) => [this.pos.x + q[0] * c + q[2] * s, this.pos.y + q[1], this.pos.z - q[0] * s + q[2] * c];
    const cw = toW(L.center); const groups = Array.isArray(this.part.props?.$group) ? this.part.props.$group : this.part.props?.$group ? [this.part.props.$group] : ['ring'];
    for (const q of L.pts) {
      const w = toW(q);
      // orbit centre in the rider's own frame (rider faces the ring's way): undo the ring yaw on the world offset
      const dx = cw[0] - w[0], dy = cw[1] - w[1], dz = cw[2] - w[2]; const lc = [dx * c - dz * s, dy, dx * s + dz * c];
      const motion = { kind: 'orbit', axis: L.up ? 'x' : 'y', center: lc, radius: L.R, period: Math.max(0.2, num(pr.period, 8)), dir: num(pr.dir, 1) < 0 ? -1 : 1, orient: pr.orient || 'keep' };
      if (pr.channel) motion.channel = pr.channel;
      try { this.ctx.spawn(type, { pos: w, yawRad: yaw, props: { $motion: motion, $group: groups } }); } catch (e) { console.error('[rider_ring]', e); }
    }
  }
}
const riderRing = {
  id: 'rider_ring', category: 'contraptions', label: 'Rider Ring', description: 'Copies of any part circling a centre: a coin carousel, a wheel of platforms, a ring of fire bars or spinning water blobs.',
  size: [2, 1, 2], scaleMode: 'none', tags: ['motion', 'orbit', 'wheel', 'carousel', 'ring', 'ferris'],
  props: {
    rider: { type: 'parttype', label: 'Riders', default: 'coin', tip: 'The part that goes round.' },
    count: { type: 'number', label: 'How many', default: 6, min: 1, max: 48, step: 1, tip: 'Riders are spaced evenly round the ring.' },
    radius: { type: 'number', label: 'Radius (m)', default: 4, min: 0.5, max: 60, step: 0.25, tip: 'Distance from the centre to each rider.' },
    period: { type: 'number', label: 'Seconds per turn', default: 8, min: 0.2, max: 600, step: 0.1, tip: 'Time for one full lap.' },
    dir: { type: 'select', label: 'Direction', options: [{ value: 1, label: 'Clockwise' }, { value: -1, label: 'Anticlockwise' }], default: 1, tip: 'Which way the ring turns.' },
    layout: { type: 'select', label: 'Layout', options: ['flat', 'upright'], default: 'flat', tip: 'Flat like a carousel, or upright like a big wheel (riders stay level).' },
    lift: { type: 'number', label: 'Height (m)', default: 0.5, min: -20, max: 60, step: 0.25, tip: 'Raise the whole ring.' },
    orient: { type: 'select', label: 'Facing', options: ['keep', 'follow'], default: 'keep', tip: 'Keep facing, or turn with the ring.' },
    channel: { type: 'text', label: 'Only while signal', default: '', tip: 'Turns only while this signal is on (blank = always).' },
  },
  buildMesh: (part, kit) => {
    const g = kit.group(); const L = ringLayout(part);
    const hub = kit.group(); hub.name = 'editorOnly';
    hub.add(kit.cyl(0.35, 0.4, 0.2, 0x3a4256, 16));
    const pts = []; for (let i = 0; i <= 64; i++) { const a = (i / 64) * Math.PI * 2; pts.push(L.up ? V(0, L.center[1] + Math.cos(a) * L.R, Math.sin(a) * L.R) : V(Math.sin(a) * L.R, L.center[1] + 0.05, Math.cos(a) * L.R)); }
    hub.add(line(pts, 0x7ff3ff));
    const dm = kit.mat(0xffd23f, { transparent: true, opacity: 0.6 });
    for (const q of L.pts) { const d = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), dm); d.position.set(q[0], q[1] + 0.3, q[2]); hub.add(d); }
    g.add(hub); return g;
  },
  create: (part, ctx) => new RingEntity(part, ctx),
};

// ------------------------------------------------------------------ motion anchor (rigid group leader)
class AnchorEntity extends Entity {
  constructor(part, ctx) {
    super(part, ctx); this.object3D.traverse((o) => { if (o.name === 'editorOnly') o.visible = false; });
    // an anchor without its own $motion gets one from its props (so it works from the props panel alone)
    const pr = P(part);
    if (!pr.$motion && pr.kind && pr.kind !== 'none') {
      const m = { kind: pr.kind, rigid: true, speed: num(pr.speed, 3), period: num(pr.period, 6), mode: pr.mode || undefined };
      if (pr.kind === 'line') m.pts = [[0, 0, 0], (() => { const y = yawOf(part), d = num(pr.distance, 8); return [Math.sin(y) * d, num(pr.rise, 0), Math.cos(y) * d]; })()];
      if (pr.kind === 'path' && pr.track) { m.track = pr.track; delete m.period; }
      if (pr.kind === 'pivot') { m.angle = num(pr.angle, 90); m.time = num(pr.period, 6) / 2; m.axis = pr.axis || 'x'; delete m.period; }
      if (pr.kind === 'spin' || pr.kind === 'orbit' || pr.kind === 'bob' || pr.kind === 'swing') { m.axis = pr.axis || (pr.kind === 'swing' ? 'x' : 'y'); delete m.speed; }
      if (pr.channel) { m.channel = pr.channel; if (pr.kind === 'pivot' || pr.kind === 'line') m.mode = 'onSignal'; }
      if (pr.startOn && pr.startOn !== 'always') m.startOn = pr.startOn;
      part.props.$motion = m; // World reads $motion after create (live part copy owned by World)
    }
  }
}
const motionAnchor = {
  id: 'motion_anchor', category: 'contraptions', label: 'Motion Anchor', description: 'Moves a whole group as one piece: ships, rotating rooms, folding floors. Put it and the parts in the same group.',
  size: [1, 1, 1], scaleMode: 'none', tags: ['motion', 'group', 'rigid', 'ship', 'hinge', 'fold', 'convoy'],
  props: {
    kind: { type: 'select', label: 'Motion', options: ['line', 'path', 'orbit', 'spin', 'bob', 'swing', 'pivot', 'none'], default: 'spin', tip: 'How the group moves, around this anchor.' },
    track: { type: 'text', label: 'Track name', default: '', tip: 'Path motion: the name of the Path Track to follow.' },
    distance: { type: 'number', label: 'Distance (m)', default: 8, min: 0.5, max: 200, step: 0.5, tip: 'Line motion: how far forward the group travels.' },
    rise: { type: 'number', label: 'Rise (m)', default: 0, min: -60, max: 60, step: 0.5, tip: 'Line motion: how far up it travels.' },
    speed: { type: 'number', label: 'Speed (m/s)', default: 3, min: 0.1, max: 40, step: 0.1, tip: 'Line and path motion.' },
    period: { type: 'number', label: 'Seconds per cycle', default: 6, min: 0.2, max: 600, step: 0.1, tip: 'Spin, orbit, bob, swing and pivot: time for one cycle.' },
    axis: { type: 'select', label: 'Axis', options: ['y', 'x', 'z'], default: 'y', tip: 'Turning axis, relative to the anchor\'s facing (y = upright).' },
    angle: { type: 'number', label: 'Fold angle', default: 90, min: -360, max: 360, step: 5, tip: 'Pivot motion: how far the group folds about the anchor.' },
    mode: { type: 'select', label: 'At the end', options: ['', 'loop', 'pingpong', 'once'], default: '', tip: 'Blank uses the natural choice for the motion.' },
    startOn: { type: 'select', label: 'Starts', options: ['always', 'touch', 'rule'], default: 'always', tip: 'Start at once, when the hero steps on the group, or when a rule says.' },
    channel: { type: 'text', label: 'Only while signal', default: '', tip: 'Moves only while this signal is on (pivot and line: folds out while on, back while off).' },
  },
  buildMesh: (part, kit) => { const g = kit.group(); const e = kit.group(); e.name = 'editorOnly'; e.add(kit.sphere(0.3, 0x7ff3ff, { emissive: kit.col(0x7ff3ff), emissiveIntensity: 0.5 })); const r = kit.torus(0.45, 0.04, 0xffffff); r.rotation.x = Math.PI / 2; r.position.y = 0.3; e.add(r); g.add(e); return g; },
  create: (part, ctx) => new AnchorEntity(part, ctx),
};

export default [pathTrack, riderRing, motionAnchor];
