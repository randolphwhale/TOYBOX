// Stream D owns. Pooled particles. new Particles(scene): burst(kind, pos, opts), update(dt), clear(), dispose()
// kinds: leaves, dust, sparkle, splash, poof, fire, debris, star, confetti, smoke, ring
// opts: {count, color, speed, size, dir:[x,y,z] (bias direction), spread}
// Rendering: one InstancedMesh per shape (puff/glowPuff/cube/flake/star/ring/soft); particles shrink out instead of fading.
// W3: 'soft' = camera-facing additive glow sprites (billboarded in the vertex shader, bloom-free glow) added under fire,
//   sparkle, magic, shock; new kinds: glow, raindrop, snowpuff, lightning, wind (opts.dir = wind direction), steam.
import * as THREE from 'three';
import { gradientMap } from './materials.js';
import { HERO_ORDER } from './silhouette.js';

const CAP = 384;
const rand = (a, b) => a + Math.random() * (b - a);
const MAX_BURST = 120, FRAME_BUDGET = 500;
// ring temps for burst(): each value is copied into a particle right away (64 deep so one spawn's vel/spin/colour never collide)
const _tv = Array.from({ length: 64 }, () => new THREE.Vector3()), _tc = Array.from({ length: 64 }, () => new THREE.Color()); let _ti = 0, _ci = 0;
const tv = (x = 0, y = 0, z = 0) => _tv[(_ti = (_ti + 1) & 63)].set(x, y, z);
const tc = (hex) => { const c = _tc[(_ci = (_ci + 1) & 63)]; return hex == null ? c : hex.isColor ? c.copy(hex) : c.set(hex); };
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _c = new THREE.Color();

function starGeo() {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + (i * Math.PI) / 5; const r = i % 2 ? 0.45 : 1; i ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.3, bevelEnabled: false }); g.translate(0, 0, -0.15); g.scale(0.5, 0.5, 0.5); return g;
}

// one leaf: a pointed oval folded a little along its middle
function leafGeo() {
  const g = new THREE.BufferGeometry(), rim = [[0, 0.5], [0.2, 0.22], [0.23, -0.05], [0, -0.42]], pos = [];
  for (const s of [1, -1]) for (let i = 0; i < 3; i++) { const [ax, ay] = rim[i], [bx, by] = rim[i + 1]; for (const [x, y] of [[0, 0], [ax * s, ay], [bx * s, by]]) pos.push(x, y, Math.abs(x) * 0.5); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return g;
}

// additive radial sprite that always faces the camera (instance scale = sprite size)
function softMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    vertexShader: `varying vec2 vUv; varying vec3 vC;
      void main(){ vUv = uv; vC = vec3(1.0);
        #ifdef USE_INSTANCING_COLOR
          vC = instanceColor;
        #endif
        vec4 c = modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0); float s = length(instanceMatrix[0].xyz);
        c.xy += position.xy * s; gl_Position = projectionMatrix * c; }`,
    fragmentShader: `varying vec2 vUv; varying vec3 vC; void main(){ float d = length(vUv - 0.5) * 2.0; float a = 1.0 - smoothstep(0.0, 1.0, d); a = a * a; gl_FragColor = vec4(vC * a * 0.7, 1.0); }`,
  });
}
const PARTICLE_ALIAS = { slashArc: ['ring', 0xffffff], muzzle: ['fire', null], magic: ['sparkle', 0xc58cff], ice: ['sparkle', 0xbfeaff], shock: ['sparkle', 0x9fe8ff],
  leaf: ['confetti', 0x52d06a], ember: ['fire', 0xff7a2a], trail: ['sparkle', null] };
