// Scenarios and old projects load defensively. A standalone song is different.
// Report the offending event before a valid draft can be replaced.
import {cleanScore, compileScore, ROLES, WAVES} from './score.js';
import {PPQ,STEP_TICKS,MAX_CLIPS,MAX_NOTES,MAX_LANES,requirePlayable} from './arrangement.js';

function check(ok, location) {
  if (!ok) throw Error(location);
}
function range(x,min,max,where,integer=false) {
  check((integer ? Number.isInteger(x) : Number.isFinite(x)) && x >= min && x <= max,
    where + ' must be ' + (integer?'a whole number ':'') + 'between '+min+' and '+max+'.');
}
function optional(x,...args) {
  if (x !== undefined) range(x,...args);
}
function string(x,n,where) {
  check(typeof x === 'string' && x.length <= n, where+' must be text of up to '+n+' characters.');
}
function list(x,min,max,where) {
  check(Array.isArray(x) && x.length >= min && x.length <= max, where+' requires '+min+'–'+max+' entries.');
}
function ids(xs,key) {
  const used = new Set();
  for (const x of xs) {
    check(x && typeof x === 'object' && !Array.isArray(x), 'Invalid '+key+'.');
    if (x.id == null) continue;
    check(typeof x.id==='string' && /^[\w.-]{1,48}$/.test(x.id) && !used.has(x.id), 'Missing, duplicate or invalid '+key+' ID.');
    used.add(x.id);
  }
}

const laneNumbers = {
  volume:[0,1.5], filter:[200,18000], octave:[-2,2,true], pan:[-1,1],
  room:[0,1], echo:[0,1], vibrato:[0,3], detune:[-100,100],
  attack:[.002,.8], release:[.01,2], noise:[0,1]
};
export function inspectScore(raw, voices) {
  check(raw?.version===2,'Choose a Toybox song file.');
  if (raw.ppq !== undefined) check(raw.ppq===PPQ,'Use 480 ticks per quarter note.');
  if (raw.name !== undefined) string(raw.name,44,'Name');
  if (raw.credit !== undefined) string(raw.credit,120,'Credit');
  optional(raw.bpm,60,200,'BPM',true);
  optional(raw.swing,0,.33,'Swing');
  optional(raw.sig,3,4,'Meter',true);
  const span=(raw.sig||4)*8;
  list(raw.order,1,MAX_CLIPS,'Arrangement');
  for (const p of raw.order) range(p,0,25,'Pattern',true);
  if(raw.clips!==undefined){
    list(raw.clips,raw.order.length,raw.order.length,'Clips');
    ids(raw.clips,'clip');
    for(const [i,c] of raw.clips.entries()){
      const loc='Clip '+(i+1)+' ';
      optional(c.start,0,span-1,loc+'start',true);
      optional(c.length,1,span-(c.start||0),loc+'length',true);
      optional(c.repeat,1,MAX_CLIPS,loc+'repeats',true);
      optional(c.transpose,-24,24,loc+'transpose',true);
    }
  }
  if(raw.loop!==undefined){
    const a=raw.clips?.findIndex(c=>c.id&&c.id===raw.loop?.from);
    const b=raw.clips?.findIndex(c=>c.id&&c.id===raw.loop?.to);
    check(a>=0&&b>=a,'Choose an existing clip for each loop boundary in timeline order.');
  }
  const at=(n,where)=>{
    range(n?.pattern,0,25,where+' pattern',true);
    range(n?.step,0,span-1,where+' step',true);
  };
  const warn=new Set();
  if(raw.markers!==undefined){
    list(raw.markers,0,832,'Cues');
    ids(raw.markers,'cue');
    const keys=new Set();
    for(const [i,m] of raw.markers.entries()){
      const loc='Cue '+(i+1);
      at(m,loc);
      string(m.name,32,loc+' name');
      check(m.name.trim().length>0,loc+' needs a name.');
      check(!m.channel||/^[A-H]$/.test(m.channel),loc+' needs a signal from A to H.');
      const key=(m.pattern||0)*32+m.step;
      check(!keys.has(key),'Only one cue fits at each step.');
      keys.add(key);
    }
  }
  list(raw.tracks,1,MAX_LANES,'Instrument lanes');
  ids(raw.tracks,'lane');
  if(raw.tapLane!==undefined)
    check(typeof raw.tapLane==='string'&&raw.tapLane&&raw.tracks.some(l=>l.id===raw.tapLane),'The Beat Tapper lane is missing.');
  let noteCount=0;
  for(const [i,l] of raw.tracks.entries()){
    const loc='Lane '+(i+1)+' ';
    list(l.notes,0,MAX_NOTES,loc+'notes');
    if(l.voice!==undefined)string(l.voice,64,loc+'voice');
    if(l.title!==undefined)string(l.title,36,loc+'name');
    if(l.layer!==undefined)string(l.layer,32,loc+'layer');
    if(voices && !['custom','drum'].includes(l.voice) && !voices.includes(l.voice))
      warn.add(loc+'uses Toy marimba because its patch is unavailable.');
    if(l.role!==undefined)check(ROLES.some(([id])=>id===l.role),loc+'has an unknown adaptive input.');
    if(l.shape!==undefined)check(WAVES.includes(l.shape),loc+'has an unknown waveform.');
    for(const k of ['mute','solo','invert'])if(l[k]!==undefined)check(typeof l[k]==='boolean',loc+k+' must be on or off.');
    for(const [k,[min,max,integer]] of Object.entries(laneNumbers))optional(l[k],min,max,loc+k,integer);
    if(l.pads!==undefined){
      list(l.pads,8,8,loc+'drum pads');
      for(const p of l.pads)range(p,0,7,loc+'drum pad',true);
    }
    if(l.gainMap!==undefined){
      list(l.gainMap,0,832,loc+'automation');
      for(const m of l.gainMap){
        at(m,loc+'automation');
        range(m.value,0,1.5,loc+'automation gain');
      }
    }
    for(const [j,n] of l.notes.entries()){
      const place=loc+'note '+(j+1)+' ';
      check(n && typeof n==='object',place+'is missing.');
      range(n.pitch,-36,48,place+'pitch',true);
      optional(n.pattern,0,25,place+'pattern',true);
      optional(n.slide,-24,24,place+'slide',true);
      optional(n.velocity,.05,1.5,place+'velocity');
      optional(n.delay,0,1-Number.EPSILON,place+'offset');
      if(n.step!==undefined){
        range(n.step,0,span-Number.EPSILON,place+'start');
        const tick=Math.round((n.step+(n.delay||0))*STEP_TICKS);
        check(tick<span*STEP_TICKS,place+'starts beyond the pattern.');
        check(n.tick===undefined||tick===n.tick,place+'has inconsistent start and tick values.');
      }else range(n.tick,0,span*STEP_TICKS-1,place+'tick',true);
      optional(n.length,1/STEP_TICKS,32,place+'length');
      optional(n.ticks,1,32*STEP_TICKS,place+'duration',true);
      if(n.ticks!==undefined&&n.length!==undefined)check(Math.round(n.length*STEP_TICKS)===n.ticks,place+'has inconsistent duration and tick values.');
      noteCount++;
    }
  }
  const score=cleanScore(raw);
  check(score.markers.length===(raw.markers?.length||0),'Some cues are incomplete.');
  check(score.tracks.reduce((n,l)=>n+l.notes.length,0)===noteCount,'Some notes are incomplete.');
  const compiled=requirePlayable(compileScore(score));
  if(compiled.peak>24)warn.add('Dense arrangement. Up to '+compiled.peak+' note starts share a step.');
  return {score,noteCount,warnings:[...warn]};
}
