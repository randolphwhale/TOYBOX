// W3-06 Cards UI: the Binder (design 2.5): one spread per set (Shelf Basics + 16 worlds), 9 pockets a page, unowned cards as grey
// silhouettes with their set number, set completion meter with its three rewards, filters, card detail with Stitch (craft from Lint) and
// Shred; the Deck builder (8 decks, 20 cards, curve, legality in plain words, Auto-finish, text deck codes); the Packs shelf.
// openBinder({ctx, store, service, tab:'sets'|'decks'|'packs', set, readOnly, inPlay, onClose}) -> overlay
import { units } from '../handheld/mirror.js';
import { overlay } from './overlay.js';
import { cardEl, E, esc, tipHTML } from './style.js';
import { K } from './lib.js';
import { openPackUI } from './packs.js';
import { openStarterPicker } from './shop.js';

const CSS = `
/* laid out in units (12u), drawn by handheld/mirror.js: --hh names what stands behind an element */
.scb{flex:1;display:grid;grid-template-columns:128u minmax(0,1fr) 138u;gap:9u;min-height:0;min-width:0;padding-top:7u} .scx.tight .scb{grid-template-columns:100u minmax(0,1fr) 128u}
.scb .side{overflow:auto;display:flex;flex-direction:column;gap:3u;padding:1u 12u 2u 1u} .scb .side h4{margin:5u 2u 2u;font-size:14u;font-weight:400;color:#8f6d5b} .scb .side>*,.scb .det>*{flex-shrink:0;max-width:100%}
.scb .setb{display:grid;grid-template-columns:18u 1fr auto;align-items:center;gap:4u;padding:3u 6u 6u 4u !important;font-size:14u;text-align:left;--hh:card #fffaf0 paper 6} .scb .setb span{white-space:nowrap;overflow:hidden} .scb .setb i{width:18u;height:18u;display:grid;place-items:center;font-style:normal;font-size:11u;color:#fff;--hh:badge var(--sc,gold);--hh-text:rim var(--sc)} .scb .setb small{font-size:13u;color:#8f6d5b} .scb .setb .bar{display:none} .scb .setb.on{--hh:card #ffe8a8 paper 6} .scb .setb.done small{color:#2c7a2a} .scb .setb.tb-navfocus{--hh:card #ffe8a8 paper 6 | chosen gold 6}
.scb .flt{display:flex;flex-wrap:wrap;gap:3u} .scb .flt button{padding:2u 7u 5u;font-size:13u;--hh:btn #f3dfb6 6} .scb .flt button.on{color:#fff;--hh:btn pink 6} .scb .flt button.tb-navfocus{--hh:btn #f3dfb6 6 | chosen gold 6} .scb .flt button.on.tb-navfocus{--hh:btn pink 6 | chosen gold 6}
.scb .mid{min-width:0;display:flex;flex-direction:column;min-height:0;gap:5u} .scb .meter{display:flex;align-items:center;gap:7u;font-size:15u;white-space:nowrap} .scb .meter .track{position:relative;flex:1;height:10u;--hh:sunk #ecd8ae 5} .scb .meter .track b{position:absolute;left:0;top:0;bottom:0;min-width:9u;--hh:plain var(--sc) 5} .scb .meter .track u{position:absolute;top:-2u;width:4u;height:14u;--hh:plain #a48a78 2} .scb .meter .track u.got{--hh:plain leaf 2} .scb .meter .track u span{display:none}
.scb .spread{flex:1;display:grid;overflow:auto;grid-template-columns:1fr;gap:5u;min-height:0;padding:3u 13u 3u 3u} .scb .page{display:grid;grid-template-columns:repeat(auto-fill,minmax(52u,1fr));grid-auto-rows:max-content;gap:5u;place-items:center} .scb .pocket{display:grid;place-items:center;padding:3u !important;--hh:sunk #f6e6c4 6} .scb .pocket .ghost{width:48u;height:67u;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3u;color:#b79a80;font-size:13u;text-align:center} .scb .pocket .ghost span{font-size:13u !important} .scb .pocket.tb-navfocus{--hh:sunk #f6e6c4 6 | chosen gold 6}
.scb .nav{display:flex;align-items:center;justify-content:center;gap:10u;font-size:14u;color:#8f6d5b} .scb .det{overflow:auto;display:flex;flex-direction:column;gap:5u;align-items:center;padding:2u 12u 2u 2u} .scb .det .info{width:100%;font-size:13u;line-height:1.08;color:#8f6d5b} .scb .det .info b{color:#5b3a2b;font-weight:400} .scb .det .row{display:flex;gap:4u;flex-wrap:wrap;justify-content:center} .scb .det .kw{width:100%;font-size:13u;line-height:1.05;padding:5u 7u 8u;--hh:card #ffe3ee paper 6} .scb .det .kw b{color:#8a3fb8;font-weight:400}
.scb .grid{flex:1;display:grid;grid-template-columns:repeat(auto-fill,minmax(52u,1fr));grid-auto-rows:min-content;gap:6u;overflow:auto;padding:4u 14u 5u 4u;align-content:start;justify-items:center} .scb .grid button{position:relative} .scb .grid button>span{position:absolute;left:3u !important;right:3u;bottom:auto !important;top:24u;font-size:12u !important;text-align:center;color:#fff;background:none !important;padding:2u 0 4u !important;--hh:btn pink 5}
.scb .deckl{flex-shrink:0;width:100%;display:flex;flex-direction:column;gap:2u} .scb .deckl button{display:grid;grid-template-columns:18u 1fr auto;gap:4u;align-items:center;padding:2u 6u 4u 3u !important;font-size:13u;text-align:left;--hh:card #fffaf0 paper 5} .scb .deckl button span{white-space:nowrap;overflow:hidden} .scb .deckl button i{font-style:normal;width:17u;height:17u;display:grid;place-items:center;font-size:12u;--hh:badge gold} .scb .deckl button.tb-navfocus{--hh:card #ffe8a8 paper 5 | chosen gold 5}
.scb .curve{display:flex;align-items:flex-end;gap:2u;height:34u;width:100%;padding:0 3u;margin-bottom:13u} .scb .curve div{flex:1;position:relative;min-height:2u;--hh:plain pink 2} .scb .curve div span{position:absolute;bottom:-14u;left:0;right:0;text-align:center;font-size:12u;color:#8f6d5b}
.scb .why{width:100%;font-size:13u;line-height:1.05;color:#c4283f} .scb .why.ok{color:#2c7a2a} .scb .decks{display:flex;flex-direction:column;gap:3u} .scb input.code{width:100%;border:0;padding:4u 6u;height:23u;font-size:14u} .scb .note{font-size:14u;line-height:1.1;color:#8f6d5b}
`;
function ensureCss() { if (document.getElementById('scb-css')) return; const s = document.createElement('style'); s.id = 'scb-css'; s.textContent = units(CSS); document.head.appendChild(s); }
const TYPE_F = [['all', 'All'], ['toy', 'Toys'], ['trick', 'Tricks'], ['gadget', 'Gadgets'], ['scene', 'Scenes']];
const OWN_F = [['all', 'All'], ['own', 'Owned'], ['miss', 'Missing'], ['foil', 'Foil'], ['craft', 'Can stitch']];

