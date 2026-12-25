// S4 / V1-11 (engine services). Instanced rendering for many identical meshes (coins, tokens, pins, studs, grass tufts...).
// No work at import time, no per-frame allocations.
//
//   import { InstanceSet, acquireInstanceSet, releaseInstanceSet, bindInstance } from '../gfx/instancing.js';
//
//   // 1) one set per template (template = any Object3D built once, e.g. your buildMesh output; every Mesh inside becomes
//   //    one THREE.InstancedMesh that shares the template's geometry + material, so N coins = (#meshes in template) draw calls)
//   const set = new InstanceSet(templateObject3D, { capacity: 64, castShadow: true, name: 'coins', merge: true });
//   scene.add(set.object);
//   const id = set.add();                          // -> stable integer handle (hidden until positioned)
//   set.setTransform(id, x, y, z, yaw = 0, scale = 1);   // or set.setMatrix(id, matrix4) / set.setPosition(id, x, y, z)
//   set.setVisible(id, false);                     // hide without freeing (e.g. collected coin waiting to respawn)
//   set.setColor(id, 0xffcc00);                    // optional per-instance tint (multiplies material colour)
//   set.remove(id);                                // frees the handle (reused by later add())
//   set.count / set.capacity                       // live instances / allocated slots (grows x2 automatically)
//   set.dispose();                                 // removes from parent, frees instance buffers (and the template's
//                                                  // geometries when created with ownsTemplate / merge)
//
//   // 2) PER-INSTANCE MOTION (V1-11): bind an instance to any Object3D ("proxy" node, usually an empty Group in the
//   //    entity's scene graph). Every frame (before the shadow pass and before the main pass) the instance copies the
//   //    node's world matrix and its effective visibility (node + every ancestor visible, and still attached to the same
//   //    scene graph as the set). So an entity keeps animating its own lightweight node (spin, bob, $motion paths, pop,
//   //    collect shrink, setActive / LOD hiding) and the GPU draws all of them in one call per template mesh.
//   set.bind(id, node);  set.unbind(id);
//
//   // 3) or share one set per (host, key) between many entities, ref-counted (host = scene or the world's play root):
//   const set = acquireInstanceSet(ctx.root, 'coin', () => buildCoinTemplate(kit), { merge: true });
//   ...   releaseInstanceSet(ctx.root, 'coin');   // last release disposes the set
//   // shortcut for entities: one call = acquire + add + bind; h.dispose() = remove + release
//   const h = bindInstance(ctx.root, 'coin', () => kit.coinMesh(0.4), proxyNode, { merge: true });
//
// Options: capacity, castShadow, receiveShadow, name, cull (compute a bounding sphere on each flush; default off: instances
// are spread out), colors (per-instance tint buffer), merge (collapse the template's meshes into as few palette meshes as
// possible with gfx/actorBatch.js mergeStatic: a 3-mesh coin becomes ONE draw call), ownsTemplate (dispose its geometries).
// Raycasts hit InstancedMesh with intersection.instanceId; map it back with set.idOf(instanceId) (slot index == handle).
// set.stats = {count, bound, visible, flushes}.
import * as THREE from 'three';
import { mergeStatic } from './actorBatch.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();
const _inv = new THREE.Matrix4(), _w = new THREE.Matrix4();
const _up = new THREE.Vector3(0, 1, 0);
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);

const identityMatrix=new THREE.Matrix4();
function topOf(o) { while (o.parent) o = o.parent; return o; }
// node and all its ancestors visible, and attached under `top` (the set's own root)
function shown(n, top) { for (let p = n; p; p = p.parent) { if (!p.visible) return false; if (p === top) return true; } return false; }

