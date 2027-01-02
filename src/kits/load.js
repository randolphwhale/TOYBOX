// Wave 3 kit loader (CONTRACTS3.md section 17). Kits are opt-in game systems under src/kits/<name>/ built into
// assets/kit-<name>.js. Their palette part defs live in src/parts/kit_*.js (G0.5: bodies in the kit chunk too, light stubs in app
// via src/packs, CONTRACTS3 20); the heavy engines and data
// load on demand: registry.ensureFor(level) also awaits ensureKits(level), and World installs every loaded kit the level
// uses on ctx.kits.<name> (install(ctx, world) once per World build).
// API: kitsFor(level) -> [names the level needs that are not loaded], ensureKits(level|names) -> Promise,
//      getKit(name) -> module | null, isKitLoaded(name), KIT_NAMES, kitUsed(name, level), installKits(ctx, world, level).
import { eachInside } from '../parts/insideRules.js';
import { eachTablePiece, tablesOf } from '../parts/lootRules.js';
import { needsHome, isHomePiece } from '../systems/furniture.js';
import { isKartPiece } from '../parts/ownKarts.js';
export const KIT_NAMES = ['kart', 'battle', 'cards', 'home', 'rpg', 'challenge', 'quest', 'view', 'mode', 'puzzle'];
// part-type prefixes per kit (a part whose type starts with one makes the level use that kit); level.ext[<name>] does too
export const KIT_PREFIX = { kart: ['kart_', 'kt_'], battle: ['bt_'], cards: ['card_'], home: ['home_'], rpg: ['rpg_'], challenge: ['ch_'], quest: ['mv_'], view: ['vw_'], mode: ['md_'], puzzle: ['pz_'] };
const IMPORTERS = {
  kart: () => import('./kart/index.js'), battle: () => import('./battle/index.js'), cards: () => import('./cards/index.js'),
  home: () => import('./home/index.js'), rpg: () => import('./rpg/index.js'), challenge: () => import('./challenge/index.js'),
  quest: () => import('./quest/index.js'), view: () => import('./view/index.js'), mode: () => import('./mode/index.js'),
  puzzle: () => import('./puzzle/index.js'),
};
/* @eager-begin: Node only. vite.config.js replaces everything up to @eager-end with `const EAGER = null;` */
import * as k_kart from './kart/index.js';
import * as k_battle from './battle/index.js';
import * as k_cards from './cards/index.js';
import * as k_home from './home/index.js';
import * as k_rpg from './rpg/index.js';
import * as k_challenge from './challenge/index.js';
import * as k_quest from './quest/index.js';
import * as k_view from './view/index.js';
import * as k_mode from './mode/index.js';
import * as k_puzzle from './puzzle/index.js';
const EAGER = { kart: k_kart, battle: k_battle, cards: k_cards, home: k_home, rpg: k_rpg, challenge: k_challenge, quest: k_quest, view: k_view, mode: k_mode, puzzle: k_puzzle };
/* @eager-end */
const loaded = new Map(EAGER ? Object.entries(EAGER) : []);
const loading = new Map();
const extraUse = new Set(); // kits forced on (e.g. a game project's systems, or a part's def.kits = ['battle'])
export const isKitLoaded = (n) => loaded.has(n);
export const getKit = (n) => loaded.get(n) || null;
export function useKit(n) { if (KIT_NAMES.includes(n)) extraUse.add(n); }
// Discovery runs before lazy definitions exist. Resolve placed and scripted parts
// with the same conventions, including franchise-prefixed skins.
const prefixKit = new Map(Object.entries(KIT_PREFIX).flatMap(([k, names]) => names.map(n => [n, k])));
const ALONE = new Set(['rpg_level_zone', 'rpg_level_gate', 'rpg_stat_shrine']); // these work without the kit their name belongs to (systems/toughness.js, play/growth.js)
const byId = (type) => ALONE.has(type) ? undefined : prefixKit.get(type.slice(0, type.indexOf('_') + 1)) || (isKartPiece(type) ? 'kart' : isHomePiece(type) ? 'home' : undefined);
const actions = {
  battle: 'givePet healParty startBattle',
  cards: 'giveCardPack giveCard giveLint openBinder startDuel',
  quest: 'giveAbility takeAbility revealMap',
  view: 'setView setLayer',
  puzzle: 'resetPuzzle undoPuzzle solvePuzzle',
  mode: 'addScore setRound endGame',
  rpg: 'startQuest giveRpgItem',
  kart: 'startRace kartGiveItem kartBoost kartSlow kartCoins kartSetLaps kartEndRace kartRestart kartTow kartSetDifficulty'
};
const actionKit = new Map(Object.entries(actions).flatMap(([k, names]) => names.split(' ').map(n => [n, k])));
// Prices and quantities are encoded alongside IDs, so a normal exact-ID
// scan of the level cannot see the parts that a counter can dispense.
export function vendorItems(type, stock) {
  if (!(type === 'vendor_stall' || type?.startsWith?.('shop_')) || typeof stock !== 'string') return [];
  return stock.split(/[,;\n]+/).map(s => s.split(/[:@]/, 1)[0].trim()).filter(Boolean);
}
// running = true: only the kits that must run in play. Plain furniture is drawn by the Home kit but does not start it.
function requiredKits(level, running = false) {
  const used = new Set();
  if (!level) return used;
  for (const name of KIT_NAMES) {
    const value = level.ext?.[name];
    if (value && (typeof value !== 'object' || Object.keys(value).length)) used.add(name);
  }
  function part(type, props) {
    if (typeof type !== 'string') return;
    const k = byId(type);
    if (k) { if (!(running && k === 'home' && !needsHome(type, props, level))) used.add(k); }
    else if (/^[a-z]+_kt_|^crumb_kh_/.test(type)) used.add('kart');
    else if (/^[a-z]+_pz_/.test(type)) used.add('puzzle');
    if (type === 'rpg_level_gate' && ['quest', 'item'].includes(props?.need)) used.add('rpg'); // it asks for a quest or an item
    if (props?.stock) for (const id of vendorItems(type, props.stock)) part(id);
    if (Array.isArray(props?.$inside?.items)) for (const it of props.$inside.items) part(it?.piece, it?.props);
    eachTablePiece(props?.$inside?.table, (it) => part(it.piece, it.props));
    if (props && ((type === 'realm_reward_chest' && props.loot === 'rpg') ||
        ((type === 'vendor_stall' || type.startsWith('shop_')) && /(?:^|[,;\n])\s*rpg\s*:/.test(props.stock)) ||
        (props.$loot && level.settings?.systems?.rpg?.enemies !== false))) used.add('rpg');
  }
  for (const p of level.parts || []) part(p?.type, p?.props);
  for (const t of Object.values(tablesOf(level))) eachTablePiece(t, (it) => part(it.piece, it.props));
  for (const s of Object.values(level.settings?.species || {})) eachInside({ $inside: s?.$inside }, (it) => part(it.piece, it.props)); // what a species holds
  const seen = new Set();
  function scan(x, depth = 0) {
    if (!x || typeof x !== 'object' || depth > 18 || seen.has(x)) return;
    seen.add(x);
    if (Array.isArray(x.do)) for (const action of x.do) {
      if (typeof action === 'string') scan({ do: action.trim() }, depth + 1);
    }
    const verb = x.do;
    if (typeof verb === 'string') {
      const kit = actionKit.get(verb);
      if (kit) used.add(kit);
      if (/^rpg[A-Z]/.test(verb)) used.add('rpg');
      if (verb === 'spawn') part(x.part ?? x.type ?? x.value, x.props);
    }
    for (const value of Object.values(x)) scan(value, depth + 1);
  }
  scan(level.ext?.rules);
  scan(level.ext?.dialogues);
  return used;
}
// the system a piece belongs to by its id, for the ten kits (game/systems.js adds the systems that are not kits)
export function kitOfType(type) {
  return typeof type === 'string' ? byId(type) || (/^[a-z]+_kt_|^crumb_kh_/.test(type) ? 'kart' : /^[a-z]+_pz_/.test(type) ? 'puzzle' : null) : null;
}
export function kitUsed(name, level) { return requiredKits(level).has(name); }
export function kitsFor(level, all = false, running = false) {
  const used = requiredKits(level, running);
  return KIT_NAMES.filter(n => (all || !loaded.has(n)) && (extraUse.has(n) || used.has(n) || level?.settings?.systems?.[n]?.on === true));
}
export function ensureKits(arg) {
  const names = Array.isArray(arg) ? arg : kitsFor(arg);
  return Promise.all(names.filter((n) => !loaded.has(n) && IMPORTERS[n]).map((n) => {
    if (!loading.has(n)) loading.set(n, IMPORTERS[n]().then((m) => { loaded.set(n, m); loading.delete(n); try { globalThis.dispatchEvent?.(new CustomEvent('toybox:kit', { detail: { kit: n } })); } catch (e) {} return m; }, (e) => { loading.delete(n); console.warn('[kits] failed to load', n, e); }));
    return loading.get(n);
  }));
}
export function installKits(ctx, world, level) {
  ctx.kits = ctx.kits || {};
  for (const n of kitsFor(level, true, true)) {
    if (level?.settings?.systems?.[n]?.on === false) continue; // turned off in Systems & displays: World builds its pieces as scenery
    const m = loaded.get(n); if (!m) continue;
    try { ctx.kits[n] = (m.install || m.default?.install)?.(ctx, world) || { id: n }; } catch (e) { console.error('[kits] install', n, e); }
  }
  return ctx.kits;
}
