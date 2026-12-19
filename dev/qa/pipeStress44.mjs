// Topology and clock cost only. Lightweight entity proxies exercise the real
// network refresh without constructing geometry or measuring render speed.
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {pipeNetwork} from '../../src/play/pipes/network.js';
import {connectPipes,pipeSockets} from '../../src/parts/glassRoute.js';
const dt=1/120;
function tube(i) {
  return {
    part:{type:'glass_tube',props:{}},pos:new Vector3(0,0,i*4),yaw:0,scale:new Vector3(1,1,1),
    object3D:{traverse(){}},pipeTick:1,pipeDelta:dt,
  };
}
const mock=entities=>({entities,events:{on:()=>()=>{}},ctx:{tick:1,time:0}});
const pairs=network=>network.nodes.reduce((n,q)=>n+q.ends.filter(s=>s.next).length,0)/2;
const percentile=(array,p)=>array[Math.floor((array.length-1)*p)].toFixed(4);
// Compare incremental edits against a new editor graph after every tick.
// Include three-way conflicts, withdrawals, rotations, cell-boundary pairs
// and a single edit just after the entire line has moved.
{
  const pieces=Array.from({length:40},(_,i)=>tube(i));
  const net=pipeNetwork(mock(pieces));
  let state=401;
  const rand=n=>Math.floor((state=(1664525*state+1013904223)>>>0)/0x100000000*n);
  for(let k=0;k<300;k++){
    if(k%11===0)for(const e of pieces)e.pos.x+=.125;
    else for(let j=0;j<1+rand(5);j++){
      const e=pieces[rand(pieces.length)];
      e.pos.set(.4999+rand(8)*.001,0,4*rand(14));e.yaw=rand(2)*Math.PI;
      e.inactive=!rand(4);
    }
    net.refresh(dt);
    const expected=pieces.map(e=>({active:!e.inactive,ends:pipeSockets({...e.part,pos:e.pos.toArray(),yaw:0,rot:e.yaw?2:0})}));
    connectPipes(expected);
    const signature=nodes=>nodes.flatMap(n=>n.ends.map(s=>[s.conflict,s.disabled,nodes.indexOf(s.next?.n),s.next?.s.name]));
    assert.deepEqual(signature(net.nodes),signature(expected),'tick '+k);
  }
  console.log('PASS 300 dynamic edits matched fresh editor graphs');
  net.dispose();
}
for(const size of [16,128,1024])for(const moving of [0,1,size]) {
  const pieces=Array.from({length:size},(_,i)=>tube(i));
  const net=pipeNetwork(mock(pieces));
  assert.equal(pairs(net),size-1);
  const times=[];
  for(let tick=0;tick<144;tick++){
    const x=.41*Math.cos(tick*.2);
    for(let i=0;i<moving;i++)pieces[i].pos.x=x;
    const t=performance.now();
    net.refresh(dt);
    if(tick>=24)times.push(performance.now()-t);
    if(tick%18===0)assert.equal(pairs(net),size-1-(moving===1&&Math.abs(x)>=.005?1:0));
  }
  if(!moving)assert.equal(net.version,1);
  times.sort((a,b)=>a-b);
  console.log(size,'pieces,',moving,'moving. Refresh ms p50',percentile(times,.5),'p95',percentile(times,.95),'max',percentile(times,1));
  net.dispose();
}
