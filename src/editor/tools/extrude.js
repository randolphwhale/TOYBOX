// V2-06 Terrain tools: Push / pull faces (terrain sub-mode 4, editor_ux 5.2). Six face arrows on one scalable part: drag a face
// and only that side moves (the opposite face stays put, snapped to the grid; Shift = free). Ctrl or Alt + drag a face
// EXTRUDES: a new part of the same type and style grows out of that face (one undo step). Double-click a face arrow to extend
// it until it touches the next solid part in that direction ("fill the gap"). Drag a corner dot for a uniform scale.
// Respects def.scaleMode ('xyz' all faces, 'xz' no top/bottom, 'radial' x and z together, 'uniform' everything together) and
// the one scale-limit source clampScale(def) (CONTRACTS3 section 6). Every drag is one undo step.
// pushPullHandles(ed, part) is exported so the Select tool's Size gizmo can reuse the same handles (hook in docs/HOOKS3.md).
import * as THREE from 'three';
import { clampScale } from '../../terrain/index.js';
import { hasFixedSizes } from '../../parts/sizes.js';
import { defSize } from '../EditorScene.js';
import {
  partYawR, worldPx, nearestScreen, rayAxisT, screenOf, ovGroup, ovClear, ovDispose, ovArrow, ovDot, ovLine, ovLabel, ovLabelSize, ovColors,
  uiSec, uiTip, uiButton,
} from '../Brushes.js';

const r3 = (v) => Math.round(v * 1000) / 1000;
const AX = { x: 0, y: 1, z: 2 };
const FACES = [
  { id: '+x', ax: 'x', s: 1, label: 'Right side' }, { id: '-x', ax: 'x', s: -1, label: 'Left side' },
  { id: '+z', ax: 'z', s: 1, label: 'Front' }, { id: '-z', ax: 'z', s: -1, label: 'Back' },
  { id: '+y', ax: 'y', s: 1, label: 'Top' }, { id: '-y', ax: 'y', s: -1, label: 'Bottom' },
];
const E = { g: null, hot: null, drag: null, targetId: null, lastClick: null };

function scaleModeOf(ed, part) { const d = ed.def(part.type); return d && !d.isTemplate && !hasFixedSizes(d) ? d.scaleMode ?? 'none' : 'none'; } // creatures come in fixed sizes: no face arrows
function target(ed) {
  const s = ed.selectedParts(); if (s.length !== 1) return null;
  return scaleModeOf(ed, s[0]) !== 'none' ? s[0] : null;
}
// world-space handles for a part: faces [{id, ax, s, dir, centre, tip, extent}], corners [[x,y,z]]
export function pushPullHandles(ed, part) {
  const def = ed.def(part.type); const sm = scaleModeOf(ed, part); if (sm === 'none') return { faces: [], corners: [] };
  const base = defSize(def, part); const sc = part.scale || [1, 1, 1]; const S = [base[0] * sc[0], base[1] * sc[1], base[2] * sc[2]];
  const a = partYawR(part), c = Math.cos(a), sn = Math.sin(a);
  const W = (lx, ly, lz) => [part.pos[0] + lx * c + lz * sn, part.pos[1] + ly, part.pos[2] - lx * sn + lz * c];
  const dirOf = (ax, s) => (ax === 'x' ? [c * s, 0, -sn * s] : ax === 'z' ? [sn * s, 0, c * s] : [0, s, 0]);
  const faces = [];
  for (const f of FACES) {
    if (sm === 'uniform') continue;
    if ((sm === 'xz' || sm === 'radial') && f.ax === 'y') continue;
    const lc = f.ax === 'x' ? [f.s * S[0] / 2, S[1] / 2, 0] : f.ax === 'z' ? [0, S[1] / 2, f.s * S[2] / 2] : [0, f.s > 0 ? S[1] : 0, 0];
    const centre = W(...lc); const dir = dirOf(f.ax, f.s); const gap = worldPx(ed, centre, 10);
    faces.push({ ...f, dir, centre, base: [centre[0] + dir[0] * gap, centre[1] + dir[1] * gap, centre[2] + dir[2] * gap], extent: S[AX[f.ax]], size: base[AX[f.ax]] });
  }
  const corners = [[1, 1], [-1, 1], [1, -1], [-1, -1]].map(([x, z]) => W((x * S[0]) / 2, S[1], (z * S[2]) / 2));
  return { faces, corners, S, base, sm };
}
function handleTips(ed, H) { return H.faces.map((f) => { const L = worldPx(ed, f.base, 46); return [f.base[0] + f.dir[0] * L * 0.75, f.base[1] + f.dir[1] * L * 0.75, f.base[2] + f.dir[2] * L * 0.75]; }); }
function hitHandle(ed, part) {
  const H = pushPullHandles(ed, part); const tips = handleTips(ed, H);
  let i = nearestScreen(ed, tips, 18); if (i < 0) i = nearestScreen(ed, H.faces.map((f) => f.base), 14);
  if (i >= 0) return { kind: 'face', face: H.faces[i], H };
  const k = nearestScreen(ed, H.corners, 12); if (k >= 0) return { kind: 'corner', corner: k, H };
  return null;
}

