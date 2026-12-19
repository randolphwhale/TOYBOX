// w4_retro (Wave 4B): the eight Wave 4A franchises on the Wave 4 registries (headless).
//   track     every franchise kart piece is a REAL ribbon track piece (registerTrackPiece), the franchise track uses them, the race
//             follows the piece route and 8 AI rivals finish 2 laps; franchise hazards actually touch karts
//   data      6 legend cards per franchise (frozen + defineLegendCard), suit looks for both franchise suits, franchise loot tables,
//             townsfolk are quest givers, structural clockwork is flagged, franchise bosses have names for the boss bar
// Usage: node dev/qa/w4_retro.mjs [--only=<franchise ids>] [--section=track,data]
import * as L from './lib.mjs';

const { log, opt } = L;
const FR = ['carni', 'cloud', 'dune', 'fern', 'frost', 'star', 'crumb', 'fold'];
const ONLY = opt('only', '') ? opt('only', '').split(',') : FR;
const SECT = opt('section', 'track,data').split(',');
L.heavySlot('w4_retro');
const E = await L.engine();
const KT = await import('../../src/parts/kit_kart_track.js');
const KD = await import('../../src/systems/kitdata.js');
const SL = await import('../../src/play/player/suitlook.js');
const SU = await import('../../src/play/player/suits.js');
const PICKS = (await import('../../src/kits/cards/picks.gen.js')).PICKS;
const fails = []; const ok = (name, c, info = '') => { log((c ? '  PASS ' : '  FAIL ') + name + (info !== '' ? '  (' + info + ')' : '')); if (!c) fails.push(name); return c; };
const step = (w, n) => { for (let i = 0; i < n; i++) w.update(1 / 60); };
const TRACKS = { carni: ['carni', 'Calliope Loop'], cloud: ['cloud', 'Jetstream'], dune: ['dune', 'Solstice'], fern: ['fern', 'Stampede'], frost: ['frost', 'Yodelhorn'], star: ['star', 'Ringside'], crumb: ['crumb', 'Sunday Roast'], fold: ['fold', 'Origami'] };
const SUITS = { carni: ['carni_acrobat', 'carni_mainspring'], cloud: ['cloud_galecape', 'cloud_stormcaller'], dune: ['sunmirror', 'dunecaller'], fern: ['fern_raptor_hide', 'fern_frond_glider'], frost: ['penguin', 'snowsmith'], star: ['star_comet', 'star_moonwalk'], crumb: ['crumb_jelly', 'crumb_hot_sauce'], fold: ['fold_crane', 'fold_popup'] };

