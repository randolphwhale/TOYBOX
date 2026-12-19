// v3 Wave 2 stream V2-07 (Volumes, behaviour and camera UI) owns. editor_ux.md 7.2 (camera volume flows C1-C3) + camera.md 9.1 / 9.2.
//
// The Camera tab (Inspector, right dock).
//  - A Camera Volume selected: nine shot cards (Nudge, Zoom, Tilt, Look at, Fixed spot, Rail, Side-on, Top-down, Tower; one click,
//    sensible defaults), a live picture of the shot rendered from the game camera's point of view with a draggable hero dummy (drag
//    the little figure in the 3D view), a frustum showing where the camera sits, the knobs for that shot (direction with "Use my
//    heading", distance / pitch / lens, camera marker with "Use my current view", rail track, look-at target with a pick-in-view
//    eyedropper, lane), and the common rows (priority, blend, player can look around, only once, only while a channel is on).
//    **Look through** (C3) puts the editor view behind the game camera; drag the dummy and see exactly what the player will see; Esc.
//  - Nothing (or no camera volume) selected: the level's camera defaults in level.ext.camera (preset distance, follow strength, style
//    free / side-on / top-down with its direction, pitch and distance limits, start view), previewed from the Start marker, plus the
//    list of camera volumes in the level. Every edit is one undo step.
// The shot math mirrors src/play/camera/volumes.js (`shotPose`, pure, tested in dev/qa/v2_volumes.test.mjs).
import * as THREE from 'three';
import { registerPanel } from './registry.js';
import { registerCommand, getTool } from '../tools/registry.js';
import { h, esc, kbdHtml } from '../dom.js';
import { icon } from '../icons.js';
import { makePath } from '../../motion/Path.js';
import { trackPathOf } from '../../motion/tracks.js';
import { ZOOM_PRESETS } from '../../play/camera/options.js';
import { ensureV7Styles, hooks, volumeLabels, SetExtKey, CAM_WORD, groundProbe } from '../tools/volumeTool.js';

const TAU = Math.PI * 2, DEG = Math.PI / 180;
const r2 = (v) => Math.round(v * 1000) / 1000;
const num = (v, d) => (v === '' || v === null || v === undefined || !Number.isFinite(+v) ? d : +v);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const wrapDeg = (d) => { d = ((d % 360) + 360) % 360; return d > 180 ? d - 360 : d; };
const partYawRad = (p) => (((p?.rot || 0) * 90 + (p?.yaw || 0)) * DEG);
const CAM_SIZE = [8, 4, 8];
const AUTO_PITCH = -30;

