# Labyrinth

| File | Content |
| --- | --- |
| `state.ts` | the settings, the count of repeated draws, the reload of the team editor |
| `block.ts` | when the block starts, what it does on each page, the fight |
| `entrance.ts` | the difficulty and the squad |
| `walk.ts` | a step on the labyrinth page: popups, relic, sweep, next hex |
| `drawPause.ts` | the pause after repeated draws |
| `draws.ts` | what counts as a draw |
| `decide.ts` | the next hex step by step, the easiest path, the relic |
| `plannedPath.ts` | the adjacency of the rows and the planned path of a strategy |
| `board.ts` | the arrow and the path on the board |
| `relics.ts` | marking and claiming the relic |
| `teamEditor.ts` | the tools of the team editor and the team they build |
| `validateTeam.ts` | the Validate button, with reload and pause |
| `ui.ts` | the row of the status panel |
| `feature.ts` | the manifest, with the way back after a fight |

The pages are read in `game/labyrinthEntrancePage.ts`, `game/labyrinthPage.ts`
and `game/labyrinthTeamPage.ts`.

- A run ends when the page is about to change. While it stays on the page, after
  a treasure or a sweep, the next step follows at once, at most 11 per run.
- `Temp_autoLoop` is off from the click on the sweep or the hex until the page
  changes, and on again when the page stays for the next step. A sweep without a
  preview or a reward and a step that fails are tried again after a minute.
- Only hexes that can be entered are chosen. Without one the block looks again
  after a minute.
- The only open difficulty is taken whatever the menu says. When the wanted one
  is closed, the choice is the player's, and the block looks again after ten
  minutes.
- A cleared labyrinth pauses the block until two hours after the reset.
- Three draws in a row against one opponent pause the labyrinth for an hour; the
  status row turns yellow. A sweep is not held back.
- The relic choice has the id of the reward popup. While a relic can be claimed,
  only `relics.ts` touches that popup.
- After a fight the script goes back to the labyrinth, unless the switch is off.
- The board shows its choice only while the power display is on; the walk asks
  for it in any case.
- With a path strategy the arrow follows the planned path. Without one, or when
  no plan comes out of the board, the next hex is chosen step by step and the
  easiest path is drawn.
- A relic is marked when there is more than one. The claim follows the mark.
- The team is the game's auto-fill, or with "Custom team" the script's choice: a
  girl type per row, only girls with more than half of their health, and rows of
  one type take the girls of the list one after the other.
- A Validate that stays disabled reloads the editor once; if that does not help,
  the labyrinth pauses for half an hour.
