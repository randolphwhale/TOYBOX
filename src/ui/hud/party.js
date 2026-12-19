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
import * as THREE from 'three';

const CSS = `
.w6pp{position:absolute;inset:0;pointer-events:none;z-index:34;font-family:var(--font,system-ui,sans-serif);color:#fff}
.w6pp .top{position:absolute;left:50%;top:96px;transform:translateX(-50%);display:none;flex-direction:column;align-items:center;gap:6px}
.w6pp.on .top{display:flex}
.w6pp .lbl{display:flex;align-items:center;gap:8px;background:#1c2033e6;border-radius:999px;padding:4px 14px 4px 6px;box-shadow:0 4px 0 #0005;font-weight:900;font-size:14px;white-space:nowrap}
.w6pp .lbl .rn{background:var(--gc,#ff7ab8);color:#1a1a2a;border-radius:999px;padding:2px 10px;font-size:12px}
.w6pp .tm{font-weight:900;font-size:40px;line-height:1;text-shadow:0 4px 0 #0007;min-width:80px;text-align:center}
.w6pp .tm.hot{color:#ff5a5a;animation:w6pphot .5s ease-in-out infinite alternate}
.w6pp .chips{display:flex;gap:8px}
.w6pp .chip{display:flex;align-items:center;gap:8px;background:#1c2033e6;border-radius:14px;padding:5px 12px 5px 6px;box-shadow:0 4px 0 #0005,inset 0 -3px 0 var(--cc);border:2px solid var(--cc);transition:transform .15s}
.w6pp .chip.me{background:#2a2f4ae6}
.w6pp .chip .dot{width:28px;height:28px;border-radius:50%;background:var(--cc);display:grid;place-items:center;font-weight:900;color:#1a1a2a;font-size:13px}
.w6pp .chip .nm{font-weight:800;font-size:12px;color:#cfd6ff;line-height:1.1}
.w6pp .chip .sc{font-weight:900;font-size:22px;line-height:1}
.w6pp .chip .st{font-weight:900;font-size:12px;color:#ffd23f}
.w6pp .chip.bump{animation:w6ppbump .35s cubic-bezier(.2,1.8,.4,1)}
.w6pp .card{position:absolute;left:50%;top:44%;transform:translate(-50%,-50%) scale(.85);opacity:0;transition:opacity .3s,transform .35s cubic-bezier(.2,1.5,.4,1);background:#1c2033f2;border-radius:22px;padding:18px 26px 20px;text-align:center;max-width:min(560px,86vw);box-shadow:0 8px 0 #0006;border:4px solid var(--gc,#ff7ab8)}
.w6pp .card.on{opacity:1;transform:translate(-50%,-50%) scale(1)}
.w6pp .card .k{display:inline-block;background:var(--gc);color:#1a1a2a;font-weight:900;font-size:13px;border-radius:999px;padding:3px 12px;letter-spacing:.06em}
.w6pp .card b{display:block;font-weight:900;font-size:clamp(28px,4.4vw,50px);margin:6px 0 4px;text-shadow:0 4px 0 #0006,0 0 18px var(--gc)}
.w6pp .card p{margin:0;font-weight:700;font-size:clamp(14px,1.6vw,18px);color:#e3e8ff;line-height:1.35}
.w6pp .cd{position:absolute;left:50%;top:26%;transform:translate(-50%,-50%);font-weight:900;font-size:clamp(64px,10vw,140px);text-shadow:0 6px 0 #0007;opacity:0}
.w6pp .cd.pop{animation:w6pppop .9s ease-out}
.w6pp .ban{position:absolute;left:50%;top:30%;transform:translate(-50%,-50%);text-align:center;opacity:0}
.w6pp .ban.on{animation:w6ppban 1.4s ease-out forwards}
.w6pp .ban b{display:block;font-weight:900;font-size:clamp(26px,4vw,52px);text-shadow:0 4px 0 #0007,0 0 18px var(--bc,#ff7ab8);white-space:nowrap}
.w6pp .ban i{font-style:normal;font-weight:800;font-size:16px;color:#fffd;text-shadow:0 2px 0 #0008}
.w6pp .res{position:absolute;left:50%;top:48%;transform:translate(-50%,-50%) scale(.9);opacity:0;transition:opacity .3s,transform .35s cubic-bezier(.2,1.5,.4,1);background:#1c2033f2;border-radius:22px;padding:16px 22px;min-width:min(420px,88vw);box-shadow:0 8px 0 #0006;border:4px solid var(--gc,#ffd23f)}
.w6pp .res.on{opacity:1;transform:translate(-50%,-50%) scale(1)}
.w6pp .res h3{margin:0 0 10px;text-align:center;font-weight:900;font-size:26px;text-shadow:0 3px 0 #0006}
.w6pp .row{display:grid;grid-template-columns:34px 1fr 60px 64px 60px;align-items:center;gap:8px;padding:6px 8px;border-radius:12px;margin-top:6px;background:#ffffff10;font-weight:800;opacity:0;animation:w6pprow .35s ease-out forwards}
.w6pp .row .pl{width:30px;height:30px;border-radius:50%;display:grid;place-items:center;font-weight:900;color:#1a1a2a}
.w6pp .row .n{font-size:16px}.w6pp .row .s{font-size:20px;text-align:right}.w6pp .row .g{color:#ffd23f;font-weight:900;text-align:center}.w6pp .row .c{text-align:right;color:#cfd6ff}
.w6pp .res .ft{margin-top:10px;text-align:center;font-size:13px;color:#cfd6ffb0;font-weight:700}
.w6pp .pr{position:absolute;left:50%;bottom:16vh;transform:translateX(-50%);background:#1c2033e6;border:3px solid #ff7ab8;border-radius:999px;padding:8px 18px;font-weight:900;font-size:16px;box-shadow:0 4px 0 #0006;display:none;animation:w6ppbob 1.2s ease-in-out infinite alternate}
.w6pp .pr.on{display:block}
.w6pp .pp{position:absolute;left:0;top:0;font-weight:900;font-size:18px;white-space:nowrap;text-shadow:0 2px 0 #000a,0 0 6px #0008;will-change:transform,opacity;display:none}
.w6pp .pp.big{font-size:24px}
@keyframes w6pphot{from{transform:scale(1)}to{transform:scale(1.12)}}
@keyframes w6ppbump{0%{transform:scale(1)}40%{transform:scale(1.18)}100%{transform:scale(1)}}
@keyframes w6pppop{0%{opacity:0;transform:translate(-50%,-50%) scale(2.2)}25%{opacity:1;transform:translate(-50%,-50%) scale(1)}80%{opacity:1}100%{opacity:0;transform:translate(-50%,-50%) scale(.8)}}
@keyframes w6ppban{0%{opacity:0;transform:translate(-50%,-50%) scale(.4)}15%{opacity:1;transform:translate(-50%,-50%) scale(1.08)}25%{transform:translate(-50%,-50%) scale(1)}80%{opacity:1}100%{opacity:0;transform:translate(-50%,-60%) scale(1)}}
@keyframes w6pprow{from{opacity:0;transform:translateX(-14px)}to{opacity:1;transform:none}}
@keyframes w6ppbob{from{transform:translateX(-50%) translateY(0)}to{transform:translateX(-50%) translateY(-5px)}}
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
  if (!doc.getElementById('w6pp-style')) { const s = el('', 'style'); s.id = 'w6pp-style'; s.textContent = CSS; doc.head?.appendChild(s); }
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
  root.append(popLayer, top, card, res, ban, cd, pr);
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
      card.style.setProperty('--gc', css(o.color, '#ff7ab8')); ck.textContent = `ROUND ${o.round} OF ${o.total}`; cb.textContent = o.title; cp.textContent = o.rule || '';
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
        const pl = el('pl', 'div', PLACE[r.place] || ''); pl.style.background = css(r.color); pl.style.fontSize = '11px';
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
    prompt(text) { if (!text) { if (pr.classList.contains('on')) pr.classList.remove('on'); return; } mount(); if (pr.textContent !== text) pr.textContent = text; pr.classList.add('on'); },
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
