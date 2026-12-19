// v3 Wave 2 stream V2-07 (Volumes, behaviour and camera UI) owns. editor_ux.md section 8 (enemy behaviour presets) + 7.1 T3.
//
// The Behaviour tab (Inspector, right dock). Select any enemy: a strip of nine animated cards (Itself, Pace, Patrol, Loop, Circle,
// Sentry, Timed, Hop, Guard). One click writes `props.$ai` on every selected enemy (E1 / E3, one undo step); the knobs for that
// pattern follow, then the shared rows: Notices the hero (Never / Only inside its territory / As designed), Faces, Start offset
// (phase), Stagger (several selected), Territory (dropdown + Fence in), Keep time with (a moving platform's lap: E5), Start delay.
// A live preview runs the SAME clockwork code as play (systems/behaviors.js Behavior.evalPose) in a top-down canvas with a scrub bar,
// and walks translucent ghosts of the selected enemies through the 3D view. "Same every time" badge for deterministic patterns.
// Patrol / Loop routes are drawn in the view: click points, Enter (or double-click / right-click) to finish, Backspace undoes a point.
// Make a parade (E2) turns one enemy into an evenly phased formation; a selected parade shows its marchers moving; a selected
// territory shows its rules and members, and assigns the selected enemies (T3).
import * as THREE from 'three';
import { registerPanel } from './registry.js';
import { registerCommand } from '../tools/registry.js';
import { h, esc, kbdHtml } from '../dom.js';
import { icon } from '../icons.js';
import { normalizeAI, isClockwork, Behavior, CLOCKWORK_MODES, TIMED_ACTS } from '../../systems/behaviors.js';
import { routeLocalPts } from '../../parts/enemies_more.js';
import { makePath } from '../../motion/Path.js';
import { samplePose, legacyMotion } from '../../motion/Mover.js';
import { ensureV7Styles, hooks, isEnemyPart, selectedEnemies, fenceIn, makeParade, volumeLabels, volumeContains } from '../tools/volumeTool.js';

const TAU = Math.PI * 2, DEG = Math.PI / 180;
const r2 = (v) => Math.round(v * 1000) / 1000;
const num = (v, d) => (v === '' || v === null || v === undefined || !Number.isFinite(+v) ? d : +v);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const playIco = (on) => (on ? '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1.2"/><rect x="14" y="5" width="4" height="14" rx="1.2"/></svg>' : '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M7 4.5v15l12.5-7.5z"/></svg>');
const partYawRad = (p) => (((p?.rot || 0) * 90 + (p?.yaw || 0)) * DEG);

// ------------------------------------------------------------------ cards (editor_ux.md 8)
export const AI_CARDS = [
  { mode: 'native', label: 'Itself', tip: 'Moves and attacks the way it was designed' },
  { mode: 'pace', label: 'Pace', tip: 'Walks back and forth along its facing, turning at ledges' },
  { mode: 'path', label: 'Patrol', tip: 'Walks a route you draw: there and back, or round and round' },
  { mode: 'loop', label: 'Loop', tip: 'Walks a closed loop (a 4 m square to start; draw your own)' },
  { mode: 'circle', label: 'Circle', tip: 'Walks a circle at a steady lap time' },
  { mode: 'sentry', label: 'Sentry', tip: 'Stands still and sweeps its gaze; chases what it sees' },
  { mode: 'timed', label: 'Timed', tip: 'Stays put and acts on a beat: hop, lunge, spin or shoot' },
  { mode: 'hop', label: 'Hop', tip: 'Hops a few steps forward, then back, in rhythm' },
  { mode: 'guard', label: 'Guard', tip: 'Holds its post, chases intruders nearby, then walks home' },
];
const CARD_COLOR = { native: '#8f97b8', pace: '#4d8dff', path: '#16a99c', loop: '#9b6bff', circle: '#e9559b', sentry: '#ff8a3d', timed: '#e5a000', hop: '#34c768', guard: '#ef4b4b' };
const KEEP = ['zone', 'leash', 'phase', 'delay', 'sync', 'beats', 'sight', 'onExit'];
// Defaults on click (editor_ux.md 8 table). Notices the hero defaults to Never for patterns; sentry / guard exist to notice.
export function presetAI(mode, part) {
  const old = part?.props?.$ai && typeof part.props.$ai === 'object' ? part.props.$ai : {};
  const keep = {}; for (const k of KEEP) if (old[k] !== undefined && old[k] !== '' && old[k] !== 0) keep[k] = old[k];
  const yaw = partYawRad(part), fx = r2(Math.sin(yaw) * 4), fz = r2(Math.cos(yaw) * 4);
  switch (mode) {
    case 'native': { const o = { mode: 'native', ...pick(keep, ['zone', 'leash', 'onExit']) }; return Object.keys(o).length > 1 ? o : undefined; }
    case 'pace': return { ...keep, mode, range: 3, speed: 2, pause: 0.3, aggro: 'never', facing: 'travel' };
    case 'path': return { ...keep, mode, pts: [[0, 0, 0], [fx, 0, fz]], speed: 2, pause: 0.3, repeat: 'pingpong', aggro: 'never', facing: 'travel' };
    case 'loop': return { ...keep, mode, speed: 2, aggro: 'never', facing: 'travel' };
    case 'circle': return { ...keep, mode, radius: 3, period: 6, dir: 1, aggro: 'never', facing: 'travel' };
    case 'sentry': return { ...keep, mode, arc: 90, period: 3, pause: 0.5, sight: keep.sight ?? 6, aggro: 'native', facing: 'travel' };
    case 'timed': return { ...keep, mode, period: 2, act: 'hop', height: 1.2, warn: 0.4, aggro: 'never', facing: 'fixed' };
    case 'hop': return { ...keep, mode, dist: 2, height: 1.2, hops: 3, period: 1, aggro: 'never', facing: 'travel' };
    case 'guard': return { ...keep, mode, radius: 5, speed: 3, aggro: 'native', facing: 'travel' };
    default: return undefined;
  }
}
function pick(o, keys) { const r = {}; for (const k of keys) if (o[k] !== undefined) r[k] = o[k]; return r; }
// drop a native spec that does nothing (zero-cost enemies stay zero-cost)
export function tidyAI(ai) {
  if (!ai || typeof ai !== 'object') return undefined;
  const o = { ...ai }; for (const k of Object.keys(o)) if (o[k] === undefined) delete o[k];
  if ((o.mode || 'native') === 'native' && !o.zone && !(o.leash > 0) && !o.aggro) return undefined;
  return o;
}

// pure preview: a Behavior on a fake enemy (no world: no ground snap) -> {b, cycle, phase}
export function previewBehavior(part, ai = part?.props?.$ai) {
  const s = normalizeAI(ai); const p = part.pos || [0, 0, 0]; const yaw = partYawRad(part);
  const home = { x: +p[0] || 0, y: +p[1] || 0, z: +p[2] || 0 };
  const fake = { home, homeYaw: yaw, yaw, pos: new THREE.Vector3(home.x, home.y, home.z), gravity: 40, body: { radius: 0.4 } };
  const b = new Behavior(fake, { ...ai, ledge: 'ignore', fly: true }, { time: 0 }); b._init();
  return { b, s, cycle: b.cycle, phase: s.phase || 0, home, yaw };
}
// lap time of a moving part ($motion or a legacy moving platform)
export function moverCycle(part) {
  const spec = part?.props?.$motion || (['moving_platform', 'elevator', 'signal_platform'].includes(part?.type) ? legacyMotion(part) : null);
  if (!spec) return 0;
  try { const r = samplePose(spec, 0, { pos: part.pos, yaw: partYawRad(part) }); return r.cycle > 0 && Number.isFinite(r.cycle) ? r.cycle : 0; } catch (e) { return 0; }
}
// change one behaviour so its whole cycle lasts T seconds (E5 "Sync to…")
export function syncAIToCycle(part, T) {
  const ai = { ...(part.props?.$ai || {}) }; const s = normalizeAI(ai); if (!(T > 0)) return ai;
  if (['circle', 'sentry', 'timed'].includes(s.mode)) ai.period = r2(T);
  else if (s.mode === 'hop') ai.period = r2(Math.max(0.2, T / (2 * s.hops)));
  else if (['pace', 'path', 'loop'].includes(s.mode)) {
    const c1 = previewBehavior(part, { ...ai, speed: 1 }).cycle, c2 = previewBehavior(part, { ...ai, speed: 2 }).cycle;
    const D = 2 * (c1 - c2), W = c1 - D; if (D > 1e-6 && T > W + 0.05) ai.speed = r2(clamp(D / (T - W), 0.2, 20));
  }
  return ai;
}

