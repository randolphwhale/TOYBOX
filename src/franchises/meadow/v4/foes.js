// meadow Wave 4B: reactive critters with verbs no other world uses (franchises_A.md 0.2: none of the six repeated verbs) and the
// four Boss Builder fights (bossCoreDef from src/parts/kit_combat.js, an app-chunk file: not a pack).
//   Honey Glob       slow sticky blob; stomped, it splats into a honey patch that slows everything on it (a tool as much as a foe)
//   Scarecrow Sentry stands still; its crows are the alarm: when they flap off it lollops after you, then flops and rests
//   Seedspitter Vine potted vine that fires only along its own facing; hit the pot to turn it a quarter (aim it for yourself)
//   Queen Bumblemum (mini-boss, Swarm Mother), Old Rootsnap (mini-boss, Chase), King Wobbleton (boss, Conductor: every move on
//   the beat), Strawgantua (boss, Climb the Giant)
import * as THREE from 'three';
import { buildTrundle } from '../../../parts/enemies_more.js';
import { EnemyBase } from '../../../parts/enemies_base.js';
import { bossCoreDef } from '../../../parts/kit_combat.js';
import { sensor } from '../../../collision/shapes.js';
import { Entity } from '../../../play/Entity.js';
import { MW, TAU, clamp, n0, CN, at, flower, leafPad, mushroom, eyes, rig, TAGS } from './common.js';

const v1 = new THREE.Vector3();
const E = (o) => ({ category: 'enemies', scaleMode: 'uniform', franchise: 'meadow', tier: 1, emits: ['defeated', 'stomped'], ...o, tags: TAGS('enemy', ...(o.tags || [])) });

