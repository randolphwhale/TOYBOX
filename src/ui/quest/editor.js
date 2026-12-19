// w4_quest editor panel (floating 'quest' panel, registered lazily by src/parts/kit_quest.js): four tabs
//   Wizard    pick what opens a gate (an ability, key item, boss, rule flag or shards), the gate kind that speaks that language
//             (Cracked Floor for Anvil Drop, Rush Panel for Comet Dash, Phase Veil, Mini Tunnel, Undertow, Hidden Ledge, hook anchors,
//             updrafts, or a door / barrier / portcullis / seal), a style; place the gate + its pickup at the view centre, or retarget
//             the selected gates. Also: add a Map Room / side-view room / save room / warp ring / map lectern here.
//   Doctor    the Reachability doctor (src/kits/quest/doctor.js): errors, warnings and tips with Show buttons, and the route it found
//   Abilities every ability (built-in + franchise): colour language, how many shrines / gates use it, owned from the start
//   Settings  level.ext.quest: starting moves (auto / basic / all), base energy, deep water needs Tidefins, map key
import { SetExt, PatchParts } from '../../editor/History.js';
import { ensureQuestCss } from './css.js';
import { questIconSVG, hexCss, ABILITIES, abilityIds, KEY_OPTIONS, KEY_ITEMS, STYLE_OPTIONS, needLabel, needColor, needIcon, parseNeed, norm, ROOM_SIZE } from '../../parts/kit_quest.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// the gate kind that reads best for each ability (built-ins); franchise abilities fall back to an Ability Gate
const SPECIAL = { ground_pound: ['mv_crack_floor', 'Cracked Floor'], dash: ['mv_rush_panel', 'Rush Panel'], phase: ['mv_phase_veil', 'Phase Veil'], shrink: ['mv_mini_tunnel', 'Mini Tunnel'],
  swim: ['mv_undertow', 'Undertow'], reveal: ['mv_hidden_ledge', 'Hidden Ledge'], grapple: ['mv_hook_anchor', 'Hook Anchors (3)'], glide: ['mv_updraft', 'Updraft'] };
const PANEL_CSS = `.mvq-ed{display:flex;flex-direction:column;gap:8px;font-size:12.5px;min-width:430px}
.mvq-ed .tabs{display:flex;gap:4px}.mvq-ed .tabs button.on{background:#ffd23f;color:#201a00;border-color:#b08a00}
.mvq-ed button{font:inherit;font-weight:800;border-radius:8px;border:2px solid #0002;background:#f1f3f8;padding:4px 8px;cursor:pointer;display:inline-flex;align-items:center;gap:5px}
.mvq-ed button.go{background:#2f9e5a;color:#fff}.mvq-ed button.sel{outline:3px solid #ffd23f}
.mvq-ed h4{margin:6px 0 2px;font-size:11px;letter-spacing:.1em;text-transform:uppercase;opacity:.7}
.mvq-ed .chips{display:flex;flex-wrap:wrap;gap:4px}.mvq-ed .chips button{padding:3px 7px 3px 3px}
.mvq-ed .chips .dot{width:20px;height:20px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center}
.mvq-ed .row{display:flex;gap:6px;align-items:center;flex-wrap:wrap}.mvq-ed input,.mvq-ed select{font:inherit;padding:3px 5px;border-radius:6px;border:1px solid #0003}
.mvq-ed .need{display:flex;align-items:center;gap:8px;padding:6px 8px;border-radius:10px;background:#0000000d;font-weight:800}
.mvq-ed .issue{display:flex;gap:6px;align-items:flex-start;padding:5px 7px;border-radius:8px;border-left:5px solid var(--c);background:#0000000a;line-height:1.35}
.mvq-ed .issue b{min-width:42px;font-size:10.5px;text-transform:uppercase;color:var(--c)}.mvq-ed .issue span{flex:1}
.mvq-ed .list{display:flex;flex-direction:column;gap:4px;max-height:52vh;overflow:auto}
.mvq-ed table{border-collapse:collapse;width:100%}.mvq-ed td{padding:3px 4px;border-bottom:1px solid #0001;vertical-align:middle}
.mvq-ed .sum{display:flex;gap:10px;flex-wrap:wrap;font-weight:800}.mvq-ed .ok{color:#2f9e5a}.mvq-ed .bad{color:#d33a3a}`;
const SEV = { error: ['Error', '#d33a3a'], warn: ['Warn', '#d98a00'], tip: ['Tip', '#3a7dd9'] };

