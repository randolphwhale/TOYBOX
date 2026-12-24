// Shared stage: the game's daylight on a real terrain block, Lad for scale, old models, hitboxes and the 3DS pixel pass.
// Used by the gallery (index.html) and the screenshot tool (shot.html), so what you check is what w sees.
import * as THREE from 'three';
import { makeLad } from './models/lad.js';
import { terrainBlockMesh } from './gfx/terrainBlock.js';
const un64 = (s, T) => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new T(u.buffer); };

export function loadOld(o) {
  if (o.data) o = { s: 1, groups: o.data.map((d) => ({ color: d.c, opacity: d.o ?? 1, emissive: d.e, glow: 1, basic: d.b, side: d.ds ? 2 : 0, alpha: d.at, map: d.t, rep: d.rep || [1, 1, 0, 0], m: d.m, p: d.p, n: d.n, u: d.u, c: d.k })) }; // the world thread's exporter
  const root = new THREE.Group(); root.name = 'old'; const ramp = new THREE.DataTexture(new Uint8Array([105, 185, 255]), 3, 1, THREE.RedFormat); ramp.minFilter = ramp.magFilter = THREE.NearestFilter; ramp.needsUpdate = true;
  for (const q of o.groups) {
    const g = new THREE.BufferGeometry(), P = un64(q.p, Int16Array), p = new Float32Array(P.length); for (let i = 0; i < P.length; i++) p[i] = P[i] * (q.m ? q.m / 32767 : o.s); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(un64(q.n, Int8Array), 3, true)); if (q.u) g.setAttribute('uv', new THREE.BufferAttribute(un64(q.u, Float32Array), 2)); if (q.c) g.setAttribute('color', new THREE.BufferAttribute(un64(q.c, Uint8Array), 3, true));
    const see = q.opacity < 1, m = q.basic ? new THREE.MeshBasicMaterial({ color: q.color }) : new THREE.MeshToonMaterial({ color: q.color, gradientMap: ramp }); m.side = q.side; m.vertexColors = !!q.c; m.transparent = see || !!q.alpha; m.opacity = q.opacity; if (see) m.depthWrite = false; if (q.emissive && !q.basic) { m.emissive.set(q.emissive); m.emissiveIntensity = q.glow; }
    if (q.map) { const t = new THREE.Texture(); const im = new Image(); im.onload = () => { t.image = im; t.needsUpdate = true; }; im.src = q.map; t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(q.rep[0], q.rep[1]); t.offset.set(q.rep[2], q.rep[3]); m.map = t; }
    const mesh = new THREE.Mesh(g, m); mesh.castShadow = !see; mesh.receiveShadow = true; root.add(mesh);
  }
  return root;
}
// hitbox: [{ type: 'box' | 'cylinder' | 'capsule' | 'sphere', size, pos, rot, bouncy, sensor, note }]. pos = bottom centre (sphere: centre).
//   box size [w,h,d]; cylinder and capsule size [radius, height] (or [d, h, d]); sphere size [radius]
export function hitboxMesh(list) {
  const g = new THREE.Group(); g.name = 'hitbox';
  for (const h of list || []) {
    const z = [].concat(h.size), hw = z.length === 3 && h.type !== 'box' ? [z[0] / 2, z[1]] : z; let geo, y = 0;
    if (h.type === 'box') { geo = new THREE.BoxGeometry(...z); y = z[1] / 2; } else if (h.type === 'sphere') geo = new THREE.SphereGeometry(z.length === 3 ? z[0] / 2 : z[0], 20, 14); else if (h.type === 'capsule') { geo = new THREE.CapsuleGeometry(hw[0], Math.max(0.001, hw[1] - hw[0] * 2), 6, 18); y = hw[1] / 2; } else { geo = new THREE.CylinderGeometry(hw[0], hw[0], hw[1], 24); y = hw[1] / 2; }
    const c = h.sensor ? 0x4da3ff : h.bouncy ? 0xff5ab4 : 0x22c55e, o = new THREE.Group(); const mesh = new THREE.Mesh(geo.clone().translate(0, y, 0), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.22, depthWrite: false })); const ln = new THREE.LineSegments(new THREE.EdgesGeometry(geo.clone().translate(0, y, 0), 25), new THREE.LineBasicMaterial({ color: c })); o.add(mesh, ln); o.position.set(...(h.pos || [0, 0, 0])); if (h.rot) o.rotation.set(...h.rot); g.add(o);
  }
  return g;
}
export function createStage(canvas, { shadow = 2048 } = {}) {
  const R = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: false }); R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap; R.toneMapping = THREE.NoToneMapping;
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x8fd3ff);
  // the game's own day lighting (gfx/environment.js, preset "day")
  const sun = new THREE.DirectionalLight(0xfff3dc, 2.6); sun.castShadow = true; sun.shadow.mapSize.set(shadow, shadow); sun.shadow.normalBias = 0.02; sun.shadow.bias = -0.0006; scene.add(sun, sun.target); const hemi = new THREE.HemisphereLight(0xcfeaff, 0xb39a7a, 1.25); scene.add(hemi);
  let ground = null; const models = new THREE.Group(); scene.add(models);
  const cam = new THREE.PerspectiveCamera(28, 1, 0.05, 400);
  const lad = makeLad();
  const setGround = (w, d, y = 0, kind = 'grass') => {
    if (ground) { scene.remove(ground); ground.traverse((o) => o.geometry?.dispose()); } ground = null; if (kind === 'none') return;
    if (kind === 'water') { ground = new THREE.Mesh(new THREE.BoxGeometry(w, 0.8, d), new THREE.MeshLambertMaterial({ color: 0x35b6e8, transparent: true, opacity: 0.82 })); ground.position.y = y - 0.4; ground.receiveShadow = true; } else { const h = 1.6; ground = terrainBlockMesh(w, h, d); const b = new THREE.Box3().setFromObject(ground); ground.position.y = y - b.max.y; }
    scene.add(ground);
  };
  // light comes from the camera's upper left, so every model is seen lit, whichever side faces you
  const aimSun = (az, radius, c) => { const a = az - 0.75; sun.position.set(c.x + Math.sin(a) * radius * 2.2, c.y + radius * 3.4, c.z + Math.cos(a) * radius * 2.2); sun.target.position.copy(c); const s = sun.shadow.camera; s.left = s.bottom = -radius * 1.5; s.right = s.top = radius * 1.5; s.near = 0.1; s.far = radius * 9; s.updateProjectionMatrix(); };
  const small = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); const blit = new THREE.Scene(), flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); blit.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map: small.texture, depthTest: false })));
  const look = (az, el, dist, c) => { cam.position.set(c.x + Math.sin(az) * Math.cos(el) * dist, c.y + Math.sin(el) * dist, c.z + Math.cos(az) * Math.cos(el) * dist); cam.lookAt(c); cam.near = Math.max(0.02, dist / 60); cam.far = dist * 12 + 60; cam.updateProjectionMatrix(); };
  // x, y, w, h in CSS pixels from the bottom left. lines: height in pixels of the handheld picture (0 = full sharpness)
  const draw = (x, y, w, h, lines = 0) => {
    cam.aspect = w / h; cam.updateProjectionMatrix(); R.setScissorTest(true); R.setViewport(x, y, w, h); R.setScissor(x, y, w, h);
    if (!lines) { R.render(scene, cam); return; }
    const pr = R.getPixelRatio(), size = Math.max(1, Math.round(h * pr / lines)), W = Math.ceil(w * pr / size), H = Math.ceil(h * pr / size); small.setSize(W, H); cam.aspect = W / H; cam.updateProjectionMatrix(); R.setRenderTarget(small); R.render(scene, cam); R.setRenderTarget(null); R.setViewport(x, y, W * size / pr, H * size / pr); R.render(blit, flat);
  };
  return { THREE, R, scene, cam, sun, hemi, models, lad, setGround, aimSun, look, draw };
}
// bounding box of what is really drawn (posed skins included)
export function boundsOf(root) { const b = new THREE.Box3(), q = new THREE.Box3(); root.updateWorldMatrix(true, false); root.updateMatrixWorld(true); root.traverseVisible((o) => { if (!o.isMesh || o.material?.opacity < 0.1) return; if (o.isSkinnedMesh) { o.computeBoundingBox(); q.copy(o.boundingBox); } else { o.geometry.boundingBox || o.geometry.computeBoundingBox(); q.copy(o.geometry.boundingBox); } b.union(q.applyMatrix4(o.matrixWorld)); }); return b; }

