// Party members (piece party_member, core/party.js, play/crew.js): joining, playing as each, what is theirs alone, what is shared, dying, rules, travelling.
//   node dev/qa/successor/party.test.mjs
import assert from 'node:assert/strict';
import { mkWorld, P, flat, registry } from '../../A/movement.lib.mjs';
await registry.ensureAll?.();
const { memberOf, memberId, cleanSays, cleanMember, MOST_MEMBERS } = await import('../../../src/core/party.js'), { asksForLevels } = await import('../../../src/core/levels.js');
let n = 0; const ok = (name) => { n++; console.log('ok ' + name); };
const world = (parts = [], settings = {}, ext) => { const s = mkWorld([...flat(), ...parts], undefined, undefined, { settings, ext }); s.x = s.w.ctx; s.C = s.x.crew; s.settle(5); s.run(5); return s; }, one = (s, t, k = 0) => s.w.entities.filter((e) => e.part?.type === t)[k];
const friend = (name, at, props = {}) => P('party_member', at, { props: { name, ...props } }), saved = (s) => (s.x.save?.data || s.x._crewMem);

{ assert.equal(memberId('Äda Lee!'), 'äda_lee'); const m = memberOf({ props: { name: 'Ada', who: 'lad', level: 5, buffs: [{ id: 'damage', value: 20 }, { id: 'x y', value: 1 }], says: [{ when: 'nope', text: 'a' }, { text: '' }] } }); assert.deepEqual([m.id, m.who, m.level, m.buffs.length, m.says], ['ada', 'lad', 5, 1, [{ when: '', text: 'a' }]]); assert.equal(cleanMember({}), null); assert.equal(cleanSays([{ when: 'quest', name: 'q', text: 'b' }])[0].name, 'q'); }
ok('the record');
{
  const { featuresOf, featureProps } = await import('../../../src/core/features.js');
  assert(!featureProps.faceStyle.options.some(o => o.value === 'button'));
  assert.deepEqual(featuresOf({ faceStyle: 'button' }), {});
  for (const type of ['party_member', 'townsperson']) {
    const person = faceStyle => memberOf({ type, props: { name: 'Robin', faceStyle } });
    assert.equal(person('button').faceStyle, undefined);
    assert.equal(person('freckles').faceStyle, 'freckles');
  }
}
ok('old face settings cannot switch eye families');
{
  const look = { skinTone: 'umber', hairTint: 'gold', faceStyle: 'round', hairStyle: 'long' };
  const s = world([friend('Pia', [3,0,0], { ...look, who: 'lad' }),
    P('townsperson', [5,0,0], { props: { name: 'Pia', who: 'lass', hairStyle: 'short', wear: { hat: ['cap'] } } })]);
  const local = one(s, 'townsperson'), member = one(s, 'party_member');
  assert(local.canInteract() && !local.isMember && !local.asks);
  assert.equal(s.C.join(member.member), '');
  assert.equal(s.C.be('pia'), ''); s.run(20);
  assert.deepEqual(s.p.model.features, look); assert.equal(s.p.model.L.skin, 0x874c35);
  assert.equal(s.p.model.L.hair, 0xf2bf5b); assert(s.p.model.hair.tucked);
  assert(local.object3D.visible && local.canInteract());
  assert.equal(s.C.be('me'), ''); s.run(20);
  assert.deepEqual(s.p.model.features, {}); assert.deepEqual(s.errs, []);
}
ok('different faces on the same build and a resident who never joins');
{
  const s = world([], { stats: { on: true }, wardrobe: { effects: true, clothes: { 'hat:cap': [{ id: 'stat:might', value: 3 }] } } });
  const base = s.x.growth.value('might');
  s.x.wardrobe.wear('hat', ['cap']); s.run(3);
  assert.equal(s.x.growth.value('might'), base + 3);
  s.x.wardrobe.wear('hat', null); s.run(3);
  assert.equal(s.x.growth.value('might'), base);
}
ok('a garment adds a stat only while worn');
{ // nobody to join: nothing is there. Then someone joins, and stands here no longer
  const none = world(); assert(!none.C.any && !none.x.journal.has('party') && none.C.list.length === 1);
  const s = world([friend('Ada', [3, 0, 0], { wear: { hat: ['cap'] } })]), e = one(s, 'party_member'), was = s.p.model; assert(e.canInteract()); assert.equal(s.C.join(e.member), ''); assert.equal(s.C.join(e.member), 'here'); s.run(5); assert(!e.canInteract() && !e.object3D.visible); assert(s.x.journal.has('party'));
  assert.equal(s.C.be('ada'), ''); assert.equal(s.p.model.who, 'lass'); assert(s.p.model !== was && s.p.object3D === s.p.model.root && s.p.model.root.parent && !was.root.parent); assert.deepEqual(s.x.wardrobe.worn, { hat: ['cap'] }); s.run(60);
  assert.equal(s.C.next(), ''); assert.equal(s.C.played, 'me'); assert.equal(s.p.model.who, 'lad'); assert.deepEqual(s.x.wardrobe.worn, {}); s.x.wardrobe.wear('hat', null); s.C.next(); s.C.next(); assert.deepEqual(s.x.wardrobe.worn, { hat: null }, 'each keeps what they wear');
  s.C.leave('ada'); s.run(5); assert(e.canInteract() && e.object3D.visible && !s.C.any); }