export class InstanceSet {
  constructor(template, { capacity = 32, castShadow = true, receiveShadow = false, name = 'instances', cull = false, colors = false, merge = false, ownsTemplate = false } = {}) {
    this.rewindSkip = true; // render buffers only: bound nodes drive them (play/rewind.js)
    this.object = new THREE.Group(); this.object.name = name; this.object.userData.instanceSet = this;
    this.capacity = Math.max(1, capacity | 0); this.count = 0; this.cull = cull; this.useColors = colors;
    this.free = []; this.top = 0; // slots [0, top) have been handed out at some point
    this.visible = new Uint8Array(this.capacity); this.alive = new Uint8Array(this.capacity);
    this.matrices = new Float32Array(this.capacity * 16); // our copy (for show/hide + growth)
    this.nodes = []; this.bound = 0; // per-instance motion: slot -> Object3D (or undefined)
    this.parts = []; this.dirty = false; this.colorDirty = false; this._scene = null;
    this.stats = { count: 0, bound: 0, visible: 0, flushes: 0 };
    this.template = template; this.ownsTemplate = !!(ownsTemplate || merge);
    if (merge) { try { mergeStatic(template); } catch (e) { console.error('[instancing] merge', e); } }
    template.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(template.matrixWorld).invert();
    const walk = (o) => {
      if (!o.visible) return;
      if (o.isMesh && !o.isInstancedMesh && o.geometry && o.material && o.layers.mask !== 0) {
        const local = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld); // mesh relative to template root
        this.parts.push({ identity:local.equals(identityMatrix),geometry: o.geometry, material: o.material, local, castShadow: o.castShadow ?? castShadow, receiveShadow: o.receiveShadow ?? receiveShadow, renderOrder: o.renderOrder | 0, mesh: null, tmp: new THREE.Matrix4() });
      }
      for (const c of o.children) walk(c);
    };
    walk(template);
    this.castShadow = castShadow; this.receiveShadow = receiveShadow;
    this._flush = (renderer, scene) => { if (!this._scene && scene?.isScene && attachScene(this, scene)) this._sync(); this.flush(); };
    this.build(this.capacity);
  }
  build(cap) {
    for (const p of this.parts) {
      const old = p.mesh;
      const im = new THREE.InstancedMesh(p.geometry, p.material, cap);
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      im.castShadow = this.castShadow && p.castShadow; im.receiveShadow = this.receiveShadow || p.receiveShadow; im.renderOrder = p.renderOrder;
      im.frustumCulled = !!this.cull; im.count = this.top;
      im.userData.noBatch = true; im.userData.instanceSet = this;
      im.geometry.userData.shared = true; // World.dispose must not free the template geometry under us
      if (this.useColors) { im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3); im.instanceColor.setUsage(THREE.DynamicDrawUsage); if (old?.instanceColor) im.instanceColor.array.set(old.instanceColor.array.subarray(0, Math.min(old.instanceColor.array.length, cap * 3))); }
      // bound instances are synced from scene.onBeforeRender (after the scene's matrix update, before three uploads the
      // instance buffers); this per-mesh hook only installs that scene hook the first time the set is drawn
      im.onBeforeRender = this._flush;
      if (old) { this.object.remove(old); old.dispose(); }
      p.mesh = im; this.object.add(im);
    }
  }
  grow() {
    const cap = this.capacity * 2;
    const vis = new Uint8Array(cap); vis.set(this.visible); this.visible = vis;
    const al = new Uint8Array(cap); al.set(this.alive); this.alive = al;
    const mt = new Float32Array(cap * 16); mt.set(this.matrices); this.matrices = mt;
    this.capacity = cap; this.build(cap);
    for (let i = 0; i < this.top; i++) this.writeSlot(i);
    this.dirty = true;
  }
  add(matrix = null) {
    let id;
    if (this.free.length) id = this.free.pop();
    else { if (this.top >= this.capacity) this.grow(); id = this.top++; for (const p of this.parts) p.mesh.count = this.top; }
    this.alive[id] = 1; this.visible[id] = matrix ? 1 : 0; this.count++;
    if (matrix) matrix.toArray(this.matrices, id * 16); else ZERO.toArray(this.matrices, id * 16);
    this.writeSlot(id); return id;
  }
  remove(id) {
    if (!this.alive[id]) return;
    this.unbind(id);
    this.alive[id] = 0; this.visible[id] = 0; this.count--; this.free.push(id);
    this.writeSlot(id);
  }
  // per-instance motion: follow node.matrixWorld + effective visibility every frame
  bind(id, node) { if (!this.alive[id] || !node) return; if (!this.nodes[id]) this.bound++; this.nodes[id] = node; this.visible[id] = 0; this.writeSlot(id); }
  unbind(id) { if (this.nodes[id]) { this.nodes[id] = undefined; this.bound--; } }
  idOf(instanceId) {
    const id=this.drawIds?this.drawIds[instanceId]:instanceId;
    return this.alive[id]?id:-1;
  }
  // Spin proxies have no per-instance colours or independent transforms.
  // Preserve their logical IDs, but submit only the visible prefix. A
  // zero-scale matrix still costs a vertex shader invocation per vertex.
  _pack(top,identity){
    const ids=this.drawIds||(this.drawIds=[]),a=this.matrices;
    let dst=0;
    for(let i=0;i<this.top;i++){
      const n=this.nodes[i];
      if(!n||!this.alive[i]||!shown(n,top)){this.visible[i]=0;continue}
      if(identity)_w.copy(n.matrixWorld);else _w.multiplyMatrices(_inv,n.matrixWorld);
      const e=_w.elements,o=i*16;
      let same=this.visible[i]===1&&ids[dst]===i;
      if(same)for(let k=0;k<16;k++)if(a[o+k]!==Math.fround(e[k])){same=false;break}
      if(!same||this._repack){
        _w.toArray(a,o);this.visible[i]=1;ids[dst]=i;
        for(let k=0;k<16;k++)e[k]=a[o+k];
        for(let j=0;j<this.parts.length;j++){
          const part=this.parts[j];
          part.mesh.setMatrixAt(dst,part.identity?_w:part.tmp.multiplyMatrices(_w,part.local));
        }
        this.dirty=true;
      }
      dst++;
    }
    ids.length=dst;this._repack=false;
    for(const p of this.parts)p.mesh.count=dst;
    this.stats.count=this.count;this.stats.bound=this.bound;this.stats.visible=dst;
  }
  setMatrix(id, m) { if (!this.alive[id]) return; m.toArray(this.matrices, id * 16); this.visible[id] = 1; this.writeSlot(id); }
  setTransform(id, x, y, z, yaw = 0, scale = 1) {
    if (!this.alive[id]) return;
    _p.set(x, y, z); _q.setFromAxisAngle(_up, yaw); if (typeof scale === 'number') _s.set(scale, scale, scale); else _s.set(scale[0], scale[1], scale[2]);
    _m.compose(_p, _q, _s); _m.toArray(this.matrices, id * 16); this.visible[id] = 1; this.writeSlot(id);
  }
  setPosition(id, x, y, z) { if (!this.alive[id]) return; const o = id * 16; this.matrices[o + 12] = x; this.matrices[o + 13] = y; this.matrices[o + 14] = z; this.writeSlot(id); }
  setVisible(id, v) { if (!this.alive[id] || !!this.visible[id] === !!v) return; this.visible[id] = v ? 1 : 0; this.writeSlot(id); }
  setColor(id, color) {
    if (!this.alive[id]) return;
    if (!this.useColors) { this.useColors = true; this.build(this.capacity); for (let i = 0; i < this.top; i++) this.writeSlot(i); }
    _c.set(color); for (const p of this.parts) p.mesh.setColorAt(id, _c); this.colorDirty = true;
  }
  writeSlot(id) {
    if(this.packed)this._repack=true;
    if (!this.alive[id] || !this.visible[id]) { for (const p of this.parts) p.mesh.setMatrixAt(id, ZERO); }
    else { _m.fromArray(this.matrices, id * 16); for (const p of this.parts) p.mesh.setMatrixAt(id, p.tmp.multiplyMatrices(_m, p.local)); }
    this.dirty = true;
  }
  // copy bound nodes' world matrices (once per rendered frame; the set may be drawn in several passes)
  _sync() {
    const info = this.parts[0]?.mesh; if (!info) return;
    const top = topOf(this.object);
    this.object.updateWorldMatrix(true, false);
    const identity=this.object.matrixWorld.equals(identityMatrix);
    if(!identity)_inv.copy(this.object.matrixWorld).invert();
    if(this.packed){this._pack(top,identity);return}
    const N = this.nodes; let vis = 0;
    for (let i = 0; i < this.top; i++) {
      const n = N[i]; if (!n) { if (this.visible[i]) vis++; continue; }
      if (!this.alive[i]) continue;
      if (!shown(n, top)) { if (this.visible[i]) { this.visible[i] = 0; this.writeSlot(i); } continue; }
      vis++;
      if(identity)_w.copy(n.matrixWorld);else _w.multiplyMatrices(_inv, n.matrixWorld);
      const o = i * 16, a = this.matrices, e = _w.elements;
      let same = this.visible[i] === 1;
      if (same) for (let k = 0; k < 16; k++) if (a[o + k] !== Math.fround(e[k])) { same = false; break; }
      if (same) continue;
      _w.toArray(a, o);this.visible[i]=1;
      // Match the Float32 round trip in writeSlot, with no Matrix4.fromArray
      // and no second validity check on a known-live slot.
      for(let k=0;k<16;k++)e[k]=a[o+k];
      for(let j=0;j<this.parts.length;j++){
        const part=this.parts[j];part.mesh.setMatrixAt(i,part.identity?_w:part.tmp.multiplyMatrices(_w,part.local));
      }
      this.dirty=true;
    }
    this.stats.count = this.count; this.stats.bound = this.bound; this.stats.visible = vis;
  }
  flush() {
    if (this.dirty) { for (const p of this.parts) { if(this.packed&&p.mesh.count>0&&p.mesh.count<this.capacity){
      const attr=p.mesh.instanceMatrix;
      attr.clearUpdateRanges();attr.addUpdateRange(0,p.mesh.count*16);
    }else if(this.packed)p.mesh.instanceMatrix.clearUpdateRanges();
    p.mesh.instanceMatrix.needsUpdate = true; if (this.cull) p.mesh.computeBoundingSphere(); } this.dirty = false; this.stats.flushes++; }
    if (this.colorDirty) { for (const p of this.parts) if (p.mesh.instanceColor) p.mesh.instanceColor.needsUpdate = true; this.colorDirty = false; }
  }
  dispose() {
    this.object.parent?.remove(this.object);
    for (const p of this.parts) { p.mesh?.dispose(); this.object.remove(p.mesh); p.mesh = null; }
    if (this.ownsTemplate && this.template) {
      const seen = new Set();
      this.template.traverse((o) => { if (o.geometry && !seen.has(o.geometry)) { seen.add(o.geometry); o.geometry.dispose(); } });
    }
    this.parts.length = 0; this.nodes.length = 0; this.bound = 0; this.template = null;
    if (this._scene) { hooked.get(this._scene)?.delete(this); this._scene = null; }
  }
}

