import * as THREE from 'three';
import { buildTree, buildBush, buildHideout, raise, LEAF, BARK } from '../successor/models/world/_foliage.js';
import { paletteShift, shiftColour } from './paletteShades.js';
import { gameMaterial } from './modelMaterial.js';
// Trees and bushes in the game and the editor. A look is built once for each palette and then shared; only a taller trunk is a
// part's own. Every leaf colour follows the one Leaves colour, and the trunk follows Trunk.
export const LEAVES_SLOT = { key: 'leaves', label: 'Leaves', design: (part) => LEAF[part?.props?.leaves] || LEAF.clumps };
export const TRUNK_SLOT = { key: 'trunk', label: 'Trunk', design: () => BARK };

const built = new Map(), KEEP = 64;
const own = (g, on) => { g.userData = { ...g.userData, shared: on, editorTemplate: on }; }; // a cloned geometry starts out with its source's own userData object
function template(key, make) {
  let t = built.get(key);
  if (t) { built.delete(key); built.set(key, t); return t; } // newest last
  t = make();
  t.traverse((o) => { if (!o.isMesh) return; own(o.geometry, true); let leaf = false; for (let p = o; p; p = p.parent) leaf ||= p.name === 'crown';
    o.material = gameMaterial(o.material, { leaf }); if (leaf) o.userData.passable = 'foliage'; });
  built.set(key, t);
  if (built.size > KEEP) { const [old, o] = built.entries().next().value; built.delete(old); o.traverse((m) => { if (m.isMesh) own(m.geometry, false); }); } // whoever still shows it frees it
  return t;
}
const dyes = (part) => {
  const pal = part.props?.$look?.palette || {}, dye = (slot) => { const s = paletteShift(slot.design(part), pal[slot.key]); return s && ((c) => c.set(shiftColour('#' + c.getHexString(), s))); };
  return { key: (pal.leaves || '') + '|' + (pal.trunk || ''), colours: { leaf: dye(LEAVES_SLOT), bark: dye(TRUNK_SLOT) } };
};
// painted leaves keep their size in metres when the piece is made bigger
function sameTexture(root, s) {
  if (Math.abs(s - 1) < 1e-3) return root;
  root.traverse((o) => { if (!o.isMesh || !o.material.map) return; const g = o.geometry.clone(), uv = g.attributes.uv; own(g, false); for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * s, uv.getY(i) * s); o.geometry = g; });
  return root;
}
const sizeOf = (part) => Math.max(0.05, +part.scale?.[0] || 1);

export function treeMesh(part, height) {
  const { shape, leaves } = part.props || {}, d = dyes(part);
  const g = template(['tree', shape, leaves, d.key].join(), () => buildTree({ shape, leaves, colours: d.colours })).clone();
  return sameTexture(raise(g, height, (geo) => own(geo, false)), sizeOf(part));
}
export function bushMesh(part) {
  const { shape, leaves } = part.props || {}, d = dyes(part);
  return sameTexture(template(['bush', shape, leaves, d.key].join(), () => buildBush({ shape, leaves, colours: d.colours })).clone(), sizeOf(part));
}
// Built at its real size, so a longer one grows more leaves. The group undoes the part's own stretch.
export function hideoutMesh(part, [w, h, d]) {
  const s = [0, 1, 2].map((i) => Math.max(0.05, +part.scale?.[i] || 1)), c = dyes(part), size = [w * s[0], h * s[1], d * s[2]].map((v) => +v.toFixed(2));
  const root = new THREE.Group(), vis = template(['hideout', ...size, c.key].join(), () => buildHideout({ w: size[0], h: size[1], d: size[2], colours: c.colours })).clone();
  vis.name = 'vis'; root.add(vis); root.scale.set(1 / s[0], 1 / s[1], 1 / s[2]);
  const out = new THREE.Group(); out.add(root); return out;
}
