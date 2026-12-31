# Path of Attraction

Collects the reward tiers of the Path of Attraction event on its tab of the
event page. A tier has a free half and one for the pass; there is nothing to
fight.

| File | Content |
| --- | --- |
| `state.ts` | the two switches, the list of the collect popup, the manual sweep, the end date |
| `decide.ts` | how the entry is booked, whether "collect all" is due, which reward is next |
| `read.ts` | the time to the end, the claimable rewards, the entry in the event list |
| `act.ts` | claiming a tier |
| `ui.ts` | the recap, "Collect all", the shortcut to the Club Champion, hiding claimed tiers |
| `feature.ts` | the manifest |

The selectors are in `game/pathOfAttractionPage.ts`.

- A claim ends with the reward popup, whose close reloads the page: one claim
  per page load. The page handler goes on after the reload.
- One sweep runs at a time. "Collect all" clicked during the automatic sweep is
  stored: the sweep takes it over if no tier is chosen yet, else the next load does.
- After a failed claim the loop goes on; the next load of the page tries again.
- Reading the entry starts no collecting. On an open tab the page handler reads it
  only with the regular or the mythic event switched on, but it collects whatever
  they and the display switches say.
- There is no collect timer. Switching "Collect" on makes the next visit of a
  listed event due at once, unless the event is completed.
- 0 seconds to the end also means unknown. The entry then books an hour, and
  the final window of "collect all" stays shut.
- "Collect all" in the final window and the button ignore the collect list.
- The manual sweep is stored in localStorage and survives a browser restart.
