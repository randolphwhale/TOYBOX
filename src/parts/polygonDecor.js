import * as T from 'three';
import {box,cyl,poly} from '../collision/shapes.js';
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

/* Points, pivots and hitboxes are in drawing space. Only the mesh and proxy
   builders subtract the pivot. Level transforms happen afterwards, exactly once. */
export const LIMITS={
 layers:24, points:64, xy:[-8,8], z:[-4,4], depth:[.04,6],
 // A drawing may be 16 m across and 14 m deep. Its diagonal must also fit.
 size:[.1,24], file:512*1024
};
export const FINISHES={
 matte:  {label:'Matte',  roughness:.8, metalness:0,   light:0},
 enamel: {label:'Enamel', roughness:.23,metalness:.12, light:0},
 alloy:  {label:'Alloy',  roughness:.38,metalness:.66, light:.07},
 glow:   {label:'Glow',   roughness:.55,metalness:0,   light:.75}
};
const inRange=(n,[lo,hi])=>Number.isFinite(n)&&n>=lo&&n<=hi;
const text=(s,n)=>typeof s==='string'&&s.length<=n;
const hex=s=>typeof s==='string'&&/^#[0-9a-f]{6}$/i.test(s);
const record=o=>o!==null&&typeof o==='object'&&!Array.isArray(o);
const cross=([x,y],[u,v],[a,b])=>(u-x)*(b-y)-(v-y)*(a-x);
const apart=(a,b,c,d)=>Math.max(a,b)<Math.min(c,d)||Math.max(c,d)<Math.min(a,b);
export function outlineIssue(pts){
 if(!Array.isArray(pts)||pts.length<3)return 'Draw at least three corners.';
 const n=pts.length;
 if(n>LIMITS.points)return 'Use at most 64 corners.';
 for(let i=0;i<n;i++){
  const a=pts[i];
  if(!Array.isArray(a)||a.length!==2||!inRange(a[0],LIMITS.xy)||!inRange(a[1],LIMITS.xy))
   return 'Corner '+(i+1)+' needs X and Y from −8 to 8 m.';
 }
 let area=0;
 for(let i=0;i<n;i++){
  const a=pts[i],b=pts[(i+1)%n];
  // Adjacent centimetre positions can differ by 0.0099999999999998.
  if(Math.hypot(a[0]-b[0],a[1]-b[1])<.01-1e-12)return 'Separate the corners of edge '+(i+1)+' by at least 1 cm.';
  area+=a[0]*b[1]-b[0]*a[1];
  for(let j=i+2;j<n;j++){
   if(!i&&j===n-1)continue;
   const c=pts[j],d=pts[(j+1)%n];
   if(apart(a[0],b[0],c[0],d[0])||apart(a[1],b[1],c[1],d[1]))continue;
   if(cross(a,b,c)*cross(a,b,d)<=0&&cross(c,d,a)*cross(c,d,b)<=0)
    return 'Edges '+(i+1)+' and '+(j+1)+' cross or touch.';
  }
 }
 return Math.abs(area)>.002?'':'Widen this outline so it has a face.';
}
export const validOutline=pts=>!outlineIssue(pts);
export const designId=art=>text(art?.id,64)&&art.id.trim()?art.id:'';

