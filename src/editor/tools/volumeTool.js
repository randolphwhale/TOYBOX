// v3 Wave 2 stream V2-07 (Volumes, behaviour and camera UI) owns. editor_ux.md section 7 (Volumes) + 7.1 (Fence in) + 8 (Make a parade).
//
// The Volume tool (key O): one gesture for every kind of invisible region.
//   O, then a kind key (1 Trigger · 2 Territory · 3 Camera · 4 Current · 5 Wind), drag the footprint on the ground, then move the mouse
//   up / down for the height and click. A plain click drops a default-size volume. Shift while dragging = round (cylinder).
//   Each new volume gets a readable name ("Zone 1", "Camp 2", "Shot 1") and its follow-up opens at once (Camera tab, Rules panel,
//   territory head count, water check for currents). Camera volumes take the editor camera's heading as their shot direction (C1).
//   Volumes are ordinary parts (trigger_zone, territory, cam_volume, current, wind_zone): they undo, copy, take $motion / $hidden.
//
// Fence in (T1): select enemies -> one click. Flood-fills the walkable surface each enemy stands on (editor meshes, 0.5 m cells, steps up
//   to 0.6 m), fits the smallest box (or ellipse when the ground is round) at any angle with a 0.5 m margin and 3 m headroom, adds a
//   `territory` and sets $ai.zone on the enemies. One undo step. Huge open ground falls back to a camp around the enemies.
// Make a parade (E2): one enemy with a Loop / Circle / Pace / Patrol behaviour becomes a `formation` of N copies on the same route,
//   evenly phased (custom routes become a `path_track` the parade follows). One undo step.
//
// Pure helpers (node-testable, dev/qa/v2_volumes.test.mjs): VOLUME_KINDS, volumeKindOf, volumeSpecToPart, footprintFromDrag,
//   fitTerritories(probe, seeds, opts), paradeFromEnemy(part, opts), uniqueName(names, base), volumeContains(part, def, p), splitYaw.
// Editor glue: fenceIn(ed), makeParade(ed, part?, count?), volumeLabels(ed) (name tags), floating bar buttons through
//   registerSelectionAction (tools/registry.js), Batch (composite undo step),
//   ensureV7Styles(), hooks {lookThrough, openBehaviour, openCamera} filled by the panels.
import * as THREE from 'three';
import { registerTool, registerCommand, registerSelectionAction } from './registry.js';
import { getPanel } from '../panels/registry.js';
import { AddParts, PatchParts, RemoveParts, Batch, SetExt, xform } from '../History.js';
import { h, esc, kbdHtml } from '../dom.js';
import { icon } from '../icons.js';
import { normalizeAI } from '../../systems/behaviors.js';
import { clampScale } from '../../terrain/index.js';

const TAU = Math.PI * 2, DEG = Math.PI / 180;
const r2 = (v) => Math.round(v * 1000) / 1000;
const num = (v, d) => (v === '' || v === null || v === undefined || !Number.isFinite(+v) ? d : +v);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const wrapDeg = (d) => { d = ((d % 360) + 360) % 360; return d > 180 ? d - 360 : d; };
const partYawRad = (p) => (((p?.rot || 0) * 90 + (p?.yaw || 0)) * DEG);
export function splitYaw(deg) { deg = ((deg % 360) + 360) % 360; const rot = Math.round(deg / 90) % 4; let yaw = deg - Math.round(deg / 90) * 90; if (Math.abs(yaw) < 1e-6) yaw = 0; return { rot, yaw: r2(yaw) }; }

// ------------------------------------------------------------------ kinds
// size = the def's unscaled size (filled from the registry when present); shapeProp / round = how the part spells "cylinder".
export const VOLUME_KINDS = [
  { key: '1', id: 'trigger', type: 'trigger_zone', label: 'Trigger', icon: 'flag', color: 0xffc61a, css: '#e5a800', base: 'Zone', shapeProp: 'shape', round: 'round', box: 'box', size: [4, 3, 4],
    tip: 'Fires a rule when the hero walks in', nameProp: 'name' },
  { key: '2', id: 'territory', type: 'territory', label: 'Territory', icon: 'enemies', color: 0xff5d5d, css: '#ef4b4b', base: 'Camp', shapeProp: 'shape', round: 'cyl', box: 'box', size: [8, 3, 8],
    tip: 'Enemies inside stay inside and only chase you in here', nameProp: 'name' },
  { key: '3', id: 'camera', type: 'cam_volume', label: 'Camera', icon: 'camera', color: 0x5ec8ff, css: '#2f8fe0', base: 'Shot', shapeProp: 'shape', round: 'cyl', box: 'box', size: [8, 4, 8],
    tip: 'Directs the camera while the hero is inside (looks the way you are looking now)', nameProp: 'name' },
  { key: '4', id: 'current', type: 'current', label: 'Current', icon: 'water', color: 0x1fa2f0, css: '#1584c8', base: '', shapeProp: null, size: [4, 3, 8], flows: true,
    tip: 'Pushes swimmers along the way you drag it (put it inside water)' },
  { key: '5', id: 'wind', type: 'wind_zone', label: 'Wind', icon: 'wings', color: 0x2ec4b6, css: '#139e92', base: '', shapeProp: null, size: [4, 3, 4], flows: true,
    tip: 'Pushes the hero along the way you drag it, in gusts' },
];
const KIND_BY_TYPE = new Map(VOLUME_KINDS.map((k) => [k.type, k]));
export const volumeKindOf = (type) => KIND_BY_TYPE.get(type) || null;
export const VOLUME_TYPES = new Set(VOLUME_KINDS.map((k) => k.type));
// parts the fence-in probe and the hover ignore (not ground)
const NOT_GROUND = new Set([...VOLUME_TYPES, 'formation', 'path_track', 'camera_mark']);
const NOT_GROUND_CATS = new Set(['water', 'items', 'powerups', 'enemies', 'characters']);
export const isEnemyDef = (def) => !!def && def.category === 'enemies' && def.id !== 'territory' && def.id !== 'formation' && !def.isTemplate;

export function uniqueName(names, base) {
  const used = new Set([...names].map((n) => String(n ?? '').trim().toLowerCase()));
  for (let i = 1; i < 10000; i++) { const n = base + ' ' + i; if (!used.has(n.toLowerCase())) return n; }
  return base + ' ' + Date.now();
}
const namesOf = (parts, type) => parts.filter((p) => !type || p.type === type).map((p) => p.props?.name).filter(Boolean);

