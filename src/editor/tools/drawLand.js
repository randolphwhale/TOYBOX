// V2-06 Terrain tools: Draw land (terrain sub-mode 1, editor_ux 5.3). Any outline pulled up into a platform, island or cliff.
// Flow (4 actions): T, click the outline points (on the ground or on terrain), Enter or click the first point, drag the height
// arrow (starts at 1 m; dragging below the outline makes a cliff that hangs down to the ground). Drag instead of clicking for a
// quick rectangle, Shift+drag for a circle. Enter (again) or a click elsewhere accepts the height.
// With drawn land selected (and nothing being drawn) its outline points can be edited: drag a point, click an edge to add
// one, Delete removes the picked point; each gesture is one undo step. New land is Drawn Land (land_drawn, parts/groundLand.js):
// props.poly is its outline ([[x,z]], local, before the piece's own size), and its height is its size upward. The Land Shape of
// older levels (terrain_poly: preset, poly, height, corners, edge) is edited here in the same way.
// createOutlineFlow() is shared with the water brush (Pool mode draws a lake outline and drags its depth down).
import { cleanPoly, isSimple, centrePoly, polyBounds, regularPoly } from '../../terrain/index.js';
import { PatchParts, xform } from '../History.js';
import {
  surfaceAt, snapPt, worldPx, nearestScreen, screenSegDist, rayAxisT, ovGroup, ovClear, ovDispose, ovPrism, ovArrow, ovLabel, ovLabelSize, ovLine, ovFill, ovColors,
  pointDrawer, nodeEditor, toWorldPt, toLocalPt, uiSec, uiTip, uiSlider, uiChips, uiButton,
} from '../Brushes.js';

const r3 = (v) => Math.round(v * 1000) / 1000;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const poly2Of = (pts) => pts.map((p) => [p[0], p[2]]);

