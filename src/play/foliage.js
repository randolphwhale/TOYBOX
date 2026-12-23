import * as THREE from 'three';
import { burst } from '../gfx/partkit.js';
import { sfx } from '../parts/mech_util.js';
import { rustleAt } from '../gfx/modelMaterial.js';
// Leaves that Pip brushes through: they shake, rustle, and a few drop. Any piece without its own behaviour gets this by declaring
// def.foliage: (part) => leaf colour, and flagging the colliders inside its leaves {foliage: true}. A leafy top you stand on rustles when landed on.
const _at = new THREE.Vector3(), _c = new THREE.Color();
export function rustle(ctx, pos, color, strength = 1) {
  rustleAt(pos, strength);
  burst(ctx, 'leaves', pos, { count: strength > 0.8 ? 7 : 3, color: _c.set(color).getHex() });
  sfx(ctx, 'rustle', pos.clone(), { pitch: 0.92 + Math.random() * 0.16, volume: 0.35 + 0.4 * strength }); // determinism-ok: sound only
}
const AGAIN = 0.4, BRUSH = 1.2; // seconds between rustles while moving faster than BRUSH m/s inside
export function attachFoliage(e, def) {
  let last = -9, stood = -9;
  e.onPlayerContact = (p, k, ctx) => {
    if (!k.collider?.flags.foliage) return;
    const now = ctx.time; if (last > now) last = -9; if (stood > now) stood = -9; // rewound
    let enter = false;
    if (k.kind === 'ground') { enter = now - stood > 0.3; stood = now; if (!enter) return; }
    else if (k.kind === 'overlap') enter = k.first;
    else return;
    if (now - last < (enter ? 0.15 : AGAIN) || !enter && p.vel.length() < BRUSH) return;
    last = now; _at.copy(p.pos); _at.y += (p.height || 1.6) * (k.kind === 'ground' ? 0.1 : 0.55);
    rustle(ctx, _at, def.foliage(e.part), enter ? 1 : 0.6);
  };
}
