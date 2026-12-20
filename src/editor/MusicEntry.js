// Keep the sequencer itself behind the workshop button.
import {isClassic} from '../audio/classicSong.js';
import {h} from './dom.js';
import {cabinetChart} from '../audio/tapChart.js';
import {goals,medals,rank} from '../ui/arcade/prizes.js';
import {pickTrack} from '../audio/director.js';
import {TRACKS,TRACK_LIST} from '../audio/musicEngine.js';
import {levelSongs} from '../audio/songFile.js';
import {musicZone} from '../audio/zoneDirector.js';
import {availableSongs,chooseLocal,shelfOptions} from './SongShelf.js';
import {Batch,PatchParts,SetExt,SetSettings} from './History.js';
import {changeResponse,layerResponse} from '../audio/layerResponse.js';

export const builtins=TRACK_LIST.map(t=>[t.id,t.label]);
const button=(title,click,cls='')=>h('button',{type:'button',class:'tb-act '+cls,onclick:click},title);
const select=(choices,value,change,title)=>h('select',{'aria-label':title,class:'tb-select',onchange:e=>change(e.target.value)},
 choices.map(([id,t])=>h('option',{value:id,selected:id===value},t)));
export async function openRoom(ed,key,tab){
  try{
    const {openMusicRoom}=await import('./MusicRoom.js');
    openMusicRoom(ed,key,tab);
  }catch(e){
    console.error('[Music Room]',e);
    ed.ui?.toast?.('Could not open Music Room. '+e.message,'bad');
  }
}
export function clockImpact(level,registry){
  const s=level.settings||{},songs=level.ext?.songs;
  const key=String(s.musicTrack??s.track??level.ext?.music?.track??'');
  const custom=Object.hasOwn(TRACKS,key)&&!key.startsWith('song:')?null:songs?.[key.replace(/^song:/,'')];
  const resolved=custom||TRACKS[pickTrack(level,{registry}).id];
  const conductors=(level.parts||[]).filter(p=>p.type==='ch_beat_conductor'&&+p.props?.bpm>0);
  const bpm=conductors.length?Math.min(200,Math.max(60,+conductors.at(-1).props.bpm)):
    s.bpm>=60&&s.bpm<=200?+s.bpm:Math.max(60,Math.min(200,+resolved?.bpm||(isClassic(custom)?110:120)));
  const sig=[3,4].includes(+s.timeSig)?+s.timeSig:+resolved?.sig===3?3:4;
  const counts=new Map();
  for(const p of level.parts||[]){
    const o=p.props||{};
    const definition=registry?.getDef?.(p.type);
    const timed=p.type.startsWith('ch_beat_')||
      /^carni_(beat_blocks|calliope_organ|tempo_lever|teeter_board|whack_a_cog|maestro|clock_wall|marquee)$/.test(p.type)||
      (p.type==='fun_melody_lock'&&o.rhythm)||
      (o.sync??definition?.props?.sync?.default)==='beat';
    if(!timed&&o.$motion?.sync!=='beat'&&o.$ai?.sync!=='beat')continue;
    const label=definition?.label||p.type.replace(/^(ch|fun|carni)_/,'').replaceAll('_',' ')
      .replace(/\b\w/g,c=>c.toUpperCase());
    counts.set(label,(counts.get(label)||0)+1);
  }
  const rules=level.ext?.rules;
  const mapped=Array.isArray(rules)?rules:Array.isArray(rules?.list)?rules.list:[];
  const n=mapped.filter(r=>['onBeat','beat','bar','musicCue'].includes(r.when?.on)).length;
  if(n)counts.set('Music rule',n);
  const affected=[...counts].map(([key,n])=>n===1?key:n+' × '+key).join(', ');
  return {bpm,sig,affected,conductors,fit:!!(affected||s.bpm||s.timeSig)};
}

const responseOpen=new WeakMap();
function responseControls(ed,level,row){
  const mix=layerResponse(level.ext?.music);
  if(!mix.editable)return h('p',{class:'tb-row-note'},'This level has a different mix format. Its settings are preserved.');
  const read=()=>ed.store.getLevel().ext?.music;
  const set=(key,value)=>{
    const before=read(),old=layerResponse(before);
    if(!old.editable||old[key]===value)return;
    ed.history.push(new SetExt('music',before,changeResponse(before,key,value),'Layer response'));
  };
  const pick=(key,title,values)=>row(title,select(values,String(mix[key]),
    value=>set(key,key==='prerender'?value==='true':value),title));
  const number=(key,title,min)=>row(title,h('input',{
    type:'number',class:'tb-input','aria-label':title,min,max:100,step:1,value:mix[key],
    onchange:e=>{
      const field=e.currentTarget;
      const n=field.valueAsNumber;
      field.value=Number.isFinite(n)?Math.max(min,Math.min(100,Math.round(n))):layerResponse(read())[key];
      set(key,+field.value);
    }
  }));
  return h('details',{open:responseOpen.get(ed),ontoggle:e=>{
    if(e.currentTarget.isConnected)responseOpen.set(ed,e.currentTarget.open);
  }},h('summary',{},'Layer response'),
    h('p',{class:'tb-row-note'},'These settings change only what you hear. Choose a role for each instrument in Music Room.'),
    pick('speed','Speed fade',[['walk','Walk · 1.5–8'],['run','Run · 7.5–21.5'],['kart','Kart · 12–42']]),
    pick('health','Low health',[['last','Last heart'],['third','One third'],['half','Half health'],['off','Off']]),
    number('combo','Full combo at',1),number('dialogue','Dialogue mix %',0),
    pick('prerender','Always layers',[['false','Live synth'],['true','Prerender locally']]),
    h('p',{class:'tb-row-note'},'Prerendering saves synth work on dense level themes. Repeated tones and chords load in memory while the music plays. Drums and changing layers stay live.'));
}

