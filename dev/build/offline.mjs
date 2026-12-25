// Run after vite build. Preserve lazy ES modules and their cycles on file://.
// Blob URLs avoid local path fetches, including when the laptop is offline.
import fs from 'node:fs';
import path from 'node:path';
const dist = process.argv[2] || 'dist';
const dest = process.argv[3] || 'Toybox-Builder.html';
const read = p => fs.readFileSync(path.join(dist,p),'utf8');
const files = fs.readdirSync(path.join(dist,'assets')).filter(n => n.endsWith('.js'));
const bodies = {};
for (const n of files) {
  const js = read('assets/'+n).replace(/(["'])\.\/([\w.-]+\.js)\1/g,(m,q,file) => files.includes(file) ? q+'toybox/'+file+q : m);
  bodies['toybox/'+n] = js;
}
const json = JSON.stringify(bodies).replaceAll('<','\\u003c');
const loader = `<script>
(() => {
  const modules = ${json};
  const imports = {};
  for (const [name,code] of Object.entries(modules)) {
    imports[name] = URL.createObjectURL(new Blob([code],{type:'text/javascript'}));
  }
  const map = document.createElement('script');
  map.type = 'importmap';
  map.textContent = JSON.stringify({imports});
  document.head.append(map);
})();
</script>
<script type="module">import 'toybox/app.js';</script>`;
const html=read('index.html').replace(/<script type="module"[^>]+><\/script>/,'')
  .replace(/<link rel="modulepreload"[^>]*>\s*/g,'')
  .replace(/<link rel="stylesheet"[^>]+>/,()=>'<style>'+read('assets/index.css')+'</style>')
  .replace('</body>',()=>loader+'\n</body>');
fs.writeFileSync(dest,html);
console.log(files.length,'offline modules',fs.statSync(dest).size,'bytes');
