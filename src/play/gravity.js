import {makeShells,shellControls,shellProbe} from './terrainGravity.js';
import {wrapAngle} from '../core/math.js';
import {travelVia} from '../systems/hub.js';
import {madeInLegacy} from '../systems/pieceEra.js';
import {isPlanetoid,prepareSurfaces,supportRotation,support,turnsEnemies,newField,uncoupled,bodyOf} from './surfaceMoon.js';
// Gameplay space stays Y-up inside a controller. At its boundary rotate
// positions and velocities back, so the level, signals and saves stay put.
import {Vector3 as V,Quaternion as Q,Euler} from 'three';
import {tiltedContact} from './contactShape.js';
import {CollisionWorld} from '../collision/CollisionWorld.js';
import {box,sphere} from '../collision/shapes.js';
import {following,makeFollowers} from './followField.js';
import {Footholds} from './groundPull.js';
import {holds,inKart} from './kartOnly.js';
import {sampleOrbit,orbitFrame,orbitalPart,markOnPlanet,sphereCenter} from './orbits.js';
import {vectors} from '../parts/gravity.js';
import {BodyTurn,ViewBlend,turnView,turnOf,middle,heading} from './gravityView.js';
function boundsNear(c,p,r){
 return c.minX<p.x+r&&c.maxX>p.x-r&&c.minY<p.y+r&&c.maxY>p.y-r&&c.minZ<p.z+r&&c.maxZ>p.z-r;
}
const up=new V(0,1,0),id=new Q(),qByDir={};
for(const [key,v]of Object.entries(vectors))qByDir[key]=new Q().setFromUnitVectors(up,new V(...v).negate());
const props=e=>e._surface?.shell?shellControls(e):e.part.props||{},group=e=>String(props(e).group||'A').trim(),active=e=>e.alive!==false&&!e.inactive;
// A field that follows a piece is one with it
const itself=e=>e?._follows||e;
function sameSurface(a,b){
 return itself(a)===itself(b)||!!(a?._surface?.shell&&a._surface.shell===b?._surface?.shell||a?._surface?.neighbors?.includes(b));
}
// Maker motion moves the solid before gravity selects a frame. Predict only
// the support query at the carried point. Collision still applies the actual
// displacement once, including platform velocity, on the usual body move.
function supportMotion(e){
 const mount=e.mounted,body=mount?.kb?.body||mount?.body||e.body||e;
 const ground=body.groundCollider||e.groundCollider,c=ground?.original||ground;
 // Kinematic patrols author their own position and have no ground collider.
 // A named track instead has fixed world coordinates.
 const scripted=onRoute(e);
 if(!scripted&&(!(mount?body.grounded:e.grounded??body.grounded)||!c?.enabled||c.removed||c.flags.noCarry))return null;
 const owner=scripted?e.gravityFrame.field:c.owner;
 return sameSurface(owner,e.gravityFrame.field)?ownMotion(owner):null;
}
const onRoute=e=>!!(e.behavior?.kinematic&&!e.behavior.spec?.track||
  e.isClockwork&&e.path?.at&&!(e.props?.shape==='track'&&e.props.track));
