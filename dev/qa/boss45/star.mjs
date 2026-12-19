import {live,num,local,up,world,position} from './drive.mjs';

const altitude=(a,v)=>(a.spec.shape==='moon'?v.length():Math.hypot(v.x,v.z))-16;
function ends(m,v){
 const geo=m.geometry;
 geo.computeBoundingBox();
 const b=geo.boundingBox;
 return [m.localToWorld(v.clone().set(0,0,b.min.z)),m.localToWorld(v.clone().set(0,0,b.max.z))];
}
function state(a){
 const {e,frames,p}=a;
 if(a.last!==e.state){
  a.trace(e.state,'hp',e.hp,'gap',num(p.pos.distanceTo(e.pos)),'alt',num(altitude(a,e.pos)));
  a.last=e.state;
 }
 if(frames%600===0)a.trace('player',position(p.pos),'boss',position(e.pos),e.state,e.hp);
}
export const star={
 star_vanguard_walker:{
  required:['idle','walk','crouch','leap','stun','pulse'],
  spawns:['star_enemy_bolt'],
  attach(a){Object.assign(a.stats,{volleys:0,pulsePeak:0,frozen:0,stunWithWave:0,hatch:0})},
  drive(a){
   const {e,p,frames}=a;
   const ring=e.waves.find(w=>w.on),d=e.pos.distanceTo(p.pos);
   a.aim(e,.71);a.strafe(e,160,.65,5.6,8.7);
   a.jump(ring&&d-ring.r<2.8&&d-ring.r>.4,20);
   a.fire(a.stats.pulsePeak>=3,12);
  },
  observe(a){
   state(a);
   const {e,stats}=a;
   stats.volleys=Math.floor((a.children.star_enemy_bolt??0)/3);
   if(e.state==='stun'&&e.rig.hatch?.rotation.x<-.5)stats.hatch++;
   for(const w of e.waves){
    if(!w.on||!w.m.visible)continue;
    a.remember('pulse');
    stats.pulsePeak=Math.max(stats.pulsePeak,num(w.r));
    if(e.state==='stun'&&live(e)){
     stats.stunWithWave++;
     if(a.lastR===w.r)stats.frozen++;
    }
    a.lastR=w.r;
   }
  },
  verify(a){
   const s=a.stats;
   a.fail(s.volleys>=1&&s.hatch>0,'missing fan or cockpit');
   a.fail(s.stunWithWave>0&&s.frozen===0&&s.pulsePeak>10.5,'interrupted shockwave');
  }
 },
 star_twin_tugs:{
  reward:'pair',pair:a=>a.e.hp<=0&&a.e.partner?.hp<=0,
  continues:a=>live(a.e.partner),
  required:['paired','tether','enraged'],
  spawns:['star_plasma_orb','star_tug_pax','star_enemy_bolt'],
  attach(a){
   Object.assign(a.stats,{solo:null,soloBolts:0,angle:0,maxGap:0,beamError:0,stale:0});
   a.spawned=x=>{if(a.stats.solo&&x.part.type==='star_enemy_bolt')a.stats.soloBolts++};
  },
  drive(a){
   const {e,p,frames,stats}=a;
   const lead=a.spec.rival?e.partner:e;
   const target=live(lead)?lead:live(e)?e:e.partner;
   a.aim(target,.45);a.strafe(target,195,.6,4.4,6.5);
   a.hop(92,39);
   a.fire(live(lead)?stats.angle>1.7:stats.soloBolts>=2);
  },
  observe(a){
   const {e,stats,frames}=a,pax=e.partner;
   if(!pax)return;
   stats.angle=num(e.ang);
   if(live(e)&&live(pax)){
    a.remember('paired');
    const gap=e.pos.distanceTo(pax.pos);
    stats.maxGap=Math.max(stats.maxGap,num(gap));
    if(gap>4&&e.beam?.visible){
     a.remember('tether');
     const [x,y]=ends(e.beam,e.pos);
     const distance=(t,point)=>point.distanceTo(t.pos.clone().addScaledVector(up(t),t.body.height*.5));
     const error=num(Math.max(distance(e,x),distance(pax,y)));
     if(error>stats.beamError){
      stats.beamError=error;
      a.trace('tether residual',error,num(distance(e,x)),num(distance(pax,y)),num(gap),e.hp,pax.hp);
     }
    }
   }else if(live(e)||live(pax)){
    a.remember('enraged');
    stats.solo??=live(e)?'Pollux':'Pax';
    if(e.beam?.visible&&e.beam.parent)stats.stale++;
   }
   if(frames%180===0)a.trace('pair',e.hp,pax.hp,stats.angle,stats.soloBolts);
  },
  verify(a){
   const s=a.stats;
   a.fail(s.angle>1.7&&s.maxGap>6&&s.beamError<.25,'tether does not join both bodies');
   a.fail(s.stale<3,'orphan beam');
   a.fail(s.soloBolts>=2&&s.solo===(a.spec.rival?'Pollux':'Pax'),'orphan attack');
  }
 },
 star_admiral_quasar:{
  limit:6500,
  required:['wait','hover','land','sweep','tired','flee','ship','windup','charged'],
  spawns:['star_blip','star_enemy_bolt','star_plasma_orb'],
  attach(a){
   const {e,stats}=a;
   Object.assign(stats,{blocked:0,sweeps:0,completeSweeps:0,drones:[],shipFrames:0,shipFire:0,return:0,beamGap:0,alt:[100,-100]});
   a.wave=-1;
   const deflect=e.deflect;
   e.deflect=function(...args){stats.blocked++;return deflect.apply(this,args)};
   a.spawned=x=>{
    if(x.part.type==='star_blip')stats.drones[a.wave]=(stats.drones[a.wave]||0)+1;
    if(e.state==='flee'&&x.part.type==='star_plasma_orb')stats.shipFire++;
   };
  },
  drive(a){
   const {e,stats,frames,p}=a;
   const drone=e.drones.filter(live).sort((b,c)=>b.pos.distanceTo(p.pos)-c.pos.distanceTo(p.pos))[0];
   const target=e.state==='hover'&&drone?drone:e;
   a.aim(target,.53);
   a.strafe(e,a.spec.period||170,a.spec.speed||.67,4,7.5);
   let fire=target===drone||e.state==='hover'&&!stats.blocked||e.state==='land'&&(e.hp>2||stats.return)
    ||e.state==='tired'&&stats.return;
   if(e.state==='sweep'){
    const rel=local(e,p.pos.clone().sub(e.pos));
    const xz=Math.atan2(rel.x,rel.z)-e.yaw,phi=Math.atan2(Math.sin(xz),Math.cos(xz));
    a.jump(e.stateT>.22&&phi<.55&&phi>-.12,22);
    fire=stats.blocked<2&&e.stateT>1&&e.stateT<1.7;
   }else a.hop(92,42);
   a.fire(fire);
  },
  observe(a){
   const {e,stats}=a,s=e.state;
   if(a.last!==s){
    if(s==='hover'){a.wave++;stats.drones[a.wave]=0}
    if(s==='sweep')stats.sweeps++;
    if(s==='tired'&&a.last==='sweep')stats.completeSweeps++;
    if(s==='tired'&&a.last==='flee')stats.return++;
   }
   state(a);
   if(s==='sweep'&&e.rig.beam?.visible){
    const armed=e.stateT>.6;
    a.remember(armed?'charged':'windup');
    const beam=e.rig.beam;
    let tip;
    if(beam.name==='sweepBeam'){
     const attr=beam.geometry.attributes.position;
     const start=beam.geometry.drawRange.count/48*8;
     tip=e.pos.clone().set(0,0,0);
     for(let j=0;j<8;j++)tip.add(e.pos.clone().fromBufferAttribute(attr,start+j));
     beam.localToWorld(tip.multiplyScalar(.125));
    }else tip=ends(beam,e.pos)[1];
    stats.beamGap=Math.max(stats.beamGap,num(Math.abs(altitude(a,tip)-.55)));
   }
   if(s==='flee'&&e.rig.ship?.visible){
    a.remember('ship');stats.shipFrames++;
    if(e.stateT>1.7){
     const h=num(altitude(a,e.pos));
     stats.alt[0]=Math.min(stats.alt[0],h);stats.alt[1]=Math.max(stats.alt[1],h);
    }
   }
  },
  verify(a){
   const s=a.stats;
   a.fail(s.blocked>=1&&s.completeSweeps>0,'deflector or sweep');
   a.fail(s.drones.every(n=>n<=2)&&s.drones.some(n=>n===2),'drone dispatch');
   a.fail(s.shipFrames>400&&s.shipFire>4&&s.return>=1,'ship cycle incomplete');
   a.fail(s.beamGap<.35,'sweep height');
   a.fail(s.alt[0]>3.8&&s.alt[1]<6.2,'ship altitude outside orbit');
  }
 }
};
