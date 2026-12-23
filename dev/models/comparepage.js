import * as THREE from 'three';
import { makePip } from './pip.js';
import { lights, contentBox } from './stage.js';
import { terrainBlockMesh } from '../../src/gfx/terrainBlock.js';
import piece from 'PIECE';
const p = [].concat(piece)[0], un = (s, T) => new T(Uint8Array.from(atob(s), (c) => c.charCodeAt(0)).buffer);
function loadOld(list) { // what dev/models/legacy.mjs exported
  const root = new THREE.Group(), ramp = new THREE.DataTexture(new Uint8Array([105, 185, 255]), 3, 1, THREE.RedFormat); ramp.minFilter = ramp.magFilter = THREE.NearestFilter; ramp.needsUpdate = true;
  for (const q of list) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(un(q.p, Int16Array), (x) => x * q.m / 32767), 3)); g.setAttribute('normal', new THREE.BufferAttribute(un(q.n, Int8Array), 3, true)); if (q.k) g.setAttribute('color', new THREE.BufferAttribute(un(q.k, Uint8Array), 3, true));
    const see = q.o < 1, m = q.b ? new THREE.MeshBasicMaterial({ color: q.c }) : new THREE.MeshToonMaterial({ color: q.c, gradientMap: ramp }); m.side = q.ds; m.vertexColors = !!q.k; m.transparent = see; m.opacity = q.o; m.depthWrite = !see; if (q.e && !q.b) m.emissive.set(q.e); const h = new THREE.Mesh(g, m); h.castShadow = !see; h.receiveShadow = true; root.add(h); }
  return root;
}
window.draw = (o, legacy) => {
  const W = o.close ? 900 : o.strip ? 420 : 560, H = o.close ? 760 : o.strip ? 400 : 420, r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setPixelRatio(1); r.setSize(W, H); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.toneMapping = THREE.NoToneMapping;
  const opts = o.variant >= 0 ? p.variants[o.variant].opts : {}, model = legacy ? loadOld(legacy) : p.build({ ...opts }), pose = (t) => { if (!legacy) p.animate?.(model, t, { ...opts }); };
  const [sx, sy, sz] = p.size, box = new THREE.Box3(new THREE.Vector3(-sx / 2, 0, -sz / 2), new THREE.Vector3(sx / 2, Math.max(sy, 1), sz / 2)), scene = new THREE.Scene(); scene.background = new THREE.Color(0x8fd3ff); pose(o.t);
  if (o.variant >= 0 || !legacy) box.union(contentBox(model)); const mid = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3()), gw = Math.max(size.x, size.z) * 1.35 + 5, floor = Math.min(0, box.min.y), ground = terrainBlockMesh(gw, 2, gw); ground.position.set(mid.x + 0.4, floor - 2.002, mid.z);
  const pip = makePip(1); pip.position.set(box.max.x + 0.75, floor, mid.z); scene.add(ground, model, pip); lights(scene, Math.max(3, size.length() * 0.9), mid); const all = box.clone(); if (!o.close) all.union(contentBox(pip)); const S = all.getBoundingSphere(new THREE.Sphere());
  const shots = o.strip ? o.strip.map((t) => [o.az, o.el, t]) : o.close ? [[o.az, o.el, o.t], [o.az, o.el, o.t, 'px']] : [[-0.55, 0.3, o.t], [0, 0.1, o.t], [Math.PI - 0.55, 0.35, o.t], [-0.3, 0.42, o.t, 'px']], cols = o.strip ? Math.min(5, shots.length) : shots.length, c = document.createElement('canvas'); c.width = W * cols; c.height = H * Math.ceil(shots.length / cols); const g = c.getContext('2d'), cam = new THREE.PerspectiveCamera(32, W / H, 0.05, 900);
  shots.forEach(([az, el, t, px], i) => { pose(t); const at = o.close && o.at ? new THREE.Vector3(...o.at) : S.center, d = (o.close && o.r ? o.r : S.radius * (px && !o.close ? 1.15 : 0.95)) / o.zoom / Math.sin(16 * Math.PI / 180); cam.position.set(at.x + Math.sin(az) * Math.cos(el) * d, Math.max(at.y + Math.sin(el) * d, el < 0 ? -99 : floor + 0.1), at.z + Math.cos(az) * Math.cos(el) * d); cam.near = d / 100; cam.far = d * 40; cam.updateProjectionMatrix(); cam.lookAt(at); ground.visible = el >= 0;
    if (px) r.setSize(Math.round(240 * W / H), 240, false); r.render(scene, cam); const X = (i % cols) * W, Y = Math.floor(i / cols) * H; g.imageSmoothingEnabled = !px; g.drawImage(r.domElement, X, Y, W, H); if (px) r.setSize(W, H, false); if (o.strip) { g.font = '18px sans-serif'; g.fillStyle = '#fff'; g.fillText(t + ' s', X + 8, Y + H - 10); } });
  return c.toDataURL('image/jpeg', 0.92);
};
