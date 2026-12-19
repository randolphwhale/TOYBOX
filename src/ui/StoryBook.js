import {threads,inherit} from '../game/Threads.js';
import {createSaveApi,createNewFile,canCreateFile} from '../game/GameSave.js';
export function storyFor(app){
 const c=app?.world?.ctx,r=c?.gameInfo?.runner;
 const book=r?.game.options.threads||c?.level.ext?.threadPreview;
 if(!book?.scenes?.length)return;
 const save=r?.save||c.journey?.source||c.save;
 return {r,book,save,t:threads(book,save,c.gameInfo?.levelId||book.testLevel,c.kits?.rpg,c.signals,c)};
}
export function openBook(menu){
 const {r,book,save,t}=storyFor(menu.app());
 const n=(tag,text,cls)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e};
 const d=menu.storyModal=n('dialog',null,'tbThreads');
 d.setAttribute('aria-label','Story');
 // Tab normally leaves the play surface. Within Story it walks its buttons,
 // including the sticky close control, without moving a menu behind the book.
 d.addEventListener('keydown',e=>{
  if(e.code!=='Tab'||e.altKey||e.metaKey||e.ctrlKey)return;
  e.stopPropagation();e.preventDefault();if(e.repeat)return;
  const buttons=[...d.querySelectorAll('button:not(:disabled)')];
  const i=buttons.indexOf(document.activeElement);
  buttons[(i+(e.shiftKey?-1:1)+buttons.length)%buttons.length]?.focus();
 });
 const b=(label,fn,cls)=>{const el=n('button',label,cls);el.onclick=fn;return el};
 d.innerHTML=`<style>
 .tbThreads{width:min(550px,92vw);box-sizing:border-box;padding:0;border:0;border-radius:22px;background:#eff5ff;color:#223659;font:800 16px/1.4 var(--font,sans-serif);overflow-wrap:anywhere;max-height:88vh}
 .tbThreads::backdrop{background:#101a39a3}.tbThreads header{display:flex;align-items:center;justify-content:space-between;background:#25448c;color:white;padding:12px 20px;font-size:21px}
 .tbThreads header{position:sticky;top:0;z-index:1;gap:10px}
 .tbThreads section{padding:18px;display:grid;grid-template-columns:minmax(0,1fr);gap:10px}
 .tbThreads button{scroll-margin:68px 0 18px}
 .tbThreads button:focus{outline:3px solid #153e81;outline-offset:2px}
 .tbThreads .result{color:#1e604c;background:#daf5e9;border-radius:10px;padding:9px 12px}
 .tbThreads header button:focus-visible{outline-color:white}
 .tbThreads button{font:inherit;cursor:pointer;color:#1c477e;background:white;border:1px solid #d2e0fb;box-shadow:0 3px #c3d4f0;border-radius:13px;padding:10px 14px;overflow-wrap:anywhere;text-align:left}
 .tbThreads button:hover{background:#dce9ff;border-color:#82a4e6}
 .tbThreads button:focus{background:#2854c3;color:white}
 .tbThreads header button{font-size:14px;padding:6px 12px;box-shadow:none}
 .tbThreads article{background:white;padding:16px;border-radius:15px;white-space:pre-wrap;font-weight:600}
 .tbThreads strong{display:block;color:#8150af;margin-bottom:9px}.tbThreads small{color:#526b96}
 .tbThreads aside{display:flex;gap:8px;flex-wrap:wrap}.tbThreads span{background:#ddedff;padding:5px 10px;border-radius:12px;font-size:14px}
 </style>`;
 const head=n('header'),body=n('section');d.append(head,body);
 const feedback=n('div',null,'result');
 feedback.setAttribute('role','status');
 function page(title,announce=false){
  d.setAttribute('aria-label',title||'Story');
  head.replaceChildren(n('div',title),b('Close',()=>d.close()));body.replaceChildren();d.scrollTop=0;
  queueMicrotask(()=>{if(d.open)body.querySelector('button')?.focus({preventScroll:true})});
  if(announce&&t.effects().length){feedback.textContent=t.effects().join('  ·  ');body.append(feedback)}
  if(menu.nav?.usingPad)body.append(n('small','D-pad to move · A to choose · B to close'));
  const scores=n('aside');for(const k of t.meters)scores.append(n('span',k+'  '+t.value(k)));
  for(const pair of t.standings())scores.append(n('span',pair));
  if(scores.childNodes.length)body.append(scores);
 }
 function read(s,announce=false){
  page(s.title,announce);const art=n('article');art.append(n('strong',s.who||'Party'),n('div',s.text));body.append(art);
  const history=t.history(s);
  if(t.done(s)&&history?.label)body.append(n('small','You chose “'+history.label+'”'+(history.effects?.length?' · '+history.effects.join(' · '):'')));
  if(t.done(s)&&s.repeat)body.append(n('small','Revisiting this conversation can unlock dialogue and trigger signals. Rewards and quest changes apply only once.'));
  for(const a of t.choices(s))body.append(b(a.label,()=>{
   if(!t.choose(s,a)){home();body.prepend(n('strong','This quest is unavailable. Check its prerequisites.'));return}
   const next=t.available().find(x=>x.id===a.next);
   if(next&&!s.ending)read(next,true);else home(true);
  }));
  body.append(b('Back to story',home));
 }
 function home(announce=false){
  page('Story'+(t.value('cycle')?'  +'+t.value('cycle'):''),announce===true);
  const end=t.ended();
  if(end){
   body.append(n('strong','Ending • '+end.title));
   if(r)body.append(b('Watch ending and credits',()=>{d.close();menu.hide();r.credits()}));
   if(book.plus&&r&&save.active){
    const slots=Array.from({length:r.game.saveSlots||0},(_,i)=>i).filter(i=>i!==save.slot&&canCreateFile(save.gameId,i));
    if(!slots.length)body.append(n('small','New Game Plus needs a free slot and access to browser storage.'));
    for(const slot of slots)body.append(b('New Game Plus • File '+(slot+1),()=>{
     page('A new journey');
     body.append(n('article','Start over in file '+(slot+1)+'. Your original file stays intact. You keep ending memories'+(book.keepMeters?', story scores':'')+(book.keepBag?', game inventory':'')+(book.keepPets?', pets':'')+(book.keepHome?', furnishings':'')+(book.keepHero?', hero and companions':'')+((book.keepSupplies??book.keepHero)?', RPG supplies':'')+(book.keepPairs?', friendships':'')+'.'),
     b('Create new file',()=>{
      const dest=createSaveApi();
      if(!inherit(book,save,dest)||!createNewFile(save.gameId,slot,dest.data)){
       home();
       const error=n('strong','Could not create that file. Check for an empty slot and available browser storage.');
       error.setAttribute('role','alert');body.prepend(error);return;
      }
      d.close();menu.hide();r.boot();
     }),b('Cancel',home));
    }));
   }
  }
  const options=t.available();
  body.append(n('small',options.length?'Conversations':'No new conversations here. Try another location or continue your adventure.'));
  for(const s of options)body.append(b((s.who?s.who+'  ·  ':'')+s.title,()=>read(s)));
  const past=t.scenes.filter(s=>t.done(s)&&!options.includes(s));
  if(past.length)body.append(n('small','Memories'));
  for(const s of past)body.append(b(s.title,()=>read(s)));
 }
 home();d.onclose=()=>{menu.storyModal=null;d.remove();menu.navKeys?.clear();menu.nav?.reset()};document.body.append(d);d.showModal();
}
