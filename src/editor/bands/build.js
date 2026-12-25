// Building along a 2D Path: the editor looks at the path the way the player will. Side-on, travelling with the line through every bend.
// Left and right go along it, up and down go up and down, and new pieces land on it, turned with it.
//   buildAlong(ed, id, s?)   leaveBuild(ed)   building(ed) -> session | null
import * as THREE from 'three';
import { HEIGHT_STEP } from '../../core/constants.js';
import { OCC } from '../../gfx/occluderFade.js';
import { landTopAt } from '../../gfx/bandLand.js';
import { splitYaw, totalYawDeg } from '../surfaces.js';
import { defSize } from '../EditorScene.js';
import { h, svg } from '../dom.js';
import { injectCss, stackTop, freeSpan } from '../tools/pathWidget.js';
import { LAND_TYPE } from './keep.js';

const DEG = Math.PI / 180, LENS = 34, HOME = 28, EASE = 4, SPAN = 45;
const r3 = (v) => Math.round(v * 1000) / 1000, clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const _o = new THREE.Vector3(), _n = new THREE.Vector3();
injectCss('tb-bandbar-css', `
.tbband { position: fixed; z-index: 39; display: flex; flex-wrap: wrap; justify-content: center; align-items: center; gap: 6px; padding: 7px 9px; box-sizing: border-box; width: max-content; background: rgba(255,255,255,0.97); border-radius: 16px; transform: translateX(-50%);
  box-shadow: 0 4px 0 rgba(42,50,82,0.08), 0 12px 30px rgba(20,30,60,0.18); font: 800 12.5px var(--font); color: var(--ink2); white-space: nowrap; }
.tbband b { padding: 0 4px; color: var(--ink); font-weight: 900; }
.tbband input[type=range] { width: 210px; accent-color: #2f8cff; }
.tbband .m { min-width: 86px; font-variant-numeric: tabular-nums; }
.tbband button { border: 0; height: 32px; padding: 0 11px; border-radius: 10px; background: var(--soft); color: var(--ink); cursor: pointer; display: inline-flex; align-items: center; gap: 5px; font: 800 12.5px var(--font); }
.tbband button:hover { background: var(--soft2); }
.tbband button.main { background: #2f8cff; color: #fff; }
@media (max-width: 1180px) { .tbband input[type=range] { width: 120px; } }`);

export const building = (ed) => ed.bandBuild || null;
const facing = (def, type) => (type === 'start' || def?.category === 'vehicles' ? 90 : def?.category === 'enemies' ? -90 : 0); // from facing the camera: Lad looks along the path, foes look back at him

export function buildAlong(ed, id, at = null) {
  const K = ed.bands, path = K?.path(id); if (!path) return false;
  if (ed.bandBuild) leaveBuild(ed, true);
  const cam = ed.cam, near = path.band.nearest(cam.goalTarget.x, cam.goalTarget.z);
  const S = ed.bandBuild = { ed, id, s: clamp(at ?? near.s, 0, path.band.length), y: 0, yaw: null, keep: 6, goal: new THREE.Vector3(), guide: null, offs: [],
    saved: { yaw: cam.goalYaw, pitch: cam.goalPitch, dist: cam.goalDist, target: cam.goalTarget.clone() } };
  const top = groundAt(ed, path, S.s); S.y = (top ?? ed.store.get(id).pos[1]) + 3;
  K.session = { id, s: S.s }; ed.setTool('select'); ed.clearSelection(); ed.stateDirty = true;
  cam.goalDist = HOME; cam.goalPitch = 7 * DEG; cam.flyT = 0.7;
  cam.setLens({ fov: LENS, lockOrbit: true, panPlane: { ax: 1, az: 0 }, panScale: Math.tan((LENS / 2) * DEG) / Math.tan(30 * DEG) * 1.25 });
  place(S, path); cam.update = (dt, keys) => { Object.getPrototypeOf(cam).update.call(cam, dt, keys); travel(S); };
  ed.setPlacementPlane(new THREE.Plane(), (r, v, free) => snap(S, free), { drag: (p) => drag(S, p), cells: (a, b) => cells(S, a, b) });
  S.offs.push(ed.store.on('reset', () => leaveBuild(ed, true)));
  bar(S); travel(S); return true;
}
export function leaveBuild(ed, quiet = false) {
  const S = ed.bandBuild; if (!S) return; ed.bandBuild = null; ed.bands.session = null;
  const cam = ed.cam; delete cam.update; cam.setLens(null); ed.setPlacementPlane(null); ed.raycaster.near = 0; delete ed.placeProps?.$band;
  if (S.scaled) { ed.placeScale = [1, 1, 1]; }
  if (!quiet) { cam.goalTarget.set(S.goal.x, S.goal.y - 2, S.goal.z); cam.goalYaw = S.saved.yaw + Math.PI * 2 * Math.round((cam.yaw - S.saved.yaw) / (Math.PI * 2)); cam.goalPitch = Math.max(0.5, S.saved.pitch); cam.goalDist = Math.max(24, S.saved.dist); cam.flyT = 0.7; }
  OCC.uOccV.value.set(0, 0, 0); ed.stateDirty = true; dropGuide(S); S.bar?.remove(); for (const off of S.offs) { try { off?.(); } catch (e) { /* already gone */ } }
  ed.refreshGhostType(); ed.refreshHover(); ed.ui?.schedulePanel?.(true);
}
const pathOf = (S) => S.ed.bands.path(S.id);

