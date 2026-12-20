// fx_share. Export a level or a whole game: a text code (with Copy, Copy link, Copy in parts for long ones) and a .toybox file
// (download, or "Copy file text" where the host page blocks downloads). Games can also hand out a single level.
//
// openExport({ kind: 'level'|'game', level?, game?, notes?: Node, capture?: () => dataURL|null }) -> dialog
//   capture: a picture of the level as the maker sees it (the editor passes a render of its 3D view); optional
import { h, icon, openDialog, shareToast, copyText, saveFile, codeBox, chip, canDownloadHint, plural } from './ui.js';
import { exportLevel, exportGame, exportFile, levelEnvelope, gameEnvelope, describe, friendlySize, fileNameFor, LONG_CODE } from '../../core/share/index.js';
import { getLevel as gameLevel, allLevelIds } from '../../game/GameProject.js';
import { getItem, setItem } from '../Storage.js';
import { previewCard, registryRef } from './ImportDialog.js';
import * as lib from '../../ui/library/store.js';

const PREF_KEY = 'toybox.share.v1';
export const readPrefs = () => { try { const o = JSON.parse(getItem(PREF_KEY) || '{}'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } };
export const writePrefs = (p) => { try { setItem(PREF_KEY, JSON.stringify({ ...readPrefs(), ...p })); } catch (e) {} };
const linkFor = (kind) => (code) => { let base = ''; try { base = location.href.split('#')[0]; } catch (e) {} return base + '#' + (kind === 'game' ? 'game=' : 'lvl=') + code; };

export function openExport(o = {}) {
  const kind = o.kind === 'game' ? 'game' : 'level';
  const src = kind === 'game' ? o.game : o.level;
  if (!src) { shareToast('Nothing to share yet', 'info'); return null; }
  const prefs = readPrefs();
  const title = kind === 'game' ? src.title : src.name;
  const author = h('input', { class: 'tbs-input', type: 'text', maxlength: 60, placeholder: 'Your name (optional)', value: prefs.author ?? (kind === 'game' ? src.author || '' : src.meta?.author || ''), 'aria-label': 'Made by' });
  let picture = null; const canPic = kind === 'level' && typeof o.capture === 'function';
  const picBox = h('input', { type: 'checkbox', checked: canPic && prefs.picture ? true : null });
  const picLab = canPic ? h('label', { class: 'tbs-check', title: 'A small picture of your level from the editor view. It makes the code longer.' }, picBox, 'Add a picture', h('small', { class: 'tbs-pic-size', style: { color: 'var(--ink3)' } }, '')) : null;
  const codeWrap = h('div', { class: 'tbs-sec' }, h('h3', { html: icon('share', 16) + 'Share code' }), h('div', { class: 'tbs-note info' }, h('span', { class: 'tbs-spin' }), h('div', {}, 'Packing…')));
  const fileWrap = h('div', { class: 'tbs-sec' });
  const copies=h('input',{type:'checkbox','aria-label':'Full song copies'});
  const compatibility=h('div',{class:'tbs-row tbs-hidden'},
    h('label',{class:'tbs-check'},copies,'Full song copies'),
    h('small',{class:'tbs-hint'},'For older builders. Include each repeated song in every level or room in both the code and file.'));
  const cardWrap = h('div');
  const body = [cardWrap, o.notes || null,
    h('div', { class: 'tbs-row', style: { marginTop: '12px' } }, h('div', { class: 'tbs-field' }, h('label', {}, 'Made by'), author), picLab),
    kind==='game'?compatibility:null, codeWrap, fileWrap];
  if (kind === 'game') body.push(singleLevel(src));
  const d = openDialog({ title: kind === 'game' ? `Share “${title}”` : 'Share this level', icon: 'share', color: '#9b6bff', wide: true, body });
  d.el.dataset.share = 'export'; d.el.dataset.kind = kind;
  let seq = 0; let env = null; let compactChoice = null;
  const meta = () => ({ author: author.value.trim(), cover: picture || undefined, dedupeMusic:!copies.checked });
  copies.addEventListener('change',()=>{
    // Disable the old outputs until both match the choice on screen.
    codeWrap.replaceChildren(h('div',{class:'tbs-note info'},'Packing…'));
    fileWrap.replaceChildren();
    build();
  });
  async function build() {
    const my = ++seq;
    try {
      const r = kind === 'game' ? await exportGame(src, meta()) : await exportLevel(src, meta());
      if (my !== seq || !d.open) return;
      env = r.env; d.code = r.code;
      compatibility.classList.toggle('tbs-hidden',!r.bundledMusic&&!copies.checked);
      const fake = { kind, level: kind === 'level' ? src : null, game: kind === 'game' ? r.env.data : null, meta: r.env.meta, hash: 'exp' + r.code.length, size: { code: r.code.length } };
      cardWrap.replaceChildren(previewCard(fake, describe(fake, registryRef())));
      const box = codeBox(r.code, { kind, link: r.code.length <= LONG_CODE ? linkFor(kind) : null });
      codeWrap.replaceChildren(h('h3', { html: icon('share', 16) + 'Share code <span class="tbs-dim">· paste it anywhere: a chat, an e-mail, a note</span>' }), box.el);
      renderFile(r);
      if (!d.focused) { d.focused = true; const a = document.activeElement; if (!a || a === document.body || a.classList?.contains('tbs-x')) box.el.querySelector('[data-act="copy-code"]')?.focus({ preventScroll: true }); }
    } catch (e) { if (my !== seq || !d.open) return; console.error('[share] export', e); codeWrap.replaceChildren(h('div', { class: 'tbs-note bad' }, h('span', { html: icon('warn', 18) }), h('div', {}, h('b', {}, 'Could not pack it. '), e.message))); }
  }
  function renderFile(r) {
    const big = r.json.length > 1.5 * 1024 * 1024;
    const compact = h('input', { type: 'checkbox', checked: (compactChoice ?? (big || prefs.compactFile)) ? true : null });
    const name = fileNameFor(r.env.meta.title, kind);
    const sizeLab = h('small', { class: 'tbs-hint', style: { margin: 0 } }, '');
    // Reuse the exact code generated above. Calculate the readable size
    // from its bundled bytes, including the file header and UTF-8 credits.
    let readable;
    const file=()=>compact.checked?
      {name,text:r.code+'\n',mime:'text/plain'}:
      (readable??=exportFile(r.env,{compact:false,dedupeMusic:r.bundledMusic}));
    const paint=async()=>{
      const selected=compact.checked;
      const data=await file();
      if(selected!==compact.checked)return;
      const n=new TextEncoder().encode(data.text).length;
      sizeLab.textContent=`${name} · ${n < 1e6 ? Math.max(1, Math.round(n / 1024)) + ' KB' : (n / 1048576).toFixed(1) + ' MB'}`;
    };
    compact.addEventListener('change', () => { compactChoice=compact.checked; writePrefs({ compactFile: compact.checked }); paint(); }); paint();
    const dl = h('button', { class: 'tbs-btn primary', 'data-act': 'download' }, h('span', { html: icon('save', 16) }), 'Download file');
    const cp = h('button', { class: 'tbs-btn', 'data-act': 'copy-file' }, h('span', { html: icon('copy', 16) }), 'Copy file text');
    const note = h('div', { class: 'tbs-hint' + (canDownloadHint() ? '' : ' tbs-hidden') }, 'Downloads can be blocked when Toybox runs inside another page. If no file arrives, use ', h('b', {}, 'Copy file text'), ` and paste it into a new text file named ${name}.`);
    dl.addEventListener('click', async () => {
      const f = await file();
      const ok = saveFile(f.name, f.text, f.mime);
      note.classList.remove('tbs-hidden');
      shareToast(ok ? `Saving ${f.name}… (nothing arrived? use Copy file text)` : 'This page cannot download files: use Copy file text instead', ok ? 'good' : 'info', { ms: 4200 });
    });
    cp.addEventListener('click', async () => {
      const f = await file();
      const ok = await copyText(f.text);
      if (ok) shareToast(`File text copied: paste it into a text file named ${f.name}`, 'good', { ms: 4200 });
      else { const ta = h('textarea', { class: 'tbs-codefull', readonly: true }); ta.value = f.text; cp.after(ta); ta.focus(); ta.select(); shareToast('Copying is blocked here: the text is selected, press Ctrl+C', 'info', { ms: 4200 }); }
    });
    fileWrap.replaceChildren(h('h3', { html: icon('folder', 16) + 'File <span class="tbs-dim">· best for big games and for keeping a backup</span>' }),
      h('div', { class: 'tbs-box' }, h('div', { class: 'tbs-row' }, sizeLab, h('span', { style: { flex: 1 } }),
        h('label', { class: 'tbs-check', title: 'Packs the file about ten times smaller. Plain files are readable JSON.' }, compact, 'Compact'), cp, dl), note,
        h('p', { class: 'tbs-hint' }, 'To open a file: drop it onto Toybox, or use Import ▸ Open a file.')));
  }
  let tt = 0;
  author.addEventListener('input', () => { writePrefs({ author: author.value.trim() }); clearTimeout(tt); tt = setTimeout(build, 400); });
  picBox.addEventListener('change', () => {
    writePrefs({ picture: picBox.checked });
    picture = null;
    if (picBox.checked) { try { picture = o.capture?.() || null; } catch (e) { picture = null; } if (!picture) { picBox.checked = false; shareToast('Could not take a picture here', 'info'); } }
    build();
  });
  if (picBox.checked && canPic) { try { picture = o.capture() || null; } catch (e) { picture = null; } }
  build();
  return d;
}

function singleLevel(game) {
  const ids = allLevelIds(game);
  const sel = h('select', { class: 'tbs-select', 'aria-label': 'Level' }, ids.map((id) => h('option', { value: id }, game.levels[id]?.name || id)));
  const get = () => gameLevel(game, sel.value);
  const out = h('div', { class: 'tbs-sec' }, h('h3', { html: icon('pencil', 16) + 'Just one level' }),
    h('div', { class: 'tbs-row' }, sel,
      h('button', { class: 'tbs-btn small', 'data-act': 'one-code', onclick: async () => { const l = get(); if (!l) return; const { code } = await exportLevel(l, { author: readPrefs().author || game.author }); const ok = await copyText(code); shareToast(ok ? `Code for “${l.name}” copied (${friendlySize(code.length)})` : 'Copying is blocked here: open it from My levels instead', ok ? 'good' : 'info'); } }, h('span', { html: icon('copy', 14) }), 'Copy its code'),
      h('button', { class: 'tbs-btn small', 'data-act': 'one-file', onclick: async () => { const l = get(); if (!l) return; const f = await exportFile(levelEnvelope(l, { author: readPrefs().author || game.author })); saveFile(f.name, f.text, f.mime); shareToast(`Saving ${f.name}…`, 'good'); } }, h('span', { html: icon('save', 14) }), 'Download'),
      h('button', { class: 'tbs-btn small', 'data-act': 'one-save', onclick: () => { const l = get(); if (!l) return; const r = lib.saveLevel(l.name, l); shareToast(`Saved “${r.key}” in My levels`, 'good'); window.__tbLibrary?.refresh?.(); } }, h('span', { html: icon('folder', 14) }), 'Save to My levels')),
    h('p', { class: 'tbs-hint' }, `${plural(ids.length, 'level')} in this game. A single level travels without the game's worlds, unlocks or title screen.`));
  void chip; void gameEnvelope;
  return out;
}
