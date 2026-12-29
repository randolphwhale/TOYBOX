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
for(const who of ['lass']){
 let bad=0,peak=0,max=0,n=0;
 await play({...SCENES.lass_tired,who,keys:[[1080,'']]},(p,f)=>{
  if(p.model.mien!=='tired')throw Error('not tired at '+f);
  const hits=through(p.model);n++;if(hits)bad++;if(hits>max){peak=f;max=hits}
 });
 console.log('CHECK',who,n,bad,max,peak);
 if(bad)process.exit(1);
}
process.exit(0);
