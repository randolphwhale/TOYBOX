// fx_share. The import flow: paste a code / link / file text, open a file or drop one anywhere, then a preview card (title, author,
// picture, counts, the franchises and kits it uses, size, warnings) with clear errors for damaged, cut-off or newer codes, conflict
// choices (copy / replace) and what to do with it: Play now, Open in the editor, Save to My levels, Add to a game, Add to My games,
// or take just one level out of a game.
//
// openImport({ text?, bytes?, fileName?, mode?: 'any'|'intoGame', target?: { gameTitle, worldName, onLevel(level, item) } }) -> dialog
import { h, icon, openDialog, shareToast, readClipboard, pickFile, readFileBytes, chip, plural } from './ui.js';
import { readShare, describe, ShareError } from '../../core/share/index.js';
import { getLevel as gameLevel, allLevelIds, levelStats, listGames } from '../../game/GameProject.js';
import { levelThumb } from '../../ui/library/thumb.js';
import * as lib from '../../ui/library/store.js';
import { playLevel, playGame, openLevelInEditor, openGameOnBoard, addLevelIntoGame, remixed, edRef, boardRef } from './actions.js';
import { hex } from '../../ui/game/common.js';

const ERR = {
  notToybox: ['Not a Toybox code', 'Toybox codes start with “TB2.” (older ones with “TB1.” or “TG1.”). Paste the whole code, a Toybox link, or open a .toybox file.'],
  truncated: ['The code is cut off', 'Long codes are easy to cut short when copying. Use the Copy button (or Copy in parts) where you got it, or share a file instead.'],
  corrupt: ['The code is damaged', 'Some letters are missing or changed. Copy it again from where you got it.'],
  checksum: ['The code is damaged', 'Its checksum does not match, so something changed on the way. Copy it again from where you got it.'],
  newer: ['Made with a newer Toybox', 'This was made by a newer version of Toybox. Reload Toybox to update it, then try again.'],
  tooBig: ['Too big to open', 'It would unpack to more than this browser tab can safely hold.'],
  missingPart: ['A part is missing', 'This code was sent in parts. Paste every part (in any order) into the box.'],
  noLevels: ['This game is empty', 'It has no levels in it.'],
  unsupported: ['Nothing to open', ''],
  wrongKind: ['Wrong kind of code', ''],
  empty: ['Nothing here yet', ''],
};
const reg = () => { try { return window.app?.editor?.registry || null; } catch (e) { return null; } };
export function registryRef() { return reg(); }