// ================================================================== Honey Glob + Honey Patch
function globMesh(kit) { const r = rig(kit, 0.9), I = r.inner; const b = kit.blob(0.55, MW.honey, { transparent: true, opacity: 0.9 }, 1, 0.8, 1); I.add(b); const f = eyes(kit, 0.09, 0.15); f.position.set(0, 0.75, 0.4); I.add(f); I.add(at(kit.blob(0.12, 0xffe9a0, undefined, 1, 0.5, 1), 0.2, 0.75, 0.2)); Object.assign(r, { b, eyes: f }); return r.root; }
class HoneyGlob extends EnemyBase {
  constructor(part, ctx) { super(part, ctx, { radius: 0.55, height: 0.85 }); this.speed = n0(this.props.speed, 0.9); this.sight = n0(this.props.sight, 7); }
  think(dt) { const d = this.toPlayer(v1); if (d < this.sight && Math.abs(this.playerDY()) < 2) { this.turnToPlayer(2, dt); if (this.ledgeAhead(0.4)) this.stopH(dt); else this.walk(this.speed); } else this.stopH(dt); }
  onTouch(player) { this.hurtPlayer(1, 0.4); if (player?.vel) { player.vel.x *= 0.3; player.vel.z *= 0.3; } }
  onStomp(player, ctx) { this.bouncePlayer(9); const p = this.pos; try { this.ctx.spawn?.('meadow_honey_patch', { pos: [p.x, p.y, p.z], rot: 0, yaw: 0, props: { life: n0(this.props.patch, 8) } }); } catch (e) {} this.sfx('splat', { pitch: 0.8 }); this.onHit({ kind: 'stomp', from: player }, ctx); }
  animate() { this.rig.base.scale.set(1 + Math.sin(this.t * 3) * 0.06, 1 - Math.sin(this.t * 3) * 0.06, 1 + Math.sin(this.t * 3) * 0.06); }
}
class HoneyPatch extends Entity {
  constructor(part, ctx) { super(part, ctx); this.life = n0(part.props?.life, 8); this.t = 0; }
  update(dt) {
    this.t += dt; const p = this.ctx.player; if (this.life > 0 && this.t > this.life) { this.destroy(); return; }
    if (p?.pos && p.grounded && Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) < 1.4 * this.scale.x && Math.abs(p.pos.y - this.pos.y) < 0.5) { p.vel.x *= 0.82; p.vel.z *= 0.82; }
    if (this.life > 0 && this.life - this.t < 1) this.object3D.visible = Math.floor(this.t * 12) % 2 === 0;
  }
}
// ================================================================== Scarecrow Sentry
function scareMesh(kit) {
  const r = rig(kit, 2.1), I = r.inner; I.add(at(kit.cyl(0.07, 0.07, 0.9, MW.bark, 6), 0, 0, 0));
  I.add(at(kit.roundedBox(0.7, 0.75, 0.4, 0.12, 0x6a8ad8), 0, 0.8, 0)); I.add(at(kit.box(1.8, 0.1, 0.1, MW.bark), 0, 1.4, 0));
  for (const sx of [-1, 1]) I.add(at(kit.blob(0.13, MW.hay, undefined, 1, 1.4, 1), sx * 0.9, 1.3, 0));
  const head = new THREE.Group(); head.position.y = 1.55; I.add(head); head.add(kit.blob(0.3, 0xf2d8a0, undefined, 1, 1.05, 1));
  head.add(at(kit.cyl(0.45, 0.45, 0.04, MW.hay, 16), 0, 0.5, 0)); head.add(at(kit.cyl(0.22, 0.26, 0.28, MW.hay, 12), 0, 0.52, 0));
  const face = eyes(kit, 0.06, 0.1); face.position.set(0, 0.45, 0.27); head.add(face);
  const crows = []; for (const sx of [-1, 1]) { const c = new THREE.Group(); c.position.set(sx * 0.75, 1.45, 0); c.add(kit.blob(0.14, MW.dark, undefined, 1, 0.9, 1.4)); const bk = kit.cone(0.04, 0.12, MW.orange, 6); bk.rotation.x = Math.PI / 2; bk.position.set(0, 0.18, 0.2); c.add(bk); I.add(c); crows.push(c); }
  Object.assign(r, { head, crows }); return r.root;
}
class Scarecrow extends EnemyBase {
  constructor(part, ctx) { super(part, ctx, { radius: 0.45, height: 2.0 }); this.sight = n0(this.props.sight, 6); this.runT = n0(this.props.chase, 2.5); this.setState('watch'); this.cro = 1; }
  think(dt) {
    const d = this.toPlayer(v1);
    if (this.state === 'watch') { this.stopH(dt); if (d < this.sight && Math.abs(this.playerDY()) < 2.5) { this.setState('alarm'); this.showAlert(); this.sfx('caw', { pitch: 1.1 }); } return; }
    if (this.state === 'alarm') { this.stopH(dt); this.turnToPlayer(6, dt); this.cro = Math.max(0, 1 - this.stateT * 1.5); if (this.stateT > 0.7) this.setState('hop'); return; }
    if (this.state === 'hop') { this.turnToPlayer(3, dt); if (this.body.grounded) { this.body.vel.y = 6; this.walk(4.5); this.sfx('step_grass', { volume: 0.5 }); } if (this.stateT > this.runT) this.setState('flop'); return; }
    if (this.state === 'flop') { this.stopH(dt, 20); if (this.stateT > 3) { this.setState('home'); } return; }
    if (this.state === 'home') { const dx = this.home.x - this.pos.x, dz = this.home.z - this.pos.z, dd = Math.hypot(dx, dz); this.cro = Math.min(1, this.cro + dt); if (dd < 0.3) { this.stopH(dt); this.yaw = this.homeYaw; this.setState('watch'); this.cro = 1; } else { this.turnToward(Math.atan2(dx, dz), 5, dt); this.walk(2); } }
  }
  animate() { const r = this.rig; r.crows.forEach((c, i) => { c.visible = this.cro > 0.02; c.position.y = 1.45 + (1 - this.cro) * 3; c.position.x = (i ? 1 : -1) * (0.75 + (1 - this.cro) * 2); }); r.head.rotation.z = this.state === 'flop' ? 0.5 : Math.sin(this.t * 1.3) * 0.05; r.spin.rotation.x = this.state === 'flop' ? 0.25 : 0; }
}
// ================================================================== Seedspitter Vine
function vineMesh(kit) {
  const r = rig(kit, 1.5), I = r.inner; I.add(kit.cyl(0.45, 0.35, 0.55, 0xc8663a, 12)); I.add(at(kit.cyl(0.47, 0.47, 0.1, 0xb85a30, 12), 0, 0.5, 0));
  const head = new THREE.Group(); head.position.y = 1.15; I.add(head); I.add(at(kit.cyl(0.06, 0.08, 0.7, MW.stem, 6), 0, 0.5, 0));
  head.add(at(kit.blob(0.28, MW.leaf, undefined, 1, 0.9, 1.1), 0, -0.25, 0)); const mouth = kit.cyl(0.12, 0.16, 0.25, MW.deep, 10); mouth.rotation.x = Math.PI / 2; mouth.position.set(0, 0.02, 0.25); head.add(mouth);
  const f = eyes(kit, 0.06, 0.1); f.position.set(0, 0.28, 0.15); head.add(f);
  for (const sx of [-1, 1]) { const l = leafPad(kit, 0.22, MW.leaf); l.position.set(sx * 0.25, 0.75, 0); l.rotation.z = sx * 0.6; I.add(l); }
  I.add(at(kit.cone(0.08, 0.3, MW.sun, 4), 0, 0.56, 0.48, Math.PI / 2, 0, 0));
  Object.assign(r, { head }); return r.root;
}
class Seedspitter extends EnemyBase {
  constructor(part, ctx) { super(part, ctx, { radius: 0.45, height: 1.45 }); this.gravity = 0; this.noPhysics = true; this.per = Math.max(0.5, n0(this.props.period, 2)); this.range = n0(this.props.range, 12); this.cool = this.per * 0.5; }
  think(dt) {
    this.cool -= dt; const p = this.plr(); if (!p) return; const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), dx = p.pos.x - this.pos.x, dz = p.pos.z - this.pos.z;
    const along = dx * fx + dz * fz, side = Math.abs(dx * fz - dz * fx);
    if (this.cool <= 0 && along > 0 && along < this.range && side < 2 && Math.abs(p.pos.y - this.pos.y) < 2.5) { this.cool = this.per; this.poke(0.6); this.sfx('spit', { pitch: 1.3 });
      try { this.ctx.spawn?.('proj_seed', { pos: [this.pos.x + fx * 0.6, this.pos.y + 1.15, this.pos.z + fz * 0.6], rot: 0, yaw: (this.yaw * 180) / Math.PI, props: {}, vel: [fx * 9, 0, fz * 9] }); } catch (e) {} }
  }
  onHit(hit, ctx = this.ctx) {
    if (hit && !['stomp', 'pound', 'explosion', 'star', 'fire', 'crush', 'shell'].includes(hit.kind)) { this.yaw += Math.PI / 2; this.homeYaw = this.yaw; this.poke(-0.4); this.sfx('kick', { pitch: 1.2 }); this.fx('leaf', this.center(), { count: 4 }); return false; }
    return super.onHit(hit, ctx);
  }
  animate() { this.rig.head.rotation.x = -Math.max(0, this.cool - this.per + 0.25) * 2; }
}

