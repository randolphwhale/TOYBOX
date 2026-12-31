// Lad's moves menu in the real editor (src/editor/moves/MovesMenu.js): switches, follow-ups, dragging the jump ruler, resets, undo, and the
// scopes (whole game, level, area, zone). Starts its own Vite dev server and drives it with Playwright. The rules behind it: moveset.test.mjs.
// Run: node dev/qa/successor/moves_menu.test.mjs [--shots DIR]
import { createServer } from 'vite';
import { createRequire } from 'module';
import path from 'path';
import { ROOT, opt } from '../lib.mjs';
const require = createRequire(import.meta.url); let pw; try { pw = require('playwright'); } catch (e) { pw = require(path.join(process.env.PLAYWRIGHT_DIR || '/opt/node22/lib/node_modules', 'playwright')); }
const server = await createServer({ root: ROOT, configFile: path.join(ROOT, 'vite.config.js'), server: { port: 0, host: '127.0.0.1', hmr: false }, logLevel: 'error' }); await server.listen();
const url = `http://127.0.0.1:${server.httpServer.address().port}/?notitle`, shots = opt('shots', null);
const b = await pw.chromium.launch({ args: ['--webgl-antialiasing-mode=none', '--enable-unsafe-swiftshader'] });
let fail = 0, pass = 0; const ok = (c, m) => { console.log(c ? '  PASS' : '  FAIL', m); if (c) pass++; else fail++; };
async function page() {
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } }); p.setDefaultTimeout(60000);
  p.on('pageerror', (e) => ok(false, 'page error: ' + e.message.slice(0, 300)));
  await p.goto(url); await p.waitForFunction(() => window.app?.editor, null, { timeout: 60000 }); await p.keyboard.press('Escape'); return p;
}
const shot = (p, name) => (shots ? p.screenshot({ path: path.join(shots, name + '.png') }) : null);
async function edits() {
  const p = await page();
  await p.evaluate(() => { app.renderer.setAnimationLoop(null); app.editor.setSelection([app.store.getLevel().parts.find((p) => p.type === 'start').id]); app.editor.ui.renderPanel(); document.querySelector('[data-sec=heroMoves] .tb-xsec-h').click(); app.editor.ui.renderPanel(); });
  const ext=()=>p.evaluate(()=>structuredClone(app.store.getLevel().ext?.player||null));
  await p.click('.mv-open');
  await p.waitForFunction(()=>!document.querySelector('.mv-wait'),null,{timeout:60000});
  await p.click('[data-move=dive] .tb-toggle');
  ok((await ext())?.moves?.dive===false,'toggle dive off '+JSON.stringify(await ext()));
  await p.click('[data-move=dive] .tb-toggle');
  ok(!(await ext())?.moves,'toggle back clears');
  await p.click('[data-move=jump] .tb-toggle');
  ok(await p.locator('.mv-lock').count()>5,'jump off locks others: '+await p.locator('.mv-lock').count());
  await p.waitForTimeout(300);
  await p.keyboard.press('Control+z');
  ok(!(await ext())?.moves,'ctrl+z');
  await p.click('[data-tab=follow]');
  await p.click('[data-pair="longJump>dive"]');
  ok((await ext())?.chains?.['longJump>dive']===true,'follow allowed');
  await p.waitForTimeout(1500);
  await p.click('[data-tab=ruler]');
  await p.waitForTimeout(400);
  const drag=async(sel,dx,dy,shift)=>{const q=await p.locator(sel).boundingBox();const x=q.x+q.width/2,y=q.y+q.height/2;if(shift)await p.keyboard.down('Shift');
  await p.mouse.move(x,y);
  await p.mouse.down();for(let i=1;i<=6;i++)await p.mouse.move(x+dx*i/6,y+dy*i/6);
  await p.waitForTimeout(150);
  await p.mouse.up();if(shift)await p.keyboard.up('Shift');};
  await drag('[data-grip=h]',0,-80);let e=await ext();
  ok(e.jumps?.jump?.h>3&&e.jumps.jump.d==null,'height handle '+JSON.stringify(e.jumps));
  await drag('[data-grip=d]',90,0);
  e=await ext();
  ok(e.jumps?.jump?.d>7,'distance handle '+JSON.stringify(e.jumps));
  await p.waitForTimeout(700);
  await drag('[data-grip=h]',0,-40,true);
  e=await ext();
  ok(Object.keys(e.jumps).length>=9,'shift scales all '+JSON.stringify(e.jumps));
  await p.keyboard.press('Control+z');
  e=await ext();
  ok(Object.keys(e.jumps).length===1,'undo one step');
  await p.waitForSelector('[data-arc=longJump]'); // the ruler is drawn again a moment after the undo
  // drag the line itself of another jump
  const pt=await p.evaluate(()=>{const a=document.querySelector('[data-arc=longJump]');const L=a.getTotalLength(),q=a.getPointAtLength(L*.8),r=a.ownerSVGElement.getBoundingClientRect();return [r.x+q.x,r.y+q.y]});
  await p.mouse.move(...pt);
  await p.mouse.down();
  await p.mouse.move(pt[0]+20,pt[1]-20);
  await p.mouse.move(pt[0]+60,pt[1]-50);
  await p.waitForTimeout(150);
  await p.mouse.up();
  e=await ext();
  ok(e.jumps.longJump?.h&&e.jumps.longJump?.d,'line drag '+JSON.stringify(e.jumps.longJump));
  await p.click('[data-jump=longJump] .mv-back');
  e=await ext();
  ok(!e.jumps.longJump&&e.jumps.jump,'reset one');
  await p.fill('[data-jump=triple] input >> nth=0','8');
  await p.keyboard.press('Tab');
  e=await ext();
  ok(Math.abs(e.jumps.triple?.h-8)<.05,'typed '+JSON.stringify(e.jumps.triple));
  // the keyboard stays where it was when the window redraws
  await p.focus('[data-tab=moves]'); await p.keyboard.press('Enter'); ok(await p.evaluate(() => document.activeElement.dataset.tab === 'moves'), 'focus stays on the tab');
  await p.focus('.mv-tri button:last-child'); await p.keyboard.press('Enter'); ok(await p.evaluate(() => document.activeElement.textContent === 'Off'), 'focus stays on the choice'); await p.keyboard.press('Control+z');
  await p.click('[data-tab=extras]');
  await p.click('.mv-extras >> text=Custom');
  await p.waitForTimeout(100);
  e=await ext();
  ok(e.feel==='custom','custom');
  await p.click('.mv-extras >> text=Weighty');
  await p.click('.mv-xrow:has-text("Air jumps") button:has-text("2")');
  e=await ext();
  ok(e.airJumps===2&&e.feel==='weighty'&&!e.custom,JSON.stringify(e));
  await p.click('.mv-foot >> text=Reset everything here');
  ok((await ext())===null,'reset all '+JSON.stringify(await ext()));
  await p.click('.mv-scope.add');
  ok(await p.evaluate(()=>app.editor.tool==='place'&&app.editor.placeType==='vw_move_zone'&&!app.editor.ui.modal.open),'add a zone arms the part');
  await p.close();
}
async function scopes() {
  const p = await page();
  const J=await p.evaluate(async()=>{app.renderer.setAnimationLoop(null);const g=await import('/src/editor/game/GameBoard.js');g.makeLevelAGame(app.editor);await new Promise(r=>setTimeout(r,500));return {g:!!g.currentGame(),e:g.editingLevel(),open:g.boardOpen()}});
  if(J.open){await p.keyboard.press('Escape');
  await p.waitForTimeout(500)}
  const R=(f,a)=>p.evaluate(f,a);
  await R(async()=>{const g=await import('/src/editor/game/GameBoard.js');const M=await import('/src/editor/moves/MovesMenu.js');window.G=g;window.MM=M;if(!g.editingLevel())g.openLevel?.();const [z]=app.editor.addParts([{type:'vw_move_zone',pos:[4,0,4],rot:0,yaw:0,scale:[1,1,1],props:{}}],'z');window.Z=z.id;M.openMovesMenu(app.editor,{scope:'game'})});
  await p.waitForFunction(()=>!document.querySelector('.mv-wait'),null,{timeout:60000});
  await p.click('[data-move=dive] .tb-toggle');
  ok(await R(()=>G.currentGame().options.player?.moves?.dive===false),'game scope writes game');

  await p.click('[data-scope=level]');
  ok(await R(()=>document.querySelector('[data-move=dive] .tb-toggle').getAttribute('aria-checked')==='false'),'level inherits game');
  await p.click('[data-move=dive] .tb-toggle');
  ok(await R(()=>app.store.getLevel().ext.player?.moves?.dive===true),'level turns it on');
  await p.click(`[data-scope="zone:${await R(()=>Z)}"]`);
  ok(!(await R(()=>document.querySelector('[data-tab=extras]'))),'zones have no extras');
  await p.click('[data-tab=ruler]');
  await p.waitForTimeout(300);
  await p.fill('[data-jump=jump] input >> nth=0','6');
  await p.keyboard.press('Tab');
  ok(await R(()=>Math.abs(app.store.get(Z).props.$jumps?.jump?.h-6)<.05),'zone jump size');
  await p.keyboard.press('Control+z');
  ok(await R(()=>!app.store.get(Z).props.$jumps),'zone undo');
  await p.keyboard.press('Control+Shift+z');
  ok(await R(()=>!!app.store.get(Z).props.$jumps),'zone redo');
  await p.keyboard.press('Control+z');
  await p.keyboard.press('Control+z');
  await p.keyboard.press('Control+z');
  ok(await R(()=>!G.currentGame().options.player&&!app.store.getLevel().ext.player),'undo back through level and game');
  await p.keyboard.press('Control+y');
  await p.keyboard.press('Control+y');
  await p.keyboard.press('Control+y');
  ok(await R(()=>G.currentGame().options.player.moves.dive===false&&app.store.getLevel().ext.player.moves.dive&&!!app.store.get(Z).props.$jumps),'redo all');
  await p.click('.mv-foot .primary');
  // zone panel
  await R(()=>{app.editor.setTool('select');app.editor.setSelection([Z]);app.editor.ui.renderPanel()});
  await p.waitForTimeout(200);
  await p.locator('[data-open=moves]').scrollIntoViewIfNeeded().catch(()=>{});
  ok(await R(()=>!!document.querySelector('[data-open=moves]')),'zone panel has the button');
  // area
  // play: level in the game gets the merged set
  await R(async()=>{app.enterPlay()});
  await p.waitForFunction(()=>app.world?.player,null,{timeout:60000});
  ok(await R(()=>{const w=app.world,P=w.player;P.setMove('dive',false);P.setMove('roll',false);w.restart();return P.moveEnabled('dive')&&P.moveEnabled('roll')}),'restart forgets what a rule changed');
  await R(async()=>{app.exitPlay?.();app.enterEdit?.();const A=await import('/src/game/Areas.js');const l=app.store.toJSON();const id=A.newRoom(l,'Cave');A.switchRoom(l,id,true);app.store.load(l);MM.openMovesMenu(app.editor,{});});
  await p.waitForTimeout(400);
  ok(await R(()=>document.querySelector('.mv-scope.on').textContent==='Cave'&&document.querySelector('.mv-follow input').checked),'area scope follows main');
  ok(await R(()=>document.querySelector('[data-move=dive] .tb-toggle').getAttribute('aria-checked')==='true'),'area inherits the main area (dive on)');
  await p.click('.mv-follow input');
  ok(await R(()=>document.querySelector('[data-move=dive] .tb-toggle').getAttribute('aria-checked')==='false'),'unticked: follows the game (dive off)');
  await p.close();
}
try { await edits(); await scopes(); } catch (e) { ok(false, String(e).slice(0, 500)); } finally { await b.close(); await server.close(); }
console.log(`[moves_menu] ${fail ? 'FAIL' : 'PASS'}: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
