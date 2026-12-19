// W3-06 Cards UI: the Shelf Scuffle table (design 2.8 / 2.9). One overlay: the rival's shelf on top, yours below, lanes between them
// with a live forecast of your Scuffle, your hand along the bottom, a side panel with the rival, the house rule, the scene, the
// focused card and a short log.
//   Mouse: click a card in your hand, then a highlighted slot / target (a card with no target plays at once); click one of your Toys
//   to Nudge it (then an empty slot next to it); End turn button.
//   Keyboard: W/S/A/D + E like every menu; number keys pick a hand card, then a lane; alt1 ends the turn; alt2 nudges the focused Toy;
//   back cancels, then offers to concede; tabs change the playback speed. Every rival / scuffle event is played back step by step
//   (snapshots taken through the engine's event hook), a confirm press fast-forwards.
// openDuel({ctx, store, service, inPlay, duelist, name, look, lines, quirk, rules, ai, myDeck, foeDeck, table, mat, seed, onEnd(res)})
//   res = {winner: 0 | 1, conceded, seen: [rival card ids], turns, reward?}   (service.startDuel fills reward before the result screen)
import { overlay } from './overlay.js';
import { cardEl, E, esc, statusChips, tipHTML, hideTip } from './style.js';
import { K } from './lib.js';
import { menuCodes } from '../hud/menunav.js';

