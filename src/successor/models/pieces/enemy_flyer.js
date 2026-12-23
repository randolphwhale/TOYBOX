// Flit: a teal puffball bird that flies on a sycamore seed. Hovers in circles, glows, then dives at you.
import * as K from '../kit.js';
const { V3, THREE, TAU, clamp, mix, sstep } = K;

const C = { body: '#22c3b4', deep: '#0f8f8c', tip: '#8df0da', bib: '#f1fff0', bibLow: '#b4eedd', fin: '#ff7ab8', finDeep: '#e24a94', beak: '#ffa02e', beakDeep: '#e8731c', seed: '#ffcb3a', seedDeep: '#d98a1f', brow: '#0b6f75', leaf: '#7ddc3f', leafDeep: '#3fae3a', leafLight: '#d6f77a' };
const DROP = 0.03, PIVOT = [0, 0.8, 0]; // the middle of the puff: everything turns about this

// what each size looks like
const LOOK = {
  s: { blades: 1, eye: 1.16, eyeY: -0.02, brow: 0.75, ruff: 0, crest: 1, crestLen: 1, tail: 0.7, lid: null, bib: 0.9, foot: 0.9 },
  m: { blades: 2, eye: 1, eyeY: 0, brow: 1, ruff: 1, crest: 2, crestLen: 1, tail: 1, lid: null, bib: 1, foot: 1 },
  l: { blades: 3, eye: 0.93, eyeY: 0.005, brow: 1.25, ruff: 2, crest: 3, crestLen: 1.1, tail: 1.15, lid: 0.26, bib: 1.08, foot: 1.12 },
  xl: { blades: 3, tiers: 2, eye: 0.84, eyeY: 0.015, brow: 1.5, ruff: 3, crest: 3, crestLen: 1.25, tail: 1.35, lid: 0.46, bib: 1.16, foot: 1.25, autumn: true },
};

