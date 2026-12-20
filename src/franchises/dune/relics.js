// dune Wave 4 relics (timed items) + two power suits (W3-10 suits engine). Each gives the hero a new relation to sunlight or sand:
//   Hand Mirror     25 s: you reflect every sunbeam that hits you (aim it by facing). The Mirror Shield, without the shield.
//   Shade Parasol   20 s: you carry your own shade (Shadow Plates under you switch, Shade Djinn lose their power near you) and
//                   holding Jump while falling glides; sandfalls part around it.
//   Sun Seed        15 s: you carry a little sun: Shadow Plates near you light up, Shade Djinn become hittable, night tombs glow.
//   Cartouche Piece one of four name-tablet pieces (A-D); the fourth assembles the cartouche: a channel / rules flag / a Scarab Key.
//   Sunmirror Suit  always reflects beams; standing in sunlight charges a lance; Action fires the stored light as a short beam
//                   that lights receivers and burns foes (a portable Sun Altar).
//   Dunecaller Suit Action on sand: a sand pillar shoves up under you (lifts you 2.6 m, 2 at once, 9 s); pillars are real solids
//                   that cast shade and block beams. On hard ground it fails with a puff.
import * as THREE from 'three';
import { sensorCyl, box } from '../../collision/shapes.js';
import { Collectible, toWorld, burst, sound } from '../../gfx/partkit.js';
import { defineSuit, suitPid, hasTag } from '../../play/player/suits.js';
import { D, C, glyph, ball, cylC, coneC, torusC, sunDisc } from './models.js';
import { duneRuntime } from './sunmechs.js';
import { lightAt } from './sun.js';
import { BeamDraw, traceBeams } from './beams.js';
import { addKey } from './mechs.js';
import { setSig, toast } from './common.js';

const _a = new THREE.Vector3(), _b = new THREE.Vector3();
const spinG = (kit, y, ...kids) => { const s = kit.group(...kids); s.name = 'spin'; s.position.y = y; return s; };
class Relic extends Collectible {
  constructor(part, ctx, o, fn) { super(part, ctx, o); this.fn = fn; }
  onCollect(ctx) { try { this.fn(ctx, this); } catch (e) { console.error(e); } }
}
const relic = (id, label, description, size, buildMesh, fn, extra = {}) => ({
  id, category: 'items', label, description, size, scaleMode: 'none', tier: extra.tier ?? 0, tags: extra.tags || [], props: extra.props || {},
  buildMesh, colliders: () => [sensorCyl(extra.r ?? 0.5, size[1])],
  create: (part, ctx) => new Relic(part, ctx, { spinRate: extra.spin ?? 2, bobAmp: 0.12, radius: extra.r ?? 0.5, centerY: size[1] / 2 }, fn),
});
const timed = (key, secs, label, color) => (ctx, it) => {
  duneRuntime(ctx); const p = ctx.player; if (!p) return;
  p[key] = Math.max(p[key] || 0, +(it.part.props?.secs ?? secs) || secs);
  const at = toWorld(it, 0, 0.6, 0); sound(ctx, 'powerup', { pos: at, pitch: 1.2 }); burst(ctx, 'sparkle', at, { count: 14, color });
  toast(ctx, `${label} (${Math.round(p[key])} s)`);
};
const SECS = (d) => ({ secs: { type: 'number', label: 'Lasts (s)', default: d, min: 3, max: 120, step: 1 } });

export const handMirror = relic('dune_hand_mirror', 'Hand Mirror', 'For 25 s every sunbeam that hits you bounces off the way you face: carry light around corners, aim it at receivers and foes', [0.8, 1.1, 0.4],
  (part, kit) => { const F = D(kit); const g = kit.group(); const d = cylC(kit, 0.28, 0.28, 0.05, kit.mat(0xe8f4ff, { emissive: 0x9fd8ff, emissiveIntensity: 0.35, metalness: 0.6, roughness: 0.15 }), 20); d.rotation.x = Math.PI / 2; d.position.y = 0.2; g.add(d); const r = torusC(kit, 0.29, 0.04, F.m('gold'), undefined, 20); r.position.y = 0.2; g.add(r); const h = cylC(kit, 0.04, 0.05, 0.3, F.m('gold'), 6); h.position.y = -0.2; g.add(h); return kit.group(spinG(kit, 0.45, g)); },
  timed('_duneMirror', 25, 'Hand Mirror: you reflect sunbeams', 0xbfe6ff), { tags: ['mirror', 'light', 'beam', 'timed'], props: SECS(25) });
