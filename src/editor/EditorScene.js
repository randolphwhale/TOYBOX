import { following, followKey } from '../play/followField.js';
import {dress} from "../gfx/appearance.js";
import * as THREE from 'three';
import { insideOf, holdsAny } from '../parts/insideRules.js';
import { partYaw } from '../core/math.js';
import { Collider } from '../collision/Collider.js';
import { mergeStatic } from '../gfx/actorBatch.js';
import { aiGizmo, Behavior, normalizeAI, CLOCKWORK_MODES } from '../systems/behaviors.js';
import { normalizeMotion, makeEvaluator, legacyMotion } from '../motion/Mover.js';
import { BAND_TYPE, bendOf } from '../motion/Band.js';
import { TRACK_TYPE, trackPathOf, trackName } from '../motion/tracks.js';
import { partGroups } from '../core/LevelStore.js';
import { assignDepthOrder } from '../gfx/depthOrder.js';
// Stream F / S4. Owns every editor-only Object3D: part meshes (synced from LevelStore events), editorGizmo overlays,
// grids, selection / hover frames, placement ghosts. Everything lives under `this.root`.
// v3 (V2-01, editor core):
//   - per-part editor state: setPartState(id, {hidden, locked}) (editor-hide / isolate / layers / $lock); hidden parts are not drawn,
//     hidden and locked parts are not pickable (locked ones stay surfaces); `pass` parts (volumes outside the Volume / Wire tools) are drawn
//     but clicks and hover go through them; `$hidden` (starts hidden in play) draws as a dashed ghost.
//   - Preview clock: buildPreview(opts) / setPreviewTime(t, {skip}) / stopPreview() / previewCount() / previewLength(): movers
//     ($motion, legacy moving platforms, shared tracks with spread riders, rigid groups), clockwork $ai enemies and the level tide
//     animate in place with the same pure evaluators as play (motion/Mover.js makeEvaluator, behaviors.js Behavior.evalPose).
//     Animation goes on the part's model (holder stays at rest), so gizmos, frames and picking boxes stay sane.
//   - motion overlays: setMotionOverlay(selParts, {all}) draws every mover's route faintly and the selected ones bright with time beads
//     (one per 0.5 s) and an end ghost; scale box gizmo (showScaleBox / pickHandle / hoverHandle), snap guide lines (setGuides),
//     amber flash (flash(ids)), cached selection frames (big-level drags), translated box cache on pure moves.

