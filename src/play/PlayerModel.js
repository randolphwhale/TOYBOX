// Stream B owns. Original procedural hero "Lad": round kid in a teal pom-pom beanie, red scarf, orange top,
// navy shorts, yellow mittens and round brown boots. Fully procedural animation driven by PlayerController state.
// API: new PlayerModel(kit, ctx); root (Object3D, placed at player feet); shadow (blob disc, added to the same parent);
//      update(dt, player); squash(sy); setPowerups(ids, worn); setOpacity(a); stroke(); throwAnim(); snap(player); dispose()
// PLAN2 (S1): sockets {handR, handL, overhead, back, head} (Groups; this.sockets), setHeld(obj, rec, info) (item in handR,
//   grip conventions in systems/weapons.js), setBackItem(obj, rec) (back items: origin on the hero's back, item extends to -Z),
//   swingAnim({anim:'slashR'|'slashL'|'chop'|'thrust'|'spin'|'bash', dur, active, color, heavy}) (+ swing trail ribbon),
//   aimPose(on), drawPose(on), blockPose(on), recoilAnim(kind), reloadAnim(s), castAnim(), kickAnim(), setCarry(null|'front'|'hand', item), drawCarried(item),
//   setRiderPose('ride'|'sit'|'stand'|'hang'|'pilot'|'prone'|null), setCostume({colors:{body,accent,skin}, hat(kit), back(kit)}|null),
//   heldTipWorld(out) -> bool (muzzle / blade tip in world space).
// W7-09: look layers merged hero < level costume < workshop outfit: setHeroLook(layer), setCostume(c) (defineCostume record),
//   setOutfit(layer) with layer = {colors:{shirt,shorts,hat,hatDark,pom,scarf,mitten,boot,skin,hair,badge,hatStripe | body,accent,trim},
//   hat: HAT_STYLES id | fn(kit) | 'none', back: BACK_STYLES id | fn(kit), face: FACE_STYLES id, scarf: bool}. With no layers the
//   model is exactly the classic Lad. MODEL_HOOKS (Set of {live(model, ctx), dispose(model, ctx)}): live runs on the first frame
//   of each play run for the player's own model (systems/heroes.js uses it to apply the hero without needing a level part).
// W4: setFormMesh(obj|null) swaps the hero for a transformation mesh (shape-shift): obj (origin at the feet, facing +Z) is
//   parented to root and the hero body (squashG) is hidden; null removes the form (not disposed: the caller owns it) and
//   shows the hero again. formMesh = the current form.
// V1-03 (Feel stream): poses for spin / air spin / twirl / roll / tiptoe, climbing (ladder, net, pole + perch, bars, rope,
//   climbUp pull-up and descent) driven by player.climbPhase (metres climbed: hand-over-hand at 2 steps per metre) and player.climb.rope,
//   swim sub-modes (player.swimSub 'surface'|'under'|'blob', swim dash torpedo, blob pitch from player.swimPitch), spinOnce();
//   always-on drop shadow (straight down up to 60 m, 0.55 opacity, shrinks to 70 % at 10 m, never fades out). Cosmetic
//   randomness uses a seeded PRNG (replay determinism).
// W3-10 power suits: setSuit(id|null) adds the top look layer (player/suitlook.js: colours, suit hat / back, extra pieces on
//   hands / boots, per-frame suit effects) and poses the suit states (player/states.js SUIT_STATES + hero 'wallrun');
//   lash(point, color, dur) draws a vine / tongue / tether from the right hand; flashSuit() blinks the suit pieces on a
//   counted hit; boots (array of the two boot groups) for attachments.
import * as THREE from 'three';
import { modePose } from './player/suitMotion.js';
import { suitLayer, poseSuit, suitFxStep, buildSharedFx, buildSuitFx } from './player/suitlook.js';
import { SUIT_STATES } from './player/states.js';
import { kit as defaultKit } from '../gfx/meshkit.js';
import { clamp, wrapAngle } from '../core/math.js';
import { createRng } from '../core/rng.js';
import { softShadowTexture } from '../gfx/particles.js';
import { attachSilhouette } from '../gfx/silhouette.js';
import { buildSuccessorLad, updateSuccessorFace, LAD_COLORS } from './player/ladkit.js';
import { dressLad, garmentOf, isOwn, ownColours } from './player/ladwear.js'; // clothes from the shared wardrobe
import { LadPowers } from './player/ladpowers.js'; // the remade Zoom Boots and Gilded Cape on him
import { featuresOf, tintFeatures } from '../core/features.js';
import { LadAnim, LAD_JOINTS } from './player/ladanim.js'; // the successor's poses, soft limbs and hand / foot contacts
// TOYBOX successor: the Wind Waker + 3DS Lad (player/ladkit.js). false rebuilds the classic Build 42 model.
export const SUCCESSOR_LAD = { on: true };

