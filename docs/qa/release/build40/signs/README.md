# Reading signs in Build 40

A sign chooses a short camera move when its Read panel opens. It measures the transformed text planes, tries both sides of a two-sided board and tests a path past Pip and solid scenery. A normal approach keeps its bearing. A side approach can ease up to 32° toward a readable face. A small board can favour the nearer shoulder if Pip's head covers the lettering. A tall board can raise the point of interest and tilt the view by up to 24°. The adjustment lives on the rendered view. The underlying movement direction, pitch and player zoom stay available when the panel closes.

A one-sided board seen from behind, an obstructed shot or a projector without lettering can simply keep the current view. So can a recent manual adjustment, restricted camera, first-person mode or active boss camera. Movement of the camera by hand overrides the composition. Dialogue suspends competing automatic heading adjustments, including boss framing. The boss camera resumes when the panel closes. A scaled sign now keeps the panel open across the same approach range that offered the prompt.

## Measurement

The comparison uses source bcd515f before the fix and fe06cd5 with the shared dialogue gate in 022c98b. The pre-change runs used the same tests with `--baseline`. The two baseline logs illustrate the problem. Only the later runs enforce the new behaviour.

| Approach | Previous absolute turn | New absolute turn |
| --- | --- | --- |
| Straight, either face | 34.4° | 0° |
| Facing away, other face visible | 145.6° | 0° |
| Already alongside the writing | 55.6° | 0° |
| Side, text edge-on | 34.4° | 32° |

- `node dev/qa/signFrames40.mjs` runs [45 sign cases](sign-after.log) plus the shop and NPC controls. It projects the actual panel corners, checks gaze and hero position, follows the turn over time and tests the return. The edge-on camera reaches 76.9–77.0°/s at 30, 60 and 144 Hz. The [old run](sign-before.log) also shows the scale-six board losing its panel immediately at 9.5 m. The controls retained their 0.2 and 0.6 radian offsets.
- Coverage includes a shoulder view at scale 0.55, a 3 × 1.2 × 0.4 board, narrow aspect, obstruction on one or both sides, manual look, zoom, fixed and limited views, cutscenes, first person, hidden and removed owners. The six gravity orientations use real gravity fields with a fixture that mounts an upright sign in each local frame. They do not model a ride on a rotating platform.
- `node dev/qa/signMascot40.mjs` walks from spawn to Dot's sign in **The Unbeaten Mascot** and presses Read. From 1.25 to 6.75 seconds after opening, it tracks a stationary landmark 40 m along the original measurement sightline at 1,914 px image width. With uneven frame intervals spanning 30–144 Hz, horizontal span fell from [31.54 px](mascot-before.log) to [0.26 px](signMascot40.log). The largest one-frame change fell from 31.33 px to 0.022 px. Fixed 60 Hz concealed most of the earlier shake but still turned the camera about 104°. Both new runs held the approach bearing exactly.
- `node dev/qa/mascot40.mjs` examines the [court landmark](mascot40.log) further into the hold, using mixed 20–120 Hz input, a custom starting yaw and control cases including non-sign dialogue. These runs compare projections at specified cadences. The numbers are independent of the exact amplitude in a recorded video.

## Compatibility

The other Node commands use `node dev/qa/<name>.mjs`. [fx_signs](fx_signs.log) passed 355 checks. [npcRigs40](npcRigs40.log), [cameraStats40](cameraStats40.log), [f5_camera](f5_camera.log) and [f1_camera.test](f1_camera.test.log) also passed. [v1_camera.test](v1_camera.test.log) passed 45 of 46 checks at lower process priority alongside a build and two browser jobs. The 1.5 ms Node timing target was exceeded, with a maximum of 2.786 ms. [Unchanged repeat](v1-default.log) at normal priority passed 46 of 46 with a 1.079 ms maximum. Neither timing run predicts display frame rate.

The camera composes from the scene at opening. It does not continually re-stage the view if a board animates, a new wall moves in front of it or an authored event rearranges the scene. The normal camera collision system remains active and the complete message remains available in the panel.

## In progress at handoff

[Initial offline comparison](offline-first.log) used the original 40p.html and integrated 59d9301. In the Mascot arena the largest single-frame change of a projected landmark at 1,914 px width during a five-second hold fell from 45.35412 to 0.000117 px. The script walked with W and A input and opened the sign with E. Separate controlled front, side and reverse approaches used a real Read interaction on a small lawn. The screenshots revealed a bobble over the lower line, a see-through silhouette over the reverse side and the previous sign's text in the portrait. Commit fe06cd5 checks the lower edge, suspends the silhouette for a planned read view and keys the portrait by reader. The headless test now measures 5.022 px between the lowest writing edge and the highest hat vertex on straight approaches at 600 px height.

The last offline screenshots predate those three fixes. Rerun `node dev/qa/signBrowser40.mjs --file ../../roll42/signs42.html --out ../sign42` on the new build to confirm them and first person visually. The 45 cases and two Mascot scripts ran on fe06cd5. Other compatibility results above were taken before this last adjustment. The compatibility repeat stopped at handoff.