const SOFT_UNDER = { fire: [0xff9a3a, 2, 1.4], sparkle: [0xfff2b0, 1, 1.1], magic: [0xc58cff, 2, 1.5], shock: [0x9fe8ff, 2, 1.4], ice: [0xbfeaff, 1, 1.2], ember: [0xff7a2a, 1, 1], muzzle: [0xffd27a, 1, 1.2] };
export class Particles {
  constructor(scene) {
    this._free = []; this._frameN = 0; this._col = new THREE.Color();
    this.scene = scene; this.group = new THREE.Group(); this.group.name = 'particles'; scene?.add(this.group);
    const toon = (o = {}) => new THREE.MeshToonMaterial({ color: 0xffffff, gradientMap: gradientMap(), ...o });
    const glow = (o = {}) => new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false, ...o });
    this.pools = {
      puff: this.makePool(new THREE.IcosahedronGeometry(0.5, 1), toon()),
      glowPuff: this.makePool(new THREE.IcosahedronGeometry(0.5, 0), glow()),
      cube: this.makePool(new THREE.BoxGeometry(0.5, 0.5, 0.5), toon(), true),
      flake: this.makePool(new THREE.PlaneGeometry(0.5, 0.32), toon({ side: THREE.DoubleSide })),
      leaf: this.makePool(leafGeo(), toon({ side: THREE.DoubleSide })),
      star: this.makePool(starGeo(), glow()),
      soft: this.makePool(new THREE.PlaneGeometry(1, 1), softMaterial()),
      ring: this.makePool((() => { const g = new THREE.TorusGeometry(1, 0.06, 6, 40); g.rotateX(Math.PI / 2); return g; })(), glow({ transparent: true, opacity: 0.85, depthWrite: false })),
    };
  }
  makePool(geo, material, shadows = false) {
    const mesh = new THREE.InstancedMesh(geo, material, CAP);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.frustumCulled = false; mesh.castShadow = shadows; mesh.count = 0; mesh.visible = false;
    mesh.setColorAt(0, new THREE.Color(1, 1, 1));
    if (!material.transparent) mesh.renderOrder = HERO_ORDER + 1; // after Lad: a spark or a puff in front of him must not count as something hiding him (gfx/silhouette.js)
    this.group.add(mesh);
    return { mesh, list: [] };
  }
  spawn(pool, p) { const P = this.pools[pool]; if (P.list.length >= CAP) this._free.push(P.list.shift()); P.list.push(p); this._frameN++; return p; }
  // R3-C: particles are recycled (free list) and burst() builds its vel/spin/colour in ring temps that base() copies, so
  // steady-state bursts allocate nothing.
  base(pos, o) {
    const p = this._free.pop() || { pos: new THREE.Vector3(), vel: new THREE.Vector3(), rot: new THREE.Euler(), spin: new THREE.Vector3(), color: new THREE.Color() };
    p.pos.set(pos.x ?? pos[0] ?? 0, pos.y ?? pos[1] ?? 0, pos.z ?? pos[2] ?? 0); p.vel.set(0, 0, 0); p.spin.set(0, 0, 0); p.color.setRGB(1, 1, 1);
    p.rot.set(rand(0, 6), rand(0, 6), rand(0, 6)); p.life = 0; p.max = 1; p.size = 0.3; p.grow = 0; p.gravity = 0; p.drag = 0; p.flat = false; p.frame = null; p.floor = -Infinity; p.hold = undefined; p.twinkle = false;
    for (const k in o) { const v = o[k]; if (k === 'vel' || k === 'spin' || k === 'color') p[k].copy(v); else p[k] = v; }
    return p;
  }
  burst(kind, pos, opts = {}) {
    if (!pos) return;
    opts = opts || {};
    const sp = opts.speed ?? 1, sz = opts.size ?? 1;
    const color = opts.color != null ? this._col.set(opts.color) : null; // dedicated per-burst colour (not a ring temp)
    // R3-C budget: one call spawns at most 120; once a frame has spawned 500, further bursts are thinned to a third
    const n = (d) => { let c = Math.min(MAX_BURST, Math.max(1, Math.round(opts.count ?? d))); if (this._frameN > FRAME_BUDGET) c = Math.max(1, Math.ceil(c / 3)); return c; };
    const P = (o) => {
      const p=this.base(pos,o);
      if(opts.frame){
        p.frame=opts.frame;
        p.vel.applyQuaternion(p.frame);
        if(p.flat)p.pos.addScaledVector(_s.set(0,1,0).applyQuaternion(p.frame),.045);
      }
      return p;
    };
    const pick = (arr) => tc(arr[(Math.random() * arr.length) | 0]);
    const su = SOFT_UNDER[kind];
    if (su && !opts.noGlow) { const k = color || tc(su[0]); for (let i = 0; i < su[1]; i++) this.spawn('soft', P({ vel: tv(rand(-0.3, 0.3), rand(0.2, 0.8), rand(-0.3, 0.3)), max: rand(0.3, 0.5), size: su[2] * sz * rand(0.8, 1.2), grow: 0.6, drag: 3, hold: 0.3, color: tc().copy(k).multiplyScalar(0.7) })); }
    switch (kind) {
      case 'glow': for (let i = 0, c = n(1); i < c; i++) this.spawn('soft', P({ max: opts.life ?? 0.5, size: 2 * sz, grow: 0.5, hold: 0.2, color: color || tc(0xfff0b0) })); break;
      case 'raindrop': {
        this.spawn('ring', P({ max: 0.35, size: 0.12 * sz, grow: 3.2, flat: true, color: color || tc(0xd8ecff) }));
        for (let i = 0; i < 2; i++) { const a = Math.random() * 6.283; this.spawn('puff', P({ vel: tv(Math.cos(a) * 0.8, rand(1.5, 2.6), Math.sin(a) * 0.8), max: 0.3, size: 0.05 * sz, gravity: 14, color: color || tc(0xe6f4ff) })); }
        break;
      }
      case 'snowpuff': for (let i = 0, c = n(8); i < c; i++) { const a = Math.random() * 6.283; this.spawn('puff', P({ vel: tv(Math.cos(a) * 2 * sp, rand(0.5, 2) * sp, Math.sin(a) * 2 * sp), max: rand(0.5, 0.9), size: rand(0.18, 0.32) * sz, grow: 0.5, drag: 3, gravity: 2, color: color || pick([0xffffff, 0xf2f8ff, 0xe4f0ff]) })); } break;
      case 'steam': for (let i = 0, c = n(6); i < c; i++) this.spawn('puff', P({ vel: tv(rand(-0.4, 0.4), rand(1.5, 2.8) * sp, rand(-0.4, 0.4)), max: rand(0.9, 1.4), size: rand(0.2, 0.35) * sz, grow: 1.6, drag: 1, color: color || pick([0xf4f8ff, 0xe8eef6]) })); break;
      case 'lightning': {
        this.spawn('soft', P({ max: 0.35, size: 7 * sz, grow: 0.4, hold: 0.1, color: color || tc(0xbfe0ff) }));
        for (let i = 0, c = n(14); i < c; i++) { const v = tv(rand(-1, 1), rand(0.2, 1.2), rand(-1, 1)).normalize().multiplyScalar(rand(4, 9) * sp); this.spawn('star', P({ vel: v, max: rand(0.3, 0.6), size: rand(0.15, 0.3) * sz, drag: 2, gravity: 10, spin: tv(0, 0, rand(-10, 10)), color: pick([0xffffff, 0xbfe8ff, 0x8fd0ff]), twinkle: true })); }
        this.spawn('ring', P({ max: 0.5, size: 0.5 * sz, grow: 10, flat: true, color: tc(0xcfe8ff) }));
        break;
      }
      case 'wind': {
        const d = opts.dir || [1, 0, 0]; const dx = d.x ?? d[0] ?? 1, dz = d.z ?? d[2] ?? 0;
        for (let i = 0, c = n(3); i < c; i++) this.spawn('flake', P({ vel: tv(dx * rand(0.8, 1.3) * sp, rand(-0.3, 0.9), dz * rand(0.8, 1.3) * sp), max: rand(1.4, 2.4), size: rand(0.16, 0.28) * sz, drag: 0.2, gravity: 0.6, spin: tv(rand(-7, 7), rand(-7, 7), rand(-7, 7)), color: color || pick([0x6cc24a, 0x9ad04a, 0xe0b040, 0xd87a3a]), hold: 0.85 }));
        break;
      }
      case 'dust': for (let i = 0, c = n(8); i < c; i++) { const a = (i / c) * Math.PI * 2 + rand(-0.3, 0.3); this.spawn('puff', P({ vel: tv(Math.cos(a) * 3 * sp, rand(0.5, 1.6) * sp, Math.sin(a) * 3 * sp), max: rand(0.35, 0.6), size: rand(0.25, 0.4) * sz, grow: 0.6, drag: 5, color: color || pick([0xf3e6cf, 0xe8d6b8, 0xffffff]) })); } break;
      case 'sparkle': for (let i = 0, c = n(10); i < c; i++) { const v = tv(rand(-1, 1), rand(-0.2, 1), rand(-1, 1)).normalize().multiplyScalar(rand(2, 5) * sp); this.spawn('star', P({ vel: v, max: rand(0.4, 0.8), size: rand(0.18, 0.32) * sz, drag: 3, gravity: -1, spin: tv(0, 0, rand(-8, 8)), color: color || pick([0xfff6a0, 0xffffff, 0xffe066]), twinkle: true })); } break;
      case 'bubble': {
        for(let i=0,c=n(2);i<c;i++)this.spawn('puff',P({vel:tv(rand(-.22,.22),rand(.7,1.5),rand(-.22,.22)),max:rand(.35,.65),size:Math.min(.14,.55*sz),grow:.35,color:color||tc(0xd8f4ff)}));
        break;
      }
      case 'splash': {
        const force=Math.max(.24,Math.min(1,sp*.24));
        for (let i = 0, c = n(14); i < c; i++) { const a = Math.random() * Math.PI * 2, r = rand(.6, 2.2) * force; this.spawn('puff', P({ vel: tv(Math.cos(a) * r, rand(2.2, 5.4) * force, Math.sin(a) * r), max: rand(.22,.46), size: rand(.055,.125) * Math.min(1.5,sz), gravity: 19, color: color || pick([0xffffff, 0xbfe9ff, 0x8fd6ff]) })); }
        if(!opts.noRing)this.spawn('ring', P({ max: .4, size: .19 * Math.min(sz,1.5), grow: 3 * force, flat: true, color: color || tc(0xe8f8ff) }));
        break;
      }
      case 'poof': for (let i = 0, c = n(10); i < c; i++) { const v = tv(rand(-1, 1), rand(-0.3, 1), rand(-1, 1)).normalize().multiplyScalar(rand(2, 4) * sp); this.spawn('puff', P({ vel: v, max: rand(0.45, 0.7), size: rand(0.35, 0.6) * sz, grow: 0.8, drag: 5, gravity: -2, color: color || pick([0xffffff, 0xf2f2ff, 0xe6e9f5]) })); } break;
      case 'fire': for (let i = 0, c = n(10); i < c; i++) { this.spawn('glowPuff', P({ vel: tv(rand(-1, 1) * sp, rand(2, 4.5) * sp, rand(-1, 1) * sp), max: rand(0.3, 0.6), size: rand(0.2, 0.4) * sz, drag: 2, gravity: -3, spin: tv(rand(-4, 4), rand(-4, 4), 0), color: color || pick([0xffd23f, 0xff9a2e, 0xff5a1f, 0xfff0a0]) })); } break;
      case 'debris': for (let i = 0, c = n(8); i < c; i++) { const v = tv(rand(-1, 1), rand(0.6, 1.5), rand(-1, 1)).multiplyScalar(rand(3, 6) * sp); const k = color ? tc().copy(color).multiplyScalar(rand(0.8, 1.1)) : pick([0xd8743a, 0xc4602c, 0xe88a50]); this.spawn('cube', P({ vel: v, max: rand(0.8, 1.2), size: rand(0.25, 0.45) * sz, gravity: 30, spin: tv(rand(-10, 10), rand(-10, 10), rand(-10, 10)), color: k, hold: 0.75 })); } break;
      case 'star': for (let i = 0, c = n(6); i < c; i++) { const a = (i / c) * Math.PI * 2; this.spawn('star', P({ vel: tv(Math.cos(a) * 4 * sp, rand(3, 6) * sp, Math.sin(a) * 4 * sp), max: rand(0.6, 0.9), size: rand(0.35, 0.5) * sz, gravity: 12, drag: 1, spin: tv(0, rand(-6, 6), rand(-6, 6)), color: color || pick([0xffd23f, 0xffe680]) })); } break;
      case 'confetti': for (let i = 0, c = n(30); i < c; i++) { const v = tv(rand(-1, 1), rand(1, 2.2), rand(-1, 1)).multiplyScalar(rand(2.5, 5) * sp); this.spawn('flake', P({ vel: v, max: rand(1.2, 2), size: rand(0.3, 0.45) * sz, gravity: 9, drag: 2.5, spin: tv(rand(-9, 9), rand(-9, 9), rand(-9, 9)), color: color || pick([0xff4d4d, 0xffd23f, 0x52d06a, 0x4d8dff, 0xff7ab8, 0x9b6bff, 0x2ec4b6]), hold: 0.8 })); } break;
      case 'leaves': for (let i = 0, c = n(7); i < c; i++) { const a = Math.random() * 6.283, k = tc().copy(color || tc(0x66d04c)).multiplyScalar(rand(0.7, 1.15)); this.spawn('leaf', P({ vel: tv(Math.cos(a) * rand(0.8, 2.2) * sp, rand(0.6, 2.4) * sp, Math.sin(a) * rand(0.8, 2.2) * sp), max: rand(0.9, 1.5), size: rand(0.3, 0.44) * sz, gravity: 4.5, drag: 1.9, hold: 0.75, spin: tv(rand(-4, 4), rand(-3, 3), rand(-5, 5)), color: k })); } break;
      case 'smoke': for (let i = 0, c = n(8); i < c; i++) { this.spawn('puff', P({ vel: tv(rand(-0.8, 0.8) * sp, rand(1.2, 2.5) * sp, rand(-0.8, 0.8) * sp), max: rand(0.8, 1.3), size: rand(0.3, 0.5) * sz, grow: 1.2, drag: 1.5, color: color || pick([0x8a8f99, 0x9aa0aa, 0x70757f]) })); } break;
      case 'ring': this.spawn('ring', P({ max: opts.life ?? 0.45, size: 0.3 * sz, grow: 9 * sp, flat: true, color: color || tc(0xffffff) })); break;
      default: {
        // PLAN2 kinds without a dedicated effect yet: map to a similar one (unknown kinds -> sparkle). Never throws.
        const a = PARTICLE_ALIAS[kind];
        if (a) this.burst(a[0], pos, a[1] && opts.color == null ? { ...opts, color: a[1], noGlow: !!su } : su ? { ...opts, noGlow: true } : opts);
        else if (kind !== 'sparkle') this.burst('sparkle', pos, opts);
      }
    }
  }
  update(dt) {
    if (!(dt > 0)) dt = 0;
    this._frameN = 0;
    const soft = this.pools.soft;
    for (const P of Object.values(this.pools)) {
      if (!P.list.length && P.mesh.count === 0) { P.mesh.visible = false; continue; }
      const list = P.list; let w = 0;
      for (let i = 0; i < list.length; i++) {
        const p = list[i]; p.life += dt; if (p.life >= p.max) { this._free.push(p); continue; }
        if(p.frame&&p.gravity)p.vel.addScaledVector(_s.set(0,1,0).applyQuaternion(p.frame),-p.gravity*dt);else p.vel.y -= p.gravity * dt; if (p.drag) p.vel.multiplyScalar(Math.exp(-p.drag * dt));
        p.pos.addScaledVector(p.vel, dt);
        p.rot.x += p.spin.x * dt; p.rot.y += p.spin.y * dt; p.rot.z += p.spin.z * dt;
        list[w++] = p;
      }
      list.length = w;
      const mesh = P.mesh;
      for (let i = 0; i < w; i++) {
        const p = list[i]; const t = p.life / p.max;
        let s = p.size * (1 + p.grow * t);
        const hold = p.hold ?? 0.55;
        const pop = Math.min(1, p.life / 0.06);
        s *= pop * (t < hold ? 1 : Math.max(0, 1 - (t - hold) / (1 - hold)));
        if (p.twinkle) s *= 0.75 + 0.25 * Math.sin(p.life * 30);
        if (p.flat) { if(p.frame)_q.copy(p.frame);else _q.identity(); _s.set(s, 1, s); }
        else if (P === soft) { _q.identity(); _s.set(s, s, s); }
        else { _q.setFromEuler(_e.set(p.rot.x, p.rot.y, p.rot.z)); _s.set(s, s, s); if (P === this.pools.puff || P === this.pools.glowPuff) _s.multiplyScalar(2); }
        _m.compose(p.pos, _q, _s); mesh.setMatrixAt(i, _m); mesh.setColorAt(i, p.color);
      }
      mesh.count = w; mesh.visible = w > 0; mesh.instanceMatrix.needsUpdate = true; // R3-C: idle pools skip the render list (and shadow pass)
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }
  clear() { for (const P of Object.values(this.pools)) { for (const p of P.list) this._free.push(p); P.list.length = 0; P.mesh.count = 0; } }
  dispose() { this.clear(); this.scene?.remove(this.group); for (const P of Object.values(this.pools)) { P.mesh.geometry.dispose(); P.mesh.material.dispose(); P.mesh.dispose?.(); } }
}

