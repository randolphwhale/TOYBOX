// V2-06 Terrain + water tools: the Terrain tool (T), the Water tool (U, tools/waterBrush.js) and the "Terrain" panel.
// Terrain tool sub-modes (editor_ux 3.2 / 5): 1 Draw land, 2 Sculpt, 3 Ribbon, 4 Push / pull, 5 Road. Press T (or pick the tool) and
// then a digit within ~2 s to switch sub-mode; afterwards digits belong to the sub-mode (Sculpt: brushes 1-8, Ribbon:
// profiles 1-9). Tab cycles sub-modes too.
// The panel (right dock, opens with either tool) holds the sub-mode options, the Shapes shelf (shape x style, editor_ux 5.1:
// ~60 universal shapes in any of 25 styles, sticky style chip) and selection actions: Restyle (any terrain in any style, one
// undo step), Swap shape (keep footprint and place), Make sculptable. Registered through tools/registry.js and
// panels/registry.js only (no EditorUI.js / Editor.js edits); loaded from src/editor/Brushes.js.
import { registerTool, registerSelectionAction } from '../tools/registry.js';
import { registerPanel } from './registry.js';
import { SHAPES, SHAPE_GROUPS, ALL_STYLES } from '../../terrain/shapes.js';
import { AddParts, RemoveParts } from '../History.js';
import { defSize } from '../EditorScene.js';
import { h, popMenu } from '../dom.js';
import { icon } from '../icons.js';
import { cmdBatch, uiSec, uiTip, uiButton } from '../Brushes.js';
import { drawLandMode } from '../tools/drawLand.js';
import { sculptMode, makeSculptable } from '../tools/sculpt.js';
import { ribbonMode } from '../tools/ribbon.js';
import { extrudeMode } from '../tools/extrude.js';
import { roadMode } from '../tools/road.js';
import { fenceMode } from '../tools/fence.js';
import { waterTool } from '../tools/waterBrush.js';

// (lazy: this module sits in an import cycle with Brushes.js and the tools, so nothing imported is touched at load time)
let _modes = null;
export function terrainModes() { return (_modes ||= [drawLandMode, sculptMode, ribbonMode, extrudeMode, roadMode, fenceMode]); }
const r3 = (v) => Math.round(v * 1000) / 1000;
// chip colours for the 25 soil styles (approximate swatches of src/gfx/meshkit.js SOILS)
export const STYLE_SWATCH = {
  grass: '#69c24a', stone: '#9aa3ad', checker: '#f1f1f1', sand: '#f2d48b', snow: '#f4f9ff', sandstone: '#e0a86a', candy: '#ff9ccf', ice: '#a9e4ff', dirt: '#a8784a',
  castle: '#b9b2a6', moss: '#5f9b4a', jungle: '#3f9a52', autumn: '#e0883a', mud: '#7a5a3c', rock: '#7d8088', brick: '#c4614a', wood: '#b98552', metal: '#aab4c2',
  tiles: '#e8e2d6', paper: '#fbf6ea', cloud: '#ffffff', crystal: '#c9a6ff', lava: '#ff6a2a', neon: '#3bf0ff', asphalt: '#4a4e57',
};
const styleName = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// ------------------------------------------------------------------ terrain tool (dispatch to the sub-mode)
const T = { mode: null, armedAt: 0, autoPanel: false };
const cur = (ed) => terrainModes().find((m) => m.id === (T.mode ||= ed.prefs.terrainMode || 'land')) || terrainModes()[0];
export function setTerrainMode(ed, id) {
  const next = terrainModes().find((m) => m.id === id); if (!next) return;
  if (ed.tool !== 'terrain') { T.mode = id; ed.prefs.terrainMode = id; ed.savePrefs(); ed.setTool('terrain'); return; }
  if (cur(ed).id === id) return;
  try { cur(ed).deactivate(ed); } catch (e) { console.warn('[terrain] deactivate', e); }
  T.mode = id; ed.prefs.terrainMode = id; ed.savePrefs();
  try { next.activate(ed); } catch (e) { console.warn('[terrain] activate', e); }
  ed.sound?.('tool'); ed.ui.refreshStatus(); ed.ui.refreshToolModes?.(); ed.refreshHover?.(); P.dirty = true;
}
function openPanelFor(ed) { if (!ed.ui?.panelOpen?.('terrain')) { ed.ui?.openPanel?.('terrain'); T.autoPanel = true; } P.dirty = true; }
function maybeClosePanel(ed) {
  // after the next tool has been picked: close the panel only if we opened it and no terrain / water tool took over
  const later = () => { if (T.autoPanel && ed.tool !== 'terrain' && ed.tool !== 'water') { ed.ui?.closePanel?.('terrain'); T.autoPanel = false; } };
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(later); else later();
}

