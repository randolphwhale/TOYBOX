// Systems & displays in the editor (w's decisions 2, 3 and 4, 2026-12-23): one list of the game systems and on-screen displays a level
// uses, the same list for the whole game, the note that says which piece turned a system on, and the question before one enemy with a
// level would turn a level into an RPG. What each row means: game/systemsList.js. How it is stored: game/systemsRecord.js.
import { icon } from './icons.js';
import { h, roomySelect } from './dom.js';
import { Batch, PatchParts, SetExt, SetSettings } from './History.js';
import { SYSTEMS, SYSTEM, canStop } from '../game/systemsList.js';
import { neededIn, systemsIn, systemOfType } from '../game/systems.js';
import { cleanRows, dropLegacy, legacyRows, mergeRows } from '../game/systemsRecord.js';
import { belowOf, gameSettings, settingsOf } from '../game/forPlay.js';

// the game whose level is open in the editor, or null
export function openGame() {
  try { const b = globalThis.window?.__tbGameBoard, g = b?.currentGame?.(), id = b?.editingLevel?.(); return g && id && g.levels?.[id] ? g : null; } catch (e) { return null; }
}
// what is in force in the level or area open in the editor, and what it would be if it set nothing itself
export const inForce = (level) => settingsOf(level, gameSettings(openGame()));
export const beneath = (level) => belowOf(level, gameSettings(openGame()));
export const followsLevel = (level) => level?.settings?.inherit === 'level' && (level.ext?.atlas?.current || 'main') !== 'main';

// ------------------------------------------------------------------ writing one row
// patch: { on, show, first, enemies }; undefined gives that part back to the step below. The old switches move into the list on the way.
export function setRow(ed, id, patch, label) {
  const l = ed.store.getLevel(), own = mergeRows(legacyRows(l), l.settings?.systems), row = { ...own[id], ...patch };
  const rows = cleanRows({ ...own, [id]: row }), old = dropLegacy(l), s = { systems: Object.keys(rows).length ? rows : undefined, ...old.settings };
  const before = {}; for (const k in s) before[k] = l.settings[k];
  const judges = old.parts;
  ed.history.push(new Batch([
    judges.length ? new PatchParts(judges.map((p) => ({ id: p, patch: { props: { hud: false } } })), judges.map((p) => ({ id: p, patch: { props: { hud: undefined } } }))) : null,
    ...Object.entries(old.ext).map(([k, v]) => new SetExt(k, l.ext[k], v)),
    new SetSettings(before, s),
  ], label));
}
const same = (a, b) => (a ?? undefined) === (b ?? undefined);

// ------------------------------------------------------------------ the list
const TURNED_ON = 'you turned it on'; // systems.js: no piece asks for it
const SHOW = { stay: 'Stays on screen', matters: 'Only when it matters', hide: 'Hidden' };
const FIRST = { start: 'From the start', needed: 'When first needed', rule: 'When a rule shows it' };
const usualFirst = (s) => s.first || 'needed';
const COST = { mana: 'Mana', none: 'Nothing' }; // the row of spells: what a cast costs (stored as free: true / false)

const CSS = `
.sy-list{display:flex;flex-direction:column;gap:6px}
.sy-row{background:var(--soft);border-radius:12px;padding:7px 9px;display:grid;grid-template-columns:18px minmax(0,1fr) auto;gap:2px 8px;align-items:center;color:var(--ink)}
.sy-row.off{opacity:.8}.sy-row>svg,.sy-row .ic{width:18px;height:18px;color:var(--ink2);display:grid;place-items:center}
.sy-row b{font:800 13px var(--font);min-width:0}
.sy-row small{grid-column:2/4;font:700 11.5px/1.3 var(--font);color:var(--ink3);min-width:0}
.sy-opts{grid-column:1/4;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;margin-top:4px}
.sy-row small.sy-why{grid-column:1/4;margin-top:3px}.sy-row small.sy-warn{color:#b4232f}.sy-warn button{border:0;background:none;padding:0;font:inherit;color:#2453b8;text-decoration:underline;cursor:pointer}
.sy-opts.three{grid-template-columns:repeat(3,minmax(0,1fr))}
.sy-opts label{font:700 11px var(--font);color:var(--ink3);display:flex;flex-direction:column;gap:2px;min-width:0;width:auto!important}
.sy-opts.line{grid-template-columns:minmax(0,1fr);gap:4px}.sy-opts.line label{flex-direction:row;align-items:center;gap:6px}.sy-opts.line label>span{flex:none;width:74px}.sy-opts.line label select{flex:1 1 0!important;width:0!important}
.sy-opts.line.under label{flex-direction:column;align-items:stretch;gap:2px}.sy-opts.line.under label>span{width:auto}
.sy-opts.line .tb-roomy{flex:1 1 0}.sy-opts.line.under .tb-roomy{flex:none}.sy-opts .tb-roomy{min-height:28px;font-size:12px;padding:3px 24px 3px 8px}
.sy-opts select{width:100%;min-width:0;height:28px!important;flex:none;font-size:12px!important;padding:0 4px!important}
.sy-opts select:disabled{opacity:.45;cursor:not-allowed}
.sy-row .tb-x{width:24px;height:24px}
.sy-add{width:100%;margin:2px 0 6px;flex:none!important;height:34px}
.gb-field .sy-row{background:#f4f6fc}`;
function css() { if (!document.getElementById('sy-css')) { const s = document.createElement('style'); s.id = 'sy-css'; s.textContent = CSS; document.head.append(s); } }