export const shadeParasol = relic('dune_shade_parasol', 'Shade Parasol', 'For 20 s you carry your own shade (Shadow Plates switch under you, Shade Djinn weaken) and holding Jump while falling floats you down', [1, 1.4, 1],
  (part, kit) => { const F = D(kit); const g = kit.group(); const c = coneC(kit, 0.5, 0.25, F.m('red'), 10); c.position.y = 0.45; g.add(c); const t = torusC(kit, 0.49, 0.03, F.m('gold'), undefined, 16); t.rotation.x = Math.PI / 2; t.position.y = 0.33; g.add(t); const s = cylC(kit, 0.025, 0.025, 0.8, F.m('clay'), 6); s.position.y = 0.0; g.add(s); return kit.group(spinG(kit, 0.4, g)); },
  timed('_duneShadeT', 20, 'Shade Parasol: your own shade (hold Jump to float)', 0xd94a3a), { tags: ['shade', 'shadow', 'glide', 'parasol', 'timed'], props: SECS(20), r: 0.55 });
export const sunSeed = relic('dune_sun_seed', 'Sun Seed', 'For 15 s you carry a little sun: plates and sails near you count as sunlit, Shade Djinn lose their cover, dark tombs glow', [0.7, 1, 0.7],
  (part, kit) => { const F = D(kit); const g = kit.group(); g.add(ball(kit, 0.2, F.g('glow', 1))); for (let i = 0; i < 3; i++) { const l = coneC(kit, 0.06, 0.22, F.m('turq'), 5); l.position.set(Math.sin(i * 2.1) * 0.18, -0.18, Math.cos(i * 2.1) * 0.18); l.rotation.set(Math.cos(i * 2.1) * 0.7, 0, -Math.sin(i * 2.1) * 0.7); g.add(l); } return kit.group(spinG(kit, 0.45, g), kit.at(kit.sparkleRing(0.38, 0xffd65a), 0, 0.05, 0)); },
  timed('_duneSeedT', 15, 'Sun Seed: you carry the light', 0xffd65a), { tags: ['light', 'sun', 'seed', 'timed'], props: SECS(15), r: 0.45 });

// ------------------------------------------------------------------ Cartouche pieces (a four-part quest collectible)
const cartState = (ctx) => (ctx._duneCart ||= { got: new Set() });
export const cartouche = relic('dune_cartouche', 'Cartouche Piece', 'One of four pieces (A-D) of a name tablet. Collect all four: the cartouche sets its channel and rules flag "cartouche" and drops a Scarab Key on you', [0.8, 1, 0.3],
  (part, kit) => { const F = D(kit); const g = kit.group(); const q = String(part?.props?.piece || 'A'); const tab = kit.roundedBox(0.36, 0.6, 0.08, 0.12, F.m('gold')); g.add(tab); const gl = glyph(kit, ['scarab', 'eye', 'sun', 'loop'][Math.max(0, 'ABCD'.indexOf(q))] || 'sun', 0.3, 'lapis'); gl.position.z = 0.05; g.add(gl); return kit.group(spinG(kit, 0.5, g)); },
  (ctx, it) => {
    const S = cartState(ctx); const q = String(it.part.props?.piece || 'A'); S.got.add(q); const at = toWorld(it, 0, 0.6, 0);
    sound(ctx, 'coin', { pos: at, pitch: 0.8 }); burst(ctx, 'sparkle', at, { count: 10, color: 0xf2b632 });
    try { ctx.objectives?.report?.('collect', { tag: 'cartouche', n: 1 }); } catch (e) {}
    if (S.got.size >= 4 && !S.done) {
      S.done = true; toast(ctx, 'The cartouche is whole! A name returns to the sands.'); setSig(ctx, String(it.part.props?.channel || ''), true);
      try { ctx.rules?.setFlag?.('cartouche', true); ctx.rules?.fire?.('flag', { name: 'cartouche' }); } catch (e) {}
      addKey(ctx, 1); sound(ctx, 'unlock', { pos: at });
    } else toast(ctx, `Cartouche piece ${q} (${S.got.size}/4)`);
  }, { tags: ['quest', 'collect', 'tablet', 'name', 'puzzle'], props: { piece: { type: 'select', label: 'Piece', options: ['A', 'B', 'C', 'D'], default: 'A' }, channel: { type: 'channel', label: 'Channel when whole', default: '' } } });

