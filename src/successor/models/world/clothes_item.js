// Clothes: a pickup that gives Pip one piece of clothing, or a whole outfit. It always shows the real garment, made by the wardrobe itself
// (models/wardrobe), in the colours it will have on him.
//   build({ gives: 'hat:cap', colours: '#ffcf33' or ['#fffaf0', '#2f6fe8'] })     one garment; colours left out = the garment's own
//   build({ gives: 'outfit:farmer' })  or  build({ gives: { hat: ['cap', '#ff0000'], top: ['sweater'], ... } })     an outfit: a list name or a wear record
// The idea: clothes nobody is in hang on a hanger. Everything but hats hangs from the same wooden hanger with a big steel hook, hats sit on a
// short stand of the same wood, and an outfit is both together: a small coat stand. Clothes hang flat and side by side, so nothing looks like a person.
// Openings (neck, hem, sleeves, inside of a hat) are painted dark, and open ends are closed, so nobody can look through a garment.
import * as K from '../kit.js';
import { Model, lathe, tube, turnUV, skinGrid, smooth } from '../worldkit.js';
import { WARDROBE, OUTFITS } from '../wardrobe/index.js';
import { woodMat, steel } from './_plain.js';
const { THREE, V3, mix, sstep } = K;
const D = { hip: 0.345, neck: 0.755, shX: 0.205, shY: 0.655, a1: 0.11, a2: 0.1, hipX: 0.128, t1: 0.11, ankle: 0.115, head: 0.35 };
const SKIN = '#ffcf9e', NONE = '#010203'; // NONE marks a shape that is not wanted
const LEAVE_OUT = { skirt: [1] }; // colours of parts that make no sense empty: the tights under a skirt (skin is always left out)
const cloth = () => K.mat('#ffffff', { vertexColors: true }), satin = () => K.mat('#ffffff', { vertexColors: true, finish: 'satin' });

