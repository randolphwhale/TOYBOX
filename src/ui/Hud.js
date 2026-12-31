import { DisplayGate } from './hud/displayGate.js';
import { movesetOf, MOVE_HOWTO } from '../play/player/moveset.js';
import { movementGuide } from './hud/movementGuide.js';
import { playtestStrip } from './hud/playtest.js';
import * as THREE from 'three';
import { icon } from '../editor/icons.js';
import { grid, narrow, snap } from './handheld/pane.js';
import { pic } from './handheld/icons.js';
import { padKeys } from '../input/padKeys.js';
import { Result } from './handheld/result.js';
import { Sign, say, plain, inset } from './handheld/sign.js';
import { hasPicture, JUST_KEYS, MOVE_KEYS } from './handheld/movePictures.js';
import { message, messageSize, clock, clockSize, shout, shoutSize, move, moveSize, strip, stripSize, card, cardSize } from './handheld/notices.js';
import { patch, patchSize, air, AIR } from './handheld/gear.js';
import { h, esc } from '../editor/dom.js';
import { glyphInfo, glyphSegs, glyphText, onGlyphChange, ensureGlyphStyles } from '../input/glyphs.js';
import { getBindings } from '../input/Bindings.js';
import { createKeyState, createMenuNav } from '../input/MenuNav.js';
import { openModal } from '../input/uiStack.js';
import * as PU from '../play/powerups.js';
import { sfx } from '../audio/Sfx.js';
import { getCostume } from '../systems/api.js';
import './hud/hud2.css';
import { SpellBar } from './hud/spellbar.js';
import { Speedo } from './hud/speedo.js';
import { HostCard } from './hud/host.js';
import { WeaponWidget } from './hud/weapon.js';
import { WardrobeChip } from './hud/wardrobeChip.js';
import { RulesHud } from './hud/rules.js';
import { Meters, Hints, Unlocks } from './hud/extras.js';
import { DialogueHud } from './hud/dialogue.js';
import { ShopHud } from './hud/shop.js';
import { QuestLog } from './hud/questlog.js';
import { HudLayout } from './hud/layout.js';
import { SmallMap } from './hud/smallMap.js';
import { DamageNumbers } from './hud/damageNumbers.js';
import { Corner } from './hud/corner.js';
import { FieldGuideScan } from './hud/fieldscan.js';
import { BossBarHud } from './hud/bossbar.js';
import { closeStickerBook, showStickerToast } from './hud/stickers.js';
import { closeArcade } from './arcade/overlay.js';

