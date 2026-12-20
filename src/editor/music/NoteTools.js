import {STEP_TICKS,stepTick,noteTicks,MAX_NOTES,MAX_CLIPS,makeId,checkDuration} from '../../audio/arrangement.js';
import {clamp,lane} from '../../audio/score.js';

const mod=(v,d)=>(v%d+d)%d;
const pitch=n=>Math.round(clamp(n,-36,48,0));
export function setTick(n,tick,width){
  const t=Math.round(clamp(tick,0,width*STEP_TICKS-1,0));
  n.step=Math.floor(t/STEP_TICKS);
  n.delay=(t%STEP_TICKS)/STEP_TICKS;
  return n;
}
export function duration(n,ticks){
  n.length=Math.round(clamp(ticks,1,32*STEP_TICKS,STEP_TICKS))/STEP_TICKS;
  return n;
}
export function transform(notes,action,arg,width,drums=false){
  if(!notes.length)return;
  const durationTicks=width*STEP_TICKS;
  const minStart=Math.min(...notes.map(stepTick));
  const maxEnd=Math.max(...notes.map(n=>stepTick(n)+noteTicks(n)));
  const middle=Math.round((Math.min(...notes.map(n=>n.pitch))+Math.max(...notes.map(n=>n.pitch)))/2);
  const shift=(n,d)=>setTick(n,mod(stepTick(n)+d,durationTicks),width);
  const edits=notes.map(n=>{
    const copy={...n};
    switch(action){
      case 'transpose':if(!drums)copy.pitch+=arg;break;
      case 'invert':if(!drums)copy.pitch=2*middle-n.pitch;break;
      case 'reverse':setTick(copy,minStart+maxEnd-stepTick(n)-noteTicks(n),width);break;
      case 'nudge':shift(copy,arg);break;
      case 'gate':duration(copy,noteTicks(n)*arg);break;
      case 'velocity':copy.velocity=clamp(n.velocity+arg,.05,1.5,1);break;
      case 'quantize':{
        const t=stepTick(n);
        const snapped=Math.min(Math.round(t/arg),Math.floor((durationTicks-1)/arg))*arg;
        setTick(copy,snapped,width);
        break;
      }
      default:throw Error('Unknown note edit.');
    }
    if(copy.pitch!==pitch(copy.pitch))throw Error('That edit would move notes beyond C1–C8.');
    return copy;
  });
  for(let i=0;i<notes.length;i++)Object.assign(notes[i],edits[i]);
}

export function pasteNotes(copied,at,pattern,target,width){
  if(target.notes.length+copied.length>MAX_NOTES)throw Error('A lane holds up to 4,096 notes.');
  const offset=at*STEP_TICKS-Math.min(...copied.map(stepTick));
  if(copied.some(n=>stepTick(n)+offset>=width*STEP_TICKS))throw Error('Move the cursor earlier to fit this phrase.');
  const items=copied.map(n=>setTick({...n,pattern},stepTick(n)+offset,width));
  target.notes.push(...items);
  return items;
}

function nextPattern(song){
  const used=new Set(song.order);
  let p=0;
  while(used.has(p))p++;
  if(p>=26)throw Error('All 26 patterns are in use. Link an existing letter.');
  return p;
}
function copyPattern(song,from,to){
  const copy=(items,cues=false)=>{
    const kept=items.filter(n=>n.pattern!==to);
    if(from==null)return kept;
    for(const n of items){
      if(n.pattern!==from)continue;
      const item={...n,pattern:to};
      if(cues)item.id=makeId('cue',kept);
      kept.push(item);
    }
    return kept;
  };
  const tracks=song.tracks.map(l=>({...l,notes:copy(l.notes),gainMap:copy(l.gainMap)}));
  if(tracks.some(l=>l.notes.length>MAX_NOTES))throw Error('This variation would exceed 4,096 notes on a lane.');
  song.tracks=tracks;
  song.markers=copy(song.markers,true);
}