function draw(ed) {
  const g = E.g; if (!g) return; ovClear(g); const C = ovColors();
  const part = E.drag ? ed.store.get(E.drag.id) : target(ed); if (!part) return;
  const H = pushPullHandles(ed, part);
  const colOf = (f) => (f.ax === 'x' ? 0xff6b6b : f.ax === 'y' ? 0x5fd35f : 0x5aa8ff);
  H.faces.forEach((f) => {
    const hot = (E.hot?.kind === 'face' && E.hot.face.id === f.id) || (E.drag?.face?.id === f.id); const L = worldPx(ed, f.base, hot ? 54 : 46);
    g.add(ovArrow(f.base, f.dir, L, hot ? 0xffe27a : colOf(f), { head: 0.36, thick: 0.05 }));
  });
  H.corners.forEach((p, i) => { const hot = (E.hot?.kind === 'corner' && E.hot.corner === i) || E.drag?.corner === i; g.add(ovDot(p, worldPx(ed, p, hot ? 8 : 6), hot ? 0xffe27a : 0xffffff)); });
  // footprint outline
  const a = partYawR(part), c = Math.cos(a), sn = Math.sin(a); const S = H.S;
  const W = (lx, ly, lz) => [part.pos[0] + lx * c + lz * sn, part.pos[1] + ly, part.pos[2] - lx * sn + lz * c];
  const box = (y) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, z]) => W((x * S[0]) / 2, y, (z * S[2]) / 2));
  g.add(ovLine(box(S[1] + 0.02), 0xffffff, { closed: true, opacity: 0.55 }), ovLine(box(0.02), 0xffffff, { closed: true, opacity: 0.3 }));
  const d = E.drag;
  if (d?.ghost) { const q = d.ghost; const gb = (y) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, z]) => { const lx = (x * q.S[0]) / 2, lz = (z * q.S[2]) / 2; return [q.pos[0] + lx * c + lz * sn, q.pos[1] + y, q.pos[2] - lx * sn + lz * c]; }); g.add(ovLine(gb(0), C.hot, { closed: true }), ovLine(gb(q.S[1]), C.hot, { closed: true })); for (const [p0, p1] of gb(0).map((p, i) => [p, gb(q.S[1])[i]])) g.add(ovLine([p0, p1], C.hot)); }
  if (d?.label) { const s = ovLabel(d.label, d.labelAt); ovLabelSize(ed, s, 20); g.add(s); }
}

