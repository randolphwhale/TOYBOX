import {SPECIES_LIST} from '../kits/battle/data/species.js';
import {buildPet,animatePet} from '../kits/battle/world/petModel.js';
// W3-05 Pet Battles palette parts (kit 'battle'; prefix bt_). Always loaded (pre-wired in src/franchises/meadow/index.js); the engine,
// staging and UI live in the lazy kit chunk and are reached only through ctx.kits.battle (src/kits/battle/index.js header).
//   bt_zone      Encounter Grass: a tall-grass patch (scale it to any size) with a table of wild pets and levels; style roaming
//                (visible pets walk it: touch one to battle, timid ones run, bold ones chase), rustle (shaking tufts) or hidden
//   bt_trainer   Pet Trainer: an NPC with a party; spots you along a sight line ("!"), walks over and challenges you, or waits for a
//                talk; rewards coins / an item / a game flag; rematches optional
//   bt_leader    Type Leader: a gym-style captain with a badge, a full party of one type and a field gimmick (e.g. rain all battle)
//   bt_healer    Rest Spring: heals your whole party (HP, PP, status), opens the party summary and becomes the whiteout point
//   bt_storage   Pet Storage: 8 boxes x 24; deposit, withdraw, swap, release
//   bt_starter   Starter Pedestals: three pets on pedestals; pick one to begin
//   bt_static    Legend Ring: one wild pet stands here (apex / gift / boss pet); battle it once
//   bt_arena     Battle Pad: battles that start within 30 m are staged on this pad
// Rule vocabulary added at load (runtime install until docs/HOOKS3.md "Wave 3 requests" W3-05 lands): triggers battleWon, battleLost,
// battleStart, petBefriended (group = trainer / zone / species name); actions givePet {value: species, n: level}, healParty.
// Export battleShowcase: "Clover Route", a small pet-battle adventure (starter lab, two encounter zones, three trainers, a healer,
// storage, a Bloom leader behind a gate that opens when you win, and a legend to befriend).
import * as THREE from 'three';
import { Mech, num, str, bool } from './mech_util.js';
import { box, cyl, sensorCyl } from '../collision/shapes.js';
import { townsfolk } from '../systems/npc.js';
import '../packs/heads/battle.js';

const B = (ctx) => ctx?.kits?.battle || null;
const T = (label, d, tip) => ({ type: 'text', label, default: d, tip });
const N = (label, d, min, max, step, tip) => ({ type: 'number', label, default: d, min, max, step, tip });
const S = (label, options, d, tip) => ({ type: 'select', label, options, default: d, tip });
const BO = (label, d, tip) => ({ type: 'bool', label, default: d, tip });
const speciesField=(label,d)=>({...T(label,d,'Browse every species by name, number, role or type.'),petShelf:true});
const speciesByName=new Map(SPECIES_LIST.flatMap(sp=>[[sp.name.toLowerCase(),sp],[sp.id,sp]]));
function petMesh(p,K){
 const sp=speciesByName.get(str(p,'species','Tumblet').trim().toLowerCase())||SPECIES_LIST[0];
 const root=K.group(),pet=buildPet(K,sp,{shimmer:bool(p,'shimmer',false)});
 root.add(pet);root.userData.refs={pet};return root;
}
class WorldPet extends Mech{
 step(dt){
  const pet=this.refs.pet;
  animatePet(pet,this.t,dt,'idle');
  if(bool(this.part,'watch',true)){
   const l=this.playerLocal(),angle=l&&Math.hypot(l.x,l.z)<num(this.part,'notice',6)?Math.atan2(l.x,l.z):0;
   const d=angle-pet.rotation.y;pet.rotation.y+=Math.atan2(Math.sin(d),Math.cos(d))*(1-Math.exp(-6*dt));
  }
 }
}
const TYPES = ['bloom', 'ember', 'brine', 'spark', 'frost', 'gale', 'sand', 'gear', 'gloam', 'primal', 'grit', 'sugar', 'paper', 'titan', 'trick', 'astral'];
const TYPE_COL = { bloom: 0x5ccf5a, ember: 0xff7a2a, brine: 0x3d9bff, spark: 0xffd23f, frost: 0x8fe3ff, gale: 0x9fd6d0, sand: 0xe0b86a, gear: 0xa3a9b6, gloam: 0x7a5ab8, primal: 0xb5653a, grit: 0xe0553d, sugar: 0xff8fc8, paper: 0xefe4c8, titan: 0x8a7a6a, trick: 0xc25bff, astral: 0x5a6aff };
const CLASS_FR = ['meadow', 'star', 'realm', 'tide', 'gulch', 'gloom', 'fern', 'volt', 'champ', 'crumb', 'frost', 'fold', 'dune', 'stomp', 'carni', 'cloud'];
const CLASS_LABEL = { meadow: 'Meadow Rambler', star: 'Star Cadet', realm: 'Realm Squire', tide: 'Deckhand', gulch: 'Gulch Prospector', gloom: 'Lantern Keeper', fern: 'Fern Tracker', volt: 'Volt Courier', champ: 'Champ Rookie', crumb: 'Crumb Baker', frost: 'Frost Skier', fold: 'Fold Scribe', dune: 'Dune Nomad', stomp: 'Stomp Fan', carni: 'Carni Barker', cloud: 'Cloud Wingmate' };
const CLASS_LOOK = {
  meadow: { hat: 'straw', prop: 'basket', extras: ['pack'] }, star: { hat: 'visor', prop: 'none', extras: ['glow_core'] }, realm: { hat: 'helmet', prop: 'spear', extras: ['cape'] },
  tide: { hat: 'bandana', prop: 'none', extras: ['vest'] }, gulch: { hat: 'cowboy', prop: 'pickaxe', extras: ['belt'] }, gloom: { hat: 'hood', prop: 'lantern', extras: ['cape'] },
  fern: { hat: 'cap', prop: 'none', extras: ['pack', 'scarf'] }, volt: { hat: 'cap', prop: 'none', extras: ['goggles', 'pack'] }, champ: { hat: 'sweatband', prop: 'whistle', extras: ['belt'] },
  crumb: { hat: 'chef', prop: 'tray', extras: ['apron'] }, frost: { hat: 'beanie', prop: 'none', extras: ['scarf', 'goggles'] }, fold: { hat: 'none', prop: 'scroll', extras: ['vest'] },
  dune: { hat: 'bandana', prop: 'staff', extras: ['scarf'] }, stomp: { hat: 'cap', prop: 'flag', extras: ['belt'] }, carni: { hat: 'tophat', prop: 'none', extras: ['vest', 'bow'] }, cloud: { hat: 'helmet', prop: 'none', extras: ['goggles', 'scarf'] },
};
const BAG_OPTS = ['none', 'potion', 'super_potion', 'mega_potion', 'full_potion', 'tonic', 'revive_bell', 'pp_tea', 'smoke_pellet'];


