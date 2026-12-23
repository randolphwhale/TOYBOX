// W5a-SCHOOL. The lesson engine (V3_WAVE5 3.2). A lesson is data; every step completes by WATCHING editor state, never by a Next button.
//
// Lesson: { id, track, title, minutes, blurb, start: level | () => level, steps: [Step], finish?: { say, play? }, reward? }
// Step:   { say, sub?, target?, done(ed, s) -> bool, demo(ed, s, g) -> Promise, undoOnSkip? }
//   s (step context): { i, ed, app, L (per-run memory), t0, events: [{type, data, t}], seen(type, pred?) -> bool, base: Set(part ids at step
//                       start), fresh(pred?) -> parts added since the step started, lesson }
//   g (demo helper):  { show (true = "Show me", undone afterwards; false = "Do it for me" / tests), point(target, ms?) -> Promise
//                       (moves the ghost cursor there), click(), wait(ms) }
// done() is polled every 200 ms and after every editor event; it should read state (parts, ext, tool, panels...) so a reload resumes.
// LessonRunner(ed, lesson, { step, scratch, ui: false (tests), onFinish, onEnd, onStep })
//   start() parks the maker's level (ed.parkLevel) and loads the scratch level; end() restores it (ed.restoreLevel).
//   showMe() / doIt() / skipStep() / restart() / skipLesson() / pause(on) / check().
import { readSchool, updateSchool } from './store.js';

export const STALL_S = 20;
const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const clone = (o) => (o == null ? o : structuredClone(o));

export function lessonLevel(lesson) {
  const s = lesson._level || (typeof lesson.start === 'function' ? lesson.start() : lesson.start); // _level: a tour's loaded built-in level
  return clone(s || { version: 1, name: lesson.title, settings: { sky: 'day', killY: -30, timeLimit: 0 }, parts: [] });
}

