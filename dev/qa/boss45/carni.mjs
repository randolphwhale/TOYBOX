import {createBeatClock} from '../../../src/audio/beat.js';
import {live,local,world,position,num,unique} from './drive.mjs';

const moves=['whip','hat','bombs','call'],cast=['carni_tin_drummer','carni_balloon_hound','carni_juggle_jack'];
function supply(a){
 const {w,p}=a;
 const box=w.entities.filter(s=>s.part.type==='watch_supplies'&&s.ready)
  .sort((x,y)=>x.pos.distanceTo(p.pos)-y.pos.distanceTo(p.pos))[0];
 if(box&&w.game.hearts<3){a.walk(box.pos);return true}
}
function tracking(a){
 if(a.e.state!==a.previous||a.frames%300===0){
  a.previous=a.e.state;
  const {e,p}=a;
  a.trace(e.round??e.phase??e.beats,e.state,e.act?.id||'',e.hp,num(e.pos.distanceTo(p.pos)),a.w.game.hearts,position(p.pos));
 }
}
const ringmaster={
 limit:12600,
 required:['hop','dash',...moves,'rundown'],
 spawns:['carni_confetti_bomb','carni_top_hat',...cast],
 attach(a){
  const {stats,e}=a;
  stats.acts=[[],[],[]];stats.jumps=[];stats.casts=[{},{},{}];stats.tipError=0;stats.maxDash=0;
  a.spawned=x=>{
   const id=x.part.type;
   if([...cast,'carni_top_hat','carni_confetti_bomb'].includes(id)){
    const phase=stats.casts[e.phase];phase[id]=(phase[id]??0)+1;
   }
  };
 },
 drive(a){
  const {p,e,stats}=a;
  const feet=p.pos.clone().sub(e.ringSites?.[2]||e.pos).applyQuaternion(e.stageQ?.clone().invert()||e.gravityFrame.inv);
  const delta=Math.atan2(-feet.z,feet.x)-e.handA;
  const gap=Math.atan2(Math.sin(delta),Math.cos(delta));
  const jump=feet.length()>1.1&&gap>0&&gap<.22+[.55,.8,1.1][e.phase]*.22;
  const acts=stats.acts[e.phase];
  const ready=moves.every(x=>acts.includes(x))&&(e.phase!==2||acts.includes('dash'));
  const wind=e.state==='rundown'&&ready;
  const enemy=!wind&&e.minions.find(x=>live(x)&&x.pos.distanceTo(p.pos)<14);
  a.aim(enemy||e);
  if(wind||e.state==='hop'){if(p.pos.distanceTo(e.pos)>4)a.walk(e.pos)}
  else if(!supply(a)&&p.pos.distanceTo(e.pos)>7)a.walk(e.pos);
  a.jump(jump||e.state==='whip'&&e.stateT>.34&&e.stateT<.6||
   e.state==='dash'&&e.stateT>.54&&e.stateT<.96&&p.pos.distanceTo(e.pos)<6,18);
  a.fire(wind||!!enemy,7);
 },
 observe(a){
  const {e,stats,frames}=a;
  if(e.state!==a.previous){
   if([...moves,'dash'].includes(e.state)){
    stats.acts[e.phase].push(e.state);
    if(stats.acts[e.phase].slice(-3).join()==='dash,dash,dash'){
     a.fail(false,'dash loop');a.spec.limit=frames+10;
    }
   }
   if(e.state==='hop')stats.jumps.push([frames,e.ring,0]);
  }
  if(e.state==='hop'){
   const j=stats.jumps.at(-1),center=e.pos.clone();
   if(a.spec.shape==='column')center.y=0;
   j[2]=Math.max(j[2],num(center.length()-16));
  }
  if(e.state==='dash')stats.maxDash=Math.max(stats.maxDash,num(e.stateT));
  if(e.clockPath){
   const tip=e.clockParts.tip.getWorldPosition(e.pos.clone());
   const end=e.clockPath.at(-1).clone().applyQuaternion(e.stageQ);
   stats.tipError=Math.max(stats.tipError,num(Math.abs(tip.distanceTo(end)-.38)));
  }
  tracking(a);
 },
 verify(a){
  const {stats}=a;
  for(let i=0;i<3;i++){
   const acts=stats.acts[i],phase=stats.casts[i];
   a.fail(moves.every(x=>acts.includes(x)),'incomplete acts '+i);
   a.fail(phase[cast[i]]>=2&&phase.carni_top_hat>0&&phase.carni_confetti_bomb>=3+i*2,'cast '+i);
  }
  a.fail(stats.tipError<.03,'clock tip');
  a.fail(stats.jumps.length===2&&stats.jumps.every(x=>x[2]>3.7),'ring hops');
  a.fail(a.e.minions.every(x=>!live(x)),'live troupe');
 }
};
const horse={
 required:['play','exposed'],spawns:['carni_cavalry_horse','carni_confetti_bomb'],
 attach(a){
  Object.assign(a.stats,{horses:[],winds:[],beats:[],maxFree:0,over:0,sources:[]});
  const key=a.e.w,wind=key.wind;
  key.wind=function(src){
   const ok=wind.apply(this,arguments);if(ok)a.stats.sources.push(src);return ok;
  };
  a.spawned=x=>{
   if(x.part.type==='carni_cavalry_horse'){
    a.stats.horses[x.slot]={states:[],drift:0,hp:x.maxHp,first:num(x.pos.distanceTo(a.e.pos))};
   }
  };
 },
 drive(a){
  const {p,e}=a;
  const h=e.horses.find(x=>live(x)&&x.state==='dizzy');
  a.aim(h||e);
  if(h&&p.pos.distanceTo(h.pos)>5)a.walk(h.pos);
  if(!h&&e.state==='exposed'&&a.spec.hand&&!e.w.over){
   const key=e.w.keyPos().clone();
   a.walk(key,.75,.74);
   a.i.action.held=key.distanceTo(p.pos)<2.051;
   a.i.action.pressed=a.i.action.held&&!a.holding;a.holding=a.i.action.held;
  }else if(!h&&e.state==='exposed'&&p.pos.distanceTo(e.pos)>6)a.walk(e.pos);
  a.jump(e.horses.some(x=>live(x)&&x.state==='charge'&&p.pos.distanceTo(x.pos)<2.9));
  a.fire(!!h||!a.spec.hand&&e.state==='exposed'&&!e.w.over&&!!a.children.carni_confetti_bomb,h?8:20);
 },
 observe(a){
  const {e,stats,frames}=a;
  tracking(a);
  if(stats.beats.length<e.beats)stats.beats.push(frames);
  if(e.windsDone>stats.winds.length)stats.winds.push(frames);
  if(e.w.over)stats.over++;
  stats.maxFree=Math.max(stats.maxFree,e.horses.filter(x=>live(x)&&!x.attached).length);
  for(const h of e.horses){
   if(!live(h))continue;
   const r=stats.horses[h.slot];
   if(h.state!==r.states.at(-1)){
    if(h.state==='eye'&&!r.release)r.release=e.beats;
    r.states.push(h.state);a.trace(h.slot,h.state,position(h.pos));
   }
   if(h.attached)r.drift=Math.max(r.drift,num(Math.abs(h.pos.distanceTo(e.pos)-2.7)));
  }
 },
 verify(a){
  const {e,stats}=a;
  a.fail(stats.horses.length===4&&e.down===4,'horse count');
  a.fail(stats.maxFree<=2,'release cap');
  for(const r of stats.horses){
   a.fail(['ride','eye','charge','dizzy'].every(x=>r.states.includes(x)),'horse states');
   a.fail(r.release>0&&r.release%3===0,'horse tempo');
   a.fail(r.drift<.2&&Math.abs(r.first-2.7)<.2,'horse position');
  }
  a.fail(stats.winds.length===3&&stats.over>0,'three winds and burst');
  a.fail(stats.horses.every(x=>x.hp===(a.spec.hand?2:1)),'horse health budget');
  a.fail(stats.sources.length>=3&&stats.sources.every(x=>x===(a.spec.hand?'hand':'hit')),'winding route');
  a.fail(!e.horses.some(live),'orphan horses');
 }
};
const maestro={
 required:['fight','stunned','phase2'],
 attach(a){
  const {w,e,stats}=a;
  w.ctx.beat??=createBeatClock(w.ctx);
  Object.assign(stats,{base:w.ctx.beat.bpm,tempi:[],gongs:[],offBeat:0,rings:[0,0,0],activeRings:0,dives:0,idleBaton:0});
  const strike=e.strike;
  e.strike=function(i,good){
   const before=e.rung;
   const result=strike.apply(this,arguments);
   stats.gongs.push([a.frames,e.phase,i,good,num(e.beatPos%e.sig)]);
   if(!good&&before&&!e.rung)stats.offBeat++;
   a.trace('gong',e.phase,i,good,before,e.rung);
   return result;
  };
 },
 drive(a){
  const {e,p,i,stats}=a;a.aim(e);
  if(e.gongs.length&&e.state==='fight'){
   const B=e.beatPos,sig=e.sig,bar=Math.floor(B/sig),beat=B-bar*sig;
   const miss=!stats.offBeat&&e.rung===1&&e._struck;
   const idx=(bar+(miss?0:beat>.34||e._struck?1:0))%4;
   const target=e.gongs[idx].obj.position;
   a.walk(target);
   if((miss?beat>.7&&beat<1.36:!e._struck&&(beat<.34||beat>sig-.19&&e.phase>0))&&target.distanceTo(p.pos)<1.95)i.action.pressed=true;
   const loc=local(e,p.pos.clone().sub(e.pos));
   const dot=Math.cos(e.batonA)*loc.x-Math.sin(e.batonA)*loc.z;
   const danger=dot>loc.length()*(a.spec.shape==='moon'?.62:.72)||e.ringR>=0&&Math.abs(loc.length()-e.ringR-3)<1.1;
   const guard=e.guard&&e.guard.until>B&&e.guard.gong.obj.position.distanceTo(p.pos)<e.guard.radius;
   if(a.w.game.hearts<3&&!miss&&beat>.45&&beat<2.6)supply(a);
   // The baton reverses on the third beat at Presto. Jump on
   // the reversal to clear the return and the following pulse.
   const reverse=e.phase===2&&beat>1.99&&beat<2.22;
   a.jump(!e.countingIn&&(reverse||danger&&!guard)&&a.frames>(a.jumpEnd??0)+38,e.phase===2?16:12);
   if(a.spec.trace&&a.frames%12===0)a.trace('clock',num(B),num(target.distanceTo(p.pos)),num(e.ringR),a.w.game.hearts,p.grounded);
  }
  a.fire(e.state==='stunned',8);
 },
 observe(a){
  const {e,stats,w}=a;tracking(a);
  if(e.state==='fight'&&a.p.isDiving)stats.dives++;
  if(live(e)&&e.state==='fight')stats.tempi[e.phase]=w.ctx.beat.bpm;
  if(e.ringR>=0&&e.ringR<a.radius){stats.rings[e.phase]++;if(!e._ringSafe)stats.activeRings++}
  a.radius=e.ringR<0?Infinity:e.ringR;
  if(e.state==='stunned'&&(e.baton.visible||e.rodMesh?.visible))stats.idleBaton++;
 },
 verify(a){
  const {stats,w}=a;
  a.fail(stats.tempi.join()==='96,132,168','tempo');
  a.fail(stats.offBeat>=1,'offbeat reset');
  for(let i=0;i<3;i++)a.fail(stats.gongs.filter(x=>x[1]===i&&x[3]).length>=a.e.need,'gongs '+i);
  a.fail(!stats.rings[0]&&stats.rings[1]&&stats.rings[2]&&stats.activeRings,'pulse schedule');
  a.fail(!stats.idleBaton,'stale baton');
  a.fail(!stats.dives,'action also dived');
  a.fail((stats.after=w.ctx.beat.bpm)===stats.base,'tempo reset');
 }
};
const auguri={
 props:{loot:'goal_star'},gear:'gallery_carbine',
 required:['deal','play','open','recover'],
 attach(a){Object.assign(a.stats,{hands:[],play:[],shuffle:0,cardError:0,orbError:0,markError:0,opened:[]})},
 drive(a){
  const {e,p}=a;a.aim(e);
  a.walk(e.pos,.73,5.65);
  const t=e.act?.t,id=e.act?.id,orb=.5+(p.pos.distanceTo(e.pos)-1.6)/7;
  a.jump((id==='left'||id==='right'||id==='hands')&&t>.76&&t<1.1||id==='orbs'&&t>orb-.297&&t<orb-.084);
  a.fire(e.state==='open'&&(a.spec.extended||e.round!==2||!e._openDmg),23);
 },
 observe(a){
  const {e,stats,frames}=a;
  if(e.round>stats.hands.length){
   stats.hands.push(e.hand.slice());stats.play.push([]);
   if(e.shuffle)stats.shuffle++;
  }
  if(e.act&&e.act!==a.lastAct){
   stats.play.at(-1).push(e.act.id);a.lastAct=e.act;a.trace('attack',e.act.id);
  }
  if(e.state==='open'&&e.state!==a.previous)stats.opened.push([frames,e.hp]);
  for(const c of e.cardObjs)if(c.visible){
   const point=local(e,c.getWorldPosition(e.pos.clone()).sub(e.pos));
   const h=e.state==='deal'&&e.stateT<1.5?7.74:e.state==='deal'&&e.shuffle?5.42:5.2;
   stats.cardError=Math.max(stats.cardError,num(Math.max(0,point.y-h,(e.shuffle&&e.state==='deal'?4.515:4.965)-point.y)));
  }
  for(const m of e.marks)if(m.visible){
   const point=m.getWorldPosition(e.pos.clone());if(a.spec.shape==='column')point.y=0;
   stats.markError=Math.max(stats.markError,num(Math.abs(point.length()-16)));
  }
  for(const o of e.orbs)if(o.on){
   const point=o.obj.getWorldPosition(e.pos.clone());
   stats.orbError=Math.max(stats.orbError,num(Math.max(0,point.distanceTo(e.pos)-7*o.t-2.46)));
  }
  tracking(a);
 },
 verify(a){
  const {stats}=a;
  a.fail(stats.shuffle>=1,'shuffle');
  a.fail(a.children.goal_star===1,'extra reward');
  a.fail(unique(stats.play.flat()).length===5,'all cards');
  a.fail(stats.cardError<.1&&stats.markError<.1&&stats.orbError<.1,'detached attacks');
  stats.hands.forEach((h,i)=>{
   const dealt=h.slice();if(stats.opened[i]?.[1]<=.34*a.e.maxHp)[dealt[0],dealt[h.length-1]]=[dealt.at(-1),dealt[0]];
   a.fail(dealt.join()===stats.play[i].join(),'card play '+i);
  });
 }
};
export const carni={
 carni_madame_auguri:auguri,
 carni_carousel_cavalry:horse,
 carni_maestro_metronome:maestro,
 carni_ringmaster_overwind:ringmaster
};
