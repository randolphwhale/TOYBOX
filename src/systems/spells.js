// S2 Magic & rules owns (Phase S0 baseline by the integrator). Spell deck + spell card pickups (`spell_<id>`).
// ctx.spells = createSpells(ctx) (World builds it): { deck:[{id,level,cd}] (max 5), selected, mana, maxMana:100,
//   add(id), remove(i), select(i), cast(i?), canCast(i), update(dt), reset() }.
// Baseline: duplicates level up (max 3), mana regen 6/s, Digit1-6 select+cast, G/MMB cast selected, d-pad cycles.
// cast(i) calls rec.cast(player, ctx, aim, level) -> truthy = cast happened (mana spent, cooldown started).
// Events: 'spell' {deck, selected, cast?, added?, levelUp?, level?, fail?, index?}, 'mana' {mana, maxMana}.
// S2 extras: addMana(n), why(i) -> null|'cooldown'|'mana'|'empty'|'dead' (lastFail.why may also be 'fizzle' = the spell declined), lastCast {i,id,t}, lastFail {i,t,why},
//   effect({dur, step(dt,k,e), end(e,cancelled), tag}) timed spell effects (real time; cleared on restart), hasEffect(tag),
//   summons (count of live helper summons), rec(i). Starting deck: settings.startSpells | settings.startLoadout.spells.
//   S.armed: a number key arms its card (outlined in the bar) and Input then delivers attack presses as `cast`, whatever Lad holds; the
//   same key again, or cycling past the last card, puts it away. Aiming with empty hands or a melee weapon casts the marked card too (loadout.aimsSpell). arm(i) / disarm(). Recordings from before this (input.oldScheme) and
//   test stubs without a spin button keep the old rule: a number key selects and casts at once.
//   Casting is blocked while riding something that doesn't set allowLoadout. Deck lives on ctx.spells, so it survives respawns.
import {printCard} from './spellSeals.js';
import * as THREE from 'three';
import { ScrollShow } from '../gfx/scrollModels.js';
import { Collectible, toWorld, burst, sound } from '../gfx/partkit.js';
import { getSpell, allSpells } from './api.js';
import { MASK } from '../core/constants.js';

export function spellPickupMesh(rec, kit, part) {
  const face=part?.props?.revealCard, secret=face==='mystery', meta=spellMeta(rec), col = secret?0x483679:SCHOOLS[meta.school]?.color ?? 0x9b6bff;
  const card = kit.group();
  card.add(kit.at(kit.roundedBox(0.62, 0.86, 0.08, 0.06, col), 0, -0.43, 0));
  card.add(kit.at(kit.roundedBox(0.5, 0.72, 0.1, 0.05, 0xfff6e0), 0, -0.36, 0));
  let miniature=false;
  for (const sx of [-1, 1]) { const s = kit.star(0.045, 0.025, secret?0xffdc77:rec.color, { emissive: secret?0xffdc77:rec.color }); s.position.set(sx * 0.165, 0.298, 0.06); card.add(s); }
  if (face!=='school'&&!secret&&typeof rec.buildMesh === 'function') { try { const m = rec.buildMesh(kit, part); if (m) { const b = new THREE.Box3().setFromObject(m); const sz = Math.max(0.01, b.max.x - b.min.x, b.max.y - b.min.y); const k = Math.min(1.6, 0.34 / sz); m.scale.multiplyScalar(k); m.position.set(-(b.min.x+b.max.x)*.5*k, .022-(b.min.y+b.max.y)*.5*k, .07-b.min.z*k); card.add(m); miniature=true; } } catch (e) { console.error(e); } }
  if(secret){
    const seal=kit.box(.23,.23,.045,0xffbc4d);seal.rotation.z=Math.PI/4;seal.position.set(.08,-.09,.064);card.add(seal);
    card.add(kit.at(kit.star(.075,.032,0x523d79),0,0,.12));
  }else printCard(kit,card,meta,col,miniature);
  const spin = kit.group(card); spin.name = 'spin'; spin.position.y = 0.55;
  const halo = kit.sparkleRing(0.45, secret?0xffdc77:rec.color); halo.name = 'halo'; halo.position.y = 0.06;
  return kit.group(spin, halo);
}

export const SPELL_PART = /^spell_(?:scroll_)?/; // a pickup's id without this is its spell's id
export class SpellPickup extends Collectible {
  constructor(part, ctx, rec) { super(part, ctx, { spinRate: 1.4, bobAmp: 0.1, radius: 0.6, centerY: 0.6 }); this.rec = rec; }
  sparkle(ctx, p) { burst(ctx, 'magic', p, { count: 16, color: this.rec.color }); burst(ctx, 'ring', p, { color: this.rec.color, size: 1.2 }); }
  collect(ctx){
    if(this.collected)return;
    const S=ctx.spells;
    if(!S)return;
    const deck=S.mode==='deck'?S.library:S.deck;
    const school=spellMeta(this.rec).school;
    if((S.schools&&!S.schools.includes(school)) ||
       (deck.length>=(S.mode==='deck'?S.deckSize:5)&&!deck.some(d=>d.id===this.rec.id))){
      if((this.noticeUntil??-1)<=ctx.time){
        this.noticeUntil=ctx.time+3;
        say(ctx,S.schools&&!S.schools.includes(school)?'School unavailable here':'Spell slots full');
      }
      if(this.pop?.auto)this.pop.auto=false;
      return;
    }
    super.collect(ctx);
  }
  onCollect(ctx) {
    const deck=ctx.spells.mode==='deck'?ctx.spells.library:ctx.spells.deck;
    const had = deck.find((d) => d.id === this.rec.id); const prev = had?.level ?? 0;
    let ok = false; try { ok = !!ctx.spells?.add?.(this.rec.id); } catch (e) { console.error(e); }
    if(ok){
      const limit=Math.min(3,Math.round(+this.part.props?.spellCount||1));
      for(let n=1;n<limit;n++){
        const entry=deck.find(d=>d.id===this.rec.id);
        if(!entry||entry.level>=3||!ctx.spells.add(this.rec.id))break;
      }
      if(this.part.props?.manaGift>0)ctx.spells.addMana(Math.min(300,+this.part.props.manaGift));
    }
    const p = toWorld(this, 0, 0.6, 0);
    sound(ctx, 'cast', { pos: p }); this.sparkle(ctx, p);
    let msg = !ok ? `${this.rec.label}: deck full (5 cards)` : had ? (prev >= 3 ? `${this.rec.label} is maxed: +mana` : `${this.rec.label} Lv ${had.level}!`) : `New spell: ${this.rec.label}!`;
    if(ok&&!had){
      const school=spellMeta(this.rec).school;
      const [opposite,label]=SPELL_PAIRS[school];
      const other=deck.find(d=>spellMeta(d.id)?.school===opposite);
      const seconds=ctx.level?.ext?.balance?.window??3;
      if(other&&seconds>0)msg=`${getSpell(other.id)?.label} → ${this.rec.label} · ${label} (${seconds}s)`;
    }else if(ok&&had&&ctx.spells.mode==='deck'&&had.level===prev)msg=`Added ${this.rec.label}`;
    say(ctx,msg);
  }
}

// The parchment scroll (gfx/scrollModels.js). It plays like the card: it is yours at the first touch, and what follows is only for show
export class SpellScroll extends SpellPickup {
  constructor(part, ctx, rec) { super(part, ctx, rec); this.bobAmp *= 0.6; this.show = new ScrollShow(this.object3D, rec, spellMeta(rec).school, part); this.takenFor = 0; }
  update(dt, ctx) {
    super.update(dt, ctx);
    if (!this.collected) { this.show.float(ctx.time ?? this.t); this.takenFor = 0; } else if (this.stock?.waiting) this.leave(dt);
  }
  leave(dt) { this.takenFor += dt; return this.show.take(this.takenFor, this.ctx.camera?.camera?.position || this.ctx.player.pos, this.ctx.player.pos); }
  afterCollect(dt) { if (this.leave(dt)) this.gone(); }
  sparkle(ctx, p) { burst(ctx, 'magic', p, { count: 16, color: this.show.colour }); }
  dispose() { super.dispose?.(); this.show.dispose(); }
}