const TAU = Math.PI * 2;
const _rimInv=new THREE.Matrix4(),_rimAim=new THREE.Vector3(),_rimLocal=[0,0],_rimEdge=[0,0];
const C = {
  ...LAD_COLORS, hatStripe: LAD_COLORS.stripe, eyeWhite: 0xffffff, pupil: 0x15152a,
  wing: 0xffffff, wingTip: 0xbfe6ff, cape: 0x9b6bff, capeIn: 0xffd23f, bootsPU: 0xff3355, blaster: 0xff6a1a,
};
const ease = (x) => { x = clamp(x, 0, 1); return 1 - (1 - x) * (1 - x) * (1 - x); };
const easeIO = (x) => { x = clamp(x, 0, 1); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
const JOINTS = ['torsoY', 'torsoX', 'torsoZ', 'headX', 'headY', 'armLX', 'armLZ', 'armRX', 'armRZ', 'legLX', 'legRX', 'legLZ', 'legRZ', 'bodyY', 'flipX', 'flipZ', 'spinY', 'mouth', 'capeX', 'wingFlap', ...LAD_JOINTS];
const ANGLE_KEYS = new Set(['flipX', 'flipZ', 'spinY']);

const BACK_HEIGHT = 0.72; // of the back socket above the ground, standing
export class PlayerModel {
  constructor(kit, ctx, who = 'lad', features = null) { // who: 'lad' or 'lass' (player/lass.js)
    this.kit = kit || defaultKit; this.who = who; this.features = featuresOf(features); this.resident = ctx?.resident === true;
    this.ctx = ctx || {};
    this.mats = [];
    this.geos = [];
    this._rng = createRng('hero-model'); this._rollA = 0; this._spinOnceT = 0;
    this.root = new THREE.Group(); this.root.name = 'player';
    this.squashG = new THREE.Group(); this.root.add(this.squashG);
    this.leanG = new THREE.Group(); this.squashG.add(this.leanG);
    this.flipG = new THREE.Group(); this.flipG.position.y = 0.8; this.leanG.add(this.flipG);
    this.spinG = new THREE.Group(); this.flipG.add(this.spinG);
    this.bodyG = new THREE.Group(); this.bodyG.position.y = -0.8; this.spinG.add(this.bodyG);
    this._build();
    // blob shadow
    // V1-03: soft-edged disc, shared feathered texture (same look as the engine's blob shadows; HOOKS3 V1-11 request)
    const sg = new THREE.PlaneGeometry(1.3, 1.3); sg.rotateX(-Math.PI / 2); this.geos.push(sg);
    this.shadowMat = new THREE.MeshBasicMaterial({ color: 0x000000, map: softShadowTexture(), transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    this.shadow = new THREE.Mesh(sg, this.shadowMat); this.shadow.renderOrder = 2; this.shadow.name = 'playerShadow';
    this._buildTrail();
    // the trail's vertices are in world space: PlayerController adds it next to the shadow (same parent, identity transform)
    // anim state
    this.cur = {}; this.tgt = {};
    for (const k of JOINTS) { this.cur[k] = 0; this.tgt[k] = 0; }
    this.sq = 1; this.sqV = 0;
    this.leanX = 0; this.leanZ = 0;
    this.prevVel = new THREE.Vector3(); this.acc = new THREE.Vector3();
    this.phase = 0; this.time = 0; this.blinkT = 2; this.blinkDur = 0;
    this.growScale = 1; this.growV = 0;
    this.strokeT = 0; this.throwT = 0; this.stepSide = 0;
    this.pomV = new THREE.Vector2(); this.pomP = new THREE.Vector2();
    this.powerups = new Set(); this.opacity = 1; this._rainbow = false;
    this.prevYaw = 0; this.yawRate = 0;
    this.setPowerups([]);
    this._buildSockets();
    this.lad = this.limbs ? new LadAnim(this) : null;
    this._buildSwingTrail();
    this.swingA = null; this.aimOn = false; this.drawOn = false; this.blockOn = false; this.recoilT = 0; this.reloadT = 0; this.reloadDur = 1;
    this._initLook();
    if (Object.keys(this.features).length) this._applyLook();
    this.castT = 0; this.kickT = 0; this.carryMode = null; this.riderPose = null; this.held = null; this.heldRec = null; this.backObj = null; this.backRec = null;
  }

  // ---------- PLAN2 sockets & gear ----------
  _buildSockets() {
    const S = (this.sockets = {});
    const mk = (name, parent, x, y, z) => { const g = new THREE.Group(); g.name = 'socket_' + name; g.position.set(x, y, z); parent.add(g); S[name] = g; return g; };
    mk('handR', this.mittens[1], 0, -0.02, 0.02);
    mk('handL', this.mittens[0], 0, -0.02, 0.02);
    mk('overhead', this.torso, 0, 1.45, 0);
    mk('back', this.torso, 0, 0.3, -0.3);
    mk('head', this.head, 0, 0.72, 0);
    this.grip = new THREE.Group(); this.grip.name = 'grip'; S.handR.add(this.grip);
    this.leftGrip = new THREE.Group(); S.handL.add(this.leftGrip);
    this.backGrip = new THREE.Group(); S.back.add(this.backGrip);
    this.tipNode = new THREE.Object3D(); this.baseNode = new THREE.Object3D();
  }
  setHeld(obj, rec, info) {
    if (this.held && this.held !== obj) this.held.parent?.remove(this.held);
    this.held = obj || null; this.heldRec = rec || null; this.swingA = null;
    if (!obj) { this.tipNode.parent?.remove(this.tipNode); this.baseNode.parent?.remove(this.baseNode); return; }
    obj.position.set(0, 0, 0); obj.rotation.set(0, 0, 0); obj.scale.setScalar(1);
    this.grip.add(obj);
    obj.add(this.tipNode); obj.add(this.baseNode);
    if (info?.tip) this.tipNode.position.copy(info.tip); else this.tipNode.position.set(0, 0.8, 0);
    if (info?.base) this.baseNode.position.copy(info.base); else this.baseNode.position.set(0, 0.3, 0);
    this.gripRest = rec && (rec.kind === 'ranged' || rec.tool === 'grapple' || rec.tool === 'lasso' || rec.tool === 'shield') ? Math.PI / 2 : Math.PI * 0.75;
    this.grip.rotation.set(this.gripRest, 0, 0);
    try { this.ctx.audio?.play?.('equip', { pos: this.root.position, volume: 0.4 }); } catch (e) {}
  }
  // _syncModels has already detached the unused models. Keep all spare transforms
  // on sockets so a weapon can change hands without taking its offset with it.
  setSpareWeapons(left, back) {
    this.leftWeapon = left?.obj ?? null;
    this.stowedWeapon = back?.obj ?? null;
    if (left) {
      const { obj, rec } = left;
      obj.visible = true;
      this.leftGrip.add(obj);
      const gun = rec.kind === 'ranged' || rec.tool === 'grapple' || rec.tool === 'lasso';
      this.leftTurn ??= new THREE.Euler();
      this.leftTurn.set(...(rec.grip === 'disc' ? [0, 0, 0.85] : gun ? [0.32, -0.32, 0] : [0.78, 0, 0.68]));
    }
    if (back) {
      const { obj, rec } = back, g = this.backGrip;
      obj.visible = true;
      // Centre on the weapon itself, not its handle. Lay barrels and bow limbs
      // across the back, with the near face just outside the hair.
      g.position.set(0, 0, 0);
      const across = rec.kind === 'ranged' || rec.tool === 'grapple' || rec.stance === 'mallet' || rec.grip === 'disc';
      g.rotation.set(0, across ? Math.PI / 2 : 0,
        rec.stance === 'bow' ? 1.02 : across ? 0.65 : 0.97, 'ZXY');
      g.add(obj);
      g.removeFromParent();
      // Hidden arrows and effects must not pull the centre away from the bow.
      g.updateMatrixWorld(true);
      const box = new THREE.Box3(), part = new THREE.Box3();
      g.traverseVisible(node => {
        if (!node.isMesh) return;
        if (!node.geometry.boundingBox) node.geometry.computeBoundingBox();
        box.union(part.copy(node.geometry.boundingBox).applyMatrix4(node.matrixWorld));
      });
      this.sockets.back.add(g);
      if (!box.isEmpty()) {
        box.getCenter(g.position).negate();
        const gap = this.hair?.tucked ? 0.26 : 0.045;
        g.position.z = -box.max.z - gap;
        // Bridge the clearance for moving hair with a short toy mounting peg.
        if (!this.backPeg) {
          this.backPeg = this._mesh(new THREE.CylinderGeometry(0.078, 0.095, 1, 10), this.M.boot, this.sockets.back);
          this.backPeg.rotation.x = Math.PI / 2;
        }
        this.backPeg.position.z = -gap / 2;
        this.backPeg.scale.y = gap + 0.18;
      }
    }
  }
  setBackItem(obj, rec) {
    if (this.backObj && this.backObj !== obj) this.backObj.parent?.remove(this.backObj);
    if (this.backRec && this.backRec !== rec) this.setOpacity?.(1); // the shadow cloak's see-through look goes with the cloak
    this.backObj = obj || null; this.backRec = rec || null;
    if (!obj) return;
    obj.position.set(0, 0, 0); obj.rotation.set(0, 0, 0); obj.scale.setScalar(1);
    if (rec?.tool === 'glider') { obj.scale.setScalar(0.5); obj.rotation.set(0, 0, 0.5); obj.position.set(0, -0.25, -0.05); }
    if (this.hair?.tucked) obj.position.z -= 0.15; // it hangs outside Lass's long hair, not in it
    this.sockets.back.add(obj);
  }
  heldTipWorld(out) {
    if (!this.held || !this.tipNode.parent) return false;
    this.root.updateMatrixWorld(true);
    this.tipNode.getWorldPosition(out);
    return true;
  }
  swingAnim(o) {
    if (!o) { this.swingA = null; return; }
    this.swingA = { ...o, t: 0, dur: Math.max(0.12, o.dur || 0.35) };
    this.swingTrailT = 0; this.trailHistN = 0;
  }
  aimPose(on) { this.aimOn = !!on; }
  drawPose(on) { this.drawOn = !!on; }
  blockPose(on) { this.blockOn = !!on; }
  recoilAnim(kind) { this.recoilT = 0.16; if (kind === 'throw') this.throwAnim(); }
  reloadAnim(s = 1) { this.reloadT = s; this.reloadDur = s; }
  // unarmed combo: { n: 1 left | 2 right | 3 left hook, dur, active: [from, to], heavy }; the fist is fully out during `active`
  punchAnim(o) { this.lad?.startPunch(o); }
  castAnim() { this.castT = 0.4; }
  kickAnim() { this.kickT = 0.25; }
  setCarry(mode, item = null) { this.carryMode = (item || !this.lad) && mode || null; if (this.lad) { if (this.carryMode) this.lad.load.start(item); else this.lad.load.stop(); } }
  drawCarried(item) { return this.lad ? this.lad.load.draw(item) : false; }
  setRiderPose(pose) { this.riderPose = pose || null; }
  setCostume(c) { this._layers.costume = c || null; this._applyLook(); }
  // ---------- W7-09 hero looks: layers hero < level costume < workshop outfit, merged by _applyLook ----------
  // layer = {colors:{shirt,shorts,hat,hatDark,pom,scarf,mitten,boot,skin,hair,badge,stripe | body,accent,trim}, hat: style id |
  //   fn(kit) | 'none', back: style id | fn(kit) | null, face: style id | null, scarf: bool}; missing keys keep the layer below.
  _initLook() {
    this._layers = { hero: null, costume: null, outfit: null, wear: null, suit: null };
    this.L = { ...C }; this._lookObjs = []; this._lookGeos = []; this._lookMatC = new Map();
    this._suitId = null; this._suitFx = null; this._suitObjs = {}; this._suitFlashT = 0; this.hatObj = null;
    try { buildSharedFx(this, this._B()); } catch (e) { console.error('[suit fx]', e); }
  }
  // ---------- W3-10 power suits ----------
  setSuit(id) { id = id || null; if (id === this._suitId) return; this._suitId = id; this._layers.suit = id ? suitLayer(id) : null; this._applyLook(); }
  get suitId() { return this._suitId; }
  lash(point, color = 0x4caf50, dur = 0.25) { this._lashTo(point, color, dur); }
  _lashTo(point, color, dur) {
    const L = this._lash; if (!L || !point) return;
    L.tip.copy(point); L.mesh.material.color.setHex(color); L.t = Math.max(L.t, dur); L.dur = dur; L.mesh.visible = true;
  }
  flashSuit() { this._suitFlashT = 0.6; }
  _resetSuitBits() {
    this._modeFx=null;this._modeId=null;
    this._suitFx = null; this._suitObjs = {}; this.hatObj = null; this._mound = null; this.flatK = 1;
    this.leanG.scale.set(1, 1, 1); this.bodyG.visible = true;
    if (this._ttTrail) { this._ttTrail.group.parent?.remove(this._ttTrail.group); try { this._ttDispose?.(); } catch (e) {} this._ttTrail = null; this._ttDispose = null; }
  }
  setHeroLook(look) { this._layers.hero = look || null; this._applyLook(); }
  setOutfit(o) { this._layers.outfit = o || null; this._applyLook(); }
  setWear(w) { this._layers.wear = w ? { wear: w } : null; this._applyLook(); } // clothes from the wardrobe (player/ladwear.js), over any costume
  get look() { return this._layers; }
  _lm(hex, glow) {
    const k = hex + (glow ? 'g' : ''); let m = this._lookMatC.get(k);
    if (!m) {
      m = this._mat(hex);
      if (glow && m.emissive) { m.emissive.setHex(hex).multiplyScalar(0.55); m.userData.baseEmissive.copy(m.emissive); }
      this._lookMatC.set(k, m);
    }
    return m;
  }
  _clearLookObjs() {
    for (const o of this._lookObjs || []) o.parent?.remove(o);
    for (const g of this._lookGeos || []) g.dispose();
    if (this._lookObjs) { this._lookObjs.length = 0; this._lookGeos.length = 0; }
  }
  _B(track = null) { // track: array that receives every created object (pieces hung outside a look group, removed with the look)
    const self = this;
    const mesh = (geo, hex, par, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) => {
      self._lookGeos.push(geo);
      const m = new THREE.Mesh(geo, typeof hex === 'object' ? hex : self._lm(hex)); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.castShadow = true; par.add(m); if (track) track.push(m); return m;
    };
    return {
      mesh, glow: (hex) => self._lm(hex, true),
      sph: (r, hex, par, x, y, z, sx = 1, sy = 1, sz = 1, seg = 14) => mesh(new THREE.SphereGeometry(r, seg, Math.max(6, (seg * 0.7) | 0)), hex, par, x, y, z, sx, sy, sz),
      hemi: (r, hex, par, x, y, z, sx = 1, sy = 1, sz = 1) => mesh(new THREE.SphereGeometry(r, 22, 10, 0, TAU, 0, Math.PI / 2), hex, par, x, y, z, sx, sy, sz),
      box: (w, h, d, hex, par, x, y, z) => mesh(new THREE.BoxGeometry(w, h, d), hex, par, x, y, z),
      cyl: (rt, rb, h, hex, par, x, y, z, seg = 18) => mesh(new THREE.CylinderGeometry(rt, rb, h, seg), hex, par, x, y, z),
      cone: (r, h, hex, par, x, y, z, seg = 16) => mesh(new THREE.ConeGeometry(r, h, seg), hex, par, x, y, z),
      tor: (r, t, hex, par, x, y, z, arc = TAU) => { const m = mesh(new THREE.TorusGeometry(r, t, 8, 26, arc), hex, par, x, y, z); m.rotation.x = Math.PI / 2; return m; },
      group: (par, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); par.add(g); if (track) track.push(g); return g; },
    };
  }
  _applyLook() {
    if (!this._layers) return;
    const ly = this._layers;
    const layers = [ly.hero, ly.costume, ly.outfit && ly.outfit.on !== false ? ly.outfit : null, ly.wear, ly.suit];
    const L = { ...C }; let hat = 'beanie', back = null, face = null, scarf = true, hatFn = null, backFn = null, hatDarkSet = false, wear = {};
    for (const l of layers) {
      if (!l) continue;
      if (l === ly.suit) wear = {}; // a suit is worn instead of clothes
      const col = l.wear ? { ...l.colors, ...ownColours(l.wear, this.who) } : l.colors || {};
      if (col.body != null) L.shirt = col.body;
      if (col.accent != null) L.hat = col.accent;
      if (col.trim != null) L.scarf = col.trim;
      for (const k of LOOK_KEYS) if (col[k] != null) { L[k] = col[k]; if (k === 'hatDark') hatDarkSet = true; }
      if (l.hat !== undefined) { if (typeof l.hat === 'function') { hatFn = l.hat; hat = null; } else { hat = l.hat || 'none'; hatFn = null; } }
      if (l.back !== undefined) { if (typeof l.back === 'function') { backFn = l.back; back = null; } else { back = l.back || null; backFn = null; } }
      if (l.face !== undefined) face = l.face || null;
      if (l.scarf !== undefined) scarf = l.scarf !== false;
      if (l.hat !== undefined) delete wear.hat; if (l.back !== undefined) delete wear.back; if (l.face !== undefined) delete wear.face;
      if (l.wear) { wear = { ...wear, ...l.wear }; if ('hat' in l.wear) { hat = 'beanie'; hatFn = null; } if ('back' in l.wear) { back = null; backFn = null; } if ('face' in l.wear) face = null; if ('neck' in l.wear) scarf = true; }
    }
    if (!hatDarkSet && L.hat !== C.hat) L.hatDark = new THREE.Color(L.hat).multiplyScalar(0.72).getHex();
    tintFeatures(L, this.features);
    this.L = L;
    const M = this.M, set = (m, hex) => { if (!m || hex == null) return; m.color.setHex(hex); m.userData.baseColor.setHex(hex); };
    set(M.skin, L.skin); set(M.shirt, L.shirt); set(M.shorts, L.shorts); set(M.hat, L.hat); set(M.hatDark, L.hatDark); set(M.pom, L.pom);
    set(M.scarf, L.scarf); set(M.hair, L.hair); set(M.badge, L.badge); set(M.stripe, L.hatStripe);
    set(M.cheek, L.skin === C.skin ? C.cheek : new THREE.Color(L.skin).lerp(_cheekTint, 0.45).getHex());
    this.setPowerups([...(this.powerups || [])]); // boots / mittens (respect powerup colours)
    this.powerWear?.off(); this._undress?.(); this._undress = null; this._clearLookObjs(); this._resetSuitBits();
    const headwear = isOwn('hat', wear.hat, this.who) ? null : garmentOf('hat', wear.hat); // a hat from the wardrobe
    this.hat.visible = hat === 'beanie';
    if (this.hair) { // a bare head shows loose hair; a hat presses it flat and, unless it is the bobble hat, covers the fringe (see ladHair.js)
      const bare = !hatFn && !(hat === 'beanie' || hat === 'suit' || HAT_BUILD[hat]), none = bare || wear.hat === null;
      const inside = !!this.hair.tucked && !headwear && hat === 'suit' && CLOSED_SUITS.has(ly.suit?.suit), tucked = !none && !!this.hair.tucked && !!headwear?.hides.includes('sides');
      const show = { loose: none, top: none, pressed: !none && !tucked && !inside, tucked, fringe: none || (headwear ? !headwear.hides.includes('fringe') : this.hat.visible) };
      for (const part in this.hair) for (const m of this.hair[part]) m.visible = show[part];
    }
    this.scarfRing.visible = this.scarfTail.visible = scarf;
    if (this.wearParts && Object.keys(wear).length) this._undress = dressLad(this, wear, L.skin);
    const B = this._B();
    const keep = (o) => { if (o) this._lookObjs.push(o); return o; };
    const SL = ly.suit?._look || null;
    // hats and face pieces are drawn around the classic head (centre 0.3, radius 0.36); fit them to the head he has now
    const fit = this.headFit || { y: 0.3, k: 1 }, onHead = () => { const g = keep(B.group(this.head, 0, fit.y, 0)); g.scale.setScalar(fit.k); return B.group(g); };
    // costumes were drawn for the classic body: on his flatter crown their hats sit lower, and on his short back their capes and packs are smaller and higher
    // a cap's dome has to be tall enough to cover the crown
    const capB = { ...B, hemi: (r, hex, par, x, y, z, sx = 1, sy = 1, sz = 1, ...a) => B.hemi(r, hex, par, x, y, z, sx, r >= 0.37 && y < 0.1 ? Math.max(sy, 0.96) : sy, sz, ...a) };
    this._suitFlashObjs = [];
    if (SL && hat === 'suit') { try { const g = onHead(); SL.hat(capB, g, L); this.hatObj = g; this._suitFlashObjs.push(g); } catch (e) { console.error('[suit hat ' + ly.suit.suit + ']', e); } }
    else if (hatFn) { try { const h = hatFn(this.kit); if (h) { const g = keep(B.group(this.head, 0, fit.y + (this.headFit ? 0.28 : 0.42) * fit.k, 0)); g.scale.setScalar(fit.k); g.add(h); } } catch (e) { console.error(e); } }
    else if (hat && HAT_BUILD[hat]) { try { HAT_BUILD[hat](capB, onHead(), L); } catch (e) { console.error('[hat ' + hat + ']', e); } }
    const topped = this.headFit && (hatFn || (hat && hat !== 'beanie')); if (topped) this._clearEyes(this._lookObjs.at(-1), fit);
    if (this.hair?.tucked) (this.cloth || this.hem)?.tuck(topped && !headwear && !hatFn && (LOW_HATS.has(hat) || (hat === 'suit' && !HIGH_SUITS.has(ly.suit?.suit))) ? this._lookObjs.at(-1) : null, hat === 'suit' ? 'suit ' + ly.suit?.suit : hat); // Lass's longer hair goes in under the older hats that come down over it
    if (SL && back === 'suit') { try { const g = keep(B.group(this.sockets.back, 0, 0, 0)); SL.back(B, g, L); this._suitFlashObjs.push(g); } catch (e) { console.error('[suit back ' + ly.suit.suit + ']', e); } }
    else if (backFn) { try { const b = backFn(this.kit); if (b) { const g = keep(B.group(this.sockets.back, 0, 0, 0)); if (this.headFit) this._fitBack(g, b); g.add(b); } } catch (e) { console.error(e); } }
    else if (back && BACK_BUILD[back]) { try { BACK_BUILD[back](B, keep(B.group(this.sockets.back, 0, 0, 0)), L); } catch (e) { console.error('[back ' + back + ']', e); } }
    if (face && FACE_BUILD[face]) { try { FACE_BUILD[face]({ ...B, paintedFace: !!this.headFit }, onHead(), L); } catch (e) { console.error('[face ' + face + ']', e); } }
    if (SL) {
      const track = [], TB = this._B(track);
      try { this._suitFx = SL.extras?.(TB, this, L) || null; } catch (e) { console.error('[suit extras ' + ly.suit.suit + ']', e); }
      try { for (const o of buildSuitFx(this, TB, ly.suit.suit)) if (!track.includes(o)) track.push(o); } catch (e) { console.error('[suit fx]', e); }
      for (const o of track) this._lookObjs.push(o);
      for (const o of this._lookObjs) o.traverse?.((c) => { if (c.name && !this._suitObjs[c.name]) this._suitObjs[c.name] = c; });
    }
    this.powerWear?.on(); this._fade();
    this.silhouette?.update(1); // now, not at its next look round: until then new clothes count as something hiding him, and he shows through them
  }
  // Old hats and suit caps were drawn for smaller eyes and came down over his. One that does is tipped back round the middle of his head until
  // both eyes are free. A helmet that covers the whole face is meant to, and stays as it is.
  _clearEyes(hat, fit) {
    if (!hat || hat.parent !== this.head) return; const from = hat.position.clone(), k = fit.k, meshes = [], o = new THREE.Vector3(), to = new THREE.Vector3(), ray = new THREE.Raycaster();
    hat.traverse((m) => { if (m.isMesh && m.visible && !([].concat(m.material)[0].opacity < 0.9)) meshes.push(m); });
    const over = (a) => { // how many of the points on his eyes lie behind it
      hat.rotation.x = -a; const h = from.y - fit.y; hat.position.set(from.x, fit.y + h * Math.cos(a) + from.z * Math.sin(a), from.z * Math.cos(a) - h * Math.sin(a)); hat.updateWorldMatrix(true, true); let n = 0;
      for (const [x, y] of EYES) for (const s of [-1, 1]) { o.set(s * x * k, fit.y + y * k, 1.2 * k); to.set(s * x * k, fit.y + y * k, FACE(x, y) * k); this.head.localToWorld(o); this.head.localToWorld(to); ray.set(o, to.clone().sub(o).normalize()); ray.far = o.distanceTo(to); if (ray.intersectObjects(meshes, false).length) n++; }
      return n;
    };
    if (!over(0)) return;
    // teeth or a tongue below his eyes belong to the face: they stay where they are
    const inv = this.head.matrixWorld.clone().invert(), box = new THREE.Box3(), M = new THREE.Matrix4(), below = (n) => { box.makeEmpty(); n.traverse((m) => { if (m.isMesh) { if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); box.union(m.geometry.boundingBox.clone().applyMatrix4(M.multiplyMatrices(inv, m.matrixWorld))); } }); return !box.isEmpty() && box.max.y < fit.y - 0.03 * k && box.max.z > 0.2 * k; };
    const low = (hat.children[0]?.isGroup ? hat.children[0] : hat).children.filter(below);
    if (low.length) { const g = new THREE.Group(); g.position.copy(from); g.scale.copy(hat.scale); this.head.add(g); g.add(...low); this._lookObjs.push(g); if (this._suitFlashObjs.length) this._suitFlashObjs.push(g); for (const n of low) n.traverse((m) => { const i = meshes.indexOf(m); if (i >= 0) meshes.splice(i, 1); }); }
    for (let a = 0.05; a < 0.66; a += 0.05) if (!over(a)) return; over(0);
  }
  // smaller and higher than drawn, and off the ground however long it is
  _fitBack(g, b) {
    const k = 0.8, low = new THREE.Box3().setFromObject(b).min.y * k;
    g.scale.setScalar(k); g.position.set(0, Math.max(0.16, 0.06 - BACK_HEIGHT - low), 0.03);
  }
  _buildSwingTrail() {
    const n = SW_N, g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6), 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 6), 3));
    const idx = []; for (let i = 0; i < n - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    g.setIndex(idx); this.geos.push(g);
    this.swMat = new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const m = new THREE.Mesh(g, this.swMat); m.frustumCulled = false; m.renderOrder = 4; m.name = 'swingTrail'; m.visible = false;
    this.swingTrail = m; this.swHistA = Array.from({ length: n }, () => new THREE.Vector3()); this.swHistB = Array.from({ length: n }, () => new THREE.Vector3());
    this.trailHistN = 0; this.swingTrailT = 9; this.swCol = new THREE.Color();
    this.trail2 = m; // PlayerController adds model.trail2 next to the shadow (world space)
  }
  _swingTrailStep(dt, p) {
    const tr = this.swingTrail; if (!tr) return;
    if (!tr.parent && this.shadow.parent) this.shadow.parent.add(tr);
    const sw = this.swingA;
    const live = sw && this.held && sw.t <= (sw.active?.[1] ?? sw.dur * 0.6) + 0.06 && sw.t >= (sw.active?.[0] ?? 0) - 0.04;
    if (live) this.swingTrailT = 0; else this.swingTrailT += dt;
    if (this.swingTrailT > 0.14 || !this.held || p?.isSpinning) { tr.visible = false; this.trailHistN = 0; return; }
    const n = SW_N, A = this.swHistA, B = this.swHistB;
    for (let i = n - 1; i > 0; i--) { A[i].copy(A[i - 1]); B[i].copy(B[i - 1]); }
    this.root.updateMatrixWorld(true);
    this.tipNode.getWorldPosition(A[0]); this.baseNode.getWorldPosition(B[0]);
    if (live) { this.trailHistN = Math.min(n, this.trailHistN + 1); }
    if (this.trailHistN < 2) { tr.visible = false; for (let i = 1; i < n; i++) { A[i].copy(A[0]); B[i].copy(B[0]); } return; }
    tr.visible = true;
    const pos = tr.geometry.attributes.position.array, col = tr.geometry.attributes.color.array;
    this.swCol.setHex(sw?.color ?? this.heldRec?.color ?? 0xffffff).lerp(_white, 0.45);
    const fade = 1 - Math.min(1, this.swingTrailT / 0.14);
    const used = this.trailHistN;
    for (let i = 0; i < n; i++) {
      const j = Math.min(i, used - 1);
      pos[i * 6] = A[j].x; pos[i * 6 + 1] = A[j].y; pos[i * 6 + 2] = A[j].z;
      pos[i * 6 + 3] = B[j].x; pos[i * 6 + 4] = B[j].y; pos[i * 6 + 5] = B[j].z;
      const k = (1 - i / (n - 1)) * fade * (sw?.heavy ? 1 : 0.85);
      col[i * 6] = this.swCol.r * k; col[i * 6 + 1] = this.swCol.g * k; col[i * 6 + 2] = this.swCol.b * k;
      col[i * 6 + 3] = this.swCol.r * k * 0.15; col[i * 6 + 4] = this.swCol.g * k * 0.15; col[i * 6 + 5] = this.swCol.b * k * 0.15;
    }
    tr.geometry.attributes.position.needsUpdate = true; tr.geometry.attributes.color.needsUpdate = true;
    tr.geometry.computeBoundingSphere();
  }
  // overlay poses for gear (called at the end of _pose)
  _gearPose(dt, p) {
    const T = this.tgt;
    const held = this.held && this.heldRec;
    let gripX = this.gripRest ?? Math.PI * 0.75;
    const D = this.direct || (this.direct = null);
    // carrying a prop
    if (this.carryMode === 'front') { T.armLX = T.armRX = -1.2; T.armLZ = -0.45; T.armRZ = 0.45; T.headX = Math.min(T.headX, 0); }
    else if (this.carryMode === 'hand') { T.armLX = T.armRX = -1.25; T.armLZ = -0.25; T.armRZ = 0.25; }
    if (this.kickT > 0) { const f = Math.sin((1 - this.kickT / 0.25) * Math.PI); T.legRX = -1.2 * f; }
    if (this.castT > 0) { const f = Math.sin((1 - this.castT / 0.4) * Math.PI); T.armLX = T.armRX = -2.2 * f - 0.4; T.armLZ = -0.5 * f; T.armRZ = 0.5 * f; T.headX = -0.2 * f; }
    if (!held || this.carryMode) { if (held) this.grip.rotation.x = gripX; return; }
    const rec = this.heldRec, sw = this.swingA;
    const aimish = this.aimOn || this.drawOn || this.recoilT > 0;
    const rangedLike = rec.kind === 'ranged' || rec.tool === 'grapple' || rec.tool === 'lasso';
    if (sw) {
      const u = sw.t / sw.dur, a0 = (sw.active?.[0] ?? 0.08) / sw.dur, a1 = (sw.active?.[1] ?? 0.2) / sw.dur;
      // 0..1 strike progress: wind-up until a0, sweep a0..a1, then hold/recover
      const wind = clamp(u / Math.max(0.01, a0), 0, 1), k = easeIO(clamp((u - a0) / Math.max(0.01, a1 - a0), 0, 1)), rec2 = clamp((u - a1) / Math.max(0.01, 1 - a1), 0, 1);
      const back = 1 - rec2; // blend back to rest
      const o = {};
      switch (sw.anim) {
        case 'slashL': o.torsoY = lerp(-0.9 * wind, 1.0, k) * back; o.armRX = -1.25 * back; o.armRZ = lerp(-0.7 * wind, 1.45, k) * back + 0.15; gripX = Math.PI * 0.62; o.headY = -o.torsoY * 0.5; break;
        case 'chop': o.armRX = lerp(-0.4 - 2.6 * wind, -0.35, k) * back + -0.4 * (1 - back); o.armRZ = 0.12; o.torsoX = lerp(-0.25 * wind, 0.4, k) * back; o.bodyY = -0.12 * k * back; gripX = Math.PI * 0.6; break;
        case 'thrust': o.armRX = -1.5 * Math.max(wind, back) ; o.armRZ = 0.05; o.torsoY = lerp(0.5 * wind, -0.35, k) * back; o.torsoX = 0.25 * k * back; gripX = Math.PI * 0.5 + 1.5; this.grip.position.z = lerp(-0.15 * wind, 0.25, k) * back; break;
        case 'spin': o.armRZ = 1.45; o.armRX = -0.2; o.armLZ = -1.2; D2(this, 'spinY', Math.PI * 2 * easeIO(clamp(u / Math.max(0.05, a1 + 0.1), 0, 1))); gripX = Math.PI * 0.75; break;
        case 'bash': o.armRX = lerp(-0.6 * wind, -1.6, k) * back - 0.3; o.armRZ = 0.1; o.torsoX = 0.3 * k * back; o.torsoY = -0.3 * k * back; gripX = Math.PI / 2; break;
        default: /* slashR */ o.torsoY = lerp(0.9 * wind, -1.0, k) * back; o.armRX = -0.35 * back; o.armRZ = lerp(1.0 + 0.5 * wind, 0.2, k) * back + 0.2 * (1 - back); gripX = Math.PI * 0.72; o.headY = -o.torsoY * 0.5;
      }
      o.armLX = -0.5; o.armLZ = o.armLZ ?? -0.5;
      if (sw.heavy) { o.mouth = 0.9; }
      this.direct = Object.assign(this.direct || {}, o);
      if (sw.anim !== 'thrust') this.grip.position.z = 0;
    } else {
      this.grip.position.z = 0;
      if (rangedLike) {
        if (aimish) {
          const pitch = clamp(-(this.ctx.camera?.pitch ?? 0.38) + 0.3, -0.9, 0.9) * (this.aimOn ? 1 : 0.2);
          T.armRX = -Math.PI / 2 - pitch - (this.recoilT > 0 ? 0.35 * (this.recoilT / 0.16) : 0); T.armRZ = 0.05;
          if (this.drawOn || rec.charge > 0) { T.armLX = -Math.PI / 2 - pitch; T.armLZ = -0.6; T.torsoY = 0.35; }
          T.headX = -pitch * 0.6;
        } else { T.armRX = Math.min(T.armRX * 0.35 - 0.55, -0.3); T.armRZ = 0.15; }
        if (this.reloadT > 0) { const f = Math.sin((1 - this.reloadT / this.reloadDur) * Math.PI); T.armRX = -0.9 - 0.4 * f; T.armLX = -1.0 * f; T.armLZ = -0.2; T.headX = 0.3 * f; gripX = Math.PI / 2 + 0.8 * f; }
      } else if (rec.tool === 'shield') {
        if (this.blockOn) { T.armRX = -1.45; T.armRZ = -0.35; T.torsoX = 0.15; T.bodyY = -0.08; }
        else T.armRX = Math.min(T.armRX * 0.4 - 0.7, -0.4);
      } else {
        T.armRX = T.armRX * 0.4 - 0.45; T.armRZ = Math.max(T.armRZ, 0.22);
      }
    }
    this.grip.rotation.x += (gripX - this.grip.rotation.x) * (sw ? 1 : Math.min(1, dt * 14));
  }

  // ---------- construction ----------
  _mat(color, opts) {
    const base = this.kit.mat ? this.kit.mat(color, opts) : new THREE.MeshToonMaterial({ color });
    const m = base.clone();
    m.userData.baseColor = m.color.clone(); m.userData.baseEmissive = m.emissive ? m.emissive.clone() : new THREE.Color(0);
    this.mats.push(m); return m;
  }
  _mesh(geo, mat, parent, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) {
    this.geos.push(geo);
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz);
    m.castShadow = true; m.receiveShadow = false;
    parent.add(m); return m;
  }
  _sph(r, mat, parent, x, y, z, sx, sy, sz, seg = 18) { return this._mesh(new THREE.SphereGeometry(r, seg, Math.max(8, (seg * 0.7) | 0)), mat, parent, x, y, z, sx, sy, sz); }
  _build() {
    const M = {
      skin: this._mat(C.skin), cheek: this._mat(C.cheek), hat: this._mat(C.hat), hatDark: this._mat(C.hatDark), stripe: this._mat(C.hatStripe),
      pom: this._mat(C.pom), shirt: this._mat(C.shirt), shorts: this._mat(C.shorts), scarf: this._mat(C.scarf), mitten: this._mat(C.mitten),
      boot: this._mat(C.boot), sole: this._mat(C.sole), hair: this._mat(C.hair), white: this._mat(C.eyeWhite), pupil: this._mat(C.pupil), badge: this._mat(C.badge),
      wing: this._mat(C.wing), wingTip: this._mat(C.wingTip), cape: this._mat(C.cape, { side: THREE.DoubleSide }), capeIn: this._mat(C.capeIn, { side: THREE.DoubleSide }),
    };
    this.M = M;
    const body = this.bodyG;
    if (SUCCESSOR_LAD.on) buildSuccessorLad(this, M); else {
    // legs (hip pivots)
    this.legs = []; this.boots = [];
    for (const sx of [-1, 1]) {
      const hip = new THREE.Group(); hip.position.set(sx * 0.15, 0.46, 0); body.add(hip);
      this._mesh(new THREE.CylinderGeometry(0.085, 0.075, 0.26, 12), M.shorts, hip, 0, -0.14, 0);
      const boot = new THREE.Group(); boot.position.set(0, -0.34, 0.04); hip.add(boot);
      this._sph(0.16, M.boot, boot, 0, 0, 0, 0.95, 0.72, 1.25);
      this._mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.04, 16), M.sole, boot, 0, -0.095, 0.01, 1, 1, 1.25);
      this.legs.push(hip); this.boots.push(boot);
    }
    // torso (pivot at hips)
    const torso = (this.torso = new THREE.Group()); torso.position.y = 0.46; body.add(torso);
    this._sph(0.34, M.shorts, torso, 0, 0.1, 0, 1.04, 0.62, 0.96);
    this._sph(0.355, M.shirt, torso, 0, 0.28, 0, 1, 0.92, 0.9, 22);
    this._sph(0.07, M.badge, torso, 0, 0.3, 0.315, 1, 1, 0.35, 12);
    // scarf
    const scarf = (this.scarfRing = this._mesh(new THREE.TorusGeometry(0.2, 0.075, 10, 24), M.scarf, torso, 0, 0.56, 0)); scarf.rotation.x = Math.PI / 2;
    this.scarfTail = new THREE.Group(); this.scarfTail.position.set(0.08, 0.56, -0.2); torso.add(this.scarfTail);
    this._mesh(new THREE.BoxGeometry(0.15, 0.38, 0.05), M.scarf, this.scarfTail, 0, -0.17, 0);
    this._mesh(new THREE.BoxGeometry(0.16, 0.05, 0.06), M.badge, this.scarfTail, 0, -0.33, 0);
    // arms (shoulder pivots)
    this.arms = []; this.mittens = []; this.sleeves = [];
    for (const sx of [-1, 1]) {
      const sh = new THREE.Group(); sh.position.set(sx * 0.33, 0.42, 0); torso.add(sh);
      this.sleeves.push(this._mesh(new THREE.CylinderGeometry(0.08, 0.07, 0.24, 10), M.shirt, sh, 0, -0.1, 0));
      const mit = new THREE.Group(); mit.position.set(0, -0.3, 0); sh.add(mit);
      this._sph(0.115, M.mitten, mit, 0, 0, 0, 1, 1.05, 0.95, 14);
      this._sph(0.05, M.mitten, mit, -sx * 0.06, 0.03, 0.08, 1, 1, 1, 10);
      this.arms.push(sh); this.mittens.push(mit);
    }
    // head (neck pivot)
    const head = (this.head = new THREE.Group()); head.position.y = 0.58; torso.add(head);
    const hc = 0.3; // head centre
    this._sph(0.36, M.skin, head, 0, hc, 0, 1, 0.96, 0.96, 26);
    // hair fringe + sideburns
    for (const [x, y, z, r] of [[-0.15, hc + 0.15, 0.28, 0.07], [0.15, hc + 0.15, 0.28, 0.07], [-0.3, hc + 0.02, 0.09, 0.07], [0.3, hc + 0.02, 0.09, 0.07]]) this._sph(r, M.hair, head, x, y, z, 1, 0.8, 0.7, 10);
    this._mesh(new THREE.SphereGeometry(0.368, 22, 12, Math.PI * 1.05, Math.PI * 0.9, Math.PI * 0.18, Math.PI * 0.52), M.hair, head, 0, hc, 0, 1, 0.96, 0.96);
    // eyes
    this.eyes = new THREE.Group(); this.eyes.position.set(0, hc + 0.02, 0); head.add(this.eyes);
    this.pupils = [];
    for (const sx of [-1, 1]) {
      this._sph(0.1, M.white, this.eyes, sx * 0.125, 0, 0.29, 0.78, 1.08, 0.5, 14);
      const p = this._sph(0.056, M.pupil, this.eyes, sx * 0.12, -0.005, 0.33, 0.85, 1.1, 0.5, 12);
      this._sph(0.022, M.white, p, sx * 0.01 + 0.012, 0.022, 0.09, 1 / 0.85, 1 / 1.1, 1 / 0.5, 8);
      this.pupils.push(p);
    }
    this._sph(0.05, M.cheek, head, 0, hc - 0.06, 0.35, 1.1, 0.9, 0.8, 10); // nose
    for (const sx of [-1, 1]) this._sph(0.06, M.cheek, head, sx * 0.21, hc - 0.1, 0.27, 1, 0.6, 0.4, 10);
    this.mouth = this._sph(0.05, M.pupil, head, 0, hc - 0.165, 0.315, 1.2, 0.35, 0.4, 10);
    // beanie
    const hat = (this.hat = new THREE.Group()); hat.position.set(0, hc + 0.085, -0.015); hat.rotation.x = -0.16; head.add(hat);
    this._mesh(new THREE.SphereGeometry(0.385, 26, 12, 0, TAU, 0, Math.PI / 2), M.hat, hat, 0, 0.03, 0, 1, 1.12, 1);
    const cuff = this._mesh(new THREE.TorusGeometry(0.37, 0.07, 10, 30), M.hatDark, hat, 0, 0.06, 0); cuff.rotation.x = Math.PI / 2;
    const stripe = this._mesh(new THREE.TorusGeometry(0.338, 0.028, 8, 30), M.stripe, hat, 0, 0.23, 0); stripe.rotation.x = Math.PI / 2;
    this.pom = new THREE.Group(); this.pom.position.set(0, 0.45, 0); hat.add(this.pom);
    this._sph(0.12, M.pom, this.pom, 0, 0.06, 0, 1, 1, 1, 14);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; this._sph(0.055, M.pom, this.pom, Math.cos(a) * 0.09, 0.06 + Math.sin(i * 2.1) * 0.05, Math.sin(a) * 0.09, 1, 1, 1, 8); }
    }
    const torso = this.torso;
    // wings (powerup)
    this.wings = new THREE.Group(); this.wings.position.set(0, 0.42, -0.27); torso.add(this.wings);
    this.wingParts = [];
    for (const sx of [-1, 1]) {
      const w = new THREE.Group(); w.position.x = sx * 0.08; this.wings.add(w);
      for (let i = 0; i < 3; i++) this._sph(0.1, i === 2 ? M.wingTip : M.wing, w, sx * (0.13 + i * 0.13), 0.05 + i * 0.06 - i * i * 0.02, -0.02 - i * 0.02, 1.8 - i * 0.2, 0.75 - i * 0.1, 0.25, 10);
      w.rotation.z = sx * 0.2;
      this.wingParts.push(w);
    }
    // cape (powerup)
    this.cape = new THREE.Group(); this.cape.position.set(0, 0.54, -0.3); torso.add(this.cape);
    const capeGeo = (off) => {
      const g = new THREE.PlaneGeometry(1, 0.9, 6, 6); const pa = g.attributes.position;
      for (let i = 0; i < pa.count; i++) {
        const x = pa.getX(i), y = pa.getY(i); const v = 0.5 - y / 0.9; // 0 top .. 1 bottom
        const w = 0.42 + 0.36 * v; const nx = x * w;
        pa.setXYZ(i, nx, -v * 0.9 + (Math.abs(x) > 0.49 && v > 0.95 ? 0.04 : 0), -0.12 * Math.cos(nx * 3.2) * (0.4 + v * 0.6) + 0.1 + off);
      }
      g.computeVertexNormals(); return g;
    };
    this._mesh(capeGeo(-0.006), M.cape, this.cape, 0, 0, 0);
    this._mesh(capeGeo(0.006), M.capeIn, this.cape, 0, 0, 0);
    const clasp = this._sph(0.05, M.badge, this.cape, 0, 0.0, 0.08, 1, 1, 0.6, 10); clasp.visible = true;
    this.cape.rotation.x = 0.2;
  }

  // ---------- external triggers ----------
  squash(sy = 1) { this.sq = sy; this.sqV = 0; }
  stroke() { this.strokeT = 0.45; }
  throwAnim(down = false, two = false) { this.throwDown = down; this.throwTwo = two && !!this.lad; this.throwT = this.throwTwo ? 0.38 : 0.25; }
  onState(s, prev) { if (s === 'jump' || s === 'jump2' || s === 'jump3') this.mouthOpen = 0.4; }
  // worn: { boots: { palette } | false, ... } how each looks on him (PlayerController.givePowerup)
  setPowerups(ids, worn = this.wornAs) {
    this.powerups = new Set(ids || []); this.wornAs = worn || {};
    const remade = (id) => (this.limbs && this.powerups.has(id) && this.wornAs[id]) || false, want = { boots: remade('boots'), cape: remade('cape') };
    if (want.boots || want.cape || this.powerWear) { (this.powerWear ||= new LadPowers(this)).set(want); this.silhouette?.update(1); this._fade(); }
    const redBoots = this.powerups.has('boots') && !want.boots;
    this.wings.visible = this.powerups.has('wings');
    this.cape.visible = this.powerups.has('cape') && !want.cape;
    const bootC = redBoots ? C.bootsPU : (this.L?.boot ?? C.boot);
    this.M.boot.color.setHex(bootC); this.M.boot.userData.baseColor.setHex(bootC);
    this.M.boot.emissive?.setHex(redBoots ? 0x330008 : 0); this.M.boot.userData.baseEmissive.setHex(redBoots ? 0x330008 : 0);
    const mitC = this.powerups.has('blaster') ? C.blaster : (this.L?.mitten ?? C.mitten);
    this.M.mitten.color.setHex(mitC); this.M.mitten.userData.baseColor.setHex(mitC);
    this.M.mitten.emissive?.setHex(this.powerups.has('blaster') ? 0x552200 : 0); this.M.mitten.userData.baseEmissive.setHex(this.powerups.has('blaster') ? 0x552200 : 0);
    if (!this.powerups.has('starshine') && this._rainbow) { for (const m of this.mats) m.emissive?.copy(m.userData.baseEmissive); this._rainbow = false; }
  }
  setFormMesh(obj) {
    const cur = this.formMesh || null;
    if (cur === (obj || null)) return;
    if (cur) cur.parent?.remove(cur);
    this.formMesh = obj || null;
    if (obj) { this.root.add(obj); this.squashG.visible = false; } else this.squashG.visible = true;
  }
  _fade() { if (this.opacity < 0.99) { const a = this.opacity; this.opacity = 1; this.setOpacity(a); } } // what is new on him is as faded as the rest
  setOpacity(a) {
    a = clamp(a, 0, 1);
    if (Math.abs(a - this.opacity) < 0.01) return;
    this.opacity = a;
    for (const m of this.mats) { m.transparent = a < 0.99; m.opacity = a; m.depthWrite = a > 0.5; m.needsUpdate = true; }
  }
  snap(p) {
    if (!p) return;
    this.root.position.copy(p.pos); this.root.rotation.y = p.yaw; this.prevYaw = p.yaw; this.visOffY = 0; this._stepHistory = false;
    this.prevVel.copy(p.vel); this.leanX = this.leanZ = 0; this.sq = 1; this.sqV = 0;
    for (const k of JOINTS) this.cur[k] = 0;
    this._resetTrails();
  }

  // ---------- per-frame ----------
  update(dt, p) {
    if (!p || dt <= 0) return;
    this._p = p;
    if (this.silhouette) this.silhouette.update(dt);
    if (MODEL_HOOKS.size && p.model === this && this.ctx.combat !== this._hookGen) { this._hookGen = this.ctx.combat; for (const h of MODEL_HOOKS) { try { h.live?.(this, this.ctx); } catch (e) { console.error('[PlayerModel hook]', e); } } }
    this.time += dt;
    const t = this.time;
    // root transform
    // W3-feel: smooth visual pops (step-ups / step-downs while grounded, ledge snaps) with a short-lived y offset
    // The controller runs in a rotating frame. Compare the actual world
    // displacement against the bisector of the two local up directions.
    // On a curve a tangential stride changes local Y without climbing a step.
    const feet=this._stepFeet??=new THREE.Vector3();
    const up=this._stepUp??=new THREE.Vector3();
    const now=this._stepNow??=new THREE.Vector3();
    const axis=this._stepAxis??=new THREE.Vector3();
    const basis=this.ctx.worldRef?.gravity?.inFrame?.q;
    now.copy(p.pos);axis.set(0,1,0);
    if(basis){now.applyQuaternion(basis);axis.applyQuaternion(basis)}
    const aligned=this._stepHistory&&up.dot(axis)>.9;
    let dyv=0;
    if(aligned){
      feet.subVectors(now,feet);
      dyv=feet.dot(up.add(axis).normalize());
    }else this.visOffY=0;
    feet.copy(now);up.copy(axis);this._stepHistory=true;
    // A continuous orbital support has no stair edges. Even the midpoint
    // projection can leave a residual across a long, low-frame-rate stride.
    const orbit=p.gravityFrame?.orbit;
    const support=p.groundCollider?.owner||p.body?.groundCollider?.owner;
    // A wrapped solid also turns continuously around its own rim. Use
    // the actual source collider so distinct stair treads still ease.
    const surface=orbit&&support===orbit.field?(orbit.ground||support):null;
    if(surface&&this._stepSurface===surface)dyv=0;
    this._stepSurface=surface;
    if(p.mounted)this.visOffY=0;
    // Pull-ups have their own continuous path. Treating the rise as a
    // sequence of stair steps left the model lagging behind the hands.
    const smoothable = !p.mounted && p.grounded && this._lastG;
    if (smoothable && Math.abs(dyv) > 0.03 && Math.abs(dyv) < 0.6 && !(p.body?.platformVel && Math.abs(p.body.platformVel.y) > 0.5)) this.visOffY = clamp((this.visOffY || 0) - dyv, -0.5, 0.5);
    this._lastG = p.grounded;
    this.visOffY = (this.visOffY || 0) * Math.exp(-dt / 0.045);
    if (Math.abs(this.visOffY) < 1e-3) this.visOffY = 0;
    this.root.position.copy(p.pos); this.root.position.y += this.visOffY;
    this.root.rotation.y = p.yaw;
    this.yawRate = wrapAngle(p.yaw - this.prevYaw) / dt; this.prevYaw = p.yaw;
    // grow spring (classic flicker when changing size)
    const gTarget = p.scale || 1;
    const gk = 160, gc = 14;
    this.growV += (gk * (gTarget - this.growScale) - gc * this.growV) * dt; this.growScale += this.growV * dt;
    // squash spring (k 300, c 18)
    this.sqV += (300 * (1 - this.sq) - 18 * this.sqV) * dt; this.sq += this.sqV * dt;
    const sy = clamp(this.sq, 0.55, 1.5); const sxz = clamp(1 - (sy - 1) * 0.8, 0.7, 1.4);
    this.root.scale.setScalar(this.growScale);
    this.squashG.scale.set(sxz, sy, sxz);
    // acceleration (smoothed) for lean
    const ax = (p.vel.x - this.prevVel.x) / dt, az = (p.vel.z - this.prevVel.z) / dt;
    this.prevVel.copy(p.vel);
    const k = 1 - Math.exp(-dt / 0.08);
    this.acc.x += (ax - this.acc.x) * k; this.acc.z += (az - this.acc.z) * k;
    const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw);
    const aF = this.acc.x * fx + this.acc.z * fz, aR = this.acc.x * -fz + this.acc.z * fx;
    const sp = Math.hypot(p.vel.x, p.vel.z);
    let leanX = 0, leanZ = 0;
    const MAXL = 12 * Math.PI / 180;
    if (p.grounded && (p.state === 'run' || p.state === 'land' || p.state === 'idle')) {
      leanX = clamp(aF / 60, -1, 1) * MAXL;
      leanZ = clamp(-this.yawRate * sp / 60, -1, 1) * MAXL;
    } else if (p.state === 'glide') leanZ = clamp(-this.yawRate * 0.25, -0.5, 0.5);
    this.leanX += (leanX - this.leanX) * (1 - Math.exp(-dt / 0.07));
    this.leanZ += (leanZ - this.leanZ) * (1 - Math.exp(-dt / 0.07));
    this.leanG.rotation.set(this.leanX, 0, this.leanZ);

    if (this.lad) this.lad.frame(dt, p, sp);
    else { this._pose(dt, p, sp); this._apply(dt, p, sp); }
    this._secondary(dt, p, sp);
    this._effects(dt, p);
    if (this._suitFx?.update) { try { this._suitFx.update(dt, p, this); } catch (e) { if (!this._sfxErr) { this._sfxErr = true; console.error('[suit fx]', e); } } }
    try { suitFxStep(this, p, dt); } catch (e) { if (!this._sfxErr2) { this._sfxErr2 = true; console.error('[suit fx]', e); } }
    this._shadow(p);
    // Horizontal speed belongs to the active gravity frame. Positions
    // must wait until the draw pose is in the same space as the scene.
    this._trailSpeed = sp;
    this._trailDt = dt;
    if (this.ctx.worldRef?.player?.model !== this) this.finishTrails(p);
  }

  _pose(dt, p, sp) {
    const T = this.tgt, t = this.time, st = p.state, s = p.stateTime || 0;
    for (const k of JOINTS) T[k] = 0;
    T.capeX = 0.22;
    this.direct = null; // keys set directly (no smoothing)
    const runK = clamp(sp / 8.5, 0, 1.4);
    const vy = p.vel.y;
    const flail = Math.sin(t * 18);
    const tuck = () => { T.legLX = T.legRX = -1.5; T.armLX = T.armRX = -1.0; T.armLZ = -0.3; T.armRZ = 0.3; T.torsoX = 0.4; T.headX = 0.2; };
    const air = () => {
      if (vy > 0) { T.armLX = -2.7; T.armRX = -0.4; T.armLZ = -0.2; T.armRZ = 0.5; T.legLX = -1.1; T.legRX = 0.35; T.torsoX = -0.05; T.mouth = 0.6; }
      else { const f = clamp(-vy / 15, 0, 1); T.armLZ = -1.1 - 0.25 * flail * f; T.armRZ = 1.1 + 0.25 * flail * f; T.armLX = T.armRX = -0.4; T.legLX = -0.35 + 0.15 * f; T.legRX = 0.25 - 0.1 * f; T.mouth = 0.3 + 0.4 * f; }
      T.capeX = vy > 0 ? 0.3 : 0.9;
    };
    if (!((SUIT_STATES.has(st) || st === 'wallrun') && poseSuit(st, T, p, this, dt, { air, tuck }))) switch (st) {
      case 'idle': case 'land': case 'getup': {
        const br = Math.sin(t * 2.6);
        T.armLZ = -0.15 - 0.03 * br; T.armRZ = 0.15 + 0.03 * br; T.armLX = T.armRX = 0.05;
        T.headY = Math.sin(t * 0.7) * 0.25 * (Math.sin(t * 0.23) > 0.3 ? 1 : 0.2); T.headX = 0.04 * br;
        T.bodyY = -0.01 + 0.012 * br;
        if (st === 'getup') { T.torsoX = 0.6 * (1 - s / 0.22); T.bodyY = -0.25 * (1 - s / 0.22); }
        if (sp > 0.3) this._runPose(sp, dt);
        break;
      }
      case 'run': {
        this._runPose(sp,dt);
        if(p._brace && p.wallT<.025 && !this.carryMode && !this.held){
          const k=p._brace, strain=Math.sin(t*7);
          T.torsoX=lerp(T.torsoX,.29+.025*strain,k);
          T.headX=lerp(T.headX,-.22,k);
          T.armLX=lerp(T.armLX,-1.65+.055*strain,k);
          T.armRX=lerp(T.armRX,-1.65-.055*strain,k);
          T.armLZ=lerp(T.armLZ,-.23,k);T.armRZ=lerp(T.armRZ,.23,k);
          T.bodyY=lerp(T.bodyY,-.055+.012*strain,k);
        }
        break;
      }
      case 'skid': T.torsoX = -0.4; T.legLX = -0.8; T.legRX = 0.45; T.armLX = -2.2; T.armRX = -2.0; T.armLZ = -0.5; T.armRZ = 0.5; T.bodyY = -0.1; T.headX = -0.15; T.mouth = 0.8; T.capeX = 0.8; break;
      case 'crouch': T.bodyY = -0.26; T.torsoX = 0.45; T.legLX = T.legRX = -0.9; T.armLX = T.armRX = -0.7; T.headX = -0.3; T.armLZ = -0.2; T.armRZ = 0.2; if (sp > 0.3) { this.phase += sp * 4 * dt; T.legLX += Math.sin(this.phase) * 0.3; T.legRX -= Math.sin(this.phase) * 0.3; } break;
      case 'crouchslide': T.bodyY = -0.3; T.torsoX = 0.2; T.legLX = -1.2; T.legRX = -0.5; T.armLX = -0.4; T.armRX = 0.6; T.armLZ = -0.6; T.armRZ = 0.6; T.capeX = 0.6; break;
      case 'jump': case 'walljump': case 'bounce': case 'airjump': air(); if (st === 'airjump') { T.wingFlap = 1; T.legLX = 0.6; T.legRX = -0.6; } if (st === 'bounce' && vy > 0) { T.armLX = T.armRX = -2.8; T.armLZ = -0.3; T.armRZ = 0.3; T.legLX = 0.2; T.legRX = 0.2; } break;
      case 'jump2': if (vy > 0) { T.armLX = T.armRX = -2.9; T.armLZ = -0.5; T.armRZ = 0.5; T.legLX = -1.2; T.legRX = 0.6; T.mouth = 0.8; T.capeX = 0.4; } else air(); break;
      case 'fall': air(); break;
      case 'jump3': case 'rollout': case 'poundjump': {
        const dur = st === 'jump3' ? 0.7 : st === 'rollout' ? 0.45 : 0.6;
        const f = s / dur;
        if (f < 1) { tuck(); if (st === 'poundjump') this.direct = { spinY: TAU * 2 * easeIO(f) }; else this.direct = { flipX: TAU * easeIO(f) }; }
        else { air(); T.armLZ = -1.3; T.armRZ = 1.3; T.armLX = T.armRX = -0.2; }
        break;
      }
      case 'backflip': { const f = s / 0.8; if (f < 1) { tuck(); this.direct = { flipX: -TAU * easeIO(f) }; } else air(); break; }
      case 'sideflip': { const f = s / 0.65; if (f < 1) { tuck(); T.armLZ = -1.4; T.armRZ = 1.4; this.direct = { flipZ: TAU * easeIO(f) * Math.sign(this.yawRate || 1) * -1 }; } else air(); break; }
      case 'longjump': T.flipX = 1.0; T.armLX = T.armRX = 0.9; T.armLZ = -0.5; T.armRZ = 0.5; T.legLX = 0.5; T.legRX = 0.7; T.headX = -0.7; T.mouth = 0.6; T.capeX = 1.2; break;
      case 'dive': T.flipX = 1.35; T.armLX = T.armRX = -2.9; T.armLZ = -0.15; T.armRZ = 0.15; T.legLX = 0.15; T.legRX = 0.25; T.headX = -1.0; T.mouth = 0.5; T.capeX = 1.3; break;
      case 'slide': T.flipX = 1.5; T.bodyY = -0.42; T.armLX = T.armRX = -2.95; T.armLZ = -0.2 + Math.sin(t * 20) * 0.08; T.armRZ = 0.2; T.legLX = 0.15 + Math.sin(t * 16) * 0.15; T.legRX = 0.2; T.headX = -1.1; T.capeX = 1.4; break;
      case 'pound': {
        if (p.poundPhase === 0) { tuck(); this.direct = { flipX: TAU * easeIO(s / 0.18) }; }
        else { T.legLX = T.legRX = -0.5; T.legLZ = -0.15; T.legRZ = 0.15; T.armLX = T.armRX = -0.3; T.armLZ = -0.7; T.armRZ = 0.7; T.torsoX = 0.15; T.bodyY = 0.05; T.mouth = 0.4; T.capeX = -0.2; this.direct = { spinY: (s * 14) % TAU }; }
        break;
      }
      case 'poundLand': T.bodyY = -0.18; T.legLX = T.legRX = -0.7; T.legLZ = -0.3; T.legRZ = 0.3; T.armLZ = -1.3; T.armRZ = 1.3; T.torsoX = 0.3; T.headX = -0.2; break;
      case 'wallslide': T.spinY = Math.PI; T.armLX = -2.6; T.armRX = -2.2; T.armLZ = -0.3; T.armRZ = 0.4; T.legLX = -0.9; T.legRX = -0.2; T.torsoX = -0.1; T.headX = -0.3; T.capeX = -0.3; break;
      case 'ledge': { // hanging by the hands, legs dangling, a little sway
        const sw = Math.sin(t * 3.2) * 0.12;
        T.armLX = T.armRX = -2.35; T.armLZ = -0.12; T.armRZ = 0.12;
        T.bodyY = clamp(((p.ledge?.y ?? p.pos.y) - p.pos.y) / (p.scale || 1) - 1.24, 0, .17);
        T.torsoX = -.025; T.headX = -.25;
        T.legLX = 0.25 + sw; T.legRX = -0.1 - sw; T.legLZ = -0.08; T.legRZ = 0.08; T.capeX = 0.15; T.mouth = 0.25; break;
      }
      case 'slopeslide': T.torsoX = -0.35; T.bodyY = -0.15; T.legLX = -0.9; T.legRX = -0.6; T.armLZ = -1.0; T.armRZ = 1.0; T.armLX = T.armRX = -0.8 + flail * 0.15; T.mouth = 0.7; break;
      case 'glide': T.flipX = 1.0; T.armLZ = -1.45; T.armRZ = 1.45; T.armLX = T.armRX = -0.3; T.legLX = 0.25; T.legRX = 0.4; T.headX = -0.9; T.capeX = 0.45 + Math.sin(t * 14) * 0.05; break;
      case 'hurt': case 'bonk': T.torsoX = -0.5; T.headX = -0.4; T.armLX = -2.4 + flail * 0.3; T.armRX = -2.4 - flail * 0.3; T.armLZ = -0.8; T.armRZ = 0.8; T.legLX = -0.9; T.legRX = -0.4; T.mouth = 1; T.capeX = 0.9; if (st === 'bonk') this.direct = { flipX: -0.6 * Math.sin(Math.min(1, s / 0.4) * Math.PI) }; break;
      case 'launched': tuck(); this.direct = { flipX: (s * 13) % TAU }; break;
      case 'swim': {
        if (p._dash) { // swim dash torpedo
          const d = p._dash; T.flipX = Math.PI / 2 - Math.asin(clamp(d.y, -1, 1)); T.armLX = T.armRX = -2.95; T.armLZ = -0.08; T.armRZ = 0.08;
          T.legLX = Math.sin(t * 26) * 0.25; T.legRX = -Math.sin(t * 26) * 0.25; T.headX = -0.9; T.capeX = 1.4; T.mouth = 0.4; break;
        }
        if (p.swimSub === 'blob') { // free 3D swim: body pitched along the swim direction
          const spd = Math.hypot(p.vel.x, p.vel.y, p.vel.z), pitch = p.swimPitch || 0, mv = clamp(spd / 4, 0, 1);
          T.flipX = lerp(0.3, Math.PI / 2 - pitch, mv); T.armLX = T.armRX = -2.4 + Math.sin(t * 5) * 0.9 * mv; T.armLZ = -0.5 - Math.sin(t * 5) * 0.5; T.armRZ = 0.5 + Math.sin(t * 5) * 0.5;
          T.legLX = Math.sin(t * 9) * 0.5; T.legRX = -Math.sin(t * 9) * 0.5; T.headX = -0.6 * mv; T.capeX = 1.0; break;
        }
        const moving = sp > 1;
        const deep = p.swimSub === 'under' || (p.waterSurface != null && p.waterSurface - p.pos.y > 1.35 * (p.scale || 1));
        if (moving || deep) {
          const st2 = this.strokeT > 0 ? 1 - this.strokeT / 0.45 : 0;
          const ph = this.strokeT > 0 ? Math.sin(st2 * Math.PI) : 0.5 + 0.5 * Math.sin(t * 5);
          T.flipX = moving ? 1.1 : 0.6; T.bodyY = moving ? -0.2 : 0;
          T.armLX = T.armRX = -2.6 + ph * 1.8; T.armLZ = -0.4 - ph * 1.0; T.armRZ = 0.4 + ph * 1.0;
          T.legLX = Math.sin(t * 11) * 0.45; T.legRX = -Math.sin(t * 11) * 0.45; T.headX = moving ? -0.8 : -0.3;
        } else {
          T.armLZ = -1.2 + Math.sin(t * 4) * 0.35; T.armRZ = 1.2 - Math.sin(t * 4) * 0.35; T.armLX = T.armRX = -0.3;
          T.legLX = Math.sin(t * 5) * 0.5; T.legRX = -Math.sin(t * 5) * 0.5; T.headX = -0.1;
        }
        T.capeX = 1.0;
        break;
      }
      case 'held': T.armLX = T.armRX = -2.95; T.armLZ = -0.25; T.armRZ = 0.25; T.legLX = 0.25 + Math.sin(t * 7) * 0.15; T.legRX = -0.1 - Math.sin(t * 7) * 0.15; T.torsoX = -0.05; T.headX = -0.25; T.mouth = 0.5; T.capeX = 0.9; break;
      case 'mounted': {
        const rp = this.riderPose;
        if (rp === 'ride') { T.bodyY = -0.18; T.legLX = T.legRX = -1.15; T.legLZ = -0.55; T.legRZ = 0.55; T.armLX = T.armRX = -1.15; T.armLZ = -0.1; T.armRZ = 0.1; T.torsoX = 0.3 + Math.sin(t * 9) * 0.04 * clamp(sp / 6, 0, 1); T.capeX = 0.4 + clamp(sp * 0.08, 0, 1); break; }
        if (rp === 'run') { const w = sp > 0.4 ? Math.sin(t * (5 + sp)) * Math.min(1, sp / 5) : 0; T.legLX = w; T.legRX = -w; T.armLX = -w * 0.8; T.armRX = w * 0.8; T.torsoX = 0.03 * Math.min(5, sp); T.capeX = 0.3 + clamp(sp * 0.08, 0, 1); break; }
        if (rp === 'stand' || rp === 'play') { T.bodyY = -0.06; T.legLX = -0.25; T.legRX = 0.25; T.legLZ = -0.15; T.legRZ = 0.15; T.armLZ = -0.6; T.armRZ = 0.6; T.torsoX = 0.1; T.spinY = 0.6; T.headY = -0.5; T.capeX = 0.3 + clamp(sp * 0.08, 0, 1); break; }
        if (rp === 'pilot') { T.bodyY = -0.25; T.legLX = T.legRX = -1.5; T.armLX = T.armRX = -1.35; T.armLZ = -0.05; T.armRZ = 0.05; T.torsoX = 0.05; T.headX = -0.1; break; }
        if (rp === 'prone') { T.flipX = 1.35; T.bodyY = -0.5; T.armLX = T.armRX = -2.6; T.armLZ = -0.3; T.armRZ = 0.3; T.legLX = 0.1; T.legRX = 0.2; T.headX = -1.0; T.capeX = 1.2; break; }
      }
        if (this.riderPose === 'hang' || p.mounted?.hang || p.mounted?.part?.type === 'zipline') { T.armLX = T.armRX = -2.95; T.armLZ = -0.25; T.armRZ = 0.25; T.legLX = 0.5; T.legRX = 0.2 + Math.sin(t * 9) * 0.1; T.torsoX = 0.1; T.headX = -0.35; T.mouth = 0.7; T.capeX = 1.1; break; }
        T.bodyY = -0.22; T.legLX = T.legRX = -1.45; T.legLZ = -0.12; T.legRZ = 0.12; T.armLX = T.armRX = -1.1; T.armLZ = -0.15; T.armRZ = 0.15; T.torsoX = 0.15; T.capeX = 0.4 + clamp(sp * 0.08, 0, 1); break;
      case 'dead': {
        const d = p.deadT || 0;
        T.armLX = T.armRX = -2.8; T.armLZ = -0.6; T.armRZ = 0.6; T.legLX = -0.4; T.legRX = 0.4; T.mouth = 1; T.headX = -0.3;
        if (p.deathReason === 'fall') { // the figure falls on, out of sight; the hero's own position waits for the respawn
          const g = p._t?.gravityDown || 40, end = p._t?.terminal || 30, v = clamp(p.fallSpeed || 0, -end, end), t1 = (end - v) / g;
          T.bodyY = -(d < t1 ? v * d + g * d * d / 2 : v * t1 + g * t1 * t1 / 2 + end * (d - t1));
          tuck(); this.direct = { flipX: d * 6, bodyY: T.bodyY };
        }
        else {
          const hop = d < 0.45 ? 0 : (() => { const u = d - 0.45; return 9 * u - 16 * u * u; })();
          T.bodyY = Math.max(-3, hop);
          this.direct = { spinY: d < 0.45 ? 0 : (d - 0.45) * 9, bodyY: T.bodyY };
        }
        break;
      }
      // ---------- V1-03 moves ----------
      case 'spin': { // arms out, two quick turns (20 f)
        const f = clamp(s / 0.333, 0, 1);
        T.armLZ = -1.45; T.armRZ = 1.45; T.armLX = T.armRX = -0.15; T.legLX = -0.3; T.legRX = 0.25; T.legLZ = -0.2; T.legRZ = 0.2; T.torsoX = 0.05; T.mouth = 0.7; T.capeX = 1.2;
        this.direct = { spinY: TAU * 2 * ease(f) }; break;
      }
      case 'airspin': {
        const f = clamp(s / 0.27, 0, 1);
        T.armLZ = -1.45; T.armRZ = 1.45; T.armLX = T.armRX = -0.3; T.legLX = -0.6; T.legRX = 0.2; T.mouth = 0.7; T.capeX = 1.0;
        this.direct = { spinY: TAU * 1.5 * ease(f) }; break;
      }
      case 'twirl': { // fast spin on the way up, slow helicopter spin while holding jump on the way down
        T.armLZ = -1.5; T.armRZ = 1.5; T.armLX = T.armRX = -0.5 - 0.15 * Math.sin(t * 20); T.legLX = -0.2; T.legRX = 0.2; T.legLZ = -0.12; T.legRZ = 0.12; T.headX = 0.1; T.mouth = 0.5; T.capeX = 1.3;
        this._twA = (s < 0.02 ? 0 : (this._twA || 0)) + dt * (vy > 0 ? 22 : p._lastInput?.jump?.held ? 13 : 6);
        this.direct = { spinY: this._twA % TAU }; break;
      }
      case 'roll': { // ball tuck rolling along the ground (roll angle from distance travelled)
        tuck(); T.legLX = T.legRX = -2.2; T.armLX = T.armRX = -1.6; T.armLZ = -0.6; T.armRZ = 0.6; T.headX = 0.6; T.torsoX = 0.7; T.bodyY = -0.35; T.capeX = 0.2;
        this._rollA = (this._rollA + sp * dt / 0.42) % TAU;
        this.direct = { flipX: this._rollA }; break;
      }
      case 'tiptoe': {
        this.phase += (1.5 + sp * 1.6) * dt; const ph = Math.sin(this.phase);
        T.legLX = ph * 0.45; T.legRX = -ph * 0.45; T.armLZ = -0.9 + Math.sin(t * 3) * 0.08; T.armRZ = 0.9 - Math.sin(t * 3) * 0.08; T.armLX = T.armRX = -0.5;
        T.torsoX = -0.05; T.bodyY = 0.04 + Math.abs(Math.cos(this.phase)) * 0.03; T.headX = 0.25; T.mouth = 0.1;
        if (p._teeterT > 0) { p._teeterT -= dt; T.torsoX = 0.35 + Math.sin(t * 16) * 0.15; T.armLX = -1.8 + Math.sin(t * 18) * 0.5; T.armRX = -1.8 - Math.sin(t * 18) * 0.5; T.mouth = 0.9; }
        break;
      }
      case 'ladder': case 'net': { // hand over hand, 2 steps per metre
        const ph = (p.climbPhase || 0) * Math.PI * 2, a = Math.sin(ph), wide = st === 'net' ? 0.25 : 0;
        T.armLX = -2.55 + a * 0.4; T.armRX = -2.55 - a * 0.4; T.armLZ = -0.25 - wide; T.armRZ = 0.25 + wide;
        T.legLX = -0.85 - a * 0.45; T.legRX = -0.85 + a * 0.45; T.legLZ = -0.12 - wide * 0.6; T.legRZ = 0.12 + wide * 0.6;
        T.torsoX = -0.05; T.headX = -0.25 - (vy > 0.5 ? 0.15 : 0); T.bodyY = 0.02; T.capeX = 0.1; T.mouth = 0.2;
        if (p.climb?.turn) {
          const u=Math.sin(Math.PI*p.climb.turn.f);
          T.armLZ-=.95*u; T.armRZ+=.95*u;
          T.legLX-=.72*u; T.legRX+=.88*u;
          T.armLX+=1.5*u; T.armRX+=1.55*u;
          T.torsoZ=.25*u; T.capeX=.55*u;
        }
        if (vy < -5) { T.armLX = T.armRX = -2.85; T.legLX = T.legRX = -0.4; T.mouth = 0.8; } // sliding down
        break;
      }
      case 'pole': { // arms and legs wrapped round the pole
        const ph = (p.climbPhase || 0) * Math.PI * 2, a = Math.sin(ph);
        T.armLX = -2.1 + a * 0.35; T.armRX = -2.1 - a * 0.35; T.armLZ = 0.45; T.armRZ = -0.45;
        T.legLX = -1.0 - a * 0.3; T.legRX = -1.0 + a * 0.3; T.legLZ = 0.35; T.legRZ = -0.35;
        T.torsoX = 0.15; T.headX = -0.2; T.bodyY = -0.05; T.capeX = 0.15; T.mouth = vy < -4 ? 0.8 : 0.2; break;
      }
      case 'polePerch': { // balancing crouch on the top
        const wob = Math.sin(t * 2.3);
        T.bodyY = -0.22; T.legLX = T.legRX = -1.0; T.legLZ = -0.08; T.legRZ = 0.08; T.torsoX = 0.3; T.armLZ = -1.35 + wob * 0.12; T.armRZ = 1.35 + wob * 0.12; T.armLX = T.armRX = -0.2; T.headX = -0.1;
        T.torsoZ = wob * 0.06; T.mouth = 0.3; T.capeX = 0.5; break;
      }
      case 'bars': { // hanging, hand over hand, legs swing with motion
        const ph = (p.climbPhase || 0) * Math.PI * 2.5, a = Math.sin(ph), mv = clamp(sp / 3, 0, 1);
        T.armLX = -2.95 + (a > 0 ? a * 0.5 * mv : 0); T.armRX = -2.95 + (a < 0 ? -a * 0.5 * mv : 0); T.armLZ = -0.25; T.armRZ = 0.25;
        T.legLX = 0.25 + a * 0.35 * mv + Math.sin(t * 2.4) * 0.08; T.legRX = -0.1 - a * 0.35 * mv; T.torsoX = -0.1; T.headX = -0.35; T.capeX = 0.2; T.mouth = 0.3;
        T.torsoZ = a * 0.12 * mv; break;
      }
      case 'rope': {
        const R = p.climb?.rope; const th = R ? R.th : 0, om = R ? R.om : 0;
        T.armLX = -2.95; T.armRX = -2.75; T.armLZ = -0.12; T.armRZ = 0.12; T.legLX = -0.6 - clamp(om * 0.1, -0.3, 0.3); T.legRX = -0.35; T.legLZ = 0.25; T.legRZ = -0.25;
        T.headX = -0.3; T.capeX = 0.6 + clamp(Math.abs(om) * 0.2, 0, 0.8); T.mouth = Math.abs(om) > 2 ? 0.8 : 0.3;
        this.direct = { flipX: -th }; break;
      }
      case 'climb': case 'climbUp': {
        // Hands plant, the leading knee rises, then the arms release as
        // weight shifts over the rim. Reverse the pose to climb back down.
        const edge=st==='climb', top=edge ? p.ledge?.path : p.climb?.top, f=top?.f ?? 0, pole=!!top?.pole;
        const pull=easeIO(f/.63), plant=easeIO((f-.43)/.38), stand=easeIO((f-.7)/.3);
        const tuck=Math.sin(Math.PI*f), wide=pole ? -.4 : p.climb?.kind==='net' ? .48 : .24;
        T.armLX=lerp(lerp(pole?-2.2:-2.7,-.83,pull),-.2,plant);
        T.armRX=T.armLX-.33*tuck;
        T.armLZ=-lerp(wide,pole?1.35:.26,plant); T.armRZ=-T.armLZ;
        T.legLX=lerp(lerp(edge?.18:-.9,-1,pull)-.94*tuck,pole?-1:0,stand);
        T.legRX=lerp(lerp(edge?-.1:-.72,.36,pull),pole?-1:0,plant);
        T.legLZ=-.13*tuck; T.legRZ=.12*tuck;
        T.torsoX=.66*tuck+(pole?.3:0)*stand;
        T.headX=-.27*(1-stand); T.bodyY=-.12*tuck-(pole?.22:0)*stand;
        T.capeX=.22+.34*tuck; T.mouth=.18+.42*tuck;
        break;
      }
      default: air();
    }
    if (this._spinOnceT > 0) { this._spinOnceT -= dt; T.armLZ = -1.45; T.armRZ = 1.45; this.direct = { ...(this.direct || {}), spinY: TAU * ease(1 - this._spinOnceT / 0.35) }; }
    if (p.state === 'wallslide' || this.cur.spinY > 0.5) {} // spinY damps back after wall slide
    // overlay: throw
    if (this.throwT > 0) { const f = this.throwT / 0.25; T.armRX = this.throwDown ? -0.25 - 0.4*f : -1.6 - 0.6 * Math.sin(f * Math.PI); T.armRZ = 0.1; }
    // glide/airjump: wing flap amount
    if (st === 'glide') T.wingFlap = 0.6;
    if (st === 'glide' && this.backRec?.tool === 'glider') { T.armRX = -2.9; T.armRZ = 0.1; T.flipX = 0.5; T.headX = -0.4; }
    if(p.suit)modePose(T,p,this);
    if (!p.climb?.turn && st!=='climbUp' && st!=='climb') this._gearPose(dt, p);
  }
  // suits pose a few states of their own on either model (player/suitlook.js, suitMotion.js)
  suitPose(st, T, p, dt, h) { return (SUIT_STATES.has(st) || st === 'wallrun') && poseSuit(st, T, p, this, dt, h); }
  suitMode(T, p) { modePose(T, p, this); }
  _runPose(sp, dt) {
    if (this.lad) return this.lad.run(sp, dt);
    const T = this.tgt;
    const k = clamp(sp / 8.5, 0, 1.4);
    const prev = this.phase;
    this.phase += (2.2 + sp * 1.85) * dt;
    const s = Math.sin(this.phase), c = Math.cos(this.phase);
    const amp = 0.25 + 0.75 * Math.min(1, k);
    T.legLX = s * 1.0 * amp; T.legRX = -s * 1.0 * amp;
    T.armLX = -s * 1.1 * amp; T.armRX = s * 1.1 * amp;
    T.armLZ = -0.2 - 0.15 * k; T.armRZ = 0.2 + 0.15 * k;
    T.torsoX = 0.12 + 0.18 * Math.min(1, k); T.torsoZ = c * 0.06 * amp;
    T.headX = -0.1 * k; T.bodyY = Math.abs(c) * 0.09 * amp - 0.03;
    T.capeX = 0.3 + 0.6 * Math.min(1, k);
    T.mouth = 0.15 * k;
    // footfall dust at speed
    if (sp > 3.5 && Math.floor(prev / Math.PI) !== Math.floor(this.phase / Math.PI)) this._footstep(sp);
  }
  _footstep(sp) {
    const p = this._p; const g = p?.groundCollider; const f = g?.flags || g?.desc?.flags || {};
    if (f.ice || p?.waterSurface != null) return; // silent glide on ice; splashes are handled elsewhere
    this.stepSide ^= 1;
    const yaw = this.root.rotation.y, side = this.stepSide ? 0.16 : -0.16;
    _fp.set(this.root.position.x + Math.cos(yaw) * side, this.root.position.y + 0.04, this.root.position.z - Math.sin(yaw) * side);
    try { this.ctx.particles?.burst?.('dust', _fp, { count: sp > 7 ? 2 : 1, speed: 0.6 + sp * 0.06, size: 0.22 + sp * 0.012 }); } catch (e) {}
    try { this.ctx.audio?.play?.('land', { pos: _fp, volume: 0.05 + Math.min(0.05, sp * 0.005), pitch: 1.7 + this._rng() * 0.35 }); } catch (e) {}
  }
  _resetTrails() {
    this._trailDt = 0;
    this.trailInit = false;
    this.trailA = this.trailHistN = 0;
    this.swingTrailT = 9;
    if (this.trail) this.trail.visible = false;
    if (this.swingTrail) this.swingTrail.visible = false;
    if (this._samples) this._samples.count = 0;
    this.powerWear?.boots?.tail?.reset();
  }
  finishTrails(p, firstPerson = false) {
    const dt = this._trailDt;
    if (!dt) return;
    this._trailDt = 0;
    if (p.dead || p.hiddenExt || firstPerson || p.mounted?.hidePlayer) {
      this._resetTrails();
      return;
    }
    // Use the body Lad actually draws at, including curved gravity, step
    // smoothing and a lane-return blend. Never turn the old tail with him.
    const head = this._trailHead ??= new THREE.Vector3();
    head.set(0,.75*(p.scale || 1),0).applyQuaternion(this.root.quaternion).add(this.root.position);
    const prev = this._trailPrev ??= new THREE.Vector3();
    const limit = .85*(p.scale || 1) + dt*Math.max(25,(p.vel?.length?.() || 0)*1.6);
    if (this.trailInit && head.distanceToSquared(prev) > limit*limit) this._resetTrails();
    const zoom = this.powerWear?.boots; if (zoom?.on) { if (p.mounted) zoom.tail?.reset(); else zoom.streak(dt, Math.hypot(this._trailSpeed, p.vel?.y || 0)); }
    this._trailStep(dt,p,this._trailSpeed,head);
    this._swingTrailStep(dt, p);
    this.trailInit = true;
    prev.copy(head);
  }
  // Speed ribbon on long jumps, dives, cannon launches and fast flips.
  _trailStep(dt, p, sp, head) {
    const tr = this.trail; if (!tr) return;
    const on = (TRAIL_STATES.has(p.state) && sp > 6) || (!p.grounded && sp > 13 && !p.mounted); const red = !!this.powerWear?.boots?.tail?.showing; // one tail is enough
    this.trailA += ((on && !red ? 1 : 0) - this.trailA) * (1 - Math.exp(-dt / (on ? 0.05 : 0.18)));
    const n = TRAIL_N, hist = this.trailHist;
    if (this.trailA < 0.02) {
      tr.visible = false;
      if (this._samples) this._samples.count = 0;
      return;
    }
    // Keep the original 13/60 s tail at other frame rates too. A history
    // of 14 render frames alone used to stretch threefold at 20 Hz.
    const samples = this._samples ??= new RibbonSamples();
    samples.push(head,this.time,hist);
    tr.visible = true;
    const pos = tr.geometry.attributes.position.array, col = tr.geometry.attributes.color.array;
    const cam = this.ctx.camera?.camera?.position;
    for (let i = 0; i < n; i++) {
      const a = hist[i], b = hist[Math.min(n - 1, i + 1)], c0 = hist[Math.max(0, i - 1)];
      _td.subVectors(c0, b); if (_td.lengthSq() < 1e-8) _td.set(0, 0, 1);
      if (cam) _tv.subVectors(cam, a); else _tv.set(0, 1, 0);
      _tw.crossVectors(_td, _tv); if (_tw.lengthSq() < 1e-8) _tw.set(1, 0, 0);
      const k = 1 - i / (n - 1), w = 0.15 * (p.scale || 1) * (0.2 + 0.8 * k);
      _tw.normalize().multiplyScalar(w);
      pos[i * 6] = a.x + _tw.x; pos[i * 6 + 1] = a.y + _tw.y; pos[i * 6 + 2] = a.z + _tw.z;
      pos[i * 6 + 3] = a.x - _tw.x; pos[i * 6 + 4] = a.y - _tw.y; pos[i * 6 + 5] = a.z - _tw.z;
      const f = k * k * 0.75 * this.trailA * this.opacity;
      for (let j = 0; j < 6; j++) col[i * 6 + j] = f;
    }
    tr.geometry.attributes.position.needsUpdate = true; tr.geometry.attributes.color.needsUpdate = true;
    tr.geometry.computeBoundingSphere();
  }
  _buildTrail() {
    const n = TRAIL_N, g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6), 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 6), 3));
    const idx = []; for (let i = 0; i < n - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    g.setIndex(idx); this.geos.push(g);
    this.trailMat = new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: true });
    const m = new THREE.Mesh(g, this.trailMat); m.frustumCulled = false; m.renderOrder = 3; m.name = 'playerTrail'; m.visible = false;
    this.trail = m; this.trailA = 0; this.trailInit = false;
    this.trailHist = Array.from({ length: n }, () => new THREE.Vector3());
  }
  _apply(dt, p, sp) {
    const T = this.tgt, Cc = this.cur;
    const kf = 1 - Math.exp(-dt / 0.055);
    for (const key of JOINTS) {
      if (this.direct && key in this.direct) { Cc[key] = this.direct[key]; continue; }
      if (ANGLE_KEYS.has(key)) Cc[key] = wrapAngle(Cc[key]);
      const rate = key === 'flipX' || key === 'spinY' || key === 'flipZ' ? 1 - Math.exp(-dt / 0.07) : kf;
      Cc[key] += (T[key] - Cc[key]) * rate;
    }
    this.flipG.rotation.set(Cc.flipX, 0, Cc.flipZ);
    this.spinG.rotation.y = Cc.spinY;
    this.bodyG.position.y = -0.8 + Cc.bodyY;
    this.torso.rotation.set(Cc.torsoX, Cc.torsoY, Cc.torsoZ);
    this.head.rotation.set(Cc.headX, Cc.headY, 0);
    this.arms[0].rotation.set(Cc.armLX, 0, Cc.armLZ);
    this.arms[1].rotation.set(Cc.armRX, 0, Cc.armRZ);
    this.legs[0].rotation.set(Cc.legLX, 0, Cc.legLZ);
    this.legs[1].rotation.set(Cc.legRX, 0, Cc.legRZ);
    // breathing
    const br = p.state === 'idle' ? 1 + 0.025 * Math.sin(this.time * 2.6) : 1;
    this.torso.scale.set(1 / Math.sqrt(br), br, 1 / Math.sqrt(br));
    if (p.state === 'ledge' || p.state === 'climb' || this._rim) this._plantHands(dt, p);
    this.mouth.scale.y = 0.35 + clamp(Cc.mouth, 0, 1) * 0.9;
  }
  _plantHands(dt, p) {
    // The rendered shoulder moves with the squash, lean and grip height.
    // Keep the mittens round, reaching with the sleeves. Both the lip and
    // the model are in controller space here, including on wall fields.
    const L=p.ledge, over=p.state==='climb' && L?.path;
    const active=L?.col && (p.state==='ledge' || over);
    const weight=active ? (over ? 1-easeIO((over.f-.21)/.22) : ease((p.stateTime+dt)/.105)) : 0;
    const high=over ? over.high.pos : L?.to;
    const c=L?.col, s=p.scale||1, fx=Math.sin(p.yaw), fz=Math.cos(p.yaw);
    if(weight){
      this.torso.updateWorldMatrix(true,false);
      _rimInv.copy(this.torso.matrixWorld).invert();
    }
    this._rim=false;
    for(let j=0;j<2;j++){
      const sh=this.arms[j], mit=this.mittens[j], sleeve=this.sleeves[j];
      let reach=.3, rise=0, push=0;
      if(weight){
        const side=(j?1:-1)*.33*s, back=p.radius+.12+.073*s;
        const x=high.x-fx*back+fz*side,z=high.z-fz*back-fx*side;
        // Near a corner each hand seeks the actual end of the lip. The
        // centre line alone would leave the outside hand in open air.
        c.toLocal(x,z,_rimLocal);
        c.closestLocal(_rimLocal[0],_rimLocal[1],_rimEdge);
        const sampled=c.topLocal(_rimEdge[0],_rimEdge[1]);
        // Outside a tilted footprint its bounding box can contain empty
        // columns. Follow the moving lip itself there. The requested
        // point already includes the mitten's offset from the wall.
        _rimAim.set(x,high.y+.065*s,z);
        if(Math.abs(sampled-high.y)<.35*s){
          c.dirToWorld(_rimEdge[0],_rimEdge[1],_rimLocal);
          const ex=c.cx+_rimLocal[0],ez=c.cz+_rimLocal[1];
          const d=Math.hypot(x-ex,z-ez);
          if(d>1e-5)_rimAim.set(ex+(x-ex)*.073*s/d,sampled+.065*s,ez+(z-ez)*.073*s/d);
        }
        _rimAim.applyMatrix4(_rimInv);
        rise=.035*weight;push=.045*weight;
        _rimAim.x-=sh.position.x;_rimAim.y-=.42+rise;_rimAim.z-=push;
        const length=_rimAim.length();
        if(length>1e-5){
          const ax=Math.atan2(-_rimAim.z,-_rimAim.y),az=Math.asin(clamp(_rimAim.x/length,-1,1));
          sh.rotation.x+=wrapAngle(ax-sh.rotation.x)*weight;
          sh.rotation.z+=wrapAngle(az-sh.rotation.z)*weight;
          this.cur[j?'armRX':'armLX']=sh.rotation.x;
          this.cur[j?'armRZ':'armLZ']=sh.rotation.z;
          reach=lerp(.3,clamp(length,.25,.57),weight);
        }
      }else if(!active){
        // Let the sleeve recover over the first few frames of a drop.
        const fade=Math.max(0,1-dt/.04);
        if(Math.abs(mit.position.y+.3)>.002){
          reach=lerp(.3,-mit.position.y,fade);
          rise=(sh.position.y-.42)*fade;push=sh.position.z*fade;
        }
      }
      sh.position.y=.42+rise;sh.position.z=push;
      mit.position.y=-reach;
      sleeve.scale.y=(reach-.08)/.22;
      sleeve.position.y=.02-.12*sleeve.scale.y;
      this._rim ||= !!weight || reach!==.3;
    }
  }
  _secondary(dt, p, sp) {
    const t = this.time;
    // pom-pom spring: reacts to vertical velocity changes and turning
    const ay = (p.vel.y - (this._pvy ?? p.vel.y)) / dt; this._pvy = p.vel.y;
    const fx = -ay * 0.0004 + this.acc.z * 0, fz = this.yawRate * 0.02;
    this.pomV.x += (-(120 * this.pomP.x) - 8 * this.pomV.x + fx * 60) * dt;
    this.pomV.y += (-(120 * this.pomP.y) - 8 * this.pomV.y + fz * 4) * dt;
    this.pomP.x += this.pomV.x * dt; this.pomP.y += this.pomV.y * dt;
    this.pomP.x = clamp(this.pomP.x, -0.6, 0.6); this.pomP.y = clamp(this.pomP.y, -0.6, 0.6);
    this.pom.rotation.set(this.pomP.x - 0.08 * clamp(sp / 8, 0, 1), 0, this.pomP.y);
    // scarf tail flutters behind with speed / fall
    const fl = clamp(sp / 9 + Math.max(0, -p.vel.y) / 20, 0, 1.4);
    this.scarfTail.rotation.x = 0.15 + fl * 1.0 + Math.sin(t * (8 + fl * 10)) * (0.05 + 0.15 * fl);
    this.scarfTail.rotation.z = Math.sin(t * 6.3) * 0.08 * fl;
    (this.cloth || this.hem)?.update(dt, p, fl); // Lass's hair and skirt, or a skirt, a coat or a robe on Lad
    // cape
    if (this.cape.visible) {
      const cx = this.cur.capeX + fl * 0.3 + Math.sin(t * (6 + fl * 8)) * 0.06 * (0.5 + fl);
      this.cape.rotation.x = clamp(cx, -0.3, 1.5);
    }
    this.powerWear?.update(dt, p);
    // wings
    if (this.wings.visible) {
      const flapping = this.cur.wingFlap > 0.3 || !p.grounded;
      const amp = flapping ? 0.5 + this.cur.wingFlap * 0.4 : 0.12;
      const f = Math.sin(t * (flapping ? 16 : 3)) * amp;
      this.wingParts[0].rotation.set(0, -0.3 - f * 0.6, -0.2 - f);
      this.wingParts[1].rotation.set(0, 0.3 + f * 0.6, 0.2 + f);
    }
    // eyes: blink + glance
    this.blinkT -= dt;
    if (this.blinkT <= 0) { this.blinkDur = 0.12; this.blinkT = 1.8 + this._rng() * 3; }
    let ey = 1;
    if (this.blinkDur > 0) { this.blinkDur -= dt; ey = 0.12; }
    if (p.state === 'dead' || p.state === 'hurt' || p.state === 'bonk') ey = 0.25 + 0.2 * Math.sin(t * 25);
    if (this._sleep) ey = 0.12;
    if (p.state === 'poundLand' || p.state === 'pound' && p.poundPhase === 1) ey = 0.6;
    this.eyes.scale.y = ey;
    if (this._faces) updateSuccessorFace(this);
    const look = clamp(this.yawRate * 0.02, -0.03, 0.03);
    for (const pu of this.pupils) pu.position.x += ((pu.position.x > 0 ? 0.12 : -0.12) + look - pu.position.x) * 0.2;
    if (this.strokeT > 0) this.strokeT -= dt;
    if (this.throwT > 0) this.throwT -= dt;
    if (this.recoilT > 0) this.recoilT -= dt;
    if (this.reloadT > 0) this.reloadT -= dt;
    if (this.castT > 0) this.castT -= dt;
    if (this.kickT > 0) this.kickT -= dt;
    if (this.swingA) { this.swingA.t += dt; if (this.swingA.t >= this.swingA.dur) this.swingA = null; }
    // umbrella glider: opens over the head while gliding
    if (this.backObj && this.backRec?.tool === 'glider') {
      const open = p.state === 'glide';
      const want = open ? this.sockets.handR : this.sockets.back;
      if (this.backObj.parent !== want) {
        want.add(this.backObj);
        if (open) { this.backObj.scale.setScalar(1); this.backObj.rotation.set(Math.PI, 0, 0); this.backObj.position.set(0, -0.05, 0); }
        else { this.backObj.scale.setScalar(0.5); this.backObj.rotation.set(0, 0, 0.5); this.backObj.position.set(0, -0.25, -0.05); }
      }
    }
    // both hands full (carrying, climbing, or hanging from the umbrella): the weapon is put away until they are free, or it would stick through the load
    if (this.held) this.held.visible = !this.carryMode && !this.stowed && !(this.backRec?.tool === 'glider' && p.state === 'glide');
    if (this.backPeg) this.backPeg.visible = !!this.stowedWeapon?.visible;
  }
  _effects(dt, p) {
    // i-frame blink
    const blinking = !p.dead && p.iframes > 0 && !p.invincible && !p.cutsceneSafe;
    const hide = p.mounted && p.mounted.hidePlayer;
    // p.hiddenExt: an entity (cannon) hid us while holding us; leave its visibility choice alone
    if (!p.hiddenExt) { this.root.visible = !hide && !(blinking && Math.floor(this.time * 14) % 2 === 0); this._visSet = this.root.visible; }
    // starshine rainbow
    if (p.invincible || this.powerups.has('starshine')) {
      this._rainbow = true;
      const base = this.time * 2.5;
      let i = 0;
      for (const m of this.mats) { if (!m.emissive) continue; m.emissive.setHSL((base + i * 0.07) % 1, 1, 0.32); i++; }
      if (this._rng() < dt * 20) try { this.ctx.particles?.burst?.('sparkle', new THREE.Vector3(p.pos.x + (this._rng() - 0.5) * 0.8, p.pos.y + this._rng() * 1.6 * (p.scale || 1), p.pos.z + (this._rng() - 0.5) * 0.8), { count: 1, color: new THREE.Color().setHSL(this._rng(), 1, 0.6).getHex(), size: 0.2 }); } catch (e) {}
    } else if (this._rainbow) { for (const m of this.mats) m.emissive?.copy(m.userData.baseEmissive); this._rainbow = false; }
    // boots: little sparks when running with zoom boots
    if (this.powerups.has('boots') && !this.wornAs.boots && p.grounded && Math.hypot(p.vel.x, p.vel.z) > 9 && this._rng() < dt * 15) {
      try { this.ctx.particles?.burst?.('fire', p.pos, { count: 1, size: 0.18, speed: 0.6 }); } catch (e) {}
    }
    // death by lava: darken
    if (p.dead && (p.deathReason === 'lava' || p.deathReason === 'fire')) for (const m of this.mats) m.color.copy(m.userData.baseColor).multiplyScalar(0.35);
    else if (this._darkened !== false && !p.dead) { for (const m of this.mats) m.color.copy(m.userData.baseColor); }
    this._darkened = !!p.dead;
  }
  _shadow(p) {
    const sh = this.shadow;
    let g = null;
    try { g = this.ctx.world?.groundAt?.(p.pos.x, p.pos.z, p.pos.y + 0.3, 60); } catch (e) { g = null; }
    const water = p.waterSurface;
    let gy = g ? g.y : null;
    if (water != null && (gy == null || water > gy) && water <= p.pos.y + 0.5) gy = water;
    const under = p.state === 'swim' && (p.swimSub === 'under' || p.swimSub === 'blob');
    if (gy == null || under || (p.dead && p.deathReason === 'fall') || (p.mounted && p.mounted.hidePlayer) || p.hiddenExt) { sh.visible = false; return; }
    sh.visible = true;
    // feel.md 8.1: always drawn straight down, shrinks to 70 % radius at 10 m, never fades out (depth judgement aid)
    const h = Math.max(0, p.pos.y - gy);
    const f = clamp(h / 10, 0, 1);
    const s = (1 - 0.3 * f) * (p.scale || 1);
    sh.position.set(p.pos.x, gy + 0.025, p.pos.z);
    sh.scale.set(s, 1, s);
    const n = g?.normal;
    if (n && gy === g.y && n.y > 0.3) sh.quaternion.setFromUnitVectors(_UP, _n.set(n.x, n.y, n.z).normalize()); else sh.quaternion.identity();
    this.shadowMat.opacity = (0.55 - 0.1 * f) * this.opacity;
  }
  spinOnce() { this._spinOnceT = 0.35; }
  // F1 camera: occluded-hero silhouette (gfx/silhouette.js). The camera rig turns it on for the controlled hero only
  // (previews / NPC uses of PlayerModel stay plain). Ghost meshes follow every animation, held item and costume.
  enableSilhouette(on = true, o = {}) {
    if (on && !this.silhouette) this.silhouette = attachSilhouette(this.root, { ...o, include: { has: (m) => this.mats.includes(m) } });
    if (this.silhouette) this.silhouette.enabled = !!on;
    return this.silhouette || null;
  }

  dispose() {
    for (const h of MODEL_HOOKS) { try { h.dispose?.(this, this.ctx); } catch (e) {} }
    this._clearLookObjs(); this._resetSuitBits(); this._lash?.mesh.parent?.remove(this._lash.mesh); this._lash?.mesh.material.dispose();
    this.silhouette?.dispose(); this.silhouette = null;
    this.lad?.dispose(); this.powerWear?.dispose();
    this.root.parent?.remove(this.root);
    this.shadow.parent?.remove(this.shadow);
    this.trail?.parent?.remove(this.trail);
    this.swingTrail?.parent?.remove(this.swingTrail);
    this.swMat?.dispose();
    for (const g of this.geos) g.dispose();
    for (const m of this.mats) m.dispose();
    for (const t of this._faces || []) t.dispose();
    this.shadowMat.dispose();
    this.trailMat?.dispose();
  }
}
const _UP = new THREE.Vector3(0, 1, 0), _n = new THREE.Vector3();
const _fp = new THREE.Vector3(), _td = new THREE.Vector3(), _tv = new THREE.Vector3(), _tw = new THREE.Vector3();
// Reuse the recent path without allocating during a swing or jump. The
// oldest of 64 entries still covers the whole ribbon at 240 Hz.
class RibbonSamples {
  constructor() {
    this.pts = Array.from({length:64}, () => new THREE.Vector3());
    this.time = new Float64Array(this.pts.length);
    this.count = this.head = 0;
  }
  push(point, time, out) {
    const n=this.pts.length;
    this.head=(this.head+1)%n;
    this.pts[this.head].copy(point);
    this.time[this.head]=time;
    this.count=Math.min(n,this.count+1);
    let age=0, hi=this.head;
    for (let j=0;j<out.length;++j) {
      const t=time-j/60;
      let lo=(hi+n-1)%n;
      while (age+1<this.count && this.time[lo]>t) {
        hi=lo; lo=(hi+n-1)%n; age++;
      }
      if (age+1>=this.count) out[j].copy(this.pts[hi]);
      else {
        const f=(this.time[hi]-t)/Math.max(1e-9,this.time[hi]-this.time[lo]);
        out[j].lerpVectors(this.pts[hi],this.pts[lo],clamp(f,0,1));
      }
    }
  }
}
const TRAIL_N = 14;
const SW_N = 10;
const _white = new THREE.Color(0xffffff);
const lerp = (a, b, k) => a + (b - a) * k;
function D2(model, key, v) { model.direct = model.direct || {}; model.direct[key] = v; }
const TRAIL_STATES = new Set(['longjump', 'dive', 'launched', 'jump3', 'slide', 'rollout', 'flykick', 'burstkick']);

