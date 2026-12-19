// fold spells (defineSpell) + the hidden `fold_fx` entity (pop-up paper wall).
// Fold Flat, Crane Flock, Ink Wave, Paper Wall, Great Unfold, Confetti Storm, Plane Squadron, Ink Stairway.
import * as THREE from 'three';
import { defineSpell } from '../../systems/api.js';
import { Entity } from '../../play/Entity.js';
import { box } from '../../collision/shapes.js';
import { liveSet, spawnPart } from '../../parts/mech_util.js';
import { C, sheet, tri, pyramid, M } from './models.js';
import { foldFlat } from './status.js';

const FR = 'fold';
const _v = new THREE.Vector3(), _w = new THREE.Vector3();
const fx = (ctx, k, pos, o) => { try { ctx.particles?.burst(k, pos, o); } catch (e) {} };
const sfx = (ctx, n, pos, o) => { try { ctx.audio?.play(n, { pos, ...o }); } catch (e) {} };
const toast = (ctx, s) => { try { ctx.game?.toast?.(s); } catch (e) {} };
const foes = (ctx, pos, r) => ctx.world?.entitiesInRadius?.(pos, r, (e) => e.isEnemy && !e.dead && !e.dying && !e.isProjectile) || [];
const fwdOf = (p) => new THREE.Vector3(Math.sin(p.yaw), 0, Math.cos(p.yaw));
// Wave 4 re-home: every fold spell declares its school / type / aspects (values from SPELL_META)
const META = {
  fold_fold_flat: ['dusk', 'move', ['arcane', 'wind']], fold_crane_flock: ['tempest', 'summon', ['wind', 'summon']], fold_ink_wave: ['tide', 'zone', ['water', 'shadow']],
  fold_paper_wall: ['grove', 'shape', ['shield']], fold_great_unfold: ['clockwork', 'trick', ['arcane']], fold_confetti_storm: ['tempest', 'zone', ['wind', 'arcane']],
  fold_plane_squadron: ['tempest', 'bolt', ['wind']], fold_ink_stairway: ['dusk', 'shape', ['shadow', 'water']],
};
const S = (spec) => { const m = META[spec.id]; return defineSpell({ franchise: FR, ...(m ? { school: m[0], type: m[1], aspects: m[2] } : {}), ...spec }); };

// ============================================================ effect entity (pop-up paper wall)
class FoldFx extends Entity {
  constructor(part, ctx) { super(part, ctx); this.t = 0; this.dur = part.props?.dur ?? 6; this.panels = this.object3D.getObjectByName('panels'); if (this.panels) this.panels.rotation.x = Math.PI / 2; }
  update(dt) { this.t += dt; const k = Math.min(1, this.t * 5); const out = this.t > this.dur - 0.3 ? Math.max(0.02, (this.dur - this.t) / 0.3) : 1; if (this.panels) this.panels.rotation.x = (1 - k * out) * Math.PI / 2; if (this.t >= this.dur) { fx(this.ctx, 'confetti', this.pos.clone().setY(this.pos.y + 1), { count: 10 }); this.destroy(); } }
  onHit() { fx(this.ctx, 'leaf', this.pos.clone().setY(this.pos.y + 1.2), { count: 3, color: C.paper }); }
}
export const fxPart = { id: 'fold_fx', category: 'items', label: 'Paper Effect', hidden: true, size: [3, 2.2, 0.4], scaleMode: 'none', props: {}, tags: [],
  buildMesh: (part, kit) => { const g = kit.group(); const p = kit.group(); p.name = 'panels'; g.add(p); for (let i = 0; i < 4; i++) { const s = sheet(kit, 0.74, 2.2, 0.12, i % 2 ? 'sakura' : 'waves'); s.position.x = -1.1 + i * 0.74; s.rotation.y = i % 2 ? 0.2 : -0.2; p.add(s); } return g; },
  colliders: () => [box(3, 2.2, 0.4)], create: (part, ctx) => new FoldFx(part, ctx) };

