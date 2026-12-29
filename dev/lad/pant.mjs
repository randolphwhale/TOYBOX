import {play} from './headless.mjs';
import {through} from './skirt.mjs';
import {SCENES} from './scenes.mjs';
const trial=async (width,knee,z,dy)=>{
 let bad=0,max=0,count=0,peak=0;
 const setup=SCENES.lass_tired.setup+`;const a=p.model.lad,s=a.stand.bind(a);a.stand=(x,b,c,o)=>s(${width},b+${z},c+${z},{...o,knee:${knee}});const pose=a.pose.bind(a);a.pose=(dt,p,sp,T,st)=>{pose(dt,p,sp,T,st);T.bodyY+=${dy}}`;
 await play({who:'lass',setup,keys:[[500,'']]},(p,f)=>{
  if(f%6)return;
  const n=through(p.model);if(n>max){max=n;peak=f}if(n)bad++;count+=n;
  if(!width&&f===120)console.log('STATE',p.model.mien);
 });
 console.log('SAMPLE',width,knee,z,dy,'bad',bad,'max',max,'count',count,'peak',peak);
};
for(const [w,k] of [[.17,.35],[.17,.05],[.15,.05],[.145,-.2],[.155,-.4],[.165,-.15]])for(const z of [0,-.025,-.045])for(const dy of [0,.015])await trial(w,k,z,dy);
process.exit(0);
