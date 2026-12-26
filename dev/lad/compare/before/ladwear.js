// Lad in clothes from the shared wardrobe (successor/models/wardrobe). The garments are made for the gallery's rig; here they are hung on the
// game's own Lad: the same shapes on the same joints, with sleeves and trouser legs that bend with his soft limbs (ladrig.js).
//   wear = { hat: ['cap', '#ffcf33'], top: ['longcoat'], shoes: null, ... }   per slot: [garment, colour or list of colours], or null for nothing.
//   A slot that is left out keeps what he always wears. His own clothes (OWN) are the ones built into the model, in any colour.
// const undress = dressLad(pm, wear, skin)   PlayerModel._applyLook calls it; undress() takes everything off again.
import * as THREE from 'three';
import { lapCloth, figure, finer, hangs, slimLeg, LassCloth, HIS, SLIM, CUT } from './lass.js';
import { WARDROBE, together, BASE, bareArms } from '../../successor/models/wardrobe/index.js';

export const SLOTS = ['hat', 'face', 'neck', 'top', 'back', 'hands', 'bottom', 'legs', 'shoes'];
// his own clothes, and which colours of the model each one is
export const OWN = { hat: ['bobble', 'hat', 'hatDark', 'hatStripe', 'pom'], neck: ['scarf', 'scarf'], top: ['sweater', 'shirt'], hands: ['mittens', 'mitten'], bottom: ['shorts', 'shorts'], shoes: ['boots', 'boot'] };
const LASS_OWN = { ...OWN, bottom: ['bellskirt', 'shorts'] }; // Lass wears a skirt where he wears shorts
export const ownOf = (who) => (who === 'lass' ? LASS_OWN : OWN);
// clothes only she has: built into her model, so there is a name and a colour here and no shape. On Lad they stand for his own
const HERS = { bottom: { bellskirt: { label: 'Flared skirt', colours: ['#34449a'], hides: [], over: 0, leaves: ['legs'] } } };
// every garment one of them can choose in a slot, { id: garment }, the hero's own first
export const wardrobeOf = (slot, who) => ({ ...(who === 'lass' ? HERS[slot] : null), ...WARDROBE[slot] });
const BARE = { shoes: ['barefoot'], hands: ['mittens'] }; // with nothing on: bare feet and hands. Everything else shows his body and what is always worn underneath (BASE)
const S = 1.25, SKIN = '#ffcf9e', hex = (c) => new THREE.Color(c).getHex(), D = { hip: 0.345, neck: 0.755, shX: 0.205, shY: 0.655, a1: 0.11, a2: 0.1, hipX: 0.128, t1: 0.11, ankle: 0.115, head: 0.35 };

// the name of 'hat:cap' or 'outfit:knight' in a sentence. Outfits have their names in the level: `outfits` = settings.wardrobe.outfits
export function clothesName(key, outfits = null) {
  const [slot, ...rest] = String(key ?? '').split(':'), id = rest.join(':'); if (!id) return '?';
  if (slot === 'outfit') return 'the outfit \u201c' + (outfits?.[id]?.name || id) + '\u201d';
  const g = garmentOf(slot, id); return g ? 'the ' + g.label.toLowerCase() : id;
}
export const garmentOf = (slot, v) => { const id = Array.isArray(v) ? v[0] : v; return WARDROBE[slot]?.[id] || HERS[slot]?.[id] || null; };
// what is worn, tidied: only slots and garments there are. Anything else keeps his own
export function cleanWear(w) {
  if (!w || typeof w !== 'object') return null;
  const out = {}, col = (c) => (typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c) ? c : null);
  for (const slot of SLOTS) {
    const v = w[slot]; if (v === null) { out[slot] = null; continue; }
    if (!garmentOf(slot, v)) continue;
    const c = Array.isArray(v) ? v[1] : null; out[slot] = Array.isArray(c) ? [v[0], c.map(col)] : col(c) ? [v[0], c] : [Array.isArray(v) ? v[0] : v];
  }
  return Object.keys(out).length ? out : null;
}
// his own clothes only change colour: { shirt: 0x..., ... } for the model's palette
export function ownColours(wear, who) {
  const out = {}, own = ownOf(who);
  for (const slot in own) { const v = wear?.[slot], [id, ...keys] = own[slot]; if (Array.isArray(v) && v[0] === id && v[1]) [].concat(v[1]).forEach((c, i) => { if (c && keys[i]) out[keys[i]] = hex(c); }); }
  return out;
}
export const isOwn = (slot, v, who) => v === undefined || (Array.isArray(v) && (ownOf(who)[slot]?.[0] === v[0] || !!HERS[slot]?.[v[0]]));