const repairSign=[
 layer([[-.98,0],[.98,0],[1.08,.16],[.12,1.86],[-.12,1.86],[-1.08,.16]],'#ffa934',0,.16),
 layer([[-.07,.66],[.07,.66],[.12,1.33],[-.12,1.33]],'#56294e',.09,.05),
 layer(flower(0,.36,.12,6,1),'#56294e',.09,.05)
];
// Levels are recoverable, while a file import must never replace a draft
// with silently repaired data. Both paths use the same reader and limits.
export function readArtwork(raw=designs[0]){
 let issue='';
 const warn=s=>{if(!issue)issue=s};
 const layers=[],list=Array.isArray(raw?.layers)?raw.layers:[];
 if(!list.length||list.length>LIMITS.layers)warn('Use between 1 and 24 layers.');
 for(let i=0;i<Math.min(list.length,LIMITS.layers);i++){
  const q=list[i],prefix='Layer '+(i+1)+' · ',error=outlineIssue(q?.pts);
  if(error){warn(prefix+error);continue}
  const z=q.z===undefined?0:q.z,depth=q.depth===undefined ? .3 : q.depth;
  if(!inRange(z,LIMITS.z)||!inRange(depth,LIMITS.depth))warn(prefix+'Check the layer depth and front / back position.');
  if(q.color!==undefined&&!hex(q.color))warn(prefix+'Choose a six-digit colour.');
  if(q.finish!==undefined&&!(text(q.finish,16)&&Object.hasOwn(FINISHES,q.finish)))warn(prefix+'Unknown finish.');
  if(q.name!==undefined&&!text(q.name,32))warn(prefix+'Use a layer name of at most 32 letters.');
  const copy=layer(q.pts.map(a=>[...a]),hex(q.color)?q.color:'#5fc8ba',inRange(z,LIMITS.z)?z:0,inRange(depth,LIMITS.depth)?depth:.3);
  if(text(q.finish,16)&&Object.hasOwn(FINISHES,q.finish)&&q.finish!=='matte')copy.finish=q.finish;
  if(text(q.name,32)&&q.name.trim())copy.name=q.name.trim();
  layers.push(copy);
 }
 const pivot=raw?.pivot===undefined?[0,0,0]:raw.pivot;
 const pivotOK=Array.isArray(pivot)&&pivot.length===3&&[0,1,2].every(i=>inRange(pivot[i],LIMITS.xy));
 if(!pivotOK)warn('Give the pivot three coordinates from −8 to 8 m.');
 const r=raw?.hit===undefined?{}:raw.hit;
 const hit={kind:'none',w:2,h:3,d:1,x:0,y:0,z:0};
 if(!record(r)||r.kind!==undefined&&!['none','box','cylinder'].includes(r.kind))warn('Choose a supported collision shape.');
 else{
  if(r.kind)hit.kind=r.kind;
  for(const k of ['w','h','d','x','y','z']){
   if(r[k]===undefined)continue;
   if(!inRange(r[k],'whd'.includes(k)?LIMITS.size:LIMITS.xy))warn('Check the collision size and position.');
   else hit[k]=r[k];
  }
  if(r.stretch!==undefined&&typeof r.stretch!=='boolean')warn('Check the cylinder scaling mode.');
  if(r.stretch===true)hit.stretch=true;
 }
 if(issue)hit.kind='none';
 if(raw?.id!==undefined&&!text(raw.id,64))warn('Invalid design ID.');
 const named=text(raw?.name,40)&&raw.name.trim();
 if(raw?.name!==undefined&&!named)warn('Name your design in 1 to 40 letters.');
 const art={
  id:designId(raw),name:named||(layers.length?'Untitled design':'Repair design'),
  layers:layers.length?layers:structuredClone(repairSign),
  pivot:pivotOK?[...pivot]:[0,0,0],hit
 };
 return {art,issue};
}
export const cleanArt=raw=>readArtwork(raw).art;