export function openBinder(o = {}) {
  ensureCss();
  const store = o.store; const ctx = o.ctx;
  const snd = (n, p = 1) => { try { ctx?.audio?.play?.(n, { pitch: p, volume: 0.5 }); } catch (e) {} };
  let tab = o.tab || 'sets', set = o.set && K.SET[o.set] ? o.set : 'basics', page = 0, typeF = 'all', ownF = 'all', rarF = 'all', focusId = null;
  let deckI = Math.max(0, store.data.deck | 0), draft = null, dPage = 0, dFilter = 'all';
  let baseline = null;
  const TABS = [['sets', 'Binder'], ['decks', 'Decks'], ['packs', 'Packs']];
  const ov = overlay({ id: 'binder', title: 'Card Binder', sub: '', c1: '#7a4bd8', c2: '#ff5fa8', inPlay: o.inPlay, onClose: o.onClose,
    selector: '.scb button:not([disabled]), .scb input, .scx-hd button',
    onTab: (d) => { if (tab === 'sets') { page += d; if (page < 0) { prevSet(); return; } if (page >= pages()) { nextSet(); return; } render(); } else if (tab === 'decks') { dPage = Math.max(0, dPage + d); render(); } },
    onMove: (el) => { const id = el?.dataset?.cid; if (id && id !== focusId) { focusId = id; renderDetail(); } },
    onKey(e, down) { if (!down || e.repeat) return false; if (e.code === 'PageDown' || e.code === 'BracketRight') { cycleTab(1); return true; } if (e.code === 'PageUp' || e.code === 'BracketLeft') { cycleTab(-1); return true; } return false; } });
  const tabsEl = E('div', 'tabs'); ov.pills.appendChild(tabsEl);
  const lintEl = E('span', 'pill'); const ownEl = E('span', 'pill'); ov.pills.append(ownEl, lintEl);
  const root = E('div', 'scb'); ov.body.appendChild(root);
  const side = E('div', 'side'), mid = E('div', 'mid'), det = E('div', 'det'); root.append(side, mid, det);
  const cycleTab = (d) => { const i = TABS.findIndex((t) => t[0] === tab); tab = TABS[(i + d + TABS.length) % TABS.length][0]; if (tab === 'packs') { openPacks(); return; } render(); };
  const off = store.onChange(() => { if (ov.isOpen) { updPills(); } });
  const _close = ov.close; ov.close = (r) => { off(); _close(r); };
  function updPills() { lintEl.textContent = `Lint ${store.data.lint}`; ownEl.textContent = `${store.uniqueOwned()} / ${K.allCards().length} cards`; }
  function renderTabs() {
    tabsEl.innerHTML = '';
    for (const [id, label] of TABS) { const b = E('button', 'tab' + (tab === id ? ' on' : ''), label + (id === 'packs' && store.packTotal() ? ` (${store.packTotal()})` : '')); b.onclick = () => { if (id === 'packs') { openPacks(); return; } tab = id; render(); }; tabsEl.appendChild(b); }
  }
  function openPacks() {
    const lines = K.packLines().filter((l) => store.packCount(l.id) > 0);
    tab = 'sets';
    ov.root.style.display = 'none';
    openPackUI({ ctx, store, line: lines[0]?.id || 'basics', inPlay: false, onOpened: (pulls) => { o.service?.emit?.('packOpened', { name: lines[0]?.id, pulls }); for (const p of pulls) { if (p.isNew) o.service?.emit?.('cardGot', { name: p.id, id: p.id }); for (const r of p.rewards || []) { o.service?.emit?.('reward', r); if (r.kind === 'master') o.service?.emit?.('setComplete', { name: r.set, set: r.set }); } } },
      onClose: () => { ov.root.style.display = ''; render(); } });
  }
  // ---------------------------------------------------------------- sets
  const filtered = () => K.cardsOfSet(set).filter((c) => (typeF === 'all' || c.type === typeF) && (rarF === 'all' || c.rarity === rarF) &&
    (ownF === 'all' || (ownF === 'own' && store.owns(c.id)) || (ownF === 'miss' && !store.owns(c.id)) || (ownF === 'foil' && store.foils(c.id)) || (ownF === 'craft' && !store.owns(c.id) && store.seen(c.id))));
  const pages = () => Math.max(1, Math.ceil(filtered().length / 18));
  const setOrder = K.SETS.map((s) => s.id);
  const nextSet = () => { set = setOrder[(setOrder.indexOf(set) + 1) % setOrder.length]; page = 0; render(); };
  const prevSet = () => { set = setOrder[(setOrder.indexOf(set) - 1 + setOrder.length) % setOrder.length]; page = Math.max(0, pages() - 1); render(); };
  function renderSide() {
    side.innerHTML = '';
    if (tab === 'sets') {
      side.insertAdjacentHTML('beforeend', '<h4>Sets</h4>');
      for (const s of K.SETS) {
        const pr = store.setProgress(s.id); const b = E('button', 'setb' + (s.id === set ? ' on' : '') + (pr.done ? ' done' : ''));
        b.style.setProperty('--sc', s.color);
        b.innerHTML = `<i>${esc(s.glyph)}</i><span>${esc(s.label)}</span><small>${pr.got}/${pr.total}</small><span class="bar"><b style="width:${(pr.got / pr.total) * 100}%"></b></span>`;
        b.onclick = () => { set = s.id; page = 0; render(); };
        side.appendChild(b);
      }
      const fl = (title, opts, cur, setf) => { side.insertAdjacentHTML('beforeend', `<h4>${title}</h4>`); const f = E('div', 'flt'); for (const [v, l] of opts) { const b = E('button', v === cur ? 'on' : '', l); b.onclick = () => { setf(v); page = 0; render(); }; f.appendChild(b); } side.appendChild(f); };
      fl('Type', TYPE_F, typeF, (v) => { typeF = v; }); fl('Show', OWN_F, ownF, (v) => { ownF = v; }); fl('Rarity', [['all', 'All'], ...Object.entries(K.RARITY).map(([k, r]) => [k, r.label])], rarF, (v) => { rarF = v; });
    } else {
      side.insertAdjacentHTML('beforeend', `<h4>Your decks (${store.decks().length}/${K.MAX_DECKS})</h4>`);
      const box = E('div', 'decks'); side.appendChild(box);
      store.decks().forEach((d, i) => {
        const v = K.validateDeck(d.cards, { store }); const b = E('button', 'setb' + (i === deckI ? ' on' : ''));
        const frs = K.deckFranchises(d.cards); b.style.setProperty('--sc', K.SET[frs[0]]?.color || '#ffb13d');
        b.innerHTML = `<i>${i === (store.data.deck | 0) ? '\u2605' : i + 1}</i><span>${esc(d.name)}</span><small>${d.cards.length}${v.ok ? '' : ' !'}</small>`;
        b.onclick = () => { deckI = i; draft = null; render(); }; box.appendChild(b);
      });
      if (store.decks().length < K.MAX_DECKS) { const nb = E('button', 'btn go', '+ New deck'); nb.onclick = () => { const i = store.saveDeck(null, { name: 'Deck ' + (store.decks().length + 1), cards: [] }); if (i >= 0) { deckI = i; draft = null; } render(); }; side.appendChild(nb); }
      if (!store.data.starter) { const sb = E('button', 'btn hot', 'Pick a starter deck'); sb.onclick = () => { ov.root.style.display = 'none'; openStarterPicker({ ctx, store, inPlay: false, onClose: () => { ov.root.style.display = ''; deckI = store.data.deck | 0; draft = null; render(); } }); }; side.appendChild(sb); }
      side.insertAdjacentHTML('beforeend', '<h4>Show</h4>'); const f = E('div', 'flt'); side.appendChild(f);
      const opts = [['all', 'All owned'], ['deck', 'Deck worlds'], ...K.SETS.map((s) => [s.id, s.label.split(' ')[0]])];
      for (const [v, l] of opts) { const b = E('button', v === dFilter ? 'on' : '', l); b.onclick = () => { dFilter = v; dPage = 0; render(); }; f.appendChild(b); }
    }
  }
  function renderSets() {
    const s = K.SET[set]; const pr = store.setProgress(set); const th = K.SET_THRESHOLDS(set); const got = store.data.rewards[set] || {};
    mid.innerHTML = '';
    const meter = E('div', 'meter'); meter.style.setProperty('--sc', s.color);
    meter.innerHTML = `<span>${esc(s.glyph)} ${esc(s.label)}</span><span class="track"><b style="width:${(pr.got / pr.total) * 100}%"></b>${th.map((t, i) => `<u class="${got[K.SET_REWARDS[i].at] ? 'got' : ''}" style="left:calc(${(t / pr.total) * 100}% - var(--u) * 2)" title="${esc(K.SET_REWARDS[i].label + ': ' + K.SET_REWARDS[i].text)}"><span>${t}: ${esc(K.SET_REWARDS[i].label)}</span></u>`).join('')}</span><span>${pr.got}/${pr.total}${pr.foil ? ` &middot; ${pr.foil} foil` : ''}</span>`;
    mid.appendChild(meter);
    const list = filtered(); const np = pages(); page = Math.min(page, np - 1);
    const spread = E('div', 'spread'); mid.appendChild(spread);
    for (let pg = 0; pg < 2; pg++) {
      const pageEl = E('div', 'page'); spread.appendChild(pageEl);
      for (let k = 0; k < 9; k++) {
        const c = list[page * 18 + pg * 9 + k]; const pk = E('button', 'pocket'); if (!c) { pk.disabled = true; pk.style.visibility = 'hidden'; pageEl.appendChild(pk); continue; }
        pk.dataset.cid = c.id;
        const own = store.countAll(c.id);
        if (own > 0 || store.seen(c.id)) pk.appendChild(cardEl(c, { size: 96, foil: store.foils(c.id) > 0, count: own > 1 ? own : null, dim: own === 0, noFlavour: true }));
        else { const g = E('div', 'ghost'); g.innerHTML = `<span class="gl">${esc(s.glyph)}</span><span>${c.n}/${c.of}</span><span>${esc(K.RARITY[c.rarity].label)}</span>`; pk.appendChild(g); }
        pk.onclick = () => { focusId = c.id; renderDetail(); };
        pk.onfocus = () => { focusId = c.id; renderDetail(); };
        pageEl.appendChild(pk);
      }
    }
    const nav = E('div', 'nav'); const pv = E('button', 'btn', '\u25C0 Prev'); const nx = E('button', 'btn', 'Next \u25B6');
    pv.onclick = () => { if (page > 0) page--; else return prevSet(); render(); }; nx.onclick = () => { if (page < np - 1) page++; else return nextSet(); render(); };
    nav.append(pv, E('span', null, `Pages ${page * 2 + 1}-${page * 2 + 2} of ${np * 2}`), nx); mid.appendChild(nav);
    if (!focusId || !list.some((c) => c.id === focusId)) focusId = list[page * 18]?.id || null;
  }
  function renderDetail() {
    det.innerHTML = '';
    if (tab === 'decks') return renderDeckSide();
    const c = focusId && K.getCard(focusId); if (!c) { det.innerHTML = '<div class="note">Point at a card to see it here.</div>'; return; }
    const own = store.count(c.id), foil = store.foils(c.id), seen = store.seen(c.id);
    if (seen || own || foil) det.appendChild(cardEl(c, { size: 210, foil: foil > 0 && !own, dim: !own && !foil }));
    else { const g = E('div', 'note'); g.innerHTML = `<b>${esc(K.SET[c.set].label)} ${c.n}/${c.of}</b><br>Not met yet. Meet this toy in a level, face it in a duel or see it at a trader to be able to stitch it.`; det.appendChild(g); }
    const info = E('div', 'info');
    info.innerHTML = `<b>${esc(c.name)}</b> &middot; ${esc(K.RARITY[c.rarity].label)} ${esc(K.TYPES[c.type])}<br>Owned: <b>${own}</b>${foil ? ` + <b>${foil}</b> foil` : ''} &middot; deck limit ${K.RARITY[c.rarity].limit}<br>${c.set !== 'basics' ? `From the world of <b>${esc(K.SET[c.set].label)}</b>.` : 'Shelf Basics: legal in every deck.'}`;
    det.appendChild(info);
    const kh = tipHTML(c); if (kh && (seen || own)) { const k = E('div', 'kw'); k.innerHTML = kh; det.appendChild(k); }
    if (o.readOnly) return;
    const row = E('div', 'row'); det.appendChild(row);
    const cost = store.craftCost(c.id);
    const cb = E('button', 'btn go', `Stitch (${cost} Lint)`); cb.disabled = !store.canCraft(c.id); cb.title = !seen ? 'Meet this toy first' : store.data.lint < cost ? 'Not enough Lint' : 'Make a copy from Lint';
    cb.onclick = () => { if (store.craft(c.id)) { snd('powerup', 1.2); o.service?.emit?.('cardGot', { name: c.id, id: c.id }); render(); } };
    row.appendChild(cb);
    if (own > 0) { const sb = E('button', 'btn', `Shred (+${K.RARITY[c.rarity].shred})`); sb.onclick = () => { if (shredArm !== c.id) { shredArm = c.id; sb.textContent = 'Really shred one?'; sb.classList.add('hot'); return; } shredArm = null; store.shred(c.id, false); snd('break', 1.4); render(); }; row.appendChild(sb); }
    if (foil > 0) { const fb = E('button', 'btn', `Shred foil (+${K.RARITY[c.rarity].shred * 2})`); fb.onclick = () => { if (shredArm !== c.id + ':f') { shredArm = c.id + ':f'; fb.textContent = 'Really shred the foil?'; fb.classList.add('hot'); return; } shredArm = null; store.shred(c.id, true); snd('break', 1.2); render(); }; row.appendChild(fb); }
  }
  let shredArm = null;
  // ---------------------------------------------------------------- decks
  const curDeck = () => { const d = store.decks()[deckI]; if (!d) return null; if (!draft || draft.i !== deckI) draft = { i: deckI, name: d.name, cards: d.cards.slice() }; return draft; };
  const saveDraft = () => { if (draft) store.saveDeck(draft.i, { name: draft.name, cards: draft.cards }); };
  function renderDecks() {
    mid.innerHTML = '';
    const d = curDeck();
    if (!d) { const n = E('div', 'note'); n.innerHTML = store.data.starter ? 'Make a new deck on the left.' : 'Pick one of the four starter decks to begin: two copies each of ten Shelf Basics, ready to duel.'; mid.appendChild(n); return; }
    const frs = K.deckFranchises(d.cards);
    let pool = K.allCards().filter((c) => store.countAll(c.id) > 0);
    if (dFilter === 'deck') pool = pool.filter((c) => c.set === 'basics' || frs.includes(c.set) || frs.length < 2);
    else if (dFilter !== 'all') pool = pool.filter((c) => c.set === dFilter);
    pool.sort((a, b) => a.cost - b.cost || (a.name < b.name ? -1 : 1));
    const per = 18; const np = Math.max(1, Math.ceil(pool.length / per)); dPage = Math.min(dPage, np - 1);
    const head = E('div', 'meter'); head.innerHTML = `<span>Pick a card to add it</span><span style="flex:1"></span><span>${pool.length} owned cards &middot; page ${dPage + 1}/${np}</span>`; head.firstChild.textContent = 'Click a card to add it'; mid.appendChild(head);
    const grid = E('div', 'grid'); mid.appendChild(grid);
    for (const c of pool.slice(dPage * per, dPage * per + per)) {
      const inDeck = d.cards.filter((x) => x === c.id).length; const lim = Math.min(K.RARITY[c.rarity].limit, store.countAll(c.id));
      const b = E('button'); b.dataset.cid = c.id; const el = cardEl(c, { size: 96, count: store.countAll(c.id), noFlavour: true }); if (inDeck >= lim) el.classList.add('cant'); b.appendChild(el);
      if (inDeck) { const tag = E('span', null, `${inDeck} in deck`); b.appendChild(tag); }
      b.onclick = () => { if (d.cards.length >= K.DECK_SIZE + 10) return; if (inDeck >= lim) { snd('hurt', 1.5); return; } d.cards.push(c.id); saveDraft(); snd('ui', 1.4); render(); ov.refocus(mid.querySelector(`[data-cid="${c.id}"]`)); };
      grid.appendChild(b);
    }
    const nav = E('div', 'nav'); const pv = E('button', 'btn', '\u25C0'); const nx = E('button', 'btn', '\u25B6'); pv.onclick = () => { dPage = Math.max(0, dPage - 1); render(); }; nx.onclick = () => { dPage = Math.min(np - 1, dPage + 1); render(); };
    nav.append(pv, E('span', null, `Page ${dPage + 1} of ${np}`), nx); mid.appendChild(nav);
  }
  function renderDeckSide() {
    const d = curDeck(); if (!d) return;
    const nm = E('input', 'code'); nm.value = d.name; nm.maxLength = 24; nm.onchange = () => { d.name = nm.value.trim() || 'Deck'; saveDraft(); renderSide(); }; det.appendChild(nm);
    const v = K.validateDeck(d.cards, { store });
    const curve = E('div', 'curve'); const cnt = {}; for (const id of d.cards) { const c = K.getCard(id); if (c) cnt[Math.min(8, c.cost)] = (cnt[Math.min(8, c.cost)] || 0) + 1; }
    const mx = Math.max(1, ...Object.values(cnt)); for (let k = 0; k <= 8; k++) { const b = E('div'); b.style.height = ((cnt[k] || 0) / mx) * 100 + '%'; b.innerHTML = `<span>${k === 8 ? '8+' : k}</span>`; b.title = `${cnt[k] || 0} cards cost ${k}`; curve.appendChild(b); }
    det.appendChild(curve); det.appendChild(E('div', 'note', ' '));
    const why = E('div', 'why' + (v.ok ? ' ok' : '')); why.innerHTML = v.ok ? `Ready to duel: ${d.cards.length} cards.` : v.reasons.map(esc).join('<br>'); det.appendChild(why);
    const comparing = baseline?.deck === deckI;
    if (comparing) {
      const note = E('div', 'note'); note.style.textAlign = 'left';
      const result = d.cards.length === K.DECK_SIZE && K.compareOpenings(baseline.cards, d.cards);
      if (result) {
        const { before: a, after: b, removed, added } = result;
        const swap = removed.length === 1 ? K.getCard(removed[0]).name + ' → ' + K.getCard(added[0]).name : removed.length + ' cards changed';
        note.textContent = swap + '. Same 10 sample hands, going first without a redraw. Turn-one Toy: ' + a.toys + ' → ' + b.toys + '/10. Any play: ' + a.playable + ' → ' + b.playable + '/10. Cards costing 0–2 Battery: ' + a.cheap + ' → ' + b.cheap + '.';
      } else note.textContent = 'Swap cards to test the same ten openings. Return to 20 cards to see results.';
      det.appendChild(note);
      const restore = E('button', 'btn', 'Restore pinned deck');
      restore.onclick = () => { d.cards = baseline.cards.slice(); saveDraft(); render(); };
      det.appendChild(restore);
    }
    if (v.ok || comparing) {
      const pin = E('button', 'btn', comparing ? 'End comparison' : 'Compare openings');
      pin.onclick = () => { baseline = comparing ? null : { deck: deckI, cards: d.cards.slice() }; render(); };
      det.appendChild(pin);
    }
    const list = E('div', 'deckl'); det.appendChild(list);
    const groups = {}; for (const id of d.cards) groups[id] = (groups[id] || 0) + 1;
    Object.keys(groups).map(K.getCard).filter(Boolean).sort((a, b) => a.cost - b.cost || (a.name < b.name ? -1 : 1)).forEach((c) => {
      const b = E('button'); b.dataset.cid = c.id; b.title = 'Remove one'; b.innerHTML = `<i>${c.cost}</i><span>${esc(c.name)}</span><span>x${groups[c.id]}</span>`;
      b.onclick = () => { const i = d.cards.lastIndexOf(c.id); if (i >= 0) d.cards.splice(i, 1); saveDraft(); snd('ui', 0.9); render(); const again = list.isConnected && det.querySelector(`.deckl [data-cid="${c.id}"]`); if (again) ov.refocus(again); };
      list.appendChild(b);
    });
    const row = E('div', 'row'); det.appendChild(row);
    const af = E('button', 'btn go', 'Auto-finish'); af.disabled = d.cards.length >= K.DECK_SIZE; af.onclick = () => { const own = []; for (const c of K.allCards()) for (let k = 0; k < store.countAll(c.id); k++) own.push(c.id); d.cards = K.autoFinish(d.cards, own, { store }); saveDraft(); snd('powerup', 1.3); render(); }; row.appendChild(af);
    const act = E('button', 'btn' + (deckI === (store.data.deck | 0) ? ' dim' : ' hot'), deckI === (store.data.deck | 0) ? 'Active deck' : 'Use this deck'); act.onclick = () => { store.setActive(deckI); render(); }; row.appendChild(act);
    const clr = E('button', 'btn', 'Clear'); clr.onclick = () => { d.cards = []; saveDraft(); render(); }; row.appendChild(clr);
    const del = E('button', 'btn', 'Delete'); del.onclick = () => { if (del.dataset.arm !== '1') { del.dataset.arm = '1'; del.textContent = 'Really delete?'; del.classList.add('hot'); return; } baseline = null; store.deleteDeck(deckI); deckI = Math.max(0, deckI - 1); draft = null; render(); }; row.appendChild(del);
    det.appendChild(E('div', 'note', 'Deck code (share as text):'));
    const code = E('input', 'code'); code.value = K.deckCode(d.cards, d.name); code.readOnly = false; code.title = 'Select and copy, or paste a code and press Load';
    det.appendChild(code);
    const ld = E('button', 'btn', 'Load code'); ld.onclick = () => { const r = K.readDeckCode(code.value); if (!r) { code.value = 'Not a deck code'; return; } d.name = r.name; d.cards = r.cards.filter((id) => store.countAll(id) > 0); saveDraft(); render(); };
    det.appendChild(ld);
    // Compare a shared list without silently deleting cards we do not own.
    if (v.ok) {
      const preview = E('button', 'btn', 'Preview code');
      const detail = E('div', 'note');
      preview.onclick = () => {
        const r = K.readDeckCode(code.value);
        if (!r || r.cards.length !== K.DECK_SIZE) { detail.textContent = 'Paste a 20-card deck code first.'; return; }
        const { before: a, after: b } = K.compareOpenings(d.cards, r.cards);
        const reasons = K.validateDeck(r.cards, { store }).reasons;
        detail.textContent = r.name + ' • 10 paired sample hands, going first. Turn-one Toy: ' + a.toys + ' → ' + b.toys + '/10. Cards costing 0–2 Battery: ' + a.cheap + ' → ' + b.cheap + '. ' + (reasons.join(' ') || 'You can build this deck.');
        detail.scrollIntoView({ block: 'nearest' });
      };
      det.append(preview, detail);
    }
  }
  function render() {
    renderTabs(); updPills(); renderSide();
    if (tab === 'sets') { ov.subEl.textContent = `${K.SET[set].label}`; renderSets(); }
    else { ov.subEl.textContent = 'Decks: 20 cards, up to 2 worlds + Shelf Basics'; renderDecks(); }
    renderDetail();
    ov.setHint([[['up', 'down', 'left', 'right'], 'move'], ['confirm', tab === 'decks' ? 'add / remove' : 'pick'], [['tabPrev', 'tabNext'], 'page'], [['pagePrev', 'pageNext'], 'binder / decks'], ['back', 'close']]);
  }
  render();
  return ov;
}
