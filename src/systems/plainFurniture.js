// Furniture as an ordinary piece: what it does on its own, without the home system. Sitting, sleeping and reading come from
// src/systems/fixtures.js; here are the small things left: lamps, music, a bouncy sofa, toys, clock hands and idle movement.
// The home kit's furniture (src/kits/home/decorate.js) shares lightState and the music box.
//
// plainFurniture(ent, ctx, f) -> { fixtures(), dispose() }   f: the furniture record
import * as THREE from 'three';
import { liftPage } from '../successor/models/world/_page.js';
import { addFixture, addTick, reachOf } from './fixtures.js';

const _v = new THREE.Vector3();
const P = (ent) => ent.part?.props || {};
const AUTO = ['after sunset', 'daytime', 'nearby', 'channel'];
const sfx = (ctx, n, o) => { try { ctx.audio?.play?.(n, { volume: 0.6, ...o }); } catch (e) {} };
const fx = (ctx, k, pos, o) => { try { ctx.particles?.burst?.(k, pos, o || {}); } catch (e) {} };

// ------------------------------------------------------------------ lamps
export const isAutoLight = (ent) => AUTO.includes(P(ent).lightMode);
export const isNight = (hour) => hour < 5 || hour >= 17;
// the hour of the level: its running clock, or what its sky looks like
const hourOf = (ctx) => (ctx.clock?.active ? ctx.clock.hours : /night|dusk|moon|space/i.test(String(ctx.level?.settings?.sky || '')) ? 22 : 10.2);
export function lightState(ent, ctx, night) {
  const p = P(ent);
  if (p.lightMode === 'channel') return !!ctx.signals?.get?.(p.lightChannel || 'A');
  if (p.lightMode === 'nearby') { const r = Math.min(40, Math.max(1, +p.lightRange || 5)); return !!ctx.player?.pos && ent.pos.distanceToSquared(ctx.player.pos) < r * r; }
  return p.lightMode === 'after sunset' ? night : !night;
}

// ------------------------------------------------------------------ the music box: one plays at a time. c = {music, songKey, t}
export function stopBox(ctx, c) {
  c.music = false;
  if (ctx._musicBox === c) { ctx._musicBox = null; if (c.songKey && ctx.music?.source?.()?.override === c.songKey) ctx.music.auto(); }
  c.songKey = null;
}
export function playBox(ctx, c, ent, toast) {
  if (c.music) { stopBox(ctx, c); toast('Back to the level music'); return; }
  if (ctx._musicBox) stopBox(ctx, ctx._musicBox);
  ctx._musicBox = c; c.music = true;
  const song = P(ent).song, wanted = (typeof song === 'string' ? song : '').trim().replace(/^song:/, '').toLowerCase(), songs = ctx.level?.ext?.songs || {};
  const id = Object.keys(songs).find((key) => !wanted || key.toLowerCase() === wanted || String(songs[key]?.name).toLowerCase() === wanted);
  if (id && ctx.music?.set?.('song:' + id, { fade: 0.45 }) != null) { c.songKey = 'song:' + id; toast('Playing ' + (songs[id].name || id)); }
  else toast(wanted ? 'Song unavailable. Playing the music-box tune.' : 'Playing the music-box tune');
}
const MELODY = [0, 4, 7, 12, 11, 7, 4, 2, 0, 7, 9, 12, 14, 12, 9, 7];
export function tickBox(ctx, c, ent, f, dt) {
  if (!c.music) return;
  const beat = (n) => Math.floor(c.t * n) !== Math.floor((c.t - dt) * n);
  if (!c.songKey && beat(3)) sfx(ctx, 'ui', { volume: 0.19, pitch: Math.pow(2, MELODY[Math.floor(c.t * 3) % MELODY.length] / 12) });
  if (beat(1.5)) fx(ctx, 'sparkle', _v.set(ent.pos.x, ent.pos.y + f.size[1] * (ent.scale?.y || 1) + 0.2, ent.pos.z), { count: 2, color: 0xffd23f });
}

// ------------------------------------------------------------------ the piece
export function plainFurniture(ent, ctx, f) {
  if (!f || !ctx) return { fixtures() {}, dispose() {} };
  const p = P(ent), glows = [], anims = [], parts = [];
  ent.object3D?.traverse?.((m) => { if (/^glow/.test(m.name || '')) glows.push(m); if (/^anim/.test(m.name || '')) anims.push(m); });
  const c = { on: true, t: 0, spin: 0, music: false, songKey: null };
  const show = (on) => { c.on = on; for (const g of glows) g.visible = on; };
  const toast = (t) => { try { ctx.game?.toast?.(t); } catch (e) {} };
  const auto = f.verb === 'light' && isAutoLight(ent), idles = /disco|carousel|railway|mobile|globe/.test(f.id);
  if (f.verb === 'light') show(auto ? lightState(ent, ctx, isNight(hourOf(ctx))) : p.lit !== false);
  const top = () => _v.copy(ent.pos).setY(ent.pos.y + f.size[1] * (ent.scale?.y || 1));
  const use = {
    light: { label: () => (c.on ? 'Switch off' : 'Switch on'), act() { show(!c.on); if (p.lightOutput) ctx.signals?.set?.(p.lightOutput, c.on); sfx(ctx, 'ui', { pitch: c.on ? 1.4 : 0.9 }); } },
    bounce: { label: 'Bounce', act() { const pl = ctx.player; if (!pl) return; const v = f.id.includes('grav') ? 24 : 18; if (pl.bounce) pl.bounce(v); else if (pl.vel) pl.vel.y = v; sfx(ctx, 'spring'); fx(ctx, 'star', top(), { count: 6 }); } },
    music: { label: () => (c.music ? 'Stop the music' : 'Play music'), act: () => playBox(ctx, c, ent, toast) },
    ride: { label: 'Play', act: spin }, toy: { label: 'Play', act: spin },
  }[f.verb];
  function spin() { c.spin = 4; sfx(ctx, 'star', { volume: 0.4 }); fx(ctx, 'confetti', top(), { count: 12 }); }
  function tick(dt) {
    if (ent.inactive) return;
    c.t += dt;
    if (auto) { const on = lightState(ent, ctx, isNight(hourOf(ctx))); if (on !== c.on) show(on); }
    if (c.spin > 0) { c.spin = Math.max(0, c.spin - dt); for (const a of anims) a.rotation.y += dt * 3; }
    else if (f.verb === 'clock') { const h = hourOf(ctx); for (const a of anims) a.rotation.z = -((h % 12) / 12) * Math.PI * 2; }
    else if (idles) for (const a of anims) a.rotation.y += dt * 0.6;
    tickBox(ctx, c, ent, f, dt);
  }
  const set = ctx._plainFurniture ||= new Set(); set.add(ent); // a Home Plot or Room looks here for pieces to take in
  return {
    f,
    fixtures() {
      const on = use && !ent.def?.books && !auto && (p.canUse ?? (f.verb === 'light' || f.verb === 'bounce'));
      if (on) parts.push(addFixture(ent, ctx, { range: reachOf(ent), label: use.label, act: use.act }));
      const page = ent.object3D?.getObjectByName?.('page'); // a readable book's loose page
      if (page) parts.push(addTick(ctx, (dt) => { if (!ent.inactive) liftPage(page, c.t += dt); }));
      if (auto || on || (anims.length && (idles || f.verb === 'clock'))) parts.push(addTick(ctx, tick));
    },
    dispose() { set.delete(ent); if (c.music) stopBox(ctx, c); for (const x of parts) x.remove(); parts.length = 0; },
  };
}
