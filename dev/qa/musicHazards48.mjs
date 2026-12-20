// Actual Challenge pieces, presentation refs, world handles and Beat Clock.
// Keep contact attempts separate from immunity and real player health.
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {engine,makeWorld} from './lib.mjs';
import {beatGuide} from '../../src/editor/music/NoteTools.js';
import {warningSteps} from '../../src/audio/beatPattern.js';
import {fadeDuration} from '../../src/audio/zoneDirector.js';
import {toWorld} from '../../src/parts/mech_util.js';

const css=registerHooks({load(url,ctx,next){
  if(url.endsWith('.css'))return {format:'module',shortCircuit:true,source:''};
  return next(url,ctx);
}});
const {Editor}=await import('../../src/editor/Editor.js');
css.deregister();
const {THREE,registry}=await engine();
const part=(id,type,pos,props={},yaw=0,scale=[1,1,1])=>({id,type,pos,props,yaw,rot:0,scale});
const parts=[
  part('spawn','start',[0,1,-6]),
  part('grass','ground_slab',[0,0,0],{},0,[5,1,5]),
  part('clock','ch_beat_conductor',[4,1,-4],{bpm:120,click:false}),
  part('red','ch_beat_red',[-6,1,3]),
  part('blue','ch_beat_blue',[-2.5,1,3],{width:2,depth:2}),
  part('yellow','ch_beat_yellow',[2.5,1,3],{width:.5,depth:3.7}),
  part('green','ch_beat_green',[6,1,3],{width:3,depth:.5,offset:-2}),
  part('wide','ch_beat_red',[0,1,17],{width:16,depth:13.5,offset:1}),
  part('spikes','ch_beat_spikes',[-4,1,-1],{width:3,depth:1.5,pattern:'x . . .',chime:true},37,[1.3,1.4,.65]),
  part('flame','ch_beat_flame',[4,1,-1],{height:2.5,pattern:'x...',chime:true},118,[.7,1.25,1.5]),
  part('earlier','ch_beat_spikes',[-10,1,-3],{width:.5,depth:.5,pattern:'.x.',offset:1,warnBeats:1}),
  part('later','ch_beat_flame',[9,1,-3],{height:.5,pattern:'...x',offset:-1,warnBeats:.25}),
  part('legacy','ch_beat_spikes',[0,1,24],{width:15.75,depth:.5,pattern:'xx..',offset:1}),
  part('long','ch_beat_spikes',[0,1,27],{width:15.75,depth:.5,pattern:'xx..',offset:1,wideGrate:true})
];
const level={version:1,name:'Clock lab',settings:{sky:'day',bpm:120},parts};
const close=(a,b,msg)=>assert.ok(Math.abs(a-b)<1e-5,(msg||'')+' '+a+' ≠ '+b);
const mod=(v,n)=>((v%n)+n)%n;
const boardNames=['red','blue','yellow','green','wide'];
const hazardNames=['spikes','flame','earlier','later','long','legacy'];
const w=await makeWorld(level);
const ctx=w.ctx,clock=ctx.beat,K=ctx.kits.challenge;
const by=id=>w.byId.get(id);
const step=(entity,beat)=>{
  ctx.time=clock.timeOf(beat);
  entity.step(.01);
};
const tint=m=>m.material.color.getHex();
const near=(e,x,y,z)=>w.player.pos.copy(toWorld(e,new THREE.Vector3(x,y,z)));
const checks={board:0,hazard:0,contact:0,tempo:0};
try{
  for(const id of boardNames){
    const b=by(id);
    const [x,z]=b.colliderDescs[0].half;
    const size=new THREE.Box3().setFromObject(b.refs.solids[0]).getSize(new THREE.Vector3());
    close(size.x,2*x,id+' width');close(size.z,2*z,id+' depth');
    // No white-on-colour coplanar top. The coloured top reaches the landing
    // plane and no white band extends that high across the centre.
    const colors=[];
    for(const m of b.refs.solids[0].children){
      const pos=m.geometry.attributes.position,index=m.geometry.index;
      for(let j=0;j<(index?.count||pos.count);j+=3){
        const p=[0,1,2].map(k=>new THREE.Vector3().fromBufferAttribute(pos,index?index.getX(j+k):j+k));
        if(p.every(v=>Math.abs(v.y-.6)<1e-6)&&new THREE.Triangle(...p).containsPoint(new THREE.Vector3(0,.6,0)))
          colors.push(tint(m));
      }
    }
    assert.equal(new Set(colors).size,1,id+' coplanar surfaces');
    assert.equal(colors[0],{red:0xff4d5a,blue:0x4d8dff,yellow:0xffc61a,green:0x52d06a}[b.lane]);
  }
  assert.deepEqual(by('red').colliderDescs[0].half,[1.5,1.5]);
  assert.deepEqual(by('long').colliderDescs[0].half,[7.875,.25]);
  assert.deepEqual(by('legacy').colliderDescs[0].half,[6,.25]);
  for(const [name,width] of [['legacy',12],['long',15.75]]){
    const e=by(name),box=new THREE.Box3().setFromObject(e.object3D);
    close(box.max.x-box.min.x,width,name+' floor width');
    close(e.wd,width,name+' hazard width');
  }
  const noop=()=>{};
  const editor=Object.assign(Object.create(Editor.prototype),{
    registry,tool:'select',placeYaw:0,placeRot:0,selection:new Set(),
    ui:{refreshTools:noop,refreshPalette:noop,schedulePanel:noop},
    clearSelection:noop,refreshHover:noop,updateGizmo:noop,refreshGhostType:noop,cancelGesture:noop
  });
  editor.pickType('ch_beat_spikes');
  assert.equal(editor.placePart().props.wideGrate,true);
  editor.pickType('ch_beat_spikes',{props:by('legacy').part.props,fromEyedropper:true});
  const legacy=editor.placePart();
  assert.equal(legacy.props.wideGrate,false);
  assert.equal(legacy.props.width,15.75);
  editor.pickType('ch_beat_spikes',{props:by('long').part.props,fromEyedropper:true});
  assert.equal(editor.placePart().props.wideGrate,true);
  console.log('PASS fresh 16 m palette option, old 12 m limit, eyedropper, mesh, floor and damage');
  editor.pickType('trigger_zone');
  const fresh=editor.placePart().props;
  assert.equal(fresh.musicSync,'bar');
  assert.equal(fresh.musicFadeUnit,'bars');
  editor.pickType('trigger_zone',{props:{musicCue:'town'},fromEyedropper:true});
  const previous=editor.placePart().props;
  assert.equal(previous.musicSync,'now');
  assert.equal(previous.musicFadeUnit,'seconds');
  for(const sig of [3,4])for(const bpm of [60,112,200])for(const enter of [true,false]){
    close(fadeDuration(fresh,enter,bpm,sig),sig*60/bpm);
    close(fadeDuration(previous,enter,bpm,sig),enter?1:1.5);
  }
  console.log('PASS fresh trigger follows one bar both ways at 60, 112 and 200 BPM and both meters, old zone keeps seconds');
  console.log('PASS coloured landing planes and mesh edges, missing legacy dimensions, 0.5–16 m and asymmetric boards');
  for(const sig of [3,4]){
    clock.setSig(sig);
    for(const bpm of [60,97,112,120,159,200]){
      const was=clock.beats;
      K.setBpm(bpm);close(clock.beats,was);
      assert.equal(clock.bpm,bpm);assert.equal(clock.sig,sig);
      for(const id of boardNames){
        const e=by(id),lane=e.lane;
        const width=['red','blue'].includes(lane)?2:1;
        const first=['red','yellow'].includes(lane);
        for(let n=0;n<12;n++)for(const f of [-1e-5,0,.49999,.5,.765,.99999]){
          const b=n+f,i=Math.floor(b)+(e.part.props.offset||0);
          const solid=(mod(i,2*width)<width)===first;
          const remaining=width-mod(i,width);
          step(e,b);
          assert.equal(e.colliders[0].enabled,solid,id+' collider '+b);
          assert.equal(e.refs.solids[0].visible,solid,id+' visual '+b);
          assert.equal(e.refs.ghosts[0].visible,!solid,id+' ghost '+b);
          assert.equal(beatGuide(e.part,b),solid,id+' guide '+b);
          assert.equal(e.refs.pips.length,width);
          assert.equal(e.refs.pips.filter(p=>tint(p)!==0x464969).length,remaining);
          const warning=remaining===1&&b-Math.floor(b)>=.5-1e-9;
          if(Math.abs(b-Math.floor(b)-.5)>1e-8)assert.equal(tint(e.refs.pips[0]),
            solid?(warning?0xff9b25:0xfff5cd):(warning?0x6dffd5:0x82bdff));
          checks.board++;
        }
      }
      for(const id of hazardNames){
        const e=by(id),flame=e.part.type==='ch_beat_flame';
        const visual=flame?e.refs.flame:e.refs.spikes;
        const pattern=e.part.props.pattern.replace(/\s/g,'');
        const offset=e.part.props.offset||0,lead=e.part.props.warnBeats??.5;
        assert.equal(warningSteps(e.part.props)/4,lead);
        const real=e.hurt,sound=e.sfx;
        let hits=0,chimes=0,warnings=0,previous=!!e.phase.warn;
        e.hurt=()=>{hits++};e.sfx=key=>{if(key==='blip')chimes++};
        near(e,0,flame?.6:.2,0);
        for(let n=0;n<12;n++){
          const active=pattern[mod(n+offset,pattern.length)]==='x';
          const next=pattern[mod(n+1+offset,pattern.length)]==='x';
          for(const f of [0,.00001,.04999,.05,.05001,.25,.49999,.5,.50001,.74999,.75,.75001,.99999]){
            const beat=n+f;
            const hot=active&&(flame?f>.05:f>=.05);
            const warn=!active&&next&&f>=1-lead;
            const before=hits;
            step(e,beat);
            assert.equal(beatGuide(e.part,beat),active,id+' guide '+beat);
            assert.equal(hits-before,Number(hot),id+' contact at '+beat+' '+bpm+' BPM');
            assert.equal(e.phase.warn,warn,id+' lead '+beat);
            assert.equal(e.phase.hot,hot);
            assert.equal(tint(e.refs.warning),hot?0xff263e:active||warn?0xffa51c:0x49c8c3);
            assert.equal(visual.visible,active||warn);
            if(hot)close(visual.scale.y,1);
            if(warn)assert.ok(visual.scale.y<.2);
            if(warn&&!previous)warnings++;
            previous=warn;checks.hazard++;
          }
        }
        assert.equal(chimes,e.part.props.chime?warnings:0,id+' chime count');
        const edge=flame?.75:e.wd/2+.1,top=flame?.6+e.H:.85,bottom=flame?-1.4:-.2;
        const hitBeat=mod(pattern.indexOf('x')-offset,pattern.length)+.51;
        for(const [x,y,z,inRange] of [[edge-.0001,.48,0,true],[edge+.0001,.48,0,false],
          [0,top-.0001,0,true],[0,top+.0001,0,false],[0,bottom+.0001,0,true],[0,bottom-.0001,0,false]]){
          near(e,x,y,z);const before=hits;step(e,hitBeat);
          assert.equal(hits-before,Number(inRange),id+' local bound '+[x,y,z]);checks.contact++;
        }
        e.hurt=real;e.sfx=sound;
      }
      // Change tempo during a warning. Both the indicator and the next
      // contact use the re-anchored simulation clock.
      const spikes=by('spikes');
      step(spikes,3.8);assert(spikes.phase.warn);
      K.setBpm(bpm===60?200:60);
      close(clock.beats,3.8);
      const from=ctx.time;
      step(spikes,4.05);assert(spikes.phase.hot);
      close(ctx.time-from,.25*60/clock.bpm);checks.tempo++;
    }
  }
  assert.ok(!w._pErr&&!w.entities.some(e=>e._errd));
  console.log('PASS exact switch, harmless, harmful and recovery edges, offsets, 3/4 and 4/4, 60, 97, 112, 120, 159 and 200 BPM, mid-warning tempo changes',JSON.stringify(checks));
}finally{w.dispose()}

