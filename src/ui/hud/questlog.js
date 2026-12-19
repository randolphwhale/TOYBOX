// W3-07 (stream W3-npc), rebuilt for v3 by V2-09 Story. Quest log (top-right column, placed by hud/layout.js through the
// .hn-quests root): one card per started quest with a progress ring, the current step(s) with count bars, finished steps ticked
// off, "n more steps" for one-after-another quests and a Side badge for optional ones. Changes animate: a new quest slides in
// with a NEW ribbon, a finished step pops its check, a finished quest flashes gold and folds away a few seconds later (still
// listed in the expanded journal). Compact by default (current step only); the header (or J when that key is free) expands the
// journal with every step, finished quests and how many quests are still to discover.
// Reads ctx.objectives.quests() (systems/objectives.js). Non-quest goals stay in RulesHud's checklist.
import { h } from '../../editor/dom.js';
import { icon } from '../../editor/icons.js';
import { getBindings } from '../../input/Bindings.js';

const CHECK = '<svg viewBox="0 0 24 24" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
const CSS = `
.hud .hn-quests.sq{gap:8px;pointer-events:none}
.hn-quests.sq .sq-head{display:flex;align-items:center;gap:6px;justify-content:flex-end;font:900 13px var(--font);color:#fff;text-transform:uppercase;letter-spacing:.6px;text-shadow:0 1px 0 rgba(0,0,0,.4);pointer-events:auto;cursor:pointer;user-select:none}
.hn-quests.sq .sq-head kbd{font:900 10px var(--font);background:rgba(255,255,255,.9);color:#1d2140;border-radius:5px;padding:0 5px;text-transform:none}
.hn-quests.sq .sq-head .cnt{background:rgba(255,255,255,.22);border-radius:8px;padding:0 6px;font-size:11px}
.hn-quests.sq .sq-card{position:relative;background:linear-gradient(180deg,rgba(32,36,66,.78),rgba(24,27,52,.72));backdrop-filter:blur(5px);border-radius:16px;padding:9px 11px 9px 10px;color:#fff;font:800 13px var(--font);box-shadow:0 3px 0 rgba(0,0,0,.18),inset 0 0 0 1.5px rgba(255,255,255,.08);transition:opacity .4s,transform .4s,max-height .45s,padding .45s,margin .45s;max-height:420px;overflow:hidden}
.hn-quests.sq .sq-card.new{animation:sqIn .5s cubic-bezier(.3,1.5,.5,1)}
.hn-quests.sq .sq-card .rib{position:absolute;right:-30px;top:8px;transform:rotate(35deg);background:#ffd23f;color:#3a2a00;font:900 9px var(--font);letter-spacing:.8px;padding:2px 30px;opacity:0}
.hn-quests.sq .sq-card.new .rib{opacity:1;animation:sqRib 3.5s forwards}
.hn-quests.sq .sq-card.done{background:linear-gradient(180deg,rgba(40,120,70,.82),rgba(28,90,52,.78))}
.hn-quests.sq .sq-card.flash{animation:sqGold 1.2s}
.hn-quests.sq .sq-card.gone{opacity:0;transform:translateX(30px);max-height:0;padding-top:0;padding-bottom:0;margin:-4px 0}
.hn-quests.sq .sq-top{display:flex;align-items:center;gap:8px}
.hn-quests.sq .sq-ring{flex:none;width:24px;height:24px;border-radius:50%;background:conic-gradient(#ffd23f calc(var(--p)*1turn),rgba(255,255,255,.18) 0);display:grid;place-items:center}
.hn-quests.sq .sq-ring::after{content:'';width:16px;height:16px;border-radius:50%;background:#252a4c}
.hn-quests.sq .sq-card.done .sq-ring{background:#34c768}.hn-quests.sq .sq-card.done .sq-ring::after{display:none}
.hn-quests.sq .sq-ring svg{position:absolute;width:15px;height:15px;stroke:#fff;stroke-width:3.5;display:none}
.hn-quests.sq .sq-card.done .sq-ring svg{display:block}
.hn-quests.sq .sq-top b{flex:1;min-width:0;font:900 14px/1.15 var(--font);color:#ffe27a;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.hn-quests.sq .sq-card.done .sq-top b{color:#d4ffe0}
.hn-quests.sq .sq-top em{font:900 9.5px var(--font);font-style:normal;text-transform:uppercase;letter-spacing:.5px;background:rgba(255,255,255,.2);padding:2px 6px;border-radius:6px}
.hn-quests.sq .sq-top .of{font:900 11px var(--font);color:#cfd6ff;font-variant-numeric:tabular-nums}
.hn-quests.sq .sq-step{display:flex;align-items:flex-start;gap:7px;margin-top:6px;padding-left:3px}
.hn-quests.sq .sq-step .ck{flex:none;width:15px;height:15px;margin-top:1px;border-radius:50%;box-shadow:inset 0 0 0 2px rgba(255,255,255,.75);display:grid;place-items:center}
.hn-quests.sq .sq-step .ck svg{width:11px;height:11px;stroke:transparent;stroke-width:3.5}
.hn-quests.sq .sq-step.done{opacity:.6}
.hn-quests.sq .sq-step.done .ck{background:#34c768;box-shadow:none}.hn-quests.sq .sq-step.done .ck svg{stroke:#fff}
.hn-quests.sq .sq-step.done .lb{text-decoration:line-through;text-decoration-thickness:2px}
.hn-quests.sq .sq-step.pop .ck{animation:sqPop .5s cubic-bezier(.3,1.8,.5,1)}
.hn-quests.sq .sq-step.cur .ck{box-shadow:inset 0 0 0 2px #ffd23f;animation:sqPulse 1.6s infinite}
.hn-quests.sq .sq-step .bd{flex:1;min-width:0}
.hn-quests.sq .sq-step .lb{display:block;line-height:1.25}
.hn-quests.sq .sq-step .bar{display:flex;align-items:center;gap:6px;margin-top:3px}
.hn-quests.sq .sq-step .bar i{flex:1;height:5px;border-radius:4px;background:rgba(255,255,255,.18);overflow:hidden;position:relative}
.hn-quests.sq .sq-step .bar i::after{content:'';position:absolute;inset:0;width:calc(var(--p)*100%);background:linear-gradient(90deg,#7fe0ff,#4da8ff);border-radius:4px;transition:width .35s}
.hn-quests.sq .sq-step .bar span{font:900 11px var(--font);color:#9fe0ff;font-variant-numeric:tabular-nums}
.hn-quests.sq .sq-more{margin-top:6px;padding-left:25px;font:800 11.5px var(--font);color:#b8bfe8;font-style:italic}
.hn-quests.sq .sq-disc{font:800 11.5px var(--font);color:#fff;text-align:right;text-shadow:0 1px 0 rgba(0,0,0,.5);opacity:.85}
@keyframes sqIn{0%{opacity:0;transform:translateX(40px) scale(.9)}100%{opacity:1;transform:none}}
@keyframes sqRib{0%,80%{opacity:1}100%{opacity:0}}
@keyframes sqGold{0%{box-shadow:0 0 0 0 #ffd23f}30%{box-shadow:0 0 0 5px #ffd23f,0 0 28px #ffd23f}100%{box-shadow:0 3px 0 rgba(0,0,0,.18)}}
@keyframes sqPop{0%{transform:scale(.3)}60%{transform:scale(1.35)}100%{transform:scale(1)}}
@keyframes sqPulse{0%,100%{box-shadow:inset 0 0 0 2px #ffd23f}50%{box-shadow:inset 0 0 0 2px #ffd23f,0 0 0 4px rgba(255,210,63,.25)}}
`;
function ensureCss() { if (typeof document === 'undefined' || document.getElementById('sq-css')) return; const s = document.createElement('style'); s.id = 'sq-css'; s.textContent = CSS; document.head.appendChild(s); }
const FOLD_AFTER = 4.5; // s a finished quest stays on screen (compact mode)

