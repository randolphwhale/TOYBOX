// Models of planets, built from the same shape as the pull and the hitbox (play/planetShapes.js), at real size.
import * as THREE from 'three';
import {terrainGrass,terrainEarth,grassFacesOf} from './terrainBlock.js';
import {bladesFor,bladeSeed} from './grassBlades.js';

const V=THREE.Vector3;
// Push a point of a sharp box out to the rounded planet. Layers above or below the surface keep their distance from it.
export function bend(shape,p,out=new V()){
 if(shape.warp)return shape.warp(p,out); // land that follows a 2D Path (gfx/bandLand.js)
 const {lo,hi}=shape;out.copy(p).clamp(lo,hi);
 const x=p.x-out.x,y=p.y-out.y,z=p.z-out.z,l=Math.hypot(x,y,z);
 if(l<1e-9)return out;
 const k=Math.max(Math.abs(x),Math.abs(y),Math.abs(z))/l;
 return out.set(out.x+x*k,out.y+y*k,out.z+z*k);
}
function finish(geo,scale){ // metres -> the piece's own units; the scale is applied again when it is drawn
 const p=geo.attributes.position,n=geo.attributes.normal,[a,b,c]=scale,v=new V();
 geo.userData.worldUV=true;
 for(let i=0;i<p.count;i++){
  p.setXYZ(i,p.getX(i)/a,p.getY(i)/b,p.getZ(i)/c);
  v.set(n.getX(i)*a,n.getY(i)*b,n.getZ(i)*c).normalize();n.setXYZ(i,v.x,v.y,v.z);
 }
 geo.computeBoundingBox();geo.computeBoundingSphere();return geo;
}
export function toPart(geo,scale){
 if(!geo.attributes.tbL){geo.setAttribute('tbL',geo.attributes.position.clone());geo.setAttribute('tbN',geo.attributes.normal.clone())}
 if(!geo.attributes.color)geo.setAttribute('color',new THREE.Float32BufferAttribute(new Float32Array(geo.attributes.position.count*3).fill(1),3));
 return finish(geo,scale);
}
export const scaleOf=part=>{const s=part?.scale;return Array.isArray(s)?s.map(v=>Math.abs(v)||1):[1,1,1].map(()=>Math.abs(s)||1)};

// Terrain grass over a whole closed surface (geo in metres), with the occasional blade
export function grassSkin(geo,part,scale){
 const grass=terrainGrass(part?.props?.$look?.palette),g=new THREE.Group();
 const P=geo.attributes.position,N=geo.attributes.normal,I=geo.index.array,sums=[],a=new V(),b=new V(),c=new V();let area=0;
 for(let i=0;i<I.length;i+=3){
  a.fromBufferAttribute(P,I[i]);b.fromBufferAttribute(P,I[i+1]).sub(a);c.fromBufferAttribute(P,I[i+2]).sub(a);sums.push(area+=b.cross(c).length()/2);
 }
 const sample=R=>{
  const t=R()*area;let lo=0,hi=sums.length-1;while(lo<hi){const m=lo+hi>>1;if(sums[m]<t)lo=m+1;else hi=m}
  let u=R(),v=R();if(u+v>1){u=1-u;v=1-v}
  const mix=A=>{a.fromBufferAttribute(A,I[lo*3]).multiplyScalar(1-u-v);b.fromBufferAttribute(A,I[lo*3+1]);c.fromBufferAttribute(A,I[lo*3+2]);return a.addScaledVector(b,u).addScaledVector(c,v)};
  return {p:mix(P).toArray(),n:mix(N).normalize().toArray()};
 };
 const blades=bladesFor([{sample,area}],{grass,seed:bladeSeed(part?.id)%8,scale,density:.1});
 const mesh=new THREE.Mesh(toPart(geo,scale),grass.wrapped());mesh.castShadow=mesh.receiveShadow=true;g.add(mesh);if(blades)g.add(blades);
 return g;
}

// Land as a planet is grass all over, or, with no face of grass chosen, bare earth all over
export function wholeSkin(geo,part,scale){
 const pr=part?.props;if(!Array.isArray(pr?.grass)||pr.grass.length)return grassSkin(geo,part,scale);
 const earth=terrainEarth(pr.$look?.palette),strata=pr.sides==='v1',P=geo.attributes.position,N=geo.attributes.normal,uv=[],color=[];
 for(let i=0;i<P.count;i++){const shade=.72+.28*Math.min(1,Math.max(0,(N.getY(i)+1)/1.4));uv.push((P.getX(i)+P.getZ(i))/4,strata?.37:0);color.push(shade,shade,shade)}
 geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geo.setAttribute('color',new THREE.Float32BufferAttribute(color,3));
 const mesh=new THREE.Mesh(toPart(geo,scale),strata?earth.strata():earth.stepped(1)[0].mat);mesh.castShadow=mesh.receiveShadow=true;return new THREE.Group().add(mesh);
}

