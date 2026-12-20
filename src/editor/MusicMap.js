import {musicPlayers} from '../audio/musicPlayers.js';
import {classicScore,isClassic} from '../audio/classicSong.js';
import {calendarInfo,civilDay} from '../systems/calendar.js';
// Lightweight plan view. Rasterize part footprints once per selected region,
// never on every pointer event. Audition on independent preview buses only.
import {h} from './dom.js';
import {partYaw} from '../core/math.js';
import {zoneFromPart} from '../audio/zoneMix.js';
import {createZoneDirector,fadeDuration,musicZone,sectionStep} from '../audio/zoneDirector.js';
import {ensure} from '../audio/core.js';
import {requirePlayable,sequenceIndex} from '../audio/arrangement.js';
import {TRACKS,resolveTrack,previewScore} from '../audio/musicEngine.js';
import {compileScore,remix} from '../audio/score.js';
import {pickTrack} from '../audio/director.js';
const zoneName=z=>z.part.props.name||z.part.id;
export function musicMap(ed,level,key,draft,claim,tempo={}){
 const zones=level.parts.filter(p=>p.type==='trigger_zone'&&musicZone(p.props)).map(zoneFromPart);
 const el=h('div',{class:'music-map'});
 if(!zones.length){
   el.append(h('p',{class:'hint'},'Place a Trigger Zone and set its Music track ID or Extra intensity. Return here to walk the mix before playing.'));
   return el;
 }
 const W=840,H=330,base=document.createElement('canvas');
 base.width=W;base.height=H;
 const canvas=h('canvas',{width:W,height:H,'aria-label':'Listener position. Drag or use arrow keys.',tabindex:0,style:{width:'100%',maxWidth:W+'px',display:'block',touchAction:'none',cursor:'crosshair',margin:'10px 0',borderRadius:'12px'}});
 const g=base.getContext('2d'),ctx=canvas.getContext('2d');
 const label=h('output',{'aria-live':'polite'}),legend=h('p',{class:'hint'});
 const status=h('output',{class:'map-clock','aria-live':'off',style:{display:'block',marginTop:'7px',fontWeight:800}});
 const listener={x:0,y:0,z:0};
 let scale,cx,cz,active=false,previous=null;
 const X=x=>W/2+(x-cx)*scale,Z=z=>H/2+(z-cz)*scale;
 const cache=new Map(),memory=new Map(),issues=new Set();
 const themes=musicPlayers(1),speakers=musicPlayers(4);
 // Keep this map independent of a running world, its saves and its wall clock.
 const calendar=level.settings.calendar||{};
 const filter=h('input',{type:'checkbox',onchange:()=>render(true)});
 const day=h('input',{type:'date',value:civilDay(calendar.date)!=null?calendar.date:'2026-12-18',onchange:()=>render(true)});
 const time=h('input',{type:'time',value:'12:00',onchange:()=>render(true)});
 const weather=h('select',{'aria-label':'Simulated weather',onchange:()=>render(true)},['clear','rain','storm','snow','fog'].map(v=>h('option',{value:v},v)));
 const settings=h('div',{class:'bar'},h('label',{},filter,'Apply schedules'),h('label',{},'Date',day),h('label',{},'Time',time),weather);

 const main=level.settings.musicTrack||pickTrack(level,{registry:ed.registry}).id;
 const song=id=>{
   if(id==='silence')return null;
   if(cache.has(id))return cache.get(id);
   const name=String(id||'').replace(/^song:/,''),saved=name===key?draft:level.ext?.songs?.[name];
   const tr=TRACKS[resolveTrack(id)];
   let score=null;
   try{
     const raw=saved?.version===2?saved:isClassic(saved)?classicScore(saved,name):tr&&!tr.song?remix(tr):null;
     if(raw)score=requirePlayable(compileScore(raw));
   }catch(e){issues.add(name+' · '+e.message)}
   cache.set(id,score);return score;
 };
 const zonesAt=createZoneDirector();
 const mainScore=song(main);
 const bpm=tempo.bpm||level.settings.bpm||mainScore?.bpm||112,sig=tempo.sig||level.settings.timeSig||mainScore?.sig||4;
 // First gesture can create the device clock. Capture its time origin
 // only after that gesture and use one clock until Stop.
 let device=null;
 const now=()=>device?device.currentTime:performance.now()/1000;
 let started=0,stamp=0,timer,kept='',lastId='',lastZone=null,offset=0,entryBeat=0;
 const positionOf=beats=>Math.max(0,Math.floor((beats-entryBeat)*4+offset));
 const stop=()=>{
   clearInterval(timer);
   zonesAt.clear();active=false;previous=null;kept='';
   themes.clear();speakers.clear();memory.clear();lastId='';lastZone=null;entryBeat=offset=0;
   device=null;status.textContent='Stopped';
 };
 function render(listen){
   ctx.drawImage(base,0,0);
   const x=X(listener.x),z=Z(listener.z);
   ctx.beginPath();ctx.arc(x,z,9,0,Math.PI*2);
   ctx.fillStyle='#ffcd49';ctx.fill();ctx.lineWidth=3;ctx.strokeStyle='#293459';ctx.stroke();
   ctx.fillStyle='#293459';ctx.fillRect(x-4,z-3,2,4);ctx.fillRect(x+2,z-3,2,4);
   ctx.fillStyle='#12bdb4';ctx.beginPath();ctx.arc(x,z-4,10,Math.PI,2*Math.PI);ctx.fill();
   ctx.fillStyle='#dFFFF7';ctx.fillRect(x-11,z-5,22,3);
   const [hour,minute]=(time.value||'12:00').split(':').map(Number),hours=hour+minute/60;
   const phase=hours>=5&&hours<7.5?'dawn':hours>=7.5&&hours<17?'day':hours>=17&&hours<19.5?'dusk':'night';
   const clock={phase,hours,calendar:calendarInfo(civilDay(day.value)??0,calendar)};
   const night=phase==='night'?1:phase==='day'?0:.5;
   const layers={night,day:1-night,spring:0,summer:0,autumn:0,winter:0,[clock.calendar.season]:1,rain:['rain','storm'].includes(weather.value)?1:0,snow:weather.value==='snow'?1:0};
   if(listen&&!active){
     claim(stop);device=ensure();active=true;zonesAt.clear();
     previous=null;kept='';started=stamp=now();
     timer=setInterval(()=>{if(el.isConnected)render(false);else stop()},80);
   }
   const current=now(),elapsed=active?Math.max(0,current-started):0;
   const beat={beats:elapsed*bpm/60,bpm,sig};
   const mix=zonesAt.sample(zones,listener,{
     clock:beat,theme:mainScore,calendar:clock,weather:weather.value,
     time:elapsed,dt:Math.max(0,current-stamp),schedules:filter.checked,resolve:song,immediate:!active
   });
   stamp=current;
   const winner=mix.winner,props=winner?.part.props||{};
   if(winner)kept='';
   else if(lastZone&&mix.left.includes(lastZone)&&previous?.musicLeave==='continue')kept=previous.musicCue;
   const id=String(props.musicCue||kept||main).trim();
   const theme=id==='silence'?null:song(id)||mainScore;
   let startAt=null;
   if(active&&(id!==lastId||winner!==lastZone)){
     if(lastId)memory.set(lastId,positionOf(beat.beats));
     startAt=sectionStep(winner?props:null,lastZone?previous:null,theme,memory.get(id));
     entryBeat=beat.beats;offset=startAt??beat.beats*4;
     lastZone=winner;lastId=id;
   }
   const extra=mix.intensity;
   Object.assign(layers,{intensity:extra,areas:mix.areas});
   const next=new Set();
   function play(tag,score,level,pan,fade,exit){
     if(!active||!score)return;
     next.add(tag);
     const theme=typeof tag==='string';
     let fresh=false;
     const v=(theme?themes:speakers).take(tag,score,()=>{
       fresh=true;
       const inputs={...layers};
       const end=previewScore(score,null,null,inputs,false,'map',{bpm:theme?bpm:score.bpm});
       return {end,mix:inputs,exit};
     });
     if(theme){
       const step=fresh?positionOf(beat.beats):startAt;
       if(step!=null&&(!fresh||step>0))v.end.seek?.(sequenceIndex(score,step));
     }
     Object.assign(v.mix,layers);v.mix.intensity=extra;v.exit=exit;
     if(v.level!==level||v.pan!==pan)v.end.place?.(level,pan,v.level==null?fade:.1,typeof tag==='string');
     if(v.filter!==mix.filter){v.filter=mix.filter;v.end.filter?.(mix.filter)}
     v.level=level;v.pan=pan;
   }
   const fade=winner?fadeDuration(props,true,bpm,sig):fadeDuration(previous||{},false,bpm,sig);
   play('theme:'+id,theme,1,0,fade,fade);
   const audible=id==='silence'?[]:mix.speakers;
   for(const {zone,gain,pan} of audible){
     const o=zone.part.props;
     play(zone,song(o.musicCue),gain,pan,fadeDuration(o,true,bpm,sig),fadeDuration(o,false,bpm,sig));
   }
   themes.keep(next,()=>fade,true);
   speakers.keep(next,(_,v)=>v.exit);
   previous=props;
   const events=mix.waiting.map(w=>zoneName(w.zone)+(w.stay?' · waiting inside':' · '+(w.enter?'in':'out')+' at beat '+(+w.at.toFixed(2))));
   const quiet=mix.active.filter(z=>z!==winner&&z.part.props.musicCue);
   const playing=Object.entries(mix.areas).map(([k,v])=>k+' '+Math.round(v*100)+'%');
   const index=theme?sequenceIndex(theme,positionOf(beat.beats)):0;
   const cue=theme?.cues.findLast(c=>c.index<=index&&c.index<theme.loopTo);
   const bar=1+Math.floor(beat.beats/sig),pulse=Math.floor(beat.beats)%sig+1;
   const counter=[active&&!device?'Silent preview':null,bpm+' BPM',sig+'/4',
     'Bar '+bar+' · '+pulse,'Next bar in '+Math.ceil(sig-beat.beats%sig)+(Math.ceil(sig-beat.beats%sig)===1?' beat':' beats'),
     cue?'Cue '+cue.marker.name:null].filter(Boolean).join(' · ');
   if(status.textContent!==counter)status.textContent=counter;
   const description=[
     'X '+listener.x.toFixed(1)+' · Z '+listener.z.toFixed(1),
     (winner?zoneName(winner):kept?'Continuing':'Level')+' → '+(theme?.name||'Silence'),
     'Layer '+Math.round(extra*100)+'%',...playing,
     mix.filter<17999?Math.round(mix.filter)+' Hz':null,...events,
     filter.checked?phase+' · '+clock.calendar.season+' · '+mix.closed+' closed':null,
     quiet.length?'Lower priority · '+quiet.map(zoneName).join(', '):null,
     ...audible.map(v=>zoneName(v.zone)+' '+Math.round(v.gain*100)+'%'),
     mix.missing.length?'Unknown track '+mix.missing.join(', '):null,...issues
   ].filter(Boolean).join(' · ');
   if(label.textContent!==description)label.textContent=description;
 }
 const height=h('input',{type:'number',step:.25,style:{width:'82px'},oninput:e=>{listener.y=+e.target.value;render(true)}});
 const select=h('select',{'aria-label':'Map region',onchange:e=>focus(+e.target.value)},zones.map((z,i)=>h('option',{value:i},(i+1)+' · '+zoneName(z)+' · '+(z.part.props.musicCue||'Layer'))));
 function focus(i){
   const zone=zones[i];cx=zone.pos.x;cz=zone.pos.z;scale=Math.min(26,52/Math.max(zone.scale.x,zone.scale.z));
   listener.x=cx;listener.z=cz;listener.y=zone.pos.y+.1;height.value=listener.y.toFixed(2);
   g.fillStyle='#202e48';g.fillRect(0,0,W,H);
   for(const p of level.parts){
     if(p.type==='trigger_zone'||!p.pos)continue;
     const x=X(p.pos[0]),z=Z(p.pos[2]);
     const size=ed.def?.(p.type)?.size||[1,1,1],w=(p.scale?.[0]||1)*size[0]*scale,d=(p.scale?.[2]||1)*size[2]*scale;
     if(x< -w-d||x>W+w+d||z< -w-d||z>H+w+d)continue;
     g.save();g.translate(x,z);g.rotate(-partYaw(p));g.fillStyle=p.type==='start'?'#68edb3':'#44597a';
     g.fillRect(-w/2,-d/2,w,d);g.strokeStyle='#263a59';g.lineWidth=1;g.strokeRect(-w/2,-d/2,w,d);g.restore();
   }
   zones.forEach((z,j)=>{
     const o=z.part.props,w=2*scale*z.scale.x,d=2*scale*z.scale.z;
     g.save();g.translate(X(z.pos.x),Z(z.pos.z));g.rotate(-z.yaw);
     g.globalAlpha=listener.y>=z.pos.y&&listener.y<=z.pos.y+3*z.scale.y?1:.35;
     const color=o.musicSpatial?'#ff95c3':'#64e9ff';
     g.lineWidth=i===j?3:2;g.strokeStyle=color;g.fillStyle=color+'3c';
     const outline=(a,b)=>{g.beginPath();if(z.round)g.ellipse(0,0,a,b,0,0,2*Math.PI);else g.rect(-a,-b,2*a,2*b);g.stroke()};
     outline(w,d);g.fill();
     const margin=o.musicSpatial?Math.min(w,d)*.5:(+o.musicFeather||0)*scale;
     if(margin>0&&margin<Math.min(w,d)){g.setLineDash([4,4]);outline(w-margin,d-margin)}
     if(!o.musicSpatial){
       const pad=(o.musicMargin??.35)*scale;
       if(pad>0){g.strokeStyle='#ffc260';g.setLineDash([3,4]);outline(w+pad,d+pad)}
     }
     g.restore();g.font='bold 16px sans-serif';g.fillStyle='#fff';g.fillText(String(j+1),X(z.pos.x)+10,Z(z.pos.z)-10);
   });
   legend.textContent='Cyan zones · Pink speakers · Dashed fade bands · Gold exits · '+(W/scale).toFixed(1)+' m wide';
   render(false);
 }
 function move(e){
   const r=canvas.getBoundingClientRect();
   listener.x=cx+((e.clientX-r.left)/r.width-.5)*W/scale;
   listener.z=cz+((e.clientY-r.top)/r.height-.5)*H/scale;
   render(true);
 }
 canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);move(e)};
 canvas.onpointermove=e=>{if(canvas.hasPointerCapture(e.pointerId))move(e)};
 canvas.onkeydown=e=>{
   const d={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
   if(d){e.preventDefault();listener.x+=d[0]*.5;listener.z+=d[1]*.5;render(true)}
 };
 el.append(h('div',{class:'bar'},select,h('label',{},'Y metres',height),h('button',{type:'button',onclick:()=>render(true)},'Listen here')),settings,canvas,label,status,legend,
   h('p',{class:'hint'},'Drag the listener or use arrow keys. Footprints show nearby pieces from above. Listen here follows the level beat. Apply schedules uses the chosen date and weather with save flags off. Built-in themes use toy arrangements. Test entry and exit jingles in play.'));
 focus(0);
 return el;
}