// Arrange only clip references until the user explicitly asks for a variation.
// Unlinking preserves trim, repeat count, pitch and loop endpoints.
export function arrange(song,index,action,arg){
  const clip=song.clips[index],p=song.order[index];
  if(action==='unlink'){
    const to=nextPattern(song);copyPattern(song,p,to);song.order[index]=to;return index;
  }
  if(action==='remove'){
    if(song.order.length===1)throw Error('Keep at least one clip.');
    song.order.splice(index,1);song.clips.splice(index,1);
    if(song.loop?.from===clip.id||song.loop?.to===clip.id)delete song.loop;
    return Math.max(0,index-1);
  }
  if(action==='move'){
    const to=index+arg;
    if(to<0||to>=song.order.length)return index;
    for(const list of [song.order,song.clips])[list[index],list[to]]=[list[to],list[index]];
    if(song.loop&&song.clips.findIndex(c=>c.id===song.loop.from)>song.clips.findIndex(c=>c.id===song.loop.to)){
      [song.loop.from,song.loop.to]=[song.loop.to,song.loop.from];
    }
    return to;
  }
  if(song.order.length>=MAX_CLIPS)throw Error('A song holds up to 32 clips.');
  const id=makeId('clip',song.clips),width=song.sig*8;
  const created=action==='blank'?{id,start:0,length:width,repeat:1,transpose:0}:{...clip,id};
  if(action==='split'){
    if(clip.repeat!==1)throw Error('Set repeats to one before splitting this clip.');
    if(arg<=clip.start||arg>=clip.start+clip.length)throw Error('Select a step inside the clip to split there.');
    created.start=arg;created.length=clip.length-(arg-clip.start);
    clip.length=arg-clip.start;
    if(song.loop?.to===clip.id)song.loop.to=id;
  }else checkDuration({...song,clips:[...song.clips,created]});
  const to=['link','split'].includes(action)?p:nextPattern(song);
  if(to!==p)copyPattern(song,action==='blank'?null:p,to);
  song.order.splice(index+1,0,to);
  song.clips.splice(index+1,0,created);
  return index+1;
}

export function meter(song,sig){
  if(sig===song.sig)return;
  const oldWidth=song.sig*8,newWidth=sig*8;
  const occupied=[song.markers,...song.tracks.flatMap(l=>[l.notes,l.gainMap])];
  if(occupied.some(list=>list.some(n=>n.step>=newWidth))){
    throw Error('Move notes, cues and automation from steps 25–32 before changing to 3/4.');
  }
  const clips=song.clips.map(c=>{
    if(c.start===0&&c.length===oldWidth)return {...c,length:newWidth};
    if(c.start+c.length>newWidth)throw Error('A clip uses steps 25–32. Adjust its trim first.');
    return c;
  });
  checkDuration({...song,sig,clips});
  song.clips=clips;song.sig=sig;
}

export function answers(instrument,pattern,sig,bar=0){
  const size=sig*4;
  const source=instrument.notes.filter(n=>n.pattern===pattern&&Math.floor(n.step/size)===bar)
    .sort((a,b)=>stepTick(a)-stepTick(b)||a.pitch-b.pitch);
  if(!source.length)return [];
  const shift=(1-2*bar)*size,drums=instrument.voice==='drum';
  const copy=n=>({...n,step:n.step+shift});
  const mirror=source.map((n,i)=>({...copy(n),pitch:source[source.length-1-i].pitch}));
  const home=source.map(copy);
  const last=home.at(-1);
  last.pitch=drums?0:pitch(Math.round(last.pitch/12)*12);
  last.length=Math.max(last.length,size-(last.step%size)-last.delay);
  const gaps=home.filter(n=>n.step%size<size-4);
  for(const n of gaps)n.length=Math.min(n.length,size-4-n.step%size-n.delay);
  const fill=[3,1,4,0].map((pitch,i)=>({
    pattern,step:(2-bar)*size-4+i,pitch,velocity:[.62,.75,.45,.95][i],delay:i===1?.125:0,length:1
  }));
  return [
    {title:'Turn around',notes:mirror},
    {title:drums?'Land on kick':'Land on C',notes:home},
    {title:'Make room for drums',notes:gaps,fill}
  ];
}

