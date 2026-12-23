import { legacyHidden } from '../successor/curation.js';
import { musicMap } from './MusicMap.js';
import { h } from './dom.js';
import { pickTrack } from '../audio/director.js';
import { openModal } from '../input/uiStack.js';
import { ROLES, WAVES, gainAt, scoreMidi, cleanScore, freshScore, DRUMS, pitchName, lane, remix, clamp } from '../audio/score.js';
import { importMidi,projectSongs } from '../audio/songFile.js';
import { renderWave,TRACKS, TRACK_LIST, MUSIC_VOICES, previewScore } from '../audio/musicEngine.js';

const styles = `
#music-room {position:fixed; inset:0; z-index:100000; background:#1122468a; display:grid; place-items:end center;grid-template-columns:minmax(0,1fr);grid-template-rows:minmax(0,1fr); padding:12px; font:700 13px var(--font,sans-serif); color:#202c4c; pointer-events:auto}
#music-room * {box-sizing:border-box}
#music-room .sheet {width:min(1190px,100%); min-width:0; height:min(860px,100%); display:flex; flex-direction:column; overflow:hidden; background:#f4f7ff; border:3px solid #fff; border-radius:22px; box-shadow:0 12px 50px #0a183a60}
#music-room .bar {display:flex; gap:7px; flex-wrap:wrap; align-items:center}
#music-room header {background:#21305a; color:white; padding:10px 14px}
#music-room strong {font-size:18px; margin-right:4px}
#music-room button,#music-room input,#music-room select {font:inherit; color:#263961; background:white; border:1px solid #cfd8f0; padding:6px 10px; border-radius:9px; max-width:100%; min-width:0}
#music-room button {cursor:pointer; box-shadow:0 2px 0 #0d1b4621}
#music-room button:disabled {opacity:.55;cursor:default}
#music-room button:hover:not(:disabled),#music-room :focus-visible {outline:2px solid #6b92ff; outline-offset:1px}
#music-room button.primary {background:#9af3cc;border-color:#9af3cc;color:#094f49}
#music-room button.on {background:#4358c5;color:white;border-color:#4358c5}
#music-room .body {overflow:auto; overscroll-behavior:contain; padding:13px 16px; min-height:0}
#music-room label {display:inline-flex; align-items:center;gap:5px; color:#516186;font-size:12px}
#music-room .filler {flex:1}
#music-room .order {margin-top:10px}
#music-room .order .clip {min-width:38px}
#music-room .order .clip.live {outline:3px solid #ffb626}
#music-room .lanes {margin:12px 0; padding:10px; background:#e5eafb; border-radius:14px}
#music-room .lanes button {border-left:6px solid var(--paint)}
#music-room .scroll {overflow:auto; overscroll-behavior:contain; margin:10px 0; padding:4px; border-radius:14px; background:#d9e2f6}
#music-room .roll {display:grid; gap:3px;touch-action:none;user-select:none;grid-template-columns:72px repeat(var(--n),minmax(0,1fr));min-width:var(--w)}
#music-room .roll button {padding:0;min-height:var(--height);border:0;box-shadow:none;border-radius:6px;font-size:11px;background:#f7faff}
#music-room .roll button.beat {background:#eaf0ff;box-shadow:inset 2px 0 0 #bacbef}
#music-room .roll button.mid {box-shadow:inset 3px 0 0 #768ad3}
#music-room .roll button.tail {background:color-mix(in srgb,var(--paint) 45%,white)}
#music-room .roll button.dot {background:var(--paint);color:white;box-shadow:inset 0 -3px 0 #1b1b6833; font-size:15px}
#music-room .roll button.live {outline:2px solid #ffb626;outline-offset:-1px}
#music-room .roll button.cursor {box-shadow:inset 0 0 0 2px #132045}
#music-room .roll button.key {background:#243963;color:white;position:sticky;left:0;z-index:1}
#music-room .roll button.black {background:#101936}
#music-room .ruler {text-align:center;font-size:11px;line-height:19px;color:#43578b}
#music-room .ruler.live {background:#ffc557;border-radius:6px}
#music-room .mix {border-top:1px solid #d0d9ed; margin-top:11px; padding-top:10px}
#music-room .studio{padding:10px;background:#e5eafb;border-radius:13px;margin:7px 0}
#music-room .studio .bar+.bar{margin-top:6px}
#music-room .curve{display:flex;align-items:end;gap:2px;padding:8px 0;overflow:auto}
#music-room .curve button{padding:0;flex:1;min-width:19px;font-size:10px}
#music-room .mix {margin-bottom:8px}
#music-room .hint {color:#485a80;font-size:12px;line-height:1.5;margin:9px 0 0}
#music-room .studio{overflow-wrap:anywhere}
#music-room .studio .readout{max-height:175px;overflow:auto;display:flex;flex-direction:column;gap:6px;padding:4px}
#music-room .studio .readout button{text-align:left;white-space:normal;overflow-wrap:anywhere;flex-shrink:0}
#music-room .sheet>header{flex:none}
#music-room .clip{flex-shrink:0}
#music-room .bar button{white-space:normal;overflow-wrap:anywhere}
#music-room .bar label{max-width:100%}
#music-room .bar select{max-width:min(100%,360px)}
#music-room .studio input[type=text]{width:min(320px,90%)}
#music-room .pending{margin-top:8px;border:1px solid #adbae6;padding:8px;background:#fff;border-radius:10px}
#music-room .info{min-height:36px}
#music-room input:disabled{opacity:.55}
#music-room output {font-variant-numeric:tabular-nums}
@media (max-height:660px){#music-room {padding:4px} #music-room .body{padding:8px} #music-room .lanes{margin:6px 0;padding:5px} #music-room .roll button{min-height:21px}}
`;
const paint=['#5261d7','#bd4877','#0c897c','#cd6613','#894bcc','#146ebf'];
const names={marimba:'Toy marimba',vibes:'Humming lantern',sub:'Velvet bass',drum:'Tin drums'};
const label=v=>names[v]||v.replaceAll('_',' ').replace(/^./,c=>c.toUpperCase());
const btn=(name,click,cls='',disabled=false)=>h('button',{type:'button',class:cls,onclick:click,disabled},name);
const select=(choices,val,change,title='')=>h('select',{'aria-label':title,onchange:e=>change(e.target.value)},
  choices.map(([id,name])=>h('option',{value:id,selected:String(id)===String(val)},name)));