// ------------------------------------------------------------------ meshes
const GRASS = { grass: [0x5ab84a, 0x7fd05a, 0x3f9a3a], sand: [0xe8c886, 0xd8b46a, 0xc89a50], water: [0x5aa86a, 0x7ac88a, 0x4a9a8a], cave: [0x7a8a6a, 0x9aa88a, 0x5a6a5a], snow: [0xe8f4ff, 0xc8dcf0, 0xf8fcff], sky: [0xf2f8ff, 0xdce8fa, 0xffffff] };
let BLADE = null;
function bladeGeo() {
  if (BLADE) return BLADE;
  const g = new THREE.ConeGeometry(0.07, 0.62, 4, 1); g.translate(0, 0.31, 0); g.userData.shared = true; BLADE = g; return g;
}
function zoneMesh(part, kit) {
  const g = kit.group(); const sc = Array.isArray(part.scale) ? part.scale : [1, 1, 1];
  const sx = Math.max(0.05, +sc[0] || 1), sz = Math.max(0.05, +sc[2] || 1), sy = Math.max(0.05, +sc[1] || 1);
  const W = 8 * sx, D = 8 * sz; const cols = GRASS[str(part, 'surface', 'grass')] || GRASS.grass;
  const n = Math.max(30, Math.min(2400, Math.round(W * D * 2.2)));
  const mats = cols.map((c) => kit.mat(c));
  const per = Math.ceil(n / 3); const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3();
  let seed = 1234567;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let k = 0; k < 3; k++) {
    const im = new THREE.InstancedMesh(bladeGeo(), mats[k], per); im.castShadow = false; im.receiveShadow = true;
    for (let i = 0; i < per; i++) {
      // tufts: blades cluster around tuft centres so the patch reads as grass clumps, not noise
      const cx = (rnd() - 0.5) * 8, cz = (rnd() - 0.5) * 8;
      p.set(cx + (rnd() - 0.5) * 0.35 / sx, 0, cz + (rnd() - 0.5) * 0.35 / sz);
      e.set((rnd() - 0.5) * 0.5, rnd() * 6.28, (rnd() - 0.5) * 0.5); q.setFromEuler(e);
      const h = 0.75 + rnd() * 0.7; s.set(1 / sx, h / sy, 1 / sz);
      m4.compose(p, q, s); im.setMatrixAt(i, m4);
    }
    im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere?.(); g.add(im);
  }
  // a soft darker floor so the patch reads against any ground
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(8, 8), kit.glow(cols[2], { opacity: 0.28 })); floor.rotation.x = -Math.PI / 2; floor.position.y = 0.02; floor.renderOrder = 1; floor.castShadow = false; g.add(floor);
  g.userData.refs = { floor };
  return g;
}
function trainerMesh(part, kit, leader = false) {
  const fr = CLASS_FR.includes(str(part, 'cls', 'meadow')) ? str(part, 'cls', 'meadow') : 'meadow';
  const L = CLASS_LOOK[fr] || CLASS_LOOK.meadow;
  const ty = str(part, 'type', 'bloom');
  const look = leader ? { fr, hat: 'crown', prop: 'staff', extras: ['cape', 'belt'], accent: TYPE_COL[ty] || 0xffd23f, capeC: TYPE_COL[ty] || 0xffd23f } : { fr, hat: L.hat, prop: L.prop, extras: L.extras };
  const g = new THREE.Group(); let body = null;
  try { body = townsfolk(kit, look); } catch (e) { body = kit.capsule(0.3, 0.8, 0x4d8dff); }
  g.add(body);
  // pet pouch on the belt (every trainer carries their party)
  for (let i = 0; i < (leader ? 6 : 3); i++) { const b = kit.sphere(0.05, i % 2 ? 0xff5a5a : 0xffffff); const a = -0.9 + i * 0.36; b.position.set(Math.sin(a) * 0.3, 0.46, Math.cos(a) * 0.3); g.add(b); }
  if (leader) {
    const pod = kit.cyl(0.95, 1.05, 0.22, 0x2a3252, 28); pod.position.y = -0.22; g.add(pod); body.position.y = 0;
    const ring = kit.torus(0.9, 0.05, kit.glow(TYPE_COL[ty] || 0xffd23f)); ring.rotation.x = Math.PI / 2; ring.position.y = -0.02; g.add(ring);
    const em = kit.cyl(0.32, 0.32, 0.04, kit.glow(TYPE_COL[ty] || 0xffd23f), 6); em.rotation.x = Math.PI / 2; em.position.set(0, -0.12, 1.02); g.add(em);
  }
  g.userData.refs = { body };
  return g;
}
function healerMesh(part, kit) {
  const g = kit.group();
  const base = kit.cyl(1.35, 1.5, 0.35, 0xe8e2f2, 28); g.add(base);
  const rim = kit.torus(1.2, 0.12, 0xffffff); rim.rotation.x = Math.PI / 2; rim.position.y = 0.32; g.add(rim);
  const water = kit.cyl(1.15, 1.15, 0.04, kit.glow(0x8fe8ff, { opacity: 0.85 }), 28); water.position.y = 0.34; water.name = 'water'; g.add(water);
  const col = kit.cyl(0.18, 0.24, 1.3, 0xffffff, 14); col.position.y = 0.35; g.add(col);
  const bowl = kit.cyl(0.55, 0.25, 0.25, 0xf2ecfa, 20); bowl.position.y = 1.55; g.add(bowl);
  const heart = kit.heart(0.32, 0xff5f8f); heart.position.set(0, 1.95, 0); heart.name = 'heart'; g.add(heart);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; const d = kit.sphere(0.07, kit.glow(0xcff8ff)); d.position.set(Math.sin(a) * 0.5, 1.72, Math.cos(a) * 0.5); d.castShadow = false; g.add(d); }
  const sign = kit.roundedBox(1.0, 0.4, 0.06, 0.05, 0xff8fc8); sign.position.set(0, 0.45, 1.5); sign.rotation.x = -0.35; g.add(sign);
  const plus = kit.box(0.08, 0.26, 0.02, 0xffffff); plus.position.set(0, 0.52, 1.55); plus.rotation.x = -0.35; g.add(plus);
  const plus2 = kit.box(0.26, 0.08, 0.02, 0xffffff); plus2.position.set(0, 0.6, 1.53); plus2.rotation.x = -0.35; g.add(plus2);
  return g;
}
function storageMesh(part, kit) {
  const g = kit.group();
  const body = kit.roundedBox(1.3, 1.9, 0.8, 0.12, 0x4d6dd8); g.add(body);
  const screen = kit.roundedBox(1.0, 0.75, 0.04, 0.05, kit.glow(0x9fe0ff)); screen.position.set(0, 1.0, 0.41); g.add(screen);
  const paw = kit.group(); paw.position.set(0, 1.28, 0.44);
  const pad = kit.blob(0.13, 0x2a5ab8, undefined, 1, 0.85, 0.3); pad.position.y = -0.17; paw.add(pad);
  for (let i = 0; i < 4; i++) { const t = kit.sphere(0.045, 0x2a5ab8); t.position.set((i - 1.5) * 0.09, i === 1 || i === 2 ? 0.04 : 0, 0); paw.add(t); }
  g.add(paw);
  for (let i = 0; i < 4; i++) { const b = kit.cyl(0.07, 0.07, 0.05, [0xff5a5a, 0xffd23f, 0x34c768, 0xffffff][i], 12); b.rotation.x = Math.PI / 2; b.position.set(-0.36 + i * 0.24, 0.42, 0.42); g.add(b); }
  const top = kit.roundedBox(1.45, 0.14, 0.95, 0.06, 0x2a3c8a); top.position.y = 1.9; g.add(top);
  const lamp = kit.sphere(0.09, kit.glow(0x6aff9a)); lamp.position.set(0.5, 2.04, 0); lamp.name = 'lamp'; lamp.castShadow = false; g.add(lamp);
  return g;
}
const PED_X = [-1.7, 0, 1.7];
function starterMesh(part, kit) {
  const g = kit.group();
  const base = kit.roundedBox(5.4, 0.25, 2.2, 0.12, 0xe8dcc8); g.add(base);
  const cols = [str(part, 'col1', 'bloom'), str(part, 'col2', 'ember'), str(part, 'col3', 'brine')];
  PED_X.forEach((x, i) => {
    const p = kit.cyl(0.55, 0.65, 0.75, 0xfaf6ee, 20); p.position.set(x, 0.25, 0); g.add(p);
    const ring = kit.torus(0.56, 0.05, kit.glow(TYPE_COL[cols[i]] || 0xffffff)); ring.rotation.x = Math.PI / 2; ring.position.set(x, 0.98, 0); ring.name = 'starter-ring' + i; g.add(ring);
    const orb = kit.sphere(0.22, kit.glow(TYPE_COL[cols[i]] || 0xffffff, { opacity: 0.55 })); orb.position.set(x, 1.05, 0); orb.name = 'orb' + i; orb.castShadow = false; g.add(orb);
  });
  const board = kit.roundedBox(2.4, 0.5, 0.08, 0.06, 0x2a3252); board.position.set(0, 0.3, 1.2); board.rotation.x = -0.5; g.add(board);
  const stripe = kit.box(2.0, 0.06, 0.02, 0xffd23f); stripe.position.set(0, 0.46, 1.24); stripe.rotation.x = -0.5; g.add(stripe);
  return g;
}
function staticMesh(part, kit) {
  const g = kit.group();
  const ring = kit.cyl(2.0, 2.2, 0.18, 0x9a948c, 32); g.add(ring);
  const top = kit.cyl(1.85, 1.85, 0.04, 0xc8c2b8, 32); top.position.y = 0.18; g.add(top);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; const st = kit.box(0.35, 0.9 + (i % 2) * 0.4, 0.35, 0x8a847c); st.position.set(Math.sin(a) * 2.35, 0, Math.cos(a) * 2.35); st.rotation.y = a; g.add(st); }
  const sig = kit.torus(1.2, 0.05, kit.glow(0xfff2a8, { opacity: 0.8 })); sig.rotation.x = Math.PI / 2; sig.position.y = 0.2; sig.name = 'sigil'; sig.castShadow = false; g.add(sig);
  const egg = kit.blob(0.45, 0xb0a898, undefined, 0.9, 1.2, 0.9); egg.position.y = 0.2; egg.name = 'statue'; g.add(egg);
  return g;
}
function arenaMesh(part, kit) {
  const g = kit.group(); const sf = str(part, 'surface', 'grass');
  const C = { grass: [0x8fd46a, 0x5aa83a], sand: [0xf0d6a0, 0xc8a060], water: [0x8ac8f0, 0x3d8bd0], cave: [0x9a8f88, 0x5a524c], snow: [0xf2f8ff, 0xb8d0e8], sky: [0xf6fbff, 0xc8dcf4] }[sf] || [0x8fd46a, 0x5aa83a];
  const pad = kit.cyl(6.4, 6.6, 0.16, C[0], 48); g.add(pad);
  const rim = kit.torus(6.3, 0.14, C[1]); rim.rotation.x = Math.PI / 2; rim.position.y = 0.02; g.add(rim);
  const line = kit.box(10.8, 0.02, 0.14, kit.glow(0xffffff, { opacity: 0.6 })); line.position.y = 0.165; g.add(line);
  for (const s of [-1, 1]) { const c = kit.torus(1.05, 0.07, kit.glow(s < 0 ? 0x4d8dff : 0xff5a5a, { opacity: 0.8 })); c.rotation.x = Math.PI / 2; c.position.set(0, 0.1, s * 3.1); g.add(c); }
  const ball = kit.cyl(0.8, 0.8, 0.02, kit.glow(0xffffff, { opacity: 0.4 }), 32); ball.position.y = 0.17; g.add(ball);
  return g;
}

