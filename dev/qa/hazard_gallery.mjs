import {puppeteer} from './lib.mjs';
import {pathToFileURL} from 'node:url';
import {writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const P=await puppeteer(),b=await P.launch({headless:'shell',args:['--no-sandbox','--webgl-antialiasing-mode=none','--enable-unsafe-swiftshader']});
try{
 const p=await b.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.setOfflineMode(true);await p.goto(pathToFileURL('../Toybox-Builder.html').href+'?notitle');
 await p.waitForFunction(()=>window.app?.editor,{timeout:80000});await p.keyboard.press('Escape');
 const png=await p.evaluate(async()=>{
  const e=app.editor,r=app.renderer,c=app.camera;
  r.setAnimationLoop(null);await app.loadPlay();
  const parts=[];
  const add=(type,x,y,z)=>parts.push({id:type,type,pos:[x,y,z],rot:0,yaw:0,scale:[1,1,1],props:{}});
  add('start',0,1,0);add('ground_slab',0,0,0);
  const a=e.registry.byCategory().find(x=>x.id==='obstacles').defs.filter(d=>/^(odd_|ph_)/.test(d.id));
  a.forEach((d,i)=>add(d.id,20*(i%6+1),1,20*Math.floor(i/6)));
  const level={version:1,name:'Gallery',settings:{},parts};
  await e.registry.ensureFor(level);app.enterPlay({level});
  const w=app.world;for(let i=0;i<12;i++)w.update(1/60);
  const board=document.createElement('canvas');board.width=960;board.height=8*130;
  const pen=board.getContext('2d');pen.fillStyle='#1b2342';pen.fillRect(0,0,960,board.height);
  r.setSize(192,110,false);c.aspect=192/110;c.fov=41;c.updateProjectionMatrix();
  for(const [i,d] of a.entries()){
    for(const part of a)w.byId.get(part.id).object3D.visible=false;
    const q=w.byId.get(d.id);q.object3D.visible=true;if(!q.object3D.parent)w.root.add(q.object3D);
    q.object3D.updateWorldMatrix(true,true);
    const lo=c.position.clone().setScalar(Infinity),hi=lo.clone().negate();
    q.object3D.traverseVisible(m=>{
      if(!m.isMesh||m.isInstancedMesh)return;
      if(!m.geometry.boundingBox)m.geometry.computeBoundingBox();
      const box=m.geometry.boundingBox.clone().applyMatrix4(m.matrixWorld);
      lo.min(box.min);hi.max(box.max);
    });
    const mid=lo.clone().lerp(hi,.5);
    const [x,y,z]=mid.toArray(),rad=Math.max(2,hi.distanceTo(lo)*.92);
    c.far=rad*3.5;c.updateProjectionMatrix();
    c.position.set(x+rad*.62,y+rad*1.03,z+rad*1.14);c.lookAt(x,y,z);r.render(app.scene,c);
    const u=i%5*192,v=Math.floor(i/5)*130;
    pen.drawImage(r.domElement,u,v,192,110);pen.fillStyle='white';pen.font='bold 12px sans-serif';pen.fillText(d.label,u+6,v+124);
  }
  return board.toDataURL().split(',')[1]
 });
 writeFileSync('../gallery14.png',Buffer.from(png,'base64'));assert.deepEqual(errors,[]);console.log('PASS gallery');
}finally{await b.close()}
