// Node World tests. No browser, pixels or human play implied. See pipeBrowser44.mjs
// for the offline editor, share round-trip and actual keyboard-driven routes.
import assert from 'node:assert/strict';
import {Vector3 as V} from 'three';
import {pipePose} from '../../src/play/pipes/pose.js';
import {glyph,onGlyphChange} from '../../src/input/glyphs.js';
import {LevelStore, minifyLevel, unminifyLevel} from '../../src/core/LevelStore.js';
import {engine, makeWorld, setInput, stubInput} from './lib.mjs';
import {glassTour, pipeDefs, pipeSockets} from '../../src/parts/glassPipes.js';
import {bridgePlan, bridgePieces, occupied, pipeOptions, pipeReport} from '../../src/editor/PipeBuilder.js';
import {opposite, coincident, connectPipes} from '../../src/parts/glassRoute.js';

const {registry} = await engine();
await registry.ensureAll();
let seq = 0, count = 0;
const part = (type, pos, props = {}, rot = 0, scale = [1,1,1]) => ({id:'pipe' + ++seq, type, pos, rot, yaw:0, scale, props});
const pipe = (kind, z, props, x = 0, rot = 0, y = 0) => part('glass_' + kind, [x,y,z], props, rot);
const level = (pieces, view) => ({
  version:1, name:'Glass Lab', settings:{killY:-60},
  parts:[part('start', [0,.02,-5]), part('block', [0,-1,4], {}, 0, [35,1,50]), ...pieces],
  ...(view ? {ext:{view}} : {}),
});
const line = (k = 'tube', props = {}, view) => level([pipe('mouth',0), pipe(k,4,props), pipe('mouth',8,{},0,2)],view);
const side = {preset:'side',side:{axis:90,flip:true,flipTime:1,layers:2,spacing:6}};
const up = p => p.gravityFrame ? new V(0,1,0).applyQuaternion(p.gravityFrame.q) : new V(0,1,0);
const mid = p => p.pos.clone().addScaledVector(up(p),p.height / 2 - .02);
const body = n => (n.e._motionTilt || n.e.object3D).children[0];
const linkCount = net => net.nodes.reduce((k,n) => k + n.ends.filter(s => s.next).length,0) / 2;
const close = (a,b,d=1e-6) => assert(Math.abs(a-b) <= d, a + ' expected ' + b + ' ±' + d);
const position = p => p.pos.toArray().map(v => +v.toFixed(3)).join(',');
async function run(label, course, check, fps = 60) {
  const w = await makeWorld(course), p = w.player, i = stubInput();
  i.flipView = {pressed:false};
  setInput(w, i);
  const tick = (n = 1) => {
    for (let t = 0; t < n; t++) {
      w.update(1/fps); i.clearEdges(); i.flipView.pressed = false;
      assert(Number.isFinite(p.pos.lengthSq()) && Number.isFinite(p.vel.lengthSq()));
      if (w.pipes?.ride) assert(p.isHeldBy('glass'));
    }
  };
  const enter = (z = -2) => {
    p.pos.set(0,.02,z); tick();
    assert(w.pipes?.ride, label + ' missed dock at ' + position(p));
  };
  const finish = (frames = fps * 8) => {
    let k = 0;
    while (w.pipes?.ride && k++ < frames) tick();
    assert(!p.isHeldBy('glass') && !w.pipes?.ride, label + ' stuck at ' + position(p));
  };
  try {
    const note = check({w,p,i,tick,enter,finish,net:w.pipes}) || '';
    console.log('PASS',label,note);
    count++;
  } catch (error) { console.error('FAIL', label, position(p)); throw error; }
  finally { w.dispose(); }
}

// Pure editor geometry, including arbitrary yaw, quarter turns and long pieces.
let options = 0;
for (const def of pipeDefs) for (const yaw of [0, 27, 91, -137]) for (const rot of [0,1,2,3]) {
  const p = part(def.id, [2.00499, 3, -7], {length:18}, rot);
  p.yaw = yaw;
  for (const s of pipeSockets(p)) {
    const choices = pipeOptions(p, s, (_,t) => t);
    assert(choices.length);
    for (const c of choices) {
      const q = c.create(12);
      const joints = pipeSockets(q).filter(t => coincident(t,s) && opposite(t,s));
      assert.equal(joints.length,1);
      assert.equal(pipeReport([p,q],p).pieces,2);
      options++;
    }
  }
}
console.log('PASS editor extension placements', options);
{
  const loop = [pipe('bend',0,{},0,3),pipe('bend',0,{},4,2),pipe('bend',4,{},4,1),pipe('bend',4)];
  const r = pipeReport(loop,loop[0]);
  assert.equal(r.loops,1); assert.equal(r.open + r.bad + r.exits + r.entrances,0);
  const a = pipe('mouth',0), b = pipe('tube',4);
  a.pos[0] = .00495; b.pos[0] = .00505;
  assert.equal(pipeReport([a,b],a).pieces,2);
  a.pos[0] = -.0049; b.pos[0] = .0049;
  assert.equal(pipeReport([a,b],a).pieces,1);
  a.pos[0] = 0; b.pos[0] = 0;
  const hidden = pipe('tube',4,{$hidden:true});
  assert.equal(pipeReport([a,b,hidden],a).pieces,2);
  assert.equal(pipeReport([a,hidden],a).disabled,1);
  const nodes = [a,b,pipe('tube',4)].map(p => ({ends:pipeSockets(p)}));
  connectPipes(nodes);
  for (const n of nodes) assert(n.ends[0].conflict && !n.ends[0].next);
  const invalid = [{ends:pipeSockets(pipe('mouth',1e20))}];
  connectPipes(invalid);
  assert(invalid[0].ends[0].conflict);
  a.pos[0] = .49999; b.pos[0] = .50001;
  assert.equal(pipeReport([a,b],a).pieces,2);
  console.log('PASS ring tolerance, hidden duplicate, ambiguous join, extreme coordinates and closed loop');
}

