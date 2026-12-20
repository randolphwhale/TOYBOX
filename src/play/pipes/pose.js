// Pose targets only. The standard hero springs, costume and gear overlays
// remain in charge of the skeleton. Do not change feet or carry sockets.
export function pipePose(T, r, t, carrying) {
  // App.applySettings updates the root element, including mid-ride changes.
  const page = globalThis.document;
  const still = (page?.documentElement?.dataset?.tbReduceMotion ?? page?.body?.dataset?.tbReduceMotion) != null;
  const breath = still ? 0 : Math.sin(t * 3.25);
  const look = r.look || 0;
  if (r.pocket > 0) {
    // Draw up both boots. Look down at the courier as it passes underneath.
    T.legLX = -1.46; T.legRX = -1.23;
    T.armLX = T.armRX = -1.25;
    T.armLZ = -.32; T.armRZ = .32;
    T.torsoX = .13; T.bodyY = -.13 + .025 * breath;
    T.headX = r.traffic ? .53 : .1; T.headY = look * .4;
    T.mouth = r.traffic ? .62 : .17; T.capeX = .28;
  } else if (r.gateWait || r.wait || !r.n.rate) {
    // Palms forward at a closed shutter. At junctions, glance along the
    // selected route while the feet remain pointed along the arrival tube.
    T.armLX = T.armRX = r.gateWait ? -1.67 : -.61;
    T.armLZ = -.42; T.armRZ = .42;
    T.legLX = -.7; T.legRX = -.34;
    T.torsoY = look * .36; T.headY = look;
    T.headX = -.08 + .05 * breath; T.bodyY = -.04 + .025 * breath;
    T.mouth = r.gateWait ? .4 : .2; T.capeX = .34;
  } else {
    const fast = Math.min(1, r.speed * r.n.rate / 19);
    const bob = still ? 0 : Math.sin(t * (5 + 3 * fast));
    const slope = r.incline || 0;
    const down = Math.max(0, -slope), up = Math.max(0, slope);
    T.legLX = -.88 + .18 * bob - .46 * down;
    T.legRX = -.45 - .18 * bob - .67 * down;
    T.armLX = T.armRX = -.88 - 1.8 * up + .16 * fast;
    T.armLZ = -.74 + .51 * up; T.armRZ = -T.armLZ;
    T.headY = look * .72; T.headX = -.1 - .46 * slope;
    T.torsoX = -.18 - .2 * fast + .42 * down;
    T.bodyY = -.12 + .035 * bob; T.capeX = .6 + .66 * fast;
    T.mouth = .25 + .53 * fast;
  }
  if (carrying) { T.torsoX *= .15; T.torsoY = 0; T.bodyY = 0; }
}
