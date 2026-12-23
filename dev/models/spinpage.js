// The page behind spin.mjs: turns one piece and looks for faults in the shape itself.
import PIECE from 'PIECE'; import * as kit from '../../src/successor/models/worldkit.js'; import { lights, contentBox } from './stage.js';
const { THREE } = kit, W = 400, H = 300, r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setSize(W, H); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.toneMapping = THREE.NoToneMapping;
// Inside faces in magenta: seen from outside they mean a hole or a missing side.
const inside = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }); inside.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace(/\}\s*$/, 'gl_FragColor = gl_FrontFacing ? vec4(0.,1.,0.,1.) : vec4(1.,0.,1.,1.); }'); };
const both = new THREE.MeshBasicMaterial({ color: 0x00ff00, side: THREE.DoubleSide }); // painted on both sides on purpose
const T = new THREE.WebGLRenderTarget(W * 2, H * 2), buf = new Uint8Array(W * H * 16);
const VIEWS = [...Array.from({ length: 12 }, (_, i) => [i * 30, 18]), ...Array.from({ length: 6 }, (_, i) => [i * 60 + 15, 52]), ...Array.from({ length: 4 }, (_, i) => [i * 90 + 40, -28]), [0, 88], [0, -88]];
// Faces that lie in the same plane, face the same way and overlap: those flicker. Returns the worst few.
function flicker(root) {
  root.updateMatrixWorld(true); const by = new Map(), v = new THREE.Vector3(), M4 = new THREE.Matrix4(); let mi = 0;
  root.traverse((m) => { if (!m.isMesh || !m.visible || m.material.transparent) return; mi++; const P = m.geometry.attributes.position, ix = m.geometry.index, n = ix ? ix.count : P.count, C = m.geometry.attributes.color;
    for (let k = 0; k < (m.isInstancedMesh ? m.count : 1); k++) { const mw = m.matrixWorld.clone(); if (m.isInstancedMesh) { m.getMatrixAt(k, M4); mw.multiply(M4); }
      for (let i = 0; i < n; i += 3) { const q = [0, 1, 2].map((j) => { const a = ix ? ix.getX(i + j) : i + j; if (m.isSkinnedMesh) { m.getVertexPosition(a, v); return v.clone().applyMatrix4(m.matrixWorld); } return new THREE.Vector3().fromBufferAttribute(P, a).applyMatrix4(mw); });
        const N = q[1].clone().sub(q[0]).cross(q[2].clone().sub(q[0])), A = N.length() / 2; if (A < 2e-5) continue; N.normalize(); const d = N.dot(q[0]), a0 = ix ? ix.getX(i) : i;
        const t = { q, N, d, A, mi, name: m.name || m.parent.name || '?', mat: m.material.uuid, col: C ? [C.getX(a0), C.getY(a0), C.getZ(a0)].map((x) => x.toFixed(2)).join() : '' }, key = (x, y, z) => x + ',' + y + ',' + z; const k0 = key(...[N.x, N.y, N.z].map((x) => Math.round(x * 20))); (by.get(k0) || by.set(k0, []).get(k0)).push(t); } } });
  const out = []; for (const L of by.values()) { L.sort((a, b) => a.d - b.d); for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length && L[j].d - L[i].d < 0.0015; j++) { const a = L[i], b = L[j]; if (a.mat === b.mat && a.col === b.col || a.N.dot(b.N) < 0.9998) continue; const A = overlap(a, b); if (A > 5e-4 && open(a, root) && open(b, root)) out.push([+A.toFixed(4), a.name + '/' + b.name, a.q[0].toArray().map((x) => +x.toFixed(2)).join(' '), a.N.toArray().map((x) => +x.toFixed(1)).join(' ')]); } }
  return out.sort((a, b) => b[0] - a[0]);
}
// Can the outside see this face? Looking straight out from it, the first thing met must not be the inside of something.
const ray = new THREE.Raycaster(); function open(t, root) { const p = t.q[0].clone().add(t.q[1]).add(t.q[2]).divideScalar(3).addScaledVector(t.N, 0.002); ray.set(p, t.N); const ms = []; root.traverse((m) => { if (m.isMesh && !m.material.transparent) ms.push(m); }); const s = ms.map((m) => m.material.side); ms.forEach((m) => { m.material.side = THREE.DoubleSide; }); const h = ray.intersectObjects(ms, false)[0]; ms.forEach((m, i) => { m.material.side = s[i]; }); return !h || h.face.normal.clone().transformDirection(h.object.matrixWorld).dot(t.N) < 0; }
function overlap(a, b) { const u = Math.abs(a.N.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0), e = u.cross(a.N).normalize(), f = a.N.clone().cross(e), P = (t) => t.q.map((p) => [p.dot(e), p.dot(f)]); let S = P(a); const B = P(b);
  for (let i = 0; i < 3 && S.length; i++) { const p = B[i], q = B[(i + 1) % 3], s = (c) => (q[0] - p[0]) * (c[1] - p[1]) - (q[1] - p[1]) * (c[0] - p[0]), o = []; S.forEach((c, k) => { const n = S[(k + 1) % S.length], x = s(c), y = s(n); if (x >= 0) o.push(c); if (x * y < 0) { const t = x / (x - y); o.push([c[0] + (n[0] - c[0]) * t, c[1] + (n[1] - c[1]) * t]); } }); S = o; }
  let A = 0; for (let i = 0; i < S.length; i++) { const n = S[(i + 1) % S.length]; A += S[i][0] * n[1] - n[0] * S[i][1]; } return Math.abs(A) / 2; }
