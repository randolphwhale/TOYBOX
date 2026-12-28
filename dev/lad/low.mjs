import {play} from './headless.mjs';
import {SCENES} from './scenes.mjs';
import * as T from 'three';
const v=new T.Vector3(),r=x=>+x.toFixed(3);
function height(obj){
 let high=-Infinity,low=Infinity;
 obj.traverseVisible(o=>{
  if(!o.isMesh||!o.geometry.attributes.position||o.material.transparent&&o.material.opacity<0.1)return;
  const a=o.geometry.attributes.position;
  for(let i=0;i<a.count;i++){const y=v.fromBufferAttribute(a,i).applyMatrix4(o.matrixWorld).y;low=Math.min(y,low);high=Math.max(y,high)}
 });
 return [r(low),r(high)];
}
for(const who of ['lad','lass'])await play({who,keys:[[30,''],[45,'ShiftLeft'],[48,'ShiftLeft KeyW'],[45,'']]},(p,f)=>{
 if(![28,72,95,117,164].includes(f))return;
 const m=p.model;m.root.updateMatrixWorld(true);
 console.log('MEASURE',who,f,p.state,JSON.stringify({body:height(m.bodyG),head:height(m.head),hand:height(m.mittens[0]),boot:height(m.boots[0]),skirt:m.skirt&&height(m.skirt),capsule:p.body.height,knees:(m.cloth||m.hem)?.body?.caps?.filter(c=>c.top).map(c=>c.b.map(r))}));
});
process.exit(0);
