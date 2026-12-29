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
 for(const name of ['ball_in','ball_out','carry_steps','carrystairs_crate','carry_triple','f_grab','roll','dive','pick_crate','throw_crate']){
  const a=await page.evaluate(o=>lab.film(o),{...SCENES[name],who,views:['q'],w:164,h:175});
  const mounted=a.log.some(x=>x[2]),carried=a.log.some(x=>x[3]);
  console.log('SCENE',who,name,mounted,carried,JSON.stringify(a.log));
  fs.writeFileSync(who+'-'+name+'.jpg',Buffer.from(a.url.split(',')[1],'base64'));
  if(name==='ball_in'&&!mounted||name==='ball_out'&&a.log.at(-1)[2]||/^(carry|f_grab|pick|throw)/.test(name)&&!carried||/^(throw|f_grab)/.test(name)&&a.log.at(-1)[3])failures.push(who+name);
 }
 await page.close();
}
}finally{await browser.close()}
assert.deepEqual(failures,[]);
