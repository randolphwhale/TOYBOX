import {live,num,local,world,up,position} from './drive.mjs';

const height=(a,v)=>(a.spec.shape==='moon'?v.length():Math.hypot(v.x,v.z))-16;
const glyphs=['sun','moon','eye','scarab','wave','feather','loop','star'];
const sphinx={
 required:['ask','stunned','punish'],
 spawns:['dune_sand_bomb'],
 attach(a){
  Object.assign(a.stats,{questions:[],mistakes:[],guards:0,plateTilt:1,plateError:0});
  const onHit=a.e.onHit;
  a.e.onHit=function(...args){
   const shield=this.state!=='stunned',hp=this.hp;
   const hit=onHit.apply(this,args);
   if(shield&&hp===this.hp)a.stats.guards++;
   return hit;
  };
  a.spawned=x=>{if(x.part.type==='dune_sand_bomb')a.mark('bombs')};
 },
 drive(a){
  const {e,p,frames}=a;a.aim(e);
  if(e.state==='ask'&&(!a.spec.timeout||a.saw('bombs'))){
   const index=a.saw('bombs')?e.ans:(e.ans+1)%3;
   a.walk(e.plates[index].getWorldPosition(e.pos.clone()),.93,.1);
  }else if(e.state==='pause'||e.state==='ask'){
   a.walk(e.pos,.86,4.4);
  }
  a.jump(e.state==='punish'&&e.stateT>.3&&e.stateT<.62,22);
  a.fire(e.state==='stunned'||frames===64,9);
 },
 observe(a){
  const {e,p,frames,stats}=a;
  if(e.state==='ask'&&stats.questions.length<e.asked){
   const visible=e.plates.map(pl=>pl.children.filter(x=>x.userData.glyph&&x.visible).map(x=>x.userData.glyph).join());
   stats.questions.push([frames,e.lastR,e.ans,visible.join('/')]);
   a.fail(new Set(visible).size===3&&visible[e.ans]===glyphs[e.lastR],'incorrect glyphs');
   a.fail(stats.questions.at(-2)?.[1]!==e.lastR,'repeated riddle');
   a.trace('riddle',e.asked,e.ans,visible);
  }
  if(e.state==='punish'&&a.previous!=='punish')stats.mistakes.push([frames,e.onPlate,e.ans]);
  if(e.state==='ask')for(const plate of e.plates){
   const n=plate.children.filter(x=>x.userData.tick!=null&&x.visible).length;
   stats.progress=Math.max(n,stats.progress||0);
   const pos=plate.getWorldPosition(e.pos.clone());
   const normal=pos.clone();
   if(a.spec.shape==='column')normal.y=0;
   normal.normalize();
   const axis=e.pos.clone().set(0,1,0).transformDirection(plate.matrixWorld);
   stats.plateTilt=Math.min(stats.plateTilt,num(axis.dot(normal)));
   stats.plateError=Math.max(stats.plateError,num(Math.abs(height(a,pos))));
  }
  if(frames%240===0)a.trace(e.state,position(p.pos),e.onPlate,num(e.standT||0),a.w.game.hearts);
  a.previous=e.state;
 },
 verify(a){
  const {stats,children,spec}=a;
  a.fail(stats.guards>0,'missing early guard');
  a.fail(stats.progress===12,'missing hold');
  a.fail(stats.plateTilt>.995&&stats.plateError<.1,'plate terrain');
  a.fail(stats.mistakes.length===1&&(spec.timeout?stats.mistakes[0][1]===-1:stats.mistakes[0][1]>=0),'punishment');
  a.fail(children.dune_sand_bomb===6&&stats.questions.length===a.e.maxHp+1&&a.damage.length===a.e.maxHp,'riddle sequence');
 },
};
const pharaoh={
 gear:'gallery_carbine',limit:8100,
 required:['sweep','eclipse'],
 attach(a){
  Object.assign(a.stats,{cycle:[],dark:0,beams:[0,0],beamError:0,rest:[],flares:0,orbs:0,guards:0,heights:[]});
  const onHit=a.e.onHit,onBeam=a.e.onBeam;
  a.e.onHit=function(...args){
   const shield=this.shield,hp=this.hp;
   const hit=onHit.apply(this,args);
   if(shield&&this.shield&&hp===this.hp)a.stats.guards++;
   return hit;
  };
  a.e.onBeam=function(...args){
   const shield=this.shield;
   const hit=onBeam.apply(this,args);
   if(shield&&!this.shield&&a.p.loadout.blocking)a.stats.reflections=(a.stats.reflections||0)+1;
   return hit;
  };
  a.spawned=x=>{
   const {stats,e}=a;
   if(x.part.type==='dune_sun_spark')stats.flares++;
   if(x.part.type==='dune_solar_orb'&&e.state==='eclipse')stats.orbs++;
  };
 },
 drive(a){
  const {e,p,frames,stats,spec}=a;
  const add=e.adds.find(live);
  a.aim(add||e);
  if(spec.mirror){
   if(!e.shield){
    a.walk(e.pos,.77,1.35);
    a.fire(p.pos.distanceTo(e.pos)<3,27);
   }else{
    if(e.state!=='sweep'&&p.pos.distanceTo(e.pos)<5)a.strafe(e,186,.52,4,8);
    if(e.state!=='sweep')a.hop();
    a.fire(e.state==='sweep');
   }
   return;
  }
  if(spec.stride!==false)a.strafe(add||e,spec.period||235,spec.side??.68,4.5,7.3);
  a.hop(spec.jump||92,48,13);
  let fire=!e.shield&&(!e.phase2||a.ever('summon'))&&e.stateT>.86;
  if(spec.light)fire=(e.state==='sweep'&&e.stateT>1.2)||(e.state==='eclipse'&&stats.orbs>=2)||!e.shield;
  a.fire(!!add||fire||!spec.light&&frames<26);
 },
 observe(a){
  const {e,w,frames,p,stats}=a;
  const shade=!!w.ctx._duneEclipse?.src.has(e);
  if(e.rayCue?.mesh.visible)stats.guides=(stats.guides||0)+1;
  if(shade)stats.dark++;
  if(e.state!==a.prev){
   a.trace(e.state,e.hp,e.cycle,num(height(a,e.pos)),num(p.pos.distanceTo(e.pos)),w.game.hearts);
   if(e.state!=='choose')stats.cycle.push([frames,e.state,e.cycle,e.hp]);
   if(e.state==='rest')stats.rest.push([frames,e.hp,999]);
   a.prev=e.state;
  }
  if(e.state==='rest'&&e.stateT>.5){
   const r=stats.rest.at(-1);
   r[2]=Math.min(r[2],num(height(a,e.pos)));
  }
  const ray=e.draw?.segs[0]?.core;
  if(ray?.visible){
   stats.beams[+e.phase2]++;
   const origin=ray.getWorldPosition(e.pos.clone());
   stats.beamError=Math.max(stats.beamError,num(origin.distanceTo(e.pos.clone().addScaledVector(up(e),2))));
   a.fail(e.state==='sweep','stale beam');
  }
  if(frames%300===0&&a.alive)stats.heights.push(num(height(a,e.pos)));
  a.fail(e.state==='eclipse'||!shade,'stale eclipse');
 },
 verify(a){
  const {stats,e}=a;
  a.fail(stats.beams[0]>16&&stats.beamError<.19&&stats.guides>36,'beam projection');
  a.fail(!e.adds.some(live)&&!e._ecl&&!e._fired,'stale minions or spell');
  if(a.spec.mirror){
   a.fail(stats.reflections>0&&a.ever('stunned'),'mirror reflection');
  }else if(a.spec.light){
   a.fail(a.ever('stunned')&&stats.dark>0&&stats.dark<330,'shield counter');
  }else{
   a.fail(stats.guards>0,'missing shield block');
   for(const s of ['flares','rest','summon'])a.fail(a.ever(s),'missing '+s);
   a.fail(stats.beams.every(n=>n>100)&&stats.dark>330&&stats.orbs>=7&&stats.flares===7,'complete casts');
   a.fail(stats.rest.length>=3&&stats.rest.every(x=>x[2]>=-.06&&x[2]<.32),'rest altitude');
   a.fail(a.children.dune_bandage_dancer>=3,'missing tomb dancers');
  }
 },
};
const sundial={
 limit:13800,
 prepare(level){level.settings.clock={start:2,speed:8}},
 attach(a){
  a.waves=new Set();
  Object.assign(a.stats,{rounds:[0,1,2].map(()=>({waves:[],sweep:0,glare:0,opens:[]})),stale:0,tilt:1,plateError:0});
 },
 drive(a){
  const {e,p,stats}=a,r=stats.rounds[e.stage];
  a.aim(e);const d=p.pos.distanceTo(e.pos);
  if(d>6.6)a.walk(e.pos,.48,5.7);
  a.jump(e.rings.list.some(w=>d-w.r>.72&&d-w.r<1.45)||e.sweep&&e.sweep.t>.29&&e.sweep.t<.49||e.glare&&e.glare.t>.3&&e.glare.t<.55,19);
  const ready=a.spec.early||r.waves.length>e.stage&&r.glare>=45&&r.sweep>=45;
  a.fire(ready&&e.openT>0,8);
 },
 observe(a){
  const {p,e,w,stats,frames}=a,r=stats.rounds[e.stage];
  if(!a.alive)return;
  if(e.plate){
   const normal=e.plate.position.clone();if(a.spec.shape==='column')normal.y=0;
   const axis=e.pos.clone().set(0,1,0).applyQuaternion(e.plate.quaternion);
   stats.tilt=Math.min(stats.tilt,num(normal.normalize().dot(axis)));
   stats.plateError=Math.max(stats.plateError,num(Math.abs(height(a,e.plate.position))));
  }
  for(const wave of e.rings.list){
   if(!a.waves.has(wave)){r.waves.push(frames);a.waves.add(wave);a.trace('wave',e.stage,position(e.pos))}
  }
  if(e.sweep)r.sweep++;
  if(e.glare&&e._beam?.visible)r.glare++;
  if(e.openT>0){
   if(!a.open){r.opens.push(frames);a.trace('open',e.stage,w.game.hearts)}
   if(e.glare||e.sweep||e.armSwing>.025)stats.stale++;
  }
  a.open=e.openT>0;
  if(e.sweep&&r.sweep%24===0||e.rings.list.length&&frames%16===0)
   a.trace('motion',e.sweep?.t&&num(e.sweep.t),num(p.pos.distanceTo(e.pos)),num(height(a,p.pos)),e.rings.list.map(w=>num(w.r)));
  if(frames%480===0)a.trace('stage',e.stage,w.game.hearts,num(e.pos.distanceTo(p.pos)),e.mi,r.waves.length,r.glare,r.sweep);
 },
 verify(a){
  const {stats,spec}=a;
  a.fail(stats.plateError<.12&&stats.tilt>.997,'plate detached');
  a.fail(stats.stale===0,'stale stance');
  a.fail(stats.rounds.every((r,i)=>r.opens.length&&(spec.early||r.waves.length>i&&r.sweep>=45&&r.glare>=45)),'stage coverage');
 },
};
const leviathan={
 limit:9000,
 attach(a){
  Object.assign(a.stats,{rounds:[0,1,2].map(()=>({breaches:[],lobs:[],waves:[],depthError:0})),openings:[],submerged:0,drains:[],targetError:0,stale:0});
  a.waves=new Set();a.lobs=new Set();
 },
 drive(a){
  const {e,p,w,stats}=a,r=stats.rounds[e.stage];
  const relay=w.entities.find(x=>x.part.type==='watch_relay'&&!e.drained.has(x.part.props.output));
  const ready=relay&&(a.spec.early||r&&r.waves.length>0&&r.lobs.length>=e.stage+2&&e.cd>0&&!e.breach&&!(e._later?.length||e.traps?.length));
  const strike=e.strandT>0&&(a.spec.early||stats.openings.length>1);
  if(e.strandT>0){
   a.aim(e);
   if(strike&&p.pos.distanceTo(e.pos)>6)a.walk(e.pos,.82,4.6);
  }else if(ready){
   a.aim(relay);
   if(p.pos.distanceTo(relay.pos)>6)a.walk(relay.pos,.72,4.8);
  }else{
   a.aim(e);
   const mark=e.biteSite||e.traps[0]?.mark;
   if(mark){
    if(mark!==a.avoid){
     a.avoid=mark;a.escape=mark.pos.clone();a.escape.y+=a.escape.y>0?-6.1:6.1;
    }
    a.walk(a.escape,.95,.16);
   }
  }
  a.jump(e.breach&&e.breach.t>.77&&e.breach.t<1.1&&p.pos.distanceTo(e.biteSite.pos)<5.2||e.traps?.some(x=>x.t<.25),19);
  a.fire(strike&&e.strandT<4.8||e.strandT<=0&&!!ready,8);
 },
 observe(a){
  const {e,p,w,frames,stats}=a;
  if(!a.alive)return;
  const r=stats.rounds[e.stage];
  if(frames%30===0){
   let prev=e.pos.clone().addScaledVector(up(e),.98);
   for(let i=0;i<e.segs.length;i++){
    const at=e.segs[i].getWorldPosition(e.pos.clone());
    const spacing=at.distanceTo(prev)/(1-i/(e.segs.length+2));
    stats.minLink=Math.min(stats.minLink??100,num(spacing));
    stats.maxLink=Math.max(stats.maxLink??0,num(spacing));
    prev=at;
   }
  }
  if(e.strandT>0){
   if(!a.open){
    stats.openings.push([frames,e.stage,e.hp]);a.trace('open',e.stage,e.hp,w.game.hearts);
   }
   if(e.strandT<5)stats.targetError=Math.max(stats.targetError,num(Math.abs(height(a,e.pos)-.2)));
   if(e.breach||e._later?.length||e.traps?.length)stats.stale++;
  }else if(r){
   if(e.noContact)stats.submerged++;
   if(e.breach&&e.breach!==a.lastBreach){a.lastBreach=e.breach;r.breaches.push(frames);a.trace('breach',e.stage,position(e.pos))}
   for(const wave of e.rings.list)if(!a.waves.has(wave)){r.waves.push(frames);a.waves.add(wave)}
   for(const x of e.traps||e._later||[])if(!a.lobs.has(x)){r.lobs.push(frames);a.lobs.add(x)}
   if(!e.breach&&e.noContact&&e.T0>.9)r.depthError=Math.max(r.depthError,num(Math.abs(height(a,e.pos)+e.depth)));
  }
  if(stats.drains.length!==e.drained.size){
   stats.drains=[...e.drained];a.trace('drain',stats.drains.join());
  }
  a.open=e.strandT>0;
  if(frames%300===0)a.trace('stage',e.stage,position(e.pos),position(p.pos),e.lob,w.game.hearts,r?.lobs.length);
 },
 verify(a){
  const {stats,spec}=a;
  a.fail(stats.drains.length===3&&stats.openings.length===(spec.early?3:4),'drain retry');
  a.fail(stats.targetError<.26&&stats.rounds.every(r=>r.depthError<.34),'worm depth');
  a.fail(!stats.stale,'stranded trap');
  a.fail(stats.minLink>.45&&stats.maxLink<2.0,'broken tail');
  if(!spec.early)a.fail(stats.rounds.every((r,i)=>r.waves.length&&r.breaches.length&&r.lobs.length>=2+i),'breach and traps');
 },
};
export const dune={
 dune_sundial_sentinel:sundial,
 dune_dune_leviathan:leviathan,
 dune_sphinx_of_riddles:sphinx,
 dune_pharaoh_solstice:pharaoh,
};
