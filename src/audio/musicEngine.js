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
import { compileScore,remix } from './score.js';
import { LEVEL,DRUM_LEVEL,SONG,oldShare } from './levels.js';
import { VOICES,KITS as DRUM_KITS,STAND_IN,hitKit,prepare,prepareKit,ready,loaded,isRecorded } from './instruments.js';
import { SYNTHS, sung } from './synths.js';
import { play as keep, claim, release } from './player.js';
import { S, ensure, running, tone, noise, N, onUnlock, onRenew, ease, unhook } from './core.js';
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
const SONG_SCALES = { pentatonic: [0, 2, 4, 7, 9], major: SCALES.major, minor: SCALES.minor, blues: SCALES.blues, chromatic: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] };
const SONG_VOICE = { bell: 'bell', marimba: 'marimba', synth: 'saw_lead', flute: 'flute', bass: 'sub', pluck: 'pluck', horn: 'brass', organ: 'organ', chip: 'chip' };
export function projectTrack(game,id){
  if(!String(id).startsWith('shelf/'))return id;
  const entry=projectSongs(game).find(s=>s.id===id);
  if(!entry)return 'meadow';
  registerSongs({[id]:entry.score},false);
  return 'song:'+id;
}
export function registerSongs(songs,replace=true) {
  if(replace)for (const k of Object.keys(TRACKS)) if (TRACKS[k].group === 'song') delete TRACKS[k];
  const ids = [];
  if (!songs || typeof songs !== 'object') return ids;
  for (const [id, sp] of Object.entries(songs)) {
    if (!sp || !Array.isArray(sp.tracks) || !sp.tracks.length) continue;
    const tracks = sp.tracks.slice(0, 6).map((t) => ({ voice: String(t?.voice || 'bell'), steps: Array.isArray(t?.steps) ? t.steps.slice(0, 64) : [], vol: Number.isFinite(+t?.volume) ? Math.max(0, Math.min(1.5, +t.volume)) : 1, oct: Math.max(-2, Math.min(2, Math.round(+t?.octave || 0))) }));
    const len = Math.max(1, ...tracks.map((t) => t.steps.length));
    const sig = +sp.sig === 3 ? 3 : 4, spb = sig === 3 ? 12 : 16;
    const per = +sp.bars > 0 ? Math.max(1, Math.round((+sp.bars * spb) / len)) : 2;
    const key = 'song:' + id;
    TRACKS[key] = { id: key, label: String(sp.name || id), group: 'song', bpm: Math.max(60, Math.min(200, +sp.bpm || 110)), sig, swing: Math.max(0, Math.min(0.33, +sp.swing || 0)), root: Math.max(-12, Math.min(12, Math.round(+sp.root || 0))),
      scaleArr: SONG_SCALES[sp.scale] || SONG_SCALES.pentatonic, harmArr: SCALES.major, steps: spb, leadOct: 0, mix: {}, inst: { lead: 'bell', pad: 'pad', bass: 'sub', arp: 'bell' }, drums: 'none', bass: 'sustain', pad: 'none', arp: 'none',
      song: { len, per, tracks }, A: { mel: [], chords: [{ root: 0, tones: [0, 4, 7] }] }, B: { mel: [], chords: [{ root: 0, tones: [0, 4, 7] }] } };
    if (sp.version === 2) {
      const score=compileScore(sp);
      Object.assign(TRACKS[key], {score,bpm:score.bpm,sig:score.sig,steps:score.sig*4,label:score.name});
    }
    ids.push(key);
  }
  return ids;
}
// How far ahead notes are handed to the sound device. A page that is busy for longer than that (a level loading, a big redraw) would
// play them late, so the stretch grows with the longest wait lately seen and shrinks again slowly.
function reacher(least,most=.6){
  let last=null,far=least;
  return now=>{
    if(last!=null){const gap=now-last;if(gap>=0&&gap<2)far=Math.min(most,Math.max(least,gap*1.6,far-(far-least)*Math.min(1,gap/8)))}
    last=now;return far;
  };
}
// Work out the recordings this score needs (instruments.js) one at a time, between frames. `now`: at once, a first note is due.
export function readyScore(score,c=S.ctx,now=false){
  if(!c)return;
  const jobs=new Map();
  for(const row of score.steps)for(const n of row){
    const l=score.tracks[n.i],k=(n.pitch%8+8)%8;
    if(DRUM_KITS[l.voice])jobs.set(l.voice+k,()=>prepareKit(c,l.voice,k));
    else{const f=N(n.pitch+12*l.octave);jobs.set(l.voice+Math.round((n.pitch+12*l.octave)/2),()=>prepare(c,l.voice,f))}
  }
  const list=[...jobs.values()];
  if(now){for(const job of list)job();return}
  const next=()=>{const end=performance.now()+4;while(list.length&&performance.now()<end)list.shift()();if(list.length)setTimeout(next,30)};
  setTimeout(next,30);
}
const SONG_DRUMS = ['kick', 'snare', 'hat', 'tom', 'clap', 'ohat', 'rim', 'crash'];
// Shared by the composer and the world. One filter and pan per instrument.
function channels(score,out,tempo=score.bpm) {
  const c=out.context, made=[], keep=n=>(made.push(n),n);
  // One shared return per effect per deck. Zero sends cost no additional nodes.
  let echo,room;
  if(score.tracks.some(l=>l.echo)){
    echo=keep(c.createDelay(1));echo.delayTime.value=45/tempo;
    const fb=keep(c.createGain()),filter=keep(c.createBiquadFilter());
    fb.gain.value=.32;filter.frequency.value=3500;
    echo.connect(filter);filter.connect(fb);fb.connect(echo);filter.connect(out);
  }
  if(score.tracks.some(l=>l.room)){
    room=keep(c.createConvolver());
    const impulse=c.createBuffer(2,Math.floor(c.sampleRate*1.35),c.sampleRate);
    let seed=391;
    for(let k=0;k<2;k++){
      const data=impulse.getChannelData(k);
      for(let i=0;i<data.length;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;data[i]=(seed/2147483648-1)*(1-i/data.length)**3}
    }
    room.buffer=impulse;room.connect(out);
  }
  const buses=score.tracks.map(l=>{
    const f=keep(c.createBiquadFilter());
    f.type='lowpass';f.frequency.value=l.filter;
    let dry=f;
    if(c.createStereoPanner){dry=keep(c.createStereoPanner());dry.pan.value=l.pan;f.connect(dry)}
    dry.connect(out);
    const sends=[[echo,l.echo*.65],[room,l.room*.75]].map(([dest,level])=>{
      if(!level)return null;
      const send=keep(c.createGain());send.gain.value=level;dry.connect(send);send.connect(dest);return send;
    });
    claim(f);
    // Follow a moving dial on the same nodes. False means a new effect send is needed.
    f.follow=l=>{
      const t=c.currentTime, levels=[l.echo*.65,l.room*.75];
      if(levels.some((v,i)=>v&&!sends[i]))return false;
      f.frequency.setTargetAtTime(l.filter,t,.02);
      if(dry!==f)dry.pan.setTargetAtTime(l.pan,t,.02);
      sends.forEach((send,i)=>send?.gain.setTargetAtTime(levels[i],t,.02));
      return true;
    };
    return f;
  });
  buses.tempo=bpm=>echo?.delayTime.setTargetAtTime(45/bpm,c.currentTime,.05);
  // An echo feeds itself, so it has to be taken apart by hand.
  buses.release=()=>{for(const f of buses)release(f);for(const n of made)n.disconnect()};
  return buses;
}
// Everything the live mixer plays goes through the one player (player.js), so that the same note is made only once. Lengths and loudness
// are rounded to steps nobody hears (a twelfth of a doubling: a note up to 3 % longer or shorter, its loudness made up for exactly), or the nudged tempo would make every note new.
const near=(x,parts)=>x>0?2**(Math.round(Math.log2(x)*parts)/parts):0;
const beatKept=(name,hit,takes=3)=>(o,t,v)=>{const n=near(v,12);if(n)keep(name+n.toFixed(4),o,t,(o,t,g=1)=>hit(o,t,n*g),{gain:v/n,takes})};
const kits=Object.fromEntries(Object.keys(DRUM_KITS).map(k=>{const hit=hitKit(k);return [k,(o,t,i,v)=>beatKept(k+i+' ',(o,t,v)=>hit(o,t,i,v),1)(o,t,v)]}));
function renderStamp(l,n,out,t,sd,volume=1) {
  const v=l.volume*n.velocity*volume;
  if (v<0.001) return;
  const k=(n.pitch%8+8)%8;
  if (l.voice==='drum') D[SONG_DRUMS[k]](out,t,v*DRUM_LEVEL[k]*SONG);
  else if (DRUM_KITS[l.voice]) kits[l.voice](out,t,k,0.16*v*(LEVEL[l.voice]??1)*SONG);
  else if(l.voice==='custom'){
    const f=N(n.pitch+12*l.octave),duration=Math.min(6,n.length*sd);
    const vol=0.115*v*(LEVEL.custom??1)*SONG,loud=near(vol,12),dur=near(duration,12),how={type:l.shape,f,dur,attack:Math.min(l.attack,dur*.7),hold:dur*.2,release:l.release,vib:f*.01*l.vibrato,detune:l.detune};
    if(loud)keep('custom'+loud.toFixed(5)+JSON.stringify(how),out,t,(o,t,g=1)=>tone(o,t,{...how,vol:loud*g}),{gain:vol/loud});
  }
  else voice(MUSIC_VOICES.includes(l.voice)?l.voice:'marimba')(out,t,N(n.pitch+12*l.octave),Math.min(6,n.length*sd),0.16*v*SONG);
}
function renderScore(score,buses,step,t,sd,inputs,skip) {
  for (const n of score.steps[step%score.steps.length]) {
    if(skip?.includes(n.i+':'+n.pitch))continue;
    const l=score.tracks[n.i], mix=!inputs||l.role==='always'?1:inputs[l.role]||0;
    const shift=(step%4===2?score.swing*2:0)+n.delay;
    renderStamp(l,n,buses[n.i],t+shift*sd,sd,mix);
  }
}
// Print the editor mix using identical instrument voices. Render in offline time,
// never attach a game clock and never start a live deck or trigger a rule.
export async function renderWave(raw,{clip=null,inputs=null,tail=true}={}){
  const s=compileScore(raw),sd=15/s.bpm;
  if(clip!=null){
    if(!Number.isInteger(clip)||clip<0||clip>=s.order.length)throw Error('Choose a valid clip.');
    s.steps=s.steps.slice(clip*s.clipSteps,(clip+1)*s.clipSteps);
  }
  const total=s.steps.reduce((sum,row)=>sum+row.length,0);
  if(!total)throw Error('Add or unmute a note first.');
  const AC=globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext;
  if(!AC)throw Error('This browser does not support offline audio.');
  const rate=44100,duration=sd*s.steps.length;
  const end=duration+(tail?3:0);
  await ready(s.tracks.map(l=>l.voice)); // real recordings
  const context=new AC(2,Math.round(end*rate),rate);
  const out=context.createGain();out.connect(context.destination);
  if(tail){out.gain.setValueAtTime(1,end-.12);out.gain.linearRampToValueAtTime(0,end)}
  const buses=channels(s,out);
  // Schedule short batches to keep the graph bounded on dense arrangements.
  let resume=Promise.resolve();
  const schedule=(first,last)=>{for(let i=first;i<last;i++)renderScore(s,buses,i,i*sd,sd,inputs)};
  if(total>1800 && context.suspend){
    schedule(0,32);
    for(let next=32;next<s.steps.length;next+=32){
      const pause=context.suspend((next-1)*sd);
      resume=resume.then(()=>pause).then(()=>{schedule(next,Math.min(next+32,s.steps.length));return context.resume()});
    }
  }else schedule(0,s.steps.length);
  const [audio]=await Promise.all([context.startRendering(),resume]);
  return encodeWave(audio);
}
// QA: a built-in theme as raw samples ([left, right] at 44.1 kHz), without the live mixer. `only` = the stems to keep, `inputs` = the
// adaptive layers it is played with. The checks measure how loud its parts are beside each other.
export async function renderTheme(id,{bars=8,only=null,inputs=null}={}){
  const tr=TRACKS[resolveTrack(id)],sd=15/tr.bpm,steps=bars*tr.steps,c=new OfflineAudioContext(2,Math.ceil((steps*sd+1)*44100),44100);
  const sum=c.createGain();sum.connect(c.destination);
  const was=[st.inputs,st.clockBpm];
  st.inputs={danger:0,speed:0,water:0,intensity:0,...inputs};st.clockBpm=0;
  try{
    const d=makeDeck(tr.id,0,0,sum);
    if(only)for(const L of LAYERS)if(!only.includes(L)){d.stems[L].disconnect();d.target[L]=0;d.stems[L].gain.value=0}
    for(let i=0;i<steps;i++){d.step=i;playStep(d,i*sd)}
  }finally{[st.inputs,st.clockBpm]=was}
  const audio=await c.startRendering();
  return [audio.getChannelData(0),audio.getChannelData(1)];
}
export const remixOf=id=>remix(TRACKS[resolveTrack(id)]);
// Preview uses its own bus. Never takes over the world's deck or Beat Clock.
// spatial: 'world' = a speaker in the level (follows the game's music), 'map' = the editor's zone map.
const previews=new Set(), speaking=new Map(); // speaking: a song playing from speakers in the level -> its one time line
// When each step of a song sounds. All its speakers read the same one, so they stay together while the world slows down and wakes up.
function timeLine(c,at){
  const times=new Map([[0,at]]);let last=0;
  return {c,users:0,now(){return [last,times.get(last)]},at(step,gap){
    while(last<step){times.set(last+1,times.get(last)+gap);last++;times.delete(last-64)}
    return times.get(step)??times.get(last);
  }};
}
export function previewScore(raw,onStep,one=null,inputs=null,lead=false,spatial=false,share=null) {
  let c=ensure(); if (!c) return ()=>{};
  let score=compileScore(raw), sd=15/score.bpm;
  let out,field,desk,buses,placed=null;
  const patch=()=>{desk=c.createGain();desk.connect(out);buses=channels(score,desk)};
  const wire=()=>{
    out=c.createGain();
    field=spatial&&c.createStereoPanner?c.createStereoPanner():null;
    const destination=spatial==='world'?S.musicSum:S.previewVol;
    if(spatial)out.gain.value=0;
    if(field){out.connect(field);field.connect(destination)}else out.connect(destination);
    patch();
  };
  wire();
  if(!one)readyScore(score,c,true);
  let next=c.currentTime+0.025, step=0, timer, last=-1, stopped=false;
  // Two speakers playing one song play it together, not each from its own start.
  let line=null;
  const join=()=>{
    line=speaking.get(share);if(line?.c!==c)speaking.set(share,line=timeLine(c,next));
    line.users++;[step,next]=line.now();
  };
  const leave=()=>{if(line&&!--line.users&&speaking.get(share)===line)speaking.delete(share);line=null};
  if(share)join();
  // more than the theme's: the pictures just after Play can take a quarter of a second, and with .2 a note went missing there
  const reach=reacher(.32), skips=new Map(); // skips: step -> pitches a hand just played there
  // a speaker in the level slows down with the world, as the theme does
  const pace=()=>spatial==='world'?sd/drag:sd;
  // what is heard now left the page a moment ago: the sound device's own delay (large on wireless headphones)
  // The place in the tune comes from the steps as they were really sent out, so it holds through tempo edits and a slowed world.
  let sent=[]; // [step, when it sounds]
  const heard=(ago=0)=>{
    const t=c.currentTime-(c.outputLatency||c.baseLatency||0)-ago;
    while(sent.length>1&&sent[1][1]<=t)sent.shift();
    const [a,at]=sent[0]||[step,next],[b,to]=sent[1]||[step,next];
    return t<at||to<=at?a+(t-at)/pace():a+(t-at)/(to-at)*(b-a);
  };
  stop.place=(volume,pan,seconds=.08)=>{
    if(stopped)return;
    placed=[volume,pan];
    const at=c.currentTime;
    out.gain.setTargetAtTime(volume,at,Math.max(.008,seconds/4));
    field?.pan.setTargetAtTime(pan,at,.035);
  };
  // The sound device was replaced: carry on from the same step on the new one.
  const move=fresh=>{
    if(one){stop();return}
    c=fresh;wire();readyScore(score,c);next=c.currentTime+.1;sent=[];if(share){leave();join()}
    if(placed)stop.place(...placed);
  };
  previews.add(move);
  function stop(fade=0){
    if(stopped)return;
    stopped=true; clearInterval(timer);previews.delete(move);leave();
    const sec=Number.isFinite(fade)?Math.max(0,Math.min(fade,12)):0;
    out.gain.setTargetAtTime(0,c.currentTime,Math.max(.008,sec/5));
    const end=[out,field,desk],used=buses;
    setTimeout(()=>{for(const n of end)n?.disconnect();used.release()},55+1000*sec);
  }
  if(lead&&!one){
    for(let i=0;i<score.sig;i++)tone(out,next+i*4*sd,{type:'sine',f:i?820:1230,dur:.055,vol:.19});
    next+=score.sig*4*sd;
  }
  if(one) {
    renderStamp(score.tracks[one.i],one,buses[one.i],next,sd);
    timer=setTimeout(stop,1600);
  } else {
    const voices=score.tracks.map(l=>l.voice),patience=c.currentTime+2.5;
    const tick=()=>{
      const now=c.currentTime,far=reach(now);
      // The first time, wait for the recordings the tune needs rather than start with some of them missing.
      if(!step&&!lead&&!share&&now<patience&&!loaded(voices)){next=now+.06;return}
      // Behind after a long wait: go on from the right place in the tune, instead of playing what was missed all at once.
      if (next<now-0.02) {const n=Math.ceil((now-next)/pace());step+=n;next=line?line.at(step,pace()):next+n*pace();}
      while(next<=now+far){
        const own=skips.get(step);skips.delete(step);sent.push([step,next]);
        renderScore(score,buses,step++,next,pace(),inputs,own);next=line?line.at(step,pace()):next+pace();
      }
      const beat=Math.floor(heard())%score.steps.length;
      if(beat>=0&&beat!==last){last=beat;onStep?.(beat);}
    };
    // The place in the tune the listener hears, in steps with a fraction; null while counting in. ago: or heard that many seconds ago.
    stop.place16=(ago=0)=>{const at=heard(ago);return at<-1?null:Math.max(0,at)};
    // Where the line stands in the grid, null before the first note. Swing holds back the third sixteenth of each beat, and the line with it.
    stop.line16=()=>{
      const at=heard();if(at<0)return null;
      const beat=at-at%4,x=at%4,late=2+score.swing*2;
      return beat+(x<=1||x>=3?x:x<late?1+(x-1)/(late-1):2+(x-late)/(3-late));
    };
    // A note tapped by hand and written down at a step still to come would sound twice.
    stop.played=(at,i,pitch)=>{if(at>=step)skips.set(at,[...(skips.get(at)||[]),i+':'+pitch])};
    stop.editNotes=raw=>{score=compileScore(raw);};
    // Hear mixer, lane and tempo edits without restarting the loop. Notes that
    // already sound finish on the previous desk, which is then released.
    stop.update=raw=>{
      if(stopped)return;
      const bpm=score.bpm,was=score.steps.length;
      score=compileScore(raw);readyScore(score,c);
      // Another number of clips: stay at this place instead of jumping to wherever the count of steps now falls.
      if(score.steps.length!==was){const at=(step%was)%score.steps.length;for(const x of sent)x[0]+=at-step;step=at;skips.clear()}
      if(score.bpm===bpm&&score.tracks.length===buses.length&&score.tracks.every((l,i)=>buses[i].follow(l)))return;
      const old=desk,used=buses;
      patch();
      setTimeout(()=>{old.disconnect();used.release()},9000);
      sd=15/score.bpm;
    };
    tick(); timer=setInterval(tick,25);
  }
  return stop;
}
export function startSpeaker(id){
  const tr=TRACKS[resolveTrack(id)];
  if(!tr||(!tr.score&&tr.song)||!running()||!st.wantPlay)return null;
  return previewScore(tr.score||remix(tr),null,null,null,false,'world',tr.id);
}
// Short event motifs use the first bar, without changing the world beat or
// sending gameplay pulses. Bound work even for very dense user arrangements.
export function playMotif(id) {
  const score=TRACKS[resolveTrack(id)]?.score, c=S.ctx;
  if(!score || !st.wantPlay || !running())return null;
  const out=c.createGain(), sd=15/(st.clockBpm||score.bpm)/drag;
  out.gain.value=.72;out.connect(S.musicVol);
  const buses=channels(score,out);
  const start=c.currentTime+.025;
  let count=0;
  for(let step=0;step<score.sig*4;step++){
    for(const n of score.steps[step]){
      if(count++>=64)break;
      const l=score.tracks[n.i],shift=(step%4===2?score.swing*2:0)+n.delay;
      renderStamp(l,n,buses[n.i],start+sd*(step+shift),sd);
    }
  }
  const end=start+score.sig*4*sd;
  out.gain.setTargetAtTime(0,end,.1);
  const finish=()=>{out.disconnect();buses.release()};
  const timer=setTimeout(finish,1000*(score.sig*4*sd+.6));
  return ()=>{
    clearTimeout(timer);
    out.gain.cancelScheduledValues(c.currentTime);
    out.gain.setTargetAtTime(0,c.currentTime,.02);
    setTimeout(finish,120);
  };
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
    const sc = tr.scaleArr, L = sc.length; const semi = tr.root + sc[((n % L) + L) % L] + 12 * Math.floor(n / L) + 12 * trk.oct + (trk.voice === 'bass' ? -12 : 0);
    voice(SONG_VOICE[trk.voice] || trk.voice)(d.stems.lead, tt, N(semi), len * sg.per * sd, 0.18 * trk.vol * oldShare(SONG_VOICE[trk.voice] || trk.voice)); // these songs keep the mix they were made with
  }
}
export const TRACK_LIST = TRACK_DATA.map((d) => ({ id: d.id, label: d.label, group: d.group, franchise: d.franchise || null, bpm: d.bpm }));
export function resolveTrack(name) {
  if (name == null) return null;
  const s = String(name).trim(); if (!s) return null;
  if (TRACKS[s]) return s;
  const l = s.toLowerCase();
  if (TRACKS[l]) return l;
  if (TRACK_ALIASES[l]) return TRACK_ALIASES[l];
  if (TRACKS['song:' + s]) return 'song:' + s;
  const byLabel = TRACK_DATA.find((d) => d.label.toLowerCase() === l); if (byLabel) return byLabel.id;
  return null;
}

