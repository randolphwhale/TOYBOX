// W3-06 Cards UI: card shop (packs for Sparks, featured singles for Lint), trade table (NPC trades), starter-deck picker.
//   openCardShop({ctx, store, service, stock:[line ids], priceMul, title, singles, inPlay, onClose})
//   openTradeUI({ctx, store, service, seed, sets, title, who, inPlay, onClose})
//   openStarterPicker({ctx, store, inPlay, onClose(pickedId|null)})
import { units } from '../handheld/mirror.js';
import { overlay } from './overlay.js';
import { cardEl, E, esc } from './style.js';
import { K } from './lib.js';
import { createRng, hashSeed } from '../../core/rng.js';

const CSS = `
/* laid out in units (12u), drawn by handheld/mirror.js: --hh names what stands behind an element */
.scs{flex:1;display:flex;flex-direction:column;gap:6u;padding:7u 14u 4u 2u;overflow:auto} .scs h3{margin:1u 0 0;font-size:16u;font-weight:800} .scs .row{display:flex;gap:8u;flex-wrap:wrap}
.scs .item{width:132u;padding:8u 7u 11u;display:flex;flex-direction:column;align-items:center;gap:5u;text-align:center;--hh:card #fffaf0 paper 8} .scs .item .pack{width:58u;height:76u;display:grid;place-items:center;color:#fff;font-size:28u;--hh:patch var(--pc) stars 7;--hh-text:rim var(--pc)} .scs .item .btn{margin-top:auto} .scs .item b{font-size:16u;font-weight:800} .scs .item small{font-size:13u;line-height:1.05;color:#8f6d5b;min-height:28u} .scs .item .own{font-size:13u;color:#8a3fb8}
.scs .offer{display:grid;grid-template-columns:1fr auto 1fr auto;align-items:center;gap:9u;padding:7u 11u 10u;--hh:card #fffaf0 paper 8} .scs .offer .side{flex-direction:row-reverse;justify-content:flex-end;display:flex;align-items:center;gap:7u;font-size:14u} .scs .offer .arrow{width:22u;height:22u;font-size:0;--hh-text:none;--hh-v:0;--hh:arrow teal} .scs .offer .tag{padding:7u 9u 10u;font-size:14u;max-width:110u;--hh:card #ffe3ee paper 6} .scs .msg{font-size:15u;color:#2c7a2a;min-height:15u} .scs .msg.bad{color:#c4283f}
.scs .starter{width:142u;padding:9u 8u 12u !important;display:flex;flex-direction:column;align-items:center;gap:6u;text-align:center;--hh:card #fffaf0 paper 8} .scs .starter.tb-navfocus{--hh:card #ffe8a8 paper 8 | chosen gold 8} .scs .starter .fan{display:flex;justify-content:center;gap:3u;height:64u} .scs .starter b{font-size:18u;font-weight:800} .scs .starter small{font-size:13u;line-height:1.05;color:#8f6d5b}
`;
function ensureCss() { if (document.getElementById('scs-css')) return; const s = document.createElement('style'); s.id = 'scs-css'; s.textContent = units(CSS); document.head.appendChild(s); }
const sparksOf = (ctx) => (Number.isFinite(ctx?.game?.sparks) ? ctx.game.sparks : null);

