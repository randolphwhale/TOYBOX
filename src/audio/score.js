// Music Room scores store pitch in semitones from C4, time in sixteenths.
// A pattern is two bars. Repeated letters in the order share all their notes.
export const LENGTH = 32;
export const ROLES = [['always','Always'],['speed','Speed'],['water','Water'],['danger','Danger'],['intensity','Intensity'],['night','Night'],['day','Day'],['rain','Rain / storm'],['snow','Snow'],['spring','Spring'],['summer','Summer'],['autumn','Autumn'],['winter','Winter'],['finalLap','Last lap'],['leading','Race leader'],['pet','Pet in party'],['health','Low health']];
export const WAVES = ['sine','triangle','square','sawtooth'];
export const DRUMS = ['Kick','Snare','Hat','Tom','Clap','Open hat','Rim','Crash'];
export const PITCH = ['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'];
export const pitchName = n => PITCH[(n % 12 + 12) % 12] + (4 + Math.floor(n / 12));
export const clamp = (n,min,max,fallback) => Number.isFinite(+n) ? Math.min(max,Math.max(min,+n)) : fallback;
export const lane = voice => ({voice, echo:0, room:0, volume:0.85, pan:0, filter:18000, octave:0, mute:false, solo:false, role:'always', notes:[],shape:'triangle',attack:0.01,release:0.18,vibrato:0,detune:0, gainMap:[]});
export function freshScore(name = 'My tune') {
  return {version:2,name,sig:4,bpm:112,swing:0,markers:[],order:[0],tracks:['marimba','vibes','sub','drum'].map(lane)};
}
export function cleanScore(raw) {
  const s = freshScore(String(raw?.name || 'My tune').slice(0,44));
  s.sig=+raw?.sig===3?3:4;
  s.credit=String(raw?.credit||"").slice(0,120);
  s.bpm = Math.round(clamp(raw?.bpm,60,200,112));
  s.swing = clamp(raw?.swing,0,0.33,0);
  if (Array.isArray(raw?.order) && raw.order.length) s.order = raw.order.slice(0,32).map(i=>Math.round(clamp(i,0,25,0)));
  for (const m of Array.isArray(raw?.markers) ? raw.markers.slice(0,832):[]) {
    if(!m || !Number.isInteger(m.step)||m.step<0||m.step>=LENGTH||!Number.isInteger(m.pattern)||m.pattern<0||m.pattern>25)continue;
    const name=String(m.name||'').trim().slice(0,32);
    if(name&&!s.markers.some(x=>x.pattern===m.pattern&&x.step===m.step)) s.markers.push({name,pattern:m.pattern,step:m.step,channel:/^[A-H]$/.test(m.channel)?m.channel:''});
  }
  if (Array.isArray(raw?.tracks) && raw.tracks.length) s.tracks = raw.tracks.slice(0,12).map(t=>{
    const l = lane(typeof t?.voice==='string' ? t.voice : 'marimba');
    l.echo=clamp(t?.echo,0,1,0);l.room=clamp(t?.room,0,1,0);
    l.volume=clamp(t?.volume,0,1.5,0.85);
    l.pan=clamp(t?.pan,-1,1,0);
    l.filter=clamp(t?.filter,200,18000,18000);
    l.octave=Math.round(clamp(t?.octave,-2,2,0));
    l.mute=!!t?.mute; l.solo=!!t?.solo;
    if (ROLES.some(r=>r[0]===t?.role)) l.role=t.role;
    if (WAVES.includes(t?.shape)) l.shape=t.shape;
    l.attack=clamp(t?.attack,0.002,0.8,0.01); l.release=clamp(t?.release,0.01,2,0.18);
    l.vibrato=clamp(t?.vibrato,0,3,0); l.detune=clamp(t?.detune,-100,100,0);
    for (const m of Array.isArray(t?.gainMap)?t.gainMap.slice(0,832):[]) {
      if(m&&Number.isInteger(m.step)&&m.step>=0&&m.step<32&&Number.isInteger(m.pattern)&&m.pattern>=0&&m.pattern<=25)
        l.gainMap.push({step:m.step,pattern:m.pattern,value:clamp(m.value,0,1.5,1)});
    }
    l.gainMap.sort((a,b)=>a.step-b.step);
    for (const n of (Array.isArray(t?.notes)?t.notes.slice(0,4096):[])) {
      if (!n || !Number.isFinite(n.pitch) || !Number.isFinite(n.step)) continue;
      l.notes.push({pattern:Math.round(clamp(n.pattern,0,25,0)),step:Math.round(clamp(n.step,0,31,0)),
        pitch:Math.round(clamp(n.pitch,-36,48,0)),length:clamp(n.length,0.25,32,2),
        velocity:clamp(n.velocity,0.05,1.5,1),delay:clamp(n.delay,0,0.95,0)});
    }
    return l;
  });
  return s;
}
// Precompute once so every running step is proportional to its polyphony.
export function gainAt(points,step) {
  if(!points.length)return 1;
  let last=points[0];
  if(step<=last.step)return last.value;
  for (let i=1;i<points.length;i++) {
    const next=points[i];
    if(step<=next.step)return last.value+(next.value-last.value)*(step-last.step)/(next.step-last.step);
    last=next;
  }
  return last.value;
}
export function compileScore(raw) {
  const s=cleanScore(raw), solo=s.tracks.some(l=>l.solo);
  s.clipSteps=s.sig*8;
  const patterns = new Map(s.order.map(k=>[k,Array.from({length:s.clipSteps},()=>[])]));
  s.tracks.forEach((l,i)=>{
    if (l.mute || (solo&&!l.solo)) return;
    const maps=new Map();
    for(const p of l.gainMap){if(!maps.has(p.pattern))maps.set(p.pattern,[]);maps.get(p.pattern).push(p);}
    for (const n of l.notes) {
      const slot=patterns.get(n.pattern)?.[n.step];
      if (slot && slot.length<24) slot.push({...n,i,velocity:n.velocity*gainAt(maps.get(n.pattern)||[],n.step)});
    }
  });
  s.steps = s.order.flatMap(k=>patterns.get(k));
  return s;
}
export function remix(tr) {
  const s=freshScore(tr.label+' remix');
  s.bpm=tr.bpm; s.sig=tr.sig===3?3:4;s.order=[0,1,2,3];
  s.tracks[0].voice=tr.inst.lead;
  s.tracks[1].voice='harp';
  for (let k=0;k<4;k++) {
    const ph=k<2?tr.A:tr.B;
    for (let b=0;b<2;b++) {
      const i=(k%2)*2+b, chord=ph.chords[i];
      for(let j=0;j<tr.sig*2;j++) {
        const m=ph.mel[i*tr.sig*2+j];
        if(m?.semi!=null)s.tracks[0].notes.push({pattern:k,step:b*s.sig*4+j*2,pitch:tr.root+m.semi,length:m.dur*2});
      }
      const bass=tr.root+chord.root-12;
      s.tracks[2].notes.push({pattern:k,step:b*s.sig*4,pitch:bass,length:12});
      for(let j=0;j<s.sig;j++){
        s.tracks[1].notes.push({pattern:k,step:b*s.sig*4+j*4+2,pitch:bass+12+chord.tones[j%chord.tones.length],velocity:0.55});
        s.tracks[3].notes.push({pattern:k,step:b*s.sig*4+j*4,pitch:j%2});
      }
    }
  }
  return cleanScore(s);
}

