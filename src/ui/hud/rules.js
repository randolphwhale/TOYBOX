// S2 / V2-10. Rules HUD (top right): objective tracker with progress bars, scoreboard (you vs rival), race timer with ring
// counter, time-limit bar and splits. Reads ctx.objectives (list, mode, progress, done, text, race) and ctx.game.score.
// Objective tracker (V2-10): expanded for 6 s at the start and after any progress, then it compacts to the current goal only
// (no header, no bars, done goals folded away) so the corner stays quiet; labels expand `{action}` glyph tokens.
import { h, esc } from '../../editor/dom.js';
import { icon } from '../../editor/icons.js';
import { glyphText } from '../../input/glyphs.js';

const wall = () => (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;
const EXPAND_SECS = 6;

const fmt = (t) => { t = Math.max(0, t || 0); const m = Math.floor(t / 60), s = t % 60; return m ? `${m}:${s.toFixed(2).padStart(5, '0')}` : s.toFixed(2); };
const CHECK = '<svg viewBox="0 0 24 24" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';

export class RulesHud {
  constructor(root) {
    this.el = h('div', { class: 'hx-right' });
    this.score = h('div', { class: 'hx-score tb-hidden' });
    this.race = h('div', { class: 'hx-race hx-panel tb-hidden' });
    this.obj = h('div', { class: 'hx-obj hx-panel tb-hidden' });
    this.el.append(this.score, this.race, this.obj);
    root.append(this.el);
    this.ctx = null;
  }
  attach(ctx, on) {
    this.ctx = ctx; this.rows = []; this.objSig = ''; this.L = {}; this.raceSig = ''; this._list = null;
    this._buildObj(); this.expand();
    const hasGoals = (ctx.level?.parts || []).some((p) => p && /goal|hoop|target/.test(p.type || '') && ctx.registry?.getDef?.(p.type)?.category === 'sports');
    this.showScore = hasGoals || (ctx.objectives?.list || []).some((o) => o.type === 'score');
    this._buildScore();
    on('objective', () => { this.dirty = true; this.expand(); });
    on('score', (p) => { this.showScore = true; this._buildScore(); this._bumpScore(p?.team); });
  }
  detach() { this.ctx = null; }
  expand(secs = EXPAND_SECS) { this.openUntil = wall() + secs; }
  _buildObj() {
    const O = this.ctx?.objectives, list = O?.list || [];
    const plain = list.filter((o) => !o.quest).length; // W3-07: quest objectives live in the quest log (ui/hud/questlog.js)
    this.obj.classList.toggle('tb-hidden', !plain); this.rows = [];
    if (!list.length) { this.obj.replaceChildren(); return; }
    const head = h('div', { class: 'hx-objh', html: icon('flag', 16) + '<span>Goals</span>' + (O.mode === 'any' ? '<em>any one</em>' : plain > 1 ? '<em>all</em>' : '') });
    const rows = list.map((o, i) => {
      const ck = h('span', { class: 'ck', html: CHECK }), lb = h('span', { class: 'lb' }), ct = h('span', { class: 'ct hx-num' }), bi = h('i'), bar = h('span', { class: 'bar' }, bi);
      const el = h('div', { class: 'hx-oi' }, ck, lb, ct, bar); if (o.quest) el.style.display = 'none';
      return { el, lb, ct, bi, bar, last: {} };
    });
    this.obj.replaceChildren(head, ...rows.map((r) => r.el)); this.rows = rows;
  }
  _buildScore() {
    if (!this.showScore) { this.score.classList.add('tb-hidden'); return; }
    if (!this.youB) {
      this.youB = h('b', { class: 'hx-num' }, '0'); this.rivB = h('b', { class: 'hx-num' }, '0');
      this.youD = h('div', { class: 'you' }, h('small', {}, 'You'), this.youB); this.rivD = h('div', { class: 'riv' }, h('small', {}, 'Rival'), this.rivB);
      this.score.replaceChildren(this.youD, this.rivD);
    }
    this.score.classList.remove('tb-hidden');
  }
  _bumpScore(team) { const d = team === 'rival' ? this.rivD : this.youD; if (!d) return; d.classList.remove('bump'); void d.offsetWidth; d.classList.add('bump'); }
  update(dt) {
    const ctx = this.ctx; if (!ctx) return; const O = ctx.objectives;
    if (O && O.list !== this._list) { this._list = O.list; this._buildObj(); this.L.cur = undefined; this.expand(); }
    // checklist
    this.rows.forEach((r, i) => {
      const o = O.list[i]; if (!o) return; const L = r.last;
      const txt = typeof O.text === 'function' ? O.text(i) : o.label || o.type; if (L.txt !== txt) { try { r.lb.innerHTML = glyphText(esc(txt)); } catch (e) { r.lb.textContent = txt; } L.txt = txt; }
      const done = !!O.done?.(i); if (L.done !== done) { r.el.classList.toggle('done', done); if (L.done === false && done) { this.expand(4); const left = O.list.filter((x, j) => !x.quest && !O.done?.(j)).length; if (left > 0) { try { ctx.hud?.toast?.('Goal complete!', 1800, 'good'); } catch (e) {} } } L.done = done; }
      let ct = '';
      if (o.type === 'survive') ct = done ? '' : `${Math.max(0, o.count - o.n)}s`;
      else if (o.type === 'race') ct = done ? '' : `${o.n}/${o.count}`;
      else if (o.count > 1) ct = `${o.n}/${o.count}`;
      if (L.ct !== ct) { if (L.ct !== undefined && o.n > (L.n ?? 0)) { r.el.classList.remove('bump'); void r.el.offsetWidth; r.el.classList.add('bump'); if (o.type !== 'survive') this.expand(); } r.ct.textContent = ct; L.ct = ct; L.n = o.n; }
      const pr = Math.round((O.progress?.(i) ?? 0) * 100) / 100, showBar = o.count > 1 && o.type !== 'reach_goal';
      if (L.pr !== pr) { r.bi.style.transform = `scaleX(${pr})`; L.pr = pr; }
      if (L.sb !== showBar) { r.bar.style.display = showBar ? '' : 'none'; L.sb = showBar; }
    });
    // compact tracker: only the current goal once nothing has changed for a while
    const mini = wall() > (this.openUntil || 0) && this.rows.length > 0;
    if (this.L.mini !== mini) { this.L.mini = mini; this.obj.classList.toggle('mini', mini); }
    if (mini) { const cur = this.rows.findIndex((r, i) => O.list[i] && !O.list[i].quest && !O.done?.(i)); if (this.L.cur !== cur) { this.L.cur = cur; this.rows.forEach((r, i) => r.el.classList.toggle('cur', i === cur)); } }
    // score
    if (this.showScore && this.youB) {
      const a = ctx.game?.score?.get?.('player') ?? 0, b = ctx.game?.score?.get?.('rival') ?? 0;
      if (this.L.a !== a) { this.youB.textContent = String(a); this.L.a = a; }
      if (this.L.b !== b) { this.rivB.textContent = String(b); this.L.b = b; }
      const rivShow = b > 0 || (ctx.level?.parts || []).some((p) => p?.props?.team === 'rival');
      if (this.L.rs !== rivShow) { this.rivD.style.display = rivShow ? '' : 'none'; this.L.rs = rivShow; }
    }
    // race
    const R = O?.race;
    if (!R) { if (!this.race.classList.contains('tb-hidden')) this.race.classList.add('tb-hidden'); return; }
    this.race.classList.remove('tb-hidden');
    if (!this.rt) {
      this.rtB = h('b', { class: 'hx-num' }); this.rtS = h('span', {}); this.rt = h('div', { class: 'rt' }, this.rtB, this.rtS);
      this.limI = h('i'); this.lim = h('div', { class: 'lim' }, this.limI); this.sp = h('div', { class: 'sp' });
      this.race.replaceChildren(this.rt, this.lim, this.sp);
    }
    const tt = R.limit > 0 && !R.finished && R.active ? Math.max(0, R.limit - R.t) : R.t;
    const tx = fmt(tt); if (this.L.rt !== tx) { this.rtB.textContent = tx; this.L.rt = tx; }
    const low = R.limit > 0 && R.active && R.limit - R.t < 5; if (this.L.low !== low) { this.rtB.classList.toggle('low', low); this.L.low = low; }
    const tag = R.finished ? 'Finished!' : R.total ? (R.active ? `Ring ${Math.min(R.k + 1, R.total)}/${R.total}` + (R.k >= R.total ? ' → Finish' : '') : `Go to ring ${R.rings[0]}`) : 'Reach the finish';
    if (this.L.tag !== tag) { this.rtS.textContent = tag; this.L.tag = tag; }
    this.race.classList.toggle('fin', !!R.finished); this.race.classList.toggle('wait', !R.active && !R.finished);
    const lk = R.limit > 0 ? Math.max(0, Math.min(1, 1 - R.t / R.limit)) : -1;
    if (this.L.lk !== lk) { this.lim.style.display = lk >= 0 && R.active ? '' : 'none'; if (lk >= 0) this.limI.style.transform = `scaleX(${lk})`; this.L.lk = lk; }
    const n = R.splits?.length || 0;
    if (this.L.sn !== n) {
      this.L.sn = n; const rows = [];
      for (let i = Math.max(1, n - 3); i < n; i++) { const d = R.splits[i] - R.splits[i - 1]; const last = R.finished && i === n - 1; rows.push(h('div', {}, h('em', {}, last ? 'Finish' : `Ring ${R.rings[i] ?? i + 1}`), h('span', { class: 'hx-num' }, `${fmt(R.splits[i])}  +${d.toFixed(1)}`))); }
      this.sp.replaceChildren(...rows);
    }
  }
}
