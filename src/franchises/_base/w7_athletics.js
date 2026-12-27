// Wave 7 content (W7-08 'athletics'): a ten-event decathlon and bat-and-base (systems/athletics.js has the rules).
//  Events: ath_sprint_lane, ath_hurdle_lane (spawns champ_hurdle), ath_relay_lane (Shuttle Relay, champ_sprint_strip pads),
//    ath_swim_lane, ath_long_jump, ath_high_jump, ath_vault_pit (Trampoline Vault), ath_javelin_runway (gear_champ_javelin_thrower),
//    ath_shot_circle (champ_shot_put), ath_archery_range (champ_archery_bow). Each one alone gives a medal + points + a saved best.
//  decathlon_controller  podium: step on its pad to run every nearby event in order, with a beacon, medal table and total.
//  Bat-and-base: base_plate (home / first / second / third), bnb_pitcher, bnb_fielder (position), bnb_controller (scoreboard:
//    innings, skill, fence), bnb_diamond_field (painted field). Missing plates / fielders / ball are spawned by the controller.
//  Showcase: export athleticsShowcase (Decathlon Stadium: every event, the medal podium and a bat-and-base diamond).
import * as THREE from 'three';
import { box, cyl, waterVolume } from '../../collision/shapes.js';
import { digitsMesh } from '../../systems/match.js';
import {
  RunStation, LongJumpStation, BarStation, JavelinStation, ShotStation, ArcheryStation, DecathlonController, BasePlate, BnbController, BnbFielder,
  fielderMesh, laneLen, LJ, JAV, SHOT, ARCH, BAR, BNB, ROLES, ROLE_SPOT, ROLE_LABEL, EVENT_INFO,
} from '../../systems/athletics.js';

const C = { track: 0xd8553f, trackDk: 0xb8432f, chalk: 0xffffff, sand: 0xf1d28a, grass: 0x6fcf5a, grassDk: 0x5bb84a, dirt: 0xc98a4b, gold: 0xffd23f, silver: 0xd7dde8, bronze: 0xd98a4e, navy: 0x2a3252, blue: 0x2f6fe6, water: 0x2fa8f0, tile: 0xe8f6ff, mat: 0x3d7bff, wood: 0xb57a43, black: 0x1c2033, red: 0xff4d4d, green: 0x52d06a, steel: 0xb8c0d8 };
const ORDER = { type: 'number', label: 'Decathlon order (0 = classic)', default: 0, min: 0, max: 20, step: 1 };
const noShadow = (o) => { o.traverse?.((m) => { if (m.isMesh) m.castShadow = false; }); return o; };
const at = (o, x, y, z, ry = 0) => { o.position.set(x, y, z); if (ry) o.rotation.y = ry; return o; };
const safeMesh = (id, fn) => (part, kit) => { try { return fn(part, kit); } catch (e) { console.error('[' + id + ']', e); return kit.box(2, 0.5, 2, 0xff00ff); } };
function line(kit, g, w, d, x, z, y = 0.125, c = C.chalk) { g.add(noShadow(at(kit.box(w, 0.012, d, c), x, y, z))); }
function lamp(kit, c) { const m = kit.sphere(0.11, c, { emissive: c }); m.castShadow = false; return m; }
function startLights(kit, x, z) {
  const g = kit.group(); const post = kit.cyl(0.05, 0.05, 1.5, C.navy, 8); g.add(post);
  const head = kit.roundedBox(0.3, 0.8, 0.2, 0.06, C.black); head.position.y = 1.4; g.add(head);
  const lights = [];
  [C.red, C.gold, C.green].forEach((c, i) => { const l = lamp(kit, c); l.position.set(0, 2.0 - i * 0.25, -0.1); l.visible = false; g.add(l); lights.push(l); });
  return { g: at(g, x, 0, z), lights };
}
function flagMarker(kit) { const g = kit.group(); g.add(kit.cyl(0.03, 0.03, 1.1, C.chalk, 6)); const f = kit.box(0.4, 0.26, 0.02, C.gold); f.position.set(0.2, 0.8, 0); g.add(f); const b = kit.cyl(0.14, 0.14, 0.04, C.gold, 12); g.add(b); g.visible = false; return noShadow(g); }
function checker(kit, g, w, z, y, n = 8) { for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) g.add(noShadow(at(kit.box(w / n, 0.013, 0.2, (i + j) % 2 ? C.black : C.chalk), -w / 2 + (i + 0.5) * (w / n), y, z - 0.1 + j * 0.2))); }

