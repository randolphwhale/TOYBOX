import {studio,node,button,field,select} from '../AreaStudio.js';
import {storyCatalog,storyAudit,storyDraft,traceStory} from './StoryAudit.js';
import {example,validKey,flagList} from '../../game/Threads.js';
export function threadStudio(game,save){
 const {book,repairs}=storyDraft(game.options.threads), list=book.scenes;
 const catalog=storyCatalog(game);
 const levels=[['','Anywhere'],...catalog.levels];
 book.keepSupplies??=!!book.keepHero;
 const hints={
  quests:[...catalog.quests].map(([id,defs])=>[id,defs.map(({q,where})=>(q.name||id)+' · '+where).join(' / ')]),
  members:[...catalog.members].map(([id,rows])=>[id,rows.map(x=>x.name+' · '+x.where).join(' / ')])
 };
 let cur=list[0];
 const {main,nav,note}=studio('Story paths',()=>{
  const blocking=storyAudit(book,catalog).issues.find(x=>x.error);
  if(blocking)throw Error(blocking.message);
  for(const s of list){
   const fail=m=>{throw Error((s.title||'Scene')+' • '+m)};
   if(!s.title?.trim()||!s.text?.trim()||!s.answers.length||s.answers.some(a=>!a.label?.trim()))fail('Add a title, dialogue and at least one reply.');
   for(const a of [s,...s.answers]){
    for(const k of [a.change,a.flag,a.meter,a.need])if(k&&(!validKey(k)||k.trim()!==k))fail('Use letters, digits, spaces, dots, dashes or underscores for names.');
    if((a.left||a.right)&&(!a.left||!a.right||a.left===a.right))fail('Choose two different companions.');
    if([a.allFlags,a.anyFlags].some(v=>v&&(!flagList(v).length||flagList(v).some(k=>!validKey(k)))))fail('Enter valid flag names separated by commas.');
    if(a.adjust&&!a.left)fail('Set both companions before changing friendship.');
    if(a.goto&&!a.advance)fail('Choose a quest to branch.');
    if(a.change==='cycle'||/^(read|open|memory)\./.test(a.flag||''))fail('This name is reserved.');
   }
  }
  if(list.length)game.options.threads=book;else delete game.options.threads;
  save();
 });
 const edit=(o,k,label,kind='text',hint='')=>{
  const x=node(kind==='long'?'textarea':'input');
  if(kind==='long'){x.rows=5;x.style.cssText='font:inherit;color:inherit;border:1px solid #c6d7ee;border-radius:10px;padding:9px;resize:vertical;min-width:0'}
  else x.type=kind;
  if(kind==='checkbox')x.checked=!!o[k];
  else x.value=o[k]??(kind==='number'?0:'');
  if(kind==='number'){x.min=k==='bond'?0:-100;x.max=k==='bond'?9999:100}
  const source=['left','right','friend','person'].includes(k)?'members':['join','advance','quest'].includes(k)?'quests':null;
  if(source)x.setAttribute('list','tbStory-'+source);
  x.oninput=()=>{o[k]=kind==='checkbox'?x.checked:kind==='number'?Math.min(+x.max,Math.max(+x.min,+x.value)):x.value};
  if(k==='title')x.onchange=()=>{nav.querySelector('select').selectedOptions[0].textContent=x.value};
  return field(label,hint,x);
 };
 function conditions(o){
  const d=node('details');d.append(node('summary','Requirements'+(o.need||o.meter||o.plus||o.quest||o.left||o.person||o.channel||o.anyFlags||o.allFlags||o.memory?' • active':'')),
   edit(o,'channel','Level channel','text','Require a switch or other signal to be active.'),edit(o,'off','Require OFF instead','checkbox'),
   edit(o,'left','First companion','text','Use names or unique keys. Both companions must be present.'),edit(o,'right','Second companion'),edit(o,'threshold','Minimum friendship','number','Starts at zero. Use −100 to allow any value.'),edit(o,'less','Use maximum friendship','checkbox'),
   edit(o,'quest','RPG quest ID'),field('Quest state','',select([['done','Completed'],['active','Active'],['none','Not started']],o.status||'done',v=>o.status=v)),
   edit(o,'person','Party member','text','Name, companion key or archetype'),edit(o,'bond','Minimum bond','number'),
   edit(o,'need','Game flag','text','Uses Story flags in travel memory. Share across the game for a campaign.'),edit(o,'absent','Require flag OFF','checkbox'),
   edit(o,'allFlags','Require all flags','text','Separate names with commas.'),edit(o,'anyFlags','Require any flag','text','At least one of these names must be ON.'),
   field('Past ending','Requires a previous journey with this ending.',select([['','Any history'],...list.filter(s=>s.ending).map(s=>[s.id,s.title])],o.memory||'',v=>o.memory=v)),
   edit(o,'meter','Score name','text','For example Mercy or Nell and Bram'),edit(o,'limit','Minimum score','number'),
   edit(o,'below','Use maximum instead','checkbox'),edit(o,'plus','New Game Plus only','checkbox'));
  return d;
 }
 function draw(){
  nav.replaceChildren();main.replaceChildren();
  if(repairs.length){
   const warning=node('details');warning.open=true;
   warning.append(node('summary','Check '+repairs.length+' imported fields'),
    node('p','This draft includes repairs. Review the new values and any affected links before applying. Cancel to keep the imported data.'));
   for(const line of repairs)warning.append(node('p',line));
   main.append(warning);
  }
  for(const [name,choices] of Object.entries(hints)){
   const dl=node('datalist');dl.id='tbStory-'+name;
   for(const [id,label] of choices){const opt=node('option');opt.value=id;opt.label=label;dl.append(opt)}
   nav.append(dl);
  }
  if(cur){
   const picker=select(list.map(s=>[s.id,s.title]),cur.id,k=>{cur=list.find(s=>s.id===k);draw()});
   picker.setAttribute('aria-label','Choose scene');nav.append(picker);
  }
  nav.append(button('+ Scene',()=>{cur={id:crypto.randomUUID(),title:'Scene '+(list.length+1),start:true,answers:[{label:'Continue'}]};list.push(cur);draw()}));
  if(!cur){main.append(node('h3','Who gets the last seat on the ferry?'),node('p','Try a seven-scene story with two endings, a friendship conversation and a second journey. Or start with your own scene.'),button('Use The last ferry',()=>{list.push(...example());book.plus=true;cur=list[0];draw()},'selected'));return}
  const s=cur;
  const settings=node('details');settings.append(node('summary','New Game Plus • game settings'),edit(book,'plus','Allow after an ending','checkbox','Requires a spare save slot.'),edit(book,'keepMeters','Keep story scores','checkbox'),edit(book,'keepBag','Keep game inventory','checkbox'),edit(book,'keepPets','Keep pet team and battle data','checkbox'),edit(book,'keepHome','Keep home and furnishings','checkbox'),edit(book,'keepPairs','Keep pair friendships','checkbox'),edit(book,'keepHero','Keep hero and companions','checkbox','Levels, skills, equipment and party. Quests restart.'),edit(book,'keepSupplies','Keep RPG bag','checkbox','RPG supplies are separate from game inventory.'));
  const go=target=>{cur=target;draw();main.closest('dialog').scrollTop=0};
  const checks=node('details');
  function report(){
   const issues=storyAudit(book,catalog).issues;
   checks.replaceChildren(node('summary','Check story paths · '+(issues.length?issues.length+' to review':'no conflicts found')),
     node('p','Checks links, exclusive groups, quest IDs, companions and conflicting requirements. Test events, schedules, choices across visits and changing scores in play.'));
   for(const issue of issues){
    const text=(issue.error?'Fix · ':'Review · ')+issue.message;
    checks.append(issue.scene?button(text,()=>go(issue.scene),issue.error?'remove':''):node('p',text));
   }
  }
  report();main.onchange=report;
  main.append(settings,checks,traceScenes(list,s,go,()=>storyAudit(book,catalog)),node('small','Scene ID · '+s.id),edit(s,'title','Scene title'),edit(s,'who','Speaker or party members'),edit(s,'text','Dialogue','long','Use one line per speaker.'),edit(s,'start','Entry point','checkbox','Otherwise unlocked by a reply.'),field('Location','',select(levels,s.place||'',k=>s.place=k)),conditions(s),edit(s,'exclusive','Exclusive group','text','Choosing one scene closes its siblings in this group.'),edit(s,'repeat','Recurring conversation','checkbox','Rewards, flags and quest changes apply on the first choice only. Links and signals can repeat.'),edit(s,'ending','Ending','checkbox','The first ending chosen locks the others and supplies the credits epilogue.'),node('h3','Replies'));
  s.answers.forEach((a,i)=>{
   const box=node('details');box.open=i===0;
   box.append(node('summary',(i+1)+' · '+(a.label||'New reply')),edit(a,'label','Reply'),field('Next scene','',select([['','Finish this thread'],...list.filter(t=>t!==s).map(t=>[t.id,t.title])],a.next||'',k=>a.next=k)),conditions(a),edit(a,'pulse','Level channel to change'),field('Channel action','',select([['pulse','Pulse'],['on','Turn on'],['off','Turn off'],['toggle','Toggle']],a.signal||'pulse',v=>a.signal=v)),edit(a,'adjust','Change friendship','number','Uses the two companions in Requirements.'),edit(a,'advance','Advance active quest','text','Enter the ID of the active RPG quest.'),edit(a,'goto','Branch to step','text','Copy the step ID from RPG. A number follows the current order. Blank completes the current step.'),edit(a,'join','Start RPG quest','text','Quest ID. Requires the RPG kit.'),edit(a,'friend','Companion to reward','text','Only offered when this companion is present.'),edit(a,'gain','Bond points','number'),edit(a,'change','Score to change'),edit(a,'delta','Points to add','number','Scores run from −100 to 100.'),edit(a,'flag','Set game flag'),edit(a,'clear','Clear flag instead','checkbox'),button('Remove reply',()=>{s.answers.splice(i,1);draw()},'remove'));
   main.append(box);
  });
  main.append(button('+ Reply',()=>{s.answers.push({label:''});draw();const box=main.querySelectorAll(':scope > details');box[box.length-1].open=true;box[box.length-1].scrollIntoView({block:'nearest'})}),button('Remove scene',()=>{
   if(list.some(t=>t.answers.some(a=>a.next===s.id))){note.textContent='Remove incoming links first.';return}
   list.splice(list.indexOf(s),1);cur=list[0];draw();
  },'remove'));
  for(const d of main.querySelectorAll('details'))d.style.cssText='background:#e4edff;padding:10px;border-radius:14px;cursor:pointer;overflow-wrap:anywhere';
  note.textContent='Open Pause → Story to talk. Enable recurring conversations to revisit a scene.';
 }
 draw();
}