// ============================================================ spells
export const foldFlatSpell = S({ id: 'fold_fold_flat', label: 'Fold Flat', color: 0xf7f3ea, glyph: '▭', mana: 30, cooldown: 4, tier: 0, tags: ['flat', 'paper', 'glide', 'secret'],
  description: 'Fold yourself paper-thin for 8 s: slip through Slit Walls, drift down like a sheet, and ride Pinwheel updrafts like a kite',
  cast: (p, ctx, aim, level = 1) => { foldFlat(ctx, 8 + (level - 1) * 3); fx(ctx, 'poof', p.pos.clone().setY(p.pos.y + 0.8), { count: 10 }); sfx(ctx, 'whoosh', p.pos, { pitch: 1.7 }); toast(ctx, 'Folded flat! Slip through slits, catch the wind'); return true; } });

export const craneFlock = S({ id: 'fold_crane_flock', label: 'Crane Flock', color: C.red, glyph: '✈', mana: 35, cooldown: 3, tier: 1, tags: ['homing', 'birds', 'summon', 'origami'],
  description: 'Release a flock of folded cranes that home in on foes',
  cast: (p, ctx, aim, level = 1) => { const n = 4 + level; const f = fwdOf(p); for (let i = 0; i < n; i++) { const a = p.yaw + (i / (n - 1) - 0.5) * 1.6; ctx.combat?.fire('fold_crane_missile', { from: _v.set(p.pos.x, p.pos.y + 1.3, p.pos.z), dir: new THREE.Vector3(Math.sin(a), 0.35, Math.cos(a)).normalize(), owner: p }); } fx(ctx, 'confetti', _w.set(p.pos.x + f.x, p.pos.y + 1.3, p.pos.z + f.z), { count: 12 }); sfx(ctx, 'whoosh', p.pos, { pitch: 1.4 }); return true; } });

export const inkWave = S({ id: 'fold_ink_wave', label: 'Ink Wave', color: C.inkBlue, glyph: '~', mana: 30, cooldown: 2.5, tier: 1, tags: ['water', 'wave', 'soggy', 'douse'],
  description: 'A rolling wave of ink: knocks foes back, makes paper SOGGY and puts out fires ahead of you',
  cast: (p, ctx, aim, level = 1) => {
    const f = fwdOf(p); const dmg = level; for (let i = 1; i <= 5; i++) { const c = _w.set(p.pos.x + f.x * i * 1.4, p.pos.y + 0.5, p.pos.z + f.z * i * 1.4); fx(ctx, 'splash', c, { count: 8, color: C.inkBlue }); try { ctx.elements?.area?.(c, 1.8, 'water', { from: p }); } catch (e) {} }
    for (const e of foes(ctx, _w.set(p.pos.x + f.x * 3.5, p.pos.y, p.pos.z + f.z * 3.5), 4.5)) { try { e.onHit?.({ kind: 'water', element: 'water', damage: dmg, knock: 10, from: p, dir: f.clone(), pos: e.pos.clone() }, ctx); } catch (err) {} }
    sfx(ctx, 'splash', p.pos, { pitch: 0.7 }); return true; } });

export const paperWall = S({ id: 'fold_paper_wall', label: 'Paper Wall', color: C.pink, glyph: '▥', mana: 25, cooldown: 5, tier: 0, tags: ['shield', 'wall', 'barrier', 'defense'],
  description: 'A folding screen pops up in front of you for a few seconds: blocks shots and foes',
  cast: (p, ctx, aim, level = 1) => { const f = fwdOf(p); const e = spawnPart(ctx, 'fold_fx', _w.set(p.pos.x + f.x * 1.8, p.pos.y, p.pos.z + f.z * 1.8), p.yaw, { dur: 5 + level * 1.5 }); fx(ctx, 'confetti', _w.clone().setY(p.pos.y + 1), { count: 8 }); sfx(ctx, 'whoosh', p.pos, { pitch: 1.1 }); return !!e; } });

