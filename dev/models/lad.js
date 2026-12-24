// A still Lad for scale and style, built from the game's own successor Lad.
import * as THREE from 'three';
import { buildSuccessorLad, LAD_STYLE } from '../../src/play/player/ladkit.js';
let gm; const ramp = () => { if (gm) return gm; gm = new THREE.DataTexture(new Uint8Array([120, 190, 255]), 3, 1, THREE.RedFormat); gm.needsUpdate = true; return gm; };
export function makeLad(detail = 1) {
  const g = new THREE.Group(), pm = { bodyG: g, _mat: (c) => new THREE.MeshToonMaterial({ color: c, gradientMap: ramp() }), _mesh: (geo, mat, parent) => { const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; parent.add(m); return m; } };
  const c = { shorts: 0x34449a, boot: 0x8a4b2a, sole: 0x4a2a17, shirt: 0xff8a3d, badge: 0xffd23f, scarf: 0xe8434b, mitten: 0xffe066, skin: 0xffcf9e, cheek: 0xff9a8a, hair: 0x6b3a1e, hat: 0x1fbfae, hatDark: 0x11907f, stripe: 0xffffff, pom: 0xffd23f };
  const M = Object.fromEntries(Object.entries(c).map(([k, v]) => [k, pm._mat(v)])); const old = LAD_STYLE.DETAIL; LAD_STYLE.DETAIL = detail; buildSuccessorLad(pm, M); LAD_STYLE.DETAIL = old; pm.arms.forEach((a, i) => (a.rotation.z = (i ? 1 : -1) * 0.28)); return g;
}