window.info = () => (PIECE.variants || []).map((v) => v.label);
window.spin = ({ variant = 0, t = null, zoom = 1, show = false }) => {
  const opts = PIECE.variants?.[variant]?.opts || {}, g = PIECE.build({ ...opts }); if (t != null) PIECE.animate?.(g, t, { ...opts }); const scene = new THREE.Scene(); scene.background = new THREE.Color(0x8fd3ff); scene.add(g); g.updateMatrixWorld(true);
  const b = contentBox(g), c = b.getCenter(new THREE.Vector3()), R = b.getSize(new THREE.Vector3()).length() / 2; lights(scene, Math.max(3, R * 1.7), c);
  const cam = new THREE.PerspectiveCamera(32, W / H, 0.05, 900), out = document.createElement('canvas'), cols = 6; out.width = W * cols; out.height = H * Math.ceil(VIEWS.length / cols); const x = out.getContext('2d'), holes = [];
  const parts = []; g.traverse((m) => { if (m.isMesh) parts.push({ m, mat: m.material, see: m.visible, clear: m.material.transparent, use: m.material.side === THREE.DoubleSide ? both : inside }); });
  VIEWS.forEach(([az, el], i) => { const a = az * Math.PI / 180, e = el * Math.PI / 180, d = R * 0.93 / zoom / Math.sin(16 * Math.PI / 180); cam.position.set(c.x + Math.sin(a) * Math.cos(e) * d, c.y + Math.sin(e) * d, c.z + Math.cos(a) * Math.cos(e) * d); cam.lookAt(c); cam.near = d / 50; cam.far = d * 10; cam.updateProjectionMatrix();
    r.setRenderTarget(null); r.render(scene, cam); const X = (i % cols) * W, Y = Math.floor(i / cols) * H; x.drawImage(r.domElement, X, Y, W, H);
    for (const p of parts) { p.m.material = p.use; if (p.clear) p.m.visible = false; } r.setRenderTarget(T); r.render(scene, cam); r.readRenderTargetPixels(T, 0, 0, W * 2, H * 2, buf); r.setRenderTarget(null); for (const p of parts) { p.m.material = p.mat; p.m.visible = p.see; }
    // one row of inside faces along an outline is only rounding, so a spot counts when it is solid 3 x 3 (1.5 pixels)
    const X2 = W * 2, pink = (k) => buf[k * 4] > 200 && buf[k * 4 + 1] < 60 && buf[k * 4 + 2] > 200; let n = 0, sx = 0, sy = 0;
    for (let v = 1; v < H * 2 - 1; v++) for (let u = 1; u < X2 - 1; u++) { const k = v * X2 + u; if (!pink(k) || !pink(k - X2 - 1) || !pink(k - X2 + 1) || !pink(k + X2 - 1) || !pink(k + X2 + 1)) continue; n++; sx += u / 2; sy += H - v / 2; if (show) { x.fillStyle = '#f0f'; x.fillRect(X + u / 2 - 1, Y + H - v / 2 - 1, 2, 2); } }
    if (n > 6) holes.push([az, el, n]); if (n > 6 && !show) { x.strokeStyle = '#f0f'; x.lineWidth = 3; x.beginPath(); x.arc(X + sx / n, Y + sy / n, 16, 0, 7); x.stroke(); }
    x.font = '15px sans-serif'; x.fillStyle = '#000'; x.fillText(`${az}° / ${el}°`, X + 5, Y + 16); });
  return { url: out.toDataURL('image/jpeg', 0.9), holes, flicker: flicker(g) };
};