// ------------------------------------------------------------------ mini card animations (generic, one per pattern)
function drawCard(cx, mode, t, color) {
  const c = cx.canvas, W = c.width, H = c.height, s = W / 84; cx.setTransform(s, 0, 0, s, 0, 0); cx.clearRect(0, 0, 84, 46);
  cx.lineWidth = 1.6; cx.lineCap = 'round'; cx.lineJoin = 'round';
  const faint = 'rgba(143,151,184,.55)';
  const dot = (x, y, r = 4.2) => { cx.fillStyle = color; cx.beginPath(); cx.arc(x, y, r, 0, TAU); cx.fill(); cx.fillStyle = '#fff'; cx.beginPath(); cx.arc(x + r * 0.3, y - r * 0.3, r * 0.32, 0, TAU); cx.fill(); };
  const line = (pts, closed = false, dash = [3, 3]) => { cx.strokeStyle = faint; cx.setLineDash(dash); cx.beginPath(); pts.forEach(([x, y], i) => (i ? cx.lineTo(x, y) : cx.moveTo(x, y))); if (closed) cx.closePath(); cx.stroke(); cx.setLineDash([]); };
  const tri = (x, y, a, r = 7) => { cx.fillStyle = color + '44'; cx.beginPath(); cx.moveTo(x, y); cx.arc(x, y, r * 3, a - 0.55, a + 0.55); cx.closePath(); cx.fill(); };
  const pp = (u) => { const m = ((u % 2) + 2) % 2; return m < 1 ? m : 2 - m; };
  switch (mode) {
    case 'native': { const x = 42 + Math.sin(t * 1.3) * 22 + Math.sin(t * 3.1) * 6, y = 25 + Math.sin(t * 1.9) * 9; line([[14, 36], [30, 14], [52, 32], [70, 12]], false, [1, 4]); dot(x, y); break; }
    case 'pace': { line([[14, 25], [70, 25]]); cx.fillStyle = faint; cx.fillRect(12, 18, 3, 14); cx.fillRect(69, 18, 3, 14); const u = pp(t * 0.45); dot(16 + u * 52, 25); break; }
    case 'path': { const P = [[12, 34], [30, 14], [50, 32], [72, 12]]; line(P); const path = makePath({ pts: P.map(([x, y]) => [x, 0, y]) }); const q = path.at(pp(t * 0.35) * path.length, {}); dot(q.x, q.z); break; }
    case 'loop': { const P = [[18, 10], [66, 10], [66, 36], [18, 36]]; line(P, true); const path = makePath({ pts: P.map(([x, y]) => [x, 0, y]), closed: true }); const q = path.at(((t * 0.3) % 1) * path.length, {}); dot(q.x, q.z); break; }
    case 'circle': { cx.strokeStyle = faint; cx.setLineDash([3, 3]); cx.beginPath(); cx.arc(42, 23, 15, 0, TAU); cx.stroke(); cx.setLineDash([]); const a = t * 1.4; dot(42 + Math.cos(a) * 15, 23 + Math.sin(a) * 15); break; }
    case 'sentry': { const a = -Math.PI / 2 + Math.sin(t * 1.6) * 0.8; tri(42, 34, a); dot(42, 34); break; }
    case 'timed': { const c = (t * 0.8) % 1, lift = c < 0.35 ? Math.sin((c / 0.35) * Math.PI) * 14 : 0; cx.strokeStyle = faint; cx.beginPath(); cx.arc(66, 13, 7, -Math.PI / 2, -Math.PI / 2 + c * TAU); cx.stroke(); cx.fillStyle = faint; cx.fillRect(28, 38, 28, 2); dot(42, 33 - lift); break; }
    case 'hop': { const xs = [16, 34, 52, 70]; for (const x of xs) { cx.fillStyle = faint; cx.fillRect(x - 5, 37, 10, 2); } const k = t * 1.3, n = Math.floor(k), f = k - n, seq = [0, 1, 2, 3, 2, 1], a = seq[n % 6], b = seq[(n + 1) % 6], u = f < 0.45 ? 0 : (f - 0.45) / 0.55; dot(xs[a] + (xs[b] - xs[a]) * u, 33 - Math.sin(u * Math.PI) * 14); break; }
    case 'guard': { cx.strokeStyle = 'rgba(239,75,75,.35)'; cx.setLineDash([3, 3]); cx.beginPath(); cx.arc(42, 25, 17, 0, TAU); cx.stroke(); cx.setLineDash([]); cx.fillStyle = faint; cx.fillRect(41, 22, 2, 8); const c = (t * 0.4) % 1, out = c < 0.4 ? Math.sin((c / 0.4) * Math.PI / 2) : c < 0.55 ? 1 : 1 - (c - 0.55) / 0.45; dot(42 + out * 13, 25 - out * 4); break; }
  }
}

