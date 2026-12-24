// W3-07 Home: the cosy panels. attachHomePanels(H) -> H.panels = { shop(c), museum(kind?), villagerTalk(c, {first, onClose}),
//   seedPicker(cb), storage(), log(), board(), mail(), choose(title, [[id, label]], cb), closeAll(), last }
// Every panel is a DOM card with keyboard focus through menunav.domNav (a uiStack modal: the mouse is free, the world waits, Esc
// closes it); hints are glyphs from the player's bindings. H.panelOpen names the open panel (the HUD, tools and interact stay
// quiet meanwhile). Headless (node tests): no DOM, the openers only record H.panels.last and return.
import { mirror, units } from '../handheld/mirror.js';
import { domNav, hintHTML } from '../hud/menunav.js';
import { makeThumbnail, peekThumbnail } from '../../gfx/thumbnails.js';
import { ensureHomeCss } from './decorui.js';

const hasDom = () => typeof document !== 'undefined' && !!document.createElement && !document.__qaStub;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const hex = (c) => '#' + ((c ?? 0xc48a52) >>> 0).toString(16).padStart(6, '0');
const WHEN = { any: 'any time', dawn: 'at dawn', day: 'by day', dusk: 'at dusk', night: 'at night' };
const WXL = { any: '', clear: ', clear skies', rain: ', in rain', storm: ', in storms', snow: ', in snow', fog: ', in fog' };
const CSS = `
/* laid out in units (12u), drawn by handheld/mirror.js: --hh names what stands behind an element */
.hm-back{position:fixed;inset:0;display:grid;place-items:center;z-index:60;pointer-events:auto;color:#5b3a2b;font-size:15u;--hh:veil #1c2450 .4} .hm-back *{box-sizing:border-box} .hm-back button{border:0;background:none;color:inherit;cursor:pointer}
.hm-pn{width:min(470u,97vw);max-height:min(346u,97vh);display:flex;flex-direction:column;padding:12u 17u 13u;--hh:sheet leaf paper 0} .hm-pn .hh{display:flex;align-items:center;gap:9u;padding-bottom:6u;--hh:line} .hm-pn .hh .t{font-size:20u;font-weight:800} .hm-pn .hh .r{margin-left:auto;font-size:15u;color:#8f6d5b}
.hm-pn .tabs{display:flex;gap:3u;padding:6u 0 0;flex-wrap:wrap} .hm-pn .tabs button{padding:3u 9u 7u;font-size:14.5u;--hh:btn #f3dfb6 7} .hm-pn .tabs button.on{color:#fff;--hh:btn pink 7} .hm-pn .tabs button.tb-navfocus{--hh:btn #f3dfb6 7 | chosen gold 7} .hm-pn .tabs button.on.tb-navfocus{--hh:btn pink 7 | chosen gold 7}
.hm-pn .bd{padding:7u 13u 5u 2u;overflow:auto;flex:1;min-height:0} .hm-pn .bd p{margin:5u 0;line-height:1.12;color:#8f6d5b} .hm-pn .bd p b{font-weight:400;color:#c4283f} .hm-pn .bd h3{margin:9u 0 4u;font-size:16u;font-weight:800} .hm-pn .ft{padding:5u 0 0;font-size:13.5u;color:#8f6d5b;min-height:19u} .hm-pn .ft .tb-hintbar{justify-content:flex-start;gap:2u 11u;font-size:13.5u}
.hm-pn button.b{padding:4u 11u 8u;color:#fff;font-size:15u;white-space:nowrap;--hh:btn leaf 7} .hm-pn button.b.alt{color:#5b3a2b;--hh:btn #f3dfb6 7} .hm-pn button.b.tb-navfocus{--hh:btn leaf 7 | chosen gold 7} .hm-pn button.b.alt.tb-navfocus{--hh:btn #f3dfb6 7 | chosen gold 7} .hm-pn button.b:disabled{opacity:.4;cursor:default} .hm-pn .acts{display:flex;gap:6u;margin-top:7u;flex-wrap:wrap}
.hm-row{display:flex;align-items:center;gap:7u;padding:4u 8u 8u 6u;margin-bottom:4u;--hh:card #fffaf0 paper 7} .hm-row img,.hm-row .dot{width:30u;height:30u;object-fit:contain;flex:none} .hm-row img.sw{object-fit:cover} .hm-row .dot{display:grid;place-items:center;font-size:0;--hh-text:none;--hh:badge bg} .hm-row .nm{flex:1;min-width:0;font-size:15.5u} .hm-row .nm b{font-weight:400} .hm-row .nm small{display:block;color:#8f6d5b;font-size:13u;line-height:1.06;margin-top:1u} .hm-row .pr{font-size:15u;text-align:right;white-space:nowrap}
.hm-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(98u,1fr));gap:5u} .hm-cell{padding:5u 5u 9u;font-size:13u;line-height:1.05;text-align:center;color:#8f6d5b;--hh:card #fffaf0 paper 6} .hm-cell b{font-weight:400;font-size:14.5u;color:#5b3a2b} .hm-cell small{font-size:12.5u} .hm-cell.got{--hh:card #d5f2c0 paper 6} .hm-cell .sw{width:20u;height:20u;margin:0 auto 3u;--hh:badge bg}
.hm-say{padding:8u 12u 12u;font-size:16u;line-height:1.15;margin:4u 0 6u;--hh:card #fff3d6 paper 8} .hm-say b{font-weight:400;color:#c4283f} .hm-hearts{color:#d1335b;font-size:13u} .hm-pn .who{color:#8f6d5b;font-size:14u}
`;

