// The one player: every note is worked out once, kept, and mixed by a single node that runs as long as the sound device does.
//
// Why: Web Audio wants fresh nodes for every note. Firefox walks past all of them, finished ones too, whenever a note is connected, until
// it happens to clean up, and in a game with a steady frame that can take many minutes. The sound thread then falls behind and crackles
// (w, Dec 2026). With this, the number of nodes ever made depends on how many DIFFERENT notes a level has, not on how long it is played.
//
//   claim(out) / release(out)    a bus that stays for a while (a stem, the effects bus) gets an output of the mixer node
//   play(key, out, t, make, { gain, rate, takes })   sounds make(out, t) at time t. make must depend on nothing but what key says.
//       The first time it runs live, and is written down in the background (OfflineAudioContext, the same nodes, so the same sound).
//       takes: keep this many versions and use them in turn, for sounds that are never twice quite the same.
// Three ways to play what is kept, best first: the mixer node; where a page may not load one, a buffer source of its own; live.
import { S, unhook, onRenew } from './core.js';

const SLOTS = 32, MOST = 60e6, LONGEST = 10, SILENT = 6e-5; // bytes kept in all (a tune needs up to 20 million); seconds; what counts as the end of a note
const code = `registerProcessor('toybox-mixer', class extends AudioWorkletProcessor {
  constructor() { super(); this.kept = new Map(); this.on = []; this.port.onmessage = ({ data: m }) => {
    if (m.keep) this.kept.set(m.keep, m);
    else if (m.drop) this.kept.delete(m.drop);
    else if (m.clear != null) this.on = this.on.filter((v) => v.slot !== m.clear);
    else { const kept = this.kept.get(m.play); if (kept) this.on.push({ pcm: kept.pcm, slot: m.slot, gain: m.gain * kept.scale, rate: m.rate, at: Math.round(m.t * sampleRate), pos: 0 }); } }; }
  process(inputs, outputs) {
    const on = this.on, n = outputs[0][0].length; let left = 0;
    for (let i = 0; i < on.length; i++) {
      const v = on[i], out = outputs[v.slot][0], { pcm, gain, rate } = v, end = pcm.length - 1; let k = v.pos ? 0 : Math.max(0, v.at - currentFrame), p = v.pos;
      if (k < n) { if (rate === 1) for (; k < n && p < end; k++) out[k] += pcm[p++] * gain; else for (; k < n && p < end; k++) { const a = p | 0; out[k] += (pcm[a] + (pcm[a + 1] - pcm[a]) * (p - a)) * gain; p += rate; } v.pos = p; }
      if (p < end) on[left++] = v;
    }
    on.length = left; return true;
  } });`;
export const stats = { live: 0, kept: 0, played: 0, sourced: 0, bytes: 0, mixer: 'none' };
export const notes = new Map(); // key -> { takes: [{ pcm: 16 bit samples, scale }], turn, want, bytes }, least lately used first
let queue = [], busy = false, rate = 0, mixer = null; // mixer: { c, node, slots: [out], has: Set }
const refused = new Set(); let url = null;

export const forgetAll = () => { for (const k of [...notes.keys()]) forget(k); };
function forget(key) { const n = notes.get(key); if (!n) return; stats.bytes -= n.bytes; notes.delete(key); if (mixer) for (let i = 0; i < n.takes.length; i++) if (mixer.has.delete(key + '#' + i)) mixer.node.port.postMessage({ drop: key + '#' + i }); }
// one mixer for each sound device. Until it is there (or if the page forbids it) notes sound another way.
function startMixer(c) {
  if (mixer?.c === c || refused.has(c)) return; refused.add(c); mixer = null;
  if (!c.audioWorklet || typeof AudioWorkletNode === 'undefined') return;
  (async () => {
    for (const make of [() => (url ||= URL.createObjectURL(new Blob([code], { type: 'text/javascript' }))), () => 'data:text/javascript,' + encodeURIComponent(code)]) {
      try { await c.audioWorklet.addModule(make()); } catch (e) { continue; }
      if (S.ctx !== c) return;
      const node = new AudioWorkletNode(c, 'toybox-mixer', { numberOfInputs: 0, numberOfOutputs: SLOTS, outputChannelCount: Array(SLOTS).fill(1) });
      node.onprocessorerror = () => { if (mixer?.node === node) mixer = null; node.disconnect(); stats.mixer = 'failed'; };
      mixer = { c, node, slots: [], has: new Set() }; stats.mixer = 'on'; return;
    }
    stats.mixer = 'refused';
  })().catch(() => { stats.mixer = 'refused'; });
}
onRenew(() => { mixer = null; });
const claimed = new WeakSet();
export function claim(out) { if (out.context === S.ctx) claimed.add(out); return out; }
export function release(out) {
  claimed.delete(out); const i = mixer ? mixer.slots.indexOf(out) : -1; if (i < 0) return;
  mixer.slots[i] = null; mixer.node.port.postMessage({ clear: i }); try { mixer.node.disconnect(out, i); } catch (e) {}
}
function slotOf(out) {
  if (!mixer || mixer.c !== S.ctx || !claimed.has(out)) return -1;
  let i = mixer.slots.indexOf(out); if (i >= 0) return i;
  i = mixer.slots.findIndex((x) => !x); if (i < 0) i = mixer.slots.length; if (i >= SLOTS) return -1;
  mixer.slots[i] = out; mixer.node.connect(out, i); return i;
}

