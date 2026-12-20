// W3-05 overworld pet screens: party (summary, stats, moves, reorder), storage boxes (8 x 24: deposit, withdraw, swap, release) and
// the starter picker. DOM modals under #ui through the shared domNav (keyboard only or keyboard + mouse; tabs = Q / R; Esc closes).
// Each returns a Promise that resolves when the screen closes (the starter picker resolves with the chosen species or null).
// Headless (no DOM): every screen resolves at once (the starter picker with the first option).
import { domNav, hintHTML, menuGlyph, menuCodes } from '../hud/menunav.js';
import { typeLook, hex, statusLook, statChange, STAT_NAMES } from '../../kits/battle/world/look.js';
import { typeChip, statusChip, hpClass } from './battleHud.js';
import { portraitURL } from '../hud/dialogue.js';
import { PARTY_MAX, BOXES, BOX_SIZE, movePet } from '../../kits/battle/world/store.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const hasDom = () => typeof document !== 'undefined' && !!document.getElementById?.('ui') && !document.__qaStub;
const CSS = `
.bts { position: absolute; inset: 0; background: rgba(18,22,44,.55); display: flex; align-items: center; justify-content: center; pointer-events: auto; font-family: var(--font); color: #2a3252; z-index: 30; }
.bts-card { width: min(1120px, 94vw); height: min(640px, 90vh); border-radius: 22px; background: #fbfcff; box-shadow: 0 10px 0 rgba(20,24,48,.25); display: flex; flex-direction: column; padding: 16px 18px; gap: 10px; }
.bts-top { display: flex; align-items: center; gap: 10px; } .bts-top h2 { margin: 0; font: 900 24px var(--font); flex: 1; } .bts-top .sub { font: 800 13px var(--font); color: #8f97b8; }
.bts-body { flex: 1; min-height: 0; display: flex; gap: 14px; }
.bts-col { display: flex; flex-direction: column; gap: 7px; min-height: 0; } .bts-col.party { width: 300px; flex: none; } .bts-col.main { flex: 1; min-width: 0; }
.bts-b { border: 0; border-radius: 13px; padding: 8px 10px; background: #eef1fa; font: 800 15px var(--font); color: #2a3252; cursor: pointer; text-align: left; box-shadow: 0 3px 0 rgba(20,24,48,.12); display: flex; align-items: center; gap: 8px; outline: none; }
.bts-b:hover, .bts-b.tb-navfocus { box-shadow: 0 0 0 3px #4d8dff, 0 3px 0 rgba(20,24,48,.12); } .bts-b.sel { background: #dbe8ff; } .bts-b[disabled] { opacity: .45; cursor: default; }
.bts-b .dot { width: 30px; height: 30px; border-radius: 50%; flex: none; box-shadow: inset 0 -3px 0 rgba(0,0,0,.2); position: relative; }
.bts-b .dot.sh::after { content: '\\2728'; position: absolute; right: -6px; top: -6px; font-size: 12px; }
.bts-b .c { flex: 1; min-width: 0; } .bts-b .c > div { display: flex; justify-content: space-between; gap: 6px; } .bts-b small { font: 700 11.5px var(--font); color: #5b6488; }
.bts-hp { height: 6px; border-radius: 4px; background: #e3e8f5; overflow: hidden; margin-top: 3px; } .bts-hp u { display: block; height: 100%; background: #34c768; } .bts-hp.mid u { background: #ffc61a; } .bts-hp.low u { background: #ff4d4d; }
.bts-tabs { display: flex; gap: 6px; flex-wrap: wrap; } .bts-tabs .bts-b { padding: 6px 10px; font-size: 13px; } .bts-tabs .bts-b.on { background: #2a3252; color: #fff; }
.bts-grid { display: grid; grid-template-columns: repeat(6, 1fr); gap: 6px; overflow-y: auto; }
.bts-grid .bts-b { flex-direction: column; align-items: center; justify-content: center; text-align: center; height: 76px; padding: 4px; font-size: 12px; gap: 3px; }
.bts-grid .bts-b.empty { background: #f4f6fb; box-shadow: inset 0 0 0 2px #e3e8f5; color: #b8bfd6; }
.bts-detail { border-radius: 16px; background: #fff; box-shadow: inset 0 0 0 2px #e9edf7; padding: 12px 14px; overflow-y: auto; font: 700 13px/1.45 var(--font); color: #5b6488; }
.bts-detail h3 { margin: 0 0 4px; font: 900 20px var(--font); color: #2a3252; display: flex; justify-content: space-between; align-items: baseline; }
.bts-detail .chips { display: flex; gap: 4px; flex-wrap: wrap; margin-bottom: 6px; }
.bts-stats { display: grid; grid-template-columns: 70px 1fr 34px; gap: 2px 8px; align-items: center; margin: 6px 0; } .bts-stats i { height: 8px; border-radius: 4px; background: #e3e8f5; overflow: hidden; display: block; } .bts-stats i b { display: block; height: 100%; background: #4d8dff; }
.bts-moves { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; margin-top: 6px; } .bts-moves div { border-left: 6px solid var(--tc); background: #f4f6fb; border-radius: 9px; padding: 5px 8px; } .bts-moves b { color: #2a3252; display: block; }
.bts-actions { display: flex; gap: 8px; flex-wrap: wrap; } .bts-actions .bts-b { font-size: 14px; }
.bts-foot { font: 700 12px var(--font); color: #8f97b8; display: flex; justify-content: space-between; }
.bts-starters { display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; flex: 1; }
.bts-starters .bts-b { flex-direction: column; align-items: stretch; justify-content: flex-start; padding: 16px; gap: 8px; font-size: 22px; }
.bts-starters .stats { display: grid; grid-template-columns: 1fr 1fr; gap: 4px 12px; margin-top: 4px; }
.bts-starters .st { display: grid; grid-template-columns: 52px 1fr 26px; align-items: center; gap: 6px; font-size: 12px; font-weight: 700; color: #5a6380; }
.bts-starters .st i { height: 8px; border-radius: 4px; background: #dfe4ef; overflow: hidden; display: block; }
.bts-starters .st i b { display: block; height: 100%; border-radius: 4px; }
.bts-starters .st em { font-style: normal; text-align: right; }
.bts-starters .mvs { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 4px; }
.bts-starters .mv { font-size: 12px; font-weight: 700; padding: 3px 8px; border: 2px solid; border-radius: 999px; color: #2a3150; background: #fff; }
.bts-starters .cta { min-height: 18px; margin-top: auto; }
.bts-starters .orb { height: 170px; border-radius: 16px; display: flex; align-items: center; justify-content: center; font-size: 64px; color: #fff; text-shadow: 0 3px 0 rgba(0,0,0,.2); }
.bts-starters p { margin: 0; font: 700 13px/1.4 var(--font); color: #5b6488; }
.bts-b{overflow-wrap:anywhere;min-width:0}
.bts-b:focus{outline:2px solid #103a86;outline-offset:2px}
.bts .bts-top .sub,.bts-foot{color:#495981}
.bts .bts-b:disabled{opacity:1;color:#616a81;background:#e5e9f1}
.bts .bts-body{overflow:hidden;padding:4px;min-width:0}
.bts-col.party {width:min(260px,32vw);overflow:auto;padding:4px}
.bts-col.party .bts-b{flex:none}
.bts-col.main{padding:4px;overflow:auto}
.bts .bts-detail{min-height:106px;overflow-wrap:anywhere}
.bts .bts-grid{min-height:94px;grid-template-columns:repeat(6,minmax(0,1fr))}
.bts .bts-grid .bts-b{height:auto;min-height:48px;gap:2px}
.bts .bts-grid{padding:4px;scroll-padding:4px;align-content:start}
.bts .bts-col.storage{display:grid;grid-template-columns:minmax(0,1fr);grid-template-rows:auto minmax(94px,3fr) minmax(108px,2fr) auto}
.bts .bts-col.party{scroll-padding:4px}
.bts .bts-b .dot{display:inline-flex;align-items:center;justify-content:center;color:#152745;font-size:17px;box-shadow:inset 0 -3px 0 var(--tc)}
.bts .bts-grid .dot{font-size:13px}
.bts .bts-grid .box-level{display:flex;align-items:center;gap:6px}
.bts .bts-b .c>div>small{white-space:nowrap}
.bts .bts-b.on small{color:white}
.bts .bts-foot{align-items:center;gap:6px;flex-wrap:wrap}
.bts .bts-foot.paged{min-height:31px}
.bts .bts-reader{display:flex;align-items:center;gap:7px;color:#334567;font-size:12px}
.bts .bts-reader[hidden]{display:none}
.bts .bts-reader .bts-b{padding:6px 8px;font-size:13px;line-height:1.1}
.bts .bts-reader .bts-b b{font-weight:800}
.bts .bts-reader .bts-b[aria-disabled="true"]{color:#637392;background:#e3e9f3}
.bts .bts-top .sub,.bts-detail h3 span,.bts .bts-lesson h3{overflow-wrap:anywhere}
.bts .bts-detail h3{gap:6px;flex-wrap:wrap}
.bts-starters{min-height:0;grid-template-columns:repeat(3,minmax(0,1fr));overflow:auto;padding:4px}
.bts-starters .bts-b{min-width:0}
.bts-starters .orb{height:clamp(64px,18vh,144px);position:relative;isolation:isolate}
.bts-starters .orb:before{content:'';position:absolute;inset:0;border-radius:inherit;z-index:-1;background:radial-gradient(ellipse at 50% 49%,#fff9,transparent 68%)}
.bts-pet{display:block;object-fit:contain;filter:drop-shadow(0 4px 2px #17244930);height:100%;max-width:100%;margin:auto;pointer-events:none}
.bts-detail .bts-pet{float:right;width:92px;height:92px;border-radius:22px;margin:0 0 8px 10px;background:#f2f6fc}
.bts-starters .bts-b:focus-visible,.bts .bts-b:focus-visible{outline:3px solid #164da7;outline-offset:-2px}
.bts-starters .st span{overflow:visible}
.bts-starters .bts-b:hover .bts-pet,.bts-starters .bts-b.sel .bts-pet{transform:translateY(-2px);filter:drop-shadow(0 6px 3px #17244940)}
.bts .bts-b.release{background:#fde7e7;color:#8b1838}
.bts .bts-b.release:disabled{opacity:.66}
.bts .bts-actions{align-items:center}
.bts .bts-top .sub{color:#465675}
.bts .bts-detail .bts-stats{clear:both}
.bts .raising{border-top:1px solid #d8e2f1;margin-top:10px;padding-top:6px;color:#334567}
.bts .raising .bts-stats{grid-template-columns:minmax(125px,1.5fr) minmax(30px,1fr) 58px}
.bts .raising .bts-stats b{background:#317d72}
.bts .raising small{font-size:12px}
.bts .walk svg{height:15px;width:15px;vertical-align:middle;margin-right:4px;fill:currentColor}
.bts .bts-grid .dot{width:19px;height:19px}
.bts .bts-grid .empty{font-size:12px;color:#596582}
.bts-starters .stats{grid-template-columns:repeat(2,minmax(0,1fr))}
.bts-starters .st{grid-template-columns:43px minmax(0,1fr) 22px;gap:3px}.bts-starters .st span{white-space:nowrap}
.bts-lesson{display:flex;flex-direction:column;gap:10px;min-height:0;flex:1;font-size:14px}
.bts-lesson h3,.bts-lesson p{margin:0}
.bts-lesson .rows{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(260px,100%),1fr));gap:10px;align-content:start;min-height:0;overflow:auto;padding:5px}
.bts-lesson .bts-b{align-items:start;flex-direction:column;gap:3px}
.bts-lesson small{font-size:13px;line-height:1.4;color:#465378}
.bts-lesson .back{background:#254aa5;color:white;align-self:flex-start;margin-top:auto}
.bts .walk{display:block;color:#166445;font-weight:900;font-size:12px}
@media(max-width:900px),(max-height:680px) {
  .bts .bts-card{height:94vh;padding:10px;gap:6px}
  .bts-starters{gap:9px}
  .bts-starters .bts-b{padding:9px;gap:6px;font-size:17px}
  .bts-starters .orb{height:58px;font-size:36px}
  .bts-starters .stats{gap:4px 8px}
  .bts-starters .st{font-size:11px}
  .bts .bts-top{align-items:baseline}
  .bts .bts-top h2{font-size:18px}
  .bts .bts-top .sub{font-size:12px;max-width:60%}
  .bts .bts-detail h3{font-size:17px;flex-wrap:wrap}
  .bts .bts-actions{gap:6px}
  .bts .bts-actions .bts-b,.bts .bts-tabs .bts-b{padding:6px;font-size:12px}
  .bts .bts-col .bts-b{padding:6px;gap:5px}
  .bts .bts-b .dot{width:20px;height:20px}
  .bts .bts-body{gap:6px}
  .bts .bts-col.party .bts-b{font-size:13px}
}
@media(max-width:760px){.bts-starters .stats{grid-template-columns:minmax(0,1fr)}.bts .bts-grid{grid-template-columns:repeat(4,minmax(0,1fr))}.bts .bts-col.party{width:31vw}}
`;
let cssDone = false;
function shell(title, sub) {
  if (!cssDone) { cssDone = true; const s = document.createElement('style'); s.textContent = CSS; document.head.append(s); }
  const back = document.createElement('div'); back.className = 'bts';
  back.setAttribute('role','dialog');back.setAttribute('aria-label',title);back.setAttribute('aria-modal','true');
  back.innerHTML = `<div class="bts-card"><div class="bts-top"><h2>${esc(title)}</h2><span class="sub">${esc(sub || '')}</span></div><div class="bts-body"></div><div class="bts-foot"></div></div>`;
  document.getElementById('ui').append(back);
  return { back, body: back.querySelector('.bts-body'), foot: back.querySelector('.bts-foot'), sub: back.querySelector('.sub') };
}
// The shared menu consumes page bindings. Route them to the summary's
// own scrollport, and expose equivalent buttons for pointers and pads.
// Keep the keyboard focus on the chosen pet while reading it.
function detailPages(root,foot) {
  const det=root.querySelector('.bts-detail');
  if(!det || !foot || root.getAttribute('role')==='alertdialog')return null;
  det.setAttribute('role','region');det.setAttribute('aria-label','Pet details');
  const group=document.createElement('div');group.className='bts-reader';
  group.setAttribute('role','group');group.setAttribute('aria-label','Scroll pet details');
  const step=dir=>{
    det.scrollTop+=dir*Math.max(40,det.clientHeight-30);update();
  };
  const button=(direction,text,code,where)=>{
    const label='Scroll pet details '+where;
    const b=btn('',text+' <b>'+esc(menuGlyph(code))+'</b>',()=>step(direction),{title:label+' · '+menuGlyph(code)});
    b.setAttribute('aria-label',label);
    return b;
  };
  const prev=button(-1,'↑','pagePrev','up'),next=button(1,'↓','pageNext','down');
  group.append('Details',prev,next);foot.append(group);foot.classList.add('paged');
  function update(){
    const max=det.scrollHeight-det.clientHeight;
    group.hidden=max<2;
    prev.setAttribute('aria-disabled',String(det.scrollTop<=1));
    next.setAttribute('aria-disabled',String(det.scrollTop>=max-1));
  }
  const resize=new ResizeObserver(update),content=new MutationObserver(update);
  resize.observe(det);content.observe(det,{childList:true});
  det.addEventListener('scroll',update);update();
  return {
    press(code){
      const direction=menuCodes('pageNext').includes(code)?1:menuCodes('pagePrev').includes(code)?-1:0;
      if(direction)step(direction);
      return !!direction;
    },
    stop(){resize.disconnect();content.disconnect();det.removeEventListener('scroll',update);foot.classList.remove('paged');group.remove()}
  };
}
function runNav(root, o) {
  let nav = null;
  const foot=root.querySelector('.bts-foot'), hints=foot?.querySelector('.tb-hintbar'), keys=hints?.innerHTML;
  const pages=detailPages(root,foot);
  const onKey = (e) => {
    if (!nav) return;
    if(e.type==='keydown' && !e.repeat && pages?.press(e.code)){e.preventDefault();e.stopImmediatePropagation();return}
    if (e.type === 'keydown' && /^Digit[1-6]$/.test(e.code) && !e.repeat && o.digit) { if (o.digit(+e.code.slice(5))) { e.preventDefault(); e.stopImmediatePropagation(); return; } }
    if (nav.onKey(e, e.type === 'keydown')) { e.preventDefault(); e.stopImmediatePropagation(); }
  };
  nav = domNav(root, {id:o.id,selector:'button.bts-b:not([disabled])',onBack:o.onBack,onTab:o.onTab,start:o.start,
    immediate:true,pad:true,focusButtons:true,pause:true,
    onPadChange:pad=>{if(hints)hints.innerHTML=pad?'D-pad to move · A to choose · B to go back'+(o.onTab?' · LB / RB to change box':''):keys}
  });
  // A rebuild resets nested scrollports. Restore visibility as well as
  // focus when moving the sixth party member or the last slot in a box.
  if(o.start?.tagName==='BUTTON')nav.focus(o.start);
  addEventListener('keydown', onKey, true); addEventListener('keyup', onKey, true);
  return { get nav() { return nav; }, stop() { pages?.stop(); removeEventListener('keydown', onKey, true); removeEventListener('keyup', onKey, true); try { nav?.stop(); } catch (e) {} nav = null; } };
}
const btn = (cls, html, on, o = {}) => { const b = document.createElement('button'); b.className = 'bts-b ' + cls; b.innerHTML = html; if (o.disabled) b.disabled = true; if (o.title) b.title = o.title; b.addEventListener('click', (e) => { e.preventDefault(); if (!b.disabled) on?.(); }); return b; };