// Full substeps on a fresh hero, including real collision and hurt immunity.
for(const id of ['spikes','flame']){
  for(const [bpm,sig] of [[60,3],[112,4],[200,3]]){
    const sim=await makeWorld(level);
    try{
      const c=sim.ctx,e=sim.byId.get(id),p=sim.player;
      c.kits.challenge.setBpm(bpm);c.beat.setSig(sig);
      const start=e.w(0,id==='spikes'?.2:.6,0);
      const at=(beat)=>{
        c.time=c.beat.timeOf(beat)-.01;
        p.teleport(start.clone());
        sim.update(.01);
        return sim.game.hearts;
      };
      assert.equal(at(3.98),3,id+' hurt on warning');
      assert.equal(at(4.04),3,id+' hurt during rise');
      assert.equal(at(4.06),2,id+' missed active contact');
      assert.equal(at(4.12),2,id+' repeated damage during immunity');
      assert.equal(at(5.03),2,id+' extra damage after attack');
      assert.equal(sim.game.deaths,0);
      console.log('PASS real hero overlap',id,bpm+' BPM',sig+'/4',e.scale.toArray(),sim.game.hearts+' hearts');
    }finally{sim.dispose()}
  }
}

// A previously hit hero cannot tell us whether a hazard really stopped.
// Give each edge its own fresh world and vary actor rates independently
// of the score clock, including a change of conductor speed mid-warning.
let frames=0;
for(const id of ['spikes','flame']){
  for(const [from,to,sig,rate] of [[60,200,3,.5],[200,97,4,1.75],[97,112,3,1]]){
    for(const beat of [4.04999,4.05,4.05001,4.99999,5]){
      const sim=await makeWorld(level);
      try{
        const c=sim.ctx,e=sim.byId.get(id),p=sim.player;
        c.kits.challenge.setBpm(from);c.beat.setSig(sig);
        c.time=c.beat.timeOf(3.8)-.01;sim.update(.01);
        assert(e.phase.warn);assert.equal(sim.game.hearts,3);
        c.kits.challenge.setBpm(to);
        close(c.beat.beats,3.8);
        sim.timeScale=rate;
        c.time=c.beat.timeOf(beat)-.01;
        p.teleport(e.w(0,id==='spikes'?.2:.6,0));
        sim.update(.01);
        close(c.beat.beats,beat);
        const hot=(id==='flame'?beat>4.05:beat>=4.05)&&beat<5;
        assert.equal(e.phase.hot,hot);
        assert.equal(sim.game.hearts,hot?2:3,id+' damage at '+beat+' with rate '+rate);
        assert.equal(sim.game.deaths,0);
        frames++;
      }finally{sim.dispose()}
    }
  }
}
console.log('PASS independent first and last damage frames at .5, 1 and 1.75 actor speed after 60 → 200, 200 → 97 and 97 → 112 BPM',frames+' fresh heroes');