// ------------------------------------------------------------------------------------------------ travelling
function place(S, path) { // the camera's goal for where S stands on the path
  const b = path.band, cam = S.ed.cam; if (!b.closed) S.s = clamp(S.s, 0, b.length); else S.s = b.wrap(S.s);
  const p = b.pos(S.s), a = b.mean(S.s, EASE), T = Math.PI * 2;
  S.goal.set(p.x, S.y, p.z); cam.goalTarget.copy(S.goal); S.ed.bands.session.s = S.s;
  const want = a - Math.PI / 2; cam.goalYaw = want + T * Math.round((cam.yaw - want) / T);
  const h0 = b.heading(S.s); cam.lens.panPlane = { ax: Math.sin(h0), az: Math.cos(h0) };
}
function travel(S) {
  const path = pathOf(S), cam = S.ed.cam; if (!path) return leaveBuild(S.ed, true);
  const d = _o.subVectors(cam.goalTarget, S.goal), L = cam.lens.panPlane, along = d.x * L.ax + d.z * L.az;
  if (Math.abs(along) > 12) S.s = path.band.nearest(cam.goalTarget.x, cam.goalTarget.z).s; else S.s += along; // Focus and the lists fly far
  S.y = clamp(S.y + d.y, -200, 400); place(S, path);
  // the picture starts just in front of the path: what other stretches of it (a tower, a bridge) would put before the lens is left out
  const nx = Math.sin(cam.yaw), nz = Math.cos(cam.yaw), c = path.band.pos(S.s), q = {}; let near = 0;
  for (let k = -12; k <= 12; k += 4) { path.band.pos(path.band.closed ? S.s + k : clamp(S.s + k, 0, path.band.length), 0, q); near = Math.max(near, (q.x - c.x) * nx + (q.z - c.z) * nz); }
  S.keep += (near + 5.5 - S.keep) * 0.2; const from = Math.max(0, cam.dist - S.keep), cp = cam.camera.position;
  OCC.uOccA.value.copy(cp); OCC.uOccB.value.copy(cam.target); OCC.uOccP.value.x = 0; OCC.uOccQ.value.y = 0; OCC.uOccH.value.w = 0; OCC.uOccF.value.x = 1; OCC.uOccV.value.set(from, 1, -1e9);
  S.ed.raycaster.near = from;
  const pp = S.ed._placePlane?.plane; if (pp) pp.setFromNormalAndCoplanarPoint(_n.set(nx, 0, nz), S.goal);
  if (!S.guide || S.guide.band !== path.band || Math.abs(path.band.delta(S.guide.s, S.s)) > 12) drawGuide(S, path);
  if (S.bar) {
    const y = stackTop(S.ed, '.tbpw-bar'), span = freeSpan(S.ed, y + 60); S.bar.style.top = y + 'px'; S.bar.style.left = (span.a + span.b) / 2 + 'px'; S.bar.style.maxWidth = Math.max(300, span.b - span.a - 16) + 'px';
    if (document.activeElement !== S.range) S.range.value = S.s; S.range.max = path.band.length;
    const t = `${Math.round(S.s)} of ${Math.round(path.band.length)} m`; if (S.at.textContent !== t) S.at.textContent = t; if (S.name.textContent !== path.name) S.name.textContent = path.name;
  }
}

