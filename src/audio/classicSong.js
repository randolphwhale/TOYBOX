// Legacy sequencer files use degree numbers and a single loop of up to 64
// columns. Keep runtime interpretation and editable copies on one decoder.
// Conversion is opt-in. It never changes or republishes the original file.
import {SCALES} from './tracks.js';
import {freshScore,lane,cleanScore} from './score.js';

const scales={pentatonic:[0,2,4,7,9],major:SCALES.major,minor:SCALES.minor,blues:SCALES.blues,
  chromatic:[0,1,2,3,4,5,6,7,8,9,10,11]};
// Early projects called the untrimmed pad ‘lead’. Keep that alias when
// creating an editable copy, so the new missing-patch fallback stays silent.
const voices={lead:'pad',bell:'bell',marimba:'marimba',synth:'saw_lead',flute:'flute',
  bass:'sub',pluck:'pluck',horn:'brass',organ:'organ',chip:'chip'};
const limit=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
export const classicVoice=v=>Object.hasOwn(voices,v)?voices[v]:v;
export const isClassic=s=>(s?.version==null||s.version===1)&&Array.isArray(s?.tracks)&&
  s.tracks.length>0&&s.tracks.some(t=>Array.isArray(t?.steps));
export function classicTrack(sp){
  const tracks=sp.tracks.slice(0,6).map(t=>({
    voice:String(t?.voice||'bell'),steps:Array.isArray(t?.steps)?t.steps.slice(0,64):[],
    vol:Number.isFinite(+t?.volume)?limit(+t.volume,0,1.5):1,
    oct:limit(Math.round(+t?.octave||0),-2,2)
  }));
  const len=Math.max(1,...tracks.map(t=>t.steps.length));
  const sig=+sp.sig===3?3:4,steps=sig*4;
  const per=+sp.bars>0?Math.max(1,Math.round((+sp.bars*steps)/len)):2;
  return {bpm:limit(+sp.bpm||110,60,200),sig,steps,swing:limit(+sp.swing||0,0,.33),
    root:limit(Math.round(+sp.root||0),-12,12),
    scaleArr:Object.hasOwn(scales,sp.scale)?scales[sp.scale]:scales.pentatonic,
    song:{len,per,tracks}};
}
export function classicPitch(tr,track,n){
  if(track.voice==='drum')return ((n%8)+8)%8;
  const sc=tr.scaleArr,L=sc.length;
  return tr.root+sc[((n%L)+L)%L]+12*Math.floor(n/L)+12*track.oct+(track.voice==='bass'?-12:0);
}

export function classicScore(raw,name='Classic song'){
  if(!isClassic(raw))throw Error('This is not a classic sequencer file.');
  if(raw.tracks.length>6||raw.tracks.some(t=>!Array.isArray(t?.steps)||t.steps.length>64))
    throw Error('Editable classic songs support six lanes and 64 steps.');
  const tr=classicTrack(raw),{len,per,tracks}=tr.song;
  const width=tr.sig*8,total=len*per;
  if(total>32*width)throw Error('This classic song runs past 64 bars.');
  const score=freshScore(raw.name||name);
  score.bpm=tr.bpm;score.sig=tr.sig;score.credit=raw.credit;
  // Swing in the original follows odd source steps. Bake that delay into
  // each onset when source steps do not each occupy two sixteenths.
  score.swing=per===2?tr.swing:0;
  score.tracks=tracks.map(t=>({...lane(classicVoice(t.voice)),volume:t.vol}));
  const cells=Array.from({length:Math.ceil(total/width)},()=>tracks.map(()=>[]));
  for(const [i,t] of tracks.entries()){
    let low=-2,high=2;
    for(const [index,value] of t.steps.entries()){
      if(value==null||value===''||value==='-')continue;
      const n=Math.round(+(typeof value==='object'?value.n:value));
      if(!Number.isFinite(n))throw Error('Check classic lane '+(i+1)+', step '+(index+1)+'.');
      const pitch=classicPitch(tr,t,n);
      const start=index*per,length=(typeof value==='object'?limit(+value.len||1,1,16):1)*per;
      if(length>32)throw Error('A classic note lasts more than 32 sixteenths.');
      if(t.voice!=='drum'){
        low=Math.max(low,Math.ceil((pitch-48)/12));
        high=Math.min(high,Math.floor((pitch+36)/12));
      }
      const delay=per!==2&&index%2?tr.swing*2:0;
      cells[Math.floor(start/width)][i].push({step:start%width,pitch,delay,length,velocity:1});
    }
    if(low>high)throw Error('Classic lane '+(i+1)+' exceeds the piano range.');
    score.tracks[i].octave=t.voice==='drum'?0:limit(t.oct,low,high);
  }
  score.order=[];score.clips=[];
  const patterns=new Map();
  for(const [k,notes] of cells.entries()){
    const key=JSON.stringify(notes);
    let pattern=patterns.get(key);
    if(pattern==null){
      pattern=patterns.size;
      if(pattern>=26)throw Error('This classic song needs more than 26 unique patterns.');
      patterns.set(key,pattern);
      for(const [i,row] of notes.entries()){
        const l=score.tracks[i];
        for(const n of row)l.notes.push({...n,pattern,pitch:n.pitch-12*l.octave});
      }
    }
    score.order.push(pattern);
    score.clips.push({start:0,length:Math.min(width,total-k*width),repeat:1,transpose:0});
  }
  return cleanScore(score);
}
