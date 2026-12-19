// fx_share. Text share codes: a versioned header, deflate (native CompressionStream when present, pure JS otherwise),
// base64url and a CRC-32 checksum. Pure: no DOM, runs in node (tests) and in sandboxed iframes.
//
// Code layout (v2):   TB2.<K><E>.<len>.<crc>.<body>
//   K    'L' level | 'G' game            E   'z' deflate-raw | 'j' plain UTF-8 JSON
//   len  body length in characters (base 36): a cut-off paste is reported as "truncated, 63 % arrived" instead of "corrupt"
//   crc  CRC-32 (base 36) of the UNPACKED JSON bytes: any changed letter is caught, even one deflate would still accept
//   body base64url (A-Z a-z 0-9 - _), no padding
// Whitespace anywhere is ignored (codes survive line-wrapping in chat apps and e-mail). Long codes can be split into parts:
//   splitParts(code, size) -> ['[Toybox 1/3] TB2.Gz....', '[Toybox 2/3] ...', ...]; joinParts(text) puts them back together in any
//   order (and says which part is missing).
// Legacy codes (W3-18 'TB0.' / 'TB1.' levels, V1-09 'TG0.' / 'TG1.' games) still decode: decodeCode returns {legacy: true}.
//
// API
//   CODE_VERSION = 2
//   crc32(bytes) -> uint32;  b64uEncode(bytes) / b64uDecode(str) -> Uint8Array (throws ShareError 'corrupt')
//   deflate(bytes, {native}) / inflate(bytes, {native, maxOut}) -> Promise<Uint8Array>   (native = try CompressionStream first)
//   encodeCode(kind 'level'|'game', jsonText, {compress = true, native}) -> Promise<string>
//   decodeCode(text, {maxOut}) -> Promise<{ kind, json (string), version, legacy, compressed, codeChars }>   throws ShareError
//   findCode(text) -> the code inside arbitrary text (a chat message, a link with #lvl= / #game= / #tb=)  | null
//   splitParts(code, size = 6000) / joinParts(text)
//   ShareError(code, message): code in 'empty' 'notToybox' 'corrupt' 'truncated' 'checksum' 'newer' 'tooBig' 'missingPart'
//     'unsupported' 'noLevels' 'wrongKind'
import { deflateRaw, inflateRaw, InflateError } from './deflate.js';

export const CODE_VERSION = 2;
export const MAX_CODE_CHARS = 96 * 1024 * 1024;     // ~72 MB of packed data: far past any real game; guards the tab from a runaway paste
export const MAX_UNPACKED = 64 * 1024 * 1024;       // zip-bomb guard for the JSON inside a code or file
export class ShareError extends Error { constructor(code, message, extra) { super(message); this.code = code; if (extra) Object.assign(this, extra); } }

