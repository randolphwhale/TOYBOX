// W3-07 Home: the cosy panels. attachHomePanels(H) -> H.panels = { shop(c), museum(kind?), villagerTalk(c, {first, onClose}),
//   seedPicker(cb), storage(), log(), board(), mail(), choose(title, [[id, label]], cb), closeAll(), last }
// Every panel is a DOM card with keyboard focus through menunav.domNav (a uiStack modal: the mouse is free, the world waits, Esc
// closes it); hints are glyphs from the player's bindings. H.panelOpen names the open panel (the HUD, tools and interact stay
// quiet meanwhile). Headless (node tests): no DOM, the openers only record H.panels.last and return.
import { domNav, hintHTML } from '../hud/menunav.js';
import { makeThumbnail, peekThumbnail } from '../../gfx/thumbnails.js';
import { ensureHomeCss } from './decorui.js';

const hasDom = () => typeof document !== 'undefined' && !!document.createElement && !document.__qaStub;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const hex = (c) => '#' + ((c ?? 0xc48a52) >>> 0).toString(16).padStart(6, '0');
const WHEN = { any: 'any time', dawn: 'at dawn', day: 'by day', dusk: 'at dusk', night: 'at night' };
const WXL = { any: '', clear: ', clear skies', rain: ', in rain', storm: ', in storms', snow: ', in snow', fog: ', in fog' };
const CSS = `
.hm-keys{position:relative;margin:4px 0 10px;height:clamp(115px,25vh,186px);border:7px solid #53372e;border-top:12px solid #7b423b;background:#352932;border-radius:11px}
.hm-keys .hm-pkey{position:absolute;top:0;display:flex;align-items:end;justify-content:center;width:12.5%;height:100%;font:800 13px system-ui;background:#fff9e9;color:#4e4037;border:1px solid #64504d;border-radius:0 0 6px 6px;box-shadow:inset 0 -7px #e4d4b8;cursor:pointer;padding:0 0 13px}
.hm-keys .ebony{width:8%;height:62%;background:#362f41;color:#ffeab8;box-shadow:inset 0 -7px #211723;z-index:2}
.hm-keys button.hm-pkey.struck{background:#f2b65b;color:#432032;box-shadow:inset 0 -2px #965433}
.hm-keys button.hm-pkey:hover{background:#c1e3cb;color:#315542}
.hm-keys button.hm-pkey.tb-navfocus{outline:4px solid #23a68e;outline-offset:-5px}
.hm-pcontrols{display:flex;gap:9px;align-items:center;flex-wrap:wrap}
.hm-pcontrols button{padding:7px 14px;border-radius:10px;border:0;background:#dbc7a6;color:#54342c;font:800 13px system-ui;cursor:pointer}
.hm-pcontrols button:hover{background:#f2b65b}
.hm-pcontrols .track{margin-left:auto;color:white;background:#176256}
.hm-pcontrols button.record{background:#ad352b;color:white}
.hm-pcontrols button:disabled{opacity:.5;cursor:default}
.hm-pcontrols small{margin-left:auto}
.hm-phrase{padding:9px 13px;line-height:1.65;background:#f1e7d3;border-radius:10px;margin:11px 0}
.hm-phrase div{word-spacing:.23em}
.hm-pnote{color:#953124}

.hm-back{position:fixed;inset:0;background:#2a1a1055;display:flex;align-items:center;justify-content:center;z-index:60;pointer-events:auto;font:600 14px/1.3 system-ui,sans-serif;color:#4a3020}
.hm-pn{width:min(760px,94vw);max-height:84vh;display:flex;flex-direction:column;background:#fff8ea;border:3px solid #c48a52;border-radius:20px;box-shadow:0 12px 40px #0006;overflow:hidden}
.hm-pn .hh{display:flex;align-items:center;gap:10px;padding:10px 14px;background:#f2e2c4;border-bottom:2px solid #e2cba4}
.hm-pn .hh .t{font:900 20px system-ui;color:#7a4a20}.hm-pn .hh .r{margin-left:auto;font-weight:800}
.hm-pn .tabs{display:flex;gap:4px;padding:6px 12px 0}
.hm-pn .tabs button{border:0;border-radius:10px 10px 0 0;padding:6px 12px;background:#ead8b8;font:800 13px system-ui;color:#5a3a20;cursor:pointer}
.hm-pn .tabs button.on{background:#c48a52;color:#fff}
.hm-pn .bd{padding:10px 14px;overflow:auto;flex:1}
.hm-pn .ft{padding:6px 14px;border-top:1px dashed #e2cba4;font-size:12px;display:flex;gap:8px;align-items:center}
.hm-pn button.b{border:0;border-radius:10px;padding:5px 11px;background:#7fc65a;color:#fff;font:800 13px system-ui;cursor:pointer}
.hm-pn button.b.alt{background:#c4a074}.hm-pn button.b:disabled{opacity:.4;cursor:default}
.hm-row{display:flex;align-items:center;gap:10px;padding:5px 6px;border-radius:10px}.hm-row:nth-child(odd){background:#fbf0dc}
.hm-row img,.hm-row .sw,.hm-row .dot{width:42px;height:42px;border-radius:8px;object-fit:contain;flex:0 0 auto}
.hm-row .dot{display:flex;align-items:center;justify-content:center;font:900 16px system-ui;color:#fff}
.hm-row .nm{flex:1}.hm-row .nm small{display:block;color:#8a6a4a;font-weight:600}.hm-row .pr{font-weight:900;min-width:70px;text-align:right}
.hm-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(112px,1fr));gap:6px}
.hm-cell{border:2px solid #e2cba4;border-radius:10px;padding:5px;font-size:12px;text-align:center;background:#fffdf6}
.hm-cell.got{border-color:#7fc65a;background:#f2fbe8}.hm-cell .sw{height:8px;border-radius:4px;margin-bottom:3px}
.hm-say{background:#fffdf6;border:2px solid #e2cba4;border-radius:14px;padding:10px 12px;font-size:15px;margin:6px 0}
.hm-hearts{color:#e84a6a;letter-spacing:1px}
`;

