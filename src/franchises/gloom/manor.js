// gloom Wave 4 MECHANISMS: light-and-dark rules, the mansion's clock and the stealth toolkit (docs/design/franchises_A.md 6.4).
// Signature (tag 'signature'): Candle Stand (a light source: candle / candelabra / wall lamp / hearth), Moon Window (a shuttered
// moonbeam cone: the room-wide light switch), Dark Floor (a pit until light touches it), House Clock (the level's hour hand: strikes,
// flips a channel every hour, rule counter `hour`), Snuff Draft (a timed window gust that blows candles out), Storm Window (lightning
// lights the whole level for a blink).
// Mansion + stealth: Hourglass Platform (solid N s after you flip it), Creaky Floor (makes noise unless you creep: wakes watchers),
// Hiding Wardrobe (step in: watchers lose you), Bell Pull (rings a servant bell somewhere else: watchers go to look), Rotating Bookcase
// (stand on the disc, pull the book: you spin into the next room), Veil Rift (flips the Veil around it for a few seconds).
// Every light source is in lightSet(ctx) with setLit(on) so Snuffers, Moon Moths, Matchboxes and Night Owls can find it.
import * as THREE from 'three';
import { Mech, num, bool, str, toast, getPlayer, toWorld, chanColor } from '../../parts/mech_util.js';
import { box, cyl, sensor, sensorCyl } from '../../collision/shapes.js';
import { npcHub } from '../../systems/npc.js';
import { GL, gk, emis, ghostMat, candle, cobweb, moon } from './models.js';
import { veilInit, veilGrade, setVeil, veilOn } from './veil.js';
import { lightSet, lightState, litAt, lightTick, coneCovers, flash, heroLit, LIGHT_RULE_PROP } from './light.js';

const TAU = Math.PI * 2;
const _a = new THREE.Vector3(), _b = new THREE.Vector3();
const N = (label, d, min, max, step, tip) => ({ type: 'number', label, default: d, min, max, step, tip });
const SEL = (label, options, d, tip) => ({ type: 'select', label, options, default: d, tip });
const B = (label, d, tip) => ({ type: 'bool', label, default: d, tip });
const CH = (label = 'Channel', d = '', tip) => ({ type: 'select', label, options: ['', 'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'], default: d, tip });
const sig = (ctx, ch) => { try { return !!ctx.signals?.get?.(ch); } catch (e) { return false; } };
const setSig = (ctx, ch, on) => { if (!ch) return; try { ctx.signals?.set?.(ch, !!on); } catch (e) {} };
const named = (o, n) => { o.name = n; return o; };
// per-entity materials for a subtree whose opacity this entity animates (kit materials are shared caches)
const ownMats = (o) => { o?.traverse?.((m) => { if (m.isMesh && m.material && !m.userData.ownMat) { m.material = m.material.clone(); m.userData.ownMat = true; } }); return o; };
const at = (o, x = 0, y = 0, z = 0, ry = 0) => { o.position.set(x, y, z); if (ry) o.rotation.y = ry; return o; };
const M = (o) => ({ category: 'contraptions', scaleMode: 'none', tier: 0, franchise: 'gloom', props: {}, w4: true, ...o, tags: ['gloom', 'spooky', 'mansion', ...(o.tags || [])] });
const SIGM = (o) => M({ ...o, tags: ['signature', 'light', ...(o.tags || [])] });

// interactable helper (Interact prompt of the NPC hub): call from step(); adds itself once, removed on dispose
function useable(ent, prompt, fn, range = 2.2) {
  const H = npcHub(ent.ctx); if (!H) return;
  if (!ent._use) { ent._use = { get pos() { return ent.pos; }, get alive() { return ent.alive !== false; }, talkRange: range, bubbleY: 2, prompt, interact: () => fn() }; H.inter.add(ent._use); const d = ent.dispose?.bind(ent); ent.dispose = () => { try { H.inter.delete(ent._use); } catch (e) {} d?.(); }; }
  ent._use.prompt = typeof prompt === 'function' ? prompt() : prompt; H.tick(1 / 60);
}
class LMech extends Mech { step(dt, ctx) { veilInit(ctx); veilGrade(ctx, dt); lightTick(ctx, dt); this.tick?.(dt, ctx); } }

