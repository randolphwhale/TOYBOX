# Build 39 • Ribbon Moon

The foot position stayed on the collision surface while the model could drift visibly. The previous model compared Y coordinates expressed in different rotating frames. Height smoothing now measures the world displacement along the bisector of the previous and current up axes. Consecutive frames on the same smooth planetary surface bypass step correction. Mounted Pip follows the seat directly. Ordinary steps still ease and sharp orientation changes clear stale offsets.

Run the matching scripts in dev/qa with Node. before.log is the failing run against Build 38. Its assertion failure is expected. ribbon39.log records shape, frame rate, minimum and maximum signed model-root height above analytic terrain, worst physical deviation, worst visual-to-physical displacement, final model height after stopping and ungrounded frames. The translated and enlarged cases use the figure eight.

mesh39 casts rays against the triangles of the rendered tube and checks a plain 0.25-unit step separately. The analytic curve and its triangle approximation differ by up to 0.033 units in these samples. The test checks model origin at the feet, not individual animated boot vertices.

actors39 logs type, variant, installed behaviour, travel, maximum entity-to-render displacement, rider displacement, grounded surface deviation, grounded frames sampled, alive and still mounted. The second Walker, Charger and Jelly Wobbler use enlarged pacing. The Dozer uses its native motion. The two karts, Trotter and Bounder use two steering inputs each. These checks do not cover every actor or animation.

browser39 drives the actual offline HTML in Chromium. Place the HTML one directory above the source root to reproduce. The surface, rider, rotation, direction and flip regressions are retained with the build.
