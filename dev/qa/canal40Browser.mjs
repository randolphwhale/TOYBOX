// The offline game with keyboard events, no gamepad, from the real Canal
// spawn. Also render three controlled views of the bank and opening gate.
import {mkdirSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {puppeteer,heavySlot,opt} from './lib.mjs';
import {world} from '../../src/games/unboxing/w1/index.js';
import assert from 'node:assert/strict';
const out=opt('out','../pass40/bank'),before=opt('before',''),file=opt('file','../Toybox-Builder.html');
mkdirSync(out,{recursive:true});heavySlot();
const P=await puppeteer(),b=await P.launch({headless:'shell',protocolTimeout:650000,args:['--no-sandbox','--webgl-antialiasing-mode=none','--enable-unsafe-swiftshader']});
try{
 console.log(await b.version());
 for(const [name,html] of [['before',before],['after',file]]){
  if(!html)continue;
  const page=await b.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,160))});
  await page.setViewport({width:1280,height:640});await page.setOfflineMode(true);
  await page.goto(pathToFileURL(html).href+'?notitle');
  await page.waitForFunction(()=>!!window.app?.editor,{timeout:180000});await page.keyboard.press('Escape');
  const load=async key=>page.evaluate(async level=>{
    app.renderer.setAnimationLoop(null);await app.loadPlay();
    if(app.world)app.exitPlay();
    await app.editor.registry.ensureFor(level);app.enterPlay({level});
    let t=0;
    const w=app.world,p=w.player,i=w.input,r=app.renderer;
    const dt=1/60;
    i.testPointerLock=true;
    window.walkToBank=n=>{
      for(let j=0;j<n;++j){
        // Small alternating mouse nudges keep the bearing steady while strafing.
        if(t%15===0)i.simulateMouseMove((t/15)%2?-4:4,0);
        w.update(dt);t++;app.hud.update(dt);app.particles?.update?.(dt);app.env?.update?.(dt,p.pos);
      }
      return {t,kind:i.context,state:p.state,pos:p.pos.toArray().map(a=>+a.toFixed(5)),move:[i.move.x,i.move.z],keys:[...i._keys.keys()],
       pad:i.usingGamepad,err:!!w._pErr||w.entities.some(e=>e._errd)||p.dead||app.pause.visible};
    };
    window.bankImage=([eye,target,fov])=>{
      const c=app.camera.clone();
      if(eye){c.fov=fov;c.position.set(...eye);c.lookAt(...target);c.updateProjectionMatrix()}
      r.render(app.scene,c);
      return r.domElement.toDataURL('image/png').split(',')[1];
    };
  },world.levels[key]);
  const step=async(n,label)=>{
    const s=await page.evaluate(n=>walkToBank(n),n);
    if(label)console.log(name,label,JSON.stringify(s));
    assert(!s.err&&!s.pad);return s;
  };
  const shot=async(tag,...view)=>{
    const bytes=await page.evaluate(view=>bankImage(view),view);
    assert(bytes.length>1000);writeFileSync(out+'/'+name+'-'+tag+'.png',Buffer.from(bytes,'base64'));
  };
  const down=k=>page.keyboard.down(k),up=k=>page.keyboard.up(k);
  await load('w1-c3');await step(15,'start');await down('d');await step(77,'side');await up('d');
  await down('w');await step(169);await up('w');
  const s=await step(68,'swimming');assert(s.kind==='swim'&&s.pos[2]>20);
  await down('s');await step(34);await down('Space');const leap=await step(20,'leap');assert.equal(leap.state,'jump');
  await up('s');await step(10);await up('Space');const bank=await step(58,'bank'),rest=await step(122,'rest');
  assert.equal(rest.state,'idle');assert.deepEqual(rest.move,[0,0]);assert.deepEqual(rest.pos,bank.pos);
  assert(rest.pos[2]>15&&rest.pos[2]<16);
  await shot('bank',[-22,5.8,9],[-9,1,12.5],50);
  await shot('rim',[-18,2.25,10],[-14.85,1,10],37);
  await shot('landing');
  await down('a');const away=await step(25,'new input');await up('a');assert(Math.abs(away.pos[0]-rest.pos[0])>.8);
  await load('w1-c4');await step(45,'sprint start');await shot('sprint');
  console.log('errors',JSON.stringify(errors));assert.deepEqual(errors,[]);
  await page.close();
 }
 console.log('PASS offline stadium, canal keyboard exit and bank');
}finally{await b.close()}