// footprint from a drag: start / end on a flat plane -> {cx, cz, w, d, yawDeg}. Flow kinds (current, wind) point local +Z along the
// longer side of the drag, toward the end point.
export function footprintFromDrag(a, b, { flows = false, min = 1, snap = 0 } = {}) {
  const sn = (v) => (snap > 0 ? Math.round(v / snap) * snap : v);
  let x0 = sn(Math.min(a.x, b.x)), x1 = sn(Math.max(a.x, b.x)), z0 = sn(Math.min(a.z, b.z)), z1 = sn(Math.max(a.z, b.z));
  if (x1 - x0 < min) { const c = (a.x + b.x) / 2; x0 = c - min / 2; x1 = c + min / 2; }
  if (z1 - z0 < min) { const c = (a.z + b.z) / 2; z0 = c - min / 2; z1 = c + min / 2; }
  const W = x1 - x0, D = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  if (!flows) return { cx: r2(cx), cz: r2(cz), w: r2(W), d: r2(D), yawDeg: 0 };
  const dx = b.x - a.x, dz = b.z - a.z;
  if (W > D || (W === D && Math.abs(dx) > Math.abs(dz))) return { cx: r2(cx), cz: r2(cz), w: r2(D), d: r2(W), yawDeg: dx >= 0 ? 90 : -90 };
  return { cx: r2(cx), cz: r2(cz), w: r2(W), d: r2(D), yawDeg: dz >= 0 ? 0 : 180 };
}

// spec {cx, y, cz, w, h, d, yawDeg, round, name, props} -> part (scale = size / def size, clamped to the def's scale limits)
export function volumeSpecToPart(kind, spec, def = null, baseProps = {}) {
  const size = def?.size || kind.size;
  const sc = clampScale(def, [spec.w / size[0], spec.h / size[1], spec.d / size[2]].map((v) => r2(Math.max(0.01, v))));
  const props = { ...baseProps, ...(spec.props || {}) };
  if (kind.shapeProp) props[kind.shapeProp] = spec.round ? kind.round : kind.box;
  if (kind.nameProp && spec.name) props[kind.nameProp] = spec.name;
  return { type: kind.type, pos: [r2(spec.cx), r2(spec.y), r2(spec.cz)], ...splitYaw(spec.yawDeg || 0), scale: sc, props };
}

// is the point inside a volume part? (bottom-centre origin, local box / ellipse, unrotated def size * scale)
export function volumeContains(part, def, p, pad = 0) {
  const size = def?.size || volumeKindOf(part.type)?.size || [1, 1, 1], sc = part.scale || [1, 1, 1];
  const hx = (size[0] * sc[0]) / 2 + pad, hz = (size[2] * sc[2]) / 2 + pad, hgt = size[1] * sc[1];
  const yaw = partYawRad(part), dx = p.x - part.pos[0], dz = p.z - part.pos[2], c = Math.cos(yaw), s = Math.sin(yaw);
  const lx = dx * c - dz * s, lz = dx * s + dz * c, ly = p.y - part.pos[1];
  if (ly < -1 - pad || ly > hgt + 1 + pad) return false;
  const kind = volumeKindOf(part.type); const round = kind?.shapeProp && part.props?.[kind.shapeProp] === kind.round;
  if (round) return (lx / hx) ** 2 + (lz / hz) ** 2 <= 1;
  return Math.abs(lx) <= hx && Math.abs(lz) <= hz;
}

// ------------------------------------------------------------------ Fence in (pure)
// probe(x, z, top) -> ground height (highest walkable surface at or below `top`) | null.  seeds: [{x, y, z, ref?}].
// -> [{cx, cz, y, w, d, h, yawDeg, shape:'box'|'cyl', cells, capped, open, seeds:[ref...]}]
export function fitTerritories(probe, seeds, { step = 0.5, maxCells = 4000, maxRadius = 48, climb = 0.6, margin = 0.5, headroom = 3 } = {}) {
  const regions = []; const owner = new Map(); // cell key -> region index
  const key = (i, j) => i + ',' + j;
  for (const sd of seeds) {
    const si = Math.round(sd.x / step), sj = Math.round(sd.z / step);
    const hit = owner.get(key(si, sj));
    if (hit !== undefined) { regions[hit].seeds.push(sd.ref ?? sd); regions[hit].seedPts.push([sd.x, sd.z]); continue; }
    const y0 = probe(si * step, sj * step, sd.y + climb + 0.4);
    if (y0 === null || y0 === undefined || y0 < sd.y - 2.5) { regions.push({ open: true, noGround: true, seeds: [sd.ref ?? sd], seedPts: [[sd.x, sd.z]], pts: [[sd.x, sd.z]], ys: [sd.y] }); continue; }
    const idx = regions.length; const cells = new Map(); const q = [[si, sj, y0]]; cells.set(key(si, sj), y0); owner.set(key(si, sj), idx);
    let capped = false; const R2 = (maxRadius / step) ** 2;
    for (let qi = 0; qi < q.length; qi++) {
      const [i, j, y] = q[qi];
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const ni = i + di, nj = j + dj, k = key(ni, nj); if (cells.has(k)) continue;
        if ((ni - si) ** 2 + (nj - sj) ** 2 > R2) { capped = true; continue; }
        const ny = probe(ni * step, nj * step, y + climb + 0.05);
        if (ny === null || ny === undefined || Math.abs(ny - y) > climb) continue;
        if (cells.size >= maxCells) { capped = true; break; }
        cells.set(k, ny); q.push([ni, nj, ny]);
      }
      if (capped && cells.size >= maxCells) break;
    }
    for (const k of cells.keys()) if (!owner.has(k)) owner.set(k, idx);
    const pts = [], ys = [];
    for (const [k, y] of cells) { const [i, j] = k.split(',').map(Number); pts.push([i * step, j * step]); ys.push(y); }
    regions.push({ open: capped, seeds: [sd.ref ?? sd], seedPts: [[sd.x, sd.z]], pts, ys });
  }
  return regions.map((r) => fitRegion(r, { step, margin, headroom }));
}
function fitRegion(r, { step, margin, headroom }) {
  const yMin = Math.min(...r.ys), yMax = Math.max(...r.ys);
  const base = { cells: r.pts.length, capped: !!r.open, open: !!r.open, noGround: !!r.noGround, seeds: r.seeds };
  if (r.open) {
    // open-ended ground (or none): a round camp around the enemies, sized to their spread
    const xs = r.seedPts.map((q) => q[0]), zs = r.seedPts.map((q) => q[1]);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cz = (Math.min(...zs) + Math.max(...zs)) / 2;
    const rad = clamp(Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs)) / 2 + 6, 6, 24);
    const y = r.noGround ? Math.min(...r.ys) : Math.floor(yMin * 2) / 2;
    return { ...base, cx: r2(cx), cz: r2(cz), y: r2(y), w: r2(rad * 2), d: r2(rad * 2), h: headroom, yawDeg: 0, shape: 'cyl' };
  }
  const pts = r.pts; const fits = [];
  for (let a = 0; a < 90; a += 5) { // a box at a and at a + 90 is the same box
    const c = Math.cos(a * DEG), s = Math.sin(a * DEG); let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (const [x, z] of pts) { const u = x * c - z * s, v = x * s + z * c; if (u < u0) u0 = u; if (u > u1) u1 = u; if (v < v0) v0 = v; if (v > v1) v1 = v; }
    fits.push({ a, c, s, u0, u1, v0, v1, area: (u1 - u0 + step) * (v1 - v0 + step) });
  }
  let best = fits[0]; for (const f of fits) if (f.area < best.area) best = f;
  if (fits[0].area <= best.area * 1.04) best = fits[0]; // grid-aligned unless turning it saves real space
  let out = boxFrom(best, pts, base, yMin, yMax, { step, margin, headroom });
  if (out.shape === 'cyl' && best !== fits[0] && fits[0].area <= best.area * 1.15) { const o2 = boxFrom(fits[0], pts, base, yMin, yMax, { step, margin, headroom }); if (o2.shape === 'cyl') out = o2; }
  return out;
}
function boxFrom(best, pts, base, yMin, yMax, { step, margin, headroom }) {
  const { a, c, s, u0, u1, v0, v1 } = best;
  const w0 = u1 - u0 + step, d0 = v1 - v0 + step, uc = (u0 + u1) / 2, vc = (v0 + v1) / 2;
  // local (u, v) -> world: inverse rotation
  const cx = uc * c + vc * s, cz = -uc * s + vc * c;
  // round ground -> ellipse: almost every cell inside the inscribed ellipse, and clearly not filling the box corners
  let inside = 0; const ex = w0 / 2, ez = d0 / 2;
  for (const [x, z] of pts) { const u = x * c - z * s - uc, v = x * s + z * c - vc; if ((u / (ex + step * 0.5)) ** 2 + (v / (ez + step * 0.5)) ** 2 <= 1) inside++; }
  const fill = (pts.length * step * step) / (w0 * d0);
  const round = pts.length >= 12 && inside / pts.length >= 0.97 && fill < 0.88;
  // part yaw: local x = u axis. rotation.y = yaw maps local (x, z) to world (x cos + z sin, -x sin + z cos): yaw = a
  const pad = round ? margin * 1.2 : margin;
  return { ...base, cx: r2(cx), cz: r2(cz), y: r2(Math.floor(yMin * 2) / 2), w: r2(w0 + 2 * pad), d: r2(d0 + 2 * pad), h: r2(headroom + (yMax - Math.floor(yMin * 2) / 2)), yawDeg: wrapDeg(a), shape: round ? 'cyl' : 'box' };
}

