// Species: an enemy's kind and main colour, saved with a name, so that every enemy of that kind and colour is as strong and holds the same
// (w, 24 December 2026: "as if the color swap is another species"). Shared by the editor (editor/species.js) and play (play/World.js).
//
//   settings.species, in a level and for a whole game (game.options.species): { <id>: record }. A level's record wins; null takes it away
//   record = { name, kind: 'enemy_walker', keys: ['body', '8a5a2e'], orig: '#8a5a2e', hex: '#d03030' | null, ...what it carries }
//     keys   where $look keeps the main colour of that model; orig: its colour as made; hex: the species' colour, null for as made
//   It carries: $lvl, $hp, $power, $xp (systems/enemyLevels.js), $rank from before, $inside. An enemy's own setting always wins over them.
//   props.$species = false: only the colour, not the species.
import { nowKind } from '../systems/pieceEra.js';
export const CARRIES = ['$lvl', '$rank', '$hp', '$power', '$xp', '$inside'];
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v), hex6 = (v) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : null);

// the main colour a piece was given, or null when it is as made
export function paintOf(look, { keys = [], orig = null } = {}) {
  for (const k of keys) { const v = hex6(look?.colors?.[k]) || hex6(look?.palette?.[k]); if (v) return v === hex6(orig) ? null : v; }
  return null;
}
export const looksLike = (part, s0, s = s0.kind === part.type ? s0 : nowKind(s0)) => s.kind === part.type && paintOf(part.props?.$look, s) === hex6(s.hex);
// the species a placed enemy has the colours of: [id, record], also when it is told to be the colour only
export function speciesLike(part, all) { if (all) for (const id in all) if (all[id] && looksLike(part, all[id])) return [id, all[id]]; return null; }
export const speciesOf = (part, all) => (part?.props?.$species === false ? null : speciesLike(part, all));
// what its species gives a piece: only what it does not say itself. An older loot table of its own counts as what is inside
export function given(part, s) {
  const p = part.props || {}, out = {}; if (s) for (const k of CARRIES) if (s[k] !== undefined && p[k] === undefined && !(k === '$inside' && p.$loot)) out[k] = s[k];
  return out;
}
// The piece as it plays: with what its species gives. The piece itself when there is none
export function asSpecies(part, all) { const s = speciesOf(part, all)?.[1]; if (!s) return part; const g = given(part, s); return Object.keys(g).length ? { ...part, props: { ...part.props, ...structuredClone(g) } } : part; }

export function mergeSpecies(...layers) { const out = {}; for (const l of layers) if (isObj(l)) Object.assign(out, l); for (const k in out) if (!out[k]) delete out[k]; return out; }
const num = (v, lo, hi) => (Number.isFinite(+v) && v !== null && v !== '' ? Math.min(hi, Math.max(lo, +v)) : undefined);
export function cleanSpecies(all) {
  const out = {}; if (isObj(all)) for (const [id, s] of Object.entries(all).slice(0, 300)) {
    if (!/^[\w-]{1,60}$/.test(id)) continue; if (s === null) { out[id] = null; continue; } if (!isObj(s) || typeof s.kind !== 'string') continue;
    const r = { name: String(s.name || 'Species').slice(0, 40), kind: s.kind, keys: (Array.isArray(s.keys) ? s.keys : []).filter((k) => typeof k === 'string').slice(0, 40), orig: hex6(s.orig), hex: hex6(s.hex) };
    const lvl = num(s.$lvl, 1, 50), hp = num(s.$hp, 0.1, 50), power = num(s.$power, 0.1, 20); if (lvl) r.$lvl = Math.round(lvl); if (hp && hp !== 1) r.$hp = hp; if (power && power !== 1) r.$power = power; const xp = num(s.$xp, 0, 50); if (xp !== undefined && xp !== 1) r.$xp = xp;
    if (s.$rank === 'elite' || s.$rank === 'boss') r.$rank = s.$rank; if (isObj(s.$inside)) r.$inside = s.$inside; out[id] = r;
  }
  return Object.keys(out).length ? out : null;
}
// only those a level has the kind of: a game may know hundreds
export function speciesIn(all, level) { const text = JSON.stringify([level.parts, level.ext?.rules]), out = {}; for (const id in all) if (text.includes(JSON.stringify(all[id].kind))) out[id] = all[id]; return Object.keys(out).length ? out : undefined; }
