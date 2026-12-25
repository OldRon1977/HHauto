# Club champion

Fights the club champion up to the number of tickets the player wants to spend.

| File | Content |
| --- | --- |
| `state.ts` | the ticket limit, starting him |
| `decide.ts` | when to look again, from the countdown of the club page |
| `act.ts` | the way to the fight, the timer |
| `feature.ts` | the manifest with its block |

The elements of the club page are in `game/clubPage.ts`, those of the battle
page in `game/championPage.ts`. The switch, the timer `nextClubChampionTime`
and the mark for the reached limit are in `mechanics/championTimers.ts`,
because the champions depend on them; building the team is in
`mechanics/championTeam.ts`.

- A fight takes one page per run of the block: the club page, the battle page,
  and back to the club.
- The champions tab fetches its content, so the script waits for the requests
  after the click.
- The script goes to the fight when the player has a row in the challenges, or
  with the forced start, and the page shows no countdown.
- After the last ticket of the limit it waits 4 to 5 hours, not aligned with the
  champions. An emptied limit field counts as 0.
- The countdown of the team goes before that of the champion. When the champion
  gives a girl, his countdown counts as 30 to 35 minutes.
- The ticket click holds no mutex and does not wait for the answer.
- The team is built only while the player has not fought in the running fight.
- Opening the battle page while he can be fought shortens a longer wait to under
  a minute, once per page load.
