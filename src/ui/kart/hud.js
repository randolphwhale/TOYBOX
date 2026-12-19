// W3-03 Kart race HUD (kart.md 9). Mounted under #ui by the kart race service (src/kits/kart/race/race.js), one per World.
//   tl: position (big, pops on change) + item slot with roulette + coins; then the live standings strip.
//   tc: lap / race time / best lap (race), clock + balloons (battle), ghost gap + sector splits (time trial).
//   tr: minimap from the baked track with racer dots and the incoming Tax Collector.
//   centre: countdown / lap / final lap / place flashes, wrong-way arrow, grid prompt; screen overlays for slipstream, fog, Starburst.
//   Results cards (race, Grand Prix standings, time trial with record + ghost code, battle) are keyboard + mouse modals (domNav).
// Every key hint uses the glyph helpers (Bindings), never hard-coded keys. Widgets register their regions with HudLayout.
import { domNav, hintHTML, actionKbd } from '../hud/menunav.js';
import { HudLayout } from '../hud/layout.js';

const ord = (n) => n + (n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th');
const fmt = (t) => { if (!Number.isFinite(t)) return '--:--.--'; t = Math.max(0, t); const m = Math.floor(t / 60), s = t - m * 60; return `${m}:${s.toFixed(2).padStart(5, '0')}`; };
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };

const CSS = `
.kh { position: absolute; inset: 0; pointer-events: none; color: #fff; font-family: var(--font, system-ui); z-index: 5; }
.kh .pn { background: rgba(26, 30, 56, 0.55); backdrop-filter: blur(4px); border-radius: 18px; box-shadow: 0 3px 0 rgba(0,0,0,.14); }
.kh-tl { position: absolute; left: var(--hz-edge, 18px); top: var(--hz-khtl, 16px); display: flex; gap: 10px; align-items: flex-start; }
.kh-pos { min-width: 92px; padding: 4px 14px 6px; text-align: center; }
.kh-pos small { display: block; font: 800 11px var(--font); opacity: .8; letter-spacing: .6px; text-transform: uppercase; }
.kh-pos b { font: 900 46px/1 var(--font); color: #ffd23f; text-shadow: 0 3px 0 rgba(0,0,0,.28); font-variant-numeric: tabular-nums; }
.kh-pos b i { font-style: normal; font-size: 22px; }
.kh-pos b em { font-style: normal; font-size: 17px; color: #fff; opacity: .7; margin-left: 2px; }
.kh-pos.p1 b { color: #ffe14d; } .kh-pos.plast b { color: #ff8a8a; }
.kh-pos.pop b { animation: khpop .45s cubic-bezier(.3,1.7,.5,1); display: inline-block; }
@keyframes khpop { from { transform: scale(1.7); } to { transform: none; } }
.kh-slotw { display: flex; flex-direction: column; align-items: center; gap: 6px; }
.kh-slot { width: 78px; height: 78px; border-radius: 20px; display: grid; place-items: center; font: 900 40px var(--font); border: 4px solid rgba(255,255,255,.92); background: rgba(26,30,56,.55); box-shadow: inset 0 -6px 0 rgba(0,0,0,.22), 0 4px 0 rgba(0,0,0,.18); position: relative; text-shadow: 0 3px 0 rgba(0,0,0,.25); }
.kh-slot.empty { opacity: .55; border-style: dashed; font-size: 22px; }
.kh-slot.roll { animation: khroll .14s linear infinite; }
@keyframes khroll { 0% { transform: translateY(-3px); } 50% { transform: translateY(3px); } 100% { transform: translateY(-3px); } }
.kh-slot.got { animation: khgot .4s cubic-bezier(.3,1.7,.5,1); }
@keyframes khgot { from { transform: scale(.3) rotate(-25deg); } to { transform: none; } }
.kh-slot .n { position: absolute; right: -8px; bottom: -8px; background: #fff; color: #2a3252; border-radius: 10px; font: 900 13px/22px var(--font); min-width: 24px; text-align: center; text-shadow: none; }
.kh-slot .k { position: absolute; left: -8px; top: -10px; font-size: 12px; text-shadow: none; }
.kh-slot .tm { position: absolute; left: 4px; right: 4px; bottom: 4px; height: 5px; border-radius: 3px; background: rgba(255,255,255,.3); overflow: hidden; }
.kh-slot .tm i { display: block; height: 100%; background: #ffd23f; }
.kh-name { font: 800 11px var(--font); opacity: .9; max-width: 110px; text-align: center; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.kh-coins { padding: 3px 10px; font: 900 15px var(--font); display: flex; align-items: center; gap: 5px; }
.kh-coins i { width: 16px; height: 16px; border-radius: 50%; background: radial-gradient(circle at 35% 35%, #fff2a0, #ffc61a 60%, #c48a00); box-shadow: 0 0 0 2px rgba(0,0,0,.15); }
.kh-coins.max b { color: #ffd23f; }
.kh-balloons { display: flex; gap: 3px; padding: 4px 8px; }
.kh-balloons span { width: 16px; height: 20px; border-radius: 50% 50% 50% 50% / 45% 45% 55% 55%; box-shadow: inset -3px -3px 0 rgba(0,0,0,.15); }
.kh-balloons span.gone { opacity: .2; }
.kh-list { position: absolute; left: var(--hz-edge, 18px); top: var(--hz-khlist, 200px); display: flex; flex-direction: column; gap: 3px; }
.kh-row { display: flex; align-items: center; gap: 7px; padding: 3px 10px 3px 4px; border-radius: 11px; background: rgba(26,30,56,.45); font: 800 12px var(--font); min-width: 140px; transition: transform .25s; }
.kh-row .pl { width: 22px; height: 22px; border-radius: 7px; display: grid; place-items: center; background: rgba(255,255,255,.92); color: #2a3252; font: 900 12px var(--font); }
.kh-row .dot { width: 11px; height: 11px; border-radius: 50%; box-shadow: 0 0 0 2px rgba(255,255,255,.7); }
.kh-row .nm { flex: 1; white-space: nowrap; }
.kh-row .ex { opacity: .75; font-size: 11px; }
.kh-row.me { background: rgba(255,198,26,.88); color: #2a3252; transform: scale(1.05); }
.kh-row.out { opacity: .45; }
.kh-row .rv { color: #ff6ab8; margin-left: 3px; }
.kh-top { position: absolute; left: 50%; transform: translateX(-50%); top: var(--hz-khtop, 12px); display: flex; gap: 2px; padding: 4px 8px; }
.kh-top > div { display: flex; flex-direction: column; align-items: center; padding: 0 12px; min-width: 74px; }
.kh-top small { font: 800 11px var(--font); opacity: .8; letter-spacing: .6px; text-transform: uppercase; }
.kh-top b { font: 900 21px/1.08 var(--font); text-shadow: 0 2px 0 rgba(0,0,0,.25); font-variant-numeric: tabular-nums; }
.kh-top .fin b { color: #ff7a7a; }
.kh-top .gap.ahead b { color: #6cf08a; } .kh-top .gap.behind b { color: #ff8a8a; }
.kh-map { position: absolute; right: var(--hz-edge, 18px); top: var(--hz-khmap, 16px); width: 176px; height: 176px; padding: 6px; }
.kh-map canvas { width: 176px; height: 176px; display: block; }
.kh-flash { position: absolute; left: 50%; top: 36%; transform: translate(-50%, -50%); font: 900 64px var(--font); text-shadow: 0 4px 0 rgba(0,0,0,.25), 0 0 30px rgba(0,0,0,.2); white-space: nowrap; transition: opacity .15s; }
.kh-flash.count { font-size: 150px; color: #ffd23f; } .kh-flash.go { font-size: 96px; color: #6cf08a; }
.kh-flash.final { color: #ff7a7a; font-size: 80px; } .kh-flash.win { color: #ffd23f; font-size: 88px; } .kh-flash.lose { color: #c9d1f0; }
.kh-flash.warn { color: #ff6ab8; font-size: 46px; } .kh-flash.lap { font-size: 58px; } .kh-flash.info { font-size: 36px; }
.kh-flash.pop { animation: khfl .45s cubic-bezier(.3,1.6,.5,1); }
@keyframes khfl { from { transform: translate(-50%,-50%) scale(.3); opacity: 0; } to { transform: translate(-50%,-50%) scale(1); opacity: 1; } }
.kh-split { position: absolute; left: 50%; top: calc(var(--hz-khtop, 12px) + 64px); transform: translateX(-50%); padding: 4px 14px; font: 900 20px var(--font); }
.kh-split.ahead { color: #6cf08a; } .kh-split.behind { color: #ff8a8a; }
.kh-wrong { position: absolute; left: 50%; top: 52%; transform: translate(-50%,-50%); text-align: center; font: 900 30px var(--font); color: #ff5a5a; text-shadow: 0 3px 0 rgba(0,0,0,.3); animation: khblink .6s steps(2) infinite; }
.kh-wrong span { display: block; font-size: 80px; line-height: 1; }
@keyframes khblink { 50% { opacity: .35; } }
.kh-hint { position: absolute; left: 50%; bottom: calc(var(--hz-bc-end, 16px) + 90px); transform: translateX(-50%); padding: 10px 18px; font: 900 18px var(--font); text-align: center; }
.kh-hint small { display: block; font: 700 13px var(--font); opacity: .85; margin-top: 3px; }
.kh-ov { position: absolute; inset: 0; transition: opacity .3s; opacity: 0; }
.kh-ov.slip { background: radial-gradient(ellipse at center, transparent 55%, rgba(190,230,255,.28) 100%); }
.kh-ov.fog { background: radial-gradient(ellipse at center, transparent 30%, rgba(200,206,220,.85) 80%); }
.kh-ov.star { box-shadow: inset 0 0 60px 12px rgba(255,210,63,.55); animation: khstar .5s linear infinite; }
@keyframes khstar { 0% { filter: hue-rotate(0); } 100% { filter: hue-rotate(360deg); } }
.kh-ov.boost { background: radial-gradient(ellipse at center, transparent 60%, rgba(255,170,60,.22) 100%); }
.kh-threat { position: absolute; left: 50%; bottom: calc(var(--hz-bc-end, 16px) + 40px); transform: translateX(-50%); padding: 6px 14px; font: 900 15px var(--font); color: #ff8ad8; }
.kh-res { position: absolute; inset: 0; display: grid; place-items: center; background: rgba(18, 22, 44, .38); pointer-events: auto; animation: khfade .35s; }
@keyframes khfade { from { opacity: 0; } }
.kh-card { background: #fff; color: #2a3252; border-radius: 26px; padding: 22px 26px 16px; min-width: 430px; max-width: 92vw; max-height: 88vh; overflow: auto; box-shadow: 0 8px 0 rgba(0,0,0,.15), 0 20px 60px rgba(0,0,0,.3); }
.kh-card h2 { margin: 0 0 2px; font: 900 30px var(--font); text-align: center; }
.kh-card h2.win { color: #f0a800; } .kh-card h2.lose { color: #5b6488; }
.kh-card .sub { text-align: center; font: 700 14px var(--font); color: #5b6488; margin-bottom: 12px; }
.kh-podium{display:flex;justify-content:center;align-items:flex-end;gap:4px;margin:5px auto}
.kh-podium div{width:29%;border-radius:10px 10px 3px 3px;font:800 13px var(--font);text-align:center;padding:5px;color:#1c2641}
.kh-card .trophy { text-align: center; font: 900 54px/1 var(--font); margin: 4px 0 6px; }
.kh-card .trophy.gold { color: #f0b400; } .kh-card .trophy.silver { color: #9aa6c2; } .kh-card .trophy.bronze { color: #c27a3a; }
.kh-rr { display: grid; grid-template-columns: 40px 16px 1fr 86px 70px; gap: 8px; align-items: center; padding: 5px 8px; border-radius: 11px; font: 800 14px var(--font); }
.kh-rr:nth-child(odd) { background: #f3f6fd; }
.kh-rr.me { background: #fff1c2; }
.kh-rr .p { font: 900 16px var(--font); }
.kh-rr .t { text-align: right; font-variant-numeric: tabular-nums; }
.kh-rr .b { text-align: right; font-size: 12px; color: #8f97b8; }
.kh-rr .pts { text-align: right; font: 900 15px var(--font); color: #2a3252; }
.kh-rr .pts em { font-style: normal; font-size: 11px; color: #34a853; margin-left: 3px; }
.kh-rr .dot { width: 14px; height: 14px; border-radius: 50%; }
.kh-stars { color: #f0b400; letter-spacing: 1px; }
.kh-code { width: 100%; height: 54px; font: 600 11px ui-monospace, monospace; border-radius: 10px; border: 2px solid #e1e6f5; padding: 6px; resize: none; color: #5b6488; margin-top: 8px; }
.kh-btns { display: flex; gap: 10px; justify-content: center; margin-top: 14px; flex-wrap: wrap; }
.kh-btns button { pointer-events: auto; border: 0; border-radius: 14px; padding: 10px 18px; font: 900 15px var(--font); cursor: pointer; box-shadow: 0 4px 0 rgba(0,0,0,.15); }
.kh-btns .again { background: #34c768; color: #fff; } .kh-btns .cont { background: #ffc61a; color: #2a3252; } .kh-btns .close { background: #e9eefa; color: #2a3252; }
.kh-kh { margin-top: 10px; font: 700 12px var(--font); opacity: .75; text-align: center; }
`;
let cssDone = false, regDone = false;
function registerLayout() {
  if (regDone) return; regDone = true;
  try {
    HudLayout.register('tl', 'khtl', '#ui .kh .kh-tl');
    HudLayout.register('tl', 'khlist', '#ui .kh .kh-list', { test: (e) => e.childElementCount > 0 });
    HudLayout.register('tc', 'khtop', '#ui .kh .kh-top', { test: (e) => e.style.display !== 'none' });
    HudLayout.register('tr', 'khmap', '#ui .kh .kh-map', { before: 'pu', test: (e) => e.style.display !== 'none' });
  } catch (e) {}
}

