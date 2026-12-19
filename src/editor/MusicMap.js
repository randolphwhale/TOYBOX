import {calendarInfo,civilDay,matchesSchedule} from '../systems/calendar.js';
// Lightweight plan view. Rasterize part footprints once per selected region,
// never on every pointer event. Audition on independent preview buses only.
import {h} from './dom.js';
import {partYaw} from '../core/math.js';
import {zoneFromPart,edgeOf,speakerAt,strongest} from '../audio/zoneMix.js';
import {TRACKS,resolveTrack,previewScore} from '../audio/musicEngine.js';
import {remix} from '../audio/score.js';
import {pickTrack} from '../audio/director.js';
const zoneName=z=>z.part.props.name||z.part.id;
export function musicMap(ed,level,key,draft,claim){
 const zones=level.parts.filter(p=>p.type==='trigger_zone'&&(p.props?.musicCue||+p.props?.musicLayer)).map(zoneFromPart);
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
 const listener={x:0,y:0,z:0};
 let scale,cx,cz,active=false,previous=null;
 const X=x=>W/2+(x-cx)*scale,Z=z=>H/2+(z-cz)*scale;
 const cache=new Map(),players=new Map();
 // Keep this map independent of a running world, its saves and its wall clock.
 const calendar=level.settings.calendar||{};
 const filter=h('input',{type:'checkbox',onchange:()=>render(true)});
 const day=h('input',{type:'date',value:civilDay(calendar.date)!=null?calendar.date:'2026-12-18',onchange:()=>render(true)});
 const time=h('input',{type:'time',value:'12:00',onchange:()=>render(true)});
 const weather=h('select',{'aria-label':'Simulated weather',onchange:()=>render(true)},['clear','rain','storm','snow','fog'].map(v=>h('option',{value:v},v)));
 const settings=h('div',{class:'bar'},h('label',{},filter,'Apply schedules'),h('label',{},'Date',day),h('label',{},'Time',time),weather);

 const main=level.settings.musicTrack||pickTrack(level).id;
 const song=id=>{
   if(id==='silence')return null;
   if(cache.has(id))return cache.get(id);
   const name=String(id||'').replace(/^song:/,''),saved=name===key?draft:level.ext?.songs?.[name];
   const tr=TRACKS[resolveTrack(id)];
   const score=saved?.version===2?saved:tr&&!tr.song?remix(tr):null;
   cache.set(id,score);return score;
 };
 const stop=()=>{
   active=false;previous=null;
   for(const v of players.values())v.end();
   players.clear();
 };
 function render(listen){
   ctx.drawImage(base,0,0);
   const x=X(listener.x),z=Z(listener.z);
   ctx.beginPath();ctx.arc(x,z,9,0,Math.PI*2);
   ctx.fillStyle='#ffcd49';ctx.fill();ctx.lineWidth=3;ctx.strokeStyle='#293459';ctx.stroke();
   ctx.fillStyle='#293459';ctx.fillRect(x-4,z-3,2,4);ctx.fillRect(x+2,z-3,2,4);
   const voices=[],areas=[],missing=[];
   const [hour,minute]=(time.value||'12:00').split(':').map(Number),hours=hour+minute/60;
   const phase=hours>=5&&hours<7.5?'dawn':hours>=7.5&&hours<17?'day':hours>=17&&hours<19.5?'dusk':'night';
   const clock={phase,hours,calendar:calendarInfo(civilDay(day.value)??0,calendar)};
   const night=phase==='night'?1:phase==='day'?0:.5;
   const layers={night,day:1-night,spring:0,summer:0,autumn:0,winter:0,[clock.calendar.season]:1,rain:['rain','storm'].includes(weather.value)?1:0,snow:weather.value==='snow'?1:0};
   let closed=0;

   for(const z of zones){
     if(listener.y<z.pos.y||listener.y>z.pos.y+3*z.scale.y||edgeOf(z,listener)<0)continue;
     const o=z.part.props;
     if(filter.checked&&((o.musicTime&&o.musicTime!=='any'&&o.musicTime!==clock.phase)||(o.musicSchedule&&!matchesSchedule(o.musicSchedule,clock,weather.value)))){closed++;continue}
     if(o.musicCue&&o.musicCue!=='silence'&&!song(o.musicCue))missing.push(o.musicCue);
     if(o.musicSpatial){
       const v=speakerAt(z,listener);
       if(v.gain>.0001&&song(o.musicCue))voices.push(v);
     }else areas.push(z);
   }
   const volume=z=>z.scale.x*z.scale.y*z.scale.z*(z.round?Math.PI/4:1);
   areas.sort((a,b)=>(+b.part.props.musicPriority||0)-(+a.part.props.musicPriority||0)||volume(a)-volume(b)||String(a.part.id).localeCompare(String(b.part.id)));
   const winner=areas[0],props=winner?.part.props||{},id=props.musicCue||main;
   const extra=(+props.musicLayer||0)*(+props.musicFeather>0?Math.min(1,edgeOf(winner,listener)/+props.musicFeather):1);
   const next=new Set();
   if(listen&&!active){claim(stop);active=true}
   function play(tag,score,level,pan,fade,exit){
     if(!active||!score)return;
     next.add(tag);
     let v=players.get(tag);
     if(!v){
       const mix={intensity:extra};
       const end=previewScore(score,null,null,mix,false,'map');
       players.set(tag,v={end,mix,exit});
     }
     Object.assign(v.mix,layers);v.mix.intensity=extra;v.exit=exit;
     if(v.level!==level||v.pan!==pan)v.end.place?.(level,pan,v.level==null?fade:.1);
     v.level=level;v.pan=pan;
   }
   const theme=id==='silence'?null:song(id)||song(main);
   const fade=props.musicFade??previous?.musicExit??1;
   play('theme:'+id,theme,1,0,fade,fade);
   const audible=id==='silence'?[]:strongest(voices);
   for(const {zone,gain,pan} of audible){
     const o=zone.part.props;
     play(zone,song(o.musicCue),gain,pan,o.musicFade??.25,o.musicExit??.2);
   }
   for(const [k,v] of players)if(!next.has(k)){v.end(typeof k==='string'?fade:v.exit);players.delete(k)}
   previous=props;
   label.textContent='X '+listener.x.toFixed(1)+' · Z '+listener.z.toFixed(1)+' · '+(winner?zoneName(winner):'Level')+' → '+(theme?.name||'Silence')+
     ' · Layer '+Math.round(extra*100)+'%'+(props.musicSync&&props.musicSync!=='now'?' · in play on next '+props.musicSync:'')+
     (filter.checked?' · '+phase+' · '+clock.calendar.season+' · '+closed+' closed':'')+
     (areas.length>1?' · '+(areas.length-1)+' lower priority':'')+
     audible.map(v=>' · '+zoneName(v.zone)+' '+Math.round(v.gain*100)+'%').join('')+
     (missing.length?' · Unknown track '+missing.join(', '):'');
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
     g.restore();g.font='bold 16px sans-serif';g.fillStyle='#fff';g.fillText(String(j+1),X(z.pos.x)+10,Z(z.pos.z)-10);
   });
   legend.textContent='Cyan theme zones · Pink speakers · Dashed fade bands · '+(W/scale).toFixed(1)+' m wide';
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
 el.append(h('div',{class:'bar'},select,h('label',{},'Y metres',height),h('button',{type:'button',onclick:()=>render(true)},'Listen here')),settings,canvas,label,legend,
   h('p',{class:'hint'},'Drag the listener or use arrow keys. Footprints show nearby pieces from above. Preview starts transitions immediately. Apply schedules tests the chosen time and weather with save flags off. Built-in music uses a toy arrangement. Test in play for exact beat changes, time and weather.'));
 focus(0);
 return el;
}
