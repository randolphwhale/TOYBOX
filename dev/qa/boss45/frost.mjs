import {live,num,local,up,world,position} from './drive.mjs';

const phase=(e)=>e.phase2?2:1;
const round=a=>a.stats.rounds[phase(a.e)-1];
const altitude=(a,v)=>(a.spec.shape==='moon'?v.length():Math.hypot(v.x,v.z))-16;
const icicle='frost_icicle_fall';
const roller='frost_avalanche_roller',imp='frost_snowball_imp';

function attach(a){
 const {e,stats}=a;
 stats.rounds=[1,2].map(()=>({states:{},spawns:{},rings:[],launches:0}));
 stats.misses=[];stats.heat=[];stats.guards=0;
 stats.markFloor=0;stats.trailFloor=0;stats.trailMotion=0;stats.stale=[];
 stats.wrongCover=0;stats.chargeRuns=[];
 a.foes=new Set();
 a.spawned=x=>{
  const type=x.part.type,r=round(a);
  if(x.isEnemy)a.foes.add(x);
  if(![roller,imp,icicle,'frost_snowball_big'].includes(type))return;
  r.spawns[type]=(r.spawns[type]||0)+1;
  if(type===icicle){
   const impact=x.impact;
   x.impact=function(victim,point,...rest){
    const at=point&&world(this,point.clone());
    const marks=e.marks||e.sky?.marks;
    const m=marks?.find(m=>m.shot===this);
    if(at&&m?.mark&&!victim)stats.misses.push(num(at.distanceTo(m.mark.pos)));
    return impact.call(this,victim,point,...rest);
   };
  }
 };
 if(e.ringsP){
  const emit=e.ringsP.emit;
  e.ringsP.emit=function(x,y,z,speed,max,...args){
   round(a).rings.push([e.state,speed,max]);a.trace('pulse',e.state,speed,max);
   return emit.call(this,x,y,z,speed,max,...args);
  };
 }
 if(e.wave){
  const wave=e.wave;
  e.wave=function(gap,low){
   const r=round(a);r.waves??=[];r.waves.push([gap,low]);
   return wave.call(this,gap,low);
  };
 }
 if(e.heatJoint){
  const heat=e.heatJoint;
  e.heatJoint=function(at,amount){
   const count=e.joints.filter(j=>j.melted).length,old=e.hp;
   const result=heat.call(this,at,amount);
   if(result&&e.hp<old){
    const melted=e.joints.filter(j=>j.melted).length>count;
    stats.heat.push([a.frames,num(old-e.hp),melted,e.state]);
    a.trace('heat',num(e.hp),e.joints.map(x=>x.heat));
   }
   return result;
  };
 }
 const hit=e.onHit;
 e.onHit=function(x,...args){
  const old=e.hp,res=hit.call(this,x,...args);
  if(old===e.hp&&x?.from===a.p)stats.guards++;
  return res;
 };
}

function observe(a){
 const {e,p,stats,frames,alive}=a;
 const r=round(a),s=e.state;
 if(a.last!==s){
  a.trace('mode',phase(e),s,num(e.hp),num(e.pos.distanceTo(p.pos)));
  r.states[s]=(r.states[s]||0)+1;
  a.last=s;
 }
 if(!alive)return;
 if(e.phase2)a.mark('rage');
 if(s==='charge'){
  if(!a.rush){
   a.rush=e.pos.clone();stats.chargeRuns.push(0);
  }
  const len=stats.chargeRuns.length;
  stats.chargeRuns[len-1]=Math.max(stats.chargeRuns[len-1],num(a.rush.distanceTo(e.pos)));
 }else a.rush=null;
 if(s==='flop'&&e._j&&!e.body.grounded)r.launches++;
 if(s==='crown'&&e._cm?.visible)r.crown=(r.crown||0)+1;
 if(s==='breath'&&e.breath?.visible)r.breath=(r.breath||0)+1;
 if(s==='beam'&&e._beam?.visible)r.beam=(r.beam||0)+1;
 for(const x of e.marks||e.sky?.marks||[]){
  if(!x.alive||!x.mesh?.visible)continue;
  const at=x.ring?.site||x.mesh.position;
  stats.markFloor=Math.max(stats.markFloor,num(Math.abs(altitude(a,at))));
  r.markFrames=(r.markFrames||0)+1;
 }
 for(const t of e.trail||[]){
  if(!t.alive||!t.m.visible)continue;
  stats.trailFloor=Math.max(stats.trailFloor,num(Math.abs(altitude(a,t.m.position))));
  const site=t.mark||t;
  if(a.lifetime.has(site))stats.trailMotion=Math.max(stats.trailMotion,num(t.m.position.distanceTo(a.lifetime.get(site))));
  else a.lifetime.set(site,t.m.position.clone());
  r.trailFrames=(r.trailFrames||0)+1;
 }
 if(e.breath?.visible&&s!=='breath')stats.wrongCover++;
 if(frames%600===0)a.trace('players',position(e.pos),position(p.pos),e.hp);
}