// ---------------------------------------------------------------- W7-09 hero look styles
// Builders get (B, g, L): B = mesh helpers (PlayerModel._B), g = group at the head centre (hats, faces; +Z = face, top of the
// head at y 0.345, radius 0.36) or at the back socket (backs; items extend to -Z), L = the merged colour table (C keys).
export const MODEL_HOOKS = new Set(); // {live(model, ctx) when a play world (re)starts around this model, dispose(model, ctx)}
const LOOK_KEYS = ['skin', 'shirt', 'shorts', 'hat', 'hatDark', 'pom', 'scarf', 'mitten', 'boot', 'hair', 'badge', 'hatStripe'];
const _cheekTint = new THREE.Color(0xff6a6a);
const GOLD = 0xffc61a, METAL = 0xb9c2cf, DARK = 0x2a2a3a, WHITE = 0xfffbf0, LEAF = 0x4fbf4a;
const EYES = [[0.07, 0.1], [0.13, 0.13], [0.19, 0.1], [0.13, 0.04], [0.13, -0.03]]; // points on his right eye, on the classic head (centre 0, radius 0.36)
const FACE = (x, y) => Math.sqrt(0.36 * 0.36 - x * x - y * y) * 0.94 + 0.01; // just in front of his skin there
const HAT_BUILD = {
  cap(B, g, L) {
    B.hemi(0.375, L.hat, g, 0, 0.02, -0.01, 1.02, 0.9, 1.02);
    const br = B.cyl(0.24, 0.24, 0.035, L.hatDark, g, 0, 0.07, 0.3); br.scale.set(1, 1, 0.85); br.rotation.x = 0.18;
    B.sph(0.05, L.pom, g, 0, 0.36, 0);
    B.box(0.12, 0.1, 0.02, L.pom, g, 0, 0.2, 0.36).rotation.x = -0.35;
  },
  space(B, g, L) {
    B.hemi(0.405, L.hat, g, 0, 0.0, -0.02, 1, 1.05, 1.02);
    B.tor(0.4, 0.04, L.hatDark, g, 0, 0.02, -0.02);
    const v = B.box(0.46, 0.1, 0.07, B.glow(0x6fe8ff), g, 0, 0.25, 0.33); v.rotation.x = -0.45;
    B.cyl(0.015, 0.015, 0.26, METAL, g, 0.2, 0.48, -0.08);
    B.sph(0.05, B.glow(L.pom), g, 0.2, 0.62, -0.08);
    for (const sx of [-1, 1]) B.cyl(0.08, 0.08, 0.06, L.hatDark, g, sx * 0.39, 0.02, 0).rotation.z = Math.PI / 2;
  },
  crown(B, g, L) {
    const c = L.pom === C.pom ? GOLD : L.pom;
    B.cyl(0.25, 0.27, 0.14, c, g, 0, 0.34, -0.02, 20);
    for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU; B.cone(0.06, 0.16, c, g, Math.sin(a) * 0.24, 0.48, Math.cos(a) * 0.24 - 0.02, 8); B.sph(0.035, B.glow(i % 2 ? 0xff3d6e : 0x4dc3ff), g, Math.sin(a) * 0.26, 0.34, Math.cos(a) * 0.26 - 0.02, 1, 1, 0.6, 8); }
    B.cyl(0.24, 0.24, 0.05, L.hat, g, 0, 0.42, -0.02, 20);
  },
  knight(B, g, L) {
    B.hemi(0.4, L.hat, g, 0, -0.03, -0.02, 1, 1.08, 1.02);
    B.tor(0.395, 0.035, L.hatDark, g, 0, 0.0, -0.02);
    B.box(0.06, 0.16, 0.05, L.hatDark, g, 0, 0.12, 0.39);
    B.tor(0.02, 0.012, L.hatDark, g, 0, 0.45, -0.02);
    const pl = B.group(g, 0, 0.42, -0.05); pl.rotation.x = -0.5;
    for (let i = 0; i < 5; i++) B.sph(0.09 - i * 0.008, L.pom, pl, 0, 0.06 + i * 0.03, -i * 0.09, 0.7, 1.1, 1.2, 10);
  },
  tricorn(B, g, L) {
    B.hemi(0.32, L.hat, g, 0, 0.2, -0.02, 1, 0.85, 1);
    const br = B.cyl(0.47, 0.47, 0.04, L.hat, g, 0, 0.21, -0.02, 3); br.rotation.y = Math.PI;
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU + Math.PI / 3, s = B.group(g, Math.sin(a) * 0.2, 0.26, Math.cos(a) * 0.2 - 0.02); s.rotation.y = a;
      const w = B.box(0.5, 0.12, 0.03, L.hatDark, s, 0, 0, 0.0); w.rotation.x = -0.6;
      B.box(0.5, 0.025, 0.035, L.pom, s, 0, 0.055, -0.03).rotation.x = -0.6;
    }
    B.sph(0.06, WHITE, g, 0, 0.3, 0.33, 1, 1, 0.5, 10);
  },
  cowboy(B, g, L) {
    const br = B.cyl(0.58, 0.58, 0.035, L.hat, g, 0, 0.21, -0.02, 24); br.scale.set(1, 1, 0.88);
    for (const sx of [-1, 1]) { const u = B.box(0.18, 0.03, 0.62, L.hat, g, sx * 0.5, 0.27, -0.02); u.rotation.z = sx * 0.7; }
    B.cyl(0.25, 0.3, 0.3, L.hat, g, 0, 0.37, -0.02, 18);
    B.box(0.06, 0.06, 0.5, L.hatDark, g, 0, 0.5, -0.02);
    B.cyl(0.305, 0.305, 0.07, L.hatDark, g, 0, 0.26, -0.02, 18);
    B.sph(0.04, B.glow(L.pom), g, 0, 0.26, 0.29, 1, 1, 0.5, 8);
  },
  witch(B, g, L) {
    const br = B.cyl(0.54, 0.54, 0.03, L.hat, g, 0, 0.2, -0.02, 24); br.rotation.x = -0.08;
    const c1 = B.group(g, 0, 0.21, -0.02); c1.rotation.x = -0.12;
    B.cone(0.3, 0.42, L.hat, c1, 0, 0.21, 0, 18);
    const c2 = B.group(c1, 0, 0.4, -0.02); c2.rotation.x = -0.6;
    B.cone(0.13, 0.32, L.hat, c2, 0, 0.14, 0, 12);
    B.cyl(0.29, 0.3, 0.06, L.pom, g, 0, 0.25, -0.02, 18);
    B.box(0.1, 0.1, 0.03, B.glow(L.hatStripe === C.hatStripe ? 0xffd23f : L.hatStripe), g, 0, 0.26, 0.28);
  },
  leafcrown(B, g, L) {
    B.tor(0.35, 0.035, L.hatDark, g, 0, 0.17, -0.02);
    for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU, s = B.group(g, Math.sin(a) * 0.35, 0.2, Math.cos(a) * 0.35 - 0.02); s.rotation.set(0, a, 0); const l = B.sph(0.09, i % 3 === 0 ? L.hat : LEAF, s, 0, 0.06, 0, 0.55, 1, 0.22, 8); l.rotation.x = -0.4; }
    for (const [x, c] of [[-0.18, L.pom], [0.12, 0xff7ab8]]) { B.sph(0.06, c, g, x, 0.25, 0.3, 1, 1, 0.6, 10); B.sph(0.025, 0xffe066, g, x, 0.25, 0.335, 1, 1, 1, 6); }
  },
  visor(B, g, L) {
    const b = B.tor(0.365, 0.045, L.hat, g, 0, 0.14, -0.01); b.rotation.x = Math.PI / 2 - 0.12;
    const v = B.cyl(0.24, 0.24, 0.03, L.hatDark, g, 0, 0.13, 0.36, 20); v.scale.set(1.15, 1, 0.7); v.rotation.x = 0.25;
    B.sph(0.04, L.pom, g, 0, 0.16, 0.37, 1, 1, 0.5, 8);
  },
  chef(B, g, L) {
    B.cyl(0.31, 0.3, 0.16, WHITE, g, 0, 0.28, -0.02, 20);
    B.sph(0.3, WHITE, g, 0, 0.5, -0.02, 1.1, 0.75, 1.1, 18);
    for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU; B.sph(0.14, WHITE, g, Math.sin(a) * 0.2, 0.52, Math.cos(a) * 0.2 - 0.02, 1, 0.9, 1, 10); }
    B.cyl(0.315, 0.315, 0.04, L.hat, g, 0, 0.23, -0.02, 20);
  },
  earmuffs(B, g, L) {
    const band = B.tor(0.39, 0.03, L.hatDark, g, 0, 0.0, 0, Math.PI); band.rotation.set(0, 0, 0);
    for (const sx of [-1, 1]) { B.sph(0.14, L.hat, g, sx * 0.38, 0.0, 0, 0.6, 1, 1, 14); B.sph(0.1, L.pom, g, sx * 0.42, 0.0, 0, 0.5, 0.9, 0.9, 10); }
  },
  paperboat(B, g, L) {
    const p = B.cone(0.44, 0.42, L.hat, g, 0, 0.44, -0.02, 4); p.rotation.y = Math.PI / 4; p.scale.set(1, 1, 0.32);
    B.box(0.7, 0.1, 0.24, L.hatDark, g, 0, 0.22, -0.02);
    B.box(0.06, 0.06, 0.02, B.glow(L.pom), g, 0, 0.3, 0.13);
  },
  headwrap(B, g, L) {
    B.hemi(0.385, L.hat, g, 0, 0.02, -0.02, 1.02, 1.0, 1.02);
    B.tor(0.37, 0.05, L.hatDark, g, 0, 0.1, -0.02); B.tor(0.32, 0.045, L.hat, g, 0, 0.26, -0.03);
    B.sph(0.06, B.glow(L.pom), g, 0, 0.18, 0.36, 1, 1.2, 0.5, 10);
    const t = B.box(0.12, 0.34, 0.04, L.hatDark, g, 0.08, -0.08, -0.36); t.rotation.x = 0.25;
  },
  horns(B, g, L) {
    B.hemi(0.395, L.hat, g, 0, -0.02, -0.03, 1.02, 1.05, 1.05);
    for (const sx of [-1, 1]) { const h = B.group(g, sx * 0.27, 0.28, -0.02); h.rotation.z = -sx * 0.6; B.cone(0.08, 0.26, L.pom, h, 0, 0.12, 0, 10); }
    for (let i = 0; i < 3; i++) B.cone(0.05, 0.12, L.hatDark, g, 0, 0.38 - i * 0.12, -0.2 - i * 0.12, 6).rotation.x = -0.7 - i * 0.3;
  },
  tophat(B, g, L) {
    const t = B.group(g, 0.04, 0.22, -0.02); t.rotation.z = -0.12;
    B.cyl(0.4, 0.4, 0.035, L.hat, t, 0, 0.03, 0, 22);
    B.cyl(0.24, 0.26, 0.4, L.hat, t, 0, 0.24, 0, 20);
    B.cyl(0.265, 0.265, 0.07, L.pom, t, 0, 0.1, 0, 20);
    B.sph(0.05, B.glow(L.hatStripe === C.hatStripe ? 0xff4d9a : L.hatStripe), t, 0.08, 0.12, 0.25, 1, 1, 0.5, 8);
  },
  aviator(B, g, L) {
    B.hemi(0.39, L.hat, g, 0, -0.03, -0.02, 1.02, 1.02, 1.04);
    for (const sx of [-1, 1]) { B.sph(0.12, L.hat, g, sx * 0.33, -0.12, 0.02, 0.45, 1.2, 0.9, 10); B.sph(0.09, L.hatDark, g, sx * 0.3, -0.27, 0.04, 0.5, 0.6, 0.8, 8); }
    B.tor(0.385, 0.025, L.hatDark, g, 0, 0.16, -0.02);
    for (const sx of [-1, 1]) { const r = B.tor(0.075, 0.022, L.pom, g, sx * 0.11, 0.26, 0.33); r.rotation.x = -0.35; B.sph(0.065, B.glow(0x9fe6ff), g, sx * 0.11, 0.26, 0.33, 1, 1, 0.4, 12); }
  },
  safari(B, g, L) {
    B.hemi(0.36, L.hat, g, 0, 0.12, -0.02, 1, 0.8, 1.05);
    B.cyl(0.52, 0.52, 0.03, L.hat, g, 0, 0.13, -0.02, 22).rotation.x = -0.06;
    B.cyl(0.365, 0.365, 0.06, L.hatDark, g, 0, 0.17, -0.02, 22);
    B.sph(0.04, L.pom, g, 0, 0.42, -0.02, 1, 0.6, 1, 8);
  },
  bandana(B, g, L) {
    const b = B.tor(0.37, 0.045, L.hat, g, 0, 0.13, -0.01); b.rotation.x = Math.PI / 2 - 0.1;
    for (const sx of [-1, 1]) { const t = B.box(0.07, 0.3, 0.03, L.hat, g, sx * 0.07, 0.0, -0.4); t.rotation.set(0.5, 0, sx * 0.3); }
    B.box(0.1, 0.07, 0.03, B.glow(L.pom), g, 0, 0.17, 0.36);
  },
};
const BACK_BUILD = {
  backpack(B, g, L) { B.box(0.42, 0.44, 0.22, L.hatDark, g, 0, -0.05, -0.08); B.box(0.34, 0.18, 0.06, L.hat, g, 0, -0.14, -0.21); B.sph(0.03, L.pom, g, 0, -0.06, -0.25, 1, 1, 0.6, 8); for (const sx of [-1, 1]) B.box(0.05, 0.4, 0.04, DARK, g, sx * 0.17, 0, 0.04); },
  jetpack(B, g, L) { B.box(0.36, 0.3, 0.14, METAL, g, 0, 0.0, -0.06); for (const sx of [-1, 1]) { B.cyl(0.1, 0.1, 0.46, L.hat, g, sx * 0.14, -0.04, -0.16); B.cone(0.09, 0.12, DARK, g, sx * 0.14, -0.32, -0.16).rotation.x = Math.PI; B.sph(0.06, B.glow(0xff9a2e), g, sx * 0.14, -0.38, -0.16, 1, 1, 1, 8); } },
  capelet(B, g, L) { const c = B.cone(0.42, 0.62, L.hat, g, 0, -0.18, -0.04, 18); c.scale.set(1, 1, 0.3); B.sph(0.06, L.pom, g, 0, 0.14, 0.12, 1, 1, 0.5, 10); },
  shell(B, g, L) { B.hemi(0.32, L.hat, g, 0, -0.05, -0.04, 1, 1.1, 0.6).rotation.x = -Math.PI / 2; for (let i = 0; i < 3; i++) B.sph(0.07, L.pom, g, (i - 1) * 0.15, -0.05 + (i % 2) * 0.12, -0.22, 1, 1, 0.4, 8); },
  quiver(B, g, L) { const q = B.group(g, 0, -0.04, -0.08); q.rotation.z = 0.45; B.cyl(0.09, 0.08, 0.5, L.hatDark, q, 0, 0, 0); for (let i = 0; i < 3; i++) { B.cyl(0.012, 0.012, 0.22, WHITE, q, (i - 1) * 0.04, 0.33, 0); B.cone(0.035, 0.08, L.pom, q, (i - 1) * 0.04, 0.46, 0, 6); } },
  kitewings(B, g, L) { for (const sx of [-1, 1]) { const w = B.cone(0.32, 0.55, L.hat, g, sx * 0.3, 0.05, -0.1, 4); w.rotation.set(0, Math.PI / 4, sx * 1.1); w.scale.set(1, 1, 0.08); } B.cyl(0.015, 0.015, 0.5, L.hatDark, g, 0, 0.05, -0.12).rotation.z = Math.PI / 2; },
  divetank(B, g, L) { for (const sx of [-1, 1]) { B.cyl(0.1, 0.1, 0.48, L.hat, g, sx * 0.11, -0.02, -0.12); B.sph(0.1, L.hat, g, sx * 0.11, 0.22, -0.12, 1, 0.7, 1, 10); } B.cyl(0.03, 0.03, 0.1, METAL, g, 0, 0.3, -0.12); B.tor(0.1, 0.02, L.pom, g, 0, 0.32, -0.04); },
  scroll(B, g, L) { const s = B.group(g, 0, 0, -0.1); s.rotation.z = -0.6; B.cyl(0.08, 0.08, 0.58, WHITE, s, 0, 0, 0); for (const y of [-0.31, 0.31]) B.cyl(0.04, 0.04, 0.06, L.hat, s, 0, y, 0); B.cyl(0.085, 0.085, 0.06, L.pom, s, 0, 0, 0); },
};
const FACE_BUILD = {
  specs(B, g, L) { for (const sx of [-1, 1]) { const r = B.tor(0.1, 0.015, L.hatDark, g, sx * 0.125, 0.02, 0.33); r.rotation.x = 0; } B.box(0.06, 0.015, 0.015, L.hatDark, g, 0, 0.04, 0.35); },
  mask(B, g, L) { const m = B.tor(0.352, 0.07, L.hatDark, g, 0, 0.03, 0); m.scale.set(1, 1, 0.75);
    if (B.paintedFace) for (const sx of [-1, 1]) { const e = B.sph(0.062, 0xffffff, g, sx * 0.13, 0.03, 0.385, 1, 1.1, 0.4, 14); e.rotation.y = sx * 0.3; B.sph(0.034, 0x1c1c24, g, sx * 0.128, 0.03, 0.402, 1, 1.25, 0.4, 12).rotation.y = sx * 0.3; } }, // the band hides painted eyes, so the mask has its own
  freckles(B, g, L) { for (const sx of [-1, 1]) for (const [x, y] of [[0.17, -0.06], [0.22, -0.04], [0.2, -0.1]]) B.sph(0.014, 0xb86a3a, g, sx * x, y, Math.sqrt(Math.max(0, 0.36 * 0.36 - x * x - y * y)) * 0.97, 1, 1, 0.4, 6); },
  mustache(B, g, L) { for (const sx of [-1, 1]) { const m = B.sph(0.07, L.hair, g, sx * 0.07, -0.12, 0.33, 1.4, 0.55, 0.6, 10); m.rotation.z = sx * 0.3; } },
  warpaint(B, g, L) { for (const sx of [-1, 1]) for (const y of [-0.05, -0.1]) { const s = B.box(0.12, 0.022, 0.02, L.pom, g, sx * 0.21, y, 0.275); s.rotation.y = sx * 0.62; } },
  blush(B, g, L) { for (const sx of [-1, 1]) B.sph(0.075, 0xff7a9a, g, sx * 0.21, -0.1, 0.275, 1, 0.65, 0.35, 10); },
};
// labels for pickers (Costume Workshop)
const LOW_HATS = new Set(['cap', 'space', 'knight', 'headwrap', 'horns', 'aviator', 'safari']);
const CLOSED_SUITS = new Set(['anchor', 'realm_knight', 'star_comet', 'star_moonwalk', 'pearl_diver', 'volt_circuit']); // a helmet all round her head: all her hair is inside it, because what hung out would lie on the outside of it
const HIGH_SUITS = new Set(['foldling', 'nimbus', 'fern_frond_glider', 'gloom_lamplighter', 'fold_crane', 'fold_popup', 'gulch_marshal']); // what these have on their heads sits on top of the hair
export const HAT_STYLES = [['beanie', 'Pom Beanie'], ['none', 'No hat'], ['cap', 'Ball Cap'], ['space', 'Star Helmet'], ['crown', 'Tiny Crown'], ['knight', 'Plumed Helm'],
  ['tricorn', 'Tricorn'], ['cowboy', 'Ten-Gallon'], ['witch', 'Pointy Hat'], ['leafcrown', 'Leaf Circlet'], ['visor', 'Sport Visor'], ['chef', 'Chef Toque'],
  ['earmuffs', 'Earmuffs'], ['paperboat', 'Paper Hat'], ['headwrap', 'Sun Wrap'], ['horns', 'Monster Hood'], ['tophat', 'Showman Topper'], ['aviator', 'Aviator Cap'],
  ['safari', 'Explorer Hat'], ['bandana', 'Headband']].map(([id, label]) => ({ id, label }));
export const BACK_STYLES = [['', 'Nothing'], ['backpack', 'Backpack'], ['jetpack', 'Toy Jetpack'], ['capelet', 'Capelet'], ['shell', 'Shell Pack'], ['quiver', 'Quiver'],
  ['kitewings', 'Kite Wings'], ['divetank', 'Dive Tanks'], ['scroll', 'Scroll Case']].map(([id, label]) => ({ id, label }));
export const FACE_STYLES = [['', 'Plain'], ['specs', 'Round Specs'], ['mask', 'Hero Mask'], ['freckles', 'Freckles'], ['mustache', 'Mustache'], ['warpaint', 'Face Paint'], ['blush', 'Rosy Cheeks']]
  .map(([id, label]) => ({ id, label }));
export const LOOK_DEFAULTS = { ...C };
