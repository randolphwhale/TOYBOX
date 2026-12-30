import {streamRegions} from './regionStream.js';
// W5 (QA-engine). Static scenery batching at play start (PLAN2 6 performance): every visible opaque Mesh of a _static
// entity (parts without create(): blocks, scenery, decor) is baked into world space and merged with others that use an
// equivalent material, per 48 m chunk (so frustum culling still works). Originals stay in the scene graph but hidden, and
// their subtrees stop updating matrices. Equivalent materials (same type / colours / maps / flags / shader variant) are
// deduplicated, so per-part material copies merge too.
//   const b = batchStatic(world)  -> { stats, unbatch(entity), dispose() }
// V1-11: unlit MeshBasicMaterial groups (glows) are merged with castShadow off (shadow-casting policy).
// Opt out: def.noBatch / entity.noBatch / mesh.userData.noBatch / material.userData.noBatch. Skipped automatically:
// transparent, ShaderMaterial, instanced / skinned / morph meshes, multi-material, custom drawRange, custom onBeforeRender.
// unbatch(e) restores an entity (rebuilds its chunk); World calls it when a batched entity is removed.
import * as THREE from 'three';
import { batchMaterial, materialKey } from '../gfx/materials.js';
import { installOccluder } from '../gfx/occluderFade.js';
import { orderWorldDepth, sinkOf, roadOf } from '../gfx/depthOrder.js';

const CHUNK = 48;
const _m = new THREE.Matrix4(), _n = new THREE.Matrix3();
const baseORB = THREE.Object3D.prototype.onBeforeRender;
const matKey = materialKey;

function eligible(o) {
  if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || o.isBatchedMesh || o.userData?.noBatch) return false;
  const g = o.geometry, m = o.material;
  if (!g || !g.isBufferGeometry || !g.attributes.position || Array.isArray(m) || !m) return false;
  if (m.transparent || m.isShaderMaterial || m.userData?.noBatch || m.visible === false) return false;
  if (g.morphAttributes && Object.keys(g.morphAttributes).length) return false;
  if (g.drawRange.start !== 0 || (g.drawRange.count !== Infinity && g.drawRange.count < (g.index ? g.index.count : g.attributes.position.count))) return false;
  if (o.onBeforeRender !== baseORB) return false;
  return true;
}

