// realm Wave 4B bosses on the Boss Builder (bossCoreDef, src/parts/kit_combat.js): shared phases, telegraphs, boss bar and defeat
// channel. Sub-file of the franchise index (kit_combat is an app-chunk file, not a pack).
//   MB Gatewarden Brannoc (mini-boss, duelist): the gatehouse captain with a tower shield and a flanged mace. His guard is up from
//      the front; bait his shield-bash charge into a wall or a whiffed mace slam and strike while he staggers.
//   MB The Vault Mimic (mini-boss, shell_game): the treasure vault's guardian splits into three identical chests and shuffles them.
//      Light (a lantern, a Sunburst, a light spell) shows the real one; hitting a fake is shrugged off.
//   B  The Hollow King (boss, conductor, 3 phases): a crowned suit of empty armour on a throne of chains. His dead court still keeps
//      time: every ember wave, bolt fan and sweeping beam lands ON THE BEAT (120 bpm); learn the rhythm, strike the burning helm when
//      he tires. (machine_tender was the first pick, but its support foes outlive the boss: hook request for a 'support def' prop.)
// Wyrm Emberjaw (bosses.js) is the franchise's other full boss.
import { bossCoreDef } from '../../parts/kit_combat.js';
import { C, R } from './common.js';

const at = (o, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { o.position.set(x, y, z); o.rotation.set(rx, ry, rz); return o; };

function brannocMesh(part, kit) {
  const F = R(kit); const g = kit.group();
  for (const sx of [-1, 1]) { g.add(at(kit.cyl(0.24, 0.28, 0.9, C.steelDark, 8), sx * 0.38, 0.45)); g.add(at(kit.roundedBox(0.4, 0.22, 0.55, 0.06, C.steelDark), sx * 0.38, 0.05, 0.08)); }
  g.add(at(kit.roundedBox(1.5, 1.4, 1.0, 0.25, C.steel), 0, 1.5)); // breastplate
  g.add(at(kit.box(1.56, 0.5, 1.04, C.red), 0, 0.95)); // tabard skirt
  g.add(at(kit.box(0.3, 0.3, 0.05, C.gold), 0, 1.6, 0.52));
  for (const sx of [-1, 1]) g.add(at(kit.sphere(0.4, C.steel), sx * 0.95, 2.1));
  const helm = kit.cyl(0.46, 0.5, 0.8, C.steel, 10); helm.position.set(0, 2.6, 0); g.add(helm);
  g.add(at(kit.box(0.7, 0.08, 0.06, C.night), 0, 2.65, 0.47)); // visor slit
  g.add(at(kit.cone(0.12, 0.6, C.red, 6), 0, 3.2, -0.1)); // crest
  const e = F.eyes?.('angry'); if (e) { e.position.set(0, 2.66, 0.5); e.scale.setScalar(0.45); g.add(e); }
  // tower shield (left) and flanged mace (right)
  const sh = kit.group(); sh.add(kit.roundedBox(1.2, 2.0, 0.16, 0.1, C.red)); sh.add(at(kit.box(1.0, 0.16, 0.18, C.gold), 0, 0.3)); sh.add(at(kit.box(0.16, 1.6, 0.18, C.gold), 0, 0));
  sh.position.set(-1.2, 1.5, 0.6); sh.rotation.y = 0.3; g.add(sh);
  g.add(at(kit.cyl(0.06, 0.06, 1.3, C.woodDark, 6), 1.25, 1.4, 0.4, 0.5));
  const head = kit.sphere(0.3, C.steelDark); head.position.set(1.25, 2.0, 0.75); g.add(head);
  for (let i = 0; i < 6; i++) { const f = kit.box(0.06, 0.34, 0.2, C.steel); const a = (i / 6) * Math.PI * 2; f.position.set(1.25 + Math.cos(a) * 0.3, 2.0, 0.75 + Math.sin(a) * 0.3); f.rotation.y = -a; g.add(f); }
  return g;
}
function mimicMesh(part, kit) {
  const F = R(kit); const g = kit.group();
  g.add(at(kit.roundedBox(2.4, 1.2, 1.6, 0.12, C.wood), 0, 0.6));
  for (const x of [-0.9, 0, 0.9]) g.add(at(kit.box(0.14, 1.24, 1.64, C.gold), x, 0.6));
  const lid = kit.group(); lid.name = 'lid'; lid.add(at(kit.roundedBox(2.4, 0.5, 1.6, 0.2, C.woodDark), 0, 0.25, 0.8)); lid.add(at(kit.box(2.44, 0.12, 0.2, C.gold), 0, 0.3, 1.5));
  for (let i = 0; i < 7; i++) lid.add(at(kit.cone(0.1, 0.3, C.bone, 5), -1.0 + i * 0.33, -0.12, 1.5, Math.PI)); // upper teeth
  lid.position.set(0, 1.2, -0.8); lid.rotation.x = -0.55; g.add(lid);
  for (let i = 0; i < 7; i++) g.add(at(kit.cone(0.1, 0.28, C.bone, 5), -1.0 + i * 0.33, 1.32, 0.72));
  g.add(at(kit.blob(0.55, C.red, undefined, 1.6, 0.4, 1), 0, 1.25, 0.2)); // tongue
  g.add(at(kit.box(0.4, 0.4, 0.06, C.gold), 0, 0.75, 0.82)); // lock plate
  const e = F.eyes?.('angry'); if (e) { e.position.set(0, 1.62, 0.5); e.scale.setScalar(0.6); g.add(e); }
  for (let i = 0; i < 4; i++) g.add(at(kit.sphere(0.16, C.gold, { emissive: C.gold, emissiveIntensity: 0.4 }), -0.6 + i * 0.4, 1.3, -0.2 + (i % 2) * 0.2)); // coins in its mouth
  for (const sx of [-1, 1]) for (const z of [-0.5, 0.5]) g.add(at(kit.cyl(0.1, 0.06, 0.4, C.woodDark, 5), sx * 1.05, 0.0, z)); // stubby legs
  return g;
}

export const brannocDef = bossCoreDef({ id: 'realm_gatewarden_brannoc', label: 'Gatewarden Brannoc', franchise: 'realm', tags: ['realm', 'knight', 'miniboss', 'shield', 'gatehouse'],
  pattern: 'duelist', modules: 'charge_lane, slam_ring, grab_throw', phases: 2, hp: 18, size: 1.7, color: C.red, name: 'Gatewarden Brannoc',
  subtitle: 'His shield is up from the front: bait the bash into a wall, then strike', arena: 14, sizeBox: [2.6, 3.3, 1.8], buildMesh: brannocMesh,
  description: 'Mini-boss: the gatehouse captain with a tower shield and a flanged mace. Hits from the front clang off his guard. Bait his shield-bash charge into a wall, or dodge a mace slam, and strike while he staggers. At half health he grabs and hurls you. Drops a Goal Star.' });
export const mimicDef = bossCoreDef({ id: 'realm_vault_mimic', label: 'The Vault Mimic', franchise: 'realm', tags: ['realm', 'chest', 'miniboss', 'treasure', 'dungeon', 'trick'],
  pattern: 'shell_game', modules: 'clone_split, homing_orb, burrow_erupt', phases: 2, hp: 16, size: 1.4, color: C.wood, name: 'The Vault Mimic',
  subtitle: 'Three chests, one is hungry: light shows the real one', arena: 13, sizeBox: [2.4, 2, 1.6], buildMesh: mimicMesh,
  description: 'Mini-boss: the treasure vault\'s guardian. It splits into three chests and shuffles them, spitting homing coins. Light (a lantern, a light spell) shows which one is real; hits on a fake are shrugged off. Put it behind a Boss Door at the end of a dungeon. Drops a Goal Star.' });
function kingMesh(part, kit) {
  const F = R(kit); const g = kit.group();
  g.add(at(kit.box(3.4, 0.6, 2.4, C.stoneDark), 0, 0)); g.add(at(kit.box(3.0, 3.6, 0.5, C.night), 0, 0.6, -1.0)); // throne
  for (const sx of [-1, 1]) { g.add(at(kit.box(0.5, 1.2, 2, C.night), sx * 1.4, 0.6, 0)); g.add(at(kit.sphere(0.25, C.gold), sx * 1.4, 1.9, 0.8)); }
  g.add(at(kit.roundedBox(1.6, 1.6, 1.0, 0.25, C.steelDark), 0, 1.6, -0.1)); // empty breastplate
  g.add(at(kit.box(1.65, 0.6, 1.05, C.purple), 0, 1.1, -0.1));
  for (const sx of [-1, 1]) { g.add(at(kit.sphere(0.45, C.steelDark), sx * 1.0, 2.4, -0.1)); g.add(at(kit.cyl(0.2, 0.25, 1.2, C.steelDark, 8), sx * 1.15, 1.4, 0.4, 0.6)); }
  const head = kit.group(); head.name = 'weak';
  head.add(at(kit.cyl(0.5, 0.55, 0.8, C.steelDark, 10), 0, 0)); head.add(at(kit.box(0.7, 0.1, 0.06, glow2(kit, C.ember)), 0, 0.4, 0.52));
  for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; head.add(at(kit.cone(0.1, 0.35, C.gold, 4), Math.cos(a) * 0.45, 0.95, Math.sin(a) * 0.45)); }
  head.add(at(kit.torus(0.48, 0.07, C.gold), 0, 0.85, 0, Math.PI / 2));
  head.position.set(0, 2.5, -0.1); g.add(head);
  for (let i = 0; i < 6; i++) g.add(at(kit.torus(0.12, 0.035, C.steel), -1.6 + (i % 2) * 3.2, 0.7 + i * 0.4, -0.7, 0, i % 2 ? Math.PI / 2 : 0)); // chains
  return g;
}
const glow2 = (kit, c) => kit.mat(c, { emissive: c, emissiveIntensity: 1.2 });
export const kingDef = bossCoreDef({ id: 'realm_hollow_king', label: 'The Hollow King', franchise: 'realm', tags: ['realm', 'king', 'armour', 'ghost', 'throne', 'dungeon'],
  pattern: 'conductor', modules: 'floor_wave, bullet_fan, sweep_beam, slam_ring', phases: 3, hp: 30, size: 2.2, color: C.purple, name: 'The Hollow King',
  subtitle: 'His dead court keeps time: every blow lands on the beat', arena: 18, sizeBox: [3.4, 4.2, 2.4], buildMesh: kingMesh,
  description: 'Boss: a crowned suit of empty armour on a throne of chains. His dead court still keeps time: ember waves, bolt fans and sweeping beams all land on the beat (120 bpm). Learn the rhythm, dodge between the beats and strike the burning helm when he tires. Each phase adds a new attack to the song. Drops a Goal Star.' });
export const BOSSES2 = [brannocDef, mimicDef, kingDef];
