// Render actual selected part panels against isolated example records.
// Disable thumbnail generation only (the normal 52px box is still present).
import {puppeteer} from './lib.mjs';
import {pathToFileURL} from 'node:url';
const pp=await puppeteer(),b=await pp.launch({headless:'shell',args:['--no-sandbox','--webgl-antialiasing-mode=none','--enable-unsafe-swiftshader'],protocolTimeout:400000});
try{
 const p=await b.newPage();p.on('pageerror',e=>console.error(e.message));
 await p.setOfflineMode(true);await p.setViewport({width:+process.argv[2]||1024,height:700});
 await p.goto(pathToFileURL('../Toybox-Builder.html').href+'?notitle');
 await p.waitForFunction(()=>window.app?.editor,{timeout:90000});await p.keyboard.press('Escape');
 const n=await p.evaluate(async(filter)=>{
   const e=app.editor,r=e.registry,u=e.ui;app.renderer.setAnimationLoop(null);
   await r.ensureAll();const ids=r.allDefs().map(d=>d.id).filter(id=>!filter||filter.includes(id));window.qaIds=ids;
   u.showLevelSettings();
   e.selectedParts=()=>window.qaPart?[window.qaPart]:[];
   u.thumbEl=()=>{let n=document.createElement('div');n.className='tb-thumb';n.style.width=n.style.height='52px';return n};
   return ids.length;
 },process.argv[3]?.split(","));
 let issues={},count=0,fail=[],checked=0;
 for(let start=0;start<n;start+=200){
  const v=await p.evaluate((start)=>{
   const e=app.editor,u=e.ui,issues=[],fail=[];let count=0,checked=0;
   for(const type of window.qaIds.slice(start,start+200)){
    const d=e.def(type);if(!d||d.stub||d.hidden)continue;
    try{
     window.qaPart={id:'test',type,props:Object.fromEntries(Object.entries(d.props||{}).map(([k,t])=>[k,t.default])),scale:[1,1,1],pos:[0,1,0],yaw:0,rot:0};
     if(d.props?.wrapGravity)window.qaPart.props.wrapGravity=true; if(type==="gravity_sling")window.qaPart.props.target="area:main";
     u.renderPanel();if(!u.propsScroll.clientWidth)throw Error('panel hidden');
     if(type==='gravity_battery'){
      const q=u.props.querySelector('input[type=search][placeholder="Filter shots"]');
      if(!q)throw Error('no shot filter');
      const list=q.nextElementSibling;
      const size=list.options.length;
      if(size!==246)throw Error('shot count '+size);
      for(const term of ['unmatchable9988','base arrow','']){
       q.value=term;q.dispatchEvent(new Event('input',{bubbles:true}));
       if(term==='base arrow'&&list.options.length!==2||!term&&list.options.length!==size||term.startsWith('unmatchable')&&!list.disabled)throw Error('filter '+term);
      }
     }
     count++;
     for(const el of u.props.querySelectorAll('button,h3,label,.tb-row-note,.tb-row')){
       if(!el.clientWidth||!el.clientHeight)continue;checked++;
       const dx=el.scrollWidth-el.clientWidth,dy=el.scrollHeight-el.clientHeight;
       if(dx<=2&&dy<=3||getComputedStyle(el).textOverflow==='ellipsis')continue;
       issues.push([type,el.tagName+'.'+el.className,el.innerText.trim().slice(0,38),dx,dy]);
     }
    }catch(err){fail.push([type,err.message]);}
   }
   return {issues,fail,count,checked};
  },start);
  count+=v.count;checked+=v.checked;fail.push(...v.fail);
  for(const a of v.issues){const z=issues[a[1]]??={n:0,examples:[]};z.n++;if(z.examples.length<4)z.examples.push(a)}
  if(start%1000===0)console.log(start,count,checked,fail.length);
  if(fail.length>40)break;
 }
 console.log(JSON.stringify({count,checked,issues,failed:fail.length,examples:fail.slice(0,4)}));
 if(fail.length||Object.keys(issues).length)process.exitCode=1;
}finally{await b.close()}