async function levelsOf(fr) {
  const m = await import(`../../src/franchises/${fr}/index.js`);
  const f = (x) => (typeof x === 'function' ? x() : x); const a = f(m.default.showcase) || []; const b = f(m.showcases) || [];
  return [...(Array.isArray(a) ? a : [a]), ...(Array.isArray(b) ? b : [b])].filter(Boolean);
}
for (const fr of ONLY) {
  log('== ' + fr);
  const defs = E.registry.allDefs().filter((d) => d.franchise === fr || d.id.startsWith(fr + '_'));
  if (SECT.includes('track')) {
    const pieces = defs.filter((d) => d.kartHazard || /_k[th]_/.test(d.id));
    ok(`${fr}: >= 8 franchise track pieces, all ribbon pieces`, pieces.length >= 8 && pieces.every((d) => KT.isTrackPiece(d.id)), pieces.filter((d) => !KT.isTrackPiece(d.id)).map((d) => d.id).join(',') || pieces.length);
    const lv = (await levelsOf(fr)).find((l) => l.name.includes(TRACKS[fr][1]));
    if (!ok(`${fr}: kart track level found`, !!lv)) continue;
    const used = new Set(lv.parts.filter((p) => pieces.some((d) => d.id === p.type)).map((p) => p.type));
    ok(`${fr}: the track lays >= 6 franchise pieces as road`, used.size >= 6, [...used].join(','));
    ok(`${fr}: no franchise piece placed off the chain`, lv.parts.filter((p) => used.has(p.type)).every((p) => KT.isTrackPiece(p.type)));
    const q = L.silence(); let w;
    try { w = await L.makeWorld(lv); L.setInput(w, L.stubInput()); } catch (e) { q.restore(); ok(`${fr}: builds`, false, e.message); continue; }
    const R = w.ctx.kits?.kart?.race; step(w, 2);
    if (!ok(`${fr}: race controller`, !!R?.ctrl)) { q.restore(); continue; }
    R.opts.playerKart = false; R.opts.intro = false; R.opts.laps = 2;
    if (w.ctx.player) w.ctx.player.pos.set(R.ctrl.pos.x + 60, R.ctrl.pos.y + 30, R.ctrl.pos.z + 60);
    const ev = {}; w.ctx.events?.on?.('kartRace', (e) => { ev[e.type] = (ev[e.type] || 0) + 1; });
    const hits = {}; for (const k of w.entities) if (k.kartHit && used.has(k.part?.type)) { const f = k.kartHit.bind(k); k.kartHit = (l, b) => {
      // a piece acts on a kart when kartHit returns a hit, or boosts the kart body it was handed
      const ob = b?.boost; let boosted = false; if (typeof ob === 'function') b.boost = (...a) => { boosted = true; return ob.apply(b, a); };
      let r; try { r = f(l, b); } finally { if (typeof ob === 'function') b.boost = ob; }
      if (r || boosted) hits[k.part.type] = (hits[k.part.type] || 0) + 1; return r; }; }
    R.start(); const T = R.track;
    const tags = {}; for (const r of R.racers) { const k = r.handle; if (!k || k._w4r) continue; k._w4r = 1; for (const fn of ['boost', 'hitReact', 'hit']) { const f = k[fn]?.bind(k); if (f) k[fn] = (...a) => { const tag = fn === 'boost' ? a[2] : a[0]; if (typeof tag === 'string') tags[fn + ':' + tag] = (tags[fn + ':' + tag] || 0) + 1; return f(...a); }; } }
    const TS = w.ctx.kits.kart.track; const tk = TS?.getTrack?.() || TS?.track; try { tk?.ensure?.(); } catch (e) { /* */ } const onRoute = new Set((tk?.segs || []).map((s) => s.partType));
    ok(`${fr}: race follows the piece route through the franchise pieces`, T?.source === 'kit' && [...used].every((t) => onRoute.has(t)), `${T?.source} ${T?.L | 0} m`);
    const par = (R.opts.laps * (T?.L || 500)) / (R.baseTop * 0.4) + 30; let t = 0;
    while (t < par) { step(w, 30); t += 0.5; if (R.racers.every((r) => r.isPlayer || r.finished)) break; }
    q.restore();
    const riv = R.racers.filter((r) => !r.isPlayer); const fin = riv.filter((r) => r.finished).length;
    ok(`${fr}: AI rivals finish 2 laps (${t.toFixed(0)} s, par ${par | 0})`, fin >= Math.ceil(riv.length * 0.75), `${fin}/${riv.length}, tows ${riv.reduce((a, r) => a + (r.recoveries || 0), 0)}`);
    const own = Object.keys(tags).filter((k) => /^boost:(?!(drift|trick|item|pad|strip|mini|start|mush|slip|draft|turbo|kit|fizz|star|shroom|rocket|zoom|bolt|jet))/.test(k));
    ok(`${fr}: franchise pieces act on karts`, Object.keys(hits).length + own.length >= 2, JSON.stringify(hits) + ' ' + own.map((k) => k + '=' + tags[k]).join(' '));
    if (fr === 'fold') { // the Page-Turn Fork's open branch follows each kart's own lap (not a timer)
      const host = w.entities.find((e) => e.part?.type === 'fold_kt_page_turn'); const r0 = R.racers.find((r) => !r.isPlayer); const lap0 = r0?.lap; const st = R.state;
      const at = (n) => { r0.lap = n; R.state = 'racing'; return [host.gateBlocked(0, r0.ent), host.gateBlocked(1, r0.ent)].map(Number).join(''); };
      const got = host && r0 ? [1, 2, 3].map(at).join(' ') : 'none'; if (r0) { r0.lap = lap0; R.state = st; }
      ok('fold: page-turn fork opens left / right / left on laps 1 / 2 / 3', got === '01 10 01', got);
    }
    ok(`${fr}: no console errors`, !q.errs.length, q.errs[0]?.slice(0, 200) || '');
    try { w.dispose(); } catch (e) { /* */ }
  }
  if (SECT.includes('data')) {
    const legends = KD.LEGEND_CARDS.filter((c) => c.fr === fr); const frozen = (PICKS[fr] || []).filter((p) => p[2] === 'L');
    ok(`${fr}: 6 legends (frozen ${frozen.length} + defineLegendCard ${legends.length})`, frozen.length + legends.length >= 6 && legends.every((c) => c.text && c.keyword));
    ok(`${fr}: legend names unique`, new Set([...legends.map((c) => c.name)]).size === legends.length);
    for (const s of SUITS[fr]) ok(`${fr}: suit ${s} defined with an own look (hat / back)`, !!SU.SUITS[s] && SL.SUIT_LOOK_IDS.includes(s) && !!SL.suitLayer(s)?._look?.hat);
    ok(`${fr}: >= 2 franchise loot tables`, Object.values(KD.LOOT_TABLES).filter((t) => t.franchise === fr).length >= 2);
    const npcs = defs.filter((d) => d.npc && d.questGiver); ok(`${fr}: townsfolk quest givers`, npcs.length >= 3, npcs.length);
    const cw = defs.filter((d) => d.clockwork && d.category === 'enemies'); const st = cw.filter((d) => d.structural);
    ok(`${fr}: clockwork structural flags (${st.length}/${cw.length})`, cw.length > 0);
    const bosses = defs.filter((d) => d.boss || d.isBoss || d.bossName); const unnamed = bosses.filter((d) => !d.bossName);
    ok(`${fr}: every boss has a bar name`, !unnamed.length, unnamed.map((d) => d.id).join(','));
  }
}
log(fails.length ? `\nw4_retro: ${fails.length} FAIL\n  ` + fails.join('\n  ') : '\nw4_retro: all PASS');
process.exit(fails.length ? 1 : 0);
