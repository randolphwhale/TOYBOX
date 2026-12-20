import {editCampaign} from './CampaignQuests.js';
import {obstructionChoices} from '../../gfx/passage.js';
import {balanceStudio} from './BalanceStudio.js';
import {threadStudio} from './ThreadStudio.js';
import {editLessons} from './PetLessons.js';
import {editGameMemory} from '../AreaStudio.js';
import { projectTrack } from '../../audio/musicEngine.js';
import { projectSongs } from '../../audio/songFile.js';
// V2-08 Game editor. Title screen designer with a live preview (editor_ux.md 12.5), save slots and options (12.6), game settings,
// kits, collectibles, credits and story pages (12.7). Opened from the Game Board's Title / File select / Credits cards.
//
//   openTitleDesigner(host, ctx, { tab? }) -> { el, refresh(), setTab(id), dispose() }
//     host: element to fill.  tab: 'title' | 'saves' | 'credits' | 'settings'
//     ctx: { game, commit(label), ui: {h, icon}, toast(msg, kind, ms), thumb(levelId) -> dataURL|'', levelOptions() -> [{value,label}],
//            preview() (runs the real title screen, exactly as shipped), onTitle?(text) }
//   The preview is the real title markup (src/ui/game/common.js logoHTML / particlesHTML) in a 1280×720 stage scaled to fit.
//   Click the logo, subtitle, prompt or backdrop in the preview to jump to its control. Typing updates the preview at once; the
//   change is committed (undo step + save) when the field loses focus.
import { LOGO_STYLES, TITLE_PARTICLES, KITS, WORLD_COLORS, setProjectKit } from '../../game/GameProject.js';
import { ensureCss, logoHTML, particlesHTML, esc, hex } from '../../ui/game/common.js';
import { MUSIC_STYLES, sfx } from '../../audio/Sfx.js';

export const KIT_INFO = {
  kart: { label: 'Kart racing', icon: 'vehicles', blurb: 'Race tracks, karts, item boxes, cups' },
  battle: { label: 'Pet battles', icon: 'characters', blurb: 'Turn-based battles with Pals and trainers' },
  rpg: { label: 'RPG', icon: 'backpack', blurb: 'Stats, levels, equipment and quests' },
  cards: { label: 'Trading cards', icon: 'stamp', blurb: 'Card packs, a binder and card duels' },
  home: { label: 'Home & cosy', icon: 'heart', blurb: 'Furniture, gardens, fishing, a house to decorate' },
  challenge: { label: 'Challenge', icon: 'flag', blurb: 'Medals, instant retry, ghost runs, clear conditions' },
  quest: { label: 'Exploration', icon: 'key', blurb: 'Abilities, ability gates, energy and a room map across the whole game' },
  view: { label: 'View', icon: 'camera', blurb: 'Side-scroller, top-down or fixed-room views for a whole level' },
  mode: { label: 'Game mode', icon: 'target', blurb: 'How to win and lose, score zones, spawners, HUD widgets, shops' },
  puzzle: { label: 'Puzzles', icon: 'gear', blurb: 'Push blocks, switches, mirrors, teleporters, rooms with undo' },
};
const STYLE_LABEL = { chunky: 'Chunky', rounded: 'Rounded', neon: 'Neon', carved: 'Carved', paper: 'Paper-cut', stencil: 'Stencil', storybook: 'Storybook', pixel: 'Pixel' };
const PARTICLE_LABEL = { none: 'None', leaves: 'Leaves', snow: 'Snow', stars: 'Stars', confetti: 'Confetti', bubbles: 'Bubbles' };
const SWATCHES = [0xffc61a, 0xff5a7a, 0x4fb4ff, 0x52c76a, 0x9b6bff, 0xff9a2e, 0x2ec4b6, 0xffffff, 0xffd9a0, 0x2b1636];
const SKY_BG = { day: 'linear-gradient(180deg,#5fb8ff,#bfe6ff 70%,#e9f7ff)', sunset: 'linear-gradient(180deg,#5a3a8a,#ff8a5c 60%,#ffd08a)', night: 'linear-gradient(180deg,#0b1030,#27306a 70%,#3d3a7a)', space: 'radial-gradient(ellipse at 50% 30%,#2a2160,#07051a 70%)', nebula: 'linear-gradient(160deg,#3a1660,#a03a8a 60%,#1a0f3a)', neon: 'linear-gradient(180deg,#1a0636,#5a1a8a 60%,#ff3ab0)', storm: 'linear-gradient(180deg,#2a3140,#56606e 70%)', undersea: 'linear-gradient(180deg,#0a4a7a,#0a2a4a 80%)' };

