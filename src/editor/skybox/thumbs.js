// Little pictures of the skybox pieces for the palette, drawn once with the editor's own renderer.
import * as THREE from 'three';
import { createSkybox } from '../../skybox/scene.js';
import { skyboxPiece } from '../../skybox/pieces.js';

const W = 208, H = 156, made = new Map(); let studio = null;
export function pieceThumb(renderer, id, colour = 0) {
  const key = id + ':' + colour; let cv = made.get(key);
  if (!cv) {
    cv = document.createElement('canvas'); cv.width = W; cv.height = H; made.set(key, cv);
    try { draw(renderer, id, colour, cv); } catch (e) { console.warn('[skybox] thumbnail', id, e); }
  }
  const out = document.createElement('canvas'); out.width = W; out.height = H; out.getContext('2d').drawImage(cv, 0, 0); return out;
}
function draw(r, id, colour, cv) {
  if (!studio) {
    const scene = new THREE.Scene(), sky = createSkybox(scene); sky.uniforms.uHazeK.value = 0; sky.uniforms.uSun.value.set(-0.45, 0.75, 0.6).normalize(); sky.uniforms.uShade.value.set(0xaec9e6);
    studio = { scene, sky, cam: new THREE.PerspectiveCamera(24, W / H, 1, 4000), rt: new THREE.WebGLRenderTarget(W, H, { samples: 4 }) };
  }
  const { scene, sky, cam, rt } = studio, def = skyboxPiece(id);
  sky.setEditing(true); sky.set({ v: 1, base: 'none', pieces: [{ k: id, a: 180, d: 250, y: 34, s: 1, c: colour, r: -18 }] });
  const o = sky.objectFor(0); if (!o) return; o.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(o), c = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3()), t = Math.tan((cam.fov / 2) * Math.PI / 180);
  const dist = Math.max(size.y / 2 / t, size.x / 2 / t / cam.aspect) * 1.1 + size.z / 2, tilt = def.cloud || def.light ? 0.04 : 0.2;
  cam.position.set(c.x, c.y + Math.sin(tilt) * dist, c.z + Math.cos(tilt) * dist); cam.lookAt(c); cam.updateMatrixWorld();
  const was = r.getRenderTarget(), col = r.getClearColor(new THREE.Color()), al = r.getClearAlpha(), buf = new Uint8Array(W * H * 4);
  r.setRenderTarget(rt); r.setClearColor(0, 0); r.clear(); r.render(scene, cam); r.readRenderTargetPixels(rt, 0, 0, W, H, buf); r.setRenderTarget(was); r.setClearColor(col, al);
  const g = cv.getContext('2d'), im = g.createImageData(W, H), enc = (v) => { v /= 255; return 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055); };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = ((H - 1 - y) * W + x) * 4, k = (y * W + x) * 4, a = buf[i + 3], u = a ? 255 / a : 0; for (let n = 0; n < 3; n++) im.data[k + n] = enc(Math.min(255, buf[i + n] * u)); im.data[k + 3] = a; }
  g.putImageData(im, 0, 0);
}
