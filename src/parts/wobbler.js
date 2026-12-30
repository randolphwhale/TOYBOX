// The Wobbler of the successor, beside the legacy one (enemy_walker). It thinks and fights exactly like that one (enemies_ai.js); its body is
// successor/models/pieces/enemy_walker.js. The movements w saw in the gallery are driven here by what it does: its steps follow the ground.
import * as THREE from 'three';
import * as K from '../successor/models/kit.js';
import model, { DESIGN, SKIN, face } from '../successor/models/pieces/enemy_walker.js';
import { template } from '../gfx/modelTemplate.js';
import { pickedColour, shadeOf } from '../gfx/paletteShades.js';
import { alertMark, makeRig } from './enemies_models.js';
import { Wobbler as Legacy } from './enemies_ai.js';
import { sizeOf } from './sizes.js';
import legacy from './enemies.js';

export const WOBBLER_PALETTE = [['body', 'Body'], ['shoes', 'Shoes'], ['sprout', 'Sprout']].map(([key, label]) => ({ key, label, design: DESIGN[key] }));
const JOINTS = ['hips', 'body', 'sprout', 'footL', 'footR'];
export function wobblerMesh(part, kit) {
  const own = part?.props?.$look?.palette || {}, c = {}, size = sizeOf(def, part) || 'm';
  if (own.body) c.skin = SKIN.map((h) => shadeOf(h, DESIGN.body, pickedColour(own.body))); for (const k of ['shoes', 'sprout']) if (own[k]) c[k] = pickedColour(own[k]);
  const look = template('wobbler' + (size === 's' || size === 'xl' ? size : '') + JSON.stringify(c), () => { const g = model.build({ size, colors: c }); g.userData = {}; g.traverse((o) => { o.userData = {}; }); return g; }).clone();
  const r = makeRig(kit, 1), J = r.joints = {}, rest = {}; r.inner.add(look); // the middle it is turned about when it is thrown
  for (const k of JOINTS) { const o = (J[k] = look.getObjectByName(k)); rest[k] = [o.position.clone(), o.rotation.clone()]; }
  r.rest = () => { for (const k of JOINTS) { J[k].position.copy(rest[k][0]); J[k].rotation.copy(rest[k][1]); J[k].scale.set(1, 1, 1); } return J; };
  r.face = look.getObjectByName('face'); r.face.material = r.face.material.clone(); r.feet = [J.footL, J.footR];
  r.alert = alertMark(kit, 1.35); r.root.add(r.alert); return r.root;
}
const { clamp, sstep, jelly } = K;
export class Wobbler extends Legacy {
  constructor(part, ctx) { super(part, ctx); this.step = this.t; this.go = 0; this.hitT = this.landT = 9; this.air = false; }
  onDamaged(...a) { this.hitT = 0; return super.onDamaged(...a); }
  show(mode) { const m = this.rig.face, map = face(mode); if (m.material.map !== map) m.material.map = map; }
  animate(dt) {
    const J = this.rig.rest(), v = this.body.vel, sc = this.sc, speed = Math.hypot(v.x, v.z) / sc, ground = this.body.grounded, t = this.t, B = this._brawl, wide = this.state === 'notice';
    const run = clamp((speed - 2.2) / 1, 0, 1), rate = (1 + 0.6 * Math.min(speed, 5)) * K.TAU, reach = Math.min(0.2, speed / rate); // the foot on the ground goes back as fast as the ground does
    this.go += ((ground && speed > 0.15 && !B ? 1 : 0) - this.go) * (1 - Math.exp(-dt / 0.07)); if (ground) this.step += rate * dt * Math.min(1, speed * 4);
    if (!ground) this.air = true; else if (this.air) { this.air = false; this.landT = 0; } this.landT += dt; this.hitT += dt;
    const g = this.go, s = Math.sin(this.step), calm = 1 - g;
    J.hips.rotation.z = s * 0.12 * g + 0.03 * K.wave(t, 0.35) * calm; J.hips.rotation.x = 0.18 * run * g; J.hips.position.y += Math.abs(Math.cos(this.step)) * 0.04 * g;
    J.sprout.rotation.z += -s * 0.3 * g + 0.08 * K.wave(t, 0.7, -0.15) * calm + 0.5 * jelly(this.hitT - 0.07, 2.4, 3); J.sprout.rotation.x = -0.4 * run * g;
    [J.footL, J.footR].forEach((f, i) => { const p = this.step + i * Math.PI; f.position.z += Math.cos(p) * reach * g; f.position.y += Math.max(0, -Math.sin(p)) * 0.1 * g; });
    let q = 0.06 * Math.cos(this.step * 2) * g + 0.03 * K.wave(t, 0.7) * calm; // the body squashes and stretches
    if (!ground) q -= clamp(Math.abs(v.y) / sc * 0.02, 0, 0.12); else if (this.landT < 1) q += 0.2 * jelly(this.landT, 3.5, 5);
    if (this.hitT < 1.4) q += this.hitT < 0.08 ? 0.5 * this.hitT / 0.08 : 0.5 * jelly(this.hitT - 0.08, 2.7, 4);
    this.squeeze(J, q); if (!ground) for (const f of [J.footL, J.footR]) { f.position.y -= 0.03; f.rotation.x = 0.35; } // toes down in the air
    this.show(B && B.mode !== 'stun' ? 'dizzy' : this.hitT < 0.5 || B ? 'shut' : wide ? 'wide' : t % 3.3 < 0.12 ? 'shut' : 'open');
  }
  squeeze(J, k) { k = clamp(k, -0.3, 0.8); J.body.scale.set(1 + k * 0.5, 1 - k, 1 + k * 0.5); }
  updateDeath(dt) { // stamped on: the plum goes flat between its shoes and the sprout stands up. Every other end is the usual one
    super.updateDeath(dt); if (this._removed) return; this.show('dizzy'); if (this.dying?.style !== 'squash') return;
    this.rig.base.scale.set(1, 1, 1); const f = sstep(0, 0.07, this.dying.t), J = this.rig.rest(); this.squeeze(J, 0.72 * f); J.hips.position.y -= 0.06 * f; J.sprout.scale.y = 1 + 1.6 * f;
    for (const [k, s] of [['footL', -1], ['footR', 1]]) { J[k].position.x += s * 0.14 * f; J[k].position.z += 0.2 * f; }
  }
}
const old = legacy.find((d) => d.id === 'enemy_walker');
const def = { ...old, id: 'wobbler', size: [1.02, 1.06, 1], palette: WOBBLER_PALETTE, props: structuredClone(old.props), buildMesh: wobblerMesh, create: (part, ctx) => new Wobbler(part, ctx) };
export default [def];
