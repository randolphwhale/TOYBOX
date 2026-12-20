// Incomplete key releases and focus changes at a water exit. Exercise browser
// event shapes through the installed tracker. The canal uses unmodified input,
// world simulation and an initial placement to isolate the reported transition.
import {finish,log,makeWorld,silence} from './lib.mjs';
import {installKeyState,releaseAll,sweep,downCodes,subscribe} from '../../src/input/keyState.js';
import {Input} from '../../src/play/Input.js';
import {openModal} from '../../src/input/uiStack.js';
import {world as sunny} from '../../src/games/unboxing/w1/index.js';

const errors=[];
let n=0;
function check(name,ok,detail=''){
  n++;
  log(ok?'ok':'FAIL',name,detail);
  if(!ok)errors.push(name+' '+detail);
}
function emit(target,name,data={}){
  const event=Object.assign(new Event(name,{cancelable:true}),data);
  target.dispatchEvent(event);
}
const win=globalThis.window=new EventTarget(),doc=new EventTarget();
let focus=false,throws=false;
doc.hidden=false;
doc.hasFocus=()=>{if(throws)throw new Error('document policy');return focus};
installKeyState(win,doc);
const key=(pressed,code,key,keyCode,extra={})=>emit(win,pressed?'keydown':'keyup',
  {code,key,keyCode,location:0,shiftKey:false,ctrlKey:false,altKey:false,metaKey:false,...extra});
const wDown=()=>key(true,'KeyW','w',87),wUp=()=>key(false,'KeyW','w',87);
const jump=()=>{key(true,'Space',' ',32);key(false,'Space',' ',32)};
const repeatW=()=>{for(let k=0;k<4;k++)key(true,'KeyW','w',87,{repeat:true})};
const fresh=()=>{releaseAll('test');const i=new Input(null);i.poll();return i};
const result=(i)=>JSON.stringify({keys:downCodes(),move:i.move});
const same=(i,...codes)=>{i.poll();return [downCodes(),[...i._keys.keys()]].every(a=>a.length===codes.length&&a.every(c=>codes.includes(c)))};
function test(name,fn){
  const i=fresh();
  try {check(name,fn(i),result(i))}
  finally {throws=false;focus=true;doc.hidden=false;i.dispose()}
}

