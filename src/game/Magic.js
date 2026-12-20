// Project and room spell choices. This module also runs in the front end,
// before spells or franchise modules have been requested.
const object = x => !!x && typeof x === 'object' && !Array.isArray(x);
const idOf = s => typeof s === 'string' && /^[a-z][a-z0-9_-]{0,95}$/i.test(s)
  && s !== 'constructor' && s !== 'prototype' ? s.replace(/^spell_/, '') : '';
const fields = {
  deckSize: [4, 12, true], handSize: [1, 5, true], manaMax: [1, 300],
  manaRegen: [0, 300], pairWindow: [0, 15], fusionWindow: [0, 15], grandWindow: [0, 15], grandCooldown: [0, 300],
};
const limits = { mana: [0, 300], cooldown: [0, 300], level: [1, 3, true] };
function numbers(out, src, schema) {
  for (const [key, [lo, hi, integer]] of Object.entries(schema)) {
    const value = src[key];
    if ((typeof value !== 'number' && typeof value !== 'string') || value === '' || !Number.isFinite(+value)) continue;
    out[key] = Math.max(lo, Math.min(hi, integer ? Math.round(+value) : +value));
  }
}
export function magicSettings(src) {
  const out = {};
  if (!object(src)) return out;
  numbers(out, src, fields);
  for (const key of ['overcast','spellsOff']) if (typeof src[key] === 'boolean') out[key] = src[key];
  for (const [key, values] of [['spellMode',['bar','deck']],['fusion',['tome','on','discovered-only','off']]]) {
    if (values.includes(src[key])) out[key] = src[key];
  }
  for (const key of ['schools','startSpells','startDeck']) {
    // Keep excess authored entries for rooms that expand capacity later.
    if (Array.isArray(src[key])) out[key] = src[key].map(idOf).filter(Boolean).slice(0,512);
  }
  if (typeof src.openingSpell === 'string') out.openingSpell = idOf(src.openingSpell);
  if (object(src.spellTerrain)) {
    const a = src.spellTerrain, t = {};
    if (['vanish','boost'].includes(a.expiry)) t.expiry = a.expiry;
    if (typeof a.waitForEmpty === 'boolean') t.waitForEmpty = a.waitForEmpty;
    if (typeof a.channel === 'string') t.channel = a.channel.slice(0,96);
    if (Object.keys(t).length) out.spellTerrain = t;
  }
  if (object(src.spellRules)) {
    const table = {};
    for (const [key, a] of Object.entries(src.spellRules)) {
      const id = idOf(key);
      if (!id || !object(a)) continue;
      const row = {};
      numbers(row,a,limits);
      if (typeof a.blocked === 'boolean') row.blocked = a.blocked;
      if (['A','B',''].includes(a.twist)) row.twist = a.twist;
      if (Object.keys(row).length) table[id] = row;
    }
    if (Object.keys(table).length) out.spellRules = table;
  }
  return out;
}

// Arrays replace, including an empty list. A local legacy starting bar
// outranks an inherited opening deck. Per-card properties inherit separately.
export function inheritMagic(parent, local) {
  const a = magicSettings(parent), b = magicSettings(local);
  if (!b.startSpells && Array.isArray(local?.startLoadout?.spells)) {
    b.startSpells = magicSettings({startSpells:local.startLoadout.spells}).startSpells;
  }
  if (b.startSpells && !b.startDeck) delete a.startDeck;
  const out = {...a,...b};
  if (a.spellTerrain && b.spellTerrain) out.spellTerrain = {...a.spellTerrain,...b.spellTerrain};
  if (a.spellRules && b.spellRules) {
    out.spellRules = {...a.spellRules};
    for (const [id, row] of Object.entries(b.spellRules)) out.spellRules[id] = {...a.spellRules[id],...row};
  }
  return out;
}
export function startingSpells(st) {
  if (st.spellMode === 'deck' && Array.isArray(st.startDeck)) return st.startDeck;
  if (Array.isArray(st.startSpells)) return st.startSpells;
  return Array.isArray(st.startLoadout?.spells) ? st.startLoadout.spells : [];
}
