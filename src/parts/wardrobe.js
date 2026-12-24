// Clothes to find, and the changing room. What Pip owns and wears is ctx.wardrobe (systems/wardrobe.js).
import { box, sensorCyl } from '../collision/shapes.js';
import { Collectible, toWorld, burst, sound, P } from '../gfx/partkit.js';
import { pickupFields } from '../systems/tuning.js';
import { lockInput } from '../systems/npc.js';
import { clothesName } from '../play/player/pipwear.js';
import { Mech, toast } from './mech_util.js';
import { clothesMesh, isWholeOutfit, roomMesh, roomBoxes, ownCurtain, drawCurtain, ROOM_PALETTE } from '../gfx/remadeWardrobe.js';

// ---------------------------------------------------------------- clothes to find
const THEN = [{ value: 'both', label: 'Add to his wardrobe and put on' }, { value: 'own', label: 'Add to his wardrobe' }, { value: 'wear', label: 'Only put on' }];
class ClothesEntity extends Collectible {
  constructor(part, ctx) {
    const gives = P(part).gives || 'hat:cap', all = isWholeOutfit(gives), stands = all || gives.startsWith('hat:'), dress = all && ctx.wardrobe?.rec.outfits?.[gives.slice(7)]?.wear;
    super(dress ? { ...part, props: { ...part.props, dress } } : part, ctx, { spinRate: all ? 0.9 : 1.4, bobAmp: stands ? 0 : 0.04, radius: all ? 0.75 : 0.55, centerY: all ? 0.75 : 0.6 });
    this.gives = gives;
  }
  onCollect(ctx) {
    const W = ctx.wardrobe, then = P(this.part).then || 'both', key = this.gives, colours = P(this.part).colours || null, new_ = !W?.owns(key);
    if (then !== 'wear') W?.give(key, { colours }); if (then !== 'own') W?.putOn(key, colours);
    const name = clothesName(key, W?.rec.outfits).replace(/^the /, ''), said = name[0].toUpperCase() + name.slice(1);
    toast(ctx, then === 'wear' ? said : new_ ? `${said}: in your wardrobe now` : `${said}: you have this already`);
    const p = toWorld(this, 0, this.centerY, 0); sound(ctx, 'equip', { pos: p }); burst(ctx, 'sparkle', p, { count: 12, color: 0xfff2a8 });
  }
}

// ---------------------------------------------------------------- the changing room
// Pip steps in, the curtain closes, the wardrobe opens. Then the curtain opens and he walks out. He has to leave before it starts again.
const DRAW = 0.55, STEP = 0.35, FLOOR = 0.1; // seconds to draw the curtain, seconds he stands in there first, height of the floor
class ChangingRoomEntity extends Mech {
  constructor(part, ctx) {
    super(part, ctx); this.k = 0; this.phase = 'idle'; this.wait = 0; this.left = true; this.cloth = ownCurtain(this.object3D);
    this.lock = { name: 'changingRoom', update: () => { if (this.phase === 'close' || this.phase === 'menu') lockInput(ctx.input); } }; this.unlock = ctx.registerSystem?.(this.lock, { phase: 'pre', name: 'changingRoom' });
  }
  // his outline does not show through while he changes. Only what this room switched off is switched on again
  shy(on) { const s = this.player?.model?.silhouette; if (on === !!this.hid || (on && !s?.enabled)) return; if (s) s.enabled = !on; this.hid = on; }
  dispose() { this.shy(false); this.unlock?.(); this.cloth?.dispose(); super.dispose?.(); }
  inside(l) { return !!l && Math.abs(l.x) < 0.78 && l.z > -0.85 && l.z < 0.55 && l.y > -0.1 && l.y < 1.2; }
  step(dt, ctx) {
    const W = ctx.wardrobe, p = this.player, l = this.playerLocal(), inn = !!p && !p.dead && !p.mounted && this.inside(l), was = this.k;
    if (!inn) { this.left = true; this.wait = 0; if (this.phase !== 'idle') this.phase = 'idle'; }
    if (this.phase === 'idle') {
      if (inn && this.left && p.grounded) {
        W?.atRoom();
        if ((this.wait += dt) > STEP) { this.wait = 0; this.left = false; if (W && ['auto', 'any', 'rooms'].includes(W.when)) { if (W.mayChange()) { this.phase = 'close'; this.sfx('whoosh', { pitch: 0.8, volume: 0.5 }); } else toast(ctx, 'Nothing to change into yet'); } }
      }
      this.k = Math.max(0, this.k - dt / DRAW);
    } else {
      W?.atRoom();
      const to = this.world(0, FLOOR, -0.12), n = 1 - Math.exp(-dt * 8), turn = this.yaw - p.yaw; // to the middle, facing the way out
      p.pos.lerp(to, n); p.yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * n; p.vel.x = p.vel.z = 0; p._apiMoved = true;
      if (this.phase === 'close' && (this.k = Math.min(1, this.k + dt / DRAW)) === 1) {
        this.phase = 'menu'; if (!W.open({ onClose: () => { this.phase = 'idle'; this.sfx('whoosh', { volume: 0.5 }); this.burst('sparkle', this.world(0, 1.2, 0.3), { count: 10, color: 0xfff2a8 }); } })) this.phase = 'idle';
      }
    }
    this.shy(this.k > 0.4 && inn);
    if (this.k !== was) drawCurtain(this.object3D, this.k, (this.k - was) / dt * DRAW);
  }
}

export default [
  {
    id: 'clothes_item', category: 'items', label: 'Clothes', description: 'Something to wear: Pip gets it by touching it', size: [0.9, 1, 0.9], scaleMode: 'uniform', scaleLimits: [0.5, 4], tags: ['clothes', 'hat', 'outfit', 'costume', 'wardrobe', 'wear', 'shirt', 'boots'],
    props: {
      gives: { type: 'text', label: 'Clothes', default: 'hat:cap', hidden: true }, colours: { type: 'object', label: 'Colours', hidden: true }, dress: { type: 'object', label: 'What the outfit looks like', hidden: true },
      then: { type: 'select', label: 'When he gets it', options: THEN, default: 'both', tip: 'Clothes in his wardrobe are his to put on and take off. With \u201cOnly put on\u201d they are gone once he takes them off.' },
      ...pickupFields(),
    },
    buildMesh: (part) => clothesMesh(part), colliders: (part) => (isWholeOutfit(P(part).gives) ? [sensorCyl(0.75, 1.5)] : [sensorCyl(0.55, 1.2)]),
    create: (part, ctx) => new ClothesEntity(part, ctx),
  },
  {
    id: 'changing_room', category: 'contraptions', label: 'Changing Room', description: 'Step in and the curtain closes: Pip can change his clothes', size: [2.66, 3.58, 2.08], scaleMode: 'uniform', scaleLimits: [0.8, 3], tags: ['clothes', 'wardrobe', 'curtain', 'outfit', 'dress', 'booth'],
    props: {}, palette: ROOM_PALETTE, paletteKeeps: ['#ffffff', '#ffc824'], noTempo: true, // the mirror and the brass hook keep their colours; it waits for Pip by itself
    buildMesh: (part) => roomMesh(part), colliders: () => roomBoxes().map(({ size, pos }) => box(...size, pos)),
    create: (part, ctx) => new ChangingRoomEntity(part, ctx),
  },
];