export const FOE_DEFS = [
  E({ id: 'meadow_honey_glob', label: 'Honey Glob', size: [1.1, 0.9, 1.1], tags: ['honey', 'blob', 'sticky', 'slow'], props: { speed: CN('Speed (m/s)', 0.9, 0.2, 4, 0.1, 'Oozing speed'), sight: CN('Notices you within (m)', 7, 1, 20, 0.5, 'Oozes toward you inside this range'), patch: CN('Patch lasts (s)', 8, 0, 60, 1, 'How long the honey patch from a stomp stays (0 = for good)') },
    description: 'A slow, sticky blob of runaway honey that oozes after you and gums you up on touch. Stomp it and it splats into a honey patch that slows anything walking on it.',
    buildMesh: (part, kit) => globMesh(kit), create: (part, ctx) => new HoneyGlob(part, ctx) }),
  { id: 'meadow_honey_patch', category: 'land', hidden: true, franchise: 'meadow', label: 'Honey Patch', description: 'A sticky splat of honey: slows anything walking through it. Fades after its time (0 = stays).', size: [2.8, 0.1, 2.8], scaleMode: 'xz', tags: TAGS('honey', 'sticky', 'patch'),
    props: { life: CN('Lasts (s)', 0, 0, 60, 1, '0 = stays for good') }, colliders: () => [sensor(2.8, 0.4, 2.8)],
    buildMesh: (part, kit) => { const g = kit.group(); const m = kit.blob(1.4, MW.honey, { transparent: true, opacity: 0.85, depthWrite: false }, 1, 0.04, 1); m.position.y = 0.012; g.add(m); for (let i = 0; i < 5; i++) { const d = kit.blob(0.25, 0xffd060, undefined, 1, 0.3, 1); d.position.set(Math.cos(i * 1.3) * 0.9, 0.01, Math.sin(i * 1.3) * 0.9); g.add(d); } return g; }, create: (part, ctx) => new HoneyPatch(part, ctx) },
  E({ id: 'meadow_scarecrow_sentry', label: 'Scarecrow Sentry', size: [1.9, 2.1, 0.6], tags: ['scarecrow', 'crows', 'alarm', 'farm'], props: { sight: CN('Crows spot you within (m)', 6, 1, 20, 0.5, 'The crows take off when you come this close'), chase: CN('Lollops for (s)', 2.5, 0.5, 10, 0.5, 'How long it hops after you before it flops') },
    description: 'A patched scarecrow on a pole, perfectly still. Its two crows are the alarm: get too close and they flap off, then it lollops after you in big hops before flopping over, tired. Stomp its hat.',
    buildMesh: (part, kit) => scareMesh(kit), create: (part, ctx) => new Scarecrow(part, ctx) }),
  E({ id: 'meadow_seedspitter', label: 'Seedspitter Vine', size: [1, 1.5, 1], scaleMode: 'none', tags: ['vine', 'turret', 'seed', 'pot', 'aim'], props: { period: CN('Spits every (s)', 2, 0.5, 10, 0.1, 'Seconds between seeds while you are in its line'), range: CN('Range (m)', 12, 2, 30, 0.5, 'How far down its line it notices you') },
    description: 'A potted vine that spits seeds straight down its own line only, never turning. Hit the pot (sword, kick, throw) to turn it a quarter: aim it away, or use its line to guard a door. Stomp its head to stop it.',
    buildMesh: (part, kit) => vineMesh(kit), create: (part, ctx) => new Seedspitter(part, ctx) }),
];

