// W5a-FRONT: Game Select (V3_WAVE5 2.1) and the "Edit a copy" chooser.
// A shelf of toy boxes: the built-in games (src/games/index.js listBuiltinGames, in `order`), then My Games (the maker's own,
// GameProject storage) and Showcases. Each box: generated cover (game.cover when the game ships one), title, tagline, genre / kit
// chips, length, best save's completion bar and stars (gameProgress), Play / Continue, Edit a copy, How it was made. Focusing a box
// swaps the live backdrop to that game's title level (Front.setBackdrop loads the game's chunks).
// Built-in games are read-only: "Edit a copy" makes a maker copy (makeEditCopy: whole game, one world or the first level), saves it
// and opens it on the Game Board. "How it was made" opens the original read-only on the Game Board when the board offers
// viewGame(game, { readOnly }) (HOOKS3 request to W5a-INFRA); until then it offers a copy.
import { legacyHidden } from '../successor/curation.js';
import { dressCover } from './covers.js';
import { h, ic, hex, plural, fillIcons } from './dom.js';
import { lsUsage } from './store.js';
import { listBuiltinGames, loadBuiltinGame, peekBuiltinGame, gameProgress, isBuiltin, builtinEntry, makeEditCopy } from '../games/index.js';
import { listGames, loadGame, saveGame, levelIds, canStore, gameBytes } from '../game/GameProject.js';

const GENRE = { school: 'Lessons', platformer: 'Platformer', racing: 'Racing', rpg: 'RPG', adventure: 'Adventure', challenge: 'Challenge', cosy: 'Cosy life', arcade: 'Arcade' };
const KIT = { kart: 'Kart', battle: 'Battle', cards: 'Cards', home: 'Home', rpg: 'RPG', challenge: 'Challenge', quest: 'Exploration', view: 'Views', mode: 'Modes', puzzle: 'Puzzle' };
const board = () => { try { return window.__tbGameBoard || null; } catch (e) { return null; } };
const kb = (n) => (n < 1024 * 1024 ? Math.max(1, Math.round(n / 1024)) + ' KB' : (n / 1048576).toFixed(1) + ' MB');

function progressEl(pr) {
  if (!pr || !pr.slots) return h('div', { class: 'tbf-prog' }, h('span', {}, 'Not played yet'));
  const pct = pr.pct == null ? null : Math.round(pr.pct * 100);
  return h('div', { class: 'tbf-prog', title: pct == null ? '' : `${pct}% complete (best of ${plural(pr.slots, 'save file')})` },
    h('span', { class: 'bar' }, h('i', { style: { width: (pct ?? Math.min(100, pr.cleared * 4)) + '%' } })),
    h('span', {}, pct == null ? plural(pr.cleared, 'level') : pct + '%'),
    pr.starsGot ? h('span', { class: 'st' }, '\u2605 ' + pr.starsGot + (pr.stars ? '/' + pr.stars : '')) : null);
}
function cover(o) {
  const c = h('div', { class: 'tbf-cover' }, h('i', { class: 'lid' }));
  if (!o.img && o.genre) dressCover(c,o.genre);
  if (o.img) c.append(h('img', { src: o.img, alt: '' }));
  else c.append(h('span', { class: 'nm' }, o.title));
  if (o.badge) c.append(h('span', { class: 'badge' }, o.badge));
  return c;
}

