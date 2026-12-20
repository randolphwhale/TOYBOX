// W3-07 Home kit: the village. Villagers (8 personalities, daily schedules over named spots, barks, chat, gifts, friendship 0-10
// hearts, one request each from 12 templates), shops (rotating daily stock by preset, buy into storage, sell counter with a daily
// Hot Item at 1.5x), the museum (donate fish / bugs / finds, collection log, milestones with rewards, fossil skeletons), exhibits
// (tank, vivarium, plinth show what you donated), noticeboard, mailbox and spots.
import * as THREE from 'three';
import { PERSONALITIES, PERSONALITY_IDS, RAIN_OVERRIDE, LOOK_BY_NAME, VILLAGER_POOL, REQUEST_LABEL, LOST_ITEMS, GIFT_LINES, HEART_LINES, ACTIVITIES } from './data/folk.js';
import {MILESTONES,milestoneKey} from './data/museum.js';
import { FISH, BUGS, FINDS, EXHIBIT_FINDS, SPARK_POUCH, CROPS, HABITAT_LABEL, BUG_CLASSES, itemInfo, sellValue, SKELETON_SETS, timeMatches, weatherMatches } from './data/nature.js';
import { FURNITURE, furn, HOME_SETS } from '../../parts/kit_home.js';
import { FINISHES } from './finishes.js';
import { fishMesh, bugMesh, findMesh } from './models/critters.js';
import { kindOf, seeded, pickWeighted } from './state.js';

const _v = new THREE.Vector3();
const P = (ent) => ent?.part?.props || {};
const str = (ent, k, d) => (typeof P(ent)[k] === 'string' && P(ent)[k] ? P(ent)[k] : d);
const num = (ent, k, d, lo = -Infinity, hi = Infinity) => { const v = Number(P(ent)[k]); return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d; };
export const TOOLS = [['home_rod', 'Fishing Rod', 400], ['home_net', 'Bug Net', 400], ['home_shovel', 'Shovel', 500], ['home_can', 'Watering Can', 300]];
export {MILESTONES};