export function attachHomePanels(H) {
  const ctx = H.ctx;
  // kit data comes through H.data (this file sits in the app chunk; importing src/kits/home/** here would pull the kit chunk in at boot)
  const { FISH, BUGS, FINDS, CROPS, HABITAT_LABEL, BUG_HOST_LABEL, RARITY_LABEL, itemInfo, REQUEST_LABEL, ACTIVITIES, finishSwatch, kindOf } = H.data;
  const P = { last: null, open: null };
  H.panels = P;
  const stub = (name) => (...a) => { P.last = name; P.lastArgs = a; return null; };
  if (!hasDom()) { for (const n of ['shop', 'museum', 'villagerTalk', 'seedPicker', 'storage', 'log', 'board', 'mail', 'choose']) P[n] = stub(n); P.closeAll = () => {}; return P; }
  const d = document; ensureHomeCss(d);
  if (!d.getElementById('hm-pcss')) { const s = d.createElement('style'); s.id = 'hm-pcss'; s.textContent = units(CSS); d.head?.appendChild(s); }
  const V = () => H.village;
  const thumb = (f) => { const def = ctx.registry?.getDef?.(f.part); if (!def) return ''; let u = peekThumbnail(def.id); if (u === undefined) { try { u = makeThumbnail(def, null); } catch (e) { u = ''; } } return u || ''; };
  const icon = (idd, info) => {
    const k = kindOf(idd);
    if (k === 'furniture' && info?.f) { const u = thumb(info.f); return u ? `<img src="${u}" alt="">` : `<span class="dot" style="background:${hex(info.f.accent)}">▣</span>`; }
    if (k === 'finish') return `<img class="sw" alt="" src="${finishSwatch(idd.slice(2)) || ''}">`;
    const x = info || itemInfo(idd) || {}; const sym = { fish: '≈', bug: '✱', find: '◆', crop: '❀', seed: '•', good: '●', junk: '∅' }[k] || '?';
    return `<span class="dot" style="background:${hex(x.color ?? 0xc48a52)}">${sym}</span>`;
  };
  // ---- generic panel
  function open(name, o) {
    P.closeAll(); P.last = name;
    const back = d.createElement('div'); back.className = 'hm-back'; back.setAttribute('data-home', 'panel-' + name);
    const pn = d.createElement('div'); pn.className = 'hm-pn'; back.appendChild(pn); (d.getElementById('ui') || d.body).appendChild(back); const drawn = mirror(back);
    let tab = o.tabs?.[0]?.[0] || null; let nav = null; let closed = false;
    const api = {
      name, el: back,
      get tab() { return tab; },
      render() {
        if (closed) return;
        const tabs = o.tabs ? `<div class="tabs">${o.tabs.map(([id, l]) => `<button data-tab="${id}" class="${id === tab ? 'on' : ''}">${esc(l)}</button>`).join('')}</div>` : '';
        let body = ''; try { body = o.body(api, tab); } catch (e) { console.error('[home panel ' + name + ']', e); body = 'Oops'; }
        pn.innerHTML = `<div class="hh"><span class="t">${esc(typeof o.title === 'function' ? o.title() : o.title)}</span><span class="r">${o.right ? o.right() : `✦ ${Math.round(H.sparks || 0)}`}</span></div>${tabs}<div class="bd">${body}</div>
          <div class="ft">${hintHTML([[['up', 'down', 'left', 'right'], 'move'], ['confirm', 'choose'], o.tabs ? [['tabPrev', 'tabNext'], 'tab'] : null, ['back', 'close']])}</div>`;
      },
      close() {
        if (closed) return; closed = true; try { nav?.stop(); } catch (e) {} nav = null;
        globalThis.removeEventListener('keydown', onKey, true); globalThis.removeEventListener('keyup', onKeyUp, true);
        drawn.stop(); back.remove(); if (P.open === api) P.open = null; if (H.panelOpen === name) H.panelOpen = null;
        try { o.onClose?.(); } catch (e) { console.error(e); } H.hud?.dirty();
      },
      setTab(t) { tab = t; api.render(); nav?.focus(pn.querySelector('.tabs button.on'), false); },
    };
    const onKey = (e) => { if (nav?.onKey(e, true)) e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation?.(); };
    const onKeyUp = (e) => { nav?.onKey(e, false); e.stopPropagation(); e.stopImmediatePropagation?.(); };
    globalThis.addEventListener('keydown', onKey, true); globalThis.addEventListener('keyup', onKeyUp, true);
    back.addEventListener('pointerdown', (e) => { if (e.target === back) api.close(); });
    pn.addEventListener('click', (e) => {
      const t = e.target.closest('button'); if (!t || t.disabled) return;
      if (t.dataset.tab) { api.setTab(t.dataset.tab); return; }
      try { o.click?.(t.dataset.a, t.dataset.v, api, t); } catch (err) { console.error('[home panel]', err); }
      if (!closed) api.render();
    });
    H.panelOpen = name; P.open = api; api.render();
    const tabStep = o.tabs ? (dir) => { const i = o.tabs.findIndex(([id]) => id === tab); const n = o.tabs.length; api.setTab(o.tabs[(i + dir + n) % n][0]); } : null;
    nav = domNav(back, { id: 'home-' + name, pause: true, selector: '.hm-pn button', onBack: () => api.close(), onTab: tabStep, start: () => pn.querySelector('.bd button:not(:disabled)') || pn.querySelector('button') });
    return api;
  }
  P.closeAll = () => { try { P.open?.close(); } catch (e) {} };

  // ================================================================== shop
  P.shop = (c) => open('shop', {
    title: () => c.name + (c.pre === 'travelling' ? ' (travelling cart)' : ''),
    tabs: [['buy', 'Buy'], ['sell', 'Sell']],
    body: (api, tab) => {
      if (tab === 'buy') {
        const st = c.stock(); if (!st.length) return '<p>Sold out! New stock tomorrow.</p>';
        return st.map((it, i) => { const info = H.infoOf(it.id) || {}; const own = it.kind === 'tool' && ctx.equipment?.has?.(it.id.slice(5)); const have = it.kind === 'tool' ? 0 : H.bag.count(it.id);
          return `<div class="hm-row">${it.kind === 'tool' ? '<span class="dot" style="background:#5a8ac8">⚒</span>' : icon(it.id, info)}<span class="nm">${esc(it.name)}<small>${esc(it.f?.desc || info?.fact || (it.kind === 'seed' ? (itemInfo(it.id)?.special || 'Plant in a garden bed') : it.kind === 'tool' ? 'A tool for cosy life' : ''))}${have ? ` · you have ${have}` : ''}</small></span><span class="pr">✦ ${it.price}</span><button class="b" data-a="buy" data-v="${i}" ${own || !H.canAfford(it.price) ? 'disabled' : ''}>${own ? 'Owned' : 'Buy'}</button></div>`; }).join('');
      }
      const hot = c.hot(); const items = H.bag.list((idd) => ['fish', 'bug', 'find', 'crop', 'good', 'junk', 'furniture'].includes(kindOf(idd)));
      return `<p>Hot item today: <b>${esc(itemInfo(hot)?.name || hot)}</b> sells for 1.5x!</p>` + (items.length ? items.map((x) => { const pr = c.price(x.id); return `<div class="hm-row">${icon(x.id, H.infoOf(x.id))}<span class="nm">${esc(H.nameOf(x.id))}<small>x${x.n}${x.id === hot ? ' · hot' : ''}</small></span><span class="pr">✦ ${pr}</span><button class="b alt" data-a="sell" data-v="${esc(x.id)}" ${pr > 0 ? '' : 'disabled'}>Sell 1</button><button class="b alt" data-a="sellall" data-v="${esc(x.id)}" ${pr > 0 && x.n > 1 ? '' : 'disabled'}>All</button></div>`; }).join('') : '<p>Nothing to sell. Go fishing, bug catching or digging!</p>');
    },
    click: (a, v, api) => {
      if (a === 'buy') { const it = c.stock()[+v]; const r = it ? c.buy(it) : 'Gone'; H.toast(r === 'ok' ? `Bought ${it.name}${it.kind === 'furniture' ? ' (in storage: decorate to place it)' : ''}` : r); }
      else if (a === 'sell') { const g = c.sell(v, 1); if (g) H.toast(`Sold for ${g} sparks`); }
      else if (a === 'sellall') { const n = H.bag.count(v); const g = c.sell(v, n); if (g) H.toast(`Sold ${n} for ${g} sparks`); }
    },
  });

  // ================================================================== museum
  const DONATABLE = (idd) => ['fish', 'bug', 'find'].includes(kindOf(idd)) && !H.home.museum[idd] && itemInfo(idd)?.name !== 'Spark Pouch';
  P.museum = (kind) => open('museum', {
    title: () => H.first('museum')?.name || 'Museum',
    right: () => `${V()?.donatedCount?.() || 0} / ${V()?.total?.() || 0} donated`,
    tabs: [['fish', 'Fish'], ['bug', 'Bugs'], ['find', 'Finds']],
    body: (api, tab) => {
      const k = tab || kind || 'fish'; const list = k === 'fish' ? FISH : k === 'bug' ? BUGS : FINDS.filter((f) => f.name !== 'Spark Pouch');
      const n = H.bag.list(DONATABLE).length; const got = list.filter((x) => H.home.museum[x.id]).length;
      const head = `<div class="hm-row"><span class="nm"><b>${got} / ${list.length}</b> ${k === 'fish' ? 'fish' : k === 'bug' ? 'bugs' : 'finds'} on display${n ? ` · you carry ${n} new thing${n > 1 ? 's' : ''}` : ''}</span><button class="b" data-a="donate" ${n ? '' : 'disabled'}>Donate all new</button></div>`;
      return head + `<div class="hm-grid">${list.map((x) => { const g = H.home.museum[x.id]; const seen = H.home.rec[x.id]; const where = x.kind === 'fish' ? `${HABITAT_LABEL[x.hab]}, ${WHEN[x.when]}${WXL[x.wx] || ''}` : x.kind === 'bug' ? `${BUG_HOST_LABEL[x.host] || x.host}, ${WHEN[x.when]}${WXL[x.wx] || ''}` : x.group;
        return `<div class="hm-cell ${g ? 'got' : ''}"><div class="sw" style="background:${g || seen ? hex(x.color) : '#ddd'}"></div><b>${g || seen ? esc(x.name) : '???'}</b><br><small>${g ? 'Donated' : esc(where)}${x.rarity && (g || seen) ? ' · ' + RARITY_LABEL[x.rarity] : ''}</small></div>`; }).join('')}</div>`;
    },
    click: (a) => { if (a === 'donate') { const got = V()?.donateAll?.() || []; H.toast(got.length ? `Donated ${got.length}: ${got.slice(0, 3).map((i) => H.nameOf(i)).join(', ')}${got.length > 3 ? '...' : ''}` : 'Nothing new to donate'); } },
  });
  // start on the requested tab
  const museumOpen = P.museum; P.museum = (kind) => { const api = museumOpen(kind); if (kind && api) api.setTab(kind); return api; };

  // ================================================================== villager talk
  P.villagerTalk = (c, o = {}) => {
    let line = o.first ? `Oh! A new face! I am ${c.name}. ${V()?.greeting?.(c) || ''}` : V()?.greeting?.(c) || 'Hello!';
    const dl = V()?.onTalkDeliver?.(c); if (dl) line = dl;
    let mode = 'talk';
    return open('talk', {
      title: () => c.name, right: () => `<span class="hm-hearts">${'♥'.repeat(V()?.hearts?.(c.name) || 0)}${'♡'.repeat(10 - (V()?.hearts?.(c.name) || 0))}</span>`,
      onClose: () => o.onClose?.(),
      body: () => {
        const fr = H.home.friends[c.name] || {}; const r = fr.req; const st = V()?.reqStatus?.(c) || {};
        if (mode === 'gift') {
          const items = H.bag.list((idd) => !idd.startsWith('w:'));
          return `<div class="hm-say">What will you give ${esc(c.name)}? (${esc(c.P.label)} folk love ${esc(c.P.loves.join(', '))} things.)</div>` + (items.length ? items.map((x) => `<div class="hm-row">${icon(x.id, H.infoOf(x.id))}<span class="nm">${esc(H.nameOf(x.id))}<small>x${x.n}</small></span><button class="b" data-a="give" data-v="${esc(x.id)}">Give</button></div>`).join('') : '<p>Your pockets are empty.</p>') + '<button class="b alt" data-a="back">Back</button>';
        }
        return `<div class="who">${esc(c.P.label)} · ${esc(ACTIVITIES[c.act] || '')}</div><div class="hm-say">${esc(line)}</div>
          ${r && !r.done ? `<div class="hm-row"><span class="nm"><b>Request: ${esc(REQUEST_LABEL[r.kind] || r.kind)}</b><small>${esc(r.text)} (Reward ✦ ${r.reward}) · ${esc(st.text || '')}</small></span><button class="b" data-a="hand" ${st.ok ? '' : 'disabled'}>${st.take ? 'Hand over' : 'Done!'}</button></div>` : r?.done ? '<div class="hm-row"><span class="nm">Thanks again for your help today!</span></div>' : ''}
          <div class="acts"><button class="b" data-a="chat">Chat</button><button class="b" data-a="gift">Give a gift</button><button class="b alt" data-a="bye">Goodbye</button></div>`;
      },
      click: (a, v, api) => {
        if (a === 'chat') line = V()?.chat?.(c) || '...';
        else if (a === 'gift') mode = 'gift';
        else if (a === 'back') mode = 'talk';
        else if (a === 'give') { line = V()?.giveGift?.(c, v) || '...'; mode = 'talk'; }
        else if (a === 'hand') { if (V()?.completeRequest?.(c)) line = 'Thank you so much! Here is your reward.'; }
        else if (a === 'bye') api.close();
      },
    });
  };

  // ================================================================== seeds, storage, log, board, mail, choose
  P.seedPicker = (cb) => open('seeds', {
    title: 'Plant a seed',
    body: () => { const s = H.bag.list((idd) => idd.startsWith('seed_')); return s.length ? s.map((x) => { const cr = CROPS.find((q) => q.seedId === x.id); return `<div class="hm-row">${icon(x.id, cr)}<span class="nm">${esc(H.nameOf(x.id))}<small>${cr ? `${cr.days} days${cr.regrow ? `, regrows every ${cr.regrow}` : ''} · sells ✦ ${cr.sell} · ${esc(cr.special)}` : ''}</small></span><span class="pr">x${x.n}</span><button class="b" data-a="plant" data-v="${esc(x.id)}">Plant</button></div>`; }).join('') : '<p>No seeds. Buy some at the general store or seed stall.</p>'; },
    click: (a, v, api) => { if (a === 'plant') { api.close(); cb?.(v); } },
  });
  const KIND_TABS = [['fish', 'Fish'], ['bug', 'Bugs'], ['find', 'Finds'], ['crop', 'Crops & seeds'], ['good', 'Goods'], ['furniture', 'Furniture'], ['finish', 'Finishes']];
  P.storage = () => open('storage', {
    title: 'Storage', tabs: KIND_TABS,
    body: (api, tab) => { const items = H.bag.list((idd) => { const k = kindOf(idd); return tab === 'crop' ? k === 'crop' || k === 'seed' : tab === 'good' ? k === 'good' || k === 'junk' : k === tab; });
      return items.length ? items.map((x) => `<div class="hm-row">${icon(x.id, H.infoOf(x.id))}<span class="nm">${esc(H.nameOf(x.id))}<small>${esc(H.infoOf(x.id)?.fact || H.infoOf(x.id)?.f?.desc || '')}</small></span><span class="pr">x${x.n}</span>${['good_cake', 'good_meal', 'good_toast', 'good_honey'].includes(x.id) ? `<button class="b" data-a="eat" data-v="${x.id}">Eat</button>` : ''}</div>`).join('') : '<p>Nothing here yet.</p>'; },
    click: (a, v) => { if (a === 'eat') { if (H.heal(v === 'good_meal' ? 2 : 1)) { H.bag.take(v, 1); H.toast('Yum! Hearts restored'); } else H.toast('Your hearts are already full'); } },
  });
  P.log = () => open('log', {
    title: 'Collection log',
    body: () => {
      const rec = H.home.rec; const cnt = (list) => list.filter((x) => rec[x.id]?.n).length; const st = H.home.stats;
      const big = FISH.filter((f) => rec[f.id]?.big).sort((a, b) => rec[b.id].big - rec[a.id].big).slice(0, 5);
      return `<div class="hm-grid"><div class="hm-cell got"><b>${cnt(FISH)} / ${FISH.length}</b><br>fish caught</div><div class="hm-cell got"><b>${cnt(BUGS)} / ${BUGS.length}</b><br>bugs caught</div><div class="hm-cell got"><b>${cnt(FINDS)} / ${FINDS.length}</b><br>finds dug up</div><div class="hm-cell got"><b>${cnt(CROPS)} / ${CROPS.length}</b><br>crops grown</div>
        <div class="hm-cell"><b>${V()?.donatedCount?.() || 0}</b><br>donated</div><div class="hm-cell"><b>${H.decor?.placedCount?.() || 0}</b><br>pieces placed</div><div class="hm-cell"><b>${st.sold || 0}</b><br>things sold</div><div class="hm-cell"><b>${st.requests || 0}</b><br>favours done</div></div>
        <h3>Biggest catches</h3>${big.length ? big.map((f) => `<div class="hm-row"><span class="nm">${esc(f.name)}</span><span class="pr">${rec[f.id].big} cm</span></div>`).join('') : '<p>No fish yet.</p>'}
        <h3>High scores</h3><div class="hm-row"><span class="nm">Spark Stack</span><span class="pr">${H.home.highs.arcade || 0}</span></div><div class="hm-row"><span class="nm">Mini Hoop</span><span class="pr">${H.home.highs.hoop || 0}</span></div>`;
    },
  });
  P.board = () => open('board', {
    title: 'Noticeboard',
    body: () => {
      const sh = H.first('shop'); const hot = sh?.hot?.(); const vs = H.village.villagers();
      const r = H.town?.report();
      const card = !r ? '' : `<h3>Town rank ${r.rank} · ${r.score}${r.next ? ' / ' + r.next : ''} points</h3>
        <div>Met ${r.residents} neighbours (+2 each) · ${r.donations} donations (+3) · ${r.decor} placements (+1, max 12)</div>
        ${r.celebrate ? '<button class="b" data-a="celebrate">Celebrate with the town</button>' : '<p>Celebrate at the main board at rank 3.</p>'}
        <h3>Today</h3>${r.goals.map((g,i) => `<div class="hm-row"><span class="nm">${esc(g.label)} · ${g.count}/${g.n}</span>
          ${g.paid ? 'Collected' : `<button class="b" data-a="claim" data-v="${i}" ${g.count < g.n ? 'disabled' : ''}>✦ ${g.prize}</button>`}</div>`).join('')}`;
      return `<div class="hm-say"><b>Day ${H.day}</b> · ${esc(H.forecastLine())}${hot ? ` · Hot item: <b>${esc(itemInfo(hot)?.name || hot)}</b>` : ''}</div>
        ${card}<h3>Requests</h3>${vs.map((c) => { const r = H.home.friends[c.name]?.req; return `<div class="hm-row"><span class="nm"><b>${esc(c.name)}</b><small>${r ? (r.done ? 'Done, thank you!' : esc(r.text)) : 'Nothing today'}</small></span>${r && !r.done ? `<span class="pr">✦ ${r.reward}</span>` : ''}</div>`; }).join('') || '<p>No villagers here.</p>'}`;
    },
    click: (a, v, api) => {
      if (a === 'claim') H.town?.claim(+v);
      if (a === 'celebrate') { api.close(); H.town?.celebrate(); }
    },
  });
  P.mail = () => open('mail', {
    title: 'Mailbox',
    body: () => { const m = H.home.mail.slice().reverse(); return m.length ? m.map((x, i) => { const idx = H.home.mail.length - 1 - i; return `<div class="hm-row"><span class="nm"><b>${esc(x.from)}</b>${x.read ? '' : ' (new)'}<small>${esc(x.text)}${x.item ? ` · Enclosed: ${esc(H.nameOf(x.item))}` : ''}</small></span>${x.item && !x.taken ? `<button class="b" data-a="take" data-v="${idx}">Take</button>` : ''}</div>`; }).join('') : '<p>No letters yet. Make friends and they will write!</p>'; },
    onClose: () => { for (const x of H.home.mail) x.read = true; H.commit(); },
    click: (a, v) => { if (a === 'take') { const x = H.home.mail[+v]; if (x && x.item && !x.taken) { x.taken = true; H.bag.add(x.item, 1); H.toast(`${H.nameOf(x.item)} put in storage`); H.commit(); } } },
  });
  P.choose = (title, opts, cb) => open('choose', {
    title,
    body: () => `<div class="acts">${opts.map(([id, l]) => `<button class="b" data-a="pick" data-v="${esc(id)}">${esc(l)}</button>`).join('')}</div>`,
    click: (a, v, api) => { if (a === 'pick') { api.close(); cb?.(v); } },
  });
  return P;
}
