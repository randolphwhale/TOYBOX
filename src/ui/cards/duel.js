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
import { units } from '../handheld/mirror.js';
import { overlay } from './overlay.js';
import { cardEl, E, esc, statusChips, tipHTML } from './style.js';
import { K } from './lib.js';
import { menuCodes } from '../hud/menunav.js';

const CSS = `
/* laid out in units (12u), drawn by handheld/mirror.js: --hh names what stands behind an element */
.scx .scx-pn:has(.scd){grid-template-rows:0 minmax(0,1fr) auto} .scx .scx-pn:has(.scd) .scx-hd{position:relative;height:0;padding:0;--hh:none;z-index:4} .scx .scx-pn:has(.scd) .scx-hd>:not(.scx-x){display:none!important} .scx .scx-pn:has(.scd) .scx-x{position:absolute;right:3u;top:4u;z-index:5}
.scd{flex:1;display:grid;grid-template-columns:138u minmax(0,1fr);gap:8u;min-height:0} .scd .side{display:flex;flex-direction:column;gap:3u;min-height:0;overflow:hidden} .scd .foe{display:flex;gap:7u;align-items:center} .scd .side>*{flex-shrink:0}
.scd .face{position:relative;width:34u;height:34u;flex:none;--hh:badge var(--fb,#9b6bff)} .scd .face i{position:absolute;top:14u;width:4u;height:6u;--hh:plain ink 2} .scd .face i:first-child{left:11u} .scd .face i+i{left:20u} .scd .face b{position:absolute;left:13u;top:23u;width:9u;height:3u;--hh:plain ink 1} .scd .foe .nm{font-weight:800;font-size:16u} .scd .foe .lv{font-size:13u;color:#8f6d5b}
.scd .bubble{padding:4u 8u 7u;font-size:14u;line-height:1.05;--hh:card #fffaf0 paper 7} .scd .rule{padding:3u 7u 6u;font-size:12.5u;line-height:1.05;--hh:card #ffe3ee paper 6} .scd .rule b{font-weight:400;color:#8a3fb8} .scd .coach{padding:4u 7u 7u;font-size:13u;line-height:1.05;--hh:card #ffe8a8 paper 6}
.scd .detail{flex:1 1 0 !important;min-height:0;display:flex;flex-direction:column;align-items:center;gap:4u;overflow:hidden} .scd .detail .kw{font-size:12.5u;line-height:1.05;color:#8f6d5b;align-self:stretch} .scd .detail .kw b{color:#8a3fb8;font-weight:400} .scd .detail .none{font-size:14u;line-height:1.1;color:#8f6d5b;text-align:center;margin-top:12u} .scd .log{display:none}
.scd .board{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:space-between;gap:2u;padding:6u 8u;min-height:0;overflow:hidden;--hh:patch var(--m1,#3f9a6a) dots 10} .scd .strip{display:flex;align-items:center;gap:9u;width:100%;padding-right:20u;color:#fff;font-size:15u;min-height:18u} .scd .strip *{--hh-text:bare} .scd .strip .sp{flex:1}
.scd .boxm{display:flex;align-items:center;gap:5u} .scd .boxm .ic{width:18u;height:17u;--hh:icon heart} .scd .boxm .bar{width:62u;height:10u;--hh:sunk #ecd8ae 5} .scd .boxm .bar i{display:block;height:100%;min-width:8u;transition:width .3s;--hh:plain red 5} .scd .boxm.hit{animation:scdShake .3s} @keyframes scdShake{0%,100%{transform:none}25%{transform:translateX(-4u)}75%{transform:translateX(4u)}}
.scd .bats{display:flex;gap:2u;align-items:center} .scd .bats i{width:9u;height:14u;--hh:sunk #2f6a4a 3} .scd .bats i.on{--hh:btn gold 3} .scd .pile{font-size:14u} .scd .backs{display:flex} .scd .backs i{width:12u;height:16u;margin-left:-4u;--hh:btn #9b6bff 3}
.scd .gads,.scd .shelf,.scd .lanes{display:grid;grid-template-columns:repeat(var(--w,4),80u);gap:5u;align-self:flex-start} .scd .gad{height:14u;color:#fff;font-size:12u;white-space:nowrap;overflow:hidden;--hh-text:none} .scd .gad.on{height:15u;color:#5b3a2b;--hh:btn #f3dfb6 4;--hh-text:plain} .scd .gad.tb-navfocus{--hh:sunk #ffe8a8 4 | chosen gold 4}
.scd .slot{position:relative;height:58u;--hh:sunk #3c8c60 8} .scd .slot .num{position:absolute;left:0;right:0;top:20u;text-align:center;font-size:20u;color:#8fd0a8} .scd .slot.tgt{--hh:sunk #ffe8a8 8} .scd .slot.tgt.foe{--hh:sunk #ffc8c0 8} .scd .slot.tb-navfocus{--hh:sunk #3c8c60 8 | chosen gold 8}
.scd .tok{position:absolute;inset:1u;padding:3u 3u 6u;display:flex;flex-direction:column;--hh:btn var(--fc) 7} .scd .tok .art{position:relative;flex:1;min-height:0;--hh:plain #fff6e0 4} .scd .tok .art img{position:absolute;inset:0;height:100%;width:100%;object-fit:contain} .scd .tok .nm{display:none} .scd .tgt .tok,.scd .slot.tb-navfocus .tok{--hh:btn var(--fc) 7 | chosen gold 7} .scd .tgt.foe .tok{--hh:btn var(--fc) 7 | chosen red 7}
.scd .tok .pw,.scd .tok .hp{position:absolute;bottom:0;width:20u;height:20u;display:grid;place-items:center;font-size:15u;font-weight:800;color:#fff;--hh:badge orange;--hh-text:rim orange} .scd .tok .pw{left:-1u} .scd .tok .hp{right:-1u;--hh:badge red;--hh-text:rim red} .scd .tok .pw.up{--hh:badge leaf;--hh-text:rim leaf} .scd .tok .pw.dn{--hh:badge #8f7f9c} .scd .tok .hp.dn{--hh:badge #a02030}
.scd .tok .kws{position:absolute;right:2u;top:1u;display:flex;flex-direction:column;gap:1u;align-items:flex-end} .scd .tok .kws span,.scd .st{font-size:11u;padding:1u 4u 2u;color:#5b3a2b;--hh:plain #fffaf0 3} .scd .tok .sts{position:absolute;left:2u;top:1u;display:flex;flex-direction:column;gap:1u} .scd .st-burning{color:#fff;--hh:plain orange 3} .scd .st-frozen{--hh:plain #9ee8ff 3} .scd .st-soggy{color:#fff;--hh:plain #5fa8ff 3} .scd .st-stuck{--hh:plain #d8b0ff 3} .scd .st-bubble{--hh:plain #c8f4ff 3}
.scd .tok.boxed{--hh:btn #d8a868 7} .scd .tok.boxed .art{opacity:.55} .scd .tok.hid{--hh:patch #7a62c9 stars 7}
.scd .tok.lunge0{animation:scdL0 .35s ease-out} .scd .tok.lunge1{animation:scdL1 .35s ease-out} @keyframes scdL0{40%{transform:translateY(-18u)}} @keyframes scdL1{40%{transform:translateY(18u)}} .scd .tok.poof{animation:scdPoof .4s ease-in forwards} @keyframes scdPoof{to{transform:translateY(12u);opacity:0}} .scd .tok.arrive{animation:scdArrive .3s ease-out} @keyframes scdArrive{from{transform:translateY(-16u);opacity:0}} .scd .tok.flash{animation:scdFlash .3s} @keyframes scdFlash{50%{opacity:.4}}
.scd .flt{position:absolute;z-index:5;left:50%;top:40%;transform:translate(-50%,-50%);font-weight:800;font-size:22u;color:#fff;pointer-events:none;animation:scdFlt .9s ease-out forwards;white-space:nowrap;--hh-text:bare} .scd .flt.dmg{color:#ffb3a8} .scd .flt.heal{color:#b9f08a} .scd .flt.info{font-size:15u;color:#ffe08a} @keyframes scdFlt{from{transform:translate(-50%,-20%)}20%{transform:translate(-50%,-70%)}to{transform:translate(-50%,-150%);opacity:0}}
.scd .lane{height:15u;display:flex;align-items:center;justify-content:center;gap:3u;font-size:13u;color:#fff;white-space:nowrap;overflow:hidden;--hh-text:bare} .scd .lane *{--hh-text:bare} .scd .lane.box{color:#ffb3a8} .scd .lane.toy{color:#ffe08a} .scd .lane.kill{color:#ff9aa8}
.scd .hand{display:flex;gap:5u;align-items:flex-end;justify-content:center;min-height:72u;width:100%} .scd .ctl{position:absolute;right:7u;top:50%;transform:translateY(-50%);display:flex;flex-direction:column;gap:5u;align-items:stretch} .scd .ctl .btn{--hh-text:plain}
.scd .banner{position:absolute;left:0;right:0;top:42%;z-index:8;text-align:center;font-weight:800;font-size:30u;color:#fff;pointer-events:none;animation:scdBan 1s ease-out forwards;--hh-text:bare} @keyframes scdBan{from{transform:translateY(-14u);opacity:0}20%{transform:none;opacity:1}75%{opacity:1}to{opacity:0}} .scd .spot{position:absolute;z-index:7;left:50%;top:50%;transform:translate(-50%,-50%);pointer-events:none;animation:scdSpot 1.1s ease-out forwards} @keyframes scdSpot{from{transform:translate(-50%,-30%);opacity:0}15%{transform:translate(-50%,-50%);opacity:1}80%{opacity:1}to{opacity:0}}
.scd .ask{position:absolute;z-index:9;left:50%;top:50%;transform:translate(-50%,-50%);padding:15u 24u 16u;display:flex;flex-direction:column;align-items:center;gap:8u;text-align:center;width:max-content;max-width:min(330u,96%);--hh:sheet pink hearts 0} .scd .ask h3{margin:0;font-size:25u;font-weight:800} .scd .ask p{margin:0;font-size:15u !important;line-height:1.1;color:#8f6d5b} .scd .ask .row{display:flex;gap:7u;flex-wrap:wrap;justify-content:center} .scd .ask .pill{padding:3u 9u 6u;font-size:15u;--hh:card #ffe8a8 paper 6} .scd .ask.win h3{color:#d1335b} .scd .ask.lose h3{color:#6a5aa8}
`;
function ensureCss() { if (document.getElementById('scd-css')) return; const s = document.createElement('style'); s.id = 'scd-css'; s.textContent = units(CSS); document.head.appendChild(s); }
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
    onKey: (e, down) => key(e, down), onMove: (el) => showDetail(el), onDispose: () => { K.setEventHook(null); },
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
    const ctl = `<span class="ctl">${mull ? `<button class="btn" data-act="mull" title="Shuffle your hand back and draw a new one (once)">Redraw</button>` : ''}
      ${sel ? `<button class="btn" data-act="cancel">Cancel</button>` : ''}
      <button class="btn" data-act="speed" title="Playback speed">${esc(SPEEDS[speed].label)}</button>
      <button class="btn go" data-act="end" ${mine ? '' : 'disabled'}>${mine ? 'End turn' : busy ? (st.active === 1 ? 'Rival plays...' : 'Scuffle!') : 'Wait'}</button></span>`;
    const openHand = st.rules.open ? `<span class="open">${st.p[1].hand.map((h) => esc(name(h.id))).join(', ')}</span>` : '';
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
    side.innerHTML = sideHTML(st); showDetail(focusInfo); requestAnimationFrame(() => { if (ov.isOpen !== false && side.isConnected) showDetail(focusInfo); });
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
    focusInfo = el && el.isConnected ? el : focusInfo && focusInfo.isConnected ? focusInfo : ov.root.querySelector('.tb-navfocus[data-act]');
    const box = side.querySelector('.detail'); if (!box) return;
    const d = focusInfo?.dataset || {}; let c = null, extra = '';
    if (d.act === 'hand') c = K.getCard(S.p[0].hand[+d.i]?.id);
    else if (d.act === 'slot') { const sd = +d.side, sl = +d.slot; const t = S.p[sd].shelf[sl]; if (t && !(sd === 1 && K.isHidden(S, 1, sl))) { c = K.toyCard(t); extra = statusText(t); } else if (t) extra = 'A hidden Toy: it can\'t be targeted until it attacks.'; }
    else if (d.act === 'gad') { const g = S.p[+d.side].gad[+d.slot]; if (g) c = K.getCard(g.id); }
    if (!c) { box.innerHTML = `<div class="none">${esc(extra || 'Point at any card or Toy to read it here.')}</div>`; return; }
    box.innerHTML = ''; box.appendChild(cardEl(c, { size: 204 }));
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
      <p>${S.p[0].turns} turns · ${Math.max(0, S.p[0].box)} to ${Math.max(0, S.p[1].box)}</p><div class="row"><button class="btn go" data-a="done">Done</button></div>`;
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
