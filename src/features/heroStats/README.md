# Hero stats

Buys stat points for the hero at the start of every page load on which the script
may act (`app/burst.ts`).

| File | Content |
| --- | --- |
| `state.ts` | the switch, the money to keep |
| `decide.ts` | the price curve, the cap, the next purchase |
| `act.ts` | one purchase after the other |
| `feature.ts` | the manifest |

The reads, the request and the update of the game's hero are in
`game/heroStats.ts`.

- A purchase is 60, 30, 10 or 1 points, the largest that fits under the cap of
  level * 30 and leaves more than the reserve.
- The main stat of the class comes first. Another stat is bought when its
  purchase costs less than half of one point of the main stat, or the main stat
  has no room left for that step.
- The next purchase follows 300 to 500 ms after the answer. A refusal ends the
  series.
- The game does not move the stats of its hero until a reload, so a confirmed
  purchase is counted by the script.
- The same stat at the same value again within 3 seconds means the last purchase
  was not confirmed; nothing is bought then.
- The switch is asked at the start only: a running series finishes.