export function batchStatic(world) {
  // fx_overlap: overlapping parts get their depth sinks BEFORE merging, so every merged mesh holds parts of one sink only
  try { orderWorldDepth(world); } catch (e) { console.error('[staticBatch] depth order', e); }
  const root = new THREE.Group(); root.name = 'static-batches'; root.matrixAutoUpdate = false; root.matrixWorldAutoUpdate = false;
  world.root.add(root);
  const canon = new Map(); // matKey -> material
  const chunks = new Map(); // chunkKey -> { members: Set(entity), meshes: [] }
  const recs = new Map(); // entity -> { chunk, hidden: [mesh], items: [{mesh, mat}] }
  const stats = { entities: 0, meshesIn: 0, meshesOut: 0, materialsIn: 0, materialsOut: 0, verts: 0, ms: 0 };
  const t0 = performance.now();
  const rootInv = new THREE.Matrix4();
  world.root.updateMatrixWorld(true); rootInv.copy(world.root.matrixWorld).invert();
  const mats = new Set();

  const collect = (e) => {
    // (F1: camThin decor batches like everything else: the occluder dither is in the shared shader, so merged meshes dither too)
    const o = e.object3D; if (!o || !o.visible) return null;
    o.updateMatrixWorld(true);
    // A live mechanism may opt in only the fixed shell. Leave controls,
    // screens and changing materials in the original hierarchy.
    const moving = e._static ? null : e.unbatchedNodes;
    const items = []; let other = 0;
    const walk = (n) => { if (n.userData.onCall) other++; /* hidden for now, shown at times: the piece stays in the scene */ if (!n.visible || moving?.has(n)) return; if (eligible(n) || (e._static && e.def?.repeatMesh && n.isMesh && n.geometry.userData.shared &&
          Array.isArray(n.material) && n.material.every(m=>m && !m.transparent && !m.isShaderMaterial && m.visible && !m.userData?.noBatch))) items.push(n); else if (n.isMesh || n.isLine || n.isPoints || n.isSprite || n.onBeforeRender !== baseORB) other++; for (const c of n.children) walk(c); };
    walk(o);
    if (!items.length) return null;
    const rec = { items: [], hidden: [], all: !moving && other === 0 };
    for (const mesh of items) {
      if (Array.isArray(mesh.material)) {
        rec.items.push({ mesh, instances:true, sink:sinkOf(mesh), road:roadOf(mesh) });
        continue;
      }
      mats.add(mesh.material);
      const k = matKey(mesh.material); let cm = canon.get(k); if (!cm) { cm = mesh.material; canon.set(k, cm); }
      rec.items.push({ mesh, mat: cm, base: e.pos?.y ?? 0, sink: sinkOf(mesh), road: roadOf(mesh) });
    }
    return rec;
  };

  const drop = ch => {
    if (!ch.loaded) return;
    ch.loaded=false;
    if (stats.regions) stats.resident--;
    for (const m of ch.meshes) {
      stats.meshesOut--;
      stats.verts-=m.geometry.attributes.position.count*(m.isInstancedMesh?m.count:1);
      root.remove(m);
      if (m.isInstancedMesh) m.dispose(); else m.geometry.dispose();
    }
    ch.meshes.length=0;
  };
  const buildChunk = (ck) => {
    const ch = chunks.get(ck); if (!ch) return;
    drop(ch);
    if (!ch.members.size) return;
    ch.loaded=true;
    if (stats.regions) stats.resident++;
    const groups = new Map();
    for (const e of ch.members) {
      const rec = recs.get(e); if (!rec) continue;
      for (const it of rec.items) {
        if (it.instances) {
          const m = it.mesh;
          const key = [m.geometry.uuid,...m.material.map(x=>x.uuid),m.castShadow,m.receiveShadow,m.renderOrder,it.sink,it.road].join('|');
          if (!groups.has(key)) groups.set(key,{ instances:true, list:[] });
          groups.get(key).list.push(it);
          continue;
        }
        // V1-11 shadow policy: unlit glow pieces (MeshBasicMaterial) never cast shadow-map shadows
        const ms = it.mesh, cast = ms.castShadow && !it.mat.isMeshBasicMaterial, gk = it.mat.uuid + '|' + cast + '|' + ms.receiveShadow + '|' + ms.renderOrder + '|' + (it.sink || 0) + (it.road ? 'r' : '');
        let g = groups.get(gk); if (!g) groups.set(gk, (g = { mat: it.mat, cast, recv: ms.receiveShadow, ro: ms.renderOrder, sink: it.sink || 0, road: it.road, list: [] }));
        g.list.push(it);
      }
    }
    for (const g of groups.values()) {
      if(g.instances) {
        const first = g.list[0], src = first.mesh;
        const batch = new THREE.InstancedMesh(src.geometry, src.material, g.list.length);
        batch.name='terrain-instances';
        batch.castShadow=src.castShadow; batch.receiveShadow=src.receiveShadow;
        batch.renderOrder=src.renderOrder; batch.userData.tbSink=first.sink; if (first.road) batch.userData.tbRoad=true;
        batch.userData.batch=true;
        for(let i=0;i<g.list.length;i++)
          batch.setMatrixAt(i,_m.multiplyMatrices(rootInv, g.list[i].mesh.matrixWorld));
        batch.computeBoundingSphere();
        root.add(batch); ch.meshes.push(batch); stats.meshesOut++;
        stats.verts+=src.geometry.attributes.position.count*batch.count;
        continue;
      }
      const mesh = mergeGroup(g, rootInv); if (!mesh) continue;
      root.add(mesh); ch.meshes.push(mesh); stats.meshesOut++; stats.verts += mesh.geometry.attributes.position.count;
    }
  };

  const mode=world.level.settings.streaming;
  const candidate=world.deps.camera?.isCamera && (mode==='always' || (mode!=='off' && world.entities.length>=1200));
  const bounds=new THREE.Box3(), partBox=new THREE.Box3(), pages=new Map();
  for (const e of world.entities) {
    if (!e._static && (!e.unbatchedNodes || e.mover || e.part?.props?.$motion || e.inactive || e.isActor)) continue;
    if (e.alive === false || e.noBatch || e.def?.noBatch || world.deps.registry?.getDef?.(e.part?.type)?.noBatch) continue;
    const rec = collect(e); if (!rec) continue;
    // Repeated terrain is cheap to instance, so keep its culling cells
    // tighter than large mixed-material scenery batches.
    const compact = !candidate && world.entities.length<=128;
    const size = rec.items[0]?.instances && !compact ? 16 : CHUNK;
    const origin=compact ? .5 : 0;
    let ck = [size,candidate?Math.floor(e.pos.y/size):0, Math.floor((e.pos?.x ?? 0)/size+origin), Math.floor((e.pos?.z ?? 0)/size+origin)].join(',');
    if (candidate) {
      const page=pages.get(ck)||{n:0,count:0,verts:0};
      const verts=rec.items.reduce((n,it)=>n+it.mesh.geometry.attributes.position.count,0);
      if (page.count && (page.count>=96 || page.verts+verts>48000)) {
        page.n++; page.count=page.verts=0;
      }
      page.count++; page.verts+=verts; pages.set(ck,page);
      ck+=','+page.n;
    }
    rec.chunk = ck; recs.set(e, rec);
    let ch = chunks.get(ck); if (!ch) chunks.set(ck, (ch = { members: new Set(), meshes: [] }));
    if (candidate) {
      ch.bounds ||= new THREE.Box3();
      for (const {mesh} of rec.items) {
        const g=mesh.geometry;
        if (!g.boundingBox) g.computeBoundingBox();
        partBox.copy(g.boundingBox).applyMatrix4(mesh.matrixWorld);
        ch.bounds.union(partBox); bounds.union(partBox);
      }
    }
    ch.members.add(e); stats.entities++; stats.meshesIn += rec.items.length;
  }
  const extent=bounds.getSize(new THREE.Vector3());
  const active=candidate && (mode==='always' || (chunks.size>=12 && Math.max(extent.x,extent.y,extent.z)>210));
  const stream=active ? streamRegions(world,chunks,buildChunk,drop,stats) : null;
  if (!stream) for (const ck of chunks.keys()) buildChunk(ck);
  // Compact direct terrain children in one pass. Three's remove() scans and
  // shifts the entire children array per block. Observed nodes retain normal
  // remove() event ordering even on a huge mixed level.
  const detach = new Set();
  // hide originals and freeze their matrices (static entities never move)
  for (const [e, rec] of recs) {
    for (const it of rec.items) { it.mesh.visible = false; rec.hidden.push(it.mesh); }
    e._batched = true;
    if (rec.all && e.def?.repeatMesh && e.object3D.parent === world.root) {
      if (world.root._listeners?.childremoved?.length || e.object3D._listeners?.removed?.length) world.root.remove(e.object3D);
      else detach.add(e.object3D);
      rec.detached = true;
    }
    // Three still walks invisible children. Their baked transforms stay
    // constant until unbatch, including while their live siblings animate.
    rec.frozen = rec.hidden.filter(m => m.children.length===0 && m.matrixAutoUpdate && m.matrixWorldAutoUpdate);
    for (const mesh of rec.frozen) mesh.matrixAutoUpdate = mesh.matrixWorldAutoUpdate = false;
    if (e.object3D && rec.all) { e.object3D.matrixAutoUpdate = false; e.object3D.matrixWorldAutoUpdate = false; }
  }
  if(detach.size){
    const children=world.root.children;
    let n=0;
    for(const child of children) {
      if(detach.has(child))child.parent=null;
      else children[n++]=child;
    }
    children.length=n;
  }
  root.updateMatrixWorld(true);
  stats.materialsIn = mats.size; stats.materialsOut = new Set([...canon.values()]).size;
  stats.ms = +(performance.now() - t0).toFixed(1);

  return {
    root, stats, stream, bounds,
    has: (e) => recs.has(e),
    unbatch(e) {
      const rec = recs.get(e); if (!rec) return false;
      recs.delete(e); e._batched = false;
      if (rec.detached) world.root.add(e.object3D);
      for (const m of rec.hidden) m.visible = true;
      for (const m of rec.frozen) m.matrixAutoUpdate = m.matrixWorldAutoUpdate = true;
      if (e.object3D) { e.object3D.matrixWorldAutoUpdate = true; }
      const ch = chunks.get(rec.chunk); if (ch) { ch.members.delete(e); if(ch.loaded) buildChunk(rec.chunk); root.updateMatrixWorld(true); }
      return true;
    },
    dispose() {
      stream?.dispose();
      for (const ch of chunks.values()) for (const m of ch.meshes) { if(m.isInstancedMesh) m.dispose(); else m.geometry.dispose(); }
      chunks.clear(); recs.clear(); root.parent?.remove(root); root.clear();
    },
  };
}