function bufferOf({ pcm, scale }) { const b = S.ctx.createBuffer(1, pcm.length, rate), d = b.getChannelData(0); for (let i = 0; i < pcm.length; i++) d[i] = pcm[i] * scale; return b; }
export const idle = () => !busy && !queue.length; // QA: nothing left to write down
export function play(key, out, t, make, { gain = 1, rate: speed = 1, takes = 1 } = {}) {
  const c = out.context; if (c !== S.ctx) { make(out, t, gain); return; }
  startMixer(c);
  if (rate !== c.sampleRate) { forgetAll(); rate = c.sampleRate; queue = []; }
  let n = notes.get(key);
  if (n) { notes.delete(key); notes.set(key, n); } else notes.set(key, n = { takes: [], turn: 0, want: 0, bytes: 0 });
  const asked = n.want < takes && !n.never && !!globalThis.OfflineAudioContext;
  if (asked) { n.want++; queue.push({ key, make }); write(); }
  if (asked || !n.takes.length) { stats.live++; make(out, t, gain, speed); return; }
  const which = n.turn++ % n.takes.length, id = key + '#' + which, take = n.takes[which], slot = slotOf(out);
  if (slot >= 0) {
    if (!mixer.has.has(id)) { mixer.has.add(id); mixer.node.port.postMessage({ keep: id, pcm: take.pcm, scale: take.scale }); }
    stats.played++; mixer.node.port.postMessage({ play: id, slot, t, gain, rate: speed }); return;
  }
  stats.sourced++; const s = c.createBufferSource(), g = c.createGain(); s.buffer = take.buffer ||= bufferOf(take); s.playbackRate.value = speed; g.gain.value = gain; s.connect(g); g.connect(out); unhook([s], [g]); s.start(t);
}

// ---------- writing notes down ----------
// Notes are laid one after another in one offline run. How long each lasts is only known once its sources have been told to stop, so
// each is first made on a device that never runs.
const PAD = 0.01;
function measure(make) {
  const c = new OfflineAudioContext(1, 1, rate), out = c.createGain(), ends = [];
  for (const kind of ['createOscillator', 'createBufferSource']) { const real = c[kind].bind(c); c[kind] = () => {
    const s = real(), start = s.start.bind(s), stop = s.stop.bind(s), i = ends.push(0) - 1;
    s.start = (...a) => { ends[i] = s.buffer && !s.loop ? (a[0] || 0) + (s.buffer.duration - (a[1] || 0)) / s.playbackRate.value : Infinity; start(...a); };
    s.stop = (t = 0) => { ends[i] = Math.min(ends[i], t); if (Number.isFinite(t)) stop(t); }; return s; }; }
  make(out, 0); return Math.max(0, ...ends);
}
function write() {
  if (busy) return; busy = true;
  setTimeout(async () => {
    const jobs = [], at = []; let long = PAD;
    try {
      while (queue.length && jobs.length < 10 && long < 12) {
        const job = queue.shift(), n = notes.get(job.key); if (!n) continue;
        let secs = 0; try { secs = measure(job.make); } catch (e) { console.warn('[player]', job.key, e); }
        if (!(secs > 0 && secs < LONGEST)) { n.never = true; continue; }
        jobs.push(job); at.push(long); long += secs + PAD;
      }
      if (jobs.length) {
        const c = new OfflineAudioContext(1, Math.ceil(long * rate), rate), was = rate; jobs.forEach((job, i) => job.make(c.destination, at[i]));
        const all = (await c.startRendering()).getChannelData(0);
        if (rate === was) jobs.forEach(({ key }, i) => {
          const n = notes.get(key); if (!n) return; const from = Math.round(at[i] * rate); let to = i + 1 < at.length ? Math.round((at[i + 1] - PAD / 2) * rate) : all.length;
          while (to > from + 64 && Math.abs(all[to - 1]) < SILENT) to--;
          let peak = 1e-9; for (let k = from; k < to; k++) peak = Math.max(peak, Math.abs(all[k]));
          const pcm = new Int16Array(to - from + 1), scale = peak / 32767; for (let k = from; k < to; k++) pcm[k - from] = Math.round(all[k] / scale);
          n.takes.push({ pcm, scale }); n.bytes += pcm.byteLength; stats.bytes += pcm.byteLength; stats.kept++;
        });
        for (const k of [...notes.keys()]) { if (stats.bytes <= MOST) break; forget(k); }
      }
    } catch (e) { for (const { key } of jobs) { const n = notes.get(key); if (n) n.never = true; } console.warn('[player]', e); }
    busy = false; if (queue.length) write();
  }, 30);
}