// ================================================================== bosses (Boss Builder modules, own models)
// Build in units of one Size step. Feet and pivots share the same transform
// at both ends of the editor slider, including the hats, tools and rig.
function bossRig(part,kit,build){
  const s=clamp(n0(part.props?.size,2.2),1,4);
  const r=rig(kit,1.15*s),model=kit.group();
  model.scale.setScalar(s);
  r.inner.add(model);
  r.root.userData.poseBoss=build(model);
  return r.root;
}
function bee(kit,g,body,queen){
  g.add(at(kit.blob(.49,body,undefined,1,.88,1.29),0,.09,-.03));
  // Torus centres sit R + tube above the local origin, in XY.
  for(const z of [-.32,.035]){
    const stripe=at(kit.torus(z<0?.397:.447,.056,MW.dark),0,.08,z);
    stripe.scale.set(1.04,.9,.9);
    g.add(stripe);
  }
  g.add(at(kit.cone(.137,.25,MW.dark,7),0,.48,-.56,-Math.PI/2));
  const head=kit.group();
  head.position.set(0,.67,.37);g.add(head);
  head.add(at(kit.sphere(.333,MW.dark),0,-.333));
  head.add(at(eyes(kit,.104,.122),0,.032,.303));
  head.add(at(kit.blob(.074,MW.honey,undefined,1,.55,.8),0,-.11,.319));
  const wings=[];
  for(const side of [-1,1]){
    const feeler=at(kit.group(),.18*side,.18,.077,0,0,-.55*side);
    feeler.add(kit.cyl(.013,.018,.233,MW.dark,5),at(kit.sphere(.043,MW.honey),0,.205));
    head.add(feeler);
    const w=at(kit.group(),side*.28,.74,-.08);
    const glass={transparent:true,opacity:.68,depthWrite:false};
    w.add(at(kit.blob(.43,0xdff4ff,glass,1.19,.095,.67),.414*side,-.03,-.088));
    w.add(at(kit.blob(.29,0xdff4ff,glass,.92,.094,.62),.149*side,-.037,-.4));
    w.rotation.z=side*.46;
    g.add(w);wings.push({w,side});
  }
  let wand;
  if(queen){
    const crown=at(kit.group(),0,.28);
    crown.add(kit.cyl(.19,.175,.096,MW.sun,12));
    for(let i=0;i<5;i++){
      const a=i*TAU/5;
      crown.add(at(kit.cone(.067,.156,MW.sun,6),Math.sin(a)*.155,.063,Math.cos(a)*.155));
    }
    crown.add(at(kit.sphere(.051,MW.red),0,.045,.17));head.add(crown);
    wand=at(kit.group(),.43,.32,.3,0,0,-.4);
    wand.add(at(kit.cyl(.022,.026,.62,MW.sun,7),0,-.1));
    wand.add(at(kit.sphere(.089,MW.dark),0,-.058));
    wand.add(at(flower(kit,.117,MW.cream,MW.orange,5),0,.52,0,Math.PI/2));
    g.add(wand);
  }
  return ({t,wind,strike,open})=>{
    for(const {w,side} of wings)w.rotation.z=side*(.39+.37*Math.sin(t*26)+wind*.35-.55*open);
    head.rotation.x=.38*open-.26*wind+.21*strike;
    if(wand)wand.rotation.z=-.45+.63*wind-.84*strike+.12*Math.sin(t*3);
    g.position.y=.054+.038*Math.sin(t*3.8)-.052*open;
  };
}
function worker(kit,role){
  if(role!=='swarm')return;
  const g=kit.group(),model=kit.group();
  model.scale.setScalar(.75);g.add(model);
  g.userData.poseBoss=bee(kit,model,MW.honey,false);
  return g;
}
const queenMesh=(part,kit,color)=>bossRig(part,kit,I=>bee(kit,I,color??MW.honey,true));

