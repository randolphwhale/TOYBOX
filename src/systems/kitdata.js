// W4-INT: franchise-facing data registries for the Wave 3 kits (CONTRACTS3 19). A LEAF module (no imports): franchise chunks and
// palette part files may import it statically, and the kit engines (src/kits/<name>/**, loaded on demand) read it, so neither side
// imports the other (franchise chunks must never import a kit chunk; importing kits/load.js from a franchise re-creates the
// kits -> registry -> franchises -> meadow import cycle in Node).
//
//   defineLegendCard(franchise, {id, name, cost, power, hp?, keyword?, text?, art?, kw?, fx?, flavour?})
//       a hand-authored Legendary toy card in that franchise's set (cards kit). `keyword` is a flavour keyword shown as
//       "<Keyword>: <text>"; `kw` ({keywordId: n}, ids of src/kits/cards/data.js KEYWORDS) and `fx` (card effect records) give it
//       real rules; `art` = a part id whose model is the card art (default: the card id when that is a part).
//   defineLootTable(franchise, name, table)       an RPG loot table usable in every level (level.ext.rpg.loot[name] still wins)
//   defineFurniture(franchise, spec) -> part def  home furniture outside the built-in sets; spec = {id, label, size [w,h,d], layer
//       (floor|surface|wall|rug|ceiling), verb?, price?, top?, desc?, build(kit, f, part) -> Object3D}. Put the returned def in the
//       franchise's defs (it is a normal 'home_f_<id>' part); src/parts/kit_home.js fills in colliders / create / the mesh fallback.
//   defineFish(franchise, fish) / defineBug(franchise, bug)   extra catchables (same records as src/kits/home/data/nature.js)
//   defineBagItem(franchise, {id, label, icon?, desc?, value?, group?, use?})   an RPG bag item (HOOKS3 w4_champ): quest `collect`
//       targets, loot, shop and rewards accept its id; `use` = an engine use record (src/kits/rpg/data/items.js verbs: heal, mana, ...)
//       makes it a usable 'tool' (group defaults to 'tool' with a use, else 'key'); icon = a ui/rpg/icons key (default the group)
//   kitData(kind) -> live list / map, kitDataVersion() (bumps on every define), onKitData(fn) -> unsubscribe
const norm = (s) => String(s ?? '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
let version = 0;
const listeners = new Set();
const bump = (kind, rec) => { version++; for (const fn of [...listeners]) { try { fn(kind, rec); } catch (e) { console.error('[kitdata] listener', e); } } return rec; };
export const kitDataVersion = () => version;
export function onKitData(fn) { if (typeof fn !== 'function') return () => {}; listeners.add(fn); return () => listeners.delete(fn); }

export const LEGEND_CARDS = []; // [{id, fr, name, cost, pow, hp, keyword, text, art, kw, fx, flavour}]
export function defineLegendCard(franchise, spec = {}) {
  const id = spec.id ? String(spec.id) : franchise + '_legend_' + norm(spec.name);
  if (!franchise || !spec.name) return null;
  const cost = Math.max(1, Math.min(10, Math.round(+spec.cost || 5)));
  const pow = Math.max(0, Math.round(+(spec.power ?? spec.pow ?? cost)));
  const hp = Math.max(1, Math.round(+(spec.hp ?? Math.max(1, 2 * cost + 4 - pow))));
  const rec = { id, fr: franchise, name: String(spec.name), cost, pow, hp, keyword: spec.keyword || '', text: spec.text || '', art: spec.art || id,
    kw: { ...(spec.kw || {}) }, fx: Array.isArray(spec.fx) ? spec.fx.slice() : [], flavour: spec.flavour || '' };
  const i = LEGEND_CARDS.findIndex((c) => c.id === id); if (i >= 0) LEGEND_CARDS[i] = rec; else LEGEND_CARDS.push(rec);
  return bump('legend', rec);
}

export const LOOT_TABLES = {}; // name -> table (+ franchise)
export function defineLootTable(franchise, name, table) {
  if (!name || !table || !Array.isArray(table.entries)) return null;
  const rec = { label: table.label || name, ...table, franchise: franchise || '' };
  LOOT_TABLES[name] = rec; return bump('loot', rec);
}

export const FURNITURE_EXTRA = []; // furniture records (same shape as kit_home FURNITURE entries) + build
const furnHooks = {}; // installed by src/parts/kit_home.js: {colliders(f), create(part, ctx), mesh(f) -> buildMesh, custom(kit,f,part)}
// A pack can register before the Home catalogue has loaded in a headless
// world. Fill in the same maker fields in place regardless of module order.
const pendingFields=new Map();
export function setFurnitureHooks(h) {
  Object.assign(furnHooks,h);
  if(!h.fields)return;
  for(const [f,{props,custom}] of pendingFields)Object.assign(props,h.fields(f),custom);
  pendingFields.clear();
}
export function defineFurniture(franchise, spec = {}) {
  if (!spec.id || !Array.isArray(spec.size)) return null;
  const id = String(spec.id);
  const f = { id, label: spec.label || id, set: spec.set || franchise, fr: franchise, slot: spec.slot || 'extra', builder: spec.builder || 'extra', size: spec.size.slice(0, 3),
    layer: spec.layer || 'floor', verb: spec.verb || '', price: spec.price ?? 120, top: spec.top ?? 0, group: spec.set || franchise, accent: spec.accent ?? 0xc48a52,
    desc: spec.desc || spec.description || `${spec.label || id} (${franchise} furniture)`, build: spec.build || null, part: 'home_f_' + id };
  const i = FURNITURE_EXTRA.findIndex((x) => x.id === id); if (i >= 0) FURNITURE_EXTRA[i] = f; else FURNITURE_EXTRA.push(f);
  const props=furnHooks.fields?furnHooks.fields(f):{
    solidity:{type:'select',label:'Collision',options:['automatic','pass through','full box','top only'],default:'automatic'}
  };
  Object.assign(props,spec.props);
  if(!furnHooks.fields)pendingFields.set(f,{props,custom:spec.props});
  bump('furniture', f);
  return {
    id: f.part, category: 'items', kit: 'home', label: f.label, description: f.desc, homeFurniture: f.id, franchise,
    tags: ['home', 'cosy', 'furniture', 'decor', franchise, f.layer, f.verb || 'decor', ...(spec.tags || [])],
    size: f.size.slice(), scaleMode: 'uniform', scaleLimits: [0.25, 6],
    props,
    buildMesh: (part, kit) => (f.build ? (furnHooks.custom?furnHooks.custom(kit,f,part):f.build(kit,f,part)) : furnHooks.mesh ? furnHooks.mesh(f)(part, kit) : kit.box(f.size[0], f.size[1], f.size[2], f.accent)),
    colliders: (part) => (furnHooks.colliders ? furnHooks.colliders(f,part) : []),
    create: (part, ctx) => furnHooks.create?.(part, ctx),
  };
}

export const FISH_EXTRA = [];
export const BUGS_EXTRA = [];
const rarityOf = (v) => (v >= 400 ? 'legend' : v >= 120 ? 'rare' : v >= 40 ? 'uncommon' : 'common');
export function defineFish(franchise, x = {}) {
  if (!x.name) return null; const value = +x.value || 20;
  const rec = { hab: 'pond', when: 'any', wx: 'any', pat: 'tugger', size: 2, cm: [10, 30], color: 0x8aa0b8, fact: '', ...x, id: x.id || 'fish_' + norm(x.name), fr: franchise, value, rarity: x.rarity || rarityOf(value), kind: 'fish' };
  const i = FISH_EXTRA.findIndex((f) => f.id === rec.id); if (i >= 0) FISH_EXTRA[i] = rec; else FISH_EXTRA.push(rec);
  return bump('fish', rec);
}
export function defineBug(franchise, x = {}) {
  if (!x.name) return null; const value = +x.value || 20;
  const rec = { cls: 'flutter', host: 'flower', when: 'any', wx: 'any', color: 0x8ab85a, fact: '', ...x, id: x.id || 'bug_' + norm(x.name), fr: franchise, value, rarity: x.rarity || rarityOf(value), kind: 'bug' };
  const i = BUGS_EXTRA.findIndex((f) => f.id === rec.id); if (i >= 0) BUGS_EXTRA[i] = rec; else BUGS_EXTRA.push(rec);
  return bump('bug', rec);
}
export const BAG_ITEMS_EXTRA = [];
export function defineBagItem(franchise, x = {}) {
  if (!x.id || !x.label) return null; const use = x.use && typeof x.use === 'object' ? { ...x.use } : null; const group = x.group || (use ? 'tool' : 'key');
  const rec = { id: String(x.id), group, label: String(x.label), desc: x.desc || x.description || '', value: +x.value || 0, use, icon: x.icon || group, fr: franchise };
  const i = BAG_ITEMS_EXTRA.findIndex((f) => f.id === rec.id); if (i >= 0) BAG_ITEMS_EXTRA[i] = rec; else BAG_ITEMS_EXTRA.push(rec);
  return bump('bagItem', rec);
}
export const kitData = (kind) => ({ legend: LEGEND_CARDS, loot: LOOT_TABLES, furniture: FURNITURE_EXTRA, fish: FISH_EXTRA, bug: BUGS_EXTRA, bagItem: BAG_ITEMS_EXTRA }[kind] || null);
