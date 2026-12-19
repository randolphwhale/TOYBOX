import {engine,makeWorld,stubInput,setInput} from './lib.mjs';
import {surfaceTour} from '../../src/parts/gravityShowcase.js';
import {support} from '../../src/play/surfaceMoon.js';
import assert from 'node:assert/strict';
const {registry,THREE}=await engine();await registry.ensureAll();
const V=THREE.Vector3;
let fail=0;
for(const mode of ['eight','ring','far','large'])for(const hz of [20,30,60,120]){
 const level=surfaceTour(true),s=mode==='large'?2:1,dx=mode==='far'?110:0;
 level.parts.length=2;
 const [piece,start]=level.parts;
 if(mode==='ring'){piece.props.path='ring';start.pos[2]=9}
 piece.scale.fill(s);
 for(const x of level.parts){x.pos=x.pos.map(k=>k*s);x.pos[0]+=dx}
 const w=await makeWorld(level),p=w.player,i=stubInput();setInput(w,i);
 try{
 const field=w.byId.get(piece.id);
 const gap=point=>{const a=support(field,point);return point.distanceTo(a.center)-a.r};
 for(let j=0;j<hz;j++)w.update(1/hz);
 let min=9,max=-9,err=0,air=0,peak=0;
 for(let j=0;j<hz*9;j++){
  i.move.z=j<7*hz?1:0;i.move.x=j>hz*2&&j<hz*5?.68:0;
  w.update(1/hz);
  if(!p.grounded){air++;continue}
  const foot=gap(p.model.root.position);
  min=Math.min(min,foot);max=Math.max(max,foot);err=Math.max(err,Math.abs(gap(p.pos)));peak=Math.max(peak,p.pos.distanceTo(p.model.root.position));
 }
 console.log(mode,hz,...[min,max,err,peak,gap(p.model.root.position)].map(x=>x.toFixed(4)),air);
 if(peak>.001||err>.035||air)fail++;
 }finally{w.dispose()}
}
assert.equal(fail,0)
