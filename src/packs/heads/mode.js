// Wave 4K pack head (app chunk) of src/parts/kit_mode.js, the 'mode' kit (game modes: how to win / lose, HUD widgets, score zones,
// spawners, producer / seller / upgrade stations). Owner: k2_mode. The body (src/parts/kit_mode.js) imports this file, so Node order is
// unchanged. Never import src/kits/** or the body from here (the kit is reached through a dynamic import of src/kits/load.js).
//
// What lives here (initial download, so data and small builders only):
//   A. The mode card schema shared by the editor card (src/ui/mode/card.js), the runtime (src/kits/mode/runtime.js) and templates:
//      WIN_KINDS, MODE_PRESETS, normMode(ext) -> cfg, describeMode(cfg) -> one plain sentence ("Score 20 points within 2:00. 3 lives.").
//      level.ext.mode = { win, target, time, what, medals: [bronze, silver, gold], sudden, lives, rounds, protect, spotted, combo: {on,
//      window, max}, beat: {on, key, perfect, good}, scoreVar, rivalVar, currency, countIn, results, autoHud, title }. Absent = classic.
//   B. Rule vocabulary: triggers onScore (GROUP = the zone / part that scored, or the team), onRoundEnd (N = round), onSpotted (GROUP =
//      the guard), onBeatPress (ITEM = perfect | good | miss | hit); actions addScore {value, team}, setRound {value}, endGame {value:
//      win | lose, text}. All reach ctx.kits.mode.
//   C. Editor: Level Settings group "How to win / lose" (the card; lazy: loads the kit), the floating "HUD layout" panel (anchors,
//      drag with the mouse, arrows / Tab / 1-9 on the keyboard), a command and a selection action for md_hud_* parts.
//   D. Templates: game "Mode Arcade" (four levels) and level templates md_arena / md_sports / md_score / md_tycoon (the showcases).
import { registerTriggers } from '../../logic/vocab.js';
import { registerAction } from '../../logic/actions.js';
import { registerLevelSettingsGroup } from '../../editor/levelSettingsRegistry.js';
import { registerGameTemplate, registerLevelTemplate } from '../../editor/game/templateRegistry.js';
import { registerPanel } from '../../editor/panels/registry.js';
import { registerCommand, registerSelectionAction } from '../../editor/tools/registry.js';

// ================================================================================================================ A. mode card
export const WIN_KINDS = [
  { id: 'classic', label: 'Classic', icon: 'star', blurb: 'Reach the goal star (after the Goals checklist, if the level has one). No mode rules.' },
  { id: 'score', label: 'Score target', icon: 'target', blurb: 'Reach a number of points. Points come from Score Zones, Bumper Scorers, Capture Points and rules (add score).' },
  { id: 'best', label: 'Score attack', icon: 'sparkle', blurb: 'Score as much as you can before the clock runs out. Bronze, silver and gold at three scores.' },
  { id: 'versus', label: 'Beat the rival', icon: 'sports', blurb: 'Outscore the rival team (zones set to Rival) before time is up, or be first to the target. A tie can go to sudden death.' },
  { id: 'survive', label: 'Survive', icon: 'heart', blurb: 'Stay in the game until the clock runs out. Pair it with lives and Wave Spawners.' },
  { id: 'last', label: 'Last one standing', icon: 'enemies', blurb: 'Defeat every enemy: the level\'s own and every wave of every spawner.' },
  { id: 'collect', label: 'Collect', icon: 'coin', blurb: 'Collect a number of coins, stars or keys.' },
  { id: 'goal', label: 'Reach the goal', icon: 'flag', blurb: 'Get to a Finish Zone (or the goal star). Good with a time limit.' },
  { id: 'goals', label: 'Goal checklist', icon: 'logic', blurb: 'Finish the Level \u25B8 Goals checklist (collect, defeat, talk, deliver...), with lives, a clock and rounds from here.' },
  { id: 'none', label: 'Free play', icon: 'home', blurb: 'No way to win: play forever (tycoon towns, sandboxes). Lose rules still apply.' },
];
export const WIN_IDS = WIN_KINDS.map((k) => k.id);
export const COLLECT_WHAT = [['coin', 'coins'], ['star', 'stars'], ['key', 'keys']];
export const BEAT_KEYS = [['attack', 'Attack'], ['jump', 'Jump'], ['action', 'Interact']];
const clampN = (v, a, b, d) => { v = +v; return Number.isFinite(v) ? Math.max(a, Math.min(b, v)) : d; };
const bool = (v, d) => (v == null ? d : !!v && v !== 'no' && v !== 'off');
const word = (v, d) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 24) : d);
export const MODE_DEFAULTS = { win: 'classic', target: 20, time: 0, what: 'coin', medals: [50, 100, 160], sudden: true, lives: 0, rounds: 1, protect: false, spotted: 'off',
  combo: { on: false, window: 2.5, max: 5 }, beat: { on: false, key: 'attack', perfect: 0.07, good: 0.15 }, scoreVar: 'Score', rivalVar: 'Rival', currency: 'Gold', countIn: true, results: true, autoHud: true, title: '' };