// ====================================================================================== Candle Stand (light source)
const STYLES = { candle: { r: 3.5, h: 1.1 }, candelabra: { r: 5, h: 1.6 }, wall_lamp: { r: 4.5, h: 2.2 }, hearth: { r: 6.5, h: 1.2 } };
class LightSource extends LMech {
  constructor(part, ctx) {
    super(part, ctx); this.style = str(part, 'style', 'candle', Object.keys(STYLES)); this.lightRadius = num(part, 'radius', STYLES[this.style].r);
    this.lit = bool(part, 'startLit', true); this.channel = str(part, 'channel', ''); this.relight = num(part, 'relight', 0); this.offT = 0; this.k = this.lit ? 1 : 0;
    lightSet(ctx).add(this); this.flames = []; this.object3D.traverse((o) => { if (o.name === 'flame') this.flames.push(o); }); this.halo = this.object3D.getObjectByName('halo');
  }
  setLit(on, why) {
    on = !!on; if (on === this.lit) return false; this.lit = on; this.offT = 0; setSig(this.ctx, this.channel, on);
    const w = this.world(0, STYLES[this.style].h, 0); this.burst(on ? 'sparkle' : 'smoke', w, { count: on ? 8 : 6, color: on ? GL.flame : 0x9a90b0 }); this.sfx(on ? 'pop' : 'whoosh', { pitch: on ? 1.4 : 1.8, volume: 0.4 });
    try { this.ctx.events?.emit?.('gloomLight', { entity: this, lit: on, why }); } catch (e) {}
    return true;
  }
  onHit(hit) { const k = hit?.kind, el = hit?.element; if (k === 'fire' || el === 'fire' || el === 'light' || k === 'magic') { this.setLit(true, 'fire'); return true; } if (k === 'water' || el === 'water' || k === 'wind' || el === 'wind') { this.setLit(false, 'water'); return true; } this.setLit(!this.lit, 'hit'); return true; }
  onRuleAction(verb) { if (verb === 'activate' || verb === 'on' || verb === 'open') return this.setLit(true, 'rule') || true; if (verb === 'deactivate' || verb === 'off' || verb === 'close') return this.setLit(false, 'rule') || true; if (verb === 'toggle') return this.setLit(!this.lit, 'rule') || true; return false; }
  tick(dt, ctx) {
    if (this.channel && this._ch === undefined) { this._ch = sig(ctx, this.channel); setSig(ctx, this.channel, this.lit); }
    useable(this, () => (this.lit ? 'Snuff' : 'Light'), () => this.setLit(!this.lit, 'hand'), 1.8);
    if (!this.lit && this.relight > 0 && (this.offT += dt) > this.relight) this.setLit(true, 'relight');
    this.k += ((this.lit ? 1 : 0) - this.k) * Math.min(1, dt * 8);
    const fl = 0.85 + 0.15 * Math.sin(this.t * 17 + this.pos.x) * Math.sin(this.t * 7.3);
    for (const f of this.flames) { f.visible = this.k > 0.05; f.scale.set(this.k, this.k * fl, this.k); }
    if (this.halo) { this.halo.visible = this.k > 0.05; this.halo.scale.setScalar(Math.max(0.01, this.k) * this.lightRadius); }
  }
  dispose() { lightSet(this.ctx).delete(this); super.dispose?.(); }
}
function haloDisc(kit, color = 0xffd27a) { const m = new THREE.Mesh(new THREE.CircleGeometry(1, 32).rotateX(-Math.PI / 2), kit.glow ? kit.glow(color, { opacity: 0.13 }) : kit.mat(color, { transparent: true, opacity: 0.13 })); m.material.depthWrite = false; m.position.y = 0.04; m.renderOrder = 2; m.castShadow = false; m.name = 'halo'; return m; }
function buildLight(part, kit) {
  const F = gk(kit); const st = STYLES[part?.props?.style] ? part.props.style : 'candle'; const g = kit.group();
  if (st === 'candle') { g.add(kit.cyl(0.25, 0.32, 0.08, F.m(GL.iron), 10)); g.add(kit.cyl(0.05, 0.07, 0.75, F.m(GL.iron), 6)); const dish = kit.cyl(0.2, 0.12, 0.08, F.m(GL.gold), 10); dish.position.y = 0.75; g.add(dish); g.add(at(candle(kit, F, 0.3, 0.07), 0, 0.82)); }
  else if (st === 'candelabra') { g.add(kit.cyl(0.32, 0.4, 0.1, F.m(GL.gold), 12)); g.add(kit.cyl(0.06, 0.08, 1.1, F.m(GL.gold), 8)); const arm = kit.box(1.1, 0.06, 0.06, F.m(GL.gold)); arm.position.y = 1.05; g.add(arm); for (const x of [-0.5, 0, 0.5]) { g.add(at(kit.cyl(0.09, 0.06, 0.08, F.m(GL.gold), 8), x, 1.1)); g.add(at(candle(kit, F, x ? 0.3 : 0.4, 0.06), x, 1.17)); } }
  else if (st === 'wall_lamp') { const plate = F.panel(0.5, 0.8, 0.1, GL.iron, 0.04); plate.position.set(0, 1.6, -0.2); g.add(plate); const arm = kit.box(0.06, 0.06, 0.45, F.m(GL.iron)); arm.position.set(0, 1.9, 0); g.add(arm); const cage = kit.cyl(0.18, 0.14, 0.4, kit.mat(0xffe9b0, { transparent: true, opacity: 0.45 }), 8); cage.position.set(0, 1.75, 0.2); g.add(cage); g.add(at(candle(kit, F, 0.2, 0.05), 0, 1.78, 0.2)); const cap = kit.cone(0.22, 0.2, F.m(GL.iron), 8); cap.position.set(0, 2.15, 0.2); g.add(cap); }
  else { g.add(F.panel(2.4, 0.35, 1.0, GL.stone, 0.06)); for (const sx of [-1, 1]) g.add(at(F.panel(0.45, 1.7, 0.9, GL.stone, 0.06), sx * 1.0, 0.35)); g.add(at(F.panel(2.6, 0.3, 1.1, GL.stone, 0.06), 0, 2.0)); g.add(at(kit.box(1.5, 0.12, 0.6, F.m(GL.woodDark)), 0, 0.4)); for (const x of [-0.4, 0, 0.4]) { const f = kit.cone(0.22, 0.6, emis(F, GL.flame, 1.3), 7); f.position.set(x, 0.5, 0); f.name = 'flame'; f.castShadow = false; g.add(f); } }
  g.add(haloDisc(kit)); return g;
}
const candleStand = SIGM({ id: 'gloom_candle_stand', label: 'Candle Stand', size: [1, 1.6, 1], tags: ['candle', 'lamp', 'light source', 'fire', 'switch'],
  description: 'A light source (candle, candelabra, wall lamp or hearth): its glow is LIT space. Dark Floors turn solid in it, Shylights freeze, watchers see you in it. Press Interact (or hit it) to light or snuff it; fire lights it, water and wind put it out. Its channel follows the flame',
  props: { style: SEL('Style', Object.keys(STYLES), 'candle', 'The look and the default light radius'), radius: N('Light radius (m)', 3.5, 1, 20, 0.25, 'How far the light reaches'), startLit: B('Starts lit', true), channel: CH('Channel = lit'), relight: N('Relights after (s)', 0, 0, 60, 1, '0 = stays out') },
  colliders: (part) => (part?.props?.style === 'hearth' ? [box(2.6, 2.3, 1.1)] : part?.props?.style === 'wall_lamp' ? [] : [cyl(0.3, 1.2)]),
  buildMesh: buildLight, create: (part, ctx) => new LightSource(part, ctx), accepts: ['activate', 'deactivate', 'toggle'] });

