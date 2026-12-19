// fx_share. Pure-JS raw DEFLATE (RFC 1951) for share codes, used when the browser has no CompressionStream /
// DecompressionStream (older Safari, some embedded web views). Output is standard deflate-raw: codes packed here unpack with
// DecompressionStream('deflate-raw') and vice versa.
//
//   deflateRaw(bytes: Uint8Array) -> Uint8Array          LZ77 (hash chains, 32 KB window, lazy match) + dynamic Huffman blocks
//   inflateRaw(bytes: Uint8Array, maxOut = 64 MB) -> Uint8Array
//     throws InflateError with .code 'truncated' (input ends mid-stream), 'corrupt' (invalid data) or 'tooBig' (output > maxOut:
//     zip-bomb guard: a few KB of code can never expand into gigabytes)
//   gunzip(bytes, maxOut) -> Uint8Array                   (.gz files: header + raw deflate)
export class InflateError extends Error { constructor(code, msg) { super(msg || code); this.code = code; } }

const LBASE = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258];
const LEXT = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
const DBASE = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
const DEXT = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
const CLORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];

// ================================================================ inflate
// Canonical Huffman decoding table: counts per length + symbols sorted by code (puff.c layout), with a 9-bit fast path.
function buildDecoder(lengths, n) {
  const count = new Uint16Array(16); for (let i = 0; i < n; i++) count[lengths[i]]++;
  count[0] = 0;
  let left = 1; for (let len = 1; len < 16; len++) { left <<= 1; left -= count[len]; if (left < 0) throw new InflateError('corrupt', 'over-subscribed code'); }
  const offs = new Uint16Array(16); for (let len = 1; len < 15; len++) offs[len + 1] = offs[len] + count[len];
  const symbol = new Uint16Array(n); for (let i = 0; i < n; i++) if (lengths[i]) symbol[offs[lengths[i]]++] = i;
  // incomplete codes are only legal for a single code of length 1 (one distance code); decode() fails on the unused code
  return { count, symbol, incomplete: left > 0 };
}
class BitReader {
  constructor(buf) { this.buf = buf; this.pos = 0; this.bit = 0; this.cnt = 0; }
  need(n) {
    while (this.cnt < n) {
      if (this.pos >= this.buf.length) throw new InflateError('truncated', 'the data ends too early');
      this.bit |= this.buf[this.pos++] << this.cnt; this.cnt += 8;
    }
  }
  bits(n) { if (!n) return 0; this.need(n); const v = this.bit & ((1 << n) - 1); this.bit >>>= n; this.cnt -= n; return v; }
  decode(h) {
    let code = 0, first = 0, index = 0;
    for (let len = 1; len < 16; len++) {
      code |= this.bits(1);
      const c = h.count[len];
      if (code - c < first) return h.symbol[index + (code - first)];
      index += c; first += c; first <<= 1; code <<= 1;
    }
    throw new InflateError('corrupt', 'bad Huffman code');
  }
  align() { this.bit = 0; this.cnt = 0; }
}
class Out {
  constructor(max, hint = 1 << 16) { this.max = max; this.buf = new Uint8Array(Math.min(max, Math.max(1024, hint))); this.n = 0; }
  grow(k) {
    if (this.n + k <= this.buf.length) return;
    if (this.n + k > this.max) throw new InflateError('tooBig', 'unpacks to more than ' + Math.round(this.max / 1048576) + ' MB');
    let cap = this.buf.length * 2; while (cap < this.n + k) cap *= 2; cap = Math.min(cap, this.max);
    const b = new Uint8Array(cap); b.set(this.buf.subarray(0, this.n)); this.buf = b;
  }
  push(v) { if (this.n >= this.buf.length) this.grow(1); this.buf[this.n++] = v; }
  copy(dist, len) {
    if (dist > this.n) throw new InflateError('corrupt', 'distance too far back');
    this.grow(len); const b = this.buf; let s = this.n - dist, d = this.n;
    for (let i = 0; i < len; i++) b[d++] = b[s++];
    this.n = d;
  }
  result() { return this.buf.slice(0, this.n); }
}
let FIXED = null;
function fixedTables() {
  if (FIXED) return FIXED;
  const l = new Uint8Array(288); for (let i = 0; i < 144; i++) l[i] = 8; for (let i = 144; i < 256; i++) l[i] = 9; for (let i = 256; i < 280; i++) l[i] = 7; for (let i = 280; i < 288; i++) l[i] = 8;
  const d = new Uint8Array(30).fill(5);
  FIXED = { lit: buildDecoder(l, 288), dist: buildDecoder(d, 30) };
  return FIXED;
}
function inflateBlock(br, out, lit, dist) {
  for (;;) {
    const sym = br.decode(lit);
    if (sym < 256) out.push(sym);
    else if (sym === 256) return;
    else {
      const li = sym - 257; if (li >= 29) throw new InflateError('corrupt', 'bad length symbol');
      const len = LBASE[li] + br.bits(LEXT[li]);
      const di = br.decode(dist); if (di >= 30) throw new InflateError('corrupt', 'bad distance symbol');
      out.copy(DBASE[di] + br.bits(DEXT[di]), len);
    }
  }
}
function dynamicTables(br) {
  const nlen = br.bits(5) + 257, ndist = br.bits(5) + 1, ncode = br.bits(4) + 4;
  if (nlen > 286 || ndist > 30) throw new InflateError('corrupt', 'bad table counts');
  const cl = new Uint8Array(19); for (let i = 0; i < ncode; i++) cl[CLORDER[i]] = br.bits(3);
  const ch = buildDecoder(cl, 19); if (ch.incomplete) throw new InflateError('corrupt', 'incomplete code-length code');
  const lengths = new Uint8Array(nlen + ndist); let i = 0;
  while (i < nlen + ndist) {
    let sym = br.decode(ch);
    if (sym < 16) { lengths[i++] = sym; continue; }
    let len = 0, rep;
    if (sym === 16) { if (!i) throw new InflateError('corrupt', 'repeat with no previous length'); len = lengths[i - 1]; rep = 3 + br.bits(2); }
    else if (sym === 17) rep = 3 + br.bits(3);
    else rep = 11 + br.bits(7);
    if (i + rep > nlen + ndist) throw new InflateError('corrupt', 'too many lengths');
    while (rep--) lengths[i++] = len;
  }
  if (!lengths[256]) throw new InflateError('corrupt', 'no end-of-block code');
  const lit = buildDecoder(lengths.subarray(0, nlen), nlen);
  if (lit.incomplete && nlen - lit.count[0] !== 1) { /* tolerated like zlib: decode fails only if a missing code is hit */ }
  const dist = buildDecoder(lengths.subarray(nlen), ndist);
  return { lit, dist };
}
export function inflateRaw(input, maxOut = 64 * 1024 * 1024) {
  const br = new BitReader(input instanceof Uint8Array ? input : new Uint8Array(input));
  const out = new Out(maxOut, input.length * 4);
  let last = 0;
  do {
    last = br.bits(1); const type = br.bits(2);
    if (type === 0) {
      br.align();
      if (br.pos + 4 > br.buf.length) throw new InflateError('truncated', 'the data ends too early');
      const len = br.buf[br.pos] | (br.buf[br.pos + 1] << 8), nlen = br.buf[br.pos + 2] | (br.buf[br.pos + 3] << 8); br.pos += 4;
      if (len !== (~nlen & 0xffff)) throw new InflateError('corrupt', 'stored block length mismatch');
      if (br.pos + len > br.buf.length) throw new InflateError('truncated', 'the data ends too early');
      out.grow(len); out.buf.set(br.buf.subarray(br.pos, br.pos + len), out.n); out.n += len; br.pos += len;
    } else if (type === 1) { const f = fixedTables(); inflateBlock(br, out, f.lit, f.dist); }
    else if (type === 2) { const t = dynamicTables(br); inflateBlock(br, out, t.lit, t.dist); }
    else throw new InflateError('corrupt', 'bad block type');
  } while (!last);
  return out.result();
}
export function gunzip(input, maxOut) {
  const b = input instanceof Uint8Array ? input : new Uint8Array(input);
  if (b.length < 18 || b[0] !== 0x1f || b[1] !== 0x8b || b[2] !== 8) throw new InflateError('corrupt', 'not a gzip file');
  const flg = b[3]; let p = 10;
  if (flg & 4) { p += 2 + (b[p] | (b[p + 1] << 8)); }
  if (flg & 8) { while (p < b.length && b[p]) p++; p++; }
  if (flg & 16) { while (p < b.length && b[p]) p++; p++; }
  if (flg & 2) p += 2;
  if (p >= b.length) throw new InflateError('truncated', 'the file ends too early');
  return inflateRaw(b.subarray(p), maxOut);
}

