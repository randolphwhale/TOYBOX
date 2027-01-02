// Wave 1 Rules stream owns. The THEN side of rule cards: one function per action verb (core/constants RULE_ACTIONS + vocab EXTRA_ACTIONS).
// runAction(X, action, info) -> false only when the action could not happen in a way the rule should react to (take with too few
// items: the rule's otherwise runs). X is the runtime facade built by Rules.js:
//   { ctx, R, groups, vars, flags, inv, resolve(ref, info) -> Entity[], place(ref, info) -> {pos, yaw}|null, schedule(sec, fn), log(text, kind),
//     anim(entity, kind), caption(text, who, sec), time() }
// Targeted verbs first offer the verb to each entity: entity.onRuleAction(verb, args, ctx) === true means the part handled it
// (doors animate open, NPCs talk ...). Otherwise the generic behaviour below applies, so EVERY part can be wired without custom code.
import { memberOf } from '../core/party.js';
import { itemInfo } from '../systems/items/items.js';
import * as THREE from 'three';
import { POWERUPS } from '../play/powerups.js';
import { EFFECT_KINDS } from '../play/effects.js';
import { cutsceneUI } from '../ui/hud/cutscene.js';
import { npcHub } from '../systems/npc.js';
import { centreOf } from './zones.js';
import { ALL_ACTIONS, ACTION_UI_SPECS } from './vocab.js';
export { ACTION_UI_SPECS };
import { getWeapon } from '../systems/api.js';

const _v = new THREE.Vector3();
const num = (v, d) => (v !== '' && v != null && Number.isFinite(+v) ? +v : d);
const low = (s) => String(s ?? '').trim().toLowerCase();
const FX_SOUND_CAP = 6, FX_PARTICLE_CAP = 32;

