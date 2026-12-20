// An optional rear carrier. Keep the pet in the kart's visual frame so
// it follows drift, banking and loops without becoming part of its physics.
import {Box3,Group,Matrix4,Vector3} from 'three';
import {animatePet,disposePet} from './petModel.js';

const up=new Vector3(0,1,0);
export function supportsPassenger(kart){
  const id=kart?.part?.type;
  return !!(kart?.vis && kart.alive!==false && !kart.dead && !kart.inactive &&
    (id==='kart_racer' || id==='kart' || kart.isClassVehicle && kart.rec?.class==='kart'));
}

// Fit the shelf once from the visible rear bodywork. Fixed height would
// bury the pet in a spoiler, a tall roof or a different set of wheels.
function socket(kart){
  const frame=kart.vis;
  frame.updateWorldMatrix(true,true);
  const inverse=new Matrix4().copy(frame.matrixWorld).invert();
  const local=new Matrix4(),box=new Box3(),candidate=new Vector3();
  const slim=kart.kb?.traits?.bike;
  const pos=new Vector3(slim?-.56:-.75,.5,slim?-.88:-.97);
  const anchor=new Vector3(),refs=kart.refs||{};
  const skip=new Set([refs.kite,refs.pads,refs.prop,kart.pilot]);
  let best=Infinity,height=kart.part.props?.wheels==='monsters'?1.02:.78;
  function measure(obj){
    if(!obj.visible || skip.has(obj))return;
    if(obj.isMesh && obj.geometry){
      const g=obj.geometry;
      if(!g.boundingBox)g.computeBoundingBox();
      local.multiplyMatrices(inverse,obj.matrixWorld);
      box.copy(g.boundingBox).applyMatrix4(local);
      if(!box.isEmpty()){
        box.clampPoint(pos,candidate);
        const d=candidate.distanceToSquared(pos);
        if(d<best){best=d;anchor.copy(candidate)}
        if(Math.abs(pos.x-candidate.x)<.32 && Math.abs(pos.z-candidate.z)<.31)
          height=Math.max(height,box.max.y);
      }
    }
    for(const child of obj.children)measure(child);
  }
  // Wheels turn independently. Allow room above them, mount to the
  // chassis itself and keep the socket stable at every wheel angle.
  measure(refs.body||frame);
  if(!Number.isFinite(best))return null;
  pos.y=height+.045;
  return {pos,anchor:anchor.sub(pos)};
}

function basket(kit,m,kart){
  const seat=socket(kart);
  if(!seat)return null;
  const holder=new Group(),P=m.userData.pet;
  holder.name='battle-pet-carrier';holder.position.copy(seat.pos);
  const paint=P.colors.accent,navy=0x212d53,cream=0xffebc6;
  const add=(part,x,y,z)=>{part.position.set(x,y,z);holder.add(part);return part};
  const strut=new Vector3().sub(seat.anchor);
  const stem=add(kit.cyl(.047,.055,strut.length(),navy,8),...seat.anchor.toArray());
  stem.quaternion.setFromUnitVectors(up,strut.normalize());
  add(kit.roundedBox(.635,.075,.57,.034,navy),0,-.035,0);
  add(kit.roundedBox(.595,.071,.54,.034,cream),0,.021,0);
  add(kit.roundedBox(.624,.19,.078,.035,paint),0,.018,.25);
  for(const s of [-1,1]){
    add(kit.roundedBox(.065,.15,.57,.032,paint),.278*s,.017,0);
    add(kit.roundedBox(.066,.112,.039,.018,navy),.211*s,-.031,-.275);
  }
  add(kit.roundedBox(.57,.078,.05,.024,paint),0,.012,-.27);
  add(kit.star(.058,.022,0xffc446),0,-.028,-.31);
  kart.vis.add(holder);
  holder.add(m);m.visible=true;
  m.scale.setScalar(Math.min(1,.23/P.radius,.215/P.depth,.57/P.height));
  m.position.set(0,.092,0);
  return holder;
}

export function kartPassenger(ctx){
  let seat=null,model=null,vehicle=null,t=0;
  function release(){
    if(!vehicle)return;
    if(model){
      delete model.userData.passenger;
      model.scale.setScalar(1);model.rotation.set(0,0,0);
      model.visible=false;
      (ctx.scene||ctx.root).add(model);
      animatePet(model,0,0);
    }
    disposePet(seat);
    model=vehicle=seat=null;t=0;
  }
  function ride(m,kart,dt){
    if(vehicle!==kart || model!==m){
      release();
      seat=basket(ctx.kit,m,kart);
      vehicle=kart;model=m;
      if(!seat)m.visible=false;
    }
    if(!seat)return;
    const speed=Math.min(1,Math.abs(kart.speed||kart.spd||0)/20);
    const steer=kart.kb?.steerVis || kart.steer || 0;
    t+=dt;
    const P=m.userData.pet;
    m.userData.passenger=true;
    m.rotation.set(0,Math.PI-.12+.11*Math.sin(1.8*t),-.1*steer*speed);
    m.position.y=.092+.012*speed*Math.sin(13*t);
    animatePet(m,t,dt,kart.boosting?'happy':'idle');
    const r=P.rig;
    if(!r.serpent)for(let i=0;i<r.legs.length;i++)r.legs[i].rotation.x=i<2?-.67:.52;
    for(const a of r.arms)a.rotation.x=-.48-.16*speed;
    if(r.tail)r.tail.rotation.y=.69+.16*Math.sin(t*4);
  }
  return {ride,release,get active(){return !!vehicle}};
}
