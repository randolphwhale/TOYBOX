import {build} from 'esbuild';
import {chromium} from 'playwright';
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
fs.mkdirSync('hair',{recursive:true});
const base={};
try{
for(const old of [true,false]){
 const plugin={name:'base',setup(b){b.onLoad({filter:/(ladkit|ladHair|lass)\.js$/},({path})=>path.includes('/play/player/')?{contents:execFileSync('git',['show','c8ed19b2:src/play/player/'+path.split('/').pop()],{encoding:'utf8'})}:undefined)}};
 const bundle=await build({stdin:{contents:`
 import * as T from 'three';
 import {PlayerModel} from './src/play/PlayerModel.js';
 Object.assign(window,{T,PlayerModel})`,resolveDir:process.cwd()},bundle:true,write:false,format:'iife',loader:{'.css':'empty'},define:{'import.meta.env.DEV':'false'},plugins:old?[plugin]:[]});
 const page=await browser.newPage();await page.addScriptTag({content:bundle.outputFiles[0].text});
 for(const who of ['lad','lass'])for(const hat of ['bobble','bare','cap']){
 const out=await page.evaluate(({who,hat})=>{
 const s=new T.Scene(),m=new PlayerModel(null,{},who);
 if(hat!=='bobble')m.setOutfit({wear:{hat:hat==='bare'?null:[hat]}});
 s.add(m.root);s.background=new T.Color(0x8acefb);
 const light=new T.DirectionalLight(0xffffff,1.7);light.position.set(3,5,2);s.add(light,new T.HemisphereLight(0xffffff,0xffdec9,2));
 const c=new T.OrthographicCamera(-.7,.7,.6,-.6,.05,10),r=new T.WebGLRenderer({preserveDrawingBuffer:true});
 r.setSize(350,300);
 const origin=m.hair.pressed[0].parent.localToWorld(new T.Vector3());
 const t=document.createElement('canvas');t.width=1400;t.height=600;const g=t.getContext('2d');
 const sheet=(angles)=>{
 angles.forEach((a,i)=>{const th=a*Math.PI/180;c.position.copy(origin).add(new T.Vector3(4*Math.sin(th),.25,4*Math.cos(th)));c.lookAt(origin);r.render(s,c);g.drawImage(r.domElement,i%4*350,Math.floor(i/4)*300)});
 return t.toDataURL()};
 const views=[-90,-112,-140,180,90,112,140,0],normal=sheet(views);
 m._faceMat.visible=false;const noFace=sheet(views);
 const head=m.hair.pressed[0].parent.children[0];head.visible=false;const noSkin=sheet(views);
 r.dispose();r.forceContextLoss();return {normal,noFace,noSkin};
 },{who,hat});
 const key=who+'-'+hat;
 for(const [label,url] of Object.entries(out))fs.writeFileSync('hair/'+key+(old?'-old-':'-new-')+label+'.png',Buffer.from(url.split(',')[1],'base64'));
 if(old)base[key]=out;else console.log('CHECK',key,'changed',base[key].normal!==out.normal,'hair same',base[key].noFace===out.noFace);
 }
 await page.close();
}
}finally{await browser.close()}
