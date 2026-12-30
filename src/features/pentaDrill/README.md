# Penta Drill

Fights in the penta drill while there are drills to spend, and collects its
tier rewards.

| File | Content |
| --- | --- |
| `state.ts` | the eight settings, and whether a run is on |
| `read.ts` | what the fight depends on, the pass, the wait before the return |
| `decide.ts` | which opponent to fight |
| `act.ts` | the way to the fight, the claims, the return to the arena |
| `ui.ts` | mark on the chosen opponent, reward recap, status row |
| `feature.ts` | the manifest |

The selectors are in `game/pentaDrillPage.ts`; when to fight is
`mechanics/energyFight.ts`.

`nextPentaDrillTime` runs until the next drill.

- A fight takes three pages, one per run of the block: the arena, the
  opponent's pre-battle page, and the battle. After it `handleGenericBattle`
  leads back to the arena, after "PD Delay" seconds and up to 3 more.
- The script fights the opponent with the lowest total power.
- With a run threshold the script saves drills up to it and then fights down to
  the threshold.
- Drills that would overflow during the rest are spent whatever the timer, the
  thresholds and the booster say.
- No opponent, no link to the opponent or a disabled fight button: the next
  try is in 30 to 35 minutes.
- A tier is claimed when every reward of its open halves is on the collect
  list. In the final window "Collect all" claims everything, without waiting
  for a contest. While the end is unknown it does so too, whenever
  `nextPentaDrillCollectAllTime` is over.
- Claimed tiers are not hidden on the reward page.