// ---------- a garment without anyone in it
function rig(pose = {}) {
  const J = {}, all = [], j = (n, p, x, y, z) => { const o = new THREE.Object3D(); o.position.set(x, y, z); p?.add(o); all.push(o); return (J[n] = o); };
  j('hips', null, 0, 0, 0); j('spine', J.hips, 0, 0.02, 0); j('head', J.spine, 0, D.neck - D.hip - 0.02, 0);
  for (const [s, k] of [[-1, 'L'], [1, 'R']]) {
    j('arm' + k, J.spine, s * D.shX, D.shY - D.hip - 0.02, 0); j('fore' + k, J['arm' + k], 0, -D.a1, 0); j('hand' + k, J['fore' + k], 0, -D.a2, 0);
    j('leg' + k, J.hips, s * D.hipX, 0, 0); j('shin' + k, J['leg' + k], 0, -D.t1, 0); j('foot' + k, J['shin' + k], 0, -(D.hip - D.t1 - D.ankle), 0);
  }
  const H = j('H', J.head, 0, D.head, 0), hat = j('hat', H, 0, 0.165 * 1.081, -0.015);
  J.hips.updateMatrixWorld(true); const rest = new Map(all.map((o) => [o, o.matrixWorld.clone()]));
  for (const [q, s] of [['L', -1], ['R', 1]]) {
    for (const k of ['arm', 'fore']) if (pose[k]) J[k + q].rotation.set(pose[k][0], 0, s * pose[k][1]);
    if (pose.arm) J['arm' + q].position.y -= 0.025; // so that no shoulder shows beside a collar
    if (pose.spread) for (const k of ['leg', 'arm']) J[k + q].position.x += s * pose.spread; if (pose.yaw) J['foot' + q].rotation.y = J['hand' + q].rotation.y = s * pose.yaw;
  }
  J.hips.updateMatrixWorld(true); return { J, G: { H, hat }, rest };
}
// open edges -> loops of points
function openLoops(g) {
  const P = g.attributes.position, id = new Map(), at = [], key = (i) => { const k = [P.getX(i), P.getY(i), P.getZ(i)].map((x) => Math.round(x * 2e4)).join(); if (!id.has(k)) { id.set(k, at.length); at.push(V3().fromBufferAttribute(P, i)); } return id.get(k); };
  const E = new Map(); for (let i = 0; i < P.count; i += 3) { const t = [key(i), key(i + 1), key(i + 2)]; for (let k = 0; k < 3; k++) { const a = t[k], b = t[(k + 1) % 3]; if (a !== b) { const r = b + '_' + a; E.has(r) ? E.delete(r) : E.set(a + '_' + b, [b, a]); } } }
  const next = new Map(E.values()), out = []; while (next.size) { const [a0] = next.keys(), l = []; let a = a0; while (next.has(a)) { l.push(at[a]); const b = next.get(a); next.delete(a); a = b; } if (l.length > 2 && new THREE.Box3().setFromPoints(l).getSize(V3()).length() > 0.03) out.push(l); } return out;
}
const inside = (c) => [c.r * 0.2 + 0.012, c.g * 0.16 + 0.006, c.b * 0.22 + 0.02];
function garment(slot, id, colours, pose, flat = 1) {
  const fn = WARDROBE[slot]?.[id], R = rig(pose), parts = [[], []]; if (!fn) return null; const given = [].concat(colours || []), J = R.J, limb = new Set(['armL', 'armR', 'legL', 'legR'].map((k) => J[k]));
  const P = { D, J, G: R.G, each(f) { f('L', -1); f('R', 1); }, add(geo, mat, parent, { p, r, s, bones, ys, blend = 0.05 } = {}) {
    if (mat.color.getHexString() === NONE.slice(1)) return; const g = geo.index ? geo.toNonIndexed() : geo.clone(), pos = g.attributes.position, nor = g.attributes.normal, n = pos.count, old = g.attributes.color, col = [], v = V3(), c = new THREE.Color();
    const up = slot === 'shoes' || slot === 'hands' ? [1] : slot === 'hat' || limb.has(parent) ? [-1] : slot === 'face' ? [] : [1, -1];
    for (let i = 0; i < n; i += 3) { const y = pos.getY(i), end = up.includes(Math.sign(nor.getY(i))) && Math.abs(nor.getY(i)) > 0.99 && [1, 2].every((k) => Math.abs(pos.getY(i + k) - y) < 1e-4);
      for (let k = 0; k < 3; k++) { c.copy(mat.color); if (old) c.multiply({ r: old.getX(i + k), g: old.getY(i + k), b: old.getZ(i + k) }); col.push(...(end ? inside(c) : [c.r, c.g, c.b])); } }
    const loops = openLoops(g), leg = parent === J.legL || parent === J.legR, P3 = [...pos.array], N3 = [...nor.array];
    if (leg) for (let i = n - 3; i >= 0; i -= 3) if ([0, 1, 2].every((k) => nor.getY(i + k) > 0.99)) for (const a of [P3, N3, col]) a.splice(i * 3, 9); // the lid of a trouser leg, inside the waist c.copy(mat.color); if (old) c.multiply({ r: old.getX(0), g: old.getY(0), b: old.getZ(0) });
    const band = slot === 'hat' && loops.length === 2 && !leg, face = (q, k) => { const u = q[1].clone().sub(q[0]).cross(q[2].clone().sub(q[0])).normalize(); for (const w of q) { P3.push(w.x, w.y, w.z); N3.push(u.x, u.y, u.z); col.push(...k); } };
    if (loops.length === 1 || leg || band) for (const l of loops) { const m = l.reduce((a, q) => a.add(q), V3()).divideScalar(l.length); if (band && loops.some((o) => o[0].y > l[0].y + 1e-3)) continue; l.forEach((a, i) => { const e = l[(i + 1) % l.length]; // an open end gets a dark floor; a hat's ribbon only a narrow lip, so nothing shows behind it
      if (!band) return face([a, e, m], inside(c)); const a2 = a.clone().lerp(m, 0.08), e2 = e.clone().lerp(m, 0.08); a2.y = a.y; e2.y = e.y; face([a, e, e2], [c.r, c.g, c.b]); return face([a, e2, a2], [c.r, c.g, c.b]); }); }
    parent.updateWorldMatrix(true, false); const M = parent.matrixWorld.clone().multiply(new THREE.Matrix4().compose(p || V3(), new THREE.Quaternion().setFromEuler(new THREE.Euler(...(r || [0, 0, 0]))), s ? V3(...s) : V3(1, 1, 1)));
    const B = bones?.map((b) => b.matrixWorld.clone().multiply(R.rest.get(b).clone().invert()).multiply(R.rest.get(bones[0]))), w = V3();
    for (let i = 0; i < P3.length; i += 3) { v.fromArray(P3, i); if (B) { let a = 0; const y = v.y; for (let k = 1; k < ys.length; k++) if (y < ys[k] + blend) a = k; const t = a ? sstep(ys[a] + blend, ys[a] - blend, y) : 1; w.copy(v).applyMatrix4(B[a]); if (a && t < 1) w.lerp(v.clone().applyMatrix4(B[a - 1]), 1 - t); v.fromArray(N3, i).transformDirection(B[t > 0.5 || !a ? a : a - 1]).toArray(N3, i); w.toArray(P3, i); } else { v.applyMatrix4(M).toArray(P3, i); v.fromArray(N3, i).applyMatrix3(new THREE.Matrix3().getNormalMatrix(M)).normalize().toArray(N3, i); } }
    const o = new THREE.BufferGeometry(); for (const [k, a] of [['position', P3], ['normal', N3], ['color', col]]) o.setAttribute(k, new THREE.Float32BufferAttribute(a, 3)); o.setAttribute('uv', new THREE.Float32BufferAttribute(P3.length / 3 * 2, 2)); parts[mat.userData.opts?.finish === 'satin' ? 1 : 0].push(o);
  } };
  fn(P, fn.colours.map((c, i) => (c === SKIN || LEAVE_OUT[id]?.includes(i) ? NONE : given[i] || c)), 1);
  if (slot === 'hands') for (const k of 'LR') P.add(K.loft([[-0.045, 0.06, 0.06], [-0.03, 0.085, 0.078], [0.03, 0.085, 0.078]], { seg: 10, rings: 2 }), K.mat([].concat(colours || fn.colours)[0]), J['hand' + k]); // the cuff, as on Pip's own mittens
  if (id === 'cap') P.add(K.loft([[-0.055, 0.34, 0.334], [-0.045, 0.37, 0.364], [0.05, 0.37, 0.364]], { seg: 13, rings: 1 }), K.mat('#' + new THREE.Color([].concat(colours || fn.colours)[0]).multiplyScalar(0.45).getHexString()), J.hat); // a dark inner band: without a head in it there is a gap between dome and peak
  const box = new THREE.Box3(), list = []; parts.forEach((l, i) => { for (const g of l) { if (flat !== 1) g.scale(1, 1, flat); g.computeBoundingBox(); box.union(g.boundingBox); list.push([g, i ? satin() : cloth()]); } });
  return { list, box };
}

