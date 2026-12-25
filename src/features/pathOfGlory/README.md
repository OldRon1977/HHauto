# Path of Glory

Claims the reward tiers of Path of Glory and sweeps everything that is left in
the final window.

| File | Content |
| --- | --- |
| `state.ts` | the two switches, the list of the collect popup, the end of the path |
| `feature.ts` | the manifest: names, timers and page of this path |

The flow is `createPotionsPath` in `mechanics/potionsPath.ts`, shared with Path
of Valor. The selectors are in `game/potionsPathPage.ts`. The rules are those in
the README of `pathOfValor`.