export const terrainTool = {
  id: 'terrain', label: 'Terrain', icon: 'land', key: 'T', color: '#4fae3a', order: 60,
  tip: 'Terrain: draw land, sculpt hills, lay roads and walls, push and pull faces',
  hint(ed) {
    const m = cur(ed); let s = ''; try { s = m.hint(ed) || ''; } catch (e) { /* */ }
    const armed = performance.now() - T.armedAt < 2000;
    return armed ? `<b>${m.label}</b> ${'<span class="sep">•</span>'} then ${terrainModes().map((x, i) => `<kbd>${i + 1}</kbd> ${x.label}`).join(' ')}` : s;
  },
  activate(ed) { T.armedAt = performance.now(); try { cur(ed).activate(ed); } catch (e) { console.warn('[terrain] activate', e); } openPanelFor(ed); },
  deactivate(ed) { try { cur(ed).deactivate(ed); } catch (e) { console.warn('[terrain] deactivate', e); } ed.scene3d.setHover(null); maybeClosePanel(ed); },
  wantsAlt(e, ed) { try { return !!cur(ed).wantsAlt?.(e, ed); } catch (err) { return false; } },
  onPointerDown(e, ed) { T.armedAt = 0; cur(ed).down(e, ed); ed.ui.refreshStatus(); },
  onPointerMove(e, ed) { cur(ed).move(e, ed); },
  onPointerUp(e, ed) { cur(ed).up(e, ed); ed.ui.refreshStatus(); P.dirty = true; },
  onHover(ed) { cur(ed).hover(ed); },
  onKey(e, ed) {
    const c = e.code;
    if (c === 'KeyT' && !e.repeat) { T.armedAt = performance.now(); ed.ui.toast(terrainModes().map((x, i) => `${i + 1} ${x.label}`).join('   '), 'info', 1600); ed.ui.refreshStatus(); return true; }
    if (c === 'Tab' && !e.ctrlKey) { const i = terrainModes().indexOf(cur(ed)); setTerrainMode(ed, terrainModes()[(i + (e.shiftKey ? terrainModes().length - 1 : 1)) % terrainModes().length].id); ed.ui.toast(cur(ed).label, '', 800); return true; }
    const dg = /^Digit([1-4])$/.exec(c);
    const own = cur(ed).id === 'sculpt' || cur(ed).id === 'ribbon';
    if (dg && (!own || performance.now() - T.armedAt < 2000)) { T.armedAt = 0; setTerrainMode(ed, terrainModes()[+dg[1] - 1].id); ed.ui.toast(cur(ed).label, '', 800); return true; }
    let used = false; try { used = !!cur(ed).key(e, ed); } catch (err) { console.warn('[terrain] key', err); }
    if (used) ed.ui.refreshStatus();
    return used;
  },
  update(dt, ed) { cur(ed).update?.(dt, ed); if (T.armedAt && performance.now() - T.armedAt > 2000) { T.armedAt = 0; ed.ui.refreshStatus(); } },
};
// water tool: open the panel with it
const makeWaterReg = () => ({ ...waterTool,
  activate(ed) { waterTool.activate(ed); openPanelFor(ed); },
  deactivate(ed) { waterTool.deactivate(ed); maybeClosePanel(ed); },
  onPointerUp(e, ed) { waterTool.onPointerUp(e, ed); P.dirty = true; },
  panel({ ui, ed, kids }) { kids.push(...waterTool.panel(ed, () => ui.schedulePanel(true))); }, // the Part tab hands a tool one object, the Terrain tab two arguments
});
// (no onPick: a palette click while Terrain / Water is on makes the editor deactivate us and switch to Place)

