// fx_share. Imported data is untrusted: it came from a stranger's code or file. Nothing in it is ever executed (codes hold JSON
// only, parsed with JSON.parse), and before anything else reads it, sanitize() rebuilds it as fresh plain objects:
//   * prototype keys (__proto__, constructor, prototype) and over-long keys are dropped
//   * depth, array length, node count and string length are capped (a hostile code cannot hang or exhaust the tab)
//   * strings lose control / bidi-override characters; an HTML tag opener ('<' + letter, '/', '!' or '?') becomes '‹' so no text can
//     turn into markup anywhere it is shown; script-ish URLs (javascript:, vbscript:, non-image data:) are emptied
//   * data:image/(png|jpeg|webp|gif);base64 pictures (game covers, thumbnails) are kept up to LIMITS.dataUrl characters
// sanitize(value, limits?) -> { value, report: { strings, keys, cut, depth } } (counts of what was changed; all 0 for clean data)
export const LIMITS = { depth: 48, string: 100000, key: 200, array: 1000000, nodes: 12000000, dataUrl: 2500000 };
const BAD_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
// eslint-disable-next-line no-control-regex
const CTRL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u202A-\u202E\u2066-\u2069]/g;
const TAG = /<(?=[A-Za-z!/?])/g;
const IMG_DATA = /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]*$/;
const BAD_URL = /^\s*(javascript|vbscript|livescript)\s*:/i;

export function cleanString(s, limits = LIMITS, report = null) {
  if (s.startsWith('data:')) {
    if (s.length <= limits.dataUrl && IMG_DATA.test(s)) return s;
    if (report) report.strings++; return '';
  }
  let t = s;
  if (t.length > limits.string) { t = t.slice(0, limits.string); if (report) report.cut++; }
  if (BAD_URL.test(t)) { if (report) report.strings++; return ''; }
  const u = t.replace(CTRL, '').replace(TAG, '‹');
  if (u !== t && report) report.strings++;
  return u;
}
export function sanitize(value, limits = LIMITS) {
  const report = { strings: 0, keys: 0, cut: 0, depth: 0, nodes: 0 };
  const walk = (v, d) => {
    if (++report.nodes > limits.nodes) { report.cut++; return null; }
    if (v === null) return null;
    switch (typeof v) {
      case 'string': return cleanString(v, limits, report);
      case 'number': return Number.isFinite(v) ? v : 0;
      case 'boolean': return v;
      case 'object': break;
      default: report.keys++; return null;
    }
    if (d >= limits.depth) { report.depth++; return null; }
    if (Array.isArray(v)) {
      const n = Math.min(v.length, limits.array); if (n < v.length) report.cut++;
      const out = new Array(n); for (let i = 0; i < n; i++) out[i] = walk(v[i], d + 1); return out;
    }
    const out = {};
    for (const k of Object.keys(v)) {
      if (BAD_KEYS.has(k) || k.length > limits.key) { report.keys++; continue; }
      const kk = k.replace(CTRL, ''); if (kk !== k) report.keys++;
      out[kk] = walk(v[k], d + 1);
    }
    return out;
  };
  const value2 = walk(value, 0);
  return { value: value2, report, changed: report.strings + report.keys + report.cut + report.depth > 0 };
}
export function reportText(r) {
  if (!r) return [];
  const out = [];
  if (r.strings) out.push(`${r.strings} text${r.strings === 1 ? ' was' : 's were'} cleaned (markup or hidden characters removed)`);
  if (r.keys) out.push(`${r.keys} odd field${r.keys === 1 ? ' was' : 's were'} dropped`);
  if (r.cut) out.push(`${r.cut} over-long entr${r.cut === 1 ? 'y was' : 'ies were'} shortened`);
  if (r.depth) out.push(`${r.depth} too-deeply nested entr${r.depth === 1 ? 'y was' : 'ies were'} dropped`);
  return out;
}
