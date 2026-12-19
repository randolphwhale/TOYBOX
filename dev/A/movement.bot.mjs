// W7-QA movement anomaly bot: roams every franchise showcase level headless (real World, parts, player) with scripted
// input (run, steer, hop), and counts feel glitches. Run: node dev/A/movement.bot.mjs [filter] [--v]
//   flicker : grounded -> air -> grounded within 3 substep-frames while not jumping (edge / seam / slope hopping)
//   launch  : vy > 5 m/s appearing without a jump / bounce / launch / spring state (ramp crest or ground pop)
//   snag    : grounded, flat-ish ground, wish forward, speed drops > 45% in one frame with no wall / state change
//   pop     : position jumps > 1.2 m in one frame without teleport / respawn (eject / step glitch)
//   stuck   : 40+ frames pushing with speed < 0.4 and not against a wall (embedded in geometry)
// Output: per level counts plus example positions (with --v) so they can be reproduced in movement.test.mjs.
import * as THREE from 'three';
const { registry } = await import('../../src/registry.js');
const { kit } = await import('../../src/gfx/meshkit.js');
const { World } = await import('../../src/play/World.js');
const { getShowcases, getSpecialShowcases } = await import('../../src/franchises/index.js');
const CHAOS = process.argv.includes('--chaos');
const args = process.argv.slice(2), VERBOSE = args.includes('--v'), filt = args.find((a) => !a.startsWith('--'));
const DT = 1 / 60; const _cv = new THREE.Vector3(), _co = { out: [] };
const btn = () => ({ pressed: false, held: false, released: false });
let seed = 1; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const JUMPY = new Set(['jump', 'jump2', 'jump3', 'airjump', 'longjump', 'backflip', 'sideflip', 'walljump', 'rollout', 'launched', 'bounce', 'poundjump', 'hurt', 'bonk', 'held', 'mounted', 'dive', 'swim', 'ledge', 'climb', 'glide']);
const tot = { flicker: 0, launch: 0, snag: 0, pop: 0, stuck: 0, nan: 0, airlock: 0, through: 0, camIn: 0 };
for (const sc of [...getShowcases(), ...(process.argv.includes('--all') ? getSpecialShowcases() : [])]) {
  const name = (sc.franchise || '') + ':' + (sc.level?.name || '');
  if (filt && !name.toLowerCase().includes(filt.toLowerCase())) continue;
  const oe = console.error, ow = console.warn, ol = console.log; console.error = () => {}; console.warn = () => {}; console.log = () => {};
  let w; try { w = new World(structuredClone(sc.level), { scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), dom: null, registry, kit, sfx: { play() {}, setListener() {} }, particles: { burst() {} } }); } catch (e) { console.error = oe; console.warn = ow; console.log = ol; console.log('THROW', name, e.message); continue; }
  const inp = { move: { x: 0, z: 0 }, moveTap: { x: 0, z: 0 }, jump: btn(), crouch: btn(), action: btn(), respawn: btn(), attack: btn(), aim: btn(), cast: btn(), swap: btn(), drop: btn(), whistle: btn(), spellSel: -1, spellCycle: 0, look: { dx: 0, dy: 0 }, zoom: 0, poll() {}, dispose() {}, clearEdges() { this.jump.pressed = false; this.jump.released = false; this.crouch.pressed = false; this.action.pressed = false; } };
  w.input = inp; w.ctx.input = inp;
  const p = w.player; if (!p) { console.error = oe; console.warn = ow; console.log = ol; continue; }
  p.iframes = 1e9; // keep enemies from knocking the bot around (hurt states are excluded anyway)
  const c = { flicker: 0, launch: 0, snag: 0, pop: 0, stuck: 0, nan: 0, airlock: 0, through: 0, camIn: 0 }, ex = [], grounds = new Set(); let path = 0;
  const hist = []; let camYaw = p.yaw, prev = p.pos.clone(), prevSp = 0, stuckN = 0, prevState = p.state, airRun = 0, lastG = true, jumpT = 99;
  seed = 7;
  for (let f = 0; f < 60 * 40; f++) {
    if (f % 90 === 0) camYaw += (rnd() - 0.5) * 2.4;
    inp.move.z = f % 300 < 270 ? 1 : 0; inp.move.x = Math.sin(f / 50) * 0.35;
    if (CHAOS) { // random stick flicks, crouch / long jumps, dives, pounds
      if (f % 37 === 0) { const a = rnd() * Math.PI * 2; inp.move.x = Math.sin(a); inp.move.z = Math.cos(a); inp._mx = inp.move.x; inp._mz = inp.move.z; } else if (inp._mx != null) { inp.move.x = inp._mx; inp.move.z = inp._mz; }
      inp.crouch.held = rnd() < 0.02 ? !inp.crouch.held : inp.crouch.held; inp.crouch.pressed = rnd() < 0.01;
      inp.action.pressed = rnd() < 0.008; if (inp.action.pressed) inp.action.held = true; else inp.action.held = false;
    }
    if (rnd() < (CHAOS ? 0.03 : 0.012) && (p.grounded || CHAOS)) { inp.jump.pressed = inp.jump.held = true; jumpT = 0; }
    if (jumpT === 12) { inp.jump.held = false; inp.jump.released = true; }
    jumpT++;
    if (f % 600 === 599) { p.iframes = 1e9; }
    w.camera.yaw = camYaw;
    const pState = p.state;
    w.update(DT);
    if (!Number.isFinite(p.pos.x + p.pos.y + p.pos.z + p.vel.x + p.vel.y + p.vel.z)) { c.nan++; p.respawn(); prev.copy(p.pos); continue; }
    if (p.dead || p.state === 'dead') { prev.copy(p.pos); continue; }
    { const cp = w.camera.camera.position; const ins = w.col.overlapCylinder(_cv.set(cp.x, cp.y - 0.09, cp.z), 0.09, 0.18, 1, _co).filter((k) => !k.flags?.oneWay && (k.maxX - k.minX > 2.3 || k.maxZ - k.minZ > 2.3 || k.maxY - k.minY > 2.3)); if (ins.length) { c.camIn++; if (args.includes('--dbg')) { const k = w.camera; ol(`  camIn f${f} cam ${cp.toArray().map((v) => v.toFixed(2))} focus ${k.focus.toArray().map((v) => v.toFixed(2))} clip ${k.clipDist.toFixed(2)} pitch ${(k.pitch + (k.bossPitch || 0)).toFixed(2)} sq ${(k.squeeze || 0).toFixed(2)} lift ${(k.liftY || 0).toFixed(2)} yaw ${k.yaw.toFixed(2)} col ${ins[0].owner?.part?.type} [${ins[0].minX.toFixed(1)},${ins[0].minY.toFixed(1)},${ins[0].minZ.toFixed(1)}]-[${ins[0].maxX.toFixed(1)},${ins[0].maxY.toFixed(1)},${ins[0].maxZ.toFixed(1)}] shape ${ins[0].shape} top ${ins[0].worldTop(cp.x, cp.z).toFixed(2)} bot ${ins[0].worldBottom(cp.x, cp.z).toFixed(2)}`); } if (ex.length < 8 && c.camIn % 30 === 1) ex.push(`camIn@f${f} cam ${cp.toArray().map((v) => v.toFixed(1)).join(',')} p ${p.pos.toArray().map((v) => v.toFixed(1)).join(',')} in ${ins[0].owner?.part?.type}`); } }
    const sp = p.hSpeed, st = p.state, tele = p._apiMoved || p.held;
    const tag = (k, info) => { c[k]++; if (ex.length < 8) ex.push(`${k}@f${f} ${p.pos.toArray().map((v) => v.toFixed(1)).join(',')} ${pState}->${st} ${info || ''}`); };
    // flicker: air spells of 1-3 frames on ground running
    if (!p.grounded) airRun++; else { if (f > 30 && !lastG && airRun > 0 && airRun <= 3 && !JUMPY.has(prevState) && jumpT > 20) tag('flicker', 'air ' + airRun + 'f'); airRun = 0; }
    if (p.vel.y > 5 && !JUMPY.has(st) && jumpT > 3 && !p.mounted) tag('launch', 'vy ' + p.vel.y.toFixed(1) + ' ground ' + (p.groundCollider?.owner?.part?.type || ''));
    if (p.grounded && lastG && pState === st && (st === 'run') && prevSp > 5 && sp < prevSp * 0.55 && p.wallT > 0.05 && p.groundNormal.y > 0.9) tag('snag', `speed ${prevSp.toFixed(1)}->${sp.toFixed(1)} on ${p.groundCollider?.owner?.part?.type}`);
    if (!tele && p.pos.distanceTo(prev) > 1.2 && !p.mounted && pState !== 'dead') tag('pop', 'd ' + p.pos.distanceTo(prev).toFixed(2));
    if (inp.move.z > 0 && p.grounded && sp < 0.4 && p.wallT > 0.1 && !p.mounted) { if (++stuckN === 40) tag('stuck', 'on ' + p.groundCollider?.owner?.part?.type); } else stuckN = 0;
    if (p.groundCollider?.owner?.part?.type) grounds.add(p.groundCollider.owner.part.type); path += Math.min(1.2, p.pos.distanceTo(prev));
    if (p.state === pState && !p.grounded && !p.mounted && !p.held && p.state !== 'swim' && p.state !== 'ledge' && p.state !== 'glide' && p.stateTime > 6 && Math.abs(p.vel.y) < 0.5) { if (!p._airlockTagged) { p._airlockTagged = 1; c.airlock++; if (ex.length < 8) ex.push(`airlock@f${f} ${p.pos.toArray().map((v) => v.toFixed(1)).join(',')} ${p.state}`); } } else p._airlockTagged = 0;
    // fell through: was grounded on a solid last frame, now below that ground's top while the collider still covers us
    if (lastG && !p.grounded && p._lastGc && p._lastGc.enabled && p._lastGc.contains?.(p.pos.x, p.pos.z) && !p._lastGc.flags?.oneWay && p.pos.y < p._lastGc.worldTop(p.pos.x, p.pos.z) - 0.3 && p.pos.y > p._lastGc.worldBottom(p.pos.x, p.pos.z)) tag('through', 'col ' + (p._lastGc.owner?.part?.type || ''));
    p._lastGc = p.grounded ? p.groundCollider : null;
    lastG = p.grounded; prevSp = sp; prevState = st; prev.copy(p.pos);
    if (p.pos.y < -25) { p.respawn(); prev.copy(p.pos); }
  }
  console.error = oe; console.warn = ow; console.log = ol;
  for (const k in c) tot[k] += c[k];
  const any = Object.values(c).some((v) => v);
  console.log((any ? '!! ' : 'ok ') + name.padEnd(44), Object.entries(c).filter(([, v]) => v).map(([k, v]) => k + ' ' + v).join(', '), `| path ${path | 0} m, ${grounds.size} ground types`);
  if (VERBOSE) ex.forEach((e) => console.log('     ', e));
  try { w.dispose(); } catch (e) {}
}
console.log('TOTAL', JSON.stringify(tot));
