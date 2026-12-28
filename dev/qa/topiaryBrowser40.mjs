// Offline campaign, real key events. The only repositioning is the start
// on the open lawn for each approach. Capture the normal camera and a
// close look at where the boots meet the foliage.
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {puppeteer,heavySlot,opt} from './lib.mjs';
import {resolveGame} from './lib_game.mjs';
const html=opt('file','../Toybox-Builder.html'),out=opt('out','/tmp/door-lip');
mkdirSync(out,{recursive:true});
heavySlot();
const hash=createHash('sha256').update(readFileSync(html)).digest('hex');
const game=await resolveGame('tb-unboxing'),P=await puppeteer(),timeout=1200000;
const b=await P.launch({headless:'shell',protocolTimeout:timeout,timeout,
 args:['--no-sandbox','--webgl-antialiasing-mode=none','--enable-unsafe-swiftshader']});
const errors=[],network=[],rows=[];
try{
 const page=await b.newPage();
 page.setDefaultTimeout(timeout);
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,190))});
 page.on('request',r=>{if(/^https?:/.test(r.url()))network.push(r.url())});
 await page.setViewport({width:960,height:600});await page.setOfflineMode(true);
 await page.goto(pathToFileURL(html).href+'?notitle');
 await page.waitForFunction(()=>!!window.app?.editor);await page.keyboard.press('Escape');
 await page.evaluate(async g=>{
  app.renderer.setAnimationLoop(null);
  await app.loadPlay();app.playGame(g,{skipTitle:true,from:'w1-hub',unlockAll:true});
 },JSON.parse(JSON.stringify(game)));
 const arrived=id=>page.waitForFunction(id=>app.runner?.cur?.levelId===id&&app.runner.phase==='play'&&!app._travelWait&&!app._travelling&&
  app.world?.level?.name===app.runner.levelFor(id)?.name,{polling:100,timeout},id);
 await arrived('w1-hub');
 await page.evaluate(()=>{
  const w=app.world,p=w.player,d=w.entities.find(e=>e.target==='w1-c4');
  w.input.bindings.setScheme('th');
  const yaw=d.yaw,axis=p.pos.clone().set(0,1,0),events=[];
  w.ctx.events.on('playerMove',e=>events.push(e.name));
  window.case40={
   start(x=-7.2,z=0,turn=90){
    p.respawn(d.pos.clone().set(x,.01,z).applyAxisAngle(axis,yaw).add(d.pos),yaw+turn*Math.PI/180);
    events.length=0;
   },
   advance(n){
    for(let j=0;j<n;j++){
     w.update(1/60);app.hud.update(1/60);
     app.particles?.update?.(1/60);app.env?.update?.(1/60,p.pos);
     if(app._travelling||app._travelWait)break;
    }
    const hint=document.querySelector('.hx-hints'),portal=document.querySelector('.w7hub .pr.on');
    return {state:p.state,at:p.pos.clone().sub(d.pos).applyAxisAngle(axis,-yaw).toArray().map(x=>+x.toFixed(3)),
     events:[...events],hint:hint?.textContent||'',portal:portal?.textContent||'',
     clear:p._standRoom(p.pos.x,p.pos.y,p.pos.z),lip:p.groundCollider===d.colliders[4],
     camera:app.camera.position.toArray().map(n=>+n.toFixed(2)),time:performance.now()};
   },
   draw(side){
    let c=app.camera;
    if(side){
     c=c.clone();c.fov=44;c.updateProjectionMatrix();
     c.position.copy(p.pos).add({x:3.5,y:1.75,z:1.65});c.lookAt(p.pos.x,p.pos.y+.67,p.pos.z);
    }
    app.renderer.render(app.scene,c);app.hud.layout.relayout();
   }
  };
  window.case40.start();
 });
 const step=async(n,name='')=>{
  const s=await page.evaluate(n=>window.case40.advance(n),n);
  if(name){rows.push({name,...s});console.log(name,JSON.stringify(s))}
  return s;
 };
 const shot=async(name,side=false)=>{
  await page.evaluate(side=>window.case40.draw(side),side);
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
  await page.screenshot({path:out+'/'+name+'.jpg',type:'jpeg',quality:92});
 };
 const down=k=>page.keyboard.down(k),up=k=>page.keyboard.up(k);
 const approach=async()=>{
  await step(6);await down('w');await step(8);await down('Space');await step(27);
  await up('w');await up('Space');return step(24,'hang');
 };
 const hang=await approach();
 assert.equal(hang.state,'ledge');assert(hang.clear);
 await shot('hang-side',true);
 // The ordinary controls card lasts 6.5 real seconds, contextual hints
 // last 4.5. Make sure a slow decision still gets the release binding.
 await page.waitForFunction(t=>performance.now()>t+6800,{polling:160,timeout},hang.time);
 const waited=await step(3,'waited');
 assert.equal(waited.state,'ledge');assert.match(waited.hint,/let go/i);assert(!waited.portal);
 await shot('hang-controls');
 await down('Space');const pull=await step(3,'pull');await up('Space');
 assert.equal(pull.state,'climb');assert(!pull.portal&&!/let go/i.test(pull.hint));
 const top=await step(37,'on top');assert(top.lip);assert(top.events.includes('ledgeClimb'));
 assert(!/let go/i.test(top.hint));assert(!top.portal,'standing on arch');await shot('climbed');
 await page.evaluate(()=>window.case40.start());await approach();
 await down('e');const drop=await step(1,'release');await up('e');
 assert.equal(drop.state,'fall');assert(!/let go/i.test(drop.hint));
 await page.evaluate(()=>window.case40.start(-7.2,.22,135));
 await step(6);await down('w');await down('d');await step(8);await down('Space');await step(27);
 await up('w');await up('d');await up('Space');
 const diagonal=await step(25,'diagonal catch');await shot('diagonal');
 assert.equal(diagonal.state,'ledge');assert(diagonal.clear&&!diagonal.portal);
 await page.evaluate(()=>window.case40.start(0,3.7,180));
 const prompt=await step(36,'ordinary entrance');assert.match(prompt.portal,/walk in/i);assert(!/let go/i.test(prompt.hint));
 await down('w');await step(36);await up('w');await arrived('w1-c4');
 assert.deepEqual(errors,[]);assert.deepEqual(network,[]);
 console.log('PASS offline W1, pull-up, release, portal travel',hash);
}finally{
 writeFileSync(out+'/browser.json',JSON.stringify({hash,errors,network,rows},null,2)+'\n');
 await b.close();
}
