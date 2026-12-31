# Double Penetration

Collects the reward tiers of the Double Penetration event on its tab of the
event page. The event has nothing to fight.

| File | Content |
| --- | --- |
| `state.ts` | the two switches, the list of the collect popup |
| `read.ts` | the time to the end, the entry in the event list |
| `act.ts` | claiming the tiers |
| `ui.ts` | the recap, "Collect all", the Club Champion buttons |
| `feature.ts` | the manifest |

The selectors and the pass are in `game/doublePenetrationPage.ts`.

- Tiers are claimed right after the event parser has read the tab. The page
  handler claims nothing by itself.
- "Collect all" in the final window and the button ignore the collect list.
- One run at a time: a click on "Collect all" during a run does nothing, a click
  after it claims what is still open.
- A failed run is tried again in about an hour; the loop goes on meanwhile.
- A tab without a countdown counts as ending in an hour.
- The halves of a tier carry no state filter, and only the blocker tells whether
  the pass is owned.