// ------------------------------------------------------------------ lanes (sprint / hurdles / relay)
function laneMesh(part, kit, kind) {
  const L = laneLen(part, kind === 'relay' ? 20 : 40), z0 = -L / 2, z1 = L / 2, W = 2.4, g = kit.group(), refs = {};
  g.add(at(kit.box(W, 0.12, L + 5, C.track), 0, 0, -0.5));
  for (const sx of [-1, 1]) line(kit, g, 0.07, L + 5, sx * (W / 2 - 0.05), -0.5);
  line(kit, g, W, 0.1, 0, z0); checker(kit, g, W, z1, 0.126);
  for (let d = 10; d < L; d += 10) for (const sx of [-1, 1]) line(kit, g, 0.3, 0.06, sx * (W / 2 - 0.25), z0 + d);
  // starting blocks
  for (const sx of [-0.18, 0.18]) { const b = kit.wedge(0.16, 0.22, 0.3, C.steel); at(b, sx, 0.12, z0 - 0.75 + (sx > 0 ? 0.25 : 0)); g.add(b); }
  const sl = startLights(kit, W / 2 + 0.5, z0 - 0.4); g.add(sl.g); refs.lights = sl.lights;
  // finish posts + banner
  for (const sx of [-1, 1]) g.add(at(kit.cyl(0.07, 0.07, 2.6, C.chalk, 8), sx * (W / 2 + 0.3), 0, z1));
  const ban = kit.box(W + 0.7, 0.4, 0.06, C.black); ban.position.set(0, 2.3, z1); g.add(ban);
  for (let i = 0; i < 8; i++) g.add(noShadow(at(kit.box((W + 0.6) / 8, 0.18, 0.07, i % 2 ? C.chalk : C.black), -(W + 0.6) / 2 + (i + 0.5) * ((W + 0.6) / 8), 2.4, z1)));
  if (kind === 'hurdles') { const n = Math.max(1, Math.min(12, Math.round(+part.props?.hurdles || 6))), a = z0 + L * 0.18, b = z1 - L * 0.12; for (let i = 0; i < n; i++) { const z = n > 1 ? a + (b - a) * (i / (n - 1)) : (a + b) / 2; for (const sx of [-1, 1]) line(kit, g, 0.22, 0.22, sx * (W / 2 - 0.2), z, 0.126, C.gold); } }
  if (kind === 'relay') {
    for (const z of [z0 + 0.6, z1 - 0.6]) for (let i = 0; i < 3; i++) line(kit, g, W - 0.2, 0.08, 0, z + (i - 1) * 0.35, 0.126, C.gold);
    const bt = kit.group(); const rod = kit.cyl(0.06, 0.06, 0.5, C.gold, 10, { emissive: 0x806000 }); rod.rotation.z = 0.5; rod.position.y = 0.95; bt.add(rod);
    const ring = kit.torus(0.42, 0.04, C.gold, { emissive: 0x806000 }); ring.rotation.x = Math.PI / 2; ring.position.y = 0.2; bt.add(ring);
    noShadow(bt); bt.position.set(0, 0.12, z1 - 0.6); g.add(bt); refs.baton = bt;
  }
  g.userData.refs = refs; return g;
}
const laneCols = (kind) => (part) => { const L = laneLen(part, kind === 'relay' ? 20 : 40); return [box(2.4, 0.12, L + 5, [0, 0, -0.5]),box(.1,2.2,.1,[1.7,0,-L/2-.4]),...[-1.5,1.5].map(x=>box(.14,2.6,.14,[x,0,L/2]))]; };
const laneProps = (kind) => ({
  length: { type: 'number', label: 'Lane length (m)', default: kind === 'relay' ? 20 : 40, min: 10, max: 120, step: 5 },
  ...(kind === 'hurdles' ? { hurdles: { type: 'number', label: 'Hurdles', default: 6, min: 1, max: 12, step: 1 } } : {}),
  ...(kind === 'relay' ? { legs: { type: 'number', label: 'Legs (there and back = 2)', default: 4, min: 2, max: 8, step: 1 }, boostPads: { type: 'bool', label: 'Sprint Strip boost pads', default: true } } : {}),
  order: ORDER,
});
const sprintLane = {
  id: 'ath_sprint_lane', category: 'sports', label: 'Sprint Lane', tags: ['athletics', 'decathlon', 'sprint', 'race', 'track', 'timer', 'medal'],
  description: 'Timed dash: stand in the blocks, wait for GO (leaving early is a FALSE START), run through the finish. Medal + best time. Runs toward +Z.',
  size: [2.4, 0.12, 45], scaleMode: 'none', measures: { z: 'length' }, props: laneProps('sprint'),
  buildMesh: safeMesh('ath_sprint_lane', (p, k) => laneMesh(p, k, 'sprint')), colliders: laneCols('sprint'), create: (p, ctx) => new RunStation(p, ctx, 'sprint'),
};
const hurdleLane = {
  id: 'ath_hurdle_lane', category: 'sports', label: 'Hurdle Lane', tags: ['athletics', 'decathlon', 'hurdles', 'race', 'track', 'jump', 'medal'],
  description: 'A sprint lane with Track Hurdles (spawned on play). Each hurdle you knock over adds 0.3 s. Runs toward +Z.',
  size: [2.4, 0.12, 45], scaleMode: 'none', measures: { z: 'length' }, props: laneProps('hurdles'),
  buildMesh: safeMesh('ath_hurdle_lane', (p, k) => laneMesh(p, k, 'hurdles')), colliders: laneCols('hurdles'), create: (p, ctx) => new RunStation(p, ctx, 'hurdles'),
};
const relayLane = {
  id: 'ath_relay_lane', category: 'sports', label: 'Shuttle Relay Lane', tags: ['athletics', 'decathlon', 'relay', 'baton', 'shuttle', 'race', 'medal'],
  description: 'Shuttle Relay: on GO grab the glowing baton at the far end, bring it back, and repeat for every leg. Sprint Strips boost each way.',
  size: [2.4, 0.12, 25], scaleMode: 'none', measures: { z: 'length' }, props: laneProps('relay'),
  buildMesh: safeMesh('ath_relay_lane', (p, k) => laneMesh(p, k, 'relay')), colliders: laneCols('relay'), create: (p, ctx) => new RunStation(p, ctx, 'relay'),
};

// ------------------------------------------------------------------ swim lane (pool)
function poolMesh(part, kit) {
  const L = laneLen(part, 25), z0 = -L / 2, z1 = L / 2, g = kit.group(), refs = {};
  g.add(at(kit.box(3.36, 0.2, L + 0.36, C.tile), 0, 0, 0));
  for (const sx of [-1, 1]) g.add(at(kit.roundedBox(0.2, 1.6, L + 0.4, 0.04, C.chalk), sx * 1.6, 0, 0));
  g.add(at(kit.roundedBox(3.4, 1.6, 0.2, 0.04, C.chalk), 0, 0, z1 + 0.1));
  const deck = kit.roundedBox(3.38, 1.62, 2.6, 0.06, 0xdfe6f2); g.add(at(deck, 0, 0, z0 - 1.3));
  const blk = kit.wedge(1, 0.25, 0.7, C.navy); g.add(at(blk, 0, 1.6, z0 - 0.4));
  const water = kit.box(3.0, 1.25, L, C.water, { transparent: true, opacity: 0.55 }); water.position.y = 0.2; noShadow(water); g.add(water);
  const lane = kit.box(0.2, 0.01, L - 1, C.navy); lane.position.y = 0.21; g.add(lane);
  const tpad = kit.box(1.6, 0.8, 0.05, C.gold, { emissive: 0x6a5000 }); tpad.position.set(0, 0.6, z1 - 0.03); g.add(tpad);
  for (const x of [-1.45, 1.45]) { const n = Math.floor(L / 0.45); for (let i = 0; i < n; i++) g.add(noShadow(at(kit.sphere(0.07, i % 6 < 3 ? C.track : C.chalk), x, 1.32, z0 + 0.2 + i * 0.45))); }
  const sl = startLights(kit, 1.9, z0 - 2); sl.g.position.y = 1.6; g.add(sl.g); refs.lights = sl.lights;
  g.userData.refs = refs; return g;
}
const swimLane = {
  id: 'ath_swim_lane', category: 'sports', label: 'Swim Lane', tags: ['athletics', 'decathlon', 'swim', 'pool', 'water', 'race', 'medal'],
  description: 'A pool lane with a start deck: stand on the deck, dive in on GO and touch the golden pad on the far wall. Swims toward +Z.',
  size: [3.4, 1.6, 30], scaleMode: 'none', props: { length: { type: 'number', label: 'Pool length (m)', default: 25, min: 10, max: 60, step: 5 }, order: ORDER },
  buildMesh: safeMesh('ath_swim_lane', poolMesh),
  colliders: (part) => { const L = laneLen(part, 25); return [box(3.4, 0.2, L + 0.4), box(0.2, 1.6, L + 0.4, [-1.6, 0, 0]), box(0.2, 1.6, L + 0.4, [1.6, 0, 0]), box(3.4, 1.6, 0.2, [0, 0, L / 2 + 0.1]), box(3.4, 1.6, 2.6, [0, 0, -L / 2 - 1.3]), waterVolume(3.0, 1.25, L, [0, 0.2, 0])]; },
  create: (p, ctx) => new RunStation(p, ctx, 'swim'),
};

