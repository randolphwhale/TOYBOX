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
const scenes=[
 ['Lass · Base layer','lass',{top:null,bottom:null,neck:null,hat:null},[],['front','q','side','qb','back']],
 ['Lass · Crouch','lass',null,crouch],
 ['Lass · Crawl','lass',null,[[10,'ShiftLeft'],[50,'ShiftLeft KeyW']]],
 ['Lass · Run and slide','lass',null,[[30,'KeyW'],[30,'KeyW ShiftLeft']]],
 ['Lass · Jump','lass',null,[[9,'KeyW'],[12,'Space KeyW'],[39,'KeyW']]],
 ['Lad · Skirt','lad',{bottom:['skirt']},crouch],
 ['Lass · Robe','lass',{top:['robe'],bottom:null},crouch],
 ['Lad · Long coat','lad',{top:['longcoat']},crouch],
 ['Lass · Rising kick','lass',null,[[10,'ShiftLeft'],[50,'ShiftLeft Mouse2'],[60,'']]],
 ['Lass · Air kick','lass',null,[[8,'Space'],[2,'Space Mouse2'],[50,'Space']]]
];
try {
const quick=process.argv.includes('--quick');
for (const old of (quick?[false]:[true,false])) {
 const plugin={name:'previous',setup(b){b.onLoad({filter:/(wardrobe\/parts|player\/drape)\.js$/},({path})=>({contents:execFileSync('git',['show','23f0ff16:'+relative(process.cwd(),path)],{encoding:'utf8'})}))}};
 const bundle=await build({entryPoints:['dev/lad/lab.js'],bundle:true,write:false,format:'iife',loader:{'.css':'empty'},define:{'import.meta.env.DEV':'false'},plugins:old?[plugin]:[]});
 const page=await browser.newPage();page.on('pageerror',e=>console.error(e.message));
 await page.addScriptTag({content:bundle.outputFiles[0].text});
 for(const [i,[label,who,wear,keys,views]] of scenes.entries()){
  if(quick&&[0,3,4].includes(i))continue;
  const setup=(wear?'p.model.setOutfit({wear:'+JSON.stringify(wear)+'});':'')+'for(let i=0;i<24;i++)step();';
  const opts={who,setup,keys,views:views||['side','q'],count:views?1:30,every:2,clip:true,w:300,h:320,dist:views?1.04:1.12,eyeY:views?.9:.78,
   probe:'const m=p.model,c=m.cloth||m.hem;return c.drapes.filter(d=>d.mesh.visible).map(d=>d.long)'};
  if(i===8)opts.every=4;
  if(quick) Object.assign(opts,{clip:false,from:i===8?22:10,every:i===8?12:5,count:5});
  const result=await page.evaluate(o=>window.lab.film(o),opts);
  if(quick)fs.writeFileSync(dir+'move'+i+'.jpg',Buffer.from(result.url.split(',')[1],'base64'));
  console.log(old,label,result.probe,[...new Set(result.log.map(l=>l[1]))]);
  (data[label]??=[]).push(result.clip);
  if(!i)fs.writeFileSync(dir+(old?'before':'after')+'.jpg',Buffer.from(result.clip[0].split(',')[1],'base64'));
 }
 await page.close();
}
if(!quick){
const html=fs.readFileSync('dev/lad/fitting.html','utf8').replace('__DATA__',()=>JSON.stringify(data));
fs.writeFileSync(dir+'Cloth.html',html);
const page=await browser.newPage();
await page.goto(pathToFileURL(dir+'Cloth.html').href);
await page.click('#pause');
for(let i=0;i<scenes.length;i++){
 await page.selectOption('#scene',String(i));
 await page.evaluate(()=>Promise.all(pair.flat().map(img=>img.decode())));
}
const sheet=await page.evaluate(async()=>{
 const c=document.createElement('canvas');c.width=1260;c.height=1980;const g=c.getContext('2d');
 for(const [r,p] of Object.values(frames).slice(1).entries()){
  for(const [j,n] of [2,6,10,15,19,23,28].entries())for(let a=0;a<2;a++){
    const im=new Image;im.src=p[a][n];await im.decode();
    g.drawImage(im,0,(j===3?348:14)+131,300,183,j*180,(2*r+a)*110,180,110);
  }
 }
 return c.toDataURL('image/jpeg',.94);
});
fs.writeFileSync(dir+'poses.jpg',Buffer.from(sheet.split(',')[1],'base64'));
}
} finally {await browser.close()}
