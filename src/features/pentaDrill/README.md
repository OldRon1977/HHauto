# Penta Drill

Fights in the penta drill while there are drills to spend, and collects its
tier rewards.

| File | Content |
| --- | --- |
| `state.ts` | the eleven settings, whether a run is on, what the teams last looked like |
| `read.ts` | what the fight depends on, whether it is stopped, the pass, the wait before the return |
| `decide.ts` | which opponent to fight, which girls gain experience |
| `act.ts` | the way to the fight, the claims, the return to the arena |
| `ui.ts` | mark on the chosen opponent, reward recap, status rows |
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
  for a contest. While the end is unknown it claims nothing and looks again in
  about 6 hours.
- Claimed tiers are not hidden on the reward page.

## XP training

"XP training" looks at the 35 girls on every pre-battle page. "Awaken girls" and
"Stop if a girl gains no XP" work only with it, and each without the other.

- Measured: a fight gives experience to every girl below her level cap and none
  to a girl at it. `hero_fighter` on the pre-battle page has level and cap; the
  arena has no cap.
- A girl at level 750 is finished: never awakened, never tried again.
- Girls at their cap are awakened on their own pages
  (`features/girlPage/awakeningRun.ts`); the run ends in the arena, and the next
  pre-battle page looks at the teams again. With nobody to awaken no page is
  loaded for it.
- A girl who could not be awakened is left alone for 6 hours, or until her cap
  has changed. So the run cannot start over and over.
- Stopped, the script comes back to the pre-battle page every 30 to 35 minutes.
  Drills that overflow meanwhile are not spent. A change of one of the three
  settings ends the wait.
- The status row shows the teams as of the last pre-battle page; its tooltip
  names the girls without experience and the reason.