// ---------- the holders: honey wood and steel
const HOOK = 0.03, STEEL = () => steel(), LEAN = 0.38; // LEAN: how fast a hanger's arms fall
// `lo`: cut coarser, for an outfit, where everything is smaller and there are two hangers
const hook = (lo) => tube([[0, -0.03, 0], [0, 0.05, 0], [0.055, 0.105, 0], [0.105, 0.18, 0], [0.075, 0.262, 0], [0, 0.29, 0], [-0.075, 0.262, 0], [-0.1, 0.2, 0]], HOOK, HOOK, { seg: lo ? 5 : 6, rings: lo ? 9 : 10, up: V3(0, 0, 1) });
// the wood: one bar with cut corners that thins and falls toward both ends, in facets so that it looks cut and not modelled in clay
const BAR = [-1, -0.965, -0.6, -0.25, 0, 0.25, 0.6, 0.965, 1], CUT = [[1, 0.45], [0.55, 1], [-0.55, 1], [-1, 0.45], [-1, -0.45], [-0.55, -1], [0.55, -1], [1, -0.45]];
const arms = (w) => smooth(skinGrid(8, BAR.length - 1, (u, v) => { const x = BAR[Math.round(v * (BAR.length - 1))], a = Math.abs(x), [z, y] = CUT[Math.round(u * 8) % 8], f = (Math.hypot(a, 0.15) - 0.15) / 0.861, k = a === 1 ? 0.6 : 1; return V3(x * w, -0.035 - 0.165 * f + y * mix(0.055, 0.036, a) * k, z * 0.04 * k); }, { capA: true, capB: true }).toNonIndexed(), 0.75);
const stub = () => lathe([[0, -0.1], [0.055, -0.1], [0.045, 0.02], [0, 0.02]], { seg: 10, fillet: 0.015, steps: 1 });
const clip = (deep, lo) => (lo ? new THREE.BoxGeometry(0.09, 0.2, deep) : K.rbox(0.09, 0.2, deep, 0.022, 1)).translate(0, 0.1, 0);
const mitre = (g, fn) => { const p = g.attributes.position, v = V3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); fn(v); p.setXYZ(i, v.x, v.y, v.z); } return K.smooth(g); };
const bounds = (l) => { const b = new THREE.Box3(), q = new THREE.Box3(), M = new THREE.Matrix4(); for (const it of l) { it.g.computeBoundingBox(); M.compose(V3(...it.p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...(it.r || [0, 0, 0]), 'YXZ')), V3(it.s, it.s, it.s)); b.union(q.copy(it.g.boundingBox).applyMatrix4(M)); } return b; };
// things hung together: a list of { g, mat, p, s, r }
const add = (l, g, mat, p = [0, 0, 0], s = 1, r) => l.push({ g, mat, p, s, r });
const wear = (l, G, p, s, r) => { for (const [g, mat] of G.list) add(l, g, mat, p, s, r); };

