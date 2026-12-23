// R4-A (render perf). Generic draw-call merge for moving entities (actors, movers, pickups, the player model).
// Static scenery is already merged by play/staticBatch.js; this pass handles everything that has update() and is built
// from many small meshes. It never assumes anything about a part's code; it watches instead:
//   1. observe: a new entity is watched for OBSERVE renders and OBSERVE_MS; every node whose local matrix or visibility changes is marked
//      "moving" (an animated limb, a spinning wheel, a blinking eye).
//   2. merge: inside each entity, meshes with equivalent materials (gfx/materials.js materialKey: per-instance clones
//      of one look count as one) and only have non-moving nodes between them and
//      their nearest moving (or hidden) ancestor / the entity root are baked into ONE mesh added under that ancestor, so
//      the ancestor's animation still carries them. The originals stay in the scene graph (matrices, names, children,
//      code references all intact) but are taken off render layer 0 (no draw in the main or shadow pass).
//   3. validate (every render, before culling): if a merged original or a node between it and its anchor changes
//      (matrix, visible, parent, material, geometry, shadow flags, layers), the entity is restored the same frame
//      and re-observed; after MAX_PLANS restores the entity is left alone.
// Only opaque meshes with plain three.js or kit toon materials (no custom vertex shader, no contact AO), position /
// normal / uv / color attributes and no custom onBeforeRender are merged. Opt out: entity.noBatch, def.noBatch,
// object.userData.noBatch, material.userData.noBatch.
//   const ab = createActorBatcher(world, scene, {rig}) -> { stats, frame(), suspend(entity, on), inspect(), dispose() }   (frame() runs from scene.onBeforeRender)
//   V1-11 rig mode: see "rig mode" below (animated multi-mesh entities -> one skinned mesh per material bucket).
//   mergeStatic(root) -> merged meshes (one-off, no validation; for subtrees that never change, e.g. editor part models)
import * as THREE from 'three';
import { isKitShaded, materialKey, paletteMaterial } from './materials.js';

const OBSERVE = 8, OBSERVE_MS = 700, MAX_PLANS = 6, BUDGET_MS = 4, SCAN_EVERY = 20, TINY = 0.06;
const WARM_FRAMES = 240, WARM_BUDGET_MS = 14; // the first few seconds of a level are a loading phase: plan faster
const baseORB = THREE.Object3D.prototype.onBeforeRender;
const OK_ATTR = new Set(['position', 'normal', 'uv', 'color']);
const _m = new THREE.Matrix4(), _n = new THREE.Matrix3(), _s = new THREE.Vector3();

function eligible(o) {
  if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || o.isBatchedMesh || o.userData?.noBatch || o.userData?.actorBatch) return false;
  if (o.onBeforeRender !== baseORB || o.layers.mask !== 1) return false;
  const g = o.geometry, m = o.material;
  if (!g || !g.isBufferGeometry || !m || Array.isArray(m) || !g.attributes.position || !g.attributes.normal) return false;
  if (m.transparent || m.visible === false || m.wireframe || m.userData?.noBatch || m.userData?.tbAo > 0 || !isKitShaded(m)) return false;
  if (m.aoMap || m.lightMap || m.displacementMap) return false;
  for (const k in g.attributes) if (!OK_ATTR.has(k)) return false;
  if (g.morphAttributes && Object.keys(g.morphAttributes).length) return false;
  const n = g.index ? g.index.count : g.attributes.position.count;
  if (g.drawRange.start !== 0 || (g.drawRange.count !== Infinity && g.drawRange.count < n)) return false;
  return true;
}
// material state that can change at runtime without a new material object (colour tints, flashes, fades)
const MSIG = 16;
function matSig(S, i, m) {
  const o = i * MSIG, c = m.color, e = m.emissive;
  S[o] = c ? c.r : -1; S[o + 1] = c ? c.g : -1; S[o + 2] = c ? c.b : -1; S[o + 3] = e ? e.r : -1; S[o + 4] = e ? e.g : -1; S[o + 5] = e ? e.b : -1;
  S[o + 6] = m.emissiveIntensity ?? -1; S[o + 7] = m.opacity; S[o + 8] = m.transparent ? 1 : 0; S[o + 9] = m.visible ? 1 : 0; S[o + 10] = m.side;
  S[o + 11] = m.version; S[o + 12] = m.depthWrite ? 1 : 0; S[o + 13] = m.depthTest ? 1 : 0; S[o + 14] = m.colorWrite ? 1 : 0; S[o + 15] = m.wireframe ? 1 : 0;
}
const _sig = new Float64Array(MSIG);
function sameSig(S, i, m) { matSig(_sig, 0, m); const o = i * MSIG; for (let k = 0; k < MSIG; k++) if (_sig[k] !== S[o + k]) return false; return true; }
const tiny = (o) => {
  const g = o.geometry; if (!g.boundingSphere) g.computeBoundingSphere();
  o.matrixWorld.decompose(_v0, _q0, _s);
  return g.boundingSphere.radius * Math.max(Math.abs(_s.x), Math.abs(_s.y), Math.abs(_s.z)) < TINY;
};
const _v0 = new THREE.Vector3(), _q0 = new THREE.Quaternion();

