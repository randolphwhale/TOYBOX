// Page half of spin.mjs: every look of a piece from all round, close up, with two automatic checks per picture.
import * as THREE from 'three';
import { lights, contentBox } from './stage.js';
import piece from 'PIECE';
const S = 400, r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setSize(S, S); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.toneMapping = THREE.NoToneMapping;
const VIEWS = [...Array.from({ length: 12 }, (_, i) => [i * 30, 14]), [15, 48], [105, 48], [195, 48], [285, 48], [40, -1], [130, -1], [220, -1], [310, -1]], COLS = 5;
window.looks = () => (piece.variants?.length ? piece.variants.map((v) => v.label) : ['default']);
// Everything drawn, as loose triangles in the world: colour of the surface, a number per triangle, and whether the material shows its back on purpose
function soup(model) {
  const p = [], id = [], two = [], tri = []; let n = 0; model.updateMatrixWorld(true);
  model.traverseVisible((m) => { if (!m.isMesh || m.material.blending === THREE.AdditiveBlending || m.material.transparent) return; const g = m.geometry, P = g.attributes.position, ix = g.index, N = ix ? ix.count : P.count, a = new THREE.Vector3(), flip = m.matrixWorld.determinant() < 0; const both = m.material.side === THREE.DoubleSide ? 1 : 0;
    for (let i = 0; i < N; i += 3) { for (const k of flip ? [0, 2, 1] : [0, 1, 2]) { a.fromBufferAttribute(P, ix ? ix.getX(i + k) : i + k).applyMatrix4(m.matrixWorld); p.push(a.x, a.y, a.z); id.push(n); two.push(both); } n++; } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('tid', new THREE.Float32BufferAttribute(id, 1)); g.setAttribute('two', new THREE.Float32BufferAttribute(two, 1)); return g;
}
const MAT = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { e: { value: 0 }, mode: { value: 0 } }, vertexShader: 'attribute float tid; attribute float two; varying float vT; varying float vTwo; varying float vY; uniform float e; void main(){ vT = tid; vTwo = two; vY = position.y; vec4 q = modelViewMatrix * vec4(position, 1.); q.z += e * (fract(sin(tid * 12.9898) * 43758.5453) - .5); vec4 c = projectionMatrix * q; vec4 o = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_Position = vec4(o.xy / o.w * c.w, c.z, c.w); }',
  fragmentShader: 'varying float vT; varying float vTwo; varying float vY; uniform float mode; void main(){ if (mode > .5) { gl_FragColor = gl_FrontFacing || vTwo > .5 || vY < .03 ? vec4(0.,.3,0.,1.) : vec4(1.,0.,0.,1.); return; } if (vY < .03) { gl_FragColor = vec4(1.); return; } float t = floor(vT + .5) + 1.; gl_FragColor = vec4(mod(t, 256.) / 255., mod(floor(t / 256.), 256.) / 255., floor(t / 65536.) / 255., 1.); }' });
window.spin = ({ variant = 0, t = 0.6, zoom = 1, views = VIEWS }) => {
  const opts = piece.variants?.[variant]?.opts || {}, model = piece.build({ ...opts }); if (piece.animate) piece.animate(model, t, { ...opts });
  const b = contentBox(model), c = b.getCenter(new THREE.Vector3()), R = b.getSize(new THREE.Vector3()).length() / 2, scene = new THREE.Scene(); scene.background = new THREE.Color(0xff9fe0); scene.add(model); lights(scene, Math.max(3, R * 1.7), c); // pink: a hole shows at once
  const chk = new THREE.Scene(); chk.background = new THREE.Color(0); chk.add(new THREE.Mesh(soup(model), MAT)); const rt = new THREE.WebGLRenderTarget(S, S, { samples: 0 }), read = () => { const d = new Uint8Array(S * S * 4); r.setRenderTarget(rt); r.render(chk, cam); r.readRenderTargetPixels(rt, 0, 0, S, S, d); r.setRenderTarget(null); return d; };
  // low views stand on the ground and look up; the ground hides what the game never shows
  const floor = 0, slab = (m) => { const q = new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), m); q.position.y = 0.001; return q; }; scene.add(slab(new THREE.MeshBasicMaterial({ color: 0x7ccf4a }))); chk.add(slab(new THREE.MeshBasicMaterial({ color: 0x004d00 })));
  const cam = new THREE.PerspectiveCamera(28, 1, 0.05, 500), out = document.createElement('canvas'), rows = Math.ceil(views.length / COLS); out.width = S * COLS; out.height = S * rows; const g = out.getContext('2d'), bad = [];
  views.forEach(([az, el], i) => {
    const A = az * Math.PI / 180, E = el * Math.PI / 180, d = R * 0.92 / zoom / Math.sin(14 * Math.PI / 180); cam.position.set(c.x + Math.sin(A) * Math.cos(E) * d, c.y + Math.sin(E) * d, c.z + Math.cos(A) * Math.cos(E) * d); if (el < 0) cam.position.y = floor + 0.12; cam.lookAt(c); cam.near = d / 50; cam.far = d * 5; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    r.render(scene, cam); const X = (i % COLS) * S, Y = Math.floor(i / COLS) * S; g.drawImage(r.domElement, X, Y);
    MAT.uniforms.mode.value = 1; MAT.uniforms.e.value = 0; const back = read(); MAT.uniforms.mode.value = 0; MAT.uniforms.e.value = 0.003; const I = read(); MAT.uniforms.e.value = -0.003; const J = read();
    let nb = 0, nf = 0; const mark = g.createImageData(S, S); const fl = new Uint8Array(S * S); for (let q = 0; q < S * S; q++) { if (back[q * 4] > 128 && back[q * 4 + 4] > 128 && back[(q + S) * 4] > 128 && back[(q + S) * 4 + 4] > 128) { // 2 x 2 pixels, so a face seen edge-on does not count
      nb++; const o = ((S - 1 - (q / S | 0)) * S + q % S) * 4; mark.data[o] = 255; mark.data[o + 3] = 255; } fl[q] = I[q * 4] !== J[q * 4] || I[q * 4 + 1] !== J[q * 4 + 1] ? 1 : 0; }
    for (let y = 1; y < S - 1; y++) for (let x = 1; x < S - 1; x++) { let all = 1; for (let u = -1; u < 2 && all; u++) for (let v = -1; v < 2; v++) if (!fl[(y + u) * S + x + v]) { all = 0; break; } if (all) { nf++; const o = ((S - 1 - y) * S + x) * 4; mark.data[o] = 255; mark.data[o + 1] = 255; mark.data[o + 3] = 255; } }
    if (nb > 1 || nf > 40) { bad.push([az, el, 'back ' + nb, 'flicker ' + nf]); const m = document.createElement('canvas'); m.width = m.height = S; m.getContext('2d').putImageData(mark, 0, 0); g.strokeStyle = '#f00'; g.lineWidth = 3; g.strokeRect(X + 2, Y + 2, S - 4, S - 4); g.drawImage(m, X + S * 0.7, Y + S * 0.7, S * 0.3, S * 0.3); }
    g.font = '16px sans-serif'; g.fillStyle = '#000'; g.fillText(`${az} / ${el}`, X + 6, Y + 18);
  });
  rt.dispose(); return { bad, png: out.toDataURL('image/jpeg', 0.88) };
};
