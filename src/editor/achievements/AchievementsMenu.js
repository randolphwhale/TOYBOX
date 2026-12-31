// Achievements: the window where a maker sets them up (game/achievements.js). Rules give them.
//
//   openAchievementsMenu(ed, { scope: 'game'?, made(id)?, counted? })
//       A level that belongs to the open game uses the game's list, a level outside a game its own. scope 'game': the open game's, whatever is
//       in the editor (the Game Board). made: called with the chosen one when the window closes (a rule that is waiting for it); counted: a new one starts
//       with a number to reach.
//   achievementsSummary(ed) -> a few words for Level settings
// The look is the wardrobe window's.
import '../wardrobe/wardrobe.css';
import './achievements.css';
import { h } from '../dom.js';
import { icon } from '../icons.js';
import { currentGame, editingLevel, editGame } from '../game/GameBoard.js';
import { cleanAchievements, levelAchievements, SetLevelAchievements, newAchievementId, achievementsNamed, NEW_LOOK, MOST_ACHIEVEMENTS, MOST_GOAL } from '../../game/achievements.js';
import { stickerSVG, ICON_IDS, SHAPE_IDS } from '../../ui/stickerArt.js';

const NAMES = { foe: 'enemy', cloudbolt: 'storm cloud', steps: 'stairs', bag: 'money bag' }, said = (id) => NAMES[id] || id;
const PAIRS = [[0x4fb4ff, 0xffd23f], [0xff5a7a, 0xffd23f], [0x52c76a, 0xffffff], [0x9b6bff, 0xffce47], [0xff9a2e, 0xfff3c4], [0x2ec4b6, 0xff7a59], [0xffd23f, 0xff7a59], [0x3a3f6b, 0x4dd2ff], [0xf5f0e6, 0xd1335b]];
const hex = (n) => '#' + (n >>> 0).toString(16).padStart(6, '0').slice(-6), same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const inGame = () => (currentGame() && editingLevel() ? currentGame() : null);
const listNow = (ed, game = inGame()) => (game ? cleanAchievements(game.options?.achievements) : levelAchievements(ed.store.getLevel()));
export const achievementsSummary = (ed) => { const n = listNow(ed).length, where = inGame() ? 'in this game' : 'in this level'; return n ? `${n} achievement${n === 1 ? '' : 's'} ${where}` : `None yet ${where}`; };

