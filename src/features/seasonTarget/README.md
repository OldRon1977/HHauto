# Season target

Fights in the season until a number of wins, or of fights, is reached, whatever
the season settings say. It is for objectives that count season wins (Path of
Attraction, contests), which the thresholds, tiers and focus of the season
settings work against.

| File | Content |
| --- | --- |
| `state.ts` | the running target, or the result of the last one |
| `read.ts` | the pages of the target, the season mojo, the price of a kiss |
| `decide.ts` | which opponent, whether a fight was won, whether to buy a kiss, the progress text |
| `fight.ts` | one tick: the arena, the battle page, the purchase of a kiss |
| `act.ts` | start, end, suspend for a rest, dismiss the result |
| `ui.ts` | button, popup, notice, result, status row |
| `feature.ts` | the manifest |

The selectors are in `game/seasonArenaPage.ts` and `game/seasonPage.ts`, the
arena is `mechanics/seasonArena.ts`.

- The button beside "Find Opponents" starts it. While it runs it gets every
  tick in place of the blocks: nothing else fights, collects or navigates. The
  master switch, the mouse pause, the work pause and paranoia still apply.
- It overrules the season settings except "Pass 3 reds". The opponent is the
  one with the best chance to win, among equal chances the most mojo.
- It ends when the target is reached, when no kiss is left and none may be
  bought (option off, Spend Kobans off, or below the koban reserve), when the
  arena offers no opponent (also when the game refuses new ones for "Pass 3
  reds") or cannot be read, when the player leaves the season
  pages or fights a fight it did not start, and on Cancel. pvp-arena counts as
  leaving: the close button of the season page leads there.
- A fight is counted from the mojo of the arena before and after it, and only
  once its battle page was seen. Not from the fight response: the game sends it
  50 ms after DOMContentLoaded, before a userscript reliably listens, and its
  `result` reads "won" for a lost fight as well (`battle_result` is the real
  one). Unchanged mojo with a kiss gone counts as a fight, not as a win.
- With no kiss left it buys one at a time, down to the koban reserve, and not
  again within 15 s.
- A paranoia rest sends the script home. The target marks itself suspended, so
  that the way home does not read as leaving, and returns to the arena.
- A result (any end the player did not cause) stays on every page until OK, or
  for 30 minutes.
