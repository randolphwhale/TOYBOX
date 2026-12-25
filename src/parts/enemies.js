// Stream C. Enemy part definitions (palette category 'enemies'). Models: enemies_models.js, behaviours: enemies_ai.js.
import * as THREE from 'three';
import * as Mdl from './enemies_models.js';
import * as AI from './enemies_ai.js';
import * as Mdl2 from './enemies_models2.js';
import * as AI2 from './enemies_more.js';
import { CLOCKWORK_DEFS } from './enemies_more.js'; // the 16 clockwork course enemies (V1-10)

const N = (label, def, min, max, step = 0.5) => ({ type: 'number', label, default: def, min, max, step });
const B = (label, def) => ({ type: 'bool', label, default: def });

// ---- editor gizmos (cheap overlays) ----
function lineMat(color) { return new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.8, depthTest: false }); }
function patrolGizmo(part) {
  const d = part.props?.patrol ?? 4; const g = new THREE.Group(); if (!(d > 0)) return g;
  const pts = [new THREE.Vector3(0, 0.08, -d), new THREE.Vector3(0, 0.08, d)];
  for (const z of [-d, d]) pts.push(new THREE.Vector3(-0.4, 0.08, z), new THREE.Vector3(0.4, 0.08, z));
  const geo = new THREE.BufferGeometry().setFromPoints(pts);
  g.add(new THREE.LineSegments(geo, lineMat(0xffd23f))); return g;
}
function ringGizmo(r, color = 0xff6b6b, y = 0.08) {
  const g = new THREE.Group(); const pts = [];
  for (let i = 0; i <= 64; i++) { const a = (i / 64) * Math.PI * 2; pts.push(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r)); }
  g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), lineMat(color))); return g;
}
function aimGizmo(len, color = 0xff6b6b, y = 1) {
  const g = new THREE.Group(); const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, y, 0), new THREE.Vector3(0, y, len)]);
  g.add(new THREE.Line(geo, lineMat(color))); return g;
}

function sideGizmo(part) { // patrol line along local X (crab)
  const d = part.props?.patrol ?? 3; const g = new THREE.Group(); if (!(d > 0)) return g;
  const pts = [new THREE.Vector3(-d, 0.08, 0), new THREE.Vector3(d, 0.08, 0)];
  for (const x of [-d, d]) pts.push(new THREE.Vector3(x, 0.08, -0.4), new THREE.Vector3(x, 0.08, 0.4));
  g.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), lineMat(0xffd23f))); return g;
}
function dropGizmo(part) { // Nimbo: vertical drop column + chase range
  const g = ringGizmo(part.props?.range ?? 12, 0x9aa6c8, 0.6);
  g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -12, 0)]), lineMat(0xb5e86a)));
  return g;
}
function boomGizmo(part) { // Rangler: loop path at max reach
  const R = part.props?.reach ?? 9; const pts = [];
  for (let i = 0; i <= 48; i++) { const u = i / 48; pts.push(new THREE.Vector3(u > 0.5 ? -R * 0.4 * Math.sin(u * Math.PI * 2 - Math.PI) : 0, 1, R * Math.sin(Math.PI * u))); }
  const g = ringGizmo(part.props?.range ?? 12); g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), lineMat(0xffb347))); return g;
}

const E = (o) => ({ category: 'enemies', scaleMode: 'uniform', hidden: false, ...o });

