import {SCENES} from './scenes.mjs';
import {build} from 'esbuild';
import {chromium} from 'playwright';
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const who=process.argv[2],S='ShiftLeft',A='Mouse2',Q='Mouse0';
const moves={
 'Crouch and crawl':[[8,''],[26,S],[62,S+' KeyW'],[12,S]],
 'Walk':[[8,''],[66,'KeyW'],[12,'']],
 'Throw and recover':[[10,''],[3,'Mouse2'],[85,'']],
 'Crawl alongside empty hand':[[20,S],[62,S+' KeyW']],
 'Walk alongside empty hand':[[72,'KeyW']]
};
const full=process.argv.includes('--full'),dir='dist-low/';
fs.mkdirSync(dir,{recursive:true});
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
const clips={};
const hands={};
try{
for(const old of full?[true,false]:[false]){
 const plugin={name:'old',setup(b){b.onLoad({filter:/discPose\.js$/},({path})=>({contents:execFileSync('git',['show','3c44a2ac:src/play/player/'+path.split('/').pop()],{encoding:'utf8'})}))}};
 const bundle=await build({entryPoints:['dev/lad/lab.js'],bundle:true,write:false,format:'iife',loader:{'.css':'empty'},define:{'import.meta.env.DEV':'false'},plugins:old?[plugin]:[]});
 const page=await browser.newPage();page.on('pageerror',e=>console.error(e.message));
 await page.addScriptTag({content:bundle.outputFiles[0].text});
 for(const [i,[name,keys]] of Object.entries(moves).entries()){
  const from=i>=9?keys[0][0]-4:0, len=keys.reduce((sum,[n])=>sum+n,0)-from;
  const opts={who,keys,from,clip:full,w:full?248:185,h:full?264:194,views:['side','q'],eyeY:1.12,dist:i>=3?1.43:1.26,every:full?2:Math.floor(len/8),count:full?Math.ceil(len/2):8};
  opts.views=['sideR','front'];
  if(!old||i<3)opts.setup="w.ctx.equipment.give('discus');for(let i=0;i<24;i++)step()";
  else opts.setup="for(let i=0;i<24;i++)step()";
  const a=await page.evaluate(o=>lab.film(o),opts);
  if(i===2)console.log('Thrown',a.log.some(l=>l[2]));
  if(i>=3){
    if(old)hands[i]=a.log;
    else console.log('Hand error after settling',name,Math.max(...a.log.slice(13).map(([f,s,out,x,y,z],k)=>{
      const b=hands[i][k+13];return Math.hypot(x-b[3],y-b[4],z-b[5]);
    })));
  }
  console.log('MOTION',name,[...new Set(a.log.map(l=>l[1]))].join('/'));
  if(full){
   (clips[name]??=[]).push(a.clip);
   if(!old){
    const sheet=await page.evaluate(async frames=>{
     const c=document.createElement('canvas');c.width=8*155;c.height=348;
     const ctx=c.getContext('2d');
     for(const [i,src] of frames.entries()){const im=new Image();im.src=src;await im.decode();ctx.drawImage(im,i*155,0,155,348)}
     return c.toDataURL('image/jpeg',.94);
    },Array.from({length:8},(_,j)=>a.clip[Math.floor((j+.35)*a.clip.length/8)]));
    fs.writeFileSync(dir+who+i+'.jpg',Buffer.from(sheet.split(',')[1],'base64'));
   }
  }
  else fs.writeFileSync(dir+who+i+'.jpg',Buffer.from(a.url.split(',')[1],'base64'));
 }
 await page.close();
}
if(full){
 const title=who==='lad'?'Lad':'Lass',file=dir+title+'.html';
 const html=fs.readFileSync('dev/lad/low.html','utf8').replaceAll('__WHO__',title).replaceAll('Crouch','Discus').replace("function load(){","function load(){document.querySelector('figcaption').textContent=scene.value.includes('alongside')?'Empty hand':'Before';").replace('__DATA__',()=>JSON.stringify(clips));
 fs.writeFileSync(file,html);
 const page=await browser.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto(pathToFileURL(file).href,{timeout:120000});
 await page.click('#pause');
 for(const [name,[before,after]] of Object.entries(clips)){
  assert.equal(before.length,after.length);
  await page.selectOption('#scene',name);
  await page.evaluate(async()=>{await Promise.all(pair.flat().map(im=>im.decode()));if(pair.flat().some(im=>im.naturalWidth!==248||im.naturalHeight!==556))throw Error('wrong size')});
 }
 await page.selectOption('#scene','Crouch and crawl');
 await page.selectOption('#view','1');
 await page.click('#pause');
 await page.waitForFunction(()=>Number(document.querySelector('#frame').value)>5);
 assert.deepEqual(errors,[]);
 console.log('Verified comparisons',who,Object.keys(clips).length);
}
}finally{await browser.close()}