// cover picture for a preview: the shared picture, else the game's title backdrop / first level drawn as a map
export function coverFor(item) {
  if (item.meta?.cover) return item.meta.cover;
  if (item.kind === 'level') return levelThumb(item.level, { registry: reg(), key: 'imp:' + item.hash });
  const g = item.game; const id = g.titleScreen?.bg || g.worlds[0]?.hub || g.worlds[0]?.levels[0] || Object.keys(g.levels)[0];
  const l = id ? gameLevel(g, id) : null; return l ? levelThumb(l, { registry: reg(), key: 'impg:' + item.hash + id }) : '';
}
export function previewCard(item, d = describe(item, reg())) {
  const g = item.game; const ts = g?.titleScreen || {};
  const cover = coverFor(item);
  const coverEl = h('div', { class: 'tbs-cover', style: { backgroundImage: cover ? `url("${cover}")` : `linear-gradient(160deg, ${hex(ts.color2 ?? 0x9b6bff)}, #2a1846)` } },
    item.kind === 'game' && !item.meta?.cover ? h('div', { class: 'tbs-logo', style: { color: hex(ts.color ?? 0xffc61a) } }, ts.logo || g.title) : null);
  const kits = d.kits.map((k) => chip(k[0].toUpperCase() + k.slice(1) + ' kit', '', 'Turned on by this ' + item.kind));
  const frs = d.franchises.slice(0, 8).map((f) => chip(f.label, '', `${plural(f.n, 'part')} from this world: Toybox loads it when you play`));
  const made = (() => { try { return d.made ? new Date(d.made).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : ''; } catch (e) { return ''; } })();
  return h('div', { class: 'tbs-card' + (item.kind === 'game' ? ' game' : ''), 'data-kind': item.kind }, coverEl,
    h('div', { class: 'tbs-cinfo' },
      h('div', { class: 'tbs-row' }, chip(item.kind === 'game' ? 'Game' : 'Level', 'kind ' + item.kind), item.legacy ? chip('Older code', '', 'Made before share codes had a checksum: it still opens') : null, d.sizeText ? chip(d.sizeText) : null),
      h('h3', { class: 'tbs-ctitle' }, d.title || 'Untitled'),
      d.author || made ? h('div', { class: 'tbs-cby' }, [d.author ? 'by ' + d.author : '', made].filter(Boolean).join(' · ')) : null,
      item.meta?.note ? h('div', { class: 'tbs-clines' }, item.meta.note) : null,
      h('div', { class: 'tbs-clines' }, d.lines.join(' · ') || 'Empty'),
      frs.length || kits.length ? h('div', { class: 'tbs-chips', title: 'What it uses' }, ...frs, d.franchises.length > 8 ? chip(`+${d.franchises.length - 8} more`) : null, ...kits) : null));
}
function errorNote(e) {
  const code = e instanceof ShareError || e?.code ? e.code : 'corrupt';
  const [title, help] = ERR[code] || ERR.corrupt;
  let msg = String(e?.message || ''); if (msg.toLowerCase().startsWith(title.toLowerCase())) { msg = msg.slice(title.length).replace(/^[\s:.,]+/, ''); msg = msg ? msg[0].toUpperCase() + msg.slice(1) : ''; }
  return h('div', { class: 'tbs-note bad', 'data-err': code }, h('span', { html: icon('warn', 18) }),
    h('div', {}, h('b', {}, title + '. '), msg, help ? h('div', { class: 'tbs-hint', style: { color: 'inherit', opacity: 0.85 } }, help) : null));
}
function warnNote(list) {
  if (!list?.length) return null;
  return h('div', { class: 'tbs-note warn' }, h('span', { html: icon('info', 18) }), h('div', {}, h('b', {}, list.length === 1 ? 'One thing to know: ' : `${list.length} things to know:`),
    list.length === 1 ? list[0] : h('ul', {}, list.slice(0, 8).map((w) => h('li', {}, w)), list.length > 8 ? h('li', {}, `…and ${list.length - 8} more`) : null)));
}
const radio = (name, value, checked, title, sub) => h('label', { class: 'tbs-radio' }, h('input', { type: 'radio', name, value, checked: checked || null }), h('div', {}, title, sub ? h('small', {}, sub) : null));
const choiceOf = (wrap, name) => wrap.querySelector(`input[name="${name}"]:checked`)?.value;