// ------------------------------------------------------------------ long jump
function longJumpMesh(part, kit) {
  const g = kit.group(), o = LJ.off, refs = {};
  g.add(at(kit.box(1.6, 0.12, LJ.runway, C.track), 0, 0, o - LJ.runway / 2));
  for (const sx of [-1, 1]) line(kit, g, 0.06, LJ.runway, sx * 0.75, o - LJ.runway / 2);
  g.add(at(kit.box(1.4, 0.13, LJ.board + 0.01, C.chalk), 0, 0, o - LJ.board / 2 + 0.005));
  g.add(at(kit.box(1.4, 0.135, 0.05, C.black), 0, 0, o - 0.03));
  g.add(at(kit.box(3.6, 0.1, LJ.pit + 0.4, C.wood), 0, 0, o + 0.2 + LJ.pit / 2));
  g.add(at(kit.box(3.3, 0.105, LJ.pit - 0.04, C.sand), 0, 0, o + 0.4 + LJ.pit / 2));
  for (let d = 2; d <= LJ.pit; d++) for (const sx of [-1, 1]) { const big = d % 2 === 0; g.add(noShadow(at(kit.box(big ? 0.35 : 0.2, big ? 0.3 : 0.15, 0.05, big ? C.gold : C.chalk), sx * 1.95, 0, o + d))); }
  for (const d of [4, 6, 8, 10]) { const n = digitsMesh(kit, d, C.chalk, 0.4); n.position.set(-2.5, 0.02, o + d); n.rotation.set(-Math.PI / 2, 0, Math.PI); g.add(noShadow(n)); }
  const m = flagMarker(kit); m.position.set(0, 0.1, o + 5); g.add(m); refs.marker = m;
  g.userData.refs = refs; return g;
}
const longJump = {
  id: 'ath_long_jump', category: 'sports', label: 'Long Jump Pit', tags: ['athletics', 'decathlon', 'long jump', 'jump', 'sand', 'board', 'medal'],
  description: 'Runway, take-off board and sand pit. Distance is measured from the board\'s front edge; taking off past it is a FOUL. Three jumps, best counts. Crouch + jump at speed = long jump.',
  size: [3.6, 0.12, 36.4], scaleMode: 'none', props: { order: ORDER },
  buildMesh: safeMesh('ath_long_jump', longJumpMesh),
  colliders: () => [box(1.6, 0.12, LJ.runway, [0, 0, LJ.off - LJ.runway / 2]), box(3.6, 0.1, LJ.pit + 0.4, [0, 0, LJ.off + 0.2 + LJ.pit / 2])],
  create: (p, ctx) => new LongJumpStation(p, ctx),
};

// ------------------------------------------------------------------ high jump / trampoline vault
function barMesh(part, kit, vault) {
  const g = kit.group(), refs = {}, H = vault ? 12 : 5.5, h0 = Math.max(0.5, +part.props?.startHeight || (vault ? 3 : 1)), px = BAR.half + 0.2;
  // apron
  const apron = kit.box(7, 0.012, 10, vault ? 0xf3b27a : 0xf0a070); apron.position.set(0, 0.005, -5); noShadow(apron); g.add(apron);
  for (const sx of [-1, 1]) {
    g.add(at(kit.cyl(0.28, 0.32, 0.12, C.navy, 14), sx * px, 0, 0));
    g.add(at(kit.cyl(0.06, 0.06, H, C.steel, 8), sx * px, 0, 0));
    for (let y = 1; y < H; y += 1) g.add(noShadow(at(kit.box(0.18, 0.03, 0.03, y % 2 ? C.chalk : C.gold), sx * px - sx * 0.1, y, -0.07)));
  }
  const bar = kit.group(); for (let i = 0; i < 8; i++) bar.add(at(kit.box((BAR.half * 2) / 8, 0.07, 0.07, i % 2 ? C.chalk : C.track), -BAR.half + (i + 0.5) * ((BAR.half * 2) / 8), 0, 0));
  bar.position.y = h0; g.add(bar); refs.bar = bar;
  refs.pegs = [-1, 1].map((sx) => { const pg = kit.box(0.14, 0.06, 0.1, C.gold); pg.position.set(sx * (px - 0.1), h0 - 0.12, 0); g.add(pg); return pg; });
  const mz = vault ? 3.3 : 2.6, md = vault ? 5 : 4;
  g.add(at(kit.roundedBox(5.2, 0.6, md, 0.12, C.mat), 0, 0, mz));
  g.add(at(kit.box(5.0, 0.02, md - 0.2, 0x5a95ff), 0, 0.6, mz));
  if (vault) {
    const pad = kit.group(); pad.add(kit.roundedBox(2.4, 0.16, 2.4, 0.06, C.navy));
    const top = kit.box(2.1, 0.06, 2.1, 0x7ad8ff, { emissive: 0x1a4a6a }); top.position.y = 0.34; pad.add(top);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const sp = kit.cyl(0.07, 0.07, 0.24, C.steel, 8); sp.position.set(sx * 0.9, 0.12, sz * 0.9); pad.add(sp); }
    pad.position.set(0, 0, -2.4); g.add(pad); refs.pad = pad;
    for (let i = 0; i < 3; i++) line(kit, g, 0.6, 0.12, 0, -4.5 - i * 0.8, 0.013, C.gold);
  }
  g.userData.refs = refs; return g;
}
const barProps = (vault) => ({
  startHeight: { type: 'number', label: 'Starting bar height (m)', default: vault ? 3 : 1, min: 0.5, max: 10, step: 0.25 },
  step: { type: 'number', label: 'Bar rise per clearance (m)', default: vault ? 0.75 : 0.25, min: 0.1, max: 2, step: 0.05 },
  order: ORDER,
});
const highJump = {
  id: 'ath_high_jump', category: 'sports', label: 'High Jump', tags: ['athletics', 'decathlon', 'high jump', 'bar', 'jump', 'medal'],
  description: 'Run at the bar from the -Z side and jump over it with your feet above the bar. Three tries per height; the bar rises after each clearance. Chain jumps for big air.',
  size: [5.2, 5.5, 8], scaleMode: 'none', props: barProps(false),
  buildMesh: safeMesh('ath_high_jump', (p, k) => barMesh(p, k, false)),
  colliders: () => [box(5.2, 0.6, 4, [0, 0, 2.6]), cyl(0.12, 5.5, [-(BAR.half + 0.2), 0, 0]), cyl(0.12, 5.5, [BAR.half + 0.2, 0, 0])],
  create: (p, ctx) => new BarStation(p, ctx, 'highjump'),
};
const vaultPit = {
  id: 'ath_vault_pit', category: 'sports', label: 'Trampoline Vault', tags: ['athletics', 'decathlon', 'vault', 'trampoline', 'bounce', 'bar', 'medal'],
  description: 'Bounce on the pad (each bounce in a row goes higher, hold jump for extra), then drift forward over the bar. Three tries per height.',
  size: [5.2, 12, 11], scaleMode: 'none', props: barProps(true),
  buildMesh: safeMesh('ath_vault_pit', (p, k) => barMesh(p, k, true)),
  // collider 0 MUST be the trampoline pad (BarStation.onContact checks it)
  colliders: () => [box(2.4, 0.4, 2.4, [0, 0, -2.4]), box(5.2, 0.6, 5, [0, 0, 3.3]), cyl(0.12, 12, [-(BAR.half + 0.2), 0, 0]), cyl(0.12, 12, [BAR.half + 0.2, 0, 0])],
  create: (p, ctx) => new BarStation(p, ctx, 'vault'),
};

