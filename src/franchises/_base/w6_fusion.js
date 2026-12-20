// Wave 6 content (W6 stream 'fusion', W6-05 Spell Fusion). Default-export an array of part defs.
//   fusion_tome   - enables Spell Fusion for the level (systems/fusion.js): cast two different spells within the window to fuse
//                   them. Walk up to the tome to read the discovered list (29 fusions, saved in localStorage toybox.fusion.v1).
//   fusion_primer - practice pad: step on it to swap your spell deck to a preset of five spells built for fusing.
// Also exports `fusionShowcase` (a small arena level with a tome, four primer pads and targets).
import * as THREE from 'three';
import { Mech, num, bool, str, burst, sfx, toast } from '../../parts/mech_util.js';
import { box, sensorCyl } from '../../collision/shapes.js';
import { acquireFusion, releaseFusion, bookData, ASPECTS, aspectsOf } from '../../systems/fusion.js';
import { fusionUI } from '../../ui/hud/fusion.js';
import { getSpell } from '../../systems/api.js';

const ORB_COLS = ['fire', 'ice', 'water', 'shock', 'wind', 'earth', 'light', 'shadow'].map((k) => ASPECTS[k].color);
const G = {};
const sharedGeo = (name, make) => { let g = G[name]; if (!g) { g = make(); g.userData.shared = true; G[name] = g; } return g; };
const _v = new THREE.Vector3();

// ------------------------------------------------------------------ fusion tome
class FusionTome extends Mech {
  constructor(part, ctx) {
    super(part, ctx);
    this.sys = acquireFusion(ctx, { owner: this, window: num(part, 'window', 1.5) });
    this.radius = num(part, 'readRadius', 3.2); this.near = false; this.lastCount = 0;
    this.ui = fusionUI();
    if (bool(part, 'announce', true)) { this._announce = 1.2; }
  }
  step(dt, ctx) {
    const r = this.refs, s = this.sys; const t = this.t;
    if (this._announce > 0) { this._announce -= dt; if (this._announce <= 0) toast(ctx, 'Spell Fusion is active: cast two different spells quickly to fuse them!'); }
    if (r.book) { r.book.position.y = 1.25 + Math.sin(t * 2) * 0.06; r.book.rotation.y = Math.sin(t * 0.7) * 0.25; }
    const flash = s?.flashT || 0;
    if (r.orbit) { r.orbit.rotation.y = t * (0.8 + flash * 6); r.orbit.scale.setScalar(1 + flash * 0.5); }
    if (r.glyph) { r.glyph.rotation.y = -t * 1.5; r.glyph.scale.setScalar(1 + flash * 0.8 + Math.sin(t * 3) * 0.05); }
    if (s && s.count !== this.lastCount) { this.lastCount = s.count; burst(ctx, 'sparkle', _v.set(this.pos.x, this.pos.y + 1.6, this.pos.z), { count: 12, color: 0xffe9a8 }); }
    // reading the tome
    const p = ctx.player; let near = false;
    if (p && !p.dead && p.pos) { const dx = p.pos.x - this.pos.x, dz = p.pos.z - this.pos.z; near = dx * dx + dz * dz < this.radius * this.radius && Math.abs(p.pos.y - this.pos.y) < 3; }
    if (near !== this.near) { this.near = near; if (s) s.bookNear = Math.max(0, (s.bookNear || 0) + (near ? 1 : -1)); if (near) sfx(ctx, 'ui', this.pos, { pitch: 1.3 }); }
    if (near) this.ui.book(bookData(s?.window ?? 1.5)); else if (s && !(s.bookNear > 0)) this.ui.book(null);
  }
  dispose() {
    try { if (this.near && this.sys) this.sys.bookNear = Math.max(0, this.sys.bookNear - 1); this.ui.book(null); } catch (e) {}
    try { releaseFusion(this.ctx, this); } catch (e) { console.error(e); }
    this.sys = null; super.dispose?.();
  }
}
const fusionTome = {
  id: 'fusion_tome', category: 'spells', label: 'Fusion Tome', tier: 1, tags: ['fusion', 'magic', 'spell', 'combo', 'book', 'rules'],
  description: 'Turns on Spell Fusion for this level: cast two different spells within 1.5 s to fuse them (Fire + Wind = Firestorm, Ice + Water = Glacier Bloom... 29 in all). Walk up to it to read the fusions you have discovered.',
  size: [1.4, 2, 1.4], scaleMode: 'none',
  props: {
    window: { type: 'number', label: 'Fusion window (s)', default: 1.5, min: 0.5, max: 4, step: 0.25 },
    readRadius: { type: 'number', label: 'Read distance (m)', default: 3.2, min: 1, max: 10, step: 0.5 },
    announce: { type: 'bool', label: 'Announce at start', default: true },
  },
  buildMesh: (part, kit) => {
    const g = kit.group();
    g.add(kit.cyl(0.55, 0.65, 0.18, 0x6a5a7a, 10), kit.at(kit.cyl(0.24, 0.34, 0.75, 0x8a7a9a, 8), 0, 0.18), kit.at(kit.cyl(0.5, 0.36, 0.14, 0x6a5a7a, 10), 0, 0.92));
    const book = kit.group(); book.position.y = 1.25; book.rotation.x = -0.35;
    const cover = kit.roundedBox(1.0, 0.08, 0.72, 0.03, 0x5a2a8a); cover.position.y = -0.06; book.add(cover);
    for (const sx of [-1, 1]) { const pg = kit.roundedBox(0.46, 0.08, 0.64, 0.03, 0xfff3d6); pg.position.set(sx * 0.24, 0, 0); pg.rotation.z = -sx * 0.12; book.add(pg); }
    const clasp = kit.box(0.06, 0.12, 0.74, 0xc9a24a); clasp.position.y = -0.04; book.add(clasp);
    g.add(book);
    const glyph = kit.group(); glyph.position.y = 1.62;
    const ring = new THREE.Mesh(sharedGeo('tomeRing', () => { const t = new THREE.TorusGeometry(0.22, 0.025, 6, 28); t.rotateX(Math.PI / 2); return t; }), kit.glow(0xffe9a8, { opacity: 0.9 }));
    const gem = new THREE.Mesh(sharedGeo('tomeGem', () => new THREE.OctahedronGeometry(0.12, 0)), kit.glow(0xc58cff)); gem.position.y = 0.05;
    glyph.add(ring, gem); g.add(glyph);
    const orbit = kit.group(); orbit.position.y = 1.35;
    ORB_COLS.forEach((c, i) => { const a = (i / ORB_COLS.length) * Math.PI * 2; const o = new THREE.Mesh(sharedGeo('tomeOrb', () => new THREE.SphereGeometry(0.07, 10, 8)), kit.glow(c)); o.position.set(Math.cos(a) * 0.85, Math.sin(i * 1.3) * 0.12, Math.sin(a) * 0.85); orbit.add(o); });
    g.add(orbit);
    const halo = kit.sparkleRing(0.75, 0xc58cff); halo.position.y = 0.2; g.add(halo);
    g.userData.refs = { book, orbit, glyph };
    return g;
  },
  colliders: () => [box(1.0, 1.0, 1.0)],
  create: (part, ctx) => new FusionTome(part, ctx),
};