{
  let n = 0;
  for(const yaw of [37,-19,0,133]) for(const vertical of [false,true]) {
    for(const gap of [3,4,12.75,23.9999,24.0002,25.3,57.375,120,48001]) {
      const a=pipe(vertical?'rise':'mouth',0);
      const theta=yaw*Math.PI/180,distance=gap+4;
      const b=vertical ? pipe('drop',0,{},0,0,distance) :
        pipe('mouth',distance*Math.cos(theta),{},distance*Math.sin(theta),2);
      a.yaw=b.yaw=yaw;
      const ring=pipeSockets(a).find(t=>t.name===(vertical?'up':'forward'));
      const fit=bridgePlan(ring,pipeSockets(b));
      if (gap<4||gap>48000) {assert.equal(fit,null);continue;}
      const choice=pipeOptions(a,ring,(_,t)=>t).find(x=>x.type===(vertical?'glass_shaft':'glass_tube'));
      assert.equal(fit.count,Math.max(1,Math.ceil((gap-.001)/24)));
      const pieces=bridgePieces(choice,ring,fit);
      assert(pieces.every(p=>p.yaw===yaw&&p.props.length>=4&&p.props.length<=24));
      const parts=[a,...pieces,b];
      const restored=unminifyLevel(minifyLevel({parts})).parts;
      for(const ps of [parts,restored]){
        const report=pipeReport(ps,ps[0]);
        assert.equal(report.pieces,fit.count+2);
        assert.equal(report.open,vertical?2:0);assert.equal(report.bad+report.disabled,0);
      }
      n++;
    }
  }
  for(const kind of ['shaft','tube']) for(const length of [-3,1,4,14,24,27,84]){
    const props={length}, p=pipe(kind,0,props);
    const [a,b]=pipeSockets(p);
    close(a.at.distanceTo(b.at),Math.min(24,Math.max(4,length)));
    assert.equal(p.props.length,length);
  }
  const wide = pipe('mouth',0), far = pipe('mouth',48004,{},0,2);
  const ring = pipeSockets(wide)[0], choice = pipeOptions(wide,ring,(_,t)=>t).find(x=>x.type==='glass_tube');
  const size = bridgePlan(ring,pipeSockets(far));
  assert.equal(size.count,2000);
  const pieces = bridgePieces(choice,ring,size);
  assert.equal(pieces.length,2000);
  assert(!occupied([wide,far],pieces,ring.axis));
  assert(occupied([wide,far,pieces[1734]],pieces,ring.axis));
  for(const count of [-1,0,1.5,2001,Infinity]) assert.deepEqual(bridgePieces(choice,ring,{count,length:6}),[]);
  for(const length of [NaN,0,25]) assert.deepEqual(bridgePieces(choice,ring,{count:5,length}),[]);
  assert.equal(bridgePlan(ring,pipeSockets(pipe('mouth',Infinity,{},0,2))),null);
  console.log('PASS',n,'bridge fits before and after minified save, limits and original span semantics');
}

