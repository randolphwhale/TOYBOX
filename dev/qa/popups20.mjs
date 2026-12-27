// Compare the exact same WebGL frame with individual terrain and clustered terrain.
// Run after dev/build/offline.mjs with the saved HTML one directory up.
import {puppeteer} from './lib.mjs';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
const P=await puppeteer(),b=await P.launch({headless:'shell',args:['--no-sandbox','--webgl-antialiasing-mode=none','--enable-unsafe-swiftshader']});
const errors=[];
try {
 const p=await b.newPage();
 p.on('pageerror',e=>errors.push(e.message));
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,240))});
 await p.setViewport({width:+process.argv[2]||800,height:+process.argv[3]||600});await p.setOfflineMode(true);
 await p.goto(pathToFileURL('../Toybox-Builder.html').href+'?notitle');
 await p.waitForFunction(()=>!!window.app?.editor,{timeout:60000});
 await p.keyboard.press('Escape');
 const result=await p.evaluate(async()=>{
  app.renderer.setAnimationLoop(null);
  const overlap=(a,b)=>{
    const u=a.getBoundingClientRect(),v=b.getBoundingClientRect();
    return u.width>0&&v.width>0&&u.left<v.right&&v.left<u.right&&u.top<v.bottom&&v.top<u.bottom;
  };
  const ui=app.editor.ui;
  const button=document.createElement('button');
  button.dataset.tip='Change terrain finish';button.textContent='Test';
  button.style.cssText='position:fixed;top:56px;left:48%;z-index:90';
  document.body.append(button);
  ui.toasts.show('Your latest changes have been saved','good',30000);
  ui.tooltip.show(button);
  const editor=[...document.querySelectorAll('.tb-toast')].some(t=>overlap(t,ui.tooltip.el));
  ui.tooltip.hide();button.remove();
  await app.loadPlay();
  const parts=['start','block','home_f_clover_lamp','signpost'].map((type,i)=>({type,id:type,pos:[i*2,i===1?0:1,0],scale:i===1?[12,1,12]:[1,1,1],props:{},yaw:0,rot:0}));
  const level={parts,settings:{},version:1,name:'Noticeboard'};
  await app.editor.registry.ensureFor(level);app.enterPlay({level});
  for(let i=0;i<6;i++)app.world.update(1/60);
  const get=s=>document.querySelector(s);
  const tool=get('.hm-tool'),action=get('.hm-prompt'),dialog=get('.hn-dlg'),messages=get('.hm-toasts');
  tool.style.display=action.style.display='block';
  tool.textContent='LMB Water the plants in front of you';action.textContent='E Read the noticeboard';
  messages.innerHTML='<div class="hm-toast">New request available</div>';
  dialog.querySelector('.hn-text').textContent='Meet your neighbours and donate at Curio Hall. Check the board for daily prizes and celebrate here at rank 3. Explore 3 m into each place to earn a discovery star.';
  const checks=[];
  for(const width of [800]){
    for(const open of [true,false]){
     dialog.classList.toggle('tb-hidden',!open);
     app.hud.layout.relayout();
     const nodes=[tool,action,dialog,messages];
     checks.push({open,hidden:!tool.offsetWidth&&!action.offsetWidth,overlap:nodes.some((x,i)=>nodes.slice(i+1).some(y=>overlap(x,y)))});
    }
  }
  return {editor,checks};
 });
 console.log(result,errors);
 assert.ok(!result.editor && result.checks.every(x=>x.open===x.hidden&&!x.overlap));
 assert.deepEqual(errors,[]);
}finally{await b.close()}
