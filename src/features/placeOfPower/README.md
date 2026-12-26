# Places of power

Collects the rewards of the places of power and sends girls to them again.
Collecting and starting are still in `Module/PlaceOfPower.ts`.

| File | Content |
| --- | --- |
| `state.ts` | the settings, the list of places to start and what belongs to it |
| `decide.ts` | the choice of girls, the needed power, the longest stay |
| `ui.ts` | the compact view and the number on each place |
| `feature.ts` | the manifest |

The selectors of the place numbers and of the girl choice are in
`game/placeOfPowerPage.ts`.

## Rules

- A change of the switch, of "all places" or of the filter, and the start of a
  paranoia rest, drop the list of places to start.
- With precision on, girls are chosen so that their power does not exceed what is
  needed. A team scores its share of the needed power times
  `1 / sqrt(girls) + 0.28`, at most 1, so fewer girls win.
- With precision on, a place is not started while more than 9 h 30 min remain.
