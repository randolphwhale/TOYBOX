// A patch owns one compiled table. Rebuild it only when a relevant row
// changes state. The maker's clock and the field use the same resolver.
import {matchesSchedule,SEASONS,DAYS} from '../../../systems/calendar.js';

const lower=s=>String(s??'').trim().toLowerCase();
const level=n=>Number.isFinite(+n)?Math.min(50,Math.max(1,Math.round(+n))):1;
const between=(a,b)=>[Math.min(a,b),Math.max(a,b)];
const numeric=(s,d)=>s==null||s===''||!Number.isFinite(+s)?d:+s;
const modes=new Set(['replace','multiply','add','remove','close']);
const phases=new Set(['dawn','day','dusk','night']);
const skies=new Set(['clear','rain','snow','wind','fog','storm']);
const civil=new Set([...SEASONS,...DAYS,...DAYS.map(s=>s.slice(0,3)),'weekend','weekday','first','last']);
export const encounterLimit=60;
const startingSky={rain:'downpour',storm:'downpour',snow:'whiteout',sand:'duststorm',sun:'heatwave',heat:'heatwave'};
export const encounterSky=weather=>Object.hasOwn(startingSky,lower(weather))?startingSky[lower(weather)]:null;

export function speciesLookup(engine) {
  const map=new Map();
  for(const pet of engine.SPECIES_LIST){
    map.set(lower(pet.name),pet);map.set(lower(pet.id),pet);
  }
  return q=>{
    if(q && typeof q==='object')return q;
    const id=lower(q);
    return map.get(id)||map.get(id.replace(/[_-]+/g,' '))||null;
  };
}

export function parseRange(s,d=[3,6]){
  const m=/(\d+)\s*(?:-|to|\.\.)\s*(\d+)/i.exec(String(s??''));
  if(m)return between(level(m[1]),level(m[2]));
  const n=/(\d+)/.exec(String(s??''));
  return n?[level(n[1]),level(n[1])]:d;
}

// Tumblet 40 3-5, Digby 25. The single number is a weight. Use “Lv 5”
// when specifying a level without a weight, as in existing games.
export function parseTable(B,text,lv=[3,6],warn) {
  const rows=[];
  for(const raw of String(text??'').split(/[,;\n|]+/)){
    const s=raw.trim();
    if(!s)continue;
    const m=/^(.*?)(?:\s+(\d+(?:\.\d+)?)(?!\s*(?:-|to)))?(?:\s+(?:lv\.?\s*)?(\d+)(?:\s*(?:-|to)\s*(\d+))?)?\s*$/i.exec(s);
    if(!m){warn?.('Check the entry “'+s.slice(0,60)+'”.');continue}
    const pet=B.speciesFor((m[1]||s).trim());
    if(!pet?.id){warn?.('Unknown pet “'+s.slice(0,60)+'”.');continue}
    const a=m[3]?level(m[3]):lv[0],b=m[4]?level(m[4]):m[3]?a:lv[1];
    if(a>b)warn?.('Reversed level range for '+pet.name+'. Using '+b+'–'+a+'.');
    if(m[3]&&a!==+m[3] || m[4]&&b!==+m[4])warn?.('Levels for '+pet.name+' must be from 1 to 50.');
    const weight=Math.min(1e100,Math.max(.1,numeric(m[2],10)));
    if(m[2] && +m[2]!==weight)warn?.(pet.name+' uses a weight of '+weight+'. Use Remove to exclude a pet.');
    rows.push({species:pet.id,weight,lvMin:Math.min(a,b),lvMax:Math.max(a,b)});
  }
  return rows;
}

