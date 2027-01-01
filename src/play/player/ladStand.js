// Lad standing still, for the maker: the piece that says where he begins (parts/items.js 'start'). The game's own model without its moves,
// so the editor needs none of the play code.
import { featuresOf, tintFeatures } from '../../core/features.js';
import * as THREE from 'three';
import { buildSuccessorLad, LAD_COLORS } from './ladkit.js';
import { dressLad, cleanWear, ownColours, isOwn, garmentOf } from './ladwear.js';

export function standingLad(kit, clothes = null, who = 'lad', props = null, resident = false) { // who: 'lass' for Lass (lass.js)
  const g = new THREE.Group(); g.name = 'lad'; const wear = cleanWear(clothes) || {}, C = { ...LAD_COLORS, ...ownColours(wear, who) };
  const features = featuresOf(props);
  tintFeatures(C, features);
  const pm = { resident, who, features, bodyG: g, mats: [], _mat: (c, o) => { const m = kit.mat(c).clone(); if (o?.map) m.map = o.map; return m; }, _mesh: (geo, mat, parent) => { const m = new THREE.Mesh(geo, mat); m.castShadow = true; parent.add(m); return m; } };
  buildSuccessorLad(pm, Object.fromEntries(Object.entries(C).map(([k, c]) => [k, kit.mat(c)])));
  const hat = isOwn('hat', wear.hat, who) ? null : garmentOf('hat', wear.hat), none = wear.hat === null, tucked = !!pm.hair.tucked && !none && !!hat?.hides.includes('sides'), show = { loose: none, top: none, pressed: !none && !tucked, tucked, fringe: none || !hat?.hides.includes('fringe') };
  for (const part in pm.hair) for (const m of pm.hair[part]) m.visible = show[part]; // as PlayerModel does it
  if (clothes) dressLad(pm, wear, C.skin);
  const off = []; g.traverse((o) => { if (o.isMesh && !o.visible) off.push(o); }); for (const m of off) { m.removeFromParent(); m.geometry.dispose(); } // what his clothes cover
  pm.arms.forEach((a, i) => { a.rotation.z = (i ? 1 : -1) * 0.28; }); // as he stands: arms a little out
  return g;
}