// ------------------------------------------------------------------------------------------------ where things go
// the pointer on the upright band itself, bends and all: { s, y }
function onBand(S) {
  const path = pathOf(S), ray = S.ed.raycaster.ray, b = path.band, cam = S.ed.cam, T0 = Math.max(0, S.ed.raycaster.near), T1 = cam.dist + 30;
  const side = (t) => { const q = b.nearest(ray.origin.x + ray.direction.x * t, ray.origin.z + ray.direction.z * t, S.s, 40); q.t = t; return q; };
  let was = side(T0), hit = null;
  for (let t = T0 + 0.75; t <= T1; t += 0.75) { const q = side(t); if (was.side > 0 && q.side <= 0 && Math.abs(q.side) < 2 && Math.abs(was.side) < 2) { let a = was, z = q; for (let i = 0; i < 8; i++) { const m = side((a.t + z.t) / 2); if (m.side > 0) a = m; else z = m; } hit = z; if (Math.abs(b.delta(S.s, hit.s)) < 40) break; } was = q; }
  return hit && { s: hit.s, y: ray.origin.y + ray.direction.y * hit.t };
}
const stepS = (S, s, free) => { const g = S.ed.gridSize || 1; return free || S.ed.snap === false ? s : Math.round(s / g) * g; };
const stepY = (S, y, free) => (free || S.ed.snap === false ? y : Math.round(y / HEIGHT_STEP) * HEIGHT_STEP);
function groundAt(ed, path, s, y = Infinity, ex = null) { // the top a piece at s would rest on, when the pointer is at y: a little above it, or anywhere on its front
  const p = path.band.pos(s); let best = null; const take = (t) => { if (t != null && t <= y + 5 && (best == null || Math.abs(t - y) < Math.abs(best - y))) best = t; };
  if (y === Infinity) { let top = null; for (const q of ed.store.parts) if (q.props?.$band?.path === path.name) { const t = landTopAt(q, s); if (t != null) top = Math.max(top ?? -Infinity, t); } return top; }
  const low = ed.restHeight(p.x, p.z, 0.2, 0.2, y + 0.6, ex); if (low != null && y - low < 0.7) take(low);
  if (best == null) { const box = ed.scene3d, up = ed.restHeight(p.x, p.z, 0.2, 0.2, y + 5, ex); if (up != null && up > y) for (const e of box.entries.values()) { if (ex?.has(e.part?.id)) continue; const B = box.boxFor(e); if (B.min.y <= y && B.max.y >= up - 0.3 && p.x > B.min.x && p.x < B.max.x && p.z > B.min.z && p.z < B.max.z) { take(up); break; } } }
  return best;
}
function snap(S, free) {
  const ed = S.ed, path = pathOf(S), hit = onBand(S); if (!hit) return null;
  const s = stepS(S, path.band.closed ? hit.s : clamp(hit.s, 0, path.band.length), free), land = ed.placeType === LAND_TYPE, def = ed.def(ed.placeType);
  let y = null; if (!land && !ed.alt) y = groundAt(ed, path, s, hit.y);
  const rests = y != null; if (!rests) y = stepY(S, hit.y - (land ? defSize(def, ed.placePart())[1] * ed.placeScale[1] : 0), free); // land hangs from the pointer by its top
  if (land) bendGhost(S, path, s);
  const p = path.band.pos(s), deg = path.band.heading(s) / DEG - 90 + (land ? 0 : facing(def, ed.placeType) + ed.placeRot * 90 + ed.placeYaw);
  return { pos: [r3(p.x), r3(y), r3(p.z)], ...splitYaw(deg), fx: 1, fz: 1, onPart: null, surface: rests, s };
}
function bendGhost(S, path, s) { const ed = S.ed; ed.placeProps.$band = { ...path.band.spec, s: r3(s), path: path.name }; ed.refreshGhostType(); }
// a drag while placing: ground is drawn out along the path as one piece, anything else repeats along it
function cells(S, a, b) {
  const ed = S.ed, path = pathOf(S), d = path.band.delta(a.s, b.s);
  if (ed.placeType === LAND_TYPE) {
    const g = ed.gridSize || 1, len = Math.abs(d) < g ? 8 : Math.max(g, Math.abs(d)), s = Math.abs(d) < g ? a.s : a.s + d / 2; S.scaled = true;
    ed.placeScale = [len / 8, ed.placeScale[1], ed.placeScale[2]]; bendGhost(S, path, s); const p = path.band.pos(s);
    return [{ ...a, pos: [r3(p.x), a.pos[1], r3(p.z)], ...splitYaw(path.band.heading(s) / DEG - 90), s }];
  }
  const def = ed.def(ed.placeType), step = Math.max(0.5, stepS(S, defSize(def, ed.placePart())[0] * ed.placeScale[0], false) || 1), n = Math.min(400, Math.floor(Math.abs(d) / step + 0.01)), out = [], turn = totalYawDeg(a) - path.band.heading(a.s) / DEG;
  for (let i = 0; i <= n; i++) { const s = a.s + Math.sign(d) * step * i, p = path.band.pos(s), y = a.surface ? groundAt(ed, path, s, a.pos[1]) ?? a.pos[1] : a.pos[1]; out.push({ pos: [r3(p.x), r3(y), r3(p.z)], ...splitYaw(path.band.heading(s) / DEG + turn) }); }
  return out;
}
// dragging what stands there: along the path and up and down, resting on the ground it is brought to
function drag(S, p) {
  const ed = S.ed, path = pathOf(S), hit = onBand(S); if (!hit) return; const free = ed.shift;
  if (!p.band) p.band = { from: hit, ex: new Set(p.base.map((q) => q.id)), recs: p.base.map((q) => ({ q, rec: ed.bands.recOf(ed.store.get(q.id)) || ed.bands.recOf({ ...q, ...ed.bands.put(q, path, S.s, 60) }) })) };
  const lead = p.base.find((q) => q.id === p.clickId) || p.base[0], one = p.band.recs.find((r) => r.q === lead), ds = stepS(S, path.band.delta(p.band.from.s, hit.s), free);
  let dy = stepY(S, hit.y - p.band.from.y, free);
  if (p.base.length === 1 && lead.type !== LAND_TYPE && !ed.alt) { const g = groundAt(ed, path, one.rec.s + ds, lead.pos[1] + dy, p.band.ex); if (g != null && !free) dy = g - lead.pos[1]; }
  ed.liveApply(p.base, (q) => { const r = p.band.recs.find((x) => x.q === q).rec, out = ed.bands.at({ ...q, pos: [q.pos[0], r3(q.pos[1] + dy), q.pos[2]] }, path, r.s + ds, r.side || 0, r.turn || 0); if (r.turn === undefined && !r.land) { out.rot = q.rot; out.yaw = q.yaw; } return out; });
  ed.ui.hoverTag(`${+(one.rec.s + ds).toFixed(1)} m along · ${+(lead.pos[1] + dy).toFixed(2)} m up`, ed.mouse.x, ed.mouse.y, 'place');
}

