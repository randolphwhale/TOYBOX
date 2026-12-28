import {puppeteer} from './lib.mjs';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const pp=await puppeteer(),b=await pp.launch({headless:'shell',args:['--no-sandbox','--webgl-antialiasing-mode=none','--enable-unsafe-swiftshader']});
try{
 const p=await b.newPage(),errors=[];p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
 await p.setOfflineMode(true);await p.setViewport({width:1024,height:700});
 await p.goto(pathToFileURL('../Toybox-Builder.html').href+'?notitle');
 await p.waitForFunction(()=>window.app?.editor,{timeout:90000});await p.keyboard.press('Escape');
 await p.evaluate(()=>{app.editor.ui.showLevelSettings();app.editor.ui.renderPanel()});
 await p.evaluate(()=>document.querySelector('.tb-areas').click());
 const click=label=>p.evaluate(label=>{
 const b=Array.from(document.querySelectorAll('.tbAreas button')).find(x=>x.textContent===label);if(!b)throw Error(label);b.click()},label);
 await click('+ Interior');await click('Add linked pads');await click('Level memory');await p.select('[data-memory=health]','game');await click('Apply changes');
 await p.waitForFunction(()=>!document.querySelector('.tbAreas'));
 const result=await p.evaluate(()=>{
 const e=app.editor,l=e.store.getLevel(),a=l.ext.atlas;
 const opts=e.def('gateway_enter').props.target.options.map(o=>o.value);
 if(!opts.includes('area:main'))throw Error('No main area');
 if(a.memory.health!=='game'||l.parts.length!==4||!l.parts.some(p=>p.type==='gateway_stand'&&p.props.target.startsWith('area:main#')))throw Error('New room');
 const parts=l.parts.length; e.undo();if(e.store.getLevel().ext?.atlas)throw Error('Undo failed');e.redo();
 const [gate]=e.addParts([{type:'gateway_enter',pos:[3,1,0],rot:0,yaw:0,props:{target:'area:main',visible:false},scale:[1,1,1]}],'Door');
 e.setSelection([gate.id]);e.ui.renderPanel();app.enterPlay();return [a.current,parts];
 });
 await p.waitForFunction(()=>app.mode==='play'&&app.world?.ctx.journey&&app.env.interior,{timeout:60000});
 await p.evaluate(()=>{app.world.game.hearts=2;const a=app.world.entities.find(e=>e.part?.type==='gateway_enter');if(a.object3D.visible)throw Error('visible trigger');a.ready=true;app.world.player.pos.set(3,1,0);a.step(.1,app.world.ctx)});
 await p.waitForFunction(()=>app.world?.level.ext?.atlas?.current==='main'&&!app._travelling&&!app.env.interior,{timeout:60000});
 const check=await p.evaluate(()=>[app.world.game.hearts,app.store.getLevel().ext.atlas.current]);
 assert.deepEqual(check,[2,result[0]]);assert.deepEqual(errors,[]);console.log('PASS offline area creation, policy change, undo, redo, invisible travel zone, sky restoration, health and editor isolation');
}finally{await b.close()}
