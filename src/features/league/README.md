# League

The league fight and the opponent list of the leaderboard page: chances on the
fight buttons, sorting, hiding the beaten opponents, a link to the league team.

| File | Content |
| --- | --- |
| `state.ts` | the settings, the running session, the hiding choice, the stored opponents |
| `read.ts` | the fight conditions, the opponents, open fights, simulation, the stored list |
| `decide.ts` | expected points, order of the list, limits of the leagues, number of fights |
| `fight.ts` | the way to a fight, the fight, the waiting, the way back |
| `ui.ts` | chances on the fight buttons, the buttons above the list, the status row, styles |
| `feature.ts` | the manifest |

The selectors and the fight request are in `game/leaguePage.ts`.

## Fight

- The block has its own energy, so the trolls waiting for theirs does not stop
  it (#1708).
- Order on the leaderboard: collect the reward of a finished league, read the
  opponents, check the limits, fight the first opponent.
- "Sort by" sets which one is first: the order of the page, the power, or
  the most expected points. By power the one next to 26 is first: with the
  script HH++ BDSM the column holds its points (25 at most), so that is the most
  points; without it the weakest opponent. When a simulation for the points
  fails, the order of the page counts.
- Without an open fight it waits until the last 5 minutes of the league, within
  them until its end, or half an hour while the page shows the end of the last
  one or names no end.
- Above the target league it stops while one fight could reach the points of
  the first place that goes down. In the target league (not
  the highest one) it stops while one fight could reach the points of the
  places that go up; "Allow win" lifts the stop, but then only one fight is
  made at a time. A stop lasts half an hour, above the target league in the
  last hour 5 to 8 minutes, and lets the script rest.
- All open fights against the opponent are made at once when the energy above
  the threshold and the limit allow it. When the game refuses them or does not
  answer within 20 s, the page is reloaded and the league waits half an hour.
- The timer is set before the fight: a few seconds with energy left, else the
  next point.
- The block keeps its slot while no timer is set, except on the battle page.
- A run begins at the run threshold and ends when only the energy to keep is
  left. The next one waits for the run threshold again. A missing booster
  interrupts a run without ending it.

## Opponent list

- Everything is added once per page load, and only while the power calculation
  is switched on. The chances, "Refresh" and "Sort by score" also need the
  display in the league list.
- Opponents with an open fight are simulated, one after the other. Nothing is
  simulated on a page without a fight button, and not an opponent another script
  has rated.
- A simulated opponent is stored right away and the list is kept for two minutes
  from the last new one. After that everything is simulated anew.
- The fight uses the same list when it sorts by points. It writes it back once,
  after the last opponent.
- "Refresh" forgets the stored list and simulates everything anew with the data
  of the loaded page. It takes the place of a simulation still going on.
  The button stands left of "Change team" below the list; above the list the
  info box unfolds over it.
- "Sort by score" orders by the chance to win, then by the expected points. The
  button stands below "Refresh".
- The button for the beaten opponents is left out next to the filter of another
  script.
- With "One fight" an opponent counts as having at most one open fight.