const CSS = `
.scd{flex:1;display:grid;grid-template-columns:232px 1fr;min-height:0}
.scd .side{background:#f6e7d2;border-right:2px dashed #ecd2ae;padding:10px;display:flex;flex-direction:column;gap:8px;min-height:0;overflow:hidden}
.scd .foe{display:flex;gap:10px;align-items:center}
.scd .face{position:relative;width:58px;height:58px;border-radius:50%;flex:none;background:var(--fb,#9b6bff);box-shadow:inset 0 -6px 0 #0002,0 3px 0 #0002;overflow:hidden}
.scd .face:before{content:'';position:absolute;left:8px;right:8px;top:-6px;height:26px;border-radius:50% 50% 40% 40%;background:var(--fh,#ddd)}
.scd .face i{position:absolute;top:27px;width:7px;height:9px;border-radius:50%;background:#1d2340}.scd .face i:first-child{left:18px}.scd .face i+i{left:33px}
.scd .face b{position:absolute;left:22px;top:41px;width:14px;height:6px;border-radius:0 0 8px 8px;background:#1d2340}
.scd .foe .nm{font:900 16px var(--font,system-ui);color:#4a2a6a;line-height:1.1}
.scd .foe .lv{font:900 11px var(--font,system-ui);color:#a07a50;letter-spacing:.06em;text-transform:uppercase}
.scd .bubble{position:relative;background:#fff;border-radius:14px;padding:8px 10px;font:800 13px/1.3 var(--font,system-ui);color:#3a3050;box-shadow:0 2px 0 #e2c8a4;min-height:20px}
.scd .bubble:before{content:'';position:absolute;left:22px;top:-8px;border:8px solid transparent;border-top:0;border-bottom-color:#fff}
.scd .rule{background:#fff8;border-radius:12px;padding:6px 9px;font:800 12px/1.3 var(--font,system-ui);color:#6a5a4a}
.scd .rule b{color:#7a4bd8}
.scd .detail{flex:1;min-height:0;display:flex;flex-direction:column;align-items:center;gap:6px;overflow:hidden}
.scd .detail .kw{font:700 11.5px/1.3 var(--font,system-ui);color:#4a3a2a;background:#fff;border-radius:10px;padding:5px 8px;align-self:stretch}
.scd .detail .kw b{color:#5a2a98}
.scd .detail .none{font:800 12px var(--font,system-ui);color:#a08a70;text-align:center;margin-top:20px}
.scd .log{flex:none;height:92px;overflow:hidden;font:700 11.5px/1.35 var(--font,system-ui);color:#7a6a5a;display:flex;flex-direction:column;justify-content:flex-end;border-top:2px dashed #ecd2ae;padding-top:4px}
.scd .log div.me{color:#2f7a3a}.scd .log div.foe{color:#a0405a}
.scd .board{position:relative;display:flex;flex-direction:column;align-items:center;gap:5px;padding:8px 10px 6px;background:radial-gradient(ellipse at 50% 50%,var(--m1,#3f9a6a) 0,var(--m2,#2a6a4a) 100%);min-height:0;overflow:hidden}
.scd .board:before{content:'';position:absolute;inset:6px;border-radius:18px;border:3px dashed #ffffff22;pointer-events:none}
.scd .strip{display:flex;align-items:center;gap:10px;width:100%;max-width:820px;color:#fff;font:900 13px var(--font,system-ui);text-shadow:0 1px 0 #0005;min-height:30px}
.scd .strip .sp{flex:1}
.scd .boxm{display:flex;align-items:center;gap:6px;background:#0003;border-radius:999px;padding:3px 10px 3px 4px}
.scd .boxm .ic{width:24px;height:22px;border-radius:5px;background:linear-gradient(#e8b878,#c88a4b);box-shadow:inset 0 -3px 0 #0002;position:relative}
.scd .boxm .ic:after{content:'';position:absolute;left:2px;right:2px;top:-4px;height:6px;border-radius:3px 3px 0 0;background:#f8d8a8}
.scd .boxm .bar{width:90px;height:10px;border-radius:5px;background:#0004;overflow:hidden}.scd .boxm .bar i{display:block;height:100%;background:linear-gradient(90deg,#ff5f7a,#ffc14d);transition:width .3s}
.scd .boxm.hit{animation:scdShake .3s}
@keyframes scdShake{0%,100%{transform:none}25%{transform:translateX(-5px) rotate(-2deg)}75%{transform:translateX(5px) rotate(2deg)}}
.scd .bats{display:flex;gap:3px;align-items:center}.scd .bats i{width:10px;height:16px;border-radius:3px;background:#0004;box-shadow:inset 0 0 0 2px #fff4}.scd .bats i.on{background:linear-gradient(#ffe14d,#ffb81f);box-shadow:0 0 6px #ffd23f}
.scd .pile{background:#0003;border-radius:999px;padding:3px 9px;font-size:12px}
.scd .backs{display:flex}.scd .backs i{width:16px;height:22px;border-radius:3px;margin-left:-6px;background:repeating-linear-gradient(45deg,#7a4bd8 0 3px,#9b6bff 3px 6px);box-shadow:inset 0 0 0 2px #fff,0 1px 2px #0005}
.scd .gads,.scd .shelf,.scd .lanes{display:grid;grid-template-columns:repeat(var(--w,4),148px);gap:10px}
.scd .gad{height:22px;border-radius:8px;border:0;background:#ffffff1c;color:#fff;font:900 11px var(--font,system-ui);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;padding:0 6px}
.scd .gad.on{background:#f3e3cc;color:#5a3a1a;box-shadow:0 2px 0 #0003}
.scd .slot{position:relative;height:104px;border-radius:14px;border:0;padding:0;background:#ffffff14;box-shadow:inset 0 0 0 2px #ffffff30;transition:transform .12s}
.scd .slot.edge:after{content:'';position:absolute;top:8px;bottom:8px;width:4px;border-radius:2px;background:repeating-linear-gradient(#ff5f7a 0 6px,transparent 6px 10px);opacity:.55}
.scd .slot.e0:after{left:-7px}.scd .slot.e1:after{right:-7px}
.scd .slot .num{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);font:900 26px var(--font,system-ui);color:#ffffff40}
.scd .slot.tgt{box-shadow:inset 0 0 0 3px #ffd23f,0 0 16px #ffd23f99;animation:scdPulse .9s ease-in-out infinite alternate}
.scd .slot.tgt.foe{box-shadow:inset 0 0 0 3px #ff5f7a,0 0 16px #ff5f7a99}
@keyframes scdPulse{to{filter:brightness(1.18)}}
.scd .tok{position:absolute;inset:0;border-radius:14px;background:linear-gradient(160deg,var(--fc),color-mix(in srgb,var(--fc) 70%,#000));padding:4px;box-sizing:border-box;display:flex;flex-direction:column;box-shadow:0 4px 0 #0003;overflow:hidden}
.scd .tok .art{flex:1;min-height:0;border-radius:10px;background:radial-gradient(circle at 50% 40%,#fff,color-mix(in srgb,var(--fc) 30%,#fff) 75%);display:grid;place-items:center;overflow:hidden}
.scd .tok .art img{height:100%;width:100%;object-fit:contain}
.scd .tok .nm{font:900 11px/1.15 var(--font,system-ui);color:#fff;text-shadow:0 1px 0 #0006;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;padding:2px 2px 0;text-align:center}
.scd .tok .pw,.scd .tok .hp{position:absolute;bottom:3px;min-width:24px;height:24px;border-radius:50%;display:grid;place-items:center;font:900 14px var(--font,system-ui);color:#fff;box-shadow:inset 0 -3px 0 #0003,0 1px 0 #0005}
.scd .tok .pw{left:3px;background:#ff6a3d}.scd .tok .hp{right:3px;background:#e0384f;border-radius:8px 8px 50% 50%}
.scd .tok .pw.up{background:#2fb84f}.scd .tok .pw.dn{background:#7a7a8a}.scd .tok .hp.dn{background:#a02030}
.scd .tok .kws{position:absolute;right:3px;top:3px;display:flex;flex-direction:column;gap:2px;align-items:flex-end}
.scd .tok .kws span{background:#1d2340d0;color:#fff;border-radius:6px;padding:0 4px;font:900 9px/14px var(--font,system-ui)}
.scd .tok .sts{position:absolute;left:3px;top:3px;display:flex;flex-direction:column;gap:2px}
.scd .st{background:#fff;color:#1d2340;border-radius:6px;padding:0 4px;font:900 9px/14px var(--font,system-ui);box-shadow:0 1px 0 #0003}
.scd .st-burning{background:#ff7a3d;color:#fff}.scd .st-frozen{background:#9ee8ff}.scd .st-soggy{background:#5fa8ff;color:#fff}.scd .st-stuck{background:#d8b0ff}.scd .st-bubble{background:#c8f4ff}.scd .st-dented{background:#ccc}
.scd .tok.boxed:after{content:'BOXED';position:absolute;inset:0;border-radius:14px;background:repeating-linear-gradient(135deg,#d8a868c8 0 10px,#c8955ac8 10px 20px);display:grid;place-items:center;font:900 13px var(--font,system-ui);color:#fff;text-shadow:0 1px 0 #0006;letter-spacing:.1em}
.scd .tok.hid{background:repeating-linear-gradient(45deg,#4a3a6a 0 8px,#3a2a5a 8px 16px)}
.scd .tok.hid:after{content:'?';position:absolute;inset:0;display:grid;place-items:center;font:900 40px var(--font,system-ui);color:#fff8}
.scd .tok.lunge0{animation:scdL0 .35s ease-out}.scd .tok.lunge1{animation:scdL1 .35s ease-out}
@keyframes scdL0{40%{transform:translateY(-30px) scale(1.05)}}
@keyframes scdL1{40%{transform:translateY(30px) scale(1.05)}}
.scd .tok.poof{animation:scdPoof .4s ease-in forwards}
@keyframes scdPoof{to{transform:scale(.3) rotate(30deg);opacity:0}}
.scd .tok.arrive{animation:scdArrive .35s cubic-bezier(.2,1.6,.4,1)}
@keyframes scdArrive{from{transform:translateY(-24px) scale(1.2);opacity:0}}
.scd .tok.flash{animation:scdFlash .3s}
@keyframes scdFlash{50%{filter:brightness(2) saturate(.3)}}
.scd .flt{position:absolute;z-index:5;left:50%;top:40%;transform:translate(-50%,-50%);font:900 24px var(--font,system-ui);color:#fff;text-shadow:0 2px 0 #0008,0 0 8px #000a;pointer-events:none;animation:scdFlt .9s ease-out forwards;white-space:nowrap}
.scd .flt.dmg{color:#ff5f7a}.scd .flt.heal{color:#5fff8a}.scd .flt.info{font-size:15px;color:#ffd23f}
@keyframes scdFlt{from{transform:translate(-50%,-20%) scale(.6)}20%{transform:translate(-50%,-60%) scale(1.15)}to{transform:translate(-50%,-140%);opacity:0}}
.scd .lane{height:24px;border-radius:999px;display:flex;align-items:center;justify-content:center;gap:4px;font:900 12px var(--font,system-ui);color:#fff;background:#0002;white-space:nowrap;overflow:hidden}
.scd .lane.box{background:#ff5f7acc}.scd .lane.toy{background:#ff9a3dcc}.scd .lane.kill{background:#b8304acc}.scd .lane.wall{background:#8a8a9acc}
.scd .hand{display:flex;gap:6px;align-items:flex-end;justify-content:center;min-height:142px;width:100%}
.scd .hand .scc{cursor:pointer}
.scd .hand button.scc{border:0}
.scd .ctl{display:flex;gap:8px;align-items:center}
.scd .ctl .btn{padding:6px 12px;font-size:13px}
.scd .banner{position:absolute;left:0;right:0;top:44%;z-index:8;text-align:center;font:900 34px var(--font,system-ui);color:#fff;text-shadow:0 3px 0 #0007;pointer-events:none;animation:scdBan 1s ease-out forwards}
@keyframes scdBan{from{transform:scale(.6);opacity:0}20%{transform:scale(1.08);opacity:1}75%{opacity:1}to{opacity:0}}
.scd .spot{position:absolute;z-index:7;left:50%;top:50%;transform:translate(-50%,-50%);pointer-events:none;animation:scdSpot 1.1s ease-out forwards}
@keyframes scdSpot{from{transform:translate(-50%,-30%) scale(.7);opacity:0}15%{transform:translate(-50%,-50%) scale(1);opacity:1}80%{opacity:1}to{opacity:0;transform:translate(-50%,-60%) scale(.95)}}
.scd .ask{position:absolute;z-index:9;left:50%;top:50%;transform:translate(-50%,-50%);background:#fff8ee;border-radius:20px;padding:18px 22px;box-shadow:0 10px 40px #0008;display:flex;flex-direction:column;align-items:center;gap:12px;text-align:center;min-width:320px}
.scd .ask h3{margin:0;font:900 26px var(--font,system-ui);color:#4a2a6a}
.scd .ask p{margin:0;font:800 14px/1.35 var(--font,system-ui);color:#6a5a4a;max-width:420px}
.scd .ask .row{display:flex;gap:10px;flex-wrap:wrap;justify-content:center}
.scd .ask .pill{background:#f3e3cc;border-radius:999px;padding:4px 12px;font:900 13px var(--font,system-ui);color:#6a4a2a}
.scd .ask.win h3{color:#2f9a45}.scd .ask.lose h3{color:#c8405a}
.scd .coach{background:#fffbe0;border:2px solid #ffd23f;border-radius:12px;padding:6px 9px;font:800 12px/1.3 var(--font,system-ui);color:#6a5a1a}
`;
function ensureCss() { if (document.getElementById('scd-css')) return; const s = document.createElement('style'); s.id = 'scd-css'; s.textContent = CSS; document.head.appendChild(s); }
const hexCss = (n, d) => (typeof n === 'number' ? '#' + (n >>> 0).toString(16).padStart(6, '0').slice(-6) : n || d);
const TIER = ['', 'Easy', 'Tricky', 'Tough'];
const BASE_MS = { attack: 360, dmg: 280, box: 360, topple: 420, fall: 420, move: 240, play: 380, scene: 480, gadget: 280, zap: 260, heal: 240, turn: 600, win: 500,
  buff: 180, status: 200, bounce: 340, spawn: 240, mirror: 420, windup: 220, gadgetFire: 260, lucky: 320, block: 260, pop: 220, prick: 220, wall: 260, swap: 300,
  absorb: 300, gadgetGone: 260, rotate: 380, trophy: 300, fatigue: 300, tohand: 200, echo: 200, thaw: 160, mull: 300 };