export function gameSelectScreen(F) {
  const boxes = new Map(); // id -> refresh()
  const builtinBox = (e) => {
    const paint = () => {
      const g = peekBuiltinGame(e.id); const pr = gameProgress(e.id, g);
      const cont = pr?.slots > 0;
      const box = h('div', { class: 'tbf-box', 'data-game': e.id, style: { '--c': hex(e.color), '--c2': hex(e.color2) } },
        cover({ genre:e.genre, title: e.title, img: g?.cover || null, badge: 'Toybox', glyphs: e.glyphs }),
        h('div', { class: 'tbf-bx' },
          h('div', { class: 'tg' }, e.tagline),
          h('div', { class: 'tbf-chips' }, h('span', { class: 'tbf-chip k' }, GENRE[e.genre] || e.genre), ...[...new Set((e.kits || []).map(k => KIT[k] || k))].filter(label => label !== (GENRE[e.genre] || e.genre)).map(label => h('span', { class: 'tbf-chip' }, label))),
          progressEl(pr),
          h('div', { class: 'tbf-acts' },
            h('button', { class: 'tb-act go', 'data-act': 'play', 'data-nav-box': e.id, onclick: () => F.playGame(e.id) }, ic('play', 15), cont ? 'Continue' : 'Play'),
            h('button', { class: 'tb-act', 'data-act': 'copy', 'data-nav-box': e.id, title: 'Edit a copy: make your own version of this game', onclick: () => F.go('copy', { id: e.id }) }, ic('copy', 15), 'Edit a copy'),
            h('button', { class: 'tb-act sm', 'data-act': 'how', 'data-nav-box': e.id, title: 'How it was made: look inside on the Game Board, with the maker notes', 'aria-label': 'How it was made', onclick: () => howMade(F, e.id) }, ic('eye', 16)))));
      return box;
    };
    let el = paint();
    boxes.set(e.id, () => { const n = paint(); const had = el.contains(F.nav?.current); const act = F.nav?.current?.dataset?.act; el.replaceWith(n); el = n; fillIcons(n); if (had) requestAnimationFrame(() => F.nav?.focus(n.querySelector(`[data-act="${act}"]`) || n.querySelector('button'), false)); });
    return () => el;
  };
  const mineBox = (x) => {
    const pr = gameProgress(x.id); const g = pr?.game; const ts = g?.titleScreen || {};
    return h('div', { class: 'tbf-box', 'data-game': x.id, style: { '--c': hex(ts.color ?? 0x4fb4ff), '--c2': hex(ts.color2 ?? 0x9b6bff) } },
      cover({ title: ts.logo || x.title, img: g?.cover || null, badge: g?.copyOf && isBuiltin(g.copyOf.id) ? 'My copy' : 'My game' }),
      h('div', { class: 'tbf-bx' },
        h('div', { class: 'tg' }, x.author ? 'by ' + x.author : plural(x.levels, 'level')),
        h('div', { class: 'tbf-chips' }, h('span', { class: 'tbf-chip k' }, plural(x.levels, 'level'))),
        progressEl(pr),
        h('div', { class: 'tbf-acts' },
          h('button', { class: 'tb-act go', 'data-act': 'play', onclick: () => F.playGame(x.id) }, ic('play', 15), pr?.slots ? 'Continue' : 'Play'),
          h('button', { class: 'tb-act', 'data-act': 'edit', title: 'Open it on the Game Board', onclick: () => F.toEditor((ed) => { const b = board(); try { if (b?.currentGame?.()?.id !== x.id) b?.openGame?.(x.id); b?.openGameBoard?.(ed, { view: 'board' }); } catch (err) { console.error(err); } }) }, ic('pencil', 15), 'Edit'))));
  };
  const builtins = legacyHidden() ? [] : listBuiltinGames(); const mine = (() => { try { return listGames(); } catch (e) { return []; } })();
  const getters = builtins.map(builtinBox);
  const newBox = h('div', { class: 'tbf-box new' }, cover({ title: 'A game of your own' }),
    h('div', { class: 'tbf-bx' }, h('div', { class: 'tg' }, 'Join levels into a game: worlds, a hub, save files, unlocks and an ending.'),
      h('div', { class: 'tbf-acts' }, h('button', { class: 'tb-act', 'data-act': 'new', onclick: () => F.toEditor((ed) => board()?.openGameBoard?.(ed)) }, ic('plus', 15), 'Make a new game'))));
  const showBox = h('div', { class: 'tbf-box', style: { '--c': '#d9503f', '--c2': '#ffb21a' } }, cover({ title: 'Showcases', badge: 'Levels' }),
    h('div', { class: 'tbf-bx' }, h('div', { class: 'tg' }, 'One showcase level per Toy Set, and the Attic that joins them.'),
      h('div', { class: 'tbf-acts' }, h('button', { class: 'tb-act', 'data-act': 'sets', onclick: () => F.go('sets') }, ic('toybox', 15), 'Open'))));
  const scroll = h('div', { class: 'tbf-scroll' },
    getters.length ? h('div', { class: 'tbf-shelf-h' }, ic('toybox', 18), 'Built-in games') : null, getters.length ? h('div', { class: 'tbf-shelf', 'data-shelf': 'builtin' }, getters.map((g) => g())) : null,
    h('div', { class: 'tbf-shelf-h' }, ic('game', 18), 'My Games', h('small', { class: 'tbf-note', style: { textTransform: 'none', letterSpacing: 0 } }, mine.length ? plural(mine.length, 'game') : '')),
    h('div', { class: 'tbf-shelf', 'data-shelf': 'mine' }, mine.map(mineBox), newBox, legacyHidden() ? null : showBox));
  const el = h('div', { class: 'tbf-card wide', style: { height: 'calc(100vh - 90px)' } }, h('div', { class: 'tbf-head' }, h('button', { class: 'tb-act tbf-back', onclick: () => F.back() }, ic('chevLeft', 18), 'Back'), h('h2', {}, ic('play', 26), 'Play'), h('span', { class: 'sp' }), builtins.length ? h('small', {}, 'Choose “Edit a copy” to make your own version.') : null), scroll);
  let focusT = 0, loadedFor = new Set();
  return {
    el,
    start: () => el.querySelector(`[data-game="${F.titleGameId()}"] [data-act="play"]`) || el.querySelector('[data-act="play"]'),
    backdrop: 'title',
    // the focused box's game becomes the backdrop (and its progress fills in once its chunk is in)
    onFocus(btn) {
      const id = btn?.closest?.('[data-game]')?.dataset.game; if (!id) return;
      clearTimeout(focusT);
      focusT = setTimeout(() => {
        F.setBackdrop(isBuiltin(id) || loadGame(id) ? id : 'title');
        if (isBuiltin(id) && !peekBuiltinGame(id) && !loadedFor.has(id)) { loadedFor.add(id); loadBuiltinGame(id).then(() => boxes.get(id)?.(), () => {}); }
      }, 250);
    },
    dispose() { clearTimeout(focusT); },
  };
}