const CSS = `
.gb-td{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(320px,1fr);gap:18px;height:100%;min-height:0}
.gb-td-left{display:flex;flex-direction:column;gap:10px;min-width:0}
.gb-td-stagewrap{position:relative;width:100%;aspect-ratio:16/9;border-radius:16px;overflow:hidden;background:#0b0620;box-shadow:0 0 0 3px #ffffff1a,0 10px 30px #0008}
.gb-td-stage{position:absolute;left:0;top:0;width:1280px;height:720px;transform-origin:0 0;overflow:hidden}
.gb-td-bg{position:absolute;inset:0;background-size:cover;background-position:center}
.gb-td-bg img{position:absolute;inset:-4%;width:108%;height:108%;object-fit:cover;opacity:.55;filter:saturate(1.15) blur(1.5px);mix-blend-mode:luminosity;animation:gbDrift 26s ease-in-out infinite alternate}
@keyframes gbDrift{from{transform:scale(1.04) translateX(-1.5%)}to{transform:scale(1.12) translateX(1.5%)}}
.gb-td-stage .tbg{cursor:default}
.gb-td-stage .gbts{display:flex;flex-direction:column;align-items:center;justify-content:center;background:linear-gradient(180deg,#0b062055 0,transparent 35%,transparent 60%,#0b0620b0 100%)}
.gb-td-stage .gbts .lg{margin-top:-6vh;filter:drop-shadow(0 10px 18px #0006);cursor:pointer;border-radius:18px;padding:4px 14px;transition:box-shadow .15s}
.gb-td-stage .gbts .sub{margin-top:18px;font:900 22px var(--font,system-ui);color:#fff;letter-spacing:.04em;text-shadow:0 2px 0 #0008;cursor:pointer;border-radius:10px;padding:2px 10px}
.gb-td-stage .gbts .press{margin-top:9vh;font:900 26px var(--font,system-ui);color:#fff;text-shadow:0 3px 0 #0008,0 0 18px #fff6;animation:tbgPulse 1.4s ease-in-out infinite;letter-spacing:.06em;cursor:pointer;border-radius:10px;padding:2px 12px}
.gb-td-stage .gbts .menu{margin-top:6vh}
.gb-td-stage .gbts .foot{position:absolute;left:18px;bottom:14px;font:800 12px var(--font,system-ui);color:#ffffffa0;text-shadow:0 1px 0 #0008}
.gb-td-stage .gbts [data-edit]:hover{box-shadow:0 0 0 4px #ffffff66,0 0 0 9px #4fd1ff55}
.gb-td-stage.still .logo .l{animation:none!important}
.gb-td-stage .gbfs{display:flex;flex-direction:column;align-items:center;justify-content:center;background:radial-gradient(ellipse at 50% 30%,#3b2370cc,#120a24ee 75%)}
.gb-td-stage .gbfs h1{margin:0 0 30px;font:900 44px var(--font,system-ui);text-shadow:0 4px 0 #0008}
.gb-td-stage .gbfs .row{display:flex;gap:26px}
.gb-td-stage .gbfs .card{width:300px;height:330px;border-radius:28px;padding:22px;background:linear-gradient(180deg,#34205af0,#211339f0);box-shadow:0 0 0 4px #ffffff1c,0 12px 0 #0007;display:flex;flex-direction:column;gap:12px;font:900 22px var(--font,system-ui)}
.gb-td-stage .gbfs .card.sel{transform:translateY(-10px) scale(1.04);box-shadow:0 0 0 5px var(--acc),0 0 34px 6px color-mix(in srgb,var(--acc) 55%,transparent),0 18px 0 #0007}
.gb-td-stage .gbfs .card b{display:inline-grid;place-items:center;width:44px;height:44px;border-radius:14px;background:var(--acc);color:#2b1636;margin-right:10px}
.gb-td-stage .gbfs .card i{font-style:normal;margin:auto;display:grid;place-items:center;width:84px;height:84px;border-radius:50%;border:4px dashed #ffffff55;font-size:44px;color:#ffffffa0}
.gb-td-stage .gbfs .arcade{font:900 30px var(--font,system-ui);color:#ffe9c9;text-align:center;line-height:1.4}
.gb-td-bar{display:flex;gap:6px;align-items:center;flex-wrap:wrap}
.gb-td-right{min-height:0;overflow:auto;padding-right:6px}
.gb-td-tabs{display:flex;gap:4px;margin-bottom:12px;position:sticky;top:0;z-index:2;background:#fff;padding-bottom:8px}
.gb-field{display:flex;flex-direction:column;gap:5px;margin:0 0 12px}
.gb-field>label{font:900 11.5px var(--font,system-ui);color:var(--ink2,#5b6488);letter-spacing:.04em;text-transform:uppercase}
.gb-field small{color:var(--ink3,#8f97b8);font:700 11.5px var(--font,system-ui)}
.gb-styles{display:grid;grid-template-columns:repeat(4,1fr);gap:6px}
.gb-styles button{height:50px;border-radius:12px;background:linear-gradient(180deg,#3b2a66,#22163f);box-shadow:inset 0 0 0 2px #0000;overflow:hidden;position:relative}
.gb-styles button.on{box-shadow:0 0 0 3px #4d8dff,0 0 0 6px #4d8dff33}
.gb-styles button .tbg{position:absolute;inset:0;display:grid;place-items:center;pointer-events:none}
.gb-styles button .tbg .logo{font-size:21px!important}
.gb-styles button .tbg .logo .l{animation:none}
.gb-styles button span.nm{position:absolute;left:0;right:0;bottom:1px;font:800 9px var(--font,system-ui);color:#fffc;text-shadow:0 1px 0 #000a}
.gb-swatches{display:flex;gap:5px;flex-wrap:wrap;align-items:center}
.gb-swatches button{width:24px;height:24px;border-radius:8px;box-shadow:inset 0 0 0 2px #0002}
.gb-swatches button.on{box-shadow:0 0 0 2px #fff,0 0 0 4px #4d8dff}
.gb-swatches input[type=color]{width:30px;height:26px;border:0;background:none;padding:0;cursor:pointer}
.gb-pages textarea{min-height:64px}
.gb-sec-row{display:flex;gap:8px;align-items:flex-start;margin-bottom:8px;background:#f4f6fc;border-radius:12px;padding:8px;color:var(--ink,#2a3252)}
.gb-sec-row small{color:var(--ink3,#8f97b8);font:700 11.5px var(--font,system-ui)}
.gb-sec-row>div{flex:1;display:flex;flex-direction:column;gap:5px}
.gb-kits{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.gb-kit{display:flex;gap:10px;align-items:center;text-align:left;padding:10px;border-radius:14px;background:#f4f6fc;box-shadow:inset 0 0 0 2px #e3e8f5;color:var(--ink,#2a3252)}
.gb-kit.on{background:#eaf3ff;box-shadow:inset 0 0 0 2px #4d8dff}
.gb-kit b{display:block;font:900 13.5px var(--font,system-ui)} .gb-kit small{display:block;font:700 11px var(--font,system-ui);color:var(--ink3,#8f97b8);margin-top:2px}
.gb-kit .ic{flex:none;display:grid;place-items:center;width:34px;height:34px;border-radius:11px;background:#fff;color:var(--ink2,#5b6488)}
.gb-kit.on .ic{background:#4d8dff;color:#fff}
`;

