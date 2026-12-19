// W5a-FRONT: first run (V3_WAVE5 2.1), shown after the first "Press Enter" of a fresh profile; Settings > Data shows it again.
//   1 "How do you want to play?"  two big cards, Keys + Mouse / Two Hands. Picking one sets the control scheme (input/Bindings.js)
//     and starts a 10 s live test: move, jump and look light up as the keys / mouse are used (the keys go to the test, not the menu,
//     until it ends: Enter continues, Esc goes back). "Use both" keeps the automatic scheme.
//   2 "What first?"  Learn to play (Hero Camp, tb-school) · Play (the flagship, tb-unboxing) · Build (Maker School: First Level, or
//     straight to the editor).
// Every step has Skip. The answers are remembered in toybox.front.v1 { firstRun: { done, scheme, choice, at } }.
import { h, ic } from './dom.js';
import { writeFront } from './store.js';
import { getBindings } from '../input/Bindings.js';
import { glyphHTML } from '../input/glyphs.js';

const MOVE = ['up', 'down', 'left', 'right'], LOOK = ['lookLeft', 'lookRight', 'lookUp', 'lookDown'];
const finish = (F, choice, extra = {}) => { writeFront({ firstRun: { done: true, choice, at: Date.now(), ...extra } }); F.firstRunPending = false; };