function verify(a){
 const {e,stats,spec}=a;
 for(const [idx,r] of stats.rounds.entries()){
  for(const s of spec.modes[idx])a.fail(r.states[s]>0,'phase '+(idx+1)+' '+s);
 }
 for(const [name,o] of [['beam',e._beam],['crown',e._cm],['breath',e.breath]])if(o?.visible)stats.stale.push(name);
 for(const x of [...e.marks||[],...e.sky?.marks||[],...e.ringsP?.rings||[],...e.trail||[],...e.waves||[]]){
  if((x.mesh||x.m||x.g)?.visible)stats.stale.push('attack');
 }
 a.fail(stats.wrongCover===0&&!stats.stale.length,'stale attack');
 a.fail(stats.markFloor<.23,'detached icicle warning');
 a.fail(stats.trailFloor<.21,'detached aurora trail');
 a.fail([...a.foes].every(x=>!live(x)),'living minions');
 a.fail(a.saw('rage')&&a.saw('hud'),'late bar or missing second half');
}

function orbit(a,radius=7,speed=.71){
 const {e,p}=a;
 const v=local(p,e.pos.clone().sub(p.pos)).setY(0);
 const ds=v.length()-radius;
 v.normalize();const {x,z}=v;
 const drift=Math.max(-3,Math.min(3,ds));
 v.set(x*drift+z,0,z*drift-x);
 a.walk(p.pos.clone().add(world(p,v)),speed,.06);
}
function dodge(a,period=83){
 const {e,p}=a;
 const d=e.pos.distanceTo(p.pos);
 const wave=e.ringsP?.rings.some(w=>w.alive&&d-w.r>.45&&d-w.r<3);
 a.jump(wave||a.frames%period===38,21);
}
function aimAtFoe(a){
 const {e,p}=a;
 const foe=[...a.foes].filter(x=>live(x)&&x.pos.distanceTo(p.pos)<11)
  .sort((a,b)=>a.pos.distanceTo(p.pos)-b.pos.distanceTo(p.pos))[0];
 return foe&&foe.pos.clone().sub(p.pos).angleTo(e.pos.clone().sub(p.pos))>.57?foe:null;
}
const mini={gear:'gallery_carbine',reward:'frost_aurora_shard'};
const shared={limit:7800,attach,observe};
export const frost={
 frost_grandmother_glacier:{
  ...shared,gear:'frost_ember_lantern',limit:10500,
  modes:[['slam','rain','breath','summon'],['slam','rain','breath','roll']],
  drive(a){
   const {e,p,frames}=a,r=round(a);
   const ready=e.phase2?!!r.spawns.frost_snowball_big&&r.rings.some(([s])=>s==='slam'):r.spawns[imp]>=2;
   const foe=aimAtFoe(a);
   const point=e.sunTarget(p.pos);
   if(foe)a.aim(foe,.53);
   else if(point)a.look(point);
   else a.aim(e);
   if(ready) a.strafe(e,154,.56,3.1,5.8);
   else orbit(a,7.5,.82);
   dodge(a);
   a.fire(!!foe||ready,22);
  },
  verify(a){
   verify(a);
   const {stats,e}=a;
   a.fail(e.joints.every(j=>j.melted&&!j.node.visible)&&stats.heat.filter(x=>x[2]).length===4,'melt four joints');
   a.fail(stats.rounds.every((r,i)=>r.breath>45&&r.spawns[icicle]>=(i===0?6:9)&&r.rings.some(([s])=>s==='slam')),'ice cycle');
   a.fail(stats.rounds[0].spawns[imp]>=2&&stats.rounds[1].spawns.frost_snowball_big>=3,'summon and roll');
   a.fail(stats.misses.length>=7&&Math.max(...stats.misses)<.35,'rain accuracy');
  }
 },
 frost_chief_yodelmop:{
  ...shared,...mini,
  modes:[['horn','flop','summon','winded'],['horn','flop','summon','winded']],
  drive(a){
   const {e}=a,r=round(a),foe=aimAtFoe(a);
   const ready=r.spawns[e.phase2?roller:imp]>=2&&r.rings.some(x=>x[0]==='horn');
   a.aim(foe||e,.54);orbit(a,7,.86);dodge(a,91);
   a.fire(!!foe||ready&&e.state==='winded');
  },
  verify(a){
   verify(a);
   const [first,second]=a.stats.rounds;
   a.fail(first.rings.filter(x=>x[0]==='horn').length>=2&&second.rings.filter(x=>x[0]==='horn').length>=3,'echo counts');
   a.fail([first,second].every(r=>r.launches>=25&&r.rings.some(x=>x[0]==='flop')),'flop');
   a.fail(first.spawns[imp]>=2&&second.spawns[roller]>=2&&second.spawns[icicle]>=4,'flop icicles and summons');
  }
 },
 frost_cornice_king:{
  ...shared,...mini,
  modes:[['avalanche','crown','slump'],['avalanche','crown','slump']],
  drive(a){
   const {e}=a,r=round(a);
   const ready=r.crown>45&&(r.waves?.length||0)>=(e.phase2?4:3);
   a.aim(e,.57);
   const {p}=a,d=e.pos.distanceTo(p.pos);
   const first=e.waves.filter(w=>w.alive&&w.d<d+.95&&w.tracks).sort((x,y)=>y.d-x.d)[0];
   if(first){
    const j=Math.min(first.tracks[0].length-1,5);
    const l=first.tracks[first.gap][j].pos,r=first.tracks[first.gap+1][j].pos;
    const at=l.clone().lerp(r,.5);
    a.walk(at,.96,.12);
   }else orbit(a,7.5,.88);
   const wake=e.waves.some(w=>w.alive&&w.delay<=0&&w.d<d+.4&&
    (w.bars||[]).some(ball=>ball.visible&&ball.position.distanceTo(p.pos)<w.speed*(a.spec.lead??.59)));
   a.jump(wake,a.spec.hold??15);
   a.fire(ready&&e.state==='slump');
  },
  verify(a){
   verify(a);
   a.fail(a.stats.rounds.every((r,i)=>r.crown>85&&r.waves?.length>=3+i&&r.waves.some(w=>w[1])),'alternating wave and crown');
  }
 },
 frost_aurora_stag:{
  ...shared,gear:'gallery_carbine',
  modes:[['aim','charge','dazed'],['aim','charge','dazed','beam','stars']],
  drive(a){
   const {e,p,frames}=a,r=round(a);
   const ready=!e.phase2||r.beam>65&&r.spawns[icicle]>=4&&r.states.charge>0;
   a.aim(e,.53);
   if(e.pos.distanceTo(p.pos)>10)a.walk(e.pos,.97);
   else a.strafe(e,185,.78,4.5,7.4);
   a.jump(e.state==='charge'&&e.pos.distanceTo(p.pos)<5||frames%81===46,21);
   a.fire(ready&&e.state==='dazed'||frames===50);
  },
  verify(a){
   verify(a);
   const s=a.stats;
   a.fail(s.guards>0,'missing deflection');
   a.fail(s.trailMotion<.04,'moving trail');
   a.fail(s.misses.length>=3&&Math.max(...s.misses)<.3,'star accuracy');
   a.fail(s.chargeRuns.length>=2&&s.chargeRuns.every(n=>n>4),'stuck charge');
   a.fail(s.rounds.every(r=>r.trailFrames>200)&&s.rounds[1].beam>80&&s.rounds[1].spawns[icicle]>=4,'antler attacks');
  }
 }
};
