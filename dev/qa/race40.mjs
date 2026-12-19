// Exercise the timer → start race action through real controllers.
// Also keep notification-only projects and arbitration covered.
import {strict as assert} from 'node:assert';
import {engine,makeWorld,stubInput,setInput} from './lib.mjs';
import {ACTIONS} from '../../src/logic/actions.js';
const {registry}=await engine();await registry.ensureAll();
const part=(id,type,z,props={})=>({id,type,pos:[0,0,z],rot:0,scale:[1,1,1],yaw:0,props});
const grid=(name,z)=>part(name,'kart_race_controller',z,{autoStart:false,intro:false,racers:1,playerKart:true,trackName:name});
const old=part('gate','circuit_start_gate',-4,{autoStart:false});
let failed=0;
async function run(label,gates,target,owner){
 const parts=[part('start','start',0),{...part('ground','block',0),pos:[0,-1,0],scale:[200,1,200]},...gates];
 const rules=[.1,.4].map((value,i)=>({id:'fire'+i,when:{on:'timer',value},then:[{do:'startRace',value:target}]}));
 const w=await makeWorld({version:1,name:label,parts,settings:{killY:-70},ext:{v:3,rules}});
 const i=stubInput();setInput(w,i);const emitted=[];
 try{
  const c=w.ctx;
  c.events.on('startRace',ev=>emitted.push(ev.race));
  for(let k=0;k<36;k++){w.update(1/60);i.clearEdges()}
  const kit=c.race,legacy=c.racing?._kart?null:c.racing;
  const mode=kit?.ctrl?.part?.id;
  console.log(label,kit?.state,mode,legacy?.state,'notifications',emitted.join('/'),'mounted',!!w.player.mounted);
  assert(!w._pErr&&!w.entities.some(e=>e._errd));
  assert.deepEqual(emitted,owner==='event'?[target,target]:[]);
  if(owner==='gate')assert.equal(legacy?.state,'countdown');
  else if(owner!=='event'){
   assert.equal(mode,owner);
   assert.equal(kit.state,'countdown');
   assert(w.player.mounted);
   assert(!legacy||legacy.state==='grid');
   for(let k=0;k<244;k++){w.update(1/60);i.clearEdges()}
   assert.equal(kit.state,'racing');
  }
 }catch(err){
  failed++;console.error('FAIL',label,err.message.slice(0,180));
 }finally{w.dispose()}
}
await run('broadcast',[],'Cup 1','event');
await run('circuit',[old],'Cup 1','gate');
await run('kart',[grid('Orchard',4)],'Orchard','Orchard');
await run('both',[old,grid('Orchard',4)],'Orchard','Orchard');
await run('choose track',[grid('Orchard',4),grid('Pier',15)],'  pIER ','Pier');
await run('unknown keeps first',[grid('Orchard',4),grid('Pier',15)],'Cup 1','Orchard');
const calls=[];
const stub={start(arg){calls.push(['decline',arg]);return false}};
ACTIONS.startRace({ctx:{race:stub,racing:stub,kart:{start(arg){calls.push(['void',arg])}},events:{emit(){calls.push(['extra'])}}}},{value:'Field'});
assert.deepEqual(calls,[['decline','Field'],['void','Field']]);
assert.equal(failed,0);
console.log('PASS race starts, named grids and legacy notification routing');
