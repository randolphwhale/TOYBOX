// S4 owns (was Stream D); v3 Wave 2 stream V2-03 additions. makeThumbnail(def, renderer) -> dataURL string (sync, cached per
// def.id in an LRU of 400). peekThumbnail(id) -> cached url ('' = nothing to draw) or undefined when not rendered yet (refreshes LRU).
// Stub defs (lazy franchise chunk not loaded) return '' and are not cached; forgetThumbnails(ids) drops entries.
// Renders def.buildMesh into a small private WebGLRenderer (its own canvas/context), so the main renderer's state,
// render target and shadow maps are never touched. Falls back to the given renderer + a render target if a second
// context cannot be created. Extra exports: clearThumbnailCache(), THUMB_SIZE.
// V2-03 (thumbnails for the new v3 parts and for ~6,500 parts):
// - def.thumbnail(kit, part) -> Object3D (optional) replaces buildMesh for the picture; def.thumbProps merge into the default props
//   (e.g. a water_poly preset or a territory size that reads well at 96 px); def.thumbYaw (radians) turns the model.
// - see-through volumes (zones, water, glows, trigger boxes) are drawn at a readable opacity instead of vanishing.
// - a render that covers almost no pixels (editor-only markers) returns '' so the palette shows its icon tile, never a blank square.
// - WebP output (about a third of PNG) and a persistent cache in IndexedDB keyed by def id + a hash of its build code:
//   loadThumbnail(def) -> Promise<url | ''> (memory LRU first, then IndexedDB; '' = miss). Every IndexedDB call is wrapped: in a
//   sandbox without storage it is simply off. Entries expire after THUMB_TTL_DAYS.
// - thumbnailStats() -> {rendered, empty, ms, idbHits, idbMisses, idb}, coverageOf(id) -> 0..1 (share of the tile covered).
import * as THREE from 'three';
import { kit } from './meshkit.js';
import { shared } from './materials.js';

export const THUMB_SIZE = 96;
export const THUMB_LRU = 400;
export const THUMB_VERSION = 3; // bump to invalidate every persisted thumbnail (lighting / framing changes)
export const THUMB_TTL_DAYS = 5;
const cache = new Map(); // insertion order = LRU order (oldest first)
const coverage = new Map(); // id -> 0..1
const stats = { rendered: 0, empty: 0, ms: 0, tBuild: 0, tRender: 0, tRead: 0, tEncode: 0, idbHits: 0, idbMisses: 0, idb: 'unknown' };
export function thumbnailStats() { return { ...stats, cached: cache.size }; }
export function coverageOf(id) { return coverage.get(id); }
function remember(key, url) { cache.delete(key); cache.set(key, url); while (cache.size > THUMB_LRU) cache.delete(cache.keys().next().value); }
export function peekThumbnail(id) { if (!cache.has(id)) return undefined; const u = cache.get(id); cache.delete(id); cache.set(id, u); return u; }
let own = null, ownFailed = false, scene = null, camera = null;

function setup() {
  if (scene) return;
  scene = new THREE.Scene();
  const hemi = new THREE.HemisphereLight(0xeaf6ff, 0x8a9a7a, 1.5);
  const sun = new THREE.DirectionalLight(0xffffff, 2.4); sun.position.set(3, 6, 4);
  const fill = new THREE.DirectionalLight(0xbfd8ff, 0.6); fill.position.set(-4, 2, -3);
  scene.add(hemi, sun, fill);
  camera = new THREE.PerspectiveCamera(30, 1, 0.05, 500);
}

function getOwnRenderer() {
  if (own || ownFailed) return own;
  try {
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = THUMB_SIZE;
    own = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
    own.setPixelRatio(1); own.setSize(THUMB_SIZE, THUMB_SIZE, false);
    own.outputColorSpace = THREE.SRGBColorSpace; own.toneMapping = THREE.ACESFilmicToneMapping; own.toneMappingExposure = 1.1;
    own.setClearColor(0x000000, 0);
  } catch (e) { ownFailed = true; own = null; }
  return own;
}

