// V2-05 Rules and wires (owns). In-play rule debug HUD (rules_vocab 7 "Rule log", editor_ux 17.2), mounted by logic/overlay.js.
//   F9        cycle: off -> Log -> Watch -> off
//   Shift+F9  clear the log view (the full log is kept for the editor)
// Log: rolling list in the same sentences as the cards ("0:42 Bridge appears — fired", "0:51 Gate — conditions not met (Keys is 0)"),
//      each line with its rule's colour; loops, budget overflow and broken references stand out.
// Watch: every rule with its live state (waiting / fired xN / done / off / paused by a loop / broken) and progress toward its
//      trigger ("4 / 6 collected", "Keys 2 / 3"), so a maker sees why something has not happened yet.
// The last session's log is kept (getLastRuleLog) for the editor's Rules tab: "Last play", click a line to open its card.
const CSS = `
.tbd{position:absolute;left:14px;top:112px;width:min(560px,46vw);max-height:min(52vh,calc(100vh - 220px));z-index:39;display:none;flex-direction:column;
  background:rgba(12,15,28,.88);color:#e6ebff;border-radius:14px;box-shadow:0 8px 30px rgba(0,0,0,.4),0 0 0 1px rgba(255,255,255,.06) inset;
  font:600 12.5px/1.45 ui-monospace,Menlo,Consolas,monospace;pointer-events:none;overflow:hidden;backdrop-filter:blur(6px)}
.tbd.on{display:flex;animation:tbdIn .16s ease-out}
@keyframes tbdIn{from{opacity:0;transform:translateY(-6px)}to{opacity:1;transform:none}}
.tbd-h{display:flex;align-items:center;gap:8px;padding:9px 12px 7px;font:800 11.5px var(--font,system-ui,sans-serif);letter-spacing:.06em;text-transform:uppercase;color:#ffd23f;border-bottom:1px solid rgba(255,255,255,.08)}
.tbd-h .tabs{display:flex;gap:4px;margin-left:4px}
.tbd-h .tabs span{padding:2px 7px;border-radius:6px;color:#8d97c4;letter-spacing:.04em}
.tbd-h .tabs span.on{background:#ffd23f;color:#1b1f33}
.tbd-h .st{margin-left:auto;color:#aab3dd;letter-spacing:.02em;text-transform:none;font-weight:700}
.tbd-b{padding:7px 12px 9px;overflow:hidden;display:flex;flex-direction:column;gap:1px}
.tbd-l{display:flex;gap:7px;align-items:baseline;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;padding:1px 0}
.tbd-l.new{animation:tbdNew .9s ease-out}
@keyframes tbdNew{from{background:rgba(255,210,63,.22)}to{background:transparent}}
.tbd-l u{text-decoration:none;color:#6f79a6;flex:none;min-width:3.4ch;text-align:right}
.tbd-l i{flex:none;width:8px;height:8px;border-radius:50%;background:var(--c,#6f79a6);align-self:center}
.tbd-l span{overflow:hidden;text-overflow:ellipsis}
.tbd-l.k-fired span{color:#a6ffc1}.tbd-l.k-blocked span{color:#ffd88a}.tbd-l.k-loop span,.tbd-l.k-error span{color:#ff8a94}
.tbd-l.k-budget span,.tbd-l.k-warn span{color:#ffb878}.tbd-l.k-test span{color:#9fdcff}.tbd-l.k-cond span{color:#d2c4ff}.tbd-l.k-event span{color:#8d97c4}
.tbd-r{display:flex;gap:8px;align-items:center;white-space:nowrap;padding:2px 0}
.tbd-r i{flex:none;width:8px;height:8px;border-radius:50%;background:var(--c)}
.tbd-r b{font-weight:700;overflow:hidden;text-overflow:ellipsis;flex:1;min-width:0;color:#e6ebff}
.tbd-r em{font-style:normal;color:#aab3dd;flex:none}
.tbd-r s{text-decoration:none;flex:none;font:800 10.5px var(--font,system-ui);padding:2px 7px;border-radius:999px;background:#2b3254;color:#aab3dd}
.tbd-r s.fired{background:#1f5a36;color:#a6ffc1}.tbd-r s.done{background:#3a3f63;color:#d9ddff}.tbd-r s.off{background:#3b2b2b;color:#ffb0b0}.tbd-r s.bad{background:#6b1f2a;color:#ffc2c8}
.tbd-r .bar{flex:none;width:60px;height:6px;border-radius:3px;background:#2b3254;overflow:hidden}
.tbd-r .bar b{display:block;height:100%;background:var(--c);flex:none}
.tbd-e{color:#8d97c4;padding:4px 0}
.tbd-f{padding:5px 12px 8px;color:#6f79a6;font:700 10.5px var(--font,system-ui);border-top:1px solid rgba(255,255,255,.06);display:flex;gap:10px}
.tbd-f kbd{font:800 10px var(--font,system-ui);background:#2b3254;color:#d9ddff;border-radius:4px;padding:1px 5px}
.tbd-meter{display:inline-block;width:46px;height:6px;border-radius:3px;background:#2b3254;vertical-align:middle;margin-left:4px;overflow:hidden}
.tbd-meter b{display:block;height:100%;background:#57d98a}
.tbd-meter.amber b{background:#ffb02e}.tbd-meter.red b{background:#ff5a6a}`;

