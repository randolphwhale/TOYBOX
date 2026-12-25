// Used by spin.mjs. Written for "Remake platforms and contraptions".
import * as THREE from 'three';
// Faces that lie in the same plane, face the same way and overlap: those flicker. Returns the worst few.
export function flicker(root) {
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