// ===================================================================================== voices
// voice(out, t, f, dur, vol)
const HAND = new WeakMap(); // sound output -> its last theremin note
const V = {
  marimba: (o, t, f, d, v) => { tone(o, t, { type: 'sine', f, dur: Math.min(0.6, d * 0.9), vol: v, attack: 0.002 }); tone(o, t, { type: 'sine', f: f * 4, dur: 0.07, vol: v * 0.25, attack: 0.001 }); },
  bell: (o, t, f, d, v) => { tone(o, t, { type: 'sine', f, dur: Math.max(0.5, d * 1.6), vol: v * 0.8, attack: 0.003 }); tone(o, t, { type: 'sine', f: f * 2.76, dur: 0.35, vol: v * 0.18 }); tone(o, t, { type: 'sine', f: f * 5.4, dur: 0.15, vol: v * 0.08 }); },
  celesta: (o, t, f, d, v) => { tone(o, t, { type: 'sine', f, dur: Math.max(0.4, d * 1.3), vol: v * 0.8, attack: 0.002 }); tone(o, t, { type: 'sine', f: f * 4, dur: 0.12, vol: v * 0.15 }); },
  vibes: (o, t, f, d, v) => { tone(o, t, { type: 'sine', f, dur: Math.max(0.5, d * 1.5), vol: v * 0.8, attack: 0.003, vib: f * 0.01, vibRate: 5 }); tone(o, t, { type: 'sine', f: f * 4, dur: 0.15, vol: v * 0.12 }); },
  epiano: (o, t, f, d, v) => { tone(o, t, { type: 'sine', f, dur: Math.max(0.3, d * 1.2), vol: v * 0.75, attack: 0.004 }); tone(o, t, { type: 'sine', f: f * 2, dur: Math.max(0.15, d * 0.5), vol: v * 0.22, attack: 0.002 }); tone(o, t, { type: 'triangle', f: f * 7, dur: 0.04, vol: v * 0.05 }); },
  pluck: (o, t, f, d, v) => { tone(o, t, { type: 'sawtooth', f, dur: Math.min(0.5, d * 0.7), vol: v * 0.45, attack: 0.001, filter: Math.min(5000, f * 5) }); tone(o, t, { type: 'triangle', f: f * 2, dur: 0.12, vol: v * 0.15, attack: 0.001 }); },
  twang: (o, t, f, d, v) => { tone(o, t, { type: 'sawtooth', f: f * 1.012, f2: f, glide: 0.05, dur: Math.min(0.45, d * 0.8), vol: v * 0.4, attack: 0.001, filter: Math.min(4200, f * 6), q: 2.5, curve: 'lin' }); },
  lute: (o, t, f, d, v) => { tone(o, t, { type: 'triangle', f, dur: Math.min(0.6, d * 0.8), vol: v * 0.7, attack: 0.001 }); tone(o, t, { type: 'sawtooth', f, dur: 0.1, vol: v * 0.15, attack: 0.001, filter: 2200 }); },
  koto: (o, t, f, d, v) => { tone(o, t, { type: 'triangle', f: f * 1.02, f2: f, glide: 0.07, dur: Math.min(0.8, d * 1.1), vol: v * 0.7, attack: 0.001, curve: 'lin' }); tone(o, t, { type: 'sine', f: f * 3, dur: 0.1, vol: v * 0.18 }); },
  oud: (o, t, f, d, v) => { tone(o, t, { type: 'sawtooth', f: f * 0.985, f2: f, glide: 0.06, dur: Math.min(0.5, d * 0.8), vol: v * 0.4, attack: 0.001, filter: Math.min(3000, f * 4), q: 1.5, curve: 'lin' }); tone(o, t, { type: 'triangle', f, dur: 0.2, vol: v * 0.25 }); },
  harpsi: (o, t, f, d, v) => { tone(o, t, { type: 'sawtooth', f, dur: Math.min(0.4, d * 0.6), vol: v * 0.3, attack: 0.001, filter: 3500 }); tone(o, t, { type: 'square', f: f * 2, dur: 0.12, vol: v * 0.08, attack: 0.001, filter: 4000 }); },
  harp: (o, t, f, d, v) => { tone(o, t, { type: 'triangle', f, dur: Math.max(0.5, d * 1.4), vol: v * 0.65, attack: 0.002 }); tone(o, t, { type: 'sine', f: f * 2, dur: 0.3, vol: v * 0.2 }); },
  pizz: (o, t, f, d, v) => { tone(o, t, { type: 'triangle', f, dur: 0.22, vol: v * 0.8, attack: 0.002 }); tone(o, t, { type: 'sine', f: f * 2, dur: 0.08, vol: v * 0.2 }); },
  flute: (o, t, f, d, v) => { tone(o, t, { type: 'sine', f, dur: d * 1.05, vol: v * 0.75, attack: 0.05, vib: f * 0.01, vibRate: 5.2, hold: d * 0.6 }); noise(o, t, { dur: 0.08, vol: v * 0.06, type: 'bandpass', f: f * 2, q: 3 }); },
  ney: (o, t, f, d, v) => { tone(o, t, { type: 'sine', f, dur: d * 1.05, vol: v * 0.7, attack: 0.07, vib: f * 0.014, vibRate: 4.5, hold: d * 0.6 }); noise(o, t, { dur: d * 0.8, vol: v * 0.05, type: 'bandpass', f: f * 1.5, q: 2, attack: 0.05 }); },
  whistle: (o, t, f, d, v) => { tone(o, t, { type: 'sine', f: f * 2, dur: d * 1.05, vol: v * 0.55, attack: 0.03, vib: f * 0.03, vibRate: 5.5, hold: d * 0.5 }); },
  ocarina: (o, t, f, d, v) => { tone(o, t, { type: 'sine', f, dur: d * 1.05, vol: v * 0.7, attack: 0.04, vib: f * 0.008, vibRate: 5, hold: d * 0.6 }); tone(o, t, { type: 'triangle', f: f * 2, dur: d, vol: v * 0.06, attack: 0.04 }); },
  // an oscillator played without touch: the hand slides from the last note to this one, then shakes to keep it alive. A warm, slightly reedy tone that turns purer higher up
  theremin: (o, t, f, d, v) => {
    const c = o.context, full = t + Math.min(0.42, d), was = HAND.get(o), slur = was && t > was.t + 0.02 && t - was.end < 0.3 && was.f !== f, slide = Math.min(slur ? 0.05 + 0.05 * Math.abs(Math.log2(f / was.f)) : 0.06, d * 0.4), end = t + d + 0.45; HAND.set(o, { t, f, end: t + d });
    const s = c.createOscillator(), low = c.createBiquadFilter(), warm = c.createBiquadFilter(), g = c.createGain(), shake = c.createOscillator(), depth = c.createGain(), swell = c.createGain(), drift = c.createOscillator(), stray = c.createGain();
    s.setPeriodicWave(c.createPeriodicWave(new Float32Array(11), Float32Array.from([0, 1, 0.5, 0.34, 0.2, 0.13, 0.085, 0.05, 0.03, 0.02, 0.012])));
    s.frequency.setValueAtTime(slur ? was.f : f * 0.94, t); s.frequency.exponentialRampToValueAtTime(f, t + slide);
    low.type = 'lowpass'; low.frequency.value = 2300; low.Q.value = 0.5; warm.type = 'peaking'; warm.frequency.value = 620; warm.Q.value = 0.9; warm.gain.value = 5;
    shake.frequency.value = 6.2; depth.gain.setValueAtTime(0, t); swell.gain.setValueAtTime(0, t); if (d > 0.2) { depth.gain.setValueAtTime(0, t + 0.12); depth.gain.linearRampToValueAtTime(34, full); swell.gain.setValueAtTime(0, t + 0.12); swell.gain.linearRampToValueAtTime(v * 0.09, full); swell.gain.setTargetAtTime(0, t + d, 0.05); }
    drift.frequency.value = 0.83; stray.gain.value = 4; s.detune.value = -2;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v * 0.8, t + Math.min(0.045, d * 0.3)); g.gain.linearRampToValueAtTime(v, t + Math.max(0.05, d * 0.6)); g.gain.setTargetAtTime(0, t + Math.max(0.05, d * 0.6, d - 0.02), 0.06);
    shake.connect(depth); depth.connect(s.detune); shake.connect(swell); swell.connect(g.gain); drift.connect(stray); stray.connect(s.detune); s.connect(low); low.connect(warm); warm.connect(g); g.connect(o);
    for (const n of [s, shake, drift]) { n.start(t); n.stop(end); } unhook([s, shake, drift], [low, warm, g, depth, swell, stray]);
  },
  brass: (o, t, f, d, v) => { tone(o, t, { type: 'sawtooth', f, dur: d * 1.05, vol: v * 0.42, attack: 0.03, filter: Math.min(2600, f * 4), hold: d * 0.5, vib: f * 0.006, vibRate: 5 }); tone(o, t, { type: 'square', f: f / 2, dur: d, vol: v * 0.1, attack: 0.03, filter: 900, hold: d * 0.5 }); },
  accordion: (o, t, f, d, v) => { tone(o, t, { type: 'square', f, dur: d * 1.02, vol: v * 0.22, attack: 0.02, filter: 1800, hold: d * 0.6 }); tone(o, t, { type: 'square', f, detune: 9, dur: d * 1.02, vol: v * 0.18, attack: 0.02, filter: 1600, hold: d * 0.6 }); },
  calliope: (o, t, f, d, v) => { tone(o, t, { type: 'sine', f, dur: d * 1.02, vol: v * 0.55, attack: 0.02, vib: f * 0.012, vibRate: 6.5, hold: d * 0.6 }); tone(o, t, { type: 'square', f: f * 2, dur: d, vol: v * 0.06, attack: 0.02, filter: 3000, hold: d * 0.6 }); },
  organ: (o, t, f, d, v) => { for (const [m, a] of [[1, 0.45], [2, 0.25], [3, 0.12]]) tone(o, t, { type: 'sine', f: f * m, dur: d * 1.02, vol: v * a, attack: 0.015, hold: d * 0.7 }); },
  saw_lead: (o, t, f, d, v) => { tone(o, t, { type: 'sawtooth', f, dur: d * 1.02, vol: v * 0.3, attack: 0.01, filter: 2600, hold: d * 0.5 }); tone(o, t, { type: 'sawtooth', f, detune: 10, dur: d * 1.02, vol: v * 0.22, attack: 0.01, filter: 2200, hold: d * 0.5 }); },
  square_lead: (o, t, f, d, v) => { tone(o, t, { type: 'square', f, dur: d * 1.02, vol: v * 0.26, attack: 0.008, filter: 3000, hold: d * 0.5, vib: f * 0.005, vibRate: 6 }); },
  square: (o, t, f, d, v) => tone(o, t, { type: 'square', f, dur: Math.min(0.3, d), vol: v * 0.22, attack: 0.004, filter: 2600 }),
  synth: (o, t, f, d, v) => { tone(o, t, { type: 'sawtooth', f, dur: Math.max(0.12, Math.min(0.3, d * 1.2)), vol: v * 0.5, attack: 0.003, filter: 2600, q: 2 }); },
  chip: (o, t, f, d, v) => { tone(o, t, { type: 'square', f, dur: d * 0.9, vol: v * 0.3, attack: 0.002, filter: 5000, hold: d * 0.5 }); },
  choir: (o, t, f, d, v) => { tone(o, t, { type: 'sawtooth', f, dur: d * 1.1, vol: v * 0.3, attack: Math.min(0.18, d * 0.35), filter: 900, q: 3, vib: f * 0.006, vibRate: 4.5, hold: d * 0.6 }); tone(o, t, { type: 'sawtooth', f, detune: -8, dur: d * 1.1, vol: v * 0.22, attack: Math.min(0.2, d * 0.35), filter: 1300, q: 4, hold: d * 0.6 }); },
  // pads (vol already low; long attack)
  pad: (o, t, f, d, v) => { tone(o, t, { type: 'triangle', f, dur: d, vol: v * 0.7, attack: Math.min(0.35, d * 0.3), hold: d * 0.5 }); tone(o, t, { type: 'sine', f: f * 1.003, dur: d, vol: v * 0.5, attack: Math.min(0.4, d * 0.35), hold: d * 0.5 }); },
  dark_pad: (o, t, f, d, v) => { tone(o, t, { type: 'sawtooth', f, dur: d, vol: v * 0.35, attack: Math.min(0.6, d * 0.4), filter: 600, hold: d * 0.4 }); tone(o, t, { type: 'sine', f: f / 2, dur: d, vol: v * 0.4, attack: Math.min(0.4, d * 0.4), hold: d * 0.4 }); },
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
Object.assign(STAND_IN,V);
Object.assign(V,VOICES);
Object.assign(V,SYNTHS);
export const MUSIC_VOICES = Object.keys(V);
export const KIT_NAMES = Object.keys(DRUM_KITS);
const _vc = {};
// Two leads slide over from the note before when it has only just ended: that note is part of what the new one is.
const SLIDES = { theremin: HAND, square_lead: sung }, lately = new WeakMap(); // sound output -> its last note
function cameFrom(id, o, t, f, d) {
  let own = lately.get(o); if (!own) lately.set(o, own = {});
  const was = own[id]; if (!was || Math.abs(t - was.t) > 0.03) own[id] = { t, f, end: t + d };
  const gap = was && t > was.t + 0.03 ? t - was.end : 9; return gap < 0.3 ? { f: was.f, gap: gap < 0.07 ? 0 : 0.15 } : null;
}
const voice = (id) => _vc[id] || (_vc[id] = ((f, level, name) => (o, t, hz, d, v) => {
  v *= level; if (o.context !== S.ctx || !loaded([name])) { f(o, t, hz, d, v); return; }
  const loud = near(v, 12), len = near(d, 12), slide = SLIDES[name]; if (!loud) return;
  const was = slide ? cameFrom(name, o, t, hz, d) : null;
  keep(`${name} ${hz.toFixed(2)} ${len.toFixed(4)} ${loud.toFixed(5)}${was ? ` ${was.f.toFixed(2)} ${was.gap}` : ''}`, o, t, (o, t, g = 1) => {
    if (slide) { if (was) slide.set(o, { t: t - 1, f: was.f, end: t - was.gap }); else slide.delete(o); }
    f(o, t, hz, len, loud * g);
  }, { gain: v / loud, takes: isRecorded(name) ? 3 : 1 });
})(V[id] || V.pad, LEVEL[V[id] ? id : 'pad'] ?? 1, V[id] ? id : 'pad'));