test('background document that never reported focus',i=>{
  wDown();i.poll();return i.move.z===1&&same(i,'KeyW');
});
test('focus method unavailable',i=>{
  throws=true;wDown();return same(i,'KeyW')&&i.move.z===1;
});
test('uninterrupted long hold without repeat',i=>{
  wDown();sweep(performance.now()+60000);return same(i,'KeyW')&&i.move.z===1;
});
test('hold forward across jump with no later repeats',i=>{
  wDown();repeatW();jump();sweep(performance.now()+60000);return same(i,'KeyW')&&i.move.z===1;
});
test('diagonal and jump without later repeats',i=>{
  wDown();repeatW();key(true,'KeyD','d',68);jump();sweep(performance.now()+60000);
  const both=same(i,'KeyW','KeyD')&&i.move.z>.7&&i.move.x>.7;
  key(false,'KeyD','d',68);return both&&same(i,'KeyW')&&i.move.z===1;
});
test('partial up by character after jump',i=>{
  wDown();jump();key(false,'','w',0);return same(i)&&i.move.z===0;
});
test('partial up with Unidentified and changed case',i=>{
  wDown();jump();key(false,'Unidentified','W',87);return same(i)&&i.move.z===0;
});
test('partial up by legacy keyCode',i=>{
  wDown();jump();key(false,'','',87);return same(i)&&i.move.z===0;
});
test('partial up by legacy which on a different layout',i=>{
  key(true,'KeyW','z',90);jump();key(false,'','',0,{which:90});return same(i)&&i.move.z===0;
});
test('partial up by original character on a different layout',i=>{
  key(true,'KeyW','z',90);key(true,'KeyZ','w',87);key(false,'','z',0);
  return same(i,'KeyZ')&&i.move.z===0;
});
test('position distinguishes two keys with the same character',i=>{
  key(true,'Enter','Enter',13);key(true,'NumpadEnter','Enter',13,{location:3});
  key(false,'','Enter',13,{location:3});return same(i,'Enter');
});
test('unknown location with two candidates stays ambiguous',i=>{
  key(true,'Enter','Enter',13);key(true,'NumpadEnter','Enter',13,{location:3});
  key(false,'','Enter',13,{location:undefined});return same(i,'Enter','NumpadEnter');
});
test('conflicting legacy and character do not guess',i=>{
  wDown();key(true,'KeyD','d',68);key(false,'','w',68);return same(i,'KeyW','KeyD');
});
test('release at a different position does not guess',i=>{
  key(true,'Enter','Enter',13);key(false,'','Enter',13,{location:3});return same(i,'Enter');
});
test('unknown IME release has no matching identity',i=>{
  wDown();key(false,'Unidentified','Process',229);return same(i,'KeyW');
});
test('canonical physical code always wins',i=>{
  wDown();key(true,'KeyD','d',68);key(false,'KeyD','w',87);return same(i,'KeyW');
});
test('partial release reaches menu and live input subscribers',i=>{
  const ups=[];
  const stop=subscribe(e=>{if(e.type==='up')ups.push(e.code)});
  try{wDown();key(false,'','w',87);return same(i)&&ups.join()==='KeyW'}finally{stop()}
});
for(const [name,leave] of [
  ['blur',()=>emit(win,'blur')],['freeze',()=>emit(doc,'freeze')],
  ['pagehide',()=>emit(win,'pagehide')],['focus without blur',()=>emit(win,'focus')],
  ['focus lost without blur',()=>{focus=false}],['hidden without event',()=>{doc.hidden=true}]
])test(name+' clears keyboard, pending tap and mouse',i=>{
  i.testPointerLock=true;wDown();repeatW();jump();i.simulateMouse(0,true);i.simulateMouseMove(23,-3);leave();
  const ok=same(i)&&!i.jump.pressed&&!i.attack.held&&!i.attack.pressed&&!i.look.dx&&!i.move.z;
  focus=true;doc.hidden=false;i.poll();repeatW();
  const stale=same(i)&&!i.move.z;
  wDown();return ok&&stale&&same(i,'KeyW')&&i.move.z===1;
});
for(const [name,reset] of [
  ['retry',i=>i.resetForSpawn()],['blur',()=>emit(win,'blur')],
  ['disabled',i=>{i.enabled=false}],['modal',()=>openModal('qa-handoff',{pointer:false})]
])test(name+' drops pending replay frame',i=>{
  i.feed([.8,.2,1,3,4,1]);const m=reset(i);
  try{i.poll();return !i.move.x&&!i.move.z&&!i.look.dx&&!i.jump.held&&!i.jump.pressed}
  finally{m?.close?.()}
});
test('single replay frame ends at the next poll',i=>{
  i.feed([.8,.2,1,3,4,1]);i.poll();const live=i.move.x===.8&&i.jump.held&&i.look.dx===3;
  i.clearEdges();i.poll();return live&&!i.move.x&&!i.move.z&&!i.jump.held&&!i.look.dx;
});

for(const [name,leave] of [
  ['ordinary keyup',wUp],['partial character keyup',()=>key(false,'','w',87)],
  ['focus lost without blur',()=>{focus=false}],['hold across jump',()=>{}]
]){
  let w;const q=silence();try{w=await makeWorld(sunny.levels['w1-c3'])}finally{q.restore()}
  try{
    const p=w.player,i=w.input,step=n=>{for(let k=0;k<n;k++)w.update(1/60)};
    step(25);p.teleport([-5,-.5,50],0);step(30);
    const swimming=i.context==='swim';wDown();
    for(let j=0;j<90;j++){
      if(j>24&&j%3===0&&j<50)key(true,'KeyW','w',87,{repeat:true});
      if(j===50||j===60)key(j===50,'Space',' ',32);
      step(1);
    }
    const land=i.context==='foot'&&p.pos.z>54&&p.state==='run';
    leave();sweep(performance.now()+60000);
    step(24);const last=p.pos.clone();step(60);
    const drift=last.distanceTo(p.pos);
    const expected=name==='hold across jump'?i.move.z===1&&drift>3:i.move.z===0&&drift<.02&&p.state==='idle';
    check('Kickabout Canal '+name,swimming&&land&&expected,'last second '+drift.toFixed(3)+' m '+result(i));
  }finally{focus=true;w.dispose()}
}
finish({name:'input40_handoff',status:errors.length?'FAIL':'PASS',summary:(n-errors.length)+'/'+n+' handoff scenarios',offenders:errors});
process.exit(process.exitCode);
