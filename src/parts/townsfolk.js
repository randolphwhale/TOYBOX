// Townsfolk of the successor: people on the shared body (successor/models/people.js), beside the legacy ones (systems/npc.js, _base/quests.js). They
// talk, wander, trade and give quests exactly as those do; only their body and how it moves is new. Each person is a model with a make(colors).
import * as THREE from 'three';
import { DESIGN as BAKER, makeBaker } from '../successor/models/pieces/npc_meadow_baker.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { gameMaterial } from '../gfx/modelMaterial.js';
import { pickedColour } from '../gfx/paletteShades.js';
import { defineNPC, NPC } from '../systems/npc.js';

const _m = new THREE.Matrix4(), _v = new THREE.Vector3(), whoOf = new WeakMap(), clamp = THREE.MathUtils.clamp, turn = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const slots = (design, names) => Object.entries(names).map(([key, label]) => ({ key, label, design: design[key] }));
const solesOf = (who) => { // the lowest points of each shoe, as its foot sees them
  who.root.updateMatrixWorld(true); const out = {};
  for (const k of ['L', 'R']) { const foot = who.joints['foot' + k], to = foot.matrixWorld.clone().invert(), all = []; foot.traverse((o) => { const p = o.isMesh && o.geometry.attributes.position; if (p) for (let i = 0; i < p.count; i++) all.push(new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld).applyMatrix4(to)); });
    out[k] = Array.from({ length: 5 }, (_, i) => { const a = (i / 4 - 0.5) * 1.6; return all.reduce((b, p) => (p.y * Math.cos(a) + p.z * Math.sin(a) < b.y * Math.cos(a) + b.z * Math.sin(a) ? p : b), all[0]); }); }
  return out;
};
// Fewer pieces to draw: everything plain on one joint becomes one mesh, with its colours in the vertices, and what a sleeve or trouser leg ends in (hand, loaf, boot) joins that.
function join(root) {
  root.updateMatrixWorld(true); const all = [], sets = new Map(); root.traverse((o) => { if (o.isMesh && !o.material.map && !o.material.transparent) all.push(o); });
  for (const m of all) if (m.isSkinnedMesh) { const { bones, boneInverses } = m.skeleton, end = bones.at(-1), more = end.children.filter((x) => x.isBone); // the hand and the foot bend on
    if (more.length) m.skeleton = new THREE.Skeleton([...bones, ...more], [...boneInverses, ...more.map((x) => boneInverses.at(-1).clone().invert().multiply(x.matrix).invert())]); }
  for (const o of all) { const limb = o.isSkinnedMesh ? o : all.find((m) => m.isSkinnedMesh && m.skeleton.bones.includes(o.parent)), key = limb || o.parent; if (!sets.has(key)) sets.set(key, []); sets.get(key)[o === limb ? 'unshift' : 'push'](o); }
  for (const list of sets.values()) {
    const [first] = list; if (list.length < 2) continue; const limb = first.isSkinnedMesh && first, back = first.matrixWorld.clone().invert(), geos = list.map((o) => {
      const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(), n = g.attributes.position.count, c = new Float32Array(n * 3), had = o.material.vertexColors && g.attributes.color, m = o.material.color;
      for (let i = 0; i < n; i++) { c[i * 3] = m.r * (had ? had.getX(i) : 1); c[i * 3 + 1] = m.g * (had ? had.getY(i) : 1); c[i * 3 + 2] = m.b * (had ? had.getZ(i) : 1); }
      g.setAttribute('color', new THREE.BufferAttribute(c, 3));
      if (o !== first) { const b = limb ? limb.skeleton.bones.indexOf(o.parent) : -1; g.applyMatrix4(b < 0 ? back.clone().multiply(o.matrixWorld) : limb.bindMatrixInverse.clone().multiply(limb.skeleton.boneInverses[b].clone().invert()).multiply(o.matrix));
        if (limb) { g.setAttribute('skinIndex', new THREE.BufferAttribute(Uint16Array.from({ length: n * 4 }, (_, i) => (i % 4 ? 0 : b)), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(Float32Array.from({ length: n * 4 }, (_, i) => (i % 4 ? 0 : 1)), 4)); } }
      for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color', 'skinIndex', 'skinWeight'].includes(k)) g.deleteAttribute(k); return g; });
    const one = mergeGeometries(geos); if (!one) continue; first.geometry = one; const both = list.some((o) => o.material.side === THREE.DoubleSide); first.material = first.material.clone(); if (both) first.material.side = THREE.DoubleSide; first.material.color.set(0xffffff); first.material.vertexColors = true; for (const o of list.slice(1)) o.removeFromParent();
  }
}
export function personMesh(part, make, palette, hem = 1) { // hem: how much of a full step a long smock leaves
  const own = part?.props?.$look?.palette || {}, c = {}; for (const { key } of palette) if (own[key]) c[key] = pickedColour(own[key]);
  const who = make(c); who.soles = solesOf(who); const face = who.rig.headMat, g = new THREE.Group(); g.add(who.root);
  who.root.traverse((o) => { o.userData = {}; if (o.isMesh) { const head = o.material === face; o.material = gameMaterial(o.material); if (head) who.rig.headMat = o.material = o.material.clone(); } }); // each has a face of its own
  join(g); who.rig.F = { ...who.rig.F }; who.move(0.6, 'idle', { hold: true, dt: 1 }); who.hem = hem;  who.thigh = -who.joints.shinL.position.y; who.shank = -who.joints.footL.position.y; who.leg = (who.thigh + who.shank) * who.joints.hips.parent.scale.y; whoOf.set(g, who); g.userData.npcHeight = 2.4; return g;
}
// solid like a ride: Lad walks round him and bounces off his hat
const box = (r, y0, y1) => ({ x0: -r, x1: r, z0: -r, z1: r, y0, y1 }), BODY = [box(0.42, 0, 1), box(0.5, 1, 2.3)];
export class Person extends NPC {
  constructor(part, ctx, rec) { super(part, ctx, rec); this.who = whoOf.get(this.object3D); this.solidBody = true; this.rideBoxes = BODY; this.gait = this.who && { ...this.who.rig.F }; this.stepAt = 0; this.step = 0; this.stride = 0; this.duckT = 9; this.waveT = 0; this.look = { x: 0, y: 0 }; }
  say(text, t) { if (text && text === this.barkText && !this.talking) this.waveT = 1.8; super.say(text, t); }
  onPlayerContact(player, contact) { super.onPlayerContact(player, contact); if (contact?.kind === 'stomp') { this.duckT = 0; this.visScale.set(1.06, 0.9, 1.06); } } // head and hat give way, not the whole person
  walk(at, a, much) { // one shoe stays where it is set down while he passes over it, and the other comes forward through the air
    if (much < 0.01) return; const J = this.who.joints, mix = (o, x) => { o.rotation.x += (x - o.rotation.x) * much; };
    const { thigh: T, shank: B } = this.who, L = T + B, reach = L * Math.sin(a), high = L * Math.cos(a) * 0.985, up = 0.02 + reach * 0.45, lean = J.hips.rotation.x;
    for (const [k, off] of [['L', 0.25], ['R', 0.75]]) { let u = at / (2 * Math.PI) - off; u -= Math.floor(u); const down = u < 0.5, s = Math.PI * (2 * u - 1), z = reach * (down ? 1 - 4 * u : -Math.cos(s)), h = high - (down ? 0 : up * Math.sin(s)), d = Math.min(L * 0.999, Math.hypot(z, h));
      const hip = -Math.atan2(z, h) - Math.acos(clamp((T * T + d * d - B * B) / (2 * T * d), -1, 1)), knee = Math.PI - Math.acos(clamp((T * T + B * B - d * d) / (2 * T * B), -1, 1));
      mix(J['leg' + k], hip - lean); mix(J['shin' + k], knee); mix(J['foot' + k], -hip - knee - (down ? 0 : 0.12 * Math.sin(s))); }
  }
  stand() { // the lower shoe rests on the ground, however the legs are bent
    const { soles, joints: J } = this.who; let low = Infinity; J.hips.updateMatrix();
    for (const k of ['L', 'R']) { _m.copy(J.hips.matrix); for (const j of ['leg', 'shin', 'foot']) { const o = J[j + k]; o.updateMatrix(); _m.multiply(o.matrix); } for (const p of soles[k]) low = Math.min(low, _v.copy(p).applyMatrix4(_m).y); }
    const body = J.hips.parent; if (Number.isFinite(low)) body.position.y = -low * body.scale.y;
  }
  _animate(dt, pd) {
    const W = this.who; if (!W) return; const F = W.rig.F, G = this.gait, sc = this.scale.y || 1, v = Math.min(7.5, Math.hypot(this.body.vel.x, this.body.vel.z)) / sc, typing = this.talking && this.hub.dlg?.typing, glad = ['smile', 'heart', 'note'].includes(this.emoteKind);
    this.waveT -= dt; this.duckT += dt; let anim = 'idle', at = this.t;
    if (v > 0.25) { // his steps are as long as the way he goes: slow and short, or quick and long
      const full = G.stride * W.hem, leg = W.leg, rate = clamp(v * Math.PI / (2 * leg * full * 0.85), 7, Math.min(25, 12 + 3 * v)), a = Math.min(full, v * Math.PI / (2 * leg * rate)), k = a / full; this.step = a; this.stepAt += rate * dt; at = this.stepAt / (0.7 * G.runSpeed); anim = 'walk';
      Object.assign(F, { stride: G.stride * k, swing: G.swing * k, knee: G.knee * (0.3 + 0.7 * k), lean: G.lean * k * k, bounce: G.bounce * k * k });
    } else if (this.duckT < 1.5) { anim = 'bounced'; at = this.duckT; } else if (typing) anim = 'talk'; else if (glad) anim = 'cheer'; else if (this.waveT > 0 && !this.talking) anim = 'wave';
    W.move(at, anim, { hold: true, dt: anim === 'walk' ? dt * 3 : dt }); this.stride += ((anim === 'walk' ? 1 : 0) - this.stride) * (1 - Math.exp(-14 * dt)); this.walk(this.stepAt, this.step, this.stride); this.stand(); const J = W.joints; J.armR.rotation.x *= 1 - 0.65 * this.stride; J.armR.rotation.z += 0.25 * this.stride; J.foreR.rotation.x += (-0.75 - J.foreR.rotation.x) * this.stride * 0.8; // quick steps must not lag behind; the hand with the loaf swings less, so that it never reaches his face
    if (this.fleeT > 0 || this.emoteKind === 'alarm' && anim !== 'bounced') for (const [k, s] of [['L', -1], ['R', 1]]) { J['arm' + k].rotation.set(-0.1, 0, s * (2.15 + 0.2 * Math.sin(this.t * 20 + s))); J['fore' + k].rotation.x = -0.1; } // arms in the air
    const p = this.ctx.player, near = p && pd < 7; // he looks at who comes near
    const y = near ? clamp(turn(Math.atan2(p.pos.x - this.pos.x, p.pos.z - this.pos.z) - this.yaw), -1, 1) : 0, x = near ? clamp((this.pos.y - p.pos.y) / Math.max(1, pd) * 0.6, -0.35, 0.35) : 0, e = 1 - Math.exp(-6 * dt);
    this.look.x += (x - this.look.x) * e; this.look.y += (y - this.look.y) * e; J.head.rotation.x += this.look.x; J.head.rotation.y = J.head.rotation.y * (near ? 0.3 : 1) + this.look.y;
  }
}
const people = [{
  id: 'npc_baker', label: 'Baker Bun', make: makeBaker, hem: 0.5, palette: slots(BAKER, { smock: 'Smock and hat', kerchief: 'Kerchief', trousers: 'Trousers', boots: 'Boots', hair: 'Hair', skin: 'Skin' }), manyColours: 'His hair, boots and trousers are all brown, but nobody would look for one under the name of another.',
  tags: ['npc_meadow_baker'], voice: { pitch: 1.05 }, bark: 'Fresh buns! Still warm!', lines: 'Morning, sunshine! Nothing beats the smell of fresh bread.|Have you tried my honey buns? Everyone says they wobble!', description: 'Baker Bun: a friendly baker with a loaf in his hand. Walk up and interact to talk. Give him a conversation (Story ▸ Talk), a quest, wants or escort.',
}];
export default people.map(({ make, palette, manyColours, hem, ...spec }) => ({ ...defineNPC({ franchise: 'meadow', height: 2, ...spec, actor: Person, buildMesh: (kit, part) => personMesh(part, make, palette, hem) }), palette, manyColours, size: [1.3, 2.38, 1.3] }));