// visible meshes only (helpers / hidden hitboxes would shrink the thumbnail); faint see-through meshes (trigger zones,
// glow discs, huge chalk fields) are left out of the framing unless nothing else is there
function contentBox(obj, skipFaint) {
  const box = new THREE.Box3(), _b = new THREE.Box3();
  obj.traverseVisible((o) => {
    if (!((o.isMesh || o.isPoints || o.isLine) && o.geometry)) return;
    const m = Array.isArray(o.material) ? o.material[0] : o.material;
    if (m && m.visible === false) return;
    if (skipFaint && m && m.transparent && (m.opacity ?? 1) < 0.35) return;
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    _b.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld); box.union(_b);
  });
  return box;
}
const _corner = new THREE.Vector3(), _right = new THREE.Vector3(), _up = new THREE.Vector3();
function frame(obj) {
  obj.updateMatrixWorld(true);
  let box = contentBox(obj, true);
  if (box.isEmpty()) box = contentBox(obj, false);
  if (box.isEmpty()) box.set(new THREE.Vector3(-0.5, 0, -0.5), new THREE.Vector3(0.5, 1, 0.5));
  const sphere = box.getBoundingSphere(new THREE.Sphere());
  const r = Math.max(0.3, sphere.radius);
  const dir = new THREE.Vector3(0.85, 0.75, 1.25).normalize();
  let dist = (r / Math.sin(THREE.MathUtils.degToRad(camera.fov / 2))) * 0.92;
  const target = sphere.center.clone();
  const place = () => { camera.position.copy(target).addScaledVector(dir, dist); camera.near = dist / 50; camera.far = dist + r * 4; camera.updateProjectionMatrix(); camera.lookAt(target); camera.updateMatrixWorld(true); };
  place();
  // tighten to the projected box (a bounding sphere leaves long / flat parts small in the corner of the tile)
  const tanH = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  for (let it = 0; it < 2; it++) {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (let i = 0; i < 8; i++) {
      _corner.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).project(camera);
      x0 = Math.min(x0, _corner.x); x1 = Math.max(x1, _corner.x); y0 = Math.min(y0, _corner.y); y1 = Math.max(y1, _corner.y);
    }
    if (!isFinite(x0) || !isFinite(y0)) break;
    const ext = Math.max(x1 - x0, y1 - y0) / 2; if (ext <= 1e-4) break;
    _right.setFromMatrixColumn(camera.matrixWorld, 0); _up.setFromMatrixColumn(camera.matrixWorld, 1);
    const half = tanH * dist;
    target.addScaledVector(_right, ((x0 + x1) / 2) * half).addScaledVector(_up, ((y0 + y1) / 2) * half);
    dist = Math.max(r * 1.3, dist * THREE.MathUtils.clamp(ext / 0.84, 0.45, 1.25));
    place();
  }
}

