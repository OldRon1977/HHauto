# Pachinko

Takes the free pulls of the great, mythic and equipment pachinko on its own,
and spends the player's orbs in a run that only the player starts, with the
button on the page. It never spends kobans.

| File | Content |
| --- | --- |
| `state.ts` | the setting |
| `freePulls.ts` | the three free pulls, their order and timers, when one is due |
| `act.ts` | opening a pachinko, the free pull, the timer |
| `ui.ts` | the rows of the status panel |
| `orbPopup.ts` | the button, the popup with the choice, the one with the progress |
| `orbRun.ts` | the run: start, round, answer of the game, end |
| `decide.ts` | when a run stops |
| `feature.ts` | the manifest |

The selectors are in `game/pachinkoPage.ts`.

## Free pulls

- One pull per run, mythic before great before equipment. The next one follows
  in the same run only when a pull failed with an exception.
- The timer follows the countdown of the page, also when there was no free pull
  to take. Without a countdown it is `maxCollectionDelay`. A few seconds are
  added to both.
- `Temp_autoLoop` is off from before the click on the tile until the reward popup
  is closed, 400 to 800 ms after the pull. Then the loop is kicked, because it
  does not start again on its own. A pull that fails, or a reward that cannot be
  closed, starts it again as well.

## The run with orbs

- The orbs left come from the answer of the game. The count on the page lags in
  a fast run and would spend more than the player wanted (#1745).
- It stops when no girl is left to win, unless the player switches that off. The
  game's own warning does not come on every pachinko (#1863). Equipment never
  has girls and is left out.
- No answer in 5 to 8 s, a refusal or an answer without orbs: three more tries.
  That holds for a click on the orb button and on the game's "play again".
- Closing a reward takes up to 4 s. A run the player ends in that time takes no
  further pull.
- The button on the page ends a run that still waits for its next round. A round
  belongs to the run that planned it, and an answer that comes before the first
  pull of a run is not its own: neither starts a second row of rounds.
- A page without the orb button, or a click handler of the game that throws, ends
  the run with the error in the popup. There is no further try, because the pull
  may have been sent before the error.
- `Temp_autoLoop` is off while it runs, not for a run that does not start.
  Every end of a run starts the loop again, also while the popup stays open for
  the next choice. A finished run reloads the page, which does the same and
  clears the stale games (#1799).
- An answer that comes after the end of a run starts nothing: it can belong to a
  free pull.
