// W3-08 RPG layer: the maker's RPG window (editor float panel 'rpg', registered lazily by src/parts/kit_rpg.js through getKit('rpg')).
// buildEditor(el, ed) -> view {render()}. Three tabs, all writing level.ext.rpg through ed.history (one undo step per change):
//   Quests   quest list (+ blank or one of 8 templates), each quest as plain-English sentence cards (17 step types; edit fields in
//            place, move, delete), giver / offer / thanks lines, rewards, requires / auto start / repeat, and a lint list that names
//            the tags matching nothing in the level.
//   Loot     level tables (rolls, pity, entries give / weight / count) next to the 39 built-in ones; "Roll 100" previews any table.
//   Settings level cap, enemy level band ('auto' follows the hero or a number, spread), starting level / points, XP and loot
//            rates, damage numbers, level badges, rarity beams, map + fog, minimap.
// renderEnemySection(el, pctx) is the "RPG" prop section for enemies ($lvl, $rank, $loot); enemySummary(pctx) its header text.
import { STEP_TYPES, STEP, stepSentence, stepDefaults, normalizeQuest, lintQuest, questPaths, anchorQuest, questRows, QUEST_TEMPLATES } from '../../kits/rpg/data/quests.js';
import { BUILTIN_LOOT, BUILTIN_LOOT_NAMES, listTables, previewTable } from '../../kits/rpg/data/loot.js';
import { CONSUMABLES, KEY_ITEMS, itemInfo, franchiseBagItems } from '../../kits/rpg/data/items.js';
import { LEVEL_CAP, enemyHealthScale, enemyDamageScale } from '../../kits/rpg/data/stats.js';
import { icon } from './icons.js';
import { advancementEditor } from './advancement.js';
import { rpgDefaults, playBalance } from '../../game/PlaySettings.js';

const CSS = `
.rpe{font:13px/1.35 system-ui,sans-serif;color:#e8ecf6;display:flex;flex-direction:column;gap:8px;min-width:0;max-width:100%;background:#141927;padding:10px;border-radius:10px}
.rpe-tabs{display:flex;gap:4px}.rpe-tabs button{flex:0 0 auto}
.rpe button{background:#2a3146;color:#e8ecf6;border:1px solid #3c4662;border-radius:7px;padding:4px 10px;cursor:pointer;font:inherit}
.rpe button:hover{background:#34405c}.rpe button:disabled{cursor:default;background:#1f2432;color:#a1a5b1;border-color:#394054}.rpe button.on{background:#3249bc;color:#fff;border-color:#7f8cff}.rpe button.del{background:#4a2630;border-color:#7a3846}
.rpe input,.rpe select,.rpe textarea{background:#151a28;color:#e8ecf6;border:1px solid #3c4662;border-radius:6px;padding:3px 6px;font:inherit;min-width:0}
.rpe textarea{width:100%;resize:vertical;min-height:36px}
.rpe-cols{display:grid;grid-template-columns:minmax(120px,25%) minmax(0,1fr);gap:10px;min-height:0}
.rpe-list .rpe-tip{flex:0 0 auto}
.rpe-list{display:flex;flex-direction:column;gap:3px;max-height:min(520px,56vh);overflow:auto}
.rpe-list button{flex:0 0 auto;text-align:left;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.rpe-main{display:flex;flex-direction:column;gap:8px;max-height:min(560px,56vh);overflow:auto;padding-right:4px}
.rpe-row select{max-width:100%}.rpe-row{display:flex;gap:6px;align-items:center;flex-wrap:wrap}.rpe-row>label{color:#9aa6c8;min-width:84px}
.rpe-card{background:#1c2234;border:1px solid #333d58;border-radius:9px;padding:7px 9px;display:flex;flex-direction:column;gap:5px}
.rpe-card .say{font-size:14px}.rpe-card .say b{color:#ffd86b}.rpe-card .num{display:inline-block;min-width:20px;color:#8fa0d0}
.rpe-card .flds{display:flex;flex-wrap:wrap;gap:6px 10px}.rpe-card .flds label{display:flex;gap:4px;align-items:center;color:#9aa6c8}
.rpe-steps{display:flex;flex-wrap:wrap;gap:4px}.rpe-steps button{display:inline-flex;gap:4px;align-items:center;padding:3px 8px}
.rpe-steps svg{fill:currentColor;stroke:currentColor}
.rpe-lint{color:#ffb86b;font-size:12px}.rpe-ok{color:#7fdc8f;font-size:12px}
.rpe-tip{color:#a6b2d4;font-size:12px}
.rpe *{box-sizing:border-box;max-width:100%;overflow-wrap:anywhere}
.rpe select{min-width:0;text-overflow:ellipsis}.rpe label{flex-wrap:wrap}
.rpe .rpe-branches{display:grid;gap:8px;flex-basis:100%}
.rpe .rpe-option{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(140px,100%),1fr));gap:6px;padding:8px;border:1px solid #47516d;border-radius:8px}
.rpe .rpe-option label{display:grid;gap:4px}
.rpe .rpe-more{grid-column:1/-1;min-width:0;background:#141927;border-radius:7px;padding:7px}
.rpe .rpe-more summary{cursor:pointer;color:#d2ddff;font-weight:650}
.rpe .rpe-option .rpe-conditions{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(155px,100%),1fr));align-items:end;gap:7px;margin-top:6px}
.rpe .rpe-option .rpe-check{display:flex;align-self:center;align-items:center;gap:6px}
.rpe .rpe-option input[type=checkbox]{width:auto}
.rpe .rpe-conditions b{grid-column:1/-1;color:#ffd86b;margin-top:4px}
.rpe .rpe-conditions p{grid-column:1/-1;margin:0;padding:0;font-size:12px}
.rpe .rpe-path{display:grid;gap:2px;margin-top:7px;border-top:1px solid #445172;padding-top:6px}
.rpe .rpe-path span{color:#adbfde}.rpe .rpe-path strong{color:#82e3c4}
.rpe .rpe-option input,.rpe .rpe-option select{width:100%}
.rpe :focus-visible{outline:2px solid #ffd86b;outline-offset:-2px}
.rpe input::placeholder,.rpe textarea::placeholder{color:#9ba8c2;opacity:1}
.rpe .rpe-main,.rpe .rpe-list{scrollbar-color:#7d93c9 #20283b;scrollbar-gutter:stable;overscroll-behavior:contain}
.rpe .rpe-main>*{flex-shrink:0}
.rpe .rpe-list button.on{border-left:5px solid #b8c4ff}
.rpe input,.rpe button,.rpe select{min-height:28px}
.rpe input[type=checkbox]{min-height:0}
@media(max-width:580px){.rpe-cols{grid-template-columns:1fr}.rpe-list{max-height:16vh}.rpe-main{max-height:42vh}}
.rpe table{border-collapse:collapse;width:100%}.rpe td,.rpe th{padding:2px 4px;text-align:left}.rpe th{color:#9aa6c8;font-weight:600}
.rpe .rpe-attributes{max-width:100%}
.rpe .rpe-attributes th{position:sticky;top:0;z-index:1;background:#20283b;color:#dfebff;padding-block:5px}
.rpe .rpe-attributes tr:nth-child(2n){background:rgba(94,118,181,.085)}
.rpe .rpe-attributes td:first-child{color:#dbe6fd;font-weight:700}
@media(max-width:670px){.rpe .rpe-attributes{overflow-x:auto}}
.rpe-bar{height:8px;background:#ffd86b;border-radius:4px}
`;
function ensureCss() { if (typeof document === 'undefined' || document.getElementById('rpe-css')) return; const s = document.createElement('style'); s.id = 'rpe-css'; s.textContent = CSS; document.head.appendChild(s); }
function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v; else if (k === 'html') el.innerHTML = v; else if (k.startsWith('on')) el.addEventListener(k.slice(2), v); else if (k === 'value') el.value = v; else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) el.append(c.nodeType ? c : document.createTextNode(String(c)));
  return el;
}
const clone = (o) => (o === undefined ? undefined : JSON.parse(JSON.stringify(o)));
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const sentenceHTML = (s) => esc(stepSentence(s)).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
const ITEM_OPTS = () => [['coin', 'Coins'], ['star', 'Stars'], ['key', 'Keys'], ...CONSUMABLES.map((c) => [c.id, c.label]), ...KEY_ITEMS.map((k) => [k.id, k.label + ' (key item)']), ...franchiseBagItems().map((k) => [k.id, k.label + (k.group === 'key' ? ' (key item)' : '')])];

