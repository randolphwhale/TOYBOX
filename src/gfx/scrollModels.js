import * as THREE from 'three';
import * as Paper from '../successor/models/pieces/_spells_paper.js';
import { PAPER } from '../successor/models/pieces/_spells_ink.js';
import { shadeOf, pickedColour } from './paletteShades.js';
import { gameMaterial } from './modelMaterial.js';
import { markOccPatched } from './occluderFade.js';
// The approved spell scroll in the game and the editor: one sheet of old parchment for every spell, with the spell's own rune.
//   scrollPalette(rec, school)       its three main colours: ink, light and paper
//   scrollMesh(rec, school, part)    nodes spin > body > sheet and rune, and glow; halo > ring, pool
//   scrollPicture(rec, school, part) its picture in the palette
//   new ScrollShow(root, rec, school, part)      moves one scroll: float(), take(), and hide() while it waits to come back
// Waiting scrolls share one sheet, and one of each rune, which breathe once a frame however many there are. A scroll that is picked up gets its own.
export const scrollPalette = (school) => { const { ink, light } = Paper.shown(null, school, 'school'); return [{ key: 'ink', label: 'Rune', design: ink }, { key: 'light', label: 'Light', design: light }, { key: 'paper', label: 'Paper', design: PAPER }]; };
export const COLLECT = Paper.COLLECT;
const faceOf = (part) => ({ school: 'school', mystery: 'mystery' })[part?.props?.revealCard] || 'spell';

const KEEP = 48, papers = new Map(), inks = new Map(), lights = new Map(), runes = new Map();
const recall = (map, key, make) => { let v = map.get(key); if (v) map.delete(key); else v = make(); map.set(key, v); if (map.size > KEEP) map.delete(map.keys().next().value); return v; }; // newest last; whoever still shows it keeps it
const kept = (g) => { g.userData = { ...g.userData, shared: true, editorTemplate: true }; return g; };
function sheetLook(part) {
  const c = part?.props?.$look?.palette?.paper?.toLowerCase() || '';
  return recall(papers, c, () => {
    if (typeof document === 'undefined') return new THREE.MeshToonMaterial({ color: PAPER, side: THREE.DoubleSide }); // tests without a browser get blank paper
    const m = Paper.sheetLook(c && { key: c, dye: (q) => shadeOf(q, PAPER, c) } || undefined, true); m.userData = { rim: 0 }; const mine = Paper.inside(gameMaterial(m)); markOccPatched(mine.onBeforeCompile); return mine; // the kit's own notes hold the canvas, which a copy cannot carry
  });
}
// the rune it shows: [its shape, its ink]
function runeLook(rec, school, part, face) {
  const s = Paper.shown(rec.id, school, face), ink = pickedColour(part?.props?.$look?.palette?.ink) || s.ink; let shape = runes.get(s.rune);
  if (!shape) { shape = kept(Paper.runeGeo(s.rune)); for (const k of ['position', 'normal']) shape.attributes[k].setUsage(THREE.DynamicDrawUsage); runes.set(s.rune, shape); }
  return [shape, recall(inks, ink.toLowerCase(), () => { const m = Paper.turnToReader(new THREE.MeshToonMaterial({ color: ink })); m.userData = { rim: 0, ownShader: 'lit' }; return gameMaterial(m); })];
}
function lightLook(school, part, face) {
  const c = part?.props?.$look?.palette?.light || Paper.shown(null, school, face).light;
  return recall(lights, c.toLowerCase(), () => { const ring = Paper.ringLight(c, { unique: true }); ring.userData = {}; return { glow: Paper.glowLight(c), pool: Paper.poolLight(c), ring: gameMaterial(ring) }; });
}

