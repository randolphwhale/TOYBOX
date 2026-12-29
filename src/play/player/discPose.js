// The release happens on the press. The ready pose is already wound up.
// All targets are in the hero's own frame. Leave the hips and feet to locomotion.
const clamp = (x, a, b) => Math.max(a, Math.min(x, b));
const ease = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const mix = (a, b, k) => a + (b - a) * k;

export function discPose(A, p, T, st, dir, palm, pole) {
  const m = A.m, live = m.discLive, out = live?.out;
  const { mode, thrown = 9, caught = 9 } = live || {};
  m.grip.rotation.x = 0;
  if (st === 'dive' || st === 'pound' || st === 'dead' || st === 'hurt' || mode === 'sprung') return;
  // A downward shot can start rolling before the arm finishes. A fresh
  // release (including a button chord) restarts the throw clock.
  if (!out || A.discClock == null || thrown <= A.discClock) A.discKind = live?.kind;
  A.discClock = out ? thrown : null;
  const kind = A.discKind;
  const low = kind === 'roll' || kind === 'ring', around = kind === 'spin' || kind === 'ring';
  const launch = out ? ease((thrown + A.dt) / 0.08) * (1 - ease((thrown - 0.11) / 0.23)) : 0;
  const wait = out ? ease(thrown / 0.26) : 0;
  // sin(PI) is slightly positive. End the catch explicitly so the balance
  // target stops replacing the free hand's floor contact and walking swing.
  const give = out || caught >= 0.23 ? 0 : Math.sin(Math.PI * Math.max(0, caught) / 0.23);
  // Turn toward the returning toy, even when running past it. Don't twist
  // the neck all the way round when it crosses behind the player.
  let side = 0, high = 0, approach = 0;
  if (out && live.at) {
    const d = dir.copy(live.at).sub(p.pos).multiplyScalar(1 / (p.scale || 1));
    d.y -= 0.85;
    const distance = Math.max(0.01, d.length());
    side = (d.x * Math.cos(p.yaw) - d.z * Math.sin(p.yaw)) / distance;
    high = d.y / distance;
    if (mode === 'back') approach = 1 - ease((distance - 0.7) / 4);
  }
  const receive = out ? approach : 1 - ease(caught / 0.14);
  if (st === 'swim') {
    const upright = out ? Math.max(1 - ease((thrown - 0.24) / 0.3), mode === 'back' ? 1 : 0) : 1 - ease(caught / 0.24);
    T.flipX *= 1 - upright;
    T.headX *= 1 - upright;
  }
  const drive = launch * (1 - receive), force = live?.big ? 1.22 : 1;
  const up = kind === 'up', down = kind === 'down';
  const sweep = around ? ease(thrown / 0.22) : 0;
  const look = out ? 1 - 0.6 * approach : 0;
  const turn = 0.15 - 0.21 * wait - (around ? 1.1 : 0.86) * drive * force - 0.52 * receive + 0.32 * give;
  // Keep the supporting shoulder on its ordinary path when carrying the disc.
  const moving = st === 'crouch' || st === 'run' || st === 'tiptoe';
  const twist = moving && !out ? Math.max(receive, give) : 1;
  T.torsoY = mix(T.torsoY, T.torsoY * 0.35 + turn, twist);
  T.headY = mix(T.headY, -turn * 0.86 + side * look * 0.56, twist);
  T.headX -= high * look * 0.48;
  T.torsoX += (up ? -0.3 : low || down ? 0.32 : 0.14) * drive - give * 0.12;
  T.torsoZ += (up ? 0.2 : -0.12) * drive + 0.08 * give;
  T.mouth = Math.max(T.mouth, drive * 0.75);

  // Carry on a slant at the outside hip. The throwing hand cuts forward,
  // opens while waiting and gives back at the elbow on contact.
  const bob = 0.025 * Math.sin(m.time * 5);
  let x = 0.6 + 0.1 * wait, y = 0.72 + bob + 0.14 * wait, z = 0.09 + 0.04 * wait;
  x = mix(x, up ? 0.68 : around ? 0.78 : 0.28 + side * 0.32, drive);
  y = mix(y, up ? 1.36 : down ? 0.31 : low ? 0.43 : 0.89 + 0.41 * high, drive);
  z = mix(z, up ? 0.16 : around ? 0.59 - 0.96 * sweep : down ? 0.28 : 0.77, drive);
  x = mix(x, 0.31 + 0.29 * side, receive) + 0.09 * give;
  y = mix(y, 0.85 + 0.36 * high, receive) + 0.09 * give;
  z = mix(z, 0.52 - 0.22 * Math.abs(high), receive) - 0.16 * give;
  const tilt = 0.48 - 0.39 * Math.max(receive, drive) + 0.22 * give;
  A.hand(1, x, y, z, { tag: 'disc', dir: dir.set(1 - drive, -tilt + (up ? drive : down ? -drive : 0), -0.44 + 1.5 * drive + 0.55 * receive + wait * 0.45 * (1 - receive)).normalize(),
    palm: palm.set(-tilt, -1, 0), pole: pole.set(1, -0.65, -0.45) });
  if (drive > 0 || give > 0 || receive > 0) {
    const balance = Math.max(drive, give, receive);
    A.hand(0, 0.45 + 0.21 * drive, 0.7 + 0.12 * drive, -0.31 * drive + 0.22 * give,
      { tag: 'balance', k: balance, dir: dir.set(-0.6, -0.5, -0.6).normalize(), palm: palm.set(0, -1, 0) });
  }
}
