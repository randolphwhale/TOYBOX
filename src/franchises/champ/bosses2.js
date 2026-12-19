// champ Wave 4 bosses on the Boss Builder (bossCoreDef, src/parts/kit_combat.js): shared phases, telegraphs, boss bar and the defeat
// channel. Sub-file of the franchise index (kit_combat is an app-chunk file, not a pack). Each one plays a loop the W2 champ bosses do not:
//   MB The Unbeaten Mascot (mini-boss, return_to_sender): a giant foam-headed mascot with a tennis racket. It serves homing balls;
//      only its own balls, batted back, open it up (Coach Klaxon is a jump-the-ring drill, this one is a rally).
//   B  Maestro Riposte, the Fencing Grandmaster (boss, duelist, 3 phases): a towering fencer whose guard parries button-mashing.
//      Bait its lunge (charge_lane) and bind (grab_throw), sidestep the blade sweep, and strike in the opening after each miss.
//      (The Grand Champion is a multi-event gauntlet; this is a read-the-tell duel.)
import { bossCoreDef } from '../../parts/kit_combat.js';
import { C, F, ballMesh } from './models.js';
import { jock } from './clockwork.js';

const at = (o, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { o.position.set(x, y, z); o.rotation.set(rx, ry, rz); return o; };

function mascotMesh(part, kit) {
  const f = F(kit); const g = kit.group();
  for (const sx of [-1, 1]) { g.add(at(kit.cyl(0.32, 0.36, 0.9, C.purple, 10), sx * 0.45, 0)); g.add(at(kit.roundedBox(0.7, 0.3, 1.0, 0.12, C.chalk), sx * 0.45, 0, 0.15)); }
  g.add(at(kit.blob(1.0, C.purple, undefined, 1.05, 1.0, 0.9), 0, 0.85)); // fuzzy body
  g.add(at(kit.blob(0.6, C.yellow, undefined, 1, 1.1, 0.5), 0, 1.25, 0.45)); // belly patch
  const num = kit.roundedBox(0.5, 0.5, 0.06, 0.05, C.chalk); g.add(at(num, 0, 1.4, 0.72)); g.add(at(kit.box(0.1, 0.36, 0.07, C.navy), 0, 1.47, 0.73)); // "1"
  const head = kit.group(); head.position.y = 2.6; g.add(head);
  head.add(at(kit.sphere(0.95, C.purple), 0, 0)); head.add(at(kit.blob(0.55, C.chalk, undefined, 1.2, 0.8, 0.7), 0, 0.15, 0.6));
  const e = f.eyes('angry'); e.scale.setScalar(1.1); e.position.set(0, 0.55, 0.78); head.add(e);
  for (const sx of [-1, 1]) { head.add(at(kit.cone(0.3, 0.8, C.purple, 8), sx * 0.6, 0.65, 0, 0, 0, -sx * 0.5)); head.add(at(kit.cone(0.15, 0.4, C.pink, 8), sx * 0.62, 0.75, 0.08, 0, 0, -sx * 0.5)); } // ears
  head.add(at(kit.cyl(0.98, 0.98, 0.18, C.gold, 20), 0, 0.42)); // sweatband
  head.add(at(kit.blob(0.2, C.chalk, undefined, 1.4, 0.6, 1), 0, -0.35, 0.82)); // grin
  // racket arm (right) + ball hand (left)
  g.add(at(kit.cyl(0.18, 0.2, 1.0, C.purple, 8), 1.15, 1.0, 0, 0, 0, -0.5));
  const r = kit.group(); at(r, 1.55, 1.55, 0.2, 0, 0, -0.35); g.add(r);
  r.add(at(kit.cyl(0.07, 0.07, 0.8, C.black, 8), 0, 0)); r.add(at(kit.torus(0.48, 0.06, C.track), 0, 0.8)); r.add(at(kit.cyl(0.43, 0.43, 0.02, C.net, 16), 0, 1.28, 0, Math.PI / 2));
  g.add(at(kit.cyl(0.18, 0.2, 1.0, C.purple, 8), -1.15, 1.0, 0, 0, 0, 0.5));
  const b = ballMesh(kit, 'tennis', 0.3); b.position.set(-1.55, 1.65, 0.2); g.add(b);
  return g;
}

function riposteMesh(part, kit) {
  const g = kit.group();
  const body = jock(kit, 4.6, C.chalk, C.red, { shorts: C.chalk, shoe: C.black, eyes: 'angry' }); g.add(body);
  // fencing mask over the head: a mesh grille + bib
  const mask = kit.group(); mask.position.set(0, 4.6 * 0.74, 0); g.add(mask);
  mask.add(at(kit.sphere(0.66, C.black), 0, 0.05, 0.08)); mask.add(at(kit.box(0.9, 0.5, 0.1, C.chalk), 0, -0.55, 0.3));
  for (let i = -2; i <= 2; i++) mask.add(at(kit.box(0.03, 0.9, 0.03, C.silver), i * 0.18, -0.25, 0.68));
  for (let j = 0; j < 4; j++) mask.add(at(kit.box(0.8, 0.03, 0.03, C.silver), 0, -0.6 + j * 0.25, 0.7));
  // en garde: sabre forward on the right, left hand high behind
  const blade = kit.group(); at(blade, 1.0, 2.6, 0.6, Math.PI / 2 - 0.2, 0, 0); g.add(blade);
  blade.add(at(kit.cyl(0.32, 0.32, 0.1, C.gold, 16), 0, 0)); blade.add(at(kit.cyl(0.07, 0.07, 0.45, C.black, 8), 0, -0.45));
  blade.add(at(kit.cyl(0.035, 0.02, 3.2, C.silver, 6), 0, 0.1)); blade.add(at(kit.sphere(0.07, C.red), 0, 3.32));
  // piste lights on the belt: red/green scoring lamps
  g.add(at(kit.sphere(0.16, C.red, { emissive: C.red, emissiveIntensity: 1 }), -0.4, 1.95, 0.75)); g.add(at(kit.sphere(0.16, C.lime, { emissive: C.lime, emissiveIntensity: 1 }), 0.4, 1.95, 0.75));
  // the piste strip it stands on
  g.add(at(kit.box(2.6, 0.08, 6, C.silver), 0, 0, 0)); for (const z of [-2.4, 0, 2.4]) g.add(at(kit.box(2.6, 0.02, 0.08, C.navy), 0, 0.08, z));
  return g;
}

export const mascotDef = bossCoreDef({ id: 'champ_unbeaten_mascot', label: 'The Unbeaten Mascot', franchise: 'champ', tags: ['champ', 'sports', 'miniboss', 'mascot', 'tennis', 'rally'],
  pattern: 'return_to_sender', modules: 'homing_orb, bullet_fan, slam_ring', phases: 1, hp: 14, size: 1.7, color: C.purple, name: 'The Unbeaten Mascot',
  subtitle: 'It has never lost a rally: hit its own serves back at it', arena: 13, sizeBox: [3.2, 3.8, 2], buildMesh: mascotMesh,
  description: 'Mini-boss: the league mascot with a giant racket. It serves homing balls and sprays volleys; only its own serves, batted, parried or reflected back, knock it open. Jump its belly-flop ring. Drops a Goal Star.' });
export const riposteDef = bossCoreDef({ id: 'champ_maestro_riposte', label: 'Maestro Riposte', franchise: 'champ', tags: ['champ', 'sports', 'boss', 'fencing', 'duel', 'giant'],
  pattern: 'duelist', modules: 'charge_lane, grab_throw, sweep_beam, slam_ring', phases: 3, hp: 30, size: 2.4, color: C.chalk, name: 'Maestro Riposte, Fencing Grandmaster',
  subtitle: 'Its guard parries mashing: bait the lunge, sidestep, then strike the opening', arena: 18, sizeBox: [3, 5.4, 3], buildMesh: riposteMesh,
  description: 'Boss: a towering fencer. Its guard parries button-mashing; it lunges down a lane, tries to bind you and sweeps its blade. Sidestep a lunge or dodge the bind and it is open: strike then. Faster each phase (phase changes fire <channel>:2 / :3). Drops a Goal Star.' });
export const BOSSES2 = [mascotDef, riposteDef];