// ------------------------------------------------------------------ Shapes shelf + selection actions
const wrapCache = new Map();
function styledDef(def, style) {
  const key = def.id + '@' + style; let w = wrapCache.get(key); if (w) return w;
  w = { ...def, id: key, props: { ...def.props, style: { ...(def.props?.style || {}), default: style } } }; wrapCache.set(key, w); return w;
}
const shapeDefs = (ed) => SHAPES.map((s) => ed.def('shape_' + s.id)).filter(Boolean);
export function stickyStyle(ed) { return ALL_STYLES.includes(ed.prefs.terrainStyle) ? ed.prefs.terrainStyle : 'grass'; }
export function setStickyStyle(ed, s) { ed.prefs.terrainStyle = s; ed.savePrefs(); if (ed.placeType?.startsWith('shape_') && (ed.tool === 'place' || ed.tool === 'paint')) { ed.placeProps = { ...ed.placeProps, style: s }; ed.refreshGhostType(); ed.refreshHover(); } P.dirty = true; }
// parts whose def has a style select that offers `style`
function stylable(ed, p) { const sp = ed.def(p.type)?.props?.style; return sp && Array.isArray(sp.options) ? sp.options : null; }
export function restyleSelection(ed, style) {
  const parts = ed.selectedParts().filter((p) => stylable(ed, p)?.includes(style)); if (!parts.length) { ed.ui.toast('Nothing selected can take that style', 'info', 1400); return 0; }
  const keep = new Set(parts.map((p) => p.id)); const all = [...ed.selection];
  ed.selection = new Set(keep); ed.editSelected((p) => ({ props: { ...p.props, style } }), parts.length > 1 ? `Restyle ${parts.length} parts` : 'Restyle'); ed.selection = new Set(all); ed.onSelectionChanged();
  ed.ui.toast(`${styleName(style)} style on ${parts.length} part${parts.length > 1 ? 's' : ''}`, 'good', 1300); return parts.length;
}
// swap the shape of selected shape parts, keeping footprint, height, place, facing and style (one undo step)
export function swapShape(ed, shapeId) {
  const nd = ed.def('shape_' + shapeId); if (!nd) return 0;
  const parts = ed.selectedParts().filter((p) => ed.def(p.type)?.shape); if (!parts.length) { ed.ui.toast('Select one or more shapes first', 'info', 1400); return 0; }
  const out = parts.map((p) => {
    const od = ed.def(p.type); const os = defSize(od, p); const sc = p.scale || [1, 1, 1]; const W = [os[0] * sc[0], os[1] * sc[1], os[2] * sc[2]];
    const props = { ...ed.defaultProps(nd), style: p.props?.style ?? stickyStyle(ed) }; const ns = defSize(nd, { ...p, type: nd.id, props });
    let scale = [W[0] / ns[0], W[1] / ns[1], W[2] / ns[2]];
    const sm = nd.scaleMode ?? 'xyz'; if (sm === 'uniform') { const k = Math.max(...scale); scale = [k, k, k]; } else if (sm === 'radial') { const k = Math.max(scale[0], scale[2]); scale = [k, scale[1], k]; } else if (sm === 'xz') scale[1] = 1; else if (sm === 'none') scale = [1, 1, 1];
    return { type: nd.id, pos: [...p.pos], rot: p.rot, yaw: p.yaw, scale: scale.map(r3), props };
  });
  const add = new AddParts(out, 'Swap shape'); const added = ed.history.push(cmdBatch('Swap shape', [new RemoveParts(parts, 'Swap shape'), add]));
  if (added?.length) ed.setSelection(added.map((p) => p.id));
  ed.ui.toast(`Now ${nd.label}${parts.length > 1 ? ` (${parts.length})` : ''}`, 'good', 1200); return parts.length;
}
function shelf(ed, { swap = false } = {}) {
  const style = stickyStyle(ed); const defs = shapeDefs(ed); const box = h('div', { class: 'tbt-shelf' });
  const chips = h('div', { class: 'tbt-styles' }, ALL_STYLES.map((s) => h('button', { class: 'tbt-style' + (s === style ? ' on' : ''), style: { '--sw': STYLE_SWATCH[s] || '#ccc' }, 'data-tip': styleName(s) + ' style', 'data-sub': 'New shapes use this style (stays picked); restyles the selected parts too', onclick: () => { setStickyStyle(ed, s); if (swap || ed.selectedParts().some((p) => stylable(ed, p)?.includes(s))) restyleSelection(ed, s); } }, h('i'), h('span', {}, styleName(s)))));
  box.append(chips);
  for (const g of SHAPE_GROUPS) {
    const list = defs.filter((d) => d.shapeGroup === g); if (!list.length) continue;
    box.append(h('div', { class: 'tbt-shelf-g' }, g), h('div', { class: 'tbt-tiles' }, list.map((d) => {
      const on = !swap && ed.placeType === d.id && ed.tool !== 'select';
      const btn = h('button', { class: 'tbt-tile' + (on ? ' on' : ''), 'data-tip': d.label, 'data-sub': swap ? 'Swap the selected shapes to this (keeps size and place)' : d.description, onclick: () => { if (swap) swapShape(ed, d.shape); else ed.pickType(d.id, { props: { style: stickyStyle(ed) } }); } }, ed.ui.thumbEl(styledDef(d, style), 46), h('span', {}, d.label));
      btn.addEventListener('pointerdown', (e) => { if (!swap && e.button === 0) ed.ui.paletteDrag = { id: d.id, x: e.clientX, y: e.clientY, moved: false }; });
      return btn;
    })));
  }
  return box;
}