export class KartHud {
  constructor(race) {
    this.race = race; this.ok = typeof document !== 'undefined' && !!document.getElementById?.('ui');
    if (!this.ok) return;
    if (!cssDone) { cssDone = true; const s = el('style'); s.id = 'kh-css'; s.textContent = CSS; document.head.append(s); }
    registerLayout();
    const root = this.root = el('div', 'kh'); document.getElementById('ui').append(root);
    this.ovSlip = el('div', 'kh-ov slip'); this.ovBoost = el('div', 'kh-ov boost'); this.ovFog = el('div', 'kh-ov fog'); this.ovStar = el('div', 'kh-ov star');
    root.append(this.ovSlip, this.ovBoost, this.ovFog, this.ovStar);
    this.tl = el('div', 'kh-tl');
    this.pos = el('div', 'kh-pos pn'); this.pos.innerHTML = '<small>Pos</small><b></b>'; this.posB = this.pos.querySelector('b');
    const sw = el('div', 'kh-slotw'); this.slot = el('div', 'kh-slot empty'); this.slotName = el('div', 'kh-name'); this.coins = el('div', 'kh-coins pn'); this.coins.innerHTML = '<i></i><b>0</b>'; this.balloons = el('div', 'kh-balloons pn');
    sw.append(this.slot, this.slotName, this.coins, this.balloons); this.tl.append(this.pos, sw);
    this.list = el('div', 'kh-list');
    this.top = el('div', 'kh-top pn');
    this.map = el('div', 'kh-map pn'); this.cv = el('canvas'); this.cv.width = 352; this.cv.height = 352; this.map.append(this.cv); this.g = this.cv.getContext('2d');
    this.flash = el('div', 'kh-flash'); this.split = el('div', 'kh-split pn'); this.wrong = el('div', 'kh-wrong'); this.wrong.innerHTML = '<span>⟲</span>WRONG WAY'; this.hint = el('div', 'kh-hint pn'); this.threat = el('div', 'kh-threat pn');
    root.append(this.tl, this.list, this.top, this.map, this.flash, this.split, this.wrong, this.hint, this.threat);
    this.rows = []; this.L = {}; this.acc = 1; this.mapAcc = 1; this.bg = null; this.bgKey = '';
  }
  hide() { if (this.root) this.root.style.display = 'none'; }
  update(dt) {
    if (!this.ok) return; const R = this.race; this.root.style.display = '';
    this.acc += dt; this.mapAcc += dt;
    const pr = R.playerRec, L = this.L; const st = R.state; const racing = !!R.ctrl;
    // overlays every frame (cheap opacity writes)
    const h = pr.handle; const boosting = h && (h.kind === 'sim' ? h.ent.sim.boostT > 0 : h.boostT > 0);
    this.ovSlip.style.opacity = pr.slipT > 0.3 ? String(Math.min(1, pr.slipT / 1.2)) : '0';
    this.ovFog.style.opacity = pr.fx.fog > 0 ? String(Math.min(1, pr.fx.fog) * 0.85) : '0';
    this.ovStar.style.opacity = pr.fx.star > 0 ? '1' : '0';
    this.ovBoost.style.opacity = boosting ? '1' : '0';
    if (this.acc < 1 / 30) return; this.acc = 0;
    // ---- position / item / coins
    const n = R.order.length || 1, place = pr.place || 1;
    const showPos = racing && n > 1 && st !== 'grid';
    const pk = showPos ? `${place}/${n}` : '';
    if (L.pk !== pk) { const up = L.pk && L.place && place < L.place; L.pk = pk; L.place = place; this.pos.style.display = showPos ? '' : 'none'; this.posB.innerHTML = showPos ? `${place}<i>${ord(place).slice(-2)}</i><em>/${n}</em>` : ''; this.pos.className = 'kh-pos pn' + (place === 1 ? ' p1' : place === n ? ' plast' : ''); if (up || L.pk) { void this.pos.offsetWidth; this.pos.classList.add('pop'); } }
    this._slot(pr, R);
    const ck = String(pr.coins || 0) + (R.mode === 'coins' ? 'c' : '');
    if (L.ck !== ck) { L.ck = ck; this.coins.querySelector('b').textContent = R.mode === 'coins' ? String(pr.coins || 0) : `${pr.coins || 0}/10`; this.coins.classList.toggle('max', (pr.coins || 0) >= 10 && R.mode !== 'coins'); }
    this.coins.style.display = racing || pr.coins > 0 ? '' : 'none';
    const bk = R.mode === 'balloon' ? `${pr.balloons}/${R.opts.balloons}` : '';
    if (L.bk !== bk) { L.bk = bk; this.balloons.style.display = bk ? '' : 'none'; this.balloons.innerHTML = bk ? Array.from({ length: R.opts.balloons }, (_, i) => `<span class="${i < pr.balloons ? '' : 'gone'}" style="background:${i < pr.balloons ? '#ff5a8a' : '#888'}"></span>`).join('') : ''; }
    // ---- standings strip
    this._list(R, racing && st !== 'grid' && n > 1);
    // ---- top panel
    this._top(R, racing);
    // ---- minimap
    if (this.mapAcc > 1 / 15) { this.mapAcc = 0; this._map(R, racing); }
    // ---- flash
    const f = R.flash; const fk = f ? f.text + '|' + f.kind : '';
    if (L.fk !== fk) { L.fk = fk; this.flash.textContent = f ? f.text : ''; this.flash.className = 'kh-flash ' + (f ? f.kind : ''); if (f) { void this.flash.offsetWidth; this.flash.classList.add('pop'); } }
    this.flash.style.opacity = f ? String(Math.min(1, f.t * 3)) : '0';
    // ---- split ticker (time trial)
    if (R.splitT > 0) { R.splitT -= 1 / 30; const d = R.split; this.split.style.display = ''; this.split.textContent = (d <= 0 ? '−' : '+') + Math.abs(d).toFixed(2); this.split.className = 'kh-split pn ' + (d <= 0 ? 'ahead' : 'behind'); } else this.split.style.display = 'none';
    // ---- wrong way
    this.wrong.style.display = racing && st === 'racing' && pr.wrongT > 1 && !pr.finished ? '' : 'none';
    // ---- grid prompt / hold-to-exit / tow hint
    let hint = '';
    if (racing && st === 'grid') {
      const P = R.ctx.player, near = P?.pos && P.pos.distanceTo(R.ctrl.pos) < 24;
      const what = R.mode === 'timetrial' ? 'Time trial' : R.isBattle ? (R.crown ? 'Crown Tag' : R.mode === 'balloon' ? 'Balloon Bash' : 'Coin Scramble') : R.mode === 'gp' || R.opts.cup ? `Grand Prix · round ${R.opts.round}` : `${R.opts.laps} laps · ${R.racers.length} racers`;
      if (!R.opts.autoStart) hint = `The race starts on the signal<small>${esc(what)}</small>`;
      else if (!near) hint = `Head to the start line!<small>${esc(what)}</small>`;
      else if (!P?.mounted && !R.opts.playerKart) hint = `Hop in a kart to race!<small>${esc(what)}</small>`;
      else hint = `Get ready...<small>${esc(what)} · hold ${actionKbd('up', 'vehicle')} on “2” for a rocket start</small>`;
    } else if (racing && st === 'countdown') hint = `<small>Hold ${actionKbd('up', 'vehicle')} as the “2” shows for a rocket start (too early stalls)</small>`;
    else if (racing && st === 'racing' && R.mission) hint='<small>'+esc(R.mission.label)+'</small>';
    else if (racing && st === 'racing' && R.crown) hint='<small>'+esc(R.crown.owner.isPlayer?'Hold the crown! Dodge the other karts.':'Bump '+R.crown.owner.name+' to steal the crown. Most time wins.')+'</small>';
    else if (racing && st === 'racing' && R.raceT < 6 && !R.isBattle) hint = `<small>${actionKbd('jump', 'vehicle')} hop + steer to drift (sparks: blue, orange, violet) · ${actionKbd('attack', 'vehicle')} use item · hold ${actionKbd('down', 'vehicle')} + ${actionKbd('attack', 'vehicle')} to throw back</small>`;
    else if (racing && st === 'racing' && R.isBattle && R.raceT < 6) hint = `<small>${R.mode === 'balloon' ? 'Pop everyone\'s balloons with items. Last kart with balloons wins.' : 'Grab the most coins. Hits spill half of yours.'} · ${actionKbd('attack', 'vehicle')} use item</small>`;
    if (L.hint !== hint) { L.hint = hint; this.hint.innerHTML = hint; this.hint.style.display = hint ? '' : 'none'; }
    // ---- threat (Tax Collector hovering over you, a Wasp closing in)
    let threat = '';
    const tax = R.items.tax; if (tax && R.order[0] === pr && tax.state !== 'slam') threat = tax.state === 'hover' ? `TAX COLLECTOR ABOVE YOU · ${Math.max(0, tax.hover).toFixed(1)} s (jump or drop to 2nd!)` : 'Tax Collector incoming!';
    else for (const o of R.items.objs) if (!o.dead && o.homing && o.home === pr) { threat = 'Seeker Wasp behind you!'; break; }
    if (L.threat !== threat) { L.threat = threat; this.threat.textContent = threat; this.threat.style.display = threat ? '' : 'none'; }
    // ---- results
    if (st === 'done' && R.results && !R.results.dismissed && !this.res && R.doneT > 1.8) this._results(R);
    if (st !== 'done' && this.res) this.closeResults();
  }
  _slot(pr, R) {
    const L = this.L; const id = pr.roulette ? pr.roulette.shown : pr.trail || pr.item?.id || (pr.orbit > 0 ? 'bonk_trio' : '');
    const it = id ? R.kit.data.ITEM_BY_ID[id] : null; const uses = pr.roulette ? 0 : pr.orbit > 0 ? pr.orbit : pr.item?.id === 'golden_fizz' ? 0 : pr.item?.uses || 0;
    const show = !!R.ctrl || !!it;
    const sk = (pr.roulette ? 'R' : '') + id + '|' + uses + '|' + (pr.trail ? 'T' : '') + (show ? 1 : 0);
    if (L.sk !== sk) {
      const wasRoll = L.sk && L.sk[0] === 'R'; L.sk = sk;
      this.slot.parentElement.style.display = show ? '' : 'none';
      this.slot.className = 'kh-slot' + (it ? '' : ' empty') + (pr.roulette ? ' roll' : '') + (!pr.roulette && wasRoll ? ' got' : '');
      this.slot.style.background = it ? it.color : ''; this.slot.style.color = '#fff';
      this.slot.innerHTML = (it ? esc(it.icon) : '?') + (uses > 1 ? `<span class="n">x${uses}</span>` : '') + (it && !pr.roulette ? `<span class="k">${actionKbd('attack', 'vehicle')}</span>` : '') + (pr.item?.id === 'golden_fizz' ? '<span class="tm"><i></i></span>' : '');
      this.slotName.textContent = it && !pr.roulette ? (pr.trail ? it.label + ' (held behind)' : it.label) : pr.roulette ? '...' : '';
    }
    if (pr.item?.id === 'golden_fizz') { const bar = this.slot.querySelector('.tm i'); if (bar) bar.style.width = `${Math.max(0, (pr.fx.golden ?? 7) / 7) * 100}%`; }
  }
  _list(R, on) {
    const order = on ? R.order : [];
    while (this.rows.length < order.length) { const r = el('div', 'kh-row'); const o = { el: r, pl: el('span', 'pl'), dot: el('span', 'dot'), nm: el('span', 'nm'), ex: el('span', 'ex'), sig: '' }; r.append(o.pl, o.dot, o.nm, o.ex); this.list.append(r); this.rows.push(o); }
    while (this.rows.length > order.length) this.rows.pop().el.remove();
    order.forEach((rec, i) => {
      const o = this.rows[i];
      const ex = R.crown ? rec.hold.toFixed(1)+'s' : R.isBattle ? (R.mode === 'balloon' ? (rec.out ? 'out' : '●'.repeat(rec.balloons)) : `${rec.coins || 0}c`) : rec.finished ? 'FIN' : `L${Math.min(rec.lap, R.laps)}`;
      const sig = rec.name + rec.color + ex + (rec.isPlayer ? 1 : 0) + i + (rec.out ? 'o' : '');
      if (o.sig === sig) return; o.sig = sig;
      o.pl.textContent = String(i + 1); o.dot.style.background = rec.isPlayer ? '#ffffff' : rec.color; o.nm.innerHTML = esc(rec.name) + (rec.rivalMark ? '<span class="rv">★</span>' : ''); o.ex.textContent = ex;
      o.el.classList.toggle('me', !!rec.isPlayer); o.el.classList.toggle('out', !!rec.out);
    });
  }
  _top(R, racing) {
    const L = this.L, pr = R.playerRec; let cells = null;
    if (!racing || R.state === 'grid') cells = null;
    else if(R.crown) cells=[['Time',Math.ceil(Math.max(0,R.battleT??R.opts.time))],['Held',pr.hold.toFixed(1)+'s']];
    else if (R.isBattle) { const t = Math.max(0, R.battleT ?? R.opts.time); cells = [['Time', `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`], [R.mode === 'balloon' ? 'Left' : 'Leader', R.mode === 'balloon' ? String(R.racers.filter((r) => !r.out).length) : `${R.order[0]?.coins || 0}c`]]; }
    else if (R.mode === 'timetrial') {
      const t = R.state === 'racing' || R.state === 'done' ? (pr.finished ? pr.time : R.raceT) : 0;
      cells = [['Lap', `${Math.min(pr.lap, R.laps)}/${R.laps}`], ['Time', fmt(t)], ['Best lap', pr.bestLap != null ? fmt(pr.bestLap) : '--']];
      if(R.staff?.length) {
        const target=R.staff.find(g=>g.g.time>t)||R.staff.at(-1);
        cells[2]=[target.medal,fmt(target.g.time)];
      }
      if (R.ghost) { const gt = R.ghost.g.time; cells.push(['Ghost', fmt(gt)]); }
    } else {
      const t = R.state === 'racing' || R.state === 'done' ? (pr.finished ? pr.time : R.raceT) : 0;
      cells = [['Lap', `${Math.min(pr.lap, R.laps)}/${R.laps}`], ['Time', fmt(t)], ['Best lap', pr.bestLap != null ? fmt(pr.bestLap) : '--']];
    }
    const k = cells ? cells.map((c) => c.join(':')).join('|') + (pr.lap === R.laps ? 'F' : '') : '';
    if (L.top === k) return; L.top = k;
    this.top.style.display = cells ? '' : 'none'; if (!cells) return;
    this.top.innerHTML = cells.map(([a, b], i) => `<div class="${i === 0 && !R.isBattle && pr.lap === R.laps ? 'fin' : ''}"><small>${esc(a)}</small><b>${esc(b)}</b></div>`).join('');
  }
  _map(R, racing) {
    const T = R.track; const show = racing && !!T;
    if (this.map.style.display !== (show ? '' : 'none')) this.map.style.display = show ? '' : 'none';
    if (!show) return;
    const g = this.g, W = 352, H = 352, b = T.bounds, pad = 22;
    const sx = (W - pad * 2) / Math.max(1, b.maxX - b.minX), sz = (H - pad * 2) / Math.max(1, b.maxZ - b.minZ), sc = Math.min(sx, sz);
    const ox = (W - (b.maxX - b.minX) * sc) / 2, oz = (H - (b.maxZ - b.minZ) * sc) / 2;
    // flip x so the map reads like the view from above with the track's start heading up-ish (three.js +x is screen-left from behind)
    const px = (x) => W - (ox + (x - b.minX) * sc), pz = (z) => H - (oz + (z - b.minZ) * sc);
    const key = T.L + ':' + T.M + ':' + (T.mirror ? 1 : 0);
    if (this.bgKey !== key) {
      this.bgKey = key; const c = this.bg || (this.bg = document.createElement('canvas')); c.width = W; c.height = H; const q = c.getContext('2d');
      q.clearRect(0, 0, W, H); q.lineJoin = 'round'; q.lineCap = 'round';
      const path = () => { q.beginPath(); const p = T.poly; for (let i = 0; i < p.length; i += 2) { const X = px(p[i]), Z = pz(p[i + 1]); if (i) q.lineTo(X, Z); else q.moveTo(X, Z); } if (T.closed) q.closePath(); };
      path(); q.strokeStyle = 'rgba(0,0,0,.35)'; q.lineWidth = Math.max(10, 2 * 5 * sc + 6); q.stroke();
      path(); q.strokeStyle = '#e9eefa'; q.lineWidth = Math.max(7, 2 * 5 * sc); q.stroke();
      path(); q.strokeStyle = '#8f97b8'; q.lineWidth = 2; q.setLineDash([6, 8]); q.stroke(); q.setLineDash([]);
      // start line
      const s0 = T.at(0), r0 = T.right(0); q.strokeStyle = '#2a3252'; q.lineWidth = 5; q.beginPath(); q.moveTo(px(s0.x - r0.x * 6), pz(s0.z - r0.z * 6)); q.lineTo(px(s0.x + r0.x * 6), pz(s0.z + r0.z * 6)); q.stroke();
    }
    g.clearRect(0, 0, W, H); g.drawImage(this.bg, 0, 0);
    // hazards: traps and zones
    for (const o of R.items.objs) { if (o.dead || !o.pos || !(o.type === 'trap' || o.type === 'keg')) continue; g.fillStyle = o.type === 'keg' ? '#ff4d3d' : '#a8f0ff'; g.fillRect(px(o.pos.x) - 3, pz(o.pos.z) - 3, 6, 6); }
    // racers (player last, on top)
    const dots = R.racers.filter((r) => r.handle?.pos && !(r.isPlayer && !r.ent && R.opts.playerKart)).sort((a, b) => (a.isPlayer ? 1 : 0) - (b.isPlayer ? 1 : 0));
    for (const r of dots) {
      const p = r.handle.pos, X = px(p.x), Z = pz(p.z);
      g.beginPath(); g.arc(X, Z, r.isPlayer ? 10 : 7, 0, Math.PI * 2); g.fillStyle = r.isPlayer ? '#ffffff' : r.color; g.globalAlpha = r.out ? 0.35 : 1; g.fill(); g.lineWidth = 3; g.strokeStyle = r.isPlayer ? '#ffc61a' : 'rgba(0,0,0,.45)'; g.stroke(); g.globalAlpha = 1;
      if (r.isPlayer) { const y = r.handle.yaw; g.beginPath(); g.moveTo(X - Math.sin(y) * 16, Z - Math.cos(y) * 16); g.lineTo(X - Math.sin(y + 2.5) * 8, Z - Math.cos(y + 2.5) * 8); g.lineTo(X - Math.sin(y - 2.5) * 8, Z - Math.cos(y - 2.5) * 8); g.closePath(); g.fillStyle = '#ffc61a'; g.fill(); }
    }
    if (R.ghost?.on) { const p = R.ghost.pos; g.beginPath(); g.arc(px(p.x), pz(p.z), 7, 0, Math.PI * 2); g.fillStyle = 'rgba(159,243,255,.7)'; g.fill(); }
    const tax = R.items.tax; if (tax) { g.font = '900 26px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ff7ab8'; g.fillText('¤', px(tax.pos.x), pz(tax.pos.z)); }
  }
  // ------------------------------------------------------------------ results cards
  _results(R) {
    const res = R.results; this.res = el('div', 'kh-res'); const card = el('div', 'kh-card');
    const btns = el('div', 'kh-btns'); const add = (cls, label, fn) => { const b = el('button', cls, label); b.onclick = fn; btns.append(b); return b; };
    if (res.kind === 'battle') {
      card.append(el('h2', res.won ? 'win' : 'lose', res.won ? 'Battle won!' : `You came ${ord(res.place)}`), el('div', 'sub', R.crown ? 'Crown Tag' : res.mode === 'balloon' ? 'Balloon Bash' : 'Coin Scramble'));
      res.rows.forEach((r, i) => { const row = el('div', 'kh-rr' + (r.isPlayer ? ' me' : '')); const dot = el('span', 'dot'); dot.style.background = r.isPlayer ? '#ffc61a' : r.color; row.append(el('span', 'p', ord(i + 1)), dot, el('span', 'n', r.name), el('span', 't', R.crown ? r.rec.hold.toFixed(1)+' s' : res.mode === 'balloon' ? (r.out ? 'popped' : `${r.balloons} left`) : `${r.coins || 0} coins`), el('span', 'b', `${r.pops || 0} hits`)); card.append(row); });
      add('again', 'Battle again', () => R.restart()); add('close', 'Drive around', () => this.closeResults(true));
      if (res.won) add('cont', 'Continue', () => { this.closeResults(); R.continue(); });
    } else if (res.kind === 'timetrial') {
      card.append(el('h2', 'win', res.record ? 'New record!' : 'Time trial'), el('div', 'sub', `${fmt(res.time)}${res.prevBest != null ? ` · previous best ${fmt(res.prevBest)}` : ''} · best lap ${res.best != null ? fmt(res.best) : '--'}`));
      R.playerRec.lapTimes.forEach((t, i) => { const row = el('div', 'kh-rr'); row.append(el('span', 'p', `L${i + 1}`), el('span'), el('span', 'n', 'Lap ' + (i + 1)), el('span', 't', fmt(t)), el('span', 'b', t === res.best ? 'best' : '')); card.append(row); });
      if(R.staff?.length)card.append(el('div','sub',R.staff.map(g=>(res.time<g.g.time?'★ ':'')+g.medal+' '+fmt(g.g.time)).join('   ·   ')));
      if (res.ghostCode) { const lab = el('div', 'kh-kh', 'Ghost code (copy it to share, or paste it into a race controller as its staff ghost):'); const ta = el('textarea', 'kh-code'); ta.readOnly = true; ta.value = res.ghostCode; ta.onfocus = () => ta.select(); card.append(lab, ta); }
      add('again', 'Try again', () => R.restart()); add('close', 'Drive around', () => this.closeResults(true));
      add('cont', 'Continue', () => { this.closeResults(); R.continue(); });
    } else {
      const gp = res.gp; const title = R.mission ? (res.won?'Mission complete!':'Mission missed') : gp ? (res.gpLast ? (res.trophy ? `${res.trophy[0].toUpperCase() + res.trophy.slice(1)} trophy!` : `Cup over: ${ord(res.cupPlace)}`) : `Race ${gp.round} of ${gp.rounds}: ${ord(res.place)}`) : res.place === 1 ? 'You won!' : `You finished ${ord(res.place)}`;
      card.append(el('h2', res.won ? 'win' : 'lose', title));
      if(gp&&res.gpLast){
        const stage=el('div','kh-podium');
        for(const i of [1,0,2]){
          const driver=res.standings[i]; if(!driver)continue;
          const step=el('div','',(i===0?'🏆 ':ord(i+1)+' ')+driver.name);
          step.style.background=['#ffd455','#c9dae9','#e9a877'][i];step.style.height=58-12*i+'px';
          stage.append(step);
        }
        card.append(stage);
      }
      card.append(el('div', 'sub', R.mission ? R.mission.label : gp ? `${(R.opts.cup || 'Grand Prix')} · ${fmt(res.time)} · best lap ${res.best != null ? fmt(res.best) : '--'}` : res.won ? `Top ${R.opts.winPlace} · ${fmt(res.time)} · best lap ${res.best != null ? fmt(res.best) : '--'}` : `Finish in the top ${R.opts.winPlace} to win. Try again!`));
      if (gp) {
        const st = res.standings || [];
        st.forEach((r, i) => { const row = el('div', 'kh-rr' + (r.isPlayer ? ' me' : '')); const dot = el('span', 'dot'); dot.style.background = r.isPlayer ? '#ffc61a' : r.color; const last = r.places[gp.round - 1]; const got = last ? (R.results.rows[last - 1]?.points ?? 0) : 0; const pts = el('span', 'pts'); pts.innerHTML = `${r.points}<em>+${got}</em>`; row.append(el('span', 'p', ord(i + 1)), dot, el('span', 'n', r.name), pts, el('span', 'b kh-stars', res.gpLast ? '★'.repeat(r.stars) + '☆'.repeat(3 - r.stars) : (last ? ord(last) : ''))); card.append(row); });
        if (!res.gpLast) add('cont', 'Next race', () => { this.closeResults(); R.nextRound(); });
        else {
          add('again', R.ctx.gameInfo ? 'Retry race' : 'Race the cup again', () => R.restart());
          if (res.won) add('cont', 'Continue', () => { this.closeResults(); R.continue(); });
          else if (R.ctx.gameInfo) add('cont','Cup map',()=>{ this.closeResults(); R.ctx.gameInfo.runner.leaveLevel(); });
          else add('close','Drive around',()=>this.closeResults(true));
        }
      } else {
        res.rows.forEach((r, i) => { const row = el('div', 'kh-rr' + (r.isPlayer ? ' me' : '')); const dot = el('span', 'dot'); dot.style.background = r.isPlayer ? '#ffc61a' : r.color; row.append(el('span', 'p', ord(i + 1)), dot, el('span', 'n', r.name), el('span', 't', (r.est ? '~' : '') + fmt(r.time)), el('span', 'b', r.bestLap != null ? 'best ' + fmt(r.bestLap).replace(/^0:/, '') : '')); card.append(row); });
        add('again', 'Race again', () => R.restart());
        if (res.won) add('cont', 'Continue', () => { this.closeResults(); R.continue(); }); else add('close', 'Drive around', () => this.closeResults(true));
      }
    }
    if(R.ctx.level?.ext?.kart?.practice && !res.won)add('cont','Cup map',()=>{this.closeResults();R.continue();});
    const kh = el('div', 'kh-kh'); try { kh.innerHTML = hintHTML([[['left', 'right'], 'choose'], ['confirm', 'pick'], ['back', 'close']]); } catch (e) {}
    card.append(btns, kh); this.res.append(card); this.root.append(this.res);
    setTimeout(() => {
      if (!this.res) return;
      this.nav = domNav(this.res, { id: 'kart-results', selector: 'button', onBack: () => this.closeResults(true), start: btns.querySelector('.cont') || btns.children[0] });
      this._key = (e) => { if (this.nav?.onKey(e, e.type === 'keydown')) { e.preventDefault(); e.stopImmediatePropagation(); } };
      addEventListener('keydown', this._key, true); addEventListener('keyup', this._key, true);
    }, 450);
  }
  closeResults(keep = false) {
    if (this._key) { removeEventListener('keydown', this._key, true); removeEventListener('keyup', this._key, true); this._key = null; }
    try { this.nav?.stop(); } catch (e) {} this.nav = null;
    if (this.res) { this.res.remove(); this.res = null; }
    if (keep && this.race.results) this.race.results.dismissed = true;
  }
  dispose() { this.closeResults(); if (this.root) this.root.remove(); this.root = null; this.ok = false; }
}
