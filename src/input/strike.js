// "Did the player hit something?" for pieces and minigames that watch the buttons themselves: Attack or Spin, whichever is in use.
// Gear, rides and weapon code read `attack` directly instead. Works with input stubs and old recordings that have no `spin`.
const live = (b) => !!b && (b.pressed || b.held || b.released);
export function strikeBtn(input) {
  const a = input?.attack, s = input?.spin;
  return live(a) || !live(s) ? a : s;
}
