import { decorBusy } from './roomState.js';

const named=['Seating','Table','Warm light','Music','Greenery','Soft floor'];
const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
// Check the upright body at the actual target. A clear solid query alone
// misses non-solid hazards and the seam into another gravity frame.
export function clearSeat(ctx,p,v,ignore){
  const w=ctx.world;
  if(!w?.canStand(v,p.radius,p.height,{stepClear:.035,ignore}))return false;
  if(w.overlapCylinder(v,p.radius,p.height,undefined,{filter:c=>c.flags.hazard}).length)return false;
  const next=ctx.worldRef?.gravity?.sample?.({pos:v,height:p.height,gravityFrame:null});
  return !next?.orbit&&(!next?.q||Math.abs(next.q.w)>.999999);
}

export function attachComfort(H,D,{itemKey,daily}){
  const ctx=H.ctx;
  D.comfort=z=>{
    const traits=new Set();
    for(const {ent:e} of z?.live||[]){
      if(!e.alive||e.inactive)continue;
      const f=e.c?.f;if(!f)continue;
      if(['sit','sleep','nap'].includes(f.verb)||f.id==='clover_springsofa')traits.add('Seating');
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
    const height=({chair:.52,sofa:.53,springsofa:.53,armchair:.53,stool:size[1],bench:size[1],gardenbench:.48,
      picnic:.04,beanbag:size[1]*.72})[f.builder]??(f.form==='bench'?.5:f.form==='round'?.59:size[1]*.5);
    const top=Math.min((f.id==='stomp_kaiju_plush'?.359:height)*(e.scale?.y||1),h);
    const point=e.pos.clone();
    point.x+=co*at+si*.035;point.z+=co*.035-si*at;point.y+=top+.01;
    return point;
  }
  const clear=(p,v,ignore)=>clearSeat(ctx,p,v,ignore);
  function safeExit(p,s){
    const w=ctx.world,v=s.start;
    if(s.exit&&clear(p,s.exit))return s.exit;
    const startClear=clear(p,v);
    const support=floor=>floor&&floor.normal?.y>=.75&&!floor.collider?.flags?.hazard;
    if(startClear&&support(w.groundAt(v.x,v.z,v.y+.08,.4)))return v;
    // A moving obstacle may now occupy the landing. Keep the search
    // local to the seat. Use its top only as a final fallback.
    const e=s.c.ent,[width,height,depth]=s.c.f.size;
    const edge=.5*Math.min(width*e.scale.x,depth*e.scale.z)+p.radius+.15;
    for(const r of [.83,1.18,1.53,edge,edge+.75])for(let i=0;i<12;i++){
      const a=s.yaw+i*Math.PI/6,spot=s.point.clone();
      spot.x+=Math.sin(a)*r;spot.z+=Math.cos(a)*r;
      const floor=w.groundAt(spot.x,spot.z,v.y+.35,.72);
      if(!support(floor)||floor.collider?.owner===e)continue;
      spot.y=floor.y+.015;
      if(clear(p,spot))return spot;
    }
    // Prefer a clear fall from the original location to putting the
    // player inside the furniture when the supporting floor disappeared.
    if(startClear)return v;
    const head=s.point.clone().setY(e.pos.y+height*e.scale.y+.02);
    return clear(p,head)?head:s.point;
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
    s.ride?.stop(s.finished);
    H.emit('homeSeat',{id:s.c.f.id,sitting:false});H.hud?.dirty();
  };
  D.sit=(c,ride=null)=>{
    if(D.seat?.c===c){D.stand();return true;}
    if(decorBusy(ctx)||H.busy()||!c.ent.alive||c.ent.inactive)return false;
    const p=ctx.player;
    if(p.gravityFrame||p.climb||p.carry||p.loadout?.carry?.item||c.ent._motion){
      H.toast('Sit on a steady seat with your hands free');return false;
    }
    if(ride&&!ride.allow(p))return false;
    const point=ride?ride.sample(0):seatPoint(c);
    if(!clear(p,point,c.ent)){
      H.toast('This seat needs more room overhead');return false;
    }
    const start=p.pos.clone(),startYaw=p.yaw;
    if(!p.hold('homeSeat',{hide:false,pos:point}))return false;
    p.yaw=ride?ride.yaw():c.ent.yaw||0;
    D.seat={point,c,start,startYaw,yaw:p.yaw,t:0,anchor:c.ent.pos.clone(),ride};
    if(ride){
      ride.start();
      H.emit('homeSeat',{id:c.f.id,sitting:true});H.hud?.dirty();return true;
    }
    const amount=1+D.comfort(c.zone||D.zoneAt(c.ent.pos)).bonus;
    const before=ctx.game?.hearts;
    if(before<ctx.game?.maxHearts&&daily(itemKey(c)+'sit')&&H.heal(amount)){
      const gained=ctx.game.hearts-before;
      H.toast('Rested  +'+gained+(gained===1?' heart':' hearts'));H.commit();
    }else H.toast('Settled in. Move to stand.');
    H.emit('homeSeat',{id:c.f.id,sitting:true});H.hud?.dirty();return true;
  };
  D.followRide=c=>{
    const s=D.seat;
    if(s?.ride&&s.c===c&&!s.ride.tick(s,ctx.player))D.stand();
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