export function firstRunScreen(F, p) {
  const B = (() => { try { return getBindings(); } catch (e) { return null; } })();
  const step = p.step || 1;
  const skip = h('button', { class: 'tbf-btn', 'data-act': 'skip', onclick: () => { finish(F, 'skip', { scheme: B?.scheme }); F.stack = [{ id: 'menu', params: {} }]; F.render(); } }, 'Skip');
  const headEl = (title, sub) => h('div', {}, h('div', { class: 'tbf-head' }, h('h2', {}, ic(step === 1 ? 'keyboard' : 'sparkles', 26), title), h('span', { class: 'sp' }), h('small', {}, `Step ${step} of 2`), skip), h('p', { class: 'tbf-sub' }, sub));
  if (step === 2) {
    const card = (cls, color, icon, title, sub, fn, key) => h('button', { class: 'tbf-row ' + cls, style: { '--b': color }, 'data-first': key, onclick: fn }, h('span', { class: 'ico' }, ic(icon, 26)), h('span', { class: 'tx' }, h('b', {}, title), h('small', {}, sub)));
    const learn = card('primary', '#52c76a', 'boots', 'Learn to play', 'Hero Camp: every move, a few minutes a lesson', () => { finish(F, 'learn'); F.stack = [{ id: 'menu', params: {} }]; F.playGame('tb-school', { back: 'menu' }); }, 'learn');
    const rows = h('div', { class: 'tbf-rows' }, learn,
      card('', '#ff8a1f', 'play', 'Play', 'Pip and the Great Unboxing: the big adventure', () => { finish(F, 'play'); F.stack = [{ id: 'menu', params: {} }]; F.playGame('tb-unboxing', { back: 'menu' }); }, 'play'),
      card('', '#4d8dff', 'pencil', 'Build: with a lesson', 'Maker School: make your first level, step by step', () => { finish(F, 'build'); F.openSchool({ lesson: 'first-level' }); }, 'lesson'),
      card('', '#9b6bff', 'place', 'Build: straight in', 'Open the editor with a starter level', () => { finish(F, 'build'); F.toEditor(); }, 'editor'));
    const el = h('div', { class: 'tbf-card narrow', 'data-firstrun': 2 }, headEl('What first?', 'Pick one; everything else is on the main menu.'), rows);
    return { el, start: () => learn, backdrop: 'title', onBack: () => { F.stack[F.stack.length - 1].params = { step: 1 }; F.render(); return true; } };
  }
  // step 1: scheme cards + live test
  const test = p.test || null; // 'km' | 'th' while testing
  const got = (p.got ||= { move: false, jump: false, look: false });
  const keyRow = (acts, ctx) => acts.map((a) => { try { return glyphHTML(a, { size: 'inline', context: ctx || 'foot', noUnboundNote: true }); } catch (e) { return ''; } }).join('');
  const schemeCard = (id, title, sub, icon) => {
    const on = test === id;
    const b = h('button', { class: 'tbf-row' + (on ? ' on' : ''), style: { '--b': id === 'km' ? '#4d8dff' : '#9b6bff' }, 'data-scheme': id, onclick: () => {
      if (on) { next(); return; }
      try { B?.setScheme(id); } catch (e) {}
      p.test = id; p.got = { move: false, jump: false, look: false }; p.t0 = performance.now(); F.rerender();
    } }, h('span', { class: 'ico' }, ic(icon, 28)), h('span', { class: 'tx' }, h('b', {}, title), h('small', {}, sub)));
    if (on) {
      b.append(h('span', { class: 'tbf-test' },
        h('span', { class: got.move ? 'ok' : '', html: 'Move ' + keyRow(MOVE) }), h('span', { class: got.jump ? 'ok' : '', html: 'Jump ' + keyRow(['jump']) }),
        h('span', { class: got.look ? 'ok' : '', html: 'Look ' + (id === 'km' ? '<kbd class="tb-key tb-key-sm">Mouse</kbd>' : keyRow(LOOK)) })),
        h('span', { class: 'tbf-note' }, got.move && got.jump && got.look ? 'All set! Press Enter or click to go on.' : 'Try it now: the keys go to this test for 10 seconds.'),
        h('span', { class: 'tbf-timer' }, h('i', { class: 'tt', style: { width: '100%' } })));
    }
    return b;
  };
  const km = schemeCard('km', 'Keys + Mouse', 'Left hand on WASD, mouse to look around, click to attack.', 'mouse');
  const th = schemeCard('th', 'Two Hands on Keys', 'No mouse: the left hand moves, the right hand turns the camera.', 'keyboard');
  const both = h('button', { class: 'tbf-btn', 'data-scheme': 'auto', onclick: () => { try { B?.setScheme('auto'); } catch (e) {} finishStep1('auto'); } }, 'Use both: whatever I touch');
  const el = h('div', { class: 'tbf-card mid', 'data-firstrun': 1 }, headEl('How do you want to play?', 'You can switch any time in Settings > Controls. Both work everywhere in Toybox.'), h('div', { class: 'tbf-scheme' }, km, th), h('div', { style: { display: 'flex', justifyContent: 'center', marginTop: '12px' } }, both));
  function finishStep1(scheme) { writeFront({ firstRun: { done: false, scheme } }); F.stack[F.stack.length - 1].params = { step: 2 }; F.capture = null; F.render(); }
  function next() { finishStep1(test || B?.scheme || 'auto'); }
  // while a test runs, keys feed the test (Enter continues; Esc is routed by the modal stack to back())
  let raf = 0, mm = null;
  if (test) {
    const codes = (acts) => { const s = new Set(); for (const a of acts) for (const c of B?.codesFor?.(a, 'foot') || []) s.add(c); return s; };
    const mv = codes(MOVE), jp = codes(['jump']), lk = codes(LOOK);
    const mark = (k) => { if (got[k]) return; got[k] = true; F.sound('confirm'); F.rerender(); };
    F.capture = (e) => {
      if (e.type !== 'keydown') return /^(Enter|NumpadEnter)$/.test(e.code) || mv.has(e.code) || jp.has(e.code) || lk.has(e.code);
      if (e.code === 'Enter' || e.code === 'NumpadEnter') { if (!e.repeat) next(); return true; }
      if (mv.has(e.code)) { mark('move'); return true; }
      if (jp.has(e.code)) { mark('jump'); return true; }
      if (lk.has(e.code) && test === 'th') { mark('look'); return true; }
      return false;
    };
    if (test === 'km') { let acc = 0; mm = (e) => { acc += Math.abs(e.movementX || 0) + Math.abs(e.movementY || 0); if (acc > 120) mark('look'); }; addEventListener('mousemove', mm); }
    const tick = () => {
      const left = Math.max(0, 1 - (performance.now() - (p.t0 || 0)) / 10000); const bar = el.querySelector('.tt'); if (bar) bar.style.width = left * 100 + '%';
      if (left <= 0 || (got.move && got.jump && got.look)) { F.capture = null; if (mm) removeEventListener('mousemove', mm); mm = null; if (left <= 0) return; }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  }
  return {
    el, backdrop: 'title',
    start: () => (test === 'th' ? th : test === 'km' ? km : km),
    hints: test ? [['confirm', 'go on'], ['back', 'stop the test']] : undefined,
    onBack: () => { if (p.test) { p.test = null; F.capture = null; F.rerender(); return true; } return false; },
    dispose() { cancelAnimationFrame(raf); if (mm) removeEventListener('mousemove', mm); },
  };
}
