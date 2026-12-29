import {SCENES} from './scenes.mjs';
import {build} from 'esbuild';
import {chromium} from 'playwright';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const b=await build({entryPoints:['dev/lad/lab.js'],bundle:true,write:false,format:'iife',loader:{'.css':'empty'},define:{'import.meta.env.DEV':'false'}});
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
const failures=[];
try{
for(const who of ['lad','lass']){
 const page=await browser.newPage();
 await page.addScriptTag({content:b.outputFiles[0].text});
 for(const delay of [12,6,16,3,20,24]){
  const name='f_grab';
  const keys=SCENES[name].keys.slice();keys.splice(5,0,[delay,'']);
  const a=await page.evaluate(o=>lab.film(o),{...SCENES[name],keys,who,views:['q'],w:164,h:175});
  const mounted=a.log.some(x=>x[2]),carried=a.log.some(x=>x[3]);
  console.log('SCENE',who,name,delay,carried);
  fs.writeFileSync(who+'-'+name+'.jpg',Buffer.from(a.url.split(',')[1],'base64'));
  if(carried)break;
  if(delay===24)failures.push(who);
 }
 await page.close();
}
}finally{await browser.close()}
assert.deepEqual(failures,[]);
