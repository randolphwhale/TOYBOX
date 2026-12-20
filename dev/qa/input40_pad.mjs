// Analog stick handoff after keyboard play, menus and device changes.
// Controller samples are simulated. The movement path is the normal Input poll.
import {finish,log,makeWorld,silence} from './lib.mjs';
import {installKeyState} from '../../src/input/keyState.js';
import {Input} from '../../src/play/Input.js';
import {openModal} from '../../src/input/uiStack.js';
import {world as sunny} from '../../src/games/unboxing/w1/index.js';

const win=globalThis.window=new EventTarget();
installKeyState(win,null);
function pad(index=0,id='One'){
  return {index,id,connected:true,mapping:'standard',axes:[0,0,0,0],
    buttons:Array.from({length:17},()=>({pressed:false,value:0}))};
}
const errors=[];
let n=0;
function check(name,ok,detail=''){
  n++;
  log(ok?'ok':'FAIL',name,detail);
  if(!ok)errors.push(name+' '+detail);
}
function test(name,work){
  const i=new Input(null);
  let p=pad();
  i._readPad=()=>p;
  function sample(x=0,y=0,rx=0,ry=0){
    if(p)p.axes=[x,y,rx,ry];
    i.clearEdges();
    i.poll(1/60);
    return {x:i.move.x,z:i.move.z,yaw:i.lookPad.x,pitch:i.lookPad.y,tap:i.moveTap.x};
  }
  try{check(name,work({i,p,sample,replace:o=>{p=o}}),
    JSON.stringify({move:i.move,orbit:i.lookPad,tap:i.moveTap}))}
  finally{i.dispose()}
}
function still(s){return !s.x&&!s.z&&!s.yaw&&!s.pitch&&!s.tap}
test('off-center on connection',({sample})=>still(sample(1,0,.75))&&still(sample(.8,0,.65)));
test('center then slow pad-only walk',({sample})=>still(sample())&&sample(.22).x>0);
test('normal analog movement and orbit',({sample})=>{
  sample();const s=sample(.7,-.7,.5,-.5);
  return s.x>.6&&s.z>.6&&s.yaw>.1&&s.pitch<-.1;
});
test('keyboard move then a small stick drift',({i,sample})=>{
  sample();i.simulateKey('KeyW',true);
  const walking=sample().z===1;
  i.simulateKey('KeyW',false);
  return walking&&still(sample(.35))&&still(sample(.29,-.14));
});
test('diagonal keyboard then a deliberate pad movement and fine control',({i,sample})=>{
  sample();i.simulateKey('KeyW',true);i.simulateKey('KeyD',true);
  const s=sample();i.simulateKey('KeyW',false);i.simulateKey('KeyD',false);
  const go=sample(.7,0);
  return s.z>.7&&s.x>.7&&go.x>.6&&go.tap===1&&sample(.23).x>0;
});
test('fine control after a button signals the switch',({i,p,sample})=>{
  sample();i.simulateKey('KeyW',true);sample();i.simulateKey('KeyW',false);
  p.buttons[0].pressed=true;sample();p.buttons[0].pressed=false;
  return sample(.23).x>0;
});
test('keyboard wins until a deflected stick returns to center',({i,sample})=>{
  sample();sample(1);i.simulateKey('KeyA',true);
  const left=sample(1).x===-1;i.simulateKey('KeyA',false);
  return left&&still(sample(1))&&still(sample())&&sample(1).x===1;
});
test('two pad snapshots with the same device identity keep precision',({sample,replace})=>{
  sample();replace(pad());return sample(.22).x>0;
});
for(const [name,index,id] of [['different slot',1,'One'],['different device',0,'Two']]){
  test('direct device switch, '+name,({sample,replace})=>{
    sample();sample(-1);replace(pad(index,id));
    return still(sample(1,0,-1))&&still(sample())&&sample(1).x===1;
  });
}
test('disconnect and reconnect in the same slot between polls',({p,sample,replace})=>{
  sample();win.dispatchEvent(Object.assign(new Event('gamepaddisconnected'),{gamepad:p}));replace(pad());
  return still(sample(1,0,1))&&still(sample())&&sample(1).x===1;
});
test('unrelated disconnect leaves the live pad alone',({sample})=>{
  sample();win.dispatchEvent(Object.assign(new Event('gamepaddisconnected'),{gamepad:pad(1)}));
  return sample(1).x===1;
});
test('disconnected device no longer moves either stick',({sample,replace})=>{
  sample();sample(1,0,1);replace(null);return still(sample());
});
test('retry blocks deflected sticks until center',({i,sample})=>{
  sample();sample(1,0,1);i.resetForSpawn();
  return still(sample(.9,0,.8))&&still(sample())&&sample(1).x===1;
});
test('disabled polls cannot arm sticks',({i,sample})=>{
  sample();i.enabled=false;sample();const idle=still(sample(1,0,1));i.enabled=true;
  return idle&&still(sample(1,0,1))&&still(sample())&&sample(1).x===1;
});
test('moving the sticks in a menu does not move the player when it closes',({sample})=>{
  sample();const menu=openModal('pad-test',{pointer:false});sample();const idle=still(sample(-1,0,1));menu.close();
  return idle&&still(sample(-1,0,1))&&still(sample())&&sample(-1).x===-1;
});
test('camera stick can recenter independently of movement',({sample})=>{
  sample(1,0,1);sample(1);const s=sample(1,0,1);
  return !s.x&&s.yaw===1;
});

let w;
const q=silence();try{w=await makeWorld(sunny.levels['w1-c3'])}finally{q.restore()}
try{
  const p=w.player,i=w.input,controller=pad();
  i._readPad=()=>controller;
  const step=n=>{for(let j=0;j<n;j++)w.update(1/60)};
  step(25);p.teleport([-5,-.5,50],0);step(30);
  const swim=i.context==='swim';
  i.simulateKey('KeyW',true);step(50);i.simulateKey('Space',true);
  step(10);i.simulateKey('Space',false);step(30);
  const land=i.context==='foot'&&p.pos.z>54;
  i.simulateKey('KeyW',false);controller.axes[0]=.35;
  step(24);const a=p.pos.clone();step(60);
  const drift=a.distanceTo(p.pos);
  check('Kickabout Canal, keyboard to idle with a drifting stick',swim&&land&&p.state==='idle'&&drift<.02,'last second '+drift.toFixed(3)+' m');
  controller.axes[0]=.8;step(18);
  check('Kickabout Canal, stick takes over on a deliberate movement',i.move.x>.65&&p.pos.distanceTo(a)>.6);
}finally{w.dispose()}
finish({name:'input40_pad',status:errors.length?'FAIL':'PASS',summary:(n-errors.length)+'/'+n+' controller handoffs',offenders:errors});
process.exit(process.exitCode);