// Player lifecycle. A respawn must stay at the checkpoint, and unrelated
// explicit holds must retain their own position and visibility.
for (const mode of ['retry','restart','kill','pause-reset','teleport','second-holder','hide','remove','dispose','cutscene']) {
  await run(mode,line(),({w,p,i,tick,enter,net}) => {
    enter(); tick(10);
    const before = p.pos.clone();
    switch (mode) {
      case 'retry': i.respawn.pressed = true; break;
      case 'restart': w.restart(); break;
      case 'kill': p.kill('glass regression'); tick(104); break;
      case 'pause-reset':
        w.ctx.paused = true; p.respawn(); tick(3); assert(!net.ride && !p.isHeldBy('glass'));
        w.ctx.paused = false; break;
      case 'teleport': p.teleport([4,.1,-5]); break;
      case 'second-holder': p.hold('another', {pos:[4,.1,-5],hide:true}); break;
      case 'hide': net.ride.n.e.setActive(false); break;
      case 'remove': w.despawn(net.ride.n.e); break;
      case 'cutscene':
        w.ctx.cutscene = {active:true}; tick(30);
        close(p.pos.distanceTo(before),0);
        w.ctx.cutscene = null; tick(4); assert(p.pos.z > before.z);
        p.respawn(); break;
      case 'dispose':
        w.dispose(); assert(!net.ride && !p.isHeldBy('glass')); return;
    }
    tick(2); assert(!w.pipes?.ride && !p.isHeldBy('glass') && !p.dead);
    if (mode === 'second-holder') {
      assert(p.isHeldBy('another') && p.hiddenExt); close(p.pos.x,4); close(p.pos.z,-5);
      p.release('another');
    } else if (mode === 'teleport') { close(p.pos.x,4); close(p.pos.z,-5); }
    else if (mode !== 'hide' && mode !== 'remove') close(p.pos.z,-5,.05);
    const origin = p.pos.clone(); i.move.x = 1; tick(36);
    assert(p.pos.distanceTo(origin)>1 && !p.held, 'lost steer after ' + mode);
    return position(p);
  });
}
for(const preset of ['first','side','top'])for(const mode of ['hide','remove','teleport','other']) {
  const c=line('tube',{},preset==='side'?side:{preset});
  c.parts.push(part('block',[0,-.1,4],{},0,[1.95,4,1.98]));
  await run('embedded section '+preset+' '+mode,c,({w,p,net,enter,tick})=>{
    tick(8);enter();tick(40);
    const {n}=net.ride;
    assert.equal(n.k,'tube');
    if(mode==='teleport')p.teleport([4,.1,-5]);
    if(mode==='other')p.hold('another',{pos:[4,.1,-5],hide:true});
    if(mode==='hide')n.e.setActive(false);
    else w.despawn(n.e);
    tick(2);
    assert(!net.ride&&!p.isHeldBy('glass')&&!p.dead);
    if(mode==='other'){
      assert(p.isHeldBy('another')&&p.hiddenExt);
      p.release('another');tick(2);
    }
    if(mode==='other'||mode==='teleport'){close(p.pos.x,4);close(p.pos.z,-5);}
    else assert(p.pos.z < -2,'embedded passenger should return to a clear dock');
    assert.equal(w.ctx.kits.view.key,preset);
    if(preset==='first')assert(w.ctx.firstPerson.active&&!p.object3D.visible);
  });
}
await run('restart subscriptions',line(),({w,p,tick,enter}) => {
  const sizes = () => ['respawn','playerDied','entityRemoved','playerTeleported'].map(k => w.events.map.get(k)?.size);
  const before = sizes();
  for (let k=0;k<5;k++) { enter(); w.restart(); tick(); assert.deepEqual(sizes(),before); assert(!p.held); }
});
{
  const c=level([pipe('mouth',0),pipe('tube',4),pipe('tube',8),pipe('mouth',12,{},0,2)]);
  await run('shared immutable straights release geometry only at disposal',c,({w,p,net,tick,enter})=>{
    const [a,b]=net.nodes.slice(1,3);
    const geom=body(a).children[0].geometry;
    assert.equal(geom,body(b).children[0].geometry);
    let events=0;geom.addEventListener('dispose',()=>events++);
    w.despawn(a.e);tick();assert.equal(events,0);
    w.dispose();assert(events>0);
  });
}
await run('live spawn in an empty world',level([]),({w,p,tick,enter,finish}) => {
  assert(!w.pipes);
  w.spawn('glass_mouth',{pos:[0,0,0]}); enter();
  w.spawn('glass_tube',{pos:[0,0,4]}); w.spawn('glass_mouth',{pos:[0,0,8],rot:2});
  tick(); assert.equal(linkCount(w.pipes),2); finish();
  assert(p.pos.z>10);
});
await run('hide, restore and despawn competing sockets',line(),({w,p,tick,enter,finish,net}) => {
  const other = w.spawn('glass_tube',{pos:[0,0,4],props:{$hidden:true}});
  tick(); assert.equal(linkCount(net),2);
  other.setActive(true); tick(); assert.equal(linkCount(net),0);
  other.setActive(false); tick(); assert.equal(linkCount(net),2);
  other.setActive(true); tick(); w.despawn(other); tick(); assert.equal(linkCount(net),2);
  assert.equal(net.nodes.length,3); enter(); finish(); assert(p.pos.z>10);
});
await run('disabled destination releases at the last active ring',line(),({net,p,enter,tick,finish}) => {
  enter(); tick(42); net.nodes.at(-1).e.setActive(false); finish();
  close(p.pos.z,6.52,.2);
});
for (const both of [false,true]) {
  const c = line(); c.parts.push(part('block',[0,0,11],{},0,[2,4,2]));
  await run('sealed outlet' + (both ? ' and inlet' : ''),c,({w,p,enter,tick,finish}) => {
    enter(); tick(20);
    if (both) w.spawn('block',{pos:[0,0,-2],scale:[1,3,1]});
    finish(); tick(15); assert(!p.dead);
    if (both) close(p.pos.z,-5); else assert(p.pos.z < -2);
    return position(p);
  });
}
for (const manual of [true,false]) {
  const c = line(); c.parts[2].props.mode = c.parts[4].props.mode = 'entrance';
  await run('two entrance-only docks ' + (manual ? 'manual break' : 'failsafe'),c,({net,i,p,enter,tick,finish}) => {
    enter(); tick(215); assert(net.ride.returnable);
    if (manual) i.action.pressed = true;
    finish(manual ? 2 : 2800); assert(p.pos.z < -2);
  });
}

