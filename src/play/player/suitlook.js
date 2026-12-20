// W3-10 Suit looks and poses for PlayerModel. Each suit is a whole-body costume overlay (a look layer above the hero, costume
// and outfit layers: colours + hat + back + extra pieces on the arms, hands, legs and boots), an idle flourish and poses for
// the suit-owned states. PlayerModel calls:
//   suitLayer(id) -> layer {colors, hat(B, g, L), back(B, g, L), face, scarf, extras(B, model, L) -> fx {update(dt, p, model)}}
//   poseSuit(state, T, p, model, dt, h) -> true when it posed the state (h = {air, tuck})
//   suitFxStep(model, p, dt): shared per-frame effects (lash line, burrow mound, spark ball, bubble, shade, trail)
import * as THREE from 'three';
import { SUITS } from './suits.js';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const ease = (x) => 1 - Math.pow(1 - clamp(x, 0, 1), 3);

// small builders on top of the model's look builder B (sph, hemi, box, cyl, cone, tor, group, mesh, glow)
const coil = (B, hex, par, x, y, z, r = 0.08, turns = 4, pitch = 0.05, t = 0.018) => { const g = B.group(par, x, y, z); for (let i = 0; i < turns; i++) B.tor(r, t, hex, g, 0, i * pitch, 0); return g; };
const fin = (B, hex, par, w, h, x, y, z, ry = 0, glow = false) => { const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(0, h); s.lineTo(w / 2, 0); s.closePath(); const m = B.mesh(new THREE.ShapeGeometry(s), glow ? B.glow(hex) : hex, par, x, y, z); m.material = m.material.clone?.() || m.material; m.material.side = THREE.DoubleSide; m.rotation.y = ry; return m; };
const eyeBall = (B, par, x, y, z, r, iris = 0x15152a) => { const g = B.group(par, x, y, z); B.sph(r, 0xffffff, g, 0, 0, 0); B.sph(r * 0.5, iris, g, 0, 0, r * 0.62); return g; };