export function openAchievementsMenu(ed, opts = {}) {
  const game = opts.scope === 'game' ? currentGame() : inGame(), now = () => listNow(ed, game && currentGame()), done = [], undone = []; let list = now(), id = list[0]?.id || null, open = true;
  const root = h('div', { class: 'we-root am-root' }), side = h('div', { class: 'wm-side' }), page = h('div', { class: 'we-page' }), foot = h('div', { class: 'we-foot' });
  root.append(side, h('div', { class: 'we-main' }, page));

  // ---- writing: every change is one undo step
  function write(next, label) {
    next = cleanAchievements(next); const was = list; if (same(next, was)) return draw(); let go, back;
    if (game) { const put = (v) => () => editGame(label, (g) => { g.options ||= {}; if (v.length) g.options.achievements = structuredClone(v); else delete g.options.achievements; }); go = put(next); back = put(was); go(); }
    else { ed.history.push(new SetLevelAchievements(was, next, label)); go = () => ed.redo(); back = () => ed.undo(); }
    done.push({ label, back, go }); undone.length = 0; read();
  }
  const read = () => { list = now(); if (!list.some((a) => a.id === id)) id = list[0]?.id || null; draw(); };
  const undo = () => { const s = done.pop(); if (s) { s.back(); undone.push(s); read(); } }, redo = () => { const s = undone.pop(); if (s) { s.go(); done.push(s); read(); } };
  const set = (patch, label) => write(list.map((a) => { if (a.id !== id) return a; const b = { ...a, ...patch }; for (const k in b) if (b[k] === undefined) delete b[k]; return b; }), label);
  const add = () => { const n = list.length, a = { ...NEW_LOOK, color: PAIRS[n % PAIRS.length][0], accent: PAIRS[n % PAIRS.length][1], icon: ['star', 'trophy', 'coin', 'flag', 'heart', 'bolt', 'crown', 'key'][n % 8], id: newAchievementId(), name: 'New achievement', text: '', ...(opts.counted ? { goal: 10 } : {}) }; id = a.id; write([...list, a], 'New achievement'); const f = root.querySelector('[aria-label="Name"]'); f?.focus(); f?.select(); };
  const move = (d) => { const i = list.findIndex((a) => a.id === id), l = [...list]; l.splice(i + d, 0, l.splice(i, 1)[0]); write(l, 'Order of achievements'); };

  // which rules give it: the open level's, and those of the other levels of the game
  function givers(a) {
    const out = [], here = ed.store.getLevel(); if ((!game || inGame()) && achievementsNamed(here).has(a.id)) out.push(here.name || 'this level');
    if (game) for (const [k, l] of Object.entries(game.levels || {})) if (!(inGame() && k === editingLevel()) && achievementsNamed(l.min).has(a.id)) out.push(l.name || k);
    return out;
  }
  const note = (...t) => h('p', { class: 'we-note' }, ...t), toggle = (on, label, says, fn) => h('label', { class: 'we-tog' }, h('input', { type: 'checkbox', checked: on, 'aria-label': label, onchange: (e) => fn(e.target.checked) }), h('span', {}, h('b', {}, label), h('small', {}, says)));
  const pic = (look, size, o) => h('span', { class: 'am-pic', html: stickerSVG(look, { size, ...o }) });
  const pick = (kind, v, a) => h('button', { class: a[kind] === v ? 'on' : '', 'aria-pressed': String(a[kind] === v), 'aria-label': said(v), 'data-tip': said(v), ['data-' + kind]: v, onclick: () => set({ [kind]: v }, 'Sticker') }, pic({ ...a, [kind]: v }, kind === 'icon' ? 52 : 46));
  const colour = (a, k, label) => h('label', { class: 'am-colour' }, h('input', { type: 'color', value: hex(a[k]), 'aria-label': label, onchange: (e) => set({ [k]: parseInt(e.target.value.slice(1), 16) }, 'Sticker colour') }), label);
  function draw() {
    if (!open) return; const a = list.find((x) => x.id === id), i = list.indexOf(a), top = side.scrollTop, at = page.scrollTop, focus = document.activeElement?.getAttribute?.('aria-label');
    side.replaceChildren(h('div', { class: 'we-tiles' }, list.map((x) => h('button', { class: 'we-tile' + (x === a ? ' on' : ''), 'aria-pressed': String(x === a), 'data-achievement': x.id, onclick: () => { id = x.id; draw(); page.scrollTop = 0; } }, pic(x, 74), h('span', {}, x.name), x.goal || x.secret ? h('small', {}, [x.goal && 'after ' + x.goal, x.secret && 'secret'].filter(Boolean).join(', ')) : null)),
      list.length < MOST_ACHIEVEMENTS ? h('button', { class: 'we-tile add', 'data-act': 'new-achievement', onclick: add }, h('span', { html: icon('plus', 24) }), h('span', {}, 'New achievement')) : null));
    if (!a) page.replaceChildren(h('h3', {}, 'No achievements yet'), note(game ? 'Achievements are for the players of your game: a sticker pops up when they earn one, and the pause menu shows them all. They belong to the whole game, so every level can give them.' : 'Achievements are for the players of your level: a sticker pops up when they earn one, and the pause menu shows them all. In a level outside a game they last until the player leaves. In a game they are saved.'), h('button', { class: 'tb-act primary', onclick: add, html: icon('plus', 16) + ' New achievement' }));
    else {
      const from = givers(a);
      page.replaceChildren(...[
        h('div', { class: 'am-head' }, pic(a, 116), h('div', {},
          h('div', { class: 'we-name' }, h('input', { type: 'text', value: a.name, maxlength: 40, 'aria-label': 'Name', onchange: (e) => set({ name: e.target.value }, 'Name of an achievement') })),
          h('input', { class: 'tb-text am-text', type: 'text', value: a.text, maxlength: 70, placeholder: 'What the player has to do for it', 'aria-label': 'Description', onchange: (e) => set({ text: e.target.value }, 'Description of an achievement') }))),
        toggle(!!a.goal, 'It takes a number to earn it', game ? 'For example 50 enemies. Rules add to it, and the count carries on from level to level.' : 'For example 50 enemies. Rules add to it.', (v) => set({ goal: v ? 10 : undefined }, v ? 'A number to reach' : 'No number to reach')),
        a.goal ? h('div', { class: 'we-fxrow am-goal' }, h('b', {}, 'Number to reach'), h('span', { class: 'n' }, h('input', { type: 'number', min: 2, max: MOST_GOAL, step: 1, value: a.goal, 'aria-label': 'Number to reach', onchange: (e) => set({ goal: Math.max(2, Math.round(+e.target.value) || 2) }, 'Number to reach') }))) : null,
        toggle(!!a.secret, 'Secret', 'Its name and description stay hidden until it is earned.', (v) => set({ secret: v || undefined }, v ? 'A secret achievement' : 'Not secret any more')),
        h('h3', {}, 'How it is earned'),
        from.length ? note(`Rules ${a.goal ? 'add to it' : 'give it'} in: ${from.join(', ')}.`) : note(a.goal ? 'No rule adds to it yet. In Rules, choose “Achievements” for what happens, then “add 1 to the achievement”.' : 'No rule gives it yet. In Rules, choose “Achievements” for what happens, then “give the achievement”.'),
        opts.made || opts.scope === 'game' ? null : h('button', { class: 'tb-act', onclick: () => { ed.ui.modal.close(); ed.ui.openPanel('rules'); }, html: icon('logic', 16) + ' Open Rules' }),
        h('h3', {}, 'Colours'), h('div', { class: 'am-colours' }, colour(a, 'color', 'Sticker'), colour(a, 'accent', 'Picture'), PAIRS.map(([c, d], k) => h('button', { class: a.color === c && a.accent === d ? 'on' : '', 'aria-label': 'Colours ' + (k + 1), style: { background: `linear-gradient(135deg, ${hex(c)} 50%, ${hex(d)} 50%)` }, onclick: () => set({ color: c, accent: d }, 'Sticker colours') }))),
        h('h3', {}, 'Shape'), h('div', { class: 'am-picks shapes' }, SHAPE_IDS.map((v) => pick('shape', v, a))),
        h('h3', {}, 'Picture'), h('div', { class: 'am-picks' }, ICON_IDS.map((v) => pick('icon', v, a))),
        h('div', { class: 'am-end' }, h('button', { class: 'tb-act', disabled: i === 0, onclick: () => move(-1) }, 'Earlier in the list'), h('button', { class: 'tb-act', disabled: i === list.length - 1, onclick: () => move(1) }, 'Later in the list'), h('span', { style: { flex: '1' } }), h('button', { class: 'tb-act', 'data-act': 'delete-achievement', onclick: () => write(list.filter((x) => x !== a), 'Delete ' + a.name), html: icon('trash', 16) + ' Delete' }))].filter(Boolean));
    }
    side.scrollTop = top; page.scrollTop = at; if (focus && !root.contains(document.activeElement)) [...root.querySelectorAll('[aria-label]')].find((x) => x.getAttribute('aria-label') === focus)?.focus({ preventScroll: true });
    const act = (label, ico, fn, l) => h('button', { class: 'tb-act', disabled: !l.length, 'data-tip': l.length ? `${label}: ${l.at(-1).label}` : null, onclick: fn, html: icon(ico, 16) + ' ' + label });
    foot.replaceChildren(act('Undo', 'undo', undo, done), act('Redo', 'redo', redo, undone), h('span', { style: { flex: '1' } }), h('button', { class: 'tb-act primary', onclick: () => ed.ui.modal.close() }, opts.made && a ? `Use “${a.name}”` : 'Done'));
  }
  const onKey = (e) => { if (e.code === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); ed.ui.modal.close(); return; } if (!(e.ctrlKey || e.metaKey) || (e.code !== 'KeyZ' && e.code !== 'KeyY') || e.target?.type === 'text') return; e.preventDefault(); e.stopImmediatePropagation(); if (e.code === 'KeyY' || e.shiftKey) redo(); else undo(); };
  addEventListener('keydown', onKey, true);
  ed.ui.modal.show({ title: game ? `Achievements of ${game.title || 'this game'}` : 'Achievements of this level', iconName: 'trophy', color: '#ffb01f', body: root, foot, size: 'we-modal', onClose: () => { open = false; removeEventListener('keydown', onKey, true); if (opts.made && id) opts.made(id); try { ed.ui.schedulePanel(true); } catch (e) {} opts.onClose?.(); } });
  draw(); if (opts.made && !list.length) add();
}