// see-through materials (trigger zones, water volumes, glow discs) would vanish at 96 px: draw them at a readable opacity for the
// picture only (materials are shared, so every change is undone right after the render)
function boostFaint(obj) {
  const undo = [];
  obj.traverse((o) => {
    if (!(o.isMesh || o.isLine || o.isPoints)) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if (!m || !m.transparent || m.visible === false || undo.some((u) => u[0] === m)) continue;
      const op = m.opacity ?? 1; if (op >= 0.45) continue;
      undo.push([m, op, m.depthWrite]); m.opacity = op < 0.02 ? 0 : Math.min(0.62, Math.max(0.45, op * 2.2)); m.depthWrite = false;
    }
  });
  return () => { for (const [m, op, dw] of undo) { m.opacity = op; m.depthWrite = dw; } };
}
function measureCoverage(g) {
  try { const d = g.getImageData(0, 0, THUMB_SIZE, THUMB_SIZE).data; let n = 0; for (let i = 3; i < d.length; i += 8) if (d[i] > 24) n++; return n / (THUMB_SIZE * THUMB_SIZE / 2); } catch (e) { return 1; }
}
// coverage straight from the WebGL drawing buffer (preserveDrawingBuffer): a 2D drawImage of a WebGL canvas can take a slow
// synchronous path (seconds per tile under swiftshader); readPixels of 96x96 is cheap
let pxBuf = null;
function glCoverage(renderer) {
  try {
    const gl = renderer.getContext(); const S = THUMB_SIZE; pxBuf = pxBuf || new Uint8Array(S * S * 4);
    gl.readPixels(0, 0, S, S, gl.RGBA, gl.UNSIGNED_BYTE, pxBuf);
    let n = 0; for (let i = 3; i < pxBuf.length; i += 8) if (pxBuf[i] > 24) n++;
    return n / (S * S / 2);
  } catch (e) { return 1; }
}
const encode = (canvas) => { let u = ''; try { u = canvas.toDataURL('image/webp', 0.9); } catch (e) {} return u && u.startsWith('data:image/webp') ? u : canvas.toDataURL('image/png'); };
function renderWith(renderer, obj, lamp = false) {
  setup();
  scene.add(obj); frame(obj);
  let url = '', cov = 1;
  const g0 = shared.grade?.value.clone(); shared.grade?.value.set(1, 1, 1, 0); // thumbnails ignore the sky grade
  const unboost = boostFaint(obj);
  // A separate thumbnail key selects the maker's warm indoor preview.
  // These are private lights. Restore them even if the frame fails.
  const lights = lamp ? scene.children.filter(x => x.isLight).map(x => [x, x.color.clone(), x.intensity]) : [];
  if (lamp) {
    lights[0][0].color.setHex(0xbbcfff); lights[0][0].intensity = .67;
    lights[1][0].color.setHex(0xffb867); lights[1][0].intensity = 2;
    lights[2][0].color.setHex(0xa889e5); lights[2][0].intensity = 1.2;
  }
  try {
    if (renderer === own) {
      let t = performance.now(); renderer.render(scene, camera); const t1 = performance.now(); stats.tRender += t1 - t;
      cov = glCoverage(renderer); const t2 = performance.now(); stats.tRead += t2 - t1;
      url = cov < 0.006 ? '' : encode(renderer.domElement); stats.tEncode += performance.now() - t2;
    }
    else { const r = renderViaTarget(renderer); cov = r.cov; url = cov < 0.006 ? '' : r.url; }
  } finally {
    for (const [light, color, intensity] of lights) { light.color.copy(color); light.intensity = intensity; }
    unboost(); scene.remove(obj); if (g0) shared.grade.value.copy(g0);
  }
  return { url, cov };
}

function renderViaTarget(renderer) {
  const S = THUMB_SIZE;
  const rt = new THREE.WebGLRenderTarget(S, S, { samples: 4 });
  const prevTarget = renderer.getRenderTarget(); const prevClear = renderer.getClearColor(new THREE.Color()); const prevAlpha = renderer.getClearAlpha();
  const prevAuto = renderer.shadowMap.autoUpdate;
  try {
    renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 0); renderer.clear();
    renderer.render(scene, camera);
    const px = new Uint8Array(S * S * 4); renderer.readRenderTargetPixels(rt, 0, 0, S, S, px);
    const c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'); const img = g.createImageData(S, S);
    const toS = (v) => { v /= 255; v = v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055; return Math.round(Math.min(1, v) * 255); };
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const si = ((S - 1 - y) * S + x) * 4, di = (y * S + x) * 4; img.data[di] = toS(px[si]); img.data[di + 1] = toS(px[si + 1]); img.data[di + 2] = toS(px[si + 2]); img.data[di + 3] = px[si + 3]; }
    g.putImageData(img, 0, 0); return { url: encode(c), cov: measureCoverage(g) };
  } finally {
    renderer.setRenderTarget(prevTarget); renderer.setClearColor(prevClear, prevAlpha); renderer.shadowMap.autoUpdate = prevAuto; rt.dispose();
  }
}

