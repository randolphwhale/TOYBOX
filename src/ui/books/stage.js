// The bookcase as real models, lit, seen close up: what the shelf page of reader.js shows in play. Everything is measured in the page's units, and
// whatever stands at depth 0 (the backs of the books) lands on exactly its own place on the page, so the mouse and the letters fit without guessing.
//   const s = shelfStage({ wood, inside })          null without WebGL: reader.js then draws the shelf flat
//   s.draw(px, { W, H, x, inner, rows: [{ y }], books: [{ book, x, y, w, h, out, hide }], lip, eye, light }) -> { el, w, h }, a canvas and its size in units. px: the page's pixels per unit
//        light: where the lamp points
//        y: the top of a board, down the page; out: 0 in the row .. 1 pulled out towards the reader
//   s.at(x, y, z) -> [x, y, scale]                  where a point ends up on the page               s.dispose()
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { LOOK } from './draw.js';
import { C, tone } from '../handheld/style.js';

export const FAR = 760, OUT = 44, DEEP = 104; // the eye's distance; how far a chosen book comes out; how deep the case is
const FRONT = 12; // a board's front edge stands this far before the backs of the books
const canvas = (w, h, fn) => { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t; };
const random = (s) => () => (s = (s * 16807) % 2147483647) / 2147483647;
// broad soft grain that runs along u, nothing fine: it has to read at the size of the game's own pixels
const grain = (base, seed) => canvas(1024, 256, (g, w, h) => {
  const r = random(seed); g.fillStyle = base; g.fillRect(0, 0, w, h); g.lineCap = 'round';
  for (let i = 0; i < 15; i++) { const y0 = ((i + r() * 0.7) * h) / 15, a = 3 + r() * 6, f = 1 + ((r() * 2) | 0), p = r() * 6; g.strokeStyle = i % 4 ? tone(base, -0.2) : tone(base, 0.32); g.globalAlpha = 0.16 + r() * 0.2; g.lineWidth = 2 + r() * 7; for (const d of [-h, 0, h]) { g.beginPath(); for (let x = -8; x <= w + 8; x += 16) g.lineTo(x, y0 + d + Math.sin((x / w) * Math.PI * 2 * f + p) * a); g.stroke(); } }
});
const leaves = (paper, low) => canvas(64, 8, (g, w, h) => { g.fillStyle = paper; g.fillRect(0, 0, w, h); g.fillStyle = low; for (let i = 0; i < w; i += 8) { g.globalAlpha = i % 16 ? 0.55 : 0.9; g.fillRect(i, 0, 3, h); } });
// the outline of a book from above: its round back at z = 0, its boards going back
const arc = (w, b, grow = 0, n = 14) => Array.from({ length: n + 1 }, (_, i) => { const a = Math.PI * (1 - i / n); return [Math.cos(a) * (w / 2 + grow), -b + Math.sin(a) * (b + grow)]; });
function upright(points, h, bevel) { // an outline of [x, z] made h high, standing on y = 0
  const s = new THREE.Shape(points.map(([x, z]) => new THREE.Vector2(x, -z))), g = new THREE.ExtrudeGeometry(s, { depth: h - bevel * 2, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 2, steps: 1 });
  return toCreasedNormals(g.translate(0, 0, bevel).rotateX(-Math.PI / 2), 0.7);
}
const shade = (g, w, b, h) => { // painted light: a round back is deeper towards its two sides, and a book a little deeper towards its foot
  const p = g.attributes.position, c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const e = Math.min(1, Math.abs(p.getX(i)) / (w / 2)), k = (1 - 0.42 * e ** 3) * (0.86 + 0.14 * Math.min(1, p.getY(i) / (h * 0.35))); c[i * 3] = k; c[i * 3 + 1] = k ** 1.12; c[i * 3 + 2] = k ** 1.08; }
  const n = g.attributes.normal; for (let i = 0; i < n.count; i++) if (n.getY(i) < -0.05) { const l = Math.hypot(n.getX(i), n.getZ(i)); if (l > 0.2) n.setXYZ(i, n.getX(i) / l, 0, n.getZ(i) / l); } // the thin lower edges would show as broken dark lines at the game's pixel size
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g;
};
const strip = (w, b, y, h, grow) => { const o = arc(w, b, grow), i = arc(w, b, -1).reverse(); return upright([...o, ...i], h, Math.min(0.7, h / 3)).translate(0, y, 0); };
const board = (w, h, d, r, x, y, z, turn) => { // a plank with round edges; the grain runs along its longer side
  const g = new RoundedBoxGeometry(w, h, d, 3, r), p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) { const X = p.getX(i) + x, Y = p.getY(i) + y, Z = p.getZ(i), side = Math.abs(n.getX(i)) > 0.7; uv.setXY(i, (turn ? Y : side ? Z : X) / 420, (turn ? (side ? Z : X) * 0.6 : Math.abs(n.getY(i)) > 0.7 ? Z : Y) / 105); }
  return g.translate(x, y, z);
};

