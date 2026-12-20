import { movementGuide } from './hud/movementGuide.js';
import { playtestStrip } from './hud/playtest.js';
import * as THREE from 'three';
import { icon } from '../editor/icons.js';
import { h, esc } from '../editor/dom.js';
import { glyphHTML, glyphInfo, glyphText, onGlyphChange, ensureGlyphStyles } from '../input/glyphs.js';
import { getBindings } from '../input/Bindings.js';
import { createKeyState, createMenuNav } from '../input/MenuNav.js';
import { openModal } from '../input/uiStack.js';
import * as PU from '../play/powerups.js';
import { sfx } from '../audio/Sfx.js';
import { getCostume } from '../systems/api.js';
import './hud/hud2.css';
import { SpellBar } from './hud/spellbar.js';
import { HostCard } from './hud/host.js';
import { WeaponWidget } from './hud/weapon.js';
import { RulesHud } from './hud/rules.js';
import { Meters, Hints, Unlocks } from './hud/extras.js';
import { DialogueHud } from './hud/dialogue.js';
import { ShopHud, SPARK_SVG } from './hud/shop.js';
import { QuestLog } from './hud/questlog.js';
import { HudLayout } from './hud/layout.js';
import { FieldGuideScan } from './hud/fieldscan.js';
import { BossBarHud } from './hud/bossbar.js';
import { closeStickerBook } from './hud/stickers.js';
import { closeArcade } from './arcade/overlay.js';

// Level settings the editor exposes that the play loop does not read itself: starting powerup and music.
// Called by Hud.attach (and on every respawn); safe to call again from App/World (idempotent per player life).
export function applyLevelStart(ctx, { music = true } = {}) {
  const st = ctx?.level?.settings || {}; const pl = ctx?.player;
  const pu = st.startPowerup;
  if (pu && pl && PU.POWERUPS?.[pu] && typeof pl.givePowerup === 'function') { try { if (!pl.hasPowerup?.(pu)) pl.givePowerup(pu); } catch (e) {} }
  // The world already supplied its gear before the hero kit and travel.
  // Keep a fallback for older equipment adapters attached without a World.
  const eq = ctx?.equipment;
  if (eq && Array.isArray(st.startGear) && st.startGear.length && !eq._startGiven && typeof eq.give === 'function') {
    eq._startGiven = true;
    for (const id of st.startGear) if (typeof id === 'string') { try { eq.give(id.replace(/^gear_/, '')); } catch (e) { console.error(e); } }
    try { if (eq.list?.length && typeof eq.select === 'function') eq.select(0); } catch (e) {}
  }
  // starting spells (createSpells also reads settings.startSpells; this covers a deck built before settings were known)
  const S = ctx?.spells;
  if (S && Array.isArray(st.startSpells) && st.startSpells.length && !S._startGiven && typeof S.add === 'function') {
    S._startGiven = true;
    if (!S.deck?.length) { for (const id of st.startSpells) if (typeof id === 'string') { try { S.add(id.replace(/^spell_/, '')); } catch (e) {} } S.selected = 0; }
  }
  // costume (idempotent; re-applied on respawn in case the model was rebuilt)
  const cos = st.costume ? getCostume(st.costume) : null;
  const model = pl?.model;
  if (model && typeof model.setCostume === 'function' && model._costumeId !== (cos?.id || null)) { try { model.setCostume(cos); model._costumeId = cos?.id || null; } catch (e) { console.error(e); } }
  if (music) { try { sfx.music?.(st.music !== false); } catch (e) {} }
}

