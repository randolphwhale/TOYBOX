// One list for everything that changes Lad (src/play/effects.js), on the real World:
//  1. adding up, taking back exactly, limits, time, and hearts that can't be farmed by putting something on and off;
//  2. moves: rule > zone > effects > the level's own set;  3. rules, modifiers, heroes, the quest and RPG kits give through it;
//  4. a checkpoint rewind, a restart and a walk to another area leave the right hearts;
//  5. nothing in src changes his hearts or movement behind the list's back.
// Run: node dev/qa/successor/effects.test.mjs
import fs from 'node:fs'; import path from 'node:path';
import { engine, silence, log, ROOT } from '../lib.mjs';
const s0 = silence();
await engine();
const { mkWorld, P, flat } = await import('../../A/movement.lib.mjs');
const { EFFECT_KINDS, effectText } = await import('../../../src/play/effects.js');
const { ACTIONS } = await import('../../../src/logic/actions.js').then((m) => ({ ACTIONS: m.ACTIONS || m.default }));
const V = await import('../../../src/logic/vocab.js');
const { mutators } = await import('../../../src/systems/mutators.js');
const { ensureHeroes, HEROES, PASSIVES } = await import('../../../src/systems/heroes.js');
const { prepareJourney } = await import('../../../src/game/Journey.js');
await import('../../../src/parts/kit_quest.js'); await import('../../../src/parts/kit_rpg.js');
s0.restore();
let bad = 0, n = 0;
const ok = (what, yes, extra = '') => { n++; if (!yes) bad++; log(`  ${yes ? 'ok  ' : 'FAIL'} ${what}${extra !== '' ? '  (' + extra + ')' : ''}`); };
const near = (a, b, t = 0.02) => Math.abs(a - b) <= t * Math.max(1, Math.abs(b));
const world = (o = {}, parts = []) => { const s = mkWorld([...flat(), ...parts], [0, 0.05, 0], 0, o); s.settle(10); return { ...s, s, g: s.w.game, E: s.w.ctx.effects }; };
const tuning = (p) => ({ ...p._computeTuning() });
const jumpTop = ({ s, p }) => { let top = 0; const y0 = p.pos.y; s.run(100, (f, _, i) => { if (f === 0) i.press('jump'); if (f === 40) i.release('jump'); top = Math.max(top, p.pos.y - y0); }); return top; };

