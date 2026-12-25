// Modal ownership and asynchronous native pointer-lock events. Simulate the
// browser refusing a capture, granting it later, and issuing a real Escape.
import assert from 'node:assert/strict';
const el=()=>Object.assign(new EventTarget(),{setAttribute(){},append(){},style:{},dataset:{},remove(){this.removed=true}});
const canvas=el(),els=[];
globalThis.window=el();
globalThis.document=Object.assign(el(),{
  body:el(),head:el(),createElement:()=>{const x=el();els.push(x);return x},getElementById:()=>null,
  hasFocus:()=>focused,
  exitPointerLock(){queueMicrotask(()=>change(null))},
});
function change(v){document.pointerLockElement=v;document.dispatchEvent(new Event('pointerlockchange'))}
const flush=()=>new Promise(r=>setImmediate(r));
let requests=0,pauses=0,accept=true,want=true,playing=true,focused=true;
const resolve=[];
canvas.requestPointerLock=()=>{
 requests++;
 if(!accept)return Promise.reject(new Error('needs activation'));
 return new Promise(r=>resolve.push(()=>{change(canvas);r()}));
};
const ui=await import('../../src/input/uiStack.js');
ui.configureUi({canvas:()=>canvas,wantLock:()=>want,inPlay:()=>playing,pause:()=>pauses++});
const hints=()=>els.filter(x=>x.className==='tb-resume'&&!x.removed).length;
let passed=0,failed=0;
async function reset(){
 ui._resetUi();requests=pauses=0;want=playing=accept=focused=true;change(canvas);await flush();
}
async function test(name,fn){
 try{await reset();await fn();console.log('PASS',name);passed++}
 catch(e){failed++;console.error('FAIL',name,e.message)}
 finally{while(resolve.length)resolve.shift()();await flush()}
}
// A window over play keeps the captured mouse (cursor.js draws a cursor). These tests need it lost meanwhile: another program came to
// the front, which must close nothing.
async function withOverlay(){
 const x=ui.openModal('talk');await flush();assert(ui.locked());assert.equal(pauses,0);
 focused=false;change(null);focused=true;await flush();assert(x.open);assert.equal(pauses,0);
 return x;
}
async function denied(){
 const x=await withOverlay();accept=false;x.close();await flush();assert(ui.hintOpen());assert.equal(hints(),1);
 assert(ui.blocksInput()&&ui.pausesSim());assert.equal(pauses,0);
}
await test('Replay click and automatic recapture share one native request',async()=>{
 const x=await withOverlay();x.close();const p=ui.requestLock();await flush();
 assert.equal(requests,1);resolve.shift()();assert(await p);await flush();
 assert(!ui.anyOpen());assert.equal(pauses,0);assert(ui.locked());
});
await test('refused capture yields completely to the next menu then restores',async()=>{
 await denied();const q=ui.openModal('game-levelclear');await flush();
 assert.equal(hints(),0);assert(!ui.hintOpen());assert.deepEqual(ui.uiState().stack.map(x=>x.id),['game-levelclear']);
 assert(!ui.pausesSim());assert(ui.wantsPointer());assert.equal(await ui.requestLock(),false);
 accept=true;q.close();await flush();
 assert.equal(requests,2);resolve.shift()();await flush();assert(ui.locked());assert(!ui.anyOpen());
});
await test('a live panel switching from play to cursor also takes ownership',async()=>{
 await denied();const q=ui.openModal('map',{pointer:false});q.set({pointer:true});await flush();
 assert(!ui.hintOpen());assert(!hints());assert.equal(ui.top().id,'map');playing=false;q.close();await flush();
});
await test('late denial cannot put a resume screen over a finished level',async()=>{
 const x=await withOverlay();accept=false;x.close();await Promise.resolve();want=false;await flush();
 assert(!ui.hintOpen());assert(!ui.anyOpen());
});
await test('windows opening and closing never give the mouse back or ask for it',async()=>{
 for(const id of ['pause','shop','talk','map']){const x=ui.openModal(id),y=ui.openModal(id+'-inner');await flush();assert(ui.locked());y.close();await flush();x.close();await flush();}
 assert(ui.locked());assert.equal(requests,0);assert.equal(pauses,0);assert(!ui.hintOpen());
});
await test('the browser\'s Esc under a window closes that window only and offers to resume at once',async()=>{
 let closed=0;const x=ui.openModal('shop',{back:()=>{closed++;x.close()}});await flush();accept=false;change(null);await flush();
 assert.equal(closed,1);assert.equal(pauses,0);assert(ui.hintOpen());
});
await test('a late native grant while reading is kept, not asked for twice',async()=>{
 const x=await withOverlay();x.close();await flush();assert.equal(requests,1);
 const y=ui.openModal('shop');resolve.shift()();await flush();
 assert(ui.locked());assert.equal(pauses,0);assert(y.open);
 y.close();await flush();assert.equal(requests,1);assert(ui.locked());
});
await test('a genuine unexpected unlock still pauses once',async()=>{
 change(null);assert.equal(pauses,1);assert(!ui.hintOpen());
});
await test('two-hand play has no forced recapture after changing in a panel',async()=>{
 const x=await withOverlay();want=false;x.close();await flush();assert(!ui.anyOpen());assert.equal(requests,0);
});
console.log('Lock lifecycle',passed,'passed,',failed,'failed');if(failed)process.exitCode=1;