export const playVoice = (id, ...a) => voice(id)(...a);

// ===================================================================================== drums
const RAW = {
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
const D = Object.fromEntries(Object.entries(RAW).map(([k, hit]) => [k, beatKept('drum ' + k + ' ', hit)]));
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
// every instrument a theme or a song plays
export const voicesOf = (id) => { const tr = TRACKS[resolveTrack(id)]; return tr ? (tr.score || tr.song)?.tracks.map((l) => SONG_VOICE[l.voice] || l.voice) || Object.values(tr.inst) : []; };
function makeDeck(id, at, fade = 0.6, sum = S.musicSum) {
  const c = sum.context, tr = TRACKS[id] || TRACKS.meadow; ready(voicesOf(id));
  const gain = c.createGain(); gain.gain.value = 0.0001; gain.connect(sum);
  const stems = {}; const mix = mixFor(tr);
  for (const L of LAYERS) { const g = c.createGain(); g.gain.value = mix[L]; g.connect(gain); stems[L] = claim(g); }
  const deck = { id, tr, gain, stems, step: 0, next: at, bpm: tempoFor(tr), rate: 1, stopAt: Infinity, target: mix, alive: true };
  if (tr.score) { deck.buses = channels(tr.score,gain,deck.bpm); if (sum === S.musicSum) readyScore(tr.score,c); }
  else if (sum === S.musicSum) deck.air = air(c,gain,sum,tr.sig === 3 ? 60 / deck.bpm : 45 / deck.bpm);
  gain.gain.setValueAtTime(0.0001, at); gain.gain.linearRampToValueAtTime(1, at + Math.max(0.01,fade));
  return deck;
}
// A little echo behind the built-in themes, in time with each. A maker's song has its own Echo dial and sounds as it does in the Music Room.
function air(c, from, to, wait) {
  while (wait > 0.55) wait /= 2;
  const dly = c.createDelay(1), fb = c.createGain(), soft = c.createBiquadFilter(), wet = c.createGain();
  dly.delayTime.value = wait; fb.gain.value = 0.28; soft.type = 'lowpass'; soft.frequency.value = 2600; wet.gain.value = 0.18;
  from.connect(dly); dly.connect(soft); soft.connect(fb); fb.connect(dly); soft.connect(wet); wet.connect(to);
  return { tempo: (w) => { while (w > 0.55) w /= 2; dly.delayTime.setTargetAtTime(w, c.currentTime, 0.05); }, release: () => { for (const n of [dly, fb, soft, wet]) n.disconnect(); } };
}
function retune(d) { const was = d.bpm; d.bpm = tempoFor(d.tr); if (d.bpm === was) return; d.buses?.tempo(d.bpm); d.air?.tempo((d.tr.sig === 3 ? 60 : 45) / d.bpm); }
function killDeck(d, fade = 1.2) {
  const c = S.ctx; if (!c || !d.alive) return;
  const t = c.currentTime;
  try { d.gain.gain.cancelScheduledValues(t); d.gain.gain.setValueAtTime(Math.max(0.0001, d.gain.gain.value), t); d.gain.gain.linearRampToValueAtTime(0.0001, t + fade); } catch (e) {}
  d.stopAt = t + fade + 0.1;
}
function dropDeck(d) { d.alive = false; try { d.gain.disconnect(); for (const L of LAYERS) { release(d.stems[L]); d.stems[L].disconnect(); } d.buses?.release(); d.air?.release(); } catch (e) {} }
const stepDur = (d) => 60 / (d.bpm * d.rate * drag) / 4;
// While the world is slow (World.pace, the Zoom Boots) the tune plays at half its tempo and muffled. Half, not an eighth: it stays a tune,
// and every echo still falls on the beat. It speeds up again with the world.
let drag = 1;
const HALF_AT = 0.15, MUFFLED = 2400; // the pace at which it has reached half tempo; how much of the treble is left there (Hz)
export const setPace = (pace) => { drag = pace < 1 ? 0.5 + 0.5 * Math.max(0, (pace - HALF_AT) / (1 - HALF_AT)) : 1; };
export const tempoShare = () => drag;
const treble = () => Math.min(st.filter, 18000 * Math.pow(MUFFLED / 18000, (1 - drag) * 2));
export function deckBeat(d, t) { return (d.step + (t - d.next) / stepDur(d)) / 4; }
// the deck that defines "the beat" (newest live one)
export function mainDeck() { for (let i = st.decks.length - 1; i >= 0; i--) if (st.decks[i].stopAt === Infinity) return st.decks[i]; return null; }

// ===================================================================================== step scheduler
function stemOn(d, L) { return (d.target[L] ?? 0) > 0.01 || d.stems[L].gain.value > 0.01; }
function playStep(d, t) {
  if (d.tr.score) { renderScore(d.tr.score,d.buses,d.step,t,stepDur(d),st.inputs); return; }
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
      const vb = tr.bass === 'pulse16' ? 0.13 : tr.bass === 'drone' || tr.bass === 'sustain' ? 0.15 : 0.21;
      voice(tr.inst.bass)(out.bass, tt, N(semi), len * sd * 0.92, vb);
      if (tr.bass === 'drone' && sb === 0) voice(tr.inst.bass)(out.bass, t, N(semi + 7), spb * sd, 0.08);
    }
  }
  // ---- pad
  const pp = PAD[tr.pad];
  if (pp && stemOn(d, 'pad') && pp.p[sb % pp.p.length] === 'x') {
    let len = 1; while (sb + len < spb && pp.p[(sb + len) % pp.p.length] !== 'x') len++;
    const dur = pp.short ? Math.min(len * sd, pp.short * 4 * sd) : len * sd;
    const tones = pp.fifth ? ['power', 'drone'].includes(tr.inst.pad) ? [0, 12] : [0, 7, 12] : ch.tones; // those two bring a fifth of their own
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
    voice('saw_bass')(out.danger, t, N(R0 + tr.harmArr[0] + k - 24 + (k === 8 ? tr.harmArr[5] - 8 : 0)), sd * 1.6, 0.12);
    if (sb % (spb === 12 ? 4 : 8) === 0) D.tom(out.danger, t, 0.6);
    if (bar % 4 === 3 && sb >= spb - 4) D.snare(out.danger, t, 0.5);
  }
  // ---- water shimmer
  if (stemOn(d, 'water') && sb % 4 === 0) {
    const k = [0, 2, 4, 3][(sb / 4 + bar) % 4];
    const hz = N(R0 + chordTone(ch, k) + 24), len = near(sd * 6, 12); keep(`water bell ${hz.toFixed(2)} ${len.toFixed(3)}`, out.water, t, (o, t, g = 1) => V.bell(o, t, hz, len, 0.07 * g));
    if (sb === 0 && bar % 2 === 0) keep('water drop', out.water, t + sd * 3, (o, t, g = 1) => tone(o, t, { type: 'sine', f: 700, f2: 1500, dur: 0.08, vol: 0.05 * g }));
  }
}