const PALETTE = ['#ff5d73', '#3f9dff', '#2fbf71', '#a46bff', '#ff8a2a', '#16b8c4', '#ff6fcf', '#8a9a1c', '#e0a300', '#5b6cff'];
// (private signals "~Switch 1" read as "Switch 1", as in the editor)
const esc = (s) => String(s ?? '').replace(/(^|[\s"'(])~(?=\S)/g, '$1').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const clock = (t) => { t = Math.max(0, t || 0); const m = Math.floor(t / 60), s = Math.floor(t % 60); return m + ':' + String(s).padStart(2, '0'); };

// ------------------------------------------------------------------ last session (for the editor)
let last = null;
export function getLastRuleLog() { return last; }
export function setLastRuleLog(v) { last = v; }

export function createRulesDebug(R, ctx, host) {
  const doc = globalThis.document;
  if (!doc?.createElement || doc.__qaStub || !host) return null;
  if (!doc.getElementById('tbd-css')) { const st = doc.createElement('style'); st.id = 'tbd-css'; st.textContent = CSS; doc.head?.appendChild(st); }
  const root = doc.createElement('div'); root.className = 'tbd'; host.appendChild(root);
  let mode = 0, clearAt = 0, dirty = true, lastLen = 0, seenRec = null;
  const session = { log: R.debugLog, level: ctx?.level?.name || '', at: Date.now() };
  last = session;
  const colourOf = (ruleId) => {
    if (ruleId == null) return null;
    const list = R.rules || []; const i = list.findIndex((r) => r.id === ruleId);
    const r = list[i]; if (!r) return null;
    const base = r.pairOf ? list.find((x) => x.id === r.pairOf) || r : r;
    return typeof base.color === 'string' && /^#[0-9a-f]{6}$/i.test(base.color) ? base.color : PALETTE[Math.max(0, list.indexOf(base)) % PALETTE.length];
  };
  const onKey = (e) => {
    if (e.code !== 'F9' || e.repeat) return;
    e.preventDefault?.();
    if (e.shiftKey) { clearAt = R.debugLog.length; dirty = true; if (!mode) mode = 1; }
    else mode = (mode + 1) % 3;
    root.classList.toggle('on', mode > 0); dirty = true;
  };
  globalThis.addEventListener('keydown', onKey);
  const unLog = R.onLog?.(() => { dirty = true; }) || null;

  function progress(cr) {
    const w = cr.r.when || {}, G = R.groups;
    try {
      switch (w.on) {
        case 'collectedAll': { const n = G.count(w.group); return n ? { have: G.got(w.group), need: n, text: `${G.got(w.group)} / ${n} collected` } : null; }
        case 'collectedN': { const n = Math.max(1, +w.n || Math.ceil(G.count(w.group) / 2)); return { have: G.got(w.group), need: n, text: `${G.got(w.group)} / ${n} collected` }; }
        case 'defeatedAll': { const n = G.count(w.group); return n ? { have: G.defeated(w.group), need: n, text: `${G.defeated(w.group)} / ${n} defeated` } : null; }
        case 'defeatedN': { const n = Math.max(1, +w.n || 1); return { have: G.defeated(w.group), need: n, text: `${G.defeated(w.group)} / ${n} defeated` }; }
        case 'broken': if (w.all) { const n = G.count(w.group); return { have: G.broken(w.group), need: n, text: `${G.broken(w.group)} / ${n} broken` }; } return null;
        case 'varCompare': { const v = R.vars.get(w.var), t = +w.value || 0; return { have: v, need: t, text: `${w.var} ${v} / ${t}` }; }
        case 'timer': { const t = +(w.value ?? 10) || 10; return { have: Math.min(R.time, t), need: t, text: `${Math.max(0, t - R.time).toFixed(1)} s left` }; }
        default: return null;
      }
    } catch (e) { return null; }
  }
  function renderLog() {
    const all = R.debugLog; const from = Math.max(clearAt > all.length ? 0 : clearAt, all.length - 18);
    const recs = all.slice(from);
    const newest = all[all.length - 1];
    const fresh = newest !== seenRec ? Math.max(0, all.length - lastLen) : 0;
    seenRec = newest; lastLen = all.length;
    if (!recs.length) return '<div class="tbd-e">No rule has fired yet. Rules show up here the moment they fire, or when their conditions stop them.</div>';
    return recs.map((r, i) => {
      const c = colourOf(r.rule);
      return `<div class="tbd-l k-${esc(r.kind)}${i >= recs.length - Math.min(fresh, 4) ? ' new' : ''}"><u>${clock(r.t)}</u><i style="${c ? '--c:' + c : 'opacity:.35'}"></i><span>${esc(r.text || ((r.name || r.rule || '') + ' ' + (r.trigger || '')))}</span></div>`;
    }).join('');
  }
  function renderWatch() {
    const list = (R.compiled || []).filter((cr) => !cr.fromPart || cr.fired > 0);
    if (!list.length) return '<div class="tbd-e">This level has no rules.</div>';
    return list.slice(0, 22).map((cr) => {
      const c = colourOf(cr.r.id) || '#6f79a6';
      let pill = 'waiting', cls = '';
      if (cr.missing?.length) { pill = 'broken'; cls = 'bad'; }
      else if (cr.disabled) { pill = cr.why === 'loop' ? 'paused (loop)' : 'off'; cls = 'off'; }
      else if (cr.latched) { pill = 'done'; cls = 'done'; }
      else if (cr.fired > 0) { pill = `fired x${cr.fired}`; cls = 'fired'; }
      const p = !cr.latched && !cr.disabled ? progress(cr) : null;
      const bar = p && p.need > 0 ? `<span class="bar"><b style="width:${Math.round(Math.min(1, p.have / p.need) * 100)}%"></b></span><em>${esc(p.text)}</em>` : '';
      return `<div class="tbd-r" style="--c:${c}"><i></i><b>${esc(cr.name)}</b>${bar}<s class="${cls}">${esc(pill)}</s></div>`;
    }).join('') + (list.length > 22 ? `<div class="tbd-e">+ ${list.length - 22} more</div>` : '');
  }
  let acc = 0, wAcc = 0, lastActs = 0, rate = 0;
  function render() {
    const st = R.stats || {};
    const perSec = rate; const cap = R.limits?.actionsPerFrame || 64;
    const lvl = perSec / 60 / cap; const mcls = lvl > 0.75 ? 'red' : lvl > 0.5 ? 'amber' : '';
    root.innerHTML = `<div class="tbd-h">Rules<div class="tabs"><span class="${mode === 1 ? 'on' : ''}">Log</span><span class="${mode === 2 ? 'on' : ''}">Watch</span></div>` +
      `<span class="st">${(R.rules || []).filter((r) => !r.pairOf).length} rules · ${st.fired || 0} fired · ${st.actions || 0} actions${st.loops ? ' · <span style="color:#ff8a94">' + st.loops + ' loop' + (st.loops > 1 ? 's' : '') + '</span>' : ''}` +
      `<span class="tbd-meter ${mcls}" title="actions per frame"><b style="width:${Math.round(Math.min(1, lvl) * 100)}%"></b></span></span></div>` +
      `<div class="tbd-b">${mode === 1 ? renderLog() : renderWatch()}</div>` +
      `<div class="tbd-f"><span><kbd>F9</kbd> ${mode === 1 ? 'watch rules' : 'hide'}</span><span><kbd>Shift</kbd>+<kbd>F9</kbd> clear</span><span style="margin-left:auto">${esc(session.level)}</span></div>`;
  }
  return {
    get mode() { return mode; },
    setMode(m) { mode = ((m | 0) % 3 + 3) % 3; root.classList.toggle('on', mode > 0); dirty = true; render(); },
    frame(dt) {
      acc += dt || 0;
      if (acc >= 0.5) { const a = R.stats?.actions || 0; rate = (a - lastActs) / acc; lastActs = a; acc = 0; if (mode) dirty = true; }
      if (!mode) return;
      wAcc += dt || 0;
      if (dirty || (mode === 2 && wAcc >= 0.15)) { dirty = false; wAcc = 0; try { render(); } catch (e) { console.error('[rules debug]', e); } }
    },
    dispose() {
      globalThis.removeEventListener('keydown', onKey); unLog?.();
      last = { log: R.debugLog.slice(-200).map((r) => ({ t: r.t, kind: r.kind, rule: r.rule, name: r.name, text: r.text })), level: session.level, at: session.at };
      root.remove();
    },
  };
}
