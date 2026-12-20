// Check the built mesh before adding hands, which can hide missing hardware.
// Each visible Mesh is a node, with edges for actual triangle contact or
// enclosure to 2 mm. A joined BufferGeometry may contain several shells.
// This checks assembly at rest. See fps46_grips for hand and string motion.
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {engine,opt} from './lib.mjs';
import {allWeapons} from '../../src/systems/api.js';

const {kit,registry,THREE:T}=await engine();await registry.ensureAll();
const defs=allWeapons().filter(d=>d.slot!=='back');
const pairs=new Set(['realm_twin_daggers','tide_twin_cutlasses','tide_twin_poppers','volt_stun_tonfas','frost_ice_picks']);
const EPS=.002;
const v=new T.Vector3(),ray=new T.Ray();
const directions=[[.704,.405,.582],[-.416,-.77,.218],[.602,-.389,-.32]].map(p=>new T.Vector3(...p).normalize());

function inside(p,mesh){
 if(!mesh.box.containsPoint(p))return false;
 for(const dir of directions){
  ray.set(p,dir);const hits=[];
  for(const t of mesh.tri){
   if(!ray.intersectTriangle(t.a,t.b,t.c,false,v))continue;
   const d=v.distanceToSquared(p);
   if(hits.every(h=>Math.abs(d-h)>1e-9))hits.push(d);
  }
  if(hits.length%2===0)return false;
 }
 return true;
}
function touching(a,b){
 if(!a.box.intersectsBox(b.box))return false;
 for(const [mesh,other] of [[a,b],[b,a]]){
  for(const t of mesh.tri){
   if(!t.box.intersectsBox(other.box))continue;
   for(const p of other.tri){
    if(!p.box.intersectsBox(t.box))continue;
    for(const [s,e] of [[t.a,t.b],[t.b,t.c],[t.c,t.a]]){
     if(p.closestPointToPoint(s,v).distanceToSquared(s)<=EPS*EPS)return true;
     ray.origin.copy(s);ray.direction.subVectors(e,s).normalize();
     if(ray.intersectTriangle(p.a,p.b,p.c,false,v)&&v.distanceToSquared(s)<=e.distanceToSquared(s)+1e-8)return true;
    }
   }
  }
 }
 return inside(a.tri[0].a,b)||inside(b.tri[0].a,a);
}
function describe(m,index){
 const g=m.geometry,arr=g.attributes.position,ix=g.index,count=ix?ix.count:arr.count;
 const at=i=>new T.Vector3().fromBufferAttribute(arr,ix?ix.getX(i):i).applyMatrix4(m.matrixWorld);
 const box=new T.Box3(),tri=[];
 for(let j=0;j+2<count;j+=3){
  const t=new T.Triangle(at(j),at(j+1),at(j+2));
  if(t.getArea()<1e-10)continue;
  t.box=new T.Box3().setFromPoints([t.a,t.b,t.c]).expandByScalar(.5*EPS);
  box.union(t.box);tri.push(t);
 }
 assert(tri.length,'empty mesh '+index);
 return {box,tri,index,m};
}
function connected(meshes){
 const groups=[];
 for(const mesh of meshes){
  const g=[mesh];
  for(let i=groups.length-1;i>=0;i--){
   if(groups[i].some(t=>touching(t,mesh)))g.push(...groups.splice(i,1)[0]);
  }
  groups.push(g);
 }
 return groups;
}
// The Sky Anchor Flail has a flexible chain. The six links and the anchor
// eye are centred on Y, with alternating perpendicular apertures.
// A neighbour must pass through the hole with room for both tubes.
function linked(meshes,groups){
 const rings=meshes.filter(({m})=>m.geometry.type==='TorusGeometry'&&m.geometry.parameters.arc>6.28);
 if(rings.length!==7||groups.length!==rings.length)return false;
 if(!groups.every(group=>group.filter(g=>rings.includes(g)).length===1))return false;
 const chain=rings.map(({m})=>({
  center:m.getWorldPosition(new T.Vector3()),
  normal:new T.Vector3(0,0,1).transformDirection(m.matrixWorld),
  ...m.geometry.parameters
 })).sort((a,b)=>a.center.y-b.center.y);
 return chain.slice(1).every((a,i)=>{
  const b=chain[i],d=a.center.y-b.center.y,clear=a.tube+b.tube;
  return Math.abs(a.normal.dot(b.normal))<.001&&Math.abs(a.normal.y)+Math.abs(b.normal.y)<.001&&
   a.center.distanceTo(b.center)-d<.0001&&d<a.radius+b.radius-clear&&d>Math.abs(a.radius-b.radius)+clear;
 });
}
const failures=[],rows=['id,meshes,groups,expected,status'];
for(const rec of defs){
 const model=rec.buildMesh(kit);model.updateMatrixWorld();
 const meshes=[];
 model.traverseVisible(m=>{if(m.isMesh)meshes.push(describe(m,meshes.length))});
 const groups=connected(meshes);
 const pair=pairs.has(rec.id),flail=rec.id==='cloud_anchor_flail';
 const expected=pair?2:flail?7:1;
 let ok=groups.length===expected;
 if(ok&&pair){
  const [a,b]=groups.map(group=>group.reduce((box,item)=>box.union(item.box),new T.Box3()).getCenter(v).x);
  ok=a*b<0&&Math.abs(a+b)<.005&&groups[0].length===groups[1].length;
 }
 if(ok&&flail)ok=linked(meshes,groups);
 rows.push([rec.id,meshes.length,groups.length,expected,ok?'pass':'fail'].join(','));
 if(ok)continue;
 failures.push(rec.id);
 console.log('FAIL',rec.id,groups.map(g=>g.map(t=>t.index).sort((a,b)=>a-b).join(',')).join(' | '));
}
const csv=opt('csv','');
if(csv)writeFileSync(csv,rows.join('\n')+'\n');
console.log(defs.length,'handhelds,',pairs.size,'independent pairs, 1 linked flail,',failures.length,'failed');
assert.equal(failures.length,0);
