// One listener model for the level and the isolated map. The caller supplies
// time and audio data. Sampling has no dependency on timers, sound or saves.
import {matchesSchedule} from '../systems/calendar.js';
import {edgeOf,speakerAt,strongest} from './zoneMix.js';
import {cueAtOrAfter} from './arrangement.js';

const clamp=(x,max=1)=>Math.min(max,Math.max(0,Number(x)||0));
const volume=z=>z.scale.x*z.scale.y*z.scale.z*(z.round?Math.PI/4:1);
const rank=z=>+z.part.props.musicPriority||0;
export const musicZone=o=>!!(o&&(o.musicCue||+o.musicLayer||o.musicStem||+o.musicFilter||o.musicEnterMotif||o.musicExitMotif));

export function compareZone(a,b){
  const priority=rank(b)-rank(a),size=volume(a)-volume(b);
  if(priority||size)return priority||size;
  return String(a.part.id)<String(b.part.id)?-1:String(a.part.id)===String(b.part.id)?0:1;
}

export function fadeDuration(o={},enter=true,bpm=120,sig=4){
  const value=enter?o.musicFade??1:o.musicExit??1.5;
  const unit=o.musicFadeUnit;
  const scale=unit==='bars'?(sig===3?3:4)*60/bpm:unit==='beats'?60/bpm:1;
  return clamp(+value*scale,12);
}
// Shared by the gameplay director and editor listener. Null preserves the
// shared beat. Absolute starts are in sixteenth notes on the target score.
export function sectionStep(next,leaving,score,resume=0){
  if(!next)return leaving?.musicLeave==='restart'?0:null;
  if(next.musicPosition==='restart')return 0;
  if(next.musicPosition==='resume')return resume;
  if(next.musicPosition==='marker'){
    const name=String(next.musicTo||'').trim();
    return score?.cues.find(c=>c.marker.name===name||c.marker.id===name)?.index??null;
  }
  return null;
}
export function boundary(sync,marker,clock,theme){
  if(sync==='marker'){
    const tick=cueAtOrAfter(theme,String(marker||'').trim(),Math.ceil(clock.beats*4-1e-7));
    if(tick!=null)return tick/4;
  }
  const div=sync==='beat'?1:sync==='bar'||sync==='marker'?clock.sig:0;
  return div?Math.ceil((clock.beats-1e-7)/div)*div:clock.beats;
}
function contains(z,p,pad){
  if(z.zoneContains)return z.zoneContains(p,pad);
  if(p.y<z.pos.y-pad||p.y>z.pos.y+3*z.scale.y+pad)return false;
  if(!z.round)return edgeOf(z,p)>=-pad;
  const x=p.x-z.pos.x,d=p.z-z.pos.z,c=Math.cos(z.yaw),s=Math.sin(z.yaw);
  return Math.hypot((x*c-d*s)/(2*z.scale.x+pad),(x*s+d*c)/(2*z.scale.z+pad))<=1;
}
function facing(o,z,p,last){
  if(!last||!['front','back'].includes(o.musicDirection))return true;
  const dz=(p.z-last.z)*Math.cos(z.yaw)+(p.x-last.x)*Math.sin(z.yaw);
  return o.musicDirection==='front'?dz>.0001:dz<-.0001;
}
export function zoneSchedule(o,clock,weather,save){
  return (!o.musicTime||o.musicTime==='any'||o.musicTime===clock?.phase) &&
    (!o.musicSchedule||matchesSchedule(o.musicSchedule,clock,weather,save));
}