// ---------------------------------------------------------------------------------------------------------------------
// PLAY HUD (V2-10 HUD shell). new Hud(uiRoot); attach(ctx, {onRestart, onExit, noWinCard}); update(dt); detach().
// Every widget belongs to one screen region of hud/layout.js (tl, tc, tr, bc, bl, br + centre); HudLayout stacks the visible
// members of each region and publishes --hz-<slot> offsets that hud2.css uses. New widgets pick a region and register a slot
// (HudLayout.register) instead of a hard-coded px offset. The region map:
//   TL  hearts, counters (coins, sparks, keys, stars, lives in a game with tries, rule counters "Show on HUD"), token / mount cards
//   TC  level timer (settings.timeLimit countdown | settings.timer 'up' | race / survive goals), rule countdowns (timerShow), mode
//       scoreboards, boss bar, knack badge ("New move"), then toasts
//   TR  powerups, objective tracker (compacts to the current goal when nothing changes), style meter, quest log, sticker toasts
//   C   reticle, callouts ("Time's up!", "Out of tries!"), unlock card, air meter (floats beside the hero's head)
//   BC  spell bar, meters, prompts, dialogue      BL  controls card (first visit), context strip      BR  editor hint, weapon
// Z-order (inside #ui, z 10): HUD 0 < system widgets 30-38 < cutscene 40 < modal panels 60-80 < win / lose card 85 < pause 90
// < mouse panels 95. While the pause card or a result card is up the HUD dims behind it. Every key name on screen comes from
// input/glyphs.js (re-rendered on rebinding / scheme change); toasts expand `{action}`-style tokens too.
// Public: toast(text, ms?, kind?), toasts.show(text, kind, ms), setMeter(id, spec), callout(text, {kind, ms}), showWin(p), hideWin(),
// showLose({title, sub}), hideLose(), setExitLabel(label), ownsRuleWidgets / ownsAir (true: rule countdowns +
// counters and the air meter are drawn here).
// ---------------------------------------------------------------------------------------------------------------------
const PU_STYLE = { wings: ['wings', '#7fc8ff'], boots: ['boots', '#ff9a2e'], grow: ['grow', '#ff5a5a'], blaster: ['blaster', '#ff6a2e'], starshine: ['starshine', '#ffc61a'], cape: ['cape', '#9b6bff'] };
export const fmtTime = (t) => { t = Math.max(0, t || 0); const m = Math.floor(t / 60), s = Math.floor(t % 60), c = Math.floor((t % 1) * 10); return `${m}:${String(s).padStart(2, '0')}.${c}`; };
const fmtClock = (t) => { t = Math.max(0, Math.ceil(t || 0)); const m = Math.floor(t / 60), s = t % 60; return `${m}:${String(s).padStart(2, '0')}`; };
const wall = () => (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;
const timedGoals = (obs) => Array.isArray(obs) && obs.some((o) => o && (o.type === 'race' || o.type === 'survive'));
const titleCase = (s) => String(s || '').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
// Knack badge: how to do each move (feel.md 7), glyph tokens expanded for the live bindings
export const MOVE_HOWTO = {
  jump: '{jump} on the ground. Hold to go higher',
  doubleJump: 'Keep running and use {jump} as you land',
  airJump: 'With an extra jump equipped, use {jump} in mid-air',
  rollJump: '{jump} while rolling', climbLeap: '{climb:jump} while climbing',
  waterJump: '{swim:jump} at the surface or near a water bubble’s edge',
  poundJump: '{jump} as your ground pound lands',
  airSpin: '{attack} in the air with empty hands, once per jump',
  tripleJump: 'Run and {jump} again right as you land, three times', longJump: 'Run, hold {crouch}, then {jump}', flips: 'Hold {crouch} and {jump} to backflip',
  spin: '{attack} to spin', roll: 'Hold {crouch} and press {action} to roll', dive: '{action} in the air to dive', groundPound: '{crouch} in the air to pound',
  wallKick: '{jump} off a wall in mid-air', ledgeGrab: 'Jump at a ledge to grab it', climb: 'Walk into a ladder, net or vine', swimDash: '{swim:attack} underwater to dash',
  twirl: '{jump} during a ground spin, then hold {jump} to float',
};
const BUBBLE = '<svg viewBox="0 0 24 24" width="18" height="18"><circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="2.4"/><circle cx="9" cy="9" r="2.2" fill="currentColor" opacity=".75"/></svg>';
const LIFE = '<svg viewBox="0 0 24 24" width="18" height="18"><circle cx="12" cy="9" r="5.2" fill="currentColor"/><path d="M3.5 21c.8-4.4 4.2-7 8.5-7s7.7 2.6 8.5 7z" fill="currentColor"/></svg>';
const seenControls = new Set(); // the controls card shows on the first visit of a level per session (it lives in the pause card too)

export class Hud {
  constructor(root) {
    this.root = root || document.body;
    ensureGlyphStyles();
    this.el = h('div', { class: 'hud tb-hidden' }); this.root.append(this.el);
    this.scopeLens=h('div',{style:{position:'absolute',inset:'0',pointerEvents:'none',display:'none',background:'radial-gradient(circle closest-side, transparent 0 80%, #19454b35 84%, #18263dcc 84.5% 86%, #93efdd 86.4%, #10182ed4 87%)'}});
    this.el.prepend(this.scopeLens);
    this.reloadText=h('b');
    this.reloadKey=h('span');
    this.reloadGoal=h('i');
    this.reloadTick=h('b');
    this.reloadLine=h('div',{class:'hx-reload-line'},this.reloadGoal,this.reloadTick);
    this.reloadCue=h('div',{class:'hx-reload-cue',style:{display:'none'}},this.reloadText,this.reloadKey,this.reloadLine);
    this.el.append(this.reloadCue);
    this.hostCard=new HostCard(this.el);
    this.formCard=this.hostCard.el;
    this.injury=h('div',{style:{position:'absolute',inset:'0',pointerEvents:'none',display:'none',boxShadow:'inset 0 0 12vh 2vh #f92239c9'}});
    this.warning=h('b',{class:'hb-warning',style:{position:'absolute',bottom:'18%',left:'50%',transform:'translateX(-50%)',borderRadius:'20px',padding:'6px 14px',background:'#8b1834',color:'white'}});
    this.injury.append(this.warning);this.el.append(this.injury);
    this.hearts = h('div', { class: 'hud-hearts' });
    const counter = (cls, ic, tip) => { const v = h('b', { class: 'hx-num' }, '0'); const el = h('div', { class: 'hud-count ' + cls, 'data-tip': tip || null }, h('span', { class: 'hud-ci', html: ic }), v); return { el, v, shown: 0, target: 0, gain: 0, gainT: 0, chip: null }; };
    this.cCoin = counter('coin', icon('coin', 18)); this.cKey = counter('key tb-hidden', icon('key', 18)); this.cStar = counter('star tb-hidden', icon('star', 18));
    this.cSpark = counter('spark tb-hidden', SPARK_SVG, 'Sparks: spend them at vendor stalls');
    this.cLives = counter('lives tb-hidden', LIFE);
    this.rcount = h('div', { class: 'hz-rcounters' }); // rule vars marked "Show on HUD"
    this.counters = h('div', { class: 'hud-counters' }, this.cCoin.el, this.cSpark.el, this.cKey.el, this.cStar.el, this.cLives.el, this.rcount);
    this.el.append(h('div', { class: 'hud-top' }, this.hearts, this.counters));
    this.timer = h('div', { class: 'hud-timer tb-hidden' }, h('span', { class: 'ic', html: icon('clock', 20) }), this.timerV = h('b', { class: 'hx-num' }), this.timerBar = h('i', { class: 'tbar' }));
    this.rtimers = h('div', { class: 'hz-rtimers' });
    this.knack = h('div', { class: 'hz-knack' });
    this.el.append(this.timer, this.rtimers, this.knack);
    this.pu = h('div', { class: 'hud-pu' }); this.el.append(this.pu);
    this.hurt = h('div', { class: 'hud-hurt' }); this.el.append(this.hurt);
    this.oops = h('div', { class: 'hud-oops' }, h('b', {}, 'Oops!')); this.el.append(this.oops);
    this.calloutEl = h('div', { class: 'hz-callout' }); this.el.append(this.calloutEl);
    this.air = h('div', { class: 'hz-air', html: '<svg class="ring" viewBox="0 0 44 44" width="44" height="44"><circle cx="22" cy="22" r="18" fill="rgba(20,40,70,.6)" stroke="rgba(255,255,255,.28)" stroke-width="5"/><circle class="arc" cx="22" cy="22" r="18" fill="none" stroke="#5fd0ff" stroke-width="5" stroke-linecap="round" transform="rotate(-90 22 22)" stroke-dasharray="113.1" stroke-dashoffset="0"/></svg>' + `<span class="ic">${BUBBLE}</span><b class="n hx-num"></b>` });
    this.airArc = this.air.querySelector('.arc'); this.airN = this.air.querySelector('.n');
    this.el.append(this.air);
    this.toastBox = h('div', { class: 'hud-toasts' }); this.el.append(this.toastBox);
    const self = this;
    this.toasts = { el: this.toastBox, show(text, kind = '', ms = 2200) { self.toast(text, ms, kind); } }; // Toasts-compatible (fieldscan)
    this.controls = h('div', { class: 'hud-controls fade' });
    this.el.append(this.controls);
    this.tabhint = h('div', { class: 'hud-tabhint' }, h('span', { class: 'g' }), h('span', { class: 'lb' }, 'back to editor · F8 Move Lab'));
    this.el.append(this.tabhint);
    this.renderControls();
    try { this._offGlyph = onGlyphChange(() => { this.renderControls(); this._glyphDirty = true; }); } catch (e) {} // scheme change / rebinding
    this.winEl = null; this.loseEl = null; this.ctx = null; this.offs = []; this.puState = new Map(); this.last = {};
    this.ownsRuleWidgets = true; this.ownsAir = true; // logic/overlay.js and systems/tide.js step aside (HOOKS3 V2-10)
    this.widgets = [];
    const mk = (C) => { try { this.widgets.push(new C(this.el)); } catch (e) { console.error('[hud widget]', e); } };
    mk(Unlocks); mk(RulesHud); mk(Meters); mk(SpellBar); mk(WeaponWidget); mk(Hints);
    mk(QuestLog); mk(DialogueHud); mk(ShopHud); // W3 townsfolk, quests, vendors
    mk(FieldGuideScan); // W4 Field Guide: marks parts seen during play
    mk(BossBarHud); // W5 boss HP bar (ctx.events 'bossbar' from play/bossBar.js)
    this.hints = this.widgets.find((w) => w instanceof Hints);
    this.meters = this.widgets.find((w) => w instanceof Meters);
    this.layout = new HudLayout(this.el);
  }
  // bottom-left cheat sheet: key glyphs come from the live bindings (input/glyphs.js), never hard-coded key names
  renderControls(guide = movementGuide(this.ctx?.player)) {
    const G = (a, context = guide?.context) => { try { return glyphHTML(a, { size:'inline', noUnboundNote:true, context }); } catch (e) { return ''; } };
    const row = (html, label) => [h('span', { class:'k', html }), h('span', {}, label)];
    const actions = guide?.rows || [
      ['Run',['up','left','down','right']], ['Jump',['jump']], ['Crouch',['crouch']],
      ['Interact',['action']], ['Attack',['attack']]
    ];
    this._controlTitle = guide?.title;
    this._controlLabels = guide?.rows.map(r=>r[0]).join('|');
    const look = getBindings().mouseLook ? ['lookLeft'] : ['lookLeft','lookRight','lookUp','lookDown'];
    const grid = actions.map(([label,keys])=>row(keys.map(a=>G(a)).join(''),label));
    if (!guide && this.ctx?.borrow) grid.push(row(G('crouch')+' + '+G('action'),'Borrow foe'));
    grid.push(row(look.map(a=>G(a)).join(''),'Look'),row(G('recentre'),'Face forward'),row(G('respawn','global'),'Retry (hold)'));
    this.controls.replaceChildren(h('div',{class:'hd'},guide?.title || 'Controls'),h('div',{class:'grid'},...grid.flat()),
      h('div',{class:'ft',html:glyphText('{global:pause} Pause and all keys')}));
    // App relabels the hint by rewriting its innerHTML (Attic trip), so look the glyph slot up each time
    const tg = this.tabhint?.querySelector('.g'); if (tg) { try { tg.innerHTML = glyphHTML('backToEditor', { context: 'global', size: 'inline', noUnboundNote: true }); } catch (e) {} }
  }
  attach(ctx, handlers = {}) {
    this.detach();
    this.ctx = ctx || {}; this.handlers = handlers; this.el.classList.remove('tb-hidden');
    this.t = 0; this.puState.clear(); this.pu.replaceChildren(); this.last = {}; this.hideWin(); this.hideLose();
    for (const c of [this.cCoin, this.cKey, this.cStar, this.cSpark, this.cLives]) { c.shown = c.target = 0; c.gain = 0; c.gainT = 0; c.v.textContent = '0'; c.chip?.remove(); c.chip = null; c.bumpAt = 0; }
    this.rcount.replaceChildren(); this.rtimers.replaceChildren(); this.rc = new Map(); this.rt = new Map();
    this.knackQ = []; this.knackT = 0; this.knack.classList.remove('on'); this.knackSeen = new Set(); this.learned = new Set();
    this.calloutEl.className = 'hz-callout'; this.airShown = false; this.air.classList.remove('on', 'dock', 'low');
    this._tickSec = -1; this.clearToasts();
    // controls card: first visit of this level in the session, 6.5 s of real time
    const key = String(this.ctx.level?.name || '') + '|' + (this.ctx.gameInfo?.levelId || '');
    const fresh = !seenControls.has(key); seenControls.add(key);
    this.controlsFresh = fresh; this.renderControls(); this.controls.classList.toggle('fade', !fresh); this.controlsUntil = fresh ? wall() + 6.5 : 0;
    // editor hint: only while test-playing from the editor or on an Attic trip (a shipped game says it in its pause card)
    this.tabhint.classList.toggle('tb-hidden', !!this.ctx.gameInfo); this.tabhint.classList.remove('dim'); this.tabUntil = wall() + 8;
    const ev = this.ctx.events;
    const on = (name, fn) => { if (!ev?.on) return; try { const off = ev.on(name, fn); this.offs.push(typeof off === 'function' ? off : () => ev.off?.(name, fn)); } catch (e) {} };
    if (!this.ctx.gameInfo && typeof window !== 'undefined') {
      const toggle=e=>{
        if(e.code!=='F8'||e.repeat||e.target?.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName))return;
        e.preventDefault();
        if(this.lab){this.lab.dispose();this.lab=null;}else this.lab=playtestStrip(this.ctx,this.el);
      };
      window.addEventListener('keydown',toggle);
      this.offs.push(()=>{window.removeEventListener('keydown',toggle);this.lab?.dispose();this.lab=null;});
    }
    on('toast', (p) => this.toast(typeof p === 'string' ? p : p?.text ?? '', p?.ms || 2400, p?.kind));
    this.showSparks = (this.ctx.level?.parts || []).some((p) => p && (p.type === 'vendor_stall' || /^shop_/.test(p.type || '')));
    on('sparks', (p) => { if (p?.why && p.why !== 'coin') this.showSparks = true; });
    on('star', () => this.burst(this.cStar.el));
    on('playerHurt', () => this.flashHurt());
    on('playerDied', () => {
      this.showOops(); clearTimeout(this._checkT);
      this._checkT = setTimeout(() => this._checkOut(), 0);
    });
    // Knack badge (feel.md 7): a move unlocked by a rule / pickup; the first use of a freshly learned move gets a small cheer
    on('playerKnack', (p) => { if (p?.on && p.name && !this.knackSeen.has(p.name)) { this.knackSeen.add(p.name); this.learned.add(p.name); if (this._coachOk(p.name)) this.knackQ.push(p.name); } });
    on('playerMove', (p) => {
      // An air spin is also a spin. Celebrate one use, even if both
      // abilities were just learned, and prefer the specific name.
      const label = this.learned.has(p?.ability) ? p.ability : p?.name;
      if (label && this.learned.has(label)) {
        this.learned.delete(p.name);
        this.learned.delete(p.ability);
        this.toast(titleCase(label) + '!', 1400, 'good');
      }
    });
    on('playerAir', () => { this._airPing = wall(); });
    on('powerup', (p) => this.addPowerup(typeof p === 'string' ? p : p?.id ?? p?.powerup, p?.duration));
    on('win', (p) => { if (this.handlers?.noWinCard || this.ctx.gameInfo) return; this.showWin(p); }); // a GameRunner shows its own level-clear card
    on('respawn', () => {
      this.oops.classList.remove('show'); clearTimeout(this._startT);
      this._startT = setTimeout(() => applyLevelStart(this.ctx, { music: false }), 0);
    });
    // A kit or the move lab can restart directly, without pressing the card's
    // button. Drop its input modal along with the old attempt's result.
    on('worldRestart', () => {
      clearTimeout(this._checkT); clearTimeout(this.oopsT);
      this.oops.classList.remove('show'); this.hideWin(); this.hideLose();
    });
    for (const w of this.widgets) { try { w.attach(this.ctx, on); } catch (e) { console.error('[hud widget attach]', e); } }
    if (!this.ctx.hud) { try { this.ctx.hud = this; } catch (e) {} } // systems call ctx.hud?.setMeter (volt flow)
    applyLevelStart(this.ctx);
    this.layout.start();
  }
  // ------------------------------------------------------------------ toasts
  // Toasts never spam: the same text while it is still up just refreshes it (and bumps), at most 3 stay on screen. `{action}`
  // style tokens become key glyphs; kind 'good' | 'bad' | 'info' (or inferred) picks the accent.
  toast(text, ms = 2400, kind) {
    text = String(text ?? '').trim(); if (!text) return;
    if (/^time'?s up!?$/i.test(text)) { this.callout("Time's up!", { kind: 'bad', ms: 1500 }); return; } // World's time-limit toast -> callout
    if (/^out of tries/i.test(text)) return; // the lose card says it
    const box = this.toastBox;
    this._tm ??= new Map();
    const cur = this._tm.get(text);
    if (cur && cur.el.isConnected && !cur.el.classList.contains('out')) {
      clearTimeout(cur.t); cur.el.classList.remove('bump'); void cur.el.offsetWidth; cur.el.classList.add('bump');
      cur.t = setTimeout(() => this._toastOut(text, cur), ms); return;
    }
    kind = String(kind || '').split(' ').find((k) => ['good', 'bad', 'info'].includes(k)) || (/^(new |got |found |nice|great|unlocked|\+)/i.test(text) ? 'good' : /(locked|need|can't|cannot|no |not enough|too )/i.test(text) ? 'bad' : '');
    const ic = kind === 'good' ? icon('sparkle', 16) : kind === 'bad' ? icon('lock', 16) : kind === 'info' ? icon('info', 16) : '';
    let body; try { body = glyphText(esc(text)); } catch (e) { body = esc(text); }
    const el = h('div', { class: 'hud-toast ' + kind, html: (ic ? `<i>${ic}</i>` : '') + `<span>${body}</span>` });
    box.append(el);
    while (box.children.length > 3) { const f = box.firstChild; f.remove(); for (const [k, v] of this._tm) if (v.el === f) { clearTimeout(v.t); this._tm.delete(k); } }
    const rec = { el, t: 0 }; this._tm.set(text, rec);
    rec.t = setTimeout(() => this._toastOut(text, rec), ms);
  }
  _toastOut(text, rec) { rec.el.classList.add('out'); setTimeout(() => rec.el.remove(), 300); if (this._tm?.get(text) === rec) this._tm.delete(text); }
  clearToasts() { for (const v of this._tm?.values() || []) clearTimeout(v.t); this._tm?.clear(); this.toastBox.replaceChildren(); }
  // editor hint label ('back to the Attic', a game's exit label); null = 'back to editor · F8 Move Lab'
  setExitLabel(label) { const lb = this.tabhint.querySelector('.lb'); if (lb) lb.textContent = label || 'back to editor · F8 Move Lab'; this.renderControls(); }
  // big centre callout ("Time's up!", "Out of tries!"): one at a time, newest wins
  callout(text, { kind = '', ms = 1400 } = {}) {
    const c = this.calloutEl; clearTimeout(this._callT);
    c.className = 'hz-callout'; c.replaceChildren(h('b', {}, String(text))); void c.offsetWidth; c.className = 'hz-callout on ' + kind;
    this._callT = setTimeout(() => c.classList.remove('on'), ms);
  }
  // Generic meter for systems: setMeter(id, {label, value 0..1, pips?, color}) shows a bar in the bottom-centre meter stack
  // while it keeps being updated (hidden 0.6 s after the last call, or when value <= 0).
  setMeter(id, spec) { try { this.meters?.ext?.(id, spec); } catch (e) {} }
  detach() {
    this.hostCard.detach();
    try { closeStickerBook(); } catch (e) {} try { closeArcade(); } catch (e) {} // DOM overlays that are not owned by a system
    this.clearToasts?.(); clearTimeout(this._callT); clearTimeout(this.oopsT);
    clearTimeout(this._checkT); clearTimeout(this._startT);
    this.layout?.stop(); for (const w of this.widgets || []) { try { w.detach(); } catch (e) {} }
    if (this.ctx) { try { sfx.music?.(false); } catch (e) {} }
    for (const off of this.offs) { try { off(); } catch (e) {} } this.offs = [];
    this.ctx = null; this.el.classList.add('tb-hidden'); this.hideWin(); this.hideLose(); this.oops.classList.remove('show');
    this.airShown = false; this.air.classList.remove('on'); document.documentElement.classList.remove('hz-airon', 'hz-nohearts', 'hz-nocounters', 'hz-nogoals'); this.last.hudSig = ''; this.knack.classList.remove('on');
  }
  bump(el) { el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }
  burst(el) { el.classList.remove('burst'); void el.offsetWidth; el.classList.add('burst'); }
  flashHurt() { this.hurt.classList.add('show'); requestAnimationFrame(() => requestAnimationFrame(() => this.hurt.classList.remove('show'))); }
  showOops() { this.oops.classList.remove('show'); void this.oops.offsetWidth; this.oops.classList.add('show'); clearTimeout(this.oopsT); this.oopsT = setTimeout(() => this.oops.classList.remove('show'), 1300); }
  addPowerup(id, duration) {
    if (!id) return;
    const def = PU.POWERUPS?.[id] || {};
    const dur = duration ?? def.duration ?? 0;
    const [ic, color] = PU_STYLE[id] || ['powerups', def.color ? '#' + (+def.color).toString(16).padStart(6, '0') : '#4d8dff'];
    let st = this.puState.get(id);
    if (!st) {
      const R = 25, C = 2 * Math.PI * R;
      const ring = h('span', { html: `<svg class="ring" width="58" height="58" viewBox="0 0 58 58"><circle cx="29" cy="29" r="${R}" fill="none" stroke="rgba(30,34,60,.4)" stroke-width="5"/><circle class="arc" cx="29" cy="29" r="${R}" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="0"/></svg>` });
      const tl = h('span', { class: 't hx-num' });
      const el = h('div', { class: 'hud-puitem', 'data-id': id }, ring, h('div', { class: 'inner', style: { background: color }, html: icon(ic, 26) }), tl);
      this.pu.append(el); st = { el, arc: el.querySelector('.arc'), C, tl, grace: 0.4, lastS: -1 };
      this.puState.set(id, st);
      this.toast((def.label || id.replace(/^pu_/, '')).replace(/^./, (c) => c.toUpperCase()) + '!', 1500, 'good');
    }
    st.dur = dur; st.left = dur; st.grace = 0.4;
  }
  // counters roll toward their value (a few steps a second, faster for big jumps) with a bump per step and a "+N" chip
  _counter(c, v, show = true) {
    v = Math.max(0, Math.floor(+v || 0));
    if (c.el.classList.contains('tb-hidden') === show) c.el.classList.toggle('tb-hidden', !show);
    if (v !== c.target) {
      if (v > c.target && this.last.init) { c.gain += v - c.target; c.gainT = 0.9; }
      else if (!this.last.init) c.shown = v;
      c.target = v;
    }
    if (c.shown !== c.target) {
      const now = wall(); const diff = c.target - c.shown;
      if (diff < 0) c.shown = c.target; // spending is instant
      else {
        // ~0.6 s for any gain whatever the frame rate: at least 16 steps a second, more for big jumps
        c.acc = (c.acc || 0) + this._dtw * Math.max(16, diff * 1.8);
        const step = Math.min(diff, Math.floor(c.acc)); if (step > 0) { c.acc -= step; c.shown += step; if (now - (c.bumpAt || 0) > 0.09) { c.bumpAt = now; this.bump(c.el); } }
      }
      c.v.textContent = String(c.shown);
    }
    if (c.gainT > 0) {
      c.gainT -= this._dtw;
      if (c.gain > 1 || c.chip) { if (!c.chip) { c.chip = h('em', { class: 'hud-gain' }); c.el.append(c.chip); } const s = '+' + c.gain; if (c.chip.textContent !== s) { c.chip.textContent = s; c.chip.classList.remove('pop'); void c.chip.offsetWidth; c.chip.classList.add('pop'); } }
      if (c.gainT <= 0) { c.gain = 0; c.chip?.classList.add('out'); const ch = c.chip; setTimeout(() => ch?.remove(), 300); c.chip = null; }
    }
  }
  _checkOut() {
    const r = this.ctx?.gameInfo?.runner; if (!r) return;
    if (r.phase === 'out') this.showLose({ title: 'Out of tries!', sub: 'Back you go. Have another run at it!' });
  }
  update(dt) {
    const ctx = this.ctx; if (!ctx) return;
    this.lab?.update();
    this.t += dt; const now = wall(); this._dtw = Math.min(0.1, Math.max(0, now - (this._lastWall || now))); this._lastWall = now;
    const g = ctx.game || {}, pl = ctx.player, st = ctx.level?.settings || {};
    this.hearts.style.display=g.recovery?'none':'';
    this.scopeLens.style.display=ctx.firstPerson?.scoped?'block':'none';
    const remaining=pl?.loadout?.reloadT||0;
    const reload=ctx.firstPerson?.active&&!ctx.borrow?.host&&remaining>0;
    if(this._glyphDirty)this.reloadKey.replaceChildren();
    this.reloadCue.style.display=reload?'block':'none';
    if(reload){
     const lo=pl.loadout,rec=lo.activeRec,win=lo.reloadWindow?.(rec)||0;
     const jam=lo._fam?.jam>0;
     const label=(jam?'Jammed':'Reloading')+' · '+Math.max(.1,remaining).toFixed(1)+' s';
     if(this.reloadText.textContent!==label)this.reloadText.textContent=label;
     this.reloadCue.classList.toggle('jam',jam);
     const timed=win>0&&!jam;
     this.reloadKey.hidden=this.reloadLine.hidden=!timed;
     if(timed){
      if(!this.reloadKey.firstChild)
       this.reloadKey.innerHTML=glyphHTML(glyphInfo('reload').unbound?'aim':'reload',{size:'inline'});
      const k=Math.max(0,Math.min(1,1-remaining/rec.reload));
      this.reloadGoal.style.width=200*win+'%';
      this.reloadTick.style.left=100*k+'%';
      this.reloadLine.classList.toggle('ready',Math.abs(k-.5)<win);
     }
    }
    this.hostCard.update(ctx,this._glyphDirty);
    this.injury.style.display=g.wound>0&&!pl?.dead?'block':'none';
    if(g.wound>0){
      const strength=ctx.kits?.view?.cfg?.tint??100;
      this.injury.style.boxShadow='inset 0 0 12vh 2vh rgba(249,34,57,'+(.79*strength/100)+')';
      this.injury.style.opacity=String(.45+.55*Math.min(1,g.wound/2));
      this.warning.textContent='Take cover · '+Math.ceil(g.wound)+'s';
    }
    // hearts
    const max = Math.max(1, Math.min(10, g.maxHearts ?? 3)), cur = Math.max(0, Math.min(max, g.hearts ?? max));
    if (this.last.max !== max || this.last.hearts !== cur) {
      const prev = this.last.hearts;
      this.hearts.replaceChildren(...Array.from({ length: max }, (_, i) => { const e = h('div', { class: 'hud-heart ' + (i < cur ? 'full' : 'empty'), html: icon('heart', 36) }); if (prev !== undefined && ((i < cur && i >= prev) || (i >= cur && i < prev))) e.classList.add(i < cur ? 'pop' : 'lose'); return e; }));
      this.hearts.classList.toggle('low', cur === 1 && max > 1);
      this.last.max = max; this.last.hearts = cur;
    }
    // counters
    this._counter(this.cCoin, g.coins, true);
    this._counter(this.cKey, g.keys, (g.keys ?? 0) > 0);
    this._counter(this.cStar, g.stars, (g.stars ?? 0) > 0);
    this._counter(this.cSpark, g.sparks, !!this.showSparks || (g.sparks ?? 0) !== (g.coins ?? 0));
    const runner = ctx.gameInfo?.runner, maxL = runner?.game?.options?.lives | 0;
    this._counter(this.cLives, runner?.run?.lives ?? maxL, maxL > 0 && !ctx.gameInfo?.isHub);
    this.last.init = true;
    this._ruleWidgets();
    this._hudPrefs(st, ctx);
    this._timer(g, st);
    // powerups (event-driven, verified against player.hasPowerup when available)
    for (const [id, s] of [...this.puState]) {
      s.grace -= dt;
      if (s.dur > 0) s.left -= dt;
      const has = typeof pl?.hasPowerup === 'function' ? pl.hasPowerup(id) : undefined;
      const gone = (has === false && s.grace <= 0) || (has === undefined && s.dur > 0 && s.left <= 0);
      if (gone) { s.el.classList.add('out'); const el = s.el; setTimeout(() => el.remove(), 260); this.puState.delete(id); continue; }
      if (s.dur > 0) { const f = Math.max(0, s.left / s.dur); s.arc.setAttribute('stroke-dashoffset', String(s.C * (1 - f))); const sec = Math.ceil(Math.max(0, s.left)); if (sec !== s.lastS) { s.lastS = sec; s.tl.textContent = sec + 's'; } s.el.classList.toggle('ending', s.left < 3); }
      else if (s.lastS !== 0) { s.lastS = 0; s.tl.textContent = ''; }
    }
    this._knack(dt);
    this._air(pl);
    // controls card / editor hint fade on the wall clock (low frame rates must not keep them up)
    // Clear the view once the player is moving, especially when the next
    // lesson sign would be covered by the full controls card.
    if (this.controlsUntil) {
      const active = Math.hypot(ctx.input?.move?.x || 0, ctx.input?.move?.z || 0) > 0.3 || pl?.mounted || ctx.input?.jump?.held;
      const guide=movementGuide(pl);
      if (pl?.mounted || ctx.borrow?.host || now > this.controlsUntil || (active && now > this.controlsUntil - 5.3)) {
        this.controlsUntil = 0;
        this.controls.classList.add('fade');
      } else if (this._controlTitle!==guide?.title || this._controlLabels!==guide?.rows.map(r=>r[0]).join('|')) {
        this.renderControls(guide);
      }
    }
    if (this.tabUntil && now > this.tabUntil) { this.tabUntil = 0; this.tabhint.classList.add('dim'); }
    if (this._glyphDirty) { this._glyphDirty = false; this._ksig = ''; }
    for (const w of this.widgets) { try { w.update(dt, !!this.controlsUntil); } catch (e) { if (!w._errd) { w._errd = true; console.error('[hud widget]', e); } } }
    try { this.layout.update(dt); } catch (e) { if (!this._layErr) { this._layErr = true; console.error('[hud layout]', e); } }
  }
  // level timer. settings.timeLimit > 0: countdown (bar drains, last 10 s red with a tick a second). settings.timer: 'auto'
  // (default: a count-up only where time matters, race / survive goals, and no race panel shows its own clock), 'up' (always
  // count up), 'off' (never; the win card still shows the time).
  // Level Settings > HUD & timer (V2-08): settings.hud = {timer, hearts: false, counters: false, goals: false}; absent = shown
  // W3-08: while the RPG kit owns health (ctx.kits.rpg.ownsHearts) its status card shows the HP bar, so the heart row hides
  _hudPrefs(st, ctx) {
    const hs = st.hud && typeof st.hud === 'object' ? st.hud : {};
    const noHearts = hs.hearts === false || !!ctx?.kits?.rpg?.ownsHearts;
    const sig = (noHearts ? 'h' : '') + (hs.counters === false ? 'c' : '') + (hs.goals === false ? 'g' : '');
    if (this.last.hudSig === sig) return; this.last.hudSig = sig;
    const cl = document.documentElement.classList;
    cl.toggle('hz-nohearts', noHearts); cl.toggle('hz-nocounters', hs.counters === false); cl.toggle('hz-nogoals', hs.goals === false);
  }
  _timer(g, st) {
    const hs = st.hud && typeof st.hud === 'object' ? st.hud : {};
    const limit = +st.timeLimit || 0, mode = (globalThis.document?.documentElement?.dataset?.tbSpeedrun != null && hs.timer !== 'off' ? 'up' : null) || hs.timer || st.timer || 'auto'; // W5a-FRONT: Settings > Game > Speedrun timer
    let show = false, txt = '', low = false, frac = -1;
    if (limit > 0 && mode !== 'off') {
      const left = Math.max(0, limit - (g.time || 0)); show = true; txt = left < 60 ? fmtTime(left) : fmtClock(left); low = left < 10; frac = left / limit;
      const sec = Math.ceil(left);
      if (low && sec !== this._tickSec && left > 0 && !g.finished) { this._tickSec = sec; try { sfx.play('blip', { pitch: sec <= 3 ? 1.5 : 1.15, volume: 0.45 }); } catch (e) {} }
    } else if (g.time !== undefined && (mode === 'up' || (mode === 'auto' && timedGoals(st.objectives) && !this.ctx.objectives?.race && !document.querySelector('#ui .r2')))) { show = true; txt = fmtTime(g.time); }
    if (this.last.tShow !== show) { this.last.tShow = show; this.timer.classList.toggle('tb-hidden', !show); }
    if (!show) return;
    if (this.last.tTxt !== txt) { this.last.tTxt = txt; this.timerV.textContent = txt; }
    if (this.last.tLow !== low) { this.last.tLow = low; this.timer.classList.toggle('low', low); }
    const lim = frac >= 0; if (this.last.tLim !== lim) { this.last.tLim = lim; this.timer.classList.toggle('limit', lim); }
    if (lim) { const q = Math.round(frac * 400) / 400; if (this.last.tF !== q) { this.last.tF = q; this.timerBar.style.transform = `scaleX(${q})`; } }
  }
  // rule countdowns (timerShow) in the top-centre stack and rule counters ("Show on HUD") in the top-left counters row
  _ruleWidgets() {
    const R = this.ctx.rules; if (!R) return;
    if ((this._rwT = (this._rwT || 0) - this._dtw) > 0) return; this._rwT = 0.1;
    const live = new Set();
    for (const t of R.timers || []) {
      const k = t.name; live.add(k); let p = this.rt.get(k);
      if (!p) { p = { el: h('div', { class: 'hz-rtimer' }, h('span', { class: 'ic', html: icon('clock', 16) }), h('i'), h('b', { class: 'hx-num' })) }; p.i = p.el.children[1]; p.b = p.el.children[2]; this.rtimers.append(p.el); this.rt.set(k, p); }
      const lbl = t.label || (/^_|^timer\d*$/i.test(k) ? '' : titleCase(k)); if (p.lbl !== lbl) { p.lbl = lbl; p.i.textContent = lbl; }
      const txt = fmtClock(t.left); if (p.txt !== txt) { p.txt = txt; p.b.textContent = txt; if (t.left <= 5 && t.left > 0) this.bump(p.el); }
      const low = t.left <= 5; if (p.low !== low) { p.low = low; p.el.classList.toggle('low', low); }
    }
    for (const [k, p] of this.rt) if (!live.has(k)) { p.el.remove(); this.rt.delete(k); }
    const seen = new Set();
    let names = []; try { names = R.vars?.names?.() || []; } catch (e) {}
    for (const n of names) {
      const sp = R.vars.spec?.(n); const hu = sp?.hud; if (!hu) continue;
      const o = typeof hu === 'object' ? hu : {}; seen.add(n);
      let c = this.rc.get(n);
      if (!c) { c = { el: h('div', { class: 'hud-count rule' }, h('span', { class: 'hud-ci' }), h('i'), h('b', { class: 'hx-num' })) }; c.ic = c.el.children[0]; c.i = c.el.children[1]; c.b = c.el.children[2]; this.rcount.append(c.el); this.rc.set(n, c); }
      const label = o.label ?? sp.label ?? titleCase(n), ic = o.icon ?? sp.icon ?? '';
      if (c.label !== label) { c.label = label; c.i.textContent = label; }
      if (c.icv !== ic) { c.icv = ic; c.ic.innerHTML = /^[a-z]+$/.test(ic) ? icon(ic, 16) : esc(ic || '#'); }
      const mx = o.max ?? sp.max; const val = R.vars.get(n);
      const txt = Number.isFinite(+mx) && mx !== null ? `${val} / ${mx}` : String(val);
      if (c.txt !== txt) { if (c.txt !== undefined) this.bump(c.el); c.txt = txt; c.b.textContent = txt; }
      const full = Number.isFinite(+mx) && mx !== null && val >= +mx; if (c.full !== full) { c.full = full; c.el.classList.toggle('full', full); }
    }
    for (const [k, c] of this.rc) if (!seen.has(k)) { c.el.remove(); this.rc.delete(k); }
  }
  // Level Settings > Hero moves > Move tips (level.ext.player.coaching): 'off' = no "New move" badges, 'first' = each once per save
  // (per game when a game runs it), anything else = every play session
  _coachOk(name) {
    const pm = globalThis.document?.documentElement?.dataset?.tbMoveTips; const mode = pm === 'off' || pm === 'first' ? pm : pm === 'on' ? 'on' : this.ctx?.level?.ext?.player?.coaching; // W5a-FRONT: Settings > Game > Move tips overrides the level
    if (mode === 'off') return false;
    if (mode !== 'first') return true;
    const key = 'toybox.coachseen.v1'; const gid = this.ctx?.gameInfo?.game?.id || 'levels';
    let all = {}; try { all = JSON.parse(localStorage.getItem(key) || '{}') || {}; } catch (e) { all = {}; }
    const seen = Array.isArray(all[gid]) ? all[gid] : [];
    if (seen.includes(name)) return false;
    all[gid] = [...seen, name].slice(-200); try { localStorage.setItem(key, JSON.stringify(all)); } catch (e) {}
    return true;
  }
  _knack(dt) {
    if (this.knackT > 0) { this.knackT -= this._dtw; if (this.knackT <= 0) this.knack.classList.remove('on'); return; }
    if (!this.knackQ.length || this.winEl) return;
    const name = this.knackQ.shift();
    let how = ''; try { how = MOVE_HOWTO[name] ? glyphText(esc(MOVE_HOWTO[name])) : ''; } catch (e) {}
    this.knack.innerHTML = `<span class="tag">${icon('sparkle', 14)}New move</span><b>${esc(titleCase(name))}</b>${how ? `<small>${how}</small>` : ''}`;
    this.knack.classList.remove('on'); void this.knack.offsetWidth; this.knack.classList.add('on'); this.knackT = 3.8;
    try { sfx.play('oneup', { volume: 0.7 }); } catch (e) {}
  }
  // air meter: a bubble ring beside the hero's head while air is below full (swim.js air, level.ext.player.air); docks in the
  // bottom-centre stack when the hero is off screen. Last 30 %: red, pulsing, with the seconds left.
  _air(pl) {
    const max = +pl?.airMax || 0, left = +pl?.airLeft;
    const show = max > 0 && Number.isFinite(left) && left < max - 0.01 && !pl.dead && !this.winEl;
    if (show !== this.airShown) { this.airShown = show; this.air.classList.toggle('on', show); document.documentElement.classList.toggle('hz-airon', show); }
    if (!show) return;
    const f = Math.max(0, Math.min(1, left / max)); const q = Math.round(f * 300) / 300;
    if (this.last.airF !== q) { this.last.airF = q; this.airArc.setAttribute('stroke-dashoffset', String(113.1 * (1 - q))); }
    const low = f < 0.3; if (this.last.airLow !== low) { this.last.airLow = low; this.air.classList.toggle('low', low); }
    const n = low ? String(Math.ceil(left)) : ''; if (this.last.airN !== n) { this.last.airN = n; this.airN.textContent = n; }
    // follow the head on screen
    let docked = true;
    try {
      const cam = this.ctx.camera?.camera || this.ctx.camera; const p = pl.pos;
      if (cam?.isCamera && p) {
        this._v3 ??= new THREE.Vector3(); this._v3.set(p.x, p.y + 1.9, p.z).project(cam);
        const v = this._v3, W = innerWidth, H = innerHeight;
        if (v.z < 1 && Math.abs(v.x) < 0.85 && Math.abs(v.y) < 0.8) {
          const x = (v.x * 0.5 + 0.5) * W + 46, y = (-v.y * 0.5 + 0.5) * H - 10;
          this._ax = this._ax == null ? x : this._ax + (x - this._ax) * 0.35; this._ay = this._ay == null ? y : this._ay + (y - this._ay) * 0.35;
          this.air.style.transform = `translate(${Math.round(this._ax - 22)}px, ${Math.round(this._ay - 22)}px)`; docked = false;
        }
      }
    } catch (e) {}
    if (this.last.airDock !== docked) { this.last.airDock = docked; this.air.classList.toggle('dock', docked); if (docked) { this.air.style.transform = ''; this._ax = this._ay = null; } }
  }
  // ------------------------------------------------------------------ result cards (same look as the game front end, ui/game/*)
  // F2: the card is a pointer modal of src/input/uiStack.js (cursor free, Esc = onBack, the pointer comes back when it closes)
  _cardNav(card, buttons, { onBack, el } = {}) {
    const keys = createKeyState(typeof window !== 'undefined' ? window : null);
    const nav = createMenuNav({ keys, id: 'hud-card' }); nav.open();
    const modal = openModal('hud-card', { pointer: true, block: true, el: el || card, back: () => onBack?.() });
    let sel = 0, raf = 0, lt = 0, alive = true;
    const paint = () => buttons.forEach((b, i) => b.classList.toggle('sel', i === sel));
    buttons.forEach((b, i) => b.addEventListener('mouseenter', () => { if (sel !== i) { sel = i; paint(); try { sfx.play('blip', { volume: 0.5 }); } catch (e) {} } }));
    const loop = (t) => {
      if (!alive) return;
      const d = lt ? Math.min(0.1, (t - lt) / 1000) : 0; lt = t;
      const r = nav.update(d);
      const step = r.dx || r.dy;
      if (step) { sel = (sel + step + buttons.length) % buttons.length; paint(); try { sfx.play('blip', { pitch: 1 + sel * 0.05, volume: 0.5 }); } catch (e) {} }
      if (!modal.isTop) { if (alive) raf = requestAnimationFrame(loop); return; }
      if (r.confirm) buttons[sel]?.click();
      else if (r.back) onBack?.();
      if (alive) raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop); paint();
    return { stop() { alive = false; cancelAnimationFrame(raf); modal.close(); try { nav.close({ swallow: true }); nav.dispose(); } catch (e) {} try { keys.dispose(); } catch (e) {} } };
  }
  showWin(p) {
    this.hideWin();
    const g = this.ctx?.game || {};
    const time = p?.time ?? g.time ?? 0, coins = p?.coins ?? g.coins ?? 0, stars = p?.stars ?? g.stars ?? 0;
    const again = () => { this.hideWin(); this.handlers?.onRestart?.(); }; // the modal stack re-grabs the pointer as the card closes
    const leave = () => { this.hideWin(); this.handlers?.onExit?.(); };
    const rows = [['Time', fmtTime(time)], ['Coins', String(coins)]];
    if (stars) rows.push(['Stars', String(stars)]);
    if (p?.score || p?.rival) rows.push(['Score', p.rival ? `${p.score} : ${p.rival}` : String(p.score)]);
    if (this.ctx?.objectives?.race?.finished) rows.push(['Race', this.ctx.objectives.race.t.toFixed(2) + 's']);
    const b1 = h('button', { class: 'tb-act go hz-mi', onclick: again, html: icon('restart', 18) + '<span>Play again</span>' });
    const b2 = h('button', { class: 'tb-act primary hz-mi', onclick: leave, html: icon('exit', 18) + '<span>Back to editor</span>' });
    let confetti = ''; for (let i = 0; i < 26; i++) confetti += `<i style="left:${(i * 37) % 100}%;animation-delay:${(-(i * 0.61) % 4).toFixed(2)}s;animation-duration:${(3.2 + (i % 5) * 0.5).toFixed(1)}s;background:${['#ff5a7a', '#ffc61a', '#4fb4ff', '#52c76a', '#9b6bff'][i % 5]}"></i>`;
    const card = h('div', { class: 'hud-wincard' },
      h('div', { class: 'ban' }, 'Level Clear!'),
      h('div', { class: 'bigstar', html: icon('star', 88) }),
      h('p', { class: 'lvl' }, String(this.ctx?.level?.name || 'Level complete')),
      h('div', { class: 'hud-winstats' }, rows.map(([l, v], i) => h('div', { class: 'row', style: { animationDelay: (0.55 + i * 0.16) + 's' } }, h('span', {}, l), h('b', { class: 'hx-num' }, v)))),
      h('div', { class: 'hud-winbtns' }, b1, b2),
      this.winHint = h('div', { class: 'hz-cardhint' }));
    this.winEl = h('div', { class: 'hud-win' }, h('div', { class: 'hz-confetti', html: confetti }), card);
    this.el.append(this.winEl); this.el.classList.add('hz-dim');
    const exitLb = (this.tabhint.querySelector('.lb')?.textContent || 'back to editor · F8 Move Lab').replace(/^./, (c) => c.toUpperCase());
    this.winHint.innerHTML = glyphText('{menu:menuUp}{menu:menuDown} Choose   {menu:confirm} OK   ') + glyphText('{global:backToEditor} ') + esc(exitLb);
    const win = this.winEl;
    rows.forEach((_, i) => setTimeout(() => { try { if (this.winEl === win) sfx.play('blip', { pitch: 1.1 + i * 0.1, volume: 0.5 }); } catch (e) {} }, 550 + i * 160));
    // keyboard: arrows / confirm through MenuNav (one step per tap), R plays again (Tab already leaves play in App)
    this._winNav = this._cardNav(card, [b1, b2], { onBack: () => {}, el: this.winEl });
    const onKey = (e) => { if (!this.winEl || e.repeat) return; if (e.code === 'KeyR') { e.preventDefault(); e.stopImmediatePropagation(); again(); } };
    this._winKey = onKey; setTimeout(() => { if (this._winKey === onKey && this.winEl) addEventListener('keydown', onKey, true); }, 400);
  }
  hideWin() {
    this.winEl?.remove(); this.winEl = null; this._winNav?.stop(); this._winNav = null;
    if (this._winKey) { removeEventListener('keydown', this._winKey, true); this._winKey = null; }
    if (!this.loseEl) this.el.classList.remove('hz-dim');
  }
  // lose card: a game's tries ran out (GameRunner sends you back after 1.6 s); no buttons, it leaves by itself
  showLose({ title = 'Out of tries!', sub = '' } = {}) {
    this.hideLose();
    this.loseEl = h('div', { class: 'hud-lose' }, h('div', { class: 'hud-losecard' }, h('div', { class: 'ban' }, title), sub ? h('p', {}, sub) : null));
    this.el.append(this.loseEl); this.el.classList.add('hz-dim');
    try { sfx.play('die', { pitch: 0.8, volume: 0.6 }); } catch (e) {}
    this._loseT = setTimeout(() => this.hideLose(), 2400);
  }
  hideLose() { clearTimeout(this._loseT); this.loseEl?.remove(); this.loseEl = null; if (!this.winEl) this.el.classList.remove('hz-dim'); }
}
