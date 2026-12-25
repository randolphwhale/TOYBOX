// Looks w approved stay as approved (docs/successor/HEROES.md). Each entry in docs/successor/approvedLooks.json fingerprints the code of one
// approved design. If that code changes, this check fails until the entry gets the new fingerprint and a `decision` line quoting w from
// DECISIONS.md. A change w did not ask for is put back instead.
//   node dev/qa/successor/approvedLooks.test.mjs            check
//   node dev/qa/successor/approvedLooks.test.mjs --print    the fingerprints as the code has them now
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..'), BOOK = path.join(ROOT, 'docs/successor/approvedLooks.json');
const book = JSON.parse(fs.readFileSync(BOOK, 'utf8'));
// the text of a function or of an object's method, from its first line to the closing brace at its own indent
function piece(file, start) {
  const s = fs.readFileSync(path.join(ROOT, file), 'utf8'), i = s.indexOf(start); if (i < 0) return null;
  const lineStart = s.lastIndexOf('\n', i) + 1, indent = s.slice(lineStart, i).match(/^\s*/)[0], end = s.indexOf('\n' + indent + '}', i);
  return end < 0 ? null : s.slice(i, end + indent.length + 2);
}
const print = (t) => crypto.createHash('sha256').update(t.replace(/\s+/g, ' ').trim()).digest('hex').slice(0, 16);
let bad = 0; const now = {};
for (const [id, e] of Object.entries(book.looks)) {
  const parts = e.code.map(([file, start]) => piece(file, start)), lost = e.code.filter((c, i) => parts[i] == null).map((c) => c.join(' '));
  if (lost.length) { bad++; console.log(`  FAIL ${id}: cannot find ${lost.join('; ')}`); continue; }
  const p = now[id] = print(parts.join('\n'));
  const good = p === e.print && typeof e.decision === 'string' && e.decision.length > 10;
  if (!good) bad++;
  console.log(good ? `  ok   ${id} is as w approved it` : `  FAIL ${id} changed (${e.print} to ${p}). w approved it: ${e.decision}\n       Put it back, or ask w and record w's words in DECISIONS.md and in docs/successor/approvedLooks.json. Read docs/successor/HEROES.md first.`);
}
if (process.argv.includes('--print')) console.log(JSON.stringify(now, null, 1));
console.log(bad ? `${bad} FAILED` : 'All passed.'); process.exit(bad ? 1 : 0);
