// Farmer Tilly: a long, easy-going beanpole of a farmer. Narrow shoulders, baggy dungarees, enormous wellies, a floppy straw hat pushed
// back off a long freckled face, one fat plait over her shoulder and a basket of apples in the crook of her arm.
import * as K from '../kit.js';
import { folkRig, folkPose, blink } from '../folk.js';
const { V3, TAU, THREE, clamp, mix, sstep, loft, tube, ring, lathe, ball, place, tint, merge, skinGrid } = K;
const C = { straw: '#f7d98b', strawDk: '#d9a94e', band: '#ee3f45', denim: '#3f83ee', denimDk: '#2c5fc0', stitch: '#a9d2ff', shirt: '#ffbe2b', shirtDk: '#f0a51f', skin: '#f6bd8a', nose: '#f58d72', hair: '#a85a28', hairDk: '#84401a', boot: '#23866a', sole: '#175243', cuff: '#ffe9c4', apple: '#f0323c', leaf: '#5cc23c', stem: '#6b3f22', wick: '#dca05a', wickDk: '#a56a34', brass: '#ffd257', ink: '#15152a' };
const UP = 0.13; // how much longer her legs are than the torso drawing below assumes
const D = { hip: 0.72 + UP, neck: 1.28 + UP, shX: 0.18, shY: 1.165 + UP, upper: 0.265, fore: 0.25, hipX: 0.14, thigh: 0.32, ankle: 0.16, armOut: 0.2, lean: -0.03 };
const HY = 0.325, HR = [0.272, 0.33, 0.262], HK = 1.1, HS = 1.14; // HK, HS: how much bigger the hair and hat are than drawn // head centre above the head joint, head radii

// ---------- pictures
const EYE = { open: 0, shut: 1, happy: 2, wide: 3, left: 4, right: 5, up: 6, down: 7 }, MOUTH = { smile: 0, open: 1, small: 2, big: 3, ooh: 4 };
const FW = 0.485, FH = 0.572, faceCache = new Map();
function face(e, m) {
  const key = e * 10 + m; if (faceCache.has(key)) return faceCache.get(key);
  const t = K.sticker(160, (g) => { // 1 unit = 0.26 m, x to 0.846
    const X = FW / FH; g.beginPath(); g.rect(-X, -1, 2 * X, 2); g.clip();
    for (const s of [-1, 1]) { // cheeks and freckles
      K.oval(g, s * 0.6, -0.2, 0.19, 0.135, '#f9907a'); for (const [x, y] of [[0.5, -0.16], [0.62, -0.24], [0.7, -0.13]]) K.oval(g, s * x, y, 0.024, 0.022, '#c9603c');
      g.save(); g.translate(s * 0.345, 0.2); const w = 0.185, h = 0.275;
      if (e === EYE.shut) K.line(g, [[-w, 0.02], [0, -0.13, w, 0.02]], C.ink, 0.06);
      else if (e === EYE.happy) K.line(g, [[-w, -0.07], [0, 0.23, w, -0.07]], C.ink, 0.07);
      else {
        const wide = e === EYE.wide, lx = e === EYE.left ? -0.06 : e === EYE.right ? 0.06 : -s * 0.018, ly = e === EYE.up ? 0.085 : e === EYE.down ? -0.06 : -0.005, W = wide ? w * 1.08 : w, H = wide ? h * 1.1 : h, k = wide ? 0.72 : 1;
        g.save(); g.beginPath(); g.ellipse(0, 0, W, H, 0, 0, TAU); g.clip(); K.oval(g, 0, 0, W, H, '#fff'); K.oval(g, lx, ly, 0.112 * k, 0.172 * k, C.ink); K.oval(g, lx + 0.035 * k, ly + 0.07 * k, 0.042 * k, 0.05 * k, '#fff');
        if (!wide) { K.oval(g, s * 0.02, -0.42, 0.36, 0.24, C.skin); } g.restore(); // the cheeks push up under her eyes
        K.line(g, [[-s * W * 0.72, H * 0.74], [s * W * 0.15, H * 1.22, s * W * 0.98, H * 0.34], [s * W * 1.32, H * 0.42]], C.ink, 0.05); // upper lash
      }
      g.restore();
    }
    g.save(); g.translate(0, -0.47); const dark = '#6b1a26';
    if (m === MOUTH.smile) { K.line(g, [[-0.27, 0.06], [0.02, -0.19, 0.3, 0.09]], '#8a2f2a', 0.05); K.line(g, [[0.27, 0.13], [0.33, 0.1, 0.34, 0.04]], '#8a2f2a', 0.04); }
    else if (m === MOUTH.small) K.oval(g, 0.01, -0.02, 0.13, 0.055, dark);
    else if (m === MOUTH.ooh) K.oval(g, 0, -0.04, 0.09, 0.12, dark);
    else { const b = m === MOUTH.big ? -0.42 : -0.24, w = m === MOUTH.big ? 0.3 : 0.24; const path = () => K.poly(g, [[-w, 0.06], [0, -0.03, w, 0.06], [w * 0.85, b, 0, b], [-w * 0.85, b, -w, 0.06]], null); path(); g.fillStyle = dark; g.fill(); g.save(); path(); g.clip(); K.oval(g, 0, b * 0.98, w * 0.62, 0.1, '#ff7f74'); K.poly(g, [[-w * 0.8, 0.12], [w * 0.8, 0.12], [w * 0.7, -0.05], [0, -0.115, -w * 0.7, -0.05]], '#fffaf0'); K.line(g, [[0.012, 0.06], [0.012, -0.075]], dark, 0.028); g.restore(); }
    g.restore();
  }, FW / FH);
  faceCache.set(key, t); return t;
}
let shared; const tex = () => (shared ??= {
  straw: K.paint(128, 128, (g, w, h) => { // rows of plaited straw, sewn in rings
    g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); const n = 8; for (let j = 0; j < n; j++) { const y = j * h / n; g.fillStyle = 'rgba(196,128,40,0.34)'; g.fillRect(0, y, w, 2.5); g.strokeStyle = 'rgba(206,140,52,0.2)'; g.lineWidth = 2; for (let i = 0; i < 8; i++) { g.beginPath(); g.moveTo(i * w / 8 + (j % 2) * w / 16, y + 3); g.lineTo((i + 0.5) * w / 8 + (j % 2) * w / 16, y + h / n); g.stroke(); } }
  }, { wrap: true }),
  wicker: K.paint(128, 64, (g, w, h) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); const nx = 16, ny = 5, a = w / nx, b = h / ny; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const q = g.createLinearGradient(i * a, 0, (i + 1) * a, 0), up = (i + j) % 2; q.addColorStop(0, up ? '#a8733a' : '#c99a5c'); q.addColorStop(0.5, up ? '#ffffff' : '#c08a4c'); q.addColorStop(1, up ? '#a8733a' : '#c99a5c'); g.fillStyle = q; g.fillRect(i * a, j * b, a + 0.5, b + 0.5); g.fillStyle = 'rgba(110,62,22,0.4)'; g.fillRect(i * a, j * b, a, 1.4); } }, { wrap: true }),
  denim: K.paint(256, 256, (g, w, h) => { // front in the middle; v runs from the crotch (0) to the bib top (1)
    g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); const X = (m) => w * (0.5 + m / 1.36), Yy = (y) => h * (1 - (y - 0.58) / 0.52), dash = (p, c = 'rgba(214,236,255,0.95)', lw = 2.6) => { g.strokeStyle = c; g.lineWidth = lw; g.setLineDash([7, 5]); g.beginPath(); p.forEach((q, i) => (i ? g.lineTo : g.moveTo).call(g, X(q[0]), Yy(q[1]))); g.stroke(); g.setLineDash([]); };
    g.fillStyle = 'rgba(30,60,150,0.42)'; for (const x of [0, 1]) g.fillRect(w * x - 1.5, 0, 3, h);
    g.fillStyle = 'rgba(28,62,160,0.5)'; g.fillRect(0, Yy(0.872), w, 3.5); g.fillRect(0, Yy(0.832), w, 3.5); // waist seam
    g.fillStyle = 'rgba(36,76,176,0.5)'; g.beginPath(); g.moveTo(X(-0.078), Yy(1.025)); g.lineTo(X(0.078), Yy(1.025)); g.lineTo(X(0.072), Yy(0.915)); g.quadraticCurveTo(X(0), Yy(0.88), X(-0.072), Yy(0.915)); g.closePath(); g.fill();
    dash([[-0.07, 1.012], [0.07, 1.012]]); dash([[-0.066, 1.0], [-0.06, 0.925], [0, 0.905], [0.06, 0.925], [0.066, 1.0]]);
    for (const s of [-1, 1]) { g.strokeStyle = 'rgba(28,62,160,0.6)'; g.lineWidth = 3; g.beginPath(); g.moveTo(X(s * 0.1), Yy(0.825)); g.quadraticCurveTo(X(s * 0.12), Yy(0.75), X(s * 0.25), Yy(0.745)); g.stroke(); dash([[s * 0.085, 0.82], [s * 0.105, 0.755], [s * 0.16, 0.728], [s * 0.24, 0.725]], 'rgba(214,236,255,0.8)', 2); 
      const bx = s * 0.55; g.fillStyle = 'rgba(36,76,176,0.45)'; g.beginPath(); g.moveTo(X(bx - 0.065), Yy(0.8)); g.lineTo(X(bx + 0.065), Yy(0.8)); g.lineTo(X(bx + 0.065), Yy(0.7)); g.lineTo(X(bx), Yy(0.675)); g.lineTo(X(bx - 0.065), Yy(0.7)); g.closePath(); g.fill(); dash([[bx - 0.052, 0.788], [bx + 0.052, 0.788]], 'rgba(214,236,255,0.8)', 2); }
  }),
});

