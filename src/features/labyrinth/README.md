# Labyrinth

| File | Content |
| --- | --- |
| `state.ts` | the switch, the difficulties, the path strategy |
| `decide.ts` | the next hex step by step, the easiest path, the relic |
| `plannedPath.ts` | the adjacency of the rows and the planned path of a strategy |
| `draws.ts` | the count of repeated draws |
| `board.ts` | the arrow and the path on the board |
| `relics.ts` | marking and claiming the relic |
| `feature.ts` | the manifest, with the way back after a fight |

The page is read in `game/labyrinthPage.ts`. The walk, the fights, the team and
the draw pause are in `Module/LabyrinthAuto.ts` and `Module/Labyrinth.ts`.

- After a fight the script goes back to the labyrinth, unless the switch is off.
- The board shows its choice only while the power display is on; the walk asks
  for it in any case.
- With a path strategy the arrow follows the planned path. Without one, or when
  no plan comes out of the board, the next hex is chosen step by step and the
  easiest path is drawn.
- A relic is marked when there is more than one. The claim follows the mark.
