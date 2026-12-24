// The prompt for the interact key ("E Talk") is always the key and ONE word (w's rule, 2026-12-24): what Lad does, never the name of the
// thing or its price. Anything else worth saying goes on the thing itself, in a toast or in the panel that opens.
//   promptWord(text)               the word that is drawn. Text that comes from a maker or an old level is cut to its first word
//   pressHere(ctx, ent, word, y)   for pieces that read the key themselves (levers, wheels, rides): call it every step while Lad is in
//                                  reach. The prompt stands y metres above the piece (ent.bubbleY, or 2, when left out)
//   pressing(ctx)                  what pressHere asked for in the last moment, or null (ui/hud/dialogue.js draws it)
// Check: dev/qa/successor/promptWords.test.mjs
export function promptWord(text) {
  const w = String(text ?? '').replace(/\{\w+\}|\[\w+\]/g, ' ').replace(/^\s*E(?::|\s{2,})/, ' ').match(/[\p{L}\p{N}][\p{L}\p{N}'\u2019-]*/u);
  return w ? w[0][0].toUpperCase() + w[0].slice(1) : '';
}
export function pressHere(ctx, ent, word, y) {
  if (!ctx || !ent?.pos) return; const t = ctx.time ?? 0, was = ctx._pressHere, hero = ctx.player?.pos;
  if (was && was.ent !== ent && t - was.t < 0.1 && t >= was.t && hero && was.ent.pos.distanceToSquared(hero) <= ent.pos.distanceToSquared(hero)) return; // the nearer one keeps it
  ctx._pressHere = { ent, word, t, y: y ?? ent.bubbleY ?? 2 };
}
export function pressing(ctx) { const p = ctx?._pressHere, t = ctx?.time ?? 0; return p && p.ent.alive !== false && t >= p.t && t - p.t < 0.15 ? p : null; }
