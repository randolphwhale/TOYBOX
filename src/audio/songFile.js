// Portable score interchange. All deltas stay in PPQ ticks until notes are paired.
// No synth, DOM, level or clock state is touched during the preview.
import {freshScore,lane,cleanScore,compileScore} from './score.js';
import {levelTempo,songKey,trackReference} from './trackReference.js';
import {MAX_ONSETS,STEP_TICKS} from './arrangement.js';
const programs={4:'epiano',8:'celesta',11:'vibes',12:'marimba',14:'bell',19:'organ',24:'lute',38:'sub',46:'harp',48:'strings',52:'choir',58:'tuba',61:'brass',73:'flute',80:'square_lead'};
function patch(program){
 return programs[program]||['epiano','marimba','organ','lute','sub','strings','strings','brass','flute','flute','saw_lead','pad','bell','koto','vibes','chip'][program>>3];
}
const drumKey=[36,38,42,45,39,46,37,49];
function percussion(k){
 const index=drumKey.indexOf(k);
 if(index>=0)return index;
 return k===35?0:k===40?1:k===44?2:[41,43,47,48,50].includes(k)?3:k>48?7:4;
}
export function importMidi(buffer,name='MIDI tune'){
 const b=buffer instanceof Uint8Array?buffer:new Uint8Array(buffer);
 if(b.length>8000000)throw Error('MIDI exceeds 8 MB');
 let i=0,end=b.length;
 const need=n=>{if(i+n>end)throw Error('Incomplete MIDI chunk')};
 const byte=()=>{need(1);return b[i++]};
 const u16=()=>byte()*256+byte(),u32=()=>u16()*65536+u16();
 const chunk=id=>{if(u32()!==id)throw Error('Unexpected MIDI header');const size=u32();need(size);return i+size};
 function delta(){let x=0;for(let k=0;k<4;k++){const c=byte();x=x*128+(c&127);if(!(c&128))return x}throw Error('Invalid MIDI delta')}
 const header=chunk(0x4d546864);
 if(header-i<6)throw Error('Missing MIDI header');
 const type=u16(),count=u16(),division=u16();i=header;
 if(type>1||!count||count>256||type===0&&count!==1)throw Error('Choose a type 0 or 1 MIDI file with up to 256 tracks');
 if(!division||division>=32768)throw Error('Use a beat-based MIDI file instead of SMPTE time');
 const score=freshScore(name), warnings=new Set(), sources=new Map(), cues=[], decoder=new TextDecoder(), poly=new Map();
 score.tracks=[];score.bpm=120;
 let span=32,events=0,noteCount=0,firstTempo=Infinity,lastStep=0,ending=0;
 const warn=m=>warnings.add(m);
 const steps=t=>t*4/division;
 function finish(note,time){
   note.length=steps(time)-note.start;
   if(note.length<1/STEP_TICKS||note.length>32)warn('Lengths outside 1 tick to 32 steps are shortened or extended.');
 }
 for(let track=0;track<count;track++){
   end=chunk(0x4d54726b);
   let clock=0,running=0;
   const patches=new Uint8Array(16),pan=new Float32Array(16),open=new Map();
   while(i<end){
     if(++events>200000)throw Error('Over 200,000 MIDI events');
     clock+=delta();
     let status=byte();
     if(status<128){if(!running)throw Error('Missing MIDI status');status=running;i--}
     running=status<240?status:0;
     if(status===255){
       const tag=byte(),size=delta();need(size);
       if(tag===81&&size===3){
         const rate=b[i]*65536+b[i+1]*256+b[i+2];
         if(!rate)throw Error('Invalid MIDI tempo');
         if(firstTempo!==Infinity)warn('Only the first tempo is used.');
         if(clock<firstTempo){firstTempo=clock;score.bpm=Math.round(60000000/rate)}
       }
       if(tag===88&&size>=2){
         if(track===0&&clock===0&&!noteCount&&b[i+1]===2&&[3,4].includes(b[i])){score.sig=b[i];span=8*score.sig}
         else if(b[i]!==score.sig||b[i+1]!==2)warn('Beat spacing is preserved in the starting meter.');
       }
       if(tag===6&&size){
         if(cues.length>=832)throw Error('More than 832 markers');
         cues.push([Math.round(steps(clock)),decoder.decode(b.subarray(i,i+Math.min(128,size))).trim()]);
       }
       if(tag===2)score.credit=decoder.decode(b.subarray(i,i+Math.min(400,size)));
       i+=size;if(tag===47)break;
       continue;
     }
     if(status===240||status===247){const size=delta();need(size);i+=size;warn('Device-specific events are ignored.');continue}
     if(status>=240)throw Error('Invalid MIDI event');
     const ch=status&15,op=status>>4,a=byte(),v=op===12||op===13?0:byte();
     if(a>127||v>127)throw Error('Invalid MIDI data byte');
     if(op===12){patches[ch]=a;continue}
     if(op===11&&a===10){
       // Controller 10 is pan. The following byte carries the position.
       const next=(v-64)/(v<64?64:63);
       if(sources.has([track,ch,patches[ch]].join('_'))&&Math.abs(next-pan[ch])>1e-6)
         warn('Moving pan uses the position at the first note of each instrument.');
       pan[ch]=next;
       continue;
     }
     if(op!==8&&op!==9){warn('Pitch bends, expression and controllers other than initial pan are ignored.');continue}
     const key=ch*128+a;
     if(op===8||v===0){
       const queue=open.get(key);if(queue?.length)finish(queue.shift(),clock);
       continue;
     }
     const src=[track,ch,patches[ch]].join('_');
     if(!sources.has(src)){
       if(sources.size>=12)throw Error('Over 12 instrument lanes. Export fewer channels or program changes.');
       const l=lane(ch===9?'drum':patch(patches[ch]));l.pan=pan[ch];l.volume=1;sources.set(src,l);score.tracks.push(l);
     }
     const l=sources.get(src);
     if(l.notes.length>=4096)throw Error('A lane exceeds 4,096 notes');
     const start=Math.round(steps(clock)*STEP_TICKS)/STEP_TICKS,at=Math.floor(start);
     if(at>=span*32)throw Error('Over 64 bars. Choose a shorter passage.');
     poly.set(at,(poly.get(at)||0)+1);
     if(poly.get(at)>MAX_ONSETS)throw Error('More than '+MAX_ONSETS+' notes in a step. Split the arrangement.');
     if(poly.get(at)>24)warn('A dense passage contains more than 24 note starts per step.');
     const pitch=ch===9?percussion(a):a-60;
     if(ch===9&&!drumKey.includes(a))warn('Extra drum sounds use the closest toy percussion.');
     if(pitch<-36||pitch>48)warn('Pitches outside C1–C8 move to the nearest supported note.');
     if(Math.abs(start-steps(clock))>1e-8)warn('Fine offsets use the nearest of 480 ticks per beat.');
     const note={pattern:Math.floor(at/span),step:at%span,pitch,start,delay:start-at,velocity:v/96};
     if(!open.has(key))open.set(key,[]);open.get(key).push(note);l.notes.push(note);noteCount++;lastStep=Math.max(lastStep,at);
   }
   for(const queue of open.values())for(const n of queue){finish(n,clock);warn('Unclosed notes stop at the track end.')}
   ending=Math.max(ending,steps(clock));i=end;end=b.length;
 }
 if(!noteCount)throw Error('No playable notes found');
 if(score.bpm<60||score.bpm>200)warn('Tempo is limited to 60–200 BPM.');
 for(const [step,name] of cues){
   if(step>=32*span)throw Error('A marker is past the 64-bar limit');
   if(!name||score.markers.some(m=>m.pattern===Math.floor(step/span)&&m.step===step%span)){warn('Empty and duplicate markers are omitted.');continue}
   score.markers.push({pattern:Math.floor(step/span),step:step%span,name});lastStep=Math.max(lastStep,step);
 }
 // Keep repeated sections linked only when all notes, microtiming and cues match.
 // Keep the true passage length, including deliberate silence. Only the
 // last partial sixteenth needs rounding. Padding to a two-bar pattern would
 // insert an audible rest on every repetition of a pickup or ending.
 const duration=Math.min(span*32,Math.max(lastStep+1,Math.ceil(ending-1e-8)));
 const clips=Math.ceil(duration/span),patterns=new Map();
 if(ending>span*32)warn('Trailing silence or tails beyond 64 bars are trimmed.');
 else if(Math.abs(ending-duration)>1e-6)warn('The ending rounds up to the next sixteenth.');
 score.order=[];
 score.clips=Array.from({length:clips},(_,i)=>({length:Math.min(span,duration-i*span)}));
 for(const l of score.tracks)for(const n of l.notes)delete n.start;
 for(let j=0;j<clips;j++){
   const signature=JSON.stringify([score.markers,...score.tracks.map(l=>l.notes)].map(ns=>ns.filter(n=>n.pattern===j).map(({pattern,...n})=>n)));
   if(!patterns.has(signature))patterns.set(signature,{index:patterns.size,original:j});
   score.order.push(patterns.get(signature).index);
 }
 if(patterns.size>26)throw Error('More than 26 distinct two-bar patterns. Choose a shorter passage.');
 const ids=new Map(Array.from(patterns.values(),p=>[p.original,p.index]));
 const compact=ns=>ns.filter(n=>ids.has(n.pattern)).map(n=>({...n,pattern:ids.get(n.pattern)}));
 for(const l of score.tracks)l.notes=compact(l.notes);
 score.markers=compact(score.markers);
 return {score:cleanScore(score),noteCount,warnings:[...warnings]};
}