// ------------------------------------------------------------------ shared pet bits
function silhouette(B,sp,shimmer=false,fallback=''){
  if(!B.buildPet || !sp?.id)return fallback;
  // Use the same cached portrait renderer as dialogue. A failed context
  // falls back to the type glyph, and no play mesh is ever reparented.
  const url=portraitURL({id:'pet:'+sp.id+(shimmer?':shimmer':''),buildMesh:()=>B.buildPet(sp,{shimmer})},null,{whole:true});
  return url?'<img class="bts-pet" src="'+url+'" alt="" draggable="false">':fallback;
}
function info(B, rec) {
  const E = B.engine; const sp = B.speciesFor(rec.species) || { name: rec.species, types: ['paper'] };
  let max = rec.hp; try { max = E.maxHp(rec); } catch (e) {}
  return { sp, name: rec.nickname || sp.name, types: (sp.types || []).map((t) => String(t).toLowerCase()), hp: rec.hp ?? max, max: max || 1, lvl: rec.lvl || 1 };
}
function petBtnHtml(B, rec, small = false) {
  const I = info(B, rec); const f = Math.max(0, I.hp / I.max);
  const t=typeLook(I.types[0]);
  const dot=`<span aria-hidden="true" class="dot${rec.shimmer?' sh':''}" title="${esc(t.label)}" style="background:${hex(t.light)};--tc:${hex(t.c)}">${esc(t.glyph)}</span>`;
  if(small)return `<span class="box-level">${dot}<small>Lv ${I.lvl}</small></span><span>${esc(I.name)}</span>`;
  return `${dot}<span class="c"><div><span>${esc(I.name)}</span><small>Lv ${I.lvl}</small></div><div class="bts-hp ${hpClass(f)}"><u style="width:${(f * 100).toFixed(0)}%"></u></div><small>${I.hp <= 0 ? 'Fainted' : `${Math.ceil(I.hp)}/${I.max} HP`}${rec.status ? ' \u00b7 ' + esc(statusLook(rec.status).label) : ''}</small></span>`;
}
function naturalPath(B,rec,paths) {
  if(!paths?.some(p=>p.branch) || paths.length<2)return '';
  const E=B.engine,{fiery,gentle}=E.branchTotals(rec);
  const branch=rec.branch || E.leaning(rec), choice=paths.find(p=>p.branch===branch);
  const name=choice?B.speciesFor(choice.to)?.name:'';
  const tip=fiery===gentle?'Tied · ':'';
  return 'Fiery '+Number(fiery.toFixed(2))+' · Gentle '+Number(gentle.toFixed(2))+(name?' · '+tip+'Favours '+name:'');
}
function raisingInfo(B,rec,data) {
  const up=rec.upbringing||{};
  if(!data?.rules.raising && !Object.values(up).some(n=>n>0))return '';
  const rows=[['hp','treats','treats'],['mgt','fight','wins'],['grd','guard','hits survived'],
    ['flr','spicy','spicy'],['wil','sweet','sweet'],['zip','roam','metres']];
  const stats=B.engine.upbringingBonus(up);
  const bars=rows.map(([stat,key,label])=>{
    const amount=stats[stat], width=amount*100/12;
    return '<span>'+esc(STAT_NAMES[stat])+' · '+Math.floor(+up[key]||0)+' '+label+'</span>'+
      '<i><b style="width:'+width+'%"></b></i><span>+'+Number(amount.toFixed(2))+'%</span>';
  }).join('');
  return '<section class="raising"><b>Upbringing</b><div class="bts-stats">'+bars+'</div>'+
    '<small>Before training and rounding. Up to 12% each and 24% in total.</small></section>';
}
function detailHtml(B, rec) {
  if (!rec) return '<p>Pick a pet to see its summary.</p>';
  const E = B.engine; const I = info(B, rec);
  let st = null; try { st = E.calcStats(rec); } catch (e) { st = null; }
  const data=B.training?.details(rec);
  const need=data?data.next:E.xpNeed(I.lvl);
  const lesson=data?.upcoming;
  const growth=(data?.paths||[]).map(p=>esc(B.speciesFor(p.to)?.name || p.to)+(p.ready?' · ready':' · level '+p.lv)).join(' / ');
  const ab = (() => { try { return E.getAbility?.(rec.ability); } catch (e) { return null; } })();
  const held = E.getItem?.(rec.item);
  const top = st ? Math.max(20, ...Object.values(st).map((v) => +v || 0)) * 1.15 : 1;
  const stats = st ? Object.entries(st).map(([k, v]) => `<span>${esc(STAT_NAMES[k] || k)}</span><i><b style="width:${Math.min(100, Math.round((v / top) * 100))}%"></b></i><span>${v}</span>`).join('') : '';
  const moves = (rec.moves || []).map((m) => { const mv = E.getMove?.(m.id || m) || { name: m.id, type: 'paper' }; return `<div style="--tc:${hex(typeLook(mv.type).c)}"><b>${esc(mv.name)}</b>${esc(typeLook(mv.type).label)} \u00b7 ${mv.power ? 'Pow ' + mv.power : 'Support'} \u00b7 PP ${m.pp ?? mv.pp}/${mv.pp}</div>`; }).join('');
  const path=naturalPath(B,rec,data?.paths);
  return `${silhouette(B,I.sp,rec.shimmer)}<h3><span>${esc(I.name)}${rec.shimmer ? ' \u2728' : ''}</span><small>Lv ${I.lvl}${I.sp.name!==I.name?' · '+esc(I.sp.name):''}</small></h3>
    <div class="chips">${I.types.map(typeChip).join('')}${statusChip(rec.status)}</div>
    ${B.activePalFor?.(rec)?'<div><b>Active Pal</b> · This pet already travels with you. Hide follower keeps your Pal active. Visit the Pal Den to let it rest.</div>':''}
    <div>${need?(rec.xp>=need?'Stored XP · next award checks level':'XP '+Math.floor(rec.xp||0)+' / '+need+' to next level'):'At the level cap here'}${ab ? ` \u00b7 Ability <b>${esc(ab.name)}</b>: ${esc(ab.desc || '')}` : ''}</div>
    ${held?'<div>Holding <b>'+esc(held.name)+'</b>'+(data?.rules?.noItems?' · Inactive here':'')+' · '+esc(held.desc)+'</div>':''}
    ${rec.training?'<div>Training · '+esc(E.STYLES[rec.training]?.name||'All-round')+'</div>':''}
    ${growth?'<div>Evolution · '+growth+'</div>':''}
    ${path?'<div>'+esc(path)+'</div>':''}
    ${lesson?'<div>Next lesson · '+esc(E.MOVES[lesson.id]?.name)+' · level '+lesson.lv+'</div>':''}
    <div class="bts-stats">${stats}</div><div class="bts-moves">${moves}</div>
    ${I.sp.entry ? `<p><i>${esc(I.sp.entry)}</i></p>` : ''}${raisingInfo(B,rec,data)}`;
}

