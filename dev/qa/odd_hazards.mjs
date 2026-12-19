import assert from 'node:assert/strict';
import {engine,makeWorld,stubInput,setInput} from './lib.mjs';
import {oddHazards} from '../../src/parts/oddHazards.js';
const {kit,registry,THREE}=await engine(),{Vector3,Box3}=THREE;
const part=(type,pos=[0,0,0],yaw=0,props={})=>({id:type,type,pos,props,yaw,rot:0,scale:[1,1,1]});
assert.equal(oddHazards.length,20);
assert.equal(new Set(oddHazards.map(d=>d.id)).size,20);
function probe(id,props={},yaw=0){
 const d=oddHazards.find(k=>k.id==='odd_'+id);
 const p={yaw:0,pos:new Vector3(0,.22,0),vel:new Vector3(),body:{height:1.6},grounded:true,damage:0,wind:new Vector3(),hurt(n){this.damage+=n},launch(v){this.fired=v.clone()},addExternalVelocity(v){this.wind.copy(v)}};
 const ctx={player:p,time:0,kit,registry:{getDef:()=>d}};
 const e=d.create(part(d.id,[0,0,0],yaw,props),ctx);
 return {p,e,run(t,fps=60){for(let i=0;i<Math.round(t*fps);i++){ctx.time+=1/fps;e.update(1/fps,ctx)}assert.ok(!e._errd,id)},done(){e.dispose()}};
}
for(const d of oddHazards){
 const mesh=d.buildMesh(part(d.id),kit);
 const sz=new Box3().setFromObject(mesh).getSize(new Vector3());
 assert.ok(sz.length()<18&&sz.length()>3,d.id);
 const {e,p,run,done}=probe(d.id.slice(4),{activation:'while ON'},70);
 run(1);assert.equal(e.clock,0);
 e.onSignal('A',true);
 for(let i=0;i<600;i++){
   p.pos.x=1.3*Math.sin(i/80);p.pos.z=1.72*Math.cos(i/90);
   p.pos.y=.22+Math.max(0,Math.sin(i/17))*1.33;
   p.vel.set(i%101<80?8:0,p.pos.y>.3?4:0,0);
   p.grounded=p.pos.y<.24;p.isSpinning=i%80<5;
   run(1/60);assert.ok(Number.isFinite(p.wind.length()+p.vel.length()));
 }
 e.object3D.updateMatrixWorld(true);
 e.object3D.traverse(q=>assert.ok(q.matrixWorld.elements.every(Number.isFinite),d.id));
 e.onSignal('A',false);run(.1);assert.equal(e.clock,0);
 done();
}
for(const fps of [30,60,144]){
 const test=(key,fn)=>{const {p,e,run,done}=probe(key);fn(p,e,t=>run(t,fps));done()};
 test('echo',(p,e,t)=>{t(.6);assert.equal(p.damage,0);t(.5);assert.equal(p.damage,1)});
 test('mirror',(p,e,t)=>{p.isSpinning=true;t(.5);assert.equal(p.damage,0);assert.ok(!e.refs.main.visible)});
 test('ink',(p,e,t)=>{t(.24);assert.equal(p.damage,0);t(.4);assert.equal(p.damage,1)});
 test('shark',(p,e,t)=>{t(1.5);assert.equal(p.damage,1)});
 test('snow',(p,e,t)=>{t(2);assert.ok(p.damage)});
 test('serve',(p,e,t)=>{p.isSpinning=true;t(2);assert.ok(e.safe>0);assert.equal(p.damage,0)});
 test('owl',(p,e,t)=>{p.vel.x=2;t(.7);assert.equal(p.damage,0);p.vel.x=8;t(.7);assert.equal(p.damage,1)});
 test('freeze',(p,e,t)=>{p.vel.x=7;t(1.6);assert.equal(p.damage,1)});
 test('polarity',(p,e,t)=>{p.pos.x=-1;t(.3);assert.equal(p.damage,0);p.grounded=false;p.vel.y=10;t(.5);p.grounded=true;t(.25);assert.equal(p.damage,1)});
 test('memory',(p,e,t)=>{p.pos.x=-1.8;p.pos.z=-2.7;t(2.2);assert.equal(p.damage,0);p.pos.x=0;t(.3);assert.equal(p.damage,1)});
 test('drum',(p,e,t)=>{p.pos.z=2;t(.6);assert.equal(p.damage,1)});
 test('ceiling',(p,e,t)=>{t(.5);assert.equal(p.damage,0);p.pos.y=1.8;t(.25);assert.equal(p.damage,1)});
 test('vortex',(p,e,t)=>{p.pos.x=2;t(.5);assert.ok(p.wind.x<0);p.pos.x=.45;t(.25);assert.equal(p.damage,1)});
 test('sling',(p,e,t)=>{p.pos.z=-.9;t(.4);p.pos.z=0;t(.2);assert.ok(p.fired.z<0)});
 test('fuse',(p,e,t)=>{t(.4);p.pos.x=2;p.pos.z=-4;t(2);assert.equal(p.damage,0);assert.ok(!e.live)});
 test('reed',(p,e,t)=>{t(1.2);assert.ok(p.wind.x>4);p.wind.setScalar(0);p.body.height=.84;t(.4);assert.equal(p.wind.x,0)});
 test('pin',(p,e,t)=>{p.pos.z=1.65;t(.1);assert.ok(p.fired.y>0)});
 test('eclipse',(p,e,t)=>{p.pos.x=3;t(1.8);assert.equal(p.damage,1)});
 test('honey',(p,e,t)=>{p.vel.x=5;t(1.8);assert.ok(p.wind.x<0);assert.equal(p.damage,1)});
 test('bell',(p,e,t)=>{t(.4);assert.ok(p.wind.y>0);p.isSpinning=true;t(.8);assert.equal(p.damage,0);assert.ok(!e.live)});
}
console.log('PASS all 20 reactive pieces, transforms, channel changes and 60 movement scenarios');
for(const d of oddHazards){
 assert.ok(registry.getDef(d.id),d.id+' missing in registry');
 const w=await makeWorld({name:'Odd',version:1,settings:{},parts:[part('start',[0,.4,0]),part(d.id)]});
 const e=w.byId.get(d.id);
 let active=0;for(let i=0;i<96;i++){w.update(1/60);active=Math.max(active,e.clock)}
 assert.ok(!e._errd&&active>.1,d.id);
 w.dispose();
}
console.log('PASS 20 isolated worlds');
// Each miniature course has a two metre approach, full default hazard, exit apron.
// Ordinary movement and button edges only. Cross the finish line on foot.
const plans={
 mirror:[1.45], shark:[1.6], snow:[1.5],serve:[-1.3],owl:[0,-3],polarity:[-1],memory:[-1.8,-3.4],
 drum:[0,-3.9],vortex:[-1.65,-2],sling:[0,-1.6],fuse:[-1.65],pin:[-1.2,-1.8],eclipse:[1.72],honey:[0,-1.6],bell:[1.45],
};
const failed=[];
for(const hz of [30,60,144])for(const d of oddHazards){
 const key=d.id.slice(4),[x=0,jump]=plans[key]||[];
 const stop=d.size[2]/2+1.25,start=-stop-.75;
 const floor=part('ground_slab',[0,-1,0]);floor.scale=[4,1,4];
 const w=await makeWorld({name:d.label,version:1,settings:{},parts:[part('start',[x,.05,start]),floor,part(d.id)]});
 const input=stubInput();setInput(w,input);
 const p=w.player,e=w.byId.get(d.id);
 let hurt=0,active=0,jumpAt=Infinity,frame=0;
 w.events.on('playerHurt',()=>hurt++);
 for(;frame<7*hz&&!p.dead&&(p.pos.z<stop||!p.grounded);frame++){
   input.move.z=1;input.move.x=0;
   if(key==='freeze'&&e.clock>.68&&e.clock<2.06)input.move.z=0;
   if(p.pos.z>=jump&&jumpAt===Infinity)jumpAt=frame;
   input.jump.pressed=frame===jumpAt;input.jump.held=frame>=jumpAt&&frame<jumpAt+.4*hz;
   w.update(1/hz);active=Math.max(active,e.clock);
 }
 const ok=active>.1&&p.pos.z>=stop&&p.grounded&&!hurt&&!p.dead&&!e._errd&&!e.hits;
 if(!ok)failed.push(d.id);
 console.log(d.id,hz,ok?'PASS':'FAIL',frame,'frames',p.pos.toArray().map(x=>x.toFixed(1)),active.toFixed(2),'on board, hits',e.hits||0,hurt);
 w.dispose();
}
assert.deepEqual(failed,[]);
