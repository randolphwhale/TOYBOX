import {live,num,local,up,world,position} from './drive.mjs';
const altitude=(a,v)=>(a.spec.shape==='moon'?v.length():Math.hypot(v.x,v.z))-16;

function trace(a){
 const {e,p,frames}=a;
 if(a.lastS!==e.state){
  a.trace(e.state,e.hp,num(e.pos.distanceTo(p.pos)),num(altitude(a,e.pos)),e.cur,!!a.w.ctx.bossBar?.state?.visible);
  a.lastS=e.state;
 }
 if(frames%600===0)a.trace('bodies',position(p.pos),position(e.pos),e.hp);
}
export const gloom={
 gloom_headless_coachman:{
  reward:'gloom_token_capsule',
  required:['idle','windup','charge','dazed','throw'],
  spawns:['gloom_pumpkin_head'],
  prepare(level,actor){
   level.parts=level.parts.filter(p=>!['heart','watch_supplies'].includes(p.type));
   level.parts.push({id:'wall',type:'block',pos:[16,-4,-3.5],scale:[10,8,.8],props:{},yaw:0,rot:0});
  },
  attach(a){
   Object.assign(a.stats,{walls:0,dazed:0,recovered:0,dizzyAfter:0,chargeSpan:0});
   const query=a.e.wallHit;
   Object.assign(a.stats,{warning:0,pumpkins:[]});
   a.spawned=shot=>{
    if(shot.part.type!=='gloom_pumpkin_head')return;
    const prior=shot.impact;
    shot.impact=function(victim,point,...args){
     const target=a.e.headMarks.find(t=>t.shot===this);
     if(target?.mark&&point){
      const hit=world(this,point.clone());
      a.trace('impact',position(hit),position(target.mark.pos),num(this.age));
      a.stats.pumpkins.push([a.frames,victim?'hero':args[2]?.original?.owner?.id==='wall'?'wall':'ground',
       num(hit.distanceTo(target.mark.pos))]);
     }
     return prior.call(this,victim,point,...args);
    };
   };
   a.e.wallHit=function(...args){
    const normal=query.apply(this,args),hit=this.body.wallCollider;
    if(normal&&this.state==='charge'&&(hit?.original?.owner?.id||hit?.owner?.id)==='wall')a.stats.walls++;
    return normal;
   };
  },
  drive(a){
   const {e,i,frames,stats,p}=a;
   a.aim(e,.52);
   if(e.state==='charge'){
    const f=frames-a.history.get('charge');
    i.move.x=f<28?.88:0;
    a.jump(f>8&&f<16,16);
   }else if(e.state==='throw'){
    a.jump(e.stateT>.68&&e.stateT<.8,22);
   }else if(e.state==='idle'&&!stats.walls)a.walk(a.firstPos,.63);
   else if(stats.walls)a.strafe(e,166,.4,4.5,7);
   a.fire(stats.walls>0&&stats.recovered>0&&(a.children.gloom_pumpkin_head||0)>=3);
  },
  observe(a){
   const {e,stats,frames}=a;
   if(e.state==='windup'&&e.guide?.mesh.visible)a.mark('guide');
   if(e.state==='throw'&&!e.thrown&&e.headMarks.filter(t=>t.ring.mesh.visible).length===3)stats.warning++;
   if(e.state==='charge'){
    if(a.lastS!=='charge'){
     a.history.set('charge',frames);
     a.committed=e.pos.clone();
    }
    stats.chargeSpan=Math.max(stats.chargeSpan,num(a.committed.distanceTo(e.pos)));
   }
   if(e.state==='dazed'&&e.stompable&&e.stunT>0)stats.dazed++;
   if(e.state==='idle'&&a.lastS==='dazed'&&!e.stompable)stats.recovered++;
   if(e.state==='idle'&&e.rig.dizzy?.visible)stats.dizzyAfter++;
   trace(a);
  },
  verify(a){
   const s=a.stats;
   a.fail(s.walls>0&&s.chargeSpan>6&&s.dazed>60&&s.recovered>0,'walled charge');
   a.fail(a.saw('guide')&&!a.e.guide?.mesh.visible,'charge cue');
   a.fail(!s.dizzyAfter,'stale stagger cue');
   a.fail(a.children.gloom_pumpkin_head>=3,'pumpkin fan');
   a.fail(s.warning>=28&&s.pumpkins.length>=3&&s.pumpkins.every(x=>x[1]==='ground'&&x[2]<.15),'unmarked lob');
   a.fail(a.e.headMarks.every(t=>!t.mark&&!t.shot&&!t.ring.mesh.visible),'stale pumpkin cue');
  }
 },
 gloom_countess_vesper:{
  gear:'gallery_carbine',limit:9500,required:['idle','bats','curtsy','vanish','appear','bolts','bat.swoop'],
  spawns:['gloom_vesper_bolt','gloom_bat','gloom_token_capsule'],
  attach(a){
   Object.assign(a.stats,{sites:[],groups:[],curtsies:0,minBow:50,batFloor:50,batStep:0,teleport:0,invisibleHits:0,shots:0,drift:0,bowHeights:[],tracking:0});
   a.stats.volleys=[];a.stats.beats=[];
   a.bats=new Set();const targets=new WeakMap();
   a.spawned=x=>{
    if(x.part.type==='gloom_bat'){
     a.bats.add(x);
     const fly=x.flyTo;
     x.flyTo=function(tx,ty,tz,...args){
      if(this.state==='swoop'){
       const point=world(this,this.pos.clone().set(tx,ty,tz));
       if(!targets.has(this)){a.stats.tracking++;targets.set(this,point)}
       a.stats.drift=Math.max(a.stats.drift,num(point.distanceTo(targets.get(this))));
      }else targets.delete(this);
      return fly.call(this,tx,ty,tz,...args);
     };
     const count=a.stats.groups;
     if(count.at(-1)?.[0]!==a.frames)count.push([a.frames,a.e.hp,0]);
     count.at(-1)[2]++;
    }
    if(x.part.type==='gloom_vesper_bolt'){
     const {volleys}=a.stats;
     if(!volleys.length||a.frames-volleys.at(-1).at(-1)>60)volleys.push([]);
     volleys.at(-1).push(a.frames);
     a.stats.beats.push(num(a.e.hexClock));a.stats.shots++;
    }
   };
   const hit=a.e.onDamaged;
   a.e.onDamaged=function(...args){
    if(this.alpha<.2)a.stats.invisibleHits++;
    a.trace('boss hit',args[0].kind,args[1],this.state,this.invuln);
    return hit.apply(this,args);
   };
  },
  drive(a){
   const {e,p,stats,i,frames}=a;
   const liveBats=[...a.bats].filter(live).sort((b,c)=>b.pos.distanceTo(p.pos)-c.pos.distanceTo(p.pos));
   const low=stats.groups.some(([,hp,n])=>hp<5&&n===4);
   const done=low&&stats.shots>=4&&a.ever('bat.swoop')&&stats.bowHeights.length>=2;
   const ready=stats.curtsies>0&&stats.groups.some(([,hp,n])=>hp>=5&&n===3)&&a.ever('bat.swoop');
   const bat=ready&&!low&&liveBats[0];
   const target=bat||e;
   a.aim(target,.53);
   a.strafe(e,170,.57,4.7,7.8);
   a.hop(87,42);
   a.fire(!!bat||ready&&(e.hp>4||done)&&e.alpha>.5);
  },
  observe(a){
   const {e,stats,frames}=a;
   if(a.lastS!==e.state){
    if(e.state==='appear'){
     stats.sites.push(e.cur);
     const site=e._mirrorSites?.[e.cur];
     if(site)stats.teleport=Math.max(stats.teleport,num(e.pos.distanceTo(site)));
    }
    if(e.state==='curtsy')stats.curtsies++;
    if(e.state==='appear')a.fail(e.sigil?.visible&&e.sigil.position.distanceTo(e.pos)<.15,'mirror warning');
   }
   if(e.state==='curtsy'&&e.stompable){
    stats.minBow=Math.min(stats.minBow,num(altitude(a,e.pos)));
    if(e.stateT>1&&stats.bowHeights.length<stats.curtsies)stats.bowHeights.push(num(altitude(a,e.pos)));
   }
   for(const bat of a.bats){
    if(!live(bat)||!bat.gravityFrame)continue;
    a.remember('bat.'+bat.state);
    stats.batFloor=Math.min(stats.batFloor,num(altitude(a,bat.pos)));
    if(a.lifetime.has(bat))stats.batStep=Math.max(stats.batStep,num(bat.pos.distanceTo(a.lifetime.get(bat))));
    a.lifetime.set(bat,bat.pos.clone());
   }
   trace(a);
  },
  verify(a){
   const s=a.stats;
   a.fail(s.sites.length>0&&s.teleport<.15,'mirror transfer');
   a.fail(s.curtsies>=2&&s.minBow>=0&&s.minBow<.5&&s.bowHeights.every(h=>h>=0&&h<.5),'bow too high or underground');
   a.fail(s.groups.some(([,hp,n])=>hp>=5&&n===3)&&s.groups.some(([,hp,n])=>hp<5&&n===4),'bat waves');
   a.fail(s.batFloor>-.25&&s.batStep<.55,'bat entered terrain or warped');
   a.fail(s.tracking>0&&s.drift<.025,'swoop target drift');
   a.fail(!s.invisibleHits,'invisible damage');
   // Global hit-stop pauses the actor clock. Check that clock for the
   // musical intervals and also record the real frame of each shot.
   a.fail(s.volleys.some(v=>v.length===4)&&s.beats.every((t,i)=>Math.abs(t-(i%4+1)*.35)<.02),'uneven heart cadence');
   s.left=[...a.bats].filter(live).length;
   a.fail(!s.left&&!a.e.court.length,'leftover court');
  }
 }
};
