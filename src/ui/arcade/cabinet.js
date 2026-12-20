// W3-fun (W3-14). Arcade cabinet parts. cabinetDef(game|null) -> part def `fun_arcade_<game id>` (null = the Multicade).
// Press action next to a cabinet to step up and play: the cabinet is a "mountable" so the mini-game gets the player's
// Input fields through drive() (move = stick, jump = button, crouch = alt, action = leave). The 2D overlay shows the
// game big; the same 160x144 canvas is the cabinet screen's CanvasTexture (attract mode demo-plays when idle).
// Props: target (score that fires `channel`; 0 = off), channel, glow colour. Reports objectives 'arcade' {tag: game id}.
import * as THREE from 'three';
import { Mech, num, chan } from '../../parts/mech_util.js';
import { box } from '../../collision/shapes.js';
import { ArcadeMachine, padFrom } from './engine.js';
import { trackRigidBranches } from '../../gfx/actorBatch.js';
import { GAMES } from './games.js';
import { openArcade, closeArcade, setArcadeTitle, syncArcade, arcadeHintText } from './overlay.js';

import { counter, paintFor } from './prizes.js';
import {cabinetChart} from '../../audio/tapChart.js';
import {suppressScore} from '../../audio/musicEngine.js';
import {installHomeCabinet} from './homeBridge.js';
import {openHomeCabinet} from './home.js';
import {cabinetDay} from './sessions.js';

installHomeCabinet(openHomeCabinet);

const CAB = { w: 1.3, h: 2.3, d: 1.1 };
const hex = (c) => '#' + (c >>> 0).toString(16).padStart(6, '0').slice(-6);
const COLS = { brick_bopper: 0xff9a2e, hop_lane: 0x52d06a, star_shoo: 0x39c6ff, wiggle: 0xff7ab8, beat_tapper: 0xffd23f, sky_stacker: 0x2ec4b6, kite_mail: 0xff906e, parcel_pop: 0x60dfbc, multi: 0x9b6bff };

export function cabinetMesh(kit, color) {
  const g = kit.group(), side = kit.mat(0x2a1850), trim = kit.mat(color), dark = kit.mat(0x140c2e), glowM = kit.mat(color, { emissive: color, emissiveIntensity: 0.9 });
  // body: two side panels with the classic slanted profile, back, base
  for (const sx of [-1, 1]) {
    const p = kit.roundedBox(0.1, 2.3, 1.1, 0.04, side); p.position.set(sx * 0.6, 0, 0); p.name='arcade-panel'; g.add(p);
    const st = kit.box(0.02, 2.2, 0.08, glowM); st.position.set(sx * 0.66, 0.05, 0.5); st.castShadow = false; g.add(st);
  }
  g.add(kit.at(kit.box(1.12, 0.9, 1.0, dark), 0, 0, -0.02));
  g.add(kit.at(kit.box(1.116, 1.4, 0.35, dark), 0, 0.9, -0.36)); // widths staggered by mm so no two inner faces are coplanar
  g.add(kit.at(kit.box(1.1, 0.06, 1.0, trim), 0, 0.9, 0));
  // control panel (slanted)
  const cp = kit.group(); cp.position.set(0, 0.96, 0.25); cp.rotation.x = 0.35; g.add(cp);
  cp.add(kit.at(kit.box(1.108, 0.1, 0.55, kit.mat(0x3a2870)), 0, -0.05, 0));
  const stick = kit.group(); stick.name = 'stick'; stick.position.set(-0.25, 0.05, 0.05); cp.add(stick);
  stick.add(kit.cyl(0.025, 0.025, 0.18, 0x222222, 8)); const knob = kit.sphere(0.06, 0xff4d4d); knob.position.y = 0.14; stick.add(knob);
  const btns = kit.group(); btns.name = 'btns'; cp.add(btns);
  [[0.12, 0xffd23f], [0.3, 0x39c6ff]].forEach(([x, c], i) => { const b = kit.cyl(0.055, 0.055, 0.05, c, 12); b.position.set(x, 0.0, 0.02 + i * 0.04); b.name = 'btn' + i; btns.add(b); });
  // screen bezel + screen (angled back)
  const scrG = kit.group(); scrG.position.set(0, 1.22, -0.05); scrG.rotation.x = -0.22; g.add(scrG);
  scrG.add(kit.at(kit.roundedBox(1.08, 0.86, 0.08, 0.03, kit.mat(0x0a0618)), 0, -0.02, -0.04));
  const scr = new THREE.Mesh(screenGeo(), kit.mat(0x1a2a5a, { emissive: 0x1a2a5a, emissiveIntensity: 0.6 })); scr.name = 'screen'; scr.position.set(0, 0.41, 0.01); scr.castShadow = false; scrG.add(scr);
  // marquee
  const mq = kit.roundedBox(1.104, 0.31, 0.36, 0.04, glowM); mq.name = 'marquee'; mq.userData.noBatch=true; mq.position.set(0, 1.98, -0.25); mq.castShadow = false; g.add(mq);
  g.add(kit.at(kit.box(1.16, 0.06, 0.42, trim), 0, 2.26, -0.25));
  for (let i = 0; i < 5; i++) { const s = kit.sphere(0.035, kit.mat(0xffffff, { emissive: 0xffffff })); s.position.set(-0.4 + i * 0.2, 2.13, -0.06); s.castShadow = false; g.add(s); }
  // coin door
  g.add(kit.at(kit.box(0.34, 0.3, 0.02, kit.mat(0x6a5aa0)), 0, 0.35, 0.49));
  const slot = kit.box(0.04, 0.1, 0.02, kit.mat(0xff4d4d, { emissive: 0xff4d4d })); slot.position.set(-0.07, 0.45, 0.5); g.add(slot);
  const slot2 = slot.clone(); slot2.position.x = 0.07; g.add(slot2);
  return g;
}
let _sg = null;
function screenGeo() { if (!_sg) { _sg = new THREE.PlaneGeometry(0.96, 0.82); _sg.userData.shared = true; } return _sg; }

