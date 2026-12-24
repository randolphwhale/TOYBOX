// W6-01 Party Pack HUD. Self-mounting overlay under #ui (falls back to document.body); one instance per PartyCup, removed by
// dispose() (the cup disposes it with its host entity on world restart / exit). Safe in node: every method is a no-op.
//   const hud = partyHud(ctx);
//   hud.show(on)                               top bar + score chips visible
//   hud.top({round, total, label, color, time}) | top(null)
//   hud.time(secondsLeft)                      big round timer (red + pulsing under 10 s)
//   hud.scores(rows[{name, color, score, cup}], bumpIdx)   three chips: round score + cup stars
//   hud.card({round, total, title, rule, color}) | card(null)   round intro card
//   hud.countdown(n | 'GO!' | null)            big centre pop
//   hud.results({title, color, rows[{name, color, score, gain, cup, place}], last}) | results(null)
//   hud.banner(text, sub, color, sec)          short mid-screen callout
//   hud.prompt(text | null)                    bottom prompt (start / rematch)
//   hud.popup(worldPos, text, color, big)      floating text at a world point (pooled, projected in frame())
//   hud.frame(camera, dt)                      per render frame
//   hud.dispose()
import { mirror, units } from '../handheld/mirror.js';
import * as THREE from 'three';

const CSS = `
/* laid out in units (12u), drawn by handheld/mirror.js: --hh names what stands behind an element */
.w6pp{position:absolute;inset:0;pointer-events:none;z-index:34;color:#fff} .w6pp *{box-sizing:border-box}
.w6pp .top{position:absolute;left:50%;top:7u;transform:translateX(-50%);display:none;align-items:center;gap:14u} .w6pp.on .top{display:flex} .w6pp .lbl{display:none} .w6pp .tm{font-weight:800;font-size:36u;min-width:44u;text-align:center;order:1;--hh-text:bare} .w6pp .tm.hot{color:#ffb3a8} .w6pp .chips{display:flex;gap:12u;order:2}
.w6pp .chip{display:flex;align-items:center;gap:5u} .w6pp .chip .dot{width:28u;height:28u;display:grid;place-items:center;font-weight:800;font-size:16u !important;--hh:badge var(--cc);--hh-text:rim var(--cc)} .w6pp .chip.me .dot{font-size:12u !important} .w6pp .chip .nm,.w6pp .chip .st{display:none} .w6pp .chip .sc{font-weight:800;font-size:25u;--hh-text:bare} .w6pp .chip.bump{animation:w6ppbump .35s ease-out}
.w6pp .card{--u:var(--u0);position:absolute;left:50%;top:44%;transform:translate(-50%,-50%);opacity:0;transition:opacity .3s;color:#5b3a2b;padding:18u 30u 20u;text-align:center;max-width:min(420u,94vw);--hh:sheet var(--gc) stars 0} .w6pp .card.on{opacity:1} .w6pp .card .k{font-size:15u;color:#8f6d5b} .w6pp .card b{display:block;font-weight:800;font-size:30u;margin:5u 0} .w6pp .card p{margin:0;font-size:17u;line-height:1.15}
.w6pp .cd{position:absolute;left:50%;top:30%;transform:translate(-50%,-50%);font-weight:800;font-size:72u;opacity:0;--hh-text:bare} .w6pp .cd.pop{animation:w6pppop .9s ease-out}
.w6pp .ban{position:absolute;left:50%;top:30%;transform:translate(-50%,-50%);display:flex;flex-direction:column;align-items:center;gap:6u;opacity:0} .w6pp .ban.on{animation:w6ppban 1.4s ease-out forwards} .w6pp .ban b{font-weight:800;font-size:34u;white-space:nowrap;--hh-text:bare} .w6pp .ban i{font-style:normal;font-size:17u;color:#5b3a2b;padding:5u 14u 9u;--hh:strip var(--bc)} .w6pp .ban i:empty{display:none}
.w6pp .res{--u:var(--u0);position:absolute;left:50%;top:48%;transform:translate(-50%,-50%);opacity:0;transition:opacity .3s;color:#5b3a2b;padding:16u 26u 16u;width:min(380u,94vw);--hh:sheet var(--gc) stars 0} .w6pp .res.on{opacity:1} .w6pp .res h3{margin:0 0 6u;text-align:center;font-weight:800;font-size:23u}
.w6pp .row{display:grid;grid-template-columns:34u 1fr 44u 50u 50u;align-items:center;gap:8u;padding:5u 4u 7u;font-size:17u;opacity:0;--hh:line;animation:w6pprow .35s ease-out forwards} .w6pp .row .pl{width:32u;height:32u;display:grid;place-items:center;font-weight:800;color:#fff;font-size:13u !important;background:none !important;--hh:badge var(--cc);--hh-text:rim var(--cc)} .w6pp .row .s{font-size:20u;font-weight:800;text-align:right} .w6pp .row .g{text-align:center;color:#c47600} .w6pp .row .c{text-align:right} .w6pp .res .ft{margin-top:9u;text-align:center;font-size:15u;color:#8f6d5b}
.w6pp .pr{position:absolute;left:50%;bottom:34u;transform:translateX(-50%);color:#5b3a2b;padding:6u 16u 10u;font-size:18u;white-space:nowrap;display:none;--hh:strip pink} .w6pp .pr.on{display:block}
.w6pp .pp{position:absolute;left:0;top:0;font-weight:800;font-size:18u;white-space:nowrap;display:none;--hh-text:bare} .w6pp .pp.big{font-size:23u}
@keyframes w6ppbump{0%,100%{transform:none}40%{transform:translateY(-6u)}} @keyframes w6pppop{0%{opacity:0;transform:translate(-50%,-62%)}25%{opacity:1;transform:translate(-50%,-50%)}80%{opacity:1}100%{opacity:0;transform:translate(-50%,-50%)}} @keyframes w6ppban{0%{opacity:0;transform:translate(-50%,-80%)}15%,80%{opacity:1;transform:translate(-50%,-50%)}100%{opacity:0;transform:translate(-50%,-50%)}} @keyframes w6pprow{from{opacity:0;transform:translateX(-14u)}to{opacity:1;transform:none}}
`;
const noop = () => {};
const NOOP = { show: noop, top: noop, time: noop, scores: noop, card: noop, countdown: noop, results: noop, banner: noop, prompt: noop, popup: noop, frame: noop, dispose: noop };
const css = (c, d = '#ffffff') => (typeof c === 'string' ? c : Number.isFinite(+c) ? '#' + (+c >>> 0).toString(16).padStart(6, '0').slice(-6) : d);
const PLACE = ['1st', '2nd', '3rd'];
const POOL = 28;
const _v = new THREE.Vector3();