// ================================================================ deflate
// Code lengths for frequencies, limited to maxBits: plain Huffman (two-queue on sorted leaves), and while the deepest code is too
// long the frequencies are flattened (halved, floor 1) and the tree rebuilt. Rarely needed (only for > ~1500 distinct weights).
function codeLengths(freq, maxBits) {
  const n = freq.length; const out = new Uint8Array(n);
  let f = Array.from(freq);
  for (;;) {
    const leaves = []; for (let i = 0; i < n; i++) if (f[i]) leaves.push({ w: f[i], s: i });
    if (leaves.length === 0) return out;
    if (leaves.length === 1) { out[leaves[0].s] = 1; return out; }
    leaves.sort((a, b) => a.w - b.w || a.s - b.s);
    const nodes = []; let li = 0, ni = 0;
    const take = () => (ni >= nodes.length || (li < leaves.length && leaves[li].w <= nodes[ni].w) ? leaves[li++] : nodes[ni++]);
    while (leaves.length - li + nodes.length - ni > 1) { const a = take(), b = take(); nodes.push({ w: a.w + b.w, a, b }); }
    const root = nodes[nodes.length - 1]; let maxLen = 0; out.fill(0);
    const stack = [[root, 0]];
    while (stack.length) { const [nd, d] = stack.pop(); if (nd.a) { stack.push([nd.a, d + 1], [nd.b, d + 1]); } else { out[nd.s] = d; if (d > maxLen) maxLen = d; } }
    if (maxLen <= maxBits) return out;
    f = f.map((w) => (w ? Math.max(1, w >> 1) : 0));
  }
}
function canonCodes(lengths) {
  const n = lengths.length; const count = new Uint16Array(16); for (let i = 0; i < n; i++) count[lengths[i]]++;
  count[0] = 0; const next = new Uint16Array(16); let code = 0;
  for (let b = 1; b < 16; b++) { code = (code + count[b - 1]) << 1; next[b] = code; }
  const codes = new Uint16Array(n);
  for (let i = 0; i < n; i++) { const L = lengths[i]; if (!L) continue; let c = next[L]++, r = 0; for (let k = 0; k < L; k++) { r = (r << 1) | (c & 1); c >>= 1; } codes[i] = r; }
  return codes; // bit-reversed: ready to write LSB-first
}
class BitWriter {
  constructor(cap) { this.buf = new Uint8Array(Math.max(1024, cap)); this.n = 0; this.acc = 0; this.cnt = 0; }
  ensure(k) { if (this.n + k <= this.buf.length) return; const b = new Uint8Array(Math.max(this.buf.length * 2, this.n + k + 1024)); b.set(this.buf.subarray(0, this.n)); this.buf = b; }
  put(v, n) {
    if (!n) return;
    this.acc |= v << this.cnt; this.cnt += n;
    while (this.cnt >= 8) { this.ensure(1); this.buf[this.n++] = this.acc & 255; this.acc >>>= 8; this.cnt -= 8; }
  }
  flush() { if (this.cnt > 0) { this.ensure(1); this.buf[this.n++] = this.acc & 255; } this.acc = 0; this.cnt = 0; return this.buf.slice(0, this.n); }
}
const lenSym = new Uint16Array(259), lenExtra = new Uint8Array(259);
for (let i = 0; i < 29; i++) for (let l = LBASE[i]; l < (i < 28 ? LBASE[i + 1] : 259); l++) { lenSym[l] = 257 + i; lenExtra[l] = i; }
lenSym[258] = 285; lenExtra[258] = 28;
function distIndex(d) { let lo = 0, hi = 29; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (DBASE[m] <= d) lo = m; else hi = m - 1; } return lo; }