// ------------------------------------------------------------------ party
export function openPartyScreen(B) {
  return new Promise((resolve) => {
    if (!hasDom()) return resolve();
    const S = B.store; let sel = 0;
    const ui = shell('Your party', `${S.party.length} / ${PARTY_MAX} pets \u00b7 badges ${S.badges.length} \u00b7 almanac ${Object.keys(S.almanac.owned).length} befriended, ${Object.keys(S.almanac.seen).length} seen`);
    let nav = null;
    const close = () => { nav?.stop(); ui.back.remove(); B.panel=null; B.save(); resolve(); };
    B.panel=close;
    const render = (focusSel = true) => {
      ui.body.innerHTML = '';
      const left = document.createElement('div'); left.className = 'bts-col party';
      const right = document.createElement('div'); right.className = 'bts-col main';
      const det = document.createElement('div'); det.className = 'bts-detail'; det.style.flex = '1';
      const acts = document.createElement('div'); acts.className = 'bts-actions';
      let first = null;
      S.party.forEach((r,i)=>{
        const b=btn(i===sel?'sel':'',petBtnHtml(B,r),()=>{sel=i;render()});
        b.dataset.i=i;b.setAttribute('aria-current',String(i===sel));
        if(B.walker?.()===r)b.querySelector('.c')?.insertAdjacentHTML('beforeend','<span class="walk"><svg aria-hidden="true" viewBox="0 0 20 20"><ellipse cx="4" cy="7" rx="2" ry="3"/><ellipse cx="9" cy="4" rx="2" ry="3"/><ellipse cx="15" cy="6" rx="2" ry="3"/><path d="M4 16c-1-3 4-7 6-7s7 3 7 6c0 5-5 2-7 2s-6 3-6-1"/></svg>Walking with you</span>');
        else if(S.walkUid && S.walkUid===r.uid)b.querySelector('.c')?.insertAdjacentHTML('beforeend','<span class="walk">Pinned · resting</span>');
        left.append(b);if(i===sel)first=b;
      });
      if (!S.party.length) left.innerHTML = '<p>No pets yet.</p>';
      det.innerHTML = detailHtml(B, S.party[sel]);
      const r = S.party[sel];
      if (r) {
        acts.append(btn('', '\u25b2 Move up', () => { if (sel > 0) { [S.party[sel - 1], S.party[sel]] = [S.party[sel], S.party[sel - 1]]; sel--; render(); } }, { disabled: sel === 0 }));
        acts.append(btn('', '\u25bc Move down', () => { if (sel < S.party.length - 1) { [S.party[sel + 1], S.party[sel]] = [S.party[sel], S.party[sel + 1]]; sel++; render(); } }, { disabled: sel >= S.party.length - 1 }));
        acts.append(btn('', 'Lead the party', () => { const [x] = S.party.splice(sel, 1); S.party.unshift(x); sel = 0; render(); }, { disabled: sel === 0 }));
        if(B.walkWith && r.uid)acts.append(btn('',S.walkUid===r.uid?'Follow the lead':'Walk with me',()=>{
          B.walkWith(S.walkUid===r.uid?null:r);render();
        },{disabled:r.hp===0 && S.walkUid!==r.uid,title:'Walking together leaves the order for battle unchanged'}));
        if(B.showWalker)acts.append(btn('',S.hideWalker?'Show follower':'Hide follower',()=>{B.showWalker(!!S.hideWalker);render()}));
        const options=B.training?.details(r);
        if(options && (options.rules.training || options.rules.recall || options.rules.raising || options.manual)) {
          acts.append(btn('','Training &amp; evolution',()=>{
            nav?.stop();nav=openTraining(B,ui,r,()=>render());
          }));
        }
      }
      acts.append(btn('', 'Close', close));
      right.append(det, acts); ui.body.append(left, right);
      ui.foot.innerHTML = hintHTML([['confirm', 'Choose'], ['#1-6', 'Quick pick'], ['back', 'Close']]);
      nav?.stop(); nav = runNav(ui.back, { id: 'battle-party', onBack: close, start: focusSel ? first : null, digit: (n) => { if (n <= S.party.length) { sel = n - 1; render(); return true; } return false; } });
    };
    render();
  });
}

