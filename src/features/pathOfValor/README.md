# Path of Valor

Claims the reward tiers of Path of Valor and sweeps everything that is left in
the final window.

| File | Content |
| --- | --- |
| `state.ts` | the two switches, the list of the collect popup, the end of the path |
| `feature.ts` | the manifest: names, timers and page of this path |

The flow is `createPotionsPath` in `mechanics/potionsPath.ts`, shared with Path
of Glory. The selectors are in `game/potionsPathPage.ts`.

- Collecting waits for the next contest, "Collect all" does not.
- "Collect all" is the sweep in the final window only, not a second switch for
  the routine round. It ignores the collect list, so it stays shut while the end
  of the path is unknown. Its timer is set again even then, so that the block is
  not ready on every tick.
- The end is read from the page. Once the page handler has read it, it is not
  read again on this page load.
- The end is stored in seconds, for the badge on the home page.