// ------------------------------------------------------------------ the 24 looks
// Connected tubing compresses from its mounting point as the shoes bottom out.
function helix(B,parent,radius,height,turns,gauge,color){
  const path=[];
  for(let i=0;i<=turns*12;i++){
    const a=TAU*i/12;
    path.push(new THREE.Vector3(radius*Math.cos(a),height*i/(turns*12),radius*Math.sin(a)));
  }
  return B.mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(path),turns*14,gauge,6,false),color,parent);
}
import {townLooks,suitDetail} from './suitMotion.js';
const LOOKS = {
  ...townLooks,
  springtail: {
    colors: { shirt: 0x84df57, shorts: 0x164754, hat: 0x84df57, hatDark: 0x126155, pom: 0xffcd39, scarf: 0xff802e, mitten: 0xffdb52, boot: 0x164754, badge: 0xffcd39 },
    hat(B,g,L) {
      B.hemi(.39,L.hat,g,0,.02,0,1,.95,1);
      B.tor(.37,.05,L.hatDark,g,0,.06,0);
      B.tor(.375,.019,L.pom,g,0,.109,0);
      for(const sx of [-1,1]){
        const a=B.group(g,sx*.16,.34,0);a.name='feel'+sx;a.rotation.z=-sx*.36;
        B.cyl(.065,.08,.075,L.hatDark,a,0,0,0);
        helix(B,a,.044,.28,4,.014,L.pom);
        B.sph(.078,L.scarf,a,0,.29,0);B.sph(.03,0xfff9da,a,-.026,.32,.055);
      }
    },
    back(B,g,L){
      B.sph(.237,L.hatDark,g,0,-.16,-.07,1,.97,.48);
      const band=B.tor(.186,.024,L.pom,g,0,-.16,-.136);band.rotation.x=0;
      for(let i=0;i<3;i++){
        const light=B.sph(.033,B.glow(0xffed63),g,(i-1)*.089,-.071,-.181);light.name='coilTier'+i;
      }
      const tail=B.group(g,0,-.22,-.15); tail.name='springTail';
      helix(B,tail,.085,.39,5,.022,L.pom);
      B.sph(.103,L.scarf,tail,0,.4,0);
      B.tor(.098,.014,L.pom,tail,0,.4,0);
    },
    extras(B,m,L) {
      const shoes=m.boots.map(b=>{
        const socket=B.group(b,0,-.08,0);
        socket.rotation.z=Math.PI;
        B.cyl(.157,.151,.049,L.pom,socket,0,0,0);
        const wire=helix(B,socket,.108,.24,3,.026,L.pom);
        const pad=B.cyl(.151,.145,.059,L.hatDark,socket,0,.24,0);
        B.tor(.14,.014,L.scarf,pad,0,.024,0);
        return {wire,pad};
      });
      let ext=0,tail=0;
      return {update(dt,p,model){
        const data=p.suit?.data, vy=p.vel?.y||0;
        const aim=p.grounded||p.mounted||p.state==='swim'?0:clamp(.77+vy*.045,.25,1.18);
        const gain=1-Math.exp(-23*dt);
        ext+= (aim-ext)*gain;
        tail+= (clamp(-vy*.039,-.58,.65)-tail)*gain;
        for(const {wire,pad} of shoes){
          wire.scale.y=.08+ext;
          pad.position.y=wire.scale.y*.24;
        }
        const parts=model._suitObjs;
        for(const sx of [-1,1]){
          const a=parts['feel'+sx]; if(!a)continue;
          a.rotation.z=-sx*(.38+tail*.33);
          a.rotation.x=-.16-.035*(p.hSpeed||0)+tail*.32;
          a.scale.y=.65+ext*.42;
        }
        if(parts.springTail){
          parts.springTail.scale.y=.60+ext*.53;
          parts.springTail.rotation.x=-1.72-tail*.88;
          parts.springTail.rotation.z=Math.sin(p.time*7)*.08;
        }
        for(let i=0;i<3;i++){
          const light=parts['coilTier'+i];
          if(light)light.scale.setScalar(i<(data?.tier||0)?1.16:.39);
        }
      }};
    },
  },
  gecko: {
    colors: { shirt: 0x3ccf8e, shorts: 0x2a8a5c, hat: 0x3ccf8e, hatDark: 0x2a8a5c, pom: 0xff9a3c, scarf: 0xff9a3c, mitten: 0x8ef0b8, boot: 0x2a8a5c, badge: 0xff9a3c },
    scarf: false,
    hat(B, g, L) { B.hemi(0.4, L.hat, g, 0, 0, -0.02, 1, 0.9, 1.08); for (const sx of [-1, 1]) eyeBall(B, g, sx * 0.17, 0.3, 0.12, 0.1, 0x8a4a1a); for (const [x, z] of [[0.2, -0.2], [-0.15, -0.28], [0, -0.05]]) B.sph(0.05, L.pom, g, x, 0.33, z, 1, 0.4, 1); },
    back(B, g, L) { let par = B.group(g, 0, -0.42, 0); for (let i = 0; i < 6; i++) { const r = 0.12 - i * 0.015; B.sph(r, i % 2 ? L.pom : L.shirt, par, 0, 0, 0); par = B.group(par, 0, -0.02, -r * 1.5); par.rotation.x = 0.25; } },
    extras(B, m, L) { for (const mit of m.mittens) for (let i = 0; i < 3; i++) B.sph(0.04, 0xff9a3c, mit, (i - 1) * 0.06, -0.08, 0.07); return null; },
  },
  drillmole: {
    colors: { shirt: 0xb07a45, shorts: 0x6b4122, hat: 0xffd23f, hatDark: 0x8a6a1a, pom: 0xfff6b0, scarf: 0x6b4122, mitten: 0x9aa3ad, boot: 0x5a3a1e, badge: 0xffd23f },
    scarf: false, face: 'specs',
    hat(B, g, L) { B.hemi(0.4, L.hat, g, 0, 0, 0, 1, 0.85, 1.05); B.tor(0.4, 0.04, L.hatDark, g, 0, 0.03, 0); const lamp = B.cyl(0.08, 0.09, 0.08, 0x5d6673, g, 0, 0.22, 0.36); lamp.rotation.x = Math.PI / 2; B.mesh(new THREE.CircleGeometry(0.06, 14), B.glow(0xfff6b0), g, 0, 0.22, 0.405); },
    back(B, g, L) { B.box(0.36, 0.42, 0.18, 0x6b4122, g, 0, -0.2, 0); B.cyl(0.05, 0.05, 0.4, 0x9aa3ad, g, 0.14, -0.15, -0.08); },
    extras(B, m, L) { const drills = m.mittens.map((mit) => { const d = B.cone(0.1, 0.32, 0x9aa3ad, mit, 0, -0.18, 0.02, 10); d.rotation.x = Math.PI; for (let i = 0; i < 3; i++) B.tor(0.075 - i * 0.02, 0.012, 0x5d6673, d, 0, -0.05 + i * 0.08, 0); return d; }); return { update(dt, p) { const sp = p.state === 'drill' || p.state === 'burrow' ? 40 : 2; for (const d of drills) d.rotation.y += sp * dt; } }; },
  },
  kite: {
    colors: { shirt: 0xff5a5f, shorts: 0x2a4a9a, hat: 0x4dd2ff, hatDark: 0x2a8ab8, pom: 0xffffff, scarf: 0xffe14d, mitten: 0xffffff, boot: 0x2a4a9a, badge: 0x4dd2ff },
    hat(B, g, L) { B.hemi(0.39, L.hat, g, 0, 0.02, 0, 1, 0.7, 1); for (const sx of [-1, 1]) { const gg = B.cyl(0.12, 0.12, 0.08, 0x5d4a2e, g, sx * 0.14, 0.18, 0.3); gg.rotation.x = Math.PI / 2; B.mesh(new THREE.CircleGeometry(0.09, 14), B.glow(0xbfe9ff), g, sx * 0.14, 0.18, 0.345); } },
    back(B, g, L) {
      const w = B.group(g, 0, -0.1, -0.05); w.name = 'kiteWings';
      for (const sx of [-1, 1]) { const s = new THREE.Shape(); s.moveTo(0, 0.35); s.lineTo(sx * 0.85, 0); s.lineTo(0, -0.55); s.lineTo(0, 0.35); const m = B.mesh(new THREE.ShapeGeometry(s), sx > 0 ? 0xff5a5f : 0x4dd2ff, w, 0, 0, 0); m.material.side = THREE.DoubleSide; }
      B.box(0.03, 0.9, 0.03, 0x8a5a2e, w, 0, -0.55, 0.01); B.box(1.7, 0.03, 0.03, 0x8a5a2e, w, 0, 0, 0.01);
      const tail = B.group(w, 0, -0.55, 0); for (let i = 0; i < 4; i++) { const b = fin(B, i % 2 ? 0xffe14d : 0xff5a5f, tail, 0.12, 0.12, 0, -0.18 * i - 0.1, 0); b.rotation.z = Math.PI / 4; }
      return w;
    },
    extras(B, m) { return { update(dt, p, mm) { const w = mm._suitObjs.kiteWings; if (!w) return; const open = p.state === 'kite' ? 1 : 0.35; w.scale.x += (open - w.scale.x) * Math.min(1, dt * 10); w.rotation.x = p.state === 'kite' ? -0.9 : 0; } }; },
  },
  anchor: {
    colors: { shirt: 0x3a5a8c, shorts: 0x23365a, hat: 0xd9a53a, hatDark: 0x9a7020, pom: 0xd9a53a, scarf: 0xd9a53a, mitten: 0x5a6a7a, boot: 0x3a3a44, badge: 0xd9a53a },
    scarf: false,
    hat(B, g, L) { B.sph(0.47, L.hat, g, 0, 0.0, 0, 1, 1, 1, 20); B.tor(0.25, 0.04, L.hatDark, g, 0, -0.02, 0.38).rotation.x = 0; const win = B.mesh(new THREE.CircleGeometry(0.22, 20), B.glow(0x9fd8ff), g, 0, -0.02, 0.45); win.material = win.material.clone(); win.material.transparent = true; win.material.opacity = 0.35; for (const a of [0, 2.1, 4.2]) B.sph(0.04, L.hatDark, g, Math.cos(a) * 0.3, 0.1 + Math.sin(a) * 0.3, 0.37); B.cyl(0.05, 0.05, 0.14, L.hatDark, g, 0, 0.47, 0); },
    back(B, g, L) { const a = B.group(g, 0, -0.18, 0); B.box(0.05, 0.4, 0.05, 0xd9a53a, a, 0, -0.05, 0); B.box(0.24, 0.05, 0.05, 0xd9a53a, a, 0, 0.1, 0); B.tor(0.05, 0.015, 0xd9a53a, a, 0, 0.18, 0).rotation.x = 0; const arc = B.tor(0.14, 0.025, 0xd9a53a, a, 0, -0.18, 0, Math.PI); arc.rotation.set(0, 0, Math.PI); },
    extras(B, m) { for (const b of m.boots) B.box(0.34, 0.18, 0.44, 0x3a3a44, b, 0, -0.06, 0.02); return null; },
  },
  bubble: {
    colors: { shirt: 0x7fe0ff, shorts: 0xff8ad8, hat: 0xff8ad8, hatDark: 0xd060b0, pom: 0xffffff, scarf: 0x7fe0ff, mitten: 0xffffff, boot: 0xff8ad8, badge: 0xffffff },
    hat(B, g, L) { const wand = B.group(g, 0, 0.36, 0); B.cyl(0.02, 0.02, 0.3, 0xffffff, wand, 0, 0.08, 0); const r = B.tor(0.12, 0.02, 0xff8ad8, wand, 0, 0.32, 0); r.rotation.x = 0; B.beanie?.(); B.hemi(0.39, L.hat, g, 0, 0.02, 0, 1, 0.8, 1); for (const [x, y, z, s] of [[0.25, 0.2, 0.2, 0.06], [-0.22, 0.25, 0.15, 0.05], [0.1, 0.35, -0.2, 0.04]]) B.sph(s, 0xffffff, g, x, y, z); },
    back(B, g, L) { const b = B.cyl(0.13, 0.15, 0.38, 0x7fe0ff, g, 0, -0.18, 0); B.cyl(0.07, 0.07, 0.08, 0xff8ad8, b, 0, 0.23, 0); },
    extras(B, m) { const s = B.mesh(new THREE.SphereGeometry(1.0, 24, 16), new THREE.MeshPhongMaterial({ color: 0xbff4ff, transparent: true, opacity: 0.28, shininess: 120, specular: 0xffffff, depthWrite: false }), m.root, 0, 0.8, 0); s.visible = false; s.castShadow = false; return { update(dt, p) { s.visible = p.state === 'bubble'; if (s.visible) { const k = 1 + Math.sin(m.time * 7) * 0.04; s.scale.set(k, 2 - k, k); } } }; },
  },
  ember: {
    colors: { shirt: 0xff6a2a, shorts: 0x8a2a1a, hat: 0xff4d1a, hatDark: 0x9a2a0a, pom: 0xffd23f, scarf: 0xffd23f, mitten: 0xffd23f, boot: 0x5a1a0a, badge: 0xffd23f },
    scarf: false,
    hat(B, g, L) { B.hemi(0.39, L.hat, g, 0, 0.02, 0, 1, 0.85, 1); const fl = B.group(g, 0, 0.3, -0.04); fl.name = 'emberFlame'; for (const [x, h, c] of [[0, 0.42, 0xffd23f], [-0.13, 0.3, 0xff8a1a], [0.13, 0.32, 0xff8a1a], [0, 0.22, 0xfff6b0]]) { const f = B.cone(0.1, h, 0, fl, x, h / 2 - 0.05, 0, 10); f.material = B.glow(c); } return fl; },
    extras(B, m) { const fl = []; for (const b of m.boots) { const f = B.cone(0.08, 0.22, 0, b, 0, 0.12, -0.18, 8); f.material = B.glow(0xff8a1a); f.rotation.x = -0.8; fl.push(f); } return { update(dt, p, mm) { const lit = !!p.suit?.data?.lit, out = p.suit?.data?.doused > 0; const h = mm._suitObjs.emberFlame; const k = out ? 0.25 : lit ? 1.35 + Math.sin(mm.time * 30) * 0.15 : 0.85 + Math.sin(mm.time * 12) * 0.06; if (h) h.scale.set(1, k, 1); for (const f of fl) { f.visible = lit; f.scale.y = 0.8 + Math.sin(mm.time * 40 + f.id) * 0.3; } } }; },
  },
  rime: {
    colors: { shirt: 0x8fd8ff, shorts: 0x3a6a9a, hat: 0xeaf8ff, hatDark: 0x8fd8ff, pom: 0xffffff, scarf: 0xffffff, mitten: 0xbfeeff, boot: 0x3a6a9a, badge: 0xffffff },
    hat(B, g, L) { B.hemi(0.39, L.hat, g, 0, 0.02, 0, 1, 0.8, 1); for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU; const c = B.mesh(new THREE.OctahedronGeometry(0.09), B.glow(0xbfeeff), g, Math.cos(a) * 0.3, 0.26 + (i % 2) * 0.06, Math.sin(a) * 0.3); c.scale.y = 1.8; } },
    extras(B, m) { for (const b of m.boots) B.box(0.04, 0.05, 0.5, 0xeaf8ff, b, 0, -0.14, 0.02); return null; },
  },
  sparkplug: {
    colors: { shirt: 0xffe14d, shorts: 0x3a8cff, hat: 0x3a8cff, hatDark: 0x1a4a9a, pom: 0xfff6b0, scarf: 0x3a8cff, mitten: 0x3a8cff, boot: 0x1a4a9a, badge: 0x3a8cff },
    scarf: false,
    hat(B, g, L) { B.hemi(0.39, L.hat, g, 0, 0.02, 0, 1, 0.75, 1); for (const sx of [-1, 1]) { B.box(0.06, 0.3, 0.1, 0xc8d0da, g, sx * 0.12, 0.3, 0); } const z = fin(B, 0xffe14d, g, 0.14, 0.3, 0, 0.28, 0.32, 0, true); z.rotation.z = 0.3; },
    back(B, g, L) { const c = coil(B, 0x2a2a3a, g, 0, -0.4, -0.04, 0.08, 6, 0.06, 0.02); c.rotation.x = 1.4; B.box(0.16, 0.12, 0.1, 0xffe14d, g, 0, 0, 0); },
    extras(B, m) { const ball = B.mesh(new THREE.IcosahedronGeometry(0.45, 1), B.glow(0x9ff3ff), m.root, 0, 0.8, 0); ball.visible = false; ball.castShadow = false; return { update(dt, p) { const on = p.state === 'spark'; ball.visible = on; m.bodyG.visible = !on && m.bodyG.visible !== false ? true : !on; if (on) { ball.position.y = (p.height * .45 - (m.visOffY || 0)) / (m.root.scale.y || 1); ball.rotation.x += dt * 20; ball.rotation.y += dt * 13; ball.scale.setScalar(0.85 + Math.sin(m.time * 50) * 0.15); } } }; },
  },
  lodestone: {
    colors: { shirt: 0xd8423c, shorts: 0x3c6ad8, hat: 0xd8423c, hatDark: 0x8a1a1a, pom: 0xc8d0da, scarf: 0x3c6ad8, mitten: 0xc8d0da, boot: 0x3c3c48, badge: 0xc8d0da },
    scarf: false,
    hat(B, g, L) { B.hemi(0.39, 0x2a2a34, g, 0, 0.02, 0, 1, 0.8, 1); const h = B.group(g, 0, 0.22, 0); const a1 = B.tor(0.26, 0.08, 0xd8423c, h, 0, 0.0, 0, Math.PI / 2); a1.rotation.set(0, 0, 0); const a2 = B.tor(0.26, 0.08, 0x3c6ad8, h, 0, 0.0, 0, Math.PI / 2); a2.rotation.set(0, 0, Math.PI / 2); for (const sx of [-1, 1]) B.box(0.17, 0.12, 0.17, 0xc8d0da, h, sx * 0.26, -0.03, 0); h.rotation.x = Math.PI / 2; h.rotation.z = 0; h.position.y = 0.25; h.rotation.set(0, 0, 0); h.children.forEach((c) => {}); },
    back(B, g, L) { B.box(0.3, 0.3, 0.12, 0xc8d0da, g, 0, -0.15, 0); B.box(0.13, 0.26, 0.13, 0xd8423c, g, -0.08, -0.15, -0.02); B.box(0.13, 0.26, 0.13, 0x3c6ad8, g, 0.08, -0.15, -0.02); },
    extras(B, m) { const glows = m.mittens.map((mit) => { const s = B.sph(0.13, 0xd8423c, mit, 0, -0.02, 0.02); s.material = s.material.clone(); return s; }); return { update(dt, p) { const red = p.suit?.data?.pol !== 'blue'; for (const s of glows) { s.material.color.setHex(red ? 0xd8423c : 0x3c6ad8); s.material.emissive?.setHex(red ? 0x441010 : 0x101a44); } } }; },
  },
  umbra: {
    colors: { shirt: 0x3b2a5c, shorts: 0x22183a, hat: 0x3b2a5c, hatDark: 0x22183a, pom: 0xb48cff, scarf: 0x22183a, mitten: 0x22183a, boot: 0x1a1230, skin: 0xd8c8f0, hair: 0x1a1230, badge: 0xb48cff },
    scarf: false,
    hat(B, g, L) { B.hemi(0.43, L.hat, g, 0, -0.06, -0.03, 1, 1.15, 1.12); const tip = B.cone(0.2, 0.42, L.hat, g, 0, 0.5, -0.18); tip.rotation.x = -0.9; for (const sx of [-1, 1]) { const e = B.sph(0.05, 0, g, sx * 0.12, -0.27, 0.36, 1.3, 0.8, 0.5); e.material = B.glow(0xb48cff); } },
    back(B, g, L) { const s = new THREE.Shape(); s.moveTo(-0.32, 0); s.quadraticCurveTo(-0.45, -0.5, -0.2, -0.85); s.lineTo(0, -0.7); s.lineTo(0.2, -0.85); s.quadraticCurveTo(0.45, -0.5, 0.32, 0); s.closePath(); const m = B.mesh(new THREE.ShapeGeometry(s), 0x22183a, g, 0, 0.2, -0.04); m.material = m.material.clone(); m.material.side = THREE.DoubleSide; },
    extras(B, m) { const disc = B.mesh(new THREE.CircleGeometry(0.65, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x120a22, transparent: true, opacity: 0.85, depthWrite: false }), m.root, 0, 0.03, 0); disc.visible = false; disc.castShadow = false; const eyes = []; for (const sx of [-1, 1]) { const e = B.mesh(new THREE.CircleGeometry(0.06, 10).rotateX(-Math.PI / 2), B.glow(0xd0b0ff), m.root, sx * 0.13, 0.05, 0.3); e.visible = false; eyes.push(e); } return { update(dt, p) { const flat = p.state === 'shade'; disc.visible = flat; for (const e of eyes) e.visible = flat; m.flatK = (m.flatK ?? 1) + ((flat ? 0.04 : 1) - (m.flatK ?? 1)) * Math.min(1, dt * 16); m.leanG.scale.y = m.flatK; } }; },
  },
  foldling: {
    colors: { shirt: 0xf6eedd, shorts: 0x2b6cff, hat: 0xf6eedd, hatDark: 0xd8c8a8, pom: 0xff4d4d, scarf: 0x2b6cff, mitten: 0xf6eedd, boot: 0x2b6cff, badge: 0xff4d4d },
    scarf: false,
    hat(B, g, L) { const c = B.group(g, 0, 0.3, 0); const body = B.mesh(new THREE.TetrahedronGeometry(0.28), 0xf6eedd, c, 0, 0.05, 0); body.rotation.set(0.6, 0.8, 0); for (const sx of [-1, 1]) { const w = fin(B, 0xf6eedd, c, 0.4, 0.3, sx * 0.18, 0.05, 0, sx * 0.4); w.rotation.z = -sx * 1.1; } const nk = B.cone(0.04, 0.32, 0xff4d4d, c, 0, 0.22, 0.22); nk.rotation.x = 0.9; },
    back(B, g, L) { const w = B.group(g, 0, 0.05, -0.02); w.name = 'paperWings'; for (const sx of [-1, 1]) { const s = new THREE.Shape(); s.moveTo(0, 0); s.lineTo(sx * 0.9, -0.1); s.lineTo(sx * 0.3, -0.35); s.closePath(); const m = B.mesh(new THREE.ShapeGeometry(s), sx > 0 ? 0xf6eedd : 0xeae0c8, w, 0, 0, 0); m.material = m.material.clone(); m.material.side = THREE.DoubleSide; } return w; },
    extras(B, m) { return { update(dt, p, mm) { const w = mm._suitObjs.paperWings; if (w) { const o = p.state === 'plane' ? 1 : 0.3; w.scale.x += (o - w.scale.x) * Math.min(1, dt * 12); } const post = p.state === 'poster'; mm.leanG.scale.z += ((post ? 0.12 : 1) - mm.leanG.scale.z) * Math.min(1, dt * 16); } }; },
  },
  thimble: {
    colors: { shirt: 0xff8ab4, shorts: 0x8a3a6a, hat: 0xc8d0da, hatDark: 0x9aa3ad, pom: 0xffe066, scarf: 0xffe066, mitten: 0xffe066, boot: 0x8a3a6a, badge: 0xffe066 },
    hat(B, g, L) { const t = B.cyl(0.3, 0.37, 0.4, L.hat, g, 0, 0.22, 0, 22); B.sph(0.3, L.hat, g, 0, 0.42, 0, 1, 0.35, 1); for (let r = 0; r < 3; r++) for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU + r * 0.3; B.sph(0.025, L.hatDark, g, Math.cos(a) * (0.335 - r * 0.02), 0.1 + r * 0.11, Math.sin(a) * (0.335 - r * 0.02)); } void t; },
    back(B, g, L) { const n = B.cyl(0.02, 0.015, 0.9, 0xc8d0da, g, 0.06, -0.15, -0.04); n.rotation.z = 0.5; B.tor(0.04, 0.01, 0xc8d0da, n, 0, 0.42, 0).rotation.x = 0; const th = B.cyl(0.012, 0.012, 0.7, 0xff4d6d, g, -0.1, -0.3, -0.04); th.rotation.z = -0.8; },
  },
  stomper: {
    colors: { shirt: 0x8c5ad8, shorts: 0x5a3a9a, hat: 0x8c5ad8, hatDark: 0x5a3a9a, pom: 0xffd23f, scarf: 0x5a3a9a, mitten: 0x8c5ad8, boot: 0x5a3a9a, badge: 0xffd23f },
    scarf: false,
    hat(B, g, L) { B.hemi(0.42, L.hat, g, 0, -0.02, 0, 1, 1.0, 1.05); for (const sx of [-1, 1]) { const h = B.cone(0.08, 0.3, 0xfff1d6, g, sx * 0.28, 0.25, 0); h.rotation.z = -sx * 0.6; } for (let i = 0; i < 4; i++) { const t = B.cone(0.045, 0.1, 0xffffff, g, -0.15 + i * 0.1, -0.22, 0.38); t.rotation.x = Math.PI; } },
    back(B, g, L) { for (let i = 0; i < 5; i++) B.cone(0.08 - i * 0.008, 0.2, 0xffd23f, g, 0, 0.12 - i * 0.16, 0.02 - i * 0.02); const tail = B.cone(0.14, 0.6, 0x8c5ad8, g, 0, -0.62, -0.2); tail.rotation.x = -2.1; },
    extras(B, m) { for (const b of m.boots) for (let i = 0; i < 3; i++) { const c = B.cone(0.035, 0.1, 0xffffff, b, (i - 1) * 0.08, -0.02, 0.2); c.rotation.x = Math.PI / 2; } for (const mit of m.mittens) for (let i = 0; i < 3; i++) { const c = B.cone(0.025, 0.08, 0xffffff, mit, (i - 1) * 0.05, -0.1, 0.08); c.rotation.x = Math.PI * 0.8; } return null; },
  },
  lasher: {
    colors: { shirt: 0x4caf50, shorts: 0x6b4a2a, hat: 0x5ec85a, hatDark: 0x2f8f3a, pom: 0xffd23f, scarf: 0x8a5a2e, mitten: 0x4caf50, boot: 0x6b4a2a, badge: 0xffd23f },
    hat(B, g, L) { for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU; const l = B.sph(0.14, i % 2 ? L.hat : L.hatDark, g, Math.cos(a) * 0.26, 0.15 + Math.sin(i * 1.3) * 0.04, Math.sin(a) * 0.26, 1.4, 0.35, 0.7); l.rotation.y = -a; } B.hemi(0.37, L.hatDark, g, 0, 0, 0, 1, 0.6, 1); },
    extras(B, m) { const arm = m.arms[1]; for (let i = 0; i < 6; i++) { const r = B.tor(0.095, 0.025, i % 2 ? 0x5ec85a : 0x2f8f3a, arm, 0, -0.04 - i * 0.045, 0); r.rotation.set(Math.PI / 2 + 0.3, 0, 0); } B.sph(0.07, 0x5ec85a, m.mittens[1], 0, 0.06, -0.06, 1.6, 0.5, 1); return null; },
  },
  fizzrocket: {
    colors: { shirt: 0xff3a6a, shorts: 0x2a2a4a, hat: 0xff3a6a, hatDark: 0xc81a4a, pom: 0xffffff, scarf: 0x7fe0ff, mitten: 0xffffff, boot: 0x2a2a4a, badge: 0x7fe0ff },
    hat(B, g, L) { B.hemi(0.39, L.hat, g, 0, 0.02, 0, 1, 0.75, 1); const cap = B.cyl(0.2, 0.22, 0.08, 0xc8d0da, g, 0, 0.3, 0, 16); for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; B.box(0.04, 0.08, 0.03, 0x9aa3ad, cap, Math.cos(a) * 0.215, 0, Math.sin(a) * 0.215).rotation.y = -a; } },
    back(B, g, L) { const b = B.group(g, 0, -0.32, 0); B.cyl(0.15, 0.15, 0.5, 0x7fe0ff, b, 0, 0, 0); B.cyl(0.155, 0.155, 0.16, 0xff3a6a, b, 0, 0.05, 0); B.cone(0.15, 0.18, 0x7fe0ff, b, 0, 0.33, 0); B.cyl(0.05, 0.05, 0.08, 0xffffff, b, 0, 0.45, 0); b.name = 'soda'; return b; },
    extras(B, m) { return { update(dt, p, mm) { const s = mm._suitObjs.soda; if (s) { const sh = p.state === 'shake'; s.rotation.z = sh ? Math.sin(mm.time * 50) * 0.2 : 0; } } }; },
  },
  ticktock: {
    colors: { shirt: 0xd9b84a, shorts: 0x2a5a58, hat: 0xd9b84a, hatDark: 0x9a7a2a, pom: 0x4ad9c8, scarf: 0x4ad9c8, mitten: 0xf4ecd0, boot: 0x2a5a58, badge: 0x4ad9c8 },
    hat(B, g, L) { B.hemi(0.39, L.hat, g, 0, 0.02, 0, 1, 0.7, 1); const f = B.group(g, 0, 0.32, 0.05); f.rotation.x = -0.25; B.cyl(0.22, 0.22, 0.05, 0xf4ecd0, f, 0, 0, 0).rotation.x = Math.PI / 2; B.tor(0.22, 0.03, L.hatDark, f, 0, 0, 0.0).rotation.x = 0; for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; B.box(0.02, 0.05, 0.02, 0x2a2a3a, f, Math.cos(a) * 0.17, Math.sin(a) * 0.17, 0.03); } const hm = B.group(f, 0, 0, 0.04); hm.name = 'clockHand'; B.box(0.02, 0.15, 0.015, 0x2a2a3a, hm, 0, 0.07, 0); const hh = B.group(f, 0, 0, 0.045); hh.name = 'clockHand2'; B.box(0.025, 0.1, 0.015, 0x4ad9c8, hh, 0, 0.05, 0); return f; },
    back(B, g, L) { const k = B.group(g, 0, -0.15, 0); k.name = 'windKey'; B.cyl(0.03, 0.03, 0.2, 0xd9b84a, k, 0, 0, -0.08).rotation.x = Math.PI / 2; for (const sx of [-1, 1]) B.sph(0.09, 0xd9b84a, k, sx * 0.1, 0, -0.2, 1, 1, 0.3); return k; },
    extras(B, m) { return { update(dt, p, mm) { const h = mm._suitObjs.clockHand; if (h) { const a = mm.hatObj?.getObjectByName?.('clockHand'); (a || h).rotation.z = -mm.time * 2; const b = mm.hatObj?.getObjectByName?.('clockHand2'); if (b) b.rotation.z = -mm.time * 0.17; } const k = mm._suitObjs.windKey; if (k) k.rotation.z = mm.time * 1.5; } }; },
  },
  twinling: {
    colors: { shirt: 0xc0c8ff, shorts: 0x8a6ad8, hat: 0xff7ad9, hatDark: 0xc04aa8, pom: 0xffffff, scarf: 0xc0c8ff, mitten: 0xffffff, boot: 0x8a6ad8, badge: 0xff7ad9 },
    hat(B, g, L) { B.hemi(0.39, L.hat, g, 0, 0.02, 0, 1, 0.8, 1); const half = B.mesh(new THREE.SphereGeometry(0.392, 20, 10, 0, Math.PI, 0, Math.PI / 2), 0xc0c8ff, g, 0, 0.022, 0); half.scale.y = 0.81; const st = B.mesh(new THREE.OctahedronGeometry(0.1), B.glow(0xffffff), g, 0, 0.36, 0); st.scale.y = 1.6; },
    back(B, g, L) { const m = B.mesh(new THREE.CircleGeometry(0.22, 24), new THREE.MeshPhongMaterial({ color: 0xe8f0ff, shininess: 150, specular: 0xffffff, shadowSide: THREE.DoubleSide }), g, 0, -0.1, -0.02); m.rotation.y = Math.PI; B.tor(0.22, 0.03, 0xff7ad9, g, 0, -0.1, -0.01).rotation.x = 0; },
  },
  lilyhop: {
    colors: { shirt: 0x5ad86a, shorts: 0xf4f0c0, hat: 0x5ad86a, hatDark: 0x3a9a4a, pom: 0xffd23f, scarf: 0xffd23f, mitten: 0x5ad86a, boot: 0x3a9a4a, badge: 0xffd23f },
    scarf: false,
    hat(B, g, L) { B.hemi(0.41, L.hat, g, 0, -0.02, -0.02, 1, 0.9, 1.05); for (const sx of [-1, 1]) { const e = eyeBall(B, g, sx * 0.19, 0.3, 0.14, 0.12); B.tor(0.115, 0.03, L.hat, e, 0, 0.0, 0).rotation.x = 0; } B.box(0.5, 0.03, 0.06, 0xd04a4a, g, 0, -0.22, 0.38); },
    extras(B, m) { for (const b of m.boots) { const f = B.mesh(new THREE.CircleGeometry(0.22, 3), 0x3a9a4a, b, 0, -0.1, 0.22); f.rotation.x = -Math.PI / 2; f.rotation.z = Math.PI / 2; f.material = f.material.clone(); f.material.side = THREE.DoubleSide; } return null; },
  },
  nimbus: {
    colors: { shirt: 0xeaf4ff, shorts: 0x7fb2ff, hat: 0xffffff, hatDark: 0xdbe8ff, pom: 0xffd23f, scarf: 0x7fb2ff, mitten: 0xffffff, boot: 0x7fb2ff, badge: 0xffd23f },
    hat(B, g, L) { for (const [x, y, z, r] of [[0, 0.12, 0, 0.32], [0.24, 0.05, 0.1, 0.22], [-0.24, 0.05, 0.05, 0.23], [0.05, 0.08, -0.22, 0.22], [0.12, 0.26, 0.05, 0.18], [-0.12, 0.24, -0.05, 0.17]]) B.sph(r, 0xffffff, g, x, y, z); const bolt = fin(B, 0xffd23f, g, 0.1, 0.22, 0.28, -0.05, 0.25, 0, true); bolt.rotation.z = 2.6; },
    back(B, g, L) { const c = B.group(g, 0, -0.1, -0.05); c.name = 'puffPack'; for (const [x, y, r] of [[0, 0, 0.2], [0.18, -0.05, 0.14], [-0.18, -0.05, 0.15], [0, 0.14, 0.13]]) B.sph(r, 0xf4f8ff, c, x, y, 0); return c; },
    extras(B, m) { return { update(dt, p, mm) { const c = mm._suitObjs.puffPack; if (c) { const k = 0.55 + 0.15 * (p.suit?.data?.puffs ?? 3); c.scale.setScalar(k); } } }; },
  },
  pillbug: {
    colors: { shirt: 0x6f7f96, shorts: 0x4a5668, hat: 0x6f7f96, hatDark: 0x4a5668, pom: 0xffb84d, scarf: 0xffb84d, mitten: 0x8a96a8, boot: 0x4a5668, badge: 0xffb84d },
    scarf: false,
    hat(B, g, L) { for (let i = 0; i < 3; i++) B.mesh(new THREE.SphereGeometry(0.41 - i * 0.03, 20, 8, 0, TAU, 0, Math.PI / 2), i % 2 ? L.hatDark : L.hat, g, 0, 0.02 + i * 0.03, -i * 0.05); for (const sx of [-1, 1]) { const a = B.cyl(0.015, 0.015, 0.35, 0x4a5668, g, sx * 0.12, 0.45, 0.15); a.rotation.set(0.5, 0, -sx * 0.4); B.sph(0.04, 0xffb84d, a, 0, 0.18, 0); } },
    back(B, g, L) { for (let i = 0; i < 5; i++) { const s = B.mesh(new THREE.SphereGeometry(0.4 - Math.abs(i - 2) * 0.05, 18, 8, 0, TAU, 0, Math.PI / 2), i % 2 ? 0x4a5668 : 0x6f7f96, g, 0, 0.25 - i * 0.16, 0.12); s.rotation.x = -Math.PI / 2; s.scale.set(1, 0.6, 1); } },
    extras(B, m) { const ball = B.group(m.root, 0, 0.55, 0); ball.visible = false; for (let i = 0; i < 6; i++) { const s = B.mesh(new THREE.SphereGeometry(0.58, 20, 10, 0, TAU, (i / 6) * Math.PI, Math.PI / 6 + 0.02), i % 2 ? 0x4a5668 : 0x6f7f96, ball, 0, 0, 0); s.rotation.z = Math.PI / 2; } B.sph(0.08, 0xffb84d, ball, 0, 0.56, 0); return { update(dt, p, mm) { const on = p.state === 'curl'; ball.visible = on; mm.bodyG.visible = !on; if (on) { mm._ballA = ((mm._ballA || 0) + Math.hypot(p.vel.x, p.vel.z) * dt / 0.58) % TAU; ball.rotation.set(mm._ballA, 0, 0); } } }; },
  },
  thornvine: {
    colors: { shirt: 0x2f8f3a, shorts: 0x5a3a1e, hat: 0x2f8f3a, hatDark: 0x1f5f2a, pom: 0xe0407a, scarf: 0x5ec85a, mitten: 0x5ec85a, boot: 0x5a3a1e, badge: 0xe0407a },
    scarf: false,
    hat(B, g, L) { B.hemi(0.39, L.hat, g, 0, 0.02, 0, 1, 0.7, 1); const fl = B.group(g, 0.14, 0.26, 0.1); for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU; B.sph(0.08, 0xe0407a, fl, Math.cos(a) * 0.08, 0, Math.sin(a) * 0.08, 1, 0.5, 1); } B.sph(0.05, 0xffd23f, fl, 0, 0.03, 0); for (let i = 0; i < 4; i++) { const th = B.cone(0.03, 0.09, 0x1f5f2a, g, Math.cos(i * 1.7) * 0.3, 0.15, Math.sin(i * 1.7) * 0.3); th.rotation.z = Math.cos(i * 1.7); } },
    extras(B, m) { for (let i = 0; i < 5; i++) { const r = B.tor(0.37 - Math.abs(i - 2) * 0.02, 0.025, 0x1f5f2a, m.torso, 0, 0.1 + i * 0.1, 0); r.rotation.set(Math.PI / 2 + Math.sin(i) * 0.25, Math.cos(i) * 0.25, 0); } for (const leg of m.legs) { const r = B.tor(0.095, 0.02, 0x1f5f2a, leg, 0, -0.14, 0); r.rotation.x = Math.PI / 2 + 0.3; } return null; },
  },
  echobell: {
    colors: { shirt: 0xc9a0ff, shorts: 0x6a4a9a, hat: 0xffd23f, hatDark: 0xb08a1a, pom: 0xffffff, scarf: 0xc9a0ff, mitten: 0xffd23f, boot: 0x6a4a9a, badge: 0xffd23f },
    hat(B, g, L) { const pts = []; for (let i = 0; i <= 10; i++) { const k = i / 10; pts.push(new THREE.Vector2(0.12 + 0.3 * Math.pow(k, 1.6) + (k > 0.9 ? 0.04 : 0), 0.5 - k * 0.5)); } const bell = B.mesh(new THREE.LatheGeometry(pts, 22), L.hat, g, 0, 0.02, 0); bell.material = bell.material.clone(); bell.material.side = THREE.DoubleSide; B.tor(0.07, 0.02, L.hatDark, g, 0, 0.55, 0).rotation.x = 0; B.tor(0.41, 0.025, L.hatDark, g, 0, 0.03, 0); },
    back(B, g, L) { for (let i = 0; i < 3; i++) { const r = B.tor(0.12 + i * 0.08, 0.012, 0, g, 0, -0.1, -0.05 - i * 0.02); r.rotation.x = 0; r.material = B.glow(0xd8b8ff); } },
  },
  orbit: {
    colors: { shirt: 0x2a2a6a, shorts: 0x1a1a44, hat: 0x2a2a6a, hatDark: 0x1a1a44, pom: 0x9ff3ff, scarf: 0x9ff3ff, mitten: 0x9ff3ff, boot: 0x1a1a44, badge: 0x9ff3ff },
    scarf: false,
    hat(B, g, L) { B.hemi(0.4, L.hat, g, 0, 0.02, 0, 1, 0.85, 1); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; const s = B.mesh(new THREE.OctahedronGeometry(0.035), B.glow(0xffffff), g, Math.cos(a) * 0.28, 0.2 + Math.sin(a * 3) * 0.05, Math.sin(a) * 0.28); void s; } },
    extras(B, m) { const ring = B.group(m.root, 0, 0.85, 0); const r = B.mesh(new THREE.TorusGeometry(0.75, 0.025, 6, 40), B.glow(0x9ff3ff), ring, 0, 0, 0); r.rotation.x = Math.PI / 2; r.castShadow = false; const moon = B.sph(0.1, 0xdfe6ff, ring, 0.75, 0, 0); moon.castShadow = false; return { update(dt, p, mm) { ring.rotation.y += dt * 2.2; ring.rotation.z = 0.35 + Math.sin(mm.time * 0.8) * 0.1; const inv = p.state === 'ceilwalk' || p.state === 'ofall'; r.material.color?.setHex?.(inv ? 0xff9ff3 : 0x9ff3ff); } }; },
  },
};

