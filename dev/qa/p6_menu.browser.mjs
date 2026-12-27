// Two taps of the same action before the browser can paint a new frame.
import {puppeteer} from './lib.mjs';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const P=await puppeteer(), b=await P.launch({headless:'shell',args:['--no-sandbox','--webgl-antialiasing-mode=none','--enable-unsafe-swiftshader']});
try{
 for(const [scheme,thPreset,width] of [['km','arrows',1024],['th','arrows',800],['th','ijkl',640]]){
  const pg=await b.newPage(),errors=[];
  pg.on('pageerror',e=>errors.push(e.message));
  await pg.setViewport({width,height:540});await pg.setOfflineMode(true);
  await pg.evaluateOnNewDocument((scheme,thPreset)=>{
   localStorage.setItem('toybox.front.v1',JSON.stringify({firstRun:{done:true}}));
   localStorage.setItem('toybox.controls.v1',JSON.stringify({v:1,scheme,thPreset}));
  },scheme,thPreset);
  await pg.goto(pathToFileURL(process.argv[2]).href+'?title');
  await pg.waitForFunction(()=>window.app&&window.__tbFront?.screen==='title',{timeout:60000});
  await new Promise(ok=>setTimeout(ok,350));
  const result=await pg.evaluate(()=>{
   const trace=[],F=window.__tbFront;
   const tap=code=>{
    for(const type of ['keydown','keyup'])document.dispatchEvent(new KeyboardEvent(type,{code,key:code,bubbles:true,cancelable:true}));
    trace.push(F.screen);
   };
   tap('Enter');tap('Enter');
   const clipped=[...document.querySelectorAll('.tbf-acts button')].filter(n=>n.scrollWidth>n.clientWidth+1).length;
   tap('Escape');tap('Escape');
   return {trace,clipped};
  });
  console.log(scheme,thPreset,width,result);await pg.close();
  assert.deepEqual(errors,[]);assert.deepEqual(result,{trace:['menu','games','menu','title'],clipped:0});
 }
}finally{await b.close()}
