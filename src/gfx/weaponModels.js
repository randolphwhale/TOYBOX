import * as THREE from 'three';
import * as Bow from '../successor/models/pieces/gear_base_bow.js';
import * as Sling from '../successor/models/pieces/gear_base_slingshot.js';
import * as Mallet from '../successor/models/pieces/gear_base_toy_mallet.js';
import * as Blaster from '../successor/models/pieces/gear_base_toy_blaster.js';
import * as Hook from '../successor/models/pieces/gear_base_grappling_hook.js';
import * as Pump from '../successor/models/pieces/gear_gallery_pump.js';
import * as Disc from '../successor/models/pieces/gear_discus.js';
import { gameMaterial } from './modelMaterial.js';
import { pumpAt } from '../play/player/weaponStance.js';
// The approved Bow, Slingshot, Squeaky Mallet, Toy Blaster, Grappling Hook and Boardwalk Shotgun in the game and the editor.
//   bowMesh(kit, part)         the one Lad holds: origin in the middle of his fist, +Z ahead (the mallet: +Y up the handle)
//   bowMesh.field(part)        the one lying in the field, in its approved pose, round its node 'spin'
// What Lad holds has live(s): the moving parts, set every frame by systems/loadout.js. s = { charge: 0..1, shot: seconds since the last
// shot, hold: seconds the button is down, hit: seconds since a blow landed, hook: where the hook is in the weapon's own space, or null,
// aim: he is aiming }
export const PALETTES = { bow: Bow.palette, slingshot: Sling.palette, mallet: Mallet.palette, blaster: Blaster.palette, hook: Hook.palette, shotgun: Pump.palette, discus: Disc.palette };
const { clamp, smoothstep } = THREE.MathUtils, step = (a, b, x) => smoothstep(x, a, b);

// Shapes that every copy uses are never freed with one of them. A shape is such a one when a second copy has the very same.
const common = new WeakSet(), known = new Set();
function ready(name, make, opts, still) {
  if (!known.has(name)) { known.add(name); const seen = new Set(); make({}).traverse((o) => o.isMesh && seen.add(o.geometry)); make({}).traverse((o) => { if (o.isMesh && seen.has(o.geometry)) { common.add(o.geometry); o.geometry.userData = { ...o.geometry.userData, shared: true, editorTemplate: true }; } }); }
  const root = make(opts), swap = [];
  root.traverse((o) => {
    delete o.userData.model; delete o.userData.J; // the kit's own notes point back at the model, which a copy cannot carry
    if (!o.isMesh) return; o.userData.noBatch = !still; o.material = gameMaterial(o.material); if (still && o.isSkinnedMesh) swap.push(o);
  });
  // in the field nothing bends, so a plain mesh does: it can be merged and copied like any other
  for (const o of swap) { const m = new THREE.Mesh(o.geometry, o.material); m.name = o.name; m.castShadow = m.receiveShadow = true; o.parent.add(m); o.removeFromParent(); }
  return root;
}
function field(name, make, part) {
  const root = ready(name + ' field', make, { palette: part.props?.$look?.palette }, true), f = root.getObjectByName('float'), spin = new THREE.Group();
  spin.name = 'spin'; spin.position.copy(f.position); f.position.set(0, 0, 0); spin.add(f); return spin;
}
function piece(name, M, held) {
  const f = (kit, part) => held({ palette: part?.props?.$look?.palette }); f.field = (part) => field(name, M.field, part || {}); return f;
}