// Local mechanism options apply to transit and hazards, including a wake
// distance smaller than the distance from a tube centre to the incoming ring.
for (const props of [{playRate:.25},{playRate:2},{startDelay:.75},{startDelay:.5,wakeRange:1}]) {
  await run('maker clock '+JSON.stringify(props),line('tube',props),({w,p,net,enter,tick,finish})=>{
    enter();tick(30);
    assert.equal(net.ride.n.k,'tube');
    if(props.startDelay){close(p.pos.z,2);assert(net.ride.returnable);}
    finish();
    const delay=Math.max(0,(props.startDelay||0)-(props.wakeRange?0:.5));
    close(w.ctx.time,1+.5/(props.playRate||1)+delay,.04);
    return w.ctx.time.toFixed(2)+' s';
  });
}
{
  const c=line('coin',{value:4,output:'Pay'});
  for(const q of c.parts.slice(2))Object.assign(q.props,{playRate:2,speed:90});
  for(const fps of [20,60,120])await run('typed speed 90 and 2× clock at '+fps,c,({w,p,enter,finish})=>{
    let pulses=0;w.events.on('signal',(ch,on)=>{if(ch==='Pay'&&on)pulses++;});
    enter();finish();
    assert.equal(w.game.coins,4);assert.equal(pulses,1);assert(p.pos.z>10);
    close(w.ctx.time,12/180,1/fps+.001);
    return w.ctx.time.toFixed(4)+' s';
  },fps);
}
await run('Grow power keeps its centre and scale',line(),({p,net,tick,enter,finish})=>{
  p.givePowerup('grow');tick();enter();tick(38);
  const r=net.ride;close(mid(p).distanceTo(r.path.getPointAt(r.dist/r.len)),0);
  finish();assert(p.pos.z>10);close(p.scale,1.5);
});
await run('stopped clock permits a manual release',line(),({p,i,w,net,tick,enter,finish})=>{
  enter();tick(40);w.timeScale=0;
  const at=p.pos.clone();tick(20);
  close(at.distanceTo(p.pos),0);assert(net.ride.returnable);
  i.action.pressed=true;finish(2);assert(p.pos.z < -2);assert.equal(net.rider.value.w,0);
});
await run('stationary dock re-arms only after stepping away',line(),({p,net,tick,enter,finish})=>{
  enter();finish();
  for(let j=0;j<90;j++){p.pos.set(0,.02,10);p.vel.set(0,0,0);tick();assert(!net.ride);}
  p.pos.set(1.6,.02,10);tick();enter(10);finish();assert(p.pos.z < -2);
});
{
  const c=line('patrol',{speed:3});
  for(const q of c.parts.slice(2))q.props.$group='Story';
  c.parts[2].props.$motion={kind:'spin',axis:'x',period:4,rigid:'Story'};
  await run('cinematic pause follows a moving tube without courier damage',c,({w,p,net,tick,enter,finish})=>{
    enter();tick(35);assert.equal(net.ride.n.k,'patrol');
    const d=net.ride.dist;
    w.ctx.cutscene={active:true};
    let near=false;
    for(let f=0;f<80;f++){
      tick();close(net.ride.dist,d);
      close(mid(p).distanceTo(net.ride.path.getPointAt(d/net.ride.len)),0);
      if(mid(p).distanceTo(net.patrols[0].at)<.5)near=true;
    }
    assert(near);assert.equal(w.game.hearts,3);
    w.ctx.cutscene=null;finish();
  });
}