// ------------------------------------------------------------------ javelin runway
function sectorLines(kit, g, ox, oz, ang, len, y = 0.012, w = 0.1) {
  for (const s of [-1, 1]) { const a = s * ang, b = kit.box(w, 0.012, len, C.chalk); b.position.set(ox + Math.sin(a) * len / 2, y, oz + Math.cos(a) * len / 2); b.rotation.y = a; noShadow(b); g.add(b); }
}
function arcLine(kit, g, r, ang, oz, y = 0.013, c = C.chalk) {
  const geo = new THREE.RingGeometry(r - 0.06, r + 0.06, 24, 1, Math.PI / 2 - ang, ang * 2); geo.rotateX(-Math.PI / 2); geo.scale(1, 1, -1);
  const m = kit.mesh(geo, c); m.position.set(0, y, oz); m.castShadow = false; m.receiveShadow = true; g.add(m);
}
function javelinMesh(part, kit) {
  const g = kit.group(), o = JAV.off, refs = {};
  g.add(at(kit.box(1.6, 0.12, JAV.runway + 0.6, C.track), 0, 0, o - JAV.runway / 2));
  for (const sx of [-1, 1]) line(kit, g, 0.06, JAV.runway, sx * 0.75, o - JAV.runway / 2);
  arcLine(kit, g, 1.2, 0.9, o - 1.2, 0.126);
  sectorLines(kit, g, 0, o, JAV.sector, 110);
  for (const d of [20, 40, 60, 80, 100]) {
    arcLine(kit, g, d, JAV.sector, o, 0.013, d % 40 ? C.chalk : C.gold);
    for (const s of [-1, 1]) { const x = s * (Math.tan(JAV.sector) * d + 1.4); const post = kit.cyl(0.06, 0.06, 1.4, C.chalk, 6); post.position.set(x, 0, o + d); g.add(post); const n = digitsMesh(kit, d, C.navy, 0.45); n.position.set(x, 1.5, o + d); n.rotation.y = Math.PI; g.add(n); const bd = kit.box(1.0, 0.6, 0.05, C.gold); bd.position.set(x, 1.4, o + d + 0.05); g.add(bd); }
  }
  const rack = kit.group(); for (let i = 0; i < 3; i++) { const j = kit.cyl(0.025, 0.025, 2.2, C.steel, 6); j.position.set(-0.15 + i * 0.15, 0, 0); j.rotation.z = 0.12; rack.add(j); const tip = kit.cone(0.04, 0.2, C.track, 6); tip.position.set(-0.15 + i * 0.15 - 0.27, 2.18, 0); rack.add(tip); }
  rack.add(at(kit.box(0.7, 0.08, 0.3, C.wood), 0, 0.7, 0)); rack.position.set(1.4, 0, o - JAV.runway + 2); g.add(rack);
  const m = flagMarker(kit); m.position.set(0, 0, o + 30); g.add(m); refs.marker = m;
  g.userData.refs = refs; return g;
}
const javelinRunway = {
  id: 'ath_javelin_runway', category: 'sports', label: 'Javelin Runway', tags: ['athletics', 'decathlon', 'javelin', 'throw', 'spear', 'medal'],
  description: 'Hands you the Javelin. Hold Attack to wind up, sprint, and release before the foul line; the landing is measured inside the 20 degree sector. Three throws, best counts. Sprint up the runway for extra distance. Needs ~110 m of open ground toward +Z.',
  size: [3, 0.12, 15], scaleMode: 'none', props: { order: ORDER },
  buildMesh: safeMesh('ath_javelin_runway', javelinMesh),
  colliders: () => [box(1.6, 0.12, JAV.runway + 0.6, [0, 0, JAV.off - JAV.runway / 2])],
  create: (p, ctx) => new JavelinStation(p, ctx),
};

