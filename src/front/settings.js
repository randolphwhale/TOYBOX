// W5a-FRONT: the one Settings screen (V3_WAVE5 2.1). Tabs: Controls, Camera, Sound, Display, Game, Data (Q / R or the tab row).
// EVERY setting of the player lives here and only here, once (w, 2026-12-25: "options" and "settings" both had sound and controls). The pause
// menu, the main menu and the editor's Help menu all open this same screen (App.openSettings -> Front.openOverlay('settings')); none of
// them has a switch or a level of its own. dev/qa/successor/oneSettings.test.mjs checks it.
// Every option is a row of choice buttons (keyboard: left / right walk the choices, Enter picks; mouse: click), applied at once.
// Where values live (each system keeps its own store; nothing here duplicates them):
//   Controls  input/Bindings.js live bindings (toybox.controls.v1): scheme, two-hands layout, hold or toggle; "Change any key" opens the
//             list of keys (src/ui/ControlsPanel.js) on top
//   Camera    toybox.camera.v1 (read by src/play/camera/options.js): align (follow), zoom, fallLook; turning speeds and invert are bindings
//   Sound     audio/core.js mixer (toybox.audio.v1)
//   Display   toybox.settings.v1 display (App.applySettings: quality preset, shadows, render scale, HUD scale, reduce motion);
//             FOV and screen shake go to toybox.camera.v1 (fov, shake) so the play camera reads them as before
//   Game      toybox.settings.v1 game: moveTips ('level' = what each level says), speedrun timer, assist defaults (I6, read by the
//             game layer: { extraHearts, slowClock, skipAfter })
//   Data      storage meter, export / import every toybox.* key as one file, erase a game's save files, reset tips, first-run again
import { h, ic, plural } from './dom.js';
import { lsGet, lsSet, lsDel, lsKeys, lsUsage, writeFront } from './store.js';
import { getBindings } from '../input/Bindings.js';
import { mixer } from '../audio/core.js';
import { sfx } from '../audio/Sfx.js';
import { readSettings, writeSettings, qualityPreset } from '../App.js';
import { listBuiltinGames } from '../games/index.js';
import { listGames } from '../game/GameProject.js';

