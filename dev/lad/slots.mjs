import {build} from 'esbuild';
import {chromium} from 'playwright';
import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
const who=process.argv[2], name=who==='lad'?'Lad':'Lass';
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
const clips={};
fs.mkdirSync('slots',{recursive:true});
try{
 const bundle=await build({entryPoints:['dev/lad/lab.js'],bundle:true,write:false,format:'iife',loader:{'.css':'empty'},define:{'import.meta.env.DEV':'false'}});
 const page=await browser.newPage();await page.addScriptTag({content:bundle.outputFiles[0].text});
 const S='wooden_sword',M='squeaky_mallet',B='toy_blaster',H='grappling_hook',D='discus';
 for(const [scene,ids,keys] of [
  ['Run and swap',[B,M,S],[[15,''],[24,'KeyW'],[2,'KeyW KeyC'],[26,'KeyW'],[2,'KeyW KeyC'],[27,'KeyW']]],
  ['Mallet swing',[M,H,D],[[18,''],[6,'Mouse2'],[72,'']]],
  ['Bow and sword',['bow',S],[[24,''],[2,'KeyC'],[70,'KeyW']]],
  ['Back gear',[B,H,'base_jetpack'],[[24,''],[2,'KeyC'],[70,'KeyW']]],
 ]) {
  clips[scene]=[];
  for(const old of [true,false]){
   const setup=(old?'p.model.setSpareWeapons=()=>{};':'')+'const eq=w.ctx.equipment;eq.reset();for(const id of '+JSON.stringify(ids.slice().reverse())+')eq.give(id);eq.select(eq.list.indexOf("'+ids[0]+'")); for(let i=0;i<30;i++)step(); if(eq.active!=="'+ids[0]+'")throw Error(eq.active);';
   const o={who,keys,setup,views:[[-1.7,1,3.8],[1.3,1.1,-4],'sideR'],eyeY:1.06,count:48,every:2,w:248,h:264,dist:1.26,clip:true,probe:'const m=p.model,e=w.ctx.equipment;return [e.active,e.left,e.stowed,!!m.leftWeapon,!!m.stowedWeapon,!!m.swingA]'};
   const a=await page.evaluate(o=>lab.film(o),o);
   console.log(scene,old,JSON.stringify(a.probe).slice(0,280));
   clips[scene].push(a.clip);
   if(!old){
    const sheet=await page.evaluate(async frames=>{
     const c=document.createElement('canvas');c.width=992;c.height=834;
     for(const [i,url] of frames.entries()){const im=new Image();im.src=url;await im.decode();c.getContext('2d').drawImage(im,i*248,0)}
     return c.toDataURL('image/jpeg',.94)
    },[3,15,25,39].map(i=>a.clip[i]));
    fs.writeFileSync('slots/'+name+scene.split(' ')[0]+'.jpg',Buffer.from(sheet.split(',')[1],'base64'));
   }
  }
 }
 const html=fs.readFileSync('dev/lad/low.html','utf8').replaceAll('__WHO__',name).replaceAll('Crouch','Spare weapons').replace('Three-quarter','Back').replace('>Side<','>Front<').replace('New motion','With spares').replace('</select></section>','<option value="2">Side</option></select></section>').replace('__DATA__',()=>JSON.stringify(clips));
 fs.writeFileSync('slots/'+name+'.html',html);
 await page.goto(pathToFileURL('slots/'+name+'.html').href);
 for(const key of Object.keys(clips)){
  await page.selectOption('#scene',key);
  await page.evaluate(()=>Promise.all(pair.flat().map(im=>im.decode())));
  await page.waitForFunction(()=>Number(document.querySelector('#frame').value)>5);
 }
}finally{await browser.close()}
