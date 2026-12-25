# Monthly card

A monthly card raises the maximum of six energies: troll fights, season, penta
drill, quest, league and pantheon. The menu checks each threshold against a
pattern, and the fixed patterns in `config/InputPattern.ts` stop at the maximum
without a card. This feature reads the maxima of the account and gives the menu
the wider patterns.

It collects nothing, has no settings, no timer and no block in the pipeline.

| File | Content |
| --- | --- |
| `read.ts` | the maxima from the hero data, only for activities the game variant has |
| `decide.ts` | maximum to pattern |
| `feature.ts` | `readInputPatterns`, called by `Service/StartService.ts` before the menu is built |

- A threshold goes up to one below the maximum, a run threshold up to the maximum.
- League and pantheon know only the maxima listed in `decide.ts`. With any other
  value the fixed pattern stays.
- When the hero data cannot be read, the patterns found so far are used and the
  rest stay fixed.
