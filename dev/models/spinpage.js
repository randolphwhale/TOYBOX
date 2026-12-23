import * as THREE from 'three';
import { lights, contentBox } from './stage.js';
import { terrainBlockMesh } from '../../src/gfx/terrainBlock.js';
import piece from 'PIECE';
const p = [].concat(piece)[0], W = 400, H = 330, COLS = 5;
const inside = new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexShader: 'void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}', fragmentShader: 'void main(){gl_FragColor=gl_FrontFacing?vec4(0.0,0.0,0.0,1.0):vec4(1.0,0.0,1.0,1.0);}' });
const VIEWS = [...Array.from({ length: 12 }, (_, i) => [i * 30 + 10, 14]), [20, 2], [110, 2], [200, 2], [290, 2], [35, 65], [215, 65], [40, -35], [220, -35]]; // degrees around and up; below 0 the ground is hidden
window.spin = (o) => {
  const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setPixelRatio(1); r.setSize(W, H); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.toneMapping = THREE.NoToneMapping;
  const opts = p.variants?.[o.variant]?.opts || {}, model = p.build({ ...opts }); p.animate?.(model, o.t, { ...opts }); model.updateMatrixWorld(true);
  const box = contentBox(model), mid = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3()), gw = Math.max(size.x, size.z) * 1.35 + 5, ground = terrainBlockMesh(gw, 2, gw); ground.position.set(mid.x, -2.002, mid.z);
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x8fd3ff); scene.add(ground, model); lights(scene, Math.max(3, size.length() * 0.9), mid);
  const at = o.at ? new THREE.Vector3(...o.at) : mid, R = o.r || size.length() / 2, views = o.views || VIEWS, c = document.createElement('canvas'); c.width = W * COLS; c.height = H * Math.ceil(views.length / COLS);
  const g = c.getContext('2d'), cam = new THREE.PerspectiveCamera(32, W / H, 0.05, 900), gl = r.getContext(), read = () => { const a = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, a); return a; }, notes = [];
  views.forEach(([az, el], i) => {
    const a = az * Math.PI / 180, e = el * Math.PI / 180, d = R * 0.92 / Math.sin(16 * Math.PI / 180); cam.position.set(at.x + Math.sin(a) * Math.cos(e) * d, at.y + Math.sin(e) * d, at.z + Math.cos(a) * Math.cos(e) * d); if (el >= 0) cam.position.y = Math.max(cam.position.y, 0.08); cam.lookAt(at); ground.visible = el >= 0;
    const near = (k) => { cam.near = d * k; cam.far = d * 40; cam.updateProjectionMatrix(); r.render(scene, cam); return read(); };
    const one = near(0.01), two = near(0.083); let flick = 0; for (let k = 0; k < one.length; k += 4) if (Math.abs(one[k] - two[k]) + Math.abs(one[k + 1] - two[k + 1]) + Math.abs(one[k + 2] - two[k + 2]) > 60) flick++;
    const X = (i % COLS) * W, Y = Math.floor(i / COLS) * H; g.drawImage(r.domElement, X, Y);
    // the same view with the inside of every one-sided surface in magenta: a pixel of it is a hole
    const kept = []; model.traverse((m) => { if (m.isMesh) { const many = [].concat(m.material); kept.push([m, m.material, m.visible]); if (many.some((x) => x.side === THREE.DoubleSide || x.transparent)) m.visible = many.some((x) => x.transparent) ? false : m.visible && !m.userData.noBatch; if (!many.some((x) => x.side === THREE.DoubleSide)) m.material = inside; } });
    r.render(scene, cam); const three = read(); kept.forEach(([m, mat, v]) => { m.material = mat; m.visible = v; }); let hole = 0; for (let k = 0; k < three.length; k += 4) if (three[k] > 200 && three[k + 1] < 60 && three[k + 2] > 200) { hole++; const q = k / 4; g.fillStyle = '#f0f'; if (o.mark) g.fillRect(X + (q % W), Y + H - 1 - Math.floor(q / W), 1, 1); }
    g.font = '15px sans-serif'; g.fillStyle = '#fff'; g.fillText(`${az} / ${el}` + (hole ? `  inside ${hole}` : '') + (flick ? `  flicker ${flick}` : ''), X + 6, Y + H - 8); if (hole > 3 || flick > 3) notes.push(`${az}/${el}: inside ${hole}, flicker ${flick}`);
  });
  return { png: c.toDataURL('image/jpeg', 0.92), notes };
};