// A player can consider the exact trade before committing. Looking at a move,
// stat comparison or potential form never mutates a record or builds a pet.
function openTraining(B,ui,rec,finish) {
  const E=B.engine;
  const pet=()=>rec.nickname || B.speciesFor(rec.species)?.name || 'Your pet';
  let nav=null;
  const back=()=>{nav?.stop();nav=null;finish()};
  const name=id=>E.MOVES[id]?.name || id;
  const change=patch=>statChange(E.calcStats(rec),E.calcStats({...rec,...patch}));
  function display(title,hint,rows,returnTo=back) {
    nav?.stop();
    const wrap=document.createElement('section');wrap.className='bts-lesson';
    wrap.innerHTML='<h3>'+esc(pet())+' · '+esc(title)+'</h3><p>'+esc(hint)+'</p><div class="rows"></div>';
    const group=wrap.querySelector('.rows');
    for (const row of rows) {
      const [text,help,action,disabled]=row;
      group.append(btn('',esc(text)+'<small>'+esc(help)+'</small>',action,{disabled}));
    }
    wrap.append(btn('back','Back',returnTo));
    ui.body.replaceChildren(wrap);
    ui.foot.innerHTML=hintHTML([['confirm','Choose'],['back','Back']]);
    nav=runNav(ui.back,{id:'pet-growth',onBack:returnTo,start:wrap.querySelector('button:not([disabled])')});
  }
  const menu=(note='')=>{
    const {rules,paths,manual,lessons}=B.training.details(rec);
    const rows=[];
    if (rules.training) rows.push(['Training style',E.STYLES[rec.training]?.name || 'All-round',styles]);
    if (rules.recall) rows.push(['Review moves',lessons.length?lessons.length+' available':'No earlier lessons to revisit',review,!lessons.length]);
    if (rules.raising) rows.push(['Share a treat',naturalPath(B,rec,paths)||'Raise Heart, Flair or Will',snacks]);
    if (manual && paths.length) rows.push(['Evolution',paths.map(p=>B.speciesFor(p.to).name+' · Lv '+p.lv).join(' / '),forms,!paths.some(p=>p.ready)]);
    display('Training & evolution',note || (rows.length?'These choices travel with this pet.':'No new lessons or forms here.'),rows);
  };
  const snacks=()=>{
    const {paths}=B.training.details(rec);
    const rows=['treat','spicy_treat','sweet_treat'].map(id=>{
      const stock=B.store.tools[id]||0, tool=E.BEFRIEND_TOOLS[id];
      const title=tool.name+' × '+stock;
      const next=B.snackPreview(rec,id);
      if(!next)return [title,stock?'Already at the limit':'None left',null,true];
      const key=tool.upbringing,extra=key==='spicy'?'Flair':key==='sweet'?'Will':'';
      const now=E.upbringingBonus(rec.upbringing),after=E.upbringingBonus(next.upbringing);
      const progress=Object.keys(after).filter(k=>Math.abs(now[k]-after[k])>.001)
        .map(k=>STAT_NAMES[k]+' +'+Number(after[k].toFixed(2))+'%').join(' · ');
      const path=naturalPath(B,next,paths);
      const note=[progress||extra,change(next),path].filter(Boolean).join(' · ');
      return [title,note,()=>display('Share a '+tool.name+'?',note,[
        ['Keep it','Save it for a wild pet',snacks],
        ['Share it','Spend one treat · '+(stock-1)+' left',()=>{
          if(B.shareTreat(rec,id))menu(tool.name+' shared. '+note);
          else snacks();
        }]
      ],snacks)];
    });
    display('Share a treat','Treats also befriend wild pets. Check the new bonuses before spending one. The total stays within 24%.',rows,()=>menu());
  };
  const styles=()=>{
    const rows=Object.entries(E.STYLES).map(([id,s])=>[
      s.name+((rec.training||'balanced')===id?' · Current':''),s.help+' '+change({training:id}),
      ()=>{if(B.chooseStyle(rec,id))menu(s.name+' selected. The party order stays the same.')},
      (rec.training||'balanced')===id
    ]);
    display('Training style','Check how your stats will change. You can switch back whenever training is available.',rows,()=>menu());
  };
  const review=()=>{
    const list=B.training.details(rec).lessons;
    const rows=list.map(({id,lv})=>{
      const mv=E.MOVES[id];
      return [mv.name+' · Lv '+lv,typeLook(mv.type).label+' · '+(mv.power?'Power '+mv.power:'Support')+' · PP '+(rec.moveUses?.[id]??mv.pp)+'/'+mv.pp+' · '+(E.describeMove(id)||''),()=>swap(id)];
    });
    display('Review moves','Pick a lesson to see which move it would replace. Swapping does not refill PP.',rows,()=>menu());
  };
  const swap=id=>{
    const learn=index=>{
      if(B.recall(rec,id,index))menu(pet()+' learned '+name(id)+'.');
    };
    const rows=[];
    if (rec.moves.length<4) rows.push(['Use empty slot','Keep all current moves.',()=>learn(rec.moves.length)]);
    else for(const [i,row] of rec.moves.entries()) {
      const old=row.id || row, mv=E.MOVES[old];
      const gone=!E.learnset(rec.species,B.training.learnsets).some(m=>m.id===old && m.lv<=rec.lvl);
      rows.push(['Replace '+name(old),gone?'Cannot relearn this move here.':(mv?E.describeMove(old):'Unknown move'),
        ()=>display('Replace '+name(old)+'?',gone?'This pet cannot review the old move here.':'Remaining PP will be remembered.',[
          ['Keep '+name(old),'Return to the current move list',()=>swap(id)],
          ['Learn '+name(id),'Replace '+name(old),()=>learn(i)]
        ],()=>swap(id))]);
    }
    display('Learn '+name(id),'Decide which slot to use.',rows,review);
  };
  const forms=()=>{
    const rows=B.training.details(rec).paths.map(({to,ready,lv})=>{
      const sp=B.speciesFor(to);
      const view=sp.types.map(x=>typeLook(x).label).join(' / ')+' · '+sp.archetype+' · '+change({species:to});
      return [sp.name+' · Lv '+lv,view,()=>display('Evolve into '+sp.name+'?',view,[
        ['Wait for now','You can return to this choice later.',forms],
        ['Evolve','Permanent. Keep current moves and learn the new form’s future lessons.',()=>{
          if(B.chooseForm(rec,to))menu('Now a '+sp.name+'.');
        }]
      ],forms),!ready];
    });
    display('Available forms','Evolution keeps the moves you know. Check how the stats will change.',rows,()=>menu());
  };
  menu();
  return {stop(){nav?.stop()}};
}