// ------------------------------------------------------------------ fusion primer pad
export const PRIMER_PRESETS = {
  elements: { label: 'Elements', spells: ['fireball', 'ice_bolt', 'bubble_trap', 'gust', 'chain_lightning'] },
  wild: { label: 'Wild Magic', spells: ['quake', 'star_rain', 'heal', 'time_slow', 'levitate'] },
  trickster: { label: 'Trickster', spells: ['blink', 'summon_sprite', 'shield_bubble', 'treasure_magnet', 'sparkle_nova'] },
  guardian: { label: 'Guardian', spells: ['fireball', 'quake', 'shield_bubble', 'heal', 'time_slow'] },
};
const PRESET_IDS = Object.keys(PRIMER_PRESETS);
const presetSpells = (k) => (PRIMER_PRESETS[k] || PRIMER_PRESETS.elements).spells.filter((id) => !!getSpell(id));
const spellColor = (id) => getSpell(id)?.color ?? 0xc58cff;

class FusionPrimer extends Mech {
  constructor(part, ctx) { super(part, ctx); this.preset = str(part, 'preset', 'elements', PRESET_IDS); this.on = false; this.cool = 0; }
  step(dt, ctx) {
    const r = this.refs, t = this.t;
    if (r.cards) { r.cards.rotation.y = t * 0.9; r.cards.position.y = 1.0 + Math.sin(t * 2) * 0.08; }
    if (this.cool > 0) this.cool -= dt;
    const l = this.playerLocal(); const on = !!l && Math.hypot(l.x, l.z) < 1.15 && l.y > -0.3 && l.y < 1.4;
    if (on && !this.on && this.cool <= 0) this.apply(ctx);
    this.on = on;
  }
  apply(ctx) {
    const S = ctx.spells; if (!S) return;
    this.cool = 1;
    const list=S.previewDeck(presetSpells(this.preset));
    if (!list.length) {toast(ctx,'None of these spells can be used here.');return}
    const cards=S.mode==='deck'?S.library:S.deck;
    const same=cards.length===list.length && list.every((id,i)=>cards[i].id===id&&!cards[i].loan);
    if (same) { toast(ctx, `${PRIMER_PRESETS[this.preset].label} deck already equipped.`); return; }
    // A drawing slot has no card to remove. Replace the library once, even
    // during a reshuffle, and never discard a bar for a forbidden preset.
    if (!S.setDeck(list)) return;
    S.select(0);S.addMana(S.maxMana);
    const asp = list.map((id) => ASPECTS[[...aspectsOf(getSpell(id))][0]]?.label || '?');
    toast(ctx, `${PRIMER_PRESETS[this.preset].label} deck: ${asp.join(', ')}`);
    const p = _v.set(this.pos.x, this.pos.y + 1, this.pos.z);
    burst(ctx, 'ring', p, { color: 0xc58cff, size: 1.4 }); burst(ctx, 'sparkle', p, { count: 18, color: 0xffe9a8 }); sfx(ctx, 'powerup', this.pos, { pitch: 1.2 });
  }
}
const fusionPrimer = {
  id: 'fusion_primer', category: 'spells', label: 'Fusion Primer Pad', tier: 1, tags: ['fusion', 'magic', 'spell', 'deck', 'pad', 'practice'],
  description: 'Step on it to swap your spell deck to a preset of five spells chosen for fusing (Elements, Wild Magic, Trickster, Guardian).',
  size: [2.4, 1.6, 2.4], scaleMode: 'none',
  props: { preset: { type: 'select', label: 'Deck preset', options: PRESET_IDS, default: 'elements' } },
  buildMesh: (part, kit) => {
    const preset = PRESET_IDS.includes(part?.props?.preset) ? part.props.preset : 'elements';
    const g = kit.group();
    g.add(kit.cyl(1.15, 1.25, 0.16, 0x4a3a6a, 24));
    g.add(kit.at(kit.cyl(1.0, 1.0, 0.04, 0x8a6ad0, 24), 0, 0.16));
    const rune = kit.sparkleRing(0.82, 0xffe9a8); rune.position.y = 0.22; g.add(rune);
    const cards = kit.group(); cards.position.y = 1.0;
    const list = (PRIMER_PRESETS[preset] || PRIMER_PRESETS.elements).spells;
    list.forEach((id, i) => {
      const a = (i / list.length) * Math.PI * 2; const c = kit.group();
      c.add(kit.at(kit.roundedBox(0.26, 0.36, 0.04, 0.03, 0xfff3d6), 0, -0.18, 0));
      const dot = new THREE.Mesh(sharedGeo('primerDot', () => new THREE.SphereGeometry(0.07, 10, 8)), kit.glow(spellColor(id))); dot.position.set(0, 0, 0.03); c.add(dot);
      c.position.set(Math.cos(a) * 0.6, 0, Math.sin(a) * 0.6); c.rotation.y = -a + Math.PI / 2; cards.add(c);
    });
    g.add(cards);
    g.userData.refs = { cards };
    return g;
  },
  colliders: () => [box(2.3, 0.2, 2.3), sensorCyl(1.15, 1.6)],
  create: (part, ctx) => new FusionPrimer(part, ctx),
};

