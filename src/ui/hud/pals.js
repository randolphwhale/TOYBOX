// W7-07 Pal HUD. Self-mounting overlay under #ui (falls back to body); driven by systems/hatchery.js frameUpdate -> update(state).
// Shows: one card per following pal (name, form badge, level, XP bar, fiery / gentle leaning meter, ability, KO / evolving state),
// the egg pouch (warmth rings), the Pal Den roster (standing at a den; keys 1-6 toggle followers, E pages), the evolution / hatch
// banner with a white flash, and short level-up messages. Hides itself when updates stop (world disposed). No-op without a DOM.
import { glyphText } from '../../input/glyphs.js';
let inst = null;
const CSS = `
.w7pl{position:absolute;inset:0;pointer-events:none;z-index:31;font-family:var(--font,system-ui,sans-serif);color:#fff}
.w7pl .cards{position:absolute;left:14px;top:38%;display:flex;flex-direction:column;gap:6px;width:236px}
.w7pl .pc{background:#2b1d33e0;border:3px solid #ff7ab8;border-radius:14px;padding:5px 9px 6px;box-shadow:0 4px 0 #0006;animation:w7plin .3s cubic-bezier(.2,1.5,.4,1)}
.w7pl .pc.blaze{border-color:#ff7a2a;background:#3a1a12e0}
.w7pl .pc.bloom{border-color:#7fe07a;background:#183224e0}
.w7pl .pc.ko{opacity:.55;filter:grayscale(.7)}
.w7pl .pc.evo{animation:w7plevo .25s infinite alternate}
.w7pl .top{display:flex;align-items:center;gap:6px;font-weight:900;font-size:14px;white-space:nowrap}
.w7pl .top .n{flex:1;overflow:hidden;text-overflow:ellipsis}
.w7pl .lv{font-size:11px;font-weight:900;background:#ffd23f;color:#3a2a00;border-radius:999px;padding:1px 7px}
.w7pl .fm{font-size:10px;font-weight:900;background:#0005;border-radius:999px;padding:1px 6px;color:#ffd9ef}
.w7pl .bar{position:relative;height:7px;border-radius:99px;background:#0006;margin-top:4px;overflow:hidden}
.w7pl .bar i{position:absolute;left:0;top:0;bottom:0;width:var(--f,0%);background:linear-gradient(90deg,#ffd23f,#ff9a3a);border-radius:99px;transition:width .25s}
.w7pl .lean{display:flex;align-items:center;gap:4px;margin-top:4px;font-size:11px;font-weight:900}
.w7pl .lean .m{position:relative;flex:1;height:6px;border-radius:99px;background:linear-gradient(90deg,#7fe07a,#5a5a6a 50%,#ff7a2a)}
.w7pl .lean .m b{position:absolute;top:-3px;width:4px;height:12px;border-radius:3px;background:#fff;box-shadow:0 0 4px #000;left:calc(var(--k,50%) - 2px)}
.w7pl .ab{margin-top:3px;font-size:10px;font-weight:800;color:#ffe2b0}
.w7pl .st{margin-top:3px;font-size:10px;font-weight:900;color:#fff}
.w7pl .eggs{display:flex;gap:6px;align-items:center;background:#2b1d33cc;border-radius:999px;padding:3px 10px 3px 8px;font-size:11px;font-weight:900;width:max-content}
.w7pl .egg{position:relative;width:24px;height:30px}
.w7pl .egg .o{position:absolute;inset:0;border-radius:50% 50% 50% 50%/60% 60% 40% 40%;background:var(--c);box-shadow:inset -3px -4px 0 #0003}
.w7pl .egg .w{position:absolute;inset:-3px;border-radius:50%;background:conic-gradient(#ffb03a var(--k,0%),#fff2 0);-webkit-mask:radial-gradient(circle,transparent 58%,#000 60%);mask:radial-gradient(circle,transparent 58%,#000 60%)}
.w7pl .egg.nest .o{outline:2px dashed #ffd23f;outline-offset:1px}
.w7pl .egg.hot .o{animation:w7plwob .35s infinite alternate}
.w7pl .roster{position:absolute;left:50%;top:15%;transform:translateX(-50%);background:#2b1d33ee;border:3px solid #ff7ab8;border-radius:18px;padding:10px 16px 12px;box-shadow:0 6px 0 #0006;display:none;min-width:310px}
.w7pl .roster.on{display:block}
.w7pl .roster>b{display:block;text-align:center;font-weight:900;font-size:18px;margin-bottom:6px;color:#ffd9ef}
.w7pl .row{display:flex;align-items:center;gap:8px;padding:4px 2px;border-top:1px dashed #ffffff22;font-weight:800;font-size:14px}
.w7pl .row:first-of-type{border-top:0}
.w7pl .row .k{width:20px;height:20px;border-radius:6px;background:#fff2;display:flex;align-items:center;justify-content:center;font-size:12px}
.w7pl .row.on .k{background:#ff7ab8;color:#2b1d33}
.w7pl .row .l{flex:1}
.w7pl .row .x{font-size:11px;color:#ffd9ef}
.w7pl .row .f{font-size:10px;font-weight:900;border-radius:999px;padding:1px 6px;background:#fff2}
.w7pl .row .f.blaze{background:#ff7a2a}.w7pl .row .f.bloom{background:#4fae4a}
.w7pl .row.empty{color:#fff7;font-style:italic;font-size:12px}
.w7pl .tip{text-align:center;font-size:11px;color:#fffa;margin-top:6px}
.w7pl .ban{position:absolute;left:50%;top:26%;transform:translate(-50%,-50%) scale(.6);text-align:center;opacity:0;transition:opacity .3s,transform .35s cubic-bezier(.2,1.6,.4,1)}
.w7pl .ban.on{opacity:1;transform:translate(-50%,-50%) scale(1)}
.w7pl .ban h2{margin:0;font-size:clamp(24px,3.6vw,44px);font-weight:900;text-shadow:0 4px 0 #0008,0 0 24px var(--c,#ff7ab8)}
.w7pl .ban p{margin:4px 0 0;font-size:15px;font-weight:900;color:#fff;text-shadow:0 2px 0 #0008;background:#0005;display:inline-block;padding:3px 12px;border-radius:999px}
.w7pl .fl{position:absolute;inset:0;background:radial-gradient(circle,#fff 0%,#fff8 50%,#fff0 80%);opacity:0;transition:opacity .45s}
.w7pl .fl.on{opacity:.85;transition:none}
.w7pl .msg{position:absolute;left:14px;top:calc(38% - 30px);font-size:13px;font-weight:900;background:#ffd23f;color:#3a2a00;border-radius:999px;padding:3px 12px;display:none;box-shadow:0 3px 0 #0005}
.w7pl .msg.on{display:block;animation:w7plin .3s cubic-bezier(.2,1.5,.4,1)}
@keyframes w7plin{0%{transform:scale(.6);opacity:0}100%{transform:scale(1);opacity:1}}
@keyframes w7plevo{0%{box-shadow:0 0 0 #fff;filter:brightness(1)}100%{box-shadow:0 0 18px #fff;filter:brightness(1.5)}}
@keyframes w7plwob{0%{transform:rotate(-8deg)}100%{transform:rotate(8deg)}}
`;
const NOOP = { update() {}, hide() {}, get mounted() { return false; } };
const hex = (c) => '#' + (c >>> 0).toString(16).padStart(6, '0');
const GLYPH = { blaze: '♨', bloom: '✿' };

function build() {
  const doc = globalThis.document; if (!doc?.createElement) return null;
  const el = (cls, tag = 'div', txt) => { const e = doc.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  if (!doc.getElementById('w7pl-style')) { const s = el('', 'style'); s.id = 'w7pl-style'; s.textContent = CSS; doc.head?.appendChild(s); }
  const root = el('w7pl');
  const cards = el('cards'), eggs = el('eggs'), roster = el('roster'), ban = el('ban'), fl = el('fl'), msg = el('msg');
  const bh = el('', 'h2'), bp = el('', 'p'); ban.append(bh, bp);
  root.append(fl, cards, roster, ban, msg);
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
          const d = el('egg' + (e.nest ? ' nest' : '') + (e.k > 0.8 ? ' hot' : '')); d.style.setProperty('--c', `linear-gradient(${hex(e.color)} 0 40%,#fff7ea 40% 60%,${hex(e.accent)} 60%)`); d.style.setProperty('--k', Math.round(e.k * 100) + '%');
          d.append(el('w'), el('o')); eggs.append(d);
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
