// A scene becomes available through a starting point or a chosen link.
// Persist stable scene keys, never the current position in an editable list.
export const validKey=k=>typeof k==='string'&&/^[a-z0-9_. -]{1,60}$/i.test(k)&&!(k in Object.prototype);
export const flagList=text=>String(text||'').split(',').map(v=>v.trim()).filter(Boolean);
export function storyContradictions(s, a, catalog) {
  const errors = new Set();
  const on = new Set(), off = new Set(), required = new Map(), bounds = new Map();
  const range = (key, limit, below) => {
    const pair = bounds.get(key) || [-Infinity, Infinity];
    if (below) pair[1] = Math.min(pair[1], limit ?? 0);
    else pair[0] = Math.max(pair[0], limit ?? 0);
    bounds.set(key, pair);
    if (pair[0] > pair[1]) errors.add(key + ' has conflicting minimum and maximum values.');
  };
  const need = (id, status) => {
    if (required.has(id) && required.get(id) !== status) errors.add('The quest “' + id + '” cannot be both ' + status + ' and ' + required.get(id) + '.');
    required.set(id, status);
  };
  for (const c of [s, a]) {
    if (c.need) (c.absent ? off : on).add(c.need);
    for (const k of flagList(c.allFlags)) on.add(k);
    if (c.meter) range(c.meter, c.limit, c.below);
    if (c.left && c.right) range([c.left, c.right].sort().join(' + '), c.threshold, c.less);
    if (c.quest) need(c.quest, c.status || 'done');
    if (c.advance) need(c.advance, 'active');
  }
  if (a.channel && s.channel === a.channel && !!a.off !== !!s.off) errors.add('The switch “' + a.channel + '” must be both on and off.');
  if (a.place && s.place && a.place !== s.place) errors.add('The scene and reply require different levels.');
  for (const k of off) if (on.has(k)) errors.add('The flag “' + k + '” must be both on and off.');
  for (const c of [s,a]) {
    const any = flagList(c.anyFlags);
    if (any.length && any.every(k => off.has(k))) errors.add('Every alternative flag must be off. Allow at least one to turn on.');
  }
  if (a.join && required.get(a.join) === 'active') errors.add('A quest that is already active cannot start again.');
  if (a.join && required.get(a.join) === 'done' && catalog?.quests.get(a.join)?.every(({ q }) => !q.repeat))
    errors.add('This completed quest cannot repeat.');
  if (catalog) {
    const keys = new Set([s.left,s.right,s.person,a.left,a.right,a.person,a.friend].filter(k => catalog.members.has(k)));
    if (keys.size > 2) errors.add('This reply requires more than two companions at once.');
  }
  return [...errors];
}

