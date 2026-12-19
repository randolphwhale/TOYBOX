// W5a-SCHOOL. Maker School (V3_WAVE5 section 3), chunk school.js (src/school/**), reached only through dynamic import().
// Three wings: A Hero Camp (the built-in game tb-school, src/games/school), B Maker's Trail (guided editor lessons, ./lessons), C always-on
// help (./help.js: first-use tool tips, suggestion chips, "Teach me" links in Help).
//
// API (all take the Editor, default window.app.editor):
//   installSchool(ed)            idempotent; EditorUI calls it on idle after boot: Wing C, the "Maker School" commands, resume of a lesson
//                                left half done (toybox.school.v1 current)
//   openSchoolBook(ed?, {track}) the school book: wings, tracks, lessons with ticks, stickers, diploma (a modal; Esc closes)
//   startLesson(id, {ed, step, scratch, test}) -> LessonRunner   parks the maker's level, loads the lesson's scratch level, shows the dock
//   endLesson({keepCurrent})     stops the lesson and gives the maker's level back
//   activeLesson() -> LessonRunner | null;  offerFirstLesson(ed?) (first editor visit: replaces the old static coach card)
//   playHeroCamp()               starts the built-in game tb-school (Wing A)
//   LESSONS, TRACKS, lessonById(id), trackOf(id), lessonFor(topic) (Teach me: tool / command / panel id -> lesson)
//   window.__tbSchool = this API (QA: dev/qa/g9_lessons*.mjs)
import { LessonRunner, currentLesson } from './engine.js';
import { Dock } from './dock.js';
import { readSchool, updateSchool } from './store.js';
import { ensureSchoolCss } from './css.js';
import { LESSONS, TRACKS, lessonById, trackOf, lessonFor } from './lessons/index.js';
import { installHelp } from './help.js';
import { LIB, loadLib } from './lib.js';
import { gameProgress } from '../games/index.js'; // app chunk (always loaded): Hero Camp progress for progress()
const h = (...a) => LIB.dom.h(...a);
const icon = (...a) => LIB.icons.icon(...a);

export { LESSONS, TRACKS, lessonById, trackOf, lessonFor, readSchool };
const edOf = (ed) => ed || globalThis.app?.editor || null;
let RUN = null, DOCK = null, INSTALLED = null;

export function activeLesson() { return RUN && !RUN.ended ? RUN : null; }

export function startLesson(id, o = {}) {
  if (!LIB.dom) return loadLib().then(() => startLesson(id, o));
  const ed = edOf(o.ed); const lesson = lessonById(id); if (!ed || !lesson) return null;
  // tours read a built-in level first (lesson.load fills lesson._level and its steps); a tour whose game cannot load says so and stops
  if (lesson.load && !lesson._ready) return lesson.load(ed).then(() => { lesson._ready = true; return startLesson(id, o); }, (e) => { console.warn('[school] tour', id, e); try { ed.ui?.toast?.(e?.message || 'That tour cannot open yet', 'info', 3000); } catch (x) {} return null; });
  if (RUN && !RUN.ended) RUN.end({ keepCurrent: false });
  try { ed.ui?.modal?.close?.(); } catch (e) {}
  try { if (globalThis.app?.mode === 'play') globalThis.app.leavePlay?.(); } catch (e) {}
  ensureSchoolCss();
  const track = trackOf(id);
  if (o.ui !== false) {
    DOCK?.dispose();
    DOCK = new Dock(ed, { root: ed.deps?.uiRoot || document.getElementById('ui') || document.body, track,
      onSkipLesson: () => endLesson(), onRestart: () => RUN?.restart(), onClose: () => endLesson(), onBook: () => { endLesson(); openSchoolBook(ed); },
      onNext: nextOf(id) ? () => startLesson(nextOf(id), { ed }) : null });
  }
  RUN = new LessonRunner(ed, lesson, {
    step: o.step || 0, scratch: o.scratch || null, spent: o.spent || 0, persist: o.persist, track, allTracks: TRACKS.filter((t) => t.sticker),
    ghost: DOCK?.ghost || null,
    onFinish: (r, info) => {
      r.doneSecs = info.secs;
      r.reward = info.diploma ? 'You earned the **Maker Diploma**: every track done!' : info.newTrack ? `Track sticker: **${info.newTrack.title}**!` : '';
      DOCK?.render();
    },
    onEnd: () => { DOCK?.dispose(); DOCK = null; },
  });
  RUN.start();
  DOCK?.attach(RUN);
  return RUN;
}
export function endLesson(o = {}) { const r = RUN; RUN = null; if (r && !r.ended) r.end(o); DOCK?.dispose(); DOCK = null; }
function nextOf(id) { const t = trackOf(id); if (!t) return null; const i = t.lessons.indexOf(id); return t.lessons[i + 1] || null; }

