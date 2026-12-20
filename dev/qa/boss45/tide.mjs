import {live,num,up,position} from './drive.mjs';

export const tide={
 tide_brine_bess:{
  gear:'gallery_prism',reward:'tide_token',
  required:['intro','stalk','combo','winded','leap','pistol'],
  spawns:['tide_cork','tide_token','tide_doubloon'],
  attach(a){
   const {e,stats}=a;
   Object.assign(stats,{blocked:0,blows:0,leaps:[0,0],lands:[0,0],corks:0,winded:0,warned:0,landError:0,pistolFrames:0});
   const immune=e.immune,strike=e.strike;
   e.immune=function(...args){
    const r=immune.apply(this,args);
    if(r){stats.blocked++;a.trace('guard',this.state,this.hp)}
    return r;
   };
   e.strike=function(...args){
    if(this.state==='combo')stats.blows++;
    return strike.apply(this,args);
   };
   a.spawned=x=>{if(x.part.type==='tide_cork')stats.corks++};
  },
  drive(a){
   const {e,i,p,frames,stats}=a,s=e.state,st=e.stateT;
   a.aim(e,.6);
   const d=p.pos.distanceTo(e.pos);
   if(s==='stalk'&&!stats.blocked&&frames<145){
    a.fire(st>.52);
    return;
   }
   a.strafe(e,202,.56,5.6,8.5);
   if(s==='combo')i.move.z=-.88;
   if(s==='leap'){
    i.move.z=d<6?-.66:d>9?.5:0;
    i.move.x=.92;
   }
   const evade=s==='pistol'||s==='combo'||s==='leap'&&st>1;
   a.jump(evade,20);
   const hp=stats.corks>=3?0:stats.lands[0]>0?4:6;
   a.fire(s==='winded'&&e.hp>hp);
  },
  observe(a){
   const {e,stats,frames}=a;
   const band=e.phase2?1:0;
   if(e.state==='leap'&&e._jumped&&!a.jumping){a.jumping=1;stats.leaps[band]++}
   if(e.state==='pistol'&&e.gun?.visible&&!e.sword?.visible)stats.pistolFrames++;
   if(e.state==='leap'&&e.landing?.mesh.visible)stats.warned++;
   if(a.jumping&&e.state==='winded'){
    if(e.landing)stats.landError=Math.max(stats.landError,num(e.landing.site.distanceTo(e.pos)));
    a.jumping=0;
    if(e.body.grounded)stats.lands[band]++;
    a.trace('land',band+1,e.body.grounded);
   }
   if(a.prevS!==e.state){
    a.trace(e.state,e.hp,num(a.p.pos.distanceTo(e.pos)));
    if(e.state==='winded')stats.winded++;
    a.prevS=e.state;
   }
   if(frames%300===0)a.trace('chase',num(a.p.pos.distanceTo(e.pos)),e.hp,e.state,position(e.pos));
  },
  verify(a){
   const s=a.stats;
   a.fail(s.blocked>0&&s.blows>=3,'front guard or three-strike counter missed');
   a.fail(s.lands.every(n=>n>0),'missing leap landing');
   a.fail(s.corks>=3,'pistol volley incomplete');
   a.fail(s.pistolFrames>60&&a.e.announced,'missing flintlock');
   a.fail(s.warned>60&&s.landError<.3&&!a.e.landing?.mesh.visible,'landing guide');
  }
 },
 tide_maelstrom_kraken:{
  gear:'gallery_carbine', limit:7200,
  required:['intro','guard','exposed','phase1','phase2','phase3'],
  spawns:['tide_kraken_tentacle','tide_ink','tide_cannonball'],
  attach(a){
   a.tents=new Set();
   a.stats.waves=[0,0,0];
   a.stats.markedVolleys=[0,0,0];
   a.stats.ink=[0,0,0];a.stats.cannon=[0,0,0];
   a.stats.slam=[0,0,0];a.stats.headHits=[0,0,0];
   a.stats.rootError=0; a.stats.surfaceError=0; a.stats.tipGap=0; a.stats.warningFrames=[0,0,0];
   a.stats.dispatched=[]; a.lastWave=-1;
   a.spawned=e=>{
    const phase=a.e.phase-1;
    const id=e.part.type;
    if(id==='tide_kraken_tentacle'){
     a.stats.waves[phase]++;a.tents.add(e);
     if(a.lastWave!==a.frames){a.stats.dispatched.push([a.frames,phase+1,0]);a.lastWave=a.frames}
     a.stats.dispatched.at(-1)[2]++;
    }
    if(id==='tide_ink')a.stats.ink[phase]++;
    if(id==='tide_cannonball')a.stats.cannon[phase]++;
   };
   a.priorHp=a.e.hp;
  },
  drive(a){
   const {p,e,i,frames}=a;
   const exposed=e.state==='exposed',phase=e.phase;
   const tent=e.tents.filter(live).sort((u,v)=>p.pos.distanceToSquared(u.pos)-p.pos.distanceToSquared(v.pos))[0];
   const target=exposed?e:tent||e;
   a.aim(target,exposed?.45:.48);
   a.strafe(target,a.spec.period||148,a.spec.speed||.74,4.3,7.5);
   if(a.w.game.hearts<3||a.spec.shape==='column'&&Math.abs(p.pos.y)>8.2){
    const box=a.w.entities.filter(x=>x.part.type==='watch_supplies'&&x.ready)
     .sort((u,v)=>u.pos.distanceToSquared(p.pos)-v.pos.distanceToSquared(p.pos))[0];
    if(box)a.walk(box.pos);
    else if(a.spec.shape==='column'&&Math.abs(p.pos.y)>8.2)a.walk(e.home);
   }
   const aim=exposed?e.hp>[7,3,0][phase-1]:!!tent&&tent.state!=='rise'&&a.stats.slam[phase-1]>0&&a.stats.ink[phase-1]+a.stats.cannon[phase-1]>0;
   a.fire(aim);
   a.hop(88);
  },
  observe(a){
   const {e,stats,frames,p}=a;const phase=e.phase-1;
   if(e.bombs?.some(b=>b.shot&&b.ring.mesh.visible))stats.markedVolleys[phase]++;
   if(a.priorHp!==e.hp){
    if(e.state==='exposed')stats.headHits[phase]++;
    else a.fail(false,'damage through closed mantle');
    a.priorHp=e.hp;
   }
   for(const t of a.tents){
    if(!live(t)||!t.gravityFrame)continue;
    const at=t.pivot.getWorldPosition(t.pos.clone());
    const error=at.distanceTo(t.home);
    const radius=a.spec.shape==='moon'?at.length():Math.hypot(at.x,at.z);
    stats.rootError=Math.max(stats.rootError,num(error));
    stats.surfaceError=Math.max(stats.surfaceError,num(Math.abs(radius-16)));
    if(t.guide?.mesh.visible)stats.warningFrames[phase]++;
    if(t.state==='down'){
     const tip=t.nodes.at(-1).localToWorld(t.pos.clone().set(0,5.2/7,0));
     const r=a.spec.shape==='moon'?tip.length():Math.hypot(tip.x,tip.z);
     stats.tipGap=Math.max(stats.tipGap,num(Math.abs(r-16)));
     a.fail(!t.guide?.mesh.visible,'warning after impact');
     a.fail(t.weakSpot?.visible&&t.stompable&&t.contactDamage===0,'false weak spot');
    }
    if(t.state==='down'&&!a.lifetime.has(t)){
     a.lifetime.set(t,frames);stats.slam[phase]++;
     a.trace('slam',phase+1,position(at),position(t.home),num(error));
    }
    a.remember('arm.'+t.state);
   }
   if(frames%180===0)a.trace('body',position(e.pos),position(p.pos),e.state,e.phase,e.tents.map(t=>t.hp));
  },
  verify(a){
   const s=a.stats;
   a.fail(s.waves.every(n=>n>0)&&s.dispatched.every(([,phase,n])=>n===phase+2),'missing arm waves');
   a.fail(s.warningFrames.every(n=>n>30),'missing committed tells');
   a.fail(s.tipGap<.1,'arm tip displaced');
   a.fail(s.ink[0]>0&&s.cannon[1]>0&&s.cannon[2]>0&&s.ink[2]>=2,'missing volley');
   a.fail(s.markedVolleys.every(n=>n>4),'missing ink or cannon marks');
   a.fail(s.slam.every(n=>n>0),'missing slams');
   a.fail(s.headHits.every(n=>n>0),'missing exposed hits');
   a.fail(s.rootError<.15,'arm root displaced');
   a.fail(s.surfaceError<.15,'arm foot outside terrain');
  }
 }
};