// ------------------------------------------------------------------ outline + height flow (shared with the water brush)
// opts: { color, defaultH (1 land / 3 water), down (water: the arrow measures depth below the outline), minH, maxH,
//         label(h) -> text, onCommit(poly2 (world [[x,z]]), y0, h) , what: 'land' | 'lake' }
export function createOutlineFlow(ed, opts = {}) {
  const C = ovColors(); const color = opts.color ?? C.land; const g = ovGroup(ed, 'tb-outline');
  const st = { stage: 'idle', press: null, rect: null, poly: null, y0: 0, h: opts.defaultH ?? 1, drag: null };
  const validate = (pts) => { if (pts.length < 3) return null; const p2 = poly2Of(pts); const c = cleanPoly(p2); if (!c) return 'Too thin: spread the points out'; return isSimple(p2) ? null : 'The outline crosses itself'; };
  const drawer = pointDrawer(ed, {
    closed: true, color, validate,
    pointAt: (e) => {
      if (drawer.count) { const p = ed.planeHit(drawer.pts[0][1]); return p ? snapPt(ed, [p.x, drawer.pts[0][1], p.z], e) : null; }
      const s = surfaceAt(ed); return s ? snapPt(ed, [s.point[0], +s.point[1].toFixed(3), s.point[2]], e) : null;
    },
  });
  // over the arrow: anywhere along the shaft or head (screen space, 18 px either side)
  const onArrow = (base, L) => screenSegDist(ed, base, [base[0], base[1] + (opts.down ? -L : L) * 1.08, base[2]]).d < 18;
  const centroid = () => { const b = polyBounds(st.poly); return [(b.minX + b.maxX) / 2, (b.minZ + b.maxZ) / 2]; };
  const arrowBase = () => { const [cx, cz] = centroid(); return [cx, st.y0 + (opts.down ? 0 : st.h), cz]; };
  const draw = () => {
    ovClear(g);
    if (st.stage === 'rect' && st.rect) { const p = st.rect.poly; if (p.length >= 3) g.add(ovFill(p, st.rect.y + 0.05, color, 0.2), ovLine(p.map(([x, z]) => [x, st.rect.y + 0.05, z]), color, { closed: true })); const b = polyBounds(p); const s = ovLabel(st.rect.circle ? `⌀ ${b.w.toFixed(1)} m` : `${b.w.toFixed(1)} × ${b.d.toFixed(1)} m`, [(b.minX + b.maxX) / 2, st.rect.y + 0.7, (b.minZ + b.maxZ) / 2]); ovLabelSize(ed, s, 20); g.add(s); return; }
    if (st.stage !== 'height') return;
    const y1 = opts.down ? st.y0 - st.h : st.y0 + st.h;
    g.add(ovPrism(st.poly, st.y0, y1, color, 0.3));
    const base = arrowBase(); const L = worldPx(ed, base, 70); const hot = st.drag || onArrow(base, L);
    g.add(ovArrow(base, [0, opts.down ? -1 : 1, 0], L, hot ? 0xfff2a8 : C.hot));
    const s = ovLabel(opts.label ? opts.label(st.h) : `${st.h.toFixed(2).replace(/\.?0+$/, '')} m ${st.h < 0 ? 'down' : 'high'}`, [base[0], base[1] + (opts.down ? -L * 1.25 : L * 1.25), base[2]]); ovLabelSize(ed, s, 20); g.add(s);
  };
  const toHeight = (poly2, y0) => { st.poly = poly2; st.y0 = y0; st.h = opts.defaultH ?? 1; st.stage = 'height'; drawer.reset(); ed.sound?.('point'); draw(); ed.ui.refreshStatus(); };
  const commit = () => {
    if (st.stage !== 'height') return;
    const h = st.h; const poly = st.poly; const y0 = st.y0; api.reset();
    if (Math.abs(h) < 0.05) { ed.ui.toast('Too flat: drag the arrow to give it some height', 'info', 1500); return; }
    opts.onCommit?.(poly, y0, h);
  };
  const api = {
    get stage() { return st.stage; },
    busy: () => st.stage !== 'idle' || drawer.count > 0,
    hint() {
      const k = (s) => `<kbd>${s}</kbd>`, S = '<span class="sep">•</span>';
      if (st.stage === 'height') return `Drag the arrow to set the ${opts.down ? 'depth' : 'height'} ${S} ${k('Enter')} or click elsewhere to finish ${S} ${k('Esc')} cancel`;
      if (st.stage === 'rect') return `Release to use this ${st.rect?.circle ? 'circle' : 'rectangle'} ${S} hold ${k('Shift')} for a circle`;
      if (drawer.count) return `${drawer.bad ? `<b style="color:var(--red2)">${drawer.bad}</b> ${S} ` : ''}Click more points ${S} click the first point or ${k('Enter')} to close ${S} ${k('Backspace')} undo point ${S} ${k('Esc')} cancel`;
      return `Click points to draw an outline ${S} or drag a rectangle (${k('Shift')} circle) ${S} ${k('Shift')} off-grid`;
    },
    hover() { if (st.stage === 'height') { draw(); return; } if (st.stage === 'idle') drawer.hover(); },
    down(e) {
      if (st.stage === 'height') {
        const base = arrowBase(); const L = worldPx(ed, base, 70);
        if (onArrow(base, L)) { st.drag = { h0: st.h, t0: rayAxisT(ed.raycaster.ray, [base[0], st.y0, base[2]], [0, 1, 0]) }; return true; }
        commit(); return true;
      }
      if (!drawer.count) { const s = surfaceAt(ed); if (s) st.press = { x: ed.mouse.x, y: ed.mouse.y, p: snapPt(ed, s.point, e) }; }
      return true;
    },
    move(e) {
      if (st.drag) {
        const base = arrowBase(); const t = rayAxisT(ed.raycaster.ray, [base[0], st.y0, base[2]], [0, 1, 0]);
        let h = opts.down ? st.drag.h0 - (t - st.drag.t0) : st.drag.h0 + (t - st.drag.t0);
        if (ed.snap && !e.shiftKey) h = Math.round(h * 4) / 4;
        st.h = clamp(h, opts.minH ?? -256, opts.maxH ?? 256); draw(); return;
      }
      if (st.press && st.stage === 'idle' && Math.hypot(ed.mouse.x - st.press.x, ed.mouse.y - st.press.y) > 8) st.stage = 'rect';
      if (st.stage === 'rect') {
        const a = st.press.p; const p = ed.planeHit(a[1]); if (!p) return;
        const b = snapPt(ed, [p.x, a[1], p.z], e); const circle = e.shiftKey;
        let poly;
        if (circle) { const r = Math.max(0.5, Math.hypot(b[0] - a[0], b[2] - a[2])); poly = regularPoly(Math.max(16, Math.min(48, Math.round(r * 5))), r).map(([x, z]) => [a[0] + x, a[2] + z]); }
        else poly = [[a[0], a[2]], [b[0], a[2]], [b[0], b[2]], [a[0], b[2]]];
        st.rect = { poly, y: a[1], circle }; draw();
      }
    },
    up(e) {
      if (st.drag) { st.drag = null; commit(); return; } // releasing the arrow accepts the height (fewest steps)
      if (st.stage === 'rect') {
        const r = st.rect; st.press = null; st.rect = null; st.stage = 'idle';
        const c = r && cleanPoly(r.poly); const b = c && polyBounds(c);
        if (!c || b.w < 0.5 || b.d < 0.5) { ovClear(g); ed.ui.toast('Drag a bigger rectangle', 'info', 1200); return; }
        toHeight(c, r.y); return;
      }
      if (st.press) {
        st.press = null;
        const r = drawer.click(e);
        if (r === 'closed') toHeight(cleanPoly(poly2Of(drawer.pts)), drawer.pts[0][1]);
        else if (!r && drawer.nearFirst && drawer.bad) ed.ui.toast(drawer.bad, 'bad', 1500);
        ed.ui.refreshStatus(); return;
      }
      if (drawer.count) { const r = drawer.click(e); if (r === 'closed') toHeight(cleanPoly(poly2Of(drawer.pts)), drawer.pts[0][1]); ed.ui.refreshStatus(); }
    },
    key(e) {
      const c = e.code;
      if (c === 'Enter' || c === 'NumpadEnter') {
        if (st.stage === 'height') { commit(); return true; }
        if (drawer.count) { if (drawer.canFinish()) toHeight(cleanPoly(poly2Of(drawer.pts)), drawer.pts[0][1]); else ed.ui.toast(drawer.reason(), 'info', 1500); return true; }
        return false;
      }
      if ((c === 'Backspace' || c === 'Delete') && drawer.count && st.stage === 'idle') { drawer.undo(); ed.ui.refreshStatus(); return true; }
      if (c === 'Escape') { if (st.stage !== 'idle' || drawer.count) { api.reset(); ed.ui.refreshStatus(); return true; } return false; }
      if ((c === 'ArrowUp' || c === 'ArrowDown') && st.stage === 'height') { st.h = clamp(st.h + (c === 'ArrowUp' ? 0.25 : -0.25) * (opts.down ? -1 : 1), opts.minH ?? -256, opts.maxH ?? 256); draw(); return true; }
      return false;
    },
    reset() { st.stage = 'idle'; st.press = null; st.rect = null; st.poly = null; st.drag = null; drawer.reset(); ovClear(g); },
    dispose() { drawer.dispose(); ovDispose(g); },
  };
  return api;
}