// ====================================================================================== Moon Window (cone of moonlight + shutters)
class MoonWindow extends LMech {
  constructor(part, ctx) {
    super(part, ctx); this.reach = num(part, 'reach', 10); this.pitch = (num(part, 'angle', 40) * Math.PI) / 180; this.half = (num(part, 'spread', 22) * Math.PI) / 360;
    this.channel = str(part, 'channel', ''); this.open = bool(part, 'startOpen', true); this.cloud = num(part, 'cloud', 0); this.k = this.open ? 1 : 0; this.lit = this.open;
    this.apex = this.world(0, 2.6, 0.2); lightSet(ctx).add(this); this.shaft = ownMats(this.object3D.getObjectByName('shaft')); this.shut = [this.object3D.getObjectByName('shutL'), this.object3D.getObjectByName('shutR')];
  }
  covers(pos, extra) { return this.lit && coneCovers(this.apex, this.yaw, this.pitch, this.half, this.reach, pos, extra); }
  setLit(on) { on = !!on; if (on === this.open) return false; this.open = on; this.sfx('door', { pitch: on ? 1.3 : 0.9, volume: 0.5 }); setSig(this.ctx, this.channel && !this.chIn ? this.channel : '', on); return true; }
  onHit() { this.setLit(!this.open); return true; }
  onRuleAction(verb) { if (verb === 'open' || verb === 'activate') return this.setLit(true) || true; if (verb === 'close' || verb === 'deactivate') return this.setLit(false) || true; if (verb === 'toggle') return this.setLit(!this.open) || true; return false; }
  tick(dt, ctx) {
    this.chIn = !!this.channel && bool(this.part, 'follow', false);
    if (this.chIn) this.open = sig(ctx, this.channel);
    useable(this, () => (this.open ? 'Close the shutters' : 'Open the shutters'), () => this.setLit(!this.open), 2.4);
    const clouded = this.cloud > 0 && ((ctx.time ?? 0) % (this.cloud * 2)) > this.cloud * 1.5; // clouds cover the moon for the last quarter
    this.lit = this.open && !clouded; this.k += ((this.lit ? 1 : 0) - this.k) * Math.min(1, dt * 5);
    if (this.shaft) { this.shaft.visible = this.k > 0.03; this.shaft.material.opacity = 0.16 * this.k; }
    for (const [i, s] of this.shut.entries()) if (s) s.rotation.y = (i ? -1 : 1) * (this.open ? 1.4 : 0);
  }
  dispose() { lightSet(this.ctx).delete(this); super.dispose?.(); }
}
function buildMoonWindow(part, kit) {
  const F = gk(kit); const g = kit.group(); const R = num(part, 'reach', 10), pitch = (num(part, 'angle', 40) * Math.PI) / 180, half = (num(part, 'spread', 22) * Math.PI) / 360;
  g.add(at(F.panel(2.2, 0.25, 0.5, GL.stone, 0.05), 0, 1.4)); g.add(at(F.panel(2.2, 0.3, 0.5, GL.stone, 0.05), 0, 3.6)); for (const sx of [-1, 1]) g.add(at(F.panel(0.25, 2.2, 0.5, GL.stone, 0.05), sx * 1.0, 1.55));
  const pane = kit.box(1.75, 2.0, 0.05, kit.mat(0x9ad8ff, { transparent: true, opacity: 0.35, emissive: 0x6a8acf, emissiveIntensity: 0.4 })); pane.position.set(0, 1.62, 0); g.add(pane);
  g.add(at(kit.box(0.06, 2.0, 0.08, F.m(GL.iron)), 0, 1.62)); g.add(at(kit.box(1.75, 0.06, 0.08, F.m(GL.iron)), 0, 2.6)); const mn = moon(kit, F, 0.3); mn.position.set(0.4, 3.0, -0.1); g.add(mn);
  for (const [sx, n] of [[-1, 'shutL'], [1, 'shutR']]) { const h = named(kit.group(), n); h.position.set(sx * 0.9, 1.6, 0.3); const s = kit.box(0.88, 2.0, 0.06, F.m(GL.wood)); s.geometry.translate(-sx * 0.44, 0, 0); h.add(s); g.add(h); }
  // the moonbeam shaft (a cone from the window down to the floor)
  const len = R; const geo = new THREE.ConeGeometry(Math.tan(half) * len, len, 20, 1, true).translate(0, -len / 2, 0); // apex at the window, opening down -Y
  const sh = new THREE.Mesh(geo, kit.mat(0xd8e8ff, { transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide, emissive: 0xb0c8ff, emissiveIntensity: 0.6 }));
  sh.position.set(0, 2.6, 0.2); sh.rotation.x = -(Math.PI / 2 - pitch); sh.name = 'shaft'; sh.castShadow = false; sh.renderOrder = 3; sh.raycast = () => {}; g.add(sh); return g;
}
const moonWindow = SIGM({ id: 'gloom_moon_window', label: 'Moon Window', size: [2.4, 3.8, 0.6], tags: ['window', 'moonbeam', 'shutter', 'curtain', 'cone', 'room light'],
  description: 'A tall window that throws a cone of moonlight into the room: everything in the beam is LIT. Open or close its shutters (Interact, hit, rules or a channel) to switch the room\'s light; clouds can cover the moon on a timer. Point it into the room (+Z)',
  props: { reach: N('Beam reach (m)', 10, 3, 30, 0.5), angle: N('Tilt down (deg)', 40, 0, 85, 1, 'How steeply the beam falls'), spread: N('Beam width (deg)', 22, 6, 80, 1), startOpen: B('Shutters open', true), channel: CH('Channel'), follow: B('Follow channel', false, 'On: the channel opens / closes it. Off: it writes its state to the channel'), cloud: N('Clouds every (s)', 0, 0, 60, 1, '0 = clear night. Else clouds hide the moon for the last quarter of each cycle') },
  colliders: () => [box(2.4, 3.8, 0.5, [0, 0, -0.1])], buildMesh: buildMoonWindow, create: (part, ctx) => new MoonWindow(part, ctx), accepts: ['open', 'close', 'toggle'] });

// ====================================================================================== Dark Floor (a pit until light touches it)
class DarkFloor extends LMech {
  constructor(part, ctx) { super(part, ctx); this.inv = str(part, 'rule', 'lit') === 'dark'; this.k = 0; this.solid = null; this.top = ownMats(this.object3D.getObjectByName('boards')); this.mist = this.object3D.getObjectByName('mist'); this.acc = 0; }
  tick(dt, ctx) {
    if ((this.acc -= dt) <= 0) { this.acc = 0.06; const s = this.part.scale || [1, 1, 1], hx = (s[0] || 1) * 0.9, hz = (s[2] || 1) * 0.9; let lit = false;
      for (const [x, z] of [[0, 0], [hx, hz], [-hx, hz], [hx, -hz], [-hx, -hz]]) { const w = this.world(x / (s[0] || 1), 0.4, z / (s[2] || 1)); if (litAt(ctx, w, 0.2)) { lit = true; break; } }
      const on = this.inv ? !lit : lit; if (on !== this.solid) { this.solid = on; this.setColEnabled(0, on); if (this._seen) this.sfx(on ? 'pop' : 'whoosh', { pitch: on ? 1.6 : 0.6, volume: 0.25 }); this._seen = true; } }
    this.k += ((this.solid ? 1 : 0) - this.k) * Math.min(1, dt * 10);
    if (this.top) { this.top.visible = this.k > 0.05; this.top.scale.y = Math.max(0.05, this.k); this.top.traverse((o) => { if (o.material && o.material.transparent) o.material.opacity = 0.25 + 0.75 * this.k; }); }
    if (this.mist) this.mist.visible = this.k < 0.95;
  }
}
const darkFloor = SIGM({ id: 'gloom_dark_floor', label: 'Dark Floor', category: 'land', scaleMode: 'xyz', size: [2, 0.4, 2], tags: ['floor', 'pit', 'bridge', 'light rule', 'trap'],
  description: 'Floorboards that only exist in the light: in the dark this is a misty pit. Light it with a candle, a lantern, a moonbeam, a Candle Procession or the Lantern Warden\'s own beam and you can walk on it. Set Rule to dark for boards that vanish in light instead. Lay them in rows',
  props: { rule: SEL('Rule', ['lit', 'dark'], 'lit', 'lit: solid only while lit. dark: solid only while dark') },
  colliders: () => [box(2, 0.4, 2)],
  buildMesh: (part, kit) => { const F = gk(kit); const g = kit.group(); const boards = named(kit.group(), 'boards'); const m = kit.mat(0x8a6a58, { transparent: true, opacity: 1 }); for (let i = 0; i < 4; i++) { const b = kit.box(0.46, 0.4, 1.96, m); b.position.x = -0.75 + i * 0.5; boards.add(b); } boards.add(at(kit.box(1.98, 0.05, 0.1, emis(F, part?.props?.rule === 'dark' ? GL.lilac : GL.flame, 0.6)), 0, 0.38, 0.95)); g.add(boards);
    const mist = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), kit.mat(0x3a2a5a, { transparent: true, opacity: 0.55, depthWrite: false })); mist.position.y = 0.2; mist.name = 'mist'; mist.userData.passable = 'pit mist'; mist.castShadow = false; g.add(mist); return g; },
  create: (part, ctx) => new DarkFloor(part, ctx) });

