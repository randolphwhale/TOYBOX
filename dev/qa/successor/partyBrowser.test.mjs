// The party in the real editor and game: the panel of a Party Member, joining by talking, the party page, playing as each, the key. The rules: party.test.mjs.
//   npx vite build --outDir /tmp/qa/dist && node dev/qa/successor/partyBrowser.test.mjs [--dist DIR] [--shots DIR]
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { openApp, DIST, opt, sleep, finish, log } from '../lib.mjs';

const shots = opt('shots', null); if (shots) mkdirSync(shots, { recursive: true });
const { pg, errors, close } = await openApp(opt('dist', DIST), { width: 1280, height: 900 });
const offenders = []; let n = 0;
const test = async (name, fn) => { n++; try { await fn(); log('  PASS', name); } catch (e) { offenders.push(`${name}: ${String(e.message).slice(0, 200)}`); log('  FAIL', name, e.message); } };
const shot = (name) => shots && pg.screenshot({ path: `${shots}/${name}.png` }), ev = (f, a) => pg.evaluate(f, a);
const until = async (f, a, ms = 30000) => { for (const t = Date.now(); Date.now() - t < ms; await sleep(150)) if (await ev(f, a)) return; throw new Error('waited for ' + f); };
const level = (parts = [], settings = {}) => ({ version: 1, name: 'Party', settings: { sky: 'day', ...settings }, ext: {}, parts: [['start', [0, 0, 4]], ['block', [0, -1, 0], {}, [16, 1, 16]], ...parts].map(([type, pos, props = {}, scale = [1, 1, 1]], i) => ({ id: 'p' + i, type, pos, rot: 0, yaw: 0, scale, props })) });
const load = async (...a) => { await ev((x) => { if (app.mode === 'play') app.exitPlay(); app.store.load(x); app.editor.clearSelection(); }, level(...a)); await sleep(500); };
const key = async (k) => { await pg.keyboard.press(k); await sleep(400); }, play = async () => { await ev(() => app.enterPlay()); await until(() => app.mode === 'play' && !!app.world?.ctx.player); await sleep(1500); };
const props = (id) => ev((i) => app.store.getLevel().parts.find((p) => p.id === i).props, id), change = (sel, v) => ev(([s, x]) => { const e = document.querySelector(s); e.value = x; e.dispatchEvent(new Event('change', { bubbles: true })); }, [sel, v]);
const section = async (id) => { await ev((i) => { const b = document.querySelector(`[data-sec="${i}"]`); b.scrollIntoView({ block: 'start' }); if (!b.classList.contains('open')) b.querySelector('.tb-xsec-h').click(); }, id); await sleep(500); };

