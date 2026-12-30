// The bookcase and the open book as real models, lit: what reader.js shows in play. Everything is measured in the page's units, and whatever stands
// at depth 0 (the backs of the books, the paper) lands on exactly its own place on the page, so the mouse and the letters fit without guessing.
//   const st = bookStage()                          null without WebGL: reader.js then draws everything flat
//   st.shelf({ wood, inside }) -> s                 the bookcase, seen close up            st.open() -> b      one open book            st.dispose()
//   b.draw(px, { book, two, left, right, L, R, leaf, curl, open, cover }) -> { el, w, h }: its canvas and the size of that in units. The spine's top
//        end, 0, 0 of the pages, lies b.M + the width of a page from its left edge and b.M from its top        b.copy(g, px, ...) puts it into another canvas
//        left, right: how thick the pages lie; L, R: pictures of the pages; leaf: { front, back, a } a sheet at the angle a (0 right .. 180 left);
//        curl: { l, r } how far the corners are turned up; open: 0 closed .. 1; cover: the picture of its front
//   s.draw(px, { W, H, x, inner, rows: [{ y }], books: [{ book, x, y, w, h, out, hide }], lip, eye, light }) -> its canvas. px: the page's pixels per unit
//        light: where the lamp points
//        y: the top of a board, down the page; out: 0 in the row .. 1 pulled out towards the reader
//   s.at(x, y, z) -> [x, y, scale]                  where a point ends up on the page               s.dispose()
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { LOOK } from './draw.js';
import { PAGE } from './layout.js';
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