// ------------------------------------------------------------------ shot put circle
function shotMesh(part, kit) {
  const g = kit.group(), refs = {};
  g.add(kit.cyl(SHOT.r + 0.25, SHOT.r + 0.25, 0.1, 0x9aa3b8, 32));
  g.add(at(kit.cyl(SHOT.r, SHOT.r, 0.105, 0x6f7891, 32), 0, 0, 0));
  const ring = kit.torus(SHOT.r + 0.02, 0.05, C.chalk); ring.rotation.x = Math.PI / 2; ring.position.y = 0.08; ring.scale.set(1, 1, 0.25); g.add(ring);
  const toe = new THREE.TorusGeometry(SHOT.r + 0.12, 0.1, 6, 16, 1.2); toe.rotateX(Math.PI / 2); toe.rotateY(Math.PI / 2 - 0.6 + Math.PI); const tm = kit.mesh(toe, C.chalk); tm.position.y = 0.12; tm.scale.set(1, 1, -1); g.add(tm);
  sectorLines(kit, g, 0, 0, SHOT.sector, 13);
  for (const d of [4, 6, 8, 10]) { arcLine(kit, g, d + SHOT.r, SHOT.sector, 0, 0.013, d === 8 ? C.gold : C.chalk); const n = digitsMesh(kit, d, C.chalk, 0.4); n.position.set(Math.sin(SHOT.sector) * (d + SHOT.r) + 0.6, 0.02, Math.cos(SHOT.sector) * (d + SHOT.r)); n.rotation.set(-Math.PI / 2, 0, Math.PI); g.add(noShadow(n)); }
  const stand = kit.group(); stand.add(kit.cyl(0.05, 0.05, 0.3, C.navy, 8)); const cup = kit.cyl(0.22, 0.14, 0.08, C.navy, 12); cup.position.y = 0.28; stand.add(cup); stand.position.set(0, 0, -0.7);
  g.add(stand);
  const m = flagMarker(kit); m.position.set(0, 0, 6); g.add(m); refs.marker = m;
  g.userData.refs = refs; return g;
}
const shotCircle = {
  id: 'ath_shot_circle', category: 'sports', label: 'Shot Put Circle', tags: ['athletics', 'decathlon', 'shot put', 'throw', 'heavy', 'medal'],
  description: 'A Shot Put waits in the circle: pick it up, hold Attack for power and throw it toward +Z from inside the circle. Measured from the rim inside the sector; three puts, best counts.',
  size: [2.7, 0.12, 2.7], scaleMode: 'none', props: { order: ORDER },
  buildMesh: safeMesh('ath_shot_circle', shotMesh),
  colliders: () => [cyl(SHOT.r + 0.25, 0.1)],
  create: (p, ctx) => new ShotStation(p, ctx),
};

// ------------------------------------------------------------------ archery range
function targetMesh(kit, mult) {
  const g = kit.group(), R = ARCH.r;
  const rings = [[1, C.chalk], [0.8, C.black], [0.6, C.blue], [0.38, C.red], [0.17, C.gold]];
  rings.forEach(([f, c], i) => { const d = kit.cyl(R * f, R * f, 0.12 + i * 0.03, c, 28); d.rotation.x = -Math.PI / 2; g.add(d); });
  const back = kit.cyl(R + 0.08, R + 0.08, 0.1, 0xd9b26a, 28); back.rotation.x = Math.PI / 2; back.position.z = 0.01; g.add(back);
  for (let i = 0; i < mult; i++) { const s = kit.sphere(0.13, C.gold, { emissive: 0x6a5000 }); s.position.set((i - (mult - 1) / 2) * 0.34, R + 0.15, 0); g.add(s); }
  return g;
}
function archeryMesh(part, kit) {
  const g = kit.group(), zl = ARCH.line;
  g.add(at(kit.box(5, 0.1, 2.4, 0x3fa66a), 0, 0, zl - 1));
  line(kit, g, 5, 0.1, 0, zl + 0.15, 0.105);
  const q = kit.group(); q.add(kit.cyl(0.18, 0.15, 0.8, C.wood, 10)); for (let i = 0; i < 5; i++) { const a = kit.cyl(0.015, 0.015, 0.4, C.chalk, 4); a.position.set(-0.08 + i * 0.04, 0.75, 0); q.add(a); const f = kit.box(0.05, 0.12, 0.01, C.track); f.position.set(-0.08 + i * 0.04, 1.1, 0); q.add(f); }
  q.position.set(2.1, 0.1, zl - 1.4); g.add(q);
  // lane chalk to each target
  for (const t of ARCH.targets) {
    const tg = targetMesh(kit, t.mult); tg.position.set(t.x, t.y, t.z); g.add(tg);
    for (const sx of [-0.8, 0.8]) { const leg = kit.box(0.12, t.y - ARCH.r + 0.3, 0.12, C.wood); leg.position.set(t.x + sx, 0, t.z + 0.15); g.add(leg); const br = kit.box(0.1, 0.1, 1.2, C.wood); br.rotation.x = -0.9; br.position.set(t.x + sx, 0, t.z + 0.6); g.add(br); }
    const dist = Math.round(t.z - zl); const n = digitsMesh(kit, dist, C.chalk, 0.35); n.position.set(t.x, 0.02, zl + 1.5); n.rotation.set(-Math.PI / 2, 0, Math.PI); g.add(noShadow(n));
  }
  return g;
}
const archeryRange = {
  id: 'ath_archery_range', category: 'sports', label: 'Archery Range', tags: ['athletics', 'decathlon', 'archery', 'bow', 'arrow', 'target', 'medal'],
  description: 'Hands you the Archery Bow. Six arrows at three tiered targets (x1 / x2 / x3): a light draw reaches the near one, a full draw the far one. Rings score 10-8-6-4-2.',
  size: [8, 6, 24], scaleMode: 'none', props: { order: ORDER },
  buildMesh: safeMesh('ath_archery_range', archeryMesh),
  colliders: () => [box(5, 0.1, 2.4, [0, 0, ARCH.line - 1]), ...ARCH.targets.flatMap(t=>[-.8,.8].map(x=>box(.12,t.y-ARCH.r+.3,.12,[t.x+x,0,t.z+.15]))), ...ARCH.targets.map((t) => box(ARCH.r * 2.1, ARCH.r * 2.1, 0.3, [t.x, t.y - ARCH.r * 1.05, t.z - 0.1]))],
  create: (p, ctx) => new ArcheryStation(p, ctx),
};

