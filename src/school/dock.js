// W5a-SCHOOL. The lesson dock (V3_WAVE5 3.2): small card bottom-left, never modal, drag the header to move it, Esc hides it (the lesson
// pauses; a "Resume lesson" pill brings it back). Skip step / Skip lesson / Restart are always visible; "Show me" and "Do it for me"
// appear once a step has stalled for 20 s. Lesson text markup: [Key] -> a key cap, **bold**, `{action}` play tokens go through glyphText.
import { Pointer, Ghost } from './target.js';
import { ensureSchoolCss } from './css.js';
import { STALL_S } from './engine.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
let glyphText = null;
import('../input/glyphs.js').then((m) => { glyphText = m.glyphText; }).catch(() => {});
export function markup(s) {
  let t = esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\*([^*\s][^*]*?)\*/g, '<i>$1</i>').replace(/\[([^\]\s][^\]]{0,14})\]/g, (m, k) => k.split('+').map((x) => `<kbd>${x.trim()}</kbd>`).join('+'));
  if (glyphText && /\{[a-z:]+\}/i.test(t)) { try { t = glyphText(t, { html: true }); } catch (e) {} }
  return t;
}
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const btn = (cls, html, on) => { const b = el('button', cls, html); b.type = 'button'; b.addEventListener('click', (e) => { e.stopPropagation(); on(e); }); b.addEventListener('pointerdown', (e) => e.stopPropagation()); return b; };
const fmtT = (s) => Math.floor(s / 60) + ':' + String(Math.round(s % 60)).padStart(2, '0');