// ====================================================================================== House Clock (the level's hour hand)
class HouseClock extends LMech {
  constructor(part, ctx) { super(part, ctx); this.period = Math.max(1, num(part, 'period', 8)); this.hours = Math.round(Math.max(2, num(part, 'hours', 12))); this.h0 = Math.round(num(part, 'startHour', 12)); this.channel = str(part, 'channel', 'A'); this.extra = 0; this.last = null; this.hand = this.object3D.getObjectByName('hand'); this.pend = this.object3D.getObjectByName('pend'); }
  hour() { const n = Math.floor((this.ctx.time ?? 0) / this.period) + this.extra; return ((this.h0 - 1 + n) % this.hours + this.hours) % this.hours + 1; }
  advance(n = 1) { this.extra += n; this.sfx('bell', { pitch: 0.7 }); this.burst('sparkle', this.world(0, 2.6, 0.4), { count: 10, color: GL.gold }); }
  onHit() { this.advance(1); return true; }
  onRuleAction(verb) { if (verb === 'activate' || verb === 'toggle') { this.advance(1); return true; } return false; }
  tick(dt, ctx) {
    useable(this, 'Turn the hands (+1 hour)', () => this.advance(1), 2.2);
    const h = this.hour();
    if (h !== this.last) {
      const first = this.last == null; this.last = h; setSig(ctx, this.channel, h % 2 === 1);
      try { ctx.rules?.vars?.set?.('hour', h); } catch (e) {}
      if (!first) { this.sfx('bell', { pitch: 0.45, volume: 0.8 }); try { ctx.events?.emit?.('clockworkCycle', { entity: this, cycle: h }); ctx.events?.emit?.('houseClock', { hour: h, entity: this }); } catch (e) {} }
    }
    const f = ((ctx.time ?? 0) % this.period) / this.period;
    if (this.hand) this.hand.rotation.z = -((h - 1 + f) / this.hours) * TAU;
    if (this.pend) this.pend.rotation.z = Math.sin((ctx.time ?? 0) * Math.PI) * 0.3;
  }
}
const houseClock = SIGM({ id: 'gloom_house_clock', label: 'House Clock', size: [1.4, 3.4, 0.9], tags: ['clock', 'hour', 'timer', 'beat', 'channel', 'grandfather'],
  description: 'The mansion\'s grandfather clock runs the house: every Hour (s) it strikes, the rule counter hour goes up (1..12) and its channel flips (on in odd hours, off in even ones): wire stairs, doors and ghosts to appear and vanish by the hour. Interact or hit it to turn the hands one hour forward (so does a Clock Key)',
  props: { period: N('One hour lasts (s)', 8, 1, 120, 0.5), hours: N('Hours on the face', 12, 2, 13, 1), startHour: N('Starts at hour', 12, 1, 13, 1), channel: CH('Channel (on in odd hours)', 'A') },
  colliders: () => [box(1.3, 3.2, 0.8)],
  buildMesh: (part, kit) => { const F = gk(kit); const g = kit.group(); g.add(F.panel(1.2, 3.0, 0.7, GL.woodDark, 0.06)); g.add(at(kit.cone(0.75, 0.5, F.m(GL.wood), 4), 0, 3.0, 0, Math.PI / 4));
    const face = kit.cyl(0.45, 0.45, 0.06, F.m(GL.bone), 24); face.rotation.x = Math.PI / 2; face.position.set(0, 2.45, 0.36); g.add(face);
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; const t = kit.box(0.04, 0.09, 0.02, F.m(GL.deep)); t.position.set(Math.sin(a) * 0.36, 2.41 + Math.cos(a) * 0.36, 0.4); t.rotation.z = -a; g.add(t); }
    const hand = named(kit.group(), 'hand'); hand.position.set(0, 2.45, 0.41); const hb = kit.box(0.05, 0.36, 0.02, F.m(GL.deep)); hand.add(hb); g.add(hand);
    const win = kit.box(0.7, 1.3, 0.04, kit.mat(0x332244, { transparent: true, opacity: 0.6 })); win.position.set(0, 0.6, 0.35); g.add(win);
    const pend = named(kit.group(), 'pend'); pend.position.set(0, 1.85, 0.3); const rod = kit.box(0.04, 1.0, 0.03, F.m(GL.gold)); rod.position.y = -1.0; pend.add(rod); const bob = kit.cyl(0.16, 0.16, 0.05, F.m(GL.gold), 14); bob.rotation.x = Math.PI / 2; bob.position.y = -1.1; pend.add(bob); g.add(pend);
    const e = F.eyes('button'); e.scale.setScalar(0.5); e.position.set(0, 2.85, 0.37); g.add(e); return g; },
  create: (part, ctx) => new HouseClock(part, ctx), accepts: ['activate', 'toggle'] });