// level.ext.mode (any shape) -> a complete, clamped cfg. cfg.on = false for the classic card (nothing to run).
export function normMode(raw) {
  const r = raw && typeof raw === 'object' ? raw : {}; const D = MODE_DEFAULTS;
  const win = WIN_IDS.includes(r.win) ? r.win : D.win;
  const med = Array.isArray(r.medals) ? r.medals.map((x) => Math.max(1, Math.round(+x || 0))) : D.medals; const medals = [0, 1, 2].map((i) => med[i] || D.medals[i]).sort((a, b) => a - b);
  const c = r.combo && typeof r.combo === 'object' ? r.combo : {}; const b = r.beat && typeof r.beat === 'object' ? r.beat : {};
  const cfg = {
    hasTarget: r.hasTarget ?? r.target != null,
    win, target: Math.round(clampN(r.target, 1, 99999, D.target)), time: Math.round(clampN(r.time, 0, 3600, D.time)), what: ['coin', 'star', 'key'].includes(r.what) ? r.what : D.what, medals,
    sudden: bool(r.sudden, D.sudden), lives: Math.round(clampN(r.lives, 0, 99, D.lives)), rounds: [1, 3, 5, 7].includes(+r.rounds) ? +r.rounds : 1, protect: bool(r.protect, D.protect),
    spotted: ['off', 'life', 'fail'].includes(r.spotted) ? r.spotted : D.spotted,
    combo: { on: bool(c.on, D.combo.on), window: clampN(c.window, 0.5, 10, D.combo.window), max: Math.round(clampN(c.max, 2, 10, D.combo.max)) },
    beat: { on: bool(b.on, D.beat.on), key: ['attack', 'jump', 'action'].includes(b.key) ? b.key : D.beat.key, perfect: clampN(b.perfect, 0.02, 0.2, D.beat.perfect), good: clampN(b.good, 0.05, 0.3, D.beat.good) },
    scoreVar: word(r.scoreVar, D.scoreVar), rivalVar: word(r.rivalVar, D.rivalVar), currency: word(r.currency, D.currency),
    countIn: bool(r.countIn, D.countIn), results: bool(r.results, D.results), autoHud: bool(r.autoHud, D.autoHud), title: typeof r.title === 'string' ? r.title.slice(0, 60) : '',
  };
  if (cfg.win === 'survive' || cfg.win === 'best') cfg.time = cfg.time || 120; // these kinds need a clock
  if (cfg.win === 'classic') cfg.time = 0; // the card shows no clock for Classic: one left over from another choice must not end the level
  if (cfg.win === 'versus' && !cfg.time && !raw?.target) cfg.time = 120;
  cfg.medals[1] = Math.max(cfg.medals[1], cfg.medals[0] + 1); cfg.medals[2] = Math.max(cfg.medals[2], cfg.medals[1] + 1);
  cfg.on = cfg.win !== 'classic' || cfg.lives > 0 || cfg.time > 0 || cfg.rounds > 1 || cfg.protect || cfg.spotted !== 'off' || cfg.combo.on || cfg.beat.on;
  return cfg;
}
// the stored form: only what differs from the defaults (keeps level files small, a classic card stores nothing)
export function packMode(cfg) {
  const n = normMode(cfg), D = MODE_DEFAULTS, o = {};
  for (const k of ['win', 'target', 'time', 'what', 'sudden', 'lives', 'rounds', 'protect', 'spotted', 'scoreVar', 'rivalVar', 'currency', 'countIn', 'results', 'autoHud', 'title']) if (n[k] !== D[k]) o[k] = n[k];
  if (n.medals.join() !== D.medals.join()) o.medals = n.medals;
  if (n.hasTarget && n.win === 'versus' && n.time) o.target = n.target; // with a clock a target is optional, so the usual 20 is stored too
  for (const k of ['combo', 'beat']) { const d = {}; for (const [kk, v] of Object.entries(n[k])) if (v !== D[k][kk]) d[kk] = v; if (Object.keys(d).length) o[k] = d; }
  return Object.keys(o).length ? o : null;
}
export const fmtClock = (s) => { s = Math.max(0, Math.ceil(s - 1e-6)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
// one plain sentence: the intro banner, the card header and the "not yet" toast
export function describeMode(cfg0) {
  const c = cfg0?.on === undefined ? normMode(cfg0) : cfg0; const T = c.time > 0 ? fmtClock(c.time) : '';
  const what = (COLLECT_WHAT.find((x) => x[0] === c.what) || COLLECT_WHAT[0])[1];
  let s;
  switch (c.win) {
    case 'score': s = `Score ${c.target} points` + (T ? ` within ${T}` : ''); break;
    case 'best': s = `Score as much as you can in ${T}: bronze ${c.medals[0]}, silver ${c.medals[1]}, gold ${c.medals[2]}`; break;
    case 'versus': s = (T ? `Outscore the rival in ${T}` : `First to ${c.target} points wins`) + (T && c.sudden ? ' (a tie goes to sudden death)' : ''); break;
    case 'survive': s = `Survive for ${T}`; break;
    case 'last': s = 'Defeat every enemy' + (T ? ` within ${T}` : ''); break;
    case 'collect': s = `Collect ${c.target} ${what}` + (T ? ` within ${T}` : ''); break;
    case 'goal': s = 'Reach the goal' + (T ? ` within ${T}` : ''); break;
    case 'goals': s = 'Finish the goal checklist' + (T ? ` within ${T}` : ''); break;
    case 'none': s = 'Free play' + (T ? ` for ${T}` : ''); break;
    default: s = 'Reach the goal star';
  }
  const lose = [];
  if (c.lives > 0) lose.push(plural(c.lives, 'life', 'lives'));
  if (c.protect) lose.push('keep the Guard Core safe');
  if (c.spotted === 'fail') lose.push('do not get spotted'); else if (c.spotted === 'life') lose.push('getting spotted costs a life');
  if (c.rounds > 1) lose.push(`best of ${c.rounds} rounds`);
  return s + '.' + (lose.length ? ' ' + lose.map((x) => x[0].toUpperCase() + x.slice(1)).join('. ') + '.' : '');
}
// presets (card buttons and templates): a whole cfg each
export const MODE_PRESETS = [
  { id: 'arena', label: 'Arena survival', icon: 'enemies', cfg: { win: 'survive', time: 120, lives: 3, combo: { on: true, window: 3, max: 5 } }, tip: 'Survive 2:00 of waves with 3 lives. Add Wave Spawners.' },
  { id: 'sports', label: 'Sports goals', icon: 'sports', cfg: { win: 'score', target: 10, time: 150, combo: { on: true, window: 6, max: 3 } }, tip: 'Score 10 points in 2:30. Add Score Zones and balls.' },
  { id: 'versus', label: 'Versus match', icon: 'sports', cfg: { win: 'versus', time: 120, sudden: true, rounds: 3 }, tip: 'Beat the rival team over three rounds; ties go to sudden death.' },
  { id: 'attack', label: 'Score attack', icon: 'sparkle', cfg: { win: 'best', time: 90, medals: [60, 120, 200], combo: { on: true, window: 2.5, max: 5 } }, tip: '90 seconds, combos, medals. Add Bumper Scorers.' },
  { id: 'tycoon', label: 'Mini tycoon', icon: 'coin', cfg: { win: 'score', target: 500, time: 360, scoreVar: 'Gold' }, tip: 'Earn 500 Gold in 6:00 with Producers, Sellers and Upgrade Stations.' },
  { id: 'stealth', label: 'Sneak in', icon: 'eye', cfg: { win: 'goal', lives: 3, spotted: 'life' }, tip: 'Reach the Finish Zone; every guard that spots you costs a life.' },
  { id: 'dash', label: 'Coin dash', icon: 'coin', cfg: { win: 'collect', what: 'coin', target: 30, time: 60 }, tip: 'Grab 30 coins in a minute.' },
  { id: 'classic', label: 'Classic', icon: 'star', cfg: null, tip: 'No mode: the goal star (and the Goals checklist) wins.' },
];

// ================================================================================================================ HUD widgets (shared data)
// anchors: 3x3 screen grid; widgets keep an offset in reference pixels (1280 x 720) from their anchor point
export const ANCHORS = ['tl', 'tc', 'tr', 'ml', 'c', 'mr', 'bl', 'bc', 'br'];
export const ANCHOR_LABEL = { tl: 'Top left', tc: 'Top centre', tr: 'Top right', ml: 'Middle left', c: 'Centre', mr: 'Middle right', bl: 'Bottom left', bc: 'Bottom centre', br: 'Bottom right' };
export const anchorXY = (a) => { const i = Math.max(0, ANCHORS.indexOf(a)); return [(i % 3) / 2, Math.floor(i / 3) / 2]; }; // 0 / 0.5 / 1
// icon paths (24x24, even-odd) for counters / icon rows / the HUD layout editor; DOM only
export const MD_ICONS = {
  star: 'M12 1.5l3 6.8 7.4.7-5.6 4.9 1.7 7.3L12 17.4l-6.5 3.8 1.7-7.3L1.6 9l7.4-.7z',
  heart: 'M12 21.5l-8.6-8.6A5.2 5.2 0 0 1 12 5.6a5.2 5.2 0 0 1 8.6 7.3z',
  coin: 'M12 2a10 10 0 1 1 0 20 10 10 0 1 1 0-20zM12 5.2a6.8 6.8 0 1 0 0 13.6 6.8 6.8 0 1 0 0-13.6zM10.6 8h2.8v8h-2.8z',
  gem: 'M7 3h10l5 6-10 12L2 9zM7.8 9.2h8.4L12 15.6z',
  skull: 'M12 2a9 9 0 0 1 9 9c0 3-1.4 5-3 6v4h-3v-2.5h-2V21h-2v-2.5H9V21H6v-4c-1.6-1-3-3-3-6a9 9 0 0 1 9-9zM8.5 9.5a2 2 0 1 0 0 4 2 2 0 1 0 0-4zM15.5 9.5a2 2 0 1 0 0 4 2 2 0 1 0 0-4z',
  bolt: 'M13.5 1.5L3.5 14h6.6l-1.3 8.5L19.5 10H13z',
  shield: 'M12 1.5l9 3.5v6c0 6-4 10.2-9 11.5C7 21.2 3 17 3 11V5z',
  flag: 'M4.5 2.5h2.3v19H4.5zM6.8 3.5h13l-3.4 4.6 3.4 4.6h-13z',
  clock: 'M12 2a10 10 0 1 1 0 20 10 10 0 1 1 0-20zM12 4.8a7.2 7.2 0 1 0 0 14.4 7.2 7.2 0 1 0 0-14.4zM10.8 6.5h2.4v5.2l3.6 2.2-1.2 2-4.8-2.9z',
  ball: 'M12 2a10 10 0 1 1 0 20 10 10 0 1 1 0-20zM12 6.5l-3.6 2.6 1.4 4.3h4.4l1.4-4.3z',
  berry: 'M12 7a7.5 7.5 0 1 1 0 15 7.5 7.5 0 1 1 0-15zM11 1.5h2v5h-2zM13 3.5c2-1.6 4.4-1.6 6 0-1.8 1.8-4.2 1.8-6 0z',
  crown: 'M2.5 7.5l5 3.6L12 3l4.5 8.1 5-3.6-2.2 12.5H4.7zM5.5 21h13v1.8h-13z',
  bag: 'M8 7V5.5a4 4 0 0 1 8 0V7h3.5l1 15h-17l1-15zM10.4 7h3.2V5.5a1.6 1.6 0 0 0-3.2 0z',
  note: 'M9 3.5l12-2.5v14.5a3.5 3.5 0 1 1-2.4-3.3V6.2L11.4 7.8v10.7a3.5 3.5 0 1 1-2.4-3.3z',
};
export const MD_ICON_IDS = Object.keys(MD_ICONS);
export const mdIconSVG = (id, size = 18, color = 'currentColor') => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true"><path fill="${color}" fill-rule="evenodd" d="${MD_ICONS[id] || MD_ICONS.star}"/></svg>`;
export const isHudType = (t) => typeof t === 'string' && t.startsWith('md_hud_');

// ================================================================================================================ B. rule vocabulary
const lc = (v) => String(v ?? '').trim().toLowerCase();
(function installVocab() {
  try {
    registerTriggers({
      onScore: { fam: 'Game mode', label: 'a point is scored at GROUP', slots: ['group'] },
      onRoundEnd: { fam: 'Game mode', label: 'round N ends', slots: ['n'], match: (w, p) => { const n = +w.n; return !(n > 0) || n === +p.round; } },
      onSpotted: { fam: 'Game mode', label: 'the hero is spotted by GROUP', slots: ['group'] },
      onBeatPress: { fam: 'Game mode', label: 'the hero presses on the beat ITEM', slots: ['item'], match: (w, p) => { const want = lc(w.item ?? w.value); if (!want || want === 'any' || want === 'anything') return true; if (want === 'hit') return p.grade !== 'miss'; return want === p.grade; } },
    }, ['onScore', 'onRoundEnd', 'onSpotted', 'onBeatPress']);
    const K = (X) => X?.ctx?.kits?.mode || null;
    const need = (X, verb) => { const k = K(X); if (!k) X?.log?.(`${verb}: the Game Mode kit is not in this level (set How to win / lose or add an md_ part)`, 'warn'); return k; };
    registerAction('addScore', (X, a, info) => { const k = need(X, 'addScore'); if (k) k.addScore(Number.isFinite(+(a.value ?? a.n)) ? +(a.value ?? a.n) : 1, { team: a.team || 'player', source: a.source || 'rule', entity: info?.payload?.entity || null }); },
      { fam: 'Game mode', label: 'add VALUE points for TEAM', slots: [{ key: 'value', type: 'number', default: 1 }, { key: 'team', type: 'select', options: [['player', 'the player'], ['rival', 'the rival']], default: 'player' }] });
    registerAction('setRound', (X, a) => { const k = need(X, 'setRound'); if (k) k.setRound(Math.max(1, Math.round(+(a.value ?? a.n) || 1))); },
      { fam: 'Game mode', label: 'go to round VALUE', slots: [{ key: 'value', type: 'int', default: 2 }] });
    registerAction('endGame', (X, a) => { const k = need(X, 'endGame'); const v = lc(a.value ?? a.result ?? 'win'); if (k) k.endGame(!(v === 'lose' || v === 'fail' || v === 'false' || v === '0'), a.text || (v === 'lose' ? 'Game over' : 'You win!')); },
      { fam: 'Game mode', label: 'end the game: VALUE with the message TEXT', slots: [{ key: 'value', type: 'select', options: [['win', 'the player wins'], ['lose', 'the player loses']], default: 'win' }, { key: 'text', type: 'text', ph: 'You win!', none: '(default message)' }] });
  } catch (e) { /* vocab unavailable */ }
})();

// ================================================================================================================ C. editor (lazy: loads the kit)
let KIT = null;
const withKit = (fn) => { if (KIT) { fn(KIT); return; } import('../../kits/load.js').then((L) => L.ensureKits(['mode']).then(() => { KIT = L.getKit('mode'); if (KIT) fn(KIT); })).catch((e) => console.warn('[mode] editor tools failed to load', e)); };
try {
  registerLevelSettingsGroup({
    id: 'mode', title: 'How to win / lose', order: 5,
    build(c) {
      const el = c.h('div', { class: 'md-card-host' }, KIT ? null : c.h('p', { class: 'tb-row-note' }, 'Loading the game mode card...'));
      withKit((k) => { try { el.replaceChildren(); k.buildCard?.(el, c); } catch (e) { console.error('[mode card]', e); } });
      return el;
    },
  });
  registerPanel({
    id: 'hudlayout', title: 'HUD layout', icon: 'grid', dock: 'float', order: 74, keywords: 'hud widget counter timer bar message icon layout screen anchor score lives game mode',
    tip: 'Place the level\'s HUD widgets on a screen preview: drag them, or Tab to pick one, arrows to nudge, 1-9 to anchor',
    build(el, ed) { const win = el.parentElement; if (win) { win.style.width = 'min(640px, 94vw)'; win.style.maxHeight = '90vh'; } el.textContent = 'Loading the HUD layout...'; withKit((k) => { el.textContent = ''; try { k.hudLayoutPanel?.(el, ed); } catch (e) { console.error('[hud layout]', e); } }); },
    onShow(el) { el.__view?.render?.(); },
    onHide(el) { el.__view?.blur?.(); },
  });
  registerCommand({ id: 'mode.hud', label: 'Edit the HUD layout (counters, timers, bars, messages)', group: 'Build', icon: 'grid', keywords: 'hud widget layout anchor screen', run: (ed) => ed?.ui?.openPanel?.('hudlayout') });
  registerSelectionAction({ id: 'mode.hud', icon: 'grid', tip: 'HUD layout', sub: 'Place this widget on the screen preview', order: 60, when: (ed, parts) => parts.length > 0 && parts.every((p) => isHudType(p.type)), run: (ed) => ed?.ui?.openPanel?.('hudlayout') });
} catch (e) { /* editor registries unavailable (headless) */ }

// ================================================================================================================ D. templates + showcase levels
// Small deterministic builders (plain level JSON from parts that load without the editor). The four levels are also the kit's showcases.
class LB {
  constructor(name, settings) { this.name = name; this.settings = { sky: 'day', killY: -20, timeLimit: 0, ...settings }; this.parts = []; this.n = 0; this.ext = {}; }
  add(type, pos, o = {}) { const p = { id: 'md' + ++this.n, type, pos: pos.map((v) => Math.round(v * 100) / 100), rot: 0, yaw: o.yaw || 0, scale: o.scale || [1, 1, 1], props: { ...(o.props || {}) } }; this.parts.push(p); return p; }
  slab(x, z, w, d, top = 1, type = 'ground_slab', props) { const u = type === 'ground_slab' ? 8 : 2; return this.add(type, [x, top - 1, z], { scale: [w / u, 1, d / u], props }); }
  block(type, x, z, top, w, d, h = 1, props) { return this.add(type, [x, top - h, z], { scale: [w / 2, h, d / 2], props }); }
  hud(type, anchor, x, y, props) { return this.add(type, [0, 0, 0], { props: { anchor, x, y, ...props } }); }
  level() { return { version: 1, name: this.name, settings: this.settings, parts: this.parts, ext: this.ext }; }
}
// HUD widgets sit in the level at a tidy spot next to the start (editor only; in play they draw on the screen)
function hudRow(L, x0, z0, list) { list.forEach((w, i) => { const p = L.hud(...w); p.pos = [x0 + (i % 3) * 1.6, 1.2, z0 + Math.floor(i / 3) * 1.6]; }); }

// 1. Arena survival: "Pebble Ring Siege". 2:00 of ramping waves from three gates, 4 lives, a Guard Core to protect, hearts between waves.
export function arenaLevel(o = {}) {
  const L = new LB(o.name || 'Pebble Ring Siege', { sky: 'sunset' });
  L.slab(0, 0, 40, 40);
  L.add('shape_ring_wall', [0, 1, 0], { scale: [5.2, 1.2, 5.2], props: { style: 'stone' } });
  L.add('start', [0, 1, -6]);
  L.add('md_guard_target', [0, 1, 4], { props: { hp: 32, chip: 2, regen: 2, name: 'Core' } });
  // cover: four low walls and a raised ring in the middle
  for (const [x, z, yaw] of [[-9, -9, 45], [9, -9, -45], [-9, 9, -45], [9, 9, 45]]) L.add('shape_wall', [x, 1, z], { yaw, scale: [1, 0.45, 1], props: { style: 'stone' } });
  for (const [x, z] of [[-13, 0], [13, 0]]) L.block('block', x, z, 2.2, 4, 4, 1.2);
  L.add('pillar', [-4, 1, 9], { scale: [1, 0.8, 1] }); L.add('pillar', [4, 1, 9], { scale: [1, 0.8, 1] });
  // three spawn gates (north waves from the start, east joins at 0:40, west at 1:20)
  L.add('md_spawner', [0, 1, 17], { yaw: 180, props: { name: 'North gate', waves: 'enemy_walker*2 | enemy_walker*3 | enemy_walker*2, enemy_bouncer | enemy_bouncer*2, enemy_walker*2 | enemy_spiky, enemy_walker*3', loop: true, ramp: 0.1, cap: 4, rest: 6, interval: 1.2, reward: 'heart' } });
  L.add('md_spawner', [17, 1, 0], { yaw: -90, props: { name: 'East gate', waves: 'enemy_bouncer*2 | enemy_shell*2 | enemy_walker*2, enemy_shell', loop: true, ramp: 0.1, cap: 3, rest: 8, interval: 1.4, start: 'channel', channel: 'B' } });
  L.add('md_spawner', [-17, 1, 0], { yaw: 90, props: { name: 'West gate', waves: 'enemy_spiky*2 | enemy_walker*3, enemy_bouncer', loop: true, ramp: 0.1, cap: 3, rest: 9, interval: 1.4, start: 'channel', channel: 'C', reward: 'coin' } });
  for (const [x, z] of [[-15, 15], [15, 15], [-15, -15], [15, -15]]) L.add('lamp_post', [x, 1, z], { props: { color: '#ffb36b' } });
  for (const [x, z, c] of [[-6, 18.5, '#ff4d4d'], [6, 18.5, '#ff4d4d'], [18.5, -6, '#4d8dff'], [18.5, 6, '#4d8dff']]) L.add('banner', [x, 1, z], { yaw: x > 15 ? -90 : 180, props: { color: c } });
  L.add('heart', [-13, 3.4, 0]); L.add('heart', [13, 3.4, 0]);
  hudRow(L, -4, -13, [['md_hud_timer', 'tc', 0, 8, { label: 'Survive', warn: 15 }], ['md_hud_icon_row', 'tl', 12, 112, { var: 'Lives', icon: 'heart', max: 4, color: '#ff5d73', label: 'Lives' }],
    ['md_hud_counter', 'tr', -12, 64, { var: 'Defeated', icon: 'skull', label: 'Defeated', color: '#ffd23f' }], ['md_hud_bar', 'tc', 0, 70, { var: 'CoreHP', max: 32, label: 'Core', color: '#7fe3ff', icon: 'shield' }],
    ['md_hud_message', 'bc', 0, -86, { text: 'Wave [Wave]: keep the Core safe!', show: 'var', var: 'Wave', op: '>=', value: 1, style: 'chip' }]]);
  L.ext.mode = { win: 'survive', time: 120, lives: 4, protect: true, combo: { on: true, window: 3, max: 5 }, title: 'Pebble Ring Siege' };
  L.ext.rules = [
    { id: 'r1', name: 'East gate opens', when: { on: 'timer', value: 40 }, then: [{ do: 'setChannel', channel: 'B', value: 'on' }, { do: 'toast', text: 'The East gate opens!' }] },
    { id: 'r2', name: 'West gate opens', when: { on: 'timer', value: 80 }, then: [{ do: 'setChannel', channel: 'C', value: 'on' }, { do: 'toast', text: 'The West gate opens! Last stand!' }] },
  ];
  return L.level();
}
// 2. Sports goals: "Goal Rush". Kick balls into the net (1), the sliding hoop (3) and the far bonus pad (2) past a sweeping keeper wall.
export function sportsLevel(o = {}) {
  const L = new LB(o.name || 'Goal Rush', { sky: 'day' });
  L.slab(0, 0, 28, 44);
  for (const s of [-1, 1]) { L.add('fence', [s * 14, 1, 0], { yaw: 90, scale: [22, 1.2, 1] }); L.add('fence', [s * 7.5, 1, -22], { scale: [3.25, 1.2, 1] }); }
  L.add('fence', [-9.5, 1, 22], { scale: [2.25, 1.2, 1] }); L.add('fence', [9.5, 1, 22], { scale: [2.25, 1.2, 1] });
  L.add('start', [0, 1, -16]);
  // balls on the spots; scored balls fly home to their spot
  for (const [x, z] of [[-4, -8], [0, -6], [4, -8], [-2, 2], [2, 2]]) L.add('sport_ball', [x, 1.4, z]);
  L.add('md_score_zone', [0, 1, 21], { props: { shape: 'net', width: 7, height: 3, points: 1, name: 'Net', team: 'player' } });
  const hoop = L.add('md_score_zone', [0, 1, 12], { props: { shape: 'hoop', width: 2.4, height: 3.2, points: 3, name: 'Sky hoop', team: 'player', color: '#ff9a2e' } });
  hoop.props.$motion = { kind: 'line', pts: [[-7, 0, 0], [7, 0, 0]], mode: 'pingpong', speed: 2.4, ease: 'smooth' };
  L.add('md_score_zone', [-10, 1, 17], { props: { shape: 'pad', width: 3.5, height: 3.5, points: 2, name: 'Corner pad', team: 'player', color: '#9b6bff' } });
  L.add('md_score_zone', [10, 1, 17], { props: { shape: 'pad', width: 3.5, height: 3.5, points: 2, name: 'Corner pad', team: 'player', color: '#9b6bff' } });
  // the keeper: a sliding wall in front of the net
  const k = L.block('striped_pillar', 0, 18.5, 2.4, 2.5, 1, 1.4); k.props.$motion = { kind: 'line', pts: [[-3, 0, 0], [3, 0, 0]], mode: 'pingpong', speed: 3.2 };
  L.add('md_bumper_scorer', [-8, 1, 4], { props: { points: 0, power: 16, color: '#4d8dff' } }); L.add('md_bumper_scorer', [8, 1, 4], { props: { points: 0, power: 16, color: '#4d8dff' } });
  for (const [x, z] of [[-13, -20], [13, -20], [-13, 20], [13, 20]]) L.add('lamp_post', [x, 1, z]);
  L.add('signpost', [3, 1, -17], { yaw: 200, props: { text: 'Kick: run into a ball or {attack}. Net 1, corner pads 2, the sliding hoop 3!' } });
  hudRow(L, -6, -19, [['md_hud_counter', 'tc', -90, 8, { var: 'Score', icon: 'ball', label: 'Goals', target: 10, color: '#ffd23f' }], ['md_hud_timer', 'tc', 90, 8, { label: 'Time', warn: 20 }],
    ['md_hud_message', 'c', 0, -120, { text: 'COMBO x[Combo]!', show: 'var', var: 'Combo', op: '>=', value: 2, style: 'banner', color: '#ff9a2e' }]]);
  L.ext.mode = { win: 'score', target: 10, time: 150, combo: { on: true, window: 6, max: 3 }, title: 'Goal Rush' };
  return L.level();
}
// 3. Score attack: "Bumper Bash". 90 s: bumpers (combo!), capture points that tick points while you own them, coins via a rule, beat bonus.
export function scoreLevel(o = {}) {
  const L = new LB(o.name || 'Bumper Bash', { sky: 'neon', bpm: 112 });
  L.slab(0, 0, 40, 40, 1, 'candy_block');
  L.add('shape_ring_wall', [0, 1, 0], { scale: [4.5, 0.5, 4.5], props: { style: 'candy' } });
  L.add('start', [0, 1, -5.5]);
  const B = [[-5, -3, '#ff4d8d', 10], [5, -3, '#ff4d8d', 10], [0, 3, '#ffd23f', 15], [-9, 6, '#4d8dff', 10], [9, 6, '#4d8dff', 10], [-3, 10, '#52d06a', 20], [3, 10, '#52d06a', 20], [0, -8, '#9b6bff', 5]];
  for (const [x, z, c, p] of B) L.add('md_bumper_scorer', [x, 1, z], { props: { points: p, power: 15, color: c } });
  L.add('md_capture_point', [-12, 1, -6], { props: { name: 'West', radius: 3, time: 3, points: 2 } });
  L.add('md_capture_point', [12, 1, -6], { props: { name: 'East', radius: 3, time: 3, points: 2 } });
  L.add('md_capture_point', [0, 1, 14], { props: { name: 'Crown', radius: 2.5, time: 4, points: 4, color: '#ffd23f' } });
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; L.add('coin', [Math.sin(a) * 15, 2, Math.cos(a) * 15]); }
  L.add('enemy_spiky', [0, 1, 7], { props: { $ai: { mode: 'circle', radius: 4, speed: 2.5, aggro: 'never' } } });
  L.add('signpost', [-3, 1, -13], { yaw: 160, props: { text: 'Bounce off bumpers fast for combos. Stand in rings to own them. Press {attack} on the beat for a bonus!' } });
  hudRow(L, -4, -16, [['md_hud_counter', 'tc', 0, 8, { var: 'Score', icon: 'star', label: 'Score', color: '#ffd23f', size: 'l' }], ['md_hud_timer', 'tr', -16, 16, { label: '', warn: 10 }],
    ['md_hud_icon_row', 'tl', 12, 112, { var: 'Combo', icon: 'bolt', max: 5, color: '#ff9a2e', label: 'Combo' }]]);
  L.ext.mode = { win: 'best', time: 90, medals: [180, 600, 1300], combo: { on: true, window: 2.5, max: 5 }, beat: { on: true, key: 'attack' }, title: 'Bumper Bash' };
  L.ext.rules = [
    { id: 'r1', name: 'Coins score', when: { on: 'collectedAny', group: '#coin' }, then: [{ do: 'addScore', value: 3 }] },
    { id: 'r2', name: 'Beat bonus', when: { on: 'onBeatPress', item: 'perfect' }, then: [{ do: 'addScore', value: 4 }] },
    { id: 'r3', name: 'Good beat', when: { on: 'onBeatPress', item: 'good' }, then: [{ do: 'addScore', value: 1 }] },
  ];
  return L.level();
}
// 4. Mini tycoon: "Berry Market". Pick berries and honey, sell at the stall, buy upgrades; 500 Gold in 6:00.
export function tycoonLevel(o = {}) {
  const L = new LB(o.name || 'Berry Market', { sky: 'day' });
  L.slab(0, 0, 40, 32);
  L.add('start', [0, 1, -10]);
  L.add('md_producer', [-11, 1, 4], { props: { product: 'Berries', rate: 7, cap: 6, value: 3, look: 'bush', name: 'Berry patch' } });
  L.add('md_producer', [-4, 1, 10], { props: { product: 'Berries', rate: 8, cap: 4, value: 3, look: 'bush', name: 'Hill patch' } });
  L.add('md_producer', [11, 1, 8], { props: { product: 'Honey', rate: 14, cap: 3, value: 9, look: 'hive', name: 'Hive' } });
  L.add('md_seller', [0, 1, -3], { props: { product: 'any', price: 1, name: 'Market stall' } });
  L.add('md_upgrade_station', [-11, 1, -6], { yaw: 90, props: { target: 'Berry patch', stat: 'helper', cost: 40, growth: 1.8, max: 1, name: 'Hire a picker' } });
  L.add('md_upgrade_station', [-6, 1, -9], { yaw: 45, props: { target: 'Berries', stat: 'value', cost: 25, growth: 1.5, max: 4, name: 'Jam recipe' } });
  L.add('md_upgrade_station', [11, 1, -6], { yaw: -90, props: { target: 'Hive', stat: 'speed', cost: 30, growth: 1.5, max: 4, name: 'Busier bees' } });
  L.add('md_upgrade_station', [6, 1, -9], { yaw: -45, props: { target: 'Hill patch', stat: 'cap', cost: 20, growth: 1.5, max: 3, name: 'Bigger baskets' } });
  for (const [x, z] of [[-17, 13], [17, 13], [-17, -13], [17, -13], [4, 14]]) L.add('tree', [x, 1, z]);
  for (const [x, z] of [[-14, 9], [-7, 13], [14, 3]]) L.add('flowers', [x, 1, z]);
  L.add('fence', [0, 1, 15.5], { scale: [20, 1, 1] }); L.add('fence', [0, 1, -15.5], { scale: [20, 1, 1] });
  L.add('signpost', [3, 1, -11], { yaw: 200, props: { text: 'Walk through a patch to pick, then onto the stall to sell. Spend Gold at the upgrade posts with {action}.' } });
  hudRow(L, -4, -14, [['md_hud_counter', 'tr', -12, 16, { var: 'Gold', icon: 'coin', label: 'Gold', target: 500, color: '#ffd23f', size: 'l' }], ['md_hud_timer', 'tc', 0, 8, { label: 'Market closes', warn: 30 }],
    ['md_hud_counter', 'tl', 12, 112, { var: 'Berries', icon: 'berry', label: 'Berries', color: '#ff5d8d' }], ['md_hud_counter', 'tl', 12, 170, { var: 'Honey', icon: 'bag', label: 'Honey', color: '#ffb000' }]]);
  L.ext.mode = { win: 'score', target: 500, time: 360, scoreVar: 'Gold', currency: 'Gold', title: 'Berry Market' };
  return L.level();
}
export const MODE_LEVELS = [
  { id: 'md_arena', label: 'Arena survival', icon: 'enemies', blurb: 'Survive 2:00 of waves from three gates with 3 lives, and keep the Core safe.', build: arenaLevel },
  { id: 'md_sports', label: 'Sports goals', icon: 'sports', blurb: 'Score 10 points in 2:30: a net, corner pads and a sliding hoop behind a keeper wall.', build: sportsLevel },
  { id: 'md_score', label: 'Score attack', icon: 'sparkle', blurb: '90 seconds of bumpers, capture rings, coins and beat bonuses. Go for gold.', build: scoreLevel },
  { id: 'md_tycoon', label: 'Mini tycoon', icon: 'coin', blurb: 'Pick, sell and upgrade: earn 500 Gold before the market closes.', build: tycoonLevel },
];
// GameProject (validateGame) lives in the editor chunk; the Game Board only exists once it has loaded, so fetch it lazily (browser) and
// keep the module for the synchronous template build. Node imports it on first use too (tests await modeGameProject()).
// The Game Board passes { makeGame, validateGame, WORLD_COLORS } as build(o, helpers) (W4K hook); without them (tests) the module
// loaded through modeGameProject() is used.
let GP = null;
export const modeGameProject = () => (GP ? Promise.resolve(GP) : import('../../game/GameProject.js').then((m) => (GP = m)));
const GP_ = () => GP;
export function modeArcadeGame(o = {}, helpers = null) {
  const GP = helpers?.makeGame && helpers?.validateGame ? helpers : GP_();
  if (!GP) throw new Error('Mode Arcade: the game module is still loading, try again in a moment');
  const levels = {}; for (const t of MODE_LEVELS) levels[t.id] = t.build({});
  const ids = Object.keys(levels);
  const g = GP.makeGame({ title: o.title || 'Mode Arcade', author: o.author || '', levels, worlds: [{ id: 'w1', name: 'Arcade Hall', levels: ids, select: 'list', chain: false, color: GP.WORLD_COLORS?.[3] ?? 0x9b6bff }],
    systems: { mode: true }, saveSlots: 1,
    titleScreen: { bg: ids[0], logo: o.title || 'Mode Arcade', style: 'neon', color: 0xffc61a, color2: 0xff4d8d, particles: 'confetti', prompt: 'Press Enter to play' },
    credits: { sections: [{ title: 'Made by', names: [o.author || 'You'] }] } });
  return GP.validateGame(g).game;
}
try {
  registerGameTemplate({ id: 'md_arcade', label: 'Mode Arcade', icon: 'sparkle', color: '#ffc61a', kits: ['mode'], blurb: 'Four game modes in one: arena survival, sports goals, score attack and a mini tycoon, each with its own win and lose rules.', build: modeArcadeGame });
  for (const t of MODE_LEVELS) registerLevelTemplate({ id: t.id, label: t.label, icon: t.icon, blurb: t.blurb, build: (o = {}) => t.build({ name: o.name }) });
} catch (e) { /* template registry unavailable */ }
