// Prepares a finished build for the public site.
//
// Every built file has the same name in every build (vite.config.js), and browsers keep files for a while. A returning visitor could
// therefore run a saved meadow.js from one build with the app.js of another: "class heritage 7 is not an object or null"
// (2026-12-23). So on the site each build lives in its own folder, assets-<commit>, and its files only ever import each other.
//   - The last few builds stay on the site, for pages that are still open or were saved with an older index.html.
//   - assets/app.js, the address used before 2026-12-23, fetches the current page and reloads.
//   - The game must start and play in a real browser before anything is published (startCheck.mjs).
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { startCheck } from './startCheck.mjs';

const KEEP = 6; // builds on the site, the new one included; about 19 MB each
const hash = (b) => createHash('sha256').update(b).digest('hex').slice(0, 16);
export const HEAL = `// An address from an older build: get the current page and open that instead.
const KEY = 'toybox.freshened';
if (Date.now() - (Number(sessionStorage.getItem(KEY)) || 0) > 20000) {
  sessionStorage.setItem(KEY, String(Date.now()));
  fetch(location.pathname + location.search, { cache: 'reload' }).catch(() => {}).finally(() => location.reload());
} else { const b = document.getElementById('boot'); if (b) b.textContent = 'There is a newer version. Please reload the page.'; }
`;

async function get(url) {
  for (let n = 0; ; n++) {
    try { const r = await fetch(url, { cache: 'no-store' }); if (r.ok) return Buffer.from(await r.arrayBuffer()); if (r.status === 404 || n > 2) return null; } catch (e) { if (n > 2) return null; }
    await new Promise((d) => setTimeout(d, 1000 * (n + 1)));
  }
}

// Copies one older build from the live site. All of it or nothing: half a build is worse than none.
async function keep(live, dir, b) {
  const got = new Map(), names = Object.keys(b.files); let i = 0;
  await Promise.all(Array.from({ length: 8 }, async () => {
    while (i < names.length) { const n = names[i++], data = await get(`${live}${b.dir}/${n}?${b.id}`); if (data && (!b.files[n] || hash(data) === b.files[n])) got.set(n, data); }
  }));
  if (got.size !== names.length) { console.warn(`[publish] build ${b.id} is not complete on the site, leaving it out`); return false; }
  fs.mkdirSync(path.join(dir, b.dir), { recursive: true });
  for (const [n, data] of got) { fs.writeFileSync(path.join(dir, b.dir, n), data); b.files[n] = hash(data); }
  return true;
}

export async function publish({ dir, id, live, check = startCheck }) {
  const own = 'assets-' + id, html = path.join(dir, 'index.html'), page = fs.readFileSync(html, 'utf8');
  if (!page.includes('./assets/app.js') || !page.includes('./assets/index.css')) throw new Error('[publish] index.html does not name assets/app.js and assets/index.css');
  fs.renameSync(path.join(dir, 'assets'), path.join(dir, own));
  fs.writeFileSync(html, page.replaceAll('./assets/', `./${own}/`));
  const files = Object.fromEntries(fs.readdirSync(path.join(dir, own)).map((n) => [n, hash(fs.readFileSync(path.join(dir, own, n)))]));

  let old = []; const list = await get(`${live}builds.json?${Date.now()}`);
  if (list) old = JSON.parse(list);
  else old = [{ id: 'fixed-names', dir: 'assets', files: Object.fromEntries(Object.keys(files).filter((n) => n !== 'app.js').map((n) => [n, ''])) }]; // the site as it was before this file existed
  const kept = [];
  for (const b of old) if (b.id !== id && kept.length < KEEP - 1 && await keep(live, dir, b)) kept.push(b);
  fs.mkdirSync(path.join(dir, 'assets'), { recursive: true }); fs.writeFileSync(path.join(dir, 'assets/app.js'), HEAL);
  fs.writeFileSync(path.join(dir, 'builds.json'), JSON.stringify([{ id, dir: own, at: new Date().toISOString(), files }, ...kept]));
  console.log(`[publish] ${own}, with ${kept.length} older build(s): ${kept.map((b) => b.id).join(', ') || 'none'}`);
  await check(dir);
}
