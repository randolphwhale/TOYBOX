// The dive button: dive, roll, let go of a climb, and the special move of a suit or hero (E). Interact (Q) is a button of its own.
// One press can still be both: a controller has a single button for the two, and recordings made before they were parted hold a single one.
// Such a press is marked `linked`: whatever Interact finds to do takes it (which clears action.pressed), and only what is left over is a move.
// An input with no dive button at all (a script, a test) uses its Interact button for both.
const NONE = { pressed: false, held: false, released: false };
export const diveBtn = (input) => input?.dive || input?.action || NONE;
export function divePressed(input) {
  const d = input?.dive;
  return d ? !!d.pressed && !(d.linked && !input.action?.pressed) : !!input?.action?.pressed;
}
// true once per press; a linked press is used up for Interact as well
export function consumeDive(input) {
  if (!divePressed(input)) return false;
  const d = input.dive;
  if (d) d.pressed = false;
  if ((!d || d.linked) && input.action) input.action.pressed = false;
  return true;
}