// The live body and both physical rings must agree even though the render
// root is placed only after all physics substeps have completed.
for (const axis of ['x','y','z']) for (const fps of [20,30,60,120]) {
  const c = line('patrol',{speed:1});
  for (const q of c.parts.slice(2)) q.props.$group = 'Glass';
  c.parts[2].props.$motion = {kind:'spin',axis,period:4,rigid:'Glass'};
  await run('rigid ' + axis + ' at ' + fps,c,({net,p,enter,tick}) => {
    let max = 0; const seen = new Set();
    enter();
    for (let k=0;k<fps*2 && net.ride;k++) {
      assert.equal(linkCount(net),2); seen.add(net.ride.n.k);
      for (const n of net.nodes) {
        const o = body(n);
        max = Math.max(max,n.center.distanceTo(o.localToWorld(new V())));
        for (const s of n.ends) {
          const ring = o.localToWorld(new V(0,0,s.name === 'forward'?2:-2));
          max = Math.max(max,s.at.distanceTo(ring),s.at.distanceTo(s.next.s.at));
        }
      }
      const crab = net.patrols[0];
      max = Math.max(max,crab.at.distanceTo(crab.mesh.getWorldPosition(new V())));
      const local = body(net.ride.n).worldToLocal(mid(p));
      max = Math.max(max, Math.hypot(local.x,local.y));
      tick();
    }
    assert(!net.ride && seen.has('patrol') && !p.dead);
    assert(max<1e-6);
    return 'max centreline/ring/courier error ' + max.toExponential(2);
  },fps);
}
{
  const c = line(); c.parts[3].scale[2] = 2; c.parts[3].pos[2] = 6; c.parts[4].pos[2] = 12;
  await run('stretched imported straight',c,({p,net,enter,finish}) => {
    assert.equal(linkCount(net),2); enter(); finish(); assert(p.pos.z>14);
  });
}
{
  const c = line('patrol',{speed:1});
  for(const q of c.parts.slice(2)) {q.props.$group='Stretched';q.scale=[1.3,.8,1.25];q.pos[2]*=1.25;}
  c.parts[2].props.$motion={kind:'spin',axis:'x',period:4,rigid:'Stretched'};
  await run('nonuniform pitch follows the live tilt matrix',c,({p,net,enter,tick})=>{
    enter(-2.5);
    let error=0;
    for(let f=0;f<150&&net.ride;f++){
      assert.equal(linkCount(net),2);
      for(const n of net.nodes)error=Math.max(error,n.center.distanceTo(body(n).localToWorld(new V())));
      const m=net.patrols[0], local=body(net.ride.n).worldToLocal(mid(p));
      error=Math.max(error,m.at.distanceTo(m.mesh.getWorldPosition(new V())),Math.hypot(local.x,local.y));
      tick();
    }
    assert(!net.ride&&!p.dead&&error<1e-6);
    return 'max error '+error.toExponential(2);
  });
}
for (const mode of ['asleep','deactivate','remove']) {
  const c = line('patrol',{speed:1,disable:'Safe'}); c.parts[4].pos[2] = 12; c.parts.push(pipe('tube',8));
  await run('courier ' + mode,c,({w,net,tick}) => {
    tick(150); const m = net.patrols[0], old = m.at.clone();
    assert.equal(m.n.k,'tube');
    if (mode === 'asleep') {
      w.signals.set('Safe',true); m.n.e.setPose([3,0,8]); tick(20);
      close(m.at.x,3); close(m.at.z,old.z);
      close(m.mesh.getWorldPosition(new V()).distanceTo(m.at),0);
      w.signals.set('Safe',false); tick(4); assert(m.at.z>old.z);
    } else {
      if (mode === 'remove') w.despawn(m.n.e); else m.n.e.setActive(false);
      tick(5); assert.equal(m.n,m.base); assert(m.n.active);
    }
  });
}
for(const delay of [2,3,11]) {
  const c=level([pipe('mouth',0,{speed:90}),pipe('tube',4),pipe('patrol',8,{speed:12},0,2),pipe('tube',12),pipe('mouth',16,{},0,2)]);
  for(const q of c.parts.slice(2))q.props.playRate=2;
  await run('head-on courier at 2× clock and 90 m/s, starting frame '+delay,c,({w,p,enter,tick,finish})=>{
    tick(delay);enter();finish();
    assert.equal(w.game.hearts,2);assert(!p.dead&&p.pos.z>18);
  },100);
}
{
  const c=line();
  c.parts.push(pipe('patrol',4,{},0,1,.12));
  await run('unlinked crossing has no courier contact',c,({w,p,net,enter,tick})=>{
    tick(30);enter();
    let nearest=Infinity;
    for(let f=0;f<240&&net.ride;f++){
      nearest=Math.min(nearest,mid(p).distanceTo(net.patrols[0].at));
      tick();
    }
    assert(nearest<.5);assert.equal(w.game.hearts,3);assert(!p.dead&&!p.held&&p.pos.z>10);
  });
}

