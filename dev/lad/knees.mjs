import {play} from './headless.mjs';
import {through} from './skirt.mjs';
import {SCENES} from './scenes.mjs';
for (const name of ['crouch','crawl','crouchslide']) {
 await play({...SCENES[name],who:'lass'},(p,f)=>{
  if(f%10!==0)return;
  const c=p.model.cloth,d=c.drapes[0];
  const round=arr=>Array.from(arr,v=>+v.toFixed(2));
  console.log('FIT',name,f,through(p.model),JSON.stringify([c.body.caps.map(x=>round(x.boot?x.a:x.b)),round(c.body.knees)]));
 });
}
process.exit(0);
