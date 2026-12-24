// Page of compare.mjs: the Build 42 model, the round 2 model and the new one, each beside Lad on the same grass, same cameras.
import * as THREE from 'three';
import { makeLad } from './lad.js';
import { lights, contentBox } from './stage.js';
import { terrainBlockMesh } from '../../src/gfx/terrainBlock.js';
import now from 'PIECE';
import before from 'ROUND2';
const bytes = (s, T) => new T(Uint8Array.from(atob(s), (c) => c.charCodeAt(0)).buffer);
async function legacyGroup(j) { // legacy.mjs exports baked triangles, one entry per material
  const g = new THREE.Group();
  for (const d of j.data) {
    const q = new THREE.BufferGeometry(), P = Float32Array.from(bytes(d.p, Int16Array), (x) => x / 32767 * d.m), N = Float32Array.from(bytes(d.n, Int8Array), (x) => x / 127);
    q.setAttribute('position', new THREE.BufferAttribute(P, 3)); q.setAttribute('normal', new THREE.BufferAttribute(N, 3));
    if (d.u) q.setAttribute('uv', new THREE.BufferAttribute(bytes(d.u, Float32Array), 2));
    if (d.k) q.setAttribute('color', new THREE.BufferAttribute(Float32Array.from(bytes(d.k, Uint8Array), (x) => x / 255), 3));
    let map = null; if (d.t) { map = await new THREE.TextureLoader().loadAsync(d.t); map.colorSpace = THREE.SRGBColorSpace; map.wrapS = map.wrapT = THREE.RepeatWrapping; if (d.rep) { map.repeat.set(d.rep[0], d.rep[1]); map.offset.set(d.rep[2], d.rep[3]); } }
    const o = { color: d.c, map, vertexColors: !!d.k, side: d.ds, transparent: d.o < 1, opacity: d.o, alphaTest: d.at || 0 }; if (!d.b) o.emissive = d.e;
    const m = new THREE.Mesh(q, d.b ? new THREE.MeshBasicMaterial(o) : new THREE.MeshLambertMaterial(o)); m.castShadow = m.receiveShadow = d.o >= 1; g.add(m);
  }
  return g;
}
window.compare = async ({ legacy, variant = -1, t = null, zoom = 1, w = 640, h = 480 }) => {
  const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setSize(w, h); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
  const mk = (p) => { const o = variant >= 0 ? p.variants[variant]?.opts || {} : {}, g = p.build({ ...o }); p.animate?.(g, t ?? 0.6, { ...o }); return g; };
  const L = [['Build 42', legacy ? await legacyGroup(legacy) : null], ['Round 2', mk(before)], ['New', mk(now)]].filter((x) => x[1]);
  const V = [[-0.55, 0.3, ''], [-0.3, 0.55, 'px'], [2.6, 0.35, '']], out = document.createElement('canvas'); out.width = w * L.length; out.height = h * V.length; const q = out.getContext('2d'), cam = new THREE.PerspectiveCamera(32, w / h, 0.05, 900);
  const ref = contentBox(L[L.length - 1][1]);
  L.forEach(([name, model], i) => {
    const b = contentBox(model), s = new THREE.Scene(), sz = ref.getSize(new THREE.Vector3()), gw = Math.max(sz.x, sz.z) * 1.35 + 5, ground = terrainBlockMesh(gw, 2, gw), y0 = Math.min(0, b.min.y); s.background = new THREE.Color(0x8fd3ff);
    ground.position.set(ref.getCenter(new THREE.Vector3()).x + 0.4, y0 - 2.002, ref.getCenter(new THREE.Vector3()).z); s.add(ground, model); lights(s, Math.max(3, sz.length() * 0.85), ref.getCenter(new THREE.Vector3()));
    const lad = makeLad(1); lad.position.set(ref.max.x + 0.75, y0, ref.getCenter(new THREE.Vector3()).z); s.add(lad); const all = ref.clone().union(contentBox(lad)).getBoundingSphere(new THREE.Sphere());
    V.forEach(([a, e, m], j) => { const D = all.radius * (m ? 1.1 : 0.92) / zoom / Math.sin(16 * Math.PI / 180), c = all.center; cam.position.set(c.x + Math.sin(a) * Math.cos(e) * D, c.y + Math.sin(e) * D, c.z + Math.cos(a) * Math.cos(e) * D); cam.lookAt(c); cam.near = D / 100; cam.far = D * 40; cam.updateProjectionMatrix();
      if (m) r.setSize(320, 240, false); r.render(s, cam); q.imageSmoothingEnabled = !m; q.drawImage(r.domElement, i * w, j * h, w, h); if (m) r.setSize(w, h, false);
      if (!j) { q.font = `bold ${h / 20 | 0}px sans-serif`; q.fillStyle = '#0009'; q.fillRect(i * w, 0, q.measureText(name).width + 24, h / 14); q.fillStyle = '#fff'; q.fillText(name, i * w + 12, h / 19); } });
  });
  return out.toDataURL('image/jpeg', 0.92);
};
