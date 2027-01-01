// All the roads of a level together. A road by itself is drawn by its own piece (parts/road.js). What only the level can tell is worked out
// here: where roads run into each other and share the ground, what land a carpet lies on, how far down a pillar reaches.
//
//   layAll(parts, { defOf, ground, planets, fate }) -> [{ part, line, alone, ground }]    alone: it is just what the piece builds by itself
//   dressRoad(road) -> [{ owner, mesh(home) }]   its picture. owner: the piece of land that part of a carpet lies on
//   joinRoads(world) -> { lines, kindAt(p), touch(entity), update(), dispose() }   play
//   roadSig(parts, defOf) -> text that changes when any of this has to be done again
import * as THREE from 'three';
import { partYaw } from '../core/math.js';
import { add, covering, dot, len, lineOf, layRoads, mul, slabs, sub } from './road.js';
import { carpetPieces, groundUnder } from './carpet.js';
import { roadMesh, solidsOf } from '../gfx/roadMesh.js';
import { roadMaterial } from '../gfx/roadLook.js';
import { isCarpet, layDrawn, roundPlanet, solidOf } from './laid.js';
import { dress } from '../gfx/appearance.js';
import { fatesOf } from './fates.js';
import { partGroups } from '../core/LevelStore.js';
import { planetAt } from '../play/planetUp.js';

export const ROAD = 'land_road';
export const isRoad = (p) => p?.type === ROAD;
export const isGround = (p, def) => def?.category === 'land' && !def.drawn && !isRoad(p) && !/^water|^sky_/.test(p.type);
const scaleOf = (p) => [0, 1, 2].map((k) => Math.abs(p.scale?.[k]) || 1);
// From a road's own metres to the level's, and from there into the frame its model hangs in
export function placeOf(part, at = part.pos, yaw = partYaw(part)) { const c = Math.cos(yaw), s = Math.sin(yaw); return (p) => [at[0] + p[0] * c + p[2] * s, at[1] + p[1], at[2] - p[0] * s + p[2] * c]; }
export function homeOf(at, yaw, scale) { const c = Math.cos(yaw), s = Math.sin(yaw), [x, y, z] = scale; return (p, n) => { const a = p[0] - at[0], b = p[2] - at[2]; return [[(a * c - b * s) / x, (p[1] - at[1]) / y, (a * s + b * c) / z], (() => { const q = [(n[0] * c - n[2] * s) * x, n[1] * y, (n[0] * s + n[2] * c) * z], l = len(q) || 1; return mul(q, 1 / l); })()]; }; }
const inFrame = (M) => { const I = M.clone().invert(), N = new THREE.Matrix3().getNormalMatrix(I), v = new THREE.Vector3(); return (p, n) => [v.set(...p).applyMatrix4(I).toArray(), v.set(...n).applyMatrix3(N).normalize().toArray()]; };

const obj = (v) => (v && typeof v === 'object' ? v : null);
// (land that moves about is no ground for a carpet: the road would tear where it leaves the rest. A free road can move with it instead)
// Roads that can come to be apart are laid by themselves: those that move, are hidden or are taken away without the others
const together = (p, fate) => { const pr = p.props || {}; if (obj(pr.$motion)) return null; const look = obj(pr.$look) || {}; if (look.channel) return null; const goes = fate ? fate(p) : ''; if (goes === null) return null; return JSON.stringify([pr.$hidden ? partGroups(p)[0] || p.id : '', goes, !!look.invisible]); };