// ------------------------------------------------------------------ storage boxes
export function openStorageScreen(B) {
  return new Promise((resolve) => {
    if (!hasDom()) return resolve();
    const S=B.store;
    const ui=shell('Pet storage','');
    let box=0, pick=null, nav=null, confirm=false;
    const close=()=>{nav?.stop();ui.back.remove();B.panel=null;B.save();resolve()};
    B.panel=close;
    const row=which=>which.from==='party'?S.party:S.boxes[which.box];
    const record=which=>which&&row(which)?.[which.i];
    const same=(a,b)=>a && b && a.from===b.from && a.i===b.i && a.box===b.box;
    const name=rec=>rec.nickname || B.speciesFor(rec.species)?.name || rec.species;
    const cancel=()=>{
      if(confirm){confirm=false;render(pick);return}
      if(pick){
        const prev=pick;
        if(prev.from==='box')box=prev.box;
        pick=null;render(prev);return;
      }
      close();
    };
    function changeBox(index){
      if(confirm)return;
      box=index;render({from:'tab',i:index});
    }
    function act(to){
      if(confirm)return;
      if(!pick){pick=to;render(to);return}
      if(same(pick,to)){pick=null;render(to);return}
      const moved=movePet(S,pick,to);
      if(moved.error){ui.sub.textContent=moved.error;return}
      pick=null;B.save();render({...to,i:moved.index});
      if(moved.unpinned)ui.sub.textContent='Your walking pet is in storage. The first fit party member takes over.';
    }
    function render(focus){
      nav?.stop();nav=null;
      ui.body.replaceChildren();
      const left=document.createElement('div');left.className='bts-col party';
      const right=document.createElement('div');right.className='bts-col main storage';
      const tabs=document.createElement('div');tabs.className='bts-tabs';
      const grid=document.createElement('div');grid.className='bts-grid';
      const det=document.createElement('div');det.className='bts-detail';
      const acts=document.createElement('div');acts.className='bts-actions';
      const held=record(pick);
      ui.sub.setAttribute('aria-live','polite');
      ui.back.setAttribute('role',confirm?'alertdialog':'dialog');
      ui.back.setAttribute('aria-label',confirm&&held?'Release '+name(held)+'?':'Pet storage');
      ui.sub.textContent=held?'Moving '+name(held)+' from '+(pick.from==='party'?'Party':S.boxNames[pick.box])+' · Pick a destination':'Pick a pet, then a destination. You can change boxes during a move.';
      let start=null;
      let showing=null;
      const preview=rec=>{
        if(!rec || rec===showing || confirm && rec!==held)return;
        showing=rec;
        det.innerHTML=detailHtml(B,rec);
        det.scrollTop=0;
      };
      function slot(where,parent){
        const rec=record(where),small=where.from==='box';
        const selected=same(pick,where);
        const label=(small?S.boxNames[box]:'Party')+' · '+(where.i+1)+' · '+(rec?name(rec)+' level '+rec.lvl:'Empty');
        const entry=btn((selected?'sel ':'')+(rec?'':'empty'),rec?petBtnHtml(B,rec,small):'<small>'+(small?'＋':'Empty slot')+'</small>',()=>act(where),{disabled:confirm||(!rec&&!pick)});
        entry.setAttribute('aria-label',label);
        entry.setAttribute('aria-pressed',String(!!selected));
        entry.dataset.slot=where.i;entry.dataset.group=where.from;
        const look=()=>preview(rec||held);
        entry.addEventListener('mouseenter',look);entry.addEventListener('focus',look);
        parent.append(entry);
        if(same(focus,where) && !entry.disabled)start=entry;
      }
      const head=document.createElement('strong');head.textContent='Party '+S.party.length+' / '+PARTY_MAX;left.append(head);
      for(let i=0;i<PARTY_MAX;i++)slot({from:'party',i},left);
      for(let k=0;k<BOXES;k++){
        const t=btn(k===box?'on':'',esc(S.boxNames[k])+' <small>'+S.boxes[k].length+'</small>',()=>changeBox(k));
        t.setAttribute('aria-pressed',String(k===box));t.disabled=confirm;
        tabs.append(t);
        if(focus?.from==='tab'&&focus.i===k)start=t;
      }
      for(let i=0;i<BOX_SIZE;i++)slot({from:'box',i,box},grid);
      preview(held||S.party[0]);
      if(held && confirm){
        ui.sub.textContent='Release '+name(held)+'? This removes this pet permanently.';
        start=btn('','Keep '+esc(name(held)),cancel);
        acts.append(start,btn('release','Release '+esc(name(held)),()=>{
          // A stale confirmation may never release a different record.
          if(record(pick)!==held || pick.from==='party' && S.party.length<=1)return;
          row(pick).splice(pick.i,1);pick=null;confirm=false;B.save();render();
        }));
      }else{
        if(held){
          const last=pick.from==='party'&&S.party.length<=1;
          acts.append(btn('','Cancel move',cancel),btn('release',last?'Keep one pet in Party':'Release…',()=>{confirm=true;render(pick)},{disabled:last}));
        }
        acts.append(btn('','Close',close));
      }
      right.append(tabs,grid,det,acts);ui.body.append(left,right);
      ui.foot.innerHTML=hintHTML([['confirm',confirm?'Choose':'Pick / place'],!confirm&&[['tabPrev','tabNext'],'Box'],['back',pick?'Cancel':'Close']]);
      nav=runNav(ui.back,{id:'battle-storage',onBack:cancel,onTab:confirm?null:d=>changeBox((box+d+BOXES)%BOXES),
        start:start||left.querySelector('button:not([disabled])')||acts.querySelector('button:not([disabled])')});
    }
    render();
  });
}

