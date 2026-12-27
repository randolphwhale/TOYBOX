// Compare the exact same WebGL frame with individual terrain and clustered terrain.
// Run after dev/build/offline.mjs with the saved HTML one directory up.
import {puppeteer} from './lib.mjs';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
const P=await puppeteer(),b=await P.launch({headless:'shell',args:['--no-sandbox','--webgl-antialiasing-mode=none','--enable-unsafe-swiftshader']});
const errors=[];
try {
 const p=await b.newPage();
 p.on('pageerror',e=>errors.push(e.message));
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,240))});
 await p.setViewport({width:800,height:600});await p.setOfflineMode(true);
 await p.goto(pathToFileURL('../Toybox-Builder.html').href+'?notitle');
 await p.waitForFunction(()=>!!window.app?.editor,{timeout:60000});
 await p.keyboard.press('Escape');
 const output=await p.evaluate(async()=>{
   app.renderer.setAnimationLoop(null);
   await app.loadPlay();
   const parts=[];
   const add=(type,x,y,z,scale=[1,1,1])=>parts.push({id:'x'+parts.length,type,scale,pos:[x,y,z],yaw:0,rot:0,props:{}});
   add('start',0,1,0);
   for(let z=-50;z<50;z++)for(let x=-50;x<50;x++){
     add('block',x*2,0,z*2);
     if(Math.abs(x)===4 && Math.abs(z)<12)add(z%2?'grass_block':'sand_block',x*2,1,z*2,[1,1.5,1]);
   }
   for (let x=0;x<96;x++)add('block',400+2*x,0,0);
   const level={name:'Big city',version:1,settings:{},parts};
   await app.editor.registry.ensureFor(level);
   const t=performance.now();app.enterPlay({level});
   const w=app.world,r=app.renderer,build=performance.now()-t;
   for(let i=0;i<8;i++)w.update(1/60);
   const gl=r.getContext(),size=gl.drawingBufferWidth*gl.drawingBufferHeight;
   function render(){
     r.render(app.scene,app.camera);
     const pixel=new Uint8Array(size*4);
     gl.readPixels(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
     return {pixel,calls:r.info.render.calls,triangles:r.info.render.triangles};
   }
   const batch=w._batch, list=w.entities.filter(e=>e.def?.repeatMesh && batch.has(e));
   const view=render();
   const {regions,resident}=batch.stats;
   if(!regions||resident>=regions||!resident)throw Error('streaming did not activate');
   batch.root.visible=false;
   for (const e of list) {w.root.add(e.object3D);e.object3D.traverse(o=>o.visible=true)}
   const raw=render();
   let max=0,sum=0,diff=0;
   for(let i=0;i<raw.pixel.length;i+=4){
     let d=0;for(let j=0;j<3;j++)d=Math.max(d,Math.abs(raw.pixel[i+j]-view.pixel[i+j]));
     max=Math.max(max,d);sum+=d;if(d>5)diff++;
   }
   return {regions,resident,size,parts:parts.length,build,instanced:list.length,calls:[raw.calls,view.calls],tris:[raw.triangles,view.triangles],max,mean:sum/size,diff:diff/size};
 });
 console.log(output,errors);
 assert.ok(output.instanced>=10000 && output.calls[1]<output.calls[0] && output.diff<0.005);
 assert.deepEqual(errors,[]);
}finally{await b.close()}