const clampTxt = (s, n) => String(s ?? '').slice(0, n);
export function openTitleDesigner(host, ctx, o = {}) {
  ensureCss();
  if (!document.getElementById('gb-td-css')) { const s = document.createElement('style'); s.id = 'gb-td-css'; s.textContent = CSS; document.head.append(s); }
  const { h, icon } = ctx.ui; const g = () => ctx.game;
  let tab = o.tab || 'title'; let mode = tab === 'saves' ? 'files' : 'press'; let still = false; let listening = null;
  const stage = h('div', { class: 'gb-td-stage' }); const wrap = h('div', { class: 'gb-td-stagewrap' }, stage);
  const fit = () => { const w = wrap.clientWidth || 640; stage.style.transform = `scale(${w / 1280})`; };
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(fit) : null; ro?.observe(wrap);
  const focusField = (key) => { if (tab !== 'title') setTab('title'); const f = right.querySelector(`[data-key="${key}"]`); if (f) { f.focus(); f.select?.(); f.scrollIntoView?.({ block: 'center', behavior: 'smooth' }); f.closest('.gb-field')?.animate?.([{ background: '#4fd1ff33' }, { background: 'transparent' }], { duration: 900 }); } };
  // ---------------------------------------------------------------- preview
  function renderPreview(animate = false) {
    const G = g(); const ts = G.titleScreen || {};
    const bgId = ts.bg || G.worlds?.[0]?.hub || G.worlds?.[0]?.levels?.[0] || null;
    const sky = (() => { try { return G.levels[bgId]?.min?.s?.sky; } catch (e) { return null; } })() || 'day';
    const img = bgId ? ctx.thumb(bgId) : '';
    stage.classList.toggle('still', still && !animate);
    const acc = hex(ts.color, '#ffc61a');
    let screen;
    if (mode === 'files') {
      const n = G.saveSlots || 0;
      screen = `<div class="tbg gbfs" style="--acc:${acc}"><h1>${n ? 'Choose a file' : 'Arcade mode'}</h1>${n ? `<div class="row">${Array.from({ length: n }, (_, i) => `<div class="card${i === 0 ? ' sel' : ''}"><div><b>${i + 1}</b>File ${i + 1}</div><i>+</i><div style="text-align:center;font-size:18px;color:#ffffffb8">New game</div></div>`).join('')}</div>` : '<div class="arcade">No saving: every play starts fresh.<br>Great for short challenge games.</div>'}</div>`;
    } else {
      const sub = ts.sub || (G.author ? `A Toybox game by ${G.author}` : 'A Toybox game');
      const items = ['Start game', 'Credits', 'Leave game'];
      const slot = mode === 'menu' || ts.pressStart === false ? `<div class="menu">${items.map((t, i) => `<div class="mi${i === 0 ? ' sel' : ''}">${esc(t)}</div>`).join('')}</div>` : `<div class="press" data-edit="prompt">${esc(ts.prompt || 'Press Enter')}</div>`;
      screen = `${particlesHTML(ts.particles, ts.particles === 'stars' ? 38 : 28)}<div class="vig"></div>
        <div class="lg" data-edit="logo">${logoHTML(ts, ts.logo || G.title)}</div><div class="sub" data-edit="sub">${esc(sub)}</div>${slot}<div class="foot">Made with Toybox</div>`;
      screen = `<div class="tbg gbts" style="--acc:${acc}">${screen}</div>`;
    }
    stage.innerHTML = `<div class="gb-td-bg" data-edit="bg" style="background:${SKY_BG[sky] || SKY_BG.day}">${img ? `<img src="${img}" alt="">` : ''}</div>${screen}`;
    stage.querySelectorAll('[data-edit]').forEach((e) => e.addEventListener('click', (ev) => { ev.stopPropagation(); focusField(e.dataset.edit); }));
    fit();
  }
  const live = (fn) => { fn(g()); still = true; renderPreview(); };
  const commit = (label) => { ctx.commit(label); };
  const seg = (opts, cur, onPick) => h('div', { class: 'gb-seg' }, opts.map(([v, l]) => h('button', { class: v === cur ? 'on' : '', onclick: () => onPick(v) }, l)));
  const text = (key, value, ph, max, onLive, label) => {
    const i = h('input', { class: 'gb-input', type: 'text', value: value ?? '', placeholder: ph || '', maxlength: max, 'data-key': key });
    i.addEventListener('input', () => live((G) => onLive(G, clampTxt(i.value, max))));
    i.addEventListener('change', () => { commit(label); });
    i.addEventListener('keydown', (e) => { if (e.key === 'Enter') i.blur(); e.stopPropagation(); });
    return i;
  };
  const colorPick = (cur, onPick, label) => {
    const inp = h('input', { type: 'color', value: hex(cur), 'aria-label': label });
    inp.addEventListener('input', () => live((G) => onPick(G, parseInt(inp.value.slice(1), 16))));
    inp.addEventListener('change', () => { commit(label); body(); });
    return h('div', { class: 'gb-swatches' }, SWATCHES.map((c) => h('button', { class: c === cur ? 'on' : '', style: { background: hex(c) }, 'aria-label': hex(c), onclick: () => { onPick(g(), c); commit(label); body(); renderPreview(); } })), inp);
  };
  const field = (label, ...kids) => h('div', { class: 'gb-field' }, h('label', {}, label), ...kids);
  // ---------------------------------------------------------------- tabs
  const right = h('div', { class: 'gb-td-right' });
  function body() {
    const G = g(); const ts = G.titleScreen;
    const tabs = h('div', { class: 'gb-td-tabs gb-seg' }, [['title', 'Title screen'], ['saves', 'Saves & options'], ['credits', 'Credits & story'], ['settings', 'Game settings']].map(([id, l]) => h('button', { class: tab === id ? 'on' : '', onclick: () => setTab(id) }, l)));
    const kids = [tabs];
    if (tab === 'title') {
      kids.push(field('Logo text', text('logo', ts.logo, G.title, 40, (G2, v) => { G2.titleScreen.logo = v || G2.title; }, 'Logo text'), h('small', {}, 'Tip: click anything in the preview to edit it')));
      kids.push(field('Lettering', h('div', { class: 'gb-styles' }, LOGO_STYLES.map((st) => h('button', { class: ts.style === st ? 'on' : '', 'data-tip': STYLE_LABEL[st] || st, onclick: () => { G.titleScreen.style = st; still = false; commit('Lettering: ' + (STYLE_LABEL[st] || st)); body(); renderPreview(true); } },
        h('div', { class: 'tbg', html: logoHTML({ ...ts, style: st }, 'Ab') }), h('span', { class: 'nm' }, STYLE_LABEL[st] || st))))));
      kids.push(field('Main colour', colorPick(ts.color, (G2, c) => { G2.titleScreen.color = c; }, 'Logo colour')));
      kids.push(field('Shadow colour', colorPick(ts.color2, (G2, c) => { G2.titleScreen.color2 = c; }, 'Logo shadow colour')));
      kids.push(field('Subtitle', text('sub', ts.sub, G.author ? `A Toybox game by ${G.author}` : 'A Toybox game', 80, (G2, v) => { G2.titleScreen.sub = v; }, 'Subtitle')));
      const ps = h('div', { class: 'gb-row' }, seg([[true, 'Press-start prompt'], [false, 'Straight to the menu']], ts.pressStart !== false, (v) => { G.titleScreen.pressStart = v; mode = v ? 'press' : 'menu'; commit(v ? 'Press-start on' : 'Press-start off'); body(); renderPreview(); }));
      kids.push(field('Opening', ps, ts.pressStart !== false ? text('prompt', ts.prompt, 'Press Enter', 40, (G2, v) => { G2.titleScreen.prompt = v || 'Press Enter'; }, 'Prompt text') : null));
      const bgSel = h('select', { class: 'gb-select', 'data-key': 'bg', onchange: (e) => { G.titleScreen.bg = e.target.value || null; commit('Title backdrop'); renderPreview(); } },
        h('option', { value: '', selected: !ts.bg }, 'The first level (default)'), ctx.levelOptions().map((x) => h('option', { value: x.value, selected: ts.bg === x.value }, x.label)));
      kids.push(field('Backdrop', bgSel, h('small', {}, 'The level turns slowly behind the logo in the real game')));
      kids.push(field('Falling particles', h('div', { class: 'gb-seg gb-wrap' }, TITLE_PARTICLES.map((p) => h('button', { class: ts.particles === p ? 'on' : '', onclick: () => { G.titleScreen.particles = p; commit('Particles: ' + PARTICLE_LABEL[p]); body(); renderPreview(); } }, PARTICLE_LABEL[p] || p)))));
      const mus = h('select', { class: 'gb-select', onchange: (e) => { G.titleScreen.music = e.target.value; commit('Title music'); if (listening) audition(e.target.value); } },
        h('option', { value: '', selected: !ts.music }, 'Keep the current theme'), [...projectSongs(G),...MUSIC_STYLES].map((m) => h('option', { value: m.id, selected: ts.music === m.id }, m.label)));
      const lis = h('button', { class: 'gb-btn' + (listening ? ' on' : ''), onclick: () => { if (listening) stopAudition(); else audition(G.titleScreen.music || 'meadow'); body(); }, html: icon(listening ? 'close' : 'music', 14) + (listening ? 'Stop' : 'Listen') });
      kids.push(field('Music', h('div', { class: 'gb-row' }, mus, lis)));
    } else if (tab === 'saves') {
      kids.push(field('Save slots', seg([[0, 'None (arcade)'], [1, '1 file'], [3, '3 files']], G.saveSlots === 2 ? 3 : G.saveSlots, (v) => { G.saveSlots = v; mode = 'files'; commit('Save slots'); body(); renderPreview(); }),
        h('small', {}, G.saveSlots ? 'Players pick a file; progress, stars and treasures are kept' : 'Nothing is saved: every play starts fresh')));
      kids.push(field('Between levels',h('button',{class:'gb-btn',onclick:()=>editGameMemory(G,()=>{commit('Travel and progress');body()})},'Travel & progress…')));
      if (G.saveSlots) kids.push(field('Saves when', seg([['clear+hub', 'Clear + hub'], ['clear', 'Level cleared'], ['always', 'Every checkpoint']], G.options.savesWhen, (v) => { G.options.savesWhen = v; commit('Saves when'); body(); })));
      kids.push(field('Maker note pins',seg([['hidden','Hidden'],['allow','Player choice']], G.options.allowMakerPins ? 'allow' : 'hidden', v => {
        G.options.allowMakerPins = v === 'allow'; commit('Maker note pins'); body();
      }), h('small', {}, 'Player choice adds a Display switch for notes and editor guides throughout this game. Hidden keeps them off, even for players who enabled them elsewhere.')));
      const lives = G.options.lives || 0;
      kids.push(field('Lives', seg([[0, 'Off (retry freely)'], [3, '3'], [5, '5'], [9, '9']], [0, 3, 5, 9].includes(lives) ? lives : -1, (v) => { G.options.lives = v; commit(v ? `${v} lives` : 'Lives off'); body(); }),
        h('small', {}, lives ? `Running out of lives returns the player to the hub (or the map)` : 'Falling just puts the hero back at the last checkpoint')));
      kids.push(field('When the game is finished', seg([['credits', 'Credits, then title'], ['roam', 'Keep playing (free roam)']], G.options.onFinish, (v) => { G.options.onFinish = v; commit('On finish'); body(); })));
      const startSel = h('select', { class: 'gb-select', onchange: (e) => { G.start = e.target.value || null; commit('Game start'); } },
        h('option', { value: '', selected: !G.start }, 'First world (its hub, else its first level)'), ctx.levelOptions().map((x) => h('option', { value: x.value, selected: G.start === x.value || G.start === 'game:' + x.value }, x.label)));
      kids.push(field('A new game starts in', startSel));
      const finSel = h('select', { class: 'gb-select', onchange: (e) => { G.credits.after = e.target.value || null; commit('Finale level'); } },
        h('option', { value: '', selected: !G.credits.after }, 'The last level of the last world'), ctx.levelOptions().map((x) => h('option', { value: x.value, selected: G.credits.after === x.value }, x.label)));
      kids.push(field('Clearing this level rolls the credits', finSel));
    } else if (tab === 'credits') {
      const secs = G.credits.sections;
      kids.push(field('Credits', ...secs.map((s, i) => {
        const t = h('input', { class: 'gb-input', type: 'text', value: s.title, placeholder: 'Section title (e.g. Made by)', maxlength: 40 });
        t.addEventListener('change', () => { s.title = t.value.trim(); commit('Credits'); }); t.addEventListener('keydown', (e) => e.stopPropagation());
        const n = h('textarea', { class: 'gb-input', rows: 3, placeholder: 'One name per line' }); n.value = s.names.join('\n');
        n.addEventListener('change', () => { s.names = n.value.split('\n').map((x) => x.trim()).filter(Boolean); commit('Credits'); }); n.addEventListener('keydown', (e) => e.stopPropagation());
        return h('div', { class: 'gb-sec-row' }, h('div', {}, t, n), h('button', { class: 'gb-icon', 'data-tip': 'Remove section', html: icon('trash', 15), onclick: () => { secs.splice(i, 1); commit('Remove credits section'); body(); } }));
      }), h('button', { class: 'gb-btn', html: icon('plus', 14) + 'Add a section', onclick: () => { secs.push({ title: secs.length ? 'Thanks to' : 'Made by', names: [] }); commit('Add credits section'); body(); } }),
      h('small', {}, '"Made with Toybox" is added at the end automatically')));
      const pages = (key, label, hint) => {
        const ta = h('textarea', { class: 'gb-input', rows: 4, placeholder: hint }); ta.value = (G.story[key] || []).map((p) => p.text).join('\n\n');
        ta.addEventListener('change', () => { G.story[key] = ta.value.split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean).map((text) => ({ text })); commit(label); });
        ta.addEventListener('keydown', (e) => e.stopPropagation());
        return field(label, ta, h('small', {}, 'One page per paragraph (leave an empty line between pages)'));
      };
      kids.push(h('div', { class: 'gb-pages' }, pages('intro', 'Story before a new game', 'Once upon a time...'), pages('outro', 'Story after the finale', 'And they all lived happily...')));
    } else {
      const ti = h('input', { class: 'gb-input', type: 'text', value: G.title, maxlength: 60, 'data-key': 'title' });
      ti.addEventListener('input', () => { const old = G.title; G.title = ti.value.trim() || 'My Game'; if (!G.titleScreen.logo || G.titleScreen.logo === old) G.titleScreen.logo = G.title; still = true; renderPreview(); });
      ti.addEventListener('change', () => { commit('Rename game'); ctx.onTitle?.(G.title); }); ti.addEventListener('keydown', (e) => { if (e.key === 'Enter') ti.blur(); e.stopPropagation(); });
      kids.push(field('Game title', ti));
      const obstruction=h('select',{class:'gb-select',onchange:e=>{G.options.obstruction=e.target.value;commit('Camera obstruction')}});
      for(const [id,label]of obstructionChoices)obstruction.add(new Option(label,id));
      obstruction.value=G.options.obstruction||'auto';
      kids.push(field('Camera obstruction',obstruction,h('small',{},'Default when scenery hides Pip. Levels and individual pieces can override it.')));
      kids.push(field('Game balance',h('button',{class:'gb-btn',onclick:()=>balanceStudio(G,()=>{commit('Game balance');body()})},'Tune game…'),h('small',{},Object.keys(G.options.balance||{}).length+' overrides • movement, RPG, ranged equipment and magic')));
      kids.push(field('Story paths',h('button',{class:'gb-btn',onclick:()=>threadStudio(G,()=>{commit('Story paths');body()})},'Story paths…'),h('small',{},(G.options.threads?.scenes.length||0)+' scenes • choices, bonds and endings')));
      kids.push(field('Campaign RPG', h('button', { class:'gb-btn', onclick:()=>editCampaign(G,()=>{commit('Campaign RPG');body()}).catch(e=>ctx.toast?.(e.message,'bad')) }, 'Quests and defaults…'),
        h('small',{}, Object.keys(G.story.quests || {}).length + ' game-wide RPG quests • ' + (G.systems.rpg ? 'RPG in every level' : 'only in levels with RPG'))));
      kids.push(field('Pet progression',h('button',{class:'gb-btn',onclick:()=>editLessons(G,()=>{commit('Pet moves');body()})},'Pet moves…'),h('small',{},'Growth, evolution and lessons · '+new Set([...Object.keys(G.options.learnsets||{}),...Object.keys(G.options.evolutions||{}),...Object.keys(G.options.petGrowth?.species||{})]).size+' custom species')));
      kids.push(field('Made by', text('author', G.author, 'Your name', 60, (G2, v) => { G2.author = v.trim(); }, 'Author')));
      kids.push(field('Kits', h('div', { class: 'gb-kits' }, KITS.map((k) => { const on = !!G.systems[k]; const info = KIT_INFO[k] || { label: k, icon: 'gear', blurb: '' };
        return h('button', { class: 'gb-kit' + (on ? ' on' : ''), 'aria-pressed': String(on), onclick: () => { setProjectKit(G, k, !on); commit((on ? 'Kit off: ' : 'Kit on: ') + info.label); body(); } },
          h('span', { class: 'ic', html: icon(info.icon, 18) }), h('span', {}, h('b', {}, info.label), h('small', {}, info.blurb))); })),
        h('small', {}, 'Kits switch on whole game systems for every level of this game')));
      const cols = G.collectibles;
      kids.push(field('Collectibles', h('div', { class: 'gb-sec-row' }, h('div', {}, h('b', {}, '★ Stars'), h('small', {}, 'Always on: one for clearing a level, one per Bonus Star. Saved forever'))),
        ...cols.map((c, i) => {
          const nm = h('input', { class: 'gb-input', type: 'text', value: c.label, maxlength: 24 }); nm.addEventListener('change', () => { c.label = nm.value.trim() || c.id; commit('Collectible name'); }); nm.addEventListener('keydown', (e) => e.stopPropagation());
          const ic = h('input', { class: 'gb-input gb-narrow', type: 'text', value: c.icon, maxlength: 2 }); ic.addEventListener('change', () => { c.icon = ic.value || '◆'; commit('Collectible icon'); }); ic.addEventListener('keydown', (e) => e.stopPropagation());
          return h('div', { class: 'gb-sec-row' }, h('div', {}, h('div', { class: 'gb-row' }, ic, nm), seg([[false, 'Saved forever'], [true, 'Per run']], c.perLevel, (v) => { c.perLevel = v; commit('Collectible'); body(); })),
            h('button', { class: 'gb-icon', 'data-tip': 'Remove', html: icon('trash', 15), onclick: () => { cols.splice(i, 1); commit('Remove collectible'); body(); } }));
        }),
        h('button', { class: 'gb-btn', html: icon('plus', 14) + 'Add a collectible kind', onclick: () => { const id = 'c' + (cols.length + 1); cols.push({ id, label: ['Gems', 'Shells', 'Acorns', 'Bolts'][cols.length % 4], icon: ['◆', '❂', '♣', '⚙'][cols.length % 4], color: WORLD_COLORS[(cols.length + 2) % WORLD_COLORS.length], perLevel: false }); commit('Add collectible'); body(); } })));
      // W5a I6: assist options this game OFFERS (players switch them on per save in Settings; off by default)
      const as = G.options.assist || { extraHearts: 0, slowClock: false, skipAfter: 0 };
      const putAs = (patch, label) => { const n = { ...as, ...patch }; if (n.extraHearts || n.slowClock || n.skipAfter) G.options.assist = n; else delete G.options.assist; commit(label); body(); };
      const numIn = (v, max, fn) => { const i = h('input', { class: 'gb-input gb-narrow', type: 'number', min: 0, max, step: 1, value: v }); i.addEventListener('keydown', (e) => e.stopPropagation()); i.addEventListener('change', () => fn(Math.max(0, Math.min(max, Math.round(+i.value || 0))))); return i; };
      kids.push(field('Helping Hand', h('div', { class: 'gb-sec-row' }, h('div', {},
        h('div', { class: 'gb-row' }, h('small', {}, 'Extra hearts'), numIn(as.extraHearts, 5, (v) => putAs({ extraHearts: v }, 'Assist: extra hearts'))),
        h('div', { class: 'gb-row' }, h('small', {}, 'Slower level clock'), seg([[false, 'Off'], [true, 'On (+50 %)']], !!as.slowClock, (v) => putAs({ slowClock: v }, 'Assist: slow clock'))),
        h('div', { class: 'gb-row' }, h('small', {}, 'Offer "skip this level" after'), numIn(as.skipAfter, 20, (v) => putAs({ skipAfter: v }, 'Assist: skip')), h('small', {}, 'tries (0 = never)')))),
        h('small', {}, 'Players switch the Helping Hand on in Settings (off by default). A skipped level counts as cleared, without its stars')));
    }
    right.replaceChildren(...kids);
  }
  function audition(id) { try { sfx.unlock?.(); if (!listening) listening = { was: sfx.musicOn, style: sfx.musicStyle }; sfx.setMusicStyle(projectTrack(g(),id || 'meadow')); sfx.music(true); } catch (e) {} }
  function stopAudition() { if (!listening) return; try { sfx.setMusicStyle(listening.style); sfx.music(listening.was); } catch (e) {} listening = null; }
  function setTab(id) { tab = id; if (id === 'saves') mode = 'files'; else if (id === 'title' && mode === 'files') mode = 'press'; body(); renderPreview(); syncModeBar(); }
  const modeBar = h('div', { class: 'gb-td-bar' },
    h('div', { class: 'gb-seg', 'aria-label': 'Preview screen' }, [['press', 'Title'], ['menu', 'Menu'], ['files', 'File select']].map(([m, l]) => h('button', { 'data-mode': m, onclick: (e) => { mode = m; [...e.currentTarget.parentNode.children].forEach((b) => b.classList.toggle('on', b.dataset.mode === m)); renderPreview(); } }, l))),
    h('div', { style: { flex: 1 } }),
    h('button', { class: 'gb-btn', 'data-tip': 'Replay the logo animation', onclick: () => { still = false; renderPreview(true); }, html: icon('restart', 14) + 'Replay' }),
    h('button', { class: 'gb-btn primary', 'data-tip': 'Preview', 'data-sub': 'Runs the title screen exactly as players will see it', onclick: () => { stopAudition(); ctx.preview?.(); }, html: icon('play', 14) + 'Preview' }));
  function syncModeBar() { modeBar.querySelectorAll('[data-mode]').forEach((b) => b.classList.toggle('on', b.dataset.mode === mode)); }
  const el = h('div', { class: 'gb-td' }, h('div', { class: 'gb-td-left' }, wrap, modeBar, h('small', { class: 'gb-hint' }, 'This is a live preview: click the logo, the subtitle or the prompt to edit them.')), right);
  host.replaceChildren(el);
  body(); renderPreview(true); syncModeBar(); requestAnimationFrame(fit);
  return { el, refresh: () => { body(); renderPreview(); syncModeBar(); }, setTab: (id) => setTab(id), dispose: () => { stopAudition(); ro?.disconnect(); } };
}