export function musicSection(ed,level,dom,row,sec){
  const saved=levelSongs(level),st=level.settings||{};
  const current=String(st.musicTrack??st.track??level.ext?.music?.track??''),clock=clockImpact(level,ed.registry);
  const shelf=availableSongs(level),library=shelfOptions(shelf);
  const chooser=[['','Automatic'],...saved,...library,...builtins];
  if(current&&!chooser.some(([id])=>id===current))chooser.splice(1,0,[current,'Unavailable · '+current]);
  const use=(value,key,title)=>chooseLocal(ed,value,shelf,({track,update,score})=>{
    const patch={[key]:track};
    if(key==='musicTrack'){
      patch.music=true;
      const song=score||(track.startsWith('song:')?level.ext?.songs?.[track.slice(5)]:null);
      if(clock.fit)Object.assign(patch,{bpm:clock.bpm,timeSig:clock.sig});
      else if(song?.version===2)Object.assign(patch,{bpm:song.bpm,timeSig:song.sig,swing:song.swing});
    }
    if(!update){ed.setSettings(patch,title);return}
    const before=Object.fromEntries(Object.keys(patch).map(k=>[k,st[k]]));
    ed.history.push(new Batch([update,new SetSettings(before,patch)],title));
  });
  const choose=id=>use(id,'musicTrack','Change soundtrack');
  const theme=(key,title,fallback)=>row(title,select([['',fallback],...saved,...library,...builtins],st[key]||'',
    id=>use(id,key,title+' theme'),title+' theme'));
  const entry=h('div',{class:'tb-music-entry'},
    button('♫  Open Music Room',()=>openRoom(ed),'primary'),
    h('p',{},'Paint a tune or remix a theme. Add a Trigger Zone for crossfades.'));
  if(clock.fit)entry.append(h('p',{},'Choosing music here keeps '+clock.bpm+' BPM in '+clock.sig+'/4. Adopt a song’s tempo in the Music Room.'));
  return sec('Music Room',
    row('Theme',select(chooser,current,choose,'Level theme')),entry,
    responseControls(ed,level,row),
    h('details',{},h('summary',{},'Event music'),
      theme('petTheme','Pet battles','Battle theme'),
      theme('petNightTheme','At night','Same battle theme'),
      theme('petRainTheme','In rain','Same battle theme'),
      row('Pet calls',select([['','Off'],['on','Starter, finds and trainers']],st.petCalls?'on':'',
        v=>ed.setSettings({petCalls:v==='on'},'Pet calls'),'Pet calls')),
      theme('bossTheme','Bosses','Boss theme'),
      theme('victoryTheme','Victory','Keep current mix'),
      row('Last lap',select([['now','Immediately'],['bar','Next bar']],st.lapSync||'now',
        id=>ed.setSettings({lapSync:id},'Last lap mix'),'Last lap music')),
      saved.length||library.length?h('p',{},'Play the first bar as a jingle'):null,
      saved.length||library.length?[['petMotif','Pet joins'],['rareMotif','Rare encounter'],['cardMotif','Card victory'],['finishMotif','Kart finish'],['dawnMotif','Dawn']].map(([key,title])=>
        row(title,select([['','No jingle'],...saved.filter(([id])=>level.ext.songs[id.slice(5)]?.version===2),...library],
          st[key]||'',v=>use(v,key,title+' jingle'),title))):null),
    saved.map(([key,name])=>level.ext.songs[key.slice(5)]?.version===2?
      row(key,button('Edit '+name,()=>openRoom(ed,key.slice(5)))):isClassic(level.ext.songs[key.slice(5)])?
      row(key,button('Copy classic · '+name,()=>openRoom(ed,key.slice(5)))):row(key,h('span',{},name+' · Unavailable'))));
}

