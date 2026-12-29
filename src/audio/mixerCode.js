// The one node that plays every kept note (see player.js). It runs in the sound thread, so it is a program of its own, kept here as text:
// player.js loads it from the text, and vite.config.js also writes it to assets/sound-mixer.js, for pages that may only load their own files.
export const code = `registerProcessor('toybox-mixer', class extends AudioWorkletProcessor {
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