let live = null;
export function createSpells(ctx) {
  if (live && live.ctx === ctx) { try { live.S.clearEffects(); } catch (e) {} }
  const emit = (n, p) => { try { ctx.events?.emit(n, p); } catch (e) {} };
  const fx = []; // timed effects: {t, dur, step?(dt, k, e), end?(), tag}
  const _p = new THREE.Vector3();
  const S = {
    deck: [], selected: 0, armed: false, mana: 100, maxMana: 100, regen: 6, lastCast: null, lastFail: null, summons: 0,
    get current() { return S.deck[S.selected] || null; },
    rec: (i = S.selected) => (S.deck[i] ? getSpell(S.deck[i].id) : null),
    add(id) {
      const rec = getSpell(id); if (!rec) { console.warn('[spells] unknown spell', id); return false; }
      const have = S.deck.find((d) => d.id === id);
      if (have) {
        if (have.level >= 3) { S.addMana(rec.mana); emit('spell', { deck: S.deck, selected: S.selected, maxed: id }); return true; }
        have.level++; have.flash = ctx.time; emit('spell', { deck: S.deck, selected: S.selected, levelUp: id, level: have.level }); return true;
      }
      if (S.deck.length >= 5) return false;
      S.deck.push({ id, level: 1, cd: 0, flash: ctx.time }); S.selected = S.deck.length - 1;
      emit('spell', { deck: S.deck, selected: S.selected, added: id }); return true;
    },
    remove(i) { if (i >= 0 && i < S.deck.length) { if (i === S.selected) S.armed = false; else if (i < S.selected) S.selected--; S.deck.splice(i, 1); S.selected = Math.min(S.selected, Math.max(0, S.deck.length - 1)); emit('spell', { deck: S.deck, selected: S.selected, armed: S.armed }); } },
    arm(i = S.selected) {
      if (!(i >= 0 && i < S.deck.length)) return false;
      S.armed = true; S.selected = i; try { ctx.audio?.play('ui', { pitch: 1.5, volume: 0.5 }); } catch (e) {}
      emit('spell', { deck: S.deck, selected: i, armed: true }); return true;
    },
    disarm() { if (!S.armed) return; S.armed = false; try { ctx.audio?.play('ui', { pitch: 0.9, volume: 0.4 }); } catch (e) {} emit('spell', { deck: S.deck, selected: S.selected, armed: false }); },
    select(i) { if (i >= 0 && i < S.deck.length && i !== S.selected) { S.selected = i; emit('spell', { deck: S.deck, selected: i }); } },
    addMana(n) { S.mana = Math.max(0, Math.min(S.maxMana, S.mana + (+n || 0))); emit('mana', { mana: S.mana, maxMana: S.maxMana }); return S.mana; },
    why(i = S.selected) { const d = S.deck[i]; const rec = d && getSpell(d.id); const p = ctx.player; if (!rec) return 'empty'; if (!p || p.dead) return 'dead'; if (d.cd > 0) return 'cooldown'; if (S.mana < rec.mana) return 'mana'; return null; },
    canCast(i = S.selected) { return S.why(i) === null; },
    cast(i = S.selected) {
      const why = S.why(i);
      if (why) { if (S.deck[i] && why !== 'dead') { S.lastFail = { i, t: ctx.time, why }; try { ctx.audio?.play('empty'); } catch (e) {} emit('spell', { deck: S.deck, selected: S.selected, fail: why, index: i }); } return false; }
      const d = S.deck[i], rec = getSpell(d.id), p = ctx.player;
      let ok = false; try { ok = !!rec.cast(p, ctx, ctx.combat?.aimRay?.() ?? null, d.level); } catch (e) { console.error('[spell ' + d.id + ']', e); }
      if (ok) {
        S.mana -= rec.mana; d.cd = rec.cooldown; S.lastCast = { i, id: d.id, t: ctx.time };
        try { ctx.audio?.play('cast', { pos: p.pos }); ctx.particles?.burst('magic', _p.set(p.pos.x, p.pos.y + 1, p.pos.z).clone(), { count: 10, color: rec.color }); p.model?.castAnim?.(); } catch (e) {}
        emit('spell', { deck: S.deck, selected: i, cast: d.id }); emit('mana', { mana: S.mana, maxMana: S.maxMana });
      } else {
        // the spell declined (no target in range, full health, nothing to affect...): fizzle feedback, short retry delay
        d.cd = Math.max(d.cd, 0.25); S.lastFail = { i, t: ctx.time, why: 'fizzle' };
        try { ctx.audio?.play('empty'); ctx.particles?.burst('magic', _p.set(p.pos.x, p.pos.y + 1.2, p.pos.z).clone(), { count: 4, color: 0x9aa0b8 }); } catch (e) {}
        emit('spell', { deck: S.deck, selected: S.selected, fail: 'fizzle', index: i });
      }
      return ok;
    },
    // timed effect helper for spells: dur seconds of real (unscaled) time; step(dt, k 0..1, e) each substep; end() once.
    // returns the effect record (set e.t = e.dur to end early). tag: one active effect per tag (new one replaces the old).
    effect(o = {}) {
      if (o.tag) for (const e of fx) if (e.tag === o.tag && !e.done) { e.done = true; try { e.end?.(e, true); } catch (err) { console.error(err); } }
      const e = { t: 0, dur: Math.max(0, +o.dur || 0), step: o.step, end: o.end, tag: o.tag || null, data: o.data || {}, done: false };
      fx.push(e); return e;
    },
    hasEffect: (tag) => fx.some((e) => e.tag === tag && !e.done),
    reset() { S.deck.length = 0; S.selected = 0; S.armed = false; S.mana = S.maxMana; S.clearEffects(); },
    clearEffects() { for (const e of fx) if (!e.done) { e.done = true; try { e.end?.(e, true); } catch (err) { console.error(err); } } fx.length = 0; },
    update(dt) {
      if (ctx.spells !== S) return;
      for (const d of S.deck) if (d.cd > 0 && !d.drawing) d.cd = Math.max(0, d.cd - dt);
      if (S.mana < S.maxMana) S.mana = S.free ? S.maxMana : Math.min(S.maxMana, S.mana + S.regen * dt);
      for (let i = fx.length - 1; i >= 0; i--) {
        const e = fx[i];
        if (!e.done) { e.t += dt; try { e.step?.(dt, e.dur > 0 ? Math.min(1, e.t / e.dur) : 1, e); } catch (err) { console.error(err); e.t = e.dur; } }
        if (!e.done && e.t >= e.dur) { e.done = true; try { e.end?.(e, false); } catch (err) { console.error(err); } }
        if (e.done) fx.splice(i, 1);
      }
      const inp = ctx.input, p = ctx.player; if (!inp || !p || p.dead) return;
      const mounted = p.mounted && !p.mounted.allowLoadout;
      if (!S.deck.length) S.armed = false;
      if (inp.spin && !inp.oldScheme) {
        if (inp.spellSel >= 0 && inp.spellSel < S.deck.length) { if (S.armed && S.selected === inp.spellSel) S.disarm(); else S.arm(inp.spellSel); }
        if (inp.spellCycle && S.deck.length) { // steps through the cards and one "no spell" stop
          const n = S.deck.length + 1, at = ((S.armed ? S.selected : n - 1) + inp.spellCycle + n) % n;
          if (at === n - 1) S.disarm(); else S.arm(at);
        }
        if (inp.cast?.pressed && S.deck.length && !mounted) S.cast(S.selected);
        return;
      }
      if (inp.spellSel >= 0 && inp.spellSel < S.deck.length) { S.select(inp.spellSel); if (!mounted) S.cast(inp.spellSel); }
      if (inp.spellCycle && S.deck.length) S.select((S.selected + inp.spellCycle + S.deck.length) % S.deck.length);
      if (inp.cast?.pressed && S.deck.length && !mounted) S.cast(S.selected);
    },
  };
  // optional starting deck from level settings (S4 level settings): settings.startSpells or settings.startLoadout.spells
  try {
    const st = ctx.settings || {}; const start = Array.isArray(st.startSpells) ? st.startSpells : Array.isArray(st.startLoadout?.spells) ? st.startLoadout.spells : [];
    for (const id of start) if (typeof id === 'string') S.add(id.replace(SPELL_PART, ''));
    S.selected = 0;
  } catch (e) {}
  try { installDeck(S, ctx, fx); } catch (e) { console.error('[spells] W3 deck', e); }
  live = { ctx, S };
  ctx.rewind?.add({ name: 'spells', roots: [fx] }); // checkpoint rewind (play/rewind.js)
  return S;
}

