// Independent of the timing harness. Positions and oriented triangles after
// instancing must be the same as on the unoptimised set.
import assert from 'node:assert/strict';
import {pt,course,sim,THREE} from './world.mjs';
const {buildHouseParts}=await import('../../../src/parts/homePlan.js');
const {finishMat}=await import('../../../src/kits/home/finishes.js');
function repeated(modular=false){
  const parts=[];
  for(let n=0;n<4;n++){
    const house=pt('home'+n,'home_house_bakery',[5+10*(n%2),1,4+Math.floor(n/2)*12],
      {$homeId:'unit'+n,doorLeaf:'swing',name:'Patisserie '+n,layout:'empty',wall_back:'wall_mint'},0,1,n);
    if(modular)parts.push(...buildHouseParts(house,'unit'+n,'Stamp '+n).map((p,i)=>({...p,id:house.id+'-'+i})));
    else parts.push(house);
    parts.push(pt('lamp'+n,'home_f_base_lantern',[house.pos[0],1.2,house.pos[2]],{lit:true}));
  }
  return course('Matching shells '+modular,parts,[0,1,24]);
}
function inspection(scene){
  const {w,D}=scene;
  w.root.updateMatrixWorld(true);
  const a=new THREE.Vector3(),T=new THREE.Matrix4();
  let calls=0;
  const triangles=new Map();
  function geometry(mesh,matrix){
    calls++;
    const g=mesh.geometry,P=g.attributes.position,N=g.index?g.index.count:P.count;
    for(let i=0;i<N;i+=3){
      let key='';
      for(let j=0;j<3;j++){
        a.fromBufferAttribute(P,g.index?g.index.getX(i+j):i+j).applyMatrix4(matrix);
        key+=[a.x,a.y,a.z].map(v=>Math.floor(v*1000+.41)).join('/')+' ';
      }
      triangles.set(key,(triangles.get(key)||0)+1);
    }
  }
  for(const z of D.zones())for(const e of z.structures)
    e.object3D.traverseVisible(o=>{if(o.isMesh&&o.layers.mask===1)geometry(o,o.matrixWorld);});
  for(const m of w.root.children.filter(o=>o.name==='home:street')){
    for(let i=0;i<m.count;i++){
      m.getMatrixAt(i,T);T.premultiply(m.matrixWorld);
      if(T.determinant())geometry(m,T);
    }
    calls-=m.count-1;
  }
  return {triangles,calls};
}
function compare(a,b){
  assert.equal(a.triangles.size,b.triangles.size);
  for(const [key,n] of a.triangles)assert.equal(b.triangles.get(key),n,'Changed triangle at '+key);
}
for(const modular of [false,true]){
  const level=repeated(modular);
  const before=await sim(level,{noBatch:true});
  const a=inspection(before);
  before.done();
  const scene=await sim(level),{w,H,D,p,tick,done,spot}=scene;
  const [one,two]=D.zones();
  const initial=inspection(scene);
  compare(a,initial);
  assert(initial.calls<a.calls);
  const total=D.streetStats.meshes;assert(total>20);
  spot([5,1.2,6.35],Math.PI);tick(24);
  assert(D.streetStats.active<total&&D.streetStats.active>0);
  const hinges=z=>z.structures.map(e=>e.object3D.getObjectByName('door:-1')).filter(Boolean);
  assert(hinges(one)[0].rotation.y>1);assert.equal(hinges(two)[0].rotation.y,0);
  const lamps=z=>z.live.map(l=>l.ent.c).find(c=>c.verb==='light');
  lamps(one).interact.act();assert(!lamps(one).on&&lamps(two).on);
  assert(D.open(one));D.setTab('finishes');
  D.finishSide='back';D.pick(D.stripList().findIndex(f=>f.id==='w:wall_gingham'));
  assert(D.place());D.close();spot([0,1,24]);tick(40);
  const back=z=>{
    const out=[];
    for(const e of z.structures)e.object3D.traverse(o=>{if(o.userData.side==='back'&&o.userData.fin==='wall')out.push(o);});
    return out;
  };
  assert(back(one).every(o=>o.material===finishMat('wall_gingham')&&o.visible));
  assert(back(two).every(o=>o.material===finishMat('wall_mint')&&!o.visible));
  assert(D.streetStats.active<total);
  assert(D.open(one));D.finishSide='back';D.clearFinish('wall');D.close();tick(24);
  assert.equal(D.streetStats.active,total);compare(a,inspection(scene));
  done();assert(!w.root.getObjectByName('home:street'));
  console.log('PASS',modular?'editable':'compact',a.triangles.size,'unique oriented triangles, structural calls',a.calls,'→',initial.calls,'• independent doors, lights, paper edit and restoration');
}
{
  const {H,w,done}=await sim(course('Template disposal',[pt('r','home_room',[0,1,0])]));
  const counters=[0,0,0];
  const geos=counters.map((_,i)=>{
    const g=new THREE.BoxGeometry();g.addEventListener('dispose',()=>counters[i]++);return g;
  });
  geos[1].userData.shared=true;
  const group=new THREE.Group();
  for(const i of [0,0,1,2]){
    const m=new THREE.Mesh(geos[i]);
    if(i===2)m.userData.sharedGeo=true;
    group.add(m);
  }
  const ctx={...w.ctx,registry:{getDef:()=>({buildMesh:()=>group})}};
  const piece=pt('fake','home_build_window',[0,0,0],{span:11});
  assert.equal(H.structureMesh(piece,ctx),group);
  assert.notEqual(H.structureMesh(piece,ctx),group);
  assert(geos[0].userData.shared&&!geos[2].userData.shared);
  done();
  assert.deepEqual(counters,[1,0,0]);
  assert.equal(H._shellShapes.size,0);assert.equal(H._shells.size,0);
  console.log('PASS repeated private template released once, external geometry untouched',counters);
}