// Type 0 Standard MIDI file. One channel per audible lane, percussion on 10.
// Toybox automation becomes velocity and game cues become marker meta-events.
export function scoreMidi(raw) {
  const s=compileScore(raw), events=[], out=[], tick=120;
  const tempo=Math.round(60000000/s.bpm);
  const event=(at,data)=>events.push([at,data]);
  event(0,[255,81,3,tempo>>16,(tempo>>8)&255,tempo&255]);
  event(0,[255,88,4,s.sig,2,24,8]);
  const meta=(type,txt)=>{
    const bytes=new TextEncoder().encode(txt);
    event(0,[255,type,...(bytes.length<128?[bytes.length]:[128+(bytes.length>>7),bytes.length&127]),...bytes]);
  };
  if(s.name)meta(3,s.name);
  if(s.credit)meta(2,s.credit);
  const programs={marimba:12,bell:14,vibes:11,celesta:8,epiano:4,lute:24,harp:46,sub:38,tuba:58,organ:19,brass:61,flute:73,strings:48,choir:52};
  const drums=[36,38,42,45,39,46,37,49];
  const channel=(l,i)=>l.voice==='drum'?9:i<9?i:i+1;
  s.tracks.forEach((l,i)=>{
    const c=channel(l,i);
    if(c===9)return;
    event(0,[192+c,programs[l.voice]??80]);
    event(0,[176+c,10,Math.round((l.pan+1)*63.5)]);
  });
  for (let step=0;step<s.steps.length;step++) {
    const marker=s.markers.find(m=>m.pattern===s.order[Math.floor(step/s.clipSteps)]&&m.step===step%s.clipSteps);
    if(marker){
      const bytes=new TextEncoder().encode(marker.name);
      event(step*tick,[255,6,bytes.length,...bytes]);
    }
    for(const n of s.steps[step]){
      const l=s.tracks[n.i], c=channel(l,n.i);
      const pitch=c===9?drums[(n.pitch%8+8)%8]:Math.min(127,Math.max(0,60+n.pitch+12*l.octave));
      const vel=Math.min(127,Math.round(96*l.volume*n.velocity));if(!vel)continue;
      const start=Math.round(tick*(step+n.delay+(step%4===2?s.swing*2:0)));
      event(start,[144+c,pitch,vel]);
      event(start+Math.round(tick*n.length),[128+c,pitch,0]);
    }
  }
  events.sort((a,b)=>a[0]-b[0]);
  let at=0;
  const variable=n=>{const bytes=[n&127];while(n>>=7)bytes.unshift((n&127)|128);return bytes;};
  for(const [t,data] of events){out.push(...variable(t-at),...data);at=t;}
  out.push(...variable(Math.max(0,tick*s.steps.length-at)),255,47,0);
  const len=out.length;
  return new Uint8Array([77,84,104,100,0,0,0,6,0,0,0,1,1,224,77,84,114,107,len>>>24,(len>>>16)&255,(len>>>8)&255,len&255,...out]);
}
