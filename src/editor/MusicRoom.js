import {compileChart,tapNames} from '../audio/tapChart.js';
import {openHomeCabinet} from '../ui/arcade/home.js';
import {capturedCall} from '../audio/petCall.js';
import {musicMap} from './MusicMap.js';
import {h} from './dom.js';
import {openModal} from '../input/uiStack.js';
import {Batch,PatchParts,SetExt,SetSettings} from './History.js';
import {layerResponse} from '../audio/layerResponse.js';
import {warningSteps} from '../audio/beatPattern.js';
import {watchStudio} from '../core/studioBackdrop.js';
import {classicScore,isClassic} from '../audio/classicSong.js';
import {builtins,clockImpact} from './MusicEntry.js';
import {ROLES,WAVES,gainAt,scoreMidi,cleanScore,freshScore,DRUMS,pitchName,lane,remix,clamp,compileScore,publishScore} from '../audio/score.js';
import {importMidi} from '../audio/songFile.js';
import {songKey,trackReference,writableSongs} from '../audio/trackReference.js';
import {availableSongs} from './SongShelf.js';
import {inspectScore} from '../audio/scoreImport.js';
import {prepareProjectSong,renderWave,TRACKS,MUSIC_VOICES,previewScore,suppressScore} from '../audio/musicEngine.js';
import {mixer} from '../audio/core.js';
import {STEP_TICKS,stepTick,noteTicks,checkDuration,arrangementSize,makeId,MAX_NOTES,MAX_ONSETS,scoreSizeProblem} from '../audio/arrangement.js';
import {styles} from './music/MusicStyle.js';
import {makeRoll,SCALES} from './music/MusicRoll.js';
import {instrumentIcon} from './music/Icons.js';
import {gardenScore} from './music/GardenScore.js';
import {acceptGuide,answers,arrange,beatGuide,duration,guideNotes,meter,pasteNotes,setTick,transform,writeAnswer} from './music/NoteTools.js';

export {musicSection} from './MusicEntry.js';
const paint=['#5261c9','#ac3d6a','#0c796d','#b1530f','#7943b4','#1461a6'];
const names={marimba:'Toy marimba',vibes:'Humming lantern',sub:'Velvet bass',drum:'Tin drums',custom:'My synth'};
const label=v=>Object.hasOwn(names,v)?names[v]:v.replaceAll('_',' ').replace(/^./,c=>c.toUpperCase());
const btn=(name,click,cls='',disabled=false)=>h('button',{type:'button',class:cls,onclick:click,disabled},name);
const select=(choices,val,change,title)=>h('select',{'aria-label':title,onchange:e=>change(e.target.value)},
  choices.map(([id,name])=>h('option',{value:id,selected:String(id)===String(val)},name)));
const tag=(name,ctl)=>h('label',{},name,ctl);
const num=(name,val,min,max,step,fn)=>tag(name,h('input',{type:'number',value:val,min,max,step,
  'aria-label':name,style:{width:'76px'},onchange:e=>fn(clamp(e.target.value,min,max,val))}));
const check=(name,val,fn)=>tag(name,h('input',{type:'checkbox',checked:val,'aria-label':name,onchange:e=>fn(e.target.checked)}));
const line=(name,value,fn,max=32)=>tag(name,h('input',{type:'text',maxlength:max,'aria-label':name,value:value||'',
  style:{width:'136px'},onchange:e=>fn(e.target.value.trim())}));
const bar=(...parts)=>h('div',{class:'bar'},parts);
const letter=i=>String.fromCharCode(65+i);
const whole=n=>Math.round(n);
const emptyTune=old=>{let i=1;while(Object.hasOwn(old,'tune'+i))i++;return 'tune'+i};
const isSong=s=>s?.version===2;