// ---------------------------------------------------------------- school book
export function openSchoolBook(edArg, o = {}) {
  if (!LIB.dom) { loadLib().then(() => openSchoolBook(edArg, o)); return; }
  const ed = edOf(edArg); if (!ed?.ui?.modal) return;
  ensureSchoolCss();
  const d = readSchool();
  const lessonBtn = (L) => h('button', { class: 'sb-lesson' + (d.done[L.id] ? ' done' : ''), 'data-lesson': L.id, onclick: () => { ed.ui.modal.close(); startLesson(L.id, { ed }); } },
    h('span', { class: 'ok', html: d.done[L.id] ? '&#10003;' : '' }), h('span', {}, L.title, h('small', {}, (L.blurb || '') + (L.minutes ? ` · ${L.minutes} min` : ''))));
  const tracks = TRACKS.filter((t) => !o.track || t.id === o.track).map((t) => {
    const n = t.lessons.filter((x) => d.done[x]).length;
    return h('section', { class: 'sb-track' }, h('h4', {}, h('span', { class: 'sd-chip', style: { background: t.color, color: '#fff', borderRadius: '999px', padding: '2px 9px', font: '900 11px var(--font)' } }, t.short),
      t.title, h('em', {}, `${n} / ${t.lessons.length}` + (d.stickers[t.id] ? ' · sticker earned' : ''))), h('div', { class: 'sb-lessons' }, t.lessons.map((id) => lessonBtn(lessonById(id)))));
  });
  const total = LESSONS.length, done = LESSONS.filter((L) => d.done[L.id]).length;
  const body = h('div', { class: 'tb-school-book' },
    h('div', { class: 'sb-wing' }, h('span', { html: icon('play', 26) }), h('div', { style: { flex: 1 } }, h('b', {}, 'Hero Camp'), h('small', {}, 'Learn every move by playing: 11 short yards, in Keys + Mouse or Two Hands.')),
      h('button', { class: 'tb-act go', style: { padding: '0 16px' }, onclick: () => { ed.ui.modal.close(); playHeroCamp(); } }, 'Play')),
    h('div', { class: 'sb-wing' }, h('span', { html: icon('sparkle', 26) }), h('div', {}, h('b', {}, "Maker's Trail" + (d.diploma ? ' · Maker Diploma' : '')),
      h('small', {}, `${done} of ${total} lessons done. Each one is a few minutes in the real editor; your own level waits safely aside.`))),
    ...tracks);
  ed.ui.modal.show({ title: 'Maker School', iconName: 'sparkle', color: '#34c768', size: 'wide', body,
    foot: [h('button', { class: 'tb-act primary', onclick: () => ed.ui.modal.close() }, 'Close')] });
}

// ---------------------------------------------------------------- Wing A
export async function playHeroCamp(o = {}) {
  const app = globalThis.app; if (!app) return false;
  try { const m = await import('../games/index.js'); const g = await m.loadBuiltinGame('tb-school'); if (app.playGame) { app.playGame(g, o.toFront ? { toFront: o.toFront } : {}); return true; } } catch (e) { console.warn('[school] Hero Camp', e); }
  try { edOf()?.ui?.toast?.('Hero Camp could not start', 'bad', 2400); } catch (e) {}
  return false;
}