export const greatUnfold = S({ id: 'fold_great_unfold', label: 'Great Unfold', color: C.gold, glyph: '✧', mana: 45, cooldown: 6, tier: 2, tags: ['fold', 'puzzle', 'stun', 'paper'],
  description: 'A ripple of paper magic: every Fold part nearby flips shape (even soggy ones), soggy paper dries, and paper foes are creased stiff for a moment',
  cast: (p, ctx, aim, level = 1) => {
    const R = 12 + level * 2; let n = 0;
    for (const e of [...liveSet(ctx, 'fold_paper')]) { if (e.alive === false || !e.pos || e.pos.distanceTo(p.pos) > R) continue; if (e.soggyT > 0) { e.soggyT = 0.01; } if (e.isFold && e.flip?.(true)) n++; }
    for (const e of foes(ctx, p.pos, R * 0.7)) { if (e.paper && !e.isBoss) { e.stopT = Math.max(e.stopT || 0, 1 + level * 0.5); fx(ctx, 'sparkle', e.pos.clone().setY(e.pos.y + 1), { count: 5, color: C.gold }); } }
    fx(ctx, 'ring', p.pos.clone().setY(p.pos.y + 0.3), { size: R, color: C.gold }); sfx(ctx, 'cast', p.pos); toast(ctx, n ? `Great Unfold! ${n} paper part${n === 1 ? '' : 's'} refolded` : 'Great Unfold!'); return true; } });

export const confettiStorm = S({ id: 'fold_confetti_storm', label: 'Confetti Storm', color: C.yellow, glyph: '✳', mana: 40, cooldown: 5, tier: 2, tags: ['area', 'stun', 'party', 'blast'],
  description: 'A blizzard of razor-cut confetti all around you: damages and dazzles every foe nearby',
  cast: (p, ctx, aim, level = 1) => { const c = p.pos.clone().setY(p.pos.y + 1); for (const e of foes(ctx, p.pos, 5 + level)) { try { e.onHit?.({ kind: 'slash', damage: 1 + level, knock: 6, from: p, dir: _v.set(e.pos.x - p.pos.x, 0, e.pos.z - p.pos.z).normalize().clone(), pos: e.pos.clone() }, ctx); } catch (err) {} if (!e.dead && !e.isBoss) e.stopT = Math.max(e.stopT || 0, 1.2); }
    for (let i = 0; i < 4; i++) fx(ctx, 'confetti', c, { count: 30 }); fx(ctx, 'ring', c, { size: 5 + level, color: C.yellow }); sfx(ctx, 'cheer', p.pos); return true; } });

export const planeSquadron = S({ id: 'fold_plane_squadron', label: 'Plane Squadron', color: C.blue, glyph: '➤', mana: 30, cooldown: 2.5, tier: 1, tags: ['homing', 'planes', 'missile'],
  description: 'Three paper darts that seek and pierce foes',
  cast: (p, ctx, aim, level = 1) => { const n = 2 + level; for (let i = 0; i < n; i++) { const a = p.yaw + (i - (n - 1) / 2) * 0.25; ctx.combat?.fire('fold_plane_dart', { from: _v.set(p.pos.x, p.pos.y + 1.4, p.pos.z), dir: new THREE.Vector3(Math.sin(a), 0.1, Math.cos(a)).normalize(), owner: p }); } sfx(ctx, 'whoosh', p.pos, { pitch: 1.6 }); return true; } });

export const inkStairway = S({ id: 'fold_ink_stairway', label: 'Ink Stairway', color: C.ink, glyph: '↗', mana: 35, cooldown: 6, tier: 2, tags: ['platform', 'stairs', 'bridge', 'ink'],
  description: 'Paint a rising staircase of ink steps ahead of you (they fade after a while)',
  cast: (p, ctx, aim, level = 1) => { const f = fwdOf(p); for (let i = 1; i <= 5 + level; i++) spawnPart(ctx, 'fold_ink_step', _w.set(p.pos.x + f.x * i * 1.5, p.pos.y + i * 0.8 - 0.2, p.pos.z + f.z * i * 1.5), p.yaw, { life: 6 + level * 2 + i * 0.15 }); sfx(ctx, 'splash', p.pos, { pitch: 1.3 }); return true; } });

export const SPELLS = [foldFlatSpell, craneFlock, inkWave, paperWall, greatUnfold, confettiStorm, planeSquadron, inkStairway];
