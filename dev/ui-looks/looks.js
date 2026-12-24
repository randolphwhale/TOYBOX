// Three directions for the play interface, drawn over the running game at the size of its picture. A study for w to choose from, not part of
// the game. looks[id](g, W, H, s): g draws in picture pixels, s = { hearts, max, coins, prompt: {x, y, key, word}, dlg: {name, lines}, t }.
import * as THREE from 'three';
import { drawText as T, textWidth as tw } from '../../src/ui/handheld/letters.js';
const P = (g, fill, fn) => { g.beginPath(); fn(g); g.fillStyle = fill; g.fill(); };
const rr = (x, y, w, h, r) => (g) => g.roundRect(x, y, w, h, r);
const heart = (x, y, s) => (g) => { const k = s / 20, m = (a, b) => [x + a * k, y + b * k]; g.moveTo(...m(0, 9)); g.bezierCurveTo(...m(-5, 5.5), ...m(-10.5, 1.5), ...m(-10, -4)); g.bezierCurveTo(...m(-9.5, -9.5), ...m(-2.5, -10), ...m(0, -5)); g.bezierCurveTo(...m(2.5, -10), ...m(9.5, -9.5), ...m(10, -4)); g.bezierCurveTo(...m(10.5, 1.5), ...m(5, 5.5), ...m(0, 9)); g.closePath(); };
const blob = (x, y, w, h, b = 5) => (g) => { const r = Math.min(26, h / 2); g.moveTo(x + r, y); g.quadraticCurveTo(x + w / 2, y - b, x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r); g.quadraticCurveTo(x + w + b * 0.7, y + h / 2, x + w, y + h - r); g.quadraticCurveTo(x + w, y + h, x + w - r, y + h); g.quadraticCurveTo(x + w / 2, y + h + b, x + r, y + h); g.quadraticCurveTo(x, y + h, x, y + h - r); g.quadraticCurveTo(x - b * 0.7, y + h / 2, x, y + r); g.quadraticCurveTo(x, y, x + r, y); g.closePath(); };

// ---- little models, lit like the pieces, made into pictures at 4 times the size and shrunk
let R = null; const pics = new Map();
function model(kind, px, K) {
  const key = kind + px + K; if (pics.has(key)) return pics.get(key);
  const N = Math.round(px * K), S = N * 4; R ??= new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  R.setPixelRatio(1); R.setSize(S, S, false); R.setClearColor(0, 0); R.outputColorSpace = THREE.SRGBColorSpace;
  const sc = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1.18, 1.18, 1.18, -1.18, 0.1, 20); cam.position.set(0, 0, 8);
  sc.add(new THREE.HemisphereLight(0xffffff, 0xb06a8a, 2.1)); const k = new THREE.DirectionalLight(0xfff4dc, 2.2); k.position.set(-3, 5, 5); sc.add(k);
  const mat = (c) => new THREE.MeshLambertMaterial({ color: c }); const o = new THREE.Group(); sc.add(o);
  if (kind.startsWith('heart')) {
    const s = new THREE.Shape(); s.moveTo(0, -0.62); s.bezierCurveTo(-0.3, -0.38, -0.72, -0.1, -0.7, 0.26); s.bezierCurveTo(-0.66, 0.66, -0.16, 0.68, 0, 0.32); s.bezierCurveTo(0.16, 0.68, 0.66, 0.66, 0.7, 0.26); s.bezierCurveTo(0.72, -0.1, 0.3, -0.38, 0, -0.62);
    const geo = new THREE.ExtrudeGeometry(s, { depth: 0.12, bevelEnabled: true, bevelThickness: 0.42, bevelSize: 0.3, bevelSegments: 10, curveSegments: 14 }); geo.computeVertexNormals();
    o.add(new THREE.Mesh(geo, mat(kind === 'heart' ? 0xf5263f : 0x3b3f63))); o.rotation.set(-0.12, -0.3, 0);
  } else {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.3, 40), mat(0xffa800)); c.rotation.x = Math.PI / 2; o.add(c);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.86, 0.13, 12, 40), mat(0xffdc3c)); rim.position.z = 0.16; o.add(rim);
    const face = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 0.34, 40), mat(0xffc21e)); face.rotation.x = Math.PI / 2; o.add(face);
    const bs = new THREE.Shape(); bs.absarc(0, 0.28, 0.13, 0, Math.PI); bs.absarc(0, -0.28, 0.13, Math.PI, Math.PI * 2); const bar = new THREE.Mesh(new THREE.ExtrudeGeometry(bs, { depth: 0.1, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.04, bevelSegments: 3 }), mat(0xfff3ac)); bar.position.z = 0.16; o.add(bar); o.rotation.set(0.05, -0.38, 0);
  }
  R.render(sc, cam); const c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(R.domElement, 0, 0, N, N); pics.set(key, c); return c;
}
function pic(g, kind, x, y, px, edge, K, w = 2) { // a model with a coloured edge all round
  const p = model(kind, px, K), key = 'e' + kind + px + K + edge; let e = pics.get(key);
  if (!e) { e = document.createElement('canvas'); const m = Math.ceil((w + 1) * K); e.width = e.height = p.width + 2 * m; const q = e.getContext('2d'); for (let a = 0; a < 24; a++) q.drawImage(p, m + Math.cos((a * Math.PI) / 12) * w * K, m + Math.sin((a * Math.PI) / 12) * w * K); q.globalCompositeOperation = 'source-in'; q.fillStyle = edge; q.fillRect(0, 0, e.width, e.height); q.globalCompositeOperation = 'source-over'; q.drawImage(p, m, m); e._m = m / K; pics.set(key, e); }
  g.drawImage(e, x - e._m, y - e._m, e.width / K, e.height / K);
}
const NAVY = '#27305c';

