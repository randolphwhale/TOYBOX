// A calibration belongs to this device. Cabinet offsets remain maker data.
// Tournament entries share the existing ranked score namespace. The medal
// wallet takes the best result per game so replaying a date cannot mint tickets.
import {civilDay,dateLabel,localTime} from '../../systems/calendar.js';
import {goals,medals,rank} from './prizes.js';
const OFFSET_KEY='toybox.arcade.tap.v1';
const clamp=n=>Math.max(-150,Math.min(150,Math.round(n||0)));
export function latency(){
  try{return clamp(+localStorage.getItem(OFFSET_KEY))}catch{return 0}
}
export function rememberLatency(ms){
  try{localStorage.setItem(OFFSET_KEY,String(clamp(ms)));return true}catch{return false}
}
export function medianTap(offsets){
  if(offsets.length<4)return null;
  const a=offsets.slice().sort((x,y)=>x-y),mid=Math.floor(a.length/2);
  return clamp(a.length%2?a[mid]:(a[mid-1]+a[mid])/2);
}
export function cabinetDay(ctx){
  const clock=ctx?.clock,cal=clock?.calendar;
  if(clock?.preview||cal?.preview)return '';
  // The fallback clock is consulted only on explicitly dated cabinets.
  return cal?.date||dateLabel(localTime().day);
}
export function tournamentDate(opts){
  return typeof opts.tournament==='string'&&civilDay(opts.tournament)!=null?opts.tournament:'';
}
export function currentEvent(opts){
  const day=tournamentDate(opts);
  return day&&day===opts.today?.()?day:'';
}
export function boardKey(m,practice=m.practice,day=''){
  const id=m.game.id;
  const explicit=String(m.opts.board||'').trim().slice(0,40);
  const custom=id==='beat_tapper'&&m.opts.chart;
  const name=explicit||(custom?'song:'+(m.opts.chartKey||custom.name):'');
  return id+(practice?'|rehearse:'+m.practiceRate:'')+
    (name||day?'|board:'+name:'')+(day?'|event:'+day:'');
}
export const canView=m=>m.game.id==='beat_tapper'||m.opts.medals||!!tournamentDate(m.opts);

export function beginCalibration(m){
  m.mode='calibration';m.modeT=0;
  m.sync={beat:0,samples:[],last:-1,estimate:null};
}
export function updateCalibration(m,pad){
  const state=m.sync,t=m.modeT,beat=Math.floor(t*2+1e-7);
  if(pad.up||pad.down){m.mode='records';m.modeT=0;return}
  if(beat>state.beat&&beat<=10){
    state.beat=beat;
    m.api.note(beat%2?7:12,'bell',.75,.12);
  }
  if(t<5.25){
    if(pad.a){
      const nearest=Math.round(t*2);
      if(nearest>=3&&nearest<=10&&nearest>state.last){
        state.last=nearest;
        state.samples.push(Math.round((t-nearest*.5)*1000));
      }
    }
    return;
  }
  state.estimate=medianTap(state.samples);
  if(pad.a){
    if(state.estimate==null){beginCalibration(m);return}
    m.latency=state.estimate;
    m.durable=rememberLatency(m.latency);
    m.mode='records';m.modeT=0;
  }
}
export function drawCalibration(m,g){
  const {rect,text,circ}=m.api;
  const {beat,samples,estimate}=m.sync;
  rect(g,0,0,160,144,'#16244a');
  text(g,'TAP WITH THE BELL',80,9,'#ffd870',2,'center');
  if(m.modeT<5.25){
    const phase=m.modeT*2%1;
    const flash=beat>0&&phase<.13;
    rect(g,20,60,120,2,'#526597');
    circ(g,80,61,16,flash?'#fff0b7':'#8453ac');
    circ(g,80,61,10,flash?'#ffbb45':'#29224f');
    for(const dir of [-1,1])circ(g,80+dir*58*(1-phase),61,4,'#8efeea');
    text(g,beat<2?'LISTEN':'JUMP',80,85,'#fff',2,'center');
    for(let i=0;i<8;i++)rect(g,25+i*14,105,10,4,i<samples.length?'#89ffce':'#556299');
    text(g,samples.length+' OF 8',80,116,'#ffd870',1,'center');
  }else{
    text(g,estimate==null?'NEED FOUR TAPS':(estimate>0?'+':'')+estimate+' MS',80,45,'#89ffce',2,'center');
    text(g,estimate==null?'JUMP TO RETRY':'JUMP TO KEEP',80,83,'#fff',1,'center');
    text(g,'SAVED ON THIS DEVICE ONLY',80,97,'#b8d2ff',1,'center');
  }
  text(g,'UP OR DOWN TO CANCEL',80,132,'#b8d2ff',1,'center');
}
export function drawRecords(m,g){
  const {rect,text,circ}=m.api, id=m.game.id;
  const best=key=>m._scores()[key]||0;
  const standard=best(boardKey(m,false)),practice=best(boardKey(m,true));
  const day=tournamentDate(m.opts);
  const result=day?best(boardKey(m,false,day)):0;
  const record=Math.max(standard,result);
  rect(g,0,0,160,144,'#17204a');
  text(g,'MEDAL SHELF',80,7,'#ffe19c',2,'center');
  text(g,String(m.opts.board||m.opts.chart?.name||m.game.title).slice(0,35),80,23,'#8af7df',1,'center');
  for(const [i,t] of (goals[id]||[]).entries()){
    const x=32+i*48,active=rank(id,record)>i;
    const ink=active?['#ffa461','#e0edf7','#ffdd54'][i]:'#607295';
    rect(g,x-5,34,10,12,'#ea587e');
    circ(g,x,45,8,ink);circ(g,x,45,5,'#17204a');
    text(g,medals[i+1][0],x,43,ink,1,'center');
    text(g,String(t),x,57,ink,1,'center');
  }
  text(g,'BEST '+standard+'    PRACTICE '+practice,80,69,'#fff',1,'center');
  if(day){
    text(g,(day===currentEvent(m.opts)?'TODAY ':'EVENT ')+day,80,81,'#ffd870',1,'center');
    text(g,'SCORE '+result+(m.target?'   GOAL '+m.target:''),80,91,'#ffd870',1,'center');
  }else if(m.target)text(g,'GOAL '+m.target,80,85,'#ffd870',1,'center');
  if(id==='beat_tapper'){
    text(g,'JUMP TO CALIBRATE   '+m.latency+' MS',80,105,'#8af7df',1,'center');
    text(g,m.durable===false?'SESSION ONLY':'CROUCH TO RESET',80,116,'#aac8fc',1,'center');
  }
  text(g,'UP OR DOWN FOR TITLE',80,132,'#fff',1,'center');
}
