// fold Wave 4 exploration pieces on the quest (Metroidvania) kit (src/parts/kit_quest.js; ids forced to mv_*).
//   Gate style 'fold' (Folding screen): card posts, a red-banded lintel and a folded paper crown; breaks into paper scraps.
//   Abilities: Crane Wings (gives the Crane Suit: gates that need suit:fold_crane want it worn), Flatfold Charm (gives the
//     Flatfolk suit 'foldling': slip slits and Flat Lanes).
//   Key items: Royal Seal (stamps open Wax-Seal Doors), Bone Folder (Master Crease's tool: opens the Dojo Screen).
//   Parts: Wax-Seal Door, Dojo Screen, Crane Gap Screen, Torn-Paper Wall (breakable), Crane Wings / Flatfold Charm shrines,
//     Royal Seal / Bone Folder pedestals, Paper Lantern Save (mv_save_station in the fold style).
import * as THREE from 'three';
import { defineAbility, defineKeyItem, registerGateStyle, mvGate, mvPickup, mvBreakable } from '../../parts/kit_quest.js';
import { C } from './models.js';

function screenFrame(kit, { w, h, d }) {
  const g = kit.group(); const pw = 0.55;
  for (const s of [-1, 1]) {
    const post = kit.roundedBox(pw, h + 0.4, d, 0.05, C.card); post.position.set(s * (w / 2 + pw / 2), (h + 0.4) / 2, 0); g.add(post);
    for (let y = 0.5; y < h; y += 0.9) { const band = kit.box(pw + 0.06, 0.08, d + 0.06, C.cardDark); band.position.set(s * (w / 2 + pw / 2), y, 0); g.add(band); }
    const foot = kit.box(pw + 0.3, 0.3, d + 0.3, C.kraftDark); foot.position.set(s * (w / 2 + pw / 2), 0.15, 0); g.add(foot);
  }
  const lintel = kit.roundedBox(w + 2 * pw + 0.5, 0.6, d + 0.2, 0.05, C.kraft); lintel.position.set(0, h + 0.5, 0); g.add(lintel);
  const red = kit.box(w + 2 * pw + 0.52, 0.16, d + 0.24, C.red); red.position.set(0, h + 0.5, 0); g.add(red);
  // folded paper crown: three pyramids
  for (const x of [-w / 3, 0, w / 3]) { const p = kit.mesh(new THREE.ConeGeometry(0.4, 0.8, 4), x === 0 ? C.red : C.paper); p.rotation.y = Math.PI / 4; p.position.set(x, h + 1.2, 0); g.add(p); }
  return g;
}
registerGateStyle('fold', { label: 'Folding screen', frame: C.card, trim: C.red, glow: C.yellow, stone: 'paper', shape: 'slab', breakFx: 'paper', sound: 'paper', build: screenFrame });

defineAbility({ id: 'fold_crane_wings', label: 'Crane Wings', color: 0xf7f3ea, icon: 'glide', kind: 'suit', suit: 'fold_crane', franchise: 'fold', gateWord: 'crane gaps',
  verb: 'Wear the Crane Suit: two wing-flaps in mid-air, then hold {jump} to glide; updrafts lift you twice as hard',
  blurb: 'A thousand folded feathers. The Crane Suit: flaps, glides and double updraft lift.' });
defineAbility({ id: 'fold_flatfold', label: 'Flatfold Charm', color: 0x2b6cff, icon: 'shrink', kind: 'suit', suit: 'foldling', franchise: 'fold', gateWord: 'slits and Flat Lanes',
  verb: 'Wear the Flatfolk suit: fold yourself flat to slip through slits and walk into Flat Lane murals',
  blurb: 'A charm creased a hundred times. Fold flat at will.' });
defineKeyItem({ id: 'fold_royal_seal', label: 'Royal Seal', color: 0xe8443a, icon: 'key', franchise: 'fold', blurb: 'The Paper Empress\'s own stamp: presses open every Wax-Seal Door in the kingdom.' });
defineKeyItem({ id: 'fold_bone_folder', label: 'Bone Folder', color: 0xf2ead8, icon: 'key', franchise: 'fold', blurb: 'Master Crease\'s smoothing tool. The Dojo Screen opens for whoever carries it.' });

const F = 'fold';
export const QUEST_DEFS = [
  mvGate({ id: 'mv_fold_wax_seal_door', label: 'Wax-Seal Door', franchise: F, kind: 'door', need: 'item:fold_royal_seal', size: [3, 3.6, 0.9], tags: ['fold', 'paper', 'seal', 'wax'],
    description: 'A paper screen door sealed with a fat red wax stamp. The Royal Seal presses it open (it stays open in this save).' }),
  mvGate({ id: 'mv_fold_dojo_screen', label: 'Dojo Screen', franchise: F, kind: 'barrier', need: 'item:fold_bone_folder', size: [4, 3.4, 0.9], tags: ['fold', 'paper', 'dojo', 'screen'],
    description: 'Master Crease\'s sliding screen. Only someone carrying the Bone Folder may pass.' }),
  mvGate({ id: 'mv_fold_crane_screen', label: 'Crane Gap Screen', franchise: F, kind: 'barrier', need: 'ability:fold_crane_wings | ability:glide', size: [4, 3.6, 0.9], tags: ['fold', 'paper', 'crane', 'glide'],
    description: 'A screen painted with flying cranes, at the edge of a gap too long to jump. It slides aside for a hero wearing the Crane Suit (or one who can glide).' }),
  mvBreakable({ id: 'mv_fold_torn_wall', label: 'Torn-Paper Wall', franchise: F, by: 'any', size: [3, 3, 0.4], face: 'paper', tags: ['fold', 'paper', 'secret', 'tear'],
    description: 'A paper wall with a tell-tale tear: hit it (or dash, or pound) and it rips open on a secret.' }),
  mvPickup({ id: 'mv_fold_crane_wings', look: 'crane', label: 'Crane Wings Shrine', franchise: F, grant: 'ability:fold_crane_wings', tags: ['fold', 'crane', 'suit'], description: 'A shrine with a folded crane: take it to wear the Crane Suit (flaps, glide, double updraft lift).' }),
  mvPickup({ id: 'mv_fold_flatfold_charm', label: 'Flatfold Charm Shrine', franchise: F, grant: 'ability:fold_flatfold', tags: ['fold', 'flat', 'suit'], description: 'A shrine with a much-creased charm: take it to fold flat at will (slits, Flat Lanes).' }),
  mvPickup({ id: 'mv_fold_royal_seal', look: 'wax_seal', label: 'Royal Seal', franchise: F, grant: 'item:fold_royal_seal', tags: ['fold', 'seal', 'key'], description: 'The Royal Seal: opens every Wax-Seal Door.' }),
  mvPickup({ id: 'mv_fold_bone_folder', look: 'bone_folder', label: 'Bone Folder', franchise: F, grant: 'item:fold_bone_folder', tags: ['fold', 'tool', 'key'], description: 'Master Crease\'s Bone Folder: opens the Dojo Screen.' }),
].filter(Boolean);