// one scene.onBeforeRender hook per scene syncs every bound set of that scene (runs after scene.updateMatrixWorld and before
// three projects objects / uploads instance buffers, so instances follow their nodes in the same frame, shadows included)
const hooked = new WeakMap();
function attachScene(set, scene) {
  if (!scene?.isScene) return false;
  let reg = hooked.get(scene);
  if (!reg) {
    reg = new Set(); hooked.set(scene, reg);
    const prev = scene.onBeforeRender;
    scene.onBeforeRender = function (...a) {
      try { prev.apply(this, a); } finally {
        for (const s of reg) { if (!s.parts.length || topOf(s.object) !== scene) { reg.delete(s); s._scene = null; continue; } try { if (s.bound) s._sync(); s.flush(); } catch (e) { console.error('[instancing]', e); reg.delete(s); } }
      }
    };
  }
  reg.add(set); set._scene = scene; return true;
}

// ---- shared sets per (host, key), ref-counted. host: a THREE.Scene or any Object3D (e.g. the play root ctx.root, so the
// sets go away with the World).
const pools = new WeakMap();
export function acquireInstanceSet(host, key, buildTemplate, opts = {}) {
  let m = pools.get(host); if (!m) { m = new Map(); pools.set(host, m); }
  let e = m.get(key);
  if (!e) { const tpl = buildTemplate(); const set = new InstanceSet(tpl, { name: 'inst:' + key, ...opts }); host.add(set.object); attachScene(set, topOf(host)); e = { set, refs: 0 }; m.set(key, e); }
  e.refs++; return e.set;
}
export function releaseInstanceSet(host, key) {
  const m = pools.get(host); const e = m?.get(key); if (!e) return;
  if (--e.refs <= 0) { e.set.dispose(); m.delete(key); }
}
export function instanceSetOf(host, key) { return pools.get(host)?.get(key)?.set || null; }
export function instanceSets(host) { const m = pools.get(host); return m ? [...m.entries()].map(([key, e]) => ({ key, refs: e.refs, set: e.set })) : []; }