const reach = reacher(0.2);
function tick() {
  const c = S.ctx; if (!c) return;
  pollDirector();
  const now = c.currentTime, far = reach(now);
  // apply duck / filter
  try { ease(S.musicDuck.gain, st.duck, now, 0.12); ease(S.musicFilter.frequency, treble(), now, 0.15); } catch (e) {}
  for (let i = st.decks.length - 1; i >= 0; i--) {
    const d = st.decks[i];
    if (now > d.stopAt) { dropDeck(d); st.decks.splice(i, 1); continue; }
    // adaptive stem targets (smoothed)
    const mix = mixFor(d.tr); d.target = mix;
    for (const L of LAYERS) { try { ease(d.stems[L].gain, Math.round(mix[L] * 200) / 200, now, L === 'danger' || L === 'drumsHi' ? 0.5 : 0.8); } catch (e) {} }
    if (d.next < now - 0.4) { const sd = stepDur(d); const skip = Math.ceil((now - d.next) / sd); d.step += skip; d.next += skip * sd; } // hidden tab: never burst
    let guard = 0;
    while (d.next < now + far && guard++ < 64) {
      if (d.next >= now - 0.02) { st.played++; try { playStep(d, Math.max(d.next, now + 0.012)); } catch (e) { st.errors++; } } else st.dropped++;
      d.next += stepDur(d); d.step++;
      if (d.step % 4 === 0 && d === mainDeck()) emitBeat(d);
    }
  }
}
function emitBeat(d) { const b = d.step / 4; for (const fn of st.listeners) { try { fn(b, d); } catch (e) {} } }
export const onEngineBeat = (fn) => { st.listeners.add(fn); return () => st.listeners.delete(fn); };

