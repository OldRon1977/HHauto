# Pachinko

Takes the free pulls of the great, mythic and equipment pachinko. It never
spends orbs or kobans. The run of several pulls that the player starts with
the button on the page is still in `Module/Pachinko.ts`.

| File | Content |
| --- | --- |
| `state.ts` | the setting |
| `freePulls.ts` | the three pulls, their order and timers, when one is due |
| `act.ts` | opening a pachinko, the pull, the timer |
| `ui.ts` | the rows of the status panel |
| `feature.ts` | the manifest |

The selectors are in `game/pachinkoPage.ts`.

- One pull per run, mythic before great before equipment. The next one follows
  in the same run only when a pull failed with an exception.
- The timer follows the countdown of the page, also when there was no free pull
  to take. Without a countdown it is `maxCollectionDelay`.
- `Temp_autoLoop` is off from the click on the tile until the reward popup is
  closed, 300 to 600 ms after the pull. Then the loop is kicked, because it
  does not start again on its own.