// ------------------------------------------------------------------ big top-down preview
const PV = { W: 272, H: 150 };
function worldBounds(pts) { let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (const p of pts) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); } return { x0, x1, z0, z1 }; }
function previewFrame(cv, items, t, extra) {
  const dpr = Math.min(2, globalThis.devicePixelRatio || 1); const W = PV.W, H = PV.H;
  if (cv.width !== Math.round(W * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
  const cx = cv.getContext('2d'); if (!cx) return; cx.setTransform(dpr, 0, 0, dpr, 0, 0); cx.clearRect(0, 0, W, H);
  // camera: fit everything (routes, homes, zones) with padding; +X right, +Z down the screen (top-down, north up = -Z)
  const all = []; for (const it of items) all.push(...it.ribbon, it.home); if (extra?.zone) all.push(...extra.zone.pts);
  for (const it of items) if (it.ring) for (let i = 0; i < 4; i++) all.push({ x: it.ring.x + Math.cos(i * TAU / 4) * it.ring.r, z: it.ring.z + Math.sin(i * TAU / 4) * it.ring.r });
  const b = worldBounds(all.length ? all : [{ x: -3, z: -3 }, { x: 3, z: 3 }]);
  const span = Math.max(4, b.x1 - b.x0, (b.z1 - b.z0) * (W / H)) * 1.25; const sc = W / span;
  const mx = (b.x0 + b.x1) / 2, mz = (b.z0 + b.z1) / 2;
  const X = (x) => W / 2 + (x - mx) * sc, Z = (z) => H / 2 + (z - mz) * sc;
  // grid (1 m, 5 m)
  const step = sc > 22 ? 1 : sc > 6 ? 5 : 10;
  cx.lineWidth = 1;
  for (let gx = Math.floor((mx - span) / step) * step; gx <= mx + span; gx += step) { cx.strokeStyle = gx % (step * 5) === 0 ? 'rgba(143,151,184,.28)' : 'rgba(143,151,184,.14)'; cx.beginPath(); cx.moveTo(X(gx), 0); cx.lineTo(X(gx), H); cx.stroke(); }
  for (let gz = Math.floor((mz - span) / step) * step; gz <= mz + span; gz += step) { cx.strokeStyle = gz % (step * 5) === 0 ? 'rgba(143,151,184,.28)' : 'rgba(143,151,184,.14)'; cx.beginPath(); cx.moveTo(0, Z(gz)); cx.lineTo(W, Z(gz)); cx.stroke(); }
  // territory outline
  if (extra?.zone) { cx.fillStyle = 'rgba(255,93,93,.08)'; cx.strokeStyle = 'rgba(239,75,75,.8)'; cx.setLineDash([5, 4]); cx.lineWidth = 2; cx.beginPath(); extra.zone.pts.forEach((p, i) => (i ? cx.lineTo(X(p.x), Z(p.z)) : cx.moveTo(X(p.x), Z(p.z)))); cx.closePath(); cx.fill(); cx.stroke(); cx.setLineDash([]); cx.fillStyle = '#ef4b4b'; cx.font = '800 10px ui-rounded, system-ui, sans-serif'; cx.fillText(extra.zone.name, X(extra.zone.pts[0].x) + 3, Z(extra.zone.pts[0].z) - 4); }
  for (const it of items) {
    const col = it.color;
    // ring (guard alert / leash)
    if (it.ring) { cx.strokeStyle = col + '99'; cx.setLineDash([4, 4]); cx.lineWidth = 1.5; cx.beginPath(); cx.arc(X(it.ring.x), Z(it.ring.z), it.ring.r * sc, 0, TAU); cx.stroke(); cx.setLineDash([]); }
    // ribbon + one tick per second
    if (it.ribbon.length > 1) {
      cx.strokeStyle = col + (it.main ? 'cc' : '66'); cx.lineWidth = it.main ? 2.5 : 1.5; cx.beginPath(); it.ribbon.forEach((p, i) => (i ? cx.lineTo(X(p.x), Z(p.z)) : cx.moveTo(X(p.x), Z(p.z)))); cx.stroke();
      if (it.main && it.ticks) { cx.fillStyle = 'rgba(42,50,82,.55)'; for (const q of it.ticks) { cx.beginPath(); cx.arc(X(q.x), Z(q.z), 1.6, 0, TAU); cx.fill(); } }
    }
    // home pin
    cx.fillStyle = 'rgba(42,50,82,.35)'; cx.beginPath(); cx.arc(X(it.home.x), Z(it.home.z), 2.2, 0, TAU); cx.fill();
    // sentry cone
    const p = it.pose; if (!p) continue;
    if (it.cone) { const a0 = p.yaw; cx.fillStyle = (it.alert ? '#ff5a5a' : col) + '33'; cx.beginPath(); cx.moveTo(X(p.x), Z(p.z)); for (let k = -6; k <= 6; k++) { const a = a0 + (k / 6) * 0.6; cx.lineTo(X(p.x + Math.sin(a) * it.cone), Z(p.z + Math.cos(a) * it.cone)); } cx.closePath(); cx.fill(); }
    // body: lift shown as a shadow offset + bigger dot
    const R = Math.max(4, Math.min(9, 0.45 * sc)) * (1 + (p.lift || 0) * 0.12 + (p.air ? 0.15 : 0));
    if (p.lift > 0.05 || p.air) { cx.fillStyle = 'rgba(42,50,82,.18)'; cx.beginPath(); cx.ellipse(X(p.x), Z(p.z) + 2, R * 0.9, R * 0.5, 0, 0, TAU); cx.fill(); }
    const py = Z(p.z) - (p.lift || 0) * sc * 0.35;
    if (p.warn > 0) { cx.strokeStyle = `rgba(255,178,26,${0.4 + 0.6 * p.warn})`; cx.lineWidth = 3; cx.beginPath(); cx.arc(X(p.x), py, R + 3 + p.warn * 3, 0, TAU); cx.stroke(); }
    cx.fillStyle = col; cx.beginPath(); cx.arc(X(p.x), py, R, 0, TAU); cx.fill();
    cx.strokeStyle = '#fff'; cx.lineWidth = 2; cx.beginPath(); cx.arc(X(p.x), py, R, 0, TAU); cx.stroke();
    // facing nose
    cx.fillStyle = '#fff'; cx.beginPath(); cx.arc(X(p.x + Math.sin(p.yaw) * 0.32 * (R / sc) * 1.9), py + Math.cos(p.yaw) * R * 0.6, R * 0.32, 0, TAU); cx.fill();
  }
  // scale bar
  const m = step; cx.fillStyle = 'rgba(42,50,82,.55)'; cx.fillRect(W - 10 - m * sc, H - 10, m * sc, 2); cx.font = '800 9.5px ui-rounded, system-ui, sans-serif'; cx.fillText(m + ' m', W - 12 - m * sc - 22, H - 6);
}

// ------------------------------------------------------------------ 3D ghosts walking the pattern in the view
function ghostOf(ed, part) {
  const def = ed.def(part.type); let m = null;
  try { m = def?.buildMesh?.({ ...part, props: { ...ed.defaultProps(def), ...part.props } }, ed.kit) || null; } catch (e) { m = null; }
  if (!m) m = new THREE.Mesh(new THREE.SphereGeometry(0.45, 16, 12), new THREE.MeshBasicMaterial({ color: 0xff6b6b }));
  const mats = new Map();
  m.traverse((o) => {
    o.raycast = () => {}; o.castShadow = false; o.receiveShadow = false;
    if (o.material) { const conv = (mt) => { if (!mats.has(mt)) { const c = mt.clone(); c.transparent = true; c.opacity = Math.min(c.opacity ?? 1, 0.5); c.depthWrite = false; mats.set(mt, c); } return mats.get(mt); }; o.material = Array.isArray(o.material) ? o.material.map(conv) : conv(o.material); o.renderOrder = 25; }
  });
  const g = new THREE.Group(); g.add(m); g.scale.set(...(part.scale || [1, 1, 1])); g.userData.mats = [...mats.values()]; g.name = 'v7-ai-ghost';
  return g;
}
function disposeGhost(g) { g.parent?.remove(g); for (const m of g.userData.mats || []) m.dispose?.(); g.traverse((o) => { if (o.geometry && !o.geometry.userData?.shared) o.geometry.dispose?.(); }); }

// ------------------------------------------------------------------ route drawing in the view (Patrol / Loop)
function groundPoint(ed) {
  const hp = ed.hitPart(true); if (hp) { const n = hp.hit.face ? hp.hit.face.normal.clone().transformDirection(hp.hit.object.matrixWorld) : new THREE.Vector3(0, 1, 0); if (n.y > 0.35) return hp.hit.point.clone(); }
  return ed.planeHit(ed.layerY);
}
export function startRouteDraw(ed, part, { closed = false, onDone } = {}) {
  ensureV7Styles();
  const home = new THREE.Vector3(...part.pos); const pts = [home.clone()]; let hover = null;
  const lineMat = new THREE.LineBasicMaterial({ color: closed ? 0x9b6bff : 0x16a99c, depthTest: false, transparent: true });
  const grp = new THREE.Group(); grp.name = 'v7-route'; ed.scene3d.overlay.add(grp);
  const nodeGeo = new THREE.SphereGeometry(0.16, 12, 8), nodeMat = new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false });
  const redraw = () => {
    grp.clear();
    const arr = [...pts, ...(hover ? [hover] : []), ...(closed && pts.length > 2 ? [pts[0]] : [])].map((p) => p.clone().setY(p.y + 0.12));
    if (arr.length > 1) { const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(arr), lineMat); l.renderOrder = 40; grp.add(l); }
    for (const p of pts) { const s = new THREE.Mesh(nodeGeo, nodeMat); s.position.copy(p).setY(p.y + 0.12); s.renderOrder = 41; grp.add(s); }
  };
  const bar = h('div', { class: 'v7-lookbar', onpointerdown: (e) => e.stopPropagation() },
    h('span', { html: `Drawing the ${closed ? 'loop' : 'patrol'}: click points on the ground &nbsp;${kbdHtml('Enter')} done &nbsp;${kbdHtml('Backspace')} undo &nbsp;${kbdHtml('Esc')} cancel` }),
    h('button', { onclick: () => finish(true) }, 'Done'));
  ed.ui.root.append(bar);
  let lastClick = 0;
  const finish = (ok) => {
    ed.canvas.removeEventListener('pointerdown', down, true); removeEventListener('pointermove', move, true); removeEventListener('keydown', key, true); ed.canvas.removeEventListener('contextmenu', ctxm, true);
    grp.parent?.remove(grp); nodeGeo.dispose(); nodeMat.dispose(); lineMat.dispose(); bar.remove(); ed.canvas.style.cursor = '';
    if (ok && pts.length >= 2) onDone?.(pts.map((p) => [r2(p.x - home.x), r2(p.y - home.y), r2(p.z - home.z)]));
    else if (ok) ed.ui.toast('A route needs at least one more point', 'info');
    DRAW.active = null;
  };
  const down = (e) => {
    if (e.button === 2) return; // orbit stays available; a right click without drag finishes (contextmenu below)
    if (e.button !== 0) return;
    e.stopImmediatePropagation(); e.preventDefault();
    ed.setMouse(e); const p = groundPoint(ed); if (!p) return;
    const now = performance.now(); if (now - lastClick < 320 && pts.length >= 2) { finish(true); return; } lastClick = now;
    if (ed.snap) { const g = ed.gridSize || 1; p.x = Math.round(p.x / g) * g; p.z = Math.round(p.z / g) * g; }
    if (pts.length && p.distanceTo(pts[pts.length - 1]) < 0.3) return;
    pts.push(p); ed.sound?.('tool'); redraw();
  };
  const move = (e) => { if (e.target !== ed.canvas) return; ed.setMouse(e); const p = groundPoint(ed); if (p && ed.snap) { const g = ed.gridSize || 1; p.x = Math.round(p.x / g) * g; p.z = Math.round(p.z / g) * g; } hover = p; ed.canvas.style.cursor = 'crosshair'; redraw(); };
  const key = (e) => {
    const k = e.code; let used = true;
    if (k === 'Enter' || k === 'NumpadEnter') finish(true); else if (k === 'Escape') finish(false); else if (k === 'Backspace' || k === 'Delete') { if (pts.length > 1) pts.pop(); redraw(); } else used = false;
    if (used) { e.preventDefault(); e.stopImmediatePropagation(); }
  };
  const ctxm = (e) => { if (ed.cam.drag?.moved > 4) return; if (pts.length >= 2) { e.preventDefault(); setTimeout(() => finish(true), 0); } };
  ed.canvas.addEventListener('pointerdown', down, true); addEventListener('pointermove', move, true); addEventListener('keydown', key, true); ed.canvas.addEventListener('contextmenu', ctxm, true);
  redraw(); DRAW.active = { finish };
  return DRAW.active;
}
const DRAW = { active: null };