// ------------------------------------------------------------------ layer
// registerSuitLook(id, look | (suitDef) => look): a franchise suit's look, same shape as the LOOKS entries above
// ({colors, hat(B, g, L), back(B, g, L), face, scarf, extras(B, model, L) -> fx}). Without one, a suit defined with color / accent
// gets a tint layer from its def (hat, shirt, boots and badge in the suit colours) instead of no look at all.
export function registerSuitLook(id, look) { if (!id || !look) return null; LOOKS[id] = typeof look === 'function' ? look(SUITS[id] || null) : look; if (!SUIT_LOOK_IDS.includes(id)) SUIT_LOOK_IDS.push(id); return LOOKS[id]; }
const darkHex = (c) => new THREE.Color(c).multiplyScalar(0.55).getHex();
function tintLook(d) {
  if (!d || d.color == null) return null; const c = d.color, a = d.accent ?? 0xffffff;
  return { colors: { shirt: c, shorts: darkHex(c), hat: c, hatDark: darkHex(c), pom: a, scarf: a, mitten: a, boot: darkHex(c), badge: a } };
}
export function suitLayer(id) {
  const L = LOOKS[id] || tintLook(SUITS[id]); if (!L) return null;
  return { suit: id, colors: L.colors, hat: L.hat ? 'suit' : undefined, back: L.back ? 'suit' : undefined, face: L.face, scarf: L.scarf, _look: L };
}
export const SUIT_LOOK_IDS = Object.keys(LOOKS);

