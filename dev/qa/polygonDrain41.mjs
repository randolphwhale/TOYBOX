// One real WebGL context per study. Record the exact overlay coordinates
// when a rapid orbit ends, including delayed GPU acknowledgements.
import assert from 'node:assert/strict';
import {puppeteer,serve} from './lib.mjs';

const pp=await puppeteer(),browser=await pp.launch({headless:'shell',
 args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const {srv,url}=serve(process.cwd());
try{
 const page=await browser.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto(url+'src/editor/PolygonPreview.js');
 await page.setContent('<!doctype html><script type="importmap">'+
  JSON.stringify({imports:{three:'/node_modules/three/build/three.module.js'}})+'</script>'+
  '<style>canvas{width:244px;height:174px}</style><main></main>');
 console.log(await browser.version(),'WebGL2, 244 × 174');
 for(const flush of process.argv.includes('--compare')?[false,true]:[false]){
  for(const dense of [false,true]){
   const run=await page.evaluate(async ({flush,dense})=>{
    const {modelPreview}=await import('/src/editor/PolygonPreview.js');
    const {designs,cleanArt,layer,flower}=await import('/src/parts/polygonDecor.js');
    const art=cleanArt(dense?{name:'Maximum stack',layers:Array.from({length:24},(_,i)=>
     layer(flower(0,2,2-i*.035,32,.82),i%2?'#12997d':'#ff943e',-1.2+i*.145,.12))}:designs[0]);
    Object.assign(art.hit,{kind:'box',x:.3,y:.1,z:.5});
    const canvas=document.createElement('canvas'),overlay=document.createElement('canvas');
    const root=document.querySelector('main');root.replaceChildren(canvas,overlay);
    const ctx=overlay.getContext('2d');
    let points=[],draws=0;
    const clear=ctx.clearRect.bind(ctx),move=ctx.moveTo.bind(ctx);
    ctx.clearRect=(...args)=>{draws++;points=[];clear(...args)};
    ctx.moveTo=(...args)=>{points.push(...args);move(...args)};
    const frame=()=>new Promise(r=>requestAnimationFrame(r));
    let raf=0,reruns=0;
    function redraw(){
     if(raf)return;
     raf=requestAnimationFrame(()=>{raf=0;reruns++;preview.draw(art)});
    }
    const preview=modelPreview(canvas,overlay,{props:{},yaw:9,scale:[1.4,1,.75]},redraw);
    const gl=canvas.getContext('webgl2');
    const wait=gl.clientWaitSync.bind(gl),fence=gl.fenceSync.bind(gl);
    let unready=0,expired=0,waited=0,submits=0;
    gl.fenceSync=(...args)=>{
     const ticket=fence(...args);submits++;
     if(flush)gl.flush();
     return ticket;
    };
    gl.clientWaitSync=(...args)=>{
     waited++;
     if(unready>0){unready--;return gl.TIMEOUT_EXPIRED}
     const state=wait(...args);
     if(state===gl.WAIT_FAILED)throw Error('Wait failed');
     if(state===gl.TIMEOUT_EXPIRED)expired++;
     return state;
    };
    const settle=async()=>{
     const t=performance.now();
     do{
      await frame();
      if(performance.now()-t>30000)throw Error('GPU queue did not drain');
     }while(raf);
     return Math.round(performance.now()-t);
    };
    const pose=()=>JSON.stringify(points);
    try{
     preview.view('Side',true);await settle();
     const side=pose();
     preview.view('Orbit',true);await settle();
     const orbit=pose();
     // Hold the first three fence probes even on a fast GPU. Every other
     // probe is the real browser result. An update during a timeout must
     // not lose the last request, nor block later edits.
     unready=3;
     const start=draws;
     for(let i=0;i<14;i++){
      canvas.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight'}));
      await frame();
     }
     const burst=draws-start;
     preview.view('Side',true);const drain=await settle(),final=pose();
     const release=draws;
     preview.view('Side',true);await settle();
     const idle=draws-release;
     const updates=[];
     for(let i=0;i<3;i++){
      const n=draws;
      canvas.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowLeft'}));
      const delay=await settle();
      updates.push({draws:draws-n,delay});
     }
     return {name:art.name,flush,submits,waited,expired,reruns,burst,drain,updates,idle,
      correct:side!=='[]'&&side!==orbit&&side===final&&pose()!==side,lost:gl.isContextLost()};
    }finally{preview.dispose()}
   },{flush,dense});
   console.log(JSON.stringify(run));
   assert.ok(run.correct&&!run.lost);
   assert.equal(run.idle,0);
   assert.ok(run.updates.every(x=>x.draws===1));
  }
 }
 assert.deepEqual(errors,[]);
 console.log('PASS final orbit request, side view and three independent edits after a delayed fence');
}finally{srv.close();await browser.close()}
