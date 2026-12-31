// Lad's wardrobe: one window for everything about his clothes. Opened from the Lad piece and from Level settings.
//
//   openWardrobeMenu(ed, { scope: 'level' | 'game', tab: 'here' | 'outfits' | 'change' | 'effects' })
//
//   Here      what he has on when this level begins (kept on the Lad piece)
//   Outfits   whole looks that may bring weapons, spells and effects: a knight, a disguise, a class to choose
//   Changing  when he can change, what he can choose from, what he owns from the start
//   Effects   whether clothes change how he plays, and what each piece does
// The record is settings.wardrobe of a level or the options of a whole game (game/wardrobeRecord.js); the level's word wins, and outfits
// and clothes of both join.
import './wardrobe.css';
import { h } from '../dom.js';
import { heroWords, heroOf } from '../heroWords.js';
import { icon } from '../icons.js';
import { slotIcon } from './slotIcons.js';
import { Batch, PatchParts, SetSettings } from '../History.js';
import { currentGame, editingLevel, editGame } from '../game/GameBoard.js';
import { mainArea, giveGame } from '../../game/forPlay.js';
import { mergeWardrobe, cleanWardrobe, clothesKey, clothesHere, whenHere, WHEN, FROM } from '../../game/wardrobeRecord.js';
import { sliceList } from '../../successor/curation.js';
import * as API from '../../systems/api.js';
import { SLOTS, ownOf, wardrobeOf, garmentOf, cleanWear } from '../../play/player/ladwear.js';
import { statsOf } from '../../core/stats.js';
import { nameStats, effectIds, effectKind, effectText } from '../../play/effects.js';
import { healthOf } from '../../core/health.js';
import { inForce as settingsHere } from '../SystemsDisplays.js';
import { ladView, picture } from '../../ui/ladView.js';
import { SLOT_NAMES } from '../../ui/hud/wardrobe.js';

const TABS = [['here', 'What he wears here', 'costume'], ['outfits', 'Outfits', 'star'], ['change', 'Changing clothes', 'sliders'], ['effects', 'What clothes do', 'sparkle']];
const WHEN_SAYS = { auto: 'As soon as he owns something to change into, a shirt button appears. Until then nothing shows.', any: 'The shirt button is there from the start.', rooms: 'He has to stand in a Changing Room.', events: 'Only when a rule opens the wardrobe, such as \u201cchoose your class\u201d after a tutorial.', never: 'He keeps on what he starts with. Rules can still dress him.' };
const FROM_SAYS = { found: 'Clothes he found or was given, and outfits he owns every piece of.', outfits: 'The outfits you made, each as a whole.', all: 'Every piece of clothing there is, in any colour.' };
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null), clone = (v) => (v === undefined ? undefined : structuredClone(v));
const inGame = () => (currentGame() && editingLevel() ? currentGame() : null);
export const wardrobeBelow = (level) => mergeWardrobe(inGame()?.options?.wardrobe, mainArea(level)?.settings?.wardrobe);
// what the game's other levels offer: a changing room, a rule that opens the wardrobe
const gameWays = () => (inGame() ? giveGame({}, inGame()).ext.gameWays : null);
const inForce = (level) => mergeWardrobe(wardrobeBelow(level), level.settings?.wardrobe);
export const wardrobeWhen = (level) => whenHere(inForce(level), level, gameWays());
export function wardrobeSummary(level) {
  const w = inForce(level), n = Object.keys(w.outfits || {}).length;
  return [WHEN[whenHere(w, level, gameWays())], n ? `${n} outfit${n === 1 ? '' : 's'}` : '', w.effects ? 'clothes have effects' : ''].filter(Boolean).join(' \u00b7 ');
}