export function drawingBounds(art){
 let x0=Infinity,y0=Infinity,z0=Infinity,x1=-Infinity,y1=-Infinity,z1=-Infinity;
 for(const q of art.layers){
  if(!q.pts.length)continue;
  for(const [x,y] of q.pts){
   x0=Math.min(x0,x);x1=Math.max(x1,x);
   y0=Math.min(y0,y);y1=Math.max(y1,y);
  }
  z0=Math.min(z0,q.z-q.depth/2);z1=Math.max(z1,q.z+q.depth/2);
 }
 if(x0===Infinity)return null;
 return {min:[x0,y0,z0],max:[x1,y1,z1],base:[(x0+x1)/2,y0,(z0+z1)/2],size:[x1-x0,y1-y0,z1-z0]};
}
const SIDES=48;
export function fitOutline(art){
 const b=drawingBounds(art);
 if(!b)return;
 const {hit}=art,[x,y,z]=b.base,[w,h,d]=b.size;
 const diameter=Math.hypot(w,d);
 const min=LIMITS.size[0];
 Object.assign(hit,{x,y,z,w:Math.max(min,hit.kind==='cylinder'?diameter:w),h:Math.max(min,h),d:Math.max(min,d)});
}
export function decorProxy({hit,pivot=[0,0,0]}){
 const {kind,w,h,d,x,y,z,stretch}=hit;
 const offset=[x-pivot[0],y-pivot[1],z-pivot[2]];
 if(kind==='box')return box(w,h,d,offset);
 if(kind!=='cylinder')return null;
 if(!stretch)return cyl(w/2,h,offset);
 // Tangent edges keep the entire fitted circle inside the polygon. The
 // half-step aligns four flat edges with the exact X and Z diameters.
 const radius=w/(2*Math.cos(Math.PI/SIDES));
 const ring=Array.from({length:SIDES},(_,i)=>{
  const a=2*Math.PI*(i+.5)/SIDES;
  return [radius*Math.cos(a),radius*Math.sin(a)];
 });
 return poly(ring,h,offset);
}

export function layerGeometry(q){
 const shape=new T.Shape(q.pts.map(([x,y])=>new T.Vector2(x,y)));
 return new T.ExtrudeGeometry(shape,{depth:q.depth,bevelEnabled:false});
}
export function layerMesh(q,index){
 const geometry=layerGeometry(q);
 const finish=FINISHES[q.finish]||FINISHES.matte;
 const mat=new T.MeshStandardMaterial({
  color:q.color,roughness:finish.roughness,metalness:finish.metalness,
  flatShading:true,polygonOffset:true,polygonOffsetFactor:0,polygonOffsetUnits:-index
 });
 if(finish.light){mat.emissive.copy(mat.color);mat.emissiveIntensity=finish.light}
 const mesh=new T.Mesh(geometry,mat);
 mesh.position.z=q.z-q.depth/2;
 mesh.castShadow=mesh.receiveShadow=true;
 return mesh;
}
export function decorMesh(art){
 const root=new T.Group(),[px,py,pz]=art.pivot||[0,0,0];
 for(const q of art.layers){
  if(!validOutline(q.pts))continue;
  const mesh=layerMesh(q,root.children.length);
  mesh.position.set(-px,-py,mesh.position.z-pz);
  root.add(mesh);
 }
 return root;
}

// An ordinary editor redraw asks for size and position every frame. Published
// art is replaced as a whole by LevelStore. A mutable studio draft is never cached.
const measured=new WeakMap();
const defaults=cleanArt();
function measure(art){
 const b=drawingBounds(art);
 return {size:b.size,base:b.base.map((n,i)=>n-art.pivot[i])};
}
const normal=measure(defaults);
function dimensions(p){
 const raw=p?.props?.$art;
 if(raw===undefined)return normal;
 if(!record(raw))return measure(cleanArt(raw));
 if(!measured.has(raw))measured.set(raw,measure(cleanArt(raw)));
 return measured.get(raw);
}
export const polygonDecor={
 id:'polygon_decor',manyColours:'The maker drew it and chose each colour, so each one stays separate.',category:'decor',inside:{when:['hit']},label:'Custom Decor',tags:['polygon','draw','workshop','sculpt','custom','decoration'],
 description:'Place and select to open the Polygon Studio. Draw layered shapes or reuse saved designs.',size:[3,4,1],scaleMode:'xyz',props:{},
 repeatMesh:true,
 sizeFor:p=>dimensions(p).size,
 baseFor:p=>dimensions(p).base,
 buildMesh:p=>{
  const raw=p.props?.$art,art=raw===undefined?defaults:cleanArt(raw);
  if(record(raw))measured.set(raw,measure(art));
  return decorMesh(art);
 },
 colliders:p=>{
  const proxy=decorProxy(p.props?.$art===undefined?defaults:cleanArt(p.props.$art));
  return proxy?[proxy]:[];
 }
};
