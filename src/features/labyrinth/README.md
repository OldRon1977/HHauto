# Labyrinth

| File | Content |
| --- | --- |
| `state.ts` | the switch, the difficulties, the path strategy, the values of the team editor |
| `decide.ts` | the next hex step by step, the easiest path, the relic |
| `plannedPath.ts` | the adjacency of the rows and the planned path of a strategy |
| `draws.ts` | the count of repeated draws |
| `board.ts` | the arrow and the path on the board |
| `relics.ts` | marking and claiming the relic |
| `teamEditor.ts` | the tools of the team editor and the team they build |
| `validateTeam.ts` | the Validate button, with reload and pause |
| `feature.ts` | the manifest, with the way back after a fight |

The pages are read in `game/labyrinthPage.ts` and `game/labyrinthTeamPage.ts`.
The walk, the fights and the draw pause are in `Module/LabyrinthAuto.ts` and
`Module/Labyrinth.ts`.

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
