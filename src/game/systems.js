// Which systems a level uses and why, and which pieces are only scenery because their system is off (the list itself: systemsList.js).
import { KIT_NAMES, kitsFor, kitOfType } from '../kits/load.js';
import { needsHome, isHomePiece } from '../systems/furniture.js';
import { registry } from '../registry.js';
import { weaponInfo } from '../systems/weapons.js';
import { isOff, isOn } from './systemsRecord.js';
import { SYSTEMS, SYSTEM } from './systemsList.js';

// ---------------------------------------------------------------- pieces
const byPiece = SYSTEMS.filter((s) => s.piece);
export function systemOfType(type) { const k = kitOfType(type); if (k) return k; return byPiece.find((s) => s.piece.test(type || ''))?.id || null; }
// World: is this piece only scenery here, because its system is off?
export function sceneryType(type, settings, props) {
  const s = settings?.systems; if (!s) return false;
  if (isHomePiece(type) && !needsHome(type, props, { settings })) return false; // plain furniture is no part of the home system
  const id = systemOfType(type); return !!id && isOff(settings, id) && !SYSTEM[id]?.quiet;
}

// ---------------------------------------------------------------- what a level uses, and why
// -> Map id -> { types: [piece types], why: 'text' | '' }. `settings.systems` must be the merged rows (forPlay.settingsOf).
export function systemsIn(level, game = null) {
  const out = new Map(); const add = (id, type, why) => { let r = out.get(id); if (!r) out.set(id, (r = { types: [], why: '' })); if (type && !r.types.includes(type)) r.types.push(type); if (why && !r.why) r.why = why; };
  for (const p of level.parts || []) { const id = systemOfType(p?.type); if (id && (id !== 'home' || needsHome(p.type, p.props, level))) add(id, p.type); }
  // kits: the loader decides (settings, rules, dialogues, shops, enemies with a level)
  const running = new Set(kitsFor(level, true, true));
  for (const k of KIT_NAMES) {
    if (!running.has(k)) { if (!isOff(level.settings, k) || !out.has(k)) out.delete(k); continue; }
    if (out.has(k)) continue;
    const only = (o) => kitsFor({ settings: { systems: { rpg: level.settings?.systems?.rpg } }, ...o }, true, true).includes(k);
    const part = (level.parts || []).find((p) => (p?.props?.$lvl || p?.props?.$rank || p?.props?.$loot || p?.props?.stock || p?.props?.loot) && only({ parts: [p] }));
    if (part) { add(k, part.type, part.props.$lvl || part.props.$rank || part.props.$loot ? 'an enemy with a level' : ''); continue; }
    add(k, null, only({ ext: { rules: level.ext?.rules, dialogues: level.ext?.dialogues } }) ? 'a rule' : level.ext?.[k] && only({ ext: { [k]: level.ext[k] } }) ? 'its settings' : 'you turned it on');
  }
  for (const s of SYSTEMS) {
    if (s.uses) { let w = false; try { w = s.uses(level, game, look); } catch (e) { w = false; } if (w) add(s.id, null, w); }
    if (isOn(level.settings, s.id) && !out.has(s.id)) add(s.id, null, 'you turned it on');
    if (s.alone && !out.has(s.id)) add(s.id, null, '');
  }
  return out;
}
// ---------------------------------------------------------------- what Lad needs to see
// can this weapon or tool run out (ammo, fuel)? One that is not loaded yet counts as yes: a display too many beats one too few.
export function runsOut(id) { const w = id && registry.getWeapon(id); return !!id && (!w || w.tool === 'jetpack' || w.clip > 0 || Number.isFinite(w.ammo) || Number.isFinite(w.maxAmmo)); }
const usesMana = (id) => { const w = id && registry.getWeapon(id); try { return !!w && weaponInfo(w)?.family === 'staves'; } catch (e) { return false; } }; // holding attack with a staff
export const look = { runsOut, usesMana, cat: (t) => registry.getDef(t)?.category, name: (t) => registry.getDef(t)?.label || t };
// -> Map id -> why Lad needs that display here, in words. `level` with its merged settings (forPlay.settingsOf), like systemsIn.
export function neededIn(level, game = null) {
  const out = new Map();
  for (const s of SYSTEMS) {
    if (!s.el || !s.need || isOff(level.settings, s.id)) continue;
    if (s.kit ? !runs(s.id, level, level.settings) : false) continue;
    let why = false; try { why = s.need(level, look, game); } catch (e) { why = false; }
    if (why) out.set(s.id, why);
  }
  return out;
}
// is this system running in the level? (its merged rows, forPlay.settingsOf)
export const runs = (id, level, settings) => !isOff(settings, id) && kitsFor({ ...level, settings }, true, true).includes(id);