// How a mover has gone since the last step, as a turn and a shift that any point fixed to it shares
function ownMotion(owner){
 const prev=owner?._lp;
 if(!prev||owner._static||!active(owner)||owner.colliders?.[0]?.flags?.noCarry)return null;
 const yaw=owner._ly||0,tilt=owner._lq||null,dyaw=wrapAngle((owner.yaw||0)-yaw);
 const square=owner.pos.distanceToSquared(prev);
 // Match World._syncColliders' teleport rule, never attach a jump.
 if(square>25||Math.abs(dyaw)>1.5||!square&&!dyaw&&tilt===(owner._colTilt||null))return null;
 const rotation=supportRotation(owner).multiply(supportRotation({yaw,_colTilt:tilt}).invert());
 const origin=prev.clone(),target=owner.pos.clone();
 const move=p=>p.clone().sub(origin).applyQuaternion(rotation).add(target);
 return {owner,rotation,move};
}
// A planet takes whatever is in the air round it along as it moves or turns, as if its air went with it. So a jump is the same
// on a moving planet as on a still one, and speeds in its air are measured from the planet.
export const carriesAir=e=>!!(e?._surface?.shape||isPlanetoid(e?.part?.type)&&!uncoupled(e.part));
const footing=e=>{const c=((e.mounted?.kb?.body||e.mounted?.body)||e.body)?.groundCollider||e.groundCollider;return (c?.original||c)?.owner||null};
const speedOf=e=>(e.mounted?.kb?.body||e.mounted?.body||e).vel||e.body?.vel;
const isFolk=e=>!!(e.isNPC||e.def?.npc);
function airborne(e,player){
 if(e.isProjectile||e._gravityProjectile)return !e.stuckT&&(!e.noPhysics||e.part?.type==='proj_boomerang');
 if(e.isCollectible)return !!(e.vel||e.pop);
 if(player){
  if(e.dead||e.climb||e.ledge?.col||e.held||e.onHandhold||e.state==='swim')return false;
  const ride=e.mounted;if(ride)return !!(ride.kb?.body||ride.body)&&!(ride.kb?.body||ride.body).grounded;
  return !e.grounded;
 }
 return (e.isActor||e.isProp||e.mountable)&&!e.carriedBy&&!e.noPhysics&&!onRoute(e)&&!!e.body&&!e.body.grounded;
}
// Standing on the planet itself, or on a house that travels with it
function ridesPlanet(e,f){
 const on=e._stoodOn;if(!on||!f||sameSurface(on,f))return !!on&&!!f;
 const m=ownMotion(f);if(!m)return !ownMotion(on);
 return !!on._lp&&!on._static&&m.move(on._lp).distanceToSquared(on.pos)<1e-6;
}
const withPlanet=(drift,e,vel,h)=>drift.move(e.pos.clone().addScaledVector(vel,-h)).distanceToSquared(e.pos)<1e-6;
function contains(e,p){
 const s=e.scale,x=p.x-e.pos.x,y=p.y-e.pos.y,z=p.z-e.pos.z;
 if(isPlanetoid(e.part.type))return Math.hypot(x,y-8*s.y,z)<=8*s.x+(props(e).reach??10);
 const c=Math.cos(e.yaw),a=Math.sin(e.yaw);
 return y>=-.01&&y<=10*s.y+.01&&Math.abs(c*x-a*z)<=6*s.x+.01&&Math.abs(a*x+c*z)<=6*s.z+.01;
}
function project(c,inv){
 const o=c.owner,rot=new Q().setFromAxisAngle(up,o?.yaw||0);
 if(o?._colTilt)rot.multiply(new Q().fromArray(o._colTilt));
 rot.premultiply(inv);
 const owner={pos:(o?.pos?.clone()||new V()).applyQuaternion(inv),scale:o?.scale,yaw:0,_colTilt:rot.toArray()};
 const b=c._tb?c._tbase:c;
 let d=c.desc;
 // Exact axis-aligned boxes keep sharp inside corners and inexpensive sweeps.
 if((c.flags?.climb||c.desc?.climb) && Math.hypot(rot.x,rot.z)<1e-7){
  // Preserve the facing, standoff and grip instead of replacing a yawed
  // ladder by its axis-aligned bounds with X and Z interchanged.
  owner.yaw=2*Math.atan2(rot.y,rot.w);owner._colTilt=null;
 }else if(!o?._colTilt&&c.shape==='box'&&Math.abs(Math.sin(c.yaw*2))<1e-6&&Object.values(qByDir).some(a=>Math.abs(a.dot(inv))>.99999999)){
  const v=new V(c.maxX-c.minX,c.maxY-c.minY,c.maxZ-c.minZ).applyQuaternion(inv);
  const center=new V(c.cx,c.y0+c.h/2,c.cz).applyQuaternion(inv);
  owner.pos.copy(center);owner.pos.y-=Math.abs(v.y)/2;owner.scale=null;owner._colTilt=null;
  d=box(Math.abs(v.x),Math.abs(v.y),Math.abs(v.z),[0,0,0],c.flags);
 }else if(b.shape==='sphere'&&Math.abs(b.rx-b.ry)+Math.abs(b.rx-b.rz)<1e-6){
  sphereCenter(c,owner.pos).applyQuaternion(inv);owner.pos.y-=b.rx;owner.scale=null;owner._colTilt=null;
  d=sphere(b.rx,[0,0,0],c.flags);
 }
 return {d,owner};
}
// The two halves of a pipe, a gutter and an arch are height fields: one top and one bottom over every spot. Stood on its side, such a
// hollow has two walls over one spot, and would read as solid between them. So under a turned gravity it stands in twice:
// once as what is underfoot, and once as what is overhead (Collider.layer).
const hollows=new WeakMap();
function isHollow(d){
 if(d.shape!=='surface'||typeof d.top!=='function')return false;
 let yes=hollows.get(d);if(yes!==undefined)return yes;
 // along a line across it: does the top sag, or the underside rise, between two of its points?
 const N=16,line=(f,x,v)=>Array.from({length:N+1},(_,i)=>{const a=(i/N*2-1)*.999;return x?f(a,v):f(v,a)});
 const sags=t=>t.some((y,i)=>i&&i<N&&Math.max(...t.slice(0,i))-y>.08&&Math.max(...t.slice(i+1))-y>.08);
 yes=[true,false].some(x=>[-.6,0,.6].some(v=>sags(line(d.top,x,v))||!!d.bottom&&sags(line(d.bottom,x,v).map(y=>-y))));
 hollows.set(d,yes);return yes;
}
class Space{
 constructor(w){
  this.halves=new WeakMap();
  this.w=w;this.col=new CollisionWorld();this.entries=new Map();
  this.col.onMoveBody=b=>w._onMoveBody(b);
  const api=this.api=Object.create(w.ctx.world);api.collision=this.col;
  for(const k of ['moveBody','groundAt','raycast','overlapCylinder','sweepSphere','sweepBody','canStand','overlapSphere','volumesAt','volumesNamed','waterAt'])
    if(this.col[k])api[k]=this.col[k].bind(this.col);
  api.entitiesInRadius=(p,r,filter)=>{
    const list=w.entitiesInRadius(p,r,filter);
    if(this.localize)for(const a of list)if(a.isActor||a.mountable)this.localize(a); // karts are not actors
    return list;
  };
 }
 // A field for karts only is no more than a solid piece to anybody else
 pulls(f){return this.kart||!props(f).kartOnly}
 prepare(center,q,orbit,r=32){
  const inv=this.inv=q.clone().invert(),world=this.w;this.kart=!!orbit?.kart; // he drives a kart
  const changed=!this.q||this.q.angleTo(q)>1e-7;this.q=q;
  const near=world.col.query(center.x-r,center.z-r,center.x+r,center.z+r,this.near??=[]);
  const mark=this.mark=(this.mark||0)+1;
  this.patch=null;this.carry=orbit?.carry;const drift=orbit?.drift; // the planet whose air he is in, on the move
  let proxy=false;
  // A planet's own colliders are upright height fields: fine from afar, steep and stepped once turned. Up close every
  // planet stands in as the ball that touches its real surface nearest to the body, like the one being walked on.
  const balls=new Map(),ballOf=o=>{
   if(!(o?._surface||o?._roundBody)?.shape||o===orbit?.field)return null;
   if(!balls.has(o)){const b=support(o,center);b.near=center.distanceTo(b.center)-b.r<2.5;b.used=false;balls.set(o,b)}
   const b=balls.get(o);return b.near?b:null;
  };
  const leaning=1-2*(q.x*q.x+q.z*q.z)<.999;
  const eye=center.clone().applyQuaternion(inv).y+.8; // about his middle: between the floor and what is overhead
  const strips=new Set();
  const twice=c=>{ // the same collider under two names
   if(!leaning||!c.enabled||!c.flags.solid||c.owner?._surface||c.owner?._roundBody||!c.desc.whole&&!isHollow(c._tb?c._tbase.desc:c.desc))return [c];
   // A closed strip is made of several stretches (a floor and a roof). On its side it is met as one, whichever of them is near
   const desc=c.desc.whole,key=desc&&c.owner?c.owner:c;if(key!==c&&strips.has(key))return [];
   let pair=this.halves.get(key);if(pair&&desc&&pair[0].desc!==desc)pair=null;
   if(!pair)this.halves.set(key,pair=[-1,1].map(layer=>Object.create(c,{layer:{value:layer},whole:{value:c},...key!==c&&{desc:{value:desc},minY:{value:-Infinity},maxY:{value:Infinity}}})));
   if(key!==c)strips.add(key);return pair;
  };
  for(const whole of near)for(const c of twice(whole)){
   if(c.removed||!c.enabled||c.minY>center.y+r||c.maxY<center.y-r)continue;
   if(orbit?.field?._surface?.neighbors?.includes(c.owner)&&active(c.owner)&&this.pulls(c.owner)&&(!props(c.owner).enable||world.signals.get(props(c.owner).enable)))continue;
   const shell=orbit?.field?._surface?.shell;
   const member=shell&&c.owner?._surface?.shell===shell&&c.flags.solid&&!c.flags.oneWay&&shell.enabled(c.owner)&&this.pulls(c.owner);
   if(member&&c!==orbit.ground&&boundsNear(c,center,1.2))continue;
   const patch=shell?c===orbit.ground:orbit?.field?._surface&&c.owner===orbit.field;
   if(patch&&proxy)continue;
   const ball=!patch&&c.flags.solid?ballOf(c.owner):null;
   if(ball){if(ball.used)continue;ball.used=true}
   let a=this.entries.get(c);
   if(patch||ball||a?.patch||!a||changed||a.desc!==c.desc||a.width!==c.maxX-c.minX||a.depth!==c.maxZ-c.minZ||a.x!==c.cx||a.z!==c.cz||a.y!==c.y0||a.h!==c.h||a.angle!==c.yaw||c.owner?._colTilt){
    if(a){a.local.owner=null;this.col.remove(a.local)}
    let projection;
    if(patch){
     proxy=true;
     const pos=orbit.center.clone().applyQuaternion(inv);pos.y-=orbit.r;
     projection={d:sphere(orbit.r,[0,0,0],c.flags),owner:{pos,yaw:0}};
    }else if(ball){
     const pos=ball.center.clone().applyQuaternion(inv);pos.y-=ball.r;
     projection={d:sphere(ball.r,[0,0,0],c.flags),owner:{pos,yaw:0}};
    }else projection=project(c,inv);
    const local=this.col.add(projection.d,projection.owner);
    local.owner=c.owner;local.flags=c.flags;local.original=c.whole||c;
    // A moving support's previous pose is expressed in world coordinates.
    // Transform the actual contact displacement, including its pivot and tilt.
    local.pointDelta=(x,y,z,dt,out)=>{
     const pt=new V(x,y,z).applyQuaternion(this.q);
     if(this.carry&&sameSurface(this.carry.owner,c.owner))
      return this.carry.move(pt).sub(pt).applyQuaternion(this.inv).toArray(out);
     // The boss can already be operating its deck inside this frame.
     // Reconstruct world position without mutating the live ship.
     let source=c;
     if(c._prev&&world.gravity?.localVectors?.has(c.owner?.pos)){
      source=Object.create(c);
      source.owner={pos:c.owner.pos.clone().applyQuaternion(this.q),yaw:c.owner.yaw,_colTilt:c.owner._colTilt};
     }
     source.pointDelta(pt.x,pt.y,pt.z,dt,out);
     pt.fromArray(out).applyQuaternion(this.inv).toArray(out);return out;
    };
    a={patch:patch||!!ball,desc:c.desc,width:c.maxX-c.minX,depth:c.maxZ-c.minZ,x:c.cx,z:c.cz,y:c.y0,h:c.h,angle:c.yaw,local};this.entries.set(c,a);
   }
   if(c.layer)a.local.setLayer(c.layer,eye);
   a.local.carriesAir=carriesAir(c.owner)&&this.pulls(c.owner);
   a.mark=mark;a.local.vel.copy(c.vel).applyQuaternion(inv);
   if(patch)this.patch=a.local;
   // A reprojected axis-aligned box has no yaw. Recover belt direction
   // from its actual world-space source before projecting onto the floor.
   if(c.conveyorWorld){
    const belt=new V(c.conveyorWorld[0],0,c.conveyorWorld[1]).applyQuaternion(inv);
    a.local.conveyorWorld=[belt.x,belt.z];
   }
   const normalY=1-2*(q.x*q.x+q.z*q.z);
   a.local.angVel=c.angVel*normalY;
   a.local._prev=c._prev||c.angVel?[0,0,0,(c.owner?.yaw||0)-((c.owner?.yaw||0)-(c._prev?.[3]??c.owner?.yaw??0))*normalY]:null;
   // Its heading is already in the transported frame. Do not yaw twice.
   if(this.carry&&sameSurface(this.carry.owner,c.owner))
    a.local._prev=[0,0,0,c.owner.yaw||0];
   // Seen from its own air, a moving planet stands still, and so does whatever travels with it
   if(drift&&(sameSurface(drift.owner,c.owner)||c.owner?.pos&&!c.owner._static&&withPlanet(drift,c.owner,c.vel,world.gravity.step))){
    a.local.vel.set(0,0,0);a.local.angVel=0;a.local._prev=null;a.local.carriesAir=true;
   }
  }
  for(const [c,a]of this.entries)if(a.mark!==mark){a.local.owner=null;this.col.remove(a.local);this.entries.delete(c)}
 }
}
export class Gravity{
 constructor(w){
  this.w=w;this.step=1/60;this.groups=new Map();this.fields=[];this.devices=[];this.dials=[];this.bots=[];this.off=[];
  this.spawnFeet=true;
  // Only an author's first placement can use the surface as the spawn
  // anchor. A later field toggle or a launched actor keeps its centre.
  this.placedEnemies=new WeakSet(w.entities.filter(e=>(e.isEnemy||e.isNPC)&&e.body&&!e.spawned));
  this.off.push(w.events.on('respawn',()=>{this.spawnFeet=true}),
   // A teleport names the spot for his feet too. Turning him about his middle there would put him up to a body's height off it.
   w.events.on('playerTeleported',()=>{this.sentFeet=true}));
  this.visual=new Q();this.lastUp=up.clone();
  this.turn=new BodyTurn();this.blend=new ViewBlend();this.turnSpeed=this.lift=this.rise=0;
  for(const e of w.entities){
   const type=e.part?.type;
   e._roundBody=bodyOf(e);
   if(type==='gravity_field'||orbitalPart(e))this.fields.push(e);
   if(type==='gravity_sling'||type==='gravity_battery')this.devices.push(e);
   if(type==='gravity_bot'){this.bots.push(e);e.origin=e.pos.clone()}
   if(type==='gravity_relay'||type==='gravity_switch'||type==='gravity_compass'){
    this.dials.push(e);
    if(type!=='gravity_compass'){
     const p=props(e);
     e.seq=String(p.sequence||'down, up').toLowerCase().split(/[,;\s]+/).filter(k=>Object.hasOwn(vectors,k)).slice(0,32);
     if(!e.seq.length)e.seq=['down','up'];
     if(p.advance)this.off.push(w.signals.on(p.advance,on=>{if(on&&active(e))this.advance(e)}));
     if(p.reset)this.off.push(w.signals.on(p.reset,on=>{if(on&&active(e)){this.groups.delete(group(e));e.i=null}}));
    }
   }
  }
  prepareSurfaces(this.fields);makeShells(this.fields);
  this.fields=this.fields.flatMap(f=>{const all=following(f.part)?makeFollowers(f,w.entities):[];return all.length?all:[f]});
  // Whoever is not in a kart stands on a piece that pulls karts only as on any ordinary ground
  this.footholds=new Footholds(w,this.fields);
  const all=this.fields.filter(f=>!props(f).kartOnly);
  this.footFootholds=all.length<this.fields.length?new Footholds(w,all):this.footholds;
  for(const f of this.fields)if(f._surface?.shell){
   f._surface.shell.enabled=a=>!props(a).enable||w.signals.get(props(a).enable);
  }
 }
 dispose(){
  for(const f of this.off)f();
  const p=this.w.player;
  if(p){p.gravityFrame=null;p._gravityField=null;p._orbitRide=null;if(this.oriented)p.model?.root?.quaternion.identity()}
 }
 direction(e){
  const p=props(e);
  if(p.signal&&this.w.signals.get(p.signal))return p.override||'up';
  return this.groups.get(group(e))||p.direction||'down';
 }
 next(e){
  const field=this.fields.find(f=>f.part.type==='gravity_field'&&group(f)===group(e));
  const current=this.groups.get(group(e))||field&&props(field).direction||'down';
  return ((e.seq[e.i]===current?e.i:e.seq.indexOf(current))+1)%e.seq.length;
 }
 advance(e){
  if(e.busy)return;
  e.i=this.next(e);this.groups.set(group(e),e.seq[e.i]);
  e.busy=true;
  try{if(props(e).output)this.w.signals.pulse(props(e).output);e.sfx?.('switch')}finally{e.busy=false}
 }
 // A preview can ask about a hypothetical position without committing a
 // field change, altering the actor's velocity or pulsing a capture signal.
 // The returned orientation may be a shared axis. Treat it as read-only.
 // Whether this field turns this creature. The one switch covers enemies, villagers and everyone else who is not Lad. In a level
 // from the old game its own planets and fields leave villagers alone, as they always did.
 turns(f,e){return turnsEnemies(props(f),f.part)&&!(isFolk(e)&&madeInLegacy(this.w.ctx.level)&&!newField(f.part))}
 sample(e,enemy=false){
  const pos=e.pos,old=e.gravityFrame;let f=null;
  const center=pos.clone().addScaledVector(up.clone().applyQuaternion(old?.q||id),(e.height||e.body?.height||1)*.5);
  const samples=[];let priority=-Infinity;
  let seen;
  for(let field of this.fields){
   const shell=field._surface?.shell;
   let probe;
   if(shell){
    if(shell.members.length>1){
     if(seen?.has(shell))continue;
     (seen??=new Set()).add(shell);
    }
    probe=shellProbe(shell,e.mounted?.pos||pos,a=>shell.enabled(a)&&holds(props(a),e)&&(!enemy||this.turns(a,e))&&(+props(a).priority||0)>=priority,101);
    if(!probe)continue;
    field=probe.field;
   }
   const p=props(field),rank=p.priority||0;
   if(rank<priority||!active(field)||!holds(p,e)||enemy&&!this.turns(field,e)||p.enable&&!this.w.signals.get(p.enable))continue;
   if(field.part.type==='gravity_field'){
    if(!contains(field,center)||rank===priority)continue;
    samples.length=0;
   }else{
    const start=samples.length;
    sampleOrbit(field,field._surface&&e.mounted?.pos||pos,old,samples,probe);
    if(start===samples.length)continue;
    if(rank>priority)samples.splice(0,start);
   }
   f=field;priority=rank;
  }
  const orbit=samples.length?orbitFrame(samples,old,e):null;
  if(orbit&&this.ground(e).keep(e,orbit.field))return {field:null,q:id,orbit:null}; // on or nearer to the ordinary ground it stands on
  if(orbit){f=orbit.field;orbit.kart=inKart(e)}
  let q=orbit?.q||(f?qByDir[this.direction(f)]||id:id);
  if(e.pathSpot)q=this.lane()?.frame(e,q)?.q||q; // a look at a spot on a 2D path (kits/view/laneReturn.js)
  return {field:f,q,orbit};
 }
 // Use the same wall, ceiling and curved support proxies as movement.
 // A lane preview must never rebuild the live actor's ground colliders.
 standBlocker(frame,pos,r=.4,h=1.6,opts={}){
  const space=this.clearance??=new Space(this.w);
  space.prepare(pos,frame.q,frame.orbit,Math.hypot(r,h)+.1);
  const feet=pos.clone().applyQuaternion(space.inv);
  return space.col.standBlocker(feet,r,h,opts)?.original||null;
 }
 // Position in world space. Height and normal come back in the same
 // local coordinates as movement, with the original collider identity.
 groundAt(frame,pos,drop,opts={}){
  const space=this.clearance??=new Space(this.w);
  space.prepare(pos,frame.q,frame.orbit,drop+.1);
  const feet=pos.clone().applyQuaternion(space.inv);
  const hit=space.col.groundAt(feet.x,feet.z,feet.y,drop,opts);
  if(hit)hit.collider=hit.collider.original;
  return hit;
 }
 // Crates and balls lie and roll all the way round a piece that was made into a planet, whatever their own gravity setting says
 heldByPlanet(e){
  const hold=this.fields.some(f=>{
   if(props(f).kartOnly||this.ground(e).keep(e,f))return false;
   if(!f._surface?.shape||!active(f)||props(f).enable&&!this.w.signals.get(props(f).enable))return false;
   const {center,r,past,over=0}=support(f,e.pos),slack=e._onPlanet?.5:0;if(over>slack*.8)return false;if(past!==undefined)return past<=slack;
   return e.pos.distanceTo(center)-r<(props(f).reach??10)+(e._onPlanet?1.5:0);
  });
  if(!hold&&e._onPlanet){this.select(e);e.gravityFrame=null;e._gravityField=null;e._propFrameReady=false}
  return e._onPlanet=hold;
 }
 // A moving planet takes everyone on it and in its air along before they do anything else, so that to them it stands still.
 // That includes those who are not updated this time: far away, or held in a freeze after a hit.
 take(e){
  const f=e._air,g=e.gravityFrame,player=e===this.w.player;
  if(e.carriedBy||e===this.w.player?.mounted){e._air=null;return} // goes with whoever holds or rides it
  if(!f||e.alive===false||g?.orbit?.field!==f||onRoute(e))return;
  if(!airborne(e,player)){e._stoodOn=footing(e);if(!ridesPlanet(e,f))return}
  const motion=ownMotion(f);if(!motion)return;
  e._taken={n:this.n,motion};
  const to=motion.move(e.pos),turn=v=>{if(v?.isVector3)v.applyQuaternion(motion.rotation)};
  if(player)e._endPos?.add(to).sub(e.pos); // carried, not moved by some piece that holds him
  e.pos.copy(to);if(e.mounted)e.mounted.pos.copy(motion.move(e.mounted.pos));
  if(!player&&e.home?.isVector3&&!e.isClockwork)e.home.copy(motion.move(e.home)); // a home is a place on its planet
  turn(speedOf(e));if(e.part?.type==='proj_boomerang')turn(e.dir);
  g.q=motion.rotation.clone().multiply(g.q).normalize();g.inv=g.q.clone().invert();
 }
 // Someone leaves a planet's air, or comes into it: the speed is measured anew, so that the flight itself does not change
 changeAir(e,to,sign){
  const v=speedOf(e),m=v?.isVector3&&ownMotion(to);if(!m)return;
  const d=m.move(e.pos).sub(e.pos).multiplyScalar(sign);
  // The planet has moved already in this step. Its share is in the speed on one side and in the place on the other: never in both
  e.pos.sub(d);if(e.mounted)e.mounted.pos.sub(d);if(e===this.w.player)e._endPos?.sub(d);
  v.add(d.multiplyScalar(1/this.step));if(sign>0)e._stoodOn=null;
  if(e===this.w.player&&sign>0)e.airBase?.copy(d).applyQuaternion(e.gravityFrame?.inv||id).setY(0); // his own steering still counts from there
 }
 ground(e){return this.footFootholds!==this.footholds&&!inKart(e)?this.footFootholds:this.footholds}
 lane(){return this.w.ctx.kits?.view?.band}
 select(e,enemy=false,{keepFeet=false,spawn=false}={}){
  if(!keepFeet)this.cross(e,enemy);
  const pos=e.pos,old=e.gravityFrame,player=e===this.w.player;
  const air=!keepFeet&&airborne(e,player),known=e._gravityField!==undefined;
  if(!air)e._stoodOn=footing(e);
  const drift=!keepFeet&&e._taken?.n===this.n&&e._taken.motion.owner===old?.field?e._taken.motion:null;
  const carry=!keepFeet&&!drift&&old?.orbit&&!e.isProjectile&&supportMotion(e);
  // Transport the grounding frame with the material before applying the
  // turn from walking. Otherwise a spin about the current normal changes
  // where held forward leads as the player crosses a rotating world.
  const probe=carry?{isNPC:e.isNPC,def:e.def,pos:carry.move(pos),height:e.height,body:e.body,inKart:inKart(e),
   gravityFrame:{field:old.field,orbit:old.orbit,q:carry.rotation.clone().multiply(old.q).normalize()},
   mounted:e.mounted&&{pos:carry.move(e.mounted.pos),body:e.mounted.body}}:e;
  let {field:f,q,orbit}=this.sample(probe,enemy);
  // On a 2D path the pull is taken along the path. A bend turns his frame with it, and that is no change of gravity
  const flat=this.lane()?.frame(e,q);
  const from=flat?flat.was:old?.q||id;if(flat)q=flat.q;
  if(carry&&orbit&&sameSurface(carry.owner,f))orbit.carry=carry;
  if((spawn||!known)&&orbit)e._stoodOn=f; // whatever starts out on a planet belongs to it
  const within=orbit&&carriesAir(f)&&(air||ridesPlanet(e,f)&&!onRoute(e))?f:null;
  if(within!==(e._air||null)){
   if(e._air&&(air||e._flew))this.changeAir(e,e._air,1);
   if(within&&air&&known&&!ridesPlanet(e,within))this.changeAir(e,within,-1);
   e._air=within;
  }
  e._flew=air;
  if(within)orbit.drift=drift&&f===drift.owner?drift:ownMotion(f);
  const planet=!!orbit;
  // Keep ground traction across convex edges. A jump or an airborne
  // transfer retains its world velocity until the next contact.
  const ride=e===this.w.player?e.mounted:null;
  const chassis=ride?.body||ride?.kb?.body||(orbit?.ground||orbit?.carry||f?._surface?.shape?(e===this.w.player?e:!e.isProjectile&&e.isActor?e.body:null):null);
  if(orbit&&(f._surface||orbit.carry)&&old?.orbit&&chassis?.grounded&&chassis.vel?.isVector3&&orbit.d<.18){
   const v=chassis.vel.clone().applyQuaternion(old.inv);
   if(v.y<.35){
    // At the knife edge of a ramp, let the shoes rotate before advancing
    // beyond the end of the support. Never damp the launch component.
    if(orbit.angleError>.13&&!ride){
     const grip=Math.max(.18,1-(orbit.angleError-.13)*2);
     v.x*=grip;v.z*=grip;
    }
    chassis.vel.copy(v.applyQuaternion(q));
   }
  }
  // In the air round one planet, a jump keeps its shape: what was rising or falling stays so as down turns with him.
  // Otherwise every fall round an edge became extra running speed, and a few hops in a row flung him off into space.
  // Launches keep their straight line, and so does any flight from one field to another.
  if(orbit&&old?.orbit&&f===old.field&&(f._surface?.shape||isPlanetoid(f.part.type))&&player&&(e.mounted?e.mounted.isMount&&air:!e.grounded&&e.state!=='launched')&&speedOf(e)?.isVector3){
   speedOf(e).applyQuaternion(old.inv).applyQuaternion(q);
  }
  const taken=f!==e._gravityField; // another pull has him now
  if(taken){
   const seam=f?._surface?.shell&&e._gravityField?._surface?.shell===f._surface.shell;
   e._gravityField=f;
   if(!seam&&e===this.w.player&&f&&props(f).entered)this.w.signals.pulse(props(f).entered);
  }
  const placed=enemy && this.placedEnemies.delete(e);
  const flip=from.angleTo(q);
  // Pulled onto a planet: turn over about the middle, as in any other change of field. Turning about the soles would
  // swing the head through the floor he was standing on.
  const captured=planet&&e===this.w.player&&(!keepFeet||spawn)&&flip>.35;
  const changed=flip>.01&&(!planet||captured)&&!e.isProjectile;
  const stood=e.grounded;
  const rolled=e===this.w.player?this.lane()?.rolled?.():null;
  if(rolled&&(flip>.35||taken)&&!keepFeet&&!spawn){ // on a 2D path he rolls over in the picture, and goes on facing the way he was going
   const yaw=this.turn.tumble(rolled,up.clone().applyQuaternion(q),e.yaw,Math.cos(e.yaw-rolled.path)>=0);
   if(e.model)e.model.prevYaw+=yaw-e.yaw;e.yaw=yaw;
  }else if(e===this.w.player&&!keepFeet&&!spawn){
   // Over a crease the view follows along with him. Until it has caught up, looking on the old way would turn him back into it
   if(this.along&&this.visual.angleTo(q)<.9)this.along=false;
   const by=flip>(this.along?.35:.01)?this.lookOn(q,old?.q||id):0;
   if(flip>.35||by)this.turn.flip(old?.q||id,by?q.clone().multiply(new Q().setFromAxisAngle(up,by)):q);
  }
  if(changed){
   // Rotate about the body centre, not the feet. This also puts the new
   // soles just inside a chamber when leaving a ceiling.
   const offset=(e.height||e.body?.height||1)*.5;
   const pivot=at=>at.addScaledVector(up.clone().applyQuaternion(old?.q||id),offset).addScaledVector(up.clone().applyQuaternion(q),-offset);
   if(enemy && !keepFeet && placed){
    // Pivoting a just-placed tall enemy into its supporting slab can
    // push it out of the bottom or even sideways to the nearest edge.
    // Retain feet only on a real, clear support. Preserve older airborne
    // spawns, displaced starts and the normal live transfer convention.
    const opts={ignore:e,stepClear:.035,skin:.01};
    const frame={q,orbit};
    keepFeet=!!this.groundAt(frame,pos,.14,opts) &&
      !this.standBlocker(frame,pos,e.body.radius,2*offset,opts);
   }
   if(keepFeet&&spawn){
    // Some legacy inverted starts are authored just above a normal
    // floor. Keep the old pivot only if it clears an embedded body.
    const blocked=at=>this.standBlocker({q,orbit},at,e.radius||.4,2*offset,{ignore:e});
    if(blocked(pos)){
     // A start on ordinary ground under a planet turns him head down: with a little room he clears the floor he stood on
     const above=k=>pivot(pos.clone()).addScaledVector(up.clone().applyQuaternion(old?.q||id),k),clear=[0,.15,.4].find(k=>!blocked(above(k)));
     if(clear!=null){keepFeet=false;pos.addScaledVector(up.clone().applyQuaternion(old?.q||id),clear)}
    }
   }
   if(!keepFeet)pivot(pos);
   e.grounded=false;e.groundCollider=null;
   if(ride?.pos){
    const k=e.mounted,b=k.kb?.body||k.body,r=(b?.height||1)*.5;
    if(!keepFeet)k.pos.addScaledVector(up.clone().applyQuaternion(old?.q||id),r).addScaledVector(up.clone().applyQuaternion(q),-r);
    if(b){b.grounded=false;b.groundCollider=null}
    if(k.kb){k.kb.airborne=true;k.kb.vy=0;k.kb.v3?.set(0,0,0)}
   }
   e.behavior?._gy?.clear();
   if(e.body){e.body.grounded=false;e.body.groundCollider=null}
   if(e===this.w.player){
    e._apiMoved=true;e.ledge.col=null;e.climb=null;
    if(!e.dead&&!e.mounted&&(!captured||stood))e.setState('fall'); // a jump, spin or flight goes on into the new field
   }
  }
  if(!f||!planet&&q.angleTo(id)<1e-8&&(+props(f).strength||1)===1){e.gravityFrame=null;return}
  // A rider and his ride share one frame. Once he is off, each needs its own, or the one would set which way is down for the other
  const frame=e.gravityFrame=old?.of===e?old:{of:e,space:new Space(this.w)};
  if(keepFeet)frame.space.tick=null;
  frame.q=q;frame.inv=q.clone().invert();frame.field=f;frame.orbit=orbit;frame.strength=orbit?.strength??Math.max(.25,Math.min(3,+props(f).strength||1));
 }
 // Driving or walking into the crease between a piece and the ground it stands on: he goes on along the other one, and does not stop.
 // He is mirrored over the crease, so he is as far from both as he was, and everything that he did goes on in the turned frame.
 cross(e,enemy){
  if(e.isProjectile||onRoute(e))return;
  const to=this.ground(e).crossing(e,f=>active(f)&&holds(props(f),e)&&(!enemy||this.turns(f,e))&&(!props(f).enable||this.w.signals.get(props(f).enable)));
  if(!to)return;
  const old=e.gravityFrame,ride=e.mounted,b=ride?.kb?.body||ride?.body,by=new Q().setFromUnitVectors(to.from,to.up),q=by.clone().multiply(old?.q||id).normalize();
  const orbit=to.field&&{field:to.field,kart:inKart(e)},tall=b||e.body||e,at=v=>v.sub(to.mid).applyQuaternion(by).add(to.at);
  const feet=at((ride||e).pos.clone());
  if(this.standBlocker({q,orbit:null},feet.clone().addScaledVector(to.up,.12),(tall.radius||.4)*.8,(tall.height||1)-.2,{ignore:e,filter:c=>c.owner!==ride}))return;
  const seen=new Set();for(const v of [e.vel,e.body?.vel,ride?.vel,b?.vel])if(v?.isVector3&&!seen.has(v)){seen.add(v);v.applyQuaternion(by)}
  for(const v of new Set([e.pos,e.body?.pos,ride?.pos,b?.pos]))if(v?.isVector3)at(v);
  for(const a of new Set([e,e.body,b]))if(a)a.groundCollider=null;
  if(e===this.w.player){e._apiMoved=true;this.turn.flip(old?.q||id,q);this.along=true}
  if(!to.field){e.gravityFrame=null;return}
  const frame=e.gravityFrame=old?.of===e?old:{of:e,space:new Space(this.w)};
  frame.space.tick=null;frame.q=q;frame.inv=q.clone().invert();frame.field=to.field;frame.orbit=orbit;frame.strength=1;
 }
 // Gravity has turned a long way: choose which way to look from here (gravityView.js). Lad and his ride keep their place in the
 // picture, and held forward goes on leading into it. The picture itself does not move yet. Returns how far "yaw" was turned.
 lookOn(q,old){
  const w=this.w,p=w.player,rig=w.camera?.rig,view=w.ctx.kits?.view,eyes=w.ctx.firstPerson?.active?w.ctx.firstPerson:null;
  if(!rig||p.dead||w.ctx.cutscene||!eyes&&(rig.lane||rig.activeMode==='topdown'||['side','room','top'].includes(view?.kind)))return 0;
  const way=heading(eyes?eyes.level:this.visual,q,rig.yaw||0,eyes?0:Math.max(-.3,Math.min(1.45,rig.pitch||.38)));
  if(!way)return 0;
  const by=way.by,push=way.over&&rig.pushing(w.input)?.applyQuaternion(old); // the way he is being steered, in the world
  if(by)this.turnFrames(by,rig,eyes);
  // Seen upside down, left and right change places. Whoever is holding a direction meant a way in the world: it stays that way until he lets go
  if(push){push.applyQuaternion(q.clone().invert()).setY(0);if(push.length()>.3)rig.holdPush(w.input,push)}
  return by;
 }
 turnFrames(by,rig,eyes){
  const p=this.w.player;
  const back=new Q().setFromAxisAngle(up,-by);
  rig.turnFrame(by);eyes?.turnFrame(by,back);this.visual.multiply(back);p.yaw+=by;
  const ride=p.mounted;
  if(ride){if(Number.isFinite(ride.yaw))ride.yaw+=by;ride.kb?.turnFrame?.(by)}
 }
 tick(h=1/60){
  this.step=h||1/60;this.n=(this.n||0)+1;
  const w=this.w,p=w.player;if(!p)return;
  for(const e of this.dials)if(active(e)){
   const field=this.fields.find(f=>f.part.type==='gravity_field'&&group(f)===group(e)),a=props(e);
   let dir=field?this.direction(field):this.groups.get(group(e))||'down';
   if(e.seq){
    const x=p.pos.x-e.pos.x,z=p.pos.z-e.pos.z,h=p.pos.y-e.pos.y;
    const near=e.part.type==='gravity_relay'?!p.dead&&p.pos.clone().addScaledVector(up.clone().applyQuaternion(p.gravityFrame?.q||id),p.height*.5).distanceTo(e.pos)<(a.reach||1.4)*e.scale.x:!p.dead&&Math.hypot(x,z)<(a.reach||1.12)*e.scale.x&&h>=-.35&&h<=.65*e.scale.y;
    if(!a.remote&&near&&!e.wasNear){
     if(e.part.type==='gravity_switch'&&!p.mounted&&a.brake!==false){
      p.vel.x=p.vel.z=0;p.airBase?.set(0,0,0);
     }
     this.advance(e);
    }
    e.wasNear=near;dir=e.seq[this.next(e)];
   }else if(a.output&&e.lastDir!==dir)w.signals.set(a.output,dir===(a.when||'up'));
   e.lastDir=dir;
   if(e.needle){
    const needle=new Q().setFromAxisAngle(up,-e.yaw).multiply(qByDir[dir]||id).multiply(qByDir.up);
    e.needle.quaternion.slerp(needle,.18);
   }
   if(e.halo)e.halo.rotation.y=w.ctx.time*1.7;
  }
  for(const e of w.entities)if(e._air)this.take(e);
  if(p._air&&!w.entities.includes(p))this.take(p);
  // Starts and checkpoints supply exact feet coordinates. Only a live
  // change of gravity should pivot a player about the body centre.
  if(!p.dead){
   if(this.spawnFeet){this.spawnFeet=false;this.select(p,false,{keepFeet:true,spawn:true});this.turn.clear();this.arrived=true}
   else if(this.sentFeet){
    const was=(p.gravityFrame?.q||id).clone();this.select(p,false,{keepFeet:true,spawn:true});
    if(was.angleTo(p.gravityFrame?.q||id)>.35){this.turn.clear();this.arrived=true} // another way up: start the view clean
   }
   else this.select(p);
   this.sentFeet=false;
  }
  if(p._orbitRide&&(p.dead||p.mounted||p.grounded||p.state!=='launched'||p._orbitRide.field!==p.gravityFrame?.field))p._orbitRide=null;
  if(p.mounted){
   p.mounted.gravityFrame=p.gravityFrame;
   if(p.mounted.isMount)p.mounted._mountFrameReady=true;
  }
  for(const e of this.devices)if(active(e))this.device(e,p);
  for(const e of this.bots)if(active(e)){
   const a=props(e);e.pos.x=e.origin.x+(+a.range||0)*Math.sin(6.283185*w.ctx.time/(+a.period||5));
   e.object3D.getObjectByName('core').scale.setScalar(.94+.08*Math.sin(w.ctx.time*6));
   this.robot(e,p);
  }
 }
 device(e,p){
  const a=props(e),w=this.w,now=w.ctx.time;
  if(a.enable&&!w.signals.get(a.enable))return;
  this.select(e);
  const q=e.gravityFrame?.q||id;
  const vector=(speed,lift,yaw)=>new V(Math.sin(yaw)*speed,lift,Math.cos(yaw)*speed).applyQuaternion(q);
  if(e.part.type==='gravity_sling'){
   const near=p.pos.clone().addScaledVector(up.clone().applyQuaternion(p.gravityFrame?.q||id),p.height*.5).distanceTo(e.pos)<(a.reach??1.15)*e.scale.x;
   const was=e.inside;e.inside=near;
   if(!near||was||p.mounted||p.dead||now<(e.nextAt||0))return;
   if(a.target?.startsWith('area:')){
    if(travelVia(w.ctx,a.target,{flight:{duration:a.flightTime,height:a.flightHeight}})){
     e.sfx?.('jump2');if(a.output)w.signals.pulse(a.output);
    }
    return;
   }
   const v=vector(a.speed??19,a.lift??10,e.yaw);
   this.run(p,()=>p.launch(p.gravityFrame?v.applyQuaternion(p.gravityFrame.inv):v,{lockMs:(a.lock??.45)*1000}));
   p._orbitRide=a.orbitTime>0&&p.gravityFrame?.orbit?{
    field:p.gravityFrame.field,end:now+a.orbitTime,height:Math.min(a.altitude??2,(props(p.gravityFrame.field).reach??10)*.8),
    heading:Math.atan2(v.x,v.z),speed:Math.max(2,a.speed??19)
   }:null;
   e.nextAt=now+.55;
  }else{
   if(e.nextAt==null)e.nextAt=now+.7;
   const left=e.nextAt-now;
   if(e.halo)e.halo.scale.setScalar(1+.21*Math.max(0,1-left/.4));
   if(left>0||p.pos.distanceToSquared(e.pos)>10000)return;
   e.nextAt=now+Math.max(.25,a.period??2);
   const count=Math.max(1,Math.min(9,a.count||1)),s=a.shotSize||1;
   for(let j=0;j<count;j++){
    const yaw=e.yaw+(count===1?0:j/(count-1)-.5)*(a.arc??30)*Math.PI/180;
    const pos=e.pos.clone().add(vector(e.scale.x*.94,0,yaw));
    const ammo=a.ammo||'cb_foe_bolt';
    if(!w.deps.registry.getDef(ammo)?.hidden)continue;
    const shot=w.spawn(ammo,{pos,owner:e,scale:[s,s,s],vel:vector(a.speed??13,a.lift??2,yaw),
      props:{flightDamage:a.damage??1,flightGravity:a.gravity??12,flightLife:a.life??3}});
    if(shot)shot.owner=e;
   }
  }
  if(a.output)w.signals.pulse(a.output);
 }
 robot(e,p){
  const a=props(e),s=e.scale.x,dy=p.pos.y-e.pos.y;
  const upside=p.gravityFrame?.q&&up.clone().applyQuaternion(p.gravityFrame.q).y<-.95;
  const h=(upside?-1:1)*p.height;
  const r=Math.hypot(e.pos.x-p.pos.x,e.pos.z-p.pos.z);
  if(p.dead||r>s+p.radius||Math.min(dy,dy+h)>1.78*s||Math.max(dy,dy+h)<-.08*s||wtime(this)<(e.cool||0))return;
  e.cool=wtime(this)+.52;
  if(upside&&r<s*.62+p.radius&&dy<=.35*s&&p.vel.y>0&&!p.mounted){
   p.vel.y=-13;p.grounded=false;p.setState('jump');
   this.w.ctx.particles?.burst?.('sparkle',e.pos,{count:12,color:0xffc04a});
   if(--e.hp<=0){if(a.output)this.w.signals.set(a.output,true);this.w.ctx.inside?.fire(e,'defeated');this.w.despawn(e)}
  }else if(a.damage!==0)p.hurt(a.damage||1,{from:e.pos.clone()});
 }
 // Route builders cache absolute coordinates. Convert each sample from
 // the original tangent plane, never from last frame's transported plane.
 sampleStations(e,f){
  const v=new V();
  for(const {p,array,world} of e._stations){
   v.copy(world);if(f)v.applyQuaternion(f.inv);
   if(array)v.toArray(p);else {p.x=v.x;p.y=v.y;p.z=v.z}
  }
  if(e.part.type==='frost_geyser_marmot')for(let j=0;j<e.holes.length;j++)e.hy[j]=e.holes[j].y;
 }
 bindRoute(e){
  const path=e.path,first=this.inFrame;
  const points=({
   star_mag_hopper:e.pads,gulch_cw_spring_jackrabbit:e.pads,crumb_dumpling_hopper:e.spots,
   dune_canopic_jumper:e.st,frost_geyser_marmot:e.holes
  })[e.part.type];
  if(first&&Array.isArray(points)){
   const stations=[];
   for(const p of points){
    const array=Array.isArray(p);
    if(!(array?p.length>=3:Number.isFinite(p?.y)))continue;
    const local=array?new V().fromArray(p):new V().copy(p);
    const hit=first.orbit?markOnPlanet(first,local):null;
    const world=hit?.pos||local.applyQuaternion(first.q);
    stations.push({p,array,world});
    if(p.slab){
     p.slab.pos.copy(world);
     const align=first.q.clone();
     if(hit)align.premultiply(new Q().setFromUnitVectors(up.clone().applyQuaternion(first.q),hit.axis));
     p.slab.towerBasis=align;p.slab._colTilt=align.toArray();
     this.w.ctx.world._refreshOwner(p.slab);
    }
   }
   e._stations=stations;
   this.sampleStations(e,first);
  }
  // These decorations are detached from the actor and mark fixed landings.
  if(first&&['star_mag_hopper','gulch_cw_spring_jackrabbit','frost_geyser_marmot'].includes(e.part.type)){
   for(const o of e.extras||[]){
    const station=e._stations?.find(({world})=>world.distanceTo(o.position.clone().applyQuaternion(first.q))<.7);
    o.position.applyQuaternion(first.q);o.quaternion.premultiply(first.q);
    if(first.orbit){
     const hit=markOnPlanet(first,o.position.clone().applyQuaternion(first.inv));
     const ny=up.clone().applyQuaternion(first.q);
     o.quaternion.premultiply(new Q().setFromUnitVectors(ny,hit.axis));
     o.position.copy(station?.world||hit.pos).addScaledVector(hit.axis,.03);
    }
   }
  }
  if(!path?.at)return;
  const track=e.props?.shape==='track'&&e.props.track;
  const basis=first?.q.clone()||id,origin=e.home.clone(),field=first?.orbit?.field;
  const base=field&&field.pos.clone(),bind=field&&supportRotation(field).invert();
  const altitude=field?origin.clone().applyQuaternion(basis).distanceTo(first.orbit.center)-first.orbit.r:0;
  e.path=Object.create(path);
  const project=point=>{
   const frame=this.inFrame;
   if(!track){
    const height=point.y-origin.y+altitude;
    point.applyQuaternion(basis);
    if(field){
     point.sub(base).applyQuaternion(supportRotation(field).multiply(bind)).add(field.pos);
     if(frame?.orbit&&sameSurface(frame.field,field)){
      const hit=markOnPlanet(frame,point.applyQuaternion(frame.inv));
      point.copy(hit.pos).addScaledVector(hit.axis,height);
     }
    }
   }
   if(frame)point.applyQuaternion(frame.inv);
   return point;
  };
  e.path.at=(s,out)=>{
   const v=path.at(s,out),point=project(new V().copy(v));
   v.x=point.x;v.y=point.y;v.z=point.z;return v;
  };
  if(path.tangentAt)e.path.tangentAt=(s,out)=>{
   const v=path.tangentAt(s,out),dir=new V().copy(v);
   // Differentiate the same projected curve, using its authored tangent
   // so a corner keeps the chosen leg instead of averaging two headings.
   const a=new V().copy(path.at(s)),b=a.clone().addScaledVector(dir,.003);
   const tangent=project(b).sub(project(a.addScaledVector(dir,-.003)));
   if(tangent.lengthSq()>1e-12){
    tangent.normalize();v.x=tangent.x;v.y=tangent.y;v.z=tangent.z;
   }
   return v;
  };
 }
 run(e,fn,others=false){
  const f=e?.gravityFrame,w=this.w,p=w.player;
  if(!f||this.inFrame)return fn();
  const {q,inv,space}=f,ctx=w.ctx,api=ctx.world,scale=w.gravityScale,spawn=ctx.spawn;
  if(space.tick!==ctx.tick){space.prepare(e.pos,q,f.orbit);space.tick=ctx.tick}
  // A projection can be rebuilt every tick. Preserve the identity of the
  // supporting world collider across builds so carry and ledge checks survive.
  const remap=(o,key='groundCollider')=>{
   const old=o?.[key];
   if(!old)return;
   const source=old.original||old;
   let current=space.entries.get(source)?.local;
   // A ribbon can have dozens of backing colliders. Grid order and seam
   // crossings can change the proxy's source while it remains one deck.
   if(!current&&key==='groundCollider'&&space.patch&&source.enabled&&!source.removed&&sameSurface(source.owner,space.patch.owner))
    current=space.patch;
   if(current&&current!==old)o[key]=current;
  };
  remap(e);remap(e.body);remap(e.mounted?.body);remap(e.mounted?.kb?.body);
  // Climb probes run before moveBody renews overlaps. Keep live grips
  // through a frame rebuild, without reviving disabled or removed sensors.
  if(e===p){
   const b=p.body;
   remap(b,'wallCollider');remap(b,'ceilingCollider');remap(b?.climb,'collider');
   remap(p.ledge,'col');remap(p.climb,'collider');remap(p._releasedGrip,'collider');
   // The feet and the landing may be attached to different movers.
   // Remap both pins before inspecting either one's removal flag.
   const path=p.climb?.top||p.ledge?.path;
   if(path){remap(path.low,'c');remap(path.high,'c')}
   if(b?.overlaps)for(let i=0;i<b.overlaps.length;i++)remap(b.overlaps,i);
  }
  const vectors=new Set();
  const turn=v=>{if(v?.isVector3&&!vectors.has(v)){vectors.add(v);v.applyQuaternion(inv)}};
  const body=a=>{if(!a)return;turn(a.pos);turn(a.vel);turn(a.body?.vel);turn(a.body?.pos);
   // Damage callbacks can drop loot at home while processing a projectile
   // or a rider's impact in a different local frame.
   if(a.isEnemy||a.isProp)turn(a.home);
  };
  space.localize=body;
  body(e);body(p);body(p?.mounted);turn(p?.mounted?.home); // (what he rides goes home from inside this frame too)
  body(p?.loadout?.carry?.item);
  const refresh=new Set();
  const follow=a=>{
   if(!a||a.alive===false)return;
   body(a);refresh.add(a);
  };
  if(e.part?.type==='star_twin_tugs'||e.part?.type==='star_tug_pax'){
   turn(e.center0);turn(e.partner?.center0);body(e.partner);
  }
  if(e.part?.type==='crumb_souffle_sultan')for(const a of e.puffs||[]){
   a.towerBasis=a._deckFrame=q.clone();follow(a);
  }
  if(e.part?.type==='carni_carousel_cavalry'){
   for(const horse of e.horses||[])if(horse.attached)follow(horse);
  }
  if(e.part?.type==='cloud_admiral_cumulo'){
   turn(e.anchor);follow(e.ship);
   for(const a of e.engines||[])follow(a);
  }
  if(e.part?.type==='cloud_captain_petrel'){
   for(const a of e.sloops||[])follow(a);
   for(const a of e.envs||[])follow(a);
  }
  // A locally moved deck must never write temporary positions to the global collision grid.
  space.api._refreshOwner=a=>refresh.add(a);
  if(e.part?.type==='proj_boomerang')turn(e.dir);
  if(e.part?.type==='fern_grumblejaw')turn(e.target);
  if(e.part?.type==='fold_great_unraveller')turn(e.jv);
  if(e.part?.type==='fold_bookworm')turn(e.under);
  if(e.part?.type==='gloom_countess_vesper'){
   if(!e._mirrorSites){
    e._mirrorNormals=[];
    e._mirrorSites=e.spots.map(pt=>{
     const local=pt.clone().sub(new V().fromArray(e.part.pos)).add(e.home);
     if(!f.orbit)return local.applyQuaternion(q);
     const hit=markOnPlanet(f,local);
     e._mirrorNormals.push(hit.axis);
     return hit.pos.addScaledVector(hit.axis,1.2);
    });
   }
   e.spots.forEach((v,j)=>v.copy(e._mirrorSites[j]).applyQuaternion(inv));
  }
  if(e.isNPC){
   turn(e.target);turn(e.fleeDir);
   // One who floats keeps his height above the surface, wherever he drifts to
   if(f.orbit&&e.home&&e.rec?.idle==='float'){e._hover??=Math.max(0,f.orbit.d);turn(e.home);e.home.y=e.pos.y-f.orbit.d+e._hover}
  }
  if(e.isClockwork){
   turn(e.cur);
   if(e.part.type==='gulch_cw_bounty_hound'){turn(e.from);turn(e.tgt)}
   if(e._stations)this.sampleStations(e,f);
   if(e.part.type==='gloom_moon_moths'){
    turn(e.ctr);
    if(!e._placed)e.ctr.copy(e.home).addScaledVector(up,1.2);
   }
  }
  if(e!==p){turn(e.home);turn(e.origin);turn(e.prevPos);turn(e.breach?.pos);turn(e.lane?.a);turn(e.lane?.b);
   if(e.chef){body(e.chef);turn(e.chef.home);turn(e.chef.pinPos);turn(e.chef.pinSide);turn(e.target)}
   if(e.mitts){turn(e.pinPos);turn(e.pinSide)}
  }
  // A patrol home projected onto a tangent plane loses height as the
  // creature travels. Keep the original altitude, including burrowing depth.
  let savedY;
  if(f.orbit&&!f.field._surface&&e.home?.isVector3&&e!==p){
   const c=f.orbit.center.clone().applyQuaternion(inv);
   savedY=e.home.y;e.home.y=c.y+e.home.distanceTo(c);
  }
  if(e.part?.type==='realm_wyrm_emberjaw')e.groundY=e.home.y;
  if(e.part?.type==='crumb_head_chef'){
   if(!e._chefPlaced){e.pos.copy(e.home);e.pos.y+=6.5;e._chefPlaced=true}
   e.air.copy(e.home);e.air.y+=6.5;
  }
  // Physics stays local, but particle emitters and detached meshes live in the scene.
  const particles=ctx.particles,burst=particles?.burst;
  if(burst)particles.burst=(name,pos,opts)=>burst.call(particles,name,pos?.isVector3?pos.clone().applyQuaternion(q):pos,{...opts,frame:opts?.worldFrame??q});
  const behavior=e.behavior,anchor=behavior?.home;
  if(anchor){
   // A scripted route belongs to its moving world. Keep a stable point
   // in the support's own coordinates, independent of the actor's turns.
   let origin=anchor;
   behavior.routeRotation=null;
   if(f.orbit&&f.field?.pos&&!behavior.spec?.track){
    let bind=behavior.support;
    if(!bind){
     const parent=f.field;
     bind=behavior.support={parent,inverse:supportRotation(parent).invert(),offset:new V().copy(anchor).sub(parent.pos)};
    }
    const parent=bind.parent;
    if(sameSurface(parent,f.field)){
     behavior.routeRotation=supportRotation(parent).multiply(bind.inverse);
     origin=bind.offset.clone().applyQuaternion(behavior.routeRotation).add(parent.pos);
    }
   }
   behavior.worldAnchor=origin;
   behavior.home=new V().copy(origin).applyQuaternion(inv);
   const h=behavior.home;
   if(!behavior.fly){
    const g=space.col.groundAt(h.x,h.z,h.y+.1,64,{ignore:e});
    if(g)h.y=g.y;
   }
  }
  if(p){turn(p._endPos);turn(p.ext)}
  if(others)for(const a of w._combatCandidates||[])if(a!==e&&a.pos)body(a);
  this.localVectors=vectors;this.inFrame=f;w.gravityScale*=f.strength;ctx.world=space.api;
  const localToWorld=v=>(v?.clone?.()||new V().fromArray(v)).applyQuaternion(q);
  ctx.spawn=(type,opt={})=>{
   const s={...opt};
   if(s.pos)s.pos=localToWorld(s.pos);
   if(s.vel)s.vel=localToWorld(s.vel);
   const a=spawn(type,s);
   // Several weapons fill in the new actor's velocity after spawn returns.
   if(a&&['cloud_anvilhead','cloud_convoy_sloop','cloud_anvil_engine','cloud_petrel_envelope'].includes(type)){
    a._deckFrame=q.clone();follow(a);
    if(type==='cloud_petrel_envelope'||type==='cloud_anvil_engine')a.noPhysics=true;
    if(type==='cloud_petrel_envelope')a._mast=e.sloops.at(-1);
   }
   if(a&&type==='crumb_cw_slab'&&e.part?.type==='crumb_souffle_sultan'){
    a.towerBasis=a._deckFrame=q.clone();follow(a);
   }
   if(a&&type==='cloud_exam_marker'){
    const hit=f.orbit?markOnPlanet(f,new V().fromArray(opt.pos)):null;
    a.towerBasis=q.clone();
    if(hit){
     a.pos.copy(hit.pos).addScaledVector(hit.axis,opt.props?.kind==='ring'?1.2:0);
     a.towerBasis.premultiply(new Q().setFromUnitVectors(up.clone().applyQuaternion(q),hit.axis));
    }
   }
   if(a&&type==='volt_catwalk'&&e.part?.type==='volt_overlord_mainframe'){
    // Keep the spiral in the tower's frame, including ledges beyond field reach.
    a.towerBasis=q.clone();
    const yaw=new Q().setFromAxisAngle(up,a.yaw||0);
    a._colTilt=yaw.clone().invert().multiply(q).multiply(yaw).toArray();
    refresh.add(a);
   }
   if(a?.isProjectile||a?.isActor){
    body(a);if(type==='proj_boomerang')turn(a.dir);
    if(a.isProjectile)a._gravityProjectile=true;
   }
   return a;
  };
  try{return fn()}finally{
   if(savedY!==undefined)e.home.y=savedY;
   if(anchor){behavior.home=anchor;behavior.worldAnchor=null}
   for(const v of vectors)v.applyQuaternion(q);
   for(const a of refresh)if(a?.colliders?.length){
    if(a._deckFrame){
     const yaw=new Q().setFromAxisAngle(up,a.yaw||0);
     a._colTilt=yaw.clone().invert().multiply(a._deckFrame).multiply(yaw).toArray();
    }
    api._refreshOwner(a);
   }
   space.localize=null;space.api._refreshOwner=api._refreshOwner;
   if(burst)particles.burst=burst;
   ctx.world=api;ctx.spawn=spawn;w.gravityScale=scale;this.localVectors=null;this.inFrame=null;
  }
 }
 // Aim in the current simulation frame, even when the receiver stands
 // on another face or is still in world coordinates.
 aimPoint(target,height,out){
  out.set(0,height,0).applyQuaternion(target.gravityFrame?.q||id);
  if(this.inFrame)out.applyQuaternion(this.inFrame.inv);
  if(this.inFrame&&!this.localVectors.has(target.pos))return out.add(target.pos.clone().applyQuaternion(this.inFrame.inv));
  return out.add(target.pos);
 }
 hitHeight(e,at){
  const feet=this.aimPoint(e,0,new V());
  return new V().copy(at).sub(feet).dot(this.aimPoint(e,1,new V()).sub(feet));
 }
 hitDirection(e,hit){
  if(!this.inFrame&&!e.gravityFrame)return hit.dir;
  const d=new V(),velocity=hit.projectile?.body?.vel;
  if(velocity?.lengthSq?.()>1e-8)d.copy(velocity);
  else if(hit.dir && (hit.dir.x||hit.dir.z||hit.dir.y))d.set(hit.dir.x||0,hit.dir.y||0,hit.dir.z||0);
  else if(hit.from?.pos?.isVector3)d.subVectors(this.aimPoint(e,0,new V()),this.aimPoint(hit.from,0,new V()));
  if(this.inFrame)d.applyQuaternion(this.inFrame.q);
  if(e.gravityFrame)d.applyQuaternion(e.gravityFrame.inv||e.gravityFrame.q.clone().invert());
  return d;
 }
 shotTouches(center,r,p){
  const axis=up.clone().applyQuaternion(p.gravityFrame?.q||id);
  if(this.inFrame)axis.applyQuaternion(this.inFrame.inv);
  const delta=center.clone().sub(p.pos);
  const end=Math.min(.3,p.height*.5);
  delta.addScaledVector(axis,-Math.max(end,Math.min(p.height-end,delta.dot(axis))));
  if(delta.lengthSq()<(r+p.radius)**2)return true;
  const k=p.mounted,b=k?.body||k?.kb?.body;
  if(!b||!k.isKart&&k.part?.type!=='kart')return false;
  delta.copy(center).sub(k.pos);
  const y=delta.dot(axis);delta.addScaledVector(axis,-y);
  const gap=Math.max(0,delta.length()-(b.radius||.7));
  return gap*gap+Math.max(0,-y,y-(b.height||1))**2<r*r;
 }
 contact(a,e){
  // Preserve the entire cylindrical volume, including wide, low karts. Use the
  // original flat caps when soles are parallel, including inverted actors.
  const n=up.clone().applyQuaternion(e.gravityFrame?.q||id);
  if(this.inFrame)n.applyQuaternion(this.inFrame.inv);

  const h=a.body?.height??a.height??1.6,k=e.body.height??1;
  if(Math.abs(n.y)>1-1e-10){
   const y=e.pos.y+(n.y<0?-k:0);
   return a.pos.y<y+k&&a.pos.y+h>y&&Math.hypot(e.pos.x-a.pos.x,e.pos.z-a.pos.z)<(a.body?.radius??a.radius??.4)+(e.body.radius??.5);
  }
  return tiltedContact(a.pos,h,a.body?.radius??a.radius??.4,e.pos,k,e.body.radius??.5,n);
 }
 bounds(e){
  // Project the other actor's foot-to-head axis into the player's frame.
  const n=up.clone().applyQuaternion(e.gravityFrame?.q||id);
  if(this.inFrame)n.applyQuaternion(this.inFrame.inv);
  const h=e.body.height||1,r=e.body.radius||.5;
  const center=e.pos.clone().addScaledVector(n,h*.5);
  const span=Math.hypot(n.x,n.z);
  const half=Math.abs(n.y)*h*.5+span*r;
  return {x:center.x,z:center.z,top:center.y+half,bottom:center.y-half,r:Math.min(Math.hypot(r,h*.5),r+span*h*.5)};
 }
 shotGravity(e){
  const native=e.rec?.gravity??e.gravity??0;
  return (e.spawner?.part?.type==='gravity_battery'?native:(native||12))*(props(e.gravityFrame.field).shots??1);
 }
 update(e,dt,ctx){
  const p=this.w.player;
  if(e.isLayerDoor){
   // Layer Door paths and the interaction hub stay in scene space.
   // Turn its recessed frame and matching posts together. A hinge or
   // rolling group already drives the tilt of both, so keep its pose.
   if(!e._motionTilt && props(e).alignField!==false){
    this.select(e,false,{keepFeet:true});
    const q=e.gravityFrame?.q;
    if(q && (!e._doorQ || e._doorYaw!==e.yaw || e._doorQ.angleTo(q)>1e-6)){
     const yaw=new Q().setFromAxisAngle(up,e.yaw);
     e._colTilt=yaw.clone().invert().multiply(q).multiply(yaw).toArray();
     e._doorYaw=e.yaw;e._doorQ=q.clone();
    }else if(!q && e._doorQ){e._colTilt=e._doorQ=null}
   }
   return e.update(dt,ctx);
  }
  if(e.isProp&&e.carriedBy){
   // The fuse and its blast are attached to the socket. Its former
   // floor can be a different planet or an ordinary world-Y floor.
   const carrier=e.carriedBy.gravityFrame;
   if(!carrier)return e.update(dt,ctx);
   // Entity updates precede collider sync. Reusing the live player's
   // projection here would cache it before the supports have moved.
   const free=e.gravityFrame;
   const held=e._heldFrame??={space:free?.space||new Space(this.w)};
   held.q=carrier.q;held.inv=carrier.inv;held.field=carrier.field;
   held.orbit=carrier.orbit;held.strength=carrier.strength;
   e.gravityFrame=held;
   try{return this.run(e,()=>e.update(dt,ctx))}
   finally{e.gravityFrame=free}
  }else if(e._deckFrame){
   const q=e._deckFrame;
   if(e._mast?.alive&&!e.dying&&!e.dead)e.pos.copy(e._mast.pos).addScaledVector(up.clone().applyQuaternion(q),4.6);
   e.gravityFrame??={q,inv:q.clone().invert(),space:new Space(this.w),strength:1};
  }else if(e.surfaceFixture||isFolk(e)&&!e.isNPC&&!e.body){ // (a trainer or a duellist stays where he was put, and stands up straight there)
   // These mechanisms are bolted at authored feet and explicitly opt in
   // to the same enemy participation switch as their moving actors.
   this.select(e,true,{keepFeet:true});
  }else if(e.isProp&&(e.rec?.localGravity||this.heldByPlanet(e))){
   this.select(e,false,{keepFeet:!e._propFrameReady});
   e._propFrameReady=true;
  }else if(e.isMount&&e!==p?.mounted&&!e._mountFrameReady){
   // Placed mounts share the same authored foot convention as starts.
   // Spawned, scripted or already launched riders retain their momentum.
   e._mountFrameReady=true;
   const placed=!e.spawned&&!e.part.props?.$motion&&!e.part.props?.$ai&&!e.body?.vel?.lengthSq();
   this.select(e,true,{keepFeet:placed});
  }else if(e.isCollectible&&(e.vel||e.pop||e.gravityFrame)||['goal_star','watch_relay','watch_supplies'].includes(e.part?.type))this.select(e);
  else if(e!==p?.mounted&&(e.isEnemy||e.isNPC||e.isAlly&&e.isActor||e.isProjectile||e._gravityProjectile||e.mountable))this.select(e,!(e.isProjectile||e._gravityProjectile));
  if(!e.gravityFrame){if(e._stations)this.sampleStations(e,null);if(e._clockTilt){e._colTilt=null;e._clockTilt=false}return e.update(dt,ctx)}
  this.run(e,()=>{
   const f=e.gravityFrame;
   if(e.isProjectile&&f.orbit&&e.body?.vel&&!e.stuckT&&!e.noPhysics){
    const native=e.rec?.gravity??e.gravity??0;
    const wanted=this.shotGravity(e);
    e.body.vel.y-=(wanted-native)*dt*ctx.gravityScale;
   }
   e.update(dt,ctx);
  },e.isProjectile);
  if(e.gravityFrame&&(e.isClockwork||e.surfaceFixture)&&e.colliders?.length){
   e._clockTilt=true;
   const yaw=new Q().setFromAxisAngle(up,e.yaw||0);
   e._colTilt=yaw.clone().invert().multiply(e.gravityFrame.q).multiply(yaw).toArray();
  }
 }
 drawPlayer(dt){
  if(dt<=0)return this.leanRide(this.w.player); // Lad is already in scene space when animation time is paused. His ride has been placed afresh
  const p=this.w.player,f=p.gravityFrame,o=p.model.root;
  if(this.oriented)o.quaternion.identity();
  this.oriented=!!f;
  if(!f){p.frameUpdate(dt);return this.lean(p,dt)}
  this.run(p,()=>p.frameUpdate(dt));
  for(const m of [o,p.model.shadow])if(m){m.position.applyQuaternion(f.q);m.quaternion.premultiply(f.q)}
  this.lean(p,dt);
 }
 // Seconds until he comes down, as he is falling now (1 = not soon)
 landing(p,dt){
  if(p.grounded||p.mounted)return p.grounded?0:1;
  const u=up.clone().applyQuaternion(p.gravityFrame?.q||id),v=-p.vel.dot(u),was=this.turn.fell;this.turn.fell=v;
  const g=this.groundAt(p.gravityFrame||{q:id},p.pos,12,{ignore:p});if(!g)return 1;
  const far=Math.max(0,p.pos.dot(u)-g.y),a=Number.isFinite(was)&&dt>0?Math.min(80,Math.max(15,(v-was)/dt)):40;
  return Math.min(1,(Math.sqrt(Math.max(0,v*v+2*a*far))-v)/a);
 }
 // The drawn body eases out of its old pose, about its middle
 lean(p,dt){
  const t=this.turn;if(!t.active)return;
  if(p.dead)return t.clear();
  t.step(dt,t.sight&&this.landing(p,dt));if(!t.active)return;
  const o=p.model.root,c=this.leanRide(p)||middle(p,p.gravityFrame?.q);
  o.position.sub(c).applyQuaternion(t.off).add(c);o.quaternion.premultiply(t.off);this.oriented=true;
 }
 // The same for whoever poses the rider after that (a kart's roll)
 turning(q){if(this.turn.active)q.premultiply(this.turn.off);return q}
 // What he rides turns over with him, about its own middle. Returns that point
 leanRide(p){
  const k=p?.mounted,o=k?.object3D;if(!o||!this.turn.active||p.dead)return null;
  const c=up.clone().applyQuaternion(p.gravityFrame?.q||id).multiplyScalar(((k.kb?.body||k.body)?.height||1)*.5).add(k.pos);
  o.position.sub(c).applyQuaternion(this.turn.off).add(c);o.quaternion.premultiply(this.turn.off);k._oriented=true;return c;
 }
 camera(dt){
  const w=this.w,p=w.player,c=w.camera.camera,rig=w.camera.rig;
  if(!p||!c||!rig||w.ctx.cutscene){this.blend.reset();return}
  if(!(dt>0)){ // no time has passed: the ordinary rig has just moved the lens, so put this camera's picture back
   if(this.shot&&(p.gravityFrame||this.blend.blending)&&w.ctx.time===this.seen){c.position.copy(this.shot.p);c.quaternion.copy(this.shot.q);c.updateMatrixWorld(true)}
   return;
  }
  this.shot=null;
  const turn=turnOf(rig.settings?.gravityTurn),fresh=this.arrived;
  if(this.arrived||w.ctx.time-(this.seen??-9)>.3){ // a spawn, or back from another lens: start clean
   this.arrived=false;this.blend.reset();this.boom=null;this.lift=this.rise=0;this.visual.copy(p.gravityFrame?.q||id);this.turnSpeed=0;
  }
  this.seen=w.ctx.time;
  const target=p.gravityFrame?.q||id,lane=this.lane();
  if(lane?.hold&&w.ctx.kits.view.kind==='side'){ // on a 2D path the view has placed the lens: it only rolls with him
   const roll=lane.rollStep(dt,turn,fresh);lane.visual(this.visual);this.turnSpeed=0;this.boom=null;
   if(roll){c.quaternion.multiply(lens.setFromAxisAngle(zAxis,-roll));c.updateMatrixWorld(true)}
   this.blend.apply(c,middle(p,target),'rig',dt,turn);
   this.shot={p:c.position.clone(),q:c.quaternion.clone()};return;
  }
  const view=w.ctx.kits?.view,top=view?.kind==='top'||rig.activeMode==='topdown'||rig.level?.style==='topdown';
  if(!p.gravityFrame&&this.visual.angleTo(id)<.0005){
   this.visual.identity();
   if(!p._gravityField||!top){this.boom=null;this.lift=this.rise=0;this.blend.apply(c,middle(p),'rig',dt,turn);return}
  }
  const authored=view?.kind==='side'||view?.kind==='room'||view?.kind==='top';
  let dir=authored?view.pos.clone().sub(view.look):null;
  const pitch=top?1.43:Math.max(-.3,Math.min(1.45,rig.pitch||.38)),yaw=rig.yaw||0;
  const focus=up.clone().applyQuaternion(target).multiplyScalar((p.height||1.6)*.55).add(p.pos);
  const read=!authored&&rig.readView;
  if(read)focus.addScaledVector(read.shift.clone().applyQuaternion(target),read.k);
  // The body is already at the checked lane. A rejoining shot tracks the
  // rendered group through the blend, just like the upright view camera.
  if(p._laneOffset)focus.add(p._laneOffset);
  let distance=dir?.length()||(top?15:Math.max(5,Math.min(15,rig.M?.dist||8)));
  if(!dir||dir.lengthSq()<.01){
   const az=yaw+(read?read.turn*read.k:0)+(rig.kartBehind?Math.PI:0),el=pitch+(read?read.tilt*read.k:0);
   const from=a=>new V(-Math.sin(az)*Math.cos(a),Math.sin(a),-Math.cos(az)*Math.cos(a));
   // A wall close behind him: look over his head rather than out of it. Judged by the ground he is on, once the view has come round to it
   if(this.visual.angleTo(target)<.6){
    let best=0;this.rise=0;
    for(const a of [0,.35,.7,1.05])if(el+a<1.5){
     const hit=w.col.raycast(focus,from(el+a).applyQuaternion(target),distance),room=hit?reachOf(hit,distance)-.22:distance;
     if(room>best+.3){best=room;this.rise=a}
     if(room>=Math.min(distance,4))break;
    }
   }
   this.lift+=((this.rise||0)-this.lift)*(1-Math.exp(-dt*5));
   dir=from(el+this.lift);
  }
  // On the ground of a planet the view may trail only a little: a kart takes an edge far faster than the turn speed, and a
  // camera left behind looks out from inside the planet. A flip of gravity (a jump of the target) still turns gently.
  // (At few pictures a second, a kart at full speed turns a long way over a rim from one picture to the next: still no flip.)
  const ground=p.mounted?p.mounted.kb?.body||p.mounted.body:p,loose=p.mounted?.kb?rideTrail:trail;
  const was=this.aim?.angleTo(target)<Math.max(.5,Math.min(1.6,(p.mounted?.kb?24:0)*dt))&&ground?.grounded&&!this.along?this.visual.angleTo(this.aim):Infinity;
  (this.aim??=new Q()).copy(target);
  this.turnSpeed=turnView(this.visual,target,this.turnSpeed,dt,turn);
  const behind=this.visual.angleTo(target)-Math.max(loose,was);
  if(behind>0)this.visual.rotateTowards(target,behind);
  dir.normalize().applyQuaternion(this.visual);
  const hit=w.col.raycast(focus,dir,distance);
  if(hit)distance=Math.max(.5,Math.min(distance,reachOf(hit,distance)-.22));
  // Something comes between: close in on him quickly, but never in one jump. While the view turns, the ground just left can cut
  // across for a moment, so take it more slowly then.
  if(this.boom!=null){
   // A kart (the new driving) that drops off the edge of what held it up has that edge between it and the lens for a tenth of a
   // second, while the view has hardly begun to turn: stay where it is, unless it lasts
   const cut=distance<this.boom-.05&&p.mounted?.kb?.drive&&this.visual.angleTo(target)>.6;
   this.cutFor=cut?(this.cutFor||0)+dt:0;if(cut&&this.cutFor<.25)distance=this.boom;
   const gap=distance-this.boom,slow=this.turnSpeed>.8||this.blend.blending;
   this.boom=distance=gap<0&&!slow?Math.max(distance,this.boom-40*dt):this.boom+gap*(1-Math.exp(-dt*(gap<0?6:4)));
  }
  else this.boom=distance;
  c.position.copy(focus).addScaledVector(dir,distance);
  c.up.copy(up).applyQuaternion(this.visual);c.lookAt(focus);c.up.copy(up);c.updateMatrixWorld(true);
  this.blend.apply(c,middle(p,target),'gravity',dt,turn);
  this.shot={p:c.position.clone(),q:c.quaternion.clone()};
 }
}
const lens=new Q(),zAxis=new V(0,0,1);
const trail=.3,rideTrail=.75; // rad: on foot, and in a kart, which goes over a rim in a fifth of a second
const reachOf=(hit,most)=>hit.dist??hit.distance??hit.t??most;
const wtime=g=>g.w.ctx.time;