export function writeAnswer(song,index,pattern,bar,answer){
  const size=song.sig*4,part=song.tracks[index];
  const keep=n=>n.pattern!==pattern||Math.floor(n.step/size)===bar;
  const next=part.notes.filter(keep);
  next.push(...answer.notes.map(n=>({...n})));
  if(next.length>MAX_NOTES)throw Error('The answer would exceed 4,096 notes.');
  if(answer.fill){
    let drums=part.voice==='drum'?part:song.tracks.find(l=>l.voice==='drum');
    if(!drums){
      if(song.tracks.length>=12)throw Error('Add a drum instrument before choosing a fill.');
      drums=lane('drum');drums.id=makeId('lane',song.tracks);song.tracks.push(drums);
    }
    const targets=drums===part?next:drums.notes;
    const extra=answer.fill.filter(n=>!targets.some(t=>t.pattern===n.pattern&&t.step===n.step&&t.pitch===n.pitch));
    if(extra.length+targets.length>MAX_NOTES)throw Error('The fill would exceed 4,096 drum notes.');
    targets.push(...extra.map(n=>({...n})));
  }
  part.notes=next;
}

// Generate suggestions inside the current pattern only. Move a whole chord
// into the lower octave when the highest note would exceed the range.
export function guideNotes(instrument,pattern,sig){
  const notes=instrument.notes.filter(n=>n.pattern===pattern).sort((a,b)=>stepTick(a)-stepTick(b));
  const chords=[[0,4,7],[2,5,9],[4,7,11],[5,9,12],[7,11,14],[9,12,16]];
  const suggestions=[];
  for(let bar=0;bar<2;bar++)for(let half=0;half<2;half++){
    const step=bar*sig*4+half*sig*2;
    const phrase=notes.filter(n=>n.step>=step&&n.step<step+sig*2);
    if(!phrase.length)continue;
    const score=c=>phrase.reduce((total,n,i)=>total+(c.some(p=>mod(p,12)===mod(n.pitch,12))?i?1:3:0),0);
    const chord=chords.slice().sort((a,b)=>score(b)-score(a))[0];
    const octave=Math.round(clamp(Math.floor(phrase[0].pitch/12),-1,2,0))*12;
    const notesFor=(pitches,velocity)=>pitches.map(p=>({pattern,step,pitch:p+octave,length:sig*2-.5,velocity,delay:0}));
    suggestions.push({kind:'Bass',notes:notesFor([chord[0]-24],.68)});
    suggestions.push({kind:'Chord',notes:notesFor(chord.map(p=>p-12),.38)});
  }
  return suggestions;
}
export function acceptGuide(song,guide){
  const voice=guide.kind==='Bass'?'sub':'epiano';
  let target=song.tracks.find(l=>l.voice===voice);
  if(!target){
    if(song.tracks.length>=12)throw Error('Free an instrument lane to add accompaniment.');
    target=lane(voice);target.id=makeId('lane',song.tracks);song.tracks.push(target);
  }
  const extra=guide.notes.filter(n=>!target.notes.some(t=>t.pattern===n.pattern&&t.step===n.step&&t.pitch===n.pitch));
  if(!extra.length)return false;
  if(target.notes.length+extra.length>MAX_NOTES)throw Error('That instrument already holds 4,096 notes.');
  target.notes.push(...extra.map(n=>({...n})));
  return true;
}

export function beatGuide(part,beat,band='A'){
  if(part.type==='carni_beat_blocks'){
    const offset=Math.round(clamp(part.props?.offset,-16,16,0));
    const every=Math.round(clamp(part.props?.every,1,8,2));
    const active=mod(Math.floor((beat+offset)/every),2)===0?'A':'B';
    return active===band;
  }
  const hazard=part.type==='ch_beat_spikes'||part.type==='ch_beat_flame';
  const max=hazard?16:8;
  const n=Math.floor(beat+Math.round(clamp(part.props?.offset,-max,max,0)));
  switch(part.type){
    case 'ch_beat_red':return mod(n,4)<2;
    case 'ch_beat_blue':return mod(n,4)>=2;
    case 'ch_beat_yellow':return mod(n,2)===0;
    case 'ch_beat_green':return mod(n,2)===1;
    default:{
      const pattern=String(part.props?.pattern??(part.type==='ch_beat_flame'?'x.x.':'x...')).replace(/\s+/g,'');
      return pattern[mod(n,pattern.length)]==='x';
    }
  }
}
