# Building a shared village

Put a Home Plot in the starting level. Put a Noticeboard with Town goals enabled in every area, including pocket rooms. On levels without a plot, the board restores the clock and equips the four tools. The first board in a level determines the task reward, calendar and whether a rank 3 ceremony can clear it. Make the ceremony level the credits target. Use labelled doors back to named entrances outside each destination.

Give each garden and room a distinct name. A room name ties together its furniture, and a bed name plus its coordinates selects the crop array. Watered beds grow even while away. A villager's name carries friendship and requests across rooms. Move in on day controls their first appearance.

The Home catalogue already supplies twenty pieces for each of sixteen themes, plus eighty shared pieces. The default pools contain 64 fish, 64 bugs, 30 finds and 24 crops. Include all eleven water types and all nine insect habitats for variety.

Run node dev/qa/g7_town.mjs and node dev/qa/w3_home.test.mjs. The former checks travel, wallet, donations, growth, festivals, save size and the ceremony. The latter exercises tool mechanics. The Buttonwood route models catches through kit APIs. Visit replays check access to each destination. Open-ended destinations have no mandatory goal star, so the Game Doctor warns about them.