// ====================================================================================== Snuff Draft (timed gust lane)
class SnuffDraft extends LMech {
  constructor(part, ctx) { super(part, ctx); this.len = num(part, 'length', 8); this.wid = num(part, 'width', 3); this.on = num(part, 'blow', 1.5); this.off = num(part, 'calm', 2.5); this.phase = num(part, 'phase', 0); this.push = num(part, 'push', 6); this.curt = this.object3D.getObjectByName('curt'); }
  blowing() { const T = this.on + this.off, c = (((this.ctx.time ?? 0) + this.phase * T) % T + T) % T; return { on: c >= this.off, warn: c > this.off - 0.6 && c < this.off }; }
  tick(dt, ctx) {
    const b = this.blowing(); if (this.curt) this.curt.rotation.x = b.on ? -0.9 + Math.sin(this.t * 20) * 0.08 : b.warn ? -0.15 + Math.sin(this.t * 30) * 0.05 : 0;
    if (!b.on) { this._was = false; return; }
    if (!this._was) { this._was = true; this.sfx('whoosh', { pitch: 0.6, volume: 0.6 }); }
    if ((this._pt = (this._pt || 0) - dt) <= 0) { this._pt = 0.12; this.burst('dust', this.world(0, 1.2, 1 + ((this.t * 7) % this.len)), { count: 1, color: 0xd8d0f0 }); }
    // candles in the lane go out (and a carried candle)
    for (const L of lightSet(ctx)) { if (!L || !L.pos || L.lit === false) continue; const l = this.localOf(L.pos); if (l.z > 0 && l.z < this.len && Math.abs(l.x) < this.wid / 2 && l.y > -0.5 && l.y < 3.5) { if (L.setLit && !(L instanceof MoonWindow)) L.setLit(false, 'draft'); else if (L.heroCandle) L.out = true; } }
    const p = getPlayer(ctx); if (p) { const l = this.localOf(p.pos); if (l.z > 0 && l.z < this.len && Math.abs(l.x) < this.wid / 2 && l.y > -0.5 && l.y < 3) { const f = Math.sin(this.yaw), g = Math.cos(this.yaw); p.addExternalVelocity?.({ x: f * this.push * dt * 8, y: 0, z: g * this.push * dt * 8 }); } }
  }
  localOf(w) { const dx = w.x - this.pos.x, dz = w.z - this.pos.z, c = Math.cos(this.yaw), s = Math.sin(this.yaw); return { x: dx * c - dz * s, y: w.y - this.pos.y, z: dx * s + dz * c }; }
}
const snuffDraft = SIGM({ id: 'gloom_snuff_draft', label: 'Snuff Draft', size: [2.4, 3, 0.6], tags: ['wind', 'draft', 'window', 'timer', 'candles', 'push'],
  description: 'A rattling window that gusts on a timer (the curtain twitches first): the draft blows out every candle and lamp in its lane (+Z), puts out a carried Candle and shoves you along. Run the lane between gusts, or relight behind you',
  props: { length: N('Lane length (m)', 8, 2, 30, 0.5), width: N('Lane width (m)', 3, 1, 12, 0.25), blow: N('Gust (s)', 1.5, 0.3, 10, 0.1), calm: N('Calm (s)', 2.5, 0.3, 20, 0.1), phase: N('Phase', 0, 0, 1, 0.05), push: N('Push', 6, 0, 20, 0.5) },
  colliders: () => [box(2.4, 3, 0.4, [0, 0, -0.1])],
  editorGizmo: (part) => { const L = num(part, 'length', 8), W = num(part, 'width', 3) / 2; const v = [[-W, 0.1, 0], [-W, 0.1, L], [W, 0.1, L], [W, 0.1, 0]].map((p) => new THREE.Vector3(...p)); v.push(v[0].clone()); return new THREE.Line(new THREE.BufferGeometry().setFromPoints(v), new THREE.LineBasicMaterial({ color: 0xd8d0f0, transparent: true, opacity: 0.8, depthTest: false })); },
  buildMesh: (part, kit) => { const F = gk(kit); const g = kit.group(); g.add(F.panel(2.4, 0.3, 0.4, GL.stone, 0.05)); g.add(at(F.panel(2.4, 0.3, 0.4, GL.stone, 0.05), 0, 2.7)); for (const sx of [-1, 1]) g.add(at(F.panel(0.3, 2.4, 0.4, GL.stone, 0.05), sx * 1.05, 0.3));
    g.add(at(kit.box(1.8, 2.4, 0.04, kit.mat(0x4a3a6a, { transparent: true, opacity: 0.5 })), 0, 0.3, -0.1)); const curt = named(kit.group(), 'curt'); curt.position.set(0, 2.6, 0.15); const c = kit.box(1.9, 2.2, 0.05, F.m(GL.red)); c.geometry.translate(0, -1.1 - 0.0, 0); c.position.y = 0; curt.add(c); g.add(curt); return g; },
  create: (part, ctx) => new SnuffDraft(part, ctx) });

// ====================================================================================== Storm Window (lightning flash controller)
class StormWindow extends LMech {
  constructor(part, ctx) { super(part, ctx); this.every = Math.max(1, num(part, 'every', 6)); this.len = num(part, 'flash', 0.6); this.phase = num(part, 'phase', 0); this.bolt = this.object3D.getObjectByName('bolt'); this.last = -1; }
  tick(dt, ctx) {
    const t = (ctx.time ?? 0) + this.phase * this.every, n = Math.floor(t / this.every), c = t - n * this.every;
    if (n !== this.last && c < 0.05 + dt) { this.last = n; if (n > 0 || c > 0) { flash(ctx, this.len); this.sfx('blast', { pitch: 0.35, volume: 0.6 }); try { ctx.camera?.shake?.(0.06, 200); } catch (e) {} } }
    if (this.bolt) this.bolt.visible = lightState(ctx).flashT > 0;
  }
}
const stormWindow = SIGM({ id: 'gloom_storm_window', label: 'Storm Window', size: [2.2, 3.4, 0.5], tags: ['lightning', 'storm', 'flash', 'reveal', 'timer'],
  description: 'A window onto the thunderstorm: every few seconds lightning flashes and the WHOLE level counts as lit for a blink. Dark Floors flick solid, Shylights freeze and watchers that need light can see you. Time your crossings to the thunder',
  props: { every: N('Flash every (s)', 6, 1, 60, 0.5), flash: N('Flash length (s)', 0.6, 0.1, 3, 0.1), phase: N('Phase', 0, 0, 1, 0.05) },
  colliders: () => [box(2.2, 3.4, 0.4)],
  buildMesh: (part, kit) => { const F = gk(kit); const g = kit.group(); g.add(F.panel(2.2, 3.4, 0.35, GL.stone, 0.05)); const pane = kit.box(1.6, 2.4, 0.04, kit.mat(0x1a1530, { emissive: 0x2a2050, emissiveIntensity: 0.5 })); pane.position.set(0, 0.5, 0.19); g.add(pane);
    const bolt = named(kit.group(), 'bolt'); for (const [x, y, r] of [[0.1, 2.4, 0.4], [-0.15, 1.8, -0.5], [0.1, 1.2, 0.4]]) { const s = kit.box(0.08, 0.7, 0.03, emis(F, 0xf8f4ff, 2)); s.position.set(x, y, 0.22); s.rotation.z = r; bolt.add(s); } bolt.visible = false; g.add(bolt); g.add(at(kit.box(0.06, 2.4, 0.08, F.m(GL.iron)), 0, 0.5, 0.2)); return g; },
  create: (part, ctx) => new StormWindow(part, ctx) });

