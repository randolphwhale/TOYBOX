// fx_pingpong: the minigame's own input reader (the play input is blocked by the minigame's uiStack modal, so the hero stands
// still and the camera ignores the mouse). Keys come through the player's Bindings (foot context: left / right / up / down,
// attack, action, jump, crouch), so rebinding and the two-hands scheme work; the mouse is read raw (pointer-lock deltas).
//   const r = createPingPongInput(); each frame: const f = r.frame()  ->
//     { scheme:'mouse'|'keys', dx, dy (px since last frame), moveX (-1..1, + = right), up, down, smash, drop,
//       hit (edge: attack / action pressed), lmb, rmb, confirm, left, right (edges, for menus) }
//   r.dispose()
// Scheme: the last device used wins (mouse motion -> 'mouse'; the left / right keys -> 'keys').
import { createKeyState } from '../../input/MenuNav.js';
import { getBindings } from '../../input/Bindings.js';

export function createPingPongInput({ target = typeof window !== 'undefined' ? window : null } = {}) {
  const ks = createKeyState(target, { capture: false });
  let dx = 0, dy = 0, scheme = 'keys', motion = 0;
  const btn = new Set(), taps = new Set();
  const mm = (e) => { const x = e.movementX || 0, y = e.movementY || 0; dx += x; dy += y; motion += Math.abs(x) + Math.abs(y); };
  const md = (e) => { const c = 'Mouse' + e.button; if (!btn.has(c)) taps.add(c); btn.add(c); };
  const mu = (e) => { btn.delete('Mouse' + e.button); };
  const cm = (e) => { e.preventDefault?.(); };
  if (target?.addEventListener) { target.addEventListener('mousemove', mm); target.addEventListener('mousedown', md); target.addEventListener('mouseup', mu); target.addEventListener('contextmenu', cm); }
  const prevDown = new Set();
  const codes = (a) => { try { return getBindings().codesFor(a, 'foot') || []; } catch (e) { return []; } };
  const isDown = (a) => codes(a).some((c) => ks.isDown(c) || btn.has(c) || taps.has(c));
  const edge = (a) => { const now = isDown(a), was = prevDown.has(a); if (now) prevDown.add(a); else prevDown.delete(a); return now && !was; };
  const r = {
    ks,
    get scheme() { return scheme; }, set scheme(s) { scheme = s; },
    frame() {
      const left = isDown('left'), right = isDown('right');
      if (motion > 6) scheme = 'mouse';
      if (left || right) scheme = 'keys';
      motion = Math.max(0, motion - 2);
      const f = {
        scheme, dx, dy, moveX: (right ? 1 : 0) - (left ? 1 : 0), up: isDown('up'), down: isDown('down'),
        smash: isDown('jump'), drop: isDown('crouch'), lmb: btn.has('Mouse0') || taps.has('Mouse0'), rmb: btn.has('Mouse2') || taps.has('Mouse2'),
        hit: false, confirm: false, leftE: false, rightE: false,
      };
      const a = edge('attack'), b = edge('action'); f.hit = a || b; f.confirm = b || a || ks.taps.has('Enter') || ks.taps.has('Space');
      f.leftE = edge('left'); f.rightE = edge('right');
      dx = 0; dy = 0; taps.clear(); ks.endFrame();
      return f;
    },
    // feed for tests / bots
    simulateKey(code, down) { ks.feed(code, down); }, simulateMouse(b, down) { if (down) { taps.add('Mouse' + b); btn.add('Mouse' + b); } else btn.delete('Mouse' + b); }, simulateMove(x, y) { mm({ movementX: x, movementY: y }); },
    dispose() { ks.dispose(); if (target?.removeEventListener) { target.removeEventListener('mousemove', mm); target.removeEventListener('mousedown', md); target.removeEventListener('mouseup', mu); target.removeEventListener('contextmenu', cm); } },
  };
  return r;
}
