import {trackReference} from '../audio/trackReference.js';
import {musicPlayers} from '../audio/musicPlayers.js';
import {classicScore,isClassic} from '../audio/classicSong.js';
import {calendarInfo,civilDay} from '../systems/calendar.js';
// Lightweight plan view. Rasterize part footprints once per selected region,
// never on every pointer event. Audition on independent preview buses only.
import {h} from './dom.js';
import {partYaw} from '../core/math.js';
import {zoneFromPart,listeningBand} from '../audio/zoneMix.js';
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
 // Keep continuously changing levels out of the live region. Announce a
 // change of source once. Coordinates and gains stay readable on demand.
 const announce=h('span',{class:'map-source','aria-live':'polite','aria-atomic':'true'});
 const label=h('output',{'aria-live':'off'}),legend=h('p',{class:'hint'});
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

 const assigned=trackReference(level);
 const main=assigned||pickTrack(level,{registry:ed.registry}).id;
 const song=id=>{
   if(id==='silence')return null;
   if(cache.has(id))return cache.get(id);
   const name=String(id||'').replace(/^song:/,''),tr=TRACKS[resolveTrack(id)];
   const builtIn=tr&&tr.group!=='song';
   const saved=builtIn?null:name===key?draft:level.ext?.songs?.[name];
   let score=null;
   try{
     const raw=saved?.version===2?saved:isClassic(saved)?classicScore(saved,name):builtIn?remix(tr):null;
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
 let lastX,lastZ;
 function drawListener(){
   const x=X(listener.x),z=Z(listener.z);
   if(x===lastX&&z===lastZ)return;
   ctx.drawImage(base,0,0);lastX=x;lastZ=z;
   ctx.beginPath();ctx.arc(x,z,9,0,Math.PI*2);
   ctx.fillStyle='#ffcd49';ctx.fill();ctx.lineWidth=3;ctx.strokeStyle='#293459';ctx.stroke();
   ctx.fillStyle='#293459';ctx.fillRect(x-4,z-3,2,4);ctx.fillRect(x+2,z-3,2,4);
   ctx.fillStyle='#12bdb4';ctx.beginPath();ctx.arc(x,z-4,10,Math.PI,2*Math.PI);ctx.fill();
   ctx.fillStyle='#dFFFF7';ctx.fillRect(x-11,z-5,22,3);
 }
 function render(listen){
   drawListener();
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
   const source=(winner?zoneName(winner):kept?'Continuing':'Level')+' → '+(theme?.name||'Silence');
   if(announce.textContent!==source)announce.textContent=source;
   const description=[
     'X '+listener.x.toFixed(1)+' · Y '+listener.y.toFixed(1)+' · Z '+listener.z.toFixed(1),
     source,
     'Layer '+Math.round(extra*100)+'%',...playing,
     mix.filter<17999?Math.round(mix.filter)+' Hz':null,...events,
     filter.checked?phase+' · '+clock.calendar.season+' · '+mix.closed+' closed':null,
     quiet.length?'Lower priority · '+quiet.map(zoneName).join(', '):null,
     ...audible.map(v=>zoneName(v.zone)+' '+Math.round(v.gain*100)+'%'),
     mix.missing.length?'Unknown track '+mix.missing.join(', '):null,...issues
   ].filter(Boolean).join(' · ');
   if(label.textContent!==description)label.textContent=description;
 }
 const height=h('input',{type:'number',step:.25,style:{width:'82px'},oninput:e=>{
   const value=e.target.valueAsNumber;
   if(Number.isFinite(value)){listener.y=value;paintBase();render(true)}
 }});
 const select=h('select',{'aria-label':'Map region',onchange:e=>focus(+e.target.value)},
   zones.map((z,i)=>h('option',{value:i},(i+1)+' · '+zoneName(z)+' · '+(z.part.props.musicCue||'Layer'))));
 const initial=zones.findIndex(z=>ed.selection?.has?.(z.part.id));
 let region=0,zoom=1,fit=1;
 function focus(i){
   region=i;select.value=String(i);
   const zone=zones[i],radius=2*Math.max(zone.scale.x,zone.scale.z);
   const padding=zone.part.props.musicSpatial?0:+(zone.part.props.musicMargin??.35);
   // Include the outer band in the initial view, even on a rotated box.
   const reach=radius+(Number.isFinite(padding)?Math.max(0,padding):0);
   fit=Math.min(26,(H/2-19)/(Math.max(.5,reach)*(zone.round?1:Math.SQRT2)));
   zoom=1;scale=fit;cx=zone.pos.x;cz=zone.pos.z;
   listener.x=cx;listener.z=cz;listener.y=zone.pos.y+.1;height.value=listener.y.toFixed(2);
   paintBase();render(false);
 }
 function paintBase(){
   lastX=null;
   const i=region;
   g.fillStyle='#202e48';g.fillRect(0,0,W,H);
   for(const p of level.parts){
     if(p.type==='trigger_zone'||!p.pos)continue;
     const x=X(p.pos[0]),z=Z(p.pos[2]);
     const size=ed.def?.(p.type)?.size||[1,1,1],w=(p.scale?.[0]||1)*size[0]*scale,d=(p.scale?.[2]||1)*size[2]*scale;
     if(x< -w-d||x>W+w+d||z< -w-d||z>H+w+d)continue;
     g.save();g.translate(x,z);g.rotate(-partYaw(p));g.fillStyle=p.type==='start'?'#68edb3':'#44597a';
     g.fillRect(-w/2,-d/2,w,d);g.strokeStyle='#263a59';g.lineWidth=1;g.strokeRect(-w/2,-d/2,w,d);g.restore();
   }
   // Place numbered badges independently from the listener. Concentric
   // volumes are common for a core theme and its wider fade region.
   const badges=[],used=new Set();
   zones.forEach((z,j)=>{
     const o=z.part.props,w=2*scale*z.scale.x,d=2*scale*z.scale.z;
     g.save();g.translate(X(z.pos.x),Z(z.pos.z));g.rotate(-z.yaw);
     const level=listener.y<z.pos.y?'↑':listener.y>z.pos.y+3*z.scale.y?'↓':'';
     g.globalAlpha=level ? .34 : 1;
     const color=o.musicSpatial?'#ff95c3':'#64e9ff';
     g.lineWidth=i===j?3:2;g.strokeStyle=color;g.fillStyle=color+'3c';
     const outline=(a,b)=>{g.beginPath();if(z.round)g.ellipse(0,0,a,b,0,0,2*Math.PI);else g.rect(-a,-b,2*a,2*b);g.stroke()};
     outline(w,d);g.fill();
     const inner=listeningBand(z.round,w/scale,d/scale,o);
     if(inner){
       g.strokeStyle=o.musicSpatial?'#ff95c3':'#73ffe4';
       g.setLineDash([4,4]);outline(inner[0]*scale,inner[1]*scale);
     }
     if(!o.musicSpatial){
       const pad=(o.musicMargin??.35)*scale;
       if(pad>0){g.strokeStyle='#ffc260';g.setLineDash([3,4]);outline(w+pad,d+pad)}
     }
     g.restore();
     const x=X(z.pos.x),y=Z(z.pos.z);
     if(x<0||x>W||y<0||y>H)return;
     const col=Math.max(0,Math.min(21,Math.round(x/38)));
     const row=Math.max(0,Math.min(10,Math.round((y-38)/29)));
     const slots=[[0,0],[-1,0],[0,1],[-1,1],[1,0],[-2,0],[1,1],[-2,1]];
     for(const [dx,dy] of slots){
       const a=col+dx,b=row+dy,slot=b*22+a;
       if(used.has(slot)||a<0||a>21||b<0||b>10)continue;
       used.add(slot);
       badges.push({x:20+a*38,y:17+b*29,color,level,j});
       break;
     }
   });
   g.save();
   g.font='bold 14px system-ui';g.textAlign='center';g.textBaseline='middle';
   for(const pin of badges){
     const {x,y,j,color,level}=pin;
     const text=(j+1)+level,wide=Math.min(36,Math.ceil(g.measureText(text).width+12));
     g.fillStyle=j===region?'#f5ffec':'#17223b';g.strokeStyle=color;g.lineWidth=2;
     g.beginPath();g.roundRect(x-wide/2,y-11,wide,22,8);g.fill();g.stroke();
     g.fillStyle=j===region?'#152242':'#fff';g.fillText(text,x,y,wide-6);
   }
   g.restore();
   legend.textContent=(W/scale).toFixed(1)+' m across · Cyan zones · Pink speakers · Dashed full layer or half volume · Gold exit · ↑ Above · ↓ Below';
   smaller.disabled=zoom<=.125;larger.disabled=zoom>=4;
 }
 function changeZoom(by){
   zoom=Math.max(.125,Math.min(4,zoom*by));scale=fit*zoom;
   cx=listener.x;cz=listener.z;paintBase();drawListener();
 }
 function move(e){
   const r=canvas.getBoundingClientRect();
   // Keep the listener on the canvas when a captured pointer leaves it.
   const x=Math.max(12,Math.min(W-12,(e.clientX-r.left)*W/r.width));
   const y=Math.max(12,Math.min(H-12,(e.clientY-r.top)*H/r.height));
   listener.x=cx+(x-W/2)/scale;listener.z=cz+(y-H/2)/scale;
   render(true);
 }
 canvas.onpointerdown=e=>{canvas.focus({preventScroll:true});canvas.setPointerCapture(e.pointerId);move(e)};
 canvas.onpointermove=e=>{if(canvas.hasPointerCapture(e.pointerId))move(e)};
 canvas.onkeydown=e=>{
   if(e.key==='Home'){e.preventDefault();focus(region);return}
   const d={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
   if(!d)return;
   e.preventDefault();
   const step=e.shiftKey ? .1 : .5;
   listener.x+=d[0]*step;listener.z+=d[1]*step;
   if(Math.abs(listener.x-cx)*scale>W/2-18||Math.abs(listener.z-cz)*scale>H/2-18){
     cx=listener.x;cz=listener.z;paintBase();
   }
   render(true);
 };
 const button=(title,fn)=>h('button',{type:'button',onclick:fn},title);
 const smaller=button('Zoom out',()=>changeZoom(.5)),larger=button('Zoom in',()=>changeZoom(2));
 const controls=h('div',{class:'bar'},select,h('label',{},'Y metres',height),
   button('Listen here',()=>render(true)),smaller,larger,button('Centre zone',()=>focus(region)));
 el.append(controls,settings,h('div',{class:'map-layout'},canvas,h('div',{class:'map-report'},label,status,legend,announce)),
   h('p',{class:'hint'},'Drag or use arrows. Hold Shift for 10 cm steps. Home returns to the selected zone. Apply schedules previews the date and weather with save flags off. Built-in themes use toy arrangements. Test entry and exit jingles in play.'));
 focus(initial<0?0:initial);
 return el;
}
