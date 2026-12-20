import assert from 'node:assert/strict';
import {course,pt,sim} from './world.mjs';
import {buildHouseParts} from '../../../src/parts/homePlan.js';

const make=(yaw=0,props={})=>pt('house','home_house_bakery',[0,1,0],{layout:'empty',doorLeaf:'swing',...props},yaw);
const sides=['left','front','right','back','roof'];
function hidden(z){
  const result=[];
  for(const side of sides){
    const list=[];
    for(const e of z.structures)e.object3D.traverse(m=>{if(m.name==='house:'+side)list.push(m);});
    assert(list.length,side);
    if(list.every(m=>!m.visible))result.push(side);
  }
  return result;
}
const peek=s=>s.D.zones()[0].structures.some(e=>e.colliders.some(c=>c.flags.camIgnore));
const face=(s,side,m=1)=>{
  const z=s.D.zones()[0],a=z.yaw+side*Math.PI/2;
  const d=side%2===0?7.6:8.2;
  s.spot(z.toWorld(d*Math.sin(side*Math.PI/2),.035,d*Math.cos(side*Math.PI/2)).toArray(),a+(m<0?Math.PI:0));
  s.tick(46);assert(!s.D.roomAt(s.p.pos));
};
for(const [yaw,split] of [[0,false],[29.8,true],[-62.41,false]]){
  const h=make(yaw),pieces=split?buildHouseParts(h,'g','Gallery').map((p,i)=>({...p,id:'s'+i})):[h];
  const s=await sim(course('Crossing the street',pieces)),z=s.D.zones()[0];
  const rows=[];
  for(let i=0;i<4;i++){
    face(s,i);const mask=hidden(z),wall=['front','right','back','left'][i];
    rows.push([wall,mask]);
    assert(mask.includes(wall)&&mask.includes('roof'),yaw+': '+JSON.stringify(rows));
    assert(peek(s));assert(s.p.grounded);
    assert(!s.w.ctx.world.canStand(z.toWorld(0,2.91,0),s.p.radius,s.p.height));
    face(s,i,-1);assert.deepEqual(hidden(z),[]);assert(!peek(s));
  }
  s.spot(z.toWorld(5.52,.035,4.52).toArray(),z.yaw+Math.PI/4);s.tick(50);
  assert(hidden(z).includes('roof')&&hidden(z).includes('front')&&hidden(z).includes('right'),JSON.stringify({faces:hidden(z),pos:s.p.pos.toArray(),lens:s.w.ctx.camera.camera.position.toArray()}));
  s.spot(z.toWorld(0,5.15,0).toArray(),z.yaw);s.tick(48);
  assert(!hidden(z).includes('roof'));assert(s.p.grounded);
  s.done();console.log('PASS actual follow camera, four sides, glance, corner, walkable roof, restore collision flags',yaw,split?'modules':'compact');
}
for(const [label,props] of [['flag',{cutRoof:false}],['secret',{$camSolid:true}],['level',{}]]){
  const l=course('Retain cover',[make(0,props)]);
  if(label==='level')l.ext={camera:{seeThrough:'never'}};
  const s=await sim(l),z=s.D.zones()[0];face(s,0);
  assert.deepEqual(hidden(z),[],label);assert(!peek(s));s.done();
  console.log('PASS exterior guard',label);
}
