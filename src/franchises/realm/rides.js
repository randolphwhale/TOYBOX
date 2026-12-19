// realm Wave 4B rides (defineVehicle on the W3-01 classes). Legacy realm mounts (destrier, pony, boar, griffet, siege turtle, royal
// cart, tourney chicken, dragonling, loomwing, siege balloon) stay in mounts.js.
//   Tourney Chariot  kart: a jousting-yard chariot with pennants and shield hubcaps; the Grimgate Gauntlet's kart
//   Siege Tower      CLASS-UNIQUE tank ('fort'): a rolling timber tower. Stop it and Attack: it becomes a mobile checkpoint, and its
//                    drop-bridge is a ramp to the battlements (walkable top deck in the design). Crushes small foes
//   Battering Ram    tank ('dozer'): a roofed ram on wheels; the ram pushes props and piles, Attack swings it
import { defineVehicle } from '../../systems/vehicles/index.js';
import { BUILDERS } from '../../systems/vehicles/models.js';
import { C } from './common.js';

const FR = 'realm';
const at = (o, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { o.position.set(x, y, z); o.rotation.set(rx, ry, rz); return o; };

const chariotRec = { id: 'realm_vh_tourney_chariot', label: 'Tourney Chariot', class: 'kart', franchise: FR, model: { style: 'tub', c: C.red, a: C.gold },
  stats: { top: 20, acc: 2.8, turn: 2.1, mass: 4, hull: 4 }, traits: [], tier: 1, tags: ['realm', 'kart', 'chariot', 'tourney', 'knight'],
  description: 'Tourney Chariot: a red-and-gold jousting-yard chariot with shield hubcaps and two pennants. Drifts like any kart. The kart of the Grimgate Gauntlet. Press Interact next to it to get in' };
export const tourneyChariot = defineVehicle({ ...chariotRec, buildMesh: (kit, part) => {
  const o = BUILDERS.kart(kit, chariotRec.model, part, chariotRec);
  for (const sx of [-1, 1]) { const s = kit.cyl(0.32, 0.32, 0.06, C.steel, 12); s.rotation.z = Math.PI / 2; s.position.set(sx * 0.86, 0.05, 0.6); o.add(s);
    const p = kit.cyl(0.02, 0.02, 1.1, C.woodDark, 5); p.position.set(sx * 0.5, 0.9, -0.9); o.add(p); o.add(at(kit.box(0.04, 0.22, 0.4, sx < 0 ? C.gold : C.purple), sx * 0.5, 1.34, -0.72)); }
  o.add(at(kit.roundedBox(1.1, 0.5, 0.1, 0.05, C.gold), 0, 0.55, 1.0)); return o; } });

const towerRec = { id: 'realm_vh_siege_tower', label: 'Siege Tower', class: 'tank', franchise: FR, model: { style: 'beam', c: C.wood, a: C.woodDark, t: C.red },
  stats: { top: 5, acc: 6, turn: 0.6, mass: 14, hull: 16 }, traits: ['fort'], tier: 2, body: { radius: 1.8, height: 5 }, camScale: 1.6,
  tags: ['realm', 'siege', 'tower', 'fort', 'checkpoint', 'class unique'],
  description: 'Siege Tower: a rolling timber tower hung with hides. Slow and unstoppable: it crushes small foes and never gets knocked about. Stop and press Attack to drop the bridge: it becomes a mobile checkpoint. Press Interact by the wheel to push it' };
export const siegeTower = defineVehicle({ ...towerRec, buildMesh: (kit, part) => {
  const o = kit.group();
  const base = BUILDERS.tank(kit, towerRec.model, part, towerRec); o.add(base);
  for (let i = 0; i < 4; i++) { const f = kit.box(2.6 - i * 0.12, 1.1, 2.6 - i * 0.12, i % 2 ? C.wood : C.woodDark); f.position.set(0, 1.4 + i * 1.1, 0); o.add(f); }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) o.add(at(kit.box(0.2, 4.6, 0.2, C.woodDark), sx * 1.32, 3.0, sz * 1.32));
  o.add(at(kit.box(2.2, 1.6, 0.1, C.leather), 0, 3.6, -1.38)); // hides
  for (let i = 0; i < 5; i++) o.add(at(kit.box(0.4, 0.5, 0.3, C.woodDark), -1.1 + i * 0.55, 5.9, 1.1)); // crenels
  const br = kit.box(1.8, 0.14, 2.2, C.wood); br.position.set(0, 4.9, 1.7); br.rotation.x = -1.2; o.add(br); // raised bridge
  o.add(at(kit.box(0.1, 0.9, 0.5, C.red), 0, 6.6, 0)); o.add(at(kit.cyl(0.03, 0.03, 2.0, C.woodDark, 5), 0, 5.8, -0.3));
  return o; } });

const ramRec = { id: 'realm_vh_battering_ram', label: 'Battering Ram', class: 'tank', franchise: FR, model: { style: 'beam', c: C.woodDark, a: C.steelDark, t: C.steel },
  stats: { top: 7, acc: 4, turn: 0.9, mass: 10, hull: 12 }, traits: ['dozer'], tier: 2, tags: ['realm', 'siege', 'ram', 'push'],
  description: 'Battering Ram: a hide-roofed ram on six wheels with an iron ram head. The ram shoves props, piles and crates; Attack swings it back. Press Interact next to it to get in' };
export const batteringRam = defineVehicle({ ...ramRec, buildMesh: (kit, part) => {
  const o = BUILDERS.tank(kit, ramRec.model, part, ramRec);
  const roof = kit.cone(1.5, 1.0, C.leather, 4); roof.rotation.y = Math.PI / 4; roof.scale.set(1, 1, 1.8); roof.position.set(0, 1.9, 0); o.add(roof);
  o.add(at(kit.cyl(0.2, 0.2, 3.2, C.wood, 8), 0, 1.1, 0.4, Math.PI / 2)); o.add(at(kit.sphere(0.34, C.steelDark), 0, 1.1, 2.1)); return o; } });

export const RIDES2 = [tourneyChariot, siegeTower, batteringRam].filter(Boolean);
