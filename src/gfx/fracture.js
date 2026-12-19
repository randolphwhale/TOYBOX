// Joined, tapering fissures in the XY plane. A branch shares its root with
// the main fault. Each stroke narrows toward its tip, even on very wide walls.
import * as THREE from 'three';
const paths=[
 [[0,0],[-.13,.16],[-.07,.31],[-.25,.46],[-.22,.64],[-.4,.91]],
 [[-.07,.31],[.08,.4],[.1,.53],[.32,.67]],
 [[-.25,.46],[-.47,.49],[-.56,.65]],
 [[.08,.4],[.28,.39],[.42,.3]]
];
export function fracture(K,length,width,color,subtle=false){
 const vertices=[];
 for(const [k,path] of paths.entries()){
  if(subtle&&k>1)break;
  let previous;
  path.forEach(([x,y],i)=>{
   const a=path[Math.max(0,i-1)],b=path[Math.min(path.length-1,i+1)];
   const dx=b[0]-a[0],dy=b[1]-a[1],s=width*(k?.51:1)*(1-i/(path.length-1))/Math.hypot(dx,dy);
   const pair=[-1,1].map(d=>[x*length+d*dy*s,y*length-d*dx*s,0]);
   if(previous)vertices.push(...previous[0],...previous[1],...pair[0],...pair[0],...previous[1],...pair[1]);
   previous=pair;
  });
 }
 const geo=new THREE.BufferGeometry();
 geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));geo.computeVertexNormals();
 const m=new THREE.Mesh(geo,K.mat(color,{side:THREE.DoubleSide}));
 m.castShadow=false;return K.trim(m,3);
}