// ------------------------------------------------------------------------------------------------ the grid on the band, and the bar
function dropGuide(S) { if (!S.guide) return; S.guide.g.parent?.remove(S.guide.g); S.guide.g.traverse((m) => { m.geometry?.dispose(); m.material?.dispose(); }); S.guide = null; }
function drawGuide(S, path) {
  dropGuide(S); const b = path.band, g = new THREE.Group(), base = Math.floor((S.ed.store.get(S.id).pos[1] - 8) / 4) * 4, tall = 48, thin = [], bold = [], s0 = Math.round(S.s - SPAN), s1 = Math.round(S.s + SPAN), P = (s) => b.pos(s);
  const inside = (s) => b.closed || (s >= 0 && s <= b.length + 1e-6);
  for (let s = s0; s <= s1; s++) if (inside(s)) { const p = P(s); (s % 4 ? thin : bold).push(p.x, base, p.z, p.x, base + tall, p.z); }
  for (let y = base; y <= base + tall; y++) for (let s = s0; s < s1; s++) if (inside(s) && inside(s + 1)) { const p = P(s), q = P(s + 1); ((y - base) % 4 ? thin : bold).push(p.x, y, p.z, q.x, y, q.z); }
  for (const [pts, opacity] of [[thin, 0.13], [bold, 0.34]]) { const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); const l = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity, depthWrite: false })); l.raycast = () => {}; l.frustumCulled = false; g.add(l); }
  const y0 = S.ed.store.get(S.id).pos[1], line = new THREE.LineBasicMaterial({ color: 0x2f8cff }), run = []; for (let s = s0; s < s1; s++) if (inside(s) && inside(s + 1)) { const p = P(s), q = P(s + 1); run.push(p.x, y0, p.z, q.x, y0, q.z); }
  { const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(run, 3)); const l = new THREE.LineSegments(geo, line); l.raycast = () => {}; l.frustumCulled = false; g.add(l); }
  g.name = 'bandGuide'; g.userData.editorOnly = true; g.renderOrder = 2; (S.ed.root || S.ed.scene3d.root).add(g); S.guide = { g, s: S.s, band: b };
}
export function testFrom(ed) {
  const S = ed.bandBuild, path = S && pathOf(S); if (!path) return; const s = S.s, p = path.band.pos(s), top = ed.restHeight(p.x, p.z, 0.4, 0.4, S.y + 8), id = S.id;
  if (top == null) { ed.ui.toast('There is no ground here for Lad to stand on. Move along to some first.', 'info', 2600); return; }
  ed.cancelGesture(); ed.autosave?.flush?.(); leaveBuild(ed, true); ed.bandBack = { id, s };
  ed.deps.onPlay?.({ spawnAt: new THREE.Vector3(p.x, top + 0.05, p.z), spawnYaw: path.band.heading(s) });
}
function bar(S) {
  const ed = S.ed, go = (d) => { S.s += d; S.ed.cam.flyT = 0.3; place(S, pathOf(S)); };
  S.range = h('input', { type: 'range', min: 0, max: 1, step: 0.5, value: 0, 'data-tip': 'Travel along the path', oninput: (e) => { S.s = +e.target.value; place(S, pathOf(S)); }, onchange: (e) => e.target.blur() });
  S.at = h('span', { class: 'm' }); S.name = h('b');
  S.bar = h('div', { class: 'tbband', onpointerdown: (e) => e.stopPropagation() }, S.name,
    h('button', { 'data-tip': 'Back along the path', 'data-key': 'A', onclick: () => go(-8) }, svg('chevLeft', 15)), S.range, h('button', { 'data-tip': 'On along the path', 'data-key': 'D', onclick: () => go(8) }, svg('chevRight', 15)), S.at,
    h('button', { 'data-tip': 'Ground that bends with the path', 'data-sub': 'Click for a block, or drag to draw it out', onclick: () => ed.pickType(LAND_TYPE) }, svg('land', 16), 'Ground'),
    h('button', { 'data-tip': 'See it from above and move its points', onclick: () => ed.bandTool.shape(S.id) }, svg('pathBrush', 16), 'Bend the path'),
    h('button', { 'data-tip': 'Play from this spot', 'data-sub': 'You come back here afterwards', onclick: () => testFrom(ed) }, svg('play', 15), 'Test here'),
    h('button', { class: 'main', onclick: () => leaveBuild(ed) }, 'Done'));
  (ed.ui?.root || document.body).append(S.bar);
}
