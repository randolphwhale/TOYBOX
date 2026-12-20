// An optional conversation between two kits. A walking pet can point at a
// real star crack. Only Home's shovel owns the find, inventory and reward.
import {makeIcons} from '../../../systems/stealth.js';

export function createSearch(ctx,B){
  const icons=makeIcons();
  let model=null, rec=null, spot=null, field=null, scan=0, signal=0, t=0;
  const within=(point,p,r)=>{
    const dx=point.x-p.x,dz=point.z-p.z;
    return dx*dx+dz*dz<=r*r && Math.abs((point.mesh?.position?.y??p.y)-p.y)<1.15;
  };
  function forget(){
    if(!model)return;
    const obj=model.object3D;
    const bob=obj.userData.pet?.rig?.bob;
    if(bob)bob.rotation.x=0;
    delete obj.userData.sniffing;
    icons.dispose();
    model=rec=spot=field=null;
    scan=signal=t=0;
  }
  function update(p,m,pet,dt){
    const fields=ctx.kits?.home?.things?.dig;
    if(!fields?.size || !p.grounded || p.gravityFrame || !m.visible || ctx.paused){forget();return}
    if(rec!==pet || model?.object3D!==m){
      forget();
      model={object3D:m,iconH:m.userData.pet?.height || 1};
      rec=pet;
    }
    const range=rec.ability==='coin_nose'?6:3;
    scan-=dt;signal-=dt;t+=dt;
    if(scan<=0){
      scan=.2;
      let next=null,owner=null,best=Infinity;
      for(const f of fields){
        if(f.ent?.alive===false || f.ent?.inactive || !f.cracks?.length) continue;
        for(const mark of f.cracks){
          if(!mark.find || mark.lost || !within(mark,p.pos,range))continue;
          const d=(mark.x-p.pos.x)**2+(mark.z-p.pos.z)**2;
          if(d<best){next=mark;owner=f;best=d}
        }
      }
      if(next!==spot){signal=t=0;icons.hide(model)}
      spot=next;field=owner;
    }
    const bob=m.userData.pet?.rig?.bob;
    icons.update(dt);
    if(!spot || !field.cracks.includes(spot)){
      if(bob)bob.rotation.x=0;
      delete m.userData.sniffing;
      return;
    }
    m.userData.sniffing=true;
    if(bob)bob.rotation.x=.18+.14*Math.sin(t*12);
    if(signal<=0){
      signal=1.5;
      icons.show(model,'?',.8,.5);
      if(spot.mesh?.position)ctx.particles?.burst?.('sparkle',spot.mesh.position.clone(),{count:5,size:.6});
    }
  }
  const off=ctx.events?.on?.('homeCatch',ev=>{
    // A matching object must have actually left this particular field.
    if(!spot || !model || ev?.kind!=='find' || ev.id!==spot.find || field.cracks.includes(spot))return;
    if(!model.object3D.visible || rec!==B.walker() || !ctx.player || !within(spot,ctx.player.pos,3))return;
    const item=spot.find;
    spot=field=null;
    icons.show(model,'heart',1,.55);
    ctx.events.emit('petFoundItem',{rec,item});
  });
  return {update,forget,dispose(){off?.();forget()}};
}
