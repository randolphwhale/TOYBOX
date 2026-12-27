import * as THREE from 'three';
import { box } from '../collision/shapes.js';
import { Entity } from '../play/Entity.js';
import { gameMaterial } from '../gfx/modelMaterial.js';
import { shiftColour, paletteShift } from '../gfx/paletteShades.js';
import { burst, sound, toWorld } from '../gfx/partkit.js';
import { COLORS } from '../core/constants.js';
import { partYaw } from '../core/math.js';
import model, { blocks, burst as pieces, breakPose, bumpPose, seedAt, LOOKS, BREAK_TIME } from '../successor/models/pieces/brick_block.js';
// Bricks that break: BrickEntity plays the legacy Brick (parts/land.js); brick_block is the remade one.
// The remade Brick is made of whole metre blocks: a larger one has more bricks, not larger ones. Bricks that touch and look the same are drawn
// as one wall (terrain/joins.js), and each still breaks by itself.

export class BrickEntity extends Entity {
  constructor(part, ctx) { super(part, ctx); this.bumpT = 0; this.body = this.object3D.getObjectByName('body') || this.object3D; this.broken = false; }
  update(dt) {
    if (this.bumpT > 0) { this.bumpT = Math.max(0, this.bumpT - dt); const k = this.bumpT / 0.22; this.body.position.y = Math.sin(k * Math.PI) * 0.28; }
  }
  shatter(ctx, c) { burst(ctx, 'debris', c, { color: COLORS.brick, count: 10 }); burst(ctx, 'dust', c, { count: 6 }); }
  breakApart(ctx, hit) {
    if (this.broken) return; this.broken = true;
    const c = toWorld(this, 0, 0.5, 0);
    this.shatter(ctx, c, hit); sound(ctx, 'break', { pos: c });
    try { ctx.camera?.shake?.(0.15, 120); } catch (e) {}
    ctx.inside?.fire(this, 'broken'); try { this.setCollidersEnabled(false); } catch (e) {}
    this.object3D.visible = false; this.destroy();
  }
  bump(ctx) { ctx.inside?.fire(this, 'bumped', toWorld(this, 0, 1, 0)); if (this.bumpT <= 0) { this.bumpT = 0.22; sound(ctx, 'kick', { pitch: 0.7, pos: toWorld(this, 0, 0.5, 0) }); } }
  onHit(hit, ctx) {
    const k = hit?.kind;
    if (k === 'head') { if (hit.big || ctx?.player?.hasPowerup?.('grow')) this.breakApart(ctx, hit); else this.bump(ctx); return; }
    if (['pound', 'crush', 'shell', 'explosion'].includes(k)) this.breakApart(ctx, hit);
  }
  onPlayerContact(player, contact, ctx) {
    if (contact?.kind === 'head') {
      if (player?.hasPowerup?.('grow')) this.breakApart(ctx, { kind: 'head' }); else this.bump(ctx);
    } else if (contact?.kind === 'ground' && player?.isPounding) this.breakApart(ctx, { kind: 'pound' });
  }
}

// ---------- the remade brick ----------
const MOST = 14, FLYING = 8; // most blocks along one side of a piece (beyond that they grow with it); most blocks whose bricks fly when it breaks
const hex = (n) => '#' + n.toString(16).padStart(6, '0'), num = (h) => parseInt(h.slice(1), 16);
const SLOTS = model.palette.map((s) => ({ key: s.key, label: s.label, design: s.design }));
const colours = (part) => Object.fromEntries(SLOTS.map((s) => { const pick = part.props?.$look?.palette?.[s.key]; return [s.key, num(pick ? shiftColour(s.design, paletteShift(s.design, pick)) : s.design)]; }));
const sizeOf = (part) => [0, 1, 2].map((i) => Math.abs(+part.scale?.[i]) || 1);
// the metre blocks of a box, each at its bottom centre in the piece's own frame, in metres
function split({ lo, hi }) {
  const size = lo.map((v, i) => hi[i] - v), n = size.map((v) => Math.min(MOST, Math.max(1, Math.round(v)))), step = size.map((v, i) => { const t = v / n[i]; return Math.abs(t - 1) < 1e-3 ? 1 : t; }), out = [];
  for (let x = 0; x < n[0]; x++) for (let y = 0; y < n[1]; y++) for (let z = 0; z < n[2]; z++) out.push({ at: [lo[0] + (x + 0.5) * step[0], lo[1] + y * step[1], lo[2] + (z + 0.5) * step[2]], size: step, edge: !x || !y || !z || x === n[0] - 1 || y === n[1] - 1 || z === n[2] - 1 });
  return out;
}
const own = (part) => { const [w, h, d] = sizeOf(part); return [{ lo: [-w / 2, 0, -d / 2], hi: [w / 2, h, d / 2] }]; };
// the same place in the level always gets the same bricks, whatever the block is joined to
function seedOf(part, [x, y, z]) { const a = partYaw(part), c = Math.cos(a), s = Math.sin(a), p = part.pos || [0, 0, 0], e = 1e-3; return seedAt(p[0] + x * c + z * s + e, p[1] + y + e, p[2] - x * s + z * c + e); }
const NEXT = [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0], [0, -1, 0]];
function cellsOf(part, list) {
  const cells = list.flatMap(split), key = (x, y, z) => [x, y, z].map((v) => Math.round(v * 20 + 1e-4)).join(), at = new Map(cells.map((c) => [key(...c.at), c]));
  for (const c of cells) { c.seed = seedOf(part, c.at); c.next = NEXT.map((d) => { const q = at.get(key(...c.at.map((v, i) => v + d[i] * c.size[i]))); return !!q && q.size.every((v, i) => Math.abs(v - c.size[i]) < 0.02); }); }
  return cells.filter((c) => !c.next.every(Boolean)); // walled in on all six sides: nobody sees it
}
// the mesh is in metres: it undoes the piece's own stretch
const real = (mesh, part) => { const s = sizeOf(part); mesh.material = gameMaterial(mesh.material); mesh.scale.set(1 / s[0], 1 / s[1], 1 / s[2]); return mesh; };
function buildMesh(part, kit, joined) {
  const g = new THREE.Group(), body = joined ? g : new THREE.Group(); body.name = 'body'; if (!joined) g.add(body);
  body.add(real(blocks(cellsOf(part, joined || own(part)), colours(part)), part)); return g;
}