export function openMusicRoom(ed,key,initialTab=''){
  if(document.getElementById('music-room'))return;
  const level=ed.store.getLevel();
  const old=writableSongs(level.ext?.songs)?{...level.ext?.songs}:{};
  const tempo=clockImpact(level,ed.registry);
  const {prerender}=layerResponse(level.ext?.music);
  const assigned=trackReference(level);
  let id=key||songKey(assigned);
  const legacy=id&&isClassic(old[id])?old[id]:null,sourceId=id;
  if(!id||!isSong(old[id]))id=emptyTune(old);
  let warning='';
  if(isSong(old[id])){
    try{prepareProjectSong(id,old[id])}catch(e){warning=e.message}
  }
  if(warning){
    warning+=' The original stays in the project. This is a new draft.';
    id=emptyTune(old);
  }
  const opened=id,original=JSON.stringify(old[opened]);
  let song=cleanScore(old[id]||freshScore());
  if(legacy){
    try{
      song=classicScore(legacy,sourceId);
      warning='Editing a copy of '+song.name+'. Save only keeps the original tune selected.';
    }catch(e){warning=e.message+' The original stays in the project. This is a new draft.'}
  }
  const missing=song.tracks.find(l=>!['custom','drum'].includes(l.voice)&&!MUSIC_VOICES.includes(l.voice));
  if(missing)warning='Patch '+missing.voice+' is unavailable. Toy marimba will play this lane.';
  let track=0,clip=0,oct=0,detail=false,tab=initialTab,simulate=false,adopt=!tempo.fit;
  let velocity=1,delay=0,point=0,sourceBar=0,cut='song',tail=true,lead=false,scope='song';
  let beatSource='',band='A',pending=null,fileMessage='',printing=false,recording=false;
  const testInputs={areas:Object.create(null)};
  const current=()=>song.tracks[track],pattern=()=>song.order[clip],size=()=>song.sig*8;
  const ui={selection:new Set(),selected:null,cursor:{step:0},tool:'paint',scale:'all',motion:true};
  const selectedLane=()=>song.tracks.findIndex(l=>l.notes.includes(ui.selected));
  const clearSelection=()=>{ui.selection.clear();ui.selected=null};
  const choose=n=>{clearSelection();if(n){ui.selected=n;ui.selection.add(n)}};
  const focusNote=n=>{
    choose(n);
    if(n){
      point=n.step;
      ui.cursor={step:n.step,pitch:n.pitch,i:selectedLane()};
      if(song.tracks[ui.cursor.i]?.voice!=='drum')oct=clamp(Math.floor(n.pitch/12),-3,3,0);
    }
  };
  const board=window.__tbGameBoard;
  const shelf=availableSongs(level,board);
  const draftKey='tb:scoreDraft:'+JSON.stringify([board?.currentGame?.()?.id||'',board?.editingLevel?.()||level.name,level.ext?.atlas?.current||'main',id]);
  let draftTimer,recovered,dirty=false,closed=false;
  try{recovered=JSON.parse(sessionStorage.getItem(draftKey))}catch{}
  function storeDraft(){
    if(!root.isConnected||!dirty)return;
    try{sessionStorage.setItem(draftKey,JSON.stringify({id,song:publishScore(song)}))}
    catch{notice('Draft recovery is unavailable. Save or export a file to keep this tune.')}
  }
  function queueDraft(){
    dirty=true;clearTimeout(draftTimer);
    draftTimer=setTimeout(storeDraft,420);
  }
  function clearDraft(){
    dirty=false;clearTimeout(draftTimer);recovered=null;
    try{sessionStorage.removeItem(draftKey)}catch{}
  }

  let rehearsal=null;
  let run=null,sound=null,mapStop=null,pulse=null,roll=null,undo=[],redo=[],copied=[];
  const previousFocus=document.activeElement;
  const root=h('div',{id:'music-room',role:'dialog','aria-modal':'true','aria-label':'Music Room'});
  const sheet=h('div',{class:'sheet motion'});
  const body=h('div',{class:'body'}),header=h('header',{class:'bar'});
  const error=h('div',{role:'status',class:'error'});
  const notice=message=>{error.textContent=message||''};
  const playButton=btn('▶ Play',()=>play(),'primary');
  const stopButton=btn('■ Stop',()=>stop());
  const count=h('output',{'aria-label':'Bar and beat'},'Bar 1 · 1');
  const undoButton=btn('Undo',()=>restore(undo,redo));
  const redoButton=btn('Redo',()=>restore(redo,undo));
  const cursorText=h('span',{class:'read-position','aria-live':'polite'});
  const status=h('span',{class:'summary-notes',role:'status'});
  const selectionText=h('span',{class:'link-count'});
  const load=h('span',{class:'layer-status'});
  const levelBar=h('i');
  const meterView=h('span',{class:'meter',role:'meter','aria-label':'Peak level',
    'aria-valuemin':0,'aria-valuemax':100,'aria-valuenow':0},levelBar);
  const releaseWorld=suppressScore(),releaseView=watchStudio(ed,root);

  const laneBar=h('i');
  const laneMeter=h('span',{class:'meter lane-meter',role:'meter','aria-label':'Selected lane level',
    'aria-valuemin':0,'aria-valuemax':100,'aria-valuenow':0},laneBar);
  function showMeter(view,bar,peak){
    const level=Math.min(100,Math.round(peak*125));
    bar.style.width=level+'%';
    bar.classList.toggle('hot',peak>.95);
    view.setAttribute('aria-valuenow',level);
  }
  function stop(){
    mapStop?.();run?.();sound?.();
    mapStop=run=sound=null;pulse=null;recording=false;
    count.textContent='Bar 1 · 1';
    playButton.classList.remove('running');
    roll?.pulse(-1);
    root.querySelector('.clip.live')?.classList.remove('live');
    root.querySelector('.record')?.classList.remove('on');
    load.textContent=meterView.title='';
    showMeter(meterView,levelBar,0);
    showMeter(laneMeter,laneBar,0);
  }
  function listen(source,options={}){
    stop();
    try{
      sound=previewScore(source,null,null,null,false,false,{...options,onEnd:()=>{sound=null}});
      if(!sound.stats){sound=null;notice('Audio is unavailable. Keep composing or export a file.');return}
      if(mixer.muted||!mixer.music)notice('Music is muted in Sound settings.');
    }catch(e){notice(e.message)}
  }
  function play(countIn=false){
    stop();notice('');
    try{
      const stats=compileScore(song);
      if(stats.peak>24)notice('Dense score · '+stats.peak+' note starts on the busiest step. '+
        (prerender?'Prerendering steady tones.':'Try Prerender locally in Level Settings → Layer response.'));
      if(mixer.muted||!mixer.music)notice('Music is muted in Sound settings.');
      run=previewScore(song,(index,pos)=>{
        pulse={...pos,index};
        count.textContent='Bar '+(1+Math.floor(index/(song.sig*4)))+' · '+(1+Math.floor(index/4)%song.sig);
        root.querySelector('.clip.live')?.classList.remove('live');
        root.querySelector('[data-clip="'+pos.clip+'"]')?.classList.add('live');
        roll?.pulse(pattern()===pos.pattern?pos.step:-1);
        const sample=run?.stats?.();
        if(sample){
          showMeter(meterView,levelBar,sample.peak);
          showMeter(laneMeter,laneBar,sample.lanePeak);
          const cache=sample.prerender;
          const detail=cache?.state==='ready'?cache.groups+' sounds prerendered':
            cache?.state==='warming'?'Rendering…':cache?.state==='live'?'Live layers only':
            cache?.state==='unavailable'?'Live synth · local rendering unavailable':'';
          meterView.title=sample.voices+' active and scheduled sources'+
            (cache?.bytes?' · '+(cache.bytes/1048576).toFixed(1)+' MB rendered':'');
          const late=sample.missed>0?sample.missed+(sample.missed===1?' missed note':' missed notes'):'';
          const label=[detail,late].filter(Boolean).join(' · ');
          if(label!==load.textContent){
            load.textContent=label;load.classList.toggle('busy',!!late);
            load.title=late?'The synth fell behind. Try fewer simultaneous notes or prerendering.':meterView.title;
          }
        }
      },null,simulate?testInputs:null,countIn,false,{
        clip:scope==='clip'?clip:scope==='loop'?'loop':null,once:scope==='once',
        meters:true,prerender,onEnd:()=>{if(run){run=null;playButton.classList.remove('running');recording=false}}
      });
      if(!run.stats){notice('Audio is unavailable. You can keep composing and export the song.');run=null;return}
      run.meter?.(track);
      if(countIn)count.textContent='Counting in…';
      playButton.classList.add('running');
    }catch(e){notice(e.message)}
  }
  function audition(i,pitch){
    sound?.();
    sound=previewScore(song,null,{i,pitch,velocity,length:3},null,false,false,{onEnd:()=>{sound=null}});
    if(!sound.stats)sound=null;
  }

  // An ordinary stroke stores the affected pattern only, in original array
  // order. Structural edits use a full snapshot. Both share one Undo stack.
  function snapshot(notes=null){
    const state={track,clip,id,oct,point,notes};
    if(notes===null)state.song=structuredClone(song);
    else state.saved=song.tracks.map(l=>l.notes.flatMap((n,i)=>n.pattern===notes?[[i,{...n}]]:[]));
    return state;
  }
  function applySnapshot(entry){
    ({track,clip,id,oct,point}=entry);
    if(entry.song)song=entry.song;
    else song.tracks.forEach((l,i)=>{
      l.notes=l.notes.filter(n=>n.pattern!==entry.notes);
      for(const [at,n] of entry.saved[i])l.notes.splice(at,0,n);
    });
    clearSelection();ui.cursor={step:point};
  }
  function remember(notes=null){
    notice('');queueDraft();undo.push(snapshot(notes));
    if(undo.length>64)undo.shift();
    redo=[];undoButton.disabled=false;redoButton.disabled=true;
  }
  function restore(from,to){
    if(!from.length)return;
    stop();notice('');
    const entry=from.pop();
    to.push(snapshot(entry.notes));applySnapshot(entry);queueDraft();draw();
  }
  function change(fn,notes=null,keep=false){
    const previous=redo;
    remember(notes);
    try{
      fn();
      checkDuration(song);
    }catch(e){
      applySnapshot(undo.pop());redo=previous;draw();notice(e.message);
      return false;
    }
    if(!keep)clearSelection();
    if(run&&notes!==null)refreshNotes();
    else if(run)play();
    draw();
    return true;
  }
  function refreshNotes(){
    queueDraft();
    try{run?.editNotes?.(song)}catch(e){stop();notice(e.message)}
  }
  function close(){
    if(closed)return;
    rehearsal?.();rehearsal=null;
    closed=true;clearDraft();stop();releaseWorld();releaseView();
    modal.close();root.remove();
    window.removeEventListener('blur',blur);
    window.removeEventListener('pagehide',storeDraft);
    window.removeEventListener('pointerup',release,true);
    window.removeEventListener('pointercancel',release,true);
    previousFocus?.focus?.({preventScroll:true});
  }
  function save(use){
    let score;
    try{score=publishScore(inspectScore(song,MUSIC_VOICES).score)}catch(e){notice(e.message);return}
    if(ed.store.getLevel()!==level){
      notice('The level changed. Use Share to export this draft and reopen the right level.');
      return;
    }
    const before=level.ext?.songs;
    if(!writableSongs(before)){
      notice('The existing song collection uses a different format. Use Share to export this draft.');
      return;
    }
    // A file import or a board operation may have supplied another song
    // since the drawer opened. Merge the latest collection and give a new
    // key to the draft if the intended slot now holds somebody else's work.
    const conflict=before&&Object.hasOwn(before,id)&&
      (id!==opened||JSON.stringify(before[id])!==original);
    if(conflict)id=emptyTune(before);
    const after={...before,[id]:score};
    const patch=use?{music:true,musicTrack:'song:'+id}:{};
    const clock=clockImpact(level,ed.registry);
    if(use||trackReference(level)==='song:'+id){
      if(adopt)Object.assign(patch,{bpm:song.bpm,timeSig:song.sig,swing:song.swing});
      else Object.assign(patch,{bpm:clock.bpm,timeSig:clock.sig});
    }
    const prev=Object.fromEntries(Object.keys(patch).map(k=>[k,level.settings?.[k]]));
    const commands=[new SetExt('songs',before,after),new SetSettings(prev,patch)];
    if(adopt&&patch.bpm&&clock.conductors.length){
      const rows=clock.conductors.map(p=>({id:p.id,patch:{props:p.props}}));
      const next=clock.conductors.map(p=>({id:p.id,patch:{props:{...p.props,bpm:patch.bpm}}}));
      commands.push(new PatchParts(rows,next));
    }
    ed.history.push(new Batch(commands,'Music · '+song.name));
    close();ed.ui?.toast?.((conflict?'The original changed. Saved a separate copy as ':'Saved ')+
      'song:'+id+' · '+song.name,'good');
  }
  function newSong(){
    stop();change(()=>{id=emptyTune(old);song=cleanScore(freshScore());track=clip=oct=point=0;detail=false;tab=''});
  }
  function place(i,pitch,step,length,p=pattern()){
    const dest=song.tracks[i];
    if(dest.notes.length>=MAX_NOTES){notice('A lane holds up to 4,096 notes.');return null}
    let starts=0;
    for(const t of song.tracks)for(const n of t.notes)if(n.pattern===p&&n.step===step)starts++;
    if(starts>=MAX_ONSETS){notice('Spread the chord over more than one step.');return null}
    point=step;
    const note={pattern:p,pitch,step,length,velocity,delay};
    dest.notes.push(note);return note;
  }
  function release(){roll?.release()}
  function blur(){release();stop();storeDraft()}
  function record(i,pitch,span){
    audition(i,pitch);
    if(!recording||!pulse)return;
    const step=Math.floor(pulse.step/span)*span;
    remember(pulse.pattern);
    place(i,pitch,step,span,pulse.pattern);refreshNotes();roll.refresh();
  }
  function updateSelection(){
    const n=ui.selection.size;
    selectionText.textContent=n?n+' selected':'';
  }
  function summary(n,hidden){
    status.textContent=n+(n===1?' note':' notes')+' on this lane';
    if(hidden.length){
      const note=hidden[0];
      if(note.step>=size())status.append(' · Switch to 4/4 for '+hidden.length+' hidden notes.');
      else status.append(btn('Find hidden notes ('+hidden.length+')',()=>{
        detail=true;focusNote(note);draw(true);
      }));
    }
    updateSelection();
  }
  function changeClip(action,arg){
    change(()=>{clip=arrange(song,clip,action,arg)});
  }
  function chosen(){
    return ui.selection.size?[...ui.selection]:current().notes.filter(n=>n.pattern===pattern());
  }
  function edit(action,arg){
    const targets=chosen();
    if(!targets.length){notice('Select at least one note first.');return}
    const instrument=song.tracks.find(l=>l.notes.includes(targets[0]));
    change(()=>transform(targets,action,arg,size(),instrument?.voice==='drum'),pattern(),true);
  }
  function command(action,cell=ui.cursor){
    const instrument=song.tracks[cell.i??track];
    if(action==='all'){
      ui.selection=new Set(instrument.notes.filter(n=>n.pattern===pattern()));
      ui.selected=[...ui.selection][0]??null;
      roll.refresh();updateSelection();if(tab==='tools')draw();return;
    }
    if(action==='delete'){
      if(!ui.selection.size)return;
      change(()=>{for(const l of song.tracks)l.notes=l.notes.filter(n=>!ui.selection.has(n))},pattern());
      return;
    }
    if(action==='copy'||action==='repeat'){
      copied=chosen().map(n=>({...n}));
      if(!copied.length){notice('Select notes to copy.');return}
      if(action==='copy'){if(tab==='tools')draw();notice('Copied '+copied.length+' notes. Move to a new step and paste.');return}
    }
    if(!copied.length){notice('Copy some notes first.');return}
    const at=action==='repeat'?Math.ceil(Math.max(...copied.map(n=>n.step+n.delay+n.length))):cell.step;
    change(()=>{
      const phrase=pasteNotes(copied,at,pattern(),instrument,size());
      ui.selection=new Set(phrase);ui.selected=phrase[0];
    },pattern(),true);
  }
  function show(which){
    tab=tab===which?'':which;
    draw();
    if(tab)body.querySelector('.studio')?.scrollIntoView({block:'nearest'});
  }


  function download(data,ext,type,title=song.name){
    const url=URL.createObjectURL(new Blob([data],{type}));
    const a=h('a',{href:url,download:(title.replace(/[^a-z0-9_-]+/gi,'-')||'Tune')+ext});
    a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);
  }
  let reading=0;
  async function loadFile(file,midi=false){
    if(!file)return;
    const ticket=++reading;
    stop();pending=null;fileMessage='Reading '+file.name+'…';
    try{
      if(file.size>8000000)throw Error('Song exceeds 8 MB.');
      const result=midi?importMidi(await file.arrayBuffer(),file.name.replace(/\.midi?$/i,'')):
        inspectScore(JSON.parse(await file.text()),MUSIC_VOICES);
      if(ticket!==reading||closed)return;
      pending=result;fileMessage='';
    }catch(e){
      if(ticket!==reading||closed)return;
      fileMessage='Cannot import. '+e.message;
    }
    draw();body.querySelector('.pending')?.scrollIntoView({block:'nearest'});
  }
  function takeScore(data,copy=false){
    stop();
    change(()=>{
      const problem=scoreSizeProblem(data);
      if(problem)throw Error(problem);
      if(copy)id=emptyTune(old);
      song=cleanScore(data);
      clip=track=point=0;detail=true;scope='song';
      ui.cursor={step:0};
      oct=clamp(Math.floor((song.tracks[0]?.notes[0]?.pitch||0)/12),-3,3,0);
      pending=null;fileMessage='Loaded '+song.name+' · Undo restores the previous draft.';
    });
  }
  async function printWave(){
    if(printing)return;
    stop();printing=true;fileMessage='Rendering stereo audio on this device…';draw();
    const title=song.name+(cut==='clip'?'-'+letter(pattern()):cut==='loop'?'-loop':'');
    try{
      const bytes=await renderWave(song,{
        clip:cut==='clip'?clip:cut==='loop'?'loop':null,inputs:simulate?structuredClone(testInputs):null,tail
      });
      if(root.isConnected)download(bytes,'.wav','audio/wav',title);
      fileMessage='Rendered '+((bytes.length-44)/176400).toFixed(2)+' seconds of stereo WAV.';
    }catch(e){fileMessage='Could not render. '+e.message}
    finally{printing=false;if(root.isConnected)draw()}
  }
  function exportSong(midi){
    try{
      const score=inspectScore(song,MUSIC_VOICES).score;
      if(midi)download(scoreMidi(score),'.mid','audio/midi');
      else download(JSON.stringify(publishScore(score)),'.toybox-song.json','application/json');
    }catch(e){notice(e.message)}
  }

  const patchKey='toybox.synths.v1';
  function patches(){
    try{
      const data=JSON.parse(localStorage.getItem(patchKey)||'[]');
      return Array.isArray(data)?data.filter(p=>p?.id&&typeof p.name==='string'&&p.patch):[];
    }catch{return []}
  }
  const patchFields=['shape','attack','release','vibrato','detune','filter','noise'];
  function synthPatch(l){
    return Object.fromEntries(patchFields.map(k=>[k,l[k]??0]));
  }
  function keepPatch(name){
    const entries=patches(),title=name.trim()||'New sound';
    if(entries.length>=40){notice('This browser already has 40 patches. Remove one to make room.');return}
    entries.push({id:makeId('patch',entries),name:title,patch:synthPatch(current())});
    try{localStorage.setItem(patchKey,JSON.stringify(entries));draw();notice('Saved '+title+' in this browser.')}
    catch{notice('No room for another patch in this browser. The sound is included in your song.')}
  }
  function removePatch(id){
    try{localStorage.setItem(patchKey,JSON.stringify(patches().filter(p=>p.id!==id)));draw()}
    catch{notice('Could not update the browser patch list.')}
  }

  function panel(){
    const l=current(),p=pattern();
    const row=bar(),sub=h('div',{class:'studio'});
    row.classList.add('panels');
    const tabs=[['arrange','Clips & loop'],['tools','Edit notes'],['events','Note list'],['answer','Make an answer'],
      ['voice','Synth'],['gain','Automation'],['cue','Markers & signals'],['beats','Beat blocks'],
      ['test','Layer test'],['map','Zone map'],['shelf','Song shelf'],['file','Share']];
    for(const [id,title] of tabs){
      const b=btn(title,()=>show(id),tab===id?'on':'');
      b.setAttribute('aria-expanded',String(tab===id));
      row.append(b);
    }
    const tip=text=>sub.append(h('p',{class:'hint'},text));
    point=Math.min(point,size()-1);
    const which=num('Step',point+1,1,size(),1,v=>{point=whole(v)-1;draw()});
    const times=song.order.filter(x=>x===p).length;
    if(tab==='arrange'){
      const c=song.clips[clip],start=c.start,end=c.start+c.length;
      const list=song.clips.map((c,i)=>[c.id,(i+1)+' · '+letter(song.order[i])]);
      const adjust=fn=>change(()=>{fn(c);checkDuration(song)});
      const bound=(key,id)=>change(()=>{
        const pair=song.loop||{from:song.clips[0].id,to:song.clips.at(-1).id};
        pair[key]=id;
        if(song.clips.findIndex(c=>c.id===pair.from)>song.clips.findIndex(c=>c.id===pair.to)){
          if(key==='from')pair.to=id;else pair.from=id;
        }
        song.loop=pair;
      });
      sub.append(h('h3',{},'Clip '+(clip+1)+' · '+letter(p)+' · '+times+' linked '+(times===1?'clip':'clips')),
        bar(num('First step',start+1,1,end,1,v=>adjust(c=>{c.start=whole(v)-1;c.length=end-c.start})),
          num('Last step',end,start+1,size(),1,v=>adjust(c=>c.length=whole(v)-start)),
          num('Repeats',c.repeat,1,32,1,v=>adjust(c=>c.repeat=whole(v))),
          num('Transpose',c.transpose,-24,24,1,v=>adjust(c=>c.transpose=whole(v))),
          btn('Reset clip',()=>adjust(c=>Object.assign(c,{start:0,length:size(),repeat:1,transpose:0})))),
        bar(btn('Move earlier',()=>changeClip('move',-1),'',clip===0),
          btn('Move later',()=>changeClip('move',1),'',clip===song.clips.length-1),
          which,btn('Split before step',()=>changeClip('split',point),'',c.repeat!==1||song.order.length>=32)),
        bar(tag('Loop from',select(list,song.loop?.from||list[0][0],v=>bound('from',v),'Loop from')),
          tag('Through',select(list,song.loop?.to||list.at(-1)[0],v=>bound('to',v),'Loop through')),
          btn('Loop all',()=>change(()=>delete song.loop),'',!song.loop),
          btn('Listen to loop',()=>{scope='loop';play();draw()}),
          btn('Hear ending',()=>{scope='once';play();draw()})));
      const bars=arrangementSize(song)/(song.sig*4);
      tip(+bars.toFixed(2)+' of 64 bars. Clip trim, repeat and transpose affect this occurrence only. Link shares notes, cues and automation. Unlink makes an independent pattern with the current sound.');
      tip('A loop plays earlier clips once as an intro. Following clips are an ending for Play once and whole-song exports. A named cue can take a new section into a zone.');
    }
    if(tab==='cue'){
      const markers=song.markers.filter(m=>m.pattern===p).sort((a,b)=>a.step-b.step);
      const m=markers.find(m=>m.step===point);
      const name=h('input',{type:'text',value:m?.name||'Chime',maxlength:32,'aria-label':'Marker name',style:{width:'130px'}});
      const channel=select([['','No signal'],...Array.from('ABCDEFGH',c=>[c,'Pulse '+c])],m?.channel||'',()=>{},'Output signal');
      const remove=()=>{song.markers=song.markers.filter(x=>x!==m)};
      sub.append(bar(which,name,channel,btn(m?'Update':'Add marker',()=>change(()=>{
        remove();song.markers.push({id:m?.id||makeId('cue',song.markers),pattern:p,step:point,name:name.value.trim()||'Chime',channel:channel.value});
      }),'primary'),btn('Remove marker',()=>change(remove),'',!m)),bar(markers.map(x=>btn((x.step+1)+' · '+x.name+(x.channel?' → '+x.channel:''),()=>{point=x.step;draw()},x===m?'on':''))));
      tip('Press M in the grid to mark a step. The level theme fires music rules and optional signals every loop, even on mute. A preview never fires rules.');
      const cues=compileScore(song).cues;
      if(cues.length)sub.append(h('div',{class:'readout'},cues.map(({index,marker})=>h('span',{},
        marker.name+' · '+(index*15/song.bpm).toFixed(2)+' s · '+(marker.channel?'pulse '+marker.channel:'cue only')))));
    }
    if(tab==='gain'){
      const points=l.gainMap.filter(m=>m.pattern===p);
      const m=points.find(m=>m.step===point);
      const value=h('input',{type:'number',min:0,max:150,value:Math.round(gainAt(points,point)*100),'aria-label':'Point level %',style:{width:'78px'}});
      const remove=()=>l.gainMap=l.gainMap.filter(x=>x!==m);
      sub.append(bar(which,tag('Level %',value),btn('Set point',()=>change(()=>{remove();l.gainMap.push({pattern:p,step:point,value:clamp(+value.value/100,0,1.5,1)});l.gainMap.sort((a,b)=>a.step-b.step)}),'primary'),
        btn('Remove point',()=>change(remove),'',!m)),h('div',{class:'curve'},Array.from({length:size()},(_,step)=>{
          const gain=gainAt(points,step);
          const b=btn(String(step+1),()=>{point=step;draw()},point===step?'on':'');
          b.style.height=(20+gain*30)+'px';b.title=Math.round(gain*100)+'%';
          b.setAttribute('aria-label','Step '+(step+1)+' at '+b.title);
          if(points.some(n=>n.step===step))b.style.borderColor='#028d76';
          return b;
        })));
      tip('Volume is interpolated at each note onset. Linked copies share the same curve.');
    }
    if(tab==='voice'){
      if(l.voice==='drum'){
        sub.append(bar(DRUMS.map((name,i)=>tag('Pad '+(i+1),select(DRUMS.map((s,j)=>[j,s]),l.pads?.[i]??i,v=>{
          change(()=>{l.pads??=DRUMS.map((_,k)=>k);l.pads[i]=+v});audition(track,i);
        },'Pad '+(i+1))))),btn('Reset pads',()=>change(()=>delete l.pads)));
        tip('The mapping travels with the lane. It changes the sound of each pad throughout the song.');
      }else{
        const update=fn=>{change(()=>{l.voice='custom';fn()});audition(track,0)};
        const entries=patches();
        const saved=select([['','Select a saved patch…'],...entries.map(p=>[p.id,p.name])],'',()=>{},'Saved patches');
        const title=h('input',{'aria-label':'Patch name',maxlength:32,type:'text',value:l.title||'New sound',style:{width:'135px'}});
        sub.append(bar(tag('Wave',select(WAVES.map(v=>[v,label(v)]),l.shape,v=>update(()=>l.shape=v),'Waveform')),
          num('Noise %',whole((l.noise||0)*100),0,100,1,v=>update(()=>l.noise=v/100)),
          num('Attack ms',whole(l.attack*1000),2,800,5,v=>update(()=>l.attack=v/1000)),
          num('Tail ms',whole(l.release*1000),10,2000,10,v=>update(()=>l.release=v/1000)),
          num('Vibrato',l.vibrato,0,3,.1,v=>update(()=>l.vibrato=v)),
          num('Cents',l.detune,-100,100,1,v=>update(()=>l.detune=v)),btn('Use synth',()=>update(()=>{}),'primary')),
          bar(title,btn('Save patch',()=>keepPatch(title.value),'',l.voice!=='custom'),saved,
            btn('Apply patch',()=>{
              const entry=entries.find(p=>p.id===saved.value);if(!entry)return;
              const clean=cleanScore({tracks:[entry.patch]}).tracks[0];
              update(()=>Object.assign(l,synthPatch(clean)));
            },'',!entries.length),
            btn('Remove preset',()=>{if(saved.value)removePatch(saved.value)},'',!entries.length)));
        tip('The song stores the actual sound. Presets stay in this browser. Use the note controls to slide the pitch of a synth note.');
      }
    }


    if(tab==='map'){
      sub.append(musicMap(ed,level,id,song,end=>{stop();mapStop=end;playButton.classList.add('running')},tempo));
    }
    if(tab==='test'){
      const apply=(key,t,container=testInputs)=>tag(t,h('input',{type:'range',min:0,max:100,
        'aria-label':'Preview '+t,value:(container[key]||0)*100,oninput:e=>{
          container[key]=+e.target.value/100;
          if(!simulate||!run){simulate=true;play();mode.textContent='Hear all layers';mode.classList.add('on')}
        }}));
      const mode=btn(simulate?'Hear all layers':'Simulate gameplay',()=>{simulate=!simulate;play();draw()},simulate?'on':'');
      const baseline=['speed','danger','water','night','intensity'];
      const layers=ROLES.slice(1).filter(([r])=>r!=='area'&&(baseline.includes(r)||song.tracks.some(l=>l.role===r)));
      const area=new Set(song.tracks.filter(x=>x.role==='area').map(x=>x.layer||'Garden'));
      sub.append(bar(mode,layers.map(([key,t])=>apply(key,t)),[...area].map(key=>apply(key,key,testInputs.areas))));
      tip('Set Play with to hear a lane react. The sliders affect previews and WAV exports. They never move the player or change a save.');
    }
    if(tab==='tools'){
      const canPitch=l.voice!=='drum';
      const insert=(what,offsets)=>{
        const anchor=ui.selected&&l.notes.includes(ui.selected)?ui.selected:ui.cursor;
        const t=anchor.length?stepTick(anchor):point*STEP_TICKS;
        const pitch=anchor.i==null||anchor.i===track?anchor.pitch:0;
        change(()=>{
          const items=[];
          for(const [off,delta] of offsets){
            if(pitch+delta>48)throw Error('Start lower for that chord.');
            if(t+off>=size()*STEP_TICKS)throw Error('Move the cursor earlier to fit this figure.');
            let n=l.notes.find(n=>n.pattern===p&&stepTick(n)===t+off&&n.pitch===pitch+delta);
            if(!n){
              n=place(track,pitch+delta,Math.floor((t+off)/STEP_TICKS),anchor.length||2);
              if(!n)throw Error('This lane or step is full.');
              setTick(n,t+off,size());
            }
            if(what==='triplet')duration(n,160);
            items.push(n);
          }
          ui.selection=new Set(items);ui.selected=items[0];
        },p,true);
      };
      sub.append(bar(btn('Select lane',()=>command('all',{i:track})),btn('Clear selection',()=>{choose(null);draw()}),
        btn('Copy',()=>command('copy')),btn('Paste',()=>command('paste',{i:track,step:point}),'',!copied.length),
        btn('Repeat phrase',()=>command('repeat',{i:track})),btn('Delete selection',()=>command('delete'),'',!ui.selection.size)),
        bar(btn('Pitch −1',()=>edit('transpose',-1),'',!canPitch),btn('Pitch +1',()=>edit('transpose',1),'',!canPitch),
          btn('Invert',()=>edit('invert'),'',!canPitch),btn('Reverse',()=>edit('reverse')),
          btn('Earlier',()=>edit('nudge',-15)),btn('Later',()=>edit('nudge',15)),
          btn('Softer',()=>edit('velocity',-.1)),btn('Louder',()=>edit('velocity',.1)),
          btn('Shorten',()=>edit('gate',.75)),btn('Lengthen',()=>edit('gate',4/3))),
        bar(which,btn('Major chord',()=>insert('chord',[[0,0],[0,4],[0,7]]),'',!canPitch),
          btn('Minor chord',()=>insert('chord',[[0,0],[0,3],[0,7]]),'',!canPitch),
          btn('Triplet',()=>insert('triplet',[[0,0],[160,0],[320,0]])),
          btn('Snap eighths',()=>edit('quantize',240)),btn('Snap sixteenths',()=>edit('quantize',120)),
          btn('Snap triplets',()=>edit('quantize',160))),
        bar(btn('Clear pattern lane',()=>change(()=>l.notes=l.notes.filter(n=>n.pattern!==p),p)),
          btn('Remove lane',()=>change(()=>{if(song.tapLane===l.id)delete song.tapLane;song.tracks.splice(track,1);track=Math.max(0,track-1)}),'',song.tracks.length<2)));
      tip('Edits apply to selected notes or, with no selection, this lane in '+letter(p)+'. Chords and triplets start at the last selected note or cursor. Earlier and Later move by 15 ticks. A beat has 480 ticks. Remove lane affects every pattern.');
    }
    if(tab==='events'){
      const notes=l.notes.filter(n=>n.pattern===p).sort((a,b)=>stepTick(a)-stepTick(b)||a.pitch-b.pitch);
      const pageSize=80;
      const last=Math.max(0,Math.ceil(notes.length/pageSize)-1);
      const selected=notes.indexOf(ui.selected);
      const page=Math.min(last,ui.page??(selected<0?0:Math.floor(selected/pageSize)));
      const move=delta=>{ui.page=page+delta;draw()};
      if(last)sub.append(bar(btn('Previous notes',()=>move(-1),'',!page),h('span',{},'Page '+(page+1)+' / '+(last+1)),
        btn('More notes',()=>move(1),'',page===last)));
      sub.append(h('div',{class:'readout'},notes.slice(page*pageSize,(page+1)*pageSize).map(n=>btn(
        (l.voice==='drum'?DRUMS[(n.pitch%8+8)%8]:pitchName(n.pitch))+' · Step '+(n.step+1)+' + '+whole(n.delay*STEP_TICKS)+' ticks · '+
        noteTicks(n)+' ticks long · '+whole(100*n.velocity)+'% level'+(n.step+n.delay+n.length>size()?' · tied':'')+(n.slide?' · slide '+n.slide:''),
        ()=>{focusNote(n);detail=true;audition(track,n.pitch);draw()},ui.selection.has(n)?'on':''))));
      if(selected>=0)sub.append(bar(btn('Go to note',()=>{draw(true);root.querySelector('.cursor')?.scrollIntoView({block:'nearest',inline:'nearest'})}),
        btn('Delete selected note',()=>command('delete'))));
      tip(notes.length?'Choose a note to hear it and edit its velocity, delay and length above.':'This instrument has no notes in the selected pattern.');
    }
    if(tab==='answer'){
      const list=answers(l,p,song.sig,sourceBar);
      const preview=edit=>{
        try{
          const trial=structuredClone(song);
          edit(trial);listen(trial,{clip});
        }catch(e){notice(e.message)}
      };
      const phrase=(notes,ghost=false)=>{
        const low=Math.min(...notes.map(n=>n.pitch)),high=Math.max(...notes.map(n=>n.pitch));
        return h('div',{class:'phrase','aria-hidden':'true'},notes.map(n=>h('i',{class:ghost?'guide':'',style:{
          left:(100*(n.step+n.delay)/size())+'%',width:(100*Math.min(n.length,size()-n.step-n.delay)/size())+'%',
          bottom:(8+74*(n.pitch-low)/Math.max(high-low,1))+'%','--paint':paint[track%paint.length]
        }})));
      };
      sub.append(bar(tag('Use',select([['0','First bar'],['1','Last bar']],sourceBar,v=>{sourceBar=+v;draw()},'Source bar')),
        h('span',{},'Answer replaces bar '+(2-sourceBar)+' on '+(l.title||label(l.voice))+' · '+times+' linked '+(times===1?'clip':'clips'))));
      if(list.length){
        sub.append(h('div',{class:'answers'},list.map(a=>{
          const write=s=>writeAnswer(s,track,p,sourceBar,a);
          return h('div',{class:'answer'},a.title,phrase([...a.notes,...a.fill||[]]),
            bar(btn('Listen',()=>preview(write)),btn('Keep',()=>change(()=>write(song)),'primary')));
        })));
        tip('Listen leaves the draft intact. Keep writes ordinary notes. Make room for drums also adds a fill to a drum lane.');
      }else tip('Paint a few notes in the source bar to hear three answers.');
      if(l.voice!=='drum'&&l.notes.some(n=>n.pattern===p)){
        const guides=guideNotes(l,p,song.sig);
        sub.append(h('h4',{},'Bass & chord suggestions'),
          phrase(guides.flatMap(g=>g.notes),true),
          h('div',{class:'readout'},guides.map(g=>bar(
            btn('Hear '+g.kind.toLowerCase()+' · step '+(g.notes[0].step+1),()=>preview(s=>acceptGuide(s,g))),
            btn('Add '+g.notes.map(n=>pitchName(n.pitch)).join(' '),()=>change(()=>{
              if(!acceptGuide(song,g))throw Error('Those notes are already in this pattern.');
            }))))));
        tip('Add any suggestion on its own. Bass uses Velvet bass and chords use Electric piano. Closing this panel hides the guide.');
      }
    }

    if(tab==='beats'){
      sub.append(h('h3',{},'Beat Tapper'),
        tag('Rhythm lane',select([['','Off'],...song.tracks.map((lane,i)=>[lane.id,
          (i+1)+' · '+(lane.title||label(lane.voice))])],song.tapLane||'',value=>change(()=>{
            if(value)song.tapLane=value;else delete song.tapLane;
          }),'Beat Tapper lane')));
      if(song.tapLane){
        try{
          const chart=compileChart(song);
          sub.append(bar(h('span',{},chart.notes.length+' taps · '+chart.bpm+' BPM · '+Math.ceil(chart.end)+' s'),
            btn('Rehearse at 75%',()=>{
              stop();
              rehearsal=openHomeCabinet({level:{ext:{songs:{preview:song}}}},
                {song:'song:preview',practiceOnly:true,practicePercent:75,onClose:()=>{
                  rehearsal=null;
                  body.querySelector('[aria-label="Beat Tapper lane"]')?.focus({preventScroll:true});
                }});
              if(!rehearsal)notice('Cannot open the cabinet here.');
            })));
          tip('A perfect streak earns '+chart.maximum+' points. Set cabinet goals up to this score.');
          tip('First taps · '+chart.notes.slice(0,12).map(n=>tapNames[n.lane]).join(' · '));
        }catch(e){sub.append(h('p',{class:'watch'},e.message))}
      }
      tip('Kick, Snare and Hat map to Left, Jump and Right. Melodic lanes cycle through the three buttons starting from C. A muted lane can still drive a cabinet. Save the song, then select it on a Beat Tapper.');
      sub.append(h('h3',{},'Course guide'));
      const part=beatPart();
      const choices=beatParts.map((x,i)=>[x.id,(i+1)+' · '+(x.props?.name||ed.registry?.getDef?.(x.type)?.label||x.type.slice(8))]);
      if(!part&&!choices.length)tip('Add Carnival Beat Blocks, Challenge beat blocks, timed spikes or a timed flame to the level.');
      if(choices.length){
        sub.append(bar(tag('Beat guide',select([['','Off'],...choices],beatSource,v=>{beatSource=v;draw()},'Beat guide')),
          part?.type==='carni_beat_blocks'?tag('Set',select([['A','Crimson A'],['B','Teal B']],band,v=>{band=v;draw()},'Carnival beat set')):null,
          btn('Copy rhythm to drums',()=>addBeats(false),'',!part),
          btn('Add warning bells',()=>addBeats(true),'',!part)));
        if(part){
          const blocks=Array.from({length:size()},(_,i)=>i);
          sub.append(h('div',{class:'guide-steps'},blocks.map(step=>h('span',{class:bellAt(step)?'bell':atBeat(step)?'on':'',
            title:'Step '+(step+1)+(bellAt(step)?' · warning':atBeat(step)?' · active':' · quiet')},
            bellAt(step)?'♪':step%4===0?1+Math.floor(step/4):'·'))));
          const lead=warningSteps(part.props);
          tip('Green marks active steps. Amber marks a bell '+['','¼','½','¾','1'][lead]+' beat before each new interval. This guide follows the first pass of the clip. Check uneven repeats and pickups in Play.');
          if(part.props?.chime)tip('This hazard also plays its own chime. Turn Warning chime off on the part to use bells alone.');
          tip('Copied notes are sound only. To trigger gameplay, add a specific marker and choose a signal.');
        }
      }
    }
    if(tab==='shelf'){
      const call=capturedCall();
      const entries=[...(call?[{label:'Captured starter · '+call.name,score:call}]:[]),
        {label:'Example · Clockwork Garden',score:gardenScore()},
        ...Object.entries(old).filter(([,s])=>isSong(s)).map(([k,score])=>({label:'Here · '+score.name+' · '+k,score})),...shelf];
      sub.append(h('div',{class:'readout'},entries.map(({label,score})=>bar(
        btn('Listen',()=>listen(score)),btn('Copy · '+label,()=>takeScore(score,true))))));
      for(const [id,oldSong] of Object.entries(old))if(isClassic(oldSong)){
        const copy=play=>{
          try{
            const q=classicScore(oldSong,id);
            if(play)listen(q);
            else takeScore(q,true);
          }catch(e){notice(e.message)}
        };
        sub.querySelector('.readout').append(bar(btn('Listen',()=>copy(true)),
          btn('Copy · Classic · '+(oldSong.name||id),()=>copy(false))));
      }
      tip('Befriend a starter in play to capture its four notes here until the game closes.');
      tip('Copy creates an independent draft. Save it to keep every note with this level. Clockwork Garden has hand drums for intensity, a Glasshouse layer for bells and an extra melody at night.');
    }
    if(tab==='file'){
      const file=(accept,midi)=>h('input',{type:'file',accept,onchange:e=>loadFile(e.target.files?.[0],midi),style:{display:'none'}});
      const input=file('.json',false),midi=file('.mid,.midi,audio/midi',true);
      sub.append(bar(btn('Export Toybox song',()=>exportSong(false),'primary'),input,btn('Import Toybox song',()=>input.click()),
        btn('Export MIDI',()=>exportSong(true)),midi,btn('Import MIDI',()=>midi.click()),
        line('Credit',song.credit,v=>{remember();song.credit=v},120)));
      if(pending){
        const q=pending.score;
        sub.append(h('div',{class:'pending'},h('b',{},q.name+' · '+q.bpm+' BPM · '+q.tracks.length+' lanes · '+q.order.length+' clips · '+pending.noteCount+' notes'),
          q.credit?h('p',{},q.credit):null,pending.warnings.map(w=>h('p',{class:'hint'},w)),
          bar(btn('Listen',()=>listen(q)),btn('Import as copy',()=>takeScore(q,true),'primary'),
            btn('Replace draft',()=>takeScore(q)),btn('Dismiss',()=>{stop();pending=null;draw()}))));
      }
      sub.append(bar(tag('Audio',select([['song','Whole song'],['clip','Current clip'],['loop','Loop only']],cut,v=>cut=v,'WAV selection')),
        check('Effect tails',tail,v=>tail=v),btn(printing?'Rendering…':'Export WAV',printWave,'primary',printing)));
      if(fileMessage)sub.append(h('p',{class:'watch',role:'status'},fileMessage));
      tip('Toybox song files include reusable clips, cues and every sound. MIDI approximates instruments and combines enabled layers. WAV uses the Layer test mix when simulation is on.');
    }
    return tab?[row,sub]:[row];
  }

  const beatParts=(level.parts||[]).filter(p=>p.type==='carni_beat_blocks'||/^ch_beat_(red|blue|green|yellow|spikes|flame)$/.test(p.type));
  const beatPart=()=>beatParts.find(p=>p.id===beatSource);
  const beatIndex=step=>step+song.clips.slice(0,clip).reduce((n,c)=>n+c.length*c.repeat,0)-song.clips[clip].start;
  const atBeat=step=>beatPart()?beatGuide(beatPart(),Math.floor(beatIndex(step)/4),band):false;
  function bellAt(step){
    const edge=step+warningSteps(beatPart()?.props);
    return beatIndex(edge)%4===0&&atBeat(edge)&&!atBeat(edge-1);
  }
  function addBeats(bell){
    const c=song.clips[clip],voice=bell?'bell':'drum',pitch=bell?12:0;
    change(()=>{
      const solo=song.tracks.some(l=>l.solo);
      let target=song.tracks.find(l=>l.voice===voice&&l.role==='always'&&!l.mute&&l.volume>0&&(!solo||l.solo));
      if(!target){
        if(song.tracks.length>=12)throw Error('Free a lane to add '+voice+'.');
        target=lane(voice);target.id=makeId('lane',song.tracks);song.tracks.push(target);
      }
      track=song.tracks.indexOf(target);oct=bell?1:0;
      const added=[];
      for(let step=c.start;step<c.start+c.length;step++){
        if(bell?!bellAt(step):beatIndex(step)%4!==0||!atBeat(step))continue;
        if(target.notes.some(n=>n.pattern===pattern()&&n.step===step&&n.pitch===pitch))continue;
        const n=place(track,pitch,step,1);
        if(!n)throw Error('No room for another beat.');
        n.velocity=bell?.72:.9;n.delay=0;added.push(n);
      }
      if(!added.length)throw Error('No new beats to add in this clip.');
      ui.selection=new Set(added);ui.selected=added[0];
      if(solo&&!target.solo)notice('Notes added. Clear Solo to hear the new lane.');
    },null,true);
  }

  function noteControls(){
    const n=ui.selected;
    const firstIndex=n?selectedLane():track;
    const adjust=fn=>{
      if(!ui.selection.size)return;
      change(()=>{for(const item of ui.selection)fn(item)},pattern(),true);
    };
    const update=(key,value)=>adjust(item=>item[key]=value);
    return bar(num('Velocity %',whole(100*(n?.velocity??velocity)),5,150,1,v=>{
        velocity=v/100;update('velocity',velocity);
      }),
      num('Delay ticks',whole((n?.delay??delay)*STEP_TICKS),0,STEP_TICKS-1,1,v=>{
        delay=whole(v)/STEP_TICKS;update('delay',delay);
      }),
      n?num('Length ticks',noteTicks(n),1,32*STEP_TICKS,1,v=>adjust(item=>duration(item,v))):null,
      n&&song.tracks[firstIndex]?.voice==='custom'?num('Slide',n.slide||0,-24,24,1,v=>update('slide',whole(v))):null,
      n?btn('Tie +1 beat',()=>editDuration(4*STEP_TICKS)):null,
      tag('Tool',select([['paint','Paint'],['select','Select'],['erase','Erase']],ui.tool,v=>ui.tool=v,'Roll tool')),
      tag('Highlight',select(SCALES,ui.scale,v=>{ui.scale=v;draw()},'Scale highlight')),
      check('Beat bounce',ui.motion,v=>{ui.motion=v;sheet.classList.toggle('motion',v)}));
  }
  function editDuration(ticks){
    change(()=>{for(const n of ui.selection)duration(n,noteTicks(n)+ticks)},pattern(),true);
  }

  let expanded=false;
  const activeButtons='button:not(:disabled),input:not(:disabled),select:not(:disabled),summary,canvas[tabindex]';
  const identifier=el=>el?.getAttribute('aria-label')||el?.textContent;
  function draw(refocus=false){
    if(mapStop)stop();
    const oldFocus=document.activeElement,gridHadFocus=roll?.el.contains(oldFocus);
    const focused=body.contains(oldFocus)?identifier(oldFocus):null;
    const scroll=body.scrollTop,left=body.querySelector('.scroll')?.scrollLeft||0;
    const listTop=body.querySelector('.readout')?.scrollTop||0;
    undoButton.disabled=!undo.length;redoButton.disabled=!redo.length;
    sheet.classList.toggle('full',detail);
    const l=current(),drums=l.voice==='drum',many=song.order.length>=32;
    const copies=song.order.filter(x=>x===pattern()).length;
    const settings=bar(line('Song name',song.name,v=>{remember();song.name=v||'My tune'},44),
      num('BPM',song.bpm,60,200,1,v=>change(()=>song.bpm=whole(v))),
      select([['4','4/4'],['3','3/4']],song.sig,v=>change(()=>meter(song,Number(v))),'Time signature'),
      num('Swing %',whole(song.swing*100),0,33,1,v=>change(()=>song.swing=v/100)),
      select([['','Remix a theme…'],...builtins],'',v=>{if(v)takeScore(remix(TRACKS[v]),true)},'Remix built-in music'),
      btn('New tune',newSong),h('code',{},'song:'+id));
    const order=bar('Clips',song.order.map((p,i)=>{
      const c=song.clips[i];
      const repeat=c.repeat>1?' ×'+c.repeat:'';
      const offset=c.transpose?(c.transpose>0?' +':' ')+c.transpose:'';
      const b=btn(letter(p)+repeat+offset,()=>{
        if(run&&scope==='clip')stop();
        clip=i;clearSelection();draw();
      },'clip'+(clip===i?' on':'')+(c.repeat>1?' repeating':''));
      b.dataset.clip=i;b.setAttribute('aria-label','Clip '+(i+1)+' · '+letter(p)+repeat+offset);
      b.setAttribute('aria-pressed',String(i===clip));return b;
    }),btn('+ Blank',()=>changeClip('blank'),'',many),btn('Link',()=>changeClip('link'),'',many),
      copies>1?btn('Unlink ×'+copies,()=>changeClip('unlink')):null,btn('Duplicate',()=>changeClip('copy'),'',many),
      btn('Remove clip',()=>changeClip('remove'),'',song.order.length===1),
      select([['song','Play song'],['clip','Repeat clip'],['loop','Repeat loop'],['once','Play once']],scope,v=>{
        scope=v;if(run)play();
      },'Playback range'),copies>1?h('span',{class:'watch'},copies+' clips share pattern '+letter(pattern())):null);
    order.classList.add('order');
    const lanes=bar(song.tracks.map((s,i)=>{
      const title=s.title||label(s.voice);
      const b=btn([h('span',{html:instrumentIcon(s.voice)}),
        h('span',{},(s.mute?'× ':s.solo?'★ ':'')+title,s.title?h('small',{},label(s.voice)):null)],()=>{
        track=i;clearSelection();ui.page=null;
        if(ui.cursor.i!==i){
          const first=s.notes.find(n=>n.pattern===pattern());
          oct=s.voice==='drum'?0:clamp(Math.floor((first?.pitch||0)/12),-3,3,0);
          ui.cursor={i,step:ui.cursor.step,pitch:s.voice==='drum'?0:oct*12};
        }
        audition(i,0);draw();
      },'lane-label'+(i===track?' on':''));
      b.style.setProperty('--paint',paint[i%paint.length]);b.setAttribute('aria-pressed',String(i===track));return b;
    }),btn('+ Lane',()=>change(()=>{
      const next=lane('bell');next.id=makeId('lane',song.tracks);
      track=song.tracks.push(next)-1;oct=0;ui.cursor={step:0};
    }),'',song.tracks.length>=12),h('span',{class:'filler'}),
      btn(detail?'Simple stamps':'Piano roll',()=>{detail=!detail;draw()}),
      btn('Mixer',()=>{expanded=!expanded;draw()},expanded?'on':''));
    lanes.classList.add('lanes');
    const voices=Array.from(new Set([...MUSIC_VOICES,'drum','custom',l.voice]));
    run?.meter?.(track);
    // Fader changes are live, including during a sustain. Keep the current
    // playhead and create one undo step for the whole drag.
    function fader(title,key,min,max){
      let started=false;
      const value=whole(l[key]*100);
      const number=h('input',{type:'number',value,min,max,step:1,'aria-label':title,style:{width:'65px'}});
      const slider=h('input',{type:'range',value,min,max,step:1,'aria-label':title+' slider'});
      const adjust=v=>{
        if(!started){remember();started=true}
        const amount=clamp(v,min,max,value);
        l[key]=amount/100;
        number.value=slider.value=String(amount);
        run?.adjust?.(track,{[key]:l[key]});
        queueDraft();
      };
      slider.oninput=()=>adjust(+slider.value);
      slider.onchange=()=>{started=false};
      number.onchange=()=>{adjust(+number.value);started=false};
      return h('span',{class:'fader'},tag(title,number),slider);
    }
    const tools=bar(tag('Voice',select(voices.map(v=>[v,label(v)]),l.voice,v=>{
      change(()=>{
        l.voice=v;
        if(v==='drum')for(const n of l.notes)n.pitch=((n.pitch%8)+8)%8;
      });
      audition(track,0);
    },'Instrument')),
      line('Lane name',l.title,v=>change(()=>l.title=v),36),
      btn('Mute',()=>change(()=>l.mute=!l.mute),l.mute?'on':''),
      btn('Solo',()=>change(()=>l.solo=!l.solo),l.solo?'on':''),
      fader('Level %','volume',0,150),laneMeter,
      drums?null:num('Octave',l.octave,-2,2,1,v=>change(()=>l.octave=whole(v))));
    const mix=bar(fader('Pan','pan',-100,100),
      num('Filter Hz',l.filter,200,18000,100,v=>change(()=>l.filter=v)),
      num('Echo %',whole(l.echo*100),0,100,1,v=>change(()=>l.echo=v/100)),
      num('Room %',whole(l.room*100),0,100,1,v=>change(()=>l.room=v/100)),
      tag('Play with',select(ROLES,l.role,v=>change(()=>{
        l.role=v;if(v==='area'&&!l.layer)l.layer='Garden';
      }),'Adaptive layer')),
      l.role==='area'?line('Named layer',l.layer,v=>change(()=>l.layer=v||'Garden')):null,
      l.role==='always'?null:check('Reverse mix',l.invert,v=>change(()=>l.invert=v)));
    mix.classList.add('mix');
    const tap=btn('Tap record',()=>{
      if(recording){stop();return}
      play(lead);
      if(run){recording=true;tap.classList.add('on')}
    },'record'+(recording?' on':''));
    const info=bar(status,selectionText,cursorText,load,h('span',{class:'filler'}),
      drums?null:btn('Octave ↓',()=>{oct--;draw()},'',oct<=-3),
      drums?null:btn('Octave ↑',()=>{oct++;draw()},'',oct>=3),
      check('Count in',lead,v=>lead=v),tap);
    info.classList.add('summary');
    const openCue=step=>{
      point=step;tab='cue';draw();
      body.querySelector('.studio')?.scrollIntoView({block:'nearest'});
      body.querySelector('[aria-label="Marker name"]')?.focus();
    };
    roll=makeRoll({song,track,pattern:pattern(),detail,oct,ui,paint,beat:beatPart()?atBeat:null,bellAt},{
      cursor:cell=>{
        point=cell.step;
        const bar=Math.floor(point/(song.sig*4))+1,beat=1+(point/4)%song.sig;
        cursorText.textContent=cell.name+' · '+(detail?'Step '+(point+1):'Bar '+bar+' · '+beat);
      },
      selection:updateSelection,summary,place,record,audition,remember:()=>remember(pattern()),
      edited:()=>{refreshNotes();draw(true)},inspect:()=>draw(true),command,cue:openCue
    });
    roll.refresh();
    const wrap=h('div',{class:'scroll'},roll.el);
    const pulseStep=pulse?.pattern===pattern()?pulse.step:-1;
    if(pulseStep>=0)roll.pulse(pulseStep);
    const resume=recovered?.song?bar('Interrupted draft · '+recovered.song.name,btn('Recover',()=>{
      const d=recovered;clearDraft();takeScore(d.song,true);
    }),btn('Dismiss',()=>{clearDraft();draw()})):null;
    const timingChange=tempo.bpm!==song.bpm||tempo.sig!==song.sig;
    const timingHelp=adopt?'Changing the level clock retimes '+tempo.affected+'.'+
      (tempo.conductors.length&&tempo.bpm!==song.bpm?' Conductor BPM will also change.':''):
      'Keeps the current timing for '+tempo.affected+'.';
    const clockChoice=h('div',{class:'clock-choice'},
      tag('Tempo when used',select([['song','Adopt '+song.bpm+' BPM · '+song.sig+'/4'],['level','Fit level · '+tempo.bpm+' BPM · '+tempo.sig+'/4']],
        adopt?'song':'level',v=>{adopt=v==='song';draw()},'Tempo when used')),
      tempo.affected&&timingChange?h('span',{class:adopt?'impact':'fit',role:'status'},timingHelp):null);
    const help=h('p',{class:'hint help'},'Click to stamp or erase. Offset notes are selected first. Delete erases them. Drag to sustain. Shift and drag to select notes. Use arrows to move, Space to listen, Enter to stamp, M for a cue and P to play or stop. Tap record uses the keys on the left.');
    const advanced=expanded||detail;
    body.replaceChildren(...(resume?[resume]:[]),...(advanced?[settings,order]:[]),lanes,
      ...(advanced?[tools,mix]:copies>1?[bar(h('span',{class:'watch'},copies+' clips share pattern '+letter(pattern())),
        btn('Unlink',()=>changeClip('unlink')))]:[]),wrap,info,...(advanced||tab==='tools'||tab==='events'?[noteControls()]:[]),
      ...panel(),clockChoice,help);
    body.scrollTop=scroll;wrap.scrollLeft=left;
    const readout=body.querySelector('.readout');
    if(readout)readout.scrollTop=listTop;
    if(refocus||gridHadFocus)roll.focus();
    else if(focused){
      const replacement=[...body.querySelectorAll(activeButtons)].find(el=>identifier(el)===focused);
      (replacement||playButton).focus({preventScroll:true});
    }
  }

  const transport=h('div',{class:'transport'},playButton,stopButton,undoButton,redoButton,
    h('div',{class:'position'},count,meterView));
  header.append(h('strong',{},'♫ Music Room'),transport,h('span',{class:'filler'}),
    btn('Cancel',close),btn('Save only',()=>save(false)),btn('Use in level',()=>save(true),'primary'));
  sheet.append(header,error,body);
  root.append(h('style',{},styles),sheet);
  document.body.append(root);
  const modal=openModal('music-room',{pointer:true,el:root,back:close,close});
  root.onkeydown=e=>{
    e.stopPropagation();
    if(e.key==='Tab'){
      const items=[...root.querySelectorAll(activeButtons)].filter(el=>el.tabIndex>=0&&el.getClientRects().length);
      if((e.shiftKey&&e.target===items[0])||(!e.shiftKey&&e.target===items.at(-1))){
        e.preventDefault();items[e.shiftKey?items.length-1:0].focus();
      }
      return;
    }
    if(e.target.matches('input,select'))return;
    if(e.code==='KeyP'&&!e.ctrlKey&&!e.metaKey){e.preventDefault();if(!e.repeat)(run||sound||mapStop?stop():play())}
    if(e.ctrlKey||e.metaKey){
      const key=e.key.toLowerCase();
      if(key==='z'||key==='y'){
        e.preventDefault();if(e.shiftKey||key==='y')redoButton.click();else undoButton.click();
      }
    }
  };
  root.onkeyup=e=>e.stopPropagation();
  window.addEventListener('blur',blur);
  window.addEventListener('pagehide',storeDraft);
  window.addEventListener('pointerup',release,true);
  window.addEventListener('pointercancel',release,true);
  try{
    draw();playButton.focus();
    if(warning)notice(warning);
    if(tab)body.querySelector('.studio')?.scrollIntoView({block:'nearest'});
  }catch(e){close();throw e}
}
