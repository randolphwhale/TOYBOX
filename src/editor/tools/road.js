// The Road tool (Terrain, 5): tarmac, an unpaved path or a rainbow road (parts/road.js), drawn like every line (tools/drawn.js). Each stretch
// between two points has a width of its own, and where the width changes the maker says how: tapering off, like a road losing a lane, or at once.
import { toWorldPt, toLocalPt, uniqueName, uiSec, uiSlider, uiChips, uiToggle, uiButton } from '../Brushes.js';
import { drawnMode, nodesOf, ptsOf, r3, worldPts, laidOf } from './drawn.js';
import { LEAST, MOST, pointOn } from '../../terrain/road.js';

const LIFT = 0.15; // a free road drawn on the ground lies with its body in it and its top just over it
const SVG = (d) => `<svg viewBox="0 0 32 22" width="30" height="21" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const LOOKS = [
  { id: 'tarmac', label: 'Tarmac', tip: 'Grey road with painted lines, and kerbs in its bends', glyph: SVG('<path d="M10 3 L4 19 M22 3 L28 19"/><path d="M16 4 V7 M16 10 V13 M16 16 V19"/>'), width: 10 },
  { id: 'path', label: 'Path', tip: 'An unpaved path: trodden, sandy earth', glyph: SVG('<path d="M11 3 C8 8 9 12 4 19 M21 3 C22 8 25 13 28 19"/><path d="M14 8 h.1 M18 12 h.1 M13 16 h.1" stroke-width="3.4"/>'), width: 7 },
  { id: 'rainbow', label: 'Rainbow', tip: 'Rainbow road: shining glass whose colours change with where you look from', glyph: SVG('<path d="M3 19 A13 13 0 0 1 29 19 M8 19 A8 8 0 0 1 24 19 M13 19 A3 3 0 0 1 19 19"/>'), width: 10 },
];
const CHANGES = [{ id: 'taper', label: 'Tapers off', tip: 'The width changes little by little, like a road that loses a lane' }, { id: 'abrupt', label: 'At once', tip: 'The width changes right at this point' }];
const ENDS = [{ id: 'flat', label: 'Straight', tip: 'It stops straight across' }, { id: 'round', label: 'Rounded', tip: 'It ends in a rounded tip' }];
const baseW = (p) => +p.props?.width || 10, widthAt = (p, i) => { const w = +p.props?.nodes?.[i]?.w; return Number.isFinite(w) && w > 0 ? w : baseW(p); };

// A carpet becomes a road of its own, right where it lies: enough points to keep every rise and dip, high enough that no land shows through it
export function freed(p, line) {
  const local = (q) => toLocalPt(p, q).map(r3), all = ptsOf(p), pts = [], nodes = [], old = nodesOf(p), high = (s) => { const o = pointOn(line, s, 0); return line.at[o.i].gone ? null : [o.p[0], o.p[1] + LIFT, o.p[2]]; };
  const pick = (a, b, out) => { const A = high(a), B = high(b), m = (a + b) / 2, M = high(m); if (!A || !B || !M || b - a < 3) return; let off = 0; for (let s = a; s < b; s += 0.8) { const q = high(s), t = (s - a) / (b - a); if (q) off = Math.max(off, Math.abs(q[1] - (A[1] + (B[1] - A[1]) * t)), Math.hypot(q[0] - A[0] - (B[0] - A[0]) * t, q[2] - A[2] - (B[2] - A[2]) * t) - 1); } if (off < 0.12) return; pick(a, m, out); out.push(m); pick(m, b, out); };
  all.forEach((q, i) => { const s = line.nodeS[i], e = line.nodeS[i + 1]; pts.push(local(high(s) || toWorldPt(p, q))); nodes.push(old[i]); if (e === undefined || !p.props.closed && i === all.length - 1) return; const more = []; pick(s, e, more); for (const m of more) { pts.push(local(high(m))); nodes.push(old[i].w !== undefined ? { w: old[i].w } : {}); } });
  return { lay: 'free', pts, nodes };
}
// A vertical loop after a point, as high as the road is wide
function loopAt(ed, i) {
  const p = one(ed); if (!p) return; const pts = ptsOf(p).map((q) => [...q]), n = pts.length, a = pts[i], b = pts[Math.min(n - 1, i + 1)], z = pts[Math.max(0, i - 1)]; let x = b[0] - z[0], d = b[2] - z[2]; const l = Math.hypot(x, d) || 1; x /= l; d /= l;
  const wide = widthAt(p, i), rad = Math.max(7, wide * 0.95), aside = wide + 1.5, k = 11, run = rad * 0.9, more = []; for (let s = 0; s <= k; s++) { const t = (s + 0.5) / (k + 1), g = t * Math.PI * 2, f = run + Math.sin(g) * rad, o = (t - 0.5) * aside; more.push([r3(a[0] + x * f + d * o), r3(a[1] + (1 - Math.cos(g)) * rad), r3(a[2] + d * f - x * o)]); }
  for (let j = i + 1; j < n; j++) { pts[j][0] = r3(pts[j][0] + x * run * 2); pts[j][2] = r3(pts[j][2] + d * run * 2); } pts.splice(i + 1, 0, ...more); const nodes = nodesOf(p), w = nodes[i].w; nodes.splice(i + 1, 0, ...more.map(() => (w !== undefined ? { w } : {})));
  ed.editSelected((q) => ({ props: { ...q.props, pts, nodes } }), 'Loop');
}
// Once right round along a stretch, which grows long enough for that to be a gentle turn
function corkscrew(ed, i, way) {
  const p = one(ed); if (!p) return; const pts = ptsOf(p).map((q) => [...q]), nodes = nodesOf(p), a = pts[i], b = pts[i + 1]; if (way) nodes[i].spin = way; else delete nodes[i].spin;
  if (way && b && !p.props.closed) { const d = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, more = widthAt(p, i) * 5 - d; if (more > 0) for (let j = i + 1; j < pts.length; j++) { pts[j][0] = r3(pts[j][0] + (b[0] - a[0]) / d * more); pts[j][2] = r3(pts[j][2] + (b[2] - a[2]) / d * more); } }
  ed.editSelected((q) => ({ props: { ...q.props, pts, nodes } }), 'Corkscrew');
}
function useAsTrack(ed, p) {
  const l = laidOf(ed, p), w = l ? Array.from({ length: Math.max(3, Math.ceil(l.long / 5)) + 1 }, (_, i) => pointOn(l, l.long * i / Math.max(3, Math.ceil(l.long / 5)), 0).p) : worldPts(ed, p), pts = (p.props.closed && l ? w.slice(0, -1) : w), o = pts[0], name = uniqueName(ed, 'Road track'), loc = pts.map((q) => q.map((v, k) => r3(v - o[k] + (k === 1 ? 0.05 : 0))));
  const added = ed.addParts([{ type: 'path_track', pos: o.map(r3), rot: 0, yaw: 0, scale: [1, 1, 1], props: { ...ed.defaultProps(ed.def('path_track')), name, shape: 'custom', closed: !!p.props.closed, curve: 'smooth', show: 'none', riders: 0, $path: { pts: loc, closed: !!p.props.closed, curve: 'smooth' } } }], 'Use road as a track'); if (added?.length) ed.ui.toast(`Track "${name}" follows the road: give parts a motion that rides it`, 'good', 2400);
}

const one = (ed) => ed.selectedParts().find((p) => p.type === 'land_road');

export const roadMode = drawnMode({
  id: 'road', type: 'land_road', label: 'Road', key: '5', tip: 'Tarmac, paths and rainbow roads: over the land or through the air', looks: LOOKS, lift: LIFT, sharp: true, freed,
  width: { of: widthAt, min: LEAST, max: MOST }, fresh: (prefs, L) => ({ width: prefs.width || L.width }), done: (name, m) => `${name} laid along ${m} m. Drag its points to reshape it`,
  panel(ed, a) {
    const p = a.part, pr = a.props, edit = a.edit, kids = [];
    const i = a.sel; if (p && i >= 0 && ptsOf(p)[i]) {
      const nd = nodesOf(p)[i], n = ptsOf(p).length, runs = a.stretches, before = pr.closed ? widthAt(p, (i + n - 1) % n) : i ? widthAt(p, i - 1) : null, after = i < runs ? widthAt(p, i) : null;
      if (after !== null) kids.push(uiSec(`From point ${i + 1} to point ${(i + 1) % n + 1}`,
        uiSlider('Width', after, { soft: [2, 24], hard: [LEAST, MOST], step: 0.5, unit: 'm', tip: 'The width of this stretch alone', onCommit: (v) => a.setNode(i, { w: v }, 'Width of a stretch') }), nd.w !== undefined ? uiButton('As wide as the rest', () => a.setNode(i, { w: undefined }, 'Width of a stretch'), {}) : null,
        pr.lay !== 'carpet' ? uiChips([{ id: '0', label: 'None' }, { id: '1', label: 'Left' }, { id: '-1', label: 'Right' }], String(nd.spin || 0), (id) => corkscrew(ed, i, +id), { label: 'Corkscrew' }) : null));
      const changes = before !== null && after !== null && Math.abs(before - after) > 0.01, point = [];
      if (changes) { point.push(uiChips(CHANGES, nd.change || 'taper', (id) => a.setNode(i, { change: id }, 'How the width changes'), { label: `${before} m to ${after} m` })); if (nd.change !== 'abrupt') point.push(uiSlider('Over', +nd.taper || Math.max(8, Math.abs(before - after) * 2), { soft: [2, 40], hard: [1, 200], step: 1, unit: 'm', tip: 'How long the change takes', onCommit: (v) => a.setNode(i, { taper: v }, 'Length of the taper') })); }
      if (pr.lay !== 'carpet') { point.push(uiSlider('Lean', +nd.bank || 0, { soft: [-60, 60], hard: [-90, 90], step: 1, unit: '°', tip: 'Tilt the road at this point', onCommit: (v) => a.setNode(i, { bank: v || undefined }, 'Lean') }), uiButton('Loop here', () => loopAt(ed, i), { iconName: 'restart', tip: 'A vertical loop after this point' })); }
      if (!pr.closed && (i === 0 || i === n - 1)) point.push(uiChips(ENDS, nd.end || pr.ends || 'flat', (id) => a.setNode(i, { end: id === (pr.ends || 'flat') ? undefined : id }, 'How the road ends'), { label: 'This end' }));
      if (point.length) kids.push(uiSec(`Point ${i + 1}`, ...point));
    }
    return { top: [uiSlider('Width', p ? baseW(p) : a.prefs.width || LOOKS.find((l) => l.id === a.prefs.look).width, { soft: [2, 24], hard: [LEAST, MOST], step: 0.5, unit: 'm', tip: 'Every stretch without a width of its own', onCommit: (v) => { if (p) edit({ width: v }, 'Road width'); else a.setPref('width', v); } })], main: [
        p && pr.lay !== 'carpet' ? uiSlider('Lean into bends', +pr.autoBank || 0, { soft: [0, 100], hard: [0, 100], step: 5, unit: '%', onCommit: (v) => edit({ autoBank: v }, 'Lean into bends') }) : null,
        p && pr.lay !== 'carpet' ? uiToggle('Barriers', !!pr.rails, (on) => edit({ rails: on }, 'Barriers'), 'Along both sides; junctions stay open') : null,
        p && !pr.closed ? uiChips(ENDS, pr.ends || 'flat', (id) => edit({ ends: id, ...(pr.nodes?.some((q) => q?.end) ? { nodes: nodesOf(p).map(({ end, ...q }) => q) } : {}) }, 'How the road ends'), { label: 'Ends' }) : null,
        p ? uiButton('Use as a track', () => useAsTrack(ed, p), { iconName: 'link', tip: 'Add a named Path Track along its middle: coins, enemies and platforms can ride the road' }) : null], sections: kids,
      tip: 'Click a point to set the width of the stretch after it, and how the road gets there. Purple dots do the same by dragging.', tipNew: 'Cross a road and they become a junction.' };
  },
});