const words = (r) => ({ ...r, ...(typeof r?.free === 'boolean' ? { free: r.free ? 'none' : 'mana' } : {}) }); // a row as its selects show it
// spec: { rows: own rows, base: rows of the steps below, baseName: 'game' | 'level' | null, why(id) -> text, ids: [system id],
//         needs(id) -> why Lad needs this display here, or '' (then Hidden can be chosen),
//         write(id, patch, label), remove?(id), wide: true = the list of a whole game, cls: class of the selects }
export function systemsList(spec) {
  css(); const list = h('div', { class: 'sy-list' });
  for (const id of spec.ids) {
    const s = SYSTEM[id]; if (!s) continue;
    const own = words(spec.rows[id]), base = words(spec.base?.[id]), now = { ...base, ...Object.fromEntries(Object.entries(own).filter(([, v]) => v != null)) };
    const running = now.on !== false, why = spec.why?.(id) || '';
    const pick = (key, value, label) => spec.write(id, { [key]: key === 'free' && value !== undefined ? value === 'none' : value }, s.label + ': ' + label);
    // as(value): how a stored value reads here (a Hidden that gives way reads as on screen)
    const select = (key, title, opts, usual, disabled, tip, as = (v) => v) => {
      const inherited = spec.baseName && `Same as ${spec.baseName} (${opts.find(([v]) => v === as(base[key] ?? usual))?.[1] || ''})`;
      const cur = as(own[key]) ?? (inherited ? '' : base[key] ?? usual);
      const el = h('select', { class: spec.cls || 'tb-select', disabled: !!disabled, 'aria-label': s.label + ': ' + title, 'data-row': id, 'data-key': key,
        onchange: (e) => { const v = e.target.value; pick(key, !v || (!inherited && v === usual) ? undefined : v, e.target.selectedOptions[0].textContent); } }, // the usual choice is not worth storing
      inherited ? h('option', { value: '', selected: cur === '' }, inherited) : null,
      opts.map(([v, l, bad]) => h('option', { value: v, selected: cur === v, disabled: !!bad }, l)));
      return h('label', { title: tip }, h('span', {}, title), spec.wide ? el : roomySelect(el));
    };
    // running: a level switches it off or on; a whole game says off, where pieces need it, or everywhere
    let run = null;
    if (spec.wide && canStop(s)) run = null;
    else if (canStop(s)) run = h('button', { class: 'tb-toggle' + (running ? ' on' : ''), 'aria-pressed': String(running), 'aria-label': s.label + ' running', 'data-row': id,
      'data-tip': s.label + (running ? ': running' : ': off'), 'data-sub': running ? (s.optional ? 'Turn off' : 'Turn off: its pieces stay as scenery') : 'Turn on', onclick: () => { const v = !running; pick('on', v === (base.on ?? true) && !needsOn(spec, id) ? undefined : v, v ? 'on' : 'off'); } });
    const x = spec.remove && Object.keys(own).length ? h('button', { class: spec.xCls || 'tb-x', 'data-tip': 'Remove from the list', 'aria-label': 'Remove ' + s.label, html: icon('trash', 14), onclick: () => spec.remove(id) }) : null;
    const note = !running ? (s.quiet || s.optional ? 'Off here.' : 'Off here: its pieces are scenery.') : why ? (why === TURNED_ON ? (own.on ? 'You turned it on.' : `On for the whole ${spec.baseName || 'game'}.`) : 'On because of ' + why) : s.blurb;
    const opts = []; let warn = null;
    if (spec.wide && canStop(s)) opts.push(select('on', 'Running', [['', s.optional ? 'Where a level or rule turns it on' : 'Where it is needed'], ...(s.kit || s.optional || s.id === 'stealth' ? [[true, 'In every level']] : []), [false, 'Off']].map(([v, l]) => [String(v), l]), '', false));
    if (s.el && !s.optional) {
      const none = !running;
      const need = running && !spec.wide ? spec.needs?.(id) || '' : '', made = now.show === 'never' && !!need; // made: hidden for good by a level from before the rule
      const shown = { ...SHOW, hide: spec.wide ? 'Hidden where not needed' : need ? 'Hidden (needed here)' : SHOW.hide };
      opts.push(select('show', 'Display', [...Object.entries(shown).map(([v, l]) => [v, l, v === 'hide' && !!need]), ...(made ? [['never', 'Hidden (as made)']] : [])], 'stay', none,
        `Only when it matters: ${s.matters}.`,
        (v) => (v === 'hide' && need ? 'stay' : v === 'never' && !made ? 'hide' : v)));
      const hidden = !need && /^(hide|never)$/.test(now.show || ''), asked = now.show === 'hide' && !!need;
      if (made) warn = h('small', { class: 'sy-why sy-warn' }, `Hidden, but ${need}. `, h('button', { type: 'button', 'data-fix': id, onclick: () => pick('show', base.show && base.show !== 'stay' ? 'stay' : undefined, SHOW.stay) }, 'Show it'));
      else if (asked) warn = h('small', { class: 'sy-why' }, `Set to Hidden, but on screen here because ${need}.`);
      else if (now.show === 'matters') warn = h('small', { class: 'sy-why' }, `Seen for a moment when ${s.matters}.`);
      opts.push(select('first', 'First appears', Object.entries(FIRST).map(([v, l]) => [v, l, v === 'start' && !s.early && s.first !== 'start']), usualFirst(s, now), none || hidden,
        s.early || s.first === 'start' ? 'When this display is first seen' : 'This one has nothing to show until it is needed'));
      if (!warn && s.startNote && !none && !hidden && (now.first ?? usualFirst(s, now)) === 'start') warn = h('small', { class: 'sy-why' }, s.startNote);
    }
    if (id === 'spells') opts.push(select('free', 'Spells cost', Object.entries(COST), 'mana', !running, 'Nothing: no mana, and Lad can cast again almost at once. Then the display can be hidden'));
    const el = h('div', { class: 'sy-row' + (running ? '' : ' off'), 'data-system': id }, h('span', { class: 'ic', html: icon(s.icon, 17) }), h('b', { 'data-tip': s.label, 'data-sub': s.blurb }, s.label), h('span', {}, run, x),
      s.alone && running && !why ? null : h('small', {}, note), opts.length ? h('div', { class: 'sy-opts' + (!spec.wide ? ' line' + (spec.baseName ? ' under' : '') : opts.length > 2 ? ' three' : '') }, opts) : null, warn);
    list.append(el);
  }
  const rest = SYSTEMS.filter((s) => !spec.ids.includes(s.id) && (spec.wide || s.kit || s.optional || s.id === 'stealth'));
  if (rest.length) list.append(h('select', { class: (spec.cls || 'tb-select') + ' sy-add', 'aria-label': 'Add a system', onchange: (e) => { const id = e.target.value; e.target.value = ''; if (id) spec.add(id); } },
    h('option', { value: '', selected: true }, '+ Add a system\u2026'), rest.map((s) => h('option', { value: s.id }, s.label))));
  return list;
}
// a system nobody's piece asks for only runs while its row says on
const needsOn = (spec, id) => !!spec.asked && !spec.asked(id);

