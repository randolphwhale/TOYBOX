// W5a-INFRA game-layer gaps (V3_WAVE5 1.4): I2 storage split + pre-I2 migration, I3 typed collectibles, I5 mission framing,
// I6 assist, rev / reconcileSave, built-in read-only + copy-to-edit, I13 unlockAll default. Headless, no browser.
// Usage: node dev/qa/g_layer.test.mjs [--v]
import { engine, finish, flag, log } from './lib.mjs';
await engine();
const V = flag('v');
const checks = [], fails = [];
const check = (n, ok, info = '') => { checks.push(!!ok); if (!ok) fails.push(`${n}${info ? ' (' + info + ')' : ''}`); if (V || !ok) log(`  ${ok ? 'PASS' : 'FAIL'} ${n}  ${info}`); };

const mem = new Map();
globalThis.localStorage = {
  getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k),
  key: (i) => [...mem.keys()][i] ?? null, get length() { return mem.size; }, clear: () => mem.clear(),
};
const { STORAGE_KEYS } = await import('../../src/core/constants.js');
const level = (extra = []) => ({ name: 'L', parts: [{ id: 1, type: 'start', pos: [0, 0, 0] }, { id: 2, type: 'goal_star', pos: [0, 0, 8] }, ...extra] });

// ---- I2: a game saved before I2 (whole game inline in the index) loads after it, and moves to its own key
const GP0 = await import('../../src/game/GameProject.js');
const old = GP0.makeGame({ id: 'gold', title: 'Old Game', levels: { a: level() } });
mem.set(STORAGE_KEYS.games, JSON.stringify({ gold: { game: old, title: 'Old Game', savedAt: 5 } }));
const GP = await import('../../src/game/GameProject.js?fresh=1'); // fresh module = fresh session cache
check('I2: pre-I2 index lists the game', GP.listGames().some((g) => g.id === 'gold' && g.title === 'Old Game'));
const back = GP.loadGame('gold');
check('I2: pre-I2 game loads', back?.title === 'Old Game' && !!back.levels.a);
check('I2: migrated to its own key', mem.has(GP.GAME_KEY_PREFIX + 'gold'));
check('I2: index no longer holds the game', !JSON.parse(mem.get(STORAGE_KEYS.games)).gold.game);
const g2 = GP.makeGame({ id: 'gnew', title: 'New', levels: { a: level() } });
check('I2: saveGame writes game key + index', GP.saveGame(g2) && mem.has('toybox.game.gnew') && JSON.parse(mem.get(STORAGE_KEYS.games)).gnew.bytes > 0);
check('I2: gameBytes / canStore', GP.gameBytes(g2) > 0 && GP.canStore(g2) !== false);
check('I2: deleteGame removes the key', GP.deleteGame('gnew') && !mem.has('toybox.game.gnew'));
check('built-in games are read-only', GP.saveGame({ ...g2, id: 'gb', builtin: true }) === false && !mem.has('toybox.game.gb'));

// ---- a save written before Wave 5 (no kinds / fails / skipped / assist) loads after it
const S = await import('../../src/game/GameSave.js');
const oldSave = { v: 1, flags: { f: true }, vars: {}, stars: { a: 2 }, got: { a: ['c1'] }, cleared: { a: true }, inventory: {}, party: [], cards: {}, home: {}, stats: { best: {} }, playtime: 12 };
mem.set(S.saveKey('gold', 0), JSON.stringify(oldSave));
const rs = S.readSave('gold', 0);
check('save: pre-W5 save reads', rs?.stars?.a === 2 && rs.got.a[0] === 'c1' && rs.flags.f === true);
check('save: new fields defaulted', !!rs && typeof rs.kinds === 'object' && typeof rs.fails === 'object' && rs.assist?.on === false);

// ---- I3 typed collectibles + needs.have
const api = S.createSaveApi({ data: S.emptySave() });
api.markGot('a', 'g1', 'gem'); api.markGot('b', 'g2', 'gem'); api.markGot('b', 'g2', 'gem');
check('I3: gotBy counts per kind, no double count', api.gotBy('gem') === 2 && api.gotBy('gem', 'b') === 1);
check('I3: gotByKind', GP.gotByKind(api.data).gem === 2);
const gk = GP.makeGame({ title: 'K', levels: { a: level([{ id: 3, type: 'coin', pos: [1, 0, 1], props: { $pid: 'g1', $kind: 'gem' } }]), b: level() },
  unlocks: [{ target: 'b', needs: { have: { kind: 'gem', n: 3 } } }] });
