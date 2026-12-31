// The journal in play (ctx.journal.open): Lad on the left, and a page for each part this level uses: his level and stats, his skills.
// It is laid out like his Weapons menu, on his own cloth, and drawn by handheld/mirror.js. What a page may do is decided by the part itself.
import { ladView, picture } from '../ladView.js';
import { mirror, units } from '../handheld/mirror.js';
import { domNav, hintHTML, registerPanelOpener } from './menunav.js';
import { effectText } from '../../play/effects.js';
import { rewardText } from '../../core/goals.js';
import { GROUP_ICON, itemInfo } from '../../systems/items/items.js';
import { hasIcon, icon } from '../itemIcons.js';
import { ICONS as MATERIAL } from './satchel.js';
import { MAP_CSS, mapPage } from './mapPage.js';
import { statGives } from '../../core/stats.js';
import { moveLabel } from '../../play/player/moveset.js';

const CSS = `
.jr { position: fixed; inset: 0; z-index: 60; display: grid; place-items: center; pointer-events: auto; --hh: veil #2a2140 .45; } .jr * { box-sizing: border-box; } .jr button { border: 0; background: none; padding: 0; cursor: pointer; }
.jr-card { width: min(624u, calc(100vw - 10u)); height: min(338u, calc(100vh - 16u)); display: grid; grid-template-columns: 4fr 10fr; gap: 12u; padding: 13u 14u 15u; --hh: cloth main; }
.jr-lad { position: relative; min-width: 0; min-height: 0; overflow: hidden; --hh: sunk #bfe8f7 10; } .jr-lad canvas { position: absolute; inset: 0; width: 100%; height: 100%; cursor: grab; touch-action: none; }
.jr-main { min-width: 0; min-height: 0; display: flex; flex-direction: column; } .jr-top { flex: none; display: flex; align-items: flex-end; height: 31u; margin-bottom: 7u; --hh: line; } .jr-tabs { flex: 1; min-width: 0; display: flex; gap: 4u; height: 31u; } .jr-tip { flex: none; padding: 0 3u 8u 6u; font-size: 14u; white-space: nowrap; } .jr-tabs button { position: relative; padding: 4u 15u 0; font-size: 17u; font-weight: 800; color: #5b3a2b; --hh: tab creamDark; } .jr-tabs button.on { color: #fff; --hh: tab teal on; } .jr-tabs button.nav-focus { color: #5b3a2b; --hh: tab gold on; }
.jr-n { display: inline-block; min-width: 16u; margin-left: 5u; padding: 1u 4u 3u; color: #fff; font-size: 13u; text-align: center; --hh: btn red 7; }
.jr-page { flex: 1; min-height: 0; overflow-y: auto; display: flex; flex-direction: column; gap: 5u; padding: 2u 14u 6u 3u; margin-right: -9u; }
.jr-lv { flex: none; display: flex; align-items: center; gap: 9u; height: 32u; font-size: 15u; } .jr-lv b { font-size: 21u; font-weight: 800; } .jr-lv span { flex: 1; height: 13u; --hh: bar gold; }
.jr-st { flex: none; display: grid; grid-template-columns: 22u 80u 32u 1fr 30u; align-items: center; gap: 7u; min-height: 34u; padding: 3u 7u 6u 8u; font-size: 14u; line-height: 1.05; color: #5b3a2b; --hh: card #fffaf0 paper 7; }
.jr-st i { width: 21u; height: 21u; } .jr-st i svg { width: 21u; height: 21u; display: block; } .jr-st b { font-size: 16u; font-weight: 800; } .jr-st strong { font-size: 20u; font-weight: 800; text-align: right; } .jr-st strong.up { color: #2f8f3a; } .jr-st small { font-size: 13u; color: #8f6d5b; }
.jr-st button { width: 28u; height: 25u; padding-bottom: 3u; font-size: 19u; font-weight: 800; color: #fff; --hh: btn leaf 7; } .jr-st button.nav-focus { color: #5b3a2b; --hh: btn gold 7; } .jr-st button.no { visibility: hidden; }
.jr-sk { display: grid; grid-template-columns: repeat(auto-fill, minmax(122u, 1fr)); grid-auto-rows: max-content; gap: 7u; } .jr-sk button { min-height: 58u; padding: 6u 7u 9u; display: flex; flex-direction: column; justify-content: space-between; gap: 4u; text-align: left; color: #5b3a2b; font-size: 13u; line-height: 1.05; --hh: card #fffaf0 paper 8; }
.jr-sk b { font-size: 15u; font-weight: 800; } .jr-sk button.on { --hh: card #ffe8a8 paper 8; } .jr-sk button.far { color: #a58a78; --hh: card #efe0c2 paper 8; } .jr-sk button.nav-focus { --hh: card #fffaf0 paper 8 | chosen gold 8; } .jr-sk button.on.nav-focus { --hh: card #ffe8a8 paper 8 | chosen red 8; } .jr-sk button.far.nav-focus { --hh: card #efe0c2 paper 8 | chosen gold 8; }
.jr-q { flex: none; display: flex; flex-direction: column; gap: 2u; padding: 7u 12u 9u; --hh: card #fffaf0 paper 8; font-size: 14u; } .jr-q > div { display: flex; align-items: center; gap: 6u; } .jr-q b { font-size: 16.5u; flex: 1; } .jr-q p { margin: 0 0 2u; color: #8a6a55; } .jr-q small { color: #8a6a55; font-size: 13u; } .jr-q .did, .jr-q.done b { color: #8a6a55; } .jr-q button { width: 27u; height: 25u; --hh: btn #4cb84c 6; color: #fff; font-weight: 800; } .jr-q button.nav-focus { --hh: btn #ffc93c 6; }
.jr-bag { flex: none; display: grid; grid-template-columns: repeat(auto-fill, minmax(56u, 1fr)); gap: 6u; } .jr-bag button { position: relative; height: 55u; display: grid; place-items: center; --hh: card #fffaf0 paper 8; } .jr-bag i svg { width: 34u; height: 34u; display: block; } .jr-bag b { position: absolute; right: 5u; bottom: 6u; font-size: 15u; font-weight: 800; color: #5b3a2b; } .jr-bag button.nav-focus { --hh: card #fffaf0 paper 8 | chosen gold 8; }
.jr-gear { grid-template-columns: 26u 130u 1fr 30u; margin-top: 3u; } .jr-gear i { width: 24u; height: 24u; } .jr-gear i svg { width: 24u; height: 24u; }
.jr-info { flex: none; min-height: 34u; display: flex; flex-wrap: wrap; align-items: center; gap: 4u; padding: 6u 2u 0; font-size: 14u; line-height: 1.1; } .jr-info b { font-size: 16u; font-weight: 800; margin-right: 3u; } .jr-info i { font-style: normal; padding: 3u 8u 5u; color: #fff; --hh: btn leaf 6; } .jr-info i.why { --hh: btn violet 6; }
.jr-party { flex: none; display: grid; grid-template-columns: repeat(auto-fill, minmax(164u, 1fr)); gap: 7u; } .jr-party button { height: 78u; display: flex; align-items: center; gap: 6u; padding: 5u 9u 8u 5u; text-align: left; color: #5b3a2b; --hh: card #fffaf0 paper 8; } .jr-party canvas { flex: none; width: 60u; height: 62u; object-fit: contain; } .jr-party button > div { flex: 1; min-width: 0; font-size: 13u; }
.jr-pt b { display: block; font-size: 17u; font-weight: 800; line-height: 1.05; overflow: hidden; text-overflow: ellipsis; } .jr-party small { font-size: 13u; color: #8f6d5b; } .jr-pt span { display: block; } .jr-party i { display: table; margin-top: 2u; padding: 1u 6u 3u; font-style: normal; font-size: 12u; color: #fff; --hh: btn red 6; } .jr-party button.on { --hh: card #ffe8a8 paper 8; } .jr-party button.nav-focus { --hh: card #fffaf0 paper 8 | chosen gold 8; } .jr-party button.on.nav-focus { --hh: card #ffe8a8 paper 8 | chosen red 8; }
.jr-talk { flex: none; position: sticky; bottom: 0; margin-top: auto; padding: 8u 12u 11u; font-size: 15.5u; line-height: 1.15; color: #5b3a2b; --hh: card #fff3d6 paper 8; } .jr-talk[hidden] { display: none; }
.jr-foot > span { white-space: nowrap; } .jr-foot { flex: none; display: flex; align-items: center; gap: 8u; margin-top: 6u; font-size: 14u; } .jr-go { margin-left: auto; height: 29u; padding: 0 18u 4u !important; color: #fff; font-size: 18u; font-weight: 800; --hh: btn leaf 9; } .jr-go.nav-focus { color: #5b3a2b; --hh: btn gold 9; }
`;
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }, cap = (t) => t[0].toUpperCase() + t.slice(1);
let cssDone = false; const ORDER = ['meal', 'tonic', 'brew', 'throw', 'tool', 'pal', 'key', 'material'];

