// Room rides use the existing seat hold and its emergency exits. A moving
// saddle follows the actual model below a fitted, scaled entity root.
import {Vector3} from 'three';
import {clearSeat} from './comfort.js';

const refrain=[0,4,7,12,9,7,4,2,0,2,5,9,7,4,0,null];
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const suffix={base_slide:'Slide down',base_rocking_horse:'Rock back and forth',bigtop_carousel:'Ride the carousel'};
export function ridePrompt(c,seated){
  if(!suffix[c.f.id])return null;
  return seated?'Hop off':suffix[c.f.id];
}
export function roomRide(c,H){
  const id=c.f.id;
  if(!suffix[id])return null;
  const ent=c.ent,slide=id==='base_slide',round=id==='bigtop_carousel';
  const saddle=slide?null:ent.object3D.getObjectByName('animSaddle');
  if(!slide&&!saddle)return null;
  const {ctx}=H;
  const scale=ent.scale.y;
  const time=clamp(+ent.part.props?.rideTime||6.4,2,24);
  const angle=Math.atan2(1.248,1.421);
  const path=Math.hypot(1.248,1.421)*scale;
  const acceleration=9.81*(Math.sin(angle)-.12*Math.cos(angle));
  const travel=Math.sqrt(2*path/acceleration);
  const co=Math.cos(ent.yaw),si=Math.sin(ent.yaw);
  const move=(p,y,z)=>p.copy(ent.pos).addScaledVector(axis,z*ent.scale.z).setY(ent.pos.y+y*scale);
  const axis=new Vector3(si,0,co),at=new Vector3();
  let step=-1,voice=null;
  function ring(t){
    const beat=Math.floor(t/.20);
    if(!round||beat===step)return;
    step=beat;
    const n=refrain[step%refrain.length];if(n==null)return;
    voice?.();voice=ctx.music?.note?.(n,{voice:'epiano',velocity:.37,length:.36});
    if(!voice)H.sfx('ui',{pitch:2**(n/12),volume:.17,pos:ent.pos});
  }
  function slideEnd(p){
    move(at,0,1.25+(p.radius+.15)/ent.scale.z);
    const floor=ctx.world.groundAt(at.x,at.z,at.y+.18,.62);
    if(!floor||floor.normal?.y<.75||floor.collider?.flags?.hazard)return null;
    at.y=floor.y+.014;
    if(!clearSeat(ctx,p,at))return null;
    return at;
  }
  return {
    kind:slide?'slide':round?'carousel':'rocking',
    time:slide?.39+travel:time,
    allow(p){
      if(round&&p.height*.79>1.34*scale){H.toast('This carousel needs more space under its canopy');return false;}
      if(slide){
        if(!slideEnd(p)){H.toast('Clear a landing in front of the slide');return false;}
        const steps=Math.min(128,Math.ceil(path/Math.max(.1,p.radius*.55)));
        for(let i=0;i<=steps;i++){
          const v=this.sample(.23+travel*Math.sqrt(i/steps),at);
          if(!clearSeat(ctx,p,v,ent)){
            H.toast('Clear the way down the slide');return false;
          }
        }
      }
      return true;
    },
    sample(t,out=new Vector3()){
      if(!slide)return saddle.getWorldPosition(out);
      const elapsed=clamp(t-.23,0,travel);
      const u=.5*acceleration*elapsed*elapsed/path;
      return move(out,1.34-1.248*u,-.587+1.421*u);
    },
    yaw(){return ent.yaw+(round?saddle.parent.rotation.y:0);},
    pitch(){return slide?-.21:round?0:saddle.parent.rotation.x;},
    start(){
      c.rideStart=c.t;c.spin=this.time;
      H.toast(slide?'Jump to hop off':'Move or jump to hop off');
      H.sfx('pickup',{pitch:1.22,volume:.37});ring(0);
    },
    tick(s,p){
      if(s.t>=this.time){
        if(slide){
          const result=slideEnd(p);if(!result)return false;
          s.exit=result.clone();s.startYaw=ent.yaw;
        }
        s.finished=true;return false;
      }
      const point=this.sample(s.t,at);
      if(!clearSeat(ctx,p,point,ent))return false;
      p.pos.copy(point);s.point.copy(point);p.yaw=this.yaw();
      ring(s.t);return true;
    },
    stop(finished){
      c.spin=0;c.rideStart=null;voice?.();voice=null;
      if(!finished||!ent.alive||ent.inactive||H.disposed)return;
      if(ent.part.props?.rideDone)ctx.signals?.pulse?.(ent.part.props.rideDone);
      H.emit('homeRide',{id});H.sfx('star',{volume:.25,pitch:1.24});
    }
  };
}