check('I3: needs.have survives validate', gk.unlocks[0]?.needs?.have?.n === 3);
check('I3: needsMet uses have', !GP.needsMet(gk, api.data, { have: { kind: 'gem', n: 3 } }) && GP.needsMet(gk, api.data, { have: { kind: 'gem', n: 2 } }));
check('I3: levelStats.kinds', (GP.levelStats(gk, 'a')?.kinds?.gem || []).includes('g1'));
check('I3: describeNeeds mentions the kind', /gem/i.test(GP.describeNeeds(gk, { have: { kind: 'gem', n: 3 } }, api.data)));

// ---- I5 mission framing
const gm = GP.validateGame({ ...GP.makeGame({ title: 'M', levels: { a: level() } }), levels: { a: { ...GP.makeGame({ levels: { a: level() } }).levels.a, blurb: '  Beat the clock  ', medals: { gold: 30, silver: 45, bronze: 'x' } } } }).game;
check('I5: blurb kept (trimmed)', gm.levels.a.blurb === 'Beat the clock');
check('I5: medals cleaned', gm.levels.a.medals?.gold === 30 && gm.levels.a.medals.silver === 45 && !('bronze' in gm.levels.a.medals));
check('I5: levelStats blurb / medals', GP.levelStats(gm, 'a').blurb === 'Beat the clock' && GP.levelStats(gm, 'a').medals.gold === 30);

// ---- I6 assist (clamped, off unless offered; players switch it on per save)
const ga = GP.validateGame({ ...GP.makeGame({ title: 'A', levels: { a: level() } }), options: { assist: { extraHearts: 9, slowClock: 1, skipAfter: 50 } } }).game;
check('I6: assist clamped', ga.options.assist.extraHearts === 5 && ga.options.assist.slowClock === true && ga.options.assist.skipAfter === 20);
check('I6: no assist when nothing offered', !('assist' in GP.makeGame({ title: 'N', levels: { a: level() } }).options));
const a2 = S.createSaveApi({ data: S.emptySave() });
check('I6: assist off by default', a2.assistOn() === false);
a2.fail('a'); a2.fail('a'); a2.skip('a'); a2.setAssist(true);
check('I6: fails / skip / setAssist', a2.fails('a') === 2 && a2.isSkipped('a') && a2.isCleared('a') && a2.assistOn());

// ---- rev / reconcileSave
const gr = GP.makeGame({ title: 'R', rev: 2, levels: { a: level([{ id: 3, type: 'coin', pos: [1, 0, 1], props: { $pid: 'keep' } }]) } });
const d = S.emptySave(); d.rev = 1; d.got = { a: ['keep', 'gone', 'auto7'], zz: ['x'] }; d.kinds = { gem: { a: ['keep', 'gone'] } };
GP.reconcileSave(gr, d);
check('rev: unknown pids dropped, auto pids kept', d.got.a.join() === 'keep,auto7' && !d.got.zz && d.kinds.gem.a.join() === 'keep' && d.rev === 2);
const same = { rev: 2, got: { a: ['gone'] } }; GP.reconcileSave(gr, same);
check('rev: same rev untouched', same.got.a[0] === 'gone');

// ---- copy-to-edit
const { makeEditCopy } = await import('../../src/game/copy.js');
const built = { ...GP.makeGame({ title: 'Shelf', levels: { a: level(), b: level() } }), builtin: true, rev: 3 };
const cp = makeEditCopy(built, { scope: 'level', id: 'b' });
check('copy: fresh id, not built-in', cp.id !== built.id && !cp.builtin && cp.rev === undefined && cp.copyOf?.id === built.id);
check('copy: level scope keeps one level', Object.keys(cp.levels).join() === 'b');
check('copy: saveable', GP.saveGame(cp) === true);

// ---- I13: makers get every part by default
const C = await import('../../src/core/Collection.js');
mem.delete('toybox.collection.v1');
check('I13: unlockAll defaults on', C.createCollection().data.unlockAll === true);
mem.set('toybox.collection.v1', JSON.stringify({ tokens: {}, unlockAll: false, seen: [] }));
check('I13: an explicit off is kept', C.createCollection().data.unlockAll === false);

const passed = checks.filter(Boolean).length;
finish({ name: 'g_layer', status: fails.length ? 'FAIL' : 'PASS', summary: `${passed}/${checks.length} game-layer checks pass`, metrics: { checks: checks.length, passed }, offenders: fails });