// ---------- the puff itself. surf(turn, height, lift) is a point on it: turn 0 = front, positive = its right side of the picture
const MID = V3(0, 0.82, 0);
const shape = (d) => { const f = 1 + 0.07 * Math.exp(-(((d.y + 0.35) / 0.4) ** 2)) - 0.05 * Math.max(0, d.y) ** 2; return V3(d.x * 0.36 * f, d.y * 0.345, d.z * 0.335 * f); };
const dirOf = (az, el) => V3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
const normalAt = (d) => V3(d.x / 0.36, d.y / 0.345, d.z / 0.335).normalize();
const surf = (az, el, lift = 0) => { const d = dirOf(az, el); return shape(d).add(MID).addScaledVector(normalAt(d), lift); };
// one chunky feather point growing out of the puff. curl = how the tip bends away. Its root takes the light of the body, so it looks like one skin
// a tube whose rings bunch up toward the tip, so it closes round
const tubeR = (pts, w, h, { seg = 8, rings = 8, up = V3(0, 1, 0) } = {}) => { const c = new THREE.CatmullRomCurve3(pts, false, 'centripetal'), v = (q) => 1 - Math.pow(1 - q, 1.8); const F = []; for (let i = 0; i <= rings; i++) { const q = v(i / rings), T = c.getTangent(q), a = T.clone().cross(up).normalize(); F.push([c.getPoint(q), a, a.clone().cross(T).normalize(), q]); } return K.skinGrid(seg, rings, (u, q) => { const [o, a, b, t] = F[Math.round(q * rings)], k = u * TAU; return o.clone().addScaledVector(a, Math.cos(k) * w(t)).addScaledVector(b, Math.sin(k) * h(t)); }, { capA: true, capB: true, vOf: v }); };
function feather(az, el, len, w, curl, { th = 0.75, up = V3(0, 0, 1) } = {}) {
  const c = V3(...curl), pts = [surf(az, el, -0.07), surf(az, el, 0.0), surf(az, el, len * 0.5).addScaledVector(c, 0.28), surf(az, el, len).add(c)];
  const prof = (v) => (v < 0.36 ? 1.28 - 0.75 * v : 1.006 * Math.pow(Math.max(0, 1 - Math.pow((v - 0.36) / 0.64, 1.45)), 0.72) + 0.004), g = tubeR(pts, (v) => w * prof(v), (v) => w * th * prof(v), { seg: 7, rings: 7, up });
  const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv, a = V3(), b = V3();
  for (let i = 0; i < p.count; i++) { b.fromBufferAttribute(p, i).sub(MID); b.set(b.x / 0.36, b.y / 0.345, b.z / 0.335).normalize(); a.fromBufferAttribute(n, i).lerp(normalAt(b), 1 - sstep(0.3, 0.8, uv.getY(i))).normalize(); n.setXYZ(i, a.x, a.y, a.z); }
  return g;
}
const BJ = ['body', 'crest', 'tail', 'ruffL', 'ruffR'];
// returns [bare body, whole coat with joint weights]
function puff(L) {
  const bare = K.ball(1, 1, 1, 24), v = V3(), p = bare.attributes.position; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).normalize(); const q = shape(v).add(MID); p.setXYZ(i, q.x, q.y, q.z); } K.smooth(bare);
  const list = [], A = new THREE.Color(C.deep), B = new THREE.Color(C.body), T = new THREE.Color(C.tip), c = new THREE.Color();
  const put = (g, joint) => { // painted: deeper underneath, pale feather tips
    const n = g.attributes.position.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), col = new Float32Array(n * 3), ji = Math.max(0, BJ.indexOf(joint));
    for (let i = 0; i < n; i++) { const t = joint !== 'body' ? g.attributes.uv.getY(i) : 0, w = sstep(0.15, 0.6, t); si[i * 4] = ji; sw[i * 4] = ji ? w : 1; sw[i * 4 + 1] = ji ? 1 - w : 0; c.copy(A).lerp(B, sstep(0.46, 0.76, g.attributes.position.getY(i))).lerp(T, 0.85 * sstep(0.45, 1, t)); col.set([c.r, c.g, c.b], i * 3); }
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); list.push(g);
  };
  put(bare.clone(), 'body');
  const pair = (az, el, len, w, curl, joint, o) => { for (const s of [1, -1]) put(feather(s * az, el, len, w, [s * curl[0], curl[1], curl[2]], o), joint === 'ruff' ? (s < 0 ? 'ruffL' : 'ruffR') : joint); };
  // ruff: plump petals fanning out below the fins, biggest first, curling up at the ends
  const h = Math.PI / 2;
  pair(h - 0.1, -0.3, L.ruff ? 0.15 : 0.12, 0.118, [0.02, 0.07, -0.02], 'ruff');
  if (L.ruff > 0) pair(h - 0.02, -0.78, 0.13, 0.112, [0.065, 0.045, -0.02], 'ruff');
  if (L.ruff > 1) pair(h - 0.42, 0.02, 0.13, 0.1, [0.03, 0.07, -0.03], 'ruff');
  if (L.ruff > 2) pair(h - 0.6, -0.6, 0.13, 0.115, [0.09, 0.03, 0], 'ruff');
  // crest: a swept-back quiff around the stalk
  const q = L.crestLen;
  put(feather(Math.PI, 1.08, 0.18 * q, 0.1 * q, [0, 0.0, -0.13], { up: V3(0, 1, 0.3) }), 'crest');
  if (L.crest > 1) pair(1.95, 1.0, 0.15 * q, 0.092 * q, [0.075, -0.005, -0.07], 'crest');
  if (L.crest > 2) pair(2.05, 0.6, 0.14 * q, 0.095 * q, [0.05, 0.05, -0.07], 'crest');
  // tail: a fan of three
  const e = L.tail; put(feather(Math.PI, -0.12, 0.25 * e, 0.1, [0, 0.13, 0], { up: V3(0, 1, 0) }), 'tail'); pair(Math.PI - 0.42, -0.3, 0.2 * e, 0.085, [0.03, 0.09, 0], 'tail', { up: V3(0, 1, 0) });
  return [bare, K.merge(list)];
}

// a raised patch of feathers lying on the body. rad(a) = outline, h = how far it stands up; a = 0 is right, counter-clockwise
function pelt(target, { c, rad, h = 0.02, seg = 40, rings = 5, from = 1.5 }) {
  const m = new THREE.Mesh(target, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })); m.updateMatrixWorld(true);
  const rc = new THREE.Raycaster(), d = V3(0, 0, -1), pos = [], uv = [], idx = [];
  const put = (x, y, lift) => { rc.set(V3(x, y, from), d); const hit = rc.intersectObject(m, false)[0], z = hit ? hit.point.z : 0; const n = hit ? hit.face.normal : V3(0, 0, 1); pos.push(x + n.x * lift, y + n.y * lift, z + n.z * lift); };
  put(c[0], c[1], h); uv.push(0, 0);
  for (let j = 1; j <= rings; j++) for (let i = 0; i < seg; i++) { const v = j === rings ? 1 : Math.pow(j / (rings - 0.35), 0.8), a = i / seg * TAU, r = rad(a) * v; put(c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r, j === rings ? -0.012 : h * Math.sqrt(Math.max(0, 1 - Math.pow(v, 5)))); uv.push(v, a / TAU); }
  for (let i = 0; i < seg; i++) idx.push(0, 1 + i, 1 + (i + 1) % seg);
  for (let j = 0; j < rings - 1; j++) for (let i = 0; i < seg; i++) { const a = 1 + j * seg + i, b = 1 + j * seg + (i + 1) % seg, e = a + seg, f = b + seg; idx.push(a, e, f, a, f, b); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const N = g.attributes.normal, a = V3(), b = V3(); for (let i = 0; i < N.count; i++) { b.set(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]).sub(MID); b.set(b.x / 0.36, b.y / 0.345, b.z / 0.335).normalize(); a.fromBufferAttribute(N, i).lerp(normalAt(b), 1 - 0.75 * sstep(0.6, 1, uv[i * 2])).normalize(); N.setXYZ(i, a.x, a.y, a.z); }
  return g;
}