export class Dock {
  constructor(ed, { root, track, onSkipLesson, onRestart, onClose, onNext, onBook } = {}) {
    ensureSchoolCss();
    this.ed = ed; this.root = root || document.getElementById('ui') || document.body; this.track = track; this.h = { onSkipLesson, onRestart, onClose, onNext, onBook };
    this.pointer = new Pointer(this.root); this.ghost = new Ghost(this.root);
    this.card = el('div', 'tb-school-dock'); this.card.setAttribute('role', 'dialog'); this.card.setAttribute('aria-label', 'Lesson');
    this.card.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.pill = btn('tb-school-pill tb-hidden', 'Lesson paused: resume', () => this.hide(false));
    this.root.append(this.card, this.pill);
    try { const r = ed.ui?.palette?.getBoundingClientRect?.(); if (r && r.width && r.right < innerWidth * 0.45) { this.card.style.left = Math.round(r.right + 12) + 'px'; this.pill.style.left = this.card.style.left; } } catch (e) {}
    this.hidden = false; this.runner = null; this.lastKey = '';
    this.onKey = (e) => {
      if (e.code !== 'Escape' || !this.runner || this.hidden || this.runner.finished) return;
      if (globalThis.app?.mode === 'play' || document.querySelector('.gb-root')?.isConnected) return; // in play Esc pauses; on the Game Board it closes the board
      const ui = ed.ui; const busy = ui?.modal?.open || ed.selection.size || ed.tool !== 'select' || ed.ptr || ui?.corePop || ed.corePop || (ui && [...(ui.openPanels || [])].length);
      if (this.hover || !busy) { e.preventDefault(); e.stopPropagation(); this.hide(true); }
    };
    addEventListener('keydown', this.onKey, true);
    this.card.addEventListener('pointerenter', () => { this.hover = true; }); this.card.addEventListener('pointerleave', () => { this.hover = false; });
    this.raf = 0; const loop = () => { this.raf = requestAnimationFrame(loop); this.frame(); }; this.raf = requestAnimationFrame(loop);
  }
  attach(runner) { this.runner = runner; this.lastKey = ''; this.render(); }
  hide(on) { this.hidden = !!on; this.card.classList.toggle('tb-hidden', this.hidden); this.pill.classList.toggle('tb-hidden', !this.hidden); this.runner?.pause(this.hidden); if (this.hidden) this.pointer.hide(); this.lastKey = ''; }
  dragify(head) {
    head.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button')) return; const r = this.card.getBoundingClientRect(); const dx = e.clientX - r.left, dy = e.clientY - r.top;
      const mv = (ev) => { Object.assign(this.card.style, { left: Math.max(4, Math.min(innerWidth - r.width - 4, ev.clientX - dx)) + 'px', top: Math.max(4, Math.min(innerHeight - 60, ev.clientY - dy)) + 'px', bottom: 'auto' }); };
      const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); };
      addEventListener('pointermove', mv); addEventListener('pointerup', up);
    });
  }
  frame() {
    const r = this.runner; if (!r) return;
    const inPlay = globalThis.app?.mode === 'play';
    this.card.classList.toggle('play', inPlay);
    const key = [r.i, r.finished, inPlay, r.stalled(), r.demoing, this.hidden].join('|');
    if (key !== this.lastKey) { this.lastKey = key; this.render(); }
    if (!this.hidden && !r.finished && !inPlay) this.pointer.show(r.step?.target || null); else this.pointer.hide();
    this.pointer.tick(this.ed);
  }
  render() {
    const r = this.runner; if (!r) return; const L = r.lesson, st = r.step, tr = this.track;
    const c = this.card; c.replaceChildren();
    const head = el('div', 'sd-head');
    const chip = el('span', 'sd-chip', esc(tr ? tr.short || tr.title : 'Lesson')); chip.style.background = tr?.color || 'var(--blue)';
    head.append(chip, el('span', 'sd-title', esc(L.title)), btn('sd-x', '&times;', () => this.hide(true)));
    head.lastChild.setAttribute('data-tip', 'Hide the lesson (Esc). It waits for you.'); head.lastChild.setAttribute('aria-label', 'Hide the lesson');
    this.dragify(head); c.append(head);
    if (r.finished) {
      const secs = Math.round(r.doneSecs ?? r.elapsed());
      c.append(el('div', 'sd-done', 'Lesson done! ' + fmtT(secs)), el('p', 'sd-sub', markup(L.finish?.say || 'You made it yourself. Play it again, or keep building on it.')));
      if (r.reward) c.append(el('p', 'sd-say', markup(r.reward)));
      const row = el('div', 'sd-row');
      if (L.finish?.play !== false) row.append(btn('tb-act go', 'Play it', () => { try { this.ed.play(); } catch (e) {} }));
      if (this.h.onNext) row.append(btn('tb-act primary', 'Next lesson', () => this.h.onNext()));
      row.append(btn('tb-act', 'Back to my level', () => this.h.onClose?.()));
      c.append(row);
      const foot = el('div', 'sd-foot'); foot.append(btn('', 'Maker School', () => this.h.onBook?.()), btn('', 'Restart', () => this.h.onRestart?.())); c.append(foot);
      return;
    }
    const n = L.steps.length;
    const dots = el('div', 'sd-steps'); for (let i = 0; i < n; i++) { const d = el('i', i < r.i ? 'done' : i === r.i ? 'on' : ''); dots.append(d); }
    c.append(dots);
    c.append(el('div', 'sd-say', markup(st?.say || '')));
    if (st?.sub) c.append(el('p', 'sd-sub', markup(st.sub)));
    if (r.demoing) c.append(el('p', 'sd-sub', 'Watch the see-through cursor…'));
    else if (r.stalled()) {
      const help = el('div', 'sd-help');
      if (st?.demo) help.append(btn('tb-act primary', 'Show me', () => r.showMe()), btn('tb-act', 'Do it for me', () => r.doIt()));
      c.append(help);
    }
    const foot = el('div', 'sd-foot');
    foot.append(el('span', 'sd-sub', `Step ${r.i + 1} of ${n}`), btn('', 'Skip step', () => r.skipStep()), btn('', 'Skip lesson', () => this.h.onSkipLesson?.()), btn('', 'Restart', () => this.h.onRestart?.()));
    foot.firstChild.style.margin = '4px 0 0';
    c.append(foot);
  }
  dispose() { cancelAnimationFrame(this.raf); removeEventListener('keydown', this.onKey, true); this.pointer.dispose(); this.ghost.dispose(); this.card.remove(); this.pill.remove(); this.runner = null; }
}