// =====================================================================================================================
// V1-11: always-on soft blob shadows + the actor shadow-casting policy.
//   createBlobShadows(ctx, {max = 192, range = 70}) -> system { update(), frameUpdate(dt), dispose(), count, policyApplied }
//   World registers it as a 'post' system (frameUpdate runs once per render frame, after the camera).
// Every living, visible actor (enemies, NPCs, critters, mounts, pals, bosses: entity.isActor; opt out with
// entity.noBlobShadow, opt in a non-actor with entity.blobShadow = radius) gets a soft round contact shadow on the ground
// below it, sized from its body radius and scale, shrinking and fading with height (readable jump / flyer depth at any sun
// angle, also at night and under overcast skies where the sun shadow is faint). One InstancedMesh, one draw call, ground
// found with ctx.world.groundAt (aligned to the ground normal; re-queried only when the actor moved, or every ~12 frames).
// Policy: small actors (height <= 2.6 m, radius <= 1.2 m, not bosses / mounts) stop casting shadow-map shadows: the blob
// replaces them (the classic platformer read, and it halves their cost: no shadow-pass draw). Level settings:
// blobShadows:false disables the blobs (and the policy); actorShadows:'map' keeps map shadows on every actor.
// softShadowTexture(): shared 64x64 RGBA radial falloff (black, alpha) for any disc shadow (the hero's disc uses it too).
// =====================================================================================================================
let _softTex = null;
export function softShadowTexture() {
  if (_softTex) return _softTex;
  const N = 64, d = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = (x + 0.5) / N * 2 - 1, v = (y + 0.5) / N * 2 - 1, r = Math.sqrt(u * u + v * v);
    const t = Math.min(1, Math.max(0, (1 - r) / 0.8)); const a = t * t * (3 - 2 * t); // smooth core, feathered rim
    d[(y * N + x) * 4 + 3] = Math.round(255 * a);
  }
  _softTex = new THREE.DataTexture(d, N, N, THREE.RGBAFormat); _softTex.magFilter = THREE.LinearFilter; _softTex.minFilter = THREE.LinearFilter; _softTex.needsUpdate = true;
  return _softTex;
}
const BLOB_VS = `attribute float aAlpha; varying float vA; varying vec2 vUv;
  #include <fog_pars_vertex>
  void main() { vUv = uv; vA = aAlpha; vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
  }`;