// ------------------------------------------------------------------ entities
class Zone extends Mech {
  constructor(part, ctx) { super(part, ctx); this.alwaysActive = true; this.noLod = true; this.ctl = null; this._tried = false; }
  onActiveChange(on){this.ctl?.setActive(on)}
  zoneSize() { return { hx: 4 * (this.scale.x || 1), hz: 4 * (this.scale.z || 1) }; }
  step(dt, ctx) {
    if (!this._tried) { this._tried = true; try { this.ctl = B(ctx)?.zoneController?.(this) || null; } catch (e) { console.error('[bt_zone]', e); } }
    this.ctl?.step(dt);
    // the grass leans away from the hero as they wade through (cheap: the whole patch sways a touch)
    const p = this.player; if (p && this.object3D) { const l = this.playerLocal(); const inside = l && Math.abs(l.x) < 4 && Math.abs(l.z) < 4 && Math.abs(l.y) < 2; this._sw = (this._sw || 0) + ((inside && (p.hSpeed ?? 0) > 1 ? 1 : 0) - (this._sw || 0)) * Math.min(1, dt * 4); this.object3D.children.forEach((c, i) => { if (c.isInstancedMesh) c.rotation.z = Math.sin(this.t * 6 + i) * 0.02 * this._sw; }); }
  }
  dispose() { try { this.ctl?.dispose(); } catch (e) {} super.dispose?.(); }
}
class Trainer extends Mech {
  constructor(part, ctx, leader = false) { super(part, ctx); this.isLeader = leader; this.alwaysActive = true; this.noLod = true; this.ctl = null; this._tried = false; this.walking = false; this.trainerName = str(part, 'name', leader ? 'Captain' : 'Trainer'); this.color = 0xc83a3a; this.displayName = this.trainerName; }
  step(dt, ctx) {
    if (!this._tried) { this._tried = true; try { this.ctl = B(ctx)?.trainerController?.(this) || null; } catch (e) { console.error('[bt_trainer]', e); } }
    this.ctl?.step(dt);
    const b = this.refs.body; if (b) { b.position.y = this.walking ? Math.abs(Math.sin(this.t * 10)) * 0.06 : Math.sin(this.t * 2) * 0.01; b.rotation.z = this.walking ? Math.sin(this.t * 10) * 0.05 : 0; }
  }
  onRuleAction(verb, args, ctx) { if (verb === 'startBattle' && B(ctx)) { if (!B(ctx).active) B(ctx).start({ trainer: this }); return true; } return false; }
  dispose() { try { this.ctl?.dispose(); } catch (e) {} super.dispose?.(); }
}
class Healer extends Mech {
  constructor(part, ctx) { super(part, ctx); this.off = null; this._tried = false; this.water = this.object3D.getObjectByName('water'); this.heart = this.object3D.getObjectByName('heart'); this.fxT = 0; }
  step(dt, ctx) {
    const k = B(ctx);
    if (!this._tried && k) {
      this._tried = true;
      this.off = k.interactable(this, { range: 2.8, prompt:'Rest pets', onUse: () => this.use() });
    }
    if (this.heart) { this.heart.rotation.y += dt * 1.2; this.heart.position.y = 1.95 + Math.sin(this.t * 2) * 0.06; }
    if (this.water) this.water.scale.setScalar(1 + Math.sin(this.t * 3) * 0.01);
    if ((this.fxT -= dt) <= 0) { this.fxT = 0.6; this.burst('sparkle', this.world(0, 1.7, 0), { count: 2, color: 0xcff8ff }); }
  }
  use() {
    const k = B(this.ctx); if (!k) return;
    const price = Math.max(0, Math.round(num(this.part, 'price', 0)));
    if (price && (this.ctx.game?.coins ?? 0) < price) { this.ctx.game?.toast?.(`A rest here costs ${price} coins.`); return; }
    if (price) this.ctx.game?.addCoins?.(-price);
    const n = k.healParty({ at: { pos: [this.pos.x + Math.sin(this.yaw) * 2.6, this.pos.y, this.pos.z + Math.cos(this.yaw) * 2.6], yaw: this.yaw + Math.PI } });
    this.burst('sparkle', this.world(0, 1.4, 0), { count: 30, color: 0xff9ad0 }); this.burst('ring', this.world(0, 0.4, 0), { size: 3, color: 0x9ff2a0 }); this.sfx('heal', { pitch: 1.2 });
    this.ctx.game?.toast?.(n ? `${str(this.part, 'name', 'Rest Spring')}: your ${n === 1 ? 'pet is' : n + ' pets are'} fully healed! This is your new safe spot.` : 'A warm, sparkling spring. Pets rest here.');
    if (n && bool(this.part, 'summary', true)) k.openParty();
  }
  dispose() { try { this.off?.(); } catch (e) {} super.dispose?.(); }
}
class Storage extends Mech {
  constructor(part, ctx) { super(part, ctx); this.off = null; this._tried = false; this.lamp = this.object3D.getObjectByName('lamp'); }
  step(dt, ctx) { const k = B(ctx); if (!this._tried && k) { this._tried = true; this.off = k.interactable(this, { range: 2.4, prompt:'Pet storage', onUse: () => { this.sfx('switch', { pitch: 1.3 }); k.openStorage(); } }); } if (this.lamp) this.lamp.visible = Math.sin(this.t * 3) > -0.6; }
  dispose() { try { this.off?.(); } catch (e) {} super.dispose?.(); }
}
class Starter extends Mech {
  onActiveChange(on){
    this.pets?.setActive(on);
    if(!on&&this.picking)B(this.ctx)?.panel?.();
  }
  constructor(part, ctx) { super(part, ctx); this.off = null; this._tried = false; this.pets = null; this.orbs = [0, 1, 2].map((i) => this.object3D.getObjectByName('orb' + i)); }
  dim() {
    // The whole display closes on a confirmed pick, including other
    // pedestals in this area and a display loaded by a returning player.
    if (this.closed) return;
    this.closed = true;
    this.pets?.dispose(); this.pets = null;
    for (const [i, orb] of this.orbs.entries()) {
      if (orb) orb.visible = false;
      const ring = this.object3D.getObjectByName('starter-ring' + i);
      if (ring) ring.visible = false;
    }
  }
  ids() { return [str(this.part, 'pet1', 'Tumblet'), str(this.part, 'pet2', 'Heximp'), str(this.part, 'pet3', 'Deckcrab')]; }
  step(dt, ctx) {
    const k = B(ctx);
    if (!this._tried && k) {
      this._tried = true;
      const ids = this.ids();
      (k.reg.starter || (k.reg.starter = new Set())).add(this);
      this.off = k.interactable(this, { range: 3.6, prompt: 'Choose a pet', onUse: () => this.use(), can: () => !k.store.starter && !this.picking });
      if (!k.store.starter) {
        try {
          this.pets = k.pedestalPets(this, ids, (i) => this.world(PED_X[i], 1.03, 0));
          if (this.pets) for (const o of this.orbs) if (o) o.visible = false;
        } catch (err) { console.warn('Starter previews unavailable', err); }
      }
    }
    if (k?.store.starter) this.dim();
    if (k && !k.auto && !k.store.starter && this.player && bool(this.part, 'autoOffer', false)) {
      const l = this.playerLocal();
      const distance = Math.min(...PED_X.map(x => Math.hypot(l.x - x, l.z)));
      // Leave room to dismiss the picker without immediately reopening it.
      if (distance > 4.2) this.offered = false;
      if (distance < 2.9 && Math.abs(l.y) < 2.4 && !this.offered && !this.player.dead &&
          !this.player.mounted && !ctx.paused && !ctx.cutscene && !ctx._npcHub?.busy && !k.active) this.use();
    }
    this.pets?.step(dt);
    for (const o of this.orbs) if (o?.visible) o.position.y = 1.05 + Math.sin(this.t * 2) * 0.05;
  }
  async use() {
    const k = B(this.ctx); if (!k || k.store.starter || this.picking) return;
    this.picking = this.offered = true;
    const ids = this.ids();
    let rec;
    try { rec = await k.pickStarter(ids, Math.max(1, Math.round(num(this.part, 'level', 5)))); }
    finally { this.picking = false; }
    if (!rec) return;
    try { this.ctx.rules?.fire?.('petBefriended', { group: 'starter', groups: ['starter', k.speciesFor(rec.species)?.name], entity: this }); } catch (e) {}
    const i = ids.findIndex((id) => k.speciesFor(id)?.id === rec.species);
    if (i >= 0) k.departPedestal?.(rec, this.world(PED_X[i], 1.03, 0));
    this.dim();
    this.burst('confetti', this.world(PED_X[Math.max(0, i)], 1.6, 0), { count: 40 }); this.sfx('oneup');
  }
  dispose() { try { this.off?.(); this.pets?.dispose(); B(this.ctx)?.reg?.starter?.delete(this); } catch (e) {} super.dispose?.(); }
}
class StaticPet extends Mech {
  onActiveChange(on){this.pet?.hide(!on)}
  constructor(part, ctx) { super(part, ctx); this.off = null; this._tried = false; this.pet = null; this.statue = this.object3D.getObjectByName('statue'); this.sigil = this.object3D.getObjectByName('sigil'); this.trainerName = ''; }
  get pid() { return 'static:' + (this.part?.$pid || this.part?.id || str(this.part, 'species', '')); }
  step(dt, ctx) {
    const k = B(ctx);
    if (!this._tried && k) {
      this._tried = true;
      const id=str(this.part,'species','Old Thornback');
      const name=k.speciesFor(id)?.name || id;
      if (!k.isDefeated(this.pid)) {
        this.pet=k.staticPet(this,id,1,bool(this.part,'shimmer',false));
        if (this.pet && this.statue)this.statue.visible=false;
      }
      this.off=k.interactable(this,{range:3.6,prompt:'Meet '+name,onUse:()=>this.use(),can:()=>!!this.pet});
    }
    if (this.sigil) this.sigil.rotation.z += dt * 0.6;
    this.pet?.step(dt);
  }
  use() {
    const k = B(this.ctx); if (!k || !this.pet || k.active) return;
    const sp = k.speciesFor(str(this.part, 'species', 'Old Thornback'));
    return k.start({ wild: { species: sp?.id || str(this.part, 'species', ''), shimmer:bool(this.part,'shimmer',false), level: Math.round(num(this.part, 'level', 20)) }, entity: { pos: this.pos.clone(), object3D: this.pet.m, isRoamer: true }, surface: str(this.part, 'surface', 'grass'), befriend: str(this.part, 'befriend', 'normal'),
      onEnd: (res) => { if (res && (res.outcome === 'win' || res.outcome === 'befriend') && str(this.part, 'respawn', 'never') === 'never') { k.store.defeated[this.pid] = true; k.save(); this.pet?.dispose(); this.pet = null; if (this.statue) this.statue.visible = true; } else if(this.pet)this.pet.hide(!!this.inactive); } });
  }
  dispose() { try { this.off?.(); this.pet?.dispose(); } catch (e) {} super.dispose?.(); }
}
class Arena extends Mech {
  constructor(part, ctx) { super(part, ctx); this._tried = false; }
  arenaDir() { return { x: Math.sin(this.yaw), z: Math.cos(this.yaw) }; }
  step(dt, ctx) { const k = B(ctx); if (!this._tried && k) { this._tried = true; k.register('arena', this); } }
  dispose() { try { B(this.ctx)?.unregister(this); } catch (e) {} super.dispose?.(); }
}