// Offer a verb to an entity's own handler.
function offer(X, e, verb, a, info) {
  if (typeof e?.onRuleAction !== 'function') return false;
  try { return e.onRuleAction(verb, { ...a, payload: info?.payload, rule: info?.cr?.r?.id }, X.ctx) === true; } catch (err) { X.log(`${e.part?.type || 'part'} failed on "${verb}"`, 'error'); console.error('[rules] onRuleAction', err); return true; }
}
function forTargets(X, a, info, verb, fn) {
  const list = X.resolve(a.entity ?? a.group ?? a.target, info);
  let i = 0;
  for (const e of list) { if (!offer(X, e, verb, a, info)) fn(e, i); i++; }
  return list;
}
function known(X, a) { if (X.ctx.achievements?.get(a.achievement)) return true; X.log(a.achievement ? 'that achievement is gone' : 'no achievement chosen', 'warn'); return false; }
// Show / hide one entity with a capped amount of fx (a 40-block group pops once, not 40 times).
function setOn(X, e, on, i, a) {
  if (!e || e.alive === false || typeof e.setActive !== 'function') return false;
  const style = a?.fx ?? a?.style ?? 'poof';
  const quiet = style === 'instant' || style === false || style === 'none';
  const fx = !quiet && i < FX_SOUND_CAP;
  const changed = e.setActive(on, { fx });
  if (changed && !quiet && !fx && i < FX_PARTICLE_CAP) { try { X.ctx.particles?.burst?.('poof', centreOf(e, _v), { count: 8 }); } catch (err) {} }
  if (changed && on && !quiet) X.anim(e, style === 'poof' ? 'pop' : style);
  return changed;
}
function motionEach(X, a, info, verb, fn) {
  const list = X.resolve(a.entity ?? a.group ?? a.target, info); let n = 0;
  for (const e of list) {
    if (offer(X, e, verb, a, info)) { n++; continue; }
    const m = e.mover || X.ctx.motion?.get?.(e);
    if (m) { try { fn(m, e); n++; } catch (err) { console.error('[rules] mover', err); } }
  }
  if (!n && typeof (a.group ?? a.target) === 'string' && X.ctx.motion) {
    const g = a.group ?? a.target, M = X.ctx.motion;
    try { n = verb === 'motionStart' ? M.start(g) : verb === 'motionStop' ? M.stop(g) : verb === 'motionReverse' ? M.reverse(g) : verb === 'setSpeed' ? M.setSpeed(g, num(a.value, 1)) : 0; } catch (err) {}
  }
  if (!n && list.length) X.log(`${String(a.group ?? a.target)} has no motion to ${verb.replace('motion', '').toLowerCase()}`, 'warn');
  return n;
}
// Doors / gates / chests: own open()/close(), else poke their channel, else vanish (open) / appear (close).
function openClose(X, e, open, i, a) {
  if (open && typeof e.open === 'function') { try { e.open(X.ctx); return; } catch (err) {} }
  if (!open && typeof e.close === 'function') { try { e.close(X.ctx); return; } catch (err) {} }
  const pr = e.part?.props || {};
  const ch = pr.channel ?? pr.in ?? pr.input ?? pr.ch ?? e.channel;
  if (typeof e.onSignal === 'function' && typeof ch === 'string' && ch) { try { e.onSignal(ch, open, X.ctx); e.isOpen = open; return; } catch (err) {} }
  setOn(X, e, !open, i, a); e.isOpen = open;
}
// Items: special names map to the game state, the rest live in the rule inventory (collected parts count automatically).
export function itemKey(s) { const k = low(s).replace(/\s+/g, ' '); return k; }
const SPECIAL = { coin: 'coin', coins: 'coin', heart: 'heart', hearts: 'heart', key: 'key', keys: 'key', star: 'star', stars: 'star', spark: 'spark', sparks: 'spark', life: 'life', lives: 'life' }; // sparks: money in levels from before coins were the only one. Paid in coins, which no goal or bonus counts
const special = (X, k) => (SPECIAL[k] === 'life' && !X.ctx.lives?.limited ? undefined : SPECIAL[k]); // where lives are unlimited, "life" is an item like any other
const bagId = (s) => low(s).replace(/^rpg:/, '').replace(/[\s-]+/g, '_'); // things of the one bag (play/bag.js): 'Heart Tonic' is heart_tonic
export function haveItem(X, item) {
  const k = itemKey(item), g = X.ctx.game;
  switch (special(X, k)) {
    case 'coin': return g?.coins ?? 0;
    case 'heart': return g?.health ?? g?.hearts ?? 0; // what is on screen: hearts, or points
    case 'key': return g?.keys ?? 0;
    case 'star': return g?.stars ?? 0;
    case 'spark': return g?.coins ?? 0;
    case 'life': return X.ctx.lives.left;
  }
  if (k.startsWith('power:')) return X.ctx.player?.hasPowerup?.(k.slice(6)) ? 1 : 0;
  let n = X.inv.get(k) + (X.ctx.bag?.count(bagId(item)) || 0);
  if (!n && X.ctx.equipment?.has?.(String(item))) n = 1;
  return n;
}
const safeWeapon = (id) => { try { return !!getWeapon(String(id).trim()); } catch (err) { return false; } };
function give(X, item, n) {
  const k = itemKey(item), g = X.ctx.game, p = X.ctx.player;
  switch (special(X, k)) {
    case 'coin': g?.addCoins?.(n); return true;
    case 'heart': g?.heal?.(g.toHearts?.(n) ?? n); return true;
    case 'key': for (let i = 0; i < n; i++) g?.addKey?.(); return true;
    case 'star': for (let i = 0; i < n; i++) g?.addStar?.(); return true;
    case 'spark': g?.earnCoins?.(n, 'rule'); return true;
    case 'life': return X.ctx.lives.gain(n);
  }
  const pid = k.startsWith('power:') ? String(item).trim().slice(6) : POWERUPS[String(item).trim()] ? String(item).trim() : null;
  if (pid && POWERUPS[pid]) { try { return p?.givePowerup?.(pid) !== false; } catch (err) { return false; } }
  if (X.ctx.equipment?.give && !X.inv.get(k) && safeWeapon(item)) { try { if (X.ctx.equipment.give(String(item).trim(), null, { found: true })) return true; } catch (err) {} }
  if (X.ctx.bag && itemInfo(bagId(item))) { X.ctx.bag.add(bagId(item), n, { quiet: true }); return true; }
  X.inv.add(k, n); return true;
}
function take(X, item, n) {
  const k = itemKey(item), g = X.ctx.game;
  if (haveItem(X, item) < n) return false;
  switch (special(X, k)) {
    case 'coin': g?.addCoins?.(-n); return true;
    case 'heart': g?.damage?.(g.toHearts?.(n) ?? n); return true;
    case 'key': for (let i = 0; i < n; i++) g?.useKey?.(); return true;
    case 'star': if (g) g.stars = Math.max(0, g.stars - n); g?._emit?.('star', { stars: g.stars }); return true;
    case 'spark': return !!g?.spendCoins?.(n);
    case 'life': return X.ctx.lives.lose(n);
  }
  if (k.startsWith('power:')) { X.ctx.player?.removePowerup?.(k.slice(6)); return true; }
  if (X.ctx.bag?.take(bagId(item), n)) return true;
  if (X.inv.get(k) >= n) { X.inv.add(k, -n); return true; }
  try { X.ctx.equipment?.remove?.(String(item).trim()); } catch (err) {}
  return true;
}
const pretty = (item, n) => { const s = SPECIAL[itemKey(item)] === 'spark' ? 'coin' + (n > 1 ? 's' : '') : String(item ?? '').trim(); return (n > 1 ? n + ' x ' : '') + (s ? s.charAt(0).toUpperCase() + s.slice(1) : 'something'); };
function fanfare(X, sound) { const p = X.ctx.player; if (!p?.pos) return; try { X.ctx.audio?.play?.(sound, { pos: p.pos }); X.ctx.particles?.burst?.('sparkle', _v.set(p.pos.x, p.pos.y + 1.4, p.pos.z), { count: 14 }); } catch (err) {} }