// One instance that follows `node` (per-instance motion). Returns { set, id, dispose() } or null when host is missing.
export function bindInstance(host, key, buildTemplate, node, opts = {}) {
  if (!host || !node) return null;
  const set = acquireInstanceSet(host, key, buildTemplate, opts);
  return new InstanceHandle(host, key, buildTemplate, node, opts, set);
}
// The handle remembers how it was made, so a piece that comes back (checkpoint rewind) gets an instance again.
class InstanceHandle {
  constructor(host, key, build, node, opts, set) {
    this._make = { host, key, build, node, opts }; this.done = false; this.set = set; this.id = set.add(); set.bind(this.id, node);
  }
  dispose() { if (this.done) return; this.done = true; this.set.remove(this.id); releaseInstanceSet(this._make.host, this._make.key); }
  revive() {
    if (!this.done) return; const { host, key, build, node, opts } = this._make;
    this.set = acquireInstanceSet(host, key, build, opts); if (opts.packed && !this.set.useColors && !this.set.cull) this.set.packed = true;
    this.id = this.set.add(); this.set.bind(this.id, node); this.done = false;
  }
  captureRewind() { const live = !this.done; return () => { if (live) this.revive(); }; }
}

// Instanced look for Collectible-style parts (root > node named 'spin' > meshes, the gfx/partkit spinWrap layout).
// Returns { object3D, spin, dispose() } or null (no play root, or level settings.noInstancing): pass object3D to the
// Entity constructor (opts.object3D) instead of the built mesh. Collectible keeps animating the proxy 'spin' node
// (spin, bob, pop, collect shrink) and the one shared instance follows it, so N coins cost one draw call per template mesh.
// build() is called once per (world, key) and must return the part's full mesh; key must change when the look does.
export function spinProxy(ctx, key, build, opts = {}) {
  const host = ctx?.root; if (!host || ctx.settings?.noInstancing) return null;
  let set;
  const template = () => {
      const full = build(); const spin = full.getObjectByName('spin') || full;
      full.updateMatrixWorld(true);
      const y = spin === full ? 0 : spin.position.y;
      spin.removeFromParent?.(); spin.position.set(0, 0, 0); spin.rotation.set(0, 0, 0); spin.scale.set(1, 1, 1);
      spin.userData.spinY = y; // (meshes outside the spin node are not part of the look: use bindInstance for those)
      return spin;
  };
  const how = { merge: true, castShadow: opts.castShadow ?? true, ...opts };
  try { set = acquireInstanceSet(host, key, template, how); } catch (e) { console.error('[instancing] ' + key, e); return null; }
  if(!set.useColors&&!set.cull)set.packed=true;
  const root = new THREE.Group(); root.name = 'inst-proxy:' + key;
  const spin = new THREE.Group(); spin.name = 'spin'; spin.position.y = set.template?.userData?.spinY ?? 0; root.add(spin);
  const handle = new InstanceHandle(host, key, template, spin, { ...how, packed: !!set.packed }, set);
  return { object3D: root, spin, handle, get set() { return handle.set; }, get id() { return handle.id; }, dispose() { handle.dispose(); } };
}
