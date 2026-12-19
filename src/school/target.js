// W5a-SCHOOL. Pointing at things: a pulse ring on a real control (data-tb anchors, V3_WAVE5 3.2) or on a spot in the 3D view, and the
// see-through ghost cursor that "Show me" moves around. Nothing here changes editor state.
//   resolveTarget(ed, target) -> { el?, rect?, pt? (screen {x, y}) } | null
//     target: { tool } | { panel } | { mode } | { cmd } | { palette: typeId } | { prop: key } | { part: type | (part) => bool } |
//             { screen: [x, y, z] } | { el: cssSelector } | { search: true } (the palette search box)
//   Pointer: new Pointer(root) -> { show(target), hide(), tick(ed) }   (the ring follows its target every frame)
//   Ghost:   new Ghost(root)   -> { moveTo(ed, target, ms) -> Promise, click() -> Promise, hide() }
import * as THREE from 'three';

const q = (sel) => { try { return document.querySelector(sel); } catch (e) { return null; } };
const visible = (el) => { if (!el || !el.isConnected) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden'; };
const tb = (k) => q(`[data-tb="${k.replace(/"/g, '')}"]`);
const _v = new THREE.Vector3();

export function project(ed, p) {
  if (!ed?.camera || !ed.canvas) return null;
  _v.set(p[0], p[1], p[2]).project(ed.camera);
  if (_v.z > 1 || _v.z < -1) return null;
  const r = ed.canvas.getBoundingClientRect();
  return { x: r.left + ((_v.x + 1) / 2) * r.width, y: r.top + ((1 - _v.y) / 2) * r.height };
}
export function resolveTarget(ed, t) {
  if (!t || typeof document === 'undefined') return null;
  let el = null;
  if (t.tool) el = tb('tool:' + t.tool) || q(`[data-tool="${t.tool}"]`);
  else if (t.panel) el = tb('panel:' + t.panel) || q(`.tb-ptab[data-panel="${t.panel}"], .tb-pdrawer-tab[data-panel="${t.panel}"]`);
  else if (t.mode) el = tb('mode:' + t.mode);
  else if (t.cmd) el = tb('cmd:' + t.cmd);
  else if (t.palette) el = tb('palette:' + t.palette) || q(`.tb-tile[data-id="${t.palette}"]`) || ed?.ui?.searchInput || null;
  else if (t.prop) el = tb('prop:' + t.prop);
  else if (t.search) el = ed?.ui?.searchInput?.closest?.('label') || ed?.ui?.searchInput || null;
  else if (t.el) el = q(t.el);
  if (el) return visible(el) ? { el, rect: el.getBoundingClientRect() } : null;
  let pos = null;
  if (t.screen) pos = t.screen;
  else if (t.part && ed?.store) {
    const f = typeof t.part === 'function' ? t.part : (p) => p.type === t.part;
    const p = ed.store.parts.find((x) => { try { return f(x); } catch (e) { return false; } });
    if (p) pos = [p.pos[0], p.pos[1] + 0.8, p.pos[2]];
  }
  if (pos) { const pt = project(ed, pos); return pt ? { pt } : null; }
  return null;
}
function center(r) { return r.rect ? { x: r.rect.left + r.rect.width / 2, y: r.rect.top + r.rect.height / 2 } : r.pt; }

export class Pointer {
  constructor(root) { this.root = root; this.el = null; this.target = null; }
  show(t) { this.target = t || null; if (!t) this.hide(); }
  hide() { this.target = null; if (this.el) this.el.style.display = 'none'; }
  tick(ed) {
    if (!this.target) return;
    const r = resolveTarget(ed, this.target);
    if (!this.el) { this.el = document.createElement('div'); this.el.className = 'tb-school-ring'; this.root.append(this.el); }
    if (!r) { this.el.style.display = 'none'; return; }
    const c = center(r); const w = r.rect ? Math.max(r.rect.width, r.rect.height) + 14 : 46;
    Object.assign(this.el.style, { display: 'block', left: c.x - w / 2 + 'px', top: c.y - w / 2 + 'px', width: w + 'px', height: w + 'px', borderRadius: r.rect && r.rect.width > r.rect.height * 2.2 ? '14px' : '50%' });
    if (r.rect && r.rect.width > r.rect.height * 2.2) Object.assign(this.el.style, { width: r.rect.width + 14 + 'px', height: r.rect.height + 14 + 'px', left: r.rect.left - 7 + 'px', top: r.rect.top - 7 + 'px' });
  }
  dispose() { this.el?.remove(); this.el = null; }
}

const CURSOR = '<svg width="30" height="34" viewBox="0 0 30 34"><path d="M3 2l22 15-10 2 6 11-5 2-6-11-7 7z" fill="#fff" stroke="#2a3252" stroke-width="2.4" stroke-linejoin="round"/></svg>';
export class Ghost {
  constructor(root) { this.root = root; this.el = null; this.x = innerWidth / 2; this.y = innerHeight / 2; }
  ensure() { if (!this.el) { this.el = document.createElement('div'); this.el.className = 'tb-school-ghost'; this.el.innerHTML = CURSOR; this.root.append(this.el); } this.el.style.display = 'block'; return this.el; }
  async moveTo(ed, t, ms = 650) {
    const r = resolveTarget(ed, t); if (!r) return false;
    const c = center(r); const el = this.ensure(); const x0 = this.x, y0 = this.y; const t0 = performance.now();
    await new Promise((res) => {
      const step = () => { const k = Math.min(1, (performance.now() - t0) / ms); const e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
        this.x = x0 + (c.x - x0) * e; this.y = y0 + (c.y - y0) * e; el.style.transform = `translate(${this.x - 3}px, ${this.y - 2}px)`; if (k < 1) requestAnimationFrame(step); else res(); };
      requestAnimationFrame(step);
    });
    return true;
  }
  async click() { const el = this.ensure(); el.classList.remove('tap'); void el.offsetWidth; el.classList.add('tap'); await new Promise((r) => setTimeout(r, 260)); }
  hide() { if (this.el) this.el.style.display = 'none'; }
  dispose() { this.el?.remove(); this.el = null; }
}