// one sycamore wing along +X: thick straight front rib, thin rounded back edge, cupped and twisted, tip curling up
const SPAN = 0.6;
function blade() {
  const lead = (v) => 0.035 + 0.055 * Math.sin(Math.min(1, v * 1.15) * Math.PI * 0.5) - 0.13 * v * v, wide = (v) => 0.026 + 0.225 * Math.pow(Math.sin(Math.pow(clamp(v, 0, 1), 0.92) * Math.PI * 0.5), 1.3);
  const g = K.skinGrid(8, 13, (u, q) => {
    const f = Math.max(0, q - 0.4) / 0.6 * Math.PI / 2, v = q < 0.4 ? 1.55 * q : 0.62 + 0.38 * Math.sin(f), a = u * TAU, k = Math.max(0.02, Math.pow(Math.cos(f), 0.85)), ch = 0.5 + 0.5 * Math.cos(a); // ch 1 = front rib, 0 = back edge
    const w = wide(v), z0 = lead(v), mid = z0 - w * 0.42, z = mix(mid, z0 - w * (1 - ch), k);
    const th = (0.009 + 0.021 * Math.pow(ch, 2)) * (0.55 + 0.45 * k) * (1.25 - 0.4 * v);
    const y = 0.03 * v + 0.085 * v * v + k * ((ch - 0.5) * 0.085 * (1 - 0.45 * v) * Math.min(1, v * 5) + 0.03 * Math.sin(ch * Math.PI) * Math.min(1, v * 4)) + Math.sin(a) * th * Math.min(1, k * 2);
    return V3(0.05 + v * (SPAN - 0.05), y, z);
  }, { capA: true, capB: true });
  const uv = g.attributes.uv, p = g.attributes.position; for (let i = 0; i < p.count; i++) { const v = clamp((p.getX(i) - 0.05) / (SPAN - 0.05), 0, 1); uv.setXY(i, 0.02 + v * 0.96, clamp(1 - (lead(v) - p.getZ(i)) / Math.max(0.03, wide(v)), 0.02, 0.98)); }
  return g;
}
const leafTex = (autumn) => K.paint(256, 128, (g, w, h) => {
  const [a, b, c, rib] = autumn ? ['#ffb52e', '#f0702a', '#ffe27a', '#b8431c'] : [C.leafLight, C.leaf, '#eaffa0', C.leafDeep];
  const q = g.createLinearGradient(0, 0, w, 0); q.addColorStop(0, a); q.addColorStop(0.38, b); q.addColorStop(0.8, b); q.addColorStop(1, a); g.fillStyle = q; g.fillRect(0, 0, w, h);
  g.lineCap = 'round'; g.strokeStyle = K.hex(rib, 0.75); // veins fan out from the front rib
  for (let i = 0; i < 6; i++) { const x = w * (0.1 + i * 0.135); g.lineWidth = 5 - i * 0.3; g.beginPath(); g.moveTo(x, h * 0.16); g.quadraticCurveTo(x + w * 0.12, h * 0.3, x + w * 0.17, h * 0.82); g.stroke(); }
  g.fillStyle = rib; g.fillRect(0, 0, w, h * 0.15); g.fillStyle = K.hex(c, 0.9); g.fillRect(0, h * 0.93, w, h * 0.07);
});

// both eyes share one picture: left half, right half. mode: 0 open, 1 shut, 3 fierce, 4 dizzy, 5 wide
const faceTex = (mode, L) => K.paint(512, 256, (g) => {
  for (const s of [-1, 1]) {
    g.save(); g.translate(256 + s * 128, 128); g.beginPath(); g.rect(-128, -128, 256, 256); g.clip(); g.scale(128, -128); g.lineCap = g.lineJoin = 'round';
    K.oval(g, s * 0.36, -0.68, 0.36, 0.2, '#ff8fb4');
    g.translate(0, 0.2); g.scale(0.72, 0.72);
    if (mode === 4) K.oval(g, 0, 0, 0.84, 0.92, '#ffffff');
    K.eye(g, { s, mode, w: mode === 4 ? 0.62 : 0.8, h: 1.0, pupil: 0.66, look: mode === 3 ? [-s * 0.14, -0.1] : [-s * 0.06, 0], lid: mode === 0 ? L.lid : null, lidC: mode === 3 ? C.brow : C.body });
    g.restore();
  }
});

// skinned meshes under a scaled parent: keep their size right for tools that only call updateWorldMatrix
const fixBounds = (M) => M.root.traverse((o) => { if (o.isSkinnedMesh) o.updateWorldMatrix = function (a, b) { THREE.SkinnedMesh.prototype.updateWorldMatrix.call(this, a, b); this.bindMatrixInverse.copy(this.matrixWorld).invert(); }; });