// ================================================================== SUITS
const onSand = (p) => { const c = p.groundCollider; if (!c) return false; const t = c.owner?.part?.type || ''; return hasTag(c, 'soft') || /sand|dune|desert|quicksand|barchan|oasis|ripple/.test(t) || /dune|sand/.test(c.owner?.part?.props?.style || c.owner?.part?.props?.soil || ''); };
export const SUNMIRROR = defineSuit({
  id: 'sunmirror', label: 'Sunmirror', color: 0xf2b632, accent: 0x9fd8ff, P: 1, aspects: ['light'], tags: ['dune'],
  verb: 'You reflect every sunbeam you touch. Standing in sunlight charges a lance of stored light (faster inside a beam)',
  actionHint: 'Sun lance: fire the stored light as a 0.6 s beam that lights receivers, bridges and braziers and burns foes', limit: 'No charge at night, in shade or during an eclipse',
  course: 'Beam rooms without enough mirrors; dark tombs reached after charging in the courtyard',
  gain(p) { p.suit.data.q = 0; },
  gauge: (p) => Math.min(1, p.suit?.data?.q ?? 0),
  step(p, dt) {
    const d = p.suit.data; p._duneMirror = Math.max(p._duneMirror || 0, 0.25);
    d.acc = (d.acc || 0) - dt; if (d.acc <= 0) { d.acc = 0.2; d.light = lightAt(p.ctx, p.pos, p); }
    if (!(d.lance > 0)) d.q = Math.min(1, (d.q || 0) + dt * (d.light >= 1.5 ? 0.9 : d.light >= 1 ? 0.22 : 0));
    if (d.lance > 0) {
      d.lance -= dt; const ctx = p.ctx; d.draw ||= new BeamDraw(ctx); const f = p.forward || _b.set(Math.sin(p.yaw), 0, Math.cos(p.yaw));
      d.draw.begin(); traceBeams(ctx, p, _a.set(p.pos.x + f.x * 0.6, p.pos.y + 1.1, p.pos.z + f.z * 0.6), _b.set(f.x, 0, f.z).normalize(), 'gold', 2, d.draw); d.draw.end();
      if (d.lance <= 0) d.draw.hide();
    }
    return false;
  },
  action(p) {
    const d = p.suit.data; if (d.lance > 0) return true;
    if ((d.q || 0) < 0.34) { p._audio?.('ui', { pitch: 0.5, volume: 0.3 }); p._burst?.('sparkle', p.pos, { count: 3, color: 0x886633 }); return true; }
    d.q -= 0.34; d.lance = 0.6; p._audio?.('magic', { pitch: 1.5 }); p._move_?.('sunLance'); return true;
  },
  lose(p) { const d = p.suit?.data; d?.draw?.dispose(); if (d) d.draw = null; },
  hurt(p, o) { if (o && (o.element === 'light')) return 'immune'; return undefined; },
});
let pillarMat = null;
export const DUNECALLER = defineSuit({
  id: 'dunecaller', label: 'Dunecaller', color: 0xd9a54e, accent: 0x2a4fa8, P: 1, aspects: ['earth'], tags: ['dune'],
  verb: 'Call the dunes: on sand, a pillar of packed sand shoves up under you (2.6 m, 2 at once, 9 s). Pillars are solid, cast shade and stop sunbeams',
  actionHint: 'On sand: raise a pillar under your feet (it lifts you). Anywhere else: a puff of dust', limit: 'Only from sand; pillars crumble after 9 s',
  course: 'High ledges above sand floors; shading a Shadow Plate; blocking a beam or a Sun Sentry sight line',
  action(p) {
    if (!p.grounded) return false;
    if (!onSand(p)) { p._burst?.('dust', p.pos, { count: 6, color: 0xd9b77a }); p._audio?.('ui', { pitch: 0.5, volume: 0.3 }); return true; }
    const L = p.suitPropsOf?.('dune_pillar') || []; if (L.length >= 2) L[0].remove?.();
    const kit = p.ctx.kit; const g = new THREE.Group();
    pillarMat ||= new THREE.MeshStandardMaterial({ color: 0xd9b26a, roughness: 0.95 });
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.85, 2.6, 10), pillarMat); m.position.y = 1.3; m.castShadow = m.receiveShadow = true; g.add(m);
    if (kit) { const cap = kit.blob ? kit.blob(0.6, 0xe8c98a, undefined, 1.2, 0.25, 1.2) : null; if (cap) { cap.position.y = 2.6; g.add(cap); } }
    const base = p.pos.y - 2.6; const rise = 0.45;
    p.suitProp({ type: 'dune_pillar', tags: ['soft', 'sand'], pos: _a.set(p.pos.x, base, p.pos.z), life: 9, mesh: g, colliders: [box(1.4, 2.6, 1.4, [0, 0, 0], { soft: true })],
      onTick(q) {
        const k = Math.min(1, q.t / rise), lift = 2.6 * k * k * (3 - 2 * k);
        if (lift === q.lift) return;
        q.pos.addScaledVector(q.up, lift - (q.lift || 0)); q.lift = lift;
        q.mesh.position.copy(q.pos); p.ctx.world?._refreshOwner?.(q);
      } });
    p._audio?.('pound', { pitch: 0.7 }); p._burst?.('dust', p.pos, { count: 14, color: 0xe0c084 }); p._move_?.('sandPillar'); return true;
  },
});

