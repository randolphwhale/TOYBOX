// Validate skipped frame work against a full matrix update, independent of GPU.
import {engine,makeWorld} from './lib.mjs';
import assert from 'node:assert/strict';
const {THREE,registry}=await engine();
const scene=new THREE.Scene(),editor=new THREE.Group();
editor.name='editor-root';editor.visible=false;scene.add(editor);
const child=new THREE.Group();
let count=0;
child.updateMatrixWorld=function(f){count++;THREE.Group.prototype.updateMatrixWorld.call(this,f)};
editor.add(child);
for(let i=0;i<10000;i++){
 const branch=new THREE.Group();branch.position.set(i%100,1,Math.floor(i/100));
 branch.add(new THREE.Group());editor.add(branch);
}
const initial=editor.updateMatrixWorld;
function sample(){
 const times=[];
 for(let i=0;i<55;i++){
  const t=performance.now();scene.updateMatrixWorld();if(i>=5)times.push(performance.now()-t);
 }
 return +times.sort((a,b)=>a-b)[24].toFixed(3);
}
editor.matrixWorldAutoUpdate=false;
const old=sample();editor.matrixWorldAutoUpdate=true;
const parts=[];
function add(type,x,y,z){parts.push({type,id:'p'+parts.length,props:{},rot:0,yaw:0,scale:[1,1,1],pos:[x,y,z]})}
add('start',0,1,0); add('ground_slab',0,0,0);
add('fun_arcade_multi',0,1,-1);
const ids=registry.allDefs().filter(d=>d.id.startsWith('festival_'));
for(const [i,d] of ids.entries())add(d.id,(i%8)*9-27,1,10+9*Math.floor(i/8));
for(let i=0;i<4;i++)add('cb_foe',i*2+3,1,2);
const w=await makeWorld({version:1,name:'Render checks',settings:{},parts},{scene});
count=0;const current=sample();assert.equal(count,0);
const cabinet=w.entities.find(e=>e.part.type==='fun_arcade_multi');
assert(cabinet?.stick);
let checked=0;
for(let i=0;i<90;i++){
 cabinet.stick.rotation.z=Math.cos(i)*.35;
 cabinet.btns.children[0].position.y=-(i%2)*.03;
 if(i===8){const prize=new THREE.Group();prize.name='extra';prize.position.y=3;cabinet.object3D.add(prize);}
 if(i===24)cabinet.object3D.getObjectByName('extra').removeFromParent();
 if(i===20 || i===46)cabinet.pos.x+=.5;
 w.update(1/60);scene.updateMatrixWorld();scene.onBeforeRender();
 if(i%7)continue;
 for(const e of w.entities)if(e===cabinet||e.part.type.startsWith('festival_')){
  const root=e.object3D,ms=[];
  root.traverse(n=>ms.push([n,n.matrixWorld.clone()]));
  THREE.Object3D.prototype.updateMatrixWorld.call(root,true);
  for(const [node,m] of ms){assert.ok(m.equals(node.matrixWorld),e.part.type+' '+node.name);checked++}
 }
}
assert(checked>500);
assert.equal(count,0);
editor.visible=true;scene.updateMatrixWorld();assert.equal(count,1);editor.visible=false;
for(let i=0;i<20;i++){
 const e=w.spawn('cb_foe',{pos:[1,1,0]});assert.ok(e?.isActor);
 for(const r of [3,9,30,60]){
   const fn=x=>x.isActor||x.isEnemy;
   assert.deepEqual(w._combatQuery(w.player.pos,r,fn),w.entitiesInRadius(w.player.pos,r,fn));
 }
 w.despawn(e);assert(!w._combatQuery(w.player.pos,60,()=>true).includes(e));
}
w.dispose();assert.equal(editor.updateMatrixWorld,initial);
scene.updateMatrixWorld();assert.equal(count,2);
console.log('PASS',{checked,editorTraversalMs:old,worldWithEditorMs:current,enemyCycles:20});
