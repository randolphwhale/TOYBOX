// W7-07 Pal HUD. Self-mounting overlay under #ui (falls back to body); driven by systems/hatchery.js frameUpdate -> update(state).
// Shows: one card per following pal (name, form badge, level, XP bar, fiery / gentle leaning meter, ability, KO / evolving state),
// the egg pouch (warmth rings), the Pal Den roster (standing at a den; keys 1-6 toggle followers, E pages), the evolution / hatch
// banner with a white flash, and short level-up messages. Hides itself when updates stop (world disposed). No-op without a DOM.
import { mirror, units } from '../handheld/mirror.js';
import { glyphText } from '../../input/glyphs.js';
let inst = null;
const CSS = `
/* laid out in units (12u), drawn by handheld/mirror.js: --hh names what stands behind an element */
.w7pl{position:absolute;inset:0;pointer-events:none;z-index:31;color:#fff} .w7pl *{box-sizing:border-box}
.w7pl .cards{position:absolute;left:8u;top:36%;display:flex;flex-direction:column;gap:5u;width:128u}
.w7pl .pc{padding:5u 9u 8u;color:#5b3a2b;--hh:card #ffe3ee paper 7} .w7pl .pc.blaze{--hh:card #ffe0c4 paper 7} .w7pl .pc.bloom{--hh:card #dff3cd paper 7} .w7pl .pc.ko{opacity:.6} .w7pl .pc.evo{animation:w7plevo .25s infinite alternate}
.w7pl .top{display:flex;align-items:center;gap:4u;font-size:17u;white-space:nowrap} .w7pl .top .n{flex:1;overflow:hidden;font-weight:800} .w7pl .lv{font-size:14u;color:#8f6d5b} .w7pl .fm,.w7pl .ab{display:none}
.w7pl .bar{height:8u;margin-top:4u;--hh:sunk #ecd8ae 4} .w7pl .bar i{display:block;height:100%;width:var(--f,0%);min-width:8u;transition:width .25s;--hh:plain gold 4}
.w7pl .lean{display:flex;align-items:center;gap:4u;margin-top:4u} .w7pl .lean>span{width:10u;height:10u;--hh-text:none;--hh:badge leaf} .w7pl .lean>span:last-child{--hh:badge orange} .w7pl .lean .m{position:relative;flex:1;height:5u;--hh:sunk #ecd8ae 3} .w7pl .lean .m b{position:absolute;top:-3u;width:8u;height:11u;left:calc(var(--k,50%) - 4u);--hh:btn gold 4}
.w7pl .st{margin-top:4u;font-size:14u;color:#c4283f}
.w7pl .eggs{display:flex;gap:5u;align-items:center;font-size:15u;color:#fff} .w7pl .eggs>span{--hh-text:bare} .w7pl .eggs>span:first-child{display:none} .w7pl .egg{position:relative;width:24u;height:28u;--hh:egg var(--c1) var(--c2)} .w7pl .egg.hot{animation:w7plwob .35s infinite alternate} .w7pl .egg .o{display:none} .w7pl .egg .w{position:absolute;left:0;right:0;bottom:-6u;height:6u;--hh:sunk #ecd8ae 3} .w7pl .egg .w i{display:block;height:100%;width:var(--k);--hh:plain orange 3}
.w7pl .roster{--u:var(--u0);position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);color:#5b3a2b;padding:14u 24u 14u;display:none;width:min(330u,94vw);--hh:sheet pink hearts 0} .w7pl .roster.on{display:block} .w7pl .roster>b{display:block;text-align:center;font-weight:800;font-size:21u;margin-bottom:6u}
.w7pl .row{display:flex;align-items:center;gap:7u;padding:4u 2u 6u;font-size:16u;--hh:line} .w7pl .row .k{width:20u;height:21u;display:flex;align-items:center;justify-content:center;font-size:15u;padding-bottom:2u;color:#fff;--hh:key} .w7pl .row.on .k{--hh:btn red 6} .w7pl .row .l{flex:1} .w7pl .row .x{font-size:14u;color:#8f6d5b} .w7pl .row .f{font-size:14u;color:#8f6d5b} .w7pl .row .f.blaze{color:#c4541a} .w7pl .row .f.bloom{color:#2c7a2a} .w7pl .row.empty{color:#a48a78;font-size:15u;min-height:31u} .w7pl .tip{text-align:center;font-size:14u;margin-top:7u}
.w7pl .ban{position:absolute;left:50%;top:26%;transform:translate(-50%,-50%);display:flex;flex-direction:column;align-items:center;gap:6u;opacity:0;transition:opacity .3s} .w7pl .ban.on{opacity:1} .w7pl .ban h2{margin:0;font-size:34u;font-weight:800;--hh-text:bare} .w7pl .ban p{margin:0;font-size:17u;color:#5b3a2b;padding:5u 14u 9u;--hh:strip var(--c)}
.w7pl .fl{position:absolute;inset:0;background:radial-gradient(circle,#fff 0%,#fff8 50%,#fff0 80%);opacity:0;transition:opacity .45s} .w7pl .fl.on{opacity:.85;transition:none}
.w7pl .msg{position:absolute;left:8u;top:calc(36% - 30u);font-size:16u;color:#5b3a2b;padding:4u 12u 8u;display:none;--hh:strip gold} .w7pl .msg.on{display:block}
@keyframes w7plevo{0%{transform:none}100%{transform:translateY(-3u)}} @keyframes w7plwob{0%{transform:rotate(-8deg)}100%{transform:rotate(8deg)}}
`;
const NOOP = { update() {}, hide() {}, get mounted() { return false; } };
const hex = (c) => '#' + (c >>> 0).toString(16).padStart(6, '0');
const GLYPH = { blaze: '♨', bloom: '✿' };

