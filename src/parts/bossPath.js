// A boss plans attacks in its current upright frame. Resolve surface sites in
// that frame too, so the same stations drive the tell, the hit and the pose.
import {Vector3,BufferGeometry,Float32BufferAttribute,Mesh,MeshBasicMaterial,Color,DoubleSide} from 'three';
import {beamPath,markOnPlanet} from '../play/orbits.js';
import {startPulse,drawPulse,pulseMesh} from '../play/pulseMesh.js';
import {shaftContact} from './clockworkContacts.js';
import {arenaMark,updateMark} from '../play/materialMark.js';

const up=new Vector3(0,1,0);

// Pillars and tall heads can use most of a shallow field. Keep an
// automatic rebound inside it, leaving Player.bounce's held boost intact.
export function orbitRebound(p,speed){
  const frame=p?.gravityFrame,orbit=frame?.orbit;
  if(!orbit)return speed;
  // Speeds above 13 use a multiplicative spring boost instead of the
  // standard held stomp. Preserve that choice before limiting an auto-hop.
  if(speed>13&&(p._lastInput?.jump?.held||p.bufferT>0))return speed;
  const props=orbit.field.part.props||{},wrapped=!!orbit.field._surface;
  const reach=wrapped ? props.wrapReach??8 : props.reach??10;
  const margin=Math.max(0,reach-orbit.d-.65);
  const pull=wrapped ? props.wrapPull??1 : props.strength??1;
  const taper=wrapped ? .55 : props.falloff??.55;
  // Use the weaker pull at the edge and the lateral speed in the player's
  // tangent plane, including callbacks made by a different upright frame.
  const gravity=(p._t?.gravityUp??38)*pull*(1-taper)/(frame.strength||1);
  const axis=up.clone().applyQuaternion(frame.q);
  const active=p.ctx?.worldRef?.gravity?.inFrame;
  if(active)axis.applyQuaternion(active.inv);
  const lateral=Math.max(0,p.vel.lengthSq()-p.vel.dot(axis)**2)/Math.max(1,orbit.r);
  const decel=Math.max(gravity*.55,gravity-lateral);
  return Math.min(speed,Math.max(4,Math.sqrt(2*margin*decel)));
}

// Capture once in the support's coordinates. Boss and player may both
// change gravity frames between the warning, impact and landing.
export function arenaPoint(owner,m,h=0){
  updateMark(m);
  const point=new Vector3(0,h,0).applyQuaternion(m.rotation).add(m.pos);
  return owner.gravityFrame?point.applyQuaternion(owner.gravityFrame.inv):point;
}
export function floorMark(owner,point){
  if(!owner.gravityFrame?.orbit){
    const floor=owner.ctx.world?.groundAt?.(point.x,point.z,point.y+1,12);
    if(floor)point.y=floor.y;
  }
  return arenaMark(owner,point);
}

// Only cancel shots still controlled by this boss. A reflected shot belongs
// to the player now. Snapshot because despawn may prune the world immediately.
// A team may have retired throwers whose projectiles are still flying.
// A WeakSet identifies those throwers without retaining removed actors.
export function clearBossShots(owner,team){
  const {ctx}=owner;
  if(ctx.worldRef?._disposed||ctx.world?._disposed)return;
  // The boss can be disabled by a reaction in the same substep
  // that fired a shot, before World publishes its spawn queue.
  for(const shot of [...(ctx.worldRef?.entities||[]),...(ctx.worldRef?._spawnQ||[])]){
    if(shot.isProjectile&&shot.alive!==false&&(shot.owner===owner||team?.has(shot.owner))&&!shot.fromPlayer)ctx.despawn?.(shot);
  }
}

