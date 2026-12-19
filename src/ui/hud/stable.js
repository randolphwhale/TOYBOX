// W6-07 Stable HUD. Self-mounting overlay under #ui (falls back to body); driven by systems/stable.js frameUpdate -> update(state).
// Shows: ridden mount card (name, bond hearts with fill, perk chips, saddle / tint), stall roster (when standing at a stable_stall),
// whistle cooldown, stowed cosmetics, mount race timer / result, a short bond flash. Hides itself when updates stop (world disposed).
// Safe in node: without a DOM every method is a no-op.
let inst = null;
const CSS = `
.w6st{position:absolute;inset:0;pointer-events:none;z-index:31;font-family:var(--font,system-ui,sans-serif);color:#fff}
.w6st .card{position:absolute;left:14px;top:118px;min-width:190px;background:#2a1d14e6;border:3px solid #c98a4a;border-radius:16px;padding:8px 12px 9px;box-shadow:0 5px 0 #0006;display:none}
.w6st .card.on{display:block;animation:w6stin .3s cubic-bezier(.2,1.5,.4,1)}
.w6st .nm{font-weight:900;font-size:16px;letter-spacing:.02em;display:flex;align-items:center;gap:8px}
.w6st .nm small{font-weight:800;font-size:11px;color:#ffd9a8;background:#0004;border-radius:999px;padding:1px 8px}
.w6st .hs{display:flex;gap:4px;margin:5px 0 4px}
.w6st .h{position:relative;width:22px;height:20px;font-size:21px;line-height:20px;color:#5a3a2a;text-shadow:0 2px 0 #0006}
.w6st .h i{position:absolute;left:0;top:0;overflow:hidden;color:#ff5f8f;font-style:normal;width:var(--f,0%)}
.w6st .pk{display:flex;flex-wrap:wrap;gap:4px}
.w6st .pk span{font-size:11px;font-weight:900;padding:2px 8px;border-radius:999px;background:#ffffff1f;color:#fff9}
.w6st .pk span.on{background:#52d06a;color:#10301a}
.w6st .cos{margin-top:5px;font-size:11px;font-weight:800;color:#ffd9a8}
.w6st .roster{position:absolute;left:50%;top:16%;transform:translateX(-50%);background:#2a1d14ee;border:3px solid #c98a4a;border-radius:18px;padding:10px 16px 12px;box-shadow:0 6px 0 #0006;display:none;min-width:280px}
.w6st .roster.on{display:block}
.w6st .roster b{display:block;text-align:center;font-weight:900;font-size:18px;margin-bottom:6px;color:#ffe2b0}
.w6st .row{display:flex;align-items:center;gap:10px;padding:4px 0;border-top:1px dashed #ffffff22;font-weight:800;font-size:14px}
.w6st .row:first-of-type{border-top:0}
.w6st .row .l{flex:1}.w6st .row .hs{margin:0}.w6st .row .h{width:18px;height:17px;font-size:17px;line-height:17px}.w6st .row .x{font-size:11px;color:#ffd9a8}
.w6st .row.empty{color:#fff6;font-style:italic}
.w6st .tip{text-align:center;font-size:11px;color:#fffa;margin-top:6px}
.w6st .wh{position:absolute;right:22px;bottom:196px;width:54px;height:54px;border-radius:50%;background:conic-gradient(#ffd23f var(--p,100%),#0007 0);display:none;align-items:center;justify-content:center;box-shadow:0 4px 0 #0006}
.w6st .wh.on{display:flex}
.w6st .wh span{width:42px;height:42px;border-radius:50%;background:#2a1d14;display:flex;align-items:center;justify-content:center;font-weight:900;font-size:13px}
.w6st .race{position:absolute;left:50%;top:64px;transform:translateX(-50%);background:#1c2033e6;border-radius:999px;padding:6px 18px;font-weight:900;font-size:18px;display:none;gap:14px;align-items:center;box-shadow:0 4px 0 #0005}
.w6st .race.on{display:flex}
.w6st .race em{font-style:normal;font-size:13px;color:#cfd6ff}
.w6st .race .t{font-variant-numeric:tabular-nums;min-width:74px;text-align:center;color:#ffd23f}
.w6st .fl{position:absolute;left:50%;top:46%;transform:translate(-50%,-50%);font-weight:900;font-size:clamp(20px,3vw,34px);text-shadow:0 3px 0 #0008,0 0 18px #ff5f8f;opacity:0;transition:opacity .3s}
.w6st .fl.on{opacity:1}
.w6st .held{position:absolute;left:14px;top:118px;font-size:12px;font-weight:900;background:#c98a4acc;border-radius:999px;padding:3px 10px;display:none}
.w6st .held.on{display:block}
@keyframes w6stin{0%{transform:scale(.6);opacity:0}100%{transform:scale(1);opacity:1}}
`;
const NOOP = { update() {}, hide() {}, get mounted() { return false; } };
const SADDLE_NAMES = { royal: 'Royal', meadow: 'Meadow', starlit: 'Starlit', ember: 'Ember', candy: 'Candy' };
const TINT_NAMES = { snow: 'Snowcoat', midnight: 'Midnight', sunset: 'Sunset', mint: 'Mint', berry: 'Berry', gold: 'Gilded' };
const fmt = (t) => { const m = Math.floor(t / 60), s = t - m * 60; return (m ? m + ':' + (s < 10 ? '0' : '') : '') + s.toFixed(2); };