// Gravity switches while held must preserve the physical centreline. A real
// camera is used in the next matrix, including the views where an exit
// projects along local gravity or nearly straight down the lens.
const dims = ['left','right','up','down','front','back'];
const field = direction => part('gravity_field',[0,-5,4],{direction:'down',signal:'X',override:direction},0,[6,4,6]);
const cardinals = [[1,0],[-1,0],[0,1],[0,-1]];
for (const direction of dims) {
  const c = line(); c.parts.push(field(direction));
  await run('gravity transfer to ' + direction,c,({w,p,net,enter,tick}) => {
    enter(); tick(9); w.signals.set('X',true); let err = 0;
    for (let k=0;k<140 && net.ride;k++) {
      const r = net.ride;
      err = Math.max(err,mid(p).distanceTo(r.path.getPointAt(r.dist/r.len)));
      tick();
    }
    assert(!net.ride&&!p.held&&!p.dead && p.vel.z>7);
    if (!['front','back'].includes(direction)) assert(p.vel.dot(up(p))>1);
    assert(err<1e-6);
    return 'max offset ' + err.toExponential(2);
  });
  const outcomes = new Set();
  for (const [x,z] of cardinals) {
    const course = line('cross',{wait:.35,prefer:'forward'}); course.parts.push(field(direction));
    await run('crossroads ' + direction + ' ' + x + ',' + z, course,({w,p,i,net,tick,enter,finish}) => {
      enter(); tick(8); w.signals.set('X',true);
      let expected = null, picked = null, shown;
      for (let t=0;t<105 && net.ride;t++) {
        const r = net.ride;
        if (r.n.k === 'cross' && !r.passed) {
          if (!shown) {
            const map = r.guide.buttons;
            assert.equal(new Set(map.map(b => b.key)).size, 3);
            expected = map.find(b => b.x===x && b.y===z)?.socket.name || null;
            shown = true;
          }
          i.move.x = x; i.move.z = z;
        }
        if (r.n.k === 'cross' && r.passed) { picked = r.choice?.name || null; break; }
        tick();
      }
      assert(shown); assert.equal(picked,expected); if (picked) outcomes.add(picked);
      finish(); assert(!p.dead); return picked || 'default';
    });
  }
  assert.deepEqual([...outcomes].sort(), ['forward','left','right']);
}
await run('seat, glance, shelter and unrelated hold poses',line('fork',{pocket:true,wait:2,prefer:'left'}),({p,net,i,tick,enter})=>{
  enter();tick(20);
  assert.equal(p.state,'held');assert(p.model.tgt.legLX<-.6&&p.model.tgt.armLX>-.9);
  tick(34);
  assert(net.ride.wait>0);close(p.model.tgt.headY,-.66);close(p.yaw,0);
  i.jump.held=true;tick(16);assert.equal(net.ride.pocket,1);
  close(p.model.tgt.legLX,-1.46);
  i.jump.held=false;p.hold('another',{hide:false});tick(2);
  assert(!net.ride);close(p.model.tgt.armLX,-2.95);
  p.release('another');
});
for(const down of [false,true]){
  const c=level([pipe('mouth',0),pipe('rise',4),pipe('shaft',4,{},0,0,4),pipe('drop',4,{},0,0,8),pipe('mouth',8,{},0,2,8)]);
  await run('shaft pose heading '+(down?'down':'up'),c,({p,net,tick,enter,finish})=>{
    if(down){p.pos.set(0,8.02,10);tick();assert(net.ride);}else enter();
    tick(60);assert.equal(net.ride.n.k,'shaft');
    close(net.ride.incline,down?-1:1);
    assert(down?p.model.tgt.headX>.3:p.model.tgt.headX<-.5);
    finish();
  });
}
{
  const r={speed:16,n:{rate:1},incline:.1,look:.3};
  const previous=globalThis.document;
  try {
    const dataset={tbReduceMotion:''};
    globalThis.document={documentElement:{dataset},body:{dataset:{}}};
    const a={},b={},gear={};
    pipePose(a,r,0);pipePose(b,r,2.5);assert.deepEqual(a,b);
    pipePose(gear,r,1,true);assert.equal(gear.bodyY,0);
    delete dataset.tbReduceMotion;
    const free={},again={};
    pipePose(free,r,2.5);assert.notDeepEqual(free,a);
    dataset.tbReduceMotion='';pipePose(again,r,2.5);assert.deepEqual(again,a);
    console.log('PASS live root reduced-motion toggles and parcel pose constraints');
  }finally{globalThis.document=previous;}
}

for(const leave of ['steer','return']){
  const c=level([pipe('mouth',0),pipe('fork',4,{prefer:'right',pocket:true,wait:1})]);
  await run('live input rebind during '+leave,c,({w,p,net,enter,tick,finish})=>{
    const real=w._ownInput;setInput(w,real);
    const b=real.bindings, options={context:'foot',slot:'a',mode:'replace'};
    let changes=0;
    const unlisten=onGlyphChange(()=>changes++),restore=[];
    function bind(action,code){
      restore.push([action,b.slots(action,'foot').a]);
      assert(b.assign(action,code,options).ok);
      assert.equal(glyph(action),code.slice(-1));
    }
    try{
      enter();tick(18);
      const g=net.ride.guide, choice=g.buttons.find(k=>k.socket.name==='left');
      bind(choice.key,'Digit7');bind('jump','Digit8');bind('action','Digit9');
      real.simulateKey('Digit8',true);
      real.simulateKey('Digit7',true);tick();real.simulateKey('Digit7',false);
      assert.equal(g.choice.name,'left');
      tick(52);assert.equal(net.ride.pocket,1);
      if(leave==='return')real.simulateKey('Digit9',true);
      real.simulateKey('Digit8',false);tick(2);real.simulateKey('Digit9',false);
      finish();
      if(leave==='steer')assert(p.pos.x < -2);else assert(p.pos.z < -2);
      assert(changes>=3);
    }finally{
      unlisten();
      for(const [action,code] of restore)b.assign(action,code,options);
    }
  });
}