// ---- the pages. each: (box, tools) -> fills the box; tools = { ctx, again(), about(name, [facts], why), hop() }
const PAGES = {
  stats(box, T) {
    const { ctx } = T, G = ctx.growth, kind = ctx.game?.healthKind;
    if (G.hasLevels) { const r = el('div', 'jr-lv'), bar = el('span'); bar.style.setProperty('--hh-v', String(G.part)); r.append(el('b', '', `Level ${G.level}`), bar, el('div', '', G.level >= G.top ? 'The highest there is' : `${G.xp} of ${G.next} XP`)); box.append(r); }
    const left = G.points('stat');
    for (const s of G.stats || []) {
      const own = G.own(s.id), now = G.value(s.id), r = el('div', 'jr-st'), dot = el('i', 'pic'), n = el('strong', now > own ? 'up' : '', String(now)), plus = el('button', left > 0 && own < s.top ? 'at' : 'no', '+'); dot.innerHTML = icon(s.icon, 24);
      const one = effectText(s.gives.filter((g) => !g.id.startsWith('move:')).map((g) => ({ ...g })), kind), has = effectText(statGives(s, now).filter((e) => !e.id.startsWith('move:')), kind);
      r.append(dot, el('b', '', s.label), n, el('small', '', has ? cap(has) : one ? 'Nothing yet' : ''), plus); r.dataset.stat = s.id; plus.setAttribute('aria-label', `One more point for ${s.label}`);
      const learns = (n) => statGives(s, n).filter((e) => e.id.startsWith('move:') && e.value).length; const next = () => { const more = effectText(statGives(s, now + 1).filter((e) => !e.id.startsWith('move:')), kind); T.about(s.label, own >= s.top ? ['As high as it goes'] : more || learns(now + 1) > learns(now) ? [`With ${now + 1}: ${[more, learns(now + 1) > learns(now) && 'learns a new move'].filter(Boolean).join(', ')}`] : []); };
      plus._look = next; r.onmouseenter = next; plus.onclick = () => { if (G.spend(s.id)) { ctx.audio?.play('unlock', { pitch: 1.2 }); T.hop(); T.again(); } }; box.append(r);
    }
    T.tip(G.stats ? (left ? `${left} point${left === 1 ? '' : 's'} to spend` : 'No points to spend now') : '');
  },
  skills(box, T) {
    const { ctx } = T, G = ctx.growth, grid = el('div', 'jr-sk'), kind = ctx.game?.healthKind, left = G.points('skill'); box.append(grid);
    for (const s of G.skills) {
      const has = G.knows(s.id), why = has ? null : G.whyNot(s.id), b = el('button', 'at' + (has ? ' on' : why ? ' far' : '')), price = s.price.of === 'gift' ? 'Found along the way' : `${s.price.n} ${s.price.of === 'coins' ? 'coin' : 'point'}${s.price.n === 1 ? '' : 's'}`;
      b.append(el('b', '', s.label), el('span', '', has ? 'Learned' : why || price)); b.dataset.skill = s.id; b.setAttribute('aria-pressed', String(has));
      const facts = [effectText(s.gives.filter((g) => !g.id.startsWith('move:')), kind), ...s.gives.filter((g) => g.id.startsWith('move:')).map((g) => 'New move: ' + moveLabel(g.id.slice(5)))].filter(Boolean);
      b._look = () => T.about(s.label, facts, has ? null : why || price); b.onmouseenter = b._look; b.onclick = () => { if (G.learn(s.id)) { ctx.audio?.play('unlock'); T.hop(); T.again(); } else if (!has) ctx.audio?.play('ui_back'); }; grid.append(b);
    }
    T.tip(G.skills.some((s) => s.price.of === 'points') ? (left ? `${left} point${left === 1 ? '' : 's'} to spend` : 'No points to spend now') : '');
  },
};
// ---- quests: the ones he is on, each with its steps; then those he did
Object.assign(PAGES, { quests(box, T) {
  const { ctx } = T, Q = ctx.quests, all = Q.log().filter((q) => q.state !== 'none').sort((a, b) => (a.state === 'done') - (b.state === 'done'));
  for (const q of all) {
    const done = q.state === 'done', row = el('div', 'jr-q' + (done ? ' done' : '')), head = el('div'), later = q.steps.filter((s) => !s.active).length, gets = rewardText(q.def?.rewards, { stats: !!ctx.growth?.stats, levels: !!ctx.growth?.hasLevels });
    const look = () => T.about(done ? 'Done' : 'For it', done ? [q.def?.thanks || q.name] : gets.length ? gets : ['Thanks']); row.append(head); head.append(el('b', '', q.name)); row.dataset.quest = q.id || q.name;
    if (q.id && !done) { const on = el('button', 'at', q.off ? '' : '\u2713'); on.setAttribute('aria-pressed', String(!q.off)); on.setAttribute('aria-label', q.name + ': show it while playing'); on._look = look; on.onclick = () => { Q.show(q.id, q.off); ctx.audio?.play('ui', { pitch: 1.2 }); T.again(); }; head.append(el('small', '', 'On screen'), on); }
    if (!done) { if (q.def?.summary) row.append(el('p', '', q.def.summary)); for (const s of q.steps) if (s.active) row.append(el('span', s.done ? 'did' : '', (s.done ? '\u2713 ' : '\u2022 ') + s.text + (!s.done && s.ob.count > 1 ? ` (${s.ob.type === 'fetch' ? s.ob.have : s.ob.n} of ${s.ob.count})` : ''))); if (later) row.append(el('small', '', `${later} more ${later === 1 ? 'step' : 'steps'}`)); }
    row.onmouseenter = look; box.append(row);
  }
  if (!all.some((q) => q.id && q.state !== 'done')) T.about(all.some((q) => q.state === 'active') ? 'Quests' : 'All done', []);
} });
// ---- the bag: tiles with a picture and a number, and below them the weapons, clothes and charms with a bonus of their own
Object.assign(PAGES, { bag(box, T) {
  const { ctx } = T, B = ctx.bag, kind = ctx.game?.healthKind, grid = el('div', 'jr-bag'), many = (n) => (n > 1 ? String(n) : ''); box.append(grid);
  const items = Object.entries(B.things).filter(([, n]) => n > 0).map(([id, n]) => ({ id, n, info: itemInfo(id) })).filter((x) => x.info).sort((a, b) => ORDER.indexOf(a.info.group) - ORDER.indexOf(b.info.group));
  for (const { id, n, info } of items) {
    const b = el('button', 'at'), pic = el('i'); pic.innerHTML = MATERIAL[id] || icon(hasIcon(info.icon) ? info.icon : GROUP_ICON[info.group] || 'bag', 40); b.append(pic, el('b', '', many(n))); b.dataset.item = id; b.setAttribute('aria-label', `${info.label}${n > 1 ? ', ' + n : ''}`);
    b._look = () => { const d = B.does(id); T.about(info.label, d.text ? [d.text] : [], null); }; b.onmouseenter = b._look; b.onclick = () => { const why = B.use(id); if (why) { T.about(info.label, [], why); ctx.audio?.play('ui_back'); } else { T.hop(); if (info.use?.throw || info.use?.warp) T.close(); else T.again(); } }; grid.append(b);
  }
  for (const x of B.named()) { const b = el('button', 'at'), pic = el('i'); pic.innerHTML = icon('bag', 40); b.append(pic, el('b', '', many(x.n))); b.setAttribute('aria-label', x.label); b._look = () => T.about(x.label[0].toUpperCase() + x.label.slice(1), ['To keep']); b.onmouseenter = b._look; grid.append(b); }
  for (const r of B.gear) {
    const row = el('div', 'jr-st jr-gear'), pic = el('i'), on = r.on && B.wearing(r), but = el('button', 'at', r.on ? '\u2713' : ''); pic.innerHTML = icon(r.key.startsWith('weapon:') ? 'sword' : r.key.startsWith('charm:') ? 'charm' : /^clothes:(hat|face)/.test(r.key) ? 'hat' : /shoes/.test(r.key) ? 'boots' : 'outfit', 30);
    row.append(pic, el('b', '', r.name), el('small', '', cap(effectText(r.gives, kind) || ' ') + (r.on && !on ? ' (when he ' + (r.key.startsWith('weapon:') ? 'carries' : 'wears') + ' it)' : '')), but); row.dataset.gear = r.uid; but.setAttribute('aria-pressed', String(!!r.on)); but.setAttribute('aria-label', r.name);
    but._look = () => T.about(r.name, [], r.on ? 'Counts now' : 'Does not count now'); but.onclick = () => { B.wear(r.uid); ctx.audio?.play('ui', { pitch: 1.2 }); T.again(); }; box.append(row);
  }
  const now = B.buffs(); T.tip(now.length ? `${itemInfo(now[0].id)?.label || now[0].id}: ${Math.floor(now[0].left / 60)}:${String(Math.floor(now[0].left % 60)).padStart(2, '0')}` : '');
} });
PAGES.map = mapPage;
// ---- the party: everyone in it, how they are, and what the one looked at has to say. Choosing one plays them
PAGES.party = (box, T) => {
  const { ctx } = T, C = ctx.crew, G = ctx.growth, g = ctx.game, grid = el('div', 'jr-party'), h = g?.healthKind, talk = el('div', 'jr-talk'); box.append(grid, talk);
  for (const m of C.list) {
    const b = el('button', 'at' + (m.played ? ' on' : '')), cv = el('canvas'), text = el('div'), top = el('div', 'jr-pt'), hp = m.hearts ?? null; b.dataset.member = m.id; b.setAttribute('aria-pressed', String(m.played)); picture(cv, m.wear, 'hat', null, m.who); top.append(el('b', '', m.name)); if (G?.hasLevels) top.append(el('span', '', `Level ${m.level}`)); text.append(top);
    const how = hp == null ? 'Well rested' : h?.points ? `${Math.round(hp * h.hit)} health` : `${+hp.toFixed(1)} heart${hp === 1 ? '' : 's'}`; text.append(el('small', '', how)); if (m.points) text.append(el('i', '', `${m.points} to spend`)); b.append(cv, text);
    b._look = () => { const say = C.says(m.id), good = effectText(m.buffs.filter((e) => !e.id.startsWith('move:')), h); talk.textContent = say; talk.hidden = !say; T.about(m.name, good ? [good] : [], m.played ? 'You play as ' + m.name : null); }; b.onmouseenter = b._look;
    b.onclick = () => { if (m.played) { T.hop(); return; } const why = C.be(m.id); if (why) { T.about(m.name, [], why); ctx.audio?.play('ui_back'); return; } C.talked(); T.look(); T.hop(); T.again(); }; grid.append(b);
  }
  T.tip('');
};