export const looks = {
  // 1. Toy models: small solid models and fat lettering straight on the picture, no plates behind them
  toys(g, W, H, s, K) {
    for (let i = 0; i < s.max; i++) pic(g, i < s.hearts ? 'heart' : 'heartoff', 12 + i * 30, 10, 28, i < s.hearts ? '#7c0f35' : '#ffffff', K);
    pic(g, 'coin', 13, 45, 25, '#8a4300', K); T(g, '\u00d7', 42, 49, { size: 1, outline: NAVY, weight: 3 }); T(g, String(s.coins), 53, 47, { size: 1.5, weight: 3.4, outline: NAVY, outlineWidth: 2.5, drop: 1 });
    if (s.prompt) { const p = s.prompt, w = tw(p.word, { size: 1.25 }), X = Math.round(p.x - (w + 28) / 2), Y = Math.round(p.y - 30); P(g, '#7a3b00', rr(X - 2, Y - 2, 26, 29, 8)); P(g, '#e08a00', rr(X, Y, 22, 25, 6)); P(g, '#ffd02e', rr(X, Y, 22, 21, 6)); T(g, p.key, X + 11, Y + 4, { color: '#6b3200', align: 'center' }); T(g, p.word, X + 30, Y + 3, { size: 1.25, outline: NAVY, outlineWidth: 2.5, drop: 1 }); }
    const slab = (x, y, w, h, c, dark, r = 16) => { P(g, '#27305c4d', rr(x + 1, y + 6, w, h + 2, r)); P(g, dark, rr(x, y, w, h + 5, r)); P(g, c, rr(x, y, w, h, r)); };
    if (s.dlg) { const w = 468, h = 82, x = (W - w) / 2, y = H - h - 18; slab(x, y, w, h, '#ff9a1f', '#b85a00'); P(g, '#fff6df', rr(x + 5, y + 5, w - 10, h - 10, 12)); P(g, '#ffe3ad', rr(x + 5, y + 5, w - 10, 4, 3)); P(g, '#fff6df', rr(x + 5, y + 7, w - 10, h - 12, 12));
      T(g, s.dlg.name, x + 22, y - 9, { size: 1.2, weight: 3.3, outline: '#8a4300', outlineWidth: 2.5, drop: 1 });
      s.dlg.lines.forEach((l, i) => T(g, l, x + 26, y + 22 + i * 25, { size: 1.15, color: '#4a3040' })); const b = Math.round(Math.sin(s.t * 6) * 1.5), bx = x + w - 34, by = y + h - 24 + b; P(g, '#b85a00', rr(bx, by, 17, 18, 5)); P(g, '#ffd02e', rr(bx, by, 17, 15, 5)); P(g, '#8a4300', (c) => { c.moveTo(bx + 4.5, by + 5); c.lineTo(bx + 12.5, by + 5); c.lineTo(bx + 8.5, by + 10.5); }); }
    if (s.menu) { P(g, '#1c2450a6', (c) => c.rect(0, 0, W, H)); T(g, s.menu.title, W / 2, 46, { size: 2.1, weight: 3.6, align: 'center', color: '#ffdc3c', outline: '#8a3a00', outlineWidth: 3, drop: 2 });
      let y = 116; s.menu.items.forEach((m, i) => { const on = i === s.menu.at, size = on ? 1.8 : 1.35, wd = T(g, m, W / 2, y - (on ? 3 : 0), { size, weight: 3.3, align: 'center', outline: on ? '#8f0f35' : NAVY, outlineWidth: on ? 3 : 2.5, drop: 1 }); if (on) for (const q of [-1, 1]) pic(g, 'heart', W / 2 + q * (wd / 2 + 32) - 15, y - 6, 30, '#7c0f35', K); y += 48; }); }
  },
  // 2. Cut paper: flat shapes with one fold and a white cut edge
  paper(g, W, H, s) {
    const cut = (x, y, rot, fn) => { g.save(); g.translate(x, y); g.rotate(rot); fn(); g.restore(); };
    const card = (shape, a, b) => { g.save(); g.translate(1.5, 2.5); P(g, '#1b2a5a59', shape); g.lineWidth = 5; g.lineJoin = 'round'; g.strokeStyle = '#1b2a5a59'; g.stroke(); g.restore(); g.beginPath(); shape(g); g.lineWidth = 5; g.lineJoin = 'round'; g.strokeStyle = '#fffaf0'; g.stroke(); P(g, a, shape); g.save(); g.beginPath(); shape(g); g.clip(); g.fillStyle = b; g.beginPath(); g.moveTo(0, -40); g.lineTo(60, -40); g.lineTo(60, 40); g.lineTo(-2, 40); g.fill(); g.restore(); };
    for (let i = 0; i < s.max; i++) cut(27 + i * 31, 25, [-0.13, 0.07, -0.05][i % 3], () => (i < s.hearts ? card(heart(0, 0, 24), '#ff5a5f', '#e63950') : card(heart(0, 0, 24), '#c9d3e6', '#b3bfd8')));
    cut(27, 59, 0.1, () => { card((c) => c.arc(0, 0, 11.5, 0, 7), '#ffcf3a', '#f5ad1c'); P(g, '#fff3c0', rr(-2, -6.5, 4, 13, 2));}); 
    { const n = String(s.coins), w = tw(n, { size: 1.35 }) + 20; T(g, n, 47, 50, { size: 1.4, weight: 3.3, color: '#fffaf0', outline: '#3d4b86', outlineWidth: 2.5 }); }
    if (s.prompt) { const p = s.prompt, w = tw(p.word, { size: 1.1 }) + 46, h = 27; cut(p.x, p.y - 24, -0.03, () => { const sh = (c) => { c.moveTo(-w / 2, -h / 2); c.lineTo(w / 2, -h / 2 + 1); c.lineTo(w / 2 - 6, 1); c.lineTo(w / 2, h / 2); c.lineTo(6, h / 2); c.lineTo(0, h / 2 + 8); c.lineTo(-6, h / 2); c.lineTo(-w / 2, h / 2 - 1); c.closePath(); }; g.save(); g.translate(2, 3); P(g, '#1b2a5a59', sh); g.restore(); P(g, '#fffaf0', sh); P(g, '#2f8f86', rr(-w / 2 + 5, -9, 20, 19, 3)); T(g, p.key, -w / 2 + 15, -7, { align: 'center' }); T(g, p.word, -w / 2 + 31, -8, { size: 1.1, color: '#3d3a5c' }); }); }
    if (s.dlg) { const w = 456, h = 80, x = (W - w) / 2, y = H - h - 14, sheet = (c) => { c.moveTo(x + 4, y + 2); c.lineTo(x + w - 3, y - 2); c.lineTo(x + w + 1, y + h - 1); c.lineTo(x, y + h + 2); c.closePath(); };
      g.save(); g.translate(W / 2, y + h / 2); g.rotate(0.018); g.translate(-W / 2, -y - h / 2); g.save(); g.translate(3, 6); P(g, '#1b2a5a4d', sheet); g.restore(); P(g, '#ffb52e', (c) => c.rect(x - 5, y - 4, w + 10, h + 9)); g.restore(); P(g, '#fffaf0', sheet);
      const nw = tw(s.dlg.name, {}) + 34; cut(x + 12, y - 11, -0.02, () => { P(g, '#1b2a5a40', (c) => { c.moveTo(2, 3); c.lineTo(nw + 2, 3); c.lineTo(nw - 7, 14); c.lineTo(nw + 2, 26); c.lineTo(2, 26); }); P(g, '#e63950', (c) => { c.moveTo(0, 0); c.lineTo(nw, 0); c.lineTo(nw - 9, 11.5); c.lineTo(nw, 23); c.lineTo(0, 23); }); T(g, s.dlg.name, 11, 5); });
      s.dlg.lines.forEach((l, i) => T(g, l, x + 24, y + 23 + i * 24, { size: 1.12, color: '#3d3a5c' })); const b = Math.sin(s.t * 6) * 1.5; P(g, '#2f8f86', (c) => { c.moveTo(x + w - 36, y + h - 18 + b); c.lineTo(x + w - 20, y + h - 18 + b); c.lineTo(x + w - 28, y + h - 7 + b); }); }
    if (s.menu) { const w = 200, x = (W - w) / 2, y = 62, h = 232; g.save(); g.translate(W / 2, y + h / 2); g.rotate(0.03); P(g, '#1b2a5a4d', (c) => c.rect(-w / 2 - 14, -h / 2 + 4, w + 34, h + 6)); P(g, '#ffb52e', (c) => c.rect(-w / 2 - 17, -h / 2 - 3, w + 34, h + 6)); g.restore(); P(g, '#fffaf0', (c) => { c.moveTo(x - 14, y + 2); c.lineTo(x + w + 13, y - 2); c.lineTo(x + w + 16, y + h); c.lineTo(x - 16, y + h + 2); });
      const tw2 = tw(s.menu.title, { size: 1.5 }) + 50; cut(W / 2, y - 6, -0.03, () => { P(g, '#1b2a5a40', (c) => c.rect(-tw2 / 2 + 2, -13, tw2, 33)); P(g, '#2f8f86', (c) => { c.moveTo(-tw2 / 2, -16); c.lineTo(tw2 / 2, -16); c.lineTo(tw2 / 2 - 9, 0); c.lineTo(tw2 / 2, 16); c.lineTo(-tw2 / 2, 16); c.lineTo(-tw2 / 2 + 9, 0); }); T(g, s.menu.title, 0, -11, { size: 1.5, align: 'center' }); });
      s.menu.items.forEach((m, i) => { const Y = y + 34 + i * 47, on = i === s.menu.at; if (on) cut(x - 24, Y, -0.015, () => { P(g, '#1b2a5a40', (c) => c.rect(2, 4, w + 38, 34)); P(g, '#e63950', (c) => { c.moveTo(0, 0); c.lineTo(w + 46, 0); c.lineTo(w + 34, 17); c.lineTo(w + 46, 34); c.lineTo(0, 34); }); }); T(g, m, x + 12, Y + 8, { size: 1.3, color: on ? '#fffaf0' : '#3d3a5c' }); }); }
  },
  // 3. Lad's things: his scarf, his hat's rolled brim with the white stripe, his pompom and his mitten yellow
  scarf(g, W, H, s) {
    const n = s.max, w = 26 + n * 29;
    const band = (c) => { c.moveTo(-4, 9); c.quadraticCurveTo(w * 0.45, 14, w, 8); c.lineTo(w + 2, 36); c.quadraticCurveTo(w * 0.45, 43, -4, 37); c.closePath(); };
    g.save(); g.translate(1, 4); P(g, '#24305a50', band); g.restore();
    for (let i = 0; i < 4; i++) P(g, i % 2 ? '#ffd23f' : '#f5b81f', rr(w - 2, 8.5 + i * 7, 13 - (i % 2) * 2, 7, 3)); P(g, '#f0394a', band); g.save(); g.beginPath(); band(g); g.clip(); P(g, '#c92341', (c) => { c.moveTo(-4, 31); c.quadraticCurveTo(w * 0.45, 37, w + 4, 30); c.lineTo(w + 4, 50); c.lineTo(-4, 50); }); P(g, '#ffd23f', (c) => c.rect(w - 9, 0, 5, 50)); g.restore();
    for (let i = 0; i < n; i++) { const y = 23.5 + [0.6, 1.4, 0.8, 0][i % 4]; P(g, i < s.hearts ? '#b01a3a' : '#a81a36', heart(20 + i * 29, y + 1.5, 23)); if (i < s.hearts) P(g, '#fff4dc', heart(20 + i * 29, y, 23)); }
    { const t = String(s.coins), cw = tw(t, { size: 1.3 }) + 46; g.save(); g.translate(1, 3); P(g, '#24305a50', rr(12, 48, cw, 27, 13)); g.restore(); P(g, '#0d7f72', rr(12, 48, cw, 27, 13)); P(g, '#1fb8a4', rr(12, 48, cw, 23, 11.5)); P(g, '#c97a00', (c) => c.arc(25, 62, 14, 0, 7)); P(g, '#ffd23f', (c) => c.arc(25, 60.5, 13.5, 0, 7)); P(g, '#f5b81f', (c) => c.arc(25, 60.5, 9.5, 0, 7)); P(g, '#fff0a8', rr(23, 54.5, 4, 12, 2)); T(g, t, 45, 50.5, { size: 1.3, weight: 3.2 }); }
    if (s.prompt) { const p = s.prompt, pw = tw(p.word, { size: 1.15 }) + 45, X = Math.round(p.x - pw / 2), Y = Math.round(p.y - 38); const sh = (o) => (c) => { c.roundRect(X, Y + o, pw, 28, 14); c.moveTo(p.x - 7, Y + 26 + o); c.lineTo(p.x + 7, Y + 26 + o); c.lineTo(p.x, Y + 35 + o); }; P(g, '#24305a50', sh(3)); P(g, '#fff4dc', sh(0)); P(g, '#c97a00', (c) => c.arc(X + 15, Y + 15, 11, 0, 7)); P(g, '#ffd23f', (c) => c.arc(X + 15, Y + 13.5, 11, 0, 7)); T(g, p.key, X + 15, Y + 6.5, { color: '#5b3214', align: 'center' }); T(g, p.word, X + 33, Y + 6, { size: 1.15, color: '#5b3214' }); }
    const pom = (x, y, r) => { P(g, '#d98a00', (c) => c.arc(x, y + 1.5, r, 0, 7)); P(g, '#ffc928', (c) => c.arc(x, y, r, 0, 7)); P(g, '#ffe05a', (c) => c.arc(x - r * 0.18, y - r * 0.2, r * 0.72, 0, 7)); };
    const brim = (x, y, w, h) => { P(g, '#0b6e64', rr(x, y, w, h, h / 2)); P(g, '#1fb8a4', rr(x, y, w, h - 4, (h - 4) / 2)); };
    const cloth = (x, y, w, h) => { P(g, '#24305a50', rr(x + 2, y + 6, w, h, 18)); P(g, '#e0bb84', rr(x, y + 4, w, h, 18)); P(g, '#fff4dc', rr(x, y, w, h, 18)); };
    if (s.dlg) { const w2 = 456, h = 76, x = (W - w2) / 2, y = H - h - 18; cloth(x, y, w2, h); brim(x - 8, y - 15, w2 + 16, 27);
      T(g, s.dlg.name, x + 18, y - 10, { weight: 3.2 }); { const nx = x + 34 + tw(s.dlg.name); P(g, '#fff', rr(nx, y - 5, x + w2 - 10 - nx, 3.5, 1.75)); } s.dlg.lines.forEach((l, i) => T(g, l, x + 22, y + 23 + i * 24, { size: 1.15, color: '#5b3214' })); pom(x + w2 - 24, y + h - 15 + Math.sin(s.t * 6) * 2, 9); }
    if (s.menu) { const w3 = 210, h = 214, x = (W - w3) / 2, y = 104; cloth(x, y, w3, h); 
      const hat = (c) => { c.moveTo(x + 4, y - 8); c.bezierCurveTo(x + 10, y - 44, W / 2 - 34, y - 66, W / 2, y - 66); c.bezierCurveTo(W / 2 + 34, y - 66, x + w3 - 10, y - 44, x + w3 - 4, y - 8); }; P(g, '#1fb8a4', hat); g.save(); g.beginPath(); hat(g); g.clip(); P(g, '#17a392', (c) => { c.moveTo(W / 2 + 6, y - 70); c.quadraticCurveTo(W / 2 + 46, y - 40, W / 2 + 44, y); c.lineTo(x + w3 + 9, y); c.lineTo(x + w3 + 9, y - 70); }); g.strokeStyle = '#fff'; g.lineWidth = 5; g.beginPath(); g.moveTo(x - 6, y - 22); g.quadraticCurveTo(W / 2, y - 50, x + w3 + 6, y - 22); g.stroke(); g.restore(); pom(W / 2, y - 72, 14); brim(x - 14, y - 20, w3 + 28, 36); T(g, s.menu.title, W / 2, y - 12, { size: 1.35, weight: 3.3, align: 'center' });
      s.menu.items.forEach((m, i) => { const Y = y + 26 + i * 45, on = i === s.menu.at; if (on) { P(g, '#24305a40', rr(x - 10, Y + 4, w3 + 16, 34, 4)); P(g, '#c92341', rr(x - 12, Y, w3 + 16, 34, 4)); P(g, '#f0394a', rr(x - 12, Y, w3 + 16, 29, 4)); for (let k = 0; k < 5; k++) P(g, k % 2 ? '#ffd23f' : '#f5b81f', rr(x + w3 + 2, Y + k * 6.8, 13 - (k % 2) * 2, 6.8, 3)); P(g, '#ffd23f', (c) => c.rect(x + w3 - 8, Y, 5, 34)); } T(g, m, x + 24, Y + 8, { size: 1.3, color: on ? '#fff4dc' : '#5b3214' }); }); }
  },
};
// draw a look over the game. lines: height of the game's picture (0 = the full screen, as in Console)
export function show(id, s) {
  const src = window.app.renderer.domElement, size = window.app._pixelSize(); let c = document.getElementById('ui-look'); if (!c) { c = document.createElement('canvas'); c.id = 'ui-look'; document.body.append(c); }
  const K = size ? 1 : src.height / 360, W = Math.ceil(src.width / (size || 1)), H = Math.ceil(src.height / (size || 1)); c.width = W; c.height = H;
  c.style.cssText = `position:fixed;left:0;top:0;z-index:50;pointer-events:none;width:${innerWidth}px;height:${innerHeight}px;image-rendering:pixelated`;
  const g = c.getContext('2d'); g.scale(K, K); if (id) looks[id](g, W / K, H / K, s, K);
}
