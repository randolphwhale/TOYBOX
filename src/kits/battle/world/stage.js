// W3-05 battle world: in-level staging for a battle (docs/design/battle.md 16.1, 16.2, 16.4).
// createStage(ctx) -> stage
//   stage.open({ center, dir, surface, foeActor?, arena? })   builds the pad (ground-hugging when the ground is flat enough, else a
//        floating themed pad), places the hero behind slot 0, the trainer behind slot 1, freezes and hides nearby actors, owns the camera
//   stage.setPet(side, species, rec, {entry})    builds the procedural pet model for that slot (with an entry hop)
//   stage.removePet(side, how = 'recall'|'faint'|'gone')
//   stage.act(verb, side, {type, color, power, hits, target}) -> Promise   move animation verbs: lunge pounce spin shoot beam rain aura
//        field toss vanish (plus react: hurt, crit, faint, happy, status, heal, throw, befriend, evolve)
//   stage.shot(name, side?)   camera: wide | attacker | impact | field | faint | entry | intro | outro
//   stage.screenPos(side, dy) -> {x, y} | null (CSS px of a point above the pet: damage numbers, emotes)
//   stage.wait(s) -> Promise (render-frame clock; speed: stage.speed 1 / 2 fast / 8 skip)
//   stage.frame(dt)   per render frame: idle loops, tweens, camera
//   stage.close()     restores actors, camera (the rig blends back) and removes every mesh
// Everything here is cosmetic: the engine result never depends on it, so `fast` / `skip` speeds and headless runs are free.
import * as THREE from 'three';
import { buildPet, animatePet, disposePet } from './petModel.js';
import { typeLook, SURFACE_LOOK, mix } from './look.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _u = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
const ease = (k) => (k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2);
const smooth = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));
export const SLOT_DIST = 3.1;

