import {build} from 'esbuild';
import {chromium} from 'playwright';
import fs from 'node:fs';
import assert from 'node:assert/strict';
fs.mkdirSync('views',{recursive:true});
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
try{
 const bundle=await build({entryPoints:['dev/lad/lab.js'],bundle:true,write:false,format:'iife',loader:{'.css':'empty'},define:{'import.meta.env.DEV':'false'}});
 const page=await browser.newPage(); await page.addScriptTag({content:bundle.outputFiles[0].text});
 for(const who of ['lad','lass'])for(const heal of [false,true]){
   const setup='for(let i=0;i<8;i++){p.iframes=0;p.hurt(1,{knockback:false,attacker:{isEnemy:true,part:{props:{$power:1.2}}}})}'+(heal?'for(let i=0;i<340;i++) step();w.ctx.game.heal(1);':'');
   const o={who,setup,settings:{health:{show:who==='lad'?'number':'bar',max:100,hit:10}},views:['front','q'],from:140,count:5,every:62,w:186,h:210,dist:1.08,probe:'return [p.model.who,w.ctx.game.health,p.model.mien==="tired"]'};
   const result=await page.evaluate(o=>lab.film(o),o);
   console.log(result.probe);assert.deepEqual(result.probe,[who,heal?14:4,!heal]);
   fs.writeFileSync('views/'+who+(heal?'14':'4')+'.jpg',Buffer.from(result.url.split(',')[1],'base64'));
 }
}finally{await browser.close()}