export function attachVillage(H) {
  const rand = H.rng('village');
  const ctx = H.ctx, kit = ctx.kit, home = H.home;
  const V = {};
  const scene = (o) => { if (o && ctx.root) ctx.root.add(o); return o; };
  const unscene = (o) => o?.parent?.remove(o);
  const player = () => { const p = ctx.player; return p && !p.dead ? p : null; };
  const pick = (rnd, a) => a[Math.floor(rnd() * a.length)];

  // ================================================================== spots
  H.factories.spot = (ent) => { ent.object3D.visible = false; return { name: str(ent, 'name', 'plaza'), sk: str(ent, 'kind', 'plaza') }; };
  V.spotPos = (kind, name, c) => {
    const spots = H.list('spot');
    let s = name && spots.find((x) => x.name.toLowerCase() === String(name).toLowerCase());
    if (!s) { const ofKind = spots.filter((x) => x.sk === kind); if (ofKind.length) s = ofKind[c ? Math.abs(H.hash(c.name + kind)) % ofKind.length : 0]; }
    if (s) return s.ent.pos;
    const near = (k) => H.first(k)?.ent.pos;
    const fb = { shop: near('shop'), museum: near('museum'), pond: near('pond'), garden: near('garden') || near('plot'), field: near('bugs') || near('dig'), bench: near('board') || near('plot'), plaza: near('board') || near('plot'), home: null }[kind];
    if (fb) { const a = (H.hash((c?.name || '') + kind) % 628) / 100; return _v.set(fb.x + Math.cos(a) * 2.2, fb.y, fb.z + Math.sin(a) * 2.2).clone(); }
    return c?.homePos || null;
  };

  // ================================================================== villagers
  const friend = (name) => home.friends[name] || (home.friends[name] = { pts: 0, talk: 0, gift: 0, req: null, met: false });
  V.hearts = (name) => Math.min(10, Math.floor((friend(name).pts || 0) / 10));
  V.addPts = (name, n) => { const f = friend(name); const before = V.hearts(name); f.pts = Math.max(0, Math.min(100, (f.pts || 0) + n)); const after = V.hearts(name); if (after > before) { H.toast(`${name}: ${'♥'.repeat(Math.min(after, 10))}`); H.sfx('star', { volume: 0.5 }); } };
  H.factories.villager = (ent) => {
    const name = str(ent, 'name', 'Pippa'); const known = LOOK_BY_NAME[name.toLowerCase()];
    const pers = PERSONALITIES[str(ent, 'personality', 'auto')] ? str(ent, 'personality', 'auto') : known?.personality || PERSONALITY_IDS[H.hash(name) % PERSONALITY_IDS.length];
    const refs = ent.object3D.userData?.refs || {};
    const c = {
      arrived: () => H.day >= num(ent, 'arrive', 1), name, pers, P: PERSONALITIES[pers], homePos: ent.pos.clone(), target: null, act: 'idle', walkT: 0, barkT: 3 + rand() * 6, bubble: '', bubbleT: 0, asleep: false, speed: 1.5 + (pers === 'sporty' ? 0.6 : pers === 'snoozy' ? -0.4 : 0),
      block() {
        const h = H.hour; const wet = H.weatherKind === 'rain' || H.weatherKind === 'storm';
        let b = c.P.day.find(([a, z]) => h >= a && h < z) || c.P.day[0];
        if (wet && b[3] !== 'sleep') { const ov = RAIN_OVERRIDE[pers]; if (ov !== null) b = [b[0], b[1], ov || 'home', ov ? b[3] : 'read']; }
        return b;
      },
      tick(dt) {
        if (!c.arrived()) { ent.object3D.visible = false; return; }
        const [, , spot, act] = c.block(); c.act = act;
        const tgt = spot === 'home' ? (V.spotPos('home', str(ent, 'home', ''), c) || c.homePos) : V.spotPos(spot, null, c) || c.homePos;
        const p = player(); const far = p ? p.pos.distanceTo(ent.pos) > 45 : true;
        c.asleep = act === 'sleep' && tgt && ent.pos.distanceTo(tgt) < 1.5;
        ent.object3D.visible = !c.asleep || ent.pos.distanceTo(tgt) > 1.5;
        if (H.panelOpen && H.talking === c) { c.face(p); c.anim(dt, 0); return; }
        if (tgt) {
          const dx = tgt.x - ent.pos.x, dz = tgt.z - ent.pos.z; const d = Math.hypot(dx, dz);
          if (far && d > 2) { ent.pos.set(tgt.x, tgt.y, tgt.z); c.anim(dt, 0); }
          else if (d > 0.8) {
            const v = Math.min(d, c.speed * dt); ent.pos.x += (dx / d) * v; ent.pos.z += (dz / d) * v;
            const g = ctx.world?.groundAt?.(ent.pos.x, ent.pos.z, ent.pos.y + 1.2, 4); if (g) ent.pos.y += (g.y - ent.pos.y) * Math.min(1, dt * 10);
            const want = Math.atan2(dx, dz); ent.yaw += wrap(want - ent.yaw) * Math.min(1, dt * 6); c.anim(dt, 1);
          } else { c.anim(dt, 0); if (p && p.pos.distanceTo(ent.pos) < 4) c.face(p, dt); }
        }
        // barks above the head when you are near
        c.bubbleT -= dt; if (c.bubbleT <= 0) c.bubble = '';
        c.barkT -= dt; if (c.barkT <= 0) { c.barkT = 8 + rand() * 10; if (p && p.pos.distanceTo(ent.pos) < 9 && !c.asleep) { const req = friend(name).req; c.bubble = req && !req.done && rand() < 0.4 ? '❗ ' + req.short : c.asleep ? 'Zzz' : pick(rand, c.P.barks); c.bubbleT = 3.2; } }
        if (c.asleep) { c.bubble = 'Zzz'; c.bubbleT = 1; }
      },
      face(p, dt = 0.2) { if (!p) return; const want = Math.atan2(p.pos.x - ent.pos.x, p.pos.z - ent.pos.z); ent.yaw += wrap(want - ent.yaw) * Math.min(1, dt * 5); },
      anim(dt, moving) {
        c.walkT += dt * (moving ? 9 : 2); const s = Math.sin(c.walkT);
        if (refs.legL) refs.legL.rotation.x = moving ? s * 0.6 : 0; if (refs.legR) refs.legR.rotation.x = moving ? -s * 0.6 : 0;
        if (refs.armL) refs.armL.rotation.x = moving ? -s * 0.5 : Math.sin(c.walkT * 0.5) * 0.05; if (refs.armR) refs.armR.rotation.x = moving ? s * 0.5 : (c.act === 'fish' || c.act === 'net' ? -1.2 : c.act === 'water' || c.act === 'sweep' ? -0.6 + Math.sin(c.walkT) * 0.3 : 0);
        if (refs.bod) refs.bod.position.y = moving ? Math.abs(s) * 0.04 : (c.act === 'exercise' ? Math.abs(Math.sin(c.walkT * 2)) * 0.15 : Math.sin(c.walkT * 0.7) * 0.01);
        if (refs.head) refs.head.rotation.z = c.act === 'sing' ? Math.sin(c.walkT) * 0.15 : 0;
      },
      interact: { range: 2.2, label: () => (c.asleep ? `${name} is asleep` : `Talk to ${name}`), when: () => ent.object3D.visible, act: () => { if (c.asleep) { H.toast(`${name} is fast asleep. Zzz...`); return; } V.talk(c); } },
    };
    if (!c.arrived()) ent.object3D.visible = false;
    friend(name);
    return c;
  };
  V.villagers = () => H.list('villager').filter(c => c.arrived());
  // ---- talk
  V.greeting = (c) => { const h = V.hearts(c.name); let line = HEART_LINES[0][1]; for (const [n, l] of HEART_LINES) if (h >= n) line = l; return line.replace('{player}', 'friend'); };
  V.talk = (c) => {
    const f = friend(c.name); const first = !f.met; f.met = true;
    if (first) V.makeRequest(c, true);
    H.talking = c; H.sfx('ui', { pitch: 1.3 });
    H.panels?.villagerTalk?.(c, { first, onClose: () => { H.talking = null; } });
  };
  V.chat = (c) => {
    const f = friend(c.name); const today = f.talk !== H.day; if (today) { f.talk = H.day; H.stat('chat'); V.addPts(c.name, 3); }
    const lines = [...c.P.barks, `I like ${c.P.loves.join(' and ')} things.`, `Right now I am usually ${ACTIVITIES[c.act]?.toLowerCase() || 'about'}.`, V.tip()];
    return lines[Math.floor(rand() * lines.length)] + (today ? '' : ' (You already chatted today.)');
  };
  V.tip = () => { const now = [...FISH, ...BUGS].filter((x) => timeMatches(x.when, H.phase) && weatherMatches(x.wx, H.weatherKind) && x.rarity !== 'common'); const x = now[Math.floor(rand() * now.length)]; if (!x) return 'Lovely weather for a walk.'; return x.kind === 'fish' ? `I heard ${x.name}s bite around now in the ${HABITAT_LABEL[x.hab].toLowerCase()}.` : `I saw a ${x.name} near the ${x.host === 'any' ? 'paths' : x.host + 's'} earlier.`; };
  V.giveGift = (c, idd) => {
    const f = friend(c.name); if (!H.bag.take(idd, 1)) return '';
    const k = kindOf(idd); const info = H.infoOf(idd);
    const loves = c.P.loves; const tags = [k, info?.group, /Flower|Moonflower|Sunflower/.test(info?.name || '') ? 'flower' : '', /Apple|Plum|Peach|Strawberry/.test(info?.name || '') ? 'fruit' : ''];
    const love = tags.some((t) => t && loves.includes(t)) || idd === 'crop_moonflower'; const like = (info?.value || 0) >= 60;
    const first = f.gift !== H.day; f.gift = H.day; H.stat('gift');
    V.addPts(c.name, first ? (love ? 8 : like ? 4 : 1) : 1);
    H.sfx(love ? 'star' : 'pickup');
    return (love ? GIFT_LINES.love : like ? GIFT_LINES.like : GIFT_LINES.meh)[Math.floor(rand() * 3)];
  };
  // ---- requests (12 templates)
  V.makeRequest = (c, force) => {
    const f = friend(c.name); if (f.req && !f.req.done) return f.req;
    const rnd = seeded(c.name + '|req|' + H.day);
    if (!force && rnd() > 0.75) { f.req = null; return null; }
    const kinds = [...c.P.requests, 'catch', 'bug', 'crop', 'deliver', 'lost', 'decorate', 'donate', 'grow', 'fish', 'find', 'set', 'cook'];
    let kind = rnd() < 0.7 ? pick(rnd, c.P.requests) : pick(rnd, kinds);
    const others = V.villagers().filter((x) => x !== c);
    if (kind === 'deliver' && !others.length) kind = 'crop';
    if (kind === 'lost' && !H.list('dig').length) kind = 'catch';
    if ((kind === 'decorate' || kind === 'set') && !H.list('plot').length && !H.list('room').length) kind = 'bug';
    const r = { kind, day: H.day, done: false, reward: 80 + Math.floor(rnd() * 6) * 40 };
    switch (kind) {
      case 'catch': { const hab = pick(rnd, [...new Set((H.list('pond').map((p) => p.hab).concat(['pond'])))]); r.hab = hab; r.text = `Could you catch me any fish from the ${HABITAT_LABEL[hab].toLowerCase()}?`; r.short = 'A fish, please!'; break; }
      case 'fish': r.size = 3 + Math.floor(rnd() * 2); r.text = `I want to see a big fish. Size ${r.size} or more!`; r.short = 'A big fish!'; r.reward += 120; break;
      case 'bug': { const cls = pick(rnd, ['flutter', 'hopper', 'skitter', 'lurker', 'glow']); r.cls = cls; r.text = `Could you net me a ${BUG_CLASSES[cls].toLowerCase()} bug?`; r.short = 'A bug, please!'; break; }
      case 'find': r.group = rnd() < 0.7 ? 'fossil' : 'relic'; r.text = `I would love a ${r.group} from the dig field.`; r.short = `A ${r.group}!`; r.reward += 100; break;
      case 'crop': { const cr = pick(rnd, CROPS.filter((x) => x.days <= 5 && !x.tree && x.soil === 'any')); r.id = cr.id; r.n = 1 + Math.floor(rnd() * 3); r.text = `I fancy ${r.n} ${cr.name}${r.n > 1 ? 's' : ''}. Got any?`; r.short = `${r.n} ${cr.name}`; break; }
      case 'grow': r.n = 3 + Math.floor(rnd() * 4); r.base = home.stats.harvested || 0; r.text = `Harvest ${r.n} crops from your garden and tell me all about it.`; r.short = 'Go gardening!'; break;
      case 'cook': r.text = 'I am so hungry... could you cook me something?'; r.short = 'A cooked meal!'; r.reward += 80; break;
      case 'deliver': { const to = pick(rnd, others); r.to = to.name; r.carry = false; r.text = `Please take this parcel to ${to.name}.`; r.short = `Parcel for ${to.name}`; break; }
      case 'lost': r.item = pick(rnd, LOST_ITEMS); r.found = false; r.text = `I lost my ${r.item} near the dig field! Look for a glinting crack.`; r.short = `My ${r.item}!`; V.plantLost(c.name, r.item); break;
      case 'decorate': r.n = 5 + Math.floor(rnd() * 6); r.base = 0; r.text = `Make your home cosy: have ${r.n} pieces of furniture placed.`; r.short = 'Decorate!'; break;
      case 'set': { const s = pick(rnd, HOME_SETS); r.set = s[0]; r.text = `I adore the ${s[2]} set. Own 3 pieces of it?`; r.short = s[2]; r.reward += 160; break; }
      case 'donate': r.n = 2 + Math.floor(rnd() * 2); r.base = home.stats.donated || 0; r.text = `Donate ${r.n} new things to the museum!`; r.short = 'Visit the museum'; break;
    }
    f.req = r; return r;
  };
  V.plantLost = (who, item) => { const d = H.first('dig'); if (!d) return; const a = rand() * 6.28; const x = d.ent.pos.x + Math.cos(a) * 1.5, z = d.ent.pos.z + Math.sin(a) * 1.5; const m = ctx.kit ? (() => { const g = kit.group(); const s = kit.star(0.12, 0.03, kit.glow(0x9ae8ff)); s.position.y = 0.05; g.add(s); return g; })() : null; if (m) { m.position.set(x, d.ent.pos.y + 0.04, z); scene(m); } d.cracks.push({ i: 1000 + Math.floor(rand() * 999), x, z, lost: { who, item }, mesh: m }); };
  V.foundLost = (l) => { const f = friend(l.who); if (f.req && f.req.kind === 'lost') { f.req.found = true; H.hud?.catchCard({ id: 'lost', name: `${l.who}'s ${l.item}`, kind: 'find', fact: `Take it back to ${l.who}!` }); H.sfx('star'); } };
  V.reqStatus = (c) => {
    const r = friend(c.name).req; if (!r || r.done) return { ok: false, text: 'No request today.' };
    const fishIn = (pred) => H.bag.list((idd) => kindOf(idd) === 'fish').find((x) => x.info && pred(x.info));
    switch (r.kind) {
      case 'catch': { const x = fishIn((f) => f.hab === r.hab); return { ok: !!x, take: x?.id, text: x ? `Hand over your ${x.info.name}?` : `Needs a fish from the ${HABITAT_LABEL[r.hab].toLowerCase()}.` }; }
      case 'fish': { const x = fishIn((f) => f.size >= r.size); return { ok: !!x, take: x?.id, text: x ? `Hand over your ${x.info.name}?` : `Needs a size ${r.size}+ fish.` }; }
      case 'bug': { const x = H.bag.list((idd) => kindOf(idd) === 'bug').find((y) => y.info?.cls === r.cls); return { ok: !!x, take: x?.id, text: x ? `Hand over your ${x.info.name}?` : `Needs a ${BUG_CLASSES[r.cls].toLowerCase()} bug.` }; }
      case 'find': { const x = H.bag.list((idd) => kindOf(idd) === 'find').find((y) => y.info?.group === r.group); return { ok: !!x, take: x?.id, text: x ? `Hand over the ${x.info.name}?` : `Needs a ${r.group}.` }; }
      case 'crop': return { ok: H.bag.count(r.id) >= r.n, take: r.id, n: r.n, text: `${H.bag.count(r.id)} / ${r.n} ${itemInfo(r.id)?.name}` };
      case 'grow': { const got = (home.stats.harvested || 0) - r.base; return { ok: got >= r.n, text: `Harvested ${Math.max(0, got)} / ${r.n}` }; }
      case 'cook': { const x = ['good_meal', 'good_tonic'].find((g) => H.bag.count(g) > 0); return { ok: !!x, take: x, text: x ? `Hand over your ${H.nameOf(x)}?` : 'Cook at a stove, hearth or cauldron.' }; }
      case 'deliver': return { ok: !!r.delivered, text: r.delivered ? `${r.to} got the parcel!` : `Take the parcel to ${r.to}.` };
      case 'lost': return { ok: !!r.found, text: r.found ? `Give back the ${r.item}?` : `Dig up the glinting crack in the dig field.` };
      case 'decorate': { const n = H.decor?.placedCount?.() || 0; return { ok: n >= r.n, text: `${n} / ${r.n} pieces placed` }; }
      case 'set': { const n = FURNITURE.filter((f) => f.set === r.set && (H.bag.count('f:' + f.id) > 0 || H.decor?.isPlaced?.(f.id))).length; return { ok: n >= 3, text: `${n} / 3 pieces owned` }; }
      case 'donate': { const got = (home.stats.donated || 0) - r.base; return { ok: got >= r.n, text: `Donated ${Math.max(0, got)} / ${r.n}` }; }
    }
    return { ok: false, text: '' };
  };
  V.completeRequest = (c) => {
    const f = friend(c.name); const r = f.req; const st = V.reqStatus(c); if (!r || !st.ok) return false;
    if (st.take && !H.bag.take(st.take, st.n || 1)) return false;
    r.done = true; H.addSparks(r.reward, 'request'); V.addPts(c.name, 12); H.stat('requests');
    // friendship gifts: furniture from their favourite set at 4+ hearts
    if (V.hearts(c.name) >= 4 && rand() < 0.6) { const pool = FURNITURE.filter((x) => !x.signature && x.price <= 1200); const g = pool[H.hash(c.name + H.day) % pool.length]; H.bag.add('f:' + g.id, 1); H.toast(`${c.name} gave you a ${g.label}!`); }
    H.sfx('win', { volume: 0.5 }); H.rule('requestDone', { who: c.name }); H.emit('homeRequest', { who: c.name, kind: r.kind }); H.commit();
    return true;
  };
  V.onTalkDeliver = (c) => { for (const o of V.villagers()) { const r = friend(o.name).req; if (r && !r.done && r.kind === 'deliver' && r.to === c.name && !r.delivered) { r.delivered = true; V.addPts(c.name, 3); return `${o.name} sent this? How lovely!`; } } return null; };
  V.checkRequests = () => { H.hud?.dirty(); };
  H.onDay.push(() => { for (const c of V.villagers()) { const f = friend(c.name); if (f.req?.done || (f.req && H.day - f.req.day > 3)) f.req = null; V.makeRequest(c, false); } V.mailDay(); });
  H.onStart.push(() => { for (const c of V.villagers()) if (friend(c.name).met) V.makeRequest(c, false); });

  // ================================================================== shops
  H.factories.shop = (ent) => {
    const pre = str(ent, 'preset', 'furniture'); const name = str(ent, 'name', 'Shop');
    const keeper = ent.object3D.getObjectByName?.('animKeeper'); const krefs = keeper?.userData?.refs || {};
    const c = {
      pre, name, t: 0,
      stock() {
        const key = name + '|' + pre + '|' + (str(ent, 'rotate', 'day') === 'never' ? 0 : H.day); const rnd = seeded(key);
        const pool = H.decor?.catalogue?.() || FURNITURE; const out = [];
        const take = (list, n, map) => { const a = list.slice(); for (let i = 0; i < n && a.length; i++) out.push(map(a.splice(Math.floor(rnd() * a.length), 1)[0])); };
        const fItem = (f) => ({ id: 'f:' + f.id, name: f.label, price: f.price, kind: 'furniture', f });
        if(pre==='seasonal'){
          const season=ctx.clock?.calendar?.season||['spring','summer','autumn','winter'][Math.floor((H.day-1)/7)%4];
          take(pool.filter(f=>f.set===season),10,fItem);
        }
        else if (pre === 'furniture') { take(pool.filter((f) => f.set === 'base' && ['essentials', 'lighting'].includes(f.group)), 2, fItem); take(pool.filter((f) => !f.signature && f.set !== 'base'), 6, fItem); take(pool.filter((f) => f.set === 'base' && !['essentials'].includes(f.group)), 2, fItem); }
        else if (pre === 'general') { for (const [tid, tn, pr] of TOOLS) out.push({ id: 'tool:' + tid, name: tn, price: pr, kind: 'tool', owned: !!ctx.equipment?.has?.(tid) }); out.push({ id: 'seed_turnip', name: 'Turnip Seeds', price: 8, kind: 'seed' }); take(CROPS.filter((x) => x.id !== 'crop_turnip' && !x.tree && x.days <= 6), 4, (cr) => ({ id: cr.seedId, name: cr.name + ' Seeds', price: cr.seed, kind: 'seed' })); take(pool.filter((f) => f.group === 'kitchen' || f.group === 'utility'), 2, fItem); }
        else if (pre === 'seeds') { take(CROPS, 9, (cr) => ({ id: cr.seedId, name: cr.name + (cr.tree ? ' Sapling' : ' Seeds'), price: cr.seed, kind: 'seed' })); }
        else if (pre === 'finishes') { take(FINISHES.filter((x) => x.kind === 'wall'), 5, (fi) => ({ id: 'w:' + fi.id, name: fi.name, price: fi.price, kind: 'finish', fi })); take(FINISHES.filter((x) => x.kind === 'floor'), 5, (fi) => ({ id: 'w:' + fi.id, name: fi.name, price: fi.price, kind: 'finish', fi })); }
        else if (pre === 'travelling') { take(FURNITURE.filter((f) => f.signature), 4, (f) => ({ ...fItem(f), price: Math.round(f.price * 1.1) })); take(FINISHES, 2, (fi) => ({ id: 'w:' + fi.id, name: fi.name, price: fi.price * 2, kind: 'finish', fi })); take(CROPS.filter((x) => x.tree || x.id === 'crop_moonflower'), 2, (cr) => ({ id: cr.seedId, name: cr.name + (cr.tree ? ' Sapling' : ' Seeds'), price: cr.seed * 2, kind: 'seed' })); }
        // extra fixed stock from the maker: "id:price, id:price"
        const extra = str(ent, 'stock', ''); if (extra) for (const tok of extra.split(',')) { const [idd, pr] = tok.trim().split(':'); const f = furn(idd); if (f) out.push({ ...fItem(f), price: +pr || f.price }); else if (itemInfo(idd)) out.push({ id: idd, name: itemInfo(idd).name, price: +pr || 50, kind: kindOf(idd) }); }
        const disc = P(ent).discount; if (disc) for (const it of out) it.price = Math.round(it.price * (1 - Math.min(0.9, +disc / 100)));
        return out;
      },
      hot() { const rnd = seeded('hot|' + H.day); const pool = [...FISH.filter((f) => f.rarity !== 'legend'), ...BUGS.filter((b) => b.rarity !== 'legend'), ...CROPS]; return pool[Math.floor(rnd() * pool.length)].id; },
      price(idd) { return Math.round(sellValue(idd) * (idd === c.hot() ? 1.5 : 1) * (str(ent, 'preset', '') === 'travelling' ? 1.1 : 1)) || Math.round((H.infoOf(idd)?.value || 0)); },
      open() {
        const a=num(ent,'open',6,0,24), b=num(ent,'close',22,0,24);
        return a===b || (a<b ? H.hour>=a && H.hour<b : H.hour>=a || H.hour<b);
      },
      buy(it) {
        if (it.kind === 'tool' && ctx.equipment?.has?.(it.id.slice(5))) return 'You already have one';
        if (!H.spend(it.price)) return 'Not enough sparks';
        if (it.kind === 'tool') { ctx.equipment?.give?.(it.id.slice(5)); } else H.bag.add(it.id, 1);
        H.sfx('coin'); H.emit('purchase', { give: it.id, price: it.price }); H.commit(); return 'ok';
      },
      sell(idd, n = 1) { const pr = c.price(idd); if (!H.bag.take(idd, n)) return 0; H.addSparks(pr * n, 'sell'); H.stat('sold', n); H.emit('homeSell', { id: idd, price: pr }); H.sfx('coin'); H.commit(); return pr * n; },
      tick(dt) { c.t += dt; if (krefs.armR) krefs.armR.rotation.x = Math.sin(c.t * 1.3) * 0.15; if (krefs.head) krefs.head.rotation.y = Math.sin(c.t * 0.5) * 0.3; },
      interact: { range: 3, label: () => (c.open() ? `Shop at ${name}` : `${name} is closed`), act: () => { if (!c.open()) { H.toast(`${name} is closed. Open ${num(ent, 'open', 6)}:00 to ${num(ent, 'close', 22)}:00`); return; } H.panels?.shop?.(c); } },
    };
    return c;
  };

  // ================================================================== museum
  const isExhibit=id=>id!==SPARK_POUCH&&['fish','bug','find'].includes(itemInfo(id)?.kind);
  V.donatable=id=>isExhibit(id)&&!home.museum[id];
  V.exhibits=kind=>kind==='fish'?FISH:kind==='bug'?BUGS:EXHIBIT_FINDS;
  V.total=()=>FISH.length+BUGS.length+EXHIBIT_FINDS.length;
  // Skeleton display flags are not separate pieces. Leave unavailable pack
  // records intact so a visit with that pack enabled restores its exhibits.
  V.donatedCount=kind=>Object.keys(home.museum).filter(id=>
    home.museum[id]&&isExhibit(id)&&(!kind||kindOf(id)===kind)).length;
  V.awards=()=>{
    const tiers=MILESTONES.map(([at,fid,sparks])=>({at,fid,sparks,earned:!!home.given[milestoneKey(at)]}));
    return {tiers,next:tiers.find(t=>!t.earned),earned:tiers.filter(t=>t.earned).length};
  };
  V.milestones=()=>{
    const n=V.donatedCount();
    let changed=false;
    for(const [at,fid,sp] of MILESTONES){
      const key=milestoneKey(at);
      if(n<at||home.given[key])continue;
      home.given[key]=true;
      H.bag.add('f:'+fid);
      H.addSparks(sp,'museum');changed=true;
      H.toast('Museum milestone '+at+'! You got a '+(furn(fid)?.label||fid)+' and '+sp+' sparks');
    }
    for(const sk of SKELETON_SETS){
      const key='skel_'+sk.id;
      if(home.museum[key]||!sk.pieces.every(p=>home.museum[p]))continue;
      home.museum[key]=H.day;changed=true;
      H.toast('The '+sk.name+' skeleton stands complete!');
    }
    return changed;
  };
  // Previous versions checked grants only on the donation itself. Restore a
  // complete base-only museum even if there is nothing left to donate.
  H.onStart.push(()=>{if(V.milestones())H.commit();});
  V.donateAll=()=>{
    const list=H.bag.list(V.donatable).map(x=>x.id),got=[];
    for(const id of list){
      if(!H.bag.take(id))continue;
      home.museum[id]=H.day;got.push(id);
      H.emit('homeDonate',{id});H.rule('donated',{id});
    }
    if(got.length){
      H.stat('donated',got.length);V.milestones();H.commit();
      H.sfx('win',{volume:.45});
    }
    return got;
  };
  H.factories.museum = (ent) => {
    const keeper = ent.object3D.getObjectByName?.('animKeeper'); const krefs = keeper?.userData?.refs || {}; let t = 0;
    return { name: str(ent, 'name', 'Village Museum'), tick(dt) { t += dt; if (krefs.head) krefs.head.rotation.x = Math.sin(t * 0.8) * 0.08; },
      interact: { range: 3, label: () => { const n = H.bag.list(V.donatable).length; return n ? `Donate ${n} new thing${n > 1 ? 's' : ''}` : 'Museum'; }, act: () => H.panels?.museum?.() } };
  };
  // exhibits: show donated things (auto = newest, or one pinned id)
  const exhibit = (kind) => (ent) => {
    const holder = ent.object3D.getObjectByName?.('animExhibit') || ent.object3D; const W = num(ent, 'w', 3, 1.5, 12);
    const c = { items: [], t: 0, key: '',
      refresh() {
        const pinned = str(ent, 'show', 'auto'); const ids = Object.keys(home.museum).filter((k) => kindOf(k) === kind).sort((a, b) => home.museum[b] - home.museum[a]);
        const list = pinned !== 'auto' && home.museum[pinned] ? [pinned] : ids.slice(0, kind === 'find' ? Math.max(1, Math.round(W / 1.2)) : Math.max(3, Math.round(W * 1.5)));
        const key = list.join(','); if (key === c.key) return; c.key = key;
        for (const it of c.items) holder.remove(it.m); c.items.length = 0;
        list.forEach((idd, i) => { const info = itemInfo(idd); if (!info) return; const m = kind === 'fish' ? fishMesh(kit, info) : kind === 'bug' ? bugMesh(kit, info) : findMesh(kit, info); if (kind === 'bug') m.scale.setScalar(2.2); if (kind === 'find') m.scale.setScalar(1.8); holder.add(m); c.items.push({ m, i, ph: i * 1.7 }); });
        if (kind === 'find') c.items.forEach((it, i) => { const n = c.items.length; it.m.position.set(-W / 2 + (i + 0.5) * W / n, 0.6 + 0.5, 0); });
      },
      tick(dt) {
        c.t += dt; if (Math.floor(c.t * 2) !== Math.floor((c.t - dt) * 2)) c.refresh();
        for (const it of c.items) { const T = c.t * 0.5 + it.ph; if (kind === 'fish') { it.m.position.set(Math.sin(T) * (W / 2 - 0.4), Math.sin(T * 1.7) * 0.25, Math.cos(T * 0.8) * 0.3); it.m.rotation.y = Math.atan2(Math.cos(T), -Math.sin(T * 0.8) * 0.3) ; } else if (kind === 'bug') { it.m.position.set(Math.sin(T * 0.7) * (W / 2 - 0.4), -0.3 + Math.abs(Math.sin(T * 1.3)) * 0.4, Math.cos(T * 0.9) * 0.3); it.m.rotation.y = T; } else it.m.rotation.y += dt * 0.4; }
      },
      interact: { range: 2.4, label: () => (c.items.length ? `Look at the ${kind === 'fish' ? 'tank' : kind === 'bug' ? 'vivarium' : 'display'}` : 'Empty exhibit'), act: () => H.panels?.museum?.(kind) },
    };
    H.onStart.push(() => c.refresh());
    return c;
  };
  H.factories.tank = exhibit('fish'); H.factories.vivarium = exhibit('bug'); H.factories.plinth = exhibit('find');

  // ================================================================== noticeboard, mailbox
  H.factories.board = (ent) => ({ interact: { range: 2.4, label: () => 'Read the noticeboard', act: () => H.panels?.board?.() } });
  H.factories.mailbox = (ent) => ({ interact: { range: 1.8, label: () => (home.mail.some((m) => !m.read) ? 'New mail!' : 'Mailbox'), act: () => H.panels?.mail?.() } });
  V.mailDay = () => {
    const rnd = seeded('mail|' + H.day);
    for (const c of V.villagers()) { const h = V.hearts(c.name); if (h >= 3 && rnd() < 0.25) { const pool = FURNITURE.filter((f) => !f.signature && f.price <= 900); const f = pool[Math.floor(rnd() * pool.length)]; home.mail.push({ from: c.name, text: `Thought you might like this for your home! - ${c.name}`, item: 'f:' + f.id, day: H.day }); } }
    if (H.day % 3 === 0) { const sh = H.first('shop'); if (sh) home.mail.push({ from: sh.name, text: `New stock in today at ${sh.name}! Come and browse.`, item: null, day: H.day }); }
    if (home.mail.length > 30) home.mail.splice(0, home.mail.length - 30);
  };
  V.update = (dt) => { if (!H.started) H.start(); };
  V.dispose = () => {};
  return V;
}
const wrap = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