function build(opts = {}) {
  const L = LOOK[opts.size] || LOOK.m, M = new K.Model('flit'), at = {};
  const j = (n, parent, p) => { const o = parent ? at[parent] : [0, 0, 0]; at[n] = p; return M.joint(n, parent, p.map((v, i) => v - o[i])); };
  j('body', null, PIVOT); j('crest', 'body', [0, 1.05, -0.05]); j('tail', 'body', [0, 0.72, -0.26]);
  M.each((s, k) => { j('ruff' + k, 'body', [s * 0.26, 0.66, 0.05]); j('fin' + k, 'body', [s * 0.325, 0.86, -0.06]); j('foot' + k, 'body', [s * 0.115, 0.475, 0.06]); j('brow' + k, 'body', surf(s * 0.5, 0.76).toArray()); });
  j('jaw', 'body', [0, 0.85, 0.3]); j('stalk', 'body', [0, 1.13, 0]); j('rotor', 'stalk', [0, 1.31, 0]); if (L.tiers) j('rotor2', 'stalk', [0, 1.47, 0]);

  // ---- body
  const [g, coat] = puff(L);
  const furMat = K.mat('#ffffff', { finish: 'cloth', unique: true, emissive: '#ffd640', glow: 0 });
  const fur = M.skin(coat, furMat, BJ, { name: 'fur' });

  // ---- soft trim (bib, fins, brows) and shiny trim (beak, feet, seeds): one mesh each, moved by joints
  const TJ = ['body', 'jaw', 'finL', 'finR', 'footL', 'footR', 'browL', 'browR', 'stalk', 'rotor', ...(L.tiers ? ['rotor2'] : [])], soft = [], hard = [];
  const put = (list, geo, joint) => { const n = geo.attributes.position.count, i = TJ.indexOf(joint), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4); for (let c = 0; c < n; c++) { si[c * 4] = i; sw[c * 4] = 1; } geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4)); list.push(geo); };
  const flat = (geo, c) => K.tint(geo, () => c);

  // bib: rounded shoulders, five feather points along the bottom
  const b = L.bib, bib = pelt(g, { c: [0, 0.69, 0], h: 0.022, seg: 44, rings: 4, rad: (a) => {
    const sn = Math.sin(a), cs = Math.cos(a), e = 1 / Math.pow(Math.pow(Math.abs(cs) / (0.185 * b), 2) + Math.pow(Math.abs(sn) / (sn > 0 ? 0.16 : 0.175 * b), 2), 0.5) * (1 - 0.12 * Math.max(0, sn) * Math.abs(cs) * 2), t = (a / TAU * 11 + 0.75) % 1; return e * (1 + sstep(0.35, -0.2, sn) * (0.1 - 0.3 * Math.abs(t - 0.5)));
  } });
  put(soft, K.gradY(bib, 0.5, 0.66, C.bibLow, C.bib), 'body');

  // fins: two-lobed petals with real thickness, cupped backwards
  M.each((s, k) => {
    const p = at['fin' + k];
    const lobe = (pts, w, t) => K.tube(pts.map((v) => V3(...v)), (v) => w * Math.pow(Math.sin(Math.PI * (0.14 + 0.83 * v)), 0.75), (v) => t * (1.1 - 0.6 * v), { seg: 7, rings: 7, up: V3(0, 0.25, 1) });
    const f = K.merge([lobe([[-0.05, 0, 0], [0.09, 0.035, -0.02], [0.2, 0.09, -0.07], [0.27, 0.16, -0.13]], 0.092, 0.03), lobe([[-0.04, -0.02, 0], [0.07, -0.02, -0.03], [0.16, -0.015, -0.075], [0.21, 0.01, -0.12]], 0.07, 0.027)]);
    K.tint(f, (x) => { const t = sstep(0.0, 0.2, x), a = new THREE.Color(C.finDeep).lerp(new THREE.Color(C.fin), t); return [a.r, a.g, a.b]; });
    put(soft, K.place(s < 0 ? K.mirrorX(f) : f, { p }), 'fin' + k);
    // brow: a tapered feather lying over the eye
    const w = L.brow, fat = (v) => w * Math.pow(Math.sin(Math.PI * (0.03 + 0.93 * Math.pow(v, 0.72))), 0.7), bg = K.tube([surf(0.2, 0.68, 0.012), surf(0.42, 0.76, 0.018), surf(0.7, 0.8, 0.016), surf(0.94, 0.85, 0.012 + 0.008 * w)], (v) => 0.023 * fat(v) + 0.002, (v) => 0.02 * fat(v) + 0.002, { seg: 6, rings: 9, up: normalAt(dirOf(0.5, 0.6)) });
    put(soft, flat(s < 0 ? K.mirrorX(bg) : bg, C.brow), 'brow' + k);
  });

  // beak: short, plump, hooked; the lower half opens
  const bk = tubeR([V3(0, 0.008, -0.04), V3(0, 0.024, 0.02), V3(0, 0.014, 0.075), V3(0, -0.024, 0.118)], (v) => 0.074 * Math.sqrt(1 - Math.pow(v, 1.7)) + 0.003, (v) => 0.05 * Math.sqrt(1 - Math.pow(v, 2.2)) + 0.003, { seg: 10, rings: 7 });
  put(hard, K.place(K.gradY(bk, -0.03, 0.015, C.beakDeep, C.beak), { p: [0, 0.862, 0.3] }), 'body');
  put(hard, K.place(flat(K.ball(0.05, 0.024, 0.062, 8), C.beakDeep), { p: [0, 0.846, 0.325] }), 'jaw');

  // feet: thigh fluff hidden in the belly, three curled toes and one behind
  M.each((s, k) => {
    const p = at['foot' + k], f = L.foot, toe = (x, z, y) => tubeR([V3(0, -0.02, 0.0), V3(x * 0.75, -0.026, 0.01 + z * 0.65), V3(x, y, 0.01 + z)], (v) => 0.031 * Math.sqrt(1 - 0.95 * v ** 4), (v) => 0.029 * Math.sqrt(1 - 0.95 * v ** 4), { seg: 6, rings: 4, up: V3(0, 1, 0) });
    const ft = K.merge([K.tube([V3(0, 0.05, -0.01), V3(0, 0, 0), V3(0, -0.035, 0.005)], (v) => 0.03 - 0.008 * Math.sin(v * Math.PI), (v) => 0.03 - 0.008 * Math.sin(v * Math.PI), { seg: 8, rings: 4, up: V3(0, 0, 1) }), toe(-0.052, 0.07, -0.068), toe(0, 0.088, -0.072), toe(0.052, 0.07, -0.068), toe(0, -0.05, -0.05)]);
    put(hard, K.place(K.gradY(ft, -0.06, 0.03, C.beak, C.beakDeep), { p, s: f, r: [0.3, s * 0.25, 0] }), 'foot' + k);
  });

  // stalk and the pair of seeds the wings grow from
  const n = L.blades, tiers = L.tiers || 1, sg = [], tall = tiers > 1 ? 0.34 : 0.18;
  sg.push(K.gradY(K.tube([V3(0, 1.1, -0.012), V3(0.012, 1.17, 0), V3(0, 1.13 + tall, 0)], (v) => mix(0.044, 0.02, Math.min(1, v * 1.8)), (v) => mix(0.044, 0.02, Math.min(1, v * 1.8)), { seg: 8, rings: 6, up: V3(0, 0, 1) }), 1.1, 1.26, C.leafDeep, C.leaf)); put(hard, sg[0], 'stalk');
  const blades = [], RJ = [];
  for (let r = 0; r < tiers; r++) {
    const rj = r ? 'rotor2' : 'rotor', o = at[rj], ds = r ? 0.78 : 1;
    for (let i = 0; i < n; i++) {
      const a = i / n * TAU, name = `blade${r * n + i}`, h = V3(0.05, 0, 0).applyAxisAngle(K.Y, a);
      j(name, rj, [o[0] + h.x, o[1] + 0.02, o[2] + h.z]); RJ.push(name);
      put(hard, K.place(K.gradY(K.place(K.ball(0.078, 0.05, 0.056, 10), { p: [0.062, 0.0, 0], r: [0, 0, 0.12] }), -0.04, 0.03, C.seedDeep, C.seed), { p: o, r: [0, a, 0], s: ds }), rj);
      const bg = K.place(blade(), { p: [o[0], o[1] + 0.01, o[2]], r: [0, a, 0], s: ds }), c = bg.attributes.position.count, si = new Uint16Array(c * 4), sw = new Float32Array(c * 4); for (let e = 0; e < c; e++) { si[e * 4] = r * n + i; sw[e * 4] = 1; }
      bg.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); bg.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4)); blades.push(bg);
    }
    put(hard, K.place(K.gradY(K.lathe([[0, -0.045], [0.04, -0.035], [0.05, 0.01], [0.036, 0.05], [0.012, 0.078], [0, 0.08]], { seg: 10, smoothing: 2 }), -0.03, 0.06, C.seedDeep, C.seed), { p: o, s: ds }), rj);
  }
  const softMat = K.mat('#ffffff', { finish: 'skin', unique: true, side: THREE.DoubleSide, emissive: '#ffd640', glow: 0 });
  const trim = M.skin(K.merge(soft), softMat, TJ, { name: 'trim' }); M.skin(K.merge(hard), K.mat('#ffffff', { finish: 'satin' }), TJ, { name: 'shiny', shadow: false, receive: false });
  M.skin(K.merge(blades), K.mat('#ffffff', { finish: 'skin', map: leafTex(L.autumn), emissive: '#ffffff', glow: 0.3 }), RJ, { name: 'blades', shadow: false, receive: false });

  // spin smear: soft streaks trailing each blade
  const smear = K.sticker(128, (c) => { for (let i = 0; i < n; i++) for (let e = 0; e < 26; e++) { const a = i / n * TAU + e * (TAU / n / 27); c.fillStyle = K.hex(L.autumn ? '#ffc95a' : '#c9f77c', 0.75 * Math.pow(1 - e / 26, 1.3)); c.beginPath(); c.moveTo(Math.cos(a) * 0.3, Math.sin(a) * 0.3); c.arc(0, 0, 0.97, a, a + TAU / n / 27 + 0.004); c.arc(0, 0, 0.3, a + TAU / n / 27 + 0.004, a, true); c.fill(); } });
  const smears = [];
  for (let r = 0; r < tiers; r++) { const ds = r ? 0.78 : 1, dg = K.lathe([[0.16, 0], [0.38, 0.045], [SPAN * 0.98, 0.115]], { seg: 24, smoothing: 1 }), dp = dg.attributes.position, du = dg.attributes.uv; for (let i = 0; i < dp.count; i++) du.setXY(i, 0.5 + dp.getX(i) / SPAN / 2, 0.5 + -dp.getZ(i) / SPAN / 2); smears.push(M.add(dg, K.glow('#ffffff', { map: smear, transparent: true, opacity: 0.99, side: THREE.DoubleSide, depthWrite: false }), r ? 'rotor2' : 'rotor', { s: ds, name: 'smear' + r, shadow: false, receive: false })); }

  // ---- eyes and cheeks
  const eyes = []; M.each((s) => {
    const d = V3(s * 0.42, 0.16, 1).normalize(), c = V3(s * 0.148, 0.925 + L.eyeY, 0.2), w = 0.262 * L.eye, e = K.decal(g, { from: c.clone().addScaledVector(d, 1).toArray(), dir: d.clone().negate().toArray(), w, h: w, nx: 7, ny: 7, lift: 0.005 }), uv = e.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 0.496 + (s < 0 ? 0.002 : 0.502)); eyes.push(e);
  });
  const faces = {}; for (const m of [0, 1, 3, 4, 5]) faces[m] = faceTex(m, L);
  const face = M.add(K.place(K.merge(eyes), { p: PIVOT.map((v) => -v) }), K.stickerMat(faces[0], { unique: true }), 'body', { name: 'face', shadow: false, order: 1 });

  // halo for the warning glow
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: K.sticker(128, (c) => { const r = c.createRadialGradient(0, 0, 0.35, 0, 0, 1); r.addColorStop(0, 'rgba(255,240,130,0.95)'); r.addColorStop(0.45, 'rgba(255,226,90,0.45)'); r.addColorStop(1, 'rgba(255,220,80,0)'); c.fillStyle = r; c.fillRect(-1, -1, 2, 2); }), transparent: true, depthWrite: false, opacity: 0 })); halo.name = 'halo'; halo.visible = false; halo.renderOrder = -1; M.J.body.add(halo);

  M.fx = { L, faces, face, fur, trim, smears, halo, tiers, n }; fixBounds(M); M.J.body.userData.rest.p.y -= DROP; M.J.body.position.y -= DROP; return M.bake();
}

