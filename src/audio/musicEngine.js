// W3-11 adaptive music engine. Plays the tracks of tracks.js with Web Audio synth voices, on a look-ahead scheduler
// (setInterval 50 ms, 0.2 s ahead) so timing never depends on the frame rate.
//
// Stems (one GainNode each per playing deck, faded with setTargetAtTime so layers swell rather than switch):
//   lead (melody), pad (chords), bass, arp (drive / speed), drumsLo (calm groove), drumsHi (intensity), danger (low ostinato +
//   toms), water (shimmer arpeggio for underwater). Layer inputs (0..1): danger, speed, water, intensity, plus duck/filter.
// Decks: a track change starts a new deck on the next bar and cross-fades the old one out (both keep time while fading).
// Tempo: a deck plays at `tempoFor(track)`: the level clock's BPM (scaled x0.5 / x1 / x2 toward the track's own tempo) when a
// Beat Clock is attached, else the track's BPM. A phase-locked nudge keeps the deck on the clock's beat (see lock()).
// Headless (no AudioContext): everything still keeps state (current track, bpm) and never throws.
import { encodeWave,projectSongs } from './songFile.js';
import { compileScore,remix,clamp,lane } from './score.js';
import { sequenceIndex,playbackSpan,requirePlayable } from './arrangement.js';
import { voiceBank,rideGain,laneMix } from './voiceBank.js';
import { stableLayers,stampSpan } from './stableLayers.js';
import { S, ensure, running, tone, noise, N, onUnlock, flushMusicEcho } from './core.js';
import {classicTrack,classicPitch,classicScore,classicVoice} from './classicSong.js';
import { TRACK_DATA, TRACK_ALIASES, SCALES } from './tracks.js';