export function createZoneDirector(){
  const states=new Map(),admission=new Map();
  let last=null;
  return {
    clear(){states.clear();admission.clear();last=null},
    remove(zone){states.delete(zone);admission.delete(zone)},
    sample(zones,pos,{clock,theme,time=0,dt=.016,calendar,weather,save,matrix,
      schedules=true,resolve,immediate=false,releaseOutside=false}){
      const active=[],voices=[],waiting=[],entered=[],left=[],missing=[],areas=Object.create(null);
      let intensity=0,filter=18000,closed=0;
      for(const z of zones){
        const o=z.part.props;
        let state=states.get(z);
        if(!pos||z.inactive||z.alive===false){states.delete(z);admission.delete(z);continue}
        const margin=state?.present?clamp(o.musicMargin??.35,4):.05;
        let inside=contains(z,pos,margin);
        // Direction belongs to the physical crossing. Turning after entering
        // from the wrong side cannot admit the listener without a new entry.
        if(!inside)admission.delete(z);
        else if(o.musicDirection==='front'||o.musicDirection==='back'){
          if(!admission.has(z))admission.set(z,facing(o,z,pos,last));
          inside=admission.get(z);
        }
        if(inside&&schedules&&!zoneSchedule(o,calendar,weather,save)){
          inside=false;closed++;
        }
        const cue=String(o.musicCue||'').trim();
        const valid=inside&&cue&&cue!=='silence'?resolve(cue):cue;
        if(inside&&cue&&!valid)missing.push(cue);
        if(!inside&&!state)continue;
        if(!state){
          state={present:false,on:false,at:null,level:0};
          states.set(z,state);
        }
        if(state.present!==inside){
          state.present=inside;state.since=time;state.at=null;
        }
        if(state.on!==inside){
          const ready=!inside||time+1e-7>=state.since+clamp(o.musicStay,12);
          if(state.at==null&&ready){
            const sync=inside?o.musicSync:o.musicExitSync&&o.musicExitSync!=='same'?o.musicExitSync:o.musicSync;
            const marker=inside?o.musicMarker:o.musicExitMarker||o.musicMarker;
            state.at=boundary(sync,marker,clock,theme);
          }
          if(immediate||(releaseOutside&&!inside)||(state.at!=null&&clock.beats+1e-7>=state.at)){
            state.on=inside;state.at=null;
            (inside?entered:left).push(z);
          }else waiting.push({zone:z,enter:inside,at:state.at,stay:!ready});
        }else state.at=null;
        if(o.musicSpatial){
          // A speaker can wait for the same marker, stay time or beat as
          // an area theme, but never takes ownership of that theme.
          if(state.on&&inside&&valid&&cue!=='silence'){
            const speaker=speakerAt(z,pos,matrix);
            if(speaker.gain>.0001)voices.push(speaker);
          }
          if(!state.on&&!inside)states.delete(z);
          continue;
        }
        if(state.on)active.push(z);
        const seconds=fadeDuration(o,state.on,clock.bpm,clock.sig);
        const delta=!seconds||immediate||(releaseOutside&&!inside)?1:clamp(dt/seconds);
        state.level=state.on?Math.min(1,state.level+delta):Math.max(0,state.level-delta);
        if(state.level<=0&&!state.on&&!inside){states.delete(z);continue}
        const feather=+o.musicFeather>0?clamp(edgeOf(z,pos)/o.musicFeather):1;
        const level=state.level*feather;
        intensity=Math.max(intensity,level*clamp(o.musicLayer));
        const name=String(o.musicStem||'').trim().slice(0,32);
        if(name)areas[name]=Math.max(areas[name]||0,level*clamp(o.musicStemGain??1));
        if(+o.musicFilter>0){
          const hz=Math.max(200,Math.min(18000,+o.musicFilter));
          filter=Math.min(filter,18000*Math.pow(hz/18000,level));
        }
      }
      last=pos?{x:pos.x,z:pos.z}:null;
      active.sort(compareZone);
      waiting.sort((a,b)=>(a.at??Infinity)-(b.at??Infinity)||compareZone(a.zone,b.zone));
      const winner=active.find(z=>{
        const cue=String(z.part.props.musicCue||'').trim();
        return cue==='silence'||(cue&&resolve(cue));
      });
      return {winner,active,waiting,entered,left,speakers:strongest(voices),intensity,areas,filter,missing,closed};
    }
  };
}
