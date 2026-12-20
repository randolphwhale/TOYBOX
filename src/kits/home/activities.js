// W3-07 Home kit: the four cosy activities and their tools.
//   Fishing (Fishing Rod): fish shadows swim in ponds (home_fishing_spot) and any water volume; hold attack to charge, release to
//     cast; a shadow notices the float, nibbles 0-4 times, then BITES: press attack inside the window (0.45 s commons -> 0.25 s
//     legends; early = spooked). Reel: hold attack to pull in, release to ease tension; six fight patterns (tugger, dasher, diver,
//     leaper (press at each leap), zigzag (steer against the fish with left / right), anchor (reel during rests)). Rarity by
//     place (habitat), time of day and weather. Junk with a use now and then.
//   Bugs (Bug Net): bugs appear at home_bug_spot hosts by time / weather and act by class (flutter, hopper, skitter, lurker,
//     burrower, glow, swarm, rider); running near them scares them off (walk, or hold tiptoe); swing (attack) to catch.
//   Digging (Shovel): home_dig_field grows star cracks each day; dig (attack) on one for fossils, relics and goods; anywhere else
//     in the field turns up clay or worms sometimes.
//   Gardening (Watering Can + seeds): home_garden_bed tiles: interact to plant (seed picker) or harvest; attack with the can waters
//     the tiles in front of you (rain waters all); growth advances per in-game day, never dies (unless the bed is harsh).
import * as THREE from 'three';
import { SPARK_POUCH, FISH, BUGS, FINDS, CROPS, JUNK, timeMatches, weatherMatches, itemInfo, HABITATS } from './data/nature.js';
import { fishMesh, shadowMesh, bugMesh, findMesh, cropMesh, crackMesh, holeMesh } from './models/critters.js';
import { bedDims } from './meshes.js';
import { seeded, pickWeighted } from './state.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3();
const RW = { common: 10, uncommon: 5, rare: 2, legend: 0.7 };
const WINDOW = { common: 0.45, uncommon: 0.4, rare: 0.32, legend: 0.25 };
const P = (ent) => ent?.part?.props || {};
const num = (ent, k, d, lo = -Infinity, hi = Infinity) => { const v = Number(P(ent)[k]); return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d; };
const str = (ent, k, d) => (typeof P(ent)[k] === 'string' && P(ent)[k] ? P(ent)[k] : d);
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export function attachActivities(H) {
  const rand = H.rng('activities');
  const ctx = H.ctx; const root = ctx.root; const kit = ctx.kit;
  const A = { mode: null, fish: null, cool: 0 };
  const tool = () => { const a = ctx.equipment?.active; return a && /^home_(rod|net|shovel|can)$/.test(a) ? a.slice(5) : null; };
  A.tool = tool;
  A.locked = () => !!(A.fish && (A.fish.st === 'reel' || A.fish.st === 'bite'));
  const player = () => { const p = ctx.player; return p && !p.dead ? p : null; };
  const fwd = (p, out) => out.set(Math.sin(p.yaw || 0), 0, Math.cos(p.yaw || 0));
  const scene = (o) => { if (o && root) root.add(o); return o; };
  const unscene = (o) => { if (o?.parent) o.parent.remove(o); };
  const tables = { fish: (pred) => FISH.filter(pred), bug: (pred) => BUGS.filter(pred) };
  const avail = (x) => timeMatches(x.when, H.phase) && weatherMatches(x.wx, H.weatherKind);
  // a fish or bug list from a part's 'pool' prop: 'auto' | a franchise id | comma separated ids
  function poolFrom(ent, all, autoPred) {
    const s = str(ent, 'pool', 'auto').trim();
    if (s === 'auto' || !s) return all.filter(autoPred);
    if (s === 'all') return all.slice();
    if (!s.includes('_') && !s.includes(',')) return all.filter((x) => x.fr === s);
    const ids = new Set(s.split(',').map((t) => t.trim())); return all.filter((x) => ids.has(x.id) || ids.has(x.id.replace(/^(fish|bug)_/, '')));
  }

  // ================================================================== fishing
  H.factories.pond = (ent) => {
    const R = num(ent, 'radius', 3, 1.5, 12); const hab = HABITATS.includes(str(ent, 'water', 'pond')) ? str(ent, 'water', 'pond') : 'pond';
    const c = {
      R, hab, shadows: [], spawnT: 1, pond: P(ent).pond !== false,
      pool: () => poolFrom(ent, FISH, (f) => f.hab === hab),
      surface: () => ent.pos.y + (c.pond ? 0.12 : 0),
      contains(x, z) { const s = ent.scale?.x || 1; return Math.hypot(x - ent.pos.x, z - ent.pos.z) <= R * s - 0.2; },
      roll() { const list = c.pool().filter(avail); const g = P(ent).guaranteed; if (g && FISH.find((f) => f.id === g) && rand() < 0.25) return FISH.find((f) => f.id === g); return pickWeighted(rand, list.length ? list : c.pool(), (f) => RW[f.rarity] * (A.fish?.bait ? (f.rarity === 'common' ? 1 : 1.5) : 1)); },
      tick(dt) {
        const max = Math.round(num(ent, 'stock', 4, 1, 12) * (H.weatherKind === 'rain' || H.weatherKind === 'storm' ? 1.5 : 1));
        c.spawnT -= dt; if (c.shadows.length < max && c.spawnT <= 0) { c.spawnT = 4 + rand() * 6; const f = c.roll(); if (f) c.shadows.push(newShadow(c, f)); }
        const p = player(); const pv = p ? Math.hypot(p.vel?.x || 0, p.vel?.z || 0) : 0;
        for (const s of c.shadows) stepShadow(c, s, dt, p, pv);
        for (let i = c.shadows.length - 1; i >= 0; i--) if (c.shadows[i].dead) { unscene(c.shadows[i].mesh); c.shadows.splice(i, 1); }
      },
      dispose() { for (const s of c.shadows) unscene(s.mesh); c.shadows.length = 0; },
    };
    return c;
  };
  function newShadow(c, f, at) {
    const a = rand() * Math.PI * 2, r = Math.sqrt(rand()) * (c.R - 0.4);
    const s = { f, x: at ? at.x : c.ent.pos.x + Math.cos(a) * r, z: at ? at.z : c.ent.pos.z + Math.sin(a) * r, dir: rand() * 6.28, spd: 0.4 + rand() * 0.3, st: 'swim', t: 0, fade: 0, dead: false, turnT: 0 };
    s.mesh = scene(shadowMesh(kit, f.size)); s.mesh.material = s.mesh.material.clone(); s.mesh.material.opacity = 0; s.mesh.position.set(s.x, c.surface() - 0.02, s.z);
    return s;
  }
  function stepShadow(c, s, dt, p, pv) {
    s.t += dt; s.fade = Math.min(1, s.fade + dt * 0.8);
    const cx = c.ent.pos.x, cz = c.ent.pos.z; const fish = A.fish;
    if (s.st === 'swim') {
      s.turnT -= dt; if (s.turnT <= 0) { s.turnT = 1 + rand() * 2.5; s.dir += (rand() - 0.5) * 2.2; }
      const nx = s.x + Math.sin(s.dir) * s.spd * dt, nz = s.z + Math.cos(s.dir) * s.spd * dt;
      if (!c.contains(nx, nz)) s.dir = Math.atan2(cx - s.x, cz - s.z) + (rand() - 0.5); else { s.x = nx; s.z = nz; }
      // spooked by a running hero close by, or a splash
      if (p && pv > 4.2 && !ctx.input?.tiptoe?.held && Math.hypot(p.pos.x - s.x, p.pos.z - s.z) < 3.2) { s.st = 'flee'; s.t = 0; }
      // notice the float
      if (fish && fish.st === 'wait' && !fish.target && fish.pond === c && Math.hypot(fish.bob.x - s.x, fish.bob.z - s.z) < 3.6) { fish.target = s; s.st = 'approach'; }
    } else if (s.st === 'approach' || s.st === 'nibble' || s.st === 'bite') {
      if (!fish || fish.target !== s) { s.st = 'swim'; } else {
        const dx = fish.bob.x - s.x, dz = fish.bob.z - s.z; const d = Math.hypot(dx, dz); const want = Math.atan2(dx, dz);
        s.dir = want; const stop = 0.32 + s.f.size * 0.05;
        if (d > stop) { const v = Math.min(d - stop, 0.6 * dt); s.x += Math.sin(want) * v; s.z += Math.cos(want) * v; } else if (s.st === 'approach') { s.st = 'nibble'; fish.onArrive(); }
      }
    } else if (s.st === 'flee') { s.x += Math.sin(s.dir) * 3 * dt; s.z += Math.cos(s.dir) * 3 * dt; s.fade -= dt * 2.5; if (s.fade <= 0 || !c.contains(s.x, s.z)) s.dead = true; }
    s.mesh.position.set(s.x, c.surface() - 0.02, s.z); s.mesh.rotation.y = s.dir; s.mesh.material.opacity = 0.42 * clamp(s.fade, 0, 1) * (s.st === 'flee' ? 0.7 : 1);
    const wob = 1 + Math.sin(s.t * 6) * 0.05; s.mesh.scale.set(wob, 1, 1 / wob);
  }
  // float, line, fish on the line
  let bobMesh = null, lineMesh = null, hooked = null;
  function ensureBob() {
    if (!bobMesh) { bobMesh = kit.group(); const top = kit.sphere(0.07, 0xe84a4a); top.position.y = -0.02; bobMesh.add(top); const bot = kit.sphere(0.065, 0xffffff); bot.position.y = -0.1; bobMesh.add(bot); const st = kit.cyl(0.008, 0.008, 0.1, 0x2a2a2a, 4); st.position.y = 0.1; bobMesh.add(st); }
    if (!lineMesh) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(10 * 3), 3)); lineMesh = new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0xf8f8f8, transparent: true, opacity: 0.85 })); lineMesh.frustumCulled = false; }
    scene(bobMesh); scene(lineMesh);
  }
  function rodTip(p, out) { fwd(p, _w); return out.set(p.pos.x + _w.x * 0.9 + _w.z * 0.25, p.pos.y + 1.9 + (A.fish?.st === 'reel' ? 0.2 : 0), p.pos.z + _w.z * 0.9 - _w.x * 0.25); }
  function drawLine(p) {
    if (!lineMesh || !bobMesh) return; const a = rodTip(p, _v); const b = bobMesh.position; const arr = lineMesh.geometry.attributes.position.array;
    const sag = A.fish?.st === 'reel' ? 0.05 : 0.6;
    for (let i = 0; i < 10; i++) { const t = i / 9; arr[i * 3] = lerp(a.x, b.x, t); arr[i * 3 + 1] = lerp(a.y, b.y + 0.1, t) - Math.sin(t * Math.PI) * sag; arr[i * 3 + 2] = lerp(a.z, b.z, t); }
    lineMesh.geometry.attributes.position.needsUpdate = true;
  }
  function endFishing(msg) { if (msg) H.toast(msg); if (A.fish?.target) { A.fish.target.st = 'flee'; A.fish.target.t = 0; } A.fish = null; unscene(bobMesh); unscene(lineMesh); if (hooked) { unscene(hooked); hooked = null; } H.hud?.fishing(null); A.cool = 0.35; }
  function waterAt(x, z, y) {
    for (const c of H.things.pond || []) if (c.contains(x, z) && Math.abs(c.surface() - y) < 4) return { y: c.surface(), pond: c, hab: c.hab };
    // fishing-furniture fountains (Teapot Fountain): a small soup basin
    for (const c of H.things.furniture || []) if (c.verb === 'fish' && c.ent.pos.distanceTo(_v.set(x, c.ent.pos.y, z)) < 0.9 * (c.ent.scale?.x || 1)) return { y: c.ent.pos.y + 0.42 * (c.ent.scale?.y || 1), pond: null, hab: 'soup', fountain: c };
    try { const w = ctx.world?.collision?.waterAt?.(_v.set(x, y + 1, z), 6); if (w && Number.isFinite(w.surface ?? w.surfaceY ?? w.top)) return { y: w.surface ?? w.surfaceY ?? w.top, pond: null, hab: nearestHab(x, z) }; } catch (e) {}
    return null;
  }
  function nearestHab(x, z) { let best = null, bd = 30 * 30; for (const c of H.things.pond || []) { const d = (c.ent.pos.x - x) ** 2 + (c.ent.pos.z - z) ** 2; if (d < bd) { bd = d; best = c; } } return best ? best.hab : 'lake'; }
  const PAT = {
    tugger: { pull: (F, t) => 0.55 + Math.sin(t * 3) * 0.15, rate: 0.32 },
    dasher: { pull: (F, t) => (F.run > 0 ? 1.7 : 0.45), rate: 0.3, ev: (F, dt) => { F.runT -= dt; if (F.runT <= 0) { F.run = 0.7 + rand() * 0.6; F.runT = 2 + rand() * 2; F.dir = rand() < 0.5 ? -1 : 1; H.hud?.fishingCue('run'); } F.run = Math.max(0, F.run - dt); } },
    diver: { pull: (F, t) => (Math.sin(t * 5.2) > 0.6 ? 1.8 : 0.4), rate: 0.3 },
    leaper: { pull: (F, t) => (F.leap > 0 ? 0 : 0.6), rate: 0.26, ev: (F, dt) => { F.leapT -= dt; if (F.leapT <= 0 && F.leap <= 0) { F.leap = 0.7; F.leapT = 2.2 + rand() * 1.5; F.yanked = false; H.hud?.fishingCue('leap'); H.sfx('splash', { pitch: 1.3 }); H.fx('splash', _w.set(F.bob.x, F.bob.y + 0.3, F.bob.z), { count: 10 }); } F.leap = Math.max(0, F.leap - dt); } },
    zigzag: { pull: (F, t) => 0.7, rate: 0.3, ev: (F, dt) => { F.flipT -= dt; if (F.flipT <= 0) { F.flipT = 0.6 + rand() * 0.6; F.dir = -F.dir || 1; H.hud?.fishingCue('flip'); } } },
    anchor: { pull: (F, t) => (F.rest > 0 ? 0.25 : 1.25), rate: 0.14, ev: (F, dt) => { F.restT -= dt; if (F.restT <= 0) { if (F.rest > 0) { F.rest = 0; F.restT = 2.2 + rand(); H.hud?.fishingCue('pull'); } else { F.rest = 1.4 + rand() * 0.6; F.restT = F.rest; H.hud?.fishingCue('rest'); } } F.rest = Math.max(0, F.rest - dt); } },
  };
  function fishingStep(dt, p, inp) {
    const F = A.fish; const atk = inp?.attack;
    if (!F) {
      if (A.cool > 0) { A.cool -= dt; return; }
      if (atk?.pressed && !H.nearBlocks()) { atk.pressed = false; A.fish = { st: 'charge', charge: 0, t: 0 }; H.hud?.fishing(A.fish); }
      return;
    }
    F.t += dt;
    if (F.st === 'charge') {
      F.charge = Math.min(1, F.charge + dt * 1.1);
      if (!atk?.held) { // cast
        fwd(p, _w); const dist = 1.6 + F.charge * 6.4; const tx = p.pos.x + _w.x * dist, tz = p.pos.z + _w.z * dist;
        const w = waterAt(tx, tz, p.pos.y); ensureBob();
        F.st = 'fly'; F.t = 0; F.from = rodTip(p, new THREE.Vector3()); F.to = new THREE.Vector3(tx, w ? w.y : p.pos.y + 0.05, tz); F.water = w; F.bob = bobMesh.position;
        H.sfx('whoosh', { pitch: 1.4 });
      }
      H.hud?.fishing(F); return;
    }
    if (F.st === 'fly') {
      const k = Math.min(1, F.t / 0.5); bobMesh.position.lerpVectors(F.from, F.to, k); bobMesh.position.y += Math.sin(k * Math.PI) * 1.2; drawLine(p);
      if (k >= 1) {
        if (!F.water) { H.fx('dust', F.to, { count: 6 }); endFishing('Cast into water to fish'); return; }
        F.st = 'wait'; F.t = 0; F.pond = F.water.pond; F.target = null; H.sfx('splash', { pitch: 1.8, volume: 0.4 }); H.fx('splash', F.to, { count: 6 });
        F.virtualT = F.pond ? 0 : 2 + rand() * 4; // open water: a fish swims up after a moment
        F.onArrive = () => { F.st = 'nibble'; F.nibbles = Math.floor(rand() * 5); F.nibT = 0.6 + rand() * 0.8; };
      }
      H.hud?.fishing(F); return;
    }
    if (F.st === 'wait' || F.st === 'nibble') {
      drawLine(p); const by = F.to.y; bobMesh.position.y = by + Math.sin(F.t * 2.4) * 0.015;
      if (atk?.pressed) { atk.pressed = false; endFishing(F.st === 'nibble' ? 'Too soon! It swam off' : 'Reeled in'); return; }
      if (Math.hypot(p.pos.x - F.to.x, p.pos.z - F.to.z) > 11) { endFishing('The line went slack'); return; }
      if (F.st === 'wait' && !F.pond && !F.target) { F.virtualT -= dt; if (F.virtualT <= 0) { const pool = FISH.filter((f) => f.hab === F.water.hab && avail(f)); const f = pickWeighted(rand, pool.length ? pool : FISH.filter((f) => f.hab === F.water.hab), (f) => RW[f.rarity]); if (f) { const c = { R: 2, ent: { pos: F.to }, surface: () => F.to.y, contains: () => true }; const s = newShadow(c, f, { x: F.to.x + 1.6, z: F.to.z + 1.2 }); s.virtual = c; F.target = s; s.st = 'approach'; F.virt = s; } else F.virtualT = 3; } }
      if (F.virt) stepShadow(F.virt.virtual, F.virt, dt, null, 0);
      if (F.st === 'nibble') {
        F.nibT -= dt;
        if (F.nibT <= 0) {
          if (F.nibbles > 0) { F.nibbles--; F.nibT = 0.5 + rand() * 0.9; bobMesh.position.y = by - 0.05; H.sfx('ui', { pitch: 2.2, volume: 0.25 }); H.fx('ring', _w.set(F.to.x, by + 0.02, F.to.z), { size: 0.4 }); }
          else { F.st = 'bite'; F.t = 0; F.win = WINDOW[F.target.f.rarity] * (H.weatherKind === 'rain' ? 1.15 : 1); bobMesh.position.y = by - 0.2; H.sfx('splash', { pitch: 0.7, volume: 0.8 }); H.fx('splash', _w.set(F.to.x, by + 0.05, F.to.z), { count: 14 }); H.hud?.fishingCue('bite'); }
        }
      }
      H.hud?.fishing(F); return;
    }
    if (F.st === 'bite') {
      drawLine(p); lockMove(inp);
      if (atk?.pressed) { atk.pressed = false; startReel(F); return; }
      if (F.t > F.win) { endFishing('It got away...'); return; }
      H.hud?.fishing(F); return;
    }
    if (F.st === 'reel') {
      const steer = inp?.move?.x || 0; lockMove(inp);
      const pat = PAT[F.f.pat] || PAT.tugger; pat.ev?.(F, dt);
      let pull = pat.pull(F, F.t);
      const reeling = !!atk?.held;
      if (F.f.pat === 'zigzag' || F.f.pat === 'dasher') { const counter = steer * -F.dir; pull *= counter > 0.3 ? 0.55 : counter < -0.3 ? 1.35 : 1; F.counter = counter; }
      if (F.f.pat === 'leaper' && F.leap > 0 && atk?.pressed && !F.yanked) { atk.pressed = false; F.yanked = true; F.prog += 0.14; H.sfx('swing', { pitch: 1.3 }); H.hud?.fishingCue('yank'); }
      const sizeK = 1 - (F.f.size - 1) * 0.07;
      if (reeling) { F.prog += pat.rate * sizeK * dt * (pull > 1.2 ? 0.25 : 1); F.ten += (0.28 + pull * 0.55) * dt; }
      else { F.ten -= 0.75 * dt; F.prog -= (0.03 + pull * 0.03) * dt; }
      F.ten = clamp(F.ten, 0, 1.2);
      // the fish fights on the surface: a splashy shadow under the float
      const sw = Math.sin(F.t * 4) * 0.4 * (F.dir || 1); bobMesh.position.x = F.to.x + sw * 0.3; bobMesh.position.z = F.to.z;
      const k = clamp(F.prog, 0, 1); const p0 = rodTip(p, _w); bobMesh.position.x = lerp(F.to.x, p.pos.x + Math.sin(p.yaw) * 1.2, k * 0.85) + sw * 0.3; bobMesh.position.z = lerp(F.to.z, p.pos.z + Math.cos(p.yaw) * 1.2, k * 0.85);
      bobMesh.position.y = F.to.y - 0.05 + Math.abs(Math.sin(F.t * 9)) * 0.05 * pull;
      if (rand() < dt * 4 * pull) H.fx('splash', _w.copy(bobMesh.position), { count: 3 });
      drawLine(p);
      if (F.ten >= 1) { H.sfx('break', { pitch: 1.6, volume: 0.5 }); endFishing('Snap! The line broke'); return; }
      if (F.prog <= 0) { endFishing('It slipped away...'); return; }
      if (F.prog >= 1) { landFish(F, p); return; }
      H.hud?.fishing(F); return;
    }
    if (F.st === 'land') {
      F.t2 += dt; const k = Math.min(1, F.t2 / 0.7); if (hooked) { hooked.position.lerpVectors(F.landFrom, F.landTo, k); hooked.position.y += Math.sin(k * Math.PI) * 1.4; hooked.rotation.y += dt * 8; }
      if (k >= 1) { const ff = F.f; endFishing(null); A.cool = 0.6; }
    }
  }
  function lockMove(inp) { if (!inp) return; if (inp.move) { inp.move.x = 0; inp.move.z = 0; } for (const n of ['jump', 'crouch', 'action', 'aim', 'cast', 'swap']) { const s = inp[n]; if (s) { s.pressed = false; s.held = false; } } }
  function startReel(F) {
    const s = F.target; F.f = s.f; F.st = 'reel'; F.t = 0; F.prog = 0.3; F.ten = 0.3; F.dir = 1; F.run = 0; F.runT = 1.5; F.leap = 0; F.leapT = 1.2; F.flipT = 0.8; F.rest = 0; F.restT = 1.5;
    s.dead = true; unscene(s.mesh); if (F.pond) { const i = F.pond.shadows.indexOf(s); if (i >= 0) F.pond.shadows.splice(i, 1); }
    F.target = null; H.sfx('splash', { pitch: 0.9 }); H.hud?.fishingCue('hook');
  }
  function landFish(F, p) {
    const junk = rand() < 0.06 && F.f.rarity === 'common';
    const item = junk ? JUNK[Math.floor(rand() * JUNK.length)] : F.f;
    const size = junk ? 0 : Math.round(lerp(F.f.cm[0], F.f.cm[1], Math.pow(rand(), 1.6)) * 10) / 10;
    hooked = scene(junk ? findMesh(kit, { group: 'goods', name: item.name }) : fishMesh(kit, F.f)); hooked.position.copy(bobMesh.position);
    F.landFrom = bobMesh.position.clone(); F.landTo = new THREE.Vector3(p.pos.x, p.pos.y + 1.4, p.pos.z); F.st = 'land'; F.t2 = 0;
    unscene(bobMesh); unscene(lineMesh); H.hud?.fishing(null);
    H.gotCatch(item.id, size, junk ? 'junk' : 'fish');
  }
  // shared "you got it" for every catch
  H.gotCatch = (idd, size = 0, kind = 'fish') => {
    H.bag.add(idd, 1); const r = H.record(idd, size); H.stat(kind === 'bug' ? 'bugs' : kind === 'find' ? 'dug' : kind === 'fish' ? 'fish' : kind);
    const info = H.infoOf(idd) || itemInfo(idd) || { name: idd };
    H.hud?.catchCard({ id: idd, name: info.name, kind, size, isNew: r.isNew, best: r.best, fact: info.fact, rarity: info.rarity, value: info.value });
    H.sfx(r.isNew ? 'star' : 'coin', { volume: 0.7 }); H.emit('homeCatch', { id: idd, kind, size }); H.rule('caught', { id: idd, kind });
    try { ctx.objectives?.report?.('collect', { tag: idd, tags: [idd, kind] }); } catch (e) {}
    H.village?.checkRequests?.();
  };

  // ================================================================== bugs
  H.factories.bugs = (ent) => {
    const host = str(ent, 'host', 'flower');
    const c = {
      host, live: [], spawnT: 2,
      pool: () => poolFrom(ent, BUGS, (b) => b.host === host || b.host === 'any'),
      tick(dt) {
        const max = Math.round(num(ent, 'count', 2, 1, 6));
        c.spawnT -= dt; if (c.live.length < max && c.spawnT <= 0) { c.spawnT = 5 + rand() * 8; const list = c.pool().filter(avail); const b = pickWeighted(rand, list, (x) => RW[x.rarity]); if (b) c.live.push(newBug(c, b)); }
        const p = player(); for (const b of c.live) stepBug(c, b, dt, p);
        for (let i = c.live.length - 1; i >= 0; i--) if (c.live[i].dead) { unscene(c.live[i].mesh); c.live.splice(i, 1); }
      },
      interact: { range: 2, label: () => 'Lift the rock', when: () => host === 'rock' && c.live.some((b) => b.hidden), act: () => { for (const b of c.live) if (b.hidden) { b.hidden = false; b.st = 'run'; b.t = 0; b.mesh.visible = true; } H.sfx('break', { pitch: 1.5, volume: 0.4 }); H.fx('dust', ent.pos.clone(), { count: 8 }); } },
      dispose() { for (const b of c.live) unscene(b.mesh); c.live.length = 0; },
    };
    return c;
  };
  function newBug(c, info) {
    const e = c.ent; const a = rand() * 6.28, r = 0.3 + rand() * 0.9; const s = e.scale?.x || 1;
    const b = { info, cls: info.cls, home: new THREE.Vector3(e.pos.x + Math.cos(a) * r * s, e.pos.y, e.pos.z + Math.sin(a) * r * s), t: rand() * 6, st: 'idle', dead: false, fade: 0, hidden: info.cls === 'burrower' };
    const baseY = { flutter: 0.6, glow: c.host === 'lamp' ? 2.4 : 1.2, lurker: c.host === 'tree' ? 0.74 : 0.5, skitter: 0.02, burrower: 0.02, hopper: 0.02, swarm: 1.0, rider: c.host === 'crop' ? 0.3 : 0.45 }[info.cls] ?? 0.4;
    if (c.host === 'lamp' && info.cls !== 'glow') b.home.set(e.pos.x + Math.cos(a) * 0.4, e.pos.y, e.pos.z + Math.sin(a) * 0.4);
    b.baseY = baseY * (c.host === 'lamp' ? s : 1); b.pos = b.home.clone(); b.pos.y += b.baseY;
    if (info.cls === 'swarm') { b.mesh = kit.group(); for (let i = 0; i < 6; i++) { const m = bugMesh(kit, info); m.scale.setScalar(0.6); m.position.set(Math.cos(i) * 0.15, Math.sin(i * 2) * 0.1, Math.sin(i) * 0.15); b.mesh.add(m); } } else b.mesh = bugMesh(kit, info);
    b.mesh.position.copy(b.pos); b.mesh.visible = !b.hidden; b.mesh.scale.multiplyScalar(0.01); scene(b.mesh);
    return b;
  }
  function stepBug(c, b, dt, p) {
    b.t += dt; if (b.st !== 'flee' && b.st !== 'caught') b.fade = Math.min(1, b.fade + dt * 1.5);
    if (b.hidden) return;
    const night = H.phase === 'night' || H.phase === 'dusk';
    if (b.cls === 'glow' && !night && b.st !== 'flee') { b.st = 'flee'; b.t = 0; }
    const pv = p ? Math.hypot(p.vel?.x || 0, p.vel?.z || 0) : 0; const d = p ? Math.hypot(p.pos.x - b.pos.x, p.pos.z - b.pos.z) : 99; const sneaky = ctx.input?.tiptoe?.held || pv < 2.2;
    const scare = b.cls === 'lurker' ? (d < 2.6 && pv > 1.6 && !ctx.input?.tiptoe?.held) : b.cls === 'rider' ? (d < 2.2 && pv > 3) : (d < 3.6 && !sneaky && pv > 4);
    if (scare && b.st !== 'flee' && b.st !== 'caught') { b.st = 'flee'; b.t = 0; b.fdir = p ? Math.atan2(b.pos.x - p.pos.x, b.pos.z - p.pos.z) : 0; }
    const w = b.mesh.getObjectByName?.('wings');
    if (b.st === 'flee') {
      b.fade -= dt * 1.4; const up = ['flutter', 'glow', 'swarm'].includes(b.cls) ? 2.2 : 0;
      b.pos.x += Math.sin(b.fdir || 0) * 4 * dt; b.pos.z += Math.cos(b.fdir || 0) * 4 * dt; b.pos.y += up * dt;
      if (b.cls === 'lurker' || b.cls === 'burrower') b.pos.y -= 1.5 * dt;
      if (b.fade <= 0) b.dead = true;
    } else if (b.st === 'caught') { b.dead = true; }
    else {
      const h = b.home; const T = b.t;
      switch (b.cls) {
        case 'flutter': b.pos.set(h.x + Math.sin(T * 0.7) * 0.8, h.y + b.baseY + Math.sin(T * 1.9) * 0.25 + (Math.sin(T * 0.35) > 0.7 ? -0.3 : 0), h.z + Math.cos(T * 0.53) * 0.8); break;
        case 'glow': b.pos.set(h.x + Math.cos(T * 1.3) * 0.6, h.y + b.baseY + Math.sin(T * 2.3) * 0.15, h.z + Math.sin(T * 1.3) * 0.6); break;
        case 'hopper': { const ph = (T % 2.2) / 2.2; const hop = ph > 0.75 ? Math.sin((ph - 0.75) / 0.25 * Math.PI) : 0; if (ph < 0.02) { b.dir = (b.dir || 0) + (rand() - 0.5) * 3; } const jx = Math.sin(b.dir || 0) * (ph > 0.75 ? 1.2 * dt / 0.55 : 0), jz = Math.cos(b.dir || 0) * (ph > 0.75 ? 1.2 * dt / 0.55 : 0); b.pos.x += jx; b.pos.z += jz; if (Math.hypot(b.pos.x - h.x, b.pos.z - h.z) > 1.4) b.dir = Math.atan2(h.x - b.pos.x, h.z - b.pos.z); b.pos.y = h.y + b.baseY + hop * 0.5; b.crouch = ph > 0.6 && ph < 0.75; break; }
        case 'skitter': case 'burrower': { const burst = Math.sin(T * 2.1) > 0.2; if (burst) { b.dir = (b.dir || 0) + Math.sin(T * 5) * dt * 2; b.pos.x += Math.sin(b.dir) * 1.4 * dt; b.pos.z += Math.cos(b.dir) * 1.4 * dt; } if (Math.hypot(b.pos.x - h.x, b.pos.z - h.z) > 1.5) b.dir = Math.atan2(h.x - b.pos.x, h.z - b.pos.z); b.pos.y = h.y + b.baseY; if (b.cls === 'burrower' && b.t > 6) { b.hidden = true; b.mesh.visible = false; b.t = 0; b.pos.copy(h); } break; }
        case 'lurker': b.pos.set(h.x, h.y + b.baseY, h.z); break;
        case 'swarm': b.pos.set(h.x + Math.sin(T * 0.9) * 0.6, h.y + b.baseY + Math.sin(T * 1.7) * 0.2, h.z + Math.cos(T * 1.1) * 0.6); b.mesh.rotation.y += dt * 3; break;
        case 'rider': b.pos.set(h.x + Math.sin(T * 0.3) * 0.2, h.y + b.baseY + Math.abs(Math.sin(T * 2)) * 0.05, h.z); break;
      }
    }
    b.mesh.position.copy(b.pos); const s = clamp(b.fade, 0.01, 1); b.mesh.scale.setScalar(s * (b.cls === 'swarm' ? 1 : 1));
    if (w) { const f = b.st === 'flee' ? 30 : ['flutter', 'glow'].includes(b.cls) ? 14 : 0; for (const x of w.children) x.rotation.z = Math.sin(b.t * f) * 0.7 * (x.name === 'wingL' ? -1 : 1); }
    if (b.cls !== 'swarm') { const nx = b.pos.x - (b.px ?? b.pos.x), nz = b.pos.z - (b.pz ?? b.pos.z); if (Math.abs(nx) + Math.abs(nz) > 1e-4) b.mesh.rotation.y = Math.atan2(nx, nz); b.px = b.pos.x; b.pz = b.pos.z; }
  }
  function netStep(dt, p, inp) {
    if (A.cool > 0) { A.cool -= dt; return; }
    const atk = inp?.attack; if (!atk?.pressed || H.nearBlocks()) return;
    atk.pressed = false; A.cool = 0.45; A.swingT = 0.3;
    fwd(p, _w); H.sfx('swing', { pitch: 1.2 });
    const reach = 2.0; let got = null, gd = 99;
    for (const c of H.things.bugs || []) for (const b of c.live) {
      if (b.hidden || b.st === 'flee' || b.dead) continue;
      const dx = b.pos.x - p.pos.x, dz = b.pos.z - p.pos.z, dy = b.pos.y - p.pos.y; const d = Math.hypot(dx, dz);
      if (d > reach || dy < -0.6 || dy > 2.4) continue; if (d > 0.4 && (dx * _w.x + dz * _w.z) / d < 0.25) continue;
      if (b.cls === 'hopper' && !b.crouch && b.pos.y - b.home.y > 0.3 && rand() < 0.5) continue; // mid-hop: may slip past
      if (d < gd) { gd = d; got = { c, b }; }
    }
    H.fx('ring', _v.set(p.pos.x + _w.x * 1.2, p.pos.y + 1, p.pos.z + _w.z * 1.2), { size: 1.4 });
    if (!got) {
      // a miss startles nearby bugs; a swarm comes after you for a moment
      for (const c of H.things.bugs || []) for (const b of c.live) if (!b.hidden && b.st !== 'flee' && Math.hypot(b.pos.x - p.pos.x, b.pos.z - p.pos.z) < 3) { if (rand() < 0.6) { b.st = 'flee'; b.t = 0; b.fdir = Math.atan2(b.pos.x - p.pos.x, b.pos.z - p.pos.z); } }
      return;
    }
    got.b.st = 'caught'; H.fx('sparkle', got.b.pos.clone(), { count: 8 }); H.gotCatch(got.b.info.id, 0, 'bug');
  }

  // ================================================================== digging
  H.factories.dig = (ent) => {
    const c = {
      cracks: [], holes: [],
      area() { const s = ent.scale || { x: 1, z: 1 }; return { W: num(ent, 'w', 8, 2, 32) * s.x, D: num(ent, 'd', 6, 2, 32) * s.z }; },
      contains(x, z) { const { W, D } = c.area(); const dx = x - ent.pos.x, dz = z - ent.pos.z; const cs = Math.cos(-ent.yaw), sn = Math.sin(-ent.yaw); const lx = dx * cs + dz * sn, lz = -dx * sn + dz * cs; return Math.abs(lx) <= W / 2 && Math.abs(lz) <= D / 2; },
      key: () => String(ent.part?.props?.name || ent.part?.id || 'field') + '@' + ent.pos.x.toFixed(0) + ',' + ent.pos.z.toFixed(0),
      refill() {
        for (const k of c.cracks) unscene(k.mesh); for (const h of c.holes) unscene(h); c.cracks.length = 0; c.holes.length = 0;
        const key = c.key(); const dug = H.home.cracks[key]?.day === H.day ? H.home.cracks[key].dug : []; const rnd = seeded(key + '|' + H.day);
        const n = Math.round(num(ent, 'cracks', 3, 1, 12)); const { W, D } = c.area();
        for (let i = 0; i < n; i++) {
          const lx = (rnd() - 0.5) * (W - 1), lz = (rnd() - 0.5) * (D - 1); const cs = Math.cos(ent.yaw), sn = Math.sin(ent.yaw);
          const x = ent.pos.x + lx * cs + lz * sn, z = ent.pos.z - lx * sn + lz * cs;
          if (dug.includes(i)) continue;
          const pool = poolFrom(ent, FINDS, () => true); const pick = pickWeighted(rnd, pool, (f) => (f.group === 'fossil' ? 4 : f.group === 'relic' ? 1.2 : 1.6) / (H.home.rec[f.id]?.n ? 2 : 1));
          const m = scene(crackMesh(kit)); m.position.set(x, ent.pos.y + 0.03, z); m.rotation.y = rnd() * 6.28;
          c.cracks.push({ i, x, z, find: pick?.id, mesh: m });
        }
      },
      dig(x, z) {
        let best = null, bd = 1.4 * 1.4; for (const k of c.cracks) { const d = (k.x - x) ** 2 + (k.z - z) ** 2; if (d < bd) { bd = d; best = k; } }
        const hole = scene(holeMesh(kit)); hole.position.set(best ? best.x : x, ent.pos.y + 0.02, best ? best.z : z); c.holes.push(hole);
        H.fx('dust', hole.position.clone(), { count: 14 }); H.sfx('pound', { pitch: 1.4, volume: 0.5 });
        if (best) {
          unscene(best.mesh); c.cracks.splice(c.cracks.indexOf(best), 1);
          const key = c.key(); const rec = H.home.cracks[key]?.day === H.day ? H.home.cracks[key] : (H.home.cracks[key] = { day: H.day, dug: [] }); rec.dug.push(best.i);
          if (best.lost) { H.village?.foundLost?.(best.lost); return true; }
          const f = itemInfo(best.find);
          if (f?.id === SPARK_POUCH) { const n = 50 + Math.floor(rand() * 10) * 50; H.addSparks(n, 'dig'); H.hud?.catchCard({ id: f.id, name: f.name, kind: 'find', fact: `+${n} sparks!` }); H.sfx('coin'); return true; }
          const m = scene(findMesh(kit, f)); m.position.copy(hole.position); let t = 0; const up = { tick(dt) { t += dt; m.position.y = hole.position.y + Math.min(1, t * 2) * 1.2; m.rotation.y += dt * 4; if (t > 0.8) { unscene(m); return false; } return true; } }; A.anims.push(up);
          H.gotCatch(f.id, 0, 'find'); return true;
        }
        if (rand() < 0.35) { const g = rand() < 0.5 ? 'good_clay' : 'good_worm'; H.bag.add(g, 1); H.toast(`Found ${H.nameOf(g)}`); }
        return false;
      },
      dispose() { for (const k of c.cracks) unscene(k.mesh); for (const h of c.holes) unscene(h); },
    };
    H.onStart.push(() => c.refill()); H.onDay.push(() => c.refill());
    return c;
  };
  A.anims = [];
  function shovelStep(dt, p, inp) {
    if (A.cool > 0) { A.cool -= dt; return; }
    const atk = inp?.attack; if (!atk?.pressed || H.nearBlocks()) return; atk.pressed = false; A.cool = 0.55;
    fwd(p, _w); const x = p.pos.x + _w.x * 0.9, z = p.pos.z + _w.z * 0.9;
    for (const c of H.things.dig || []) if (c.contains(x, z)) { c.dig(x, z); return; }
    // tilling a garden tile with the shovel clears it
    H.toast('Dig in a dig field (look for star cracks)'); H.fx('dust', _v.set(x, p.pos.y, z), { count: 4 });
  }

  // ================================================================== gardening
  // Beds in neighbouring rooms grow while their meshes are unloaded.
  // Use the same seed for a bed at dawn regardless of the player's location.
  function growBed(tiles, cols, key, rain, extraDay) {
    const roll = seeded(key + '|' + H.day);
    for (const [i, tile] of tiles.entries()) {
      const crop = CROPS.find(cr => cr.id === tile[0]);
      if (crop && tile[1] < crop.days && (tile[2] || rain || crop.soil === 'sand' || extraDay)) {
        const near = [i-cols, i+cols, i%cols ? i-1 : -1, (i+1)%cols ? i+1 : -1];
        const clover = near.some(n => tiles[n]?.[0] === 'crop_honey_clover');
        tile[1] += 1 + (clover && roll() < 0.5 ? 1 : 0);
        if (tile[1] >= crop.days && /Pumpkin/.test(crop.name) && roll() < 0.125) tile[3] = 1;
      }
      if (!extraDay) tile[2] = 0;
    }
  }
  H.onDay.push(() => {
    const rain = ['rain','storm'].includes(H.todayWeather());
    for (const [key, tiles] of Object.entries(H.home.garden)) {
      if (Array.isArray(tiles)) growBed(tiles,H.home.bedCols?.[key] || tiles.length,key,rain,false);
    }
    for (const bed of H.list('garden')) bed.refresh();
  });
  H.factories.garden = (ent) => {
    const { cols, rows } = bedDims(ent.part);
    const key = String(P(ent).name || 'bed') + '@' + ent.pos.x.toFixed(0) + ',' + ent.pos.z.toFixed(0);
    // Pollination is a perk of a live harvest, never an unattended daily
    // deposit. One receipt per saved bed prevents repeated claims if two
    // boxes overlap or if a grow action ripens a regrowing crop again.
    const receipt='hive|'+key;
    function pollinated(k){
      if(H.home.daily[receipt]===H.day||!ent.alive||ent.inactive)return false;
      const at=c.tilePos(k);
      for(const hive of H.things.furniture||[]){
        const e=hive.ent;
        if(hive.f.id!=='clover_beehive'||!e?.alive||e.inactive)continue;
        const r=num(e,'pollinationRadius',4,0,20);
        if(!r||Math.abs(e.pos.y-at.y)>1.5||Math.hypot(e.pos.x-at.x,e.pos.z-at.z)>r)continue;
        if(H.decor.roomAt(at)===H.decor.roomAt(e.pos))return true;
      }
      return false;
    }
    const c = {
      cols, rows, key, meshes: [],
      tiles() { let t = H.home.garden[key]; if (!Array.isArray(t) || t.length !== cols * rows) { t = H.home.garden[key] = Array.from({ length: cols * rows }, () => ['', 0, 0, 0, 0]); const pre = P(ent).crop; if (pre && CROPS.find((x) => x.id === pre || x.name === pre)) { const cr = CROPS.find((x) => x.id === pre || x.name === pre); for (const tt of t) { tt[0] = cr.id; tt[1] = Math.max(0, cr.days - 1); } } } return t; },
      tileAt(x, z) { const dx = x - ent.pos.x, dz = z - ent.pos.z; const cs = Math.cos(-ent.yaw), sn = Math.sin(-ent.yaw); const lx = dx * cs + dz * sn, lz = -dx * sn + dz * cs; const s = ent.scale?.x || 1; const i = Math.floor(lx / s + cols / 2), j = Math.floor(lz / s + rows / 2); return i >= 0 && i < cols && j >= 0 && j < rows ? j * cols + i : -1; },
      tilePos(k, out = new THREE.Vector3()) { const i = k % cols, j = Math.floor(k / cols); const s = ent.scale?.x || 1; const lx = (-cols / 2 + i + 0.5) * s, lz = (-rows / 2 + j + 0.5) * s; const cs = Math.cos(ent.yaw), sn = Math.sin(ent.yaw); return out.set(ent.pos.x + lx * cs + lz * sn, ent.pos.y + 0.24 * (ent.scale?.y || 1), ent.pos.z - lx * sn + lz * cs); },
      stage(t) { const cr = CROPS.find((x) => x.id === t[0]); if (!cr) return -1; if (t[1] >= cr.days) return 3; return t[1] <= 0 ? 0 : t[1] < cr.days / 2 ? 1 : 2; },
      refresh() {
        for (const m of c.meshes) unscene(m); c.meshes.length = 0; const T = c.tiles();
        T.forEach((t, k) => { if (!t[0]) return; const cr = CROPS.find((x) => x.id === t[0]); if (!cr) return; const m = scene(cropMesh(kit, cr, c.stage(t), { giant: !!t[3] })); c.tilePos(k, m.position); m.scale.multiplyScalar(ent.scale?.x || 1); m.rotation.y = k * 1.3; if (t[2]) { const wet = kit.cyl(0.42, 0.42, 0.01, kit.mat(0x3a2410, { transparent: true, opacity: 0.5 }), 16); wet.castShadow = false; m.add(wet); } c.meshes.push(m); });
      },
      grow(byRain, extraDay) {
        growBed(c.tiles(), cols, key, byRain, extraDay);
        c.refresh();
      },
      plant(k, seedId) { const T = c.tiles(); const cr = CROPS.find((x) => x.seedId === seedId); if (!cr || T[k][0] || !H.bag.take(seedId, 1)) return false; T[k] = [cr.id, 0, H.weatherKind === 'rain' ? 1 : 0, 0, 0]; H.sfx('pickup', { pitch: 1.4 }); H.fx('dust', c.tilePos(k), { count: 5 }); c.refresh(); H.commit(); return true; },
      harvest(k) {
        const T = c.tiles(); const t = T[k]; const cr = CROPS.find((x) => x.id === t[0]); if (!cr || c.stage(t) < 3) return false;
        if(!ent.alive||ent.inactive)return false;
        const extra=pollinated(k)?1:0;
        const n=(cr.yield[0]+Math.floor(rand()*(cr.yield[1]-cr.yield[0]+1)))*(t[3]?3:1)+extra;
        // Complete the pick before invoking bag and rule callbacks.
        if(extra)H.home.daily[receipt]=H.day;
        if (cr.regrow) { t[1] = cr.days - cr.regrow; t[4]++; } else T[k] = ['', 0, 0, 0, 0];
        H.bag.add(cr.id, n); H.stat('harvested', n); H.record(cr.id, 0); H.rule('harvested', { crop: cr.id, n }); H.emit('homeHarvest', { id: cr.id, n });
        if (cr.name === 'Cotton Puff') H.bag.add('good_cloth', 1);
        H.sfx('pickup');H.fx('leaf',c.tilePos(k),{count:10});
        if(extra)H.fx('sparkle',c.tilePos(k),{count:4,color:0xffcd40});
        const fact=extra?'Hive bonus +1 • '+cr.special:cr.special;
        H.hud?.catchCard({id:cr.id,name:(n>1?n+' × ':'')+cr.name,kind:'crop',fact,isNew:(H.home.rec[cr.id]?.n||0)<=1});
        // a fruit tree shake sometimes drops a bug
        if (cr.tree && rand() < 0.2) { const b = BUGS.filter((x) => x.host === 'tree')[Math.floor(rand() * 6)]; if (b) H.gotCatch(b.id, 0, 'bug'); }
        c.refresh(); H.village?.checkRequests?.(); H.commit(); return true;
      },
      water(k) { const T = c.tiles(); if (!T[k] || !T[k][0] || T[k][2]) return false; T[k][2] = 1; return true; },
      interact: {
        range: 2.6, priority: 0.3,
        pos: () => { const p = player(); const k = p ? c.tileAt(p.pos.x + Math.sin(p.yaw) * 0.6, p.pos.z + Math.cos(p.yaw) * 0.6) : -1; return k >= 0 ? c.tilePos(k, _w.clone()) : ent.pos; },
        when: () => { const p = player(); return !!p && c.tileAt(p.pos.x + Math.sin(p.yaw) * 0.6, p.pos.z + Math.cos(p.yaw) * 0.6) >= 0; },
        label: () => {
          const p=player();if(!p)return 'Garden';
          const k=c.tileAt(p.pos.x+Math.sin(p.yaw)*.6,p.pos.z+Math.cos(p.yaw)*.6),t=c.tiles()[k];
          if(!t)return 'Garden';
          if(!t[0])return 'Plant';
          const cr=CROPS.find(x=>x.id===t[0]);if(!cr)return 'Garden';
          const extra=pollinated(k)?' • hive +1':'';
          if(c.stage(t)>=3)return 'Harvest '+cr.name+extra;
          const left=Math.max(0,cr.days-t[1]);
          return cr.name+' · '+left+(left===1?' day':' days')+' to go'+(t[2]?' (watered)':'')+extra;
        },
        act: () => { const p = player(); const k = c.tileAt(p.pos.x + Math.sin(p.yaw) * 0.6, p.pos.z + Math.cos(p.yaw) * 0.6); const t = c.tiles()[k]; if (!t) return; if (!t[0]) { H.panels?.seedPicker?.((seed) => c.plant(k, seed)); return; } if (c.stage(t) >= 3) c.harvest(k); else H.toast(t[2] ? 'Growing nicely. Come back tomorrow' : 'Thirsty! Water it with the watering can'); },
      },
      dispose() { for (const m of c.meshes) unscene(m); },
    };
    (H.home.bedCols ||= {})[key] = cols;
    H.onStart.push(() => c.refresh());
    return c;
  };
  function canStep(dt, p, inp) {
    if (A.cool > 0) { A.cool -= dt; return; }
    const atk = inp?.attack; if (!atk?.pressed || H.nearBlocks()) return; atk.pressed = false; A.cool = 0.4;
    fwd(p, _w); let n = 0;
    let extra=0;
    for(const c of H.things.garden||[]){
      if(c.ent?.inactive||c.ent?.alive===false)continue;
      const seen=new Set();
      for(const [ox,oz] of [[0,.8],[.5,.8],[-.5,.8],[0,1.4]]){
        const x=p.pos.x+_w.x*oz+_w.z*ox,z=p.pos.z+_w.z*oz-_w.x*ox;
        const k=c.tileAt(x,z);
        if(k<0||seen.has(k))continue;
        seen.add(k);
        if(c.water(k))n++;
      }
      if(!seen.size)continue;
      // A rain-chain charge adds the neighbouring tiles of the frontmost
      // patch. Save the charge when a regular sweep already covered them.
      if(H.home.rainCan){
        const k=seen.values().next().value,x=k%c.cols,z=Math.floor(k/c.cols);
        for(let j=Math.max(0,z-1);j<=Math.min(c.rows-1,z+1);j++){
          for(let i=Math.max(0,x-1);i<=Math.min(c.cols-1,x+1);i++){
            if(c.water(j*c.cols+i))extra++;
          }
        }
        if(extra){H.home.rainCan=0;n+=extra;}
      }
      c.refresh();
    }
    H.fx('splash', _v.set(p.pos.x + _w.x * 1, p.pos.y + 0.4, p.pos.z + _w.z * 1), { count: 10 }); H.sfx('splash', { pitch: 1.6, volume: 0.4 });
    if(n){H.toast((n>1?'Watered '+n+' plants':'Watered')+(extra?' • Rainwater used':''));H.commit();}
  }

  // ================================================================== per-substep driver
  A.update = (dt) => {
    for (let i = A.anims.length - 1; i >= 0; i--) if (!A.anims[i].tick(dt)) A.anims.splice(i, 1);
    if (!H.started) return;
    const p = player(); const inp = ctx.input; const t = tool();
    if (A.fish && (t !== 'rod' || !p)) endFishing(null);
    if (!p || H.panelOpen || H.decor?.active) return;
    if (t === 'rod') fishingStep(dt, p, inp); else if (t === 'net') netStep(dt, p, inp); else if (t === 'shovel') shovelStep(dt, p, inp); else if (t === 'can') canStep(dt, p, inp);
  };
  A.cancel = () => { if (A.fish) endFishing(null); };
  A.dispose = () => { endFishing(null); };
  return A;
}
