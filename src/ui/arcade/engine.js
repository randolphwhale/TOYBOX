// W3-fun (W3-14). Tiny 2D arcade engine shared by every cabinet game.
// - One ArcadeMachine per cabinet: owns a 160x144 canvas (also used as the cabinet's CanvasTexture), title / play / over
//   states, persistent high scores (localStorage toybox.arcade.v1), attract mode (the game demo-plays itself) and a
//   target-score callback.
// - Games are plain objects: { id, title, blurb, color, init(api) -> state, update(s, dt, pad, api), draw(s, g, api) }.
//   pad = {x, y (up +), left, right, up, down (edges), a (jump edge), aHeld, b (crouch edge), bHeld, demo}. In attract
//   mode pad.demo is true and games steer themselves.
// - padFrom(input, mem) converts play/Input.js fields (move, jump, crouch) into a pad (edges from the stick).
// Nothing touches the DOM at import time; machines created without a document run headless (no canvas).
import {latency,rememberLatency,boardKey,currentEvent,canView,beginCalibration,updateCalibration,drawCalibration,drawRecords} from './sessions.js';
import { goals, medals, rank, wallet } from './prizes.js';
import { sfx } from '../../audio/Sfx.js';
import {tapInstrument} from '../../audio/musicEngine.js';

export const GW = 160, GH = 144;

// ---------- 3x5 pixel font ----------
const RAW = {
  A: '010101111101101', B: '110101110101110', C: '011100100100011', D: '110101101101110', E: '111100110100111', F: '111100110100100',
  G: '011100101101011', H: '101101111101101', I: '111010010010111', J: '001001001101010', K: '101101110101101', L: '100100100100111',
  M: '101111111101101', N: '110101101101101', O: '010101101101010', P: '110101110100100', Q: '010101101110011', R: '110101110101101',
  S: '011100010001110', T: '111010010010010', U: '101101101101111', V: '101101101101010', W: '101101111111101', X: '101101010101101',
  Y: '101101010010010', Z: '111001010100111', 0: '111101101101111', 1: '010110010010111', 2: '110001010100111', 3: '110001010001110',
  4: '101101111001001', 5: '111100110001110', 6: '011100111101111', 7: '111001010010010', 8: '111101111101111', 9: '111101111001110',
  ':': '000010000010000', '!': '010010010000010', '.': '000000000000010', '-': '000000111000000', '+': '000010111010000', '/': '001001010100100',
  '?': '110001010000010', "'": '010010000000000', '*': '000101111010000', '<': '001010100010001', '>': '100010001010100', '=': '000111000111000',
  ',': '000000000010100', '%': '101001010100101', '#': '101111101111101',
};
const FONT = {}; for (const k in RAW) FONT[k] = [...RAW[k]].map((c) => c === '1');
export function textW(str, s = 1) { return String(str).length * 4 * s - s; }
export function text(g, str, x, y, col = '#fff', s = 1, align = 'left') {
  if (!g) return;
  str = String(str).toUpperCase();
  if (align === 'center') x -= textW(str, s) / 2; else if (align === 'right') x -= textW(str, s);
  x = Math.round(x); y = Math.round(y);
  g.fillStyle = col;
  for (let i = 0; i < str.length; i++) {
    const gl = FONT[str[i]]; if (!gl) continue;
    for (let p = 0; p < 15; p++) if (gl[p]) g.fillRect(x + i * 4 * s + (p % 3) * s, y + ((p / 3) | 0) * s, s, s);
  }
}
// outlined text for titles
export function textO(g, str, x, y, col, s = 1, align = 'left', out = '#000') {
  for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [1, 1]]) text(g, str, x + dx, y + dy, out, s, align);
  text(g, str, x, y, col, s, align);
}
export const rect = (g, x, y, w, h, c) => { if (!g) return; g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
export const circ = (g, x, y, r, c) => { if (!g) return; g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); };
export const PENTA = [0, 2, 4, 7, 9];
export const penta = (i) => PENTA[((i % 5) + 5) % 5] + 12 * Math.floor(i / 5);