// =====================================================================================================================
// W3-12 (mech_combat B3): schools, card types, de-dup rules, Deck mode, Overcast, twists, resonance, attune / free casts / Imbue.
//   SCHOOLS (8), CARD_TYPES (8), spellMeta(rec|id) -> {school, type, aspects[], rider|null}: declared on the record (school, type,
//   aspects) or from SPELL_META (all 135 existing spells; keeps every id). RIDERS: the per-cluster rule that makes a franchise copy
//   play differently (pre = replaces the base cast when it applies, post = adds to it), e.g. realm_blink goes to the aim point,
//   gloom_blink lands behind the soft target, dune_mirage_step leaves a decoy, star_meteor_call leaves a standable boulder.
//   Level settings: spellMode 'bar' (default) | 'deck', deckSize 8-12, handSize 1-5 (4), manaMax, manaRegen, schools (allow-list),
//   startDeck [ids], overcast (true). Deck mode: S.library = the deck (cards up to 2 copies), S.deck = the HAND (so every HUD keeps
//   working), casting discards and draws the next card after 0.6 s; an empty draw pile reshuffles (1.5 s, no casting).
//   S.keep(i) pins a hand card (not discarded, +50% cost), S.setOpening(id) (always drawn first), S.setDeck([...ids]), S.mode.
//   Overcast: hold Cast 1.0 s = the Overcast version (x2 mana, +1 level and a school aftershock). Twists: S.setTwist(id, 'A'|'B') at Lv3.
//   Resonance: 3+ cards of one school (deck mode: library; bar mode: the 5 slots) turn on that school's perk (S.resonance(school)).
//   Weapon links: S.attune {el, n} (staves: next spell free + carries the element), S.freeNext (free casts), S.imbue / S.imbued /
//   S.releaseImbue(trigger) (Imbue: cast while holding Special = the spell is absorbed into the weapon; see loadout).
//   Events: 'spell' (as before, + {mode, hand, shuffle, overcast, imbue}), 'spellCast' {id, school, type, overcast, pos}, 'deckShuffle', 'manaEmpty'.
// =====================================================================================================================
export const SCHOOLS = {
  ember: { label: 'Ember', element: 'fire', color: 0xff7a2a, identity: 'damage over time, light, melting', resonance: 'Burning enemies drop mana motes' },
  rime: { label: 'Rime', element: 'ice', color: 0x9fe8ff, identity: 'freezing things into terrain, slides', resonance: 'Frozen enemies stay frozen twice as long' },
  tempest: { label: 'Tempest', element: 'shock', color: 0xfff06a, identity: 'chains, launches, speed', resonance: 'Every 5th cast is free' },
  tide: { label: 'Tide', element: 'water', color: 0x4fc3ff, identity: 'pushing, soaking, floating water', resonance: 'Casts while wet or swimming cost half' },
  grove: { label: 'Grove', element: 'earth', color: 0x7dbb4a, identity: 'growing terrain, roots, walls', resonance: 'Grown things last twice as long' },
  dawn: { label: 'Dawn', element: 'light', color: 0xfff2a8, identity: 'healing, reveal, wards', resonance: 'A parry or perfect dodge restores 15 mana' },
  dusk: { label: 'Dusk', element: 'shadow', color: 0x9a6ad8, identity: 'blinks, swaps, tricks, fear', resonance: 'The first hit after a blink is a critical' },
  clockwork: { label: 'Clockwork', element: null, color: 0xe0c070, identity: 'slow, rewind, weight', resonance: 'Cooldowns tick 25% faster in the air' },
};
export const SCHOOL_IDS = Object.keys(SCHOOLS);
export const CARD_TYPES = {
  bolt: { label: 'Bolt', rule: 'projectile or beam at the aim point' },
  zone: { label: 'Zone', rule: 'a lasting area (4-10 s) that uses surfaces' },
  ward: { label: 'Ward', rule: 'a defensive state on you or a target' },
  move: { label: 'Move', rule: 'changes your position or movement for a moment' },
  shape: { label: 'Shape', rule: 'makes or changes terrain for 6-15 s' },
  summon: { label: 'Summon', rule: 'a helper with its own simple rule' },
  charm: { label: 'Charm', rule: 'a buff or debuff on a creature' },
  trick: { label: 'Trick', rule: 'a rule-bender: copy, refund, redraw' },
};
export const CARD_TYPE_IDS = Object.keys(CARD_TYPES);
const META_SRC = `fireball|ember|bolt|fire|
ice_bolt|rime|bolt|ice|
chain_lightning|tempest|bolt|shock|
heal|dawn|ward|heal,light|
shield_bubble|dawn|ward|shield|
blink|dusk|move|blink|
levitate|clockwork|move|gravity|
gust|tempest|bolt|wind|
quake|grove|zone|earth|
time_slow|clockwork|charm|time|
summon_sprite|dawn|summon|summon,light|
star_rain|dawn|zone|light,fire|
bubble_trap|tide|charm|water|
spring_leap|clockwork|move|gravity|
treasure_magnet|clockwork|trick|treasure,gravity|
sparkle_nova|dawn|bolt|light,arcane|
star_gravity_flip|clockwork|zone|gravity|
star_shield_bubble|dawn|ward|shield,light|reflect
star_tractor_pull|clockwork|charm|gravity|
star_wormhole|dusk|shape|blink|
star_meteor_call|ember|bolt|fire,earth|boulder
star_time_dilation|clockwork|zone|time|slowBubble
star_magnetise|clockwork|trick|treasure,gravity|metalTug
star_nova_burst|dawn|bolt|light|
realm_fireball|ember|bolt|fire|splitOnWall
realm_ice_bolt|rime|bolt|ice|iceWalk
realm_lightning_chain|tempest|bolt|shock|chargePuddle
realm_heal|dawn|ward|heal|manaRegen
realm_summon_familiar|ember|summon|summon,fire|
realm_stone_wall|grove|shape|earth,shield|
realm_polymorph|dusk|charm|arcane|
realm_feather_fall|tempest|move|wind,gravity|
realm_meteor_rain|ember|zone|fire|walkLine
realm_flame_ring|ember|zone|fire|flameRing
realm_frost_nova|rime|zone|ice|iceRing
realm_thunderclap|tempest|zone|shock|chargeAround
realm_arcane_missiles|dusk|bolt|arcane|
realm_bloom_roots|grove|charm|nature,earth|
realm_blink|dusk|move|blink|toAim
realm_sunlance|dawn|bolt|light,fire|
realm_gust|tempest|bolt|wind|updraftSelf
tide_water_jet|tide|bolt|water|puddleShot
tide_tidal_wave|tide|zone|water|
tide_bubble_float|tide|move|water,gravity|
tide_maelstrom|tide|zone|water,wind|
tide_krakens_grasp|tide|charm|water|
tide_fog_bank|tide|zone|water,shadow|
tide_lunar_pull|clockwork|trick|gravity,water|
tide_summon_wave_rider|tide|summon|water,summon|
gulch_quick_draw|clockwork|charm|time|reload
gulch_dust_devil|tempest|summon|wind,earth|
gulch_ricochet|clockwork|bolt|treasure|
gulch_tumbleweed_stampede|grove|summon|nature,wind|
gulch_steam_burst|tide|move|water,fire|
gulch_gold_rush|clockwork|trick|treasure|
gloom_blink|dusk|move|blink,shadow|behindTarget
gloom_spirit_ally|dusk|summon|summon,shadow|
gloom_fear_shout|dusk|charm|shadow|
gloom_levitate|dusk|move|gravity,shadow|shadePool
gloom_moonbeam|dusk|bolt|light,shadow|
gloom_swap_places|dusk|move|blink|
gloom_pumpkin_curse|dusk|charm|shadow,nature|
gloom_bone_bridge|dusk|shape|shadow,earth|
gloom_wisp_swarm|dusk|summon|shadow,summon|
gloom_veil_step|dusk|trick|shadow,blink|
gloom_ghost_flash|dawn|zone|light|
fern_vine_bridge|grove|shape|nature|
fern_earthquake_stomp|grove|zone|earth|fissure
fern_beast_call|grove|summon|summon,nature|
fern_fossil_rise|grove|shape|earth|
fern_primal_growth|grove|ward|nature,gravity|
fern_stampede|grove|summon|summon,earth|
fern_monsoon|tide|zone|water|puddleRain
fern_sunstone_flare|dawn|charm|light|
volt_overclock|clockwork|ward|time,shock|
volt_holo_decoy|dusk|summon|light,summon|
volt_emp_burst|tempest|zone|shock|
volt_short_circuit|tempest|bolt|shock|stunLong
volt_surge_dash|tempest|move|shock,blink|
champ_super_kick|ember|bolt|fire|
champ_magnet_hands|clockwork|trick|gravity|
champ_home_run|ember|ward|fire|
champ_time_out|clockwork|charm|time|
champ_team_huddle|dawn|summon|summon|
champ_crowd_roar|tempest|zone|wind|
crumb_heat_wave|ember|zone|fire|
crumb_flash_freeze|rime|zone|ice|
crumb_jelly_bounce|grove|shape|nature,gravity|
crumb_sugar_rush|tempest|ward|wind|
crumb_toast_shield|ember|ward|shield,fire|
crumb_cookie_meteor|grove|bolt|earth|bounce3
crumb_wind_up_call|clockwork|summon|summon,time|
frost_blizzard_burst|rime|zone|ice,wind|
frost_aurora_veil|dawn|ward|light,ice|
frost_avalanche|rime|summon|ice,earth|
frost_snow_golem|rime|summon|summon,ice|
frost_ice_bridge|rime|shape|ice|
frost_hearthglow|ember|zone|fire,heal|
frost_yodel_echo|tempest|bolt|wind|
frost_icicle_volley|rime|bolt|ice|
fold_fold_flat|dusk|move|arcane,wind|
fold_crane_flock|tempest|summon|wind,summon|
fold_ink_wave|tide|zone|water,shadow|
fold_paper_wall|grove|shape|shield|
fold_great_unfold|clockwork|trick|arcane|
fold_confetti_storm|tempest|zone|wind,arcane|
fold_plane_squadron|tempest|bolt|wind|
fold_ink_stairway|dusk|shape|shadow,water|
dune_sunbeam|dawn|bolt|light,fire|glowShot
dune_sandstorm|grove|ward|earth,wind|
dune_mirage_step|ember|move|blink,fire|decoy
dune_scarab_swarm|grove|summon|summon,earth|
dune_quicksand_trap|grove|zone|earth|
dune_solar_flare|dawn|zone|light,fire|
dune_hourglass|clockwork|move|time|rewind
stomp_monster_roar|tempest|zone|wind|
stomp_beam_breath_spell|ember|bolt|fire,light|
stomp_airstrike|ember|zone|fire|
stomp_rampage_rush|grove|move|earth|
stomp_tail_whip|grove|zone|earth|
stomp_force_field|tempest|ward|shield,shock|
stomp_grow_spurt|grove|trick|gravity,nature|
carni_spotlight|dawn|zone|light|
carni_encore|clockwork|trick|arcane|
carni_sawdust_step|grove|move|blink,earth|blindCloud
carni_master_key|clockwork|trick|time|
carni_calliope_chord|tempest|zone|wind|
carni_big_top_tent|grove|shape|gravity|
cloud_tailwind|tempest|ward|wind|
cloud_cloud_step|tempest|shape|wind|
cloud_eye_of_storm|tempest|zone|wind,shock|
cloud_thunderclap|tempest|bolt|shock|
cloud_squall_line|tempest|bolt|wind|
cloud_silver_lining|dawn|ward|heal,light|glowPool
cloud_rain_squall|tide|zone|water|`;
export const SPELL_META = {};
for (const line of META_SRC.split('\n')) { const [id, school, type, asp, rider] = line.split('|'); if (id) SPELL_META[id] = { school, type, aspects: asp ? asp.split(',') : [], rider: rider || null }; }
const EL_SCHOOL = { fire: 'ember', ice: 'rime', shock: 'tempest', wind: 'tempest', water: 'tide', earth: 'grove', nature: 'grove', light: 'dawn', shadow: 'dusk', time: 'clockwork', gravity: 'clockwork' };
export function spellMeta(recOrId) {
  const rec = typeof recOrId === 'string' ? getSpell(recOrId) : recOrId; if (!rec) return null;
  const m = SPELL_META[rec.id];
  if (m) return m;
  if (rec._meta) return rec._meta;
  const aspects = Array.isArray(rec.aspects) ? rec.aspects.slice() : (rec.element ? [rec.element] : []);
  const school = SCHOOLS[rec.school] ? rec.school : (EL_SCHOOL[aspects[0]] || 'clockwork');
  const type = CARD_TYPES[rec.type] ? rec.type : 'bolt';
  rec._meta = { school, type, aspects, rider: rec.rider || null, declared: !!(rec.school && rec.type) };
  return rec._meta;
}
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const fwdOf = (p) => V3(Math.sin(p.yaw || 0), 0, Math.cos(p.yaw || 0));
const pfx = (ctx, k, pos, o) => { try { ctx.particles?.burst(k, pos, o || {}); } catch (e) {} };
const psfx = (ctx, n, o) => { try { ctx.audio?.play(n, o || {}); } catch (e) {} };
const say = (ctx, t) => { try { if (ctx.game?.toast) ctx.game.toast(t); else ctx.events?.emit('toast', t); } catch (e) {} };
const foesNear = (ctx, pos, r) => ctx.world?.entitiesInRadius?.(pos, r, (x) => x.isActor && x !== ctx.player && !x.dead && !x.dying && !x.isPal && !x.friendly && !x.isProjectile) || [];
// teleport the hero to `to` (feet), stopping before walls; returns the landing point or null
export function spellTeleport(ctx, p, to, o = {}) {
  if (!p || !to) return null;
  const from = V3(p.pos.x, p.pos.y + 1, p.pos.z), d = V3(to.x - p.pos.x, to.y + 1 - from.y, to.z - p.pos.z); let dist = d.length(); if (dist < 0.3) return null; d.normalize();
  if (!o.through) { let hit = null; try { hit = ctx.world?.raycast?.(from, d, dist + 0.5, MASK.SOLID); } catch (e) {} if (hit && !hit.collider?.flags?.oneWay) dist = Math.max(0, hit.dist - 0.6); }
  if (dist < 0.6) return null;
  const t = from.clone().addScaledVector(d, dist); t.y -= 1;
  const g = ctx.world?.groundAt?.(t.x, t.z, t.y + 1.2, 1.4); if (g) t.y = Math.max(t.y, g.y + 0.02);
  pfx(ctx, 'magic', p.pos.clone().setY(p.pos.y + 1), { count: 14, color: o.color ?? 0x9a6ad8 });
  if (typeof p.teleport === 'function') p.teleport(t, o.yaw ?? p.yaw); else p.pos.copy(t);
  pfx(ctx, 'magic', t.clone().setY(t.y + 1), { count: 14, color: o.color ?? 0x9a6ad8 }); psfx(ctx, 'whoosh', { pos: t, pitch: 1.4 });
  return t;
}
export function tempShape(ctx, pos, props) { try { return ctx.spawn?.('cb_temp_shape', { pos: pos.clone ? pos.clone() : V3(pos.x, pos.y, pos.z), props }); } catch (e) { console.error(e); return null; } }
const aimPoint = (ctx, p, aim, max = 18) => { const pt = aim?.point && aim.point.distanceTo(p.pos) < max ? aim.point.clone() : p.pos.clone().addScaledVector(fwdOf(p), Math.min(8, max)); return pt; };
const recentShots = (ctx, p, t0) => (ctx.projectiles || []).filter((pr) => pr && pr.alive !== false && (pr.owner === p || pr.fromPlayer) && (pr._born ??= ctx.time) >= t0 - 1e-6);
// ---- de-dup rules for the clusters (B3.5)
export const RIDERS = {
  reflect: { label: 'Mirror bubble', desc: 'reflects enemy shots back for 10 s', post(S, ctx, p) { S.effect({ dur: 10, tag: 'cbReflect', step() { for (const pr of ctx.projectiles || []) { if (!pr || pr.alive === false || pr.owner === p || pr.fromPlayer || pr._cbRefl) continue; if (pr.pos.distanceTo(p.pos) < 1.8 && pr.body?.vel) { pr.body.vel.multiplyScalar(-1.2); pr.owner = p; pr.fromPlayer = true; pr._cbRefl = true; pfx(ctx, 'ring', pr.pos.clone(), { color: 0x7fd8ff, size: 0.6 }); psfx(ctx, 'parry', { pos: pr.pos }); } } } }); } },
  boulder: { label: 'Standable boulder', desc: 'the rock stays as a platform for 12 s', post(S, ctx, p, aim) { const pt = aimPoint(ctx, p, aim, 30); S.effect({ dur: 1.1, end() { tempShape(ctx, pt, { shape: 'boulder', w: 2.2, h: 1.6, color: 0x8a6a4a, life: 12, solid: true }); } }); } },
  slowBubble: { label: 'Slow bubble', desc: 'slows only the foes inside a bubble at the aim point', pre(S, ctx, p, aim, d) { const pt = aimPoint(ctx, p, aim, 20); const r = 4 + d.level; pfx(ctx, 'ring', pt.clone().setY(pt.y + 0.5), { color: 0xe0c070, size: r }); S.effect({ dur: 4 + d.level, tag: 'cbSlowBubble', step(dt, k, e) { for (const x of foesNear(ctx, pt, r)) { if ('stopT' in x) x.stopT = Math.max(x.stopT || 0, 0.12); } if ((e.data.f = (e.data.f || 0) - dt) <= 0) { e.data.f = 0.3; pfx(ctx, 'sparkle', pt.clone().add(V3((Math.random() - 0.5) * r * 2, 0.5 + Math.random() * 2, (Math.random() - 0.5) * r * 2)), { count: 1, color: 0xe0c070 }); } } }); return true; } },
  metalTug: { label: 'Metal tug', desc: 'also drags metal foes and props toward you', post(S, ctx, p) { for (const x of ctx.world?.entitiesInRadius?.(p.pos, 10, (e) => e !== p && (e.material === 'metal' || e._mat === 'metal') && e.body?.vel) || []) { const d = V3(p.pos.x - x.pos.x, 0, p.pos.z - x.pos.z).normalize(); x.body.vel.x += d.x * 9; x.body.vel.z += d.z * 9; } } },
  splitOnWall: { label: 'Splits on walls', desc: 'fireballs burst into 3 on impact', tag: { _cbSplit: 3 } },
  iceWalk: { label: 'Frozen path', desc: 'leaves an ice sheet where it lands', tag: { _cbSurface: 'ice' } },
  chargePuddle: { label: 'Charged ground', desc: 'leaves a charged puddle under its first target', post(S, ctx, p, aim) { const t = ctx.combat?.softTarget?.() || aim?.entity; const pt = t?.pos || aimPoint(ctx, p, aim, 16); ctx.elements?.surface?.(pt, 2, 'charged', 4); } },
  manaRegen: { label: 'Hearth glow', desc: 'also restores 3 mana a second for 6 s', post(S) { S.effect({ dur: 6, tag: 'cbManaRegen', step(dt) { S.addMana(3 * dt); } }); } },
  walkLine: { label: 'Walking rain', desc: 'meteors keep falling in a line ahead', post(S, ctx, p) { const f = fwdOf(p), o = p.pos.clone(); for (let i = 1; i <= 4; i++) S.effect({ dur: 0.35 * i, end() { const q = o.clone().addScaledVector(f, 4 + i * 3); try { ctx.combat?.explode?.(q, 2.2, { kind: 'fire', element: 'fire', damage: 1.5, owner: p }); } catch (e) {} } }); } },
  flameRing: { label: 'Ring of embers', desc: 'leaves 4 burning patches around you', post(S, ctx, p) { for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + Math.PI / 4; ctx.elements?.surface?.(V3(p.pos.x + Math.cos(a) * 3.6, p.pos.y, p.pos.z + Math.sin(a) * 3.6), 1.2, 'flame', 5); } } },
  iceRing: { label: 'Frozen floor', desc: 'freezes the floor around you into an ice sheet', post(S, ctx, p) { ctx.elements?.surface?.(p.pos, 4, 'ice', 8); } },
  chargeAround: { label: 'Thunder in the water', desc: 'charges every puddle within 8 m', post(S, ctx, p) { for (const sf of [...(ctx.elements?.surfaces?.() || [])]) if (sf.pos.distanceTo(p.pos) < 8 + sf.r) ctx.elements.react(sf, 'shock'); } },
  updraftSelf: { label: 'Rising gale', desc: 'leaves an updraft column where you stand', post(S, ctx, p) { ctx.elements?.surface?.(p.pos, 1.4, 'updraft', 4); } },
  puddleShot: { label: 'Splash down', desc: 'leaves puddles where the jets land', tag: { _cbSurface: 'puddle' } },
  reload: { label: 'Fast hands', desc: 'also reloads your weapon instantly', post(S, ctx) { const eq = ctx.equipment, id = eq?.active; if (id) { try { eq.reload?.(id); } catch (e) {} } } },
  behindTarget: { label: 'Shadow behind', desc: 'lands behind the soft target (first hit crits)', pre(S, ctx, p) { const t = ctx.combat?.softTarget?.(); if (!t || t.pos.distanceTo(p.pos) > 14) return false; const yaw = t.yaw ?? t.object3D?.rotation?.y ?? 0; const back = V3(-Math.sin(yaw), 0, -Math.cos(yaw)); const to = t.pos.clone().addScaledVector(back, (t.body?.radius ?? 0.5) + 1.2); const r = spellTeleport(ctx, p, to, { yaw: Math.atan2(t.pos.x - to.x, t.pos.z - to.z) }); if (!r) return false; p._cbCritNext = (ctx.time || 0) + 3; return true; } },
  shadePool: { label: 'Shade pool', desc: 'leaves a shade pool below you (sentries lose you)', post(S, ctx, p) { const g = ctx.world?.groundAt?.(p.pos.x, p.pos.z, p.pos.y + 0.5, 8); ctx.elements?.surface?.(V3(p.pos.x, g ? g.y : p.pos.y, p.pos.z), 2, 'shade', 6); } },
  fissure: { label: 'Fissure', desc: 'cracks a line of mud ahead that roots foes', post(S, ctx, p) { const f = fwdOf(p); for (let i = 1; i <= 4; i++) ctx.elements?.surface?.(p.pos.clone().addScaledVector(f, i * 2.2), 1.2, 'mud', 6); } },
  puddleRain: { label: 'Puddles', desc: 'the downpour leaves puddles around you', post(S, ctx, p) { for (let i = 0; i < 3; i++) { const a = Math.random() * Math.PI * 2; ctx.elements?.surface?.(V3(p.pos.x + Math.cos(a) * 3, p.pos.y, p.pos.z + Math.sin(a) * 3), 1.6, 'puddle', 10); } } },
  stunLong: { label: 'Long circuit', desc: 'every stunned foe nearby stays stunned 1 s longer', post(S, ctx, p) { S.effect({ dur: 0.2, end() { for (const x of foesNear(ctx, p.pos, 12)) if (x.stopT > 0) x.stopT += 1; } }); } },
  bounce3: { label: 'Bouncing cookie', desc: 'bounces on twice more along your facing', post(S, ctx, p, aim) { const f = fwdOf(p), o = aimPoint(ctx, p, aim, 30); for (let i = 1; i <= 2; i++) S.effect({ dur: 0.9 + i * 0.5, end() { const q = o.clone().addScaledVector(f, i * 4); try { ctx.combat?.explode?.(q, 2.5, { kind: 'blunt', damage: 1.5, owner: p }); } catch (e) {} } }); } },
  glowShot: { label: 'Sun stains', desc: 'leaves glow pools where the bolts land', tag: { _cbSurface: 'glow' } },
  decoy: { label: 'Afterimage', desc: 'leaves a decoy that enemies chase', pre(S, ctx, p) { S._preDecoy = p.pos.clone(); return false; }, post(S, ctx) { if (S._preDecoy) { try { ctx.spawn?.('cb_decoy', { pos: S._preDecoy, props: { life: 5 } }); } catch (e) {} } } },
  rewind: { label: 'Rewind', desc: 'returns you to where you were 3 s ago', pre(S, ctx, p) { const h = S._hist; if (!h?.length) return false; const q = h[0]; if (q.pos.distanceTo(p.pos) < 0.5) return false; pfx(ctx, 'ring', p.pos.clone().setY(p.pos.y + 1), { color: 0xe0c070, size: 1.5 }); if (typeof p.teleport === 'function') p.teleport(q.pos.clone(), q.yaw); else p.pos.copy(q.pos); if (p.vel) p.vel.set(0, 0, 0); psfx(ctx, 'warp', { pos: p.pos }); h.length = 0; return true; } },
  blindCloud: { label: 'Sawdust cloud', desc: 'dazzles every foe near where you started', pre(S, ctx, p) { S._preCloud = p.pos.clone(); return false; }, post(S, ctx) { const q = S._preCloud; if (!q) return; pfx(ctx, 'smoke', q.clone().setY(q.y + 0.6), { count: 16, color: 0xe8d8a8, size: 1.2 }); for (const x of foesNear(ctx, q, 3.5)) ctx.elements?.setStatus?.(x, 'dazzled', 3); } },
  glowPool: { label: 'Silver pool', desc: 'leaves a glow pool that reveals and dazzles', post(S, ctx, p) { ctx.elements?.surface?.(p.pos, 3, 'glow', 8); } },
  toAim: { label: 'Point blink', desc: 'goes straight to the aim point if you can see it', pre(S, ctx, p, aim) { if (!aim?.point || aim.point.distanceTo(p.pos) > 14) return false; return !!spellTeleport(ctx, p, aim.point, { color: 0xc58cff }); } },
};
export const RIDER_IDS = Object.keys(RIDERS);
// school aftershock for Overcast (the 'second effect')
const AFTER = {
  ember: (ctx, pt) => ctx.elements?.surface?.(pt, 2, 'flame', 5), rime: (ctx, pt) => ctx.elements?.surface?.(pt, 3, 'ice', 8), tempest: (ctx, pt) => ctx.elements?.surface?.(pt, 1.6, 'updraft', 5),
  tide: (ctx, pt) => ctx.elements?.surface?.(pt, 3, 'puddle', 10), grove: (ctx, pt) => ctx.elements?.surface?.(pt, 2.2, 'bramble', 8), dawn: (ctx, pt) => ctx.elements?.surface?.(pt, 3, 'glow', 8),
  dusk: (ctx, pt) => ctx.elements?.surface?.(pt, 2.5, 'shade', 8), clockwork: (ctx, pt) => { for (const x of foesNear(ctx, pt, 5)) if ('stopT' in x) x.stopT = Math.max(x.stopT || 0, 1.5); pfx(ctx, 'ring', pt.clone().setY(pt.y + 0.5), { color: 0xe0c070, size: 5 }); },
};
// A pair requires two paid casts within the same window. A failed or free cast
// cannot complete one. The second school selects the result.
export const SPELL_PAIRS={
  ember:['tide','Steam vent'], tide:['ember','Cool spring'],
  rime:['tempest','Sky steps'], tempest:['rime','Thunderclap'],
  grove:['clockwork','Second spring'], clockwork:['grove','Amber pause'],
  dawn:['dusk','Daybreak'], dusk:['dawn','Last light']
};
function joinSpells(S,ctx,school,cost){
  if(!(cost>0)||!SPELL_PAIRS[school])return;
  const t=ctx.time||0, [opposite,label]=SPELL_PAIRS[school], a=S._link;
  S._link={school,t};
  const windowSec=ctx.level?.ext?.balance?.window??3;
  if(!windowSec||!a||a.school!==opposite||t<a.t||t-a.t>windowSec)return;
  S._link=null;
  const p=ctx.player,at=p.pos.clone(),f=fwdOf(p);
  const forward=n=>at.clone().addScaledVector(f,n);
  const color=SCHOOLS[school].color;
  switch(school){
    case 'ember': ctx.elements?.surface?.(forward(2.5),1.7,'updraft',5);break;
    case 'tide': ctx.elements?.surface?.(at,2.3,'puddle',6); S.addMana(Math.min(8,cost*.4));break;
    case 'rime': for(let i=1;i<=3;i++){
      const pos=forward(i*2);pos.y+=i*.68-.18;
      tempShape(ctx,pos,{shape:'disc',w:1.75,d:1.75,h:.18,life:6,solid:true,color});
    }break;
    case 'tempest': for(const e of foesNear(ctx,at,4))if(e.vel&&e.isEnemy&&!e.isBoss&&!e.heavy){
      const delta=e.pos.clone().sub(at);delta.y=0;delta.normalize();
      e.vel.addScaledVector(delta,6);e.vel.y=Math.max(e.vel.y,6);
    }break;
    case 'grove': for(const d of S.deck)if(!d.drawing&&spellMeta(d.id)?.school==='clockwork')d.cd=Math.max(0,d.cd-2);break;
    case 'clockwork': for(const e of foesNear(ctx,at,4))if(e.isEnemy&&!e.isBoss&&'stopT' in e)e.stopT=Math.max(e.stopT||0,1);break;
    case 'dawn': ctx.elements?.surface?.(at,3.3,'glow',7);if(!p.dead&&ctx.game?.hearts<ctx.game?.maxHearts)ctx.game.heal?.(1);break;
    case 'dusk': ctx.elements?.surface?.(at,2.2,'shade',6);p._cbCritNext=t+2;break;
  }
  for(let i=0;i<2;i++)pfx(ctx,'ring',at.clone().setY(at.y+.2+i*.35),{color:i?color:SCHOOLS[opposite].color,size:i?2:3});
  say(ctx,label);ctx.events?.emit('spellPair',{from:opposite,to:school,label,pos:at});
}
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };

function installDeck(S, ctx, fxList) {
  const st = ctx.settings || {};
  const emit = (n, p) => { try { ctx.events?.emit(n, p); } catch (e) {} };
  const now = () => ctx.time || 0;
  S.mode = st.spellMode === 'deck' ? 'deck' : 'bar';
  S.deckSize = Math.max(4, Math.min(12, +st.deckSize || 10));
  S.handSize = Math.max(1, Math.min(5, +st.handSize || 4));
  if (+st.manaMax > 0) { S.maxMana = Math.min(300, +st.manaMax); S.mana = S.maxMana; }
  if (Number.isFinite(+st.manaRegen) && st.manaRegen !== '' && st.manaRegen != null) S.regen = Math.max(0, +st.manaRegen);
  S.schools = Array.isArray(st.schools) && st.schools.length ? st.schools.filter((x) => SCHOOLS[x]) : null;
  S.overcastOn = st.overcast !== false;
  S.free = st.systems?.spells?.free === true; // Systems & displays > Spells cost: Nothing. No mana, and only a blink between two casts
  S.library = []; S.drawPile = []; S.discard = []; S.opening = null; S.shuffleT = 0; S.twists = {}; S.castCount = 0;
  S.attune = null; S.freeNext = 0; S.imbued = null; S._hist = [];
  S.meta = spellMeta; S.SCHOOLS = SCHOOLS; S.CARD_TYPES = CARD_TYPES;
  const base = { add: S.add, cast: S.cast, why: S.why, update: S.update, reset: S.reset };
  const allowed = (id) => { if (!S.schools) return true; const m = spellMeta(id); return !m || S.schools.includes(m.school); };
  // ---- resonance
  S.resonance = (school) => {
    const src = S.mode === 'deck' ? S.library : S.deck; let n = 0;
    for (const c of src) if (spellMeta(c.id)?.school === school) n++;
    return n >= 3;
  };
  S.resonances = () => SCHOOL_IDS.filter((k) => S.resonance(k));
  S.growMul = () => (S.resonance('grove') ? 2 : 1);
  // ---- twists (Lv3)
  S.setTwist = (id, v) => { if (v !== 'A' && v !== 'B' && v !== null) return false; S.twists[id] = v; emit('spell', { deck: S.deck, selected: S.selected, twist: id, value: v }); return true; };
  S.twistOf = (id) => S.twists[id] || null;
  // ---- cost (resonance, attune, free casts, keep)
  S.costOf = (i = S.selected, o = {}) => {
    const d = S.deck[i]; const rec = d && getSpell(d.id); if (!rec) return 0;
    if (S.free || S.freeNext > 0 || S.attune) return 0;
    const m = spellMeta(rec); let c = rec.mana;
    if (m?.school === 'tempest' && S.resonance('tempest') && (S.castCount + 1) % 5 === 0) return 0;
    const p = ctx.player; if (m?.school === 'tide' && S.resonance('tide') && (p?._es?.wet > 0 || p?.state === 'swim')) c *= 0.5;
    if (d.pinned) c *= 1.5;
    if (S.twists[d.id] === 'A' && !rec.twists) c *= 0.75; // generic twist A: Thrifty
    if (o.overcast) c *= 2;
    return Math.round(c*(ctx.level?.ext?.balance?.mana??1));
  };
  S.why = (i = S.selected) => {
    if (S.mode === 'deck' && S.shuffleT > 0) return 'shuffle';
    const d = S.deck[i]; const rec = d && getSpell(d.id); const p = ctx.player;
    if (!rec || d.drawing) return d?.drawing ? 'cooldown' : 'empty'; if (!p || p.dead) return 'dead'; if (d.cd > 0) return 'cooldown';
    if (S.mana < S.costOf(i)) return 'mana'; return null;
  };
  // ---- cast with riders, overcast, attune, school aftershock
  S.cast = (i = S.selected, o = {}) => {
    const why = S.why(i);
    if (why) { if (S.deck[i] && why !== 'dead') { S.lastFail = { i, t: now(), why }; try { ctx.audio?.play('empty'); } catch (e) {} emit('spell', { deck: S.deck, selected: S.selected, fail: why, index: i }); if (why === 'mana') emit('manaEmpty', { mana: S.mana }); } return false; }
    const d = S.deck[i], rec = getSpell(d.id), p = ctx.player, m = spellMeta(rec);
    const over = !!o.overcast && S.mana >= S.costOf(i, { overcast: true });
    const cost = S.costOf(i, { overcast: over });
    const usedAttune = S.attune, usedFree = S.freeNext > 0 && !usedAttune;
    const aim = ctx.combat?.aimRay?.() ?? null;
    const rider = m?.rider ? RIDERS[m.rider] : null;
    const lvl = Math.min(3 + (over ? 1 : 0), d.level + (over ? 1 : 0));
    const t0 = now();
    if (usedAttune && ctx.elements && usedAttune.el && usedAttune.el !== 'magic') { const prev = ctx.elements.infused; ctx.elements.infused = { el: usedAttune.el, t: 4 }; if (prev && prev.t > 4) ctx.elements.infused = prev; }
    let ok = false, replaced = false;
    try { if (rider?.pre) replaced = !!rider.pre(S, ctx, p, aim, { ...d, level: lvl }); } catch (e) { console.error('[spell rider ' + m.rider + ']', e); }
    if (replaced) ok = true;
    else { try { ok = !!rec.cast(p, ctx, aim, lvl, { overcast: over, twist: S.twists[d.id] || null, spells: S }); } catch (e) { console.error('[spell ' + d.id + ']', e); } }
    if (ok) {
      if (!replaced && rider?.post) { try { rider.post(S, ctx, p, aim, { ...d, level: lvl }); } catch (e) { console.error('[spell rider ' + m.rider + ']', e); } }
      if (rider?.tag) for (const pr of recentShots(ctx, p, t0)) Object.assign(pr, rider.tag);
      if (S.twists[d.id] === 'B' && !rec.twists) { try { AFTER[m?.school]?.(ctx, aimPoint(ctx, p, aim, 14)); } catch (e) {} } // generic twist B: Echo (school aftershock)
      if (over) { try { AFTER[m?.school]?.(ctx, aimPoint(ctx, p, aim, 14)); } catch (e) {} pfx(ctx, 'ring', p.pos.clone().setY(p.pos.y + 1), { color: SCHOOLS[m?.school]?.color ?? 0xffffff, size: 2.4 }); psfx(ctx, 'magic', { pos: p.pos, pitch: 0.7 }); }
      S.mana -= cost; d.cd = S.free ? Math.min(0.5, rec.cooldown) : rec.cooldown*(ctx.level?.ext?.balance?.cool??1); S.lastCast = { i, id: d.id, t: now(), overcast: over }; S.castCount++;
      joinSpells(S,ctx,m.school,cost);
      if (usedAttune) { usedAttune.n = (usedAttune.n || 1) - 1; if (usedAttune.n <= 0) S.attune = null; } else if (usedFree) S.freeNext--;
      if (m?.type === 'move' && m.school === 'dusk' && S.resonance('dusk')) p._cbCritNext = now() + 3;
      // Imbue: cast while holding Special with a weapon out (loadout sets lo._specialHeld)
      const lo = p.loadout; if (lo?._specialHeld && lo.activeRec && !rec.noImbue) { S.imbue(rec.id, lo); }
      try { ctx.audio?.play('cast', { pos: p.pos }); ctx.particles?.burst('magic', p.pos.clone().setY(p.pos.y + 1), { count: 10, color: rec.color }); p.model?.castAnim?.(); } catch (e) {}
      emit('spell', { deck: S.deck, selected: i, cast: d.id, overcast: over, mode: S.mode });
      emit('spellCast', { id: d.id, school: m?.school, type: m?.type, overcast: over, pos: p.pos.clone(), level: lvl });
      emit('mana', { mana: S.mana, maxMana: S.maxMana });
      if (S.mode === 'deck') S._discardSlot(i);
    } else {
      d.cd = Math.max(d.cd, 0.25); S.lastFail = { i, t: now(), why: 'fizzle' };
      try { ctx.audio?.play('empty'); ctx.particles?.burst('magic', p.pos.clone().setY(p.pos.y + 1.2), { count: 4, color: 0x9aa0b8 }); } catch (e) {}
      emit('spell', { deck: S.deck, selected: S.selected, fail: 'fizzle', index: i });
    }
    return ok;
  };
  // ---- Imbue (B4): the spell is absorbed into the weapon; families resolve how it comes out (loadout reads S.imbued)
  S.imbue = (spellId, lo) => {
    const rec = getSpell(spellId), m = spellMeta(rec); const wrec = lo?.activeRec; if (!rec || !wrec) return null;
    const info = lo.famInfo?.(wrec); const fam = info?.family || 'blades';
    const el = SCHOOLS[m.school]?.element || 'magic';
    S.imbued = { spell: spellId, school: m.school, el, family: fam, weapon: wrec.id, hits: 6, until: now() + (fam === 'streams' ? 5 : 20), shots: wrec.clip > 0 ? wrec.clip : 6 };
    // Spell charges bind to one weapon. Equipment fonts keep their own timer.
    say(ctx, `Imbued: ${wrec.label} carries ${rec.label}`); pfx(ctx, 'ring', p0().pos.clone().setY(p0().pos.y + 1), { color: rec.color, size: 1.6 });
    emit('imbue', { spell: spellId, weapon: wrec.id, family: fam });
    return S.imbued;
  };
  const p0 = () => ctx.player;
  // releaseImbue(trigger): a family moment (hit / finisher / parry / landing shot / painted point) lets the spell out at `pos`
  S.releaseImbue = (trigger, pos, o = {}) => {
    const I = S.imbued; if (!I) return false;
    if (now() > I.until) { S.imbued = null; return false; }
    const p = p0(); const at = pos ? (pos.clone ? pos.clone() : V3(pos.x, pos.y, pos.z)) : p.pos.clone().addScaledVector(fwdOf(p), 2);
    const kind = { ember: 'flame', rime: 'ice', tempest: 'charged', tide: 'puddle', grove: 'bramble', dawn: 'glow', dusk: 'shade', clockwork: null }[I.school];
    if (o.zone !== false && kind) ctx.elements?.surface?.(at, o.r ?? 1.6, kind, 6);
    if (I.el && I.el !== 'magic') { try { ctx.elements?.area?.(at, (o.r ?? 1.6) + 0.5, I.el, { from: p, damage: 1 }); } catch (e) {} }
    if (I.school === 'clockwork') for (const x of foesNear(ctx, at, 3)) if ('stopT' in x) x.stopT = Math.max(x.stopT || 0, 1.2);
    pfx(ctx, 'ring', at.clone().setY(at.y + 0.4), { color: SCHOOLS[I.school]?.color ?? 0xffffff, size: 1.4 });
    I.hits--; emit('imbueRelease', { trigger, spell: I.spell, pos: at });
    if (I.hits <= 0) { S.imbued = null; say(ctx, 'Imbue spent'); }
    return true;
  };
  // ---- deck mode
  S.setDeck = (ids) => {
    if (!Array.isArray(ids)) return false;
    const out = []; const count = {};
    for (const raw of ids) { const id = String(raw).replace(SPELL_PART, ''); if (!getSpell(id) || !allowed(id)) continue; count[id] = (count[id] || 0) + 1; if (count[id] > 2) continue; if (out.length >= S.deckSize) break; out.push({ id, level: 1 }); }
    S.library = out; S.newRun(); return true;
  };
  S.setOpening = (id) => { S.opening = id && S.library.some((c) => c.id === id) ? id : null; emit('spell', { deck: S.deck, selected: S.selected, opening: S.opening }); };
  S.keep = (i = S.selected) => { const d = S.deck[i]; if (!d || S.mode !== 'deck') return false; d.pinned = !d.pinned; say(ctx, d.pinned ? `${getSpell(d.id)?.label}: kept (+50% cost)` : 'Unpinned'); emit('spell', { deck: S.deck, selected: S.selected, keep: i }); return true; };
  S.newRun = () => {
    S._link=null; S.shuffleT=0;
    if (S.mode !== 'deck') return;
    S.drawPile = shuffle(S.library.map((c) => ({ ...c }))); S.discard = []; S.deck.length = 0;
    if (S.opening) { const k = S.drawPile.findIndex((c) => c.id === S.opening); if (k > 0) S.drawPile.unshift(...S.drawPile.splice(k, 1)); }
    for (let i = 0; i < S.handSize; i++) { const c = S.drawPile.shift(); if (!c) break; S.deck.push({ id: c.id, level: c.level, cd: 0, flash: now() }); }
    S.selected = 0; emit('spell', { deck: S.deck, selected: 0, mode: 'deck', hand: true });
  };
  S._discardSlot = (i) => {
    const d = S.deck[i]; if (!d || d.pinned) return;
    S.discard.push({ id: d.id, level: d.level });
    S.deck[i] = { id: d.id, level: d.level, cd: 0.6, drawing: true, flash: now() };
  };
  S._draw = (i) => {
    if (!S.drawPile.length) {
      if (!S.discard.length) { S.deck.splice(i, 1); S.selected = Math.min(S.selected, Math.max(0, S.deck.length - 1)); return; }
      S.shuffleT = 1.5; S.drawPile = shuffle(S.discard.splice(0)); emit('deckShuffle', { n: S.drawPile.length }); say(ctx, 'Shuffling the deck...'); psfx(ctx, 'dice', {});
    }
    const c = S.drawPile.shift(); S.deck[i] = { id: c.id, level: c.level, cd: 0, flash: now() }; emit('spell', { deck: S.deck, selected: S.selected, drew: c.id, hand: true });
  };
  S.add = (id) => {
    if (!allowed(id)) { say(ctx, 'That school is not allowed here'); return false; }
    if (S.mode !== 'deck') return base.add(id);
    const rec = getSpell(id); if (!rec) return false;
    const copies = S.library.filter((c) => c.id === id);
    if (copies.length < 2 && S.library.length < S.deckSize) { S.library.push({ id, level: copies[0]?.level ?? 1 }); if (S.deck.length < S.handSize) S.deck.push({ id, level: copies[0]?.level ?? 1, cd: 0, flash: now() }); else S.drawPile.push({ id, level: copies[0]?.level ?? 1 }); emit('spell', { deck: S.deck, selected: S.selected, added: id, mode: 'deck' }); return true; }
    if (copies.length) { const lv = Math.min(3, copies[0].level + 1); for (const c of [...S.library, ...S.drawPile, ...S.discard, ...S.deck]) if (c.id === id) c.level = lv; emit('spell', { deck: S.deck, selected: S.selected, levelUp: id, level: lv }); return true; }
    return false;
  };
  S.reset = () => { base.reset(); S._link=null; S._hist.length=0; castHeld=0; castArmed=false;lastPr=false;S.charge=0; S.castCount=0;S.twists={}; S.library.length = 0; S.drawPile.length = 0; S.discard.length = 0; S.shuffleT = 0; S.attune = null; S.freeNext = 0; S.imbued = null; };
  // ---- update: overcast charge, draws, shuffles, resonance perks, rewind history
  let castHeld = 0, castArmed = false, histT = 0, moteT = 0, lastPr = false;
  S.update = (dt) => {
    if (ctx.spells !== S) return;
    const inp = ctx.input, p = ctx.player;
    // Clockwork resonance: cooldowns tick 25% faster in the air
    if (p && !p.grounded && S.resonance('clockwork')) for (const d of S.deck) if (d.cd > 0 && !d.drawing) d.cd = Math.max(0, d.cd - dt * 0.25);
    if (S.mode === 'deck') {
      if (S.shuffleT > 0) S.shuffleT = Math.max(0, S.shuffleT - dt);
      for (let i = 0; i < S.deck.length; i++) { const d = S.deck[i]; if (d.drawing) { d.cd -= dt; if (d.cd <= 1e-8 && S.shuffleT <= 1e-8) S._draw(i); } }
    }
    // overcast: the press arms, release casts; 1.0 s held = Overcast. Attack does the same while a card is armed.
    let castPressed = false;
    if(p?.dead){S._hist.length=0;S._link=null;}
    if(S.imbued && now()>=S.imbued.until) S.imbued=null;
    if (inp?.cast && S.overcastOn && S.deck.length && p && !p.dead && !(p.mounted&&!p.mounted.allowLoadout)) {
      const pr = !!inp.cast.pressed; if (pr && !lastPr) { castArmed = true; castHeld = 0; } lastPr = pr;
      if (castArmed) {
        if (inp.cast.held || inp.cast.down) { castHeld += dt; if (castHeld >= 1.0-1e-8) { castArmed = false; S.cast(S.selected, { overcast: true }); } else if (castHeld > 0.3 && Math.floor(castHeld*15)!==Math.floor((castHeld-dt)*15)) pfx(ctx, 'sparkle', p.pos.clone().setY(p.pos.y + 0.2 + castHeld * 1.6), { count: 1, color: SCHOOLS[spellMeta(S.deck[S.selected]?.id)?.school]?.color ?? 0xffffff }); }
        else { castArmed = false; castPressed = true; }
      }
    } else {castArmed=false;castHeld=0;lastPr=false;}
    S.charge=castArmed?castHeld:0;
    const cp = inp?.cast; let saved = null;
    if (cp && S.overcastOn) { saved = cp.pressed; cp.pressed = false; }
    base.update(dt);
    if (cp && S.overcastOn) cp.pressed = saved;
    if (castPressed && !(p?.mounted && !p.mounted.allowLoadout)) S.cast(S.selected);
    // rewind history (3 s)
    if (p?.pos && !p.dead && (histT -= dt) <= 1e-8) { histT += 0.1; if (p.grounded !== false) { S._hist.push({ pos: p.pos.clone(), yaw: p.yaw }); if (S._hist.length > 30) S._hist.shift(); } }
    // Ember resonance: burning foes near you drop mana motes
    if ((moteT -= dt) <= 0) { moteT = 1; if (p && S.resonance('ember')) { const n = foesNear(ctx, p.pos, 14).filter((x) => x._es?.burn > 0).length; if (n) { S.addMana(2 * n); pfx(ctx, 'sparkle', p.pos.clone().setY(p.pos.y + 1.4), { count: n, color: 0x9a6ad8 }); } }
      if (p && S.resonance('rime')) for (const x of foesNear(ctx, p.pos, 20)) if (x.frozenT > 0 && (!x._cbRime || x._cbRime<=now())) { x.frozenT *= 2; x._cbRime=now()+x.frozenT; } }
  };
  // Dawn resonance: parry / perfect dodge restores 15 mana
  const offs = [];
  try { offs.push(ctx.events?.on?.('parry', () => { if (S.resonance('dawn')) S.addMana(15); })); offs.push(ctx.events?.on?.('perfectDodge', () => { if (S.resonance('dawn')) S.addMana(15); })); } catch (e) {}
  S._offs = offs.filter((f) => typeof f === 'function');
  S.dispose = () => { for (const f of S._offs) { try { f(); } catch (e) {} } S._offs = []; };
  // Dusk crit: the first hit after a blink
  try { ctx.combat?.addDamageMod?.((h, e) => { const p = ctx.player; if (p?._cbCritNext > now() && (h.from === p || h.owner === p)) { p._cbCritNext = 0; h.damage = (h.damage ?? 1) * 2; h.crit = true; try { ctx.events?.emit('modDamage', { pos: e.pos.clone().setY(e.pos.y + 1.6), amount: 'CRIT!', text: 'CRIT!', color: 0x9a6ad8 }); } catch (err) {} } return h; }); } catch (e) {}
  // starting deck (deck mode): settings.startDeck, else the bar starting spells
  if (S.mode === 'deck') {
    const start = Array.isArray(st.startDeck) ? st.startDeck : S.deck.map((d) => d.id);
    S.deck.length = 0; S.setDeck(start);
  }
}
