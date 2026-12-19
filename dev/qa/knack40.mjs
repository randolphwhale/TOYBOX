// Exercise real PlayerController input through one rule per public move.
// Every level goes through the same level codec used by exports.
import assert from 'node:assert/strict';
import {stubInput,setInput,makeWorld,engine} from './lib.mjs';
import {MOVE_NAMES} from '../../src/play/player/states.js';
import {minifyLevel,unminifyLevel,LevelStore} from '../../src/core/LevelStore.js';
const {registry}=await engine();await registry.ensureAll();

const aliases=['sideflip','backflip','poleTopJump','ropeLeap','blobLeap','poundDive'];
const names=[...MOVE_NAMES,...aliases,'any'];
const rules=names.map(value=>({id:'rule_'+value,when:{on:'moveUsed',value},once:false,then:[{do:'addVar',var:'hit_'+value,value:1}]}));
const seen=new Set();
function part(type,pos,scale=[1,1,1],props={}){return {id:type+pos.join('_'),type,pos,scale,props,rot:0,yaw:0}}
const codec=l=>unminifyLevel(JSON.parse(JSON.stringify(minifyLevel(LevelStore.validate(JSON.stringify(l)).level))));
async function run(label,target,play,extras=[],start=[0,0,0],moves={},more=[]){
  const level=codec({version:1,name:label,settings:{killY:-60},ext:{v:3,player:{moves},rules:[...more,...rules]},parts:[
    part('block',[0,-1,0],[88,1,88]),part('start',start),...extras]});
  const w=await makeWorld(level),p=w.player,i=stubInput(),events=[],unlocks=[];
  setInput(w,i);
  let n=0,last='';
  w.ctx.events.on('playerMove',e=>events.push({...e,at:n}));
  w.ctx.events.on('playerKnack',({name,on})=>unlocks.push({name,on}));
  function hold(count,keys=''){
    for(let k=0;k<count;k++){
      for(const [a,key] of [['jump','j'],['action','e'],['attack','a'],['crouch','c']]){
        const down=keys.includes(key),held=i[a].held;
        i[a].pressed=down&&!held;i[a].released=held&&!down;i[a].held=down;
      }
      i.move.z=keys.includes('f')?1:keys.includes('b')?-1:0;
      i.move.x=keys.includes('r')?1:0;
      w.update(1/60);i.clearEdges();n++;
      if(process.env.TRACE===label&&last!==p.state)console.log(n,p.state,p.pos.toArray().map(x=>+x.toFixed(2)),p.grounded,p.swimSub);
      last=p.state;
    }
  }
  try{
    hold(15);
    await play(hold,p,w,unlocks);
    hold(2);
    assert(!w._pErr&&!p.dead&&!w.entities.some(e=>e._errd));
    const hits=key=>w.ctx.rules.vars.get('hit_'+key)||0;
    for(const key of names){
      const want=events.filter(e=>key==='any'?!e.basic:(e.name===key||e.ability===key)).length;
      assert.equal(hits(key),want,label+' '+key+' '+JSON.stringify(events));
      if(hits(key))seen.add(key);
    }
    for(const key of target.split(' ').filter(Boolean)){
      if(key.startsWith('!'))assert.equal(hits(key.slice(1)),0,label+' unexpected '+key.slice(1));
      else assert(hits(key)>0,label+' expected '+key);
    }
    console.log('PASS',label,events.map(e=>(e.ability?e.ability+'('+e.name+')':e.name)+'@'+e.at).join(' '),'wildcard',hits('any'));
  }catch(err){console.error('FAIL',label,p.state,...p.pos.toArray().map(x=>+x.toFixed(2)),JSON.stringify(events),err.message.slice(0,160));process.exitCode=1}
  finally{w.dispose()}
}
await run('chain','jump doubleJump tripleJump',(hold,p)=>{
  hold(24,'f');
  for(let j=0;j<3;j++){
    hold(15,'fj');for(let t=0;t<95&&!p.grounded;t++)hold(1,'f');
  }
});
await run('wings','jump airJump',(hold)=>{hold(10,'j');hold(7);hold(6,'j')},[part('pu_wings',[0,.1,0])]);
await run('air','jump airSpin spin',h=>{h(14,'j');h(4,'a')});
await run('ground','spin twirl',h=>{h(6,'a');h(9,'j')});
await run('roll','roll rollJump',h=>{h(7,'ce');h(9,'j')});
await run('long','longJump',h=>{h(18,'f');h(10,'fcj')});
await run('dive','dive',h=>{h(12,'fj');h(5,'fe')});
await run('flip','flips backflip',h=>{h(5,'c');h(14,'cj')});
await run('pound','groundPound poundJump',(h,p)=>{
  h(19,'j');h(5,'c');for(let t=0;t<78&&p.state!=='poundLand';t++)h(1);h(7,'j');
});
await run('ladder','climb climbLeap',h=>{h(32,'f');h(4,'j')},[{...part('ladder',[0,0,2]),yaw:180}]);
await run('pool','waterJump',h=>{h(24);h(4,'j')},[part('water',[0,0,0],[4,4,4])],[0,3.5,0]);
await run('under','swimDash',h=>{h(9,'fa')},[part('water',[0,0,0],[4,7,4])],[0,1.1,0]);
await run('wall','wallKick',h=>{h(12,'f');h(17,'fj');h(9,'f');h(6,'fj')},[part('block',[0,0,4],[8,10,1])]);
await run('edge','ledgeGrab',h=>{h(8,'f');h(21,'fj');h(40,'f')},[part('block',[0,0,5],[8,3.3,2])]);
await run('withheld-air','spin !airSpin',(h,p)=>{
  h(6,'a');h(36);h(10,'j');h(4,'a');
  assert.notEqual(p.state,'airspin');
},[],[0,0,0],{airSpin:false});
await run('no-jump','!jump !airJump',(h,p)=>{
  h(7,'j');h(2);h(7,'j');assert(p.grounded);
},[part('pu_wings',[0,.1,0])],[0,0,0],{jump:false});
await run('water-only-lock','!waterJump',(h,p)=>{
  h(19);h(4,'j');assert.equal(p.state,'swim');
},[part('water',[0,0,0],[4,4,4])],[0,3.5,0],{waterJump:false});
await run('ladder-only-lock','climb !climbLeap',(h,p)=>{
  h(32,'f');h(4,'j');assert(p.isClimbing);
},[{...part('ladder',[0,0,2]),yaw:180}],[0,0,0],{climbLeap:false});
await run('teach-after-jump','jump airSpin',(hold,p,w,unlocks)=>{
  assert(!p.moveEnabled('airSpin'));
  hold(10,'j');assert(p.moveEnabled('airSpin'));hold(4,'a');
  assert(!p.moveEnabled('airSpin'));
  assert.deepEqual(unlocks.filter(x=>x.name==='airSpin').map(x=>x.on),[true,false]);
},[],[0,0,0],{airSpin:false},[
  {id:'teach',when:{on:'moveUsed',value:'jump'},then:[{do:'knack',value:'airSpin',on:true}]},
  {id:'spend',when:{on:'moveUsed',value:'airSpin'},then:[{do:'knack',value:'airSpin',on:false}]}
]);
const missing=MOVE_NAMES.filter(m=>!seen.has(m));
assert.deepEqual(missing,[]);
if(!process.exitCode)console.log('PASS',MOVE_NAMES.length,'editor moves observed, legacy wildcard, equipment, locks and rule-driven teaching');

