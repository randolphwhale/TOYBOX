// S2 / V2-10. Rules HUD (top right): objective tracker with progress bars, scoreboard (you vs rival), race timer with ring
// counter, time-limit bar and splits. Reads ctx.objectives (list, mode, progress, done, text, race) and ctx.game.score.
// Objective tracker (V2-10): expanded for 6 s at the start and after any progress, then it compacts to the current goal only
// (no header, no bars, done goals folded away) so the corner stays quiet; labels expand `{action}` glyph tokens.
import { h } from '../../editor/dom.js';
import { glyphSegs } from '../../input/glyphs.js';
import { grid, narrow } from '../handheld/pane.js';
import { C } from '../handheld/style.js';
import { Sign, say, plain } from '../handheld/sign.js';
import { goals, goalsSize, score, scoreSize, race, raceSize } from '../handheld/notices.js';

const wall = () => (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;
const EXPAND_SECS = 6;

const fmt = (t) => { t = Math.max(0, t || 0); const m = Math.floor(t / 60), s = t % 60; return m ? `${m}:${s.toFixed(2).padStart(5, '0')}` : s.toFixed(2); };

export class RulesHud {
  constructor(root) {
    this.el = h('div', { class: 'hx-right' });
    this.scoreS = new Sign('hx-score tb-hidden'); this.score = this.scoreS.el; this.raceS = new Sign('hx-race tb-hidden'); this.race = this.raceS.el; this.objS = new Sign('hx-obj tb-hidden'); this.obj = this.objS.el;
    this.el.append(this.score, this.race, this.obj);
    root.append(this.el);
    this.ctx = null;
  }
  attach(ctx, on) {
    this.ctx = ctx; this.rows = []; this.objSig = ''; this.L = {}; this._list = null; this.vs = undefined; this.hop = null;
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
    const plain = list.filter((o) => !o.quest).length;  // W3-07: quest objectives live in the quest log (ui/hud/questlog.js)
    this.obj.classList.toggle('tb-hidden', !plain); this.rows = [];
    this.note = O?.mode === 'any' ? 'any one' : plain > 1 ? 'all' : ''; this.rows = list.map(() => ({ last: {} }));
  }
  _buildScore() { this.score.classList.toggle('tb-hidden', !this.showScore); }
  _bumpScore(team) { this.hop = { rival: team === 'rival', at: wall() }; }
  update(dt) {
    const ctx = this.ctx; if (!ctx) return; const O = ctx.objectives;
    if (O && O.list !== this._list) { this._list = O.list; this._buildObj(); this.L.cur = undefined; this.expand(); }
    // checklist
    this.rows.forEach((r, i) => {
      const o = O.list[i]; if (!o) return; const L = r.last; r.txt = typeof O.text === 'function' ? O.text(i) : o.label || o.type;
      const done = r.done = !!O.done?.(i); if (L.done !== done) { if (L.done === false && done) { this.expand(4); const left = O.list.filter((x, j) => !x.quest && !O.done?.(j)).length; if (left > 0) { try { ctx.hud?.toast?.('Goal complete!', 1800, 'good'); } catch (e) {} } } L.done = done; }
      r.count = o.type === 'survive' ? (done ? '' : `${Math.max(0, o.count - o.n)}s`) : o.type === 'race' ? (done ? '' : `${o.n}/${o.count}`) : o.count > 1 ? `${o.n}/${o.count}` : '';
      if (L.ct !== r.count) { if (L.ct !== undefined && o.n > (L.n ?? 0) && o.type !== 'survive') this.expand(); L.ct = r.count; L.n = o.n; }
      r.part = o.count > 1 && o.type !== 'reach_goal' ? Math.round((O.progress?.(i) ?? 0) * 60) / 60 : -1; r.show = !o.quest;
    });
    // compact tracker: only the current goal once nothing has changed for a while, and always on a narrow screen
    const mini = (narrow() || wall() > (this.openUntil || 0)) && this.rows.length > 0; if (this.L.mini !== mini) { this.L.mini = mini; this.obj.classList.toggle('mini', mini); }
    let list = this.rows.filter((r) => r.show && r.txt != null); if (mini) list = list.filter((r) => !r.done).slice(0, 1).map((r) => ({ ...r, part: -1 })); this.obj.style.display = list.length ? '' : 'none';
    if (list.length) {
      const sig = grid(true).key + mini + this.note + JSON.stringify(list.map((r) => [r.txt, r.done, r.count, r.part])) + glyphSegs('{jump}{action}{attack}').map((q) => q.key?.label).join();
      if (this.L.obj !== sig) { this.L.obj = sig; list = list.map((r) => { const segs = glyphSegs(r.txt); return { ...r, segs, words: say(segs, narrow() ? 116 : 150, { color: r.done ? C.soft : C.ink }) }; }); const s = goalsSize(list, mini); this.objS.draw(s.w, s.h, sig, (g) => goals(g, list, mini, this.note), (mini ? '' : 'Goals ') + list.map((r) => plain(r.segs) + (r.count ? ' ' + r.count : '')).join(', ')); }
    }
    // score
    if (this.showScore) {
      const a = ctx.game?.score?.get?.('player') ?? 0, b = ctx.game?.score?.get?.('rival') ?? 0, rival = b > 0 || (this.vs ??= (ctx.level?.parts || []).some((p) => p?.props?.team === 'rival')), t = this.hop ? wall() - this.hop.at : 9, hop = t < 0.07 ? 4 : t < 0.14 ? 2 : 0;
      const sides = [{ name: 'You', text: String(a), color: C.teal, dark: C.tealDark, hop: this.hop?.rival ? 0 : hop }]; if (rival) sides.push({ name: 'Rival', text: String(b), color: C.red, dark: C.redDark, hop: this.hop?.rival ? hop : 0 });
      const s = scoreSize(sides); this.scoreS.draw(s.w, s.h, JSON.stringify(sides), (g) => score(g, sides), sides.map((x) => x.name + ' ' + x.text).join(', '));
    }
    // race
    const R = O?.race;
    if (!R) { if (!this.race.classList.contains('tb-hidden')) this.race.classList.add('tb-hidden'); return; }
    this.race.classList.remove('tb-hidden');
    const tt = R.limit > 0 && !R.finished && R.active ? Math.max(0, R.limit - R.t) : R.t;
    const low = R.limit > 0 && R.active && R.limit - R.t < 5, tag = R.finished ? 'Finished!' : R.total ? (R.active ? (R.k >= R.total ? 'To the finish!' : `Ring ${R.k + 1}/${R.total}`) : `Go to ring ${R.rings[0]}`) : 'Reach the finish';
    this.race.classList.toggle('fin', !!R.finished); this.race.classList.toggle('wait', !R.active && !R.finished); const n = R.splits?.length || 0, splits = [];
    for (let i = Math.max(1, n - 3); i < n; i++) splits.push([R.finished && i === n - 1 ? 'Finish' : `Ring ${R.rings[i] ?? i + 1}`, `${fmt(R.splits[i])}  +${(R.splits[i] - R.splits[i - 1]).toFixed(1)}`]);
    const o = { time: fmt(tt), tag, low, done: !!R.finished, wait: !R.active && !R.finished, left: R.limit > 0 && R.active ? Math.round(Math.max(0, Math.min(1, 1 - R.t / R.limit)) * 100) / 100 : -1, splits }, s = raceSize(o);
    this.raceS.draw(s.w, s.h, JSON.stringify(o), (g) => race(g, o), `${o.time} ${tag}`);
  }
}
