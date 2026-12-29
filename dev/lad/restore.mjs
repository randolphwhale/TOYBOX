import {build} from 'esbuild';
import {chromium} from 'playwright';
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
const results=[];
try{
for(const old of [true,false]){
 const plugin={name:'old',setup(b){b.onLoad({filter:/ladkit\.js$/},()=>({contents:execFileSync('git',['show','3c44a2ac:src/play/player/ladkit.js'],{encoding:'utf8'})}))}};
 const bundle=await build({stdin:{contents:`
 import * as T from 'three';
 import {PlayerModel} from './src/play/PlayerModel.js';
 import {WARDROBE} from './src/successor/models/wardrobe/index.js';
 Object.assign(window,{T,PlayerModel,WARDROBE})`,resolveDir:process.cwd()},bundle:true,write:false,format:'iife',loader:{'.css':'empty'},define:{'import.meta.env.DEV':'false'},plugins:old?[plugin]:[]});
 const page=await browser.newPage();page.on('pageerror',e=>console.error(e.message));
 await page.addScriptTag({content:bundle.outputFiles[0].text});
 const out=await page.evaluate(async()=>{
  const r=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true}),c=r.domElement;
  r.setSize(384,280);document.body.append(c);
  const s=new T.Scene(),cam=new T.OrthographicCamera(-1.92,1.92,2.68,-.12,.1,20);
  cam.position.z=6;s.background=new T.Color(0x91cef5);s.add(new T.HemisphereLight(0xffffff,0xffeedd,2));
  const sun=new T.DirectionalLight(0xffffff,1.7);sun.position.set(2,4,3);s.add(sun);
  const heroes=['lad','lass'].map((who,i)=>{
   const m=new PlayerModel(null,{},who);
   m.root.position.x=i? .85:-.85;s.add(m.root);
   return m;
  });
  const render=()=>{r.render(s,cam);return c.toDataURL()};
  const sheet=()=>{
   const t=document.createElement('canvas');t.width=1152;t.height=560;
   const g=t.getContext('2d');
   for(let i=0;i<6;i++){
    for(const m of heroes)m._faceMat.map=i<3?m._faces[i]:m._faces.mix(['wink','weary','heavy'][i-3],'smile');
    render();g.drawImage(c,i%3*384,Math.floor(i/3)*280);
   }
   return t.toDataURL();
  };
  const before=sheet();
  const event=name=>new Promise((res,rej)=>{const t=setTimeout(()=>rej(Error(name)),10000);c.addEventListener(name,()=>{clearTimeout(t);res()},{once:true})});
  const lost=event('webglcontextlost');r.forceContextLoss();await lost;
  for(const m of heroes)for(const t of m._faces)if(t.image instanceof HTMLCanvasElement)t.image.width=t.image.width;
  await new Promise(res=>setTimeout(res,500));
  const restored=event('webglcontextrestored');r.forceContextRestore();await restored;
  const after=sheet();
  let count=0;const fragile=[];
  if(heroes[0]._faces[0].isDataTexture)for(const m of heroes){
   for(const [slot,items] of Object.entries(WARDROBE))for(const id of Object.keys(items)){
    m.setOutfit({wear:{[slot]:[id]}});count++;
    m.root.traverse(o=>{if(o.material?.map?.image instanceof HTMLCanvasElement)fragile.push(id)});
   }
   m.setOutfit(null);
  }
  return {before,after,count,fragile};
 });
 await page.close();
 for(const k of ['before','after'])fs.writeFileSync((old?'old':'fixed')+'-'+k+'.png',Buffer.from(out[k].split(',')[1],'base64'));
 console.log({old,equal:out.before===out.after,count:out.count,fragile:out.fragile});
 results.push(out);
}
}finally{await browser.close()}
const [a,b]=results;
assert(a.before!==a.after,'old failure reproduced');
assert(b.after===b.before,'restored faces and clothes match');
assert(b.count>0&&!b.fragile.length,'wardrobe retains pixels');
console.log('unchanged artwork',a.before===b.before);
assert(a.before===b.before,'same artwork');