// ------------------------------------------------------------------ outlines of existing Land Shapes (preset or custom)
// (mirrors presetPoly in src/parts/terrain_parts.js so a preset island can be turned into editable points)
function presetPoly(name, size) {
  const r = size / 2;
  switch (name) {
    case 'circle': return regularPoly(32, r);
    case 'hexagon': return regularPoly(6, r);
    case 'square': return [[-r, -r], [r, -r], [r, r], [-r, r]];
    case 'L': return [[-r, -r], [r, -r], [r, -r / 3], [-r / 3, -r / 3], [-r / 3, r], [-r, r]];
    case 'star': return Array.from({ length: 10 }, (_, i) => { const a = (i / 10) * Math.PI * 2 - Math.PI / 2, k = i % 2 ? 0.45 : 1; return [Math.cos(a) * r * k, Math.sin(a) * r * k]; });
    case 'blob': return Array.from({ length: 14 }, (_, i) => { const a = (i / 14) * Math.PI * 2; const k = 0.78 + 0.22 * Math.sin(a * 3 + 1) * Math.cos(a * 2); return [Math.cos(a) * r * k, Math.sin(a) * r * k * 0.8]; });
    default: return Array.from({ length: 9 }, (_, i) => { const a = (i / 9) * Math.PI * 2; const k = [1, 0.86, 0.95, 0.8, 1, 0.9, 0.83, 0.97, 0.88][i]; return [Math.cos(a) * r * k, Math.sin(a) * r * k * 0.85]; });
  }
}
export function polyOutlineOf(part) {
  const pr = part.props || {}; const size = clamp(+pr.size || 10, 1, 256);
  const custom = (pr.preset ?? 'island') === 'custom' || (pr.poly && pr.preset == null);
  return (custom && cleanPoly(pr.poly)) || cleanPoly(presetPoly(pr.preset ?? 'island', size));
}

