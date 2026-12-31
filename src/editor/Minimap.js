import { keepCanvas } from '../gfx/keepPictures.js';
import * as THREE from 'three';
import { partYaw } from '../core/math.js';
import { h } from './dom.js';
import { icon } from './icons.js';
import { defSize } from './EditorScene.js';
import { shelfOf } from '../systems/rideGroups.js';

// Stream F. North-up minimap (parts as coloured footprints, camera view wedge, click/drag to fly there)
// plus a compass needle that shows where world north is from the current camera. Click the compass to face north.
export class Minimap {
  constructor(ed, parent, catColor) {
    this.ed = ed; this.catColor = catColor; this.dirty = true; this.t = 0; this.collapsed = !!ed.prefs.miniCollapsed;
    this.canvas = h('canvas', { class: 'tb-mini-canvas', width: 160, height: 160 });
    this.needle = h('div', { class: 'tb-compass-needle', html: '<svg width="30" height="30" viewBox="0 0 30 30"><path d="M15 3l5 12h-10z" fill="#ff5a5a"/><path d="M15 27l5-12h-10z" fill="#c5cce0"/><circle cx="15" cy="15" r="2.4" fill="#2a3252"/></svg>' });
    this.compass = h('button', { class: 'tb-compass', 'data-tip': 'Compass', 'data-sub': 'Red points north. Click to face north.', onclick: () => ed.cam.resetNorth() }, this.needle, h('span', { class: 'n' }, 'N'));
    this.toggle = h('button', { class: 'tb-mini-toggle', 'data-tip': 'Show / hide map', onclick: () => this.setCollapsed(!this.collapsed), html: icon('map', 16) });
    this.el = h('div', { class: 'tb-minimap' }, this.canvas, this.compass, this.toggle);
    parent.append(this.el);
    const go = (e) => { const w = this.toWorld(e); if (w) { ed.cam.goalTarget.x = w[0]; ed.cam.goalTarget.z = w[1]; if (e.type === 'pointerdown') ed.cam.flyT = 0.6; } };
    this.canvas.addEventListener('pointerdown', (e) => { if (this.collapsed) return; this.dragging = true; try { this.canvas.setPointerCapture(e.pointerId); } catch (err) {} go(e); e.preventDefault(); });
    this.canvas.addEventListener('pointermove', (e) => { if (this.dragging) go(e); });
    this.canvas.addEventListener('pointerup', () => { this.dragging = false; });
    this.canvas.dataset.tip = 'Map'; this.canvas.dataset.sub = 'Click or drag to move the camera there';
    for (const ev of ['added', 'removed', 'changed', 'reset']) ed.store.on(ev, () => { this.dirty = true; this.boundsDirty = true; this.partsDirty = true; });
    this.layer = document.createElement('canvas'); this.partsDirty = true; this.selKey = ''; // W5: parts are drawn once into a cached layer
    this.boundsDirty = true; this.setCollapsed(this.collapsed, true);
  }
  setCollapsed(v, silent) { this.collapsed = v; this.el.classList.toggle('collapsed', v); if (!silent) { this.ed.prefs.miniCollapsed = v; this.ed.savePrefs(); } this.dirty = true; }
  computeBounds() {
    let minX = -10, maxX = 10, minZ = -10, maxZ = 10;
    for (const p of this.ed.store.parts) { minX = Math.min(minX, p.pos[0] - 2); maxX = Math.max(maxX, p.pos[0] + 2); minZ = Math.min(minZ, p.pos[2] - 2); maxZ = Math.max(maxZ, p.pos[2] + 2); }
    const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2, half = Math.max(maxX - minX, maxZ - minZ) / 2 + 4;
    this.b = { cx, cz, half }; this.boundsDirty = false;
  }
  toWorld(e) {
    const r = this.canvas.getBoundingClientRect(); if (!this.b) return null;
    const u = (e.clientX - r.left) / r.width, v = (e.clientY - r.top) / r.height;
    return [this.b.cx + (u * 2 - 1) * this.b.half, this.b.cz + (v * 2 - 1) * this.b.half];
  }
  update(dt) {
    const cam = this.ed.cam;
    this.needle.style.transform = `rotate(${cam.yaw}rad)`;
    if (this.collapsed) return;
    this.t += dt; if (this.t < 0.08 && !this.dirty) return; this.t = 0; this.dirty = false;
    if (this.boundsDirty) this.computeBounds();
    const c = this.canvas, dpr = Math.min(2, devicePixelRatio || 1), W = c.clientWidth || 160, H = c.clientHeight || 160;
    if (c.width !== Math.round(W * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
    const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    const { cx, cz, half } = this.b; const sc = W / (half * 2);
    const X = (x) => (x - cx) * sc + W / 2, Z = (z) => (z - cz) * sc + H / 2;
    // the grid + part footprints only change with the level / selection / size: cache them (2000-part levels)
    const sel = this.ed.selection; let sk = sel.size + ':'; if (sel.size) { let hsh = 0; for (const id of sel) for (let i = 0; i < id.length; i++) hsh = (hsh * 31 + id.charCodeAt(i)) | 0; sk += hsh; }
    const L = this.layer; const lk = c.width + 'x' + c.height + ':' + half + cx + cz;
    if (this.partsDirty || sk !== this.selKey || lk !== this.layerKey) {
      this.partsDirty = false; this.selKey = sk; this.layerKey = lk;
      if (L.width !== c.width || L.height !== c.height) { L.width = c.width; L.height = c.height; }
      { const g = L.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
        // grid every 5 m
        g.strokeStyle = 'rgba(77,141,255,0.10)'; g.lineWidth = 1; g.beginPath();
        const step = half > 60 ? 20 : 5;
        for (let x = Math.ceil((cx - half) / step) * step; x < cx + half; x += step) { g.moveTo(X(x), 0); g.lineTo(X(x), H); }
        for (let z = Math.ceil((cz - half) / step) * step; z < cz + half; z += step) { g.moveTo(0, Z(z)); g.lineTo(W, Z(z)); }
        g.stroke();
        // parts, low first
        const parts = [...this.ed.store.parts].sort((a, b) => a.pos[1] - b.pos[1]);
        const sc3 = this.ed.scene3d;
        for (const p of parts) {
          if (sc3?.isHidden?.(p.id)) continue; // editor-hidden (H / isolate / layer eye off): not on the map either
          const d = this.ed.def(p.type); const s = defSize(d, p); const ps = p.scale || [1, 1, 1];
          const w = Math.max(0.6, s[0] * ps[0]) * sc, dd = Math.max(0.6, s[2] * ps[2]) * sc;
          g.save(); g.translate(X(p.pos[0]), Z(p.pos[2])); g.rotate(-partYaw(p));
          g.fillStyle = this.catColor(shelfOf(d)); g.globalAlpha = d?.category === 'land' || d?.category === 'water' ? 0.75 : 1;
          if (w < 3 && dd < 3) { g.beginPath(); g.arc(0, 0, Math.max(1.6, Math.min(w, dd) / 2), 0, Math.PI * 2); g.fill(); }
          else g.fillRect(-w / 2, -dd / 2, w, dd);
          if (sel.has(p.id)) { g.globalAlpha = 1; g.strokeStyle = '#ffb21a'; g.lineWidth = 2; g.strokeRect(-w / 2 - 1, -dd / 2 - 1, w + 2, dd + 2); }
          g.restore();
        }
        g.globalAlpha = 1; keepCanvas(L);
      }
    }
    g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(L, 0, 0); g.setTransform(dpr, 0, 0, dpr, 0, 0);
    // camera view wedge
    const tx = X(cam.target.x), tz = Z(cam.target.z), fx = -Math.sin(cam.yaw), fz = -Math.cos(cam.yaw);
    const len = Math.max(14, Math.min(34, cam.dist * sc * 0.8)), sp = 0.5;
    const ax = Math.atan2(fz, fx);
    g.fillStyle = 'rgba(77,141,255,0.22)'; g.beginPath(); g.moveTo(tx, tz);
    g.lineTo(tx + Math.cos(ax - sp) * len, tz + Math.sin(ax - sp) * len); g.lineTo(tx + Math.cos(ax + sp) * len, tz + Math.sin(ax + sp) * len); g.closePath(); g.fill();
    g.fillStyle = '#2a3252'; g.beginPath(); g.arc(tx, tz, 4, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#fff'; g.lineWidth = 2; g.stroke();
  }
}
