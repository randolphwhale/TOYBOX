import {engine,makeWorld,stubInput,setInput} from './lib.mjs';
import {Vector3 as V} from 'three';
import assert from 'node:assert/strict';
const {registry}=await engine();await registry.ensureAll();
const part=(type,pos,scale=[1,1,1],props={})=>({id:type+pos.join('_'),type,pos,scale,props,yaw:0,rot:0});
const shell=[part('block',[0,-1,0],[6,1,6]),part('block',[0,10,0],[6,1,6]),...[-6.5,6.5].flatMap(x=>[part('block',[x,0,0],[.5,10,6]),part('block',[0,0,x],[6,10,.5])])];
async function play(parts,ext={}){
 const w=await makeWorld({name:'Gravity',version:1,ext,settings:{killY:-35},parts});
 const i=stubInput();setInput(w,i);
 return {w,i,p:w.player,tick:n=>{while(n-->0)w.update(1/60)}};
}
const moon=(x,r=3,props={})=>part('gravity_planet',[x,-r,0],[r/8,r/8,r/8],{reach:14,enemies:true,...props});
const defs=registry.allDefs().filter(d=>d.id.startsWith('shape_')&&d.props?.wrapGravity);
for(const d of defs.filter(d=>/quarter_pipe|s_slope|corner_round|hill|loop|ledge|stepping_stones|spire/.test(d.id))){
 let w;
 try{
 const s=await play([part('start',[0,3,0]),part(d.id,[0,0,0],[3,3,3],{wrapGravity:true,wrapReach:14})]);
 w=s.w;const f=w.gravity.fields[0],{i,tick,p}=s;
 const c=f.colliders.filter(c=>c.enabled&&c.flags.solid&&!c.flags.oneWay).sort((a,b)=>b.maxY-a.maxY)[0];
 let y=-Infinity;
 for(let ix=-4;ix<=4;ix++)for(let iz=-4;iz<=4;iz++){
  const x=c.cx+ix*(c.maxX-c.minX)/10,z=c.cz+iz*(c.maxZ-c.minZ)/10;
  if(c.contains(x,z)&&c.worldTop(x,z)>y){y=c.worldTop(x,z);p.pos.set(x,y+.12,z)}
 }
 tick(20);i.move.z=1;
 let loss=0,peak=0,turn=0;
 for(let j=0;j<300&&!p.dead;j++){
  const q=p.gravityFrame?.q;tick(1);
  if(!p.grounded)loss++;
  const a=q&&p.gravityFrame?q.angleTo(p.gravityFrame.q):0;
  peak=Math.max(peak,a);turn+=a;
 }
 console.log('walk',d.id,loss,+peak.toFixed(3),+turn.toFixed(3),p.dead,!!p.gravityFrame);
 }catch(e){console.log('FAIL',d.id,e.message)}finally{w?.dispose()}
}
