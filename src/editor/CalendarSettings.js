// Preview uses a private civil date. No writes to the level or a running save.
import { registerLevelSettingsGroup } from './levelSettingsRegistry.js';
import { calendarInfo, civilDay, dateLabel, localTime, matchesSchedule, scheduleIssues, SEASONS } from '../systems/calendar.js';
import { phaseOf } from '../systems/clock.js';
import { ensureKits, getKit } from '../kits/load.js';

const title = s => s.charAt(0).toUpperCase() + s.slice(1);
const input = (type, value, commit, attrs = {}) => {
  const el = Object.assign(document.createElement('input'), { type, value, ...attrs });
  el.style.cssText = 'max-width:100%;width:100%;min-width:0;box-sizing:border-box';
  if (commit) el.onchange = () => {
    if (el.checkValidity() && el.value !== '') commit(type === 'number' ? Number(el.value) : el.value);
  };
  return el;
};
function select(options, value, commit) {
  const el = document.createElement('select');
  for (const item of options) {
    const [id, label] = Array.isArray(item) ? item : [item, title(item)];
    el.add(new Option(label, id));
  }
  el.value = value;
  el.onchange = () => commit(el.value);
  el.style.cssText = 'width:100%;min-width:0;max-width:100%';
  return el;
}
function build({ h, row, settings, level, set }) {
  const cfg = settings.calendar || {};
  const source = cfg.source || 'off';
  const real = source === 'computer';
  const out = [];
  const hint = text => h('p', {class:'tb-row-note'}, text);
  const change = key => value => set({calendar:{...cfg,[key]:value}}, 'Edit calendar');
  const initial = real ? localTime() : { day:civilDay(cfg.date) ?? civilDay('2026-03-01'), hours:cfg.start ?? 8 };
  out.push(row('Time source', select([['off','Use level sky'],['simulated','Simulated'],['story','Story events'],['computer','Computer clock']],source,v=>{
    const next = {date:dateLabel(initial.day),start:settings.clock?.start ?? 8,minutes:20,...cfg, source:v};
    if (v === 'computer') delete next.season;
    set({calendar:v === 'off' ? undefined : next},'Calendar source');
  })));
  if (source === 'off') {
    out.push(hint('Choose a calendar to enable seasons, weekdays and dated events. Computer clock follows local time even while the game is closed.'));
    return out;
  }
  out.push(hint(real ? 'Uses the player’s local time. Beds heal without changing the date. Time rules cannot move the clock.' :
    source === 'story' ? 'Time stands still until a rule, dial or bed advances it.' : 'The clock runs during play. Set how many real minutes make a full day.'));
  if (!real) {
    out.push(row('Start date', input('date',dateLabel(initial.day),change('date'),{min:'1001-01-01',max:'9998-12-31'})));
    out.push(row('Start hour', input('number',initial.hours,change('start'),{min:0,max:23.75,step:0.25})));
    if (source === 'simulated') out.push(row('Minutes per day',input('number',cfg.minutes ?? 20,change('minutes'),{min:0.25,max:1440,step:0.25})));
    out.push(row('Season',select([['auto','By month'],...SEASONS],cfg.season || 'auto',change('season'))));
    out.push(row('Save group',input('text',cfg.id || 'world',change('id'),{maxLength:64})));
    out.push(hint('Levels with the same time source and save group share their date in a game.'));
  }
  out.push(row('Spring starts',select('Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ').map((m,i)=>[i+1,m]),cfg.springMonth || 3,v=>change('springMonth')(+v))));
  out.push(row('Home reset hour',input('number',cfg.reset ?? 6,change('reset'),{min:0,max:23,step:1})));
  const zones = (level.parts || []).filter(p=>p.type === 'bt_zone');
  const stalls = (level.parts || []).filter(p => (p.type === 'vendor_stall' || p.type.startsWith('shop_')) && (p.props?.opening || String(p.props?.stock || '').includes('@')));
  const offers = Object.values(level.ext?.rpg?.quests || {}).filter(q=>q?.available);
  const rules = (level.ext?.rules || []).filter(r=>r?.when?.on === 'calendar' && r.enabled !== false);
  const summary = h('strong',{}), info = h('div',{}), days = h('div',{}), switches = h('div',{});
  const simulated = new Set();
  const previewInputs = {getFlag:k=>simulated.has('flag:'+k),getSignal:k=>simulated.has('signal:'+k)};
  let lastKeys='';
  function drawSwitches(keys) {
    const next = [...keys].join(' ');
    if (next===lastKeys) return;
    lastKeys=next;
    switches.replaceChildren();
    if(!keys.size)return;
    switches.append(hint('Preview switches apply to Encounter Grass only.'));
    for (const key of keys) {
      const box = h('input',{type:'checkbox','aria-label':'Try '+key});
      box.checked=simulated.has(key);
      box.onchange=()=>{if(box.checked)simulated.add(key);else simulated.delete(key);render()};
      const label=h('label',{},box,h('span',{},key));
      label.style.cssText='display:flex;align-items:center;gap:6px;cursor:pointer;overflow-wrap:anywhere;margin:5px 0';
      box.style.cssText='width:17px;height:17px;flex:none';
      switches.append(label);
    }
  }
  const date = input('date',dateLabel(initial.day),null,{min:'1001-01-01',max:'9998-12-24'});
  const hour = input('range',Math.round(initial.hours*4)/4,null,{min:0,max:23.75,step:0.25});
  const test = input('text','',null,{placeholder:'winter fri 17-22'});
  let day = initial.day;
  const weather = select(['clear','rain','snow','wind','fog','storm'],settings.weather?.kind || 'clear',()=>render());
  for (const [input,name] of [[date,'Preview date'],[hour,'Preview hour'],[weather,'Preview weather'],[test,'Test condition']]) input.setAttribute('aria-label',name);
  days.style.cssText='display:grid;grid-template-columns:repeat(7,1fr);gap:2px;margin:6px 0';
  const pad = v=>String(v).padStart(2,'0');
  function render() {
    const calendar = calendarInfo(day,cfg,real?'auto':cfg.season), hours = +hour.value;
    const clock = {calendar,hours,phase:phaseOf(hours)};
    summary.textContent = title(calendar.weekday) + ' · ' + title(calendar.season) + ' · ' + pad(Math.floor(hours)) + ':' + pad(Math.round((hours%1)*60)) + ' · ' + title(clock.phase);
    info.replaceChildren();
    const match = expr => matchesSchedule(expr,clock,weather.value);
    if (test.value) info.append(hint(match(test.value)?'Matches this preview':'No match at this time'));
    for (const issue of scheduleIssues(test.value, level)) info.append(hint(issue));
    for (const p of stalls) {
      const open = !p.props.opening || match(p.props.opening);
      const items = String(p.props.stock || '').split(/[,;\n]+/).map(e=>e.trim().split('@')).filter(([id,expr])=>id && (!expr || match(expr))).slice(0,4);
      info.append(hint((p.props.title || 'Shop') + ' · ' + (open ? (items.length ? items.map(([id])=>id).join(', ') : 'Open') : 'Closed until ' + p.props.opening)));
    }
    for (const q of offers) info.append(hint((match(q.available) ? '● ' : '○ ') + 'Offer · ' + q.name));
    for (const rule of rules) info.append(hint((match(rule.when.value)?'● ':'○ ') + (rule.name || rule.when.value)));
    const battle = getKit('battle'), keys=new Set();
    if (battle?.previewEncounters) for (const zone of zones) {
      const result = battle.previewEncounters(zone.props || {}, clock, weather.value, previewInputs);
      for(const {kind,key} of result.inputs || [])keys.add(kind+':'+key);
      info.append(h('b',{},zone.props?.name || 'Encounter grass'),hint(result.closed?'Habitat closed':result.odds.join(' · ') || 'No encounters'));
      if (result.applied.length) info.append(hint('Active changes — '+result.applied.join(', ')));
      for (const warning of result.warnings) info.append(hint(warning));
    }
    drawSwitches(keys);
    for (const b of days.children) {
      b.style.background = +b.dataset.day === day ? '#ffe393' : '#e7f1ff';
    }
  }
  function week() {
    days.replaceChildren();
    for (let d=day; d<day+7; d++) {
      const c=calendarInfo(d,cfg), b=h('button',{title:c.date},title(c.weekday.slice(0,2)),h('br',{}),c.date.slice(-2));
      b.type='button'; b.dataset.day=d;
      b.style.cssText='padding:5px 0;border:0;border-radius:7px;font-size:11px;font-weight:800;cursor:pointer;color:#213752';
      b.onclick=()=>{day=d;render();};
      days.append(b);
    }
    render();
  }
  date.onchange=()=>{if(civilDay(date.value)!=null && date.checkValidity()){day=civilDay(date.value);week();}};
  hour.oninput=test.oninput=render;
  out.push(h('div',{class:'tb-row tb-row-col'},h('b',{},'Preview a week'),hint('Preview changes stay here. Story flags start off.'),date,days,summary,hour),row('Preview weather',weather),row('Test condition',test),switches,info,
    hint('Use conditions in Rules → Time or Encounter Grass. Try night, rain, first fri, 12-25, 12-20..01-06 or winter weekend 18-06. Separate alternatives with |.'));
  week();
  if(zones.length && !getKit('battle')) ensureKits(['battle']).then(render);
  return out;
}
registerLevelSettingsGroup({id:'calendar',title:'Calendar',order:5,build});
