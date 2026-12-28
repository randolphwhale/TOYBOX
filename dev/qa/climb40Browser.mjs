// Real keyboard events and game rendering in an offline browser profile.
// Level data is supplied to Play. Advance play and HUD at exactly 60 Hz
// to separate controller timing from software renderer throughput.
import {mkdirSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {puppeteer,heavySlot,opt} from './lib.mjs';
import {BUILD} from '../../src/games/school/levels.js';
import assert from 'node:assert/strict';
const width=+opt('width',1024),height=+opt('height',576),out=opt('out','../pass40/climbing');
mkdirSync(out,{recursive:true});heavySlot();
const P=await puppeteer(),b=await P.launch({headless:'shell',args:['--no-sandbox','--webgl-antialiasing-mode=none','--enable-unsafe-swiftshader']});
const traces={},failures=[];
const check=(condition,reason)=>{
 if(!condition){failures.push(reason);console.error('FAIL',reason)}
};
try{
 const page=await b.newPage(),errors=[];
 const log=e=>{errors.push(e.slice(0,310));console.log('ERROR',errors.at(-1))};
 page.on('pageerror',e=>log(e.message));page.on('console',m=>{if(m.type()==='error')log(m.text())});
 await page.setOfflineMode(true);
 await page.setViewport({width,height});
 await page.goto(pathToFileURL(opt('file','../Toybox-Builder.html')).href+'?notitle');
 await page.waitForFunction(()=>!!window.app?.editor,{timeout:180000});await page.keyboard.press('Escape');
 await page.evaluate(async()=>{app.renderer.setAnimationLoop(null);await app.loadPlay()});
 const down=k=>page.keyboard.down(k),up=k=>page.keyboard.up(k);
 const scene=async(level,name)=>{
  await page.evaluate(async level=>{
   if(app.mode==='play')app.leavePlay();
   await app.editor.registry.ensureFor(level);app.enterPlay({level});
   app.world.input.bindings.setScheme('th');
   window.rows=[];
   window.advance=n=>{
    const w=app.world,p=w.player,dt=1/60;
    while(n-->0){
     const v=p.pos.clone(),a=p.model.root.position.clone(),k=p.state;
     w.update(dt);app.hud.update(dt);app.particles?.update?.(dt);app.env?.update?.(dt,p.pos);
     app.camera.updateMatrixWorld();
     const q=p.model.root.position.clone(); q.y+=.8*p.scale; q.project(app.camera);
     rows.push([p.state,k,+p.pos.y.toFixed(4),+v.distanceTo(p.pos).toFixed(4),+a.distanceTo(p.model.root.position).toFixed(4),
       +p.pos.distanceTo(p.model.root.position).toFixed(5),+q.x.toFixed(4),+q.y.toFixed(4),+q.z.toFixed(4)]);
    }
   };
   advance(30);
   // The tower and pole exercise the short strip. In the free net test
   // explicitly extend the opening card to sample it on a slow renderer.
   if(level.name==='Net turn'){
    app.hud.controlsUntil=performance.now()/1000+600;app.hud.controls.classList.remove('fade');
   }else{app.hud.controlsUntil=0;app.hud.controls.classList.add('fade')}
  },level);
  console.log('scene',name,level.name);
 };
 const trace=async name=>{
  const data=traces[name]=await page.evaluate(()=>window.rows);
  const active=data.filter(row=>['climbUp','climb','polePerch'].includes(row[0])||['climbUp','climb'].includes(row[1]));
  const peak=col=>Math.max(...active.map(r=>Math.abs(r[col])));
  const jump=Math.max(0,...data.slice(1).map((r,j)=>['climb','climbUp'].includes(r[0])?Math.abs(r[7]-data[j][7]):0));
  console.log('transition',name,active.length,JSON.stringify({distance:peak(3),modelStep:peak(4),modelError:peak(5),screenY:peak(7),screenStep:+jump.toFixed(4)}));
  if(active.length) {
    assert(peak(3)<.21&&peak(4)<.21,'abrupt motion');
    assert(peak(6)<.9 && peak(7)<.9 && active.every(r=>r[8]<1),'Lad left the view');
    assert(jump<.16,'camera jump');
  }
 };
 const step=async(n,shot='',state='',minimum=null)=>{
  const v=await page.evaluate(({n,shot,state,minimum})=>{
   const w=app.world,p=w.player;
   if(state) {
    const matches=()=>p.state===state&&(minimum==null||p.pos.y>=minimum);
    for(let i=0;i<n&&!matches();i++)window.advance(1);
   } else window.advance(n);
   if(shot){app.renderer.render(app.scene,app.camera);app.hud.layout.relayout()}
   return {state:p.state,at:p.pos.toArray().map(n=>+n.toFixed(3)),side:p.climb?.side,
     hint:(app.hud.controlsUntil ? app.hud.controls : document.querySelector('.hx-hints'))?.textContent?.replace(/\s+/g,' ').trim(),
     error:!!w._pErr||w.entities.some(e=>e._errd)||p.dead,win:w.game.finished,overlap:shot?app.hud.layout.overlaps():[]};
  },{n,shot,state,minimum});
  if(shot){
   console.log(shot,JSON.stringify(v));
   await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
   await page.screenshot({path:out+'/'+shot+'.png'});
  }
  if(state)check(v.state===state,shot+' expected '+state+' '+JSON.stringify(v));
  assert(!v.error);return v;
 };
 const pause=async(name,title,words)=>{
  const state=await page.evaluate(()=>{
   app.pauseGame();const m=app.pause;
   return {title:m.keysHead.textContent,rows:m.keys.textContent,visible:m.visible};
  });
  console.log('pause',name,JSON.stringify(state));
  check(state.visible&&state.title.startsWith(title)&&words.every(word=>state.rows.includes(word)),'pause controls '+name);
  await page.screenshot({path:out+'/'+name+'-pause.png'});
  await page.evaluate(()=>app.resume());
 };
 const arc=async(prefix,end='run')=>{
  await step(120,prefix+'-reach','climbUp');await step(10,prefix+'-pull');
  await step(7,prefix+'-knee');await step(6,prefix+'-plant');
  await step(12,prefix+'-top',end);
 };
 const lesson=BUILD.a6();
 await scene(lesson,'Walls and Ledges');await down('w');
 const ladder=await step(190,'01-ladder','ladder',2.1);
 assert(/slide down/.test(ladder.hint)&&/let go/.test(ladder.hint)&&/jump off/.test(ladder.hint));
 await arc('02-ladder');
 const net=await step(90,'03-net','net',6);
 assert(/spin/.test(net.hint)&&!/spin through/.test(net.hint));
 await arc('04-net');
 await step(60,'05-last','ladder',9.4);// The star locks input on the final landing.
 await arc('06-last','idle');
 const goal=await step(9,'07-star');await up('w');assert(goal.win);
 await trace('tower');
 lesson.parts.find(p=>p.type==='start').pos=[7,1,0];await scene(lesson,'pole');await down('w');
 await step(90,'08-pole','pole',2.8);await arc('09-pole','polePerch');await up('w');
 await down('s');await step(13,'10-lower');await step(38,'11-grip','pole');await up('s');
 await down('w');await step(65,'12-balance','polePerch');await up('w');
 await down('Space');await step(4,'13-launch','jump3');await up('Space');await trace('pole');
 const part=(type,pos,scale=[1,1,1],props={})=>({id:type+pos.join('_'),type,pos,scale,props,rot:0,yaw:0});
 const flat=(name,z,toy)=>({name,settings:{killY:-20},version:1,parts:[
   part('block',[0,-1,0],[20,1,20]),part('start',[0,0,z]),toy]});
 await scene(flat('Net turn',-2,part('climb_net',[0,0,0],[1,1,1],{width:4,height:7})),'screen');
 await down('w');await step(125,'14-front','net',3.7);await up('w');
 assert(await page.evaluate(()=>app.world.input.bindings.assign('action','KeyM',{context:'climb',slot:'b'}).ok));
 const face=await step(3,'15-remap');check(/spin through/i.test(face.hint)&&/M/.test(face.hint),'rebound hint '+face.hint);
 await pause('15-remap','Net',['M','Let go','Spin through','Slide down']);
 await page.evaluate(()=>{app.hud.controlsUntil=0;app.hud.controls.classList.add('fade')});
 // The browser automation alias '/' generates NumpadDivide. Use the bound physical key.
 await down('Slash');await step(9,'16-spin');await up('Slash');
 const back=await step(18,'17-back');check(back.side===1,'failed to turn net');
 await down('ShiftLeft');const slide=await step(12,'18-slide');await up('ShiftLeft');
 check(slide.state==='net'&&slide.at[1]<face.at[1]-.6,'failed to slide');
 await down('m');await step(3,'19-release','fall');await up('m');
 await trace('net');
 for(const fast of [true,false]) {
  const name=fast?'20-vault':'21-pullup';
  await scene(flat(name,fast?0:-2.27,part('block',[0,0,5],[8,3.3,2])),name);
  await down('w');await step(8);await down('Space');
  if(!fast){
   await step(16);await up('w');await up('Space');await step(45,name+'-hang','ledge');
   await pause(name,'Ledge',['Shimmy','Let go','Pull up']);await step(20);await down('Space');
  }
  await step(80,name+'-reach','climb');await step(9,name+'-pull');
  await step(fast?4:8,name+'-knee');await step(20,name+'-top',fast?'run':'idle');
  if(fast)await up('w');await up('Space');await trace(name);
 }
 assert.deepEqual([...failures,...errors],[]);
 console.log('PASS offline browser keyboard tower, pole, net turn, remapped drop and both ledge speeds');
}finally{writeFileSync(out+'/traces.json',JSON.stringify(traces));await b.close()}
