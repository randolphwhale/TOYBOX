import {colourNote} from './species.js';
import {palette,coverage} from '../gfx/appearance.js';
import {colourFamilies,recolouring,shiftColour,paletteShift,slotDesign} from '../gfx/paletteShades.js';
// Appearance section (props panel). Successor layout, top to bottom:
// - the piece's own look options (def.appearanceOptions: [{key, label, options: [[value, word], ...], tip}]), as word toggles;
// - Colours, on a flat painter's palette: thumb hole on the right, one paint blob per colour in a half circle on the left. Pieces with a designed palette (def.palette: [{key, label, design(part)}])
//   show those few colours. Other successor pieces show their main colours, worked out from the model. Either way the close
//   shades follow (gfx/paletteShades.js, stored in $look.palette). Pieces only in the legacy library, and pieces with
//   def.manyColours but no palette, show every colour of their materials (stored in $look.colors, as before). Click a blob to change it; the small arrow puts it back;
// - visibility, shadow, camera and false-terrain settings as before.
const CSS=`
.tb-paints{position:relative;width:100%;max-width:276px;aspect-ratio:260/180;margin:6px auto 14px}
.tb-paints>svg{position:absolute;inset:0;width:100%;height:100%;display:block}
.tb-paint{position:absolute;aspect-ratio:1;transform:translate(-50%,-50%)}
.tb-paint button.blob{position:absolute;inset:0;border-radius:50%;border:3px solid #fff;padding:0;box-sizing:border-box;cursor:pointer;transition:transform .12s ease-out}
/* a pale colour gets a darker rim, so white paint does not read as another hole */
.tb-paint button.blob.pale{border-color:#a9b7d8}
.tb-paints.small .tb-paint button.blob{border-width:2px}
.tb-paint button.blob:hover{transform:scale(1.1)}
.tb-paint button.blob:focus-visible{outline:2.5px solid var(--blue2,#2f6fe6);outline-offset:1px}
.tb-paint:hover,.tb-paint:focus-within{z-index:1}
.tb-paint span{position:absolute;left:calc(100% + 7px);top:50%;transform:translateY(-50%);font:800 12px/1 var(--font,system-ui);color:var(--ink,#2a3252);white-space:nowrap;pointer-events:none}
.tb-paint .undo{position:absolute;top:-5px;right:-5px;width:18px;height:18px;border-radius:50%;border:0;background:var(--ink,#2a3252);color:#fff;font:900 11px/18px var(--font,system-ui);cursor:pointer;padding:0}
.tb-paints.small .undo{width:15px;height:15px;font-size:9px;line-height:15px}
.tb-paints .none{position:absolute;left:12%;top:50%;width:50%;transform:translateY(-50%);font:700 12px/1.35 var(--font,system-ui);color:var(--ink2,#5b6488)}
.tb-paint input[type=color]{position:absolute;width:1px;height:1px;opacity:0;pointer-events:none;left:50%;top:100%}
.tb-wordtoggle{display:inline-flex;border-radius:10px;background:var(--soft,#f1f4fa);padding:3px;gap:3px}
.tb-wordtoggle button{border:0;border-radius:8px;padding:6px 14px;background:transparent;font:800 12px/1 var(--font,system-ui);color:var(--ink2,#4a5578);cursor:pointer}
.tb-wordtoggle button.on{background:#fff;color:var(--ink,#2a3252);box-shadow:0 1px 3px rgba(0,0,0,.15)}
.tb-apsub{font:800 11px/1 var(--font,system-ui);text-transform:uppercase;letter-spacing:.6px;color:var(--ink3,#7a84a3);margin:10px 0 6px}`;
function injectCss(){ if(typeof document==='undefined'||document.getElementById('tb-appearance-css'))return; const s=document.createElement('style');s.id='tb-appearance-css';s.textContent=CSS;document.head.append(s); }
const el=(tag,props={},...kids)=>{const e=document.createElement(tag);for(const [k,v] of Object.entries(props)){if(k==='class')e.className=v;else if(k.startsWith('on'))e[k]=v;else if(k==='style')e.style.cssText=v;else e.setAttribute(k,v);}e.append(...kids.filter(x=>x!=null));return e;};
const hex6=v=>{const s=String(v||'').replace('#','').toLowerCase();return /^[0-9a-f]{6}$/.test(s)?'#'+s:null;};

// ---- the painter's palette, in a 260 x 180 box. Its left end is a half circle round (CX, CY); the blobs follow that edge.
const W=260, H=180, CX=92, CY=90, EDGE=88, RIM=9, GAP=4, SPAN=Math.PI*1.1, MAX_STEP=Math.PI/3;
const SHAPE='M92 2C172 2 252 28 252 82C252 110 236 119 219 117C199 115 189 128 193 145C198 167 172 178 92 178A88 88 0 0 1 92 2Z'
  +'M203 56A18 18 0 1 0 203 92A18 18 0 1 0 203 56Z';
