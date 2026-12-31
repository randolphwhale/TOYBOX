// Lass at the wheel, for the gallery: her real model from the game (unchanged), posed by its own animation with her hands on a kart's steering
// wheel turned left, straight and right, saved as one mesh with those poses. node dev/remodel/driver.mjs
import * as THREE from 'three';
import { kit } from '../../src/gfx/meshkit.js';
import { PlayerModel } from '../../src/play/PlayerModel.js';
const b64 = (a) => { const u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
const SEAT = 0.345 * 1.25; // her hips are at the seat joint
function pose(steer, sag = 0) {
  const m = new PlayerModel(kit, {}, 'lass'), p = { pos: new THREE.Vector3(), vel: new THREE.Vector3(), yaw: 0, state: 'mounted', stateTime: 0, mountT: 1, grounded: true, scale: 1, radius: 0.4, height: 1.6, iframes: 0, model: m, mounted: { part: { type: '' } } };
  m.setRiderPose('sit'); const a = -steer * 2, c = new THREE.Vector3(0, 0.92 - 0.63 + SEAT, 0.03 + 0.33), tilt = new THREE.Euler(-0.55, 0, 0);
  m.lad.mounted = function (pl, T) {
    T.bodyY = 0; this.legs(-1.4, 1.0, 0.12, 0.1); T.torsoX = 0.05; T.torsoZ = steer * 0.12; T.headY = steer * 0.55; T.headX = -0.05; T.headZ = -steer * 0.1; T.capeX = 0.5; T.mouth = 0;
    for (const j of [0, 1]) { const s = j ? 1 : -1, g = new THREE.Vector3(s * 0.18, 0, 0).applyAxisAngle(new THREE.Vector3(0, 0, 1), a).applyEuler(tilt).add(c); this.hand(j, g.x, g.y - 0.02, g.z - 0.03, { space: 'world', tag: 'wheel', dir: new THREE.Vector3(0, 0.25, 1), palm: new THREE.Vector3(0, -1, 0) }); }
  };
  for (let k = 0; k < 90; k++) { p.stateTime += 1 / 60; m.update(1 / 60, p); } if (m.eyes) { /* eyes open */ m.eyes.scale.y = 1; }
  return m;
}
function dump(root) {
  root.updateMatrixWorld(true); const G = new Map(), v = new THREE.Vector3(), n = new THREE.Vector3(), N = new THREE.Matrix3();
  root.traverseVisible((o) => {
    if (!o.isMesh || !o.geometry?.attributes?.position || o.isSprite) return; const g = o.geometry, m = o.material; if (Array.isArray(m) || m.opacity <= 0.02) return; let q = G.get(m.uuid); if (!q) G.set(m.uuid, q = { m, p: [], n: [], u: [], i: [] });
    N.getNormalMatrix(o.matrixWorld); const b = q.p.length / 3, P = g.attributes.position;
    for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); if (o.isSkinnedMesh) o.applyBoneTransform(i, v); v.applyMatrix4(o.matrixWorld); n.fromBufferAttribute(g.attributes.normal, i).applyMatrix3(N).normalize(); q.p.push(v.x, v.y, v.z); q.n.push(n.x, n.y, n.z); q.u.push(g.attributes.uv?.getX(i) || 0, g.attributes.uv?.getY(i) || 0); }
    if (g.index) for (let i = 0; i < g.index.count; i++) q.i.push(b + g.index.getX(i)); else for (let i = 0; i < P.count; i++) q.i.push(b + i);
  });
  return [...G.values()];
}
window.driver = () => {
  const poses = [0, 1, -1].map((s) => dump(pose(s).root)), I16 = (a, k) => b64(Int16Array.from(a, (x) => Math.round(x * k)));
  const parts = poses[0].map((g, i) => {
    const same = poses.every((q) => q[i] && q[i].p.length === g.p.length); let map = null; const im = g.m.map?.image; if (im) { let src = im; if (im.data) { src = document.createElement('canvas'); src.width = im.width; src.height = im.height; const x = src.getContext('2d'), d = x.createImageData(im.width, im.height), row = im.width * 4; for (let y = 0; y < im.height; y++) d.data.set(im.data.subarray(y * row, y * row + row), (g.m.map.flipY ? y : im.height - 1 - y) * row); x.putImageData(d, 0, 0); } const c = document.createElement('canvas'); c.width = c.height = 256; c.getContext('2d').drawImage(src, 0, 0, 256, 256); map = c.toDataURL('image/png'); }
    return { same, color: '#' + g.m.color.getHexString(), map, side: g.m.side, i: b64(Uint16Array.from(g.i)), u: map ? b64(Float32Array.from(g.u)) : undefined, p: poses.map((q) => I16(q[i].p, 8000)), n: poses.map((q) => b64(Int8Array.from(q[i].n, (x) => Math.round(x * 127)))), tris: g.i.length / 3 };
  });
  return { parts };
};
window.ready = true;
