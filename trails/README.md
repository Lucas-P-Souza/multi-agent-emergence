# Spontaneous Trails

A small simulation of students walking across a campus, which I made for a multi-agent systems course (I2SA).

Walking wears down the grass, and people prefer to walk where it is already worn. After a while there is a network of dirt paths that nobody designed.

![Paths forming on the campus](demo.gif)

Open `index.html` in a browser. There is nothing to install.

## How it works

Every student follows the same rules, and there is no leader:

- walk toward the building you want to go to
- turn slightly toward worn grass you can see ahead
- go around buildings and trees
- wear down the grass you step on
- walk faster on dirt

The grass slowly grows back, so paths that nobody uses disappear.

## What happens

The page runs a group of 60 and a single student side by side, on the same map.

The group's paths merge into shared trails. Their total length ends up around 53% of what you would get by drawing a straight line between every pair of buildings, and each trip is about 19% longer than going straight. The student alone leaves almost no trace, because the grass grows back before they pass again.

If you turn trail attraction down to 0 in the advanced settings, routes stop merging and the network stays around 86% of the straight lines.

You can also drag a building and watch the paths move.


## Credits

The model is inspired by D. Helbing, J. Keltsch and P. Molnár, "Modelling the evolution of human trail systems", *Nature* 388 (1997).

Graphics are "Tiny Town" and "Tiny Dungeon" by [Kenney](https://kenney.nl) (CC0, license files in `assets/`).
