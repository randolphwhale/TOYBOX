// W3-fun (W3-09 Shape-Shift). Five transformation powerups registered through play/powerups.js registerPowerup:
//   shape_ball (fast roll, bouncy landings, action = dash), shape_bird (3 extra flaps + glide, action = swoop),
//   shape_boulder (heavy: crushes enemies and crumble blocks, sinks in water, action = slam), shape_balloon (hold jump to
//   float up, pops on any hit, action = puff), shape_ghost (passes ghost walls / spirit screens, floaty, action = phase dash).
// Each lasts 20 s (blinks for the last 3) or until hit (a hit pops the form instead of costing a heart).
// Model swap through PlayerModel.setFormMesh(obj|null) (W4 hook). Per-substep logic runs in the powerup step(player, dt, ctx)
// hook; the form ends with player.removePowerup(id).
import * as THREE from 'three';
import { registerPowerup } from '../play/powerups.js';
import { liveSet } from '../parts/mech_util.js';

const DURATION = 20;
const S = { p: null, id: null, t: 0, mesh: null, prevG: true, airVy: 0, cd: 0, ghost: new Set(), hitT: new WeakMap(), roll: 0, flap: 0 };
const _v = new THREE.Vector3();
export const SHAPE_IDS = ['shape_ball', 'shape_bird', 'shape_boulder', 'shape_balloon', 'shape_ghost'];

