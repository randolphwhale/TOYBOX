import {threads,inherit} from '../game/Threads.js';
import {createSaveApi} from '../game/GameSave.js';
export function storyFor(app){
 const c=app?.world?.ctx,r=c?.gameInfo?.runner;
 const book=r?.game.options.threads||c?.level.ext?.threadPreview;
 if(!book?.scenes?.length)return;
 const save=r?.save||c.save;
 return {r,book,save,t:threads(book,save,c.gameInfo?.levelId||book.testLevel,c.kits?.rpg,c.signals)};
}
export function openBook(menu){
 const {r,book,save,t}=storyFor(menu.app());
 const n=(tag,text,cls)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e};
 const d=menu.storyModal=n('dialog',null,'tbThreads');
 const b=(label,fn,cls)=>{const el=n('button',label,cls);el.onclick=fn;return el};
 d.innerHTML=`<style>
 .tbThreads{width:min(550px,92vw);box-sizing:border-box;padding:0;border:0;border-radius:22px;background:#eff5ff;color:#223659;font:800 16px/1.4 var(--font,sans-serif);overflow-wrap:anywhere;max-height:88vh}
 .tbThreads::backdrop{background:#101a39a3}.tbThreads header{display:flex;align-items:center;justify-content:space-between;background:#25448c;color:white;padding:12px 20px;font-size:21px}
 .tbThreads section{padding:18px;display:grid;grid-template-columns:1fr;gap:10px}
 .tbThreads button{font:inherit;cursor:pointer;color:#1c477e;background:white;border:1px solid #d2e0fb;box-shadow:0 3px #c3d4f0;border-radius:13px;padding:10px 14px;overflow-wrap:anywhere;text-align:left}
 .tbThreads button:hover,.tbThreads button:focus-visible{background:#3567e3;color:white}
 .tbThreads header button{font-size:14px;padding:6px 12px;box-shadow:none}
 .tbThreads article{background:white;padding:16px;border-radius:15px;white-space:pre-wrap;font-weight:600}
 .tbThreads strong{display:block;color:#8150af;margin-bottom:9px}.tbThreads small{color:#526b96}
 .tbThreads aside{display:flex;gap:8px;flex-wrap:wrap}.tbThreads span{background:#ddedff;padding:5px 10px;border-radius:12px;font-size:14px}
 </style>`;
 const head=n('header'),body=n('section');d.append(head,body);
 function page(title){
  head.replaceChildren(n('div',title),b('Close',()=>d.close()));body.replaceChildren();d.scrollTop=0;
  queueMicrotask(()=>{if(d.open)body.querySelector('button')?.focus({preventScroll:true})});
  const scores=n('aside');for(const k of t.meters)scores.append(n('span',k+'  '+t.value(k)));
  for(const pair of t.standings())scores.append(n('span',pair));
  if(scores.childNodes.length)body.append(scores);
 }
 function read(s){
  page(s.title);const art=n('article');art.append(n('strong',s.who||'Party'),n('div',s.text));body.append(art);
  if(t.done(s)&&s.repeat)body.append(n('small','Revisiting this conversation can unlock dialogue and trigger signals. Rewards and quest changes apply only once.'));
  for(const a of t.choices(s))body.append(b(a.label,()=>{
   if(!t.choose(s,a)){home();body.prepend(n('strong','This quest is unavailable. Check its prerequisites.'));return}
   const next=t.available().find(x=>x.id===a.next);
   if(next&&!s.ending)read(next);else home();
  }));
  body.append(b('Back to story',home));
 }
 function home(){
  page('Story'+(t.value('cycle')?'  +'+t.value('cycle'):''));
  const end=t.ended();
  if(end){
   body.append(n('strong','Ending • '+end.title));
   if(r)body.append(b('Watch ending and credits',()=>{d.close();menu.hide();r.credits()}));
   if(book.plus&&save.active){
    const slot=r.slotSummaries().findIndex(s=>!s);
    if(slot<0)body.append(n('small','New Game Plus needs an empty save slot.'));
    else body.append(b('New Game Plus • File '+(slot+1),()=>{
     page('A new journey');
     body.append(n('article','Start over in file '+(slot+1)+'. Your original file stays intact. You keep ending memories'+(book.keepMeters?', story scores':'')+(book.keepBag?', game inventory':'')+(book.keepPets?', pets':'')+(book.keepHome?', furnishings':'')+(book.keepHero?', hero and companions':'')+(book.keepPairs?', friendships':'')+'.'),
     b('Create new file',()=>{
      const dest=createSaveApi({gameId:save.gameId,slot});
      if(!inherit(book,save,dest))return home();
      dest.data.created=Date.now(); // determinism-ok: save metadata
      if(!dest.commit())return body.append(n('small','Could not save. Check browser storage.'));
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