// ------------------------------------------------------------------ the panel
const P = { el: null, sig: '', dirty: true, tab: null, shelfOpen: true };
const tabs = () => [{ id: 'shapes', label: 'Shapes', icon: 'grid' }, ...terrainModes().map((m, i) => ({ id: m.id, label: m.label, icon: m.icon, key: String(i + 1) })), { id: 'water', label: 'Water', icon: 'water', key: 'U' }];
function activeTab(ed) { if (ed.tool === 'water') return 'water'; if (ed.tool === 'terrain') return cur(ed).id; return P.tab || 'shapes'; }
function pickTab(ed, id) {
  P.tab = id;
  if (id === 'shapes') { T.autoPanel = false; if (ed.tool === 'terrain' || ed.tool === 'water') ed.setTool('select'); P.tab = 'shapes'; }
  else if (id === 'water') ed.setTool('water');
  else setTerrainMode(ed, id);
  P.dirty = true; render(ed);
}
function selActions(ed) {
  const sel = ed.selectedParts(); if (!sel.length) return null;
  const styl = sel.filter((p) => stylable(ed, p)); const shapes = sel.filter((p) => ed.def(p.type)?.shape);
  const block = sel.length === 1 && ed.def(sel[0].type)?.category === 'land' && sel[0].type !== 'terrain_patch' && (ed.def(sel[0].type)?.scaleMode ?? 'none') !== 'none' ? sel[0] : null;
  if (!styl.length && !shapes.length && !block) return null;
  const kids = [];
  if (styl.length) kids.push(h('p', { class: 'tb-row-note' }, `${styl.length} selected part${styl.length > 1 ? 's' : ''} can be restyled: click a style below.`));
  kids.push(h('div', { class: 'tbt-btnrow' },
    shapes.length ? uiButton(P.swap ? 'Done swapping' : 'Swap shape', () => { P.swap = !P.swap; P.dirty = true; render(ed); }, { iconName: 'template', tip: 'Turn the selected shapes into another shape of the same footprint', primary: !!P.swap }) : null,
    block ? uiButton('Make sculptable', () => makeSculptable(ed, block), { iconName: 'land', tip: 'Replace it with a flat sculpt patch of the same size and style' }) : null));
  return uiSec(`Selection (${sel.length})`, ...kids);
}
function render(ed) {
  const el = P.el; if (!el) return;
  if (el.contains(document.activeElement) && /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName) && document.activeElement.type !== 'range') { P.dirty = true; return; }
  const st = el.scrollTop; el.replaceChildren();
  const tab = activeTab(ed);
  el.append(h('div', { class: 'tbt-tabs' }, tabs().map((t) => h('button', { class: 'tbt-tab' + (t.id === tab ? ' on' : ''), 'data-tip': t.label, 'data-key': t.id === 'water' ? 'U' : t.key ? 'T ' + t.key : null, onclick: () => pickTab(ed, t.id) }, h('span', { html: icon(t.icon, 15) }), t.label))));
  let kids = [];
  try {
    const rr = () => { P.dirty = true; render(ed); };
    if (tab === 'water') kids = waterTool.panel(ed, rr);
    else if (tab === 'shapes') {
      const sa = selActions(ed); if (sa) kids.push(sa);
      kids.push(uiSec(P.swap ? 'Style, then swap to…' : 'Style', shelf(ed, { swap: !!P.swap })));
      kids.push(uiTip('Pick a style (it stays picked), then a shape, then click in the world. Any shape works in any style. Select built terrain and click a style to re-skin it.'));
    } else {
      const m = terrainModes().find((x) => x.id === tab); kids = m.panel(ed, rr) || [];
      if (tab === 'ribbon') kids.unshift(uiSec('Style', h('div', { class: 'tbt-styles tbt-styles-sm' }, ALL_STYLES.map((s) => h('button', { class: 'tbt-style' + (s === stickyStyle(ed) ? ' on' : ''), style: { '--sw': STYLE_SWATCH[s] }, 'data-tip': styleName(s), onclick: () => { setStickyStyle(ed, s); if (ed.selectedParts().some((p) => stylable(ed, p))) restyleSelection(ed, s); render(ed); } }, h('i'))))));
    }
  } catch (e) { console.warn('[terrain panel] render failed', e); kids = [uiTip('Something went wrong drawing this panel.')]; }
  el.append(...kids.filter(Boolean)); el.scrollTop = st; P.dirty = false;
}
function signature(ed) {
  const sel = ed.selectedParts();
  return [ed.tool, ed.tool === 'terrain' ? cur(ed).id : '', P.tab, P.swap ? 1 : 0, stickyStyle(ed), ed.placeType, sel.map((p) => p.id + ':' + p.type + ':' + JSON.stringify(p.props).length + ':' + (p.props?.style || '') + ':' + (p.props?.marks || '') + ':' + (p.props?.profile || '')).join('|')].join('#');
}
function boot() {
registerPanel({
  id: 'terrain', title: 'Terrain', icon: 'land', dock: 'right', order: 60,
  build(el, ed) { injectCss(); el.classList.add('tbt-panel'); P.el = el; P.dirty = true; render(ed); },
  onShow(el, ed) { P.dirty = true; render(ed); },
  update(dt, el, ed) {
    const sub = ed.tool === 'terrain' ? cur(ed) : ed.tool === 'water' ? waterTool : null;
    const subDirty = sub && 'panelDirty' in sub ? sub.panelDirty : false;
    const sig = signature(ed); if (sig !== P.sig || P.dirty || subDirty) { P.sig = sig; render(ed); }
  },
});
// sub-mode chips above the view (shell: tool.modes / mode(ed) / setMode(id, ed))
terrainTool.modes = terrainModes().map((m, i) => ({ id: m.id, label: m.label, icon: m.icon, tip: (m.tip ? m.tip + '. ' : '') + 'Keys: T then ' + (i + 1) }));
terrainTool.mode = (ed) => cur(ed).id;
terrainTool.setMode = (id, ed) => setTerrainMode(ed, id);
terrainTool.keywords = 'land terrain sculpt hill road ribbon wall bridge push pull extrude';
registerTool(terrainTool);
registerTool(makeWaterReg());
}
// registered one microtask later, when every module of the cycle has finished loading (the editor UI re-renders on change)
export const ready = Promise.resolve().then(boot);

