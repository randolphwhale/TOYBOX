// Wave 1 Rules stream wrote it; V2-05 (Rules and wires) owns it now. In-play overlay for rules (browser only; a no-op in node / the QA DOM stub):
//  - countdowns started by the timerShow action (top centre; ticks red under 5 s)
//  - counters marked "Show on HUD" in level.ext.vars ({value, hud: true | {label, icon, max}}): pill that pops when the value changes
//  - F9: the rule debug HUD (src/ui/hud/rulesDebug.js: Log / Watch views; the last session's log feeds the editor's Rules tab)
// Self-mounting under #ui (falls back to document.body); removed on dispose (World restart / exit).
import { createRulesDebug, getLastRuleLog } from '../ui/hud/rulesDebug.js';
export { getLastRuleLog };
const CSS = `
.tbr{position:absolute;inset:0;pointer-events:none;z-index:38;font-family:var(--font,system-ui,sans-serif)}
.tbr .tm{position:absolute;left:50%;top:14px;transform:translateX(-50%);display:flex;flex-direction:column;gap:6px;align-items:center}
.tbr .tp{background:rgba(18,22,38,.82);color:#fff;border-radius:999px;padding:6px 18px 6px 14px;font-weight:900;font-size:22px;letter-spacing:.02em;box-shadow:0 3px 0 rgba(0,0,0,.3);display:flex;gap:10px;align-items:center;transition:transform .15s}
.tbr .tp i{font-style:normal;font-weight:800;font-size:13px;opacity:.75;text-transform:uppercase;letter-spacing:.08em}
.tbr .tp b{font-variant-numeric:tabular-nums;min-width:3.2ch;text-align:right}
.tbr .tp.low{background:rgba(190,36,48,.9);transform:scale(1.06)}
.tbr .cn{position:absolute;right:16px;top:120px;display:flex;flex-direction:column;gap:6px;align-items:flex-end}
.tbr .cp{background:rgba(18,22,38,.78);color:#fff;border-radius:12px;padding:5px 12px;font-weight:900;font-size:17px;box-shadow:0 3px 0 rgba(0,0,0,.28);display:flex;gap:8px;align-items:center;transition:transform .18s cubic-bezier(.3,1.8,.5,1)}
.tbr .cp i{font-style:normal;font-weight:800;font-size:12px;opacity:.8;text-transform:uppercase;letter-spacing:.06em}
.tbr .cp b{font-variant-numeric:tabular-nums}
.tbr .cp.pop{transform:scale(1.22)}
.tbr .cp.full{background:rgba(46,150,84,.9)}
`;
const fmt = (s) => { s = Math.max(0, s); const m = Math.floor(s / 60), r = Math.floor(s % 60); return m + ':' + String(r).padStart(2, '0'); };

export function createOverlay(R, ctx) {
  const doc = globalThis.document;
  if (!doc?.createElement || doc.__qaStub || !doc.body || typeof globalThis.addEventListener !== 'function') return null;
  const host = doc.getElementById('ui') || doc.body;
  if (!doc.getElementById('tbr-css')) { const st = doc.createElement('style'); st.id = 'tbr-css'; st.textContent = CSS; doc.head?.appendChild(st); }
  const root = doc.createElement('div'); root.className = 'tbr';
  const tm = doc.createElement('div'); tm.className = 'tm';
  const cn = doc.createElement('div'); cn.className = 'cn';
  root.append(tm, cn); host.appendChild(root);
  if (ctx.hud?.ownsRuleWidgets) { tm.hidden = cn.hidden = true; tm.style.display = cn.style.display = 'none'; } // the HUD shell draws them (V2-10)
  let acc = 0;
  let dbg = null; try { dbg = createRulesDebug(R, ctx, host); } catch (e) { console.error('[rules debug]', e); }
  const pills = new Map(), counters = new Map();
  const unLog = R.onLog((rec) => { if (rec.kind === 'loop' && !dbg?.mode) { try { ctx.game?.toast?.('Rule loop paused: press F9 to see it'); } catch (e) {} } });
  const unVar = ctx.events?.on?.('ruleVar', (d) => { const c = counters.get(d?.name); if (c) { c.el.classList.add('pop'); c.popT = 0.18; } });

  function hudVars() {
    const out = [];
    for (const n of R.vars.names()) {
      const sp = R.vars.spec(n); const h = sp?.hud; if (!h) continue;
      const o = typeof h === 'object' ? h : {};
      out.push({ n, label: o.label ?? sp.label ?? n, icon: o.icon ?? sp.icon ?? '', max: Number.isFinite(+(o.max ?? sp.max)) && (o.max ?? sp.max) !== null ? +(o.max ?? sp.max) : null });
    }
    return out;
  }
  function render() {
    // the HUD shell (V2-10) draws countdowns and counters inside its own layout when it says so; this overlay then keeps only the F9 HUD
    const hudOwns = !!ctx.hud?.ownsRuleWidgets; if (tm.hidden !== hudOwns) { tm.hidden = hudOwns; cn.hidden = hudOwns; tm.style.display = cn.style.display = hudOwns ? 'none' : ''; }
    if (hudOwns) { if (pills.size || counters.size) { for (const p of pills.values()) p.el.remove(); for (const c of counters.values()) c.el.remove(); pills.clear(); counters.clear(); } return; }
    // countdowns
    const live = new Set();
    for (const t of R.timers) {
      live.add(t.name); let p = pills.get(t.name);
      if (!p) { const el = doc.createElement('div'); el.className = 'tp'; el.innerHTML = '<i></i><b></b>'; tm.appendChild(el); p = { el, i: el.firstChild, b: el.lastChild }; pills.set(t.name, p); }
      p.i.textContent = t.label || t.name; p.b.textContent = fmt(Math.ceil(t.left)); p.el.classList.toggle('low', t.left <= 5);
    }
    for (const [k, p] of pills) if (!live.has(k)) { p.el.remove(); pills.delete(k); }
    // counters
    const seen = new Set();
    for (const v of hudVars()) {
      seen.add(v.n); let c = counters.get(v.n);
      if (!c) { const el = doc.createElement('div'); el.className = 'cp'; el.innerHTML = '<i></i><b></b>'; cn.appendChild(el); c = { el, i: el.firstChild, b: el.lastChild, popT: 0 }; counters.set(v.n, c); }
      const val = R.vars.get(v.n);
      c.i.textContent = (v.icon ? v.icon + ' ' : '') + v.label; c.b.textContent = v.max != null ? `${val} / ${v.max}` : String(val);
      c.el.classList.toggle('full', v.max != null && val >= v.max);
    }
    for (const [k, c] of counters) if (!seen.has(k)) { c.el.remove(); counters.delete(k); }
  }
  return {
    get debug() { return dbg; },
    frame(dt) {
      try { dbg?.frame(dt); } catch (e) { console.error('[rules debug]', e); }
      for (const c of counters.values()) if (c.popT > 0 && (c.popT -= dt || 0) <= 0) c.el.classList.remove('pop');
      acc += dt || 0; if (acc < 0.1) return; acc = 0;
      try { render(); } catch (e) { console.error('[rules overlay]', e); }
    },
    dispose() { unLog?.(); unVar?.(); try { dbg?.dispose(); } catch (e) {} root.remove(); pills.clear(); counters.clear(); },
  };
}
