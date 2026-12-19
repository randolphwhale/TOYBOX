// Real CameraRig projections through long glass rides and view handovers.
// These World checks use a test input source and no WebGL rendering.
import assert from 'node:assert/strict';
import {Vector3 as V} from 'three';
import {engine, makeWorld, setInput, stubInput} from './lib.mjs';
const {registry}=await engine();
await registry.ensureAll();

let seq=0, count=0;
const part=(type,pos,props={},rot=0,scale=[1,1,1])=>({id:'shot'+ ++seq,type,pos,rot,scale,yaw:0,props});
const pipe=(k,z,y=0,rot=0,t={})=>part('glass_'+k,[0,y,z],t,rot);
const side={preset:'side',side:{axis:90,flip:true,spacing:10,layers:3}};
const level=(view,pipes,spawn=-5)=>({
  version:1,name:'Lens bench',settings:{killY:-100},ext:{view},
  parts:[part('start',[0,.02,spawn]),part('block',[0,-1,0],{},0,[35,1,80]),...pipes],
});
const close=(a,b,d=.08)=>assert(Math.abs(a-b)<d,a+' expected '+b+' ±'+d);
const lens=v=>[v.kind,v.key,'layer'+(v.layer+1)].join('/');
async function test(name,c,run,fps=60) {
  const w=await makeWorld(c), p=w.player, i=stubInput(), v=w.ctx.kits.view, cam=w.camera.camera;
  i.flipView={pressed:false};setInput(w,i);
  let max=0,maxTurn=0,last=null;
  function tick(n=1) {
    for(let f=0;f<n;f++){
      w.update(1/fps);i.clearEdges();i.flipView.pressed=false;
      if(!w.pipes.ride)continue;
      assert.equal(p._holds.size,1);assert(p.isHeldBy('glass'));
      assert(!v.state().scrolling&&!w.ctx.paused);
      cam.updateMatrixWorld(true);
      const at=new V(0,.78,0);
      if(p.gravityFrame)at.applyQuaternion(p.gravityFrame.q);
      at.add(p.pos).project(cam);
      assert(Math.abs(at.z)<=1,JSON.stringify({name,frame:w.ctx.tick,at}));
      max=Math.max(max,Math.abs(at.x),Math.abs(at.y));
      if(last)maxTurn=Math.max(maxTurn,cam.quaternion.angleTo(last));
      last=cam.quaternion.clone();
    }
  }
  function ride(z=-2,y=.02) {
    p.pos.set(0,y,z);p.vel.set(0,0,0);
    tick();assert(w.pipes.ride);
  }
  function finish(){
    for(let k=0;k<fps*12&&w.pipes.ride;k++)tick();
    assert(!w.pipes.ride&&!p.held&&!p.dead);
  }
  try{
    tick(fps);
    run({w,p,v,i,tick,ride,finish});
    assert(max<.85);assert(maxTurn<.4);
    console.log('PASS',name,lens(v),'peak',max.toFixed(3),'turn°',Math.round(maxTurn*180/Math.PI),'end',p.pos.toArray().map(n=>+n.toFixed(2)).join(','));
    count++;
  }catch(e){console.error('FAIL',name,lens(v),p.pos.toArray());throw e;}
  finally{w.dispose();}
}

for(const speed of [8,24,90])for(const axis of [90,-90,0]){
  const view=structuredClone(side);view.side.axis=axis;
  const c=level(view,[pipe('mouth',0,0,0,{speed}),pipe('tube',14,0,0,{length:24}),pipe('tube',38,0,0,{length:24}),pipe('mouth',52,0,2,{mode:'exit'})]);
  if(speed===90)for(const p of c.parts.slice(2))p.props.playRate=2;
  await test('56m '+axis+'° at '+speed,c,({p,v,ride,finish,tick})=>{
    assert(v.aimActive());ride();assert(!v.aimActive());finish();assert(p.pos.z>54);tick(25);assert(v.aimActive());
  },speed===24?30:60);
}