// ------------------------------------------------------------------ meshes (origin at the feet, facing +Z)
function eyesOn(kit, parent, y, z, s = 1, angry = false) {
  for (const sx of [-1, 1]) {
    const w = kit.sphere(0.11 * s, 0xffffff); w.scale.set(1, 1.2, 0.6); w.position.set(sx * 0.16 * s, y, z); parent.add(w);
    const pu = kit.sphere(0.06 * s, 0x15152a); pu.position.set(sx * 0.16 * s, y + 0.03 * s, z + 0.05 * s); parent.add(pu);
    if (angry) { const b = kit.box(0.2 * s, 0.05 * s, 0.05 * s, 0x2a2a2a); b.position.set(sx * 0.16 * s, y + 0.2 * s, z + 0.03); b.rotation.z = -sx * 0.4; parent.add(b); }
  }
}
function buildForm(kit, id) {
  const root = kit.group(); root.name = 'shapeForm';
  const spin = kit.group(); spin.name = 'roll';
  if (id === 'shape_ball') {
    spin.position.y = 0.55; root.add(spin);
    const b = kit.sphere(0.55, 0x1fbfae); b.position.y = -0.55; spin.add(b);
    const band = kit.mesh(new THREE.TorusGeometry(0.56, 0.06, 8, 28), 0xffd23f); band.rotation.x = Math.PI / 2; spin.add(band);
    const band2 = kit.mesh(new THREE.TorusGeometry(0.56, 0.06, 8, 28), 0xff8a3d); band2.rotation.y = Math.PI / 2; spin.add(band2);
    const face = kit.group(); face.position.set(0, 0.62, 0.45); eyesOn(kit, face, 0, 0, 1); root.add(face);
  } else if (id === 'shape_bird') {
    root.add(spin);
    const b = kit.blob(0.5, 0xff8a3d, undefined, 1, 0.95, 1.1); b.position.y = 0.2; spin.add(b);
    const belly = kit.blob(0.36, 0xffe0b0, undefined, 1, 0.9, 0.8); belly.position.set(0, 0.25, 0.22); spin.add(belly);
    const beak = kit.cone(0.1, 0.28, 0xffd23f, 8); beak.rotation.x = Math.PI / 2; beak.position.set(0, 0.75, 0.48); spin.add(beak);
    eyesOn(kit, spin, 0.88, 0.4, 0.9);
    const crest = kit.cone(0.08, 0.3, 0xe8434b, 6); crest.position.set(0, 1.1, 0.1); crest.rotation.x = -0.4; spin.add(crest);
    for (const sx of [-1, 1]) { const w = kit.group(); w.name = sx < 0 ? 'wingL' : 'wingR'; w.position.set(sx * 0.45, 0.7, 0); const f = kit.blob(0.3, 0xe8602a, undefined, 1.4, 0.3, 0.9); f.position.set(sx * 0.32, -0.08, 0); w.add(f); spin.add(w); }
    const tail = kit.blob(0.22, 0xe8602a, undefined, 1.2, 0.3, 1.2); tail.position.set(0, 0.45, -0.5); tail.rotation.x = 0.5; spin.add(tail);
    for (const sx of [-1, 1]) { const l = kit.cyl(0.04, 0.04, 0.25, 0xffb020, 6); l.position.set(sx * 0.16, 0, 0); spin.add(l); }
  } else if (id === 'shape_boulder') {
    spin.position.y = 0.72; root.add(spin);
    const m = kit.texMat('stone', 0x9a96a8);
    const core = kit.mesh(new THREE.IcosahedronGeometry(0.72, 1), m); spin.add(core);
    for (let i = 0; i < 6; i++) { const a = i * 1.7, r = kit.mesh(new THREE.IcosahedronGeometry(0.28, 0), m); r.position.set(Math.sin(a) * 0.55, Math.cos(a * 1.3) * 0.5, Math.cos(a) * 0.55); spin.add(r); }
    const face = kit.group(); face.position.set(0, 0.85, 0.62); eyesOn(kit, face, 0, 0, 1.1, true); root.add(face);
  } else if (id === 'shape_balloon') {
    spin.position.y = 0; root.add(spin);
    const b = kit.blob(0.62, 0xff5a8a, undefined, 1, 1.12, 1); b.position.y = 0.55; spin.add(b);
    const shine = kit.sphere(0.12, kit.mat(0xffffff, { transparent: true, opacity: 0.7 })); shine.position.set(-0.25, 1.35, 0.4); spin.add(shine);
    const knot = kit.cone(0.1, 0.16, 0xff5a8a, 8); knot.rotation.x = Math.PI; knot.position.y = 0.58; spin.add(knot);
    const str = kit.cyl(0.015, 0.015, 0.5, 0xffffff, 4); str.position.y = 0.02; spin.add(str);
    eyesOn(kit, spin, 1.05, 0.56, 1);
    const mouth = kit.box(0.16, 0.04, 0.04, 0x8a2040); mouth.position.set(0, 0.86, 0.6); spin.add(mouth);
  } else {
    root.add(spin);
    const gm = kit.mat(0xeef4ff, { transparent: true, opacity: 0.62, emissive: 0x6a7aff, emissiveIntensity: 0.25 });
    const b = kit.blob(0.5, gm, undefined, 1, 1.3, 1); b.position.y = 0.45; spin.add(b);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2, t = kit.cone(0.16, 0.3, gm, 6); t.rotation.x = Math.PI; t.position.set(Math.sin(a) * 0.36, 0.42, Math.cos(a) * 0.36); spin.add(t); }
    const face = kit.group(); face.position.set(0, 1.1, 0.42);
    for (const sx of [-1, 1]) { const e = kit.blob(0.08, 0x15152a, undefined, 1, 1.5, 0.5); e.position.set(sx * 0.15, 0, 0); face.add(e); }
    const mo = kit.blob(0.07, 0x15152a, undefined, 1, 1.2, 0.5); mo.position.set(0, -0.2, 0); face.add(mo);
    spin.add(face);
    for (const sx of [-1, 1]) { const arm = kit.blob(0.12, gm, undefined, 1.6, 0.7, 0.7); arm.position.set(sx * 0.5, 0.8, 0.05); spin.add(arm); }
  }
  root.traverse((o) => { if (o.isMesh) { o.castShadow = true; } });
  return root;
}
function disposeObj(o) { o?.parent?.remove(o); o?.traverse?.((m) => { if (m.isMesh && !m.geometry?.userData?.shared) m.geometry?.dispose?.(); }); }

