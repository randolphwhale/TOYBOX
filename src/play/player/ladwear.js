// Lad in clothes from the shared wardrobe (successor/models/wardrobe). The garments are made for the gallery's rig; here they are hung on the
// game's own Lad: the same shapes on the same joints, with sleeves and trouser legs that bend with his soft limbs (ladrig.js).
//   wear = { hat: ['cap', '#ffcf33'], top: ['longcoat'], shoes: null, ... }   per slot: [garment, colour or list of colours], or null for nothing.
//   A slot that is left out keeps what he always wears. His own clothes (OWN) are the ones built into the model, in any colour.
// const undress = dressLad(pm, wear, skin)   PlayerModel._applyLook calls it; undress() takes everything off again.
import * as THREE from 'three';
import { WARDROBE, together } from '../../successor/models/wardrobe/index.js';

export const SLOTS = ['hat', 'face', 'neck', 'top', 'back', 'hands', 'bottom', 'shoes'];
// his own clothes, and which colours of the model each one is
export const OWN = { hat: ['bobble', 'hat', 'hatDark', 'hatStripe', 'pom'], neck: ['scarf', 'scarf'], top: ['sweater', 'shirt'], hands: ['mittens', 'mitten'], bottom: ['shorts', 'shorts'], shoes: ['boots', 'boot'] };
const BARE = { top: ['tee'], shoes: ['barefoot'], hands: ['mittens'], bottom: ['shorts'] }; // with nothing on: the plain clothes underneath, bare feet and hands
const S = 1.25, SKIN = '#ffcf9e', hex = (c) => new THREE.Color(c).getHex(), D = { hip: 0.345, neck: 0.755, shX: 0.205, shY: 0.655, a1: 0.11, a2: 0.1, hipX: 0.128, t1: 0.11, ankle: 0.115, head: 0.35 };

// the name of 'hat:cap' or 'outfit:knight' in a sentence. Outfits have their names in the level: `outfits` = settings.wardrobe.outfits
export function clothesName(key, outfits = null) {
  const [slot, ...rest] = String(key ?? '').split(':'), id = rest.join(':'); if (!id) return '?';
  if (slot === 'outfit') return 'the outfit \u201c' + (outfits?.[id]?.name || id) + '\u201d';
  const g = WARDROBE[slot]?.[id]; return g ? 'the ' + g.label.toLowerCase() : id;
}
export const garmentOf = (slot, v) => WARDROBE[slot]?.[Array.isArray(v) ? v[0] : v] || null;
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
export function ownColours(wear) {
  const out = {};
  for (const slot in OWN) { const v = wear?.[slot], [id, ...keys] = OWN[slot]; if (Array.isArray(v) && v[0] === id && v[1]) [].concat(v[1]).forEach((c, i) => { if (c && keys[i]) out[keys[i]] = hex(c); }); }
  return out;
}
export const isOwn = (slot, v) => v === undefined || (Array.isArray(v) && OWN[slot]?.[0] === v[0]);

export function dressLad(pm, wear, skin = 0xffcf9e) {
  const objs = [], geos = [], extras = [], mats = new Map(), hidden = [], parts = pm.wearParts || {}, skinC = '#' + new THREE.Color(skin).getHexString();
  const inner = (parent, y = 0, r = null) => { const g = new THREE.Group(); g.position.y = y; g.scale.setScalar(S); if (r) g.rotation.copy(r); parent.add(g); objs.push(g); return g; };
  const J = {}, joint = {
    hips: () => inner(pm.torso), spine: () => inner(pm.torso, 0.02 * S),
    handL: () => inner(pm.mittens[0]), handR: () => inner(pm.mittens[1]), footL: () => inner(pm.boots[0]), footR: () => inner(pm.boots[1]),
  };
  const limb = { armL: ['arm', 0], armR: ['arm', 1], legL: ['leg', 0], legR: ['leg', 1] };
  const P = {
    D, J: new Proxy(J, { get: (o, k) => (limb[k] ? k : o[k] ||= joint[k]?.() || k) }), // arms and legs by name: their shapes go to the soft limbs
    G: { get H() { return J.H ||= inner(pm.head, pm.headFit.y); }, get hat() { if (!J.hat) { J.hat = inner(pm.head, pm.hat.position.y, pm.hat.rotation); J.hat.position.copy(pm.hat.position); J.hat.rotation.x = -0.17; } return J.hat; } },
    each(fn) { fn('L', -1); fn('R', 1); },
    add(geo, mat, parent, { p, r, s } = {}) {
      const key = mat.uuid + !!geo.attributes.color; let m = mats.get(key);
      if (!m) { m = pm._mat(mat.color.getHex(), mat.map ? { map: mat.map } : undefined); m.vertexColors = !!geo.attributes.color; m.side = mat.side; mats.set(key, m); }
      const mesh = new THREE.Mesh(geo, m); mesh.castShadow = true; geos.push(geo); objs.push(mesh);
      if (typeof parent === 'string') { // a sleeve or a trouser leg
        const [kind, i] = limb[parent], L = pm.limbs[kind][i]; geo.scale(S, S, S); L.mesh.parent.add(mesh); L.wear(mesh); extras.push([L, mesh]); return mesh;
      }
      if (p) mesh.position.copy(p); if (r) mesh.rotation.set(...r); if (s) mesh.scale.set(...s);
      parent.add(mesh); return mesh;
    },
  };
  together(P, { top: garmentOf('top', wear.top), neck: wear.neck || (wear.neck === undefined && pm.scarfRing.visible) });
  for (const slot of SLOTS) {
    let v = wear[slot]; if (isOwn(slot, v)) continue;
    for (const o of parts[slot] || []) if (o.visible) { o.visible = false; hidden.push(o); }
    if (v === null) { v = BARE[slot]; if (!v) continue; if (slot === 'hands') v = ['mittens', skinC]; if (slot === 'bottom') v = null; }
    if (!v) { for (const o of parts[slot] || []) o.visible = true; continue; } // his shorts always stay on
    const g = garmentOf(slot, v), given = [].concat(v[1] || []); if (!g) continue;
    try { g(P, g.colours.map((c, i) => given[i] || (c === SKIN ? skinC : c))); } catch (e) { console.error('[wear ' + slot + ' ' + v[0] + ']', e); }
  }
  return () => {
    for (const [L, m] of extras) L.unwear(m); for (const o of objs) o.removeFromParent(); for (const g of geos) g.dispose();
    for (const m of mats.values()) { const i = pm.mats.indexOf(m); if (i >= 0) pm.mats.splice(i, 1); m.dispose(); } for (const o of hidden) o.visible = true;
  };
}