export default [
  E({ id: 'enemy_walker', label: 'Wobbler', description: 'Plump plum blob: patrols, turns at ledges and walls, waddles after you when it spots you. Stomp it!',
    size: [1, 1, 1], props: { patrol: N('Patrol distance', 4, 0, 20), speed: N('Speed', 2, 0.5, 6), chase: B('Chase player', true) },
    buildMesh: (part, kit) => Mdl.buildWobbler(kit), create: (part, ctx) => new AI.Wobbler(part, ctx), editorGizmo: (part) => patrolGizmo(part) }),
  E({ id: 'enemy_charger', label: 'Ramrod', description: 'Woolly ram: paws the ground and flashes red, then dashes. Gets dizzy if it rams a wall.',
    size: [1.2, 1.3, 1.6], props: { speed: N('Dash speed', 12, 6, 20, 1), sight: N('Sight range', 10, 3, 24, 1) },
    buildMesh: (part, kit) => Mdl.buildRamrod(kit), create: (part, ctx) => new AI.Ramrod(part, ctx), editorGizmo: (part) => ringGizmo(part.props?.sight ?? 10) }),
  E({ id: 'enemy_flyer', label: 'Flit', description: 'Leaf-rotor puffball: hovers in circles, glows, then swoops at you from above. Ignores gravity.',
    size: [1, 1, 1], props: { radius: N('Hover radius', 2, 0, 8), swoop: B('Swoops', true) },
    buildMesh: (part, kit) => Mdl.buildFlit(kit), create: (part, ctx) => new AI.Flit(part, ctx), editorGizmo: (part) => ringGizmo(part.props?.radius ?? 2, 0x2ec4b6, 0.5) }),
  E({ id: 'enemy_shell', label: 'Shellby', description: 'Banded dome roller. Stomp it into its shell, then kick the shell to bowl over other enemies!',
    size: [1.1, 0.9, 1.1], props: { patrol: N('Patrol distance', 4, 0, 20), speed: N('Speed', 1.6, 0.5, 5), kickSpeed: N('Kick speed', 14, 6, 22, 1), color: { type: 'color', label: 'Shell colour', default: 0x4d8dff } },
    buildMesh: (part, kit) => Mdl.buildShellby(kit, part), create: (part, ctx) => new AI.Shellby(part, ctx), editorGizmo: (part) => patrolGizmo(part) }),
  E({ id: 'enemy_spiky', label: 'Prickle', description: 'Cactus ball with a flower. Ouch to stomp! Beat it with fireballs, shells or a star.',
    size: [1, 1.1, 1], props: { patrol: N('Patrol distance', 3, 0, 20), speed: N('Speed', 1.3, 0.3, 5) },
    buildMesh: (part, kit) => Mdl.buildPrickle(kit), create: (part, ctx) => new AI.Prickle(part, ctx), editorGizmo: (part) => patrolGizmo(part) }),
  E({ id: 'enemy_turret', label: 'Spitter', description: 'Potted pod plant: turns to aim, its mouth glows, then it spits a seed.',
    size: [1, 1.5, 1], props: { interval: N('Fire interval (s)', 2, 0.5, 6, 0.25), range: N('Range', 14, 4, 30, 1), shotSpeed: N('Seed speed', 9, 4, 20, 1), aim: B('Aims at player', true) },
    buildMesh: (part, kit) => Mdl.buildSpitter(kit), create: (part, ctx) => new AI.Spitter(part, ctx),
    editorGizmo: (part) => { const g = ringGizmo(part.props?.range ?? 14); g.add(aimGizmo(2.5, 0xffd23f, 1.05)); return g; } }),
  E({ id: 'enemy_bouncer', label: 'Boing', description: 'Jelly cube on a spring: crouches, then hops toward you.',
    size: [1, 1.3, 1], props: { hop: N('Hop power', 9, 4, 16), range: N('Notice range', 10, 2, 24, 1) },
    buildMesh: (part, kit) => Mdl.buildBoing(kit), create: (part, ctx) => new AI.Boing(part, ctx) }),
  E({ id: 'enemy_chaser', label: 'Shade', description: 'Shy shadow wisp: hides its eyes while you look at it, creeps closer when you turn away.',
    size: [1, 1.4, 1], props: { speed: N('Speed', 4.5, 1, 9) },
    buildMesh: (part, kit) => Mdl.buildShade(kit), create: (part, ctx) => new AI.Shade(part, ctx) }),
  E({ id: 'enemy_bomb', label: 'Fizz', description: 'Shaken soda capsule: waddles close, blinks faster and faster, then POP! Chain reactions welcome.',
    size: [0.8, 1.2, 0.8], props: { fuse: N('Fuse (s)', 2.5, 1, 5, 0.25), radius: N('Blast radius', 3, 1.5, 5), speed: N('Speed', 1.8, 0.5, 4) },
    buildMesh: (part, kit) => Mdl.buildFizz(kit), create: (part, ctx) => new AI.Fizz(part, ctx), editorGizmo: (part) => ringGizmo(part.props?.radius ?? 3, 0xff9a2e) }),
  E({ id: 'enemy_fish', label: 'Snapper', description: 'Underbite fish: lurks in water and leaps out at you. Place it in water.',
    size: [1, 0.9, 1.2], props: { leap: N('Leap power', 14, 8, 22), range: N('Leap range', 6, 2, 12) },
    buildMesh: (part, kit) => Mdl.buildSnapper(kit), create: (part, ctx) => new AI.Snapper(part, ctx), editorGizmo: (part) => ringGizmo(part.props?.range ?? 6, 0x3fb7ff) }),
  E({ id: 'enemy_boss', label: 'Big Grumble', description: 'Crowned boss: charges, jumps and sends out shockwave rings (jump over them!). Stomp it 3 times. Drops the goal star.',
    size: [3, 3.8, 3], scaleMode: 'none', props: { hp: N('Hit points', 3, 1, 9, 1), aggro: N('Wake range', 18, 6, 40, 1) },
    buildMesh: (part, kit) => Mdl.buildGrumble(kit, part), create: (part, ctx) => new AI.Grumble(part, ctx), editorGizmo: (part) => ringGizmo(part.props?.aggro ?? 18, 0xb05cff) }),
  // ---- extras ----
  E({ id: 'enemy_mole', label: 'Diggle', description: 'Hard-hat mole: tunnels under you as a moving dirt mound, rumbles, then pops up. Stomp it while it is up.',
    size: [1, 1, 1], props: { range: N('Hunt range', 10, 3, 24, 1), upTime: N('Time up (s)', 2.2, 0.8, 5, 0.2) },
    buildMesh: (part, kit) => Mdl.buildDiggle(kit), create: (part, ctx) => new AI.Diggle(part, ctx) }),
  E({ id: 'enemy_top', label: 'Whirlz', description: 'Spinning top: careens around and bounces you off the top while spinning. Stomp it when it wobbles dizzy.',
    size: [1, 1.2, 1], props: { speed: N('Speed', 4, 1, 9) },
    buildMesh: (part, kit) => Mdl.buildWhirlz(kit), create: (part, ctx) => new AI.Whirlz(part, ctx) }),
  E({ id: 'enemy_snowball', label: 'Rollo', description: 'Snowball critter: curls up and rolls at you, growing bigger. Shatters on walls and re-forms at home.',
    size: [1, 1, 1], props: { speed: N('Roll speed', 7, 2, 12), range: N('Notice range', 11, 3, 24, 1), regrow: B('Re-forms after shattering', true) },
    buildMesh: (part, kit) => Mdl.buildRollo(kit), create: (part, ctx) => new AI.Rollo(part, ctx) }),
  E({ id: 'enemy_jelly', label: 'Glimmer', description: 'Floating jellyfish: drifts toward you, flickers, then phases out (harmless and untouchable) for a while.',
    size: [1.1, 1.4, 1.1], props: { solidTime: N('Solid time (s)', 2.5, 0.5, 8, 0.25), phaseTime: N('Phased time (s)', 2, 0.5, 8, 0.25) },
    buildMesh: (part, kit) => Mdl.buildGlimmer(kit), create: (part, ctx) => new AI.Glimmer(part, ctx) }),
  // ---- second wave ----
  E({ id: 'enemy_puffer', label: 'Poffer', description: 'Floating pufferfish: puffs up into a spiky ball when you get close. Stomp it only while it is deflated!',
    size: [1, 0.9, 1], props: { range: N('Puff-up range', 3.5, 1.5, 8), puffTime: N('Puffed time (s)', 2.5, 0.5, 6, 0.25), speed: N('Drift speed', 1.2, 0, 4, 0.1), leash: N('Leash distance', 6, 1, 20) },
    buildMesh: (part, kit) => Mdl2.buildPoffer(kit), create: (part, ctx) => new AI2.Poffer(part, ctx), editorGizmo: (part) => ringGizmo(part.props?.range ?? 3.5, 0xffc94d, 0.45) }),
  E({ id: 'enemy_totem', label: 'Stackle', description: 'Hopping totem pole: every stomp knocks out a block. It gets faster as it shrinks. Stomp the head last!',
    size: [1, 2.6, 1], props: { segments: N('Blocks', 3, 0, 5, 1), range: N('Notice range', 9, 2, 24, 1), hop: N('Hop power', 5.5, 3, 10) },
    buildMesh: (part, kit) => Mdl2.buildStackle(kit, part), create: (part, ctx) => new AI2.Stackle(part, ctx) }),
  E({ id: 'enemy_cloud', label: 'Nimbo', description: 'Storm-cloud rider: floats above you and drops spiky seeds (the cloud darkens first). Place it up high; stomp the rider.',
    size: [1.8, 1.7, 1.8], props: { range: N('Chase range', 12, 4, 30, 1), speed: N('Speed', 3.2, 1, 8), interval: N('Drop interval (s)', 2.4, 1, 6, 0.2) },
    buildMesh: (part, kit) => Mdl2.buildNimbo(kit), create: (part, ctx) => new AI2.Nimbo(part, ctx), editorGizmo: (part) => dropGizmo(part) }),
  E({ id: 'enemy_boomerang', label: 'Rangler', description: 'Armadillo sentry: winds up and throws a boomerang that loops back. Jump over it, then stomp him while he waits.',
    size: [1, 1.2, 1], props: { range: N('Sight range', 12, 4, 24, 1), reach: N('Throw reach', 9, 3, 14, 0.5), interval: N('Throw interval (s)', 2.6, 1, 6, 0.2) },
    buildMesh: (part, kit) => Mdl2.buildRangler(kit), create: (part, ctx) => new AI2.Rangler(part, ctx), editorGizmo: (part) => boomGizmo(part) }),
  E({ id: 'enemy_mimic', label: 'Gulpcoin', description: 'A coin... with teeth. Bites if you touch it, then hops after you. Watch for the blink! Stomp it for real coins.',
    size: [1, 1, 1], scaleMode: 'none', props: { range: N('Reveal range', 2.6, 1, 6, 0.2), coins: N('Coins dropped', 3, 0, 8, 1), chase: N('Chase time (s)', 4, 1, 10, 0.5) },
    buildMesh: (part, kit) => Mdl2.buildGulpcoin(kit), create: (part, ctx) => new AI2.Gulpcoin(part, ctx), editorGizmo: (part) => ringGizmo(part.props?.range ?? 2.6, 0xffc61a) }),
  E({ id: 'enemy_magnet', label: 'Magnetle', description: 'Magnet beetle: its magnet glows, then it pulls you in for a couple of seconds. Run away or jump on it!',
    size: [1, 1.2, 1.2], props: { patrol: N('Patrol distance', 3, 0, 20), range: N('Pull range', 8, 3, 16, 0.5), strength: N('Pull strength', 4.5, 1, 9, 0.5), interval: N('Pull interval (s)', 3.5, 1, 8, 0.5) },
    buildMesh: (part, kit) => Mdl2.buildMagnetle(kit), create: (part, ctx) => new AI2.Magnetle(part, ctx), editorGizmo: (part) => { const g = patrolGizmo(part); g.add(ringGizmo(part.props?.range ?? 8, 0xff66cc)); return g; } }),
  E({ id: 'enemy_knight', label: 'Sir Clank', description: 'Sir Clank, a clockwork knight with a shield. Clangs off from the front: stomp, dive or fire at the wind-up key on its back!',
    size: [1.1, 1.5, 1.1], props: { patrol: N('Patrol distance', 3, 0, 20), speed: N('March speed', 2.3, 1, 5), turnRate: N('Turn rate', 1.8, 0.5, 5, 0.1), sight: N('Sight range', 8, 3, 20, 1) },
    buildMesh: (part, kit) => Mdl2.buildKnight(kit), create: (part, ctx) => new AI2.Clanksworth(part, ctx), editorGizmo: (part) => { const g = patrolGizmo(part); g.add(aimGizmo(1.6, 0x4d8dff, 0.7)); return g; } }),
  E({ id: 'enemy_crab', label: 'Sidesnap', description: 'Beach crab: scuttles sideways to line up with you, raises its claws, then pinches. Stomp it after the snap.',
    size: [1.6, 0.85, 1.2], props: { patrol: N('Patrol distance', 3, 0, 20), speed: N('Scuttle speed', 3, 1, 6), reach: N('Pinch reach', 1.7, 1, 3, 0.1), sight: N('Sight range', 7, 2, 16, 1) },
    buildMesh: (part, kit) => Mdl2.buildCrab(kit), create: (part, ctx) => new AI2.Sidesnap(part, ctx), editorGizmo: (part) => sideGizmo(part) }),
  E({ id: 'enemy_golem', inside: { when: ['defeated'], old: ({ drop = 'big_coin' }) => (drop === 'none' ? [] : [{ piece: drop }]) }, label: 'Frostmaul', description: 'Ice golem mini-boss (4 HP): lobs ice boulders and slams lines of ice spikes. After a slam its fists are stuck: stomp the glowing crystal!',
    size: [2.6, 3.6, 2], scaleMode: 'none', props: { hp: N('Hit points', 4, 1, 9, 1), aggro: N('Wake range', 16, 6, 40, 1), drop: { type: 'select', label: 'Drops', options: ['big_coin', 'heart', 'goal_star', 'key', 'none'], default: 'big_coin', showIf: () => false } },
    buildMesh: (part, kit) => Mdl2.buildFrostmaul(kit, part), create: (part, ctx) => new AI2.Frostmaul(part, ctx), editorGizmo: (part) => ringGizmo(part.props?.aggro ?? 16, 0x7ff3ff) }),
  ...CLOCKWORK_DEFS,
];
