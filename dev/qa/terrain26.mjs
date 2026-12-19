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
console.log('terrain settings',registry.allDefs().filter(d=>d.props?.wrapGravity).length,registry.allDefs().filter(d=>d.props?.wrapGravity&&d.id.startsWith('shape_')).length);
const opts={wrapGravity:true,wrapGroup:'land',wrapEnemies:true};
const mk=(type='block',pos=[0,-4,0],scale=[5,8,5])=>part(type,pos,scale,opts);
for(const [id,pieces,y,z] of [
 ['draw',[part('terrain_poly',[0,-4,0],[1,1,1],{...opts,preset:'custom',height:8,poly:[[-5,-6],[5,-6],[5,6],[2,6],[2,3],[-2,3],[-2,6],[-5,6]]})],4,0],
 ['patch',[part('terrain_patch',[0,-3,0],[1,1,1],{...opts})],2,0],
 ['box',[mk()],4,0],['cylinder',[mk('cylinder',[0,-4,0],[5,4,5])],4,0],
 ['slope',[mk('ramp',[0,-3,0],[6,6,6])],0,0],
 ['pair',[mk('block',[0,-4,-5]),mk('sand_block',[0,-4,5])],4,-3],
 ['mix',[mk('block',[0,-4,-4]),mk('cylinder',[0,-4,3],[5,4,5])],4,-3],
 ['stair',[mk('block',[0,-4,-4]),mk('block',[0,-4,4],[5,10,4])],4,-3]
]){
 const {w,p,tick,i}=await play([part('start',[0,y+.1,z]),...pieces]);tick(30);i.move.z=1;
 let min=100,max=-100,peak=0,loss=0,total=0;
 for(let j=0;j<540;j++){
  const q=p.gravityFrame?.q;tick(1);if(!p.grounded)loss++;
  const a=q&&p.gravityFrame?q.angleTo(p.gravityFrame.q):0;
  min=Math.min(min,p.pos.y);max=Math.max(max,p.pos.y);peak=Math.max(peak,a);total+=a;
  if(j%60===0)console.log(id,j,p.pos.toArray().map(v=>+v.toFixed(2)),p.state);
 }
 console.log('trace',id,min,max,loss,peak,total);assert.ok(!loss&&peak<.3&&total>6.28&&max-min>2);w.dispose()
}
import {islandTour} from '../../src/parts/gravityShowcase.js';
{
 const {w,p,i,tick}=await play(islandTour().parts);
 tick(20);i.move.z=1;
 for(let j=0;j<400&&!w.game.finished;j++)tick(1);
 console.log('Island goal',p.pos.toArray(),w.game.finished,w.game.coins);
 assert.ok(w.game.finished);w.dispose();
}
