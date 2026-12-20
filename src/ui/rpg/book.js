// W3-08 the RPG book: one tabbed pause screen (Character, Skills, Bag, Quests, Map, Party), keyboard-only and mouse alike.
// openBook(ctx, rpg, {tab, onClose}) -> { close(), refresh(dt), tab, el }
// Input: a uiStack modal through domNav (ui/hud/menunav.js): arrows / WASD move the focus geometrically, E / Enter / Space choose,
// Q / R switch tabs, Esc / Backspace close, F = the tab's verb (allocate / learn / use / track / travel), X = second verb
// (salvage / dismiss). The world waits while it is open. Every row is also clickable; the map pans by dragging and zooms on the wheel.
import { domNav, hintHTML, menuKbd } from '../hud/menunav.js';
import { ensureRpgCss } from './css.js';
import { icon } from './icons.js';
import { STAT_IDS, STATS, SLOTS, RARITY, gearBlock, statLine, AFFIX } from '../../kits/rpg/data/stats.js';
import { CONSUMABLE, CONSUMABLES, KEY_ITEMS, ITEM_GROUPS, itemInfo, franchiseBagItems } from '../../kits/rpg/data/items.js';
import { stepSentence } from '../../kits/rpg/data/quests.js';
import { SKILL_NODES, SKILL_HEROES, BRANCHES, CAPSTONE_LEVEL } from '../../kits/rpg/data/skills.js';
import { ROLES, bondRank } from '../../kits/rpg/data/companions.js';
import { getHero } from '../../systems/heroes.js';
import { PRACTICE, XP_SOURCES } from '../../kits/rpg/data/advancement.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const md = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
const TABS = [['char', 'Character', 'person'], ['skills', 'Skills', 'star'], ['bag', 'Bag', 'bag'], ['quests', 'Quests', 'scroll'], ['map', 'Map', 'map'], ['party', 'Party', 'people']];
const SLOT_ICON = { hand: 'sword', back: 'back', hat: 'hat', outfit: 'outfit', boots: 'boots', charm1: 'charm', charm2: 'charm', charm: 'charm' };
const pct = (v) => Math.round(v * 100) + '%';