export function attachHomePanels(H) {
  const ctx = H.ctx;
  // kit data comes through H.data (this file sits in the app chunk; importing src/kits/home/** here would pull the kit chunk in at boot)
  const { FISH, BUGS, FINDS, CROPS, HABITAT_LABEL, BUG_HOST_LABEL, RARITY_LABEL, itemInfo, REQUEST_LABEL, ACTIVITIES, finishSwatch, kindOf } = H.data;
  const P = { last: null, open: null };
  H.panels = P;
  const stub = (name) => (...a) => { P.last = name; P.lastArgs = a; return null; };
  if (!hasDom()) { for (const n of ['shop', 'museum', 'villagerTalk', 'seedPicker', 'storage', 'log', 'board', 'mail', 'choose', 'forecast']) P[n] = stub(n); P.closeAll = () => {}; return P; }
  const d = document; ensureHomeCss(d);
  if (!d.getElementById('hm-pcss')) { const s = d.createElement('style'); s.id = 'hm-pcss'; s.textContent = CSS; d.head?.appendChild(s); }
  const V = () => H.village;
  const thumb = (f) => { const def = ctx.registry?.getDef?.(f.part); if (!def) return ''; let u = peekThumbnail(def.id); if (u === undefined) { try { u = makeThumbnail(def, null); } catch (e) { u = ''; } } return u || ''; };
  const icon = (idd, info) => {
    const k = kindOf(idd);
    if (k === 'furniture' && info?.f) { const u = thumb(info.f); return u ? `<img src="${u}" alt="">` : `<span class="dot" style="background:${hex(info.f.accent)}">▣</span>`; }
    if (k === 'finish') return `<span class="sw" style="background:url(${finishSwatch(idd.slice(2)) || ''}) center/cover"></span>`;
    const x = info || itemInfo(idd) || {}; const sym = { fish: '≈', bug: '✱', find: '◆', crop: '❀', seed: '•', good: '●', junk: '∅' }[k] || '?';
    return `<span class="dot" style="background:${hex(x.color ?? 0xc48a52)}">${sym}</span>`;
  };
  // ---- generic panel
  function open(name, o) {
    P.closeAll(); P.last = name;
    const back = d.createElement('div'); back.className = 'hm-back'; back.setAttribute('data-home', 'panel-' + name);
    const pn = d.createElement('div'); pn.className = 'hm-pn'; back.appendChild(pn); (d.getElementById('ui') || d.body).appendChild(back);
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
        back.remove(); if (P.open === api) P.open = null; if (H.panelOpen === name) H.panelOpen = null;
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
      if(!closed){
        api.render();
        if(o.live){
          const next=[...pn.querySelectorAll('button')].find(el=>el.dataset.a===t.dataset.a&&el.dataset.v===t.dataset.v);
          if(next&&!next.disabled)nav?.focus(next,false);
        }
      }
    });
    H.panelOpen = name; P.open = api; api.render();
    const tabStep = o.tabs ? (dir) => { const i = o.tabs.findIndex(([id]) => id === tab); const n = o.tabs.length; api.setTab(o.tabs[(i + dir + n) % n][0]); } : null;
    nav = domNav(back, { id: 'home-' + name, pause: !o.live, selector: '.hm-pn button', onBack: () => api.close(), onTab: tabStep, start: () => pn.querySelector('.bd button:not(:disabled)') || pn.querySelector('button') });
    return api;
  }
  P.closeAll = () => { try { P.open?.close(); } catch (e) {} };


  // One octave of black and white keys with a three-octave range. The
  // panel stays live so the player's notes can accompany the room music.
  P.piano=c=>{
    let octave=4,last='',armed=false;
    const keyName=n=>['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'][((n%12)+12)%12]+(4+Math.floor(n/12));
    const keyboard=()=>Array.from({length:13},(_,n)=>{
      const black=[1,3,6,8,10].includes(n);
      const p=12*(octave-4)+n;
      const x=[0,.68,1,1.68,2,3,3.68,4,4.68,5,5.68,6,7][n]*12.5;
      return `<button data-a="key" data-v="${n}" aria-label="${keyName(p)}" style="left:${x}%" class="hm-pkey ${black?'ebony':'ivory'} ${last===p?'struck':''}">${keyName(p)}</button>`;
    }).join('');
    function edit(step){
      if(!armed)return;
      if(c.phrase.length<16)c.phrase.push(step);
      if(c.phrase.length===16)armed=false;
      c.savePhrase();
    }
    return open('piano',{
      live:true,
      title:c.f.label,
      right:()=>esc(c.score?.name||'House tune'),
      body:()=>{
        const phrase=c.phrase.map(i=>i===null?'—':keyName(i));
        const fallback=c.score?.missing?'The saved song is missing. The music-box tune is available instead.':
          c.music&&c.score?.id&&!c.songKey?'The song is unavailable. Playing the music-box tune.':'';
        return `<div class="hm-keys">${keyboard()}</div>
          <div class="hm-pcontrols"><button data-a="down" ${octave===3?'disabled':''}>Lower</button>
            <strong>Octave ${octave}</strong><button data-a="up" ${octave===5?'disabled':''}>Higher</button>
            <button data-a="track" class="track">${c.music?'Stop song':'Play song'}</button>
            <button data-a="close">Done</button></div>
          ${fallback?`<p class="hm-pnote">${fallback}</p>`:''}
          <div class="hm-phrase"><strong>${armed?'Recording':'My phrase'} · ${phrase.length} / 16</strong>
            <div>${phrase.join('  ')||'Record a few notes, then repeat them over the song.'}</div></div>
          <div class="hm-pcontrols"><button data-a="record" class="${armed?'record':''}" ${phrase.length>=16?'disabled':''}>${armed?'Stop recording':'Record'}</button>
            <button data-a="rest" ${armed?'':'disabled'}>Rest</button>
            <button data-a="undo" ${phrase.length?'':'disabled'}>Undo note</button>
            <button data-a="loop" ${phrase.length?'':'disabled'}>${c.loop?'Stop loop':'Repeat'}</button>
            <small>${c.record?'Saved with this piano':'Kept for this visit'}</small></div>`;
      },
      click(a,v,api){
        if(a==='key'){last=(octave-4)*12+Number(v);c.note(last);edit(last);}
        else if(a==='up'||a==='down'){octave+=a==='up'?1:-1;last='';}
        else if(a==='record'){armed=!armed;}
        else if(a==='rest')edit(null);
        else if(a==='undo'){c.phrase.pop();c.savePhrase();if(!c.phrase.length)c.loop=false;}
        else if(a==='loop'){c.loop=!c.loop;c.beat=0;c.nextKey=c.t;armed=false;}
        else if(a==='track')c.toggle();
        else if(a==='close')api.close();
      },
    });
  };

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
      return `<p>Hot item today: <b>${esc(itemInfo(hot)?.name || hot)}</b> sells for 1.5x!</p>` + (items.length ? items.map((x) => { const pr = c.price(x.id); return `<div class="hm-row">${icon(x.id, H.infoOf(x.id))}<span class="nm">${esc(H.nameOf(x.id))}<small>x${x.n}${x.id === hot ? ' · HOT' : ''}</small></span><span class="pr">✦ ${pr}</span><button class="b alt" data-a="sell" data-v="${esc(x.id)}" ${pr > 0 ? '' : 'disabled'}>Sell 1</button><button class="b alt" data-a="sellall" data-v="${esc(x.id)}" ${pr > 0 && x.n > 1 ? '' : 'disabled'}>All</button></div>`; }).join('') : '<p>Nothing to sell. Go fishing, bug catching or digging!</p>');
    },
    click: (a, v, api) => {
      if (a === 'buy') { const it = c.stock()[+v]; const r = it ? c.buy(it) : 'Gone'; H.toast(r === 'ok' ? `Bought ${it.name}${it.kind === 'furniture' ? ' (in storage: decorate to place it)' : ''}` : r); }
      else if (a === 'sell') { const g = c.sell(v, 1); if (g) H.toast(`Sold for ${g} sparks`); }
      else if (a === 'sellall') { const n = H.bag.count(v); const g = c.sell(v, n); if (g) H.toast(`Sold ${n} for ${g} sparks`); }
    },
  });

  // ================================================================== museum
  function awardsLine(){
    const awards=V()?.awards?.();
    if(!awards)return '';
    const {next,earned,tiers}=awards,n=V().donatedCount();
    const needed=next?Math.max(0,next.at-n):0;
    const message=next?needed+' more donation'+(needed===1?'':'s')+' for '+H.nameOf('f:'+next.fid)+' and '+next.sparks+' sparks':'All trophies earned';
    return '<div class="hm-row"><b class="nm">Museum trophies '+earned+' / '+tiers.length+'</b><span>'+esc(message)+'</span></div>';
  }
  P.museum = (kind) => open('museum', {
    title: () => H.first('museum')?.name || 'Museum',
    right: () => `${V()?.donatedCount?.() || 0} / ${V()?.total?.() || 0} donated`,
    tabs: [['fish', 'Fish'], ['bug', 'Bugs'], ['find', 'Finds']],
    body: (api, tab) => {
      const k = tab || kind || 'fish'; const list = V().exhibits(k);
      const n = H.bag.list(V().donatable).length; const got = list.filter((x) => H.home.museum[x.id]).length;
      const head = `<div class="hm-row"><span class="nm"><b>${got} / ${list.length}</b> ${k === 'fish' ? 'fish' : k === 'bug' ? 'bugs' : 'finds'} on display${n ? ` · you carry ${n} new thing${n > 1 ? 's' : ''}` : ''}</span><button class="b" data-a="donate" ${n ? '' : 'disabled'}>Donate all new</button></div>`;
      return awardsLine() + head + `<div class="hm-grid">${list.map((x) => { const g = H.home.museum[x.id]; const seen = H.home.rec[x.id]; const where = x.kind === 'fish' ? `${HABITAT_LABEL[x.hab]}, ${WHEN[x.when]}${WXL[x.wx] || ''}` : x.kind === 'bug' ? `${BUG_HOST_LABEL[x.host] || x.host}, ${WHEN[x.when]}${WXL[x.wx] || ''}` : x.group;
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
        return `<div style="color:#8a6a4a">${esc(c.P.label)} · ${esc(ACTIVITIES[c.act] || '')}</div><div class="hm-say">${esc(line)}</div>
          ${r && !r.done ? `<div class="hm-row"><span class="nm"><b>Request: ${esc(REQUEST_LABEL[r.kind] || r.kind)}</b><small>${esc(r.text)} (Reward ✦ ${r.reward}) · ${esc(st.text || '')}</small></span><button class="b" data-a="hand" ${st.ok ? '' : 'disabled'}>${st.take ? 'Hand over' : 'Done!'}</button></div>` : r?.done ? '<div class="hm-row"><span class="nm">Thanks again for your help today!</span></div>' : ''}
          <div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap"><button class="b" data-a="chat">Chat</button><button class="b" data-a="gift">Give a gift</button><button class="b alt" data-a="bye">Goodbye</button></div>`;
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
  const foods={good_meal:2,good_cider:2,good_honey:1,good_toast:1,good_cake:1,good_ice:1};
  P.storage = () => open('storage', {
    title: 'Storage', tabs: KIND_TABS,
    body: (api, tab) => { const items = H.bag.list((idd) => { const k = kindOf(idd); return tab === 'crop' ? k === 'crop' || k === 'seed' : tab === 'good' ? k === 'good' || k === 'junk' : k === tab; });
      return items.length ? items.map((x) => `<div class="hm-row">${icon(x.id, H.infoOf(x.id))}<span class="nm">${esc(H.nameOf(x.id))}<small>${esc(H.infoOf(x.id)?.fact || H.infoOf(x.id)?.f?.desc || '')}</small></span><span class="pr">x${x.n}</span>${Object.hasOwn(foods,x.id) ? `<button class="b" data-a="eat" data-v="${x.id}">${x.id==='good_cider'?'Drink':'Eat'}</button>` : ''}</div>`).join('') : '<p>Nothing here yet.</p>'; },
    click: (a, v) => { if(a==='eat'&&Object.hasOwn(foods,v)&&H.bag.count(v)>0){
      if(H.heal(foods[v])){H.bag.take(v,1);H.commit();H.toast('Yum! Hearts restored');}
      else H.toast('Your hearts are already full');
    } },
  });
  P.log = () => open('log', {
    title: 'Collection log',
    body: () => {
      const rec = H.home.rec; const cnt = (list) => list.filter((x) => rec[x.id]?.n).length; const st = H.home.stats;
      const big = FISH.filter((f) => rec[f.id]?.big).sort((a, b) => rec[b.id].big - rec[a.id].big).slice(0, 5);
      return `<div class="hm-grid"><div class="hm-cell got"><b>${cnt(FISH)} / ${FISH.length}</b><br>fish caught</div><div class="hm-cell got"><b>${cnt(BUGS)} / ${BUGS.length}</b><br>bugs caught</div><div class="hm-cell got"><b>${cnt(FINDS)} / ${FINDS.length}</b><br>finds dug up</div><div class="hm-cell got"><b>${cnt(CROPS)} / ${CROPS.length}</b><br>crops grown</div>
        <div class="hm-cell"><b>${V()?.donatedCount?.() || 0}</b><br>donated</div><div class="hm-cell"><b>${H.decor?.placedCount?.() || 0}</b><br>pieces placed</div><div class="hm-cell"><b>${st.sold || 0}</b><br>things sold</div><div class="hm-cell"><b>${st.requests || 0}</b><br>favours done</div></div>
        ${awardsLine()}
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
  P.forecast=()=>open('forecast',{
    title:'Seven-day outlook',
    body:()=>{
      const cards=Array.from({length:7},(_,i)=>H.forecast(i)).filter(Boolean);
      if(!cards.length)return '<p>'+esc(H.forecastLine())+'</p>';
      const hr=cards[0].reset??ctx.clock?.calendar?.reset??6;
      const minutes=Math.round(hr*60)%1440;
      const reset=String(Math.floor(minutes/60)).padStart(2,'0')+':'+String(minutes%60).padStart(2,'0');
      return '<p>Each forecast starts at '+esc(reset)+' when gardens and shops refresh.</p>'+
        cards.map((day,i)=>{
          const label=i===0?'Current':i===1?'Next':'';
          const date=day.date||'Day '+day.day,season=day.season||'';
          const events=Array.isArray(day.events)?day.events.map(e=>e?.name||e?.label||e?.id||e).join(', '):'';
          return '<div class="hm-row"><span class="nm"><b>'+esc(date)+'</b> '+esc(label)+
            '<small>'+esc([season,events].filter(Boolean).join(' · '))+'</small></span><b>'+esc(day.weather||'—')+'</b></div>';
        }).join('')+'<button class="b" data-a="done">Done</button>';
    },
    click:(a,v,api)=>{if(a==='done')api.close();}
  });
  P.choose = (title, opts, cb) => open('choose', {
    title,
    body: () => `<div style="display:flex;gap:8px;flex-wrap:wrap">${opts.map(([id, l]) => `<button class="b" data-a="pick" data-v="${esc(id)}">${esc(l)}</button>`).join('')}</div>`,
    click: (a, v, api) => { if (a === 'pick') { api.close(); cb?.(v); } },
  });
  return P;
}
