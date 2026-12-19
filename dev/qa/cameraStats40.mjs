// The director and the first-person lens can own many consecutive frames.
// Only an update of the follow rig contributes to its per-frame budget.
import assert from 'node:assert/strict';
import {makeWorld,stubInput,setInput} from './lib.mjs';
const level={version:1,name:'Camera counters',parts:[
 {id:'p',type:'start',pos:[0,.1,0],scale:[1,1,1],rot:0,yaw:0,props:{}},
 {id:'base',type:'block',pos:[0,-1,0],scale:[16,1,16],rot:0,props:{}}
],ext:{view:{preset:'free'}}};
const w=await makeWorld(level),i=stubInput();setInput(w,i);
const rig=w.camera.rig,stats=rig.stats;
const step=()=>{w.update(1/60);i.clearEdges()};
const active=()=>{
 assert.equal(stats.active,true);assert(Number.isFinite(stats.ms)&&stats.ms>=0);
 assert(stats.rays>0&&Number.isInteger(stats.rays));
};
const idle=()=>{
 assert.equal(stats.rays,0);assert.equal(stats.ms,0);assert.equal(stats.active,false);
};
try{
 step();step();active();
 w.ctx.cutscene=true;
 for(let f=0;f<10;f++){step();idle()}
 w.ctx.cutscene=false;step();active();
 w.ctx.kits.view.setView('first');
 for(let f=0;f<10;f++){step();assert(w.ctx.firstPerson.active);idle()}
 w.ctx.kits.view.setView('free');step();active();
 assert(!w.ctx.firstPerson.active);
 const p=w.ctx.player;w.ctx.player=null;
 try{rig.update(1/60,i);idle()}finally{w.ctx.player=p}
 step();active();
 const camera=rig.camera;rig.camera=null;
 try{rig.update(1/60,i);idle()}finally{rig.camera=camera}
 step();active();assert.equal(stats,rig.stats);
 assert(!w._pErr&&!w.entities.some(e=>e._errd));
 console.log('PASS follow → 10 director → follow → 10 first person → follow, missing player and missing camera, clean resumes');
}finally{w.dispose()}