// ---------- one skin for everything, grouped by material: few draws, no seams
function skinner(M) {
  const names = Object.keys(M.J).filter((n) => M.J[n].isBone), bags = {}; M.root.updateMatrixWorld(true);
  // at: joint whose space the shape is drawn in (null: the whole model's). w(x, y, z): optional [[joint, weight], ...] in that same space
  const put = (key, geo, color, at, o, w) => {
    if (o) place(geo, o); if (color) tint(geo, () => color); else if (!geo.attributes.color) tint(geo, () => 1);
    const p = geo.attributes.position, si = new Uint16Array(p.count * 4), sw = new Float32Array(p.count * 4);
    for (let i = 0; i < p.count; i++) (w ? w(p.getX(i), p.getY(i), p.getZ(i)) : [[at, 1]]).forEach(([n, q], c) => { si[i * 4 + c] = names.indexOf(n); sw[i * 4 + c] = q; });
    if (at === 'hat') geo.scale(HS, HS, HS);
    if (at) geo.applyMatrix4(M.J[at].matrixWorld); else geo.translate(0, UP, 0);
    geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); (bags[key] ??= []).push(geo);
  };
  return { put, done(mats) { for (const k in bags) { const m = M.skin(merge(bags[k]), mats[k], names, { receive: k !== 'skin' });
    m.updateWorldMatrix = function (up, down) { THREE.Object3D.prototype.updateWorldMatrix.call(this, up, down); this.bindMatrixInverse.copy(this.matrixWorld).invert(); }; } } };
}
// torso section at height y: [half width, half depth, centre z]
const TORSO = [[0.53, 0.04, 0.06, 0], [0.555, 0.105, 0.105, 0], [0.61, 0.185, 0.165, -0.004], [0.66, 0.222, 0.19, -0.007], [0.72, 0.238, 0.205, -0.01], [0.8, 0.222, 0.192, -0.004], [0.88, 0.19, 0.166, 0.002], [0.98, 0.172, 0.148, 0.004], [1.08, 0.176, 0.142, 0], [1.16, 0.166, 0.13, -0.004], [1.22, 0.122, 0.104, -0.004], [1.27, 0.08, 0.08, 0], [1.33, 0.07, 0.07, 0]];
function torso(y) { let i = 0; while (i < TORSO.length - 2 && y > TORSO[i + 1][0]) i++; const a = TORSO[Math.max(0, i - 1)], b = TORSO[i], c = TORSO[i + 1], d = TORSO[Math.min(TORSO.length - 1, i + 2)], t = clamp((y - b[0]) / (c[0] - b[0]), 0, 1); return [1, 2, 3].map((k) => K.cr(a[k], b[k], c[k], d[k], t)); }
const onTorso = (a, y, out = 0) => { const [rx, rz, cz] = torso(y); return V3(Math.sin(a) * (rx + out), y, cz + Math.cos(a) * (rz + out)); }; // a = 0 is the front