export function openWardrobeMenu(ed, opts = {}) {
  const W = heroWords(ed.store.getLevel()), who = heroOf(ed.store.getLevel()), OWN = ownOf(who), clothes = (slot) => wardrobeOf(slot, who);
  const U = { scope: opts.scope === 'game' && inGame() ? 'game' : 'level', tab: opts.tab || 'here', slot: 'hat', outfit: null, key: null, done: [], undone: [] };
  const root = h('div', { class: 'we-root' }), foot = h('div', { class: 'we-foot' }), cv = h('canvas', {}), stage = h('div', { class: 'we-lad' }, cv), page = h('div', { class: 'we-page' }); let view = null, open = true, shown = '';
  const level = () => ed.store.getLevel(), lad = () => level().parts.find((p) => p.type === 'start');
  let own, below, eff; const read = () => { own = (U.scope === 'game' ? inGame()?.options?.wardrobe : level().settings.wardrobe) || {}; below = U.scope === 'game' ? {} : wardrobeBelow(level()); eff = mergeWardrobe(below, own); }; read();

  // ---- writing: every change is one undo step
  function step(label, go, back) { go(); U.done.push({ label, undo: back, redo: go }); U.undone.length = 0; read(); draw(); }
  function write(next, label, wearOf = null) { // wearOf: an outfit whose clothes changed; a Lad piece that starts in it shows the new ones
    next = cleanWardrobe(next) || undefined; if (same(next, cleanWardrobe(own))) return draw();
    if (U.scope === 'game') { const was = clone(inGame().options?.wardrobe), put = (v) => () => editGame(label, (g) => { g.options ||= {}; if (v) g.options.wardrobe = clone(v); else delete g.options.wardrobe; }); return step(label, put(next), put(was)); }
    const lie = wearOf ? level().parts.filter((x) => x.props?.gives === 'outfit:' + wearOf) : [];
    const ops = [new SetSettings({ wardrobe: clone(level().settings.wardrobe) }, { wardrobe: next })], p = lad();
    if (wearOf && p?.props?.outfit === wearOf) ops.push(new PatchParts([{ id: p.id, patch: { props: p.props } }], [{ id: p.id, patch: { props: { ...p.props, wear: clone(next?.outfits?.[wearOf]?.wear), outfit: next?.outfits?.[wearOf] ? wearOf : undefined } } }], label));
    if (lie.length) ops.push(new PatchParts(lie.map((x) => ({ id: x.id, patch: { props: x.props } })), lie.map((x) => ({ id: x.id, patch: { props: { ...x.props, dress: clone(next?.outfits?.[wearOf]?.wear) } } })), label));
    step(label, () => ed.history.push(new Batch(ops, label)), () => ed.undo());
    U.done.at(-1).redo = () => ed.redo();
  }
  function wearHere(wear, outfit, label) {
    const p = lad(); if (!p) return; const props = { ...p.props }; if (wear) props.wear = wear; else delete props.wear; if (outfit) props.outfit = outfit; else delete props.outfit; if (same(p.props, props)) return;
    step(label, () => ed.history.push(new PatchParts([{ id: p.id, patch: { props: p.props || {} } }], [{ id: p.id, patch: { props } }], label)), () => ed.undo()); U.done.at(-1).redo = () => ed.redo();
  }
  const undo = () => { const s = U.done.pop(); if (s) { s.undo(); U.undone.push(s); read(); draw(); } }, redo = () => { const s = U.undone.pop(); if (s) { s.redo(); U.done.push(s); read(); draw(); } };
  const setKey = (k, v, label) => write({ ...own, [k]: same(v, below[k]) ? undefined : v }, label);

  // ---- pieces of the pages
  const note = (...t) => h('p', { class: 'we-note' }, ...t), head = (t, ...x) => h('h3', {}, t, ...x);
  const tile = (label, on, wear, slot, click, o = {}) => { const c = h('canvas', {}), b = h('button', { class: 'we-tile' + (on ? ' on' : ''), 'aria-pressed': String(!!on), onclick: click }, c, h('span', {}, label), o.badge ? h('small', {}, o.badge) : null); queueMicrotask(() => picture(c, wear, slot, o.gear, heroOf(level()))); return b; };
  const toggle = (on, label, says, fn) => h('label', { class: 'we-tog' }, h('input', { type: 'checkbox', checked: on, onchange: (e) => fn(e.target.checked) }), h('span', {}, h('b', {}, label), says ? h('small', {}, says) : null));
  const choices = (field, names, says, now, off = {}) => h('div', { class: 'we-radios', role: 'radiogroup' }, Object.entries(names).map(([v, label]) => h('button', { role: 'radio', 'aria-checked': String(now === v), class: now === v ? 'on' : '', disabled: !!off[v], onclick: () => setKey(field, v, label) }, h('b', {}, W(label)), h('small', {}, off[v] || W(says[v])))));
  // what a set of clothes says for one slot: an own piece, another piece, nothing
  function dresser(wear, set) {
    const now = wear[U.slot], cur = now === undefined ? OWN[U.slot]?.[0] : now?.[0], g = garmentOf(U.slot, cur), name = SLOT_NAMES[U.slot];
    const put = (v, label) => { const n = { ...wear }; if (v === undefined) delete n[U.slot]; else n[U.slot] = v; set(cleanWear(n) || {}, label); };
    const colour = (c, i) => { const list = g.colours.map((d, j) => (Array.isArray(now?.[1]) ? now[1][j] : j === 0 ? now?.[1] : null) || null); list[i] = c; put([cur, list.some((x, j) => j > 0 && x) ? list : list[0]], g.label + ' colour'); };
    return h('div', { class: 'we-dress' }, h('div', { class: 'we-slots', role: 'tablist' }, SLOTS.filter((s) => Object.keys(clothes(s)).length).map((s) => h('button', { role: 'tab', 'aria-selected': String(s === U.slot), 'data-slot': s, class: s === U.slot ? 'on' : '', 'data-tip': SLOT_NAMES[s], 'aria-label': SLOT_NAMES[s], html: slotIcon(s, 24), onclick: () => { U.slot = s; view?.turn(s === 'back' ? Math.PI + 0.5 : 0.35); draw(); } }))),
      g ? h('div', { class: 'we-cols' }, h('b', {}, g.label), g.colours.map((d, i) => { const v = (Array.isArray(now?.[1]) ? now[1][i] : i === 0 ? now?.[1] : null) || d; return h('input', { type: 'color', value: v, 'aria-label': `${g.label}, colour ${i + 1}`, onchange: (e) => colour(e.target.value, i) }); }), now?.[1] ? h('button', { class: 'we-link', onclick: () => put(cur === OWN[U.slot]?.[0] ? undefined : [cur], g.label + ' colour') }, 'Usual colours') : null) : h('div', { class: 'we-cols' }, h('b', {}, `${name}: nothing`)),
      h('div', { class: 'we-tiles', 'data-keep': 'tiles' }, tile('Nothing', !cur, { [U.slot]: null }, U.slot, () => put(OWN[U.slot] ? null : undefined, name + ': nothing')),
        Object.entries(clothes(U.slot)).map(([id, x]) => tile(x.label, id === cur, { [U.slot]: id === cur && now ? now : [id] }, U.slot, () => put(id === OWN[U.slot]?.[0] ? undefined : [id], x.label)))));
  }
  function effectList(list, set) {
    nameStats(statsOf(U.scope === 'game' ? inGame()?.options : settingsHere(level())).list);
    const l = list || [], free = effectIds().filter((k) => !l.some((e) => e.id === k)), put = (i, v) => set(v === null ? l.filter((_, j) => j !== i) : l.map((e, j) => (j === i ? { ...e, value: v } : e)));
    return h('div', { class: 'we-fx' }, l.map((e, i) => { const k = effectKind(e.id); if (!k) return null; return h('div', { class: 'we-fxrow' }, h('b', {}, k.label), k.kind === 'switch' ? h('span', {}, 'on') : h('span', { class: 'n' }, h('input', { type: 'number', min: k.min, max: k.max, step: k.step, value: e.value, 'aria-label': k.label, onchange: (ev) => { const v = Math.min(k.max, Math.max(k.min, +ev.target.value || 0)); put(i, v || null); } }), k.kind === 'percent' ? '%' : ''), h('button', { class: 'we-x', 'aria-label': 'Remove ' + k.label, html: icon('close', 14), onclick: () => put(i, null) })); }),
      l.length ? h('p', { class: 'we-says' }, W('Lad ') + effectText(l, healthOf(U.scope === 'game' ? inGame()?.options : settingsHere(level()))).replace(/^\+/, 'has +') + '.') : null, l.map((e) => effectKind(e.id)?.note).filter(Boolean).map((t) => note(t)),
      free.length ? h('select', { class: 'tb-select', 'aria-label': 'Add an effect', onchange: (e) => { const k = e.target.value; if (k) set([...l, { id: k, value: effectKind(k).d ?? 1 }]); } }, h('option', { value: '' }, '+ Add an effect\u2026'), free.map((k) => h('option', { value: k }, effectKind(k).label))) : null);
  }
  const picks = (ids, recs, get, empty, add, max, set) => h('div', { class: 'we-picks' }, ids.length ? ids.map((id, i) => h('span', { class: 'we-chip' }, get(id)?.label || id, h('button', { 'aria-label': 'Remove ' + (get(id)?.label || id), html: icon('close', 12), onclick: () => set(ids.filter((_, j) => j !== i)) }))) : h('small', {}, empty),
    ids.length < max ? h('select', { class: 'tb-select', 'aria-label': add, onchange: (e) => { if (e.target.value) set([...ids, e.target.value]); } }, h('option', { value: '' }, '+ ' + add + '\u2026'), recs.filter((r) => !ids.includes(r.id)).sort((a, b) => a.label.localeCompare(b.label)).map((r) => h('option', { value: r.id }, r.label))) : null);
  const fromGame = (id) => U.scope !== 'game' && !own.outfits?.[id] && !!below.outfits?.[id];

  // ---- the four pages
  const PAGES = {
    here() {
      const p = lad(); if (!p) return [note(W('There is no Lad in this level yet. Place him first (Characters, Lad).'))];
      const wear = p.props?.wear, outs = Object.entries(eff.outfits || {});
      return [h('div', { class: 'we-pair' }, h('button', { class: wear ? '' : 'on', 'aria-pressed': String(!wear), onclick: () => wearHere(null, null, W('Lad keeps his clothes')) }, h('b', {}, W('What he had on')), h('small', {}, W('He walks in wearing what he wore in the level before. In the first level: his own clothes.'))),
        h('button', { class: wear ? 'on' : '', 'aria-pressed': String(!!wear), onclick: () => { if (!wear) wearHere({ hat: ['bobble'] }, null, W('Lad dresses for this level')); } }, h('b', {}, W('Dress him for this level')), h('small', {}, W('Every time this level begins he wears what you choose here.')))),
      wear && outs.length ? h('div', { class: 'we-row' }, h('label', {}, 'One of your outfits'), h('select', { class: 'tb-select', 'aria-label': 'One of your outfits', onchange: (e) => { const o = eff.outfits[e.target.value]; wearHere(o ? cleanWear(o.wear) || { hat: ['bobble'] } : wear, o ? e.target.value : null, o ? o.name : W('His own mix')); } }, h('option', { value: '' }, W('His own mix')), outs.map(([id, o]) => h('option', { value: id, selected: p.props.outfit === id }, o.name)))) : null,
      wear ? dresser(wear, (w, l) => wearHere(Object.keys(w).length ? w : { hat: ['bobble'] }, null, l)) : null];
    },
    outfits() {
      const all = Object.entries(eff.outfits || {}); if (!eff.outfits?.[U.outfit]) U.outfit = all[0]?.[0] || null; const id = U.outfit, o = id && eff.outfits[id];
      const put = (patch, label) => write({ ...own, outfits: { ...own.outfits, [id]: { ...o, ...patch } } }, label, id), used = new Set(all.map(([k]) => k));
      const add = () => { let n = 1; while (used.has('outfit' + n)) n++; U.outfit = 'outfit' + n; write({ ...own, outfits: { ...own.outfits, ['outfit' + n]: { name: 'Outfit ' + n, wear: {} } } }, 'New outfit'); };
      const drop = () => { const outs = { ...own.outfits }; if (below.outfits?.[id]) outs[id] = null; else delete outs[id]; write({ ...own, outfits: outs }, 'Remove ' + o.name, id); };
      return [h('div', { class: 'we-outs' }, all.map(([k, x]) => tile(x.name, k === id, cleanWear(x.wear), null, () => { U.outfit = k; draw(); }, { gear: x.gear, badge: fromGame(k) ? 'Whole game' : null })), h('button', { class: 'we-tile add', onclick: add }, h('i', { html: icon('plus', 30) }), h('span', {}, 'New outfit'))),
        !o ? note('An outfit is a whole look. It can bring a weapon, a back item and spells, which come and go with it, so three outfits make three classes to choose from.') : null,
        o ? h('div', { class: 'we-name' }, h('input', { type: 'text', value: o.name, maxlength: 40, 'aria-label': 'Name of the outfit', onchange: (e) => put({ name: e.target.value.trim() || 'Outfit' }, 'Rename outfit') }), h('button', { class: 'tb-act', onclick: drop, html: icon('trash', 15) + ' Remove' })) : null,
        o ? dresser(o.wear || {}, (w, l) => put({ wear: w }, l)) : null,
        o ? h('div', { class: 'we-brings' }, head('Weapons, tools and back item'), picks(o.gear || [], sliceList('weapon', API.allWeapons(), o.gear?.[0]), API.getWeapon, W('None: he keeps what he holds.'), 'Add a weapon', 4, (g) => put({ gear: g }, 'Weapons of ' + o.name)),
          o.gear?.length ? toggle(!!o.once, W('Give them once, and he keeps them'), W('Otherwise they leave when he takes the outfit off.'), (v) => put({ once: v || undefined }, 'Weapons of ' + o.name)) : null, o.gear?.length ? toggle(!!o.lock, W('He can\u2019t swap them away'), W('He holds the first one for as long as he wears this.'), (v) => put({ lock: v || undefined }, 'Weapons of ' + o.name)) : null,
          head('Spells'), picks(o.spells || [], sliceList('spell', API.allSpells(), o.spells?.[0]), API.getSpell, 'None.', 'Add a spell', 5, (s) => put({ spells: s }, 'Spells of ' + o.name)),
          head('Effects of the whole outfit'), eff.effects ? null : note('Effects are off, so these do nothing yet. ', h('button', { class: 'we-link', onclick: () => setKey('effects', true, 'Clothes have effects') }, 'Turn them on')), effectList(o.effects, (l) => put({ effects: l }, 'Effects of ' + o.name))) : null];
    },
    change() {
      const lies = U.scope === 'level' ? clothesHere(level()) : null, when = lies ? whenHere(eff, level(), gameWays()) : eff.when || 'auto', owns = new Set(eff.owns || []), mine = new Set(own.owns || []);
      const flip = (k) => { const n = new Set(mine); if (n.has(k)) n.delete(k); else n.add(k); write({ ...own, owns: [...n] }, W('What he owns')); };
      return [lies && eff.when && when !== eff.when ? note(`There are clothes to find in this level${{ rooms: ', but no Changing Room in the game', events: ', but no rule opens the wardrobe' }[eff.when] || ''}, so \u201c${WHEN[eff.when]}\u201d gives way to \u201c${WHEN[when]}\u201d here.`) : null, head(W('When can he change?')), choices('when', WHEN, WHEN_SAYS, when, lies ? { never: W('Not possible here: there are clothes to find, and he needs a way to put them on.') } : {}), head(W('What can he choose from?')), choices('from', FROM, FROM_SAYS, eff.from || 'found'),
        head(W('What does he own from the start?')), note(W('His own clothes are always his. Click to give him more.')),
        h('div', { class: 'we-tiles small' }, Object.entries(eff.outfits || {}).map(([k, o]) => { const key = 'outfit:' + k; return tile(o.name, owns.has(key), cleanWear(o.wear), null, () => flip(key), { gear: o.gear }); }), SLOTS.flatMap((s) => Object.entries(clothes(s)).filter(([id]) => id !== OWN[s]?.[0]).map(([id, g]) => tile(g.label, owns.has(s + ':' + id), { [s]: [id] }, s, () => flip(s + ':' + id), { badge: owns.has(s + ':' + id) && !mine.has(s + ':' + id) ? 'Whole game' : null }))))];
    },
    effects() {
      const all = SLOTS.flatMap((s) => Object.entries(clothes(s)).map(([id, g]) => [s, id, g, clothesKey(s, id)])), set = eff.clothes || {}, cur = all.find((x) => x[3] === U.key) || null;
      const put = (l) => { const c = { ...own.clothes }; if (l.length) c[U.key] = l; else if (below.clothes?.[U.key]) c[U.key] = null; else delete c[U.key]; write({ ...own, clothes: c }, cur[2].label + ': what it does'); };
      return [toggle(!!eff.effects, W('Clothes change how he plays'), 'Off: clothes are only for looks.', (v) => setKey('effects', v, v ? 'Clothes have effects' : 'Clothes are only for looks')),
        eff.effects ? null : note('You can already set what each piece does. It starts working when you turn this on.'),
        cur ? h('div', { class: 'we-brings', 'data-key': U.key }, head(cur[2].label), effectList(set[U.key], put)) : note('Choose a piece to say what it does.'),
        h('div', { class: 'we-tiles small', 'data-keep': 'fx' }, [...all].sort((a, b) => !!set[b[3]] - !!set[a[3]]).map(([s, id, g, key]) => tile(g.label, key === U.key, { [s]: [id] }, s, () => { U.key = key; draw(); }, { badge: set[key]?.length ? effectText(set[key]) : null })))];
    },
  };
  function draw() {
    if (!open) return; if (U.scope === 'game' && U.tab === 'here') U.tab = 'outfits'; const g = inGame(), keep = {}; page.querySelectorAll('[data-keep]').forEach((el) => { keep[el.dataset.keep] = el.scrollTop; }); const top = page.scrollTop, was = page.dataset.tab, focus = document.activeElement?.getAttribute?.('aria-label');
    const act = (label, ico, fn, list) => h('button', { class: 'tb-act', disabled: !list.length, 'data-tip': list.length ? `${label}: ${list.at(-1).label}` : null, onclick: fn, html: icon(ico, 16) + ' ' + label });
    page.dataset.tab = U.tab; page.replaceChildren(...PAGES[U.tab]().filter(Boolean));
    root.replaceChildren(stage, h('div', { class: 'we-main' }, g ? h('div', { class: 'we-scopes' }, [['game', 'Whole game'], ['level', 'This level']].map(([id, l]) => h('button', { class: U.scope === id ? 'on' : '', onclick: () => { U.scope = id; read(); draw(); } }, l)), h('small', {}, U.scope === 'game' ? `Every level of ${g.title || 'this game'} starts from this.` : 'Only in this level. Anything you leave alone follows the whole game.')) : null,
      h('div', { class: 'we-tabs', role: 'tablist' }, TABS.filter(([id]) => id !== 'here' || U.scope === 'level').map(([id, l, ico]) => h('button', { role: 'tab', 'aria-selected': String(U.tab === id), 'data-tab': id, class: U.tab === id ? 'on' : '', onclick: () => { U.tab = id; draw(); } }, h('span', { html: icon(ico, 17) }), W(l)))), page));
    page.scrollTop = was === U.tab ? top : 0; page.querySelectorAll('[data-keep]').forEach((el) => { if (keep[el.dataset.keep]) el.scrollTop = keep[el.dataset.keep]; }); if (focus && !root.contains(document.activeElement)) [...root.querySelectorAll('[aria-label]')].find((x) => x.getAttribute('aria-label') === focus)?.focus({ preventScroll: true });
    foot.replaceChildren(act('Undo', 'undo', undo, U.done), act('Redo', 'redo', redo, U.undone), h('span', { style: { flex: '1' } }), h('button', { class: 'tb-act primary', onclick: () => ed.ui.modal.close() }, 'Done'));
    const o = U.tab === 'outfits' && eff.outfits?.[U.outfit], p = lad()?.props || {}, wear = U.tab === 'effects' && U.key ? { [U.key.split(':')[0]]: [U.key.split(':')[1]] } : o ? cleanWear(o.wear) : cleanWear(p.wear), gear = o ? o.gear : U.tab === 'here' ? eff.outfits?.[p.outfit]?.gear : null, key = JSON.stringify([wear, gear]);
    view ||= ladView(cv, { who: heroOf(ed.store.getLevel()), features: p }); if (key !== shown) { view.wear(wear, gear); if (shown) view.hop(); shown = key; }
  }
  const onKey = (e) => { if (!(e.ctrlKey || e.metaKey) || (e.code !== 'KeyZ' && e.code !== 'KeyY') || e.target?.type === 'text') return; e.preventDefault(); e.stopImmediatePropagation(); if (e.code === 'KeyY' || e.shiftKey) redo(); else undo(); };
  addEventListener('keydown', onKey, true);
  ed.ui.modal.show({ title: W('Lad\u2019s wardrobe'), iconName: 'costume', color: '#ff8a3d', body: root, foot, size: 'we-modal', onClose: () => { open = false; removeEventListener('keydown', onKey, true); view?.stop(); try { ed.ui.schedulePanel(true); } catch (e) {} } });
  draw(); return { U, draw };
}
