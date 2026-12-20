import {rememberVoice} from './voiceBank.js';

// Cache identical dry attacks in memory. Every start still belongs to the
// ordinary scheduler. Swing, late notes, seeks, crossfades, pan and the shared
// effects buses remain live. It is safe to start or cancel halfway through a bar.
// No rendered samples enter a level, song, save or project.
const MAX_BYTES=12*1024*1024;
const MAX_STAMPS=256;
const MAX_GROUPS=4096;
const noiseVoices=new Set(['drum','flute','ney']);
const wait=n=>new Promise(resolve=>setTimeout(resolve,n));
let previous=Promise.resolve();

function stable(lane){
  return lane.role==='always'&&!noiseVoices.has(lane.voice)&&
    !(lane.voice==='custom'&&lane.noise>0);
}

// Time until all sources have stopped. The bell has the longest stretch
// (1.6 times the written duration). Custom synth releases can last 2 s.
export function stampSpan(lane,n,sd){
  const length=Math.min(8,n.length*sd);
  if(lane.voice==='custom')return Math.max(.02,length)+lane.release+.06;
  if(lane.voice==='drum')return 2;
  return Math.max(.8,1.6*length)+.06;
}

export async function planAttacks(score,sd,rate,closed=()=>false){
  const rows=new Map();
  for(const row of score.steps)rows.set(row,(rows.get(row)||0)+1);
  const eligible=score.tracks.map(stable),groups=new Map();
  let deadline=performance.now()+4;
  for(const [row,occurrences] of rows){
    if(closed())return null;
    if(performance.now()>deadline){
      await wait(8);deadline=performance.now()+4;
      if(closed())return null;
    }
    const strikes=new Map();
    for(const n of row){
      if(!eligible[n.i]||n.velocity<.001)continue;
      const when=n.i+'@'+n.delay;
      if(!strikes.has(when))strikes.set(when,[]);
      strikes.get(when).push(n);
    }
    for(const notes of strikes.values()){
      const i=notes[0].i,lane=score.tracks[i];
      const key=i+JSON.stringify(notes.map(n=>[n.pitch,n.length,n.velocity,n.slide]));
      let group=groups.get(key);
      if(!group){
        if(groups.size>=MAX_GROUPS)continue;
        const frames=Math.ceil(rate*Math.max(...notes.map(n=>stampSpan(lane,n,sd))));
        group={lane,notes,frames,strikes:[],plays:0};
        groups.set(key,group);
      }
      group.strikes.push(notes);
      group.plays+=occurrences;
    }
  }
  // Prefer high-density chords and phrases that repeat within a single pass.
  const priority=g=>g.plays*g.notes.length/g.frames;
  const ranked=[...groups.values()].sort((a,b)=>priority(b)-priority(a));
  let frames=0,stamps=0;
  const batches=[];
  for(const group of ranked){
    if(stamps+group.notes.length>MAX_STAMPS || (frames+group.frames+4)*4>MAX_BYTES)continue;
    group.at=frames/rate;
    frames+=group.frames+4;
    stamps+=group.notes.length;
    batches.push(group);
  }
  return {frames,batches};
}

export function stableLayers(score,bpm,rate,stamp){
  const AC=globalThis.OfflineAudioContext||globalThis.webkitOfflineAudioContext;
  let cancelled=false,audio=null,attacks=null;
  const stats={state:AC?'warming':'unavailable',groups:0,hits:0,bytes:0};
  const sd=15/bpm;
  async function prepare(){
    if(cancelled)return;
    const plan=await planAttacks(score,sd,rate,()=>cancelled);
    if(cancelled||!plan)return;
    if(!plan.frames){stats.state='live';return}
    const context=new AC(1,plan.frames,rate);
    const out=context.createGain();
    out.connect(context.destination);
    const records=new WeakMap();
    for(const group of plan.batches){
      for(const n of group.notes)stamp(group.lane,n,out,group.at,sd);
      for(const notes of group.strikes){
        records.set(notes[0],{at:group.at,span:group.frames/rate});
        for(let i=1;i<notes.length;i++)records.set(notes[i],false);
      }
    }
    const buffer=await context.startRendering();
    if(cancelled)return;
    audio=buffer;attacks=records;
    stats.state='ready';
    stats.bytes=buffer.length*4;stats.groups=plan.batches.length;
  }
  // Do not queue render jobs while scrubbing a score, painting or repeatedly
  // crossing a threshold. Only one offline job can render at a time.
  const ready=AC?wait(250).then(()=>{
    if(cancelled)return;
    previous=previous.then(prepare).catch(()=>{if(!cancelled)stats.state='unavailable'});
    return previous;
  }):Promise.resolve();
  return {
    stats,ready,bpm,
    dispose(){
      cancelled=true;
      audio=attacks=null;
      stats.bytes=0;stats.state='off';
    },
    play(n,out,at){
      const strike=attacks?.get(n);
      if(strike===undefined)return false;
      if(strike===false)return true;
      const node=out.context.createBufferSource();
      try{
        node.buffer=audio;node.connect(out);
        node.start(at,strike.at,strike.span);
        rememberVoice(out,node,at);stats.hits++;
        return true;
      }catch{
        node.disconnect();
        audio=attacks=null;stats.bytes=0;stats.state='unavailable';
        return false;
      }
    }
  };
}
