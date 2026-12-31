import { legacyHidden } from '../successor/curation.js';
import { musicMap } from './MusicMap.js';
import { h, svg } from './dom.js';
import { musicRoomStyles } from './musicRoomStyles.js';
import { pickTrack } from '../audio/director.js';
import { openModal } from '../input/uiStack.js';
import { ROLES, WAVES, gainAt, scoreMidi, cleanScore, freshScore, DRUMS, pitchName, lane, remix, clamp, isDrum } from '../audio/score.js';
import { importMidi,projectSongs } from '../audio/songFile.js';
import { renderWave,TRACKS, TRACK_LIST, previewScore } from '../audio/musicEngine.js';
import { KITS, ready } from '../audio/instruments.js';

const paint=['#5261d7','#bd4877','#0c897c','#cd6613','#894bcc','#146ebf'];
// Every instrument, as the voice list shows it.
export const VOICE_GROUPS=[
  ['Keys',{piano:'Piano',epiano:'Electric piano',harpsi:'Harpsichord',organ:'Organ',accordion:'Accordion',celesta:'Celesta',music_box:'Music box',calliope:'Calliope'}],
  ['Bells and bars',{marimba:'Marimba',vibes:'Vibraphone',bell:'Handbells',kalimba:'Kalimba',steel_drum:'Steel drum',timpani:'Timpani'}],
  ['Strings',{guitar:'Guitar',electric_guitar:'Electric guitar',violin:'Violin',strings:'String section',pizz:'Plucked strings',harp:'Harp',lute:'Lute',twang:'Banjo',koto:'Koto',oud:'Oud',sitar:'Sitar'}],
  ['Winds',{flute:'Flute',clarinet:'Clarinet',sax:'Saxophone',trumpet:'Trumpet',brass:'Brass section',ocarina:'Ocarina',ney:'Cane flute',whistle:'Whistle'}],
  ['Bass',{electric_bass:'Electric bass',upright:'Upright bass',pluck_bass:'Pluck bass',pizz_bass:'Short bass',sub:'Velvet bass',saw_bass:'Buzz bass',tuba:'Tuba',chip_bass:'Chip bass',plain_bass:'Plain bass'}],
  ['Voices and oddities',{choir:'Choir',cat:'Cat',robot:'Singing robot',kazoo:'Kazoo',rubber_duck:'Rubber duck',jaw_harp:'Jaw harp',wine_glasses:'Wine glasses',theremin:'Theremin'}],
  ['Synths',{saw_lead:'Saw lead',square_lead:'Square lead',square:'Square',synth:'Synth',pluck:'Synth pluck',chip:'Chip',pure_tone:'Pure tone',toy_chime:'Toy chime',toy_pluck:'Toy pluck',power:'Power chord',custom:'Your own synth'}],
  ['Pads',{pad:'Soft pad',dark_pad:'Dark pad',synth_pad:'Synth pad',brass_pad:'Brass pad',chip_pad:'Chip pad',drone:'Drone'}],
  ['Drum kits',{drum:'Tin drums',...Object.fromEntries(Object.entries(KITS).map(([id,k])=>[id,k.name]))}],
];
const names=Object.assign({},...VOICE_GROUPS.map(g=>g[1]));
const drumName=(voice,k)=>KITS[voice]?.drums[k][0]||DRUMS[k];
const LOW=new Set([...Object.keys(VOICE_GROUPS[4][1]),'timpani']);
const label=v=>names[v]||v.replaceAll('_',' ').replace(/^./,c=>c.toUpperCase());
const btn=(name,click,cls='',disabled=false)=>h('button',{type:'button',class:cls,onclick:click,disabled},name);
const iconBtn=(name,title,click,disabled=false)=>{const b=btn(svg(name,16),click,'icon',disabled);b.title=title;b.setAttribute('aria-label',title);return b;};
const select=(choices,val,change,title='')=>h('select',{'aria-label':title,onchange:e=>change(e.target.value)},
  choices.map(([id,name])=>h('option',{value:id,selected:String(id)===String(val)},name)));