// Merge the mergeable meshes under root (see header). skip(node): ignore that subtree; isBoundary(node): node may move,
// so meshes below it merge into a mesh parented to it. Results are pushed to out.{merged, hidden, shadowOff}.
function mergeTree(root, skip, isBoundary, out, track, stats) {
  const buckets = new Map(), mkeys = new Map();
  const walk = (n, anchor, path) => {
    for (const c of n.children) {
      if (skip(c)) continue;
      const boundary = isBoundary(c);
      const p = boundary ? null : path.concat(c);
      if (!boundary && eligible(c)) {
        let mk = mkeys.get(c.material); if (mk === undefined) mkeys.set(c.material, (mk = [materialKey(c.material), c.material.color ? materialKey(c.material, true) : null]));
        const pal = mk[1] && !mk[1].startsWith('u:'); // differently coloured pieces merge too (colour -> vertex colour)
        const k = anchor.id + '|' + (pal ? mk[1] : mk[0]) + '|' + c.receiveShadow + '|' + c.renderOrder;
        let b = buckets.get(k); if (!b) buckets.set(k, (b = { anchor, mat: c.material, key: pal ? mk[1] : mk[0], recv: c.receiveShadow, ro: c.renderOrder, list: [] }));
        b.list.push({ mesh: c, path: p, tiny: tiny(c), mk: mk[0] });
      }
      walk(c, boundary ? c : anchor, boundary ? [] : p);
    }
  };
  walk(root, root, []);
  for (const b of buckets.values()) {
    // tiny meshes (eyes, rivets, buttons) follow whichever shadow flag their bigger siblings use; on their own they
    // stop casting (their shadow is below a shadow-map texel or two and sits inside the body's shadow anyway)
    const big = b.list.filter((it) => !it.tiny), cast = big.filter((it) => it.mesh.castShadow), non = big.filter((it) => !it.mesh.castShadow);
    const lists = [{ cast: true, items: cast }, { cast: false, items: non }];
    for (const it of b.list) if (it.tiny) {
      const want = it.mesh.castShadow;
      const L = (want ? cast : non).length ? lists[want ? 0 : 1] : (want ? non : cast).length ? lists[want ? 1 : 0] : lists[1];
      L.items.push(it);
    }
    for (const L of lists) {
      if (L.items.length === 1) { const o = L.items[0].mesh; if (o.castShadow && !L.cast) { o.castShadow = false; out.shadowOff.push(o); } continue; }
      if (L.items.length < 2) continue;
      const one = L.items.every((it) => it.mk === L.items[0].mk);
      const mesh = merge(L.items, one ? L.items[0].mesh.material : paletteMaterial(b.mat, b.key), !one); if (!mesh) continue;
      mesh.castShadow = L.cast; mesh.receiveShadow = b.recv; mesh.renderOrder = b.ro; mesh.frustumCulled = L.items.every((it) => it.mesh.frustumCulled);
      b.anchor.add(mesh); mesh.updateMatrixWorld(true);
      out.merged.push(mesh);
      for (const it of L.items) { it.mesh.layers.mask = 0; out.hidden.push(it.mesh); if (track) for (const n of it.path) track.set(n, true); }
      if (stats) { stats.meshesIn += L.items.length; stats.meshesOut++; }
    }
  }
}