// ------------------------------------------------------------------ decathlon controller (medal podium)
function podiumMesh(part, kit) {
  const g = kit.group(), refs = {};
  const steps = [[0, 1.2, C.gold, 1], [-1.5, 0.8, C.silver, 2], [1.5, 0.5, C.bronze, 3]];
  for (const [x, h, c, n] of steps) { g.add(at(kit.roundedBox(1.5, h, 1.6, 0.08, 0xf4f6fb), x, 0, -1)); g.add(at(kit.box(1.52, 0.18, 1.62, c), x, h - 0.17, -1)); const d = digitsMesh(kit, n, c, 0.45); d.position.set(x, h * 0.35, -0.18); g.add(d); }
  const medal = kit.group(); const disc = kit.cyl(0.42, 0.42, 0.08, C.gold, 24, { emissive: 0x6a5000, metalness: 0.4 }); disc.rotation.x = Math.PI / 2; disc.position.set(0, 0, -0.04); medal.add(disc);
  const star = kit.star(0.22, 0.1, 'gold'); star.position.z = 0.03; medal.add(star); const rib = kit.box(0.24, 0.6, 0.02, C.blue); rib.position.set(0, 0.35, 0); medal.add(rib);
  medal.position.set(0, 1.9, -1); g.add(medal); refs.medal = medal;
  const pole = kit.cyl(0.05, 0.05, 3.6, C.steel, 8); pole.position.set(2.5, 0, -1.6); g.add(pole);
  const flag = kit.group(); const fl = kit.box(0.9, 0.55, 0.03, C.track); fl.position.x = 0.45; flag.add(fl); const st = kit.box(0.9, 0.12, 0.035, C.chalk); st.position.set(0.45, 0.2, 0); flag.add(st); flag.position.set(2.5, 3.0, -1.6); g.add(flag); refs.flag = flag;
  // start pad (+Z side)
  const pad = kit.cyl(1.5, 1.5, 0.06, C.gold, 32, { emissive: 0x5a4000 }); pad.position.set(0, 0, 1.5); g.add(pad);
  const inner = kit.cyl(1.2, 1.2, 0.07, 0x2a3252, 32); inner.position.set(0, 0, 1.5); g.add(inner);
  const ring = kit.sparkleRing(1.35, 'gold'); ring.position.set(0, 0.1, 1.5); g.add(ring);
  for (let i = 0; i < 3; i++) { const a = kit.cone(0.22, 0.4, [C.gold, C.silver, C.bronze][i], 3); a.rotation.x = Math.PI / 2; a.position.set(-0.6 + i * 0.6, 0.075, 1.5); a.scale.y = 0.3; g.add(noShadow(a)); }
  g.userData.refs = refs; return g;
}
const decathlonController = {
  id: 'decathlon_controller', category: 'sports', label: 'Decathlon Podium', tags: ['athletics', 'decathlon', 'controller', 'medal', 'podium', 'rules', 'events'],
  description: 'Step on the golden pad (in front, +Z) to start a decathlon of every athletics event within the radius, in order. A beacon shows the next event; total points earn a medal; best total is saved. Stand on the pad 2 s to skip an event.',
  size: [5, 3, 5], scaleMode: 'none',
  props: {
    radius: { type: 'number', label: 'Event search radius (m)', default: 160, min: 10, max: 400, step: 10 },
    winLevel: { type: 'bool', label: 'A decathlon medal wins the level', default: false },
    winChannel: { type: 'channel', label: 'Channel ON on a decathlon medal', default: '' },
  },
  buildMesh: safeMesh('decathlon_controller', podiumMesh),
  colliders: () => [box(1.5, 1.2, 1.6, [0, 0, -1]), box(1.5, 0.8, 1.6, [-1.5, 0, -1]), box(1.5, 0.5, 1.6, [1.5, 0, -1])],
  create: (p, ctx) => new DecathlonController(p, ctx),
};