// ===================================================================================== director hook (set by director.js)
let director = null;
export function setDirector(fn) { director = fn; }
function pollDirector() { if (director) { try { director(); } catch (e) {} } }

// ===================================================================================== public engine API
function startTimer() { if (!st.timer) st.timer = setInterval(tick, 50); }
function stopTimer() { if (st.timer) { clearInterval(st.timer); st.timer = null; } }
export function play() {
  st.wantPlay = true;
  const c = ensure(); if (!c) return false; // no gesture yet / headless: starts on unlock
  if (!st.playing) {
    st.playing = true;
    const at = c.currentTime + 0.12;
    const d = makeDeck(st.track, at); alignToClock(d, at); st.decks.push(d);
  }
  startTimer();
  return true;
}
export function stop(fade = 0.8) {
  st.wantPlay = false; st.playing = false;
  for (const d of st.decks) killDeck(d, fade);
  if (S.ctx) setTimeout(() => { if (!st.playing) { stopTimer(); for (const d of st.decks) dropDeck(d); st.decks.length = 0; } }, (fade + 0.3) * 1000);
}
// switch track: quantized to the next bar of the current deck; old deck cross-fades out
export function setTrack(id, { fade = 1.6, now: immediate = false } = {}) {
  const r = resolveTrack(id) || 'meadow';
  if (r === st.track && (st.playing ? mainDeck()?.tr === TRACKS[r] : true)) return r;
  st.track = r;
  const c = S.ctx;
  if (!st.playing || !c) return r;
  const cur = mainDeck();
  let at = c.currentTime + 0.1;
  if (cur && !immediate) { const sd = stepDur(cur), spb = cur.tr.steps; const left = (spb - (cur.step % spb)) % spb; at = Math.max(at, cur.next + left * sd); if (at - c.currentTime > 3) at = c.currentTime + 0.1; }
  for (const d of st.decks) if (d.stopAt === Infinity) { const dd = d; setTimeout(() => killDeck(dd, fade), Math.max(0, (at - c.currentTime) * 1000)); dd.stopAt = at + fade + 5; }
  const nd = makeDeck(r, at, fade); alignToClock(nd, at); st.decks.push(nd);
  return r;
}
export const currentTrack = () => st.track;
export const isPlaying = () => st.playing;
// layer inputs = max(director's automatic values, manual values from game code / music.layers)
const IN_KEYS = ['danger', 'speed', 'water', 'intensity'];
function mergeInputs() { for (const k of IN_KEYS) st.inputs[k] = Math.max(st.auto[k], st.manual[k]); }
export function setSceneMix(values) {
  for(const name of ['night','day','rain','snow','spring','summer','autumn','winter','finalLap','leading','pet','health'])
    st.inputs[name]=values?.[name]||0;
}
export function setInputs(o) { for (const k of IN_KEYS) if (o[k] != null && Number.isFinite(+o[k])) st.auto[k] = Math.max(0, Math.min(1, +o[k])); mergeInputs(); }
export function setManual(o) { for (const k of IN_KEYS) if (o[k] != null && Number.isFinite(+o[k])) st.manual[k] = Math.max(0, Math.min(1, +o[k])); mergeInputs(); }
export function setDuck(v, filter) { st.duck = Math.max(0, Math.min(1, v)); if (filter != null) st.filter = Math.max(200, Math.min(18000, filter)); }

