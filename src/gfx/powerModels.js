import * as THREE from 'three';
import * as Boots from '../successor/models/pieces/_zoom_boots.js';
import * as Cape from '../successor/models/pieces/_gilded_cape.js';
import { shadeOf } from './paletteShades.js';
import { gameMaterial } from './modelMaterial.js';
// The approved Zoom Boots and Gilded Cape on the ground, in the game and the editor (on Lad: play/player/ladpowers.js). Each shape is built
// once and shared. A set of colours is two materials, shared by every piece with those colours, and by the worn pair as well.
export const BOOTS_PALETTE = [{ key: 'boot', label: 'Boot', design: Boots.RED }, { key: 'trim', label: 'Cuff and bolts', design: Boots.YELLOW }, { key: 'sole', label: 'Sole', design: Boots.WHITE }];
export const CAPE_PALETTE = [{ key: 'cloth', label: 'Cloth', design: Cape.PURPLE }, { key: 'gold', label: 'Collar and edge', design: Cape.GOLD }, { key: 'clasp', label: 'Clasp', design: Cape.RED }];

const KEEP = 32, looks = new Map();
function mats(id, slots, palette, make) {
  const pal = palette || {}, key = [id, ...slots.map((s) => pal[s.key] || '')].join('|'); let l = looks.get(key);
  if (l) { looks.delete(key); looks.set(key, l); return l; } // newest last
  l = make((k, hex) => shadeOf(hex, slots.find((s) => s.key === k).design, pal[k])).map((m) => { m.userData = { rim: m.userData.u.kRim.value }; return gameMaterial(m); }); // the kit's own notes hold the canvas, which a copy cannot carry
  looks.set(key, l); if (looks.size > KEEP) looks.delete(looks.keys().next().value); return l; // whoever still shows it keeps it
}
export const bootMats = (palette) => mats('boots', BOOTS_PALETTE, palette, Boots.bootMats);
export const capeMats = (palette, folds = Cape.FOLDS) => mats('cape' + folds, CAPE_PALETTE, palette, (dye) => Cape.capeMats(folds, dye));

const kept = (g) => { g.userData = { ...g.userData, shared: true, editorTemplate: true }; return g; };
const mesh = (g, m, name) => { const o = new THREE.Mesh(g, m); o.name = name; o.castShadow = o.receiveShadow = true; o.userData.noBatch = true; return o; }; // noBatch: a merged copy would lose the boots' own shadow, or the cape's movement
const wrap = (y, parts) => { const spin = new THREE.Group(); spin.name = 'spin'; spin.position.y = y; spin.add(...parts); return new THREE.Group().add(spin); };

let bootGeos = null;
export function bootsMesh(part) {
  bootGeos ??= Boots.pickupGeos().map(kept); const m = bootMats(part?.props?.$look?.palette);
  return wrap(Boots.FLOAT, bootGeos.map((g, i) => { const o = mesh(g, m[i], ['leather', 'trim'][i]); o.customDepthMaterial = Boots.caster(); return o; }));
}

export const CAPE_FLOAT = 0.06;
let cape = null, blownAt = null;
const theCape = () => {
  if (!cape) { cape = Cape.fieldCape({ add: (g, m) => new THREE.Mesh(g, m) }, null); for (const g of [cape.cg, cape.gg]) { kept(g); for (const k of ['position', 'normal']) g.attributes[k].setUsage(THREE.DynamicDrawUsage); } bounds(); }
  return cape;
};
const bounds = () => { for (const g of [cape.cg, cape.gg]) { g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.65, 0), 0.9); g.boundingBox = new THREE.Box3(new THREE.Vector3(-0.62, 0.05, -0.62), new THREE.Vector3(0.62, 1.2, 0.62)); } }; // room for every fold, so nothing is measured again each frame
export function capeMesh(part) {
  const c = theCape(), m = capeMats(part?.props?.$look?.palette, Cape.OWN);
  return wrap(CAPE_FLOAT, [mesh(c.cg, m[0], 'capeCloth'), mesh(c.gg, m[1], 'capeGold')].map((o) => { o.receiveShadow = false; return o; }));
}
// Every cape in the field shares one cloth: worked out once a frame, however many there are. t: seconds of play
export function blowCapes(t) { if (t === blownAt) return; blownAt = t; theCape().update(Cape.fieldAt(t)); bounds(); }
