import {SCENES} from './scenes.mjs';
import {build} from 'esbuild';
import {chromium} from 'playwright';
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
fs.mkdirSync('pant',{recursive:true});
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const clips={};
try{
 for(const old of [true,false]){
 const plugin={name:'base',setup(b){b.onLoad({filter:/ladkit\.js$/},()=>({contents:execFileSync('git',['show','c8ed19b2:src/play/player/ladkit.js'],{encoding:'utf8'})}))}};
 const bundle=await build({entryPoints:['dev/lad/lab.js'],bundle:true,write:false,format:'iife',loader:{'.css':'empty'},define:{'import.meta.env.DEV':'false'},plugins:old?[plugin]:[]});
 const page=await browser.newPage();await page.addScriptTag({content:bundle.outputFiles[0].text});
 for(const [name,from,dist,eyeY] of [['Charge',14,.78,.78],['Full kick',0,1.28,1.12]]){
 const o={who:'lass',keys:[[15,'ShiftLeft'],[55,'ShiftLeft Mouse2'],[60,'']],views:[[-4,.35,-1.6],[-2.6,.65,-3]],eyeY,from,count:name==='Charge'?52:65,every:name==='Charge'?1:2,w:248,h:264,dist,clip:true,probe:`
 const m=p.model,[seat,base]=m.wearParts.under.slice(2),P=base.geometry.attributes.position,G=seat.geometry,I=G.index.array,V=G.attributes.position;
 const t=new THREE.Triangle(),q=new THREE.Vector3(),v=new THREE.Vector3();
 let max=0,min=1;
 for(let i=0;i<P.count;i++){
 v.fromBufferAttribute(P,i);let dist=1;
 for(let j=0;j<I.length;j+=3){t.setFromAttributeAndIndices(V,I[j],I[j+1],I[j+2]);dist=Math.min(dist,t.closestPointToPoint(v,q).distanceTo(v))}
 max=Math.max(max,dist);min=Math.min(min,dist)}
 return [max,min,seat.parent===base.parent]`};
 const a=await page.evaluate(o=>lab.film(o),o);
 console.log('CHECK',name,old,a.probe,[...new Set(a.log.map(l=>l[1]))]);assert(a.log.some(l=>l[1]==='windup'));
 (clips[name]??=[]).push(a.clip);
 for(const i of [5,12,19,24,30,43])fs.writeFileSync('pant/'+name+i+(old?'old':'new')+'.jpg',Buffer.from(a.clip[i].split(',')[1],'base64'));
 }
 await page.close();
 }
 const html=fs.readFileSync('dev/lad/low.html','utf8').replaceAll('__WHO__','Lass').replaceAll('Crouch','Sky kick').replace('Three-quarter','Rear angle').replace('New motion','Adjusted fit').replace('__DATA__',()=>JSON.stringify(clips));
 fs.writeFileSync('pant/Lass.html',html);
 const p=await browser.newPage();await p.goto(pathToFileURL('pant/Lass.html').href);
 for(const key of Object.keys(clips)){
  await p.selectOption('#scene',key);
  await p.evaluate(()=>Promise.all(pair.flat().map(im=>im.decode())));
  await p.waitForFunction(()=>Number(document.querySelector('#frame').value)>5);
  console.log('VERIFY',key);
 }
}finally{await browser.close()}