// ---- rig mode (V1-11): an animated entity (statue, NPC, enemy, the hero: anything with a node that moved during
// observation) is merged into ONE THREE.SkinnedMesh per material bucket instead of one merged mesh per moving node.
// Every mergeable mesh becomes a "bone": its vertices are baked in its own space with a skinIndex, and each frame the bone
// matrix is the mesh's world matrix (zero scale while it or an ancestor is hidden). So any later animation of any node
// (limbs, blinks, hops, swaps of visibility) is exact without a re-plan; only material / geometry / shadow-flag changes
// restore the originals. Bone matrices live in a float texture (three's default skinning path) shared by all buckets of
// the entity: a 25-piece animated character draws in 2-4 calls (and as many in the shadow pass) instead of ~25.
// Opt out per level with settings.noRig, per batcher with createActorBatcher(world, scene, {rig: false}).
const _bb = new THREE.Box3(), _tr = new THREE.Matrix4(), _ri = new THREE.Matrix4(), ZERO_M = new THREE.Matrix4().makeScale(0, 0, 0);
function rigAnchors(rec, skip) {
  // every mergeable mesh is its own bone (vertices in mesh space): any later matrix or visibility animation of any node,
  // seen during observation or not, is carried by the bone matrices and needs no re-plan
  const items = [];
  const walk = (n) => {
    for (const c of n.children) {
      if (skip(c) || !rec.index.has(c)) continue; // nested entity roots, our own meshes, nodes added after observation
      if (!c.visible && !rec.moving.has(c)) continue; // hidden and never toggled (spare outfits...): not drawn, not merged
      if ((rec.swaps.get(c) | 0) >= 2) { walk(c); continue; } // keeps swapping material / geometry (state rings): draws itself
      if (eligible(c)) items.push({ mesh: c, anchor: c, path: [] });
      walk(c);
    }
  };
  walk(rec.root);
  return items;
}
function mergeRig(rec, items, track, stats) {
  const root = rec.root; root.updateMatrixWorld(true);
  _ri.copy(root.matrixWorld).invert();
  const anchors = [...new Set(items.map((it) => it.anchor))], bone = new Map(anchors.map((a, i) => [a, i]));
  const toRootM = anchors.map((a) => new THREE.Matrix4().multiplyMatrices(_ri, a.matrixWorld));
  const proxies = anchors.map(() => { const o = new THREE.Object3D(); o.matrixAutoUpdate = false; o.matrixWorldAutoUpdate = false; return o; });
  const skeleton = new THREE.Skeleton(proxies, anchors.map(() => new THREE.Matrix4()));
  const buckets = new Map(), mkeys = new Map();
  for (const it of items) {
    const c = it.mesh;
    let mk = mkeys.get(c.material); if (mk === undefined) mkeys.set(c.material, (mk = [materialKey(c.material), c.material.color ? materialKey(c.material, true) : null]));
    const pal = mk[1] && !mk[1].startsWith('u:');
    const k = (pal ? mk[1] : mk[0]) + '|' + c.receiveShadow + '|' + c.renderOrder;
    let b = buckets.get(k); if (!b) buckets.set(k, (b = { mat: c.material, key: pal ? mk[1] : mk[0], recv: c.receiveShadow, ro: c.renderOrder, list: [] }));
    it.tiny = tiny(c); it.mk = mk[0]; b.list.push(it);
  }
  const box = new THREE.Box3();
  for (const b of buckets.values()) {
    const big = b.list.filter((it) => !it.tiny), cast = big.filter((it) => it.mesh.castShadow), non = big.filter((it) => !it.mesh.castShadow);
    const lists = [{ cast: true, items: cast }, { cast: false, items: non }];
    for (const it of b.list) if (it.tiny) { const L = cast.length ? lists[0] : non.length ? lists[1] : lists[it.mesh.castShadow ? 0 : 1]; L.items.push(it); }
    for (const L of lists) {
      if (L.items.length === 1) { const o = L.items[0].mesh; if (o.castShadow && !L.cast) { o.castShadow = false; rec.shadowOff.push(o); } continue; }
      if (!L.items.length) continue;
      const one = L.items.every((it) => it.mk === L.items[0].mk);
      box.makeEmpty();
      const mesh = merge(L.items, one ? L.items[0].mesh.material : paletteMaterial(b.mat, b.key), !one, { boneOf: (it) => bone.get(it.anchor), toRoot: (it) => _tr.copy(toRootM[bone.get(it.anchor)]), box });
      if (!mesh) continue;
      // shadow policy: unlit glow pieces (MeshBasicMaterial: gems, rings, eyes, lamps) never cast shadow-map shadows
      mesh.castShadow = L.cast && !mesh.material.isMeshBasicMaterial; mesh.receiveShadow = b.recv; mesh.renderOrder = b.ro;
      mesh.frustumCulled = L.items.every((it) => it.mesh.frustumCulled);
      mesh.bindMode = THREE.DetachedBindMode; mesh.bind(skeleton, new THREE.Matrix4()); // bones are root-relative
      // root-space bounds with room for the limbs to swing (frustum culling; computeBoundingSphere would skin every vertex)
      const sp = new THREE.Sphere(); box.getBoundingSphere(sp); sp.radius = sp.radius * 1.3 + 0.3; mesh.boundingSphere = sp;
      mesh.raycast = () => {}; // the originals stay the pick targets
      root.add(mesh); mesh.updateMatrixWorld(true);
      // All pieces must share one silhouette pass. Its colour and self-depth
      // uniforms remain owned by the player; only the vertex work is batched.
      const masks=L.items.map(it=>it.mesh.children.find(n=>n.userData.tbGhost));
      if(masks[0] && masks.every(g=>g?.material===masks[0].material)){
        const gh=new THREE.SkinnedMesh(mesh.geometry,masks[0].material);
        gh.bindMode=THREE.DetachedBindMode;gh.bind(skeleton,new THREE.Matrix4());
        gh.boundingSphere=sp;gh.frustumCulled=mesh.frustumCulled;
        gh.name='silhouette';gh.userData.tbGhost=true;gh.userData.noBatch=true;
        gh.raycast=mesh.raycast;gh.renderOrder=masks[0].renderOrder;
        gh.onBeforeRender=masks[0].onBeforeRender;
        let active=true;Object.defineProperty(gh,'visible',{get:()=>active && masks[0].visible && mesh.layers.mask!==0,set:v=>{active=v}});
        mesh.add(gh);gh.updateMatrixWorld(true);
        for(const g of masks)g.layers.mask=0;
        (rec.ghosts??=[]).push(...masks);
      }
      rec.merged.push(mesh);
      for (const it of L.items) { it.mesh.layers.mask = 0; rec.hidden.push(it.mesh); for (const n of it.path) track.set(n, true); }
      if (stats) { stats.meshesIn += L.items.length; stats.meshesOut++; }
    }
  }
  if (!rec.merged.length) { skeleton.dispose(); return false; }
  const R = rec.rig = { anchors, proxies, skeleton, root, dirty: true };
  // upload the bone texture only on frames where a bone actually changed (an entity that just walks around, or a statue
  // between idle beats, costs nothing: its root carries the whole skinned mesh)
  const upd = skeleton.update;
  skeleton.update = function () { if (R.dirty) { R.dirty = false; upd.call(this); } };
  rigPose(R);
  if (stats) { stats.rigs++; stats.bones += anchors.length; }
  return true;
}
// bone matrices = anchor world matrices; hidden anchors (or hidden ancestors up to the entity root) collapse to zero scale.
// Returns false when an anchor left the entity's subtree (re-parented elsewhere): the caller restores the originals.
function rigPose(R) {
  const A = R.anchors, P = R.proxies, root = R.root;
  if (Math.abs(root.matrixWorld.determinant()) < 1e-12) return true; // collapsed root: nothing is drawn anyway
  _ri.copy(root.matrixWorld).invert();
  for (let i = 0; i < A.length; i++) {
    let vis = true, n = A[i];
    for (; n && n !== root; n = n.parent) if (!n.visible) vis = false;
    if (n !== root) return false;
    const m = vis ? _tr.multiplyMatrices(_ri, A[i].matrixWorld) : ZERO_M, a = P[i].matrixWorld.elements, e = m.elements;
    for (let k = 0; k < 16; k++) if (a[k] !== e[k]) { P[i].matrixWorld.copy(m); R.dirty = true; break; }
  }
  return true;
}

