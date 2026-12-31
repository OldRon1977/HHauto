# Lively Scene

Collects the rewards of the Lively Scene event on its tab of the event page.
The rewards sit on puzzle pieces that unlock over time; there is nothing to
fight.

| File | Content |
| --- | --- |
| `state.ts` | the two switches, the list of the collect popup, the manual sweep |
| `decide.ts` | whether to collect, which pieces |
| `read.ts` | the time to the end, the entry in the event list |
| `act.ts` | claiming the pieces |
| `ui.ts` | the icons on the pieces, "Collect all" |
| `feature.ts` | the manifest |

The selectors and the game data are in `game/livelyScenePage.ts`.

- A claim ends with the reward popup, whose close reloads the page: one claim
  per page load. The event parser and the page handler both pick the sweep up,
  and a claim marks the event stale for the pipeline.
- While the collect timer runs, a visit of the tab neither collects nor changes
  the timer, except for the two kinds of "Collect all".
- A sweep that fails, or finds none of the open pieces on the page, ends the
  manual sweep and is tried again in about an hour; the loop goes on meanwhile.
- The next refresh stays inside the event, except in its last minute: it is never
  less than a minute away.
- "Collect all" in the final window and the button ignore the collect list.
- A tab without a countdown counts as ending in an hour.
- The manual sweep is stored in localStorage and survives a browser restart.