export function createStage(ctx) {
  const kit = ctx.kit;
  const S = {
    open: false, speed: 1, center: new THREE.Vector3(), dir: new THREE.Vector3(0, 0, 1), right: new THREE.Vector3(1, 0, 0), groundY: 0,
    root: null, previews: [], pets: [null, null], petT: 0, tweens: [], waits: [], hidden: [], frozen: [], camMode: 'wide', camSide: 0, camT: 0,
    cam: { pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: 45, cut: true }, tgt: { pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: 45 },
    shake: 0, floating: false, padMat: null, padBase: 0, padTint: null, padTintK: 0, foeActor: null, poses: [], cameraBase: null, cutsceneBase: false, time: 0,
  };
  const scene = () => ctx.scene || ctx.root || null;
  const threeCam = () => ctx.camera?.camera || ctx.worldRef?.deps?.camera || null;
  const burst = (k, p, o) => { try { ctx.particles?.burst(k, p, o || {}); } catch (e) {} };
  const sfx = (n, o) => { try { ctx.audio?.play(n, { volume: 0.8, ...(o || {}) }); } catch (e) {} };

  // ------------------------------------------------------------------ tweens / waits (render-frame clock)
  S.tween = (dur, fn) => new Promise((res) => { if (!S.open) return res(); const d = Math.max(0.001, dur); if (S.speed >= 8) { try { fn(1); } catch (e) {} return res(); } S.tweens.push({ t: 0, d, fn, res }); });
  S.wait = (s) => new Promise((res) => { if (!S.open || !(s > 0) || S.speed >= 8) return res(); S.waits.push({ left: s, res }); });
  S.slot = (side, out = new THREE.Vector3()) => out.copy(S.center).addScaledVector(S.dir, side === 0 ? -SLOT_DIST : SLOT_DIST);
  S.petTop = (side, out = new THREE.Vector3()) => { const p = S.pets[side]; S.slot(side, out); out.y += (p?.h || 1) * 0.6; return out; };

  // ------------------------------------------------------------------ open / close
  // A ground ray alone cannot see a sign, starter stand or a decorative
  // railing. A floating pad above nearby scenery keeps both opponents in
  // view without moving a collider or taking apart a batch of static art.
  const performer=e=>e.isActor || e.isEnemy || e.isPal || e.isNPC || e.isTrainer || e.npc ||
    /^bt_(trainer|leader)$/.test(e.part?.type || '');
  function stageFloor(arena) {
    let top=S.groundY;
    for(const e of ctx.entities||[]){
      if(!e?.pos || !e.object3D || e===arena || e.alive===false || e.inactive || performer(e))continue;
      const type=e.part?.type;
      if(!type || type==='start' || type==='bt_zone' || type==='bt_arena' || e.def?.category==='logic')continue;
      const size=e.def?.size;
      if(!Array.isArray(size))continue;
      const h=size[1]*(e.scale?.y||1);
      if(!(h>0) || !Number.isFinite(h) || e.pos.y>S.groundY+7 || e.pos.y+h<=S.groundY+.16)continue;
      const dx=e.pos.x-S.center.x,dz=e.pos.z-S.center.z;
      // Use the oriented footprint, so a long fence beside the arena
      // cannot raise it merely because the fence is long.
      const sin=Math.sin(e.yaw||0),cos=Math.cos(e.yaw||0);
      const x=Math.max(0,Math.abs(dx*cos-dz*sin)-.5*size[0]*(e.scale?.x||1));
      const z=Math.max(0,Math.abs(dx*sin+dz*cos)-.5*size[2]*(e.scale?.z||1));
      if(!(x*x+z*z<6.2*6.2))continue;
      top=Math.max(top,e.pos.y+h+.24);
    }
    if(top>S.groundY){S.groundY=top;S.floating=true}
  }
  S.openArena = (o = {}) => {
    S.close(true);
    S.open = true; S.speed = o.speed || 1; S.time = 0;
    S.center.copy(o.center); S.dir.copy(o.dir).setY(0); if (S.dir.lengthSq() < 1e-6) S.dir.set(0, 0, 1); S.dir.normalize();
    S.right.crossVectors(S.dir, UP).normalize().negate(); // right-hand side when facing dir
    // flat enough? sample a 7 m disc
    const hs = []; let ok = true;
    const gy = (x, z) => { try { return ctx.world?.groundAt?.(x, z, S.center.y + 3, 8)?.y; } catch (e) { return undefined; } };
    for (let i = 0; i < 9; i++) {
      const a = (i / 8) * Math.PI * 2, r = i === 8 ? 0 : 5.5;
      const y = gy(S.center.x + Math.cos(a) * r, S.center.z + Math.sin(a) * r);
      if (!Number.isFinite(y)) { ok = false; break; } hs.push(y);
    }
    const water = (() => { try { return !!ctx.world?.collision?.waterAt?.(S.center, 0.3); } catch (e) { return false; } })();
    if (ok && hs.length && Math.max(...hs) - Math.min(...hs) < 0.9 && !water) { hs.sort((a, b) => a - b); S.groundY = hs[4]; S.floating = false; }
    else { S.groundY = S.center.y + (water ? 1.2 : 0.6); S.floating = true; }
    stageFloor(o.arena);
    S.center.y = S.groundY;
    buildPad(o.surface || 'grass', o.arena);
    // Pose the visible performers only. The player's physical position may
    // belong to a moving support, a wall or a distant level checkpoint.
    // No entry or exit teleport can safely reconstruct that contact.
    ctx.firstPerson?.leave?.();
    const p=ctx.player;
    S.foeActor=o.foeActor || null;
    function pose(actor,along,side,yaw) {
      const obj=actor?.object3D || actor?.model?.root;
      if (!obj?.position || !obj.quaternion || obj.position===actor.pos) return;
      const root=obj.position.clone(), quat=obj.quaternion.clone();
      const shadow=actor.model?.shadow;
      const shown=shadow?.visible;
      const at=S.center.clone().addScaledVector(S.dir,along).addScaledVector(S.right,side);
      at.y=S.groundY+.05;
      S.poses.push({obj,at,root,quat,shadow,shown});
      if (shadow) shadow.visible=false;
      obj.position.copy(at);
      obj.rotation.set(0,yaw,0);
    }
    pose(p,-SLOT_DIST-1.9,0,Math.atan2(S.dir.x,S.dir.z));
    pose(S.foeActor,SLOT_DIST+2.3,-1.3,Math.atan2(-S.dir.x,-S.dir.z));
    S.cutsceneBase=ctx.cutscene;
    const camera=threeCam();
    if (camera?.position && camera.quaternion) {
      S.cameraBase={camera,pos:camera.position.clone(),q:camera.quaternion.clone(),up:camera.up.clone(),
        fov:camera.fov,view:camera.view ? {...camera.view} : null};
      camera.up.copy(UP);
    }
    // freeze + hide nearby actors (enemies / roamers / NPCs that would stand in the shot)
    // Roamers, displays and starter previews are scene drawings. They
    // don't have their own actor record, but would look like extra foes.
    for (const m of scene()?.children || []) {
      if((m.visible||m.userData?.ownerHidden) && (m.userData?.pet||m.userData?.battleRustle) &&
          m.position.distanceToSquared(S.center)<196){
        S.previews.push(m);m.visible=false;
      }
    }
    for (const e of ctx.entities || ctx.world?.entities || []) {
      if (!e || e === p || e === S.foeActor || e.alive === false || !e.object3D) continue;
      if (!performer(e)) continue;
      if (e.isPal || (e.pos && e.pos.distanceToSquared(S.center) < 11 * 11)) { if (e.object3D.visible) { S.hidden.push(e); e.object3D.visible = false; } }
      if (!ctx.worldRef?._battleFrame && e.timeScale !== 0) { S.frozen.push([e, e.timeScale]); e.timeScale = 0; }
    }
    ctx.cutscene = true; S.camT = 0;
    const cam = threeCam(); if (cam) { S.cam.pos.copy(cam.position); cam.getWorldDirection(_v); S.cam.look.copy(cam.position).addScaledVector(_v, 8); S.cam.fov = cam.fov || 50; }
    S.cam.cut = false;
    S.shot('intro');
    return S;
  };
  function buildPad(surface, arenaPart) {
    const L = SURFACE_LOOK[surface] || SURFACE_LOOK.grass;
    const g = new THREE.Group(); g.position.copy(S.center); g.rotation.y = Math.atan2(S.dir.x, S.dir.z);
    const R = 6.4;
    if (S.floating) {
      const base = kit.cyl(R, R * 0.82, 0.7, L.rim, 40); base.position.y = -0.7; g.add(base);
      const under = kit.cone(R * 0.8, 2.2, mix(L.rim, 0x000000, 0.25), 24); under.rotation.x = Math.PI; under.position.y = -0.7; g.add(under);
    }
    const padM = kit.mat(L.pad).clone(); padM.polygonOffset = true; padM.polygonOffsetFactor = -2; padM.polygonOffsetUnits = -2; S.padMat = padM; S.padBase = L.pad;
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(R, R, 0.06, 48), padM); pad.position.y = 0.03; pad.receiveShadow = true; g.add(pad);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(R - 0.15, 0.12, 8, 64), kit.mat(L.rim)); ring.rotation.x = Math.PI / 2; ring.position.y = 0.07; g.add(ring);
    // centre line and two trainer circles
    const line = new THREE.Mesh(new THREE.BoxGeometry(R * 1.7, 0.02, 0.12), kit.glow(0xffffff, { opacity: 0.55 })); line.position.y = 0.075; g.add(line);
    for (const s of [-1, 1]) {
      const c = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.06, 6, 40), kit.glow(s < 0 ? 0x4d8dff : 0xff5a5a, { opacity: 0.7 })); c.rotation.x = Math.PI / 2; c.position.set(0, 0.08, s * SLOT_DIST); g.add(c);
    }
    // dressing around the rim (cheap, a few per surface)
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + 0.3, x = Math.sin(a) * (R + 0.6), z = Math.cos(a) * (R + 0.6);
      if (Math.abs(x) < 2.6 && Math.abs(z) > R - 1) continue; // keep the camera lanes clear
      let d = null;
      if (L.deco === 'flowers') { d = kit.group(kit.cyl(0.03, 0.03, 0.35, 0x3f9a3a, 6)); const f = kit.sphere(0.12, i % 2 ? 0xff9ad0 : 0xffd23f); f.position.y = 0.32; d.add(f); }
      else if (L.deco === 'rocks') { d = kit.blob(0.35 + (i % 3) * 0.1, 0xc8a060, undefined, 1.2, 0.7, 1); }
      else if (L.deco === 'reeds') { d = kit.group(); for (let j = 0; j < 3; j++) { const r = kit.cyl(0.03, 0.04, 0.9 + j * 0.2, 0x5a9a4a, 5); r.position.x = j * 0.1; r.rotation.z = (j - 1) * 0.2; d.add(r); } }
      else if (L.deco === 'crystals') { d = kit.cone(0.18, 0.8, kit.glow(i % 2 ? 0x9ad8ff : 0xd0a8ff, { opacity: 0.85 }), 5); }
      else if (L.deco === 'ice') { d = kit.cone(0.2, 0.7, 0xe8faff, 5); }
      else d = kit.blob(0.5, 0xffffff, undefined, 1.4, 0.6, 1);
      if (d) { d.position.set(x, 0, z); g.add(d); }
    }
    void arenaPart;
    scene()?.add(g); S.root = g;
  }
  S.close = (silent = false) => {
    if (!S.open && !S.root) return;
    for (const t of S.tweens) { try { t.fn(1); } catch (e) {} t.res(); } S.tweens.length = 0;
    for (const w of S.waits) w.res(); S.waits.length = 0;
    for (let i = 0; i < 2; i++) S.removePet(i, 'gone');
    if (S.root) { S.root.parent?.remove(S.root); S.root.traverse((o) => { if (o.isMesh) { o.geometry?.dispose?.(); } }); S.root = null; }
    try { S.padMat?.dispose?.(); } catch (e) {} S.padMat = null;
    for (const m of S.previews) if(m.parent)m.visible=!m.userData.ownerHidden;
    S.previews.length=0;
    for (const e of S.hidden) { try { if (e.object3D && e.alive !== false && !e.inactive) e.object3D.visible = true; } catch (er) {} } S.hidden.length = 0;
    for (const [e, ts] of S.frozen) { if (ts === undefined) delete e.timeScale; else e.timeScale = ts; } S.frozen.length = 0;
    for(const {obj,root,quat,shadow,shown} of S.poses){
      obj.position.copy(root); obj.quaternion.copy(quat);
      if(shadow)shadow.visible=shown;
    }
    S.poses.length=0; S.foeActor=null;
    if(S.cameraBase){
      const {camera,pos,q,up,fov,view}=S.cameraBase;
      if (S.cameraBase.shift != null) camera.view=view;
      camera.position.copy(pos);camera.quaternion.copy(q);camera.up.copy(up);
      camera.fov=fov;camera.updateProjectionMatrix?.();camera.updateMatrixWorld?.();
      S.cameraBase=null;
    }
    if (S.open && !ctx.director?.active) ctx.cutscene=S.cutsceneBase;
    S.open = false; void silent;
  };

  // ------------------------------------------------------------------ pets
  S.setPet = (side, species, rec, o = {}) => {
    if (!S.open) return Promise.resolve();
    S.removePet(side, 'gone');
    let m = null; try { m = buildPet(kit, species, { shimmer: !!rec?.shimmer }); } catch (e) { console.error('[battle] pet model', e); }
    if (!m) { m = new THREE.Group(); m.userData.pet = { height: 1, radius: 0.5, rig: { bob: m, legs: [], arms: [], wings: [], flick: [], spin: [] } }; }
    const P = m.userData.pet;
    S.slot(side, _v); m.position.copy(_v); m.rotation.y = Math.atan2(side === 0 ? S.dir.x : -S.dir.x, side === 0 ? S.dir.z : -S.dir.z);
    scene()?.add(m);
    const pet = { m, h: P.height, r: P.radius, side, mood: 'idle', species, rec, off: new THREE.Vector3(), sc: 1, vis: 1, spin: 0, tilt: 0 };
    S.pets[side] = pet;
    if (o.entry !== false) {
      pet.sc = 0.01; burst('poof', _v.clone().setY(_v.y + 0.5), { count: 12, size: 1.2 }); burst('sparkle', _v.clone().setY(_v.y + 0.8), { count: 14, color: typeLook(P.types?.[0]).c });
      sfx('pop', { pitch: 1.2 });
      return S.tween(0.45, (k) => { pet.sc = 0.01 + 0.99 * (1 + Math.sin(k * Math.PI) * 0.25 * (1 - k)) * ease(k); pet.off.y = Math.sin(k * Math.PI) * 0.9; });
    }
    return Promise.resolve();
  };
  S.removePet = (side, how = 'recall') => {
    const pet = S.pets[side]; if (!pet) return Promise.resolve();
    const done = () => { if (S.pets[side] === pet) S.pets[side] = null; disposePet(pet.m); };
    if (how === 'gone' || !S.open) { done(); return Promise.resolve(); }
    if (how === 'faint') {
      pet.mood = 'faint'; sfx('die', { pitch: 1.4, volume: 0.6 });
      return S.tween(0.7, (k) => { pet.tilt = ease(k) * 1.4; pet.off.y = -ease(k) * 0.3; pet.vis = 1 - k * 0.2; }).then(() => S.tween(0.35, (k) => { pet.sc = 1 - k; })).then(done);
    }
    if (how === 'befriend') return S.tween(0.6, (k) => { pet.sc = 1 - ease(k) * 0.6; pet.off.y = Math.sin(k * Math.PI) * 1.2; }).then(done);
    burst('sparkle', S.petTop(side, _w).clone(), { count: 10, color: 0xffffff }); sfx('whoosh', { pitch: 1.3 });
    return S.tween(0.3, (k) => { pet.sc = 1 - ease(k); pet.off.y = k * 0.4; }).then(done);
  };

  // ------------------------------------------------------------------ move animation verbs
  const towards = (side) => (side === 0 ? 1 : -1);
  function projectile(from, to, color, dur, size = 0.22, arc = 0) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(size, 12, 8), kit.glow(color)); m.castShadow = false; scene()?.add(m);
    const halo = new THREE.Mesh(new THREE.SphereGeometry(size * 1.8, 10, 8), kit.glow(color, { opacity: 0.35 })); m.add(halo);
    return S.tween(dur, (k) => { m.position.lerpVectors(from, to, k); m.position.y += Math.sin(k * Math.PI) * arc; if (Math.random() < 0.5) burst('glow', m.position.clone(), { count: 1, color, size: 0.6 }); })
      .then(() => { m.parent?.remove(m); m.geometry.dispose(); halo.geometry.dispose(); });
  }
  S.act = async (verb, side, o = {}) => {
    const me = S.pets[side], foe = S.pets[1 - side]; if (!me) return;
    const look = typeLook(o.type), color = o.color ?? look.c, d = towards(side);
    const from = S.petTop(side, new THREE.Vector3()), to = S.petTop(1 - side, new THREE.Vector3());
    const reach = SLOT_DIST * 2 - (me.r + (foe?.r || 0.5)) - 0.2;
    switch (verb) {
      case 'lunge': {
        sfx('whoosh', { pitch: 1.2 });
        await S.tween(0.12, (k) => { me.off.copy(S.dir).multiplyScalar(-0.35 * d * k); me.squash = 1 - 0.15 * k; });
        for (let h = 0; h < (o.hits || 1); h++) {
          await S.tween(0.14, (k) => { me.off.copy(S.dir).multiplyScalar(d * (-0.35 + (reach + 0.35) * ease(k))); me.off.y = Math.sin(k * Math.PI) * 0.25; me.squash = 1; });
          if (foe) burst(look.fx, to, { count: 10, color }); burst('star', to, { count: 4 });
          await S.tween(0.12, (k) => { me.off.copy(S.dir).multiplyScalar(d * reach * (1 - ease(k) * 0.5)); });
        }
        await S.tween(0.18, (k) => { me.off.copy(S.dir).multiplyScalar(d * reach * 0.5 * (1 - ease(k))); });
        me.off.set(0, 0, 0); break;
      }
      case 'pounce': {
        sfx('jump', { pitch: 0.9 });
        await S.tween(0.45, (k) => { me.off.copy(S.dir).multiplyScalar(d * reach * ease(k)); me.off.y = Math.sin(k * Math.PI) * 2.4; me.spin = k * Math.PI * 2 * (o.flip ? 1 : 0); });
        burst(look.fx, to, { count: 18, color }); burst('ring', to.clone().setY(S.groundY + 0.1), { size: 2, color }); sfx('pound', { pitch: 1.1 }); S.shake = 0.25;
        await S.tween(0.3, (k) => { me.off.copy(S.dir).multiplyScalar(d * reach * (1 - ease(k))); me.off.y = Math.sin(k * Math.PI) * 0.6; me.spin = 0; });
        me.off.set(0, 0, 0); break;
      }
      case 'spin': {
        sfx('whoosh', { pitch: 0.8 });
        await S.tween(0.55, (k) => { me.spin = k * Math.PI * 6; me.off.copy(S.dir).multiplyScalar(d * reach * Math.sin(k * Math.PI)); if (Math.random() < 0.4) burst(look.fx, S.petTop(side, _w).clone(), { count: 2, color }); });
        burst(look.fx, to, { count: 14, color }); me.spin = 0; me.off.set(0, 0, 0); break;
      }
      case 'toss': {
        sfx('whoosh', { pitch: 1.4 });
        await S.tween(0.15, (k) => { me.squash = 1 - 0.2 * k; });
        me.squash = 1; await projectile(from, to, color, 0.5, 0.28, 1.8);
        burst(look.fx, to, { count: 14, color }); burst('debris', to, { count: 6, color }); break;
      }
      case 'beam': {
        sfx('cast', { pitch: 0.7 });
        const glow = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 8), kit.glow(color, { opacity: 0.8 })); glow.position.copy(from); glow.castShadow = false; scene()?.add(glow);
        await S.tween(0.4, (k) => { glow.scale.setScalar(0.4 + k * 1.4); });
        const len = from.distanceTo(to);
        const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 1, 12, 1, true), kit.glow(color, { opacity: 0.85 })); beam.castShadow = false; scene()?.add(beam);
        const core = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 1, 8), kit.glow(0xffffff)); beam.add(core);
        _u.subVectors(to, from).normalize(); beam.quaternion.setFromUnitVectors(UP, _u);
        sfx('shoot', { pitch: 0.6 }); S.shake = 0.2;
        await S.tween(0.5, (k) => { const L = len * Math.min(1, k * 3); beam.scale.set(1 + Math.sin(k * 40) * 0.15, L, 1 + Math.sin(k * 40) * 0.15); beam.position.copy(from).addScaledVector(_u, L / 2); if (k > 0.3) burst(look.fx, to, { count: 2, color }); });
        for (const m of [glow, beam]) { m.parent?.remove(m); m.geometry.dispose(); } core.geometry.dispose();
        burst(look.fx, to, { count: 20, color }); break;
      }
      case 'rain': {
        sfx('cast', { pitch: 1.1 });
        await S.tween(0.25, (k) => { me.off.y = Math.sin(k * Math.PI) * 0.4; });
        const n = 6;
        for (let i = 0; i < n; i++) {
          const p0 = to.clone().add(_w.set((Math.random() - 0.5) * 1.6, 5 + Math.random(), (Math.random() - 0.5) * 1.6)), p1 = to.clone().add(_w.set((Math.random() - 0.5) * 0.8, -0.4, (Math.random() - 0.5) * 0.8));
          projectile(p0, p1, color, 0.35, 0.16).then(() => burst(look.fx, p1, { count: 6, color }));
          await S.wait(0.07);
        }
        await S.wait(0.3); S.shake = 0.15; break;
      }
      case 'vanish': {
        sfx('whoosh', { pitch: 0.7 });
        await S.tween(0.25, (k) => { me.vis = 1 - k; me.off.y = -k * 0.6; });
        await S.wait(0.15);
        me.off.copy(S.dir).multiplyScalar(d * reach); me.off.y = 2;
        await S.tween(0.2, (k) => { me.vis = k; me.off.y = 2 - ease(k) * 2; });
        burst(look.fx, to, { count: 16, color }); burst('star', to, { count: 5 }); S.shake = 0.2;
        await S.tween(0.25, (k) => { me.off.copy(S.dir).multiplyScalar(d * reach * (1 - ease(k))); });
        me.off.set(0, 0, 0); me.vis = 1; break;
      }
      case 'charge': { // first turn of a two-turn move (vanish: it leaves the field)
        sfx('cast', { pitch: 0.8 }); burst('sparkle', from, { count: 14, color });
        if (o.vanish) await S.tween(0.35, (k) => { me.vis = 1 - k; me.off.y = k * (o.vanish === 'sky' ? 3 : -0.8); });
        else await S.tween(0.5, (k) => { me.glow = Math.sin(k * Math.PI); me.squash = 1 - Math.sin(k * Math.PI) * 0.12; });
        break;
      }
      case 'aura': {
        sfx('powerup', { pitch: 1.2, volume: 0.6 });
        burst('ring', S.slot(side, _w).clone().setY(S.groundY + 0.12), { size: 1.6, color }); burst('sparkle', from, { count: 14, color });
        await S.tween(0.5, (k) => { me.off.y = Math.sin(k * Math.PI) * 0.35; me.squash = 1 + Math.sin(k * Math.PI) * 0.1; });
        break;
      }
      case 'guard': {
        sfx('switch', { pitch: 0.7 });
        const sh = new THREE.Mesh(new THREE.SphereGeometry(me.r * 1.9 + 0.3, 20, 14), kit.glow(color, { opacity: 0.3 })); sh.position.copy(S.slot(side, _w)); sh.position.y += me.h * 0.5; sh.castShadow = false; scene()?.add(sh);
        await S.tween(0.55, (k) => { sh.scale.setScalar(0.6 + Math.sin(Math.min(1, k * 2) * Math.PI / 2) * 0.4); });
        sh.parent?.remove(sh); sh.geometry.dispose(); break;
      }
      case 'field': {
        sfx('cast', { pitch: 0.9 }); S.tint(o.color ?? color, 0.55);
        burst('ring', S.center.clone().setY(S.groundY + 0.15), { size: 7, color, life: 0.8 });
        for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; burst(look.fx, S.center.clone().add(_w.set(Math.cos(a) * 4, 0.5, Math.sin(a) * 4)), { count: 4, color }); }
        await S.wait(0.6); break;
      }
      case 'shoot': default: {
        sfx(look.sfx || 'shoot', { pitch: 1.1 });
        await S.tween(0.12, (k) => { me.off.copy(S.dir).multiplyScalar(-0.2 * d * k); });
        const n = Math.max(1, Math.min(5, o.hits || 1));
        for (let i = 0; i < n; i++) { const pr = projectile(from, to, color, 0.32, 0.2 + (o.power || 60) / 600, 0.3); if (i === n - 1) await pr; else await S.wait(0.1); burst(look.fx, to, { count: 10, color }); }
        await S.tween(0.12, (k) => { me.off.copy(S.dir).multiplyScalar(-0.2 * d * (1 - k)); });
        me.off.set(0, 0, 0); break;
      }
    }
  };
  // reactions
  S.react = async (kind, side, o = {}) => {
    const pet = S.pets[side]; if (!pet) return;
    const top = S.petTop(side, new THREE.Vector3());
    switch (kind) {
      case 'hurt': {
        const eff = o.eff ?? 1;
        if (o.crit) { burst('star', top, { count: 10, color: 0xffffff }); sfx('crack', { pitch: 1.4 }); }
        if (eff >= 2) { burst('sparkle', top, { count: 18, color: 0xffd23f }); sfx('break', { pitch: 1.3, volume: 0.6 }); }
        else if (eff > 0 && eff < 1) sfx('land', { pitch: 0.6 });
        else sfx('hurt', { pitch: 1.6, volume: 0.6 });
        S.shake = Math.max(S.shake, Math.min(0.35, 0.08 + (o.frac || 0) * 0.6) * (eff >= 2 ? 1.3 : 1));
        try { ctx.hitstop?.(eff >= 2 ? 0.1 : 0.06); } catch (e) {}
        pet.mood = 'hurt';
        await S.tween(0.35, (k) => { pet.flash = 1 - k; pet.off.copy(S.dir).multiplyScalar((side === 0 ? -1 : 1) * Math.sin(k * Math.PI) * 0.35); });
        pet.off.set(0, 0, 0); pet.mood = 'idle'; break;
      }
      case 'heal': burst('sparkle', top, { count: 16, color: 0x9ff2a0 }); burst('ring', S.slot(side, _w).clone().setY(S.groundY + 0.1), { size: 1.4, color: 0x9ff2a0 }); sfx('heal', { pitch: 1.3 }); await S.wait(0.35); break;
      case 'status': burst(o.fx || 'smoke', top, { count: 12, color: o.color }); sfx('squeak', { pitch: 0.8, volume: 0.5 }); await S.tween(0.3, (k) => { pet.squash = 1 - Math.sin(k * Math.PI * 3) * 0.08; }); pet.squash = 1; break;
      case 'stat': { const up = (o.by || 0) > 0; burst(up ? 'sparkle' : 'smoke', top, { count: 10, color: up ? 0x7fd0ff : 0x8a8fa8 }); sfx(up ? 'powerup' : 'land', { pitch: up ? 1.5 : 0.6, volume: 0.5 }); await S.wait(0.25); break; }
      case 'happy': pet.mood = 'happy'; burst('confetti', top, { count: 20 }); await S.wait(0.8); pet.mood = 'idle'; break;
      case 'flinch': await S.tween(0.25, (k) => { pet.tilt = -Math.sin(k * Math.PI) * 0.3; }); pet.tilt = 0; break;
      case 'sleep': pet.mood = 'sleep'; break;
      case 'wake': pet.mood = 'idle'; break;
      case 'unvanish': await S.tween(0.25, (k) => { pet.vis = Math.max(pet.vis, k); pet.off.multiplyScalar(1 - k); }); pet.vis = 1; pet.off.set(0, 0, 0); break;
      default: break;
    }
  };
  // a treat / net thrown from the hero at the wild pet; hearts burst on it
  S.throwAt = async (color = 0xff7ab8, hearts = 0, done = false) => {
    if(!S.open)return;
    const p = ctx.player; const from = p?.pos ? p.pos.clone().setY(p.pos.y + 1.3) : S.slot(0, new THREE.Vector3());
    const to = S.petTop(1, new THREE.Vector3());
    sfx('whoosh', { pitch: 1.5 }); await projectile(from, to, color, 0.55, 0.16, 1.6);
    if(!S.open)return;
    burst('sparkle', to, { count: 8 + Math.round(hearts * 6), color: 0xff7ab8 }); sfx('heal', { pitch: 1 + hearts * 0.2, volume: 0.6 });
    const pet = S.pets[1];
    if (pet && !done) await S.tween(0.5, (k) => { pet.squash = 1 + Math.sin(k * Math.PI * 4) * 0.1 * (1 - k); });
    if (pet) pet.squash = 1;
  };
  S.evolveFx = async (side, species, rec) => {
    const pet = S.pets[side]; if (!pet) return;
    sfx('cast', { pitch: 0.8 });
    await S.tween(1.6, (k) => { pet.spin = k * k * Math.PI * 10; pet.glow = k; pet.sc = 1 + Math.sin(k * Math.PI * 8) * 0.12 * k; if (Math.random() < 0.5) burst('sparkle', S.petTop(side, _w).clone(), { count: 3, color: 0xffffff }); });
    await S.setPet(side, species, rec, { entry: false });
    const np = S.pets[side]; if (np) { np.glow = 1; np.sc = 1.3; }
    burst('confetti', S.petTop(side, _w).clone(), { count: 40 }); burst('ring', S.slot(side, _w).clone().setY(S.groundY + 0.1), { size: 3, color: 0xffd23f }); sfx('powerup'); sfx('win', { volume: 0.5 });
    if (np) await S.tween(0.6, (k) => { np.sc = 1.3 - 0.3 * ease(k); np.glow = 1 - k; });
  };
  S.tint = (color, k) => { S.padTint = color; S.padTintK = k; };

  // ------------------------------------------------------------------ camera shots
  S.shot = (name, side = 0) => { S.camMode = name; S.camSide = side; S.camT = 0; if (name === 'impact' || name === 'faint') S.cam.cut = true; };
  function shotPose(dt) {
    const c = S.center, D = S.dir, Rt = S.right, t = S.tgt; const s = S.camSide;
    const drift = Math.sin(S.time * 0.25) * 0.6;
    switch (S.camMode) {
      case 'intro': { const k = Math.min(1, S.camT / 1.2); t.pos.copy(c).addScaledVector(Rt, 8 - k * 2).addScaledVector(D, -2 + k * -1).setY(S.groundY + 5 - k * 1.8); t.look.copy(c).setY(S.groundY + 0.8); t.fov = 50; if (S.camT > 1.4) S.camMode = 'wide'; break; }
      case 'attacker': { S.slot(s, _v); const sd = s === 0 ? -1 : 1; t.pos.copy(_v).addScaledVector(D, -sd * 2.6).addScaledVector(Rt, 2.4 * (s === 0 ? 1 : -1)).setY(S.groundY + 1.7); t.look.copy(_v).setY(S.groundY + (S.pets[s]?.h || 1) * 0.55).addScaledVector(D, sd * 0.8); t.fov = 42; break; }
      case 'impact': { S.slot(s, _v); const sd = s === 0 ? -1 : 1; t.pos.copy(_v).addScaledVector(D, -sd * 3.6).addScaledVector(Rt, (s === 0 ? -2.6 : 2.6)).setY(S.groundY + 1.5); t.look.copy(_v).setY(S.groundY + (S.pets[s]?.h || 1) * 0.5); t.fov = 40; break; }
      case 'faint': { S.slot(s, _v); const sd = s === 0 ? -1 : 1; t.pos.copy(_v).addScaledVector(D, -sd * 3.2).addScaledVector(Rt, 1.2).setY(S.groundY + 0.5); t.look.copy(_v).setY(S.groundY + 0.4); t.fov = 44; break; }
      case 'entry': { S.slot(s, _v); const sd = s === 0 ? -1 : 1; t.pos.copy(_v).addScaledVector(D, -sd * 3.4).addScaledVector(Rt, (s === 0 ? 2 : -2)).setY(S.groundY + 0.9); t.look.copy(_v).setY(S.groundY + 0.7); t.fov = 46; break; }
      case 'field': { t.pos.copy(c).addScaledVector(D, -7).addScaledVector(Rt, 5).setY(S.groundY + 8.5); t.look.copy(c).setY(S.groundY); t.fov = 52; break; }
      case 'outro': { t.pos.copy(c).addScaledVector(D, -9).addScaledVector(Rt, 2).setY(S.groundY + 3.2); t.look.copy(c).setY(S.groundY + 1); t.fov = 50; break; }
      case 'wide': default: {
        // The near pet sits beneath the foe's card, the far pet above
        // ours. Leave a clear lane for a tackle to travel between them.
        const narrow=Math.max(0,Math.min(1,((S.cameraBase?.shift||0)*2-.42)/.14));
        // Measure the crown, crest or wings as well as the body. Pull
        // back for large forms only, so a tiny starter still fills the shot.
        const height=Math.max(S.pets[0]?.h||0,S.pets[1]?.h||0);
        const tall=Math.min(1.35,Math.max(0,(height-1.75)/1.82));
        t.pos.copy(c).addScaledVector(D,-6.6-3.9*narrow-4.8*tall).addScaledVector(Rt,-6.4+drift).setY(S.groundY+3.5+1.2*narrow+1.7*tall);
        t.look.copy(c).setY(S.groundY+.72+.05*narrow+.61*tall); t.fov=46;break;
      }
    }
    void dt;
  }
  // keep the lens out of solids: pull it in toward the look point when a wall stands between
  function unblock(pos, look) {
    try {
      _u.subVectors(pos, look); const L = _u.length(); if (L < 0.5) return; _u.divideScalar(L);
      const hit = ctx.world?.raycast?.(look, _u, L, undefined, { camera: true });
      if (hit && Number.isFinite(hit.dist ?? hit.distance)) { const d = Math.max(1.2, (hit.dist ?? hit.distance) - 0.4); pos.copy(look).addScaledVector(_u, d); }
    } catch (e) {}
  }

  // ------------------------------------------------------------------ per frame
  function frameAboveDecisions(cam,panelFraction) {
    const b=S.cameraBase;
    if (!b || !cam.setViewOffset || !(panelFraction>0)) return;
    const shift=panelFraction/2;
    if (b.shift===shift && b.aspect===cam.aspect)return;
    // Shift the projection centre, preserving lens angle and the player's
    // existing subview. Resizing keeps the new aspect when we leave.
    const v=b.view;
    if(v?.enabled){
      cam.setViewOffset(v.fullWidth,v.fullHeight,v.offsetX,v.offsetY+v.height*shift,v.width,v.height);
    }else cam.setViewOffset(cam.aspect,1,0,shift,cam.aspect,1);
    b.shift=shift;b.aspect=cam.aspect;
  }
  S.frame = (dt,panelFraction=0) => {
    if (!S.open) return;
    const sdt = Math.min(0.2, dt) * S.speed; S.time += sdt; S.camT += sdt; S.petT += sdt;
    for (let i = S.tweens.length - 1; i >= 0; i--) { const t = S.tweens[i]; t.t += sdt; const k = Math.min(1, t.t / t.d); try { t.fn(k); } catch (e) { console.error('[battle tween]', e); } if (k >= 1) { S.tweens.splice(i, 1); t.res(); } }
    for (let i = S.waits.length - 1; i >= 0; i--) { const w = S.waits[i]; w.left -= sdt; if (w.left <= 0) { S.waits.splice(i, 1); w.res(); } }
    for(const {obj,at} of S.poses) {
      const phase=S.time*2.5+at.x;
      obj.position.y=at.y+.016*Math.sin(phase);
      obj.rotation.z=.012*Math.sin(phase*.8);
    }
    for (const pet of S.pets) {
      if (!pet) continue;
      S.slot(pet.side, _v); pet.m.position.copy(_v).add(pet.off);
      const face = Math.atan2(pet.side === 0 ? S.dir.x : -S.dir.x, pet.side === 0 ? S.dir.z : -S.dir.z);
      pet.m.rotation.set(0, face + (pet.spin || 0), 0); pet.m.rotateZ(pet.tilt || 0);
      const sq = pet.squash ?? 1; pet.m.scale.set(pet.sc / Math.sqrt(sq), pet.sc * sq, pet.sc / Math.sqrt(sq));
      pet.m.visible = pet.vis > 0.05;
      animatePet(pet.m, S.petT + pet.side * 1.3, sdt, pet.mood);
      const fl = Math.max(pet.flash || 0, pet.glow || 0);
      if (fl > 0.01 || pet._fl) { pet._fl = fl > 0.01; pet.m.traverse((o) => { if (o.isMesh && o.material?.emissive) { if (!o.userData._em) o.userData._em = o.material; if (fl > 0.01) { if (!o.userData._emc) { o.userData._emc = o.material.clone(); } o.material = o.userData._emc; o.material.emissive.setRGB(fl, fl, fl); } else o.material = o.userData._em; } }); }
    }
    if (S.padMat) { const target = S.padTint != null ? mix(S.padBase, S.padTint, S.padTintK) : S.padBase; S.padMat.color.lerp(_cTmp.setHex(target), 1 - Math.exp(-3 * sdt)); }
    // camera
    const cam = threeCam(); if (!cam) return;
    frameAboveDecisions(cam,panelFraction);
    shotPose(sdt); unblock(S.tgt.pos, S.tgt.look);
    if (S.cam.cut) { S.cam.pos.copy(S.tgt.pos); S.cam.look.copy(S.tgt.look); S.cam.fov = S.tgt.fov; S.cam.cut = false; }
    else { const r = S.camMode === 'attacker' ? 7 : S.camMode === 'intro' ? 3 : 4.5; S.cam.pos.x = smooth(S.cam.pos.x, S.tgt.pos.x, r, sdt); S.cam.pos.y = smooth(S.cam.pos.y, S.tgt.pos.y, r, sdt); S.cam.pos.z = smooth(S.cam.pos.z, S.tgt.pos.z, r, sdt); S.cam.look.lerp(S.tgt.look, 1 - Math.exp(-r * 1.3 * sdt)); S.cam.fov = smooth(S.cam.fov, S.tgt.fov, r, sdt); }
    cam.position.copy(S.cam.pos);
    if (S.shake > 0.001) { const a = S.shake; cam.position.x += (Math.random() - 0.5) * a; cam.position.y += (Math.random() - 0.5) * a; S.shake *= Math.exp(-9 * dt); }
    cam.lookAt(S.cam.look);
    if (Math.abs((cam.fov || 0) - S.cam.fov) > 0.01) { cam.fov = S.cam.fov; cam.updateProjectionMatrix?.(); }
  };
  const _cTmp = new THREE.Color();
  S.screenPos = (side, dy = 0.25) => {
    const cam = threeCam(); const pet = S.pets[side]; if (!cam || !pet) return null;
    S.slot(side, _v); _v.add(pet.off); _v.y += pet.h * pet.sc + dy;
    _v.project(cam); if (_v.z > 1) return null;
    const W = (typeof innerWidth !== 'undefined' ? innerWidth : 1280), Hh = (typeof innerHeight !== 'undefined' ? innerHeight : 720);
    return { x: (_v.x * 0.5 + 0.5) * W, y: (-_v.y * 0.5 + 0.5) * Hh };
  };
  return S;
}