// Level settings the editor exposes that the play loop does not read itself: starting powerup and music.
// Called by Hud.attach (and on every respawn); safe to call again from App/World (idempotent per player life).
export function applyLevelStart(ctx, { music = true } = {}) {
  const st = ctx?.level?.settings || {}; const pl = ctx?.player;
  const pu = st.startPowerup;
  if (pu && pl && PU.POWERUPS?.[pu] && typeof pl.givePowerup === 'function') { try { if (!pl.hasPowerup?.(pu)) pl.givePowerup(pu); } catch (e) {} }
  // starting gear (once per fresh equipment, i.e. per play / restart; inventory survives respawns by itself)
  const eq = ctx?.equipment;
  if (eq && Array.isArray(st.startGear) && st.startGear.length && !eq._startGiven && typeof eq.start === 'function') {
    eq._startGiven = true;
    try { eq.start(st.startGear.filter((id) => typeof id === 'string').map((id) => id.replace(/^gear_/, ''))); } catch (e) { console.error(e); }
  }
  // starting spells (createSpells also reads settings.startSpells; this covers a deck built before settings were known)
  const S = ctx?.spells;
  if (S && Array.isArray(st.startSpells) && st.startSpells.length && !S._startGiven && typeof S.add === 'function') {
    S._startGiven = true;
    if (!S.deck?.length) { for (const id of st.startSpells) if (typeof id === 'string') { try { S.add(id.replace(/^spell_(?:scroll_)?/, '')); } catch (e) {} } S.selected = 0; }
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
//   TL  hearts, counters (coins, keys, stars, lives in a game with tries, rule counters "Show on HUD"), token / mount cards
//   TC  level timer (settings.timeLimit countdown | settings.timer 'up' | race / survive goals), rule countdowns (timerShow), mode
//       scoreboards, boss bar, knack badge ("New move"), then toasts
//   TR  powerups, objective tracker (compacts to the current goal when nothing changes), style meter, quest log, sticker toasts
//   C   reticle, callouts ("Time's up!", "Game over"), unlock card, air meter (floats beside the hero's head)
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
export { MOVE_HOWTO };
const seenControls = new Set(); // the controls card shows on the first visit of a level per session (it lives in the pause card too)

const OVER_WHY = { lives: 'No lives left', coins: 'Not enough coins' };

export class Hud {
  constructor(root) {
    this.root = root || document.body;
    ensureGlyphStyles();
    this.el = h('div', { class: 'hud tb-hidden' }); this.root.append(this.el);
    this.scopeLens=h('div',{style:{position:'absolute',inset:'0',pointerEvents:'none',display:'none',background:'radial-gradient(circle closest-side, transparent 0 80%, #19454b35 84%, #18263dcc 84.5% 86%, #93efdd 86.4%, #10182ed4 87%)'}});
    this.el.prepend(this.scopeLens);
    this.reload=new Sign('hud-reload');this.reloadCue=this.reload.el;this.reloadCue.style.display='none';
    this.el.append(this.reloadCue);
    this.hostCard=new HostCard(this.el);
    this.formCard=this.hostCard.el;
    this.injury=h('div',{style:{position:'absolute',inset:'0',pointerEvents:'none',display:'none',boxShadow:'inset 0 0 12vh 2vh #f92239c9'}});
    this.warning=h('b',{class:'hb-warning',style:{position:'absolute',bottom:'18%',left:'50%',transform:'translateX(-50%)',borderRadius:'20px',padding:'6px 14px',background:'#8b1834',color:'white'}});
    this.injury.append(this.warning);this.el.append(this.injury);
    this.damage = new DamageNumbers(); this.smallMap = new SmallMap(); this.el.append(this.damage.el, this.smallMap.el); // under the rest
    this.corner = new Corner(); // hearts and counters, top left
    this.cCoin = this.corner.counter('coin'); this.cKey = this.corner.counter('key', null, true); this.cStar = this.corner.counter('star', null, true);
    this.cLives = this.corner.counter('lives', null, true);
    this.rcount = h('div', { class: 'hz-rcounters' }); // rule vars marked "Show on HUD"
    this.cLevel = this.corner.counter('level', null, true);
    this.corner.counters.append(this.cLevel.el, this.cCoin.el, this.cKey.el, this.cStar.el, this.cLives.el, this.rcount);
    this.el.append(this.corner.el);
    this.clock = new Sign('hud-timer tb-hidden'); this.timer = this.clock.el;
    this.rtimers = h('div', { class: 'hz-rtimers' });
    this.badge = new Sign('hz-knack'); this.knack = this.badge.el;
    this.el.append(this.timer, this.rtimers, this.knack);
    this.pu = h('div', { class: 'hud-pu' }); this.el.append(this.pu);
    this.hurt = h('div', { class: 'hud-hurt' }); this.el.append(this.hurt);
    this.oopsS = new Sign('hh-shout'); this.oops = h('div', { class: 'hud-oops' }, this.oopsS.el); this.el.append(this.oops);
    this.call = new Sign('hz-callout'); this.calloutEl = this.call.el; this.el.append(this.calloutEl);
    this.breath = new Sign('hz-air'); this.air = this.breath.el; this.breath.text.classList.add('n');
    this.el.append(this.air);
    this.toastBox = h('div', { class: 'hud-toasts' }); this.el.append(this.toastBox);
    const self = this;
    this.toasts = { el: this.toastBox, show(text, kind = '', ms = 2200) { self.toast(text, ms, kind); } }; // Toasts-compatible (fieldscan)
    this.keys = new Sign('hud-controls fade'); this.controls = this.keys.el;
    this.el.append(this.controls);
    this.exit = new Sign('hud-tabhint'); this.tabhint = this.exit.el; this.exitLabel = null;
    this.el.append(this.tabhint);
    this.renderControls();
    try { this._offGlyph = onGlyphChange(() => { this.renderControls(); this._glyphDirty = true; }); } catch (e) {} // scheme change / rebinding
    this.winEl = null; this.loseEl = null; this.ctx = null; this.offs = []; this.puState = new Map(); this.last = {};
    this.ownsRuleWidgets = true; this.ownsAir = true; // logic/overlay.js and systems/tide.js step aside (HOOKS3 V2-10)
    this.widgets = [];
    const mk = (C) => { try { this.widgets.push(new C(this.el)); } catch (e) { console.error('[hud widget]', e); } };
    mk(Unlocks); mk(RulesHud); mk(Meters); mk(SpellBar); mk(Speedo); mk(WeaponWidget); mk(WardrobeChip); mk(Hints);
    mk(QuestLog); mk(DialogueHud); mk(ShopHud); // W3 townsfolk, quests, vendors
    mk(FieldGuideScan); // W4 Field Guide: marks parts seen during play
    mk(BossBarHud); // W5 boss HP bar (ctx.events 'bossbar' from play/bossBar.js)
    this.hints = this.widgets.find((w) => w instanceof Hints);
    this.meters = this.widgets.find((w) => w instanceof Meters);
    this.layout = new HudLayout(this.el);
    this.gate = new DisplayGate(); // Systems & displays: what the maker or a rule hides
  }
  // bottom-left cheat sheet: key glyphs come from the live bindings (input/glyphs.js), never hard-coded key names
  renderControls(guide = movementGuide(this.ctx?.player)) {
    const G = (a, context = guide?.context || 'foot') => glyphSegs(`{${context}:${a}}`), row = (keys, label) => [keys, label];
    const run = glyphInfo('run', { context: guide?.context }).unbound && getBindings().opts.doubleTapRun ? [...G('up'), { t: '\u00d72', fx: '' }] : G('run');
    const actions = guide?.rows || [
      ['Move',['up','left','down','right']], ['Run',['run']], ['Jump',['jump']], ['Crouch',['crouch']],
      ['Interact',['action']], ['Dive / roll',['dive']], ['Spin',['spin']], ['Attack',['attack']]
    ];
    this._controlTitle = guide?.title;
    this._controlLabels = guide?.rows.map(r=>r[0]).join('|');
    const look = getBindings().mouseLook ? ['lookLeft'] : ['lookLeft','lookRight','lookUp','lookDown'];
    const all = (list, context) => list.length === 1 ? G(list[0], context) : glyphSegs(list.map((a) => `{${context || guide?.context || 'foot'}:${a}}`).join(' ')).filter((s) => s.fx), grid = actions.map(([label, keys]) => row(keys[0] === 'run' ? run : all(keys), label));
    if (!guide && this.ctx?.borrow) grid.push(row([...G('crouch'), { t: '+', fx: '' }, ...G('action')], 'Borrow foe'));
    grid.push(row(all(look), 'Look'), row(G('recentre'), 'Face forward'), row(G('respawn', 'global'), 'Retry (hold)'));
    const title = guide?.title || 'Controls', rows = grid.map(([k, t]) => [say(k), say(t)]), foot = [...glyphSegs('{global:pause} Pause and all keys'), ...(this.ctx?.gameInfo ? [] : [{ t: '   ', fx: '' }, { t: 'F8', fx: 'key', key: { label: 'F8' } }, { t: ' Move Lab', fx: '' }])], F = say(foot), size = cardSize(rows, F, title);
    this.keys.draw(size.w, size.h, title + JSON.stringify(grid) + plain(foot), (g) => card(g, size, F, title), title + ' ' + grid.map(([k, t]) => plain(k) + ' ' + t).join(', ') + '. ' + plain(foot));
    const lab = this.exitLabel && !/editor$/i.test(this.exitLabel) ? this.exitLabel.replace(/^back to (the )?/i, '').replace(/^./, (c) => c.toUpperCase()) : 'Editor', out = [glyphSegs('{global:backToEditor} ' + lab)]; const W = out.map((q) => say(q)), S = stripSize(W), words = out.map(plain).join(' \u00b7 '); this.exit.draw(S.w, S.h, words, (g) => strip(g, W, S), words);
  }
  attach(ctx, handlers = {}) {
    this.detach();
    this.ctx = ctx || {}; this.handlers = handlers; this.el.classList.remove('tb-hidden');
    this.t = 0; this.puState.clear(); this.pu.replaceChildren(); this.last = {}; this.hideWin(); this.hideLose();
    for (const c of [this.cCoin, this.cKey, this.cStar, this.cLives]) { c.shown = c.target = 0; c.gain = 0; c.gainT = 0; c.toll = false; c.v.textContent = '0'; c.bumpAt = 0; }
    this.corner.reset();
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
    on('achievement', (p) => showStickerToast(p.achievement, this.ctx));
    on('star', () => { this.cStar.spinT = 0.6; this.cStar.hopT = 0.2; });
    on('playerHurt', () => this.flashHurt());
    on('playerDied', () => {
      this.showOops();
    });
    // game over (play/lives.js): a card that leaves by itself while he is sent on, or the Game over screen (showGameOver) a moment later
    on('gameOver', (p) => { if (p.to !== 'match') this.showLose({ title: 'Game over', sub: OVER_WHY[p.reason], stay: p.to === 'over' }); });
    on('purse', (p) => { if (p.why === 'lost' && p.added < 0) this.cCoin.toll = true; }); // coins taken from him are counted off one by one
    // Knack badge (feel.md 7): a move unlocked by a rule / pickup; the first use of a freshly learned move gets a small cheer
    on('playerKnack', (p) => { if (p?.on && !p.reset && p.name && !this.knackSeen.has(p.name)) { this.knackSeen.add(p.name); this.learned.add(p.name); if (this._coachOk(p.name)) this.knackQ.push(p.name); } });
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
    on('powerup', (p) => this.addPowerup(typeof p === 'string' ? p : p?.id ?? p?.powerup, p?.duration, p?.label));
    on('rewind', () => { for (const p of this.ctx?.player?.powerups || []) this.addPowerup(p.id, Number.isFinite(p.t) ? p.t : 0); }); // a death gave back the powerups held at the checkpoint
    on('win', (p) => { if (this.handlers?.noWinCard || this.ctx.gameInfo) return; this.showWin(p); }); // a GameRunner shows its own level-clear card
    on('respawn', () => {
      this.oops.classList.remove('show'); clearTimeout(this._startT);
      this._startT = setTimeout(() => applyLevelStart(this.ctx, { music: false }), 0);
    });
    // A kit or the move lab can restart directly, without pressing the card's
    // button. Drop its input modal along with the old attempt's result.
    on('worldRestart', () => {
      clearTimeout(this.oopsT);
      this.oops.classList.remove('show'); this.hideWin(); this.hideLose();
    });
    this.damage.attach(this.ctx, on); this.smallMap.attach(this.ctx);
    for (const w of this.widgets) { try { w.attach(this.ctx, on); } catch (e) { console.error('[hud widget attach]', e); } }
    if (!this.ctx.hud) { try { this.ctx.hud = this; } catch (e) {} } // systems call ctx.hud?.setMeter (volt flow)
    applyLevelStart(this.ctx);
    this.gate.start(this.ctx);
    this.layout.start();
  }
  // ------------------------------------------------------------------ toasts
  // Toasts never spam: the same text while it is still up just refreshes it (and bumps), at most 3 stay on screen. `{action}`
  // style tokens become key glyphs; kind 'good' | 'bad' | 'info' (or inferred) picks the accent.
  toast(text, ms = 2400, kind) {
    text = String(text ?? '').trim(); if (!text) return;
    if (/^time'?s up!?$/i.test(text)) { this.callout("Time's up!", { kind: 'bad', ms: 1500 }); return; } // World's time-limit toast -> callout
    const box = this.toastBox;
    this._tm ??= new Map();
    const cur = this._tm.get(text);
    if (cur && cur.el.isConnected && !cur.el.classList.contains('out')) {
      clearTimeout(cur.t); cur.el.classList.remove('bump'); void cur.el.offsetWidth; cur.el.classList.add('bump');
      cur.t = setTimeout(() => this._toastOut(text, cur), ms); return;
    }
    kind = String(kind || '').split(' ').find((k) => ['good', 'bad', 'info'].includes(k)) || (/^(new |got |found |nice|great|unlocked|\+)/i.test(text) ? 'good' : /(locked|need|can't|cannot|no |not enough|too )/i.test(text) ? 'bad' : '');
    if (!box.childElementCount) this.layout.relayout(); // how wide it may be, now
    const sign = new Sign('hud-toast ' + kind), el = sign.el, segs = glyphSegs(text), words = say(segs, Math.max(90, Math.min(300, inset(parseFloat(document.documentElement.style.getPropertyValue('--hz-toast-w')) || 520) - 54))), size = messageSize(words, kind);
    sign.draw(size.w, size.h, kind + text, (g) => message(g, words, kind), plain(segs));
    box.append(el);
    while (box.children.length > 3) { const f = box.firstChild; f.remove(); for (const [k, v] of this._tm) if (v.el === f) { clearTimeout(v.t); this._tm.delete(k); } }
    const rec = { el, t: 0 }; this._tm.set(text, rec);
    rec.t = setTimeout(() => this._toastOut(text, rec), ms);
  }
  _toastOut(text, rec) { rec.el.classList.add('out'); setTimeout(() => rec.el.remove(), 300); if (this._tm?.get(text) === rec) this._tm.delete(text); }
  clearToasts() { for (const v of this._tm?.values() || []) clearTimeout(v.t); this._tm?.clear(); this.toastBox.replaceChildren(); }
  // editor hint label ('back to the Attic', a game's exit label): shown as the place alone; null = Editor
  setExitLabel(label) { this.exitLabel = label; this.renderControls(); }
  // big centre callout ("Time's up!", "Game over"): one at a time, newest wins
  callout(text, { kind = '', ms = 1400 } = {}) {
    const c = this.calloutEl; clearTimeout(this._callT);
    this._shout(this.call, String(text), kind); c.className = 'hz-callout'; void c.offsetWidth; c.className = 'hz-callout on ' + kind;
    this._callT = setTimeout(() => c.classList.remove('on'), ms);
  }
  _shout(sign, text, kind, most = 3.2) { const W = grid(true).W - 24; let size = most; while (size > 1.2 && shoutSize(text, size).w > W) size -= 0.2; const s = shoutSize(text, size); sign.draw(s.w, s.h, kind + size + text, (g) => shout(g, text, size, kind), text); }
  // Generic meter for systems: setMeter(id, {label, value 0..1, pips?, color}) shows a bar in the bottom-centre meter stack
  // while it keeps being updated (hidden 0.6 s after the last call, or when value <= 0).
  setMeter(id, spec) { try { this.meters?.ext?.(id, spec); } catch (e) {} }
  detach() {
    this.hostCard.detach(); this.damage.detach(); this.smallMap.detach();
    try { closeStickerBook(); } catch (e) {} try { closeArcade(); } catch (e) {} // DOM overlays that are not owned by a system
    this.clearToasts?.(); clearTimeout(this._callT); clearTimeout(this.oopsT);
    clearTimeout(this._checkT); clearTimeout(this._startT);
    this.gate?.stop(); this.layout?.stop(); for (const w of this.widgets || []) { try { w.detach(); } catch (e) {} }
    if (this.ctx) { try { sfx.music?.(false); } catch (e) {} }
    for (const off of this.offs) { try { off(); } catch (e) {} } this.offs = [];
    this.ctx = null; this.el.classList.add('tb-hidden'); this.hideWin(); this.hideLose(); this.oops.classList.remove('show');
    this.airShown = false; this.air.classList.remove('on'); document.documentElement.classList.remove('hz-airon'); this.knack.classList.remove('on');
  }
  bump(el) { el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }
  flashHurt() { this.hurt.classList.add('show'); requestAnimationFrame(() => requestAnimationFrame(() => this.hurt.classList.remove('show'))); }
  showOops() { this._shout(this.oopsS, 'Oops!', 'bad', 4); this.oops.classList.remove('show'); void this.oops.offsetWidth; this.oops.classList.add('show'); clearTimeout(this.oopsT); this.oopsT = setTimeout(() => this.oops.classList.remove('show'), 1300); }
  addPowerup(id, duration, label) {
    if (!id) return;
    const def = PU.POWERUPS?.[id] || {};
    const dur = duration ?? def.duration ?? 0;
    const [ic, color] = PU_STYLE[id] || ['powerups', def.color ? '#' + (+def.color).toString(16).padStart(6, '0') : '#4d8dff'];
    let st = this.puState.get(id);
    if (!st) {
      const sign = new Sign('hud-puitem'); sign.el.dataset.id = id; this.pu.append(sign.el); st = { el: sign.el, sign, ic, color, grace: 0.4 };
      this.puState.set(id, st);
      this.toast((label || def.label || id.replace(/^pu_/, '')).replace(/^./, (c) => c.toUpperCase()) + '!', 1500, 'good');
    }
    st.dur = dur; st.left = dur; st.grace = 0.4;
  }
  // counters roll toward their value (a few steps a second, faster for big jumps) with a bump per step and a "+N" chip
  _counter(c, v, show = true) {
    v = Math.max(0, Math.floor(+v || 0));
    if (c.el.classList.contains('tb-hidden') === show) c.el.classList.toggle('tb-hidden', !show);
    if (v !== c.target) {
      if (this.last.init && (v > c.target || c.toll || c === this.cLives)) { if (c.gain && (c.gain > 0) !== (v > c.target)) c.gain = 0; c.gain += v - c.target; c.gainT = v > c.target ? 0.9 : 1.4; }
      else if (!this.last.init) { c.shown = v; c.v.textContent = String(v); }
      c.target = v;
    }
    if (c.shown !== c.target) {
      const now = wall(); const diff = c.target - c.shown;
      if (diff < 0 && !c.toll) c.shown = c.target; // spending is instant
      else if (diff < 0) { // ... what dying costs is seen going, coin by coin
        c.acc = (c.acc || 0) + this._dtw * Math.max(14, -diff * 1.4);
        const step = Math.min(-diff, Math.floor(c.acc)); if (step > 0) { c.acc -= step; c.shown -= step; c.spinT ||= 0.3; if (now - (c.bumpAt || 0) > 0.07) { c.bumpAt = now; c.hopT = 0.1; this.corner.drop(c, Math.min(3, step)); try { sfx.play('coin', { pitch: 0.62, volume: 0.35 }); } catch (e) {} } }
      } else {
        // ~0.6 s for any gain whatever the frame rate: at least 16 steps a second, more for big jumps
        c.acc = (c.acc || 0) + this._dtw * Math.max(16, diff * 1.8);
        const step = Math.min(diff, Math.floor(c.acc)); if (step > 0) { c.acc -= step; c.shown += step; if (now - (c.bumpAt || 0) > 0.09) { c.bumpAt = now; c.hopT = 0.12; if (!c.spinT) c.spinT = 0.3; } }
      }
      c.v.textContent = String(c.shown);
      if (c.shown === c.target) c.toll = false;
    }
    if (c.gainT > 0 && (c.gainT -= this._dtw) <= 0) c.gain = 0; // the corner shows "+N" meanwhile
  }
  // the level: a patch with a ring that fills up with XP, and goes all the way round before a new level starts it again
  _level(G) {
    if (!G?.hasLevels) G = null; const c = this.cLevel; c.full = !!G?.unspent; if (c.el.classList.contains('tb-hidden') === !!G) c.el.classList.toggle('tb-hidden', !G); if (!G) { c.of = null; return; }
    const now = G.level + G.part; if (c.of !== G || c.at > now) { c.of = G; c.at = now; c.xp = G.got; c.gain = 0; }
    if (G.got !== c.xp) { c.gain += G.got - c.xp; c.gainT = 1.2; c.xp = G.got; }
    if (c.at < now) { const to = Math.min(now, c.at + this._dtw * Math.max(0.9, (now - c.at) * 3)); if (Math.floor(to) > Math.floor(c.at)) c.hopT = 0.2; c.at = to; }
    c.shown = Math.min(G.level, Math.floor(c.at + 1e-6)); c.part = c.shown >= G.top ? 1 : c.at - c.shown; c.v.textContent = `Level ${c.shown}`; c.unit = ' XP'; if (c.gainT > 0 && (c.gainT -= this._dtw) <= 0) c.gain = 0;
  }
  update(dt) {
    const ctx = this.ctx; if (!ctx) return;
    this.lab?.update(); if (this._grid !== grid(true).key) { this._grid = grid(true).key; this.el.classList.toggle('narrow', narrow()); document.documentElement.style.setProperty('--hh-px', grid(true).px + 'px'); for (const c of this.el.querySelectorAll('.hh-pane')) c.pane?.again(); }
    this.t += dt; const now = wall(); this._dtw = Math.min(0.1, Math.max(0, now - (this._lastWall || now))); this._lastWall = now;
    const g = ctx.game || {}, pl = ctx.player, st = ctx.level?.settings || {};
    this.corner.hearts.style.display=g.recovery?'none':'';
    this.scopeLens.style.display=ctx.firstPerson?.scoped?'block':'none';
    const remaining=pl?.loadout?.reloadT||0;
    const reload=ctx.firstPerson?.active&&!ctx.borrow?.host&&remaining>0;
    this.reloadCue.style.display=reload?'block':'none';
    if(reload){
     const t=remaining.toFixed(1),size=clockSize(t,'Reloading');
     this.reload.draw(size.w,size.h,t,g=>clock(g,t,{label:'Reloading'}),'Reloading '+t+' s');
    }
    this.hostCard.update(ctx,this._glyphDirty);
    this.injury.style.display=g.wound>0&&!pl?.dead?'block':'none';
    if(g.wound>0){
      this.injury.style.boxShadow='inset 0 0 12vh 2vh rgba(249,34,57,'+(.79*Math.max(0,Math.min(100,ctx.level?.ext?.view?.tint??100))/100)+')';
      this.injury.style.opacity=String(.45+.55*Math.min(1,g.wound/2));
      this.warning.textContent='Take cover · '+Math.ceil(g.wound)+'s';
    }
    // hearts
    const max = Math.max(1, Math.min(10, g.maxHearts ?? 3)), cur = Math.max(0, Math.min(max, g.hearts ?? max));
    const kind = g.healthKind; if (kind?.points) this.corner.setPoints(kind.show, g.maxHealth, g.health, g.health <= kind.hit && g.maxHealth > kind.hit); else this.corner.setHearts(max, cur);
    this.damage.update(this._dtw); this.smallMap.update(this._dtw);
    // counters
    this._counter(this.cCoin, g.coins, true);
    const early = (id) => !!ctx.displays?.early(id);
    this._counter(this.cKey, g.keys, (g.keys ?? 0) > 0 || early('keys'));
    this._counter(this.cStar, g.stars, (g.stars ?? 0) > 0);
    this._counter(this.cLives, ctx.lives?.shown, !!ctx.lives?.limited && !ctx.kits?.mode?.showsLives);
    this._level(ctx.growth);
    this.last.init = true;
    this._ruleWidgets();
    this.corner.update(this.rc?.values(), this._dtw);
    this.gate.update(this._dtw);
    this._timer(g, st);
    // powerups (event-driven, verified against player.hasPowerup when available)
    for (const [id, s] of [...this.puState]) {
      s.grace -= dt;
      if (s.dur > 0) s.left -= dt;
      const has = typeof pl?.hasPowerup === 'function' ? pl.hasPowerup(id) : undefined;
      const gone = (has === false && s.grace <= 0) || (has === undefined && s.dur > 0 && s.left <= 0);
      if (gone) { s.el.classList.add('out'); const el = s.el; setTimeout(() => el.remove(), 260); this.puState.delete(id); continue; }
      const o = { color: s.color, left: s.dur > 0 ? Math.ceil(Math.max(0, s.left / s.dur) * 40) / 40 : -1, secs: s.dur > 0 ? String(Math.ceil(Math.max(0, s.left))) : '', blink: s.dur > 0 && s.left < 3 && s.left % 0.5 < 0.25 }, size = patchSize(o);
      s.sign.draw(size.w, size.h, JSON.stringify(o), (gg) => patch(gg, o, (c, x, y) => { const p = pic(s.ic, () => s.sign.pane.redraw(), '#ffffff'); if (p) c.drawImage(p, x - 9, y - 9.5, 18, 18); }), o.secs ? o.secs + 's' : '');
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
  // Level Settings > Systems & displays > Level clock: From the start = a stopwatch too. Hidden or resting clocks are the gate's work
  _timer(g, st) {
    const D = this.ctx.displays, hs = { timer: D?.state('clock') === 'off' ? 'off' : D?.early('clock') ? 'up' : 'auto' };
    const limit = +st.timeLimit || 0, mode = (globalThis.document?.documentElement?.dataset?.tbSpeedrun != null && hs.timer !== 'off' ? 'up' : null) || hs.timer; // W5a-FRONT: Settings > Game > Speedrun timer
    let show = false, txt = '', low = false, frac = -1;
    if (limit > 0 && (mode !== 'off' || limit - (g.time || 0) <= 10)) {
      const left = Math.max(0, limit - (g.time || 0)); show = true; txt = left < 60 ? fmtTime(left) : fmtClock(left); low = left < 10; frac = left / limit;
      const sec = Math.ceil(left);
      if (low && sec !== this._tickSec && left > 0 && !g.finished) { this._tickSec = sec; try { sfx.play('blip', { pitch: sec <= 3 ? 1.5 : 1.15, volume: 0.45 }); } catch (e) {} }
    } else if (g.time !== undefined && (mode === 'up' || (mode === 'auto' && timedGoals(st.objectives) && !this.ctx.objectives?.race && !document.querySelector('#ui .r2')))) { show = true; txt = fmtTime(g.time); }
    if (this.last.tShow !== show) { this.last.tShow = show; this.timer.classList.toggle('tb-hidden', !show); }
    if (!show) return;
    this.timer.classList.toggle('low', low); this.timer.classList.toggle('limit', frac >= 0); const o = { low, left: frac >= 0 ? Math.round(frac * 60) / 60 : -1 }, size = clockSize(txt);
    this.clock.draw(size.w, size.h, txt + low + o.left, (c) => clock(c, txt, o), txt);
  }
  // rule countdowns (timerShow) in the top-centre stack and rule counters ("Show on HUD") in the top-left counters row
  _ruleWidgets() {
    const R = this.ctx.rules; if (!R) return;
    if ((this._rwT = (this._rwT || 0) - this._dtw) > 0) return; this._rwT = 0.1;
    const live = new Set();
    for (const t of R.timers || []) {
      const k = t.name; live.add(k); let p = this.rt.get(k);
      if (!p) { p = new Sign('hz-rtimer'); this.rtimers.append(p.el); this.rt.set(k, p); }
      const label = t.label || (/^_|^timer\d*$/i.test(k) ? '' : titleCase(k)), txt = fmtClock(t.left), low = t.left <= 5, size = clockSize(txt, label);
      p.draw(size.w, size.h, label + '|' + txt + low, (g) => clock(g, txt, { label, low }), (label + ' ' + txt).trim());
      if (p.txt !== txt) { if (low && t.left > 0 && p.txt) this.bump(p.el); p.txt = txt; p.el.classList.toggle('low', low); }
    }
    for (const [k, p] of this.rt) if (!live.has(k)) { p.el.remove(); this.rt.delete(k); }
    const seen = new Set();
    let names = []; try { names = R.vars?.names?.() || []; } catch (e) {}
    for (const n of names) {
      const sp = R.vars.spec?.(n); const hu = sp?.hud; if (!hu) continue;
      const o = typeof hu === 'object' ? hu : {}; seen.add(n);
      let c = this.rc.get(n);
      if (!c) { c = this.corner.rule(); this.rcount.append(c.el); this.rc.set(n, c); }
      const label = o.label ?? sp.label ?? titleCase(n), ic = o.icon ?? sp.icon ?? '';
      if (c.label !== label) { c.label = label; c.i.textContent = label; }
      c.icv = ic;
      const mx = o.max ?? sp.max; const val = R.vars.get(n);
      const txt = Number.isFinite(+mx) && mx !== null ? `${val} / ${mx}` : String(val);
      if (c.txt !== txt) { if (c.txt !== undefined) { c.hopT = 0.12; c.spinT = 0.3; } c.txt = txt; c.b.textContent = txt; }
      const full = Number.isFinite(+mx) && mx !== null && val >= +mx; c.full = full;
    }
    for (const [k, c] of this.rc) if (!seen.has(k)) { c.el.remove(); this.rc.delete(k); }
  }
  // Lad's moves > Extras > Move tips (level.ext.player.coaching): 'off' = no "New move" badges, 'first' = each once per save
  // (per game when a game runs it), anything else = every play session
  _coachOk(name) {
    const pm = globalThis.document?.documentElement?.dataset?.tbMoveTips; const mode = pm === 'off' || pm === 'first' ? pm : pm === 'on' ? 'on' : movesetOf(this.ctx?.level).coaching; // W5a-FRONT: Settings > Game > Move tips overrides the level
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
    const how = MOVE_HOWTO[name] ? glyphSegs(MOVE_HOWTO[name]) : null, title = titleCase(name), keys = MOVE_KEYS[name] ? say(glyphSegs(MOVE_KEYS[name].replace(/\+/g, ' + '))) : null, picture = hasPicture(name) && !JUST_KEYS.has(name) ? name : '', size = moveSize(title, keys, picture);
    this.badge.draw(size.w, size.h, title + (how ? plain(how) : ''), (g) => move(g, title, keys, picture), 'New move ' + title + (how ? ' ' + plain(how) : ''));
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
    const f = Math.max(0, Math.min(1, left / max)), low = f < 0.3, secs = low ? String(Math.ceil(left)) : '', q = Math.round(f * 40) / 40;
    this.air.classList.toggle('low', low); this.breath.draw(AIR.w, AIR.h, q + '|' + secs, (g) => air(g, q, secs), secs);
    // follow the head on screen
    let docked = true;
    try {
      const cam = this.ctx.camera?.camera || this.ctx.camera; const p = pl.pos;
      if (cam?.isCamera && p) {
        this._v3 ??= new THREE.Vector3(); const G = grid(true); this._v3.set(p.x, p.y + 1.9, p.z).project(cam);
        const v = this._v3, W = innerWidth, H = innerHeight;
        if (v.z < 1 && Math.abs(v.x) < 0.85 && Math.abs(v.y) < 0.8) {
          const x = (v.x * 0.5 + 0.5) * W + 46, y = (-v.y * 0.5 + 0.5) * H - 10;
          this._ax = this._ax == null ? x : this._ax + (x - this._ax) * 0.35; this._ay = this._ay == null ? y : this._ay + (y - this._ay) * 0.35;
          this.air.style.transform = `translate(${snap(this._ax - 22, G.ox, true)}px, ${snap(this._ay - 22, G.oy, true)}px)`; docked = false;
        }
      }
    } catch (e) {}
    if (this.last.airDock !== docked) { this.last.airDock = docked; this.air.classList.toggle('dock', docked); if (docked) { this.air.style.transform = ''; this._ax = this._ay = null; } }
  }
  // ------------------------------------------------------------------ result cards (same look as the game front end, ui/game/*)
  // F2: the card is a pointer modal of src/input/uiStack.js (cursor free, Esc = onBack, the pointer comes back when it closes)
  _cardNav(card, buttons, { onBack, el, onSelect } = {}) {
    const keys = createKeyState(typeof window !== 'undefined' ? window : null);
    const nav = createMenuNav({ keys, id: 'hud-card' }), pad = padKeys((c, on) => keys.feed(c, on)); nav.open();
    const modal = openModal('hud-card', { pointer: true, block: true, el: el || card, back: () => onBack?.() });
    let sel = 0, raf = 0, lt = 0, alive = true;
    const paint = () => { buttons.forEach((b, i) => b.classList.toggle('sel', i === sel)); onSelect?.(sel); };
    buttons.forEach((b, i) => b.addEventListener('mouseenter', () => { if (sel !== i) { sel = i; paint(); try { sfx.play('blip', { volume: 0.5 }); } catch (e) {} } }));
    const loop = (t) => {
      if (!alive) return;
      const d = lt ? Math.min(0.1, (t - lt) / 1000) : 0; lt = t;
      if (modal.isTop) pad.poll(); else pad.reset(); const r = nav.update(d);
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
    const g = this.ctx?.game || {}, race = this.ctx?.objectives?.race, stars = p?.stars ?? g.stars ?? 0;
    const again = () => { this.hideWin(); this.handlers?.onRestart?.(); }; // the modal stack re-grabs the pointer as the card closes
    const leave = () => { this.hideWin(); this.handlers?.onExit?.(); };
    const items = [{ kind: 'time', text: fmtTime(p?.time ?? g.time ?? 0) }, { kind: 'coin', text: String(p?.coins ?? g.found ?? 0) }];
    if (stars) items.push({ kind: 'star', text: String(stars) });
    if (p?.score || p?.rival) items.push({ kind: 'score', text: p.rival ? `${p.score} : ${p.rival}` : String(p.score) });
    if (race?.finished) items.push({ kind: 'race', text: race.t.toFixed(2) + 's', note: 'race' });
    const label = (this.exitLabel || 'Back to editor').split(' \u00b7 ')[0].replace(/^./, (c) => c.toUpperCase());
    const b1 = h('button', { class: 'tb-act go hz-mi', onclick: again }, 'Play again'), b2 = h('button', { class: 'tb-act primary hz-mi', onclick: leave }, label);
    const card = h('div', { class: 'hud-wincard' }, h('div', { class: 'hh-text' }, ['Level Clear!', this.ctx?.level?.name, ...items.map((i) => i.text)].filter(Boolean).join(' ')), h('div', { class: 'hud-winbtns' }, b1, b2));
    this.winEl = h('div', { class: 'hud-win' }, card); this.el.append(this.winEl); this.el.classList.add('hz-dim');
    const win = this.winEl, r = this.result = new Result(card, { title: 'Level Clear!', name: String(this.ctx?.level?.name || ''), items, buttons: [{ el: b1, label: 'Play again' }, { el: b2, label }], hud: true }); r.show({ menu: true });
    items.forEach((_, i) => setTimeout(() => { if (this.winEl !== win) return; r.show({ items: i + 1 }); try { sfx.play('blip', { pitch: 1.1 + i * 0.1, volume: 0.5 }); } catch (e) {} }, 450 + i * 160));
    // keyboard and controller: up and down / confirm through MenuNav (one step per tap), R plays again (Backspace leaves play in App)
    this._winNav = this._cardNav(card, [b1, b2], { onBack: () => {}, el: this.winEl, onSelect: (sel) => r.show({ sel }) });
    const onKey = (e) => { if (!this.winEl || e.repeat) return; if (e.code === 'KeyR') { e.preventDefault(); e.stopImmediatePropagation(); again(); } };
    this._winKey = onKey; setTimeout(() => { if (this._winKey === onKey && this.winEl) addEventListener('keydown', onKey, true); }, 400);
  }
  hideWin() {
    this.winEl?.remove(); this.winEl = null; this.result?.close(); this.result = null; this._winNav?.stop(); this._winNav = null;
    if (this._winKey) { removeEventListener('keydown', this._winKey, true); this._winKey = null; }
    if (!this.loseEl) this.el.classList.remove('hz-dim');
  }
  // no buttons: it leaves by itself, or stays until the Game over screen takes its place
  showLose({ title = 'Game over', sub = '', stay = false } = {}) {
    this.hideLose();
    this.loseEl = h('div', { class: 'hud-lose' }, h('div', { class: 'hh-text ban' }, title), sub ? h('p', { class: 'hh-text' }, sub) : null);
    this.el.append(this.loseEl); this.el.classList.add('hz-dim'); this.lost = new Result(this.loseEl, { title, sub, lost: true, hud: true });
    try { sfx.play('die', { pitch: 0.8, volume: 0.6 }); } catch (e) {}
    if (!stay) this._loseT = setTimeout(() => this.hideLose(), 2400);
  }
  // the Game over screen. again: start the level over (null in a game, which goes on to its title)
  showGameOver({ reason, again, leave }) {
    this.hideLose(); this.hideWin();
    const label = again ? (this.exitLabel || 'Back to editor').split(' \u00b7 ')[0].replace(/^./, (c) => c.toUpperCase()) : 'Continue';
    const act = (fn) => () => { this.hideWin(); fn(); }, list = [...(again ? [['Try again', act(again)]] : []), [label, act(leave)]];
    const btns = list.map(([t, fn], i) => h('button', { class: 'tb-act hz-mi ' + (i ? 'primary' : 'go'), onclick: fn }, t));
    const card = h('div', { class: 'hud-wincard over' }, h('div', { class: 'hh-text' }, `Game over. ${OVER_WHY[reason]}.`), h('div', { class: 'hud-winbtns' }, btns));
    this.winEl = h('div', { class: 'hud-win' }, card); this.el.append(this.winEl); this.el.classList.add('hz-dim');
    const r = this.result = new Result(card, { title: 'Game over', name: OVER_WHY[reason], calm: true, buttons: btns.map((el, i) => ({ el, label: list[i][0] })), hud: true }); r.show({ menu: true });
    this._winNav = this._cardNav(card, btns, { onBack: () => {}, el: this.winEl, onSelect: (sel) => r.show({ sel }) });
  }
  // a new day (systems/sky.js): a short title that leaves by itself
  dayBanner(text) {
    this.dayEl?.remove(); const sign = new Sign('hud-day'), el = this.dayEl = sign.el; this._shout(sign, text, 'day', 2.2); this.el.append(el);
    setTimeout(() => { el.remove(); }, 2600);
  }
  hideLose() { clearTimeout(this._loseT); this.loseEl?.remove(); this.loseEl = null; this.lost?.close(); this.lost = null; if (!this.winEl) this.el.classList.remove('hz-dim'); }
}
