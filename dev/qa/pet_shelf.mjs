// Exercise the species picker in a private offline builder. Accept the
// historical optional screenshot path and use the same helper in pets47.
import {puppeteer} from './lib.mjs';
import {resolve} from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';

export async function exercisePetShelf(browser,{screen,file='../Toybox-Builder.html',requireNavigation=false}={}) {
 const context=await browser.createBrowserContext(),p=await context.newPage(),errors=[],requests=[];
 const now=()=>Math.round(performance.now());
 p.setDefaultTimeout(90000);p.setDefaultNavigationTimeout(150000);
 p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
 p.on('request',r=>{if(/^https?:/.test(r.url()))requests.push(r.url())});
 await p.setOfflineMode(true);await p.setViewport({width:1024,height:700});
 try {
   await p.goto(pathToFileURL(file).href+'?notitle');
   await p.waitForFunction(()=>window.app?.editor?.ui);
   await p.keyboard.press('Escape');
   const open=await p.evaluate(()=>{
     const e=app.editor,r=e.registry,u=e.ui;app.renderer.setAnimationLoop(null);
     [...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Got it, just build')?.click();
     const small=document.querySelector('.tb-smallscreen button');if(small?.offsetWidth)small.click();
     const type='bt_world_pet',d=r.getDef(type);
     u.showLevelSettings();
     const part={id:'test',type,props:Object.fromEntries(Object.entries(d.props||{}).map(([k,t])=>[k,t.default])),scale:[1,1,1],pos:[0,1,0],yaw:0,rot:0};
     const added=e.addParts([part],'Test placement');e.setSelection([added[0].id]);u.renderPanel();
     return [...u.props.querySelectorAll('button')].filter(x=>x.textContent.includes('Tumblet'))
       .map(x=>[x.textContent.trim().slice(0,50),x.closest('[data-key]')?.dataset.key,x.title,x.offsetWidth,x.disabled]);
   });
   console.log('Tumblet controls',JSON.stringify(open));
   const field='[data-tb="prop:species"] button.primary';
   const control=async()=>{
     await p.waitForFunction(q=>!!app.editor.ui.props.querySelector(q)?.offsetWidth,{polling:90},field);
     return p.evaluateHandle(q=>app.editor.ui.props.querySelector(q),field);
   };
   const value=()=>p.evaluate(()=>app.editor.selectedParts()[0].props.species);
   const rows=async n=>{
     await p.waitForFunction(n=>{
       const imgs=[...document.querySelectorAll('.petShelf section img')];
       return imgs.length===n&&imgs.every(i=>i.complete&&i.naturalWidth>0);
     },{polling:100},n);
   };
   const shelf='.petShelf[open]',search=shelf+' input[aria-label="Find a pet"]';
   const gone=()=>p.waitForSelector('.petShelf',{hidden:true});
   const initial=await control(),t0=now();
   assert.equal(await value(),'Tumblet');
   await initial.asElement().click();await initial.dispose();
   await p.waitForSelector(shelf,{visible:true});
   console.log('Species picker opened',now()-t0,'ms');
   await rows(15);
   const ready=await p.evaluate(()=>({
     distinct:new Set([...document.querySelectorAll('.petShelf section img')].map(i=>i.src)).size,
     search:document.activeElement?.getAttribute('aria-label'),
     count:document.querySelector('.petShelf footer span').textContent
   }));
   console.log('Rendered page',now()-t0,'ms',ready);
   assert.equal(ready.distinct,15);assert.equal(ready.search,'Find a pet');assert.match(ready.count,/of 180$/);
   if(screen)await p.screenshot({path:screen,fullPage:false});
   const enhanced=await p.$('.petShelf section[aria-label="Species"]');
   if(requireNavigation)assert.ok(enhanced,'Expected the keyboard catalogue');
   const focus=()=>p.evaluate(()=>document.activeElement.querySelector('strong')?.textContent);
   const selectAll=async()=>{
     await p.focus(search);await p.keyboard.down('Control');
     await p.keyboard.press('a');await p.keyboard.up('Control');
   };
   if(enhanced){
     await p.keyboard.press('ArrowDown');assert.equal(await focus(),'Tumblet');
     await p.keyboard.press('ArrowRight');assert.equal(await focus(),'Emberoll');
     await p.keyboard.press('PageDown');
     assert.match(await p.$eval('.petShelf footer span',el=>el.textContent),/^16/);
     assert.ok(await focus());
     await p.keyboard.press('PageUp');assert.equal(await focus(),'Tumblet');
     await p.keyboard.press('ArrowUp');assert.ok(await p.$eval(search,el=>document.activeElement===el));
     await p.select('.petShelf select','ember');
     assert.ok(await p.$$eval('.petShelf section small',els=>els.length>1&&els.every(el=>el.textContent.includes('ember'))));
     await p.type(search,'No such pet');await rows(0);
     assert.equal(await p.$eval('.petShelf footer span',el=>el.textContent),'No matching pets');
     await p.keyboard.press('Enter');assert.equal(await value(),'Tumblet');
     await selectAll();await p.keyboard.press('Backspace');
     await p.select('.petShelf select','');
     await p.setViewport({width:800,height:600});
     assert.ok(await p.$eval(shelf,el=>{
       const header=el.querySelector('header').getBoundingClientRect(),footer=el.querySelector('footer').getBoundingClientRect();
       return header.top>=0&&footer.bottom<=innerHeight&&el.scrollWidth<=el.clientWidth;
     }),'Filters and paging stay visible at 800×600');
     await p.setViewport({width:1024,height:700});
   }
   await p.click('.petShelf footer button:last-child');await rows(15);
   assert.match(await p.$eval('.petShelf footer span',el=>el.textContent),/^16/);
   await p.type(search,'Heximp');await rows(1);
   assert.equal(await p.$eval('.petShelf section strong',el=>el.textContent),'Heximp');
   await p.keyboard.press('Escape');await gone();
   assert.equal(await value(),'Tumblet');
   const reopened=await control();
   await reopened.asElement().focus();await p.keyboard.press('Enter');await reopened.dispose();
   await p.waitForSelector(shelf,{visible:true});
   await p.type(search,'Heximp');await rows(1);
   await p.click('.petShelf section button');await gone();
   const choice=await value();assert.equal(choice,'Heximp');
   const history=await p.evaluate(()=>{
     const e=app.editor,get=()=>e.store.getLevel().parts.find(p=>p.type==='bt_world_pet')?.props?.species;
     e.history.undo();const undo=get();e.history.redo();return [undo,get()];
   });
   assert.deepEqual(history,['Tumblet','Heximp']);
   assert.deepEqual(requests,[]);assert.deepEqual(errors,[]);
   console.log('PASS species picker, 15 distinct thumbnails, page 2, search, cancel, reopen with Enter, click, undo and redo',choice);
   if(enhanced){
     const reopen=await control();
     await reopen.asElement().click();await reopen.dispose();
     await p.waitForSelector(shelf,{visible:true});
     assert.match(await p.$eval('.petShelf footer span',el=>el.textContent),/^16/);
     assert.equal(await p.$eval('.petShelf [aria-pressed=true] strong',el=>el.textContent),'Heximp');
     await p.type(search,'#1');
     await p.keyboard.press('ArrowDown');assert.equal(await focus(),'Tumblet');
     await p.keyboard.press('Enter');await gone();
     assert.equal(await value(),'Tumblet');
     assert.deepEqual(requests,[]);assert.deepEqual(errors,[]);
     console.log('PASS navigation, type filter, empty results, 800×600, jumped to selected page, number search and keyboard pick');
   }
 } catch(e) {
   console.error('Shelf state',await p.evaluate(()=>({
     focus:document.activeElement?.outerHTML.slice(0,170),dialogs:[...document.querySelectorAll('dialog[open]')].map(x=>x.className),
     images:[...document.querySelectorAll('.petShelf img')].filter(i=>i.naturalWidth).length,
     props:window.app?.editor?.ui?.props?.innerText.slice(0,270),selected:window.app?.editor?.selectedParts().map(p=>p.type)
   })).catch(()=>null));
   if(screen)await p.screenshot({path:screen}).catch(()=>{});
   throw e;
 } finally {await context.close()}
}

if(process.argv[1] && fileURLToPath(import.meta.url)===resolve(process.argv[1])) {
 const pp=await puppeteer();
 // Match the rest of the isolated SwiftShader run. The software shell
 // can spend minutes compositing its own window under load.
 const browser=await pp.launch({headless:'shell',args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-gpu-compositing']});
 try{await exercisePetShelf(browser,{screen:process.argv[2]})}
 finally{await browser.close()}
}