export function typeTable(B, type, lv) {
  const E = B.engine; const t = lower(type);
  let list = (E.SPECIES_LIST || []).filter((s) => !s.static && !/apex|myth/i.test(String(s.line || s.lineKind || '')) && (t === 'any' || !t || (s.types || []).includes(t)));
  const base = list.filter((s) => (s.stage || 0) === 0), mid = list.filter((s) => (s.stage || 0) === 1);
  const rows = base.slice(0, 7).map((s, i) => ({ species: s.id, weight: 30 - i * 3, lvMin: lv[0], lvMax: lv[1] }));
  if (lv[1] >= 14) for (const s of mid.slice(0, 3)) rows.push({ species: s.id, weight: 6, lvMin: Math.max(lv[0], 14), lvMax: lv[1] });
  return rows.length ? rows : (E.SPECIES_LIST || []).slice(0, 3).map((s) => ({ species: s.id, weight: 10, lvMin: lv[0], lvMax: lv[1] }));
}

// Keep the text format portable. The optional short form in “during”
// precedes all extra rows. Imported games choose a replacement by priority.
function actionParts(action){
  const m=/^(\w+)(?:\s+(-?\d+))?$/.exec(action);
  return {mode:m?.[1]||action,priority:m?.[2]||''};
}
export function scheduleRows(text) {
  return String(text||'').split(/[;\n]/).filter(s=>s.trim()).map(line=>{
    const [when='',action='',pets='',...extra]=line.split('>').map(v=>v.trim());
    return {when,...actionParts(action),pets,extra,line};
  });
}

function inspect(when,watch,warn){
  if(!when||when==='off')return;
  if(when.length>500)warn('Conditions use only the first 500 characters.');
  for(const raw of when.slice(0,500).split(/[\s,&|]+/)){
    if(!raw)continue;
    const key=raw.replace(/^!+/,''),term=lower(key);
    if(key.startsWith('flag:')||key.startsWith('signal:')){
      const split=key.indexOf(':'),kind=key.slice(0,split),name=key.slice(split+1);
      if(name)watch[kind].add(name);else warn('Give the '+kind+' a name.');
    }else if(phases.has(term))watch.phase=true;
    else if(skies.has(term))watch.weather=true;
    else if(civil.has(term)||/^(?:\d{4}-)?(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])(?:\.\.(?:\d{4}-)?\d\d-\d\d)?$/.test(term))watch.date=true;
    else if(/^\d{1,2}(?::\d\d)?-\d{1,2}(?::\d\d)?$/.test(term))watch.time=true;
    else if(term!=='*'&&term!=='always')warn('Unknown condition “'+key.slice(0,50)+'”.');
  }
}

function apply(rows,base,listed,warnings){
  const active=rows.filter(r=>r.active);
  const applied=[],effects=[];
  let table=base.map(r=>({...r})),closed=false;
  function use(row){
    const {when,mode,entries}=row;
    if(mode==='replace')table=entries.map(r=>({...r}));
    else if(mode==='add')table.push(...entries.map(r=>({...r})));
    else if(mode==='close')closed=true;
    else {
      for(const n of entries){
        const present=table.filter(r=>r.species===n.species);
        if(!present.length)warnings.push('No matching '+n.species+' to '+mode+' for '+when+'.');
        if(mode==='remove')table=table.filter(r=>r.species!==n.species);
        else for(const r of present)r.weight=Math.min(1e150,r.weight*Math.min(100,n.weight));
      }
    }
    applied.push(when);effects.push({when,mode,priority:row.priority,index:row.index});
  }
  if(listed){
    for(const row of active){
      use(row);
      if(closed)break;
    }
  }else{
    const replacements=active.filter(r=>r.mode==='replace').sort((a,b)=>b.priority-a.priority);
    const first=replacements[0];
    if(first){
      if(replacements[1]?.priority===first.priority)warnings.unshift('Tied replacements at priority '+first.priority+'. Using the first.');
      use(first);
    }
    for(const row of active)if(row.mode!=='replace')use(row);
  }
  if(!closed&&!table.length)warnings.push('The changes leave no encounters. Choose Close if this is intentional.');
  const used=new Set(effects.map(e=>e.index));
  const skipped=rows.filter(row=>!used.has(row.index)).map(({index,when,active})=>({
    index,when,reason:!active?'condition not met':listed?'after Close':'another replacement won'
  }));
  return {table:closed?[]:table,closed,applied,effects,skipped,warnings};
}

