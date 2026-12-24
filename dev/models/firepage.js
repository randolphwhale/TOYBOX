import * as THREE from 'three';
import { makeLad } from './lad.js';
import { terrainBlockMesh } from '../../src/gfx/terrainBlock.js';
import { FIRES } from '../../src/successor/models/r3/_hazards_fires.js';
import { makeBlaze, runBlaze } from '../../src/successor/models/r3/_hazards_blaze.js';
let R, S = {};
window.setup = ({ w, h, ids, night, gap = 2.6, ball, solo }) => {
  if (!R) { R = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); R.setPixelRatio(1); R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap; document.body.append(R.domElement); }
  R.setSize(w, h); const scene = new THREE.Scene(), n = ids.length; scene.background = new THREE.Color(night ? 0x18245a : 0x8fd3ff);
  scene.add(new THREE.HemisphereLight(night ? 0x627ac8 : 0xcfeaff, night ? 0x28305a : 0xb39a7a, night ? 0.6 : 1.25)); const sun = new THREE.DirectionalLight(night ? 0x9fb8ff : 0xfff3dc, night ? 0.6 : 2.6); sun.position.set(-4, 9, 6); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); const c = sun.shadow.camera; c.left = c.bottom = -9; c.right = c.top = 9; c.far = 40; sun.shadow.normalBias = 0.05; scene.add(sun);
  const W = Math.max(8, n * gap + 5), g = terrainBlockMesh(W, 2, 9); g.position.y = -2.002; scene.add(g);
  const list = ids.map((id, i) => { const b = makeBlaze(ball ? { ...FIRES[id], body: null, ...FIRES[id].ball } : FIRES[id]); b.position.x = (i - (n - 1) / 2) * gap; if (ball) { b.position.y = 0.9; b.rotation.z = Math.PI / 2; } scene.add(b); return b; });
  const lad = makeLad(1); lad.position.set((n / 2) * gap * 1 - gap / 2 + 1.5, 0, 0.2); if (!solo) scene.add(lad); S = { scene, list, n, gap, lad }; };
window.shot = ({ t, az = -0.25, el = 0.24, d = 7, x = 0, y = 0.9, fov = 30 }) => { S.list.forEach((b, i) => runBlaze(b, t + i * 0.37)); const cam = new THREE.PerspectiveCamera(fov, R.domElement.width / R.domElement.height, 0.1, 200); cam.position.set(x + Math.sin(az) * Math.cos(el) * d, y + Math.sin(el) * d, Math.cos(az) * Math.cos(el) * d); cam.lookAt(x, y, 0); R.render(S.scene, cam); return R.domElement.toDataURL('image/jpeg', 0.92); };
window.info = () => ({ ...R.info.render });
