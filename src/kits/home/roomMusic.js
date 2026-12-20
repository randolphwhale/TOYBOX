// Level-wide boxes retain the old Music Room override. A local source is
// an independent repeating voice, so crossing a doorstep never seeks or
// changes the lane's track. The fallback melody also honours distance.
import { prepareRecord } from './storage.js';

const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const tune=[0,4,7,12,11,7,4,2,0,7,9,12,14,12,9,7];
// Original sixteen-step phrases earned with Volt's shared mixtapes
// counter. No change to the lane score or the maker's saved song.
const tapes=[
  null,
  [7,7,10,14,12,7,null,5,3,5,7,10,null,12,10,5],
  [0,12,3,7,0,10,3,7,-2,10,2,5,-5,7,2,5],
  [-5,null,7,12,null,15,14,10,-3,null,9,12,7,5,3,null],
];
const props=e=>e?.part.props||{};
function song(ctx,e){
  const wanted=String(props(e).song||'').trim().replace(/^song:/i,'').toLowerCase();
  const songs=ctx.level?.ext?.songs||{};
  const id=Object.keys(songs).find(k=>!wanted||k.toLowerCase()===wanted||String(songs[k]?.name||'').toLowerCase()===wanted);
  return id?{id:'song:'+id,name:songs[id]?.name||id,raw:songs[id]}:{missing:!!wanted};
}
function mix(ctx,D,c){
  const p=ctx.player?.pos,e=c.ent;
  if(!p||e.inactive||e.alive===false)return {gain:0,pan:0};
  const dx=e.pos.x-p.x,dy=e.pos.y-p.y,dz=e.pos.z-p.z;
  const r=clamp(+props(e).speakerRange||8,2,45);
  const range=Math.hypot(dx,dy,dz);
  if(range>r)return {gain:0,pan:0};
  const fall=1-(range/r)**2;
  const room=c.zone?.kind==='room'?c.zone:D.roomAt(e.pos);
  const listener=D.roomAt(p);
  let doorway=1;
  if(room)doorway=listener&&listener!==room? .075 :.11+.89*D.coverAt(p);
  else if(listener)doorway=1-D.coverAt(p)*.84;
  const yaw=ctx.camera?.yaw||0;
  const pan=clamp((dx*Math.cos(yaw)-dz*Math.sin(yaw))/Math.max(3,range),-.8,.8);
  return {gain:fall*doorway*.75,pan};
}