class Cabinet extends Mech {
  constructor(part, ctx, games, color) {
    super(part, ctx);
    this.mountable = true; this.seatOffset = [0, 0, .5+CAB.d*this.scale.z/2]; this.seatYaw = Math.PI; this.riderPose = 'stand'; this.usesJump = true; this.protectsPlayer = true;
    this.color = color; this.mem = {}; this.playing = false; this.acc = 0; this.drawAcc = 0; this.texN = 0;
    this.target = Math.max(0, num(part, 'target', 0)); this.channel = chan(part, 'channel', 'A');
    this.desk = games.length > 1 && part.props?.prizeDesk === true;
    if (this.desk) games = [counter(ctx.save, games)];
    const music=games.some(g=>g.id==='beat_tapper')?cabinetChart(ctx.level,part.props?.beatSong):{};
    this.machine = new ArcadeMachine(games, {
      chart:music.chart,chartKey:music.key,chartError:music.error,
      tournament:part.props?.tournament,today:()=>cabinetDay(ctx),save:ctx.save, desk: this.desk, board: part.props?.board, practicePercent: part.props?.practicePercent, tapOffset: part.props?.tapOffset, medals: part.props?.medals === true, target: this.target, onTarget: (s) => this.onTarget(s), onOver: (s) => { try { ctx.objectives?.report?.('arcade', { tag: this.machine.game.id, n: s }); } catch (e) {} } });
    this.stick = this.object3D.getObjectByName('stick'); this.btns = this.object3D.getObjectByName('btns'); this.mq = this.object3D.getObjectByName('marquee');
    const scr = this.object3D.getObjectByName('screen');
    // Keep the rigid case in local space. Keep the moving controls, interchangeable side
    // panels, prize decorations and live display independent of the shell.
    if(!ctx.settings?.noBatch){
      const panels=this.object3D.children.filter(m=>m.name==='arcade-panel');
      trackRigidBranches(this.object3D,new Set(),new Set([...panels,scr,this.mq,this.stick,this.btns]));
    }
    // Distribute attract-mode texture uploads over three render frames.
    ctx._cabinetIndex = (ctx._cabinetIndex || 0) + 1;
    this.acc = (ctx._cabinetIndex % 3) / 60;
    if (scr && this.machine.canvas) {
      try {
        this.tex = new THREE.CanvasTexture(this.machine.canvas); this.tex.magFilter = THREE.NearestFilter; this.tex.minFilter = THREE.LinearFilter; this.tex.generateMipmaps = false; this.tex.colorSpace = THREE.SRGBColorSpace;
        this.scrMat = new THREE.MeshBasicMaterial({ map: this.tex, toneMapped: false }); scr.material = this.scrMat;
        // Keep the simulation going for nearby machines. Rasterize the demo
        // once, immediately before an actual screen draw, even after a long
        // frame with several physics substeps. Off-screen screens pay no upload.
        this.screen = scr;
        const eye=new THREE.Vector3();
        scr.onBeforeRender = (renderer,scene,camera) => {
          if (!this.screenDirty || this.playing) return;
          // FrontSide planes are culled on the GPU after the upload.
          // Keep the pending frame for when the screen faces the camera.
          if(camera?.isPerspectiveCamera && scr.worldToLocal(eye.setFromMatrixPosition(camera.matrixWorld)).z<=0)return;
          this.screenDirty = false;
          this.machine.draw();
          this.tex.needsUpdate = true;
        };
        this.machine.update(0.016, null); this.machine.draw(); this.tex.needsUpdate = true;
      } catch (e) { this.tex = null; }
    }
  }
  // Cabinet materials can be shared across instances. Give the two painted
  // panels their own finish before changing colour, and reuse it on toggles.
  refreshPrizes() {
    const { skin = '', decor = '' } = this.ctx.save?.data?.arcadePrizes || {};
    if (this.skin !== skin && (skin || this.skin)) {
      this.skin = skin;
      this.object3D.traverse(m => {
        if (m.name !== 'arcade-panel') return;
        if (!this.panel) this.panel = m.material.clone();
        this.panel.color.set(paintFor(skin) || 0x2a1850);
        m.material = this.panel;
      });
    }
    if (this.decor !== decor) {
      this.decor = decor;
      this.clearCharm();
      if (!paintFor(decor)) return;
      const g = this.charm = new THREE.Group();
      const mat = new THREE.MeshStandardMaterial({ color:paintFor(decor), emissive:paintFor(decor), emissiveIntensity:0.4 });
      for (let i=-1;i<=1;i++) {
        const geo = decor==='orbit' ? new THREE.TorusGeometry(.29,.024,6,24) :
          decor==='gems' ? new THREE.OctahedronGeometry(.15) : new THREE.ConeGeometry(.19,.35,5);
        const piece = new THREE.Mesh(geo,mat);
        if (decor==='orbit') piece.rotation.set(i*.65,i*.9,0);
        else piece.position.set(.32*i,i===0?.1:0,0);
        g.add(piece);
      }
      g.position.y=2.85;
      this.object3D.add(g);
    }
    if (this.charm) {
      this.charm.position.y=2.85+Math.sin(this.t*2)*.06;
      this.charm.rotation.y=this.t*.8;
    }
  }
  clearCharm() {
    if(!this.charm) return;
    this.charm.removeFromParent();
    this.charm.children[0].material.dispose();
    for(const m of this.charm.children) m.geometry.dispose();
    this.charm=null;
  }
  onTarget(score) {
    const ctx = this.ctx;
    try { ctx.signals?.set(this.channel, true); } catch (e) {}
    try { ctx.game?.toast?.(`High score goal ${this.target} reached!`); ctx.audio?.play('win', { pos: this.pos }); ctx.particles?.burst('confetti', this.world(0, 2.4, 0.3), { count: 40 }); } catch (e) {}
    try { ctx.objectives?.report?.('arcade_goal', { tag: this.machine.game.id, n: 1 }); } catch (e) {}
  }
  updateSound(){
    const listening=this.playing&&this.machine.game.id==='beat_tapper';
    if(listening&&!this.restoreSound)this.restoreSound=suppressScore();
    if(!listening&&this.restoreSound){this.restoreSound();this.restoreSound=null}
  }
  onMount(p) {
    this.playing = true; this.machine.practice = false; this.machine.audible = true;
    // Walking forward to the cabinet must not select practice by accident.
    this.mem = {dy: this.ctx.input?.move?.z > .5 ? 1 : 0};
    if (this.machine.mode === 'over') { this.machine.mode = 'title'; this.machine.modeT = 0; }
    const g = this.machine.game;
    this.updateSound();
    this.arcadeOverlay = openArcade(this.machine, { title: this.machine.games.length > 1 ? 'MULTICADE' : g.title, color: g.color || hex(this.color), target: this.target, onBack: () => { try { if (this.playing) this.ctx.player?.dismount?.(); } catch (e) {} } });
    try { this.ctx.game?.toast?.(arcadeHintText()); } catch (e) {}
  }
  onDismount() {
    this.arcadeOverlay=false; this.screenDirty=true;
    this.playing = false; this.machine.audible = false;
    this.updateSound();
    if (this.machine.mode === 'play' && !this.desk && this.machine.score>0) this.machine._over();
    if (['play','calibration','records'].includes(this.machine.mode)) { this.machine.mode = 'title'; this.machine.modeT = 0; }
    closeArcade(this.machine);
  }
  presentArcade(){
    if(!this.pendingDraw)return;
    this.pendingDraw=false;
    this.machine.draw();
    this.tex.needsUpdate=true;
  }
  drive(input, dt) {
    const pad = padFrom(input, this.mem);
    const gi = this.machine.gi;
    this.machine.update(dt, pad);
    if(gi!==this.machine.gi){this.updateSound();setArcadeTitle('MULTICADE',this.machine.game.color)}
    if (this.stick) { this.stick.rotation.z = -pad.x * 0.4; this.stick.rotation.x = pad.y * 0.4; }
    if (this.btns) { const b0 = this.btns.children[0]; if (b0) b0.position.y = pad.aHeld ? -0.02 : 0; const b1 = this.btns.children[1]; if (b1) b1.position.y = pad.bHeld ? -0.02 : 0; }
  }
  step(dt, ctx) {
    this.refreshPrizes();
    if (this.mq) this.mq.scale.y = 1 + Math.sin(this.t * 4) * 0.03;
    if (!this.tex) return;
    if (this.playing) {
      if ((this.syncT = (this.syncT || 0) - dt) <= 0) { this.syncT = 0.2; syncArcade(); }
      this.drawAcc += dt;
      if (this.drawAcc >= 1 / 60) { this.drawAcc = 0; if(this.arcadeOverlay && ctx.worldRef?.deps?.dom) this.pendingDraw=true;
        else {this.machine.draw();this.tex.needsUpdate=true;} }
      return;
    }
    // attract mode: demo-play at ~20 Hz while the player is nearby
    this.acc += dt;
    if (this.acc < 0.05) return;
    const p = ctx.player; if (!p?.pos || p.pos.distanceToSquared(this.pos) > 30 * 30) { this.acc = 0; return; }
    this.acc -= .05;
    this.machine.update(.05, null);
    this.screenDirty = true;
  }
  dispose() {
    this.machine.audible=false;
    this.restoreSound?.();this.restoreSound=null;
    try { if (this.playing) closeArcade(this.machine); } catch (e) {}
    if (this.screen) this.screen.onBeforeRender = () => {};
    this.clearCharm(); this.panel?.dispose();
    try { this.tex?.dispose(); this.scrMat?.dispose(); } catch (e) {}
  }
}