// Where n blobs go: [{x, y}] and their diameter d. Up to 8 share one arc; more fill further arcs inside it, as large as they fit.
// Named colours are spread evenly by height instead, so that every name has its own line.
export function blobLayout(n,named=false){
  if(named&&n<=6){
    const d=Math.min(36,150/n-GAP), r=EDGE-RIM-d/2, reach=n<2?0:Math.min(r*.9,28*(n-1));
    return {d,at:Array.from({length:n},(_,i)=>{const y=n<2?0:-reach+2*reach*i/(n-1);return {x:CX-Math.sqrt(r*r-y*y),y:CY+y};})};
  }
  const arcs=d=>{const out=[];for(let r=EDGE-RIM-d/2;r>=(d+GAP)/2&&(!out.length||n>8);r-=d+GAP){const close=2*Math.asin((d+GAP)/2/r);out.push({r,close,room:Math.floor(SPAN/close)+1});}return out;};
  let d=36, rings=arcs(d);
  const room=()=>rings.reduce((s,a)=>s+a.room,0);
  while(room()<n&&d>4)rings=arcs(d-=.5);
  const at=[]; let left=n, space=room();
  for(const {r,room,close} of rings){
    const k=Math.min(left,room,Math.ceil(left*room/space)); left-=k; space-=room;
    const step=k<2?0:Math.min(Math.max(MAX_STEP,close),SPAN/(k-1));
    for(let i=0;i<k;i++){const a=(i-(k-1)/2)*step;at.push({x:CX-r*Math.cos(a),y:CY+r*Math.sin(a)});}
  }
  return {d,at};
}
const pale=hex=>[1,3,5].every(i=>parseInt(hex.slice(i,i+2),16)>=225);
// one paint blob: click to pick, small arrow to undo a change. Its name is written beside it when the piece names its colours
function paint({label,named,colour,changed,onPick,onUndo},{x,y},d){
  const input=el('input',{type:'color','aria-label':label,tabindex:'-1'});input.value=colour;
  input.onchange=()=>onPick(input.value);
  const blob=el('button',{class:pale(colour)?'blob pale':'blob',style:`background:${colour}`,'data-tip':label,'data-sub':changed?'Changed: click to pick again':'Click to change this colour','aria-label':'Change '+label,onclick:()=>{input.click();}});
  const wrap=el('div',{class:'tb-paint',style:`left:${x/W*100}%;top:${y/H*100}%;width:${d/W*100}%`},blob,named?el('span',{},label):null,input);
  if(changed)wrap.append(el('button',{class:'undo','data-tip':'Back to the original colour','aria-label':'Reset '+label,onclick:onUndo},'\u21ba'));
  return wrap;
}
function paintPalette(colours){
  const box=el('div',{class:'tb-paints'});
  box.innerHTML=`<svg viewBox="0 0 ${W} ${H}" aria-hidden="true"><path d="${SHAPE}" fill="#dce4f5" fill-rule="evenodd"/></svg>`;
  if(!colours.length)box.append(el('span',{class:'none'},'No colours to change on this piece'));
  const {d,at}=blobLayout(colours.length,colours.every(c=>c.named));
  box.classList.toggle('small',d<25);
  colours.forEach((c,i)=>box.append(paint(c,at[i],d)));
  return box;
}

// $look without any earlier pick for these colours (hex without '#') or slot, so that a new pick for the whole colour wins
function without(old,family,slot){
  const n={...old};
  for(const part of ['colors','palette']){if(!n[part])continue;n[part]={...n[part]};for(const k of slot?[...family,slot]:family)delete n[part][k];if(!Object.keys(n[part]).length)delete n[part];}
  return n;
}
// The main colours of the selected pieces, largest first. Picking one moves its close shades too.
function mainColours(c,v,colours){
  const area=new Map(), all=new Set();
  for(const p of c.parts){const m=c.ed.scene3d.entries.get(p.id)?.model;for(const k of palette(m))all.add(k);for(const [k,a] of coverage(m))area.set(k,(area.get(k)||0)+a);}
  const one=c.parts.length===1, now=recolouring(v.palette,one?c.defs[0]:null,c.parts[0],()=>[...all]);
  const size=k=>area.get(k)||0;
  const shown=colourFamilies([...all]).map(f=>[...f].sort((a,b)=>size(b)-size(a))).filter(f=>size(f[0])>0).sort((a,b)=>size(b[0])-size(a[0]));
  shown.forEach((family,i)=>{
    const main=family[0];
    colours.push({label:'Colour '+(i+1),colour:hex6(v.colors?.[main])||now?.get(main)||'#'+main,changed:family.some(k=>v.colors?.[k]||v.palette?.[k]),
      onPick:x=>c.set('$look',old=>{
        const n=without(old,family), s=paletteShift('#'+main,x), set={};
        // several pieces may not all have the main colour, so each shade is written out for them
        if(s)for(const k of one?[main]:family)set[k]=k===main?x:shiftColour('#'+k,s);
        if(s)n.palette={...n.palette,...set};
        return Object.keys(n).length?n:undefined;
      },'Recolour'),
      onUndo:()=>c.set('$look',old=>{const n=without(old,family);return Object.keys(n).length?n:undefined;},'Reset colour')});
  });
}