const tag=(name,ctl)=>h('label',{},name,ctl);
const num=(name,val,min,max,step,fn,disabled=false)=>tag(name,h('input',{type:'number',disabled,value:val,min,max,step,'aria-label':name,onchange:e=>fn(clamp(e.target.value,min,max,val))}));
const builtins=TRACK_LIST.map(t=>[t.id,t.label]);
export function musicSection(ed,level,dom,row,sec,first=null) {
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
  return sec('Music',first,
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
let dockHeight=null; // the maker's own dock size lasts for the visit
export function openMusicRoom(ed,key) {
  if(document.getElementById('music-room'))return;
  const level=ed.store.getLevel(), old=level.ext?.songs || {}, st=level.settings;
  const oldTheme=old[String(st.musicTrack||'').replace(/^song:/,'')]||TRACKS[pickTrack(level).id];
  const levelBpm=st.bpm||oldTheme?.bpm||120, levelSig=st.timeSig||oldTheme?.sig||4;
  let id=key||String(st.musicTrack||'').replace(/^song:/,'');
  if(old[id]?.version!==2){let i=1;while(old['tune'+i])i++;id='tune'+i;}
  let song=old[id]?cleanScore(old[id]):freshScore(), track=0, clip=0, detail=false, selected=null, velocity=1, delay=0;
  let view=0; // lowest semitone of the middle octave on screen
  let tab='',point=0,simulate=false,adopt=true,leaving=false;
  const testInputs={};
  let lead=false;
  const size=()=>song.sig*8;
  function meter(v){
    if(+v===3&&[song.markers,...song.tracks.flatMap(l=>[l.notes,l.gainMap])].some(list=>list.some(n=>n.step>=24))){
      draw();say('Move notes, markers and automation in steps 25–32 before shortening to 3/4.');return;
    }
    change(()=>{song.sig=+v;point=Math.min(size()-1,point)},true);
  }
  let pending=null, fileMessage='',printing=false,cut='song',tail=true;
  const board=window.__tbGameBoard;
  const shelf=board?.editingLevel?.()?projectSongs(board.currentGame()):[];
  const draftKey='tb:scoreDraft:'+JSON.stringify([board?.currentGame?.()?.id||'',board?.editingLevel?.()||level.name,id]);
  const written=()=>id+JSON.stringify(cleanScore(song)), opened=written();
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

  let run=null, sound=null, listening=false, mapStop=null, pulse=-1, undo=[], redo=[], drag=null, cells=[], matrix=[], keys=[], rowCount=0, armed=false;

  // ---- frame. These elements stay; draw() refills them.
  const root=h('div',{id:'music-room',tabindex:-1,role:'dialog','aria-modal':'true','aria-label':'Music Room'});
  const header=h('header',{class:'panel'}), draftBar=h('div',{class:'draft panel'});
  const transport=h('div',{class:'transport panel'}), order=h('div',{class:'order panel'});
  const lanes=h('div',{class:'lanes panel'}), side=h('div',{class:'side panel'});
  const tools=h('div',{class:'cap'}), wrap=h('div',{class:'scroll'}), dock=h('div',{style:{display:'contents'}});
  const desk=h('div',{class:'desk panel'},tools,wrap,dock);
  const status=h('span',{role:'status'}), idTag=h('code');
  const hints=[['Click','stamp or erase'],['Drag','hold a note'],['Drag its end','resize'],['Right-drag','erase'],['Shift-click','select'],['Shift-drag','move'],['Wheel','higher or lower'],['Arrows','move cursor'],['Space','listen'],['Enter','stamp'],['P','play']];
  const foot=h('div',{class:'status panel'},status,h('span',{class:'keys',title:hints.map(x=>x.join(': ')).join('\n')},
    hints.map(([k,does],i)=>[i?' · ':'',h('b',{},k),' '+does])),idTag);
  const sheet=h('div',{class:'sheet'},header,draftBar,transport,order,lanes,desk,side,foot);
  const playhead=h('div',{class:'playhead'});
  const playButton=btn('▶ Play',()=>busy()?stop():play(),'primary play');
  const recordButton=btn('● Tap record',()=>{if(armed){stop();return;}play(lead);armed=!!run;showTransport();},'record');
  recordButton.title='Play the tune and tap the key names beside the grid to add notes in time';
  const count=h('output',{},'Bar 1 · 1');
  transport.append(playButton,recordButton,count,
    tag('Count in',h('input',{type:'checkbox',onchange:e=>lead=e.target.checked})));
  playButton.title='Play or stop the whole arrangement with all enabled layers (P)';
  const undoButton=iconBtn('undo','Undo',()=>restore(undo,redo));
  const redoButton=iconBtn('redo','Redo',()=>restore(redo,undo));

  const current=()=>song.tracks[track], pattern=()=>song.order[clip];
  const busy=()=>!!(run||mapStop||listening);
  const say=text=>{status.textContent=text;};
  ready(song.tracks.map(l=>l.voice)); // the real recordings this song plays, so that the first tap already sounds

  // ---- sound
  function showTransport(){
    playButton.textContent=busy()?'■ Stop':'▶ Play';
    playButton.classList.toggle('going',busy());
    recordButton.classList.toggle('on',armed);
    recordButton.setAttribute('aria-pressed',String(armed));
  }
  function stop(){
    mapStop?.();mapStop=null;run?.();sound?.();run=sound=null;listening=false;
    cancelAnimationFrame(frame);pulse=-1; armed=false; count.textContent='Bar 1 · 1';
    showTransport();showPulse();
  }
  function play(countIn=false){
    stop();
    run=previewScore(song,null,null,simulate?testInputs:null,countIn);
    // If the browser cannot open an audio device, previewScore returns only a stop function.
    if(!run.line16){run=null;return;}
    follow();
    if(countIn)count.textContent='Counting in…';
    showTransport();
  }
  // The line, the lights and the count follow the sound itself, asked anew for every picture, so none can lag behind or drift from it.
  let frame=0;
  function follow(){
    const mine=run, calm=matchMedia('(prefers-reduced-motion: reduce)').matches;
    let place=null, then=0;
    const look=now=>{
      if(run!==mine)return;
      frame=requestAnimationFrame(look);
      const at=run.line16();if(at==null)return;
      // Some browsers move their sound clock in small jumps: glide over those, but never stray from it.
      const guess=place==null?at:place+(now-then)*song.bpm/15000;
      place=Math.abs(at-guess)>.3?at:guess+(at-guess)*.15;then=now;
      const total=size()*song.order.length, spot=place%total, step=Math.floor(spot);
      if(step!==pulse){
        pulse=step;
        count.textContent='Bar '+(1+Math.floor(step/(song.sig*4)))+' · '+(1+Math.floor(step/4)%song.sig);
        showPulse();
      }
      const left=keys[0]?.el.offsetWidth||0; // moved, not laid out anew: a slow machine has better things to do
      playhead.style.transform='translateX('+(left+((playhead.parentNode?.offsetWidth||0)-left)*((calm?step:spot)%size()/size())).toFixed(1)+'px)';
    };
    frame=requestAnimationFrame(look);
  }
  function listen(score){stop();sound=previewScore(score);listening=true;showTransport();}
  // Clip progress, playhead, sounding keys and instrument lights for this step.
  function showPulse(){
    const active=pulse<0?-1:Math.floor(pulse/size()), step=pulse<0?-1:pulse%size();
    for(const el of order.querySelectorAll('.clip')){
      const on=+el.dataset.clip===active;
      el.classList.toggle('live',on);
      if(on)el.style.setProperty('--done',(step+1)/size());
    }
    const shown=active>=0&&song.order[active]===pattern();
    playhead.classList.toggle('show',shown);
    const hits=song.tracks.map(l=>active<0?[]:l.notes.filter(n=>n.pattern===song.order[active]&&n.step===step));
    lanes.querySelectorAll('.lane').forEach((el,i)=>el.classList.toggle('hit',!!hits[i]?.length));
    for(const k of keys)k.el.classList.toggle('sounding',shown&&!!hits[k.i]?.some(n=>rowPitch(k.i,n.pitch)===k.pitch));
  }
  const rowPitch=(i,pitch)=>isDrum(song.tracks[i].voice)?(pitch%8+8)%8:pitch;
  function audition(i,pitch){
    sound?.();listening=false;sound=previewScore(song,null,{i,pitch,velocity,length:3});
    if(!run&&!mapStop)showTransport();
  }
  // A few notes where this instrument is at home, to judge it by. While the tune plays, the tune itself is the test.
  function tryOut(i){
    if(busy())return;
    const l=song.tracks[i], low=LOW.has(l.voice)?-12:0;
    const notes=(isDrum(l.voice)?[0,2,1,2]:[low,low+4,low+7,low+12]).map((pitch,k)=>({pattern:0,step:k*2,pitch,length:k===3?6:2}));
    sound?.();sound=previewScore({...cleanScore(song),order:[0],markers:[],tracks:[{...l,role:'always',mute:false,solo:false,gainMap:[],notes}]});
    const mine=sound;setTimeout(()=>{if(sound===mine){mine(.4);sound=null;}},2200);
  }
  let heardAt=0,hearTimer;
  // Edits are heard in the running loop. Dials send many values, so pace them.
  function hear(){
    if(!run)return;
    clearTimeout(hearTimer);
    const wait=heardAt+140-performance.now();
    if(wait>0){hearTimer=setTimeout(hear,wait);return;}
    heardAt=performance.now();run.update?.(song);
  }

  // ---- history
  function snapshot(){return {song:structuredClone(song),track,clip,id,view};}
  function remember(){
    queueDraft();undo.push(snapshot());if(undo.length>64)undo.shift();redo=[];
    undoButton.disabled=false;redoButton.disabled=true;
  }
  function restore(from,to){
    if(!from.length)return;
    to.push(snapshot());({song,track,clip,id,view}=from.pop());queueDraft();selected=null;hear();draw();
  }
  function change(fn,again=false){
    remember();fn();
    // Only a note on screen can stay selected.
    if(selected&&(selected.pattern!==pattern()||!song.tracks.some((l,i)=>(i===track||isDrum(l.voice))&&l.notes.includes(selected))))selected=null;
    if(run){if(again)play();else hear();}
    draw();
  }
  // Typed values commit when focus leaves a box. Redrawing at that instant would
  // replace the control the maker is already pressing, so wait for the click.
  let held=false,waiting=false;
  function soon(){waiting=true;if(!held)setTimeout(flush);}
  function flush(){if(!waiting||held||!root.isConnected)return;waiting=false;draw();}

  function close(){
    clearDraft();stop();clearTimeout(hearTimer);resize.disconnect();modal.close();root.remove();
    window.removeEventListener('blur',stop);
    window.removeEventListener('pointerup',release,true);
    window.removeEventListener('pointercancel',release,true);
  }
  function leave(){
    if(leaving){leaving=false;drawHeader();header.querySelector('.quiet').focus();return;}
    if(header.contains(document.activeElement))document.activeElement.blur(); // commit a name being typed
    if(written()===opened){close();return;}
    leaving=true;drawHeader();header.querySelector('.leave button')?.focus();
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

  // ---- notes
  function place(i,pitch,step,length){
    point=step;const note={pattern:pattern(),pitch,step,length,velocity,delay};
    song.tracks[i].notes.push(note);return note;
  }
  const erase=(i,note)=>{const list=song.tracks[i].notes,at=list.indexOf(note);if(at>=0)list.splice(at,1);if(selected===note)selected=null;};
  const inPattern=(i,pitch)=>song.tracks[i].notes.filter(n=>n.pattern===pattern()&&n.pitch===pitch);
  const headIn=c=>inPattern(c.i,c.pitch).find(n=>n.step>=c.step&&n.step<c.step+c.span);
  const under=c=>headIn(c)||inPattern(c.i,c.pitch).find(n=>n.step<c.step&&n.step+n.delay+n.length>c.step);
  // The note whose right end sits under the pointer, if any.
  function endAt(c,e){
    const box=c.el.getBoundingClientRect(), x=c.step+c.span*(e.clientX-box.left)/box.width;
    const reach=Math.min(.35*c.span,7*c.span/box.width);
    return inPattern(c.i,c.pitch).find(n=>{const end=n.step+n.delay+n.length;return x<=end&&x>end-reach;});
  }
  function release(e){
    held=false;
    if(drag){
      const d=drag;drag=null;
      // A press on a note's end that never moved is an ordinary click.
      if(d.mode==='resize'&&!d.moved&&e?.type==='pointerup'&&Math.hypot(e.clientX-d.x,e.clientY-d.y)<4){remember();erase(d.i,d.note);}
      queueDraft();hear();waiting=true;
    }
    if(waiting)setTimeout(flush);
  }
  function paintCell(c,wipe=false,tails=true){
    const found=tails?under(c):headIn(c);
    if(wipe&&!found){drag={mode:'erase'};return;}
    remember();
    if(found){erase(c.i,found);drag={mode:'erase',moved:true};}
    else {
      const note=place(c.i,c.pitch,c.step,c.span);
      selected=note;drag={mode:'stamp',note,i:c.i};audition(c.i,c.pitch);
    }
    refresh();drawSide();
  }
  function press(c,e){
    if(e.button>2)return;
    e.preventDefault();c.el.focus({preventScroll:true});
    if(e.shiftKey){
      selected=under(c)||null;
      if(selected){drag={mode:'move',note:selected,i:c.i,grab:c.step-selected.step};audition(c.i,c.pitch);}
      refresh();drawSide();return;
    }
    const end=e.button===0&&endAt(c,e);
    if(end){selected=end;drag={mode:'resize',note:end,i:c.i,x:e.clientX,y:e.clientY};refresh();drawSide();return;}
    paintCell(c,e.button===2);
  }
  function cross(c){
    const {mode,note}=drag;
    const first=()=>{if(!drag.moved){drag.moved=true;remember();}};
    if(mode==='erase'){
      const found=under(c);if(!found)return;
      first();erase(c.i,found);
    }else if(mode==='resize'){
      const length=clamp(c.step+c.span-note.step,c.span,32,c.span);
      if(length===note.length)return;
      first();note.length=length;
    }else if(mode==='move'){
      if(c.i!==drag.i)return;
      const step=clamp(c.step-drag.grab,0,size()-1,0);
      if(step===note.step&&c.pitch===note.pitch)return;
      if(inPattern(c.i,c.pitch).some(n=>n!==note&&n.step===step))return;
      first();if(c.pitch!==note.pitch)audition(c.i,c.pitch);
      note.step=step;note.pitch=c.pitch;point=step;
    }else if(c.i===drag.i&&c.pitch===note.pitch)note.length=Math.max(c.span,c.step+c.span-note.step);
    else if(!inPattern(c.i,c.pitch).some(n=>n.step===c.step)){
      selected=drag.note=place(c.i,c.pitch,c.step,c.span);drag.i=c.i;audition(c.i,c.pitch);
    }
    refresh();
  }
  function refresh(){
    const byRow=new Map();
    song.tracks.forEach((l,i)=>{for(const n of l.notes)if(n.pattern===pattern()){
      const k=i+':'+n.pitch;if(!byRow.has(k))byRow.set(k,[]);byRow.get(k).push(n);
    }});
    for(const c of cells){
      const notes=byRow.get(c.i+':'+c.pitch)||[], heads=notes.filter(n=>n.step>=c.step&&n.step<c.step+c.span);
      const head=heads[0], note=head||notes.find(n=>n.step<c.step&&n.step+n.delay+n.length>c.step);
      const names=c.el.classList;
      if(!note&&!c.filled)continue;
      c.filled=!!note;
      names.toggle('dot',!!head);names.toggle('tail',!!note&&!head);names.toggle('multi',heads.length>1);
      names.toggle('chosen',!!note&&note===selected);
      if(note){
        const from=head?(note.step+note.delay-c.step)/c.span:0, end=(note.step+note.delay+note.length-c.step)/c.span;
        names.toggle('end',end<=1.001);
        c.el.style.setProperty('--a',Math.min(.9,from));c.el.style.setProperty('--b',Math.min(1,Math.max(end,from+.12)));
        c.el.style.setProperty('--ink-level',Math.round(38+62*Math.min(1,note.velocity))+'%');
      }else names.remove('end');
      c.el.setAttribute('aria-pressed',String(!!head));
    }
    showCount();
  }
  let counter,finder;
  function showCount(){
    const notes=current().notes.filter(n=>n.pattern===pattern()), shown=new Set(keys.filter(k=>k.i===track).map(k=>k.pitch));
    const hidden=isDrum(current().voice)?[]:notes.filter(n=>!shown.has(n.pitch));
    counter.textContent=notes.length+(notes.length===1?' note':' notes');
    finder.textContent='Find hidden notes ('+hidden.length+')';
    finder.style.visibility=hidden.length?'visible':'hidden';
    finder.onclick=()=>{const n=hidden[0];detail=true;aim(n.pitch);selected=n;draw();};
  }
  // Opening an instrument or clip whose notes are all out of range brings them in.
  function reveal(){
    const notes=current().notes.filter(n=>n.pattern===pattern());
    if(!notes.length||isDrum(current().voice))return;
    const shown=new Set(pitchRows().rows);
    if(!notes.some(n=>shown.has(n.pitch)))aim(notes[0].pitch);
  }

  const bar=(...parts)=>h('div',{class:'bar'},parts);
  const letter=i=>String.fromCharCode(65+i);
  const tone=p=>'hsl('+(212+p*47)%360+' 62% 48%)';
  function addClip(mode){
    const used=new Set(song.order);
    let k=0;while(used.has(k))k++;
    if(mode!=='link'&&k>=26){say('All 26 patterns are in use. Link an existing letter.');return;}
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

  // ---- files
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
    if(root.isConnected){draw();dock.querySelector('.pending')?.scrollIntoView({block:'nearest'});}
  }
  function takeScore(score,copy=false){
    change(()=>{
      if(copy){let n=1;while(old['tune'+n])n++;id='tune'+n}
      song=cleanScore(score);clip=track=point=0;detail=true;
      aim(song.tracks[0]?.notes[0]?.pitch||0);
      pending=null;fileMessage='Loaded '+song.name+' · Undo restores the previous draft.';
    },true);
    say(fileMessage);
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

  // ---- controls
  // A slider with a number box. One gesture is one undo step and the running
  // loop follows the value as it moves.
  function slide(name,val,min,max,step,set,{log=false,live=true,done}={}){
    const to=v=>log?1000*Math.log(v/min)/Math.log(max/min):v, from=v=>log?Math.round(min*(max/min)**(v/1000)):+v;
    let open=false;
    const el=h('input',{type:'range',min:log?0:min,max:log?1000:max,step:log?5:step,'aria-label':name});
    const show=v=>{if(!log||!open)el.value=to(v);el.style.setProperty('--pos',100*(to(v)-(log?0:min))/((log?1000:max)-(log?0:min))+'%');};
    show(val);
    const put=v=>{if(live&&!open){open=true;remember();}set(v);show(v);hear();};
    el.oninput=()=>{const v=clamp(from(+el.value),min,max,val);put(v);el.echo?.(v);};
    el.onchange=()=>{open=false;done?.();soon();};
    el.put=v=>{put(v);open=false;done?.();soon();};
    return el;
  }
  function dial(name,val,min,max,step,set,{unit='',disabled=false,text=name,title='',...more}={}){
    const range=slide(name+' slider',val,min,max,step,set,more);
    const box=h('input',{type:'number',value:val,min,max,step,'aria-label':name,onchange:e=>{const v=clamp(e.target.value===''?NaN:e.target.value,min,max,val);e.target.value=v;range.put(v);}});
    range.echo=v=>{box.value=v;};range.disabled=box.disabled=disabled;
    return h('div',{class:'dial',title},h('label',{},text),range,h('span',{class:'unit','data-unit':unit},box));
  }
  const field=(name,ctl)=>h('div',{class:'field'},h('label',{},name),ctl);

  function panel() {
    const l=current(),p=pattern();
    const row=h('div',{class:'tabs'}), sub=h('div',{class:'studio'});
    for(const [id,label,tip] of [['cue','Markers & signals','Name a moment in the tune and fire rules or signals from it'],['gain','Automation','Draw fades and swells for this instrument'],['voice','Synth','Shape your own instrument'],['test','Layer test','Hear layers react to the game'],['map','Zone map','Walk through the music zones of this level'],['tools','Edit notes','Transpose, reverse, snap and nudge'],['events','Note list','Every note of this instrument as a list'],['shelf','Song shelf','Copy a tune from this level or project'],['file','Share','Import and export songs, MIDI and audio']]){
      const b=btn(label,()=>{tab=tab===id?'':id;draw();},tab===id?'on':'');
      b.title=tip;b.setAttribute('aria-expanded',String(tab===id));row.append(b);
    }
    if(!tab)return [row];
    const tip=text=>sub.append(h('p',{class:'hint'},text));
    point=Math.min(point,size()-1);
    const which=num('Step',point+1,1,size(),1,v=>{point=Math.round(v)-1;soon();});
    if(tab==='cue'){
      const markers=song.markers.filter(m=>m.pattern===p).sort((a,b)=>a.step-b.step);
      const m=markers.find(m=>m.step===point);
      const name=h('input',{type:'text',value:m?.name||'Chime',maxlength:32,'aria-label':'Marker name',style:{width:'130px'}});
      const channel=select([['','No signal'],...Array.from('ABCDEFGH',c=>[c,'Pulse '+c])],m?.channel||'',()=>{},'Output signal');
      // Read the step when pressed: it may have just been typed.
      const remove=()=>{song.markers=song.markers.filter(x=>x.pattern!==p||x.step!==point);};
      sub.append(bar(which,name,channel,btn(m?'Update':'Add marker',()=>change(()=>{
        remove();song.markers.push({pattern:p,step:point,name:name.value.trim()||'Chime',channel:channel.value});
      }),'primary'),btn('Remove',()=>change(remove),'',!m)),bar(markers.map(x=>btn((x.step+1)+' · '+x.name+(x.channel?' → '+x.channel:''),()=>{point=x.step;draw();},x===m?'on':''))));
      tip('Each bar has '+(song.sig*4)+' steps. Click a step number above the notes to jump here. In the level theme, markers fire the Music rule trigger and optional signal every loop, even on mute. Preview never sends signals.');
    }
    if(tab==='gain'){
      const points=()=>l.gainMap.filter(m=>m.pattern===p);
      const at=step=>points().find(m=>m.step===step);
      const put=(step,v)=>{l.gainMap=l.gainMap.filter(x=>x.pattern!==p||x.step!==step);l.gainMap.push({pattern:p,step,value:v});l.gainMap.sort((a,b)=>a.step-b.step);};
      const value=h('input',{type:'number',min:0,max:150,value:Math.round(gainAt(points(),point)*100)});
      const curve=h('div',{class:'curve',style:{'--n':size(),'--paint':paint[track%paint.length]}});
      const bars=Array.from({length:size()},(_,step)=>{
        const b=btn(step%4?'':String(step+1),()=>{if(step!==point){point=step;draw();}},step%4?'':'beat');
        b.setAttribute('aria-label','Step '+(step+1));curve.append(b);return b;
      });
      const paintCurve=()=>{const list=points();bars.forEach((b,step)=>{
        const gain=gainAt(list,step);b.style.setProperty('--g',gain/1.5);b.title=Math.round(gain*100)+'%';
        b.classList.toggle('on',step===point);b.classList.toggle('set',list.some(m=>m.step===step));
      });value.value=Math.round(gainAt(list,point)*100);};
      paintCurve();
      let pen=null;
      const spot=e=>{const box=curve.getBoundingClientRect();return {step:clamp(Math.floor((e.clientX-box.left)/box.width*size()),0,size()-1,0),level:clamp(1.5*(1-(e.clientY-box.top)/box.height),0,1.5,1)};};
      curve.onpointerdown=e=>{pen={x:e.clientX,y:e.clientY,on:false,...spot(e)};curve.setPointerCapture(e.pointerId);};
      curve.onpointermove=e=>{
        if(!pen||(!pen.on&&Math.hypot(e.clientX-pen.x,e.clientY-pen.y)<4))return;
        const {step,level}=spot(e), gap=step-pen.step, fresh=!pen.on;
        if(fresh){pen.on=true;remember();}
        // A quick stroke skips steps: fill them along the line.
        for(let k=gap&&!fresh?1:0;k<=Math.abs(gap);k++){
          const part=gap?k/Math.abs(gap):1;
          put(pen.step+k*Math.sign(gap),Math.round((pen.level+(level-pen.level)*part)*20)/20);
        }
        point=pen.step=step;pen.level=level;
        paintCurve();hear();
      };
      curve.onpointerup=e=>{
        if(!pen)return;
        const drawn=pen.on;pen=null;
        if(!drawn)point=spot(e).step;
        soon();
      };
      curve.onpointercancel=()=>{pen=null;soon();};
      sub.append(bar(which,tag('Level %',value),btn('Set point',()=>change(()=>put(point,clamp(+value.value/100,0,1.5,1))),'primary'),
        btn('Remove',()=>change(()=>{l.gainMap=l.gainMap.filter(x=>x!==at(point));}),'',!at(point))),curve);
      tip('Draw across the graph for a crescendo or fade on this lane. The line is normal level. Volume is interpolated at each note onset. Linked copies share the same curve.');
    }
    if(tab==='voice'){
      const patch=fn=>v=>{l.voice='custom';fn(v);}, done=()=>audition(track,0);
      const wave=h('div',{class:'seg',role:'group','aria-label':'Waveform'},WAVES.map(v=>btn(label(v),()=>{change(()=>{l.voice='custom';l.shape=v;});done();},l.shape===v?'on':'')));
      sub.append(bar(wave,h('div',{class:'filler'}),btn('Use synth',()=>{change(()=>l.voice='custom');done();},l.voice==='custom'?'on':'primary')),
        h('div',{class:'dials'},
          dial('Attack',Math.round(l.attack*1000),2,800,1,patch(v=>l.attack=v/1000),{unit:'ms',done}),
          dial('Tail',Math.round(l.release*1000),10,2000,10,patch(v=>l.release=v/1000),{unit:'ms',done}),
          dial('Vibrato',l.vibrato,0,3,.1,patch(v=>l.vibrato=v),{done}),
          dial('Tuning',l.detune,-100,100,1,patch(v=>l.detune=v),{unit:'ct',done})));
      tip('Adjusting a control makes this lane a custom synthesizer. The patch travels with the tune. Select a built-in voice to switch back.');
    }
    if(tab==='map'){
      sub.append(musicMap(ed,level,id,song,end=>{stop();mapStop=end;showTransport();}));
    }
    if(tab==='test'){
      const toggle=btn(simulate?'Hear all layers':'Simulate gameplay',()=>{simulate=!simulate;play();draw();},simulate?'on':'');
      sub.append(bar(toggle),h('div',{class:'dials'},
        ROLES.slice(1).filter(([r])=>song.tracks.some(l=>l.role===r)).map(([r,label])=>{
          const el=h('input',{type:'range',min:0,max:100,value:(testInputs[r]||0)*100,'aria-label':label});
          const show=()=>el.style.setProperty('--pos',el.value+'%');show();
          el.oninput=()=>{testInputs[r]=+el.value/100;show();if(!simulate||!run){simulate=true;toggle.textContent='Hear all layers';toggle.classList.add('on');play();}};
          return tag(label,el);
        })));
      tip('Choose Play with on an instrument to add a slider. Try the mix without moving the player or changing a save.');
    }
    if(tab==='tools'){
      const update=fn=>change(()=>l.notes=l.notes.map(n=>n.pattern===p?fn(n):n));
      const shift=d=>update(n=>({...n,pitch:clamp(n.pitch+d,-36,48,0)}));
      sub.append(bar(btn('Pitch −1',()=>shift(-1),'',isDrum(l.voice)),btn('Pitch +1',()=>shift(1),'',isDrum(l.voice)),h('span',{class:'rule'}),
        btn('Nudge left',()=>update(n=>({...n,step:(n.step+size()-1)%size()}))),btn('Nudge right',()=>update(n=>({...n,step:(n.step+1)%size()}))),h('span',{class:'rule'}),
        btn('Reverse',()=>update(n=>({...n,step:Math.max(0,size()-n.step-Math.ceil(n.length))}))),
        btn('Snap eighths',()=>update(n=>({...n,delay:0,step:Math.min(size()-2,2*Math.round((n.step+n.delay)/2))})))));
      tip('Edits affect this lane in the current pattern. Undo restores your last edit.');
    }
    if(tab==='events'){
      const notes=l.notes.filter(n=>n.pattern===p).sort((a,b)=>a.step-b.step||a.pitch-b.pitch);
      if(notes.length)sub.append(bar(btn('Delete selected note',()=>change(()=>l.notes=l.notes.filter(n=>n!==selected)),'',!notes.includes(selected))));
      tip(notes.length?'Choose a note to hear it and edit its velocity, delay and length on the right.':'This instrument has no notes in the selected pattern.');
      sub.append(h('div',{class:'readout',style:{marginTop:'8px'}},notes.map(n=>btn(
        noteName(l,n)+' · Step '+(n.step+1)+' · '+(+n.length.toFixed(2))+' long · '+Math.round(100*n.velocity)+'% level · '+Math.round(100*n.delay)+'% late',
        ()=>{selected=n;detail=true;aim(n.pitch);audition(track,n.pitch);draw()},selected===n?'on':''))));
    }
    if(tab==='shelf'){
      const entries=[...Object.entries(old).filter(([,s])=>s?.version===2).map(([k,score])=>({label:'Here · '+score.name+' · '+k,score})),...shelf];
      sub.append(h('div',{class:'readout'},entries.map(({label,score})=>bar(
        btn('Listen',()=>listen(score)),btn('Copy · '+label,()=>{stop();takeScore(score,true)})))));
      tip(entries.length?'Copy makes an independent draft. Save it to make it available in this level, even when shared separately.':'Save a tune here or in another level on the same Game Board to see it here.');
    }
    if(tab==='file'){
      const input=h('input',{type:'file',accept:'.json',onchange:e=>loadTune(e.target.files?.[0]),style:{display:'none'}});
      const midi=h('input',{type:'file',accept:'.mid,.midi,audio/midi',onchange:e=>loadMidi(e.target.files?.[0]),style:{display:'none'}});
      sub.append(bar(btn('Export Toybox song',()=>download(JSON.stringify(cleanScore(song)),'.toybox-song.json','application/json'),'primary'),
        input,btn('Import Toybox song',()=>input.click()),h('span',{class:'rule'}),btn('Export MIDI',()=>download(scoreMidi(song),'.mid','audio/midi')),midi,btn('Import MIDI',()=>midi.click())));
      if(pending){
        const q=pending.score;
        sub.append(h('div',{class:'pending'},h('b',{},q.name+' · '+q.bpm+' BPM · '+q.tracks.length+' lanes · '+q.order.length+' clips · '+pending.noteCount+' notes'),
          h('p',{class:'hint'},q.tracks.map(l=>label(l.voice)).join(' • ')),
          pending.warnings.map(w=>h('p',{class:'hint'},w)),
          bar(btn('Listen',()=>listen(q)),btn('Import as copy',()=>{stop();takeScore(q,true)},'primary'),btn('Replace draft',()=>{stop();takeScore(q)}),btn('Dismiss',()=>{stop();pending=null;draw()}))));
      }
      sub.append(bar(tag('Audio',select([['song','Entire arrangement'],['clip','Current clip']],cut,v=>cut=v,'WAV selection')),
        tag('3 s release tail',h('input',{type:'checkbox',checked:tail,onchange:e=>tail=e.target.checked})),
        btn(printing?'Rendering…':'Export WAV',printWave,'primary',printing),h('span',{class:'rule'}),
        tag('Credit',h('input',{type:'text',maxlength:120,value:song.credit||'',placeholder:'Composer or source',onchange:e=>{remember();song.credit=e.target.value}}))));
      if(fileMessage)sub.append(h('p',{role:'status',class:'hint'},fileMessage));
      tip('WAV uses 44.1 kHz stereo and '+(simulate?'the simulated layer mix.':'all enabled layers.')+' Turn off the release tail to export the exact loop length.');
      tip('Use a Toybox song file to keep all game controls. Import replaces the current draft and supports Undo. MIDI approximates instruments and combines all enabled layers.');
    }
    // Fixed height with its own scrolling: content never pushes the grid.
    const most=()=>Math.max(76,desk.clientHeight-tools.offsetHeight-(desk.clientWidth<720?72:42)-145);
    const tall=()=>Math.round(clamp(dockHeight??(tab==='map'?300:190),76,most(),190));
    sub.style.height=tall()+'px';
    const grip=h('div',{class:'grip',role:'separator',tabindex:0,'aria-orientation':'horizontal','aria-label':'Tool panel height',title:'Drag to resize this panel'});
    const setHeight=v=>{dockHeight=clamp(v,76,most(),190);sub.style.height=tall()+'px';};
    grip.onpointerdown=e=>{
      const y=e.clientY,from=sub.offsetHeight;grip.setPointerCapture(e.pointerId);
      grip.onpointermove=m=>setHeight(from+y-m.clientY);
      grip.onpointerup=grip.onpointercancel=()=>{grip.onpointermove=null;};
    };
    grip.onkeydown=e=>{const d={ArrowUp:20,ArrowDown:-20}[e.key];if(d){e.preventDefault();setHeight(sub.offsetHeight+d);}};
    return [grip,row,sub];
  }
  const noteName=(l,n)=>isDrum(l.voice)?drumName(l.voice,(n.pitch%8+8)%8):pitchName(n.pitch);

  // ---- drawing
  function drawHeader(){
    undoButton.disabled=!undo.length;redoButton.disabled=!redo.length;
    header.replaceChildren(...[h('strong',{class:'title'},svg('music',20),h('span',{},'Music Room')),
      h('input',{type:'text',class:'name','aria-label':'Song name',value:song.name,maxlength:44,onchange:e=>{remember();song.name=e.target.value.trim()||'My tune';}}),
      num('BPM',song.bpm,60,200,1,v=>{remember();song.bpm=Math.round(v);hear();soon();}),
      select([['4','4/4'],['3','3/4']],song.sig,meter,'Time signature'),
      num('Swing %',Math.round(song.swing*100),0,33,1,v=>{remember();song.swing=v/100;hear();soon();}),
      h('span',{class:'rule'}),undoButton,redoButton,h('div',{class:'filler'}),
      Object.assign(select([['','Remix a theme…'],...builtins],'',v=>{if(v)change(()=>{song=remix(TRACKS[v]);track=clip=0;view=0;detail=true;selected=null;},true);},'Remix built-in music'),{className:'remix',title:'Start from a built-in theme. Replaces this draft; Undo brings it back.'}),
      old[id]?btn('New tune',newSong):null,h('span',{class:'rule'}),
      btn('Cancel',leave,'quiet'),btn('Save only',()=>save(false)),btn('Use in level',()=>save(true),'use'),
      leaving?h('div',{class:'leave',role:'alertdialog','aria-label':'Unsaved changes'},'Leave without saving this tune?',btn('Keep editing',leave,'primary'),btn('Discard changes',close,'danger')):null].filter(Boolean));
    idTag.textContent='Saves as song:'+id;
    sheet.classList.toggle('drafted',!!recovered?.song);
    draftBar.style.display=recovered?.song?'':'none';
    draftBar.replaceChildren(...(recovered?.song?[h('span',{},'Interrupted draft · '+recovered.song.name),
      btn('Recover',()=>{const d=recovered;clearDraft();takeScore(d.song,true)}),btn('Dismiss',()=>{clearDraft();draw()},'quiet')]:[]));
  }
  // A small drawing of a pattern, one stroke per instrument.
  function sketch(p){
    const art=document.createElementNS('http://www.w3.org/2000/svg','svg');
    art.setAttribute('viewBox','0 0 '+size()+' 24');art.setAttribute('preserveAspectRatio','none');art.setAttribute('aria-hidden','true');
    const all=song.tracks.map(l=>l.notes.filter(n=>n.pattern===p));
    const tones=all.flatMap((list,i)=>isDrum(song.tracks[i].voice)?[]:list.map(n=>n.pitch));
    const low=tones.reduce((a,b)=>Math.min(a,b),0), high=tones.reduce((a,b)=>Math.max(a,b),low+12);
    all.forEach((list,i)=>{
      if(!list.length)return;
      const drums=isDrum(song.tracks[i].voice), line=document.createElementNS(art.namespaceURI,'path');
      line.setAttribute('d',list.slice(0,300).map(n=>'M'+n.step+' '+(drums?22.5:18-16*(n.pitch-low)/(high-low)).toFixed(1)+'h'+(drums?.7:Math.max(.7,n.length-.3)).toFixed(2)).join(''));
      line.setAttribute('stroke',paint[i%paint.length]);line.setAttribute('stroke-width','2');
      if(song.tracks[i].mute)line.setAttribute('opacity','.25');
      art.append(line);
    });
    return art;
  }
  function drawOrder(){
    const left=order.querySelector('.clips')?.scrollLeft||0, uses=song.order.filter(x=>x===pattern()).length, full=song.order.length>=32;
    const clips=h('div',{class:'clips',role:'group','aria-label':'Arrangement'},song.order.map((p,i)=>{
      const linked=song.order.filter(x=>x===p).length;
      const b=btn('',()=>{clip=i;selected=null;reveal();draw();},'clip'+(clip===i?' on':''));
      b.append(h('b',{},letter(p),h('small',{},linked>1?'×'+linked:'')),sketch(p),h('i'));
      b.dataset.clip=i;b.style.setProperty('--tone',tone(p));
      b.setAttribute('aria-label','Clip '+(i+1)+', pattern '+letter(p));b.setAttribute('aria-pressed',String(clip===i));
      b.title='Clip '+(i+1)+' plays pattern '+letter(p)+(linked>1?'. Linked in '+linked+' places: edits change them all.':'');
      return b;}));
    const op=(name,mode,tip,off)=>Object.assign(btn(name,()=>addClip(mode),'',off),{title:tip});
    order.replaceChildren(clips,h('div',{class:'clipops'},
      op('+ Blank','blank','Add an empty two-bar pattern after this clip',full),op('Duplicate','copy','Copy this pattern so it can be changed on its own',full),
      op('Link','link','Repeat this pattern. Edits change every linked clip.',full),
      Object.assign(btn('Unlink'+(uses>1?' ×'+uses:''),()=>addClip('unlink'),'',uses<2),{title:'Give this clip its own copy of a linked pattern'}),
      Object.assign(btn('Remove',()=>change(()=>{song.order.splice(clip,1);clip=Math.max(0,clip-1);}),'',song.order.length===1),{title:'Take this clip out of the arrangement'})));
    clips.scrollLeft=left;
    const on=clips.children[clip];
    if(on&&(on.offsetLeft-clips.offsetLeft<clips.scrollLeft||on.offsetLeft-clips.offsetLeft+on.offsetWidth>clips.scrollLeft+clips.clientWidth))clips.scrollLeft=on.offsetLeft-clips.offsetLeft-20;
  }
  function drawLanes(){
    const top=lanes.querySelector('.list')?.scrollTop||0, solo=song.tracks.some(l=>l.solo);
    const list=h('div',{class:'list'},song.tracks.map((l,i)=>{
      const name=label(l.voice);
      const pick=btn(h('span',{},name),()=>{track=i;selected=null;reveal();audition(i,0);draw();},'pick');
      pick.title=name;pick.setAttribute('aria-pressed',String(i===track));
      const flag=(k,text,word)=>{const b=btn(text,()=>change(()=>l[k]=!l[k]),'ms '+k+(l[k]?' on':''));b.title=word+' '+name;b.setAttribute('aria-label',word+' '+name);b.setAttribute('aria-pressed',String(!!l[k]));return b;};
      const level=slide('Level of '+name+' '+(i+1),Math.round(l.volume*100),0,150,1,v=>l.volume=v/100);
      level.title='Level';
      const row=h('div',{class:'lane'+(i===track?' on':'')+(l.mute||solo&&!l.solo?' off':'')},pick,flag('mute','M','Mute'),flag('solo','S','Solo'),level);
      row.style.setProperty('--paint',paint[i%paint.length]);return row;
    }));
    lanes.replaceChildren(h('div',{class:'cap'},h('h3',{},'Instruments ',h('small',{},song.tracks.length+' of 12'))),list,h('div',{class:'foot'},
      btn('+ Lane',()=>change(()=>{track=song.tracks.push(lane('bell'))-1;}),'',song.tracks.length>=12),
      Object.assign(btn('Remove lane',()=>change(()=>{song.tracks.splice(track,1);track=Math.max(0,track-1);}),'',song.tracks.length<2),{title:'Remove the selected instrument from every pattern'})));
    list.scrollTop=top;
  }
  function drawSide(){
    const l=current(), drums=isDrum(l.voice), top=side.scrollTop;
    const owner=selected&&song.tracks.find(t=>t.notes.includes(selected));
    const adjust=(k,v)=>{if(selected)selected[k]=v;refresh();};
    const own={live:!!selected};
    side.replaceChildren(
      h('section',{},h('h3',{},h('span',{},owner?['Note ',h('small',{},noteName(owner,selected)+', step '+(selected.step+1))]:['Note ',h('small',{},'for the next stamp')]),
        iconBtn('trash','Delete this note',()=>change(()=>{owner.notes=owner.notes.filter(n=>n!==selected);}),!owner)),
        dial('Velocity',Math.round(100*(selected?.velocity??velocity)),5,150,1,v=>{velocity=v/100;adjust('velocity',velocity);},{unit:'%',...own}),
        dial('Delay',Math.round(100*(selected?.delay??delay)),0,95,1,v=>{delay=v/100;adjust('delay',delay);},{unit:'%',title:'How late the note plays, as part of a sixteenth',...own}),
        dial('Length',+(selected?.length??(detail?1:2)).toFixed(2),.25,32,.25,v=>adjust('length',v),{title:'In sixteenths',disabled:!selected,...own})),
      h('section',{},h('h3',{},h('span',{},'Instrument')),
        field('Voice',h('select',{'aria-label':'Instrument',onchange:e=>{change(()=>l.voice=e.target.value);tryOut(track);}},
          VOICE_GROUPS.map(([name,group])=>h('optgroup',{label:name},Object.entries(group).map(([id,text])=>h('option',{value:id,selected:id===l.voice},text)))))),
        field('Play with',select(ROLES,l.role,v=>change(()=>l.role=v),'Adaptive layer')),
        dial('Level',Math.round(l.volume*100),0,150,1,v=>l.volume=v/100,{unit:'%'}),
        dial('Octave',l.octave,-2,2,1,v=>l.octave=Math.round(v),{disabled:drums}),
        dial('Pan',Math.round(l.pan*100),-100,100,1,v=>l.pan=v/100),
        dial('Filter Hz',Math.round(l.filter),200,18000,10,v=>l.filter=v,{log:true,title:'Lower values soften the sound'}),
        dial('Echo',Math.round(l.echo*100),0,100,1,v=>l.echo=v/100,{unit:'%'}),
        dial('Room',Math.round(l.room*100),0,100,1,v=>l.room=v/100,{unit:'%'}),
        h('div',{class:'foot',style:{padding:'8px 0 0',border:0}},
          Object.assign(btn('Answer',()=>change(()=>{
            const first=l.notes.filter(n=>n.pattern===pattern()&&n.step<song.sig*4);
            if(!first.length)return;
            l.notes=l.notes.filter(n=>n.pattern!==pattern()||n.step<song.sig*4);
            l.notes.push(...first.map((n,i)=>({...n,step:n.step+song.sig*4,pitch:drums?n.pitch:first[first.length-i-1].pitch})));
          })),{title:'Mirror bar one into bar two, with the pitches reversed'}),
          Object.assign(btn('Clear lane',()=>change(()=>l.notes=l.notes.filter(n=>n.pattern!==pattern()))),{title:'Remove this instrument’s notes from pattern '+letter(pattern())}))),
      h('section',{},h('h3',{},h('span',{},'Tempo when used')),h('div',{class:'stack'},
        [[true,'Adopt song tempo','Retimes beat blocks to '+song.bpm+' BPM'],[false,'Fit to current level','Plays at '+levelBpm+' BPM']].map(([v,name,note])=>
          h('label',{class:'choice'},h('input',{type:'radio',name:'music-tempo','aria-label':name,checked:adopt===v,onchange:()=>{adopt=v;}}),h('span',{},name,h('small',{},note)))))));
    side.scrollTop=top;
  }
  // The piano roll centres its extra rows around the octave in view.
  const spare=n=>Math.max(0,Math.floor((n-13)/2));
  function range(){
    if(!detail||isDrum(current().voice))return [-36,36];
    const n=pitchRows().rows.length;return [-36+spare(n),49-n+spare(n)];
  }
  // Bring a pitch on screen: by whole octaves if they fit, else centred.
  function aim(pitch){
    view=clamp(Math.floor(pitch/12),-3,3,0)*12;
    if(!detail||isDrum(current().voice))return;
    const {rows}=pitchRows();
    if(!rows.includes(pitch))view=clamp(pitch-Math.floor(rows.length/2)+spare(rows.length),...range(),0);
  }
  // How many rows fit decides how much of the keyboard is on screen.
  function pitchRows(){
    const drums=isDrum(current().voice), strip=drums?8:song.tracks.some(t=>isDrum(t.voice))?3:0;
    const room=wrap.clientHeight-24;
    if(drums)return {rows:[],row:clamp(Math.floor(room/8),20,44,30)};
    if(detail){
      const n=clamp(Math.floor(room/21)-strip,7,61,13), low=clamp(view-spare(n),-36,49-n,0);
      return {rows:Array.from({length:n},(_,i)=>low+n-1-i),row:clamp(Math.floor(room/(n+strip)),19,30,21)};
    }
    const spans=clamp(Math.floor((room/27-strip)/5),1,3,1), low=clamp(Math.floor(view/12)-(spans>2?1:0),-3,4-spans,0);
    const rows=[];
    for(let o=low+spans-1;o>=low;o--)rows.push(...[9,7,4,2,0].map(n=>n+o*12));
    return {rows,row:clamp(Math.floor(room/(rows.length+strip)),24,44,30)};
  }
  function scrollPitch(d){
    const next=clamp(view+d,...range(),0);if(next===view)return;
    view=next;drawRoll();
  }
  function drawRoll(){
    const l=current(), drums=isDrum(l.voice), focus=focusKey(wrap), spot=focus&&document.activeElement.cell, left=wrap.scrollLeft, top=wrap.scrollTop;
    const drum=drums?track:song.tracks.findIndex(t=>isDrum(t.voice));
    const span=detail?1:2, cols=size()/span, {rows:pitches,row}=pitchRows();
    rowCount=pitches.length;
    const rows=pitches.map(p=>[track,p,pitchName(p)]);
    if(drum>=0)for(let i=(drums?8:3)-1;i>=0;i--)rows.push([drum,i,drumName(song.tracks[drum].voice,i)]);
    counter=h('span',{class:'count',role:'status'});finder=btn('',null);
    tools.replaceChildren(h('h3',{class:'which'},'Pattern '+letter(pattern())),
      h('div',{class:'seg',role:'group','aria-label':'Grid detail'},[[false,'Simple stamps'],[true,'Piano roll']].map(([v,name])=>{const b=btn(name,()=>{detail=v;draw();},detail===v?'on':'');b.setAttribute('aria-pressed',String(detail===v));return b;})),
      btn('Octave ↓',()=>{view=clamp(view-12,...range(),0);draw();},'',drums||view<=range()[0]),btn('Octave ↑',()=>{view=clamp(view+12,...range(),0);draw();},'',drums||view>=range()[1]),
      counter,finder);
    const grid=h('div',{class:'roll',style:{'--n':cols,'--w':(detail?540:480)+'px','--row':row+'px'}});
    grid.append(h('span',{class:'ruler'},'Beat'));
    for(let j=0;j<cols;j++){
      const step=j*span, mark=song.markers.find(m=>m.pattern===pattern()&&m.step>=step&&m.step<step+span);
      const el=h('span',{class:'ruler'+(step===song.sig*4?' mid':step%4===0?' beat':'')+(mark?' mark':'')},mark?'◆':step%4===0?1+Math.floor(step%(song.sig*4)/4):'');
      el.title=mark?mark.name:'Add a marker at step '+(step+1);
      el.onclick=()=>{point=mark?.step??step;tab='cue';draw();};
      grid.append(el);
    }
    cells=[];matrix=[];keys=[];
    rows.forEach(([i,pitch,name],y)=>{
      const black=name.includes('♯'), drumRow=isDrum(song.tracks[i].voice), first=drumRow&&y>0&&!drums&&rows[y-1][0]!==i;
      const shade=(black?' dark':'')+(!drumRow&&pitch%12===0?' root':'')+(first?' top':'');
      const strike=e=>{
        // A busy page hears of a press late. The press carries its own time, so go by that.
        const ago=(performance.now()-e.timeStamp)/1000, at=armed?run?.place16(ago>0&&ago<2?ago:0):null;
        audition(i,pitch);
        // Write the tap on the nearest step to what is heard, not the one before it: a tap a hair early belongs to the beat it aims at.
        if(at!=null){
          const whole=Math.round(at/span)*span, total=size()*song.order.length, spot=whole%total;
          const p=song.order[Math.floor(spot/size())], step=spot%size();
          if(song.tracks[i].notes.some(n=>n.pattern===p&&n.step===step&&n.pitch===pitch))return;
          remember();const n=place(i,pitch,step,span);n.pattern=p;run.played(whole,i,pitch);hear();refresh();soon();
        }
      };
      // Sound on the press itself: recording taps must not wait for the release.
      const key=btn(name,e=>{if(!e.detail)strike(e);},'key'+(black?' black':'')+(drumRow?' drum':'')+(first?' top':''));
      key.onpointerdown=e=>{if(e.button===0)strike(e);};
      key.dataset.f='key:'+i+':'+pitch;keys.push({el:key,i,pitch});
      grid.append(key);matrix[y]=[];
      for(let x=0;x<cols;x++){
        const step=x*span;
        const el=h('button',{type:'button',class:(step===song.sig*4?'mid':step%4===0?'beat':'')+shade,'aria-pressed':'false',
          'aria-label':name+' bar '+(step<song.sig*4?1:2)+' beat '+(1+(step%(song.sig*4))/4),tabindex:x===0&&y===0?0:-1});
        el.style.setProperty('--paint',paint[i%paint.length]);
        el.dataset.f='cell:'+i+':'+pitch+':'+step;
        const c={el,i,pitch,step,span,x,y};el.cell=c;matrix[y][x]=c;cells.push(c);grid.append(el);
      }
    });
    grid.append(playhead);
    wrap.replaceChildren(grid);wrap.scrollLeft=left;wrap.scrollTop=top;
    refresh();showPulse();
    // If the focused cell scrolled away, keep the cursor at its place on screen.
    if(focus&&!refocus(focus,wrap)&&spot)matrix[Math.min(spot.y,matrix.length-1)]?.[Math.min(spot.x,cols-1)]?.el.focus({preventScroll:true});
  }
  const cellOf=e=>e.target.closest?.('.roll > button')?.cell;
  wrap.oncontextmenu=e=>e.preventDefault();
  wrap.onpointerdown=e=>{const c=cellOf(e);if(c)press(c,e);};
  wrap.onpointerover=e=>{const c=cellOf(e);if(c&&drag&&e.buttons)cross(c);};
  wrap.onpointermove=e=>{const c=cellOf(e);if(c&&!drag)c.el.style.cursor=e.shiftKey?'move':endAt(c,e)?'ew-resize':'';};
  wrap.onkeydown=e=>{
    const c=cellOf(e);if(!c)return;
    const delta={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]}[e.key];
    if(delta){
      e.preventDefault();
      const next=matrix[c.y+delta[1]]?.[c.x+delta[0]];
      if(next)next.el.focus();
      return;
    }
    if(e.key===' '){e.preventDefault();audition(c.i,c.pitch);}
    if(['Delete','Backspace','Enter'].includes(e.key)){e.preventDefault();paintCell(c,e.key!=='Enter',e.key!=='Enter');release();}
  };
  let turn=0;
  wrap.addEventListener('wheel',e=>{
    if(drag||e.ctrlKey||e.shiftKey||!e.deltaY||isDrum(current().voice))return;
    // A grid taller than its frame scrolls to its edge first.
    if(e.deltaY<0?wrap.scrollTop>1:wrap.scrollTop+wrap.clientHeight<wrap.scrollHeight-1)return;
    e.preventDefault();turn+=e.deltaY*(e.deltaMode?30:1);
    const notch=detail?30:80;
    if(Math.abs(turn)<notch)return;
    const n=clamp(Math.trunc(turn/notch),-6,6,0);turn=0;
    scrollPitch(detail?-n:-12*Math.sign(n));
  },{passive:false});

  // Focus survives a redraw: each control is found again by its name.
  function focusKey(box){
    const el=document.activeElement;if(!box.contains(el))return null;
    return el.dataset.f?'f:'+el.dataset.f:[el.tagName,el.type,el.getAttribute('aria-label')||el.textContent].join('|');
  }
  function refocus(k,box){
    if(!k)return false;
    const el=[...box.querySelectorAll('button,input,select,[tabindex]')].find(el=>k===(el.dataset.f?'f:'+el.dataset.f:[el.tagName,el.type,el.getAttribute('aria-label')||el.textContent].join('|')));
    if(!el||el.disabled)return false;
    el.focus({preventScroll:true});return document.activeElement===el;
  }
  const inside=()=>root.contains(document.activeElement)&&document.activeElement!==root;
  function draw(){
    waiting=false;
    if(mapStop)stop();
    const focus=focusKey(root), lost=document.activeElement===document.body;
    say('');
    drawHeader();drawOrder();drawLanes();drawSide();
    const same=dock.dataset.tab===tab, top=dock.querySelector('.studio')?.scrollTop||0;
    dock.replaceChildren(...panel());dock.dataset.tab=tab;
    if(same&&tab)dock.querySelector('.studio').scrollTop=top;
    drawRoll();
    if((focus||lost)&&!inside()&&!refocus(focus,root))playButton.focus({preventScroll:true});
  }
  const resize=new ResizeObserver(()=>{if(root.isConnected&&!drag&&keys.length)drawRoll();});
  root.append(h('style',{},musicRoomStyles),sheet);document.body.append(root);
  const modal=openModal('music-room',{pointer:true,el:root,back:leave,close});
  root.addEventListener('pointerdown',()=>{held=true;},true);
  root.onkeydown=e=>{
    e.stopPropagation();
    if(e.target.matches('select,input:not([type=range],[type=checkbox],[type=radio])'))return;
    if(e.code==='KeyP'&&!e.ctrlKey&&!e.metaKey){e.preventDefault();playButton.click();}
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();if(e.shiftKey)redoButton.click();else undoButton.click();}
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='y'){e.preventDefault();redoButton.click();}
  };
  // Tab stays inside the room, from any control.
  root.addEventListener('keydown',e=>{
    if(e.key!=='Tab')return;
    const items=[...root.querySelectorAll('button:not(:disabled),input:not(:disabled),select,[tabindex="0"]')].filter(el=>el.tabIndex>=0&&el.getClientRects().length&&(el.type!=='radio'||el.checked));
    if((e.shiftKey&&e.target===items[0])||(!e.shiftKey&&e.target===items.at(-1))){e.preventDefault();items[e.shiftKey?items.length-1:0].focus();}
  },true);
  root.onkeyup=e=>e.stopPropagation();
  window.addEventListener('blur',stop);
  window.addEventListener('pointerup',release,true);
  window.addEventListener('pointercancel',release,true);
  draw();playButton.focus();resize.observe(wrap);
}
