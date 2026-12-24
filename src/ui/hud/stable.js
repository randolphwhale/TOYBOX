// W6-07 Stable HUD. Self-mounting overlay under #ui (falls back to body); driven by systems/stable.js frameUpdate -> update(state).
// Shows: ridden mount card (name, bond hearts with fill, perk chips, saddle / tint), stall roster (when standing at a stable_stall),
// whistle cooldown, stowed cosmetics, mount race timer / result, a short bond flash. Hides itself when updates stop (world disposed).
// Safe in node: without a DOM every method is a no-op.
let inst = null;
import { mirror, units } from '../handheld/mirror.js';
const CSS = `
/* laid out in units (12u), drawn by handheld/mirror.js: --hh names what stands behind an element */
.w6st{position:absolute;inset:0;pointer-events:none;z-index:31;color:#fff} .w6st *{box-sizing:border-box}
.w6st .card{position:absolute;left:8u;top:44u;display:none} .w6st .card.on{display:block} .w6st .card *{--hh-text:bare} .w6st .nm{font-weight:800;font-size:18u} .w6st .nm small{display:none} .w6st .hs{display:flex;gap:2u;margin:4u 0}
.w6st .h{position:relative;width:18u;height:17u;font-size:17u;color:#a99bb8} .w6st .h i{position:absolute;left:0;top:0;overflow:hidden;color:#d1335b;font-style:normal;height:20u;width:var(--f,0%)}
.w6st .pk{display:flex;flex-direction:column;gap:2u;font-size:15u} .w6st .pk span{display:none} .w6st .pk span.on{display:block;color:#e6ffc9} .w6st .cos{display:none !important}
.w6st .roster{--u:var(--u0);position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);color:#5b3a2b;padding:14u 24u 15u;display:none;width:min(320u,94vw);--hh:sheet orange leaves 0} .w6st .roster.on{display:block} .w6st .roster b{display:block;text-align:center;font-weight:800;font-size:21u;margin-bottom:6u}
.w6st .row{display:flex;align-items:center;gap:8u;padding:6u 2u 8u;font-size:17u;--hh:line} .w6st .row .l{flex:1} .w6st .row .hs{margin:0} .w6st .row .h{color:#e6cfa4} .w6st .row .x{font-size:14u;color:#8f6d5b} .w6st .row.empty{color:#a48a78;font-size:15u} .w6st .tip{text-align:center;font-size:14u;color:#8f6d5b;margin-top:7u}
.w6st .wh{position:absolute;right:12u;bottom:60u;width:44u;height:44u;display:none;align-items:center;justify-content:center;--hh-v:var(--pv,1);--hh:ring gold} .w6st .wh.on{display:flex} .w6st .wh span{font-size:13u;color:#5b3a2b}
.w6st .race{position:absolute;left:50%;top:9u;transform:translateX(-50%);font-size:19u;display:none;gap:14u;align-items:center;white-space:nowrap} .w6st .race.on{display:flex} .w6st .race *{--hh-text:bare} .w6st .race em{font-style:normal;font-size:17u} .w6st .race .t{min-width:60u;text-align:center;font-weight:800;font-size:23u}
.w6st .fl{position:absolute;left:50%;top:40%;transform:translate(-50%,-50%);font-weight:800;font-size:28u;opacity:0;transition:opacity .3s;--hh-text:bare} .w6st .fl.on{opacity:1}
.w6st .held{position:absolute;left:8u;top:44u;font-size:15u;display:none;--hh-text:bare} .w6st .held.on{display:block}
`;
const NOOP = { update() {}, hide() {}, get mounted() { return false; } };
const SADDLE_NAMES = { royal: 'Royal', meadow: 'Meadow', starlit: 'Starlit', ember: 'Ember', candy: 'Candy' };
const TINT_NAMES = { snow: 'Snowcoat', midnight: 'Midnight', sunset: 'Sunset', mint: 'Mint', berry: 'Berry', gold: 'Gilded' };
const fmt = (t) => { const m = Math.floor(t / 60), s = t - m * 60; return (m ? m + ':' + (s < 10 ? '0' : '') : '') + s.toFixed(2); };

function build() {
  const doc = globalThis.document; if (!doc?.createElement) return null;
  const el = (cls, tag = 'div') => { const e = doc.createElement(tag); if (cls) e.className = cls; return e; };
  if (!doc.getElementById('w6st-style')) { const s = el('', 'style'); s.id = 'w6st-style'; s.textContent = units(CSS); doc.head?.appendChild(s); }
  const root = el('w6st');
  const card = el('card'), nm = el('nm'), hs = el('hs'), pk = el('pk'), cos = el('cos');
  const hEls = []; for (let i = 0; i < 3; i++) { const h = el('h'); h.textContent = '♥'; const f = el('', 'i'); f.textContent = '♥'; h.append(f); hs.append(h); hEls.push(f); }
  const pkEls = ['Stamina x1.3', 'Run x1.15', '+1 Air jump'].map((t) => { const s = el('', 'span'); s.textContent = t; pk.append(s); return s; });
  card.append(nm, hs, pk, cos);
  const roster = el('roster'); const wh = el('wh'), whS = el('', 'span'); wh.append(whS);
  const race = el('race'), fl = el('fl'), held = el('held');
  root.append(card, roster, wh, race, fl, held); mirror(root, { hud: true });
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
      if (showW) { const c = Math.ceil(st.whistleCd); set('whc', c, () => { whS.textContent = c > 0 ? c + 's' : 'CALL'; wh.style.setProperty('--pv', 1 - st.whistleCd / 20); }); }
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