// ---------- one piece, ready to show. Works with every thread's piece modules:
// export default { id, label, family, build(opts) -> Group (or a Model's root), animate?(group, t, { anim, dt }), anims?: [names],
//   variants?: [{ label, opts, old? }], views?: [{ label, build(opts), animate?, anims?, ground?, lad?: pose | false }], sizes?: { s | l | xl: { label, scale, opts, note } }, hitbox: [...] | fn(opts), ground?, lad? }
export function makeShow(piece, { view = 0, variant = 0, size = 'm' } = {}) {
  const V = piece.views?.[view] || {}, va = piece.variants?.[variant], sz = size === 'm' ? null : piece.sizes?.[size], opts = { ...(va?.opts || {}), ...(V.opts || {}), ...(sz?.opts || {}), ...(piece.sizes ? { size } : {}) }; // only a piece with named sizes gets the name: others read size as [w, h, d], and a word would leave them empty
  const build = V.build || piece.build, group = build(opts), wrap = new THREE.Group(); wrap.add(group); const k = sz?.scale ?? 1; wrap.scale.setScalar(k);
  const anim = V.animate || piece.animate, hb = V.hitbox || sz?.hitbox || piece.hitbox;
  return { root: wrap, group, opts, scale: k, anims: V.anims || piece.anims || (anim ? ['idle'] : []), hitbox: typeof hb === 'function' ? hb(opts) : hb, animate: (t, name, dt = 1 / 60) => anim && anim(group, t, { anim: name, dt, ...opts }) };
}
