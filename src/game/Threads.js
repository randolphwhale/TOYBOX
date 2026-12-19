// A scene becomes available through a starting point or a chosen link.
// Persist stable scene keys, never the current position in an editable list.
export const validKey=k=>typeof k==='string'&&/^[a-z0-9_. -]{1,60}$/i.test(k)&&!(k in Object.prototype);
export const flagList=text=>String(text||'').split(',').map(v=>v.trim()).filter(Boolean);
export function threads(book,save,level,rpg,signals){
 const scenes=Array.isArray(book?.scenes)?book.scenes.filter(s=>validKey(s?.id)&&Array.isArray(s.answers)):[];
 const done=s=>save.getFlag('read.'+s.id),value=k=>validKey(k)?save.getVar(k):0;
 function member(key){return rpg?.companions?.find(a=>a.rec?.key===key||a.rec?.name===key||a.rec?.arch===key)}
 const pairId=c=>{
  const a=member(c.left),b=member(c.right);
  if(!a||!b||a===b)return null;
  return JSON.stringify([a,b].map(m=>m.rec.key||m.rec.name).sort());
 };
 const affinity=c=>save.data.friendships?.[pairId(c)]??0;
 const standings=()=>[...new Map(scenes.flatMap(s=>[s,...s.answers]).filter(c=>c.left&&pairId(c)).map(c=>[pairId(c),c.left+' + '+c.right+'  '+affinity(c)])).values()];
 function notify(a){
  if(!a.pulse||!signals)return;
  if(a.signal==='on'||a.signal==='off')signals.set(a.pulse,a.signal==='on');
  else if(a.signal==='toggle')signals.toggle(a.pulse);
  else signals.pulse(a.pulse);
 }
 function passes(c){
  return (!c.channel||!!signals&&signals.get(c.channel)!==!!c.off)
   &&(!c.allFlags||flagList(c.allFlags).every(k=>validKey(k)&&save.getFlag(k)))
   &&(!c.anyFlags||flagList(c.anyFlags).some(k=>validKey(k)&&save.getFlag(k)))
   &&(!c.memory||validKey(c.memory)&&save.getFlag('memory.'+c.memory))
   &&(!c.left&&!c.right||pairId(c)&&(c.less?affinity(c)<=(c.threshold??0):affinity(c)>=(c.threshold??0)))
   &&(!c.advance||rpg?.questState?.(c.advance)==='active'&&rpg.curStep?.(c.advance)&&(!c.goto||rpg.quests?.get(c.advance)?.steps.some((x,i)=>x.id===c.goto||String(i+1)===c.goto)))
   &&(!c.quest||rpg?.questState?.(c.quest)===(c.status||'done'))
   &&(!c.join||rpg?.questState?.(c.join)==='none')
   &&(!c.friend||member(c.friend))
   &&(!c.person||(member(c.person)?.bond??-1)>=(c.bond||0))
   &&(!c.place||c.place===level)&&(!c.need||validKey(c.need)&&save.getFlag(c.need)!==!!c.absent)
   &&(!c.meter||(c.below?value(c.meter)<=(c.limit??0):value(c.meter)>=(c.limit??0)))
   &&(!c.plus||value('cycle')>0);
 }
 const ended=()=>scenes.find(s=>s.ending&&done(s));
 const ready=s=>scenes.includes(s)&&(!done(s)||s.repeat&&!s.ending)&&(!s.exclusive||!scenes.some(x=>x!==s&&x.exclusive===s.exclusive&&done(x)))&&(s.start||save.getFlag('open.'+s.id))&&passes(s)&&(!s.ending||!ended());
 const choices=s=>ready(s)?s.answers.filter(a=>a&&passes(a)):[];
 const available=()=>scenes.filter(s=>choices(s).length);
 function choose(s,a){
  if(!choices(s).includes(a))return false;
  const again=done(s);
  if(again){
   if(a.next&&scenes.some(x=>x.id===a.next))save.setFlag('open.'+a.next);
   notify(a);
   save.commit();return true;
  }
  if(a.join&&!rpg?.startQuest?.(a.join))return false;
  if(a.advance)rpg.advance(a.advance,a.goto);
  if(a.left&&a.adjust){
   const id=pairId(a);
   if(id)(save.data.friendships||={})[id]=Math.max(-100,Math.min(100,affinity(a)+(+a.adjust||0)));
  }
  if(a.friend){
   const friend=member(a.friend);
   if(friend)friend.rec.bond=friend.bond=Math.max(0,(friend.bond||0)+(+a.gain||0));
  }
  save.setFlag('read.'+s.id);
  if(validKey(a.flag))save.setFlag(a.flag,!a.clear);
  if(validKey(a.change)&&a.change!=='cycle')save.setVar(a.change,Math.max(-100,Math.min(100,value(a.change)+(+a.delta||0))));
  if(a.next&&scenes.some(x=>x.id===a.next))save.setFlag('open.'+a.next);
  notify(a);
  if(s.ending)save.data.finished=true;
  save.commit();return true;
 }
 const meters=[...new Set(scenes.flatMap(s=>[s,...s.answers].flatMap(a=>[a?.meter,a?.change])).filter(validKey))];
 return {affinity,standings,scenes,ready,done,available,choices,choose,value,ended,meters};
}
export function inherit(book,source,dest){
 const t=threads(book,source);
 if(!book.plus||!t.ended()||dest.data.created||source===dest)return false;
 dest.setVar('cycle',t.value('cycle')+1);
 if(book.keepMeters)for(const k of t.meters)if(k!=='cycle')dest.setVar(k,t.value(k));
 // Copy only chosen character data. Quests and world events start fresh.
 const transfer=(src,dst)=>{
  const copy=key=>{if(src[key]!=null)dst[key]=structuredClone(src[key])};
  if(book.keepPets){copy('party');copy('battle')}
  if(book.keepHome)copy('home');
  if(book.keepHero&&src.rpg){
   const keys=['v','lvl','xp','pts','alloc','skillPts','skills','bag','gear','equip','weaponGear','party'];
   dst.rpg=structuredClone(Object.fromEntries(keys.filter(k=>Object.hasOwn(src.rpg,k)).map(k=>[k,src.rpg[k]])));
  }
 };
 transfer(source.data,dest.data);
 if(book.keepPairs&&source.data.friendships)dest.data.friendships=structuredClone(source.data.friendships);
 for(const [key,record] of Object.entries(source.data.journeys||{})){
  if(!record||!/^\["(pets|home|rpg)"/.test(key))continue;
  const out={};transfer(record,out);
  if(Object.keys(out).length)(dest.data.journeys||={})[key]=out;
 }
 if(book.keepBag)dest.data.inventory=structuredClone(source.data.inventory);
 for(const s of t.scenes)if(s.ending&&(t.done(s)||source.getFlag('memory.'+s.id)))dest.setFlag('memory.'+s.id);
 return true;
}
export function example(){
 const a=(label,next,change,delta,flag)=>({label,next,change,delta,...(flag?{flag}:{})});
 const line=(id,title,who,text,answers,extra={})=>({id,title,who,text,answers,...extra});
 return [
 line('bell','The last ferry','Nell','One seat left. The lighthouse keeper needs medicine. Bram promised his sister he would be home before the flood.',[
 a('Send the medicine','anchor','Mercy',15,'keeper_saved'),a('Let Bram sail','promise','Bram and Nell',20,'bram_home')],{start:true}),
 line('anchor','The empty pier','Bram','I know why you did it. Help me light the beacon so she knows I am safe.',[a('Stay until dawn','light','Bram and Nell',10,'beacon_lit'),a('Walk away','mist','Bram and Nell',-10)]),
 line('promise','Keeping a promise','Nell','He made it. I can row the medicine out myself, but I need a second pair of hands.',[a('Take the oars','light','Mercy',10,'keeper_saved'),a('Wait for calmer water','mist','Mercy',-5)]),
 line('letters','Letters from the bay','Bram & Nell','Bram — I saved you a seat.\nNell — Then I suppose we are even.',[a('Keep the letter','','Bram and Nell',5,'letter')],{start:true,meter:'Bram and Nell',limit:10}),
 line('light','A light across the water','Epilogue','For the first time in a hundred years, the beacon shines through the entire winter.',[{label:'Watch the sunrise'}],{ending:true}),
 line('mist','A quiet shore','Epilogue','Spring comes late. The children still leave candles in the windows.',[{label:'Remember the bay'}],{ending:true}),
 line('echo','A familiar crossing','Nell','I dreamt of this pier. This time, let’s mend the second boat before the storm.',[a('Build together','light','Mercy',20,'boat_fixed')],{start:true,plus:true})
 ];
}
