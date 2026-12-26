// The approved Zoom Boots and Gilded Cape on the game's own Lad and Lass. The shapes are the gallery's (successor/models/pieces); here they
// follow his soft limbs (ladrig.js) and his poses (ladanim.js).
//   const w = new LadPowers(pm); w.set({ boots: { palette }, cape: { palette } })   what he wears now. A power left out, or false, is off
//   w.off() / w.on()   before and after his clothes change: they take the place of his own shoes and scarf tails, and give them back
//   w.update(dt, p)    once a frame, when the pose is final
//   w.boots.on         thick soles: ladanim.js asks how high they hold his ankles (ankle) and lifts his hips by LIFT
//   w.boots.streak(dt, speed)   the tail of speed behind him (zoomTail.js)
//   w.push(j, z)       foot j has just pushed off, z metres in front of his middle: the little kick of the zoom run
// Each is made when he first puts it on and kept until he is gone, so a rewind only has to show or hide it.
import * as THREE from 'three';
import { bootMats, capeMats } from '../../gfx/powerModels.js';
import { gameMaterial } from '../../gfx/modelMaterial.js';
import { wornGeos, caster, soleUnder, zoomKick, KICK, LIFT as UNITS } from '../../successor/models/pieces/_zoom_boots_worn.js';
import { WornCape } from '../../successor/models/pieces/_gilded_cape_worn.js';
import { SLIM } from './lass.js';
import { ZoomTail } from './zoomTail.js';
import { BOOTS_PALETTE } from '../../gfx/powerModels.js';
import { wrapAngle } from '../../core/math.js';