// ------------------------------------------------------------------ Make a parade (pure)
// part: an enemy part (its $ai shapes the route). -> {formation, track|null, note}
export function paradeFromEnemy(part, { count = 4, trackName = 'Parade route 1', formationDef = null } = {}) {
  const s = normalizeAI(part?.props?.$ai); const P = part.pos || [0, 0, 0], yaw = partYawRad(part);
  const fx = Math.sin(yaw), fz = Math.cos(yaw), lx = Math.cos(yaw), lz = -Math.sin(yaw);
  const fp = { enemy: part.type, count: clamp(Math.round(count), 1, 24), speed: r2(clamp(s.speed, 0.2, 10)), facing: s.facing, aggro: s.mode === 'native' ? 'never' : s.aggro, zone: typeof s.zone === 'string' ? s.zone : '', sight: s.sight };
  if (formationDef?.props) for (const [k, sp] of Object.entries(formationDef.props)) if (fp[k] === undefined && sp && typeof sp === 'object' && 'default' in sp) fp[k] = sp.default;
  const at = (x, y, z, props, yawDeg = (part.rot || 0) * 90 + (part.yaw || 0)) => ({ type: 'formation', pos: [r2(x), r2(y), r2(z)], ...splitYaw(yawDeg), scale: [1, 1, 1], props: { ...fp, ...props } });
  let track = null, note = '';
  if (s.mode === 'circle' && !s.center) {
    const R = s.radius, ux = (s.dir > 0 ? -fz : fz), uz = (s.dir > 0 ? fx : -fx); // centre on the side it turns toward
    return { formation: at(P[0] - ux * R, P[1], P[2] - uz * R, { shape: 'circle', radius: r2(R), speed: r2(clamp((TAU * R) / s.period, 0.2, 10)), repeat: 'loop' }), track, note: 'circle' };
  }
  if (s.mode === 'pace') {
    return { formation: at(P[0] - fx * s.range, P[1], P[2] - fz * s.range, { shape: 'line', length: r2(Math.max(1, 2 * s.range)), repeat: 'pingpong' }), track, note: 'line' };
  }
  if ((s.mode === 'loop' || s.mode === 'path') && !s.pts && !s.track) {
    if (s.mode === 'loop') return { formation: at(P[0] + fx * 2 + lx * 2, P[1], P[2] + fz * 2 + lz * 2, { shape: 'loop', width: 4, depth: 4, repeat: 'loop' }), track, note: 'loop' };
    return { formation: at(P[0], P[1], P[2], { shape: 'line', length: 4, repeat: s.repeat === 'loop' ? 'loop' : 'pingpong' }), track, note: 'line' };
  }
  if ((s.mode === 'loop' || s.mode === 'path') && s.track) {
    return { formation: at(P[0], P[1], P[2], { shape: 'track', track: s.track, repeat: s.repeat === 'loop' ? 'loop' : 'pingpong' }), track, note: 'track' };
  }
  if ((s.mode === 'loop' || s.mode === 'path') && s.pts) {
    const o = Array.isArray(s.origin) ? s.origin.map((v) => +v || 0) : P;
    const closed = s.mode === 'loop' || !!s.closed;
    track = { type: 'path_track', pos: [r2(o[0]), r2(o[1]), r2(o[2])], rot: 0, yaw: 0, scale: [1, 1, 1],
      props: { name: trackName, shape: 'custom', closed, curve: 'line', riders: 0, rider: '', show: 'dots', $path: { pts: s.pts.map((q) => [r2(+q[0] || 0), r2(+q[1] || 0), r2(+q[2] || 0)]), closed } } };
    return { formation: at(o[0], o[1], o[2], { shape: 'track', track: trackName, repeat: closed ? 'loop' : 'pingpong' }), track, note: 'custom' };
  }
  // no route yet (itself, sentry, timed, hop, guard): a 6 x 6 loop around where it stands
  return { formation: at(P[0], P[1], P[2], { shape: 'loop', width: 6, depth: 6, repeat: 'loop' }), track, note: 'default' };
}

// composite undo step + level.ext key edit: the editor's own (History.js), re-exported under the names my panels use
export { Batch, SetExt as SetExtKey };

// ------------------------------------------------------------------ shared hooks between my modules (filled by the panels)
export const hooks = { lookThrough: null, openBehaviour: null, openCamera: null };