export function openImport(o = {}) {
  const mode = o.mode || 'any';
  let seq = 0; let item = null;
  const paste = h('textarea', { class: 'tbs-paste', spellcheck: 'false', autofocus: true, 'aria-label': 'Code to import', placeholder: 'Paste a code (TB2.…), a Toybox link, the parts of a long code, or the text of a .toybox file…' });
  const status = h('div', { class: 'tbs-status' }); const result = h('div', { class: 'tbs-result' });
  const fileBtn = h('button', { class: 'tbs-btn', 'data-act': 'open-file', onclick: () => pickFile(onFile) }, h('span', { html: icon('folder', 16) }), 'Open a file…');
  const pasteBtn = h('button', { class: 'tbs-btn', 'data-act': 'paste', onclick: async () => { const t = await readClipboard(); if (t) { paste.value = t; run(); } else { paste.focus(); shareToast('Press Ctrl+V (⌘V) to paste into the box', 'info'); } } }, h('span', { html: icon('paste', 16) }), 'Paste');
  const inputWrap = h('div', { class: 'tbs-inputwrap' }, paste, h('div', { class: 'tbs-row', style: { marginTop: '8px' } }, h('span', { class: 'tbs-hint', style: { flex: 1, margin: 0 } }, 'Or drop a .toybox file anywhere on this window.'), pasteBtn, fileBtn));
  const title = mode === 'intoGame' ? `Add a level to ${o.target?.gameTitle || 'the game'}` : 'Import a level or game';
  const d = openDialog({ title, icon: 'import', color: '#2ec4b6', wide: true, body: [inputWrap, status, result], cls: 'tbs-import' });
  d.el.dataset.share = 'import';
  // drop onto the box itself (the window-level drop handler also opens this dialog)
  for (const ev of ['dragenter', 'dragover']) paste.addEventListener(ev, (e) => { if ([...(e.dataTransfer?.types || [])].includes('Files')) { e.preventDefault(); e.stopPropagation(); paste.classList.add('drag'); } });
  paste.addEventListener('dragleave', () => paste.classList.remove('drag'));
  paste.addEventListener('drop', (e) => { const f = e.dataTransfer?.files?.[0]; paste.classList.remove('drag'); if (f) { e.preventDefault(); e.stopPropagation(); onFile(f); } });
  let t = 0;
  paste.addEventListener('input', () => { clearTimeout(t); t = setTimeout(run, paste.value.length > 20000 ? 60 : 220); });
  paste.addEventListener('paste', () => { clearTimeout(t); t = setTimeout(run, 30); });

  async function onFile(file) {
    const my = ++seq; busy(`Reading ${file.name}…`);
    try { const bytes = await readFileBytes(file); if (my !== seq) return; paste.value = ''; await parse(() => readShare(bytes), my, file.name); }
    catch (e) { if (my === seq) fail(e); }
  }
  function busy(msg) { status.replaceChildren(h('div', { class: 'tbs-note info' }, h('span', { class: 'tbs-spin' }), h('div', {}, msg))); result.replaceChildren(); d.setFoot(); }
  function fail(e) { item = null; status.replaceChildren(errorNote(e)); result.replaceChildren(); d.setFoot(); }
  async function run() {
    const txt = paste.value; const my = ++seq;
    if (!txt.trim()) { item = null; status.replaceChildren(); result.replaceChildren(); d.setFoot(); return; }
    busy(txt.length > 200000 ? `Unpacking ${Math.round(txt.length / 1000).toLocaleString()}k letters…` : 'Unpacking…');
    await parse(() => readShare(txt), my);
  }
  async function parse(fn, my, fileName = '') {
    try {
      const it = await fn(); if (my !== seq) return;
      item = it; status.replaceChildren(); show(it, fileName);
      inputWrap.classList.add('tbs-hidden');
    } catch (e) { if (my !== seq) return; console.info('[share] import refused:', e?.code, e?.message); fail(e); }
  }
  function again() { item = null; seq++; inputWrap.classList.remove('tbs-hidden'); paste.value = ''; status.replaceChildren(); result.replaceChildren(); d.setFoot(); paste.focus(); }

  function show(it, fileName) {
    const desc = describe(it, reg());
    const top = h('div', { class: 'tbs-row', style: { justifyContent: 'space-between', marginBottom: '8px' } },
      h('span', { class: 'tbs-hint', style: { margin: 0 } }, fileName ? `From the file ${fileName}` : it.source === 'legacy' ? 'From an older code' : it.source === 'json' ? 'From level / game JSON' : 'From a code'),
      h('button', { class: 'tbs-link', 'data-act': 'again', onclick: again }, 'Import something else'));
    const nodes = [top, previewCard(it, desc), warnNote(it.warnings)];
    if (mode === 'intoGame') nodes.push(...intoGame(it));
    else if (it.kind === 'level') nodes.push(...levelActions(it));
    else nodes.push(...gameActions(it));
    result.replaceChildren(...nodes.filter(Boolean));
  }

  // ---------------- a level
  function levelActions(it) {
    const c = lib.findLevelConflict(it.level); const wrap = h('div', { class: 'tbs-sec' });
    const name = it.level.name;
    if (c.sameContent) wrap.append(h('div', { class: 'tbs-note info' }, h('span', { html: icon('check', 18) }), h('div', {}, 'You already have this exact level in My levels as ', h('b', {}, `“${c.sameContent}”`), '.')));
    if (c.sameName) wrap.append(h('h3', {}, 'You already have a level called ', h('span', {}, `“${name}”`)), h('div', { class: 'tbs-choice' },
      radio('lvlc', 'copy', true, `Save as a copy: “${lib.uniqueLevelName(name)}”`, 'Both stay in My levels'),
      radio('lvlc', 'replace', false, `Replace my “${name}”`, 'Your old one goes to the trash (you can undo)')));
    const games = listGames();
    const gameSel = h('select', { class: 'tbs-select', 'aria-label': 'Game to add the level to' }, games.length ? games.map((g) => h('option', { value: g.id }, g.title)) : h('option', { value: '' }, 'No games yet'));
    const cur = boardRef()?.currentGame?.(); if (cur) gameSel.value = cur.id;
    const save = () => {
      const replace = choiceOf(wrap, 'lvlc') === 'replace';
      let token = null; if (replace && c.sameName) token = lib.removeLevel(c.sameName);
      const r = lib.saveLevel(name, remixed(it.level, it), { replace });
      shareToast(`Saved “${r.key}” in My levels` + (r.persisted ? '' : ' (browser storage is full or blocked: it stays until you close the page)'), r.persisted ? 'good' : 'info', token ? { action: 'Undo', onAction: () => { lib.removeLevel(r.key); lib.restore(token); shareToast('Your old level is back', 'good'); } } : {});
      window.__tbLibrary?.refresh?.();
      return r;
    };
    const actions = h('div', { class: 'tbs-actions' },
      h('button', { class: 'tbs-btn go', 'data-act': 'play', onclick: () => { d.close(); playLevel(it.level); } }, h('span', { html: icon('play', 18) }), 'Play now'),
      h('button', { class: 'tbs-btn primary', 'data-act': 'edit', title: 'Replaces the level in the editor (Ctrl+Z brings yours back)', onclick: () => { d.close(); if (openLevelInEditor(remixed(it.level, it), 'Open imported level')) shareToast(`Opened “${name}” in the editor (Ctrl+Z to undo)`, 'good'); } }, h('span', { html: icon('pencil', 18) }), 'Open in editor'),
      h('button', { class: 'tbs-btn', 'data-act': 'save', onclick: () => { save(); d.close(); } }, h('span', { html: icon('save', 18) }), 'Save to My levels'));
    const add = games.length ? h('div', { class: 'tbs-sec' }, h('h3', { html: icon('flag', 16) + 'Add it to one of my games' }),
      h('div', { class: 'tbs-row' }, gameSel, h('button', { class: 'tbs-btn', 'data-act': 'add-to-game', onclick: () => { const r = addLevelIntoGame(gameSel.value, remixed(it.level, it)); if (r.ok) { shareToast(`Added “${name}” to ${r.title}`, 'good'); d.close(); } else shareToast('Could not add it to that game', 'bad'); } }, h('span', { html: icon('plus', 16) }), 'Add to game'))) : null;
    return [wrap.children.length ? wrap : null, actions, add, h('p', { class: 'tbs-hint' }, 'Imported levels remember where they came from (remix credit). Nothing in a code can run on your computer: it is only level data.')];
  }

  // ---------------- a game
  function gameActions(it) {
    const g = it.game; const c = lib.findGameConflict(g); const wrap = h('div', { class: 'tbs-sec' });
    if (c.sameContent) wrap.append(h('div', { class: 'tbs-note info' }, h('span', { html: icon('check', 18) }), h('div', {}, 'You already have this exact game: ', h('b', {}, `“${c.sameContentTitle}”`), '.')));
    if (c.sameId) wrap.append(h('h3', {}, `You already have this game (“${c.sameId}”)`), h('div', { class: 'tbs-choice' },
      radio('gmc', 'copy', true, 'Add it as a copy', 'Both stay in My games'),
      radio('gmc', 'replace', false, `Replace my “${c.sameId}” with this version`, 'Its save files are kept; your old version goes to the trash (you can undo)')));
    const add = (open) => {
      const replace = choiceOf(wrap, 'gmc') === 'replace';
      let token = null; if (replace && c.sameId) { const old = lib.getGame(g.id); if (old) token = { kind: 'game', id: g.id, name: old.title, entry: { game: old } }; }
      const r = lib.addGame(g, { replace });
      d.close(); window.__tbLibrary?.refresh?.();
      shareToast(`${r.replaced ? 'Replaced' : 'Added'} “${r.game.title}” in My games` + (r.persisted ? '' : ' (browser storage is full or blocked: it stays until you close the page)'), r.persisted ? 'good' : 'info',
        token ? { action: 'Undo', onAction: () => { lib.addGame(token.entry.game, { replace: true }); shareToast('Your old version is back', 'good'); } } : {});
      if (open) openGameOnBoard(r.id);
    };
    const ids = allLevelIds(g);
    const lvSel = h('select', { class: 'tbs-select', 'aria-label': 'Level' }, ids.map((id) => h('option', { value: id }, g.levels[id]?.name || levelStats(g, id)?.name || id)));
    const one = () => { const l = gameLevel(g, lvSel.value); return l ? remixed(l, { hash: it.hash, meta: { title: `${l.name} (from ${g.title})`, author: it.meta.author } }) : null; };
    const actions = h('div', { class: 'tbs-actions' },
      h('button', { class: 'tbs-btn go', 'data-act': 'play', onclick: () => { d.close(); playGame(g); } }, h('span', { html: icon('play', 18) }), 'Play now'),
      h('button', { class: 'tbs-btn primary', 'data-act': 'add-game', onclick: () => add(false) }, h('span', { html: icon('plus', 18) }), 'Add to My games'),
      boardRef() ? h('button', { class: 'tbs-btn', 'data-act': 'add-open', onclick: () => add(true) }, h('span', { html: icon('grid', 18) }), 'Add & open the Game Board') : null);
    const single = h('div', { class: 'tbs-sec' }, h('h3', { html: icon('pencil', 16) + 'Just one level <span class="tbs-dim">(the game is not added)</span>' }),
      h('div', { class: 'tbs-row' }, lvSel,
        h('button', { class: 'tbs-btn small', 'data-act': 'one-play', onclick: () => { const l = one(); if (l) { d.close(); playLevel(l); } } }, h('span', { html: icon('play', 14) }), 'Play'),
        h('button', { class: 'tbs-btn small', 'data-act': 'one-edit', onclick: () => { const l = one(); if (l && openLevelInEditor(l, 'Open ' + l.name)) { d.close(); shareToast(`Opened “${l.name}” in the editor (Ctrl+Z to undo)`, 'good'); } } }, h('span', { html: icon('pencil', 14) }), 'Open in editor'),
        h('button', { class: 'tbs-btn small', 'data-act': 'one-save', onclick: () => { const l = one(); if (!l) return; const r = lib.saveLevel(l.name, l); shareToast(`Saved “${r.key}” in My levels`, 'good'); window.__tbLibrary?.refresh?.(); } }, h('span', { html: icon('save', 14) }), 'Save')));
    return [wrap.children.length ? wrap : null, actions, single, h('p', { class: 'tbs-hint' }, 'Games keep their worlds, hubs, unlocks, title screen, story, kits and every level. Nothing in a code can run on your computer: it is only game data.')];
  }

  // ---------------- into a game (Game Board ▸ + Level ▸ From a code or file)
  function intoGame(it) {
    const to = o.target || {};
    if (it.kind === 'level') return [h('div', { class: 'tbs-actions' }, h('button', { class: 'tbs-btn primary big', 'data-act': 'add-here', onclick: () => { to.onLevel?.(remixed(it.level, it), it); d.close(); } }, h('span', { html: icon('plus', 18) }), `Add “${it.level.name}” to ${to.worldName || 'this world'}`))];
    const g = it.game; const ids = allLevelIds(g);
    const sel = h('select', { class: 'tbs-select' }, ids.map((id) => h('option', { value: id }, g.levels[id]?.name || id)));
    return [h('div', { class: 'tbs-sec' }, h('h3', {}, 'That is a whole game: pick the level to add'), h('div', { class: 'tbs-row' }, sel,
      h('button', { class: 'tbs-btn primary', 'data-act': 'add-here', onclick: () => { const l = gameLevel(g, sel.value); if (!l) return; to.onLevel?.(remixed(l, { hash: it.hash, meta: { title: l.name, author: it.meta.author } }), it); d.close(); } }, h('span', { html: icon('plus', 16) }), `Add to ${to.worldName || 'this world'}`)))];
  }

  // start with what we were given
  if (o.bytes) { const my = ++seq; busy(`Reading ${o.fileName || 'the file'}…`); parse(() => readShare(o.bytes), my, o.fileName || 'file'); }
  else if (o.file) onFile(o.file);
  else if (o.text) { paste.value = o.text; run(); }
  d.item = () => item; d.paste = paste;
  void edRef;
  return d;
}