// Pip's own scarf has two tails with a yellow band; the wardrobe's garment is only the ring, because on him the tails are part of his model
const TAIL = '#ffd23f';
function tails(l, c, k, y, z, lean) {
  for (const [x, len, r] of [[0.066, 0.34, 0.07], [-0.066, 0.26, -0.08]]) { let a = 0; for (const [b, col] of [[0.7, c], [0.84, TAIL], [1, c]]) { const w = (t) => mix(0.05, 0.068, t); add(l, K.tint(K.loft([[-len * b, w(b), 0.024, 0, 3.4], [-len * a, w(a), 0.024, 0, 3.4]], { seg: 8, rings: 1, capA: b === 1, capB: a === 0 }), () => col), cloth(), [x * k, y, z], k, [lean, 0, r]); a = b; } }
}
const HANG = { arm: [0.03, 0.36], fore: [-0.05, -0.2] };
// one garment on its hanger, the hanger's neck at the origin
function hung(slot, id, colours, size = 1, neck = null, lo = false) {
  const l = [], G = garment(slot, id, colours, slot === 'top' ? HANG : { spread: slot === 'shoes' ? 0.075 : slot === 'hands' ? -0.045 : 0, yaw: slot === 'shoes' ? 0.75 : slot === 'hands' ? -1.35 : 0 }, slot === 'top' ? 0.8 : /dungarees/.test(id) ? 0.75 : 1); if (!G) return l;
  const S = G.box.getSize(V3()), top = G.box.max.y;
  if (!G.list.length) add(l, arms(0.42), woodMat());
  else if (slot === 'top') { const k = Math.min(1.3, 0.72 / S.y) * size; add(l, stub(), woodMat()); wear(l, G, [0, -0.43 * k, 0], k);
    if (neck) { const N = garment('neck', neck[0], neck[1], {}, 0.86); wear(l, N, [0, -0.43 * k, 0], k); if (neck[0] === 'scarf') tails(l, [].concat(neck[1] || WARDROBE.neck.scarf.colours)[0], k, -0.035 * k, 0.14 * k, -0.38); } }
  else if (slot === 'neck') { const k = 1.75 * size; for (const [g] of G.list) mitre(g, (v) => { v.y -= LEAN * Math.max(0, Math.abs(v.x) - 0.05); }); add(l, arms(0.42), woodMat()); wear(l, G, [0, -(D.neck - D.hip - 0.045) * k, 0], k); if (id === 'scarf') tails(l, [].concat(colours || WARDROBE.neck.scarf.colours)[0], k, 0, 0.15 * k, 0); }
  else if (slot === 'face') { add(l, arms(0.5), woodMat(), [0, 0, 0], 1.15 * size); wear(l, G, [0, -0.905 * 1.15 * size, -0.2 * size], 1.15 * size); }
  else if (/dungarees/.test(id)) { const k = 1.4 * size; add(l, arms(0.34), woodMat()); wear(l, G, [0, (id === 'bibdungarees' ? -0.09 : -0.05) * size - 0.374 * k, 0], k); }
  else { // held by two clips, so its top is pressed flat
    const k = Math.min(0.88 / S.x, 0.48 / S.y) * size, x = { bottom: 0.2, shoes: 0.203 * k, hands: 0.16 * k }[slot], y = -0.08 - LEAN * x; // y: just inside the wood's lower edge
    if (slot !== 'shoes') { const h = slot === 'hands' ? 0.1 : 0.2; for (const [g] of G.list) mitre(g, (v) => { v.z *= mix(1, slot === 'hands' ? 0.45 : 0.24, sstep(top - h, top - h * 0.2, v.y)); }); }
    add(l, arms(0.42), woodMat()); for (const s of [-1, 1]) add(l, clip(slot === 'bottom' ? 0.22 : slot === 'hands' ? 0.17 : 0.11, lo), STEEL(), [s * x, y - 0.18, 0]); wear(l, G, [0, y - 0.13 - top * k, 0], k);
  }
  add(l, hook(lo), STEEL()); return l;
}
const into = (m, node, l, [x, y, z] = [0, 0, 0], s = 1) => { for (const q of l) m.add(q.g, q.mat, { in: node, p: [q.p[0] * s + x, q.p[1] * s + y, q.p[2] * s + z], r: q.r, s: q.s * s }); };
const round = (p, seg = 16) => turnUV(lathe(p, { seg, fillet: 0.014, steps: 1, cos: 0.8 })); // turned wood: the grain runs round
const foot = (r) => round([[0, 0], [r, 0], [r, 0.08], [0, 0.08]]);
const turned = (y, lid) => turnUV(lathe([[0, 0], [0.275, 0], [0.265, 0.06], [0.095, 0.1], [0.19, y - 0.045], [0.2, y], ...(lid ? [[0, y]] : [])], { seg: 13, fillet: 0, steps: 0, cos: 0.6 })); // without a lid where the hat covers its top
const post = (y) => lathe([[0.05, 0.07], [0.042, y]], { seg: 8 });