// ------------------------------------------------------------------ the sub-mode
const EDGES = [{ id: 'flat', label: 'Flat', tip: 'Sharp top rim' }, { id: 'bevel', label: 'Bevel', tip: 'Chamfered rim (default)' }, { id: 'round', label: 'Round', tip: 'Rounded rim' }, { id: 'lip', label: 'Lip', tip: 'Overhanging lip: a ledge to hang from' }];
const CORNERS = [{ id: 'sharp', label: 'Sharp', tip: 'Corners exactly where you clicked' }, { id: 'round', label: 'Rounded', tip: 'Fillet every corner' }];
const L = { flow: null, nodes: null, nodesFor: null, before: null };
const TALL = 2; // how high Drawn Land is at normal size (parts/groundLand.js)
const isNew = (p) => p.type === 'land_drawn', isLand = (p) => !!p && (isNew(p) || p.type === 'terrain_poly');
const roundOf = (ed) => ed.prefs.drawLand?.round ?? 1;
const selectedPoly = (ed) => { const s = ed.selectedParts(); return s.length === 1 && isLand(s[0]) ? s[0] : null; };
const heightOf = (p) => (isNew(p) ? TALL : +p.props?.height || 2) * (p.scale?.[1] || 1);
const outlineOf = (ed, p) => (isNew(p) ? centrePoly(cleanPoly(p.props?.poly) || ed.def('land_drawn').props.poly.default).poly : polyOutlineOf(p));

function commitLand(ed, poly2, y0, h) {
  const c = cleanPoly(poly2); if (!c) { ed.ui.toast('That outline is too thin', 'bad'); return; }
  const { poly, offset } = centrePoly(c); const b = polyBounds(poly);
  const height = r3(Math.abs(h)); const y = h >= 0 ? y0 : y0 + h;
  const part = {
    type: 'land_drawn', pos: [r3(offset[0]), r3(y), r3(offset[1])], rot: 0, yaw: 0, scale: [1, height / TALL, 1],
    props: { ...ed.defaultProps(ed.def('land_drawn')), poly: poly.map(([x, z]) => [r3(x), r3(z)]), cornerR: roundOf(ed) },
  };
  const added = ed.addParts([part], h >= 0 ? 'Draw land' : 'Draw cliff');
  if (added?.length) { ed.setSelection([added[0].id]); ed.sound?.('place'); ed.ui.toast(`Land drawn: ${b.w.toFixed(1)} × ${b.d.toFixed(1)} m, ${height} m ${h >= 0 ? 'high' : 'deep'}. Drag its points to reshape it`, 'good', 2200); }
}

function syncNodes(ed) {
  const p = selectedPoly(ed); const busy = L.flow?.busy();
  if (!p || busy) { if (L.nodes) { L.nodes.dispose(); L.nodes = null; L.nodesFor = null; } return; }
  const key = JSON.stringify([p.id, p.pos, p.rot, p.yaw, p.scale, p.props?.poly, p.props?.preset, p.props?.size, p.props?.height]);
  if (L.nodes && L.nodesFor === key) return;
  if (L.nodes?.dragging) return;
  const top = heightOf(p);
  const pts = outlineOf(ed, p).map(([x, z]) => { const w = toWorldPt(p, [x, 0, z]); return [w[0], p.pos[1] + top, w[2]]; });
  if (L.nodes) L.nodes.set(pts, true);
  else L.nodes = nodeEditor(ed, {
    kind: 'outline', pts, closed: true, color: ovColors().land, minPts: 3,
    onChange: (wpts) => writeOutline(ed, wpts, false),
    onCommit: (wpts, _c, label) => writeOutline(ed, wpts, true, label),
  });
  L.nodesFor = key;
}
function writeOutline(ed, wpts, commit, label = 'Edit outline') {
  const p = selectedPoly(ed); if (!p) return;
  const loc = wpts.map((w) => { const l = toLocalPt(p, w); return [r3(l[0]), r3(l[2])]; });
  if (!isSimple(loc) || !cleanPoly(loc)) { if (commit) { ed.ui.toast('That would make the outline cross itself', 'bad', 1500); L.nodesFor = null; if (L.before) { ed.store.patchParts([L.before]); L.before = null; } } return; }
  if (!L.before) L.before = { id: p.id, patch: xform(p) };
  if (isNew(p)) { // its outline always lies round its own middle, so the piece moves along
    const { poly, offset } = centrePoly(cleanPoly(loc)), at = toWorldPt(p, [offset[0], 0, offset[1]]);
    ed.store.patchParts([{ id: p.id, patch: { pos: [at[0], p.pos[1], at[2]].map(r3), props: { poly: poly.map(([x, z]) => [r3(x), r3(z)]) } } }]);
  } else ed.store.patchParts([{ id: p.id, patch: { props: { preset: 'custom', poly: loc } } }]);
  if (commit) { const after = { id: p.id, patch: xform(ed.store.get(p.id)) }; ed.history.push(new PatchParts([L.before], [after], label), false); L.before = null; }
}