export function openJournal({ ctx, journal, page, onPage, onClose }) {
  if (typeof document === 'undefined') return null;
  if (!cssDone) { cssDone = true; document.head.append(el('style', '', units(CSS + MAP_CSS))); }
  const root = el('div', 'jr'), card = el('div', 'jr-card'), stage = el('div', 'jr-lad'), cv = el('canvas'), main = el('div', 'jr-main'), top = el('div', 'jr-top'), tabs = el('div', 'jr-tabs'), box = el('div', 'jr-page'), info = el('div', 'jr-info'), foot = el('div', 'jr-foot'), hint = el('span'), tip = el('span'), go = el('button', 'jr-go at', 'Done');
  root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', 'Journal'); tip.className = 'jr-tip';
  stage.append(cv); foot.append(hint, go); top.append(tabs, tip); main.append(top, box, info, foot); card.append(stage, main); root.append(card); const drawn = mirror(root); (document.getElementById('ui') || document.body).append(root);
  const E = ctx.equipment; let view; const look = () => { let c = cv; if (view) { view.stop(); c = el('canvas'); stage.replaceChildren(c); } view = ladView(c, { from: ctx.player?.model }); view.wear(ctx.wardrobe?.worn || {}, [E?.active, E?.back].filter(Boolean)); }; look(); let nav = null, shut = false, at = page, undo = null;
  const T = { ctx, journal, root, wide: (on) => card.classList.toggle('wide', on), again: () => fill(), look, hop: () => view.hop(), tip: (t) => { tip.textContent = t; }, close: () => close(),
    about(name, facts = [], why = null) { info.replaceChildren(el('b', '', name)); for (const f of facts) for (const t of f.split(', ')) info.append(el('i', '', cap(t))); if (why) info.append(el('i', 'why', why)); } };
  function fill(first = false) {
    const focus = () => [...root.querySelectorAll('.at')], was = focus().findIndex((b) => b.classList.contains('nav-focus')), was0 = box.scrollTop, pages = journal.pages(); if (!pages.some((p) => p.id === at)) at = pages[0]?.id;
    if (undo) { try { undo(); } catch (e) { /* its own business */ } undo = null; } tabs.replaceChildren(...pages.map((p) => { const b = el('button', p.id === at ? 'on' : '', p.label), n = p.badge?.() || 0; if (n) b.append(el('span', 'jr-n', String(n))); b.dataset.page = p.id; b.onclick = () => turn(p.id); return b; })); tabs.style.display = pages.length ? '' : 'none';
    box.replaceChildren(); info.replaceChildren(); T.tip(''); try { undo = PAGES[at]?.(box, T) || null; } catch (e) { console.error('[journal ' + at + ']', e); }
    if (!first) box.scrollTop = was0; const all = focus().filter((b) => !b.classList.contains('no')), to = first ? all[0] : focus()[was]; (to || all[0] || go)?._look?.(); nav?.focus(to && !to.classList.contains('no') ? to : all[0] || go);
  }
  function turn(id) { if (id === at) return; at = id; onPage?.(id); ctx.audio?.play('ui', { pitch: 1.1 }); box.scrollTop = 0; fill(true); }
  const step = (d) => { const p = journal.pages(), i = p.findIndex((x) => x.id === at); if (p.length > 1) turn(p[(i + d + p.length) % p.length].id); };
  const down = (e) => { if (nav?.onKey(e, true)) e.preventDefault(); e.stopImmediatePropagation(); }, up = (e) => { nav?.onKey(e, false); e.stopImmediatePropagation(); };
  function close(silent) { if (shut) return; shut = true; removeEventListener('keydown', down, true); removeEventListener('keyup', up, true); try { undo?.(); nav?.stop(); } catch (e) { /* closed */ } view.stop(); drawn.stop(); root.remove(); if (!silent) onClose?.(); else onClose?.(); }
  go.onclick = () => close(); root.addEventListener('pointerdown', (e) => { if (e.target === root) close(); }); root.addEventListener('wheel', (e) => e.stopPropagation(), { passive: true });
  addEventListener('keydown', down, true); addEventListener('keyup', up, true); onPage?.(at); fill(true);
  nav = domNav(root, { id: 'journal', pause: true, immediate: true, selector: '.at:not(.no)', onBack: () => close(), onTab: (d) => step(d || 1), onMove: (e) => e?._look?.() }); nav?.focus(root.querySelector('.jr-page .at:not(.no)') || go);
  hint.innerHTML = hintHTML([...(journal.pages().length > 1 ? [[['tabPrev', 'tabNext'], 'Page']] : []), ['confirm', 'Choose'], ['back', 'Close']]);
  return { close, el: root, page: () => at, turn };
}
registerPanelOpener('journal', () => globalThis.app?.world?.ctx?.journal?.open());