function build() {
  const doc = globalThis.document; if (!doc?.createElement) return null;
  const el = (cls, tag = 'div', txt) => { const e = doc.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  if (!doc.getElementById('w7pl-style')) { const s = el('', 'style'); s.id = 'w7pl-style'; s.textContent = units(CSS); doc.head?.appendChild(s); }
  const root = el('w7pl');
  const cards = el('cards'), eggs = el('eggs'), roster = el('roster'), ban = el('ban'), fl = el('fl hh-keep'), msg = el('msg');
  const bh = el('', 'h2'), bp = el('', 'p'); ban.append(bh, bp);
  root.append(fl, cards, roster, ban, msg); mirror(root, { hud: true });
  const host = () => doc.getElementById('ui') || doc.body;
  let last = {}, lastT = 0, timer = null;
  const cardEls = new Map();
  const set = (k, v, fn) => { if (last[k] !== v) { last[k] = v; fn(v); } };
  function card(p) {
    let c = cardEls.get(p.uid);
    if (!c) {
      const root = el('pc'), top = el('top'), n = el('n', 'span'), fm = el('fm', 'span'), lv = el('lv', 'span');
      top.append(n, fm, lv);
      const bar = el('bar'), bi = el('', 'i'); bar.append(bi);
      const lean = el('lean'), lg = el('', 'span', GLYPH.bloom), m = el('m'), mk = el('', 'b'), lf = el('', 'span', GLYPH.blaze); m.append(mk); lean.append(lg, m, lf);
      const ab = el('ab'), st = el('st');
      root.append(top, bar, lean, ab, st);
      c = { root, n, fm, lv, bi, lean, m, ab, st, k: '' };
      cardEls.set(p.uid, c);
    }
    const key = [p.name, p.lvl, Math.round(p.xp), p.form, p.branch, p.ko, p.evolving, p.ready, Math.round(p.lean * 20), p.ability, p.max].join('|');
    if (c.k !== key) {
      c.k = key;
      c.root.className = 'pc' + (p.branch ? ' ' + p.branch : '') + (p.ko ? ' ko' : '') + (p.evolving ? ' evo' : '');
      c.n.textContent = p.name; c.fm.textContent = (p.branch ? GLYPH[p.branch] + ' ' : '') + p.form; c.lv.textContent = 'Lv ' + p.lvl;
      c.bi.style.setProperty('--f', (p.max ? 100 : Math.max(0, Math.min(1, p.xp / p.need)) * 100) + '%');
      c.m.style.setProperty('--k', ((p.lean + 1) * 50).toFixed(1) + '%');
      c.lean.style.display = p.stage >= 2 ? 'none' : '';
      c.ab.textContent = p.ability ? '✦ ' + p.ability : 'Evolves at Lv ' + (p.stage ? 10 : 5) + ': spicy & fights → fiery, sweet & roaming → gentle';
      c.st.textContent = p.evolving ? '✨ Evolving...' : p.ko ? `Knocked out (${p.ko} s)` : p.ready ? '✨ Ready to evolve!' : '';
      c.st.style.display = c.st.textContent ? '' : 'none';
    }
    return c.root;
  }
  const api = {
    get mounted() { return !!root.parentNode; },
    update(st) {
      const any = st.pals.length || st.eggs.length || st.roster || st.banner || st.msg || st.flash;
      if (!any) { if (root.parentNode) api.hide(); return; }
      const h = host(); if (h && root.parentNode !== h) h.appendChild(root);
      lastT = Date.now();
      if (!timer) timer = setInterval(() => { if (Date.now() - lastT > 600) api.hide(); }, 400);
      root.style.display = '';
      // pal cards
      const ids = st.pals.map((p) => p.uid).join(',');
      const nodes = st.pals.map(card);
      set('cards', ids, () => { cards.textContent = ''; for (const n of nodes) cards.append(n); for (const k of [...cardEls.keys()]) if (!st.pals.some((p) => p.uid === k)) cardEls.delete(k); });
      // eggs
      const ek = st.eggs.map((e) => `${e.fr}:${Math.round(e.k * 40)}:${e.nest}`).join(',');
      set('eggs', ek, () => {
        eggs.textContent = '';
        if (!st.eggs.length) return;
        eggs.append(el('', 'span', 'Eggs'));
        for (const e of st.eggs) {
          const d = el('egg' + (e.nest ? ' nest' : '') + (e.k > 0.8 ? ' hot' : '')); d.style.setProperty('--c1', hex(e.color)); d.style.setProperty('--c2', hex(e.accent)); d.style.setProperty('--k', Math.round(e.k * 100) + '%');
          const w = el('w'); w.append(el('', 'i')); d.append(w); eggs.append(d);
        }
        const n = st.eggs.filter((e) => !e.nest).length; eggs.append(el('', 'span', n ? 'walk to warm' : 'in the nest'));
      });
      if (st.eggs.length) { if (cards.lastChild !== eggs) cards.append(eggs); } else if (eggs.parentNode) eggs.remove();
      // den roster
      const ro = st.roster;
      const rk = ro ? ro.page + '/' + ro.pages + ';' + ro.rows.map((r) => `${r.name}|${r.lvl}|${r.form}|${r.on}`).join(';') : null;
      set('ro', rk, () => {
        roster.classList.toggle('on', !!ro); if (!ro) return;
        roster.textContent = ''; roster.append(el('', 'b', `Pal Den · ${ro.total} pal${ro.total === 1 ? '' : 's'}`));
        for (let i = 0; i < 6; i++) {
          const r = ro.rows[i]; const row = el('row' + (r ? (r.on ? ' on' : '') : ' empty'));
          if (r) { row.append(el('k', 'span', String(i + 1)), el('l', 'span', r.name), el('f' + (r.branch ? ' ' + r.branch : ''), 'span', (r.branch ? GLYPH[r.branch] + ' ' : '') + r.form), el('x', 'span', 'Lv ' + r.lvl + (r.on ? ' · following' : ' · resting'))); }
          else row.textContent = i === 0 && !ro.total ? 'No pals yet: tame critters or hatch eggs' : '— empty —';
          roster.append(row);
        }
        { const tip = el('tip', 'div'); try { tip.innerHTML = glyphText(`{spell1}–{spell6} Pick who follows (max 3)${ro.pages > 1 ? ` · {action} Page ${ro.page + 1}/${ro.pages}` : ''}`); } catch (e) { tip.textContent = 'Pick who follows (max 3)'; } roster.append(tip); }
      });
      // banner + flash + message
      const b = st.banner;
      set('ban', b ? b.title + '|' + b.sub : null, () => { ban.classList.toggle('on', !!b); if (b) { bh.textContent = b.title; bp.textContent = b.sub; ban.style.setProperty('--c', hex(b.color)); } });
      set('fl', !!st.flash, (v) => fl.classList.toggle('on', v));
      set('msg', st.msg || null, (v) => { msg.classList.toggle('on', !!v); if (v) msg.textContent = v; });
    },
    hide() { root.style.display = 'none'; last = {}; cardEls.clear(); cards.textContent = ''; if (timer) { clearInterval(timer); timer = null; } root.parentNode?.removeChild(root); },
  };
  return api;
}
export function palsUI() { if (!inst) inst = build() || NOOP; return inst; }