// "How it was made": the original, read-only, on the Game Board with its maker notes
function howMade(F, id) {
  if (!isBuiltin(id)) { F.toEditor((ed) => { const b = board(); b?.openGame?.(id); b?.openGameBoard?.(ed); }); return; }
  F.busy('Opening the toy box\u2026', loadBuiltinGame(id)).then((g) => {
    F.toEditor(() => board().viewGame(g, {onClose: () => window.app.showFront('games')}));
  }, () => F.toast('That game could not load', 'bad'));
}

// ------------------------------------------------------------------ the copy chooser: whole game, one world, or the first level
export function copyScreen(F, p) {
  const e = builtinEntry(p.id);
  const list = h('div', { class: 'tbf-rows' }, h('p', { class: 'tbf-note' }, 'Loading\u2026'));
  const free = () => Math.max(0, lsUsage().quota - lsUsage().used);
  const make = (g, scope, id) => {
    let copy; try { copy = makeEditCopy(g, { scope, id }); } catch (err) { console.error(err); F.toast('The copy could not be made', 'bad'); return; }
    const fit = canStore(copy); if (fit.reachable && !fit.ok) { F.toast(`Not enough room for that copy (${kb(fit.need)}, ${kb(fit.free)} free): delete a game first, or copy one world or one level`, 'bad', 5200); return; }
    if (!saveGame(copy)) { F.toast('Not enough browser storage for that copy: try one world or one level, or delete old saves (Settings > Data)', 'bad', 5200); return; }
    F.toEditor((ed) => { const b = board(); try { b?.openGame?.(copy.id); b?.openGameBoard?.(ed, { view: 'board' }); } catch (err) { console.error(err); } ed.ui?.toast?.(`Made “${copy.title}”: yours to change`, 'good', 3200); });
  };
  const fill = (g) => {
    const size = (scope, id) => { try { return gameBytes(makeEditCopy(g, { scope, id })); } catch (err) { return 0; } };
    const opt = (cls, color, icon, title, sub, scope, id) => { const n = size(scope, id); const tooBig = n > free(); return h('button', { class: 'tbf-row ' + cls, style: { '--b': color }, 'data-scope': scope + (id ? ':' + id : ''), onclick: () => make(g, scope, id) }, h('span', { class: 'ico' }, ic(icon, 26)), h('span', { class: 'tx' }, h('b', {}, title), h('small', {}, sub + ` · about ${kb(n)}` + (tooBig ? ' · may not fit in browser storage' : '')))); };
    const ids = levelIds(g);
    const rows = [opt('primary', '#34c768', 'game', 'The whole game', `${plural(g.worlds.length, 'world')}, ${plural(ids.length, 'level')}, story and unlocks`, 'game', null)];
    if (g.worlds.length > 1) for (const w of g.worlds) rows.push(opt('', '#4d8dff', 'map', w.name || w.id, `One world: ${plural(w.levels.length + (w.hub ? 1 : 0), 'level')}`, 'world', w.id));
    if (ids.length > 1) rows.push(opt('', '#ff8a1f', 'land', 'One level', `“${g.levels[ids[0]]?.name || ids[0]}”, on its own`, 'level', ids[0]));
    list.replaceChildren(...rows); fillIcons(list);
    requestAnimationFrame(() => F.nav?.focus(list.querySelector('button'), false));
  };
  (isBuiltin(p.id) ? loadBuiltinGame(p.id) : Promise.resolve(loadGame(p.id))).then((g) => { if (g) fill(g); else list.replaceChildren(h('p', {}, 'That game could not load.')); }, () => list.replaceChildren(h('p', {}, 'That game could not load.')));
  const intro = p.look ? 'The original stays exactly as it is. To look inside, make a copy: every level opens in the editor with its maker notes, and you can change anything.' : 'The original stays exactly as it is, and so do your save files. The copy is yours: it opens on the Game Board.';
  const el = h('div', { class: 'tbf-card narrow' }, h('div', { class: 'tbf-head' }, h('button', { class: 'tb-act tbf-back', onclick: () => F.back() }, ic('chevLeft', 18), 'Back'), h('h2', {}, ic('copy', 26), e?.title || 'Edit a copy')), h('p', { class: 'tbf-sub' }, intro), list);
  return { el, backdrop: p.id };
}
