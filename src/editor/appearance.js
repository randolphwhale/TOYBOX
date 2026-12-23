import {obstructionChoices} from '../gfx/passage.js';
import {palette} from '../gfx/appearance.js';
// Appearance section (props panel). Successor layout, top to bottom:
// - the piece's own look options (def.appearanceOptions: [{key, label, options: [[value, word], ...], tip}]), as word toggles;
// - Colours, on an easel: one paint blob per colour. Pieces with a designed palette (def.palette: [{key, label, design(part)}])
//   show those few colours, and their subtle variation follows each one (stored in $look.palette); other pieces show the
//   colours of their materials (stored in $look.colors, as before). Click a blob to change it; the small arrow puts it back;
// - visibility, shadow, camera and false-terrain settings as before.
const CSS=`
.tb-easel{position:relative;margin:4px 0 12px;padding:20px 22px 18px 58px;border-radius:74px 96px 62px 88px / 62px 78px 58px 70px;
  background:repeating-linear-gradient(172deg,rgba(120,70,25,.05) 0 2px,transparent 2px 9px),radial-gradient(130% 110% at 28% 12%,#f0cd9a,#dcab6b 58%,#c99355);
  box-shadow:inset 0 -4px 0 rgba(110,62,20,.22),inset 0 2px 0 rgba(255,255,255,.5),0 3px 8px rgba(80,50,20,.22);
  display:flex;flex-wrap:wrap;gap:10px 8px;justify-content:space-evenly;align-items:flex-start;align-content:center;min-height:112px;box-sizing:border-box}
.tb-easel:before{content:'';position:absolute;left:20px;bottom:24px;width:26px;height:21px;border-radius:50%;transform:rotate(-24deg);background:#fff;box-shadow:inset 0 3px 3px rgba(80,45,15,.38),0 1px 0 rgba(255,255,255,.45)}
.tb-paint{display:flex;flex-direction:column;align-items:center;gap:5px;width:54px;position:relative}
.tb-paint button.blob{position:relative;width:44px;height:44px;border-radius:50%;border:0;padding:0;cursor:pointer;box-shadow:0 2px 0 rgba(90,50,15,.28),inset 0 -5px 6px rgba(0,0,0,.14),inset 0 3px 4px rgba(255,255,255,.32);transition:transform .14s cubic-bezier(.3,1.6,.5,1)}
.tb-paint button.blob:after{content:'';position:absolute;left:9px;top:7px;width:13px;height:7px;border-radius:50%;transform:rotate(-28deg);background:rgba(255,255,255,.55)}
.tb-paint button.blob:hover,.tb-paint button.blob:focus-visible{transform:scale(1.1);outline:3px solid #fff;outline-offset:1px}
.tb-paint span{font:800 11px/1.1 var(--font,system-ui);color:#4a2f14;text-align:center;max-width:58px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tb-paint .undo{position:absolute;top:-7px;right:-3px;width:21px;height:21px;border-radius:50%;border:0;background:#fff;color:#7a4a1c;font:900 13px/21px var(--font,system-ui);cursor:pointer;box-shadow:0 1px 3px rgba(0,0,0,.3);padding:0}
.tb-paint input[type=color]{position:absolute;width:1px;height:1px;opacity:0;pointer-events:none;left:50%;top:44px}
.tb-wordtoggle{display:inline-flex;border-radius:10px;background:var(--soft,#f1f4fa);padding:3px;gap:3px}
.tb-wordtoggle button{border:0;border-radius:8px;padding:6px 14px;background:transparent;font:800 12px/1 var(--font,system-ui);color:var(--ink2,#4a5578);cursor:pointer}
.tb-wordtoggle button.on{background:#fff;color:var(--ink,#2a3252);box-shadow:0 1px 3px rgba(0,0,0,.15)}
.tb-apsub{font:800 11px/1 var(--font,system-ui);text-transform:uppercase;letter-spacing:.6px;color:var(--ink3,#7a84a3);margin:10px 0 6px}`;
function injectCss(){ if(typeof document==='undefined'||document.getElementById('tb-appearance-css'))return; const s=document.createElement('style');s.id='tb-appearance-css';s.textContent=CSS;document.head.append(s); }
const el=(tag,props={},...kids)=>{const e=document.createElement(tag);for(const [k,v] of Object.entries(props)){if(k==='class')e.className=v;else if(k.startsWith('on'))e[k]=v;else if(k==='style')e.style.cssText=v;else e.setAttribute(k,v);}e.append(...kids.filter(x=>x!=null));return e;};
const hex6=v=>{const s=String(v||'').replace('#','').toLowerCase();return /^[0-9a-f]{6}$/.test(s)?'#'+s:null;};