const tag=(name,ctl)=>h('label',{},name,ctl);
const num=(name,val,min,max,step,fn,disabled=false)=>tag(name,h('input',{type:'number',disabled,value:val,min,max,step,style:{width:'73px'},onchange:e=>fn(clamp(e.target.value,min,max,val))}));
const builtins=TRACK_LIST.map(t=>[t.id,t.label]);
export function musicSection(ed,level,dom,row,sec) {
  const songs=level.ext?.songs || {}, st=level.settings || {};
  const saved=Object.entries(songs).map(([k,s])=>['song:'+k,String(s?.name||k)+' · '+k]);
  const cur=st.musicTrack||'';
  const choose=id=>{
    const score=songs[id.slice(5)];
    const patch={musicTrack:id,music:true};
    if(score?.version===2)Object.assign(patch,{bpm:score.bpm,timeSig:score.sig===3?3:4,swing:score.swing});
    else if(cur.startsWith('song:')) Object.assign(patch,{bpm:undefined,timeSig:undefined,swing:undefined});
    ed.setSettings(patch,'Change soundtrack');
  };
  return sec('Music Room',
    row('Theme',select([['','Automatic'],...saved,...builtins.filter(([id])=>id===cur||!legacyHidden()||!TRACK_LIST.find(t=>t.id===id)?.franchise)],cur,choose,'Level theme')),
    saved.length?row('Pet battles',select([['','Battle theme'],...saved,...builtins],st.petTheme||'',v=>ed.setSettings({petTheme:v},'Pet battle theme'),'Pet battle theme')):null,
    saved.length?row('Bosses',select([['','Boss theme'],...saved,...builtins],st.bossTheme||'',v=>ed.setSettings({bossTheme:v},'Boss theme'),'Boss theme')):null,
    saved.length?h('details',{},h('summary',{},'Event music • first bar'),
      [['petMotif','Pet joins'],['cardMotif','Card victory'],['finishMotif','Kart finish'],['dawnMotif','Dawn']].map(([k,title])=>
        row(title,select([['','No motif'],...saved.filter(([id])=>songs[id.slice(5)]?.version===2)],st[k]||'',v=>ed.setSettings({[k]:v},title+' motif'),title)))):null,
    h('div',{class:'tb-music-entry'},btn('♫  Open Music Room',()=>openMusicRoom(ed),'tb-act primary'),
    h('p',{},'Paint a tune or remix a theme. Add a Trigger Zone for crossfades.')),
    saved.map(([k,name])=>row(k,btn('Edit '+name,()=>openMusicRoom(ed,k.slice(5)),'tb-act'))));
}
export function openMusicRoom(ed,key) {
  if(document.getElementById('music-room'))return;
  const level=ed.store.getLevel(), old=level.ext?.songs || {}, st=level.settings;
  const oldTheme=old[String(st.musicTrack||'').replace(/^song:/,'')]||TRACKS[pickTrack(level).id];
  const levelBpm=st.bpm||oldTheme?.bpm||120, levelSig=st.timeSig||oldTheme?.sig||4;
  let id=key||String(st.musicTrack||'').replace(/^song:/,'');
  if(old[id]?.version!==2){let i=1;while(old['tune'+i])i++;id='tune'+i;}
  let song=old[id]?cleanScore(old[id]):freshScore(), track=0, clip=0, oct=0, detail=false, selected=null, velocity=1, delay=0;
  let tab='',point=0,simulate=false,adopt=true;
  const testInputs={};
  let lead=false;
  const size=()=>song.sig*8;
  function meter(v){
    if(+v===3&&[song.markers,...song.tracks.flatMap(l=>[l.notes,l.gainMap])].some(list=>list.some(n=>n.step>=24))){
      draw();status.textContent='Move notes, markers and automation in steps 25–32 before shortening to 3/4.';status.scrollIntoView({block:'nearest'});return;
    }
    change(()=>{song.sig=+v;point=Math.min(size()-1,point)});
  }
  let pending=null, fileMessage='',printing=false,cut='song',tail=true;
  const board=window.__tbGameBoard;
  const shelf=board?.editingLevel?.()?projectSongs(board.currentGame()):[];
  const draftKey='tb:scoreDraft:'+JSON.stringify([board?.currentGame?.()?.id||'',board?.editingLevel?.()||level.name,id]);
  let draftTimer,recovered;
  try{recovered=JSON.parse(sessionStorage.getItem(draftKey));}catch{}
  function queueDraft(){
    clearTimeout(draftTimer);
    draftTimer=setTimeout(()=>{
      if(!root.isConnected)return;
      try{sessionStorage.setItem(draftKey,JSON.stringify({id,song:cleanScore(song)}));}catch{}
    },450);
  }
  function clearDraft(){clearTimeout(draftTimer);recovered=null;try{sessionStorage.removeItem(draftKey)}catch{}}

  let run=null, sound=null, pulse=-1, undo=[], redo=[], drag=null, cells=[], armed=false;
  const root=h('div',{id:'music-room',role:'dialog','aria-modal':'true','aria-label':'Music Room'});
  const body=h('div',{class:'body'}), header=h('header',{class:'bar'});
  const playButton=btn('▶ Play',()=>run||mapStop||sound&&playButton.textContent.includes('Stop')?stop():play(),'primary');
  const count=h('output',{},'Bar 1 · 1');
  const undoButton=btn('Undo',()=>restore(undo,redo));
  const redoButton=btn('Redo',()=>restore(redo,undo));
  const current=()=>song.tracks[track], pattern=()=>song.order[clip];
  const status=h('span',{role:'status'});
  let mapStop=null;
  function stop(){
    mapStop?.();mapStop=null;run?.();sound?.();run=sound=null;playButton.textContent='▶ Play';
    pulse=-1; armed=false; count.textContent='Bar 1 · 1';
    for(const c of root.querySelectorAll('.live')) c.classList.remove('live');
    root.querySelector('.record')?.classList.remove('on');
  }
  function play(countIn=false){
    stop();
    run=previewScore(song,step=>{
      pulse=step;
      const active=Math.floor(step/size());
      count.textContent='Bar '+(1+Math.floor(step/(song.sig*4)))+' · '+(1+Math.floor(step/4)%song.sig);
      for(const c of root.querySelectorAll('.live'))c.classList.remove('live');
      root.querySelector('[data-clip="'+active+'"]')?.classList.add('live');
      if(pattern()===song.order[active])for(const c of cells)if(c.step<=step%size()&&step%size()<c.step+c.span)c.el.classList.add('live');
    },null,simulate?testInputs:null,countIn);
    if(countIn)count.textContent="Counting in…";
    playButton.textContent='■ Stop';
  }
  function audition(i,pitch){
    sound?.();sound=previewScore(song,null,{i,pitch,velocity,length:3});
  }
  function snapshot(){return {song:structuredClone(song),track,clip,id,oct};}
  function remember(){queueDraft();undo.push(snapshot());if(undo.length>64)undo.shift();redo=[];undoButton.disabled=false;redoButton.disabled=true;}
  function restore(from,to){
    if(!from.length)return;
    stop();to.push(snapshot());({song,track,clip,id,oct}=from.pop());queueDraft();selected=null;draw();
  }
  function change(fn){remember();fn();selected=null;if(run)play();draw();}
  function close(){
    clearDraft();stop(); modal.close();root.remove();
    window.removeEventListener('blur',stop);
    window.removeEventListener('pointerup',release,true);
    window.removeEventListener('pointercancel',release,true);
  }
  function save(use){
    const before=level.ext?.songs, after={...old,[id]:cleanScore(song)};
    const patch=use?{music:true,musicTrack:'song:'+id}:{};
    if(use || st.musicTrack==='song:'+id) {
      if(adopt)Object.assign(patch,{bpm:song.bpm,timeSig:song.sig,swing:song.swing});
      else Object.assign(patch,{bpm:levelBpm,timeSig:levelSig});
    }
    const prev=Object.fromEntries(Object.keys(patch).map(k=>[k,st[k]]));
    ed.history.push({label:'Music • '+song.name,do:s=>{s.setExt({songs:after});s.setSettings(patch);},
      undo:s=>{s.setExt({songs:before});s.setSettings(prev);}});
    close();
    ed.ui?.toast?.('Saved song:'+id+' · '+song.name,'good');
  }
  function newSong(){
    let i=1;while(old['tune'+i])i++;remember();id='tune'+i;stop();song=freshScore('My tune '+i);track=clip=0;selected=null;draw();
  }
  function place(i,pitch,step,length){
    point=step;const note={pattern:pattern(),pitch,step,length,velocity,delay};
    song.tracks[i].notes.push(note);return note;
  }
  function release(){
    if(!drag)return;
    queueDraft();drag=null;run?.editNotes?.(song);draw();
  }
  function paintCell(c,erase=false){
    const l=song.tracks[c.i];
    const found=l.notes.find(n=>n.pattern===pattern()&&n.pitch===c.pitch&&n.step>=c.step&&n.step<c.step+c.span);
    remember();
    if(erase||found){if(found)l.notes.splice(l.notes.indexOf(found),1);selected=null;drag={erase:true};}
    else {
      const note=place(c.i,c.pitch,c.step,c.span);
      selected=note;drag={note,i:c.i};audition(c.i,c.pitch);
    }
    refresh();
  }
  function refresh(){
    const byLane=song.tracks.map(l=>l.notes.filter(n=>n.pattern===pattern()));
    for(const c of cells){
      if(c.i==null)continue;
      const notes=byLane[c.i].filter(n=>n.pitch===c.pitch);
      const note=notes.find(n=>n.step>=c.step&&n.step<c.step+c.span);
      c.el.classList.toggle('dot',!!note);
      c.el.classList.toggle('tail',!note&&notes.some(n=>n.step<c.step&&n.step+n.length>c.step));
      c.el.classList.toggle('cursor',!!note&&note===selected);
      c.el.textContent=note?(note.delay||note.step!==c.step?'◒':'●'):'';
      c.el.setAttribute('aria-pressed',String(!!note));
    }
    const notes=byLane[track], visible=new Set(cells.filter(c=>c.i===track).map(c=>c.pitch));
    const hidden=notes.filter(n=>!visible.has(n.pitch));
    status.textContent=notes.length+(notes.length===1?' note':' notes')+' on this lane';
    if(hidden.length && current().voice!=='drum'){
      status.append(' · ',btn('Find hidden notes ('+hidden.length+')',()=>{
        const n=hidden[0];oct=Math.min(3,Math.floor(n.pitch/12));detail=true;selected=n;draw();
      }));
    }
  }
  const bar=(...parts)=>h('div',{class:'bar'},parts);
  const letter=i=>String.fromCharCode(65+i);
  function addClip(mode){
    const used=new Set(song.order);
    let k=0;while(used.has(k))k++;
    if(mode!=='link'&&k>=26){status.textContent='All 26 patterns are in use. Link an existing letter.';return;}
    change(()=>{
      if(mode!=='link'){
        const copy=items=>{
          const keep=items.filter(x=>x.pattern!==k);
          if(mode==='copy'||mode==='unlink') keep.push(...items.filter(x=>x.pattern===pattern()).map(x=>({...x,pattern:k})));
          return keep;
        };
        for(const l of song.tracks){l.notes=copy(l.notes);l.gainMap=copy(l.gainMap);}
        song.markers=copy(song.markers);
      }
      if(mode==='unlink'){song.order[clip]=k;return;}
      song.order.splice(clip+1,0,mode==='link'?pattern():k);clip++;
    });
  }
  function download(data,ext,type,title=song.name) {
    const url=URL.createObjectURL(new Blob([data],{type}));
    const a=h('a',{href:url,download:(title.replace(/[^a-z0-9_-]+/gi,'-')||'Tune')+ext});
    a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);
  }
  async function loadMidi(file){
    if(!file)return;
    stop();pending=null;
    try{
      if(file.size>8000000)throw Error('MIDI exceeds 8 MB');
      pending=importMidi(await file.arrayBuffer(),file.name.replace(/\.midi?$/i,''));
      fileMessage='';
    }catch(e){fileMessage='Cannot import. '+e.message;}
    if(root.isConnected){draw();body.querySelector('.pending')?.scrollIntoView({block:'nearest'});}
  }
  function takeScore(score,copy=false){
    change(()=>{
      if(copy){let n=1;while(old['tune'+n])n++;id='tune'+n}
      song=cleanScore(score);clip=track=point=0;detail=true;
      oct=clamp(Math.floor((song.tracks[0]?.notes[0]?.pitch||0)/12),-3,3,0);
      pending=null;fileMessage='Loaded '+song.name+' · Undo restores the previous draft.';
    });
  }
  async function printWave(){
    if(printing)return;
    stop();printing=true;fileMessage='Rendering stereo audio on this device…';draw();
    const title=song.name+(cut==='clip'?'-'+letter(pattern()):'');
    try{
      const bytes=await renderWave(song,{clip:cut==='clip'?clip:null,inputs:simulate?{...testInputs}:null,tail});
      if(root.isConnected)download(bytes,'.wav','audio/wav',title);
      fileMessage='Rendered '+((bytes.length-44)/176400).toFixed(2)+' seconds of stereo WAV.';
    }catch(e){fileMessage='Could not render. '+e.message}
    finally{printing=false;if(root.isConnected)draw()}
  }
  async function loadTune(file) {
    if(!file)return;
    try {
      if(file.size>8000000)throw Error('Song exceeds 8 MB');
      const data=JSON.parse(await file.text());
      if(data.version!==2||!Array.isArray(data.order)||!data.order.length||!Array.isArray(data.tracks)||!data.tracks.length)throw Error('Choose a Toybox song file');
      if(data.tracks.length>12||data.order.length>32||data.tracks.some(l=>!Array.isArray(l?.notes)||l.notes.length>4096))throw Error('Song exceeds lane, clip or note limits');
      const imported=cleanScore(data);
      if(imported.tracks.some((l,i)=>l.notes.length!==data.tracks[i].notes.length))throw Error('Invalid notes in file');
      if(root.isConnected)takeScore(imported);
    }catch(e){fileMessage='Could not open song. '+e.message;draw();}
  }
  function panel() {
    const l=current(),p=pattern();
    const row=bar(), sub=h('div',{class:'studio'});
    for(const [id,label] of [['cue','Markers & signals'],['gain','Automation'],['voice','Synth'],['test','Layer test'],['map','Zone map'],['tools','Edit notes'],['events','Note list'],['shelf','Song shelf'],['file','Share']]){
      row.append(btn(label,()=>{tab=tab===id?'':id;draw();if(tab)body.querySelector('.studio').scrollIntoView({block:'nearest'});},tab===id?'on':''));
    }
    const tip=text=>sub.append(h('p',{class:'hint'},text));
    point=Math.min(point,size()-1);
    const which=num('Step',point+1,1,size(),1,v=>{point=Math.round(v)-1;draw();});
    if(tab==='cue'){
      const markers=song.markers.filter(m=>m.pattern===p).sort((a,b)=>a.step-b.step);
      const m=markers.find(m=>m.step===point);
      const name=h('input',{type:'text',value:m?.name||'Chime',maxlength:32,'aria-label':'Marker name',style:{width:'130px'}});
      const channel=select([['','No signal'],...Array.from('ABCDEFGH',c=>[c,'Pulse '+c])],m?.channel||'',()=>{},'Output signal');
      const remove=()=>{song.markers=song.markers.filter(x=>x!==m);};
      sub.append(bar(which,name,channel,btn(m?'Update':'Add marker',()=>change(()=>{
        remove();song.markers.push({pattern:p,step:point,name:name.value.trim()||'Chime',channel:channel.value});
      }),'primary'),btn('Remove',()=>change(remove),'',!m)),bar(markers.map(x=>btn((x.step+1)+' · '+x.name+(x.channel?' → '+x.channel:''),()=>{point=x.step;draw();},x===m?'on':''))));
      tip('Each bar has '+(song.sig*4)+' steps. In the level theme, markers fire the Music rule trigger and optional signal every loop, even on mute. Preview never sends signals.');
    }
    if(tab==='gain'){
      const points=l.gainMap.filter(m=>m.pattern===p);
      const m=points.find(m=>m.step===point);
      const value=h('input',{type:'number',min:0,max:150,value:Math.round(gainAt(points,point)*100),style:{width:'78px'}});
      const remove=()=>l.gainMap=l.gainMap.filter(x=>x!==m);
      sub.append(bar(which,tag('Level %',value),btn('Set point',()=>change(()=>{remove();l.gainMap.push({pattern:p,step:point,value:clamp(+value.value/100,0,1.5,1)});l.gainMap.sort((a,b)=>a.step-b.step);}), 'primary'),
        btn('Remove',()=>change(remove),'',!m)),h('div',{class:'curve'},Array.from({length:size()},(_,step)=>{
          const gain=gainAt(points,step);
          const b=btn(String(step+1),()=>{point=step;draw();},point===step?'on':'');
          b.style.height=(20+gain*30)+'px';b.title=Math.round(gain*100)+'%';return b;
        })));
      tip('Draw a crescendo or fade on this lane. Volume is interpolated at each note onset. Linked copies share the same curve.');
    }
    if(tab==='voice'){
      const update=fn=>{change(()=>{l.voice='custom';fn();});audition(track,0);};
      sub.append(bar(tag('Wave',select(WAVES.map(v=>[v,label(v)]),l.shape,v=>update(()=>l.shape=v),'Waveform')),
        num('Attack ms',Math.round(l.attack*1000),2,800,5,v=>update(()=>l.attack=v/1000)),
        num('Tail ms',Math.round(l.release*1000),10,2000,10,v=>update(()=>l.release=v/1000)),
        num('Vibrato',l.vibrato,0,3,.1,v=>update(()=>l.vibrato=v)),
        num('Cents',l.detune,-100,100,1,v=>update(()=>l.detune=v)),btn('Use synth',()=>update(()=>{}),'primary')));
      tip('Adjusting a control makes this lane a custom synthesizer. The patch travels with the tune. Select a built-in voice to switch back.');
    }
    if(tab==='map'){
      sub.append(musicMap(ed,level,id,song,end=>{stop();mapStop=end;playButton.textContent='■ Stop'}));
    }
    if(tab==='test'){
      sub.append(bar(btn(simulate?'Hear all layers':'Simulate gameplay',()=>{simulate=!simulate;play();draw();},simulate?'on':''),
        ROLES.slice(1).filter(([r])=>song.tracks.some(l=>l.role===r)).map(([r,label])=>tag(label,h('input',{type:'range',min:0,max:100,value:(testInputs[r]||0)*100,oninput:e=>{testInputs[r]=+e.target.value/100;if(!simulate||!run){simulate=true;play();}}})))));
      tip('Choose Play with on an instrument to add a slider. Try the mix without moving the player or changing a save.');
    }
    if(tab==='tools'){
      const update=fn=>change(()=>l.notes=l.notes.map(n=>n.pattern===p?fn(n):n));
      const shift=d=>update(n=>({...n,pitch:clamp(n.pitch+d,-36,48,0)}));
      sub.append(bar(btn('Pitch −1',()=>shift(-1),'',l.voice==='drum'),btn('Pitch +1',()=>shift(1),'',l.voice==='drum'),
        btn('Reverse',()=>update(n=>({...n,step:Math.max(0,size()-n.step-Math.ceil(n.length))}))),
        btn('Snap eighths',()=>update(n=>({...n,delay:0,step:Math.min(size()-2,2*Math.round((n.step+n.delay)/2))}))),
        btn('Nudge left',()=>update(n=>({...n,step:(n.step+size()-1)%size()}))),btn('Nudge right',()=>update(n=>({...n,step:(n.step+1)%size()}))),
        btn('Remove lane',()=>change(()=>{song.tracks.splice(track,1);track=Math.max(0,track-1);}),'',song.tracks.length<2)));
      tip('Edits affect this lane in the current pattern. Removing a lane removes it from all patterns. Undo restores your last edit.');
    }
    if(tab==='events'){
      const notes=l.notes.filter(n=>n.pattern===p).sort((a,b)=>a.step-b.step||a.pitch-b.pitch);
      sub.append(h('div',{class:'readout'},notes.map(n=>btn(
        (l.voice==='drum'?DRUMS[(n.pitch%8+8)%8]:pitchName(n.pitch))+' · Step '+(n.step+1)+' · '+(+n.length.toFixed(2))+' long · '+Math.round(100*n.velocity)+'% level · '+Math.round(100*n.delay)+'% late',
        ()=>{selected=n;detail=true;oct=clamp(Math.floor(n.pitch/12),-3,3,0);audition(track,n.pitch);draw()},selected===n?'on':''))));
      if(selected&&notes.includes(selected))sub.append(bar(btn('Delete selected note',()=>change(()=>l.notes=l.notes.filter(n=>n!==selected)))));
      tip(notes.length?'Choose a note to hear it and edit its velocity, delay and length above.':'This instrument has no notes in the selected pattern.');
    }
    if(tab==='shelf'){
      const entries=[...Object.entries(old).filter(([,s])=>s?.version===2).map(([k,score])=>({label:'Here · '+score.name+' · '+k,score})),...shelf];
      sub.append(h('div',{class:'readout'},entries.map(({label,score})=>bar(
        btn('Listen',()=>{stop();sound=previewScore(score);playButton.textContent='■ Stop'}),btn('Copy · '+label,()=>{stop();takeScore(score,true)})))));
      tip(entries.length?'Copy makes an independent draft. Save it to make it available in this level, even when shared separately.':'Save a tune here or in another level on the same Game Board to see it here.');
    }
    if(tab==='file'){
      const input=h('input',{type:'file',accept:'.json',onchange:e=>loadTune(e.target.files?.[0]),style:{display:'none'}});
      sub.append(bar(btn('Export Toybox song',()=>download(JSON.stringify(cleanScore(song)),'.toybox-song.json','application/json'),'primary'),
        input,btn('Import Toybox song',()=>input.click()),btn('Export MIDI',()=>download(scoreMidi(song),'.mid','audio/midi'))));
      const midi=h('input',{type:'file',accept:'.mid,.midi,audio/midi',onchange:e=>loadMidi(e.target.files?.[0]),style:{display:'none'}});
      sub.append(bar(midi,btn('Import MIDI',()=>midi.click()),tag('Credit',h('input',{type:'text',maxlength:120,value:song.credit||'',placeholder:'Composer or source',onchange:e=>{remember();song.credit=e.target.value}}))));
      if(pending){
        const q=pending.score;
        sub.append(h('div',{class:'pending'},h('b',{},q.name+' · '+q.bpm+' BPM · '+q.tracks.length+' lanes · '+q.order.length+' clips · '+pending.noteCount+' notes'),
          h('p',{class:'hint'},q.tracks.map(l=>label(l.voice)).join(' • ')),
          pending.warnings.map(w=>h('p',{class:'hint'},w)),
          bar(btn('Listen',()=>{stop();sound=previewScore(q);playButton.textContent='■ Stop'}),btn('Import as copy',()=>{stop();takeScore(q,true)},'primary'),btn('Replace draft',()=>{stop();takeScore(q)}),btn('Dismiss',()=>{stop();pending=null;draw()}))));
      }
      sub.append(bar(tag('Audio',select([['song','Entire arrangement'],['clip','Current clip']],cut,v=>cut=v,'WAV selection')),
        tag('3 s release tail',h('input',{type:'checkbox',checked:tail,onchange:e=>tail=e.target.checked})),
        btn(printing?'Rendering…':'Export WAV',printWave,'primary',printing)));
      if(fileMessage)sub.append(h('p',{role:'status',class:'hint'},fileMessage));
      tip('WAV uses 44.1 kHz stereo and '+(simulate?'the simulated layer mix.':'all enabled layers.')+' Turn off the release tail to export the exact loop length.');
      tip('Use a Toybox song file to keep all game controls. Import replaces the current draft and supports Undo. MIDI approximates instruments and combines all enabled layers.');
    }
    return tab?[row,sub]:[row];
  }
  function draw(){
    if(mapStop)stop();
    const ownedFocus=root.contains(document.activeElement);
    const laneNow=current(), drums=laneNow.voice==='drum';
    const scroll=body.scrollTop, left=body.querySelector('.scroll')?.scrollLeft||0;
    const pitches=drums?[]:(detail?Array.from({length:13},(_,i)=>12-i):[9,7,4,2,0]).map(n=>n+oct*12);
    const span=detail?1:2, cols=size()/span;
    const drum=drums?track:song.tracks.findIndex(t=>t.voice==='drum');
    const color=paint[track%paint.length];
    const rows=pitches.map(p=>[track,p,pitchName(p)]);
    if(drum>=0)for(let i=(drums?8:3)-1;i>=0;i--)rows.push([drum,i,DRUMS[i]]);
    undoButton.disabled=!undo.length;redoButton.disabled=!redo.length;
    header.replaceChildren(h('strong',{},'♫  Music Room'),playButton,count,undoButton,redoButton,h('div',{class:'filler'}),
      btn('Cancel',close),btn('Save only',()=>save(false)),btn('Use in level',()=>save(true),'primary'));
    const settings=bar(h('input',{'aria-label':'Song name',value:song.name,maxlength:44,style:{width:'145px'},onchange:e=>{remember();song.name=e.target.value.trim()||'My tune';}}),
      h('code',{},'song:'+id),num('BPM',song.bpm,60,200,1,v=>change(()=>song.bpm=Math.round(v))),
      select([['4','4/4'],['3','3/4']],song.sig,meter,'Time signature'),
      num('Swing %',Math.round(song.swing*100),0,33,1,v=>change(()=>song.swing=v/100)),
      select([['','Remix a theme…'],...builtins],'',v=>{if(v)change(()=>{song=remix(TRACKS[v]);track=clip=0;oct=0;detail=true;});},'Remix built-in music'),
      old[id]?btn('New tune',newSong):null,btn(detail?'Simple stamps':'Piano roll',()=>{detail=!detail;draw();},detail?'on':''));
    const order=bar('Arrangement',song.order.map((p,i)=>{
      const b=btn(letter(p),()=>{clip=i;selected=null;draw();},'clip'+(clip===i?' on':''));b.dataset.clip=i;return b;}),
      btn('+ Blank',()=>addClip('blank'),'',song.order.length>=32),btn('Link',()=>addClip('link'),'',song.order.length>=32),
      song.order.filter(x=>x===pattern()).length>1?btn('Unlink ×'+song.order.filter(x=>x===pattern()).length,()=>addClip('unlink')):null,
      btn('Duplicate',()=>addClip('copy'),'',song.order.length>=32),
      btn('Remove',()=>change(()=>{song.order.splice(clip,1);clip=Math.max(0,clip-1);}),'',song.order.length===1));
    order.classList.add('order');
    const lanes=bar(song.tracks.map((l,i)=>{
      const b=btn((l.mute?'× ':l.solo?'★ ':'')+label(l.voice),()=>{track=i;selected=null;audition(i,0);draw();},i===track?'on':'');
      b.style.setProperty('--paint',paint[i%paint.length]);return b;
    }),btn('+ Lane',()=>change(()=>{track=song.tracks.push(lane('bell'))-1;}),'',song.tracks.length>=12));
    lanes.classList.add('lanes');
    const tools=bar(tag('Voice',select([...MUSIC_VOICES,'drum','custom'].map(v=>[v,label(v)]),laneNow.voice,v=>{change(()=>laneNow.voice=v);audition(track,0);},'Instrument')),
      btn('Mute',()=>change(()=>laneNow.mute=!laneNow.mute),laneNow.mute?'on':''),
      btn('Solo',()=>change(()=>laneNow.solo=!laneNow.solo),laneNow.solo?'on':''),
      num('Level %',Math.round(laneNow.volume*100),0,150,5,v=>change(()=>laneNow.volume=v/100)),
      drums?null:num('Octave',laneNow.octave,-2,2,1,v=>change(()=>laneNow.octave=Math.round(v))),
      btn('Answer',()=>change(()=>{
        const first=laneNow.notes.filter(n=>n.pattern===pattern()&&n.step<song.sig*4);
        if(!first.length)return;
        laneNow.notes=laneNow.notes.filter(n=>n.pattern!==pattern()||n.step<song.sig*4);
        laneNow.notes.push(...first.map((n,i)=>({...n,step:n.step+song.sig*4,pitch:drums?n.pitch:first[first.length-i-1].pitch})));
      })),btn('Clear lane',()=>change(()=>laneNow.notes=laneNow.notes.filter(n=>n.pattern!==pattern()))));
    const grid=h('div',{class:'roll',style:{'--n':cols,'--w':(detail?850:580)+'px','--height':(detail?23:32)+'px'},oncontextmenu:e=>e.preventDefault()});
    cells=[];
    grid.append(h('span',{class:'ruler'},'PATTERN '+letter(pattern())));
    for(let j=0;j<cols;j++){
      const el=h('span',{class:'ruler'},(j*span)%4===0?1+Math.floor((j*span)%(song.sig*4)/4):'·');
      const mark=song.markers.find(m=>m.pattern===pattern()&&m.step>=j*span&&m.step<(j+1)*span);
      if(mark){el.textContent='◆';el.title=mark.name;el.style.color='#ad2e6b';}
      el.style.cursor='pointer';el.onclick=()=>{point=mark?.step??j*span;tab='cue';draw();body.querySelector('.studio').scrollIntoView({block:'nearest'});};
      cells.push({step:j*span,span,el});grid.append(el);
    }
    const matrix=[];
    rows.forEach(([i,pitch,name],y)=>{
      const key=btn(name,()=>{
        audition(i,pitch);
        if(armed&&pulse>=0){
          const step=Math.floor((pulse%size())/span)*span;
          remember();const n=place(i,pitch,step,span);n.pattern=song.order[Math.floor(pulse/size())];run?.editNotes?.(song);refresh();
        }
      },'key'+(name.includes('♯')?' black':''));
      grid.append(key);matrix[y]=[];
      for(let x=0;x<cols;x++){
        const step=x*span;
        const el=h('button',{type:'button',class:step===song.sig*4?'mid':step%4===0?'beat':'',style:{'--paint':paint[i%paint.length]},
          'aria-label':name+' bar '+(step<song.sig*4?1:2)+' beat '+(1+(step%(song.sig*4))/4),tabindex:x===0&&y===0?0:-1});
        const c={el,i,pitch,step,span};matrix[y][x]=c;cells.push(c);grid.append(el);
        el.onpointerdown=e=>{
          if(e.button>2)return;
          e.preventDefault();el.focus({preventScroll:true});
          if(e.shiftKey){selected=song.tracks[i].notes.find(n=>n.pattern===pattern()&&n.pitch===pitch&&n.step===step);draw();return;}
          paintCell(c,e.button===2);
        };
        el.onpointerenter=e=>{
          if(!drag||!e.buttons)return;
          if(drag.erase){
            const l=song.tracks[i];
            l.notes=l.notes.filter(n=>!(n.pattern===pattern()&&n.pitch===pitch&&n.step===step));
          }else if(i===drag.i&&pitch===drag.note.pitch)drag.note.length=Math.max(span,step+span-drag.note.step);
          else if(!song.tracks[i].notes.some(n=>n.pattern===pattern()&&n.pitch===pitch&&n.step===step)){
            selected=drag.note=place(i,pitch,step,span);drag.i=i;audition(i,pitch);
          }
          refresh();
        };
        el.onkeydown=e=>{
          const delta={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]}[e.key];
          if(delta){e.preventDefault();matrix[y+delta[1]]?.[x+delta[0]]?.el.focus();return;}
          if(e.key===' '){e.preventDefault();audition(i,pitch);}
          if(['Delete','Backspace','Enter'].includes(e.key)){e.preventDefault();paintCell(c,e.key!=='Enter');release();body.querySelectorAll('.roll .key')[y]?.parentNode?.children[(cols+1)*(y+1)+x+1]?.focus();}
        };
      }
    });
    const wrap=h('div',{class:'scroll'},grid);
    const adjust=(field,val)=>{if(selected){remember();selected[field]=val;run?.editNotes?.(song);refresh();}};
    const mix=bar(num('Velocity %',Math.round(100*(selected?.velocity??velocity)),5,150,5,v=>{velocity=v/100;adjust('velocity',velocity);}),
      num('Delay %',Math.round(100*(selected?.delay??delay)),0,95,5,v=>{delay=v/100;adjust('delay',delay);}),
      num('Length',selected?.length??(detail?1:2),.25,32,.25,v=>adjust('length',v),!selected),
      num('Pan',Math.round(laneNow.pan*100),-100,100,5,v=>change(()=>laneNow.pan=v/100)),
      num('Filter Hz',laneNow.filter,200,18000,100,v=>change(()=>laneNow.filter=v)),
      num('Echo %',Math.round(laneNow.echo*100),0,100,5,v=>change(()=>laneNow.echo=v/100)),
      num('Room %',Math.round(laneNow.room*100),0,100,5,v=>change(()=>laneNow.room=v/100)),
      tag('Play with',select(ROLES,laneNow.role,v=>change(()=>laneNow.role=v),'Adaptive layer')),
      tag('Count in',h('input',{type:'checkbox',checked:lead,onchange:e=>lead=e.target.checked})),
      btn('Tap record',()=>{if(armed){stop();draw();return;}play(lead);armed=true;root.querySelector('.record').classList.add('on');},'record'+(armed?' on':'')));
    mix.classList.add('mix');
    const info=bar(status,h('div',{class:'filler'}),drums?null:btn('Octave ↓',()=>{oct--;draw();},'',oct<=-3),drums?null:btn('Octave ↑',()=>{oct++;draw();},'',oct>=3));
    info.classList.add('info');
    const resume=recovered?.song?bar('Interrupted draft · '+recovered.song.name,btn('Recover',()=>{const d=recovered;clearDraft();takeScore(d.song,true)}),btn('Dismiss',()=>{clearDraft();draw()})):null;
    body.replaceChildren(...(resume?[resume]:[]),settings,order,lanes,tools,wrap,info,mix,
      ...panel(),
      tag('Tempo when used',select([['song','Adopt song tempo • retimes beat blocks'],['level','Fit to current level • '+levelBpm+' BPM']],adopt?'song':'level',v=>{adopt=v==='song';},'Tempo when used')),
      h('p',{class:'hint'},'Click to stamp or erase. Drag right to sustain. Shift-click a note to edit. Arrow keys move, Space listens, Enter stamps, P plays. Answer mirrors bar one into bar two. Linked letters share edits. Tap record uses the left keys. Preview plays all enabled layers.'));
    refresh();body.scrollTop=scroll;wrap.scrollLeft=left;
    if (ownedFocus || document.activeElement===document.body) playButton.focus({preventScroll:true});
  }
  root.append(h('style',{},styles),h('div',{class:'sheet'},header,body));document.body.append(root);
  const modal=openModal('music-room',{pointer:true,el:root,back:close,close});
  root.onkeydown=e=>{
    e.stopPropagation();
    if(e.target.matches('input,select'))return;
    if(e.code==='KeyP'){e.preventDefault();playButton.click();}
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();if(e.shiftKey)redoButton.click();else undoButton.click();}
    if(e.key==='Tab'){
      const items=[...root.querySelectorAll('button:not(:disabled),input,select')].filter(el=>el.tabIndex>=0&&el.getClientRects().length);
      if((e.shiftKey&&e.target===items[0])||(!e.shiftKey&&e.target===items.at(-1))){e.preventDefault();items[e.shiftKey?items.length-1:0].focus();}
    }
  };
  root.onkeyup=e=>e.stopPropagation();
  window.addEventListener('blur',stop);
  window.addEventListener('pointerup',release,true);
  window.addEventListener('pointercancel',release,true);
  draw();playButton.focus();
}