// ---------------------------------------------------------------- CRC-32 (IEEE)
let CRC_T = null;
export function crc32(bytes) {
  if (!CRC_T) { CRC_T = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; CRC_T[n] = c >>> 0; } }
  let c = 0xffffffff; for (let i = 0; i < bytes.length; i++) c = CRC_T[(c ^ bytes[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
// ---------------------------------------------------------------- base64url (no btoa: works on any size, any runtime)
const AL = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const REV = new Int16Array(128).fill(-1); for (let i = 0; i < 64; i++) REV[AL.charCodeAt(i)] = i;
REV['+'.charCodeAt(0)] = 62; REV['/'.charCodeAt(0)] = 63; // classic base64 pasted by hand still reads
export function b64uEncode(bytes) {
  const n = bytes.length; const parts = []; let s = '';
  for (let i = 0; i < n; i += 3) {
    const a = bytes[i], b = i + 1 < n ? bytes[i + 1] : 0, c = i + 2 < n ? bytes[i + 2] : 0; const t = (a << 16) | (b << 8) | c;
    s += AL[(t >> 18) & 63] + AL[(t >> 12) & 63] + (i + 1 < n ? AL[(t >> 6) & 63] : '') + (i + 2 < n ? AL[t & 63] : '');
    if (s.length > 8192) { parts.push(s); s = ''; }
  }
  parts.push(s); return parts.join('');
}
export function b64uDecode(str) {
  const s = String(str).replace(/=+$/, ''); const n = s.length;
  if (n % 4 === 1) throw new ShareError('truncated', 'The code is cut off: a letter is missing at the end');
  const out = new Uint8Array(Math.floor((n * 3) / 4)); let o = 0;
  for (let i = 0; i < n; i += 4) {
    let t = 0; const k = Math.min(4, n - i);
    for (let j = 0; j < 4; j++) {
      let v = 0;
      if (j < k) { const ch = s.charCodeAt(i + j); v = ch < 128 ? REV[ch] : -1; if (v < 0) throw new ShareError('corrupt', `The code has a letter that does not belong in it (“${s[i + j]}”)`); }
      t = (t << 6) | v;
    }
    out[o++] = (t >> 16) & 255; if (k > 2) out[o++] = (t >> 8) & 255; if (k > 3) out[o++] = t & 255;
  }
  return o === out.length ? out : out.subarray(0, o);
}

// ---------------------------------------------------------------- compression
const hasNative = (C) => typeof globalThis[C] === 'function';
async function pipe(bytes, Stream, fmt, maxOut) {
  const st = new Blob([bytes]).stream().pipeThrough(new Stream(fmt));
  const reader = st.getReader(); const chunks = []; let n = 0;
  for (;;) { const { done, value } = await reader.read(); if (done) break; n += value.length; if (maxOut && n > maxOut) { try { reader.cancel(); } catch (e) {} throw new ShareError('tooBig', 'This unpacks to more than ' + Math.round(maxOut / 1048576) + ' MB: too big to open safely'); } chunks.push(value); }
  const out = new Uint8Array(n); let o = 0; for (const c of chunks) { out.set(c, o); o += c.length; } return out;
}
export async function deflate(bytes, { native = true } = {}) {
  if (native && hasNative('CompressionStream')) { try { return await pipe(bytes, CompressionStream, 'deflate-raw'); } catch (e) {} }
  return deflateRaw(bytes);
}
export async function inflate(bytes, { native = true, maxOut = MAX_UNPACKED } = {}) {
  if (native && hasNative('DecompressionStream')) {
    try { return await pipe(bytes, DecompressionStream, 'deflate-raw', maxOut); }
    catch (e) { if (e instanceof ShareError) throw e; /* the native stream's errors say nothing useful: the JS inflater names the problem */ }
  }
  try { return inflateRaw(bytes, maxOut); }
  catch (e) {
    if (e instanceof InflateError) {
      if (e.code === 'tooBig') throw new ShareError('tooBig', 'This unpacks to more than ' + Math.round(maxOut / 1048576) + ' MB: too big to open safely');
      if (e.code === 'truncated') throw new ShareError('truncated', 'The code is cut off: copy the whole thing (it is long!)');
    }
    throw new ShareError('corrupt', 'The code is damaged: some letters are missing or changed');
  }
}

// ---------------------------------------------------------------- codes
const KIND2C = { level: 'L', game: 'G' }, C2KIND = { L: 'level', G: 'game' };
const enc = (s) => new TextEncoder().encode(s), dec = (b) => new TextDecoder('utf-8', { fatal: false }).decode(b);
export async function encodeCode(kind, jsonText, { compress = true, native = true } = {}) {
  const K = KIND2C[kind]; if (!K) throw new ShareError('unsupported', 'Unknown kind ' + kind);
  const raw = enc(jsonText);
  let body = raw, E = 'j';
  if (compress) { const z = await deflate(raw, { native }); if (z.length < raw.length) { body = z; E = 'z'; } }
  const b = b64uEncode(body);
  return `TB${CODE_VERSION}.${K}${E}.${b.length.toString(36)}.${crc32(raw).toString(36)}.${b}`;
}
// A code (or a code inside a link / a chat message). Recognises v2+ codes, legacy level / game codes and raw JSON.
const RE_V = /TB(\d+)\.([A-Z])([a-z])\.([0-9a-z]+)\.([0-9a-z]+)\.([A-Za-z0-9_\-+/]*)/;
const RE_LEGACY = /T([BG])([01])\.([A-Za-z0-9_\-+/]+)/;
export function findCode(text) {
  let s = String(text ?? '');
  if (s.length > MAX_CODE_CHARS) throw new ShareError('tooBig', `That is ${Math.round(s.length / 1048576)} million letters: too big to be a Toybox code`);
  s = s.trim(); if (!s) return null;
  if (/\[Toybox \d+\/\d+\]/.test(s)) s = joinParts(s);
  // links: #lvl=, #game=, #tb= (URL-encoded or not)
  const at = s.search(/[#?&](lvl|game|tb)=/);
  if (at >= 0) { s = s.slice(at).replace(/^[#?&](lvl|game|tb)=/, ''); try { s = decodeURIComponent(s); } catch (e) {} }
  const t = s.replace(/\s+/g, '');
  if (t[0] === '{') return s; // JSON (keep its spaces: strings inside may have them)
  const m = RE_V.exec(t); if (m) return m[0];
  const l = RE_LEGACY.exec(t); if (l) return l[0];
  // a damaged header: still say "this is a Toybox code"
  if (/^TB\d+\./.test(t)) return t;
  return null;
}
// -> { kind, json, version, legacy, compressed, codeChars }
export async function decodeCode(text, { maxOut = MAX_UNPACKED, native = true } = {}) {
  const raw = String(text ?? '');
  if (!raw.trim()) throw new ShareError('empty', 'Paste a code first');
  const code = findCode(raw);
  if (!code) throw new ShareError('notToybox', 'That does not look like a Toybox code (they start with “TB2.”)');
  if (code[0] === '{') { if (code.length > maxOut) throw new ShareError('tooBig', 'That is too big to open safely'); return { kind: null, json: code, version: 0, legacy: false, compressed: false, codeChars: code.length }; }
  const m = RE_V.exec(code);
  if (m) {
    const ver = +m[1];
    if (ver > CODE_VERSION) throw new ShareError('newer', `This code was made by a newer version of Toybox (format ${ver}). Update Toybox to open it.`, { version: ver });
    const kind = C2KIND[m[2]]; if (!kind) throw new ShareError('unsupported', `This code holds something this Toybox does not know (“${m[2]}”)`);
    if (m[3] !== 'z' && m[3] !== 'j') throw new ShareError('unsupported', 'This code uses a packing this Toybox does not know');
    const want = parseInt(m[4], 36); let body = m[6];
    if (body.length < want) throw new ShareError('truncated', `The code is cut off: only ${Math.max(1, Math.floor((body.length / want) * 100))} % of it arrived. Copy the whole thing (use Copy, or the parts).`, { got: body.length, want });
    if (body.length > want) body = body.slice(0, want); // words pasted right after the code (chat text): the checksum still guards it
    let bytes = b64uDecode(body);
    if (m[3] === 'z') bytes = await inflate(bytes, { maxOut, native });
    if (bytes.length > maxOut) throw new ShareError('tooBig', 'That is too big to open safely');
    if (crc32(bytes) !== parseInt(m[5], 36)) throw new ShareError('checksum', 'The code is damaged: some letters were changed (the checksum does not match)');
    return { kind, json: dec(bytes), version: ver, legacy: false, compressed: m[3] === 'z', codeChars: code.length };
  }
  const l = /^T[BG][01]\./.test(code) ? RE_LEGACY.exec(code) : null;
  if (!l && /^TB\d+\./.test(code)) { const v = +/^TB(\d+)/.exec(code)[1]; if (v > CODE_VERSION) throw new ShareError('newer', `This code was made by a newer version of Toybox (format ${v}). Update Toybox to open it.`, { version: v }); throw new ShareError('corrupt', 'The start of the code is damaged: copy it again'); }
  if (l) {
    const kind = l[1] === 'B' ? 'level' : 'game';
    let bytes = b64uDecode(l[3]);
    if (l[2] === '1') bytes = await inflate(bytes, { maxOut, native });
    const json = dec(bytes);
    try { JSON.parse(json); } catch (e) { throw new ShareError('corrupt', 'The code is damaged: could not read what is inside'); }
    return { kind, json, version: 1, legacy: true, compressed: l[2] === '1', codeChars: code.length };
  }
  throw new ShareError('notToybox', 'That does not look like a Toybox code');
}

// ---------------------------------------------------------------- parts (for chat apps with a message size limit)
export function splitParts(code, size = 6000) {
  const c = String(code); const n = Math.max(1, Math.ceil(c.length / size));
  if (n === 1) return [c];
  return Array.from({ length: n }, (_, i) => `[Toybox ${i + 1}/${n}] ${c.slice(i * size, (i + 1) * size)}`);
}
export function joinParts(text) {
  const re = /\[Toybox (\d+)\/(\d+)\]/g; const marks = [];
  let m; while ((m = re.exec(text))) marks.push({ i: +m[1], n: +m[2], at: m.index, end: re.lastIndex });
  if (!marks.length) return text;
  const n = marks[0].n; const got = new Map();
  marks.forEach((mk, k) => { const body = text.slice(mk.end, k + 1 < marks.length ? marks[k + 1].at : text.length).replace(/\s+/g, ''); if (mk.n === n && mk.i >= 1 && mk.i <= n && !got.has(mk.i)) got.set(mk.i, body); });
  const missing = []; for (let i = 1; i <= n; i++) if (!got.has(i)) missing.push(i);
  if (missing.length) throw new ShareError('missingPart', `Part${missing.length > 1 ? 's' : ''} ${missing.slice(0, 6).join(', ')}${missing.length > 6 ? '…' : ''} of ${n} ${missing.length > 1 ? 'are' : 'is'} missing: paste every part (any order is fine)`, { missing, total: n });
  return Array.from({ length: n }, (_, i) => got.get(i + 1)).join('');
}
