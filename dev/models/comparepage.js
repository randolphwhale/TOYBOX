import * as THREE from 'three';
import { makePip } from './pip.js';
import { lights, contentBox } from './stage.js';
import { terrainBlockMesh } from '../../src/gfx/terrainBlock.js';
import now from 'NEW';
import r2 from 'ROUND2';
const bytes = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)).buffer;
async function old(data) { // the compact export legacypage.js writes
  const g = new THREE.Group(); for (const d of data) {
    const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(new Int16Array(bytes(d.p)), (x) => x / 32767 * d.m), 3)); q.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(bytes(d.n)), 3, true)); if (d.u) q.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(bytes(d.u)), 2)); if (d.k) q.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(bytes(d.k)), 3, true));
    let map = null; if (d.t) { const i = new Image(); i.src = d.t; await i.decode(); map = new THREE.Texture(i); map.colorSpace = THREE.SRGBColorSpace; map.wrapS = map.wrapT = THREE.RepeatWrapping; if (d.rep) { map.repeat.set(d.rep[0], d.rep[1]); map.offset.set(d.rep[2], d.rep[3]); } map.needsUpdate = true; }
    const o = { color: d.c, map, vertexColors: !!d.k, transparent: d.o < 1, opacity: d.o, side: d.ds, alphaTest: d.at || 0 }, m = new THREE.Mesh(q, d.b ? new THREE.MeshBasicMaterial(o) : new THREE.MeshLambertMaterial({ ...o, emissive: d.e })); m.castShadow = m.receiveShadow = d.o >= 1; g.add(m); }
  return g;
}
window.compare = async (data, { variant, t, views, scale }) => {
  const W = Math.round(1200 * scale), H = Math.round(560 * scale), r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setPixelRatio(1); r.setSize(W, H); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
  const one = (p, o) => { const g = p.build({ ...o }); p.animate?.(g, t, { ...o }); return g; }, opts = variant >= 0 ? now.variants[variant].opts : {}, list = [await old(data), one(r2, r2.variants?.[Math.max(0, variant)]?.opts || {}), one(now, opts), makePip(1)];
  const V = views || [['Legacy, round 2, new', -0.42, 0.22], ['back', Math.PI - 0.45, 0.3], ['game camera', -0.2, 0.5]], c = document.createElement('canvas'); c.width = W; c.height = H * V.length; const q = c.getContext('2d');
  V.forEach(([name, az, el], i) => {
    const s = new THREE.Scene(); s.background = new THREE.Color(0x8fd3ff); let x = 0; const all = new THREE.Box3(), row = Math.cos(az) < 0 ? [...list].reverse() : list; // left to right is always old, round 2, new, Pip
    const dir = Math.cos(az) < 0 ? 1 : 1; row.forEach((g) => { g.position.set(0, 0, 0); const b = contentBox(g), w = b.max.x - b.min.x; g.position.x = dir * (x - b.min.x); x += w + 0.55; s.add(g); all.union(contentBox(g)); });
    const k = all.getCenter(new THREE.Vector3()), z = all.getSize(new THREE.Vector3()), gw = Math.max(z.x, z.z) + 8, ground = terrainBlockMesh(gw, 2, gw); ground.position.set(k.x, -2.002, k.z); s.add(ground); lights(s, z.length() * 0.62, k);
    const cam = new THREE.PerspectiveCamera(24, W / H, 0.1, 900), D = Math.max((z.x * Math.abs(Math.cos(az)) + z.z * Math.abs(Math.sin(az))) / (W / H), z.y * Math.cos(el) + z.z * Math.sin(el)) * 0.56 / Math.tan(12 * Math.PI / 180) + z.z * 0.5; cam.position.set(k.x + Math.sin(az) * Math.cos(el) * D, k.y + Math.sin(el) * D, k.z + Math.cos(az) * Math.cos(el) * D); cam.lookAt(k); r.render(s, cam); q.drawImage(r.domElement, 0, i * H);
    q.font = '18px sans-serif'; q.fillStyle = '#0008'; q.fillRect(0, i * H, q.measureText(name).width + 14, 26); q.fillStyle = '#fff'; q.fillText(name, 7, i * H + 19);
  });
  return c.toDataURL('image/jpeg', 0.92);
};