// ------------------------------------------------------------------ bat-and-base parts
function plateMesh(part, kit) {
  const g = kit.group(), base = part.props?.base || 'home', refs = {};
  if (base === 'home') {
    const s = new THREE.Shape(); s.moveTo(-0.45, 0.3); s.lineTo(0.45, 0.3); s.lineTo(0.45, -0.05); s.lineTo(0, -0.45); s.lineTo(-0.45, -0.05); s.closePath();
    const geo = new THREE.ExtrudeGeometry(s, { depth: 0.06, bevelEnabled: false }); geo.rotateX(-Math.PI / 2); geo.rotateY(Math.PI);
    const pl = kit.mesh(geo, C.chalk); pl.position.y = 0.03; g.add(pl);
    const dirt = kit.cyl(2.6, 2.6, 0.03, C.dirt, 32); g.add(noShadow(dirt));
    for (const sx of [-1, 1]) { for (const [w, d, x, z] of [[1.2, 0.06, 0, 1], [1.2, 0.06, 0, -1], [0.06, 2, -0.6, 0], [0.06, 2, 0.6, 0]]) { const b = kit.box(w, 0.01, d, C.chalk); b.position.set(sx * 1.1 + x, 0.032, z * 1 + 0.1 - 0.1 + (d > 1 ? 0 : 0)); b.castShadow = false; g.add(b); } }
  } else {
    const dirt = kit.cyl(1.3, 1.3, 0.03, C.dirt, 24); g.add(noShadow(dirt));
    const bag = kit.roundedBox(0.7, 0.14, 0.7, 0.05, C.chalk); bag.rotation.y = Math.PI / 4; bag.position.y = 0.02; g.add(bag);
    const n = ['', 'first', 'second', 'third'].indexOf(base); for (let i = 0; i < n; i++) { const d = kit.sphere(0.05, C.track); d.position.set((i - (n - 1) / 2) * 0.15, 0.14, 0); g.add(d); }
  }
  const lit = kit.sparkleRing(base === 'home' ? 1.0 : 0.85, 'gold'); lit.name = 'lit'; lit.position.y = 0.12; lit.visible = false; g.add(lit); refs.lit = lit;
  g.userData.refs = refs; return g;
}
const basePlate = {
  id: 'base_plate', category: 'sports', label: 'Base Plate', tags: ['bat-and-base', 'baseball', 'base', 'home plate', 'diamond', 'sports'],
  description: 'A base for Bat-and-Base: home, first, second or third. The Bat-and-Base Scoreboard finds the nearest set (and adds missing ones). Home faces +Z toward the field.',
  size: [1.2, 0.15, 1.2], scaleMode: 'none',
  props: { base: { type: 'select', label: 'Base', options: ['home', 'first', 'second', 'third'], default: 'home' } },
  buildMesh: safeMesh('base_plate', plateMesh), colliders: () => [],
  create: (p, ctx) => new BasePlate(p, ctx),
};
const POS_NUM = { P: 1, '1B': 3, '2B': 4, SS: 6, '3B': 5, LF: 7, CF: 8, RF: 9 };
const bnbPitcher = {
  id: 'bnb_pitcher', category: 'sports', label: 'Bat-and-Base Pitcher', tags: ['bat-and-base', 'baseball', 'pitcher', 'ai', 'rival'],
  description: 'Rival pitcher on the mound: fastballs, lobs and curveballs, strikes and balls (more strikes at higher skill). Fields like everyone else after a hit.',
  size: [0.9, 1.7, 0.9], scaleMode: 'none', props: { skill: { type: 'number', label: 'Skill (1-5)', default: 3, min: 1, max: 5, step: 1 } },
  buildMesh: safeMesh('bnb_pitcher', (p, kit) => fielderMesh(kit, { team: 'blue', num: 1, role: 'P' })),
  create: (p, ctx) => new BnbFielder(p, ctx, 'P'),
};
const bnbFielder = {
  id: 'bnb_fielder', category: 'sports', label: 'Bat-and-Base Fielder', tags: ['bat-and-base', 'baseball', 'fielder', 'ai', 'rival', 'catcher'],
  description: 'Rival fielder: chases the ball, catches fly balls (out!) and throws to the base you are running to. Its placed spot is where it waits.',
  size: [0.9, 1.7, 0.9], scaleMode: 'none',
  props: { position: { type: 'select', label: 'Position', options: ROLES.filter((r) => r !== 'P'), default: 'SS' }, skill: { type: 'number', label: 'Skill (1-5)', default: 3, min: 1, max: 5, step: 1 } },
  buildMesh: safeMesh('bnb_fielder', (p, kit) => fielderMesh(kit, { team: 'blue', num: POS_NUM[p.props?.position] ?? 6, role: p.props?.position })),
  create: (p, ctx) => new BnbFielder(p, ctx),
};
function boardMesh(part, kit) {
  const g = kit.group(), refs = {};
  for (const sx of [-1, 1]) g.add(at(kit.box(0.3, 4.2, 0.3, C.navy), sx * 2, 0, 0));
  g.add(at(kit.roundedBox(5.4, 2.6, 0.4, 0.1, C.black), 0, 4, 0));
  g.add(at(kit.box(5.44, 0.45, 0.44, C.track), 0, 6.16, 0));
  for (let r = 0; r < 2; r++) for (let i = 0; i < 6; i++) { const c = i === 5 ? C.gold : r ? 0x7fb0ff : 0xff9a6b; const cell = kit.box(0.55, 0.6, 0.05, c, { emissive: c }); cell.material = kit.mat(c, { emissive: kit.col(c) }); cell.position.set(-1.9 + i * 0.68 + (i === 5 ? 0.25 : 0), 5.4 - r * 0.85, 0.2); g.add(noShadow(cell)); }
  for (let i = 0; i < 3; i++) for (const [y, c] of [[4.35, C.green], [4.15, C.gold], [3.95, C.red]]) { if (i > 2) continue; const d = lamp(kit, c); d.position.set(1.4 + i * 0.25, y - 0.1, 0.2); g.add(d); }
  const bat = kit.cyl(0.07, 0.04, 1.2, C.wood, 10); bat.rotation.z = 0.9; bat.position.set(-2.2, 6.4, 0.2); g.add(bat);
  const ball = kit.sphere(0.22, C.chalk); ball.position.set(2.2, 6.2, 0.25); g.add(ball);
  const flag = kit.group(); flag.add(at(kit.box(0.8, 0.5, 0.03, C.blue), 0.4, 0, 0)); flag.position.set(0, 6.9, 0); g.add(at(kit.cyl(0.04, 0.04, 1, C.steel, 6), 0, 6.6, 0)); g.add(flag); refs.flag = flag;
  g.userData.refs = refs; return g;
}
const bnbController = {
  id: 'bnb_controller', category: 'sports', label: 'Bat-and-Base Scoreboard', tags: ['bat-and-base', 'baseball', 'scoreboard', 'rules', 'controller', 'innings', 'umpire'],
  description: 'Runs Bat-and-Base on the nearest diamond: you bat, the rival fields (and bats in quick simulated halves). Adds missing base plates, pitcher, fielders and a baseball. Walk up to home plate to play ball.',
  size: [5.4, 7, 0.5], scaleMode: 'none',
  props: {
    innings: { type: 'number', label: 'Innings', default: 3, min: 1, max: 9, step: 1 },
    skill: { type: 'number', label: 'Rival skill (1-5)', default: 3, min: 1, max: 5, step: 1 },
    fence: { type: 'number', label: 'Home run distance (m)', default: BNB.fence, min: 15, max: 120, step: 1 },
    winLevel: { type: 'bool', label: 'Winning the game wins the level', default: false },
    winChannel: { type: 'channel', label: 'Channel ON when you win', default: '' },
  },
  buildMesh: safeMesh('bnb_controller', boardMesh),
  colliders: () => [box(0.3, 4.2, 0.3, [-2, 0, 0]), box(0.3, 4.2, 0.3, [2, 0, 0]), box(5.4, 2.6, 0.4, [0, 4, 0])],
  create: (p, ctx) => new BnbController(p, ctx),
};
function fieldMesh(part, kit) {
  const g = kit.group(), R = Math.max(15, +part.props?.fence || BNB.fence), s = BNB.path / Math.SQRT2;
  const sector = (r, c, y) => { const geo = new THREE.CircleGeometry(r, 40, Math.PI / 4, Math.PI / 2); geo.rotateX(-Math.PI / 2); geo.scale(1, 1, -1); const m = kit.mesh(geo, c); m.position.y = y; m.castShadow = false; m.receiveShadow = true; g.add(m); };
  sector(R, C.grassDk, 0.012);
  for (let i = 1; i < 8; i++) { const geo = new THREE.RingGeometry(R * i / 8 - R / 32, R * i / 8 + R / 32, 40, 1, Math.PI / 4, Math.PI / 2); geo.rotateX(-Math.PI / 2); geo.scale(1, 1, -1); const m = kit.mesh(geo, C.grass); m.position.y = 0.014; m.castShadow = false; g.add(m); }
  sector(s * 2 + 3.2, C.dirt, 0.018);
  const sq = kit.box(BNB.path - 1.6, 0.01, BNB.path - 1.6, C.grass); sq.rotation.y = Math.PI / 4; sq.position.set(0, 0.02, s); sq.castShadow = false; g.add(sq);
  const mound = kit.cyl(1.4, 2.0, 0.18, C.dirt, 24); mound.position.set(0, 0, BNB.mound); g.add(mound);
  const rub = kit.box(0.6, 0.02, 0.15, C.chalk); rub.position.set(0, 0.18, BNB.mound); g.add(rub);
  for (const sx of [-1, 1]) { const len = R; const b = kit.box(0.1, 0.012, len, C.chalk); b.rotation.y = sx * Math.PI / 4; b.position.set(sx * Math.sin(Math.PI / 4) * len / 2, 0.03, Math.cos(Math.PI / 4) * len / 2); b.castShadow = false; g.add(b); }
  // warning track
  const wt = new THREE.RingGeometry(R - 2.2, R, 40, 1, Math.PI / 4, Math.PI / 2); wt.rotateX(-Math.PI / 2); wt.scale(1, 1, -1); const wm = kit.mesh(wt, 0xb98443); wm.position.y = 0.016; wm.castShadow = false; g.add(wm);
  return g;
}
const diamondField = {
  id: 'bnb_diamond_field', category: 'sports', label: 'Bat-and-Base Field', tags: ['bat-and-base', 'baseball', 'field', 'diamond', 'decal', 'grass'],
  description: 'Painted diamond (no collision): put it on flat ground with its origin on home plate; the field opens toward +Z. Pair with base plates and outfield fences.',
  size: [48, 0.05, 34], scaleMode: 'none', props: { fence: { type: 'number', label: 'Fence radius (m)', default: BNB.fence, min: 15, max: 120, step: 1 } },
  buildMesh: safeMesh('bnb_diamond_field', fieldMesh), colliders: () => [],
};

