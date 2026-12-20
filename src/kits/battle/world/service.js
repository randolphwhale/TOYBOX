// W3-05 battle world service: ctx.kits.battle (and ctx.battle, which rules' startBattle and the camera's battle mode read).
// Bridges the pure engine (../engine/index.js, stream W3-04) to the level: staging, camera, UI, party / storage / saves, XP and
// learning, evolution, befriending, trainers, zones, healing, starters, rule triggers.
//
// B = createBattleWorld(ctx, world)
//   B.active                        a battle is on (camera mode 'battle'; enemies and pals hold still)
//   B.store                         { party, boxes, almanac, bag, tools, badges, defeated, ... } (store.js)
//   B.start(spec) -> Promise<result|null>  spec: { wild:{species, level, shimmer?, ease?}, trainer: entity | name, entity (overworld
//        actor that started it), zone (zone entity / name), party:[{species, level, moves?}], name, ai, format, field:{sky,ground},
//        surface, befriend:'normal'|'easy'|'off', onEnd(result) }. Rules' startBattle passes {trainer: name, species, entity}:
//        a name finds a registered trainer; "Old Thornback Lv 30" (or species id + level) starts that wild battle.
//        result = { outcome:'win'|'lose'|'flee'|'befriend'|'wildFled'|'draw', winner, turns }
//   B.givePet(species, level, opts) -> rec | null ;  B.healParty(o) ;  B.usable() -> number of pets that can fight
//   B.openParty() / B.openStorage() / B.pickStarter(speciesIds, level) -> Promise ;  B.speciesFor(id|name) ; B.engine (the API)
//   B.register(kind, entity) / B.unregister(entity)   trainers / zones / healers / arenas / leaders register themselves
//   B.auto (headless autopilot: side 0 uses the engine AI; on by default when there is no DOM) ; B.speed (1 | 2 fast | 8 skip)
// Events: ctx.events 'battleStart' {spec}, 'battleEnd' {result, spec}, 'petBefriended' {rec}, 'petLevel' {rec, lvl}, 'petEvolved'
// {rec, from, to}. Rule triggers (see src/parts/kit_battle.js for the runtime vocabulary install): battleStart, battleWon, battleLost,
// petBefriended (payload {group: trainer / zone / species names, entity}); trainers also count as "defeated" for defeatedAll groups.
import * as E from '../engine/index.js';
import { createStage, verbOf } from './stage.js';
import { trainingFor } from './training.js';
import { loadStore, saveStore, addRec, roomFor, nextSpace, walkingPet } from './store.js';
import { typeLook, hex, statusLook, statChange } from './look.js';
import { createBattleHud } from '../../../ui/battle/battleHud.js';
import { openPartyScreen, openStorageScreen, openStarterPicker } from '../../../ui/battle/screens.js';
import { hashSeed } from '../../../core/rng.js';

const FIELD_TYPE = { heatwave: 'ember', downpour: 'brine', whiteout: 'frost', duststorm: 'sand', overgrowth: 'bloom', livewire: 'spark', fogbank: 'gloam', zerog: 'astral' };
const WEATHER_SKY = { rain: 'downpour', storm: 'downpour', snow: 'whiteout', sand: 'duststorm', sun: 'heatwave', heat: 'heatwave' };
const toast = (ctx, t) => { try { ctx.game?.toast?.(t); } catch (e) {} };
const lc = (s) => String(s ?? '').trim().toLowerCase();
const num = (v, d) => (Number.isFinite(+v) && v !== '' && v != null ? +v : d);