// ---------- input ----------
export function padFrom(input, mem) {
  const m = input?.move || { x: 0, z: 0 };
  const x = Math.abs(m.x) > 0.3 ? m.x : 0, y = Math.abs(m.z) > 0.3 ? m.z : 0;
  const pad = mem.pad || (mem.pad = {});
  const dx = x > 0.5 ? 1 : x < -0.5 ? -1 : 0, dy = y > 0.5 ? 1 : y < -0.5 ? -1 : 0;
  pad.x = x; pad.y = y; pad.demo = false;
  pad.left = dx === -1 && mem.dx !== -1; pad.right = dx === 1 && mem.dx !== 1;
  pad.up = dy === 1 && mem.dy !== 1; pad.down = dy === -1 && mem.dy !== -1;
  mem.dx = dx; mem.dy = dy;
  pad.a = !!input?.jump?.pressed; pad.aHeld = !!input?.jump?.held;
  pad.b = !!input?.crouch?.pressed; pad.bHeld = !!input?.crouch?.held;
  return pad;
}
const DEMO_PAD = { x: 0, y: 0, left: false, right: false, up: false, down: false, a: false, aHeld: false, b: false, bHeld: false, demo: true };
const IDLE_PAD = { x: 0, y: 0, left: false, right: false, up: false, down: false, a: false, aHeld: false, b: false, bHeld: false, demo: false };

// ---------- high scores ----------
const HS_KEY = 'toybox.arcade.v1';
let HS = null;
function hs() { if (HS) return HS; HS = {}; try { HS = JSON.parse(localStorage.getItem(HS_KEY) || '{}') || {}; } catch (e) { HS = {}; } return HS; }
function saveHs() { try { localStorage.setItem(HS_KEY, JSON.stringify(HS || {})); } catch (e) {} }