const pieces = (ed, types) => {
  const names = [...new Set(types.map((t) => ed.def?.(t)?.label || t))];
  return names.length > 2 ? `${names[0]} and ${names.length - 1} other kinds of piece` : names.join(' and ');
};
export function levelList(ui, ed) {
  const level = ed.store.getLevel(), g = openGame(), settings = inForce(level), used = systemsIn({ ...level, settings }, g);
  const own = mergeRows(legacyRows(level), level.settings?.systems), base = beneath(level).systems || {}, needs = neededIn({ ...level, settings }, g);
  const ids = SYSTEMS.map((s) => s.id).filter((id) => used.has(id) || own[id]);
  const why = (id) => { const u = used.get(id); return u ? [u.types.length && !u.why ? pieces(ed, u.types) : u.types.length ? `${u.why} (${pieces(ed, u.types)})` : u.why].join('') : ''; };
  return h('div', {},
    systemsList({ ids, rows: own, base, baseName: followsLevel(level) ? 'level' : g ? 'game' : null, why, needs: (id) => needs.get(id) || '', asked: (id) => { const u = used.get(id); return !!u && u.why !== TURNED_ON; },
      write: (id, patch, label) => setRow(ed, id, patch, label), add: (id) => setRow(ed, id, { on: true }, SYSTEM[id].label + ': on') }),
    h('p', { class: 'tb-row-note', style: { marginLeft: 0, maxWidth: 'none', textAlign: 'left' } }, 'Placing a piece that needs a system adds its row. A display Lad needs can\u2019t be hidden: \u201cOnly when it matters\u201d keeps the screen clean. A rule can hide one for a while.'));
}
export function gameList(G, commit, cls) {
  const rows = G.options.systems || {}, ids = SYSTEMS.map((s) => s.id).filter((id) => rows[id] || SYSTEM[id].alone);
  const put = (next, label) => { const c = cleanRows(next); if (Object.keys(c).length) G.options.systems = c; else delete G.options.systems; commit(label); };
  return systemsList({ wide: true, cls: cls.select, xCls: cls.x, ids, rows: Object.fromEntries(Object.entries(rows).map(([k, r]) => [k, { ...r, on: r.on === undefined ? undefined : String(r.on) }])), base: {},
    write: (id, patch, label) => { if ('on' in patch) patch = { on: patch.on === 'true' ? true : patch.on === 'false' ? false : undefined }; const r = { ...rows[id], ...patch }; if (!Object.values(r).some((v) => v !== undefined)) r.show = 'stay'; put({ ...rows, [id]: r }, label); },
    remove: (id) => { const n = { ...rows }; delete n[id]; put(n, SYSTEM[id].label + ': back to normal'); },
    add: (id) => put({ ...rows, [id]: SYSTEM[id].optional ? { on: true } : { show: 'stay' } }, 'Add ' + SYSTEM[id].label) });
}