// Linear dialogue tree -> npc hub script (choices shown; 'goto' followed for the first path). Full trees belong to the Story stream.
function dialogueScript(tree) {
  const nodes = Array.isArray(tree?.nodes) ? tree.nodes : Array.isArray(tree) ? tree : typeof tree === 'string' ? tree.split('|').map((say) => ({ say })) : [];
  const byId = new Map(nodes.map((n, i) => [n?.id ?? i, n])); const out = []; const seen = new Set();
  let n = nodes[0];
  while (n && out.length < 60 && !seen.has(n)) {
    seen.add(n);
    out.push({ text: String(n.say ?? n.text ?? ''), choices: (Array.isArray(n.choices) ? n.choices : []).map((c) => ({ label: String(c.label ?? '...'), ch: c.channel ?? null, reply: c.reply ?? null })) });
    n = n.goto != null ? byId.get(n.goto) : nodes[nodes.indexOf(n) + 1];
  }
  return out;
}

const GRAV = { low: 0.5, moon: 0.35, normal: 1, high: 1.45, heavy: 1.5, floaty: 0.4 };
const BEHAVIOURS = ['pace', 'chase', 'sleep', 'guard', 'flee', 'native', 'path', 'loop', 'circle', 'sentry', 'timed', 'hop'];

export const ACTIONS = {
  appear(X, a, info) { forTargets(X, a, info, 'appear', (e, i) => { setOn(X, e, true, i, a); if (+a.for > 0) X.schedule(+a.for, () => setOn(X, e, false, i, a)); }); },
  vanish(X, a, info) { forTargets(X, a, info, 'vanish', (e, i) => { setOn(X, e, false, i, a); if (+a.for > 0) X.schedule(+a.for, () => setOn(X, e, true, i, a)); }); },
  toggle(X, a, info) { forTargets(X, a, info, 'toggle', (e, i) => setOn(X, e, !!e.inactive, i, a)); },
  motionStart(X, a, info) { motionEach(X, a, info, 'motionStart', (m) => m.start()); },
  motionStop(X, a, info) { motionEach(X, a, info, 'motionStop', (m) => m.stop(a.atStop ? { atStop: true } : undefined)); },
  motionReverse(X, a, info) { motionEach(X, a, info, 'motionReverse', (m) => { m.reverse(); if (!m.playing) m.start(); }); },
  setSpeed(X, a, info) {
    const k = Math.max(0, num(a.value, 1));
    const list = X.resolve(a.entity ?? a.group ?? a.target, info);
    for (const e of list) { if (offer(X, e, 'setSpeed', a, info)) continue; const m = e.mover || X.ctx.motion?.get?.(e); if (m?.setSpeed) m.setSpeed(k); else e.timeScale = k; }
  },
  open(X, a, info) { forTargets(X, a, info, 'open', (e, i) => openClose(X, e, true, i, a)); },
  close(X, a, info) { forTargets(X, a, info, 'close', (e, i) => openClose(X, e, false, i, a)); },
  lock(X, a, info) { forTargets(X, a, info, 'lock', (e, i) => { e.locked = true; openClose(X, e, false, i, a); }); },
  unlock(X, a, info) { forTargets(X, a, info, 'unlock', (e, i) => { e.locked = false; openClose(X, e, true, i, a); }); },
  setChannel(X, a) { const on = !(a.value === false || a.value === 'off' || a.value === 0 || a.on === false); X.ctx.signals?.set?.(a.channel, on); },
  pulse(X, a) {
    const s = X.ctx.signals; if (!s) return; const sec = Math.max(0, num(a.value, 0.5));
    if (sec <= 0) { s.pulse(a.channel); return; }
    s.set(a.channel, true); const tok = (X.R._pulseTok[a.channel] = (X.R._pulseTok[a.channel] || 0) + 1);
    X.schedule(sec, () => { if (X.R._pulseTok[a.channel] === tok) s.set(a.channel, false); });
  },
  setVar(X, a) { X.vars.set(a.var ?? a.name ?? a.counter, num(a.value, 0)); },
  addVar(X, a) { X.vars.add(a.var ?? a.name ?? a.counter, num(a.value, 1)); },
  // game/achievements.js: the sticker pops up by itself
  giveAchievement(X, a) { if (known(X, a)) X.ctx.achievements.give(a.achievement); },
  addAchievement(X, a, info) { if (known(X, a)) X.ctx.achievements.add(a.achievement, num(a.value, 1), info); },
  spawn(X, a, info) {
    const type = a.part ?? a.type ?? a.value; if (!type || !X.ctx.registry?.getDef?.(type)) { X.log(`can't spawn "${type}" (no such part)`, 'warn'); return; }
    const n = Math.max(1, Math.min(50, num(a.n, 1) | 0));
    const pl = X.place(a.at ?? a.target ?? a.group ?? '@self', info) || X.place('@front', info); if (!pl) return;
    const r = n > 1 ? 0.7 + 0.35 * Math.sqrt(n) : 0;
    for (let i = 0; i < n; i++) {
      const ang = (i / n) * Math.PI * 2 + (pl.yaw || 0);
      const pos = [pl.pos.x + Math.sin(ang) * r, pl.pos.y + num(a.lift, 0.2), pl.pos.z + Math.cos(ang) * r];
      const props = { ...(a.props && typeof a.props === 'object' ? a.props : {}) }; if (a.as) props.$group = a.as;
      const e = X.ctx.spawn?.(type, { pos, yaw: ((pl.yaw || 0) * 180) / Math.PI, props, vel: a.pop ? [Math.sin(ang) * 2, 6, Math.cos(ang) * 2] : undefined });
      if (e && i < FX_SOUND_CAP) { try { X.ctx.particles?.burst?.('poof', _v.set(pos[0], pos[1] + 0.5, pos[2]), { count: 10 }); } catch (err) {} }
    }
    try { X.ctx.audio?.play?.('pickup', { pos: pl.pos }); } catch (err) {}
  },
  give(X, a) {
    const item = a.value ?? a.item ?? 'coin', n = Math.max(1, num(a.n ?? a.count, 1) | 0);
    if (give(X, item, n)) { const k = SPECIAL[itemKey(item)]; if (k !== 'coin') { fanfare(X, k === 'star' ? 'win' : 'oneup'); X.ctx.game?.toast?.('+ ' + pretty(item, n)); } }
  },
  take(X, a) {
    const item = a.value ?? a.item ?? 'coin', n = Math.max(1, num(a.n ?? a.count, 1) | 0);
    if (!take(X, item, n)) { X.log(`the hero has too few ${item} (${haveItem(X, item)} of ${n})`, 'cond'); return false; }
    try { X.ctx.audio?.play?.('whoosh', { pos: X.ctx.player?.pos }); } catch (err) {}
    X.ctx.game?.toast?.('- ' + pretty(item, n));
  },
  heal(X, a) { X.ctx.game?.heal?.(Math.max(1, num(a.value, 1))); fanfare(X, 'oneup'); },
  say(X, a, info) {
    const tree = a.dialogue != null ? X.ctx.level?.ext?.dialogues?.[a.dialogue] : null;
    const who = a.who ?? a.group ?? a.target;
    const speaker = who != null ? X.resolve(who, info).find((e) => e.alive !== false) : null;
    if (tree) {
      const name = speaker?.displayName || a.name || String(who ?? a.dialogue);
      // a named tree plays through the branching runner (conditions, choices, effects); the linear script is the fallback
      try { const hub = npcHub(X.ctx); if (typeof hub.playDialogue === 'function' && hub.playDialogue(a.dialogue, speaker || null, { name })) return; } catch (err) { console.error('[rules] dialogue tree', err); }
      const script = dialogueScript(tree);
      try { npcHub(X.ctx).openDialogue(speaker || null, script.length ? script : [{ text: '...', choices: [] }], { name }); return; } catch (err) { console.error('[rules] dialogue', err); }
    }
    const text = String(a.text ?? '').slice(0, 400); if (!text) return;
    const sec = Math.max(1.5, num(a.seconds ?? a.time, Math.min(7, 2 + text.length * 0.05)));
    if (speaker && typeof speaker.say === 'function') { speaker.say(text, sec); try { speaker.emote?.('note', 1); } catch (err) {} X.ctx.events?.emit?.('ruleSay', { text, who: speaker }); return; }
    X.caption(text, speaker?.displayName || (typeof who === 'string' && !who.startsWith('@') && !who.startsWith('#') ? who : ''), sec);
  },
  knack(X, a) { const n = String(a.value ?? a.name ?? a.move ?? '').trim(); if (n) X.ctx.player?.setMove?.(n, a.on !== false, { rule: true }); },
  // follow-ups and jump sizes (play/player/moveset.js); they last until the level restarts, a reset, or another rule
  // a change to the hero (play/effects.js). Without a time it stays, and giving it again adds to it; with one it runs out, and giving it again starts the time anew
  effect(X, a) {
    const id = String(a.effect ?? ''), secs = num(a.seconds, 0), v = num(a.value, 0), E = X.ctx.effects; if (!E || !EFFECT_KINDS[id]) return;
    if (secs > 0) E.set('rule:' + id + ':timed', [{ id, value: v }], { secs }); else E.add('rule:' + id, id, v);
  },
  party(X, a) { // someone joins, leaves or is played
    const C = X.ctx.crew, id = String(a.value ?? ''); if (!C) return; if (a.how === 'leave') C.leave(id); else if (a.how === 'play') C.be(id || 'me', true);
    else { const part = (X.ctx.level?.parts || []).find((p) => p?.type === 'party_member' && memberOf(p).id === id); if (part) C.join(memberOf(part, X.ctx.wardrobe?.rec?.outfits)); }
  },
  giveXp(X, a) { X.ctx.growth?.giveXp(Math.max(0, Math.round(num(a.n ?? a.value, 0))), 'rule'); },
  // 'all', 'chests', a number of metres around him, or the name of an area of Map Rooms
  revealMap(X, a) { const v = String(a.value ?? a.area ?? 'all'), Q = X.ctx.kits?.quest; if (Q && !/^(all|chests|\d+)$/.test(v)) Q.revealArea?.(v); else if (X.ctx.map) X.ctx.map.reveal(v); else Q?.revealArea?.(v); },
  startQuest(X, a) { X.ctx.quests?.start(String(a.value ?? a.quest ?? '')); },
  givePoints(X, a) { X.ctx.growth?.givePoints?.(num(a.value, 1), a.of === 'points:skill' ? 'skill' : 'stat'); },
  raiseStat(X, a) { X.ctx.growth?.raise?.(String(a.stat ?? '').replace('stat:', ''), num(a.value, 1)); },
  teachSkill(X, a) { const G = X.ctx.growth, s = G?.skillOf?.(String(a.value ?? '').replace('skill:', '')); if (s && G.learn(s.id, { gift: true })) X.ctx.game?.toast?.(`New skill: ${s.label}`); },
  effectOff(X, a) { const id = String(a.effect ?? ''); X.ctx.effects?.clear('rule:' + id); X.ctx.effects?.clear('rule:' + id + ':timed'); },
  // Lad's clothes (systems/wardrobe.js). value: 'hat:cap' or 'outfit:<id>'
  wear(X, a) { X.ctx.wardrobe?.putOn(String(a.value ?? ''), a.colours || null); },
  takeOff(X, a) { X.ctx.wardrobe?.takeOff(String(a.value ?? '')); },
  ownClothes(X, a) { X.ctx.wardrobe?.give(String(a.value ?? ''), { colours: a.colours || null, wear: !!a.wear }); },
  loseClothes(X, a) { X.ctx.wardrobe?.take(String(a.value ?? '')); },
  openWardrobe(X, a) { const pick = Array.isArray(a.outfits) ? a.outfits : []; X.ctx.wardrobe?.open({ pick, must: pick.length > 0 && a.must !== false }); },
  comboMove(X, a) { if (a.from && a.next) X.ctx.player?.setChain?.(String(a.from), String(a.next), a.on !== false); },
  jumpSize(X, a) { const h = num(a.h, 0), d = num(a.d, 0); X.ctx.player?.setJump?.(String(a.value ?? a.jump ?? 'jump'), h > 0 || d > 0 ? { ...(h > 0 ? { h } : {}), ...(d > 0 ? { d } : {}) } : null); },
  resetMoves(X) { X.ctx.player?.resetMoveset?.(); },
  askControlMode() {
    if (typeof document === 'undefined' || document.__qaStub) return;
    globalThis.window?.app?.openSettings?.({ params: { tab: 'controls' } });
  },
  toast(X, a) { X.ctx.game?.toast?.(String(a.text ?? a.value ?? '')); },
  playCutscene(X, a) {
    const name = a.value ?? a.name ?? a.cutscene; const ctx = X.ctx;
    if (typeof ctx.cutscenes?.play === 'function') { try { if (ctx.cutscenes.play(name) !== false) return; } catch (err) {} }
    const cs = ctx.level?.ext?.cutscenes?.[name];
    const shots = Array.isArray(cs?.shots) ? cs.shots : Array.isArray(cs) ? cs : (cs?.tracks || []).find((t) => Array.isArray(t?.shots))?.shots;
    if (shots?.length && ctx.director?.play) { ctx.director.play(shots, { title: cs?.title, subtitle: cs?.subtitle, ...(cs?.opts || {}) }); return; }
    ctx.events?.emit?.('playCutscene', { name });
    if (!cs) X.log(`there is no cutscene called "${name}"`, 'warn');
  },
  cameraHint(X, a, info) {
    const list = X.resolve(a.entity ?? a.group ?? a.target, info); const cam = X.ctx.camera; if (!list.length || !cam) return;
    const c = new THREE.Vector3(); for (const e of list) c.add(centreOf(e, _v)); c.multiplyScalar(1 / list.length);
    // Glance (camera.md 9.3): rate-limited, skipped when already on screen, cancelled by look / jump, optional freeze + letterbox
    if (typeof cam.glance === 'function') { try { cam.glance(list.length === 1 ? list[0] : [c.x, c.y, c.z], { seconds: num(a.value ?? a.seconds, 1.6), blend: num(a.blend, 0.4), freeze: !!a.freeze }); } catch (err) {} return; }
    if (typeof cam.hint !== 'function') return;
    let id = null; try { id = cam.hint({ mode: 'lookAt', target: [c.x, c.y, c.z], priority: 5, blend: 0.6, allowManual: true, source: 'rules' }); } catch (err) { return; }
    X.schedule(Math.max(0.3, num(a.value ?? a.seconds, 2)), () => { try { cam.clearHint?.(id); } catch (err) {} });
  },
  music(X, a) {
    const sfx = X.ctx.worldRef?.deps?.sfx; const v = low(a.value);
    try {
      if (v === 'silence' || v === 'off' || v === 'stop') sfx?.music?.(false);
      else if (v === 'on') sfx?.music?.(true);
      else if (v) sfx?.setMusicStyle?.(String(a.value));
    } catch (err) {}
    X.ctx.events?.emit?.('music', { theme: a.value, intensity: a.intensity ?? null });
  },
  sky(X, a) {
    const env = X.ctx.worldRef?.deps?.env, own = a.value === 'level';
    if (own || X.ctx.sky?.owns) X.ctx.clock?.holdSky?.(!own); // a running day would repaint the chosen sky every frame
    if (own) { try { env?.setLevelSky?.(X.ctx.settings, num(a.seconds, 2) <= 0); X.ctx.clock?._apply?.(); } catch (err) {} X.ctx.events?.emit?.('sky', { sky: X.ctx.settings?.sky }); return; }
    try { env?.setSky?.(String(a.value ?? 'day'), num(a.seconds, 2) <= 0); } catch (err) {} X.ctx.events?.emit?.('sky', { sky: a.value });
  },
  weather(X, a) { const w = X.ctx.weather; try { w?.set?.(String(a.value ?? 'clear'), { intensity: num(a.intensity, 1) }); } catch (err) {} },
  waterLevel(X, a, info) {
    const g = a.group ?? a.target, sec = Math.max(0, num(a.seconds ?? a.over ?? a.time, 3)), drain = a.do === 'drain' || low(a.value) === 'drain';
    const verb = drain ? 'drain' : 'waterLevel', args = { ...a, seconds: sec };
    const list = X.resolve(a.entity ?? g, info);
    // water bodies handle their own levels (a false return just means "already there"); only plain parts fall back to ctx.water
    let handled = list.length > 0;
    for (const e of list) if (!offer(X, e, verb, args, info) && typeof e.onRuleAction !== 'function') handled = false;
    if (!handled) {
      const W = X.ctx.water, name = typeof g === 'string' ? g : null;
      try {
        if (typeof W?.action === 'function') W.action({ ...args, do: verb, group: name });
        else if (drain) W?.drain?.(name, sec); else W?.setLevel?.(name, a.value, sec);
      } catch (err) { console.error('[rules] water', err); }
    }
    try { X.ctx.audio?.play?.('splash', { pos: list[0]?.pos }); } catch (err) {}
  },
  drain(X, a, info) { ACTIONS.waterLevel(X, { ...a, do: 'drain' }, info); },
  teleport(X, a, info) {
    const dest = X.place(a.to ?? a.at ?? a.target ?? a.group, info); if (!dest) { X.log('teleport has nowhere to go', 'warn'); return; }
    const who = a.who ?? 'hero', ctx = X.ctx;
    const list = who === 'hero' || who === '@hero' ? [ctx.player].filter(Boolean) : X.resolve(who, info);
    list.forEach((e, i) => {
      if (e !== ctx.player && offer(X, e, 'teleport', a, info)) return;
      const off = i ? new THREE.Vector3(Math.sin(i * 2.4) * 1.2, 0, Math.cos(i * 2.4) * 1.2) : new THREE.Vector3();
      const to = dest.pos.clone().add(off); to.y += 0.05;
      try { ctx.particles?.burst?.('sparkle', _v.set(e.pos.x, e.pos.y + 1, e.pos.z), { count: 18 }); } catch (err) {}
      if (e === ctx.player && typeof e.teleport === 'function') e.teleport(to, dest.yaw ?? e.yaw);
      else if (typeof e.setPose === 'function') { e.setPose(to, dest.yaw ?? e.yaw); if (e.body?.vel) e.body.vel.set(0, 0, 0); }
      try { ctx.particles?.burst?.('sparkle', _v.set(to.x, to.y + 1, to.z), { count: 18 }); ctx.audio?.play?.('whoosh', { pos: to }); } catch (err) {}
    });
  },
  checkpoint(X, a, info) {
    const ref = a.at ?? a.target ?? a.group; const pl = ref != null ? X.place(ref, info) : null; const p = X.ctx.player;
    const pos = pl?.pos ?? p?.pos; if (!pos) return;
    const ok = X.ctx.game?.setCheckpoint?.(pos.clone ? pos.clone() : pos, pl?.yaw ?? p?.yaw ?? 0);
    if (ok !== false) { try { X.ctx.audio?.play?.('checkpoint', { pos }); X.ctx.particles?.burst?.('sparkle', _v.set(pos.x, pos.y + 1.2, pos.z), { count: 16, color: 0xffd23f }); } catch (err) {} X.ctx.game?.toast?.('Checkpoint!'); }
  },
  hurt(X, a, info) {
    const ko = a.value === 'ko' || a.value === 'knockout' || !!a.ko; const n = Math.max(1, num(a.value, 1));
    const ref = a.entity ?? a.group ?? a.target ?? a.who;
    const list = ref == null || ref === 'hero' || ref === '@hero' ? [X.ctx.player].filter(Boolean) : X.resolve(ref, info);
    for (const e of list) {
      if (e === X.ctx.player) { try { if (ko) e.kill?.('rule'); else e.hurt?.(n, { from: null, knockback: false }); } catch (err) {} continue; }
      if (offer(X, e, 'hurt', a, info)) continue;
      const hit = { kind: ko ? 'crush' : 'rule', damage: ko ? 999 : n, from: null, pos: e.pos?.clone?.() };
      if (typeof e.onHit === 'function') { try { e.onHit(hit, X.ctx); } catch (err) {} }
      else if (typeof e.breakApart === 'function') e.breakApart(X.ctx);
      else if (ko) X.ctx.despawn?.(e);
    }
  },
  win(X) { X.ctx.game?.win?.({ force: true }); },
  lose(X, a) {
    if (a.text) X.caption(String(a.text), '', 2.5);
    const p = X.ctx.player; try { p?.kill?.('rule'); } catch (err) {}
    X.ctx.events?.emit?.('ruleLose', { text: a.text ?? null });
  },
  setGameFlag(X, a) {
    let f = a.flag, v = true;
    if (f == null) { f = a.value; } else if (a.value === false || a.value === 'off' || a.value === 'forget') v = false;
    if (f == null || f === '') return; X.flags.set(f, v);
  },
  startBattle(X, a, info) {
    const list = X.resolve(a.entity ?? a.group ?? a.target, info);
    for (const e of list) if (offer(X, e, 'startBattle', a, info)) return;
    const spec = { trainer: a.value ?? a.trainer ?? null, species: a.species ?? null, entity: list[0] || null };
    if (typeof X.ctx.battle?.start === 'function') { try { X.ctx.battle.start(spec); return; } catch (err) { console.error(err); } }
    X.ctx.events?.emit?.('startBattle', spec); X.log('battle kit not loaded: startBattle sent as an event', 'warn');
  },
  startRace(X, a) {
    const spec = { race: a.value ?? null };
    // Loading the action installs the kart kit even in a level with
    // just a legacy circuit gate. An idle kit without a grid declines.
    // Legacy starts return void, and a live countdown owns repeat taps.
    const tried = new Set();
    for (const controller of [X.ctx.race, X.ctx.racing, X.ctx.kart]) {
      if (typeof controller?.start !== 'function' || tried.has(controller)) continue;
      tried.add(controller);
      if (controller.busy) return;
      try { if (controller.start(spec.race) !== false) return; }
      catch (err) { X.log?.('Race start failed: ' + err.message, 'warn'); }
    }
    X.ctx.events?.emit?.('startRace', spec);
  },
  setBehaviour(X, a, info) {
    const mode = low(a.value) || 'native';
    forTargets(X, a, info, 'setBehaviour', (e) => {
      if (typeof e.setBehaviour === 'function') { try { e.setBehaviour(mode, a); return; } catch (err) {} }
      e.ruleBehaviour = mode;
      if (mode === 'sleep') { e._ruleTS = e._ruleTS ?? e.timeScale ?? 1; e.timeScale = 0; }
      else { if (e._ruleTS != null) { e.timeScale = e._ruleTS; e._ruleTS = null; } if (mode === 'chase') { e.forceAggro = true; e.aggro = true; } if (mode === 'flee') e.fleeing = true; }
      if (!BEHAVIOURS.includes(mode)) X.log(`unknown behaviour "${mode}"`, 'warn');
    });
  },
  setProp(X, a, info) {
    const key = a.key ?? a.prop; if (!key || String(key).startsWith('$')) return;
    const list = X.resolve(a.entity ?? a.group ?? a.target, info);
    for (const e of list) {
      if (offer(X, e, 'setProp', a, info) || !e.part) continue;
      e.part.props = e.part.props || {}; e.part.props[key] = a.value;
      let done = false; try { done = e.onPropChange?.(key, a.value, X.ctx) === true; } catch (err) {}
      if (done || a.rebuild === false || e.isActor || e === X.ctx.player) continue;
      X.R._replace(e);
    }
  },
  shake(X, a) { const big = low(a.value) === 'lot' || low(a.value) === 'big' || num(a.value, 0) > 0.3; try { X.ctx.camera?.shake?.(big ? 0.4 : 0.15, big ? 520 : 220); } catch (err) {} },
  sound(X, a, info) { const at = a.group || a.target ? X.resolve(a.group ?? a.target, info)[0]?.pos : X.ctx.player?.pos; try { X.ctx.audio?.play?.(String(a.value ?? 'chime'), { pos: at }); } catch (err) {} },
  timerShow(X, a) { X.R.startTimer({ name: a.name || a.text || 'Countdown', seconds: num(a.value ?? a.seconds, 30), run: a.run ?? null, label: a.text ?? a.name ?? '' }); },
  timerStop(X, a) { X.R.stopTimer(a.name ?? null); },
  objective(X, a) {
    const O = X.ctx.objectives;
    if (a.id != null && O?.list) {
      const i = typeof a.id === 'number' ? a.id : O.list.findIndex((o) => o.label === a.id || o.type === a.id || o.tag === a.id);
      const ob = O.list[i]; if (ob) { ob.n = ob.count; try { O._complete?.(ob, i); } catch (err) {} return; }
    }
    const text = String(a.text ?? a.value ?? ''); if (!text) return;
    const ui = cutsceneUI(); try { ui.banner(text, 'New goal', 0xffd23f, 3); } catch (err) {}
    if (!ui.mounted) X.ctx.game?.toast?.(text);
    X.ctx.events?.emit?.('ruleObjective', { text });
  },
  gravity(X, a) {
    const w = X.ctx.worldRef; if (!w) return; const v = GRAV[low(a.value)] ?? num(a.value, 1);
    if (low(a.value) === 'flipped') X.log('flipped gravity is not supported; using low gravity', 'warn');
    w.gravityScale = Math.max(0.2, Math.min(1.5, low(a.value) === 'flipped' ? 0.5 : v));
  },
  stopRule(X, a) { X.R.setEnabled(a.rule ?? a.value, false); },
  runRule(X, a, info) { X.R.runRule(a.rule ?? a.value, info?.payload); },
};

