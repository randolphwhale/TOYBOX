# Calendar and wild encounters

With no part selected open **Level Settings → Calendar**. The default uses the existing level sky and day/night settings. Choose a new source to turn on dates.

- **Simulated** runs during play. Set the date, hour and number of real minutes in a day.
- **Story events** waits until a rule, dial or sleep changes the time.
- **Computer clock** follows local time whenever the level is open, including after you return. Time-changing actions are locked. Beds restore health. The player can change their own system time.

Share a simulated or story date between levels in a game by giving them the same source and save group. Use a different group for an independent world. Seasons normally last three months. Start spring in March or September to switch hemispheres, or choose any starting month. Simulated and story calendars can override season until a rule sets it back to auto. Home uses a separate reset hour, initially 06:00.

## Make a winter festival

1. Select **Story events**, start on **2026-12-04** at **17**, and leave spring in March.
2. In Rules choose **Time → When the calendar matches** and enter `winter first fri 17-22`. Choose once per date. Add actions to start music, open gates or display a message. The trigger also works when the player first enters during that window.
3. Add another rule on a switch with **advance 24 hours**. The test date changes to Saturday. Try an **only if** calendar condition to serve a different reward on weekends.
4. Use the preview cards, time slider and weather selector to check conditions without changing the level. Preview ignores story flags. It never runs actions or grants rewards.

Separate conditions with spaces for “and” or use `|` for alternatives. Prefix a term with `!` to exclude it. A date range includes both ends. An hour range stops before the end time.

| Example | Active window |
|---|---|
| `night snow` | Night while snowing |
| `summer weekend` | Summer Saturdays and Sundays |
| `last sun` | Final Sunday each month |
| `2028-02-29` | One leap day |
| `12-20..01-06` | Annual holiday across New Year |
| `08:00-16:00` | Eight in the morning to four in the afternoon |
| `18-06 !storm` | Evening through dawn unless stormy |
| `flag:fair_open dusk` | Dusk after setting the game flag fair_open |

Use hours with minutes for clarity. Two padded numbers like `08-16` mean a month and date. Time windows are sampled during play. A jump across an entire window does not replay missed events.

## Change a wild table

Place Encounter Grass. Set **Wild pets** to `Tumblet 3, Heximp 1`, choose **Change encounters during → dusk**, select **multiply**, and enter `Heximp 3` in **Visiting pets**. In **Extra schedules** enter `rain > add > Deckcrab 2; winter > close`.

At rainy dusk outside winter the weights are now 3, 3 and 2. Preview at 18:00 with rain selected to see 37.5%, 37.5% and 25%. The winter closure stops new encounters. Existing visible pets stay themselves until caught or retired away from Pip. The same schedules work on hidden and rustling grass.

Extra rows run in order after the main selector. Each row uses a condition, change and pet list separated by `>`. Choose replace, add, multiply, remove or close. Close needs no list. A pet entry can also specify levels, for example `Tumblet 3 4-7`.

## Open a night market

Add a Vendor Stall. Enter `dusk | night` in **Opening hours** and set **Stock** to `key:3x1@winter, mana:3@summer, heart:2`. Only the current season’s special appears alongside the heart. The key costs three Sparks and sells once. Turn on **Restock every day** to refill at the Home reset hour. Limited stock then persists across visits in a saved game. The counter rechecks price, availability and quantity before taking Sparks. A closed stall gives its opening condition. Check the calendar preview before publishing.

Put a gate on the path. Under **Needs**, enter `calendar:winter dusk | item:brass_key`. It opens at winter dusk or with the key. Standard gate persistence still applies. An open gate stays open as the hour changes. Include an alternate route for a computer schedule that a player could miss.

## A winter errand

In the RPG quest editor, set **Offer during** to `winter` and give the quest a name. Turn on automatic start or choose a giver. The quest stays active after its offer window closes. Add any of these steps.

1. **Timed visit** asks the player to arrive at a marker, name or group under a calendar condition. Try `dusk` at a marker called Market.
2. **Donate** checks for a named museum item by ID, or a number of different donations if the ID is blank. Existing donations count.
3. **Furnish** checks the required number of furnishings in one room or plot. Supply an optional furniture ID for a coordinated set. Placing and removing the same chair repeatedly will not count.
4. **Make** uses the recipe ID. A Satchel Bench offers one extra trap recipe and one potion recipe in each season. A quest reward flag can then open a shortcut.

| Season | Traps | Potions |
|---|---|---|
| Spring | Sprout Launchers `spring_bundle` | Petal Tonic `spring_brew` |
| Summer | Tidal Shields `summer_bundle` | Sea Breeze `summer_brew` |
| Autumn | Harvest Boom `autumn_bundle` | Orchard Cider `autumn_brew` |
| Winter | Snow Fort Kit `winter_bundle` | Frost Dash `winter_brew` |
