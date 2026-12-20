import {live,num,local,world,position,unique} from './drive.mjs';
const ids=[
 'boss_core','champ_maestro_riposte','champ_unbeaten_mascot','gloom_madame_cobwebb','gloom_the_grandfather',
 'gulch_inspector_gage','gulch_overland_juggernaut','meadow_boss_bumblemum','meadow_boss_rootsnap',
 'meadow_boss_strawgantua','meadow_boss_wobbleton','realm_gatewarden_brannoc','realm_hollow_king','realm_vault_mimic',
 'star_hollow_moon','star_warden_halo','stomp_boss_gridlock','stomp_boss_mega_mungo','stomp_boss_minim',
 'tide_bosun_barnaby','tide_drowned_dreadnought','volt_dj_overdrive','volt_midnight_express'
];
const round=(a,n=a.e.phase)=>a.stats.rounds[n-1];
const done=a=>{
 const r=round(a);
 return a.e.modules.every(id=>r.attacks[id])&&a.frames-r.readyAt>0;
};
const nearest=(a,candidates)=>candidates.filter(live).sort((x,y)=>x.pos.distanceTo(a.p.pos)-y.pos.distanceTo(a.p.pos))[0];
const delay={ceiling_drop:95,burrow_erupt:105,charge_lane:84,wind_push:92,suction_bite:95,slam_ring:45,laser_grid:80,sweep_beam:90,lob_barrage:70,floor_wave:105};
function attach(a){
 const {e,stats}=a;
 stats.pattern=e.pattern;
 stats.rounds=Array.from({length:e.phases},()=>({attacks:{},readyAt:0}));
 stats.openings=[];stats.warnings=0;stats.commits=0;
 stats.timing=0;
 stats.cleanup=true;
 if(a.spec.climb){
  const hit=e.onHit;
  stats.columns=[];stats.stamps=[];stats.rebounds=[];
  const bounce=e.bouncePlayer;
  e.bouncePlayer=function(v){
   const r=bounce.call(this,v);
   stats.rebounds.push([a.frames,num(v),num(a.p.vel.y)]);
   return r;
  };
  e.onHit=function(x,...rest){
   const hp=e.hp;
   const result=hit.call(this,x,...rest);
   if(['stomp','pound'].includes(x.kind)&&e.hp<hp){
    stats.stamps.push([a.frames,x.kind,hp-e.hp,a.takeoff?.frame]);
    a.trace('stamp',x.kind,e.hp);
   }
   return result;
  };
 }
 if(a.spec.wall){
  stats.walls=stats.braced=stats.exposed=stats.blocked=0;
  const query=e.wallHit;
  e.wallHit=function(...args){
   const normal=query.apply(this,args),hit=this.body.wallCollider;
   if(normal&&this.charge&&(hit?.original?.owner?.id||hit?.owner?.id)==='wall'){
    stats.walls++;
    a.trace('collision',position(this.pos));
   }
   return normal;
  };
  e.ctx.events.on('guarded',x=>{if(x.entity===e){stats.blocked++;a.trace('blocked')}});
 }
 if(e.fireShot){
  const fire=e.fireShot;
  e.fireShot=function(id,from,dir,expected){
   const x=fire.call(this,id,from,dir,expected),r=round(a);
   if(!x){a.fail(false,'no shot '+id);return x}
   const speed=num(x.body.vel.length());
   a.fail(Math.abs(speed-expected)<.01,'shot speed '+id);
   if(id==='cb_foe_bolt'){
    r.speeds??=[];
    if(!r.speeds.includes(speed))r.speeds.push(speed);
   }
   return x;
  };
  const push=e.pushPlayer;
  e.pushPlayer=function(dir,amount,lift=0){
   const prev=a.p.vel.clone();
   push.call(this,dir,amount,lift);
   const dv=a.p.vel.clone();
   if(!lift)dv.sub(prev);
   const vertical=local(a.p,world(e,dv)).y;
   const r=round(a);r.pushes=(r.pushes||0)+1;
   r.liftError=Math.max(r.liftError||0,num(Math.abs(vertical-lift)));
   a.fail(Math.abs(vertical-lift)<1e-4,'wrong push angle');
  };
  const warn=e.warnAt;
  e.warnAt=function(mark,rad,t,shot){
   const result=warn.call(this,mark,rad,t,shot);
   const r=round(a);r.marks=(r.marks||0)+1;
   if(!shot)return result;
   const hit=shot.impact;
   shot.impact=function(victim,at,...args){
    if(!victim&&at){
     const point=this.ctx.worldRef?.gravity?.inFrame?world(this,at.clone()):at.clone();
     const error=point.distanceTo(mark.pos);
     r.lobLanded=(r.lobLanded||0)+1;
     r.lobError=Math.max(r.lobError||0,num(error));
     a.trace('impact',num(error),position(point),position(mark.pos));
    }
    return hit.call(this,victim,at,...args);
   };
   return result;
  };
 }
 if(e.pattern==='element_lock'||a.spec.reveal){
  const onHit=e.onHit;
  e.onHit=function(hit,...args){
   const r=round(a);
   const el=this.ctx.elements?.elementOf(hit)||'none';
   r.elements??={};r.elements[el]=(r.elements[el]||0)+1;
   if(r.elements[el]===1)a.trace('element',el,'hit',hit.kind,hit.projectile?.rec.hit.element,hit.projectile?.hitOverride?.element);
   return onHit.call(this,hit,...args);
  };
 }
 const place=e.ownSurface;
 e.ownSurface=function(patch){
  if(patch){
   const r=round(a);r.floors??={};
   r.floors[patch.kind]=(r.floors[patch.kind]||0)+1;
   if(patch.axis)r.aligned=(r.aligned||0)+1;
  }
  return place.call(this,patch);
 };
 const tell=e.telegraph;
 e.telegraph=function(id,options){
  const phase=this.phase,when=a.frames,fn=options.onCommit;
  stats.warnings++;
  const invoke=function(...args){
   const r=round(a,phase);
   if(!r.attacks[id]){
    r.attacks[id]=a.frames;
    r.readyAt=Math.max(r.readyAt,a.frames+(delay[id]||25));
   }
   stats.commits++;
   a.fail(a.frames-when>=18,'short warning '+id);
   a.fail(phase===e.phase,'stale commit '+id);
   if(e.pattern==='conductor'){
    const t=e.ctx.time;
    stats.timing=Math.max(stats.timing,num(Math.abs(t-Math.round(t*2)/2)));
   }
   a.trace('commit',phase,id,'gap',num(a.p.pos.distanceTo(e.pos)),'at',num(e.ctx.time));
   return fn.apply(this,args);
  };
  return tell.call(this,id,{...options,onCommit:invoke});
 };
 const open=e.open;
 e.open=function(why){
  const busy=this.isOpen();
  const value=open.call(this,why);
  if(!busy&&this.isOpen()){
   stats.openings.push([a.frames,this.phase,why]);a.trace('open',this.phase,why);
  }
  return value;
 };
 const beam=e.beam;
 e.beam=function(...args){
  const s=round(a);s.beams=(s.beams||0)+1;
  return beam.apply(this,args);
 };
 const ring=e.waveRing;
 e.waveRing=function(...args){
  const s=round(a);s.waves=(s.waves||0)+1;
  return ring.apply(this,args);
 };
 a.spawned=x=>{
  const id=x.part.type,r=round(a);
  if(id==='cb_foe'){
   const role=x.part.props?.role||'default';
   r[role]=(r[role]||0)+1;
  }
  if(id==='cb_foe_bolt'||id==='cb_foe_lob'||id==='cb_boss_orb'){
   const k=id.slice(3);r[k]=(r[k]||0)+1;
  }
 };
 a.trace('design',e.pattern,e.modules,e.phases,e.maxHp);
}
function reflect(a){
 const {e,p,i,frames}=a,gap=p.pos.distanceTo(e.pos),open=e.openT>0;
 const orb=a.w.entities.find(x=>x._bossOrb===e&&!x.fromPlayer&&!x.dead);
 a.aim(e,.52);
 i.move.z=gap>(open?1.8:4)?.8:gap<1.25?-.5:0;
 if(open)a.fire(done(a),12);
 else a.fire(!!orb&&p.pos.distanceTo(orb.pos)<3.1);
}
function circle(a){
 const {e,p}=a;
 const rel=local(p,e.pos.clone().sub(p.pos)).setY(0);
 const pull=(rel.length()-7.5)*.55;
 rel.normalize();
 const dx=rel.x,dz=rel.z;
 rel.set(dx*pull+dz*3,0,dz*pull-dx*3);
 a.walk(p.pos.clone().add(world(p,rel)));
}
function avoidFlame(a){
 const {p,w}=a;
 let danger=0,turn;
 for(const s of w.ctx.elements?.surfaces?.()||[]){
  if(s.kind!=='flame')continue;
  const delta=local(p,p.pos.clone().sub(s.pos)).setY(0);
  const threat=delta.clone().addScaledVector(local(p,p.vel.clone()).setY(0),.19);
  const depth=s.r+1.42-threat.length();
  if(depth<=danger)continue;
  danger=depth;turn=delta.normalize();
 }
 if(!turn)return false;
 const side=turn.z;
 turn.z-=.55*turn.x;turn.x+=.55*side;
 a.walk(p.pos.clone().add(world(p,turn.multiplyScalar(2))));
 return true;
}
function outside(a,x){
 const {p,e}=a;
 const lane=x.pos.clone().sub(p.pos),to=e.pos.clone().sub(p.pos);
 const gap=to.length(),dist=lane.length();
 if(dist>10||gap<2.5)return false;
 // Keep the boss out of the line of fire while dispatching the swarm.
 return lane.angleTo(to)>.65+Math.asin(Math.min(.88,e.body.radius/gap));
}
function climb(a){
 const {e,p,frames,stats}=a;
 const success=stats.stamps.find(([f,,d,t])=>t!=null&&d>0&&f-t<95);
 if(success){
  if(frames-success[0]<62){
   a.walk(a.firstPos,.88);
   return true;
  }
  return false;
 }
 if(a.takeoff?.frame<frames-1&&p.grounded)a.takeoff=null;
 const columns=a.w.entities.filter(x=>live(x)&&x.shape==='pillar');
 if(!columns.length)return false;
 const route=columns.sort((x,y)=>y.part.props.h-x.part.props.h)[0];
 const ground=p.groundCollider?.original||p.groundCollider;
 if(p.grounded&&ground?.owner===route&&a.takeoff?.frame!==frames-1){
  if(a.spec.id==='star_hollow_moon'&&a.spec.shape==='column'){
   a.pillarAt??=frames;
   if(frames-a.pillarAt<15)return true;
  }
  a.takeoff={frame:frames,h:route.part.props.h};
  stats.columns.push([frames,a.takeoff.h,num(p.pos.distanceTo(route.pos))]);
  a.trace('on column',position(p.pos));
 }
 const launch=frames-(a.takeoff?.frame??-99)<95;
 const at=launch?e.pos:route.pos;
 if(!launch)a.aim(e,.77);
 const dist=a.walk(at,launch?.85:.83,.12);
 const gap=e.pos.distanceTo(p.pos);
 const wave=e.waves.some(w=>gap-w.r<3&&gap-w.r>.4);
 const stuck=frames-(a.progress??=frames)>9;
 if(!p.grounded||dist<(a.previous??1e6)-.025)a.progress=frames;
 a.previous=dist;
 const doJump=launch?frames===a.takeoff.frame:dist<=4.1||stuck||wave;
 a.jump(doJump,launch?14:29);
 if(p.state==='ledge'){
  a.i.move.x=a.i.move.z=0;
  a.i.jump.pressed=a.i.jump.held=true;
 }
 if(frames%15===0)a.trace('climb',num(dist),num(local(e,p.pos.clone().sub(e.pos)).y),ground?.owner?.part.type,p.state,launch);
 return true;
}
function drive(a){
 const {e,p,i,spec,frames}=a;
 if(spec.climb&&climb(a))return;
 if(e.pattern==='return_to_sender')return reflect(a);
 if(spec.wall&&!a.stats.walls){
  a.aim(e,.5);
  if(!e.charge)a.walk(a.firstPos.clone().setZ(-1.27),.74);
  else {
   a.fire(true);
   if(a.stats.braced>3){i.move.x=.98;a.jump(a.stats.braced<11,20)}
  }
  return;
 }
 if(spec.wall&&e.isOpen()){
  a.aim(e,.53);a.fire(true);
  a.strafe(e,161,.45,4,8);
  return;
 }
 const ready=done(a),giant=e.pattern==='climb_giant',machine=e.pattern==='machine_tender';
 const shell=e.pattern==='shell_game',shield=machine&&e.gens.some(live);
 const add=nearest(a,e.adds),guard=nearest(a,e.gens);
 const swarm=e.pattern==='swarm_mother';
 const flank=!ready&&!shell&&nearest(a,e.adds.filter(x=>outside(a,x)));
 const target=shield&&ready?guard:add&&shell&&!spec.reveal?add:flank||e;
 const h=target===e&&giant?.96:.53;
 a.aim(target,h);
 const dist=target.pos.distanceTo(p.pos);
 if((swarm||flank||spec.circle)&&!ready)circle(a);
 else if(e.pattern==='element_lock'&&ready)a.strafe(e,spec.period||141,spec.speed||.59,2.5,4.5);
 else if(dist>11)a.walk(target.pos,.96);
 else a.strafe(target,spec.period||157,spec.speed||.76,4.8,8);
 const rel=local(e,p.pos.clone().sub(e.pos));
 const phi=Math.atan2(rel.x,rel.z),r=Math.hypot(rel.x,rel.z);
 const wave=e.waves?.some(w=>r-w.r<3&&r-w.r>.3);
 const beam=e.beams?.some(b=>{
  const bearing=b.a+(b.a1-b.a)*Math.min(1,(b.t+.21)/b.dur);
  return Math.abs(Math.atan2(Math.sin(phi-bearing),Math.cos(phi-bearing)))<.23;
 });
 const threat=!!e.charge||!!e.suck||!!e.wind||!!e.orbitT||wave||beam;
 const nearAdd=add&&p.pos.distanceTo(add.pos)<2.2;
 const hazard=(e.pattern==='arena_wrecker'||e.pattern==='element_lock')&&avoidFlame(a);
 const hop=threat||nearAdd||hazard||frames%91===39;
 a.jump(hop,threat?23:15);
 const attack=target!==e&&dist<11&&(!flank||a.last===flank)||ready&&!shield&&!(e.invulnT>0)&&e.object3D.visible;
 const semi=a.w.ctx.equipment.active==='gallery_six';
 a.fire(attack,spec.repeat||(semi?11:0));
 a.last=target;
}
function observe(a){
 const {e,stats,frames,p}=a,r=round(a);
 const gen=e.gens.filter(live).length;
 if(gen){
  r.generators=Math.max(r.generators||0,gen);
  r.high=Math.max(r.high||0,e.hp);
  const ceiling=Math.floor(e.maxHp*(e.phases-e.phase+1)/e.phases);
  a.fail(e.hp<=ceiling,'generator restored earlier phase');
 }
 if(e.invulnT>0&&e.phase>1)r.stage=(r.stage||0)+1;
 if(e.cue&&e.T?.phase==='windup'){
  if(e.cue.angles?.every((yaw,i)=>e.lanes[i]?.mesh.visible)||e.limit?.mesh.visible)
   r.guided=(r.guided||0)+1;
 }
 for(const b of e.beams||[])if(b.mesh?.visible){
  r.rayFrames=(r.rayFrames||0)+1;
  a.fail(b.mesh.geometry.boundingSphere.radius>2,'short beam');
 }
 for(const w of e.waves||[])if(w.mesh?.visible)r.pulseFrames=(r.pulseFrames||0)+1;
 if(e.enrageT>0)r.rage=(r.rage||0)+1;
 if(e.orbitT>0)r.orbit=(r.orbit||0)+1;
 if(e.burrow){
  a.fail(e.noContact&&!e.object3D.visible,'burrow contact');
  r.under=(r.under||0)+1;
 }
 if(a.spec.wall&&e.isOpen()&&a.damage.at(-1)?.[0]===frames)stats.exposed++;
 if(e.charge){
  if(a.spec.wall&&e.ctx.combat.defenceOf(e)?.guard===3)stats.braced++;
  if(a.motion!==e.charge){a.motion=e.charge;a.origin=e.pos.clone()}
  r.travel=Math.max(r.travel||0,num(a.origin.distanceTo(e.pos)));
 }
 if(e.pattern==='shell_game'&&!e.object3D.visible&&live(e))r.hidden=(r.hidden||0)+1;
 if(e.pattern==='return_to_sender'&&a.w.entities.some(x=>x._bossOrb===e&&(x.fromPlayer||x.owner===p)))a.mark('reflected');
 if((e.dead||e.dying||a.phase&&a.phase!==e.phase)&&e.fronts){
  const left=e.fronts.some(m=>m.visible)||e.boundaries.some(b=>b.mesh.visible)||e.rays.some(m=>m.visible)||e.lanes.some(g=>g.mesh.visible)||e.mods.length>0;
  if(left)stats.cleanup=false;
 }
 if(a.phase!==e.phase){
  a.trace('stage',e.phase,e.hp);
  a.phase=e.phase;
 }
 if(frames%500===0)a.trace('test',e.hp,e.phase,e.modI,'gens',gen,'adds',e.adds.filter(live).length,'ready',done(a),position(e.pos),position(p.pos));
}
function verify(a){
 const {e,stats}=a;
 if(a.spec.wall){
  a.fail(stats.walls>0&&stats.braced>0&&stats.openings.some(x=>x[2]==='missed'),'no braced crash');
  a.fail(stats.exposed>0,'no damage in wall opening');
  a.fail(stats.blocked>0,'missed guard test');
  return;
 }
 if(a.spec.climb){
  a.fail(stats.columns.some(x=>x[1]>2&&x[2]>2),'no high column');
  a.fail(stats.stamps.some(([f,,d,t])=>t!=null&&d>0&&f-t<95),'no column stomp');
 }
 for(const [i,r] of stats.rounds.entries()){
  const phase=i+1;
  for(const id of unique(e.modules))a.fail(!!r.attacks[id],'phase '+phase+' missed '+id);
  if(phase>1)a.fail(r.stage>60,'short phase '+phase);
  if(e.pattern==='machine_tender'){
   a.fail(r.generators>=2+phase,'missing generators '+phase);
   a.fail(stats.openings.some(([,p,k])=>p===phase&&k==='devices'),'devices '+phase);
  }
  if(e.pattern==='shell_game')a.fail(r.trickster>=2&&r.hidden>=45,'shell trick '+phase);
  if(r.attacks.bullet_fan)a.fail(r.foe_bolt>=3+2*phase,'fan '+phase);
  if(r.attacks.homing_orb)a.fail(r.boss_orb>0,'orb '+phase);
  if(r.attacks.bullet_spiral)a.fail(r.foe_bolt>=10+phase*4,'spiral '+phase);
  if(r.attacks.enrage)a.fail(r.rage>10,'rage '+phase);
  if(r.attacks.shield_orbit)a.fail(r.orbit>10,'shield '+phase);
  if(r.attacks.surface_flood){
   const kind=e.pattern==='rising_tide'?'puddle':'flame';
   const n=3+phase+(phase>1&&['rising_tide','arena_wrecker'].includes(e.pattern)?6:0);
   a.fail(r.floors?.[kind]>=n,'flood '+phase);
   a.fail(r.aligned>=n,'floor aligned '+phase);
  }
  if(r.attacks.lob_barrage)a.fail(r.foe_lob>=2+phase,'barrage '+phase);
  if(r.attacks.laser_grid)a.fail(r.beams>=2,'grid '+phase);
  if(r.attacks.sweep_beam)a.fail(r.beams>0,'beam '+phase);
  if(r.attacks.floor_wave)a.fail(r.waves>=phase,'wave '+phase);
  if(r.attacks.charge_lane)a.fail(r.travel>1.5,'charge '+phase);
  if(r.attacks.burrow_erupt)a.fail(r.under>50,'burrow '+phase);
  if(r.attacks.laser_grid||r.attacks.sweep_beam)a.fail(r.rayFrames>=50,'beam visuals '+phase);
  if(r.attacks.slam_ring||r.attacks.floor_wave)a.fail(r.pulseFrames>=20,'pulse visuals '+phase);
  if(r.attacks.suction_bite||r.attacks.wind_push||r.attacks.arena_tilt)a.fail(r.pushes>=20,'wind '+phase);
  if(r.attacks.summon_adds)a.fail((r.swarm||r.fodder)>0,'adds '+phase);
 }
 if(e.pattern==='element_lock')a.fail(stats.openings.some(([,p,k])=>k==='lock'),'no element lock');
 if(a.spec.reveal)a.fail(stats.openings.some(([,p,k])=>k==='reveal'),'no light reveal');
 a.fail(!e._surfs?.size&&!a.w.ctx.elements.surfaces().some(s=>s.from===e),'stale floor');
 a.fail(stats.cleanup,'stale action or visible tell');
 if(e.pattern==='conductor')a.fail(stats.timing<.03,'off beat');
 if(e.pattern==='return_to_sender')a.fail(a.saw('reflected')&&stats.openings.some(([,p,k])=>k==='reflect'),'no return');
 a.fail(!e.adds.some(live)&&!e.gens.some(live),'surviving summons');
}
const special={
 champ_unbeaten_mascot:{gear:'champ_baseball_bat'},
 stomp_boss_mega_mungo:{period:120},
 volt_midnight_express:{period:138,speed:.7},
 gulch_overland_juggernaut:{period:105},
 tide_drowned_dreadnought:{period:114,circle:true},
};
export const core=Object.fromEntries(ids.map(id=>[id,{
 gear:'gallery_carbine',limit:9000,attach,drive,observe,verify,...special[id]
}]));