// one paint blob: colour, label, click to pick, small arrow to undo a change
function paint(label,colour,changed,onPick,onUndo){
  const input=el('input',{type:'color','aria-label':label});input.value=colour;
  input.onchange=()=>onPick(input.value);
  const blob=el('button',{class:'blob',style:`background:${colour}`,'data-tip':label,'data-sub':changed?'Changed: click to pick again':'Click to change this colour','aria-label':'Change '+label,onclick:()=>{input.click();}});
  const wrap=el('div',{class:'tb-paint'},blob,el('span',{},label),input);
  if(changed)wrap.append(el('button',{class:'undo','data-tip':'Back to the original colour','aria-label':'Reset '+label,onclick:onUndo},'\u21ba'));
  return wrap;
}

export const appearance = {
  id:'appearance', title:'Appearance', order:8, color:'#9656bf',
  isOn:c=>c.has('$look'),
  summary:c=>{const v=c.values('$look')[0];return v?.invisible?'Invisible in play':v?.passage?'False terrain':v?.obstruction?'Camera override':'Colours & shadows'},
  render(host,c) {
    injectCss();
    const v=c.values('$look')[0]||{};
    const patch=(k,val)=>c.set('$look',old=>({...old,[k]:val}),'Change appearance');
    const def0=c.defs[0], sameDef=c.defs.every(d=>d===def0);
    // ---- the piece's own look options (word toggles)
    if(sameDef&&Array.isArray(def0?.appearanceOptions)){
      for(const opt of def0.appearanceOptions){
        const vals=c.values(opt.key), dflt=def0.props?.[opt.key]?.default ?? opt.options[0][0], cur=vals.map(x=>x??dflt), mixed=cur.some(x=>x!==cur[0]);
        const tog=el('div',{class:'tb-wordtoggle',role:'group','aria-label':opt.label});
        for(const [value,word] of opt.options)tog.append(el('button',{class:!mixed&&cur[0]===value?'on':'','aria-pressed':String(!mixed&&cur[0]===value),onclick:()=>c.set(opt.key,value,opt.label+': '+word)},word));
        host.append(el('div',{class:'tb-row',style:'justify-content:space-between'},el('label',opt.tip?{'data-tip':opt.label,'data-sub':opt.tip}:{},opt.label),tog));
      }
    }
    // ---- colours on the easel
    host.append(el('div',{class:'tb-apsub'},'Colours'));
    const easel=el('div',{class:'tb-easel'});
    if(sameDef&&Array.isArray(def0?.palette)){
      const pal=v.palette||{};
      for(const slot of def0.palette){
        const design=hex6(slot.design?.(c.parts[0]))||'#888888', picked=hex6(pal[slot.key]);
        easel.append(paint(slot.label,picked||design,!!picked,
          x=>c.set('$look',old=>({...old,palette:{...old?.palette,[slot.key]:x}}),'Recolour '+slot.label.toLowerCase()),
          ()=>c.set('$look',old=>{const p={...old?.palette};delete p[slot.key];const n={...old,palette:p};if(!Object.keys(p).length)delete n.palette;return Object.keys(n).length?n:undefined;},'Reset '+slot.label.toLowerCase())));
      }
    } else {
      const keys=new Set(Object.keys(v.colors||{}));
      for(const p of c.parts)for(const k of palette(c.ed.scene3d.entries.get(p.id)?.model))keys.add(k);
      let n=0;
      for(const k of keys){
        if(!/^[a-f0-9]{6}$/i.test(k))continue; n++;
        const picked=hex6(v.colors?.[k]);
        easel.append(paint('Colour '+n,picked||'#'+k,!!picked&&picked!=='#'+k.toLowerCase(),
          x=>c.set('$look',old=>({...old,colors:{...old?.colors,[k]:x}}),'Recolour material'),
          ()=>c.set('$look',old=>{const cs={...old?.colors};delete cs[k];const nn={...old,colors:cs};if(!Object.keys(cs).length)delete nn.colors;return Object.keys(nn).length?nn:undefined;},'Reset colour')));
      }
      if(!n)easel.append(el('span',{style:'font:700 12px var(--font,system-ui);color:#4a2f14'},'No colours to change on this piece'));
    }
    host.append(easel);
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
    control('Camera obstruction','select',v.obstruction||'',x=>patch('obstruction',x||undefined),[['','Use level setting'],...obstructionChoices]);
    if(c.defs.every(d=>d?.category==='land'||d?.id==='terrain_patch'||d?.id==='polygon_decor'||d?.tags?.includes('terrain'))){
      control('Terrain collision','select',v.passage||'',x=>patch('passage',x||undefined),[['','As designed'],['radius','False • reveal nearby'],['whole','False • fade whole piece']]);
      if(v.passage==='radius'){
        const field=control('Reveal radius (m)','number',v.radius??2.3,x=>patch('radius',Math.max(.5,Math.min(12,Number(x)||2.3))));
        field.min=.5;field.max=12;field.step=.1;field.style.width='78px';
      }
      const note=document.createElement('p');note.className='tb-xnote';
      note.textContent='False terrain has no collision. It looks solid until Pip enters, then reveals the path. This takes priority over camera obstruction.';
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