const SPEEDS = [{ k: 1, label: 'Normal' }, { k: 0.5, label: 'Fast' }, { k: 0, label: 'Instant' }];

export function openDuel(o = {}) {
  ensureCss();
  const ctx = o.ctx; const snd = (n, pitch = 1, vol = 0.5) => { try { ctx?.audio?.play?.(n, { pitch, volume: vol }); } catch (e) {} };
  const quirkId = K.QUIRKS[o.quirk] ? o.quirk : 'none'; const quirk = K.QUIRKS[quirkId];
  const seed = o.seed ?? ((Math.random() * 1e9) | 0);
  const S = K.newDuel({ decks: [o.myDeck || [], o.foeDeck || []], names: ['You', o.name || 'Rival'], seed, quirk: quirkId, rules: o.rules });
  const tier = Math.max(1, Math.min(3, o.ai | 0 || 2));
  const lines = o.lines || {}; const look = o.look || {};
  const fr = look.fr || o.duelist?.fr || 'basics'; const setc = K.SET[fr] || K.SET.basics;
  const matSet = K.SET[o.mat] || null;
  let sel = null;            // {kind:'hand', i} | {kind:'nudge', from}
  let busy = false, over = false, asking = null, speed = 0, ff = false, res = null;
  const seen = new Set(); const log = []; let said = lines.intro || ''; let focusInfo = null; let tauntCd = 0;
  const confirmCodes = new Set(menuCodes('confirm')), alt1 = new Set(menuCodes('alt1')), alt2 = new Set(menuCodes('alt2'));

  const ov = overlay({ id: 'cards-duel', title: 'Shelf Scuffle', sub: `vs ${o.name || 'Rival'} - ${quirk.label}`, c1: setc.accent, c2: setc.color, inPlay: o.inPlay, selector: 'button:not([disabled]):not([data-skip]),[data-nav]',
    onBack: () => back(), onTab: () => { speed = (speed + 1) % SPEEDS.length; render(); },
    onKey: (e, down) => key(e, down), onMove: (el) => showDetail(el), onDispose: () => { K.setEventHook(null); hideTip(); },
    onClose: () => { if (!res) { res = { winner: 1, conceded: true, seen: [...seen], turns: S.p[0].turns }; finishCb(res); } try { o.onClose?.(res); } catch (e) {} } });
  const wrap = E('div', 'scd'); ov.body.appendChild(wrap);
  const side = E('div', 'side'); const board = E('div', 'board'); wrap.append(side, board);
  if (matSet) { board.style.setProperty('--m1', matSet.color); board.style.setProperty('--m2', `color-mix(in srgb, ${matSet.accent} 70%, #000)`); }
  else if (o.table === 'wood') { board.style.setProperty('--m1', '#c98a4b'); board.style.setProperty('--m2', '#7a4a24'); }
  else if (o.table === 'night') { board.style.setProperty('--m1', '#3a3a7a'); board.style.setProperty('--m2', '#1a1a3a'); }
  ov.pills.innerHTML = `<span class="pill">${esc(TIER[tier])} rival</span>`;
  let finished = false; const finishCb = (r) => { if (finished) return; finished = true; try { o.onEnd?.(r); } catch (e) { console.error(e); } };

  // ------------------------------------------------------------ helpers
  const name = (id) => K.getCard(id)?.name || id;
  const addLog = (t, who) => { log.push([t, who]); if (log.length > 30) log.shift(); };
  const myTurn = () => S.active === 0 && S.phase === 'play' && !busy && !over;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const dur = (ev) => { const k = SPEEDS[speed].k; if (!k || ff) return 0; let d = BASE_MS[ev.k] || 0; if (ev.k === 'play' && ev.side === 0) d = 160; if (ev.k === 'turn' && ev.side === 0) d = 450; return d * k; };
  function legalHas(a) { return K.legal(S).some((x) => x.type === a.type); }
  function canNudgeFrom(st, slot) { const P = st.p[0]; const t = P.shelf[slot]; if (!t || P.nudged || P.bat < 1 || K.sceneKind(st) === 'mud') return false; return K.legal(st).some((x) => x.type === 'nudge' && x.from === slot); }
  function selTargets() {
    if (!sel) return null;
    if (sel.kind === 'nudge') return { slots: K.legal(S).filter((x) => x.type === 'nudge' && x.from === sel.from).map((x) => ({ side: 0, slot: x.to })) };
    const h = S.p[0].hand[sel.i]; if (!h) return null; const c = K.getCard(h.id);
    if (c.type === 'toy') return { slots: K.slotsFor(S, sel.i).map((s) => ({ side: 0, slot: s })) };
    if (c.type === 'gadget') return { slots: K.slotsFor(S, sel.i).map((s) => ({ side: 0, slot: s, lane: s })) };
    if (c.type === 'trick') return { slots: K.targetsFor(S, sel.i).map((t) => (t.lane != null ? { side: 1, slot: t.lane, lane: t.lane } : t)) };
    return { slots: [] };
  }
  function isTgt(T, sd, sl) { return !!T?.slots.some((t) => t.side === sd && t.slot === sl); }

  // ------------------------------------------------------------ render
  function tokHTML(st, sd, sl) {
    const t = st.p[sd].shelf[sl]; if (!t) return `<span class="num">${sl + 1}</span>`;
    if (sd === 1 && K.isHidden(st, 1, sl)) return `<div class="tok hid" data-uid="${t.uid}"></div>`;
    const c = K.toyCard(t); const s = K.SET[c.set] || K.SET.basics;
    const p = K.effPow(st, sd, sl), h = K.effHp(st, sd, sl);
    const kws = Object.keys(t.kw || {}).filter((k) => K.KW[k] && K.KW[k].kind !== 'trigger').slice(0, 3).map((k) => `<span>${esc(K.KW[k].name)}${typeof t.kw[k] === 'number' && K.KW[k].n ? ' ' + t.kw[k] : ''}</span>`).join('');
    return `<div class="tok${t.boxed ? ' boxed' : ''}" data-uid="${t.uid}" style="--fc:${s.color}"><div class="art" data-art="${esc(c.id)}"></div><div class="nm">${esc(c.name)}</div>
      <span class="pw${p > t.pow ? ' up' : p < t.pow ? ' dn' : ''}">${p}</span><span class="hp${t.hp < t.maxHp ? ' dn' : ''}">${h}</span><span class="kws">${kws}</span><span class="sts">${statusChips(t)}</span></div>`;
  }
  function gadHTML(st, sd, l, T) {
    const g = st.p[sd].gad[l]; const tg = isTgt(T, sd, l) && sel?.kind === 'hand' && K.getCard(st.p[0].hand[sel.i]?.id)?.type !== 'toy';
    const lab = g ? `${name(g.id)}${g.n ? ' (' + g.n + ')' : ''}` : '';
    return `<button class="gad${g ? ' on' : ''}${tg ? ' tgt' : ''}" data-act="gad" data-side="${sd}" data-slot="${l}" ${g || tg ? '' : 'tabindex="-1" data-skip="1"'} title="${esc(g ? lab : 'Gadget spot')}">${esc(lab || '\u00b7')}</button>`;
  }
  function stripHTML(st, sd) {
    const P = st.p[sd]; const pct = Math.max(0, Math.min(100, (P.box / P.boxMax) * 100));
    const bats = []; const n = Math.max(P.batMax, P.bat); for (let i = 0; i < n; i++) bats.push(`<i class="${i < P.bat ? 'on' : ''}"></i>`);
    const hand = sd === 1 ? `<span class="backs" title="${P.hand.length} cards in hand">${P.hand.map(() => '<i></i>').join('')}</span>` : '';
    return `<span class="boxm" data-box="${sd}" title="Toybox stuffing: at 0 you lose"><span class="ic"></span>${Math.max(0, P.box)}<span class="bar"><i style="width:${pct}%"></i></span></span>
      <span class="bats" title="Batteries: ${P.bat} to spend">${bats.join('')}</span><span>${P.bat}</span><span class="sp"></span>${hand}
      <span class="pile" title="Cards left in deck">Deck ${P.deck.length}</span><span class="pile" title="Played and defeated cards">Pile ${P.discard.length}</span>`;
  }
  function laneHTML(st) {
    const out = []; const W = st.rules.width;
    if (st.active !== 0 || st.phase !== 'play') { for (let l = 0; l < W; l++) out.push('<span class="lane"></span>'); return out.join(''); }
    let pv = null; try { pv = K.preview(st); } catch (e) { pv = null; }
    for (let l = 0; l < W; l++) {
      const L = pv?.lanes[l]; const t = st.p[0].shelf[l];
      let cls = '', txt = '';
      if (!t) txt = '';
      else if (t.boxed) txt = 'boxed: waits';
      else if (t.frozen) txt = 'frozen: waits';
      else if (L) {
        if (L.box) { cls = 'box'; txt = `\u25b2 Toybox -${L.box}`; }
        else if (L.topple || L.fell) { cls = 'kill'; txt = `\u25b2 ${L.dmg} - topples!`; }
        else if (L.dmg) { cls = 'toy'; txt = `\u25b2 hits for ${L.dmg}`; }
        else if (L.wall) { cls = 'wall'; txt = `\u25b2 wall -${L.wall}`; }
        else txt = 'no hit';
      }
      out.push(`<span class="lane ${cls}">${esc(txt)}</span>`);
    }
    if (pv?.lethal) out[0] = out[0].replace('class="lane', 'class="lane kill" title="This Scuffle wins the game');
    return out.join('');
  }
  function coachText(st) {
    if (!st.rules.coach || st.active !== 0) return '';
    const P = st.p[0];
    if (sel?.kind === 'hand') { const c = K.getCard(P.hand[sel.i]?.id); return c?.type === 'toy' ? 'Pick an empty slot. New Toys arrive Boxed and start attacking next turn.' : c?.type === 'trick' ? 'Pick a target for the Trick.' : 'Pick a lane for the Gadget.'; }
    if (sel?.kind === 'nudge') return 'Nudge: move the Toy one slot sideways (costs 1 Battery, once a turn).';
    if (P.turns <= 1 && !P.played) return 'Each turn you get Batteries equal to your turn number. Play Toys from your hand into empty slots.';
    if (P.shelf.some((t) => t && !t.boxed)) return 'When you end the turn your unboxed Toys attack the slot opposite: a Toy there, or the rival Toybox if it is empty.';
    return 'Spend your Batteries, then End turn to Scuffle.';
  }
  function sideHTML(st) {
    const q = quirk.text && quirkId !== 'none' ? `<div class="rule"><b>House rule:</b> ${esc(quirk.text)}</div>` : '';
    const sk = K.sceneKind(st); const sc = sk && K.SCENES[sk] ? `<div class="rule"><b>Scene - ${esc(K.SCENES[sk].name)}:</b> ${esc(K.SCENES[sk].text)}</div>` : '';
    const ch = coachText(st);
    return `<div class="foe"><span class="face" style="--fb:${hexCss(look.body, setc.color)};--fh:${hexCss(look.hair, '#ddd')}"><i></i><i></i><b></b></span><span><div class="nm">${esc(o.name || 'Rival')}</div><div class="lv">${esc(TIER[tier])} - ${esc(setc.label)}</div></span></div>
      <div class="bubble">${esc(said || '...')}</div>${ch ? `<div class="coach">${esc(ch)}</div>` : ''}${q}${sc}<div class="detail"></div>
      <div class="log">${log.slice(-6).map(([t, w]) => `<div class="${w === 0 ? 'me' : w === 1 ? 'foe' : ''}">${esc(t)}</div>`).join('')}</div>`;
  }
  function render(st = S, opts = {}) {
    if (!ov.isOpen) return;
    const W = st.rules.width; const T = st === S && !busy ? selTargets() : null;
    board.style.setProperty('--w', W);
    const slotRow = (sd) => { const a = []; for (let l = 0; l < W; l++) { const tg = isTgt(T, sd, l); const edge = l === 0 ? ' edge e0' : l === W - 1 ? ' edge e1' : ''; a.push(`<button class="slot${edge}${tg ? ' tgt' + (sd === 1 ? ' foe' : '') : ''}${sel?.kind === 'nudge' && sd === 0 && sel.from === l ? ' tgt' : ''}" data-act="slot" data-side="${sd}" data-slot="${l}" aria-label="${sd ? 'Rival' : 'Your'} slot ${l + 1}">${tokHTML(st, sd, l)}</button>`); } return a.join(''); };
    const gadRow = (sd) => { const a = []; for (let l = 0; l < W; l++) a.push(gadHTML(st, sd, l, T)); return a.join(''); };
    const P = st.p[0]; const mine = st === S && myTurn();
    const mull = mine && !P.mulled && !P.played && P.turns <= 1 && legalHas({ type: 'mull' });
    const ctl = `<span class="ctl">${mull ? `<button class="btn" data-act="mull" title="Shuffle your hand back and draw a new one (once)">Redraw hand</button>` : ''}
      ${sel ? `<button class="btn" data-act="cancel">Cancel</button>` : ''}
      <button class="btn" data-act="speed" title="Playback speed">${esc(SPEEDS[speed].label)}</button>
      <button class="btn go" data-act="end" ${mine ? '' : 'disabled'}>${mine ? 'End turn' : busy ? (st.active === 1 ? 'Rival plays...' : 'Scuffle!') : 'Wait'}</button></span>`;
    const openHand = st.rules.open ? `<span style="font-size:11px;opacity:.9">${st.p[1].hand.map((h) => esc(name(h.id))).join(', ')}</span>` : '';
    board.innerHTML = `<div class="strip">${stripHTML(st, 1)}</div>${openHand ? `<div class="strip">${openHand}</div>` : ''}
      <div class="gads">${gadRow(1)}</div><div class="shelf">${slotRow(1)}</div><div class="lanes">${laneHTML(st)}</div><div class="shelf">${slotRow(0)}</div><div class="gads">${gadRow(0)}</div>
      <div class="strip">${stripHTML(st, 0)}${ctl}</div><div class="hand"></div>`;
    const hand = board.querySelector('.hand');
    P.hand.forEach((h, i) => {
      const c = K.getCard(h.id); if (!c) return; const k = K.costOf(st, 0, i); const ok = mine && K.canPlay(st, i);
      const el = cardEl(c, { tag: 'button', size: 98, cost: k, noFlavour: true });
      el.dataset.act = 'hand'; el.dataset.i = i; if (!ok) el.classList.add('cant'); if (sel?.kind === 'hand' && sel.i === i && st === S) el.classList.add('sel');
      el.setAttribute('aria-label', `${c.name}, cost ${k}${ok ? '' : ', cannot play now'}`);
      hand.appendChild(el);
    });
    for (const a of board.querySelectorAll('[data-art]')) { const c = K.getCard(a.dataset.art); if (!c) continue; const put = (u) => { if (u && a.isConnected) a.innerHTML = `<img alt="" src="${u}">`; }; const u = K.artUrl(c); if (u) put(u); else K.requestArt(c, put); }
    side.innerHTML = sideHTML(st); showDetail(focusInfo);
    setHints(mine);
    if (opts.focus) { const f = board.querySelector(opts.focus); if (f) ov.refocus(f); }
  }
  function setHints(mine) {
    if (over) return ov.setHint([['confirm', 'Done']]);
    if (!mine) return ov.setHint([['confirm', 'Fast-forward'], [['tabPrev', 'tabNext'], 'Speed']]);
    if (sel) return ov.setHint([['#1-' + S.rules.width, sel.kind === 'nudge' ? 'Move to slot' : 'Pick slot / lane'], ['confirm', 'Choose'], ['back', 'Cancel']]);
    ov.setHint([['#1-8', 'Pick a card'], ['confirm', 'Play / select'], ['alt2', 'Nudge'], ['alt1', 'End turn'], ['back', 'Concede'], [['tabPrev', 'tabNext'], 'Speed']]);
  }
  function showDetail(el) {
    focusInfo = el && el.isConnected ? el : focusInfo && focusInfo.isConnected ? focusInfo : null;
    const box = side.querySelector('.detail'); if (!box) return;
    const d = focusInfo?.dataset || {}; let c = null, extra = '';
    if (d.act === 'hand') c = K.getCard(S.p[0].hand[+d.i]?.id);
    else if (d.act === 'slot') { const sd = +d.side, sl = +d.slot; const t = S.p[sd].shelf[sl]; if (t && !(sd === 1 && K.isHidden(S, 1, sl))) { c = K.toyCard(t); extra = statusText(t); } else if (t) extra = 'A hidden Toy: it can\'t be targeted until it attacks.'; }
    else if (d.act === 'gad') { const g = S.p[+d.side].gad[+d.slot]; if (g) c = K.getCard(g.id); }
    if (!c) { box.innerHTML = `<div class="none">${esc(extra || 'Point at any card or Toy to read it here.')}</div>`; return; }
    box.innerHTML = ''; box.appendChild(cardEl(c, { size: 150, tip: false }));
    const kw = tipHTML(c); if (kw || extra) { const k = E('div', 'kw'); k.innerHTML = kw + (extra ? `<div>${esc(extra)}</div>` : ''); box.appendChild(k); }
  }
  function statusText(t) {
    const a = []; if (t.boxed) a.push('Boxed: attacks from next turn.'); for (const k of ['soggy', 'frozen', 'stuck']) if (t[k]) a.push(`${K.STATUSES[k]?.name || k}: ${K.STATUSES[k]?.text || ''}`);
    if (t.burning) a.push(`Burning ${t.burning}: takes 1 at each of its Winds.`); return a.join(' ');
  }

  // ------------------------------------------------------------ event playback
  function evText(ev, st) {
    const who = ev.side === 0 ? 'You' : o.name || 'Rival';
    switch (ev.k) {
      case 'play': return `${who} played ${name(ev.id)}`;
      case 'topple': return `${name(ev.id)} toppled`;
      case 'fall': return `${name(ev.id)} fell off the shelf!`;
      case 'box': return `${ev.side === 0 ? 'Your' : (o.name || 'Rival') + "'s"} Toybox -${ev.n}`;
      case 'scene': return `Scene: ${K.SCENES[ev.kind]?.name || ev.kind}`;
      case 'bounce': return `${name(ev.id)} bounced to hand`;
      case 'mirror': return 'Mirror! The trick bounced back';
      case 'fatigue': return `${who}: empty deck, Toybox -${ev.n}`;
      case 'mull': return `${who} redrew the hand`;
      default: return '';
    }
  }
  function el(sd, sl) { return board.querySelector(`.slot[data-side="${sd}"][data-slot="${sl}"]`); }
  function float(target, text, cls) { if (!target) return; const f = E('span', 'flt ' + (cls || ''), text); target.appendChild(f); setTimeout(() => f.remove(), 950); }
  function fx(ev) {
    const tokAt = (sd, sl) => el(sd, sl)?.querySelector('.tok');
    switch (ev.k) {
      case 'attack': tokAt(ev.side, ev.slot)?.classList.add('lunge' + ev.side); snd('jump', 1.2 + Math.random() * 0.2, 0.35); break;
      case 'dmg': tokAt(ev.side, ev.slot)?.classList.add('flash'); float(el(ev.side, ev.slot), '-' + ev.n, 'dmg'); snd('hit', 1, 0.45); break;
      case 'box': { const b = board.querySelector(`[data-box="${ev.side}"]`); b?.classList.add('hit'); float(b, '-' + ev.n, 'dmg'); snd('hurt', ev.side === 0 ? 0.9 : 1.15, 0.5); break; }
      case 'heal': if (ev.box) float(board.querySelector(`[data-box="${ev.side}"]`), '+' + ev.n, 'heal'); else float(el(ev.side, ev.slot), '+' + ev.n, 'heal'); snd('powerup', 1.3, 0.25); break;
      case 'topple': case 'fall': tokAt(ev.side, ev.slot)?.classList.add('poof'); float(el(ev.side, ev.slot), ev.k === 'fall' ? 'fell off!' : 'toppled!', 'info'); snd('pop', 1, 0.5);
        if (ev.side === 0 && lines.taunt && tauntCd <= 0 && Math.random() < 0.45) { said = lines.taunt; tauntCd = 4; const b = side.querySelector('.bubble'); if (b) b.textContent = said; } break;
      case 'play': if (ev.side === 1) { seen.add(ev.id); const c = K.getCard(ev.id); if (c && dur(ev)) { const sp = E('div', 'spot'); sp.appendChild(cardEl(c, { size: 150, tip: false })); board.appendChild(sp); setTimeout(() => sp.remove(), 1100 * SPEEDS[speed].k); } } snd('card', 1, 0.4); break;
      case 'spawn': case 'move': { const t = ev.k === 'move' ? tokAt(ev.side, ev.to) : tokAt(ev.side, ev.slot); t?.classList.add('arrive'); if (ev.k === 'move' && ev.why === 'shove') snd('bump', 1, 0.4); break; }
      case 'block': case 'lucky': case 'pop': float(el(ev.side, ev.slot), ev.k === 'block' ? 'blocked' : ev.k === 'lucky' ? (ev.saved ? 'lucky!' : '') : 'pop!', 'info'); break;
      case 'buff': if (ev.pow || ev.hp) float(el(ev.side, ev.slot), `+${ev.pow | 0}/+${ev.hp | 0}`, 'heal'); else if (ev.kw && K.KW[ev.kw]) float(el(ev.side, ev.slot), K.KW[ev.kw].name, 'info'); break;
      case 'status': float(el(ev.side, ev.slot), K.STATUSES[ev.st]?.name || ev.st, 'info'); break;
      case 'zap': if (ev.slot >= 0) float(el(ev.side, ev.slot), 'zap', 'info'); snd('zap', 1, 0.35); break;
      case 'turn': { const b = E('div', 'banner', ev.side === 0 ? `Your turn ${ev.turn}` : `${o.name || 'Rival'}'s turn`); if (dur(ev)) { board.appendChild(b); setTimeout(() => b.remove(), 1000); } if (tauntCd > 0) tauntCd--; break; }
      case 'scene': snd('star', 1, 0.4); break;
      default: break;
    }
  }
  // run one engine action with snapshots, then play them back
  async function act(a) {
    const frames = [];
    K.setEventHook((ev, st) => { frames.push({ ev, snap: BASE_MS[ev.k] ? K.clone(st) : null }); });
    try { K.apply(S, a); } finally { K.setEventHook(null); }
    for (const f of frames) { const t = evText(f.ev); if (t) addLog(t, f.ev.side); if (f.ev.k === 'play' && f.ev.side === 1) seen.add(f.ev.id); }
    await playback(frames);
  }
  async function playback(frames) {
    for (const f of frames) {
      if (!ov.isOpen) return;
      const d = dur(f.ev); if (!d || !f.snap) continue;
      render(f.snap); fx(f.ev); await wait(d);
    }
  }
  async function runAi() {
    if (over || S.active !== 1 || S.phase !== 'play') return;
    busy = true; ff = false; render();
    await wait(SPEEDS[speed].k ? 450 * SPEEDS[speed].k : 0);
    let guard = 0;
    while (ov.isOpen && S.active === 1 && S.phase === 'play' && guard++ < 40) {
      let seq = [];
      try { seq = K.think(S, tier, { budgetMs: tier >= 3 ? 260 : 160 }); } catch (e) { console.error('[scuffle ai]', e); seq = [{ type: 'end' }]; }
      if (!seq.length) seq = [{ type: 'end' }];
      for (const a of seq) {
        if (!ov.isOpen || S.active !== 1 || S.phase !== 'play') break;
        const before = S.acts; await act(a);
        if (a.type !== 'end' && SPEEDS[speed].k && !ff) await wait(180 * SPEEDS[speed].k);
        if (S.acts === before) break;
      }
      if (S.active === 1 && S.phase === 'play' && guard > 2) await act({ type: 'end' });
    }
    busy = false; ff = false;
    afterMove();
  }
  function afterMove() {
    if (!ov.isOpen) return;
    if (S.phase === 'over') return finish();
    if (S.active === 1) { runAi(); return; }
    sel = null; render(S, { focus: firstPlayable() });
  }
  function firstPlayable() { const i = S.p[0].hand.findIndex((_, j) => K.canPlay(S, j)); return i >= 0 ? `[data-act="hand"][data-i="${i}"]` : '[data-act="end"]'; }

  // ------------------------------------------------------------ player input
  async function doAct(a) { if (!myTurn()) return; sel = null; busy = true; ff = false; await act(a); busy = false; afterMove(); }
  function pickHand(i) {
    if (!myTurn()) return;
    const h = S.p[0].hand[i]; if (!h) return;
    if (sel?.kind === 'hand' && sel.i === i) { sel = null; render(); return; }
    if (!K.canPlay(S, i)) { snd('error', 1, 0.3); const c = K.getCard(h.id); toastIn(K.costOf(S, 0, i) > S.p[0].bat ? 'Not enough Batteries' : c?.type === 'toy' ? 'No empty slot' : 'No target'); return; }
    const c = K.getCard(h.id);
    const needs = c.type === 'toy' || c.type === 'gadget' || (c.type === 'trick' && c.tgt && c.tgt !== 'none');
    if (!needs) { doAct({ type: 'play', i }); return; }
    sel = { kind: 'hand', i }; snd('ui', 1.1, 0.3);
    const T = selTargets(); const f = T?.slots[0]; render(S, { focus: f ? (c.type === 'gadget' ? `.slot[data-side="0"][data-slot="${f.slot}"]` : `.slot[data-side="${f.side}"][data-slot="${f.slot}"]`) : null });
  }
  function pickSlot(sd, sl, viaGadget) {
    if (!myTurn()) return;
    if (!sel) {
      if (sd === 0 && canNudgeFrom(S, sl)) { sel = { kind: 'nudge', from: sl }; const to = K.legal(S).find((x) => x.type === 'nudge' && x.from === sl)?.to; render(S, { focus: to != null ? `.slot[data-side="0"][data-slot="${to}"]` : null }); }
      return;
    }
    if (sel.kind === 'nudge') { if (sd === 0 && K.legal(S).some((x) => x.type === 'nudge' && x.from === sel.from && x.to === sl)) doAct({ type: 'nudge', from: sel.from, to: sl }); else if (sd === 0 && sl === sel.from) { sel = null; render(); } return; }
    const i = sel.i; const c = K.getCard(S.p[0].hand[i]?.id); if (!c) { sel = null; render(); return; }
    if (c.type === 'toy') { if (sd === 0 && K.slotsFor(S, i).includes(sl)) doAct({ type: 'play', i, slot: sl }); return; }
    if (c.type === 'gadget') { if (sd === 0 && K.slotsFor(S, i).includes(sl)) doAct({ type: 'play', i, slot: sl }); return; }
    if (c.type === 'trick') {
      const ts = K.targetsFor(S, i);
      const hit = ts.find((t) => t.lane == null && t.side === sd && t.slot === sl) || (sd === 1 && ts.find((t) => t.lane === sl));
      if (hit) doAct({ type: 'play', i, tgt: hit.lane != null ? { lane: hit.lane } : { side: hit.side, slot: hit.slot } });
    }
  }
  function pickLane(n) {
    if (!sel) return;
    if (sel.kind === 'nudge') return pickSlot(0, n);
    const c = K.getCard(S.p[0].hand[sel.i]?.id); if (!c) return;
    if (c.type === 'trick') { const ts = K.targetsFor(S, sel.i); const t = ts.find((x) => x.lane === n) || ts.find((x) => x.side === 1 && x.slot === n) || ts.find((x) => x.side === 0 && x.slot === n); if (t) pickSlot(t.lane != null ? 1 : t.side, t.lane != null ? t.lane : t.slot); return; }
    pickSlot(0, n);
  }
  function toastIn(t) { float(board.querySelector('.hand') || board, t, 'info'); }
  function back() {
    if (over) return ov.close(res);
    if (asking) { closeAsk(); return; }
    if (busy) { ff = true; return; }
    if (sel) { sel = null; render(); return; }
    ask('concede');
  }
  function key(e, down) {
    if (!down) return false;
    const code = e.code;
    if (asking || over) return false;
    if (busy) { if (confirmCodes.has(code)) { ff = true; return true; } return false; }
    const m = /^(Digit|Numpad)([1-9])$/.exec(code);
    if (m && !e.repeat) { const n = +m[2] - 1; if (sel) pickLane(n); else pickHand(n); return true; }
    if (alt1.has(code) && !e.repeat) { if (myTurn()) doAct({ type: 'end' }); return true; }
    if (alt2.has(code) && !e.repeat) {
      const d = ov.nav?.current?.dataset; if (d?.act === 'slot' && +d.side === 0) pickSlot(0, +d.slot);
      else { const from = S.p[0].shelf.findIndex((_, s) => canNudgeFrom(S, s)); if (from >= 0) pickSlot(0, from); }
      return true;
    }
    return false;
  }
  board.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]'); if (!b || !board.contains(b)) return;
    if (asking) return;
    const a = b.dataset.act;
    if (a === 'hand') pickHand(+b.dataset.i);
    else if (a === 'slot') pickSlot(+b.dataset.side, +b.dataset.slot);
    else if (a === 'gad') { const sd = +b.dataset.side, l = +b.dataset.slot; if (sel?.kind === 'hand') { const c = K.getCard(S.p[0].hand[sel.i]?.id); if (c?.type === 'gadget' && sd === 0) pickSlot(0, l); else if (c?.type === 'trick') pickLane(l); } }
    else if (a === 'end') { if (myTurn()) doAct({ type: 'end' }); }
    else if (a === 'mull') doAct({ type: 'mull' });
    else if (a === 'cancel') { sel = null; render(); }
    else if (a === 'speed') { speed = (speed + 1) % SPEEDS.length; render(); }
  });
  board.addEventListener('mouseover', (e) => { const b = e.target.closest('[data-act]'); if (b && b !== focusInfo) showDetail(b); });

  // ------------------------------------------------------------ dialogs (concede, result)
  let askEl = null;
  function closeAsk() { askEl?.remove(); askEl = null; asking = null; render(); }
  function ask(kind) {
    asking = kind; askEl?.remove(); askEl = E('div', 'ask');
    askEl.innerHTML = `<h3>Concede?</h3><p>The duel counts as a loss and you get no reward.</p><div class="row"><button class="btn hot" data-a="yes">Concede</button><button class="btn go" data-a="no">Keep playing</button></div>`;
    askEl.querySelector('[data-a="yes"]').onclick = () => { asking = null; ov.close(); };
    askEl.querySelector('[data-a="no"]').onclick = () => closeAsk();
    board.appendChild(askEl); ov.refocus(askEl.querySelector('[data-a="no"]')); ov.setHint([['confirm', 'Choose'], ['back', 'Keep playing']]);
  }
  function finish() {
    if (over) return; over = true; busy = false; sel = null;
    const won = S.winner === 0;
    res = { winner: S.winner, conceded: false, seen: [...seen], turns: S.p[0].turns };
    finishCb(res); // the service records the duel and fills res.reward
    said = (won ? lines.lose : lines.win) || (won ? 'Good game!' : 'Better luck next time!');
    render();
    snd(won ? 'win' : 'lose', 1, 0.6);
    askEl?.remove(); askEl = E('div', 'ask ' + (won ? 'win' : 'lose'));
    const rw = res.reward || {};
    const pills = [rw.pack ? `<span class="pill">New pack: ${esc(K.packLabel(rw.pack))}</span>` : '', rw.lint ? `<span class="pill">+${rw.lint} Lint</span>` : ''].join('');
    askEl.innerHTML = `<h3>${won ? 'You win!' : `${esc(o.name || 'Rival')} wins`}</h3><p>"${esc(said)}"</p>${pills ? `<div class="row">${pills}</div>` : ''}
      <p style="font-size:12px">${S.p[0].turns} turns - Toybox ${Math.max(0, S.p[0].box)} vs ${Math.max(0, S.p[1].box)}</p><div class="row"><button class="btn go" data-a="done">Done</button></div>`;
    askEl.querySelector('[data-a="done"]').onclick = () => ov.close(res);
    board.appendChild(askEl); ov.refocus(askEl.querySelector('[data-a="done"]')); ov.setHint([['confirm', 'Done']]);
    ov.subEl.textContent = won ? 'Victory!' : 'Defeat';
  }

  // ------------------------------------------------------------ start
  addLog(`${S.first === 0 ? 'You go' : (o.name || 'Rival') + ' goes'} first`, null);
  render(S, { focus: firstPlayable() });
  if (S.active === 1) setTimeout(() => runAi(), 700);
  const api = { ov, get S() { return S; }, act: (a) => doAct(a), pickHand, pickSlot, pickLane, close: () => ov.close(res), get busy() { return busy; }, get over() { return over; }, set speed(v) { speed = v; } };
  try { globalThis.__tbScuffle = api; } catch (e) {}
  return api;
}