// ===================================================================================== Beat Clock lock
// clock: { bpm, beatsAt(): number } (game-time beats). Decks follow it: start aligned, then a gentle tempo nudge (max 3 %).
export function attachClock(clock) { st.clock = clock; st.clockBpm = clock ? clock.bpm : 0; for (const d of st.decks) retune(d); }
export function clockBpmChanged() { st.clockBpm = st.clock ? st.clock.bpm : 0; for (const d of st.decks) retune(d); }
function deckClockRatio(d) { return d.bpm / (st.clockBpm || d.bpm); } // deck beats per clock beat
function alignToClock(d, at) {
  if (!st.clock || !S.ctx) return;
  const lead = at - S.ctx.currentTime; // the clock will have advanced by `lead` seconds when the deck starts
  const cb = st.clock.beatsAt() + lead * st.clockBpm / 60;
  const target = cb * deckClockRatio(d) * 4; // in deck 16ths
  const whole = Math.ceil(target - 1e-6);
  d.step = whole; d.next = at + (whole - target) * stepDur(d);
}
// called every render frame by the director with the clock's current beat. Phase is compared modulo one bar (what beat
// blocks and patterns hear). The game clock can run slower than real time (under 20 frames a second it does so all the time), so
// its speed is measured first:
//   near real time (0.85 - 1.1): the deck plays at the clock's speed plus a small nudge (max 3 %), so it stays on the beat;
//   anything else: the deck keeps its own steady tempo. Following would mean skipping about in the tune every few seconds.
// A big error (pause, tab switch, slow spell) is put right by ONE shift of whole 16ths, once the clock has been steady again.
const FOLLOW = [0.85, 1.1];
export function lock() {
  const c = S.ctx; if (!c || !st.clock) return;
  const cb = st.clock.beatsAt(), now = c.currentTime, k = clockRun;
  // A slowed world: the level's clock crawls, so there is no beat to follow. The tune keeps its steady half tempo and never skips.
  if (drag < 1) { k.clock = null; for (const d of st.decks) { d.rate = 1; d.adrift = 0.08; } return; }
  // The level stood still (a pause) while the tune went on: it goes on from where it is, on the nearest beat, instead of skipping to the old place.
  if (k.clock === st.clock && k.c === c && now - k.last > 0.3) for (const d of st.decks) d.adrift = d.adrift || 0.04;
  if (k.clock !== st.clock || k.c !== c || now - k.last > 0.5 || cb < k.beat) Object.assign(k, { clock: st.clock, c, from: now, beat0: cb, speed: 1, steady: 0, fresh: true });
  k.last = now; k.beat = cb;
  if (now - k.from >= 0.5) {
    const seen = (cb - k.beat0) * 60 / st.clockBpm / (now - k.from);
    k.speed = k.fresh ? seen : k.speed + (seen - k.speed) * 0.4; k.fresh = false; k.from = now; k.beat0 = cb;
    if (Math.abs(k.speed - 1) < 0.02) k.speed = 1;
    k.steady = seen > FOLLOW[0] && seen < FOLLOW[1] ? k.steady + 1 : 0;
  }
  const follow = k.speed >= FOLLOW[0] && k.speed <= FOLLOW[1];
  for (const d of st.decks) {
    if (d.stopAt !== Infinity || d.next > now + 0.65) continue;
    if (!follow) { d.rate = 1; continue; }
    const ratio = deckClockRatio(d), bar = Math.max(1, (st.clock.sig || d.tr.sig) * ratio);
    let err = cb * ratio + (d.shift || 0) - deckBeat(d, now);
    // Back from a slowed world it goes on from where it is in the tune: it takes the nearest beat for its own (shift) and leans onto it, by no more than adrift says (after a pause 4 %, which can't be heard).
    if (d.adrift) { const beat = Math.max(1, ratio); d.lean = d.adrift; d.adrift = 0; d.shift = (d.shift || 0) - Math.round(err / beat) * beat; err -= Math.round(err / beat) * beat; }
    err = ((err % bar) + bar * 1.5) % bar - bar / 2;
    if (d.lean) { if (Math.abs(err) > 0.05 && Math.abs(err) <= 1.01) { d.rate = 1 + Math.max(-d.lean, Math.min(d.lean, err * 0.5)); continue; } d.lean = 0; }
    if (Math.abs(err) <= 0.6) { d.rate = k.speed * (1 + Math.max(-0.03, Math.min(0.03, err * 0.12))); continue; }
    d.rate = k.speed;
    if (k.steady < 3 || now - (d.realignT ?? -9) < 4) continue;
    d.realignT = now;
    d.step = Math.max(0, d.step + Math.round(err * 4)); // jump by whole 16ths (the next step lands on the clock's grid)
  }
}
const clockRun = { clock: null, c: null, last: -9, beat: 0, from: 0, beat0: 0, speed: 1, steady: 0, fresh: true };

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
// The sound device was replaced (core.js renew): the tune carries on from the same step on a fresh deck.
onRenew((c) => {
  const old = mainDeck() || st.decks.at(-1), at = c.currentTime + 0.12;
  st.decks.length = 0;
  if (st.playing) {
    const d = makeDeck(st.track, at, 0.3);
    if (old && old.tr === d.tr) d.step = old.step; else alignToClock(d, at); // lock() finds the beat again without leaving the place in the tune
    st.decks.push(d);
  }
  for (const move of [...previews]) move(c);
});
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
