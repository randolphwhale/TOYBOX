# Keyboard and controller evidence

The reported game is Sunny Side Up, Kickabout Canal (w1-c3). The stage, player, water, jump, camera and input poll are real in these headless runs. Browser events, withheld releases, focus omissions, stick axes and the watchdog sweep are simulation probes. No physical device or live user trace was available. A missing W release and a truly held W look identical if the operating system stops sending repeats when Space is pressed.

- walk-before.log is 72e2af4 running dev/qa/input40_handoff.mjs from 70eee24, 16/32.
- walk-B-input40_handoff.log is e48c3de, 32/32. The same test also passed on 70eee24.
- walk-pad-before.log is 70eee24 running dev/qa/input40_pad.mjs from e48c3de, 10/19.
- walk-B-input40_pad.log is e48c3de, 19/19. This was an independent controller issue. The user reported keyboard and mouse.
- walkA.log is a scratch probe on 72e2af4. walkB.log ran identical scenarios on the later fe94dd9 integration, with byte-identical results. The row marked lost simulates a missing W keyup after W repeats were interrupted by a jump. The three samples were taken on land, 24 frames after release and a further 60 frames later. The keyboard map still held W and the player travelled 6.672 m during the last simulated second. The row marked normal shows both key maps and movement cleared when the release arrived. The watchdog-only case remained in water because it did not jump. focus.log retests focus omission with the Space interruption included.
- Run the sibling lost-after-water.mjs from a Toybox source directory using node /workspace/evidence/b40/host-baselines/lost-after-water.mjs. It prints the actual results on that checkout and treats the missing-release row as evidence for review. It does not assert that an unobservable missing release is distinguishable from a real held key.
