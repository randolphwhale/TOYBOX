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
 const c=new T.PerspectiveCamera(50,350/300,.05,600),r=new T.WebGLRenderer({preserveDrawingBuffer:true});
 r.setSize(350,300);
 const origin=m.hair.pressed[0].parent.localToWorld(new T.Vector3());
 const t=document.createElement('canvas');t.width=1400;t.height=600;const g=t.getContext('2d');
 const sheet=(angles)=>{
 angles.forEach((a,i)=>{const th=a*Math.PI/180;c.position.copy(origin).add(new T.Vector3(4*Math.sin(th),.25,4*Math.cos(th)));c.lookAt(origin);r.render(s,c);g.drawImage(r.domElement,i%4*350,Math.floor(i/4)*300)});
 return t.toDataURL()};
 const views=[-84,-90,-96,180,84,90,96,0],normal=sheet(views);
 m._faceMat.visible=false;const noFace=sheet(views);
 const head=m.hair.pressed[0].parent.children[0];head.visible=false;const noSkin=sheet(views);
 head.visible=true;
 const scan=document.createElement('canvas');scan.width=224;scan.height=224;
 const ctx=scan.getContext('2d',{willReadFrequently:true});r.setSize(224,224);c.aspect=1;c.updateProjectionMatrix();
 const dots=[], shots={};
 const px=()=>{r.render(s,c);ctx.drawImage(r.domElement,0,0);return ctx.getImageData(0,0,224,224).data};
 for(const z of [2.1,4,7])for(let deg=-136;deg<=136;deg+=2){
 if(Math.abs(deg)<74 && deg!==0)continue;
 const th=deg*Math.PI/180;c.position.copy(origin).add(new T.Vector3(z*Math.sin(th),.08*z,z*Math.cos(th)));c.lookAt(origin);
 m._faceMat.visible=true;const a=px();
 if((z===2.1&&deg===-98)||(z===4 && [108,-108,110,-110].includes(deg))||deg===0)shots[z+':'+deg]=scan.toDataURL();
 if(!deg)continue;
 m._faceMat.visible=false;const b=px();
 let changed=0;
 for(let i=0;i<a.length;i+=4)if(((i/4)%224>=112)===(deg>0)&&a[i]!==b[i])changed++;
 if(changed)dots.push([z,deg,changed]);
 }
 const count=dots.reduce((n,d)=>n+d[2],0);
 r.dispose();r.forceContextLoss();return {normal,noFace,noSkin,count,dots,shots};
 },{who,hat});
 const key=who+'-'+hat;
 console.log('CHECK',who,hat,old,out.count,JSON.stringify(out.dots.slice(0,6)));for(const [label,url] of Object.entries(out))if(label.startsWith('n'))fs.writeFileSync('hair/'+key+(old?'-old-':'-new-')+label+'.png',Buffer.from(url.split(',')[1],'base64'));
 if(old)base[key]=out;else{
  assert.equal(out.count,0);assert(base[key].noFace===out.noFace);
  for(const z of [2.1,4,7])assert(base[key].shots[z+':0']===out.shots[z+':0']);
  console.log('VERIFY',key,'front and hair identical');
  if(hat==='bobble'){
   const sheet=await page.evaluate(async ([who,b,a])=>{
    const c=document.createElement('canvas');c.width=920;c.height=544;
    const ctx=c.getContext('2d');ctx.fillStyle='#18364b';ctx.fillRect(0,0,920,544);
    ctx.imageSmoothingEnabled=false;ctx.fillStyle='white';ctx.font='bold 21px system-ui';ctx.textAlign='center';
    for(const [i,s] of [b,a].entries()){
     const img=new Image();img.src=s['2.1:-98'];await img.decode();
     const x=8+456*i;ctx.fillText(i?'Fixed':'Before',x+224,36);
     ctx.drawImage(img,42,37,140,150,x,54,448,480);
    }
    return c.toDataURL();
   },[who,base[key].shots,out.shots]);
   fs.writeFileSync('hair/'+who+'.png',Buffer.from(sheet.split(',')[1],'base64'));
  }
 }
 }
 await page.close();
}
}finally{await browser.close()}