// ====================================================================================== Hourglass Platform
class Hourglass extends LMech {
  constructor(part, ctx) { super(part, ctx); this.dur = num(part, 'time', 5); this.left = bool(part, 'startSolid', false) ? this.dur : 0; this.k = 0; this.top = ownMats(this.object3D.getObjectByName('slab')); this.sandT = this.object3D.getObjectByName('sandT'); this.sandB = this.object3D.getObjectByName('sandB'); this.glass = this.object3D.getObjectByName('glass'); }
  flip() { this.left = this.dur; this.sfx('spring', { pitch: 0.8 }); this.burst('sparkle', this.world(0, 0.6, 0), { count: 8, color: GL.gold }); }
  onHit() { this.flip(); return true; }
  onRuleAction(v) { if (v === 'activate' || v === 'toggle') { this.flip(); return true; } return false; }
  tick(dt) {
    useable(this, 'Flip the hourglass', () => this.flip(), 1.6);
    const wasOn = this.left > 0; this.left = Math.max(0, this.left - dt); const on = this.left > 0; if (on !== this._on) { this._on = on; this.setColEnabled(0, on); if (wasOn && !on) this.sfx('whoosh', { pitch: 1.5, volume: 0.4 }); }
    this.k += ((on ? 1 : 0) - this.k) * Math.min(1, dt * 10); const f = this.dur > 0 ? this.left / this.dur : 0;
    if (this.top) { this.top.scale.set(1, Math.max(0.05, this.k), 1); this.top.traverse((o) => { if (o.material?.transparent) o.material.opacity = 0.3 + 0.7 * this.k; }); }
    if (this.sandT) this.sandT.scale.y = Math.max(0.02, f); if (this.sandB) this.sandB.scale.y = Math.max(0.02, 1 - f);
    if (this.glass) this.glass.rotation.z = on ? 0 : Math.PI * Math.min(1, (1 - this.k));
  }
}
const hourglass = M({ id: 'gloom_hourglass_platform', label: 'Hourglass Platform', size: [3, 3, 3], tags: ['timer', 'platform', 'hourglass', 'sand', 'temporary'],
  description: 'A ghost-slab platform held up by a big hourglass. Hit it or press Interact at the glass and the slab turns solid for Time (s) while the sand runs: you can watch it drain. Flip it, then run',
  props: { time: N('Time (s)', 5, 0.5, 60, 0.5), startSolid: B('Starts solid', false) },
  colliders: () => [box(3, 0.3, 3, [0, 2.6, 0]), cyl(0.5, 2.3, [0, 0.15, 0])],
  buildMesh: (part, kit) => { const F = gk(kit); const g = kit.group(); const glass = named(kit.group(), 'glass'); glass.position.y = 1.3; g.add(glass);
    const gm = kit.mat(0xcfe8ff, { transparent: true, opacity: 0.35 }); const tb = kit.cone(0.45, 0.9, gm, 14); tb.rotation.x = Math.PI; tb.position.y = 1.0; glass.add(tb); const bb = kit.cone(0.45, 0.9, gm, 14); bb.position.y = -1.0; glass.add(bb);
    const sT = named(kit.cone(0.38, 0.75, F.m(GL.gold), 12), 'sandT'); sT.rotation.x = Math.PI; sT.position.y = 0.92; glass.add(sT); const sB = named(kit.cyl(0.4, 0.42, 0.5, F.m(GL.gold), 12), 'sandB'); sB.position.y = -0.98; glass.add(sB);
    for (const y of [-1.15, 1.0]) glass.add(at(kit.cyl(0.55, 0.55, 0.15, F.m(GL.woodDark), 12), 0, y)); for (const a of [0, 2.1, 4.2]) glass.add(at(kit.box(0.06, 2.2, 0.06, F.m(GL.woodDark)), Math.sin(a) * 0.5, -1.05, Math.cos(a) * 0.5));
    const slab = named(kit.group(), 'slab'); slab.position.y = 2.6; const s = kit.box(3, 0.3, 3, kit.mat(0xb79cff, { transparent: true, opacity: 1, emissive: 0x4a2d7a, emissiveIntensity: 0.3 })); slab.add(s); g.add(slab); g.userData.refs = { slab }; return g; },
  create: (part, ctx) => new Hourglass(part, ctx), accepts: ['activate', 'toggle'] });

// ====================================================================================== Creaky Floor (stealth noise)
class CreakyFloor extends LMech {
  constructor(part, ctx) { super(part, ctx); this.r = num(part, 'noise', 9); this.cd = 0; this.marks = this.object3D.getObjectByName('marks'); try { ctx.stealth?.enable?.(); } catch (e) {} }
  tick(dt, ctx) {
    this.cd -= dt; if (this.marks) this.marks.visible = litAt(ctx, this.pos, 0.5);
    const p = getPlayer(ctx); if (!p || !p.grounded || this.cd > 0) return; const l = this.playerLocal(); const s = this.part.scale || [1, 1, 1];
    if (!l || Math.abs(l.x) > 1 || Math.abs(l.z) > 1 || l.y < -0.2 || l.y > 0.6) return;
    const creep = ctx.input?.crouch?.held || (p.hSpeed ?? 0) < 2.6; if (creep) return;
    this.cd = 0.5; this.sfx('door', { pitch: 0.5 + ((this.t * 3) % 0.3), volume: 0.6 }); try { ctx.stealth?.noise?.(p.pos, this.r); } catch (e) {} void s;
  }
}
const creakyFloor = M({ id: 'gloom_creaky_floor', label: 'Creaky Floor', category: 'land', scaleMode: 'xyz', size: [2, 0.25, 2], tags: ['stealth', 'noise', 'floor', 'sneak', 'boards'],
  description: 'Old boards that CREAK when you walk or run over them: every watcher within Noise (m) comes to look. Creep (crouch or walk slowly) and they stay quiet. In lantern light the loose boards show chalk marks',
  props: { noise: N('Noise radius (m)', 9, 2, 30, 0.5) }, colliders: () => [box(2, 0.25, 2)],
  buildMesh: (part, kit) => { const F = gk(kit); const g = kit.group(); for (let i = 0; i < 5; i++) { const b = kit.box(0.38, 0.25, 1.96, F.m(i % 2 ? 0x6a4a3a : 0x7a5442)); b.position.x = -0.8 + i * 0.4; b.rotation.z = (i % 2 ? 1 : -1) * 0.02; g.add(b); }
    const marks = named(kit.group(), 'marks'); for (const [x, z] of [[-0.4, 0.3], [0.4, -0.4], [0, 0.6]]) { const x1 = kit.box(0.3, 0.01, 0.05, emis(F, 0xfff6d8, 0.8)); x1.rotation.y = 0.8; x1.position.set(x, 0.26, z); marks.add(x1); const x2 = kit.box(0.3, 0.01, 0.05, emis(F, 0xfff6d8, 0.8)); x2.rotation.y = -0.8; x2.position.set(x, 0.26, z); marks.add(x2); } marks.visible = false; g.add(marks); return g; },
  create: (part, ctx) => new CreakyFloor(part, ctx) });

