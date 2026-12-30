// W3-07 (stream W3-npc), V2-09 Story. Quest log (top-right column, placed by hud/layout.js through the .hn-quests root) in cut paper
// (ui/handheld/notices.js). A quest takes one strip with the step he is on; when it begins or something in it changes it opens for a few
// seconds to its name and steps, and a finished quest shows its ticks and folds away. J (when that key is free) or a click opens all of them
// with every step so far, and says how many are still to be found.
// Reads ctx.objectives.quests() (systems/objectives.js). Non-quest goals stay in RulesHud's checklist.
import { h } from '../../editor/dom.js';
import { getBindings } from '../../input/Bindings.js';
import { Sign, say } from '../handheld/sign.js';
import { grid, narrow } from '../handheld/pane.js';
import { C } from '../handheld/style.js';
import { goals, goalsSize, quest, questSize, strip, stripSize } from '../handheld/notices.js';

const OPEN_FOR = 5, FOLD_AFTER = 4.5, MOST = 3; // s a changed quest stays open, s a finished one stays, strips at a time

export class QuestLog {
  constructor(root) {
    this.el = h('div', { class: 'hn-quests sq tb-hidden' }); root.append(this.el); this.signs = [];
    this.t = 0; this.expanded = false; this.at = new Map(); this.first = true; this.clock = 0;
    this.el.addEventListener('click', () => this.toggle());
    this._onKey = (e) => {
      if (!this.ctx || e.repeat || e.code !== 'KeyJ' || e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target; if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      if (!this._jFree()) return;
      this.toggle();
    };
    if (typeof window !== 'undefined') window.addEventListener('keydown', this._onKey);
  }
  _jFree() { try { const b = getBindings(); return !['foot', 'global', 'vehicle', 'swim', 'climb'].some((c) => (b.actionsFor('KeyJ', c) || []).length); } catch (e) { return false; } }
  toggle() { this.expanded = !this.expanded; this.dirty = true; try { this.ctx?.audio?.play?.('ui', { pitch: this.expanded ? 1.2 : 0.9, volume: 0.4 }); } catch (e) {} }
  attach(ctx, on) {
    this.ctx = ctx; this.dirty = true; this.at.clear(); this.first = true; this.clock = 0; this.expanded = false;
    on('objective', () => { this.dirty = true; }); on('signal', () => { this.dirty = true; });
  }
  detach() { this.ctx = null; this.el.classList.add('tb-hidden'); }
  update(dt) {
    this.clock += dt; const O = this.ctx?.objectives; if (!O || typeof O.quests !== 'function') { this.el.classList.add('tb-hidden'); return; }
    this.t += dt; if (!this.dirty && this.t < 0.3) return; this.t = 0; this.dirty = false;
    this.el.style.opacity = this.ctx.cutscene ? '0' : ''; if (this.ctx.cutscene) return;
    const all = (this.ctx.quests?.log() || O.quests()).filter((q) => !q.off || q.done), key = this._jFree() ? { label: 'J' } : null, list = [], tight = narrow(), fight = !!this.el.parentElement?.querySelector('.hx-boss.on');
    for (const q of all) {
      if (!q.active) continue; const sig = JSON.stringify([q.done, q.steps.map((s) => [s.done, s.active, s.ob.n, s.ob.have])]), was = this.at.get(q.name);
      if (!was || was.sig !== sig) this.at.set(q.name, { sig, fresh: !was, t: this.first && q.done ? -99 : this.clock }); const age = this.clock - this.at.get(q.name).t;
      if (q.done && !this.expanded && age > FOLD_AFTER) continue; list.push({ q, open: this.expanded || q.done || (age < OPEN_FOR && !tight && !fight) });
    }
    this.first = false; const shown = this.expanded ? list : list.slice(0, MOST), hidden = all.filter((q) => !q.active).length, left = this.expanded && hidden ? `${hidden} more to find` : list.length > shown.length ? `+${list.length - shown.length}` : '';
    this.el.classList.toggle('tb-hidden', !shown.length && !left); while (this.signs.length < shown.length + 1) { const s = new Sign('sq-card'); this.signs.push(s); this.el.append(s.el); }
    this.signs.forEach((s, i) => { const x = shown[i]; s.el.style.display = x || (left && i === shown.length) ? '' : 'none'; if (x) this._draw(s, x.q, x.open, i ? null : key, tight ? 116 : 142); else if (left && i === shown.length) { const w = [say(left, 200, { color: C.ink })], z = stripSize(w); s.draw(z.w, z.h, 'more' + left, (g) => strip(g, w, z), left); } });
  }
  _draw(sign, q, open, key, width) {
    const row = (s) => { const o = s.ob, count = s.done ? '' : o.type === 'fetch' ? `${Math.min(o.have, o.count)}/${o.count}` : o.count > 1 ? `${o.n}/${o.count}` : ''; return { words: say(s.text, width, { color: s.done ? C.soft : C.ink }), done: !!s.done, count, text: s.text }; };
    const now = q.steps.find((s) => s.active && !s.done), said = q.name + ': ', sig = grid(true).key + JSON.stringify([q.name, open, !!key, q.done, q.optional, q.steps.map((s) => [s.text, s.done, s.active, s.ob.n, s.ob.have])]);
    const only = q.steps.length === 1 && q.name === q.steps[0].text; // a quest that is its one step has no name of its own
    if (only || (!open && now)) { const rows = [row(only ? q.steps[0] : now)], z = goalsSize(rows, true); sign.draw(z.w, z.h, sig, (g) => goals(g, rows, true), (only ? '' : said) + rows[0].text + ' ' + rows[0].count); return; }
    const rows = q.steps.filter((s) => s.active || s.done).map(row), later = q.steps.length - rows.length, o = { name: q.name, rows, note: later && !q.done ? `${later} more ${later === 1 ? 'step' : 'steps'}` : '', key, color: q.done ? C.goldMid : q.optional ? C.blue : C.teal, dark: q.done ? C.goldDark : q.optional ? C.blueDark : C.tealDark }, z = questSize(o);
    sign.draw(z.w, z.h, sig, (g) => quest(g, o), said + rows.map((r) => (r.done ? '\u2713 ' : '') + r.text + ' ' + r.count).join(', ') + ' ' + o.note);
  }
}