export function openCardShop(o = {}) {
  ensureCss();
  const { ctx, store } = o; const mul = Number.isFinite(+o.priceMul) && +o.priceMul > 0 ? +o.priceMul : 1;
  const stock = (Array.isArray(o.stock) && o.stock.length ? o.stock : ['basics', 'any', 'critter', 'workshop']).map((l) => K.packLine(l).id);
  const snd = (n, p = 1) => { try { ctx?.audio?.play?.(n, { pitch: p, volume: 0.55 }); } catch (e) {} };
  const ov = overlay({ id: 'cardshop', title: o.title || 'Card Shop', sub: 'Packs for Sparks, singles for Lint', c1: '#2a9db0', c2: '#52d06a', inPlay: o.inPlay, onClose: o.onClose, selector: '.scs button:not([disabled]), .scx-hd button' });
  const wallet = E('span', 'pill'); ov.pills.appendChild(wallet);
  const body = E('div', 'scs'); ov.body.appendChild(body);
  const day = Math.floor(Date.now() / 864e5);
  const rng = createRng(hashSeed('shop:' + (o.seed ?? day) + ':' + stock.join()));
  const pool = K.allCards().filter((c) => c.rarity !== 'L' && c.set !== 'basics');
  const singles = o.singles === false ? [] : [0, 1, 2].map(() => pool[Math.floor(rng() * pool.length)]);
  for (const c of singles) store.markSeen(c.id); // shown cards become craftable
  let msg = '', bad = false;
  function render() {
    const sp = sparksOf(ctx);
    wallet.textContent = `${sp != null ? '\u2726 ' + sp + ' \u00b7 ' : ''}${store.data.lint} Lint`;
    body.innerHTML = '';
    body.appendChild(E('h3', null, 'Packs'));
    const row = E('div', 'row'); body.appendChild(row);
    for (const id of stock) {
      const L = K.packLine(id); const price = Math.round(K.packPrice(id) * mul);
      const it = E('div', 'item'); it.innerHTML = `<div class="pack" style="--pc:${L.color}">${esc(L.glyph || K.SET[L.id]?.glyph || '\u2665')}</div><b>${esc(L.label)}</b><small>${esc(L.desc)}</small><span class="own">${store.packCount(L.id) ? 'You have ' + store.packCount(L.id) : '&nbsp;'}</span>`;
      const b = E('button', 'btn go', `Buy \u2726 ${price}`); b.disabled = sp == null || sp < price;
      b.onclick = () => { if (!ctx?.game?.spendSparks?.(price)) { msg = 'Not enough Sparks. Coins and quests earn them.'; bad = true; snd('hurt', 1.4); render(); return; } store.addPack(L.id, 1); msg = `Bought a ${L.label}!`; bad = false; snd('coin', 1.2); render(); };
      it.appendChild(b);
      if (store.packCount(L.id)) { const op = E('button', 'btn hot', 'Open one'); op.onclick = () => { ov.root.style.display = 'none'; o.service?.openPack(L.id, { onClose: () => { ov.root.style.display = ''; render(); } }); }; it.appendChild(op); }
      row.appendChild(it);
    }
    if (singles.length) {
      body.appendChild(E('h3', null, 'Featured singles (for Lint)'));
      const r2 = E('div', 'row'); body.appendChild(r2);
      for (const c of singles) {
        const price = Math.round(K.RARITY[c.rarity].craft * 0.8);
        const it = E('div', 'item'); it.appendChild(cardEl(c, { size: 120, count: store.countAll(c.id) || null }));
        const b = E('button', 'btn go', `${price} Lint`); b.disabled = store.data.lint < price;
        b.onclick = () => { if (store.data.lint < price) return; store.addLint(-price); const r = store.add(c.id); if (r.isNew) o.service?.emit?.('cardGot', { name: c.id, id: c.id }); msg = `${c.name} is in your binder.`; bad = false; snd('powerup', 1.2); render(); };
        it.appendChild(b); r2.appendChild(it);
      }
    }
    const m = E('div', 'msg' + (bad ? ' bad' : ''), msg); body.appendChild(m);
    ov.setHint([[['up', 'down', 'left', 'right'], 'move'], ['confirm', 'buy'], ['back', 'leave']]);
  }
  render();
  if (!ov.nav?.current) ov.refocus(ov.body.querySelector('button:not([disabled])'));
  return ov;
}