function mergeGroup(g, rootInv) {
  const { material, needsAoBase } = batchMaterial(g.mat);
  let nv = 0, ni = 0, hasUv = false, colSize = 0;
  const needColor = !!material.vertexColors;
  for (const it of g.list) {
    const geo = it.mesh.geometry, pc = geo.attributes.position.count;
    nv += pc; ni += geo.index ? geo.index.count : pc;
    if (geo.attributes.uv) hasUv = true;
    if (needColor && geo.attributes.color) colSize = Math.max(colSize, geo.attributes.color.itemSize);
  }
  if (!nv) return null;
  if (needColor && !colSize) colSize = 3;
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = hasUv ? new Float32Array(nv * 2) : null;
  const col = needColor ? new Float32Array(nv * colSize).fill(1) : null, aob = needsAoBase ? new Float32Array(nv) : null;
  const idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
  let vo = 0, io = 0;
  for (const it of g.list) {
    const mesh = it.mesh, geo = mesh.geometry, P = geo.attributes.position, N = geo.attributes.normal, U = geo.attributes.uv, C = geo.attributes.color;
    _m.multiplyMatrices(rootInv, mesh.matrixWorld); _n.getNormalMatrix(_m);
    const flip = _m.determinant() < 0, pc = P.count;
    const e = _m.elements, ne = _n.elements, base = vo * 3;
    const pa = !P.isInterleavedBufferAttribute && P.itemSize === 3 ? P.array : null, na = N && !N.isInterleavedBufferAttribute && N.itemSize === 3 ? N.array : null, ua = U && !U.isInterleavedBufferAttribute && U.itemSize === 2 ? U.array : null;
    for (let i = 0; i < pc; i++) {
      const j = base + i * 3;
      let x, y, z;
      if (pa) { x = pa[i * 3]; y = pa[i * 3 + 1]; z = pa[i * 3 + 2]; } else { x = P.getX(i); y = P.getY(i); z = P.getZ(i); }
      pos[j] = e[0] * x + e[4] * y + e[8] * z + e[12]; pos[j + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; pos[j + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
      if (N) {
        if (na) { x = na[i * 3]; y = na[i * 3 + 1]; z = na[i * 3 + 2]; } else { x = N.getX(i); y = N.getY(i); z = N.getZ(i); }
        const nx = ne[0] * x + ne[3] * y + ne[6] * z, ny = ne[1] * x + ne[4] * y + ne[7] * z, nz = ne[2] * x + ne[5] * y + ne[8] * z;
        const l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1; nor[j] = nx / l; nor[j + 1] = ny / l; nor[j + 2] = nz / l;
      } else nor[j + 1] = 1;
      if (uv && U) { if (ua) { uv[(vo + i) * 2] = ua[i * 2]; uv[(vo + i) * 2 + 1] = ua[i * 2 + 1]; } else { uv[(vo + i) * 2] = U.getX(i); uv[(vo + i) * 2 + 1] = U.getY(i); } }
      if (col && C) { const k = (vo + i) * colSize; col[k] = C.getX(i); col[k + 1] = C.getY(i); col[k + 2] = C.getZ(i); if (colSize === 4) col[k + 3] = C.itemSize > 3 ? C.getW(i) : 1; }
      if (aob) aob[vo + i] = it.base;
    }
    const I = geo.index;
    if (I) { const n = I.count, ia = I.isInterleavedBufferAttribute ? null : I.array; for (let t = 0; t < n; t += 3) { const a = ia ? ia[t] : I.getX(t), b = ia ? ia[t + 1] : I.getX(t + 1), c = ia ? ia[t + 2] : I.getX(t + 2); idx[io++] = vo + a; if (flip) { idx[io++] = vo + c; idx[io++] = vo + b; } else { idx[io++] = vo + b; idx[io++] = vo + c; } } }
    else { for (let t = 0; t + 2 < pc; t += 3) { idx[io++] = vo + t; if (flip) { idx[io++] = vo + t + 2; idx[io++] = vo + t + 1; } else { idx[io++] = vo + t + 1; idx[io++] = vo + t + 2; } } }
    vo += pc;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  if (uv) geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  if (col) geo.setAttribute('color', new THREE.BufferAttribute(col, colSize));
  if (aob) geo.setAttribute('aoBase', new THREE.BufferAttribute(aob, 1));
  geo.setIndex(new THREE.BufferAttribute(io < ni ? idx.subarray(0, io) : idx, 1));
  geo.computeBoundingSphere(); geo.computeBoundingBox();
  installOccluder(material); // F1: merged statics dither between the lens and the hero (no-op for kit materials: already patched)
  const mesh = new THREE.Mesh(geo, material);
  mesh.name = 'static-batch'; mesh.castShadow = g.cast; mesh.receiveShadow = g.recv; mesh.renderOrder = g.ro;
  mesh.matrixAutoUpdate = false; mesh.userData.batch = true;
  if (g.sink) { mesh.userData.tbSink = g.sink; if (g.road) mesh.userData.tbRoad = true; } // fx_overlap depth sink of the merged parts (gfx/depthOrder.js)
  return mesh;
}