// ------------------------------------------------------------------ attach / detach
function attach(p, ctx, id) {
  detachMesh(p);
  const kit = ctx?.kit || p.ctx?.kit; if (!kit || !p.model?.setFormMesh) return;
  try { S.mesh = buildForm(kit, id); p.model.setFormMesh(S.mesh); } catch (e) { console.error('[shapeshift mesh]', e); S.mesh = null; }
}
function detachMesh(p) {
  try { p?.model?.setFormMesh?.(null); } catch (e) {}
  if (S.mesh) { disposeObj(S.mesh); S.mesh = null; }
}
function restoreGhost() { for (const c of S.ghost) { try { c.enabled = true; } catch (e) {} } S.ghost.clear(); }
function fx(p, ctx, kind, color) { try { const c = _v.set(p.pos.x, p.pos.y + 0.8, p.pos.z).clone(); ctx?.particles?.burst?.(kind, c, { count: 14, color, size: 1.1 }); } catch (e) {} }

// ------------------------------------------------------------------ per-step
const isGhostWall = (e) => { const d = e.def; if (!d || e.isActor) return false; const tags = d.tags || []; return tags.includes('ghostwall') || /ghost_wall|spirit_screen/.test(d.id || ''); };
function crushAround(p, ctx, r, kind = 'crush') {
  const now = p.time || 0;
  for (const e of ctx.world?.entitiesInRadius?.(p.pos, r + 0.6, (e) => e !== p && e.alive !== false && typeof e.onHit === 'function' && !e.dead) || []) {
    if ((S.hitT.get(e) ?? -9) > now - 0.5) continue; S.hitT.set(e, now);
    if (e.isProp) { try { e.impulse?.(_v.set(p.vel.x * 0.6, 4, p.vel.z * 0.6).clone(), p); } catch (err) {} continue; }
    if (e.isActor) { try { e.onHit({ kind, damage: 3, from: p, dir: _v.set(p.vel.x, 0, p.vel.z).normalize().clone(), pos: p.pos.clone() }, ctx); } catch (err) { console.error(err); } }
  }
  for (const b of liveSet(ctx, 'fun_breakables')) {
    if (!b.solid?.() || (S.hitT.get(b) ?? -9) > now - 0.4) continue;
    const dx = Math.abs(b.pos.x - p.pos.x) - b.hx(), dz = Math.abs(b.pos.z - p.pos.z) - b.hz();
    if (dx < r * 0.6 && dz < r * 0.6 && p.pos.y > b.pos.y - 0.5 && p.pos.y < b.top() + 0.6) { S.hitT.set(b, now); b.onHit({ kind, damage: 3, from: p, pos: p.pos.clone() }, ctx); }
  }
}
function step(p, dt, ctx) {
  ctx = ctx || p.ctx;
  if (!(dt > 0) || dt > 0.1) return;
  S.t -= dt; S.cd -= dt;
  if (S.t <= 0) { const id = S.id; S.t = 99; if (p.hasPowerup?.(id)) { p.removePowerup(id); try { ctx?.game?.toast?.('Back to normal!'); } catch (e) {} } return; }
  if (S.mesh) S.mesh.visible = !(S.t < 3 && Math.floor(S.t * 8) % 2 === 0);
  const g = !!p.grounded, h = Math.hypot(p.vel.x, p.vel.z), roll = S.mesh?.getObjectByName('roll');
  const landed = g && !S.prevG, impact = -S.airVy;
  if (!g) S.airVy = p.vel.y;
  switch (S.id) {
    case 'shape_ball':
      if (roll) roll.rotation.x += (h * dt) / 0.55;
      if (landed && impact > 9 && !p._lastInput?.crouch?.held) { p.bounce?.(Math.min(17, impact * 0.6)); try { ctx.audio?.play('spring', { pos: p.pos, pitch: 1.5, volume: 0.5 }); } catch (e) {} }
      break;
    case 'shape_bird': {
      S.flap += dt * (g ? 4 : 18);
      const a = g ? Math.sin(S.flap) * 0.15 : Math.sin(S.flap) * 0.9;
      const wl = S.mesh?.getObjectByName('wingL'), wr = S.mesh?.getObjectByName('wingR'); if (wl) wl.rotation.z = a; if (wr) wr.rotation.z = -a;
      if (roll) roll.position.y = g ? Math.abs(Math.sin(p.time * 14)) * Math.min(1, h / 5) * 0.12 : 0;
      break;
    }
    case 'shape_boulder':
      if (roll) roll.rotation.x += (h * dt) / 0.72;
      if (g && h > 6) crushAround(p, ctx, 1.0);
      if (landed && impact > 12) { crushAround(p, ctx, 1.8); try { ctx.camera?.shake?.(0.35, 220); ctx.particles?.burst('dust', p.pos.clone(), { count: 16, size: 1.4 }); ctx.audio?.play('pound', { pos: p.pos, pitch: 0.7 }); } catch (e) {} }
      break;
    case 'shape_balloon':
      if (roll) { roll.rotation.z = Math.sin(p.time * 2) * 0.12; roll.position.y = Math.sin(p.time * 3) * 0.05; }
      if (p._lastInput?.jump?.held && !g) p.vel.y += (4.5 - p.vel.y) * Math.min(1, dt * 3);
      else if (!g && p.vel.y < -2) p.vel.y = -2;
      break;
    case 'shape_ghost': {
      if (roll) roll.position.y = 0.15 + Math.sin(p.time * 3) * 0.1;
      if (!g && p.vel.y < -4) p.vel.y = -4;
      // ghost walls near us lose their colliders while we are a ghost
      const near = ctx.world?.entitiesInRadius?.(p.pos, 4.5, isGhostWall) || [];
      for (const e of near) for (const c of e.colliders || []) if (c.enabled !== false && c.solid !== false) { c.enabled = false; S.ghost.add(c); }
      for (const c of [...S.ghost]) { const o = c.owner; if (!o || !near.includes(o)) { const inside = o && Math.hypot(o.pos.x - p.pos.x, o.pos.z - p.pos.z) < 2.2; if (!inside) { c.enabled = true; S.ghost.delete(c); } } }
      break;
    }
  }
  S.prevG = g;
}

