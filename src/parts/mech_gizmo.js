// Stream E: editor gizmo helpers (path lines, ghosts, arcs, live channel links).
import * as THREE from 'three';
import { chanColor } from './mech_util.js';

const lineMats = new Map();
const lineMat = (c) => { if (!lineMats.has(c)) lineMats.set(c, new THREE.LineBasicMaterial({ color: c, transparent: true, opacity: 0.95, depthTest: false })); return lineMats.get(c); };

export function line(points, color = 0xffffff) {
  const g = new THREE.BufferGeometry().setFromPoints(points.map((p) => (p.isVector3 ? p : new THREE.Vector3(...p))));
  const l = new THREE.Line(g, lineMat(color)); l.renderOrder = 999; l.frustumCulled = false; return l;
}
export function dashed(a, b, color = 0xffffff, dash = 0.5) {
  const A = a.isVector3 ? a : new THREE.Vector3(...a), B = b.isVector3 ? b : new THREE.Vector3(...b);
  const n = Math.max(1, Math.floor(A.distanceTo(B) / dash)); const pts = [];
  for (let i = 0; i < n; i += 2) pts.push(A.clone().lerp(B, i / n), A.clone().lerp(B, Math.min(1, (i + 1) / n)));
  const g = new THREE.BufferGeometry().setFromPoints(pts); const l = new THREE.LineSegments(g, lineMat(color)); l.renderOrder = 999; l.frustumCulled = false; return l;
}
// arc in a plane: 'xz' (around Y), 'yz' (around X), 'xy' (around Z)
export function arc(center, r, a0, a1, plane = 'xz', color = 0xffffff, seg = 40) {
  const pts = [];
  for (let i = 0; i <= seg; i++) {
    const a = a0 + ((a1 - a0) * i) / seg; const c = Math.cos(a) * r, s = Math.sin(a) * r;
    pts.push(plane === 'xz' ? new THREE.Vector3(center[0] + s, center[1], center[2] + c) : plane === 'yz' ? new THREE.Vector3(center[0], center[1] - c, center[2] + s) : new THREE.Vector3(center[0] + s, center[1] - c, center[2]));
  }
  return line(pts, color);
}
export function arrowHead(kit, at, dir, color, size = 0.35) {
  const m = new THREE.Mesh(new THREE.ConeGeometry(size * 0.6, size * 1.4, 10), new THREE.MeshBasicMaterial({ color, depthTest: false, transparent: true }));
  m.position.copy(at.isVector3 ? at : new THREE.Vector3(...at)); m.renderOrder = 999;
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), (dir.isVector3 ? dir.clone() : new THREE.Vector3(...dir)).normalize());
  return m;
}
// translucent copy of a mesh (materials replaced, not mutated)
export function ghost(kit, obj, color = 0xffffff, opacity = 0.35) {
  const m = kit.mat(color, { transparent: true, opacity });
  obj.traverse((o) => { if (o.isMesh) { o.material = m; o.castShadow = false; o.receiveShadow = false; } });
  return obj;
}
// keep a gizmo group at unit world scale even if the editor parents it under a scaled part root
export function unscaled(group) {
  const hook = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ visible: true }));
  hook.frustumCulled = false; const s = new THREE.Vector3(), q = new THREE.Quaternion(), p = new THREE.Vector3();
  hook.onBeforeRender = () => { if (!group.parent) return; group.parent.matrixWorld.decompose(p, q, s); group.scale.set(1 / (s.x || 1), 1 / (s.y || 1), 1 / (s.z || 1)); };
  group.add(hook); return group;
}

// ---------- live channel links ----------
// buildMesh calls track(part, someMesh, group) so every rendered instance reports its world position.
const tracked = new Map(); // part -> {pos, t, group}
const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
export function track(part, mesh, group) {
  mesh.onBeforeRender = function () {
    let e = tracked.get(part); if (!e) { e = { pos: new THREE.Vector3(), t: 0, group }; tracked.set(part, e); }
    e.pos.setFromMatrixPosition(this.matrixWorld); e.t = now(); e.group = group;
  };
}
function prune() { const t = now(); for (const [k, e] of tracked) if (t - e.t > 3000) tracked.delete(k); }
// Gizmo line from this part to every rendered part whose group is in `groups` and has the same channel.
export function channelLinks(part, groups, y = 0.6) {
  const max = 24; const pos = new Float32Array(max * 6);
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setDrawRange(0, 0);
  const ch = () => (typeof part.props?.channel === 'string' ? part.props.channel : 'A');
  const mat = new THREE.LineBasicMaterial({ color: chanColor(ch()), depthTest: false, transparent: true });
  const l = new THREE.LineSegments(geo, mat); l.frustumCulled = false; l.renderOrder = 999;
  const inv = new THREE.Matrix4(), a = new THREE.Vector3(), b = new THREE.Vector3(); let frame = 0;
  l.onBeforeRender = () => {
    if ((frame++ & 15) === 0) prune();
    mat.color.setHex(chanColor(ch()));
    const self = tracked.get(part); const t = now(); let n = 0;
    if (self) {
      inv.copy(l.matrixWorld).invert();
      for (const [op, e] of tracked) {
        if (op === part || n >= max || t - e.t > 400 || !groups.includes(e.group)) continue;
        const oc = typeof op.props?.channel === 'string' ? op.props.channel : 'A'; if (oc !== ch()) continue;
        a.copy(self.pos).setY(self.pos.y + y).applyMatrix4(inv); b.copy(e.pos).setY(e.pos.y + y).applyMatrix4(inv);
        pos.set([a.x, a.y, a.z, b.x, b.y, b.z], n * 6); n++;
      }
    }
    geo.attributes.position.needsUpdate = true; geo.setDrawRange(0, n * 2);
  };
  return l;
}