// ---------------------------------------------------------------- first visit (S2: replaces the static 4-step coach card)
export function offerFirstLesson(edArg) {
  if (!LIB.dom) { loadLib().then(() => offerFirstLesson(edArg)); return; }
  const ed = edOf(edArg); if (!ed?.ui) return;
  ensureSchoolCss();
  const d = readSchool(); if (d.help.offered && !edArg?.__force) { /* offered once; Help > Maker School stays */ }
  updateSchool((x) => { x.help.offered = Date.now(); });
  if (activeLesson()) return;
  const root = ed.ui.root; root.querySelector('.tb-school-offer')?.remove();
  const card = h('div', { class: 'tb-school-dock tb-school-offer', onpointerdown: (e) => e.stopPropagation() },
    h('div', { class: 'sd-say' }, 'New here? Make your first level in two minutes.'),
    h('p', { class: 'sd-sub' }, 'A short lesson in this editor: you place the ground, a Start and a Goal, then play it. Maker School has 40 more whenever you want them.'),
    h('div', { class: 'sd-row' },
      h('button', { class: 'tb-act go', onclick: () => { card.remove(); startLesson('b1-first-level', { ed }); } }, 'First Level'),
      h('button', { class: 'tb-act', onclick: () => { card.remove(); openSchoolBook(ed); } }, 'Maker School'),
      h('button', { class: 'tb-act', onclick: () => card.remove() }, 'Got it, just build')));
  root.append(card); placeBesidePalette(ed, card);
  return card;
}

// keep lesson cards clear of the palette (its tiles are lesson targets)
export function placeBesidePalette(ed, card) {
  try { const r = ed.ui?.palette?.getBoundingClientRect?.(); if (r && r.width && r.right < innerWidth * 0.45) card.style.left = Math.round(r.right + 12) + 'px'; } catch (e) {}
}

// ---------------------------------------------------------------- install
export async function installSchool(edArg) {
  const ed = edOf(edArg); if (!ed) return null;
  await loadLib();
  if (INSTALLED === ed) return api;
  INSTALLED = ed;
  ensureSchoolCss();
  try {
    LIB.registry.registerCommand({ id: 'help.school', label: 'Maker School', group: 'Help', icon: 'sparkle', tip: 'Short lessons in the real editor, and Hero Camp to learn every move', keywords: 'tutorial learn lesson trail course teach school', order: 1, run: (e) => openSchoolBook(e) });
    LIB.registry.registerCommand({ id: 'help.heroCamp', label: 'Hero Camp (learn the moves)', group: 'Help', icon: 'play', keywords: 'tutorial moves jump controls learn', order: 2, run: () => playHeroCamp() });
    for (const L of LESSONS) LIB.registry.registerCommand({ id: 'school.' + L.id, label: 'Lesson: ' + L.title, group: 'Help', menu: false, icon: 'sparkle', keywords: 'lesson learn teach ' + (L.keywords || '') + ' ' + (trackOf(L.id)?.title || ''), run: (e) => startLesson(L.id, { ed: e }) });
  } catch (e) { console.warn('[school] commands', e); }
  try { installHelp(ed, { startLesson: (id) => startLesson(id, { ed }), lessonFor, activeLesson }); } catch (e) { console.warn('[school] help', e); }
  // a lesson left half done (reload, crash): pick it up at the same step
  const cur = currentLesson();
  if (cur && lessonById(cur.id) && !activeLesson()) setTimeout(() => { if (!activeLesson() && ed.active !== false) startLesson(cur.id, { ed, step: cur.step, scratch: cur.scratch, spent: cur.t }); }, 50);
  return api;
}

// ---------------------------------------------------------------- front end entry (HOOKS3 W5a-FRONT request)
// open({ wing: 'camp' | 'trail', track?, lesson?, toFront? }): Hero Camp plays the built-in game; a lesson / track / the book need the editor
// on screen (the front shows it first). progress() -> { done, total, trail: {done, total}, camp: {done, total} } (camp from the game save).
export function open(o = {}) {
  if (o.wing === 'camp' || o.wing === 'A') return playHeroCamp(o);
  if (o.lesson && lessonById(o.lesson)) return startLesson(o.lesson, {});
  return openSchoolBook(null, { track: o.track });
}
export function progress() {
  const d = readSchool(); const trail = { done: LESSONS.filter((L) => d.done[L.id]).length, total: LESSONS.length };
  let camp = { done: 0, total: 11 };
  try { const p = gameProgress('tb-school'); if (p && p.levels) camp = { done: Math.min(p.levels, p.cleared | 0), total: p.levels }; } catch (e) {}
  return { done: trail.done + camp.done, total: trail.total + camp.total, trail, camp };
}
const api = { open, progress, loadLib, installSchool, openSchoolBook, startLesson, endLesson, activeLesson, offerFirstLesson, playHeroCamp, LESSONS, TRACKS, lessonById, trackOf, lessonFor, readSchool };
try { globalThis.__tbSchool = api; } catch (e) {}
export default api;
