// The remade weapons on both heroes, in the real World: nothing of a leg shows through the clothes when he turns side-on to shoot, he
// comes upright to shoot or strike in water, hangs on the grappling hook's rope without a somersault, climbs with both hands, first person draws the moving parts, and the colours a maker picked go wherever the weapon goes.
//   node dev/qa/successor/weaponsHeld.test.mjs
import * as THREE from 'three';
import { engine, makeWorld, stubInput, setInput } from '../lib.mjs';
const { registry } = await engine(); await registry.ensureAll();
const { FirstPerson } = await import('../../../src/play/firstPerson.js');
const { snapshotCarry, restoreCarry } = await import('../../../src/systems/hub.js'), V3 = THREE.Vector3;
let fail = 0; const ok = (n, c, d = '') => { if (!c) fail++; console.log(`  ${c ? 'ok  ' : 'FAIL'} ${n}${d ? '  (' + d + ')' : ''}`); };
const part = (type, pos, scale = [1, 1, 1], props = {}) => ({ id: type + pos.join(), type, pos, scale, props, rot: 0, yaw: 0 }), LOOK = { palette: { wood: '#2255ff', grip: '#ff2255' } };
const WEAPONS = ['bow', 'slingshot', 'squeaky_mallet', 'toy_blaster', 'grappling_hook', 'boardwalk_shotgun', 'discus'];
const play = async (who, parts, ext = {}) => { const w = await makeWorld({ version: 1, name: 'weapons', settings: { killY: -40 }, ext, parts: [{ ...part('start', [0, 0, 0]), props: { who } }, ...parts] }), si = stubInput(); setInput(w, si); const tick = (n) => { while (n-- > 0) w.update(1 / 60); }; tick(20); return { w, p: w.player, si, tick, eq: w.ctx.equipment }; };
const ground = part('block', [0, -1, 0], [40, 1, 40]), sea = [part('block', [0, -6, 0], [40, 1, 40]), part('water_sea', [0, 1.5, 0])];

