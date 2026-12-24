// Gravity Shape: a planet's pull as a piece of its own, with nothing solid in it. Put it round anything that is solid, or turn it
// outward to walk on the inside of something hollow. "Uncouple gravity fields" (play/uncouple.js) makes one from a planet.
import * as T from 'three';
import {GravityPart} from './gravity.js';
import {terrainOrbit} from './orbitSettings.js';
import {FIELD_SHAPES,FLAT_WAYS,fieldShape} from '../play/fieldShapes.js';
import {planetSize} from '../play/surfaceMoon.js';

export const FIELD_SIZE=8; // metres at normal size, on every side
const size=[FIELD_SIZE,FIELD_SIZE,FIELD_SIZE],V=T.Vector3,IN=0x5ff6da,OUT=0xffc04a;
const flat=p=>p.props?.shape==='flat',hollow=p=>!flat(p)&&!!p.props?.outward;
const pull=k=>{const {showIf,...spec}=terrainOrbit[k];return spec};
const props={
 shape:{type:'select',label:'Shape',default:'ball',options:FIELD_SHAPES,tip:'Lad is pulled toward the nearest part of this shape. Pick the one closest to what he walks on. Round shapes use the shorter of their two sides.'},
 toward:{type:'select',label:'Pull toward',default:'down',options:Object.keys(FLAT_WAYS),tip:'In the piece\'s own directions, so it turns with the piece.',showIf:flat},
 outward:{type:'bool',label:'Pull outward',default:false,tip:'For walking on the inside of something: Lad is pulled away from the middle, against the nearest wall. It works inside the shape only. A Log is an open pipe: its round wall pulls and its ends do not.',showIf:p=>!flat(p)},
 open:{type:'bool',label:'Open ends',default:false,tip:'For a square tunnel: its floor, sides and ceiling pull, and its front and back do not.',showIf:p=>p.props?.shape==='block'&&!!p.props?.outward},
 edge:{type:'number',label:'Edge rounding (m)',default:0,min:0,max:32,step:.1,tip:'How gently the pull turns round an edge. Zero picks it from the size.',showIf:p=>p.props?.shape==='block'&&!p.props?.outward},
 reach:{...pull('reach'),default:10,showIf:p=>!flat(p)&&!hollow(p)},
 strength:pull('strength'),enemies:{...pull('enemies'),default:true},priority:pull('priority'),enable:pull('enable'),
 blend:pull('blend'),falloff:{...pull('falloff'),default:.2,showIf:p=>!flat(p)&&!hollow(p)},drift:pull('drift'),shots:pull('shots'),entered:pull('entered')
};