// ------------------------------------------------------------------ styles (one <style>, shared by the tool and both panels)
const CSS = `
.v7-labels{position:absolute;inset:0;pointer-events:none;z-index:0;overflow:hidden}
.v7-tag{position:absolute;left:0;top:0;transform:translate(-50%,-100%);white-space:nowrap;display:flex;align-items:center;gap:5px;padding:2px 8px 2px 4px;border-radius:9px;background:rgba(255,255,255,.92);box-shadow:0 2px 6px rgba(42,50,82,.18);font:800 11.5px var(--font);color:var(--ink)}
.v7-tag i{width:16px;height:16px;border-radius:6px;display:grid;place-items:center;background:var(--kc);color:#fff;font-style:normal}
.v7-tag small{font:800 10.5px var(--font);color:var(--ink3)}
.v7-tag.sel{box-shadow:0 0 0 2px var(--kc),0 2px 6px rgba(42,50,82,.18)}
.v7-p{font:600 12.5px/1.35 var(--font);color:var(--ink2)}
.v7-head{display:flex;align-items:center;gap:8px;margin:2px 0 8px}
.v7-head b{font:900 16px/1.1 var(--font);color:var(--ink)}
.v7-head small{display:block;font:700 11.5px/1.25 var(--font);color:var(--ink3)}
.v7-head .v7-ico{width:34px;height:34px;border-radius:11px;display:grid;place-items:center;color:#fff;background:var(--kc,#ef4b4b);flex:none}
.v7-cards{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}
.v7-card{position:relative;border:0;cursor:pointer;padding:4px 4px 5px;border-radius:12px;background:var(--soft);color:var(--ink2);font:800 11.5px var(--font);display:flex;flex-direction:column;align-items:center;gap:2px;transition:transform .08s}
.v7-card canvas{width:100%;height:46px;display:block;border-radius:8px;background:#fff}
.v7-card:hover{transform:translateY(-1px);color:var(--ink);background:#fff;box-shadow:0 0 0 2px var(--line) inset}
.v7-card.on{background:#fff;color:var(--ink);box-shadow:0 0 0 2.5px var(--kc,#4d8dff) inset,0 2px 0 rgba(42,50,82,.12)}
.v7-card.mixed{box-shadow:0 0 0 2px var(--kc,#4d8dff) inset;opacity:.85}
.v7-preview{position:relative;border-radius:12px;overflow:hidden;background:#f3f6fd;box-shadow:0 0 0 2px var(--line) inset}
.v7-preview canvas{display:block;width:100%}
.v7-preview .v7-pv-cap{position:absolute;left:8px;top:6px;font:800 11px var(--font);color:var(--ink2);background:rgba(255,255,255,.85);border-radius:7px;padding:1px 6px;pointer-events:none}
.v7-preview .v7-pv-badge{position:absolute;right:8px;top:6px;font:800 10.5px var(--font);color:#2b9a4a;background:#e3f8e6;border-radius:7px;padding:1px 6px;pointer-events:none}
.v7-scrub{display:flex;align-items:center;gap:6px;margin-top:6px}
.v7-scrub .tb-iconbtn{min-width:32px}
.v7-scrub span{font:800 11px var(--font);color:var(--ink3);min-width:44px;text-align:right}
.v7-seg{display:flex;flex-wrap:wrap;gap:3px;flex:1;min-width:0}
.v7-seg button{flex:1 1 auto;border:0;cursor:pointer;height:30px;padding:0 8px;border-radius:9px;background:var(--soft);color:var(--ink2);font:800 11.5px var(--font)}
.v7-seg button:hover{background:var(--soft2);color:var(--ink)}
.v7-seg button.on{background:#e3edff;color:var(--blue2,#2f6fe6);box-shadow:0 0 0 2px var(--blue,#4d8dff) inset}
.v7-btns{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:6px}
.v7-btns .tb-act{height:36px;font-size:12.5px;padding:0 8px}
.v7-btns .tb-act.wide{grid-column:1/-1}
.v7-badge{display:inline-flex;align-items:center;gap:4px;padding:1px 8px;border-radius:8px;font:800 10.5px/18px var(--font);background:#e3f8e6;color:#2b9a4a}
.v7-badge.warn{background:#fff3d1;color:#b97400}
.v7-list{display:flex;flex-direction:column;gap:4px}
.v7-li{display:flex;align-items:center;gap:8px;border:0;cursor:pointer;padding:6px 8px;border-radius:10px;background:var(--soft);font:800 12px var(--font);color:var(--ink);text-align:left}
.v7-li:hover{background:#fff;box-shadow:0 0 0 2px var(--line) inset}
.v7-li i{width:18px;height:18px;border-radius:6px;flex:none;background:var(--kc);display:grid;place-items:center;color:#fff;font-style:normal}
.v7-li small{margin-left:auto;color:var(--ink3);font:700 11px var(--font)}
.v7-empty{padding:14px 6px;text-align:center}
.v7-empty .v7-ico{margin:0 auto 8px;width:44px;height:44px;border-radius:14px;display:grid;place-items:center;background:var(--soft);color:var(--ink3)}
.v7-empty b{display:block;font:900 14px var(--font);color:var(--ink);margin-bottom:4px}
.v7-modes{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}
.v7-mode{border:0;cursor:pointer;border-radius:12px;padding:7px 4px 6px;background:var(--soft);color:var(--ink2);font:800 11.5px var(--font);display:flex;flex-direction:column;align-items:center;gap:3px}
.v7-mode svg{width:30px;height:22px}
.v7-mode:hover{background:#fff;color:var(--ink);box-shadow:0 0 0 2px var(--line) inset}
.v7-mode.on{background:#fff;color:var(--ink);box-shadow:0 0 0 2.5px var(--kc,#2f8fe0) inset}
.v7-lookbar{position:absolute;left:50%;top:88px;transform:translateX(-50%);z-index:7;display:flex;align-items:center;gap:10px;padding:6px 6px 6px 14px;border-radius:14px;background:rgba(20,26,48,.86);color:#fff;font:800 13px var(--font);box-shadow:var(--shadow)}
.v7-lookbar button{border:0;cursor:pointer;height:30px;padding:0 12px;border-radius:10px;background:#fff;color:var(--ink);font:800 12.5px var(--font)}
.v7-lookbar kbd{background:rgba(255,255,255,.2);color:#fff;border-radius:5px;padding:1px 5px;font:900 10.5px var(--font);box-shadow:none}
.v7-looking .tb-ctxbar,.v7-looking .v7-labels,.v7-looking .tb-toolmodes{display:none!important}
.tb-ctxbtn.v7-ctx{color:var(--kc,inherit)}
`;
export function ensureV7Styles() {
  const d = globalThis.document; if (!d?.head || d.getElementById('v7-styles')) return;
  const s = d.createElement('style'); s.id = 'v7-styles'; s.textContent = CSS; d.head.append(s);
}

// ------------------------------------------------------------------ editor helpers
const defOf = (ed, type) => ed?.def?.(type) || ed?.registry?.getDef?.(type) || null;
export const isEnemyPart = (ed, p) => !!p && isEnemyDef(defOf(ed, p.type));
export const selectedEnemies = (ed) => ed.selectedParts().filter((p) => isEnemyPart(ed, p));
const hexCss = (c) => '#' + (c >>> 0).toString(16).padStart(6, '0');
const toast = (ed, t, kind = 'good', ms = 2200) => { try { ed.ui?.toast?.(t, kind, ms); } catch (e) {} };
const sound = (ed, k) => { try { ed.sound?.(k); } catch (e) {} };

