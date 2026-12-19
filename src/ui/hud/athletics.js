// W7-08 Athletics HUD: self-mounting overlay under #ui (no-op headless). new AthleticsHud().update(state, dt) each frame,
// dispose() removes it. state = AthHub.hudState() (systems/athletics.js):
//   station: {label, live, sub, hint, tries[{txt, foul}], best, medals[gold, silver, bronze], result{txt, medal, pts}} | null
//   banner:  {text, sub, cls ('gold'|'silver'|'bronze'|'none'|'go'), big, id} | null
//   deca:    {state, idx, n, total, best, medal, goal{gold, silver, bronze}, rows[{label, txt, medal, pts, cur}]} | null
//   bnb:     {state, inning, innings, half, you, rival, balls, strikes, outs, bases[3], runner, line{you[], rival[]}, hint, record} | null
// Panels: event card (bottom centre), medal table (right), bat-and-base scoreboard (bottom centre), banner (upper centre).

const CSS = `
.ath { position:absolute; inset:0; pointer-events:none; color:#fff; font-family:var(--font, system-ui, sans-serif); z-index:30; }
.ath .off { display:none !important; }
.ath-card { position:absolute; bottom:16px; left:50%; transform:translateX(-50%); min-width:300px; max-width:560px; background:rgba(28,32,58,.86); border-radius:18px; padding:8px 16px 9px; box-shadow:0 4px 0 rgba(0,0,0,.2); text-align:center; }
.ath-card .t { font:900 13px var(--font, system-ui); letter-spacing:1px; text-transform:uppercase; color:#ffd23f; }
.ath-card .live { font:900 34px/1.05 var(--font, system-ui); font-variant-numeric:tabular-nums; text-shadow:0 2px 0 rgba(0,0,0,.25); min-height:4px; }
.ath-card .sub { font:800 12px var(--font, system-ui); opacity:.9; }
.ath-card .tries { display:flex; gap:5px; justify-content:center; margin-top:4px; flex-wrap:wrap; }
.ath-card .tries span { font:800 11px var(--font, system-ui); background:rgba(255,255,255,.14); padding:2px 8px; border-radius:999px; }
.ath-card .tries span.foul { background:rgba(255,77,77,.35); }
.ath-card .row { display:flex; gap:6px; justify-content:center; align-items:center; margin-top:5px; font:800 11px var(--font, system-ui); }
.ath-card .row i, .ath-tab i.m { display:inline-block; width:11px; height:11px; border-radius:50%; vertical-align:-1px; box-shadow:inset 0 -2px 0 rgba(0,0,0,.25); }
.ath i.gold { background:#ffd23f; } .ath i.silver { background:#d7dde8; } .ath i.bronze { background:#d98a4e; } .ath i.none { background:rgba(255,255,255,.18); }
.ath-card .hint { font:700 11px var(--font, system-ui); opacity:.75; margin-top:4px; }
.ath-card .best { color:#9fe8ff; }
.ath-ban { position:absolute; left:50%; top:26%; transform:translate(-50%,-50%); text-align:center; white-space:nowrap; opacity:0; transition:opacity .2s; }
.ath-ban.on { opacity:1; }
.ath-ban.pop { animation:athpop .45s cubic-bezier(.3,1.6,.5,1); }
.ath-ban b { display:block; font:900 60px/1 var(--font, system-ui); text-shadow:0 5px 0 rgba(0,0,0,.25), 0 0 26px rgba(0,0,0,.2); }
.ath-ban.big b { font-size:88px; }
.ath-ban small { display:block; font:900 19px var(--font, system-ui); margin-top:6px; text-shadow:0 2px 0 rgba(0,0,0,.35); }
.ath-ban.gold b { color:#ffd23f; } .ath-ban.silver b { color:#e6ebf5; } .ath-ban.bronze b { color:#f0a46a; } .ath-ban.none b { color:#ff8a8a; } .ath-ban.go b { color:#7dff9a; }
.ath-tab { position:absolute; right:14px; top:50%; transform:translateY(-50%); width:236px; background:rgba(28,32,58,.86); border-radius:16px; padding:8px 10px; box-shadow:0 4px 0 rgba(0,0,0,.2); }
.ath-tab h4 { margin:0 0 4px; font:900 13px var(--font, system-ui); letter-spacing:1px; color:#ffd23f; display:flex; justify-content:space-between; }
.ath-tab .r { display:grid; grid-template-columns:14px 1fr auto 40px; gap:5px; align-items:center; font:800 11px var(--font, system-ui); padding:2px 4px; border-radius:8px; opacity:.6; }
.ath-tab .r.done { opacity:1; } .ath-tab .r.cur { opacity:1; background:rgba(255,210,63,.22); }
.ath-tab .r .p { text-align:right; font-variant-numeric:tabular-nums; }
.ath-tab .tot { display:flex; justify-content:space-between; margin-top:5px; font:900 15px var(--font, system-ui); border-top:1px solid rgba(255,255,255,.2); padding-top:4px; }
.ath-tab .goal { font:700 10px var(--font, system-ui); opacity:.8; margin-top:2px; display:flex; gap:7px; }
.ath-sb { position:absolute; bottom:16px; left:50%; transform:translateX(-50%); display:flex; flex-direction:column; align-items:center; gap:4px; }
.ath-sb .box { display:flex; align-items:stretch; background:rgba(28,32,58,.9); border-radius:16px; overflow:hidden; box-shadow:0 4px 0 rgba(0,0,0,.2); }
.ath-sb table { border-collapse:collapse; font:800 12px var(--font, system-ui); font-variant-numeric:tabular-nums; margin:6px 4px 6px 10px; }
.ath-sb td { padding:1px 6px; text-align:center; min-width:14px; }
.ath-sb td.n { text-align:left; font-weight:900; } .ath-sb td.R { font:900 18px var(--font, system-ui); color:#ffd23f; }
.ath-sb tr.you td.n { color:#ff9a6b; } .ath-sb tr.riv td.n { color:#7fb0ff; } .ath-sb thead td { opacity:.6; font-size:10px; }
.ath-sb td.cur { background:rgba(255,255,255,.12); border-radius:4px; }
.ath-sb .cnt { display:flex; flex-direction:column; justify-content:center; gap:3px; padding:6px 10px; background:rgba(0,0,0,.18); font:900 11px var(--font, system-ui); }
.ath-sb .cnt div { display:flex; gap:4px; align-items:center; } .ath-sb .cnt b { width:12px; }
.ath-sb .cnt i { width:10px; height:10px; border-radius:50%; background:rgba(255,255,255,.18); }
.ath-sb .cnt i.b { background:#52d06a; } .ath-sb .cnt i.s { background:#ffd23f; } .ath-sb .cnt i.o { background:#ff4d4d; }
.ath-sb .dia { position:relative; width:58px; margin:6px 10px; }
.ath-sb .dia i { position:absolute; width:14px; height:14px; transform:rotate(45deg); background:rgba(255,255,255,.2); border:2px solid rgba(255,255,255,.5); }
.ath-sb .dia i.on { background:#ff8a5c; border-color:#fff; box-shadow:0 0 8px #ff8a5c; }
.ath-sb .dia i.me { background:#ffd23f; border-color:#fff; box-shadow:0 0 10px #ffd23f; }
.ath-sb .inn { font:900 11px var(--font, system-ui); text-align:center; position:absolute; bottom:-2px; left:0; right:0; opacity:.8; }
.ath-sb .hint { font:800 12px var(--font, system-ui); background:rgba(28,32,58,.65); padding:3px 12px; border-radius:999px; white-space:nowrap; }
@keyframes athpop { from { transform:translate(-50%,-50%) scale(.3); opacity:0; } }
`;
let cssDone = false;
const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export class AthleticsHud {
  constructor() {
    if (typeof document === 'undefined') { this.root = null; return; }
    if (!cssDone || !document.getElementById('ath-style')) { const s = el('style'); s.id = 'ath-style'; s.textContent = CSS; document.head.appendChild(s); cssDone = true; }
    const root = this.root = el('div', 'ath');
    this.card = el('div', 'ath-card off'); this.tab = el('div', 'ath-tab off'); this.sb = el('div', 'ath-sb off');
    this.ban = el('div', 'ath-ban'); this.banB = el('b'); this.banS = el('small'); this.ban.append(this.banB, this.banS);
    root.append(this.card, this.tab, this.sb, this.ban);
    (document.getElementById('ui') || document.body).appendChild(root);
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
    const head = d.state === 'over' ? (d.medal ? d.medal.toUpperCase() + '!' : 'FINISHED') : `EVENT ${Math.min(d.idx + 1, d.n)} / ${d.n}`;
    const html = `<h4><span>DECATHLON</span><span>${head}</span></h4>${rows}<div class="tot"><span>TOTAL</span><span>${d.total}</span></div>`
      + `<div class="goal"><span><i class="m gold"></i> ${d.goal.gold}</span><span><i class="m silver"></i> ${d.goal.silver}</span><span><i class="m bronze"></i> ${d.goal.bronze}</span><span>best ${d.best}</span></div>`;
    if (html !== this.sig.tab) { this.sig.tab = html; this.tab.innerHTML = html; }
  }
  _sb(b) {
    const n = Math.max(b.innings, b.line.you.length, b.line.rival.length), cur = b.inning - 1;
    let hd = '<td class="n"></td>', you = '<td class="n">YOU</td>', riv = '<td class="n">RIVAL</td>';
    for (let i = 0; i < n; i++) {
      const c = i === cur && b.state !== 'idle' && b.state !== 'over' ? 'cur' : '';
      hd += `<td>${i + 1}</td>`; you += `<td class="${c && b.half === 'top' ? 'cur' : ''}">${b.line.you[i] ?? (i < cur || (i === cur && b.state !== 'idle') ? 0 : '')}</td>`;
      riv += `<td class="${c && b.half === 'bottom' ? 'cur' : ''}">${b.line.rival[i] ?? (i < cur ? 0 : '')}</td>`;
    }
    hd += '<td>R</td>'; you += `<td class="R">${b.you}</td>`; riv += `<td class="R">${b.rival}</td>`;
    const dots = (n, k, c) => Array.from({ length: k }, (_, i) => `<i class="${i < n ? c : ''}"></i>`).join('');
    const pos = [[44, 22], [22, 0], [0, 22]]; // 1st (right), 2nd (top), 3rd (left)
    const bases = pos.map(([x, y], i) => `<i class="${b.bases[i] ? 'on' : ''} ${b.runner === i + 1 ? 'me' : ''}" style="left:${x}px;top:${y}px"></i>`).join('') + `<i class="${b.runner === 0 ? 'me' : ''}" style="left:22px;top:44px;border-radius:3px"></i>`;
    const inn = b.state === 'over' ? 'FINAL' : `${b.half === 'top' ? 'TOP' : 'BOT'} ${b.inning}`;
    const html = `<div class="box"><table><thead><tr>${hd}</tr></thead><tbody><tr class="you">${you}</tr><tr class="riv">${riv}</tr></tbody></table>`
      + `<div class="cnt"><div><b>B</b>${dots(b.balls, 3, 'b')}</div><div><b>S</b>${dots(b.strikes, 2, 's')}</div><div><b>O</b>${dots(b.outs, 2, 'o')}</div></div>`
      + `<div class="dia" style="height:64px">${bases}<div class="inn">${inn}</div></div></div>`
      + (b.hint ? `<div class="hint">${esc(b.hint)}</div>` : `<div class="hint">${esc(b.record)}</div>`);
    if (html !== this.sig.sb) { this.sig.sb = html; this.sb.innerHTML = html; }
  }
  dispose() { this.root?.remove(); this.root = null; }
}
