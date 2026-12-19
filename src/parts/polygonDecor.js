import * as T from 'three';
import {box,cyl} from '../collision/shapes.js';
const clamp=(n,l,h,f=0)=>Number.isFinite(n)?Math.max(l,Math.min(n,h)):f;
const rectangle=(x,y,w,h)=>[[x,y],[x+w,y],[x+w,y+h],[x,y+h]];
export function flower(x,y,r,n=6,ratio=.58){
 return Array.from({length:2*n},(_,i)=>{
  const a=i*Math.PI/n,b=r*(i%2?ratio:1);
  return [x+b*Math.sin(a),y+b*Math.cos(a)].map(v=>+v.toFixed(3));
 });
}
export const layer=(pts,color='#43bbaa',z=0,depth=.3)=>({pts,color,z,depth});
export const designs=[
 {name:'Sunwheel',layers:[
  layer(rectangle(-.11,0,.22,2.45),'#397960',0,.22),
  layer([[0,.65],[-.82,.86],[-1,1.43],[-.53,1.38],[0,.93]],'#87ca54',.12,.11),
  layer(flower(0,2.45,1.29,10,.65),'#ffb42f',.18,.25),
  layer(flower(0,2.45,.58,9,.97),'#a65239',.36,.18),
  layer(flower(-.17,2.64,.13,6,1),'#ffe2a9',.47,.05)]},
 {name:'Mint crystal',layers:[
  layer([[-1,0],[-1.56,1.42],[-1.13,2],[-.47,1.45],[0,0]],'#52abbe',-.26,.7),
  layer([[-.64,0],[-.73,2.53],[0,3.64],[.73,2.53],[.64,0]],'#54dfcc',0,.85),
  layer([[0,0],[0,3.64],[.73,2.53],[.64,0]],'#32acaf',.46,.1),
  layer([[.36,0],[.79,1.39],[1.56,1.93],[1.48,.89],[1.08,0]],'#abeae8',.26,.54)]},
 {name:'Mountain hut',layers:[
  layer(rectangle(-1.38,0,2.76,2),'#fff2bd',0,2),
  layer([[-1.83,1.85],[0,3.42],[1.83,1.85]],'#e26054',0,2.36),
  layer(rectangle(-.44,0,.88,1.28),'#73504d',1.04,.12),
  layer(flower(0,2.4,.31,7,1),'#77cdeb',1.205,.07),
  layer(rectangle(.21,.59,.12,.12),'#ffbf49',1.13,.08)]}
];
const cross=([x,y],[u,v],[a,b])=>(u-x)*(b-y)-(v-y)*(a-x);
export function validOutline(p){
 const n=p?.length;
 if(!Array.isArray(p)||n<3||n>64||!p.every(q=>Array.isArray(q)&&q.length===2&&q.every(x=>Number.isFinite(x)&&Math.abs(x)<=8)))return false;
 let area=0;
 for(let i=0;i<n;i++){
  const a=p[i],b=p[(i+1)%n];
  if(Math.hypot(a[0]-b[0],a[1]-b[1])<.01)return false;
  area+=a[0]*b[1]-b[0]*a[1];
  for(let j=i+2;j<n;j++){
   if(!i&&j===n-1)continue;
   const c=p[j],d=p[(j+1)%n];
   if([0,1].some(k=>Math.max(a[k],b[k])<Math.min(c[k],d[k])||Math.max(c[k],d[k])<Math.min(a[k],b[k])))continue;
   if(cross(a,b,c)*cross(a,b,d)<=0&&cross(c,d,a)*cross(c,d,b)<=0)return false;
  }
 }
 return Math.abs(area)>.002;
}
export function cleanArt(raw){
 const layers=Array.isArray(raw?.layers)?raw.layers.slice(0,24).filter(q=>validOutline(q?.pts)).map(q=>layer(q.pts.map(a=>[...a]),/^#[0-9a-f]{6}$/i.test(q.color)?q.color:'#5fc8ba',clamp(q.z,-4,4),clamp(q.depth,.04,6,.3))):[];
 const r=raw?.hit||{};
 return {id:String(raw?.id||'').slice(0,64),name:String(raw?.name||'Sunwheel').slice(0,40),layers:layers.length?layers:structuredClone(designs[0].layers),
  hit:{kind:['box','cylinder'].includes(r.kind)?r.kind:'none',w:clamp(r.w,.1,12,2),h:clamp(r.h,.1,12,3),d:clamp(r.d,.1,12,1),x:clamp(r.x,-5,5),y:clamp(r.y,-5,5),z:clamp(r.z,-5,5)}};
}
export function fitOutline(art){
 const hit=art.hit,points=art.layers.flatMap(q=>q.pts);
 if(!points.length)return;
 const bounds=a=>[Math.min(...a),Math.max(...a)];
 const [left,right]=bounds(points.map(p=>p[0])),[bottom,top]=bounds(points.map(p=>p[1]));
 const [back,front]=bounds(art.layers.flatMap(q=>[q.z-q.depth/2,q.z+q.depth/2]));
 const x=(left+right)/2,z=(front+back)/2;
 const width=hit.kind==='cylinder'?Math.hypot(right-left,front-back):right-left;
 Object.assign(hit,{x,y:bottom,z,w:Math.min(12,Math.max(.1,width)),h:Math.max(.1,top-bottom),d:Math.min(12,Math.max(.1,front-back))});
}
export function decorMesh(art){
 const root=new T.Group();
 for(const q of art.layers){
  if(!validOutline(q.pts))continue;
  const shape=new T.Shape(q.pts.map(([x,y])=>new T.Vector2(x,y)));
  const geo=new T.ExtrudeGeometry(shape,{depth:q.depth,bevelEnabled:false});
  geo.translate(0,0,q.z-q.depth/2);
  const mesh=new T.Mesh(geo,new T.MeshStandardMaterial({color:q.color,roughness:.8,flatShading:true,polygonOffset:true,polygonOffsetFactor:0,polygonOffsetUnits:-root.children.length}));
  mesh.castShadow=mesh.receiveShadow=true;root.add(mesh);
 }
 return root;
}
export const polygonDecor={
 id:'polygon_decor',category:'decor',label:'Custom Decor',tags:['polygon','draw','workshop','sculpt','custom','decoration'],
 description:'Place and select to open the Polygon Studio. Draw layered shapes or reuse saved designs.',size:[3,4,1],scaleMode:'xyz',props:{},
 buildMesh:p=>decorMesh(cleanArt(p.props?.$art)),
 colliders:p=>{
  const {kind,w,h,d,x,y,z}=cleanArt(p.props?.$art).hit;
  return kind==='box'?[box(w,h,d,[x,y,z])]:kind==='cylinder'?[cyl(w/2,h,[x,y,z])]:[];
 }
};
