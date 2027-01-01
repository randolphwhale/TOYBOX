// W3-13 Gauntlet waves (W3-logic stream). Runtime for the 'wave_director' part (src/franchises/_base/logic.js).
// Wave spec: [{spawns:[{id, count=1}], delay=4 (intermission before this wave, s), label?, channel? (pulsed at wave start),
//              clearChannel? (pulsed when this wave is cleared), timeout? (s; leftovers poof and the run moves on)}]
// new WaveRun(ctx, host, opts) opts: {waves, tag (spawn point tag), radius (ring fallback), intros (boss reveal cutscenes),
//   waveChannel (pulsed each wave), clearChannel (ON when all cleared), reward ('heart'|'coin'|'none'), loop, timeout, name}
// run.start(); run.tick(dt) (idempotent per substep: a started run registers itself with ctx.registerSystem (phase 'pre') so it
//   ticks every substep at full rate even when its host part is far away / slowed; the host's own tick call is then a no-op;
//   dispose() unregisters); run.state 'idle'|'intermission'|'fight'|'done'; run.index (0-based), run.alive (array)
// Objectives: each cleared wave reports ctx.objectives.report('collect', {tag:'wave'}); full clear reports {tag:'gauntlet'}.
import { cutsceneUI } from '../ui/hud/cutscene.js';
import { bossIntro } from './director.js';
import { hereFor, textHere } from './pieceEra.js';

// Every mini-boss and boss def in the game (helpers such as volt_power_node / gulch_boiler_twin_b are left out).
export const MINI_BOSSES = ['enemy_golem', 'star_vanguard_walker', 'star_twin_tugs', 'realm_ser_cinder', 'tide_brine_bess', 'gulch_boiler_twins', 'gloom_headless_coachman', 'fern_stegoshield', 'volt_mecha_bouncer', 'champ_coach_klaxon'];
export const BOSSES = ['enemy_boss', 'star_admiral_quasar', 'realm_wyrm_emberjaw', 'tide_maelstrom_kraken', 'gulch_iron_baron', 'gloom_countess_vesper', 'fern_grumblejaw', 'volt_overlord_mainframe', 'champ_grand_champion'];
export function bossRushWaves() {
  const out = []; const n = Math.max(MINI_BOSSES.length, BOSSES.length);
  for (let i = 0; i < n; i++) {
    if (MINI_BOSSES[i]) out.push({ spawns: [{ id: MINI_BOSSES[i], count: 1 }], delay: i === 0 ? 3 : 5, timeout: 150 });
    if (BOSSES[i]) out.push({ spawns: [{ id: BOSSES[i], count: 1 }], delay: 6, timeout: 210 });
  }
  return out;
}
export const WAVE_PRESETS = {
  starter: () => [
    { spawns: [{ id: 'enemy_walker', count: 3 }], delay: 3 },
    { spawns: [{ id: 'enemy_walker', count: 3 }, { id: 'enemy_bouncer', count: 2 }], delay: 4 },
    { spawns: [{ id: 'enemy_walker', count: 4 }, { id: 'enemy_spiky', count: 2 }, { id: 'enemy_bouncer', count: 2 }], delay: 5 },
  ],
  arena: () => [
    { spawns: [{ id: 'enemy_walker', count: 4 }], delay: 3 },
    { spawns: [{ id: 'enemy_bouncer', count: 3 }, { id: 'enemy_shell', count: 2 }], delay: 4 },
    { spawns: [{ id: 'enemy_spiky', count: 3 }, { id: 'enemy_walker', count: 4 }], delay: 4 },
    { spawns: [{ id: 'enemy_golem', count: 1 }, { id: 'enemy_walker', count: 2 }], delay: 6 },
  ],
  boss_rush: bossRushWaves,
  minis: () => MINI_BOSSES.map((id, i) => ({ spawns: [{ id, count: 1 }], delay: i ? 5 : 3, timeout: 150 })),
  bosses: () => BOSSES.map((id, i) => ({ spawns: [{ id, count: 1 }], delay: i ? 6 : 3, timeout: 210 })),
};
export const WAVE_PRESET_NAMES = Object.keys(WAVE_PRESETS);