export function createBattleWorld(ctx, world) {
  const hud = createBattleHud();
  const stage = createStage(ctx);
  const reg = { trainer: new Set(), zone: new Set(), healer: new Set(), arena: new Set() };
  const ext = ctx.level?.ext?.battle || {};
  const rules = ext.rules || {};
  const training = trainingFor(ctx);
  let store = loadStore(ctx);
  let alive = true, battleN = 0, cur = null, starterAsked = false, saveT = 0, dirty = false;
  const B = {
    id: 'battle', engine: E, stage, hud, reg,
    get store() { return store; },
    get active() { return !!cur; },
    get alive() { return alive; }, panel: null,
    get current() { return cur; },
    auto: !hud.ok, speed: !hud.ok || rules.anim === 'skip' ? 8 : rules.anim === 'fast' ? 2 : 1,
    levelCap: training.profile().levelCap, training,
  };

  // ------------------------------------------------------------------ species helpers
  const SPEC = E.SPECIES || {};
  const byName = new Map(); for (const s of E.SPECIES_LIST || []) { byName.set(lc(s.name), s); byName.set(lc(s.id), s); }
  B.speciesFor = (q) => { if (!q) return null; if (typeof q === 'object') return q; return SPEC[q] || byName.get(lc(q)) || byName.get(lc(String(q).replace(/[_-]+/g, ' '))) || null; };
  const spOf = (rec) => B.speciesFor(rec?.species) || { id: rec?.species || 'unknown', name: rec?.species || '?', types: ['paper'] };
  const petName = (rec) => rec?.nickname || spOf(rec).name || 'Pet';
  const seed = (k) => hashSeed(String(ctx.rng?.seed ?? 1) + ':' + k);
  const petSeed = (id, n) => seed('pet' + n + id);
  B.starterMoves = (id, level) => E.suggestMoves(id, training.level(id,level), petSeed(id, battleN + 1), training.learnsets);
  B.makePet = (species, level, o = {}) => {
    const sp = B.speciesFor(species); if (!sp) return null;
    const item=o.item===undefined?training.heldItem(sp.id):o.item;
    try {
      return E.makePet({ ...o,item,call:o.call??training.call(sp.id),learnsets:training.learnsets,
        species:sp.id,level:training.level(sp.id,level) },petSeed(sp.id,++battleN));
    }catch(e){console.error('[battle] makePet',e);return null}
  };
  B.save = () => { if (!alive) return; dirty = false; saveStore(ctx, store); };
  B.walker = (includeHidden=false) => walkingPet(store,includeHidden);
  // A linked Pal has its own AI and mesh. Match by individual identity so
  // two pets of the same species can still walk together.
  B.activePalFor = rec => rec?.palUid ? ctx.pals?.list?.find(p =>
    p.rec?.uid===rec.palUid && p.alive!==false && !p.dead && !p.released && p.object3D?.visible
  ) : null;
  B.walkWith = rec => {
    if (!alive || cur || rec && (!rec.uid || !store.party.includes(rec))) return false;
    if (rec) store.walkUid=rec.uid; else delete store.walkUid;
    delete store.hideWalker; B.save(); return true;
  };
  B.showWalker = on => {
    if (!alive || cur) return false;
    if (on) delete store.hideWalker; else store.hideWalker=true;
    B.save(); return true;
  };
  const mark = () => { dirty = true; };
  B.onFoot = (p,trail,dt)=>{
    const candidate=walkingPet(store,true);
    const rec=candidate && training.profile(candidate.species).raising ? candidate : null;
    const metres=trail.walked(rec,p,ctx.input?.move,dt);
    if(metres>0 && E.addPractice(rec,{roam:metres}))mark();
  };
  B.usable = () => store.party.filter((r) => (r.hp ?? 1) > 0).length;
  B.seen = (spId) => { if (spId && !store.almanac.seen[spId]) { store.almanac.seen[spId] = 1; mark(); } };
  B.givePet = (species, level = 5, o = {}) => {
    if (!alive) return null;
    const rec = B.makePet(species, level, o); if (!rec) return null;
    rec.met = { level: ctx.level?.name || '', zone: o.zone || o.how || 'gift' };
    if (o.palUid) rec.palUid = o.palUid;
    const where = addRec(store, rec); if (!where) { toast(ctx, 'Your party and every storage box are full!'); return null; }
    store.almanac.seen[rec.species] = 1; store.almanac.owned[rec.species] = 1;
    if (o.toast !== false) toast(ctx, `${petName(rec)} joined ${where.where === 'party' ? 'your party' : 'storage (' + store.boxNames[where.box] + ')'}!`);
    B.save(); try { ctx.events?.emit?.('petBefriended', { rec, how: o.how || 'gift' }); } catch (e) {}
    return rec;
  };
  B.healParty = (o = {}) => { for (const r of store.party) { try { E.healRec(r); } catch (e) { r.hp = E.maxHp?.(r) ?? r.hp; r.status = null; } } if (o.at) store.heal = o.at; B.save(); return store.party.length; };
  B.register = (kind, e) => { (reg[kind] || (reg[kind] = new Set())).add(e); };
  B.unregister = (e) => { for (const s of Object.values(reg)) s.delete(e); };
  B.trainerByName = (n) => { const q = lc(n); if (!q) return null; for (const t of reg.trainer) if (lc(t.trainerName) === q || lc(t.part?.props?.name) === q || lc(t.part?.$pid) === q) return t; return null; };
  B.isDefeated = (pid) => !!store.defeated[pid];

  // ------------------------------------------------------------------ party recs <-> view
  function petView(p, side) {
    if (!p) return null;
    const rec = p.rec || p;
    const sp = B.speciesFor(p.species || rec.species) || {};
    const tags = Array.isArray(p.tags) ? p.tags : p.tags && typeof p.tags === 'object' ? Object.entries(p.tags).map(([id, v]) => ({ id, ...(typeof v === 'object' ? v : { turns: v }) })) : [];
    const tagN = (id) => E.TAGS?.[id]?.name || id;
    return {
      uid: p.uid ?? rec.uid, species:sp.name, name: p.nickname || rec.nickname || p.name || sp.name || '?', lvl: p.lvl ?? rec.lvl ?? p.level ?? 1,
      types: (p.types || sp.types || []).map(lc), hp: Math.max(0, p.hp ?? rec.hp ?? 0), maxHp: p.maxHp ?? (E.maxHp ? E.maxHp(rec) : rec.hp) ?? 1,
      status: p.status?.id || p.status || null, tags: tags.filter((t) => t.on !== false).map((t) => ({ id: t.id, name: tagN(t.id), stacks: t.stacks, turns: t.turns })),
      stages: p.stages || p.boosts || {}, shimmer: !!(p.shimmer ?? rec.shimmer), side,
    };
  }
  function sideOf(state, i) { return state?.sides?.[i] || null; }
  function partyList(state, i) { const s = sideOf(state, i); return (s?.party || s?.pets || []); }
  function viewOf(state) {
    const v = { turn: state?.turn || 0, inverse:!!state?.rules?.inverse, field: {}, sides: [] };
    const F = state?.field || {};
    const fd = (slot) => { const f = F[slot]; if (!f) return null; const id = typeof f === 'string' ? f : f.id; if (!id) return null; return { id, name: E.FIELDS?.[id]?.name || id, turns: typeof f === 'object' ? f.turns : F[slot + 'Turns'] }; };
    v.field.sky = fd('sky'); v.field.ground = fd('ground');
    for (let i = 0; i < 2; i++) {
      const s = sideOf(state, i) || {};
      let act = null; try { act = E.activePet(state, i); } catch (e) { act = null; }
      const party = partyList(state, i).map((p) => ({ ko: (p.hp ?? 1) <= 0, hurt: (p.hp ?? 1) > 0 && (p.hp ?? 1) < (p.maxHp ?? 1) * 0.5 }));
      const hz = s.hazards ? (Array.isArray(s.hazards) ? s.hazards : Object.entries(s.hazards).filter(([, n]) => n).map(([id, n]) => ({ id, layers: typeof n === 'number' ? n : n.layers }))) : [];
      const sc = s.screens ? (Array.isArray(s.screens) ? s.screens : Object.entries(s.screens).filter(([, n]) => n).map(([id, n]) => ({ id, turns: typeof n === 'number' ? n : n.turns }))) : [];
      v.sides.push({ name: s.name, pet: act ? petView(act, i) : null, party, hazards: hz.map((h) => ({ ...h, name: E.HAZARDS?.[h.id]?.name || h.id })), screens: sc.map((h) => ({ ...h, name: E.SCREENS?.[h.id]?.name || h.id })) });
    }
    if (cur?.wild && cur.befriend !== 'off') v.sides[1].hearts = cur.hearts;
    return v;
  }
  const pushView = () => { if (cur) hud.update(viewOf(cur.state)); };
  // live HP overrides while events play (the state is already at the end of the turn)
  function liveView() {
    const v = viewOf(cur.state);
    for (let i = 0; i < 2; i++) { const o = cur.live[i]; const p = v.sides[i].pet; if (o && p && o.uid === p.uid) { if (o.hp != null) p.hp = o.hp; if (o.maxHp) p.maxHp = o.maxHp; if (o.name) p.name = o.name; } else if (o && o.uid && p && o.uid !== p.uid && o.pet) { v.sides[i].pet = o.pet; } }
    return v;
  }

  // ------------------------------------------------------------------ menus -> actions
  function moveInfo(state, mvState, i) {
    const id = mvState?.id || mvState; const m = E.getMove?.(id) || E.MOVES?.[id] || { id, name: id, type: 'paper', cat: 'U' };
    let eff = null; try { eff = E.effectivenessHint ? E.effectivenessHint(state, 0, i) : null; } catch (e) { eff = null; }
    if (m.cat === 'U') eff = null;
    if (eff != null && !store.almanac.seen[cur?.foeSpecies]) eff = null; // hints only for species in the almanac (seen)
    return { index: i, id, name: m.name, type: lc(m.type), cat: m.cat, pp: mvState?.pp ?? m.pp, maxPp: mvState?.max ?? mvState?.maxPp ?? m.pp, power: m.power, acc: m.acc, desc: m.desc || (E.describeMove ? E.describeMove(id) : ''), eff };
  }
  function partyInfo(state, legal) {
    const canTo = new Set(legal.filter((a) => a.type === 'switch').map((a) => a.to));
    let act = null; try { act = E.activePet(state, 0); } catch (e) {}
    return partyList(state, 0).map((p, i) => {
      const v = petView(p, 0);
      return { index: i, ...v, active: act ? (p.uid === act.uid) : false, fainted: (p.hp ?? 1) <= 0, canSwitch: canTo.has(i), moves: (p.moves || []).map((m) => ({ name: (E.getMove?.(m.id || m) || {}).name || m.id || m })) };
    });
  }
  function bagInfo(legal) {
    const actions = legal.filter(a=>a.type==='bag');
    return Object.entries(store.bag).flatMap(([id,n])=>{
      const it = E.BAG_ITEMS?.[id], allowed=actions.filter(a=>a.id===id);
      if (!(n>0) || !it || !allowed.length) return [];
      const targets=allowed.map(a=>a.target).filter(Number.isInteger);
      return [{id,name:it.name,count:n,desc:it.desc,kind:it.kind,target:!!targets.length,targets}];
    });
  }
  function toolInfo(state) {
    const list = [];
    for (const [id, n] of Object.entries(store.tools)) {
      const T = E.BEFRIEND_TOOLS?.[id] || (id.startsWith('treat_') ? E.BEFRIEND_TOOLS?.treat_fr : null); if (!T) continue;
      if (!(n > 0)) continue;
      const {gain,hearts,favourite}=E.befriendPreview(state,0,id);
      list.push({ id, name: id.startsWith('treat_') ? `${(E.FRANCHISES?.find?.((f) => f.id === id.slice(6))?.label) || id.slice(6)} Treat` : T.name, count: T.reusable ? Infinity : n, reusable: !!T.reusable, hearts: gain, after:hearts, favourite, desc: T.desc });
    }
    return list.sort((a, b) => b.hearts - a.hearts);
  }
  async function askMain(state) {
    if (cur.wild) state.rules.storageFull=!roomFor(store);
    const legal = E.legalActions(state, 0);
    { let a0 = null; try { a0 = E.activePet(state, 0); } catch (e) {} if (legal.length === 1 && (legal[0].type === 'wait' || (legal[0].type === 'move' && (a0?.stay?.charging || a0?.stay?.lockIn)))) return legal[0]; }
    if (B.auto) { let a = null; try { a = B.autoPick?.(state, legal); } catch (e) {} return a || E.chooseAction(state, 0, 2); }
    let act = null; try { act = E.activePet(state, 0); } catch (e) {}
    const legalMoves = new Set(legal.filter((a) => a.type === 'move').map((a) => a.index));
    const moves=(act?.moves||[]).map((m,i)=>{
      const disabled=!legalMoves.has(i);
      return {...moveInfo(state,m,i),disabled,reason:disabled?E.moveRestriction(state,act,i):null};
    });
    const space = nextSpace(store);
    const spec = {
      kind: 'main', wild: !!cur.wild, petName: act ? petView(act, 0).name : '', moves, struggle:legalMoves.has(-1), party: partyInfo(state, legal), bag: bagInfo(legal),
      recoil:legalMoves.has(-1)?E.desperateRecoil(act):null,
      canFlee: legal.some((a) => a.type === 'flee'), canBefriend: !!cur.wild && cur.befriend !== 'off' && legal.some((a) => a.type === 'befriend'), hearts: cur.hearts || 0,
      tools: cur.wild ? toolInfo(state) : [], wariness:state.wild?.wariness || 0,
      destination:space?.where==='party'?'your party':space?.where==='box'?store.boxNames[space.box]:'', full:!space,
      friendBlocked:cur.befriend==='off', noItems:!!state.rules.noItems,
    };
    for (;;) {
      const a = await hud.ask(spec);
      if (!cur || !a || a.type === 'cancel') return legal[0];
      if (a.type === 'bag' && a.id && E.BAG_ITEMS?.[a.id]?.kind === 'flee' && !cur.wild) continue;
      // trust but verify against the legal list
      const ok = legal.find((x) => x.type === a.type && (a.type !== 'move' || x.index === a.index) && (a.type !== 'switch' || x.to === a.to) && (a.type !== 'bag' || x.id === a.id && x.target === a.target) && (a.type !== 'befriend' || x.tool === a.tool));
      if (ok) return ok;
    }
  }
  async function askReplace(state, kind) {
    const legal = E.legalActions(state, 0).filter((a) => a.type === 'switch');
    if (!legal.length) return E.legalActions(state, 0)[0];
    if (B.auto || legal.length === 1) return B.auto ? E.chooseAction(state, 0, 2) : legal[0];
    const a = await hud.ask({ kind: 'replace', party: partyInfo(state, legal), title: kind === 'pivot' ? 'Switch to which pet?' : 'Who goes in next?' });
    return a && a.type === 'switch' ? a : legal[0];
  }

  // ------------------------------------------------------------------ event playback
  const sp8 = () => B.speed;
  const lineWait = (s = 0.55) => stage.wait(s);
  async function play(events) {
    const st = cur.state;
    let lastMove = null, firstHit = true;
    for (const ev of events || []) {
      if (!cur) return;
      let text = ''; try { text = E.formatEvent ? E.formatEvent(ev, st) : ''; } catch (e) { text = ''; }
      const s = ev.side;
      switch (ev.t) {
        case 'turn': cur.turn = ev.n; break;
        case 'switchIn': {
          const sp = B.speciesFor(ev.species);
          cur.live[s] = { uid: ev.uid, hp: ev.hp, maxHp: ev.maxHp, name: ev.name };
          if (s === 0) cur.used.add(ev.uid); else { cur.foeSpecies = sp?.id; B.seen(sp?.id); }
          const rec = partyList(st, s).find((p) => p.uid === ev.uid) || { species: ev.species, shimmer: false };
          if (text) hud.log(text);
          stage.shot('entry', s); await stage.setPet(s, sp, rec); pushLive(); await lineWait(0.35);
          break;
        }
        case 'switchOut': if (text) hud.log(text); await stage.removePet(s, 'recall'); break;
        case 'move': {
          const mv = E.getMove?.(ev.move) || { id: ev.move, name: ev.name, type: ev.type, cat: ev.cat };
          lastMove = { ...mv, side: s }; firstHit = true;
          if (text) hud.log(text, '');
          stage.shot('attacker', s); await stage.wait(0.18);
          const pet = stage.pets[s]; if (pet && pet.vis < 1) await stage.react('unvanish', s);
          const multi = (mv.fx || []).find((f) => f.p === 'multiHit');
          await stage.act(verbOf(mv), s, { type: lc(mv.type), power: mv.power, hits: multi ? Math.max(2, multi.min || 2) : 1, vanish: null });
          if (mv.cat !== 'U') stage.shot('impact', 1 - s);
          break;
        }
        case 'charge': { if (text) hud.log(text); const mv = E.getMove?.(ev.move); await stage.act('charge', s, { type: lc(mv?.type), vanish: ev.vanish }); break; }
        case 'damage': {
          const o = cur.live[s] || (cur.live[s] = { uid: ev.uid });
          o.hp = ev.hp; if (ev.maxHp) o.maxHp = ev.maxHp; pushLive();
          const pt = stage.screenPos(s, 0.2);
          const eff = ev.eff ?? 1;
          hud.float(pt, '-' + ev.amount, eff >= 2 ? '#ffd23f' : eff < 1 ? '#c8d0e0' : '#ffffff', eff >= 2 || ev.crit);
          if (firstHit && ev.src === 'move') {
            if (ev.crit) hud.stamp('Critical!', '#ffffff');
            else if (eff >= 2) hud.stamp(eff >= 4 ? 'Super strong!' : 'Strong!', '#ffd23f');
            else if (eff > 0 && eff < 1) hud.stamp('Weak...', '#c8d0e0');
          }
          firstHit = false;
          if (text) hud.log(text, eff >= 2 ? 'good' : '');
          await stage.react('hurt', s, { eff, crit: ev.crit, frac: ev.maxHp ? ev.amount / ev.maxHp : 0.2 });
          break;
        }
        case 'heal': { const o = cur.live[s] || (cur.live[s] = { uid: ev.uid }); o.hp = ev.hp; pushLive(); hud.float(stage.screenPos(s, 0.2), '+' + ev.amount, '#7dff9a'); if (text) hud.log(text, 'good'); await stage.react('heal', s); break; }
        case 'faint': {
          if (text) hud.log(text, s === 0 ? 'bad' : 'good');
          stage.shot('faint', s); await stage.removePet(s, 'faint');
          if (!cur) return;
          if (s === 1) cur.fainted.push(ev.uid);
          await lineWait(0.3); stage.shot('wide'); break;
        }
        case 'status': {
          if (text) hud.log(text, ev.on === false ? 'good' : '');
          if (ev.on !== false) { const L = statusLook(ev.id); await stage.react('status', s, { color: L.c, fx: ev.id === 'singed' ? 'fire' : ev.id === 'chilled' ? 'snowpuff' : ev.id === 'jolted' ? 'lightning' : ev.id === 'dozing' ? 'smoke' : 'sparkle' }); if (ev.id === 'dozing') stage.react('sleep', s); }
          else if (ev.id === 'dozing') stage.react('wake', s);
          pushLive(); await lineWait(0.3); break;
        }
        case 'stat': if (text) hud.log(text); await stage.react('stat', s, { by: ev.by }); pushLive(); break;
        case 'tag': if (text) hud.log(text); await stage.react('stat', s, { by: ev.on === false ? -1 : 1 }); pushLive(); break;
        case 'field': {
          if (text) hud.log(text, 'big');
          if (ev.on !== false) { const ty = FIELD_TYPE[ev.id] || lastMove?.type; stage.shot('field'); await stage.act('field', lastMove?.side ?? 0, { type: lc(ty), color: typeLook(ty).sky }); stage.shot('wide'); }
          else stage.tint(null, 0);
          pushLive(); break;
        }
        case 'hazard': case 'screen': if (text) hud.log(text); if (ev.on !== false && stage.pets[ev.side]) await stage.act(ev.t === 'screen' ? 'guard' : 'field', ev.t === 'screen' ? s : 1 - s, { type: lastMove?.type }); pushLive(); break;
        case 'guard': if (text) hud.log(text); await stage.act('guard', s, { type: lastMove?.type || 'grit' }); break;
        case 'blocked': case 'miss': case 'fail': case 'cant': case 'flinch': if (text) hud.log(text); if (ev.t === 'flinch') await stage.react('flinch', s); await lineWait(0.45); break;
        case 'befriend': {
          cur.hearts = ev.hearts ?? cur.hearts;
          cur.lastTool=ev;
          const tool = E.BEFRIEND_TOOLS?.[ev.tool] || {};
          if (ev.tool && !tool.reusable && store.tools[ev.tool] > 0) { store.tools[ev.tool]--; mark(); }
          await stage.throwAt(ev.tool === 'net' ? 0x9ad8ff : 0xffb03a, ev.gain || 0, !!ev.done);
          if (text) hud.log(text, ev.done ? 'good' : '');
          pushLive();
          if (ev.done) { await stage.react('happy', 1); }
          await lineWait(0.4); break;
        }
        case 'bag': { if (ev.side === 0 && store.bag[ev.id] > 0) { store.bag[ev.id]--; mark(); } if (text) hud.log(text); await stage.react('heal', ev.target != null ? 0 : s); break; }
        case 'flee': if (text) hud.log(text, ev.ok ? '' : 'bad'); await lineWait(0.5); break;
        case 'coins': cur.coins += ev.amount || 0; if (text) hud.log(text); break;
        case 'end': break;
        case 'need': case 'illegal': break;
        default: if (text) { hud.log(text); await lineWait(0.45); }
      }
      if (text && !['damage', 'move', 'switchIn', 'faint', 'field', 'befriend', 'status', 'cant', 'miss', 'fail', 'blocked', 'flee', 'flinch'].includes(ev.t)) await lineWait(0.25);
      if (['damage', 'move', 'status'].includes(ev.t)) await lineWait(0.25 / Math.max(1, sp8() / 2));
    }
    stage.shot('wide');
  }
  function pushLive() { if (cur) hud.update(liveView()); }

  // ------------------------------------------------------------------ start
  B.start = async (spec0 = {}) => {
    if (!alive || cur || B.panel) return null;
    const spec = normalizeSpec(spec0);
    if (!spec) return null;
    if (!B.usable()) {
      if (!store.party.length) { toast(ctx, 'You have no pets yet! Find a starter first.'); if (!starterAsked) { starterAsked = true; offerStarter(); } }
      else toast(ctx, 'All your pets need a rest: visit a healing station.');
      return null;
    }
    const foeParty = spec.foeParty.filter(Boolean);
    if (!foeParty.length) return null;
    const mine = store.party.map((r) => r);
    const field = { ...(spec.field || {}) };
    // the overworld weather becomes the starting sky (15.1)
    if (!field.sky) { const w = lc(ctx.weather?.kind || ctx.weather?.current || ctx.settings?.weather); if (WEATHER_SKY[w]) { field.sky = WEATHER_SKY[w]; field.turns = 3; } }
    const {noItems,inverse}=training.profile();
    let state;
    try {
      state = E.createBattle({ seed: seed('battle' + (++battleN)), format: spec.wild ? 'wild' : 'trainer', sides: [{ name: 'You', party: mine, ai: 2, bag: { ...store.bag, ...(spec.wild && spec.befriend !== 'off' ? store.tools : {}) } }, { name: spec.name, party: foeParty, ai: spec.ai }], rules: { noItems,inverse, ...(spec.rules || {}), ...(spec.wild ? { befriend: spec.befriend || 'normal',storageFull:!roomFor(store) } : {}) }, field: field.sky || field.ground ? field : undefined });
    } catch (e) { console.error('[battle] createBattle', e); toast(ctx, 'The battle could not start.'); return null; }
    // Flush overworld discoveries now. An interrupted battle must never save
    // a partially played turn, partially distributed XP or spent tools.
    if (dirty) B.save();
    cur = { spec, state, wild: !!spec.wild, befriend: spec.befriend, hearts: 0, live: [null, null], used: new Set(), fainted: [], coins: 0, turn: 0, foeSpecies: null, events: [] };
    ctx.battle = B;
    // Real worlds include battle.active in ctx.paused. For a standalone
    // host, claim only a pause which was clear when the battle began.
    if (!ctx.paused) { cur.ownsPause=true; ctx.paused=true; }
    try { ctx.events?.emit?.('battleStart', { spec }); } catch (e) {}
    if (!alive) return null;
    fireRule('battleStart', spec);
    if (!alive) return null;
    let result = null;
    try { result = await runBattle(); } catch (e) { console.error('[battle] run', e); result = { outcome: 'draw', error: true }; }
    finally { await teardown(result); }
    return alive ? result : null;
  };
  function normalizeSpec(s) {
    const out = { name: s.name || 'Wild pet', ai: 0, befriend: s.befriend || 'normal', zone: s.zone || null, entity: s.entity || null, surface: s.surface || 'grass', field: s.field || null, rules: s.rules || null, onEnd: s.onEnd, foeParty: [] };
    let trainer = s.trainer;
    if (trainer && !trainer.isTrainer) {
      const t = B.trainerByName(trainer) || (s.entity?.isTrainer ? s.entity : null);
      if (t) trainer = t;
      else if (typeof trainer === 'string' && !s.species && !s.wild) { const m = /^(.*?)\s*(?:lv\.?|level)\s*(\d+)\s*$/i.exec(trainer.trim()); s = { ...s, wild: { species: m ? m[1] : trainer, level: m ? +m[2] : 10 } }; trainer = null; }
      else trainer = null;
    }
    if (!trainer && s.species && !s.wild) { const m = /^(.*?)\s*(?:lv\.?|level)\s*(\d+)\s*$/i.exec(String(s.species).trim()); s = { ...s, wild: { species: m ? m[1] : s.species, level: m ? +m[2] : num(s.level, 10) } }; }
    if (trainer) {
      if (trainer.rematchReady?.() === false) return null;
      out.repeat = !!trainer.pid && B.isDefeated(trainer.pid);
      out.trainer = trainer; out.entity = trainer; out.name = trainer.trainerName || 'Trainer'; out.ai = trainer.aiTier ?? 1; out.field = trainer.battleField?.() || out.field; out.rules = trainer.battleRules?.() || out.rules;
      out.foeParty = trainer.buildParty?.(B) || [];
      return out;
    }
    if (Array.isArray(s.party) && s.party.length) { out.foeParty = s.party.map((p) => (p.uid ? p : B.makePet(p.species, p.level, p))); out.ai = num(s.ai, 1); out.trainerLike = true; return out; }
    const w = s.wild; if (!w) return null;
    const sp = B.speciesFor(w.species); if (!sp) { console.warn('[battle] unknown species', w.species); return null; }
    out.wild = { ...w, species: sp.id }; out.name = sp.name;
    const lvl = training.level(sp.id,w.level);
    const pet = B.makePet(sp.id, lvl, { shimmer: !!w.shimmer, item:w.item }); if (pet) out.foeParty = [pet];
    return out;
  }
  function arenaFor(spec) {
    const p = ctx.player; const at = (spec.entity?.pos || p?.pos)?.clone?.(); if (!at || !p?.pos) return null;
    // nearest marked arena within 30 m wins
    let best = null, bd = 30 * 30;
    for (const a of reg.arena) { if (a.alive === false || !a.pos) continue; const d = a.pos.distanceToSquared(p.pos); if (d < bd) { bd = d; best = a; } }
    if (best) { const d = best.arenaDir?.() || { x: Math.sin(best.yaw || 0), z: Math.cos(best.yaw || 0) }; return { center: best.pos.clone(), dir: { x: d.x, y: 0, z: d.z }, surface: best.part?.props?.surface || spec.surface, arena: best }; }
    const c = p.pos.clone(); let dx = at.x - p.pos.x, dz = at.z - p.pos.z; const L = Math.hypot(dx, dz);
    if (L < 0.5) { dx = Math.sin(p.yaw || 0); dz = Math.cos(p.yaw || 0); } else { dx /= L; dz /= L; }
    c.x = (p.pos.x + at.x) / 2 + dx * 1.5; c.z = (p.pos.z + at.z) / 2 + dz * 1.5; c.y = p.pos.y;
    return { center: c, dir: { x: dx, y: 0, z: dz }, surface: spec.surface };
  }
  async function runBattle() {
    const spec = cur.spec;
    const A = arenaFor(spec);
    hud.open({ wild: cur.wild });
    if (hud.ok) await hud.wipe(true, 0.35);
    if (!cur) return null;
    if (A) {
      stage.openArena({ center: A.center, dir: new (ctx.player.pos.constructor)(A.dir.x, 0, A.dir.z), surface: A.surface, foeActor: spec.trainer || null, arena: A.arena, speed: B.speed });
      if (spec.entity && !spec.trainer && spec.entity.object3D) { cur.hiddenActor = spec.entity; spec.entity.object3D.visible = false; }
    }
    if (hud.ok) hud.wipe(false, 0.5);
    pushView();
    hud.log(cur.wild ? `A wild ${spec.name} appeared!` : `${spec.name} wants to battle!`, 'big');
    if (spec.repeat && spec.trainer?.rematchLine) hud.log(spec.trainer.rematchLine());
    else if (!cur.wild && spec.trainer?.introLine) hud.log(`${spec.name}: \u201c${spec.trainer.introLine}\u201d`);
    if (!cur.wild && spec.trainer) hud.banner(spec.name, spec.trainer.trainerTitle || 'Trainer battle', '#c83a3a', 1.8);
    await stage.wait(1.0);
    if (!cur) return null;
    // initial switch-ins: the engine may report them in state.log / events, else stage the actives directly
    const init = cur.state.startEvents || cur.state.events || null;
    if (Array.isArray(init) && init.length) await play(init);
    else for (const s of [1, 0]) { let p = null; try { p = E.activePet(cur.state, s); } catch (e) {} if (p) { await play([{ t: 'switchIn', side: s, uid: p.uid, name: petView(p, s).name, species: p.species, hp: p.hp, maxHp: p.maxHp, reason: 'start' }]); } }
    stage.shot('wide');
    let guard = 0;
    while (cur && !E.isOver(cur.state) && guard++ < 400) {
      const st = cur.state;
      const choices = {};
      if (st.phase === 'choose') {
        pushView(); hud.busy(false);
        choices[1] = E.chooseAction(st, 1);
        choices[0] = await askMain(st);
      } else {
        const need = E.needs ? E.needs(st) : (st.need || []);
        for (const n of need) choices[n.side] = n.side === 0 ? await askReplace(st, n.kind) : E.chooseAction(st, 1);
      }
      if (!cur) break;
      hud.busy(true);
      let res; try { res = E.step(st, choices); } catch (e) { console.error('[battle] step', e); break; }
      cur.state = res.state; cur.events.push(...(res.events || []));
      await play(res.events);
      pushView();
    }
    if (!cur) return null;
    hud.busy(true);
    const r = cur.state.result || { winner: null, reason: 'draw' };
    const outcome = r.reason === 'befriend' ? 'befriend' : r.reason === 'flee' ? 'flee' : r.reason === 'wildFled' ? 'wildFled' : r.winner === 0 ? 'win' : r.winner === 1 ? 'lose' : 'draw';
    return { outcome, winner: r.winner, reason: r.reason, turns: cur.state.turn || cur.turn };
  }

  // ------------------------------------------------------------------ after the battle
  function resetStage() {
    const c=cur;
    cur=null;
    stage.close();
    if (!c) return;
    if (c.hiddenActor?.alive !== false && c.hiddenActor?.object3D) c.hiddenActor.object3D.visible=true;
    if (c.ownsPause) ctx.paused=false;
  }
  async function teardown(result) {
    if (!cur) return;
    const c = cur, spec = c.spec;
    try { await afterBattle(c, result || { outcome: 'draw' }); } catch (e) { console.error('[battle] after', e); }
    if (!cur) return;
    if (hud.ok) await hud.wipe(true, 0.35);
    if (!cur) return;
    resetStage();
    hud.close(); if (hud.ok) hud.wipe(false, 0.45);
    B.save();
    if (c.summary) toast(ctx,c.summary);
    try { ctx.events?.emit?.('battleEnd', { result, spec }); } catch (e) {}
    try { spec.onEnd?.(result); } catch (e) { console.error(e); }
    try { spec.trainer?.onBattleEnd?.(result); } catch (e) { console.error(e); }
    try { spec.zone?.onBattleEnd?.(result, spec); } catch (e) { console.error(e); }
    if (result?.outcome === 'lose') whiteout(spec);
  }
  async function afterBattle(c, result) {
    const st = c.state, spec = c.spec;
    // HP / PP / status carry over
    let out = []; try { out = E.exportParty(st, 0) || []; } catch (e) { out = []; }
    for(const r of out){
      const mine=store.party.find(x=>x.uid===r.uid);if(!mine)continue;
      mine.hp=r.hp;mine.status=r.status;mine.moves=r.moves;
      // Equipment returns to its original owner between battles. Null is
      // an actual empty slot. An item stolen in the arena must not be
      // duplicated if its owner also joins the party.
      if(Object.hasOwn(r,'itemStart'))mine.item=r.itemStart;
    }
    if (result.outcome === 'win' || result.outcome === 'befriend') {
      const foes = (() => { let ex = []; try { ex = E.exportParty(st, 1) || []; } catch (e) {} return (spec.foeParty || []).map((rec, i) => ({ ...rec, hp: ex[i]?.hp ?? rec.hp, status: ex[i]?.status ?? null, fainted: !!ex[i]?.fainted })); })();
      if (result.outcome === 'win') {
        if (spec.trainer || spec.trainerLike) { hud.log(`You beat ${spec.name}!`, 'big'); if (spec.trainer?.winLine) hud.log(`${spec.name}: \u201c${spec.trainer.winLine}\u201d`); stage.shot('outro'); }
        else hud.log(`The wild ${spec.name} was defeated!`, 'good');
        await stage.wait(1.0);
      }
      if (!cur) return;
      // Split each reward using the participating and benched pets’ own growth profiles.
      const beaten = result.outcome === 'befriend' ? foes.slice(0, 1) : foes.filter((f) => f.fainted || c.fainted.includes(f.uid) || (f.hp ?? 0) <= 0);
      // These counters come from resolved turns. Skipping an animation,
      // changing the camera or examining a menu cannot affect their totals.
      for(const rec of store.party){
        if(!c.used.has(rec.uid) || !training.profile(rec.species).raising)continue;
        let guard=0;
        for(const ev of c.events){
          if(ev.t==='damage' && ev.side===0 && ev.uid===rec.uid && ev.src==='move' && ev.amount>0 && ev.hp>0)guard++;
        }
        E.addPractice(rec,{guard,fight:result.outcome==='win'&&rec.hp>0?1:0});
      }
      await shareXp(c, beaten);
      if (!cur) return;
      if (result.outcome === 'befriend') { const f0 = foes[0]; if (f0) { delete f0.fainted; await befriended(c, f0); } }
      if (!cur) return;
      if (spec.trainer || spec.trainerLike) store.wins++;
      if (spec.trainer || spec.trainerLike || c.coins>0) await victoryReward(c);
      if (cur) fireRule('battleWon', spec);
    } else if (result.outcome === 'lose') { hud.log('You have no pets left that can battle...', 'bad'); await stage.wait(1.2); if (cur) fireRule('battleLost', spec); }
    else if (result.outcome === 'flee') { hud.log('Got away safely!'); await stage.wait(0.6); }
    else if (result.outcome === 'wildFled') { hud.log(`The wild ${spec.name} ran away!`); await stage.wait(0.6); }
    mark();
  }
  async function shareXp(c, beaten) {
    const gains = training.rewards(store.party,c.used,beaten,!!(c.spec.trainer || c.spec.trainerLike),c.state.rules.noItems);
    // A maker can start a partner at a route's threshold and set XP or
    // local growth to zero. It must still be able to take a ready path.
    if (beaten.length) for (const rec of store.party) {
      const rules=training.profile(rec.species);
      if ((rec.hp??1)<=0 || !training.share(rec,c.used,c.state.rules.noItems) || gains.some(g=>g.rec===rec)) continue;
      const {evolutions}=training.progress(rec);
      const rate=c.spec.trainer || c.spec.trainerLike ? rules.trainerRate : rules.wildRate;
      if (rate && rules.levelCap===50 && !evolutions?.[rec.species]) continue;
      const to=E.evolveTarget(rec,evolutions);
      if(to)gains.push({rec,amount:0,to});
    }
    for (const {rec,amount:amt,to} of gains) {
      if (!cur) return;
      if (to) {await growthChoice(rec,to);continue}
      const progress=training.progress(rec);
      const res=E.gainXp(rec,amt,progress);
      const nm = petName(rec);
      hud.log(`${nm} gained ${amt} XP.`); await stage.wait(0.35);
      for (const lv of res?.levels || []) { if (!cur) return; hud.log(`${nm} grew to level ${lv}!`, 'good'); try { ctx.audio?.play('powerup', { pitch: 1.3, volume: 0.6 }); } catch (e) {} try { ctx.events?.emit?.('petLevel', { rec, lvl: lv }); } catch (e) {} await stage.wait(0.5); }
      for (const l of res?.learned || []) {
        if (!cur) return;
        await offerMove(rec, l.id);
      }
      if (cur && res.evolveTo) await growthChoice(rec,res.evolveTo);
    }
  }
  // Battle state is a turn snapshot. After rewards it has the wrong
  // level, HP and even the wrong partner when the bench learns a move.
  async function showRecipient(rec) {
    if(!cur || !hud.ok)return;
    if(stage.open){
      stage.shot('wide');
      const pet=stage.pets[0];
      if(pet?.rec?.uid!==rec.uid || pet.species?.id!==rec.species)
        await stage.setPet(0,spOf(rec),rec,{entry:true});
    }
    if(!cur)return;
    const view=viewOf(cur.state);
    view.sides[0].pet=petView(rec,0);
    view.sides[0].party=store.party.map(r=>({ko:r.hp<=0,hurt:r.hp>0 && r.hp<E.maxHp(r)/2}));
    hud.update(view);
  }
  async function offerMove(rec, moveId) {
    const mv = E.getMove?.(moveId); if (!mv) return;
    const nm = petName(rec);
    if ((rec.moves || []).some((m) => (m.id || m) === moveId)) { hud.log(`${nm} learned ${mv.name}!`, 'good'); await stage.wait(0.5); return; }
    if ((rec.moves || []).length < 4) { E.exchangeMove(rec,moveId,rec.moves.length); hud.log(`${nm} learned ${mv.name}!`, 'good'); await stage.wait(0.5); return; }
    let forget = -1;
    if (B.auto) { forget = -1; }
    else {
      await showRecipient(rec);if(!cur)return;
      const moves=rec.moves.map(m=>{
        const x=E.getMove(m.id||m)||{};
        return {id:x.id,name:x.name,type:lc(x.type),power:x.power,pp:m.pp??x.pp,maxPp:x.pp,
          acc:x.acc,desc:x.desc||E.describeMove(x.id)||''};
      });
      const a = await hud.ask({ kind: 'learn', pet: nm, move: { id: mv.id, name: mv.name, type: lc(mv.type), power: mv.power, acc:mv.acc,pp:rec.moveUses?.[mv.id]??mv.pp,maxPp:mv.pp, desc: mv.desc || E.describeMove?.(mv.id) || '' }, moves });
      if (!cur) return;
      forget = Number.isInteger(a?.forget) ? a.forget : -1;
    }
    if (forget >= 0 && forget < rec.moves.length) { const old = E.getMove?.(rec.moves[forget].id || rec.moves[forget])?.name || 'its old move'; E.exchangeMove(rec,moveId,forget); hud.log(`1, 2 and... poof! ${nm} forgot ${old} and learned ${mv.name}!`, 'good'); }
    else hud.log(`${nm} did not learn ${mv.name}.`);
    await stage.wait(0.5);
  }
  function changeForm(rec,toId) {
    const from=rec.species;
    E.evolve(rec,toId);
    delete rec.waitForForm;
    store.almanac.seen[toId]=1; store.almanac.owned[toId]=1;
    try { ctx.events?.emit?.('petEvolved',{rec,from,to:toId}); } catch (e) {}
  }
  const withParty = rec => alive && !cur && store.party.includes(rec);
  B.snackPreview = (rec,id)=>{
    const remaining=store.tools[id];
    if(!withParty(rec) || !training.profile(rec.species).raising ||
       !['treat','sweet_treat','spicy_treat'].includes(id) || !(remaining>0))return null;
    const next={...rec,upbringing:{...rec.upbringing}};
    if(!E.addPractice(next,E.practiceFromTreat(id,true)))return null;
    return next;
  };
  B.shareTreat=(rec,id)=>{
    const preview=B.snackPreview(rec,id);
    if(!preview)return false;
    store.tools[id]--;rec.upbringing=preview.upbringing;rec.hp=preview.hp;
    B.save();ctx.audio?.play?.('pop',{pitch:1.35});return true;
  };
  B.chooseForm = (rec,toId) => {
    if (!withParty(rec)) return false;
    const {manual,paths}=training.details(rec);
    if (!manual || !paths.some(p=>p.to===toId && p.ready)) return false;
    changeForm(rec,toId); B.save(); return true;
  };
  B.chooseStyle = (rec,id) => {
    if (!withParty(rec) || !training.profile(rec.species).training || !Object.hasOwn(E.STYLES,id)) return false;
    if (id==='balanced') delete rec.training;
    else rec.training=id;
    B.save(); return true;
  };
  B.recall = (rec,id,slot) => {
    if (!withParty(rec) || !training.details(rec).lessons.some(m=>m.id===id) || !E.exchangeMove(rec,id,slot)) return false;
    B.save(); return true;
  };
  async function growthChoice(rec, toId) {
    const {evolution}=training.profile(rec.species);
    if (evolution==='off') return;
    if (evolution!=='auto') {
      const ready=training.details(rec).paths.filter(p=>p.ready);
      const signature=ready.map(p=>p.to).join(',');
      if (rec.waitForForm===signature) return;
      if (evolution==='ask' && !B.auto) {
        await showRecipient(rec);if(!cur)return;
        const items=ready.map(({to})=>{
          const sp=B.speciesFor(to);
          return {label:sp.name, value:to, sub:sp.types.map(t=>typeLook(t).label).join(' / ')+' · '+sp.archetype+(to===toId?' · natural path':'')};
        });
        items.push({label:'Wait for now',sub:'Choose later in Party',value:null});
        for (;;) {
          toId=await hud.ask({kind:'pick',title:petName(rec)+' is ready to evolve',items});
          if (!cur) return;
          if (!ready.some(p=>p.to===toId)) break;
          const change=statChange(E.calcStats(rec),E.calcStats({...rec,species:toId}));
          const yes=await hud.ask({kind:'confirm',title:'Evolve into '+B.speciesFor(toId).name+'?',
            text:'Permanent. Keep current moves and learn the new form’s future lessons. '+change,
            yes:'Evolve',no:'Back',noFirst:true});
          if (!cur) return;
          if (yes===true) break;
        }
      } else toId=null;
      if (!ready.some(p=>p.to===toId)) {
        if (evolution==='ask' && !B.auto) rec.waitForForm=signature;
        hud.log(petName(rec)+' can evolve in Party.','good'); return;
      }
    }
    const from = spOf(rec), to = B.speciesFor(toId); if (!to) return;
    const nm = petName(rec);
    hud.log(`What? ${nm} is evolving!`, 'big');
    if (stage.open) { await stage.setPet(0, from, rec, { entry: true }); stage.shot('entry', 0); }
    if (!cur) return;
    changeForm(rec,to.id);
    if (stage.open) await stage.evolveFx(0, to, rec);
    if(cur && !B.auto)await showRecipient(rec);
    if (!cur) return;
    hud.banner(`${nm} became ${to.name}!`, (to.types || []).map((t) => typeLook(t).label).join(' / '), hex(typeLook(to.types?.[0]).dark), 2.4);
    hud.log(`${nm} evolved into ${to.name}!`, 'good');
    await stage.wait(1.4);
  }
  async function befriended(c, foe) {
    if (!foe) return;
    const raising=training.profile(foe.species).raising;
    for(const ev of c.events)if(ev.t==='befriend')E.addPractice(foe,E.practiceFromTreat(ev.tool,raising));
    try { E.healRec?.(foe); } catch (e) {}
    foe.met = { level: ctx.level?.name || '', zone: c.spec.zone?.zoneName || '' };
    const sp = spOf(foe);
    const where = addRec(store, foe);
    if (!where) {hud.log('Party and storage are full.','bad');return}
    store.almanac.seen[sp.id] = 1; store.almanac.owned[sp.id] = 1; store.befriended++;
    await stage.removePet(1, 'befriend');
    if (!cur) return;
    const cause=c.lastTool?.favourite?'A favourite treat!':'Three hearts!';
    const whereTo=where.where==='party'?'your party':store.boxNames[where.box];
    c.summary=cause+' '+sp.name+' joined '+whereTo+'.';
    hud.banner(sp.name+' is your friend now!',cause+' Joined '+whereTo+'.','#ff5f8f',2.2);
    hud.log(c.summary,'good');
    try { ctx.audio?.play('oneup', { pitch: 1.1 }); } catch (e) {}
    if (c.hiddenActor) { try { c.hiddenActor._befriended = true; if (c.hiddenActor.part && !c.hiddenActor.isProxy) ctx.despawn?.(c.hiddenActor); else if (c.hiddenActor.object3D) c.hiddenActor.object3D.visible = false; } catch (e) {} c.hiddenActor = null; }
    try { ctx.events?.emit?.('petBefriended', { rec: foe, how: 'battle' }); } catch (e) {}
    fireRule('petBefriended', { ...c.spec, name: sp.name });
    await stage.wait(1.4);
  }
  async function victoryReward(c) {
    const t=c.spec.trainer, prize=(c.spec.repeat?t?.rematchCoins:t?.rewardCoins)??0;
    // The first eligible holder doubles only the trainer's prize. Prize
    // Toss already accounts for Coin Nose, and can scatter coins even
    // outside a trainer battle. Do not amplify those coins a second time.
    const lucky=prize>0 && !c.state.rules.noItems && c.state.sides[0].party.some(
      p=>p.entered && p.itemStart==='lucky_coin');
    const coins=(lucky?2:1)*prize+c.coins;
    if (coins > 0) {
      try { ctx.game?.addCoins?.(coins); } catch (e) {}
      if(lucky)hud.log('Lucky Coin doubled the prize to '+(2*prize)+' coins.','good');
      hud.log('You won '+coins+' coins.','good');await stage.wait(.5);
    }
    if (!cur) return;
    if (t?.badge && !store.badges.includes(t.badge)) { store.badges.push(t.badge); hud.banner(`${t.badgeName || 'Badge'} earned!`, `${t.trainerName} recognises your skill`, '#e8a400', 2.6); hud.log(`You received the ${t.badgeName || 'badge'}!`, 'big'); try { ctx.audio?.play('star'); } catch (e) {} await stage.wait(1.6); }
    if (!cur) return;
    if (t?.pid) store.defeated[t.pid] = true;
    if (!c.spec.repeat && t?.rewardItem && E.BAG_ITEMS?.[t.rewardItem]) { store.bag[t.rewardItem] = (store.bag[t.rewardItem] || 0) + 1; hud.log(`${t.trainerName} gave you a ${E.BAG_ITEMS[t.rewardItem].name}.`); await stage.wait(0.4); }
    if (cur && !c.spec.repeat && t?.flag) { try { ctx.rules?.flags?.set?.(t.flag, true); } catch (e) {} }
  }
  function whiteout(spec) {
    B.healParty();
    const lost = Math.min(ctx.game?.coins || 0, rules.whiteout === false ? 0 : 10);
    if (lost) { try { ctx.game.addCoins(-lost); } catch (e) {} }
    const at = store.heal; const p = ctx.player;
    const tp = (x, y, z, yaw) => { if (typeof p.teleport === 'function') p.teleport({ x, y, z }, Number.isFinite(yaw) ? yaw : undefined); else { p.pos.set(x, y, z); p.body?.vel?.set?.(0, 0, 0); if (Number.isFinite(yaw)) p.yaw = yaw; } try { ctx.camera?.snapBehind?.(); } catch (e) {} };
    if (at?.pos && p?.pos) { try { tp(at.pos[0], at.pos[1] + 0.2, at.pos[2], at.yaw); } catch (e) {} }
    else if (p?.pos && world?.spawnPoint) { try { const s = world.spawnPoint.pos; tp(s.x, s.y + 0.2, s.z); } catch (e) {} }
    toast(ctx, `You hurried back${at ? ' to the healing station' : ''} and your pets were patched up.${lost ? ` (dropped ${lost} coins)` : ''}`);
    void spec;
  }
  function fireRule(trig, spec) {
    const names = [spec?.name, spec?.trainer?.trainerName, spec?.zone?.zoneName, spec?.wild?.species, ...(spec?.trainer ? (spec.trainer.part?.props?.$group ? [].concat(spec.trainer.part.props.$group) : []) : [])].filter(Boolean).map(String);
    const payload = { group: names[0] || null, groups: names, entity: spec?.trainer || spec?.entity || null, zone: spec?.zone?.zoneName || null, trainer: spec?.trainer?.trainerName || null };
    try { ctx.rules?.fire?.(trig, payload); } catch (e) { console.error('[battle] rule', trig, e); }
    if (trig === 'battleWon' && spec?.trainer) { try { ctx.rules?.fire?.('defeatedN', { entity: spec.trainer }); } catch (e) {} }
  }

  // ------------------------------------------------------------------ overworld screens
  const canOpen=()=>alive && !cur && !B.panel;
  B.openParty = async () => canOpen() ? openPartyScreen(B) : null;
  B.openStorage = async () => canOpen() ? openStorageScreen(B) : null;
  B.pickStarter = async (ids, level = 5, o = {}) => {
    if (!canOpen()) return null;
    const sps = (ids || []).map((id) => B.speciesFor(id)).filter(Boolean);
    if (!sps.length) return null;
    const offers = new Map(sps.map(sp => [sp.id, B.starterMoves(sp.id, level)]));
    let pick = null;
    if (B.auto) pick = sps[0];
    else pick = await openStarterPicker(B, sps, level, { ...o, offers });
    if (!alive || !pick) return null;
    const rec = B.givePet(pick.id, level, { how: 'starter', moves: offers.get(pick.id) });
    if (rec) { store.starter = true; B.save(); toast(ctx,'Change who walks with you in Pause → Pet party.'); }
    return rec;
  };
  function offerStarter() {
    // a level with a starter picker part: point to it; otherwise the maker's level settings starter offer
    const st = ext.starter;
    if (st && st.mode === 'give' && st.species?.length) { B.givePet(st.species[0], st.level || 5, { how: 'starter' }); return; }
    if (st && st.mode === 'offer' && st.species?.length) { B.pickStarter(st.species, st.level || 5); return; }
    if (reg.starter?.size) toast(ctx, 'Pick a starter pet at the starter pedestal!');
  }
  B.offerStarter = offerStarter;
  // hatchery / taming bridge: a critter tamed or hatched in the overworld also joins the battle party as its species
  B.speciesForModel = (type) => (E.SPECIES_LIST || []).filter((s) => s.model === type).sort((a, b) => (a.stage || 0) - (b.stage || 0))[0] || null;
  const offTame = ctx.events?.on?.('palTamed', (ev) => {
    if (cur || !ev?.rec) return;
    const src = ev.rec.src; const sp = B.speciesForModel(src) || (() => { const fr = ev?.rec?.franchise; const t = E.FRANCHISE_TYPE?.[fr]; return (E.SPECIES_LIST || []).find((s) => s.fr === fr && s.stage === 0 && s.types[0] === t) || null; })();
    if (!sp) return;
    if (store.party.concat(store.boxes.flat()).some((r) => r.palUid && r.palUid === ev.rec.uid)) return;
    // Let makePet apply the resolved species cap, including a local ceiling
    // above the game default. Publish only the complete, saved identity.
    const lvl = Math.max(3, Math.round((ev.rec.lvl || 1) * 50 / 15));
    const nickname = ev.rec.name && ev.rec.name !== sp.name ? ev.rec.name : '';
    const rec = B.givePet(sp.id, lvl, { how: ev.how === 'hatch' ? 'egg' : 'tamed', toast: false, nickname, palUid:ev.rec.uid });
    if (rec) toast(ctx, `${sp.name} (Lv ${rec.lvl}) also joined ${store.party.includes(rec) ? 'your battle party' : 'storage'}!`);
  });

  // ------------------------------------------------------------------ system hooks
  B.update = (dt) => { if (dirty && !cur && (saveT += dt) > 3) { saveT = 0; B.save(); } };
  B.frameUpdate = (dt) => { try { stage.frame(dt,hud.panelFraction); } catch (e) { console.error('[battle stage]', e); } };
  B.dispose = () => {
    if (!alive) return;
    if (dirty && !cur) B.save();
    alive=false;
    try { offTame?.(); } catch (e) {}
    try { B.panel?.(); } catch (e) {}
    try { resetStage(); } catch (e) {}
    try { hud.dispose(); } catch (e) {}
    if (ctx.battle === B) ctx.battle = null;
  };
  // the level's starter rule: mode 'give' hands the pet over on load
  if (!store.party.length && ext.starter?.mode === 'give' && ext.starter.species?.length) B.givePet(ext.starter.species[0], ext.starter.level || 5, { how: 'starter', toast: false });
  return B;
}
