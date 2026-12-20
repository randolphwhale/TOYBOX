// Normal Input polling, device simulation, equipment, spells, style and Pals.
import assert from 'node:assert/strict';
import {test,finish,part,bat,racket} from './core.mjs';
import {setFamily,glyphInfo} from '../../../src/input/glyphs.js';

const settings=(id,first,deck,style='off')=>({
 version:1,name:'Return controls',
 settings:{hero:'pip',style,...(deck?{spellMode:'deck',startDeck:['realm_heal','spring_leap'],handSize:2}:{})},
 ext:first?{view:{preset:'first'}}:{},
 parts:[part('start',[0,.1,0]),part('block',[0,-2,0],[30,2,30]),part('gear_'+id,[0,.1,0])]
});
const profiles={kbm:[0,2,'Backquote'],keys:['Slash','Period','Backslash'],keysIJKL:['KeyH','Semicolon','Backslash']};
const run=(label,profile,fn,{id=bat,first=true,deck=false,style='off',mode}={})=>{
 const [attack,aim,bunt]=profiles[profile];
 const setup=w=>{
  setFamily(profile==='kbm'?'km':'th');
  if(mode)w.input.bindings.setOpt('aimMode',mode);
 };
 return test(profile+' '+label,id,o=>{
  const {i,c,f,tick,events}=o;
  if(first){f.pitch=f.yaw=0;tick(3);}
  assert.equal(!!c.spells?.deck?.length,deck);
  const press=(code,held=true)=>typeof code==='number'?i.simulateMouse(code,held):i.simulateKey(code,held);
  const tap=code=>{press(code);press(code,false);};
  const count=name=>events.filter(e=>e.name===name).length;
  fn({...o,press,tap,count,attack,aim,bunt});
  assert.equal(count('spellCast'),0,'unexpected cast');
 },{first,profile,level:settings(id,first,deck,style),setup});
};
for(const profile of Object.keys(profiles)){
 for(const first of [false,true])for(const deck of [false,true]){
  const key=(first?'eye':'free')+(deck?' deck':' plain');
  await run(key+' bunt',profile,({i,c,lo,bunt,tap,tick,count,fire,p,dummy})=>{
   const pos=p.pos.clone(),s=fire(dummy(),{z:1.35,t:0});
   tap(bunt);tick(15);
   assert.equal(count('weaponSpecial'),1,'no bunt');
   assert.equal(count('batted'),1,'bunt did not return the shot');
   assert(s.owner===p);assert.equal(lo.reloadT,0);assert(!lo.aiming);
   assert(!lo.holding&&!lo._useHold&&!i.whistle.held&&p.pos.distanceTo(pos)<.18,'other action');
   assert.equal(c.spells?.selected??0,0);
  },{first,deck});
  await run(key+' steer',profile,({lo,aim,attack,tap,press,tick,count,dummy,p,fire})=>{
   if(profile==='kbm')press(aim);else tap(aim);
   tick(19);assert(lo.aiming,'no aim');
   const sender=dummy(3,7),centre=dummy(),s=fire(sender,{t:.13});
   tap(attack);tick(14);
   if(profile==='kbm')press(aim,false);else tap(aim);
   tick(25);assert(!lo.aiming,'stuck aim');
   assert.equal(count('weaponSpecial'),0,'uncommanded bunt');assert.equal(count('batted'),1);
   assert(s.owner===p);
   if(first)assert(centre.tape.length&&!sender.tape.length,'missed centre');
  },{first,deck});
 }
 await run('toggle aim on and off without bunt',profile,({tap,tick,aim,lo,count})=>{
  tap(aim);tick(3);tap(aim);tick(2);
  assert.equal(count('weaponSpecial'),0);assert(!lo.aiming);
 },{mode:'toggle'});
 await run('hold mode tap bunt',profile,({tap,tick,aim,lo,count})=>{
  tap(aim);tick(3);
  assert.equal(count('weaponSpecial'),1);assert(!lo.aiming);
 },{mode:'hold'});
 await run('same poll Aim and Attack',profile,({tap,tick,aim,attack,count,dummy,fire,p,c})=>{
  c.style.gain(990,'setup');assert(c.style.pips>0);
  const e=dummy(3,7),centre=dummy(),s=fire(e,{t:.13});tap(aim);tap(attack);tick(39);
  assert.equal(count('weaponSpecial'),0);assert.equal(count('flourish'),0,'spent a pip');
  assert(s.owner===p&&centre.tape.length&&!e.tape.length,'shot not steered');
 },{style:'full'});
 await run('hold Attack before Aim for a flourish',profile,({tap,press,tick,aim,attack,count,c})=>{
  c.style.gain(990,'setup');assert(c.style.pips>0);
  press(attack);tick(36);tap(aim);tick(4);press(attack,false);tick(35);
  assert.equal(count('weaponSpecial'),0);assert.equal(count('flourish'),1,'missed flourish');
  assert.equal(count('weaponSwing'),1,'expected just the initial swing');
 },{style:'full',deck:true});
 await run('remapped bunt',profile,({i,bunt,tap,tick,count})=>{
  const slot=profile==='kbm'?'a':'b';
  assert(i.bindings.assign('reload','KeyB',{slot}).ok);
  assert.equal(glyphInfo('reload').code,'KeyB');
  tap(bunt);tick(3);assert.equal(count('weaponSpecial'),0,'stale key');
  tap('KeyB');tick();assert.equal(count('weaponSpecial'),1);
 });
 await run('recover after stun',profile,({p,press,tap,attack,bunt,tick,count})=>{
  press(attack);tick(41);assert(p.stun(.4));tick(4);
  press(attack,false);tap(bunt);tick(27);
  assert.equal(count('weaponSwing'),1,'drive leaked through stun');
  assert.equal(count('weaponSpecial'),0,'bunt leaked through stun');
  tap(bunt);tick();assert.equal(count('weaponSpecial'),1);
 });
 await run('cooldown and priority',profile,({attack,bunt,tap,tick,count})=>{
  tap(attack);tap(bunt);tick();tap(bunt);tick(2);
  assert.equal(count('weaponSpecial'),0,'bunt interrupted swing');
  tick(33);tap(bunt);tick();tap(bunt);tick(3);
  assert.equal(count('weaponSpecial'),1,'repeat ignored recovery');
  tick(30);tap(bunt);tick();assert.equal(count('weaponSpecial'),2);
 });
 await run('charge drives once',profile,({p,press,tick,attack,dummy,fire,count,lo})=>{
  press(attack);tick(63);
  const s=fire(dummy(),{z:1.31,speed:11});press(attack,false);tick(2);
  assert(s.owner===p);assert.equal(count('batted'),1);assert.equal(count('perfect'),1);
  assert(lo._itemSwing?.heavy,'no first-person follow through');
 },{id:racket});
}
for(const first of [false,true]){
 await run('standard pad '+(first?'eye':'free'),'kbm',({i,c,tick,count})=>{
  const pad={connected:true,axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0}))};
  i._readPad=()=>pad;tick(4);
  const tap=k=>{pad.buttons[k].pressed=true;tick(2);pad.buttons[k].pressed=false;tick(2);};
  tap(13);assert.equal(count('weaponSpecial'),first?1:0);
  assert.equal(c.spells.selected,0);tick(21);
  tap(6);assert.equal(count('weaponSpecial'),first?2:1);
  assert(!i.whistle.held);tap(15);assert.equal(c.spells.selected,1);
 },{first,deck:true});
}
for(const mode of ['line','ally','foe']){
 await run('pal '+mode,'keys',({p,c,press,tick,tap,attack,dummy,fire,count})=>{
  const e=dummy(),pal=c.pals.adopt('enemy_walker',[3,.1,0]);
  assert(pal?.isPal);tick(3);const hp=pal.hp,hearts=c.game.hearts;
  const s=fire(mode==='ally'?pal:e,{t:.14});tap(attack);tick(9);
  if(mode==='line'){
   pal.pos.set(0,0,4);pal.body.vel.set(0,0,0);pal.update=()=>{};
  }
  tick(39);
  assert.equal(count('batted'),mode==='ally'?0:1);
  assert.equal(pal.hp,hp);assert.equal(c.pals.count,1);assert.equal(c.game.hearts,hearts);
  if(mode!=='ally')assert(s.owner===p&&e.tape.length,'return consumed by Pal');
 });
}
setFamily('km');
finish();
