import {build} from 'esbuild';
import {chromium} from 'playwright';
import fs from 'node:fs';
import assert from 'node:assert/strict';
fs.mkdirSync('shots',{recursive:true});
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
try{
 const bundle=await build({entryPoints:['dev/lad/lab.js'],bundle:true,write:false,format:'iife',loader:{'.css':'empty'},define:{'import.meta.env.DEV':'false'}});
 const page=await browser.newPage();page.on('console',m=>{if(m.type()==='error') console.log(m.text().slice(0,200))});await page.addScriptTag({content:bundle.outputFiles[0].text});
 page.on('pageerror',e=>console.log(String(e)));
 for(const who of ['lad','lass'])for(const type of ['lassmobile','ladmobile'])for(const old of [false,true]){
   if(old && (who!=='lad'||type!=='lassmobile'))continue;
   const setup="window.changes=[];w.entities;const k=w.entities.find(x=>x.isKart);p.mount(k);"+(old?"const l=p.model.lad,b=l.legs.bind(l);l.legs=(x,...a)=>x===-1.18?b(-1.4,.8,.14,-.05):b(x,...a);for(const boot of p.model.boots)Object.defineProperty(boot,'visible',{get:()=>true,set:()=>{}});":"");
   const o={who,old,settings:{kartDrive:'new'},start:[3,0,0],level:[{type,id:'kart',pos:[0,0,0],scale:[1,1,1],rot:0,yaw:0,props:{}}],setup,views:['front','side','q'],from:24,count:old?1:7,every:40,w:360,h:300,eyeY:.66,dist:1.16,keys:[[24,''],[33,'KeyW KeyD'],[10,'KeyW KeyD Space'],[170,'']],probe:"return [w.entities.find(e=>e.isKart).part.type,window.changes,p.model.who,p.model.tgt.kneeL]"};
   const a=await page.evaluate(o=>lab.film(o),o);
   console.log('SHOES',type,who,old,JSON.stringify(a.probe),JSON.stringify(a.log));
   fs.writeFileSync('shots/'+(old?'before':who+'-'+type)+'.jpg',Buffer.from(a.url.split(',')[1],'base64'));
   assert.equal(a.probe[0],type); if(!old)for(const f of [184,224,264])assert(a.probe[1].some(([frame])=>frame===f)); if(!old)assert(!a.probe[1].some(([frame])=>frame<184));
 }
}finally{await browser.close()}