const WSIZE = 32768, WMASK = WSIZE - 1, HBITS = 15, HSIZE = 1 << HBITS, MAXCHAIN = 96, NICE = 160, BLOCK_SYMS = 1 << 15;
// LZ77 into a symbol list: literal = byte (0..255); match = 256 + len (3..258) followed by the distance in the next slot.
function writeBlock(bw, syms, nsyms, last) {
  const lf = new Uint32Array(286), df = new Uint32Array(30);
  for (let i = 0; i < nsyms; i++) { const s = syms[i]; if (s < 256) lf[s]++; else { lf[lenSym[s - 256]]++; df[distIndex(syms[++i])]++; } }
  lf[256] = 1;
  // keep both codes complete (>= 2 used symbols) so every inflater accepts them
  if (lf.reduce((a, v) => a + (v ? 1 : 0), 0) < 2) lf[0] = lf[0] || 1;
  let du = 0; for (let i = 0; i < 30; i++) if (df[i]) du++;
  if (du < 2) { if (!df[0]) df[0] = 1; else df[1] = 1; }
  const ll = codeLengths(lf, 15), dl = codeLengths(df, 15);
  let nlen = 286; while (nlen > 257 && !ll[nlen - 1]) nlen--;
  let ndist = 30; while (ndist > 1 && !dl[ndist - 1]) ndist--;
  // run-length encode the concatenated lengths with 16 / 17 / 18
  const all = new Uint8Array(nlen + ndist); all.set(ll.subarray(0, nlen)); all.set(dl.subarray(0, ndist), nlen);
  const rle = []; const cf = new Uint32Array(19);
  for (let i = 0; i < all.length;) {
    const v = all[i]; let r = 1; while (i + r < all.length && all[i + r] === v) r++;
    if (v === 0 && r >= 3) { let k = r; while (k >= 3) { if (k >= 11) { const t = Math.min(138, k); rle.push(18, t - 11); cf[18]++; k -= t; } else { const t = Math.min(10, k); rle.push(17, t - 3); cf[17]++; k -= t; } } for (let j = 0; j < k; j++) { rle.push(0, -1); cf[0]++; } }
    else if (v !== 0 && r >= 4) { rle.push(v, -1); cf[v]++; let k = r - 1; while (k >= 3) { const t = Math.min(6, k); rle.push(16, t - 3); cf[16]++; k -= t; } for (let j = 0; j < k; j++) { rle.push(v, -1); cf[v]++; } }
    else for (let j = 0; j < r; j++) { rle.push(v, -1); cf[v]++; }
    i += r;
  }
  let cu = 0; for (let i = 0; i < 19; i++) if (cf[i]) cu++;
  if (cu < 2) { if (!cf[0]) cf[0] = 1; else cf[1] = 1; }
  const cl = codeLengths(cf, 7); let ncode = 19; while (ncode > 4 && !cl[CLORDER[ncode - 1]]) ncode--;
  const lc = canonCodes(ll), dc = canonCodes(dl), cc = canonCodes(cl);
  bw.put(last ? 1 : 0, 1); bw.put(2, 2);
  bw.put(nlen - 257, 5); bw.put(ndist - 1, 5); bw.put(ncode - 4, 4);
  for (let i = 0; i < ncode; i++) bw.put(cl[CLORDER[i]], 3);
  for (let i = 0; i < rle.length; i += 2) { const s = rle[i]; bw.put(cc[s], cl[s]); if (s === 16) bw.put(rle[i + 1], 2); else if (s === 17) bw.put(rle[i + 1], 3); else if (s === 18) bw.put(rle[i + 1], 7); }
  for (let i = 0; i < nsyms; i++) {
    const s = syms[i];
    if (s < 256) { bw.put(lc[s], ll[s]); continue; }
    const len = s - 256, ls = lenSym[len], le = lenExtra[len]; bw.put(lc[ls], ll[ls]); bw.put(len - LBASE[le], LEXT[le]);
    const d = syms[++i], di = distIndex(d); bw.put(dc[di], dl[di]); bw.put(d - DBASE[di], DEXT[di]);
  }
  bw.put(lc[256], ll[256]);
}
export function deflateRaw(input) {
  const data = input instanceof Uint8Array ? input : new Uint8Array(input); const n = data.length;
  const bw = new BitWriter((n >> 1) + 64);
  if (!n) { bw.put(1, 1); bw.put(1, 2); bw.put(0, 7); return bw.flush(); } // one fixed block holding just end-of-block
  const head = new Int32Array(HSIZE).fill(-1), prev = new Int32Array(WSIZE);
  const hash = (i) => (((data[i] << 10) ^ (data[i + 1] << 5) ^ data[i + 2]) * 2654435761 >>> (32 - HBITS)) & (HSIZE - 1);
  const insert = (i) => { if (i + 2 >= n) return; const h = hash(i); prev[i & WMASK] = head[h]; head[h] = i; };
  const longest = (i) => {
    if (i + 2 >= n) return [0, 0];
    let best = 0, bestD = 0, cand = head[hash(i)], chain = MAXCHAIN; const max = Math.min(258, n - i);
    while (cand >= 0 && i - cand < WSIZE && chain-- > 0) {
      if (cand < i && data[cand + best] === data[i + best] && data[cand] === data[i]) {
        let l = 0; while (l < max && data[cand + l] === data[i + l]) l++;
        if (l > best) { best = l; bestD = i - cand; if (l >= NICE || l === max) break; }
      }
      const nx = prev[cand & WMASK]; if (nx >= cand) break; cand = nx;
    }
    return best >= 3 ? [best, bestD] : [0, 0];
  };
  let syms = new Int32Array(BLOCK_SYMS + 4), ns = 0;
  const emit = (last) => { writeBlock(bw, syms, ns, last); ns = 0; };
  let i = 0;
  while (i < n) {
    const [len, dist] = longest(i);
    if (len < 3) { insert(i); syms[ns++] = data[i]; i++; }
    else {
      insert(i);
      let useLen = len, useDist = dist, start = i;
      if (len < NICE && i + 1 < n) { // lazy matching: a longer match one byte later wins (this byte goes out as a literal)
        const [l2, d2] = longest(i + 1);
        if (l2 > len) { syms[ns++] = data[i]; start = i + 1; useLen = l2; useDist = d2; }
      }
      syms[ns++] = 256 + useLen; syms[ns++] = useDist;
      for (let k = i + 1; k < start + useLen; k++) insert(k);
      i = start + useLen;
    }
    if (ns + 4 >= BLOCK_SYMS) emit(false);
  }
  emit(true);
  return bw.flush();
}
