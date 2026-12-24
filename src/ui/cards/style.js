// W3-06 Cards UI: shared CSS (injected once) and DOM builders for card faces, toy tokens and keyword tooltips.
//   ensureCardCss(), cardEl(card, {foil, count, size, dim, isNew, onClick}) -> HTMLElement (.scc), cardBack(sleeveSet) -> el,
//   kwChips(kw) -> html, esc(s), host() -> mount root (#ui or body), E(tag, cls, text)
import { mirror, units } from '../handheld/mirror.js';
import { K } from './lib.js';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const doc = () => (typeof document !== 'undefined' ? document : null);
export const host = () => doc()?.getElementById('ui') || doc()?.body;
export function E(tag, cls, text) { const e = doc().createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

const CSS = `
/* laid out in units (12u), drawn by handheld/mirror.js: --hh names what stands behind an element */
.scx{position:fixed;inset:0;z-index:84;pointer-events:auto;color:#5b3a2b;display:grid;place-items:center;--hh:field #7a62c9 stars;user-select:none;-webkit-user-select:none} .scx *{box-sizing:border-box} .scx button{border:0;background:none;padding:0;cursor:pointer}
.scx .scx-pn{position:relative;width:min(626u,99vw);height:min(350u,98vh);display:grid;grid-template-rows:auto minmax(0,1fr) auto;padding:9u 14u 10u;grid-template-columns:minmax(0,1fr);--hh:sheet pink hearts 0}
.scx .scx-hd{display:flex;align-items:center;gap:9u;padding:0 0 6u;--hh:line} .scx .scx-hd b{font-size:21u;font-weight:800;white-space:nowrap} .scx .scx-hd .sub{display:none} .scx .scx-hd .sp{flex:1} .scx .scx-hd .pill{font-size:15u;display:flex;align-items:center;gap:4u;white-space:nowrap} .scx .scx-x{width:23u;height:23u;color:#fff;font-size:14u !important;padding-bottom:2u !important;--hh:badge red}
.scx .scx-ft{display:flex;align-items:center;gap:8u;padding:5u 0 0;font-size:14u;color:#8f6d5b;min-height:20u} .scx .scx-ft .tb-hintbar{justify-content:flex-start;gap:2u 11u;font-size:13u}
.scx .btn{color:#5b3a2b;padding:4u 11u 8u;font-size:15u;--hh:btn #f3dfb6 7} .scx .btn.go{color:#fff;--hh:btn teal 7} .scx .btn.hot{color:#fff;--hh:btn red 7} .scx .btn.dim,.scx .btn:disabled{opacity:.45;cursor:default} .scx .btn.tb-navfocus{--hh:btn #f3dfb6 7 | chosen gold 7} .scx .btn.go.tb-navfocus{--hh:btn teal 7 | chosen gold 7} .scx .btn.hot.tb-navfocus{--hh:btn red 7 | chosen gold 7}
.scx .tabs{display:flex;gap:3u} .scx .tab{white-space:nowrap;padding:3u 9u 6u;font-size:15u;--hh:btn #f3dfb6 7} .scx .tab.on{color:#fff;--hh:btn pink 7} .scx .tab.tb-navfocus{--hh:btn #f3dfb6 7 | chosen gold 7} .scx .tab.on.tb-navfocus{--hh:btn pink 7 | chosen gold 7}
/* a card: small ones show only its cost, picture and strength; the large one beside them can be read */
.scc{--cw:66u;--fc:#ffb13d;position:relative;width:var(--cw);height:calc(var(--cw)*1.4);padding:3u 3u 6u;display:flex;flex-direction:column;gap:2u;color:#5b3a2b;flex:none;transition:transform .15s;text-align:left;--hh:btn var(--fc) 6} button.scc{padding:3u 3u 6u}
.scc .tp{display:flex;align-items:center;gap:4u;position:absolute;left:-2u;top:-2u;right:3u;z-index:2} .scc .co{flex:none;width:20u;height:20u;display:grid;place-items:center;font-weight:800;font-size:15u;--hh:badge gold} .scc .co.up{color:#fff;--hh:badge red} .scc .co.dn{color:#fff;--hh:badge leaf} .scc .nm{display:none;flex:1;min-width:0;font-weight:800;font-size:14u;line-height:1;color:#fff;--hh-text:rim var(--fc)} .scc .gem{display:none;width:12u;height:12u;--hh:badge var(--rc)}
.scc .art{position:relative;flex:1;min-height:0;display:grid;place-items:center;overflow:hidden;--hh:plain #fff6e0 4} .scc .art img{width:100%;height:100%;object-fit:contain} .scc .art .ph{width:18u;height:18u;--hh:hollow} .scc .ty,.scc .tx,.scc .sn{display:none}
.scc .ft{position:absolute;left:-1u;right:-1u;bottom:1u;z-index:2;display:flex;justify-content:space-between} .scc .pw,.scc .hp{width:20u;height:20u;display:grid;place-items:center;font-weight:800;font-size:15u;color:#fff;--hh:badge orange;--hh-text:rim orange} .scc .hp{--hh:badge red;--hh-text:rim red}
.scc.lg{padding:4u 5u 8u} .scc.lg .tp{position:static;margin:0 1u} .scc.lg .nm{display:block} .scc.lg .gem{display:block} .scc.lg .art{flex:0 0 38%} .scc.lg .ty{display:flex;font-size:12u;color:#fff;--hh-text:rim var(--fc);margin-left:3u} .scc.lg .ty i{display:none} .scc.lg .tx{display:block;flex:1;min-height:0;padding:4u 5u 12u;font-size:12.5u;line-height:1.02;overflow:hidden;--hh:plain #fff6e0 4} .scc .tx b{color:#8a3fb8;font-weight:400} .scc .tx .fl{display:none} .scc.lg .ft{bottom:0}
.scc .cnt{position:absolute;z-index:3;right:0;top:0;font-weight:800;font-size:14u;color:#fff;--hh-text:bare} .scc .new{position:absolute;z-index:3;right:-4u;top:14u;color:#fff;font-size:13u;padding:2u 5u 4u 12u;--hh:btn red 5}
.scc.dim{opacity:.4} .scc.foil{--hh:patch var(--fc) stars 6} .scc.sel{transform:translateY(-7u);--hh:btn var(--fc) 6 | chosen gold 6} .scc.cant{opacity:.55} .scc.tb-navfocus,.tb-navfocus>.scc,.scc:hover{--hh:btn var(--fc) 6 | chosen gold 6}
.scc-back{--cw:66u;width:var(--cw);height:calc(var(--cw)*1.4);flex:none;--hh:patch var(--sb1,#7a4bd8) hearts 6}
.sck{display:inline-block;padding:1u 5u 3u;font-size:13u;--hh:card #ffe3ee paper 5}
`;
export function ensureCardCss() {
  const d = doc(); if (!d || d.getElementById('sc-card-css')) return;
  const s = d.createElement('style'); s.id = 'sc-card-css'; s.textContent = units(CSS); d.head.appendChild(s);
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
  if (o.size) el.style.setProperty('--cw', `calc(var(--u) * ${o.size / 2})`); if (o.size >= 200) el.classList.add('lg'); // sizes are given for a picture of 1280
  el.dataset.card = c.id;
  const cost = o.cost != null ? o.cost : c.cost;
  const cc = o.cost != null && o.cost > c.cost ? ' up' : o.cost != null && o.cost < c.cost ? ' dn' : '';
  const flav = c.flavour ? `<span class="fl">${esc(c.flavour)}</span>` : '';
  el.innerHTML = `<div class="tp"><span class="co${cc}">${cost}</span><span class="nm">${esc(c.name)}</span><span class="gem" title="${esc(K.RARITY[c.rarity]?.label || '')}"></span></div>
    <div class="art"><span class="ph"></span></div>
    <div class="ty">${esc(K.TYPES[c.type] || c.type)}<i>${esc(set.glyph || '')}</i></div>
    <div class="tx">${ruleHTML(c) || ''}${o.noFlavour && c.text ? '' : flav}</div>
    <div class="ft">${c.type === 'toy' ? `<span class="pw">${o.pow ?? c.pow}</span>` : '<span></span>'}<span class="sn">${c.token ? 'TOKEN' : `${esc(set.label.split(' ')[0].toUpperCase().slice(0, 9))} ${c.n || ''}/${c.of || ''}`}</span>${c.type === 'toy' ? `<span class="hp">${o.hp ?? c.hp}</span>` : '<span></span>'}</div>
    ${o.count != null && o.count > 0 ? `<span class="cnt">x${o.count}</span>` : ''}${o.isNew ? '<span class="new">New</span>' : ''}`;
  const art = el.querySelector('.art');
  const put = (u) => { if (!u || !art.isConnected && !el.isConnected && false) return; if (u) art.innerHTML = `<img alt="" src="${u}">`; };
  const u = K.artUrl(c); if (u) put(u); else K.requestArt(c, put);
  if (o.onClick) el.addEventListener('click', (e) => o.onClick(e, c));
  return el;
}
export function cardBack(set, size) { ensureCardCss(); const el = E('div', 'scc-back'); const s = K.SET[set]; if (s) { el.style.setProperty('--sb1', s.color); el.style.setProperty('--sb2', s.accent); } if (size) el.style.setProperty('--cw', `calc(var(--u) * ${size / 2})`); return el; }
// what the keywords of a card mean, for the panel beside the cards
export function tipHTML(c) {
  const kws = Object.keys(c.kw || {}).filter((k) => K.KW[k]);
  for (const f of c.fx || []) if (f.when && K.KW[f.when] && !kws.includes(f.when)) kws.push(f.when);
  return kws.map((k) => `<div><b>${esc(K.KW[k].name)}${K.KW[k].n && typeof c.kw?.[k] === 'number' ? ' ' + c.kw[k] : ''}</b>: ${esc(K.KW[k].text)}</div>`).join('');
}
export function statusChips(t) {
  const out = [];
  if (t.boxed) out.push(['boxed', 'Boxed']); if (t.soggy) out.push(['soggy', 'Soggy']); if (t.burning) out.push(['burning', 'Burn ' + t.burning]); if (t.frozen) out.push(['frozen', 'Frozen']); if (t.stuck) out.push(['stuck', 'Stuck']); if (t.dent) out.push(['dented', 'Dented']);
  if (t.bubble) out.push(['bubble', 'Bubble']);
  return out.map(([k, l]) => `<span class="st st-${k}" title="${esc(K.STATUSES[k]?.text || 'The first damage it takes is ignored.')}">${esc(l)}</span>`).join('');
}
