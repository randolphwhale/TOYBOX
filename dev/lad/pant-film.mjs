import {SCENES} from './scenes.mjs';
import {build} from 'esbuild';
import {chromium} from 'playwright';
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
fs.mkdirSync('pant',{recursive:true});
try{
 const bundle=await build({entryPoints:['dev/lad/lab.js'],bundle:true,write:false,format:'iife',loader:{'.css':'empty'},define:{'import.meta.env.DEV':'false'}});
 const page=await browser.newPage();await page.addScriptTag({content:bundle.outputFiles[0].text});
 for(const [i,x] of ['','.15,b-.025,c-.025,{...o,knee:.05}', '.17,b,c,{...o,knee:-.2}'].entries()){
 const setup=SCENES.lass_tired.setup+(x?';const a=p.model.lad,s=a.stand.bind(a);a.stand=(w,b,c,o)=>s('+x+')':'');
 const o={who:'lass',setup,views:['front','side','q','back'],eyeY:.57,from:48,count:6,every:7,w:210,h:172,dist:.57,probe:'return p.model.mien'};
 const a=await page.evaluate(o=>lab.film(o),o);
 console.log('POSE',a.probe);
 fs.writeFileSync('pant/'+i+'.jpg',Buffer.from(a.url.split(',')[1],'base64'));
 }
}finally{await browser.close()}