// ===================================================================================== parse tracks
function parseChord(tok, harm) {
  const m = /^(b?)(\d)([Mms^]*)$/.exec(tok.trim()); if (!m) return { root: 0, tones: [0, 4, 7] };
  const i = (+m[2] - 1) % 7, flat = !!m[1], q = m[3] || '';
  const at = (k) => { const j = i + k; return harm[j % 7] + 12 * Math.floor(j / 7) - harm[i]; };
  let root = harm[i] - (flat ? 1 : 0);
  let tones;
  if (q.includes('M') || flat) tones = [0, 4, 7];
  else if (q.includes('m')) tones = [0, 3, 7];
  else if (q.includes('s')) tones = [0, 2, 7];
  else tones = [0, at(2), at(4)];
  if (q.includes('^')) tones.push(q.includes('M') || flat ? 10 : at(6));
  return { root, tones };
}
function parseMel(str, scale) {
  const toks = String(str).split(/\s+/).filter((t) => t && t !== '|');
  const out = toks.map((tk) => {
    if (tk === '.') return { rest: true };
    if (tk === '_') return { hold: true };
    const m = /^([#b]?)(\d)(['",]*)$/.exec(tk); if (!m) return { rest: true };
    const idx = +m[2] - 1, L = scale.length;
    let semi = scale[idx % L] + 12 * Math.floor(idx / L) + (m[1] === '#' ? 1 : m[1] === 'b' ? -1 : 0);
    for (const ch of m[3]) semi += ch === ',' ? -12 : 12;
    return { semi };
  });
  // durations: a note lasts through the holds after it
  for (let i = 0; i < out.length; i++) if (out[i].semi != null) { let d = 1; while (out[i + d] && out[i + d].hold) d++; out[i].dur = d; }
  return out;
}
export const TRACKS = {};
for (const d of TRACK_DATA) {
  const scale = SCALES[d.scale] || SCALES.major, harm = SCALES[d.harm] && SCALES[d.harm].length === 7 ? SCALES[d.harm] : SCALES.major;
  const ph = (p) => ({ mel: parseMel(p.mel, scale), chords: p.chords.split(/\s+/).filter(Boolean).map((c) => parseChord(c, harm)) });
  TRACKS[d.id] = { ...d, scaleArr: scale, harmArr: harm, A: ph(d.A), B: ph(d.B), steps: d.sig === 3 ? 12 : 16, leadOct: d.leadOct || 0, mix: d.mix || {} };
}
// ---- maker songs (level.ext.songs[id] = { name?, bpm, scale, bars?, root?, sig?, swing?, tracks:[{voice, steps:[deg|null|{n,len}], volume?, octave?}] })
// registered per level as 'song:<id>' tracks (resolveTrack also accepts the bare id). Steps are eighth notes unless `bars` says
// otherwise (bars * steps-per-bar / steps.length sixteenths each). Degrees index the scale (pentatonic default), 0 = root.
export function projectTrack(game,id){
  if(!String(id).startsWith('shelf/'))return id;
  const entries=projectSongs(game);
  const entry=entries.find(s=>s.id===id)||entries.find(s=>s.legacy===id);
  if(!entry)return 'meadow';
  registerSongs({[id]:entry.score},false);
  return 'song:'+id;
}
// Project import, the composer and gameplay use the same bounds. Keep this
// pure. Looking at a project must not change the current world's soundtrack.
export function prepareProjectSong(id,sp) {
  if(!Array.isArray(sp?.tracks)||!sp.tracks.length)throw Error('This song needs at least one instrument lane.');
  const score=sp.version===2?requirePlayable(compileScore(sp)):null;
  const tr={id:'song:'+id,label:String(sp.name||id),group:'song',...classicTrack(sp),
    harmArr:SCALES.major,leadOct:0,mix:{},inst:{lead:'bell',pad:'pad',bass:'sub',arp:'bell'},
    drums:'none',bass:'sustain',pad:'none',arp:'none',
    A:{mel:[],chords:[{root:0,tones:[0,4,7]}]},B:{mel:[],chords:[{root:0,tones:[0,4,7]}]}};
  const warnings=[];
  if(score){
    Object.assign(tr,{score,bpm:score.bpm,sig:score.sig,steps:score.sig*4,label:score.name});
    const missing=score.tracks.flatMap((l,i)=>l.voice==='custom'||l.voice==='drum'||MUSIC_VOICES.includes(l.voice)?[]:[i+1]);
    if(missing.length)warnings.push('Toy marimba replaces missing patches on '+(missing.length===1?'lane ':'lanes ')+missing.join(', ')+'.');
  }else{
    tr.classic=sp;
    const {len,per,tracks}=tr.song;
    if(!Number.isSafeInteger(len*per))throw Error('The classic song has an invalid duration.');
    if(sp.tracks.length>6||sp.tracks.some(t=>Array.isArray(t?.steps)&&t.steps.length>64))
      warnings.push('The original file is intact. Classic playback uses six lanes and 64 steps.');
    for(const [i,t] of tracks.entries()){
      if(t.voice!=='drum'&&!MUSIC_VOICES.includes(classicVoice(t.voice)))
        warnings.push('Pad replaces a missing classic patch on lane '+(i+1)+'.');
      for(const [index,value] of t.steps.entries()){
        if(value==null||value===''||value==='-')continue;
        const n=Math.round(+(typeof value==='object'?value.n:value));
        const hz=N(classicPitch(tr,t,n));
        // Check the same conversion as Web Audio before the scheduler runs.
        if(typeof value==='object'&&value.len!=null&&!Number.isFinite(+value.len)||
           !Number.isSafeInteger(n)||!(hz>0)||!Number.isFinite(Math.fround(hz)))
          throw Error('Check classic lane '+(i+1)+', step '+(index+1)+'.');
      }
    }
  }
  return {track:tr,warnings};
}
export function registerSongs(songs,replace=true) {
  if(replace)for (const k of Object.keys(TRACKS)) if (TRACKS[k].group === 'song') delete TRACKS[k];
  const ids = [];
  if (!songs || typeof songs !== 'object') return ids;
  for (const [id, sp] of Object.entries(songs)) {
    try{
      const {track}=prepareProjectSong(id,sp);
      TRACKS[track.id]=track;
      ids.push(track.id);
    }catch(error){
      // Never register a partial track or lose the next valid one.
      delete TRACKS['song:'+id];
      console.warn('[Music Room]','song:'+id,error.message);
    }
  }
  return ids;
}
const SONG_DRUMS = ['kick', 'snare', 'hat', 'tom', 'clap', 'ohat', 'rim', 'crash'];
// Shared by the composer and the world. One filter and pan per instrument.
function channels(score,out,tempo=score.bpm,bank=null,inputs=null) {
  const c=out.context;
  // One shared return per effect per deck. Rebuild the wet path on
  // seek and suspension so a delayed note cannot follow the playhead.
  const echoSends=[],roomSends=[],returns=[];
  let impulse,echo;
  function disconnect(){
    for(const list of [echoSends,roomSends,returns])for(const node of list)node.disconnect();
    returns.length=0;
    echo=null;
  }
  function reset(){
    disconnect();
    if(echoSends.length){
      echo=c.createDelay(1);echo.delayTime.value=45/tempo;
      const fb=c.createGain(),filter=c.createBiquadFilter();
      fb.gain.value=.32;filter.frequency.value=3500;
      echo.connect(filter);filter.connect(fb);fb.connect(echo);filter.connect(out);
      returns.push(echo,filter,fb);
      for(const send of echoSends)send.connect(echo);
    }
    if(roomSends.length){
      if(!impulse){
        impulse=c.createBuffer(2,Math.floor(c.sampleRate*1.35),c.sampleRate);
        let seed=391;
        for(let k=0;k<2;k++){
          const data=impulse.getChannelData(k);
          for(let i=0;i<data.length;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;data[i]=(seed/2147483648-1)*(1-i/data.length)**3}
        }
      }
      const room=c.createConvolver();
      room.buffer=impulse;room.connect(out);returns.push(room);
      for(const send of roomSends)send.connect(room);
    }
  }
  const panners=[],levels=[];
  const buses=score.tracks.map(l=>{
    const f=c.createBiquadFilter();
    f.type='lowpass';f.frequency.value=l.filter;
    let dry=f;
    if(c.createStereoPanner){dry=c.createStereoPanner();dry.pan.value=l.pan;f.connect(dry)}
    panners.push(dry.pan);
    dry.connect(out);
    for(const [dest,level] of [[echoSends,l.echo*.65],[roomSends,l.room*.75]]){
      if(level){const send=c.createGain();send.gain.value=level;dry.connect(send);dest.push(send)}
    }
    levels.push(l.volume);
    const mix=c.createGain();mix.gain.value=l.volume*laneMix(l,inputs);
    mix.connect(f);
    return bank?bank.bind(mix):mix;
  });
  reset();
  buses.reset=reset;
  buses.tempo=bpm=>{
    if(tempo!==bpm&&echo)echo.delayTime.setTargetAtTime(45/bpm,c.currentTime,.06);
    tempo=bpm;
  };
  const last=buses.map(bus=>bus.gain.value);
  buses.mix=(inputs,fade=.05)=>{
    buses.forEach((bus,i)=>{
      const level=levels[i]*laneMix(score.tracks[i],inputs);
      if(Math.abs(level-last[i])<.0001)return;
      last[i]=level;
      rideGain(bus.gain,c.currentTime,c.currentTime,level,fade);
    });
  };
  buses.adjust=(i,patch,inputs)=>{
    if(!buses[i])return;
    if(patch.volume!=null)levels[i]=clamp(patch.volume,0,1.5,levels[i]);
    buses.mix(inputs,.02);
    if(patch.pan!=null)panners[i]?.setTargetAtTime(clamp(patch.pan,-1,1,0),c.currentTime,.01);
  };
  buses.dispose=()=>{
    for(const bus of buses)bus.disconnect();
    disconnect();impulse=null;
  };
  return buses;
}
function renderStamp(l,n,out,t,sd,volume=1) {
  const v=n.velocity*volume;
  if (v<0.001) return;
  if (l.voice==='drum') {
    const pad=(n.pitch%8+8)%8;
    D[SONG_DRUMS[l.pads?.[pad]??pad]](out,t,v);
  }
  else if(l.voice==='custom'){
    const f=N(n.pitch+12*l.octave),duration=Math.min(8,n.length*sd);
    const f2=n.slide?Math.min(20000,N(n.pitch+12*l.octave+n.slide)):null;
    const blend=l.noise||0;
    if(blend<1)tone(out,t,{type:l.shape,f,f2,dur:duration,vol:0.115*v*(1-blend),
      attack:Math.min(l.attack,duration*.7),hold:duration*.2,release:l.release,vib:f*.01*l.vibrato,detune:l.detune});
    if(blend>0)noise(out,t,{dur:duration+l.release,f:f*4,f2:f2||f,vol:.2*v*blend,attack:Math.min(l.attack,duration*.7)});
  }
  else voice(MUSIC_VOICES.includes(l.voice)?l.voice:'marimba')(out,t,N(n.pitch+12*l.octave),Math.min(8,n.length*sd),0.16*v);
}
function renderScore(score,buses,index,t,sd,minimum=-Infinity,cache=null) {
  let missed=0;
  for (const n of score.steps[index]) {
    const l=score.tracks[n.i];
    const shift=(index%4===2?score.swing*2:0)+n.delay;
    const at=t+shift*sd;
    if(at<minimum){missed++;continue}
    if(!cache?.play(n,buses[n.i],at))renderStamp(l,n,buses[n.i],at,sd);
  }
  return missed;
}
// Print the editor mix using identical instrument voices. Render in offline time,
// never attach a game clock and never start a live deck or trigger a rule.
export async function renderWave(raw,{clip=null,inputs=null,tail=true}={}){
  const s=requirePlayable(compileScore(raw)),sd=15/s.bpm;
  const [from,to]=playbackSpan(s,clip);
  const span=to-from;
  const total=s.steps.slice(from,to).reduce((sum,row)=>sum+row.length,0);
  if(!total)throw Error('Add or unmute a note first.');
  const AC=globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext;
  if(!AC)throw Error('This browser does not support offline audio.');
  const rate=44100,duration=sd*span;
  let end=duration+(tail?3:0);
  if(tail)for(let j=from;j<to;j++)for(const n of s.steps[j]){
    const lane=s.tracks[n.i],shift=n.delay+(j%4===2?s.swing*2:0);
    const release=(j-from+shift)*sd+stampSpan(lane,n,sd);
    end=Math.max(end,release+(lane.room||lane.echo?3:.15));
  }
  const context=new AC(2,Math.round(end*rate),rate);
  const out=context.createGain();out.connect(context.destination);
  if(tail){out.gain.setValueAtTime(1,end-.12);out.gain.linearRampToValueAtTime(0,end)}
  const buses=channels(s,out,s.bpm,null,inputs);
  // Schedule short batches to keep the graph bounded on dense arrangements.
  let resume=Promise.resolve();
  const schedule=(first,last)=>{for(let i=first;i<Math.min(last,span);i++)renderScore(s,buses,from+i,i*sd,sd)};
  if(total>1800 && context.suspend){
    schedule(0,32);
    for(let next=32;next<span;next+=32){
      const pause=context.suspend((next-1)*sd);
      resume=resume.then(()=>pause).then(()=>{schedule(next,next+32);return context.resume()});
    }
  }else schedule(0,span);
  const [audio]=await Promise.all([context.startRendering(),resume]);
  return encodeWave(audio);
}
// Preview uses its own bus. Never takes over the world's deck or Beat Clock.
export function previewScore(raw,onStep,one=null,inputs=null,lead=false,spatial=false,options={}) {
  const c=ensure(); if (!c) return ()=>{};
  const isolated=one?{bpm:raw.bpm,tracks:[{...raw.tracks[one.i],notes:[],gainMap:[]}]}:raw;
  let score=requirePlayable(compileScore(isolated));
  const tempo=clamp(options.bpm,60,200,score.bpm), sd=15/tempo, bank=voiceBank();
  const prepare=()=>options.prerender&&!one?stableLayers(score,tempo,c.sampleRate,renderStamp):null;
  let cache=prepare(),missed=0;
  const out=bank.bind(c.createGain());
  const field=spatial&&c.createStereoPanner?c.createStereoPanner():null;
  const destination=spatial==='world'?S.musicSum:S.musicVol;
  out.gain.value=spatial?0:clamp(options.gain,0,1.5,1);
  const low=spatial==='map'?c.createBiquadFilter():null;
  if(low){low.frequency.value=18000;low.connect(destination)}
  if(field){out.connect(field);field.connect(low||destination)}else out.connect(low||destination);
  const buses=channels(score,out,tempo,bank,inputs);
  let [from,to]=playbackSpan(score,options.clip);
  if(options.length)to=Math.min(to,from+Math.round(options.length));
  let start=c.currentTime+.025, origin=from, step=0, timer, last=-1, stopped=false, suspended=false,editedAt=-Infinity;
  let observe=null;
  const linear=options.clip!=null || options.once;
  const indexOf=t=>linear?from+((origin-from+t)%(to-from)):sequenceIndex(score,origin+t);
  const position=()=>Math.floor((c.currentTime-start)/sd);
  const elapsed=()=>Math.max(0,(c.currentTime-start)/sd);
  const measure=options.meters?c.createAnalyser?.():null;
  if(measure){measure.fftSize=256;out.connect(measure)}
  const samples=measure?new Float32Array(measure.fftSize):null;
  const laneMeter=measure?c.createAnalyser():null;
  let instrument=null;
  if(laneMeter)laneMeter.fftSize=measure.fftSize;
  stop.meter=i=>{
    if(!laneMeter||stopped||!buses[i]||instrument===buses[i])return;
    instrument?.disconnect(laneMeter);
    instrument=buses[i];
    instrument.connect(laneMeter);
  };
  const peak=node=>{
    if(!node)return 0;
    node.getFloatTimeDomainData(samples);
    let value=0;
    for(const sample of samples)value=Math.max(value,Math.abs(sample));
    return value;
  };
  stop.adjust=(i,patch)=>{if(!stopped)buses.adjust(i,patch,inputs)};
  stop.stats=()=>({voices:bank.size,peak:peak(measure),lanePeak:peak(laneMeter),
    stopped,step:indexOf(Math.floor(elapsed())),elapsed:elapsed(),missed,prerender:cache?.stats});
  stop.filter=hz=>{if(low&&!stopped)low.frequency.setTargetAtTime(clamp(hz,200,18000,18000),c.currentTime,.06)};
  stop.place=(volume,pan,seconds=.08,power=false)=>{
    if(stopped)return;
    const at=c.currentTime;
    rideGain(out.gain,at,at,clamp(volume,0,1,0),clamp(seconds,0,12,.08),power);
    field?.pan.setTargetAtTime(clamp(pan,-1,1,0),at,.035);
  };
  function stop(fade=0,power=false){
    if(stopped)return;
    stopped=true;
    cache?.dispose();
    if(observe){
      c.removeEventListener?.('statechange',observe);
      if(typeof document!=='undefined')document.removeEventListener('visibilitychange',observe);
    }
    clearInterval(timer);
    const sec=clamp(fade,0,12,0);
    rideGain(out.gain,c.currentTime,c.currentTime,0,sec,power);
    bank.cancel(c.currentTime,sec+.012);
    setTimeout(()=>{out.disconnect();field?.disconnect();low?.disconnect();buses.dispose()},25+1000*sec);
    options.onEnd?.();
  }
  if(lead&&!one){
    for(let i=0;i<score.sig;i++)tone(out,start+i*4*sd,{type:'sine',f:i?820:1230,dur:.055,vol:.19});
    start+=score.sig*4*sd;
  }
  if(one) {
    renderStamp(score.tracks[0],one,buses[0],start,sd);
    timer=setTimeout(stop,Math.max(1300,1000*(one.length*sd+score.tracks[0].release+.25)));
  }else{
    const tick=()=>{
      if(stopped)return;
      const now=c.currentTime;
      if(c.state==='suspended'||c.state==='interrupted'||(typeof document!=='undefined'&&document.hidden)){
        if(!suspended){bank.cancel(now);buses.reset()}
        suspended=true;return;
      }
      if(suspended){
        suspended=false;
        step=Math.max(0,Math.ceil((now-start)/sd));
      }
      const cursor=position();
      if(options.once&&cursor>=to-origin){
        stop(options.tail??.15);
        return;
      }
      buses.mix(inputs);
      if(step<cursor-1){
        // Count missed starts. Resting for a bar, a seek or resuming after a
        // tab switch are not signs of audio overload.
        // One complete timeline is enough to report even a very long stall.
        step=Math.max(step,cursor-score.steps.length);
        while(step<cursor){missed+=score.steps[indexOf(step)].length;step++}
      }
      while(start+step*sd<now+.2 && (!options.once||origin+step<to)){
        const at=start+step*sd;
        const late=renderScore(score,buses,indexOf(step),at,sd,Math.max(editedAt,now-.02),cache);
        if(editedAt<now-.02)missed+=late;
        step++;
      }
      if(cursor>=0&&cursor!==last){
        last=cursor;
        const index=indexOf(cursor);
        onStep?.(index,score.positions[index]);
      }
    };
    stop.seek=index=>{
      if(stopped)return;
      bank.cancel(c.currentTime);buses.reset();
      origin=Math.max(from,Math.min(to-1,Math.floor(index)));
      start=c.currentTime+.025;last=-1;step=0;
      tick();
    };
    // Retain the phase and all sounding notes during a paint stroke.
    stop.editNotes=raw=>{
      const edited=requirePlayable(compileScore(raw));
      bank.cancel(c.currentTime,0,true);
      score=edited;
      cache?.dispose();cache=prepare();
      [from,to]=playbackSpan(score,options.clip);
      editedAt=c.currentTime;
      step=Math.max(0,Math.floor((c.currentTime-start)/sd));
      tick();
    };
    observe=tick;
    c.addEventListener?.('statechange',observe);
    if(typeof document!=='undefined')document.addEventListener('visibilitychange',observe);
    tick(); if(!stopped)timer=setInterval(tick,25);
  }
  return stop;
}

export function startSpeaker(id,inputs=null){
  const tr=TRACKS[resolveTrack(id)];
  if(!tr||!running()||!st.wantPlay)return null;
  if(tr.classic){
    try{return previewScore(classicScore(tr.classic,tr.label),null,null,inputs,false,'world')}
    catch{return null}
  }
  return previewScore(tr.score||remix(tr),null,null,inputs,false,'world');
}

// A tapped chart is direct input feedback. Use the song instrument
// (including custom synth, octave, slides and remapped drums) on the
// effects bus, so temporarily suppressing the level score can't mute it.
export function tapInstrument(){
  if(!running())return null;
  const c=S.ctx,bank=voiceBank(),bus=bank.bind(c.createGain());
  bus.connect(S.sfxBus);
  return {
    strike(chart,n,rate){
      const stamp={...n,velocity:Math.min(1,Math.max(.1,n.velocity)),
        length:Math.max(.02,Math.min(n.length,4*rate/chart.beat))};
      renderStamp(chart.instrument,stamp,bus,c.currentTime+.005,chart.beat/(4*rate),.8);
    },
    dispose(){bank.cancel(c.currentTime);bus.disconnect()}
  };
}

export function playKey(pitch,{voice='epiano',velocity=1,length=1}={},onEnd){
  if(!running())return null;
  const instrument=lane(MUSIC_VOICES.includes(voice)||voice==='drum'?voice:'epiano');
  const n={i:0,pitch:Math.round(clamp(pitch,-36,48,0)),length:4*clamp(length,.05,8,1),velocity:clamp(velocity,0,1,1)};
  return previewScore({tracks:[instrument],bpm:st.clockBpm||112},null,n,null,false,false,{onEnd});
}

// The first bar uses exactly the same schedule as the song. Event motifs
// never borrow the gameplay clock, set the main theme or fire marker rules.
export function playMotif(id){
  const score=TRACKS[resolveTrack(id)]?.score;
  if(!score||!st.wantPlay||!running())return null;
  return previewScore(score,null,null,null,false,false,{
    bpm:st.clockBpm||score.bpm, length:score.sig*4, once:true, gain:.72, tail:.35
  });
}

function playSongStep(d, t) {
  const tr = d.tr, sg = tr.song; if (d.step % sg.per) return;
  const idx = Math.floor(d.step / sg.per) % sg.len, sd = stepDur(d);
  const tt = tr.swing && idx % 2 === 1 ? t + tr.swing * sd * 2 : t;
  for (const trk of sg.tracks) {
    let v = trk.steps[idx]; if (v == null || v === '' || v === '-') continue;
    let n = v, len = 1; if (typeof v === 'object') { n = v.n; len = Math.max(1, Math.min(16, +v.len || 1)); }
    n = Math.round(+n); if (!Number.isFinite(n)) continue;
    if (trk.voice === 'drum') { const k = SONG_DRUMS[((n % 8) + 8) % 8]; if (stemOn(d, 'drumsLo')) D[k](d.stems.drumsLo, tt, trk.vol); continue; }
    if (!stemOn(d, 'lead')) continue;
    const semi=classicPitch(tr,trk,n);
    const instrument=trk.voice==='lead'?V.pad:voice(classicVoice(trk.voice));
    instrument(d.stems.lead,tt,N(semi),len*sg.per*sd,.18*trk.vol);
  }
}
export const TRACK_LIST = TRACK_DATA.map((d) => ({ id: d.id, label: d.label, group: d.group, franchise: d.franchise || null, bpm: d.bpm }));
export function resolveTrack(name) {
  if (name == null) return null;
  const s = String(name).trim(); if (!s) return null;
  if (Object.hasOwn(TRACKS,s)) return s;
  const l = s.toLowerCase();
  if (Object.hasOwn(TRACKS,l)) return l;
  if (Object.hasOwn(TRACK_ALIASES,l)) return TRACK_ALIASES[l];
  if (TRACKS['song:' + s]) return 'song:' + s;
  const byLabel = TRACK_DATA.find((d) => d.label.toLowerCase() === l); if (byLabel) return byLabel.id;
  return null;
}

// ===================================================================================== voices
// voice(out, t, f, dur, vol)
const V = {
  marimba: (o, t, f, d, v) => { tone(o, t, { type: 'sine', f, dur: Math.min(0.6, d * 0.9), vol: v, attack: 0.002 }); tone(o, t, { type: 'sine', f: f * 4, dur: 0.07, vol: v * 0.25, attack: 0.001 }); },
  bell: (o, t, f, d, v) => { tone(o, t, { type: 'sine', f, dur: Math.max(0.5, d * 1.6), vol: v * 0.8, attack: 0.003 }); tone(o, t, { type: 'sine', f: f * 2.76, dur: 0.35, vol: v * 0.18 }); tone(o, t, { type: 'sine', f: f * 5.4, dur: 0.15, vol: v * 0.08 }); },
  celesta: (o, t, f, d, v) => { tone(o, t, { type: 'sine', f, dur: Math.max(0.4, d * 1.3), vol: v * 0.8, attack: 0.002 }); tone(o, t, { type: 'sine', f: f * 4, dur: 0.12, vol: v * 0.15 }); },
  vibes: (o, t, f, d, v) => { tone(o, t, { type: 'sine', f, dur: Math.max(0.5, d * 1.5), vol: v * 0.8, attack: 0.003, vib: f * 0.01, vibRate: 5 }); tone(o, t, { type: 'sine', f: f * 4, dur: 0.15, vol: v * 0.12 }); },
  epiano: (o, t, f, d, v) => { tone(o, t, { type: 'sine', f, dur: Math.max(0.3, d * 1.2), vol: v * 0.75, attack: 0.004 }); tone(o, t, { type: 'sine', f: f * 2, dur: Math.max(0.15, d * 0.5), vol: v * 0.22, attack: 0.002 }); tone(o, t, { type: 'triangle', f: f * 7, dur: 0.04, vol: v * 0.05 }); },
  pluck: (o, t, f, d, v) => { tone(o, t, { type: 'sawtooth', f, dur: Math.min(0.5, d * 0.7), vol: v * 0.45, attack: 0.001, filter: Math.min(5000, f * 5) }); tone(o, t, { type: 'triangle', f: f * 2, dur: 0.12, vol: v * 0.15, attack: 0.001 }); },
  twang: (o, t, f, d, v) => { tone(o, t, { type: 'sawtooth', f: f * 1.012, f2: f, dur: Math.min(0.45, d * 0.8), vol: v * 0.4, attack: 0.001, filter: Math.min(4200, f * 6), q: 2.5, curve: 'lin' }); },
  lute: (o, t, f, d, v) => { tone(o, t, { type: 'triangle', f, dur: Math.min(0.6, d * 0.8), vol: v * 0.7, attack: 0.001 }); tone(o, t, { type: 'sawtooth', f, dur: 0.1, vol: v * 0.15, attack: 0.001, filter: 2200 }); },
  koto: (o, t, f, d, v) => { tone(o, t, { type: 'triangle', f: f * 1.02, f2: f, dur: Math.min(0.8, d * 1.1), vol: v * 0.7, attack: 0.001, curve: 'lin' }); tone(o, t, { type: 'sine', f: f * 3, dur: 0.1, vol: v * 0.18 }); },
  oud: (o, t, f, d, v) => { tone(o, t, { type: 'sawtooth', f: f * 0.985, f2: f, dur: Math.min(0.5, d * 0.8), vol: v * 0.4, attack: 0.001, filter: Math.min(3000, f * 4), q: 1.5, curve: 'lin' }); tone(o, t, { type: 'triangle', f, dur: 0.2, vol: v * 0.25 }); },
  harpsi: (o, t, f, d, v) => { tone(o, t, { type: 'sawtooth', f, dur: Math.min(0.4, d * 0.6), vol: v * 0.3, attack: 0.001, filter: 3500 }); tone(o, t, { type: 'square', f: f * 2, dur: 0.12, vol: v * 0.08, attack: 0.001, filter: 4000 }); },
  harp: (o, t, f, d, v) => { tone(o, t, { type: 'triangle', f, dur: Math.max(0.5, d * 1.4), vol: v * 0.65, attack: 0.002 }); tone(o, t, { type: 'sine', f: f * 2, dur: 0.3, vol: v * 0.2 }); },
  pizz: (o, t, f, d, v) => { tone(o, t, { type: 'triangle', f, dur: 0.22, vol: v * 0.8, attack: 0.002 }); tone(o, t, { type: 'sine', f: f * 2, dur: 0.08, vol: v * 0.2 }); },
  flute: (o, t, f, d, v) => { tone(o, t, { type: 'sine', f, dur: d * 1.05, vol: v * 0.75, attack: 0.05, vib: f * 0.01, vibRate: 5.2, hold: d * 0.6 }); noise(o, t, { dur: 0.08, vol: v * 0.06, type: 'bandpass', f: f * 2, q: 3 }); },
  ney: (o, t, f, d, v) => { tone(o, t, { type: 'sine', f, dur: d * 1.05, vol: v * 0.7, attack: 0.07, vib: f * 0.014, vibRate: 4.5, hold: d * 0.6 }); noise(o, t, { dur: d * 0.8, vol: v * 0.05, type: 'bandpass', f: f * 1.5, q: 2, attack: 0.05 }); },
  whistle: (o, t, f, d, v) => { tone(o, t, { type: 'sine', f: f * 2, dur: d * 1.05, vol: v * 0.55, attack: 0.03, vib: f * 0.03, vibRate: 5.5, hold: d * 0.5 }); },
  ocarina: (o, t, f, d, v) => { tone(o, t, { type: 'sine', f, dur: d * 1.05, vol: v * 0.7, attack: 0.04, vib: f * 0.008, vibRate: 5, hold: d * 0.6 }); tone(o, t, { type: 'triangle', f: f * 2, dur: d, vol: v * 0.06, attack: 0.04 }); },
  theremin: (o, t, f, d, v) => { tone(o, t, { type: 'sine', f: f * 0.97, f2: f, dur: d * 1.1, vol: v * 0.6, attack: 0.08, vib: f * 0.02, vibRate: 6, curve: 'lin', hold: d * 0.6 }); },
  brass: (o, t, f, d, v) => { tone(o, t, { type: 'sawtooth', f, dur: d * 1.05, vol: v * 0.42, attack: 0.03, filter: Math.min(2600, f * 4), hold: d * 0.5, vib: f * 0.006, vibRate: 5 }); tone(o, t, { type: 'square', f: f / 2, dur: d, vol: v * 0.1, attack: 0.03, filter: 900, hold: d * 0.5 }); },
  accordion: (o, t, f, d, v) => { tone(o, t, { type: 'square', f, dur: d * 1.02, vol: v * 0.22, attack: 0.02, filter: 1800, hold: d * 0.6 }); tone(o, t, { type: 'square', f, detune: 9, dur: d * 1.02, vol: v * 0.18, attack: 0.02, filter: 1600, hold: d * 0.6 }); },
  calliope: (o, t, f, d, v) => { tone(o, t, { type: 'sine', f, dur: d * 1.02, vol: v * 0.55, attack: 0.02, vib: f * 0.012, vibRate: 6.5, hold: d * 0.6 }); tone(o, t, { type: 'square', f: f * 2, dur: d, vol: v * 0.06, attack: 0.02, filter: 3000, hold: d * 0.6 }); },
  organ: (o, t, f, d, v) => { for (const [m, a] of [[1, 0.45], [2, 0.25], [3, 0.12]]) tone(o, t, { type: 'sine', f: f * m, dur: d * 1.02, vol: v * a, attack: 0.015, hold: d * 0.7 }); },
  saw_lead: (o, t, f, d, v) => { tone(o, t, { type: 'sawtooth', f, dur: d * 1.02, vol: v * 0.3, attack: 0.01, filter: 2600, hold: d * 0.5 }); tone(o, t, { type: 'sawtooth', f, detune: 10, dur: d * 1.02, vol: v * 0.22, attack: 0.01, filter: 2200, hold: d * 0.5 }); },
  square_lead: (o, t, f, d, v) => { tone(o, t, { type: 'square', f, dur: d * 1.02, vol: v * 0.26, attack: 0.008, filter: 3000, hold: d * 0.5, vib: f * 0.005, vibRate: 6 }); },
  square: (o, t, f, d, v) => tone(o, t, { type: 'square', f, dur: Math.min(0.3, d), vol: v * 0.22, attack: 0.004, filter: 2600 }),
  synth: (o, t, f, d, v) => { tone(o, t, { type: 'sawtooth', f, dur: Math.max(0.12, Math.min(0.3, d * 1.2)), vol: v * 0.5, attack: 0.003, filter: 2600, q: 2 }); },
  chip: (o, t, f, d, v) => { tone(o, t, { type: 'square', f, dur: d * 0.9, vol: v * 0.3, attack: 0.002, filter: 5000, hold: d * 0.5 }); },
  choir: (o, t, f, d, v) => { tone(o, t, { type: 'sawtooth', f, dur: d * 1.1, vol: v * 0.3, attack: 0.18, filter: 900, q: 3, vib: f * 0.006, vibRate: 4.5, hold: d * 0.6 }); tone(o, t, { type: 'sawtooth', f, detune: -8, dur: d * 1.1, vol: v * 0.22, attack: 0.2, filter: 1300, q: 4, hold: d * 0.6 }); },
  // pads (vol already low; long attack)
  pad: (o, t, f, d, v) => { tone(o, t, { type: 'triangle', f, dur: d, vol: v * 0.7, attack: Math.min(0.35, d * 0.3), hold: d * 0.5 }); tone(o, t, { type: 'sine', f: f * 1.003, dur: d, vol: v * 0.5, attack: Math.min(0.4, d * 0.35), hold: d * 0.5 }); },
  dark_pad: (o, t, f, d, v) => { tone(o, t, { type: 'sawtooth', f, dur: d, vol: v * 0.35, attack: Math.min(0.6, d * 0.4), filter: 600, hold: d * 0.4 }); tone(o, t, { type: 'sine', f: f / 2, dur: d, vol: v * 0.4, attack: 0.4, hold: d * 0.4 }); },
  strings: (o, t, f, d, v) => { tone(o, t, { type: 'sawtooth', f, dur: d, vol: v * 0.34, attack: Math.min(0.25, d * 0.3), filter: 1700, hold: d * 0.55 }); tone(o, t, { type: 'sawtooth', f, detune: 8, dur: d, vol: v * 0.28, attack: Math.min(0.3, d * 0.3), filter: 1500, hold: d * 0.55 }); },
  synth_pad: (o, t, f, d, v) => { tone(o, t, { type: 'sawtooth', f, dur: d, vol: v * 0.3, attack: 0.01, filter: 1500, q: 3, hold: d * 0.3 }); },
  brass_pad: (o, t, f, d, v) => { tone(o, t, { type: 'sawtooth', f, dur: d, vol: v * 0.35, attack: 0.02, filter: 1500, hold: d * 0.4 }); },
  chip_pad: (o, t, f, d, v) => tone(o, t, { type: 'square', f, dur: d, vol: v * 0.22, attack: 0.002, filter: 3000 }),
  power: (o, t, f, d, v) => { tone(o, t, { type: 'sawtooth', f, dur: d, vol: v * 0.38, attack: 0.005, filter: 1400, q: 1.5, hold: d * 0.4 }); },
  drone: (o, t, f, d, v) => { tone(o, t, { type: 'sawtooth', f, dur: d, vol: v * 0.3, attack: Math.min(0.5, d * 0.3), filter: 800, hold: d * 0.6, vib: 0.6, vibRate: 0.3 }); },
  // basses
  sub: (o, t, f, d, v) => { tone(o, t, { type: 'sine', f, dur: d, vol: v * 1.1, attack: 0.01, hold: d * 0.6 }); tone(o, t, { type: 'triangle', f: f * 2, dur: Math.min(0.2, d), vol: v * 0.15 }); },
  pluck_bass: (o, t, f, d, v) => { tone(o, t, { type: 'triangle', f, dur: Math.min(0.45, d), vol: v, attack: 0.003 }); tone(o, t, { type: 'square', f, dur: 0.08, vol: v * 0.12, filter: 700 }); },
  upright: (o, t, f, d, v) => { tone(o, t, { type: 'triangle', f, dur: Math.min(0.55, d * 1.1), vol: v, attack: 0.004 }); tone(o, t, { type: 'sine', f: f * 2, dur: 0.06, vol: v * 0.2 }); },
  pizz_bass: (o, t, f, d, v) => tone(o, t, { type: 'triangle', f, dur: 0.28, vol: v, attack: 0.003 }),
  saw_bass: (o, t, f, d, v) => { tone(o, t, { type: 'sawtooth', f, dur: Math.min(0.4, d), vol: v * 0.5, attack: 0.003, filter: Math.min(900, f * 6), q: 2.5 }); tone(o, t, { type: 'sine', f, dur: Math.min(0.4, d), vol: v * 0.5 }); },
  tuba: (o, t, f, d, v) => { tone(o, t, { type: 'square', f, dur: Math.min(0.35, d), vol: v * 0.35, attack: 0.02, filter: 500 }); tone(o, t, { type: 'sine', f, dur: Math.min(0.35, d), vol: v * 0.5, attack: 0.02 }); },
  chip_bass: (o, t, f, d, v) => tone(o, t, { type: 'triangle', f, dur: Math.min(0.3, d * 0.9), vol: v * 1.1, attack: 0.002 }),
};
export const MUSIC_VOICES = Object.keys(V);
// loudness trim per voice (sustained sines read much louder than plucks at the same peak); measured with the stem meter
const TRIM = { flute: 0.55, ney: 0.55, ocarina: 0.55, whistle: 0.6, theremin: 0.6, calliope: 0.6, choir: 0.7, brass: 0.75, accordion: 0.7, saw_lead: 0.8, square_lead: 0.8, chip: 0.8,
  marimba: 1.25, pizz: 1.2, koto: 1.1, celesta: 1.1, lute: 1.1, sub: 0.4, tuba: 1.4, drone: 0.8, strings: 0.85, pad: 0.8, dark_pad: 0.9 };
const _vc=Object.fromEntries(MUSIC_VOICES.map(id=>{
  const play=V[id],scale=TRIM[id];
  return [id,scale?(o,t,hz,d,v)=>play(o,t,hz,d,v*scale):play];
}));
const voice=id=>Object.hasOwn(_vc,id)?_vc[id]:V.pad;

// ===================================================================================== drums
const D = {
  kick: (o, t, v) => { tone(o, t, { type: 'sine', f: 150, f2: 45, dur: 0.2, vol: 0.45 * v }); tone(o, t, { type: 'triangle', f: 600, f2: 100, dur: 0.02, vol: 0.12 * v }); },
  snare: (o, t, v) => { noise(o, t, { dur: 0.13, vol: 0.2 * v, type: 'bandpass', f: 1900, q: 0.8 }); tone(o, t, { type: 'triangle', f: 230, f2: 160, dur: 0.07, vol: 0.12 * v }); },
  clap: (o, t, v) => { for (let i = 0; i < 3; i++) noise(o, t + i * 0.011, { dur: 0.05 + i * 0.03, vol: 0.13 * v, type: 'bandpass', f: 1500, q: 1.2 }); },
  hat: (o, t, v) => noise(o, t, { dur: 0.035, vol: 0.07 * v, type: 'highpass', f: 7000 }),
  ohat: (o, t, v) => noise(o, t, { dur: 0.18, vol: 0.06 * v, type: 'highpass', f: 6500 }),
  rim: (o, t, v) => { noise(o, t, { dur: 0.02, vol: 0.12 * v, type: 'bandpass', f: 2800, q: 5 }); tone(o, t, { type: 'triangle', f: 1700, dur: 0.02, vol: 0.05 * v }); },
  shaker: (o, t, v) => noise(o, t, { dur: 0.05, vol: 0.05 * v, type: 'highpass', f: 5000, attack: 0.015 }),
  tamb: (o, t, v) => { noise(o, t, { dur: 0.08, vol: 0.07 * v, type: 'highpass', f: 6000 }); tone(o, t, { type: 'sine', f: 5200, dur: 0.05, vol: 0.015 * v }); },
  brush: (o, t, v) => noise(o, t, { dur: 0.09, vol: 0.06 * v, type: 'bandpass', f: 4000, q: 0.7, attack: 0.02 }),
  tom: (o, t, v) => { tone(o, t, { type: 'sine', f: 140, f2: 80, dur: 0.25, vol: 0.4 * v }); noise(o, t, { dur: 0.05, vol: 0.06 * v, type: 'lowpass', f: 1500 }); },
  tomhi: (o, t, v) => tone(o, t, { type: 'sine', f: 210, f2: 130, dur: 0.18, vol: 0.32 * v }),
  taiko: (o, t, v) => { tone(o, t, { type: 'sine', f: 95, f2: 55, dur: 0.45, vol: 0.55 * v }); noise(o, t, { dur: 0.08, vol: 0.12 * v, type: 'lowpass', f: 900 }); },
  log: (o, t, v) => { tone(o, t, { type: 'sine', f: 520, dur: 0.1, vol: 0.18 * v, attack: 0.001 }); tone(o, t, { type: 'sine', f: 1300, dur: 0.03, vol: 0.05 * v }); },
  loglo: (o, t, v) => tone(o, t, { type: 'sine', f: 330, dur: 0.12, vol: 0.2 * v, attack: 0.001 }),
  bongo: (o, t, v) => tone(o, t, { type: 'sine', f: 380, f2: 300, dur: 0.1, vol: 0.2 * v, attack: 0.001 }),
  doum: (o, t, v) => tone(o, t, { type: 'sine', f: 110, f2: 70, dur: 0.3, vol: 0.45 * v }),
  tek: (o, t, v) => { noise(o, t, { dur: 0.03, vol: 0.12 * v, type: 'bandpass', f: 3500, q: 3 }); tone(o, t, { type: 'sine', f: 900, dur: 0.03, vol: 0.06 * v }); },
  cowbell: (o, t, v) => { tone(o, t, { type: 'square', f: 560, dur: 0.12, vol: 0.04 * v, filter: 2500 }); tone(o, t, { type: 'square', f: 845, dur: 0.12, vol: 0.035 * v, filter: 2500 }); },
  crash: (o, t, v) => noise(o, t, { dur: 1.1, vol: 0.08 * v, type: 'highpass', f: 5000, attack: 0.002 }),
  chipk: (o, t, v) => tone(o, t, { type: 'square', f: 180, f2: 50, dur: 0.08, vol: 0.18 * v, filter: 1500 }),
  chipn: (o, t, v) => noise(o, t, { dur: 0.08, vol: 0.14 * v, type: 'bandpass', f: 2500, q: 0.6 }),
  chiph: (o, t, v) => noise(o, t, { dur: 0.025, vol: 0.06 * v, type: 'highpass', f: 8000 }),
};
// kit: { lo: {drum: pattern}, hi: {drum: pattern} }  pattern chars per 16th: x accent, o soft, . none (12 steps in 3/4)
const KITS = {
  none: { lo: {}, hi: {} },
  soft: { lo: { kick: 'x.......x.......', rim: '....o.......o...', shaker: '..o...o...o...o.' }, hi: { kick: '..........x.....', snare: '....x.......x...', hat: 'o.o.o.o.o.o.o.o.' } },
  rock: { lo: { kick: 'x.......x.x.....', snare: '....x.......x...', hat: 'x.o.x.o.x.o.x.o.' }, hi: { kick: '......x.......x.', hat: 'oooooooooooooooo', tom: '.............o.o' } },
  march: { lo: { kick: 'x.......x.......', snare: '....x..o....x.oo' }, hi: { snare: '..o.o.o...o.o.o.', kick: '....x.......x...', hat: 'o.o.o.o.o.o.o.o.' } },
  disco: { lo: { kick: 'x...x...x...x...', hat: '..x...x...x...x.', clap: '....x.......x...' }, hi: { hat: 'oooooooooooooooo', ohat: '..o.......o.....' } },
  brush: { lo: { kick: 'x.......x.......', brush: 'o.o.o.o.o.o.o.o.', rim: '....x.......x...' }, hi: { snare: '....x.......x..o', ohat: 'x...x...x...x...' } },
  train: { lo: { kick: 'x...x...x...x...', brush: '.o.o.o.o.o.o.o.o', snare: '....o.......o...' }, hi: { snare: '..o.x.o...o.x.o.', cowbell: 'x.......x.......' } },
  waltz: { lo: { kick: 'x...........', rim: '....o...o...' }, hi: { snare: '....x...x...', tamb: 'o.o.o.o.o.o.', kick: 'x.......o...' } },
  shanty: { lo: { kick: 'x...........', tamb: '....x...x...' }, hi: { snare: '....x...x..o', kick: 'x.....o.....', hat: 'o.o.o.o.o.o.' } },
  circus: { lo: { kick: 'x...........', ohat: '....o...o...' }, hi: { snare: '....x...x...', tamb: '..o...o...o.' } },
  tribal: { lo: { log: 'x..o..x...o.x...', loglo: '......x.......o.', shaker: 'o.o.o.o.o.o.o.o.' }, hi: { taiko: 'x.......x.......', bongo: '..o...o..o..o.o.', tom: '..............xo' } },
  electro: { lo: { kick: 'x...x...x...x...', clap: '....o.......o...', hat: '..o...o...o...o.' }, hi: { hat: 'oxoooxoooxoooxoo', snare: '............o.ox', clap: '....x.......x...', ohat: '..o...o...o...o.' } },
  drive: { lo: { kick: 'x...x...x...x...', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.' }, hi: { hat: 'oooooooooooooooo', kick: '..........x.....', tom: '..............oo' } },
  chip: { lo: { chipk: 'x.......x.......', chipn: '....x.......x...', chiph: '..o...o...o...o.' }, hi: { chiph: 'o.o.o.o.o.o.o.o.', chipk: '......x.......x.' } },
  taiko: { lo: { taiko: 'x.......o.......', rim: '......o.......o.' }, hi: { taiko: 'x...o...x.o.o...', shaker: 'o.o.o.o.o.o.o.o.' } },
  darbuka: { lo: { doum: 'x.....x...x.....', tek: '...o.o.....o.o.o' }, hi: { tek: '.ooo.o.oo.oo.o.o', tamb: '....x.......x...' } },
  polka: { lo: { kick: 'x.......x.......', snare: '....o.......o...' }, hi: { snare: '....x.......x...', tamb: '..o...o...o...o.', hat: 'o.o.o.o.o.o.o.o.' } },
  light: { lo: { shaker: 'o.o.o.o.o.o.o.o.', kick: 'x.........x.....' }, hi: { snare: '....x.......x...', tamb: '..o...o...o...o.', kick: 'x.......x.x.....' } },
  halftime: { lo: { shaker: 'o.......o.......' }, hi: { kick: 'x...............', snare: '........x.......', tom: '............o.o.', shaker: 'o...o...o...o...' } },
  boss: { lo: { kick: 'x..x..x.x..x..x.', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.' }, hi: { tom: '..........x.x.xx', hat: 'oooooooooooooooo' } },
};
const pat = (p, i) => { const c = p[i % p.length]; return c === 'x' ? 1 : c === 'o' ? 0.55 : 0; };

// ===================================================================================== bass / pad / arp patterns
// bass: R root, 5 fifth, 8 octave, 3 chord third, X root on even bars / fifth on odd, A approach (step toward next bar's root)
const BASS = {
  bounce: 'R.....5.R...5...', pulse8: 'R.R.R.R.R.R.R.8.', pulse16: 'RRRRRRRRRRRRRRRR', root4: 'R...R...R...R...', root8: 'R.R.R.R.R.R.R.R.',
  train: 'R...5...R...5...', march: 'R...5...R...5...', walk: 'R...3...5...A...', oompah: 'R.......5.......', rock8: 'R.R.R.R.R.R.R.R.',
  tribal: 'R.....R...R.....', sustain: 'R...............', drone: 'R...............', chip: 'R.8.R.8.R.8.R.8.', octave: 'R.8.R.8.R.8.R.8.',
  oom3: 'X...........',
};
// pad: x = chord hit; length = until the next hit (or bar end) unless `short`
const PAD = {
  none: null, sustain: { p: 'x...............', len: 1 }, drone: { p: 'x...............', len: 1, fifth: true }, stabs: { p: '....x.......x...', short: 0.35 },
  pah3: { p: '....x...x...', short: 0.3 }, pah4: { p: '....x.......x...', short: 0.3 }, gated: { p: 'x.x.x.x.x.x.x.x.', short: 0.5 },
  strum: { p: 'x.......x.......', strum: 0.025, short: 1.6 }, power: { p: 'x.....x.....x...', short: 0.6, fifth: true }, keys: { p: 'x.....x.........', short: 1.2 },
};
// arp: step pattern over chord tones (0..n-1 index, + octave), 8 = eighths, 16 = sixteenths
const ARP = {
  none: null, up8: { rate: 2, seq: [0, 1, 2, 3, 2, 1, 0, 2], oct: 1 }, synth16: { rate: 1, seq: [0, 1, 2, 3, 4, 3, 2, 1], oct: 1 }, lute8: { rate: 2, seq: [0, 2, 3, 2, 1, 2, 3, 2], oct: 0 },
  twang8: { rate: 2, seq: [0, -1, 2, -1, 1, -1, 2, -1], oct: 0 }, marimba8: { rate: 2, seq: [0, 1, 2, 1, 3, 2, 1, 2], oct: 1 }, bell4: { rate: 4, seq: [3, 2, 4, 2], oct: 1 },
  bell8: { rate: 2, seq: [3, -1, 4, -1, 5, -1, 4, -1], oct: 1 }, koto8: { rate: 2, seq: [0, 2, 4, -1, 3, -1, 2, -1], oct: 1 }, oud8: { rate: 2, seq: [0, 0, 1, 0, 2, 1, 0, -1], oct: 0 },
  harp8: { rate: 2, seq: [0, 1, 2, 3, 4, 5, 4, 3], oct: 0 }, chip16: { rate: 1, seq: [0, 1, 2, 3, 0, 1, 2, 3], oct: 1 }, drip: { rate: 2, seq: [4, -1, -1, 2, -1, -1, 5, -1, -1, 3, -1, -1, -1, -1, -1, -1], oct: 1 },
};
function chordTone(ch, k) { // k-th tone climbing through octaves
  const n = ch.tones.length; return ch.root + ch.tones[((k % n) + n) % n] + 12 * Math.floor(k / n);
}

// ===================================================================================== engine state
const LAYERS = ['lead', 'pad', 'bass', 'arp', 'drumsLo', 'drumsHi', 'danger', 'water'];
const st = {
  track: 'meadow', playing: false, wantPlay: false, decks: [], timer: null, clock: null, clockBpm: 0,
  suspended:false, suppress:0, skipped:0, peakVoices:0, prerender:false,
  inputs: { danger: 0, speed: 0, water: 0, intensity: 0 }, auto: { danger: 0, speed: 0, water: 0, intensity: 0 }, manual: { danger: 0, speed: 0, water: 0, intensity: 0 }, duck: 1, filter: 18000, lastPoll: 0, played: 0, dropped: 0, errors: 0, listeners: new Set(),
};
export const engineState = st;
function mixFor(tr) {
  const i = st.inputs, w = i.water, m = tr.mix || {};
  const hasDrums = (tr.drums && tr.drums !== 'none') || !!tr.song;
  return {
    lead: (m.lead ?? 1) * (1 - 0.35 * w), pad: m.pad ?? 1, bass: 1,
    arp: Math.min(1, (m.arp ?? 0) + i.speed * 0.75 + i.danger * 0.15),
    drumsLo: hasDrums ? (m.drumsLo ?? 1) * (1 - 0.6 * w) : 0,
    drumsHi: hasDrums || tr.drums === 'halftime' ? Math.min(1, i.danger * 0.9 + i.intensity + i.speed * 0.45) * (1 - 0.7 * w) : 0,
    danger: Math.min(1, i.danger * 0.9), water: w,
  };
}
export function tempoFor(tr) {
  if(tr.score && st.clockBpm>0) return st.clockBpm;
  const c = st.clockBpm; if (!(c > 0)) return tr.bpm;
  let best = c, err = Infinity;
  for (const k of [0.5, 1, 2]) { const b = c * k; const e = Math.abs(Math.log(b / tr.bpm)); if (e < err) { err = e; best = b; } }
  return best;
}
function makeDeck(id, at, fade = .6, power = false) {
  const c=S.ctx, tr=TRACKS[id]||TRACKS.meadow;
  const gain=c.createGain();gain.gain.value=0;gain.connect(S.musicSum);
  const stems={}, mix=mixFor(tr), bank=voiceBank();
  if(!tr.score)for(const key of LAYERS){
    const g=bank.bind(c.createGain());g.gain.value=mix[key];g.connect(gain);stems[key]=g;
  }
  const deck={id,tr,gain,stems,bank,step:0,next:at,bpm:tempoFor(tr),rate:1,offset:0,
    stopAt:Infinity,target:mix,alive:true};
  if(tr.score)deck.buses=channels(tr.score,gain,deck.bpm,bank,st.inputs);
  prepareDeck(deck);
  rideGain(gain.gain,c.currentTime,at,1,fade,power);
  return deck;
}
function retire(d, at, fade, power=false){
  if(!d.alive)return;
  rideGain(d.gain.gain,S.ctx.currentTime,at,0,fade,power);
  d.stopAt=at+Math.max(.008,fade);
}
function release(d){
  if(!d.alive)return;
  d.alive=false;
  d.cache?.dispose();
  d.bank.cancel(S.ctx.currentTime);
  d.gain.disconnect();d.buses?.dispose();
  const index=st.decks.indexOf(d);
  if(index!==-1)st.decks.splice(index,1);
}
export function engineStats(){
  return {
    decks:st.decks.length, voices:st.decks.reduce((n,d)=>n+d.bank.size,0),peakVoices:st.peakVoices,
    played:st.played,dropped:st.dropped,skipped:st.skipped,errors:st.errors,
    suspended:st.suspended,track:st.track,prerender:mainDeck()?.cache?.stats
  };
}
export function suppressScore(){
  st.suppress++;
  if(S.ctx)S.musicDuck.gain.setTargetAtTime(0,S.ctx.currentTime,.03);
  let active=true;
  return ()=>{
    if(!active)return;
    active=false;st.suppress--;
    if(!st.suppress&&S.ctx)S.musicDuck.gain.setTargetAtTime(st.duck,S.ctx.currentTime,.04);
  };
}
const stepDur = (d) => 60 / (d.bpm * d.rate) / 4;
export function deckBeat(d, t) { return (d.step + (t - d.next) / stepDur(d)) / 4; }
// the deck that defines "the beat" (newest live one)
export function mainDeck() { for (let i = st.decks.length - 1; i >= 0; i--) if (st.decks[i].stopAt === Infinity) return st.decks[i]; return null; }

// ===================================================================================== step scheduler
function stemOn(d, L) { return (d.target[L] ?? 0) > 0.01 || d.stems[L].gain.value > 0.01; }
function playStep(d, t) {
  if(d.tr.score){
    renderScore(d.tr.score,d.buses,sequenceIndex(d.tr.score,d.step+d.offset),t,stepDur(d),-Infinity,d.cache);
    return;
  }
  if (d.tr.song) { playSongStep(d, t); playAdaptive(d, t); return; }
  const tr = d.tr, spb = tr.steps, s = d.step, bar = Math.floor(s / spb), sb = s % spb;
  const sd = stepDur(d);
  // swing: offbeat eighths (16th index 2 within each beat) arrive late
  const tt = tr.swing && sb % 4 === 2 ? t + tr.swing * sd * 2 : t;
  const macro = bar % 32, ph = macro % 16, part = ph >= 8 && ph < 12 ? tr.B : tr.A, cb = bar % 4;
  const ch = part.chords[cb % part.chords.length], nextCh = (ph + 1 >= 8 && ph + 1 < 12 ? tr.B : tr.A).chords[(cb + 1) % 4];
  const R0 = tr.root;
  const out = d.stems;
  // ---- drums
  const kit = KITS[tr.drums] || KITS.none;
  if (stemOn(d, 'drumsLo')) for (const k in kit.lo) { const v = pat(kit.lo[k], sb); if (v) D[k](out.drumsLo, tt, v); }
  if (stemOn(d, 'drumsHi')) { for (const k in kit.hi) { const v = pat(kit.hi[k], sb); if (v) D[k](out.drumsHi, tt, v); } if (sb === 0 && bar % 8 === 0 && tr.drums !== 'none') D.crash(out.drumsHi, t, 0.8); }
  // ---- bass
  const bp = BASS[tr.bass] || BASS.root4;
  if (stemOn(d, 'bass')) {
    const c = bp[sb % bp.length];
    if (c && c !== '.') {
      let n = 0;
      if (c === 'R') n = 0; else if (c === '5') n = 7; else if (c === '8') n = 12; else if (c === '3') n = ch.tones[1];
      else if (c === 'X') n = bar % 2 ? -5 : 0; else if (c === 'A') n = (nextCh.root - ch.root) > 0 ? nextCh.root - ch.root - 1 : nextCh.root - ch.root + 1;
      let len = 1; while (len < spb - sb && bp[(sb + len) % bp.length] === '.') len++;
      const semi = R0 + ch.root + n - 24;
      const vb = tr.bass === 'pulse16' ? 0.22 : tr.bass === 'drone' || tr.bass === 'sustain' ? 0.26 : 0.38;
      voice(tr.inst.bass)(out.bass, tt, N(semi), len * sd * 0.92, vb);
      if (tr.bass === 'drone' && sb === 0) voice(tr.inst.bass)(out.bass, t, N(semi + 7), spb * sd, 0.15);
    }
  }
  // ---- pad
  const pp = PAD[tr.pad];
  if (pp && stemOn(d, 'pad') && pp.p[sb % pp.p.length] === 'x') {
    let len = 1; while (sb + len < spb && pp.p[(sb + len) % pp.p.length] !== 'x') len++;
    const dur = pp.short ? Math.min(len * sd, pp.short * 4 * sd) : len * sd;
    const tones = pp.fifth ? [0, 7, 12] : ch.tones;
    const per = (pp.fifth ? 0.07 : 0.055) * (tones.length > 3 ? 0.85 : 1);
    tones.forEach((tn, i) => voice(tr.inst.pad)(out.pad, tt + (pp.strum ? i * pp.strum : 0), N(R0 + ch.root + tn - 12), dur, per));
  }
  // ---- arp
  const ap = ARP[tr.arp];
  if (ap && stemOn(d, 'arp') && sb % ap.rate === 0) {
    const k = ap.seq[(sb / ap.rate + bar * (spb / ap.rate)) % ap.seq.length];
    if (k >= 0) voice(tr.inst.arp)(out.arp, tt, N(R0 + chordTone(ch, k) + 12 * ap.oct), ap.rate * sd * 1.1, tr.arp === 'drip' || tr.arp === 'bell4' ? 0.14 : 0.13);
  }
  // ---- lead (8th-note tokens on even 16ths)
  const restHalf = macro >= 16 && macro < 20; // second half opens with the arp in front
  if (sb % 2 === 0 && !restHalf && stemOn(d, 'lead')) {
    const per = spb / 2, ti = cb * per + sb / 2, tk = part.mel[ti];
    if (tk && tk.semi != null) {
      const semi = R0 + tk.semi + 12 * tr.leadOct, dur = tk.dur * 2 * sd;
      voice(tr.inst.lead)(out.lead, tt, N(semi), dur, 0.2);
      if (ph >= 4 && ph < 8) { // second A: a soft harmony a diatonic third below
        const sc = tr.scaleArr, L = sc.length, rel = ((tk.semi % 12) + 12) % 12; let j = sc.indexOf(rel);
        if (j >= 0) { const below = sc[(j - 2 + L * 4) % L]; let hs = tk.semi - ((rel - below + 12) % 12); if (hs === tk.semi) hs -= 12; voice(tr.inst.lead)(out.lead, tt, N(R0 + hs + 12 * tr.leadOct), dur, 0.09); }
      }
    }
  }
  playAdaptive(d, t);
}
function playAdaptive(d, t) {
  const tr = d.tr, spb = tr.steps, s = d.step, bar = Math.floor(s / spb), sb = s % spb, sd = stepDur(d), R0 = tr.root, out = d.stems;
  const ch = (bar % 32) % 16 >= 8 && (bar % 32) % 16 < 12 ? tr.B.chords[bar % tr.B.chords.length] : tr.A.chords[bar % tr.A.chords.length];
  // ---- danger ostinato (low, muted) + tom pulse
  if (stemOn(d, 'danger') && sb % 2 === 0) {
    const seq = [0, 0, 7, 0, 0, 8, 7, 0], k = seq[(sb / 2) % 8];
    voice('saw_bass')(out.danger, t, N(R0 + tr.harmArr[0] + k - 24 + (k === 8 ? tr.harmArr[5] - 8 : 0)), sd * 1.6, 0.22);
    if (sb % (spb === 12 ? 4 : 8) === 0) D.tom(out.danger, t, 0.6);
    if (bar % 4 === 3 && sb >= spb - 4) D.snare(out.danger, t, 0.5);
  }
  // ---- water shimmer
  if (stemOn(d, 'water') && sb % 4 === 0) {
    const k = [0, 2, 4, 3][(sb / 4 + bar) % 4];
    V.bell(out.water, t, N(R0 + chordTone(ch, k) + 24), sd * 6, 0.07);
    if (sb === 0 && bar % 2 === 0) tone(out.water, t + sd * 3, { type: 'sine', f: 700, f2: 1500, dur: 0.08, vol: 0.05 });
  }
}

function tick(){
  const c=S.ctx;if(!c)return;
  pollDirector();
  const now=c.currentTime;
  if(c.state==='suspended'||c.state==='interrupted'||(typeof document!=='undefined'&&document.hidden)){
    if(!st.suspended){
      st.suspended=true;
      flushMusicEcho();
      for(const d of [...st.decks]){
        if(d.stopAt!==Infinity)release(d);
        else{d.bank.cancel(now);d.buses?.reset()}
      }
    }
    if(!st.playing)stopTimer();
    return;
  }
  if(st.suspended){
    st.suspended=false;
    for(const d of st.decks){
      d.rate=1;
      if(st.clock)alignToClock(d,now+.03);
      else d.next=now+.03;
    }
  }
  S.musicDuck.gain.setTargetAtTime(st.suppress?0:st.duck,now,.12);
  S.musicFilter.frequency.setTargetAtTime(st.filter,now,.15);
  let voices=0;
  for(let i=st.decks.length-1;i>=0;i--){
    const d=st.decks[i];
    if(now>=d.stopAt){release(d);continue}
    if(d.buses)d.buses.mix(st.inputs);
    else{
      const mix=mixFor(d.tr);d.target=mix;
      for(const key of LAYERS)d.stems[key].gain.setTargetAtTime(mix[key],now,key==='danger'||key==='drumsHi'?.5:.8);
    }
    // Never play an overdue queue in a burst on return from another tab.
    if(d.next<now-.4){
      const sd=stepDur(d),skip=Math.ceil((now-d.next)/sd);
      st.skipped+=skip;
      d.step+=skip;d.next+=skip*sd;
    }
    let guard=0;
    while(d.next<Math.min(now+.2,d.stopAt)&&guard++<64){
      if(d.next>=now-.02){
        st.played++;
        try{playStep(d,d.next)}catch{st.errors++}
      }else st.dropped++;
      d.next+=stepDur(d);d.step++;
      if(d.step%4===0&&d===mainDeck())emitBeat(d);
    }
    voices+=d.bank.size;
  }
  st.peakVoices=Math.max(st.peakVoices,voices);
  if(!st.playing&&!st.decks.length)stopTimer();
}
function emitBeat(d) { const b = d.step / 4; for (const fn of st.listeners) { try { fn(b, d); } catch (e) {} } }
export const onEngineBeat = (fn) => { st.listeners.add(fn); return () => st.listeners.delete(fn); };

// ===================================================================================== director hook (set by director.js)
let director = null;
export function setDirector(fn) { director = fn; }
function pollDirector() { if (director) { try { director(); } catch (e) {} } }

// ===================================================================================== public engine API
function startTimer(){
  if(st.timer)return;
  st.timer=setInterval(tick,50);
  S.ctx?.addEventListener?.('statechange',tick);
  if(typeof document!=='undefined')document.addEventListener('visibilitychange',tick);
}
function stopTimer(){
  if(!st.timer)return;
  clearInterval(st.timer);st.timer=null;
  S.ctx?.removeEventListener?.('statechange',tick);
  if(typeof document!=='undefined')document.removeEventListener('visibilitychange',tick);
}
export function play(){
  st.wantPlay=true;
  const c=ensure();if(!c)return false;
  if(!st.playing){
    st.playing=true;
    switchDeck(st.track,{fade:.6,now:true});
  }
  startTimer();
  return true;
}
export function stop(fade=.8){
  st.wantPlay=false;st.playing=false;
  const sec=clamp(fade,0,12,.8);
  if(!sec&&st.decks.length)flushMusicEcho();
  for(const d of [...st.decks]){
    if(!sec||st.suspended||!running())release(d);
    else retire(d,S.ctx.currentTime,sec);
  }
  if(!st.decks.length)stopTimer();
}
function switchDeck(id,{fade=1.6,now=false,position=null}={}){
  const c=S.ctx,cur=mainDeck(),time=c.currentTime;
  fade=clamp(fade,0,12,1.6);
  let at=time+.012;
  if(cur&&!now){
    const sd=stepDur(cur),width=cur.tr.steps;
    const left=(width-cur.step%width)%width;
    at=Math.max(at,cur.next+left*sd);
    if(at-time>4.1)at=time+.012;
  }
  // A reversal reuses its original deck and playhead. Keep just one other
  // source during a fade. AudioParam ramps replace pending start/stop timers.
  const retained=position==null?st.decks.find(d=>d.tr===TRACKS[id]&&d.stopAt>time):null;
  let source=null;
  for(const d of [...st.decks]){
    if(d===retained)continue;
    if(d.stopAt<=time){release(d);continue}
    if(!source||d.gain.gain.value>source.gain.gain.value){
      if(source)release(source);
      source=d;
    }else release(d);
  }
  const power=!!source&&source.id!==id;
  if(source)retire(source,at,fade,power);
  if(retained){
    retained.stopAt=Infinity;
    rideGain(retained.gain.gain,time,at,1,fade,power);
  }else{
    const d=makeDeck(id,at,fade,power);
    alignToClock(d,at);
    if(Number.isFinite(position)&&d.tr.score)d.offset=Math.max(0,Math.floor(position))-d.step;
    st.decks.push(d);
  }
  tick();
}
export function setTrack(id,options={}){
  const r=resolveTrack(id)||'meadow';
  if(r===st.track && options.position==null && (!st.playing||mainDeck()?.tr===TRACKS[r]))return r;
  st.track=r;
  if(st.playing&&S.ctx)switchDeck(r,options);
  return r;
}
export const currentTrack = () => st.track;
export const isPlaying = () => st.playing;
// layer inputs = max(director's automatic values, manual values from game code / music.layers)
const IN_KEYS = ['danger', 'speed', 'water', 'intensity'];
function mergeInputs() { for (const k of IN_KEYS) st.inputs[k] = Math.max(st.auto[k], st.manual[k]); }
export function setSceneMix(values) {
  st.inputs.areas=values?.areas;
  for(const name of ['night','day','rain','snow','spring','summer','autumn','winter','finalLap','leading','pet','health','combo','draft'])
    st.inputs[name]=values?.[name]||0;
}
export function setInputs(o) { for (const k of IN_KEYS) if (o[k] != null && Number.isFinite(+o[k])) st.auto[k] = Math.max(0, Math.min(1, +o[k])); mergeInputs(); }
export function setManual(o) { for (const k of IN_KEYS) if (o[k] != null && Number.isFinite(+o[k])) st.manual[k] = Math.max(0, Math.min(1, +o[k])); mergeInputs(); }
export function setDuck(v, filter) { st.duck = Math.max(0, Math.min(1, v)); if (filter != null) st.filter = Math.max(200, Math.min(18000, filter)); }

// ===================================================================================== Beat Clock lock
// clock: { bpm, beatsAt(): number } (game-time beats). Decks follow it: start aligned, then a gentle tempo nudge (max 3 %).
function prepareDeck(deck){
  if(!deck.tr.score)return;
  if(st.prerender&&deck.cache?.bpm===deck.bpm)return;
  deck.cache?.dispose();
  deck.cache=st.prerender?stableLayers(deck.tr.score,deck.bpm,S.ctx.sampleRate,renderStamp):null;
}
export function attachClock(clock,prerender=false){
  st.clock=clock;
  st.prerender=!!clock&&prerender===true;
  clockBpmChanged();
}
export function clockBpmChanged(){
  st.clockBpm=st.clock?st.clock.bpm:0;
  for(const d of st.decks){d.bpm=tempoFor(d.tr);d.buses?.tempo(d.bpm);prepareDeck(d)}
}
function deckClockRatio(d) { return d.bpm / (st.clockBpm || d.bpm); } // deck beats per clock beat
function alignToClock(d, at) {
  if (!st.clock || !S.ctx) return;
  const lead = at - S.ctx.currentTime; // the clock will have advanced by `lead` seconds when the deck starts
  const cb = st.clock.beatsAt() + lead * st.clockBpm / 60;
  const target = cb * deckClockRatio(d) * 4; // in deck 16ths
  // A volume resolved in the first simulation tick after a boundary should
  // still sound that downbeat. Recover only the first 40 ms of an attack.
  const early=target-Math.floor(target);
  const whole=early*stepDur(d)<.04?Math.floor(target):Math.ceil(target-1e-6);
  d.step=whole;d.next=Math.max(at,at+(whole-target)*stepDur(d));
}
// called every render frame by the director with the clock's current beat. Phase is compared modulo one bar (what beat
// blocks and patterns hear); small errors nudge the tempo (max 3 %), big ones (game running slow, pause, tab switch) shift
// the deck by whole 16ths at most once every 4 s, so a struggling frame rate never makes the music stutter.
export function lock() {
  const c = S.ctx; if (!c || !st.clock) return;
  const cb = st.clock.beatsAt(), now = c.currentTime;
  for (const d of st.decks) {
    if (d.stopAt !== Infinity || d.next > now + 0.25) continue;
    const ratio = deckClockRatio(d), bar = Math.max(1, (st.clock.sig || d.tr.sig) * ratio);
    let err = cb * ratio - deckBeat(d, now);
    err = ((err % bar) + bar * 1.5) % bar - bar / 2;
    if (Math.abs(err) <= 0.6) { d.rate = 1 + Math.max(-0.03, Math.min(0.03, err * 0.12)); continue; }
    d.rate = 1;
    if (now - (d.realignT || -9) < 4) continue;
    d.realignT = now;
    d.step = Math.max(0, d.step + Math.round(err * 4)); // jump by whole 16ths (the next step lands on the clock's grid)
  }
}

// ===================================================================================== stings (track-aware, quantized to the beat)
export function sting(kind = 'victory', { quantize = true } = {}) {
  const c = S.ctx; if (!c || c.state !== 'running') return false;
  const tr = TRACKS[st.track] || TRACKS.meadow, d = mainDeck();
  let t = c.currentTime + 0.03;
  if (quantize && d) { const sd = stepDur(d); const left = (4 - (d.step % 4)) % 4; const q = d.next + left * sd; if (q - t < 0.5) t = q; }
  const out = c.createGain(); out.gain.value = 1; out.connect(S.musicVol); // after the duck, so stings stay audible
  const R0 = tr.root + 12 * tr.leadOct, sc = tr.scaleArr, hm = tr.harmArr;
  const deg = (i) => sc[i % sc.length] + 12 * Math.floor(i / sc.length);
  const L = voice(tr.inst.lead), P = voice(tr.inst.pad === 'drone' ? 'strings' : tr.inst.pad);
  const b = d ? 60 / d.bpm : 0.5;
  if (kind === 'victory' || kind === 'boss_clear' || kind === 'levelup') {
    const seq = [0, 2, 4, 7]; const n = sc.length >= 7 ? [0, 2, 4, 7] : [0, 1, 2, 5];
    n.forEach((k, i) => L(out, t + i * b * 0.5, N(R0 + deg(k)), b * 0.5, 0.24));
    const tt = t + n.length * b * 0.5;
    const major = [0, 4, 7, 12];
    major.forEach((x) => P(out, tt, N(R0 + x), b * 3, 0.07));
    L(out, tt, N(R0 + 12), b * 3, 0.24);
    if (kind !== 'levelup') { D.crash(out, tt, 1); D.kick(out, tt, 0.8); }
    void seq;
  } else if (kind === 'defeat') {
    [7, 5, 3, 0].forEach((x, i) => L(out, t + i * b * 0.6, N(R0 + x - (i === 2 ? 0 : 0)), b * 0.7, 0.18));
    [0, 3, 7].forEach((x) => P(out, t + b * 2.4, N(R0 + x - 12), b * 3, 0.06));
  } else if (kind === 'discover' || kind === 'secret') {
    [0, 4, 7, 11, 14].forEach((x, i) => V.bell(out, t + i * b * 0.25, N(R0 + x + 12), b, 0.12));
  } else if (kind === 'danger') {
    D.tom(out, t, 1); D.tom(out, t + b * 0.25, 0.8); V.brass(out, t, N(R0 + hm[0] - 12), b * 1.5, 0.2); V.brass(out, t, N(R0 + hm[0] - 11), b * 1.5, 0.12);
  } else if (kind === 'start') {
    [0, 4, 7].forEach((x, i) => L(out, t + i * b * 0.33, N(R0 + x), b * 0.4, 0.2)); L(out, t + b, N(R0 + 12), b * 1.2, 0.22);
  } else return false;
  setTimeout(() => { try { out.disconnect(); } catch (e) {} }, 8000);
  return true;
}

// start pending music once a gesture unlocks audio
onUnlock(() => { if (st.wantPlay && !st.playing) play(); });
export function isRunning() { return running(); }

// QA: every track's phrases, chords, voices and patterns resolve -> [problem strings] (empty = all good)
export function validateTracks() {
  const bad = [];
  for (const d of TRACK_DATA) {
    const tr = TRACKS[d.id], per = d.sig === 3 ? 6 : 8;
    for (const P of ['A', 'B']) {
      if (tr[P].mel.length !== per * 4) bad.push(`${d.id}.${P}: ${tr[P].mel.length} melody tokens (want ${per * 4})`);
      if (tr[P].chords.length !== 4) bad.push(`${d.id}.${P}: ${tr[P].chords.length} chords (want 4)`);
      if (tr[P].mel[0]?.hold) bad.push(`${d.id}.${P}: starts with a hold`);
    }
    for (const k of ['lead', 'pad', 'bass', 'arp']) if (!V[d.inst?.[k]]) bad.push(`${d.id}: unknown ${k} voice ${d.inst?.[k]}`);
    if (!(d.bass in BASS)) bad.push(`${d.id}: unknown bass pattern ${d.bass}`);
    if (!(d.pad in PAD)) bad.push(`${d.id}: unknown pad pattern ${d.pad}`);
    if (!(d.arp in ARP)) bad.push(`${d.id}: unknown arp pattern ${d.arp}`);
    if (!KITS[d.drums]) bad.push(`${d.id}: unknown drum kit ${d.drums}`);
    const steps = d.sig === 3 ? 12 : 16;
    if (BASS[d.bass] && BASS[d.bass].length !== steps) bad.push(`${d.id}: bass pattern ${d.bass} is ${BASS[d.bass].length} steps (bar = ${steps})`);
    if (PAD[d.pad] && PAD[d.pad].p.length !== steps) bad.push(`${d.id}: pad pattern ${d.pad} is ${PAD[d.pad].p.length} steps (bar = ${steps})`);
    for (const L of ['lo', 'hi']) for (const [k, p] of Object.entries(KITS[d.drums]?.[L] || {})) { if (!D[k]) bad.push(`${d.drums}: unknown drum ${k}`); if (p.length !== steps) bad.push(`${d.id}: kit ${d.drums}.${L}.${k} is ${p.length} steps (bar = ${steps})`); }
    if (!(d.bpm >= 60 && d.bpm <= 200)) bad.push(`${d.id}: bpm ${d.bpm}`);
  }
  return bad;
}
