import {SPECIES_LIST} from '../kits/battle/data/species.js';
import {buildPet} from '../kits/battle/world/petModel.js';
import {TYPE_LOOK} from '../kits/battle/world/look.js';
import {portraitURL} from '../ui/hud/dialogue.js';

const perPage=15;
const matches=(sp,q)=>[sp.name,'#'+sp.num,sp.fr,sp.archetype,...sp.types].join(' ').toLowerCase().includes(q);
const light=sp=>'#'+(TYPE_LOOK[sp.types[0]]?.light??0xe3e9fc).toString(16).padStart(6,'0');

// Use the party's cached, full-body portraits. Opening a catalogue must
// work while images are loading, even on a slow software WebGL device.
export function petShelf(value,commit){
 const opened=document.querySelector('.petShelf[open]');
 if(opened){opened.querySelector('input')?.focus();return}
 const el=(tag,text)=>{const e=document.createElement(tag);if(text)e.textContent=text;return e};
 const dlg=el('dialog');dlg.className='petShelf';dlg.setAttribute('aria-label','Pet catalogue');
 const css=el('style',`
 .petShelf{width:min(756px,94vw);max-height:88vh;border:0;border-radius:22px;padding:18px;background:#eff7ff;color:#242b50;font:700 15px var(--font);box-sizing:border-box}
 .petShelf[open]{display:flex;flex-direction:column}
 .petShelf::backdrop{background:#151c40ac}
 .petShelf header,.petShelf footer{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
 .petShelf button,.petShelf input,.petShelf select{font:inherit;color:inherit;background:white;border:2px solid #d4def0;border-radius:13px;padding:8px;min-width:0;cursor:pointer}
 .petShelf input{flex:1;min-width:120px;cursor:text}
 .petShelf button:disabled{opacity:.55;cursor:default}
 .petShelf button:hover,.petShelf button[aria-pressed=true]{border-color:#366cf6;background:#e2efff}
 .petShelf :focus-visible{outline:3px solid #1658df;outline-offset:1px}
 .petShelf section{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(128px,100%),1fr));gap:8px;overflow:auto;min-height:0;margin:12px 0;padding:4px}
 .petShelf section button{display:flex;position:relative;flex-direction:column;align-items:center;gap:2px;padding:6px;overflow-wrap:anywhere}
 .petShelf section button[aria-pressed=true]:after{content:'✓';position:absolute;top:7px;right:7px;border-radius:15px;background:#315dc7;color:white;padding:2px 6px}
 .petShelf img{width:100%;height:clamp(48px,calc(29vh - 119px),96px);object-fit:contain;border-radius:9px;background:linear-gradient(172deg,#fff 10%,var(--wash))}
 .petShelf img:not([src]){background:radial-gradient(ellipse at center,var(--wash) 10%,#fff 65%)}
 .petShelf small{font-size:12px;color:#465279;text-transform:capitalize}
 .petShelf footer{justify-content:space-between}
 @media(max-height:600px){.petShelf{padding:10px}.petShelf section{margin:6px 0}}
 `);
 const head=el('header'),grid=el('section'),foot=el('footer'),search=el('input'),type=el('select'),status=el('span');
 grid.setAttribute('aria-label','Species');status.setAttribute('aria-live','polite');
 search.placeholder='Name, number or role';search.setAttribute('aria-label','Find a pet');
 type.setAttribute('aria-label','Pet type');type.add(new Option('All types',''));
 for(const [key,t] of Object.entries(TYPE_LOOK))type.add(new Option(t.label,key));
 const close=el('button','Close'),prev=el('button','← Previous'),next=el('button','Next →');
 head.append(el('strong','Pets'),search,type,close);foot.append(prev,status,next);dlg.append(css,head,grid,foot);
 document.body.append(dlg);
 const selected=sp=>value===sp.name||value===sp.id;
 let page=Math.max(0,Math.floor(SPECIES_LIST.findIndex(selected)/perPage)),frame;
 const focusCard=i=>{
   const target=grid.children[i];
   if(target?.tagName==='BUTTON'){
     target.focus({preventScroll:true});target.scrollIntoView({block:'nearest'});
   }
 };
 function show(){
   cancelAnimationFrame(frame);grid.replaceChildren();grid.scrollTop=0;
   const q=search.value.toLowerCase().trim();
   const rows=SPECIES_LIST.filter(s=>(!type.value||s.types.includes(type.value))&&matches(s,q));
   const start=page*perPage,entries=rows.slice(start,start+perPage);
   prev.disabled=!page;next.disabled=start+perPage>=rows.length;
   status.textContent=rows.length?(start+1)+'–'+(start+entries.length)+' of '+rows.length:'No matching pets';
   const jobs=[];
   for(const sp of entries){
     const card=el('button'),img=el('img');img.alt='';img.style.setProperty('--wash',light(sp));
     card.setAttribute('aria-pressed',String(selected(sp)));
     card.append(img,el('strong',sp.name),el('small',sp.types.join(' · ')));
     card.title='#'+sp.num+' · '+sp.archetype;
     card.onclick=()=>{dlg.close();commit(sp.name)};grid.append(card);
     const draw=()=>{
       const url=portraitURL({id:'pet:'+sp.id,buildMesh:(_,kit)=>buildPet(kit,sp)},null,{whole:true});
       if(url)img.src=url;
       else img.hidden=true; // Name, types and keyboard controls still work.
     };
     if(selected(sp))jobs.unshift(draw);else jobs.push(draw);
   }
   if(!entries.length)grid.append(el('p','Try another name or choose All types.'));
   function renderPage(){
     if(!dlg.open)return;
     const start=performance.now();
     while(jobs.length && performance.now()-start<6)jobs.shift()();
     if(jobs.length)frame=requestAnimationFrame(renderPage);
   }
   // Give the controls one paint before compiling the first material.
   if(jobs.length)frame=requestAnimationFrame(()=>{frame=requestAnimationFrame(renderPage)});
 }
 function turn(dir){
   if((dir<0?prev:next).disabled)return;
   page+=dir;show();focusCard(0);
 }
 search.oninput=type.onchange=()=>{page=0;show()};
 prev.onclick=()=>turn(-1);next.onclick=()=>turn(1);close.onclick=()=>dlg.close();
 dlg.onkeydown=e=>{
   e.stopPropagation();
   if(e.isComposing||e.ctrlKey||e.altKey||e.metaKey)return;
   if(e.target===search && e.key==='ArrowDown'){e.preventDefault();focusCard(0);return}
   const cards=[...grid.children],i=cards.indexOf(document.activeElement);
   if(i<0)return;
   if(e.key==='PageDown'||e.key==='PageUp'){e.preventDefault();turn(e.key==='PageDown'?1:-1);return}
   const columns=cards.filter(card=>card.offsetTop===cards[0].offsetTop).length;
   const move={ArrowLeft:-1,ArrowRight:1,ArrowUp:-columns,ArrowDown:columns}[e.key];
   if(!move)return;
   e.preventDefault();
   if(i+move<0)search.focus();else focusCard(Math.min(i+move,cards.length-1));
 };
 dlg.onclose=()=>{cancelAnimationFrame(frame);dlg.remove()};
 dlg.showModal();search.focus();show();
}