export function planetsOf(parts, defOf) {
  const list = []; for (const p of parts) { const def = defOf(p); if (!def || isRoad(p) || !(def.planetKind || p.props?.wrapGravity || p.props?.surfaceMoon || /planet/.test(p.type))) continue; try { const q = planetAt(p, def); if (q) list.push(q); } catch { /* it can't say */ } }
  if (!list.length) return null; return (p) => { let best = null, gap = Infinity; for (const q of list) { if (!q.within(p)) continue; const s = q.stand(p); if (s && s.gap < gap) { gap = s.gap; best = s.up; } } return best ? best.toArray() : [0, 1, 0]; };
}
const ends = (L) => (L.closed ? [] : [L.at[0].p, L.at.at(-1).p]);
export function layAll(parts, { defOf, roots = () => [], fate = null, planets = null, skip = null } = {}) {
  const roads = parts.filter((p) => isRoad(p) && !skip?.(p)).map((part) => ({ part, place: placeOf(part), scale: scaleOf(part), key: together(part, fate) })), line = (r, o = {}) => lineOf(r.part.props, { scale: r.scale, place: r.place, ...o });
  for (const r of roads) { r.line = line(r); r.alone = !r.line.carpet && r.part.props?.pillars !== true; }
  // Ends that meet carry on into each other without a kink
  for (const r of roads) { if (r.line.closed) continue; const mine = ends(r.line), tie = mine.map((p, i) => { for (const o of roads) { if (o === r || o.key !== r.key || o.line.closed || o.line.carpet !== r.line.carpet) continue; const k = ends(o.line).findIndex((q) => len(sub(q, p)) < 0.6); if (k < 0) continue; const A = o.line.at, far = A[k ? Math.max(0, A.length - 1 - nearly(A, 4)) : nearly(A, 4, true)].p, t = sub(p, r.line.at[i ? Math.max(0, r.line.at.length - 1 - nearly(r.line.at, 4)) : nearly(r.line.at, 4, true)].p), d = sub(far, p); if (dot(t, d) > 0.5 * len(t) * len(d)) return far; } return null; }); if (tie[0] || tie[1]) r.tie = tie; }
  for (const r of roads) if (r.tie) { r.line = line(r, { before: r.tie[0], after: r.tie[1] }); r.alone = false; }
  const needy = roads.filter((r) => !r.alone && (r.line.carpet || r.part.props?.pillars === true)); let ground = null;
  if (needy.length) { ground = groundUnder(roots(), needy.map((r) => r.line), { upAt: planets }); for (const r of needy) { r.ground = ground; if (r.line.carpet) r.line = line(r, { before: r.tie?.[0], after: r.tie?.[1], seat: (p) => ground.seat(p), mid: roundPlanet(planets, ground) }); } }
  const sets = new Map(); roads.forEach((r, i) => { const k = r.key === null ? 'own' + i : r.key; if (!sets.has(k)) sets.set(k, []); sets.get(k).push(r); });
  for (const set of sets.values()) { if (set.length < 2 && set[0].alone) { layRoads([set[0].line]); continue; } const all = set.map((r) => r.line), was = all.map((l) => l.at.map((q) => q.p)); layRoads(all);
    set.forEach((r, i) => { r.met = all.length > 1 && (meets(r, set) || was[i].some((p, k) => r.line.at[k] && false)); if (r.met) r.alone = false; }); }
  for (const r of roads) if (r.part.props?.pillars === true && !r.line.carpet) r.posts = pillars(r.line, ground, roads);
  return roads;
}
const nearly = (A, d, up = false) => { let i = 0; if (up) { while (i < A.length - 1 && A[i].s < d) i++; return i; } while (i < A.length - 1 && A.at(-1).s - A[A.length - 1 - i].s < d) i++; return i; };
const boxOf = (l) => l.box ||= l.at.reduce((b, q) => { for (let k = 0; k < 3; k++) { b[k] = Math.min(b[k], q.p[k] - q.h - 1); b[k + 3] = Math.max(b[k + 3], q.p[k] + q.h + 1); } return b; }, [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]);
const meets = (r, set) => { const a = boxOf(r.line); return set.some((o) => { if (o === r) return false; const b = boxOf(o.line); return [0, 1, 2].every((k) => a[k] < b[k + 3] && b[k] < a[k + 3]); }); };
function pillars(line, ground, roads) {
  const out = [], n = Math.max(1, Math.round(line.long / 14)), gap = line.long / n; let next = gap / 2;
  for (const q of line.at) { if (q.s < next || q.empty) continue; next += gap; if (q.u[1] < 0.97) continue; const top = sub(q.p, mul(q.u, line.thick)), hit = ground.tops(top, [0, 1, 0]).filter((h) => h.y < -0.8 && h.y > -60).at(-1); if (!hit) continue; const foot = [top[0], top[1] + hit.y, top[2]], r = clamp(q.h * 0.16, 0.45, 1.3);
    const other = roads.some((o) => o.line.at.some((c) => (o.line !== line || Math.abs(c.s - q.s) > 3 * q.h) && c.p[1] < top[1] - 0.5 && c.p[1] > foot[1] - 0.5 && Math.hypot(c.p[0] - foot[0], c.p[2] - foot[2]) < c.h + r + 0.6)); if (!other && !out.some((o) => Math.hypot(o.foot[0] - foot[0], o.foot[2] - foot[2]) < 9)) out.push({ top, foot, r }); } return out;
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export const looksOf = (part) => ({ colours: part.props?.$look?.palette || {}, kerbs: part.props?.kerbs ?? 'bends', rails: part.props?.rails === true });
const piecesOf = (r) => r.pieces ||= carpetPieces(r.line, r.ground, looksOf(r.part));
export function dressRoad(r) {
  const o = looksOf(r.part); if (!r.line.carpet) return [{ owner: null, mesh: (home) => roadMesh(r.line, { ...o, posts: r.posts, home }) }];
  const m = roadMaterial(r.line.look, { colours: o.colours, carpet: true }); return piecesOf(r).map(({ owner, drawer }) => ({ owner, mesh: (home) => { const q = drawer.mesh(m, home); if (q) { q.castShadow = false; q.renderOrder = 1; } return q; } }));
}
export const roadSolids = (r, scale, home) => (r.line.carpet ? piecesOf(r).solids.map((t) => solidOf(t, home, { solid: true, road: r.line.look, carpet: true, layer: true })) : solidsOf(r.line, { rails: r.part.props?.rails === true, posts: r.posts, scale, home }));

// Grass doesn't grow through a road
export function mow(object, lines) {
  const roads = lines.filter((l) => l.at.length > 1); if (!roads.length) return; const v = new THREE.Vector3();
  object.traverse((o) => { if (o.name !== 'grass-blades' || !o.geometry?.index) return; const g = o.userData.uncut || o.geometry, P = g.attributes.position, I = g.index, blades = P.count / 10; if (I.count !== blades * 45) return; o.updateWorldMatrix(true, false); const keep = [];
    for (let b = 0; b < blades; b++) { const p = v.fromBufferAttribute(P, b * 10 + 2).applyMatrix4(o.matrixWorld).toArray(); if (!roads.some((l) => under(l, p))) keep.push(b); }
    if (keep.length === blades) { if (o.userData.uncut) { o.geometry = g; delete o.userData.uncut; } return; }
    const cut = new THREE.BufferGeometry(); for (const k of Object.keys(g.attributes)) cut.setAttribute(k, g.attributes[k]); const ix = new (blades * 10 > 65535 ? Uint32Array : Uint16Array)(keep.length * 45); keep.forEach((b, i) => { for (let k = 0; k < 45; k++) ix[i * 45 + k] = I.getX(b * 45 + k); }); cut.setIndex(new THREE.BufferAttribute(ix, 1)); cut.boundingBox = g.boundingBox; cut.boundingSphere = g.boundingSphere; cut.userData = { ...g.userData }; o.userData.uncut = g; o.geometry = cut; });
}
export function unmow(object) { object.traverse((o) => { if (o.userData.uncut) { o.geometry = o.userData.uncut; delete o.userData.uncut; } }); }
function under(l, p) { const b = boxOf(l); for (let k = 0; k < 3; k++) if (p[k] < b[k] - 1 || p[k] > b[k + 3] + 1) return false; const top = l.carpet ? 0.7 : 0.15, low = l.carpet ? 0.7 : l.thick + 0.5, c = near(l, p); return !!c && c.up < top && c.up > -low && Math.abs(c.u) < c.h - (l.look === 'path' ? 0.35 : -0.12); }
// (the road's own grid is made for places on it; grass stands under it)
function near(l, p) { const G = l.mowGrid ||= (() => { const g = new Map(); l.at.forEach((q, i) => { const r = q.h + 1.5; for (let x = Math.floor((q.p[0] - r) / 4); x <= Math.floor((q.p[0] + r) / 4); x++) for (let z = Math.floor((q.p[2] - r) / 4); z <= Math.floor((q.p[2] + r) / 4); z++) { const k = x + ',' + z; if (!g.has(k)) g.set(k, []); g.get(k).push(i); } }); return g; })();
  let best = null, far = Infinity; for (const i of G.get(Math.floor(p[0] / 4) + ',' + Math.floor(p[2] / 4)) || []) { const q = l.at[i]; if (q.empty && !q.gone) continue; const d = sub(p, q.p), s = Math.abs(dot(d, q.t)), u = dot(d, q.l), up = dot(d, q.u); if (s > 1.2 || Math.abs(u) > q.h + 0.4) continue; const w = s + Math.abs(up) * (l.carpet ? 0.05 : 0.5); if (w < far) { far = w; best = { u, h: q.h, up: l.carpet ? up * 0.15 : up }; } } return best; }

export function joinRoads(world) {
  const defOf = (p) => world.deps.registry?.getDef?.(p.type), mine = world.entities.filter((e) => isRoad(e.part)), carpets = world.entities.filter((e) => e.part && isCarpet(e.part, defOf(e.part))); if (!mine.length && !carpets.length) return null;
  const fate = fatesOf(world.level, defOf), own = new Map(), byPart = new Map([...mine, ...carpets].map((e) => [e.part, e])), planets = planetsOf(world.entities.filter((e) => e.part).map((e) => e.part), defOf);
  let made = [], dirty = false, roads = [], cut = [];
  for (const e of mine) own.set(e, { meshes: [...(e.object3D?.children || [])], solids: (e.colliders || []).map((c) => c.desc) });
  const gone = (e) => e.alive === false || !!e.inactive, land = () => world.entities.filter((e) => e.part && e.object3D && !gone(e) && isGround(e.part, defOf(e.part)));
  const drop = () => { for (const m of made) { m.removeFromParent(); m.traverse((o) => o.geometry && !o.geometry.userData.shared && o.geometry.dispose()); } for (const o of cut) unmow(o); made = []; cut = []; };
  const solid = (e, list) => { for (const c of [...(e.colliders || [])]) e.removeCollider(c); for (const d of list) { const c = e.addCollider(d); if (e.inactive) c.enabled = false; } };
  function lay() {
    dirty = false; drop(); const ground = land(); // the piece's own place now, not where the level says: a rule may have carried it off
    roads = layAll(mine.filter((e) => e.alive !== false).map((e) => e.part), { defOf, fate, planets, skip: (p) => gone(byPart.get(p)), roots: () => ground.filter((e) => isStill(e.part)).map((e) => ({ owner: e, object: e.object3D })) });
    for (const r of roads) {
      const e = byPart.get(r.part), o = own.get(e), root = e.object3D; if (r.alone) { if (o.off) { for (const m of o.meshes) root.add(m); solid(e, o.solids); o.off = false; } continue; }
      if (!o.off) { for (const m of o.meshes) m.removeFromParent(); o.off = true; } const home = homeOf(e.pos.toArray(), e.yaw, e.scale.toArray());
      for (const piece of dressRoad(r)) { const to = piece.owner?.object3D || root; to.updateWorldMatrix(true, false); const m = piece.mesh(piece.owner ? inFrame(to.matrixWorld) : home); if (!m) continue; if (r.part.props?.$look?.invisible) m.visible = false; to.add(m); m.updateMatrixWorld(true); made.push(m); }
      solid(e, roadSolids(r, e.scale.toArray(), home));
    }
    // the other pieces that are carpets, each with its own picture and hitbox (laid.js). They keep off land that moves about
    for (const r of layDrawn(carpets.filter((e) => e.alive !== false).map((e) => e.part), { defOf, planets, placeOf, skip: (p) => gone(byPart.get(p)), roots: () => ground.filter((e) => isStill(e.part)).map((e) => ({ owner: e, object: e.object3D })) })) {
      const e = byPart.get(r.part), root = e.object3D, home = homeOf(e.pos.toArray(), e.yaw, e.scale.toArray()); if (!e._ownLook) { e._ownLook = [...root.children]; for (const m of e._ownLook) m.removeFromParent(); }
      const m = r.def.drawn.mesh(r.part, r.laid, { home, kit: world.deps.kit }); if (m) { if (r.part.props?.$look) dress(m, r.part.props.$look, true, r.def, r.part); if (r.part.props?.$look?.invisible) m.visible = false; root.add(m); m.updateMatrixWorld(true); made.push(m); } solid(e, r.def.drawn.solids?.(r.part, r.laid, { home, scale: e.scale.toArray() }) || []); }
    const lines = roads.map((r) => r.line); if (lines.length) for (const e of ground) { mow(e.object3D, lines); cut.push(e.object3D); }
    api.lines = lines; api.carpets = roads.filter((r) => r.line.carpet).map((r) => r.line); api.version++;
  }
  const api = {
    lines: [], carpets: [], version: 0, get roads() { return roads; },
    lineOf: (e) => roads.find((r) => r.part === e.part)?.line || null,
    // what kind of road covers the land at p, if any (w: karts feel it)
    kindAt(p, up = [0, 1, 0]) { for (const l of api.carpets) { const b = boxOf(l); if (p[0] < b[0] || p[2] < b[2] || p[0] > b[3] || p[2] > b[5]) continue; const c = covering(l, p, up); if (c && c.line.carpet && Math.abs(c.u) <= c.h) return c.line.look; } return null; },
    touch(e) { if (isRoad(e?.part) || carpets.includes(e) || e?.part && isGround(e.part, defOf(e.part)) && (api.carpets.length || carpets.length || roads.some((r) => r.posts))) dirty = true; },
    update() { if (dirty) lay(); }, dispose() { drop(); },
  };
  lay(); return api;
}
export const isStill = (p) => !obj(p?.props?.$motion);
export function roadSig(parts, defOf) { const roads = parts.filter((p) => isRoad(p) || isCarpet(p, defOf(p))); if (!roads.length) return ''; const f = (p) => [p.id, p.type, p.pos, p.rot, p.yaw, p.scale, p.props]; return JSON.stringify([roads.map(f), roads.some((p) => p.props?.lay === 'carpet' || p.props?.pillars) ? parts.filter((p) => isGround(p, defOf(p))).map(f) : 0]); }