export function openTradeUI(o = {}) {
  ensureCss();
  const { ctx, store } = o;
  const snd = (n, p = 1) => { try { ctx?.audio?.play?.(n, { pitch: p, volume: 0.55 }); } catch (e) {} };
  const seed = o.seed ?? Math.floor(Date.now() / 864e5);
  const offers = K.tradeOffers(seed, store, { sets: o.sets });
  const used = new Set();
  const ov = overlay({ id: 'cardtrade', title: o.title || 'Swap Board', sub: o.who ? `Trading with ${o.who}` : 'Today\'s trades', c1: '#c8283c', c2: '#ffb13d', inPlay: o.inPlay, onClose: o.onClose, selector: '.scs button:not([disabled]), .scx-hd button' });
  const body = E('div', 'scs'); ov.body.appendChild(body);
  for (const of of offers) { if (of.get?.id) store.markSeen(of.get.id); }
  let msg = '', bad = false;
  const sideHTML = (g) => g.id ? null : `<span class="tag">${g.n} x ${g.any?.spare ? 'spare cards' : `${g.any?.set ? K.SET[g.any.set]?.label + ' ' : ''}${g.any?.rarity ? K.RARITY[g.any.rarity].label : 'any'} card${g.n > 1 ? 's' : ''}`}</span>`;
  function render() {
    body.innerHTML = '';
    body.appendChild(E('h3', null, 'Offers (they change every day)'));
    for (const of of offers) {
      const row = E('div', 'offer');
      const give = E('div', 'side'); for (const g of of.give) { if (g.id) give.appendChild(cardEl(K.getCard(g.id), { size: 84, count: store.countAll(g.id) || null, dim: !store.owns(g.id), noFlavour: true })); else give.insertAdjacentHTML('beforeend', sideHTML(g)); }
      give.insertAdjacentHTML('beforeend', '<span>You give</span>');
      const get = E('div', 'side'); get.insertAdjacentHTML('beforeend', '<span>You get</span>');
      if (of.get.id) get.appendChild(cardEl(K.getCard(of.get.id), { size: 84, noFlavour: true })); else if (of.get.pack) get.insertAdjacentHTML('beforeend', `<span class="tag">${esc(K.packLine(of.get.pack).label)}</span>`); else get.insertAdjacentHTML('beforeend', `<span class="tag">${of.get.lint} Lint</span>`);
      const b = E('button', 'btn go', used.has(of.id) ? 'Done' : 'Trade'); b.disabled = used.has(of.id) || !store.canTrade(of);
      b.title = store.canTrade(of) ? of.label : 'You do not have the cards for this trade yet';
      b.onclick = () => { const r = store.trade(of); if (!r.ok) { msg = r.why; bad = true; snd('hurt', 1.4); render(); return; } used.add(of.id); msg = 'Deal!'; bad = false; snd('coin', 1.1); if (r.got?.isNew) o.service?.emit?.('cardGot', { name: of.get.id, id: of.get.id }); render(); };
      row.append(give, E('span', 'arrow', '\u21C4'), get, b); body.appendChild(row);
    }
    body.appendChild(E('div', 'msg' + (bad ? ' bad' : ''), msg));
    ov.setHint([[['up', 'down'], 'move'], ['confirm', 'trade'], ['back', 'leave']]);
  }
  render();
  if (!ov.nav?.current) ov.refocus(ov.body.querySelector('button:not([disabled])'));
  return ov;
}

export function openStarterPicker(o = {}) {
  ensureCss();
  const { ctx, store } = o; let picked = null;
  const ov = overlay({ id: 'cardstarter', title: 'Choose your starter deck', sub: 'Two copies each of ten Shelf Basics. Earn the others by duelling.', c1: '#ffb13d', c2: '#ff5fa8', inPlay: o.inPlay, onClose: () => o.onClose?.(picked), selector: '.scs button, .scx-hd button' });
  const body = E('div', 'scs'); ov.body.appendChild(body);
  const row = E('div', 'row'); row.style.justifyContent = 'center'; row.style.marginTop = 'calc(var(--u) * 8)'; body.appendChild(row);
  for (const st of K.STARTERS) {
    const b = E('button', 'starter'); const fan = E('div', 'fan');
    const ids = [...new Set(st.cards)]; for (const id of [ids[1], ids[ids.length > 5 ? 5 : 0], ids[ids.length - 1]]) fan.appendChild(cardEl(K.getCard(id), { size: 80, tip: false, noFlavour: true }));
    b.append(fan, E('b', null, st.name), E('small', null, st.plan));
    b.onclick = () => { store.chooseStarter(st.id); picked = st.id; try { ctx?.audio?.play?.('powerup', { volume: 0.6 }); } catch (e) {} ov.close(st.id); };
    row.appendChild(b);
  }
  ov.setHint([[['left', 'right'], 'choose'], ['confirm', 'take this deck'], ['back', 'not now']]);
  if (!ov.nav?.current) ov.refocus(ov.body.querySelector('button:not([disabled])'));
  return ov;
}