export const SHOT_CARDS = [
  { mode: 'hintYaw', label: 'Nudge', tip: 'Gently turns the view along the arrow; the player can still look around' },
  { mode: 'zoom', label: 'Zoom', tip: 'Closer for tight spots, farther for a vista' },
  { mode: 'tilt', label: 'Tilt', tip: 'Looks down over a drop or up a shaft' },
  { mode: 'lookAt', label: 'Look at', tip: 'Keeps something important in view with the hero' },
  { mode: 'fixed', label: 'Fixed spot', tip: 'A stage camera at a spot you choose that turns to follow the hero' },
  { mode: 'rail', label: 'Rail', tip: 'The camera slides along a track (or along this volume)' },
  { mode: 'side2d', label: 'Side-on', tip: 'A side-on run: the hero keeps to a line' },
  { mode: 'topdown', label: 'Top-down', tip: 'Looks straight down for mazes and puzzles' },
  { mode: 'tower', label: 'Tower', tip: 'Circles the middle as the hero climbs around it' },
];
const MODE_COLOR = { hintYaw: '#2f9ee0', tilt: '#3aa898', zoom: '#5aa83a', lookAt: '#d99a00', fixed: '#ff7a45', rail: '#b05fe0', side2d: '#5a74ff', topdown: '#1fae86', tower: '#e0508a' };
const SVG = (inner) => `<svg viewBox="0 0 30 22" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;
const CAMG = (x, y, a = 0) => `<g transform="translate(${x} ${y}) rotate(${a})"><rect x="-3.6" y="-2.6" width="7.2" height="5.2" rx="1.2" fill="currentColor" stroke="none"/><path d="M3.6 -1.4 6.4 -2.8v5.6L3.6 1.4" fill="currentColor" stroke="none"/></g>`;
const HERO = (x, y) => `<circle cx="${x}" cy="${y - 4.4}" r="1.7" fill="currentColor" stroke="none"/><path d="M${x} ${y - 2.6}v3.6M${x - 2} ${y + 3}l2-2 2 2"/>`;
const MODE_SVG = {
  hintYaw: SVG(`<path d="M4 17c6-1 12-5 20-12" stroke-dasharray="2.5 2.5"/><path d="m20 4.5 4.5.5-.8 4.4"/>${HERO(9, 15)}`),
  zoom: SVG(`${CAMG(6, 11)}<path d="M12 6.5 25 3.5M12 15.5 25 18.5"/>${HERO(21, 14)}`),
  tilt: SVG(`${CAMG(6, 5, 35)}<path d="M9 8l12 9" stroke-dasharray="2.5 2.5"/><path d="M14 19h13"/>${HERO(22, 18)}`),
  lookAt: SVG(`${HERO(9, 15)}<path d="M23 4l1.3 2.7 3 .4-2.2 2 .6 3-2.7-1.5-2.7 1.5.6-3-2.2-2 3-.4z" fill="currentColor" stroke="none"/><path d="M12 12l8-4" stroke-dasharray="2 2"/>`),
  fixed: SVG(`${CAMG(6, 6, 25)}<rect x="11" y="11" width="16" height="8" rx="1.5" stroke-dasharray="2.5 2"/>${HERO(20, 17)}`),
  rail: SVG(`<path d="M3 6c6 0 8 5 13 5s7-4 11-4"/>${CAMG(13, 10)}${HERO(17, 19.5)}`),
  side2d: SVG(`<path d="M3 17h24"/>${HERO(15, 15)}<path d="M15 2v4" />${CAMG(15, 4.5, 90)}`),
  topdown: SVG(`${CAMG(15, 3.5, 90)}<rect x="6" y="9" width="18" height="11" rx="1.5" stroke-dasharray="2.5 2"/><circle cx="15" cy="14.5" r="2" fill="currentColor" stroke="none"/>`),
  tower: SVG(`<rect x="12" y="3" width="6" height="17" rx="1"/><path d="M4 13c3 5 19 5 22 0" stroke-dasharray="2.5 2"/>${CAMG(5, 12, -20)}`),
};
// defaults written when a card is picked (camera.md 9.4 maker presets)
function modeDefaults(mode, part, ed) {
  const pp = part.props || {}; const o = { mode };
  if (mode === 'zoom') { o.dist = num(pp.dist, 0) >= 2 ? pp.dist : 15; o.pitch = num(pp.pitch, AUTO_PITCH) > AUTO_PITCH ? pp.pitch : 26; o.fov = num(pp.fov, 0) >= 30 ? pp.fov : 64; }
  if (mode === 'tilt') { o.pitch = num(pp.pitch, AUTO_PITCH) > AUTO_PITCH ? pp.pitch : 45; o.strength = 0.8; }
  if (mode === 'side2d' || mode === 'topdown' || mode === 'hintYaw') o.yaw = headingFor(ed, part, mode === 'side2d' ? 90 : 0);
  if (mode === 'side2d') o.lane = pp.lane || 'line';
  if (mode === 'fixed') Object.assign(o, markerFromView(ed, part));
  if (mode === 'rail' && !String(pp.track || '').trim()) { const tr = ed.store.parts.find((p) => p.type === 'path_track' && p.props?.name); if (tr) o.track = tr.props.name; else { o.camX = num(pp.camX, 0) || -6; o.camY = num(pp.camY, 5); } }
  if (mode === 'lookAt' || mode === 'fixed') o.allowManual = 'auto';
  return o;
}

// ------------------------------------------------------------------ pure shot math (mirrors play/camera/volumes.js + CameraRig)
const dirFor = (yaw, pitch) => { const cp = Math.cos(pitch); return [-Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp]; };
export function volLocalToWorld(part, x, y, z) { const a = partYawRad(part), c = Math.cos(a), s = Math.sin(a); return [part.pos[0] + x * c + z * s, part.pos[1] + y, part.pos[2] - x * s + z * c]; }
export function worldToVolLocal(part, x, y, z) { const a = partYawRad(part), c = Math.cos(a), s = Math.sin(a), dx = x - part.pos[0], dz = z - part.pos[2]; return [dx * c - dz * s, y - part.pos[1], dx * s + dz * c]; }
// part: cam_volume; hero: {x,y,z} feet; o: {presetDist, presetPitch(rad), fov, track(Path), target([x,y,z]), size}
// -> {pos:[x,y,z], look:[x,y,z], fov, yaw, pitch}
export function shotPose(part, hero, o = {}) {
  const pp = part.props || {}, mode = pp.mode || 'hintYaw', size = o.size || CAM_SIZE, sc = part.scale || [1, 1, 1];
  const H = [hero.x, hero.y + 1.2, hero.z];
  const presetDist = num(o.presetDist, 9), presetPitch = num(o.presetPitch, 22 * DEG);
  const shotYaw = partYawRad(part) + num(pp.yaw, 0) * DEG;
  const pitchP = num(pp.pitch, AUTO_PITCH) > AUTO_PITCH ? clamp(num(pp.pitch, 22), -25, 80) * DEG : null;
  const distP = num(pp.dist, 0) >= 2 ? clamp(num(pp.dist, 9), 2, 60) : null, fovP = num(pp.fov, 0) >= 30 ? clamp(num(pp.fov, 60), 30, 90) : null;
  let yaw = shotYaw, pitch = pitchP ?? presetPitch, dist = distP ?? presetDist, fov = fovP ?? num(o.fov, 60), look = H.slice(), pos = null;
  if (mode === 'side2d') { yaw = shotYaw + Math.PI / 2; pitch = pitchP ?? 6 * DEG; dist = distP ?? 11; fov = fovP ?? 50; }
  else if (mode === 'topdown') { pitch = pitchP ?? 72 * DEG; dist = distP ?? 14; fov = fovP ?? 50; }
  else if (mode === 'tower') { const C = part.pos; if (Math.hypot(C[0] - H[0], C[2] - H[2]) > 0.5) yaw = Math.atan2(C[0] - H[0], C[2] - H[2]) + (pp.outward ? Math.PI : 0); }
  else if (mode === 'lookAt' && o.target) {
    const T = o.target, dx = T[0] - H[0], dz = T[2] - H[2], s = Math.hypot(dx, dz);
    if (s > 0.8) yaw = Math.atan2(dx, dz);
    pitch = clamp(16 * DEG - Math.atan2(T[1] - H[1], Math.max(1, s)) * 0.6, -20 * DEG, 55 * DEG);
    dist = distP ?? presetDist + clamp(s * 0.25 - 1, 0, 8);
    look = [H[0] + (T[0] - H[0]) * 0.25, H[1] + (T[1] - H[1]) * 0.25, H[2] + (T[2] - H[2]) * 0.25];
  } else if (mode === 'fixed') {
    pos = volLocalToWorld(part, num(pp.camX, 0), num(pp.camY, 5), num(pp.camZ, -6));
    const dolly = clamp(num(pp.dolly, 0), 0, 2);
    if (dolly > 0) { const d = [H[0] - pos[0], H[1] - pos[1], H[2] - pos[2]], L = Math.hypot(...d); if (L > 0.1) { const k = Math.min(dolly, Math.max(0, L - 4)) / L; pos = pos.map((v, i) => v + d[i] * k); } }
    if (o.target) look = o.target.slice();
  } else if (mode === 'rail') {
    let path = o.track || null;
    if (!path) { const hz = (size[2] * sc[2]) / 2; path = makePath({ pts: [volLocalToWorld(part, num(pp.camX, 0), num(pp.camY, 5), -hz), volLocalToWorld(part, num(pp.camX, 0), num(pp.camY, 5), hz)] }); }
    const n = path.nearest({ x: H[0], y: H[1], z: H[2] }); let s = (n?.s ?? 0) + clamp(num(pp.lead, 1.5), -5, 5);
    s = path.closed ? ((s % path.length) + path.length) % path.length : clamp(s, 0, path.length);
    const q = path.at(s, {}); pos = [q.x, q.y, q.z];
  }
  if (!pos) { const d = dirFor(yaw, pitch); pos = [H[0] + d[0] * dist, H[1] + d[1] * dist, H[2] + d[2] * dist]; }
  return { pos, look, fov, yaw, pitch, dist };
}
// the level default shot (camera.md 9.2) from a spawn point
export function levelShot(ext, spawn, spawnYaw = 0) {
  const lc = ext || {}; const z = ZOOM_PRESETS[clamp(Math.round(num(typeof lc.preset === 'string' ? ['close', 'normal', 'far'].indexOf(lc.preset) : lc.preset, 1)), 0, 2)] || ZOOM_PRESETS[1];
  const H = [spawn.x, spawn.y + 1.2, spawn.z];
  let yaw = lc.startYaw !== undefined && lc.startYaw !== null && lc.startYaw !== '' ? num(lc.startYaw, 0) * DEG : spawnYaw;
  let pitch = lc.startPitch !== undefined && lc.startPitch !== null && lc.startPitch !== '' ? num(lc.startPitch, z.pitch) * DEG : z.pitch * DEG, dist = z.dist, fov = 60;
  if (lc.style === 'side2d') { yaw = num(lc.styleYaw, 0) * DEG + Math.PI / 2; pitch = 6 * DEG; dist = 11; fov = 50; }
  if (lc.style === 'topdown') { yaw = num(lc.styleYaw, 0) * DEG; pitch = 72 * DEG; dist = 14; fov = 50; }
  pitch = clamp(pitch, num(lc.pitchMin, -25) * DEG, num(lc.pitchMax, 75) * DEG); if (lc.style !== 'side2d' && lc.style !== 'topdown') dist = clamp(dist, num(lc.distMin, 4), num(lc.distMax, 16));
  const d = dirFor(yaw, pitch);
  return { pos: [H[0] + d[0] * dist, H[1] + d[1] * dist, H[2] + d[2] * dist], look: H, fov, yaw, pitch, dist };
}

// ------------------------------------------------------------------ editor helpers
// game-camera heading (deg) of the editor view, relative to the part's own yaw, rounded to 5°
function headingFor(ed, part, extra = 0) { return Math.round(wrapDeg((ed.cam.yaw + Math.PI) / DEG - partYawRad(part) / DEG - extra) / 5) * 5; }
// fixed-spot default: where the editor view is, when that is a sensible stage camera; otherwise the same direction, pulled in
function markerFromView(ed, part) {
  const c = ed.camera.position, sc = part.scale || [1, 1, 1];
  const half = Math.hypot(CAM_SIZE[0] * sc[0], CAM_SIZE[2] * sc[2]) / 2, R = clamp(half + 4, 7, 22);
  let [x, y, z] = worldToVolLocal(part, c.x, c.y, c.z);
  const hd = Math.hypot(x, z);
  if (hd > R + 6 || y > 18 || y < 1) { const k = hd > 1e-3 ? R / hd : 0; x = hd > 1e-3 ? x * k : 0; z = hd > 1e-3 ? z * k : -R; y = clamp(R * 0.6, 4, 12); }
  return { camX: clamp(Math.round(x * 2) / 2, -60, 60), camY: clamp(Math.round(y * 2) / 2, -10, 60), camZ: clamp(Math.round(z * 2) / 2, -60, 60) };
}
function trackPath(ed, name) { const p = ed.store.parts.find((q) => q.type === 'path_track' && q.props?.name === name); if (!p) return null; try { return trackPathOf(p); } catch (e) { return null; } }
function targetPoint(ed, name) {
  name = String(name || '').trim(); if (!name) return null; const hits = ed.store.parts.filter((p) => p.props?.name === name || [].concat(p.props?.$group || []).includes(name)); if (!hits.length) return null;
  const s = [0, 0, 0]; for (const p of hits) { s[0] += p.pos[0]; s[1] += p.pos[1]; s[2] += p.pos[2]; } return [s[0] / hits.length, s[1] / hits.length + 1, s[2] / hits.length];
}
function spawnOf(ed) { const st = ed.store.parts.find((p) => p.type === 'start'); if (st) return { pos: { x: st.pos[0], y: st.pos[1], z: st.pos[2] }, yaw: partYawRad(st) }; const t = ed.cam.target; return { pos: { x: t.x, y: t.y, z: t.z }, yaw: 0 }; }

const HIDE_IN_SHOT = new Set(['cam_volume', 'trigger_zone', 'territory', 'current', 'wind_zone', 'camera_mark']);
// ------------------------------------------------------------------ shot renderer (offscreen: float target -> ACES + sRGB pass -> 8-bit readback)
const TONE_FS = `uniform sampler2D tSrc; uniform float uExp; varying vec2 vUv;
vec3 rrt(vec3 v){ vec3 a = v * (v + 0.0245786) - 0.000090537; vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081; return a / b; }
vec3 aces(vec3 c){ const mat3 I = mat3(0.59719,0.07600,0.02840, 0.35458,0.90834,0.13383, 0.04823,0.01566,0.83777); const mat3 O = mat3(1.60475,-0.10208,-0.00327, -0.53108,1.10813,-0.07276, -0.07367,-0.00605,1.07602); c *= uExp / 0.6; c = I * c; c = rrt(c); c = O * c; return clamp(c, 0.0, 1.0); }
vec3 srgb(vec3 c){ return mix(c * 12.92, pow(c, vec3(1.0/2.4)) * 1.055 - 0.055, step(0.0031308, c)); }
void main(){ vec4 t = texture2D(tSrc, vUv); gl_FragColor = vec4(srgb(aces(t.rgb)), 1.0); }`;
class ShotRenderer {
  constructor(ed) {
    this.ed = ed; this.W = 320; this.H = 180; this.cam = new THREE.PerspectiveCamera(60, this.W / this.H, 0.1, 2000);
    const r = ed.deps?.renderer; this.ok = !!r;
    if (!this.ok) return;
    const type = r.capabilities?.isWebGL2 ? THREE.HalfFloatType : THREE.UnsignedByteType;
    this.rtA = new THREE.WebGLRenderTarget(this.W, this.H, { type, depthBuffer: true, samples: r.capabilities?.isWebGL2 ? 4 : 0 });
    this.rtB = new THREE.WebGLRenderTarget(this.W, this.H, { type: THREE.UnsignedByteType, depthBuffer: false });
    this.quadScene = new THREE.Scene(); this.quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: { tSrc: { value: this.rtA.texture }, uExp: { value: r.toneMappingExposure || 1 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: TONE_FS, depthTest: false, depthWrite: false }));
    this.quadScene.add(this.quad); this.buf = new Uint8Array(this.W * this.H * 4);
  }
  // hide editor-only things (grids, gizmos, selection frames, volume parts, other ghosts) for one render
  render(pose, canvas, { hide = [] } = {}) {
    if (!this.ok || !canvas) return false;
    const ed = this.ed, r = ed.deps.renderer, scene = ed.deps.scene, S = ed.scene3d; const restore = [];
    const off = (o) => { if (o && o.visible) { o.visible = false; restore.push(o); } };
    off(S.overlay); off(S.ground); off(S.layerGrid); off(ed.tcHelper); for (const o of hide) off(o);
    for (const e of S.entries.values()) { off(e.gizmo); const t = e.part?.type; if (HIDE_IN_SHOT.has(t)) off(e.holder); }
    this.cam.fov = pose.fov || 60; this.cam.aspect = this.W / this.H; this.cam.near = 0.1; this.cam.far = 2000; this.cam.updateProjectionMatrix();
    this.cam.position.set(...pose.pos); this.cam.up.set(0, 1, 0); this.cam.lookAt(new THREE.Vector3(...pose.look)); this.cam.updateMatrixWorld();
    const prevT = r.getRenderTarget(), prevAuto = r.autoClear, prevXR = r.xr?.enabled; let ok = true;
    try {
      if (r.xr) r.xr.enabled = false; r.autoClear = true;
      r.setRenderTarget(this.rtA); r.clear(); r.render(scene, this.cam);
      this.quad.material.uniforms.uExp.value = r.toneMappingExposure || 1;
      r.setRenderTarget(this.rtB); r.render(this.quadScene, this.quadCam);
      r.readRenderTargetPixels(this.rtB, 0, 0, this.W, this.H, this.buf);
    } catch (e) { ok = false; console.warn('[cameraPanel] preview render failed', e); }
    finally { r.setRenderTarget(prevT); r.autoClear = prevAuto; if (r.xr) r.xr.enabled = prevXR; for (const o of restore) o.visible = true; }
    if (!ok) return false;
    if (canvas.width !== this.W) { canvas.width = this.W; canvas.height = this.H; }
    const cx = canvas.getContext('2d'); if (!cx) return false;
    this.img ||= cx.createImageData(this.W, this.H); const d = this.img.data, W4 = this.W * 4;
    for (let y = 0; y < this.H; y++) d.set(this.buf.subarray((this.H - 1 - y) * W4, (this.H - y) * W4), y * W4); // flip
    cx.putImageData(this.img, 0, 0);
    return true;
  }
  dispose() { this.rtA?.dispose(); this.rtB?.dispose(); this.quad?.geometry.dispose(); this.quad?.material.dispose(); }
}

// ------------------------------------------------------------------ 3D helpers: hero dummy + frustum
function makeDummy() {
  const g = new THREE.Group(); g.name = 'v7-hero-dummy';
  const mat = new THREE.MeshBasicMaterial({ color: 0xffb21a }), dark = new THREE.MeshBasicMaterial({ color: 0x2a3252 });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 0.6, 6, 14), mat); body.position.y = 0.62; g.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 12), mat); head.position.y = 1.42; g.add(head);
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), dark); eye.position.set(0.11, 1.47, 0.26); g.add(eye); const e2 = eye.clone(); e2.position.x = -0.11; g.add(e2);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.72, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffb21a, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide })); ring.position.y = 0.04; ring.name = 'ring'; g.add(ring);
  return g;
}
function makeFrustum(color = 0x2f8fe0) {
  const g = new THREE.Group(); g.name = 'v7-frustum';
  const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.95, depthTest: false });
  g.userData.lines = new THREE.LineSegments(new THREE.BufferGeometry(), mat); g.userData.lines.renderOrder = 35; g.add(g.userData.lines);
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.48, 0.42), new THREE.MeshBasicMaterial({ color, depthTest: false })); body.renderOrder = 36; g.userData.body = body; g.add(body);
  const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 0.3, 14).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x1b2340, depthTest: false })); lens.position.z = -0.34; lens.renderOrder = 37; body.add(lens);
  g.traverse((o) => { o.raycast = () => {}; });
  return g;
}
function setFrustum(g, pose, aspect = 16 / 9) {
  const P = new THREE.Vector3(...pose.pos), L = new THREE.Vector3(...pose.look), fwd = L.clone().sub(P); const dist = Math.max(1, fwd.length()); fwd.normalize();
  const right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0)); if (right.lengthSq() < 1e-6) right.set(1, 0, 0); right.normalize(); const up = new THREE.Vector3().crossVectors(right, fwd);
  const d = Math.min(dist, 6), hh = Math.tan((pose.fov || 60) * DEG / 2) * d, hw = hh * aspect; const C = P.clone().addScaledVector(fwd, d);
  const cs = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => C.clone().addScaledVector(right, a * hw).addScaledVector(up, b * hh));
  const pts = []; for (const c of cs) pts.push(P, c); for (let i = 0; i < 4; i++) pts.push(cs[i], cs[(i + 1) % 4]); pts.push(P, L);
  g.userData.lines.geometry.dispose(); g.userData.lines.geometry = new THREE.BufferGeometry().setFromPoints(pts);
  g.userData.body.position.copy(P); g.userData.body.lookAt(L); g.userData.body.rotateY(Math.PI);
}

// ------------------------------------------------------------------ panel view
const rowEl = (label, tip, ...ctl) => h('div', { class: 'tb-row' }, h('label', tip ? { 'data-tip': label, 'data-sub': tip } : {}, label), h('div', { class: 'tb-ctl' }, ...ctl));
const secEl = (title, ...kids) => h('div', { class: 'tb-sec' }, h('div', { class: 'tb-sec-title' }, title), ...kids);
const fmt = (v, step) => { const d = step >= 1 ? 0 : step >= 0.1 ? 1 : 2; return (+(+v).toFixed(d)).toString(); };

class CameraView {
  constructor(el, ed) {
    this.el = el; this.ed = ed; this.sig = ''; this.rev = 0; this.seenRev = -1; this.visible = false; this.dummies = new Map(); this.pvT = 0; this.dirty = true; this.liveOn = false;
    const bump = () => { this.rev++; this.dirty = true; }; for (const ev of ['changed', 'added', 'removed', 'reset', 'ext']) ed.store.on(ev, bump);
    this.renderer = null;
  }
  vol() { const ps = this.ed.selectedParts(); return ps.length === 1 && ps[0].type === 'cam_volume' ? ps[0] : null; }
  // ---- edits
  setProps(patch, label, live = false) {
    const ed = this.ed, v = this.vol(); if (!v) return; const fn = (p) => (p.id === v.id ? { props: { ...patch } } : {});
    if (live) { if (!this.liveOn) { ed.beginEdit(); this.liveOn = true; } ed.liveEdit(fn); }
    else if (this.liveOn) { this.liveOn = false; ed.liveEdit(fn); ed.commitEdit(label); } else ed.editSelected(fn, label);
    this.dirty = true;
  }
  commitLive(label) { if (this.liveOn) { this.liveOn = false; this.ed.commitEdit(label); } }
  setExt(patch, label) {
    const ed = this.ed, cur = ed.store.getExt?.()?.camera; const before = cur && Object.keys(cur).length ? structuredClone(cur) : undefined;
    const after = { ...(before || {}) }; for (const [k, val] of Object.entries(patch)) { if (val === undefined || val === null || val === '') delete after[k]; else after[k] = val; }
    const same = JSON.stringify(before || {}) === JSON.stringify(after);
    if (same) return; ed.history.push(new SetExtKey('camera', before, Object.keys(after).length ? after : undefined, label));
    this.dirty = true;
  }
  // ---- render
  render() {
    ensureV7Styles(); const v = this.vol(); this.cur = v;
    this.el.replaceChildren(v ? this.volumeUI(v) : this.levelUI()); this.dirty = true; this.syncHelpers();
  }
  preview(cap) {
    this.pv = h('canvas', { width: 320, height: 180, style: { aspectRatio: '16 / 9' } });
    this.pvCap = h('div', { class: 'v7-pv-cap' }, cap);
    this.pvNote = h('div', { class: 'v7-pv-badge tb-hidden' }, '');
    return h('div', { class: 'tb-sec' }, h('div', { class: 'v7-preview' }, this.pv, this.pvCap, this.pvNote));
  }
  num(label, tip, get, set, { min, max, step = 0.5, unit = '', hard } = {}) {
    const v = get(); const rng = h('input', { class: 'tb-range', type: 'range', min, max, step, value: clamp(v, min, max) }); const box = h('input', { class: 'tb-num', type: 'number', step, value: fmt(v, step) });
    const pc = (x) => ((clamp(x, min, max) - min) / (max - min || 1)) * 100 + '%'; rng.style.setProperty('--p', pc(v));
    rng.addEventListener('input', () => { box.value = fmt(+rng.value, step); rng.style.setProperty('--p', pc(+rng.value)); set(+rng.value, true); });
    rng.addEventListener('change', () => set(+rng.value, false, true));
    box.addEventListener('change', () => { let x = parseFloat(box.value); if (isNaN(x)) return; x = clamp(x, hard?.[0] ?? min, hard?.[1] ?? max); set(x, false); });
    return rowEl(label + (unit ? ` (${unit})` : ''), tip, rng, box);
  }
  pnum(label, tip, key, def, opts) { const v = this.cur; return this.num(label, tip, () => num(v.props?.[key], def), (x, live, end) => (end ? this.commitLive(label) : this.setProps({ [key]: x }, label, live)), opts); }
  seg(label, tip, opts, val, on) { return rowEl(label, tip, h('div', { class: 'v7-seg' }, opts.map(([v, t, tt]) => h('button', { class: val === v ? 'on' : '', 'data-v': String(v), 'data-tip': tt || t, onclick: () => on(v) }, t)))); }
  volumeUI(v) {
    const ed = this.ed, pp = v.props || {}, mode = pp.mode || 'hintYaw', card = SHOT_CARDS.find((c) => c.mode === mode) || SHOT_CARDS[0];
    const wrap = h('div', {}, h('div', { class: 'v7-head', style: { '--kc': MODE_COLOR[mode] } }, h('div', { class: 'v7-ico', html: icon('camera', 20) }), h('div', {}, h('b', {}, pp.name || 'Camera volume'), h('small', {}, card.tip))));
    wrap.append(h('div', { class: 'v7-modes' }, SHOT_CARDS.map((c) => h('button', { class: 'v7-mode' + (c.mode === mode ? ' on' : ''), 'data-shot': c.mode, style: { '--kc': MODE_COLOR[c.mode], color: c.mode === mode ? MODE_COLOR[c.mode] : '' }, 'data-tip': c.label, 'data-sub': c.tip, onclick: () => this.pickMode(c.mode), html: MODE_SVG[c.mode] + `<span style="color:var(--ink2)">${esc(c.label)}</span>` }))));
    wrap.append(this.preview('What the player sees'));
    wrap.append(h('div', { class: 'v7-btns' },
      h('button', { class: 'tb-act primary', 'data-act': 'look', 'data-tip': 'Look through', 'data-sub': 'See this shot full size; drag the hero dummy to try it', onclick: () => this.lookThrough(), html: icon('focus', 16) + 'Look through' }),
      h('button', { class: 'tb-act', 'data-tip': 'Put the hero dummy back in the middle', onclick: () => { this.dummies.delete(v.id); this.syncHelpers(); this.dirty = true; }, html: icon('restart', 16) + 'Reset dummy' })));
    wrap.append(h('p', { class: 'v7-p', style: { margin: '6px 2px 0' }, html: 'Drag the yellow <b>hero dummy</b> in the view to see how the shot follows.' }));
    const sec = secEl('Shot');
    const heading = (extra) => h('button', { class: 'tb-iconbtn', 'data-tip': 'Use my heading', 'data-sub': 'Point the shot the way the editor view is looking', onclick: () => this.setProps({ yaw: headingFor(ed, v, extra) }, 'Use my heading'), html: icon('camera', 15) });
    const yawRow = (label, tip, extra = 0) => { const r = this.pnum(label, tip, 'yaw', 0, { min: -180, max: 180, step: 5, unit: '°' }); r.querySelector('.tb-ctl').append(heading(extra)); return r; };
    if (mode === 'hintYaw') { sec.append(yawRow('Direction', 'Which way the arrow points the camera')); sec.append(this.pnum('Strength', 'How firmly it turns the view', 'strength', 0.7, { min: 0, max: 1, step: 0.05 })); }
    if (mode === 'tilt') { sec.append(this.pnum('Pitch', 'How far it looks down (up when negative)', 'pitch', 45, { min: -25, max: 80, step: 1, unit: '°' })); sec.append(this.pnum('Strength', 'How firmly it tilts', 'strength', 0.7, { min: 0, max: 1, step: 0.05 })); }
    if (mode === 'zoom') { sec.append(this.pnum('Distance', 'How far back the camera sits', 'dist', 15, { min: 2, max: 40, step: 0.5, unit: 'm' })); sec.append(this.pnum('Pitch', 'How far it looks down', 'pitch', 26, { min: -25, max: 80, step: 1, unit: '°' })); sec.append(this.pnum('Lens', 'Field of view: wider shows more', 'fov', 64, { min: 30, max: 80, step: 1, unit: '°' })); }
    if (mode === 'lookAt' || mode === 'fixed') sec.append(this.targetRow(v));
    if (mode === 'lookAt') sec.append(this.pnum('Strength', 'How firmly it keeps the target in view', 'strength', 0.7, { min: 0, max: 1, step: 0.05 }));
    if (mode === 'fixed') {
      sec.append(h('div', { class: 'v7-btns' }, h('button', { class: 'tb-act wide', 'data-tip': 'Use my current view', 'data-sub': 'Puts the camera where the editor view is now', onclick: () => this.setProps(markerFromView(ed, v), 'Use my current view'), html: icon('camera', 16) + 'Use my current view' })));
      sec.append(this.pnum('Camera X', 'Camera spot: sideways from the middle', 'camX', 0, { min: -30, max: 30, step: 0.5, unit: 'm', hard: [-60, 60] }));
      sec.append(this.pnum('Height', 'Camera spot: height above the floor of the volume', 'camY', 5, { min: -5, max: 30, step: 0.5, unit: 'm', hard: [-10, 60] }));
      sec.append(this.pnum('Camera Z', 'Camera spot: back (-) or front (+) of the middle', 'camZ', -6, { min: -30, max: 30, step: 0.5, unit: 'm', hard: [-60, 60] }));
      sec.append(this.pnum('Dolly', 'Drifts up to this far toward the hero', 'dolly', 0, { min: 0, max: 2, step: 0.1, unit: 'm' }));
    }
    if (mode === 'rail') {
      const tracks = ed.store.parts.filter((p) => p.type === 'path_track' && p.props?.name).map((p) => p.props.name);
      sec.append(rowEl('Track', 'A Path Track the camera rides (or along this volume at the camera spot)', h('select', { class: 'tb-select', onchange: (e) => this.setProps({ track: e.target.value }, 'Rail track') }, h('option', { value: '', selected: !pp.track }, 'Along this volume'), tracks.map((n) => h('option', { value: n, selected: pp.track === n }, n)))));
      if (!pp.track) { sec.append(this.pnum('Side', 'How far to the side the rail runs', 'camX', 0, { min: -30, max: 30, step: 0.5, unit: 'm', hard: [-60, 60] })); sec.append(this.pnum('Height', 'Height of the rail', 'camY', 5, { min: -5, max: 30, step: 0.5, unit: 'm', hard: [-10, 60] })); }
      sec.append(this.pnum('Lead', 'How far ahead of the hero the camera rides', 'lead', 1.5, { min: -5, max: 5, step: 0.25, unit: 'm' }));
    }
    if (mode === 'side2d') {
      sec.append(yawRow('Run along', 'The direction of the side-on run (the camera looks across it)', 90));
      sec.append(this.seg('Keep to line', 'Line: the hero stays on the line of play. Path: follows a curve. Off: free', [['line', 'Line'], ['path', 'Path'], ['off', 'Off']], pp.lane || 'line', (x) => this.setProps({ lane: x }, 'Lane')));
      sec.append(this.pnum('Distance', 'How far the camera sits (0 = 11 m)', 'dist', 0, { min: 0, max: 40, step: 0.5, unit: 'm' }));
    }
    if (mode === 'topdown') { sec.append(yawRow('Up is', 'Which way is up on screen')); sec.append(this.pnum('Height', 'How far above (0 = 14 m)', 'dist', 0, { min: 0, max: 40, step: 0.5, unit: 'm' })); }
    if (mode === 'tower') { sec.append(rowEl('Look outward', 'Look from the middle out instead of in at it', h('button', { class: 'tb-toggle' + (pp.outward ? ' on' : ''), onclick: () => this.setProps({ outward: !pp.outward }, 'Tower: look outward') }))); sec.append(this.pnum('Distance', 'How far the camera sits (0 = normal)', 'dist', 0, { min: 0, max: 40, step: 0.5, unit: 'm' })); }
    wrap.append(sec);
    const gen = secEl('When it applies');
    gen.append(this.seg('Player can look', 'Auto: what suits the shot. Limited: a little around the shot, then it springs back', [['auto', 'Auto'], ['full', 'Freely'], ['limited', 'A little'], ['none', 'No']], pp.allowManual || 'auto', (x) => this.setProps({ allowManual: x }, 'Player can look around')));
    gen.append(this.pnum('Blend', 'Seconds to blend in and out (0 = cut)', 'blend', 0.6, { min: 0, max: 3, step: 0.1, unit: 's' }));
    gen.append(this.pnum('Priority', 'Higher wins where camera volumes overlap (ties: the smaller one)', 'priority', 1, { min: 0, max: 9, step: 1 }));
    gen.append(rowEl('Only once', 'Works on the first visit only (reveals)', h('button', { class: 'tb-toggle' + (pp.once ? ' on' : ''), onclick: () => this.setProps({ once: !pp.once }, 'Only once') })));
    gen.append(rowEl('While signal', 'Only works while this signal is on (rules can switch shots). Blank = always', h('input', { class: 'tb-text', value: pp.channel || '', placeholder: 'always', onchange: (e) => this.setProps({ channel: e.target.value.trim() }, 'Only while signal') })));
    wrap.append(gen);
    return wrap;
  }
  targetRow(v) {
    const ed = this.ed, pp = v.props || {};
    const names = [...new Set(ed.store.parts.flatMap((p) => [p.props?.name, ...[].concat(p.props?.$group || [])]).filter((n) => typeof n === 'string' && n.trim() && n !== pp.name))].slice(0, 200);
    const dl = h('datalist', { id: 'v7-targets' }, names.map((n) => h('option', { value: n })));
    const inp = h('input', { class: 'tb-text', list: 'v7-targets', value: pp.target || '', placeholder: 'name or group', onchange: (e) => this.setProps({ target: e.target.value.trim() }, 'Look at') });
    const pickBtn = h('button', { class: 'tb-iconbtn', 'data-tip': 'Pick in the view', 'data-sub': 'Click the part to keep in view', onclick: () => this.pickTarget(), html: icon('target', 15) });
    const warn = pp.target && !targetPoint(ed, pp.target) ? h('span', { class: 'v7-badge warn', 'data-tip': 'Nothing in the level has this name or group' }, '?') : null;
    return rowEl('Look at', 'Name or group of a part to keep in view', inp, pickBtn, warn, dl);
  }
  pickTarget() {
    const ed = this.ed, v = this.vol(); if (!v) return; ensureV7Styles();
    const bar = h('div', { class: 'v7-lookbar' }, h('span', { html: `Click the part to keep in view &nbsp;${kbdHtml('Esc')} cancel` })); ed.ui.root.append(bar);
    const end = () => { ed.canvas.removeEventListener('pointerdown', down, true); removeEventListener('keydown', key, true); bar.remove(); };
    const down = (e) => {
      if (e.button !== 0) return; e.stopImmediatePropagation(); e.preventDefault(); ed.setMouse(e); const hp = ed.hitPart(); const p = hp ? ed.store.get(hp.id) : null; end();
      if (!p || p.id === v.id) { ed.ui.toast('Nothing picked', 'info', 1200); return; }
      let name = p.props?.name || [].concat(p.props?.$group || [])[0];
      if (!name) { // give it a group name so rules and cameras can find it (one undo step for both)
        name = (ed.def(p.type)?.label || 'Target') + ' ' + (ed.store.parts.filter((q) => [].concat(q.props?.$group || []).some((g) => String(g).startsWith(ed.def(p.type)?.label || 'Target'))).length + 1);
        ed.beginEdit?.(); const sel = new Set(ed.selection); ed.selection.add(p.id);
        ed.liveEdit((q) => (q.id === p.id ? { props: { $group: name } } : q.id === v.id ? { props: { target: name } } : {})); ed.commitEdit('Look at ' + name);
        ed.selection.clear(); for (const id of sel) ed.selection.add(id); ed.onSelectionChanged();
      } else this.setProps({ target: name }, 'Look at ' + name);
      ed.ui.toast('Keeps ' + name + ' in view', 'good', 1400);
    };
    const key = (e) => { if (e.code === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); end(); } };
    ed.canvas.addEventListener('pointerdown', down, true); addEventListener('keydown', key, true);
  }
  pickMode(mode) { const v = this.vol(); if (!v) return; this.setProps(modeDefaults(mode, v, this.ed), (SHOT_CARDS.find((c) => c.mode === mode)?.label || mode) + ' shot'); this.ed.sound?.('tool'); }
  levelUI() {
    const ed = this.ed, lc = ed.store.getExt?.()?.camera || {};
    const wrap = h('div', {}, h('div', { class: 'v7-head', style: { '--kc': '#2f8fe0' } }, h('div', { class: 'v7-ico', html: icon('camera', 20) }), h('div', {}, h('b', {}, 'Level camera'), h('small', {}, 'How the camera behaves everywhere in this level'))));
    wrap.append(this.preview('From the Start marker'));
    const sec = secEl('Defaults');
    const presetIdx = typeof lc.preset === 'string' ? ['close', 'normal', 'far'].indexOf(lc.preset) : lc.preset ?? 1;
    sec.append(this.seg('Distance', 'How far back the camera sits by default (players can still zoom)', [[0, 'Close'], [1, 'Normal'], [2, 'Far']], presetIdx < 0 ? 1 : presetIdx, (x) => this.setExt({ preset: x === 1 ? undefined : ['close', 'normal', 'far'][x] }, 'Camera distance')));
    sec.append(this.seg('Follow', 'How strongly the camera swings behind a running hero. Player setting = their own choice', [['', "Player's pick"], ['off', 'Off'], ['low', 'Low'], ['normal', 'Normal'], ['high', 'High']], lc.follow || '', (x) => this.setExt({ follow: x || undefined }, 'Camera follow')));
    sec.append(this.seg('Style', 'Free 3D camera, a side-on run, or looking straight down for the whole level', [['free', 'Free'], ['side2d', 'Side-on'], ['topdown', 'Top-down']], lc.style || 'free', (x) => this.setExt({ style: x === 'free' ? undefined : x, styleYaw: x === 'free' ? undefined : lc.styleYaw ?? (x === 'side2d' ? this.levelHeading(90) : this.levelHeading(0)) }, 'Camera style')));
    if (lc.style === 'side2d' || lc.style === 'topdown') {
      const r = this.num(lc.style === 'side2d' ? 'Run along' : 'Up is', 'Direction of the style', () => num(lc.styleYaw, 0), (x, live, end) => { if (!live) this.setExt({ styleYaw: x }, 'Style direction'); }, { min: -180, max: 180, step: 5, unit: '°' });
      r.querySelector('.tb-ctl').append(h('button', { class: 'tb-iconbtn', 'data-tip': 'Use my heading', onclick: () => this.setExt({ styleYaw: this.levelHeading(lc.style === 'side2d' ? 90 : 0) }, 'Style direction'), html: icon('camera', 15) }));
      sec.append(r);
    }
    wrap.append(sec);
    const lim = secEl('Limits');
    const ext = (k, d) => () => num(lc[k], d);
    const setK = (k, d, label) => (x, live) => { if (!live) this.setExt({ [k]: x === d ? undefined : x }, label); };
    lim.append(this.num('Lowest look', 'How far below level the player may tilt the camera', ext('pitchMin', -25), setK('pitchMin', -25, 'Lowest look'), { min: -25, max: 60, step: 1, unit: '°' }));
    lim.append(this.num('Highest look', 'How steeply the player may look down', ext('pitchMax', 75), setK('pitchMax', 75, 'Highest look'), { min: -10, max: 80, step: 1, unit: '°' }));
    lim.append(this.num('Nearest', 'Closest the player may zoom in', ext('distMin', 4), setK('distMin', 4, 'Nearest zoom'), { min: 2, max: 30, step: 0.5, unit: 'm' }));
    lim.append(this.num('Farthest', 'Farthest the player may zoom out', ext('distMax', 16), setK('distMax', 16, 'Farthest zoom'), { min: 4, max: 60, step: 0.5, unit: 'm' }));
    wrap.append(lim);
    const st = secEl('Start view');
    const has = lc.startYaw !== undefined;
    st.append(h('p', { class: 'v7-p', style: { margin: '0 2px 6px' } }, has ? `Starts looking ${Math.round(num(lc.startYaw, 0))}° round, ${Math.round(num(lc.startPitch, 22))}° down.` : 'Starts behind the hero, the way the Start marker faces.'));
    st.append(h('div', { class: 'v7-btns' },
      h('button', { class: 'tb-act', 'data-tip': 'Use my view', 'data-sub': 'Start the level looking the way the editor view looks', onclick: () => this.setExt({ startYaw: Math.round(wrapDeg((ed.cam.yaw + Math.PI) / DEG)), startPitch: Math.round(clamp(ed.cam.pitch / DEG, -25, 75)) }, 'Start view'), html: icon('camera', 16) + 'Use my view' }),
      h('button', { class: 'tb-act', disabled: !has, onclick: () => this.setExt({ startYaw: undefined, startPitch: undefined }, 'Start view: behind the hero'), html: icon('restart', 16) + 'Behind hero' })));
    wrap.append(st);
    const vols = ed.store.parts.filter((p) => p.type === 'cam_volume');
    const vs = secEl('Camera volumes' + (vols.length ? ` (${vols.length})` : ''));
    if (vols.length) vs.append(h('div', { class: 'v7-list' }, vols.slice(0, 40).map((p) => h('button', { class: 'v7-li', style: { '--kc': MODE_COLOR[p.props?.mode || 'hintYaw'] }, onclick: () => { ed.setTool('select'); ed.setSelection([p.id]); ed.focusSelection(); } }, h('i', { html: icon('camera', 12) }), p.props?.name || 'Camera volume', h('small', {}, CAM_WORD[p.props?.mode] || 'Nudge')))));
    else vs.append(h('p', { class: 'v7-p', style: { margin: '0 2px 6px' } }, 'Camera volumes change the shot in one place: a side-on stretch, a vista, a stage camera.'));
    vs.append(h('div', { class: 'v7-btns' }, h('button', { class: 'tb-act wide', disabled: !getTool('volume'), onclick: () => { const t = getTool('volume'); if (!t) return; ed.setTool('volume'); t.setMode?.('camera', ed); }, html: icon('volume', 16) + 'Draw a camera volume' })));
    wrap.append(vs);
    if (Object.keys(lc).length) wrap.append(h('div', { class: 'v7-btns' }, h('button', { class: 'tb-act wide danger', onclick: () => { const before = structuredClone(lc); ed.history.push(new SetExtKey('camera', before, undefined, 'Reset level camera')); }, html: icon('restart', 16) + 'Reset to defaults' })));
    return wrap;
  }
  levelHeading(extra) { return Math.round(wrapDeg((this.ed.cam.yaw + Math.PI) / DEG - extra) / 5) * 5; }
  // ---- 3D helpers
  dummyPos(v) {
    let p = this.dummies.get(v.id); if (p) return p;
    p = { x: v.pos[0], y: v.pos[1], z: v.pos[2] };
    try { const probe = groundProbe(this.ed); const y = probe(p.x, p.z, v.pos[1] + 4 * (v.scale?.[1] || 1)); if (y !== null && y !== undefined) p.y = y; } catch (e) {}
    this.dummies.set(v.id, p); return p;
  }
  currentPose() {
    const ed = this.ed, v = this.vol();
    if (v) {
      const pp = v.props || {}; const z = ZOOM_PRESETS[1];
      return shotPose(v, this.dummyPos(v), { presetDist: z.dist, presetPitch: z.pitch * DEG, fov: 60, size: ed.def('cam_volume')?.size, track: pp.mode === 'rail' && pp.track ? trackPath(ed, pp.track) : null, target: targetPoint(ed, pp.target) });
    }
    const sp = spawnOf(ed); return levelShot(ed.store.getExt?.()?.camera, sp.pos, sp.yaw);
  }
  syncHelpers() {
    const ed = this.ed, v = this.visible ? this.vol() : null;
    if (!v) { if (this.dummy) this.dummy.visible = false; if (this.frustum) this.frustum.visible = false; return; }
    if (!this.dummy) { this.dummy = makeDummy(); ed.scene3d.root.add(this.dummy); }
    if (!this.frustum) { this.frustum = makeFrustum(); ed.scene3d.overlay.add(this.frustum); }
    const d = this.dummyPos(v); this.dummy.position.set(d.x, d.y, d.z); this.dummy.visible = true; this.frustum.visible = !this.looking;
  }
  installDrag() {
    if (this._drag) return; const ed = this.ed;
    const down = (e) => {
      if (e.button !== 0 || !this.dummy?.visible) return; ed.setMouse(e);
      const hit = ed.raycaster.intersectObject(this.dummy, true)[0]; if (!hit) return;
      e.stopImmediatePropagation(); e.preventDefault(); const v = this.vol(); if (!v) return;
      const probe = groundProbe(ed); const y0 = this.dummyPos(v).y; ed.canvas.style.cursor = 'grabbing';
      const move = (ev) => { ed.setMouse(ev); const p = ed.planeHit(y0); if (!p) return; const gy = probe(p.x, p.z, y0 + 3); const d = { x: p.x, y: gy ?? y0, z: p.z }; this.dummies.set(v.id, d); this.syncHelpers(); this.dirty = true; this.pvT = 1; };
      const up = () => { removeEventListener('pointermove', move, true); removeEventListener('pointerup', up, true); ed.canvas.style.cursor = ''; };
      addEventListener('pointermove', move, true); addEventListener('pointerup', up, true);
    };
    ed.canvas.addEventListener('pointerdown', down, true); this._drag = () => ed.canvas.removeEventListener('pointerdown', down, true);
  }
  // ---- Look through (C3)
  lookThrough() {
    const ed = this.ed, v = this.vol(); if (!v || this.looking) return; ensureV7Styles();
    const c = ed.cam; this.looking = { saved: { t: c.goalTarget.clone(), yaw: c.goalYaw, pitch: c.goalPitch, dist: c.goalDist, fov: ed.camera.fov }, id: v.id };
    const bar = h('div', { class: 'v7-lookbar', onpointerdown: (e) => e.stopPropagation() }, h('span', { html: `Looking through <b>${esc(v.props?.name || 'the shot')}</b> · drag the hero dummy &nbsp;${kbdHtml('Esc')} back` }), h('button', { onclick: () => this.endLook() }, 'Back'));
    ed.ui.root.append(bar); this.looking.els = [bar]; this.looking.hidden = new Set(); ed.ui.root.classList.add('v7-looking');
    this.looking.key = (e) => { if (e.code === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); this.endLook(); } };
    this.looking.ptr = (e) => { if (e.button === 1 || e.button === 2) this.endLook(); };
    addEventListener('keydown', this.looking.key, true); ed.canvas.addEventListener('pointerdown', this.looking.ptr, true);
    this.syncHelpers(); this.applyLook(true); ed.sound?.('tool');
  }
  applyLook(snap = false) {
    const ed = this.ed, L = this.looking; if (!L) return; const v = this.vol(); if (!v || v.id !== L.id) { this.endLook(); return; }
    const pose = this.currentPose(); const P = new THREE.Vector3(...pose.pos), T = new THREE.Vector3(...pose.look); const d = P.clone().sub(T); const dist = Math.max(0.5, d.length());
    const c = ed.cam; c.goalTarget.copy(T); c.goalDist = dist; c.goalYaw = Math.atan2(d.x, d.z); c.goalPitch = Math.asin(clamp(d.y / dist, -1, 1));
    ed.camera.fov = pose.fov; ed.camera.updateProjectionMatrix();
    this.lookHide(L);
    if (snap) c.snap(); else { c.target.copy(c.goalTarget); c.yaw = c.goalYaw; c.pitch = c.goalPitch; c.dist = c.goalDist; c.apply(); }
  }
  // what the player would not see: gizmos, volumes (the shot's own camera marker would sit on the lens), the move handles
  lookHide(L) {
    const ed = this.ed, S = ed.scene3d; const off = (o) => { if (o && o.visible) { o.visible = false; L.hidden.add(o); } };
    off(ed.tcHelper); off(S.selFrames); off(S.ground); off(S.layerGrid); for (const e of S.entries.values()) { off(e.gizmo); if (HIDE_IN_SHOT.has(e.part?.type)) off(e.holder); }
  }
  endLook() {
    const ed = this.ed, L = this.looking; if (!L) return; this.looking = null;
    for (const o of L.hidden) o.visible = true; ed.ui.root.classList.remove('v7-looking'); ed.updateGizmo?.();
    removeEventListener('keydown', L.key, true); ed.canvas.removeEventListener('pointerdown', L.ptr, true); for (const e of L.els) e.remove();
    const c = ed.cam; c.goalTarget.copy(L.saved.t); c.goalYaw = L.saved.yaw; c.goalPitch = L.saved.pitch; c.goalDist = L.saved.dist; c.flyT = 0.5;
    ed.camera.fov = L.saved.fov; ed.camera.updateProjectionMatrix(); this.syncHelpers();
  }
  // ---- per frame
  tick(dt) {
    const ed = this.ed; const sig = [...ed.selection].join(',');
    if (sig !== this.sig) { this.sig = sig; this.seenRev = this.rev; if (this.looking && this.vol()?.id !== this.looking.id) this.endLook(); this.render(); }
    else if (this.rev !== this.seenRev) { this.seenRev = this.rev; const ae = document.activeElement, typing = this.el.contains(ae) && ae.tagName === 'INPUT' && ae.type !== 'range'; if (!this.liveOn && !typing) this.render(); else this.syncHelpers(); }
    const v = this.vol();
    const pose = this.currentPose();
    if (this.frustum?.visible && v) setFrustum(this.frustum, pose);
    if (this.dummy?.visible) { const ring = this.dummy.getObjectByName('ring'); if (ring) { const t = performance.now() / 1000; ring.scale.setScalar(1 + 0.08 * Math.sin(t * 4)); } }
    if (this.looking) this.applyLook();
    // preview picture: ~10 fps while something changes, ~2 fps otherwise (the scene may animate)
    this.pvT += dt; const want = this.dirty ? 0.09 : 0.5;
    if (this.pv?.isConnected && this.pvT >= want) {
      this.pvT = 0; this.dirty = false;
      if (!this.renderer) this.renderer = new ShotRenderer(ed);
      const ok = this.renderer.render(pose, this.pv, { hide: [this.frustum].filter(Boolean) });
      if (!ok && this.pvNote) { this.pvNote.classList.remove('tb-hidden'); this.pvNote.textContent = 'Preview unavailable'; }
    }
    volumeLabels(ed).tick(dt);
  }
  show() { this.visible = true; this.sig = '§'; this.installDrag(); volumeLabels(this.ed).want('camera', true); }
  hide() { this.visible = false; this.endLook(); this.commitLive('Camera'); this.syncHelpers(); this._drag?.(); this._drag = null; volumeLabels(this.ed).want('camera', false); }
}

const VIEWS = new WeakMap();
const viewFor = (el, ed) => { let v = VIEWS.get(el); if (!v) { v = new CameraView(el, ed); VIEWS.set(el, v); } return v; };
let CUR = null;
registerPanel({
  id: 'camera', title: 'Camera', icon: 'camera', dock: 'right', order: 40,
  tip: 'Camera shots for camera volumes, and the level camera defaults',
  keywords: 'camera shot view side 2d topdown rail fixed zoom vista look through',
  when: (ed) => { const ps = ed.selectedParts(); return !ps.length || (ps.length === 1 && ps[0].type === 'cam_volume'); },
  build(el, ed) { ensureV7Styles(); CUR = viewFor(el, ed); },
  onShow(el, ed) { viewFor(el, ed).show(); },
  onHide(el, ed) { viewFor(el, ed).hide(); },
  update(dt, el, ed) { viewFor(el, ed).tick(dt); },
});
hooks.openCamera = (ed) => { try { ed.ui.openPanel('camera'); } catch (e) {} };
hooks.lookThrough = (ed) => { hooks.openCamera(ed); setTimeout(() => { try { CUR?.tick(0); CUR?.lookThrough(); } catch (e) { console.warn(e); } }, 30); };
registerCommand({ id: 'camera.open', label: 'Camera shots and level camera', group: 'Panels', icon: 'camera', tip: 'Camera volume shots, or the level camera defaults', keywords: 'view shot', run: (ed) => hooks.openCamera(ed) });
registerCommand({ id: 'camera.lookThrough', label: 'Look through the selected camera volume', group: 'View', icon: 'focus', tip: 'See the shot full size with a hero dummy', keywords: 'preview shot camera',
  enabled: (ed) => { const ps = ed.selectedParts(); return ps.length === 1 && ps[0].type === 'cam_volume'; }, run: (ed) => hooks.lookThrough(ed) });
