import {balance} from './Balance.js';
import {threads} from './Threads.js';
import {bringSystems,areaParts,currentRoom,switchRoom,room} from './Areas.js';
import { projectTrack } from '../audio/musicEngine.js';
// Wave 1 Game-core stream (V1-09). Plays a GameProject (CONTRACTS3.md section 7):
//   boot -> title -> file select -> (story intro) -> hub / start / world map -> levels (App.travel) -> level-clear card -> ... -> credits -> title.
//
// new GameRunner(app, game, opts = {})   app: the App (travel, showBackdrop, restartPlay, world); game: GameProject (validated here)
//   opts: { slot?, onExit?(), skipTitle?: bool (Play-from-here), from?: levelId (start there), unlockAll?: bool (test save) }
//   runner.boot()               title screen over a slowly circling view of titleScreen.bg (or the first level)
//   runner.fileSelect()         save-slot picker (straight to start when saveSlots is 0: arcade, nothing saved)
//   runner.start(slot, {fresh}) load / create the save, play the intro pages of a new file, then continue (save.at -> start -> map)
//   runner.travelTo(target, o)  target: levelId | 'game:<levelId>#<entrance>'; o: {from: {pos:[x,y,z], yaw}} (return spot in a hub).
//                               false (with a toast) when the level is locked or missing. Goes through App.travel.
//   runner.levelCleared(result) result: { levelId, stars, time, coins }: updates the save, shows LevelClear, applies unlocks
//   runner.isUnlocked(id) -> bool (level or world id)
//   runner.credits()            outro pages, credits roll, back to the title
//   runner.exit()               save and leave the game (App -> editor)
//   runner.dispose()
//   runner.save                 the ctx.save api (GameSave.createSaveApi); App passes it to every World as deps.save
// + W5a: doorInfo(id) also gives starList [{pid, label ('???' while a hidden star is missing), got}], kinds [{kind, label, icon, color,
//   got, max}], blurb, medals, best, skipped (I3 / I4 / I5); kindTotals() -> {kind: n}; assist (I6): assistOffer(), assistOn(),
//   setAssist(on), canSkip(levelId?), skipLevel(levelId?) (pause card "Helping Hand: skip this level"); a resumed file is reconciled
//   with game.rev (unknown $pids dropped, reconcileSave)
// + runner.showMap(focus?), runner.quitToTitle(), runner.leaveLevel() (pause menu / Tab), runner.exitLabel() (pause menu text),
//   runner.levelExists(id), runner.levelFor(id) (play-ready level JSON), runner.doorInfo(id) -> {name, unlocked, reason, cleared, stars,
//   starsMax, color}, runner.attachWorld(world) (App calls it after every World build / restart), runner.tick(dt) (play time),
//   runner.phase ('title'|'files'|'story'|'map'|'play'|'clear'|'out' (lives ran out)|'credits'|'off'), runner.menuOpen (a front-end screen has the keys).
// In a level: every part with props.$pid is persistent. Collected / defeated ones are marked got in the save the moment it happens;
// next time collectibles come back as see-through ghosts (still collectable, worth nothing new) and other parts stay gone.
// ctx.gameInfo = { runner, game, levelId, worldId, isHub } is set on the World's ctx; kits read game.systems through it.
// parseLinkTarget(str) -> { levelId, entrance } | null   'game:<levelId>#<entrance>' (entrance optional; matches an entry_point's name).
import * as THREE from 'three';
import { raceOptions } from './RaceOptions.js';
import { createSaveApi, emptySave, listSaves, deleteSave, copySave, fmtPlaytime } from './GameSave.js';
import { validateGame, getLevel, levelStats, worldOf, isHub, isUnlocked as gpUnlocked, lockReason, startTarget, nextLevel, finaleLevel, completion,
  gameTotals, allLevelIds, levelIds, STAR_TYPES, ENTRY_TYPE, kindOf, setDefLookup, gotByKind, collectibleOf, reconcileSave } from './GameProject.js';
import { registry } from '../registry.js';
import { openTitleScreen } from '../ui/game/TitleScreen.js';
import { openFileSelect } from '../ui/game/FileSelect.js';
import { openWorldMap } from '../ui/game/WorldMap.js';
import { openLevelClear } from '../ui/game/LevelClear.js';
import { openCredits } from '../ui/game/Credits.js';
import { openStoryCard } from '../ui/game/StoryCard.js';
import { sfx } from '../audio/Sfx.js';

