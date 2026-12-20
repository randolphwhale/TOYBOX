// Home owns the heal, save and furniture. This short pose borrows the
// visible follower and its rig. It never spawns an actor or changes a record.
import {Quaternion,Vector3} from 'three';
import {animatePet} from './petModel.js';

const up=new Vector3(0,1,0);
export function bedRest(ctx,B){
  let rest=null;
  const target=new Vector3(),normal=new Vector3(),scale=new Vector3();
  const rotation=new Quaternion(),inv=new Quaternion();
  function cancel(){
    if(rest?.model){
      const m=rest.model;
      delete m.userData.resting;
      m.scale.setScalar(1);
      animatePet(m,0,0);
    }
    rest=null;
  }
  function begin(pet,bed,point){
    if(!pet || B.walker()!==pet || B.activePalFor(pet) || !bed?.object3D ||
      !ctx.player || ctx.player.dead || ctx.player.mounted || B.active || ctx.cutscene)return false;
    const {x=0,y=.32,z=0}=point||{};
    if(![x,y,z].every(Number.isFinite))return false;
    cancel();
    rest={pet,bed,pillow:bed.object3D.getObjectByName('animPillow'),anchor:new Vector3(x,y,z),
      started:ctx.player.pos.clone(),t:0,model:null};
    return true;
  }
  function step(p,m,pet,dt){
    const r=rest;
    if(!r)return false;
    const {bed}=r,obj=bed.object3D;
    if(pet!==r.pet || bed.alive===false || bed.inactive || !obj?.visible || !obj.parent ||
      p.pos.distanceToSquared(r.started)>1.44 || r.t>=5.5){cancel();return false}
    if(!r.model) {
      r.model=m;r.from=(m.visible && m.position.distanceToSquared(p.pos)<16 ? m.position : p.pos).clone();
      r.turn=m.quaternion.clone();
    }
    target.copy(r.anchor);
    if(r.pillow)target.y+=r.pillow.position.y;
    // A bed can be turned, scaled, on a lift, or nested in a room.
    obj.localToWorld(target);m.parent.worldToLocal(target);
    if(target.distanceToSquared(p.pos)>16){cancel();return false}
    obj.getWorldQuaternion(rotation).premultiply(m.parent.getWorldQuaternion(inv).invert());
    normal.copy(up).applyQuaternion(rotation);
    obj.getWorldScale(scale);
    if(!ctx.paused)r.t+=dt;
    const f=Math.min(1,r.t/.4),land=f*f*(3-2*f);
    const P=m.userData.pet;
    const fit=Math.min(1,.423*scale.x/P.radius,.303*scale.z/P.depth,.8/P.height);
    m.visible=true;m.userData.resting=pet.uid;
    m.position.lerpVectors(r.from,target,land).addScaledVector(normal,.55*Math.sin(Math.PI*f));
    m.quaternion.slerpQuaternions(r.turn,rotation,land);
    m.scale.setScalar(1+(fit-1)*land);
    animatePet(m,r.t,ctx.paused?0:dt,f<1?'happy':'curl');
    return true;
  }
  return {begin,cancel,step,get active(){return !!rest}};
}
