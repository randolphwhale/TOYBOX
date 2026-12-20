import { projectProgress } from '../../../game/PlaySettings.js';
// W3-05 battle world: the player's pet collection (party of 6, 8 storage boxes x 24, almanac, bag, befriending tools, badges,
// defeated trainers) and where it is saved.
//   Inside a game (ctx.save.active): ctx.save.data.party = party records, ctx.save.data.battle = everything else (GameSave keeps
//   unknown top-level keys), committed after each battle / change. Outside a game (editor test play, showcases): one copy per
//   level in module memory, so restarts keep your team for the session and a fresh level starts fresh.
// Records are the engine's pet records (engine/index.js header: {uid, species, nickname, lvl, xp, moves:[{id,pp}], ability, item,
// hp, status, upbringing, branch, shimmer, met}).
export const PARTY_MAX = 6, BOXES = 8, BOX_SIZE = 24;
export const BOX_NAMES = ['Meadow Box', 'Harbour Box', 'Ember Box', 'Moon Box', 'Gear Box', 'Snow Box', 'Candy Box', 'Star Box'];
const MEM = new Map();
const clone = (o) => { try { return structuredClone(o); } catch (e) { return JSON.parse(JSON.stringify(o)); } };
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
export function blankStore(ext = {}) {
  return {
    v: 1, party: [], boxes: Array.from({ length: BOXES }, () => []), boxNames: BOX_NAMES.slice(), almanac: { seen: {}, owned: {} }, badges: [], defeated: {},
    bag: isObj(ext.bag) ? { ...ext.bag } : { potion: 3, super_potion: 1, tonic: 1, revive_bell: 1 },
    tools: isObj(ext.tools) ? { ...ext.tools } : { treat: 6, net: 1, sweet_treat: 2, spicy_treat: 2 },
    starter: false, heal: null, wins: 0, befriended: 0,
  };
}
export function sanitizeStore(d, ext) {
  const s = blankStore(ext); if (!isObj(d)) return s;
  if (Array.isArray(d.party)) s.party = d.party.filter((r) => r && typeof r.species === 'string').slice(0, PARTY_MAX);
  if (Array.isArray(d.boxes)) for (let i = 0; i < BOXES; i++) if (Array.isArray(d.boxes[i])) s.boxes[i] = d.boxes[i].filter((r) => r && typeof r.species === 'string').slice(0, BOX_SIZE);
  if (Array.isArray(d.boxNames)) for (let i = 0; i < BOXES; i++) if (typeof d.boxNames[i] === 'string') s.boxNames[i] = d.boxNames[i].slice(0, 24);
  if (isObj(d.almanac)) { if (isObj(d.almanac.seen)) s.almanac.seen = d.almanac.seen; if (isObj(d.almanac.owned)) s.almanac.owned = d.almanac.owned; }
  if (Array.isArray(d.badges)) s.badges = d.badges.filter((b) => typeof b === 'string');
  if (isObj(d.defeated)) s.defeated = d.defeated;
  if (isObj(d.bag)) s.bag = d.bag; if (isObj(d.tools)) s.tools = d.tools;
  // Old IDs include a process-local counter. After a reload the same seed
  // can produce an existing ID. Keep the first occurrence and reserve valid
  // IDs before repairing the rest so no pet inherits another one's damage.
  const team=allRecs(s), reserved=new Set(team.map(p=>p.uid)), used=new Set();
  for (const rec of team) {
    if(!rec.uid || used.has(rec.uid))rec.uid=freeUid(rec,reserved);
    used.add(rec.uid);reserved.add(rec.uid);
    if(!Array.isArray(rec.moves))rec.moves=[];
  }
  if (typeof d.walkUid==='string' && d.walkUid && s.party.some(p=>p.uid===d.walkUid)) s.walkUid=d.walkUid;
  if (d.hideWalker===true) s.hideWalker=true;
  s.starter = !!d.starter; s.heal = isObj(d.heal) ? d.heal : null; s.wins = +d.wins || 0; s.befriended = +d.befriended || 0;
  return s;
}
const memKey = (ctx) => 'lvl:' + (ctx.level?.name || ctx.level?.id || 'level');
export function loadStore(ctx) {
  const ext = ctx.level?.ext?.battle || {};
  const sv = projectProgress(ctx);
  if (sv) {
    const d = isObj(sv.data.battle) ? sv.data.battle : {};
    return sanitizeStore(clone({ ...d, party: Array.isArray(sv.data.party) && sv.data.party.length ? sv.data.party : d.party }), ext);
  }
  const m = MEM.get(memKey(ctx));
  return m ? sanitizeStore(clone(m), ext) : blankStore(ext);
}
export function saveStore(ctx, s) {
  if (s.walkUid && !s.party.some(r=>r.uid===s.walkUid)) delete s.walkUid;
  const sv = projectProgress(ctx);
  if (sv) {
    const { party, ...rest } = s;
    sv.data.party = clone(party); sv.data.battle = clone(rest);
    try { sv.commit?.(); } catch (e) {}
    return true;
  }
  MEM.set(memKey(ctx), clone(s));
  return false;
}
export function forgetStore(ctx) { MEM.delete(memKey(ctx)); }
// Resolve the destination once for both the pre-spend hint and actual transfer.
export function nextSpace(s) {
  if (s.party.length<PARTY_MAX) return {where:'party'};
  const box=s.boxes.findIndex(row=>row.length<BOX_SIZE);
  return box<0 ? null : {where:'box',box};
}
function freeUid(rec,used) {
  const base=rec.uid || 'pet-'+rec.species;
  if(!used.has(base))return base;
  let n=2;
  while(used.has(base+'-'+n))n++;
  return base+'-'+n;
}
export function addRec(s, rec) {
  const space=nextSpace(s);
  if (space) {
    rec.uid=freeUid(rec,new Set(allRecs(s).map(p=>p.uid)));
    (space.where==='party'?s.party:s.boxes[space.box]).push(rec);
  }
  return space;
}
// A picked record retains its own box index even when the visible box
// changes. Lists stay compact. Dropping in a later empty cell appends.
export function movePet(store,from,to) {
  function row(slot) {
    if (!slot) return null;
    const list=slot.from==='party'?store.party:slot.from==='box' && Number.isInteger(slot.box) && slot.box>=0 && slot.box<BOXES && store.boxes[slot.box];
    const n=slot.from==='party'?PARTY_MAX:BOX_SIZE;
    if(!list || !Number.isInteger(slot.i) || slot.i<0 || slot.i>=n)return null;
    return list;
  }
  const a=row(from),b=row(to);
  if(!a || !b || !a[from.i])return {error:'Pick a pet first.'};
  const rec=a[from.i], other=b[to.i];
  if(!other && a===store.party && b!==a && a.length<=1)return {error:'Keep at least one pet in your party.'};
  if(other){a[from.i]=other;b[to.i]=rec}
  else {a.splice(from.i,1);b.push(rec)}
  const unpinned=store.walkUid && !store.party.some(r=>r.uid===store.walkUid);
  if(unpinned)delete store.walkUid;
  return {index:b.indexOf(rec),unpinned:!!unpinned};
}
export const roomFor = (s) => !!nextSpace(s);
const able = r => (r.hp ?? 1)>0;
export function walkingPet(s,includeHidden=false) {
  if (s.hideWalker && !includeHidden) return null;
  return (s.walkUid && s.party.find(r=>r.uid===s.walkUid && able(r))) || s.party.find(able) || null;
}
export const allRecs = (s) => [...s.party, ...s.boxes.flat()];
