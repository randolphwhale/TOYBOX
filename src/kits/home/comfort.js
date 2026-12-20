import { decorBusy } from './roomState.js';

const named=['Seating','Table','Warm light','Music','Greenery','Soft floor'];
const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
export function attachComfort(H,D,{itemKey,daily}){
  const ctx=H.ctx;
  D.comfort=z=>{
    const traits=new Set();
    for(const {ent:e} of z?.live||[]){
      if(!e.alive||e.inactive)continue;
      const f=e.c?.f;if(!f)continue;
      if(['sit','sleep','nap'].includes(f.verb))traits.add('Seating');
      if(f.top>0&&f.size[1]<1.2&&f.verb!=='sit')traits.add('Table');
      if(f.verb==='light'&&e.c.on)traits.add('Warm light');
      if(f.verb==='music')traits.add('Music');
      if(f.builder==='plant'||f.form==='trellis'||/garden|flower|planter/.test(f.id))traits.add('Greenery');
      if(f.layer==='rug')traits.add('Soft floor');
    }
    const missing=named.filter(t=>!traits.has(t)),score=traits.size;
    const tip=score>=4?'An extra heart when resting.':'Four comforts give an extra heart when resting.';
    const hint=tip+(missing.length?' Try '+missing.join(', ').toLowerCase()+'.':'');
    return {score,max:named.length,hint,missing,bonus:score>=4?1:0};
  };
  function seatPoint(c){
    const e=c.ent,p=ctx.player,f=c.f;
    const yaw=e.yaw||0,co=Math.cos(yaw),si=Math.sin(yaw);
    const size=f.size,h=size[1]*(e.scale?.y||1),w=size[0]*(e.scale?.x||1);
    const lateral=Math.max(0,w*.5-p.radius-.12);
    // Sit on the nearer cushion rather than sliding to the midpoint.
    const at=clamp((p.pos.x-e.pos.x)*co-(p.pos.z-e.pos.z)*si,-lateral,lateral);
    const height=({chair:.52,sofa:.53,armchair:.53,stool:size[1],bench:size[1],gardenbench:.48,
      picnic:.04,beanbag:size[1]*.72})[f.builder]??(f.form==='bench'?.5:f.form==='round'?.59:size[1]*.5);
    const top=Math.min(height*(e.scale?.y||1),h);
    const point=e.pos.clone();
    point.x+=co*at+si*.035;point.z+=co*.035-si*at;point.y+=top+.01;
    return point;
  }
  const clear=(p,v,ignore)=>ctx.world?.canStand?.(v,p.radius,p.height,{stepClear:.035,ignore});
  function safeExit(p,s){
    const w=ctx.world,v=s.start;
    if(clear(p,v)&&w.groundAt(v.x,v.z,v.y+.08,.4))return v;
    // A moving obstacle may now occupy the landing. Keep the search
    // local to the seat. Use its top only as a final fallback.
    for(const r of [.83,1.18,1.53])for(let i=0;i<12;i++){
      const a=s.yaw+i*Math.PI/6,spot=s.point.clone();
      spot.x+=Math.sin(a)*r;spot.z+=Math.cos(a)*r;
      const floor=w.groundAt(spot.x,spot.z,v.y+.35,.72);
      if(!floor||floor.collider?.owner===s.c.ent)continue;
      spot.y=floor.y+.015;
      if(clear(p,spot))return spot;
    }
    return s.point;
  }
  D.stand=(restore=true)=>{
    const p=ctx.player,s=D.seat;
    if(!s)return;
    D.seat=null;H.near=null;
    p?.release?.('homeSeat');
    if(restore&&p&&!p.dead&&!p.mounted&&!p._holds?.size&&!H.disposed){
      const spot=safeExit(p,s);
      p.teleport(spot.toArray(),s.startYaw,true);
    }
    H.emit('homeSeat',{id:s.c.f.id,sitting:false});H.hud?.dirty();
  };
  D.sit=c=>{
    if(D.seat?.c===c){D.stand();return true;}
    if(decorBusy(ctx)||H.busy()||!c.ent.alive||c.ent.inactive)return false;
    const p=ctx.player;
    if(p.gravityFrame||p.climb||p.carry||c.ent._motion){
      H.toast('Sit on a steady seat with your hands free');return false;
    }
    const point=seatPoint(c);
    if(!clear(p,point,c.ent)){
      H.toast('This seat needs more room overhead');return false;
    }
    const start=p.pos.clone(),startYaw=p.yaw;
    if(!p.hold('homeSeat',{hide:false,pos:point}))return false;
    p.yaw=c.ent.yaw||0;
    D.seat={point,c,start,startYaw,yaw:p.yaw,t:0,anchor:c.ent.pos.clone()};
    const amount=1+D.comfort(c.zone||D.zoneAt(c.ent.pos)).bonus;
    const before=ctx.game?.hearts;
    if(before<ctx.game?.maxHearts&&daily(itemKey(c)+'sit')&&H.heal(amount)){
      const gained=ctx.game.hearts-before;
      H.toast('Rested  +'+gained+(gained===1?' heart':' hearts'));H.commit();
    }else H.toast('Settled in. Move to stand.');
    H.emit('homeSeat',{id:c.f.id,sitting:true});H.hud?.dirty();return true;
  };
  function tick(dt){
    const s=D.seat;if(!s)return false;
    const p=ctx.player;
    if(!p||p.dead||p.mounted||!p.isHeldBy?.('homeSeat')||p._holds?.size>1||p.pos.distanceToSquared(s.point)>.01){
      D.stand(false);return false;
    }
    if(!s.c.ent.alive||s.c.ent.inactive||s.anchor.distanceToSquared(s.c.ent.pos)>.01||p.gravityFrame){D.stand();return false;}
    const input=ctx.input;
    s.t+=dt;
    if(input?.jump?.pressed||(s.t>.22&&Math.hypot(input?.move?.x||0,input?.move?.z||0)>.19)){
      D.stand();return false;
    }
    return true;
  }
  const off=ctx.events?.on?.('playerTeleported',()=>{D.stand(false);if(D.active)D.close(false);});
  return {tick,dispose(){off?.();D.stand(false);}};
}
