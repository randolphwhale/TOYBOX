import fs from 'node:fs';
import { build } from 'esbuild';
import { chromium } from 'playwright';

const who = process.argv[2];
const moves = 'out wait run aim up down roll spin ring swim'.split(' ');
fs.mkdirSync('dist-disc', {recursive:true});
const browser = await chromium.launch({args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
try {
  for (const before of [true,false]) {
    // Only the comparison build omits the new grip and its capability marker.
    const old = {name:'original-grip', setup(b) {
      b.onLoad({filter:/ladanim\.js$/}, ({path}) => ({
        contents:fs.readFileSync(path,'utf8')
          .replace('discThrow(p, T, st) {','unusedThrow(p, T, st) {')
          .replace("if (rec.grip === 'disc'", "if (false")
      }));
    }};
    const bundle = await build({entryPoints:['dev/lad/lab.js'], bundle:true, write:false,
      format:'iife', loader:{'.css':'empty'}, define:{'import.meta.env.DEV':'false'}, plugins:before?[old]:[]});
    const page = await browser.newPage();
    page.on('pageerror', e=>console.error(e.message));
    await page.addScriptTag({content:bundle.outputFiles[0].text});
    await page.addScriptTag({path:'dev/heroes/run.js'});
    for (const name of moves) {
      const result = await page.evaluate(opts=>window.run(opts),{who,name,mode:'clip'});
      console.log(who,name,before?'before':'after',result.probe);
      fs.writeFileSync('dist-disc/'+who+'-'+name+(before?'-before':'')+'.json', JSON.stringify(result.clip));
    }
    await page.close();
  }
} finally { await browser.close(); }