export function openBook(ctx, rpg, o = {}) {
  ensureRpgCss();
  const previousFocus = document.activeElement;
  const tabs = TABS.filter(([id]) => id !== 'map' || rpg.cfg.map !== false);
  const S = rpg.state, R = rpg.R;
  const back = document.createElement('div'); back.className = 'rpg-book-back';
  back.innerHTML = `<div class="rpg-book" role="dialog" aria-modal="true" aria-label="Journal"><header><div class="tabs"></div><button class="x" title="Close" aria-label="Close journal">${icon('close', 18)}</button></header><div class="pane"></div><footer></footer></div>`;
  (document.getElementById('ui') || document.body).appendChild(back);
  const book = back.firstChild, tabsEl = book.querySelector('.tabs'), pane = book.querySelector('.pane'), foot = book.querySelector('footer');
  const st = { tab: tabs.some((t) => t[0] === o.tab) ? o.tab : 'char', slot: null, item: null, group: 'all', quest: S.tracked, qfilter: 'active', hero: rpg.heroId(), msg: '', msgT: 0, map: { zoom: 1, cx: null, cz: null }, sel: null };
  let ver = -1, open = true, nav = null, mapCanvas = null;
  const say = (m) => { st.msg = m; st.msgT = 2.5; renderFoot(); };
  const verbs = {}; // F / X verbs of the current tab
  function renderTabs() {
    tabsEl.innerHTML = tabs.map(([id, label, ic]) => {
      let n = 0; if (id === 'char') n = S.pts; if (id === 'skills') n = S.skillPts;
      return `<button data-tab="${id}" aria-pressed="${st.tab === id}" class="${st.tab === id ? 'on' : ''}">${icon(ic, 16)}${label}${n ? `<span class="n">${n}</span>` : ''}</button>`;
    }).join('');
  }
  function renderFoot() {
    const items = st.pad ? [['#D-pad','move'],['#A','choose'],['#LB / RB','tab'],['#B','close']] : [[['up', 'down', 'left', 'right'], 'move'], ['confirm', 'choose'], [['tabPrev', 'tabNext'], 'tab']];
    if (!st.pad) { if (verbs.f) items.push(['alt1', verbs.f]); if (verbs.x) items.push(['alt2', verbs.x]); items.push(['back', 'close']); }
    foot.innerHTML = hintHTML(items) + (st.msgT > 0 ? `<span style="margin-left:auto;color:#c0303a">${esc(st.msg)}</span>` : `<span style="margin-left:auto;overflow:hidden;white-space:nowrap;text-overflow:ellipsis">${esc(ctx.level?.name || rpg.levelKey)}</span>`);
  }
  function render() {
    ver = R.version; renderTabs(); verbs.f = verbs.x = null;
    const f = { char: renderChar, skills: renderSkills, bag: renderBag, quests: renderQuests, map: renderMap, party: renderParty }[st.tab];
    mapCanvas = null; pane.innerHTML = ''; f(); renderFoot();
    nav?.restoreFocus?.();
  }
  // ---------------------------------------------------------------- Character
  function renderChar() {
    const d = rpg.derived(); const hero = getHero(rpg.heroId());
    const need = rpg.xpNext;
    const left = `<div class="col" style="width:46%"><div class="card who"><div class="lvbig"><small>LEVEL</small><b>${S.lvl}</b></div><div class="grow"><h2>${esc(hero?.name || 'Hero')}</h2>
      <div style="font-size:12.5px;font-weight:800;color:#6a6a7a">${S.lvl >= rpg.cfg.cap ? 'Max level!' : `${S.xp} / ${need} XP to level ${S.lvl + 1}`}</div><div class="xpbar"><i style="width:${S.lvl >= rpg.cfg.cap ? 100 : Math.min(100,Math.round((S.xp / need) * 100))}%"></i></div>
      <div style="font-size:12.5px;font-weight:800;margin-top:4px">HP ${Math.ceil(rpg.hp)} / ${rpg.maxHp}${S.pts ? ` · <span style="color:#d0306a">${S.pts} stat point${S.pts > 1 ? 's' : ''} to spend</span>` : ''}</div></div></div>
      <div class="card"><h3>${icon('star', 14)}Stats</h3>${STAT_IDS.map((s) => { const {base,bought,cost,limit,reason} = rpg.attribute(s); const fin = rpg.stat(s); const bonus = fin - base - bought;
        return `<div class="stat">${icon(STATS[s].icon, 22)}<span class="nm" style="color:${STATS[s].color}">${esc(rpg.statLabel(s))}</span><span class="v">${fin}</span><span class="tip">${esc(STATS[s].tip)}<br><b>Base ${base} · +${bought}${limit == null ? '' : ' / '+limit} bought${cost===1?'':' · Cost '+cost}</b>${bonus ? ` <b style="color:${bonus > 0 ? '#2a8a4a' : '#c0303a'}">(${bonus > 0 ? '+' : ''}${bonus} bonus)</b>` : ''}</span><button data-alloc="${s}" aria-label="Raise ${esc(rpg.statLabel(s))} for ${cost} stat point${cost===1?'':'s'}" title="${esc(reason||('Raise '+rpg.statLabel(s)+' · Cost '+cost))}" ${reason ? 'disabled' : ''}>${icon('plus', 24)}</button></div>`; }).join('')}
      <div style="display:flex;justify-content:flex-end;margin-top:4px"><button class="b s" data-act="resetStats">Take back stat points</button></div></div></div>`;
    const eq = ctx.equipment;
    const slotRows = [['hand', 'Hand', eq?.active], ['back', 'Back', eq?.back], ...SLOTS.map((sl) => [sl.id, sl.label, S.equip[sl.id]])].map(([id, label, v]) => {
      let b = null; if (id === 'hand' || id === 'back') { if (v) { const uid = S.weaponGear[v]; b = gearBlock(uid ? S.gear.find((g) => g.uid === uid) : { base: 'gear:' + v, rarity: 'plain' }); } } else if (v) b = gearBlock(S.gear.find((g) => g.uid === v));
      return `<button class="slot ${st.slot === id ? 'sel' : ''}" data-slot="${id}">${icon(SLOT_ICON[id], 26)}<span><small>${label}</small><b style="color:${b ? RARITY[b.rarity]?.color === '#e8e8ee' ? '#2a2f45' : b.color : '#9a8a6a'}">${b ? esc(b.label) : 'Empty'}</b><em>${b ? esc(statLine(b.stats)) : id === 'hand' || id === 'back' ? 'Pick up or equip gear' : 'Equip from below'}</em></span></button>`;
    }).join('');
    let pick = '';
    if (st.slot) {
      const fits = S.gear.filter((g) => { const b = gearBlock(g); if (!b) return false; const sl = st.slot.startsWith('charm') ? 'charm' : st.slot; return b.slot === sl; });
      pick = `<div class="card"><h3>${icon(SLOT_ICON[st.slot], 14)}Equip: ${esc(st.slot.replace(/\d/, ''))}</h3><div class="list">${fits.length ? fits.map((g) => gearRow(g)).join('') : '<div class="empty" style="padding:10px">Nothing for this slot yet. Chests, elites and quests drop gear.</div>'}</div>${S.equip[st.slot] ? `<div style="margin-top:6px"><button class="b s" data-unequip="${st.slot}">Take it off</button></div>` : ''}</div>`;
    }
    const right = `<div class="col grow"><div class="card"><h3>${icon('shield', 14)}Equipment</h3><div class="slots">${slotRows}</div></div>${pick}
      <div class="card"><h3>${icon('target', 14)}Numbers</h3><div class="derived">
      <div>Max HP<b>${d.maxHp}</b></div><div>Defence<b>${d.defence}</b></div><div>Dodge<b>${pct(d.dodge)}</b></div>
      <div>Melee<b>x${d.melee.toFixed(2)}</b></div><div>Ranged<b>x${d.ranged.toFixed(2)}</b></div><div>Spells<b>x${d.spell.toFixed(2)}</b></div>
      <div>Stomps<b>x${d.move.toFixed(2)}</b></div><div>Crit<b>${pct(d.crit)}</b></div><div>Crit hit<b>x${d.critDmg.toFixed(2)}</b></div>
      <div>Luck<b>${d.luck}</b></div><div>Base XP<b>×${rpg.xpRate().toFixed(2)}</b></div><div>Regen<b>${d.regen ? d.regen + '/s' : '-'}</b></div></div><p class="xpRates">${S.lvl>=rpg.cfg.cap?'Level cap here':Object.values(XP_SOURCES).map((label,i)=>label+' ×'+rpg.xpRate(['defeat','quest','loot','rule'][i]).toFixed(2)).join(' · ')}</p></div></div>`;
    pane.innerHTML = left + right;
    verbs.f = S.pts ? 'spend point' : null;
  }
  function gearRow(g) {
    const b = gearBlock(g); const on = rpg.isEquipped(g.uid);
    return `<button class="item ${st.sel === g.uid ? 'sel' : ''}" data-gear="${g.uid}"><span class="rar" style="background:${b.color}"></span><span><b style="color:${b.color === '#e8e8ee' ? '#2a2f45' : b.color}">${esc(b.label)}</b><em>${esc(statLine(b.stats))}${b.affixes.length ? ' · ' + b.affixes.map((a) => esc(a.text)).join(' · ') : ''}</em></span><span class="c">${on ? 'Worn' : 'Lv ' + b.lvl}</span></button>`;
  }
  // ---------------------------------------------------------------- Skills
  function renderSkills() {
    const cur = rpg.heroId(); const hero = st.hero; const nodes = SKILL_NODES[hero] || SKILL_NODES.pip; const have = S.skills[hero] || [];
    const h = getHero(hero);
    const heroChips = SKILL_HEROES.map((id) => `<button data-hero="${id}" class="${id === hero ? 'on' : ''}" title="${esc(getHero(id)?.name || id)}">${esc((getHero(id)?.name || id).split(' ')[0])}${id === cur ? ' ★' : ''}</button>`).join('');
    const spent = have.reduce((s, id) => s + (nodes.find((n) => n.id === id)?.cost || 0), 0);
    const tree = BRANCHES.map(([b, label]) => `<div class="branch"><h5>${label}</h5>${nodes.filter((n) => n.branch === b).map((n) => {
      const got = have.includes(n.id); const why = hero === cur ? rpg.canLearn(n.id) : 'Play as this hero to learn';
      const cls = got ? 'have' : !why ? 'can' : 'locked';
      return `<button class="node ${cls} ${n.tier === 4 ? 'cap' : ''}" data-node="${n.id}" title="${esc(got ? 'Learned' : why || 'Learn it')}"><span class="cost">${got ? '✔' : n.cost + ' pt'}</span><b>${n.tier === 4 ? icon('star', 14) : ''}${esc(n.label)}</b><p>${esc(n.text)}${n.tier === 4 && !got ? ` <i>(level ${CAPSTONE_LEVEL})</i>` : ''}</p></button>`;
    }).join('')}</div>`).join('');
    pane.innerHTML = `<div class="col grow"><div class="card" style="display:flex;align-items:center;gap:10px;flex-wrap:wrap"><div><h3 style="margin:0">${icon('star', 14)}${esc(h?.name || hero)}'s tree</h3><div style="font-size:12px;font-weight:800;color:#6a6a7a">Root: ${esc(h ? (h.passive === 'none' ? 'Classic feel' : h.passive) : '')} · ${spent} / 24 points in this tree</div></div>
      <div style="margin-left:auto;font-weight:900;font-size:15px">${S.skillPts} skill point${S.skillPts === 1 ? '' : 's'}</div>${hero === cur && have.length ? '<button class="b s" data-act="respec">Respec</button>' : ''}</div>
      <div class="chips">${heroChips}</div><div class="tree">${tree}</div></div>`;
    verbs.f = 'learn';
  }
  // ---------------------------------------------------------------- Bag
  function renderBag() {
    const owned = [...CONSUMABLES, ...KEY_ITEMS, ...franchiseBagItems()].filter((i) => rpg.count(i.id) > 0 && (st.group === 'all' || i.group === st.group || (st.group === 'gear' && false)));
    const groups = [['all', 'All'], ...ITEM_GROUPS, ['key', 'Key items'], ['gear', 'Gear']];
    const chips = groups.map(([g, l]) => `<button data-group="${g}" class="${st.group === g ? 'on' : ''}">${l}</button>`).join('');
    let list;
    if (st.group === 'gear') list = S.gear.length ? S.gear.slice().reverse().map(gearRow).join('') : '<div class="empty">No gear yet. Open chests and beat elites.</div>';
    else list = owned.length ? owned.map((i) => `<button class="item ${st.item === i.id ? 'sel' : ''}" data-item="${i.id}">${icon(i.icon, 26)}<span><b>${esc(i.label)}</b><em>${esc(i.desc)}</em></span><span class="c">x${rpg.count(i.id)}</span></button>`).join('') : `<div class="empty">${st.group === 'all' ? 'Your bag is empty. Defeat foes, open chests and visit shops.' : 'Nothing of this kind.'}</div>`;
    let detail = '<div class="empty">Pick an item to see what it does.</div>';
    const info = st.item && itemInfo(st.item);
    if (st.group === 'gear' && st.sel) { const g = S.gear.find((x) => x.uid === st.sel); const b = g && gearBlock(g); if (b) detail = `<div class="detail"><h4><span class="rar" style="background:${b.color}"></span>${esc(b.label)}</h4><div><b>${RARITY[b.rarity].label}</b> ${esc(b.slot)} · level ${b.lvl}</div><p>${esc(statLine(b.stats))}</p>${b.affixes.map((a) => `<p>• <b>${esc(a.label)}</b>: ${esc(a.text)}</p>`).join('')}<div style="display:flex;gap:8px;margin-top:8px"><button class="b g" data-equip="${g.uid}">${rpg.isEquipped(g.uid) ? 'Equipped' : 'Equip'}</button><button class="b r" data-salvage="${g.uid}" ${rpg.isEquipped(g.uid) ? 'disabled' : ''}>Salvage for sparks</button></div></div>`; verbs.f = 'equip'; verbs.x = 'salvage'; }
    else if (info) { const use = !!CONSUMABLE[info.id]; detail = `<div class="detail"><h4>${icon(info.icon, 26)}${esc(info.label)}</h4><p>${esc(info.desc)}</p><p style="color:#6a6a7a">You have ${rpg.count(info.id)}.${info.value ? ` Worth ${info.value} sparks.` : ''}</p>${use ? `<button class="b g" data-use="${info.id}">Use</button>` : '<p><i>Kept for a quest.</i></p>'}</div>`; if (use) verbs.f = 'use'; }
    const buffs = R.buffs.length ? `<div class="card"><h3>${icon('brew', 14)}Active effects</h3>${R.buffs.map((b) => `<div style="font-size:12.5px;font-weight:800">${esc(b.label || b.id)} · ${Math.ceil(b.left)} s</div>`).join('')}</div>` : '';
    pane.innerHTML = `<div class="col grow"><div class="chips">${chips}</div><div class="list">${list}</div></div><div class="col" style="width:34%"><div class="card">${detail}</div>${buffs}</div>`;
  }
  // ---------------------------------------------------------------- Quests
  function renderQuests() {
    const ids = [...rpg.quests.keys()].filter((id) => { const s = rpg.questState(id); return st.qfilter === 'active' ? s === 'active' : st.qfilter === 'done' ? s === 'done' : s === 'none'; });
    if (st.quest && !ids.includes(st.quest)) st.quest = ids[0] || null; if (!st.quest) st.quest = ids[0] || null;
    const chips = [['active', 'Active'], ['done', 'Done'], ['open', 'Not started']].map(([k, l]) => `<button data-qf="${k}" class="${st.qfilter === k ? 'on' : ''}">${l} (${[...rpg.quests.keys()].filter((id) => { const s = rpg.questState(id); return k === 'active' ? s === 'active' : k === 'done' ? s === 'done' : s === 'none'; }).length})</button>`).join('');
    const list = ids.length ? ids.map((id) => { const q = rpg.quests.get(id); return `<button class="item ${st.quest === id ? 'sel' : ''}" data-quest="${esc(id)}">${icon(S.tracked === id ? 'flag' : 'scroll', 22)}<span><b>${esc(q.name)}</b><em>${esc(q.giver ? 'From ' + q.giver : q.summary.slice(0, 60))}</em></span></button>`; }).join('') : `<div class="empty">${st.qfilter === 'active' ? 'No quests yet. Look for townsfolk with a gold !' : 'Nothing here yet.'}</div>`;
    let detail = '<div class="empty">Pick a quest.</div>';
    const def = st.quest && rpg.quests.get(st.quest);
    if (def) {
      const qs = S.quests[st.quest]; const state = rpg.questState(st.quest);
      const steps = def.steps.map((s, i) => { const cur = qs && state === 'active' && i === qs.i;
        const done = !cur && (Array.isArray(qs?.completed) ? qs.completed.includes(s.id) : state === 'done' || (qs && i < qs.i)); if (!done && !cur && state !== 'none') return ''; const prog = cur && (+s.n > 1) ? ` (${qs.n}/${s.n})` : cur && s.type === 'survive' ? ` (${Math.floor(qs.t || 0)}/${s.time}s)` : '';
        return `<div class="qstep ${done ? (qs?.answers?.[s.id] ? 'answered' : 'done') : cur ? 'cur' : ''}">${icon(done ? 'check' : cur ? 'arrow' : 'lock', 18)}<span>${done && qs?.answers?.[s.id] ? esc([qs.answers[s.id],...(qs.effects?.[s.id] || [])].join(' · ')) : s.type === 'choice' ? esc(s.prompt || 'What will you do?') : md(stepSentence(s))}${prog}${s.hint && cur ? `<br><i style="font-weight:600;color:#6a6a7a">${esc(s.hint)}</i>` : ''}</span></div>`; }).join('');
      const branched = def.steps.some(s => s.goto || s.type === 'choice');
      const more = !branched && state === 'active' ? def.steps.length - qs.i - 1 : 0;
      const choice = rpg.curStep(st.quest)?.type === 'choice';
      const pending = choice && rpg.availableReplies(st.quest).length > 0;
      const r = def.rewards; const rw = [r.xp && (state==='done'?(qs?.paidXp!=null?qs.paidXp+' XP':r.xp+' base XP'):rpg.questXp(r.xp)+' XP at current rates'), r.sparks && `${r.sparks} Sparks`, ...(r.items || []).map((i) => `${itemInfo(i.id)?.label || i.id}${i.n > 1 ? ' x' + i.n : ''}`), r.table && 'a treasure roll', r.gear && 'a piece of gear', r.skill && `${r.skill} skill point`, r.stat && `${r.stat} stat points`].filter(Boolean);
      detail = `<div class="detail"><h4>${icon('scroll', 22)}${esc(def.name)}</h4>${def.giver ? `<div style="font-weight:800;color:#6a6a7a">From ${esc(def.giver)}</div>` : ''}<p>${esc(def.summary)}</p>${steps}${more > 0 ? `<div class="qstep" style="color:#8a7a5a">${icon('lock', 18)}${more} more step${more > 1 ? 's' : ''}…</div>` : ''}
        ${rw.length ? `<p><b>Reward:</b> ${esc(rw.join(', '))}</p>` : ''}${state === 'active' ? `<button class="b" data-track="${esc(st.quest)}">${S.tracked === st.quest ? '✔ Tracked' : 'Track this quest'}</button>` : ''}${state === 'none' ? '<p style="color:#6a6a7a"><i>Find who offers it.</i></p>' : ''}</div>`;
      if (pending) detail += '<button class="b" style="margin-top:12px" data-answer="' + esc(st.quest) + '">Answer now</button>';
      else if (choice) detail += '<p>No replies available here yet. Check your quest hint and return when the requirements are met.</p>';
      if (state === 'active') verbs.f = pending ? 'answer' : 'track';
    }
    pane.innerHTML = `<div class="col" style="width:38%"><div class="chips">${chips}</div><div class="list">${list}</div></div><div class="col grow"><div class="card">${detail}</div></div>`;
  }
  // ---------------------------------------------------------------- Map
  function renderMap() {
    const signs = rpg.pins().filter((p) => p.kind === 'signpost');
    pane.innerHTML = `<div class="mapwrap"><canvas></canvas></div><div class="col" style="width:220px"><div class="card legend"><h3>${icon('map', 14)}Legend · ${Math.round(rpg.mapPct() * 100)}% explored</h3>
      <span>${icon('arrow', 16)}You</span><span><i style="width:12px;height:12px;border-radius:50%;background:#7dff9a;display:inline-block"></i>Quest target</span><span><i style="width:12px;height:12px;border-radius:50%;background:#ffd23f;display:inline-block"></i>Quest giver (!)</span>
      <span>${icon('chest', 16)}Chest</span><span>${icon('signpost', 16)}Signpost</span><span>${icon('pin', 16)}Marker</span><span><i style="width:12px;height:12px;border-radius:50%;background:#ff9ad8;display:inline-block"></i>Companion</span></div>
      <div class="card"><h3>${icon('signpost', 14)}Fast travel</h3>${signs.length ? signs.map((s, i) => `<button class="item" data-travel="${i}">${icon('signpost', 20)}<b>${esc(s.label || 'Signpost')}</b></button>`).join('') : '<div style="font-size:12px;color:#6a6a7a;font-weight:700">Touch a signpost to travel back to it from here.</div>'}</div>
      <div style="display:flex;gap:6px"><button class="b s" data-zoom="1">Zoom in</button><button class="b s" data-zoom="-1">Zoom out</button></div><button class="b s" data-act="centre">Centre on me</button></div>`;
    mapCanvas = pane.querySelector('canvas'); drawMap();
    const wrap = pane.querySelector('.mapwrap');
    let drag = null;
    wrap.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, cx: st.map.cx, cz: st.map.cz }; wrap.setPointerCapture?.(e.pointerId); });
    wrap.addEventListener('pointermove', (e) => { if (!drag) return; const s = mapScale(); st.map.cx = drag.cx - (e.clientX - drag.x) / s; st.map.cz = drag.cz - (e.clientY - drag.y) / s; drawMap(); });
    wrap.addEventListener('pointerup', () => { drag = null; });
    wrap.addEventListener('wheel', (e) => { e.preventDefault(); e.stopPropagation(); st.map.zoom = Math.max(0.5, Math.min(4, st.map.zoom * (e.deltaY < 0 ? 1.2 : 1 / 1.2))); drawMap(); }, { passive: false });
  }
  function mapScale() { const M = rpg.map; const c = mapCanvas; if (!c) return 1; const w = c.clientWidth || 600, h = c.clientHeight || 400; return Math.min(w / (M.x1 - M.x0), h / (M.z1 - M.z0)) * st.map.zoom; }
  function drawMap() {
    const c = mapCanvas; if (!c) return; const w = c.clientWidth || 600, h = c.clientHeight || 400; const dpr = Math.min(2, devicePixelRatio || 1);
    if (c.width !== Math.round(w * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
    const g = c.getContext('2d'); if (!g) return; g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const M = rpg.map; const p = ctx.player;
    if (st.map.cx == null) { const fit = st.map.zoom <= 1.01 || !p; st.map.cx = fit ? (M.x0 + M.x1) / 2 : p.pos.x; st.map.cz = fit ? (M.z0 + M.z1) / 2 : p.pos.z; }
    const s = mapScale(); const X = (x) => w / 2 + (x - st.map.cx) * s, Z = (z) => h / 2 + (z - st.map.cz) * s;
    g.fillStyle = '#16304a'; g.fillRect(0, 0, w, h);
    // ground footprints from the level parts, tinted by height and kind
    const reg = ctx.registry;
    for (const part of ctx.level?.parts || []) {
      const def = reg?.getDef?.(part.type); if (!def || !Array.isArray(part.pos)) continue;
      const cat = def.category; if (!['land', 'water', 'obstacles', 'contraptions'].includes(cat) && !/house|wall|tower|gate|fence/.test(part.type)) continue;
      const sz = def.size || [2, 1, 2]; const sc = Array.isArray(part.scale) ? part.scale : [1, 1, 1];
      const sx = sz[0] * (+sc[0] || 1), sz2 = sz[2] * (+sc[2] || 1), yaw = ((+part.yaw || 0) * Math.PI) / 180;
      const top = part.pos[1] + sz[1] * (+sc[1] || 1);
      const lum = Math.max(0, Math.min(1, (top + 4) / 24));
      g.fillStyle = cat === 'water' || /water|pool|lake/.test(part.type) ? '#3d8ee8' : cat === 'obstacles' ? '#c8504a' : /wall|tower|gate|castle|battle/.test(part.type) ? `rgb(${120 + lum * 60},${110 + lum * 60},${120 + lum * 60})` : `rgb(${80 + lum * 90},${140 + lum * 80},${70 + lum * 50})`;
      g.save(); g.translate(X(part.pos[0]), Z(part.pos[2])); g.rotate(-yaw); g.fillRect((-sx / 2) * s, (-sz2 / 2) * s, sx * s, sz2 * s); g.restore();
    }
    // fog
    if (rpg.cfg.fog) { const f = rpg.fog(); g.fillStyle = '#0c1626'; for (let cz = 0; cz < M.nz; cz++) for (let cx = 0; cx < M.nx; cx++) if (!f[cz * M.nx + cx]) g.fillRect(X(M.x0 + cx * M.cell) - 0.5, Z(M.z0 + cz * M.cell) - 0.5, M.cell * s + 1, M.cell * s + 1); }
    // pins
    const col = { quest: '#7dff9a', ready: '#7dff9a', giver: '#ffd23f', busy: '#ffffff', chest: '#ffb02e', signpost: '#e8c27a', signpost_off: '#8a7a5a', marker: '#ff5a5a', companion: '#ff9ad8' };
    g.font = '800 11px system-ui,sans-serif'; g.textAlign = 'center';
    const PRI = { quest: 0, ready: 1, giver: 2, signpost: 3, marker: 4, signpost_off: 5, companion: 6, chest: 7, busy: 8 };
    const pinList = rpg.pins().filter((pin) => pin.kind === 'quest' || pin.kind === 'companion' || pin.kind.startsWith('signpost') && rpg.isRevealed(pin.pos) || rpg.isRevealed(pin.pos)).sort((a, b) => (PRI[b.kind] ?? 9) - (PRI[a.kind] ?? 9));
    const labels = [];
    for (const pin of pinList) {
      const x = X(pin.pos.x), y = Z(pin.pos.z); if (x < -20 || y < -20 || x > w + 20 || y > h + 20) continue;
      g.fillStyle = col[pin.kind] || '#fff'; g.strokeStyle = '#000a'; g.lineWidth = 2;
      g.beginPath(); if (pin.kind === 'chest') g.rect(x - 5, y - 4, 10, 8); else if (pin.kind.startsWith('signpost')) { g.moveTo(x, y - 7); g.lineTo(x + 6, y); g.lineTo(x, y + 7); g.lineTo(x - 6, y); g.closePath(); } else g.arc(x, y, pin.kind === 'quest' ? 7 : 5, 0, 7);
      g.fill(); g.stroke();
      if (pin.kind === 'quest') { g.strokeStyle = '#7dff9a'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 11 + Math.sin(performance.now() / 200) * 2, 0, 7); g.stroke(); }
      if (pin.label && pin.kind !== 'busy') labels.push({ t: pin.label, x, y: y - 10, pri: PRI[pin.kind] ?? 9 });
    }
    // labels: most important first, skipped where they would overlap one already drawn
    const used = [];
    for (const L of labels.sort((a, b) => a.pri - b.pri)) {
      const tw = g.measureText(L.t).width + 6, r = { x0: L.x - tw / 2, x1: L.x + tw / 2, y0: L.y - 11, y1: L.y + 3 };
      if (used.some((u) => r.x0 < u.x1 && r.x1 > u.x0 && r.y0 < u.y1 && r.y1 > u.y0)) continue; used.push(r);
      g.fillStyle = '#fff'; g.strokeStyle = '#000c'; g.lineWidth = 3; g.strokeText(L.t, L.x, L.y); g.fillText(L.t, L.x, L.y);
    }
    if (p) { g.save(); g.translate(X(p.pos.x), Z(p.pos.z)); g.rotate(-(p.yaw || 0) + Math.PI); g.fillStyle = '#ffd23f'; g.strokeStyle = '#5a3a00'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, -9); g.lineTo(7, 7); g.lineTo(0, 3); g.lineTo(-7, 7); g.closePath(); g.fill(); g.stroke(); g.restore(); }
  }
  // ---------------------------------------------------------------- Party
  function trainingPanel(c,i) {
    const t=rpg.practice(c);
    const progress=(Math.floor(c.xp||0))+(t.next?' / '+t.next:'')+' XP · '+Math.round(t.share*100)+'% share';
    if(!t.active)return '<p class="xpRates">'+progress+'</p>';
    const options=Object.entries(PRACTICE).map(([id,row])=>
      '<button data-practice="'+id+'" data-member="'+i+'" aria-pressed="'+String(id===t.style)+'" aria-label="'+esc(c.rec.name+' · '+row.name+' · '+row.help)+'">'+
      '<b>'+row.name+'</b> '+row.help+'</button>').join('');
    return '<section class="practice"><b>Training '+t.rank+' · '+PRACTICE[t.style].name+'</b><p class="xpRates">'+progress+'</p>'+
      (t.select?options:PRACTICE[t.style].help)+'</section>';
  }
  function skillText(c) {
    const s=rpg.practice(c).skill, dmg=rpg.compDamage(c,true)*10;
    const what={
      bruiser:'Deals about '+Math.round(dmg*2.2)+' damage within 3.5 m.',
      ranger:'Hits all foes within 12 m for about '+Math.round(dmg*1.4)+' damage.',
      tinker:'Deals about '+Math.round(dmg*3.5)+' damage within 4 m.',
      bard:'+30% damage and +5 defence for '+12*s+' s.',
      scout:'Reveals '+50*s+' m of the map and pins every chest.',
      mender:'Restores '+Math.round(40*s)+'% of your max HP.'
    };
    const cooldown=ROLES[c.role].skill.cd*rpg.derived().cooldown*rpg.practice(c).wait;
    return what[c.role]+' Cooldown '+cooldown.toFixed(1)+' s.';
  }
  function renderParty() {
    const cs = R.companions;
    const cards = cs.map((c, i) => { const role = ROLES[c.role]; const rank = bondRank(c.bond || 0);
      return `<div class="card pal"><div class="av" style="background:${['#ffd6d6', '#d6ecff', '#d8f8de', '#fff0c4', '#efe0ff', '#ffe0f0'][i % 6]}">${icon(c.role === 'bruiser' ? 'shield' : c.role === 'ranger' ? 'target' : c.role === 'mender' ? 'potion' : c.role === 'tinker' ? 'bomb' : c.role === 'scout' ? 'map' : 'star', 34)}</div>
        <div class="grow"><h4 style="margin:0;font-size:17px">${esc(c.rec.name)}</h4><div style="font-weight:800;color:#6a6a7a">${esc(role.label)} · bond <span class="hearts">${'♥'.repeat(rank)}${'♡'.repeat(5 - rank)}</span></div>
        <p style="margin:4px 0;font-size:12.5px">${esc(role.text)}</p><p style="margin:0;font-size:12.5px"><b>${esc(role.skill.label)}</b>: ${esc(skillText(c))} ${c.cd > 0 ? `<i>(ready in ${Math.ceil(c.cd)} s)</i>` : '<b style="color:#2a8a4a">Ready</b>'}</p>
        <p style="margin:4px 0 0;font-size:12px;color:#6a6a7a">Hits for about ${Math.round(rpg.compDamage(c) * 10)} · ${esc(c.arch.blurb)}</p>${trainingPanel(c,i)}
        <div style="margin-top:6px"><button class="b r" data-dismiss="${i}">Part ways</button></div></div></div>`; }).join('');
    pane.innerHTML = `<div class="col grow"><div class="card"><h3>${icon('people', 14)}Party · ${cs.length} / 2</h3><div style="font-size:12.5px;font-weight:700;color:#6a6a7a">Companions fight by role and catch up when you move ahead. A Pep Whistle readies their skills. Each training rank after the first adds 4% to regular hits and cuts 2% from the skill cooldown.</div></div>
      ${cs.length ? `<div class="party">${cards}</div>` : '<div class="empty">No companions yet. Look for a Companion Recruit (a townsfolk with a banner) and ask them to join.</div>'}</div>`;
    verbs.x = cs.length ? 'part ways' : null;
  }
  // ---------------------------------------------------------------- input
  function act(t) {
    if (!t) return;
    const d = t.dataset;
    if (d.tab) { st.tab = d.tab; st.sel = null; render(); nav?.focus(tabsEl.querySelector('button.on')); return; }
    if (d.alloc) { if (!rpg.allocate(d.alloc)) say(rpg.attribute(d.alloc)?.reason || 'No stat points to spend'); render(); return; }
    if (d.act === 'resetStats') { const n = rpg.resetStats(); say(n ? `Took back ${n} point${n > 1 ? 's' : ''}` : 'No points spent yet'); render(); return; }
    if (d.act === 'respec') { const n = rpg.respec(); say(`Refunded ${n} skill point${n === 1 ? '' : 's'}`); render(); return; }
    if (d.act === 'centre') { st.map.cx = null; st.map.zoom = 1.6; drawMap(); return; }
    if (d.zoom) { st.map.zoom = Math.max(0.5, Math.min(4, st.map.zoom * (+d.zoom > 0 ? 1.3 : 1 / 1.3))); drawMap(); return; }
    if (d.slot) { st.slot = st.slot === d.slot ? null : d.slot; if (d.slot === 'hand' || d.slot === 'back') st.slot = st.slot && d.slot; render(); return; }
    if (d.unequip) { rpg.unequip(d.unequip); render(); return; }
    if (d.gear) { if (st.tab === 'char') { const why = rpg.equip(d.gear); if (why) say(why); } else st.sel = d.gear; render(); return; }
    if (d.equip) { const why = rpg.equip(d.equip); if (why) say(why); render(); return; }
    if (d.salvage) { const v = rpg.salvage(d.salvage); if (v) { say(`Salvaged for ${v} sparks`); st.sel = null; } render(); return; }
    if (d.group) { st.group = d.group; st.item = null; st.sel = null; render(); return; }
    if (d.item) { st.item = d.item; render(); return; }
    if (d.use) { const why = rpg.useItem(d.use); if (why) say(why); else say('Used ' + (itemInfo(d.use)?.label || '')); render(); return; }
    if (d.hero) { st.hero = d.hero; render(); return; }
    if (d.node) { if (st.hero !== rpg.heroId()) { say('Play as this hero to learn their skills'); return; } const why = rpg.learn(d.node); if (why && why !== 'Learned') say(why); render(); return; }
    if (d.qf) { st.qfilter = d.qf; st.quest = null; render(); return; }
    if (d.quest) { st.quest = d.quest; render(); return; }
    if (d.answer) { if (rpg.resumeChoice(d.answer)) close(); return; }
    if (d.track) { rpg.track(d.track); render(); return; }
    if (d.travel != null) { const s = rpg.pins().filter((p) => p.kind === 'signpost')[+d.travel]; if (s && rpg.travelTo(s.ref)) close(); return; }
    if (d.practice) { if(rpg.choosePractice(R.companions[+d.member],d.practice)) render(); return; }
    if (d.dismiss != null) { rpg.dismiss(+d.dismiss); render(); return; }
    if (t.classList.contains('x')) close();
  }
  back.addEventListener('click', (e) => { const t = e.target.closest('button'); if (t && back.contains(t)) act(t); else if (e.target === back) close(); });
  function verb(which) {
    if (which === 'f' && st.tab === 'quests' && verbs.f === 'answer') {
      const answer = pane.querySelector('[data-answer]');
      if (answer) act(answer);
      return;
    }
    const c = nav?.current; if (!c) return;
    if (which === 'f') { if (c.dataset.answer || c.dataset.alloc || c.dataset.node || c.dataset.use || c.dataset.track || c.dataset.travel != null || c.dataset.equip || c.dataset.gear) act(c); else if (st.tab === 'bag' && st.item) act({ dataset: { use: st.item }, classList: { contains: () => false } }); else if (st.tab === 'quests' && st.quest) act({ dataset: { track: st.quest }, classList: { contains: () => false } }); }
    if (which === 'x') { if (c.dataset.dismiss != null) act(c); else if (st.tab === 'bag' && st.sel) act({ dataset: { salvage: st.sel }, classList: { contains: () => false } }); }
  }
  const onKey = (e) => {
    if (!open) return;
    if (e.type === 'keydown' && !e.repeat) { if (['KeyF', 'Slash'].includes(e.code)) { verb('f'); e.preventDefault(); e.stopImmediatePropagation(); return; } if (['KeyX', 'Quote'].includes(e.code)) { verb('x'); e.preventDefault(); e.stopImmediatePropagation(); return; } }
    if (nav?.onKey(e, e.type === 'keydown')) e.preventDefault();
    e.stopPropagation(); e.stopImmediatePropagation?.();
  };
  addEventListener('keydown', onKey, true); addEventListener('keyup', onKey, true);
  function tabStep(dir) { const i = tabs.findIndex((t) => t[0] === st.tab); st.tab = tabs[(i + dir + tabs.length) % tabs.length][0]; st.sel = null; render(); nav?.focus(tabsEl.querySelector('button.on')); try { ctx.audio?.play('ui', { pitch: 1.2 }); } catch (er) {} }
  function close() {
    if (!open) return; open = false;
    removeEventListener('keydown', onKey, true); removeEventListener('keyup', onKey, true);
    try { nav?.stop(); } catch (e) {} back.remove();
    if (previousFocus?.isConnected) previousFocus.focus?.({preventScroll:true});
    try { o.onClose?.(); } catch (e) {}
  }
  render();
  nav = domNav(back, { id: 'rpg-book', focusButtons:true, pad:true, onPadChange:v=>{st.pad=v;renderFoot()}, pause: true, selector: 'button', onBack: () => close(), onTab: tabStep, start: () => tabsEl.querySelector('button.on') });
  try { ctx.audio?.play('switch', { pitch: 1.3, volume: 0.6 }); } catch (e) {}
  let mapT = 0;
  return {
    el: back, get tab() { return st.tab; }, close, act, setTab(t) { if (tabs.some(([id])=>id===t)) { st.tab = t; render(); } }, render,
    refresh(dt) {
      if (!open) return;
      if (st.msgT > 0) { st.msgT -= dt; if (st.msgT <= 0) renderFoot(); }
      if (st.tab === 'map') { mapT += dt; if (mapT > 0.05) { mapT = 0; drawMap(); } }
      else if (R.version !== ver && !pane.matches(':hover')) render();
    },
  };
}
