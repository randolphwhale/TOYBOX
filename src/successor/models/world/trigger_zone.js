// Second round, plain: pink box, two white boot prints. Something happens when somebody steps in.
import { zone, icon, oval, ZONE } from './_p_zone.js';
import { shine, WHITE } from './_plain.js';
export default zone({
  id: 'trigger_zone', label: 'Trigger Zone', size: [4, 3, 4], color: ZONE.trigger, touch: 'touch only: rules hear who enters and leaves',
  emblem(add) { for (const [s, y] of [[-1, 0.12], [1, -0.12]]) { add(icon(oval(s * 0.25, y + 0.1, 0.19, 0.25, s * -0.12)), shine(WHITE)); add(icon(oval(s * 0.22, y - 0.29, 0.14, 0.11)), shine(WHITE)); } },
  variants: [{ label: 'Normal, 4 x 3 x 4 m', opts: {} }, { label: 'Someone is inside', opts: { on: true } }, { label: 'Round', opts: { shape: 'round' } }, { label: 'Small, 2 x 2 x 2 m', opts: { size: [2, 2, 2] } }, { label: 'Big, 14 x 6 x 10 m', opts: { size: [14, 6, 10] } }],
  notes: 'A clear pink box with two boot prints floating in it: something happens when you step in here. While someone is inside, the frame turns yellow and the prints hop. You only see it in the editor.',
});
