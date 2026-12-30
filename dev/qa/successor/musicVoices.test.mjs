// The Music Room's instruments, played for real by the browser's sound engine (offline, so a second of music takes a few milliseconds):
// each is as loud as the others by default, in tune, sounds at once, ends without a click, and every built-in theme is balanced.
//   node dev/qa/successor/musicVoices.test.mjs [--suggest] [--url http://localhost:5173]
// --suggest prints the numbers for src/audio/levels.js and the drum kits; --url measures a running `npm run dev` instead of a build.
import { openApp, ensureDist, puppeteer, flag, opt } from '../lib.mjs';
const suggest = flag('suggest');
let fail = 0; const ok = (name, bad, note = '') => { if (bad.length) fail++; console.log(`${bad.length ? 'FAIL' : 'PASS'} ${name}${note ? ` (${note})` : ''}`); for (const b of bad) console.log('  - ' + b); };
let page, close;
if (opt('url')) {
  const b = await (await puppeteer()).launch({ headless: 'shell', args: ['--no-sandbox'] }); page = await b.newPage(); close = () => b.close();
  await page.goto(opt('url') + '/src/audio/tracks.js'); await page.evaluate(() => import('/src/audio/Sfx.js'));
} else { const app = await openApp(ensureDist()); page = app.pg; close = app.close; }
const measured = await page.evaluate(async () => {
  const E = globalThis.__tbAudio.engine, RATE = 44100;
  const samples = (wav) => { const v = new DataView(wav.buffer), n = (wav.length - 44) / 4, l = new Float32Array(n); for (let i = 0; i < n; i++) l[i] = (v.getInt16(44 + i * 4, true) + v.getInt16(46 + i * 4, true)) / 64400; return l; };
  // perceived loudness, ITU-R BS.1770: weighted for the ear, 0.4 s windows, quiet windows left out. -> [whole, loudest window]
  const biquad = (x, b0, b1, b2, a1, a2) => { const y = new Float64Array(x.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = 0; i < x.length; i++) { const v = b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v; } return y; };
  const loud = (x) => {
    const y = biquad(biquad(x, 1.5308, -2.651, 1.1692, -1.6637, 0.7126), 1, -2, 1, -1.98917, 0.9892), n = Math.round(0.4 * RATE), h = n / 4, z = [];
    const sum = new Float64Array(y.length + 1); for (let i = 0; i < y.length; i++) sum[i + 1] = sum[i] + y[i] * y[i];
    for (let i = 0; i + n < y.length; i += h) z.push(2 * (sum[i + n] - sum[i]) / n); // both ears
    const db = (v) => -0.691 + 10 * Math.log10(v + 1e-12), mean = (a) => a.reduce((p, q) => p + q, 0) / (a.length || 1), heard = z.filter((v) => db(v) > -70), gate = db(mean(heard)) - 10;
    return [db(mean(heard.filter((v) => db(v) > gate))), db(Math.max(...z))];
  };
  const song = (voice, notes, bpm = 112) => ({ version: 2, levels: 1, name: 't', bpm, sig: 4, order: [0], tracks: [{ voice, volume: 0.85, notes: notes.map((n) => ({ pattern: 0, velocity: 1, delay: 0, ...n })) }] });
  const play = async (...a) => samples(await E.renderWave(song(...a)));
  const line = [0, 4, 7, 12, 7, 4, 2, 0], riff = (o) => Array.from({ length: 16 }, (_, i) => ({ step: i * 2, pitch: line[i % 8] + o, length: 2 }));
  // cents off the wanted pitch, by how fast the note turns against a pure one
  const cents = (x, from, to, hz) => { const N = 4, w = 2 * Math.PI / RATE, len = Math.floor((to - from) * RATE / N), ph = [];
    for (let k = 0; k < N; k++) { let re = 0, im = 0; const a = Math.floor(from * RATE) + k * len; for (let i = 0; i < len; i++) { const win = Math.sin(Math.PI * i / len) ** 2, p = w * hz * (a + i); re += x[a + i] * win * Math.cos(p); im -= x[a + i] * win * Math.sin(p); } ph.push(Math.atan2(im, re)); }
    let turn = 0; for (let k = 1; k < N; k++) turn += ((ph[k] - ph[k - 1] + 3 * Math.PI) % (2 * Math.PI)) - Math.PI; return 1200 * Math.log2(1 + turn / (N - 1) / (len / RATE) / (2 * Math.PI) / hz); };
  const out = { voices: {}, kits: {}, themes: {}, remix: {} };
  const kits = E.KIT_NAMES, each = async (list, fn) => { const left = [...list]; await Promise.all([1, 2, 3].map(async () => { while (left.length) await fn(left.shift()); })); };
  const voices = [...E.MUSIC_VOICES, 'custom']; for (const v of voices) out.voices[v] = { riff: {} }; for (const t of E.TRACK_LIST) out.themes[t.id] = {};
  await each(voices, async (v) => {
    const r = out.voices[v];
    for (const o of [-24, -12, 0, 12]) r.riff[o] = loud(await play(v, riff(o)))[0];
    const held = await play(v, [{ step: 0, pitch: 0, length: 12 }], 60), hz = 261.6256 * ({ whistle: 2, cat: 2, rubber_duck: 2, bell: 2 }[v] || 1); // these sound octaves up
    r.cents = v === 'rubber_duck' ? cents(held, 0.07, 0.16, hz) : cents(held, 0.2, 0.6, hz); // a squeak is over by then, and swoops all the while
    // how soon a short note is heard: the time to a third of its loudest moment
    const short = await play(v, [{ step: 0, pitch: 0, length: 1 }], 120); let top = 0; const env = [];
    for (let i = 0; i + 88 < short.length; i += 88) { let e = 0; for (let k = 0; k < 88 * 3 && i + k < short.length; k++) e = Math.max(e, Math.abs(short[i + k])); env.push(e); top = Math.max(top, e); }
    r.late = env.findIndex((e) => e > top / 3) * 2; r.peak = top;
    // a click: the sound jumps where it should be dying away
    r.click = 0; for (const len of [0.5, 1, 2]) { const x = await play(v, [{ step: 0, pitch: 0, length: len }], 120); let m = 0; for (const s of x) m = Math.max(m, Math.abs(s));
      let k = x.length - 1; while (k > 0 && Math.abs(x[k]) < 1e-4) k--; r.click = Math.max(r.click, Math.abs(x[k]) / m); // the last thing heard
    }
  });
  for (const v of ['drum', ...kits]) { out.kits[v] = []; for (let k = 0; k < 8; k++) out.kits[v].push(loud(await play(v, [{ step: 0, pitch: k, length: 1 }]))[1]); }
  out.notes = {}; const { sfx } = globalThis.__tbAudio; // note blocks, floor pianos, sequencers
  for (const v of sfx.NOTE_VOICES) { const c = new OfflineAudioContext(1, RATE * 4, RATE); [0, 2, 4, 7, 9, 12, 9, 7].forEach((n, i) => sfx.noteSound(v)(c.destination, i * 0.4, 261.6256 * 2 ** (n / 12), 0.35, 0.28)); out.notes[v] = loud((await c.startRendering()).getChannelData(0))[0]; }
  await each(E.TRACK_LIST, async (t) => {
    const r = out.themes[t.id]; for (const [k, only] of Object.entries({ all: null, lead: ['lead'], bass: ['bass'], pad: ['pad'], arp: ['arp'] })) r[k] = loud((await E.renderTheme(t.id, { bars: 4, only }))[0])[0];
    r.arpOn = (E.TRACKS[t.id].mix.arp || 0) > 0 && E.TRACKS[t.id].arp !== 'none';
    r.remix = loud(samples(await E.renderWave(E.remixOf(t.id))))[0];
  });
  return out;
});
await close();
const BASS = new Set(['sub', 'pluck_bass', 'upright', 'pizz_bass', 'saw_bass', 'tuba', 'chip_bass', 'plain_bass', 'electric_bass', 'timpani']);
const AIM = -26.4, BASS_AIM = -24.9, mean = (a) => a.reduce((p, q) => p + q, 0) / a.length;
const NOTE_AIM = -23;
const KIT_AIM = { drum: [-23, -27, -33, -25, -28, -32, -32, -28], club_drums: [-23, -27, -33, -25, -28, -32, -30, -28], hand_drums: [-24.5, -27, -33, -23.5, -27, -32, -30, -31], kitchen_drums: [-23.5, -27, -32, -27, -29, -32, -29, -28] };
const list = Object.entries(measured.voices), level = (v, r) => (BASS.has(v) ? mean([r.riff[-24], r.riff[-12]]) - BASS_AIM : mean([r.riff[-12], r.riff[0], r.riff[12]]) - AIM);
if (suggest) {
  console.log('LEVEL is multiplied by:'); console.log(JSON.stringify(Object.fromEntries(list.map(([v, r]) => [v, +(10 ** (-level(v, r) / 20)).toFixed(3)]))));
  for (const [k, a] of Object.entries(measured.kits)) console.log(k, 'multiplied by', JSON.stringify(a.map((x, i) => +(10 ** ((KIT_AIM[k][i] - x) / 20)).toFixed(3))));
  console.log('notes multiplied by', JSON.stringify(Object.fromEntries(Object.entries(measured.notes).map(([v, x]) => [v, +(10 ** ((NOTE_AIM - x) / 20)).toFixed(3)]))));
  for (const [t, r] of Object.entries(measured.themes)) console.log(t.padEnd(12), Object.entries(r).map(([k, x]) => `${k} ${typeof x === 'number' ? x.toFixed(1) : x}`).join('  '));
}
const f = (x) => x.toFixed(1);
ok('every instrument is as loud as the others by default', list.filter(([v, r]) => Math.abs(level(v, r)) > 1.5).map(([v, r]) => `${v} is ${f(level(v, r))} dB off`), `${list.length} instruments`);
ok('and stays near it up and down the keyboard', list.filter(([, r]) => { const a = [r.riff[-12], r.riff[0], r.riff[12]]; return Math.max(...a) - Math.min(...a) > 6; }).map(([v, r]) => `${v}: ${[-12, 0, 12].map((o) => f(r.riff[o])).join(', ')}`));
ok('every drum can be heard beside the kick', Object.entries(measured.kits).flatMap(([k, a]) => a.map((x, i) => [k, i, x - KIT_AIM[k][i]])).filter((x) => Math.abs(x[2]) > 1.5).map(([k, i, x]) => `${k}, sound ${i + 1}: ${f(x)} dB off`));
ok('note blocks are as loud with every voice', Object.entries(measured.notes).filter(([, x]) => Math.abs(x - NOTE_AIM) > 2).map(([v, x]) => `${v}: ${f(x - NOTE_AIM)} dB off`));
ok('every instrument is in tune', list.filter(([v, r]) => !(Math.abs(r.cents) < (v === 'rubber_duck' ? 20 : 8))).map(([v, r]) => `${v}: ${f(r.cents)} cents`));
ok('a short note sounds at once', list.filter(([, r]) => r.late > 45).map(([v, r]) => `${v}: ${r.late} ms late`));
ok('no note ends in a click', list.filter(([, r]) => r.click > 0.04).map(([v, r]) => `${v}: stops at ${(100 * r.click).toFixed(0)} % of its level`));
const themes = Object.entries(measured.themes);
ok('every theme is as loud as the others', themes.filter(([, r]) => Math.abs(r.all + 20.5) > 3).map(([t, r]) => `${t}: ${f(r.all)}`), themes.map(([, r]) => f(r.all)).sort().filter((x, i, a) => !i || i === a.length - 1).join(' to '));
ok('no theme hides its tune under the bass', themes.filter(([, r]) => r.lead < r.bass - 5).map(([t, r]) => `${t}: the tune is ${f(r.bass - r.lead)} dB below the bass`));
ok('a remix is about as loud as its theme', themes.filter(([, r]) => Math.abs(r.remix - r.all) > 5).map(([t, r]) => `${t}: ${f(r.remix - r.all)} dB`));
console.log(fail ? `${fail} FAILED` : 'All passed'); process.exit(fail ? 1 : 0);