export class LessonRunner {
  constructor(ed, lesson, o = {}) {
    this.ed = ed; this.lesson = lesson; this.o = o; this.i = Math.max(0, Math.min(o.step | 0, lesson.steps.length - 1));
    this.L = {}; this.s = null; this.paused = false; this.demoing = false; this.finished = false; this.ended = false;
    this.spent = +o.spent || 0; this.at = now(); this.stuck = 0; this.listeners = []; // spent / stuck: seconds at work, see tickClock
  }
  get step() { return this.lesson.steps[this.i] || null; }
  start() {
    const ed = this.ed;
    if (!ed.parked) ed.parkLevel?.({ key: 'school' });
    try { if (ed.tool !== 'select') ed.setTool('select'); } catch (e) {}
    try { ed.ui?.setMode?.('level'); } catch (e) {}
    try { if (ed.preview?.on) ed.setPreview(false); } catch (e) {}
    try { if (ed.ui) for (const id of [...(ed.ui.openPanels || [])]) ed.ui.closePanel(id); } catch (e) {}
    ed.loadScratch ? ed.loadScratch(this.o.scratch || lessonLevel(this.lesson)) : ed.store.load(this.o.scratch || lessonLevel(this.lesson));
    this.off = ed.onAction?.((type, data) => this.onEvent(type, data)) || null;
    this.timer = setInterval(() => { this.tickClock(); this.check(); }, 200);
    this.enterStep(this.i);
    return this;
  }
  ctx() { return this.s; }
  enterStep(i) {
    this.i = i; this.stuck = 0; const ed = this.ed; const self = this;
    this.s = {
      i, ed, app: globalThis.app || null, L: this.L, lesson: this.lesson, t0: now(), events: [],
      base: new Set(ed.store.parts.map((p) => p.id)),
      seen(type, pred) { return self.s.events.some((e) => e.type === type && (!pred || safe(() => pred(e.data)))); },
      fresh(pred) { return ed.store.parts.filter((p) => !self.s.base.has(p.id) && (!pred || safe(() => pred(p)))); },
    };
    try { this.step?.enter?.(ed, this.s); } catch (e) { console.warn('[school] enter', e); }
    this.save(); this.o.onStep?.(this);
    queueMicrotask?.(() => this.check());
  }
  onEvent(type, data) {
    if (!this.s || this.ended) return;
    if (this.demoing && this.demoShow) return; // "Show me" actions do not count
    this.s.events.push({ type, data, t: now() }); if (this.s.events.length > 400) this.s.events.splice(0, 100);
    if (type !== 'store' || this.s.events.length % 3 === 0) this.check();
  }
  isDone() { const st = this.step; if (!st) return false; try { return !!st.done(this.ed, this.s); } catch (e) { return false; } }
  check() {
    if (this.ended || this.finished || this.paused || this.demoing || this._checking) return false;
    this._checking = true;
    try { if (this.isDone()) { this.advance(); return true; } } finally { this._checking = false; }
    return false;
  }
  // The lesson waits while it is hidden, the tab is away or the computer sleeps, so none of that counts. A gap is worth one second at most.
  tickClock() {
    const t = now(), dt = Math.max(0, Math.min(1, (t - this.at) / 1000)); this.at = t;
    if (this.paused || this.finished || (typeof document !== 'undefined' && document.hidden)) return;
    this.spent += dt; this.stuck += dt;
  }
  stalled() { return !this.finished && this.s && this.stuck >= STALL_S; }
  advance() {
    if (this.i + 1 >= this.lesson.steps.length) return this.finish();
    this.enterStep(this.i + 1);
  }
  elapsed() { this.tickClock(); return this.spent; }
  save() {
    if (this.o.persist === false) return;
    const ed = this.ed;
    updateSchool((d) => { d.current = this.finished ? null : { id: this.lesson.id, step: this.i, scratch: ed.store.toJSON(), startedAt: Date.now(), t: Math.round(this.elapsed()) }; });
  }
  finish() {
    if (this.finished) return; this.finished = true;
    const secs = Math.round(this.elapsed()); const id = this.lesson.id; const hand = globalThis.__tbFamily || null;
    let newTrack = null, diploma = false;
    if (this.o.persist !== false) updateSchool((d) => {
      const prev = d.done[id]; d.done[id] = { at: Date.now(), best: prev?.best ? Math.min(prev.best, secs) : secs, runs: (prev?.runs || 0) + 1, ...(hand ? { hands: [...new Set([...(prev?.hands || []), hand])] } : {}) };
      d.current = null;
      const tr = this.o.track; if (tr && !d.stickers[tr.id] && tr.lessons.every((x) => d.done[x])) { d.stickers[tr.id] = Date.now(); newTrack = tr; }
      if (this.o.allTracks && !d.diploma && this.o.allTracks.every((t) => d.stickers[t.id])) { d.diploma = Date.now(); diploma = true; }
    });
    this.o.onFinish?.(this, { secs, newTrack, diploma });
  }
  // ---- maker controls
  pause(on) { this.tickClock(); this.paused = !!on; if (!on) { this.stuck = 0; if (this.s) this.s.t0 = now(); this.check(); } }
  async runDemo(show) {
    const st = this.step; if (!st?.demo || this.demoing) return false;
    const ed = this.ed; const h = ed.history; const mark = h?.undoStack?.length ?? 0;
    const before = { tool: ed.tool, sel: [...ed.selection], panels: [...(ed.ui?.openPanels || [])], mode: ed.ui?.mode, placeType: ed.placeType, search: ed.ui?.search };
    this.demoing = true; this.demoShow = !!show;
    const g = this.o.ghost && show ? { show: true, point: (t, ms) => this.o.ghost.moveTo(ed, t, ms), click: () => this.o.ghost.click(), wait: (ms) => sleep(ms) }
      : { show: false, point: async () => true, click: async () => {}, wait: async () => {} };
    let ok = true;
    try { await st.demo(ed, this.s, g); } catch (e) { ok = false; console.warn('[school] demo failed', this.lesson.id, this.i, e); }
    if (show) {
      await sleep(900);
      // take it all back so the maker does it with their own hands
      try { while (h && h.undoStack.length > mark) ed.undo(); } catch (e) {}
      try { this.s?.afterShow?.(); } catch (e) {} if (this.s) delete this.s.afterShow; // non-undoable demo bits (favourites, filters)
      try { if (globalThis.app?.mode === 'play') globalThis.app.leavePlay?.(); } catch (e) {}
      try {
        if (ed.ui?.mode !== before.mode && before.mode) ed.ui.setMode(before.mode);
        for (const id of [...(ed.ui?.openPanels || [])]) if (!before.panels.includes(id)) ed.ui.closePanel(id);
        if (ed.tool !== before.tool) ed.setTool(before.tool);
        if (ed.ui && ed.ui.search !== before.search && ed.ui.searchInput) { ed.ui.search = before.search || ''; ed.ui.searchInput.value = ed.ui.search; ed.ui.renderGrid?.(); }
        ed.setSelection(before.sel.filter((id) => ed.store.get(id)));
      } catch (e) {}
      this.o.ghost?.hide();
      this.stuck = 0; if (this.s) { this.s.events = []; this.s.t0 = now(); }
      this.demoing = false;
    } else { this.demoing = false; this.check(); }
    return ok;
  }
  showMe() { return this.runDemo(true); }
  doIt() { return this.runDemo(false); }
  async skipStep() {
    // "Skip step" does the step for the maker (later steps build on it), then moves on even if the check still says no
    const i = this.i; await this.runDemo(false);
    if (!this.finished && this.i === i) this.advance();
  }
  restart() {
    const ed = this.ed; this.finished = false; this.L = {};
    try { if (globalThis.app?.mode === 'play') globalThis.app.leavePlay?.(); } catch (e) {}
    try { if (ed.preview?.on) ed.setPreview(false); if (ed.tool !== 'select') ed.setTool('select'); } catch (e) {}
    ed.loadScratch ? ed.loadScratch(lessonLevel(this.lesson)) : ed.store.load(lessonLevel(this.lesson));
    this.at = now(); this.spent = 0; this.enterStep(0);
  }
  end({ keepCurrent = false } = {}) {
    if (this.ended) return; this.ended = true;
    clearInterval(this.timer); try { this.off?.(); } catch (e) {}
    try { this.lesson.cleanup?.(this.ed, this.L); } catch (e) { console.warn('[school] cleanup', e); }
    try { if (globalThis.app?.mode === 'play') globalThis.app.leavePlay?.(); } catch (e) {}
    try { const ed = this.ed; if (ed.preview?.on) ed.setPreview(false); if (ed.ui) { ed.ui.modal?.close?.(); if (ed.ui.mode && ed.ui.mode !== 'level') ed.ui.setMode('level'); for (const id of [...(ed.ui.openPanels || [])]) ed.ui.closePanel(id); } } catch (e) {}
    try { this.ed.restoreLevel?.(); } catch (e) { console.warn('[school] restore', e); }
    if (!keepCurrent && this.o.persist !== false) updateSchool((d) => { if (d.current?.id === this.lesson.id) d.current = null; });
    this.o.onEnd?.(this);
  }
}
function safe(fn) { try { return !!fn(); } catch (e) { return false; } }

// the saved lesson in progress (resume after a reload), or null
export function currentLesson() { return readSchool().current; }
