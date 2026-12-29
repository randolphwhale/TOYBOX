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
 const plugin={name:'base',setup(b){b.onLoad({filter:/idles\.js$/},()=>({contents:execFileSync('git',['show','c8ed19b2:src/play/player/idles.js'],{encoding:'utf8'})}))}};
 const bundle=await build({entryPoints:['dev/lad/lab.js'],bundle:true,write:false,format:'iife',loader:{'.css':'empty'},define:{'import.meta.env.DEV':'false'},plugins:old?[plugin]:[]});
 const page=await browser.newPage();await page.addScriptTag({content:bundle.outputFiles[0].text});
 for(const [name,from,dist,eyeY] of [['First breaths',6,.63,.58],['Slower breaths',865,.63,.58],['Full pose',135,1.12,1.18]]){
 const o={...SCENES.lass_tired,views:['front','q'],eyeY,from,count:52,every:2,w:248,h:264,dist,clip:true,probe:'return p.model.mien'};
 const a=await page.evaluate(o=>lab.film(o),o);
 assert.equal(a.probe,'tired');
 (clips[name]??=[]).push(a.clip);
 for(const i of [5,12,24,30,43])fs.writeFileSync('pant/'+name+i+(old?'old':'new')+'.jpg',Buffer.from(a.clip[i].split(',')[1],'base64'));
 }
 await page.close();
 }
 const html=fs.readFileSync('dev/lad/low.html','utf8').replaceAll('__WHO__','Lass').replaceAll('Crouch','One heart').replace('>Side<','>Front<').replace('New motion','Adjusted stance').replace('__DATA__',()=>JSON.stringify(clips));
 fs.writeFileSync('pant/Lass.html',html);
 const p=await browser.newPage();await p.goto(pathToFileURL('pant/Lass.html').href);
 for(const key of Object.keys(clips)){
  await p.selectOption('#scene',key);
  await p.evaluate(()=>Promise.all(pair.flat().map(im=>im.decode())));
  await p.waitForFunction(()=>Number(document.querySelector('#frame').value)>5);
  console.log('VERIFY',key);
 }
}finally{await browser.close()}