export class QuestLog {
  constructor(root) {
    ensureCss();
    this.el = h('div', { class: 'hn-quests sq tb-hidden' }); root.append(this.el);
    this.sig = ''; this.t = 0; this.expanded = false; this.doneAt = new Map(); this.known = null; this.stepDone = new Set(); this.clock = 0;
    this.el.addEventListener('click', (e) => { if (e.target.closest?.('.sq-head')) this.toggle(); });
    this._onKey = (e) => {
      if (!this.ctx || e.repeat || e.code !== 'KeyJ' || e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target; if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      if (!this._jFree()) return;
      this.toggle();
    };
    if (typeof window !== 'undefined') window.addEventListener('keydown', this._onKey);
  }
  _jFree() { try { const b = getBindings(); return !['foot', 'global', 'vehicle', 'swim', 'climb'].some((c) => (b.actionsFor('KeyJ', c) || []).length); } catch (e) { return false; } }
  toggle() { this.expanded = !this.expanded; this.sig = ''; this.dirty = true; try { this.ctx?.audio?.play?.('ui', { pitch: this.expanded ? 1.2 : 0.9, volume: 0.4 }); } catch (e) {} }
  attach(ctx, on) {
    this.ctx = ctx; this.sig = ''; this.dirty = true; this.known = null; this.doneAt.clear(); this.stepDone.clear(); this.clock = 0; this.expanded = false;
    on('objective', () => { this.dirty = true; }); on('signal', () => { this.dirty = true; });
  }
  detach() { this.ctx = null; this.el.classList.add('tb-hidden'); }
  update(dt) {
    this.clock += dt;
    const O = this.ctx?.objectives; if (!O || typeof O.quests !== 'function') { this.el.classList.add('tb-hidden'); return; }
    this.t += dt; if (!this.dirty && this.t < 0.3) return; this.t = 0; this.dirty = false;
    if (this.ctx.cutscene) { this.el.style.opacity = '0'; return; } this.el.style.opacity = '';
    const qs = O.quests();
    for (const q of qs) if (q.done && !this.doneAt.has(q.name)) this.doneAt.set(q.name, this.known ? this.clock : -99);
    const fold = (q) => q.done && !this.expanded && this.clock - (this.doneAt.get(q.name) ?? -99) > FOLD_AFTER;
    const shown = qs.filter((q) => q.active && !(fold(q) && this.clock - (this.doneAt.get(q.name) ?? -99) > FOLD_AFTER + 0.6));
    const hidden = qs.filter((q) => !q.active).length;
    const sig = JSON.stringify([this.expanded, shown.map((q) => [q.name, q.done, fold(q), q.steps.map((s) => [s.text, s.done, s.active, s.ob.n, s.ob.have])]), hidden]);
    if (sig === this.sig) return;
    const first = this.known == null; this.sig = sig;
    if (!qs.length || (!shown.length && !this.expanded)) { this.el.classList.add('tb-hidden'); this.known = new Set(qs.filter((q) => q.active).map((q) => q.name)); return; }
    this.el.classList.remove('tb-hidden');
    const cards = shown.map((q) => this._card(q, first, fold(q)));
    const activeN = qs.filter((q) => q.active && !q.done).length;
    const jkey = this._jFree() ? '<kbd>J</kbd>' : '';
    const head = h('div', { class: 'sq-head', 'data-tip': this.expanded ? 'Show less' : 'Show every step' , html: `${icon('flag', 14)}<span>${this.expanded ? 'Journal' : 'Quests'}</span>${activeN ? `<span class="cnt">${activeN}</span>` : ''}${jkey}` });
    const extra = this.expanded && hidden > 0 ? h('div', { class: 'sq-disc' }, `${hidden} more ${hidden === 1 ? 'quest' : 'quests'} to discover — look for a ! over someone's head`) : null;
    this.el.replaceChildren(...[head, ...cards, extra].filter(Boolean));
    this.known = new Set(qs.filter((q) => q.active).map((q) => q.name));
    // a finished quest folds away after a moment: re-check then
    if (qs.some((q) => q.done && !fold(q))) setTimeout(() => { this.dirty = true; }, (FOLD_AFTER + 0.1) * 1000);
  }
  _card(q, first, folding) {
    const steps = []; const curIdx = q.steps.findIndex((s) => s.active && !s.done);
    const expanded = this.expanded;
    q.steps.forEach((s, k) => {
      const key = q.name + '#' + s.i;
      const isNewDone = s.done && !this.stepDone.has(key) && !first; if (s.done) this.stepDone.add(key);
      if (q.done && !expanded) return;
      if (!s.active && !s.done) return; // future step of a one-after-another quest
      if (s.done && !expanded && !isNewDone && !(q.seq && k === curIdx - 1)) return; // compact: only the step just finished stays
      const o = s.ob; let ct = '', p = 0;
      if (o.type === 'fetch') { ct = s.done ? '' : o.have >= o.count ? 'hand in' : `${o.have}/${o.count}`; p = o.have / o.count; }
      else if (o.count > 1 && !s.done) { ct = `${o.n}/${o.count}`; p = o.n / o.count; }
      const cls = 'sq-step' + (s.done ? ' done' : '') + (isNewDone ? ' pop' : '') + (k === curIdx ? ' cur' : '');
      steps.push(h('div', { class: cls }, h('span', { class: 'ck', html: CHECK }), h('div', { class: 'bd' }, h('span', { class: 'lb' }, s.text), ct ? h('div', { class: 'bar', style: { '--p': Math.max(0, Math.min(1, p)).toFixed(3) } }, h('i'), h('span', {}, ct)) : null)));
    });
    const future = q.steps.filter((s) => !s.active && !s.done).length;
    const more = !q.done && future > 0 ? h('div', { class: 'sq-more' }, `${future} more ${future === 1 ? 'step' : 'steps'}…`) : null;
    const isNew = !first && this.known && !this.known.has(q.name);
    const justDone = q.done && !first && this.clock - (this.doneAt.get(q.name) ?? -99) < 1.2;
    const card = h('div', { class: 'sq-card' + (q.done ? ' done' : '') + (isNew ? ' new' : '') + (justDone ? ' flash' : '') },
      h('div', { class: 'rib' }, 'NEW QUEST'),
      h('div', { class: 'sq-top' }, h('span', { class: 'sq-ring', style: { '--p': (q.done ? 1 : q.progress || 0).toFixed(3) }, html: CHECK }), h('b', {}, q.name),
        q.optional && !q.done ? h('em', {}, 'side') : null, q.total > 1 ? h('span', { class: 'of' }, `${q.doneCount}/${q.total}`) : null),
      ...steps, more);
    if (folding) { // slide out, then drop from the list on the next refresh
      const go = () => card.classList.add('gone');
      if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => requestAnimationFrame(go)); else go();
      setTimeout(() => { this.dirty = true; }, 700);
    }
    return card;
  }
}
