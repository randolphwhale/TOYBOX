// Exercise the live inspector in the offline app. The DOM receives real
// keyboard edits. Use this tree's sharing codec and load the restored level
// into the app before entering Play. No actor is edited during Play.
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {build} from 'esbuild';
import {puppeteer,heavySlot} from '../lib.mjs';
import {mission} from './levels.mjs';

const [file,out]=process.argv.slice(2);
assert(file&&out,'offline HTML and output directory required');
mkdirSync(out,{recursive:true});
const {outputFiles}=await build({bundle:true,write:false,format:'iife',globalName:'shares',
 stdin:{resolveDir:process.cwd(),contents:
 'export {encodeShareCode,decodeShareCode} from "./src/core/LevelStore.js";'}});
heavySlot('boss45-maker');
const P=await puppeteer(),b=await P.launch({headless:'shell',protocolTimeout:360000,args:[
 '--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader'
]});
try{
 const pg=await b.newPage(),errors=[];
 pg.on('pageerror',e=>{errors.push(e.message);console.error(e.stack||e.message)});
 pg.on('console',m=>{if(m.type()==='error'){errors.push(m.text().slice(0,380));console.error(errors.at(-1))}});
 await pg.setOfflineMode(true);
 await pg.setViewport({width:1360,height:900});
 await pg.goto(pathToFileURL(file).href+'?notitle');
 await pg.waitForFunction(()=>!!window.app?.editor,{timeout:80000});
 await pg.keyboard.press('Escape');
 await pg.evaluate(async()=>{app.renderer.setAnimationLoop(null);await app.loadPlay()});
 await pg.addScriptTag({content:outputFiles[0].text});
 const settle=()=>pg.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
 const read=(id,key)=>pg.evaluate((id,k)=>app.store.get(id)?.props?.[k],id,key);
 const selector=k=>'.tb-props-scroll [data-tb="prop:'+k+'"] input.tb-num';
 async function edit(id,key,value,expect){
  const query=selector(key);
  await pg.waitForSelector(query,{visible:true,timeout:6000});
  await pg.$eval(query,n=>{n.scrollIntoView({block:'center'});n.focus();n.select()});
  await pg.keyboard.type(String(value));
  await pg.keyboard.press('Enter');
  await settle();
  assert.equal(await read(id,key),expect,id+' typed '+key+' '+value);
 }
 for(const [type,shape,key,base,value,hp,next,limit,typed]of [
  ['champ_coach_klaxon','moon','drillCap',3,1,6,9,8,'1'],
  ['champ_grand_champion','column','poseTime',2.4,3.2,8,10,60,'3200ms']
 ]){
  const {level}=mission(type,shape),id=level.parts.find(p=>p.type===type).id;
  const row={type,shape,hp,key,base,value,next,limit};
  await pg.evaluate(async({level,id})=>{
   if(app.mode==='play')app.exitPlay();
   await app.editor.registry.ensureFor(level);
   app.store.load(level);
   app.editor.setTool('select');app.editor.setSelection([id]);
   app.editor.ui.schedulePanel(true);
  },{level,id});
  await settle();
  for(const [prop,expected]of [['hp',hp],[key,base]]){
   const s=selector(prop);
   await pg.waitForSelector(s,{visible:true,timeout:6000});
   assert.equal(await pg.$eval(s,n=>Number(n.value)),expected,'inspector default '+prop);
  }
  await edit(id,'hp',next,next);
  await edit(id,key,1000,limit);
  await edit(id,key,typed,value);
  await pg.evaluate(()=>app.editor.undo());
  assert.equal(await read(id,key),limit,'undo');
  await pg.evaluate(()=>app.editor.redo());
  assert.equal(await read(id,key),value,'redo');
  await settle();
  await pg.click('.tb-props-scroll [data-tb="prop:'+key+'"] button.tb-reset');
  await settle();
  assert.equal(await read(id,key),base,'reset');
  await pg.evaluate(()=>app.editor.undo());
  await settle();
  assert.equal(await read(id,key),value,'restore');
  row.undoRedoReset=true;
  await pg.screenshot({path:out+'/'+type+'-editor.jpg',type:'jpeg',quality:87});
  const saved=await pg.evaluate(async({id,key})=>{
   app.store.load(JSON.stringify(app.store.toJSON()));
   const raw=app.store.get(id).props;
   const code=await shares.encodeShareCode(app.store.toJSON());
   const {level}=await shares.decodeShareCode(code);
   app.store.load(level);
   const obj=app.store.get(id).props;
   return {format:code.slice(0,3),json:[raw.hp,raw[key]],share:[obj.hp,obj[key]]};
  },{id,key});
  assert.deepEqual(saved.json,[next,value]);assert.deepEqual(saved.share,[next,value]);
  Object.assign(row,saved);
  const result=await pg.evaluate(({type,key})=>{
   app.enterPlay();
   const w=app.world;
   for(let i=0;i<32;i++){
    w.update(1/60);app.env.update(1/60,w.player.pos);app.particles.update(1/60);app.hud.update(1/60);
   }
   app.renderer.render(app.scene,app.camera);
   const e=w.entities.find(x=>x.part.type===type),st=w.ctx.bossBar.state;
   const el=document.querySelector('.hx-boss.on');
   return {actor:[e.hp,e.maxHp,e[key]],bar:[st.hp,st.max],visible:!!el?.offsetWidth,
    name:el?.querySelector('.hb-name')?.textContent,subtitle:el?.querySelector('.hb-sub')?.textContent,
    follows:st.visible&&st.subtitle===e.bossSubtitle&&st.phases?.[0]===.5,
    label:el?.querySelector('.hb-num')?.textContent,
    notch:el?.querySelector('.hb-notches i')?.style.left};
  },{type,key});
  await settle();
  await pg.screenshot({path:out+'/'+type+'-hud.jpg',type:'jpeg',quality:87});
  console.log(JSON.stringify({...row,...result}));
  assert.deepEqual(result.actor,[next,next,value]);
  assert.deepEqual(result.bar,[next,next]);
  assert(result.visible&&result.follows&&result.subtitle&&result.name);
  assert.equal(result.label,next+' / '+next);
  assert.equal(result.notch,'50%');
 }
 assert.deepEqual(errors,[]);
}finally{await b.close()}