// Encode stereo interleaved signed PCM. Leave headroom and avoid boosting quiet passages.
export function encodeWave(audio){
 const frames=audio.length,bytes=new Uint8Array(44+4*frames),v=new DataView(bytes.buffer);
 const text=(offset,t)=>bytes.set(new TextEncoder().encode(t),offset);
 const u16=(offset,n)=>v.setUint16(offset,n,true),u32=(offset,n)=>v.setUint32(offset,n,true);
 text(0,'RIFF');u32(4,bytes.length-8);text(8,'WAVEfmt ');u32(16,16);u16(20,1);u16(22,2);
 u32(24,audio.sampleRate);u32(28,audio.sampleRate*4);u16(32,4);u16(34,16);text(36,'data');u32(40,bytes.length-44);
 const left=audio.getChannelData(0),right=audio.getChannelData(1);
 let peak=1;
 for(let i=0;i<frames;i++)peak=Math.max(peak,Math.abs(left[i]),Math.abs(right[i]));
 const gain=32200/peak;
 for(let i=0;i<frames;i++){
   v.setInt16(44+i*4,Math.round(left[i]*gain),true);
   v.setInt16(46+i*4,Math.round(right[i]*gain),true);
 }
 return bytes;
}

// The board already stores every song in its originating level. Reuse those
// entries directly, without expanding, loading or mutating the levels.
const segment=value=>encodeURIComponent(String(value).replace(/[\uD800-\uDFFF]/gu,'\ufffd'));
export function roomSongs(ext,levelId,levelName){
 const rooms=Array.isArray(ext?.atlas?.rooms)?ext.atlas.rooms:[];
 const current=ext?.atlas?.current||'main';
 const entries=[];
 const append=(room,songs)=>{
   const area=room?.id||'main';
   const suffix=area==='main'?'':'/room/'+segment(area);
   for(const [key,score] of Object.entries(songs||{})){
     if(score?.version!==2||!Array.isArray(score.tracks)||!score.tracks.length)continue;
     const root='shelf/'+segment(levelId);
     const label=[levelName,room?.label,score.name||key].filter(Boolean).join(' · ');
     entries.push({id:root+suffix+'/'+segment(key),label,score,area,key,levelId,
       legacy:area===current?root+'/'+segment(key):null});
   }
 };
 append(rooms.find(room=>room?.id===current)||{id:current},ext?.songs);
 for(const room of rooms)if(room&&room.id!==current)append(room,room.level?.ext?.songs);
 return entries;
}
export function projectSongs(game){
 const entries=[];
 for(const [id,level] of Object.entries(game?.levels||{})){
   entries.push(...roomSongs(level?.min?.x||level?.level?.ext,id,level?.name||id));
 }
 return entries;
}
export function levelSongs(level) {
 return Object.entries(level?.ext?.songs||{}).filter(([,s])=>s?.tracks?.length).map(([id,s])=>['song:'+id,String(s.name||id)+' · '+id]);
}
export function cueTimes(level){
 const name=songKey(trackReference(level));
 const song=name?level?.ext?.songs?.[name]:null;
 if(song?.version!==2)return [];
 try {
   const score=compileScore(song),sd=15/levelTempo(level,score.bpm).bpm;
   return score.cues.filter(c=>c.index<score.loopTo).map(({marker,index})=>({
     name:marker.name,sec:Math.round(index*sd*1000)/1000
   }));
 }catch{return []}
}
