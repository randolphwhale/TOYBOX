// A direct placement does not reproduce a formation parent's updates.
// Exercise the actual rigs, including periods in which the child is hidden.
import assert from 'node:assert/strict';
import {engine,makeWorld,stubInput,setInput,seedRandom} from './lib.mjs';
import {roster,hostGroups} from '../../src/play/borrowForms.js';
import {formFor} from '../../src/play/Possession.js';
seedRandom(42);
const {registry}=await engine();await registry.ensureAll();
const families={
 cw_conga_bug:'cw_conga',cw_rollstone:'cw_rollstone_chute',cw_moth:'cw_carousel',
 proj_shell:null,cw_zoomer:'cw_zoom_hatch',star_orbitkin:'star_orbitkin_shell',
 realm_sheep:null,gulch_boiler_twin_b:'gulch_boiler_twins',
 fern_cw_stampeder:'fern_cw_stampede',fern_cw_trilo:'fern_cw_trilo_march',
 champ_relay_runner:'champ_relay_four',champ_rally_player:'champ_shuttle_rally',
 champ_pin_soldier:'champ_pin_pack',champ_grappler:'champ_tag_team',
 dune_convoy_ball:'dune_scarab_convoy',carni_cw_dove:'carni_cw_dove_flight',
 cloud_cw_drifter:'cloud_cw_lane_drifter',cloud_cw_kite:'cloud_cw_kite_train',
 cloud_cw_relay_rat:'cloud_cw_rat_relay',cloud_cw_hailstone:'cloud_cw_hail_skippers'
};
assert.deepEqual([...roster.keys()].filter(k=>registry.getDef(k)?.hidden).sort(),Object.keys(families).sort());
assert.deepEqual([...hostGroups].sort(),[...Object.values(families).filter(id=>id&&id!=='gulch_boiler_twins'),
 'formation','md_spawner','dogfight_squadron','fern_compy_nest'].sort());
const part=(type,pos,props={},scale=[1,1,1])=>({id:type,type,pos,props,scale,rot:0,yaw:0});
let errors=0;
for(const [type,parent] of Object.entries(families)){
 const w=await makeWorld({name:'Live formations',version:1,settings:{killY:-80},
  ext:{view:{possession:true,preset:'first'}},parts:[
   part('start',[-10,.1,0]),part('block',[0,-2,0],{},[40,2,40]),
   ...(parent?[part(parent,[0,.1,3],{$borrow:{pace:1.15}})]:[])
  ]});
 try{
  const c=w.ctx,p=w.player,h=w.borrow,i=stubInput();setInput(w,i);
  const tick=(n=1,check)=>{for(let j=0;j<n;j++){w.update(1/60);i.clearEdges();check?.()}};
  if(!parent)c.spawn(type,{pos:[0,.1,3],props:type==='realm_sheep'?{restore:'enemy_walker',restoreProps:{$form:'off'}}:{}});
  const live=()=>w.entities.filter(o=>o.part.type===type&&o.alive!==false&&!o.dying&&o.object3D.visible&&o.pos.y+o.body.height*.8>0);
  tick(5);let wait=0;while(!live().length&&wait++<480)tick();
  const e=live()[0];assert.ok(e,'no visible child');
  assert.equal(formFor(e),roster.get(type));
  // Approach one active slot at the height of the rider. The turn itself
  // must be won through regular crouch + action targeting, never enter().
  p.teleport(e.pos.clone(),e.yaw,true);
  i.crouch.held=i.action.pressed=true;tick();i.crouch.held=false;
  const target=h.host;assert.ok(target?.part.type===type,'captured '+target?.part.type);
  if(parent)assert.equal(h.pace,1.15,'inherited pace');
  const start=target.pos.clone();
  const check=()=>{
   assert.ok(h.host===target&&target.pos.distanceTo(p.pos)<.01&&c.firstPerson.active,'lost control');
   assert.ok(Number.isFinite(p.pos.lengthSq()),'position');
  };
  const old=target.update;
  let ai=0;target.update=function(...a){ai++;return old.apply(this,a)};
  i.move.z=1;tick(40,check);i.move.z=0;
  const travel=target.pos.distanceTo(start);
  if(h.speed)assert.ok(travel>.16,'formation overrode input');
  i.aim.pressed=true;tick(112,check);assert.equal(h.stage,-1,'signature');
  assert.equal(ai,0,'AI updated while held');
  i.action.pressed=true;tick();
  assert.ok(!h.host&&!target._borrowed&&!p.isHeldBy('borrow'),'exit');
  tick(75);assert.ok(ai>0,'AI did not resume');
  assert.ok(!target._borrowReturn,'route not restored');
  if(type==='realm_sheep'){
   tick(350);const back=w.entities.filter(o=>o.part.type==='enemy_walker');
   assert.equal(back.length,1,'polymorph did not restore exactly once');
   assert.equal(back[0].part.props.$form,'off');
  }
  console.log('PASS',type,'via',parent||'runtime spawn','wait',wait,'travel',travel.toFixed(2),'m');
 }catch(err){errors++;console.log('FAIL',type,err.stack?.slice(0,240))}
 finally{w.dispose()}
}
const groups=[
 ['formation','enemy_walker',{enemy:'enemy_walker',count:2}],
 ['fern_compy_nest','fern_compy',{count:2}],
 ['dogfight_squadron','dogfight_raider',{count:2,trigger:'start',delay:.25}],
 ['md_spawner','enemy_walker',{waves:'enemy_walker*2',start:'level',interval:.25}]
];
for(const [type,member,props] of groups){
 for(const setting of ['off','flit']){
  const w=await makeWorld({name:'Tuned groups',version:1,settings:{killY:-80},
   ext:{view:{possession:true,preset:'first'}},parts:[
    part('start',[-9,.1,0]),part('block',[0,-2,0],{},[40,2,40]),
    part(type,[0,.1,3],{...props,$form:setting,$borrow:{pace:1.35,signature:false}})
   ]});
  try{
   const i=stubInput();setInput(w,i);
   const tick=()=>{w.update(1/60);i.clearEdges()};
   const active=()=>w.entities.filter(e=>e.alive!==false&&e.part.type===member&&!e.dead);
   for(let n=0;n<450&&active().length<2;n++)tick();
   const [first,second]=active();assert.ok(first&&second,'missing members');
   assert.notEqual(first.part.props.$borrow,second.part.props.$borrow,'shared tuning object');
   const expected=setting==='off'?undefined:setting;
   for(const e of active())assert.equal(formFor(e),expected);
   w.player.teleport(first.pos.clone(),first.yaw,true);
   i.crouch.held=i.action.pressed=true;tick();
   const h=w.borrow;
   if(setting==='off')assert.ok(!h.host);
   else assert.ok(h.host&&h.jump==='fly'&&h.pace===1.35&&!h.sequence,'inherited controls');
   console.log('PASS',type,setting,member);
  }catch(err){errors++;console.log('FAIL',type,setting,err.stack?.slice(0,220))}
  finally{w.dispose()}
 }
}
console.log('spawned hosts',Object.keys(families).length,'group cases',groups.length*2,'errors',errors);
if(errors)process.exitCode=1;
