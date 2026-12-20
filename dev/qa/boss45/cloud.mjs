import {live,num,position,unique,up} from './drive.mjs';
const squall='cloud_quartermaster_squall',captain='cloud_captain_petrel';
const exam='cloud_headmaster_nimbostratus',admiral='cloud_admiral_cumulo';
const cannon='cloud_cannonball',spark='cloud_spark_bolt',gale='cloud_gale_slash';
const hands=['cloud_gale_corsair','cloud_kite_sniper','cloud_storm_petrel'];
const focus=a=>a.spec.id===captain?a.e.envs:a.e.engines;
const round=a=>+(a.e.hp<=a.e.maxHp*.5);
const needed=a=>a.spec.acts.filter(x=>!a.stats.rounds[round(a)].includes(x));
const deck=a=>a.e.phase==='convoy'||a.e.phase==='fortress';
const ally=x=>hands.includes(x.part.type);
function attach(a){
 const {stats,e}=a;
 Object.assign(stats,{rounds:[[],[]],shots:[{},{},{}],calls:[],anchors:[],bars:[],
  callsAlive:0,grades:[],winds:0,lands:[],role:e.bossName,marks:0,deckHits:[]});
 a.helpers=[];
 a.spawned=x=>{
  const id=x.part.type,side=deck(a)?0:round(a)+1;
  if(ally(x)){
   a.helpers.push(x);
   stats.calls.push([a.frames,side,id]);
  }
  if(id==='cloud_fx'||[cannon,spark,gale].includes(id)){
   const name=id==='cloud_fx'?x.part.props.kind:id;
   const shots=stats.shots[side];
   shots[name]=(shots[name]||0)+1;
   a.trace('shoot',name,side,position(x.pos));
  }
 };
}
function observe(a){
 const {w,spec,e,frames,p,stats}=a;
 const state=e.state,phase=round(a),d=e.pos.distanceTo(p.pos);
 if(a.last!==state||a.trial!==e.trial){
  a.trace('state',state,e.phase??e.trial,phase,e.hp,w.game.hearts,num(d),position(e.pos));
  a.last=state;a.trial=e.trial;
 }
 if(e.trial!=null)a.remember('trial.'+e.trial);
 if(spec.id===exam){
  stats.winds=Math.max(stats.winds,e.windN||0);
  stats.grades=[...e.grades];
 }
 const action=({slash:e.combo===3,guard:true,riposte:e._rip,cleave:e._c,gale:e._g,
  thunder:e._t,lunge:e._l,volley:e._v,leap:e.stateT>.26})[state];
 if(action&&!stats.rounds[phase].includes(state))stats.rounds[phase].push(state);
 const bar=w.ctx.bossBar?.state;
 if(bar?.visible&&bar.name!==stats.bars.at(-1)?.[1])stats.bars.push([frames,bar.name,bar.max]);
 if(deck(a)){
  const left=focus(a).filter(live).length;
  if(left&&stats.anchors.at(-1)?.[1]!==left){stats.anchors.push([frames,left]);a.trace('anchors',left)}
  if(e.hp!==e.maxHp)stats.deckHits.push(frames);
 }
 if(e.bombs?.some(b=>b.ring.mesh.visible)||e.marks?.length)stats.marks++;
 if(frames%270===0)a.trace('where',position(p.pos),num(d),w.game.hearts,needed(a),e.markers?.map(m=>+m.lit));
}
function supplied(a){
 const {p,w,spec}=a;
 const supply=w.game.hearts<3,edge=spec.shape==='column'&&Math.abs(p.pos.y)>10;
 if(supply||edge){
  const box=w.entities.filter(x=>x.part.type==='watch_supplies'&&x.ready)
   .sort((u,v)=>p.pos.distanceToSquared(u.pos)-p.pos.distanceToSquared(v.pos))[0];
  if(box){a.walk(box.pos);return true}
  if(edge){a.walk(a.firstPos);return true}
 }
 return false;
}
function visit(a){
 const {e,spec,p}=a;
 if(spec.id!==exam||e.trial>=2)return false;
 const mark=e.trial===0?e.markers[e.next]:e.markers.find(m=>!m.lit);
 a.fire(false);
 if(mark){
  const len=a.walk(mark.pos,1,.02);
  a.jump(!e.trial&&len<2.6,4);
 }
 return true;
}
function board(a){
 const {e,p,spec}=a;
 if(!deck(a))return false;
 const list=focus(a).filter(live);
 const rival=list.sort((u,v)=>u.pos.distanceToSquared(p.pos)-v.pos.distanceToSquared(p.pos))[0];
 const exposed=!!a.stats.shots[0][cannon];
 a.aim(rival||e);
 if(!supplied(a)){
  if(rival&&p.pos.distanceTo(rival.pos)>10.3)a.walk(rival.pos);
  else if(rival)a.strafe(rival,144,.5,5,9);
 }
 a.hop(88);
 a.fire(exposed&&!!rival,12);
 return true;
}
function drive(a){
 const {e,p,spec,w,stats}=a;
 if(visit(a)||board(a))return;
 const d=p.pos.distanceTo(e.pos),need=needed(a);
 const near=spec.id===captain?'lunge':spec.id===squall?'slash':'cleave';
 const far=spec.id===captain?'volley':'gale';
 const helper=a.helpers.filter(live).sort((u,v)=>p.pos.distanceToSquared(u.pos)-p.pos.distanceToSquared(v.pos))[0];
 const target=helper||e;
 const guard=e.state==='guard',close=need.includes(near)||(spec.id===squall&&(need.includes('guard')||need.includes('riposte')));
 a.aim(target);
 if(!supplied(a)){
  if(helper&&p.pos.distanceTo(helper.pos)>8)a.walk(helper.pos);
  else if(close&&!helper){
   if(d>2.3)a.walk(e.pos,1,1.55);
   else if(e.state===near||e.state==='riposte')a.strafe(e,110,.72,1.8,3.3);
  }else if(need.length){
   a.strafe(target,175,.78,7.9,10.1);
  }else if(spec.id===captain){
   a.strafe(e,174,.94,1.35,3);
  }else a.strafe(target,159,.71,3.5,7);
 }
 a.jump(e.state==='riposte'||e.state==='slash'&&e.stateT<.23||
  e.state==='lunge'&&e.stateT>.16&&e.stateT<.47||
  e.state==='cleave'&&e.stateT>.25&&e.stateT<.52||
  e.state==='gale'&&e.stateT>.38&&e.stateT<.73);
 const ready=!!helper||guard||!need.length;
 a.fire(ready,12);
}
function verify(a){
 const {stats,spec}=a;
 for(const [i,row]of stats.rounds.entries())for(const k of spec.acts)a.fail(row.includes(k),'missing '+i+' '+k);
 a.fail(!stats.deckHits.length,'bypassed cover');
 stats.callsAlive=a.helpers.filter(live).length;
 if(spec.id===exam){
  a.fail(stats.grades.length>=2,'no examination grades');
  a.fail(stats.winds,'missing wind');
 }
 if([captain,admiral].includes(spec.id)){
  a.fail(stats.shots[0][cannon]>0,'no protected volley');
  a.fail(stats.anchors.length===(spec.id===admiral?4:3),'missing engine or envelope');
 }
}
const duel=['cleave','gale','thunder'];
const fight=(acts,required,spawns,extra={})=>({
 gear:'gallery_six',limit:5400,acts,required,spawns,attach,observe,drive,verify,...extra
});
export const cloud={
 [squall]:fight(['slash','gale','guard','riposte','leap'],['intro','duel','crouch'],[gale,hands[0]],{reward:'cloud_token'}),
 [exam]:fight(duel,['wait','trial.0','trial.1','trial.2','setup','trial'],['cloud_exam_marker',gale]),
 [captain]:fight(['lunge','volley'],['wait','intro','convoy','duel','taunt'],['cloud_convoy_sloop','cloud_petrel_envelope',cannon,hands[1]],{reward:'cloud_token'}),
 [admiral]:fight(duel,['wait','taunt','stalk'],['cloud_anvilhead','cloud_anvil_engine',spark,cannon,gale,hands[2]])
};
