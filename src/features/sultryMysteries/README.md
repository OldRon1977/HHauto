# Sultry Mysteries

Works the grid of the Sultry Mysteries event ("Auto-Mystery") and reads when
its shop changes. The event has an event shop and a grid of 30 squares; each
square hides a reward and costs one key.

| File | Content |
| --- | --- |
| `state.ts` | the two switches, the rewards to find, the time of the last reload |
| `decide.ts` | the time to the end, the order of the squares, the next step |
| `read.ts` | the entry in the event list |
| `act.ts` | the shop refresh, the grid run |
| `ui.ts` | the two rows of the status panel |
| `feature.ts` | the manifest |

The selectors and the game data are in `game/sultryMysteriesPage.ts`.

- The end of the event comes from the game's data: the countdown is only on the
  shop tab.
- Squares are opened in a checkerboard: the first wave spreads over the whole
  grid and its 15 squares reach the threshold for a new grid.
- No click without a key: it opens the purchase of keys for kobans.
- A new grid is generated once enough squares are open and the chosen rewards
  are found, or once every square is open. The page is then reloaded, because
  its data stays on the old grid. A grid that did not reset pauses the run.
- A refused square reloads the page once; a second refusal within two minutes,
  with no square opened in between, pauses the run.
- An exception during the run pauses it as well and frees the slot.
- The keys are checked again a good hour after a pause.
- Closing the reward popup clicks its harem button as well.
- The grid run is a pipeline block of its own, after `handleEventParsing`,
  which provides the entry it needs.