// A whole rounded block in one smooth skin, or only the given faces of it
const SIDES=[['right','left'],['top','bottom'],['front','back']];
export function roundedBlock(shape,faces){
 const [w,h,d]=shape.size,lo=[-w/2,0,-d/2],hi=[w/2,h,d/2],r=shape.r,n=Math.max(4,Math.min(12,Math.round(3+r*1.4)));
 // Even steps of angle round the edge, and one long step across the flat
 const lines=k=>{
  const out=[];for(let i=0;i<=n;i++)out.push(lo[k]+r-r*Math.tan((1-i/n)*Math.PI/4));
  const flat=hi[k]-lo[k]-2*r,m=Math.max(1,Math.min(24,Math.round(flat/4)));
  for(let i=1;i<m;i++)out.push(lo[k]+r+flat*i/m);
  for(let i=0;i<=n;i++)out.push(hi[k]-r+r*Math.tan(i/n*Math.PI/4));
  return out;
 };
 const L=[lines(0),lines(1),lines(2)],pos=[],nor=[],uv=[],idx=[],p=new V(),q=new V(),c=new V();
 for(const a of [0,1,2])for(const s of [1,-1]){
  if(faces&&!faces.includes(SIDES[a][s>0?0:1]))continue;
  const b=(a+1)%3,e=(a+2)%3,start=pos.length/3,cols=L[b].length;
  for(const y of L[e])for(const x of L[b]){
   p.setComponent(a,s>0?hi[a]:lo[a]).setComponent(b,x).setComponent(e,y);
   bend(shape,p,q);c.copy(p).clamp(shape.lo,shape.hi);c.subVectors(q,c).normalize();
   pos.push(q.x,q.y,q.z);nor.push(c.x,c.y,c.z);uv.push(x/4,y/4);
  }
  for(let j=0;j<L[e].length-1;j++)for(let i=0;i<cols-1;i++){
   const A=start+j*cols+i,B=A+1,C=A+cols,D=C+1;
   if(s>0)idx.push(A,B,D,A,D,C);else idx.push(A,D,B,A,C,D);
  }
 }
 return geometry(pos,nor,uv,idx);
}
export function geometry(pos,nor,uv,idx,color){
 const g=new THREE.BufferGeometry(),f=(a,n)=>new THREE.Float32BufferAttribute(a,n);
 g.setAttribute('position',f(pos,3));g.setAttribute('normal',f(nor,3));g.setAttribute('uv',f(uv,2));
 if(color)g.setAttribute('color',f(color,3));
 g.setIndex(idx);return g;
}