// ------------------------------------------------------------------ poses for suit states (T = joint targets)
export function poseSuit(st, T, p, m, dt, h) {
  const t = m.time, s = p.stateTime || 0, vy = p.vel.y;
  switch (st) {
    case 'wallcrawl': {
      const ph = (p.climbPhase || 0) * Math.PI * 2, a = Math.sin(ph);
      T.armLX = -2.4 + a * 0.5; T.armRX = -2.4 - a * 0.5; T.armLZ = -0.6; T.armRZ = 0.6; T.legLX = -0.9 - a * 0.5; T.legRX = -0.9 + a * 0.5; T.legLZ = -0.45; T.legRZ = 0.45;
      T.torsoX = 0.1; T.headX = -0.4; T.bodyY = 0.02; T.capeX = 0.1; T.mouth = 0.3; m.direct = { flipX: -0.15 }; return true;
    }
    case 'ceilwalk': case 'ofall': {
      if (st === 'ceilwalk' && Math.hypot(p.vel.x, p.vel.z) > 0.3) m._runPose(Math.hypot(p.vel.x, p.vel.z), dt);
      else if (st === 'ofall') h.air();
      else { T.armLZ = -0.2; T.armRZ = 0.2; T.headX = 0.1; }
      if (p.suit?.id === 'gecko' || p.suit?.id === 'lodestone') { if (st === 'ceilwalk') { T.armLX = T.armRX = -2.9; T.armLZ = -0.4; T.armRZ = 0.4; } }
      m.direct = { ...(m.direct || {}), flipZ: Math.PI }; return true;
    }
    case 'burrow': T.bodyY = -1.4; T.armLX = T.armRX = -2.8; return true;
    case 'bubble': T.legLX = T.legRX = -1.5; T.legLZ = -0.1; T.legRZ = 0.1; T.armLX = T.armRX = -1.2; T.armLZ = 0.2; T.armRZ = -0.2; T.torsoX = 0.15; T.headX = -0.1; T.bodyY = 0.1 + Math.sin(t * 3) * 0.05; T.mouth = 0.2; T.capeX = 0.4; return true;
    case 'kite': { const pit = p.suit?.data?.pitch || 0; T.flipX = 1.1 + pit * 0.8; T.armLZ = -1.5; T.armRZ = 1.5; T.armLX = T.armRX = -0.3; T.legLX = 0.25; T.legRX = 0.35; T.headX = -0.9; T.capeX = 1.2; T.mouth = pit > 0.5 ? 0.8 : 0.3; T.torsoZ = clamp(-(m.yawRate || 0) * 0.15, -0.5, 0.5); return true; }
    case 'swing': { const a = p.suit?.data?.swingA || 0; T.armLX = T.armRX = -2.95; T.armLZ = -0.1; T.armRZ = 0.15; T.legLX = -0.3 + Math.sin(t * 2) * 0.1; T.legRX = 0.1; T.headX = -0.3; T.capeX = 0.6 + Math.abs(a); T.mouth = 0.5; m.direct = { flipX: -a * 0.9 }; return true; }
    case 'rocket': { const R = p.suit?.data?.rdir; const pit = R ? Math.asin(clamp(R.y, -1, 1)) : 0; T.armLX = T.armRX = -2.95; T.armLZ = -0.1; T.armRZ = 0.1; T.legLX = 0.1; T.legRX = 0.2; T.headX = -0.9; T.capeX = 1.4; T.mouth = 0.6; m.direct = { flipX: Math.PI / 2 - pit, spinY: (s * 22) % TAU }; return true; }
    case 'curl': h.tuck(); T.legLX = T.legRX = -2.2; T.armLX = T.armRX = -1.6; T.bodyY = -0.35; return true;
    case 'shade': T.armLZ = -1.3; T.armRZ = 1.3; T.legLX = -0.2; T.legRX = 0.2; T.bodyY = -0.05; return true;
    case 'plane': T.flipX = 1.35; T.armLZ = -1.5; T.armRZ = 1.5; T.armLX = T.armRX = -0.2; T.legLX = T.legRX = 0.15; T.headX = -1.0; T.capeX = 1.3; T.torsoZ = clamp(-(m.yawRate || 0) * 0.2, -0.6, 0.6); return true;
    case 'poster': T.armLZ = -2.2; T.armRZ = 2.2; T.legLZ = -0.45; T.legRZ = 0.45; T.armLX = T.armRX = 0; T.mouth = 0.1; m.direct = { spinY: Math.PI }; return true;
    case 'spark': return true;
    case 'coil': { const tier = p.suit?.data?.tier || 0, k = Math.min(1, s / 0.06); T.bodyY = -0.16 - tier * 0.036 * k; T.torsoX = 0.5; T.legLX = T.legRX = -1.1 - tier * 0.12; T.armLX = T.armRX = 0.4; T.armLZ = -0.5; T.armRZ = 0.5; T.headX = -0.2; T.mouth = 0.2 + tier * 0.15; T.torsoZ = Math.sin(t * (20 + tier * 15)) * 0.03 * tier; return true; }
    case 'shake': { const j = Math.sin(t * 55) * 0.18; T.torsoZ = j; T.headY = -j; T.armLX = -1.2 + j; T.armRX = -1.2 - j; T.armLZ = -0.4; T.armRZ = 0.4; T.legLX = -0.3; T.legRX = 0.3; T.bodyY = -0.1; T.mouth = 0.8; return true; }
    case 'flare': case 'drill': T.flipX = 1.25; T.armLX = T.armRX = -2.9; T.armLZ = -0.12; T.armRZ = 0.12; T.legLX = 0.15; T.legRX = 0.3; T.headX = -1.0; T.capeX = 1.4; T.mouth = 0.6; if (st === 'drill') m.direct = { spinY: (s * 30) % TAU }; return true;
    case 'shield': T.bodyY = -0.2; T.legLX = -0.5; T.legRX = 0.5; T.legLZ = -0.35; T.legRZ = 0.35; T.armLZ = -0.7; T.armRZ = 0.7; T.armLX = T.armRX = -0.6; T.torsoX = 0.25; T.headX = -0.1; T.mouth = 0.1; return true;
    case 'hover': T.armLZ = -1.2 + Math.sin(t * 8) * 0.1; T.armRZ = 1.2 - Math.sin(t * 8) * 0.1; T.armLX = T.armRX = -0.3; T.legLX = 0.2 + Math.sin(t * 6) * 0.15; T.legRX = -0.1 - Math.sin(t * 6) * 0.15; T.headX = 0.1; T.capeX = 0.9; T.mouth = 0.3; return true;
    case 'skip': h.air(); return true;
    case 'wallrun': { m._runPose(Math.max(8, Math.hypot(p.vel.x, p.vel.z)), dt); const side = (p.wallN.x * Math.cos(p.yaw) - p.wallN.z * Math.sin(p.yaw)) >= 0 ? 1 : -1; T.torsoZ = -side * 0.45; T.armLZ += -side * 0.4; T.armRZ += -side * 0.4; T.headX = -0.15; T.mouth = 0.5; T.capeX = 1.2; return true; }
  }
  return false;
}

