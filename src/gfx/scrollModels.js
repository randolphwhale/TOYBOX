import * as THREE from 'three';
import * as Paper from '../successor/models/pieces/_spells_paper.js';
import { PAPER } from '../successor/models/pieces/_spells_ink.js';
import { shadeOf, pickedColour } from './paletteShades.js';
import { gameMaterial } from './modelMaterial.js';
// The approved spell scroll in the game and the editor: one sheet of old parchment for every spell, with the spell's own rune.
//   scrollPalette(rec, school)       its three main colours: ink, light and paper
//   scrollMesh(rec, school, part)    nodes spin > body > sheet, and glow; halo > ring, pool
//   scrollPicture(rec, school, part) its picture in the palette
//   new ScrollShow(root, rec, school, part)      moves one scroll: float(), take(), and hide() while it waits to come back
// Waiting scrolls share one sheet, which breathes once a frame however many there are. A scroll that is picked up gets a sheet of its own.
export const scrollPalette = (school) => { const { ink, light } = Paper.shown(null, school, 'school'); return [{ key: 'ink', label: 'Rune', design: ink }, { key: 'light', label: 'Light', design: light }, { key: 'paper', label: 'Paper', design: PAPER }]; };
export const COLLECT = Paper.COLLECT;
const faceOf = (part) => ({ school: 'school', mystery: 'mystery' })[part?.props?.revealCard] || 'spell';

const KEEP = 48, looks = new Map(), lights = new Map();
const recall = (map, key, make) => { let v = map.get(key); if (v) map.delete(key); else v = make(); map.set(key, v); if (map.size > KEEP) map.delete(map.keys().next().value); return v; }; // newest last; whoever still shows it keeps it
function sheetLook(rec, school, part, face) {
  const pal = part?.props?.$look?.palette || {}, s = Paper.shown(rec.id, school, face), ink = pickedColour(pal.ink) || s.ink, paper = pal.paper && { key: pal.paper.toLowerCase(), dye: (c) => shadeOf(c, PAPER, pal.paper) };
  return recall(looks, [s.rune, ink, pal.paper].join('|').toLowerCase(), () => {
    if (typeof document === 'undefined') return new THREE.MeshToonMaterial({ color: PAPER }); // tests without a browser get blank paper
    const m = Paper.sheetLook(s.rune, ink, paper, true); m.userData = { rim: 0 }; return gameMaterial(m); // the kit's own notes hold the canvas, which a copy cannot carry
  });
}
function lightLook(school, part, face) {
  const c = part?.props?.$look?.palette?.light || Paper.shown(null, school, face).light;
  return recall(lights, c.toLowerCase(), () => { const ring = Paper.ringLight(c, { unique: true }); ring.userData = {}; return { glow: Paper.glowLight(c), pool: Paper.poolLight(c), ring: gameMaterial(ring) }; });
}

const kept = (g) => { g.userData = { ...g.userData, shared: true, editorTemplate: true }; return g; };
let geo = null, breathed = null;
const shapes = () => { if (!geo) { geo = { ...Paper.lightGeos(), sheet: Paper.sheetGeo() }; Object.values(geo).forEach(kept); geo.sheet.attributes.position.setUsage(THREE.DynamicDrawUsage); geo.sheet.attributes.normal.setUsage(THREE.DynamicDrawUsage); Paper.lay(geo.sheet, 1); } return geo; };
export function scrollMesh(rec, school, part) {
  const face = faceOf(part), root = Paper.assemble(shapes(), { sheet: sheetLook(rec, school, part, face), ...lightLook(school, part, face) });
  root.traverse((o) => { if (o.isMesh) o.userData.noBatch = true; }); return root;
}

// For the palette: the sheet alone, turned nearly to the picture's eye, so that the rune is as large as it can be
export function scrollPicture(rec, school, part) {
  const root = scrollMesh(rec, school, part), P = Paper.partsOf(root); P.halo.removeFromParent(); P.spin.rotation.set(-0.1, 0.2, 0, 'YXZ'); return root;
}

const HAT = 2.25; // Lad with his bobble, and a little room above it
export class ScrollShow {
  constructor(root, rec, school, part) {
    this.P = Paper.partsOf(root); this.root = root; this.base = this.P.sheet.material; this.lit = this.P.glow.material; this.pooled = this.P.pool.material; this.own = null; this.colour = this.lit.uniforms.C.value.getHex();
    this.open = faceOf(part) === 'mystery' ? sheetLook(rec, school, part, 'spell') : this.base; // painted now, so that picking it up never waits for it
  }
  // t: seconds of play. Its height, turn and size on the way out of a box belong to Collectible
  float(t) {
    if (breathed !== t) { breathed = t; Paper.lay(shapes().sheet, 1 + Paper.breath(t)); }
    if (this.own) this.reset(); Paper.sway(this.P, t); this.P.halo.visible = this.P.spin.visible;
  }
  reset() {
    const P = this.P; this.own.sheet.dispose(); this.own.glow.dispose(); this.own.pool.dispose(); this.own = null;
    P.sheet.geometry = shapes().sheet; P.sheet.material = this.base; P.glow.material = this.lit; P.pool.material = this.pooled; P.ring.scale.set(1, 1, 1); P.ring.visible = P.pool.visible = true; P.glow.scale.setScalar(1);
  }
  // u: seconds since it was picked up. feet: where whoever took it stands, for it opens above his hat: from behind he would hide it.
  // Returns true when it is over
  take(u, eye, feet) {
    const P = this.P;
    if (!this.own) {
      this.own = { sheet: new THREE.BufferGeometry().copy(shapes().sheet), glow: this.lit.clone(), pool: this.pooled.clone(), from: P.spin.rotation.y, y: P.spin.position.y }; this.own.sheet.userData = {};
      P.sheet.geometry = this.own.sheet; P.glow.material = this.own.glow; P.pool.material = this.own.pool; const e = this.root.worldToLocal(eye.clone()); this.own.face = Math.atan2(e.x, e.z);
      const size = this.root.getWorldScale(new THREE.Vector3()).y || 1, hat = this.root.worldToLocal(feet.clone()).y + HAT / size; this.own.rise = Math.min(Math.max(0.62, hat + 0.62 - this.own.y), 0.62 + HAT / size);
    }
    const o = this.own, over = Paper.collectPose(P, u, (k) => Paper.lay(o.sheet, k), { face: o.face, from: o.from, base: o.y, rise: o.rise, open: this.open }); P.spin.visible = P.halo.visible = !over; return over;
  }
  dispose() { if (this.own) this.reset(); }
}
