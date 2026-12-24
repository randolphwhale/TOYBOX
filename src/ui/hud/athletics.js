// W7-08 Athletics HUD: self-mounting overlay under #ui (no-op headless). new AthleticsHud().update(state, dt) each frame,
// dispose() removes it. state = AthHub.hudState() (systems/athletics.js):
//   station: {label, live, sub, hint, tries[{txt, foul}], best, medals[gold, silver, bronze], result{txt, medal, pts}} | null
//   banner:  {text, sub, cls ('gold'|'silver'|'bronze'|'none'|'go'), big, id} | null
//   deca:    {state, idx, n, total, best, medal, goal{gold, silver, bronze}, rows[{label, txt, medal, pts, cur}]} | null
//   bnb:     {state, inning, innings, half, you, rival, balls, strikes, outs, bases[3], runner, line{you[], rival[]}, hint, record} | null
// Panels: event card (bottom centre), medal table (right), bat-and-base scoreboard (bottom centre), banner (upper centre).

import { mirror, units } from '../handheld/mirror.js';
const CSS = `
/* laid out in units (12u), drawn by handheld/mirror.js: --hh names what stands behind an element */
.ath { position:absolute; inset:0; pointer-events:none; color:#fff; z-index:30; } .ath * { box-sizing:border-box; } .ath .off { display:none !important; }
.ath i.gold { --hh:badge gold; } .ath i.silver { --hh:badge #cfd8e6; } .ath i.bronze { --hh:badge #d98a4e; } .ath i.none { --hh:hollow; }
.ath-card { position:absolute; bottom:8u; left:50%; transform:translateX(-50%); display:flex; flex-direction:column; align-items:center; gap:4u; white-space:nowrap; } .ath-card * { --hh-text:bare; } .ath-card .t { display:none; } .ath-card .live { font-size:36u; font-weight:800; } .ath-card .live:empty { display:none; } .ath-card .sub { font-size:17u; } .ath-card .tries { display:flex; gap:9u; font-size:16u; } .ath-card .tries span.foul { color:#ffb3a8; }
.ath-card .row { display:flex; gap:4u; justify-content:center; align-items:center; font-size:15u; padding:4u 12u 8u; color:#5b3a2b; --hh:strip gold; --hh-text:plain; } .ath-card .row * { --hh-text:plain; } .ath-card .row i, .ath-tab i.m { display:inline-block; width:14u; height:14u; flex:none; } .ath-card .row i:not(:first-child) { margin-left:8u; } .ath-card .hint { font-size:16u; } .ath-card .best { color:#1f7f96; }
.ath-ban { position:absolute; left:50%; top:28%; transform:translate(-50%,-50%); display:flex; flex-direction:column; align-items:center; gap:6u; white-space:nowrap; opacity:0; transition:opacity .2s; } .ath-ban.on { opacity:1; } .ath-ban.pop { animation:athpop .3s ease-out; } .ath-ban b { font-size:40u; font-weight:800; --hh-text:bare; } .ath-ban.big b { font-size:54u; } .ath-ban small { font-size:17u; color:#5b3a2b; padding:5u 14u 9u; --hh:strip gold; } .ath-ban small:empty { display:none; } .ath-ban.gold b { color:#ffd84a; } .ath-ban.silver b { color:#e6ebf5; } .ath-ban.bronze b { color:#f5b98a; } .ath-ban.none b { color:#ffb3a8; } .ath-ban.go b { color:#b9f08a; }
.ath-tab { position:absolute; right:7u; top:50%; transform:translateY(-50%); width:176u; color:#5b3a2b; padding:7u 11u 12u; --hh:strip red; } .ath-tab h4 { margin:0 0 4u; font-size:16u; font-weight:800; display:flex; justify-content:space-between; } .ath-tab h4 span:first-child { display:none; } .ath-tab .r { display:grid; grid-template-columns:13u 1fr auto 30u; gap:4u; align-items:center; font-size:14u; padding:1u 2u 2u; color:#8f6d5b; } .ath-tab .r.done { color:#5b3a2b; } .ath-tab .r.cur { color:#5b3a2b; font-weight:800; --hh:plain #ffe8a8 4; } .ath-tab .r .m { width:12u; height:12u; } .ath-tab .r .p { text-align:right; } .ath-tab .tot { display:flex; justify-content:space-between; margin-top:4u; font-size:18u; font-weight:800; } .ath-tab .tot span:first-child { visibility:hidden; } .ath-tab .goal { display:none; }
.ath-sb { position:absolute; bottom:8u; left:50%; transform:translateX(-50%); display:flex; flex-direction:column; align-items:center; gap:5u; color:#5b3a2b; } .ath-sb .box { display:flex; align-items:center; padding:6u 8u 10u; --hh:strip gold; } .ath-sb table { border-collapse:collapse; font-size:15u; } .ath-sb td { padding:2u 4u; text-align:center; min-width:12u; } .ath-sb td.n { text-align:left; } .ath-sb td.R { font-size:21u; font-weight:800; } .ath-sb tr.you td.n { color:#c4283f; } .ath-sb tr.riv td.n { color:#2f66c4; } .ath-sb thead td { font-size:13u; color:#8f6d5b; } .ath-sb td.cur { --hh:plain #ffe8a8 3; }
.ath-sb .cnt { display:flex; flex-direction:column; justify-content:center; gap:2u; padding:0 9u; font-size:14u; } .ath-sb .cnt div { display:flex; gap:3u; align-items:center; } .ath-sb .cnt b { width:11u; font-weight:400; } .ath-sb .cnt i { width:12u; height:12u; --hh:hollow; } .ath-sb .cnt i.b { --hh:badge leaf; } .ath-sb .cnt i.s { --hh:badge gold; } .ath-sb .cnt i.o { --hh:badge red; }
.ath-sb .dia { position:relative; width:58u; height:auto !important; aspect-ratio:1; zoom:1; } .ath-sb .dia i { position:absolute; width:16u; height:16u; margin-left:4u; --hh:hollow; } .ath-sb .dia i.on { --hh:badge orange; } .ath-sb .dia i.me { --hh:badge gold; } .ath-sb .inn { font-size:12u; text-align:center; position:absolute; top:42%; left:0; right:0; display:none; } .ath-sb .hint { color:#fff; font-size:16u; white-space:nowrap; --hh-text:bare; }
@keyframes athpop { from { transform:translate(-50%,-80%); opacity:0; } }
`;
let cssDone = false;
const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export class AthleticsHud {
  constructor() {
    if (typeof document === 'undefined') { this.root = null; return; }
    if (!cssDone || !document.getElementById('ath-style')) { const s = el('style'); s.id = 'ath-style'; s.textContent = units(CSS); document.head.appendChild(s); cssDone = true; }
    const root = this.root = el('div', 'ath');
    this.card = el('div', 'ath-card off'); this.tab = el('div', 'ath-tab off'); this.sb = el('div', 'ath-sb off');
    this.ban = el('div', 'ath-ban'); this.banB = el('b'); this.banS = el('small'); this.ban.append(this.banB, this.banS);
    root.append(this.card, this.tab, this.sb, this.ban);
    (document.getElementById('ui') || document.body).appendChild(root); this.drawn = mirror(root, { hud: true });
    this.sig = { card: '', tab: '', sb: '' }; this.banId = -1;
  }
  update(s, dt) {
    if (!this.root || !s) return;
    // bat-and-base scoreboard has priority at the bottom centre
    const sbOn = !!s.bnb, cardOn = !!s.station && !sbOn;
    this.sb.classList.toggle('off', !sbOn); this.card.classList.toggle('off', !cardOn); this.tab.classList.toggle('off', !s.deca);
    if (cardOn) this._card(s.station);
    if (sbOn) this._sb(s.bnb);
    if (s.deca) this._tab(s.deca);
    const B = s.banner, id = B ? B.id : -1;
    if (id !== this.banId) {
      this.banId = id;
      if (B) { this.banB.textContent = B.text; this.banS.textContent = B.sub || ''; this.ban.className = 'ath-ban on' + (B.cls ? ' ' + B.cls : '') + (B.big ? ' big' : ''); void this.ban.offsetWidth; this.ban.classList.add('pop'); }
      else this.ban.className = 'ath-ban';
    }
  }
  _card(st) {
    const tries = st.tries.map((t) => `<span class="${t.foul ? 'foul' : ''}">${esc(t.txt)}</span>`).join('');
    const res = st.result ? `<div class="row"><i class="${st.result.medal || 'none'}"></i> ${esc(st.result.txt)} · ${st.result.pts} pts</div>` : '';
    const html = `<div class="t">${esc(st.label)}</div><div class="live">${esc(st.live || '')}</div>${st.sub ? `<div class="sub">${esc(st.sub)}</div>` : ''}`
      + (tries ? `<div class="tries">${tries}</div>` : '') + res
      + `<div class="row"><i class="gold"></i>${esc(st.medals[0])} <i class="silver"></i>${esc(st.medals[1])} <i class="bronze"></i>${esc(st.medals[2])}${st.best ? ` · <span class="best">best ${esc(st.best)}</span>` : ''}</div>`
      + (st.state === 'idle' && !st.tries.length ? `<div class="hint">${esc(st.hint)}</div>` : '');
    if (html !== this.sig.card) { this.sig.card = html; this.card.innerHTML = html; }
  }
  _tab(d) {
    const rows = d.rows.map((r) => `<div class="r ${r.cur ? 'cur' : ''} ${r.txt ? 'done' : ''}"><i class="m ${r.medal || 'none'}"></i><span>${esc(r.label)}</span><span>${esc(r.txt || (r.cur ? 'now' : ''))}</span><span class="p">${r.txt ? r.pts : ''}</span></div>`).join('');
    const head = d.state === 'over' ? (d.medal ? d.medal[0].toUpperCase() + d.medal.slice(1) + '!' : 'Finished') : `Event ${Math.min(d.idx + 1, d.n)} / ${d.n}`;
    const html = `<h4><span>DECATHLON</span><span>${head}</span></h4>${rows}<div class="tot"><span>TOTAL</span><span>${d.total}</span></div>`
      + `<div class="goal"><span><i class="m gold"></i> ${d.goal.gold}</span><span><i class="m silver"></i> ${d.goal.silver}</span><span><i class="m bronze"></i> ${d.goal.bronze}</span><span>best ${d.best}</span></div>`;
    if (html !== this.sig.tab) { this.sig.tab = html; this.tab.innerHTML = html; }
  }
  _sb(b) {
    const n = Math.max(b.innings, b.line.you.length, b.line.rival.length), cur = b.inning - 1;
    let hd = '<td class="n"></td>', you = '<td class="n">You</td>', riv = '<td class="n">Rival</td>';
    for (let i = 0; i < n; i++) {
      const c = i === cur && b.state !== 'idle' && b.state !== 'over' ? 'cur' : '';
      hd += `<td>${i + 1}</td>`; you += `<td class="${c && b.half === 'top' ? 'cur' : ''}">${b.line.you[i] ?? (i < cur || (i === cur && b.state !== 'idle') ? 0 : '')}</td>`;
      riv += `<td class="${c && b.half === 'bottom' ? 'cur' : ''}">${b.line.rival[i] ?? (i < cur ? 0 : '')}</td>`;
    }
    hd += '<td>R</td>'; you += `<td class="R">${b.you}</td>`; riv += `<td class="R">${b.rival}</td>`;
    const dots = (n, k, c) => Array.from({ length: k }, (_, i) => `<i class="${i < n ? c : ''}"></i>`).join('');
    const pos = [[44, 22], [22, 0], [0, 22]]; // 1st (right), 2nd (top), 3rd (left)
    const bases = pos.map(([x, y], i) => `<i class="${b.bases[i] ? 'on' : ''} ${b.runner === i + 1 ? 'me' : ''}" style="left:calc(var(--u) * ${x * 0.85});top:calc(var(--u) * ${y * 0.85})"></i>`).join('') + `<i class="${b.runner === 0 ? 'me' : ''}" style="left:calc(var(--u) * 18.7);top:calc(var(--u) * 37.4)"></i>`;
    const inn = b.state === 'over' ? 'FINAL' : `${b.half === 'top' ? 'TOP' : 'BOT'} ${b.inning}`;
    const html = `<div class="box"><table><thead><tr>${hd}</tr></thead><tbody><tr class="you">${you}</tr><tr class="riv">${riv}</tr></tbody></table>`
      + `<div class="cnt"><div><b>B</b>${dots(b.balls, 3, 'b')}</div><div><b>S</b>${dots(b.strikes, 2, 's')}</div><div><b>O</b>${dots(b.outs, 2, 'o')}</div></div>`
      + `<div class="dia">${bases}<div class="inn">${inn}</div></div></div>`
      + (b.hint ? `<div class="hint">${esc(b.hint)}</div>` : `<div class="hint">${esc(b.record)}</div>`);
    if (html !== this.sig.sb) { this.sig.sb = html; this.sb.innerHTML = html; }
  }
  dispose() { this.drawn?.stop(); this.root?.remove(); this.root = null; }
}
