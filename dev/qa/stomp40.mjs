// Directly exercise EnemyBase's additional late-stomp classification.
// Does not stand in for collision or wins. clock35 reproduces the actual
// contact during the last vulnerability window on After Midnight.
import assert from 'node:assert/strict';
import {engine} from './lib.mjs';
const {registry,THREE}=await engine();await registry.ensureAll();
const {EnemyBase}=await import('../../src/parts/enemies_base.js');
const {Vector3:V,Quaternion:Q}=THREE;
const y=new V(0,1,0);
const actual={pos:[.197685365,1.340173645,-.231392814],vel:[-7.754786065,-12.222422157,.332588613],
 up:[-.606326520,.742452107,-.284838585],want:'stomp'};
const trials={
 bend:actual,
 'below rim':{...actual,radius:.25,want:'side'},
 'low sole':{...actual,pos:[.2,1.05,-.23],want:'side'},
 'walking downhill':{...actual,vel:[3,0,.3],want:'side'},
 'away from the roof':{...actual,vel:[-7,-.8,0],want:'side'},
 'walking across the crown':{...actual,vel:[0,0,0],want:'side'},
 'crossed ceiling':{...actual,up:[0,-1,0],want:'side'},
 'square landing':{...actual,up:[0,1,0],want:'stomp'},
 'rider cannot stomp':{...actual,mount:true,want:'side'},
 'disabled assistance':{...actual,off:true,want:'side'},
 'custom window':{...actual,window:.61,want:'side'}
};
let n=0;
for(const [name,t] of Object.entries(trials)){
 for(const normal of [[0,1,0],[0,-1,0],[1,0,0],[0,0,-1],[.6,.48,-.64]]){
  const q=new Q().setFromUnitVectors(y,new V(...normal).normalize()),g={q,inv:q.clone().invert()};
  const target=q.clone().multiply(new Q().setFromUnitVectors(y,new V(...t.up).normalize()));
  const eframe={q:target,inv:target.clone().invert()};
  for(const active of [null,g,eframe]){
   const transform=a=>{
    const v=new V(...a).applyQuaternion(q);
    return active?v.applyQuaternion(active.inv):v;
   };
   const p={pos:transform(t.pos),vel:transform(t.vel),radius:t.radius??.4,gravityFrame:g,mounted:t.mount};
   const e={pos:new V(),gravityFrame:eframe,body:{height:2.6},stompWindow:t.window,stompAssist:!t.off,
    onStomp(){return 'stomp'},onTouch(){return 'side'}};
   const ctx={worldRef:{gravity:{inFrame:active}},time:4};
   const result=EnemyBase.prototype.onPlayerContact.call(e,p,{kind:'side'},ctx);
   assert.equal(result,t.want,name+' on '+normal);
   assert.equal(e._stompGrace,t.want==='stomp'?4.2:undefined);
   n++;
  }
 }
 console.log('PASS',name,t.want,'in five orientations x three callback frames');
}
console.log(n,'classification checks passed');