export function surfaceSite(owner,at,height=0) {
  const f=owner.gravityFrame;
  if (!f?.orbit) return at.clone().addScaledVector(up,height);
  const hit=markOnPlanet(f,at);
  return hit.pos.addScaledVector(hit.axis,height).applyQuaternion(f.inv);
}
// Circular ground attacks use distance along the floor. A wrapped
// collider's probe radius belongs to the contact patch, not the whole
// planet. Derive the arc from the two feet and their normals instead.
// Exact on spheres and cylindrical sides (with an axial component),
// approximate across a change of curvature.
export function floorDistance(owner,at){
  const f=owner.gravityFrame;
  if(!f?.orbit)return Math.hypot(at.x-owner.pos.x,at.z-owner.pos.z);
  const a=markOnPlanet(f,owner.pos),b=markOnPlanet(f,at),delta=b.pos.sub(a.pos);
  const angle=a.axis.angleTo(b.axis);
  if(angle<1e-4)return delta.length();
  const across=a.axis.cross(b.axis);
  const axial=across.lengthSq()>1e-9?delta.dot(across.normalize()):0;
  const chord=Math.sqrt(Math.max(0,delta.lengthSq()-axial*axial));
  return Math.hypot(axial,chord*angle/(2*Math.sin(angle*.5)));
}
export function surfaceHeight(owner,at=owner.pos) {
  if (!owner.gravityFrame?.orbit) return 0;
  const f=owner.gravityFrame,hit=markOnPlanet(f,at);
  return at.clone().applyQuaternion(f.q).sub(hit.pos).dot(hit.axis);
}
// Sphere frames already preserve home altitude. On fitted fields a
// distant home lies below the current tangent. Measure both clearances
// against the material directly under their respective points.
export function homeLevel(owner) {
  return owner.gravityFrame?.orbit?.field._surface
    ? owner.pos.y + surfaceHeight(owner,owner.home) - surfaceHeight(owner)
    : owner.home.y;
}
export function surfaceLine(owner,yaw,reach,height=0) {
  const f=owner.gravityFrame;
  if (f?.orbit) {
    const path=beamPath(owner,yaw,height,reach);
    // Fitted fields project after the first step, canonical spheres on
    // every step. The first point must always start on the chosen layer.
    if (f.orbit.field._surface) path[0]=surfaceSite(owner,owner.pos,height);
    return path;
  }
  const start=owner.pos.clone().addScaledVector(up,height);
  const dir=new Vector3(Math.sin(yaw),0,Math.cos(yaw));
  return Array.from({length:21},(_,i)=>start.clone().addScaledVector(dir,reach*i/20));
}
export function hitsLine(owner,path,radius,player=owner.ctx.player) {
  for (let i=1;i<path.length;i++)
    if (shaftContact(owner.ctx,player,path[i-1],path[i],radius)) return true;
  return false;
}

