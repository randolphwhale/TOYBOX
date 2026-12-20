import {live,num,position,unique} from './drive.mjs';
const drills=['blast','drill','medicine'],events=['sprint','shotput','javelin','discus'];
const assistants='champ_dodge_baller',polo='champ_dodge_shot',lob='champ_shot_lob';
const hurdle='champ_hurdle_roll',spear='champ_javelin',disc='champ_discus_shot';
function attach(a){
 const {e,stats}=a;
 Object.assign(stats,{rounds:[[],[]],shots:[{},{}],windows:[],damageIn:[],projectiles:[],rings:0,poseLengths:[],roster:0});
 a.pals=[];
 a.list=[];a.rally=[];
 if(a.spec.counter)stats.returns=[];
 a.spawned=x=>{
  const id=x.part.type,phase=+(!!e._angry||!!e.phase2);
  if(id===assistants)a.pals.push(x);
  if([assistants,polo,lob,hurdle,spear,disc].includes(id)){
   const shots=stats.shots[phase];shots[id]=(shots[id]||0)+1;
   a.trace('shot',id,phase,position(x.pos));
   if(a.spec.counter&&(id===spear||id===disc))a.rally.push({x,id,phase});
   if(id===spear||id===lob)a.list.push({x,id,phase,dist:Infinity,frame:a.frames});
  }
 };
}
function observe(a){
 const {e,stats,frames,p}=a;
 const phase=+(!!e.phase2||!!e._angry);
 if(e.state!==a.last){
  if([...events,...drills].includes(e.state)){
   a.lastEvent=e.state;stats.rounds[phase].push(e.state);
  }
  a.trace('state',e.state,phase,e.hp,a.w.game.hearts,num(p.pos.distanceTo(e.pos)));
  a.last=e.state;
 }
 if(e.drillTeam)stats.roster=Math.max(stats.roster,e.drillTeam.filter(live).length);
 if(e.ring?.visible||e.siren?.visible)stats.rings++;
 if((e.vuln>0||e.pose>0)&&!a.open){
  a.open=[frames,phase,e.hp,a.lastEvent];
  stats.windows.push(a.open);
  if(e.pose>0)stats.poseLengths.push([phase,num(e.pose)]);
  a.trace('open',a.open.join(','));
 }
 if(!(e.vuln>0||e.pose>0))a.open=null;
 for(const r of a.rally)if(!r.credited&&r.x.fromPlayer&&r.x.owner===p&&!e.issued.has(r.x)){
  r.credited=true;
  stats.returns.push([frames,r.id,r.phase,e.state]);
  a.trace('returned',r.id,e.state,e.hp);
 }
 if(a.damage.at(-1)?.[0]===frames)stats.damageIn.push(a.open?.[3]??'closed');
 for(const r of a.list)if(r.x.alive!==false){
  const center=a.w.gravity.aimPoint(p,p.body.height*.5,p.pos.clone());
  r.dist=Math.min(r.dist,center.distanceTo(r.x.pos));
 }
}
function supply(a){
 const {p,w}=a;if(w.game.hearts>=3)return false;
 const box=w.entities.filter(x=>x.part.type==='watch_supplies'&&x.ready)
  .sort((u,v)=>u.pos.distanceTo(p.pos)-v.pos.distanceTo(p.pos))[0];
 if(!box)return false;a.walk(box.pos);return true;
}
function verify(a,acts){
 const {stats,e,spec}=a;
 stats.maxHP=e.maxHp;
 a.fail(a.saw('hud'),'missing HUD');
 a.fail(e.maxHp===(spec.props?.hp??(e.drillTeam?6:8)),'starting health');
 stats.projectiles=a.list.map(r=>[r.phase,r.id,num(r.dist)]);
 for(const [i,r]of stats.rounds.entries())a.fail(acts.every(k=>r.includes(k)),'missing '+i+' '+acts.filter(k=>!r.includes(k)));
 a.fail(a.children.champ_trophy===1,'trophy count');
 if(!a.spec.counter)a.fail(!stats.damageIn.includes('closed'),'outside window');
}
export const champ={
 champ_coach_klaxon:{
  required:['wait','walk',...drills],spawns:[assistants,polo,lob,'champ_trophy'],
  gear:'gallery_carbine',reward:'champ_trophy',attach,observe,
  drive(a){
   const {e,p,stats}=a;
   const d=p.pos.distanceTo(e.pos);
   const minion=a.pals.find(x=>live(x)&&p.pos.distanceTo(x.pos)<14);
   // Wait for a ball in each drill before retiring the athletes.
   const round=+!!e._angry,shots=stats.shots[round];
   const pal=minion&&shots[polo]?minion:null;
   const enough=stats.rounds[round].includes('medicine');
   const target=round?0:e.maxHp*.5;
   const ready=a.open&&round===a.open[1]&&(enough?e.hp>target:e.hp>a.open[2]-1&&e.hp>target+1);
   a.aim(pal||e);
   if(!supply(a)){
    if(pal&&p.pos.distanceTo(pal.pos)>7)a.walk(pal.pos);
    else if(d>7.3)a.walk(e.pos);
    else if(e.state==='medicine'||pal)a.strafe(e,88,.79,3.8,7);
   }
   a.jump(!!e._b&&Math.abs(d-e.ringT*9-2.8)<.92||
    e.state==='medicine'&&e.stateT>.48&&e.stateT<.76);
   a.fire(!!pal&&!a.open||!!ready,12);
  },
  verify(a){
   verify(a,drills);
   a.fail(a.stats.rings>0,'missing live shockwave');
   const cap=a.spec.props?.drillCap??3;
   a.fail(a.stats.roster===Math.min(3,cap),'team limit');
   for(const [i,shots]of a.stats.shots.entries())
    a.fail(shots[assistants]>=Math.min(2+i,cap)&&shots[polo]&&shots[lob]>=3+i,'drill or medicine');
   a.fail(!a.pals.some(live),'leftover players');
   a.stats.stars=a.w.game.stars;a.fail(a.stats.stars===1,'trophy star');
  }
 },
 champ_grand_champion:{
  required:['intro',...events,'pose'],spawns:[hurdle,lob,spear,disc,'champ_trophy'],
  gear:'gallery_prism',attach,observe,
  drive(a){
   const {e,p}=a,d=p.pos.distanceTo(e.pos);
   a.aim(e);
   if(a.spec.counter&&(e.state==='discus'||e.state==='javelin')){
    const center=a.w.gravity.aimPoint(p,p.body.height*.5,p.pos.clone());
    const near=a.rally.filter(r=>r.x.alive&&r.x.owner===e)
      .some(r=>r.x.pos.distanceTo(center)<2.52);
    if(e.stateT<.53&&d>6.2)a.walk(e.pos);
    else if(e.stateT<.53&&d<4)a.i.move.z=-.68;
    a.fire(near);
    if(near)a.trace('swing',e.state,num(d));
    return;
   }
   if(!supply(a)){
    if(d>8.9)a.walk(e.pos);
    else if(!a.open&&e.state!=='sprint')a.strafe(e,148,.85,3.2,7);
    else if(a.open&&d>5.7)a.walk(e.pos,.75);
   }
   a.jump(e.state==='sprint'&&e.stateT>.51&&e.stateT<1.4&&d<6.9||
    e.state==='shotput'&&e.stateT>.61&&e.stateT<.82||
    e.state==='discus'&&e.stateT>.87&&e.stateT<1.2);
   a.fire(!a.spec.counter&&!!a.open&&e.hp===a.open[2],18);
  },
  verify(a){
   verify(a,events);
   for(const [i,s]of a.stats.shots.entries()){
    a.fail(s[hurdle]>0,'no hurdles '+i);
    a.fail(s[lob]>=(i?4:3)&&s[spear]>=(i?3:1)&&s[disc]>=(i?7:5),'event shots '+i);
   }
   const time=a.spec.props?.poseTime??2.4;
   for(const [phase,remaining]of a.stats.poseLengths)a.fail(Math.abs(remaining-time*(phase?.75:1))<.02,'pose duration');
   if(a.spec.counter){
    a.fail(a.stats.returns.length===a.damage.length,'non-return damage');
    a.fail(unique(a.stats.returns.map(r=>r[1])).length===2,'missing event return');
    a.fail(a.stats.returns.some(r=>r[3]!=='pose'),'missed counter timing');
   }else a.fail(unique(a.stats.damageIn).length===4,'all poses');
  }
 }
};