const rootMesh=(part,kit,color)=>bossRig(part,kit,I=>{
  const bark=color??MW.bark;
  I.add(kit.cyl(.34,.5,.67,bark,10));
  const roots=[],leaves=[];
  for(let i=0;i<6;i++){
    const a=i*TAU/6;
    const foot=at(kit.group(),Math.sin(a)*.63,0,Math.cos(a)*.63,0,a);
    foot.add(at(kit.cyl(.086,.14,.49,bark,6),0,.11,0,-.93));
    foot.add(at(kit.blob(.113,MW.wood,undefined,1,.83,1.29),0,0,.019));
    I.add(foot);roots.push(foot);
  }
  // A living stump. Move both jaws around the same hinge behind the teeth.
  const jaw=at(kit.group(),0,.721,-.24);
  const lower=at(kit.group(),0,.709,-.24);
  I.add(jaw,lower);
  lower.add(at(kit.blob(.48,0x678a3c,undefined,1,.236,1.12),0,-.19,.334));
  lower.add(at(kit.blob(.42,0x581e2b,undefined,1,.17,1.18),0,-.114,.339));
  lower.add(at(kit.blob(.2,0xe96761,undefined,1,.28,1.31),0,-.03,.539));
  jaw.add(at(kit.blob(.52,0x6a903f,undefined,1,.36,1.13),0,.003,.291));
  jaw.add(at(kit.blob(.44,MW.dark,undefined,1,.092,1.18),0,.011,.318));
  for(let i=-3;i<=3;i++){
    const x=i*.118,z=.821-.92*x*x;
    jaw.add(at(kit.cone(.067,.125+.045*(i%2===0),MW.cream,6),x,.103,z,Math.PI));
    if(i%2)lower.add(at(kit.cone(.056,.128,MW.cream,6),x,-.071,z-.097));
  }
  jaw.add(at(eyes(kit,.107,.167),0,.289,.656));
  for(const sign of [-1,1]){
    jaw.add(at(kit.box(.225,.041,.065,MW.deep),sign*.175,.358,.69,0,0,sign*.23));
    const leaf=at(leafPad(kit,.215,MW.leaf),sign*.302,.269,.097,0,0,.71*sign);
    leaves.push({leaf,sign});jaw.add(leaf);
  }
  jaw.rotation.x=-.124;
  return ({t,wind,charge,strike,speed,step,open})=>{
    const bite=charge?.56+.23*Math.sin(t*18):.48*wind;
    jaw.rotation.x=-.11-bite-.14*open+.09*strike+.027*Math.sin(4*t);
    lower.rotation.x=.22*bite+.16*open;
    for(const {leaf,sign} of leaves)leaf.rotation.z=sign*(.68-.31*bite+.12*Math.sin(t*4));
    roots.forEach((f,i)=>f.position.y=Math.max(0,Math.sin(step+i*Math.PI))*.135*speed);
  };
});
function trundle(kit,role){
  if(role!=='fodder')return;
  const root=buildTrundle(kit),{key,legs,head}=root.userData.rig;
  root.userData.poseBoss=({step,speed,wind,strike})=>{
    key.rotation.z=step;
    for(let i=0;i<legs.length;i++)legs[i].rotation.x=Math.sin(step+i*Math.PI)*.54*speed;
    head.rotation.x=.63*strike-.51*wind;
  };
  return root;
}
const kingMesh=(part,kit,color)=>bossRig(part,kit,I=>{
  const body=kit.group();
  I.add(body);
  const cape=at(kit.blob(.61,MW.red,undefined,1,.787,.52),0,.041,-.293);
  body.add(cape,at(kit.blob(.562,color??0x7ad94a,undefined,1,.928,1),0,.022));
  body.add(at(kit.blob(.341,0xc8f5a0,undefined,1,.76,.5),0,.241,.367));
  body.add(at(eyes(kit,.137,.183),0,.789,.464));
  const mouth=at(kit.blob(.131,MW.dark,undefined,1,.24,.41),0,.526,.534);
  body.add(mouth);
  const crown=at(kit.group(),0,.969);
  crown.add(kit.cyl(.286,.294,.131,MW.sun,12));
  for(let i=0;i<6;i++){
    const a=i*TAU/6;
    crown.add(at(kit.cone(.069,.173,MW.sun,6),Math.cos(a)*.237,.077,Math.sin(a)*.237));
  }
  crown.add(at(kit.sphere(.061,MW.red),0,.036,.277));body.add(crown);
  const baton=at(kit.group(),.533,.51,.242,0,0,-.81);
  baton.add(at(kit.cyl(.017,.032,.56,MW.cream,7),0,-.098));
  baton.add(at(kit.sphere(.05,MW.red),0,.413));
  baton.add(at(kit.sphere(.103,0x5ab83a),0,-.103));body.add(baton);
  const feet=[];
  for(const side of [-1,1]){
    const foot=at(kit.blob(.2,0x5ab83a,undefined,1.3,.5,1.35),side*.317,0,.143);
    I.add(foot);feet.push({foot,side});
  }
  body.add(at(kit.sphere(.112,0x5ab83a),-.506,.31,.254));
  return ({clock,step,speed,wind,tick,strike,open})=>{
    const beat=Math.sin(clock*4*Math.PI);
    const y=1-.121*tick+.07*wind-.14*open;
    body.scale.set(1/Math.sqrt(y),y,1/Math.sqrt(y));
    cape.rotation.x=-.16*speed+.099*beat;
    mouth.scale.y=1+2.31*strike+1.2*tick;
    baton.rotation.z=-.68+.51*wind-.67*Math.max(tick,strike)+.19*beat;
    crown.rotation.z=.065*beat+.27*open;
    for(const {foot,side} of feet)foot.position.y=.098*Math.max(0,side*Math.sin(step))*speed;
  };
});
const strawMesh=(part,kit,color)=>bossRig(part,kit,I=>{
  const coat=color??0x6a8ad8;
  const feet=[],arms=[];
  for(const side of [-1,1]){
    const leg=at(kit.group(),.234*side,0);
    leg.add(kit.cyl(.102,.124,.496,MW.bark,8));
    leg.add(at(kit.blob(.147,MW.burrow,undefined,1,.55,1.35),0,0,.074));
    I.add(leg);feet.push({leg,side});
    const arm=at(kit.group(),.3*side,.73);
    arm.add(at(kit.box(.618,.091,.1,MW.bark),side*.286,-.049));
    arm.add(at(kit.box(.342,.196,.238,coat),side*.134,-.092));
    for(let i=-1;i<=1;i++)arm.add(at(kit.cone(.075,.245,MW.hay,6),side*.538,i*.04,0,0,0,-side*(1.58+i*.314)));
    arm.add(at(kit.cyl(.108,.11,.08,MW.red,8),side*.499,0,0,0,0,-side*Math.PI/2));
    I.add(arm);arms.push({arm,side});
  }
  I.add(at(kit.roundedBox(.711,.491,.457,.073,coat),0,.355));
  I.add(at(kit.box(.116,.147,.036,MW.red),-.15,.51,.228,0,0,.15));
  for(let i=0;i<3;i++)I.add(at(kit.sphere(.023,MW.cream),0,.487+i*.11,.226));
  const head=at(kit.group(),0,.805);
  I.add(head);head.add(kit.blob(.269,0xf2d8a0,undefined,1,.857,1));
  head.add(at(eyes(kit,.066,.103),0,.235,.236));
  head.add(at(kit.cone(.048,.106,MW.orange,6),0,.164,.239,Math.PI/2));
  for(let i=-2;i<=2;i++)head.add(at(kit.box(.044,.013,.017,MW.dark),i*.04,.102+.006*i*i,.228-.006*i*i,0,0,i*.18));
  const hat=at(kit.group(),0,.382);
  hat.add(kit.cyl(.435,.438,.043,MW.hay,18));
  hat.add(at(kit.cyl(.217,.252,.147,MW.hay,12),0,.027));
  hat.add(at(kit.cyl(.246,.252,.045,MW.red,12),0,.04));
  // Triple crown knot. The top is both the read and the stomp target.
  for(let i=-1;i<=1;i++){
    const knot=at(kit.torus(.054,.024,MW.red),i*.124,.124,.066,0,0,i*.46);
    hat.add(knot);
  }
  head.add(hat);
  return ({t,step,speed,wind,strike,open})=>{
    for(const {leg,side} of feet)leg.position.y=.124*Math.max(0,side*Math.sin(step))*speed;
    for(const {arm,side} of arms){
      arm.rotation.z=side*(.104+.86*wind-1.14*strike-.58*open+.056*Math.sin(t*2));
      arm.rotation.y=-side*(.167+.47*strike);
    }
    head.rotation.z=.061*Math.sin(t*2)+.27*open;
    hat.position.y=.382+.081*strike;
  };
});
export const BOSS_DEFS = [
  bossCoreDef({ id: 'meadow_boss_bumblemum', label: 'Queen Bumblemum (mini-boss)', name: 'Queen Bumblemum', subtitle: 'Thread her bee rings, then stomp her when she dips', franchise: 'meadow', pattern: 'swarm_mother', modules: 'summon_adds,bullet_fan,suction_bite', phases: 1, hp: 14, size: 2, color: MW.honey, arena: 14, tags: TAGS('bee', 'queen', 'hive', 'mini-boss', 'miniboss'), buildMesh: queenMesh, buildMinion:worker,
    description: 'Mini-boss. The queen of the hive conducts her bees: she summons worker bees (stomp them, throw them back), sprays pollen fans and inhales to pull you in. She opens up after each loop: stomp her.' }),
  bossCoreDef({ id: 'meadow_boss_rootsnap', label: 'Old Rootsnap (mini-boss)', name: 'Old Rootsnap', subtitle: 'It chases you: make it bite a wall', franchise: 'meadow', pattern: 'chase', modules: 'charge_lane,burrow_erupt,floor_wave', phases: 1, hp: 16, size: 2.2, color: MW.bark, arena: 16, tags: TAGS('root', 'plant', 'chase', 'beanstalk', 'mini-boss', 'miniboss'), buildMesh: rootMesh,
    description: 'Mini-boss. A snapping root-stump that chases you, burrows under the soil and erupts beneath you. When its charge slams into a wall it is stuck for a moment: stomp it then. Made for the top of a beanstalk.' }),
  bossCoreDef({ id: 'meadow_boss_wobbleton', label: 'King Wobbleton (boss)', name: 'King Wobbleton', subtitle: 'Every move lands on the beat: listen to the band', franchise: 'meadow', pattern: 'conductor', modules: 'floor_wave,slam_ring,summon_adds,bullet_fan', phases: 3, hp: 30, size: 2.6, color: 0x7ad94a, arena: 16, tags: TAGS('king', 'boss', 'rhythm', 'beat'), buildMesh: kingMesh, buildMinion:trundle,
    description: 'Boss. The jelly king of Wobble Meadows conducts his own fight: shockwave rings, summoned Trundles and pollen fans, all landing on the beat of his band. Learn the rhythm, then stomp him in the gaps. Three phases.' }),
  bossCoreDef({ id: 'meadow_boss_strawgantua', label: 'Strawgantua (boss)', name: 'Strawgantua', subtitle: 'Climb the giant: its weak point is on top', franchise: 'meadow', pattern: 'climb_giant', modules: 'slam_ring,ceiling_drop,floor_wave', phases: 3, hp: 36, size: 3.6, color: 0x6a8ad8, arena: 18, tags: TAGS('scarecrow', 'giant', 'boss', 'climb', 'farm'), buildMesh: strawMesh, bodyHeight:4.86, bodyRadius:1.66,
    description: 'Boss. A scarecrow colossus stitched together from a whole harvest. Its slams raise climbable pillars and its crows rain down from above; climb up and stomp the knots on top. Three phases.' }),
];