const TABS = [['controls', 'Controls', 'keyboard'], ['camera', 'Camera', 'camera'], ['sound', 'Sound', 'sound'], ['display', 'Display', 'eye'], ['game', 'Game', 'game'], ['data', 'Data', 'save']];
const CAM_KEY = 'toybox.camera.v1';
const readCam = () => { try { const o = JSON.parse(lsGet(CAM_KEY) || '{}'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } };
const writeCam = (patch) => lsSet(CAM_KEY, JSON.stringify({ ...readCam(), ...patch, v: 1 }));
const kb = (n) => (n < 1048576 ? Math.round(n / 1024) + ' KB' : (n / 1048576).toFixed(1) + ' MB');

export function settingsScreen(F, p) {
  const tab = (p.tab ||= 'controls');
  const app = F.app;
  const S = app?.settings?.() || readSettings();
  const set = (patch) => { if (F.app?.setSettings) F.app.setSettings(patch); else writeSettings(patch); F.rerender(); };
  const B = (() => { try { return getBindings(); } catch (e) { return null; } })();
  // one option row: label, help, [[value, text], ...], current value, pick(value)
  const seg = (title, sub, opts, cur, pick, key) => h('div', { class: 'tbf-opt', 'data-opt': key || title },
    h('div', { class: 'lbl' }, h('b', {}, title), sub ? h('small', {}, sub) : null),
    h('div', { class: 'tbf-seg', role: 'radiogroup', 'aria-label': title }, opts.map(([v, t]) => h('button', { class: v === cur ? 'on' : '', role: 'radio', 'aria-checked': v === cur ? 'true' : 'false', onclick: () => pick(v) }, t))));
  // a level that slides: value() now, set(v) at once; left and right move it by one step (hud/menunav.js), the mouse drags it
  const slide = (title, sub, { min, max, step, value, set: put, say, done }, key) => { const val = h('b', {}, say(value())), r = h('input', { type: 'range', min, max, step, value: value(), 'data-nav': '', 'aria-label': title }); r.addEventListener('input', () => { put(+r.value); val.textContent = say(+r.value); done?.(); }); return h('div', { class: 'tbf-opt', 'data-opt': key }, h('div', { class: 'lbl' }, h('b', {}, title), sub ? h('small', {}, sub) : null), h('div', { class: 'tbf-slide' }, r, val)); };
  const onOff = (title, sub, cur, pick, key) => seg(title, sub, [[false, 'Off'], [true, 'On']], !!cur, pick, key);
  const action = (title, sub, label, fn, cls = '', key) => h('div', { class: 'tbf-opt', 'data-opt': key || title }, h('div', { class: 'lbl' }, h('b', {}, title), sub ? h('small', {}, sub) : null), h('button', { class: 'tbf-btn ' + cls, onclick: fn }, label));
  // press twice within 3 s (no confirm() in the sandbox)
  const armed = (label, armedLabel, fn) => { let t = 0; const b = h('button', { class: 'tbf-btn danger', onclick: () => { if (b.classList.contains('armed')) { clearTimeout(t); fn(); return; } b.classList.add('armed'); b.textContent = armedLabel; t = setTimeout(() => { b.classList.remove('armed'); b.textContent = label; }, 3000); } }, label); return b; };
  const openControls = (t) => import('../ui/ControlsPanel.js').then((m) => m.openControls({ tab: t, onClose: () => F.rerender() })).catch((e) => { console.error(e); F.toast('The Controls panel could not open', 'bad'); });

  let body;
  if (tab === 'controls') {
    const sch = B?.scheme || 'auto';
    body = [
      seg('How you play', 'Keys + Mouse: WASD and the mouse. Two Hands: no mouse, the right hand turns the camera. Both: whatever you touch.', [['km', 'Keys + Mouse'], ['th', 'Two Hands'], ['auto', 'Both']], sch, (v) => { B?.setScheme(v); F.rerender(); }, 'scheme'),
      seg('Two Hands layout', B?.thPreset === 'ijkl' ? 'I J K L turn the camera, U spins, H attacks, semicolon aims, O interacts. Best where arrows + Space jam.' : 'Arrows turn the camera, comma spins, slash attacks, full stop aims, Enter interacts.', [['arrows', 'Arrow keys'], ['ijkl', 'I J K L']], B?.thPreset || 'arrows', (v) => { B?.setPreset(v); F.rerender(); }, 'preset'),
      onOff('Double-tap to run', 'Tap a movement key twice and hold it: you run until you stop', B?.opts?.doubleTapRun, (v) => { B?.setOpt('doubleTapRun', v); F.rerender(); }, 'doubleTapRun'),
      seg('Run key', 'Only if you give Run a key: hold it, or press it once to run until you stop', [[false, 'Hold'], [true, 'Toggle']], !!B?.opts?.runToggle, (v) => { B?.setOpt('runToggle', v); F.rerender(); }, 'runToggle'),
      seg('Aim', 'Automatic: hold with the mouse, toggle with two hands', [[null, 'Automatic'], ['hold', 'Hold'], ['toggle', 'Toggle']], B?.opts?.aimMode ?? null, (v) => { B?.setOpt('aimMode', v); F.rerender(); }, 'aimMode'),
      seg('Retry from checkpoint', 'Hold the key for a moment so a stray tap never warps you back', [[true, 'Hold'], [false, 'Instant']], B?.opts?.holdRetry !== false, (v) => { B?.setOpt('holdRetry', v); F.rerender(); }, 'holdRetry'),
      action('Change any key', 'Every action for walking, vehicles, swimming and climbing; clashes are shown as you go', 'Open the key list', () => openControls('foot'), 'primary', 'keys'),
      onOff('Hide the cursor with Two Hands', 'The pointer fades after 2 seconds when you are not using the mouse', B?.opts?.cursorHide, (v) => { B?.setOpt('cursorHide', v); F.rerender(); }, 'cursorHide'),
    ];
  } else if (tab === 'camera') {
    const c = readCam(), times = (v) => v.toFixed(2) + '×';
    body = [
      seg('Camera follow', 'How strongly the camera swings behind you as you run', [[null, 'Auto'], ['off', 'Off'], ['low', 'Low'], ['normal', 'Normal'], ['high', 'High']], c.align ?? null, (v) => { writeCam({ align: v }); F.rerender(); }, 'align'),
      seg('Distance', 'How far the camera stays from the hero', [[0, 'Close'], [1, 'Normal'], [2, 'Far']], typeof c.zoom === 'number' ? c.zoom : 1, (v) => { writeCam({ zoom: v }); F.rerender(); }, 'zoom'),
      onOff('Look down when falling', 'The camera tips down during long falls so you can see where you land', c.fallLook !== false, (v) => { writeCam({ fallLook: v }); F.rerender(); }, 'fallLook'),
      seg('Gravity turns', 'How fast the view turns when gravity changes, such as when a planet pulls you in', [['slow', 'Slow'], ['normal', 'Normal'], ['fast', 'Fast'], ['instant', 'Instant']], c.gravityTurn || 'normal', (v) => { writeCam({ gravityTurn: v }); F.rerender(); }, 'gravityTurn'),
      onOff('Invert up / down', 'Flip the vertical look direction (flight-stick style)', B?.opts?.invertY, (v) => { B?.setOpt('invertY', v); F.rerender(); }, 'invertY'),
      onOff('Invert left / right', 'Flip the horizontal look direction', B?.opts?.invertX, (v) => { B?.setOpt('invertX', v); F.rerender(); }, 'invertX'),
      slide('Mouse sensitivity', 'How far the camera turns when the mouse moves', { min: 0.2, max: 3, step: 0.05, value: () => B?.opts?.mouseSens ?? 1, set: (v) => B?.setOpt('mouseSens', v), say: times }, 'mouseSens'),
      slide('Camera key speed', 'Two Hands: how fast the camera keys turn the view', { min: 0.5, max: 2, step: 0.05, value: () => B?.opts?.keyLook ?? 1, set: (v) => B?.setOpt('keyLook', v), say: times }, 'keyLook'),
    ];
  } else if (tab === 'sound') {
    let blip = 0; const heard = (k) => () => { const t = performance.now(); if (k === 'music' || t - blip < 120) return; blip = t; try { sfx.unlock?.(); sfx.play(k === 'ui' ? 'ui_slider' : 'pickup', { bus: k === 'ui' ? 'ui' : 'sfx' }); } catch (e) {} };
    const vol = (k, title, sub) => slide(title, sub, { min: 0, max: 100, step: 5, value: () => Math.round((+mixer[k] || 0) * 100), set: (v) => mixer.set(k, v / 100), say: (v) => (v ? v + '%' : 'Off'), done: heard(k) }, k);
    body = [
      onOff('Sound', 'Turn every sound and the music on or off', !mixer.muted, (v) => { sfx.setMuted(!v); F.rerender(); }, 'muted'),
      vol('master', 'Master volume', 'Everything at once'), vol('music', 'Music', 'Level and menu themes'), vol('sfx', 'Effects', 'Jumps, coins, enemies, vehicles'), vol('ui', 'Interface', 'Menu blips and clicks'),
    ];
  } else if (tab === 'display') {
    const d = S.display; const pre = qualityPreset(d.quality); const c = readCam();
    const custom = (patch) => set({ display: { quality: 'custom', shadows: pre ? pre.shadows : d.shadows, scale: pre ? pre.scale : d.scale, ...patch } });
    const shake = typeof c.shakeUser === 'number' ? c.shakeUser : typeof c.shake === 'number' ? c.shake : 1;
    body = [
      seg('Quality', 'A quick preset for shadows and sharpness. Lower it if play feels slow.', [['high', 'High'], ['medium', 'Medium'], ['low', 'Low'], ['custom', 'Custom']], d.quality, (v) => set({ display: { quality: v } }), 'quality'),
      seg('Shadows', 'Soft, simple or none', [['high', 'Soft'], ['low', 'Simple'], ['off', 'Off']], pre ? pre.shadows : d.shadows, (v) => custom({ shadows: v }), 'shadows'),
      seg('Sharpness', 'Render scale: lower draws fewer pixels and runs faster', [[0.5, '50%'], [0.7, '70%'], [0.85, '85%'], [1, '100%']], pre ? pre.scale : d.scale, (v) => custom({ scale: v }), 'scale'),
      seg('Look preview', "Shows games in the look their maker chose, or previews them as Handheld (crisp pixels, flat colour) or Console (full resolution, smooth). F7 flips it while playing.", [['game', "Game's choice"], ['handheld', 'Handheld'], ['console', 'Console']], d.look || 'game', (v) => set({ display: { look: v } }), 'look'),
      seg('Pixel look', 'Draws play at a low resolution with crisp, chunky pixels, like a handheld console. Fine keeps it subtle. Off shows full resolution.', [['off', 'Off'], ['fine', 'Fine'], ['medium', 'Medium'], ['chunky', 'Chunky']], d.pixel || 'fine', (v) => set({ display: { pixel: v } }), 'pixel'),
      seg('Field of view', 'How wide the play camera sees', [50, 55, 60, 65, 70, 75].map((v) => [v, v + '\u00b0']), typeof c.fov === 'number' ? c.fov : 60, (v) => { writeCam({ fov: v }); F.rerender(); }, 'fov'),
      seg('HUD size', 'Hearts, counters, timers and prompts while you play', [[0.8, '80%'], [0.9, '90%'], [1, '100%'], [1.15, '115%'], [1.3, '130%']], d.hud, (v) => set({ display: { hud: v } }), 'hud'),
      onOff('Show legacy library','Adds every piece from the original Toybox to the editor as Legacy shelves. Old levels always load and play either way.',!!d.legacyLibrary,v=>set({display:{legacyLibrary:v}}),'legacyLibrary'),
      onOff('Show hitboxes','What can be hit is outlined: Lad in mint, foes and things in orange. Attacks light up yellow while they hit, red when they are aimed at Lad.',!!d.bodyGuide,v=>set({display:{bodyGuide:v}}),'bodyGuide'),
      onOff('Frame meter','Frame times and WebGL draws in play. The slowest frame helps reveal stutters.',!!d.frameMeter,v=>set({display:{frameMeter:v}}),'frameMeter'),
      ...(F.app?.makerPinsAllowed?.() === false ? [] : [onOff('Maker note pins', 'Show editor notes and placement guides in play', !!d.makerPins, (v) => set({ display: { makerPins: v } }), 'makerPins')]),
      onOff('Reduce motion', 'Calmer menus (no bouncing or sliding) and no screen shake', d.reduceMotion, (v) => { set({ display: { reduceMotion: v } }); writeCam({ shake: v ? 0 : shake, shakeUser: shake }); }, 'reduceMotion'),
      seg('Screen shake', 'The camera shakes on big landings, hits and explosions', [[0, 'Off'], [0.5, 'Low'], [1, 'Full']], d.reduceMotion ? 0 : shake, (v) => { writeCam({ shake: d.reduceMotion ? 0 : v, shakeUser: v }); F.rerender(); }, 'shake'),
    ];
  } else if (tab === 'game') {
    const g = S.game;
    body = [
      seg('Move tips', 'The “New move” card when you first use a move. Level = what each level’s maker chose.', [['level', 'Level'], ['on', 'Always'], ['first', 'First time'], ['off', 'Off']], g.moveTips, (v) => set({ game: { moveTips: v } }), 'moveTips'),
      onOff('Speedrun timer', 'A count-up clock in every level', g.speedrun, (v) => set({ game: { speedrun: v } }), 'speedrun'),
      h('p', { class: 'tbf-note', style: { margin: '8px 4px 0' } }, 'Some games offer a Helping Hand (more hearts, a slower clock, skipping a level). Turn it on in that game\u2019s pause menu.'),
    ];
  } else {
    const u = lsUsage(); const frac = Math.min(1, u.used / u.quota);
    const games = [...listBuiltinGames().map((e) => ({ id: e.id, title: e.title })), ...(() => { try { return listGames(); } catch (e) { return []; } })()];
    const withSaves = games.map((g) => ({ ...g, keys: lsKeys('toybox.save.' + g.id + '.') })).filter((g) => g.keys.length);
    body = [
      h('div', { class: 'tbf-opt', 'data-opt': 'storage' }, h('div', { class: 'lbl' }, h('b', {}, 'Browser storage'), h('small', {}, `${kb(u.used)} of about ${kb(u.quota)} used by Toybox and this page`)),
        h('span', { class: 'tbf-meter' }, h('i', { style: { width: Math.round(frac * 100) + '%', background: frac > 0.85 ? '#ef5a5a' : frac > 0.6 ? '#ffb020' : '#52c76a' } }))),
      action('Export everything', 'One file with your levels, games, saves, stickers and settings (keep it safe, or move to another computer)', 'Download file', () => exportAll(F), 'primary', 'export'),
      action('Import a backup', 'Load a file made with Export everything. Items with the same name are replaced.', 'Choose file', () => importAll(F), '', 'import'),
      ...withSaves.map((g) => h('div', { class: 'tbf-opt', 'data-opt': 'erase:' + g.id }, h('div', { class: 'lbl' }, h('b', {}, 'Save files: ' + g.title), h('small', {}, plural(g.keys.length, 'save file'))), armed('Erase', 'Press again to erase', () => { g.keys.forEach(lsDel); F.toast(`Erased the save files of ${g.title}`, 'good'); F.rerender(); }))),
      h('div', { class: 'tbf-opt', 'data-opt': 'tips' }, h('div', { class: 'lbl' }, h('b', {}, 'Reset tips'), h('small', {}, 'Show the editor’s first-visit help and every “New move” card again')), armed('Reset', 'Press again to reset', () => { ['toybox.coach.v1', 'toybox.coachseen.v1'].forEach(lsDel); F.toast('Tips will show again', 'good'); })),
      action('First-run questions', 'Ask “How do you want to play?” and “What first?” again', 'Show them', () => { writeFront({ firstRun: null }); F.firstRunPending = true; F.go('firstrun'); }, '', 'firstrun'),
    ];
  }
  const tabBtns = TABS.map(([id, label, icon]) => h('button', { class: 'tbf-tab' + (id === tab ? ' on' : ''), 'data-tab': id, role: 'tab', 'aria-selected': id === tab ? 'true' : 'false', onclick: () => { p.tab = id; F.rerender(); requestAnimationFrame(() => F.nav?.focus(F.stage.querySelector(`[data-tab="${id}"]`), false)); } }, ic(icon, 17), label));
  const tabs = h('div', { class: 'tbf-tabs', role: 'tablist' }, tabBtns);
  const el = h('div', { class: 'tbf-card mid', 'data-settings': tab, style: { height: 'min(640px, calc(100vh - 90px))' } },
    h('div', { class: 'tbf-head' }, h('button', { class: 'tb-act tbf-back', onclick: () => F.back() }, ic('chevLeft', 18), F.overlay ? 'Done' : 'Back'), h('h2', {}, ic('settings', 26), 'Settings')),
    tabs, h('div', { class: 'tbf-scroll', role: 'tabpanel' }, body));
  return {
    el, backdrop: 'title',
    start: () => el.querySelector('.tbf-tab.on'),
    hints: [[['up', 'down', 'left', 'right'], 'move'], ['confirm', 'choose'], [['tabPrev', 'tabNext'], 'tabs'], ['back', F.overlay ? 'done' : 'back']],
    onTab(d) { const i = TABS.findIndex((t) => t[0] === p.tab); p.tab = TABS[(i + d + TABS.length) % TABS.length][0]; F.rerender(); requestAnimationFrame(() => F.nav?.focus(F.stage.querySelector('.tbf-tab.on'), false)); },
  };
}

// ------------------------------------------------------------------ Data: export / import every toybox.* key
function exportAll(F) {
  const keys = {}; for (const k of lsKeys('toybox.')) { const v = lsGet(k); if (v != null) keys[k] = v; }
  const blob = new Blob([JSON.stringify({ format: 'toybox-backup', v: 1, at: Date.now(), keys })], { type: 'application/json' });
  try {
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'toybox-backup.json'; document.body.append(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
    F.toast(`Saved ${plural(Object.keys(keys).length, 'item')} to toybox-backup.json`, 'good');
  } catch (e) { F.toast('The file could not be saved here', 'bad'); }
}
function importAll(F) {
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.json,application/json';
  inp.onchange = () => {
    const f = inp.files?.[0]; if (!f) return;
    f.text().then((t) => {
      let o = null; try { o = JSON.parse(t); } catch (e) {}
      if (!o || o.format !== 'toybox-backup' || !o.keys || typeof o.keys !== 'object') { F.toast('That is not a Toybox backup file', 'bad'); return; }
      let n = 0, failed = 0; for (const [k, v] of Object.entries(o.keys)) { if (!k.startsWith('toybox.') || typeof v !== 'string') continue; if (lsSet(k, v)) n++; else failed++; }
      F.toast(failed ? `Restored ${n}; ${failed} did not fit in browser storage` : `Restored ${plural(n, 'item')}. Reload the page to see everything.`, failed ? 'bad' : 'good', 5000);
    });
  };
  inp.click();
}
