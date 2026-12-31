# Places of power

Collects the rewards of the places of power and sends girls to them again.

| File | Content |
| --- | --- |
| `act.ts` | one run: collect when there is no start list, then start the places |
| `collect.ts` | the list: locked places, claiming, the start list, the timers |
| `start.ts` | one place: its page, the girls, the start |
| `state.ts` | the settings, the list of places to start and what belongs to it |
| `decide.ts` | the choice of girls, the needed power, the longest stay |
| `ui.ts` | the compact view and the number on each place |
| `feature.ts` | the manifest with the block and when it is ready |

The selectors of the list and of the page of a place are in
`game/placeOfPowerPage.ts`.

## Rules

- A change of the switch, of "all places" or of the filter, and the start of a
  paranoia rest, drop the list of places to start.
- With precision on, girls are chosen so that their power does not exceed what is
  needed. A team scores its share of the needed power times
  `1 / sqrt(girls) + 0.28`, at most 1: of two teams with the same
  power the one with fewer girls wins.
- With precision on, a place whose stay would be longer than 9 h 30 min with the
  chosen girls is not started. A stay that cannot be read counts as longer.
- The list is read only while there is no start list; an empty one means that
  everything is started, and the run goes home and gives the slot up.
- One reward is claimed per visit of the list, under the POST mutex, followed by
  a pause for the server and a reload of the list.
- Places are started in the order of the filter, those outside it are dropped.
  A place without girls, with too few girls, with too long a stay or whose page
  does not open is left out until the start list is dropped or comes out empty.
