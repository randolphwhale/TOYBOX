import {openApp,sleep} from './lib.mjs';
const {pg,errors,close}=await openApp(process.env.QA_DIST,{width:900,height:580});
try {
 await pg.evaluate(async()=>{
  const ed=app.editor;
  await ed.registry.ensureAll();
  ed.setTool('select');
  const part=(id,type,pos,scale=[1,1,1],props={})=>({id,type,pos,scale,rot:0,yaw:0,props});
  ed.replaceLevel({version:1,name:'Cloth',settings:{sky:'day',killY:-40},parts:[
   part('ground','block',[0,-1,0],[16,1,16]),
   part('hero','start',[0,0,0],[1,1,1],{who:'lass'})]},'test');
  ed.setSelection(['hero']);
 });
 await sleep(1200);
 await pg.screenshot({path:'editor.jpg'});
 await pg.evaluate(()=>app.enterPlay());
 await pg.waitForFunction(()=>app.mode==='play'&&app.world&&!app._playWait,{timeout:60000});
 await pg.evaluate(()=>{const w=app.world;w.input.testPointerLock=true;w.input.bindings?.setScheme?.('km');w.input.simulateKey('ShiftLeft',true)});
 await pg.waitForFunction(()=>app.world.player.state==='crouch'&&app.world.player.stateTime>.25);
 await pg.screenshot({path:'crouch.jpg'});
 await pg.evaluate(()=>app.world.input.simulateKey('ShiftLeft',false));
 await pg.waitForFunction(()=>app.world.player.state==='idle');
 await sleep(750);
 await pg.screenshot({path:'standing.jpg'});
 if(errors.length)throw Error(errors.join('\n'));
}finally{await close()}