function getRpg(ed) { const ext = ed.store.getExt(); return ext.rpg && typeof ext.rpg === 'object' ? ext.rpg : {}; }
function putRpg(ed, next, label) {
  const before = clone(ed.store.getExt().rpg); const after = clone(next);
  ed.history.push({ label: label || 'RPG edit', do: (st) => st.setExt({ rpg: after }), undo: (st) => st.setExt({ rpg: before }) });
}

export function buildEditor(el, ed, campaign = null) {
  ensureCss();
  const S = { tab:'quests', q:0, table:null, preview:null, expanded:new Set() };
  const root = h('div', { class: 'rpe' }); el.append(root);
  const read = () => campaign ? campaign.draft : getRpg(ed);
  const edit = (fn, label) => {
    const r = clone(read()) || {};
    if (S.tab === 'quests') r.quests = questRows(r.quests).map(anchorQuest);
    fn(r);
    if (campaign) campaign.draft = r;
    else putRpg(ed, r, label);
    render();
  };
  function render() {
    const scroll = ['.rpe-main', '.rpe-list'].map(sel => root.querySelector(sel)?.scrollTop || 0);
    const controls = 'input, select, textarea, button';
    const focus = [...root.querySelectorAll(controls)].indexOf(document.activeElement);
    root.textContent = '';
    const choices = campaign ? [['quests', 'Quests'], ['settings', 'RPG defaults']] : [['quests', 'Quests'], ['loot', 'Loot tables'], ['settings', 'Settings']];
    const tabs = h('div', { class: 'rpe-tabs' }, ...choices.map(([id, l]) => h('button', { class: S.tab === id ? 'on' : '', 'aria-pressed': String(S.tab === id), onclick: () => { S.tab = id; render(); } }, l)));
    root.append(tabs);
    if (S.tab === 'quests') root.append(questsTab()); else if (S.tab === 'loot') root.append(lootTab()); else root.append(settingsTab());
    ['.rpe-main', '.rpe-list'].forEach((sel, i) => { const pane = root.querySelector(sel); if (pane) pane.scrollTop = scroll[i]; });
    if (focus >= 0) root.querySelectorAll(controls)[focus]?.focus({preventScroll: true});
  }
  // ---------------------------------------------------------------- quests
  function questsTab() {
    const rpg = read(); const qs = questRows(rpg.quests).map(anchorQuest);
    if (S.q >= qs.length) S.q = Math.max(0, qs.length - 1);
    const list = h('div', { class: 'rpe-list' },
      ...qs.map((q, i) => h('button', { class: i === S.q ? 'on' : '', 'aria-pressed':String(i===S.q), title: q.summary || '', onclick: () => { S.q = i; render(); } }, q.name || 'Untitled quest')),
      h('button', { onclick: () => edit((r) => { (r.quests ||= []).push({ id: 'q' + Date.now().toString(36), name: 'New quest', giver: '', summary: '', steps: [stepDefaults('talk')], rewards: { xp: 50, sparks: 10 } }); S.q = r.quests.length - 1; }, 'New quest') }, '+ Blank quest'),
      h('div', { class: 'rpe-tip' }, 'From a template:'),
      ...QUEST_TEMPLATES.map((t) => h('button', { onclick: () => edit((r) => { (r.quests ||= []).push({ id: t.id + '_' + Date.now().toString(36), ...t.make() }); S.q = r.quests.length - 1; }, 'Quest from template') }, '+ ' + t.label)));
    const main = h('div', { class: 'rpe-main' });
    const board = globalThis.window?.__tbGameBoard;
    const game = board?.editingLevel?.() ? board.currentGame() : null;
    const external = campaign?.external || questRows(game?.story?.quests).map(q => ({...q,where:'Campaign'}));
    const all = new Map([...external, ...qs].map(q => [q.id,q]));
    const q = qs[S.q];
    if (!q) main.append(h('div', { class: 'rpe-tip' }, 'No quests yet. Start from a template on the left, then put a Quest Giver in the level and pick the quest in its settings.'));
    else {
      const set = (k, v, label) => edit((r) => { r.quests[S.q][k] = v; }, label || 'Edit quest');
      const txt = (k, label, tip, area) => { const inp = h(area ? 'textarea' : 'input', { value: q[k] ?? '', title: tip, 'aria-label': label, onchange: (e) => set(k, e.target.value) }); return h('div', { class: 'rpe-row' }, h('label', {}, label), inp); };
      main.append(h('label', { class: 'rpe-row' }, 'Quest ID', h('input', { readonly: true, value: q.id, title: 'Copy this ID for Story paths and dialogue', onfocus: e => e.target.select() })));
      main.append(txt('name', 'Name', 'Shown in the quest log and the tracker'), txt('giver', 'Giver', 'Name (or quest tag) of the townsfolk who gives it: a Quest Giver part, or any townsfolk'),
        txt('available','Offer during','Blank for always. Examples: winter weekend, dusk, rain, 12-20..01-06. Accepted quests stay active.'),
        txt('summary', 'Summary', 'One line for the log', true), txt('offer', 'Offer line', 'What the giver says before you accept', true), txt('thanks', 'Thanks line', 'What the giver says afterwards', true));
      main.append(h('div', { class: 'rpe-row' }, h('label', {}, 'Needs quest'), h('select', { 'aria-label': 'Needs quest', onchange: (e) => set('requires', e.target.value) }, h('option', { value: '' }, 'Nothing'),
        ...(q.requires && !all.has(q.requires) ? [h('option', { value: q.requires, selected: true }, 'Other quest · ' + q.requires)] : []),
        ...[...all.values()].filter(x => x.id !== q.id).map((x) => { const o = h('option', { value:x.id }, (x.where ? x.where + ' · ' : '') + (x.name || x.id)); if (x.id === q.requires) o.selected = true; return o; })),
        h('label', {}, h('input', { type: 'checkbox', checked: q.autoStart || null, onchange: (e) => set('autoStart', e.target.checked) }), ' Starts by itself'),
        h('label', {}, h('input', { type: 'checkbox', checked: q.repeat || null, onchange: (e) => set('repeat', e.target.checked) }), ' Repeatable')));
      // steps as sentence cards
      main.append(h('div', { class: 'rpe-tip' }, 'Give branches names. A reply can skip to a named step, rejoin a path, or finish and pay the reward.'));
      const trace = expandable(q.id + '/trace', 'Trace replies and rewards');
      trace.append(h('p', {class:'rpe-tip'}, 'Each row shows one transition. Conditions depend on the current save. Check all choices in play.'));
      for (const p of questPaths(q)) trace.append(h('div',{class:'rpe-path'},p.text,
        p.needs.length && h('span',{},'Requires ' + p.needs.join(' · ')) || null,
        p.outcomes.length && h('strong',{},p.outcomes.join(' · ')) || null));
      main.append(trace);
      (q.steps || []).forEach((s,i) => main.append(stepCard(q,s,i,all,game)));
      main.append(h('div', { class: 'rpe-steps' }, ...STEP_TYPES.map((t) => h('button', { title: 'Add a ' + t.label + ' step', onclick: () => edit((r) => { (r.quests[S.q].steps ||= []).push({ ...stepDefaults(t.type), id: 's_' + crypto.randomUUID().slice(0, 10) }); }, 'Add step'), html: icon(t.icon, 14) + ' ' + esc(t.label) }))));
      main.append(rewardsCard(q));
      const lint = lintQuest(normalizeQuest(q), campaign?.level || ed.store.getLevel());
      const seen = new Set();
      for (let parent = q; parent; parent = all.get(parent.requires)) {
        if (seen.has(parent.id)) { lint.push('The prerequisite chain loops through ' + parent.name + '.'); break; }
        seen.add(parent.id);
      }
      if (qs.filter(other => other.id === q.id).length > 1) lint.push('Two quests share this ID. Duplicate one to create a separate ID.');
      if (q.requires && !all.has(q.requires)) lint.push('Check the prerequisite “' + q.requires + '”. It may belong to a different level.');
      if (external.some(x=>x.id===q.id)) lint.push('A level and the campaign share this ID. The level definition takes priority.');
      if (campaign && !q.autoStart && !q.giver) lint.push('Start this quest from Story paths, a rule, or a Quest Giver using its ID.');
      main.append(lint.length ? h('div', { class: 'rpe-lint' }, ...lint.map((l) => h('div', {}, '⚠ ' + l))) : h('div', { class: 'rpe-ok' }, '✓ No missing destinations found. Play each route to check its requirements.'));
      main.append(h('div', { class: 'rpe-row' }, h('button', { class: 'del', onclick: () => edit((r) => { r.quests.splice(S.q, 1); }, 'Delete quest') }, 'Delete quest'),
        h('button', { onclick: () => edit((r) => { const c = clone(q); c.id = q.id + '_copy';
          let i = 2; while (r.quests.some(x => x.id === c.id)) c.id = q.id + '_copy' + i++; c.name = q.name + ' (copy)'; r.quests.splice(S.q + 1, 0, c); S.q++; }, 'Duplicate quest') }, 'Duplicate')));
    }
    return h('div', { class: 'rpe-cols' }, list, main);
  }
  function expandable(key, title) {
    const panel = h('details',{class:'rpe-more',open:S.expanded.has(key)},h('summary',{},title));
    panel.ontoggle = () => { if (panel.isConnected) panel.open ? S.expanded.add(key) : S.expanded.delete(key); };
    return panel;
  }
  function storyFields(key, row, update, all, game) {
    const c = row.story || {};
    const panel = expandable(key,'Requirements and effects' + (Object.keys(c).length ? ' · active':''));
    const set = (name,value) => update(o => {
      const next = {...o.story};
      if (value === '' || value === false || value == null) delete next[name];
      else next[name] = value;
      if (Object.keys(next).length) o.story=next; else delete o.story;
    });
    const text = (name,label,placeholder='') => h('label',{},label,h('input',{'aria-label':label,value:c[name]||'',placeholder,
      onchange:e=>set(name,e.target.value.trim())}));
    const number = (name,label,min=-100,max=100) => h('label',{},label,
      h('input',{'aria-label':label,type:'number',min,max,value:c[name]??0,onchange:e=>set(name,Math.max(min,Math.min(max,+e.target.value||0)))}));
    const check = (name,label) => h('label',{class:'rpe-check'},h('input',{type:'checkbox',checked:!!c[name],onchange:e=>set(name,e.target.checked)}),label);
    const pick = (name,label,choices) => {
      if (c[name] && !choices.some(([k])=>k===c[name])) choices.push([c[name],'Missing · ' + c[name]]);
      return h('label',{},label,h('select',{onchange:e=>set(name,e.target.value)},
        ...choices.map(([k,t])=>h('option',{value:k,selected:(c[name]||'')===k},t))));
    };
    const places = campaign?.catalog?.levels || Object.entries(game?.levels || {}).map(([id,l])=>[id,l.name||id]);
    panel.append(h('div',{class:'rpe-conditions'},
      h('p',{},'Unavailable replies stay hidden. Leave a fallback or give the player a hint about how to unlock one.'),
      h('b',{},'Story and location'),
      pick('place','Location',[['','Anywhere'],...places]),
      text('need','Required flag'),check('absent','Require flag off'),
      text('allFlags','All flags','Comma separated'),text('anyFlags','Any flag','Comma separated'),
      text('channel','Level channel'),check('off','Require channel off'),
      pick('quest','Other RPG quest',[['','Any progress'],...[...all.values()].map(q=>[q.id,q.name||q.id])]),
      pick('status','Quest state',[['','Completed'],['active','Active'],['none','Not started']]),
      text('memory','Past ending ID'),check('plus','New Game Plus only'),
      h('b',{},'Story scores and party'),
      text('meter','Score name','Mercy'),number('limit','Minimum score'),check('below','Use maximum score'),
      text('person','Party member','Companion key or name'),number('bond','Minimum bond',0,9999),
      text('left','First companion'),text('right','Second companion'),number('threshold','Minimum friendship'),check('less','Use maximum friendship'),
      h('b',{},'When this reply is chosen'),
      h('p',{},'Scores and friendships range from −100 to 100. Both friends must be present for a friendship change. A bond change requires that companion.'),
      text('change','Score to change'),number('delta','Change score'),
      number('adjust','Change friendship'),text('friend','Companion for bond'),number('gain','Change bond'),
      text('pulse','Channel to change'),pick('signal','Channel action',[['','Pulse'],['on','Turn on'],['off','Turn off'],['toggle','Toggle']]),
      h('button',{onclick:()=>update(o=>{delete o.story})},'Reset requirements and effects')));
    return panel;
  }
  function stepCard(q, s, i, all, game) {
    const t = STEP[s.type]; const card = h('div', { class: 'rpe-card' });
    const st = (fn, label) => edit((r) => fn(r.quests[S.q].steps), label || 'Edit step');
    card.append(h('div', { class: 'rpe-row' }, h('span', { class: 'num' }, i + 1 + '.'), h('span', { class: 'say', html: sentenceHTML(s) }), h('span', { style: 'flex:1' }),
      h('button', { title: 'Move up', disabled: i === 0 || null, onclick: () => st((a) => { [a[i - 1], a[i]] = [a[i], a[i - 1]]; }, 'Move step') }, '▲'),
      h('button', { title: 'Move down', disabled: i === q.steps.length - 1 || null, onclick: () => st((a) => { [a[i + 1], a[i]] = [a[i], a[i + 1]]; }, 'Move step') }, '▼'),
      h('button', { class: 'del', title: 'Delete step', onclick: () => st((a) => a.splice(i, 1), 'Delete step') }, '✕')));
    const destination = (row, label, apply) => {
      const options = [['', 'Next step'], ['$end', 'Finish quest'], ...q.steps.map((x, k) => [x.id, (k + 1) + '. ' + (x.branchName || STEP[x.type].label) + ' · ' + x.id])];
      if (row.goto && !options.some(([id]) => id === row.goto)) options.push([row.goto, 'Missing · ' + row.goto]);
      return h('select', { 'aria-label': label, onchange: e => apply(e.target.value) },
        ...options.map(([id, title]) => h('option', { value: id, selected: (row.goto || '') === id }, title)));
    };
    const flds = h('div', { class: 'flds' });
    flds.append(h('label', {}, 'Step name', h('input', { value: s.branchName || '', placeholder: t.label, style: 'width:120px', onchange: e => st(a => { a[i].branchName = e.target.value.trim(); }) })),
      h('span', { class: 'rpe-tip' }, 'Step ID · ' + s.id));
    if (s.type !== 'choice') flds.append(h('label', {}, 'After this step', destination(s, 'After step ' + (i + 1), value => st(a => { a[i].goto = value; }))));
    for (const [k, label, kind, , opts] of t?.fields || []) {
      let c;
      const setv = (v) => st((a) => { a[i][k] = v; });
      if (kind === 'number') c = h('input', { type: 'number', value: s[k] ?? 0, style: 'width:64px', onchange: (e) => setv(+e.target.value || 0) });
      else if (kind === 'bool') c = h('input', { type: 'checkbox', checked: s[k] !== false || null, onchange: (e) => setv(e.target.checked) });
      else if (kind === 'select') { c = h('select', { onchange: (e) => setv(e.target.value) }, ...(opts || []).map(([v, l]) => { const o = h('option', { value: v }, l); if (String(s[k] ?? '') === v) o.selected = true; return o; })); }
      else if (kind === 'item') { c = h('select', { onchange: (e) => setv(e.target.value) }, ...(k === 'item' && t.type === 'useAt' ? [['', 'Nothing (just interact)']] : []).concat(ITEM_OPTS()).map(([v, l]) => { const o = h('option', { value: v }, l); if ((s[k] ?? '') === v) o.selected = true; return o; })); }
      else if (kind === 'options') {
        c = h('div', { class: 'rpe-branches' });
        (s.options || []).forEach((o, j) => {
          const update = fn => st(a => fn(a[i].options[j]), 'Edit quest reply');
          const flags = on => {
            const test = entry => entry?.flag && (entry.on !== false && !entry.clear) === on;
            return h('label', {}, on ? 'Set flags' : 'Clear flags', h('input', {
              value: [].concat(o.set || []).filter(test).map(x => x.flag).join(', '), placeholder: 'Comma separated',
              onchange: e => update(v => {
                const names = [...new Set(e.target.value.split(',').map(x => x.trim()).filter(Boolean))];
                v.set = [].concat(v.set || []).filter(x => !test(x)).concat(names.map(flag => ({ flag, on })));
              })
            }));
          };
          c.append(h('div', { class: 'rpe-option' },
            h('label', {}, 'Reply ' + (j + 1), h('input', { value: o.label, onchange: e => update(v => { v.label = e.target.value; }) })),
            h('label', {}, 'Go to', destination(o, 'Destination for reply ' + (j + 1), id => update(v => { v.goto = id; }))),
            flags(true), flags(false),
            storyFields(q.id + '/' + s.id + '/' + j, o, update, all, game),
            h('button', { class: 'del', disabled: s.options.length < 2, onclick: () => st(a => a[i].options.splice(j, 1), 'Remove quest reply') }, 'Remove reply')));
        });
        c.append(h('button', { onclick: () => st(a => { (a[i].options ||= []).push({ label: 'Option', goto: '' }); }, 'Add quest reply') }, '+ Reply'));
        flds.append(c);
        continue;
      } else c = h('input', { value: s[k] ?? '', style: 'width:150px', onchange: (e) => setv(e.target.value) });
      flds.append(h('label', {}, label, c));
    }
    flds.append(h('label', {}, 'Hint', h('input', { value: s.hint || '', style: 'width:160px', title: 'Optional extra line in the quest log', onchange: (e) => st((a) => { a[i].hint = e.target.value; }) })));
    card.append(flds);
    return card;
  }
  function rewardsCard(q) {
    const r0 = q.rewards || {}; const card = h('div', { class: 'rpe-card' }, h('div', { class: 'say' }, 'Rewards'));
    const setR = (k, v) => edit((r) => { (r.quests[S.q].rewards ||= {})[k] = v; }, 'Edit rewards');
    const num = (k, label, w = 60) => h('label', {}, label + ' ', h('input', { type: 'number', min: 0, value: r0[k] || 0, style: `width:${w}px`, onchange: (e) => setR(k, Math.max(0, +e.target.value || 0)) }));
    const tables = listTables(read());
    card.append(h('div', { class: 'flds' }, num('xp', 'XP'), num('sparks', 'Sparks'), num('skill', 'Skill points', 44), num('stat', 'Stat points', 44),
      h('label', {}, 'Treasure ', h('select', { onchange: (e) => setR('table', e.target.value) }, h('option', { value: '' }, 'None'), ...tables.map((n) => { const o = h('option', { value: n }, BUILTIN_LOOT[n]?.label || n); if (n === r0.table) o.selected = true; return o; }))),
      h('label', {}, 'Items ', h('input', { value: (r0.items || []).map((x) => x.id + (x.n > 1 ? ' x' + x.n : '')).join(', '), style: 'width:200px', title: 'Item ids, comma separated, e.g. "heart_tonic x2, fish_pie"', onchange: (e) => setR('items', String(e.target.value).split(',').map((x) => x.trim()).filter(Boolean).map((x) => { const m = /^(\S+)(?:\s*x\s*(\d+))?$/.exec(x); return m && itemInfo(m[1]) ? { id: m[1], n: +m[2] || 1 } : null; }).filter(Boolean)) })),
      h('label', {}, 'Game flag ', h('input', { value: r0.flag || '', style: 'width:110px', title: 'Turned on when the quest is done (doors, rules)', onchange: (e) => setR('flag', e.target.value) })),
      h('label', {}, 'Channel ', h('input', { value: r0.channel || '', style: 'width:40px', title: 'Channel switched on when the quest is done (A-H)', onchange: (e) => setR('channel', e.target.value) }))));
    return card;
  }
  // ---------------------------------------------------------------- loot
  function lootTab() {
    const rpg = getRpg(ed); const mine = rpg.loot && typeof rpg.loot === 'object' ? rpg.loot : {};
    const names = [...Object.keys(mine), ...BUILTIN_LOOT_NAMES];
    if (!S.table || !names.includes(S.table)) S.table = Object.keys(mine)[0] || 'treasure_s';
    const list = h('div', { class: 'rpe-list' },
      h('button', { onclick: () => edit((r) => { const n = 'table' + (Object.keys(r.loot || {}).length + 1); (r.loot ||= {})[n] = { label: 'My table', rolls: 1, entries: [{ give: 'heart_tonic', w: 50, n: [1, 1] }, { give: 'sparks', w: 50, n: [5, 10] }] }; S.table = n; }, 'New loot table') }, '+ New table'),
      ...Object.keys(mine).map((n) => h('button', { class: n === S.table ? 'on' : '', onclick: () => { S.table = n; S.preview = null; render(); } }, '★ ' + (mine[n].label || n))),
      h('div', { class: 'rpe-tip' }, 'Built in:'),
      ...BUILTIN_LOOT_NAMES.map((n) => h('button', { class: n === S.table ? 'on' : '', onclick: () => { S.table = n; S.preview = null; render(); } }, BUILTIN_LOOT[n].label)));
    const main = h('div', { class: 'rpe-main' });
    const own = !!mine[S.table]; const t = mine[S.table] || BUILTIN_LOOT[S.table];
    main.append(h('div', { class: 'rpe-row' }, h('b', {}, t.label || S.table), h('span', { class: 'rpe-tip' }, own ? `Table name for chests and enemies: "${S.table}"` : 'Built-in table (copy it to change it)')));
    if (own) {
      const setT = (fn) => edit((r) => fn(r.loot[S.table]), 'Edit loot table');
      main.append(h('div', { class: 'rpe-row' }, h('label', {}, 'Label'), h('input', { value: t.label || '', onchange: (e) => setT((x) => { x.label = e.target.value; }) }),
        h('label', {}, 'Rolls'), h('input', { type: 'number', min: 1, max: 8, value: t.rolls || 1, style: 'width:50px', onchange: (e) => setT((x) => { x.rolls = Math.max(1, Math.min(8, +e.target.value || 1)); }) }),
        h('label', {}, 'Pity'), h('input', { type: 'number', min: 0, max: 20, value: t.pity || 0, style: 'width:50px', title: 'After this many rolls without gear, the next roll gives gear (0 = off)', onchange: (e) => setT((x) => { x.pity = Math.max(0, +e.target.value || 0); }) })));
    }
    const tb = h('table', {}, h('tr', {}, h('th', {}, 'Gives'), h('th', {}, 'Weight'), h('th', {}, 'Count'), h('th', {}, '')));
    (t.entries || []).forEach((en, j) => {
      const setE = (fn) => edit((r) => fn(r.loot[S.table].entries[j]), 'Edit loot entry');
      tb.append(h('tr', {}, h('td', {}, own ? h('input', { value: en.give, style: 'width:170px', title: 'Item id, sparks, xp, nothing, gear:@any, gear:@<franchise>, gear:<weapon>, wear:@hat / @boots / @charm / @outfit / @any, table:<name>', onchange: (e) => setE((x) => { x.give = e.target.value.trim(); }) }) : giveLabel(en.give)),
        h('td', {}, own ? h('input', { type: 'number', min: 0, value: en.w, style: 'width:56px', onchange: (e) => setE((x) => { x.w = Math.max(0, +e.target.value || 0); }) }) : String(en.w)),
        h('td', {}, own ? h('input', { value: (en.n || [1, 1]).join('-'), style: 'width:56px', onchange: (e) => setE((x) => { const m = String(e.target.value).split('-').map((v) => Math.max(1, +v || 1)); x.n = [m[0], m[1] ?? m[0]]; }) }) : (en.n || [1, 1]).join('-')),
        h('td', {}, own ? h('button', { class: 'del', onclick: () => edit((r) => r.loot[S.table].entries.splice(j, 1), 'Delete loot entry') }, '✕') : '')));
    });
    main.append(tb);
    const row = h('div', { class: 'rpe-row' });
    if (own) row.append(h('button', { onclick: () => edit((r) => r.loot[S.table].entries.push({ give: 'heart_tonic', w: 10, n: [1, 1] }), 'Add loot entry') }, '+ Entry'), h('button', { class: 'del', onclick: () => edit((r) => { delete r.loot[S.table]; S.table = null; }, 'Delete loot table') }, 'Delete table'));
    else row.append(h('button', { onclick: () => edit((r) => { const n = S.table + '_mine'; (r.loot ||= {})[n] = { ...clone(BUILTIN_LOOT[S.table]), label: (BUILTIN_LOOT[S.table].label || S.table) + ' (mine)' }; S.table = n; }, 'Copy loot table') }, 'Copy to my tables'));
    row.append(h('button', { onclick: () => { S.preview = previewTable(S.table, getRpg(ed), 100, (Date.now() & 0xffff) | 1); render(); } }, '🎲 Roll 100 times'));
    main.append(row);
    if (S.preview) {
      const rows = Object.entries(S.preview).sort((a, b) => b[1] - a[1]); const max = Math.max(1, ...rows.map((r) => r[1]));
      main.append(h('div', { class: 'rpe-card' }, h('div', { class: 'say' }, '100 rolls gave:'), ...rows.map(([k, v]) => h('div', { class: 'rpe-row' }, h('span', { style: 'width:170px' }, giveLabel(k)), h('span', { class: 'rpe-bar', style: `width:${Math.round(160 * v / max)}px` }), h('span', {}, String(v))))));
    }
    return h('div', { class: 'rpe-cols' }, list, main);
  }
  // ---------------------------------------------------------------- settings
  function settingsTab() {
    const rpg = read(); const set = (k, v) => edit((r) => { if (v === undefined) delete r[k]; else r[k] = v; }, 'RPG settings');
    const game = !campaign && window.__tbGameBoard?.editingLevel?.() && window.__tbGameBoard.currentGame();
    const defaults = rpgDefaults(game);
    const reset = (k, label) => {
      const action = game ? 'Use game default' : 'Reset';
      return h('button', { disabled: rpg[k] === undefined, 'aria-label': action + ' for ' + label, onclick: () => set(k, undefined) }, action);
    };
    const val = (k, d) => rpg[k] ?? defaults?.[k] ?? d;
    const num = (k, label, d, min, max, step, tip) => h('div', { class: 'rpe-row' }, h('label', { title: tip }, label), h('input', { type: 'number', min, max, step, value: val(k, d), style: 'width:70px', title: tip, 'aria-label': label, onchange: (e) => set(k, e.target.value === '' ? undefined : Math.max(min, Math.min(max, step === 1 ? Math.round(+e.target.value) : +e.target.value))) }), reset(k,label), h('span', { class: 'rpe-tip' }, tip));
    const chk = (k, label, d, tip) => h('div', { class: 'rpe-row' }, h('label', {}, h('input', { type: 'checkbox', checked: val(k, d) || null, onchange: (e) => set(k, e.target.checked) }), ' ' + label), reset(k,label), h('span', { class: 'rpe-tip' }, tip));
    const lv = val('enemyLevel', 'auto');
    return h('div', { class: 'rpe-main' },
      h('div', { class: 'rpe-tip' }, campaign ? 'Game defaults apply wherever RPG is active. Level settings take priority. Starting values affect new heroes.' : 'RPG adds enemy levels, hero stats, a bag, quests and the journal. Reset a setting to inherit its default.'),
      h('div', { class: 'rpe-row' }, h('label', {}, 'Enemy levels'), h('select', { 'aria-label': 'Enemy levels', onchange: (e) => set('enemyLevel', e.target.value === 'auto' ? 'auto' : +e.target.value) }, ...['auto', ...Array.from({ length: LEVEL_CAP }, (_, i) => String(i + 1))].map((v) => { const o = h('option', { value: v }, v === 'auto' ? 'Follow the hero' : 'Level ' + v); if (String(lv) === v) o.selected = true; return o; })), reset('enemyLevel','Enemy levels'), h('span', { class: 'rpe-tip' }, 'Enemies without their own level. Level Zones and each enemy\'s RPG section override it.')),
      num('spread', 'Spread', 1, 0, 5, 1, 'Random levels above or below the hero when following their level'),
      num('cap', 'Level cap', LEVEL_CAP, 5, LEVEL_CAP, 1, 'Highest hero level'),
      num('startLevel', 'Start level', 1, 1, LEVEL_CAP, 1, 'New heroes start here, up to the level cap'), num('startPoints', 'Start points', 0, 0, 40, 1, 'Free stat points to spend at the start'),
      num('startSkillPoints', 'Start skill points', 0, 0, 40, 1, 'Free skill points for a new hero'),
      num('xpRate', 'XP rate', 1, 0.1, 10, 0.1, 'Multiplies every XP gain'), num('lootRate', 'Loot rate', 1, 0, 5, 0.1, 'Chance an enemy drops anything (1 = normal)'),
      ...advancementEditor({h,state:S,expandable,edit,render,defaults,draft:rpg,balance:campaign?.balance||playBalance(ed?.store?.getLevel()?.ext?.balance,game)}),
      chk('damageNumbers', 'Damage numbers', true, 'Numbers pop off every hit'), chk('badges', 'Enemy level badges', true, 'Small level tags over nearby foes'), chk('beams', 'Rarity beams', true, 'Rare drops shine a coloured beam'),
      chk('map', 'Map screen', true, 'Show the journal map and fast travel destinations'), chk('fog', 'Fog of war', true, 'The map uncovers as you explore'), chk('minimap', 'Minimap', false, 'A small map in the corner while playing'));
  }
  render();
  if (!campaign) try { ed.store.on?.('ext', () => { if (!root.contains(document.activeElement)) render(); }); ed.store.on?.('reset', () => render()); } catch (e) {}
  return { render, root };
}
function giveLabel(g) {
  g = String(g || ''); if (g === 'sparks') return 'Sparks'; if (g === 'xp') return 'XP'; if (g === 'nothing') return 'Nothing';
  if (g.startsWith('gear:@')) return 'Weapon (' + g.slice(6) + ')'; if (g.startsWith('gear (')) return 'Gear ' + g.slice(5); if (g.startsWith('gear:')) return 'Weapon: ' + g.slice(5).replace(/_/g, ' ');
  if (g.startsWith('wear:@')) return 'Wearable (' + g.slice(6) + ')'; if (g.startsWith('wear:')) return 'Wearable: ' + g.slice(5).replace(/_/g, ' ');
  if (g.startsWith('table:')) return 'Roll ' + (BUILTIN_LOOT[g.slice(6)]?.label || g.slice(6));
  return itemInfo(g)?.label || g.replace(/_/g, ' ');
}