function build() {
  const M = new K.Model('farmer_tilly'), T = tex(); folkRig(M, D);
  M.joint('hat', 'head', [0, HY + 0.16, -0.035], [-0.21, 0, 0.05]); M.joint('crown', 'hat', [0, 0.02, 0]); M.joint('brimL', 'hat', [-0.24, 0, 0]); M.joint('brimR', 'hat', [0.24, 0, 0]); M.joint('brimB', 'hat', [0, 0, -0.24]); M.joint('brimF', 'hat', [0, 0, 0.24]);
  M.joint('browL', 'head', [-0.1, HY + 0.155, 0.235]); M.joint('browR', 'head', [0.1, HY + 0.155, 0.235]);
  M.joint('plait1', 'head', [0.255, HY - 0.08, 0.05]); M.joint('plait2', 'plait1', [-0.025, -0.21, 0.105]); M.joint('plait3', 'plait2', [-0.025, -0.17, 0.035]);
  M.joint('basket', 'foreL', [0, -0.125, 0]); M.joint('fruit', 'basket', [0, -0.24, 0]); M.joint('apple', null, [0, 0.2, 0]);
  const S = skinner(M), P = S.put;

  // ---- shirt and neck
  P('cloth', K.shadeBelow(loft(TORSO.slice(6, 11).concat([[1.255, 0.095, 0.09, 0]]), { seg: 16, rings: 5, capA: false, capB: false }), 1.0, 1.12, 0.86), C.shirt, null, null, () => [['spine', 1]]);
  P('skin', loft([[1.2, 0.072, 0.072], [1.27, 0.066, 0.066], [1.36, 0.074, 0.07]], { seg: 10, rings: 2, capA: false, capB: false }), '#e9a877', null, null, (x, y) => { const k = sstep(1.24, 1.34, y); return [['spine', 1 - k], ['head', k]]; });
  // ---- dungarees: one shell, bib high in front, scooped under the arms
  const top = (a) => { const c = Math.cos(a), f = sstep(0.62, 0.9, c), b = sstep(0.35, 0.95, -c); return 0.9 + f * 0.165 + b * 0.11; };
  const N = 8, dun = skinGrid(26, N + 2, (u, v) => {
    const a = (u - 0.5) * TAU, j = Math.round(v * (N + 2)), k = Math.min(1, j / N), y = mix(0.533, top(a), Math.pow(k, 1.25)), q = onTorso(a, y, j === N + 1 ? 0.012 : j > N ? -0.006 : 0.014 + 0.004 * (j === N ? 1 : 0)); if (j > N) q.y += j === N + 1 ? 0.007 : 0; return q;
  }, { capA: true });
  { const p = dun.attributes.position, uv = dun.attributes.uv; for (let i = 0; i < p.count; i++) uv.setY(i, clamp((p.getY(i) - 0.58) / 0.52, 0.002, 0.998)); }
  P('denim', K.shadeBelow(dun, 0.53, 0.68, 0.76), C.denim, null, null, (x, y) => { const k = sstep(0.74, 0.9, y); return [['hips', 1 - k], ['spine', k]]; });
  // straps cross over her back
  for (const s of [-1, 1]) {
    const pt = (x, y, out) => { const [rx, rz, cz] = torso(y), z = Math.sqrt(Math.max(0, 1 - (x / (rx + out)) ** 2)) * (rz + out); return [x, y, cz, z]; }, F = (x, y) => { const q = pt(x, y, 0.016); return V3(q[0], q[1], q[2] + q[3]); }, B = (x, y) => { const q = pt(x, y, 0.016); return V3(q[0], q[1], q[2] - q[3]); };
    const pts = [F(s * 0.085, 1.045), F(s * 0.098, 1.12), F(s * 0.1, 1.17), V3(s * 0.1, 1.218, 0.0), B(s * 0.09, 1.17), B(s * 0.05, 1.11), B(-s * 0.02, 1.04), B(-s * 0.075, 0.965)];
    const c = new THREE.CatmullRomCurve3(pts, false, 'centripetal'), n = 11; // a flat ribbon that always lies on the body
    const g = skinGrid(4, n, (u, v) => { const q = c.getPoint(v), t = c.getTangent(v), out = V3(q.x * 0.35, (q.y - 1.1) * 2.6, q.z * 1.4).normalize(), sd = t.clone().cross(out).normalize(), nn = sd.clone().cross(t).normalize(), a = u * TAU + TAU / 8; return q.addScaledVector(sd, Math.cos(a) * 0.04).addScaledVector(nn, Math.sin(a) * 0.014); }, { capA: true, capB: true });
    P('cloth', g, C.denim, null, null, () => [['spine', 1]]);
    const b = F(s * 0.086, 1.052); P('metal', lathe([[0.026, 0], [0.027, 0.01], [0.018, 0.018], [0, 0.02]], { seg: 8, smoothing: 1 }), C.brass, null, { p: [b.x, b.y, b.z + 0.006], r: [Math.PI / 2 - 0.05, 0, 0] }, () => [['spine', 1]]);
  }
  // ---- neckerchief: a rolled collar, a pointed drape in front, a knot behind
  const drape = skinGrid(20, 5, (u, v) => { const a = (u - 0.5) * TAU, c = Math.cos(a), low = 1.195 - 0.095 * Math.pow(Math.max(0, c), 3) - 0.012 * Math.max(0, -c), j = Math.round(v * 5); const y = mix(1.262, low, clamp(j / 4, 0, 1)); return onTorso(a, y, j === 5 ? 0.004 : 0.02 + 0.014 * Math.sin(j / 4 * Math.PI) + 0.005 * Math.cos(a * 6)); });
  P('cloth', K.shadeBelow(drape, 1.1, 1.24, 0.88), C.band, null, null, () => [['spine', 1]]);
  P('cloth', ring(1.262, 0.098, 0.098, 0.034, 0.03, { seg: 5, rings: 14, wob: 0.004 }), C.band, null, null, () => [['spine', 1]]);
  P('cloth', ball(0.034, 0.03, 0.028, 6), C.band, null, { p: [0, 1.25, -0.138] }, () => [['spine', 1]]);
  for (const s of [-1, 1]) P('cloth', tube([V3(0, 1.25, -0.14), V3(s * 0.045, 1.215, -0.168), V3(s * 0.075, 1.15, -0.172)], (v) => 0.012 + 0.026 * v, 0.009, { seg: 4, rings: 3, up: V3(0, 0, 1) }), C.band, null, null, () => [['spine', 1]]);

  const knee = D.hip - D.thigh - UP, legW = (k) => (X, y) => { const q = sstep(knee + 0.08, knee - 0.08, y); return [['leg' + k, 1 - q], ['shin' + k, q]]; };
  const trouser = (s) => loft([[0.29, 0.08, 0.085], [0.335, 0.118, 0.124], [0.4, 0.128, 0.134], [0.52, 0.108, 0.115], [0.66, 0.108, 0.118], [0.78, 0.11, 0.128], [0.87, 0.085, 0.11]].map((q) => [q[0] - UP, q[1], q[2]]), { seg: 12, rings: 6, capA: false, capB: false, f: (u, v) => 1 + 0.035 * Math.cos(u * TAU * 5 + s) * sstep(0.35, 0.08, v) });
  M.each((s, k) => {
    // ---- baggy legs gathered into the boots
    const x = s * D.hipX;
    P('cloth', K.shadeBelow(trouser(s), 0.28 - UP, 0.42 - UP, 0.72), C.denim, null, { p: [x, 0, 0] }, legW(k));
    // ---- wellies: huge round toes, flared shaft with a turned-down top
    const a = D.ankle, w = 0.136, bw = (X, y) => { const q = sstep(-0.02, 0.09, y); return [['foot' + k, 1 - q], ['shin' + k, q]]; };
    P('gloss', K.shadeBelow(loft([[-a * 0.84, w, 0.21, 0.07, 2.3], [-a * 0.45, w * 1.08, 0.228, 0.076, 2.2], [-a * 0.02, w * 1.0, 0.195, 0.056, 2.1], [a * 0.36, w * 0.8, 0.128, 0.012], [a * 0.72, w * 0.74, 0.104, -0.004], [a * 1.3, w * 0.88, 0.12, 0]], { seg: 13, rings: 5, capA: false, capB: false }), -a, -a * 0.2, 0.8), C.boot, 'foot' + k, null, bw);
    P('gloss', loft([[a * 0.96, w * 0.82, 0.112, 0], [a * 0.93, w * 0.99, 0.134, 0], [a * 1.3, w * 1.06, 0.143, 0], [a * 1.36, w * 0.93, 0.126, 0], [a * 1.15, w * 0.8, 0.1, 0]], { seg: 14, rings: 4, capA: false, capB: false }), C.cuff, 'foot' + k, null, bw);
    P('cloth', loft([[-a, w * 0.98, 0.206, 0.072, 2.3], [-a * 0.96, w * 1.1, 0.228, 0.072, 2.3], [-a * 0.77, w * 1.1, 0.228, 0.072, 2.3], [-a * 0.73, w * 1.0, 0.21, 0.07, 2.3]], { seg: 14, rings: 3, capB: false }), C.sole, 'foot' + k);
    // ---- sleeves pushed up to the elbow, long bare forearms
    const aw = (X, y) => { const q = sstep(-D.upper + 0.05, -D.upper - 0.05, y); return [['arm' + k, 1 - q], ['fore' + k, q]]; };
    P('cloth', K.shadeBelow(loft([[-0.275, 0.066, 0.068], [-0.235, 0.084, 0.086], [-0.16, 0.08, 0.082], [-0.06, 0.068, 0.076], [0.015, 0.06, 0.075], [0.05, 0.035, 0.05], [0.06, 0.008, 0.01]], { seg: 10, rings: 6, capA: false }), -0.28, -0.18, 0.84), C.shirt, 'arm' + k, null, aw);
    P('cloth', ring(-0.262, 0.063, 0.065, 0.021, 0.027, { seg: 5, rings: 11 }), '#ffdc6b', 'arm' + k, null, aw);
    P('skin', loft([[-D.upper - D.fore - 0.02, 0.04, 0.042], [-D.upper - D.fore * 0.7, 0.045, 0.047], [-D.upper - 0.05, 0.053, 0.055], [-D.upper + 0.02, 0.05, 0.052]], { seg: 8, rings: 3, capA: false, capB: false }), C.skin, 'arm' + k, null, aw);
    P('skin', loft([[-0.168, 0.012, 0.018, 0.004], [-0.158, 0.034, 0.05, 0.004], [-0.115, 0.052, 0.072, 0.004], [-0.06, 0.054, 0.07], [-0.02, 0.042, 0.048], [0.02, 0.04, 0.042]], { seg: 9, rings: 5, capB: false }), C.skin, 'hand' + k);
    P('skin', tube([V3(0, -0.035, 0.035), V3(-s * 0.018, -0.06, 0.08), V3(-s * 0.024, -0.098, 0.094)], (v) => 0.026 * Math.sqrt(1 - Math.pow(v, 5) * 0.92), (v) => 0.026 * Math.sqrt(1 - Math.pow(v, 5) * 0.92), { seg: 6, rings: 4, up: V3(1, 0, 0) }), C.skin, 'hand' + k);
  });
  { // a patch sewn on one knee, following the trouser leg
    const leg = trouser(1); for (const [w, l, c] of [[0.122, 0.006, '#d99518'], [0.102, 0.0085, C.shirt]]) P('cloth', K.decal(leg, { from: [0, 0.4, 1], w, h: w, roll: 0.16, nx: 3, ny: 3, lift: l }), c, null, { p: [D.hipX, 0, 0] }, legW('R'));
  }

  // ---- head: a long egg with a friendly chin
  const head = K.headGeo({ r: HR, ws: 20, hs: 14, jaw: 0.02, jawP: 3, cheek: 0.1, chin: 0.1, chinY: 0.03, soft: 0.65 });
  P('skin', head.clone(), C.skin, 'head', { p: [0, HY, 0] });
  P('skin', tube([V3(0, HY + 0.01, 0.215), V3(0, HY - 0.03, 0.28), V3(0, HY - 0.026, 0.34), V3(0, HY + 0.012, 0.385)], (v) => (0.03 + 0.028 * sstep(0.2, 0.75, v)) * Math.sqrt(Math.max(0.02, 1 - Math.pow(v, 7))), (v) => (0.032 + 0.024 * sstep(0.2, 0.75, v)) * Math.sqrt(Math.max(0.02, 1 - Math.pow(v, 7))), { seg: 9, rings: 7 }), C.nose, 'head');
  for (const s of [-1, 1]) { P('skin', ball(0.034, 0.062, 0.046, 7), '#f0ad78', 'head', { p: [s * 0.284, HY - 0.02, -0.005], r: [0, 0, -s * 0.15] });
    P('skin', tube([V3(-s * 0.045, -0.006, 0.006), V3(0, 0.014, 0.012), V3(s * 0.052, -0.012, -0.018)], (v) => 0.008 + 0.006 * Math.sin(v * Math.PI), (v) => 0.013 * Math.sqrt(Math.max(0.05, 1 - Math.pow(Math.abs(v * 2 - 0.8) / 1.25, 3))), { seg: 5, rings: 4 }), C.hairDk, 'brow' + (s < 0 ? 'L' : 'R')); }
  M.faceMesh = M.add(K.decal(head, { from: [0, 0, 1], w: FW, h: FH, nx: 9, ny: 11, lift: 0.006 }), K.stickerMat(face(0, 0), { finish: 'skin', unique: true }), 'head', { p: [0, HY, 0], name: 'face', receive: false });
  // hair: a soft back, a swept fringe, the plait
  P('skin', loft([[-0.25, 0.09, 0.06, -0.1], [-0.2, 0.17, 0.11, -0.1], [-0.08, 0.243, 0.185, -0.075], [0.06, 0.262, 0.215, -0.055], [0.17, 0.238, 0.225, -0.018], [0.25, 0.168, 0.16, -0.01], [0.3, 0.07, 0.07, -0.01], [0.308, 0.005, 0.005, -0.01]], { seg: 14, rings: 7, capB: false }), C.hair, 'head', { p: [0, HY, 0], s: HK });
  const lk = (w, th, ...q) => P('skin', K.lock(q.map((c) => V3(...c)), w, th, { seg: 5, rings: 5, pow: 0.6 }), C.hair, 'head', { p: [0, HY, 0], s: HK });
  lk(0.075, 0.035, [0.1, 0.21, 0.15], [-0.03, 0.2, 0.2], [-0.17, 0.12, 0.18]); lk(0.06, 0.03, [0.06, 0.21, 0.155], [0.15, 0.17, 0.165], [0.215, 0.07, 0.125]); lk(0.045, 0.024, [-0.215, 0.17, 0.07], [-0.243, 0.06, 0.08], [-0.235, -0.05, 0.1]);
  { const pts = [V3(0.24, 0.03, -0.05), V3(0.262, -0.1, 0.05), V3(0.232, -0.24, 0.15), V3(0.205, -0.39, 0.185), V3(0.185, -0.55, 0.2)].map((v) => v.add(V3(0, HY, 0))), c = new THREE.CatmullRomCurve3(pts, false, 'centripetal'), n = 18, L = 4.5;
    const wt = (x, y) => { const h = y - HY, a = sstep(-0.02, -0.12, h), b = sstep(-0.24, -0.34, h), d = sstep(-0.42, -0.51, h); return [['head', 1 - a], ['plait1', a * (1 - b)], ['plait2', b * (1 - d)], ['plait3', b * d]]; };
    const g = skinGrid(8, n, (u, v) => { const p = c.getPoint(v), t = c.getTangent(v), out = V3(0.35, 0, 1).normalize(), sd = t.clone().cross(out).normalize(), nn = sd.clone().cross(t).normalize(), a = u * TAU, side = Math.cos(a), ph = v * L * TAU, f = 1 + 0.2 * Math.cos(ph + (side > 0 ? 0 : Math.PI)) * Math.min(1, Math.abs(side) * 1.6), w = mix(0.074, 0.046, v) * f; return p.addScaledVector(sd, side * w).addScaledVector(nn, Math.sin(a) * w * 0.86); }, { capA: true, capB: true });
    { const col = []; for (let j = 0; j <= n; j++) for (let i = 0; i <= 8; i++) { const v = j / n, side = Math.cos((i % 8) / 8 * TAU); col.push(mix(0.62, 1.06, sstep(-0.9, 0.5, Math.cos(v * L * TAU + (side > 0 ? 0 : Math.PI))) * Math.min(1, Math.abs(side) * 1.6 + 0.3))); } let i = 0; tint(g, () => col[i++] ?? 0.9); }
    P('skin', g, C.hair, 'head', null, wt);
    const e = pts[4]; P('cloth', ring(0, 0.036, 0.036, 0.02, 0.024, { seg: 5, rings: 9 }), C.band, 'head', { p: [e.x, e.y + 0.004, e.z] }, () => [['plait3', 1]]);
    P('skin', loft([[-0.13, 0.004, 0.004, 0.014], [-0.09, 0.034, 0.028, 0.006], [-0.04, 0.052, 0.045], [0, 0.03, 0.03]], { seg: 8, rings: 4, capB: false }), C.hair, 'head', { p: [e.x, e.y - 0.006, e.z] }, () => [['plait3', 1]]); }

  // ---- the hat: a wide, tired brim that lifts in front and flops at the sides, and a soft dented crown
  const R = (a) => 0.455 + 0.1 * Math.sin(a) ** 2 - 0.045 * Math.cos(a) + 0.012 * Math.cos(a * 3 + 1), droop = (a, q) => q * q * (-0.15 * Math.sin(a) ** 2 + 0.035 * Math.cos(a) + 0.02 * Math.sin(a * 3 + 0.6)) + 0.02 * q;
  const rows = [['b', 0, -0.012], ['b', 0.5, -0.012], ['b', 0.95, -0.013], ['b', 1, 0], ['b', 0.95, 0.013], ['b', 0.5, 0.012], ['b', 0.04, 0.014], ['c', 0.05, 0.244, 0.01], ['c', 0.1, 0.243, 0.01], ['c', 0.17, 0.222, 0.02], ['c', 0.225, 0.18, 0.03], ['c', 0.245, 0.12, 0.028], ['c', 0.232, 0.002, 0]];
  const RI = (a) => 0.243 + 0.004 * Math.cos(2 * a), hatG = skinGrid(28, rows.length - 1, (u, v) => {
    const a = (u - 0.5) * TAU, q = rows[Math.round(v * (rows.length - 1))], s = Math.sin(a), c = Math.cos(a);
    if (q[0] === 'b') { const r = mix(RI(a), R(a), q[1]); return V3(s * r, droop(a, q[1]) + q[2], c * r); }
    const dent = q[2] < 0.2 ? 0.035 * Math.exp(-((s * q[2]) ** 2) / 0.0016) * sstep(0.2, 0.1, q[2]) : 0; return V3(s * q[2] + q[3] * 0.7, q[1] - dent + 0.012 * Math.cos(a * 2) * (q[1] > 0.15 ? 1 : 0), c * q[2] * 1.02 - q[3]);
  });
  { const uv = hatG.attributes.uv, m = rows.map((q, i) => (i < 3 ? 1.02 - q[1] * 0.98 + 1 : q[0] === 'b' ? (1 - q[1]) * 1 : 1 + (i - 6) / 6 * 1.25)); for (let i = 0; i < uv.count; i++) { const j = Math.min(rows.length - 1, Math.floor(i / 29)); uv.setXY(i, uv.getX(i) * 6, m[j]); } }
  tint(hatG, (x, y, z, nx, ny) => { const r = Math.hypot(x, z); return ny < -0.2 && r > 0.24 ? [1.3, 1.12, 0.88] : r > 0.24 && y < 0.03 ? [1, 1, 1].map((q, i) => q * mix([0.9, 0.8, 0.66][i], 1, sstep(0.245, 0.34, r))) : [1, 1, 1]; });
  const hw = (x, y, z) => { const r = Math.hypot(x, z), k = sstep(0.25, 0.42, r); if (y > 0.03 && r < 0.26) { const c = sstep(0.03, 0.1, y); return [['hat', 1 - c], ['crown', c]]; } if (k === 0) return [['hat', 1]]; const sx = (x / r) ** 2, sz = 1 - sx; return [['hat', 1 - k], [x < 0 ? 'brimL' : 'brimR', k * sx], [z < 0 ? 'brimB' : 'brimF', k * sz]]; };
  P('straw', hatG, C.straw, 'hat', null, hw);
  P('cloth', loft([[0.012, 0.243, 0.247, 0], [0.018, 0.259, 0.263, 0], [0.05, 0.261, 0.265, -0.002], [0.08, 0.259, 0.263, -0.006], [0.086, 0.24, 0.245, -0.006]].map((q) => [...q, 2, q[0] * 0.08]), { seg: 24, rings: 4, capA: false, capB: false }), C.band, 'hat', null, (x, y) => { const c = sstep(0.03, 0.1, y); return [['hat', 1 - c], ['crown', c]]; });
  { // apple blossom tucked into the band
    const at = (g, o) => { place(g, o); return place(g, { r: [0, 0.62, 0], p: [Math.sin(0.62) * 0.262, 0.062, Math.cos(0.62) * 0.262] }); }, hb = () => [['hat', 0.6], ['crown', 0.4]];
    for (const [r, l] of [[-0.95, 1], [0.75, 0.85]]) P('cloth', at(K.lock([V3(0, 0, 0.0), V3(0, 0.055 * l, 0.022), V3(0, 0.115 * l, 0.012)], 0.05, 0.012, { seg: 5, rings: 4, c: V3(0, 0.05, -1) }), { r: [0, 0, r] }), C.leaf, 'hat', null, hb);
    for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + 0.2; P('cloth', at(tint(ball(0.032, 0.039, 0.012, 6), (x, y) => (y < -0.012 ? '#ff9db4' : '#fff4f2')), { p: [Math.sin(a) * 0.04, Math.cos(a) * 0.04, 0.024], r: [0.25 * Math.cos(a), -0.25 * Math.sin(a), -a] }), null, 'hat', null, hb); }
    P('cloth', at(ball(0.02, 0.02, 0.014, 6), { p: [0, 0, 0.034] }), C.brass, 'hat', null, hb);
  }

  // ---- basket, hanging from her forearm (the joint is on top of the handle)
  const oval = (l, o) => loft(l.map((q) => [q[0], q[1] * 0.78, q[1]]), o);
  const bk = oval([[-0.42, 0.13], [-0.405, 0.155], [-0.34, 0.182], [-0.27, 0.2], [-0.255, 0.203]], { seg: 18, rings: 4, capB: false }); { const uv = bk.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 2); }
  P('wicker', K.shadeBelow(bk, -0.43, -0.32, 0.8), '#eab169', 'basket');
  P('cloth', oval([[-0.3, 0.17], [-0.3, 0.1]], { seg: 16, rings: 1, capA: false }), C.wickDk, 'basket');
  P('cloth', skinGrid(20, 4, (u, v) => { const a = u * TAU, b = v * TAU, w = 1 + 0.12 * Math.cos(a * 10); return V3(Math.sin(a) * (0.158 + Math.cos(b) * 0.022 * w), -0.25 + Math.sin(b) * 0.021 * w, Math.cos(a) * (0.202 + Math.cos(b) * 0.022 * w)); }), C.wick, 'basket');
  P('cloth', tube([V3(0, -0.27, -0.2), V3(0, -0.14, -0.19), V3(0, -0.02, -0.12), V3(0, 0.068, 0), V3(0, -0.02, 0.12), V3(0, -0.14, 0.19), V3(0, -0.27, 0.2)], 0.012, 0.022, { seg: 5, rings: 11, up: V3(1, 0, 0) }), C.wick, 'basket');
  const apple = (o, j, col = C.apple) => { const g = lathe([[0, -0.066], [0.036, -0.066], [0.066, -0.03], [0.074, 0.018], [0.044, 0.058], [0, 0.036]], { seg: 9, smoothing: 1 }); tint(g, (x, y) => (y < 0.045 && y > 0.03 ? '#ffc24d' : col)); P('gloss', place(g, o), null, j); P('cloth', place(tube([V3(0, 0.038, 0), V3(0.004, 0.065, 0), V3(0.014, 0.088, 0.004)], 0.007, 0.007, { seg: 3, rings: 2, up: V3(0, 0, 1) }), o), C.stem, j); P('cloth', place(K.lock([V3(0.004, 0.066, 0), V3(-0.022, 0.085, 0.006), V3(-0.055, 0.08, 0.01)], 0.018, 0.007, { seg: 4, rings: 3, c: V3(0, -1, 0) }), o), C.leaf, j); };
  apple({ p: [0, 0.012, 0.115], r: [0.3, 0, 0.1] }, 'fruit'); apple({ p: [0.072, 0.0, -0.01], r: [0, 1, -0.35] }, 'fruit', '#e52a3a'); apple({ p: [-0.07, 0.004, 0.02], r: [0.1, 2, 0.35] }, 'fruit'); apple({ p: [0.004, 0.0, -0.125], r: [-0.35, 0.6, 0] }, 'fruit', '#f4513f'); apple({ p: [-0.006, 0.062, -0.012], r: [0.2, 0.4, 0.12] }, 'fruit');
  apple({}, 'apple');

  S.done({ cloth: K.mat('#ffffff', { finish: 'cloth' }), skin: K.mat('#ffffff', { finish: 'skin' }), denim: K.mat('#ffffff', { finish: 'cloth', map: T.denim }), straw: K.mat('#ffffff', { finish: 'matte', map: T.straw }), wicker: K.mat('#ffffff', { finish: 'matte', map: T.wicker }), gloss: K.mat('#ffffff', { finish: 'satin' }), metal: K.mat('#ffffff', { finish: 'metal', env: 0.4 }) });
  return M.bake();
}
// ---------- movement
const mA = new THREE.Matrix4(), mB = new THREE.Matrix4(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), eu = new THREE.Euler();
const bump = (a, b, c, d, x) => sstep(a, b, x) * (1 - sstep(c, d, x)); // up between a and b, down between c and d
// a joint's placement inside the model (hop and turn of the whole model left out)
const spot = (M, n, out = new THREE.Matrix4()) => { out.identity(); for (let o = M.J[n]; o && o !== M.root; o = o.parent) { o.updateMatrix(); out.premultiply(o.matrix); } return out; };
const turnOf = (M, o, q) => { q.identity(); for (; o && o !== M.root; o = o.parent) q.premultiply(o.quaternion); return q; };
// bend a two-part limb so its end reaches `to` (model space), with the elbow or knee pointing toward `pole`
const vS = V3(0, 0, 0), vT = V3(0, 0, 0), vP = V3(0, 0, 0), vD = V3(0, 0, 0), ax = V3(0, 0, 0), ay = V3(0, 0, 0), az = V3(0, 0, 0);
function reach(M, up, low, l1, l2, to, pole, dir) {
  const J = M.J, a = J[up]; spot(M, a.parent.name, mA).invert(); vT.copy(to).applyMatrix4(mA); vP.copy(pole).transformDirection(mA); vS.copy(a.position); vD.copy(vT).sub(vS);
  const d = clamp(vD.length(), Math.abs(l1 - l2) + 0.01, l1 + l2 - 0.002); vD.normalize(); vP.addScaledVector(vD, -vP.dot(vD)).normalize();
  const c = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1), h = Math.sqrt(1 - c * c); ay.copy(vD).multiplyScalar(-c).addScaledVector(vP, -h).normalize(); // up axis runs back along the upper part
  az.copy(vP).multiplyScalar(-dir); az.addScaledVector(ay, -az.dot(ay)).normalize(); ax.crossVectors(ay, az); mB.makeBasis(ax, ay, az); a.quaternion.setFromRotationMatrix(mB);
  J[low].rotation.set(-dir * (Math.PI - Math.acos(clamp((l1 * l1 + l2 * l2 - d * d) / (2 * l1 * l2), -1, 1))), 0, 0);
}
const SOLE = []; for (const z of [-0.14, 0.07, 0.28]) for (const x of [-0.11, 0.11]) SOLE.push(V3(x, -D.ankle, z));
const lowest = (M) => { let y = 9; for (const k of ['L', 'R']) { spot(M, 'foot' + k, mB); for (const q of SOLE) y = Math.min(y, vT.copy(q).applyMatrix4(mB).y); } return y; };
const WAVE = 3.9, GRIP = V3(0.5, -0.095, 0.1), mC = new THREE.Matrix4(), hatP = V3(0, 0, 0), hatQ = new THREE.Quaternion();
const to = V3(0, 0, 0), pole = V3(0, 0, 0), HIPR = V3(0, 0, 0), BR = [0, -0.185, 0.07]; // BR: where a new apple sits in the basket

