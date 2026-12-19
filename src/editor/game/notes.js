// W5a-INFRA I10 (V3_WAVE5 1.4): maker notes. level.ext.editor.notes = [{ id, at: [x, y, z], text, title? }] (the builder library's
// LevelBuilder.note writes the same). Every built-in level carries 2 to 5 of them (rule 2 of section 0: "how this trick is built").
// Editor only: yellow pins in the 3D view (never in play: the play World does not read ext.editor), a "Notes" panel (right dock: list,
// edit, fly to, delete; the Notes layer toggle shows / hides the pins), "Add a maker note" (command palette, and a selection action
// that pins the note above the selection). Every edit is one undo step (ext.editor before / after). Notes travel with the level:
// copy, share codes, minify and game copies keep `ext` verbatim.
// API: installNotes(ed) (idempotent; GameBoard's installGameEditor calls it), notesOf(level) -> notes, addNote(ed, at, {text, title}),
//      updateNote(ed, id, patch), removeNote(ed, id), setNotesVisible(on)
import * as THREE from 'three';
import { registerPanel } from '../panels/registry.js';
import { registerCommand, registerSelectionAction } from '../tools/registry.js';
import { h } from '../dom.js';
import { icon } from '../icons.js';

const S = { ed: null, group: null, visible: true, panel: null, sig: '' };
const hasDom = () => typeof document !== 'undefined' && !!document.createElement && !document.__qaStub;
const clone = (v) => JSON.parse(JSON.stringify(v ?? null));
export const notesOf = (level) => (Array.isArray(level?.ext?.editor?.notes) ? level.ext.editor.notes : []);
const edOf = (ed) => ed || S.ed || (typeof window !== 'undefined' ? window.app?.editor : null);

function setNotes(ed, notes, label) {
  const before = clone(ed.store.getExt().editor || {}); const after = { ...clone(before), notes: clone(notes) };
  if (!after.notes.length) delete after.notes;
  const put = (v) => (st) => st.setExt({ editor: Object.keys(v).length ? clone(v) : undefined });
  if (ed.history?.push) ed.history.push({ label, do: put(after), undo: put(before) }); else put(after)(ed.store);
}
export function addNote(edArg, at, o = {}) {
  const ed = edOf(edArg); if (!ed) return null; const notes = clone(notesOf(ed.store.getLevel()));
  let n = notes.length + 1; const ids = new Set(notes.map((x) => x.id)); while (ids.has('n' + n)) n++;
  const note = { id: 'n' + n, at: at.map((v) => Math.round(v * 100) / 100), text: o.text || 'How this works: ...' }; if (o.title) note.title = o.title;
  notes.push(note); setNotes(ed, notes, 'Add note'); refreshPanel(); return note;
}
export function updateNote(edArg, id, patch) { const ed = edOf(edArg); if (!ed) return false; const notes = clone(notesOf(ed.store.getLevel())); const n = notes.find((x) => x.id === id); if (!n) return false; Object.assign(n, patch); for (const k of Object.keys(n)) if (n[k] === undefined || n[k] === '') delete n[k]; n.text = n.text || ''; setNotes(ed, notes, 'Edit note'); return true; }
export function removeNote(edArg, id) { const ed = edOf(edArg); if (!ed) return false; const notes = notesOf(ed.store.getLevel()).filter((x) => x.id !== id); setNotes(ed, notes, 'Delete note'); refreshPanel(); return true; }
export function setNotesVisible(on) { S.visible = !!on; if (S.group) S.group.visible = S.visible; refreshPanel(); }

// ------------------------------------------------------------------ pins
import { texture } from '../../gfx/makerPins.js';
function rebuildPins() {
  const ed = S.ed; if (!ed || !S.group) return;
  const notes = notesOf(ed.store.getLevel()); const sig = JSON.stringify(notes.map((n) => n.at)); if (sig === S.sig) return; S.sig = sig;
  for (const c of [...S.group.children]) { S.group.remove(c); c.material?.dispose?.(); }
  const tex = texture(); if (!tex) return;
  for (const n of notes) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
    sp.scale.set(0.9, 1.125, 1); sp.position.set(n.at[0], n.at[1] + 0.56, n.at[2]); sp.renderOrder = 999; sp.userData.noteId = n.id; S.group.add(sp);
  }
}