const camera = (cam, W, H, w, h, ex, ey, far) => { // the eye stands before ex, ey; depth 0 fills W x H exactly
  const n = 200, k = n / far; cam.position.set(ex, -ey, far); cam.updateMatrixWorld(); cam.projectionMatrix.makePerspective(-ex * k, (W - ex) * k, ey * k, (ey - H) * k, n, far + 500); cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert(); cam.updateProjectionMatrix = () => {};
};
// The shelf and the book each have a canvas of their own (el), which the page shows as it is. Copying them into another canvas made the browser
// fetch every picture back from the graphics card: that, more than the light, is what slowed the game down, above all in Firefox.
function engine() {
  let r; try { r = new THREE.WebGLRenderer({ antialias: false, alpha: true, preserveDrawingBuffer: true }); } catch (e) { return null; }
  r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.NoToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.setPixelRatio(1); r.setClearColor(0, 0); r.autoClear = false;
  const el = r.domElement, big = new Map(), flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), stage = new THREE.Scene();
  const target = (n, w, h) => { let t = big.get(n); if (!t) big.set(n, t = new THREE.WebGLRenderTarget(w * n, h * n, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, samples: 4 })); if (t.width !== w * n || t.height !== h * n) t.setSize(w * n, h * n); return t; };
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: { map: { value: null } }, blending: THREE.NoBlending, depthTest: false, depthWrite: false, toneMapped: false, vertexShader: 'varying vec2 p; void main() { p = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: 'uniform sampler2D map; varying vec2 p; void main() { vec4 c = texture2D(map, p); if (c.a > 0.0) { c.rgb = sRGBTransferOETF(vec4(clamp(c.rgb / c.a, 0.0, 1.0), 1.0)).rgb * c.a; } gl_FragColor = c; }' })); sheet.frustumCulled = false; stage.add(sheet);
  // fine: taken twice as large and brought down to the picture's own pixels on the graphics card itself, so that thin lines and edges stay whole.
  // part: { x, y, w, h } in pixels from the lower left corner, when only that much of the last picture has changed
  const shoot = (scene, cam, w, h, fine = true, part = null) => {
    const n = fine ? Math.max(1, Math.min(2, Math.floor(2600 / w))) : 1, t = target(n, w, h); if (el.width !== w || el.height !== h) { r.setSize(w, h, false); part = null; }
    t.scissorTest = !!part; if (part) t.scissor.set(part.x * n, part.y * n, part.w * n, part.h * n); r.setRenderTarget(t); r.clear(); r.render(scene, cam);
    r.setRenderTarget(null); r.setScissorTest(!!part); if (part) r.setScissor(part.x, part.y, part.w, part.h); sheet.material.uniforms.map.value = t.texture; r.render(stage, flat); r.setScissorTest(false); return el;
  };
  return { el, shoot, dispose() { for (const t of big.values()) t.dispose(); sheet.geometry.dispose(); sheet.material.dispose(); r.dispose(); r.forceContextLoss?.(); el.remove(); } };
}
export function bookStage() {
  let first = engine(); if (!first) return null; const all = [first], take = (make) => { const e = first || engine(); first = null; if (!e) return null; if (!all.includes(e)) all.push(e); const p = make(e); parts.push(p); return p; }, parts = [];
  return { shelf: (o) => take((e) => shelfStage(e, o)), open: () => take((e) => openBook(e)), dispose() { for (const p of parts) p.dispose(); for (const e of all) e.dispose(); } };
}
function shelfStage(lens, { wood, inside }) {
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(), bin = new Set(), keep = (x) => (bin.add(x), x); scene.background = new THREE.Color(inside);
  const mat = (o) => keep(new THREE.MeshLambertMaterial({ ...o })), pine = mat({ map: keep(grain(wood, 11)) }), back = mat({ map: keep(grain(inside, 5)) }), gilt = mat({ vertexColors: true, color: C.gold, emissive: C.goldDark, emissiveIntensity: 0.25 });
  scene.add(new THREE.HemisphereLight(0xfff4e6, 0xc0977a, 1.35)); const lamp = new THREE.SpotLight(0xffefd0, 3.7, 0, 0.5, 1, 0); lamp.castShadow = true; lamp.shadow.mapSize.set(512, 512); lamp.shadow.radius = 3.5; lamp.shadow.bias = -0.0004; lamp.shadow.normalBias = 0.6; scene.add(lamp, lamp.target);
  const shell = new THREE.Group(), stand = new THREE.Group(), made = new Map(), cloth = new Map(), pages = {}; scene.add(shell, stand); let shellKey = '', V = null, last = '', base = '', seen = new Map(), shot = null;
  const once = (map, k, fn) => { let v = map.get(k); if (!v) map.set(k, v = fn()); return v; };
  const mesh = (g, m, to) => { const o = new THREE.Mesh(keep(g), m); o.castShadow = o.receiveShadow = true; to.add(o); return o; };
  function bookModel(b, w, h) {
    const G = new THREE.Group(), part = (g, m) => { mesh(shade(g, w, 0, h), m, G).castShadow = false; }, c = b.color, L = LOOK[b.page], bow = Math.min(11, w * 0.24), d = 74 + (h % 5) * 2, t = Math.max(2.4, w * 0.075), skin = once(cloth, c, () => mat({ color: c, vertexColors: true })), deep = once(cloth, c + '-', () => mat({ color: tone(c, -0.3), vertexColors: true })), pale = once(cloth, c + '+', () => mat({ color: tone(c, 0.5), vertexColors: true })), paper = (pages[b.page] ||= mat({ map: keep(leaves(L.paper, L.low)) }));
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
  function draw(page, o) { // the same picture again while nothing moves
    V = o; const px = page, sig = JSON.stringify([px, o.W, o.H, o.x, o.eye, o.light, o.rows, o.books.map((b) => [b.book.id, b.x, b.y, b.out, b.hide])]); if (sig === last) return shot;
    const still = JSON.stringify([px, o.W, o.H, o.x, o.eye, o.light, o.rows]), now = new Map(o.books.map((b) => [b.book, b]));
    // The shadow of a pulled book can reach the row below. Redraw the full height of the affected strip,
    // including where the book used to be. A different set of visible books needs a fresh shelf.
    let a = Infinity, b1 = -Infinity;
    const same = still === base && last && now.size === seen.size && o.books.every((b) => seen.has(b.book));
    if (same) for (const b of o.books) {
      const prev = seen.get(b.book);
      if (b.x === prev.x && b.y === prev.y && b.out === prev.out && b.hide === prev.hide) continue;
      a = Math.min(a, b.x - 34, prev.x - 34);
      b1 = Math.max(b1, b.x + b.w + 100, prev.x + prev.w + 100);
    }
    base = still; seen = now; last = sig; const w = Math.max(1, Math.ceil(o.W * px)), h = Math.max(1, Math.ceil(o.H * px));
    const key = [o.x, o.inner, o.lip, o.rows[0].y, o.rows.length].join(); if (key !== shellKey) { shellKey = key; buildShell(o); }
    const W = w / px, H = h / px; camera(cam, W, H, w, h, o.W / 2, o.eye, FAR);
    const f = -o.H / 2; lamp.position.set(o.light - 250, f + 390, 620); lamp.target.position.set(o.light, f - 20, -30); lamp.shadow.camera.near = 200; lamp.shadow.camera.far = 1500;
    for (const m of stand.children) m.visible = false;
    o.books.forEach((b) => { if (b.hide) return; const m = once(made, b.book, () => { const q = bookModel(b.book, b.w, b.h); stand.add(q); return q; }); m.visible = true; m.position.set(b.x + b.w / 2, -(b.y + b.h), b.out * OUT); });
    const x0 = Math.max(0, Math.floor(a * px)), x1 = Math.min(w, Math.ceil(b1 * px));
    return (shot = lens.shoot(scene, cam, w, h, true, x0 < x1 ? { x: x0, y: 0, w: x1 - x0, h } : null));
  }
  return { el: lens.el, draw, at, OUT, reset() { last = ''; for (const m of made.values()) stand.remove(m); made.clear(); }, dispose() { for (const x of bin) x.dispose(); lamp.dispose(); } };
}

// ------------------------------------------------------------------ one open book
const { W, H, EDGE } = PAGE, EYE = 1500, M = 70, LOW = -13; // M: free space round the book in its picture; LOW: how deep its covers lie
const rest = (x) => -9.5 * Math.exp(-x / 11) + 1.6 * Math.sin(Math.PI * Math.min(1, x / W)), slope = (x) => Math.atan((rest(x + 0.5) - rest(Math.max(0, x - 0.5))) / (x < 0.5 ? x + 0.5 : 1)); // the paper dips to the spine
const COLS = 72, ROWS = 60, along = (i) => W * (i / COLS) ** 1.35; // finer near the spine
function sheet(side, at, turned = false) { // turned: seen from behind, its picture the other way round. A page as a mesh; at(x, y) -> [x, y, z] for the page on the right, side -1 mirrors it
  const g = new THREE.PlaneGeometry(1, 1, COLS, ROWS), p = g.attributes.position, uv = g.attributes.uv; for (let j = 0; j <= ROWS; j++) for (let i = 0; i <= COLS; i++) { const k = j * (COLS + 1) + (side > 0 ? i : COLS - i), x = along(i), y = (H * j) / ROWS, [X, Y, Z] = at(x, y); p.setXYZ(k, X * side, -Y, Z); uv.setXY(k, side > 0 !== turned ? x / W : 1 - x / W, 1 - y / H); }
  g.computeVertexNormals(); return g;
}
const curled = (n) => (x, y) => { // the lower outer corner rolls up
  const z = rest(x); if (!n) return [x, y, z]; const D = Math.SQRT1_2, d = (x + y - (W + H - n * 1.25)) * D, R = 7; if (d <= 0) return [x, y, z]; const a = d / R, m = Math.min(a, 2.5), s = R * Math.sin(m) + (a - m) * R * Math.cos(m) - d; return [x + s * D, y + s * D, z + R * (1 - Math.cos(m)) + (a - m) * R * Math.sin(m)];
};
function turning(deg) { // the sheet on its way over: its free edge leads, and it bends
  const a = (deg * Math.PI) / 180, xs = [0], zs = [rest(0)]; for (let i = 1; i <= COLS; i++) { const x0 = along(i - 1), x1 = along(i), m = (x0 + x1) / 2, f = slope(m), t = a + f * Math.cos(a) + 0.75 * Math.sin(a) * Math.cos(a / 2 + 0.3) * ((m / W) * 2 - 0.9), d = (x1 - x0) / Math.cos(f); xs.push(xs[i - 1] + Math.cos(t) * d); zs.push(Math.max(rest(0), zs[i - 1] + Math.sin(t) * d)); }
  return (x, y) => { const i = Math.round(COLS * (x / W) ** (1 / 1.35)); return [xs[i], y, zs[i] + 0.4]; };
}
function openBook(lens) {
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(), bin = new Set(), keep = (x) => (bin.add(x), x), root = new THREE.Group(), lid = new THREE.Group(), base = new THREE.Group(); scene.add(root); root.add(base, lid);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xe6dcd6, 1.95)); const lamp = new THREE.DirectionalLight(0xfffaf0, 2.0); lamp.castShadow = true; lamp.position.set(-330, 330, 620); lamp.target.position.set(0, -H / 2, 0); lamp.shadow.mapSize.set(1024, 1024); lamp.shadow.radius = 5.5; lamp.shadow.normalBias = 0.8; lamp.shadow.bias = -0.0005; Object.assign(lamp.shadow.camera, { left: -420, right: 420, top: 330, bottom: -330, near: 100, far: 1500 }); scene.add(lamp, lamp.target);
  const wall = new THREE.Mesh(keep(new THREE.PlaneGeometry(1600, 1200)), keep(new THREE.ShadowMaterial({ color: 0x1c1030, opacity: 0.42 }))); wall.position.set(0, -H / 2, LOW - 20); wall.receiveShadow = true; scene.add(wall);
  const tex = new Map(), flats = new Map(); let madeOf = '', V = {}, leafG = [];
  const picture = (c) => { let t = tex.get(c); if (!t) { t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; tex.set(c, t); if (tex.size > 14) { const k = tex.keys().next().value; tex.get(k).dispose(); tex.delete(k); } } else { tex.delete(c); tex.set(c, t); } return t; };
  const paper = (side) => keep(new THREE.MeshLambertMaterial({ side, alphaTest: 0.5 })), mats = { l: paper(THREE.FrontSide), r: paper(THREE.FrontSide), front: paper(THREE.FrontSide), back: paper(THREE.BackSide) }, blank = keep(new THREE.MeshLambertMaterial({ side: THREE.DoubleSide })), edge = keep(new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }));
  const put = (g, m, to) => { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; to.add(o); return o; }, none = new THREE.BufferGeometry();
  const page = { l: put(none, mats.l, lid), r: put(none, mats.r, base) }, under = { l: put(none, blank, lid), r: put(none, blank, base) }, leaf = { front: put(none, mats.front, root), back: put(none, mats.back, root) }, stack = { l: put(none, edge, lid), r: put(none, edge, base) }; let covers = [];
  const flat = (side, n) => { const k = side + '|' + n; let g = flats.get(k); if (!g) { g = keep(sheet(side, curled(n))); flats.set(k, g); } return g; };
  function block(side, e) { // the edges of the pages below, fanned out a little: outer side, top and foot
    const g = new THREE.BufferGeometry(), P = [], U = [], q = (a, b, c, d, u) => { for (const [v, t] of [[a, [0, 0]], [b, [u, 0]], [c, [u, 1]], [a, [0, 0]], [c, [u, 1]], [d, [0, 1]]]) { P.push(v[0] * side, -v[1], v[2]); U.push(...t); } }, x1 = W, f = e * 0.55, z1 = LOW;
    q([x1 - 0.5, 0.5, rest(W) - 0.3], [x1 - 0.5, H - 0.5, rest(W) - 0.3], [x1 + e, H + f, z1], [x1 + e, -f, z1], 1);
    for (let i = 0; i < COLS; i++) { const a = along(i), b = along(i + 1), A = a * (1 + e / W), B = b * (1 + e / W); q([a, H - 0.5, rest(a) - 0.3], [b, H - 0.5, rest(b) - 0.3], [B, H + f, z1], [A, H + f, z1], 0.02); q([a, 0.5, rest(a) - 0.3], [b, 0.5, rest(b) - 0.3], [B, -f, z1], [A, -f, z1], 0.02); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.computeVertexNormals(); return g;
  }
  let linen = null; const cloth = () => linen || (linen = keep(canvas(128, 128, (g, w, h) => { // the weave of the covers
    g.fillStyle = '#808080'; g.fillRect(0, 0, w, h); let a = 7; const rnd = () => (a = (a * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 128; i += 2) for (let j = 0; j < 128; j += 2) { const v = Math.round(((i + j) / 2) % 2 ? 150 + rnd() * 40 : 90 + rnd() * 40); g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(i, j, 2, 2); }
  })));
  function bind(o) { // the covers of this book
    for (const m of covers) { m.parent.remove(m); m.geometry.dispose(); m.material.map?.dispose(); m.material.dispose(); } covers = []; const b = o.book, c = b.color, L = LOOK[b.page], X = W + EDGE + 6, h = H + 22, T = 9, z = LOW - T / 2, weave = cloth(), mat = (m) => new THREE.MeshLambertMaterial({ color: c, bumpMap: weave, bumpScale: 0.6, ...m }), on = (g, m, to) => { const q = put(g, m, to); covers.push(q); return q; };
    on(new RoundedBoxGeometry(X - 7, h, T, 4, 4.2).translate(7 + (X - 7) / 2, -H / 2, z), mat(), base); on(new RoundedBoxGeometry(18, h - 1, T - 2, 3, 1.8).translate(0, -H / 2, z - 0.8), mat({ color: tone(c, -0.3) }), base);
    if (o.two) on(new RoundedBoxGeometry(X - 7, h, T, 4, 4.2).translate(-7 - (X - 7) / 2, -H / 2, z), mat(), lid);
    const front = new THREE.PlaneGeometry(X - 9, h - 4); front.rotateY(Math.PI).translate(-7 - (X - 7) / 2, -H / 2, z - T / 2 - 0.15); const t = o.cover ? picture(o.cover) : null; if (o.two || o.cover) on(front, new THREE.MeshLambertMaterial({ map: t, transparent: true }), lid).castShadow = false; if (!o.two) on(new RoundedBoxGeometry(X - 7, h, T, 4, 4.2).translate(-7 - (X - 7) / 2, -H / 2, z), mat(), lid);
    if (b.page === 'fancy') for (const [s, to] of [[1, base], [-1, lid]]) for (const v of [1, -1]) { const q = new THREE.Shape([[0, 0], [-24, 0], [0, -24]].map(([x, y]) => new THREE.Vector2(x, y))), g = new THREE.ExtrudeGeometry(q, { depth: T + 1.4, bevelEnabled: true, bevelSize: 0.8, bevelThickness: 0.8, bevelSegments: 2 }).translate(X + 0.4, 0, z - T / 2 - 0.7); g.scale(1, v, 1); if (s < 0) g.scale(-1, 1, 1); if (s * v < 0) { const ix = g.index; const p = g.attributes.position; if (ix) ix.array.reverse(); else for (let i = 0; i < p.count; i += 3) for (const at of [p, g.attributes.normal]) { const A = [at.getX(i), at.getY(i), at.getZ(i)]; at.setXYZ(i, at.getX(i + 1), at.getY(i + 1), at.getZ(i + 1)); at.setXYZ(i + 1, ...A); } } g.translate(0, -H / 2 + (v * h) / 2, 0); g.computeVertexNormals(); on(g, new THREE.MeshLambertMaterial({ color: C.gold, emissive: C.goldDark, emissiveIntensity: 0.25 }), to); }
    blank.color.set(b.page === 'old' ? tone(L.low, -0.1) : L.paper); edge.map?.dispose(); edge.map = canvas(4, 64, (g, w, hh) => { g.fillStyle = L.paper; g.fillRect(0, 0, w, hh); g.fillStyle = tone(L.low, -0.22); for (let y = 3; y < hh; y += 11) g.fillRect(0, y, w, 4); }); edge.needsUpdate = true;
  }
  let thick = '';
  function draw(page_, o) {
    const w0 = (W + M) * 2, h0 = H + M * 2, px = page_, w = Math.ceil(w0 * px), h = Math.ceil(h0 * px), id = [o.book.id, o.book.color, o.book.page, o.book.title, o.book.author, o.two, !!o.cover].join('|');
    if (id !== madeOf) { madeOf = id; bind(o); } const tk = [Math.round(o.left * 2), Math.round(o.right * 2)].join(); if (tk !== thick) { thick = tk; for (const [k, s, e] of [['l', -1, o.left], ['r', 1, o.right]]) { if (stack[k].geometry !== none) stack[k].geometry.dispose(); stack[k].geometry = block(s, 3.5 + e * 1.15); } }
    for (const [k, s, c, n] of [['l', -1, o.L, o.curl?.l || 0], ['r', 1, o.R, o.curl?.r || 0]]) { const show = !!c && (s > 0 || o.two); page[k].visible = show; under[k].visible = stack[k].visible = s > 0 || o.two; if (show) { const t = picture(c); if (mats[k].map !== t) { if (!mats[k].map) mats[k].needsUpdate = true; mats[k].map = t; } page[k].geometry = flat(s, Math.round(n)); } under[k].geometry = flat(s, 0); under[k].position.z = -0.7; }
    lid.visible = o.two || o.open < 1; leaf.front.visible = leaf.back.visible = !!o.leaf; for (const q of leafG) q.dispose(); leafG = [];
    if (o.leaf) { const bent = turning(o.leaf.a); leafG = [sheet(1, bent), sheet(1, bent, true)]; for (const k of ['front', 'back']) { const c = o.leaf[k]; leaf[k].geometry = leafG[k === 'back' ? 1 : 0]; if (!c) { leaf[k].visible = false; continue; } const t = picture(c); if (!mats[k].map) mats[k].needsUpdate = true; mats[k].map = t; } }
    const shut = 1 - o.open, z0 = -3.5; lid.position.z = z0; lid.rotation.y = shut * Math.PI; for (const c of lid.children) c.position.z = (c === under.l ? -0.7 : 0) - z0; // the front cover swings about the spine
    camera(cam, w / px, h / px, w, h, W + M, M + H / 2 - 50, EYE); root.position.set(W + M, -M, 0); wall.position.x = W + M; wall.position.y = -M - H / 2; lamp.position.set(W + M - 330, 330 - M, 620); lamp.target.position.set(W + M, -M - H / 2, 0);
    return { el: lens.shoot(scene, cam, w, h, !o.leaf && o.open === 1), w: w / px, h: h / px };
  }
  function copy(g, page_, o) { const s = draw(page_, o); g.imageSmoothingQuality = 'high'; g.drawImage(s.el, -W - M, -M, s.w, s.h); } // one still picture, for the preview in the editor
  return { el: lens.el, M, draw, copy, dispose() { for (const m of covers) { m.geometry.dispose(); m.material.dispose(); } for (const t of tex.values()) t.dispose(); for (const x of bin) x.dispose(); for (const k of ['l', 'r']) stack[k].geometry.dispose(); for (const q of leafG) q.dispose(); edge.map?.dispose(); lamp.dispose(); } };
}