function body(M, t, anim, u) {
  const J = folkPose(M, t, ['walk', 'talk', 'wave', 'cheer', 'bounced'].includes(anim) ? anim : 'idle'), s = Math.sin, R = (n, x = 0, y = 0, z = 0) => J[n].rotation.set(x, y, z);
  const o = { eye: blink(t) ? EYE.shut : EYE.open, mouth: MOUTH.smile, brow: 0, flap: 0, hatY: 0, hatX: 0, hatZ: 0, plX: 0, plZ: 0, bkX: 0, bkZ: 0, fruit: 0, plant: true, stand: true, hipX: 0, hipY: 0, hipZ: 0, spread: 0, akimbo: 0, apple: 0 };
  const br = s(t * 1.8), carry = (x = -0.1, out = 0.4, tw = -0.3, el = -1.3) => { R('armL', x, tw, -out); R('foreL', el); R('handL', 0.12, 0.2, 0); };
  carry(-0.1 + br * 0.015); J.plait1.rotation.set(0, 0, 0);
  if (anim === 'idle') { // weight on one leg, a hand on her hip; now and then she looks about, sniffs the air and shifts over
    const v = t % 10, sw = Math.cos(t * TAU / 10), side = clamp(sw * 2.2, -1, 1), lk = bump(1, 1.5, 2.6, 3.1, v) - bump(5.6, 6.1, 7.2, 7.7, v), sun = bump(3.6, 4.1, 5.0, 5.5, v);
    o.hipX = side * 0.034; o.hipZ = side * 0.05; o.hipY = -0.012 - 0.02 * (1 - side * side); R('spine', D.lean + br * 0.015 - sun * 0.05, -lk * 0.1, -side * 0.085); R('head', 0.02 - sun * 0.2 + br * 0.015, lk * 0.42 + s(t * 0.63) * 0.06, side * 0.06 + sun * 0.06);
    o.eye = sun > 0.45 ? EYE.happy : o.eye === EYE.shut ? EYE.shut : lk > 0.4 ? EYE.right : lk < -0.4 ? EYE.left : EYE.open; o.akimbo = 1; o.plZ = -side * 0.05 + s(t * 1.8 - 0.8) * 0.04 - lk * 0.12; o.plX = s(t * 1.26) * 0.03; o.bkX = s(t * 1.8 - 0.6) * 0.05; o.bkZ = s(t * 1.26 + 1) * 0.05; o.flap = s(t * 1.8 - 1) * 0.05 + sun * 0.08; o.brow = sun * 0.4;
  } else if (anim === 'talk') { // leans in, chats with an open hand, laughs at the end of the sentence
    const v = t % 6, laugh = bump(4.3, 4.55, 5.5, 5.9, v), say = 1 - laugh, b = s(t * 7.5) * (0.5 + 0.5 * s(t * 1.9)), nod = Math.max(0, s(t * 3.1)) ** 2, ha = s(t * 17) * laugh;
    R('spine', 0.05 - laugh * 0.12 + ha * 0.015, s(t * 1.05) * 0.1, 0.03); R('head', 0.03 + nod * 0.1 * say - laugh * 0.2 + ha * 0.025, s(t * 1.3) * 0.16 * say, b * 0.05 + laugh * 0.08); o.hipY = -0.014 - nod * 0.01 + ha * 0.006; o.hipX = s(t * 1.05) * 0.02;
    const g = s(t * 2.6); R('armR', -0.42 + g * 0.16 * say - b * 0.08, 0.75 + g * 0.12, 0.5 + g * 0.1 + laugh * 0.05); R('foreR', -1.85 - g * 0.3 * say, 0, 0); R('handR', 0.25 + b * 0.3, 0.5 + g * 0.2, 0.1);
    carry(-0.12 - laugh * 0.1); const m = Math.floor(t * 8.5), q = [1, 2, 3, 1, 4, 1, 0, 2, 1, 3, 2, 1, 4][m % 13]; o.mouth = laugh > 0.4 ? MOUTH.big : q; if (laugh > 0.4) o.eye = EYE.happy; o.brow = laugh * 0.5 + Math.max(0, g) * 0.6; o.plZ = s(t * 3.1 - 0.9) * 0.09; o.plX = ha * 0.05 + nod * 0.08; o.bkX = s(t * 3.1 - 0.7) * 0.09 + ha * 0.08; o.bkZ = g * 0.04; o.flap = s(t * 6.2 - 1) * 0.05 + ha * 0.1; o.fruit = Math.max(0, ha) * 0.008;
  } else if (anim === 'wave') { // sweeps the hat off her head and waves it at the end of her long arm, then puts it back
    const v = t % WAVE, off = bump(0.42, 0.8, 2.85, 3.25, v), hold = bump(0.05, 0.38, 3.3, 3.65, v), g = off * s((v - 0.8) * TAU * 1.25), l = off * s((v - 0.8) * TAU * 1.25 - 0.8);
    R('spine', -0.03 + (hold - off) * 0.05, 0.04, -off * 0.1 - g * 0.05); R('head', 0.03 + (hold - off) * 0.1 - off * 0.08, 0.05, off * 0.12 + g * 0.04); o.hipX = -0.035 * off - g * 0.012; o.hipZ = -0.05 * off; o.hipY = -0.014 + Math.abs(l) * 0.008 - (hold - off) * 0.012;
    o.hold = hold; o.off = off; o.swing = 0.74 + g * 0.4; o.lag = l * 0.5; o.eye = off > 0.4 ? EYE.happy : blink(t) ? EYE.shut : EYE.open; o.mouth = hold > 0.5 ? MOUTH.big : MOUTH.smile; o.brow = off * 0.7; o.flap = off * (s((v - 0.8) * TAU * 1.25 - 1.5) * 0.3); o.plZ = l * 0.1; o.bkX = l * 0.1; o.bkZ = l * 0.06;
  } else if (anim === 'toss') { // two throws: one easy, one far too high that she catches in the basket; then she helps herself to it again
    const w1 = bump(0, 0.22, 0.24, 0.42, u), c1 = bump(0.92, 1.04, 1.06, 1.3, u), w2 = bump(1.2, 1.5, 1.52, 1.7, u), up1 = bump(0.36, 0.5, 0.75, 1.0, u), up2 = bump(1.6, 1.85, 2.25, 2.62, u), land = u > 2.7 ? K.jelly(u - 2.7, 3, 5) * sstep(2.7, 2.8, u) * 1.25 : 0, joy = bump(2.72, 2.84, 3.4, 3.6, u), pick = bump(3.35, 3.72, 3.8, 4.2, u), dn = Math.max(0, land), step = bump(1.95, 2.45, 2.8, 3.5, u);
    o.hipY = -0.015 - w1 * 0.035 - c1 * 0.025 - w2 * 0.085 + up2 * 0.01 - dn * 0.07; o.hipX = -step * 0.05 + 0.02 * (1 - step); o.hipZ = -step * 0.05;
    R('spine', D.lean + w1 * 0.05 + w2 * 0.14 - up2 * 0.16 + dn * 0.08 + pick * 0.1, step * 0.12 + pick * 0.14, step * 0.05); R('head', 0.04 - up1 * 0.24 - up2 * 0.42 + w1 * 0.06 + w2 * 0.05 + dn * 0.12 + pick * 0.16, 0.12 - step * 0.32 - pick * 0.26, joy * 0.1 - up2 * 0.05);
    to.set(0.27 + up1 * 0.02 + up2 * 0.05, 0.93 + UP - 0.06 * w1 + 0.075 * up1 - 0.05 * c1 - 0.15 * w2 + 0.19 * up2, 0.255 + 0.03 * w2 - up2 * 0.03); const bk = J.basket; carry(-0.1 - step * 0.22 + dn * 0.2, 0.4 - step * 0.08, -0.3 + step * 0.12, -1.3 - step * 0.05 + dn * 0.22);
    if (pick > 0) { spot(M, 'basket', mB); vT.set(...BR); vT.y += 0.075; vT.z -= 0.0; vT.add(vS.setFromMatrixPosition(mB)); vT.x += 0.06; vT.z -= 0.05; to.lerp(vT, pick); to.y += 0.1 * bump(3.35, 3.55, 3.55, 3.75, u) + 0.12 * bump(3.78, 3.95, 3.95, 4.2, u); }
    pole.set(0.8, -0.6, -0.55); reach(M, 'armR', 'foreR', D.upper, D.fore, to, pole, 1); R('handR', 0.1 - w1 * 0.2 + up1 * 0.25 - w2 * 0.25 + up2 * 0.3, -0.25, 0); if (pick) J.handR.rotation.set(mix(0.1, 0.75, pick), -0.25 - pick * 0.5, 0);
    o.eye = u < 0.36 ? EYE.open : u < 1 ? EYE.up : u < 1.55 ? EYE.open : u < 2.5 ? (u < 2.1 ? EYE.wide : EYE.up) : u < 2.72 ? EYE.wide : u < 3.45 ? EYE.happy : u < 3.55 ? EYE.shut : EYE.open; o.mouth = u > 1.7 && u < 2.72 ? MOUTH.ooh : joy > 0.3 ? MOUTH.big : MOUTH.smile; o.brow = up1 * 0.4 + up2 * 1.1 + joy * 0.4;
    o.bkX = land * 0.35; o.bkZ = land * 0.15 - step * 0.04; o.fruit = u > 2.7 ? Math.abs(s((u - 2.7) * 13)) * Math.exp(-(u - 2.7) * 6) * 0.05 : 0; o.flap = land * 0.4 + (w2 - up2) * 0.12 + up1 * 0.06; o.hatY = Math.max(0, -land) * 0.03; o.plX = -up2 * 0.14 + w2 * 0.1 + land * 0.15; o.plZ = land * 0.1; o.apple = 1;
  } else if (anim === 'walk') { // a long, loose, loping stride; the hat and the plait arrive a moment later
    const w = t * 6, a = s(w), c = Math.cos(w); o.stand = false; R('hips', 0.02, -a * 0.14, c * 0.05); R('spine', 0.01 + Math.abs(a) * 0.03, a * 0.2, -c * 0.06); R('head', -0.02 + s(w * 2 - 0.5) * 0.035, -a * 0.09, c * 0.03);
    for (const [k, q, l] of [['L', a, c], ['R', -a, -c]]) { const lift = Math.max(0, l), z = k === 'L' ? -1 : 1; R('leg' + k, -q * 0.52 - lift * 0.34 - 0.03, 0, z * 0.01); R('shin' + k, 0.08 + lift * 0.95 + Math.max(0, -q) * 0.22); R('foot' + k, q * 0.24 - lift * 0.3 + Math.max(0, -q) * 0.2, z * 0.12); }
    R('armR', -a * 0.75, 0, 0.2); R('foreR', -0.3 - Math.max(0, -a) * 0.0 - Math.max(0, a) * 0.5); R('handR', s(w - 0.8) * -0.2); carry(-0.14 + a * 0.06, 0.4, -0.3, -1.3 + s(w * 2) * 0.04);
    o.hipX = c * 0.022; o.lift = Math.abs(c) * 0.03; o.bkX = s(w - 0.7) * 0.2; o.bkZ = c * 0.07; o.flap = s(w * 2 - 1.1) * 0.13; o.hatY = Math.max(0, s(w * 2 - 0.9)) * 0.008; o.plX = s(w * 2 - 0.9) * 0.1; o.plZ = s(w - 0.9) * 0.16; o.fruit = Math.max(0, s(w * 2 - 0.4)) * 0.007;
  } else if (anim === 'bounced') { // Pip lands: the crown is squashed, the brim claps down, knees fold outward, apples hop; then it all springs back
    const v = t % 1.6, q = K.jelly(v, 1.75, 2.9) * sstep(1.6, 1.52, v), dn = Math.max(0, q), uq = Math.max(0, -q); o.hipY = -0.02 - dn * 0.2 + uq * 0.03; o.spread = dn; R('spine', D.lean + dn * 0.12 - uq * 0.1, 0, s(v * 9) * 0.05 * Math.exp(-v * 3)); R('head', dn * 0.1 - uq * 0.18, 0, s(v * 14) * 0.09 * Math.exp(-v * 3)); J.head.scale.set(1 + q * 0.09, 1 - q * 0.15, 1 + q * 0.09); J.spine.scale.set(1 + q * 0.06, 1 - q * 0.1, 1 + q * 0.06);
    R('armR', -0.1 - dn * 0.3, 0, 0.3 + dn * 1.25 + uq * 0.4); R('foreR', -0.35 - dn * 0.3, 0, 0); carry(-0.1 - uq * 0.4 + dn * 0.12, 0.4 + dn * 0.35, -0.3, -1.3 + dn * 0.25); J.crown.scale.set(1 + dn * 0.2, 1 - dn * 0.34 + uq * 0.34, 1 + dn * 0.2); o.hatY = dn * 0.012 + uq * 0.085; o.hatX = -uq * 0.12; const e = sstep(1.6, 1.45, v), lag = (d) => K.jelly(Math.max(0, v - d), 1.75, 2.6) * e; o.flap = lag(0.05) * 0.7; o.plX = -lag(0.07) * 0.6; o.plZ = lag(0.07) * 0.3; o.bkX = lag(0.09) * 0.3; o.bkZ = -lag(0.06) * 0.22; o.fruit = Math.abs(s(v * TAU * 0.9)) * Math.exp(-v * 2.6) * 0.17;
    o.eye = v < 0.3 ? EYE.shut : v < 0.62 ? EYE.wide : v < 1.4 ? EYE.happy : EYE.open; o.mouth = v < 0.12 ? MOUTH.small : v < 0.5 ? MOUTH.ooh : v < 1.4 ? MOUTH.big : MOUTH.smile; o.brow = v > 0.3 && v < 1.2 ? 0.9 : -0.5 * dn;
  } else if (anim === 'cheer') { const f = s(t * 1.6 * TAU - 1); const h = Math.min(1, M.root.position.y / 0.28 * 2.5); if (h > 0) for (const k of ['L', 'R']) { const z = k === 'L' ? -1 : 1; R('leg' + k, h * (z < 0 ? -0.35 : 0.2), 0, z * 0.06 + z * 0.1 * h); R('shin' + k, h * (z < 0 ? 0.8 : 0.5)); R('foot' + k, h * 0.3, 0, 0); J['foot' + k].rotation.z = z * 0.16; } carry(-1.0, 0.7, -0.1, -1.0); o.stand = false; o.plant = false; o.hold = o.off = 1; o.swing = 0.5 + f * 0.14; o.lag = 0; o.eye = EYE.happy; o.mouth = MOUTH.big; o.brow = 0.8; o.flap = f * 0.4; o.hatY = Math.max(0, -f) * 0.04; o.plX = f * 0.3; o.plZ = -f * 0.15; o.bkX = f * 0.3; o.fruit = Math.max(0, f) * 0.06; }
  if (o.stand) { // both boots stay put while her hips move over them
    J.hips.position.set(o.hipX, D.hip + o.hipY, 0); J.hips.rotation.set(0, 0, o.hipZ);
    for (const [k, z] of [['L', -1], ['R', 1]]) { to.set(z * (D.hipX + 0.015), D.ankle, k === 'L' ? 0.025 : -0.015); pole.set(z * (0.16 + o.spread * 0.9), 0, 1); reach(M, 'leg' + k, 'shin' + k, D.thigh, D.hip - D.thigh - D.ankle, to, pole, -1); J['foot' + k].quaternion.copy(turnOf(M, J['shin' + k], q1).invert()).multiply(q2.setFromEuler(eu.set(0, z * (0.2 + o.spread * 0.2), 0))); }
  } else if (o.plant) { J.hips.position.x += o.hipX; const y = lowest(M); J.hips.position.y -= y; J.hips.position.y += 0; }
  if (o.hold !== undefined) { // the hand goes to the brim, and from then on the hat goes where the hand goes
    spot(M, 'hat', mC); mC.decompose(hatP, hatQ, vS); const grip = GRIP.clone().applyMatrix4(mC), sh = V3(0, 0, 0).setFromMatrixPosition(spot(M, 'armR', mB)), d = V3(Math.sin(o.swing), Math.cos(o.swing), 0.12).normalize(), up = sh.clone().addScaledVector(d, D.upper + D.fore - 0.015);
    const rest = V3(0.33, 0.86 + UP, 0.1); to.copy(rest).lerp(vP.copy(grip).add(V3(0.012, -0.1, -0.015)), o.hold); to.x += 0.16 * 4 * o.hold * (1 - o.hold); if (o.off) { to.lerp(up, o.off); to.x += 0.1 * 4 * o.off * (1 - o.off); } pole.set(1, -0.3, -0.4); reach(M, 'armR', 'foreR', D.upper, D.fore, to, pole, 1); J.handR.rotation.set(0, 0, o.lag * 0.4);
    if (o.off) { const dl = V3(Math.sin(o.swing + o.lag * 0.4), Math.cos(o.swing + o.lag * 0.4), 0.1).normalize(), y = V3(0, 0.25, 1); y.addScaledVector(dl, -y.dot(dl)).normalize(); const x = dl.clone().negate(), z = x.clone().cross(y); q2.setFromRotationMatrix(mA.makeBasis(x, y, z)); hatQ.slerp(q2, o.off);
      const palmAt = V3(0, -0.1, 0.01).applyMatrix4(spot(M, 'handR', mB)); if (o.off < 1) palmAt.lerp(grip, 1 - sstep(0, 0.25, o.off)); hatP.copy(palmAt).sub(vT.copy(GRIP).applyQuaternion(hatQ)); mC.compose(hatP, hatQ, vS.set(1, 1, 1)); mC.premultiply(spot(M, 'head', mB).invert()); mC.decompose(J.hat.position, J.hat.quaternion, vS); }
  }
  if (o.akimbo) { HIPR.set(0.258, 0.125, 0.045).applyMatrix4(spot(M, 'hips', mB)); pole.set(1, -0.15, -0.5); reach(M, 'armR', 'foreR', D.upper, D.fore, HIPR, pole, 1); J.handR.rotation.set(0.5, 1.2, 0.35); }
  return o;
}
const TOSS = 4.2, AIR = [[0.38, 0.98], [1.6, 2.7]], IN_HAND = V3(0, -0.085, 0.112);
const palm = (M, u) => { body(M, 0, 'toss', u); return IN_HAND.clone().applyMatrix4(spot(M, 'handR')); };
const inBasket = (M) => { hang(M, 0, 0); return V3(...BR).applyMatrix4(spot(M, 'basket')); };
const hang = (M, x, z) => { const b = M.J.basket; b.quaternion.copy(turnOf(M, b.parent, q1).invert()).multiply(q2.setFromEuler(eu.set(x, -0.12, z))); };
function pose(group, t, { anim = 'idle' } = {}) {
  const M = group.userData.model, J = M.J, u = ((t % TOSS) + TOSS) % TOSS; let P = M.path;
  if (anim === 'toss' && !P) { P = M.path = [palm(M, AIR[0][0]), palm(M, AIR[0][1]), palm(M, AIR[1][0])]; M.rest(); body(M, 0, 'toss', AIR[1][1]); P.push(inBasket(M)); M.rest(); }
  const o = body(M, t, anim, u); hang(M, o.bkX, o.bkZ);
  J.fruit.position.y += o.fruit;
  J.hat.position.y += o.hatY; J.hat.rotation.x += o.hatX; J.hat.rotation.z += o.hatZ; J.brimL.rotation.z = o.flap; J.brimR.rotation.z = -o.flap; J.brimB.rotation.x = -o.flap * 0.8; J.brimF.rotation.x = o.flap * 0.45;
  J.plait1.rotation.set(o.plX * 0.6, 0, o.plZ * 0.6); J.plait2.rotation.set(o.plX, 0, o.plZ); J.plait3.rotation.set(o.plX * 1.3, 0, o.plZ * 1.4);
  for (const [k, z] of [['L', -1], ['R', 1]]) { J['brow' + k].position.y += o.brow * 0.018; J['brow' + k].rotation.z = -z * o.brow * 0.1; }
  if (o.apple) {
    const a = J.apple, g = AIR.findIndex((w) => u >= w[0] && u < w[1]);
    if (g >= 0) { const k = (u - AIR[g][0]) / (AIR[g][1] - AIR[g][0]), h = g ? 1.12 : 0.5; a.position.lerpVectors(P[g * 2], P[g * 2 + 1], k); a.position.y += 4 * h * k * (1 - k); a.rotation.set(k * TAU * (g ? 2 : 1), 0, k * (g ? 1.2 : 0.4) * (1 - k) * 4); }
    else if (u >= AIR[1][1] && u < 3.76) { a.position.set(BR[0], BR[1] + o.fruit * 1.4, BR[2]).applyMatrix4(spot(M, 'basket', mB)); turnOf(M, J.basket, a.quaternion); }
    else { a.position.copy(IN_HAND).applyMatrix4(spot(M, 'handR', mB)); a.rotation.set(0, 0, 0); if (u >= 3.76 && u < 3.92) a.position.lerp(vT.set(...BR).applyMatrix4(spot(M, 'basket', mB)), 1 - sstep(3.76, 3.92, u)); }
  } else { J.apple.scale.setScalar(0.0001); J.apple.position.copy(J.hips.position); }
  const f = face(o.eye, o.mouth); if (M.faceMesh.material.map !== f) M.faceMesh.material.map = f;
  return J;
}

