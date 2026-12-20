// Exercise the offline file including its lazy imports, actual camera, HUD,
// particles and materials. A screenshot time is one-based after World.update.
// e.g. node .../browser.mjs /tmp/check.html /tmp/stills tide_maelstrom_kraken@moon@135,175,535
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {build} from 'esbuild';
import {puppeteer,heavySlot,stubInput,seedRandom} from '../lib.mjs';
const [page,out,...tests]=process.argv.slice(2);
assert(page&&out&&tests.length,'offline file, output folder and cases required');
mkdirSync(out,{recursive:true});
const {outputFiles}=await build({bundle:true,write:false,format:'iife',globalName:'campaign',
 stdin:{resolveDir:process.cwd(),contents:[
   'export {Pilot} from "./dev/qa/boss45/drive.mjs";',
   'export {mission} from "./dev/qa/boss45/levels.mjs";',
   'export '+stubInput.toString(),'export '+seedRandom.toString()
 ].join('\n')}});
heavySlot('boss45-browser');
const P=await puppeteer(),b=await P.launch({headless:'shell',protocolTimeout:420000,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 const pg=await b.newPage(),errors=[];
 pg.on('pageerror',e=>{errors.push(e.message);console.error(e.stack||e.message)});
 pg.on('console',m=>{if(m.type()==='error'){errors.push(m.text().slice(0,380));console.error(errors.at(-1))}});
 await pg.setOfflineMode(true);
 await pg.setViewport({width:1040,height:648});
 await pg.goto(pathToFileURL(page).href+'?notitle');
 await pg.waitForFunction(()=>!!window.app?.editor,{timeout:80000});
 await pg.keyboard.press('Escape');
 await pg.evaluate(async()=>{app.renderer.setAnimationLoop(null);await app.loadPlay()});
 await pg.addScriptTag({content:outputFiles[0].text});
 for(const test of tests){
  const [id,shape='moon',points='90',mode]=test.split('@');
  const slots=points.split(',').map(x=>Number(x)).sort((a,b)=>a-b);
  assert(slots.every(n=>n>0),'bad frame selection '+test);
  await pg.evaluate(async(id,shape)=>{
   window.restoreRandom?.();
   if(app.mode==='play')app.exitPlay();
   const {spec,level}=campaign.mission(id,shape);
   if(!spec.drive)throw Error('Missing controller for '+id);
   // A substitute mission can inherit a previous test's sky if it has
   // no authored backdrop. Start each one from the normal day default.
   level.settings.sky??='day';
   await app.editor.registry.ensureFor(level);
   window.restoreRandom=campaign.seedRandom(45);
   app.enterPlay({level});
   const w=app.world;w.input=w.ctx.input=campaign.stubInput();
   window.pilot=new campaign.Pilot(w,spec);
  },id,shape);
  for(const n of mode==='full'?[...slots,Infinity]:slots){
   const result=await pg.evaluate(n=>{
    const a=window.pilot;
    while(a.frames<n&&!a.complete){
     a.step();
     app.env.update(1/60,a.p.pos);
     app.particles.update(1/60);
     app.hud.update(1/60);
    }
    app.renderer.render(app.scene,app.camera);
    return n===Infinity?a.finish():{
     boss:a.spec.id,surface:a.spec.shape,frame:a.frames,state:a.e.state,phase:a.e.phase,
     hp:a.e.hp,alive:!a.p.dead,weapon:a.w.ctx.equipment.active,spawns:a.children,
     arms:a.e.tents?.map(t=>t.state),goal:a.w.game.finished
    };
   },n);
   console.log(JSON.stringify(result));
   if(n===Infinity){for(const message of result.issues)errors.push(test+" "+message)}
   else {
    await pg.screenshot({path:out+'/'+id+'-'+shape+'-'+n+'.jpg',type:'jpeg',quality:90});
    if(result.frame!==n||!result.alive)errors.push(test+" stopped at "+result.frame);
   }
  }
 }
 assert.deepEqual(errors,[]);
}finally{await b.close()}