// ------------------------------------------------------------------ defs
const common = { category: 'items', tier: 0, kits: ['battle'] };
const trainerProps = (leader) => ({
  name: T('Name', leader ? 'Captain Rosalind' : 'Rambler Fern', 'Shown in the intro, the battle and rule cards (rules can target this name)'),
  title: T('Title', leader ? 'Bloom Captain' : 'Meadow Rambler', 'Small line under the name in the battle banner'),
  ...(leader ? {
    type: S('Type', TYPES, 'bloom', 'The leader\'s speciality: default party, podium colour and field gimmick'),
    badgeName: T('Badge name', 'Clover Badge', 'Given once when you win; counts in rules as a flag "badge:<name>"'),
    gimmick: BO('Field gimmick', true, 'The battle starts with the type\'s field effect (e.g. Brine: rain for 8 turns, Bloom: overgrowth)'),
    count: N('Party size (auto)', 3, 1, 6, 1, 'Used when the party text is empty'),
  } : {
    cls: S('Class (look + auto party)', CLASS_FR, 'meadow', 'Picks the outfit and, with an empty party, the species pool: ' + CLASS_FR.map((f) => f + ' = ' + CLASS_LABEL[f]).join(', ')),
    rank: S('Rank (auto party)', ['novice', 'adept', 'ace'], 'novice', 'Novice: 2 base pets. Adept: 3-4 incl. middle forms. Ace: 5-6 strong pets'),
  }),
  party: T('Party', '', 'Up to 6, comma separated: "Tumblet 6, Digby 7" (species name + level). Empty = automatic from the class / type'),
  level: N('Level (auto party)', leader ? 14 : 6, 1, 50, 1, 'Level of an automatic party (each pet a little below the strongest)'),
  ai: S('Battle smarts', ['rookie', 'clever', 'champion'], leader ? 'champion' : 'rookie', 'Rookie: often picks the strongest hit. Clever: reads types and switches. Champion: plans two turns ahead'),
  challenge: S('Challenge', ['sight', 'talk', 'rule'], leader ? 'talk' : 'sight', 'Sight: spots you along a line and walks over. Talk: battles when you interact. Rule: only through a startBattle rule'),
  sight: N('Sight (m)', leader ? 0 : 6, 0, 14, 0.5, 'How far it sees along its facing direction (0 = never spots you)'),
  cone: N('Sight cone (deg)', 70, 20, 360, 5, 'Width of the view cone'),
  intro: T('Intro line', leader ? 'Welcome to the Clover Hall. Let the petals decide!' : 'Our eyes met! That means we battle!', 'Said before the battle'),
  win: T('Line when you win', leader ? 'Splendid. You and your pets grow like spring.' : 'Aw, my pets did their best!', 'Said after you beat it'),
  lose: T('Line afterwards', leader ? 'Wear your badge proudly!' : 'Good battle! My pets need a nap.', 'Said if you talk to it again'),
  reward: N('Reward coins', leader ? 60 : 20, 0, 999, 5, 'Coins for the first victory'),
  rewardItem: S('Reward item', BAG_OPTS, leader ? 'full_potion' : 'none', 'A bag item for the first victory'),
  flag: T('Game flag on win', '', 'Remembered in the save (e.g. "beat_fern"): use it in rules and doors'),
  rematch: BO('Rematch', false, 'Talk after winning to choose another battle'),
  rematchGate: T('Rematch requires', '', 'Optional. Use badge:clover_badge, trainer:partID, weather:rain or flag:bridge'),
  rematchParty: T('Rematch team', '', 'Example: Deckcrab 12, Bloomroll 13. Leave blank to strengthen the first team.'),
  rematchLead: T('Guest opener', '', 'Add this species first when reusing the stronger original team'),
  rematchSky: S('Rematch field', ['same', 'downpour', 'heatwave', 'whiteout', 'duststorm'], 'same', 'Override the original field for eight turns'),
  rematchPlan: T('Rematch preview', '', 'Tell players what to prepare for before they accept'),
  rematchCoins: N('Practice coins', 5, 0, 999, 1, 'Repeat prize. Items and badges are only awarded once.'),
});
const defs = [
  {
    ...common, id: 'bt_zone', label: 'Encounter Grass', size: [8, 1, 8], scaleMode: 'xz', scaleLimits: [0.25, 16],
    tags: ['battle', 'pet', 'encounter', 'grass', 'wild', 'zone', 'tall grass', 'befriend', 'catch'],
    description: 'Tall grass full of wild pets (scale it to any size). Roaming: pets walk the patch (touch one to battle; timid ones run, bold ones chase). Rustle: shaking tufts start a battle. Hidden: a surprise roll every few steps. Fill the table by type or type your own list',
    props: {
      name: T('Name', 'Clover Patch', 'Shown in rules (petBefriended, battleWon) and on pets you befriend here'),
      style: S('Style', ['roaming', 'rustle', 'hidden'], 'roaming', 'Roaming: visible pets. Rustle: shaking grass spots. Hidden: a chance every 8 m walked'),
      pets: T('Wild pets', '', 'Comma separated: "Tumblet 40 3-5, Digby 25 4-6" (name, weight, level range). Empty = pets of the Type below'),
      during: S('Change encounters during', ['off','dawn','day','dusk','night','spring','summer','autumn','winter','weekend','weekday','rain','storm','snow','wind','fog'], 'off', 'Choose when to apply the visiting table. For seasons and weekdays, enable Calendar in Level Settings.'),
      change: S('Table change', ['replace','add','remove','multiply','close'], 'replace', 'Multiply scales matching weights. Close stops new wild encounters.'),
      visitors: T('Visiting pets', '', 'Use the wild pet format. For multiply, Heximp 3 triples its chance weight.'),
      encounterOrder: S('Table order', ['priority','listed'], 'priority', 'Priority uses the highest replacement, then applies the changes. Listed reads each row in order and stops at Close.'),
      schedule: T('Extra schedules', '', 'Try dusk > multiply > Heximp 3; rain > add > Deckcrab 2; signal:gate > close. Use When… below Wild pets to edit rows and check odds.'),
      type: S('Type (when the list is empty)', ['any', ...TYPES], 'bloom', 'Fills the table with base pets of this type'),
      levels: T('Levels', '3-6', 'Level range for the automatic table and rows without their own range'),
      density: N('Pets at once', 4, 0, 10, 1, 'Roaming pets alive at once (rustle: spots at once is half of this)'),
      rate: N('Hidden chance (%)', 12, 0, 100, 1, 'Hidden style: chance of a battle every 8 m walked inside'),
      befriend: S('Befriending', ['normal', 'easy', 'off'], 'normal', 'Easy fills hearts faster; off = battles only'),
      shimmer: N('Shimmer odds (%)', 0.4, 0, 10, 0.1, 'Chance a wild pet has its rare shimmering colours'),
      surface: S('Ground look', ['grass', 'sand', 'water', 'cave', 'snow', 'sky'], 'grass', 'Grass colour and the battle pad dressing'),
    },
    emits: ['battleStart', 'battleWon', 'petBefriended'], accepts: ['appear', 'vanish', 'toggle'],
    buildMesh: (part, kit) => zoneMesh(part, kit),
    create: (part, ctx) => new Zone(part, ctx),
  },
  {
    ...common, id: 'bt_trainer', label: 'Pet Trainer', size: [1, 1.8, 1], scaleMode: 'none', npc: true,
    tags: ['battle', 'pet', 'trainer', 'npc', 'rival', 'challenge', 'people'],
    description: 'A trainer with up to 6 pets. Spots you along its sight line, walks over and challenges you (or battles when you talk). Rewards coins, an item or a game flag; rules can react with "wins a pet battle against <name>"',
    props: trainerProps(false),
    emits: ['battleStart', 'battleWon', 'battleLost', 'seen'], accepts: ['startBattle', 'appear', 'vanish', 'toggle'],
    buildMesh: (part, kit) => trainerMesh(part, kit, false),
    colliders: () => [cyl(0.4, 1.6)],
    create: (part, ctx) => new Trainer(part, ctx, false),
  },
  {
    ...common, id: 'bt_leader', label: 'Type Leader', size: [2, 2.1, 2], scaleMode: 'none', npc: true,
    tags: ['battle', 'pet', 'leader', 'captain', 'gym', 'badge', 'boss', 'npc', 'trainer'],
    description: 'A gym-style captain on a podium: a full party of one type, a field gimmick and a badge. Pair it with a gate and a "wins a pet battle against <name>" rule',
    props: trainerProps(true),
    emits: ['battleStart', 'battleWon', 'battleLost'], accepts: ['startBattle', 'appear', 'vanish', 'toggle'],
    buildMesh: (part, kit) => trainerMesh(part, kit, true),
    colliders: () => [cyl(1.0, 0.0, { offset: [0, -0.24, 0] }), cyl(0.4, 1.6)],
    create: (part, ctx) => new Trainer(part, ctx, true),
  },
  {
    ...common, id: 'bt_healer', label: 'Rest Spring', size: [3, 2.3, 3.4], scaleMode: 'none',
    tags: ['battle', 'pet', 'heal', 'healer', 'center', 'spring', 'rest', 'save'],
    description: 'A sparkling spring: interact to heal your whole party (HP, moves, status) and see their summary. It also becomes the spot you return to if your team is beaten',
    props: { name: T('Name', 'Rest Spring', 'Shown when you heal'), price: N('Price (coins)', 0, 0, 500, 5, 'Coins per rest (0 = free)'), summary: BO('Show party after healing', true, 'Opens the party summary after a rest') },
    accepts: ['appear', 'vanish', 'toggle'],
    buildMesh: (part, kit) => healerMesh(part, kit),
    colliders: () => [cyl(1.45, 0.36), cyl(0.25, 1.9)],
    create: (part, ctx) => new Healer(part, ctx),
  },
  {
    ...common, id: 'bt_storage', label: 'Pet Storage', size: [1.5, 2.1, 1], scaleMode: 'none',
    tags: ['battle', 'pet', 'storage', 'box', 'pc', 'den', 'party'],
    description: 'A storage kiosk: 8 boxes of 24. Move pets between your party and the boxes, swap, or release. Pets you befriend with a full party are sent here; nothing is ever lost',
    props: {}, accepts: ['appear', 'vanish', 'toggle'],
    buildMesh: (part, kit) => storageMesh(part, kit),
    colliders: () => [box(1.3, 2.0, 0.8)],
    create: (part, ctx) => new Storage(part, ctx),
  },
  {
    ...common, id: 'bt_starter', label: 'Starter Pedestals', size: [5.4, 1.6, 2.4], scaleMode: 'none',
    tags: ['battle', 'pet', 'starter', 'choose', 'first', 'lab', 'gift'],
    description: 'Three pets on pedestals: walk up and pick your first partner. Set the three species (any of the 180) and their level',
    props: {
      autoOffer: BO('Offer on approach', false, 'Open the picker when the player approaches any pedestal'),
      pet1: speciesField('Pet 1', 'Tumblet'), pet2: speciesField('Pet 2', 'Heximp'), pet3: speciesField('Pet 3', 'Deckcrab'),
      col1: S('Glow 1', TYPES, 'bloom'), col2: S('Glow 2', TYPES, 'ember'), col3: S('Glow 3', TYPES, 'brine'),
      level: N('Level', 5, 1, 50, 1, 'Level the chosen pet starts at'),
    },
    emits: ['petBefriended'],
    buildMesh: (part, kit) => starterMesh(part, kit),
    colliders: () => [box(5.4, 0.25, 2.2), ...PED_X.map((x) => cyl(0.6, 1.0, { offset: [x, 0, 0] }))],
    create: (part, ctx) => new Starter(part, ctx),
  },
  {
    ...common,id:'bt_world_pet',label:'World Pet',tags:['species','creature','animal','friend','wild','decoration','pet'],
    description:'Place a living pet anywhere. It watches nearby players without starting a battle. For a battle use Legend Ring.',
    size:[1.5,1.6,1.5],scaleMode:'uniform',noBatch:true,
    props:{species:speciesField('Species','Tumblet'),shimmer:BO('Shimmer',false,'Use the rare colour palette'),watch:BO('Watch Pip',true,'Turn toward a nearby visitor'),notice:N('Look range',6,1,50,.5,'Distance in local metres')},
    buildMesh:petMesh,colliders:()=>[],create:(p,ctx)=>new WorldPet(p,ctx),
  },
  {
    ...common, id: 'bt_static', label: 'Legend Ring', size: [5, 1.4, 5], scaleMode: 'none',
    tags: ['battle', 'pet', 'legend', 'apex', 'boss', 'static', 'rare', 'wild'],
    description: 'A stone ring where one wild pet waits: an apex, a legend or a gift. Interact to battle it; befriend or beat it once and it is gone for good (or set it to come back)',
    props: {
      species: speciesField('Species', 'Old Thornback'), level: N('Level', 20, 1, 50, 1),
      shimmer:BO('Shimmer',false,'Use the rare colours in the ring, in battle and after befriending'),
      befriend: S('Befriending', ['normal', 'easy', 'off'], 'normal'), respawn: S('Comes back', ['never', 'always'], 'never', 'Never: once beaten or befriended it is gone from this save'),
      surface: S('Pad look', ['grass', 'sand', 'water', 'cave', 'snow', 'sky'], 'grass'),
    },
    emits: ['battleStart', 'battleWon', 'petBefriended'],
    buildMesh: (part, kit) => staticMesh(part, kit),
    colliders: () => [cyl(2.1, 0.2)],
    create: (part, ctx) => new StaticPet(part, ctx),
  },
  {
    ...common, id: 'bt_arena', label: 'Battle Pad', size: [13.2, 0.2, 13.2], scaleMode: 'none',
    tags: ['battle', 'pet', 'arena', 'pad', 'stadium', 'field'],
    description: 'A marked battle pad. Battles that start within 30 m are staged here (your pet on the blue circle, the foe on the red), facing the way the pad faces',
    props: { surface: S('Look', ['grass', 'sand', 'water', 'cave', 'snow', 'sky'], 'grass') },
    buildMesh: (part, kit) => arenaMesh(part, kit),
    colliders: () => [cyl(6.6, 0.16)],
    create: (part, ctx) => new Arena(part, ctx),
  },
];