// ---------- machine ----------
let seedN = 1;
export class ArcadeMachine {
  // games: array of game objects (more than one = multicade: left/right on the title screen picks)
  constructor(games, opts = {}) {
    this.games = games.filter(Boolean); this.gi = 0; this.opts = opts;
    this.canvas = null; this.g = null;
    if (typeof document !== 'undefined' && document.createElement) {
      try { this.canvas = document.createElement('canvas'); this.canvas.width = GW; this.canvas.height = GH; this.g = this.canvas.getContext('2d'); if (this.g) this.g.imageSmoothingEnabled = false; } catch (e) { this.canvas = null; this.g = null; }
    }
    this.mode = 'title'; this.t = 0; this.modeT = 0; this.score = 0; this.best = 0; this.targetHit = false; this.target = opts.target || 0;
    this.s = null; this.seed = (seedN++ * 7919) % 100000; this.demoS = null; this.dirty = true;
    this.practice=!!opts.practiceOnly;
    this.latency=this.games.some(game=>game.id==='beat_tapper')?latency():0;
    this.entry=null;this.complete=false;
    this.practiceRate = Math.min(.95, Math.max(.4, (+opts.practicePercent || 75) / 100));
    this.api = this._api();
    this._newDemo();
  }
  set audible(value){
    if(!value){this.voice?.dispose();this.voice=null}
    if(value&&!this._audible&&this.games.some(g=>g.id==='beat_tapper'))this.latency=latency();
    this._audible=!!value;
  }
  get audible(){return !!this._audible}
  get game() { return this.games[this.gi] || this.games[0]; }
  _api() {
    const m = this;
    let r = this.seed || 1;
    return {
      W: GW, H: GH, text, textO, rect, circ, penta, textW,
      rnd: () => { r = (r * 16807) % 2147483647; return (r - 1) / 2147483646; },
      score: (n) => { if (m.mode !== 'play' || m._demo) return; m.score += n; m._checkTarget(); },
      lose: () => { if (m._demo) { m._newDemo(); return; } if (m.mode === 'play') m._over(); },
      sfx: (name, pitch = 1, vol = 0.6) => { if (!m._demo && m.audible) { try { sfx.play(name, { pitch, volume: vol }); } catch (e) {} } },
      note: (semi, voice = 'chip', vol = 0.6, dur = 0.18) => { if (!m._demo && m.audible) { try { sfx.note(semi, voice, { volume: vol, dur }); } catch (e) {} } },
      get demo() { return !!m._demo; },
      tap(note){
        if(m._demo||!m.audible||!m.opts.chart)return;
        try{
          m.voice||=tapInstrument();
          m.voice?.strike(m.opts.chart,note,m.practice?m.practiceRate:1);
        }catch{} // score and judgement still work with no device
      },
      get chart(){return m.opts.chart||null},
      get offset(){
        const delay=Math.min(.25,Math.max(-.25,((+m.opts.tapOffset||0)+m.latency)/1000));
        return m._demo?0:delay*(m.practice?m.practiceRate:1);
      },
      complete(){
        if(m._demo)m._newDemo();
        else if(m.mode==='play'){m.complete=true;m._over()}
      },
      resetTune() { r = 72619; },
      get t() { return m.t; },
    };
  }
  _newDemo() { this._demo = true; try { this.demoS = this.game.init(this.api); } catch (e) { console.error('[arcade init]', e); this.demoS = {}; } this._demo = false; }
  _checkTarget() {
    if (!this.practice && !this.targetHit && this.target > 0 && this.score >= this.target) { this.targetHit = true; try { this.opts.onTarget?.(this.score); } catch (e) { console.error(e); } }
  }
  _scores() {
    const save = this.opts.save;
    return save?.active ? (save.data.arcadeBest ||= {}) : hs();
  }
  board() {
    // A tournament can roll into tomorrow while a game is still running.
    // The title and the next run select a new board. The active run keeps
    // the board on which the player actually started.
    return (this.mode==='play'||this.mode==='over')&&this.entry?this.entry:
      boardKey(this,this.practice,this.practice?'':currentEvent(this.opts));
  }
  _over() {
    this.mode = 'over'; this.modeT = 0;
    const id = this.board(), H = this._scores();
    if (this.score > (H[id] || 0)) { H[id] = this.score; if (this.opts.save?.active) this.opts.save.commit(); else saveHs(); this.newBest = true; } else this.newBest = false;
    if (this.audible) { try { sfx.play(this.newBest||this.complete ? 'win' : 'die', { volume: 0.5 }); } catch (e) {} }
    try { if (!this.practice) this.opts.onOver?.(this.score); } catch (e) {}
  }
  start() {
    this.entry=boardKey(this,this.practice,this.practice?'':currentEvent(this.opts));
    this.complete=false;
    this.mode = 'play'; this.targetHit = false; this.modeT = 0; this.score = 0;
    try { this.s = this.game.init(this.api); } catch (e) { console.error('[arcade init]', e); this.s = {}; }
    if (this.audible) { try { sfx.play('arcade', { volume: 0.6 }); } catch (e) {} }
  }
  hiscore() { return this._scores()[this.board()] || 0; }
  // pad null = attract/idle. audible = the player is at this cabinet.
  update(dt, pad) {
    this.t += dt; this.modeT += dt; this.dirty = true;
    const G = this.game;
    if(this.mode==='calibration'){
      if(pad)updateCalibration(this,pad);
      return;
    }
    if(this.mode==='records'){
      if(!pad||this.modeT<.16)return;
      if(pad.up||pad.down){this.mode='title';this.modeT=0}
      else if(G.id==='beat_tapper'){
        if(pad.a)beginCalibration(this);
        else if(pad.b){this.latency=0;this.durable=rememberLatency(0)}
      }
      return;
    }
    if(pad&&pad.down&&this.mode==='title'&&this.modeT>.2&&!this.opts.desk&&canView(this)){
      this.mode='records';this.modeT=0;return;
    }
    if (pad && !this.opts.desk && this.mode !== 'play' && this.modeT > .2 && (pad.up || (pad.down && this.mode === 'over'))) {
      if (pad.up&&!this.opts.practiceOnly) this.practice = !this.practice;
      this.mode = 'title'; this.modeT = 0;
      if (this.audible) sfx.play('blip', {pitch:this.practice ? .8 : 1.3});
      return;
    }
    if (this.mode === 'title' || !pad) {
      if (this.mode !== 'title' && !pad) { /* left mid-game: keep state frozen */ return; }
      this._demo = true; try { G.update(this.demoS, Math.min(dt, 1 / 20), DEMO_PAD, this.api); } catch (e) { if (!this._errd) { this._errd = true; console.error('[arcade ' + G.id + ']', e); } } this._demo = false;
      if (pad) {
        if (this.games.length > 1 && (pad.left || pad.right)) { this.gi = (this.gi + (pad.right ? 1 : this.games.length - 1)) % this.games.length; this._newDemo(); if (this.audible) sfx.play('blip', { pitch: 1.3 }); }
        else if ((pad.a || pad.b) && this.modeT > 0.2) this.start();
      }
      return;
    }
    if (this.mode === 'play') {
      try { G.update(this.s, Math.min(dt, 1 / 20) * (this.practice ? this.practiceRate : 1), pad || IDLE_PAD, this.api); } catch (e) { if (!this._errd) { this._errd = true; console.error('[arcade ' + G.id + ']', e); } this._over(); }
      return;
    }
    if (this.mode === 'over' && pad && (pad.a || pad.b) && this.modeT > 0.8) this.start();
  }
  draw() {
    const g = this.g; if (!g) return;
    this.dirty = false;
    const G = this.game, A = this.api;
    g.save();
    try {
      if(this.mode==='calibration')drawCalibration(this,g);
      else if(this.mode==='records')drawRecords(this,g);
      else if (this.mode === 'play') { G.draw(this.s, g, A); if (!this.opts.desk) text(g, String(this.score).padStart(5, '0'), 2, 2, '#fff'); if (this.practice) text(g, 'PRACTICE', 80, 2, '#8affd7', 1, 'center'); else if (this.target > 0) text(g, (this.targetHit ? 'GOAL OK ' : 'GOAL ') + this.target, GW / 2, 2, this.targetHit ? '#7dff6a' : '#ffd23f', 1, 'center'); }
      else {
        this._demo = true; G.draw(this.demoS, g, A); this._demo = false;
        rect(g, 0, 0, GW, GH, 'rgba(10,6,30,0.55)');
        if (this.mode === 'title') {
          const bob = Math.sin(this.t * 3) * 2;
          textO(g, G.title, GW / 2, 34 + bob, G.color || '#ffd23f', 2, 'center');
          const track=G.id==='beat_tapper'&&this.opts.chart;
          const subtitle=track?track.name.slice(0,29)+' '+track.bpm+' BPM':
            G.id==='beat_tapper'&&this.opts.chartError?'CHECK SONG. USING HOUSE TUNE':G.blurb||'';
          text(g,subtitle,GW/2,55,'#d8e4ff',1,'center');
          if(canView(this)){
            const label=G.id==='beat_tapper'?'DOWN FOR RECORDS AND TAP SYNC':'DOWN FOR MEDAL SHELF';
            text(g,label,80,77,'#ffdda7',1,'center');
            if(!this.practice&&currentEvent(this.opts))text(g,'TOURNAMENT',80,20,'#8cfce5',1,'center');
          }
          if (!this.opts.desk) text(g, this.practice ? 'PRACTICE ' + Math.round(this.practiceRate * 100) + '%'+(this.opts.practiceOnly?'':'    UP FOR RANKED') : 'UP FOR PRACTICE', 80, 66, '#94ffe8', 1, 'center');
          if (Math.floor(this.t * 2.5) % 2 === 0) text(g, 'PRESS JUMP', GW / 2, 84, '#fff', 1, 'center');
          text(g, 'HI ' + this.hiscore(), GW / 2, 100, '#ffd23f', 1, 'center');
          if (this.practice) text(g, 'NO TICKETS OR GOALS', 80, 112, '#94ffe8', 1, 'center');
          else if (this.opts.medals && goals[G.id]) {
            const [b,s,t]=goals[G.id];
            text(g, 'B '+b+'   S '+s+'   G '+t, 80, 113, '#ffe296', 1,'center');
            text(g, medals[rank(G.id,this.hiscore())] || 'NO MEDAL YET',80,125,'#8effd0',1,'center');
          } else if (this.target > 0) text(g, 'GOAL ' + this.target, GW / 2, 110, '#7dff6a', 1, 'center');
          if (this.games.length > 1) text(g, '< ' + (this.gi + 1) + '/' + this.games.length + ' >', GW / 2, 135, '#ff7ab8', 1, 'center');
        } else {
          textO(g,this.complete?'SONG CLEAR':'GAME OVER',GW/2,36,this.complete?'#91ffdf':'#ff5a6a', 2, 'center');
          text(g, 'SCORE ' + this.score, GW / 2, 62, '#fff', 1, 'center');
          text(g, this.newBest ? 'NEW BEST!' : 'HI ' + this.hiscore(), GW / 2, 74, '#ffd23f', 1, 'center');
          if (this.practice) text(g, 'PRACTICE ONLY', 80, 88, '#94ffe8', 1, 'center');
          else if (this.opts.medals && goals[G.id]) {
            text(g,(medals[rank(G.id,this.score)]||'NO MEDAL')+'   '+wallet(this.opts.save).left+' TICKETS',80,88,'#ffde67',1,'center');
          } else if (this.targetHit) text(g, 'GOAL REACHED!', GW / 2, 88, '#7dff6a', 1, 'center');
          if (!this.opts.desk) text(g,'DOWN FOR TITLE',80,123,'#94ffe8',1,'center');
          if (this.modeT > 0.8 && Math.floor(this.t * 2.5) % 2 === 0) text(g, 'JUMP TO RETRY', GW / 2, 108, '#fff', 1, 'center');
        }
      }
    } catch (e) { if (!this._derr) { this._derr = true; console.error('[arcade draw ' + G.id + ']', e); } }
    g.restore();
    // scanlines
    g.fillStyle = 'rgba(0,0,0,0.12)'; for (let y = 0; y < GH; y += 2) g.fillRect(0, y, GW, 1);
  }
}