// ------------------------------------------------------------------ styles (scoped; editor2.css belongs to the Shell stream)
function injectCss() {
  if (typeof document === 'undefined' || document.getElementById('tbt-css')) return;
  const css = `
.tbt-panel { padding-bottom: 14px; }
.tbt-tabs { display: flex; flex-wrap: wrap; gap: 4px; padding: 2px 0 10px; }
.tbt-tab { display: inline-flex; align-items: center; gap: 4px; height: 28px; padding: 0 9px; border: 0; border-radius: 9px; background: var(--soft, #f1f4fa); color: var(--ink2, #4a5578); font: 800 12px/1 var(--font, system-ui); cursor: pointer; }
.tbt-tab:hover { background: var(--soft2, #e6ebf5); color: var(--ink, #2a3252); }
.tbt-tab.on { background: var(--ink, #2a3252); color: #fff; }
.tbt-tab span { display: grid; place-items: center; }
.tbt-sec { margin-bottom: 10px; }
.tbt-cards { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 5px; }
.tbt-card { position: relative; display: flex; flex-direction: column; align-items: center; gap: 2px; padding: 7px 2px 5px; border: 0; border-radius: 11px; background: var(--soft, #f1f4fa); color: var(--ink2, #4a5578); cursor: pointer; font: 800 11px/1.1 var(--font, system-ui); transition: transform .08s, background .12s; }
.tbt-card:hover { transform: translateY(-1px); background: var(--soft2, #e6ebf5); color: var(--ink, #2a3252); }
.tbt-card.on { background: #e5f6ff; color: #0b7fc6; box-shadow: 0 0 0 2px #46b4f5 inset; }
.tbt-card kbd { position: absolute; top: 3px; right: 4px; font: 800 9px/1 var(--font, system-ui); opacity: .55; background: none; border: 0; padding: 0; box-shadow: none; }
.tbt-glyph { display: grid; place-items: center; height: 22px; }
.tbt-clbl { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; }
.tbt-chips { display: flex; flex-wrap: wrap; gap: 4px; }
.tbt-chip { display: inline-flex; align-items: center; gap: 4px; height: 26px; padding: 0 9px; border: 0; border-radius: 8px; background: var(--soft, #f1f4fa); color: var(--ink2, #4a5578); font: 800 12px/1 var(--font, system-ui); cursor: pointer; }
.tbt-chip:hover { background: var(--soft2, #e6ebf5); }
.tbt-chip.on { background: var(--ink, #2a3252); color: #fff; }
.tbt-chip kbd { font-size: 9px; opacity: .6; }
.tbt-ci i { display: inline-block; width: 12px; height: 12px; border-radius: 4px; box-shadow: 0 0 0 1.5px rgba(0,0,0,.18) inset; }
.tbt-chiprow > label { flex: none; width: 72px !important; }
.tbt-slider .tb-ctl { display: flex; align-items: center; gap: 6px; }
.tbt-slider .tb-range { flex: 1; min-width: 0; }
.tbt-num { width: 58px !important; flex: none; }
.tbt-unit { flex: none; font: 800 11px var(--font, system-ui); color: var(--ink3, #8a93ad); min-width: 22px; }
.tbt-btnrow { display: flex; flex-wrap: wrap; gap: 6px; margin: 6px 0 2px; }
.tbt-sub { font-size: 12px; font-weight: 700; color: var(--tb-muted, #6b7590); margin: 8px 0 0; }
.tbt-btn { height: 32px !important; padding: 0 10px !important; font-size: 12px !important; gap: 4px; }
.tbt-styles { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 4px; margin-bottom: 8px; }
.tbt-style { display: flex; flex-direction: column; align-items: center; gap: 2px; padding: 4px 0 3px; border: 0; border-radius: 9px; background: transparent; cursor: pointer; font: 800 9.5px/1 var(--font, system-ui); color: var(--ink2, #4a5578); }
.tbt-style i { width: 26px; height: 18px; border-radius: 6px; background: var(--sw); box-shadow: 0 0 0 1.5px rgba(42,50,82,.16) inset, 0 2px 0 rgba(42,50,82,.12); }
.tbt-style span { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.tbt-style:hover { background: var(--soft, #f1f4fa); }
.tbt-style.on { background: #fff4d6; box-shadow: 0 0 0 2px #ffc94a inset; }
.tbt-styles-sm { grid-template-columns: repeat(9, minmax(0, 1fr)); }
.tbt-styles-sm .tbt-style i { width: 20px; height: 16px; }
.tbt-shelf-g { font: 900 11px/1 var(--font, system-ui); text-transform: uppercase; letter-spacing: .6px; color: var(--ink3, #8a93ad); margin: 10px 2px 6px; }
.tbt-tiles { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 5px; }
.tbt-tile { display: flex; flex-direction: column; align-items: center; gap: 2px; padding: 4px 2px 5px; border: 0; border-radius: 10px; background: #fff; box-shadow: 0 0 0 1.5px var(--line, #e3e8f2) inset; cursor: pointer; font: 800 10px/1.1 var(--font, system-ui); color: var(--ink2, #4a5578); }
.tbt-tile span { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.tbt-tile:hover { box-shadow: 0 0 0 2px #46b4f5 inset; transform: translateY(-1px); }
.tbt-tile.on { box-shadow: 0 0 0 2.5px #4d8dff inset; background: #eef4ff; }
.tbt-tile .tb-thumb { width: 46px; height: 46px; }
.tbt-mark { display: flex; align-items: center; gap: 5px; margin: 0 0 5px; font: 800 11px var(--font, system-ui); color: var(--ink3, #8a93ad); }
.tbt-mark .tb-text { flex: 1; min-width: 0; }
.tbt-mark .tb-num { width: 62px; flex: none; }
.tbt-name { width: 100%; }
.tbt-tip { margin-top: 6px; }
`;
  const s = document.createElement('style'); s.id = 'tbt-css'; s.textContent = css; document.head.append(s);
}