// ------------------------------------------------------------------ showcase: Clover Route
function buildShowcase() {
  const P = []; let n = 0;
  const add = (type, pos, o = {}) => { const p = { id: 'btl' + ++n, type, pos, rot: 0, yaw: o.yaw || 0, scale: o.scale || [1, 1, 1], props: o.props || {} }; if (o.pid) p.$pid = o.pid; P.push(p); return p; };
  // ground: start meadow, a route north, the hall plateau
  add('ground_slab', [0, 0, 2], { scale: [5, 1, 4] }); //   meadow  x -20..20, z -14..18
  add('ground_slab', [0, 0, -32], { scale: [4, 1, 4.5] }); // route   x -16..16, z -50..-14
  add('ground_slab', [0, 0, -54], { scale: [0.4, 1, 1] }); // bridge  3.2 m wide, z -58..-50 (the gate sits on it)
  add('ground_slab', [0, 0, -70], { scale: [3, 1, 3] }); //   hall    x -12..12, z -82..-58
  add('start', [0, 1, 14], { yaw: 180 });
  add('signpost', [2.6, 1, 11], { props: { text: 'Clover Route: pick a partner at the pedestals, then head north!' } });
  // starter lab corner
  add('bt_starter', [0, 1, 5], { yaw: 180, props: { pet1: 'Tumblet', pet2: 'Heximp', pet3: 'Deckcrab', col1: 'bloom', col2: 'ember', col3: 'brine', level: 5 } });
  add('bt_healer', [-9, 1, 8], { yaw: 90 });
  add('bt_storage', [-9, 1, 2.5], { yaw: 90 });
  // first grass: roaming bloom / gale pets
  add('bt_zone', [-8, 1, -10], { scale: [1.6, 1, 1.4], props: { name: 'Clover Patch', style: 'roaming', pets: 'Tumblet 30 3-5, Flitwing 25 3-5, Digby 20 3-6, Cometpup 10 4-5, Puffling 15 3-5', density: 5 } });
  add('bt_zone', [9, 1, -14], { scale: [1.3, 1, 1.8], props: { name: 'Rustle Meadow', style: 'rustle', pets: 'Sugarmite 25 4-6, Balloonpup 20 4-6, Crumplet 20 4-6, Nipfox 15 5-6, Volthound 15 4-6', density: 6, surface: 'grass' } });
  // trainers on the route
  add('bt_trainer', [3.5, 1, -22], { yaw: -90, pid: 'tr_fern', props: { name: 'Rambler Fern', title: 'Meadow Rambler', cls: 'meadow', party: 'Tumblet 5, Flitwing 6', sight: 6, intro: 'Hey! Fresh grass means fresh battles!', win: 'Wow, your partner is strong already!', reward: 25, rewardItem: 'potion' } });
  add('bt_trainer', [-4, 1, -34], { yaw: 90, pid: 'tr_marlo', props: { name: 'Deckhand Marlo', title: 'Deckhand', cls: 'tide', party: 'Deckcrab 6, Dartle 7', sight: 7, intro: 'Ahoy! My crew could use the practice!', win: 'Sunk! Fair and square.', reward: 30 } });
  add('bt_trainer', [4, 1, -44], { yaw: -90, pid: 'tr_bun', props: { name: 'Baker Bun', title: 'Crumb Baker', cls: 'crumb', party: 'Sugarmite 7, Peapod 7, Wobblet 8', ai: 'clever', sight: 6, intro: 'Fresh out of the oven: my pets!', win: 'Crumbs... well baked, friend.', reward: 40, rewardItem: 'super_potion' } });
  // second healer before the hall
  add('bt_healer', [-6, 1, -47], { yaw: 90, props: { name: 'Hall Spring' } });
  add('bt_arena', [0, 1, -66], { yaw: 0 });
  // the gate: opens when you beat Baker Bun (rule) — leader hall behind it
  add('door', [0, 1, -53], { props: { channel: 'hall_gate', $group: 'hall_gate' } });
  add('signpost', [2.8, 1, -48], { props: { text: 'Clover Hall. The gate opens for whoever beats Baker Bun.' } });
  add('bt_leader', [0, 1, -76], { yaw: 0, pid: 'ld_rosalind', props: { name: 'Captain Rosalind', title: 'Bloom Captain', type: 'bloom', party: 'Budroll 9, Moundlord 10, Bloomroll 11', badgeName: 'Clover Badge', ai: 'clever', rematch: true, rematchParty: 'Deckcrab 11, Moundlord 12, Bloomroll 13', rematchSky: 'downpour', rematchPlan: 'Deckcrab leads in the rain. Can you weather its opening and save a counter for Bloomroll?', intro: 'You made it through the route. Let the petals decide!' } });
  // the legend in the corner of the route
  add('bt_static', [-14, 1, -40], { yaw: 60, pid: 'lg_thornback', props: { species: 'Old Thornback', level: 12, befriend: 'easy' } });
  add('signpost', [-11, 1, -37], { props: { text: 'Something very old sleeps in that ring. Bring a strong team.' } });
  // dressing
  for (const [x, z] of [[-16, 14], [15, 12], [-16, -2], [16, -4], [-15, -24], [14, -28], [-13, -47], [12, -46], [-10, -78], [10, -78], [16, 4], [-16, -14]]) add('tree', [x, 1, z]);
  for (const [x, z] of [[6, 10], [-5, 12], [12, -2], [-3, -18], [7, -36], [-9, -46]]) add('flowers', [x, 1, z]);
  for (const [x, z] of [[2, -6], [-2, -26], [2, -48]]) add('coin', [x, 1.5, z]);
  return {
    version: 1, name: 'Clover Route: a Pet Battle Adventure', franchise: 'meadow',
    settings: { sky: 'day', killY: -20, timeLimit: 0, gravity: 1,
      objectives: [{ type: 'flag', tag: 'badge_clover', label: 'Win the Clover Badge from Captain Rosalind', optional: false }], objectiveMode: 'all' },
    ext: {
      battle: { v: 1, rules: { levelCap: 50, benchXp: true }, bag: { potion: 4, super_potion: 1, tonic: 2, revive_bell: 1 }, tools: { treat: 8, net: 1, sweet_treat: 3, spicy_treat: 3, feast: 1 } },
      rules: [
        { id: 'r_gate', name: 'Beat Baker Bun to open the hall', when: { on: 'battleWon', group: 'Baker Bun' }, then: [{ do: 'open', group: 'hall_gate' }, { do: 'toast', text: 'The Clover Hall gate swings open!' }] },
        { id: 'r_badge', name: 'Badge = level goal', when: { on: 'battleWon', group: 'Captain Rosalind' }, then: [{ do: 'setGameFlag', flag: 'badge_clover' }, { do: 'win' }] },
        { id: 'r_first', name: 'First friend', when: { on: 'petBefriended' }, then: [{ do: 'toast', text: 'A new friend! Check them at the Pet Storage or a Rest Spring.' }] },
      ],
    },
    parts: P,
  };
}
let _sc = null;
export const battleShowcase = () => (_sc ||= buildShowcase());
export default defs;