// Wave 3 (CONTRACTS3 18): kits add rule actions through this (idempotent; the first implementation wins). fn(X, action, info)
// W4K (CONTRACTS3 22): optional ui = { label?: 'add VALUE points for TEAM' (UPPERCASE words = slot keys), fam?: 'Rules panel family',
//   slots: [{ key, type: 'number' | 'int' | 'seconds' | 'select' | 'text' | 'counter' | 'group', options?: [[value, label]] | [value],
//   default?, ph?, none? }] }. The Rules panel builds the action's sentence and typed chips from it (else one generic `value` text slot).
export function registerAction(id, fn, ui = null) {
  if (!id || typeof fn !== 'function') return false;
  if (!ALL_ACTIONS.includes(id)) ALL_ACTIONS.push(id);
  if (!ACTIONS[id]) ACTIONS[id] = fn;
  if (ui && typeof ui === 'object' && !ACTION_UI_SPECS[id]) ACTION_UI_SPECS[id] = ui;
  return true;
}
// Systems & displays: a rule wins over the maker's list until 'back' or a restart
registerAction('dying', (X, a) => { X.ctx.lives?.free(a.value !== 'back'); X.log(a.value === 'back' ? 'dying costs what the level says' : 'dying costs nothing'); });
registerAction('display', (X, a) => {
  const on = a.value === 'back' ? null : a.value !== 'hide' && a.value !== false;
  if (!X.ctx.displays?.set?.(a.display, on)) X.log(`no display called "${a.display}"`, 'warn');
});
// Time: with a Calendar or with the level's own Sky settings (systems/sky.js). VALUE wording: editor/panels/rulesPanel.js.
const timeRule = (id, fn) => registerAction(id, (X, a) => {
  const sky = X.ctx.sky, cal = X.ctx.clock?.calendar;
  if (cal?.source === 'computer' && !['daySet', 'daysAdd'].includes(id)) X.log('Computer time cannot be changed by rules', 'warn');
  else if (!sky || fn(sky, a, cal) === false) X.log('This level has no time that a rule can change: see Sky settings', 'warn');
});
timeRule('calendarDate', (s, a, cal) => cal?.setDate(a.value) ?? false);
timeRule('calendarSeason', (s, a, cal) => cal?.setSeason(a.value) ?? false);
timeRule('calendarAdvance', (s, a, cal) => (+a.value < 0 && cal ? cal.advance(a.value) : s.advance(a.value)));
timeRule('calendarHour', (s, a) => s.setHour(a.value));
timeRule('timeSkip', (s, a) => s.skipTo(a.value ?? 'night'));
timeRule('timeRun', (s, a) => s.run(a.value !== 'off' && a.value !== false));
timeRule('dayNext', (s, a) => s.nextDay(a.value ?? 1));
timeRule('daySet', (s, a) => s.setDay(a.value));
timeRule('daysAdd', (s, a) => s.addDays(a.value));
export function runAction(X, a, info) {
  const fn = ACTIONS[a?.do];
  if (!fn) { X.log(`unknown action "${a?.do}"`, 'warn'); return true; }
  return fn(X, a, info) !== false;
}
