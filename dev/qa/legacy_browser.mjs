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
   add('start',0,1,0);add('ground_slab',0,0,0,[4,1,4]);add('coin',0,1.55,3);add('gear_gulch_lasso',-8,1,0);add('gulch_tumbleweed',0,1,5);
   add('festival_clap',7,1,8); add('festival_checker',7,1,0);
   const level={name:'Closet',version:1,settings:{},parts};
   await app.editor.registry.ensureFor(level);
   app.enterPlay({level});
   const w=app.world,r=app.renderer,p=w.player,c=app.camera;
   const frames=n=>{for(let k=0;k<n;k++)w.update(1/60)};
   const images={};
   function snap(name,dist,z){
     c.position.set(dist,p.pos.y+1.8,z+.9);c.lookAt(0,p.pos.y+1,z);r.render(app.scene,c);
     images[name]=r.domElement.toDataURL().split(',')[1];
   }
   frames(12);p.giveSuit('springtail');frames(16);snap('spring',2.8,0);
   p.takeSuit();frames(70);p.giveSuit('gecko');p.yaw=0;frames(5);
   p._suitAction(w.input,p._computeTuning());frames(6);snap('tongue',3.5,1.3);
   p.takeSuit();frames(35);w.ctx.equipment.give('gulch_lasso');frames(7);
   if(p.loadout.activeRec?.tool!=='lasso')throw Error('lasso unavailable');
   p.loadout._castLasso(p.loadout.activeRec);frames(12);snap('rope',5,2.3);
   return images;
 });
 const fs=await import('node:fs');
 for(const [name,data] of Object.entries(output))fs.writeFileSync('../'+name+'-check.png',Buffer.from(data,'base64'));
 console.log(Object.keys(output),errors);assert.deepEqual(errors,[]);
}finally{await b.close()}