// ------------------------------------------------------------------ panel
let aiClip = null;
const rowEl = (label, tip, ...ctl) => h('div', { class: 'tb-row' }, h('label', tip ? { 'data-tip': label, 'data-sub': tip } : {}, label), h('div', { class: 'tb-ctl' }, ...ctl));
const secEl = (title, ...kids) => h('div', { class: 'tb-sec' }, h('div', { class: 'tb-sec-title' }, title), ...kids);
const fmt = (v, step) => { const d = step >= 1 ? 0 : step >= 0.1 ? 1 : 2; return (+(+v).toFixed(d)).toString(); };

class BehaviourView {
  constructor(el, ed) {
    this.el = el; this.ed = ed; this.sig = ''; this.rev = 0; this.seenRev = -1; this.t = 0; this.playing = true; this.cards = []; this.ghosts = []; this.items = []; this.visible = false;
    const bump = () => { this.rev++; }; for (const ev of ['changed', 'added', 'removed', 'reset']) ed.store.on(ev, bump);
  }
  // ---- data
  enemies() { return selectedEnemies(this.ed); }
  aiEdit(fn, label, live = false) {
    const ed = this.ed, ids = new Set(this.enemies().map((p) => p.id)); if (!ids.size) return;
    let i = 0; const f = (p) => { if (!ids.has(p.id)) return {}; const ai = tidyAI(fn(p, i++, p.props?.$ai && typeof p.props.$ai === 'object' ? { ...p.props.$ai } : {})); return { props: { $ai: ai } }; };
    if (live) { if (!this.liveOn) { ed.beginEdit(); this.liveOn = true; } ed.liveEdit(f); }
    else { if (this.liveOn) { this.liveOn = false; ed.commitEdit(label); } else ed.editSelected(f, label); }
  }
  commitLive(label) { if (this.liveOn) { this.liveOn = false; this.ed.commitEdit(label); } }
  setKey(k, v, label, live) { this.aiEdit((p, i, ai) => { if (!ai.mode) ai.mode = 'native'; if (v === undefined || v === '') delete ai[k]; else ai[k] = v; return ai; }, label, live); }
  // ---- render
  render() {
    const ed = this.ed; ensureV7Styles(); this.disposeGhosts(); this.cards = [];
    const parts = ed.selectedParts(); const enemies = this.enemies();
    const forms = parts.filter((p) => p.type === 'formation'), terrs = parts.filter((p) => p.type === 'territory');
    this.mode = enemies.length ? 'enemy' : forms.length === 1 ? 'formation' : terrs.length === 1 ? 'territory' : 'empty';
    const body = this.mode === 'enemy' ? this.enemyUI(enemies, terrs) : this.mode === 'formation' ? this.formationUI(forms[0]) : this.mode === 'territory' ? this.territoryUI(terrs[0]) : this.emptyUI();
    this.el.replaceChildren(body); this.buildPreviewItems(); this.makeGhosts();
  }
  emptyUI() {
    const ed = this.ed, list = ed.store.parts.filter((p) => isEnemyPart(ed, p));
    const counts = new Map(); for (const p of list) { const m = normalizeAI(p.props?.$ai).mode; counts.set(m, (counts.get(m) || 0) + 1); }
    return h('div', {},
      h('div', { class: 'v7-empty' }, h('div', { class: 'v7-ico', html: icon('enemies', 24) }), h('b', {}, 'Select an enemy'), h('div', { class: 'v7-p' }, 'Then pick how it moves: pace a ledge, patrol a route, circle a platform. Box-select several to set them all at once.')),
      list.length ? secEl('In this level',
        h('div', { class: 'v7-list' }, AI_CARDS.filter((c) => counts.get(c.mode)).map((c) => h('button', { class: 'v7-li', style: { '--kc': CARD_COLOR[c.mode] }, onclick: () => { const ids = list.filter((p) => normalizeAI(p.props?.$ai).mode === c.mode).map((p) => p.id); ed.setTool('select'); ed.setSelection(ids); ed.focusSelection(); } },
          h('i', { html: icon('enemies', 12) }), c.label, h('small', {}, counts.get(c.mode) + (counts.get(c.mode) === 1 ? ' enemy' : ' enemies')))))) : null);
  }
  header(title, sub, color, ic = 'enemies') { return h('div', { class: 'v7-head', style: { '--kc': color } }, h('div', { class: 'v7-ico', html: icon(ic, 20) }), h('div', {}, h('b', {}, title), h('small', {}, sub))); }
  enemyUI(enemies, terrs) {
    const ed = this.ed, first = enemies[0], specs = enemies.map((p) => normalizeAI(p.props?.$ai));
    const modes = new Set(specs.map((s) => s.mode)), mode = modes.size === 1 ? specs[0].mode : null, s = specs[0];
    const label = enemies.length > 1 ? `${enemies.length} enemies` : ed.def(first.type)?.label || 'Enemy';
    const card = AI_CARDS.find((c) => c.mode === mode);
    const wrap = h('div', {}, this.header(label, mode ? card.tip : 'Mixed behaviours: pick one for all', CARD_COLOR[mode] || '#8f97b8'));
    // cards
    const grid = h('div', { class: 'v7-cards' });
    for (const c of AI_CARDS) {
      const cv = h('canvas', { width: 168, height: 92 });
      const b = h('button', { class: 'v7-card' + (mode === c.mode ? ' on' : modes.has(c.mode) ? ' mixed' : ''), 'data-ai': c.mode, style: { '--kc': CARD_COLOR[c.mode] }, 'data-tip': c.label, 'data-sub': c.tip, onclick: () => this.pickMode(c.mode) }, cv, c.label);
      grid.append(b); this.cards.push({ cv, mode: c.mode, color: CARD_COLOR[c.mode] });
    }
    wrap.append(grid);
    // preview
    this.pv = h('canvas', { width: PV.W, height: PV.H, style: { height: PV.H + 'px' } });
    const clock = isClockwork(s) && modes.size === 1;
    this.pvBadge = h('div', { class: 'v7-pv-badge' + (clock ? '' : ' tb-hidden') }, 'Same every time');
    this.pvCap = h('div', { class: 'v7-pv-cap' }, 'Preview');
    wrap.append(h('div', { class: 'tb-sec' }, h('div', { class: 'v7-preview' }, this.pv, this.pvCap, this.pvBadge), this.scrubUI()));
    // knobs
    if (mode) wrap.append(...this.knobs(mode, enemies, s));
    wrap.append(...this.sharedRows(enemies, specs, mode, terrs));
    return wrap;
  }
  scrubUI() {
    this.playBtn = h('button', { class: 'tb-iconbtn', 'data-tip': 'Play / pause the preview', html: playIco(this.playing), onclick: () => { this.playing = !this.playing; this.playBtn.innerHTML = playIco(this.playing); } });
    if (!this.playing) this.playBtn.innerHTML = playIco(false);
    this.scrub = h('input', { class: 'tb-range', type: 'range', min: 0, max: 1000, step: 1, value: 0, 'data-tip': 'Scrub through one cycle' });
    this.scrub.addEventListener('input', () => { this.playing = false; this.playBtn.innerHTML = playIco(false); this.t = (+this.scrub.value / 1000) * (this.cycleLen || 1); });
    this.tLabel = h('span', {}, '0.0 s');
    return h('div', { class: 'v7-scrub' }, this.playBtn, this.scrub, this.tLabel, h('button', { class: 'tb-iconbtn', 'data-tip': 'Back to the start', html: icon('restart', 15), onclick: () => { this.t = 0; } }));
  }
  num(label, tip, key, v, { min, max, step = 0.1, hard, live = true, unit = '' } = {}) {
    const rng = h('input', { class: 'tb-range', type: 'range', min, max, step, value: clamp(v, min, max) });
    const box = h('input', { class: 'tb-num', type: 'number', step, value: fmt(v, step) });
    const pct = (x) => ((clamp(x, min, max) - min) / (max - min || 1)) * 100 + '%'; rng.style.setProperty('--p', pct(v));
    rng.addEventListener('input', () => { const x = +rng.value; box.value = fmt(x, step); rng.style.setProperty('--p', pct(x)); if (live) this.setKey(key, x, label, true); });
    rng.addEventListener('change', () => { if (live) this.commitLive(label); else this.setKey(key, +rng.value, label); });
    box.addEventListener('change', () => { let x = parseFloat(box.value); if (isNaN(x)) return; x = clamp(x, hard?.[0] ?? min, hard?.[1] ?? max); this.setKey(key, x, label); });
    rng.dataset.k = key; return rowEl(label + (unit ? ` (${unit})` : ''), tip, rng, box);
  }
  seg(label, tip, opts, v, on) { return rowEl(label, tip, h('div', { class: 'v7-seg' }, opts.map(([val, txt, t]) => h('button', { class: v === val ? 'on' : '', 'data-tip': t || txt, onclick: () => on(val) }, txt)))); }
  knobs(mode, enemies, s) {
    const out = []; const N = (...a) => out.push(this.num(...a));
    if (mode === 'native') N('Leash', 'How far it may stray from where you placed it (0 = no leash)', 'leash', s.leash, { min: 0, max: 30, step: 0.5, hard: [0, 200], unit: 'm' });
    if (mode === 'pace') {
      N('Each way', 'How far it walks each way from its spot', 'range', s.range, { min: 0.5, max: 20, step: 0.5, hard: [0.25, 200], unit: 'm' });
      N('Speed', 'Walking speed', 'speed', s.speed, { min: 0.2, max: 10, step: 0.1, hard: [0.1, 40], unit: 'm/s' });
      N('Pause', 'Seconds it waits at each end', 'pause', s.pause, { min: 0, max: 5, step: 0.1, hard: [0, 60], unit: 's' });
      out.push(this.seg('At ledges', 'Turn back at ledges and walls (in play), or walk the full distance', [['turn', 'Turn back'], ['ignore', 'Keep going']], s.ledge, (v) => this.setKey('ledge', v, 'Ledges')));
    }
    if (mode === 'path' || mode === 'loop') {
      N('Speed', 'Walking speed', 'speed', s.speed, { min: 0.2, max: 10, step: 0.1, hard: [0.1, 40], unit: 'm/s' });
      N('Wait', 'Seconds it waits at each corner', 'pause', s.pause, { min: 0, max: 5, step: 0.1, hard: [0, 60], unit: 's' });
      if (mode === 'path') out.push(this.seg('At the end', 'Walk back the same way, or go round to the start', [['pingpong', 'There and back'], ['loop', 'Round again']], s.repeat === 'loop' ? 'loop' : 'pingpong', (v) => this.aiEdit((p, i, ai) => { ai.repeat = v; ai.closed = v === 'loop'; return ai; }, 'Route ends')));
      const tracks = this.ed.store.parts.filter((p) => p.type === 'path_track' && p.props?.name).map((p) => p.props.name);
      const sel = h('select', { class: 'tb-select', onchange: (e) => this.aiEdit((p, i, ai) => { const v = e.target.value; if (v) { ai.track = v; delete ai.pts; } else delete ai.track; return ai; }, 'Follow a track') },
        h('option', { value: '', selected: !s.track }, enemies.length > 1 || s.pts ? 'Its own route' : mode === 'loop' ? '4 m square' : '4 m line'), tracks.map((n) => h('option', { value: n, selected: s.track === n }, 'Track: ' + n)));
      out.push(rowEl('Route', 'Its own route, or follow a named Path Track', sel));
      out.push(h('div', { class: 'v7-btns' },
        h('button', { class: 'tb-act' + (enemies.length > 1 ? ' tb-hidden' : ''), onclick: () => this.drawRoute(mode), html: icon('pathBrush', 16) + 'Draw route' }),
        h('button', { class: 'tb-act' + (enemies.length > 1 ? ' tb-hidden' : ''), onclick: () => this.aiEdit((p, i, ai) => { delete ai.pts; delete ai.track; delete ai.origin; return ai; }, 'Reset route'), html: icon('restart', 16) + 'Reset' })));
    }
    if (mode === 'circle') {
      N('Radius', 'Size of the circle', 'radius', s.radius, { min: 0.5, max: 20, step: 0.25, hard: [0.25, 200], unit: 'm' });
      N('Lap time', 'Seconds for one full circle', 'period', s.period, { min: 1, max: 30, step: 0.5, hard: [0.2, 600], unit: 's' });
      out.push(this.seg('Turns', 'Which way round it walks', [[1, 'Left'], [-1, 'Right']], s.dir, (v) => this.setKey('dir', v, 'Direction')));
    }
    if (mode === 'sentry') {
      N('Sweep', 'How wide it looks around (360 = spins)', 'arc', s.arc, { min: 0, max: 360, step: 5, unit: '°' });
      N('Turn time', 'Seconds for one look left and right', 'period', s.period, { min: 0.5, max: 12, step: 0.25, hard: [0.2, 120], unit: 's' });
      N('Hold', 'Seconds it holds at each side', 'pause', s.pause || 0.5, { min: 0, max: 4, step: 0.1, unit: 's' });
      N('Sight', 'How far it can see', 'sight', s.sight, { min: 1, max: 30, step: 0.5, hard: [0, 120], unit: 'm' });
    }
    if (mode === 'timed') {
      N('Every', 'Seconds between actions', 'period', s.period, { min: 0.5, max: 10, step: 0.25, hard: [0.2, 120], unit: 's' });
      out.push(rowEl('Does', 'What it does on the beat', h('select', { class: 'tb-select', onchange: (e) => this.setKey('act', e.target.value, 'Action') }, TIMED_ACTS.map((a) => h('option', { value: a, selected: s.act === a }, { hop: 'Hop', lunge: 'Lunge forward', spin: 'Spin', shoot: 'Shoot', native: 'Its own move' }[a] || a)))));
      N('Warning', 'Seconds of wind-up before it acts (a fair tell)', 'warn', s.warn, { min: 0, max: 1.5, step: 0.05, unit: 's' });
    }
    if (mode === 'hop') {
      N('Hop length', 'Metres per hop', 'dist', s.dist, { min: 0.5, max: 8, step: 0.25, hard: [0.25, 40], unit: 'm' });
      N('Height', 'How high each hop goes', 'height', s.height, { min: 0, max: 5, step: 0.1, unit: 'm' });
      N('Hops', 'Hops each way before turning back', 'hops', s.hops, { min: 1, max: 12, step: 1 });
      N('Hop time', 'Seconds per hop (rest + air)', 'period', s.period, { min: 0.4, max: 4, step: 0.05, hard: [0.2, 30], unit: 's' });
    }
    if (mode === 'guard') {
      N('Alert ring', 'How close you can get before it chases', 'radius', s.radius, { min: 1, max: 20, step: 0.5, hard: [0.25, 200], unit: 'm' });
      N('Speed', 'Chase and return speed', 'speed', s.speed, { min: 0.5, max: 10, step: 0.1, unit: 'm/s' });
    }
    return out;
  }
  sharedRows(enemies, specs, mode, terrs) {
    const ed = this.ed, s = specs[0], same = (k) => specs.every((x) => JSON.stringify(x[k]) === JSON.stringify(s[k]));
    const out = [];
    const sec = secEl('How it acts');
    sec.append(this.seg('Notices you', 'Never: a pure obstacle. Inside: only chases inside its territory. As designed: chases like normal', [['never', 'Never'], ['inZone', 'In its camp'], ['native', 'As designed']], same('aggro') ? s.aggro : null, (v) => this.setKey('aggro', v, 'Notices the hero')));
    if (mode !== 'native') sec.append(this.seg('Faces', 'Where it looks while it moves', [['travel', 'Its way'], ['fixed', 'Fixed'], ['player', 'The hero']], same('facing') ? s.facing : null, (v) => this.setKey('facing', v, 'Faces')));
    if (mode && CLOCKWORK_MODES.includes(mode)) {
      sec.append(this.num('Start offset', 'Where in its cycle it starts (0 to 1): offsets neighbours so they do not move in lockstep', 'phase', same('phase') ? s.phase : 0, { min: 0, max: 1, step: 0.01 }));
      if (enemies.length > 1) {
        const st = h('input', { class: 'tb-range', type: 'range', min: 0, max: 1, step: 0.01, value: 0 }); const lab = h('input', { class: 'tb-num', type: 'number', step: 0.05, value: 0 });
        const apply = (v, live) => this.aiEdit((p, i, ai) => { ai.phase = r2(((i * v) % 1 + 1) % 1); return ai; }, 'Stagger', live);
        st.addEventListener('input', () => { lab.value = (+st.value).toFixed(2); st.style.setProperty('--p', +st.value * 100 + '%'); apply(+st.value, true); });
        st.addEventListener('change', () => this.commitLive('Stagger'));
        lab.addEventListener('change', () => apply(clamp(+lab.value || 0, 0, 1), false));
        st.style.setProperty('--p', '0%');
        sec.append(rowEl('Stagger', 'Spreads the selected enemies through the cycle (0.25 = each a quarter cycle after the last)', st, lab));
      }
      sec.append(this.num('Start delay', 'Seconds before it starts moving', 'delay', same('delay') ? s.delay : 0, { min: 0, max: 10, step: 0.1, hard: [0, 600], unit: 's' }));
      sec.append(this.syncRow(enemies, mode));
      sec.append(rowEl('Music beat', 'Lock the cycle to the level music: one cycle every N beats', h('button', { class: 'tb-toggle' + (s.sync === 'beat' ? ' on' : ''), onclick: () => this.aiEdit((p, i, ai) => { if (ai.sync === 'beat') delete ai.sync; else { ai.sync = 'beat'; ai.beats = ai.beats || 4; } return ai; }, 'Keep to the beat') }),
        s.sync === 'beat' ? h('input', { class: 'tb-num', type: 'number', min: 0.25, step: 0.25, value: s.beats, 'data-tip': 'Beats per cycle', onchange: (e) => this.setKey('beats', clamp(+e.target.value || 4, 0.25, 64), 'Beats') }) : null));
    }
    out.push(sec);
    // territory
    const tsec = secEl('Where it may go');
    const names = ed.store.parts.filter((p) => p.type === 'territory').map((p) => String(p.props?.name || 'camp'));
    const zone = same('zone') ? (typeof s.zone === 'string' ? s.zone : '') : null;
    const sel = h('select', { class: 'tb-select', onchange: (e) => this.setKey('zone', e.target.value || undefined, 'Territory') },
      zone === null ? h('option', { selected: true, disabled: true }, '— mixed —') : null,
      h('option', { value: '', selected: zone === '' }, names.length ? 'Any camp it stands in' : 'No territory'), [...new Set(names)].map((n) => h('option', { value: n, selected: zone === n }, n)));
    tsec.append(rowEl('Territory', 'A named Territory volume it may not leave (it walks back at the edge)', sel));
    if (terrs.length === 1) tsec.append(h('div', { class: 'v7-btns' }, h('button', { class: 'tb-act wide primary', onclick: () => this.setKey('zone', terrs[0].props?.name || 'camp', 'Assign to territory'), html: icon('flag', 16) + 'Assign to ' + esc(terrs[0].props?.name || 'camp') })));
    tsec.append(h('div', { class: 'v7-btns' },
      h('button', { class: 'tb-act', 'data-tip': 'Fence in', 'data-sub': 'Adds a territory fitted to the ground they stand on', onclick: () => fenceIn(ed, this.enemies()), html: icon('flag', 16) + 'Fence in' }),
      h('button', { class: 'tb-act', 'data-tip': 'Make a parade', 'data-sub': enemies.length === 1 ? 'Copies walk this route evenly spaced' : 'Select one enemy for a parade', disabled: enemies.length !== 1, onclick: () => makeParade(ed, this.enemies()[0], 4), html: icon('duplicate', 16) + 'Make a parade' })));
    out.push(tsec);
    // copy / paste
    out.push(h('div', { class: 'v7-btns' },
      h('button', { class: 'tb-act', onclick: () => { aiClip = structuredClone(enemies[0].props?.$ai || null); ed.ui.toast('Behaviour copied', 'good', 1100); this.render(); }, html: icon('copy', 16) + 'Copy' }),
      h('button', { class: 'tb-act', disabled: aiClip === null && !aiClip, onclick: () => this.aiEdit(() => (aiClip ? structuredClone(aiClip) : undefined), 'Paste behaviour'), html: icon('paste', 16) + 'Paste' })));
    return out;
  }
  syncRow(enemies, mode) {
    const ed = this.ed; const movers = ed.store.parts.filter((p) => !isEnemyPart(ed, p) && moverCycle(p) > 0);
    const lab = (p) => (p.props?.name || ed.def(p.type)?.label || p.type) + ' · ' + fmt(moverCycle(p), 0.1) + ' s';
    const sel = h('select', { class: 'tb-select', disabled: !movers.length, onchange: (e) => {
      const p = movers[+e.target.value]; if (!p) return; const T = moverCycle(p);
      this.aiEdit((q, i, ai) => syncAIToCycle({ ...q, props: { ...q.props, $ai: ai } }, T), 'Keep time with ' + (p.props?.name || ed.def(p.type)?.label || 'mover'));
      ed.ui.toast('Now in step with ' + (p.props?.name || ed.def(p.type)?.label || 'it') + ': ' + fmt(T, 0.1) + ' s a cycle', 'good', 1800); } },
      h('option', { value: '', selected: true }, movers.length ? 'Pick a moving part…' : 'No moving parts yet'), movers.map((p, i) => h('option', { value: i }, lab(p))));
    return rowEl('In step with', 'Match its cycle to a moving platform\'s lap time', sel);
  }
  formationUI(f) {
    const ed = this.ed, pp = f.props || {}, def = ed.def(pp.enemy || 'enemy_walker');
    const wrap = h('div', {}, this.header('Parade', `${pp.count ?? 4} × ${def?.label || 'enemy'}, evenly spaced`, '#e09a00', 'duplicate'));
    this.pv = h('canvas', { width: PV.W, height: PV.H, style: { height: PV.H + 'px' } }); this.pvBadge = h('div', { class: 'v7-pv-badge' }, 'Same every time'); this.pvCap = h('div', { class: 'v7-pv-cap' }, 'Preview');
    wrap.append(h('div', { class: 'tb-sec' }, h('div', { class: 'v7-preview' }, this.pv, this.pvCap, this.pvBadge), this.scrubUI()));
    const setP = (k, v, label, live) => { const fn = (p) => (p.id === f.id ? { props: { [k]: v } } : {}); if (live) { if (!this.liveOn) { ed.beginEdit(); this.liveOn = true; } ed.liveEdit(fn); } else if (this.liveOn) { this.liveOn = false; ed.commitEdit(label); } else ed.editSelected(fn, label); };
    const numRow = (label, tip, k, v, min, max, step) => { const rng = h('input', { class: 'tb-range', type: 'range', min, max, step, value: v }); const box = h('input', { class: 'tb-num', type: 'number', step, value: v }); const pc = (x) => ((x - min) / (max - min)) * 100 + '%'; rng.style.setProperty('--p', pc(v)); rng.addEventListener('input', () => { box.value = rng.value; rng.style.setProperty('--p', pc(+rng.value)); setP(k, +rng.value, label, true); }); rng.addEventListener('change', () => { if (this.liveOn) { this.liveOn = false; ed.commitEdit(label); } }); box.addEventListener('change', () => setP(k, clamp(+box.value || min, min, max), label)); return rowEl(label, tip, rng, box); };
    const sec = secEl('Marchers');
    sec.append(numRow('How many', 'Number of enemies, evenly spaced', 'count', num(pp.count, 4), 1, 24, 1));
    sec.append(numRow('Speed (m/s)', 'Marching speed', 'speed', num(pp.speed, 2), 0.2, 10, 0.1));
    sec.append(this.seg('Notices you', 'Never: a pure obstacle. In its camp / As designed: breaks ranks to chase, then rejoins in step', [['never', 'Never'], ['inZone', 'In its camp'], ['native', 'As designed']], pp.aggro || 'never', (v) => setP('aggro', v, 'Notices the hero')));
    sec.append(this.seg('Faces', 'Where the marchers look', [['travel', 'Their way'], ['fixed', 'Fixed'], ['player', 'The hero']], pp.facing || 'travel', (v) => setP('facing', v, 'Faces')));
    wrap.append(sec, h('p', { class: 'v7-p' }, 'Route, size and the enemy type are in the Part tab.'));
    return wrap;
  }
  territoryUI(t) {
    const ed = this.ed, def = ed.def('territory'), pp = t.props || {}, nm = String(pp.name || 'camp');
    const members = ed.store.parts.filter((e) => isEnemyPart(ed, e) && (e.props?.$ai?.zone === nm || (!e.props?.$ai?.zone && pp.autoAssign !== false && volumeContains(t, def, { x: e.pos[0], y: e.pos[1], z: e.pos[2] }))));
    const wrap = h('div', {}, this.header(nm, members.length === 1 ? '1 enemy lives here' : members.length + ' enemies live here', '#ef4b4b', 'flag'));
    const setP = (k, v, label) => ed.editSelected((p) => (p.id === t.id ? { props: { [k]: v } } : {}), label);
    const sec = secEl('Rules of the camp');
    sec.append(this.seg('At the edge', 'Turn back: turn round inside. Walk home: give up and walk all the way home. Stuck: cannot leave even when knocked', [['turn', 'Turn back'], ['home', 'Walk home'], ['stuck', 'Stuck']], pp.onExit || 'turn', (v) => setP('onExit', v, 'At the edge')));
    sec.append(this.seg('They chase', 'Inside: only while you are inside. Never: pure obstacles. Always: anywhere (still turning back at the edge)', [['inside', 'Inside'], ['never', 'Never'], ['always', 'Always']], pp.aggro || 'inside', (v) => setP('aggro', v, 'They chase')));
    sec.append(rowEl('Claim enemies', 'Enemies placed inside belong to it automatically', h('button', { class: 'tb-toggle' + (pp.autoAssign !== false ? ' on' : ''), onclick: () => setP('autoAssign', pp.autoAssign === false, 'Claim enemies inside') })));
    wrap.append(sec);
    if (members.length) wrap.append(secEl('Who lives here', h('div', { class: 'v7-list' }, members.slice(0, 30).map((e) => h('button', { class: 'v7-li', style: { '--kc': CARD_COLOR[normalizeAI(e.props?.$ai).mode] }, onclick: () => { ed.setSelection([e.id]); ed.focusSelection(); } }, h('i', { html: icon('enemies', 12) }), ed.def(e.type)?.label || e.type, h('small', {}, AI_CARDS.find((c) => c.mode === normalizeAI(e.props?.$ai).mode)?.label || ''))))));
    else wrap.append(h('p', { class: 'v7-p' }, 'Nobody yet: place enemies inside it, or select enemies and pick this camp in their Behaviour tab.'));
    return wrap;
  }
  drawRoute(mode) {
    const ed = this.ed, part = this.enemies()[0]; if (!part) return;
    startRouteDraw(ed, part, { closed: mode === 'loop', onDone: (pts) => { this.aiEdit((p, i, ai) => { ai.mode = mode; ai.pts = pts; delete ai.track; delete ai.origin; if (mode === 'loop') ai.closed = true; return ai; }, 'Draw route'); ed.ui.toast('Route set: ' + pts.length + ' points', 'good', 1300); } });
  }
  pickMode(mode) {
    const ed = this.ed, enemies = this.enemies(); if (!enemies.length) return;
    this.aiEdit((p) => presetAI(mode, p), (AI_CARDS.find((c) => c.mode === mode)?.label || mode) + (enemies.length > 1 ? ` (${enemies.length})` : ''));
    ed.sound?.('tool'); this.t = 0; this.playing = true;
    if (mode === 'path' && enemies.length === 1) setTimeout(() => this.drawRoute('path'), 60); // "opens path drawing"
  }
  // ---- preview
  buildPreviewItems() {
    const ed = this.ed; this.items = []; this.cycleLen = 0; this.zoneOutline = null;
    const zoneOf = (name, home) => {
      const tps = ed.store.parts.filter((p) => p.type === 'territory'); const def = ed.def('territory'); if (!def) return null;
      const t = name ? tps.find((p) => p.props?.name === name) : tps.find((p) => p.props?.autoAssign !== false && volumeContains(p, def, home)); if (!t) return null;
      const hx = def.size[0] * t.scale[0] / 2, hz = def.size[2] * t.scale[2] / 2, yaw = partYawRad(t), c = Math.cos(yaw), s = Math.sin(yaw); const pts = [];
      const round = t.props?.shape === 'cyl'; const loc = round ? Array.from({ length: 40 }, (_, i) => [Math.cos(i / 40 * TAU) * hx, Math.sin(i / 40 * TAU) * hz]) : [[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]];
      for (const [x, z] of loc) pts.push({ x: t.pos[0] + x * c + z * s, z: t.pos[2] - x * s + z * c });
      return { pts, name: t.props?.name || 'camp' };
    };
    if (this.mode === 'enemy') {
      const list = this.enemies().slice(0, 12);
      list.forEach((p, i) => {
        let pb; try { pb = previewBehavior(p); } catch (e) { return; }
        const s = pb.s, it = { part: p, pb, main: i === 0, color: CARD_COLOR[s.mode] || '#8f97b8', home: { x: pb.home.x, z: pb.home.z }, ribbon: [], ticks: [] };
        if (CLOCKWORK_MODES.includes(s.mode)) {
          const C = pb.cycle, o = {}; for (let k = 0; k <= 96; k++) { pb.b.evalPose(s.phase * C + (k / 96) * C, o); it.ribbon.push({ x: o.x, z: o.z }); }
          if (i === 0) { for (let k = 1; k <= Math.min(80, Math.floor(C)); k++) { pb.b.evalPose(s.phase * C + k, o); it.ticks.push({ x: o.x, z: o.z }); } }
          this.cycleLen = Math.max(this.cycleLen, C);
        }
        if (s.mode === 'sentry') it.cone = Math.max(2, s.sight);
        if (s.mode === 'guard') it.ring = { x: pb.home.x, z: pb.home.z, r: s.radius };
        if (s.mode === 'native' && s.leash > 0) it.ring = { x: pb.home.x, z: pb.home.z, r: s.leash };
        this.items.push(it);
        if (i === 0) this.zoneOutline = zoneOf(typeof s.zone === 'string' ? s.zone : '', { x: p.pos[0], y: p.pos[1], z: p.pos[2] });
      });
      if (!this.cycleLen) this.cycleLen = 4;
      const m = this.items[0]?.pb?.s; if (this.pvCap && m) this.pvCap.textContent = CLOCKWORK_MODES.includes(m.mode) ? `${fmt(this.items[0].pb.cycle, 0.1)} s a cycle` : m.mode === 'guard' ? 'Holds its post' : 'Moves its own way';
    } else if (this.mode === 'formation') {
      const f = ed.selectedParts().find((p) => p.type === 'formation'); const pp = f.props || {};
      const r = routeLocalPts(pp.shape === 'track' ? { ...pp, shape: 'line' } : pp); const yaw = partYawRad(f), c = Math.cos(yaw), s = Math.sin(yaw);
      let path; if (pp.shape === 'track' && pp.track) { const tp = ed.store.parts.find((p) => p.type === 'path_track' && p.props?.name === pp.track); if (tp) { try { const sp = tp.props.$path; const P = (sp?.pts || []).map((q) => [tp.pos[0] + q[0], tp.pos[1] + q[1], tp.pos[2] + q[2]]); if (P.length > 1) path = makePath({ pts: P, closed: !!(tp.props.closed ?? sp.closed) }); } catch (e) {} } }
      if (!path) path = makePath({ pts: r.pts.map(([x, y, z]) => [f.pos[0] + x * c + z * s, f.pos[1] + y, f.pos[2] - x * s + z * c]), closed: r.closed });
      const n = clamp(Math.round(num(pp.count, 4)), 1, 24), loop = path.closed || pp.repeat === 'loop', L = path.length, sp = Math.max(0.2, num(pp.speed, 2));
      const ribbon = path.sample ? path.sample(Math.max(0.2, L / 96)).map((q) => ({ x: q.x ?? q[0], z: q.z ?? q[2] })) : [];
      this.formation = { path, n, loop, L, sp, type: pp.enemy || 'enemy_walker' };
      for (let i = 0; i < n; i++) this.items.push({ main: i === 0, color: '#e09a00', home: { x: f.pos[0], z: f.pos[2] }, ribbon: i === 0 ? ribbon : [], slot: i });
      this.cycleLen = loop ? L / sp : (2 * L) / sp;
      if (this.pvCap) this.pvCap.textContent = `${fmt(this.cycleLen, 0.1)} s a lap`;
    }
  }
  poseAt(it, T) {
    if (it.pb) {
      const s = it.pb.s; if (!CLOCKWORK_MODES.includes(s.mode)) { const o = { x: it.home.x, z: it.home.z, y: it.pb.home.y, yaw: it.pb.yaw }; if (s.mode === 'native') { o.x += Math.sin(T * 0.9) * Math.min(1.5, (s.leash || 3) * 0.4); o.z += Math.sin(T * 1.3) * Math.min(1.2, (s.leash || 3) * 0.3); o.yaw = Math.atan2(Math.cos(T * 0.9), Math.cos(T * 1.3)); } return o; }
      return it.pb.b.evalPose(s.phase * it.pb.cycle + T, it._o || (it._o = {}));
    }
    const F = this.formation; if (!F) return null;
    const u = (it.slot / F.n) * (F.loop ? F.L : 2 * F.L) + T * F.sp; const m = F.loop ? ((u % F.L) + F.L) % F.L : (() => { const q = ((u % (2 * F.L)) + 2 * F.L) % (2 * F.L); return q <= F.L ? q : 2 * F.L - q; })();
    const p = F.path.at(m, {}), tg = F.path.tangentAt(m, {}); const back = !F.loop && (((u % (2 * F.L)) + 2 * F.L) % (2 * F.L)) > F.L;
    return { x: p.x, y: p.y, z: p.z, yaw: Math.atan2(tg.x * (back ? -1 : 1), tg.z * (back ? -1 : 1)) };
  }
  makeGhosts() {
    const ed = this.ed; if (!this.visible) return;
    if (this.mode === 'enemy') for (const it of this.items) { if (!it.pb || it.pb.s.mode === 'native') continue; const g = ghostOf(ed, it.part); ed.scene3d.overlay.add(g); it.ghost = g; this.ghosts.push(g); }
    if (this.mode === 'formation' && this.formation) { const def = ed.def(this.formation.type); const fake = { type: this.formation.type, pos: [0, 0, 0], rot: 0, yaw: 0, scale: [1, 1, 1], props: ed.defaultProps(def) }; for (const it of this.items) { const g = ghostOf(ed, fake); ed.scene3d.overlay.add(g); it.ghost = g; this.ghosts.push(g); } }
  }
  disposeGhosts() { for (const g of this.ghosts) disposeGhost(g); this.ghosts = []; for (const it of this.items || []) it.ghost = null; }
  tick(dt) {
    const ed = this.ed;
    const sig = [...ed.selection].join(',');
    if (sig !== this.sig) { this.sig = sig; this.seenRev = this.rev; this.render(); }
    else if (this.rev !== this.seenRev) {
      this.seenRev = this.rev;
      const ae = document.activeElement, typing = this.el.contains(ae) && ae.tagName === 'INPUT' && ae.type !== 'range';
      if (this.liveOn || typing) { this.buildPreviewItems(); this.disposeGhosts(); this.makeGhosts(); } else this.render();
    }
    // animate
    this.clockT = (this.clockT || 0) + dt;
    for (const c of this.cards) { const cx = c.cv.getContext('2d'); if (cx) drawCard(cx, c.mode, this.clockT, c.color); }
    if (this.playing) this.t += dt;
    const C = this.cycleLen || 1; if (this.t > C * 50) this.t %= C;
    if (this.scrub && this.playing) this.scrub.value = String(Math.round(((this.t % C) / C) * 1000));
    if (this.tLabel) this.tLabel.textContent = fmt(this.t % C, 0.1) + ' s';
    for (const it of this.items) {
      it.pose = this.poseAt(it, this.t);
      if (it.ghost && it.pose) { it.ghost.visible = true; it.ghost.position.set(it.pose.x, it.pose.y ?? 0, it.pose.z); it.ghost.rotation.set(0, it.pose.yaw ?? 0, 0); const sp = it.pose.spin || 0; if (it.ghost.children[0]) it.ghost.children[0].rotation.y = sp; }
    }
    if (this.pv && this.pv.isConnected) previewFrame(this.pv, this.items, this.t, { zone: this.zoneOutline });
    volumeLabels(ed).tick(dt);
  }
  show() { this.visible = true; this.sig = '§'; volumeLabels(this.ed).want('behaviour', true); }
  hide() { this.visible = false; this.disposeGhosts(); this.commitLive('Behaviour'); DRAW.active?.finish(false); volumeLabels(this.ed).want('behaviour', false); }
}