// ---- what the maker sees: the edges of the shape, how far it reaches, and arrows that show which way it pulls
// Closed loops of points on a shape's surface, lift metres above it
function loopsOf(shape,lift){
 const [w,h,d]=shape.size,far=(w+h+d)*4,c=new V(),loops=[],n=48,ring=f=>loops.push(Array.from({length:n+1},(_,i)=>f(i/n*Math.PI*2)));
 const on=v=>{shape.core(v,c);const u=v.clone().sub(c).normalize();return c.clone().addScaledVector(u,shape.rad(v,c)+lift)};
 const mid=h/2;
 if(shape.kind==='flat'){
  const box=(x,y,z)=>new V(x*w/2,y*h,z*d/2);
  for(const y of [0,1])loops.push([box(-1,y,-1),box(1,y,-1),box(1,y,1),box(-1,y,1),box(-1,y,-1)]);
  for(const x of [-1,1])for(const z of [-1,1])loops.push([box(x,0,z),box(x,1,z)]);
 }else if(shape.kind==='block'){
  const {lo,hi}=shape;
  for(const x of [lo.x,hi.x])ring(a=>on(new V(x,mid+Math.sin(a)*far,Math.cos(a)*far)));
  for(const y of [lo.y,hi.y])ring(a=>on(new V(Math.sin(a)*far,y,Math.cos(a)*far)));
  for(const z of [lo.z,hi.z])ring(a=>on(new V(Math.cos(a)*far,mid+Math.sin(a)*far,z)));
 }else if(shape.kind==='log'){
  const end=d/2-shape.r;
  for(const z of [-end,0,end])ring(a=>on(new V(Math.cos(a)*far,mid+Math.sin(a)*far,z)));
  for(let k=0;k<4;k++){const x=Math.cos(k*Math.PI/4),y=Math.sin(k*Math.PI/4);ring(a=>on(new V(x*Math.cos(a)*far,mid+y*Math.cos(a)*far,Math.sin(a)*far)))}
 }else if(shape.kind==='donut'){
  const R=shape.ring,r=shape.r+lift;
  for(let k=0;k<4;k++){const a=k*Math.PI/2;ring(b=>{const q=R+Math.cos(b)*r*(k%2?1:Math.sign(shape.r+lift));return new V(Math.cos(a)*q,shape.r+Math.sin(b)*r,Math.sin(a)*q)})}
  for(const [q,y] of [[R+r,0],[Math.max(.05,R-r),0],[R,r],[R,-r]])ring(a=>new V(Math.cos(a)*q,shape.r+y,Math.sin(a)*q));
 }else{
  for(let k=0;k<4;k++){const x=Math.cos(k*Math.PI/4),z=Math.sin(k*Math.PI/4);ring(a=>on(new V(x*Math.cos(a)*far,mid+Math.sin(a)*far,z*Math.cos(a)*far)))}
  for(const s of [-.6,0,.6])ring(a=>on(new V(Math.cos(a)*far,mid+s*far,Math.sin(a)*far)));
 }
 return loops;
}
// The inside of a block, log, cone or disc has sharp corners, as the room built round it has
function wallLoops(kind,[w,h,d]){
 const box=()=>loopsOf({kind:'flat',size:[w,h,d]},0),R=Math.min(w,d)/2,ring=f=>Array.from({length:49},(_,i)=>f(i/24*Math.PI)),four=[0,1,2,3].map(i=>i*Math.PI/2);
 if(kind==='block')return box();
 if(kind==='log')return [...[-d/2,0,d/2].map(z=>ring(a=>new V(Math.cos(a)*w/2,w/2+Math.sin(a)*w/2,z))),...four.map(a=>[-1,1].map(e=>new V(Math.cos(a)*w/2,w/2+Math.sin(a)*w/2,e*d/2)))];
 if(kind==='disc')return [...[0,h].map(y=>ring(a=>new V(Math.cos(a)*R,y,Math.sin(a)*R))),...four.map(a=>[0,h].map(y=>new V(Math.cos(a)*R,y,Math.sin(a)*R)))];
 if(kind==='cone')return [ring(a=>new V(Math.cos(a)*R,0,Math.sin(a)*R)),...four.map(a=>[new V(Math.cos(a)*R,0,Math.sin(a)*R),new V(0,h,0)])];
 return null;
}
function lines(loops,k,color,opacity){
 const pos=[];for(const l of loops)for(let i=1;i<l.length;i++)for(const v of [l[i-1],l[i]])pos.push(v.x/k[0],v.y/k[1],v.z/k[2]);
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
 const m=new T.LineSegments(g,new T.LineBasicMaterial({color,transparent:opacity<1,opacity,depthWrite:false}));m.raycast=()=>{};return m; // clicks go through the reach lines
}
// Where arrows stand, as [tip, direction]
function arrowSpots(shape,out,L){
 const [w,h,d]=shape.size,spots=[];
 if(shape.flat){const {up}=shape.sense(new V(0,h/2,0)),down=up.negate();for(const x of [-1,0,1])for(const y of [-1,0,1])for(const z of [-1,0,1])if((x+y+z)%2===0)spots.push([new V(x*w*.32,h/2+y*h*.32,z*d*.32).addScaledVector(down,L/2),down]);return spots}
 const loops=loopsOf(shape,0),every=shape.kind==='donut'?6:12;
 loops.forEach((l,j)=>{for(let i=0;i<l.length-1;i+=every){
  const at=l[(i+(j%2)*(every/2))%(l.length-1)],c=shape.core(at,new V()),u=at.clone().sub(c).normalize();
  const spot=out?[at.clone().addScaledVector(u,-L*.15),u]:[at.clone().addScaledVector(u,L*.25),u.clone().negate()];
  if(spots.length<60&&!spots.some(s=>s[0].distanceTo(spot[0])<L*1.1))spots.push(spot);
 }});
 return spots;
}
// The edges are thin rods and not lines, which a screen draws too thin to make a shape out
function solid(loops,spots,L,k,color){
 const parts=[],q=new T.Quaternion(),y=new V(0,1,0),pos=[],nor=[],idx=[],v=new V(),dir=new V(),thick=L*.035;
 for(const l of loops)for(let i=1;i<l.length;i++){
  const a=l[i-1],b=l[i];if(dir.subVectors(b,a).length()<1e-4)continue;q.setFromUnitVectors(y,dir.normalize());const at=pos.length/3;
  for(const [end,out] of [[a,-1],[b,1]])for(let j=0;j<4;j++){
   v.set(j===0?1:j===2?-1:0,0,j===1?1:j===3?-1:0).applyQuaternion(q);nor.push(v.x*k[0],v.y*k[1],v.z*k[2]);
   v.multiplyScalar(thick).add(end).addScaledVector(dir,out*thick*.5);pos.push(v.x/k[0],v.y/k[1],v.z/k[2]);
  }
  for(let j=0;j<4;j++){const n=(j+1)%4;idx.push(at+j,at+4+j,at+n,at+n,at+4+j,at+4+n)}
 }
 parts.push(new T.CylinderGeometry(L*.06,L*.06,L*.62,8).translate(0,-L*.69,0),new T.ConeGeometry(L*.19,L*.38,10).translate(0,-L*.19,0));
 for(const [tip,dir] of spots){
  q.setFromUnitVectors(y,dir);
  for(const g of parts){
   const at=pos.length/3,P=g.attributes.position,N=g.attributes.normal;
   for(let i=0;i<P.count;i++){v.fromBufferAttribute(P,i).applyQuaternion(q).add(tip);pos.push(v.x/k[0],v.y/k[1],v.z/k[2]);v.fromBufferAttribute(N,i).applyQuaternion(q);nor.push(v.x*k[0],v.y*k[1],v.z*k[2])}
   for(const i of g.index.array)idx.push(at+i);
  }
 }
 for(const g of parts)g.dispose();
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('normal',new T.Float32BufferAttribute(nor,3));g.setIndex(idx);
 const m=new T.Mesh(g,new T.MeshLambertMaterial({color,emissive:color,emissiveIntensity:.35}));m.castShadow=m.receiveShadow=false;return m;
}
function guide(part,kit){
 const g=kit.group(),k=(part.scale||[1,1,1]).map(v=>Math.abs(+v)||1),real=planetSize({size},part),field=fieldShape(part,real),out=hollow(part);
 const body=field.sense&&!field.flat?fieldShape({props:{...part.props,outward:false}},real):field;
 const L=Math.max(.5,Math.min(4,Math.min(...real)*.2)),color=out?OUT:IN;
 if(!field.sense)g.add(lines(loopsOf(body,part.props?.reach??10),k,color,.35));
 g.add(solid(out&&wallLoops(field.kind,real)||loopsOf(body,0),arrowSpots(body,out,L),L,k,color));
 g.userData.editorOnly=true;return g;
}

export default [{
 id:'gravity_shape',label:'Gravity Shape',category:'contraptions',tier:0,size,scaleMode:'xyz',scaleLimits:[.1,60],
 description:'A pull with nothing solid in it: flat, or shaped like a ball, block, log, ring, cone, disc or acorn. Put it round something solid to walk all the way round that, or turn it outward to walk on the inside of a room, a pipe or a hollow ball. It can move, turn and be switched like any other piece.',
 tags:['gravity','planet','field','orbit','magnet','inside','hollow'],props,buildMesh:guide,colliders:()=>[],create:(p,c)=>new GravityPart(p,c)
}];