// ====================================================================================== Hiding Wardrobe
class Wardrobe extends LMech {
  constructor(part, ctx) { super(part, ctx); this.mountable = true; this.isHideSpot = true; this.hidePlayer = true; this.protectsPlayer = true; this.riderPose = 'stand'; this.seatOffset = [0, 0.1, 0.1]; this.doors = [this.object3D.getObjectByName('dL'), this.object3D.getObjectByName('dR')]; this.peek = this.object3D.getObjectByName('peek'); this.rider = null; this.coolT = 0; try { ctx.stealth?.enable?.(); } catch (e) {} }
  get mountable() { return this._m && !(this.coolT > 0); } set mountable(v) { this._m = v; }
  onMount(p) { this.rider = p; this.sfx('door', { pitch: 0.8 }); if (!this._told) { this._told = true; toast(this.ctx, 'Hidden in the wardrobe: watchers cannot see you. Jump or action to step out'); } }
  onDismount() { this.rider = null; this.coolT = 0.6; }
  drive() {}
  discover(by) { const p = this.ctx.player; if (!p || p.mounted !== this) return; p.dismount?.(); this.coolT = 3; toast(this.ctx, 'Found you!'); this.sfx('kick', { pitch: 0.7 }); try { this.ctx.stealth?.alert?.(by, p.pos); } catch (e) {} }
  tick(dt) { if (this.coolT > 0) this.coolT -= dt; const o = this.rider ? 0.12 : 0; for (const [i, d] of this.doors.entries()) if (d) d.rotation.y += ((i ? -o : o) - d.rotation.y) * Math.min(1, dt * 8); if (this.peek) this.peek.visible = !!this.rider; if (this.rider) this.setPose?.(this.pos, this.yaw); }
}
const wardrobe = M({ id: 'gloom_hiding_wardrobe', label: 'Hiding Wardrobe', category: 'obstacles', size: [1.6, 2.6, 1], tags: ['stealth', 'hide', 'wardrobe', 'closet', 'sneak', 'furniture'],
  description: 'A tall wardrobe: press action next to it to step inside. Watchers cannot see you while you hide (their cones turn yellow); one that SAW you climb in will come and fling the doors open',
  colliders: () => [box(1.6, 2.6, 1)],
  buildMesh: (part, kit) => { const F = gk(kit); const g = kit.group(); g.add(F.panel(1.6, 2.5, 0.95, GL.woodDark, 0.05)); g.add(at(F.panel(1.75, 0.18, 1.05, GL.wood, 0.04), 0, 2.45)); for (const x of [-0.6, 0.6]) g.add(at(kit.box(0.15, 0.15, 0.15, F.m(GL.wood)), x, -0.05, 0.3));
    for (const [sx, n] of [[-1, 'dL'], [1, 'dR']]) { const h = named(kit.group(), n); h.position.set(sx * 0.78, 0.15, 0.49); const d = kit.box(0.76, 2.2, 0.06, F.m(GL.wood)); d.geometry.translate(-sx * 0.38, 0, 0); h.add(d); const k = kit.sphere(0.04, F.m(GL.gold)); k.position.set(-sx * 0.68, 1.1, 0.05); h.add(k); g.add(h); }
    const peek = named(F.eyes('round'), 'peek'); peek.scale.setScalar(0.45); peek.position.set(0, 1.75, 0.52); peek.visible = false; g.add(peek); return g; },
  create: (part, ctx) => new Wardrobe(part, ctx) });

// ====================================================================================== Bell Pull (distraction)
class BellPull extends LMech {
  constructor(part, ctx) { super(part, ctx); this.dx = num(part, 'ringX', 0); this.dz = num(part, 'ringZ', 10); this.r = num(part, 'noise', 12); this.delay = num(part, 'delay', 0.6); this.channel = str(part, 'channel', ''); this.cd = 0; this.pend = -1; this.rope = this.object3D.getObjectByName('rope'); }
  pull() { if (this.cd > 0) return; this.cd = 3; this.pend = this.delay; this.sfx('ui', { pitch: 0.6 }); if (this.rope) this.rope.position.y = -0.4; setSig(this.ctx, this.channel, true); }
  onHit() { this.pull(); return true; }
  tick(dt, ctx) {
    useable(this, 'Pull the bell', () => this.pull(), 1.8); if (this.cd > 0) this.cd -= dt; if (this.rope) this.rope.position.y += (0 - this.rope.position.y) * Math.min(1, dt * 4);
    if (this.pend >= 0 && (this.pend -= dt) < 0) { const w = this.world(this.dx, 1.5, this.dz); try { ctx.stealth?.noise?.(w, this.r, { fromPlayer: false }); } catch (e) {} try { ctx.audio?.play?.('bell', { pos: w, pitch: 1.4 }); ctx.particles?.burst?.('ring', w, { size: 2, color: GL.gold }); } catch (e) {} setSig(ctx, this.channel, false); }
  }
}
const bellPull = M({ id: 'gloom_bell_pull', label: 'Servant Bell Pull', size: [0.6, 3, 0.4], tags: ['stealth', 'distraction', 'bell', 'noise', 'lure'],
  description: 'A tasselled bell pull. Pull it (Interact or hit) and, a moment later, a servant bell rings over at its Ring spot: every watcher within Noise (m) of THAT spot walks over to look. Lure guards away from the door you need',
  props: { ringX: N('Ring spot X (m)', 0, -40, 40, 0.5, 'Where the bell rings, from the pull (local)'), ringZ: N('Ring spot Z (m)', 10, -40, 40, 0.5), noise: N('Noise radius (m)', 12, 2, 40, 0.5), delay: N('Delay (s)', 0.6, 0, 5, 0.1), channel: CH('Channel (pulse)') },
  colliders: () => [box(0.5, 0.12, 0.3, [0, 2.85, 0])], editorGizmo: (part) => { const v = [new THREE.Vector3(0, 1.5, 0), new THREE.Vector3(num(part, 'ringX', 0), 1.5, num(part, 'ringZ', 10))]; return new THREE.Line(new THREE.BufferGeometry().setFromPoints(v), new THREE.LineBasicMaterial({ color: GL.gold, transparent: true, opacity: 0.8, depthTest: false })); },
  buildMesh: (part, kit) => { const F = gk(kit); const g = kit.group(); g.add(at(kit.box(0.5, 0.12, 0.3, F.m(GL.gold)), 0, 2.85)); const rope = named(kit.group(), 'rope'); rope.add(at(kit.box(0.12, 2.0, 0.06, F.m(GL.red)), 0, 0.85)); const tas = kit.cone(0.14, 0.4, F.m(GL.gold), 8); tas.rotation.x = Math.PI; tas.position.y = 0.85; rope.add(tas); g.add(rope); g.userData.refs = { rope }; return g; },
  create: (part, ctx) => new BellPull(part, ctx), accepts: ['activate'] });

