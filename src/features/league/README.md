# League

The opponent list of the leaderboard page: chances on the fight buttons, sorting,
hiding the beaten opponents, a link to the league team. The fight is in
`Module/League.ts`.

| File | Content |
| --- | --- |
| `state.ts` | the settings of the list, the hiding choice, the stored opponents |
| `read.ts` | open fights, simulation of an opponent, the stored list |
| `decide.ts` | the expected league points, the order of the list |
| `ui.ts` | chances on the fight buttons, the buttons above the list, styles |
| `feature.ts` | the manifest |

The selectors are in `game/leaguePage.ts`.

- Everything is added once per page load, and only while the power calculation
  is switched on. The chances, "Refresh" and "Sort by score" also need the
  display in the league list.
- Opponents with an open fight are simulated, one after the other. Nothing is
  simulated on a page without a fight button, and not an opponent another script
  has rated.
- A simulated opponent is stored right away and the list is kept for two minutes
  from the last new one. An expired list is removed from the storage but still
  used by the run that reads it.
- "Refresh" only takes the chances off the buttons.
- "Sort by score" orders by the chance to win, then by the expected points.
- The button for the beaten opponents is left out next to the filter of another
  script.
- With "One fight" every opponent counts as having one open fight, beaten ones
  and the player's own entry included, so all of them are simulated.
