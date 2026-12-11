# Penguins in the Blizzard

A simulation of emperor penguins trying to stay warm in a storm, which I made for a multi-agent systems course (I2SA).

Each penguin only reacts to how cold it is and to the neighbours around it. Together they form a huddle where they take turns on the cold side, although no rule tells them to.

![Penguins huddling as the wind turns](demo.gif)

## How to run

Nothing to install and no server needed. Either download the repository as a ZIP or clone it:

```
git clone https://github.com/Lucas-P-Souza/multi-agent-emergence.git
```

Then open `penguins/index.html` in a browser (double-click it).

## How to use

- The big window shows a colony of 80 penguins. The small one in the corner shows a single penguin with the same rules. Click the small window to swap them.
- Use the sliders to change the speed, the number of penguins and the wind strength. Click or drag the compass to turn the wind.
- `+` and `-` zoom the colony. "Show path" zooms out to the point where the group started, and the mini-map in the corner shows the path of the group (red) and of one followed penguin (pink). Click another penguin to follow it.
- "Charts and diagram" scrolls down to the measurements, a short explanation and a diagram of the mechanism.
- `Space` pauses.

## How it works

Every penguin follows the same rules, and there is no leader:

- it loses heat on any side that isn't covered by a neighbour, faster in the wind
- if it gets cold and is too exposed, it starts walking
- it walks with its back to the wind, toward neighbours it can see
- if someone is in the way, it goes around them
- it stops once it feels sheltered

## What happens

Penguins on the windy side get cold, walk around the group and squeeze in on the sheltered side. Others arrive behind them, so they end up in the middle and later on the edge again. Because this keeps repeating, the whole huddle slowly drifts downwind.

With 80 penguins in a 70 km/h wind, the group stays around 38 °C and drifts about 4 m in two simulated minutes. A penguin alone with the same rules freezes in about a minute. Without wind the huddle still forms, but it stops rotating.

Time is sped up a lot: a real huddle takes hours to do this.


## References

- R. Gerum et al., "The origin of traveling waves in an emperor penguin huddle", *New J. Phys.* 15 (2013)
- A. Waters, F. Blanchette and A. Kim, "Modeling huddling penguins", *PLoS ONE* 7(11) (2012)
- C. Gilbert et al., "Huddling behavior in emperor penguins" (2006)