// ------------------------------------------------------------------ enemy prop section ($lvl / $rank / $loot)
export function enemySummary(pctx) { const l = pctx.values('$lvl')[0], r = pctx.values('$rank')[0]; return [l ? 'Level ' + l : 'Level: area', r && r !== 'normal' ? r : ''].filter(Boolean).join(' · '); }
export function renderEnemySection(el, pctx) {
  ensureCss(); el.textContent = '';
  const box = h('div', { class: 'rpe', style: 'min-width:0;gap:6px' });
  const v = (k) => pctx.values(k)[0];
  box.append(h('div',{class:'rpe-tip'},'Setting a level, special rank or loot table enables RPG combat for this level. Use 0 to follow Level Zones or RPG settings.'));
  const lvl=clampEnemy(v('$lvl')),rank=v('$rank');
  function clampEnemy(n){return Math.max(0,Math.min(LEVEL_CAP,Math.round(+n||0)))}
  if (lvl) {
    const game = window.__tbGameBoard?.editingLevel?.() && window.__tbGameBoard.currentGame();
    const tune = playBalance(pctx.ed?.store?.getExt?.()?.balance,game);
    const scales = (rank ? [rank] : ['normal','elite','boss']).map(k => k + ' × ' + enemyHealthScale(lvl,k,tune).toFixed(2));
    box.append(h('div', { class:'rpe-tip' }, 'Base HP before rounding by rank · ' + scales.join(', ') +
      '. Damage × ' + enemyDamageScale(lvl,tune).toFixed(2) + ' before defence.'));
  }
  box.append(h('div', { class: 'rpe-row' }, h('label', {}, 'Level'), h('input', { type: 'number', min: 0, max: LEVEL_CAP, 'aria-label':'Enemy level', value: v('$lvl') || 0, style: 'width:64px', title: '0 = the level band or a Level Zone decides', onchange: (e) => pctx.set('$lvl', clampEnemy(e.target.value) || undefined, 'Enemy level') }), h('span', { class: 'rpe-tip' }, '0 = area level')));
  box.append(h('div', { class: 'rpe-row' }, h('label', {}, 'Rank'), h('select', { 'aria-label':'Rank', onchange: (e) => pctx.set('$rank', e.target.value || undefined, 'Enemy rank') },
    ...[['', 'Automatic (part or zone)'], ['normal', 'Normal'], ['elite', 'Elite (×2.2 HP, better loot)'], ['boss', 'Boss (×1.5 HP, big loot)']]
      .map(([id, l]) => { const o = h('option', { value: id }, l); if ((rank || '') === id) o.selected = true; return o; }))));
  const tables = listTables(pctx.ed?.store?.getExt?.().rpg || {});
  box.append(h('div', { class: 'rpe-row' }, h('label', {}, 'Loot'), h('select', { 'aria-label':'Enemy loot', onchange: (e) => pctx.set('$loot', e.target.value || undefined, 'Enemy loot') }, h('option', { value: '' }, 'Franchise table'), ...tables.map((n) => { const o = h('option', { value: n }, BUILTIN_LOOT[n]?.label || n); if (v('$loot') === n) o.selected = true; return o; }))));
  el.append(box);
}