export function makeThumbnail(def, renderer) {
  if (!def) return '';
  const key = def.id;
  const hit = peekThumbnail(key); if (hit !== undefined) return hit;
  if (def.stub) return ''; // lazy chunk not loaded yet: never cache a stub (its real mesh arrives with the chunk)
  let url = ''; const t0 = performance.now();
  try {
    const props = {}; for (const [k, p] of Object.entries(def.props || {})) props[k] = p && typeof p === 'object' && !Array.isArray(p) ? p.default : p; // bare-value props entries too
    if (def.thumbProps && typeof def.thumbProps === 'object') Object.assign(props, structuredClone(def.thumbProps));
    const part = { id: 'thumb', type: def.id, pos: [0, 0, 0], rot: 0, yaw: 0, scale: [1, 1, 1], props };
    const tb = performance.now();
    const obj = typeof def.thumbnail === 'function' ? def.thumbnail(kit, part) : def.buildMesh ? def.buildMesh(part, kit) : null;
    stats.tBuild += performance.now() - tb;
    if (obj) {
      if (Number.isFinite(def.thumbYaw)) obj.rotation.y += def.thumbYaw;
      const r = getOwnRenderer() || renderer;
      if (r) { const res = renderWith(r, obj, def.thumbLamp); url = res.url; coverage.set(key, res.cov); }
      obj.traverse((o) => { if (o.isMesh || o.isLine || o.isPoints) o.geometry?.dispose?.(); });
    }
  } catch (e) { console.warn('thumbnail failed for', key, e); url = ''; }
  stats.rendered++; if (!url) stats.empty++; stats.ms += performance.now() - t0;
  remember(key, url);
  persist(def, url);
  return url;
}

// ---------------------------------------------------------------- persistent cache (IndexedDB, optional)
const DB_NAME = 'toybox.thumbs', STORE = 'thumbs';
let dbP = null;
function db() {
  if (dbP) return dbP;
  dbP = new Promise((res) => {
    try {
      if (typeof indexedDB === 'undefined') { stats.idb = 'none'; res(null); return; }
      const rq = indexedDB.open(DB_NAME, 1);
      rq.onupgradeneeded = () => { try { rq.result.createObjectStore(STORE); } catch (e) {} };
      rq.onsuccess = () => { stats.idb = 'on'; res(rq.result); };
      rq.onerror = () => { stats.idb = 'off'; res(null); };
      rq.onblocked = () => { stats.idb = 'off'; res(null); };
    } catch (e) { stats.idb = 'off'; res(null); }
  });
  return dbP;
}
const sigs = new WeakMap();
function sigOf(def) {
  let s = sigs.get(def); if (s) return s;
  let src = ''; try { src = String(def.thumbnail || def.buildMesh || '') + JSON.stringify(def.thumbProps || '') + (def.thumbYaw || ''); } catch (e) {}
  let x = 2166136261 >>> 0; const str = THUMB_VERSION + '|' + src + '|' + JSON.stringify(def.size || '') + '|' + Object.keys(def.props || {}).join(',');
  for (let i = 0; i < str.length; i++) { x ^= str.charCodeAt(i); x = Math.imul(x, 16777619) >>> 0; }
  s = x.toString(36); sigs.set(def, s); return s;
}
function persist(def, url) {
  if (def.stub || def.isTemplate || typeof def.id !== 'string') return;
  db().then((d) => { if (!d) return; try { d.transaction(STORE, 'readwrite').objectStore(STORE).put({ s: sigOf(def), u: url, t: Date.now() }, def.id); } catch (e) {} });
}
// loadThumbnail(def) -> Promise<url> : '' = not stored (render it). A stored '' (nothing to draw) comes back as the sentinel
// so the caller does not render again; the memory LRU is filled either way.
export function loadThumbnail(def) {
  if (!def || def.stub || def.isTemplate) return Promise.resolve('');
  const hit = peekThumbnail(def.id); if (hit !== undefined) return Promise.resolve(hit || 'empty');
  return db().then((d) => new Promise((res) => {
    if (!d) { res(''); return; }
    try {
      const rq = d.transaction(STORE, 'readonly').objectStore(STORE).get(def.id);
      rq.onsuccess = () => {
        const v = rq.result;
        if (v && v.s === sigOf(def) && typeof v.u === 'string' && Date.now() - (v.t || 0) < THUMB_TTL_DAYS * 864e5) { stats.idbHits++; remember(def.id, v.u); res(v.u || 'empty'); }
        else { stats.idbMisses++; res(''); }
      };
      rq.onerror = () => res('');
    } catch (e) { res(''); }
  }));
}
export function clearPersistedThumbnails() { return db().then((d) => { if (!d) return false; try { d.transaction(STORE, 'readwrite').objectStore(STORE).clear(); return true; } catch (e) { return false; } }); }

export function clearThumbnailCache() { cache.clear(); }
// forgetThumbnails(ids): drop cached thumbnails of these part ids (a lazy chunk upgraded their defs)
export function forgetThumbnails(ids) { for (const id of ids || []) cache.delete(id); }