const _ray = new THREE.Raycaster(), _from = new THREE.Vector3(), _in = new THREE.Vector3(0, 0, -1);
export function dressLad(pm, wear, skin = 0xffcf9e) {
  let slot = null; const lets = [], lass = pm.who === 'lass';
  const objs = [], geos = [], extras = [], mats = new Map(), hidden = [], parts = pm.wearParts || {}, skinC = '#' + new THREE.Color(skin).getHexString();
  const inner = (parent, y = 0, r = null) => { const g = new THREE.Group(); g.position.y = y; g.scale.setScalar(S); if (r) g.rotation.copy(r); parent.add(g); objs.push(g); return g; };
  const hand = (i) => { const g = inner(pm.mittens[i]); if (lass) g.scale.multiplyScalar(SLIM.hand); return g; }, foot = (i) => { const g = inner(pm.boots[i]); if (lass) { g.scale.x *= SLIM.foot; g.scale.z *= SLIM.foot; } return g; };
  const J = {}, joint = {
    hips: () => inner(pm.torso), spine: () => inner(pm.torso, 0.02 * S),
    handL: () => hand(0), handR: () => hand(1), footL: () => foot(0), footR: () => foot(1),
  };
  const limb = { armL: ['arm', 0], armR: ['arm', 1], legL: ['leg', 0], legR: ['leg', 1] };
  const hang = (mesh, y0, mat) => { // on her it takes her own skirt's place; on him it is the only thing that hangs
    if (!lass && !pm.hem) { pm.hem = new LassCloth(pm, S, HIS); lets.push(() => { pm.hem = null; }); }
    const cloth = pm.cloth || pm.hem;
    if (slot === 'bottom' && cloth.drapes.some((d) => objs.includes(d.mesh)) && cloth.under(mesh, y0)) { mesh.visible = false; return; }
    lets.push(cloth.hang(mesh, y0));
    if (!cloth.lapMat) { let m = mat; if (m.vertexColors) { m = pm._mat(mat.color.getHex()); mats.set('lap', m); } cloth.lapMat = m; lets.push(() => { cloth.lapMat = null; }); if (!lass) lap(m); } // the outer one: a coat before the skirt under it
    if (slot === 'top' && pm.skirt?.visible) { pm.skirt.visible = false; hidden.push(pm.skirt); }
  };
  const overBib = (mesh) => { // the button of her own sweater comes out over a bib, as it does on him
    const b = pm.badge, z = b.position.z, at = mesh.matrixWorld; let out = -1; mesh.updateMatrix(); mesh.matrixWorld = mesh.matrix; mesh.geometry.computeBoundingSphere();
    for (const y of [-0.04, 0, 0.04]) { _ray.set(_from.set(b.position.x, b.position.y + y, 1), _in); out = Math.max(out, _ray.intersectObject(mesh, false)[0]?.point.z ?? -1); }
    mesh.matrixWorld = at; if (out > z - 0.02) { b.position.z = out + 0.004; lets.push(() => { b.position.z = z; }); }
  };
  const lap = (mat) => { // his skirt over a folded leg, as hers is built in (ladkit.js)
    const l = D.hip - D.ankle; pm.lap = pm.limbs.leg.map((L) => { const geo = lapCloth(l, 1.18, 0.09); geo.scale(S, S, S); const o = new THREE.Mesh(geo, mat); o.castShadow = true; o.visible = false; geos.push(geo); objs.push(o); L.mesh.parent.add(o); L.wear(o); extras.push([L, o]); return o; }); lets.push(() => { pm.lap = null; });
  };
  const P = {
    D, J: new Proxy(J, { get: (o, k) => (limb[k] ? k : o[k] ||= joint[k]?.() || k) }), // arms and legs by name: their shapes go to the soft limbs
    G: { get H() { return J.H ||= inner(pm.head, pm.headFit.y); }, get hat() { if (!J.hat) { J.hat = inner(pm.head, pm.hat.position.y, pm.hat.rotation); J.hat.position.copy(pm.hat.position); J.hat.rotation.x = -0.17; } return J.hat; } },
    each(fn) { fn('L', -1); fn('R', 1); },
    add(geo, mat, parent, { p, r, s } = {}) {
      const key = mat.uuid + !!geo.attributes.color; let m = mats.get(key);
      if (!m) { m = pm._mat(mat.color.getHex(), mat.map ? { map: mat.map } : undefined); m.vertexColors = !!geo.attributes.color; m.side = mat.side; mats.set(key, m); }
      const mesh = new THREE.Mesh(geo, m); mesh.castShadow = true; geos.push(geo); objs.push(mesh);
      if (typeof parent === 'string') { // a sleeve or a trouser leg
        const [kind, i] = limb[parent], L = pm.limbs[kind][i], k = lass && kind === 'arm' ? SLIM.arm : 1; if (lass && kind === 'leg') slimLeg(geo); geo.scale(S * k, S, S * k); L.mesh.parent.add(mesh); L.wear(mesh); extras.push([L, mesh]); return mesh;
      }
      if (p) mesh.position.copy(p); if (r) mesh.rotation.set(...r); if (s) mesh.scale.set(...s);
      parent.add(mesh);
      if (lass && p && parent === J.spine && p.z > 0.15) mesh.position.z += 0.03 - CUT.front; // buttons and badges sit on her front
      if (!p && (parent === J.spine || parent === J.hips)) { // round the body: fitted to her figure, and what reaches below the hips hangs and opens for the legs
        const y0 = parent === J.spine ? 0.02 : 0, open = !P.base && hangs(geo, y0); if (open) finer(geo, y0);
        if (lass) { figure(geo, y0); if (slot === 'bottom' && P.over > 1 && hangs(geo, y0)) geo.scale(0.94, 1, 0.94); if (y0 && slot === 'bottom') { geo.scale(1.06, 1, 1.06); const q = geo.attributes.position; for (let i = 0; i < q.count; i++) q.setZ(i, q.getZ(i) + 0.03 * Math.min(1, Math.max(0, q.getZ(i) / 0.08))); } } // a bib stays over the shirt
        if (open) hang(mesh, y0, m);
        if (lass && y0 && slot === 'bottom') overBib(mesh);
      }
      return mesh;
    },
  };
  together(P, { top: garmentOf('top', wear.top), neck: wear.neck || (wear.neck === undefined && pm.scarfRing.visible), bottom: garmentOf('bottom', wear.bottom) || (wear.bottom === null ? null : garmentOf('bottom', ownOf(pm.who).bottom)) });
  // where nothing covers it, the body and what is always worn under everything. Her shorts and legs are built in, because her skirt shows them
  const hide = (list) => { for (const o of list || []) if (o.visible) { o.visible = false; hidden.push(o); } }, chest = () => { BASE.body(P, skinC); if (lass) BASE.top(P); };
  for (slot of SLOTS) {
    let v = wear[slot]; if (isOwn(slot, v, pm.who)) continue;
    hide(parts[slot]);
    if (v === null) { if (slot === 'top') chest(); if (slot === 'bottom') { hide(parts.under); P.base = true; if (lass) BASE.briefs(P, skinC); else BASE.shorts(P, skinC); P.base = false; } v = BARE[slot]; if (!v) continue; if (slot === 'hands') v = ['mittens', skinC]; }
    const g = garmentOf(slot, v), given = [].concat(v[1] || []); if (!g) continue; if (slot === 'bottom') { if (P.trousers) hide(parts.under); else if (!lass) BASE.shorts(P, skinC); } if (slot === 'top') { if (g.leaves.includes('body')) chest(); else if (g.leaves.includes('arms')) bareArms(P, skinC); }
    try { g(P, g.colours.map((c, i) => given[i] || (c === SKIN ? skinC : c))); } catch (e) { console.error('[wear ' + slot + ' ' + v[0] + ']', e); }
  }
  return () => {
    for (const off of lets) off(); for (const [L, m] of extras) L.unwear(m); for (const o of objs) o.removeFromParent(); for (const g of geos) g.dispose();
    for (const m of mats.values()) { const i = pm.mats.indexOf(m); if (i >= 0) pm.mats.splice(i, 1); m.dispose(); } for (const o of hidden) o.visible = true;
  };
}
