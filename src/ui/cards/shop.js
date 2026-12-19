// W3-06 Cards UI: card shop (packs for Sparks, featured singles for Lint), trade table (NPC trades), starter-deck picker.
//   openCardShop({ctx, store, service, stock:[line ids], priceMul, title, singles, inPlay, onClose})
//   openTradeUI({ctx, store, service, seed, sets, title, who, inPlay, onClose})
//   openStarterPicker({ctx, store, inPlay, onClose(pickedId|null)})
import { overlay } from './overlay.js';
import { cardEl, E, esc } from './style.js';
import { K } from './lib.js';
import { createRng, hashSeed } from '../../core/rng.js';

const CSS = `
.scs{flex:1;display:flex;flex-direction:column;gap:12px;padding:14px 18px;overflow:auto;background:linear-gradient(#fdf3e3,#f3dfc0)}
.scs h3{margin:2px 0;font:900 14px var(--font,system-ui);letter-spacing:.06em;text-transform:uppercase;color:#a07a50}
.scs .row{display:flex;gap:14px;flex-wrap:wrap}
.scs .item{width:200px;background:#fffaf2;border-radius:18px;box-shadow:0 4px 0 #e2c8a4;padding:12px;display:flex;flex-direction:column;align-items:center;gap:8px;text-align:center}
.scs .item .pack{width:96px;height:136px;border-radius:10px 10px 14px 14px;background:linear-gradient(135deg,var(--pc),color-mix(in srgb,var(--pc) 55%,#fff) 45%,var(--pc) 55%,color-mix(in srgb,var(--pc) 60%,#000));box-shadow:0 8px 14px #0004;display:grid;place-items:center;color:#fff;font-size:40px;text-shadow:0 3px 0 #0003;position:relative;overflow:hidden}
.scs .item .pack:after{content:'';position:absolute;inset:0;background:linear-gradient(115deg,transparent 30%,#ffffff88 45%,transparent 60%);background-size:300% 300%;animation:sccFoil 2.6s linear infinite}
.scs .item b{font:900 14px var(--font,system-ui);color:#3a2a1a}
.scs .item small{font:700 11.5px/1.3 var(--font,system-ui);color:#8a7a6a;min-height:30px}
.scs .item .own{font:900 11px var(--font,system-ui);color:#7a4bd8}
.scs .offer{display:grid;grid-template-columns:1fr auto 1fr auto;align-items:center;gap:14px;background:#fffaf2;border-radius:18px;box-shadow:0 4px 0 #e2c8a4;padding:12px 16px}
.scs .offer .side{display:flex;align-items:center;gap:10px;font:800 13px/1.3 var(--font,system-ui);color:#4a3a2a}
.scs .offer .arrow{font-size:30px;color:#7a4bd8}
.scs .offer .tag{background:#efe2ff;color:#5a2a98;border-radius:12px;padding:10px;font:900 13px var(--font,system-ui);max-width:170px}
.scs .msg{font:900 14px var(--font,system-ui);color:#2f9a45;min-height:20px}
.scs .msg.bad{color:#c0392b}
.scs .starter{width:250px;background:#fffaf2;border-radius:20px;box-shadow:0 4px 0 #e2c8a4;padding:12px;display:flex;flex-direction:column;align-items:center;gap:8px;border:0;text-align:center}
.scs .starter .fan{display:flex;justify-content:center;height:130px}
.scs .starter .fan .scc{--cw:80px;margin:0 -16px}
.scs .starter .fan .scc:nth-child(1){transform:rotate(-10deg) translateY(8px)}.scs .starter .fan .scc:nth-child(3){transform:rotate(10deg) translateY(8px)}
.scs .starter b{font:900 17px var(--font,system-ui);color:#3a2a1a}.scs .starter small{font:700 12px/1.35 var(--font,system-ui);color:#8a7a6a}
`;
function ensureCss() { if (document.getElementById('scs-css')) return; const s = document.createElement('style'); s.id = 'scs-css'; s.textContent = CSS; document.head.appendChild(s); }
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
    wallet.textContent = `${sp != null ? sp + ' Sparks  \u00b7  ' : ''}${store.data.lint} Lint`;
    body.innerHTML = '';
    body.appendChild(E('h3', null, 'Packs'));
    const row = E('div', 'row'); body.appendChild(row);
    for (const id of stock) {
      const L = K.packLine(id); const price = Math.round(K.packPrice(id) * mul);
      const it = E('div', 'item'); it.innerHTML = `<div class="pack" style="--pc:${L.color}">${esc(L.glyph || K.SET[L.id]?.glyph || '\u2665')}</div><b>${esc(L.label)}</b><small>${esc(L.desc)}</small><span class="own">${store.packCount(L.id) ? 'You have ' + store.packCount(L.id) : '&nbsp;'}</span>`;
      const b = E('button', 'btn go', `Buy: ${price} Sparks`); b.disabled = sp == null || sp < price;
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
  const row = E('div', 'row'); row.style.justifyContent = 'center'; row.style.marginTop = '20px'; body.appendChild(row);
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