const VIEWS = new WeakMap();
function viewFor(el, ed) { let v = VIEWS.get(el); if (!v) { v = new BehaviourView(el, ed); VIEWS.set(el, v); } return v; }
let PANEL_EL = null;
registerPanel({
  id: 'behaviour', title: 'Behaviour', icon: 'enemies', dock: 'right', order: 30,
  tip: 'How the selected enemies move: pace, patrol, loop, circle, sentry, timed, hop, guard',
  keywords: 'enemy ai patrol pace loop circle sentry hop guard parade territory obstacle clockwork',
  when: (ed) => ed.selectedParts().some((p) => isEnemyPart(ed, p) || p.type === 'formation' || p.type === 'territory'),
  build(el, ed) { PANEL_EL = el; ensureV7Styles(); viewFor(el, ed); },
  onShow(el, ed) { viewFor(el, ed).show(); },
  onHide(el, ed) { viewFor(el, ed).hide(); },
  update(dt, el, ed) { viewFor(el, ed).tick(dt); },
});
hooks.openBehaviour = (ed) => { try { ed.ui.openPanel('behaviour'); } catch (e) {} };
registerCommand({ id: 'behaviour.open', label: 'Behaviour of the selected enemies', group: 'Panels', icon: 'enemies', tip: 'Pick how they move: pace, patrol, loop, circle…', keywords: 'ai enemy pattern',
  enabled: (ed) => selectedEnemies(ed).length > 0, run: (ed) => hooks.openBehaviour(ed) });
export { PANEL_EL as _panelEl };
