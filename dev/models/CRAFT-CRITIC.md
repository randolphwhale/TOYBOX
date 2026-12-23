# Round 3: the critic

You did not build this piece and you owe it nothing. Judge it as the art director of a first-party Nintendo 3DS game would, for an owner who turned down round 1 as
"too detailed. You're overestimating how detailed a 3ds model should be" and round 2 as "phone game stuff, almost as if made out of playdoh, in some cases even simplified compared to their legacy equivalents".
**Both failures are live.** The new version was made to cure round 2, so the likeliest fault now is round 1's: too many ideas, noisy paint, thin bits, muddle at handheld size.

Read `/mnt/project-files/successor/remodel/CRAFT.md`, then the module `src/successor/models/r3/<id>.js`. Change no files in the repo.
Pictures: `/tmp/appr.jpg` (approved Spring Pad and Locked Door), `/tmp/shots/<id>-compare-me.jpg`. Render your own, one at a time, with your own tag, and open them with Read:
`node dev/models/shot.mjs <id> --tag=crit [--variant=n] [--t=s] [--zoom=1.8] [--views='[["close",0.5,0.4],["low",-0.6,-0.25],["top",0,1.3],["px",-0.3,0.45,"px"]]']` and `node dev/models/compare.mjs <id> --tag=crit --big`.
Look at every variant, several moments of the animation, below, close up, and the handheld pixel view. Look for holes, flicker, floating or intersecting parts, broken joins, stretched or repeating texture.

Answer, with evidence from pictures you opened:
1. Clay? Phone game? Less than Build 42 (feature by feature)? Cluttered or noisy? Yes or no each, and why.
2. Beside the approved pieces and Pip: same game, same amount of detail, same brightness and saturation?
3. Does it say what it does within half a second at handheld size? Is it itself, and not its neighbour?
4. Verdict: PASS or BACK. PASS only if you would put it in the finished game as it stands.
5. The changes that would improve it most, at most six, in order, each concrete enough to do (which part, what is wrong, what it should become). Say what to REMOVE or calm as readily as what to add. List defects separately.
6. What is good and must not be lost.
Under 350 words. Triangles: about 1,000 for a small piece, up to 3,000 for a big machine, only where they show. No flattery, and no invented faults.
