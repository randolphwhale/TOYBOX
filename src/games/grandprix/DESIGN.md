# Toybox Grand Prix

Use the map buttons or their displayed keyboard bindings to cycle mode, class, kart and driver. In Battle the second button selects an arena. Paddock opens a practice copy of Pit Lane from any unlocked grid. Its cup doors start Grand Prix rounds. The original grid stays intact for the editor.

| Cup | Round 1 | Round 2 | Round 3 | Round 4 |
|---|---|---|---|---|
| Acorn | Clover Loop | Trophy Park | Picnic Run | Sandal Coast |
| Clover | Pebble Ring | Windmill Whirl | Sunday Roast Raceway | Champions' Circuit |
| Brass | Canyon Run | Stampede Run | Low Tide Lap | Copper Kettle |
| Lantern | Midnight Manor | Origami Overpass | Solstice Sprint | Grimgate Gauntlet |
| Comet | Rush Hour Ring | Ringside Run | Yodelhorn Descent | Northlight Bend |
| Crown | Rush Hour Rampage | Calliope Loop | Jetstream Jubilee | Bell Tower Switchbacks |

The four missions in each row of `events.js` follow the same order. Gate challenges allow two missed hoops. Solo tests last a single lap. Mission flags and time trial medals stay separate from cup points. All six gold cups unlock Mirror class and Gold Standard.

Run `node dev/qa/kart.staff.mjs` after changing a racing line. The generator records full races at Clockwork pace, selects the slowest, median and fastest AI finishers and stores their course-relative positions. Other classes scale the replay clock. The player's personal ghost uses the existing world-space recorder.

Run `node dev/qa/kart.events.mjs` for race option integration and `node dev/qa/kart.paddock.mjs` for the Pit Lane transition and driver models. These checks do not prove a podium finish or every mission clear.