ok('joining and switching');
{ // each has a health, a level and points of their own; what they are better at counts only while they are played
  const s = world([friend('Ada', [3, 0, 0], { level: 4, buffs: [{ id: 'damage', value: 50 }] }), friend('Bo', [5, 0, 0], { who: 'lad', joins: 'start' })], { stats: { on: true } }), { C } = s, G = s.x.growth, g = s.x.game;
  assert(G.hasLevels && asksForLevels(s.x.level)); assert.deepEqual(C.list.map((m) => m.id), ['me', 'bo']); assert.equal(G.level, 1); C.join(one(s, 'party_member').member); assert.deepEqual(C.list.map((m) => m.level), [1, 1, 4]);
  g.hearts = 1; C.be('ada'); assert.equal(G.level, 4); assert.equal(g.hearts, g.maxHearts); assert.equal(g.maxHearts, 6); assert.equal(s.x.effects.total('damage'), 1.5); assert.equal(G.points('stat'), 6); G.spend('might'); G.giveXp(10); g.hearts = 4;
  C.be('me'); assert.deepEqual([G.level, G.xp, G.own('might'), g.hearts, s.x.effects.total('damage')], [1, 0, 0, 1, 1]); C.be('ada'); assert.deepEqual([g.hearts, G.own('might'), G.xp], [4, 1, 10]); assert.equal(C.list.find((m) => m.id === 'ada').points, 5);
  const all = world([friend('Ada', [3, 0, 0], { joins: 'start' })], { levels: { on: true, share: 'all' } }); all.x.growth.giveXp(60); assert.deepEqual(all.C.list.map((m) => m.level), [2, 2]); assert.equal(all.x.growth.level, 2); }
ok('health, level, points, boosts');
{ // not in the middle of something
  const s = world([friend('Ada', [3, 0, 0], { joins: 'start' })]); s.p.mounted = {}; assert(s.C.be('ada')); s.p.mounted = null; s.p.dead = true; assert(s.C.next()); s.p.dead = false; assert.equal(s.C.next(), '');
  const many = world(Array.from({ length: MOST_MEMBERS + 1 }, (_, i) => friend('F' + i, [i, 0, 3]))); const es = many.w.entities.filter((e) => e.part?.type === 'party_member'); assert.equal(many.C.join(es.at(-1).member), ''); for (const e of es.slice(0, -2)) assert.equal(many.C.join(e.member), ''); assert.equal(many.C.join(es.at(-2).member), 'full'); }
