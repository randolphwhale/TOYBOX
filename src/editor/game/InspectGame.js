// Read-only projection. Never swap the active editor project or install save hooks.
import { h } from '../dom.js';
import { getLevel, levelStats, describeNeeds } from '../../game/GameProject.js';

export function viewGame(game, { onClose } = {}) {
  const dialog = h('dialog', { 'aria-label': game.title + ' game board', style: {
    width:'min(1080px,94vw)', height:'min(740px,90vh)', padding:'0', border:'4px solid #fff',
    background:'#f5f5fc', borderRadius:'24px', boxShadow:'0 18px 80px #18223d55', color:'#22304a',
    font:'600 15px/1.45 system-ui', overflow:'hidden', pointerEvents:'auto'
  }});
  const list = h('nav', {style:{padding:'12px',overflow:'auto',background:'#e6eafa'},'aria-label':'Worlds and levels'});
  const detail = h('section', {style:{padding:'12px 28px 30px',overflow:'auto'},'aria-live':'polite'});
  const button=(text,fn)=>h('button',{type:'button',onclick:fn,style:{font:'inherit',cursor:'pointer',border:'none',borderRadius:'12px',padding:'9px 14px',background:'#fff',color:'#263353'}},text);
  const close=button('Back',()=>dialog.close());
  let current;
  for(const w of game.worlds) {
    list.append(h('h3',{style:{margin:'14px 8px 8px'}},w.name));
    for(const id of [w.hub,...w.levels].filter(Boolean)) {
      const stats=levelStats(game,id);
      if(!stats) continue;
      const select=()=>{
        if(current) {current.style.background='#fff'; current.style.color='#263353'; current.removeAttribute('aria-current');}
        current=item; item.style.background='#4558ba'; item.style.color='#fff'; item.setAttribute('aria-current','page');
        const level=getLevel(game,id);
        const needs=(game.unlocks||[]).filter(u=>u.target===id||u.target===w.id).map(u=>describeNeeds(game,u.needs)).filter(Boolean);
        const notes=level.ext?.editor?.notes || [];
        const kinds=new Map();
        for(const p of level.parts) kinds.set(p.type,1+(kinds.get(p.type)||0));
        detail.replaceChildren(h('h2',{},stats.name), h('p',{},stats.blurb||''),
          h('p',{},stats.parts+' parts · '+kinds.size+' types · '+(level.ext?.rules?.length||0)+' rules'),
          needs.length?h('p',{},needs.join(' · ')):h('hr',{style:{border:'1px solid #dde0ec'}}));
        for(const n of notes) detail.append(h('article',{style:{background:'#fff',margin:'12px 0',padding:'16px',borderRadius:'14px'}},
          h('strong',{style:{color:'#4558ba'}},n.title || 'Maker note'), h('div',{},n.text),n.at?h('small',{},'Position  '+n.at.join('  /  ')):null));
        for(const r of level.ext?.rules||[]) detail.append(h('details',{},h('summary',{},r.name||r.id),h('pre',{style:{whiteSpace:'pre-wrap'}},JSON.stringify(r,null,2))));
        detail.append(h('details',{},h('summary',{},'Parts list'),...[...kinds].sort((a,b)=>b[1]-a[1]).map(([t,n])=>h('div',{},n+' × '+t.replaceAll('_',' ')))));
        detail.scrollTop=0;
      };
      const item=button((id===w.hub?'Hub · ':'')+stats.name,select);
      Object.assign(item.style,{textAlign:'left',width:'100%',marginBottom:'5px'});
      list.append(item);
      if(!current)select();
    }
  }
  dialog.append(h('div',{style:{display:'grid',gridTemplateRows:'auto minmax(0,1fr)',height:'100%'}},
    h('header',{style:{background:'#263353',color:'white',display:'flex',gap:'18px',alignItems:'center',padding:'12px 20px'}},
      close,h('strong',{style:{fontSize:'19px',flex:1}},game.title),h('span',{},'Game Board · Read only')),
    h('div',{style:{display:'grid',gridTemplateColumns:'34% minmax(0,1fr)',minHeight:0}},list,detail)));
  dialog.addEventListener('close',()=>{dialog.remove();onClose?.();},{once:true});
  dialog.addEventListener('keydown',e=>e.stopPropagation());
  document.body.append(dialog); dialog.showModal();
  return dialog;
}