// One-off merge of a subtree that never animates (editor part models). Originals stay (layer mask 0: not drawn, not hit by
// default raycasters); the merged meshes ARE raycastable and carry the subtree's userData.partId. Returns the merged meshes.
// For authored rigs with known joints and no references to the individual
// decorative meshes. Keep joints, light indicators and reticles independent.
export function bakeRigidParts(root, joints, independent) {
  const out = { merged: [], hidden: [], shadowOff: [] };
  root.updateMatrixWorld(true);
  mergeTree(root, c => independent.has(c), c => joints.has(c), out, null, null);
  for (const o of out.hidden) if (!o.children.length) o.removeFromParent();
  trackRigidBranches(root,joints,independent);
  return out.merged;
}

export function trackRigidBranches(root,joints,independent){
  // The authored joints are the only moving branches of this rig. Keep
  // decoration matrices local to them. A still base needs no per-frame
  // multiplication for stationary trim. A moved parent gets a full refresh.
  const roots=[];
  const plan = n => {
    for(const child of n.children) {
      if(joints.has(child) || independent.has(child)) roots.push(child);
      else {child.updateMatrix(); child.matrixAutoUpdate=false; plan(child);}
    }
  };
  plan(root);
  // Later additions such as won decorations have no fixed-pose contract.
  root.addEventListener('childadded',e=>{ if(!roots.includes(e.child))roots.push(e.child); });
  root.addEventListener('childremoved',e=>{ const i=roots.indexOf(e.child); if(i>=0)roots.splice(i,1); });
  const last=new THREE.Matrix4(),prevP=new THREE.Vector3(),prevQ=new THREE.Quaternion(),prevS=new THREE.Vector3();
  let ready=false;
  root.updateMatrixWorld=function(force){
    // Repeated pose writes do not imply that a stationary rig needs recomposition.
    if(this.matrixAutoUpdate&&(!ready||!prevP.equals(this.position)||!prevQ.equals(this.quaternion)||!prevS.equals(this.scale))){
      prevP.copy(this.position);prevQ.copy(this.quaternion);prevS.copy(this.scale);
      this.updateMatrix();
    }
    if(this.matrixWorldAutoUpdate && (this.matrixWorldNeedsUpdate || force)) {
      if(this.parent)this.matrixWorld.multiplyMatrices(this.parent.matrixWorld,this.matrix);
      else this.matrixWorld.copy(this.matrix);
    }
    this.matrixWorldNeedsUpdate=false;
    if(!ready || !last.equals(this.matrixWorld)){
      ready=true; last.copy(this.matrixWorld);
      for(const child of this.children)child.updateMatrixWorld(true);
    }else{
      for(const child of roots){
        if(child.userData.rigidPose && !child.matrixWorldNeedsUpdate && !child.matrixAutoUpdate)continue;
        child.updateMatrixWorld(true);
      }
    }
  };
}

