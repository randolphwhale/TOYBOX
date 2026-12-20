import {h} from '../dom.js';
import {DRUMS,pitchName} from '../../audio/score.js';
import {STEP_TICKS,noteTicks} from '../../audio/arrangement.js';

export const SCALES=[
  ['all','Chromatic',null],
  ['major','C major',[0,2,4,5,7,9,11]],
  ['minor','A minor',[0,2,4,5,7,9,11]],
  ['pentatonic','C pentatonic',[0,2,4,7,9]]
];

export function makeRoll({song,track,pattern,detail,oct,ui,paint,beat,bellAt},actions){
  const lane=song.tracks[track],drums=lane.voice==='drum';
  const pitches=drums?[]:(detail?Array.from({length:13},(_,i)=>12-i):[9,7,4,2,0]).map(n=>n+oct*12);
  const span=detail?1:2,size=song.sig*8,cols=size/span;
  const drum=drums?track:song.tracks.findIndex(t=>t.voice==='drum');
  const rows=pitches.map(p=>[track,p,pitchName(p)]);
  if(drum>=0)for(let i=(drums?8:3)-1;i>=0;i--)rows.push([drum,i,DRUMS[song.tracks[drum].pads?.[i]??i]]);
  const scale=SCALES.find(([id])=>id===ui.scale)?.[2];
  const el=h('div',{class:'roll',role:'group','aria-label':'Notes, arrows to move, Space to hear, Enter to stamp, Delete to erase',
    style:{'--n':cols,'--w':(detail?890:580)+'px','--height':(detail?24:32)+'px'},
    oncontextmenu:e=>e.preventDefault()});
  const matrix=[],columns=[],lookup=new Map();
  let cursor,drag,anchor=null;
  const focusCell=(cell,focus=true,announce=true)=>{
    if(!cell)return;
    if(cursor)cursor.el.tabIndex=-1;
    cursor=cell;cursor.el.tabIndex=0;
    Object.assign(ui.cursor,{step:cell.step,i:cell.i,pitch:cell.pitch});
    if(announce)actions.cursor(cell);
    if(focus)cell.el.focus({preventScroll:false});
  };
  const visibleNotes=(cell)=>song.tracks[cell.i].notes.filter(n=>n.pattern===pattern&&n.pitch===cell.pitch&&
    n.step>=cell.step&&n.step<cell.step+span);
  const pick=(cell,add=false)=>{
    if(!add||(ui.selected&&!song.tracks[cell.i].notes.includes(ui.selected)))ui.selection.clear();
    for(const n of visibleNotes(cell)){
      if(add&&ui.selection.has(n))ui.selection.delete(n);
      else ui.selection.add(n);
    }
    ui.selected=[...ui.selection].at(-1)??null;
  };
  function range(a,b){
    ui.selection.clear();
    for(let y=Math.min(a.y,b.y);y<=Math.max(a.y,b.y);y++){
      for(let x=Math.min(a.x,b.x);x<=Math.max(a.x,b.x);x++){
        const c=matrix[y][x];
        if(c.i!==a.i)continue;
        for(const n of visibleNotes(c))ui.selection.add(n);
      }
    }
    ui.selected=[...ui.selection].at(-1)??null;
    refresh();actions.selection();
  }
  function erase(cell){
    const notes=visibleNotes(cell);
    if(!notes.length)return;
    song.tracks[cell.i].notes=song.tracks[cell.i].notes.filter(n=>!notes.includes(n));
    ui.selection.clear();ui.selected=null;
  }
  function add(cell){
    const n=actions.place(cell.i,cell.pitch,cell.step,span);
    if(!n)return null;
    ui.selected=n;ui.selection.clear();ui.selection.add(n);
    actions.audition(cell.i,cell.pitch);
    return n;
  }
  function stroke(cell,e){
    if(e.button!==0&&e.button!==2)return;
    e.preventDefault();focusCell(cell);anchor=cell;
    const occupied=visibleNotes(cell);
    const complex=occupied.length>1||occupied.some(n=>n.step!==cell.step||n.delay||n.slide||n.length>size-n.step);
    // Stamps can fold triplets and late notes into a single button. Preserve
    // their timing on a first click. Delete or the eraser is explicit.
    if(e.shiftKey||e.ctrlKey||e.metaKey||ui.tool==='select'||(e.button===0&&ui.tool!=='erase'&&complex)){
      pick(cell,e.ctrlKey||e.metaKey);
      drag={box:!e.ctrlKey&&!e.metaKey,last:cell};
    }else{
      actions.remember();
      if(e.button===2||ui.tool==='erase'||occupied.length){
        drag={erase:true,explicit:e.button===2||ui.tool==='erase',last:cell};erase(cell);
      }else drag={note:add(cell),i:cell.i,last:cell};
    }
    if(e.pointerId!=null)try{el.setPointerCapture(e.pointerId)}catch{}
    refresh();actions.selection();
  }
  function extend(cell){
    if(!drag||drag.last===cell)return;
    if(drag.box){range(anchor,cell);drag.last=cell;return}
    if(drag.erase){
      const notes=visibleNotes(cell);
      if(drag.explicit||(notes.length===1&&notes[0].step===cell.step&&!notes[0].delay&&!notes[0].slide&&notes[0].length<=size-cell.step))erase(cell);
    }
    else if(drag.note){
      if(drag.i===cell.i&&drag.note.pitch===cell.pitch){
        const start=drag.note.step+drag.note.delay;
        drag.note.length=Math.max(1/STEP_TICKS,cell.step+cell.span-start);
      }else if(!visibleNotes(cell).length){
        drag.note=add(cell);drag.i=cell.i;
      }
    }
    drag.last=cell;
  }
  el.onpointermove=e=>{
    if(!drag||!e.buttons)return;
    const cell=lookup.get(document.elementFromPoint(e.clientX,e.clientY));
    if(!cell||drag.last===cell)return;
    const x=drag.last.x,y=drag.last.y;
    const steps=Math.max(Math.abs(x-cell.x),Math.abs(y-cell.y));
    if(drag.box)extend(cell);
    else for(let i=1;i<=steps;i++)extend(matrix[Math.round(y+(cell.y-y)*i/steps)][Math.round(x+(cell.x-x)*i/steps)]);
    focusCell(cell,false);refresh();actions.selection();
  };
  function release(){
    if(!drag)return;
    const changed=drag.erase||drag.note;
    drag=null;
    if(changed)actions.edited();
    else actions.inspect();
  }
  function keyDown(e,c){
    const delta={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]}[e.key];
    if(delta){
      e.preventDefault();
      const next=matrix[c.y+delta[1]]?.[c.x+delta[0]];
      if(!next)return;
      if(e.shiftKey){anchor??=c;range(anchor,next)}
      else anchor=null;
      focusCell(next);return;
    }
    if(e.ctrlKey||e.metaKey){
      const action={a:'all',c:'copy',v:'paste',d:'repeat'}[e.key.toLowerCase()];
      if(action){e.preventDefault();actions.command(action,c)}
      return;
    }
    if(e.key===' '){
      e.preventDefault();if(!e.repeat)actions.audition(c.i,c.pitch);
    }else if(e.key==='Enter'){
      e.preventDefault();
      if(visibleNotes(c).length){pick(c);actions.inspect();return}
      actions.remember();add(c);actions.edited();
    }else if(['Delete','Backspace'].includes(e.key)){
      e.preventDefault();
      if(ui.selection.size>1)actions.command('delete',c);
      else if(visibleNotes(c).length){actions.remember();erase(c);actions.edited()}
    }else if(e.key.toLowerCase()==='m'){
      e.preventDefault();actions.cue(c.step);
    }
  }
  el.append(h('span',{class:'ruler pattern'},'PATTERN '+String.fromCharCode(65+pattern)));
  for(let x=0;x<cols;x++){
    const step=x*span;
    const mark=song.markers.find(m=>m.pattern===pattern&&m.step>=step&&m.step<step+span);
    const text=mark?'◆':step%4===0?String(1+Math.floor(step%(song.sig*4)/4)):'·';
    const title=(mark?'Edit '+mark.name:'Add cue')+' at step '+(step+1);
    const key=h('button',{class:'ruler'+(mark?' cue':''),type:'button',title,'aria-label':title,
      tabindex:-1,onclick:()=>actions.cue(mark?.step??step)});
    if(beat){
      key.classList.add(beat(step)?'solid':'ghost');
      if(bellAt?.(step)||span===2&&bellAt?.(step+1)){
        key.classList.add('bell');
        key.title+=' · warning bell';
        key.setAttribute('aria-label',key.title);
      }
    }
    columns.push({step,key,text,entries:[]});el.append(key);
  }
  rows.forEach(([i,pitch,name],y)=>{
    const key=h('button',{type:'button',class:'key'+(name.includes('♯')?' black':''),
      'aria-label':'Hear '+name,onclick:()=>actions.record(i,pitch,span)},name);
    el.append(key);matrix[y]=[];
    for(let x=0;x<cols;x++){
      const step=x*span;
      const target=h('button',{type:'button',class:step===song.sig*4?'mid':step%4===0?'beat':'',
        style:{'--paint':paint[i%paint.length]},tabindex:-1});
      if(scale&&i!==drum&&!scale.includes((pitch%12+12)%12))target.classList.add('accidental');
      const cell={el:target,i,pitch,step,span,x,y,name};
      matrix[y].push(cell);columns[x].entries.push(cell);lookup.set(target,cell);el.append(target);
      target.onfocus=()=>focusCell(cell,false);
      target.onpointerdown=e=>stroke(cell,e);
      target.onkeydown=e=>keyDown(e,cell);
    }
  });
  const row=rows.findIndex(([i,p])=>i===ui.cursor.i&&p===ui.cursor.pitch);
  const fallback=rows.findIndex(([i,p])=>i===track&&p===oct*12);
  const col=Math.min(cols-1,Math.max(0,Math.floor(ui.cursor.step/span)||0));
  focusCell(matrix[row>=0?row:Math.max(0,fallback)][col],false,false);

  function refresh(){
    const groups=new Map(),heights=new Set(),columnNotes=columns.map(()=>[]);
    let n=0;
    for(const i of new Set(rows.map(r=>r[0]))){
      for(const note of song.tracks[i].notes){
        if(note.pattern!==pattern)continue;
        const key=i+'/'+note.pitch;
        if(!groups.has(key))groups.set(key,[]);
        groups.get(key).push(note);
        if(i===track){
          n++;columnNotes[Math.floor(note.step/span)]?.push(note);
        }
      }
    }
    for(const [x,column] of columns.entries()){
      const notes=columnNotes[x];
      const voices=new Set(notes.map(n=>n.pitch)).size;
      const stamp=voices>1?' ×'+voices:'';
      column.key.textContent=column.text+stamp;
      for(const c of column.entries){
        if(c.i===track)heights.add(c.pitch);
        const notes=groups.get(c.i+'/'+c.pitch)||[];
        const starts=notes.filter(n=>n.step>=c.step&&n.step<c.step+span);
        const held=notes.some(n=>n.step<c.step&&n.step+n.delay+n.length>c.step);
        const cross=song.order.length===1&&notes.some(n=>n.step+n.delay+n.length>size+c.step);
        const n=starts[0];
        const offset=starts.some(n=>n.delay||n.step!==c.step);
        const chosen=starts.some(n=>ui.selection.has(n));
        const tied=n&&n.step+n.delay+n.length>size;
        const select=c.el.classList;
        select.toggle('dot',!!n);select.toggle('tail',!n&&(held||cross));
        select.toggle('cursor',chosen);select.toggle('tie',!!tied);
        c.el.style.setProperty('--velocity',String(n?Math.min(100,n.velocity*80):0)+'%');
        const single=starts.length===1&&!n.slide;
        select.toggle('stamp',single&&!offset);select.toggle('delayed',single&&offset);
        c.el.textContent=starts.length>1?String(starts.length):n?.slide?'↗':'';
        c.el.setAttribute('aria-pressed',String(!!n));
        const detail=n?(starts.length>1?' · '+starts.length+' notes':'')+
          ' · '+noteTicks(n)+' ticks · '+Math.round(100*n.velocity)+'% · '+
          Math.round((n.step-c.step+n.delay)*STEP_TICKS)+' ticks after grid'+
          (tied?' · sustained across bar':'')+(chosen?' · selected':''):held||cross?' · held':' · empty';
        const label=c.name+' bar '+(c.step<song.sig*4?1:2)+' beat '+(1+(c.step%(song.sig*4))/4)+detail;
        c.el.setAttribute('aria-label',label);
        c.el.title=label;
      }
    }
    const hidden=lane.notes.filter(n=>n.pattern===pattern&&(!heights.has(n.pitch)||n.step>=size));
    actions.summary(n,hidden);
  }
  let live=-1;
  function pulse(step){
    const x=step<0?-1:Math.floor(step/span);
    if(x===live)return;
    for(const i of [live,x]){
      if(!columns[i])continue;
      const {key,entries}=columns[i];
      key.classList.toggle('live',i===x);
      for(const c of entries)c.el.classList.toggle('live',i===x);
    }
    live=x;
  }
  return {el,refresh,release,pulse,focus:()=>cursor?.el.focus({preventScroll:true})};
}