// ====================================================================================== Rotating Bookcase
class Bookcase extends LMech {
  constructor(part, ctx) { super(part, ctx); this.spin = 0; this.from = this.yaw; this.busy = false; this.book = this.object3D.getObjectByName('book'); }
  pull() { if (this.busy) return; const p = getPlayer(this.ctx); const l = p ? this.playerLocal() : null; this.busy = true; this.spin = 0; this.from = this.yaw; this.carry = !!(l && Math.abs(l.x) < 1.3 && Math.abs(l.z) < 1.5 && l.y > -0.3 && l.y < 1); if (this.carry) { this.off = l.clone(); p.hold?.('gloom_bookcase', { hide: false }); } this.sfx('door', { pitch: 0.5 }); if (this.book) this.book.rotation.x = -0.5; }
  onRuleAction(v) { if (v === 'activate' || v === 'toggle') { this.pull(); return true; } return false; }
  tick(dt, ctx) {
    useable(this, 'Pull the odd book', () => this.pull(), 1.6);
    if (!this.busy) return; this.spin = Math.min(1, this.spin + dt / 1.2); const s = this.spin * this.spin * (3 - 2 * this.spin);
    this.yaw = this.from + Math.PI * s; this.ctx.world?._refreshOwner?.(this);
    const p = getPlayer(ctx); if (this.carry && p) { const c = Math.cos(this.yaw), sn = Math.sin(this.yaw); p.pos.set(this.pos.x + this.off.x * c + this.off.z * sn, this.pos.y + this.off.y + 0.02, this.pos.z - this.off.x * sn + this.off.z * c); p.vel?.set(0, 0, 0); p.yaw = this.yaw; }
    if (this.spin >= 1) { this.busy = false; if (this.carry && p) { p.release?.('gloom_bookcase'); } if (this.book) this.book.rotation.x = 0; this.sfx('kick', { pitch: 0.6 }); }
  }
}
const bookcase = M({ id: 'gloom_rotating_bookcase', label: 'Rotating Bookcase', size: [3, 3.2, 3], tags: ['secret', 'passage', 'bookcase', 'door', 'rotate', 'wall'],
  description: 'A secret revolving wall: a bookcase on a turntable that splits two rooms. Stand on the half-disc in front, press Interact (the odd book) and the whole wall spins round, carrying you into the room behind. Fit it into a gap in a wall',
  colliders: () => [box(3, 3.2, 0.4)],
  buildMesh: (part, kit) => { const F = gk(kit); const g = kit.group(); g.add(at(kit.cyl(1.5, 1.5, 0.06, F.m(GL.woodDark), 28), 0, -0.02)); for (const sz of [-1, 1]) { const side = kit.group(); side.position.z = sz * 0.1; side.rotation.y = sz < 0 ? Math.PI : 0; side.add(F.panel(3, 3.2, 0.2, GL.woodDark, 0.04));
      for (let r = 0; r < 4; r++) { side.add(at(kit.box(2.8, 0.06, 0.18, F.m(GL.wood)), 0, 0.3 + r * 0.75, 0.12)); for (let i = 0; i < 9; i++) { const c = [GL.red, GL.plum, GL.moss, GL.pumpkinDark, GL.bone][(i + r * 3) % 5]; const b = kit.box(0.22, 0.5 + ((i * 7 + r) % 3) * 0.06, 0.16, F.m(c)); b.position.set(-1.2 + i * 0.29, 0.36 + r * 0.75, 0.15); side.add(b); } } g.add(side); }
    const book = named(kit.box(0.24, 0.55, 0.18, emis(F, GL.gold, 0.4)), 'book'); book.position.set(0.9, 1.86, 0.3); g.add(book); return g; },
  create: (part, ctx) => new Bookcase(part, ctx), accepts: ['activate'] });

// ====================================================================================== Veil Rift (timed local Veil flip)
class VeilRift extends LMech {
  constructor(part, ctx) { super(part, ctx); this.r = num(part, 'radius', 8); this.dur = num(part, 'time', 6); this.left = 0; this.ring = this.object3D.getObjectByName('ring'); }
  tick(dt, ctx) {
    const l = this.playerLocal(); const inside = l && l.x * l.x + l.z * l.z < 1.2 && l.y > -0.5 && l.y < 2.5;
    if (inside && this.left <= 0) { this.left = this.dur; setVeil(ctx, true, this.pos, this.r); }
    if (this.left > 0) { this.left -= dt; if (this.left <= 0) setVeil(ctx, false, this.pos, this.r); }
    if (this.ring) { this.ring.rotation.y += dt * (this.left > 0 ? 3 : 0.8); this.ring.scale.setScalar(this.left > 0 ? 0.6 + 0.4 * (this.left / this.dur) : 1); }
  }
}
const veilRift = M({ id: 'gloom_veil_rift', label: 'Veil Rift', size: [2, 2.4, 2], tags: ['veil', 'rift', 'timer', 'portal', 'signature'],
  description: 'A tear in the night. Step into it and the Veil lifts within Radius (m) for Time (s), then snaps back: Veil-only bridges appear, Waking walls fade. Lets one course alternate between the two worlds',
  props: { radius: N('Radius (m)', 8, 2, 40, 0.5), time: N('Time (s)', 6, 1, 30, 0.5) },
  colliders: () => [sensorCyl(1, 2.4), cyl(1, 0.1)],
  buildMesh: (part, kit) => { const F = gk(kit); const g = kit.group(); const ring = named(kit.group(), 'ring'); ring.position.y = 1.2; const t = kit.torus(0.9, 0.08, emis(F, GL.slime, 1)); t.geometry.translate(0, -0.98, 0); ring.add(t); const t2 = kit.torus(0.6, 0.05, emis(F, GL.lilac, 1)); t2.geometry.translate(0, -0.65, 0); t2.rotation.x = Math.PI / 2; ring.add(t2); ring.userData.passable = 'veil energy'; g.add(ring);
    const core = kit.sphere(0.35, ghostMat(F, GL.slime, 0.4)); core.position.y = 0.85; core.castShadow = false; core.userData.passable = 'veil energy'; g.add(core); g.add(kit.cyl(0.9, 1.0, 0.1, F.m(GL.stone), 20)); return g; },
  create: (part, ctx) => new VeilRift(part, ctx) });

export const MANOR = [candleStand, moonWindow, darkFloor, houseClock, snuffDraft, stormWindow, hourglass, creakyFloor, wardrobe, bellPull, bookcase, veilRift];
export { LightSource, MoonWindow, DarkFloor, HouseClock };