function snapLen(ed, v, e) { if (!ed.snap || e.shiftKey) return v; const st = ed.gridSize || 1; return Math.round(v / (st / 2)) * (st / 2); }
function applyFaceDrag(ed, e) {
  const d = E.drag; const f = d.face; const t = rayAxisT(ed.raycaster.ray, d.centre0, f.dir);
  let delta = snapLen(ed, t - d.t0, e); const def = ed.def(d.base.type); const b = d.base;
  if (d.extrude) {
    const len = Math.max(0, delta); if (len < 0.05) { d.ghost = null; d.label = null; return; }
    const S = [...d.H.S]; S[AX[f.ax]] = len; const pos = [...b.pos];
    if (f.ax === 'y') { if (f.s > 0) pos[1] = b.pos[1] + d.H.S[1]; else pos[1] = b.pos[1] - len; }
    else { const off = d.H.S[AX[f.ax]] / 2 + len / 2; pos[0] = b.pos[0] + f.dir[0] * off; pos[2] = b.pos[2] + f.dir[2] * off; }
    const scale = [...b.scale]; scale[AX[f.ax]] = len / (d.H.base[AX[f.ax]] || 1);
    d.ghost = { pos, S, scale: clampScale(def, scale) }; d.label = `+ ${len.toFixed(2).replace(/\.?0+$/, '')} m`; d.labelAt = [pos[0], pos[1] + S[1] + 0.6, pos[2]];
    return;
  }
  const sm = d.H.sm; const i = AX[f.ax]; const E0 = d.H.S[i]; const base = d.H.base[i] || 1;
  let E1 = Math.max(0.05, E0 + delta); let k = E1 / E0;
  let scale = [...b.scale];
  if (sm === 'radial') { scale = [b.scale[0] * k, b.scale[1], b.scale[2] * k]; }
  else scale[i] = E1 / base;
  scale = clampScale(def, scale, b.scale);
  const E1c = (sm === 'radial' ? scale[i] : scale[i]) * base; k = E1c / E0; const dd = E1c - E0;
  const pos = [...b.pos];
  if (f.ax === 'y') { if (f.s < 0) pos[1] = r3(b.pos[1] - dd); }
  else { pos[0] = r3(b.pos[0] + (f.dir[0] * dd) / 2); pos[2] = r3(b.pos[2] + (f.dir[2] * dd) / 2); }
  ed.liveApply([b], () => ({ pos, scale: scale.map(r3) }));
  d.label = `${E1c.toFixed(2).replace(/\.?0+$/, '')} m`; d.labelAt = [d.centre0[0] + f.dir[0] * dd + f.dir[0] * 0.6, d.centre0[1] + f.dir[1] * dd + 0.9, d.centre0[2] + f.dir[2] * dd];
}
function applyCornerDrag(ed, e) {
  const d = E.drag; const b = d.base; const def = ed.def(b.type);
  const p = ed.planeHit(d.y); if (!p) return;
  let k = Math.max(0.05, Math.hypot(p.x - b.pos[0], p.z - b.pos[2]) / Math.max(0.01, d.r0));
  let scale = b.scale.map((v) => v * k); if (ed.snap && !e.shiftKey) scale = scale.map((v) => Math.max(0.25, Math.round(v * 4) / 4));
  scale = clampScale(def, scale); ed.liveApply([b], () => ({ scale: scale.map(r3) }));
  const S = defSize(def, b).map((v, j) => v * scale[j]); d.label = `${S[0].toFixed(1)} × ${S[2].toFixed(1)} × ${S[1].toFixed(1)} m`; d.labelAt = [b.pos[0], b.pos[1] + S[1] + 1, b.pos[2]];
}
// double-click: extend the face until it touches the next solid part
function fillGap(ed, part, f) {
  const ex = new Set([part.id]); const objs = ed.surfacePickables(ex).filter((m) => ed.def(ed.store.get(m.userData.partId)?.type)?.category !== 'water');
  const H = pushPullHandles(ed, part); const S = H.S; const rc = new THREE.Raycaster(); rc.camera = ed.camera; const dir = new THREE.Vector3(...f.dir);
  const a = partYawR(part), c = Math.cos(a), sn = Math.sin(a); const W = (lx, ly, lz) => new THREE.Vector3(part.pos[0] + lx * c + lz * sn, part.pos[1] + ly, part.pos[2] - lx * sn + lz * c);
  const samples = [];
  for (const u of [-0.35, 0, 0.35]) for (const v of [0.2, 0.5, 0.8]) {
    if (f.ax === 'x') samples.push(W((f.s * S[0]) / 2, S[1] * v, u * S[2])); else if (f.ax === 'z') samples.push(W(u * S[0], S[1] * v, (f.s * S[2]) / 2));
    else samples.push(W(u * S[0], f.s > 0 ? S[1] : 0, (v - 0.5) * S[2]));
  }
  ed.scene3d.partsGroup.updateMatrixWorld();
  let best = Infinity;
  for (const o of samples) { rc.set(o.clone().addScaledVector(dir, 0.01), dir); rc.far = 400; const hit = rc.intersectObjects(objs, true)[0]; if (hit && hit.distance < best) best = hit.distance + 0.01; }
  if (!Number.isFinite(best) || best < 0.02) { ed.ui.toast(Number.isFinite(best) ? 'Already touching in that direction' : 'Nothing to reach in that direction', 'info', 1500); return; }
  const def = ed.def(part.type); const i = AX[f.ax]; const E0 = S[i]; let scale = [...part.scale];
  if (H.sm === 'radial') { const k = (E0 + best) / E0; scale = [scale[0] * k, scale[1], scale[2] * k]; } else scale[i] = (E0 + best) / (H.base[i] || 1);
  scale = clampScale(def, scale, part.scale); const dd = scale[i] * (H.base[i] || 1) - E0; const pos = [...part.pos];
  if (f.ax === 'y') { if (f.s < 0) pos[1] = r3(pos[1] - dd); } else { pos[0] = r3(pos[0] + (f.dir[0] * dd) / 2); pos[2] = r3(pos[2] + (f.dir[2] * dd) / 2); }
  ed.editSelected(() => ({ pos, scale: scale.map(r3) }), 'Fill the gap'); ed.sound?.('place');
  ed.ui.toast(`Extended ${dd.toFixed(2).replace(/\.?0+$/, '')} m to touch the next part`, 'good', 1400);
}