for(const fast of [true,false]) {
  const c=level([pipe('mouth',0,{speed:fast?2:24}),pipe('boost',4,{speed:fast?24:2}),pipe('tube',8),pipe('fork',12,{prefer:'right'})]);
  await run('approach across a '+(fast?'faster':'slower')+' Jet',c,({w,p,i,net,enter,tick,finish})=>{
    enter();
    let tapped=false;
    for(let f=0;f<500&&net.ride;f++){
      const r=net.ride;
      if(r.n.k==='boost'&&!r.passed&&r.dist>=(fast?1.88:1.1)&&!tapped){
        tapped=true;
        if(fast) {
          assert(r.guide);
          const key=r.guide.buttons.find(b=>b.socket.name==='left');
          i.moveTap.x=key.x; i.moveTap.z=key.y;
        } else assert(!r.guide);
      }
      tick();
    }
    finish();assert(tapped);assert(fast?p.pos.x < -2:p.pos.x>2);
  });
}
for (const mode of ['tap','expired','moveTap','disabled','toggle','active-change']) {
  const c = glassTour();
  c.parts.find(p=>p.type==='glass_snap').props.active = 0;
  c.parts.find(p=>p.type==='glass_fork').props.switch = 'Swap';
  await run('fork ' + mode,c,({w,p,i,tick,enter,net,finish}) => {
    enter(-10);
    if (mode==='disabled') net.nodes.find(n=>n.k==='rise').e.setActive(false);
    for (let f=1;f<120 && net.ride;f++) {
      if (mode==='toggle' && f===72) w.signals.set('Swap',true);
      if (mode==='moveTap' && f===52) i.moveTap.x=-1;
      if (mode==='active-change' && f===59) net.nodes.find(n=>n.k==='snap').e.setActive(false);
      i.move.x = (mode==='tap'||mode==='active-change') && f>=48 && f<57 || mode==='expired'&&f<10 ? -1 : 0;
      w.camera.camera.quaternion.identity(); tick();
    }
    finish();
    const high = ['expired','active-change'].includes(mode);
    assert(high ? p.pos.x>14 : p.pos.x < -14);
    return position(p);
  });
}
for (const preset of ['side','first','free','top','timer','layer']) {
  const view = ['side','timer','layer'].includes(preset) ? side : {preset};
  const c = level([pipe('mouth',0),pipe('tube',14,{length:24}),pipe('tube',38,{length:24}),pipe('mouth',52,{},0,2)],view);
  await run('camera ' + preset,c,({p,w,i,net,enter,tick}) => {
    tick(38);
    const v = w.ctx.kits.view;
    if (preset==='first') assert(w.ctx.firstPerson.active);
    if (preset==='timer') { i.flipView.pressed=true; tick(); assert.equal(v.kind,'free'); }
    enter();
    if (preset==='layer') {
      // In isolated Build 39 view code the layer wins. In integrated Build
      // 40+ the door declines. Both must result in one owner, never two.
      v.setLayer('2'); tick(); assert.equal(p._holds.size,1);
      if (!net.ride) { tick(45); assert(!p.held); return 'layer completed'; }
    }
    let max = 0;
    for (let f=0;f<500 && net.ride;f++) {
      assert(!w.ctx.firstPerson.active);
      if (preset==='timer') assert.equal(v.kind,'free');
      const cam=w.camera.camera; cam.updateMatrixWorld(true);
      const at=mid(p).project(cam);
      max=Math.max(max,Math.abs(at.x),Math.abs(at.y)); assert(Math.abs(at.z)<=1);
      tick();
    }
    assert(max<1); assert(!net.ride && !p.held);
    if (preset==='first') assert(w.ctx.firstPerson.active && !p.object3D.visible);
    tick(80);
    if (preset==='timer') { assert.equal(v.kind,'side'); close(p.pos.z,-5,.05); }
    return 'largest in-ride NDC coordinate ' + max.toFixed(3);
  });
}
for (const response of ['wait','bounce','disable','retry']) {
  const c=line('gate',{response:response==='bounce'?'bounce':'wait',active:.85,period:6,disable:'Open'});
  await run('shutter '+response,c,({w,p,i,net,tick,enter,finish})=>{
    enter();tick(55);
    const gate = net.nodes[1];
    assert(gate.shut && gate.top.position.y < .5);
    if(response!=='bounce') { assert(net.ride.gateWait>0); close(p.pos.z,3.28); close(p.model.tgt.armLX,-1.67); }
    if(response==='disable'){w.signals.set('Open',true);tick();assert(!gate.shut && gate.top.position.y>1);}
    if(response==='retry')i.respawn.pressed=true;
    finish();
    if(response==='retry')close(p.pos.z,-5,.05);
    else if(response==='bounce')assert(p.pos.z < -2);
    else assert(p.pos.z>10);
    return position(p);
  });
}
for(const response of ['wait','bounce']){
  const c=line('gate',{response,period:2,active:.5,phase:.643});
  await run('shutter cannot shut through an admitted rider '+response,c,({w,p,net,tick,enter,finish})=>{
    enter();tick(44);
    const gate=net.nodes[1];
    assert(net.ride.admitted&&!net.ride.gateWait&&!gate.shut&&gate.top.position.y>1);
    tick(15);assert(gate.shut&&gate.top.position.y<.5);
    finish();assert(p.pos.z>10);close(w.ctx.time,1.5,.03);
  });
}
await run('treasure and passage pulse on a return trip',line('coin',{value:7,output:'Pay'}),({w,p,tick,enter,finish})=>{
  let pulses=0;
  w.events.on('signal',(channel,on)=>{if(channel==='Pay'&&on)pulses++;});
  enter();finish();assert.equal(w.game.coins,7);tick(45);
  enter(10);finish();assert.equal(w.game.coins,7);assert.equal(pulses,2);
  w.restart();tick();enter();finish();assert.equal(w.game.coins,7);
});