await test('clothes can improve a custom stat',async()=>{
  await load([],{stats:{on:true,list:[{id:'charm',label:'Charm'}]},wardrobe:{effects:true}});
  await ev(()=>{app.editor.setSelection(['p0']);app.editor.ui.renderPanel()});await sleep(800);await section('lad');
  await ev(()=>document.querySelector('[data-open=wardrobe]').click());await sleep(700);
  await ev(()=>document.querySelector('.we-tabs [data-tab=effects]').click());await sleep(900);
  await ev(()=>document.querySelector('[data-keep=fx] .we-tile').click());await sleep(700);
  await change('.we-fx select','stat:charm');await sleep(700);await shot('stats');
  assert.equal(await ev(()=>Object.values(app.store.getLevel().settings.wardrobe.clothes)[0][0].id),'stat:charm');
  await ev(()=>app.editor.ui.modal.close());
});
await test('compare matching faces across roles',async()=>{
  const look={who:'lass',faceStyle:'freckles',hairStyle:'short',skinTone:'bronze',hairTint:'gold',wander:0,wear:{hat:null}};
  await load([['townsperson',[1.4,0,5],{...look,name:'Rose'}],['party_member',[-1.4,0,5],{...look,name:'Ada'}]]);
  await play();await sleep(3500);await shot('comparison');
  assert(await ev(()=>app.world.entities.some(e=>e.isMember && e.doll && !e.doll.resident) && app.world.entities.some(e=>e.part?.type==='townsperson' && e.doll?.resident)));
});
await test('town clothing',async()=>{
  await load([['townsperson',[1.4,0,6],{name:'Rose',who:'lass',hairStyle:'short',faceStyle:'freckles',skinTone:'bronze',hairTint:'gold',wander:0,wear:{hat:['cap']}}],['townsperson',[-1.4,0,6],{name:'Jim',who:'lad',hairStyle:'long',skinTone:'honey',hairTint:'black',wander:0,wear:{hat:['toque'],neck:['kerchief'],top:['smock']}}]]);
  await ev(()=>app.editor.setSelection(['p2']));await sleep(1200);await shot('resident');
  await section('personAppearance');
  await change('[data-sec=personAppearance] select[aria-label=Hair]', 'long');
  await sleep(500);assert.equal((await props('p2')).hairStyle,'long');
  await change('[data-sec=personAppearance] select[aria-label=Hair]', 'short');
  await sleep(500);assert.equal((await props('p2')).hairStyle,'short');
  await shot('features');await section('memberClothes');await ev(()=>document.querySelector('[data-open=member-clothes]').click());await sleep(1400);await shot('resident-clothes');
  await ev(()=>document.querySelector('.we-modal .we-tile').click());await sleep(450);assert.equal((await props('p2')).wear.hat,null);
  await ev(()=>app.editor.ui.modal.close());await sleep(300);await play();await sleep(5000);await shot('town');
  assert.equal(await ev(()=>app.world.entities.filter(e=>e.part?.type==='townsperson' && e.doll && !e.isMember).length),2);
});
await test('the maker\u2019s panel: clothes, boosts and lines', async () => {
  await load([['party_member', [2, 0, 2], { name: 'Ada' }]]); await ev(() => app.editor.setSelection(['p2'])); await until(() => !!document.querySelector('[data-sec=memberClothes]')); await section('memberClothes');
  await ev(() => document.querySelector('[data-open=member-clothes]').click()); await until(() => document.querySelectorAll('.we-modal .we-tile').length > 4); await sleep(1500); await shot('clothes'); await ev(() => document.querySelectorAll('.we-modal .we-tile')[3].click()); await sleep(500); assert((await props('p2')).wear.hat);
  await pg.type('[aria-label="Search all clothes"]', 'sh'); await sleep(1200); await shot('clothes-search'); assert(await ev(() => { const l = [...document.querySelectorAll('.we-modal .we-tile')]; return l.length > 0 && l.every((b) => /sh/i.test(b.textContent)); }), 'the search looks through every kind');
  await ev(() => document.querySelector('.we-modal .we-tile').click()); await sleep(400); assert.equal(Object.keys((await props('p2')).wear).length >= 1, true); await ev(() => [...document.querySelectorAll('.we-foot button')].find((b) => /Undo/.test(b.textContent)).click()); await sleep(300); assert.deepEqual(Object.keys((await props('p2')).wear), ['hat']); await ev(() => [...document.querySelectorAll('.we-foot button')].find((b) => /Done/.test(b.textContent)).click()); await sleep(700); assert.equal(await ev(() => !!document.querySelector('.we-modal')), false); await section('memberBuffs'); await change('[data-sec=memberBuffs] select', 'speed'); await sleep(400); assert.deepEqual((await props('p2')).buffs, [{ id: 'speed', value: 15 }]);
  await section('memberSays'); await ev(() => document.querySelector('[data-says=add]').click()); await sleep(400); await ev(() => document.querySelector('[data-says=add]').click()); await sleep(400); await change('[data-says="1"] select', 'hurt'); await sleep(400); await change('[data-says="1"] input', 'We should rest.'); await sleep(400); assert.deepEqual((await props('p2')).says[1], { when: 'hurt', text: 'We should rest.' }); await shot('panel-says');
});
const who = [['party_member', [1.4, 0, 3], { name: 'Ada', level: 3, wear: { hat: ['cap'], top: ['longcoat'] }, says: [{ when: '', text: 'I found this coat in a tree. Do not ask.' }, { when: 'hurt', text: 'Let me take over. You look awful.' }] }], ['party_member', [-3, 0, 1], { name: 'Bo', who: 'lad', joins: 'start', wear: { hat: ['tophat'] } }], ['party_member', [-1.5, 0, -1], { name: 'Mirabelle', wear: { hat: null } }]];
await test('a punch and a bounce do to them what they do to the townsfolk', async () => {
  await load([['party_member', [0, 0, 0], { name: 'Ada' }]]); await play(); await ev(() => { window.__e = app.world.entities.find((x) => x.isMember); app.world.ctx.player.teleport({ x: 0, y: 3.4, z: 0 }); }); await until(() => __e.duckT < 0.2 && app.world.ctx.player.vel.y > 3, null, 8000); await shot('bounced');
  await ev(() => { const p = app.world.ctx.player; p.teleport({ x: 0, y: 0.05, z: 3 }); __e.onHit({ kind: 'punch', damage: 1, from: p }); }); await sleep(350); await shot('punched'); assert(await ev(() => __e.fleeT > 0));
  // Software rendering can take more than a second per second of play. Keep
  // the 25 second return deadline on the NPC clock, with a wall-clock guard.
  const deadline = await ev(() => __e.t + 25);
  await until(end => __e.t >= end || (__e.fleeT <= 0 && Math.hypot(__e.pos.x - __e.home.x, __e.pos.z - __e.home.z) < 1), deadline, 65000);
  assert(await ev(end => __e.t <= end && __e.fleeT <= 0 && Math.hypot(__e.pos.x - __e.home.x, __e.pos.z - __e.home.z) < 1, deadline));
});
await test('talking to someone lets them join', async () => {
  await load(who); await play(); await shot('meet'); await ev(() => app.world.ctx.player.teleport({ x: 0.6, y: 0.05, z: 3 })); await sleep(600); await key('KeyQ'); await sleep(1200); await key('Enter'); await sleep(700); await shot('talk'); for (let i = 0; i < 4 && !(await ev(() => app.world.ctx.crew.has('ada'))); i++) await key('Enter'); assert(await ev(() => app.world.ctx.crew.has('ada') && app.world.ctx.crew.has('bo')));
});
await test('the key plays the next one', async () => { await sleep(1200); await key('Digit9'); assert.equal(await ev(() => app.world.ctx.crew.played), 'bo'); await sleep(500); await shot('bo'); await key('Digit9'); assert.equal(await ev(() => app.world.ctx.crew.played + app.world.ctx.player.model.who), 'adalass'); await sleep(600); await shot('ada'); });
await test('the party page', async () => {
  await ev(() => { app.world.ctx.game.hearts = 1; app.world.ctx.journal.open('party'); }); await until(() => !!document.querySelector('.jr-party')); await sleep(1500); assert.equal(await ev(() => document.querySelectorAll('.jr-party button').length), 3); await ev(() => document.querySelector('[data-member=ada]').onmouseenter()); await sleep(200); assert.match(await ev(() => document.querySelector('.jr-talk').textContent), /take over/); await shot('page');
  await ev(() => document.querySelector('[data-member=me]').click()); await sleep(1500); assert.equal(await ev(() => app.world.ctx.crew.played + app.world.ctx.player.model.who), 'melad'); await shot('page-lad'); const cut = await ev(() => [...document.querySelectorAll('.jr-party b, .jr-party small')].filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent)); assert.deepEqual(cut, []); await key('Escape'); assert.equal(await ev(() => !!document.querySelector('.jr')), false);
});
await test('they run, jump and swing as anyone', async () => { await key('Digit9'); await key('Digit9'); await pg.keyboard.down('KeyW'); await sleep(700); await key('Space'); await shot('run'); await pg.keyboard.up('KeyW'); await sleep(600); assert(await ev(() => { const p = app.world.ctx.player; return p.pos.z < 2.5 && !p.dead; })); });
await close(); finish({ name: 'partyBrowser', status: offenders.length || errors.length ? 'FAIL' : 'PASS', summary: `${n} checks`, metrics: { checks: n }, offenders: [...offenders, ...errors.slice(0, 5)] });


