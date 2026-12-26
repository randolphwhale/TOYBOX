// Forest: deep cushion moss over dark, root-bound earth. The moss hangs over the edges in uneven tongues, roots come out from under it and
// run down the sides, and a few small ferns stand on top.
import * as THREE from 'three';
import { terrainMaterial } from '../terrainMaterial.js';
import { canvasTexture } from '../terrainPaint.js';
import { MOSS, MOULD, LOAM_LAYERS, moss, loam, mould, bark } from './forestPaint.js';
import { freeEdges, hangingMoss, roots, fern } from './forestParts.js';

const SHADE = { warm: [1.13, 1.04, 0.9], cool: [0.84, 0.96, 1.06], soft: [0.2, 0.8] }, PATCH = 4.6;
let wood = null; const rootBark = () => (wood ||= Object.assign(terrainMaterial({ map: canvasTexture(bark()), rotate: false, warm: [1.05, 1, 0.95], cool: [0.9, 0.88, 0.88] }), { emissive: new THREE.Color(0x2c1a10) }));
const leaves = new WeakMap(); // moss material -> fern material: a maker's colour carries over to the ferns
const fernLeaf = ({ top, shift }) => { let m = leaves.get(top); if (!m) { m = terrainMaterial({ color: new THREE.Color('#6cc43c'), ...SHADE, freq: [1 / PATCH, 1, 1 / PATCH], shift, blades: true, sheen: 1 }); m.side = THREE.DoubleSide; m.userData.mapColor = true; leaves.set(top, m); } return m; };

export default {
  id: 'forest', label: 'Forest', words: { cover: 'Moss', earth: 'Earth' },
  design: { cover: MOSS.base, earth: { v1: MOULD, v2: LOAM_LAYERS[0][2] } },
  lipShade: 0.62, sideTop: 1.05, sideBottom: 0.76,
  cover: { paint: () => moss(), patch: PATCH, tint: SHADE, material: { sheen: 1 } },
  sides: { glow: 0x2c1712, v1: { paint: () => mould(), plain: () => mould(true) }, v2: { paint: loam, layers: LOAM_LAYERS } },
  blades: { density: 0.055, max: 110, draw: fern, material: fernLeaf },
  dress({ stretches, blocks, K, materials }) {
    const edges = freeEdges(stretches, blocks), out = [], add = (g, m) => { if (!g) return; const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = o.userData.sunk = true; out.push(o); };
    add(hangingMoss(edges, { overhang: K.overhang, bevel: K.capBevel, tile: K.texM }), materials.cover); add(roots(edges), rootBark()); return out;
  },
};
