# Seasonal event

Claims the reward tiers, the rank rewards and the free card of the seasonal
event and sweeps every tier that is left in the final window.

| File | Content |
| --- | --- |
| `state.ts` | the three switches, the list of the collect popup |
| `read.ts` | whether an event runs, the pass, the time to the rank reset |
| `act.ts` | claiming tiers, rank rewards and the free card, reading the end |
| `ui.ts` | hiding claimed tiers, the recap, "Collect all", page styles |
| `feature.ts` | the manifest with its three blocks and the panel row |

The selectors are in `game/seasonalPage.ts`.

- With "wait for contest" on, collecting tiers waits for the next contest,
  "Collect all" does not. The rank rewards and the free card wait as a whole.
- "Collect all" in the final window ignores the collect list. While the end is
  unknown it claims nothing and looks again in about 6 hours.
- A run of the script ends on the home page. After the "Collect all" button, or
  when a run fails, the page stays and the loop goes on there; a failed run sets
  both collect timers.
- The end is read from the page. Once the page handler has read it, it is not
  read again on this page load.
- The milestones of the girls (`showGirlMileStones`) are not shown: their markup
  does not fit the current event page.
