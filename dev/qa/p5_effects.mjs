// Focused World scenarios for the clauses excluded by the generic walk-over sweep.
import { mkWorld, P, flat, registry, THREE } from '../A/movement.lib.mjs';
await registry.ensureAll();
let total=0, failures=0;
const V=(...a)=>new THREE.Vector3(...a);
function test(id,why,fn,{pos=[0,0,0],p0=[0,.05,0],props={},also=[],scale=[1,1,1],hz=60}={}){
 if(process.argv[2]&&!id.includes(process.argv[2]))return;
 let s;
 try {
  total++;
  const part=P(id,pos,{props,scale});
  s=mkWorld([...flat(80),part,...also],p0,0,{dt:1/hz});
  const {w,p,inp}=s, ctx=w.ctx, e=w.entities.find(o=>o.part?.id===part.id);
  if(!e)throw Error('no entity');
  const obs={vy:0,peak:p.pos.y,hit:0,crush:0,reason:''};
  const hurt=p.hurt.bind(p);
  p.hurt=(n,o={})=>{obs.hit++;obs.reason=o.reason;if(o.reason==='crush')obs.crush++;return hurt(n,o)};
  ctx.events.on('playerCrushed',()=>obs.crush++);
  const run=(n,f)=>s.run(n,i=>{obs.vy=Math.max(obs.vy,p.vel.y);obs.peak=Math.max(obs.peak,p.pos.y);f?.(i)});
  const ok=fn({run,obs,e,p,inp,ctx,w});
  if(s.errs.length)throw Error(s.errs[0]);
  if(!ok)throw Error(JSON.stringify({...obs,end:p.pos.toArray(),state:p.state}));
  console.log('PASS',id,why);
 }catch(err){failures++; console.log('FAIL',id,why,err.message)}finally{s?.w.dispose()}
}
for(const id of registry.allDefs().filter(d=>d.id==='quarter_pipe'||d.id.endsWith('shape_quarter_pipe')).map(d=>d.id).concat(['volt_launch_kicker','champ_vault_horse'])){
 test(id,'full run launches',({run,inp,obs})=>{inp.move.z=1;run(120);return obs.vy>6&&obs.peak>1.6},{p0:[0,.05,-8]});
}
for(const hz of [30,60,144])for(const speed of [0.35,1]) for(const size of [.75,1,2]){
 test('quarter_pipe',hz+' Hz speed='+speed+' scale='+size,({run,inp,obs})=>{
  inp.move.z=speed;
  run(hz*3);
  return speed===1 ? obs.vy>6 : obs.vy<5;
 },{hz,p0:[0,.05,-6],scale:[size,size,size]});
}
let lowBounce;
for(const hold of [false,true])test('spring','jump held '+hold,({run,inp,obs})=>{inp.jump.held=hold;run(90);if(!hold)lowBounce=obs.vy;return obs.vy>12&&(!hold||obs.vy>lowBounce)},{p0:[0,2,0]});
for(const [id,p0,props] of [
 ['wind_zone',[0,.1,0]],['cw_huffkin',[0,.05,2],{element:'wind'}],['cw_huffkin',[0,.05,2],{element:'water'}],['cloud_gust_bellows',[0,.05,2]],['ch_hammer_carousel',[0,.05,4]]]){
 test(id,props?.element||'gust or impact',({run,p})=>{run(320);return Math.hypot(p.pos.x,p.pos.z-p0[2])>.5},{p0,props})
}
for(const [id,p0,props] of [['elem_oil_puddle',[0,.05,0]],['elem_metal_plate',[0,.25,0]],['cloud_weather_cloud',[0,2,0],{state:'charged'}],['gulch_steam_turret',[0,.05,5],{power:'always',team:'outlaw'}],['gloom_cw_lantern_warden',[0,.05,3]]]){
 test(id,'active damage',({e,ctx,run,obs})=>{run(10);if(id.startsWith('elem')){if(obs.hit)return false;e.onElement(id.includes('oil')?'fire':'shock',{},ctx)}run(210);return obs.hit>0},{p0,props})
}
for(const id of ['cw_dozer','ch_side_crusher'])for(const wall of [true,false])test(id,wall?'pin against wall':'no wall',({run,obs})=>{run(300);return wall?obs.crush>0:!obs.hit&&!obs.crush},{p0:[0,.05,2],also:wall?[P('block',[0,0,4.6],{scale:[4,2,1]})]:[]});
for(const id of ['carni_wind_platform','carni_wind_carousel'])test(id,'overwind',({e,run,obs})=>{run(20);for(let i=0;i<3;i++)e.w.wind('hand',true);run(170);return obs.vy>9},{p0:[id.includes('carousel')?1.5:0,.62,0],props:{per:2}});
for(const pound of [false,true])test('meadow_picnic_catapult','ground pound '+pound,({run,inp,obs})=>{run(20);inp.press('jump');run(13);if(pound)inp.press('crouch');run(80);return !obs.crush&&(obs.vy>19)===pound},{p0:[0,1.1,1.5]});
for(const id of ['crumb_kettle_geyser','gulch_steam_pipe'])test(id,'channel on',({run,ctx,obs})=>{ctx.signals.set('A',true);run(250);return obs.vy>9},{props:{channel:'A',weak:true},p0:[0,1.45,0]});
test('cw_snapclam','snap shut',({run,obs})=>{run(330);return obs.hit>0&&obs.vy>5},{p0:[0,1.25,.5]});
for(const [id,y=0,z=0] of [['star_pulsar_press'],['tide_anchor_drop',7],['gloom_cw_falling_chandelier'],['champ_barbell_titan',0,.9],['crumb_rolling_pin_roller',0,2],['fold_stamp_press'],['dune_glyph_slab'],['kt_crusher_gate'],['star_kt_pulsar_press',0,8],['dune_kt_crusher_tunnel',0,6]]){
 test(id,'under descending hazard',({run,obs,p})=>{run(450,i=>{if(id.includes("titan")&&i===190)p.teleport(V(2,.03,.9),0)});return obs.crush},{pos:[0,y,0],p0:[0,.04,z]})
}
test('stomp_fire_escape','strike releases ladder safely',({e,ctx,run,obs})=>{run(20);if(e.dropped)return false;e.onHit({kind:'blunt'},ctx);run(60);return e.dropped&&e.ladder.position.y<.05&&!obs.crush});
test('volt_cw_ping_pong','land on ball',({e,run,p,obs})=>{run(15);const b=e.ballM.position;p.teleport(V(b.x,b.y+.4,b.z),0);p.vel.y=-2;run(8);return obs.vy>11},{p0:[14,0,0]});
test('tide_breath_gate','air lock then refill',({e,ctx,p})=>{p.airMax=20;p.airLeft=7;e.step(1/60,ctx);if(e.pass)return false;p.airLeft=12;e.step(1/60,ctx);return e.pass});
let dry;
for(const x of [4,0])test('fern_waterfall_curtain','downward push x='+x,({run,p})=>{run(12);if(x){dry=p.pos.y;return true}return p.pos.y<dry-.5},{p0:[x,4,0]});
let broth;
for(const recipe of ['broth','fizz'])test('crumb_soup_lake',recipe,({run,p})=>{run(23);if(recipe==='broth'){broth=p.pos.y;return p.state==='swim'}return p.pos.y>broth+.1},{props:{recipe},pos:[0,0,0],scale:[2,6,2],p0:[0,1,0]});
for(const id of ['cloud_kt_mast_slalom','fern_kt_rib_arch'])test(id,'increasing boost chain',({e,ctx,w})=>{
 const logs=[],k={pos:V(0,.1,0),isKart:true,alive:true,boost:t=>logs.push(t)};
 const slalom=id.startsWith('cloud');
 const rig=e.rigs[0];w.entitiesInRadius=(pos,r,f)=>!f||f(k)?[k]:[];
 const count=slalom?rig.part.props.masts:rig.part.props.ribs;
 for(let i=0;i<count;i++){
 k.pos.set(i%2?-1:1,.2,i*rig.part.props.gap);
 k.pos.add(rig.pos);if(slalom)e.kartHit(k.pos,k);else rig.step(1/60,ctx);
 }
 return logs.length===count&&logs.every((n,i)=>!i||n>logs[i-1]);
},{p0:[30,1,30]});
test('dune_kt_dune_crest','grounded kart launched and boosted',({e})=>{
 let boost=0;
 const result=e.kartHit(e.rigs[0].pos.clone(),{boost:t=>boost=t,airborne:false});
 return result?.launch>0&&boost>0;
});
test('carni_wind_porter','overwind hits nearby walker',({e,w,ctx,run})=>{
 const foe=w.entities.find(o=>o.part?.type==='enemy_walker');
 let hit=0;
 const orig=foe.onHit.bind(foe);
 foe.onHit=(h,c)=>{if(h.kind==='crush'&&h.damage>=3)hit++;return orig(h,c)};
 for(let i=0;i<3;i++)e.w.wind('hand',true);
 run(140,()=>{foe.pos.copy(e.pos).add(V(2,0,0))});
 return hit>0;
},{props:{per:2},p0:[-6,.1,0],also:[P('enemy_walker',[2,.1,0])]});
test('champ_medicine_ball','drop on walker',({e,w,ctx,run})=>{
 const foe=w.entities.find(o=>o.part?.type==='enemy_walker');
 let hit=0;
 const orig=foe.onHit.bind(foe);
 foe.onHit=(h,c)=>{if(h.kind==='crush')hit++;return orig(h,c)};
 run(80,()=>{foe.pos.set(0,.02,0)});
 return hit>0;
},{pos:[0,5,0],p0:[-6,.1,0],also:[P('enemy_walker',[0,.1,0])]});
console.log(total,'checks',failures,'failures');
if(failures)process.exitCode=1;