// ------------------------------------------------------------------ starter picker
export function openStarterPicker(B, sps, level = 5, o = {}) {
  return new Promise((resolve) => {
    if (!hasDom()) return resolve(sps[0] || null);
    const E = B.engine;
    const ui = shell(o.title || 'Choose your first pet', 'Choose a pet twice to confirm. Take a look at its starting moves.');
    let nav = null, chosen = null; const cards = [];
    const done = (v) => { nav?.stop(); ui.back.remove(); B.panel=null; resolve(v); };
    B.panel=()=>done(null);
    const STATS = ['hp', 'mgt', 'grd', 'flr', 'wil', 'zip'];
    const starters=sps.map(sp=>{
      const lvl=B.training?.level(sp.id,level)??level;
      const held=E.getItem(B.training?.heldItem?.(sp.id));
      return {lvl,held,stats:E.calcStats({species:sp.id,lvl})};
    });
    const maxima=Object.fromEntries(STATS.map(k=>[k,Math.max(1,...starters.map(s=>s.stats[k]))]));
    const pick = (i) => {
      const sp = sps[i]; if (!sp) return false;
      if (chosen === sp) { done(sp); return true; }
      chosen = sp;
      cards.forEach((c, j) => { c.b.classList.toggle('sel', j === i); c.cta.innerHTML = j === i ? `<b>Press ${esc(menuGlyph('confirm'))} again to choose ${esc(sp.name)}!</b>` : ''; });
      return true;
    };
    const wrap = document.createElement('div'); wrap.className = 'bts-starters';
    sps.forEach((sp, i) => {
      const ty = (sp.types || []).map((t) => String(t).toLowerCase()); const L = typeLook(ty[0]);
      const {lvl:actual,stats:base}=starters[i];
      const bars = STATS.map((k) => `<div class="st"><span>${esc(STAT_NAMES[k] || k)}</span><i><b style="width:${Math.min(100, Math.round(((base[k] || 0) / maxima[k]) * 100))}%;background:${hex(L.c)}"></b></i><em>${base[k] ?? '?'}</em></div>`).join('');
      let moves = []; try { moves = (o.offers?.get(sp.id) || B.starterMoves?.(sp.id, level) || []).map((id) => E.MOVES?.[id]).filter(Boolean); } catch (e) {}
      const mv = moves.map((m) => `<span class="mv" style="border-color:${hex(typeLook(m.type).c)}">${esc(typeLook(m.type).glyph)} ${esc(m.name)}</span>`).join('');
      const b = btn('', `<span class="orb" style="background:linear-gradient(160deg, ${hex(L.c)}, ${hex(L.dark)})">${silhouette(B,sp,false,esc(L.glyph))}</span><span>${esc(sp.name)}</span><span class="chips">${ty.map(typeChip).join(' ')}</span><p><b>${esc(sp.archetype)}.</b> ${esc(sp.entry || L.label + ' type')}</p><div class="stats">${bars}</div><div class="mvs">${mv}</div><p class="cta"></p>`, () => pick(i));
      b.querySelector('.orb+span').append(' · Lv '+actual);
      const item=starters[i].held;
      if(item){
        // Keep the description in its card so selecting another starter
        // cannot move the other targets under a player's pointer.
        const gift=document.createElement('p');
        gift.textContent='Holds '+item.name+' · '+(B.training.profile().noItems?'Inactive here. ':'')+item.desc;
        b.querySelector('.mvs').after(gift);
      }
      wrap.append(b); cards.push({ b, cta: b.querySelector('.cta') });
    });
    ui.body.append(wrap);
    ui.foot.innerHTML = hintHTML([[['left', 'right'], 'Look'], ['confirm', 'Choose'], ['#1-3', 'Quick pick'], ['back', 'Not yet']]);
    nav = runNav(ui.back, { id: 'battle-starter', onBack: () => done(null), start: cards[0].b, digit: (n) => pick(n - 1) });
  });
}
