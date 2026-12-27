# Merging and publishing the successor: handover

> **Superseded (26 Dec 2026).** The merger's current handoff, w's decisions, the roadmap and the job issues are in the private repository `randolphwhale/toybox-notes` (start with its `AGENTS.md` and `HANDOFF-MERGER.md`). Paths below under `/mnt/project-files/` refer to the old shared folder; the gallery steps belong to the Claude project. This file is kept for its history.


For the thread "Merge and publish the successor", which merges every finished branch into `successor` and publishes it. Written 25 Dec 2026 at build a93874a.

## Settled first

**Lad and Lass are abstract cartoon people, not children, and looks w has approved stay as approved.** Read [HEROES.md](HEROES.md). Lass's base layer is the sweetheart-line sports top and high-cut briefs w approved; `approvedLooks.test.mjs` guards it. Never take approved work out on your own.

## Your part

- You alone push to `successor`, deploy, and edit `docs/successor/PIECE-CHECKLIST.md` (copy it to `/mnt/project-files/successor/plan/PIECE-CHECKLIST.md` after each edit), `/mnt/project-files/successor/DECISIONS.md` and `/mnt/project-files/successor/plan/ROADMAP.md`. Other threads send you lines. Re-read a shared file just before you change it; the folder is a network mount.
- Merge each finished branch soon after it lands. Resolve conflicts by understanding both sides.
- New models, poses, animations and looks go in only once w has approved them: in `docs/successor/approved.json`, `words` holds only w's own words (extra context in `later`). A thread's note is not w's approval; w's words in its thread or the gallery's `reviews` (`status: approved`) are.
- A remake never replaces the legacy piece: it gets a new id beside it, and a row in `SPLITS` in `src/systems/pieceEra.js` with the next `v` (raise `PIECES_VERSION`). Branches published together may share one `v`. Now at 11.
- When w says something applies generally: a checklist line, and a gate check where a machine can check it. A remark about one piece is about that piece. Every checklist line ends with `[check: name]`, `[by eye]` or both; `pieceRules.test.mjs` checks this.
- After each publish: "New in build X" lines in `/mnt/project-files/successor/plan/TEST-BRIEF.md` (before "## Known, no need"); tell the threads whose work went live; mark the gallery.

## From a branch to the live page

1. `git fetch origin <branch>` and `git merge --no-edit <commit>`. If a branch also holds unapproved work, take only the named files: in a worktree on the branch's base, `git checkout <commit> -- <files>`, commit, and merge that commit (see the scrolls merge, 419a2c03).
2. Conflicts in `approved.json`, `combosLooked.json`, `pieceRules.known.json`: `python3 dev/merge/resolve-json.py <files>`. `pieceEra.js` (SPLITS rows), the `SHOWN` lists in `combos.test.mjs` and `modelSpin.test.mjs`: keep both sides by hand. `src/franchises/manifest.meta.gen.js`: take either side, then `node dev/build/manifest.mjs`.
3. Checks for what changed, then the full gate: `(setsid node dev/qa/successor/gate.mjs > /tmp/gateN.log 2>&1 &)`. It builds to `/tmp/toybox-gate/dist` (copy that to `/tmp/distN` after "build ok" for your own looks), runs about 184 checks in 30 to 40 minutes, and ends with "No new failures" when clean. Wait with `pgrep -f successor/gate.mjs`; read `grep -v ^ok /tmp/gateN.log`; per check logs are `/tmp/toybox-gate/dev_qa_..._mjs.log`. Never run two gates at once, and do not change the tree while one runs. After a failure, rerun only that check.
4. Look at the change in the built game (`openApp(dist)` from `dev/qa/lib.mjs`, real key presses, screenshots).
5. `git push origin HEAD:successor`, then `gh api -X POST repos/randolphwhale/toybox/actions/workflows/pages.yml/dispatches -f ref=master`. It takes 2 to 6 minutes. **Before telling anyone it is live**, check that the page at https://randolphwhale.github.io/TOYBOX/successor/ loads `assets-<your commit>`, then `node dev/merge/live.mjs` prints "mode play errors []". Docs-only commits are pushed without deploying. Publishing also builds the before-and-after page of the skirt fixes at `/successor/compare/skirt/` (`dev/build/build.mjs`); take it out once w has decided.

## Known failures and flaky checks

- Known (recorded): `level.compat`, `v2_palette`, `v2_shell`, `dev/A/movement`.
- Timing checks that fail only on a busy machine: `collision` (speed lines, in `dev/A` too), `turnedSpeed` (milliseconds a frame near loops), sometimes `skyboxBrowser`, `handheldUi`, `placing.browser` ("make a group"). Tell them apart by rerunning the one check alone with nothing else running: if it passes 2 or 3 times, it was the load.
- Playwright's full headless Chromium (the default of `chromium.launch()`) paints the play screen so slowly here that the page stops answering and memory climbs into gigabytes, in older builds too. Use the headless shell (`dev/qa/lib.mjs`, `dev/merge/live.mjs`). On a real graphics card this is not known to happen, but nobody has measured it.
- Playwright's Chromium may freeze when Play starts because the game asks to capture the mouse (seen by the gravity thread; not with `openApp`). For a page that does not test the cursor: `addInitScript(() => { Element.prototype.requestPointerLock = () => Promise.reject(new Error('no mouse here')); })`.
- The machine has 4 cores, no graphics card and a shared memory limit: at most two heavy browser checks at once.

## The gallery (Remodel gallery, artifact `66a5a096-964f-421a-9f50-40293483e37d`)

When a remade piece goes live: `db_write` op `set`, path `states/<gallery piece id>`, data `{ "state": "live", "at": "<ISO time>" }`. If the document exists, read it first and send `ifVersion`. Never change `reviews`: those are w's own answers.

## Waiting

- Ready, not merged: nothing.
- Waiting for w, do not merge: fire on Flame Jet, Brazier and Oil Puddle (`claude/project-thread-9vu7zd`; gallery state "look"); combo moves (`claude/project-thread-qoyqc1`); red and white checkpoints; the Coin with its gold 1; the other round 3 gallery models; `terrain/glints` never.
- The new kart driving (`claude/project-thread-wfrltq`, 3b7bd724; off unless a level's `kartDrive` is 'new') waits until w has judged the feel on the Kart test track page. `manifest.meta.gen.js` conflicts: regenerate it.
- Lass's thread (`claude/project-thread-28ho02`) matches successor; nothing to take.

## Open faults

- A kart let go for a moment near the ground, very rarely (BUGS.md 107; left for the new kart).
- Rollabout: the door glass passes close to Lad's head for 2 to 3 frames when getting in or out.
- `r3/base_bomb.js` still draws its own older fire (gallery only).
- RPG `equip` may let one charm fill both charm slots (untested).
- Never tested anywhere: a real graphics card, Firefox or Safari, a real gamepad, a phone, people's own saved levels.
