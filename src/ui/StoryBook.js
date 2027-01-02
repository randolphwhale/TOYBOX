import {threads,inherit} from '../game/Threads.js';
import {mirror,units} from './handheld/mirror.js';
import {createSaveApi} from '../game/GameSave.js';
export function storyFor(app){
 const c=app?.world?.ctx,r=c?.gameInfo?.runner;
 const book=r?.game.options.threads||c?.level.ext?.threadPreview;
 if(!book?.scenes?.length)return;
 const save=r?.save||c.save;
 return {r,book,save,t:threads(book,save,c.gameInfo?.levelId||book.testLevel,c.kits?.rpg||c.quests?.forStories,c.signals)};
}
// laid out in units (12u), drawn by handheld/mirror.js: --hh names what stands behind an element
const CSS=`
.tbThreads{position:fixed;inset:0;width:100vw;height:100vh;max-width:none;max-height:none;padding:0;border:0;background:none;box-sizing:border-box;--hh:veil #2a2140 .45}.tbThreads[open]{display:grid;place-items:center}.tbThreads::backdrop{background:none}.tbThreads *{box-sizing:border-box}
.tbThreads .tbpage{width:min(500u,95vw);max-height:92vh;display:flex;flex-direction:column;padding:13u 22u 20u;--hh:sheet violet stars 0}
.tbThreads header{flex:none;display:flex;align-items:center;justify-content:space-between;gap:10u;font-size:22u;font-weight:800;margin-bottom:9u}
.tbThreads section{min-height:0;overflow-y:auto;display:grid;gap:5u;padding:2u 14u 4u 2u;margin-right:-10u}
.tbThreads button{border:0;background:none;cursor:pointer;text-align:left;font-size:17u;padding:7u 24u 11u 12u;overflow-wrap:anywhere;--hh:card #fffaf0 paper 7}.tbThreads button:hover,.tbThreads button:focus{outline:0;color:#fffaf0;--hh:band}
.tbThreads header button{font-size:15u;font-weight:400;padding:4u 10u 7u;--hh:btn #f3dfb6 7}.tbThreads header button:focus,.tbThreads header button:hover{color:#5b3a2b;--hh:btn gold 7}
.tbThreads article{white-space:pre-wrap;font-size:17u;line-height:1.25;padding:9u 13u 12u;--hh:card #fffaf0 paper 8}.tbThreads strong{display:block;font-size:17u;color:#d1335b;margin-bottom:6u}.tbThreads small{font-size:15u;line-height:1.1;color:#8f6d5b;padding:3u 2u}
.tbThreads aside{display:flex;gap:5u;flex-wrap:wrap}.tbThreads span{font-size:15u;color:#fff;padding:3u 9u 6u;--hh:btn teal 6}`;
export function openBook(menu){
 const {r,book,save,t}=storyFor(menu.app());
 const n=(tag,text,cls)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e};
 const d=menu.storyModal=n('dialog',null,'tbThreads');
 const b=(label,fn,cls)=>{const el=n('button',label,cls);el.onclick=fn;return el};
 if(!document.getElementById('tbThreads-css')){const st=n('style',units(CSS));st.id='tbThreads-css';document.head.append(st)}
 const head=n('header'),body=n('section'),sheet=n('div',null,'tbpage');sheet.append(head,body);d.append(sheet);const drawn=mirror(d);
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
 home();d.onclose=()=>{drawn.stop();menu.storyModal=null;d.remove();menu.navKeys?.clear();menu.nav?.reset()};document.body.append(d);d.showModal();
}
