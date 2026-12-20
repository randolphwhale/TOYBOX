// From the real Kickabout Canal spawn, run past the pitch, swim, jump
// back onto the bank and release. Use the keyboard tracker, including
// different shapes of incomplete host events. No teleport or physics edits.
import {engine,makeWorld,seedRandom,silence} from './lib.mjs';
import {installKeyState,downCodes,sweep,releaseAll} from '../../src/input/keyState.js';
import {world} from '../../src/games/unboxing/w1/index.js';
import assert from 'node:assert/strict';
const level=world.levels['w1-c3'],{registry}=await engine();await registry.ensureFor(level);
const win=globalThis.window=new EventTarget(),doc=new EventTarget();
doc.hidden=false;doc.hasFocus=()=>true;
installKeyState(win,doc);
const seed=seedRandom(213);
const codeFor=k=>k===' '?'Space':'Key'+k.toUpperCase();
const key=(s,on=true,opts={})=>win.dispatchEvent(Object.assign(new Event(on?'keydown':'keyup',{cancelable:true}),{
  code:codeFor(s),key:s,keyCode:s.toUpperCase().charCodeAt(0),location:0,repeat:false,
  shiftKey:false,ctrlKey:false,altKey:false,metaKey:false,...opts
}));
const rep=s=>key(s,true,{repeat:true});
const scenarios=['plain','character','repeat-resumed','missed-listener','poll-failure','record-failure','blur','held','repeat-once-held'];
const failures=[];
for(const mode of scenarios){
  releaseAll('case');
  const q=silence();let w;try{w=await makeWorld(level)}finally{q.restore()}
  try{
    const {input:i,player:p}=w;
    let frame=0,swim=0,faults=0;
    const tick=n=>{
      while(n-->0){
        i.testPointerLock=true;if(frame%15===0)i.simulateMouseMove((frame/15)%2?-4:4,0);
        w.update(1/60);++frame;if(p.state==='swim')swim++;
        assert(!w._pErr&&!p.dead&&Number.isFinite(p.pos.x+p.pos.z));
      }
    };
    tick(15);key('d');tick(77);key('d',false);key('w');tick(169);key('w',false);tick(68);
    assert(i.context==='swim'&&p.pos.z>20);
    key('s');tick(25);
    for(let n=0;n<3;n++){rep('s');tick(3)}
    key(' ');tick(20);assert(p.state==='jump');
    const up=()=>key('s',false);
    if(mode==='plain')up();
    if(mode==='character')key('s',false,{code:'',keyCode:0});
    if(mode==='blur')win.dispatchEvent(new Event('blur'));
    if(mode==='missed-listener'){
      const f=i._onTracker;
      i._onTracker=e=>{if(e.code!=='KeyS')f.call(i,e)};
      up();i._onTracker=f;
    }
    if(mode.endsWith('-failure')){
      up();
      if(mode==='record-failure')w.sim.record();
      const poll=i.poll,log=console.error,expected=new Error('intentional host poll error');
      try{
        console.error=(...args)=>{if(!args.includes(expected))throw args.at(-1);++faults};
        i.poll=()=>{throw expected};tick(32);
      }finally{console.error=log;i.poll=poll}
      if(mode==='record-failure'){
        const rec=w.sim.stopRecording();
        assert(rec.frames.length===32 && rec.frames.every(row=>row.every(value=>value===0)));
      }
    }else tick(10);
    key(' ',false);
    if(mode==='repeat-resumed'||mode==='repeat-once-held')rep('s');
    // Simulate silence using the clock input of the watchdog. A platform
    // may give repeat to Space alone until the real S eventually comes up.
    if(mode!=='repeat-once-held')sweep(performance.now()+3000);
    const held=mode==='held'||mode==='repeat-once-held';
    tick(27);const settled=p.pos.clone();tick(60);
    const drift=settled.distanceTo(p.pos),at=p.pos.toArray().map(v=>+v.toFixed(3));
    console.log(JSON.stringify({mode,swim,at,drift:+drift.toFixed(4),move:i.move,state:p.state,keys:downCodes(),faults}));
    assert.equal(i.context,'foot');assert.equal(p.body.groundCollider?.owner?.part?.type,'ground_slab');
    if(mode.endsWith('-failure'))assert.equal(faults,1);
    if(held){
      assert(i.move.z===-1&&p.state==='run'&&drift>5);
      up();tick(45);
    }else{
      assert(!i.move.x&&!i.move.z&&drift<.01&&p.pos.z>15&&p.state==='idle');
      assert.equal(downCodes().length,0);
    }
    assert.equal(p.state,'idle');
    const x=p.pos.x;key('a');tick(15);key('a',false);tick(18);
    assert(Math.abs(p.pos.x-x)>.45&&p.state==='idle');
  }catch(e){console.error(mode,e);failures.push(mode)}finally{w.dispose()}
}
seed();console.log(scenarios.length-failures.length,'of',scenarios.length,failures);
assert.deepEqual(failures,[]);
