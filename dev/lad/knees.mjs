import {play} from './headless.mjs';
import {through} from './skirt.mjs';
import {SCENES} from './scenes.mjs';
for (const name of ['crouch','crawl','crouchslide']) {
 await play({...SCENES[name],who:'lass'},(p,f)=>{
  if(f%10!==0)return;
  const c=p.model.cloth,d=c.drapes[0];
  const round=arr=>Array.from(arr,v=>+v.toFixed(2));
  console.log('FIT',name,f,through(p.model),JSON.stringify([round(c.body.caps[0].b),round(c.body.knees.slice(0,13)),round(d.ang.slice(0,13)),round(d.ang.slice(-48,-35))]));
 });
}
process.exit(0);