export function tapperControls(ed,parts){
  const level=ed.store.getLevel();
  const value=parts[0].props?.beatSong||'';
  const saved=levelSongs(level).filter(([key])=>level.ext?.songs?.[key.slice(5)]?.tapLane);
  const shelf=availableSongs(level).filter(entry=>entry.score?.tapLane);
  const choices=[['','House tunes'],['@level','Marked level theme'],...saved,...shelfOptions(shelf)];
  if(value&&!choices.some(([key])=>key===value))choices.push([value,'Check · '+value]);
  const choose=id=>chooseLocal(ed,id,shelf,({track,update})=>{
    const before=parts.map(p=>({id:p.id,patch:{props:p.props||{}}}));
    const after=parts.map(p=>({id:p.id,patch:{props:{...p.props,beatSong:track}}}));
    ed.history.push(new Batch([update,new PatchParts(before,after)],'Choose Beat Tapper song'));
  });
  const {key,chart,error}=cabinetChart(level,value);
  const title=chart?chart.name+' · '+chart.notes.length+' taps · '+chart.maximum+' points with all perfect taps.':
    error||'Mark a lane in Music Room to bring a tune to this cabinet.';
  const limit=chart&&rank('beat_tapper',chart.maximum);
  const warning=chart&&parts.some(p=>p.props?.target>chart.maximum)?
    'This song cannot reach the goal. Lower the target or add more taps.':
    chart&&limit<goals.beat_tapper.length?
      'Add taps to reach '+medals[limit+1]+' at '+goals.beat_tapper[limit]+' points.':'';
  return h('div',{class:'tb-sec'},h('div',{class:'tb-sec-title'},'Beat Tapper'),
    select(choices,value,choose,'Beat Tapper chart'),
    button('Open Music Room',()=>openRoom(ed,key,'beats')),
    h('p',{class:'tb-row-note'},title+' Down on the title opens the medal shelf and tap calibration.'),
    warning?h('p',{class:'tb-row-note',role:'status'},warning):null);
}
const disclosure=new WeakMap();
export const isMusicKey=k=>k.startsWith('music')||k==='speakerGain';
export function zoneControls(ed,parts,entries,makeRow){
  const level=ed.store.getLevel(),saved=levelSongs(level);
  const songs=saved.filter(([id])=>level.ext.songs[id.slice(5)]?.version===2);
  const options=choices=>choices.map(([value,label])=>({value,label}));
  const active=parts.some(p=>musicZone(p.props));
  const shelf=availableSongs(level);
  const cue=parts[0].props?.musicCue;
  const edit=cue?.startsWith('song:')&&level.ext?.songs?.[cue.slice(5)]?.version===2?cue.slice(5):undefined;
  const open=disclosure.get(ed)??active;
  const section=h('details',{class:'tb-sec tb-music-zone',open,ontoggle:e=>{
    if(e.currentTarget.isConnected)disclosure.set(ed,e.currentTarget.open);
  }},h('summary',{class:'tb-sec-title',style:{cursor:'pointer'}},'♫ Music'+(active?' · active':'')));
  const byId=new Map(entries.map(e=>[e.key,e]));
  function field(key){
    const entry=byId.get(key);
    if(!entry)return null;
    let spec=entry.spec;
    if(key==='musicEnterMotif'||key==='musicExitMotif'){
      spec={...spec,type:'select',options:options([['','None'],...songs])};
    }
    return makeRow({...entry,spec});
  }
  function block(title,...keys){
    const memory='musicZone'+title;
    const panel=h('details',{open:ed[memory],ontoggle:e=>{
      if(e.currentTarget.isConnected)ed[memory]=e.currentTarget.open;
    }},h('summary',{style:{cursor:'pointer',padding:'8px 0',fontWeight:800}},title),keys.map(field));
    section.append(panel);
  }
  const bar=()=>ed.editSelected(()=>({props:{musicSync:'bar',musicFadeUnit:'beats',
    musicFade:clockImpact(level,ed.registry).sig,musicExit:clockImpact(level,ed.registry).sig}}),'Fade over a bar');
  const selectSong=id=>chooseLocal(ed,id,shelf,({track,update})=>{
    const sig=clockImpact(level,ed.registry).sig;
    const changes=parts.map(p=>{
      const o=p.props||{};
      const fresh=track&&!musicZone(o)&&o.musicSync===undefined&&o.musicFade===undefined&&o.musicExit===undefined;
      const defaults=fresh?{musicSync:'bar',musicFadeUnit:'beats',musicFade:sig,musicExit:sig}:{};
      return {id:p.id,patch:{props:{...o,...defaults,musicCue:track}}};
    });
    const before=parts.map(p=>({id:p.id,patch:{props:p.props||{}}}));
    ed.history.push(new Batch([update,new PatchParts(before,changes)],'Choose zone music'));
  });
  section.append(h('div',{},select([['','Keep playing'],['silence','Silence'],...saved,...shelfOptions(shelf),...builtins],cue||'',selectSong,'Inside music'),
    field('musicCue'),field('musicStem'),field('musicLayer'),field('musicFeather'),
    button('Walk the mix…',()=>openRoom(ed,edit,'map')),button('One-bar change',bar),
    h('p',{class:'tb-row-note'},'Green marks full intensity. Gold marks the exit margin. Set height and altitude under Placement.')));
  block('Enter and leave','musicSync','musicMarker','musicExitSync','musicExitMarker','musicFadeUnit','musicFade','musicExit','musicPosition','musicTo','musicLeave');
  block('Layer and speaker','musicStemGain','musicFilter','musicSpatial','speakerGain','musicEnterMotif','musicExitMotif');
  block('Edge and schedule','musicMargin','musicStay','musicDirection','musicPriority','musicTime','musicSchedule');
  return section;
}
