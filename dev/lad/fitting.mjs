import {build} from 'esbuild';
import {chromium} from 'playwright';
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import {relative} from 'node:path';
import {pathToFileURL} from 'node:url';
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
const data={}, dir='dist-fit/';
fs.mkdirSync(dir,{recursive:true});
const crouch=[[8,''],[29,'ShiftLeft'],[23,'']];
const scenes=['smock','robe','longcoat'].flatMap(top=>[crouch,[[10,'ShiftLeft'],[50,'ShiftLeft KeyW']]].map(keys=>[top,'lad',{top:[top],bottom:['shorts']},keys]));try {
const quick=process.argv.includes('--quick');
for (const old of (quick?[false]:[true,false])) {
 const plugin={name:'previous',setup(b){b.onLoad({filter:/(wardrobe\/parts|player\/drape)\.js$/},({path})=>({contents:execFileSync('git',['show','23f0ff16:'+relative(process.cwd(),path)],{encoding:'utf8'})}))}};
 const bundle=await build({entryPoints:['dev/lad/lab.js'],bundle:true,write:false,format:'iife',loader:{'.css':'empty'},define:{'import.meta.env.DEV':'false'},plugins:old?[plugin]:[]});
 const page=await browser.newPage();page.on('pageerror',e=>console.error(e.message));
 await page.addScriptTag({content:bundle.outputFiles[0].text});
 for(const [i,[label,who,wear,keys,views]] of scenes.entries()){
  
  const setup=(wear?'p.model.setOutfit({wear:'+JSON.stringify(wear)+'});':'')+'for(let i=0;i<24;i++)step();';
  const opts={who,setup,keys,views:views||['side','qb'],count:views?1:30,every:2,clip:true,w:225,h:240,dist:views?1.04:1.12,eyeY:views?.9:.78,
   probe:'const m=p.model,c=m.cloth||m.hem;return c.drapes.filter(d=>d.mesh.visible).map(d=>d.long)'};
  if(i===8)opts.every=4;
  if(quick) Object.assign(opts,{clip:false,from:i===8?22:10,every:i===8?12:5,count:5});
  const result=await page.evaluate(o=>window.lab.film(o),opts);
  if(quick)fs.writeFileSync(dir+'move'+i+'.jpg',Buffer.from(result.url.split(',')[1],'base64'));
  console.log(old,label,result.probe,[...new Set(result.log.map(l=>l[1]))]);
 }
 await page.close();
}
}finally{await browser.close()}