// ---------- motion
function animate(group, t, { anim = 'hover' } = {}) {
  const M = group.userData.model, J = M.rest(), F = M.fx, { L } = F, W = (hz, ph) => K.wave(t, hz, ph), both = (fn) => { fn('L', -1); fn('R', 1); };
  const heavy = { 1: 1.25, 2: 1, 3: 0.8 }[L.blades] * (L.tiers ? 0.8 : 1), wob = L.blades === 1 ? 0.13 : 0.03;
  let spin = t * 14, smear = 0.5, cone = 0, glow = 0, mode = 0, y = 0, z = 0, pitch = 0, roll = 0, yaw = 0, sq = 0, flap = 0, flapA = 0.4, sweep = 0, browY = 0, browZ = 0, browF = 0, jaw = 0, feet = 0, kick = 0.12, fluff = 0;
  if (anim === 'alert') { // pull up, puff out, shake, glow; rotor screams
    const T = 1.5, u = t % T, up = sstep(0, 0.4, u) * (1 - sstep(1.3, 1.5, u)), sh = up * Math.sin(t * 58);
    spin = t * 42; smear = 0.95; cone = 0.16 * up; glow = up * (0.62 + 0.38 * Math.sin(t * 30)); mode = up > 0.35 ? 3 : 5; y = 0.17 * up - 0.06 * Math.sin(clamp(u / 0.25, 0, 1) * Math.PI); pitch = -0.24 * up; roll = sh * 0.035; sq = -0.05 * up + 0.12 * Math.sin(clamp(u / 0.22, 0, 1) * Math.PI);
    flap = Math.sin(t * 66); flapA = 0.4; sweep = -0.25 * up; browY = -0.02 * up; browZ = 0.3 * up; browF = 0.016 * up; jaw = 0.12 * up; feet = 0.5 * up; kick = 0.05; fluff = 0.3 * up + sh * 0.05;
  } else if (anim === 'swoop') { // nose down, feathers streaming, feet first; rotor windmills slowly. Eases in once, then holds
    const inn = 1 - Math.pow(1 - clamp(t / 0.22, 0, 1), 3);
    spin = t * 5.6; smear = 0.12; cone = 0.5 * inn; mode = 3; pitch = 0.5 * inn + 0.03 * W(3.1); roll = 0.07 * W(1.6); y = 0.02 * W(2.7); sq = -0.12 * inn + 0.02 * W(5);
    flap = 0.35 * W(9); flapA = 0.25; sweep = 0.95 * inn; browY = -0.022; browZ = 0.3; browF = 0.022; jaw = 0.32 * inn + 0.04 * W(6); feet = -1.0 * inn; kick = 0.08; fluff = -0.45 * inn + 0.09 * W(8);
  } else if (anim === 'stomped') { // squashed, rotor winds down, drops, flops, lies dizzy
    const T = 2.8, u = t % T, back = sstep(2.5, 2.8, u), hit = 0.3, a = Math.max(0, u - hit), end = [0, TAU + 0.7, TAU, TAU * 1.25][F.n] - hit * 14, turn = TAU / F.n; // stops with a gap between blades in front of the face
    spin = u < hit ? u * 14 : hit * 14 + end * (1 - Math.exp(-a * 14 / end)) + back * (turn - ((hit * 14 + end) % turn || turn) + (F.n === 2 ? turn : 0)); smear = u < hit ? 0.5 : 0.5 * Math.exp(-a * 9) + 0.5 * back; const fall = clamp((a - 0.14) / 0.3, 0, 1), down = fall * fall * 0.45, land = a - 0.44;
    const hop = land > 0 && land < 0.26 ? 0.09 * 4 * (land / 0.26) * (1 - land / 0.26) : 0; y = (-down + hop) * (1 - back);
    sq = a > 0 ? (0.42 * Math.exp(-a * 9) + (land > 0 ? 0.32 * K.jelly(land, 3.4, 6) + 0.1 : 0)) * (1 - back) : 0; cone = -0.75 * sstep(0.05, 0.6, a) * (1 - back) + (land > 0 ? 0.35 * K.jelly(land, 3, 5) * (1 - back) : 0);
    mode = a > 0 && back < 0.6 ? 4 : a > 0 ? 1 : 0; roll = 0.2 * sstep(0.1, 0.6, a) * (1 - back) + (land > 0 ? 0.06 * W(0.9) * (1 - back) : 0); yaw = 0.25 * sstep(0.1, 0.8, a) * (1 - back);
    flap = a > 0 ? mix(-1, 0, back) + (land > 0 ? 0.4 * K.jelly(land, 4, 5) : 0) : W(3.5); flapA = 0.5; browY = 0.02 * Math.min(1, a * 6) * (1 - back); browZ = -0.35 * Math.min(1, a * 6) * (1 - back); jaw = a > 0 ? 0.4 * (1 - back) : 0; feet = land > 0 ? -1.2 * (1 - back) : a > 0 ? 0.5 : 0; fluff = a > 0 ? (land > 0 ? 0.35 * K.jelly(land, 3, 4) - 0.1 : 0.5 * fall) * (1 - back) : 0; kick = 0;
  } else if (anim === 'bounced') { // Pip lands on the seed: it dips like a trampoline, the puff pancakes and springs back
    const T = 1.6, u = t % T, k = u < 0.12 ? Math.sin(u / 0.12 * Math.PI / 2) : K.jelly(u - 0.12, 2.6, 3.8), w = 1 - sstep(1.2, 1.6, u);
    y = -0.2 * k * w; sq = 0.36 * k * w; cone = -0.5 * K.jelly(Math.max(0, u - 0.05), 2.6, 3.4) * w * Math.min(1, u * 14); spin = t * 14 - 0; smear = 0.5 - 0.35 * Math.max(0, k * w); mode = u < 0.42 ? 1 : u < 0.8 ? 5 : 0; flap = u < 0.7 ? Math.sin(t * 50) : W(3.5); browY = 0.025 * w; jaw = 0.4 * Math.max(0, 1 - u * 1.6); fluff = 0.45 * K.jelly(Math.max(0, u - 0.08), 2.6, 3) * w; feet = 0.5 * k * w;
  } else { // hover: hangs from the rotor, bobbing; the body lags behind
    y = 0.045 * W(0.5 * heavy); pitch = 0.05 * W(0.5 * heavy, -0.18); roll = 0.06 * W(0.25 * heavy) + (L.blades === 1 ? 0.07 * W(1.5) : 0); yaw = 0.12 * W(0.25 * heavy, 0.2); sq = 0.022 * W(0.5 * heavy, 0.3); flap = Math.sin(t * 22 * heavy); mode = (t % 3.4) > 3.27 ? 1 : 0; browY = 0.006 * W(0.25); fluff = 0.08 * W(0.5 * heavy, -0.3); jaw = 0; feet = 0.12 * W(0.5 * heavy, -0.25);
  }
  if (group.userData.spin != null) spin = group.userData.spin;
  J.body.position.y += y; J.body.position.z += z; J.body.rotation.set(pitch, yaw, roll); K.squash(J.body, sq);
  J.stalk.scale.set(1 / (1 + sq * 0.4), 1 / (1 - sq * 0.5), 1 / (1 + sq * 0.4)); J.stalk.rotation.set(-pitch * 0.55, 0, -roll * 0.8);
  J.rotor.rotation.set(wob * Math.sin(t * 9), spin, wob * Math.cos(t * 9)); if (J.rotor2) J.rotor2.rotation.y = -spin + Math.PI;
  for (let i = 0; i < F.n * F.tiers; i++) { const a = (i % F.n) / F.n * TAU, b = J['blade' + i]; b.quaternion.setFromAxisAngle(V3(Math.sin(a), 0, Math.cos(a)), cone); }
  F.smears.forEach((m) => { m.visible = smear > 0.04; m.material.opacity = smear; m.scale.y = m.scale.x * (1 + cone * 5.5); });
  both((k, s) => {
    J['fin' + k].rotation.set(0, s * sweep, s * flap * flapA); J['brow' + k].position.y += browY; J['brow' + k].position.z += browF; J['brow' + k].rotation.z = s * browZ;
    J['ruff' + k].rotation.z = s * fluff; J['foot' + k].rotation.x = feet + kick * W(0.9, s * 0.16);
  });
  J.crest.rotation.x = -fluff * 0.7; J.tail.rotation.x = fluff * 0.8 + 0.06 * W(1); J.jaw.rotation.x = jaw;
  F.face.material.map = F.faces[mode]; for (const m of [F.fur, F.trim]) { m.material.emissiveIntensity = glow * 0.42; m.material.color.setRGB(1, 1 - 0.08 * glow, 1 - 0.72 * glow); }
  F.halo.visible = glow > 0.02; F.halo.material.opacity = 0.35 + 0.6 * glow; F.halo.scale.setScalar(1.35 + 0.18 * glow);
}

