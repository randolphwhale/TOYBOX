import { Group } from 'three';
import { buildTree, raise, LEAF, BARK } from '../successor/models/world/_foliage.js';
import { buildBush, buildHideout, hideout, BUSH_LEAF } from '../successor/models/world/_bush.js';
import { paletteShift, shiftColour } from './paletteShades.js';
import { sensorCyl } from '../collision/shapes.js';
import { template, own } from './modelTemplate.js';
// Trees and bushes in the game and the editor. A look is built once for each palette and then shared; only a taller trunk is a
// part's own. Every leaf colour follows the one Leaves colour, and the trunk follows Trunk.
export const LEAVES_SLOT = { key: 'leaves', label: 'Leaves', design: (part) => (/^(land_bush|bush_hideout)$/.test(part?.type) ? BUSH_LEAF : LEAF[part?.props?.leaves] || LEAF.clumps) };
export const TRUNK_SLOT = { key: 'trunk', label: 'Trunk', design: () => BARK };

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

const BIG = 2; // from this size on, a tree gets rounder curves
export function treeMesh(part, height) {
  const { shape, leaves } = part.props || {}, d = dyes(part), detail = sizeOf(part) >= BIG ? 2 : 1;
  const g = template(['tree', shape, leaves, detail, d.key].join(), () => buildTree({ shape, leaves, colours: d.colours, detail }), true).clone();
  return raise(g, height, (geo) => own(geo, false)); // the painted leaves grow with the tree
}
export function bushMesh(part) {
  const d = dyes(part); return template('bush,' + d.key, () => buildBush({ colours: d.colours }), true).clone();
}
// The Bush Hideout is built at its real size, so a bigger one has more leaves, not bigger ones. You are inside it wherever its leaves are.
const hideSize = (part) => [2.2, 1.6, 2.2].map((v, i) => +(v * Math.max(0.05, Math.abs(+part?.scale?.[i] || 1))).toFixed(2));
export function hideoutMesh(part) {
  const d = dyes(part), [w, h, l] = hideSize(part), vis = template(['hideout', w, h, l, d.key].join(), () => buildHideout({ w, h, d: l, colours: d.colours }), true).clone(), g = new Group();
  vis.name = 'vis'; vis.scale.set(2.2 / w, 1.6 / h, 2.2 / l); g.add(vis); return g;
}
export function hideoutColliders(part) {
  const [w, h, d] = hideSize(part), s = [w / 2.2, h / 1.6, d / 2.2], k = Math.max(s[0], s[2]);
  return hideout({ w, h, d }).map(({ at, r }) => sensorCyl(r[0] / k, (at[1] + r[1]) / s[1], [at[0] / s[0], 0, at[2] / s[2]], { foliage: true }));
}
