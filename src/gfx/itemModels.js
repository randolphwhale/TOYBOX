import * as THREE from 'three';
import * as K from '../successor/models/kit.js';
import * as Crate from '../successor/models/pieces/_crate.js';
import * as Sword from '../successor/models/pieces/_sword.js';
import { shadeOf } from './paletteShades.js';
import { gameMaterial } from './modelMaterial.js';
// The approved Wooden Crate and Wooden Sword in the game and the editor. Each shape is built once; each set of colours paints one
// small texture, and every crate or sword with those colours shares it. Every wood shade follows its one main colour.
export const CRATE_PALETTE = [{ key: 'wood', label: 'Wood', design: Crate.WOOD[1] }];
// guard, pommel and leather grip are close shades, so they are one colour
export const SWORD_PALETTE = [{ key: 'blade', label: 'Blade', design: Sword.COLOURS.blade }, { key: 'handle', label: 'Handle', design: Sword.COLOURS.guard }];

const KEEP = 64, looks = new Map(), shapes = new Map();
const shape = (id, make) => { let g = shapes.get(id); if (!g) { g = make(); g.userData = { ...g.userData, shared: true, editorTemplate: true }; shapes.set(id, g); } return g; };
// paint(canvas, dye): dye(slot key, hex) is the maker's shade of a designed colour
function look(id, slots, part, opts, paint) {
  const pal = part?.props?.$look?.palette || {}, key = [id, ...slots.map((s) => pal[s.key] || '')].join('|');
  let m = looks.get(key); if (m) { looks.delete(key); looks.set(key, m); return m; } // newest last
  const dye = (k, hex) => shadeOf(hex, slots.find((s) => s.key === k).design, pal[k]);
  const map = typeof document === 'undefined' ? null : K.paint(128, 128, (g) => paint(g, dye)); // tests without a browser get plain wood
  const src = K.mat(map ? '#ffffff' : dye(slots[0].key, slots[0].design), { ...opts, map, unique: true }), rim = src.userData.u.kRim.value;
  src.userData = { rim }; // the kit's own notes hold the canvas, which a copy cannot carry
  m = gameMaterial(src); looks.set(key, m);
  if (looks.size > KEEP) looks.delete(looks.keys().next().value); // whoever still shows it keeps it
  return m;
}
const mesh = (g, m, name) => { const o = new THREE.Mesh(g, m); o.name = name; o.castShadow = o.receiveShadow = true; return o; };

const wood = (part) => look('crate', CRATE_PALETTE, part, Crate.LOOK, (g, dye) => Crate.paintWood(g, (c) => dye('wood', c)));
let cast = null;
export function crateMesh(part) {
  const o = mesh(shape('crate', Crate.crateGeo), wood(part), 'crate');
  o.customDepthMaterial = cast ??= Crate.caster(); o.userData.noBatch = true; // a merged copy would lose its own shadow shape
  return new THREE.Group().add(o);
}
export const swordMesh = (part) => new THREE.Group().add(mesh(shape('sword', Sword.swordGeo), look('sword', SWORD_PALETTE, part, Sword.LOOK, (g, dye) => Sword.paintSword(g, (at, c) => dye(at === 'blade' ? at : 'handle', c))), 'sword'));

// The boards of a crate that has just broken. Only for show: nothing touches them, and they are gone after about two seconds.
export function breakCrate(entity, ctx) {
  const root = ctx.root || ctx.scene; if (!root || typeof document === 'undefined') return;
  const g = Crate.buildBroken(wood(entity.part)), o = entity.object3D, now = () => ctx.time ?? performance.now() / 1000, t0 = now();
  g.position.copy(o.position); g.quaternion.copy(o.quaternion); g.scale.copy(o.scale);
  g.traverse((m) => {
    if (!m.isMesh) return;
    m.frustumCulled = false; m.castShadow = true; m.userData.noBatch = true;
    m.onBeforeRender = () => { const t = now() - t0; if (t < 0 || Crate.POP + t >= Crate.GONE_AT) queueMicrotask(() => { if (g.parent) { g.parent.remove(g); m.geometry.dispose(); } }); else { Crate.animateBroken(g, Crate.POP + t); g.updateMatrixWorld(true); } };
  });
  Crate.animateBroken(g, Crate.POP); root.add(g);
}