function build() {
  const doc = globalThis.document; if (!doc?.createElement) return null;
  const el = (cls, tag = 'div', txt) => { const e = doc.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  if (!doc.getElementById('w6pp-style')) { const s = el('', 'style'); s.id = 'w6pp-style'; s.textContent = units(CSS); doc.head?.appendChild(s); }
  const root = el('w6pp');
  // top bar
  const top = el('top'), lbl = el('lbl'), rn = el('rn', 'span'), gl = el('', 'span'), tm = el('tm'), chips = el('chips');
  lbl.append(rn, gl); top.append(lbl, tm, chips);
  const chip = [0, 1, 2].map((i) => { const c = el('chip' + (i === 0 ? ' me' : '')), dot = el('dot'), info = el('', 'div'), nm = el('nm'), st = el('st'), sc = el('sc'); info.append(nm, st); c.append(dot, info, sc); chips.append(c); return { c, dot, nm, st, sc, last: -1 }; });
  // card / countdown / banner / results / prompt
  const card = el('card'), ck = el('k', 'span'), cb = el('', 'b'), cp = el('', 'p'); card.append(ck, cb, cp);
  const cd = el('cd'), ban = el('ban'), bb = el('', 'b'), bi = el('', 'i'); ban.append(bb, bi);
  const res = el('res'), pr = el('pr');
  const pops = []; const popLayer = el('', 'div');
  for (let i = 0; i < POOL; i++) { const d = el('pp'); popLayer.append(d); pops.push({ d, t: 0, life: 0, pos: new THREE.Vector3(), on: false }); }
  root.append(popLayer, top, card, res, ban, cd, pr); mirror(root, { hud: true });
  const host = () => doc.getElementById('ui') || doc.body;
  const mount = () => { const h = host(); if (h && root.parentNode !== h) h.appendChild(root); };
  let lastTime = -1, popI = 0, banT = 0, w = 0, h = 0;
  const api = {
    show(on) { mount(); root.classList.toggle('on', !!on); },
    top(o) {
      mount(); if (!o) { root.classList.remove('on'); return; }
      root.classList.add('on'); top.style.setProperty('--gc', css(o.color, '#ff7ab8'));
      rn.textContent = `ROUND ${o.round}/${o.total}`; gl.textContent = o.label || ''; lastTime = -1; api.time(o.time ?? 0);
    },
    time(t) { const s = Math.ceil(Math.max(0, t)); if (s === lastTime) return; lastTime = s; tm.textContent = String(s); tm.classList.toggle('hot', s <= 10); },
    scores(rows, bump = -1) {
      mount();
      rows.forEach((r, i) => {
        const c = chip[i]; if (!c) return; c.c.style.setProperty('--cc', css(r.color));
        c.dot.textContent = i === 0 ? 'YOU' : String(r.name || '?')[0]; c.dot.style.fontSize = i === 0 ? '10px' : '';
        c.nm.textContent = r.name; c.st.textContent = '★ ' + (r.cup | 0);
        if (c.last !== r.score) { c.sc.textContent = String(r.score | 0); if (i === bump) { c.c.classList.remove('bump'); void c.c.offsetWidth; c.c.classList.add('bump'); } c.last = r.score; }
      });
    },
    card(o) {
      mount(); if (!o) { card.classList.remove('on'); return; }
      card.style.setProperty('--gc', css(o.color, '#ff7ab8')); ck.textContent = `Round ${o.round} of ${o.total}`; cb.textContent = o.title; cp.textContent = o.rule || '';
      card.classList.add('on');
    },
    countdown(n) { mount(); if (n == null) return; cd.textContent = String(n); cd.style.color = n === 'GO!' ? '#52d06a' : '#fff'; cd.classList.remove('pop'); void cd.offsetWidth; cd.classList.add('pop'); },
    results(o) {
      mount(); if (!o) { res.classList.remove('on'); return; }
      res.style.setProperty('--gc', css(o.color, '#ffd23f')); res.replaceChildren();
      res.append(el('', 'h3', o.title));
      const order = o.rows.map((r, i) => i).sort((a, b) => o.rows[a].place - o.rows[b].place || o.rows[b].score - o.rows[a].score);
      order.forEach((i, k) => {
        const r = o.rows[i], row = el('row'); row.style.animationDelay = (0.15 + k * 0.18) + 's';
        const pl = el('pl', 'div', PLACE[r.place] || ''); pl.style.setProperty('--cc', css(r.color));
        row.append(pl, el('n', 'div', r.name), el('s', 'div', String(r.score)), el('g', 'div', '+' + r.gain + ' ★'), el('c', 'div', '★ ' + r.cup));
        res.append(row);
      });
      res.append(el('ft', 'div', o.last ? 'Final round done: to the podium!' : 'Next round coming up...'));
      res.classList.add('on');
    },
    banner(text, sub = '', color = '#ff7ab8', sec = 1.4) {
      mount(); clearTimeout(banT); bb.textContent = String(text || ''); bi.textContent = String(sub || ''); ban.style.setProperty('--bc', css(color, '#ff7ab8'));
      ban.style.animationDuration = Math.max(0.6, sec) + 's'; ban.classList.remove('on'); void ban.offsetWidth; ban.classList.add('on');
      banT = setTimeout(() => ban.classList.remove('on'), Math.max(0.6, sec) * 1000 + 50);
    },
    prompt(text) { if (!text) { if (pr.classList.contains('on')) pr.classList.remove('on'); return; } mount(); if (pr._t !== text) { pr._t = text; pr.innerHTML = text; } pr.classList.add('on'); },
    popup(pos, text, color = '#fff', big = false) {
      if (!pos) return; mount(); const p = pops[popI++ % POOL];
      p.pos.set(pos.x, pos.y + 2.1, pos.z); p.t = 0; p.life = big ? 1.3 : 1.0; p.on = true;
      p.d.textContent = String(text); p.d.style.color = css(color); p.d.className = 'pp' + (big ? ' big' : ''); p.d.style.display = 'block'; p.d.style.opacity = '0';
    },
    frame(cam, dt) {
      if (!cam || !root.parentNode) return;
      w = globalThis.innerWidth || 1280; h = globalThis.innerHeight || 720;
      for (const p of pops) {
        if (!p.on) continue; p.t += dt || 0.016;
        if (p.t >= p.life) { p.on = false; p.d.style.display = 'none'; continue; }
        _v.copy(p.pos); _v.y += p.t * 1.2; _v.project(cam);
        if (_v.z > 1 || _v.z < -1) { p.d.style.opacity = '0'; continue; }
        const k = p.t / p.life, x = (_v.x * 0.5 + 0.5) * w, y = (-_v.y * 0.5 + 0.5) * h, s = k < 0.15 ? 0.6 + (k / 0.15) * 0.6 : 1.2 - Math.min(0.2, (k - 0.15));
        p.d.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-50%) scale(${s.toFixed(2)})`;
        p.d.style.opacity = String(k > 0.7 ? (1 - k) / 0.3 : 1);
      }
    },
    dispose() { clearTimeout(banT); root.remove(); },
  };
  return api;
}
export function partyHud() {
  try { return build() || NOOP; } catch (e) { console.error('[party hud]', e); return NOOP; }
}