function build() {
  const doc = globalThis.document; if (!doc?.createElement) return null;
  const el = (cls, tag = 'div') => { const e = doc.createElement(tag); if (cls) e.className = cls; return e; };
  if (!doc.getElementById('w6st-style')) { const s = el('', 'style'); s.id = 'w6st-style'; s.textContent = CSS; doc.head?.appendChild(s); }
  const root = el('w6st');
  const card = el('card'), nm = el('nm'), hs = el('hs'), pk = el('pk'), cos = el('cos');
  const hEls = []; for (let i = 0; i < 3; i++) { const h = el('h'); h.textContent = '♥'; const f = el('', 'i'); f.textContent = '♥'; h.append(f); hs.append(h); hEls.push(f); }
  const pkEls = ['Stamina x1.3', 'Run x1.15', '+1 Air jump'].map((t) => { const s = el('', 'span'); s.textContent = t; pk.append(s); return s; });
  card.append(nm, hs, pk, cos);
  const roster = el('roster'); const wh = el('wh'), whS = el('', 'span'); wh.append(whS);
  const race = el('race'), fl = el('fl'), held = el('held');
  root.append(card, roster, wh, race, fl, held);
  const host = () => doc.getElementById('ui') || doc.body;
  let last = {}, lastT = 0, timer = null;
  const set = (k, v, fn) => { if (last[k] !== v) { last[k] = v; fn(v); } };
  const api = {
    get mounted() { return !!root.parentNode; },
    update(st) {
      const h = host(); if (h && root.parentNode !== h) h.appendChild(root);
      lastT = Date.now();
      if (!timer) timer = setInterval(() => { if (Date.now() - lastT > 600) api.hide(); }, 400);
      root.style.display = '';
      const r = st.riding;
      set('card', !!r, (v) => card.classList.toggle('on', v));
      if (r) {
        set('nm', r.label + '|' + r.stabled, () => { nm.textContent = r.label; const sm = el('', 'small'); sm.textContent = r.stabled ? 'Stabled' : 'Visitor'; nm.append(sm); });
        const b = Math.round(r.bond * 100) / 100;
        set('bond', b, () => hEls.forEach((f, i) => f.style.setProperty('--f', Math.max(0, Math.min(1, b - i)) * 100 + '%')));
        set('pk', `${r.perks.stamina > 1}|${r.perks.run > 1}|${r.perks.airJumps > 0}`, () => { pkEls[0].classList.toggle('on', r.perks.stamina > 1); pkEls[1].classList.toggle('on', r.perks.run > 1); pkEls[2].classList.toggle('on', r.perks.airJumps > 0); });
        set('cos', `${r.saddle}|${r.tint}`, () => { const a = []; if (r.saddle) a.push((SADDLE_NAMES[r.saddle] || r.saddle) + ' saddle'); if (r.tint) a.push((TINT_NAMES[r.tint] || r.tint) + ' coat'); cos.textContent = a.join(' · '); cos.style.display = a.length ? '' : 'none'; });
      }
      const ro = st.roster ? st.roster.map((x) => `${x.label}|${x.bond.toFixed(2)}|${x.saddle}|${x.tint}`).join(';') : null;
      set('ro', ro, () => {
        roster.classList.toggle('on', !!st.roster); if (!st.roster) return;
        roster.textContent = ''; const t = el('', 'b'); t.textContent = 'Your Stable'; roster.append(t);
        for (let i = 0; i < 3; i++) {
          const x = st.roster[i]; const row = el('row' + (x ? '' : ' empty'));
          if (x) { const l = el('l', 'span'); l.textContent = x.label; const bh = el('hs', 'span'); for (let k = 0; k < 3; k++) { const hh = el('h', 'span'); hh.textContent = '\u2665'; const f = el('', 'i'); f.textContent = '\u2665'; f.style.setProperty('--f', Math.max(0, Math.min(1, x.bond - k)) * 100 + '%'); hh.append(f); bh.append(hh); } const xs = el('x', 'span'); xs.textContent = [x.saddle && (SADDLE_NAMES[x.saddle] || x.saddle), x.tint && (TINT_NAMES[x.tint] || x.tint), x.treats ? x.treats + (x.treats === 1 ? ' treat' : ' treats') : ''].filter(Boolean).join(' · '); row.append(l, xs, bh); }
          else row.textContent = 'Empty stall: ride a mount in here';
          roster.append(row);
        }
        const tip = el('tip'); tip.textContent = 'Ride to bond · toss treats · ride in to rest & stable'; roster.append(tip);
      });
      const showW = st.hasWhistle && !r;
      set('wh', showW, (v) => wh.classList.toggle('on', v));
      if (showW) { const c = Math.ceil(st.whistleCd); set('whc', c, () => { whS.textContent = c > 0 ? c + 's' : 'CALL'; wh.style.setProperty('--p', (100 - (st.whistleCd / 20) * 100) + '%'); }); }
      const rc = st.race;
      const rk = rc ? (rc.done != null ? 'd' + rc.done : `${rc.lap}/${rc.laps}|${rc.next}/${rc.posts}|${rc.t.toFixed(1)}`) : null;
      set('race', rk, () => {
        race.classList.toggle('on', !!rc); if (!rc) return;
        race.textContent = '';
        const add = (txt, cls, tag = 'span') => { const s = el(cls, tag); s.textContent = txt; race.append(s); };
        if (rc.done != null) { add('Finished', '', 'em'); add(fmt(rc.done) + ' s', 't'); add(rc.msg || '', '', 'em'); }
        else { add(`Lap ${rc.lap}/${rc.laps}`, '', 'em'); add(fmt(rc.t), 't'); if (rc.posts) add(`Flags ${rc.next}/${rc.posts}`, '', 'em'); if (rc.best) add(`Best ${fmt(rc.best)}`, '', 'em'); }
      });
      set('fl', st.flash || null, (v) => { fl.classList.toggle('on', !!v); if (v) fl.textContent = v; });
      const hd = st.held && (st.held.saddle || st.held.tint) && !r ? 'Stowed: ' + [st.held.saddle && (SADDLE_NAMES[st.held.saddle] || st.held.saddle) + ' saddle', st.held.tint && (TINT_NAMES[st.held.tint] || 'Natural') + ' coat'].filter(Boolean).join(', ') : null;
      set('held', hd, (v) => { held.classList.toggle('on', !!v); if (v) held.textContent = v; });
    },
    hide() { root.style.display = 'none'; last = {}; if (timer) { clearInterval(timer); timer = null; } root.parentNode?.removeChild(root); },
  };
  return api;
}
export function stableUI() { if (!inst) inst = build() || NOOP; return inst; }