// Trace links without running the game or consuming a player's saved choices.
function traceScenes(scenes,current,go,audit){
 const box=node('details');
 box.append(node('summary','Trace paths from this scene'));
 box.ontoggle=()=>{
  if(!box.open)return;
  const summary=box.querySelector('summary');box.replaceChildren(summary);
  const {blocked}=audit();
  const {reachable,routeTo,partial}=traceStory(scenes,blocked,[current]);
  const queue=[...reachable];
  const byId=new Map(scenes.map(s=>[s.id,s]));
  const incoming=scenes.filter(t=>t.answers.some(a=>a.next===current.id));
  box.append(node('p','Linked from '+(incoming.map(t=>t.title).join(', ')||'no other scenes')+'. Shows one route per destination. Routes respect exclusive groups and skip contradictory replies. Check remaining requirements in play.'));
  const effects=node('details');effects.append(node('summary','Choices and consequences'));
  for(const s of queue)for(const a of s.answers){
   const notes=[blocked.has(a)&&'contradictory requirements',a.friend&&a.friend+' bond '+(a.gain||0),a.join&&'start '+a.join,a.advance&&'advance '+a.advance+(a.goto?' to '+a.goto:''),a.change&&a.change+' '+(a.delta||0),a.flag&&(a.clear?'clear ':'set ')+a.flag,a.adjust&&a.left+' + '+a.right+' '+a.adjust,a.pulse&&(a.signal||'pulse')+' '+a.pulse,s.exclusive&&'lock alternatives in '+s.exclusive].filter(Boolean);
   effects.append(node('p',s.title+' / '+a.label+' → '+(byId.get(a.next)?.title||'Finish')+(notes.length?' · '+notes.join(' · '):'')));
  }
  box.append(effects);
  for(const s of queue){
   if(s.ending||!s.answers.some(a=>a.next)){
    box.append(node('small',s.ending?'Ending':'Final conversation'),button(routeTo(s).map(t=>t.title).join(' → '),()=>go(s)));
   }
  }
  if(partial)box.append(node('p','Large branch graph. This preview covers only some routes.'));
  else if(!queue.some(s=>s.ending))box.append(node('p','No ending linked. This can be a side conversation.'));
 };
 return box;
}