// ------------------------------------------------------------------ panel
function refreshPanel() { if (S.panel) renderPanel(S.panel); rebuildPins(); }
function renderPanel(el) {
  const ed = S.ed; if (!ed || !el) return; const notes = notesOf(ed.store.getLevel());
  const head = h('div', { class: 'tb-row', style: { display: 'flex', gap: '6px', alignItems: 'center', marginBottom: '8px' } },
    h('button', { class: 'tb-btn', html: icon('plus', 14) + ' Note here', 'data-tip': 'Pin a maker note where the camera looks', onclick: () => { const t = ed.cam?.goalTarget; addNote(ed, t ? [t.x, t.y + 1, t.z] : [0, 2, 0]); } }),
    h('label', { style: { marginLeft: 'auto', display: 'flex', gap: '4px', alignItems: 'center' } }, h('input', { type: 'checkbox', checked: S.visible || null, onchange: (e) => setNotesVisible(e.target.checked) }), 'Show pins'));
  const rows = notes.map((n) => {
    const t = h('input', { class: 'tb-input', type: 'text', value: n.title || '', placeholder: 'Title', maxlength: 60 }); t.addEventListener('keydown', (e) => e.stopPropagation()); t.addEventListener('change', () => updateNote(ed, n.id, { title: t.value.trim() || undefined }));
    const x = h('textarea', { class: 'tb-input', rows: 3, placeholder: 'How this trick is built' }); x.value = n.text || ''; x.addEventListener('keydown', (e) => e.stopPropagation()); x.addEventListener('change', () => updateNote(ed, n.id, { text: x.value.trim() }));
    return h('div', { class: 'tb-note', style: { padding: '8px', margin: '0 0 8px', borderRadius: '10px', background: '#ffd23f22', boxShadow: 'inset 0 0 0 2px #ffd23f66' } },
      h('div', { style: { display: 'flex', gap: '6px' } }, t,
        h('button', { class: 'tb-iconbtn', 'data-tip': 'Fly to it', html: icon('target', 14), onclick: () => ed.cam?.flyTo?.(new THREE.Vector3(...n.at), 3) }),
        h('button', { class: 'tb-iconbtn', 'data-tip': 'Delete note', html: icon('trash', 14), onclick: () => removeNote(ed, n.id) })), x);
  });
  el.replaceChildren(head, ...(rows.length ? rows : [h('p', { class: 'tb-row-note' }, 'Maker notes explain how a trick is built. In play, pins appear only if enabled under Display.')]));
}

export function installNotes(edArg) {
  const ed = edOf(edArg); if (!ed || S.ed === ed) return !!ed; S.ed = ed;
  if (ed.scene3d?.scene) { S.group = new THREE.Group(); S.group.name = 'maker-notes'; S.group.visible = S.visible; ed.scene3d.root.add(S.group); }
  for (const ev of ['ext', 'reset']) { try { ed.store.on(ev, () => { S.sig = ''; refreshPanel(); }); } catch (e) {} }
  rebuildPins(); return true;
}

// registrations (module load; the editor draws them whenever it is ready)
try {
  registerPanel({ id: 'notes', title: 'Notes', icon: 'pencil', dock: 'right', order: 80, build: (el) => { S.panel = el; installNotes(); renderPanel(el); }, onShow: () => refreshPanel() });
  registerCommand({ id: 'note.add', label: 'Add a maker note', icon: 'pencil', keywords: 'note pin explain lesson comment', run: (ed) => { installNotes(ed); const t = ed.cam?.goalTarget; addNote(ed, t ? [t.x, t.y + 1, t.z] : [0, 2, 0]); try { ed.ui?.togglePanel?.('notes', true); } catch (e) {} } });
  registerSelectionAction({ id: 'note', icon: 'pencil', tip: 'Note', sub: 'Pin a maker note above this: how the trick is built', color: '#e0a300', order: 90,
    run: (ed, parts) => { installNotes(ed); const p = parts[0]; const top = Math.max(...parts.map((q) => q.pos[1])) + 2.2; addNote(ed, [p.pos[0], top, p.pos[2]]); try { ed.ui?.togglePanel?.('notes', true); } catch (e) {} } });
} catch (e) { /* headless */ }