const GRID_VS = `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const GRID_FS = `
uniform vec3 uCenter; uniform float uNear; uniform float uFar; uniform vec3 uLine; uniform vec3 uMajor; uniform vec3 uBase;
uniform float uBaseA; uniform float uLineA; uniform float uMajorA;
varying vec3 vW;
float gridLine(vec2 c, float s){ vec2 p = c / s; vec2 g = abs(fract(p - 0.5) - 0.5) / fwidth(p); return 1.0 - min(min(g.x, g.y), 1.0); }
void main(){
  float d = distance(vW.xz, uCenter.xz);
  float fade = 1.0 - smoothstep(uNear, uFar, d);
  float minor = gridLine(vW.xz, 1.0);
  float major = gridLine(vW.xz, 5.0);
  vec2 ax = abs(vW.xz) / fwidth(vW.xz); float axisX = 1.0 - min(ax.y / 1.5, 1.0); float axisZ = 1.0 - min(ax.x / 1.5, 1.0);
  vec3 col = uBase; float a = uBaseA;
  col = mix(col, uLine, minor * 0.9); a = max(a, minor * uLineA);
  col = mix(col, uMajor, major); a = max(a, major * uMajorA);
  col = mix(col, vec3(1.0, 0.36, 0.36), axisX); a = max(a, axisX * 0.75);
  col = mix(col, vec3(0.3, 0.55, 1.0), axisZ); a = max(a, axisZ * 0.75);
  gl_FragColor = vec4(col, a * fade);
  if (gl_FragColor.a < 0.003) discard;
}`;
function gridMat(o) {
  return new THREE.ShaderMaterial({
    vertexShader: GRID_VS, fragmentShader: GRID_FS, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    uniforms: { uCenter: { value: new THREE.Vector3() }, uNear: { value: o.near }, uFar: { value: o.far }, uLine: { value: new THREE.Color(o.line) },
      uMajor: { value: new THREE.Color(o.major) }, uBase: { value: new THREE.Color(o.base) }, uBaseA: { value: o.baseA }, uLineA: { value: o.lineA }, uMajorA: { value: o.majorA } },
  });
}

const frameMats = new Map();
function frameMat(color, opacity = 0.95) {
  const k = color + ':' + opacity; if (!frameMats.has(k)) frameMats.set(k, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthTest: false, depthWrite: false }));
  return frameMats.get(k);
}
const unitBox = new THREE.BoxGeometry(1, 1, 1);
const _one = new THREE.Vector3(1, 1, 1);
// chunky box frame (12 thin bars) with origin at bottom-centre
export function makeFrame(w, h, d, color, t = 0.06, opacity = 0.95) {
  const g = new THREE.Group(); const m = frameMat(color, opacity);
  const bar = (sx, sy, sz, x, y, z) => { const b = new THREE.Mesh(unitBox, m); b.scale.set(sx, sy, sz); b.position.set(x, y, z); b.renderOrder = 20; g.add(b); };
  const W = w / 2, D = d / 2;
  for (const y of [0, h]) { bar(w + t, t, t, 0, y, -D); bar(w + t, t, t, 0, y, D); bar(t, t, d + t, -W, y, 0); bar(t, t, d + t, W, y, 0); }
  for (const x of [-W, W]) for (const z of [-D, D]) bar(t, h, t, x, h / 2, z);
  return g;
}

// def size for a part: defs may provide sizeFor(part) -> [w,h,d] (before part.scale), e.g. when a prop changes the length
// the small sign over a piece that holds something (editor only)
let badgeMat = null;
function insideBadge(part, height) {
  if (!badgeMat) {
    const c = document.createElement('canvas'); c.width = c.height = 96; const x = c.getContext('2d'); x.lineCap = x.lineJoin = 'round';
    x.fillStyle = '#fff'; x.beginPath(); x.arc(48, 48, 46, 0, 7); x.fill(); x.fillStyle = '#ff8a3d'; x.beginPath(); x.arc(48, 48, 39, 0, 7); x.fill();
    x.strokeStyle = '#fff'; x.lineWidth = 7; x.beginPath(); x.moveTo(25, 49); x.lineTo(25, 69); x.lineTo(71, 69); x.lineTo(71, 49); x.moveTo(48, 56); x.lineTo(48, 25); x.moveTo(36, 37); x.lineTo(48, 25); x.lineTo(60, 37); x.stroke();
    const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; badgeMat = new THREE.SpriteMaterial({ map, transparent: true, depthTest: false, depthWrite: false, sizeAttenuation: false, toneMapped: false, fog: false });
  }
  const m = new THREE.Sprite(badgeMat), s = part.scale || [1, 1, 1]; m.geometry.userData.editorTemplate = true; m.name = 'inside-badge'; m.renderOrder = 26;
  m.center.set(0.5, -0.15); m.position.y = height; m.scale.set(0.034 / (s[0] || 1), 0.034 / (s[1] || 1), 1); return m;
}
export function defSize(def, part) {
  if (def?.sizeFor && part) { try { const s = def.sizeFor(part); if (Array.isArray(s) && s.length === 3 && s.every((v) => Number.isFinite(v) && v > 0)) return s; } catch (e) {} }
  return def?.size || [1, 1, 1];
}
// Most parts sit at their bottom centre. An authored pivot may put that
// centre anywhere relative to the placement, even outside the model.
export function partBase(def, part) {
  if (!def?.baseFor) return part.pos;
  const [x,y,z] = def.baseFor(part), [sx,sy,sz] = part.scale || [1,1,1];
  const a = partYaw(part), c = Math.cos(a), s = Math.sin(a);
  return [part.pos[0] + x*sx*c + z*sz*s, part.pos[1] + y*sy, part.pos[2] - x*sx*s + z*sz*c];
}
export function footprint(def, part, w, d) {
  if (!def?.baseFor) return part.rot % 2 ? [d, w] : [w, d];
  const a = partYaw(part), c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a));
  return [w*c + d*s, w*s + d*c];
}
const _box = new THREE.Box3();
import { joinClusters } from '../terrain/joins.js';
import { fatesOf, showsGroups } from '../terrain/fates.js';
import { placeOf, isStill, ROAD, dressRoad, homeOf, isGround, isRoad, layAll, mow, planetsOf, roadSig, unmow } from '../terrain/roads.js';
import { isCarpet, layDrawn } from '../terrain/laid.js';
const SIG_SKIP = ['$lock', '$layer', '$group', '$pid', '$tags', '$order'];
// translucent stand-ins for '$hidden' parts and end-of-path ghosts (one clone per source material, shared)
const ghostMatCache = new WeakMap();
function ghostMat(src, opacity = 0.36, tint = null) {
  if (!src) return src;
  let byOp = ghostMatCache.get(src); if (!byOp) ghostMatCache.set(src, (byOp = new Map()));
  const k = opacity + ':' + (tint ?? ''); let m = byOp.get(k);
  if (!m) { m = src.clone(); m.transparent = true; m.opacity = Math.min(src.opacity ?? 1, opacity); m.depthWrite = false; if (tint != null && m.emissive) m.emissive.set(tint); m.userData = { ...(m.userData || {}), editorGhost: true }; byOp.set(k, m); }
  return m;
}
function ghostify(obj, opacity, tint) {
  obj.traverse((o) => { if (o.material) o.material = Array.isArray(o.material) ? o.material.map((m) => ghostMat(m, opacity, tint)) : ghostMat(o.material, opacity, tint); o.castShadow = false; });
  return obj;
}
const dashMat = new THREE.LineDashedMaterial({ color: 0xb48cff, dashSize: 0.35, gapSize: 0.22, transparent: true, opacity: 0.95, depthTest: false });
function dashedBox(w, h, d) {
  const g = new THREE.EdgesGeometry(new THREE.BoxGeometry(w, h, d)); g.translate(0, h / 2, 0);
  const l = new THREE.LineSegments(g, dashMat); l.computeLineDistances(); l.renderOrder = 19; l.raycast = () => {}; l.userData.editorOnly = true; return l;
}
const LEGACY_MOVERS = new Set(['moving_platform', 'elevator', 'signal_platform']);
const ACTOR_CATS = new Set(['enemies', 'characters', 'mounts']);
const SOLID_CATS = new Set(['land', 'contraptions', 'obstacles', 'water']);
const _m4a = new THREE.Matrix4(), _m4b = new THREE.Matrix4(), _q = new THREE.Quaternion(), _qt = new THREE.Quaternion(), _v3 = new THREE.Vector3(), _s3 = new THREE.Vector3(1, 1, 1), _Y = new THREE.Vector3(0, 1, 0);
const handleMats = { face: new THREE.MeshBasicMaterial({ color: 0x31b6ff, depthTest: false, transparent: true }), corner: new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false, transparent: true }), hot: new THREE.MeshBasicMaterial({ color: 0xffd23f, depthTest: false, transparent: true }) };
const coneGeo = new THREE.ConeGeometry(0.17, 0.42, 14); coneGeo.translate(0, 0.42, 0);
const stalkGeo = new THREE.CylinderGeometry(0.035, 0.035, 0.3, 6); stalkGeo.translate(0, 0.15, 0);
const dotGeo = new THREE.BoxGeometry(0.22, 0.22, 0.22);
const beadGeo = new THREE.SphereGeometry(0.11, 8, 6);
const SHARED_GEOS = new Set([coneGeo, stalkGeo, dotGeo, beadGeo]);
// recompute a frozen holder's matrix and its whole subtree (see add())
// Where a carpet has no land under it there is no road. The editor still shows where it would run, so that it isn't lost
const lostMat = new THREE.LineDashedMaterial({ color: 0xffb020, dashSize: 0.6, gapSize: 0.45, transparent: true, opacity: 0.95 });
function lostRoad(line, home, id) {
  const pts = [], A = line.at; for (let i = 1; i < A.length; i++) { const a = A[i - 1], b = A[i]; if (!a.gone && !b.gone) continue; for (const k of [-1, 1]) for (const q of [a, b]) pts.push(new THREE.Vector3(...home([0, 1, 2].map((j) => q.p[j] + q.l[j] * q.h * k), [0, 1, 0])[0])); }
  const l = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), lostMat); let d = 0; const far = []; for (let i = 0; i < pts.length; i += 4) { const s = pts[i].distanceTo(pts[i + 1]); far.push(d, d + s, d, d + s); d += s; } l.geometry.setAttribute('lineDistance', new THREE.Float32BufferAttribute(far, 1)); l.raycast = () => {}; l.userData.partId = id; return l;
}
const lostLine = (laid) => ({ at: laid.fine.filter((_, i) => i % 4 === 0 || i === laid.fine.length - 1).map((q) => ({ p: q.p, l: [0, 0, 0], h: 0, gone: q.gone })) }); // (a line has one edge)
function touch(o) { o.updateMatrix(); o.updateMatrixWorld(true); }
const def_ = (ed, part) => !!ed.defOf(part)?.joins;
export class EditorScene {
  constructor(scene, registry, kit) {
    this.scene = scene; this.registry = registry; this.kit = kit;
    this.root = new THREE.Group(); this.root.name = 'editor-root'; scene.add(this.root);
    this.partsGroup = new THREE.Group(); this.root.add(this.partsGroup);
    // W5 perf: part holders are static and re-touched explicitly when they move (applyXform / anims), so the per-frame
    // scene.updateMatrixWorld() must not walk the 20k+ meshes of a big level. Only live editor gizmos are refreshed.
    this.partsGroup.matrixAutoUpdate = false;
    this.partsGroup.updateMatrixWorld = function () { if (!this.parent?.visible) return; for (const hd of this.children) for (const c of hd.children) if (c.userData.liveGizmo) c.updateMatrixWorld(); };
    this.overlay = new THREE.Group(); this.root.add(this.overlay);
    this.entries = new Map(); // id -> {holder, model, gizmo, part}
    this.pickables = [];
    this.showGizmos = true;
    // ground (y=0) + layer grid
    const plane = new THREE.PlaneGeometry(400, 400); plane.rotateX(-Math.PI / 2);
    this.groundMat = gridMat({ near: 18, far: 70, line: 0xffffff, major: 0xffffff, base: 0xeaf6ff, baseA: 0.2, lineA: 0.35, majorA: 0.6 });
    this.ground = new THREE.Mesh(plane, this.groundMat); this.ground.position.y = 0.003; this.ground.renderOrder = -1; this.root.add(this.ground);
    this.layerMat = gridMat({ near: 10, far: 38, line: 0xfff3b0, major: 0xffd23f, base: 0xfff6cc, baseA: 0.05, lineA: 0.55, majorA: 0.85 });
    this.layerGrid = new THREE.Mesh(plane, this.layerMat); this.layerGrid.visible = false; this.layerGrid.renderOrder = -1; this.root.add(this.layerGrid);
    this.layerY = 0;
    // selection / hover
    this.selFrames = new THREE.Group(); this.overlay.add(this.selFrames);
    this.hoverFrame = null;
    // ghosts
    this.ghostGroup = new THREE.Group(); this.overlay.add(this.ghostGroup);
    this.ghostProto = null; this.ghostType = null; this.ghostInvalid = false; this.ghostKey = '';
    this.t = 0;
  }
  // ---------- part meshes ----------
  defOf(part) { return this.registry.getDef(part.type); }
  sizeOf(part) { const s = defSize(this.defOf(part), part); const sc = part.scale || [1, 1, 1]; return [s[0] * sc[0], s[1] * sc[1], s[2] * sc[2]]; }
  buildModel(part) {
    const def = this.defOf(part);
    let m = null;
    try {
      if (def?.repeatMesh && !part.props?.$hidden) {
        const cache = this.terrainTemplates ||= new Map();
        const key = JSON.stringify([part.type,part.scale,part.props,def.meshVariant?.(part)]);
        m = cache.get(key)?.clone();
        if (!m) {
          m = def.buildMesh(part,this.kit);
          if (cache.size<256) {
            m.traverse(n=>{ if (n.geometry) n.geometry.userData.editorTemplate=true; });
            cache.set(key,m.clone());
          }
        }
      } else m = def?.buildMesh?.(part.type === 'start' && !part.props?.who && this.hero ? { ...part, props: { ...part.props, who: this.hero() } } : part, this.kit, ...(following(part) ? [this.around(), (t) => this.registry.getDef(t)] : [])) || null; // in an area, the main area's hero
    } catch (e) { console.warn('buildMesh failed for', part.type, e); }
    if (!m) { m = this.kit.box(1, 1, 1, def ? 0xb9c2cf : 0xff4fd8); }
    dress(m,part.props?.$look,false,def,part);
    // $hidden = starts hidden in play (appears by a rule): a see-through ghost with a dashed outline, never confused with editor-hide
    if (part.props?.$hidden) {
      ghostify(m, 0.34, 0x2a1450);
      const [w, h, d] = defSize(def, part); const box = dashedBox(w + 0.06, h + 0.06, d + 0.06); if (def?.baseFor) box.position.set(...def.baseFor(part)); box.position.y -= 0.03; const g = new THREE.Group(); g.add(m, box); m = g;
    }
    return m;
  }
  // A Gravity Shape that follows what it is put round is drawn in the shape of that, and drawn again once those pieces have changed
  around() { return [...this.entries.values()].map((e) => e.part); }
  followKey(part, all = this.around()) { return followKey(part, all, (t) => this.registry.getDef(t)); }
  syncFollowers() {
    if (!this.followAt || performance.now() - this.followAt < 160) return; this.followAt = 0;
    let all; for (const e of [...this.entries.values()]) if (following(e.part)) {
      if (this.followKey(e.part, all ||= this.around()) !== e.follows) { this.add(e.part); this.followAt = 0; }
    }
  }
  buildGizmo(part) {
    const def = this.defOf(part); let g = null;
    try { g = def?.editorGizmo?.(part, this.kit) || null; } catch (e) { console.warn('editorGizmo failed for', part.type, e); }
    // $ai previews (V1-10): ghost route with one tick per second, sentry cone, guard / leash rings
    if (part.props?.$ai) { try { const a = aiGizmo(part); if (a?.children?.length) { g = g || new THREE.Group(); g.add(a); } } catch (e) { console.warn('aiGizmo failed for', part.type, e); } }
    if (part.props?.$inside && holdsAny(insideOf(def, part.props))) { g = g || new THREE.Group(); g.add(insideBadge(part, defSize(def, part)[1])); }
    return g;
  }
  applyXform(obj, part) {
    obj.position.set(part.pos[0], part.pos[1], part.pos[2]);
    obj.rotation.set(0, partYaw(part), 0);
    const s = part.scale || [1, 1, 1]; obj.scale.set(s[0] || 1, s[1] || 1, s[2] || 1);
    touch(obj);
  }
  add(part) {
    this.remove(part.id);
    const holder = new THREE.Group(); holder.userData.partId = part.id;
    const model = this.buildModel(part); model.userData.partId = part.id;
    holder.matrixAutoUpdate = false;
    model.traverse((o) => { o.userData.partId = part.id; });
    holder.add(model);
    const gizmo = this.buildGizmo(part); if (gizmo) { gizmo.userData.liveGizmo = true; gizmo.visible = this.showGizmos; gizmo.traverse((o) => { o.raycast = () => {}; o.castShadow = false; }); holder.add(gizmo); }
    this.applyXform(holder, part);
    this.partsGroup.add(holder);
    const prev = this.state?.get(part.id);
    const entry = { holder, model, gizmo, part, sig: this.sig(part), builtAt: performance.now(), dirty: false, box: new THREE.Box3(), boxDirty: true, hidden: !!prev?.hidden, locked: !!prev?.locked };
    if (entry.hidden) holder.visible = false;
    if (following(part)) entry.follows = this.followKey(part);
    this.entries.set(part.id, entry); this.previewDirty = true; this.followAt = this.landAt = performance.now(); this.motionDirty = true;
    (this.mergeQ ||= []).push(entry); // R4-A: merged into few draw calls shortly after (see flushMerges)
    this.pickablesDirty = true; this.pickGen = (this.pickGen || 0) + 1;
    this._depthAt = performance.now(); this.unjoin(part.id, def_(this, part));
  }
  // fx_overlap: overlapping parts get deterministic depth sinks (gfx/depthOrder.js), re-solved shortly after edits settle
  syncDepth() {
    this._depthAt = 0; const seq = (this._seq ||= new Map()); const items = [];
    for (const [id, e] of this.entries) { if (e.hidden) continue; if (!seq.has(id)) seq.set(id, (this._seqN = (this._seqN || 0) + 1)); items.push({ obj: e.holder, box: this.boxFor(e), order: seq.get(id), road: !!e.part.type?.startsWith?.('kt_') }); }
    try { return assignDepthOrder(items, { pad: 0.02 }); } catch (err) { console.warn('[editor] depth order', err); return null; }
  }
  // world AABB of a part's model (cached; recomputed after moves). Used to cull raycasts in big levels.
  boxFor(e) {
    if (e.boxDirty) { e.holder.updateMatrixWorld(true); e.box.setFromObject(e.model); if (e.box.isEmpty()) e.box.setFromCenterAndSize(e.holder.position, _one); e.box.expandByScalar(0.02); e.boxDirty = false; }
    return e.box;
  }
  // keep only models whose bounding box the ray hits (cheap pre-pass before the per-triangle raycast)
  cullForRay(ray, models, far = Infinity) {
    if (models.length < 40) return models;
    const out = []; const v = new THREE.Vector3();
    for (const m of models) { const e = this.entries.get(m.userData.partId); if (!e) { out.push(m); continue; } const b = this.boxFor(e); if (b.containsPoint(ray.origin) || (ray.intersectBox(b, v) && v.distanceTo(ray.origin) <= far)) out.push(m); }
    return out;
  }
  // models whose bounding box overlaps an XZ rectangle and starts below `maxY`
  cullForColumn(models, x0, x1, z0, z1, maxY = Infinity) {
    if (models.length < 40) return models;
    const out = [];
    for (const m of models) { const e = this.entries.get(m.userData.partId); if (!e) { out.push(m); continue; } const b = this.boxFor(e); if (b.max.x >= x0 && b.min.x <= x1 && b.max.z >= z0 && b.min.z <= z1 && b.min.y <= maxY) out.push(m); }
    return out;
  }
  // what the mesh depends on: editor-only '$' keys ($lock, $layer, $group, $pid, $tags, $order) never force a rebuild
  sig(p) { const pr = p.props || {}; let props = pr; for (const k of SIG_SKIP) if (k in pr) { props = { ...pr }; for (const q of SIG_SKIP) delete props[q]; break; } return JSON.stringify([p.type, props, p.scale]); }
  remove(id) {
    const e = this.entries.get(id); if (!e) return; this.unjoin(id, def_(this, e.part));
    this.partsGroup.remove(e.holder); disposeTree(e.holder); this.entries.delete(id); this.pickablesDirty = true; this.pickGen = (this.pickGen || 0) + 1; this._depthAt = this.followAt = this.landAt = performance.now();
    this.previewDirty = true; this.motionDirty = true;
  }
  change(part) {
    const e = this.entries.get(part.id); if (!e) return this.add(part);
    if (def_(this, part)) this.unjoin(part.id, true);
    this.followAt = this.landAt = performance.now();
    // geometry depends on props/scale for many defs (texture tiling on scaled land): rebuild when they changed,
    // throttled while a slider / gizmo drag streams changes (the holder scale keeps the size right meanwhile)
    if (e.sig !== this.sig(part)) {
      const now = performance.now();
      if (now - (e.builtAt || 0) > 110) return this.add(part);
      e.part = part; e.dirty = true; e.boxDirty = true; this.applyXform(e.holder, part); return;
    }
    // pure move (same yaw / scale / mesh): shift the cached picking box instead of re-measuring the model (big-level drags)
    const o = e.part; const sameTurn = o && (o.rot || 0) === (part.rot || 0) && (o.yaw || 0) === (part.yaw || 0) && o.scale?.[0] === part.scale?.[0] && o.scale?.[1] === part.scale?.[1] && o.scale?.[2] === part.scale?.[2];
    const lp = e.holder.position, dx = part.pos[0] - lp.x, dy = part.pos[1] - lp.y, dz = part.pos[2] - lp.z;
    this.applyXform(e.holder, part); e.part = part;
    if (sameTurn && !e.boxDirty && !e.anim) e.box.translate(_v3.set(dx, dy, dz)); else e.boxDirty = true;
    if (e.anim || this.previewOn) this.previewDirty = true;
    this.motionDirty = true; this._depthAt = performance.now();
  }
  flushDirty(force = false) {
    if (!force && !this.anyDirty()) return;
    const now = performance.now();
    for (const e of [...this.entries.values()]) if (e.dirty && (force || now - e.builtAt > 110)) this.add(e.part);
  }
  anyDirty() { for (const e of this.entries.values()) if (e.dirty) return true; return false; }
  boxOf(ids) {
    const box = new THREE.Box3();
    for (const id of ids) { const e = this.entries.get(id); if (e) box.union(this.boxFor(e)); }
    return box;
  }
  reset(parts) { this.finishAnims(); for (const id of [...this.entries.keys()]) this.remove(id); for (const p of parts) this.add(p); }
  // ---------- micro-animations: drop-in bounce on place, shrink-poof on delete ----------
  popIn(id, delay = 0) {
    const e = this.entries.get(id); if (!e) return;
    (this.anims ||= []).push({ kind: 'in', holder: e.holder, id, t: -delay, dur: 0.34, base: e.holder.scale.clone(), y: e.holder.position.y });
    e.holder.scale.multiplyScalar(0.001); touch(e.holder);
  }
  removeAnimated(id) {
    const e = this.entries.get(id); if (!e) return; this.unjoin(id, def_(this, e.part));
    this.entries.delete(id); this.followAt = this.landAt = performance.now(); this.pickablesDirty = true; this.pickGen = (this.pickGen || 0) + 1; this.previewDirty = true; this.motionDirty = true;
    e.holder.traverse((o) => { o.raycast = () => {}; });
    (this.anims ||= []).push({ kind: 'out', holder: e.holder, id, t: 0, dur: 0.18, base: e.holder.scale.clone(), y: e.holder.position.y });
  }
  stepAnims(dt) {
    const A = this.anims; if (!A?.length) return;
    for (let i = A.length - 1; i >= 0; i--) {
      const a = A[i]; a.t += dt; const H = a.holder;
      if (a.kind === 'in') {
        const e = this.entries.get(a.id);
        if (!e || e.holder !== H) { A.splice(i, 1); continue; }
        if (a.t < 0) continue;
        e.boxDirty = true;
        const k = Math.min(1, a.t / a.dur), c1 = 2.4, c3 = c1 + 1, u = k - 1;
        const f = 0.25 + 0.75 * (1 + c3 * u * u * u + c1 * u * u); // ease-out-back
        const sq = 1 + Math.sin(k * Math.PI) * 0.08; // squash: a touch wider while landing
        H.scale.set(a.base.x * f * sq, a.base.y * f / sq, a.base.z * f * sq);
        H.position.y = a.y + (1 - k) * (1 - k) * 0.7;
        if (k >= 1) { H.scale.copy(a.base); H.position.y = a.y; A.splice(i, 1); }
        touch(H);
      } else {
        const k = Math.min(1, a.t / a.dur), f = 1 - k * k;
        H.scale.set(a.base.x * (1 + k * 0.25) * f + 1e-4, a.base.y * f + 1e-4, a.base.z * (1 + k * 0.25) * f + 1e-4); H.position.y = a.y + k * 0.25; touch(H);
        if (k >= 1) { this.partsGroup.remove(H); disposeTree(H); A.splice(i, 1); }
      }
    }
  }
  finishAnims() {
    for (const a of this.anims || []) { if (a.kind === 'out') { this.partsGroup.remove(a.holder); disposeTree(a.holder); } else { a.holder.scale.copy(a.base); a.holder.position.y = a.y; touch(a.holder); } }
    if (this.anims) this.anims.length = 0;
  }
  getPickables() {
    if (this.pickablesDirty) { const out = []; for (const e of this.entries.values()) if (!e.hidden && !e.locked && !e.pass) out.push(e.model); this.pickables = out; this.pickablesDirty = false; }
    return this.pickables;
  }
  // p2_tabpick: the `pass` volumes (drawn, see-through for clicks): Editor.hitPart picks one only where no part inside it is hit
  passPickables() { const out = []; for (const e of this.entries.values()) if (e.pass && !e.hidden && !e.locked) out.push(e.model); return out; }
  setGizmosVisible(v) { this.showGizmos = v; for (const e of this.entries.values()) if (e.gizmo) e.gizmo.visible = v; }
  // ---------- grid ----------
  setLayer(y) { this.layerY = y; this.layerGrid.position.y = y + 0.004; this.layerGrid.visible = Math.abs(y) > 1e-3; this.groundMat.uniforms.uLineA.value = this.layerGrid.visible ? 0.16 : 0.35; this.groundMat.uniforms.uMajorA.value = this.layerGrid.visible ? 0.3 : 0.6; }
  // ---------- selection ----------
  frameFor(part, color, t, op) {
    const [w, h, d] = this.sizeOf(part);
    const f = makeFrame(w + 0.08, h + 0.08, d + 0.08, color, t, op);
    f.position.set(...partBase(this.defOf(part), part)); f.position.y -= 0.04; f.rotation.y = partYaw(part);
    return f;
  }
  setSelection(parts) {
    // frames are cached per part (size key) and only re-placed when parts move: a 40-part drag no longer rebuilds 480 meshes a frame
    const cache = (this.frameCache ||= new Map());
    if (parts.length > 48) {
      // big selections: one frame around the whole group (thousands of per-part frames would stall the editor)
      for (const f of cache.values()) f.visible = false;
      const b = this.boxOf(parts.map((p) => p.id));
      const key = b.isEmpty() ? '' : [b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z].map((v) => v.toFixed(2)).join(',');
      if (key !== this.bigKey) {
        this.bigKey = key; if (this.bigFrame) { this.selFrames.remove(this.bigFrame); this.bigFrame = null; }
        if (key) { const f = makeFrame(b.max.x - b.min.x + 0.2, b.max.y - b.min.y + 0.2, b.max.z - b.min.z + 0.2, 0xffb21a, 0.12, 0.95); f.position.set((b.min.x + b.max.x) / 2, b.min.y - 0.1, (b.min.z + b.max.z) / 2); this.selFrames.add(f); this.bigFrame = f; }
      }
    } else {
      if (this.bigFrame) { this.selFrames.remove(this.bigFrame); this.bigFrame = null; this.bigKey = ''; }
      const want = new Set();
      for (const p of parts) {
        const [w, h, d] = this.sizeOf(p); const k = p.id + ':' + w.toFixed(3) + ',' + h.toFixed(3) + ',' + d.toFixed(3); want.add(k);
        let f = cache.get(k);
        if (!f) { f = makeFrame(w + 0.08, h + 0.08, d + 0.08, 0xffb21a, 0.075, 0.95); f.userData.pid = p.id; cache.set(k, f); this.selFrames.add(f); }
        const def = this.defOf(p); f.userData.localBase = def?.baseFor?.(p);
        f.visible = !this.entries.get(p.id)?.hidden; f.position.set(...partBase(def, p)); f.position.y -= 0.04; f.rotation.y = partYaw(p);
      }
      for (const [k, f] of cache) if (!want.has(k)) { this.selFrames.remove(f); cache.delete(k); }
    }
    this.selParts = parts;
  }
  refreshSelection() { if (this.selParts) this.setSelection(this.selParts); }
  setHover(part, color = 0xffffff) {
    if (this.hoverFrame) { this.overlay.remove(this.hoverFrame); this.hoverFrame = null; }
    if (part) { this.hoverFrame = this.frameFor(part, color, 0.045, 0.7); this.overlay.add(this.hoverFrame); }
  }
  // ---------- ghosts ----------
  setGhostType(def, part) {
    const art = def?.id === 'polygon_decor' && part?.props?.$art;
    const key = def ? def.id + JSON.stringify(art ? part.props.$look : part?.props || {}) + JSON.stringify(part?.scale || []) : '';
    if (key === this.ghostKey && art === this.ghostArt) return;
    this.ghostKey = key; this.ghostArt = art;
    this.clearGhosts();
    if (this.ghostProto) { disposeTree(this.ghostProto, true); this.ghostProto = null; }
    this.ghostMats = []; this.ghostFp = null;
    if (!def) return;
    const unit = new THREE.Group();
    let model; try { model = def.buildMesh?.(part, this.kit); } catch (e) { model = null; }
    if (!model) model = this.kit.box(1, 1, 1, 0xb9c2cf);
    if (def.id === 'polygon_decor') dress(model, part?.props?.$look);
    const good = new Map();
    model.traverse((o) => {
      o.raycast = () => {};
      if (o.isMesh || o.isLine || o.isPoints) {
        o.castShadow = false; o.receiveShadow = false;
        const src = Array.isArray(o.material) ? o.material[0] : o.material;
        if (!src) return;
        if (!good.has(src)) { const c = src.clone(); c.transparent = true; c.opacity = Math.min(src.opacity ?? 1, 0.72); c.depthWrite = false; if (c.emissive) c.emissive.set(0x10304a); good.set(src, c); }
        o.material = good.get(src);
      }
    });
    this.ghostMats = [...good.values()].map((m) => ({ m, color: m.color ? m.color.clone() : null, emissive: m.emissive ? m.emissive.clone() : null }));
    const s = defSize(def, part); const sc = part?.scale || [1, 1, 1];
    const fpGeo = new THREE.PlaneGeometry(s[0] * sc[0], s[2] * sc[2]); fpGeo.rotateX(-Math.PI / 2);
    const fpMat = new THREE.MeshBasicMaterial({ color: 0x3fd0ff, transparent: true, opacity: 0.45, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const fp = new THREE.Mesh(fpGeo, fpMat); fp.position.y = 0.02; fp.raycast = () => {}; fp.renderOrder = 5;
    const fpEdge = new THREE.LineSegments(new THREE.EdgesGeometry(fpGeo), new THREE.LineBasicMaterial({ color: 0x3fd0ff, transparent: true, opacity: 0.9 }));
    fpEdge.position.y = 0.025; fpEdge.raycast = () => {};
    // facing arrow: sits just in front of the footprint so the rotation is always readable
    const D = s[2] * sc[2], W = s[0] * sc[0], aw = Math.min(1.1, Math.max(0.55, W * 0.35));
    const shape = new THREE.Shape(); shape.moveTo(-aw * 0.28, 0); shape.lineTo(aw * 0.28, 0); shape.lineTo(aw * 0.28, 0.35); shape.lineTo(aw * 0.6, 0.35); shape.lineTo(0, 0.95); shape.lineTo(-aw * 0.6, 0.35); shape.lineTo(-aw * 0.28, 0.35); shape.closePath();
    const aGeo = new THREE.ShapeGeometry(shape); aGeo.rotateX(Math.PI / 2);
    const aMat = new THREE.MeshBasicMaterial({ color: 0x3fd0ff, transparent: true, opacity: 0.95, depthTest: false, depthWrite: false, side: THREE.DoubleSide });
    const arrow = new THREE.Mesh(aGeo, aMat); arrow.position.set(0, 0.06, D / 2 + 0.15); arrow.renderOrder = 25; arrow.raycast = () => {};
    if (def.baseFor) {
      const base = new THREE.Vector3(...def.baseFor(part)).multiply(new THREE.Vector3(...sc));
      for (const obj of [fp, fpEdge, arrow]) obj.position.add(base);
      // The outer group receives the editor pulse. Keep the placed scale on
      // a separate inner group so the pulse cannot flatten an unequal stretch.
      model.scale.set(...sc); model = new THREE.Group().add(model);
    }
    unit.add(model, fp, fpEdge, arrow);
    this.ghostFp = { fpMat, edgeMat: fpEdge.material, arrowMat: aMat };
    this.ghostProto = unit; this.ghostInvalid = false;
  }
  clearGhosts() { this.showGhostFrames(null); this.dropLanding(); for (const c of [...this.ghostGroup.children]) this.ghostGroup.remove(c); }
  // placements: [{pos, rot, yaw}] ; invalid -> red
  showGhosts(placements, invalid = false) {
    if (!placements.length) { this.showGhostFrames(null); this.dropLanding(); }
    const proto = this.ghostProto; if (!proto) return this.clearGhosts();
    if (invalid !== this.ghostInvalid) {
      this.ghostInvalid = invalid;
      for (const g of this.ghostMats) {
        if (g.color) { if (invalid) g.m.color.set(0xff5050); else g.m.color.copy(g.color); }
        if (g.emissive) { if (invalid) g.m.emissive.set(0x551111); else g.m.emissive.copy(g.emissive); }
      }
      this.ghostFp.fpMat.color.set(invalid ? 0xff4040 : 0x3fd0ff); this.ghostFp.edgeMat.color.set(invalid ? 0xff4040 : 0x3fd0ff); this.ghostFp.arrowMat.color.set(invalid ? 0xff4040 : 0x3fd0ff);
    }
    const kids = this.ghostGroup.children;
    while (kids.length < placements.length) this.ghostGroup.add(kids.length === 0 ? proto : proto.clone());
    while (kids.length > placements.length) this.ghostGroup.remove(kids[kids.length - 1]);
    placements.forEach((pl, i) => { const g = kids[i]; g.position.set(pl.pos[0], pl.pos[1], pl.pos[2]); g.rotation.set(0, partYaw(pl), 0); });
  }
  // outlines that show through everything, for a piece that may sit inside or behind another (held by the keys, or strictly on the
  // slice). boxes: [{pos: base centre, size: [w, h, d], yaw}], null = none. clash = amber: it would overlap a neighbour
  showGhostFrames(boxes, clash = false) {
    if (!boxes?.length) { if (this.ghostFrames) this.ghostFrames.visible = false; return; }
    const key = boxes[0].size.join() + clash;
    if (!this.ghostFrames) { this.ghostFrames = new THREE.Group(); this.overlay.add(this.ghostFrames); }
    const G = this.ghostFrames; G.visible = true;
    if (G.userData.key !== key) { G.clear(); G.userData.key = key; } // frames share one unit box and one material: nothing to dispose
    while (G.children.length < boxes.length) { const f = makeFrame(...boxes[0].size, clash ? 0xffa21a : 0x3fd0ff, clash ? 0.08 : 0.05, 0.9); f.traverse((o) => { o.raycast = () => {}; }); G.add(f); }
    G.children.forEach((f, i) => { const b = boxes[i]; f.visible = !!b; if (b) { f.position.set(...b.pos); f.rotation.y = b.yaw; } });
  }
  // the line under a floating piece, down to where it would land, with the distance. at: {pos: [x, y, z], to: y} or null
  // keep = ms it outlives the next pointer update (a piece moved with the keys)
  dropLanding() { if (performance.now() > (this.landingUntil || 0)) this.showLanding(null); }
  showLanding(at, keep = 0) {
    this.landingUntil = at && keep ? performance.now() + keep : 0;
    if (!at) { if (this.landing) this.landing.visible = false; return; }
    if (!this.landing) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthTest: false, depthWrite: false });
      const line = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1, 6).translate(0, 0.5, 0), mat), ring = new THREE.Mesh(new THREE.RingGeometry(0.16, 0.24, 24).rotateX(-Math.PI / 2), mat);
      const canvas = document.createElement('canvas'); canvas.width = 192; canvas.height = 64;
      const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true, depthTest: false, depthWrite: false, sizeAttenuation: false, toneMapped: false, fog: false }));
      label.material.map.colorSpace = THREE.SRGBColorSpace; label.center.set(1.08, 0.5); label.scale.set(0.105, 0.035, 1);
      this.landing = new THREE.Group(); this.landing.add(line, ring, label); this.overlay.add(this.landing);
      for (const o of [line, ring, label]) { o.renderOrder = 28; o.raycast = () => {}; }
      Object.assign(this.landing.userData, { line, label, canvas });
    }
    const G = this.landing, { line, label, canvas } = G.userData, gap = at.pos[1] - at.to, text = `${+gap.toFixed(2)} m`;
    G.visible = true; G.position.set(at.pos[0], at.to, at.pos[2]); line.scale.y = gap; label.position.y = gap / 2;
    if (G.userData.text === text) return; G.userData.text = text;
    const x = canvas.getContext('2d'); x.clearRect(0, 0, 192, 64); x.font = '800 38px system-ui, sans-serif'; x.textBaseline = 'middle';
    x.fillStyle = 'rgba(33,44,72,.88)'; x.beginPath(); const w = x.measureText(text).width + 32; x.roundRect(192 - w, 4, w, 56, 18); x.fill();
    x.fillStyle = '#fff'; x.fillText(text, 208 - w, 34); // on the line's left: the pointer's tag is on its right
    label.material.map.needsUpdate = true;
  }
  // "Test from here" preview pin
  setSpawnMarker(pos) {
    if (!this.spawnMarker) {
      const g = new THREE.Group(); const m = new THREE.MeshBasicMaterial({ color: 0x34c768, transparent: true, opacity: 0.9, depthTest: false });
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.09, 8, 32), m); ring.rotation.x = Math.PI / 2; ring.position.y = 0.05;
      const pin = new THREE.Mesh(new THREE.ConeGeometry(0.35, 0.9, 16), m); pin.rotation.x = Math.PI; pin.position.y = 1.6;
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 12), m); ball.position.y = 2.2;
      for (const o of [ring, pin, ball]) { o.renderOrder = 30; o.raycast = () => {}; g.add(o); }
      this.spawnMarker = g; this.overlay.add(g);
    }
    this.spawnMarker.visible = !!pos; if (pos) this.spawnMarker.position.copy(pos);
  }
  // R4-A render perf: once a part model has settled (not just rebuilt by a slider drag, not popping in), its meshes are
  // merged per look (gfx/actorBatch.js mergeStatic): a 2600-part level went from ~18000 to a few thousand draw calls.
  // Budgeted per frame; picking hits the merged meshes (same triangles, same partId).
  flushMerges(budgetMs = 4) {
    const q = this.mergeQ; if (!q?.length) return;
    const t0 = performance.now(), now = t0; let keep = 0;
    for (let i = 0; i < q.length; i++) {
      const e = q[i];
      if (this.entries.get(e.part.id) !== e || e.merged) continue;
      if (now - e.builtAt < 250 || e.dirty || e.anim || this.anims?.some((a) => a.holder === e.holder) || performance.now() - t0 > budgetMs) { q[keep++] = e; continue; }
      e.merged = true;
      try { mergeStatic(e.model); } catch (err) { console.warn('[editor] merge failed for', e.part.type, err); }
    }
    q.length = keep;
  }

  // ---------- touching terrain drawn as one shape (terrain/joins.js) ----------
  // The joined model hangs in its lead's model, whose own meshes (like every member's) are only hidden (userData.inJoin): picking, frames and boxes still
  // see each block. A block being moved or resized leaves its shape at once and joins again when it has been still for a moment.
  unjoin(id, joins) {
    this.roadsChanged(this.defOf(this.entries.get(id)?.part || {}));
    if (showsGroups(this.entries.get(id)?.part)) this.joinDirty = true; // which group it shows or hides may have changed
    if (!joins) return; (this.joinHot ||= new Map()).set(id, performance.now()); this.joinDirty = true;
    const s = this.joined?.get(id); if (s) this.dropJoin(s);
  }
  dropJoin(s) {
    s.model.removeFromParent(); s.model.traverse((o) => o.geometry?.dispose());
    for (const id of s.ids) { if (this.joined.get(id) === s) this.joined.delete(id); const e = this.entries.get(id); if (e) for (const o of e.model.children) { o.visible = true; delete o.userData.inJoin; } }
  }
  // A level that has just opened: its land waits for the pieces that are still loading or have yet to lie along their path, or it would all be worked out again
  opening() {
    if (this.joined?.size || !this.joinDirty) { this.openAt = 0; return false; } const now = performance.now(); this.openAt ||= now; if (now - this.openAt > 8000) return false;
    if (this.followAt || this.registry.isReady?.(this.level?.() || { parts: [] }) === false) { this.calm = 0; return true; } return ++this.calm < 3;
  }
  syncJoins(force = false) {
    if (!this.joinDirty) return; const now = performance.now(), hot = this.joinHot || new Map();
    if (!force) { for (const [id, t] of hot) if (now - t > 160 && !this.entries.get(id)?.dirty && !this.anims?.some((a) => a.id === id)) hot.delete(id); } else hot.clear();
    const still = hot.size + ':' + (this.joined?.size || 0); if (hot.size && still === this._joinStill) return; // nothing new came to rest
    this.joinDirty = hot.size > 0; const parts = []; for (const e of this.entries.values()) if (e.part && this.defOf(e.part)?.joins) parts.push(e.part);
    const at = new Map((this.level?.()?.parts || []).map((p, i) => [p.id, i])); parts.sort((a, b) => (at.get(a.id) ?? 1e9) - (at.get(b.id) ?? 1e9)); // in the order that play takes them in: then it finds this land ready made
    const skip = (p) => hot.has(p.id) || p.props?.$hidden || this.entries.get(p.id)?.hidden;
    const want = new Map((parts.length > 1 ? joinClusters(parts, (p) => this.defOf(p), { skip, fate: fatesOf(this.level?.(), (p) => this.defOf(p)) }) : []).map((c) => [c.sig, c])); this.joined ||= new Map();
    for (const s of new Set(this.joined.values())) { if (want.has(s.sig)) want.delete(s.sig); else this.dropJoin(s); }
    for (const c of want.values()) {
      const lead = this.entries.get(c.lead.id), ids = c.members.map((p) => p.id); let model;
      try { model = this.defOf(c.lead).buildMesh(c.lead, this.kit, c.blocks); } catch (err) { console.warn('[editor] terrain joins', err); continue; }
      dress(model, c.lead.props?.$look, false, this.defOf(c.lead), c.lead); model.name = 'joined'; model.userData.partId = c.lead.id;
      model.traverse((o) => { o.raycast = () => {}; o.userData.partId = c.lead.id; if (o.geometry) o.geometry.boundingBox = new THREE.Box3(); }); // an empty box: the lead still measures as itself
      const s = { sig: c.sig, ids, model };
      for (const id of ids) { const e = this.entries.get(id); if (!e.merged) { e.merged = true; try { mergeStatic(e.model); } catch (err) { console.warn('[editor] merge failed for', e.part.type, err); } } for (const o of e.model.children) { o.visible = false; o.userData.inJoin = true; } this.joined.set(id, s); }
      lead.model.add(model); touch(lead.holder);
    }
    this._joinStill = hot.size + ':' + this.joined.size;
  }

  // Water whose look goes by what lies under and around it (def.lieOn, parts/newWater.js) is told about the land again once an edit has settled.
  syncBeds() {
    if (!this.landAt || performance.now() - this.landAt < 220 || this.anims?.length) return; this.landAt = 0;
    const wet = [...this.entries.values()].filter((e) => this.defOf(e.part)?.lieOn); if (!wet.length) return; const all = [];
    for (const e of this.entries.values()) {
      if (e.hidden || e.part.props?.$hidden) continue; const def = this.defOf(e.part), p = e.part; if (!def?.colliders) continue; let list; try { list = [].concat(def.colliders(p) || []); } catch { continue; }
      const owner = { part: p, def, pos: e.holder.position, yaw: partYaw(p), scale: e.holder.scale, isWater: !!def.lieOn }; e.owner = owner; for (const d of list) if (d && (d.flags?.solid !== false || d.flags?.water)) all.push(new Collider(d, owner));
    }
    for (const e of wet) if (e.owner) try { this.defOf(e.part).lieOn(e.model, e.owner, all); } catch (err) { console.warn('[editor] water bed', err); }
  }
  // ---------- roads laid together (terrain/roads.js): junctions, carpets on the land ----------
  // Again whenever a road, or land that a road lies on, has changed and come to rest. Their own models are only hidden meanwhile
  roadsChanged(def) { if (def?.id === ROAD || def?.drawn || this.roadsOn && def?.category === 'land') this.roadDirty = true; }
  syncRoads(force = false) {
    if (!this.roadDirty || !force && (this.joinDirty || this.joinHot?.size)) return; const all = [...this.entries.values()], defOf = (p) => this.defOf(p);
    if (!force && all.some((e) => e.part && (e.dirty || this.anims?.some((a) => a.id === e.part.id)) && (isRoad(e.part) || this.defOf(e.part)?.drawn || isGround(e.part, this.defOf(e.part))))) return; // (land still popping in is not where it will be)
    this.roadDirty = false;
    const shown = all.filter((e) => e.part && !e.hidden && !e.part.props?.$hidden), parts = shown.map((e) => e.part); this.roadsOn = parts.some((p) => isRoad(p) || isCarpet(p, defOf(p)));
    const sig = roadSig(parts, defOf); if (sig === this.roadSig && !force && this.roadMade?.every((m) => m.parent?.parent)) return; this.dropRoads(); this.roadSig = sig; if (!this.roadsOn) return;
    const byPart = new Map(shown.map((e) => [e.part, e])), land = shown.filter((e) => isGround(e.part, defOf(e.part))); let roads, drawn; const planets = planetsOf(parts, defOf), rootsOf = (l) => () => l.map((e) => ({ owner: e, object: e.holder }));
    try { roads = layAll(parts, { defOf, fate: fatesOf(this.level?.(), defOf), planets, roots: rootsOf(land.filter((e) => isStill(e.part))) }); drawn = layDrawn(parts, { defOf, planets, placeOf, roots: rootsOf(land.filter((e) => isStill(e.part))) }); } catch (err) { console.warn('[editor] roads', err); return; }
    this.roads = new Map([...roads, ...drawn].map((r) => [r.part.id, r]));
    for (const r of drawn) { const e = byPart.get(r.part), look = r.part.props?.$look, g = new THREE.Group(); g.name = 'road-laid'; const home = homeOf(e.part.pos, partYaw(e.part), [0, 1, 2].map((k) => Math.abs(e.part.scale?.[k]) || 1)); let m = null; // the other carpets (terrain/laid.js)
      try { m = r.def.drawn.mesh(r.part, r.laid, { home, kit: this.kit }); } catch (err) { console.warn('[editor] carpet', r.part.type, err); } if (m) g.add(m); if (r.laid.gaps) g.add(lostRoad(lostLine(r.laid), home, r.part.id)); if (look) dress(g, look, false, r.def, r.part); g.traverse((o) => { o.userData.partId = r.part.id; });
      for (const o of e.model.children) if (o.visible) { o.visible = false; o.userData.inRoad = true; } e.merged = true; e.model.add(g); touch(e.holder); this.roadMade.push(g); }
    for (const r of roads) { if (r.alone) continue; const e = byPart.get(r.part), look = r.part.props?.$look, g = new THREE.Group(); g.name = 'road-laid'; e.holder.updateWorldMatrix(true, true);
      const home = homeOf(e.part.pos, partYaw(e.part), [0, 1, 2].map((k) => Math.abs(e.part.scale?.[k]) || 1));
      for (const piece of dressRoad(r)) { const m = piece.mesh(home); if (!m) continue; m.userData.partId = r.part.id; g.add(m); }
      if (r.line.carpet && r.line.at.some((q) => q.gone)) g.add(lostRoad(r.line, home, r.part.id)); if (look) dress(g, look, false, this.defOf(r.part), r.part); g.userData.partId = r.part.id;
      for (const o of e.model.children) if (o.visible) { o.visible = false; o.userData.inRoad = true; } e.merged = true; e.model.add(g); touch(e.holder); this.roadMade.push(g); }
    const lines = roads.map((r) => r.line); for (const e of land) { mow(e.holder, lines); this.roadCut.push(e.holder); }
    this.pickablesDirty = true; this.pickGen = (this.pickGen || 0) + 1;
  }
  dropRoads() { for (const g of this.roadMade || []) { for (const o of g.parent?.children || []) if (o.userData.inRoad) { o.visible = true; delete o.userData.inRoad; } g.removeFromParent(); g.traverse((o) => o.geometry?.dispose()); } for (const h of this.roadCut || []) unmow(h); this.roadMade = []; this.roadCut = []; this.roads = new Map(); this.roadSig = ''; }

  // ---------- v3: editor state per part (hide / isolate / layers / lock) ----------
  // state: Map id -> {hidden, locked}; entries created later pick it up in add(). Returns true when anything changed.
  setPartStates(map) {
    this.state = map; let changed = false;
    for (const [id, e] of this.entries) {
      const st = map.get(id); const hd = !!st?.hidden, lk = !!st?.locked, ps = !!st?.pass;
      if (e.hidden !== hd) { e.hidden = hd; e.holder.visible = !hd; changed = true; this.landAt = performance.now(); this.unjoin(id, def_(this, e.part)); }
      if (e.locked !== lk) { e.locked = lk; changed = true; }
      if (!!e.pass !== ps) { e.pass = ps; this.pickablesDirty = true; this.pickGen = (this.pickGen || 0) + 1; }
    }
    if (changed) { this.pickablesDirty = true; this.pickGen = (this.pickGen || 0) + 1; this.motionDirty = true; if (this.selParts) this.setSelection(this.selParts); }
    return changed;
  }
  isHidden(id) { return !!this.entries.get(id)?.hidden; }
  isLocked(id) { return !!this.entries.get(id)?.locked; }
  // every visible model, locked or not (lock hover hint, surfaces)
  visibleModels() { const out = []; for (const e of this.entries.values()) if (!e.hidden) out.push(e.model); return out; }

  // ---------- v3: Preview clock ----------
  // opts: {settings, triggered (run movers that wait for a trigger / signal too)}. Rebuilt lazily when parts change.
  buildPreview(opts = {}) {
    this.stopPreviewPoses();
    this.previewOpts = opts; this.previewDirty = false;
    const tracks = new Map(); const pathCache = new Map();
    for (const e of this.entries.values()) if (e.part.type === TRACK_TYPE) { const n = trackName(e.part); if (n && !tracks.has(n)) tracks.set(n, e.part); }
    const trackFn = (name) => { name = String(name || '').trim(); if (!name) return null; if (pathCache.has(name)) return pathCache.get(name); const tp = tracks.get(name); let p = null; try { p = tp ? trackPathOf(tp) : null; } catch (err) { p = null; } pathCache.set(name, p); return p; };
    const bands = [...this.entries.values()].map((e) => e.part).filter((p) => p.type === BAND_TYPE);
    const list = []; const byId = new Map();
    for (const e of this.entries.values()) {
      const p = e.part, pr = p.props || {}, def = this.defOf(p);
      const raw = pr.$motion && typeof pr.$motion === 'object' ? pr.$motion : null;
      const spec0 = raw || (LEGACY_MOVERS.has(p.type) ? safe(() => legacyMotion(p)) : null);
      if (spec0) {
        const merged = { ...spec0 };
        if (merged.track) {
          const tp = tracks.get(String(merged.track).trim()); const tpr = tp?.props || {};
          if (tp) {
            if (merged.kind === undefined) merged.kind = 'path';
            for (const k of ['speed', 'mode', 'orient', 'ease', 'pause']) if (merged[k] === undefined && tpr[k] !== undefined && tpr[k] !== '') merged[k] = tpr[k];
            if (merged.period === undefined && merged.speed === undefined && tpr.lap > 0) merged.period = tpr.lap;
            if (merged.channel === undefined && tpr.channel) merged.channel = tpr.channel;
            if (merged.closed === undefined) merged.closed = !!trackFn(merged.track)?.closed;
          }
        }
        let sp; try { sp = normalizeMotion(merged); } catch (err) { continue; }
        const actor = ACTOR_CATS.has(def?.category);
        if (spec0.orient === undefined && sp.kind === 'swing') sp.orient = SOLID_CATS.has(def?.category) ? 'keep' : 'follow';
        if (spec0.orient === undefined && actor && ['path', 'line', 'wave'].includes(sp.kind)) sp.orient = 'follow';
        const base = { pos: [p.pos[0], p.pos[1], p.pos[2]], yaw: partYaw(p) };
        let E; try { E = makeEvaluator(sp, base, { track: trackFn, bend: bendOf(p, bands) }); } catch (err) { continue; }
        const waits = !!sp.startOn || sp.mode === 'onSignal' || !!sp.channel;
        const a = { e, kind: 'motion', sp, E, base, waits, raw, legacy: !raw, phase: sp.phase };
        list.push(a); byId.set(p.id, a);
      } else if (pr.$ai && typeof pr.$ai === 'object') {
        const s = normalizeAI(pr.$ai); if (!CLOCKWORK_MODES.includes(s.mode)) continue;
        const yaw = partYaw(p), home = { x: p.pos[0], y: p.pos[1], z: p.pos[2] };
        const fake = { home, homeYaw: yaw, yaw, pos: new THREE.Vector3(home.x, home.y, home.z), gravity: 0, body: { radius: 0.4 } };
        try { const b = new Behavior(fake, { ...pr.$ai, ledge: 'ignore', fly: true }, { time: 0, level: { settings: opts.settings || {} } }); b._init(); const a = { e, kind: 'ai', b, s, o: {} }; list.push(a); byId.set(p.id, a); } catch (err) { /* not previewable */ }
      }
    }
    // shared tracks: riders with no phase of their own are spread evenly (same layout as ctx.motion)
    const groups = new Map();
    for (const a of list) if (a.kind === 'motion' && a.sp.track && !(a.raw && a.raw.phase != null)) { const path = trackFn(a.sp.track); if (!path) continue; if (!groups.has(a.sp.track)) groups.set(a.sp.track, []); groups.get(a.sp.track).push(a); }
    for (const [name, riders] of groups) {
      const path = trackFn(name), L = path.length || 1, spread = tracks.get(String(name).trim())?.props?.spread !== false;
      const withS = riders.map((a) => ({ a, s: safe(() => path.nearest([a.base.pos[0], a.base.pos[1], a.base.pos[2]]).s) ?? 0 })).sort((x, y) => x.s - y.s);
      withS.forEach(({ a, s }, i) => {
        let ph = spread ? i / withS.length : s / L;
        if (spread && path.closed && withS.length) ph = withS[0].s / L + i / withS.length;
        if (a.sp.mode === 'pingpong' && !path.closed) ph *= 0.5;
        a.phase = ph;
      });
    }
    // rigid groups: other members of the leader's group ride along
    for (const a of list) if (a.kind === 'motion' && a.sp.rigid) {
      const gname = typeof a.sp.rigid === 'string' ? a.sp.rigid : partGroups(a.e.part)[0]; if (!gname) continue;
      a.followers = [];
      for (const e of this.entries.values()) if (e !== a.e && !byId.has(e.part.id) && partGroups(e.part).includes(gname)) {
        const fp = e.part; a.followers.push({ e, rel: new THREE.Vector3(fp.pos[0] - a.base.pos[0], fp.pos[1] - a.base.pos[1], fp.pos[2] - a.base.pos[2]), yaw0: partYaw(fp) });
      }
    }
    // tide (level settings) + parts that float on it
    const tide = opts.settings?.tide && typeof opts.settings.tide === 'object' ? opts.settings.tide : null;
    this.tideSpec = tide ? { low: fin(tide.low, -2), high: fin(tide.high, 2), period: Math.max(4, fin(tide.period, 60)), t0: tide.start === 'high' ? Math.max(4, fin(tide.period, 60)) / 2 : 0 } : null;
    if (this.tideSpec) {
      if (this.tideSpec.high < this.tideSpec.low) { const k = this.tideSpec.low; this.tideSpec.low = this.tideSpec.high; this.tideSpec.high = k; }
      for (const e of this.entries.values()) if (!byId.has(e.part.id) && (e.part.props?.floats === true || this.defOf(e.part)?.floats === true)) { const sz = this.sizeOf(e.part); list.push({ e, kind: 'float', y0: e.part.pos[1], draft: fin(e.part.props?.draft, Math.min(0.6, sz[1] * 0.35)), ph: Math.abs(Math.sin(e.part.pos[0] * 12.9898 + e.part.pos[2] * 78.233) * 43758.5453) % 6 }); }
    }
    this.previewList = list;
    return list;
  }
  previewCount() { return (this.previewList || []).filter((a) => a.kind !== 'motion' || !a.waits || this.previewOpts?.triggered).length + (this.tideSpec ? 1 : 0); }
  previewWaiting() { return (this.previewList || []).filter((a) => a.kind === 'motion' && a.waits).length; }
  // longest loop among the animated things (scrub bar length, min 10 s, max 10 min)
  previewLength() {
    let L = 0;
    for (const a of this.previewList || []) {
      if (a.kind === 'motion') { const T = a.E.T || 0; if (Number.isFinite(T)) L = Math.max(L, T + (a.sp.delay || 0)); }
      else if (a.kind === 'ai') L = Math.max(L, (a.b.cycle || 0) + (a.s.delay || 0));
    }
    if (this.tideSpec) L = Math.max(L, this.tideSpec.period);
    return Math.min(600, Math.max(10, Math.ceil(L * 10) / 10));
  }
  tideLevel(t) { const T = this.tideSpec; if (!T) return null; const k = 0.5 - 0.5 * Math.cos(((t + T.t0) / T.period) * Math.PI * 2); return T.low + (T.high - T.low) * k; }
  // world pose of a motion entry at preview time t -> {pos, yaw, tilt(THREE.Quaternion|null)}
  motionPose(a, t, out = { pos: [0, 0, 0], yaw: 0, tilt: null }) {
    const sp = a.sp, E = a.E; const o = a._o || (a._o = { pos: [0, 0, 0] });
    let tt;
    if (a.waits && !this.previewOpts?.triggered) tt = a.phase * (E.T || 0);
    else if (a.waits && sp.mode === 'onSignal' && E.tl && !E.tl.closed) { const T = E.T || 1; const u = Math.max(0, t - sp.delay) % (2 * T); tt = u <= T ? u : 2 * T - u; }
    else tt = Math.max(0, t - sp.delay) + a.phase * (E.T || 0);
    E.pose(tt, o);
    out.pos[0] = o.pos[0]; out.pos[1] = o.pos[1]; out.pos[2] = o.pos[2];
    let yaw = a.base.yaw + o.yawD;
    if ((sp.orient === 'follow' || sp.orient === 'bank') && o.tan && Math.hypot(o.tan[0], o.tan[2]) > 1e-4) yaw = Math.atan2(o.tan[0], o.tan[2]) + (+sp.yawOffset || 0) * Math.PI / 180;
    out.yaw = yaw;
    const tilt = o.tilt && (o.swingTilt ? sp.orient !== 'keep' || !(sp.radius > 0) : true) ? o.tilt : null;
    out.tilt = tilt ? (out._q || (out._q = new THREE.Quaternion())).set(tilt[0], tilt[1], tilt[2], tilt[3]) : null;
    return out;
  }
  // place a model so that its part sits at world pose (pos, yaw, tilt) while the holder stays at rest
  _poseModel(e, x, y, z, yaw, tilt) {
    const m = e.model;
    if (!e.anim) { m.updateMatrix(); e.anim = { m0: m.matrix.clone() }; m.matrixAutoUpdate = false; }
    _q.setFromAxisAngle(_Y, yaw); if (tilt) _q.multiply(tilt);
    const sc = e.part.scale || [1, 1, 1]; _s3.set(sc[0] || 1, sc[1] || 1, sc[2] || 1);
    _m4a.compose(_v3.set(x, y, z), _q, _s3);               // pose
    _m4b.copy(e.holder.matrix).invert();                     // rest^-1 (holder is a direct child of partsGroup at identity)
    m.matrix.multiplyMatrices(_m4b, _m4a).multiply(e.anim.m0);
    m.updateMatrixWorld(true); e.boxDirty = true;
  }
  _restModel(e) {
    if (!e.anim) return; const m = e.model; m.matrix.copy(e.anim.m0); m.matrix.decompose(m.position, m.quaternion, m.scale); m.matrixAutoUpdate = true; m.updateMatrixWorld(true); e.anim = null; e.boxDirty = true;
  }
  // t: preview seconds. skip: Set of part ids held at rest (being dragged). Rebuilds the list when parts changed.
  // ext: ids (Set / Map) that another layer poses itself (the Motion tool's live layer moves their holders): left alone here.
  setPreviewTime(t, { skip = null, settings, triggered, ext = null } = {}) {
    if (this.previewDirty || !this.previewList || (settings && settings !== this.previewOpts?.settings) || (triggered !== undefined && triggered !== this.previewOpts?.triggered)) this.buildPreview({ settings: settings ?? this.previewOpts?.settings, triggered: triggered ?? this.previewOpts?.triggered });
    this.previewOn = true; this.previewT = t;
    const pose = this._pose || (this._pose = { pos: [0, 0, 0], yaw: 0, tilt: null });
    const tideY = this.tideLevel(t);
    for (const a of this.previewList) {
      const e = a.e; if (this.entries.get(e.part.id) !== e) continue;
      if (skip?.has(e.part.id) || e.hidden) { this._restModel(e); if (a.followers) for (const f of a.followers) this._restModel(f.e); continue; }
      if (a.kind === 'motion') {
        if (ext?.has(e.part.id)) { this._restModel(e); if (a.followers) for (const f of a.followers) this._restModel(f.e); continue; }
        this.motionPose(a, t, pose); this._poseModel(e, pose.pos[0], pose.pos[1], pose.pos[2], pose.yaw, pose.tilt);
        if (a.followers?.length) {
          const yawD = pose.yaw - a.base.yaw; _qt.setFromAxisAngle(_Y, yawD);
          if (pose.tilt) { const by = new THREE.Quaternion().setFromAxisAngle(_Y, a.base.yaw); _qt.multiply(by).multiply(pose.tilt).multiply(by.invert()); }
          for (const f of a.followers) { if (skip?.has(f.e.part.id)) { this._restModel(f.e); continue; } const r = f.rel.clone().applyQuaternion(_qt); this._poseModel(f.e, pose.pos[0] + r.x, pose.pos[1] + r.y, pose.pos[2] + r.z, f.yaw0 + yawD, null); }
        }
      } else if (a.kind === 'ai') {
        const s = a.s, T = Math.max(0, t - (s.delay || 0)) + (s.phase || 0) * a.b.cycle; const o = a.b.evalPose(T, a.o);
        this._poseModel(e, o.x, o.y, o.z, Number.isFinite(o.yaw) ? o.yaw : partYaw(e.part), null);
      } else if (a.kind === 'float' && tideY != null) {
        const y = Math.max(a.y0, tideY - a.draft + Math.sin(t * 1.6 + a.ph) * 0.06); const p = e.part.pos; this._poseModel(e, p[0], y, p[2], partYaw(e.part), null);
      }
    }
    // tide sheet
    if (this.tideSpec) {
      if (!this.tidePlane) {
        const g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2);
        this.tidePlane = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0x3aa6e0, transparent: true, opacity: 0.42, depthWrite: false, side: THREE.DoubleSide }));
        this.tidePlane.renderOrder = 3; this.tidePlane.raycast = () => {}; this.tidePlane.scale.set(600, 1, 600); this.overlay.add(this.tidePlane);
      }
      this.tidePlane.visible = true; this.tidePlane.position.set(this._camT?.x || 0, tideY, this._camT?.z || 0);
    } else if (this.tidePlane) this.tidePlane.visible = false;
  }
  stopPreviewPoses() { for (const e of this.entries.values()) if (e.anim) this._restModel(e); if (this.tidePlane) this.tidePlane.visible = false; }
  stopPreview() { this.previewOn = false; this.stopPreviewPoses(); }

  // ---------- v3: motion routes ($motion / legacy movers / clockwork $ai) ----------
  // selParts: selected parts (bright, beads, end ghost); all: draw every route faintly (the "Paths and wires" layer eye)
  // ext: ids whose $motion route another layer draws (the Motion tool's route layer); extKey changes when that set does.
  setMotionOverlay(selParts = [], { all = true, settings, ext = null, extKey = '' } = {}) {
    const selKey = selParts.map((p) => p.id).join(',') + '|' + extKey;
    if (!this.motionDirty && selKey === this.motionSelKey && all === this.motionAll) return;
    this.motionDirty = false; this.motionSelKey = selKey; this.motionAll = all;
    if (!this.motionGroup) { this.motionGroup = new THREE.Group(); this.motionGroup.name = 'motion-routes'; this.overlay.add(this.motionGroup); }
    const G = this.motionGroup; for (const c of [...G.children]) { G.remove(c); if (c.userData.keep) continue; c.traverse((o) => { if (o.geometry && !SHARED_GEOS.has(o.geometry)) o.geometry.dispose?.(); if (o.isInstancedMesh) o.dispose?.(); }); }
    if (this.previewDirty || !this.previewList) this.buildPreview({ settings: settings ?? this.previewOpts?.settings, triggered: this.previewOpts?.triggered });
    const sel = new Set(selParts.map((p) => p.id)); const pose = { pos: [0, 0, 0], yaw: 0, tilt: null };
    let drawn = 0;
    for (const a of this.previewList || []) {
      if (a.kind === 'float') continue;
      const id = a.e.part.id, on = sel.has(id); if ((!all && !on) || a.e.hidden) continue;
      if (!on && drawn > 600) continue; drawn++;
      let pts = [], T = 0, beads = [];
      if (a.kind === 'motion') {
        if (ext?.has(id)) continue;
        if (a.sp.kind === 'spin' || (a.sp.kind === 'swing' && !(a.sp.radius > 0))) continue;
        T = a.E.T || 0; if (!(T > 0) || !Number.isFinite(T)) continue;
        const n = Math.max(24, Math.min(on ? 320 : 96, Math.ceil(T / 0.04)));
        const saveW = a.waits; a.waits = false; const savePh = a.phase; a.phase = 0;
        for (let i = 0; i <= n; i++) { this.motionPose(a, (i / n) * T + (a.sp.delay || 0), pose); pts.push(new THREE.Vector3(pose.pos[0], pose.pos[1] + 0.06, pose.pos[2])); }
        if (on) for (let tb = 0.5; tb < T - 0.01 && beads.length < 400; tb += 0.5) { this.motionPose(a, tb + (a.sp.delay || 0), pose); beads.push([pose.pos[0], pose.pos[1] + 0.06, pose.pos[2]]); }
        let ghostAt = null;
        if (on && (a.sp.kind === 'line' || (a.sp.kind === 'path' && !a.E.tl?.closed)) && a.E.tl) { this.motionPose(a, (a.E.tl.halfT || T / 2) + (a.sp.delay || 0) - 1e-3, pose); ghostAt = { pos: pose.pos.slice(), yaw: pose.yaw }; }
        a.waits = saveW; a.phase = savePh;
        if (ghostAt) {
          const gm = this._ghostOf(a.e); if (gm) { gm.position.set(...ghostAt.pos); gm.rotation.set(0, ghostAt.yaw, 0); const sc = a.e.part.scale || [1, 1, 1]; gm.scale.set(sc[0] || 1, sc[1] || 1, sc[2] || 1); G.add(gm); }
        }
      } else if (a.kind === 'ai') {
        if (!on) continue; // aiGizmo already draws every enemy route on the part itself
        T = a.b.cycle || 0; if (!(T > 0)) continue; const o = {};
        for (let tb = 0.5; tb < T && beads.length < 400; tb += 0.5) { a.b.evalPose(tb, o); beads.push([o.x, o.y + 0.1, o.z]); }
      }
      if (pts.length >= 2) {
        const geo = new THREE.BufferGeometry().setFromPoints(pts);
        const mat = on ? (this._routeMatOn ||= new THREE.LineBasicMaterial({ color: 0x2ee6c8, transparent: true, opacity: 0.98, depthTest: false })) : (this._routeMatOff ||= new THREE.LineBasicMaterial({ color: 0x7fe9da, transparent: true, opacity: 0.38, depthTest: false }));
        const line = new THREE.Line(geo, mat); line.renderOrder = on ? 22 : 18; line.raycast = () => {}; G.add(line);
        if (on) { // direction chevron at a quarter of the route
          const i = Math.floor(pts.length * 0.25), q0 = pts[i], q1 = pts[Math.min(pts.length - 1, i + 2)];
          if (q0 && q1 && q0.distanceToSquared(q1) > 1e-6) { const c = new THREE.Mesh(coneGeo, handleMats.face); c.scale.setScalar(0.9); c.position.copy(q0); c.quaternion.setFromUnitVectors(_Y, q1.clone().sub(q0).normalize()); c.renderOrder = 23; c.raycast = () => {}; G.add(c); }
        }
      }
      if (beads.length) {
        const im = new THREE.InstancedMesh(beadGeo, this._beadMat ||= new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false, transparent: true, opacity: 0.95 }), beads.length);
        const m = new THREE.Matrix4(); beads.forEach((b, i) => { m.makeTranslation(b[0], b[1], b[2]); im.setMatrixAt(i, m); }); im.renderOrder = 24; im.raycast = () => {}; G.add(im);
      }
    }
  }
  _ghostOf(e) {
    if (e._ghost && e._ghostSig === e.sig) return e._ghost;
    let m = null; try { m = this.defOf(e.part)?.buildMesh?.(e.part, this.kit) || null; } catch (err) { m = null; }
    if (!m) return null; ghostify(m, 0.3, 0x0a4a40); m.traverse((o) => { o.raycast = () => {}; o.renderOrder = 4; });
    const g = new THREE.Group(); g.add(m); g.userData.keep = true; e._ghost = g; e._ghostSig = e.sig; return g;
  }

  // ---------- v3: scale box gizmo (multi-select size, push / pull faces) ----------
  // frame = {pos:[x,y,z] (bottom centre), size:[w,h,d], yaw, axes:{x,y,z}, corners:bool} or null to hide
  showScaleBox(frame) {
    if (!frame) { if (this.scaleBox) this.scaleBox.visible = false; this.scaleFrame = null; return; }
    const key = JSON.stringify([frame.size.map((v) => +v.toFixed(3)), frame.axes, frame.corners]);
    if (!this.scaleBox || this.scaleBoxKey !== key) {
      if (this.scaleBox) { this.overlay.remove(this.scaleBox); this.scaleBox.traverse((o) => { if (o.geometry && ![coneGeo, stalkGeo, dotGeo].includes(o.geometry)) o.geometry.dispose(); }); }
      const [w, h, d] = frame.size; const g = new THREE.Group(); g.name = 'scale-box';
      const edges = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(w, h, d)), new THREE.LineBasicMaterial({ color: 0x31b6ff, transparent: true, opacity: 0.9, depthTest: false }));
      edges.position.y = h / 2; edges.renderOrder = 26; edges.raycast = () => {}; g.add(edges);
      this.handles = [];
      const face = (axis, sign) => {
        const n = new THREE.Group(); const dir = new THREE.Vector3(axis === 'x' ? sign : 0, axis === 'y' ? sign : 0, axis === 'z' ? sign : 0);
        n.position.set(axis === 'x' ? (sign * w) / 2 : 0, axis === 'y' ? (sign > 0 ? h : 0) : h / 2, axis === 'z' ? (sign * d) / 2 : 0);
        n.quaternion.setFromUnitVectors(_Y, dir);
        const st = new THREE.Mesh(stalkGeo, handleMats.face), cn = new THREE.Mesh(coneGeo, handleMats.face); cn.position.y = 0.26;
        for (const m of [st, cn]) { m.renderOrder = 27; m.userData.handle = { type: 'face', axis, sign }; }
        n.add(st, cn); n.userData.handleNode = true; g.add(n); this.handles.push(n);
      };
      for (const ax of ['x', 'y', 'z']) if (frame.axes[ax]) { face(ax, 1); face(ax, -1); }
      if (frame.corners) for (const sx of [-1, 1]) for (const sy of [0, 1]) for (const sz of [-1, 1]) {
        const n = new THREE.Group(); n.position.set((sx * w) / 2, sy * h, (sz * d) / 2);
        const m = new THREE.Mesh(dotGeo, handleMats.corner); m.renderOrder = 28; m.userData.handle = { type: 'corner', sx, sy: sy ? 1 : -1, sz }; n.add(m); n.userData.handleNode = true; g.add(n); this.handles.push(n);
      }
      this.scaleBox = g; this.scaleBoxKey = key; this.overlay.add(g);
    }
    this.scaleBox.visible = true; this.scaleBox.position.set(frame.pos[0], frame.pos[1], frame.pos[2]); this.scaleBox.rotation.set(0, frame.yaw || 0, 0);
    this.scaleFrame = frame; this._fitHandles();
  }
  _fitHandles() {
    if (!this.scaleBox?.visible || !this.camera) return;
    this.scaleBox.updateMatrixWorld(true);
    for (const n of this.handles || []) { n.getWorldPosition(_v3); const k = Math.max(0.35, Math.min(6, _v3.distanceTo(this.camera.position) * 0.062)); n.scale.setScalar(k); }
    this.scaleBox.updateMatrixWorld(true);
  }
  pickHandle(raycaster) {
    if (!this.scaleBox?.visible) return null; this._fitHandles();
    const hits = raycaster.intersectObjects(this.handles, true);
    for (const h of hits) if (h.object.userData.handle) return { ...h.object.userData.handle, point: h.point.clone() };
    return null;
  }
  // the point of the upward size arrow, in the world, or null
  topArrow() {
    if (!this.scaleBox?.visible) return null; const n = this.handles.find((h) => h.children.some((m) => m.userData.handle?.axis === 'y' && m.userData.handle.sign > 0));
    return n ? n.localToWorld(new THREE.Vector3(0, 0.65, 0)) : null;
  }
  hoverHandle(hd) {
    for (const n of this.handles || []) for (const m of n.children) { const u = m.userData.handle; const hot = hd && u && u.type === hd.type && u.axis === hd.axis && u.sign === hd.sign && u.sx === hd.sx && u.sy === hd.sy && u.sz === hd.sz; m.material = hot ? handleMats.hot : handleMats[u?.type === 'corner' ? 'corner' : 'face']; }
  }

  // ---------- v3: snap guides, flash ----------
  setGuides(segs) {
    if (!this.guides) { this.guides = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xff4fd8, transparent: true, opacity: 0.95, depthTest: false })); this.guides.renderOrder = 29; this.guides.raycast = () => {}; this.overlay.add(this.guides); }
    if (!segs?.length) { this.guides.visible = false; return; }
    const a = new Float32Array(segs.length * 6); segs.forEach((s, i) => a.set(s, i * 6));
    this.guides.geometry.dispose(); this.guides.geometry = new THREE.BufferGeometry(); this.guides.geometry.setAttribute('position', new THREE.BufferAttribute(a, 3)); this.guides.visible = true;
  }
  flash(ids, color = 0xffa630) {
    for (const id of ids) { const e = this.entries.get(id); if (!e) continue; const f = this.frameFor(e.part, color, 0.1, 1); f.children.forEach((b) => { b.material = b.material.clone(); }); this.overlay.add(f); (this.flashes ||= []).push({ f, t: 0 }); }
  }
  stepFlashes(dt) {
    const F = this.flashes; if (!F?.length) return;
    for (let i = F.length - 1; i >= 0; i--) { const x = F[i]; x.t += dt; const k = x.t / 0.7; const op = k < 0.5 ? 1 : Math.max(0, 1 - (k - 0.5) * 2); for (const b of x.f.children) b.material.opacity = op; if (k >= 1) { this.overlay.remove(x.f); for (const b of x.f.children) b.material.dispose(); F.splice(i, 1); } }
  }
  update(dt, cameraTarget) {
    this.t += dt;
    this.stepAnims(dt);
    this.flushDirty();
    this.flushMerges(); this.syncFollowers(); if (!this.opening()) { this.syncJoins(); this.syncRoads(); } this.syncBeds();
    if (this._depthAt && performance.now() - this._depthAt > 180) this.syncDepth();
    if (this.spawnMarker?.visible) this.spawnMarker.children[2].position.y = 2.2 + Math.sin(this.t * 5) * 0.15;
    this._camT = cameraTarget; this.stepFlashes(dt); this._fitHandles();
    this.groundMat.uniforms.uCenter.value.copy(cameraTarget); this.layerMat.uniforms.uCenter.value.copy(cameraTarget);
    const pulse = 0.75 + Math.sin(this.t * 5) * 0.2;
    for (const f of this.selFrames.children) for (const b of f.children) { b.material.opacity = pulse; break; }
    // selection frames follow the part while the Preview clock (or the Motion layer) poses it away from where it is placed
    if (this.frameCache && !this.bigFrame) for (const f of this.frameCache.values()) {
      if (!f.visible) continue; const entry = this.entries.get(f.userData.pid), H = entry?.holder; if (!H) continue;
      if (f.userData.localBase) {
        // A clock preview poses the model inside its resting holder. The
        // Motion tool instead poses the holder itself.
        f.position.set(...f.userData.localBase);
        if (entry.anim) {
          entry.model.getWorldQuaternion(f.quaternion);
          f.position.applyMatrix4(entry.model.matrixWorld);
        } else {
          f.quaternion.copy(H.quaternion);
          f.position.multiply(H.scale).applyQuaternion(H.quaternion).add(H.position);
        }
        f.position.add(_v3.set(0, -.04, 0).applyQuaternion(f.quaternion)); continue;
      }
      if (f.position.x !== H.position.x || f.position.y !== H.position.y - 0.04 || f.position.z !== H.position.z || !f.quaternion.equals(H.quaternion)) { f.position.set(H.position.x, H.position.y - 0.04, H.position.z); f.quaternion.copy(H.quaternion); }
    }
    if (this.ghostProto) { const s = 1 + Math.sin(this.t * 6) * 0.012; for (const g of this.ghostGroup.children) g.children[0]?.scale.setScalar(s); }
  }
  dispose() {
    for(const template of this.terrainTemplates?.values() || []) template.traverse(o=>o.geometry?.dispose());
    this.terrainTemplates?.clear();
    this.reset([]); this.clearGhosts(); if (this.ghostProto) disposeTree(this.ghostProto, true); this.scene.remove(this.root); }
}
// dispose geometries (materials from kit.mat are shared/cached so they are kept unless ownMats)
function safe(fn) { try { return fn(); } catch (e) { return null; } }
function fin(v, d) { return v !== null && v !== '' && v !== undefined && Number.isFinite(+v) ? +v : d; }
export function disposeTree(o, ownMats = false) {
  o.traverse((c) => {
    if (c.geometry && c.geometry !== unitBox && !c.geometry.userData?.editorTemplate) c.geometry.dispose?.();
    if (ownMats && c.material) for (const m of Array.isArray(c.material) ? c.material : [c.material]) m.dispose?.();
  });
}
