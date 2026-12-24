// Drop Lad with real gravity, then capture a frame with the gameplay camera.
import {openApp,ensureDist,sleep} from './lib.mjs';
import assert from 'node:assert/strict';
const a=await openApp(ensureDist(),{width:640,height:360});
const {pg}=a;
try {
  await pg.evaluate(async()=>{
    app.renderer.setAnimationLoop(null);
    await app.loadPlay();
    const parts=[{id:'g',type:'ground_slab',pos:[0,-1,0],scale:[8,1,8]},
      {id:'s',type:'start',pos:[0,4,0]},
      ...['meadow_footbridge','meadow_root_arch','meadow_log_tunnel'].map((type,i)=>({type,id:'p'+i,pos:[i*12,0,0]}))];
    app.editor.replaceLevel({version:1,name:'Path check',parts,settings:{sky:'day'}},'qa');
    app.enterPlay();
  });
  await pg.waitForFunction(()=>!!app.world?.player);
  await sleep(500);
  for(const [name,x,y,z,expected] of [['bridge',0,4,0,.94],['arch',12,.04,0,0],['log',24,4,0,2.78]]){
    const height=await pg.evaluate(({x,y,z})=>{
      const w=app.world, p=w.player;
      p.teleport(p.pos.clone().set(x,y,z));
      w.camera.yaw=.38;
      for(let i=0;i<180;i++){w.update(1/60);app.hud.update(1/60)}
      app.frame();
      return p.pos.y;
    },{x,y,z});
    console.log(name,height);
    await pg.screenshot({path:'docs/qa/polish/'+name+'.png'});
    assert(Math.abs(height-expected)<.18);
  }
  assert.deepEqual(a.errors,[]);
}finally{await a.close()}
