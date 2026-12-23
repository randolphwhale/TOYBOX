// Pip standing still, for the maker: the piece that says where he begins (parts/items.js 'start'). The game's own model without its moves,
// so the editor needs none of the play code.
import * as THREE from 'three';
import { buildSuccessorPip, PIP_COLORS } from './pipkit.js';
import { dressPip, cleanWear, ownColours, isOwn, garmentOf } from './pipwear.js';

export function standingPip(kit, clothes = null) {
  const g = new THREE.Group(); g.name = 'pip'; const wear = cleanWear(clothes) || {}, C = { ...PIP_COLORS, ...ownColours(wear) };
  const pm = { bodyG: g, mats: [], _mat: (c, o) => { const m = kit.mat(c).clone(); if (o?.map) m.map = o.map; return m; }, _mesh: (geo, mat, parent) => { const m = new THREE.Mesh(geo, mat); m.castShadow = true; parent.add(m); return m; } };
  buildSuccessorPip(pm, Object.fromEntries(Object.entries(C).map(([k, c]) => [k, kit.mat(c)])));
  const hat = isOwn('hat', wear.hat) ? null : garmentOf('hat', wear.hat), none = wear.hat === null, show = { loose: none, top: none, pressed: !none, fringe: none || !hat?.hides.includes('fringe') };
  for (const part in pm.hair) for (const m of pm.hair[part]) m.visible = show[part]; // as PlayerModel does it
  if (clothes) dressPip(pm, wear, PIP_COLORS.skin);
  const off = []; g.traverse((o) => { if (o.isMesh && !o.visible) off.push(o); }); for (const m of off) { m.removeFromParent(); m.geometry.dispose(); } // what his clothes cover
  pm.arms.forEach((a, i) => { a.rotation.z = (i ? 1 : -1) * 0.28; }); // as he stands: arms a little out
  return g;
}