export default {
  id: 'npc_meadow_farmer', label: 'Farmer', family: 'Townsfolk',
  blurb: 'Farmer Tilly is now a tall, lanky farmer with a long freckled face, a thick plait, huge green wellies and a floppy hat pushed back off her forehead. She keeps the straw hat with the red band, the blue dungarees, the red neckerchief, the yellow sleeves and the basket of apples.',
  build, animate: pose, anims: ['idle', 'talk', 'wave', 'toss', 'walk', 'cheer', 'bounced'],
  hitbox: [
    { type: 'cylinder', size: [0.27, 0.55], pos: [0, 0, 0.04], note: 'wellies and legs' },
    { type: 'capsule', size: [0.25, 0.95], pos: [0, 0.5, 0], note: 'body' },
    { type: 'box', size: [0.34, 0.32, 0.44], pos: [-0.31, 0.72, 0.2], note: 'basket of apples' },
    { type: 'sphere', size: [0.33], pos: [0, 1.73, 0.03], note: 'face' },
    { type: 'cylinder', size: [0.58, 0.14], pos: [0, 1.82, -0.05], bouncy: true, note: 'hat brim' },
    { type: 'cylinder', size: [0.29, 0.26], pos: [0, 1.94, -0.07], bouncy: true, note: 'hat crown: landing here squashes the hat and bounces Pip' },
  ],
  bounce: 'The crown of her hat is squashed flat and the floppy brim claps down over her ears, her knees fold outward, her free arm flies up, the apples hop in the basket and the plait whips. Then the hat pops up off her head and drops back, and she laughs.', notes: 'Loops: idle 10 s, talk 6 s (it ends in a laugh, so cut it when the text ends), wave 3.9 s, toss 4.2 s, bounced 1.6 s; start wave, toss and bounced from t = 0. In wave she takes her hat off, so the joint "hat" leaves her head and comes back. To make her look at Pip, turn the whole model and add up to 0.5 to the rotation of the joint "head" after animate(). Loose parts: "hat", "crown", "brimL/R/F/B", "plait1" to "plait3", "basket" (always hangs upright), "fruit" (the pile of apples) and "apple" (the one she throws, only shown in toss). Walking speed that matches her feet is about 1.5 m/s. The brim is wide: speech bubbles should start at about 2.4 m.',
};