// floating bar next to a selected shape (editor_ux 5.1): Style (chips menu, restyles the selection) and Swap shape (Shapes shelf in swap mode)
registerSelectionAction({ id: 'style', icon: 'sparkle', tip: 'Style', sub: 'Grass, stone, candy, ice… for the selected land', color: '#4fae3a', order: 50,
  when: (ed, ps) => ps.some((p) => stylable(ed, p)),
  run: (ed, ps, btn) => {
    const sets = ps.map((p) => stylable(ed, p)).filter(Boolean); const opts = ALL_STYLES.filter((st) => sets.some((o) => o.includes(st)));
    const curSt = ps.find((p) => p.props?.style)?.props.style;
    popMenu(ed.ui.uiRoot, btn || { left: ed.mouse.x, top: ed.mouse.y, right: ed.mouse.x, bottom: ed.mouse.y }, [{ title: 'Style', items: opts.map((st) => ({ id: st, label: styleName(st), icon: 'land', checked: st === curSt, run: () => { setStickyStyle(ed, st); restyleSelection(ed, st); } })) }], { columns: opts.length > 12 ? 3 : opts.length > 6 ? 2 : 1 });
  } });
registerSelectionAction({ id: 'swapShape', icon: 'template', tip: 'Swap shape', sub: 'Turn it into another shape with the same footprint', color: '#4fae3a', order: 51,
  when: (ed, ps) => ps.length > 0 && ps.every((p) => ed.def(p.type)?.shape),
  run: (ed) => { P.tab = 'shapes'; P.swap = true; P.dirty = true; ed.ui?.openPanel?.('terrain'); try { render(ed); } catch (e) { /* panel not built yet */ } } });

