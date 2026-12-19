# CPU and scene traversal

The 600-update comparisons on this machine use the same routes before and after. Each has 60 warm-up steps and includes simulation, scene graph transforms and scene pre-render hooks. Elapsed time arrays in b1, b2, b5 and b6 show median, 95th percentile, 99th percentile and worst time in milliseconds. The g files list slow frames with any overlapping garbage collection. Other tests sharing the machine can affect frame times.

| Route | Log | Median | 95th percentile | Worst | Over 16.67 ms | Over 50 ms |
|---|---|---:|---:|---:|---:|---:|
| 24,001 pieces before | b1 | 3.847 | 6.918 | 17.619 | 1 | 0 |
| 24,001 pieces after | b5 | 2.539 | 4.901 | 11.485 | 0 | 0 |
| 10,933 pieces with 272 hazards before | b2 | 8.988 | 13.715 | 50.647 | 7 | 1 |
| 10,933 pieces with 272 hazards after | b6 | 5.399 | 7.884 | 23.118 | 2 | 0 |

The two large scenes submitted unchanged mesh and triangle counts. The render_work test compares exact world matrices with full hierarchy traversal at sampled frames, exercises joystick, buttons and cabinet decorations, and checks the editor wakes up after play. It includes a synthetic hidden editor with 10,000 pairs of groups. The arcade shelf test covers 780 measured frames after warm-up. The a1 log precedes cabinet transform caching. The a4 and arcade_perf runs use the change. All three reached the same visible mesh count. Timings in this small scene vary enough that a speedup in real play remains unverified.

Run in the project directory with dependencies installed.

```
node --cpu-prof dev/qa/large_world.mjs 150 --mixed --pauses
node --cpu-prof dev/qa/large_world.mjs 100 --mixed --festival --pauses
node dev/qa/large_world.mjs 100 --mixed --festival --pauses --soak
node dev/qa/render_work.mjs
node dev/qa/arcade_perf.mjs
```

A separate stress run in soak and soak_pauses covers one minute of simulated movement on the obstacle route. These tests exclude GPU drawing, operating system input and browser scheduling.

The first 3,600-step run logged 5.328 ms median, 9.614 ms at p95 and 13.138 ms at p99. Eleven updates exceeded 16.67 ms. Two exceeded 50 ms, with a worst delay of 107.519 ms. The second run, in soak2, recorded 5.316 ms median, 10.750 ms at p95 and 15.010 ms at p99. Fifteen updates exceeded 16.67 ms, two exceeded 50 ms. Both of the longest updates used appreciable CPU time on the simulation thread. They took 53.03 and 60.45 ms of wall time, with 43.42 and 49.92 ms of thread CPU time. Neither overlapped reported garbage collection. These longer stress tests still show occasional stalls. A physical GPU browser playthrough and longer traces are needed.
