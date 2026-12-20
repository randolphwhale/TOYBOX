// A visual follower leaves switches, pickups and damage to gameplay actors.
// Grounded samples stay relative to their own support. The player can step
// from a lift to a second one without dragging the entire trail onto it.
import {Vector3,Quaternion} from 'three';
const up=new Vector3(0,1,0), identity=new Quaternion();
const offsets=[[.95,-1.15],[-.95,-1.15],[0,-1.36],[1.2,0],[-1.2,0],[0,1.32]];
const point=()=>({pos:new Vector3(),basis:new Quaternion(),owner:null});
export function makeTrail(ctx) {
  const trail=Array.from({length:24},point), targetSample=point();
  const previous=new Vector3(), priorPose=new Quaternion(), deltaPose=new Quaternion();
  let previousSupport=null;
  const target=new Vector3(), offset=new Vector3(), facing=new Vector3(), pos=new Vector3();
  const frame=new Quaternion(), turn=new Quaternion(), tmp=new Quaternion(), tilt=new Quaternion();
  let head=0,samples=0,started=false,retry=0;
  function reset() {
    head=samples=retry=0;started=false;
    for(const p of trail)p.owner=null;
    targetSample.owner=previousSupport=null;
  }
  // Same material pose as the collider, using scratch quaternions for a
  // potentially moving sample every few centimetres.
  function rotation(owner) {
    tmp.setFromAxisAngle(up,owner.yaw||0);
    if(owner._colTilt)tmp.multiply(tilt.fromArray(owner._colTilt).normalize());
    return tmp;
  }
  function record(sample,where,q,support) {
    sample.pos.copy(where);
    sample.basis.copy(q);
    const c=support?.original||support, owner=c?.owner;
    sample.owner=owner?.pos && !owner._static && !c.flags?.noCarry ? owner : null;
    if(sample.owner) {
      const inv=rotation(owner).invert();
      sample.pos.sub(owner.pos).applyQuaternion(inv);
      sample.basis.premultiply(inv);
    }
  }
  function locate(sample) {
    const o=sample.owner;
    if(o && (o.alive===false || o.inactive))return false;
    pos.copy(sample.pos);frame.copy(sample.basis);
    if(o) {
      const q=rotation(o);
      pos.applyQuaternion(q).add(o.pos);
      frame.premultiply(q);
    }
    return true;
  }
  function arrival(p,q) {
    const gravity=p.gravityFrame && ctx.worldRef?.gravity;
    for (const [x,z] of offsets) {
      offset.set(x,.7,z).applyAxisAngle(up,p.yaw||0).applyQuaternion(q).add(p.pos);
      const ground=gravity
        ? gravity.groundAt(p.gravityFrame,offset,1.65)
        : ctx.world?.groundAt?.(offset.x,offset.z,offset.y,1.65);
      if(!Number.isFinite(ground?.y))continue;
      offset.applyQuaternion(tmp.copy(q).invert());
      offset.y=ground.y;
      offset.applyQuaternion(q);
      if(gravity ? gravity.standBlocker(p.gravityFrame,offset,.3,.8)
         : ctx.world?.canStand?.(offset,.3,.8)===false) continue;
      record(targetSample,offset,q,ground.collider);
      return true;
    }
    return false;
  }
  function follow(p,m,dt) {
    const q=p.gravityFrame?.q||identity;
    const grounded=p.grounded ?? p.body?.grounded ?? true;
    const floor=grounded && (p.body?.groundCollider||p.groundCollider);
    const last=trail[head];
    if(samples && (!locate(last) || pos.distanceToSquared(p.pos)>4))reset();
    // A jump never records a standing point over the gap. A companion
    // already on safe ground waits there until a landing or a long warp.
    if(!grounded && !started) {m.visible=false;return false}
    if(grounded && (!samples || pos.distanceToSquared(p.pos)>=.01 || frame.angleTo(q)>.1)) {
      if(samples) head=(head+1)%trail.length;
      record(trail[head],p.pos,q,floor);
      samples=Math.min(trail.length,samples+1);
    }
    // Keep the first older point one stride away. A reversal or a tiny
    // platform may leave no such point. Try a supported arrival alongside
    // the player, then wait offscreen until there is somewhere safe to stand.
    let found=false;
    for(let i=1;i<samples;i++){
      const sample=trail[(head+trail.length-i)%trail.length];
      if(!locate(sample))continue;
      const d=pos.distanceToSquared(p.pos);
      if(d>=1.65 && d<7){
        targetSample.pos.copy(sample.pos);targetSample.basis.copy(sample.basis);targetSample.owner=sample.owner;
        found=true;break;
      }
    }
    retry-=dt;
    if(!found && (!started || !locate(targetSample) || pos.distanceToSquared(p.pos)<.56 || pos.distanceToSquared(p.pos)>7)) {
      if(retry>0 || !grounded || !arrival(p,q)) {
        m.visible=started=false;
        if(retry<=0)retry=.2;
        return false;
      }
      started=false;
    }
    locate(targetSample);
    // Transfer only the support's displacement before smoothing the walk.
    // Otherwise even a resting pet trails a rising platform into its slab.
    const support=targetSample.owner;
    if(support){
      const pose=rotation(support);
      if(started && previousSupport===support) {
        deltaPose.copy(priorPose).invert().premultiply(pose);
        m.position.sub(previous).applyQuaternion(deltaPose).add(support.pos);
        m.quaternion.premultiply(deltaPose);
      }
      previous.copy(support.pos);priorPose.copy(pose);
    }
    previousSupport=support;
    target.copy(pos);
    const moving=started && m.position.distanceToSquared(target)>.0025;
    facing.copy(moving?target:p.pos).sub(started?m.position:target).applyQuaternion(tmp.copy(frame).invert());
    turn.setFromAxisAngle(up,Math.atan2(facing.x,facing.z)).premultiply(frame);
    const rig=m.userData?.pet?.rig;
    if(rig?.wings?.length) {
      facing.copy(target).sub(m.position).normalize().applyQuaternion(tmp.copy(m.quaternion).invert());
      const bank=moving ? -.34*facing.x : 0;
      rig.bob.rotation.z+=(bank-rig.bob.rotation.z)*(started?1-Math.exp(-8*dt):1);
    }
    m.position.lerp(target,started?1-Math.exp(-14*dt):1);
    m.quaternion.slerp(turn,started?1-Math.exp(-16*dt):1);
    if(!started)ctx.particles?.burst?.('poof',m.position.clone(),{count:5,size:.5});
    started=m.visible=true;
    return moving;
  }
  // Measure the player's own strides in the previous support's frame,
  // independently of the companion model, camera or visibility. Carry on
  // a ferry, falling and teleporting must never count as walked metres.
  const step=point();
  let lastPet=null, stride=0,ready=false;
  function walked(rec,p,move,dt) {
    if(lastPet!==rec){lastPet=rec;stride=0;ready=false}
    if(!rec || !p?.grounded || !move || Math.hypot(move.x,move.z)<.08){
      ready=false;return 0;
    }
    if(ready && locate(step)){
      const distance=pos.distanceTo(p.pos);
      if(distance<Math.min(1.2,.1+26*dt))stride+=distance;
    }
    record(step,p.pos,p.gravityFrame?.q||identity,p.body?.groundCollider||p.groundCollider);
    ready=true;
    const metres=Math.floor(stride);stride-=metres;return metres;
  }
  return {reset,follow,walked};
}