// ------------------------------------------------------------------ showcase: Decathlon Stadium
function buildAthleticsShowcase() {
  const P = []; let n = 0;
  const add = (type, pos, o = {}) => P.push({ id: 'at' + ++n, type, pos, rot: 0, yaw: o.yaw || 0, scale: o.scale || [1, 1, 1], props: o.props || {} });
  const Y = 1;
  add('ground_slab', [0, 0, 0], { scale: [24, 1, 24] });
  add('start', [0, Y, -72]);
  add('decathlon_controller', [0, Y, -62], { yaw: 180 });
  add('signpost', [-3, Y, -67], { scale: [1.3, 1.3, 1.3], props: { text: 'Step on the golden pad to start!' } }); // R3-A
  // track events (all run toward +Z)
  add('ath_sprint_lane', [-36, Y, -36], { props: { length: 40, order: 1 } });
  add('ath_hurdle_lane', [-32, Y, -36], { props: { length: 40, hurdles: 6, order: 5 } });
  add('ath_relay_lane', [-28, Y, -46], { props: { length: 20, legs: 4, order: 10 } });
  add('ath_long_jump', [-20, Y, -36], { props: { order: 2 } });
  add('ath_high_jump', [-8, Y, -46], { props: { order: 4 } });
  add('ath_vault_pit', [4, Y, -46], { props: { order: 8 } });
  add('ath_shot_circle', [16, Y, -52], { props: { order: 3 } });
  add('ath_archery_range', [28, Y, -38], { props: { order: 6 } });
  add('ath_swim_lane', [42, Y, -40], { props: { length: 25, order: 9 } });
  add('ath_javelin_runway', [-64, Y, -62], { props: { order: 7 } });
  // stands + decor around the track
  for (const z of [-48, -36, -24]) add('champ_bleachers', [-41, Y, z], { yaw: 90 });
  add('champ_bleachers', [-8, Y, -36], { yaw: 180 }); add('champ_bleachers', [4, Y, -36], { yaw: 180 });
  for (const [x, z] of [[-12, -66], [12, -66], [-24, -60], [24, -60]]) add('champ_confetti_cannon', [x, Y, z]);
  // bat-and-base diamond (home at hx, hz; the field opens toward +Z; first base on the -X side)
  const hx = 24, hz = 6, s = BNB.path / Math.SQRT2, W = (a, l) => [hx - l, Y, hz + a];
  add('bnb_diamond_field', [hx, Y, hz]);
  add('base_plate', [hx, Y, hz], { props: { base: 'home' } });
  add('base_plate', W(s, s), { props: { base: 'first' } }); add('base_plate', W(2 * s, 0), { props: { base: 'second' } }); add('base_plate', W(s, -s), { props: { base: 'third' } });
  add('bnb_pitcher', W(...ROLE_SPOT.P), { yaw: 180, props: { skill: 3 } });
  for (const r of ROLES) if (r !== 'P') add('bnb_fielder', W(...ROLE_SPOT[r]), { yaw: 180, props: { position: r, skill: 3 } });
  add('champ_baseball', [hx + 0.5, Y + 0.3, hz + 7]);
  add('bnb_controller', [hx, Y, hz + BNB.fence + 5], { yaw: 180, props: { innings: 3, skill: 3 } });
  const segs = 15, fr = BNB.fence + 0.4;
  for (let i = 0; i < segs; i++) { const a = -Math.PI / 4 + (Math.PI / 2) * ((i + 0.5) / segs); add('champ_field_fence', [hx + Math.sin(a) * fr, Y, hz + Math.cos(a) * fr], { yaw: (a * 180) / Math.PI }); }
  add('champ_bleachers', [hx - 13, Y, hz - 8], { yaw: 35 }); add('champ_bleachers', [hx + 13, Y, hz - 8], { yaw: -35 });
  add('gear_champ_baseball_bat', [hx - 2.5, Y, hz - 3]);
  // trees + flowers
  for (const [x, z, v] of [[-70, -70, 'pine'], [-70, 0, ''], [-70, 40, 'pine'], [70, -70, ''], [70, -10, 'pine'], [70, 60, ''], [-30, 60, 'pine'], [-10, 70, ''], [50, -70, 'pine'], [-45, -72, '']]) add('tree', [x, Y, z], v ? { props: { variant: v } } : {});
  for (const [x, z] of [[-5, -70], [5, -70], [-16, -62], [16, -62], [34, -60]]) add('flowers', [x, Y, z]);
  return {
    version: 1, name: 'Decathlon Stadium', settings: { sky: 'day', killY: -20, timeLimit: 0, gravity: 1,
      objectives: [{ type: 'score', tag: 'athletics', count: 1, label: 'Step on the golden pad and score in your first event', optional: true }], objectiveMode: 'all' }, parts: P,

  };
}
let _show = null;
export const athleticsShowcase = () => (_show ||= buildAthleticsShowcase());
void EVENT_INFO; void ROLE_LABEL;

export default [sprintLane, hurdleLane, relayLane, swimLane, longJump, highJump, vaultPit, javelinRunway, shotCircle, archeryRange, decathlonController, basePlate, bnbPitcher, bnbFielder, bnbController, diamondField].filter(Boolean);