class SuitPickup extends Collectible {
  constructor(part, ctx, id) { super(part, ctx, { spinRate: 1.6, bobAmp: 0.12, radius: 0.7, centerY: 0.75 }); this.suitId = id; }
  onCollect(ctx) { try { ctx.player?.giveSuit?.(this.suitId); } catch (e) { console.error(e); } const at = toWorld(this, 0, 0.7, 0); sound(ctx, 'powerup', { pos: at, pitch: 0.95 }); burst(ctx, 'sparkle', at, { count: 18, color: 0xf2b632 }); }
}
function capsule(kit, id) {
  const F = D(kit); const s = kit.group(); s.name = 'spin'; s.position.y = 0.75; const g = kit.group(); g.position.y = -0.55; s.add(g);
  const glass = ball(kit, 0.55, kit.mat(0xfff2cc, { transparent: true, opacity: 0.3 })); glass.position.y = 0.55; glass.castShadow = false; g.add(glass);
  if (id === 'sunmirror') { const d = sunDisc(kit, 0.3); d.position.y = 0.55; g.add(d); const m = cylC(kit, 0.22, 0.22, 0.04, kit.mat(0xe8f4ff, { emissive: 0x9fd8ff, emissiveIntensity: 0.4, metalness: 0.6 }), 16); m.rotation.x = Math.PI / 2; m.position.set(0, 0.55, 0.12); g.add(m); }
  else { const c = cylC(kit, 0.16, 0.24, 0.6, F.m('sand'), 10); c.position.y = 0.35; g.add(c); const t = glyph(kit, 'scarab', 0.22, 'lapis'); t.position.set(0, 0.4, 0.2); g.add(t); }
  const base = cylC(kit, 0.5, 0.55, 0.12, F.m('gold'), 18); base.position.y = -0.05; g.add(base);
  return kit.group(s);
}
const pickup = (id, sd) => ({
  id: 'dune_suit_' + id, category: 'powerups', label: sd.label + ' Suit', tags: ['dune', 'suit', 'power suit', 'costume', id, ...(sd.aspects || [])],
  description: `Power suit. ${sd.verb}. Action: ${sd.actionHint || sd.actionText || sd.verb}`, size: [1.4, 1.5, 1.4], scaleMode: 'none', props: {},
  buildMesh: (part, kit) => capsule(kit, id), colliders: () => [sensorCyl(0.7, 1.4)], create: (part, ctx) => new SuitPickup(part, ctx, id),
});
export const SUIT_POWERUP_IDS = [suitPid('sunmirror'), suitPid('dunecaller')];
export const RELICS = [handMirror, shadeParasol, sunSeed, cartouche, SUNMIRROR && pickup('sunmirror', SUNMIRROR), DUNECALLER && pickup('dunecaller', DUNECALLER)].filter(Boolean);
