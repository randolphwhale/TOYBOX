// Raycast the displayed wall triangles independently of collision.
import {Raycaster} from 'three';
import {V,part,run,tick,suite} from './common.mjs';
const cases=[];
const setup=({gap=0,turn=0,liquid='water'}={})=>[
 part('p','start',[0,-.8,2]),
 part('a','water',[0,-5,-5],{},[2.5,10,2.5]),
 part('b','water',new V(0,-5,5+gap).applyAxisAngle(new V(0,0,1),turn*Math.PI*2).toArray(),
  {liquid,...(turn?{$motion:{kind:'spin',axis:'z',phase:turn,period:8,channel:'advance'}}:{})},[2.5,10,2.5])
];
function observer(w,ctx){
 const {camera}=w.deps,a=w.byId.get('a'),b=w.byId.get('b');
 const sides=[a,b].map(e=>e.object3D.getObjectByName('waterSides'));
 const hits=(at,d,n)=>{
  const ray=new Raycaster(at,d,0,n);
  for(const s of sides)s.updateWorldMatrix(true,true);
  return ray.intersectObjects(sides,true).length;
 };
 const see=(y=0)=>{
  camera.position.set(.17,y,-2);ctx.water.frameUpdate(.4);
  return hits(camera.position,new V(0,0,1),4);
 };
 const outer=()=>sides.map(s=>{
  s.updateWorldMatrix(true,false);
  return hits(new V(-2.8,.52,-.31).applyMatrix4(s.matrixWorld),new V(1,0,0).transformDirection(s.matrixWorld),3);
 });
 return {a,b,sides,see,outer};
}
for(const spec of [
 {},{gap:-.012,turn:.25},{turn:.5},{turn:.75},
 {gap:.025},{liquid:'fizz'},{gap:-.012,liquid:'goo'}
])cases.push([JSON.stringify(spec),()=>run(setup(spec),(w,p,ctx)=>{
 tick(w,4);const {see,outer}=observer(w,ctx),inside=see(),outside=outer();
 const clear=!spec.liquid&&!(spec.gap>0);
 return {inside,outside,ok:(clear?inside===0:inside===2)&&outside.every(n=>n===1)};
})]);
cases.push(['partial level and moving pool',()=>run(setup(),(w,p,ctx)=>{
 tick(w,4);
 const {a,b,see,outer}=observer(w,ctx);
 const full=see();
 b.setLevelRel(-3.2,0);tick(w,2);
 const low=see(-3),rim=see(3);
 b.setLevelRel(0,0);tick(w,2);const refilled=see();
 b.setPose(b.pos.clone().add(new V(0,0,1)));tick(w,2);
 const gap=see();
 b.setPose(b.pos.clone().sub(new V(0,0,1)));tick(w,2);
 const back=see();
 b.setActive(false,{fx:false});tick(w,2);
 const exposed=see();
 b.setActive(true,{fx:false});tick(w,2);
 const visible=see(),outside=outer();
 return {full,low,rim,refilled,gap,back,exposed,visible,outside,
  ok:!full&&!low&&rim===1&&!refilled&&gap===2&&!back&&exposed>=1&&!visible&&outside.every(n=>n===1)};
})]);
await suite(cases);
