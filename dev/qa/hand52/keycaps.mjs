// Exercise actual key legends, profiles, reassignment and compact keyboard
// rows in isolation. The regional key map below is a deterministic fixture.
import assert from 'node:assert/strict';
import {readFileSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {createRequire} from 'node:module';
import {heavySlot,opt} from '../lib.mjs';
import {createBindings} from '../../../src/input/Bindings.js';
import {codeHTML,keyLabel,glyphInfo,glyphHTML,keyMark} from '../../../src/input/glyphs.js';

const marks='Slash Backslash Period Comma Semicolon Quote BracketLeft BracketRight Minus Equal Backquote IntlBackslash IntlYen IntlRo'.split(' ');
const ordinary='Space KeyP Digit9 ShiftRight Enter ArrowRight NumpadDecimal Mouse2'.split(' ');
for(const code of [...marks,...ordinary]){
 const html=codeHTML(code,{size:'inline'});
 assert.equal(html.includes('tb-key-mark'),marks.includes(code)&&code!=='IntlRo',code);
}
assert.equal(keyMark('É'),'');assert.equal(keyMark('ß'),'');
assert.equal(keyMark('.'),'low');assert.equal(keyMark('\''),'high');
assert(codeHTML('IntlBackslash').includes('&lt;'));
for(const preset of ['arrows','ijkl'])for(const code of marks){
 const bindings=createBindings();bindings.setPreset(preset);
 const change=bindings.assign('attack',code,{slot:'b'});
 assert(change.ok,code+' '+change.reason);
 for(const context of ['foot','swim','climb']){
  const q={bindings,context,family:'th'};
  assert.equal(glyphInfo('attack',q).label,keyLabel(code),code);
  assert.equal(glyphHTML('attack',q),codeHTML(code));
 }
}
console.log('PASS',marks.length,'punctuation and regional codes,',ordinary.length,
 'controls,',marks.length*6,'remapped prompts');
if(process.argv.includes('--node'))process.exit(0);
const require=createRequire(import.meta.url),out=opt('out','');
const src=`import {ControlsPanel} from './src/ui/ControlsPanel.js';
import {codeHTML,keyLabel,glyphHTML} from './src/input/glyphs.js';
import {createBindings} from './src/input/Bindings.js';
Object.assign(window,{ControlsPanel,codeHTML,keyLabel,glyphHTML,createBindings});`;
const content=require('esbuild').buildSync({stdin:{contents:src,resolveDir:process.cwd()},bundle:true,write:false,format:'iife'}).outputFiles[0].text;
if(out)mkdirSync(out,{recursive:true});
heavySlot('Handheld key legends');
let fails=0;
for(const browser of opt('browser','chromium,firefox').split(',')){
 const b=await require('playwright')[browser].launch({headless:true});
 try{
  for(const regional of [false,true]){
   const page=await b.newPage({offline:true,viewport:{width:1000,height:720}});
   const errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.setContent('<div id="ui"></div>');
   await page.addStyleTag({content:readFileSync('src/ui/ui.css','utf8')});
   await page.evaluate(regional=>{
    const sample=regional?{KeyP:'.',Period:'é',Quote:'ä',Backquote:'ß',Semicolon:'ö',IntlBackslash:'<',IntlYen:'¥',IntlRo:'ろ'}:{};
    Object.defineProperty(navigator,'keyboard',{configurable:true,value:{getLayoutMap:async()=>new Map(Object.entries(sample))}});
   },regional);
   await page.addScriptTag({content});
   const rows=await page.evaluate(({marks,ordinary})=>{
    const ui=document.getElementById('ui');
    const inspect=(e,id)=>{
      const r=e.getBoundingClientRect(),css=getComputedStyle(e);
      return [id,r.width,r.height,e.scrollWidth-e.clientWidth,parseFloat(css.fontSize),e.textContent];
    };
    const results=[];
    for(const size of ['hud','inline','remapped']){
     const row=document.createElement('div');
     row.style='padding: 16px 4px;display:flex;gap:5px;align-items:center;background:#62758d';
     if(size==='inline')row.className='hud';
     row.style.position='relative';
     row.style.height='auto';
     ui.append(row);
     for(const code of size==='remapped'?marks:[...marks,...ordinary]){
      const bindings=createBindings();bindings.assign('attack',code,{slot:'b'});
      row.insertAdjacentHTML('beforeend',size==='remapped'?glyphHTML('attack',{bindings,family:'th',size:'inline'}):codeHTML(code,{size}));
      results.push(inspect(row.lastElementChild,size+' '+code));
     }
    }
    return results;
   },{marks,ordinary});
   const name=browser+(regional?'-regional':'-stock');
   if(out)await page.screenshot({path:join(out,name+'-keys.png'),clip:{x:0,y:0,width:980,height:194}});
   const panel=await page.evaluate(()=>{
    document.getElementById('ui').replaceChildren();
    window.panel=new ControlsPanel();panel.open({tab:'foot'});
    return panel.tab;
   });
   assert.equal(panel,'foot');
   const failures=rows.filter(([,w,h,x])=>w<19||h<19||x>1);
   for(const [width,height] of [[1000,720],[704,432]]){
    await page.setViewportSize({width,height});
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    const info=await page.evaluate(marks=>Array.from(document.querySelectorAll('.tb-kb-k'))
      .filter(k=>marks.includes(k.dataset.code))
      .map(k=>[k.dataset.code,k.getBoundingClientRect().width,k.clientHeight,k.scrollWidth-k.clientWidth,k.textContent]),marks);
    failures.push(...info.filter(([,w,h,x])=>w<16||h<16||x>1));
    assert.equal(info.length,11);
    if(out)await page.screenshot({path:join(out,name+'-'+height+'.png')});
   }
   await page.evaluate(()=>panel.close());await page.close();
   const ok=!errors.length&&!failures.length;
   console.log(ok?'PASS':'FAIL',name,rows.length,'labels, 22 keyboard positions',JSON.stringify({failures,errors}).slice(0,400));
   if(!ok)fails++;
  }
 }finally{await b.close();}
}
if(fails)process.exitCode=1;
