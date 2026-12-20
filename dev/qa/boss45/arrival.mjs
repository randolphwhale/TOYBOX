// Controlled placement, World.spawn, proximity and removal probes.
// Direct despawns and a player respawn here do not count as victories.
import assert from 'node:assert/strict';
import {engine,makeWorld,setInput,stubInput,seedRandom} from '../lib.mjs';
const {registry,THREE:T}=await engine();await registry.ensureAll();
const part=(type,pos,props={},id=type,scale=[1,1,1])=>({id,type,pos,props,scale,yaw:0,rot:0});
const circle='realm_summoning_circle',tower='volt_overlord_mainframe',ship='cloud_storm_petrel';
const crane='fold_origami_crane',mirage='dune_mirage_twin';
const rack='champ_pin_rack',lane='fun_bowling_lane';
const actors=[
 [ship,{flock:2},ship,2],
 [crane,{flock:3,delay:.45},crane,2],
 [mirage,{},mirage,1],
 [tower,{},'volt_power_node',3],
 [circle,{count:1,total:2,interval:1,channel:'Clear'},'realm_gobbin',2],
 [rack,{},'champ_bowling_pin',10],
 [lane,{},'fun_bowling_pin',10],
];
const filter=process.argv.slice(2);
let count=0,faults=0;
for(const [id,props,child,n]of actors){
 if(filter.length&&!filter.some(k=>id.includes(k)))continue;
 for(const summoned of [false,true]){
  count++;
  const restore=seedRandom(45),original=console.error;
  const delayed=id===circle||id===tower;
  const feet=[0,id===ship||id===mirage?2:0,0];
  const level={version:1,name:'First visit',settings:{killY:-45},parts:[
   part('start',[0,.05,delayed?-27:-11]),part('block',[0,-1,0],{},'camp',[32,1,32]),
   ...(!summoned?[part(id,feet,props)]:[])
  ]};
  const row={id,summoned,child,n,issues:[]};
  const check=(ok,msg)=>{if(!ok)row.issues.push(msg)};
  let w;
  console.error=(...a)=>{row.issues.push(a.map(String).join(' ').slice(0,164));original(...a)};
  try{
   w=await makeWorld(level);setInput(w,stubInput());
   const e=summoned?w.spawn(id,{pos:feet,props}):w.byId.get(id);
   assert(e,'unavailable '+id);
   const all=[],frames=[],removed=new Map();
   let tick=0,record=true;
   w.ctx.events.on('entitySpawned',a=>{if(record&&a!==e&&a.part.type===child){all.push(a);frames.push(tick)}});
   w.ctx.events.on('entityRemoved',a=>removed.set(a,(removed.get(a)||0)+1));
   const advance=k=>{for(let i=0;i<k;i++){tick++;w.update(1/60);w.input.clearEdges()}};
   if(delayed){
    advance(36);
    check(!all.length&&(!e.ledges?.length)&&!e.started&&!e.ritual,'started without player');
    w.player.respawn(new T.Vector3(0,.05,-9),0);
   }
   if(id===circle){
    advance(148);check(!all.length,'missing ritual delay');
    advance(40);check(all.length===1,'missing initial wave');
    advance(145);check(all.length===1,'exceeded living limit');
    if(all[0])w.despawn(all[0]);
    advance(155);
    check(all.length===2&&!e.done&&!w.signals.get('Clear'),'second wave ended early');
    if(all[1])w.despawn(all[1]);
    advance(35);check(e.done&&w.signals.get('Clear'),'no completion signal');
   }else{
    advance(6);
    if(id===ship||id===mirage)check(!all.length,'missing delay');
    advance(37);
   }
   record=false;row.frames=frames;
   row.origin=[!!e.spawned,!!e.part.spawned];
   check(row.origin.every(x=>x===summoned),'origin flag changed');
   check(all.length===n,'companion count '+all.length);
   check(all.every(x=>x.spawned===true&&!!x.part.spawned),'child origin changed');
   let attached=[];
   if(id===tower){
    attached=[...all,...(e.ledges||[]).map(x=>x.deck)];
    check(attached.length===11&&e.nodes.size===3&&e.shielded&&all.every(x=>x.boss===e),'broken tower');
   }
   if(id===ship)check(all.every(x=>x.part.props.member&&x.part.props.flock===0),'recursive flock');
   if(id===crane){
    row.delays=[e,...all].map(x=>+x.stt.toFixed(2));
    check(row.delays[0]>.1&&row.delays[1]<0&&row.delays[2]<-.85,'flock stagger missing');
   }
   if(id===mirage){
    attached=[...all];
    check(e.twin&&e.twin.twin===e&&e.twin.isClone,'broken duplicate link');
   }
   if(id===lane||id===rack){
    attached=[...all];
    if(id===lane){check(e.ball?.part.type==='fun_bowling_ball','no ball');if(e.ball)attached.push(e.ball)}
    check(e.pins.length===10,'missing pins');
   }
   if(attached.length){
    const other=child===mirage?w.spawn(child,{pos:[8,1,0],props:{clone:true}}):w.spawn(child,{pos:[8,0,0]});
    // The foreign spawn must survive removal and must never be adopted.
    w.despawn(e);advance(3);
    row.retired=attached.filter(a=>a.alive===false&&removed.get(a)===1).length;
    check(row.retired===attached.length,'orphaned dependents');
    check(other?.alive!==false&&!removed.has(other),'removed unrelated actor');
   }
   w.dispose();w=null;
   check(removed.get(e)===1&&all.every(a=>removed.get(a)===1),'duplicate or missing teardown');
  }catch(error){row.issues.push(error.message);original(error.stack)}
  finally{w?.dispose();restore();console.error=original}
  if(row.issues.length)faults++;
  console.log(JSON.stringify(row));
 }
}
assert(count&&faults===0,faults+' failures in '+count+' controls');
