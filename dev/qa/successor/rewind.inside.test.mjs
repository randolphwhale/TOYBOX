// Inside after a checkpoint rewind: a piece that was opened is full again, what came out of it is gone, and it opens the same way a second time.
// Every piece that can hold something, one by one, with the death while things are still in the air and after they have landed.
//   node dev/qa/successor/rewind.inside.test.mjs [--verbose] [--all: the pieces that are still legacy too, about 4 minutes]
import { engine, makeWorld, stubInput, setInput, silence, finish, flag, log } from '../lib.mjs';
import { whenFor } from '../../../src/parts/insideRules.js';
const fails = []; let n = 0;
const ok = (c, what, extra = '') => { n++; if (!c) fails.push(what + (extra !== '' ? ` (${extra})` : '')); if (flag('verbose')) log((c ? '  ok   ' : '  FAIL ') + what + ` (${extra})`); };
const E = await engine(); await E.registry.ensureAll?.(); const S = silence();
const P = (type, id, pos, props = {}, scale = [1, 1, 1]) => ({ type, id, pos, rot: 0, yaw: 0, scale, props });
const holds = (...items) => ({ $inside: { items: items.map((i) => (typeof i === 'string' ? { piece: i } : i)) } });
async function open(parts, settings = {}) {
  const w = await makeWorld({ version: 1, name: 'rewind', settings: { killY: -20, ...settings }, ext: {}, parts: [P('block', 'floor', [0, -1, 0], {}, [120, 1, 60]), P('start', 's', [-20, 0, 0]), P('checkpoint', 'cp', [-14, 0, 0]), ...parts] }), inp = stubInput(); setInput(w, inp);
  const T = { w, g: w.game, ctx: w.ctx, p: w.player, id: (i) => w.byId.get(i), all: (t) => w.entities.filter((e) => e.part?.type === t && e.alive !== false && !e.dead && !e.collected),
    step: (k = 1) => { for (let i = 0; i < k; i++) { w.update(1 / 60); inp.clearEdges?.(); } }, at: (x, z = 0) => { w.player.teleport({ x, y: 0.05, z }); T.step(15); }, die: () => { w.player.kill('test'); T.step(100); } };
  T.step(3); return T;
}
try {
  const defs = E.registry.allDefs().filter((d) => !d.hidden && whenFor(d) && (flag('all') || E.registry.toypackOf(d.id))); let tried = 0;
  for (const d of defs) for (const wait of [14, 260]) {
    let t; try { t = await open([P(d.id, 'h', [6, d.id.endsWith('_box') ? 2.2 : 0, 0], { ...(d.id === 'md_spawner' && { start: 'channel' }) /* or its own timer opens it */, ...holds('key', { piece: 'coin', count: 3 }) })]); } catch (e) { ok(false, d.id + ' loads', e.message); continue; }
    t.at(-14); const e = t.id('h'), had = t.g.coins, out = () => t.all('coin').length + t.g.coins - had /* lying there, or in his pocket from a box */, name = `${d.id}, ${wait < 60 ? 'in the air' : 'landed'}`; if (!e || !t.ctx.inside.of(e)) { t.w.dispose(); continue; }
    const when = whenFor(d)[0], fire = () => t.ctx.inside.fire(t.id('h'), when, t.id('h').pos); t.p.iframes = 1e9;
    ok(fire(), name + ': opens'); t.step(wait); if (wait > 60) ok(t.all('key').length === 1 && out() === 3, name + ': one key, three coins', [t.all('key').length, out()]);
    t.die(); ok(t.all('key').length === 0 && out() === 0, name + ': gone again', [t.all('key').length, out()]);
    t.p.iframes = 1e9; t.step(260); ok(t.all('key').length === 0 && out() === 0, name + ': nothing comes late', [t.all('key').length, out()]);
    ok(!!t.id('h') && fire(), name + ': full again'); t.step(260); ok(t.all('key').length === 1 && out() === 3, name + ': the same again', [t.all('key').length, out()]);
    if (wait < 60) tried++; t.w.dispose();
  }
  log(`   ${tried} pieces`);
  { // one inside another; opened before the checkpoint; taken after it
    const t = await open([P('wooden_crate', 'a', [0, 0, 0], holds({ piece: 'wooden_crate', props: holds('key') })), P('wooden_crate', 'b', [-26, 0, 6], holds('gem', 'heart'))]);
    const hit = (e) => { e.onHit({ kind: 'slash', from: t.p, damage: 1 }, t.ctx); t.step(150); };
    hit(t.id('b')); ok(t.all('gem').length === 1, 'opened before the checkpoint'); t.at(-14); const gem = t.all('gem')[0];
    hit(t.id('a')); const inner = t.all('wooden_crate')[0]; ok(!!inner, 'the inner crate is out'); hit(inner); ok(t.all('key').length === 1, 'and its key'); t.at(gem.pos.x, gem.pos.z); ok(t.all('gem').length === 0, 'the gem is taken');
    t.die(); ok(t.all('wooden_crate').length === 1 && t.id('a') && t.all('key').length === 0, 'back to one closed crate', [t.all('wooden_crate').length, t.all('key').length]); ok(t.all('gem').length === 1, 'the gem that lay there lies there again'); ok(!t.id('b'), 'the crate broken before stays broken');
    t.at(-14); hit(t.id('a')); hit(t.all('wooden_crate')[0]); ok(t.all('key').length === 1, 'both open again', t.all('key').length); t.w.dispose();
  }
  { // clothes out of a box: on, then back in the box
    const t = await open([P('wooden_crate', 'a', [0, 0, 0], holds({ piece: 'clothes_item', props: { gives: 'hat:cap' } }))], { wardrobe: { when: 'any', from: 'found' } }); t.at(-14);
    const wear = () => JSON.stringify(t.ctx.save?.data?.wardrobe?.wear ?? null), was = wear(); t.id('a').onHit({ kind: 'slash', from: t.p, damage: 1 }, t.ctx); t.step(150); const c = t.all('clothes_item')[0]; ok(!!c, 'clothes come out of a crate');
    if (c) { t.at(c.pos.x, c.pos.z); t.step(60); const got = wear(); t.die(); ok(got !== was, 'he puts them on', got); ok(wear() === was && !t.all('clothes_item').length && !!t.id('a'), 'they are back in the crate, not on him', wear()); }
    t.w.dispose();
  }
} catch (e) { fails.push('CRASH ' + e.stack.slice(0, 600)); }
finish({ name: 'rewind.inside', status: fails.length ? 'FAIL' : 'PASS', summary: `${n - fails.length} of ${n} checks`, metrics: { checks: n }, offenders: fails, notes: [] });
