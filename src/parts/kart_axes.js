// Walking normalises diagonals. Map the disc back to independent pedal and
// steering axes, preserving the radius of partial gamepad input. Unnormalised
// AI control pairs and scripted input are already independent.
export function pedalGain(x, z) {
  const radius = Math.hypot(x, z);
  return radius > 0 && radius <= 1.001 ? Math.min(1, radius) / Math.max(Math.abs(x), Math.abs(z)) : 1;
}

// Small taps trim a line. A sustained key builds to full lock. Release and
// direction reversals clear the previous lock with no input delay.
export function wheelInput(body, steer, dt, speed, direct) {
  if (direct || !steer) return body.wheel = steer;
  if (body.wheel * steer < 0) body.wheel = 0;
  const lag = 0.05 + 0.03 * Math.min(1, speed / 20);
  body.wheel += (steer - body.wheel) * (1 - Math.exp(-dt / lag));
  return 0.36 * steer + 0.64 * body.wheel;
}
