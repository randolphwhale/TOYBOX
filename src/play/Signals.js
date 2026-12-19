// Stream A (W3-logic extends; v3 Wave 1 Rules stream owns). Switch channels: FREE-FORM names ('A'..'H' stay the editor defaults;
// any non-empty string works: 'Bridge', 'alarm', '~btn3' for private wired signals). Names are trimmed; case is kept (they are labels).
// get/set/toggle; changes fan out through onChange(ch, on) (World forwards them to every entity's onSignal(channel, on, ctx) and
// emits events 'signal' (ch, on)).
// W3-01 additions (all optional, backward compatible):
//   pulse(ch)               -> set ON then OFF at once (an edge: listeners see on=true then on=false)
//   value(ch) / setValue(ch, n) -> numeric side value per channel (counters, displays); emits to value listeners
//   subscribe(fn(ch, on)) -> unsubscribe   systems that are not entities (director, waves, rules) can listen without World help
//   onValue(fn(ch, n))    -> unsubscribe
//   changedAt(ch)         -> performance-clock seconds of the last change (wire flashes), lastOn(ch) -> last ON time
//   active()              -> array of channels currently ON
// v3 additions:
//   norm(ch) -> string|null    the canonical channel name (trimmed string; null for '', null, undefined, objects)
//   on(ch, fn(on, ch)) -> unsubscribe   listen to ONE channel
//   names() -> string[]        every channel touched this run (set, valued or listened to), in first-use order
//   has(ch) -> bool            the channel was touched this run
//   count(ch) -> number        how many times it changed this run (wire activity, rule log)
//   snapshot() -> {[ch]: bool} current states (debug / tests)
//   suppressed                 fan-outs skipped by the loop guard this run; onLoop(fn(ch, on)) -> unsubscribe (rule log)
// Loop guard: nested set() calls deeper than 8 are stored but not fanned out (feedback loops cannot hang the game).
const nowS = () => (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000; // determinism-ok: changedAt/lastOn are UI timestamps (wire glow, rule log), never read by sim
const MAX_DEPTH = 8;
export const normChannel = (ch) => {
  if (ch == null) return null;
  if (typeof ch === 'number' && Number.isFinite(ch)) return String(ch);
  if (typeof ch !== 'string') return null;
  const s = ch.trim(); return s ? s : null;
};
export class Signals {
  constructor(onChange = null) { this.onChange = onChange; this._depth = 0; this._init(); }
  _init() {
    this.state = Object.create(null); this._subs = new Set(); this._vsubs = new Set(); this._vals = Object.create(null);
    this._t = Object.create(null); this._on = Object.create(null); this._ch = new Map(); this._seen = new Map(); this._loop = new Set(); this.suppressed = 0;
  }
  // Restore resting levels before devices subscribe, without replaying edges.
  seed(rows) {
    for(const [name,on,n] of rows||[]){
      const ch=normChannel(name);if(!ch)continue;
      this._touch(ch);this.state[ch]=!!on;
      if(Number.isFinite(n))this._vals[ch]=n;
    }
  }
  norm(ch) { return normChannel(ch); }
  _touch(ch) { if (!this._seen.has(ch)) this._seen.set(ch, 0); }
  get(ch) { ch = normChannel(ch); return ch != null && !!this.state[ch]; }
  set(ch, on) {
    on = !!on; ch = normChannel(ch); if (ch == null) return on;
    this._touch(ch);
    if (!!this.state[ch] === on) return on;
    this.state[ch] = on; const t = nowS(); this._t[ch] = t; if (on) this._on[ch] = t;
    this._seen.set(ch, (this._seen.get(ch) || 0) + 1);
    if (this._depth < MAX_DEPTH) {
      this._depth++;
      try {
        if (this.onChange) this.onChange(ch, on);
        const one = this._ch.get(ch);
        if (one && one.size) for (const fn of [...one]) { try { fn(on, ch); } catch (e) { console.error('[signals]', e); } }
        if (this._subs.size) for (const fn of [...this._subs]) { try { fn(ch, on); } catch (e) { console.error('[signals]', e); } }
      } finally { this._depth--; }
    } else {
      this.suppressed++;
      for (const fn of [...this._loop]) { try { fn(ch, on); } catch (e) { console.error('[signals]', e); } }
    }
    return on;
  }
  toggle(ch) { return this.set(ch, !this.get(ch)); }
  pulse(ch) { ch = normChannel(ch); if (ch == null) return; if (this.get(ch)) this.set(ch, false); this.set(ch, true); this.set(ch, false); }
  value(ch) { ch = normChannel(ch); const v = ch == null ? undefined : this._vals[ch]; return Number.isFinite(v) ? v : 0; }
  setValue(ch, n) {
    ch = normChannel(ch); if (ch == null) return 0; n = Number.isFinite(+n) ? +n : 0;
    this._touch(ch);
    if (this._vals[ch] === n) return n; this._vals[ch] = n; this._t[ch] = nowS();
    if (this._vsubs.size) for (const fn of [...this._vsubs]) { try { fn(ch, n); } catch (e) { console.error('[signals]', e); } }
    return n;
  }
  subscribe(fn) { if (typeof fn !== 'function') return () => {}; this._subs.add(fn); return () => this._subs.delete(fn); }
  on(ch, fn) {
    ch = normChannel(ch); if (ch == null || typeof fn !== 'function') return () => {};
    this._touch(ch); let s = this._ch.get(ch); if (!s) this._ch.set(ch, (s = new Set())); s.add(fn);
    return () => s.delete(fn);
  }
  onValue(fn) { if (typeof fn !== 'function') return () => {}; this._vsubs.add(fn); return () => this._vsubs.delete(fn); }
  onLoop(fn) { if (typeof fn !== 'function') return () => {}; this._loop.add(fn); return () => this._loop.delete(fn); }
  changedAt(ch) { ch = normChannel(ch); return ch == null ? -1e9 : this._t[ch] ?? -1e9; }
  lastOn(ch) { ch = normChannel(ch); return ch == null ? -1e9 : this._on[ch] ?? -1e9; }
  active() { return Object.keys(this.state).filter((k) => this.state[k]); }
  names() { return [...this._seen.keys()]; }
  has(ch) { ch = normChannel(ch); return ch != null && this._seen.has(ch); }
  count(ch) { ch = normChannel(ch); return (ch != null && this._seen.get(ch)) || 0; }
  snapshot() { const o = {}; for (const k of this._seen.keys()) o[k] = !!this.state[k]; return o; }
  reset() { this._init(); }
}