export function mergeStatic(root) {
  const out = { merged: [], hidden: [], shadowOff: [] };
  root.updateMatrixWorld(true);
  mergeTree(root, (c) => !!(c.userData?.actorBatch || c.userData?.liveGizmo), (c) => !c.visible, out, null, null);
  for (const m of out.merged) { m.userData.partId = root.userData.partId; m.userData.staticMerge = true; }
  return out.merged;
}

// skin (rig mode): { boneOf(item) -> bone index, toRoot(item) -> Matrix4 (bone space -> entity root space at bake time) }:
// the result is a THREE.SkinnedMesh-ready geometry (skinIndex / skinWeight, one bone per vertex) plus skin.box (root space).
function merge(items, material, palette, skin = null) {
  let nv = 0, ni = 0, hasUv = false, colSize = palette ? 3 : 0;
  const needColor = !!material.vertexColors;
  for (const it of items) {
    const g = it.mesh.geometry, pc = g.attributes.position.count;
    nv += pc; ni += g.index ? g.index.count : pc - (pc % 3);
    if (g.attributes.uv) hasUv = true;
    if (needColor && !palette && g.attributes.color) colSize = Math.max(colSize, g.attributes.color.itemSize);
  }
  if (!nv || !ni) return null;
  if (needColor && !colSize) colSize = 3;
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = hasUv ? new Float32Array(nv * 2) : null;
  const col = needColor ? new Float32Array(nv * colSize).fill(1) : null;
  const idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
  const sIdx = skin ? new Uint16Array(nv * 4) : null, sW = skin ? new Float32Array(nv * 4) : null;
  let vo = 0, io = 0;
  for (const it of items) {
    _m.identity(); for (const n of it.path) _m.multiply(n.matrix);
    _n.getNormalMatrix(_m);
    if (skin) {
      const b = skin.boneOf(it), g0 = it.mesh.geometry, pc = g0.attributes.position.count;
      for (let i = 0; i < pc; i++) { sIdx[(vo + i) * 4] = b; sW[(vo + i) * 4] = 1; }
      if (!g0.boundingBox) g0.computeBoundingBox();
      _bb.copy(g0.boundingBox).applyMatrix4(skin.toRoot(it).multiply(_m)); skin.box.union(_bb);
    }
    const g = it.mesh.geometry, P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, C = g.attributes.color, pc = P.count;
    const e = _m.elements, ne = _n.elements, flip = _m.determinant() < 0, src = it.mesh.material, mc = src.color;
    for (let i = 0; i < pc; i++) {
      const j = (vo + i) * 3;
      let x = P.getX(i), y = P.getY(i), z = P.getZ(i);
      pos[j] = e[0] * x + e[4] * y + e[8] * z + e[12]; pos[j + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; pos[j + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
      x = N.getX(i); y = N.getY(i); z = N.getZ(i);
      const nx = ne[0] * x + ne[3] * y + ne[6] * z, ny = ne[1] * x + ne[4] * y + ne[7] * z, nz = ne[2] * x + ne[5] * y + ne[8] * z;
      const l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1; nor[j] = nx / l; nor[j + 1] = ny / l; nor[j + 2] = nz / l;
      if (uv && U) { uv[(vo + i) * 2] = U.getX(i); uv[(vo + i) * 2 + 1] = U.getY(i); }
      if (col) {
        const k = (vo + i) * colSize;
        if (palette) { const v = !!src.vertexColors && C; col[k] = mc.r * (v ? C.getX(i) : 1); col[k + 1] = mc.g * (v ? C.getY(i) : 1); col[k + 2] = mc.b * (v ? C.getZ(i) : 1); }
        else if (C) { col[k] = C.getX(i); col[k + 1] = C.getY(i); col[k + 2] = C.getZ(i); if (colSize === 4) col[k + 3] = C.itemSize > 3 ? C.getW(i) : 1; }
      }
    }
    const I = g.index;
    if (I) { for (let t = 0; t + 2 < I.count; t += 3) { const a = I.getX(t), b = I.getX(t + 1), c = I.getX(t + 2); idx[io++] = vo + a; if (flip) { idx[io++] = vo + c; idx[io++] = vo + b; } else { idx[io++] = vo + b; idx[io++] = vo + c; } } }
    else { for (let t = 0; t + 2 < pc; t += 3) { idx[io++] = vo + t; if (flip) { idx[io++] = vo + t + 2; idx[io++] = vo + t + 1; } else { idx[io++] = vo + t + 1; idx[io++] = vo + t + 2; } } }
    vo += pc;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  if (uv) geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  if (col) geo.setAttribute('color', new THREE.BufferAttribute(col, colSize));
  if (skin) { geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(sIdx, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(sW, 4)); }
  geo.setIndex(new THREE.BufferAttribute(io < idx.length ? idx.slice(0, io) : idx, 1));
  geo.computeBoundingSphere(); geo.computeBoundingBox();
  const mesh = skin ? new THREE.SkinnedMesh(geo, material) : new THREE.Mesh(geo, material);
  mesh.name = 'actor-batch'; mesh.matrixAutoUpdate = false; mesh.userData.actorBatch = true;
  return mesh;
}
export function createActorBatcher(world, scene, opts = {}) {
  const recs = new Map(); // entity -> rec
  const roots = new Set();
  const stats = { entities: 0, merged: 0, meshesIn: 0, meshesOut: 0, restores: 0, off: 0, ms: 0, peak: 0, rigs: 0, bones: 0, plans: 0, planMs: 0 };
  const rigMode = opts.rig !== false && !world.level?.settings?.noRig;
  let frameN = 0, disposed = false;

  const newRec = (e) => ({ e, root: e.object3D, state: 'observe', n: 0, plans: 0, moving: new Set(), index: null, nodes: null, snap: null, par: null, merged: [], hidden: [], shadowOff: [], track: null, rig: null, swaps: new Map() });

  // ---- observation: snapshot every node below the root (not the root itself, not nested entity roots)
  function collect(rec) {
    const nodes = [];
    const walk = (n) => { for (const c of n.children) { if (roots.has(c) && c !== rec.root) continue; if (c.userData?.actorBatch) continue; nodes.push(c); walk(c); } };
    walk(rec.root);
    rec.nodes = nodes; rec.index = new Map(nodes.map((n, i) => [n, i]));
    rec.snap = new Float64Array(nodes.length * 17); rec.par = nodes.map((n) => n.parent);
    for (let i = 0; i < nodes.length; i++) writeSnap(rec.snap, i, nodes[i]);
    rec.n = 0; rec.t0 = performance.now();
  }
  function writeSnap(S, i, n) { const e = n.matrix.elements, o = i * 17; for (let k = 0; k < 16; k++) S[o + k] = e[k]; S[o + 16] = n.visible ? 1 : 0; }
  function changed(S, i, n) { const e = n.matrix.elements, o = i * 17; if (S[o + 16] !== (n.visible ? 1 : 0)) return true; for (let k = 0; k < 16; k++) if (S[o + k] !== e[k]) return true; return false; }
  function observe(rec) {
    const N = rec.nodes, S = rec.snap;
    for (let i = 0; i < N.length; i++) {
      const n = N[i];
      if (n.parent !== rec.par[i]) { collect(rec); return; } // re-parented: start over with the new structure
      if (changed(S, i, n)) { rec.moving.add(n); writeSnap(S, i, n); }
    }
    rec.n++;
  }

  // ---- planning + merging
  function plan(rec) {
    const track = new Map();
    const skip = (c) => (roots.has(c) && c !== rec.root) || c.userData?.actorBatch;
    const items = rigMode ? rigAnchors(rec, skip) : null;
    let rigged = false;
    if (items && items.length > 1) { try { rigged = mergeRig(rec, items, track, stats); } catch (err) { console.error('[actorBatch] rig', err); restore(rec); track.clear(); rigged = false; } }
    if (!rigged) mergeTree(rec.root, skip, (c) => !rec.index.has(c) || rec.moving.has(c) || !c.visible, rec, track, stats);
    // validation records: path nodes (matrix / visible / parent) + hidden meshes (material / geometry / flags)
    const tn = [...track.keys()];
    const mats = [...new Set(rec.hidden.map((o) => o.material).concat(rec.merged.map((m) => m.material)))];
    const msig = new Float64Array(mats.length * MSIG); mats.forEach((m, i) => matSig(msig, i, m));
    rec.track = { nodes: tn, snap: new Float64Array(tn.length * 17), par: tn.map((n) => n.parent), meshes: rec.hidden.map((o) => ({ o, mat: o.material, geo: o.geometry, ver: o.geometry.attributes.position.version, idx: o.geometry.index, cast: o.castShadow, recv: o.receiveShadow })), mparent: rec.merged.map((m) => m.parent), mmat: rec.merged.map((m) => m.material), mats, maps: mats.map((m) => m.map), msig };
    for (let i = 0; i < tn.length; i++) writeSnap(rec.track.snap, i, tn[i]);
    rec.state = rec.merged.length ? 'merged' : 'idle';
    if (rec.merged.length) stats.merged++;
  }
  function restore(rec) {
    if(rec.ghosts){for(const g of rec.ghosts)g.layers.mask=1;rec.ghosts=null;}
    for (const m of rec.merged) { m.parent?.remove(m); m.geometry.dispose(); }
    if (rec.rig) { rec.rig.skeleton.dispose(); rec.rig = null; }
    for (const o of rec.hidden) if (o.layers.mask === 0) o.layers.mask = 1;
    for (const o of rec.shadowOff) o.castShadow = true;
    rec.merged = []; rec.hidden = []; rec.shadowOff = []; rec.track = null;
  }
  // true when everything a merged mesh stands for is exactly as it was when it was baked
  function valid(rec) {
    const T = rec.track, N = T.nodes, S = T.snap;
    let ok = true;
    for (let i = 0; i < N.length; i++) { const n = N[i]; if (n.parent !== T.par[i]) { ok = false; rec.moving.add(n); } else if (changed(S, i, n)) { ok = false; rec.moving.add(n); } }
    for (const h of T.meshes) {
      const o = h.o;
      if (o.material !== h.mat || o.geometry !== h.geo || o.geometry.attributes.position?.version !== h.ver || o.geometry.index !== h.idx || o.castShadow !== h.cast || o.receiveShadow !== h.recv || o.layers.mask !== 0) { ok = false; rec.moving.add(o); rec.swaps.set(o, (rec.swaps.get(o) || 0) + 1); }
    }
    for (let i = 0; i < rec.merged.length; i++) if (rec.merged[i].parent !== T.mparent[i] || rec.merged[i].material !== T.mmat[i]) ok = false;
    // equivalent materials were merged under one of them: any later change to one of them (tint, flash, fade) restores
    for (let i = 0; i < T.mats.length; i++) if (T.mats[i].map !== T.maps[i] || !sameSig(T.msig, i, T.mats[i])) ok = false;
    return ok;
  }

  function scan() {
    const add = (e) => {
      if (!e || recs.has(e) || e._batched || e._static || e.alive === false || !e.object3D || e.noBatch || e.def?.noBatch) return;
      const rec = newRec(e); recs.set(e, rec); roots.add(rec.root); stats.entities++;
    };
    for (const e of world._liveEntities?.() || world.entities) add(e);
    add(world.player);
    for (const rec of recs.values()) if (!rec.nodes && rec.state === 'observe') collect(rec);
  }
  function drop(e, rec) { restore(rec); recs.delete(e); roots.delete(rec.root); }

  function frame() {
    if (disposed) return;
    const t0 = performance.now();
    if (frameN++ % SCAN_EVERY === 0) scan();
    let budget = true;
    for (const [e, rec] of recs) {
      if (e.alive === false || e.object3D !== rec.root || world._disposed) { drop(e, rec); continue; }
      if (rec.state === 'merged') {
        if (rec.suspended) continue;
        if (valid(rec) && (!rec.rig || rigPose(rec.rig))) { /* still exact */ }
        else { restore(rec); stats.restores++; rec.plans++; rec.state = rec.plans >= MAX_PLANS ? 'off' : 'observe'; if (rec.state === 'observe') collect(rec); else stats.off++; }
      } else if (rec.state === 'observe') {
        if (rigMode && !rec.plans && budget) { // rig mode needs no observation: per-mesh bones carry any animation
          const tp = performance.now(); if (!rec.nodes) collect(rec); plan(rec); stats.plans++; stats.planMs = +(stats.planMs + performance.now() - tp).toFixed(1);
          if (performance.now() - t0 > (frameN < WARM_FRAMES ? WARM_BUDGET_MS : BUDGET_MS)) budget = false;
        } else if (!rec.nodes) collect(rec);
        else if (rec.n < OBSERVE || t0 - rec.t0 < OBSERVE_MS * (1 + rec.plans)) observe(rec); // watch longer after each restore
        else if (budget) { const tp = performance.now(); observe(rec); plan(rec); const pm = performance.now() - tp; stats.plans++; stats.planMs = +(stats.planMs + pm).toFixed(1); if (performance.now() - t0 > (frameN < WARM_FRAMES ? WARM_BUDGET_MS : BUDGET_MS)) budget = false; }
      }
    }
    const dt = performance.now() - t0; stats.ms = +(stats.ms * 0.95 + dt * 0.05).toFixed(3); if (dt > stats.peak) stats.peak = +dt.toFixed(2);
  }

  const prev = scene.onBeforeRender;
  const hook = function (...a) { try { prev.apply(this, a); } finally { try { frame(); } catch (err) { console.error('[actorBatch]', err); disposeAll(); } } };
  scene.onBeforeRender = hook;
  function disposeAll() { for (const [e, rec] of recs) restore(rec); recs.clear(); roots.clear(); disposed = true; }
  return {
    stats, frame,
    // Temporarily draw an entity's originals instead of its merged meshes without throwing the merge away (Actor hit flash:
    // per-entity material tints the shared merged materials cannot show). On resume the material signatures are re-read, so
    // a tint that ended exactly where it started costs nothing; anything else falls back to the usual restore.
    suspend(e, on) {
      const rec = recs.get(e); if (!rec || rec.state !== 'merged' || !!rec.suspended === !!on) return false;
      rec.suspended = !!on;
      if(rec.ghosts)for(const g of rec.ghosts)g.layers.mask=on?1:0;
      for (const m of rec.merged) m.layers.mask = on ? 0 : 1;
      for (const o of rec.hidden) o.layers.mask = on ? 1 : 0;
      if (!on && rec.track) { const T = rec.track; T.mats.forEach((m, i) => matSig(T.msig, i, m)); }
      return true;
    },
    // debug: one row per watched entity
    inspect: () => [...recs.values()].map((r) => ({ type: r.e === world.player ? 'player' : r.e.part?.type, state: r.state, plans: r.plans, merged: r.merged.length, hidden: r.hidden.length, bones: r.rig ? r.rig.anchors.length : 0, moving: r.moving.size })),
    // checkpoint rewind: every entity shows its own meshes again and is planned afresh
    release() { for (const rec of recs.values()) restore(rec); recs.clear(); roots.clear(); frameN = 0; },
    dispose() {
      disposeAll();
      if (scene.onBeforeRender === hook) scene.onBeforeRender = prev; // (if someone chained after us, frame() is a no-op now)
    },
  };
}