for (const who of ['lad', 'lass']) {
  const { w, p, tick, eq, si } = await play(who, [ground]), m = p.model;
  for (const id of ['grappling_hook', 'toy_blaster', 'bow', 'boardwalk_shotgun']) {
    eq.reset(); eq.give(id); eq.give('squeaky_mallet');
    eq.select(eq.list.indexOf(id)); si.move.z = 1; tick(30);
    const running = eq.active === id && Math.hypot(p.vel.x, p.vel.z) > 1;
    eq.select(eq.list.indexOf('squeaky_mallet')); tick(1);
    ok(who + ' running from ' + id + ' into mallet', running && m.heldRec.stance === 'mallet' &&
      m.lad.stance.S?.rest && m.lad.stance.w > 0 && m.lad.stance.c === 0);
    tick(15);
    if ('left' in eq) ok(who + ' spare ' + id, eq.left === id ? m.leftWeapon?.parent === m.leftGrip : eq.stowed === id && m.stowedWeapon?.parent === m.backGrip);
  }
  if ('left' in eq) {
    eq.reset(); for (const id of ['wooden_sword', 'toy_blaster', 'squeaky_mallet']) eq.give(id);
    tick(5);
    for (let i = 0; i < 3; i++) {
      const { held, leftWeapon, stowedWeapon } = m;
      eq.cycle(); tick(3);
      ok(who + ' rotates all three models', leftWeapon === m.held && stowedWeapon === m.leftWeapon && held === m.stowedWeapon &&
        m.held.parent === m.grip && m.leftWeapon.parent === m.leftGrip && m.stowedWeapon.parent === m.backGrip && m.tipNode.parent === m.held);
    }
    eq.give('base_jetpack', null, { found: true }); tick(3);
    ok(who + ' back gear replaces the spare', m.backObj?.parent === m.sockets.back && !m.stowedWeapon && !m.backGrip.children.length);
    eq.reset(); tick(3);
    ok(who + ' clears the spare sockets', !m.leftGrip.children.length && !m.backGrip.children.length);
  }
  w.dispose();
}
for (const who of ['lad', 'lass']) {
  const { w, p, tick, eq } = await play(who, [ground]), m = p.model;
  for (const id of ['bow', 'slingshot']) {
    eq.reset(); eq.give(id); tick(10); m.aimPose(true); const keep = m.aimPose; m.aimPose = () => {}; tick(40);
    // the top of each leg, seen from the hips: it has to stay inside the narrower side he now shows
    const turn = Math.abs(m.torso.matrix.elements[8]), wide = Math.max(...m.legs.map((l) => Math.abs(l.position.x)));
    ok(`${who}, ${id}: side-on, his legs draw in under his clothes`, turn > 0.8 && wide < 0.1, `${wide.toFixed(3)} m from the middle`);
    m.aimPose = keep; m.aimPose(false); eq.reset(); tick(60); ok(`${who}, ${id}: put away, he stands as before`, Math.min(...m.legs.map((l) => Math.abs(l.position.x))) > 0.13);
  }
  w.dispose();
}
{
  const { w, p, si, tick, eq } = await play('lad', sea), m = p.model, lean = () => m.flipG.rotation.x;
  si.move.z = 1; tick(80); ok('swimming, he lies in the water', p.state === 'swim' && lean() > 0.8, lean().toFixed(2));
  for (const id of ['bow', 'boardwalk_shotgun']) { eq.reset(); eq.give(id); tick(5); const keep = m.aimPose; m.aimPose(true); m.aimPose = () => {}; tick(40); ok(`${id}: he comes upright to aim in the water`, p.state === 'swim' && Math.abs(lean()) < 0.25, lean().toFixed(2)); m.aimPose = keep; m.aimPose(false); eq.reset(); tick(60); }
  ok('and lies down to swim on', lean() > 0.8, lean().toFixed(2)); w.dispose();
}
{
  const { w, p, si, tick, eq } = await play('lad', [ground, part('ladder', [0, 0, 1.2], [1, 2, 1]), part('block', [0, 0, 2.2], [1, 6, 1])]), m = p.model;
  eq.give('squeaky_mallet'); tick(10); ok('the mallet is in his hand', m.held.visible); si.move.z = 1; tick(50);
  ok('on a ladder it is put away, and both hands are on the rungs', p.state === 'ladder' && !m.held.visible && m.lad.hands.every((h) => h.on), p.state); w.dispose();
}
{
  const { w, p, tick, eq } = await play('lad', [ground]), m = p.model; eq.give('grappling_hook'); tick(10); p.pos.y = 3; p.setState('launched'); p.controlLock = 1; let turned = 0;
  const at = new V3(0, 8, 20); p.loadout.grapple = { point: at }; p.loadout._grappleStep = () => {}; for (let i = 0; i < 25; i++) { p.setState('launched'); p.vel.set(0, 2, 6); w.update(1 / 60); p.loadout.frame(1 / 60); if (i > 8) turned = Math.max(turned, Math.abs(m.flipG.rotation.x)); }
  ok('pulled along by the hook he does not turn over', m.weaponLive.grapple && turned < 0.4, turned.toFixed(2)); w.dispose();
}
{
  const { w, p, tick, eq } = await play('lad', [ground]), fp = new FirstPerson(w), cam = new THREE.PerspectiveCamera(60, 1.6, 0.05, 100);
  for (const id of WEAPONS) {
    eq.reset(); eq.give(id, id === 'bow' ? LOOK : null); tick(5); fp.draw(cam, p, false); const g = fp.gun; let live = 0; const f = g.live; g.live = (s) => { live++; f(s); }; fp.draw(cam, p, false);
    ok(`${id}: its parts move in first person`, live === 1);
  }
  eq.reset(); eq.give('bow'); tick(5); fp.draw(cam, p, false); const plain = fp.gun; eq.reset(); eq.give('bow', LOOK); tick(5); fp.draw(cam, p, false);
  ok('first person: the same weapon in other colours is drawn in them', fp.gun !== plain && fp.gun.look === LOOK && !plain.parent); w.dispose();
}
{
  const { w, eq } = await play('lad', [ground]); eq.give('bow', LOOK); eq.give('toy_blaster'); const snap = JSON.parse(JSON.stringify(snapshotCarry(w.ctx))); w.dispose();
  const b = await play('lad', [ground]); restoreCarry(b.w.ctx, snap); ok('carried into the next level, a weapon keeps its colours', b.eq.looks.get('bow')?.palette.wood === '#2255ff' && b.eq.has('toy_blaster') && !b.eq.looks.has('toy_blaster')); b.w.dispose();
}
console.log(fail ? `${fail} failed` : 'all ok'); process.exit(fail ? 1 : 0);