let geo = null, breathed = null;
const shapes = () => { if (!geo) { geo = { ...Paper.lightGeos(), sheet: Paper.sheetGeo() }; Object.values(geo).forEach(kept); geo.sheet.attributes.position.setUsage(THREE.DynamicDrawUsage); geo.sheet.attributes.normal.setUsage(THREE.DynamicDrawUsage); Paper.lay(geo.sheet, 1); } return geo; };
export function scrollMesh(rec, school, part) {
  const face = faceOf(part), [rune, ink] = runeLook(rec, school, part, face), root = Paper.assemble({ ...shapes(), rune }, { sheet: sheetLook(part), rune: ink, ...lightLook(school, part, face) });
  root.traverse((o) => { if (o.isMesh) o.userData.noBatch = true; }); return root;
}

// For the palette: the sheet alone, turned nearly to the picture's eye, so that the rune is as large as it can be
export function scrollPicture(rec, school, part) {
  const root = scrollMesh(rec, school, part), P = Paper.partsOf(root); P.halo.removeFromParent(); P.spin.rotation.set(-0.1, 0.2, 0, 'YXZ'); return root;
}

const HAT = 2.25; // Lad with his bobble, and a little room above it
export class ScrollShow {
  constructor(root, rec, school, part) {
    this.P = Paper.partsOf(root); this.root = root; this.rune = [this.P.rune.geometry, this.P.rune.material]; this.lit = this.P.glow.material; this.pooled = this.P.pool.material; this.own = null; this.colour = this.lit.uniforms.C.value.getHex();
    this.open = faceOf(part) === 'mystery' ? runeLook(rec, school, part, 'spell') : this.rune;
  }
  // t: seconds of play. Its height, turn and size on the way out of a box belong to Collectible
  float(t) {
    if (breathed !== t) { breathed = t; const k = 1 + Paper.breath(t); Paper.lay(shapes().sheet, k); for (const g of runes.values()) Paper.layRune(g, k); }
    if (this.own) this.reset(); Paper.sway(this.P, t); this.P.halo.visible = this.P.spin.visible;
  }
  reset() {
    const P = this.P; this.own.sheet.dispose(); for (const g of this.own.runes) g.dispose(); this.own.glow.dispose(); this.own.pool.dispose(); this.own = null;
    P.sheet.geometry = shapes().sheet; [P.rune.geometry, P.rune.material] = this.rune; P.glow.material = this.lit; P.pool.material = this.pooled; P.ring.scale.set(1, 1, 1); P.ring.visible = P.pool.visible = true; P.glow.scale.setScalar(1);
  }
  // u: seconds since it was picked up. feet: where whoever took it stands, for it opens above his hat: from behind he would hide it.
  // Returns true when it is over
  take(u, eye, feet) {
    const P = this.P;
    if (!this.own) {
      const mine = (g) => { const q = new THREE.BufferGeometry().copy(g); q.userData = { flat: g.userData.flat }; return q; }, runes = [this.rune[0], this.open[0]].map(mine); P.rune.geometry = runes[0];
      this.own = { runes, sheet: mine(shapes().sheet), glow: this.lit.clone(), pool: this.pooled.clone(), from: P.spin.rotation.y, y: P.spin.position.y };
      P.sheet.geometry = this.own.sheet; P.glow.material = this.own.glow; P.pool.material = this.own.pool; const e = this.root.worldToLocal(eye.clone()); this.own.face = Math.atan2(e.x, e.z);
      const size = this.root.getWorldScale(new THREE.Vector3()).y || 1, hat = this.root.worldToLocal(feet.clone()).y + HAT / size; this.own.rise = Math.min(Math.max(0.62, hat + 0.62 - this.own.y), 0.62 + HAT / size);
    }
    const o = this.own, over = Paper.collectPose(P, u, (k) => { Paper.lay(o.sheet, k); Paper.layRune(P.rune.geometry, k); }, { face: o.face, from: o.from, base: o.y, rise: o.rise, open: [o.runes[1], this.open[1]] }); P.spin.visible = P.halo.visible = !over; return over;
  }
  dispose() { if (this.own) this.reset(); }
}
