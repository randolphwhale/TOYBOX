import * as THREE from 'three';
import { makeLad } from './lad.js';
import { lights, hitboxMesh, contentBox } from './stage.js';
import { terrainBlockMesh } from '../../src/gfx/terrainBlock.js';
import piece from 'PIECE';
import * as kit from '../../src/successor/models/worldkit.js';
const W = 640, H = 480, r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setSize(W, H); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.toneMapping = THREE.NoToneMapping;
const list = [].concat(piece);
window.pieces = list.map((p) => ({ id: p.id, variants: (p.variants || []).map((v) => v.label) }));
window.sheet = (id, { variant = -1, t = null, zoom = 1, views = null, night = false } = {}) => {
  const p = list.find((q) => q.id === id) || list[0], opts = variant >= 0 ? p.variants[variant].opts : {};
  const t0 = performance.now(), model = p.build({ ...opts }), ms = performance.now() - t0; if (p.animate) p.animate(model, t ?? 0.6, { ...opts });
  const b = contentBox(model), sz = b.getSize(new THREE.Vector3()), ctr = b.getCenter(new THREE.Vector3()), rad = Math.max(1.05, sz.length() / 2);
  const scene = new THREE.Scene(); scene.background = new THREE.Color(night ? 0x26325e : 0x8fd3ff);
  const gw = Math.max(sz.x, sz.z) * 1.35 + 5, ground = terrainBlockMesh(gw, 2, gw); ground.position.set(ctr.x + 0.4, Math.min(0, b.min.y) - 2.002, ctr.z); scene.add(ground, model);
  lights(scene, Math.max(3, rad * 1.7), ctr); const lad = makeLad(1); lad.position.set(b.max.x + 0.75, Math.min(0, b.min.y), ctr.z); scene.add(lad); const hb = hitboxMesh(typeof p.hitbox === 'function' ? p.hitbox(opts) : p.hitbox); hb.visible = false; scene.add(hb);
  const out = document.createElement('canvas'); const V = views || [['3/4', -0.55, 0.3], ['front', 0, 0.1], ['back 3/4', Math.PI - 0.55, 0.35], ['side', Math.PI / 2, 0.12], ['pixel look, game camera', -0.3, 0.42, 'px'], ['close / hitbox', 0.55, 0.5, 'hit']];
  const cols = 3, rows = Math.ceil(V.length / cols); out.width = W * cols; out.height = H * rows; const g = out.getContext('2d'); const cam = new THREE.PerspectiveCamera(32, W / H, 0.05, 900);
  V.forEach(([name, az, el, mode], i) => {
    lad.visible = mode !== 'hit' && name !== 'side'; hb.visible = mode === 'hit'; const all = b.clone(); if (lad.visible) all.union(contentBox(lad)); const s = all.getBoundingSphere(new THREE.Sphere()); let R = s.radius * (mode === 'px' ? 1.15 : 0.95) / zoom, c = s.center; if (mode === 'hit' || name === 'side') { R = Math.max(0.35, sz.length() / 2) * 1.02 / zoom; c = ctr; }
    const d = R / Math.sin(16 * Math.PI / 180); cam.position.set(c.x + Math.sin(az) * Math.cos(el) * d, Math.max(c.y + Math.sin(el) * d, ground.position.y + 2.1), c.z + Math.cos(az) * Math.cos(el) * d); cam.lookAt(c); cam.near = d / 100; cam.far = d * 40; cam.updateProjectionMatrix();
    if (mode === 'px') { r.setPixelRatio(1); r.setSize(320, 240, false); } r.render(scene, cam); g.imageSmoothingEnabled = mode !== 'px'; g.drawImage(r.domElement, (i % cols) * W, Math.floor(i / cols) * H, W, H); if (mode === 'px') r.setSize(W, H, false);
    g.font = '20px sans-serif'; g.fillStyle = '#0008'; g.fillRect((i % cols) * W, Math.floor(i / cols) * H, 12 + g.measureText(name).width, 28); g.fillStyle = '#fff'; g.fillText(name, (i % cols) * W + 6, Math.floor(i / cols) * H + 21);
  });
  window.lastPNG = out.toDataURL('image/jpeg', 0.9); return { id: p.id, ...kit.countTris(model), buildMs: Math.round(ms), size: sz.toArray().map((x) => +x.toFixed(2)), min: b.min.toArray().map((x) => +x.toFixed(2)), max: b.max.toArray().map((x) => +x.toFixed(2)), declared: p.size };
};