export const appearance = {
  id:'appearance', title:'Appearance', order:8, color:'#9656bf',
  isOn:c=>c.has('$look'),
  summary:c=>{const v=c.values('$look')[0];return v?.invisible?'Invisible in play':v?.passage?'False terrain':'Colours & shadows'},
  render(host,c) {
    injectCss();
    const v=c.values('$look')[0]||{};
    const patch=(k,val)=>c.set('$look',old=>({...old,[k]:val}),'Change appearance');
    const def0=c.defs[0], sameDef=c.defs.every(d=>d===def0), oldLook=!!def0?.oldLook&&c.parts.some(def0.oldLook); // def.oldLook(part): still wears its legacy model, which these options do not change
    // ---- the piece's own look options (word toggles)
    if(sameDef&&!oldLook&&Array.isArray(def0?.appearanceOptions)){
      for(const opt of def0.appearanceOptions){
        const vals=c.values(opt.key), dflt=def0.props?.[opt.key]?.default ?? opt.options[0][0], cur=vals.map(x=>x??dflt), mixed=cur.some(x=>x!==cur[0]);
        const tog=el('div',{class:'tb-wordtoggle',role:'group','aria-label':opt.label});
        for(const [value,word] of opt.options)tog.append(el('button',{class:!mixed&&cur[0]===value?'on':'','aria-pressed':String(!mixed&&cur[0]===value),onclick:()=>c.set(opt.key,value,opt.label+': '+word)},word));
        host.append(el('div',{class:'tb-row',style:'justify-content:space-between;flex-wrap:wrap'},el('label',opt.tip?{'data-tip':opt.label,'data-sub':opt.tip}:{},opt.label),tog));
      }
    }
    // ---- colours on the palette
    host.append(el('div',{class:'tb-apsub'},'Colours'));
    // Several kinds selected together: each piece keeps offering its own colours. Named ones are listed by name (Grass then recolours the
    // grass of all of them); of the rest, successor pieces offer their main colours and the others every colour of their materials.
    const colours=[], looks=c.values('$look'), byId=new Map(c.parts.map((p,i)=>[p.id,i])), done=n=>Object.keys(n).length?n:undefined;
    const kind=c.defs.map((d,i)=>Array.isArray(d?.palette)&&!d.oldLook?.(c.parts[i])?'named':d&&!c.ed.registry.isLegacy(d.id)&&!d.manyColours?'main':'raw');
    const group=k=>c.parts.map((_,i)=>i).filter(i=>kind[i]===k), named=group('named'), mains=group('main');
    // change $look on some of the selected pieces: fn(old look, index of the piece)
    const setOn=(on,fn,label)=>c.set('$look',(old,part)=>{const i=byId.get(part.id);return on.includes(i)?fn(old,i):old;},label);
    const slots=new Map(), listed=new Map(named.map(i=>[i,new Set()])); // listed: the material colours a named piece's blobs stand for
    for(const i of named)for(const slot of c.defs[i].palette){
      const id=slot.key+'|'+slot.label, design=slotDesign(slot,c.parts[i]), family=slot.shades?[design,...slot.shades.map(h=>h.slice(1).toLowerCase())]:[];
      if(!slots.has(id))slots.set(id,{slot,design,on:new Map()});
      slots.get(id).on.set(i,family); family.forEach(k=>listed.get(i).add(k));
    }
    for(const {slot,design,on} of slots.values()){
      const ids=[...on.keys()], low=slot.label.toLowerCase(), clear=(old,i)=>without(old,on.get(i),slot.key);
      const picked=i=>{const l=looks[i], k=on.get(i)[0];return hex6(l?.colors?.[k])||hex6(l?.palette?.[slot.key])||hex6(l?.palette?.[k]);};
      colours.push({label:slot.label,colour:picked(ids[0])||'#'+design,
        changed:ids.some(i=>picked(i)||on.get(i).some(k=>looks[i]?.colors?.[k]||looks[i]?.palette?.[k])),
        onPick:x=>setOn(ids,(old,i)=>{const n=clear(old,i);return {...n,palette:{...n.palette,[slot.key]:x}};},'Recolour '+low),
        onUndo:()=>setOn(ids,(old,i)=>done(clear(old,i)),'Reset '+low)});
    }
    if(mains.length)mainColours({...c,parts:mains.map(i=>c.parts[i]),defs:mains.map(i=>c.defs[i]),set:(_,fn,label)=>setOn(mains,fn,label)},looks[mains[0]]||{},colours);
    // single materials: all of the other pieces', and on a named piece only those an older level or build changed, so they can be put back
    const raw=new Map(), offer=(k,i)=>{k=k.toLowerCase();if(/^[a-f0-9]{6}$/.test(k)&&!listed.get(i)?.has(k))raw.set(k,(raw.get(k)||new Set()).add(i));};
    c.parts.forEach((p,i)=>{
      if(kind[i]==='main')return;
      for(const k of [...Object.keys(looks[i]?.colors||{}),...Object.keys(looks[i]?.palette||{})])offer(k,i);
      if(kind[i]==='raw')for(const k of palette(c.ed.scene3d.entries.get(p.id)?.model))offer(k,i);
    });
    for(const [k,set] of raw){
      const on=[...set], picked=on.map(i=>hex6(looks[i]?.colors?.[k])||hex6(looks[i]?.palette?.[k])).find(Boolean);
      colours.push({label:'Colour '+(colours.length-slots.size+1),colour:picked||'#'+k,changed:!!picked&&picked!=='#'+k,
        onPick:x=>setOn(on,old=>({...old,colors:{...old?.colors,[k]:x}}),'Recolour material'),onUndo:()=>setOn(on,old=>done(without(old,[k])),'Reset colour')});
    }
    const names=slots.size>0&&colours.length<=6; for(const p of colours)p.named=names;
    host.append(paintPalette(colours));
    {const note=colourNote(c);if(note)host.append(note);} // an enemy's colour may make it a species
    // ---- visibility, shadow, camera, false terrain (unchanged)
    host.append(el('div',{class:'tb-apsub'},'In play'));
    function control(title,type,val,save,opts) {
      const row=document.createElement('label'), input=document.createElement(opts?'select':'input');
      row.style.cssText='font:700 12.5px/1.2 var(--font,system-ui);color:var(--ink2,#4a5578);display:flex;align-items:center;justify-content:space-between;gap:6px;margin:6px 0;flex-wrap:wrap';
      row.append(title,input);host.append(row);
      input.style.cssText='max-width:100%;min-width:0';
      if(type==='text'||type==='number')input.style.cssText+=';font:600 12px var(--font,system-ui);border:2px solid var(--line,#dfe5f1);border-radius:9px;padding:6px 8px;background:#fff';
      if(opts){input.className='tb-select';for(const [key,name] of opts)input.add(new Option(name,key))}
      else input.type=type;
      if(type==='checkbox')input.checked=!!val;else input.value=val;
      input.onchange=()=>save(type==='checkbox'?input.checked:input.value);
      return input;
    }
    if(c.defs.every(d=>d?.category==='land'||d?.id==='terrain_patch'||d?.id==='polygon_decor'||d?.tags?.includes('terrain'))){
      control('Terrain collision','select',v.passage||'',x=>patch('passage',x||undefined),[['','As designed'],['radius','False • reveal nearby'],['whole','False • fade whole piece']]);
      if(v.passage==='radius'){
        const field=control('Reveal radius (m)','number',v.radius??2.3,x=>patch('radius',Math.max(.5,Math.min(12,Number(x)||2.3))));
        field.min=.5;field.max=12;field.step=.1;field.style.width='78px';
      }
      const note=document.createElement('p');note.className='tb-xnote';
      note.textContent='False terrain has no collision. It looks solid until Lad enters, then reveals the path. This takes priority over the Camera setting.';
      host.append(note);
    }
    control('Invisible in play','checkbox',v.invisible,x=>patch('invisible',x));
    control('Cast shadow','select',v.shadow||'default',x=>patch('shadow',x),[['default','As designed'],['on','Always'],['off','Never']]);
    control('Invert on channel','text',v.channel||'',x=>patch('channel',x.trim())).placeholder='Optional signal name';
    const tip=document.createElement('p');tip.className='tb-xnote';
    tip.textContent='Invisible hides the model only. Its collision stays as configured. A signal reverses invisibility. Starts hidden disables the entire piece until activated.';
    host.append(tip);
    const reset=document.createElement('button'); reset.className='tb-act'; reset.textContent='Reset appearance';
    reset.onclick=()=>c.set('$look',undefined,'Reset appearance');host.append(reset);
  }
};