// Bend an existing block model round the planet's edges. Long triangles are divided first, by a rule that looks only at the
// two ends of an edge, so that neighbours always divide alike and no gaps open.
export function bendModel(root,shape,scale){
 const a=new V(),b=new V(),m=new V(),u=new V();
 root.updateMatrixWorld(true);
 const back=root.matrixWorld.clone().invert(),S=new THREE.Matrix4().makeScale(...scale);
 root.traverse(o=>{
  if(!o.isMesh||!o.geometry?.attributes?.position||o.isInstancedMesh)return;
  const to=S.clone().multiply(back).multiply(o.matrixWorld),from=to.clone().invert();
  const src=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone(),names=Object.keys(src.attributes).filter(k=>src.attributes[k].itemSize<=4);
  const read=i=>{const v={};for(const k of names){const t=src.attributes[k];v[k]=Array.from({length:t.itemSize},(_,j)=>t.array[i*t.itemSize+j])}
   v.position=a.fromArray(v.position).applyMatrix4(to).toArray();return v};
  const half=(p,q)=>{const v={};for(const k of names)v[k]=p[k].map((x,j)=>(x+q[k][j])/2);return v};
  const long=(p,q)=>{
   a.fromArray(p.position);b.fromArray(q.position);if(a.distanceToSquared(b)<.0025)return false;
   m.copy(a).add(b).multiplyScalar(.5);const err=bend(shape,m,u).distanceTo(bend(shape,a,new V()).add(bend(shape,b,new V())).multiplyScalar(.5));
   if(err>.025)return true;
   // a quarter from either end: the triangle on the other side reads this edge backwards, and has to agree
   const A=bend(shape,a,new V()),B=bend(shape,b,new V()),off=t=>bend(shape,m.copy(a).lerp(b,t),u).distanceTo(m.copy(A).lerp(B,t))>.025;return off(.25)||off(.75);
  };
  const out={};for(const k of names)out[k]=[];
  const emit=v=>{for(const k of names)out[k].push(...v[k])};
  const cut=(p,q,r,depth)=>{
   const pq=depth<9&&long(p,q),qr=depth<9&&long(q,r),rp=depth<9&&long(r,p);
   if(!pq&&!qr&&!rp){emit(p);emit(q);emit(r);return}
   const x=pq&&half(p,q),y=qr&&half(q,r),z=rp&&half(r,p),d=depth+1;
   if(x&&y&&z){cut(p,x,z,d);cut(x,q,y,d);cut(z,y,r,d);cut(x,y,z,d)}
   else if(x&&y){cut(x,q,y,d);cut(p,x,y,d);cut(p,y,r,d)}
   else if(y&&z){cut(y,r,z,d);cut(q,y,z,d);cut(q,z,p,d)}
   else if(z&&x){cut(z,p,x,d);cut(r,z,x,d);cut(r,x,q,d)}
   else if(x){cut(p,x,r,d);cut(x,q,r,d)}
   else if(y){cut(q,y,p,d);cut(y,r,p,d)}
   else{cut(r,z,q,d);cut(z,p,q,d)}
  };
  const groups=src.groups.length?src.groups:[{start:0,count:src.attributes.position.count,materialIndex:0}],marks=[];
  for(const g of groups){
   const begin=out.position.length/3;
   for(let i=g.start;i<g.start+g.count;i+=3)cut(read(i),read(i+1),read(i+2),0);
   marks.push([begin,out.position.length/3-begin,g.materialIndex]);
  }
  // Turn the normals with the surface
  const N=new THREE.Matrix3().getNormalMatrix(to),n=new V(),t1=new V(),t2=new V(),e=.004,P=out.position;
  for(let i=0;i<P.length;i+=3){
   a.fromArray(P,i);n.fromArray(out.normal,i).applyMatrix3(N).normalize();
   t1.set(Math.abs(n.y)<.9?0:1,Math.abs(n.y)<.9?1:0,0).cross(n).normalize();t2.crossVectors(n,t1);
   const side=t=>bend(shape,m.copy(a).addScaledVector(t,e),new V()).sub(bend(shape,m.copy(a).addScaledVector(t,-e),new V()));
   n.crossVectors(side(t1),side(t2)).normalize();
   bend(shape,a,u);
   if(out.tbL){u.toArray(out.tbL,i);n.toArray(out.tbN,i)}
   u.applyMatrix4(from);P[i]=u.x;P[i+1]=u.y;P[i+2]=u.z;
   n.applyMatrix3(new THREE.Matrix3().getNormalMatrix(from)).normalize();out.normal[i]=n.x;out.normal[i+1]=n.y;out.normal[i+2]=n.z;
  }
  const g=new THREE.BufferGeometry();
  for(const k of names)g.setAttribute(k,new THREE.Float32BufferAttribute(out[k],src.attributes[k].itemSize));
  if(Array.isArray(o.material))for(const [s,c,i] of marks)g.addGroup(s,c,i);
  g.userData={...o.geometry.userData};delete g.userData.shared;
  g.computeBoundingBox();g.computeBoundingSphere();o.geometry=g;
 });
 return root;
}

// A small planet with grass on some sides: one smooth skin, each side in its own material
function patchedBlock(shape,part,scale,faces){
 const bare=SIDES.flat().filter(f=>!faces.includes(f)),g=faces.length?grassSkin(roundedBlock(shape,faces),part,scale):new THREE.Group();
 const earth=terrainEarth(part.props?.$look?.palette),strata=part.props?.sides==='v1',geo=roundedBlock(shape,bare),P=geo.attributes.position,uv=geo.attributes.uv;
 for(let i=0;i<P.count;i++)uv.setXY(i,(P.getX(i)+P.getZ(i))/earth.tile,P.getY(i)/(strata?earth.band:earth.tile));
 const mesh=new THREE.Mesh(toPart(geo,scale),strata?earth.strata():earth.stepped(shape.size[1])[0].mat);mesh.castShadow=mesh.receiveShadow=true;g.add(mesh);return g;
}

// The skin of a block that has become a planet
export function planetSkin(def,part,shape,build){
 const scale=scaleOf(part);
 if(def.grassFaces){
  const faces=part.props?.grass;
  // Grass all round, unless the maker chose the faces. Then it is the block as it was, layers and all, with its edges bent round
  const all=grassFacesOf(faces??['top']);
  if(all.length===6||all.length===1&&all[0]==='top')return grassSkin(roundedBlock(shape),part,scale);
  if(!all.length||[...shape.size].sort((a,b)=>a-b)[1]<4)return patchedBlock(shape,part,scale,all); // all earth: one round skin, as a Ring's (the edges of its layers drew hard lines round it), or too tight a curve for layers and a thick lip of grass
 }
 const model=build();
 if(!def.id.startsWith('vw_')&&!def.grassFaces){
  // The plain blocks are one material on a box: wrap that material round one smooth skin
  let best=null,size=0;model.traverse(o=>{const n=o.isMesh&&!o.isInstancedMesh?o.geometry.boundingSphere?.radius??(o.geometry.computeBoundingSphere(),o.geometry.boundingSphere.radius):0;if(n>size){size=n;best=o}});
  if(best){
   const list=[].concat(best.material),mat=list.find(m=>m.map)||list[0],mesh=new THREE.Mesh(toPart(roundedBlock(shape),scale),mat),g=new THREE.Group();
   mesh.castShadow=mesh.receiveShadow=true;g.add(mesh);return g;
  }
 }
 return bendModel(model,shape,scale);
}
