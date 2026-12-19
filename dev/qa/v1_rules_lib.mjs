// V1-06 Rules stream: shared helpers for the headless rule tests (dev/qa/v1_rules*.mjs). Builds the real World with the real registry.
import * as THREE from 'three';
import { engine, silence, log } from './lib.mjs';

export { THREE, log };
export const E = await engine();

// level(parts, rules, {vars, settings, ext}) -> level object with a ground slab and a start marker at the origin
export function level(parts = [], rules = [], o = {}) {
  const base = [{ id: 'ground', type: 'block', pos: [0, -1, 0], scale: [80, 1, 80] }, { id: 'start', type: 'start', pos: [0, 0, 0] }];
  return { version: 1, name: o.name || 'rules test', settings: { killY: -30, noBatch: true, ...(o.settings || {}) }, parts: [...base, ...parts.map((p, i) => ({ id: p.id || 'p' + i, rot: 0, yaw: 0, scale: [1, 1, 1], props: {}, ...p }))], ext: { v: 3, rules, vars: o.vars || {}, ...(o.ext || {}) } };
}
export function world(lvl, deps = {}) {
  const s = silence();
  let w;
  try {
    w = new E.World(lvl, { scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 500), registry: E.registry, kit: E.kit, sfx: { play() {}, setListener() {}, music() {}, setMusicStyle() {} }, particles: { burst() {} }, fixedStep: true, ...deps });
  } finally { s.restore(); }
  w._errs = s.errs;
  return w;
}
export function step(w, sec = 0.1, dt = 1 / 60) { const s = silence(); try { const n = Math.max(1, Math.round(sec / dt)); for (let i = 0; i < n; i++) w.update(dt); } finally { s.restore(); } w._errs.push(...s.errs); }
export const R = (w) => w.ctx.rules;
export const members = (w, g) => R(w).groups.get(g);
export const first = (w, g) => members(w, g)[0];
// Put the hero on / next to things
export function tp(w, pos, settle = 0.15) { const p = Array.isArray(pos) ? new THREE.Vector3(...pos) : pos.clone(); w.player.teleport(p); step(w, settle); }
export function collect(w, e) { if (e.collect) { const s = silence(); try { e.collect(w.ctx); } finally { s.restore(); } } else tp(w, e.pos); step(w, 0.05); }
export function collectAll(w, g) { for (const e of [...members(w, g)]) if (e.alive !== false) collect(w, e); step(w, 0.5); }
export function kill(w, e) { const s = silence(); try { w.ctx.events.emit('enemyDied', { entity: e, type: e.part?.type, pos: e.pos.clone(), style: 'squash' }); w.ctx.despawn(e); } finally { s.restore(); } step(w, 0.05); }
export function standOn(w, e, sec = 0.4) { const top = e.colliders?.[0] ? e.colliders[0].y0 + e.colliders[0].h : e.pos.y + 1; tp(w, [e.pos.x, top + 0.05, e.pos.z], sec); }
export function hit(w, e, kind = 'pound') { const s = silence(); try { e.onHit?.({ kind, from: w.player, pos: e.pos.clone() }, w.ctx); } finally { s.restore(); } step(w, 0.05); }
export const visible = (e) => !!e && e.alive !== false && !e.inactive;
export const logText = (w) => R(w).debugLog.map((r) => r.text).join('\n');

// tiny assertion runner
export function runner(title) {
  let pass = 0, fail = 0; const fails = [];
  log(`\n== ${title}`);
  return {
    ok(cond, name, extra = '') { if (cond) { pass++; log(`  PASS ${name}${extra ? '  (' + extra + ')' : ''}`); } else { fail++; fails.push(name); log(`  FAIL ${name}${extra ? '  (' + extra + ')' : ''}`); } return !!cond; },
    done() { log(`\n${pass} passed, ${fail} failed`); if (fail) { log('failed: ' + fails.join('; ')); process.exitCode = 1; } return { pass, fail }; },
    get counts() { return { pass, fail }; },
  };
}