const BLOB_FS = `uniform float uOpacity; varying float vA; varying vec2 vUv;
  #include <fog_pars_fragment>
  void main() { float r = length(vUv - 0.5) * 2.0; float a = 1.0 - smoothstep(0.2, 1.0, r); a *= a * (3.0 - 2.0 * a);
    gl_FragColor = vec4(0.0, 0.0, 0.0, a * vA * uOpacity);
  #ifdef USE_FOG
    #ifdef FOG_EXP2
      float fogFactor = 1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
    #else
      float fogFactor = smoothstep(fogNear, fogFar, vFogDepth);
    #endif
    gl_FragColor.a *= 1.0 - fogFactor;
  #endif
  }`;
const _bm = new THREE.Matrix4(), _bq = new THREE.Quaternion(), _bs = new THREE.Vector3(), _bp = new THREE.Vector3(), _bn = new THREE.Vector3(), _bup = new THREE.Vector3(0, 1, 0);
const isProjE = (e) => !!e.isProjectile || (typeof e.part?.type === 'string' && e.part.type.startsWith('proj_'));
function heightOf(e) { if(Number.isFinite(e.body?.height))return e.body.height; const b = e.body; const h = b?.height ?? e.height ?? (Array.isArray(e.def?.size) ? +e.def.size[1] : 1); return (Number.isFinite(h) ? h : 1) * (e.scale?.y || 1); }
export function radiusOf(e) { if(Number.isFinite(e.body?.radius))return e.body.radius; const b = e.body; let r = b?.radius ?? e.radius; if (!Number.isFinite(r)) { const s = e.def?.size; r = Array.isArray(s) ? 0.5 * Math.max(+s[0] || 1, +s[2] || 1) : 0.5; } return r * Math.max(e.scale?.x || 1, e.scale?.z || 1); }
// The hero's own disc is dropped straight down (PlayerModel). In a kart whose wheels are on something, down is what the kart stands on: on a loop,
// a corkscrew or a wall the disc would otherwise land on whatever road or ground happens to lie below. In the air it still shows where he comes down.
const _rn = new THREE.Vector3();
export function rideShadow(p) {
  const kb = p?.mounted?.kb, sh = p?.model?.shadow; if (!kb?.up || !sh || kb.airborne || kb.mode !== 'track' && kb.mode !== 'free') return;
  sh.visible = !(p.mounted.hidePlayer || p.hiddenExt || p.dead); if (!sh.visible) return;
  const f = p.gravityFrame, n = _rn.copy(kb.up).normalize(), s = p.scale || 1; sh.position.copy(p.pos).addScaledVector(n, 0.025 - (p.pos.x - kb.pos.x) * n.x - (p.pos.y - kb.pos.y) * n.y - (p.pos.z - kb.pos.z) * n.z);
  sh.scale.set(s, 1, s); sh.quaternion.setFromUnitVectors(_bup, n); if (p.model.shadowMat) p.model.shadowMat.opacity = 0.55 * (p.model.opacity ?? 1);
  if (f) { sh.position.applyQuaternion(f.q); sh.quaternion.premultiply(f.q); } if (p._laneOffset) sh.position.add(p._laneOffset);
}
export function createBlobShadows(ctx, o = {}) {
  const st = ctx?.settings || {};
  const sys = { name: 'blobShadows', count: 0, policyApplied: 0, update() {}, frameUpdate() {}, dispose() {} };
  if (st.blobShadows === false || !ctx?.root) { sys.frameUpdate = () => rideShadow(ctx?.player); return sys; }
  const MAX = o.max ?? 192, RANGE = o.range ?? 70;
  const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2); geo.userData.shared = false;
  const mat = new THREE.ShaderMaterial({ uniforms: { uOpacity: { value: 1 }, ...THREE.UniformsLib.fog }, vertexShader: BLOB_VS, fragmentShader: BLOB_FS, transparent: true, depthWrite: false, fog: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  const mesh = new THREE.InstancedMesh(geo, mat, MAX); mesh.name = 'blob-shadows'; mesh.frustumCulled = false; mesh.renderOrder = 1; mesh.castShadow = false; mesh.receiveShadow = false;
  mesh.userData.noBatch = true; mesh.raycast = () => {}; mesh.count = 0;
  const alpha = new THREE.InstancedBufferAttribute(new Float32Array(MAX), 1); alpha.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('aAlpha', alpha);
  ctx.root.add(mesh);
  // ---- shadow-casting policy (applied when an entity joins, before the actor batcher plans it)
  const mapAll = st.actorShadows === 'map';
  const policy = (e) => {
    if (e?.part?.props?.$look?.shadow==="on" || mapAll || !e?.isActor || e === ctx.player || e._blobPolicy || e.noBlobShadow || isProjE(e)) return;
    e._blobPolicy = true;
    if (e.isBoss || e.def?.boss || e.boss || e.mountable || heightOf(e) > 2.6 || radiusOf(e) > 1.2) return;
    e.object3D?.traverse?.((m) => { if (m.isMesh && m.castShadow) { m.castShadow = false; sys.policyApplied++; } });
  };
  const offSpawn = ctx.events?.on?.('entitySpawned', policy);
  for (const e of ctx.entities || []) policy(e);
  // soften the hero's own disc (PlayerModel keeps placing it; docs/HOOKS3.md asks it to use softShadowTexture natively)
  const softHero = () => { const m = ctx.player?.model?.shadowMat; if (m && !m.map) { m.map = softShadowTexture(); m.opacity = Math.min(1, m.opacity * 1.25); m.needsUpdate = true; } };
  let frame = 0;
  const live = [];
  sys.frameUpdate = () => {
    frame++;
    if (frame < 3) softHero();
    rideShadow(ctx.player);
    const P = ctx.player?.pos, cam = ctx.camera?.camera?.position || ctx.camera?.cam?.position || null;
    const focus = P || cam; if (!focus) { mesh.count = 0; return; }
    live.length = 0;
    // Non-actor opt-ins are live entities too. Static terrain cannot cast a blob.
    const L = ctx.worldRef?._liveEntities?.() || ctx.entities;
    for (let i = 0; i < L.length; i++) {
      const e = L[i];
      if(e.part?.props?.$look?.shadow==="off")continue;
      if (!(e.isActor || e.blobShadow > 0) || e === ctx.player || e.noBlobShadow || e.alive === false || e.inactive || e._act === 2 || !e.pos) continue;
      if (e.dying && e.dying.style !== 'squash') continue;
      const o3 = e.object3D; if (!o3 || !o3.visible || !o3.parent || isProjE(e)) continue;
      const dx = e.pos.x - focus.x, dz = e.pos.z - focus.z, d2 = dx * dx + dz * dz; if (d2 > RANGE * RANGE) continue;
      e._blobD2 = d2; live.push(e);
    }
    if (live.length > MAX) live.sort((a, b) => a._blobD2 - b._blobD2);
    let n = 0; const w = ctx.world, A = alpha.array;
    for (let i = 0; i < live.length && n < MAX; i++) {
      const e = live[i], f=e.gravityFrame, p=f?e.pos.clone().applyQuaternion(f.inv):e.pos;
      if(f||e._hadGravity)e._blobF=null;
      e._hadGravity=!!f;
      // ground below: re-queried when the actor moved (> 0.15 m across, > 0.4 m up / down) or every 12 frames (moving floors)
      if (e._blobF == null || frame - e._blobF >= 12 + (i & 3) || Math.abs(p.x - e._blobX) + Math.abs(p.z - e._blobZ) > 0.15 || Math.abs(p.y - e._blobY) > 0.4) {
        let g = null; try { g = (f?.space.col||w).groundAt(p.x, p.z, p.y + 0.3, 30, { ignore: e }); } catch (err) { g = null; }
        e._blobF = frame; e._blobX = p.x; e._blobZ = p.z; e._blobY = p.y; e._blobG = g ? g.y : null;
        if (g?.normal && g.normal.y > 0.35) { (e._blobN || (e._blobN = new THREE.Vector3())).copy(g.normal); } else if (e._blobN) e._blobN.set(0, 1, 0);
      }
      const gy = e._blobG; if (gy == null) continue;
      const h = p.y - gy; if (h < -0.5 || h > 25) continue;
      const k = Math.min(1, Math.max(0, h / 10));
      const r = Math.max(0.3, (e.blobShadow > 0 ? e.blobShadow : radiusOf(e) * 1.25)) * (1 - 0.45 * k) * (e.dying ? Math.max(0, 1 - e.dying.t / 0.4) : 1);
      const a = 0.5 * (1 - 0.65 * k);
      _bp.set(p.x, gy + 0.03, p.z);
      if (e._blobN && e._blobN.y < 0.999) _bq.setFromUnitVectors(_bup, _bn.copy(e._blobN)); else _bq.identity();
      if(f){_bp.applyQuaternion(f.q);_bq.premultiply(f.q)}
      _bs.set(r * 2, 1, r * 2);
      mesh.setMatrixAt(n, _bm.compose(_bp, _bq, _bs)); A[n] = a; n++;
    }
    mesh.count = n; sys.count = n;
    if (n) { mesh.instanceMatrix.needsUpdate = true; alpha.needsUpdate = true; }
  };
  sys.dispose = () => { try { offSpawn?.(); } catch (e) {} mesh.parent?.remove(mesh); geo.dispose(); mat.dispose(); mesh.dispose?.(); };
  return sys;
}