export const bowMesh = piece('bow', Bow, (o) => {
  const w = ready('bow', Bow.weapon, o), set = w.stockDraw.setDraw; delete w.userData.setDraw; delete w.userData.load;
  w.live = ({ charge, shot, aim }) => set(charge, { arrow: (aim || charge > 0.01) && shot > 0.4, ring: shot < 0.8 ? 0.045 * Math.exp(-shot * 7) * Math.sin(shot * 62) : 0 }); return w;
});
export const slingshotMesh = piece('slingshot', Sling, (o) => {
  const w = ready('slingshot', Sling.weapon, o), set = w.setDraw; delete w.userData.setDraw; delete w.userData.stone;
  const wobble = (s) => (s < 0 || s > 1.2 ? 0 : Math.exp(-s * 7) * Math.sin(s * 30));
  w.live = ({ charge, shot }) => set(charge, { swing: charge ? 0 : 0.09 * wobble(shot - 0.05), buzz: charge ? 0 : 0.02 * wobble(shot), loaded: shot > 0.4 || charge > 0 }); return w;
});
export const malletMesh = piece('mallet', Mallet, (o) => {
  const w = ready('mallet', Mallet.weapon, o), k = w.getObjectByName('malletHead').morphTargetInfluences;
  const spring = (t) => (t < 0 ? 0 : t < 0.05 ? t / 0.05 : t < 0.13 ? 1 : t > 1.2 ? 0 : Math.max(-0.5, Math.exp(-(t - 0.13) * 7) * Math.cos((t - 0.13) * 26)));
  w.live = ({ hit }) => { k[0] = spring(hit); k[1] = spring(hit - 0.04); }; return w;
});
export const blasterMesh = piece('blaster', Blaster, (o) => {
  let own; const w = ready('blaster', (q) => { const g = Blaster.weapon(q), m = g.getObjectByName('blasterGlow'); m.material = own = g.userData.model.look.ownGlass(); return g; }, o), power = own.userData.power; // its own glow, so a shot does not light up another one
  w.live = ({ shot, hold }) => { power.value = Math.max(shot < 0.28 ? 1 - step(0.06, 0.28, shot) : 0, 0.8 * step(0.15, 0.8, hold)); }; return w;
});
const _p = new THREE.Vector3();
export const hookMesh = piece('hook', Hook, (o) => {
  let J; const w = ready('hook', (q) => { const g = Hook.weapon(q); J = g.userData.J; return g; }, o);
  w.live = ({ hook }) => Hook.poseWeapon(J, hook, hook ? 0.35 * _p.copy(hook).length() : 0); return w;
});
export const shotgunMesh = piece('shotgun', Pump, (o) => {
  const w = ready('shotgun', Pump.weapon, o), pump = w.getObjectByName('pump'), body = w.getObjectByName('gun').geometry; delete w.userData.gun;
  // after a shot the pump goes back and forth once, before the next shot can come
  w.live = ({ shot }) => Pump.setPump(pump, body, pumpAt(shot), shot > 0.42); return w;
});
// it is not in his hand while it flies
export const discusMesh = piece('discus', Disc, (o) => {
  const w = ready('discus', Disc.weapon, o), d = w.getObjectByName('disc'); w.live = ({ out }) => { d.visible = !out; }; return w;
});
// the flying one: flat, turning on its node 'discSpin'. 'discWhirl' are the white streaks that go round it while it hovers, 'discShade' the
// spot on the ground under it
let WHIRL, SHADE;
export function discusFlying(part, r) {
  const root = new THREE.Group(), tilt = new THREE.Group(); tilt.name = 'discTilt'; tilt.position.y = r; root.add(tilt);
  tilt.add(ready('discus flying', Disc.disc, { palette: part?.props?.$look?.palette }));
  if (!WHIRL) {
    const pos = [], idx = []; for (let k = 0; k < 2; k++) for (let i = 0; i <= 14; i++) { const u = i / 14, a = k * Math.PI + u * 2.1, w = 0.036 * Math.sin(u * Math.PI) ** 0.7; for (const s of [-1, 1]) pos.push(Math.sin(a) * (0.4 + s * w), 0, Math.cos(a) * (0.4 + s * w)); if (i) { const q = (k * 15 + i) * 2; idx.push(q - 2, q - 1, q, q - 1, q + 1, q); } }
    WHIRL = new THREE.BufferGeometry(); WHIRL.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); WHIRL.setIndex(idx); WHIRL.userData.shared = true;
    SHADE = new THREE.CircleGeometry(0.34, 24).rotateX(-Math.PI / 2); SHADE.userData.shared = true;
  }
  const flat = (name, g, color, opacity, to) => { const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide })); m.name = name; m.visible = false; m.userData.noBatch = true; to.add(m); };
  flat('discWhirl', WHIRL, 0xffffff, 0.7, tilt); flat('discShade', SHADE, 0x1c2a3a, 0.28, root); return root;
}

// ---------- what they shoot, flying along +Z
const shot = (name, make, at = 0) => () => { const g = new THREE.Group(), s = ready(name, make, {}); s.position.y = at; g.add(s); return g; };
export const arrowMesh = shot('arrow', Bow.arrow), pebbleMesh = shot('pebble', Sling.pebble, 0.12), boltMesh = shot('bolt', Blaster.shot, 0.1), corkMesh = shot('cork', (o) => new THREE.Group().add(Pump.pellet(o)), 0.09);
export const MUZZLES = { bow: [-0.08, Bow.ARROW_Y, 0.6], slingshot: [0, 0.418, 0.06], blaster: Blaster.MUZZLE, hook: Hook.MUZZLE, shotgun: Pump.MUZZLE };