export function parseLinkTarget(str) {
  const m = /^game:([^#\s]+)(?:#(.+))?$/.exec(String(str || '').trim());
  return m ? { levelId: m[1], entrance: m[2] || null } : null;
}
const clone = (o) => { try { return structuredClone(o); } catch (e) { return JSON.parse(JSON.stringify(o)); } };
const ago = (t) => { if (!t) return ''; const s = Math.max(0, (Date.now() - t) / 1000); return s < 90 ? 'Saved just now' : s < 5400 ? `Saved ${Math.round(s / 60)} min ago` : s < 129600 ? `Saved ${Math.round(s / 3600)} h ago` : `Saved ${Math.round(s / 86400)} days ago`; }; // determinism-ok: save metadata
const GHOST_KEY = '__tbGhost';

export class GameRunner {
  constructor(app, game, opts = {}) {
    const v = validateGame(game); this.game = v.game; this.errors = v.errors;
    this.app = app; this.opts = opts; this.disposed = false;
    this.save = createSaveApi({ data: emptySave() }); // inactive until a file is picked
    this.slot = null; this.phase = 'off'; this.screen = null; this.cur = null; this.ret = null; this.run = null; this._offs = [];
    this._levels = new Map(); this._pending = null;
    setDefLookup((t) => registry.getDef(t)); // W5a I3: def.collectible defaults for typed collectibles
  }
  get menuOpen() { return !!this.screen?.open; }
  // ------------------------------------------------------------------ level data
  levelExists(id) { return !!id && !!this.game.levels[id]; }
  // play-ready level: game-wide dialogues / cutscenes merged into ext, auto $pid on star parts that lack one (stable: part order)
  levelFor(id) {
    if (!this.levelExists(id)) return null;
    let lvl = this._levels.get(id);
    if (!lvl) {
      lvl = getLevel(this.game, id); if (!lvl) return null;
      // Kits install before attachWorld and need a stable identity even for levels with the same display name.
      lvl.id = id;
      areaParts(lvl).forEach((p, i) => { if (STAR_TYPES.includes(p.type) && (p.props?.$pid == null || p.props.$pid === '')) { p.props = p.props || {}; p.props.$pid = 'auto' + i; } });
      const st = this.game.story || {};
      if (Object.keys(st.dialogues || {}).length || Object.keys(st.cutscenes || {}).length) {
        lvl.ext = lvl.ext || { v: 3, rules: [], vars: {}, dialogues: {}, cutscenes: {}, camera: {}, kart: {}, battle: {}, home: {} };
        lvl.ext.dialogues = { ...(st.dialogues || {}), ...(lvl.ext.dialogues || {}) };
        lvl.ext.cutscenes = { ...(st.cutscenes || {}), ...(lvl.ext.cutscenes || {}) };
      }
      this._levels.set(id, lvl);
    }
    return clone(lvl);
  }
  statsFor(id) {
    const s = levelStats(this.game, id); if (!s) return null;
    // auto pids on stars are part of the totals too
    const lvl = this._levels.get(id) || (this.levelFor(id), this._levels.get(id));
    const stars = lvl ? areaParts(lvl).filter((p) => STAR_TYPES.includes(p.type)).map((p) => String(p.props.$pid)) : s.stars;
    const pids = lvl ? areaParts(lvl).filter((p) => p.props?.$pid != null && p.props.$pid !== '').map((p) => String(p.props.$pid)) : s.pids;
    return { ...s, stars, pids, starsMax: (isHub(this.game, id) ? 0 : 1) + stars.length };
  }
  isUnlocked(id) { return this.opts.unlockAll ? this.levelExists(id) || !!this.game.worlds.find((w) => w.id === id) : gpUnlocked(this.game, this.save.data, id); }
  lockText(id) { return this.isUnlocked(id) ? '' : lockReason(this.game, this.save.data, id); }
  worldColor(id) { return worldOf(this.game, id)?.color ?? 0x9b6bff; }
  levelName(id) { return this.game.levels[id]?.name || id; }
  doorInfo(id) {
    const s = this.statsFor(id) || { starsMax: 1 }; const unlocked = this.isUnlocked(id); const e = this.game.levels[id] || {};
    // W5a I4: named stars (a hidden star not found yet shows as '???'); I5: blurb + medals; I3: typed collectibles of the level
    const starList = (s.starList || []).map((x) => { const got = this.save.isGot(id, x.pid); return { pid: x.pid, label: got || !x.hidden ? x.label || 'Star' : '???', got }; });
    const kinds = Object.entries(s.kinds || {}).map(([k, pids]) => { const c = collectibleOf(this.game, k); return { kind: k, label: c.label, icon: c.icon, color: c.color, got: this.save.gotBy ? this.save.gotBy(k, id) : 0, max: pids.length }; });
    return { name: this.levelName(id), unlocked, reason: unlocked ? '' : this.lockText(id), cleared: this.save.isCleared(id), stars: this.save.stars(id), starsMax: s.starsMax, color: this.worldColor(id), hub: isHub(this.game, id),
      starList, kinds, blurb: e.blurb || '', medals: e.medals || null, best: this.save.best(id)?.time ?? null, skipped: !!this.save.isSkipped?.(id) };
  }
  // W5a I3: { kind: n } over the whole file (pause card, file select)
  kindTotals() { return gotByKind(this.save.data); }
  // W5a I6 assist ("Helping Hand"): offered by game.options.assist, switched on per save (Settings: setAssist), off by default
  assistOffer() { return this.game.options.assist || null; }
  assistOn() { return !!(this.game.options.assist && this.save.assistOn?.()); }
  setAssist(on) { const v = this.save.setAssist?.(on); if (this.save.active) this.save.commit(); return v; }
  canSkip(id = this.cur?.levelId) { const a = this.game.options.assist; return !!(id && a?.skipAfter && this.assistOn() && !isHub(this.game, id) && !this.save.isCleared(id) && this.save.fails(id) >= a.skipAfter); }
  skipLevel(id = this.cur?.levelId) {
    if (!this.canSkip(id)) return false;
    this.save.skip(id); this.recount(id); if (this.save.active) this.save.commit();
    try { this.app?.world?.ctx?.game?.toast?.('Skipped with a Helping Hand: come back for its stars any time'); } catch (e) {}
    this.leaveLevel(); return true;
  }
  starsGot(id) { const s = this.statsFor(id); return s ? s.stars.filter((p) => this.save.isGot(id, p)).length : 0; }
  recount(id) { return this.save.setStars(id, (this.save.isCleared(id) && !isHub(this.game, id) ? 1 : 0) + this.starsGot(id)); }
  // ------------------------------------------------------------------ screens
  _close(nextPhase) {
    try { this.screen?.close(); } catch (e) {}
    this.screen = null;
    if (nextPhase !== 'clear') this._releaseClear();
  }
  // open a screen; its opener may finish synchronously (no DOM: node tests) and move on to another phase, which then wins
  _show(phase, open) { this._close(phase); this.phase = phase; const tok = (this._tok = (this._tok || 0) + 1); const sc = open(); if (this._tok === tok) this.screen = sc; else { try { sc?.close?.(); } catch (e) {} } }
  _music() { const m = this.game.titleScreen?.music; if (m) { try { sfx.setMusicStyle?.(projectTrack(this.game,m)); } catch (e) {} } }
  _backdrop(levelId) {
    const id = levelId && this.levelExists(levelId) ? levelId : this.game.titleScreen?.bg || this.game.worlds[0]?.hub || levelIds(this.game)[0];
    try { this.app?.showBackdrop?.(id ? this.levelFor(id) : null); } catch (e) { console.error('[game backdrop]', e); }
  }
  boot() {
    if (this.disposed) return;
    if (this.opts.skipTitle) { this.opts.skipTitle = false; this.start(this.opts.slot ?? 0, { test: true }); return; }
    this.cur = null; this.ret = null; this._backdrop(null); this._music();
    const saves = this.game.saveSlots ? listSaves(this.game.id, this.game.saveSlots) : [];
    const lastSlot = saves.reduce((b, s, i) => (s && (b < 0 || s.savedAt > saves[b].savedAt) ? i : b), -1);
    this._show('title', () => openTitleScreen({
      game: this.game, canContinue: lastSlot >= 0, skipPress: this._titleSeen,
      onContinue: () => this.start(lastSlot),
      onPlay: () => this.fileSelect(),
      onCredits: () => this.credits({ fromTitle: true }),
      onQuit: () => this.exit(),
    }));
    this._titleSeen = true;
  }
  slotSummaries() {
    const n = this.game.saveSlots || 0; const t = gameTotals(this.game);
    return listSaves(this.game.id, n).map((d) => {
      if (!d) return null;
      const lvl = d.at?.level; const w = lvl ? worldOf(this.game, lvl) : null;
      const where = w ? (w.hub === lvl ? w.name : `${w.name}: ${this.levelName(lvl)}`) : this.game.worlds[0]?.name || 'Adventure';
      const kinds = Object.entries(gotByKind(d)).filter(([, n]) => n > 0).map(([k, n]) => { const c = collectibleOf(this.game, k); return { label: c.label, icon: c.icon, n }; }); // W5a I3
      return { where, stars: Object.values(d.stars).reduce((a, x) => a + (+x || 0), 0), starsMax: t.starsMax, playtime: fmtPlaytime(d.playtime), percent: completion(this.game, d) * 100, finished: !!d.finished, savedAgo: ago(d.savedAt), kinds };
    });
  }
  fileSelect() {
    if (this.disposed) return;
    if (!this.game.saveSlots) { this.start(0, { arcade: true }); return; }
    this._show('files', () => openFileSelect({
      game: this.game, slots: this.slotSummaries(), initial: this.slot ?? 0,
      reload: () => this.slotSummaries(),
      onPick: (slot, fresh) => this.start(slot, { fresh }),
      onCopy: (a, b) => copySave(this.game.id, a, b),
      onErase: (s) => deleteSave(this.game.id, s),
      onBack: () => this.boot(),
    }));
  }
  start(slot = 0, o = {}) {
    if (this.disposed) return;
    this.slot = slot | 0;
    const persist = !o.arcade && !o.test && this.game.saveSlots > 0;
    this.save = persist ? createSaveApi({ gameId: this.game.id, slot: this.slot }) : createSaveApi({ data: emptySave() });
    const fresh = persist ? !this.save.data.created : true;
    if (!fresh) reconcileSave(this.game, this.save.data); // W5a: a release that changed $pids (game.rev) drops the unknown ones
    if (persist && fresh) { this.save.data.created = Date.now(); this.save.commit(); } // determinism-ok: save metadata
    const go = () => this.continueGame();
    const intro = this.game.story?.intro || [];
    if (fresh && intro.length && !o.test) this._show('story', () => openStoryCard({ pages: intro, color: this.game.titleScreen?.color, onDone: () => go() }));
    else go();
  }
  continueGame() {
    const at = this.save.data.at;
    if (this.opts.from && this.levelExists(this.opts.from)) { const f = this.opts.from; this.opts.from = null; if (this.travelTo('game:' + f, { force: true })) return; }
    if (at && this.levelExists(at.level) && this.isUnlocked(at.level)) { if (this.travelTo('game:' + at.level + (at.entrance ? '#' + at.entrance : ''))) return; }
    if (raceOptions(this.game,this.save)) { this.showMap(); return; }
    const w0 = this.game.worlds[0];
    if (!this.game.start && w0 && !w0.hub && (w0.select === 'map' || w0.select === 'list')) { this.showMap(); return; }
    const t = startTarget(this.game);
    if (!t || !this.travelTo(t, { force: true })) this.showMap();
  }
  showMap(focus = null) {
    if (this.disposed) return;
    this._commitRun();
    this.cur = null; this.ret = null; this._backdrop(null);
    const worlds = this.game.worlds.map((w) => ({
      id: w.id, name: w.name, color: w.color, unlocked: this.isUnlocked(w.id), lockText: this.lockText(w.id), style: w.map?.style,
      nodes: [...(w.hub ? [w.hub] : []), ...w.levels].map((id) => {
        const s = this.statsFor(id) || { starsMax: 1, pids: [] }; const pos = w.map?.nodes?.[id];
        const di = this.doorInfo(id);
        return { id, name: this.levelName(id), hub: id === w.hub, unlocked: this.isUnlocked(id), lockText: this.lockText(id), cleared: this.save.isCleared(id),
          stars: this.save.stars(id), starsMax: s.starsMax, best: this.save.best(id)?.time, got: this.save.gotCount(id), gotMax: s.pids.length, x: pos?.[0], y: pos?.[1],
          medal: this.save.data.medals?.[id], medals: di.medals, blurb: di.blurb, starList: di.starList, kinds: di.kinds };
      }),
    }));
    const wi = Math.max(0, this.game.worlds.findIndex((w) => focus && (w.levels.includes(focus) || w.hub === focus)));
    this._show('map', () => openWorldMap({ game: this.game, toggles: raceOptions(this.game,this.save)?.buttons, worlds, world: wi, focus, backLabel: 'save & quit', onPlay: (id) => this.travelTo('game:' + id), onBack: () => this.quitToTitle() }));
    if (!worlds.some((w) => w.nodes.length)) this.boot(); // nothing to show (no levels): back to the title
  }
  // ------------------------------------------------------------------ travel
  travelTo(target, o = {}) {
    if (this.disposed) return false;
    if(this.app?._travelling||this.app?._travelWait)return false;
    const route=/^(?:game:)?area:([\w-]+)(?:#(.*))?$/.exec(String(target));
    if(route&&this.cur){o={...o,area:route[1],keepRun:true,entrance:route[2]||o.entrance};target='game:'+this.cur.levelId}
    const t = parseLinkTarget(target) || (this.levelExists(String(target || '')) ? { levelId: String(target), entrance: null } : null);
    const toast = (m) => { try { this.app?.world?.ctx?.game?.toast?.(m); } catch (e) {} };
    if (!t || !this.levelExists(t.levelId)) { toast('That level is not part of this game'); try { sfx.play('empty'); } catch (e) {} return false; }
    if (!o.force && !this.isUnlocked(t.levelId)) { toast(`${this.levelName(t.levelId)}: ${this.lockText(t.levelId) || 'locked'}`); try { sfx.play('empty'); } catch (e) {} return false; }
    const level = this.levelFor(t.levelId); if (!level) return false;
    const area=o.area||level.ext?.atlas?.entry||currentRoom(level);
    if(!switchRoom(level,area)){toast('That area is missing or empty');return false}
    if(o.entrance)t.entrance=o.entrance;
    if(o.area&&t.entrance&&!level.parts.some(p=>p.type===ENTRY_TYPE&&String(p.props?.name||'').trim()===t.entrance)){toast('Arrival entrance not found');return false}
    if(o.keepRun)this.run?.world.ctx.journey?.capture();
    this.save._journey=level.ext?.atlas||this.game.options.memory?{level:t.levelId,policy:this.game.options.memory}:null;
    if(level.ext?.atlas){
      const st=this.game.story||{};
      level.ext.dialogues={...st.dialogues,...level.ext.dialogues};
      level.ext.cutscenes={...st.cutscenes,...level.ext.cutscenes};
    }
    if(this.game.options.obstruction){level.ext??={};level.ext.gameObstruction=this.game.options.obstruction}
    if(this.game.options.player){level.ext??={};level.ext.gamePlayer=clone(this.game.options.player)}
    if(this.game.options.balance){level.ext??={};level.ext.balance=balance(this.game.options.balance)}
    if(this.game.options.evolutions){level.ext??={};level.ext.battle??={};level.ext.battle.evolutions=clone(this.game.options.evolutions)}
    if(this.game.options.learnsets){
      level.ext??={};level.ext.battle??={};
      level.ext.battle.learnsets=clone(this.game.options.learnsets);
    }
    bringSystems(level,this.save);
    raceOptions(this.game,this.save)?.prepare(level);
    if (this.assistOn() && this.game.options.assist.slowClock && +level.settings?.timeLimit > 0) level.settings.timeLimit = Math.round(+level.settings.timeLimit * 1.5); // I6
    // arrival: a named entrance, else the level's Start
    let spawnAt = null, spawnYaw;
    if (o.spawn) { spawnAt = new THREE.Vector3(o.spawn.pos[0], o.spawn.pos[1] + 0.05, o.spawn.pos[2]); spawnYaw = o.spawn.yaw; }
    else if (t.entrance) {
      const e = level.parts.find((p) => p.type === ENTRY_TYPE && String(p.props?.name || '').trim() === t.entrance);
      if (e) { spawnAt = new THREE.Vector3(e.pos[0], e.pos[1] + 0.15, e.pos[2]); spawnYaw = (((+e.rot||0)*90+(+e.yaw || 0)) * Math.PI) / 180; }
    }
    // leaving a hub through a door: remember where to put the hero when they come back
    const from = this.cur?.levelId;
    if (from && isHub(this.game, from) && from !== t.levelId) this.ret = o.from?.pos ? { levelId: from, pos: o.from.pos, yaw: o.from.yaw ?? 0 } : null;
    if (from && !o.keepRun) this._commitRun();
    this._close();
    this.phase = 'play';
    this.cur = { levelId: t.levelId, entrance: t.entrance,area };
    this._areaTransfer=!!o.area&&!!o.keepRun;
    const w = worldOf(this.game, t.levelId);
    const hub = isHub(this.game, t.levelId);
    if (hub && this.ret?.levelId !== t.levelId) this.ret = null;
    if (!o.area&&!level.ext?.kart?.practice) this.save.setAt(hub ? t.levelId : w?.hub ? w.hub : w?.select === 'order' || !w ? t.levelId : null, hub ? t.entrance : null);
    if (hub && this.save.active && this.game.options.savesWhen !== 'clear') this.save.commit();
    const ok = this.app?.travel?.(level, { flight:o.flight,spawnAt, spawnYaw, title: room(level)?.label||this.levelName(t.levelId), sub: hub ? w?.name : w ? `${w.name}` : this.game.title, color: w?.color, game: true, carry: this.save._journey?null:o.carry || null });
    if (ok === false) { this.phase = 'off'; return false; }
    return true;
  }
  // App calls this after building a World for a game level (travel, restart)
  attachWorld(world) {
    const ctx = world?.ctx; if (!ctx || this.phase !== 'play' && this.phase !== 'clear' || !this.cur) return;
    // Both the world and older hosts can notify the runner of a replay.
    // Bind persistence, assist hearts and events once per rebuilt world.
    this._closeClear();
    this.phase = 'play';
    if (this._boundWorld === world) return;
    this._boundWorld = world;
    for (const off of this._offs) { try { off(); } catch (e) {} } this._offs = [];
    const id = this.cur.levelId; const w = worldOf(this.game, id);
    ctx.gameInfo = { runner: this, game: this.game, levelId: id, worldId: w?.id || null, isHub: isHub(this.game, id), systems: this.game.systems, entrance: this.cur?.levelId === id ? this.cur.entrance || null : null };
    if(this._areaTransfer&&this.run?.levelId===id)this.run.world=world;
    this._areaTransfer=false;
    if(ctx.journey){
      this.save._capture=()=>{if(this.run?.world===world&&!world._disposed)ctx.journey.capture()};
    }else this.save._capture=null;
    const again = this.run && this.run.levelId === id && this.run.world === world; // a restart keeps this visit's tallies
    // W5a I6: extra hearts while the player's assist switch is on
    const xh = this.assistOn() ? this.game.options.assist.extraHearts | 0 : 0;
    if (xh && ctx.game && Number.isFinite(ctx.game.maxHearts)) { ctx.game.maxHearts += xh; ctx.game.hearts = ctx.game.maxHearts; }
    this.run = again ? { ...this.run } : { levelId: id, fresh: 0, freshStars: 0, world, startStars: this.save.stars(id) };
    const distance = +(ctx.level?.parts?.find(p=>p.type==='start')?.props?.exploreDistance || 0);
    this.discovery = distance > 0 && !isHub(this.game,id) && finaleLevel(this.game)!==id && !this.save.isCleared(id)
      ? { id, distance, origin:world.player.pos.clone(), world } : null;
    // persistent parts
    const tracked = [];
    for (const e of world.entities || []) {
      const pid = e?.part?.props?.$pid; if (pid == null || pid === '') continue;
      if (this.save.isGot(id, pid)) {
        if (typeof e.collect === 'function' && 'collected' in e) ghostify(e);
        else { try { e.setActive ? e.setActive(false, { fx: false }) : world.setEntityActive?.(e, false, { fx: false }); } catch (err) {} }
      } else tracked.push(e);
    }
    const self = this;
    const sys = {
      update() {
        if (!tracked.length || self.run?.world !== world) return;
        for (let i = tracked.length - 1; i >= 0; i--) {
          const e = tracked[i];
          if (!(e.collected || e.alive === false)) continue;
          tracked.splice(i, 1);
          if (self.save.markGot(id, e.part.props.$pid, kindOf(e.part))) { self.run.fresh++; if (STAR_TYPES.includes(e.part.type)) { self.run.freshStars++; self.recount(id); } if (self.game.options.savesWhen === 'always' && self.save.active) self.save.commit(); }
        }
      },
      dispose() {
        tracked.length = 0;
        if (self._boundWorld === world) self._boundWorld = null;
        if (self._clearHold?.world === world) self._releaseClear();
      },
    };
    try { ctx.registerSystem?.(sys, { phase: 'post', name: 'gamePersist', pausable: false, builtin: true }); } catch (e) { console.error('[game] persist system', e); }
    // checkpoint rewind (play/rewind.js): one-time things collected since the checkpoint can be collected again. Tries are not given back.
    ctx.rewind?.add({
      name: 'game', roots: [tracked], get: () => [this.run?.fresh, this.run?.freshStars],
      set: ([a, b]) => { if (this.run?.world === world) { this.run.fresh = a; this.run.freshStars = b; } },
      after: () => { if (this.run?.world !== world) return; this.recount(id); if (this.game.options.savesWhen === 'always' && this.save.active) this.save.commit(); },
    });
    const ev = ctx.events;
    if (ev?.on) {
      const restart = () => {
        if (!this.disposed && this.app?.world === world && this.cur?.levelId === id) this.attachWorld(world);
      };
      const offRestart = ev.on('worldRestart', restart);
      this._offs.push(typeof offRestart === 'function' ? offRestart : () => ev.off?.('worldRestart', restart));
      const offWin = ev.on('win', (p) => this._onWin(world, p));
      // W5a I6: failures per level (each death counts) feed "Helping Hand: skip this level"
      const offFail = ev.on('playerDied', () => { if (this.app?.world === world && this.cur?.levelId === id) { this.save.bumpStat('deaths'); if (!isHub(this.game, id)) this.save.fail?.(id); } });
      // W5a I7: move counts for the credits' "favourite move"
      const offMove = ev.on('playerMove', (p) => { if (p?.name && !p.basic && this.app?.world === world) { const m = this.save.data.stats.moves || (this.save.data.stats.moves = {}); m[p.name] = (m[p.name] || 0) + 1; } });
      this._offs.push(typeof offMove === 'function' ? offMove : () => ev.off?.('playerMove', offMove));
      this._offs.push(typeof offFail === 'function' ? offFail : () => ev.off?.('playerDied', offFail));
      this._offs.push(typeof offWin === 'function' ? offWin : () => ev.off?.('win', offWin));
      // options.lives: N tries per visit; running out sends you back to the hub / map (Off = retry freely)
      const maxL = this.game.options.lives | 0;
      if (maxL > 0) {
        if (!again) this.run.lives = maxL;
        const offDie = ev.on('playerDied', () => {
          if (this.phase !== 'play' || this.app?.world !== world) return;
          this.run.lives = Math.max(0, (this.run.lives ?? maxL) - 1);
          const g = world.ctx?.game;
          if (this.run.lives > 0) { try { g?.toast?.(this.run.lives === 1 ? 'Last try!' : `${this.run.lives} tries left`); } catch (e) {} return; }
          try { g?.toast?.('Out of tries! Back you go'); } catch (e) {}
          this.phase = 'out'; setTimeout(() => { if (!this.disposed && this.phase === 'out' && this.app?.world === world) { this.phase = 'play'; this.leaveLevel(); } }, 1600);
        });
        this._offs.push(typeof offDie === 'function' ? offDie : () => ev.off?.('playerDied', offDie));
      }
    }
  }
  tick(dt) {
    if (this.save && (this.phase === 'play' || this.phase === 'clear' || this.phase === 'map')) this.save.addPlaytime(dt);
    const d = this.discovery;
    if (!d || this.phase !== 'play' || d.world !== this.app?.world || d.id !== this.cur?.levelId) return;
    const p = d.world.player;
    if (!p || p.dead || !(p.grounded || p.mounted || p.state==='swim') || d.world.ctx.paused) return;
    if (Math.hypot(p.pos.x-d.origin.x,p.pos.z-d.origin.z) < d.distance) return;
    this.discovery = null;
    if (this.save.isCleared(d.id)) return;
    this.save.clear(d.id); this.recount(d.id);
    d.world.ctx.game?.toast?.('Discovery star · ' + this.levelName(d.id));
    d.world.ctx.events?.emit('discoveryStar',{levelId:d.id});
    d.world.ctx.audio?.play?.('star',{pos:p.pos});
  }
  _commitRun() { this.run?.world?.ctx?.journey?.capture(); if (this.save?.active && this.run) { this.save.commit(); } this.run = null; }
  _closeClear() { if (this.phase === 'clear') this._close(); }
  _releaseClear() {
    // The result card borrows the current input, including the fanfare
    // before it opens. A replay normally keeps this exact Input instance.
    const hold = this._clearHold;
    if (!hold) return;
    this._clearHold = null;
    clearTimeout(hold.timer);
    if (hold.input) {
      hold.input.resetForSpawn?.();
      hold.input.enabled = hold.enabled;
    }
  }
  // ------------------------------------------------------------------ level clear
  _onWin(world, p) {
    if (this.phase !== 'play' || !this.cur || this.app?.world !== world) return;
    try { this.app.hud?.hideWin?.(); } catch (e) {}
    const input = world.input;
    const hold = this._clearHold = { world, input, enabled: input?.enabled };
    if (input) { input.resetForSpawn?.(); input.enabled = false; }
    const result = { levelId: this.cur.levelId, stars: p?.stars | 0, time: +p?.time || world.ctx?.game?.time || 0, coins: p?.coins | 0 };
    this.phase = 'clear';
    hold.timer = setTimeout(() => {
      if (this._clearHold === hold && !this.disposed && this.phase === 'clear' && this.app?.world === world) this.levelCleared(result);
    }, 1100);
  }
  levelCleared(result = {}) {
    const id = result.levelId || this.cur?.levelId; if (!id || !this.levelExists(id)) return;
    this.phase = 'clear';
    try { document.exitPointerLock?.(); } catch (e) {}
    const S = this.save; const hub = isHub(this.game, id); const w = worldOf(this.game, id);
    const all = [...allLevelIds(this.game), ...this.game.worlds.map((x) => x.id)];
    const before = new Set(all.filter((x) => this.isUnlocked(x)));
    const prevStars = this.run?.levelId === id ? this.run.startStars : S.stars(id); const firstClear = !S.isCleared(id);
    this.run?.world?.ctx?.journey?.capture();
    S.clear(id); const stars = this.recount(id);
    const rec = S.record(id, { time: result.time, coins: result.coins });
    S.bumpStat('clears'); S.bumpStat('coins', result.coins | 0);
    const fin = finaleLevel(this.game); const finale = id === fin && !S.data.finished;
    if (finale) S.data.finished = true;
    const news = [];
    for (const x of all) if (!before.has(x) && this.isUnlocked(x)) { const ww = this.game.worlds.find((k) => k.id === x); news.push(ww ? `${ww.name} is open!` : `New level: ${this.levelName(x)}`); }
    if (finale) news.unshift('You finished the game!');
    // where Continue goes
    const nxt = nextLevel(this.game, id);
    let primary;
    if (finale && this.game.options.onFinish !== 'roam') primary = { id: 'credits', label: 'See the ending' };
    else if (w?.hub && !hub) primary = { id: 'hub', label: `Back to ${this.levelName(w.hub)}` };
    else if (w && (w.select === 'order') && nxt && this.isUnlocked(nxt)) primary = { id: 'next', label: `Next: ${this.levelName(nxt)}` };
    else primary = { id: 'map', label: 'World map' };
    if (!w?.hub || hub) S.setAt(primary.id === 'next' ? nxt : null);
    if (this.save.active) S.commit();
    const st = this.statsFor(id) || { starsMax: 1, pids: [] };
    // W5a I5: medal for the time (levels[id].medals, seconds; lower is better), I3: typed collectibles of the level
    const md = this.game.levels[id]?.medals; let medal = null;
    if (md && Number.isFinite(+result.time) && result.time > 0) { const nm = result.time <= md.maker ? 'Maker' : result.time <= md.gold ? 'Gold' : result.time <= md.silver ? 'Silver' : result.time <= md.bronze ? 'Bronze' : null; if (nm) { const prev = S.data.medals?.[id]; const rank = { Bronze: 1, Silver: 2, Gold: 3, Maker: 4 }; medal = { name: nm, fresh: !prev || rank[nm] > rank[prev] }; if (medal.fresh) (S.data.medals || (S.data.medals = {}))[id] = nm; } }
    if (medal?.fresh && this.save.active) S.commit();
    const kinds = this.doorInfo(id).kinds;
    const buttons = [primary, { id: 'replay', label: 'Play again' }];
    if (primary.id !== 'map' && this.game.worlds.some((x) => x.select !== 'hub' || this.game.worlds.length > 1)) buttons.push({ id: 'map', label: 'World map' });
    if (this._levels.get(id)?.ext?.editor?.starter && this.app.editCurrentLevel) {
      buttons.push({ id:'make', label:'Make one like this' });
    }
    buttons.push({ id: 'title', label: 'Save & quit' });
    this.lastClear = { levelId: id, stars, starsMax: st.starsMax, fresh: Math.max(0, stars - prevStars), news, buttons: buttons.map((b) => b.id), record: rec, finale, medal, kinds }; // tests / debug
    this._show('clear', () => openLevelClear({
      title: hub ? 'Goal!' : firstClear ? 'Level Clear!' : 'Clear!', levelName: this.levelName(id), color: w?.color,
      stars: { got: stars, max: Math.max(st.starsMax, stars), fresh: Math.max(0, stars - prevStars) },
      time: result.time, best: S.best(id)?.time, newTime: rec.newTime, coins: result.coins | 0, newCoins: rec.newCoins,
      got: S.gotCount(id), gotMax: st.pids.length, gotFresh: this.run?.fresh || 0, news, buttons, kinds, medal,
      onChoose: (c) => this._afterClear(c, id, nxt),
    }));
    this.phase = 'clear';
  }
  _afterClear(choice, id, nxt) {
    if (choice === 'make') { this.app.editCurrentLevel?.({showNotes:true}); return; }
    const w = worldOf(this.game, id);
    if (choice === 'replay') { this._close(); this.phase = 'play'; try { this.app.restartPlay?.(); } catch (e) { this.travelTo('game:' + id, { force: true }); } return; }
    if (choice === 'hub' && w?.hub) { const r = this.ret?.levelId === w.hub ? this.ret : null; this.travelTo('game:' + w.hub, { force: true, spawn: r ? { pos: r.pos, yaw: r.yaw } : null }); return; }
    if (choice === 'next' && nxt) { this.travelTo('game:' + nxt); return; }
    if (choice === 'credits') { this.credits(); return; }
    if (choice === 'title') { this.quitToTitle(); return; }
    this.showMap(nxt && this.isUnlocked(nxt) ? nxt : id);
  }
  // ------------------------------------------------------------------ leaving
  exitLabel() {
    const id = this.cur?.levelId; if (!id) return 'Quit to title';
    const w = worldOf(this.game, id);
    if (isHub(this.game, id)) return 'Save & quit';
    if (w?.hub) return `Back to ${this.levelName(w.hub)}`;
    return 'World map';
  }
  leaveLevel() {
    const id = this.cur?.levelId; if (!id) { this.quitToTitle(); return; }
    const w = worldOf(this.game, id);
    if (isHub(this.game, id) || (!w?.hub && this.game.worlds.length === 1 && w?.levels.length === 1)) { this.quitToTitle(); return; }
    if (w?.hub) { const r = this.ret?.levelId === w.hub ? this.ret : null; this.travelTo('game:' + w.hub, { force: true, spawn: r ? { pos: r.pos, yaw: r.yaw } : null }); return; }
    this.showMap(id);
  }
  quitToTitle() { this._commitRun(); if (this.save.active) this.save.commit(); this.boot(); }
  credits(o = {}) {
    if (this.disposed) return;
    this._commitRun(); this.cur = null; this._backdrop(null);
    const roll = () => {
      const d = this.save.data; const t = gameTotals(this.game);
      // W5a I7: the stats page (time, stars, typed collectibles, deaths, favourite move) before the roll; "100 %" stamp at the end
      const mv = Object.entries(d.stats?.moves || {}).sort((a, b) => b[1] - a[1])[0];
      const kinds = Object.entries(gotByKind(d)).filter(([, n]) => n > 0).map(([k, n]) => { const c = collectibleOf(this.game, k); return { label: c.label, icon: c.icon, n }; });
      this._show('credits', () => openCredits({ game: this.game, results: o.fromTitle ? {} : { playtime: fmtPlaytime(d.playtime), stars: this.save.stars(), starsMax: t.starsMax, percent: completion(this.game, d) * 100,
        deaths: d.stats?.deaths | 0, kinds, favMove: mv ? mv[0].replace(/([A-Z])/g, ' $1').toLowerCase() : '', clears: d.stats?.clears | 0 },
        onDone: () => this.boot() }));
    };
    const ending=threads(this.game.options.threads,this.save).ended();
    const outro=ending?[ending.title,ending.text]:this.game.story?.outro || [];
    if (!o.fromTitle && outro.length) this._show('story', () => openStoryCard({ pages: outro, color: this.game.titleScreen?.color, onDone: roll })); else roll();
  }
  exit() { this._commitRun(); if (this.save.active) this.save.commit(); this._close(); this.phase = 'off'; this.opts.onExit?.(); }
  dispose() {
    if (this.disposed) return;
    this.disposed = true; this._close(); this.phase = 'off';
    for (const off of this._offs) { try { off(); } catch (e) {} } this._offs = [];
  }
}

// see-through blue ghost of an already collected item (materials cloned per entity; never mutate shared ones)
function ghostify(e) {
  if (e[GHOST_KEY]) return; e[GHOST_KEY] = true; e.ghost = true;
  const tint = new THREE.Color(0x8fd8ff);
  e.object3D?.traverse?.((m) => {
    if (!m.isMesh && !m.isSprite) return;
    const one = (mat) => { if (!mat) return mat; const c = mat.clone(); c.transparent = true; c.opacity = Math.min(c.opacity ?? 1, 0.38); c.depthWrite = false; if (c.color) c.color.lerp(tint, 0.65); if (c.emissive) c.emissive.lerp(tint, 0.3); return c; };
    m.material = Array.isArray(m.material) ? m.material.map(one) : one(m.material);
    m.castShadow = false;
  });
  // ghosts still pay coins (fun to grab again) but never count as new finds: the persist system skips them
}