// probe for the fence-in flood fill: one down-ray on the editor's ground meshes (not volumes, water, enemies, items)
export function groundProbe(ed) {
  const ex = new Set(); for (const p of ed.store.parts) { const d = defOf(ed, p.type); if (NOT_GROUND.has(p.type) || NOT_GROUND_CATS.has(d?.category)) ex.add(p.id); }
  const objs = ed.surfacePickables(ex); const ray = new THREE.Raycaster(); const o = new THREE.Vector3(), dn = new THREE.Vector3(0, -1, 0), n = new THREE.Vector3();
  ray.camera = ed.camera; ed.scene3d.partsGroup.updateMatrixWorld();
  return (x, z, top) => {
    const list = ed.scene3d.cullForColumn(objs, x - 0.05, x + 0.05, z - 0.05, z + 0.05, top + 0.02); if (!list.length) return null;
    o.set(x, top, z); ray.set(o, dn); ray.far = 400;
    for (const hit of ray.intersectObjects(list, true)) {
      if (hit.face) { n.copy(hit.face.normal).transformDirection(hit.object.matrixWorld); if (n.y < 0.5) { if (n.y > -0.2) return null; continue; } } // a wall in the way = edge
      return hit.point.y;
    }
    return null;
  };
}

// Fence in: selected enemies -> fitted territories, enemies assigned. Returns the new territory parts.
export function fenceIn(ed, enemies = selectedEnemies(ed)) {
  if (!enemies.length) { toast(ed, 'Select one or more enemies first, then Fence in', 'info'); return []; }
  const kind = volumeKindOf('territory'), def = defOf(ed, 'territory'); if (!def) { toast(ed, 'Territories are not available', 'bad'); return []; }
  let regions;
  try { regions = fitTerritories(groundProbe(ed), enemies.map((p) => ({ x: p.pos[0], y: p.pos[1], z: p.pos[2], ref: p }))); }
  catch (e) { console.warn('[fenceIn]', e); toast(ed, 'Could not measure the ground here', 'bad'); return []; }
  const names = namesOf(ed.store.parts, 'territory'); const terrs = []; const zoneOf = new Map();
  for (const r of regions) {
    const name = uniqueName(names, 'Camp'); names.push(name);
    terrs.push(volumeSpecToPart(kind, { ...r, round: r.shape === 'cyl', name }, def, ed.defaultProps(def)));
    for (const e of r.seeds) zoneOf.set(e.id, name);
  }
  const before = enemies.map((p) => ({ id: p.id, patch: xform(p) }));
  const after = enemies.map((p) => { const x = xform(p); const ai = { ...(p.props?.$ai && typeof p.props.$ai === 'object' ? p.props.$ai : { mode: 'native' }), zone: zoneOf.get(p.id) }; x.props = { ...x.props, $ai: ai }; return { id: p.id, patch: x }; });
  const add = new AddParts(terrs, 'Fence in');
  ed.history.push(new Batch([add, new PatchParts(before, after, 'Fence in')], enemies.length > 1 ? `Fence in ${enemies.length} enemies` : 'Fence in'));
  sound(ed, 'stamp');
  const made = add.parts;
  const r0 = regions[0], dims = r0 ? `${Math.round(r0.w)} × ${Math.round(r0.d)} m` : '';
  if (regions.some((r) => r.noGround)) toast(ed, 'No ground under them yet: fenced a round camp you can resize', 'info', 2800);
  else if (regions.some((r) => r.open)) toast(ed, `The ground goes on and on: fenced a ${dims} camp around them (stretch it to fit)`, 'info', 3000);
  else toast(ed, regions.length > 1 ? `Fenced ${enemies.length} enemies into ${regions.length} camps` : `Fenced ${enemies.length > 1 ? enemies.length + ' enemies' : 'in'}: ${made[0]?.props?.name || 'Camp'} (${dims})`, 'good', 2400);
  ed.onSelectionChanged?.();
  return made;
}

// Make a parade: one enemy -> formation (+ path_track for drawn routes). Returns the formation part.
export function makeParade(ed, part = selectedEnemies(ed)[0], count = 4) {
  if (!part || !isEnemyPart(ed, part)) { toast(ed, 'Select one enemy to make a parade of it', 'info'); return null; }
  const fdef = defOf(ed, 'formation'); if (!fdef) { toast(ed, 'Parades are not available', 'bad'); return null; }
  const trackName = uniqueName(namesOf(ed.store.parts, 'path_track'), 'Parade route');
  const { formation, track, note } = paradeFromEnemy(part, { count, trackName, formationDef: fdef });
  const adds = track ? [track, formation] : [formation];
  const add = new AddParts(adds, 'Make a parade');
  ed.history.push(new Batch([new RemoveParts([part], 'Make a parade'), add], 'Make a parade'));
  const f = add.parts.find((p) => p.type === 'formation');
  if (f) ed.setSelection([f.id]);
  sound(ed, 'stamp');
  toast(ed, note === 'default' ? `Parade of ${formation.props.count} on a loop around it: change the route in Properties` : `Parade of ${formation.props.count} ${defOf(ed, part.type)?.label || 'enemies'}, evenly spaced`, 'good', 2400);
  return f || null;
}