for(const speed of [24,90])for(const down of [false,true])for(const preset of ['side','top','first','free']){
  const view=preset==='side'?side:{preset};
  const c=level(view,[
    pipe('mouth',0,0,0,{speed}),pipe('rise',4),
    pipe('shaft',4,14,0,{length:24}),pipe('drop',4,28),pipe('mouth',8,28,2,{speed}),
  ]);
  if(speed===90)for(const p of c.parts.slice(2))p.props.playRate=2;
  await test(preset+' shaft '+(down?'down':'up')+' at '+speed,c,({p,ride,finish,tick})=>{
    if(down){p.pos.set(0,28.02,12);tick(30);ride(10,28.02);}else ride();
    finish();assert(down?p.pos.y<1:p.pos.y>28);
  });
}

for(const camera of ['angled','side'])for(const transition of ['flip','scroll','cut']){
  const c=level({preset:'rooms'},[
    part('vw_room_zone',[0,0,-3],{name:'A',camera,transition}),part('vw_room_zone',[0,0,11],{name:'B',camera,transition}),
    pipe('mouth',0,0,0,{speed:24}),pipe('tube',4),pipe('mouth',8,0,2,{mode:'exit'}),
  ]);
  await test('rooms '+camera+' '+transition,c,({v,p,ride,finish})=>{
    assert.equal(v.room.name,'A');
    ride();finish();assert.equal(v.room.name,'B');
    assert.equal(v.stats.transitions,1);assert(p.pos.z>10);
  });
}

for(const mode of ['land','both','open','outside','excursion','forced-top','forced-first']){
  const c=level(side,[pipe('mouth',-7,0,2),pipe('mouth',-11,0,0,{mode:'exit'})],-3);
  if(mode==='open')c.parts.pop();
  if(mode==='both')c.parts.at(-1).props.mode='both';
  if(mode==='outside')c.ext={view:{preset:'side',side:{...side.side,spacing:7}}};
  await test('layer '+mode,c,({w,p,v,i,tick,ride,finish})=>{
    const events=[];
    const fire=w.ctx.rules.fire.bind(w.ctx.rules);
    w.ctx.rules.fire=(key,data)=>{if(key==='layerChanged')events.push(data);return fire(key,data);};
    if(mode==='excursion'||mode.startsWith('forced')){
      i.flipView.pressed=true;tick(30);assert.equal(v.key,'excursion');
    }
    ride(-5);
    if(mode.startsWith('forced')){tick(20);v.setView(mode.slice(7));}
    finish();
    if(mode==='excursion'){assert.equal(v.key,'excursion');i.flipView.pressed=true;}
    tick(120);
    if(mode==='land'||mode==='both'){
      assert.equal(v.layer,1);close(p.pos.z,-13);
      assert.deepEqual(events,[{group:'2',value:'2'}]);
    }else{
      assert.equal(v.layer,0);assert.deepEqual(events,[]);
      if(mode.startsWith('forced'))assert.equal(v.key,mode.slice(7));
      else{assert.equal(v.key,'side');close(p.pos.z,-3);}
    }
    assert(!v.state().layerAnim&&!p.held&&!w.pipes.ride);
  });
}
for(const direction of ['up','front','back','left','right','down'])for(const preset of ['side','top','free','first']){
 const c=level(preset==='side'?side:{preset},[
   pipe('mouth',0,0,0,{speed:18}),pipe('tube',14,0,0,{length:24}),pipe('tube',38,0,0,{length:24}),pipe('mouth',52,0,2,{mode:'exit'}),
   part('gravity_field',[0,-4,28],{direction:'down',signal:'X',override:direction},0,[8,6,12]),
 ]);
 await test('switched '+direction+' '+preset,c,({w,p,ride,finish,tick})=>{
   ride();tick(15);w.signals.set('X',true);finish();assert(p.pos.z>53);
 });
}
console.log('PASS',count,'camera scenarios');
