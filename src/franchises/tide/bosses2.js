// tide Wave 4 bosses on the Boss Builder (bossCoreDef, src/parts/kit_combat.js): shared phases, telegraphs, boss bar and the defeat
// channel. Sub-file of the franchise index (kit_combat is an app-chunk file, not a pack).
//   MB Bosun Barnaby "Two-Anchors" (mini-boss, tug_of_war): swings an anchor on each arm, reels you in with the chains, then slams.
//      Pull-and-launch breaks his poise; he opens after each slam.
//   B  The Drowned Dreadnought (boss, climb_giant, 3 phases): a barnacled ghost warship risen from the deep. Jump its bow waves, dodge
//      the lobbed ghost-shot and falling rigging, climb the masts its slams raise and stomp the ghost-lamp on its deck.
//      (rising_tide was the first pick, but its flood patches outlive the boss: hook request in HOOKS3 "Wave 4 requests")
import { bossCoreDef } from '../../parts/kit_combat.js';
import { C, T, anchor, barrel, cannonBarrel, tricorn, plankDeck, shellFan } from './models.js';

const at = (o, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { o.position.set(x, y, z); o.rotation.set(rx, ry, rz); return o; };

function barnabyMesh(part, kit) {
  const F = T(kit); const g = kit.group();
  for (const sx of [-1, 1]) { g.add(at(kit.cyl(0.2, 0.24, 0.8, C.ink, 8), sx * 0.35, 0)); g.add(at(kit.roundedBox(0.36, 0.2, 0.5, 0.06, C.ironDark), sx * 0.35, 0, 0.08)); }
  g.add(at(kit.blob(0.9, C.stripe, undefined, 1.1, 1, 0.9), 0, 0.7)); // barrel chest
  for (let i = 0; i < 3; i++) g.add(at(kit.torus(0.86 - Math.abs(i - 1) * 0.08, 0.05, C.foam), 0, 1.05 + i * 0.35, 0, Math.PI / 2));
  g.add(at(kit.box(1.5, 0.16, 0.9, C.darkwood), 0, 0.85)); g.add(at(kit.box(0.24, 0.2, 0.05, C.gold), 0, 0.83, 0.46));
  g.add(at(kit.sphere(0.48, C.skin), 0, 2.35)); g.add(at(kit.blob(0.42, C.beard, undefined, 1.2, 0.9, 0.8), 0, 1.95, 0.16));
  const e = F.eyes('angry'); e.position.set(0, 2.5, 0.42); e.scale.setScalar(0.65); g.add(e);
  g.add(at(tricorn(kit, 1.15, C.ink), 0, 2.72));
  for (const sx of [-1, 1]) { // brawny arms holding chains + anchors
    g.add(at(kit.sphere(0.32, C.skin), sx * 1.05, 1.95)); g.add(at(kit.cyl(0.2, 0.26, 0.9, C.skin, 8), sx * 1.2, 1.1, 0, 0, 0, sx * 0.3));
    for (let i = 0; i < 5; i++) g.add(at(kit.torus(0.08, 0.025, C.iron), sx * 1.45, 1.0 - i * 0.16, 0.1, 0, i % 2 ? Math.PI / 2 : 0));
    const a = anchor(kit, 0.7); a.position.set(sx * 1.45, -0.1, 0.1); a.rotation.z = Math.PI; g.add(a);
  }
  return g;
}
function dreadMesh(part, kit) {
  const F = T(kit); const g = kit.group(); const ghost = F.glowStrip ? 0x7ff0d4 : C.ghost;
  const hull = kit.roundedBox(3.6, 2.2, 7.2, 0.6, 0x2e3a3a); hull.position.y = 0; g.add(hull);
  g.add(at(kit.cone(1.8, 2.2, 0x2e3a3a, 4), 0, 0.2, 4.3, Math.PI / 2, Math.PI / 4)); // ram bow
  const deck = plankDeck(kit, 3.4, 6.8, 0.2); deck.position.y = 2.2; g.add(deck);
  for (let i = 0; i < 9; i++) g.add(at(kit.blob(0.22, i % 3 ? 0x9aa69a : 0xc8d0b8, undefined, 1, 0.6, 1), (i % 2 ? 1.82 : -1.82), 0.4 + (i % 3) * 0.5, -3 + i * 0.75)); // barnacles
  for (const sx of [-1, 1]) for (const z of [-2, 0, 2]) { const c = cannonBarrel(kit, 0.9, 0.18); c.rotation.set(0, sx * Math.PI / 2, 0); c.position.set(sx * 1.8, 1.2, z); g.add(c); g.add(at(kit.sphere(0.12, ghost, { emissive: ghost, emissiveIntensity: 1 }), sx * 1.85, 1.2, z)); }
  g.add(at(kit.cyl(0.18, 0.24, 6, C.darkwood, 8), 0, 2.4, 0.4)); g.add(at(kit.box(0.1, 0.12, 3.2, C.darkwood), 0, 7, 0.4, 0, Math.PI / 2));
  const sail = kit.box(3, 2.8, 0.06, 0x4a5a58); sail.position.set(0, 4.6, 0.5); g.add(sail);
  for (let i = 0; i < 4; i++) g.add(at(kit.box(0.5 + (i % 2) * 0.3, 0.5, 0.08, 0x1a2222), -0.9 + i * 0.6, 3.6 + (i % 3) * 0.7, 0.55)); // sail holes
  g.add(at(kit.box(3.4, 1.4, 1.6, 0x2a3434), 0, 2.4, -3)); // stern castle
  for (const x of [-1, 0, 1]) g.add(at(kit.box(0.5, 0.4, 0.05, ghost, { emissive: ghost, emissiveIntensity: 1.2 }), x * 1, 3.1, -2.18));
  // figurehead: the glowing weak point
  const fh = kit.group(); fh.name = 'weak'; fh.add(at(kit.sphere(0.55, ghost, { emissive: ghost, emissiveIntensity: 1.1 }), 0, 0)); const e = F.eyes('angry'); e.position.set(0, 0.1, 0.48); e.scale.setScalar(0.7); fh.add(e);
  fh.add(at(tricorn(kit, 1.0, 0x1a2222), 0, 0.4)); fh.position.set(0, 2.2, 5.2); g.add(fh);
  for (let i = 0; i < 3; i++) { const s = shellFan(kit, 0.4, 0x6a7a72); s.position.set(-1 + i, 2.3, -3.8); g.add(s); }
  const b = barrel(kit, 0.35, 0.8); b.position.set(1.2, 2.4, 1.8); g.add(b);
  return g;
}

export const barnabyDef = bossCoreDef({ id: 'tide_bosun_barnaby', label: 'Bosun Barnaby "Two-Anchors"', franchise: 'tide', tags: ['tide', 'pirate', 'sea', 'miniboss', 'anchor', 'brute'],
  pattern: 'tug_of_war', modules: 'suction_bite, wind_push, slam_ring, lob_barrage', phases: 1, hp: 16, size: 1.8, color: 0x2a7f9e, name: 'Bosun Barnaby "Two-Anchors"',
  subtitle: 'He reels you in on his anchor chains: break free, then hit him after the slam', arena: 13, sizeBox: [3, 3.2, 1.6], buildMesh: barnabyMesh,
  description: 'Mini-boss: the Brinebeard bosun swings an anchor on each fist. He hauls you in on the chains and slams the deck; run against the pull, launch him off balance and strike while he heaves the anchors back. Drops a Goal Star.' });
export const dreadDef = bossCoreDef({ id: 'tide_drowned_dreadnought', label: 'The Drowned Dreadnought', franchise: 'tide', tags: ['tide', 'pirate', 'sea', 'ghost', 'ship', 'giant', 'water'],
  pattern: 'climb_giant', modules: 'floor_wave, lob_barrage, ceiling_drop, slam_ring', phases: 3, hp: 36, size: 3.2, color: 0x2e3a3a, name: 'The Drowned Dreadnought',
  subtitle: 'A ghost warship risen from the deep: climb aboard and stomp its ghost-lamp', arena: 20, sizeBox: [4, 7, 8], buildMesh: dreadMesh,
  description: 'Boss: a barnacled ghost warship risen from the deep. Jump its bow waves, dodge the lobbed ghost-shot and the rigging it drops, climb the masts its slams raise and stomp the ghost-lamp on its deck. Phase changes fire <channel>:2 / :3 (link a Tide Riser to flood the arena). Drops a Goal Star.' });
export const BOSSES2 = [barnabyDef, dreadDef];