export function shelfStage({ wood, inside }) {
  let r; try { r = new THREE.WebGLRenderer({ antialias: true, alpha: false, preserveDrawingBuffer: true }); } catch (e) { return null; }
  r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.NoToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.setPixelRatio(1);
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(), bin = new Set(), keep = (x) => (bin.add(x), x); scene.background = new THREE.Color(inside);
  const mat = (o) => keep(new THREE.MeshStandardMaterial({ roughness: 0.72, metalness: 0, ...o })), pine = mat({ map: keep(grain(wood, 11)), roughness: 0.62 }), back = mat({ map: keep(grain(inside, 5)), roughness: 0.9 }), gilt = mat({ vertexColors: true, color: C.gold, roughness: 0.34, metalness: 0.35, emissive: C.goldDark, emissiveIntensity: 0.25 });
  scene.add(new THREE.HemisphereLight(0xfff4e2, 0xb98a68, 1.05)); const lamp = new THREE.SpotLight(0xffefd0, 3.7, 0, 0.5, 1, 0), fill = new THREE.DirectionalLight(0xcfe0ff, 0.35); lamp.castShadow = true; lamp.shadow.mapSize.set(1024, 1024); lamp.shadow.radius = 7; lamp.shadow.bias = -0.0004; lamp.shadow.normalBias = 0.6; scene.add(lamp, lamp.target, fill, fill.target);
  const shell = new THREE.Group(), stand = new THREE.Group(), made = new Map(), cloth = new Map(), pages = {}; scene.add(shell, stand); let shellKey = '', V = null, last = '', shot = null;
  const once = (map, k, fn) => { let v = map.get(k); if (!v) map.set(k, v = fn()); return v; };
  const mesh = (g, m, to) => { const o = new THREE.Mesh(keep(g), m); o.castShadow = o.receiveShadow = true; to.add(o); return o; };
  function bookModel(b, w, h) {
    const G = new THREE.Group(), part = (g, m) => { mesh(shade(g, w, 0, h), m, G).castShadow = false; }, c = b.color, L = LOOK[b.page], bow = Math.min(11, w * 0.24), d = 74 + (h % 5) * 2, t = Math.max(2.4, w * 0.075), skin = once(cloth, c, () => mat({ color: c, vertexColors: true, roughness: 0.55 })), deep = once(cloth, c + '-', () => mat({ color: tone(c, -0.3), vertexColors: true })), pale = once(cloth, c + '+', () => mat({ color: tone(c, 0.5), vertexColors: true })), paper = (pages[b.page] ||= mat({ map: keep(leaves(L.paper, L.low)), roughness: 0.95 }));
    mesh(shade(upright([...arc(w, bow), [w / 2, -d], [w / 2 - t, -d], [w / 2 - t, -bow - t], [-w / 2 + t, -bow - t], [-w / 2 + t, -d], [-w / 2, -d]], h, 1.1), w, bow, h), skin, G);
    const iw = w - t * 2, block = new THREE.BoxGeometry(iw, h - 5, d - bow - t - 3).translate(0, h / 2 + 0.7, -(d + bow + t - 3) / 2), uv = block.attributes.uv, p = block.attributes.position; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 22, p.getZ(i) / 22); mesh(block, paper, G);
    part(new THREE.CapsuleGeometry(1.7, iw - 3, 3, 8).rotateZ(Math.PI / 2).translate(0, h - 2.6, -bow - t - 1), b.page === 'modern' ? pale : gilt); // the headband, where the pages meet the back
    if (b.page === 'old') for (const y of [0.13, 0.2, 0.8, 0.87]) part(strip(w, bow, h * y, 4.4, 1.5), y === 0.2 || y === 0.8 ? deep : skin);
    else if (b.page === 'fancy') { for (const [y, n] of [[0.09, 2], [0.12, 5], [0.86, 5], [0.905, 2]]) part(strip(w, bow, h * y, n, 0.6), gilt); } else part(strip(w, bow, h * 0.1, 17, 0.5), pale);
    return G;
  }
  function buildShell(o) {
    for (const m of [...shell.children]) { shell.remove(m); m.geometry.dispose(); bin.delete(m.geometry); } const x0 = o.x, x1 = o.x + o.inner, S = 60, ys = o.rows.map((q) => -q.y), top = Math.max(...ys) + o.lip * 3 + 400, low = Math.min(...ys) - 500, mid = (x0 + x1) / 2;
    const n = Math.max(2, Math.round(o.inner / 150)); for (let i = 0; i < n; i++) mesh(board(o.inner / n - 1.4, top - low, 8, 1.4, x0 + ((i + 0.5) * o.inner) / n, (top + low) / 2, -DEEP - 4, true), back, shell);
    for (const s of [-1, 1]) mesh(board(S, top - low, DEEP + FRONT + 8, 4, (s < 0 ? x0 : x1) + (s * S) / 2, (top + low) / 2, (FRONT + 8 - DEEP) / 2, true), pine, shell);
    for (const y of ys) mesh(board(o.inner + 4, o.lip, DEEP + FRONT, 4, mid, y - o.lip / 2, (FRONT - DEEP) / 2), pine, shell);
  }
  const at = (x, y, z) => { const s = FAR / (FAR - z); return [V.W / 2 + (x - V.W / 2) * s, V.eye + (y - V.eye) * s, s]; };
  function draw(page, o) { // taken larger than it is shown, so that edges are smooth on every graphics card; the same picture again while nothing moves
    V = o; const px = page * Math.max(1, Math.min(3, Math.floor(2600 / (o.W * page)))), sig = JSON.stringify([px, o.W, o.H, o.x, o.eye, o.light, o.rows, o.books.map((b) => [b.book.id, b.x, b.y, b.out, b.hide])]); if (sig === last) return shot; last = sig; const w = Math.max(1, Math.ceil(o.W * px)), h = Math.max(1, Math.ceil(o.H * px)), el = r.domElement; if (el.width !== w || el.height !== h) r.setSize(w, h, false);
    const key = [o.x, o.inner, o.lip, o.rows[0].y, o.rows.length].join(); if (key !== shellKey) { shellKey = key; buildShell(o); }
    const n = 200, W = w / px, H = h / px, k = n / FAR; cam.position.set(o.W / 2, -(o.eye), FAR); cam.updateMatrixWorld(); cam.projectionMatrix.makePerspective((-o.W / 2) * k, (W - o.W / 2) * k, o.eye * k, (o.eye - H) * k, n, 1200); cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert(); cam.updateProjectionMatrix = () => {};
    const f = -o.H / 2; lamp.position.set(o.light - 250, f + 390, 620); lamp.target.position.set(o.light, f - 20, -30); lamp.shadow.camera.near = 200; lamp.shadow.camera.far = 1500; fill.position.set(o.W, f + 100, 500); fill.target.position.set(o.W / 2, f, 0);
    for (const m of stand.children) m.visible = false;
    o.books.forEach((b) => { if (b.hide) return; const m = once(made, b.book, () => { const q = bookModel(b.book, b.w, b.h); stand.add(q); return q; }); m.visible = true; m.position.set(b.x + b.w / 2, -(b.y + b.h), b.out * OUT); });
    r.render(scene, cam); return (shot = { el, w: W, h: H });
  }
  return { draw, at, OUT, reset() { last = ''; for (const m of made.values()) stand.remove(m); made.clear(); }, dispose() { for (const x of bin) x.dispose(); lamp.dispose(); r.dispose(); r.forceContextLoss?.(); } };
}