{
  const {resolveTarget,targetOptions}=await import('../../src/systems/hub.js');
  assert.equal(resolveTarget('meadow#7').level.name,'Gravity Lab • Belly First');
  assert.equal(resolveTarget('meadow#16').level.name,glassTour().name);
  const raw=await registry.showcaseLevel('meadow:glassBell');
  assert(targetOptions({saved:false}).some(s=>s.label.endsWith(raw.name)));
  const {level:bell,errors}=LevelStore.validate(raw); assert.deepEqual(errors,[]);
  const ps=bell.parts.filter(p=>p.type.startsWith('glass_'));
  const report=pipeReport(ps,ps[0]);
  assert.equal(report.pieces,16); assert.equal(report.open+report.bad,0); assert.equal(report.loops,1);
  await run('Bell Harbour prize waits for a bank signal',bell,({w,p,tick})=>{
    p.pos.set(0,.05,18.6);tick(75);
    assert(!w.game.finished&&!w.signals.get('E'));
    w.signals.pulse('A');tick(30);
    assert(w.signals.get('C')&&w.signals.get('E')&&w.game.finished);
  });
  for(const route of ['wait','shelter','fast','slow','loop']) {
    const c=structuredClone(bell);
    if(route==='fast'||route==='slow')c.parts.find(p=>p.type==='glass_mouth').props.speed=route==='fast'?24:2;
    await run('Bell Harbour ' + route,c,({w,p,i,tick,net}) => {
      let entered=false, released=false, sheltered=false, first=0, second=0, delay=0;
      for(let j=0;j<60*38 && !w.game.finished;j++){
        const r=net.ride;
        i.move.x=0;i.move.z=!r?1:0;i.jump.held=false;
        if(r){
          entered=true;
          if(r.guide){
            const g=r.guide; let target;
            if(g.n.t.pocket && !first){
              if(route==='shelter'){
                i.jump.held=delay<80;
                if(r.pocket===1){sheltered=true;delay++;}
              }
              if(route==='fast'||route==='loop')target='right';
            }
            if(!g.n.t.pocket && route==='loop'&&!second)target='right';
            if(target){
              const b=g.buttons.find(b=>b.socket.name===target);assert(b);
              i.move.x=b.x;i.move.z=b.y;
            }
          }
          if(r.n.k==='fork'&&r.passed){
            if(r.n.t.pocket)first++;else second++;
          }
          assert.equal(linkCount(net),16);
        }else if(entered)released=true;
        tick();
      }
      assert(entered&&released&&w.game.finished&&!p.dead&&!p.held);
      assert.equal(w.game.deaths,0);assert(w.signals.get('E'));
      if(route==='wait')assert.equal(w.game.hearts,2);
      if(route==='shelter')assert(sheltered&&w.game.hearts===3);
      if(route==='fast'||route==='loop')assert(w.signals.get('D')&&w.game.coins>=13);
      if(route==='loop')assert(w.signals.get('C')&&w.game.coins>=18);
      return w.ctx.time.toFixed(2)+' s · '+w.game.coins+' coins · '+w.game.hearts+(w.game.hearts===1?' heart':' hearts');
    });
  }
}
console.log('PASS',count,'world scenarios and',options,'extension placements');
