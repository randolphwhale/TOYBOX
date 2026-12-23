// Pip standing still, for the maker: the piece that says where he begins (parts/items.js 'start'). The game's own model without its moves,
// so the editor needs none of the play code.
import * as THREE from 'three';
import { buildSuccessorPip, PIP_COLORS } from './pipkit.js';

export function standingPip(kit) {
  const g = new THREE.Group(); g.name = 'pip';
  const pm = { bodyG: g, _mat: (c) => kit.mat(c).clone(), _mesh: (geo, mat, parent) => { const m = new THREE.Mesh(geo, mat); m.castShadow = true; parent.add(m); return m; } };
  buildSuccessorPip(pm, Object.fromEntries(Object.entries(PIP_COLORS).map(([k, c]) => [k, kit.mat(c)])));
  const off = []; g.traverse((o) => { if (o.isMesh && !o.visible) off.push(o); }); for (const m of off) { m.removeFromParent(); m.geometry.dispose(); } // hair the hat covers
  pm.arms.forEach((a, i) => { a.rotation.z = (i ? 1 : -1) * 0.28; }); // as he stands: arms a little out
  return g;
}