export default {
  id: 'enemy_flyer', label: 'Flit', family: 'Enemies', old: 'enemy_flyer',
  blurb: 'Still a teal puffball bird with a leaf propeller and pink fins. It now has real feather tufts, a fluffy white bib, tucked-up feet and a spinning sycamore seed growing from its head.',
  build, anims: ['hover', 'alert', 'swoop', 'stomped', 'bounced'], animate,
  hitbox: (opts = {}) => [
    { type: 'sphere', size: [0.38], pos: [0, 0.79, 0], note: 'the puff: touching it hurts' },
    { type: 'cylinder', size: [0.4, opts.size === 'xl' ? 0.42 : 0.26], pos: [0, 1.12, 0], bouncy: true, note: 'rotor and crown: land here to stomp it' },
  ],
  sizes: {
    s: { scale: 0.6, label: 'Tiny Flit', opts: {}, note: 'A chick: one blade, so it wobbles as it flies, with bigger eyes and hardly any ruff.' },
    l: { scale: 1.6, label: 'Big Flit', opts: {}, note: 'Three blades, a fuller ruff and crest, heavy brows. Bobs more slowly.' },
    xl: { scale: 2.5, label: 'Huge Flit', opts: {}, note: 'An old one: two autumn-coloured rotors turning opposite ways, half-closed eyes, big bib and long tail.' },
  },
  bounce: 'The rotor dips like a trampoline, the puff flattens and springs back, and the feathers and fins flap to catch up.',
  notes: 'Flies: the origin is on the ground under it and its toes hang 0.35 m above that, so place the origin 0.35 m (times its size) below where the feet should be. Joints: body (all tilting and squashing), rotor (rotation.y is the spin; rotor2 on the huge one turns the other way), blade0 and up (coning), finL, finR, browL, browR, ruffL, ruffR, crest, tail, jaw, footL, footR. To drive the spin from code set group.userData.spin to an angle; otherwise hover turns 14 rad/s, alert 42, swoop 5.6. Play swoop and stomped with t starting at 0 when the state starts; stomped hits at 0.3 s, is on the ground by 0.75 s and lies dizzy until 2.5 s, so remove it before then. The glow is on this copy only (own materials). The exclamation mark stays the one from the game. The rotor casts no shadow, so it does not flicker over the face.',
};