ok('when it is not possible');
{ // dying: who joined after the checkpoint stands there again; the one played stays, if they had joined by then
  const s = world([P('checkpoint', [3, 0, 0]), friend('Ada', [6, 0, 0], { joins: 'start' }), friend('Bo', [8, 0, 0], { who: 'lad' })], { onDeath: 'checkpoint' }), bo = () => s.w.entities.find((e) => e.member?.id === 'bo'); s.p.teleport({ x: 3, y: 0.05, z: 0 }); s.run(30); s.C.be('ada'); s.C.join(bo().member); s.x.game.hearts = 1; s.p.kill('test'); s.run(240);
  assert(!s.p.dead); assert(!s.C.has('bo')); assert.equal(s.C.played, 'ada'); assert.equal(s.p.model.who, 'lass'); assert.equal(s.x.game.hearts, s.x.game.maxHearts); s.C.join(bo().member); s.C.be('bo'); s.p.kill('test'); s.run(240); assert.equal(s.C.played, 'me'); assert.equal(s.p.model.who, 'lad'); }
ok('dying');
{ // what they say, and rules
  const says = [{ when: '', text: 'Hi' }, { when: 'hurt', text: 'Careful' }, { when: 'flag', name: 'rain', text: 'Wet' }, { when: 'played', text: 'Me' }];
  const s = world([friend('Ada', [3, 0, 0], { joins: 'rule', says })], {}, { rules: [{ id: 'j', when: { on: 'channelOn', channel: 'A' }, then: [{ do: 'party', how: 'join', value: 'ada' }] }, { id: 'k', when: { on: 'partyJoined', group: 'ada' }, then: [{ do: 'setVar', var: 'v', value: 1 }, { do: 'party', how: 'play', value: 'ada' }] }, { id: 'l', when: { on: 'channelOn', channel: 'B' }, if: [{ played: 'ada' }], then: [{ do: 'party', how: 'leave', value: 'ada' }] }] });
  s.x.signals.set('A', true); s.run(10); assert.equal(s.C.played, 'ada'); assert.equal(s.x.rules.vars.get('v'), 1); assert.equal(s.C.says('ada'), 'Me'); s.C.be('me'); assert.equal(s.C.says('ada'), 'Hi'); s.x.game.hearts = 1; assert.equal(s.C.says('ada'), 'Careful'); s.x.signals.set('B', true); s.run(10); assert(s.C.any, 'only while she is played'); s.x.signals.set('B', false); s.run(3); s.C.be('ada', true); s.x.signals.set('B', true); s.run(10); assert(!s.C.any); assert.equal(s.C.played, 'me'); }
ok('lines and rules');
{ // the next level of the game: they are still in the party, and the one played is played
  const s = world(); const d = saved(s); d.crew = { now: 'ada', me: { wear: { hat: null }, hearts: 2 }, list: [{ id: 'ada', name: 'Ada', who: 'lass', wear: {}, level: 3, buffs: [], says: [], hearts: 2 }], gone: [] }; const C = s.C; C.dispose();
  const { createCrew } = await import('../../../src/play/crew.js'); const c = s.x.crew = createCrew(s.x); c.update(); assert.equal(c.played, 'ada'); assert.equal(s.p.model.who, 'lass'); assert.equal(s.x.game.hearts, 2); c.be('me'); assert.deepEqual(s.x.wardrobe.worn, { hat: null }); assert.equal(s.x.game.hearts, 2);
  const g = world([friend('Ada', [3, 0, 0], { joins: 'start' })], { objectives: [{ type: 'party', count: 1 }] }); g.run(30); assert(g.x.objectives.list[0].n >= 1 || g.x.game.finished, JSON.stringify(g.x.objectives.list[0])); }
ok('travelling, goals');
console.log(`PASS party (${n} groups)`); process.exit(0);