// A broad band, two bright rails and repeating chevrons in one draw call.
// The chevrons remain legible with reduced colour vision. Own the disposable
// buffer and material with the actor, and leave authored materials untouched.
export function strikeGuide(owner,base=0xff432f,edge=0xffd456) {
  const index=[],c=[],fill=new Color(base),rim=new Color(edge),white=new Color(0xfff9cd);
  for (let i=0;i<21;i++) {
    for (const tint of [rim,rim,fill,fill,rim,rim]) c.push(tint.r,tint.g,tint.b);
    if (!i) continue;
    for (let j=0;j<6;j+=2) {
      const n=(i-1)*6+j;
      index.push(n,n+1,n+6,n+6,n+1,n+7);
    }
  }
  for (let i=0;i<5;i++) {
    const n=c.length/3;
    for (let j=0;j<6;j++) c.push(white.r,white.g,white.b);
    index.push(n,n+1,n+2,n+2,n+1,n+3,n+2,n+3,n+4,n+4,n+3,n+5);
  }
  const geo=new BufferGeometry(),attr=new Float32BufferAttribute(new Float32Array(c.length),3);
  geo.setIndex(index);
  geo.setAttribute('position',attr);
  geo.setAttribute('color',new Float32BufferAttribute(c,3));
  const m=new MeshBasicMaterial({vertexColors:true,side:DoubleSide,toneMapped:false,
    transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
  m.forceSinglePass=true;
  const mesh=owner.addFx(new Mesh(geo,m));
  mesh.userData.ownMat=true;
  mesh.name='strikeGuide';mesh.visible=false;mesh.renderOrder=2;
  const side=new Vector3(),tangent=new Vector3(),point=new Vector3();
  const offsets=[-1,-.91,-.91,.91,.91,1];
  function draw(path,yaw,width,opacity) {
    mesh.visible=path.length>1;
    if (!mesh.visible) return;
    side.set(Math.cos(yaw),0,-Math.sin(yaw));
    const frame=owner.gravityFrame;
    function vertex(index,pos,across) {
      point.copy(pos).addScaledVector(side,across*width);
      if (frame) point.applyQuaternion(frame.q);
      attr.setXYZ(index,point.x,point.y,point.z);
    }
    for (let i=0;i<path.length;i++) {
      const pos=path[i];
      if (i+1<path.length) {
        tangent.subVectors(path[i+1],pos);
        side.projectOnPlane(tangent).normalize();
      }
      for (let j=0;j<6;j++) vertex(i*6+j,pos,offsets[j]);
      const k=126+6*Math.floor(i/4);
      if (i%4===0 && i<20) { vertex(k,pos,-.52);vertex(k+4,pos,.52); }
      if (i%4===1) { vertex(k+1,pos,-.52);vertex(k+5,pos,.52);vertex(k+2,pos,0); }
      if (i%4===2) vertex(k+3,pos,0);
    }
    // A ray on a very small sphere stops at the antipode.
    if (path.length<21) for (let k=path.length*6;k<attr.count;k++) vertex(k,path.at(-1),0);
    geo.setDrawRange(0,18*(path.length-1)+(path.length===21?60:0));
    attr.needsUpdate=true;geo.computeBoundingSphere();m.opacity=opacity;
  }
  return {mesh,draw,hide(){mesh.visible=false}};
}

// The pulse renderer also makes static impact boundaries. Retain a mark in
// scene space until the predicted landing changes by a visible amount.
export function impactRing(owner,color=0xff5226) {
  const mesh=owner.addFx(pulseMesh(new MeshBasicMaterial({
    color,transparent:true,depthWrite:false,toneMapped:false
  }),true));
  mesh.name='impactRing';mesh.renderOrder=3;
  const site=new Vector3();
  let lastRadius,field,flat;
  function draw(at,radius,opacity=0.8,plane=null) {
    const f=owner.gravityFrame,world=at.clone();
    if (f) world.applyQuaternion(f.q);
    mesh.material.opacity=opacity;
    const samePlane=plane ? flat&&Math.abs(flat.dot(plane))>.999999 : !flat;
    if (mesh.visible && samePlane && field===f?.field && lastRadius===radius && world.distanceToSquared(site)<0.015) return;
    field=f?.field;lastRadius=radius;site.copy(world);flat=plane?.clone();
    // A deck above a planet has its own tangent and height. A wave
    // projected down to the terrain could be hidden below the hull.
    const wave=plane ? {at:world.applyQuaternion(plane.clone().invert()),basis:plane}
      : startPulse(owner,0,at);
    drawPulse(owner,wave,mesh,null,radius);
  }
  return {mesh,draw,site,hide(){mesh.visible=false}};
}

// A lightweight continuous tube on a surfaceLine. Attach to the unsquashed
// model root so squash and hurt reactions never displace the hazard.
export function sweepTube(material) {
  const geometry=new BufferGeometry(),index=[];
  for(let i=0;i<20;i++) for(let j=0;j<8;j++){
    const a=8*i+j,b=8*i+(j+1)%8;
    index.push(a,b,a+8,b,b+8,a+8);
  }
  geometry.setIndex(index);
  geometry.setAttribute('position',new Float32BufferAttribute(new Float32Array(21*8*3),3));
  const mesh=new Mesh(geometry,material);
  mesh.visible=false;mesh.renderOrder=2;mesh.name='sweepBeam';
  return mesh;
}
const along=new Vector3(),across=new Vector3(),above=new Vector3(),vertex=new Vector3();
export function drawSweep(owner,mesh,path,radius,yaw=owner.yaw) {
  mesh.visible=path.length>1;
  if (!mesh.visible) return;
  const g=mesh.geometry,attr=g.attributes.position;
  across.set(Math.cos(yaw),0,-Math.sin(yaw));
  for (let i=0;i<path.length;i++) {
    along.subVectors(path[Math.min(i+1,path.length-1)],path[Math.max(i-1,0)]).normalize();
    across.projectOnPlane(along).normalize();
    above.crossVectors(along,across);
    for (let j=0;j<8;j++) {
      const theta=j*Math.PI/4;
      vertex.subVectors(path[i],owner.pos)
        .addScaledVector(across,radius*Math.cos(theta)).addScaledVector(above,radius*Math.sin(theta))
        .applyAxisAngle(up,-owner.yaw).divide(owner.scale);
      attr.setXYZ(8*i+j,vertex.x,vertex.y,vertex.z);
    }
  }
  // Skip unused sections if the field is smaller than the attack.
  for (let i=path.length*8;i<attr.count;i++) attr.setXYZ(i,vertex.x,vertex.y,vertex.z);
  g.setDrawRange(0,48*(path.length-1));
  attr.needsUpdate=true;g.computeVertexNormals();g.computeBoundingSphere();
}

// Velocity for a timed arc to a marked point. A field can turn substantially
// between muzzle and landing. Integrate the surface normals along the chord.
// Earlier accelerations have longer to affect position, hence (1-u).
export function arcVelocity(owner,record,from,to,time){
  const {ctx,gravityFrame:f}=owner;
  const g=ctx.worldRef?.gravity;
  const pull=(f?.orbit ? g.shotGravity({rec:record,gravityFrame:f}) : record.gravity||0)*(ctx.gravityScale??1);
  const v=to.clone().sub(from).divideScalar(time);
  if (!pull) return v;
  if (!f?.orbit) return v.addScaledVector(up,.5*pull*time);
  const sample=new Vector3();
  for(let i=0;i<6;i++){
    const u=(i+.5)/6;
    sample.lerpVectors(from,to,u);
    const normal=markOnPlanet(f,sample).axis.applyQuaternion(f.inv);
    v.addScaledVector(normal,pull*time*(1-u)/6);
  }
  return v;
}

// Converge on a direction at the registered flight speed. Rotate the
// force along the path rather than flattening attacks into local XZ.
export function arcDirection(owner,rec,from,target,mul=1){
  const speed=rec.speed*mul;
  let time=Math.max(.05,target.distanceTo(from)/speed),v;
  for(let i=0;i<3;i++){
    v=arcVelocity(owner,rec,from,target,time);
    time*=v.length()/speed;
    if(!time||!Number.isFinite(time))return null;
  }
  return v.normalize();
}

// Gravity preserves the projectile centre across frame changes. Its collision
// ray starts there and the marked point is the expected ground contact.
export function lobVelocity(owner,rec,from,mark,time){
  const target=arenaPoint(owner,mark),v=arcVelocity(owner,rec,from,target,time);
  const {ctx,gravityFrame:f}=owner,g=ctx.worldRef?.gravity;
  if(!f?.orbit||!g?.sample)return v;
  // A high lob leaves the strongest part of a field. Resolve the remaining
  // miss against its sampled falloff. Use only for marked shots, once at
  // release. The guide stays fixed, even when the player moves afterwards.
  const scale=(ctx.gravityScale??1)/(g.inFrame===f?f.strength:1);
  const point=from.clone(),end=mark.pos,speed=v.clone(),normal=up.clone();
  const probe={pos:point,isProjectile:true,gravityFrame:f,rec};
  const h=time/8;
  for(let pass=0;pass<4;pass++){
    point.copy(from).applyQuaternion(f.q);speed.copy(v).applyQuaternion(f.q);
    probe.gravityFrame=f;
    for(let j=0;j<8;j++){
      point.addScaledVector(speed,h*.5);
      const sample=probe.gravityFrame=g.sample(probe);
      const force=sample.orbit?g.shotGravity(probe)*sample.orbit.strength:
        (rec.gravity||0)*(sample.field?.part?.props?.strength||1);
      normal.copy(up).applyQuaternion(sample.q);
      speed.addScaledVector(normal,-h*force*scale);
      point.addScaledVector(speed,h*.5);
    }
    point.sub(end);
    if(point.lengthSq()<.0004)break;
    v.addScaledVector(point.applyQuaternion(f.inv),-1/time);
  }
  return v;
}