// ------------------------------------------------------------------ shared per-frame effects
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
export function suitFxStep(m, p, dt) {
  if(m._modeId===p.suit?.id && p.suit)m._modeFx?.(p,p.suit.data,m.time);
  // lash line (tongue, vine, magnet pull, arc hop): world-space cylinder from the right hand to a point
  const L = m._lash;
  const swingA = p.state === 'swing' ? p.suit?.data?.anchor : null;
  if (swingA) m._lashTo(swingA, 0x4caf50, 0.05);
  if (L && L.t > 0) {
    // A live swing refreshes the vine every frame. Never keep a free
    // animation timer that can draw to a removed hook after release.
    L.t = swingA ? 0 : L.t - dt;
    const par = m.root.parent; if (par && L.mesh.parent !== par) par.add(L.mesh);
    const tongue = p.suit?.id === 'gecko' && L.mesh.material.color.getHex() === 0xff6f91;
    const u = clamp(1 - L.t / L.dur, 0, 1);
    const reach = swingA ? 1 : tongue ? (u < 0.35 ? 1 - (1 - u / 0.35) ** 2 : u < 0.47 ? 1 : 1 - ((u - 0.47) / 0.53) ** 1.35)
      : Math.min(1, (L.dur - L.t) / Math.max(0.01, Math.min(0.08, L.dur)) + 0.01);
    if (tongue) m.mouth.scale.y = 0.4 + reach;
    m.root.updateMatrixWorld(true);
    (tongue ? m.mouth : m.mittens[1]).getWorldPosition(_v);
    // Gravity poses the avatar root after this animation step. Only
    // the hand follows that turn and any visible lane interpolation.
    const frame = p.ctx?.worldRef?.gravity?.inFrame;
    if (frame) _v.applyQuaternion(frame.q);
    if (p._laneOffset) _v.add(p._laneOffset);
    _w.subVectors(L.tip, _v); const len = _w.length();
    L.mesh.visible = len > 0.05; L.mesh.position.copy(_v).addScaledVector(_w, 0.5 * reach);
    const width = tongue ? 1.5 - reach * 0.4 : 1;
    L.mesh.scale.set(width, Math.max(0.001, len * reach), width);
    if (tongue && !L.pad) {
      const geo = new THREE.SphereGeometry(0.081, 10, 7);
      m.geos.push(geo);
      L.pad = new THREE.Mesh(geo, L.mesh.material);
      L.pad.position.y = 0.5;
      L.mesh.add(L.pad);
    }
    if (L.pad) { L.pad.visible = tongue; L.pad.scale.y = 1 / L.mesh.scale.y; }
    L.mesh.quaternion.setFromUnitVectors(_up, _w.normalize());
    if (L.t <= 0 && !swingA) L.mesh.visible = false;
  } else if (L) L.mesh.visible = false;
  // burrow mound
  if (m._mound) {
    const on = p.state === 'burrow'; m._mound.visible = on; m.bodyG.visible = !on && !(p.state === 'spark') && !(p.state === 'curl' && p.suit?.id === 'pillbug');
    if (on) { m._mound.rotation.y += dt * 3; m._mound.scale.y = 0.9 + Math.sin(m.time * 20) * 0.12; }
  }
  // tick-tock ghost trail (world space)
  const tr = m._ttTrail;
  if (tr) {
    const buf = p.suit?.id === 'ticktock' ? p.suit.data.buf : null;
    const par = m.root.parent; if (par && tr.group.parent !== par) par.add(tr.group);
    tr.group.visible = !!buf && buf.length > 5;
    if (tr.group.visible) {
      const n = buf.length, pos = tr.line.geometry.attributes.position;
      const dist = tr.line.geometry.attributes.lineDistance;
      let length = 0;
      for (let i = 0; i < 64; i++) {
        const s = buf[Math.min(n - 1, Math.floor((i / 63) * (n - 1)))];
        _v.set(0, .9, 0).applyQuaternion(s.q).add(s.pos);
        pos.setXYZ(i, _v.x, _v.y, _v.z);
        if (i) length += _v.distanceTo(_w);
        dist.setX(i, length); _w.copy(_v);
      }
      dist.needsUpdate = true;
      pos.needsUpdate = true; tr.line.geometry.computeBoundingSphere();
      const g0 = buf[0]; tr.ghost.position.copy(g0.pos);
      tr.ghost.quaternion.setFromAxisAngle(_up, g0.yaw).premultiply(g0.q);
      tr.ghostMat.opacity = p.suit.data.cd > 0 ? 0.12 : 0.35 + Math.sin(m.time * 6) * 0.08;
    }
  }
  // hit flash (a hit counted against a 2-3 hit suit)
  if (m._suitFlashT > 0) { m._suitFlashT -= dt; const on = Math.floor(m._suitFlashT * 20) % 2 === 0; for (const o of m._suitFlashObjs || []) o.visible = on || m._suitFlashT <= 0; }
}
export function buildSharedFx(m, B) {
  // lash cylinder (unit height, scaled per frame)
  const geo = new THREE.CylinderGeometry(0.035, 0.035, 1, 6);
  const mat = new THREE.MeshBasicMaterial({ color: 0x4caf50 });
  m._lash = { mesh: new THREE.Mesh(geo, mat), t: 0, dur: 0.2, tip: new THREE.Vector3() };
  m._lash.mesh.visible = false; m._lash.mesh.castShadow = false; m.geos.push(geo); // material disposed by PlayerModel.dispose (kept out of m.mats: no base colour / opacity handling)
}
export function buildSuitFx(m, B, id) {
  m._modeId=id;m._modeFx=suitDetail(B,m,id);
  const objs = [];
  if (id === 'drillmole') {
    const g = new THREE.Group(); g.visible = false;
    const dirt = B.mesh(new THREE.SphereGeometry(0.55, 14, 8, 0, TAU, 0, Math.PI / 2), 0x8a5a2e, g, 0, 0, 0); dirt.scale.y = 0.45;
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; B.sph(0.12, 0x6b4122, g, Math.cos(a) * 0.5, 0.03, Math.sin(a) * 0.5); }
    const tip = B.cone(0.12, 0.3, 0x9aa3ad, g, 0, 0.28, 0.1, 10); void tip;
    m.root.add(g); m._mound = g; objs.push(g);
  }
  if (id === 'ticktock') {
    const group = new THREE.Group(); group.name = 'ttTrail';
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(64 * 3), 3));
    lg.setAttribute('lineDistance', new THREE.BufferAttribute(new Float32Array(64), 1));
    const line = new THREE.Line(lg, new THREE.LineDashedMaterial({ color: 0x4ad9c8, dashSize: 0.3, gapSize: 0.2, transparent: true, opacity: 0.8 })); line.frustumCulled = false; group.add(line);
    const ghostMat = new THREE.MeshBasicMaterial({ color: 0x7ff2e2, transparent: true, opacity: 0.35, depthWrite: false });
    const ghost = new THREE.Group(); const gb = new THREE.Mesh(new THREE.CapsuleGeometry(0.34, 0.7, 4, 10), ghostMat); gb.position.y = 0.75; ghost.add(gb); const gh = new THREE.Mesh(new THREE.SphereGeometry(0.33, 12, 8), ghostMat); gh.position.y = 1.5; ghost.add(gh); group.add(ghost);
    m._ttTrail = { group, line, ghost, ghostMat }; objs.push(group);
    m._ttDispose = () => { lg.dispose(); line.material.dispose(); gb.geometry.dispose(); gh.geometry.dispose(); ghostMat.dispose(); };
  }
  return objs;
}