export function encounterPlan(B,props={}){
  const warnings=[],watch={flag:new Set(),signal:new Set()};
  const warn=s=>warnings.push(s);
  const lv=parseRange(props.levels);
  let base=parseTable(B,props.pets,lv,warn);
  if(!base.length){
    base=typeTable(B,props.type||'any',lv);
    if(String(props.pets||'').trim())warn('No recognised pets in the base list. Using the automatic type table.');
  }
  const extras=scheduleRows(props.schedule);
  const input=extras.slice(0,encounterLimit);
  if(extras.length>encounterLimit)warn('Only the first '+encounterLimit+' extra rows run.');
  input.unshift({when:String(props.during||'off'),...actionParts(props.change||'replace'),pets:props.visitors});
  const rows=input.map(({when,mode,pets,priority,extra},index)=>{
    const problem=msg=>warn((index?'Row '+index:'First change')+' · '+msg);
    if(!when)problem('Add a condition.');
    inspect(when,watch,problem);
    if(when!=='off'&&!modes.has(mode))problem('Unknown change “'+String(mode).slice(0,35)+'”.');
    if(extra?.length)problem('Only the first three columns run.');
    const entries=when==='off'||mode==='close'?[]:parseTable(B,pets,lv,problem);
    if(when!=='off'&&modes.has(mode)&&mode!=='close'&&!entries.length)problem('Choose a pet for this change.');
    if(mode==='multiply'&&entries.some(e=>e.weight>100))problem('The largest multiplier is 100.');
    return {index,when,mode,priority:numeric(priority,0),entries,active:false,
      valid:when&&when!=='off'&&modes.has(mode)&&(mode==='close'||entries.length>0)};
  }).filter(r=>r.valid);
  const listed=props.encounterOrder==='listed';
  const inputs=[...watch.flag].map(key=>({key,kind:'flag'})).concat([...watch.signal].map(key=>({key,kind:'signal'})));
  let result=null,phase,sky,day,date,season,weekday,minute;
  function read(clock,weather='clear',flags){
    if(result&&!rows.length)return result;
    let dirty=!result;
    const cal=clock?.calendar;
    if(watch.phase&&phase!==clock?.phase){phase=clock?.phase;dirty=true}
    if(watch.weather&&sky!==weather){sky=weather;dirty=true}
    if(watch.date&&(day!==cal?.day||season!==cal?.season||weekday!==cal?.weekday||date!==cal?.date)){
      day=cal?.day;season=cal?.season;weekday=cal?.weekday;date=cal?.date;dirty=true;
    }
    if(watch.time){
      const n=Math.floor((clock?.hours??12)*60+1e-9);
      if(n!==minute){minute=n;dirty=true}
    }
    for(const input of inputs){
      const on=input.kind==='flag'?!!flags?.getFlag?.(input.key):!!flags?.getSignal?.(input.key);
      if(on!==input.on){input.on=on;dirty=true}
    }
    if(!dirty)return result;
    let changed=!result;
    for(const row of rows){
      const on=matchesSchedule(row.when,clock,weather,flags);
      if(on!==row.active){row.active=on;changed=true}
    }
    if(changed)result=apply(rows,base,listed,warnings.slice());
    return result;
  }
  return {inputs,read,scheduled:rows.length>0,usesCalendar:!!watch.date};
}

export function resolveEncounters(B,props,clock,weather,flags) {
  return encounterPlan(B,props).read(clock,weather,flags);
}

export function previewFor(B,props,clock,weather,flags){
  const plan=encounterPlan(B,props);
  const result=plan.read(clock,weather,flags);
  const weights=new Map();
  let sum=0;
  for(const {species,weight} of result.table){
    sum+=weight;weights.set(species,(weights.get(species)||0)+weight);
  }
  const chances=Array.from(weights,([species,weight])=>({species,name:B.speciesFor(species).name,weight,percent:100*weight/sum}));
  const odds=chances.map(r=>r.name+' '+(r.percent<.05?'<0.1':Number(r.percent.toFixed(1)))+'%');
  return {...result,chances,odds,inputs:plan.inputs,usesCalendar:plan.usesCalendar};
}