export const drawLandMode = {
  id: 'land', label: 'Draw land', key: '1', icon: 'land',
  tip: 'Click an outline and pull it up into an island, platform or cliff',
  hint(ed) {
    const f = L.flow; if (f?.busy()) return f.hint();
    if (selectedPoly(ed)) return 'Drag a point to reshape <span class="sep">•</span> click an edge to add a point <span class="sep">•</span> <kbd>Del</kbd> removes the picked point <span class="sep">•</span> click empty ground to draw new land';
    return f ? f.hint() : '';
  },
  activate(ed) { L.flow = createOutlineFlow(ed, { onCommit: (poly, y0, h) => commitLand(ed, poly, y0, h), defaultH: 1 }); },
  deactivate(ed) { L.flow?.dispose(); L.flow = null; L.nodes?.dispose(); L.nodes = null; L.nodesFor = null; L.before = null; void ed; },
  hover(ed) { syncNodes(ed); if (L.nodes && L.nodes.hover()) return; L.flow.hover(); },
  down(e, ed) {
    syncNodes(ed);
    if (L.nodes && !L.flow.busy() && L.nodes.down(e)) { L.inNodes = true; return; }
    L.inNodes = false;
    // clicking land you did not mean to edit: select other drawn land directly
    if (!L.flow.busy() && !e.shiftKey) { const hp = ed.hitPart(); const p = hp && ed.store.get(hp.id); if (isLand(p) && p !== selectedPoly(ed)) { ed.setSelection([p.id]); syncNodes(ed); return; } }
    if (selectedPoly(ed) && !L.flow.busy()) ed.clearSelection();
    L.flow.down(e);
  },
  move(e, ed) { if (L.inNodes) { L.nodes?.move(e); return; } L.flow.move(e); void ed; },
  up(e, ed) { if (L.inNodes) { L.inNodes = false; L.nodes?.up(e); return; } L.flow.up(e); syncNodes(ed); },
  key(e, ed) { if (L.flow.key(e)) return true; if (L.nodes && L.nodes.key(e)) return true; void ed; return false; },
  update(dt, ed) { if (!L.nodes?.dragging) syncNodes(ed); },
  panel(ed, rerender) {
    const rounding = (v, onCommit) => uiSlider('Corner rounding', v, { soft: [0, 6], hard: [0, 6], step: 0.25, unit: 'm', onCommit });
    const kids = [uiSec('New land', rounding(roundOf(ed), (v) => { ed.prefs.drawLand = { ...ed.prefs.drawLand, round: v }; ed.savePrefs(); rerender(); }))];
    const p = selectedPoly(ed);
    if (p && isNew(p)) {
      kids.push(uiSec('Selected land',
        uiSlider('Height', r3(heightOf(p)), { soft: [0.25, 12], hard: [0.1, 256], step: 0.25, unit: 'm', onCommit: (v) => ed.editSelected((q) => ({ scale: [q.scale?.[0] ?? 1, v / TALL, q.scale?.[2] ?? 1] }), 'Land height') }),
        rounding(p.props?.cornerR ?? 1, (v) => ed.editSelected((q) => ({ props: { ...q.props, cornerR: v } }), 'Corner rounding'))));
    } else if (p) {
      const pr = p.props || {}; const edit = (patch, label) => ed.editSelected((q) => ({ props: { ...q.props, ...patch } }), label);
      kids.push(uiSec('Selected land',
        uiSlider('Height', +pr.height || 2, { soft: [0.25, 12], hard: [0.1, 256], step: 0.25, unit: 'm', onCommit: (v) => edit({ height: v }, 'Land height') }),
        uiChips(CORNERS, pr.corners ?? 'round', (id) => edit({ corners: id }, 'Corners'), { label: 'Corners' }),
        uiChips(EDGES, pr.edge ?? 'bevel', (id) => edit({ edge: id }, 'Top edge'), { label: 'Top edge' }),
        (pr.preset ?? 'island') !== 'custom' ? uiButton('Edit as points', () => { const pts = polyOutlineOf(p).map(([x, z]) => [r3(x), r3(z)]); edit({ preset: 'custom', poly: pts }, 'Edit outline'); }, { iconName: 'pencil', tip: 'Turn the preset outline into points you can drag' }) : null));
    }
    kids.push(uiTip(p ? 'Drag the white points to reshape the outline, click an edge to add a point. Click empty ground to start new land.' : 'Click points on the ground, then click the first point (or press <kbd>Enter</kbd>). Drag the yellow arrow for the height; drag it below the outline for a cliff. Drag for a rectangle, <kbd>Shift</kbd>-drag for a circle.'));
    return kids;
  },
};