const peg = (s, x, y) => tube([[0, y, 0], [s * (x - 0.1), y, 0], [s * x, y + 0.02, 0], [s * (x + 0.05), y + 0.09, 0]], 0.035, 0.035, { seg: 6, rings: 6, up: V3(0, 0, 1) }); // turned up at its tip, x is where a hook hangs
function single(m, slot, id, colours) {
  if (slot === 'hat') { // hats sit on a short turned stand, too wide at the top and too low to pass for a stalk
    const G = garment(slot, id, colours); if (!G) return; const S = G.box.getSize(V3()), C = G.box.getCenter(V3()), k = Math.min(0.95 / Math.max(S.x, S.z), 0.62 / S.y), y = 0.3, open = WARDROBE.hat[id].hides.includes('sides'); // helmets reach down past the stand
    m.add(turned(open ? y + 0.24 * S.y * k : y + 0.07, id !== 'cap'), woodMat());
    into(m, m.node('spin', [0, y, 0]), G.list.map(([g, mat]) => ({ g, mat, p: [0, -G.box.min.y * k, -C.z * k], s: k }))); return;
  }
  const l = hung(slot, id, colours); if (!l.length) return; const b = bounds(l), mid = (b.min.y + b.max.y) / 2; into(m, m.node('spin', [0, 0.17 + mid - b.min.y, 0]), l, [0, -mid, 0]);
}
function outfit(m, w) { // a whole outfit: a small coat stand with everything on it
  const n = m.node('spin'), H = 1.1, PEG = 0.97, get = (s) => (w[s] && WARDROBE[s]?.[[].concat(w[s])[0]] ? [].concat([[].concat(w[s])[0]], [Array.isArray(w[s]) ? w[s][1] : null]) : null), wood = woodMat();
  m.add(foot(0.4), wood); let up = H;
  const side = (slot, s, k, neck) => { const v = get(slot); let x = 0.24; if (v) { const l = hung(slot, v[0], v[1], 1, neck, true), b = bounds(l); x = Math.max(x, 0.07 + Math.max(b.max.x, -b.min.x) * k); into(m, n, l, [s * x, PEG + 0.05 - 0.29 * k, 0], k); }
    m.add(peg(s, x, PEG), wood, { in: n }); };
  side('top', 1, 0.72, get('neck')); side('bottom', -1, 0.7);
  const plain = (slot, pose, p, k, r) => { const v = get(slot); if (!v) return null; const G = garment(slot, v[0], v[1], pose); into(m, n, G.list.map(([g, mat]) => ({ g, mat, r, s: k, p: p(G.box) }))); return G; };
  plain('shoes', { spread: 0.03, yaw: 0.3 }, (b) => [0, 0.08 - b.min.y, 0.12], 1);
  plain('hands', { spread: -0.045 }, () => [0, 0.175, -0.17], 0.9, [Math.PI / 2, 0, 0]);
  plain('face', {}, () => [-0.14 + 0.805 * 0.55, PEG + 0.045 - 0.4 * 0.55, -0.1], 0.55, [0, 0, Math.PI / 2]);
  const hat = get('hat') && garment('hat', ...get('hat'));
  if (hat) { const S = hat.box.getSize(V3()), C = hat.box.getCenter(V3()), k = Math.min(0.62 / Math.max(S.x, S.z), 0.44 / S.y); up += S.y * k * 0.35; into(m, n, hat.list.map(([g, mat]) => ({ g, mat, p: [0, H - hat.box.min.y * k, -C.z * k], s: k }))); } else m.add(K.ball(0.075, 0.075, 0.075, 10), wood, { in: n, p: [0, H, 0] });
  m.add(post(up), wood, { in: n });
}
function build({ gives, colours = null } = {}) {
  gives ||= 'hat:cap'; const m = new Model(), w = typeof gives !== 'string' ? gives : gives.startsWith('outfit:') ? OUTFITS[gives.slice(7)] : null;
  if (w) outfit(m, w); else single(m, ...gives.split(':'), colours);
  return m.done({ ao: 0.3, ground: false });
}
const isOutfit = (gives) => typeof gives === 'object' && !!gives || typeof gives === 'string' && gives.startsWith('outfit:');
const one = (label, gives, colours) => ({ label, opts: { gives, ...(colours && { colours }) } });
export default {
  id: 'clothes_item', label: 'Clothes', family: 'Items', size: [0.9, 1, 0.9], build,
  animate(g, t, { gives } = {}) {
    gives ||= 'hat:cap'; const n = g.getObjectByName('spin'); if (!n) return; n.userData.y ??= n.position.y; const all = isOutfit(gives), stands = all || gives.startsWith('hat:');
    n.rotation.y = 0.35 + t * (all ? 0.9 : 1.4); n.position.y = n.userData.y + (stands ? 0 : Math.sin(t * 2.2) * 0.04);
  },
  variants: [one('Cap', 'hat:cap'), one('Sweater', 'top:sweater'), one('Shorts', 'bottom:shorts'), one('Dungarees', 'bottom:bibdungarees'), one('Boots', 'shoes:boots'), one('Mittens', 'hands:mittens'), one('Scarf', 'neck:scarf'), one('Glasses', 'face:roundglasses'), one('Plumed helmet', 'hat:plumehelmet'), one("Pip's outfit", 'outfit:pip'), one("Nan's outfit", 'outfit:nan')],
  hitbox: ({ gives } = {}) => [isOutfit(gives) ? { type: 'cylinder', size: [0.75, 1.5], sensor: true, note: 'collect it by touching' } : { type: 'cylinder', size: [0.55, 1.2], sensor: true, note: 'collect it by touching, the same as other pickups' }],
  notes: 'Node "spin" holds what turns and bobs; a hat\'s round stand and the foot of a coat stand stay outside it. Hanging garments float 0.17 m above the ground and bob 4 cm; what stands on the ground only turns. '
    + 'Nothing is hidden or renamed in the wardrobe: a new garment works here by itself, and one that hangs badly gets a line in hung(). Bare feet are not a garment to give, so shoes:barefoot shows an empty hanger.',
};