// text or array -> normalised waves (unknown ids dropped when a registry is given)
export function parseWaves(src, registry) {
  let arr = src;
  if (typeof src === 'string') { const s = src.trim(); if (!s) return []; try { arr = JSON.parse(s); } catch (e) { arr = parseShort(s); } }
  if (!Array.isArray(arr)) return [];
  const out = [];
  for (const w of arr) {
    if (!w) continue;
    const sp = (Array.isArray(w.spawns) ? w.spawns : Array.isArray(w) ? w : []).map((s) => (typeof s === 'string' ? { id: s, count: 1 } : s)).filter((s) => s && typeof s.id === 'string' && (!registry || registry.getDef?.(s.id))).map((s) => ({ id: s.id, count: Math.max(1, Math.min(30, Math.round(+s.count || 1))) }));
    if (!sp.length) continue;
    out.push({ spawns: sp, delay: Math.max(0, Number.isFinite(+w.delay) ? +w.delay : 4), label: typeof w.label === 'string' ? w.label : '', channel: typeof w.channel === 'string' ? w.channel : '', clearChannel: typeof w.clearChannel === 'string' ? w.clearChannel : '', timeout: Math.max(0, +w.timeout || 0) });
  }
  return out;
}
// the ready-made waves in a level made in the successor: with its own remade foes
export const wavesHere = (waves, level) => (typeof waves === 'string' ? textHere(waves, level) : waves.map((w) => (Array.isArray(w?.spawns) ? { ...w, spawns: w.spawns.map((s) => (typeof s === 'string' ? hereFor(s, level) : { ...s, id: hereFor(s.id, level) })) } : w)));
// shorthand: "enemy_walker*3, enemy_bouncer*2 | enemy_golem" (waves split by '|' or ';')
function parseShort(s) { return s.split(/[|;]/).map((w) => ({ spawns: w.split(',').map((x) => x.trim()).filter(Boolean).map((x) => { const [id, c] = x.split(/[*x]/).map((y) => y.trim()); return { id, count: +c || 1 }; }) })); }

const BOSS_SET = new Set([...MINI_BOSSES, ...BOSSES]);
export const isBossDef = (d) => !!d && (!!d.boss || BOSS_SET.has(d.id) || (d.tags || []).includes('boss') || (d.tags || []).includes('miniboss'));
const isAlive = (e) => e && e.alive !== false && !e.dead && !e.dying;
const prettyName = (d, id) => String(d?.label || id).replace(/\s*\((mini-?boss|boss)\)\s*/i, '');