export function threads(book, save, level, rpg, signals, ctx = null) {
  const seen = new Set();
  const scenes = Array.isArray(book?.scenes) ? book.scenes.filter(s => {
    if (!validKey(s?.id) || !Array.isArray(s.answers) || seen.has(s.id)) return false;
    seen.add(s.id);
    return true;
  }) : [];
  const done = s => save.getFlag('read.' + s.id);
  const value = k => validKey(k) ? save.getVar(k) : 0;
  // The story log, scores and ending memories belong to the campaign. Named
  // flags use the same travel policy as rules, NPCs, RPG and Exploration.
  const flags = ctx?.rules?.flags;
  const reserved = k => /^(read|open|memory)\./.test(k);
  const flag = k => validKey(k) && (flags && !reserved(k) ? flags.get(k) : save.getFlag(k));
  const history = s => save.data.storyChoices?.[s.id];
  const savedScores = Array.isArray(save.data.storyScores) ? save.data.storyScores : [];
  const meters = [...new Set([...savedScores, ...scenes.flatMap(s => [s,...s.answers].flatMap(a => [a?.meter, a?.change]))].filter(validKey))];

  function member(key) {
    if (!key) return null;
    const party = rpg?.companions || [];
    for (const field of ['key', 'name', 'arch']) {
      const matches = party.filter(a => a?.rec?.[field] === key && a.entity?.alive !== false);
      if (matches.length) return matches.length === 1 ? matches[0] : null;
    }
    return null;
  }
  function pairId(c) {
    const a = member(c.left), b = member(c.right);
    if (!a || !b || a === b) return null;
    const keys = [a, b].map(m => m.rec.key || m.rec.name).sort();
    return keys[0] && keys[0] !== keys[1] ? JSON.stringify(keys) : null;
  }
  const affinity = c => save.data.friendships?.[pairId(c)] ?? 0;
  const pairName = c => [c.left, c.right].map(k => member(k)?.rec.name || k).join(' + ');
  const standings = () => [...new Map(scenes.flatMap(s => [s,...s.answers])
    .filter(c => c?.left && pairId(c)).map(c => [pairId(c), pairName(c) + '  ' + affinity(c)])).values()];

  function passes(c, again = false) {
    if (!c || typeof c !== 'object') return false;
    if (c.person) {
      const pal = member(c.person);
      if (!pal || (pal.bond ?? pal.rec.bond ?? 0) < (c.bond || 0)) return false;
    }
    if (c.left || c.right) {
      if (!pairId(c) || (c.less ? affinity(c) > (c.threshold ?? 0) : affinity(c) < (c.threshold ?? 0))) return false;
    }
    if (!again) {
      if (c.join && !(rpg?.canStartQuest ? rpg.canStartQuest(c.join) : rpg?.questState?.(c.join) === 'none')) return false;
      if (c.advance && !(rpg?.canAdvance ? rpg.canAdvance(c.advance, c.goto) :
        rpg?.questState?.(c.advance) === 'active' && rpg.curStep?.(c.advance) &&
        (!c.goto || rpg.quests?.get(c.advance)?.steps.some((x,i) => x.id === c.goto || String(i+1) === c.goto)))) return false;
      if (c.friend && !member(c.friend)) return false;
    }
    return (!c.channel || !!signals && signals.get(c.channel) !== !!c.off)
      && (!c.allFlags || flagList(c.allFlags).every(flag))
      && (!c.anyFlags || flagList(c.anyFlags).some(flag))
      && (!c.memory || validKey(c.memory) && save.getFlag('memory.' + c.memory))
      && (!c.quest || rpg?.questState?.(c.quest) === (c.status || 'done'))
      && (!c.place || c.place === level)
      && (!c.need || validKey(c.need) && flag(c.need) !== !!c.absent)
      && (!c.meter || (c.below ? value(c.meter) <= (c.limit ?? 0) : value(c.meter) >= (c.limit ?? 0)))
      && (!c.plus || value('cycle') > 0);
  }
  const ended = () => scenes.find(s => s.ending && done(s));
  const ready = s => scenes.includes(s) && (!done(s) || s.repeat && !s.ending) &&
    (!s.exclusive || !scenes.some(x => x !== s && x.exclusive === s.exclusive && done(x))) &&
    (s.start || save.getFlag('open.' + s.id)) && passes(s) && (!s.ending || !ended());
  const choices = s => ready(s) ? s.answers.filter(a => passes(a, done(s))) : [];
  const available = () => scenes.filter(s => choices(s).length);
  const change = (name, amount) => name + ' ' + (amount > 0 ? '+' : '') + amount;
  // Ordinary story scenes pay once. RPG decisions call these same operations
  // when the quest engine accepts a reply and advances its own step.
  function applyChanges(a) {
    const result = [];
    if (a.left && a.adjust) {
      const id = pairId(a), old = affinity(a);
      if (id) {
        (save.data.friendships ||= {})[id] = Math.max(-100, Math.min(100, old + (+a.adjust || 0)));
        result.push(change(pairName(a), affinity(a) - old));
      }
    }
    if (a.friend) {
      const pal = member(a.friend);
      if (pal) {
        const old = pal.bond ?? pal.rec.bond ?? 0;
        pal.rec.bond = pal.bond = Math.max(0, old + (+a.gain || 0));
        result.push(change(pal.rec.name || a.friend, pal.bond - old));
        rpg.emit?.('party');
      }
    }
    if (validKey(a.flag) && !reserved(a.flag)) {
      if (flags) flags.set(a.flag, !a.clear);
      else save.setFlag(a.flag, !a.clear);
    }
    if (validKey(a.change) && a.change !== 'cycle') {
      if (!Array.isArray(save.data.storyScores)) save.data.storyScores = [];
      if (!save.data.storyScores.includes(a.change)) save.data.storyScores.push(a.change);
      if (!meters.includes(a.change)) meters.push(a.change);
      const old = value(a.change);
      const next = Math.max(-100, Math.min(100, old + (+a.delta || 0)));
      const vars = ctx?.rules?.vars;
      if (vars?.spec?.(a.change)?.saved && ctx.save.data.vars === save.data.vars) vars.set(a.change, next);
      else save.setVar(a.change, next);
      result.push(change(a.change, value(a.change) - old));
    }
    return result;
  }
  function sendSignal(a) {
    if (a.pulse && signals) {
      if (a.signal === 'on' || a.signal === 'off') signals.set(a.pulse, a.signal === 'on');
      else if (a.signal === 'toggle') signals.toggle(a.pulse);
      else signals.pulse(a.pulse);
    }
  }
  let result = [];
  function choose(s, a) {
    if (!choices(s).includes(a)) return false;
    const again = done(s);
    result = [];
    if (!again) {
      if (a.join && !rpg?.startQuest?.(a.join)) return false;
      if (a.advance && rpg.advance(a.advance, a.goto) === false) return false;
      for (const id of [a.join, a.advance]) if (id) {
        const name = rpg.quests?.get(id)?.name || id;
        result.push((rpg.questState?.(id) === 'done' ? 'Completed ' : id === a.join ? 'Started ' : 'Updated ') + name);
      }
      save.setFlag('read.' + s.id);
      result.push(...applyChanges(a));
      if (s.ending) save.data.finished = true;
      (save.data.storyChoices ||= {})[s.id] = { label: String(a.label || ''), effects: result };
    }
    if (a.next && seen.has(a.next)) save.setFlag('open.' + a.next);
    sendSignal(a);
    const payload = { id: s.id, branch: a.label, groups: [s.id, s.title].filter(Boolean), again, ending: !!s.ending };
    ctx?.events?.emit?.('storyReply', payload);
    ctx?.rules?.fire?.('storyReply', payload);
    if (s.ending) ctx?.rules?.fire?.('storyEnding', payload);
    save.commit();
    return true;
  }
  return { affinity, standings, passes, applyChanges, sendSignal, scenes, ready, done, available, choices, choose, value, ended, meters, history, effects: () => result };
}
export function inherit(book,source,dest){
 const t=threads(book,source);
 if(!book?.plus||!t.ended()||dest.data.created||dest.data.savedAt||source===dest||source.data===dest.data)return false;
 if(source.active&&source.gameId===dest.gameId&&source.slot===dest.slot)return false;
 dest.setVar('cycle',t.value('cycle')+1);
 if(book.keepMeters){
  const meters=t.meters.filter(k=>k!=='cycle');
  for(const k of meters)dest.setVar(k,t.value(k));
  if(meters.length)dest.data.storyScores=meters;
 }
 // Copy only chosen character data. Quests and world events start fresh.
 const transfer=(src,dst)=>{
  const copy=key=>{if(src[key]!=null)dst[key]=structuredClone(src[key])};
  if(book.keepPets){copy('party');copy('battle')}
  if(book.keepHome)copy('home');
  // Build 31 bundled the RPG bag with the hero. Preserve old books unless
  // their maker explicitly chooses a different policy.
  const supplies=book.keepSupplies??book.keepHero;
  if((book.keepHero||supplies)&&src.rpg){
   const keys=['v'];
   if(book.keepHero)keys.push('lvl','xp','pts','alloc','allocPaid','skillPts','skills','gear','equip','weaponGear','party','waiting');
   if(supplies)keys.push('bag');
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
