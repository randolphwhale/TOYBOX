// Turns a Build 42 model into a small JSON (world-space geometry grouped by material) for the gallery's "before" side.
import * as THREE from 'three';
import { kit } from '../../src/gfx/meshkit.js';
import { registry } from '../../src/registry.js';
const b64 = (a) => { const u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
const defaults = (d) => Object.fromEntries(Object.entries(d.props || {}).filter(([, v]) => v?.default !== undefined).map(([k, v]) => [k, structuredClone(v.default)]));
const imgs = new Map();
function image(t) { const im = t?.image; if (!im) return null; if (imgs.has(t)) return imgs.get(t); let out = null; try { const k = Math.min(1, 256 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.max(1, im.width * k); c.height = Math.max(1, im.height * k); if (im.data) return null; c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); out = c.toDataURL('image/png'); } catch (e) { out = null; } imgs.set(t, out); return out; }
export function dump(root) {
  root.updateMatrixWorld(true); const groups = new Map(), v = new THREE.Vector3(), n = new THREE.Vector3(), M = new THREE.Matrix4(), N = new THREE.Matrix3();
  root.traverseVisible((o) => {
    if (!o.isMesh || !o.geometry?.attributes?.position) return; const g = o.geometry, mats = [].concat(o.material), count = o.isInstancedMesh ? o.count : 1; if (!g.attributes.normal) g.computeVertexNormals();
    const ix = g.index, total = ix ? ix.count : g.attributes.position.count, ranges = Array.isArray(o.material) && g.groups.length ? g.groups : [{ start: 0, count: total, materialIndex: 0 }];
    for (let q = 0; q < count; q++) { M.copy(o.matrixWorld); if (o.isInstancedMesh) { const im = new THREE.Matrix4(); o.getMatrixAt(q, im); M.multiply(im); } N.getNormalMatrix(M); const fl = M.determinant() < 0;
      for (const r of ranges) { const m = mats[r.materialIndex] || mats[0]; if (!m || m.visible === false || m.opacity <= 0.02) continue;
        const key = m.uuid; let G = groups.get(key); if (!G) groups.set(key, G = { m, p: [], n: [], u: [], c: [] });
        for (let i = r.start; i < Math.min(total, r.start + r.count); i += 3) for (const k of fl ? [0, 2, 1] : [0, 1, 2]) { const j = ix ? ix.getX(i + k) : i + k; v.fromBufferAttribute(g.attributes.position, j); if (o.isSkinnedMesh) o.applyBoneTransform(j, v); v.applyMatrix4(M); n.fromBufferAttribute(g.attributes.normal, j).applyMatrix3(N).normalize(); G.p.push(v.x, v.y, v.z); G.n.push(n.x, n.y, n.z); const a = g.attributes.uv; G.u.push(a ? a.getX(j) : 0, a ? a.getY(j) : 0); const c = m.vertexColors && g.attributes.color; G.c.push(c ? c.getX(j) : 1, c ? c.getY(j) : 1, c ? c.getZ(j) : 1); } } }
  });
  const box = new THREE.Box3(); let tris = 0; for (const G of groups.values()) for (let i = 0; i < G.p.length; i += 3) box.expandByPoint(v.set(G.p[i], G.p[i + 1], G.p[i + 2])); const s = Math.max(1e-6, ...box.min.toArray().map(Math.abs), ...box.max.toArray().map(Math.abs)) / 32767;
  const list = [...groups.values()].map((G) => { tris += G.p.length / 9; const map = image(G.m.map), o = { p: b64(Int16Array.from(G.p, (x) => Math.round(x / s))), n: b64(Int8Array.from(G.n, (x) => Math.round(x * 127))), color: G.m.color ? '#' + G.m.color.getHexString() : '#ffffff', opacity: G.m.transparent ? G.m.opacity : 1, side: G.m.side }; if (map) { o.map = map; o.u = b64(Float32Array.from(G.u)); o.rep = [G.m.map.repeat.x, G.m.map.repeat.y, G.m.map.offset.x, G.m.map.offset.y]; o.alpha = !!(G.m.transparent || G.m.alphaTest); } if (G.c.some((x) => x !== 1)) o.c = b64(Uint8Array.from(G.c, (x) => Math.round(Math.min(1, x) * 255))); if (G.m.emissive && G.m.emissive.getHex()) { o.emissive = '#' + G.m.emissive.getHexString(); o.glow = G.m.emissiveIntensity; } if (G.m.isMeshBasicMaterial) o.basic = 1; return o; });
  return { s, tris: Math.round(tris), size: box.getSize(v).toArray().map((x) => +x.toFixed(2)), groups: list };
}
export async function build(id, props = {}) {
  const make = { mount: registry.getMount, craft: registry.getCraft, weapon: registry.getWeapon, costume: registry.getCostume, projectile: registry.getProjectile }, m = /^(\w+):(.+)$/.exec(id);
  if (m && make[m[1]]) return make[m[1]](m[2]).buildMesh(kit, {});
  let d = registry.getDef(id); if (!d) throw new Error('no piece ' + id); if (d.stub) { await registry.ensure([d.franchise]); d = registry.getDef(id); }
  return d.buildMesh({ id: 'x', type: id, pos: [0, 0, 0], scale: [1, 1, 1], rot: 0, yaw: 0, props: { ...defaults(d), ...props } }, kit);
}
await registry.ensureAll();
window.exportOld = async (id, props) => JSON.stringify(dump(await build(id, props)));
window.pieceInfo = (id) => { const d = registry.getDef(id); return d && JSON.stringify({ label: d.label, size: d.size, description: d.description, props: Object.keys(d.props || {}) }); };
window.THREE = THREE; window.registry = registry; window.kit = kit; window.ready = true;