class BrickBlock extends BrickEntity {
  constructor(part, ctx) { super(part, ctx); this.breakable = true; for (let i = 0; i < LOOKS; i++) pieces(i); }
  // while it hops it is not part of its wall
  get apart() { return this.bumpT > 0; }
  bump(ctx) { const was = this.bumpT; super.bump(ctx); if (!was) ctx.worldRef?._joins?.touch(this); }
  update(dt, ctx) {
    if (!(this.bumpT > 0)) return; this.bumpT = Math.max(0, this.bumpT - dt);
    bumpPose(this.object3D, 0.24 * (1 - this.bumpT / 0.22)); this.body.position.y /= this.scale.y; if (!this.bumpT) (ctx || this.ctx).worldRef?._joins?.touch(this);
  }
  shatter(ctx, c, hit) {
    try { ctx.spawn('brick_bits', { pos: this.pos.toArray(), yawRad: this.yaw, scale: this.scale.toArray(), props: { $look: this.part.props?.$look, $hit: aim(this, hit) } }); } catch (e) { console.error(e); }
    burst(ctx, 'dust', c, { count: 6 });
  }
}
// which way the blow goes, in the block's own frame, and where it landed
function aim(e, hit) {
  const k = hit?.kind, up = k === 'head' || (k === 'crush' && hit.dir?.y > 0.5), v = new THREE.Vector3(0, k === 'pound' ? -1 : 1, 0), src = hit?.from?.pos || (hit?.from?.isVector3 ? hit.from : null) || hit?.pos;
  if (!up && k !== 'pound') { if (hit?.dir?.isVector3) v.copy(hit.dir); else if (src) v.copy(e.pos).sub(src).setY(0); if (v.lengthSq() < 1e-4) v.set(0, 1, 0); v.normalize(); }
  const Y = new THREE.Vector3(0, 1, 0), near = src ? new THREE.Vector3().copy(src).sub(e.pos).applyAxisAngle(Y, -e.yaw) : null;
  return { dir: v.applyAxisAngle(Y, -e.yaw).toArray(), near: near?.toArray() || null };
}
// the loose bricks of a broken block: a moment of show, nothing solid
class BrickBits extends Entity {
  constructor(part, ctx) { super(part, ctx, { object3D: new THREE.Group(), colliders: [] }); this.t = 0; this.bits = []; this.fill(ctx); }
  fill(ctx) {
    const { dir = [0, 1, 0], near } = this.part.props?.$hit || {}, s = sizeOf(this.part), col = colours(this.part), from = near || [0, s[1] / 2, 0], far = (c) => Math.hypot(...c.at.map((v, i) => v + (i === 1 ? c.size[1] / 2 : 0) - from[i]));
    const all = cellsOf(this.part, own(this.part)).sort((a, b) => far(a) - far(b)), step = Math.max(1, all.length / FLYING), vis = new THREE.Group(); vis.scale.set(1 / s[0], 1 / s[1], 1 / s[2]); this.object3D.add(vis);
    for (let k = 0; k < all.length && this.bits.length < FLYING; k += step) { const c = all[Math.floor(k)], g = model.build({ ...col, state: 'broken', seed: c.seed }), at = toWorld(this, c.at[0] / s[0], c.at[1] / s[1], c.at[2] / s[2]); let floor = null;
      g.position.set(...c.at); g.scale.set(...c.size); g.traverse((m) => { if (m.isMesh) m.material = gameMaterial(m.material); }); vis.add(g);
      try { const q = ctx.world?.groundAt?.(at.x, at.z, at.y + 0.3, 12, { ignore: new Set([this]) }); if (q && Number.isFinite(q.y)) floor = (q.y - at.y) / c.size[1]; } catch (e) { /* nothing below: they fall away */ }
      const b = { g, o: { dir, floor } }; this.bits.push(b); breakPose(g, 0, b.o); }
  }
  update(dt) { this.t += dt; if (this.t >= BREAK_TIME) return this.destroy(); for (const b of this.bits) breakPose(b.g, this.t, b.o); }
}

export const brickDefs = [
  {
    id: 'brick_block', category: 'land', inside: { when: ['broken', 'bumped'] }, label: 'Brick', description: 'Breaks when ground pounded, hit by a shell or blown up, and when a grown Lad bumps it from below. Made larger, it has more bricks', size: [1, 1, 1], scaleMode: 'xyz', props: {},
    palette: SLOTS, joins: true, joinsInLine: true, hideWash: true, buildMesh, colliders: () => [box(1, 1, 1, [0, 0, 0], { tag: 'brick' })], create: (part, ctx) => new BrickBlock(part, ctx),
  },
  { id: 'brick_bits', hidden: true, category: 'land', label: 'Loose bricks', description: 'The bricks of a broken Brick', size: [1, 1, 1], scaleMode: 'none', props: {}, buildMesh: () => new THREE.Group(), colliders: () => [], create: (part, ctx) => new BrickBits(part, ctx) },
];
