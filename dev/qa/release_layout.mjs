// Inspect rendered text, including buttons that are scrolled out of view.
// Keep intentional ellipses separate from uncontrolled clipping.
import {puppeteer} from './lib.mjs';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const P=await puppeteer(),b=await P.launch({headless:'shell',args:['--no-sandbox','--webgl-antialiasing-mode=none','--enable-unsafe-swiftshader']});
try{
 const p=await b.newPage(),errors=[];
 p.on('pageerror',e=>errors.push(e.message));await p.setOfflineMode(true);
 await p.setViewport({width:1024,height:640});
 await p.goto(pathToFileURL('../Toybox-Builder.html').href+'?title');
 await p.waitForFunction(()=>window.__tbFront?.app,{timeout:80000});
 await p.evaluate(()=>{app.renderer.setAnimationLoop(null);const s=document.createElement('style');s.textContent='*{transition:none !important;animation:none !important}';document.head.append(s)});
 let checks=0;const issues=[];
 for(const width of [800,1024,1280]){
  await p.setViewport({width,height:width===800?600:width===1024?640:720});
  const all=await p.evaluate(async()=>{
   const F=window.__tbFront,result=[];
   for(const [screen,args] of [['title',{}],['menu',{}],['games',{}],['make',{}],['school',{}],['sets',{}],['credits',{}],['copy',{id:'tb-unboxing'}],['firstrun',{}],['firstrun',{step:2}],...['controls','camera','sound','display','game','data'].map(tab=>['settings',{tab}])]){
    F.show('menu');F.go(screen,args);await new Promise(r=>setTimeout(r,screen==='games'?450:55));
    const root=F.stage.lastElementChild,buttons=[...root.querySelectorAll('button,a,[role=button],h1,h2,h3,label,.lbl,small')].filter(e=>!!e.offsetWidth);
    const bad=[];
    for(const el of buttons){
     const s=getComputedStyle(el);
     if((el.scrollWidth>el.clientWidth+2||el.scrollHeight>el.clientHeight+3)&&el.clientHeight>0&&s.textOverflow!=='ellipsis'&&s.overflow!=='auto'){
       bad.push([el.className,el.textContent.trim().slice(0,32),el.scrollWidth-el.clientWidth,el.scrollHeight-el.clientHeight]);
     }
    }
    result.push([screen+(args.tab||args.step||''),buttons.length,bad]);
   }return result;
  });
  checks+=all.length;console.log(width,all.reduce((n,[_,v])=>n+v,0),'controls');
  for(const [s,n,issuesHere] of all)if(issuesHere.length)issues.push([width,s,issuesHere]);
 }
 console.log(JSON.stringify({checks,issues,errors}));assert.deepEqual(errors,[]);assert.equal(issues.length,0);
}finally{await b.close()}
