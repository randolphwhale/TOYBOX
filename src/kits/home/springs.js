// All legacy pieces remain usable by hand. Automatic pads are explicit,
// keyed to a new entry or a true airborne-to-ground contact. Walking in
// place and standing beneath a low ceiling cannot repeatedly fire a pad.
import {decorBusy} from './roomState.js';
import {padHeight,padRadius} from '../../parts/homePlay.js';

const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));

function localFoot(c,ent,p){
  const x=p.pos.x-ent.pos.x,z=p.pos.z-ent.pos.z,cs=Math.cos(ent.yaw),sn=Math.sin(ent.yaw);
  c.x=(x*cs-z*sn)/ent.scale.x;
  c.y=(p.pos.y-ent.pos.y)/ent.scale.y;
  c.z=(x*sn+z*cs)/ent.scale.z;
}
function contains(f,q){
  const radius=padRadius(f);
  if(radius)return q.x*q.x+q.z*q.z<=radius*radius;
  if(f.id==='base_swing_set')return Math.abs(Math.abs(q.x)-.54)<.342&&Math.abs(q.z)<.283;
  if(f.id==='canopy_vineswing')return Math.abs(q.x)<.447&&Math.abs(q.z)<.275;
  if(f.id==='gloom_bat_rug')return (q.x/.966)**2+(q.z/.537)**2<=1;
  return Math.abs(q.x)<f.size[0]*.481&&Math.abs(q.z)<f.size[2]*.486;
}
export function springPad(H,c,ent){
  const {ctx}=H,f=c.f,p=ent.part.props||{},point=ent.pos.clone();
  const step=p.springMode==='on step',land=p.springMode==='on landing';
  const q={x:0,y:0,z:0};
  const top=padHeight(f,p);
  let inside=false,air=false,used=-1;
  function use(){
    const hero=ctx.player;
    if(!hero||hero.dead||hero.mounted||hero._holds?.size||used===c.t)return;
    const vy=clamp(+p.springPower||(f.id==='bunk9_gravpad'?24:18),3,32);
    localFoot(q,ent,hero);
    c.left=q.x<0;
    used=c.t;c.pulse=.38;c.launchAt=c.t;
    if(hero.bounce)hero.bounce(vy);
    else if(hero.vel)hero.vel.y=vy;
    H.sfx('spring');
    point.copy(ent.pos);point.y+=top*ent.scale.y;
    H.fx('star',point,{count:6});
    H.emit('homeBounce',{id:f.id,vy});
    if(p.springOutput)ctx.signals?.pulse?.(p.springOutput);
  }
  function tick(){
    if(!step&&!land)return;
    const hero=ctx.player;
    if(!hero||ent.inactive||hero.gravityFrame||decorBusy(ctx)||H.busy()){air=false;return;}
    localFoot(q,ent,hero);
    if(!hero.grounded){
      // A fast lateral jump can cross the rim on its last airborne tick.
      // Arm while descending and test the footprint at contact itself.
      if(!contains(f,q))inside=false;
      if(hero.vel.y<0&&q.y>top+.12)air=true;
      return;
    }
    if(!contains(f,q)){inside=false;air=false;return;}
    // Step accepts an approach from floor level. A landing uses the active
    // supporting plane, including an explicit Full box or Top only override.
    const high=q.y<=top+.13;
    const on=high&&q.y>=-.09;
    const hit=step?on&&!inside:air&&on&&q.y>=top-.12;
    inside=on;air=false;
    if(hit&&used<c.t-.18)use();
  }
  return {tick,use};
}

export function modelTown(H,c,ent){
  const {ctx}=H,props=ent.part.props||{},q={x:0,y:0,z:0};
  let air=false,used=-1;
  const hit=(manual=false)=>{
    if(used>c.t-.28||ent.inactive)return;
    const p=ctx.player;
    if(!p||p.dead||p.mounted||p._holds?.size)return;
    localFoot(q,ent,p);
    const x=clamp(q.x,-.64,.64),z=clamp(q.z,-.39,.39);
    used=c.t;
    c.wave={at:used,x,z};
    H.sfx('stomp',{volume:.5,pitch:1.19});
    H.fx('star',ent.pos.clone().setY(ent.pos.y+.95*ent.scale.y),{count:5});
    H.emit('homeStomp',{id:c.f.id,manual,x,z});
    if(props.targetSignal)ctx.signals?.pulse?.(props.targetSignal);
  };
  const top=props.solidity==='full box'||props.solidity==='top only'?1.1:props.solidity==='pass through'?0:.824;
  return {
    label:()=> 'Stomp the model city',
    use:()=>hit(true),
    tick(){
      const p=ctx.player;
      if(!p||ent.inactive||p.gravityFrame||decorBusy(ctx)||H.busy()){air=false;return;}
      if(!p.grounded){
        if(p.vel.y<0&&p.pos.y>ent.pos.y+ent.scale.y*top+.12)air=true;
        return;
      }
      if(!air)return;
      air=false;
      localFoot(q,ent,p);
      if(Math.abs(q.y-top)<.055&&Math.abs(q.x)<.795&&Math.abs(q.z)<.55)hit();
    }
  };
}
