// A cabinet reads an ordinary marked lane from the level-local score.
// Flatten the authored arrangement once, including pickups and the ending.
// Never emit game cues or silently drop a difficult chord.
import {songKey,trackReference} from './trackReference.js';
import {compileScore} from './score.js';
import {PPQ,scoreSizeProblem} from './arrangement.js';

export const tapNames=['Left','Jump','Right'];
// The editor shows what a full perfect streak on this arrangement can earn.
export const tapPoints=(combo,perfect)=>(perfect?100:50)*(1+Math.min(3,Math.floor(combo/8)));
export function compileChart(raw){
  if(raw?.version!==2||!raw.tapLane)throw Error('Mark one lane in Music Room → Beat blocks.');
  const problem=scoreSizeProblem(raw);
  if(problem)throw Error(problem);
  const index=Array.isArray(raw.tracks)?raw.tracks.findIndex(l=>l?.id===raw.tapLane):-1;
  if(!(index>=0))throw Error('The marked Beat Tapper lane is missing.');
  const l=raw.tracks[index];
  // Mute can reserve a chart lane for the cabinet without adding sound
  // to the level. Solo on the other instruments also leaves the chart alone.
  const song=compileScore({...raw,tracks:[{...l,mute:false,solo:false}]});
  const notes=[],beat=60/song.bpm;
  for(const [step,row] of song.steps.entries()){
    const swing=step%4===2?song.swing*2:0;
    for(const n of row){
      if(notes.length>=2048)throw Error('A Beat Tapper chart can have up to 2,048 taps.');
      const pitch=n.pitch;
      const lane=(n.pitch%3+3)%3;
      const tick=Math.round((step+swing+n.delay)*PPQ/4);
      notes.push({lane,pitch,tick,t:(song.sig+tick/PPQ)*beat,velocity:n.velocity,
        length:n.length,slide:n.slide||0});
    }
  }
  if(!notes.length)throw Error('Put at least one note in the marked lane and its active clips.');
  notes.sort((a,b)=>a.tick-b.tick||a.lane-b.lane);
  const last=[-1,-1,-1];
  for(const n of notes){
    if(n.t-last[n.lane]<.075||n.lane!==1&&n.t-last[2-n.lane]<.04)
      throw Error('Spread the taps at beat '+(1+n.tick/PPQ).toFixed(2)+'. Left and Right cannot be pressed together.');
    last[n.lane]=n.t;
  }
  const {notes:unused,...instrument}=song.tracks[0];
  const maximum=notes.reduce((sum,_,i)=>sum+tapPoints(i+1,true),0);
  return {name:song.name,instrument,notes,maximum,bpm:song.bpm,beat,sig:song.sig,
    end:Math.max((song.sig+song.steps.length/4)*beat,notes.at(-1).t+.4)+.45};
}

export function cabinetChart(level,value){
  const id=String(value||'').trim();
  if(!id)return {chart:null};
  const key=id==='@level'?songKey(trackReference(level)):id.replace(/^song:/,'');
  try{
    return {chart:compileChart(key?level?.ext?.songs?.[key]:null),key};
  }catch(e){return {chart:null,key,error:e.message}}
}