export class WaveRun {
  constructor(ctx, host, opts = {}) {
    this.ctx = ctx; this.host = host; this.o = { radius: 10, intros: true, reward: 'heart', loop: false, timeout: 0, tag: '', ...opts };
    this.waves = Array.isArray(opts.waves) ? opts.waves : [];
    this.state = 'idle'; this.index = -1; this.timer = 0; this.alive = []; this.total = 0; this.fightT = 0; this._cd = null; this.cleared = 0; this._spawnI = 0;
    this._lastT = -1; this._unreg = null;
  }
  // World system hook (registered on start)
  update(dt) { this.tick(dt); }
  get ui() { return cutsceneUI(); }
  // W7: a gauntlet (Boss Rush especially) fires boss taunts, phase lines, rewards and milestones at once; the HUD stacked
  // up to four toasts. While a run is active: repeats within 5 s are dropped, toasts wait until a boss-intro cutscene
  // ends, and they are spaced >= 1.2 s apart (only the newest 2 waiting ones are kept). Restored on dispose.
  _throttleToasts() {
    const g = this.ctx.game; if (!g || typeof g.toast !== 'function' || this._toastOrig) return;
    const orig = g.toast, run = this, recent = new Map(), q = [];
    let lastT = -9;
    const now = () => (Number.isFinite(run.ctx.time) ? run.ctx.time : performance.now() / 1000);
    const send = (t) => { lastT = now(); recent.set(t, lastT); try { orig.call(g, t); } catch (e) {} };
    this._toastOrig = orig;
    this._toastFlush = () => { if (q.length && now() - lastT >= 1.2 && !run.ctx.cutscene) send(q.shift()); };
    g.toast = function (text) {
      const t = String(text ?? ''); const n = now();
      if (run.state === 'idle' || run.state === 'done') return orig.call(g, text);
      if (n - (recent.get(t) ?? -99) < 5 || q.includes(t)) return;
      if (n - lastT >= 1.2 && !q.length && !run.ctx.cutscene) send(t); else { q.push(t); if (q.length > 2) q.shift(); }
    };
  }
  start() {
    if (this.state !== 'idle' || !this.waves.length) return false;
    this._throttleToasts();
    this.ui.banner(this.o.name || 'Gauntlet!', `${this.waves.length} wave${this.waves.length === 1 ? '' : 's'}`, 0xff9a2e, 2.2);
    this._sfx('whistle'); this._next();
    if (!this._unreg && typeof this.ctx.registerSystem === 'function') { try { this._unreg = this.ctx.registerSystem(this, { phase: 'pre', name: 'waves', pausable: true }); } catch (e) { this._unreg = null; } }
    return true;
  }
  _sfx(n, o) { try { this.ctx.audio?.play?.(n, { pos: this.host.pos?.clone?.(), ...(o || {}) }); } catch (e) {} }
  _pulse(ch) { if (!ch) return; const S = this.ctx.signals; try { S?.pulse ? S.pulse(ch) : S?.set?.(ch, true); } catch (e) { console.error(e); } }
  _next() {
    this.index++;
    if (this.index >= this.waves.length) {
      if (this.o.loop) { this.index = 0; } else return this._finish();
    }
    this.state = 'intermission'; this.timer = this.waves[this.index].delay; this._cd = null;
  }
  _points() {
    const tag = this.o.tag || '';
    const pts = this.ctx.entities.filter((e) => e.part?.type === 'wave_spawn_point' && e.alive !== false && String(e.part?.props?.tag ?? '') === tag);
    return pts;
  }
  _spawnWave() {
    const w = this.waves[this.index], reg = this.ctx.registry; const pts = this._points(); const hp = this.host.pos;
    this.alive = []; this.state = 'fight'; this.fightT = 0;
    let k = 0, bossE = null;
    for (const s of w.spawns) {
      const def = reg?.getDef?.(s.id); if (!def) continue; const boss = isBossDef(def);
      for (let i = 0; i < s.count; i++, k++) {
        let x, y, z;
        const bp = boss ? pts.filter((p) => p.part?.props?.boss) : [];
        let src = bp.length ? bp : pts;
        // W7: sea creatures (Kraken...) prefer spawn points standing in water; everyone else avoids them when they can
        if (src.length > 1) {
          const sea = (def.tags || []).some((t) => t === 'sea' || t === 'water' || t === 'aquatic' || t === 'swim');
          const wet = src.filter((p) => { try { return !!this.ctx.world?.waterAt?.(p.pos); } catch (e) { return false; } });
          const dry = src.filter((p) => !wet.includes(p));
          if (sea && wet.length) src = wet; else if (!sea && dry.length && wet.length) src = dry;
        }
        if (src.length) { const p = src[(this._spawnI++) % src.length]; const j = s.count > 1 || src.length < 2 ? 1.2 : 0; x = p.pos.x + (Math.random() - 0.5) * j * 2; y = p.pos.y + 0.1; z = p.pos.z + (Math.random() - 0.5) * j * 2; }
        else { const a = (k / Math.max(1, w.spawns.reduce((n, q) => n + q.count, 0))) * Math.PI * 2 + this.index; const r = boss ? this.o.radius * 0.6 : this.o.radius; x = hp.x + Math.sin(a) * r; y = hp.y + 0.2; z = hp.z + Math.cos(a) * r; }
        const yaw = (Math.atan2(hp.x - x, hp.z - z) * 180) / Math.PI;
        let e = null; try { e = this.ctx.spawn(s.id, { pos: [x, y, z], yaw }); } catch (err) { console.error('[waves] spawn', s.id, err); }
        if (!e) continue;
        e.alwaysActive = true; e._waveRun = this; this.alive.push(e);
        try { this.ctx.particles?.burst?.('poof', [x, y + 0.8, z], { count: 18 }); this.ctx.particles?.burst?.('ring', [x, y + 0.1, z], { count: 1 }); } catch (err) {}
        if (boss && !bossE) bossE = e;
      }
    }
    this.total = this.alive.length;
    this._pulse(this.o.waveChannel); this._pulse(w.channel);
    const label = w.label || (bossE ? prettyName(bossE.def, bossE.part?.type) : `Wave ${this.index + 1}`);
    this._label = label; this._sfx(bossE ? 'roar' : 'whistle');
    if (bossE && this.o.intros) bossIntro(this.ctx, bossE, { subtitle: `Wave ${this.index + 1} of ${this.waves.length}` });
    else this.ui.banner(`Wave ${this.index + 1}`, label !== `Wave ${this.index + 1}` ? label : `${this.total} foe${this.total === 1 ? '' : 's'}`, 0xff4d4d, 1.6);
    if (!this.total) this._clearWave();
  }
  _clearWave() {
    const w = this.waves[this.index]; this.cleared++;
    this._pulse(w?.clearChannel);
    try { this.ctx.objectives?.report?.('collect', { tag: 'wave' }); } catch (e) {}
    const last = this.index >= this.waves.length - 1 && !this.o.loop;
    if (!last) {
      this.ui.banner('Wave cleared!', `${this.waves.length - this.index - 1} to go`, 0x52d06a, 1.6); this._sfx('checkpoint');
      const r = this.o.reward, hp = this.host.pos;
      if (r === 'heart' || r === 'coin') { try { const e = this.ctx.spawn(r === 'heart' ? 'heart' : 'big_coin', { pos: [hp.x, hp.y + 0.6, hp.z] }); if (e) this.ctx.particles?.burst?.('sparkle', [hp.x, hp.y + 1, hp.z], { count: 20 }); } catch (e) {} }
    }
    this._next();
  }
  _finish() {
    this.state = 'done'; this.ui.wave(null);
    this.ui.banner('Gauntlet cleared!', this.o.name || 'Every wave beaten', 0xffd23f, 3); this._sfx('cheer');
    try { const p = this.ctx.player?.pos; if (p) this.ctx.particles?.burst?.('confetti', p.clone().setY(p.y + 2), { count: 60 }); } catch (e) {}
    if (this.o.clearChannel) { try { this.ctx.signals?.set?.(this.o.clearChannel, true); } catch (e) {} }
    try { this.ctx.objectives?.report?.('collect', { tag: 'gauntlet' }); } catch (e) {}
  }
  tick(dt) {
    const now = this.ctx.time;
    if (Number.isFinite(now)) { if (now === this._lastT) return; this._lastT = now; }
    if (this.ctx.paused) return; // dialogue / shop open: the gauntlet holds
    if (this._toastFlush) this._toastFlush();
    const ui = this.ui;
    if (this.state === 'intermission') {
      if (this.ctx.cutscene) return;
      this.timer -= dt; const n = Math.ceil(this.timer);
      if (n <= 3 && n >= 1 && n !== this._cd) { this._cd = n; ui.countdown(n); this._sfx('ui', { pitch: 1 + (3 - n) * 0.15 }); }
      ui.wave({ badge: 'NEXT', label: `Wave ${this.index + 1} / ${this.waves.length}`, sub: `in ${Math.max(0, n)}s`, frac: null });
      if (this.timer <= 0) { ui.countdown('GO!'); this._spawnWave(); }
    } else if (this.state === 'fight') {
      if (!this.ctx.cutscene) this.fightT += dt;
      let n = 0; for (const e of this.alive) if (isAlive(e)) n++;
      ui.wave({ badge: `WAVE ${this.index + 1}/${this.waves.length}`, label: this._label || '', sub: `${n} left`, frac: this.total ? n / this.total : 0 });
      const to = this.waves[this.index]?.timeout || this.o.timeout;
      if (n > 0 && to > 0 && this.fightT > to) {
        for (const e of this.alive) if (isAlive(e)) { try { this.ctx.particles?.burst?.('poof', e.pos.clone().setY(e.pos.y + 1), { count: 20 }); this.ctx.despawn(e); } catch (err) {} }
        try { this.ctx.game?.toast?.("Time's up! On to the next wave"); } catch (e) {}
        n = 0;
      }
      if (n === 0) this._clearWave();
    }
  }
  dispose() { if (this._toastOrig && this.ctx.game) { try { this.ctx.game.toast = this._toastOrig; } catch (e) {} } this._toastOrig = null; this._toastFlush = null; try { this._unreg?.(); } catch (e) {} this._unreg = null; try { this.ui.wave(null); } catch (e) {} for (const e of this.alive) if (e) e._waveRun = null; this.alive = []; }
}