// ------------------------------------------------------------------ when a piece brings a system with it
export function watchSystems(ed) {
  const store = ed.store; let known = null, needed = new Set(), t = 0, asking = false;
  const needs = () => { const level = store.getLevel(); return neededIn({ ...level, settings: inForce(level) }, openGame()); };
  const now = () => { const level = store.getLevel(); return systemsIn({ ...level, settings: inForce(level) }, openGame()); };
  const learn = () => { try { known = new Set(now().keys()); needed = new Set(needs().keys()); } catch (e) { known = new Set(); needed = new Set(); } };
  const look = () => {
    t = 0; const level = store.getLevel(), used = now(), rows = inForce(level).systems || {}, before = known || new Set(); known = new Set(used.keys());
    if (ed.ui?.modal?.open) { known = before; later(600); return; }
    // a display hidden elsewhere, or until now, that Lad needs from here on
    const had = needed, need = needs(); needed = new Set(need.keys());
    for (const [id, why] of need) if (!had.has(id) && rows[id]?.show === 'hide') { ed.ui?.toast?.(`${why}, so \u201c${SYSTEM[id].label}\u201d is back on screen here.`, 'info', 5000); return; }
    for (const [id, u] of used) {
      if (before.has(id) || !u.types.length) continue;
      const s = SYSTEM[id], piece = ed.def?.(u.types[0])?.label || 'This piece';
      if (id === 'rpg' && u.why && rows.rpg?.enemies === undefined && rows.rpg?.on !== true && !asking) { ask(piece); continue; }
      if (rows[id]?.on === false) ed.ui?.toast?.(`${s.label} is off in this level, so ${piece} is only scenery. Turn it on in Systems & displays.`, 'info', 5000);
      else if (canStop(s)) ed.ui?.toast?.(`${piece} turned on ${s.label}. You can turn it off in Systems & displays.`, 'info', 4000);
    }
  };
  const later = (ms = 250) => { if (!t) t = setTimeout(() => { try { look(); } catch (e) { console.error('[systems] watch', e); } }, ms); };
  function ask(piece) {
    asking = true; let answered = false;
    const answer = (yes) => { if (answered) return; answered = true; asking = false; setRow(ed, 'rpg', { enemies: yes }, yes ? 'RPG on' : 'No RPG: more health only'); learn(); ed.ui.modal.close(); if (!yes) ed.ui.toast(`${piece} just gets more health.`, 'info', 2600); };
    ed.ui.modal.show({ title: 'Turn on RPG for this level?', iconName: 'backpack', color: '#8a5cf6', size: 'small',
      body: h('div', { class: 'tb-confirm' }, h('p', {}, `You gave ${piece} a level. RPG adds hero levels, stats, a bag and loot to the whole level. Without it, a level only gives an enemy more health.`)),
      foot: [h('button', { class: 'tb-act', onclick: () => answer(false) }, 'No, just more health'), h('button', { class: 'tb-act primary', onclick: () => answer(true) }, 'Turn on RPG')],
      onClose: () => answer(false) });
  }
  store.on('reset', () => { clearTimeout(t); t = 0; learn(); });
  for (const e of ['added', 'changed', 'ext']) store.on(e, () => later());
  store.on('removed', () => later()); store.on('settings', () => later());
  learn();
}
export { systemOfType };