{ // 1. amounts, percentages, limits, take-back
  const a = world(), { g, E, p } = a, t0 = tuning(p);
  E.set('wear:hat', [{ id: 'hearts', value: 2 }, { id: 'speed', value: 20 }]); E.set('wear:shoes', [{ id: 'speed', value: 50 }, { id: 'airJumps', value: 1 }, { id: 'glide' }]);
  let t = tuning(p);
  ok('hearts come filled', g.maxHearts === 5 && g.hearts === 5, `${g.hearts}/${g.maxHearts}`);
  ok('percentages multiply, amounts add', near(t.runSpeed, t0.runSpeed * 1.8) && t.airJumps === t0.airJumps + 1 && t.glide === true);
  E.clear('wear:hat'); t = tuning(p); ok('taking the hat off takes back only the hat', g.maxHearts === 3 && g.hearts === 3 && near(t.runSpeed, t0.runSpeed * 1.5) && t.airJumps === t0.airJumps + 1);
  E.clear('wear:shoes'); t = tuning(p); ok('with nothing on, the tuning is what it was', JSON.stringify(t) === JSON.stringify(t0));
  E.set('hat', [{ id: 'hearts', value: 2 }]); g.damage(4); const low = g.hearts; for (let i = 0; i < 6; i++) { E.clear('hat'); E.set('hat', [{ id: 'hearts', value: 2 }]); }
  ok('hat off and on never heals', low === 1 && g.hearts === 1, g.hearts); E.clear('hat'); ok('and never knocks out', g.hearts === 1 && g.maxHearts === 3);
  g.fillHearts(); E.set('curse', [{ id: 'hearts', value: -9 }]); ok('never less than one heart', g.maxHearts === 1 && g.hearts === 1); E.clear('curse');
  g.fillHearts(); E.set('a', [{ id: 'hearts', value: 7 }]); E.set('b', [{ id: 'hearts', value: 7 }]); ok('never more than ten', g.maxHearts === 10 && g.hearts === 10); E.clear('a'); E.clear('b'); ok('and back to three', g.maxHearts === 3 && g.hearts === 3, `${g.hearts}/${g.maxHearts}`);
  g.addHeart(); E.set('hat', [{ id: 'hearts', value: 2 }]); g.addHeart(); E.clear('hat'); ok('a heart container found with the hat on stays', g.maxHearts === 5);
  ok('containers stop at six of his own', g.addHeart() && !g.addHeart() && g.maxHearts === 6);
}
{ const a = world(), h0 = jumpTop(a); a.s.settle(30); a.E.set('x', [{ id: 'jump', value: 50 }]); const h1 = jumpTop(a); ok('jump height +50% really jumps half as high again', near(h1 / h0, 1.5, 0.08), (h1 / h0).toFixed(2)); }
{ // time
  const a = world(), { E, s } = a; E.set('potion', [{ id: 'speed', value: 50 }], { secs: 1 }); s.run(50); const on = E.total('speed'); s.run(20); ok('a timed effect runs out by itself', on === 1.5 && E.total('speed') === 1);
  ok('in words', effectText([{ id: 'hearts', value: 2 }, { id: 'jump', value: -20 }, { id: 'glide' }]) === '+2 hearts, jumps 20% lower, can glide', effectText([{ id: 'hearts', value: 2 }, { id: 'jump', value: -20 }, { id: 'glide' }]));
}
{ // 2. moves
  const { E, p } = world(); p.setMove('groundPound', false);
  const lvl = p.moveEnabled('groundPound'); E.set('boots', [{ id: 'move:groundPound', value: true }]); const boots = p.moveEnabled('groundPound');
  E.set('gloom', [{ id: 'move:groundPound', value: false }]); const both = p.moveEnabled('groundPound');
  p._zoneMoves = { groundPound: false }; const zone = p.moveEnabled('groundPound'); p._rule.moves.groundPound = true; const rule = p.moveEnabled('groundPound');
  delete p._rule.moves.groundPound; p._zoneMoves = null; E.clear('boots'); const taken = p.moveEnabled('groundPound'); E.clear('gloom');
  ok('moves: rule > zone > effects > level, and a giver beats a taker', !lvl && boots && both && !zone && rule && !taken && !p.moveEnabled('groundPound'), [lvl, boots, both, zone, rule, taken].join());
}
{ // 3. rules
  const { w, g, E, s } = world(), X = { ctx: w.ctx, rules: w.ctx.rules, world: w };
  ACTIONS.effect(X, { effect: 'hearts', value: 1 }); ACTIONS.effect(X, { effect: 'hearts', value: 1 }); ok('a rule that gives a heart twice gives two', g.maxHearts === 5);
  ACTIONS.effect(X, { effect: 'speed', value: 50, seconds: 1 }); ACTIONS.effect(X, { effect: 'speed', value: 50, seconds: 1 }); ok('a timed one starts anew and does not pile up', E.total('speed') === 1.5); s.run(70); ok('and ends', E.total('speed') === 1);
  ACTIONS.effectOff(X, { effect: 'hearts' }); ok('a rule ends it', g.maxHearts === 3); ACTIONS.effect(X, { effect: 'nonsense', value: 3 }); ok('an unknown effect does nothing', E.sources().length === 0, E.sources().map((x) => x.source).join());
  ok('both are in the rule menus', ['effect', 'effectOff'].every((k) => V.ALL_ACTIONS.includes(k)));
  for (const [id, k] of Object.entries(EFFECT_KINDS)) if (!k.label || !k.say(k.d ?? 1)) ok('effect ' + id + ' has words', false);
}
{ // modifiers
  const { w, g, E, p, s } = world(), m = mutators(w.ctx), t0 = tuning(p); m.enable('oneHit'); m.enable('speedy'); m.enable('tinyPlayer'); E.set('hat', [{ id: 'hearts', value: 2 }]); const t = tuning(p);
  ok('One Hit holds against extra hearts', g.maxHearts === 1 && g.hearts === 1); ok('Speedy and Tiny', near(t.runSpeed, t0.runSpeed * 1.35) && near(t.scale, t0.scale * 0.55));
  for (const id of ['oneHit', 'speedy', 'tinyPlayer']) m.disable(id); const u = tuning(p); ok('switched off, all is back', g.maxHearts === 5 && u.runSpeed === t0.runSpeed && u.scale === t0.scale, g.maxHearts); s.run(5); ok('no errors', !s.errs.length, s.errs[0] || '');
}
{ // heroes: every hero whose passive changes movement gives it through the list, and swapping takes it back
  const { w, p, E } = world(), H = ensureHeroes(w.ctx), swap = (id) => (H.setHero || H.set || H.swapTo || H.swap).call(H, id), withTune = HEROES.filter((h) => PASSIVES[h.passive]?.tune || PASSIVES[h.id]?.tune), t0 = JSON.stringify(tuning(p)); let wrong = [];
  const q = silence(); for (const h of withTune) { swap(h.id); if (!E.get('hero') || JSON.stringify(tuning(p)) === t0) wrong.push(h.id); } swap('lad'); q.restore();
  ok(`${withTune.length} heroes give their passive through the list`, withTune.length > 0 && !wrong.length, wrong.join()); ok('back to Lad: nothing left', !E.get('hero') && JSON.stringify(tuning(p)) === t0);
}
{ // quest kit: abilities lent by an effect count, and are taken back; vessels add up with clothes
  const a = world({}, [P('mv_ability_shrine', [15, 0, 15], { props: { ability: 'ground_pound' } })]), { w, E, p, g, s } = a; s.run(30); const Q = w.ctx.kits?.quest;
  if (!Q) ok('the quest kit is there', false, Object.keys(w.ctx).filter((k) => /quest|mv/i.test(k)).join()); else {
    const locked = !p.moveEnabled('groundPound') && !Q.has('ground_pound'); E.set('boots', [{ id: 'ability:ground_pound' }]); s.run(5); const lent = Q.has('ground_pound') && p.moveEnabled('groundPound'); E.clear('boots'); s.run(5);
    ok('a quest ability lent by boots opens the move and goes with them', locked && lent && !Q.has('ground_pound') && !p.moveEnabled('groundPound'), [locked, lent].join());
    E.set('boots', [{ id: 'move:groundPound', value: true }]); s.run(5); const wears = p.moveEnabled('groundPound'); E.clear('boots'); s.run(5); ok('a move given by boots does not unlock it for good', wears && !p.moveEnabled('groundPound'));
  }
}
{ // RPG kit
  const a = world({ ext: { rpg: { on: true } } }, [P('rpg_quest_giver', [12, 0, 12])]), { w, E, g, s } = a; s.run(30); const R = w.ctx.kits?.rpg;
  if (!R) ok('the RPG kit is there', false); else {
    const hp = () => R.hp ?? R.R?.hp, st = () => (R.stats?.() ?? R.stats), max = () => R.maxHp ?? R.R?.maxHp, m0 = JSON.stringify(st()), h0 = hp() / max();
    E.set('helm', [{ id: 'stat:might', value: 5 }, { id: 'hearts', value: 2 }]); s.run(3); const m1 = st(); ok('clothes can raise an RPG stat', JSON.stringify(m1) !== m0, m0.slice(0, 80) + ' ' + JSON.stringify(m1).slice(0, 80));
    ok('and hearts, with the same share of HP', g.maxHearts === 5 && near(hp() / max(), h0), `${g.hearts}/${g.maxHearts} ${hp()}/${max()}`); E.clear('helm'); s.run(3); ok('and give it back', JSON.stringify(st()) === m0 && g.maxHearts === 3 && g.hearts === 3);
  }
}
{ // 4. rewind, restart, areas
  const { w, g, E, s, p } = world(); E.set('hat', [{ id: 'hearts', value: 1 }]); g.setCheckpoint?.(p.pos.clone(), 0); s.run(5);
  E.set('late', [{ id: 'hearts', value: 2 }]); const with6 = g.maxHearts; w._respawnPlayer?.(true); s.run(5);
  ok('a checkpoint takes back what came after it', with6 === 6 && g.maxHearts === 4 && g.hearts === 4, `${with6} then ${g.hearts}/${g.maxHearts}`);
  const q = silence(); w.restart(); q.restore(); s.run(5); ok('a restart starts with an empty list and three hearts', w.ctx.effects !== E && !w.ctx.effects.sources().length && g.maxHearts === 3 && g.hearts === 3, `${g.hearts}/${g.maxHearts}`);
}
{ // the walk to another area: a real journey store, new and from an older save
  const lvl = { ext: { atlas: { areas: [{ id: 'main', name: 'Main' }], memory: { health: 'game' } } } }, a = world(lvl), src = { data: {} };
  prepareJourney(a.w.ctx, src); const j = a.w.ctx.journey;
  if (!j?.policy.health) ok('a journey keeps hearts', false, JSON.stringify(j?.policy)); else {
    a.g.addHeart(); a.E.set('hat', [{ id: 'hearts', value: 2 }]); a.g.hearts = 3; j.capture();
    const b = world(lvl); prepareJourney(b.w.ctx, src); b.E.set('hat', [{ id: 'hearts', value: 2 }]); b.w.ctx.journey.restore(); ok('his own hearts travel, and clothes add theirs once', b.g.maxHearts === 6 && b.g.hearts === 3, `${b.g.hearts}/${b.g.maxHearts}`);
    const st = b.w.ctx.journey.store('health'); delete st.baseHearts; st.maxHearts = 5; const c = world(lvl); prepareJourney(c.w.ctx, src); c.E.set('quest:hearts', [{ id: 'hearts', value: 2 }]); c.w.ctx.journey.restore(); ok('an older save keeps its total', c.g.maxHearts === 5, c.g.maxHearts);
  }
}
{ // 5. one list: a new thing that changes Lad is an effect, so that it adds up with the others and can be taken back
  const files = fs.readdirSync(path.join(ROOT, 'src'), { recursive: true }).filter((f) => f.endsWith('.js')), found = (re, allowed) => files.filter((f) => !allowed.includes(f.split(path.sep).join('/')) && fs.readFileSync(path.join(ROOT, 'src', f), 'utf8').split('\n').some((l) => re.test(l) && !/^\s*\/\//.test(l)));
  const tune = found(/tuningMods\S*\.add/, ['franchises/cloud/skyway.js', 'kits/view/runtime.js']), hearts = found(/maxHearts *(\+\+|[-+]?=[^=])/, ['game/Journey.js']); // a cloud he stands on, and a camera mode, are not his; an old save
  ok('movement is changed through ctx.effects', !tune.length, tune.join()); ok('hearts are changed through ctx.effects or addHeart', !hearts.length, hearts.join());
}
log(bad ? `\n${bad} of ${n} FAILED` : `\nAll ${n} checks passed.`); process.exit(bad ? 1 : 0);