// ------------------------------------------------------------------ showcase
export function fusionShowcase() {
  const P = [];
  const add = (type, pos, o = {}) => P.push({ id: 'fu' + (P.length + 1), type, pos, rot: 0, yaw: o.yaw || 0, scale: o.scale || [1, 1, 1], props: o.props || {} });
  for (let x = -1; x <= 1; x++) for (let z = 0; z <= 2; z++) add('ground_slab', [x * 16, 0, z * 16], { scale: [2, 1, 2] });
  add('start', [0, 1, -4]);
  add('fusion_tome', [0, 1, 2]);
  add('signpost', [2.6, 1, 2.6], { scale: [1.3, 1.3, 1.3], props: { title: 'Spell Fusion', text: 'Cast two DIFFERENT spells within 1.5 s to fuse them: {cast} one, switch with {spellNext} or a number key, then {cast} again!|Fire + Wind = Firestorm, Ice + Water = Glacier Bloom: 29 fusions to discover. The tome lists the ones you have found.' } }); // R3-A; fx_signs: live key glyphs (G was never the cast key)
  add('fusion_primer', [-6, 1, 0], { props: { preset: 'elements' } });
  add('fusion_primer', [6, 1, 0], { props: { preset: 'wild' } });
  add('fusion_primer', [-6, 1, 6], { props: { preset: 'trickster' } });
  add('fusion_primer', [6, 1, 6], { props: { preset: 'guardian' } });
  // the arena: waves of wobblers and friends to test fusions on
  [[-5, 18], [0, 20], [5, 18], [-8, 24], [8, 24], [-3, 28], [3, 28], [0, 33], [-10, 32], [10, 32]].forEach(([x, z], i) => add(i % 3 === 2 ? 'enemy_charger' : 'enemy_walker', [x, 1, z]));
  add('enemy_bouncer', [-12, 1, 14]); add('enemy_bouncer', [12, 1, 14]);
  add('mana_crystal', [-3, 1.6, 10]); add('mana_crystal', [3, 1.6, 10]); add('mana_potion', [0, 1.6, 14]);
  add('heart', [-10, 1.5, 4]); add('heart', [10, 1.5, 4]);
  for (const [x, z] of [[-14, 0], [14, 0], [-14, 20], [14, 20], [-14, 36], [14, 36]]) add('tree', [x, 1, z]);
  return {
    version: 1, name: 'Fusion Grounds', franchise: 'meadow',
    settings: { sky: 'day', killY: -30, timeLimit: 0, startSpells: ['fireball', 'gust', 'ice_bolt', 'bubble_trap', 'chain_lightning'], objectives: [{ type: 'defeat', count: 8, label: 'Fuse two different spells (cast, switch, cast) and defeat 8 foes' }] },

    parts: P,
  };
}

export default [fusionTome, fusionPrimer];
