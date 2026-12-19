// Chromium with an empty profile. Check the actual inspector text, unchanged
// stored data and edited numbers, including old off-step values.
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {puppeteer,opt} from './lib.mjs';

const out=resolve(opt('out','../number-browser'));
const file=resolve(opt('file','../Toybox-Builder.html'));
mkdirSync(out,{recursive:true});
const P=await puppeteer();
const b=await P.launch({protocolTimeout:300000,headless:'shell',args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const pg=await b.newPage(), errors=[];
pg.setDefaultTimeout(180000);
pg.on('pageerror',e=>errors.push(e.message));
pg.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,240));});
const ev=(fn,...args)=>pg.evaluate(fn,...args);
const wait=(f,...args)=>pg.waitForFunction(f,{timeout:180000,polling:120},...args);
const field=async selector=>(await wait(s=>document.querySelector(s),selector)).asElement();
const shot=name=>pg.screenshot({type:'jpeg',quality:91,path:resolve(out,name+'.jpg')});
const selector={
  x:'.tb-vec input[aria-label="X"]',y:'.tb-vec input[aria-label="Y"]',z:'.tb-vec input[aria-label="Z"]',
  yaw:'input.tb-num[aria-label="Turn"]',width:'input.tb-num[aria-label="Width"]',
  length:'[data-tb="prop:length"] input.tb-num',
};
async function select(...ids){
  await ev(ids=>{
    const e=app.editor;
    e.setTool('select');
    e.setSelection(ids.map(i=>e.store.parts[i].id));
    e.update(.05);e.ui.renderPanel();
  },ids);
  await field(ids.length===1&&ids[0]===0?selector.width:selector.length);
}
const get=()=>ev(()=>app.editor.selectedParts());
async function check(name,expected){
  const input=await field(selector[name]);
  const value=await input.evaluate(el=>el.value);
  assert.equal(value,String(expected),name+' showed '+value+' instead of '+expected);
  return input;
}
async function type(name,initial,text,key='Enter'){
  await check(name,initial);
  await ev(s=>{
    const el=document.querySelector(s);
    el.scrollIntoView({block:'center'});el.focus();el.select();
  },selector[name]);
  await pg.keyboard.type(text);
  assert.equal(await ev(()=>document.activeElement.value),text);
  await pg.keyboard.press(key);
}
async function layout(keys) {
  const result=await ev((selectors,keys)=>keys.map(key=>{
    const el=document.querySelector(selectors[key]), r=el.closest('.tb-row');
    return [key,el.value,el.clientWidth,el.scrollWidth,Math.max(0,r.scrollWidth-r.clientWidth)];
  }),selector,keys);
  console.log('Fields · value / client px / scroll px / row overflow',JSON.stringify(result));
  for(const [key,,width,scroll,extra] of result)assert(width>0&&scroll<=width+1&&extra<=1,key+' did not fit');
}
try {
  console.log('Offline browser',await b.version());
  await pg.setOfflineMode(true);await pg.setViewport({width:1200,height:800});
  await pg.goto(pathToFileURL(file).href+'?notitle',{timeout:180000});
  await wait(()=>!!window.app?.editor);
  await pg.keyboard.press('Escape');
  await ev(()=>{
    app.renderer.setAnimationLoop(null);
    const ed=app.editor;
    ed.replaceLevel({version:1,name:'Inspector precision',parts:[],settings:{}},'Open QA fixture');
    ed.addParts([
      {type:'block',pos:[-25.125,.125,37.015],scale:[1.625,2.12,1.25],rot:0,yaw:37.125,props:{}},
      {type:'glass_tube',pos:[25.375,.0049,-3.125],scale:[1,1,1],rot:1,yaw:-1.2345,props:{length:19.125}},
      {type:'glass_tube',pos:[-1.45,.32,11],scale:[1,1,1],rot:0,yaw:0,props:{length:84}},
    ],'Precision and legacy values');
    ed.frameLevel(true);ed.update(.05);app.renderer.render(app.scene,app.camera);
  });
  const before=await ev(()=>app.store.toJSON().parts);
  await select(0);
  for(const [k,v] of Object.entries({x:-25.125,y:.125,z:37.015,yaw:37.125,width:1.625}))await check(k,v);
  await layout(['x','y','z','yaw','width']);
  await shot('transform');
  await select(1);
  await check('length','19.125');await check('yaw','-1.2345');
  await layout(['x','y','z','yaw','length']);
  await select(2);
  await check('length','84');
  assert(await ev(()=>document.body.innerText.includes('Ring spacing · 24 m')));
  await type('length','84','8','Escape');
  assert.deepEqual(await ev(()=>app.store.toJSON().parts),before);
  console.log('PASS off-step transforms, spacing and legacy 84 m unchanged after selection and Escape');
  await type('length','84','72');
  assert.equal((await get())[0].props.length,24);
  await select(2);await check('length','24');
  await ev(()=>app.editor.history.undo());
  assert.equal((await get())[0].props.length,84);
  await select(1);
  await type('length','19.125','+=25cm');
  assert.equal((await get())[0].props.length,19.375);
  await select(1);await check('length','19.375');
  await select(0);
  await type('x','-25.125','+=1mm');assert.equal((await get())[0].pos[0],-25.124);
  await select(0);await check('x','-25.124');
  await type('yaw','37.125','12.3456');assert.equal((await get())[0].yaw,12.3456);
  await select(0);await check('yaw','12.3456');
  await type('width','1.625','162.65%');assert.equal((await get())[0].scale[0],1.6265);
  await select(0);await check('width','1.6265');
  await layout(['x','y','z','yaw','width']);
  console.log('PASS strict range, undo, relative cm/mm, yaw and scale %');
  await select(1,2);
  await type('length','','18.125');
  assert.deepEqual((await get()).map(q=>q.props.length),[18.125,18.125]);
  await ev(()=>app.editor.history.undo());
  assert.deepEqual((await get()).map(q=>q.props.length),[19.375,84]);
  console.log('PASS mixed selection, common length and undo');
  // A distant, unrelated dock must not default to making a large bridge.
  await ev(()=>{
    const ed=app.editor;
    ed.replaceLevel({version:1,name:'Long gap',parts:[],settings:{}},'Open QA fixture');
    const parts=[0,48004].map((z,i)=>({type:'glass_mouth',pos:[0,0,z],scale:[1,1,1],rot:i*2,yaw:0,props:{}}));
    const [a]=ed.addParts(parts,'Far docks');ed.setSelection([a.id]);ed.ui.renderPanel();
  });
  const size=await field('select[aria-label="Forward length"]');
  assert.equal(await size.evaluate(e=>e.value),'4');
  await size.select('fit');
  const plan=await ev(()=>document.body.innerText);
  assert(plan.includes('2000 sections × 24 m')&&plan.includes('Add 2000 sections at forward'));
  assert.equal(await ev(()=>app.store.parts.length),2);
  assert.deepEqual(errors,[]);
  console.log('PASS 48 km fit available only by choice, count shown before action. No bulk add issued');
} catch(e) {
  console.log('ERRORS',e.stack,errors);
  console.log('Labels',await ev(()=>[...document.querySelectorAll('.tb-props input.tb-num,.tb-vec input')].map(el=>[el.getAttribute('aria-label'),el.value])));
  console.log('Page',(await ev(()=>document.body.innerText)).slice(-800));
  await shot('failure');throw e;
} finally {await b.close();}
