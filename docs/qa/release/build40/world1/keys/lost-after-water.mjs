import path from 'node:path';
const use=f=>import(path.resolve(f));
const {makeWorld,silence}=await use('dev/qa/lib.mjs');
const {installKeyState,sweep,downCodes}=await use('src/input/keyState.js');
const {world}=await use('src/games/unboxing/w1/index.js');
const win=globalThis.window=new EventTarget();
installKeyState(win,new EventTarget());
function key(type,code,repeat=false){
 const w=code==='KeyW';
 const e=Object.assign(new Event(type,{cancelable:true}),{code,key:w?'w':' ',keyCode:w?87:32,repeat,location:0,
  shiftKey:false,metaKey:false,altKey:false,ctrlKey:false});
 win.dispatchEvent(e);
}
for(const mode of ['normal','silent','silent then blur','later repeats then silent']){
 let w;const q=silence();
 try {w=await makeWorld(world.levels['w1-c3'])}finally{q.restore()}
 try{
  const p=w.player,i=w.input,step=n=>{for(let j=0;j<n;j++)w.update(1/60)};
  step(25);p.teleport([-5,-.5,50],0);step(30);
  const swim=i.context==='swim';key('keydown','KeyW');
  for(let j=0;j<90;j++){
   if(j>24&&j%3===0&&(j<50||j>70&&mode==='later repeats then silent'))key('keydown','KeyW',true);
   if(j===50||j===60)key(j===50?'keydown':'keyup','Space');
   step(1);
  }
  const exited=i.context==='foot'&&p.pos.z>54;
  if(mode==='normal')key('keyup','KeyW');
  if(mode==='silent then blur')win.dispatchEvent(new Event('blur'));
  sweep(performance.now()+60000);
  step(24);const from=p.pos.clone();step(60);
  console.log(JSON.stringify({mode,swim,exited,driftM:+p.pos.distanceTo(from).toFixed(3),keys:downCodes(),map:[...i._keys.keys()],move:i.move,state:p.state}));
 }finally{w.dispose()}
}
process.exit(0)