// ------------------------------------------------------------------ registration
function base(id, label, color, description, tune, action) {
  return registerPowerup({
    id, label, color, duration: 0, description, retired: id === 'shape_ball', // the Rollabout took its place: plays in old levels, not offered as a starting powerup
    onGain(p, ctx) {
      for (const o of SHAPE_IDS) if (o !== id && p.hasPowerup?.(o)) p.removePowerup(o);
      S.p = p; S.id = id; S.t = DURATION; S.prevG = !!p.grounded; S.airVy = 0; S.cd = 0;
      attach(p, ctx || p.ctx, id); fx(p, ctx || p.ctx, 'poof'); fx(p, ctx || p.ctx, 'sparkle', color);
      try { (ctx || p.ctx)?.audio?.play('powerup', { pos: p.pos, pitch: 1.2 }); (ctx || p.ctx)?.game?.toast?.(description.replace(/^./, (c) => c.toUpperCase()) + ' (20 s)'); } catch (e) {}
    },
    onLose(p, ctx) {
      if (S.id !== id) return;
      ctx = ctx || p.ctx;
      restoreGhost(); detachMesh(p); S.id = null; S.p = null;
      fx(p, ctx, id === 'shape_balloon' ? 'confetti' : 'poof');
      try { ctx?.audio?.play(id === 'shape_balloon' ? 'pop' : 'whoosh', { pos: p.pos }); } catch (e) {}
    },
    tuning(t) { tune(t); },
    step(p, dt, ctx) { if (S.p === p && S.id === id) { try { step(p, dt, ctx); } catch (e) { if (!S._err) { S._err = true; console.error('[shapeshift]', e); } } } },
    onAction(p, ctx) { if (S.cd > 0) return true; try { const r = action(p, ctx || p.ctx); if (r) S.cd = r; } catch (e) { console.error(e); } return true; },
  });
}
const fwd = (p) => _v.set(Math.sin(p.yaw), 0, Math.cos(p.yaw));
let done = false;
export function registerShapes() {
  if (done) return; done = true;
  base('shape_ball', 'Ball Form', 0x1fbfae, 'roll fast, bounce, action = dash', (t) => { t.runSpeed *= 1.45; t.groundAccel *= 0.7; t.groundDecel *= 0.35; t.jumpVel *= 1.08; t.airAccel *= 1.1; }, (p, ctx) => {
    const f = fwd(p); p.vel.x = f.x * 19; p.vel.z = f.z * 19; if (p.grounded) p.vel.y = 3; ctx?.audio?.play('whoosh', { pos: p.pos, pitch: 1.3 }); ctx?.particles?.burst('dust', p.pos.clone(), { count: 8 }); return 0.7;
  });
  base('shape_bird', 'Bird Form', 0xff8a3d, '3 extra flaps + glide, action = swoop', (t) => { t.airJumps += 3; t.airJumpVel = 12.5; t.glide = true; t.glideFall = 1.6; t.glideSpeed = 11; t.gravityDown *= 0.8; }, (p, ctx) => {
    if (p.grounded) return 0; const f = fwd(p); p.vel.x = f.x * 15; p.vel.z = f.z * 15; p.vel.y = Math.max(p.vel.y, 3); ctx?.audio?.play('whoosh', { pos: p.pos, pitch: 1.6 }); ctx?.particles?.burst('leaf', p.pos.clone().setY(p.pos.y + 0.6), { count: 6, color: 0xff8a3d }); return 0.9;
  });
  base('shape_boulder', 'Boulder Form', 0x9a96a8, 'heavy: crush foes and blocks, action = slam', (t) => { t.runSpeed *= 0.8; t.groundAccel *= 0.5; t.groundDecel *= 0.4; t.jumpVel *= 0.82; t.gravityDown *= 1.4; t.terminal = 45; t.swimGravity *= 4; t.swimStroke *= 0.3; t.swimSink = 9; t.poundRadius *= 1.8; t.knockH *= 0.3; t.knockV *= 0.3; }, (p, ctx) => {
    if (!p.grounded) { p.vel.y = -32; p.vel.x *= 0.3; p.vel.z *= 0.3; S.airVy = -32; } else { const f = fwd(p); p.vel.x = f.x * 14; p.vel.z = f.z * 14; crushAround(p, ctx, 1.4); }
    ctx?.audio?.play('pound', { pos: p.pos, pitch: 1.2, volume: 0.6 }); return 0.8;
  });
  base('shape_balloon', 'Balloon Form', 0xff5a8a, 'hold jump to float up; pops when hit', (t) => { t.gravityUp *= 0.15; t.gravityDown *= 0.1; t.terminal = 4; t.jumpVel *= 0.55; t.runSpeed *= 0.7; t.airAccel *= 0.8; }, (p, ctx) => {
    p.vel.y = Math.max(p.vel.y, 6); const f = fwd(p); p.vel.x += f.x * 3; p.vel.z += f.z * 3; ctx?.audio?.play('whoosh', { pos: p.pos, pitch: 2 }); ctx?.particles?.burst('poof', p.pos.clone(), { count: 5, size: 0.6 }); return 0.5;
  });
  base('shape_ghost', 'Ghost Form', 0xbfd0ff, 'float through ghost walls, action = phase dash', (t) => { t.gravityDown *= 0.45; t.gravityUp *= 0.7; t.runSpeed *= 1.1; t.airAccel *= 1.3; }, (p, ctx) => {
    const f = fwd(p); p.vel.x = f.x * 22; p.vel.z = f.z * 22; ctx?.audio?.play('whoosh', { pos: p.pos, pitch: 0.7 }); ctx?.particles?.burst('magic', p.pos.clone().setY(p.pos.y + 0.8), { count: 10, color: 0xbfd0ff }); return 0.8;
  });
}
registerShapes();
export const shapeTimeLeft = () => (S.id ? Math.max(0, S.t) : 0);
export const activeShape = () => S.id;
