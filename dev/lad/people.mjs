import {build} from 'esbuild';
import {chromium} from 'playwright';
import fs from 'node:fs';
import assert from 'node:assert/strict';
fs.mkdirSync('shots',{recursive:true});
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
try{
 const bundle=await build({entryPoints:['dev/lad/lab.js'],bundle:true,write:false,format:'iife',loader:{'.css':'empty'},define:{'import.meta.env.DEV':'false'}});
 const page=await browser.newPage();page.on('console',m=>{if(m.type()==='error') console.log(m.text().slice(0,200))});await page.addScriptTag({content:bundle.outputFiles[0].text});
 for(const who of ['lad','lass']) {
  const pics=[];
  for(const look of [{},{faceStyle:'button',hairTint:'chestnut'},{faceStyle:'round',skinTone:'umber',hairTint:'gold',hairStyle:'long'},{faceStyle:'freckles',skinTone:'honey',hairTint:'copper',hairStyle:'short'},{faceStyle:'bold',skinTone:'bronze',hairTint:'black',hairStyle:'short'}]){
   const o={who,noGround:true,level:[{type:'block',id:'floor',pos:[0,-1,0],scale:[40,1,40],yaw:0,rot:0,props:{}},...[{type:'start',id:'p',pos:[0,0,0],scale:[1,1,1],yaw:0,rot:0,props:{who,...look}}]],views:['front','q'],keys:[[30,''],[40,'KeyW']],from:5,count:2,every:37,w:212,h:235,dist:1.21,probe:'return [p.model.who,p.model.features]'};
   const a=await page.evaluate(o=>lab.film(o),o);console.log(a.probe);assert.deepEqual(a.probe,[who,look]);pics.push(a.url);
  }
  const url=await page.evaluate(async pics=>{const c=document.createElement('canvas');c.width=1060;c.height=470;const g=c.getContext('2d');for(const [i,src] of pics.entries()){const im=new Image();im.src=src;await im.decode();g.drawImage(im,0,14,212,235,i*212,0,212,235);g.drawImage(im,212,263,212,235,i*212,235,212,235)}return c.toDataURL()},pics);
  fs.writeFileSync('shots/'+who+'.png',Buffer.from(url.split(',')[1],'base64'));
 }
}finally{await browser.close()}
