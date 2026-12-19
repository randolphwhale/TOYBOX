import {engine,makeWorld,stubInput,setInput} from './lib.mjs';
import assert from 'node:assert/strict';
await engine();
const part=(type,pos,scale=[1,1,1],yaw=0)=>({id:type+pos.join('_'),type,pos,scale,props:{},yaw,rot:0});
for(const fps of [30,60,120])for(const yaw of [0,37])for(const shape of ['arc_bridge','block']){
 const w=await makeWorld({name:shape,version:1,parts:[part('start',[0,.02,0]),part('block',[0,-1,0],[40,1,40]),shape==='block'?part(shape,[4*Math.sin(yaw*Math.PI/180),0,4*Math.cos(yaw*Math.PI/180)],[20,4,1],yaw):part(shape,[0,0,0],[16,3,2],yaw)],settings:{killY:-40}});
 const i=stubInput();setInput(w,i);const p=w.player;
 const log=[],a=yaw*Math.PI/180;
 for(let n=0;n<fps*3;n++){
  if(n>=fps*.4){i.move.z=1;i.move.x=.25}
  w.camera.rig.yaw=a;w.camera.rig.inputYaw=a;
  w.update(1/fps);i.clearEdges();
  if(n>=fps*1.8)log.push([p.pos.x,p.pos.y,p.pos.x*Math.sin(a)+p.pos.z*Math.cos(a),p.vel.x,p.vel.z,p.state,p.wallT,p.yaw,p.grounded,p._brace]);
 }
 const range=j=>Math.max(...log.map(r=>r[j]))-Math.min(...log.map(r=>r[j]));
 console.log(shape,fps,yaw,'depth',range(2),'angle',range(7),'brace',log.filter(r=>r[9]>.9).length,log.length);
 assert(range(2)<.001 && range(7)<.01 && log.every(r=>r[9]>.9));
 i.move.z=-1;i.move.x=0;for(let j=0;j<fps*.2;j++)w.update(1/fps);
 assert(!p._brace);
 w.dispose()
}