const V3 = THREE.Vector3, Q = THREE.Quaternion, S = 1.25; // the models' units to metres
export const LIFT = UNITS * S;
export const ankle = (pitch) => soleUnder(pitch) * S; // floor to ankle, with the sole tipped by pitch
export const ZOOM = 9; // m/s: from here on the boots kick
const sat = (x) => Math.min(1, Math.max(0, x)), step = (a, b, x) => { const t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const _v = new V3(), _w = new V3(), _q = new Q(), _q2 = new Q(), _m = new THREE.Matrix4(), X = new V3(1, 0, 0), Y = new V3(0, 1, 0);

// a leg as the cape feels it, down the shin to the toes: height and depth from the ankle, radius. In the Zoom Boots, and in his own shoes
const STOUT = [[0.08, 0, 0.16], [-0.14, -0.04, 0.19], [-0.15, 0.1, 0.185], [-0.17, 0.24, 0.165]], SHOE = [[0.1, 0.01, 0.1], [-0.03, 0, 0.12], [-0.05, 0.1, 0.11], [-0.06, 0.18, 0.09]];
// a material of his own: it fades, darkens and glows with the rest of him (PlayerModel.mats)
function ownMat(pm, src) {
  const m = src.clone(); m.userData = { ...src.userData }; if (m.emissive) { m.emissive.multiplyScalar(m.emissiveIntensity); m.emissiveIntensity = 1; }
  m.userData.baseColor = m.color.clone(); m.userData.baseEmissive = m.emissive ? m.emissive.clone() : new THREE.Color(0); pm.mats.push(m); return m;
}
// the same materials in other colours
function repaint(mats, src) { mats.forEach((m, i) => { const s = src[i]; m.map = s.map; m.emissiveMap = s.emissiveMap; m.userData.baseColor.copy(s.color); m.color.copy(s.color); if (m.emissive) { m.userData.baseEmissive.copy(s.emissive).multiplyScalar(s.emissiveIntensity); m.emissive.copy(m.userData.baseEmissive); } m.needsUpdate = true; }); }

class Worn {
  constructor(pm, paint) { this.pm = pm; this.paint = paint; this.mats = paint(null).map((m) => ownMat(pm, m)); this.colours = ''; this.on = false; this.hidden = []; this.meshes = []; this.geos = []; }
  mesh(geo, mat, parent, name) { const m = geo.attributes.skinIndex ? new THREE.SkinnedMesh(geo, mat) : new THREE.Mesh(geo, mat); m.name = name; m.castShadow = true; m.receiveShadow = false; m.frustumCulled = false; m.visible = false; m.userData.noBatch = true; parent.add(m); this.meshes.push(m); this.geos.push(geo); return m; }
  show(on, palette) {
    const c = JSON.stringify(palette || null); if (on && c !== this.colours) { this.colours = c; repaint(this.mats, this.paint(palette)); }
    this.on = on; for (const m of this.meshes) m.visible = on;
    if (on) for (const o of this.covers()) if (o.visible && !this.meshes.includes(o)) { o.visible = false; this.hidden.push(o); }
    if (!on) { for (const o of this.hidden) o.visible = true; this.hidden = []; }
  }
  dispose() { for (const m of this.meshes) m.removeFromParent(); for (const g of this.geos) g.dispose(); }
}

// One stiff shaft on the ankle and the foot under it: a boot bends only there
class Boots extends Worn {
  constructor(pm) {
    super(pm, bootMats); this.bones = []; this.kicks = []; const slim = pm.who === 'lass' ? SLIM.foot : 1;
    for (const j of [0, 1]) {
      const foot = new THREE.Bone(), shaft = new THREE.Bone(); for (const b of [foot, shaft]) b.scale.set(S * slim, S, S * slim); pm.boots[j].add(foot); pm.legs[j].add(shaft); this.bones.push({ foot, shaft });
      const skeleton = new THREE.Skeleton([foot, shaft], [new THREE.Matrix4(), new THREE.Matrix4()]);
      wornGeos(j ? 1 : -1).forEach((g, i) => { const m = this.mesh(g, this.mats[i], pm.bodyG, 'zoomBoots'); m.customDepthMaterial = this.shade ||= caster(0, -0.085); m.bind(skeleton, new THREE.Matrix4()); });
    }
  }
  covers() { return this.pm.boots.flatMap((b) => b.children.filter((o) => !o.isBone)); }
  update(dt) {
    const pm = this.pm;
    for (const j of [0, 1]) {
      const { shaft } = this.bones[j], boot = pm.boots[j], leg = pm.legs[j], tilt = pm.limbs.leg[j].tilt;
      _q.setFromAxisAngle(X, tilt); _q2.copy(_q).invert().multiply(boot.quaternion); const yaw = 2 * Math.atan2(_q2.y, _q2.w); // the shaft follows the shin, and turns with the toe
      shaft.quaternion.copy(_q).multiply(_q2.setFromAxisAngle(Y, yaw)); _v.set(0, -1, 0).applyQuaternion(_q).applyQuaternion(leg.quaternion);
      shaft.position.copy(boot.position).addScaledVector(_w.set(0, 1, 0).applyQuaternion(_q), -0.02 * step(0.35, 0.9, Math.atan2(-_v.z, -_v.y))); // slips down a little when the leg swings far back, clear of the seat of his shorts
    }
    for (const k of this.kicks) if (k?.visible) { k.userData.age += dt; k.userData.kick.userData.play(k.userData.age / KICK); k.visible = k.userData.age < KICK; }
  }
  push(j, z) {
    const pm = this.pm, at = pm.shadow?.parent; if (!at) return; // it stays where he pushed off, so it belongs to the level, beside his shadow
    let k = this.kicks[j]; if (!k) { k = this.kicks[j] = new THREE.Group(); const m = zoomKick(); m.material = gameMaterial(m.material); k.name = 'zoomKick'; k.add(m); k.userData.kick = m; k.userData.noBatch = m.userData.noBatch = true; }
    if (k.parent !== at) at.add(k);
    pm.root.updateWorldMatrix(true, false); at.updateWorldMatrix(true, false);
    _m.copy(at.matrixWorld).invert().multiply(pm.root.matrixWorld).decompose(k.position, k.quaternion, k.scale); k.position.copy(pm.root.localToWorld(_v.set((j ? 1 : -1) * 0.15, 0.01, z))); at.worldToLocal(k.position);
    k.userData.age = 0; k.visible = true; k.userData.kick.userData.play(0);
  }
  // the tail of speed, in the colour of the boots: PlayerModel.finishTrails, once he is where he is drawn
  streak(dt, speed) { const pm = this.pm; (this.tail ||= new ZoomTail()).paint(this.red); this.tail.update(dt, pm.root, speed, pm.shadow?.parent, pm.growScale, pm.opacity); }
  show(on, palette) { super.show(on, palette); this.red = palette?.boot || BOOTS_PALETTE[0].design; if (!on) this.tail?.reset(); if (!on) for (const k of this.kicks) if (k) k.visible = false; }
  dispose() { super.dispose(); this.tail?.dispose(); this.shade?.dispose(); for (const k of this.kicks) if (k) { k.removeFromParent(); k.userData.kick.geometry.dispose(); } }
}

class Cape extends Worn {
  constructor(pm) {
    super(pm, capeMats); const g = this.g = new THREE.Group(); g.name = 'gildedCape'; g.position.y = -pm.torso.position.y; pm.torso.add(g); // the cloth is made in metres from the floor he stands on
    this.cape = new WornCape({ add: (geo, mat, parent, o) => this.mesh(geo, mat, parent, o.name) }, g, this.mats);
    this.touch = new Float32Array(40); this.hands = [new V3(), new V3()]; this.raise = [0, 0]; this.floor = new Float32Array(4); this.w = { stand: 1, run: 0, fall: 0, glide: 0 };
    this.o = { yaw: 0, heading: 0, lean: 0, hands: this.hands, raise: this.raise, touch: this.touch, legs: this.legs = new Float32Array(32), floor: null };
  }
  covers() { return [this.pm.scarfTail]; }
  // a point s of the way down a limb, d metres further, as the cape sees it
  point(L, pivot, inv, k, out, d = 0) { const i = Math.round(k * (L.cy.length - 1)); out.set(0, L.cy[i], L.cz[i]); if (d) out.add(_w.set(0, -d, 0).applyAxisAngle(X, L.tilt)); out.applyQuaternion(pivot.quaternion).add(pivot.position); if (inv) out.applyMatrix4(inv); out.y -= this.g.position.y; return out; }
  put(i, v, r) { this.touch.set([v.x, v.y, v.z, r], i * 4); }
  update(dt, p) {
    const pm = this.pm, o = this.o, w = this.w, sp = Math.hypot(p.vel.x, p.vel.z), st = p.state, air = !p.grounded && !p.mounted && !p.climb && st !== 'ledge' && st !== 'swim';
    pm.torso.updateMatrix(); const inv = _m.copy(pm.torso.matrix).invert();
    for (const j of [0, 1]) {
      const A = pm.limbs.arm[j], L = pm.limbs.leg[j], arm = pm.arms[j], leg = pm.legs[j], e = this.point(A, arm, null, 0.5, _v); this.put(j * 4, e, 0.115);
      const ex = e.x, ey = e.y, ez = e.z, h = this.point(A, arm, null, 1, this.hands[j], 0.12); this.put(j * 4 + 1, h, 0.168); this.put(8 + j, _v.set(ex + (h.x - ex) * 0.4, ey + (h.y - ey) * 0.4, ez + (h.z - ez) * 0.4), 0.115); // elbow, mitten, and between them
      this.raise[j] = step(-0.6, 0.15, (ey + this.g.position.y - arm.position.y) / (A.length * 0.5));
      this.put(j * 4 + 2, this.point(L, leg, inv, 0.5, _v), 0.13); this.put(j * 4 + 3, this.point(L, leg, inv, 1, _v, 0.06), 0.16); // knee, heel
      for (const [i, [y, z, r]] of (pm.powerWear.boots?.on ? STOUT : SHOE).entries()) { // shin, heel and toes
        _v.set(0, y, z).applyQuaternion(pm.boots[j].quaternion).add(pm.boots[j].position).applyQuaternion(leg.quaternion).add(leg.position).applyMatrix4(inv); this.legs.set([_v.x, _v.y - this.g.position.y, _v.z, r], (j * 4 + i) * 4);
      }
    }
    const glide = st === 'glide' ? 1 : 0, fall = air && !glide ? step(-1, -11, p.vel.y) : 0, run = (1 - fall) * sat((p.mounted ? Math.hypot(p.mounted.vel?.x || 0, p.mounted.vel?.z || 0) : sp) / 8.5) * (st === 'swim' ? 0.6 : 1), k = 1 - Math.exp(-dt / 0.09);
    for (const [n, v] of [['glide', glide], ['fall', fall], ['run', run], ['stand', 1 - fall - run]]) w[n] += (v - w[n]) * k;
    const pitch = pm.flipG.rotation.x + pm.torso.rotation.x + pm.leanG.rotation.x; o.lean = Math.sin(pitch) * 1.08; // smooth all the way round a somersault
    o.yaw = pm.torso.rotation.y; o.heading = wrapAngle(pm.root.rotation.y + pm.spinG.rotation.y);
    if (p.grounded) { // the floor, as his chest sees it: a crouch must not push the hem through it
      pm.root.updateWorldMatrix(true, false); this.g.updateWorldMatrix(true, false); _m.copy(this.g.matrixWorld).invert().multiply(pm.root.matrixWorld); _w.set(0, 1, 0).transformDirection(_m); _v.setFromMatrixPosition(_m); this.floor[0] = _w.x; this.floor[1] = _w.y; this.floor[2] = _w.z; this.floor[3] = _w.dot(_v) + 0.035; o.floor = this.floor;
    } else o.floor = null;
    this.cape.update(pm.time, w, o);
  }
}

export class LadPowers {
  constructor(pm) { this.pm = pm; this.want = {}; this.boots = this.cape = null; }
  set(want) { this.want = want; this.on(); }
  on() {
    for (const [id, Kind] of [['boots', Boots], ['cape', Cape]]) { const w = this.want[id]; if (w) this[id] ||= new Kind(this.pm); this[id]?.show(!!w, w?.palette); }
  }
  off() { this.boots?.show(false); this.cape?.show(false); }
  update(dt, p) { if (this.boots?.on) this.boots.update(dt); if (this.cape?.on) this.cape.update(dt, p); }
  push(j, z) { if (this.boots?.on) this.boots.push(j, z); }
  dispose() { this.boots?.dispose(); this.cape?.dispose(); }
}