export const extrudeMode = {
  id: 'push', label: 'Push / pull', key: '4', icon: 'scale',
  tip: 'Drag a face to resize from that side; Ctrl+drag grows a new piece out of it',
  hint(ed) {
    const k = (s) => `<kbd>${s}</kbd>`, S = '<span class="sep">•</span>';
    if (E.drag?.extrude) return 'Release to add the new piece';
    if (E.drag) return `Resizing ${S} ${k('Shift')} off-grid`;
    if (!target(ed)) return 'Click a block, wall or any resizable part to show its face arrows';
    return `Drag an arrow: resize that side ${S} ${k('Ctrl')}+drag: extrude ${S} double-click: fill the gap`;
  },
  activate(ed) { E.g = ovGroup(ed, 'tb-push'); E.isActive = true; },
  deactivate(ed) { if (E.drag && !E.drag.extrude) ed.commitEdit('Push / pull'); E.drag = null; ovDispose(E.g); E.g = null; E.hot = null; E.isActive = false; ed.canvas.style.cursor = ''; },
  // Alt+drag on a face arrow = extrude: Editor.onDown asks the tool (wantsAlt) before its own Alt eyedropper / duplicate drag
  wantsAlt(e, ed) { if (!E.isActive) return false; const t = target(ed); return !!t && hitHandle(ed, t)?.kind === 'face'; },
  hover(ed) {
    if (E.drag) return; const t = target(ed); E.hot = t ? hitHandle(ed, t) : null;
    if (!E.hot) { const hp = ed.hitPart(); const p = hp && ed.store.get(hp.id); ed.scene3d.setHover(p && p.id !== t?.id && scaleModeOf(ed, p) !== 'none' ? p : null, 0xffe27a); }
    else ed.scene3d.setHover(null);
    ed.canvas.style.cursor = E.hot ? 'grab' : 'default'; draw(ed);
  },
  down(e, ed, forceExtrude = false) {
    const t = target(ed); const h = t ? hitHandle(ed, t) : null;
    if (!h) { const hp = ed.hitPart(); const p = hp && ed.store.get(hp.id); if (p && scaleModeOf(ed, p) !== 'none') ed.setSelection([p.id]); else if (p) { ed.setSelection([p.id]); ed.ui.toast((ed.def(p.type)?.label || 'That part') + (ed.def(p.type)?.measures ? ': use Size (3) to resize it' : ' has a fixed size'), 'info', 1300); } else ed.clearSelection(); draw(ed); return; }
    const now = performance.now(); const lc = E.lastClick; E.lastClick = { t: now, id: h.face?.id ?? 'c' + h.corner };
    if (h.kind === 'face' && lc && lc.id === h.face.id && now - lc.t < 380) { E.lastClick = null; fillGap(ed, t, h.face); return; }
    const base = structuredClone(t);
    if (h.kind === 'face') {
      const extrude = forceExtrude || e.ctrlKey || e.metaKey || e.altKey;
      E.drag = { id: t.id, kind: 'face', face: h.face, H: h.H, base, centre0: h.face.centre, t0: rayAxisT(ed.raycaster.ray, h.face.centre, h.face.dir), extrude };
      if (!extrude) ed.beginEdit();
    } else {
      E.drag = { id: t.id, kind: 'corner', corner: h.corner, H: h.H, base, y: h.H.corners[h.corner][1], r0: Math.hypot(h.H.corners[h.corner][0] - t.pos[0], h.H.corners[h.corner][2] - t.pos[2]) };
      ed.beginEdit();
    }
    ed.canvas.style.cursor = 'grabbing'; draw(ed);
  },
  move(e, ed) { const d = E.drag; if (!d) return; if (d.kind === 'face') applyFaceDrag(ed, e); else applyCornerDrag(ed, e); draw(ed); },
  up(e, ed) {
    const d = E.drag; E.drag = null; if (!d) return; ed.canvas.style.cursor = '';
    if (d.extrude) {
      if (d.ghost) {
        const b = d.base; const np = { type: b.type, pos: d.ghost.pos.map(r3), rot: b.rot, yaw: b.yaw, scale: d.ghost.scale.map(r3), props: structuredClone(b.props || {}) };
        const added = ed.addParts([np], 'Extrude'); if (added?.length) { ed.setSelection([added[0].id]); ed.sound?.('place'); }
      }
    } else ed.commitEdit(d.kind === 'corner' ? 'Resize' : 'Push / pull');
    draw(ed);
  },
  key(e, ed) { if (e.code === 'Escape' && E.drag) { if (!E.drag.extrude) { ed.liveApply([E.drag.base], (b) => ({ pos: b.pos, scale: b.scale })); ed.editBefore = null; } E.drag = null; draw(ed); return true; } return false; },
  update(dt, ed) { if (!E.drag) { const t = target(ed); const id = t ? JSON.stringify([t.id, t.pos, t.scale, t.rot, t.yaw]) : null; if (id !== E.targetId) { E.targetId = id; draw(ed); } else if (t) draw(ed); } },
  panel(ed) {
    const t = target(ed); const kids = [];
    if (t) {
      const H = pushPullHandles(ed, t); const d = ed.def(t.type);
      kids.push(uiSec(d?.label || t.type, h2(`Size ${H.S[0].toFixed(2).replace(/\.?0+$/, '')} × ${H.S[2].toFixed(2).replace(/\.?0+$/, '')} m, ${H.S[1].toFixed(2).replace(/\.?0+$/, '')} m tall`),
        h4('Fill the gap to the next part'),
        h3(H.faces.map((f) => uiButton(f.label, () => fillGap(ed, t, f), { tip: 'Extend the ' + f.label.toLowerCase() + ' until it touches the next part' })))));
    }
    kids.push(uiTip('Drag a coloured arrow: that side moves, the other stays. <kbd>Ctrl</kbd>+drag (or <kbd>Alt</kbd>+drag) grows a new piece out of the face. Double-click an arrow to fill the gap to the next part.'));
    return kids;
  },
};
function h2(text) { const d = document.createElement('p'); d.className = 'tb-row-note'; d.textContent = text; return d; }
function h4(text) { const d = document.createElement('div'); d.className = 'tbt-sub'; d.textContent = text; return d; }
function h3(kids) { const d = document.createElement('div'); d.className = 'tbt-btnrow'; d.append(...kids); return d; }
void screenOf;