export function attachMusic(H,D){
  const ctx=H.ctx;
  let levelBox=null;
  function stop(c){
    c.music=false;
    if(levelBox===c){
      levelBox=null;
      if(c.songKey&&ctx.music?.source?.()?.override===c.songKey)ctx.music.auto?.();
    }
    c.voice?.(.15);c.voice=null;c.songKey=null;
  }
  function start(c,quiet=false){
    const local=c.local;
    if(!local){
      if(levelBox)stop(levelBox);
      levelBox=c;
    }
    c.music=true;c.epoch=c.t;c.score=c.tape?{}:song(ctx,c.ent);c.songKey=null;c.retry=c.nextMix=0;c.quiet=0;
    if(c.score.id&&!local&&ctx.music?.set?.(c.score.id,{fade:.45})!=null)c.songKey=c.score.id;
    if(local)place(c);
    if(quiet)return;
    const message=c.tape?'Playing Mixtape '+c.tape:c.songKey?'Playing '+c.score.name:
      (c.score.missing?'Song unavailable. ':c.score.id?'Song playback unavailable. ':'')+'Playing the music-box tune';
    H.toast(message);
  }
  function place(c){
    c.nextMix=c.t+.05;
    const {gain,pan}=mix(ctx,D,c);
    c.gain=gain;c.pan=pan;
    if(gain<.001){
      if(c.voice){
        if(!c.quiet)c.quiet=c.t;
        if(c.t-c.quiet>4){c.voice(.18);c.voice=null;c.songKey=null;}
        else c.voice.place?.(0,pan,.14);
      }
      return;
    }
    c.quiet=0;
    if(c.voice)c.voice.place?.(gain,pan,.14);
    else if(c.score?.id&&c.t>=c.retry){
      c.retry=c.t+.75;
      c.voice=ctx.music?.speaker?.(c.score.id,{gain,pan,fade:.18})||null;
      if(c.voice){c.songKey=c.score.id;c.epoch=c.t;}
    }
  }
  function toggle(c){
    if(c.music){stop(c);c.tape=0;H.toast(c.local?'Speaker off':'Back to the level music');}
    else start(c);
    if(c.record&&c.local){
      const m=prepareRecord(H.home,c.record);
      (m.props||={}).musicOn=c.music;
      H.commit();
    }
  }
  function note(c,pitch,length=1,velocity=1){
    const n=Math.round(clamp(pitch,-24,36));
    const off=ctx.music?.note?.(n,{voice:'epiano',velocity,length});
    if(!off)H.sfx('ui',{pitch:Math.pow(2,n/12),volume:.42*velocity});
    c.lastPitch=n;c.lastKey=c.t;
    H.emit('homeKey',{id:c.f.id,pitch:n});
    return off;
  }
  function init(c,ent){
    const a=props(ent);
    c.local=a.speaker==='local';
    c.autostart=c.local&&(a.musicOn??a.autoplay);
    c.piano=c.f.id==='luxury_piano'||c.f.builder==='piano';
    c.score=song(ctx,ent);
    c.toggle=()=>toggle(c);c.note=(...args)=>note(c,...args);
    if(c.piano){
      c.phrase=Array.isArray(a.phrase)?a.phrase.filter(n=>n===null||Number.isInteger(n)&&n>=-12&&n<=24).slice(0,16):[];
      c.savePhrase=()=>{
        if(!c.record)return;
        const m=prepareRecord(H.home,c.record);
        (m.props||={}).phrase=[...c.phrase];H.commit();
      };
    }
    c.perform=()=>{
      if(c.piano&&a.keyboard!==false&&H.panels?.piano){H.panels.piano(c);return;}
      toggle(c);
    };
  }
  function tick(c,dt){
    if(c.autostart&&H.started){c.autostart=false;start(c,true);}
    if(c.loop&&c.phrase?.length&&c.t>=c.nextKey){
      const n=c.phrase[c.beat++%c.phrase.length];
      c.nextKey=c.t+30/clamp(+ctx.level?.settings?.bpm||112,60,200);
      const gain=mix(ctx,D,c).gain;
      if(n!==null&&gain>.002)note(c,n,.52,gain);
    }
    if(!c.music)return;
    if(c.local&&c.t>=c.nextMix)place(c);
    if(c.songKey||c.local&&c.gain<.002)return;
    const phrase=tapes[c.tape]||tune;
    const n=Math.floor((c.t-c.epoch)*3);
    if(n===Math.floor((c.t-c.epoch-dt)*3))return;
    const pitch=phrase[n%phrase.length];
    if(pitch!=null)note(c,pitch,.42,c.local?c.gain*.57:.45);
  }
  function keyState(c){
    const keys=c._keys||=new Set();keys.clear();
    const index=n=>n>=0&&n<=24?n:((n%12)+12)%12;
    if(c.t-c.lastKey<.19)keys.add(index(c.lastPitch));
    const s=c.score?.raw;
    if(!c.music||!c.songKey||!s?.tracks?.[0]?.notes)return keys;
    const n=(s.sig===3?24:32),order=s.order?.length?s.order:[0];
    const t=(c.t-c.epoch)*clamp(+s.bpm||112,60,200)/15;
    const at=t%n,pattern=order[Math.floor(t/n)%order.length];
    for(const q of s.tracks[0].notes.slice(0,256)){
      if(q.pattern!==pattern)continue;
      const time=at-q.step-(q.delay||0);
      if(time>=0&&time<Math.min(2,q.length||1))keys.add(index(q.pitch));
    }
    return keys;
  }
  return {init,tick,stop,keyState};
}
