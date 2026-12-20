// Cross-check the submitted vertices, editor picker, authored layout,
// live collision and a moving player. No manual positioning in the run.
import assert from 'node:assert/strict';
import {engine,installDomStub,makeWorld} from './lib.mjs';
import {TRI_BUDGET} from '../../src/core/constants.js';
import {triangleCount} from '../../src/terrain/index.js';
installDomStub();
const {registry,kit,THREE:T}=await engine();
await registry.ensureAll();
const v=(...a)=>new T.Vector3(...a),rc=new T.Raycaster(),N=24;
const coordinates=(ray,pos,dir,mesh)=>{
 ray.set(pos,dir);const hit=[];
 // Use the actual triangle list independently of the analytic pick test.
 T.Mesh.prototype.raycast.call(mesh,ray,hit);return hit.sort((a,b)=>a.distance-b.distance);
};
const type='shape_stepping_stones',d=registry.getDef(type),camera=new T.PerspectiveCamera(57,16/9,.05,25000);
let passed=0;
const layout=(scale,count,sectionLayout='across',opts={})=>({id:'pillars',type,scale,rot:0,yaw:0,pos:[0,0,0],props:{sectionCount:16,sectionLayout,pillarCount:count,style:'grass',...opts}});
for (const part of [
 layout([64,1,64],0),layout([1,2,10],0,'forward',{sectionGap:1,sectionRise:.07}),
 layout([4,2,8],48,'zigzag',{stagger:1.2,reverseClimb:true}),layout([2,1,64],512,'staggered',{stagger:1}),
 layout([.5,3,.52],32,'across',{sectionGap:1.5,stagger:.2})
]){
 const raw=d.buildMesh(part,kit),mesh=raw.getObjectByName('Pillar row'),shape=d.colliders(part);
 assert(mesh&&mesh.pillars.length===shape.length,'missing pillar or dense field');
 assert(triangleCount(raw)<=TRI_BUDGET.max);
 const max=mesh.geometry.index.count/3;
 raw.scale.fromArray(part.scale);raw.position.set(5,2,9);raw.rotation.y=.47;
 raw.updateMatrixWorld(true);
 const rot=v(0,1,0),counts=[],ys=[],verts=new T.Vector3();
 const update=(eye,focus)=>{
  camera.position.copy(eye);camera.lookAt(focus);camera.updateMatrixWorld(true);
  raw.update(camera);
  const geo=mesh.geometry;
  const active=geo.drawRange.count/3;counts.push(active);
  assert(Number.isInteger(active)&&active<=max&&active>=0,'wrong draw range');
  assert.equal(geo.drawRange.count,geo.groups.reduce((s,t)=>s+t.count,0));
  for(let k=0;k<geo.drawRange.count;k++){
    const idx=geo.index.array[k];assert(idx>=0&&idx<geo.attributes.position.count);
    assert(Number.isFinite(verts.fromBufferAttribute(geo.attributes.position,idx).lengthSq()));
  }
 };
 const all=mesh.pillars,mid=all.length>>1;
 const extent=new T.Box3().setFromObject(raw).getBoundingSphere(new T.Sphere());
 update(extent.center.clone().add(v(0,Math.max(100,extent.radius*2.55),1)),extent.center);
 assert(mesh.cells.every(c=>c.level),'overview dropped cells');
 const near=[1,Math.floor(mid/2),mid,mid+12,all.length-2];
 for(const index of near){
  const p=all[index],a=v(p.x,p.base+p.y,p.z).applyMatrix4(mesh.matrixWorld);
  assert(v(p.x,p.base,p.z).distanceTo(v(...shape[index].offset))<1e-5,'collider shifted');
  const eye=a.clone().add(v(0,Math.min(p.r*2,.3),0));
  update(a.clone().add(v(.1,2,1)),a);
  assert.equal(mesh.cells.find(c=>index>=c.first&&index<c.end).level,24,'low detail underfoot');
  const hit=coordinates(rc,eye,v(0,-1,0),mesh)[0];assert(hit&&hit.point.distanceTo(a)<1e-4,'bad top '+index);
  const pick=rc.intersectObject(raw,true)[0];
  assert(pick&&pick.point.distanceTo(a)<1e-4&&pick.instanceId===index,'bad pick');
  update(a.clone().add(v(0,-8,1)),a);
  const under=v(p.x,p.base,p.z).applyMatrix4(mesh.matrixWorld);
  const bottom=coordinates(rc,under.clone().add(v(0,-.3,0)),rot,mesh)[0];
  assert(bottom&&bottom.point.distanceTo(under)<1e-4,'bad underside');
  const direction=v(0,0,1).applyAxisAngle(rot,raw.rotation.y);
  const y=a.clone().lerp(under,.5);
  const side=coordinates(rc,y.clone().addScaledVector(direction,1.1*p.r),direction.clone().negate(),mesh)[0];
  assert(side&&Math.abs(y.distanceTo(side.point)-p.r*1.025)<.0001,'wrong wall or normal');
  ys.push(+a.y.toFixed(3));
 }
 const preview=raw.clone(true);
 assert.equal(preview.children.length,1);assert(preview.children[0].geometry.index!==mesh.geometry.index);
 const version=mesh.geometry.index.version;
 for(let j=0;j<12;j++)raw.update(camera);
 assert.equal(mesh.geometry.index.version,version,'redrew still view');
 console.log('Draw, clone, picks',part.props.sectionLayout,part.scale.join('/'),all.length,Math.min(...counts),Math.max(...counts),ys);
 passed++;
}
const p=layout([4,1,12],0);
p.pos=[4,0,0];const start={type:'start',id:'st',pos:[0,1.05,-1],props:{},scale:[1,1,1],rot:0,yaw:0};
const parts=[p,start];
const l={version:1,name:'Pillar relay',parts,settings:{killY:-24}};
const w=await makeWorld(l),pl=w.player;
try{
 const e=w.byId.get('pillars'),mesh=e.object3D.getObjectByName('Pillar row');
 assert(mesh,'missing in World');
 w.update(1/60);e.object3D.updateMatrixWorld(true);
 for(const item of mesh.pillars){
  const top=v(item.x,item.base+item.y,item.z).applyMatrix4(mesh.matrixWorld);
  const g=w.col.groundAt(top.x,top.z,top.y+1,3);
  assert(g&&Math.abs(g.y-top.y)<.002,'support lost at '+top.toArray()+' got '+g?.y);
 }
 w.input.simulateKey('KeyW',true);let contacts=0,lowest=Infinity;
 for(let j=0;j<144;j++){
  w.update(1/60);if(pl.grounded)contacts++;lowest=Math.min(lowest,pl.pos.y);
 }
 assert(pl.pos.z>15&&lowest>.7&&contacts>75&&!pl.dead&&!w._pErr);
 console.log('Run',mesh.pillars.length,'supports',pl.pos.toArray().map(n=>+n.toFixed(2)),'grounded',contacts,'of 144');
 passed++;
}finally{w.input.simulateBlur();w.dispose()}
console.log('Dense fields',passed,'passed');