// move -> animation verb (16.4): data-driven from the move row; names only break ties
export function verbOf(mv) {
  if (!mv) return 'shoot';
  const fx = Array.isArray(mv.fx) ? mv.fx : []; const has = (p) => fx.some((f) => f && f.p === p);
  const n = String(mv.name || '').toLowerCase();
  if (mv.anim?.verb) return mv.anim.verb;
  if (has('charge') && fx.find((f) => f.p === 'charge')?.vanish) return 'vanish';
  if (mv.cat === 'U') {
    if (has('guard') || has('decoy')) return 'guard';
    if (has('weather') || has('ground') || has('hazard') || has('screen') || has('sweep') || mv.target === 'field') return 'field';
    if (mv.target === 'self' || has('statSelf') || has('heal') || has('cure') || has('critUp')) return 'aura';
    return 'shoot';
  }
  if (/meteor|hail|rain|shower|downpour|avalanche|rockfall|starfall/.test(n)) return 'rain';
  if (/spin|whirl|roll|twirl|cyclone|spiral|tornado/.test(n)) return 'spin';
  if (/dive|pounce|slam|bomb|dunk|stomp|drop|leap|crash|foot fall|body check/.test(n)) return 'pounce';
  if (mv.cat === 'S') return mv.contact === false ? 'toss' : 'lunge';
  if ((mv.power || 0) >= 100 || /beam|lance|ray|blast/.test(n)) return 'beam';
  return 'shoot';
}