// opts.reachability: the doctor (passed in by the kit: this file must not import the kit chunk statically)
export function renderQuestPanel(el, ed, opts = {}) {
  const reachability = opts.reachability || (() => ({ ok: true, issues: [], route: [], counts: {} }));
  ensureQuestCss();
  if (!document.getElementById('mvq-ed-css')) { const s = document.createElement('style'); s.id = 'mvq-ed-css'; s.textContent = PANEL_CSS; document.head.appendChild(s); }
  const st = { tab: 'wizard', kind: 'ability', id: 'double_jump', text: '', gate: 'special', style: 'classic', pickup: true, report: null };
  el.innerHTML = ''; const root = document.createElement('div'); root.className = 'mvq-ed'; el.appendChild(root);
  const level = () => ed.store.getLevel();
  const ext = () => (level().ext?.quest && typeof level().ext.quest === 'object' ? level().ext.quest : {});
  const setExt = (patch, label) => { const before = level().ext?.quest; const after = { ...(before || {}), ...patch }; for (const k of Object.keys(after)) if (after[k] === undefined || after[k] === '') delete after[k]; ed.history.push(new SetExt('quest', before, Object.keys(after).length ? after : undefined, label)); render(); };
  const toast = (t, k = 'info') => { try { ed.ui?.toast?.(t, k); } catch (e) {} };
  const needText = () => { switch (st.kind) { case 'ability': return 'ability:' + st.id; case 'item': return 'item:' + st.id; case 'boss': return 'boss:' + (st.text || 'Boss'); case 'flag': return 'flag:' + (st.text || 'open_sesame'); case 'shards': return 'shards:' + (st.text || '3'); default: return ''; } };
  const focus = () => { const f = ed.focus || { x: 0, y: 0, z: 0 }; return [Math.round(f.x * 2) / 2, Math.round((f.y || 0) * 2) / 2, Math.round(f.z * 2) / 2]; };
  const P = (type, pos, props = {}, o = {}) => ({ type, pos, rot: 0, yaw: o.yaw || 0, scale: o.scale || [1, 1, 1], props: { ...ed.defaultProps?.(ed.registry?.getDef?.(type) || ed.def?.(type)), ...props } });
  function place(list, label) {
    const added = ed.addParts(list, label) || []; const ids = added.map((p) => p.id).filter(Boolean);
    if (ids.length) { try { ed.setSelection(ids); ed.focusSelection?.(); } catch (e) {} toast(label + ': placed ' + ids.length + ' part' + (ids.length > 1 ? 's' : ''), 'good'); }
    return added;
  }
  function placeGate(withPickup) {
    const need = needText(); const [x, y, z] = focus(); const list = [];
    const sp = st.kind === 'ability' && st.gate === 'special' ? SPECIAL[st.id] : null;
    if (sp) {
      const t = sp[0];
      if (t === 'mv_hook_anchor') for (let i = 0; i < 3; i++) list.push(P(t, [x + i * 7, y + 3 + i, z], { mount: 'float' }));
      else if (t === 'mv_updraft') list.push(P(t, [x, y, z], { height: 12 }));
      else if (t === 'mv_crack_floor') list.push(P(t, [x, y, z], { style: st.style }));
      else list.push(P(t, [x, y, z], 'style' in (ed.registry?.getDef?.(t)?.props || {}) ? { style: st.style } : {}));
    } else list.push(P('mv_gate', [x, y, z], { need, look: st.gate === 'special' ? 'door' : st.gate, style: st.style }));
    if (withPickup) {
      if (st.kind === 'ability') list.push(P('mv_ability_shrine', [x - 6, y, z - 4], { ability: st.id, style: st.style }));
      else if (st.kind === 'item') list.push(P('mv_key_item', [x - 5, y, z - 4], { item: st.id }));
      else if (st.kind === 'boss') list.push(P('boss_core', [x, y, z - 10], { name: st.text || 'Boss' }));
      else if (st.kind === 'shards') { const [a, n] = (st.text || '3').includes(':') ? st.text.split(':') : ['', st.text || '3']; for (let i = 0; i < Math.min(12, +n || 3); i++) list.push(P('mv_shard', [x - 6 + i * 1.6, y, z - 5], { area: a })); }
    }
    place(list, 'Gate wizard');
  }
  function retarget() {
    const sel = ed.selectedParts?.() || []; const gates = sel.filter((p) => (ed.registry?.getDef?.(p.type)?.questBase || p.type) === 'mv_gate');
    if (!gates.length) { toast('Select one or more Ability Gates first', 'bad'); return; }
    const need = needText();
    ed.history.push(new PatchParts(gates.map((p) => ({ id: p.id, patch: { props: structuredClone(p.props || {}) } })), gates.map((p) => ({ id: p.id, patch: { props: { ...structuredClone(p.props || {}), need } } })), 'Gate needs'));
    toast(`${gates.length} gate${gates.length > 1 ? 's' : ''} now: ${needLabel(need)}`, 'good');
  }
  function addRoom(side) {
    const [x, y, z] = focus(); const n = (level().parts || []).filter((p) => p.type === 'mv_room').length + 1;
    const lastArea = [...(level().parts || [])].reverse().find((p) => p.type === 'mv_room')?.props?.area || 'Area 1';
    place([P('mv_room', [x, y - 1, z], { area: lastArea, name: '', view: side ? 'side' : 'free' }, { scale: side ? [1.5, 1, 0.6] : [1, 1, 1] })], side ? 'Side-view room' : 'Map room ' + n);
  }
  const btn = (html, on, cls = '') => { const b = document.createElement('button'); b.innerHTML = html; if (cls) b.className = cls; b.onclick = on; return b; };
  const sec = (title) => { const h = document.createElement('h4'); h.textContent = title; root.appendChild(h); };
  const row = (...kids) => { const d = document.createElement('div'); d.className = 'row'; d.append(...kids); root.appendChild(d); return d; };
  function render() {
    root.innerHTML = '';
    const tabs = document.createElement('div'); tabs.className = 'tabs';
    for (const [id, label] of [['wizard', 'Gate wizard'], ['doctor', 'Reachability doctor'], ['abilities', 'Abilities'], ['settings', 'Settings']]) tabs.appendChild(btn(label, () => { st.tab = id; if (id === 'doctor') runDoctor(); render(); }, st.tab === id ? 'on' : ''));
    root.appendChild(tabs);
    ({ wizard: renderWizard, doctor: renderDoctor, abilities: renderAbilities, settings: renderSettings })[st.tab]();
  }
  function renderWizard() {
    sec('1. What opens it?');
    const kinds = document.createElement('div'); kinds.className = 'chips';
    for (const [k, label, ic] of [['ability', 'An ability', 'move'], ['item', 'A key item', 'key'], ['boss', 'A boss defeated', 'boss'], ['flag', 'A rule flag', 'flag'], ['shards', 'Shards', 'shard']]) kinds.appendChild(btn(`<span class="dot" style="background:#4a5470">${questIconSVG(ic, 13, '#fff')}</span>${label}`, () => { st.kind = k; if (k === 'item') st.id = KEY_OPTIONS[0]?.value; if (k === 'ability') st.id = abilityIds()[0]; render(); }, st.kind === k ? 'sel' : ''));
    root.appendChild(kinds);
    if (st.kind === 'ability' || st.kind === 'item') {
      const ch = document.createElement('div'); ch.className = 'chips';
      const list = st.kind === 'ability' ? abilityIds().map((id) => [id, ABILITIES[id]]) : KEY_OPTIONS.map((o) => [o.value, KEY_ITEMS[o.value]]);
      for (const [id, d] of list) ch.appendChild(btn(`<span class="dot" style="background:${hexCss(d.color)}">${questIconSVG(d.icon, 13, '#fff')}</span>${esc(d.label)}`, () => { st.id = id; render(); }, st.id === id ? 'sel' : ''));
      root.appendChild(ch);
    } else {
      const inp = document.createElement('input'); inp.value = st.text; inp.placeholder = st.kind === 'boss' ? 'Boss name (its Name prop)' : st.kind === 'flag' ? 'Flag name (a rule sets it)' : 'area:count, e.g. Mossgate:5'; inp.oninput = () => { st.text = inp.value; needBox.innerHTML = needHTML(); };
      row(inp);
    }
    const needBox = document.createElement('div'); needBox.className = 'need'; const needHTML = () => `<span class="dot" style="width:24px;height:24px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;background:${hexCss(needColor(needText()))}">${questIconSVG(needIcon(needText()), 15, '#fff')}</span>${esc(needLabel(needText()))} <code style="margin-left:auto;opacity:.6">${esc(needText())}</code>`;
    needBox.innerHTML = needHTML(); root.appendChild(needBox);
    sec('2. Gate');
    const g = document.createElement('div'); g.className = 'chips';
    const sp = st.kind === 'ability' ? SPECIAL[st.id] : null;
    const opts = [...(sp ? [['special', sp[1]]] : []), ['door', 'Door'], ['barrier', 'Barrier'], ['portcullis', 'Portcullis'], ['seal', 'Seal']];
    if (!opts.some((o) => o[0] === st.gate)) st.gate = opts[0][0];
    for (const [k, label] of opts) g.appendChild(btn(label, () => { st.gate = k; render(); }, st.gate === k ? 'sel' : ''));
    root.appendChild(g);
    const sel = document.createElement('select'); for (const o of STYLE_OPTIONS) { const op = document.createElement('option'); op.value = o.value; op.textContent = o.label; if (o.value === st.style) op.selected = true; sel.appendChild(op); } sel.onchange = () => { st.style = sel.value; };
    const lbl = document.createElement('span'); lbl.textContent = 'Style'; row(lbl, sel);
    const pk = document.createElement('input'); pk.type = 'checkbox'; pk.checked = st.pickup; pk.onchange = () => { st.pickup = pk.checked; };
    const pl = document.createElement('label'); pl.append(pk, document.createTextNode(st.kind === 'boss' ? ' also place a Boss Builder with that name' : st.kind === 'flag' ? ' (rules set flags: nothing to place)' : ' also place its pickup'));
    row(pl);
    sec('3. Place');
    row(btn(questIconSVG('lock', 14) + 'Place at the view centre', () => placeGate(st.pickup), 'go'), btn('Set on selected gates', retarget));
    sec('Rooms and places');
    row(btn(questIconSVG('room', 14) + 'Map room', () => addRoom(false)), btn(questIconSVG('room', 14) + 'Side-view room', () => addRoom(true)),
      btn(questIconSVG('save', 14) + 'Save lantern', () => { const [x, y, z] = focus(); place([P('mv_save_station', [x, y, z])], 'Save lantern'); }),
      btn(questIconSVG('warp', 14) + 'Warp ring', () => { const [x, y, z] = focus(); place([P('mv_warp_gate', [x, y, z])], 'Warp ring'); }),
      btn(questIconSVG('map', 14) + 'Map lectern', () => { const [x, y, z] = focus(); place([P('mv_map_station', [x, y, z])], 'Map lectern'); }));
    const tip = document.createElement('p'); tip.style.cssText = 'margin:4px 0 0;opacity:.75;line-height:1.35';
    tip.textContent = 'Each ability has one colour and emblem: its shrine, every gate that needs it and the map icons all share them, so players learn to read what a gate wants. Cover each room with a Map Room so the map and the doctor can follow you.';
    root.appendChild(tip);
  }
  function runDoctor() { try { st.report = reachability(level()); } catch (e) { console.error('[quest doctor]', e); st.report = { ok: false, issues: [{ sev: 'error', text: 'The doctor failed: ' + e.message, ids: [] }], route: [], counts: {} }; } }
  function renderDoctor() {
    if (!st.report) runDoctor(); const r = st.report; const c = r.counts || {};
    const head = document.createElement('div'); head.className = 'sum';
    head.innerHTML = `<span class="${r.ok ? 'ok' : 'bad'}">${r.ok ? 'No softlocks found' : 'Problems found'}</span><span>${c.reached ?? 0}/${c.rooms ?? 0} rooms reachable</span><span>${c.reachableItems ?? 0}/${c.items ?? 0} items</span><span>${c.abilities ?? 0} abilities · ${c.gates ?? 0} gates · ${c.bosses ?? 0} boss${c.bosses === 1 ? '' : 'es'}</span>`;
    root.appendChild(head); row(btn('Run again', () => { runDoctor(); render(); }, 'go'));
    sec('Findings');
    const list = document.createElement('div'); list.className = 'list';
    if (!r.issues.length) list.innerHTML = '<div class="issue" style="--c:#2f9e5a"><b>OK</b><span>Every room and item can be reached, in some order, from the Start.</span></div>';
    for (const i of r.issues.sort((a, b) => ['error', 'warn', 'tip'].indexOf(a.sev) - ['error', 'warn', 'tip'].indexOf(b.sev))) {
      const [lab, col] = SEV[i.sev] || SEV.tip; const d = document.createElement('div'); d.className = 'issue'; d.style.setProperty('--c', col); d.innerHTML = `<b>${lab}</b><span>${esc(i.text)}</span>`;
      const ids = [...(i.ids || []), ...(i.room ? [i.room] : [])]; if (ids.length) d.appendChild(btn('Show', () => { try { ed.setSelection(ids.filter((id) => ed.store.get?.(id))); ed.focusSelection?.(); } catch (e) {} }));
      list.appendChild(d);
    }
    root.appendChild(list);
    if (r.route?.length) { sec('Route the doctor found'); const ol = document.createElement('ol'); ol.style.cssText = 'margin:0;padding-left:20px;line-height:1.5'; ol.innerHTML = r.route.map((s) => `<li><b>${esc(s.room)}</b>${s.area ? ` <small>(${esc(s.area)})</small>` : ''}: ${esc(s.gets.join(', '))}</li>`).join(''); root.appendChild(ol); }
  }
  function renderAbilities() {
    const parts = level().parts || []; const base = (p) => ed.registry?.getDef?.(p.type)?.questBase || p.type; const start = new Set((ext().abilities || []).map(norm));
    const t = document.createElement('table');
    t.innerHTML = '<tr><td></td><td><b>Ability</b></td><td><b>Shrines</b></td><td><b>Gates</b></td><td><b>From start</b></td></tr>';
    for (const id of abilityIds()) {
      const d = ABILITIES[id]; const shr = parts.filter((p) => base(p) === 'mv_ability_shrine' && norm(p.props?.ability) === id).length;
      const gates = parts.filter((p) => { const b = base(p); return (b === 'mv_gate' && parseNeed(p.props?.need ?? '').flat().some((x) => x.kind === 'ability' && x.id === id)) || SPECIAL[id]?.[0] === b; }).length;
      const tr = document.createElement('tr'); tr.innerHTML = `<td><span class="dot" style="width:22px;height:22px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;background:${hexCss(d.color)}">${questIconSVG(d.icon, 14, '#fff')}</span></td><td><b>${esc(d.label)}</b><br><small>${esc(d.blurb)}${d.franchise ? ' (' + esc(d.franchise) + ')' : ''}</small></td><td>${shr}</td><td>${gates}</td>`;
      const td = document.createElement('td'); const cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = start.has(id); cb.onchange = () => { const s = new Set(start); if (cb.checked) s.add(id); else s.delete(id); setExt({ abilities: s.size ? [...s] : undefined }, 'Start abilities'); }; td.appendChild(cb); tr.appendChild(td);
      t.appendChild(tr);
    }
    root.appendChild(t);
  }
  function renderSettings() {
    const e = ext();
    const sel = (label, key, opts, def, tip) => { const s = document.createElement('select'); for (const [v, l] of opts) { const o = document.createElement('option'); o.value = v; o.textContent = l; if ((e[key] ?? def) === v) o.selected = true; s.appendChild(o); } s.onchange = () => setExt({ [key]: s.value === def ? undefined : s.value }, label); const l = document.createElement('span'); l.textContent = label; l.title = tip; row(l, s); const p = document.createElement('small'); p.textContent = tip; p.style.opacity = 0.7; root.appendChild(p); };
    sel('Starting moves', 'start', [['auto', 'Auto: moves an ability shrine teaches start locked'], ['basic', 'Basic: run, jump, spin, climb (every move must be found)'], ['all', 'All: every move from the start']], 'auto', 'Which of the hero\'s moves have to be earned');
    const en = document.createElement('input'); en.type = 'number'; en.min = 0; en.max = 9; en.value = e.energy ?? 3; en.onchange = () => setExt({ energy: +en.value === 3 ? undefined : Math.max(0, Math.min(9, +en.value | 0)) }, 'Base energy');
    const l1 = document.createElement('span'); l1.textContent = 'Base energy (Comet Dash / Snaplash uses)'; row(l1, en);
    const cb = (label, key, def, tip) => { const c = document.createElement('input'); c.type = 'checkbox'; c.checked = e[key] ?? def; c.onchange = () => setExt({ [key]: c.checked === def ? undefined : c.checked }, label); const l = document.createElement('label'); l.append(c, document.createTextNode(' ' + label)); l.title = tip; row(l); };
    cb('Deep water needs Tidefins', 'deep', false, 'Any water deeper than 1.6 m drags the hero back without Tidefins (Undertow parts always do)');
    cb('Map key opens the map', 'map', true, 'The Journal key opens the map (when the level has no RPG journal)');
  }
  render();
  el.__view = { render: () => { if (st.tab === 'doctor') runDoctor(); render(); } };
  return el.__view;
}
