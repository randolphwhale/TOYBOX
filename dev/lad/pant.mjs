import {play} from './headless.mjs';
import * as T from 'three';
function through(m){
 m.root.updateMatrixWorld(true);
 const skirt=m.skirt, ray=new T.Raycaster(),v=new T.Vector3(),o=new T.Vector3(),d=new T.Vector3();
 const P=skirt.geometry.attributes.position;
 const legs=m.limbs.leg.map(l=>l.mesh);
 for(const a of legs){a.geometry.computeBoundingSphere();a.geometry.computeBoundingBox()}
 let count=0;
 const edge=(i,j)=>{
  o.fromBufferAttribute(P,i).applyMatrix4(skirt.matrixWorld);
  d.fromBufferAttribute(P,j).applyMatrix4(skirt.matrixWorld).sub(o);
  ray.far=d.length();ray.set(o,d.normalize());
  if(ray.intersectObjects(legs,false).length)count++;
 };
 for(let i=0;i<P.count-9;i+=9)for(let r=1;r<=4;r++){
  const j=i+r;edge(j,j+9);edge(j+9,j);
  if(r<4){edge(j,j+1);edge(j+1,j);edge(j,j+10);edge(j+10,j)}
 }
 return count;
}
import {SCENES} from './scenes.mjs';
const trial=async (width,knee,z,dy)=>{
 let bad=0,max=0,count=0,peak=0;
 const setup=SCENES.lass_tired.setup+`;const a=p.model.lad,s=a.stand.bind(a);a.stand=(x,b,c,o)=>s(${width},b+${z},c+${z},{...o,knee:${knee}});const pose=a.pose.bind(a);a.pose=(dt,p,sp,T,st)=>{pose(dt,p,sp,T,st);T.bodyY+=${dy}}`;
 await play({who:'lass',setup,keys:[[980,'']]},(p,f)=>{
  if(f%5)return;
  const n=through(p.model);if(n>max){max=n;peak=f}if(n)bad++;count+=n;
  if(!width&&f===120)console.log('STATE',p.model.mien);
 });
 console.log('SAMPLE',width,knee,z,dy,'bad',bad,'max',max,'count',count,'peak',peak);
};
for(const [w,k] of [[.17,.35],[.17,.2],[.17,.1],[.17,.05],[.17,0],[.17,-.1],[.17,-.2],[.16,.05],[.15,.05]])for(const z of [0,-.02])for(const dy of [0])await trial(w,k,z,dy);
process.exit(0);
