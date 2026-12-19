// k1_view editor: the 2D editing plane (side-scroller levels). Kit chunk; reached only through the head's commands (view.edit2d,
// view.edit2dLayer) and the Level Settings "Edit in 2D" button, which load the kit first.
//   toggle(ed) / enable(ed) / disable(ed) / nextLayer(ed) / isOn()
// While on: the editor camera looks side-on at the level lane through a narrow lens (an orthographic look: 18 deg FOV, pulled back to
// keep the framing), orbiting is locked, dragging / WASD pan along the lane and up / down, the wheel still zooms; new parts land ON the
// lane of the current depth layer: on a surface under the cursor, else on the vertical lane plane (grid-snapped along the lane and in
// height); dragged parts stay on the lane. A translucent lane grid shows where parts go. Everything is restored when it turns off
// (also when the editor leaves edit mode). Through the W4K editor hooks: EditorCamera.setLens({fov, lockOrbit, panPlane}) and
// Editor.setPlacementPlane(plane, snapFn) (CONTRACTS3 22); a fallback for an editor without them is not kept.
import * as THREE from 'three';
import { HEIGHT_STEP } from '../../core/constants.js';
import { viewConfig, edit2dState } from '../../packs/heads/view.js';

const DEG = Math.PI / 180, LENS = 18;
let S = null; // active session
const r2 = (v) => Math.round(v * 100) / 100;
function laneOf(level, layer) {
  const cfg = viewConfig(level?.ext?.view); const a = cfg.side.axis * DEG;
  const st = (level?.parts || []).find((p) => p?.type === 'start'); const x0 = st ? +st.pos[0] || 0 : 0, z0 = st ? +st.pos[2] || 0 : 0;
  const ax = Math.sin(a), az = Math.cos(a), cx = -Math.cos(a), cz = Math.sin(a), d0 = (cfg.side.depth ?? 0) - layer * cfg.side.spacing;
  return { a, ax, az, cx, cz, ox: x0 + cx * d0, oz: z0 + cz * d0, layers: cfg.side.layers, spacing: cfg.side.spacing };
}
export const isOn = () => !!S;
export function toggle(ed) { return S ? disable(ed) : enable(ed); }
export function enable(ed) {
  if (S || !ed?.cam || !ed.camera) return false;
  const level = ed.store?.getLevel?.(); const layer = edit2dState.layer = 0; const L = laneOf(level, layer);
  const cam = ed.cam;
  if (typeof cam.setLens !== 'function' || typeof ed.setPlacementPlane !== 'function') return false;
  S = { ed, L, layer, saved: { yaw: cam.goalYaw, pitch: cam.goalPitch, dist: cam.goalDist, target: cam.goalTarget.clone() }, guide: null };
  const k = Math.tan(30 * DEG) / Math.tan((LENS / 2) * DEG);
  // camera at +C (the lane's camera side) looking back across the lane: EditorCamera puts the eye at target + (sin yaw, ., cos yaw)
  cam.goalYaw = Math.atan2(L.cx, L.cz); cam.goalPitch = 0.08;
  const t = cam.goalTarget; const s = (t.x - L.ox) * L.ax + (t.z - L.oz) * L.az; t.set(L.ox + L.ax * s, Math.max(t.y, 3), L.oz + L.az * s);
  cam.goalDist = Math.min(219, Math.max(cam.goalDist, 14) * k * 0.6); cam.flyT = 0.6;
  setLaneLens(cam, L);
  setPlane(ed);
  drawGuide(ed);
  edit2dState.on = true;
  try { ed.ui?.toast?.(`2D editing: side-on, new parts snap onto the lane${L.layers > 1 ? ' (layer 1 of ' + L.layers + ')' : ''}. Drag or WASD to pan.`, 'info', 3200); } catch (e) {}
  try { ed.ui?.refreshTopbarExtras?.(); ed.refreshHover?.(); } catch (e) {}
  // leaving edit mode (play) or loading another level turns it off
  const off = () => { if (S && S.ed === ed) disable(ed); };
  try { S.unsub = ed.store?.on?.('reset', off) || null; } catch (e) { S.unsub = null; }
  return true;
}
export function disable(ed) {
  if (!S) return false; const s = S; S = null; ed = ed || s.ed;
  const cam = ed.cam;
  cam.setLens(null); ed.setPlacementPlane(null);
  cam.goalYaw = s.saved.yaw; cam.goalPitch = s.saved.pitch; cam.goalDist = s.saved.dist; cam.flyT = 0.6;
  if (s.guide) { s.guide.parent?.remove(s.guide); s.guide.traverse((m) => { m.geometry?.dispose?.(); m.material?.dispose?.(); }); }
  try { typeof s.unsub === 'function' && s.unsub(); } catch (e) {}
  edit2dState.on = false;
  try { ed.ui?.toast?.('2D editing off', 'info', 1200); ed.ui?.refreshTopbarExtras?.(); ed.refreshHover?.(); } catch (e) {}
  return true;
}
export function nextLayer(ed) {
  if (!S) return false; const level = ed.store?.getLevel?.(); const n = viewConfig(level?.ext?.view).side.layers;
  S.layer = edit2dState.layer = (S.layer + 1) % Math.max(1, n); S.L = laneOf(level, S.layer); setLaneLens(ed.cam, S.L); setPlane(ed); drawGuide(ed);
  try { ed.ui?.toast?.(`Editing depth layer ${S.layer + 1} of ${n}`, 'info', 1400); ed.refreshHover?.(); } catch (e) {}
  return true;
}
// the narrow lens, orbit locked, pan along the lane (and up / down)
function setLaneLens(cam, L) { cam.setLens({ fov: LENS, lockOrbit: true, panPlane: { ax: L.ax, az: L.az }, panScale: Math.tan((LENS / 2) * DEG) / Math.tan(30 * DEG) * 1.6 }); }
// new parts land on the lane of the current layer: on a surface under the cursor (projected onto the lane), else on the vertical lane plane
function setPlane(ed) {
  const Ls = S.L; const plane = new THREE.Plane(new THREE.Vector3(Ls.cx, 0, Ls.cz), -(Ls.cx * Ls.ox + Ls.cz * Ls.oz));
  const onLane = (pos) => { const d = (pos[0] - Ls.ox) * Ls.cx + (pos[2] - Ls.oz) * Ls.cz; return [r2(pos[0] - Ls.cx * d), pos[1], r2(pos[2] - Ls.cz * d)]; };
  ed.setPlacementPlane(plane, (r, v, free, E) => {
    if (r && r.onPart) { r.pos = onLane(r.pos); return r; }
    if (!v) return r;
    const g = E.gridSize || 1; let s = (v.x - Ls.ox) * Ls.ax + (v.z - Ls.oz) * Ls.az, y = v.y;
    if (!free && E.snap !== false) { s = Math.round(s / g) * g; y = Math.round(y / HEIGHT_STEP) * HEIGHT_STEP; }
    const base = r || { rot: E.placeRot || 0, yaw: E.placeYaw || 0, fx: 1, fz: 1, onPart: null, surface: false };
    return { ...base, pos: [r2(Ls.ox + Ls.ax * s), r2(y), r2(Ls.oz + Ls.az * s)], onPart: null, surface: false };
  });
}
// a translucent lane grid (1 m cells, 2 m bold) 200 m long, 30 m tall, on the current layer
function drawGuide(ed) {
  if (S.guide) { S.guide.parent?.remove(S.guide); S.guide.traverse((m) => { m.geometry?.dispose?.(); m.material?.dispose?.(); }); S.guide = null; }
  const L = S.L, g = new THREE.Group(); g.name = 'vw_lane_guide'; g.userData.editorOnly = true;
  const len = 240, hgt = 36, y0 = -6, pts = [], bold = [];
  for (let s = -len / 2; s <= len / 2; s += 1) (s % 4 === 0 ? bold : pts).push(s, y0, 0, s, y0 + hgt, 0);
  for (let y = y0; y <= y0 + hgt; y += 1) (y % 4 === 0 ? bold : pts).push(-len / 2, y, 0, len / 2, y, 0);
  const mk = (arr, op) => { const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3)); const l = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0x8fb8ff, transparent: true, opacity: op, depthWrite: false })); l.raycast = () => {}; return l; };
  g.add(mk(pts, 0.1), mk(bold, 0.26));
  const st = (ed.store?.getLevel?.()?.parts || []).find((p) => p?.type === 'start'); const s0 = st ? (st.pos[0] - L.ox) * L.ax + (st.pos[2] - L.oz) * L.az : 0;
  g.position.set(L.ox + L.ax * s0, 0, L.oz + L.az * s0); g.rotation.y = Math.atan2(L.cx, L.cz); g.renderOrder = 2;
  (ed.root || ed.scene3d?.root)?.add(g); S.guide = g;
}
