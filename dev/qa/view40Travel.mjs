// Play the actual starter through share code and file paths with Input's
// physical keys. No direct movement, goal triggers, signal writes or grabs.
// Simulation frequencies here do not measure display frame rate.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {engine,makeWorld,opt} from './lib.mjs';
import {allPost,postRoute,bendRoute,readPost} from './view40Route.mjs';
import {levelStarters} from '../../src/editor/game/templates.js';
import {flipTour} from '../../src/parts/gravityShowcase.js';
import {exportLevel,exportFile,readShare,canonLevel} from '../../src/core/share/index.js';
const {registry,THREE}=await engine();
const starter=levelStarters().find(l=>l.id==='view_orchard_post');
assert(starter,'Orchard Post appears on the game board');
const bend=flipTour(),post=starter.build({});
assert.equal(new Set(post.parts.map(p=>p.id)).size,post.parts.length);
assert.equal(post.parts.filter(p=>p.props.$art).length,5);
assert.equal(post.parts.filter(p=>p.type==='coin').length,30);
const alt=starter.build({name:'Courier',sky:'sunset'});
assert.equal(alt.name,'Courier');assert.equal(alt.settings.sky,'sunset');
alt.parts.find(p=>p.props.$art).props.$art.layers.length=0;
assert.equal(canonLevel(post),canonLevel(starter.build({})),'templates are independent');
async function transfers(level) {
  await registry.ensureFor(level);
  const {code,env}=await exportLevel(level);
  const file=await exportFile(env,{compact:false});
  const codes=[code,new TextEncoder().encode(file.text)];
  const levels=[];
  for(const contents of codes) {
    const item=await readShare(contents);
    assert.equal(item.kind,'level');assert.deepEqual(item.unknown,{});
    assert.deepEqual(item.warnings,[]);
    assert.equal(canonLevel(level)===canonLevel(item.level),true,'roundtrip '+level.name);
    levels.push(item.level);
  }
  if(opt('out','')){
    fs.mkdirSync(opt('out'),{recursive:true});
    fs.writeFileSync(opt('out')+'/'+file.name,file.text);
  }
  console.log(level.name,'file and code',levels.map(l=>l.parts.length),'parts,',code.length,'characters');
  return levels;
}
const levels=await transfers(post), bends=await transfers(bend);
const old=structuredClone(bend);delete old.ext.view.side.steadyFlip;delete old.ext.view.side.flipPitch;
const preserved=await makeWorld(old);
assert.equal(preserved.ctx.kits.view.cfg.side.steadyFlip,false);assert.equal(preserved.ctx.kits.view.cfg.side.rideFlip,false);preserved.dispose();
let failures=0, runs=0;
for(const hz of [20,30,60,120])for(const [name,route] of [['trotter',postRoute],['foot',allPost],['bend',bendRoute]]) {
  const which=hz===20||hz===60?0:1, mounted=name==='trotter',isPost=name!=='bend';
  const level=structuredClone((isPost?levels:bends)[which]);
  const w=await makeWorld(level),p=w.player,i=w.input,v=w.ctx.kits.view,b=i.bindings;
  const remapped=hz===120||hz===30;
  const scheme=hz===60||hz===30?'km':'th';
  b.setScheme(scheme);
  if(remapped){b.bind('flipView','KeyY');b.bind('flipView','KeyN',{context:'vehicle'})}
  let samples=0,activated=0,falling=0,last=false,holds=0,changes=0,lastView='side',maxYaw=0,enterYaw;
  const read=()=>readPost(w);
  const ready=()=>w.signals.get('Parcel');
  const deck=()=>w.entities.find(e=>e.part.type==='bridge');
  let latched=false;
  try {
    let elapsed=0,frames=0;
    for(const [key,n,label] of route){
      const button=key==='v'&&remapped?(p.mounted?'n':'y'):key;
      const code='Key'+button.toUpperCase();
      if(button)i.simulateKey(code,true);
      elapsed+=n*hz/60;
      const end=Math.max(frames+1,Math.round(elapsed));
      for(;frames<end;frames++){
        w.update(1/hz);samples++;
        assert(!p.dead&&!w._pErr&&!w.entities.some(e=>e._errd),'no death or runtime fault');
        assert(p.pos.y>-.05,'remains on route');
        if(v.key!==lastView){
          if(v.key==='excursion')enterYaw=w.camera.yaw;
          changes++;lastView=v.key;
        }
        if(v.key==='excursion'){
          const d=w.camera.yaw-enterYaw;
          maxYaw=Math.max(maxYaw,Math.abs(Math.atan2(Math.sin(d),Math.cos(d))));
          if(p.loadout.carry.item)holds++;
        }
        if(isPost){
          const now=ready();
          if(now!==last){if(now)activated++;else falling++;last=now}
          if(p.loadout.carry.item)assert(!now,'carried item never activates the bridge');
          if(latched)assert.equal(deck().prog,1,'no cycling at the end stop');
          latched ||=deck().prog===1;
        }
      }
      if(button)i.simulateKey(code,false);
      if(label&&process.env.TRACE_POST)console.log(name,hz,label,JSON.stringify(read()));
      if(label==='office'||label==='drop')assert(p.loadout.carry.item);
      if(label==='bridge')assert(latched);
      if(label==='checkpoint')assert(p.pos.x>22);
      if(label==='trotter')assert(p.mounted?.isMount);
      if(label==='behind'||label==='mill'){
        const s=read();assert(s.marker&&s.marker!=='blocked');assert.equal(s.view,'excursion');
        const r=w.camera.rig;assert(r.pitch>55*Math.PI/180,'steep pitch');
        const cam=w.camera.camera;cam.updateMatrixWorld();
        const pin=new THREE.Vector3().fromArray(s.pin).project(cam);
        assert(Math.abs(pin.x)<1&&Math.abs(pin.y)<1,'marker in view');
      }
      if(label==='ride')assert(p.mounted?.isMount&&v.key==='side');
    }
    const rec=read();
    assert(rec.finish&&rec.view==='side','goal in side view');
    assert.equal(changes,isPost?4:2);
    assert(maxYaw<.08,'held heading');
    if(isPost){
      assert(holds>hz);assert.equal(activated,1);assert.equal(falling,0);
      assert(rec.out);assert.equal(rec.ride,mounted);
      assert(rec.plate&&rec.deck===1);
    }
    const total=level.parts.filter(p=>p.type==='coin').length;
    if(!mounted)assert.equal(rec.coins,total,'all coins');
    console.log('PASS',name,hz,scheme,remapped?'rebound':'default',samples,'frames',changes,'flips',rec.coins+'/'+total,'coins',rec.at,'goal, max turn',maxYaw.toFixed(5));
  }catch(e){failures++;console.error('FAIL',name,hz,JSON.stringify(read()),e.stack)}
  finally{runs++;b.reset();w.dispose()}
}
console.log(runs-failures,'wins',failures,'failures');if(failures)process.exitCode=1;
