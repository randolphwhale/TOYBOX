// Second round, plain: blue box, Pip's bobble hat. Only the player counts here.
import { lathe, ball } from '../worldkit.js';
import { zone, ZONE } from './_p_zone.js';
import { shine, WHITE, YELLOW } from './_plain.js';
export default zone({
  id: 'logic_player_zone', label: 'Player Detector Zone', size: [4, 3, 4], color: ZONE.player, touch: 'touch only: sends its signal while the player is inside',
  emblem(add) {
    add(lathe([[0.46, -0.24], [0.42, 0.0], [0.26, 0.24], [0.08, 0.34], [0, 0.34]], { seg: 14, fillet: 0.1, steps: 1, cos: 0 }), shine(0x22c5b4));
    add(lathe([[0, -0.42], [0.46, -0.42], [0.53, -0.32], [0.46, -0.16], [0.36, -0.16]], { seg: 14, fillet: 0.05, steps: 1, cos: 0 }), shine(WHITE));
    add(ball(0.17, 10, 7), shine(YELLOW), { p: [0, 0.42, 0] });
  },
  variants: [{ label: 'Normal, 4 x 3 x 4 m', opts: {} }, { label: 'Pip is inside, signal on', opts: { on: true } }, { label: 'Small, 2 x 2 x 2 m', opts: { size: [2, 2, 2] } }, { label: 'Big, 14 x 6 x 10 m', opts: { size: [14, 6, 10] } }],
  notes: "The blue sister of the Trigger Zone. Pip's bobble hat floats in it, because only the player counts here. When Pip steps in, the frame turns yellow and the hat hops: the signal is on.",
});
