// W3-06 Cards UI: shared CSS (injected once) and DOM builders for card faces, toy tokens and keyword tooltips.
//   ensureCardCss(), cardEl(card, {foil, count, size, dim, isNew, onClick}) -> HTMLElement (.scc), cardBack(sleeveSet) -> el,
//   kwChips(kw) -> html, esc(s), host() -> mount root (#ui or body), E(tag, cls, text)
import { K } from './lib.js';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const doc = () => (typeof document !== 'undefined' ? document : null);
export const host = () => doc()?.getElementById('ui') || doc()?.body;
export function E(tag, cls, text) { const e = doc().createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

const CSS = `
.scx{position:fixed;inset:0;z-index:84;pointer-events:auto;font-family:var(--font,ui-rounded,system-ui,sans-serif);color:#2a2f4a;display:grid;place-items:center;background:radial-gradient(circle at 50% 40%,#2a3060e0,#141830f2);animation:scxIn .2s ease-out;user-select:none;-webkit-user-select:none}
@keyframes scxIn{from{opacity:0}to{opacity:1}}
.scx button{font-family:inherit;cursor:pointer}
.scx .scx-pn{position:relative;width:min(1180px,97vw);height:min(700px,96vh);background:#fff8ee;border-radius:26px;box-shadow:0 10px 0 #0004,0 30px 90px #000a;display:grid;grid-template-rows:auto 1fr auto;overflow:hidden;animation:scxPop .32s cubic-bezier(.2,1.5,.4,1)}
@keyframes scxPop{from{transform:scale(.92) translateY(18px)}to{transform:none}}
.scx .scx-hd{display:flex;align-items:center;gap:12px;padding:10px 16px;background:linear-gradient(90deg,var(--hc1,#7a4bd8),var(--hc2,#ff5fa8));color:#fff}
.scx .scx-hd b{font-size:22px;font-weight:900;text-shadow:0 2px 0 #0003;letter-spacing:.01em}
.scx .scx-hd .sub{font-size:13px;font-weight:800;opacity:.92}
.scx .scx-hd .sp{flex:1}
.scx .scx-hd .pill{background:#0003;border-radius:999px;padding:4px 12px;font-weight:900;font-size:14px;display:flex;align-items:center;gap:6px;white-space:nowrap}
.scx .scx-x{width:36px;height:36px;border-radius:50%;border:0;background:#fff3;color:#fff;font:900 18px var(--font,system-ui)}
.scx .scx-ft{display:flex;align-items:center;gap:10px;padding:8px 14px;border-top:2px dashed #ecd8bc;font:800 12px var(--font,system-ui);color:#8a7a6a;min-height:40px}
.scx .scx-ft .tb-hintbar{display:flex;gap:12px;flex-wrap:wrap}
.scx .btn{border:0;border-radius:14px;padding:8px 14px;font:900 14px var(--font,system-ui);background:#f3e3cc;color:#6a4a2a;box-shadow:0 3px 0 #d8c0a0;transition:transform .08s}
.scx .btn:hover{transform:translateY(-1px)}.scx .btn:active{transform:translateY(2px);box-shadow:0 1px 0 #d8c0a0}
.scx .btn.go{background:#52d06a;color:#103018;box-shadow:0 3px 0 #2f9a45}.scx .btn.hot{background:#ff8a3d;color:#fff;box-shadow:0 3px 0 #c8602a}
.scx .btn.dim,.scx .btn:disabled{opacity:.45;cursor:default}
.scx .tabs{display:flex;gap:6px;flex-wrap:wrap}
.scx .tab{border:0;border-radius:999px;padding:6px 13px;font:900 13px var(--font,system-ui);background:#f3e3cc;color:#7a5a3a}
.scx .tab.on{background:#7a4bd8;color:#fff;box-shadow:0 3px 0 #4a2a98}
/* card face: everything in em of --cw/10 */
.scc{--cw:132px;--fc:#ffb13d;--fa:#7a4bd8;position:relative;width:var(--cw);height:calc(var(--cw)*1.42);font-size:calc(var(--cw)/10);border-radius:.8em;background:linear-gradient(160deg,var(--fc),color-mix(in srgb,var(--fc) 70%,#000));padding:.42em;box-sizing:border-box;box-shadow:0 .25em 0 #0003,0 .5em 1.2em #0003;display:flex;flex-direction:column;gap:.25em;color:#1d2340;flex:none;transition:transform .15s,box-shadow .15s;overflow:hidden;text-align:left;border:0}
.scc .in{position:absolute;inset:.42em;border-radius:.55em;background:#fffaf0;opacity:.0}
.scc .tp{display:flex;align-items:center;gap:.3em;position:relative;z-index:1}
.scc .co{flex:none;width:1.9em;height:2.3em;border-radius:.35em .35em .5em .5em;background:linear-gradient(#ffe14d,#ffb81f);box-shadow:inset 0 -.25em 0 #c88a00,0 .12em 0 #0004;display:grid;place-items:center;font-weight:900;font-size:1.25em;line-height:1;color:#3a2a00;position:relative}
.scc .co:before{content:'';position:absolute;top:-.22em;left:50%;transform:translateX(-50%);width:.7em;height:.25em;border-radius:.1em .1em 0 0;background:#c88a00}
.scc .co.up{background:linear-gradient(#ff9a9a,#ff4d5a);color:#fff;box-shadow:inset 0 -.25em 0 #a8202a}
.scc .co.dn{background:linear-gradient(#9cf5a8,#3fbf5f);box-shadow:inset 0 -.25em 0 #1f8a3a}
.scc .nm{flex:1;min-width:0;font-weight:900;font-size:1.02em;line-height:1.05;color:#fff;text-shadow:0 .1em 0 #0005;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
.scc .gem{flex:none;width:1.15em;height:1.15em;border-radius:50%;background:var(--rc);box-shadow:inset 0 -.18em 0 #0003,0 0 0 .12em #fff8}
.scc.r-E .gem{border-radius:.25em;transform:rotate(45deg) scale(.85)}
.scc.r-L .gem{clip-path:polygon(50% 0,61% 35%,98% 35%,68% 57%,79% 91%,50% 70%,21% 91%,32% 57%,2% 35%,39% 35%);border-radius:0;transform:scale(1.35)}
.scc .art{position:relative;z-index:1;flex:none;height:42%;border-radius:.45em;background:radial-gradient(circle at 50% 40%,#fff,color-mix(in srgb,var(--fc) 30%,#fff) 75%);overflow:hidden;display:grid;place-items:center;box-shadow:inset 0 0 0 .12em #0001}
.scc .art img{width:100%;height:100%;object-fit:contain;filter:drop-shadow(0 .15em .1em #0003)}
.scc .art .ph{width:2.6em;height:2.6em;border-radius:50%;background:color-mix(in srgb,var(--fc) 50%,#fff);animation:sccPh 1s ease-in-out infinite alternate}
@keyframes sccPh{from{opacity:.35}to{opacity:.8}}
.scc.r-L .art{overflow:visible}.scc.r-L .art img{transform:scale(1.12) translateY(-.2em)}
.scc .ty{position:relative;z-index:1;font-size:.72em;font-weight:900;letter-spacing:.06em;text-transform:uppercase;color:#fff;opacity:.95;display:flex;gap:.4em;align-items:center}
.scc .ty i{font-style:normal;opacity:.8}
.scc .tx{position:relative;z-index:1;flex:1;min-height:0;background:#fffaf0;border-radius:.45em;padding:.35em .45em;font-size:.78em;font-weight:700;line-height:1.18;overflow:hidden;color:#2a2f4a}
.scc .tx b{font-weight:900;color:#5a2a98}
.scc .tx .fl{display:block;margin-top:.25em;font-style:italic;font-weight:600;color:#8a7a6a}
.scc .ft{position:relative;z-index:1;display:flex;align-items:center;justify-content:space-between;height:1.9em}
.scc .pw,.scc .hp{min-width:1.9em;height:1.9em;border-radius:50%;display:grid;place-items:center;font-weight:900;font-size:1.15em;line-height:1;color:#fff;box-shadow:inset 0 -.2em 0 #0003,0 .1em 0 #0004}
.scc .pw{background:#ff6a3d}.scc .hp{background:#e0384f;border-radius:.5em .5em 50% 50%}
.scc .sn{font-size:.66em;font-weight:900;color:#fff;opacity:.85;letter-spacing:.04em}
.scc .cnt{position:absolute;z-index:3;right:-.1em;top:2.7em;background:#1d2340;color:#fff;font-weight:900;font-size:.9em;border-radius:999px;padding:.05em .45em;box-shadow:0 .1em 0 #0005}
.scc .new{position:absolute;z-index:3;left:-.3em;top:3.3em;background:#ff4d6d;color:#fff;font-weight:900;font-size:.85em;padding:.1em .5em;border-radius:.3em;transform:rotate(-14deg);box-shadow:0 .12em 0 #0005;animation:sccNew .5s cubic-bezier(.2,2,.4,1)}
@keyframes sccNew{from{transform:rotate(-14deg) scale(2.4);opacity:0}to{transform:rotate(-14deg) scale(1);opacity:1}}
.scc.dim{filter:grayscale(1) brightness(1.08);opacity:.45}
.scc.dim .art img{filter:brightness(0) opacity(.35)}
.scc.foil:after{content:'';position:absolute;inset:0;z-index:2;pointer-events:none;border-radius:inherit;background:linear-gradient(115deg,transparent 20%,#ffffff70 32%,#ff9af555 38%,#9af8ff55 44%,transparent 56%);background-size:250% 250%;animation:sccFoil 3.2s linear infinite;mix-blend-mode:screen}
@keyframes sccFoil{from{background-position:120% 0}to{background-position:-120% 0}}
.scc.foil{box-shadow:0 0 0 .14em #fff,0 0 1em #fff8,0 .25em 0 #0003}
.scc.sel{transform:translateY(-.9em) scale(1.04);box-shadow:0 0 0 .25em #ffc61a,0 .9em 1.6em #0005}
.scc.cant{filter:saturate(.35) brightness(.92)}
.scc-back{--cw:132px;width:var(--cw);height:calc(var(--cw)*1.42);font-size:calc(var(--cw)/10);border-radius:.8em;background:repeating-linear-gradient(45deg,var(--sb1,#7a4bd8) 0 .8em,var(--sb2,#9b6bff) .8em 1.6em);box-shadow:inset 0 0 0 .4em #fff,0 .25em 0 #0003;display:grid;place-items:center;flex:none}
.scc-back:after{content:'\\2665';color:#fff;font-size:3em;text-shadow:0 .08em 0 #0004}
.sck{display:inline-block;background:#efe2ff;color:#5a2a98;border-radius:999px;padding:0 .45em;margin:0 .15em .1em 0;font-weight:900}
.sc-tip{position:fixed;z-index:95;max-width:280px;background:#1d2340;color:#fff;border-radius:12px;padding:8px 11px;font:700 12.5px/1.35 var(--font,system-ui);pointer-events:none;box-shadow:0 6px 20px #0006}
.sc-tip b{color:#ffd23f}
`;
export function ensureCardCss() {
  const d = doc(); if (!d || d.getElementById('sc-card-css')) return;
  const s = d.createElement('style'); s.id = 'sc-card-css'; s.textContent = CSS; d.head.appendChild(s);
}
const KW_SKIP_TEXT = new Set(['snack', 'bounce', 'gust', 'rummage']);
// rule text with keyword names in bold
export function ruleHTML(c) {
  let t = esc(c.text || '');
  for (const k of Object.values(K.KW)) t = t.replace(new RegExp('\\b(' + k.name.replace(/[-]/g, '\\-') + ')\\b', 'g'), '<b>$1</b>');
  return t;
}
export function cardEl(c, o = {}) {
  ensureCardCss();
  const set = K.SET[c.set] || K.SET.basics;
  const el = E(o.tag || 'div', 'scc r-' + (c.rarity || 'C') + (o.foil ? ' foil' : '') + (o.dim ? ' dim' : ''));
  el.style.setProperty('--fc', set.color); el.style.setProperty('--fa', set.accent); el.style.setProperty('--rc', K.RARITY[c.rarity]?.color || '#999');
  if (o.size) el.style.setProperty('--cw', o.size + 'px');
  el.dataset.card = c.id;
  const cost = o.cost != null ? o.cost : c.cost;
  const cc = o.cost != null && o.cost > c.cost ? ' up' : o.cost != null && o.cost < c.cost ? ' dn' : '';
  const flav = c.flavour ? `<span class="fl">${esc(c.flavour)}</span>` : '';
  el.innerHTML = `<div class="tp"><span class="co${cc}">${cost}</span><span class="nm">${esc(c.name)}</span><span class="gem" title="${esc(K.RARITY[c.rarity]?.label || '')}"></span></div>
    <div class="art"><span class="ph"></span></div>
    <div class="ty">${esc(K.TYPES[c.type] || c.type)}<i>${esc(set.glyph || '')}</i></div>
    <div class="tx">${ruleHTML(c) || ''}${o.noFlavour && c.text ? '' : flav}</div>
    <div class="ft">${c.type === 'toy' ? `<span class="pw">${o.pow ?? c.pow}</span>` : '<span></span>'}<span class="sn">${c.token ? 'TOKEN' : `${esc(set.label.split(' ')[0].toUpperCase().slice(0, 9))} ${c.n || ''}/${c.of || ''}`}</span>${c.type === 'toy' ? `<span class="hp">${o.hp ?? c.hp}</span>` : '<span></span>'}</div>
    ${o.count != null && o.count > 0 ? `<span class="cnt">x${o.count}</span>` : ''}${o.isNew ? '<span class="new">NEW</span>' : ''}`;
  const art = el.querySelector('.art');
  const put = (u) => { if (!u || !art.isConnected && !el.isConnected && false) return; if (u) art.innerHTML = `<img alt="" src="${u}">`; };
  const u = K.artUrl(c); if (u) put(u); else K.requestArt(c, put);
  if (o.onClick) el.addEventListener('click', (e) => o.onClick(e, c));
  if (o.tip !== false) attachTip(el, c);
  return el;
}
export function cardBack(set, size) { ensureCardCss(); const el = E('div', 'scc-back'); const s = K.SET[set]; if (s) { el.style.setProperty('--sb1', s.color); el.style.setProperty('--sb2', s.accent); } if (size) el.style.setProperty('--cw', size + 'px'); return el; }
// keyword tooltip on hover (mouse) — keyboard users get the same text in the side panel of each screen
let tipEl = null;
export function tipHTML(c) {
  const kws = Object.keys(c.kw || {}).filter((k) => K.KW[k]);
  for (const f of c.fx || []) if (f.when && K.KW[f.when] && !kws.includes(f.when)) kws.push(f.when);
  return kws.map((k) => `<div><b>${esc(K.KW[k].name)}${K.KW[k].n && typeof c.kw?.[k] === 'number' ? ' ' + c.kw[k] : ''}</b>: ${esc(K.KW[k].text)}</div>`).join('');
}
function attachTip(el, c) {
  const html = tipHTML(c); if (!html) return;
  el.addEventListener('mouseenter', (e) => { const d = doc(); if (!tipEl) { tipEl = d.createElement('div'); tipEl.className = 'sc-tip'; } tipEl.innerHTML = html; d.body.appendChild(tipEl); const r = el.getBoundingClientRect(); const x = Math.min(innerWidth - 290, r.right + 8), y = Math.max(8, Math.min(innerHeight - 120, r.top)); tipEl.style.left = (x < r.right ? r.left - 290 : x) + 'px'; tipEl.style.top = y + 'px'; });
  el.addEventListener('mouseleave', () => tipEl?.remove());
}
export function hideTip() { tipEl?.remove(); }
export function statusChips(t) {
  const out = [];
  if (t.boxed) out.push(['boxed', 'Boxed']); if (t.soggy) out.push(['soggy', 'Soggy']); if (t.burning) out.push(['burning', 'Burn ' + t.burning]); if (t.frozen) out.push(['frozen', 'Frozen']); if (t.stuck) out.push(['stuck', 'Stuck']); if (t.dent) out.push(['dented', 'Dented']);
  if (t.bubble) out.push(['bubble', 'Bubble']);
  return out.map(([k, l]) => `<span class="st st-${k}" title="${esc(K.STATUSES[k]?.text || 'The first damage it takes is ignored.')}">${esc(l)}</span>`).join('');
}