export function cabinetDef(game) {
  const multi = !game, id = multi ? 'multi' : game.id, color = COLS[id] ?? 0xff9a2e;
  const title = multi ? 'Multicade' : game.title.split(' ').map((w) => w[0] + w.slice(1).toLowerCase()).join(' ');
  return {
    id: 'fun_arcade_' + id, category: 'contraptions', label: `Arcade: ${title}`, tier: multi ? 1 : 0,
    description: multi ? 'Arcade cabinet with all eight mini-games (left/right on the title screen picks). Action to play.' : `Arcade cabinet: ${game.blurb.toLowerCase()}. Press action next to it to play; reach the goal score to fire the channel.`,
    size: [CAB.w, CAB.h, CAB.d], scaleMode: 'uniform', scaleLimits:[.65,2], tags: ['arcade', 'game', 'minigame', 'cabinet', 'fun', id],
    props: {
      ...(multi ? { prizeDesk:{ type:'bool', label:'Prize desk instead of games', default:false } } : {}),
      board:{ type:'text', label:'Scoreboard name (blank for shared scores)', default:'' },
      tournament:{type:'text',label:'Tournament date (YYYY-MM-DD)',default:'',tip:'Keep a separate ranked board for one calendar date. Blank plays the ordinary board every day.'},
      practicePercent:{ type:'number', label:'Practice speed (%)', default:75, min:40, max:95, step:5 },
      ...(multi || game.id === 'beat_tapper' ? {
        beatSong:{type:'text',label:'Beat Tapper song',default:'',tip:'Mark a Music Room lane, then choose its song. Blank plays the original tunes.'},
        tapOffset:{ type:'number', label:'Tap delay (ms)', default:0, min:-150,max:150,step:5 } } : {}),
      medals:{ type:'bool', label:'Show medal targets', default:false },
      target: { type: 'number', label: 'Goal score (0 = none)', default: 0, min: 0, step: 10,
        ...(multi || game.id==='beat_tapper' ? {soft:[0,5000],hard:[0,1000000],max:1000000,
          tip:'Type a higher score for longer songs. The chart shows the most a perfect run can earn.'} : {max:5000}) },
      channel: { type: 'channel', label: 'Goal channel', default: 'A' },
    },
    buildMesh: (part, kit) => cabinetMesh(kit, color),
    colliders: () => [box(CAB.w, CAB.h, CAB.d)],
    create: (part, ctx) => new Cabinet(part, ctx, multi ? GAMES : [game], color),
  };
}
export const ARCADE_DEFS = () => [...GAMES.map((g) => cabinetDef(g)), cabinetDef(null)];
