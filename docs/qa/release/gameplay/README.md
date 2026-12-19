# Gameplay regression records

These logs are from different stages of one pass. The editor core, offline music and track editing used the penultimate build. The binder and switch trial ran on the updated HTML. The screenshot at 800 × 600 includes a dismissible small-window advisory.

- The collision survey in collisions.json includes explicitly passable definitions. See target19.log for the five-piece follow-up after the four corrections.
- In the campaign logs, g_complete2 is Buttonwood. The Gauntlet and Unboxing routes reached credits and failed the extra full-collection requirement. The failures are kept here for follow-up.
- In the CPU timings, l20 and l21 are 10,661 pieces. h20 and h21 are 24,001. f20 and f21 are 10,933 with 272 moving hazards. Each array contains the median, 95th percentile, 99th percentile and worst time in milliseconds. There was concurrent browser and collision work during these measurements.
- The solo20.log file ends with a JSON record listing all 202 definitions that registered an interaction handler. This checks startup and the shared interaction system. It does not play each interaction through to its conclusion.

The first full wall run is f4_walls.log. The file basewalls reproduces its six failures. The corrected code produced walls26 for the original movement samples and walls25 with the expanded profiles. Use the following from the project root, adding --full for the expanded set.

```
node dev/qa/f4_walls.mjs --replay=stomp_grass_hill,kt_corkscrew_r,realm_kt_tower_spiral,fern_rib_tunnel,volt_shape_loop
```

The file repeat records a run of all three large scenes after the browser workloads finished. The files pauses and gc capture one extra moving course run using --pauses. These tests preceded the final collision fix.
