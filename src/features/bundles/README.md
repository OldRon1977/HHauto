# Bundles

Claims the free bundles in the shop popup and keeps the time at which to look
again.

| File | Content |
| --- | --- |
| `state.ts` | the switch and the list of the collect popup |
| `read.ts` | how long until the next look, from the countdowns of the popup |
| `decide.ts` | shortest countdown; without one, or from a day on, the usual collection delay |
| `act.ts` | opening the popup, walking its tabs, claiming |
| `feature.ts` | the manifest |

The selectors are in `game/paymentPopup.ts`.

- The script opens the popup on the home page only: a run elsewhere goes there
  first.
- One claim per pass. After a claim the walk starts over at the first tab,
  until no tab has a free button left.
- One walk at a time, kept by a timestamp. A walk that has not finished within
  a minute counts as gone.
- The auto-loop is off during a walk and is started again at its end, also when
  the walk fails. A failed run is tried again in about an hour.
- The block returns nothing, which the pipeline takes for busy.
- The list `Setting_autoFreeBundlesCollectablesList` is asked for and stored,
  but no code reads it for claiming: every free bundle is claimed.
