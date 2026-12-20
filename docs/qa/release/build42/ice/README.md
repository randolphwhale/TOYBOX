# Melt and Set · what the camera sees

| View | Build 41 | Build 42 |
| --- | --- | --- |
| Crossing | [Before](before-crossing.png) | [After](after-crossing.png) |
| Frozen waterfall | [Before](before-falls.png) | [After](after-falls.png) |

A transparent ice solid used to leave the depth buffer empty. The later water surface and walls then drew over the solid from behind. The shared ice material now records the depth of the shell and keeps its opacity. Bubbles, frost and glints stay separate. A closer layer of water can still cover submerged ice. Sunset lighting is warm, with some colour still visible through each surface.

The [first comparison](initial.log) on an earlier ice-only build failed the sheet threshold. Hiding the entire lake also removed the bed, which is drawn earlier and shows through translucent ice. The level camera used for the first wall view had sky behind it. See [initial samples](initial.json).

The [final check](final.log) used the actual offline files from Builds 41 and 42. It kept the complete dry comparison, added a control that leaves the bed in place while hiding just the later surface and walls, and raised the camera to put the lake behind the wall. It sampled 9 by 9 pixel regions at 960 by 480. The original three-channel-unit threshold for at least three patches per object type was retained. [All probes and hashes](ice.json) include a low view and a submerged view.

| Maximum absolute channel difference between lake and bed-only control | Build 41 | Build 42 |
| --- | ---: | ---: |
| Five sheet probes | 45 | 0 |
| Five cube probes | 70 | 3 |
| Six waterfall probes | 89 | 0 |

With the entire lake removed, the final differences reached 14, 10 and 9 respectively. These describe the influence of the background. Chromium software rendering, scripted level setup and deliberately placed cameras only. The [World check](../regression/r6/ice42.log) separately tests the geometry and gameplay. Inspect the remaining variants in other lighting, especially the suit disc where waves can intersect its upper face.
