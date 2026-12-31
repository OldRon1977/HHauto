# Club

Club features need a club. This feature switches club champions off for a player
without one, and arranges the buttons on the champions tab of the club page.

It has no settings, no timer and no block in the pipeline. Fighting club
champions is in `features/clubChampion`.

| File | Content |
| --- | --- |
| `read.ts` | the club membership from the chat data of the page |
| `act.ts` | the buttons of the champions tab |
| `feature.ts` | `onStart`, called by `app/pageStart.ts`; `onPage`, called by `app/pageHandlers.ts` on every tick on the club page |

The elements of the club page are in `game/clubPage.ts`.

- A club id of null or false means no club, as does club data that cannot be
  read. The flag `isEnabledClubChamp` of the running game is then off until the
  page is loaded again.
- On the champions tab the team skip button is hidden. The challenge is made
  visible when there is no button to skip the champion's cool-down; with the
  button it stays as the game shows it.
