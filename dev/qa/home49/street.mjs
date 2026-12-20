// Two independent offline runs use the same input, level and camera path.
// Invoke with --before path/to/earlier.html --file path/to/current.html.
// The CPU and GPU timings here are diagnostic software-renderer samples.
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {puppeteer,opt} from '../lib.mjs';

const out=resolve(opt('out','../street')), file=resolve(opt('file','../Toybox-Builder.html'));
const before=opt('before','');
const P=await puppeteer();
mkdirSync(out,{recursive:true});
function street(){
  let id=0;
  const pt=(type,pos,props={},scale=[1,1,1],rot=0)=>({id:'street'+ ++id,type,pos,props,scale,rot,yaw:0});
  const parts=[pt('start',[0,1,25]),pt('ground_slab',[0,0,0],{},[36,1,36])];
  const styles=['bakery','bakery','coast','coast','brick'];
  for(let j=0;j<5;j++)for(let i=0;i<6;i++){
    const x=i*10-25,z=j*9-18,style=styles[j],rot=j%2?2:0;
    parts.push(pt('home_house_'+style,[x,1,z],{style,name:'Lane '+j+' • '+i,layout:'empty',adopt:false},undefined,rot));
    parts.push(pt('home_f_base_lantern',[x-2,1.2,z],{lit:(i+j)%2===0}));
  }
  return {name:'Thirty houses',version:1,settings:{killY:-40,sky:'day'},parts};
}
const course=street();
const errors=[];
async function test(label,html){
  const b=await P.launch({headless:'shell',protocolTimeout:420000,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const pg=await b.newPage();pg.setDefaultTimeout(240000);
    pg.on('pageerror',error=>errors.push(error.message));
    pg.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,180));});
    await pg.setOfflineMode(true);
    await pg.setViewport({width:900,height:600});
    await pg.goto(pathToFileURL(html).href+'?notitle');
    await pg.waitForFunction(()=>window.app?.editor,{polling:100});
    await pg.keyboard.press('Escape');
    await pg.evaluate(async level=>{
      app.renderer.setAnimationLoop(null);await app.loadPlay();
      await app.editor.registry.ensureFor(level);
    },course);
    const cdp=await pg.createCDPSession();
    const heap=async()=>{await cdp.send('HeapProfiler.collectGarbage');return Math.round((await pg.metrics()).JSHeapUsedSize/1024);};
    const base=await heap();
    const init=await pg.evaluate(level=>{
      const t=performance.now();app.enterPlay({level});
      const w=app.world,H=w.ctx.kits.home;
      w.update(1/60);
      return {load:Math.round(performance.now()-t),zones:H.decor.zones().length,lamps:H.list('furniture').length,
        batches:H.decor.streetStats||null};
    },course);
    assert.equal(init.zones,30);assert.equal(init.lamps,30);
    console.log(label,await b.version(),'initial',init);
    await pg.evaluate(()=>{
      window.streetFrame=(i,n)=>{
        const w=app.world,gl=app.renderer.getContext(),q=new Uint8Array(4);
        const start=performance.now();
        w.update(1/60);app.particles.update(1/60);app.hud.update(1/60);app.env.update(1/60,w.player.pos);
        const a=(i%n)/n*Math.PI*2;
        app.camera.position.set(Math.sin(a)*38,24+7*Math.sin(2*a),Math.cos(a)*38);
        app.camera.lookAt(Math.sin(a)*9,1,Math.cos(a)*6);
        app.camera.updateMatrixWorld(true);
        const t=performance.now();
        app.renderer.render(app.scene,app.camera);
        const submit=performance.now();
        gl.readPixels(100,100,1,1,gl.RGBA,gl.UNSIGNED_BYTE,q);
        const end=performance.now(),info=app.renderer.info;
        return {frame:i,update:t-start,submit:submit-t,wait:end-submit,total:end-start,
          calls:info.render.calls,triangles:info.render.triangles,geos:info.memory.geometries,textures:info.memory.textures};
      };
    });
    const samples=[];
    for(let i=0;i<8;i++)await pg.evaluate(i=>window.streetFrame(i,8),i);
    const warm=await heap();
    for(let i=0;i<24;i++){
      samples.push(await pg.evaluate(i=>window.streetFrame(i,24),i));
      if(i===2)await pg.screenshot({type:'jpeg',quality:90,path:resolve(out,label+'.jpg')});
    }
    const after=await heap();
    const end=await pg.evaluate(()=>{
      const H=app.world.ctx.kits.home;
      const lamps=H.list('furniture');
      const a=lamps[0],b=lamps[2],prior=a.on,other=b.on;
      a.interact.act();
      const ok=(a.on!==prior&&b.on===other);
      app.exitPlay();
      return {ok,stragglers:app.scene.getObjectsByProperty('name','home:street').length};
    });
    assert(end.ok&&!end.stragglers);
    const released=await heap();
    const summary={base,warm,after,released};
    for(const k of Object.keys(samples[0]).slice(1)){
      const values=samples.map(s=>s[k]).sort((a,b)=>a-b);
      summary[k]=[11,22,23].map(i=>+values[i].toFixed(2));
    }
    writeFileSync(resolve(out,label+'.json'),JSON.stringify({label,init,summary,samples},null,2)+'\n');
    console.log(label,'after GC in KiB, then p50/p95/worst of 24 samples',summary);
    return summary;
  }finally{await b.close();}
}
if(before)await test('before',resolve(before));
await test('after',file);
assert.deepEqual(errors,[]);
console.log('PASS 30 buildings, independent switches, shared camera path, cleanup');