// ------------------------------------------------------------------ name tags over every volume (Volume tool / Behaviour / Camera tabs)
const LABELS = new WeakMap();
export function volumeLabels(ed) {
  let L = LABELS.get(ed); if (L) return L;
  L = { wants: new Set(), el: null, tags: new Map(), t: 0,
    want(k, on) { if (on) this.wants.add(k); else this.wants.delete(k); if (!this.wants.size) this.hide(); },
    hide() { if (this.el) this.el.style.display = 'none'; },
    tick(dt = 0) {
      if (!this.wants.size || !ed.active) { this.hide(); return; }
      ensureV7Styles();
      if (!this.el) { this.el = h('div', { class: 'v7-labels' }); ed.ui.root.prepend(this.el); }
      this.el.style.display = '';
      const cam = ed.camera, rect = ed.canvas.getBoundingClientRect(), root = ed.ui.root.getBoundingClientRect(); const v = new THREE.Vector3(); const seen = new Set();
      cam.updateMatrixWorld();
      const enemies = ed.store.parts.filter((p) => isEnemyPart(ed, p));
      for (const p of ed.store.parts) {
        const kind = volumeKindOf(p.type); if (!kind) continue;
        const def = defOf(ed, p.type), size = def?.size || kind.size, hgt = size[1] * (p.scale?.[1] || 1);
        v.set(p.pos[0], p.pos[1] + hgt + 0.3, p.pos[2]);
        if (v.distanceTo(cam.position) > 160) continue;
        v.project(cam); if (v.z > 1 || Math.abs(v.x) > 1.05 || Math.abs(v.y) > 1.05) continue;
        seen.add(p.id);
        let tag = this.tags.get(p.id);
        if (!tag) { tag = h('div', { class: 'v7-tag' }); this.el.append(tag); this.tags.set(p.id, tag); }
        const nm = p.props?.name || kind.label;
        let extra = '';
        if (p.type === 'territory') { const n = enemies.filter((e) => e.props?.$ai?.zone === nm || (volumeContains(p, def, { x: e.pos[0], y: e.pos[1], z: e.pos[2] }) && p.props?.autoAssign !== false && !e.props?.$ai?.zone)).length; extra = n === 1 ? '1 enemy' : n + ' enemies'; }
        else if (p.type === 'cam_volume') extra = CAM_WORD[p.props?.mode] || 'Nudge';
        else if (p.type === 'current') extra = num(p.props?.speed, 4) + ' m/s';
        const sig = nm + '|' + extra + '|' + ed.selection.has(p.id);
        if (tag._sig !== sig) { tag._sig = sig; tag.style.setProperty('--kc', kind.css); tag.className = 'v7-tag' + (ed.selection.has(p.id) ? ' sel' : ''); tag.innerHTML = `<i>${icon(kind.icon, 12)}</i>${esc(nm)}${extra ? ` <small>${esc(extra)}</small>` : ''}`; }
        const x = rect.left - root.left + ((v.x + 1) / 2) * rect.width, y = rect.top - root.top + ((1 - v.y) / 2) * rect.height;
        tag.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px) translate(-50%, -100%)`;
      }
      for (const [id, tag] of this.tags) if (!seen.has(id)) { tag.remove(); this.tags.delete(id); }
    },
  };
  LABELS.set(ed, L); return L;
}
export const CAM_WORD = { hintYaw: 'Nudge', tilt: 'Tilt', zoom: 'Zoom', lookAt: 'Look at', fixed: 'Fixed spot', rail: 'Rail', side2d: 'Side-on', topdown: 'Top-down', tower: 'Tower' };

// ------------------------------------------------------------------ floating selection bar buttons (selection-action registry)
const ACTIONS = [
  { id: 'behaviour', icon: 'enemies', tip: 'Behaviour: how it moves', color: '#ef4b4b', order: 40, when: (ed, ps) => !!hooks.openBehaviour && ps.some((p) => isEnemyPart(ed, p)), run: (ed) => hooks.openBehaviour?.(ed) },
  { id: 'fence', icon: 'flag', tip: 'Fence in: keep them on their ground', color: '#ef4b4b', order: 41, when: (ed, ps) => ps.some((p) => isEnemyPart(ed, p)), run: (ed) => fenceIn(ed) },
  { id: 'parade', icon: 'duplicate', tip: 'Make a parade of it', color: '#e09a00', order: 42, when: (ed, ps) => ps.length === 1 && isEnemyPart(ed, ps[0]), run: (ed) => makeParade(ed) },
  { id: 'camera', icon: 'camera', tip: 'Camera shot', color: '#2f8fe0', order: 43, when: (ed, ps) => !!hooks.openCamera && ps.length === 1 && ps[0].type === 'cam_volume', run: (ed) => hooks.openCamera?.(ed) },
  { id: 'look', icon: 'focus', tip: 'Look through this shot', color: '#2f8fe0', order: 44, when: (ed, ps) => !!hooks.lookThrough && ps.length === 1 && ps[0].type === 'cam_volume', run: (ed) => hooks.lookThrough?.(ed) },
];
for (const a of ACTIONS) registerSelectionAction(a);
// kept for callers of the old stopgap: the registry draws the buttons now
export function installSelectionActions() { ensureV7Styles(); }

// ------------------------------------------------------------------ the tool
const ST = { kind: VOLUME_KINDS[0], phase: 'idle', a: null, b: null, y: 0, hgt: 3, round: false, ghost: null, cursor: null, h0: null, hBase: 3, clickVol: null, downXY: null };
const ghostMats = new Map();
function ghostMat(color, op) { const k = color + ':' + op; if (!ghostMats.has(k)) ghostMats.set(k, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, depthWrite: false, side: THREE.DoubleSide })); return ghostMats.get(k); }
const edgeMats = new Map();
function edgeMat(color) { if (!edgeMats.has(color)) edgeMats.set(color, new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.95, depthTest: false })); return edgeMats.get(color); }
const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), UNIT_CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 40, 1, true).translate(0, 0.5, 0);
const EDGE_BOX = new THREE.EdgesGeometry(UNIT_BOX), EDGE_CYL = new THREE.EdgesGeometry(new THREE.CylinderGeometry(0.5, 0.5, 1, 40, 1).translate(0, 0.5, 0), 20);
function makeGhost(color) {
  const g = new THREE.Group(); g.name = 'v7-volume-ghost';
  g.userData.box = new THREE.Mesh(UNIT_BOX, ghostMat(color, 0.16)); g.userData.cyl = new THREE.Mesh(UNIT_CYL, ghostMat(color, 0.16));
  g.userData.ebox = new THREE.LineSegments(EDGE_BOX, edgeMat(color)); g.userData.ecyl = new THREE.LineSegments(EDGE_CYL, edgeMat(color));
  const arrow = new THREE.Group(); const sh = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.02, 0.6).translate(0, 0, -0.1), ghostMat(0xffffff, 0.9)); const hd = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.3, 3).rotateX(Math.PI / 2).translate(0, 0, 0.32), ghostMat(0xffffff, 0.9)); arrow.add(sh, hd); g.userData.arrow = arrow;
  for (const k of ['box', 'cyl', 'ebox', 'ecyl']) { g.userData[k].renderOrder = 30; g.add(g.userData[k]); }
  arrow.renderOrder = 31; g.add(arrow);
  g.traverse((o) => { o.raycast = () => {}; });
  return g;
}
function setGhost(ed, which, fp, y, hgt, round, color, faint = false) {
  let g = ST[which];
  if (!g || g.userData.color !== color) { if (g) g.parent?.remove(g); g = ST[which] = makeGhost(color); g.userData.color = color; ed.scene3d.overlay.add(g); }
  g.visible = true; g.position.set(fp.cx, y, fp.cz); g.rotation.set(0, fp.yawDeg * DEG, 0); g.scale.set(Math.max(0.05, fp.w), Math.max(0.05, hgt), Math.max(0.05, fp.d));
  const u = g.userData; u.box.visible = u.ebox.visible = !round; u.cyl.visible = u.ecyl.visible = round;
  u.box.material = u.cyl.material = ghostMat(color, faint ? 0.07 : 0.16);
  u.arrow.visible = !!ST.kind.flows; u.arrow.position.set(0, 0.02 / Math.max(0.05, hgt), 0); u.arrow.scale.set(1 / Math.max(0.05, fp.w) * 1.6, 1, 1 / Math.max(0.05, fp.d) * Math.min(fp.d * 0.8, 3.2));
}
function hideGhost(which) { if (ST[which]) ST[which].visible = false; }
function disposeGhosts() { for (const k of ['ghost', 'cursor']) { if (ST[k]) { ST[k].parent?.remove(ST[k]); ST[k] = null; } } }

function kindSize(ed, kind) { return defOf(ed, kind.type)?.size || kind.size; }
// surface point under the mouse (ground meshes first, then the build layer)
let _gp = { gen: -1, objs: null };
function groundPickables(ed) {
  if (_gp.gen === ed.scene3d.pickGen && _gp.ed === ed) return _gp.objs;
  const ex = new Set(); for (const p of ed.store.parts) { const d = defOf(ed, p.type); if (NOT_GROUND.has(p.type) || NOT_GROUND_CATS.has(d?.category)) ex.add(p.id); }
  _gp = { gen: ed.scene3d.pickGen, ed, objs: ed.surfacePickables(ex) }; return _gp.objs;
}
function pointUnderMouse(ed) {
  try {
    ed.scene3d.partsGroup.updateMatrixWorld();
    const objs = ed.scene3d.cullForRay(ed.raycaster.ray, groundPickables(ed));
    for (const hit of ed.raycaster.intersectObjects(objs, true)) {
      let o = hit.object; while (o && o.userData.partId === undefined) o = o.parent; if (!o || (o.visible === false && !o.userData.inJoin)) continue;
      const n = hit.face ? hit.face.normal.clone().transformDirection(hit.object.matrixWorld) : new THREE.Vector3(0, 1, 0);
      if (n.y > 0.35) return hit.point.clone();
      break; // a wall: fall back to the build layer
    }
  } catch (e) { /* fall through */ }
  return ed.planeHit(ed.layerY);
}
const snapStep = (ed) => (ed.snap ? ed.gridSize || 1 : 0);
function snapPt(ed, p) { const s = snapStep(ed); return s ? { x: Math.round(p.x / s) * s, y: p.y, z: Math.round(p.z / s) * s } : { x: p.x, y: p.y, z: p.z }; }
function defaultFootprint(ed, kind, p) {
  const sz = kindSize(ed, kind); let yawDeg = 0;
  if (kind.flows) { const hd = wrapDeg((ed.cam.yaw + Math.PI) / DEG); yawDeg = Math.round(hd / 90) * 90; }
  return { cx: p.x, cz: p.z, w: sz[0], d: sz[2], yawDeg };
}
// height phase: where the mouse ray meets the vertical plane through the footprint centre, facing the camera
function planeHeightAtMouse(ed) {
  const fp = ST.fp; const n = new THREE.Vector3().subVectors(ed.camera.position, new THREE.Vector3(fp.cx, ST.y, fp.cz)); n.y = 0;
  if (n.lengthSq() < 1e-6) return null; n.normalize();
  const pl = new THREE.Plane().setFromNormalAndCoplanarPoint(n, new THREE.Vector3(fp.cx, ST.y, fp.cz)); const v = new THREE.Vector3();
  if (!ed.raycaster.ray.intersectPlane(pl, v)) return null;
  return v.y;
}
// relative to where the height phase began, so the box never jumps on the first mouse move
function heightFromMouse(ed) {
  const y = planeHeightAtMouse(ed); if (y === null) return ST.hgt;
  if (ST.h0 === null || ST.h0 === undefined) { ST.h0 = y; ST.hBase = ST.hgt; }
  let hgt = Math.max(0.5, ST.hBase + (y - ST.h0)); if (ed.snap) hgt = Math.max(0.5, Math.round(hgt * 2) / 2); return Math.min(hgt, 400);
}
const fmtM = (v) => (Math.round(v * 10) / 10).toString().replace(/\.0$/, '');

function setKind(ed, kind) {
  if (!kind || ST.kind === kind) return; ST.kind = kind; if (ST.phase !== 'idle') cancelDraw(ed);
  renderKindbar(ed); sound(ed, 'tool'); ed.ui?.refreshStatus?.(); ed.refreshHover?.();
}
function renderKindbar(ed) { ed.ui._modesKey = ''; ed.ui?.refreshToolModes?.(); }
function cancelDraw(ed) { ST.phase = 'idle'; ST.a = ST.b = null; hideGhost('ghost'); ed.ui?.hoverTag?.(null); ed.ui?.refreshStatus?.(); }

function commitVolume(ed, fp, y, hgt, round) {
  const kind = ST.kind, def = defOf(ed, kind.type);
  if (!def) { toast(ed, kind.label + ' volumes are not available', 'bad'); return null; }
  const spec = { ...fp, y, h: hgt, round: round && !!kind.shapeProp };
  if (kind.base) spec.name = uniqueName(namesOf(ed.store.parts, kind.type), kind.base);
  const props = {};
  if (kind.id === 'camera') props.yaw = Math.round(wrapDeg((ed.cam.yaw + Math.PI) / DEG - fp.yawDeg) / 5) * 5; // C1: look the way the editor looks
  if (kind.id === 'territory') props.aggro = 'inside';
  const part = volumeSpecToPart(kind, { ...spec, props }, def, ed.defaultProps(def));
  const added = ed.addParts([part], 'Draw ' + kind.label.toLowerCase() + ' volume');
  const p = added?.[0]; if (!p) return null;
  sound(ed, 'place'); ed.setSelection([p.id]);
  followUp(ed, kind, p, def);
  return p;
}
function followUp(ed, kind, p, def) {
  const nm = p.props?.name;
  if (kind.id === 'trigger') {
    try { globalThis.dispatchEvent?.(new CustomEvent('toybox:volumeDrawn', { detail: { kind: kind.id, part: p, name: nm } })); } catch (e) {}
    if (getPanel('rules')) { try { ed.ui.openPanel('rules'); } catch (e) {} }
    toast(ed, `${nm} ready: make a rule "When the hero enters ${nm}, then …"`, 'good', 2600);
  } else if (kind.id === 'territory') {
    const n = ed.store.parts.filter((e) => isEnemyPart(ed, e) && !e.props?.$ai?.zone && volumeContains(p, def, { x: e.pos[0], y: e.pos[1], z: e.pos[2] })).length;
    toast(ed, n ? `${nm} fences in ${n} enem${n === 1 ? 'y' : 'ies'}` : `${nm} drawn: enemies placed inside stay inside`, 'good', 2400);
  } else if (kind.id === 'camera') {
    hooks.openCamera?.(ed);
    toast(ed, `${nm}: looks the way you are looking now. Pick another shot in the Camera tab`, 'good', 2600);
  } else if (kind.id === 'current') {
    const wet = ed.store.parts.some((w) => { const d = defOf(ed, w.type); if (d?.category !== 'water' || w.type === 'current') return false; const b = ed.scene3d.boxOf([w.id]); return !b.isEmpty() && b.containsPoint(new THREE.Vector3(p.pos[0], p.pos[1] + 0.5, p.pos[2])); });
    toast(ed, wet ? 'Current added: swimmers are pushed along the arrow' : 'Current added: it only pushes swimmers, so put it inside water', wet ? 'good' : 'info', 2600);
  } else toast(ed, kind.label + ' volume added', 'good', 1600);
}

const tool = {
  id: 'volume', label: 'Volume', icon: 'volume', key: 'O', color: '#3f6fd8', group: 'shape', order: 150,
  tip: 'Draw invisible zones: triggers, enemy territories, camera shots, currents and wind',
  keywords: 'zone area region trigger territory camp fence camera shot current wind volume',
  modes: VOLUME_KINDS.map((k) => ({ id: k.id, label: k.label, icon: k.icon, key: k.key, tip: k.tip })),
  mode() { return ST.kind.id; },
  setMode(id, ed) { setKind(ed, VOLUME_KINDS.find((k) => k.id === id)); },
  help: [['Draw a volume', 'Drag, then move up and click'], ['Default size', 'Click'], ['Round volume', 'Shift drag'], ['Pick the kind', '1 – 5'], ['Cancel', 'Esc']],
  hint(ed) {
    const k = (s) => kbdHtml(s), S = '<span class="sep">•</span>', name = `<b>&nbsp;${esc(ST.kind.label)}&nbsp;</b>`;
    if (ST.phase === 'foot') return `Drag the footprint of the ${name} volume ${S} ${k('Shift')} round`;
    if (ST.phase === 'height') return `Move the mouse up or down for the height ${S} click to finish ${S} ${k('Enter')} done ${S} ${k('Esc')} cancel`;
    return `Drag on the ground to draw a ${name} volume ${S} click for the default size ${S} ${k('1')}–${k('5')} kind ${S} ${k('Shift')} round`;
  },
  activate(ed) {
    ensureV7Styles();
    // the kind chips are the shell's tool-mode bar (tool.modes); we only keep it in step
    volumeLabels(ed).want('tool', true);
  },
  deactivate(ed) {
    cancelDraw(ed); disposeGhosts(); volumeLabels(ed).want('tool', false); ed.ui?.hoverTag?.(null);
  },
  onKey(e, ed) {
    const k = VOLUME_KINDS.find((x) => 'Digit' + x.key === e.code || 'Numpad' + x.key === e.code);
    if (k) { if (!e.repeat) setKind(ed, k); return true; }
    if (e.code === 'Escape' && ST.phase !== 'idle') { cancelDraw(ed); return true; }
    if ((e.code === 'Enter' || e.code === 'NumpadEnter') && ST.phase === 'height') { commitVolume(ed, ST.fp, ST.y, ST.hgt, ST.round); cancelDraw(ed); return true; }
    return false;
  },
  onHover(ed) {
    if (ST.phase !== 'idle') return;
    const p = pointUnderMouse(ed); if (!p) { hideGhost('cursor'); ed.ui.hoverTag(null); return; }
    // hovering an existing volume: it can be clicked to select it
    const hp = ed.hitPart(); const vp = hp ? ed.store.get(hp.id) : null;
    if (vp && volumeKindOf(vp.type)) { hideGhost('cursor'); ed.scene3d.setHover(vp, 0xffffff); ed.ui.hoverTag('Click to select ' + (vp.props?.name || volumeKindOf(vp.type).label) + ' · drag to draw', ed.mouse.x, ed.mouse.y); ed.canvas.style.cursor = 'pointer'; return; }
    ed.scene3d.setHover(null); ed.canvas.style.cursor = 'crosshair';
    const sp = snapPt(ed, p); const fp = defaultFootprint(ed, ST.kind, sp); const sz = kindSize(ed, ST.kind);
    setGhost(ed, 'cursor', fp, sp.y, sz[1], ed.shift && !!ST.kind.shapeProp, ST.kind.color, true);
    ed.cursorWorld = [r2(sp.x), r2(sp.y), r2(sp.z)]; ed.ui.hoverTag(null);
  },
  onPointerDown(e, ed) {
    if (ST.phase === 'height') { commitVolume(ed, ST.fp, ST.y, ST.hgt, ST.round); cancelDraw(ed); ST.swallowUp = true; return; }
    const p = pointUnderMouse(ed); if (!p) return;
    const hp = ed.hitPart(); const vp = hp ? ed.store.get(hp.id) : null;
    ST.clickVol = vp && volumeKindOf(vp.type) ? vp.id : null; ST.downXY = [e.clientX, e.clientY];
    const sp = snapPt(ed, p); ST.phase = 'foot'; ST.a = sp; ST.b = sp; ST.y = r2(sp.y); ST.round = !!e.shiftKey && !!ST.kind.shapeProp;
    hideGhost('cursor'); ed.scene3d.setHover(null);
    ed.ui.refreshStatus();
  },
  onPointerMove(e, ed) {
    if (ST.phase === 'foot') {
      const v = ed.planeHit(ST.y); if (!v) return;
      ST.b = snapPt(ed, v); ST.round = !!e.shiftKey && !!ST.kind.shapeProp;
      const moved = ST.downXY && Math.hypot(e.clientX - ST.downXY[0], e.clientY - ST.downXY[1]) > 5;
      if (!moved) return;
      const fp = footprintFromDrag(ST.a, ST.b, { flows: ST.kind.flows, min: Math.max(0.5, snapStep(ed) || 0.5) });
      const hgt = kindSize(ed, ST.kind)[1];
      setGhost(ed, 'ghost', fp, ST.y, hgt, ST.round, ST.kind.color);
      ed.ui.hoverTag(`${fmtM(fp.w)} × ${fmtM(fp.d)} m${ST.round ? ' · round' : ''}`, e.clientX, e.clientY, 'place');
    } else if (ST.phase === 'height') {
      ST.hgt = heightFromMouse(ed); ST.round = ST.round || (!!e.shiftKey && !!ST.kind.shapeProp);
      setGhost(ed, 'ghost', ST.fp, ST.y, ST.hgt, ST.round, ST.kind.color);
      ed.ui.hoverTag(`${fmtM(ST.fp.w)} × ${fmtM(ST.fp.d)} m · ${fmtM(ST.hgt)} m high`, e.clientX, e.clientY, 'place');
    }
  },
  onPointerUp(e, ed) {
    if (ST.swallowUp) { ST.swallowUp = false; return; }
    if (ST.phase !== 'foot') return;
    const moved = ST.downXY && Math.hypot(e.clientX - ST.downXY[0], e.clientY - ST.downXY[1]) > 5;
    if (!moved) {
      if (ST.clickVol) { ed.setSelection([ST.clickVol]); sound(ed, 'tool'); cancelDraw(ed); return; }
      const fp = defaultFootprint(ed, ST.kind, ST.a); commitVolume(ed, fp, ST.y, kindSize(ed, ST.kind)[1], ST.round); cancelDraw(ed); return;
    }
    ST.fp = footprintFromDrag(ST.a, ST.b, { flows: ST.kind.flows, min: Math.max(0.5, snapStep(ed) || 0.5) });
    ST.hgt = kindSize(ed, ST.kind)[1]; ST.phase = 'height'; ST.h0 = planeHeightAtMouse(ed); ST.hBase = ST.hgt;
    setGhost(ed, 'ghost', ST.fp, ST.y, ST.hgt, ST.round, ST.kind.color);
    ed.ui.refreshStatus();
  },
  update(dt, ed) { volumeLabels(ed).tick(dt); if (ST.phase !== 'idle' && ST.ghost) { const t = performance.now() / 1000; ST.ghost.userData.box.material.opacity = 0.14 + 0.05 * Math.sin(t * 5); } },
};
registerTool(tool);

// command palette / Menu entries (the selection buttons are the main route)
registerCommand({ id: 'volume.fenceIn', label: 'Fence in the selected enemies', group: 'Build', icon: 'flag', tip: 'Adds a territory fitted to the ground they stand on', keywords: 'territory camp leash roam limit',
  enabled: (ed) => selectedEnemies(ed).length > 0, run: (ed) => fenceIn(ed) });
registerCommand({ id: 'volume.parade', label: 'Make a parade of the selected enemy', group: 'Build', icon: 'duplicate', tip: 'Several copies walk its route evenly spaced', keywords: 'formation conga line march',
  enabled: (ed) => ed.selection.size === 1 && selectedEnemies(ed).length === 1, run: (ed) => makeParade(ed) });

export default tool;
