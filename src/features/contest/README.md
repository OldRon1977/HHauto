# Contest

Claims the rewards of ended contests and keeps the times of the running and the
next contest. `mechanics/contestWait.ts` reads those times to tell whether the
script waits for the next contest; its two settings stand there.

| File | Content |
| --- | --- |
| `state.ts` | the settings `Setting_autoContest`, `Setting_compactEndedContests` |
| `read.ts` | the times of the contests page |
| `decide.ts` | times to timers |
| `act.ts` | claiming, setting the timers |
| `ui.ts` | rows of the status panel, compact list of ended contests |
| `feature.ts` | the manifest |

| Timer | Runs until |
| --- | --- |
| `contestRemainingTime` | the end of the running contest |
| `nextContestTime` | the next contest, plus the safety time |
| `nextContestCollectTime` | the same, or at once while a reward is left |

- The times are on the contests page only. `onTick` goes there when the next
  contest has begun, but only with "wait for contest" on.
- One claim per run. The claimed contest is removed from the page, otherwise it
  would count as claimable again.
- `updateContestTimersOnce` runs once per page load, and after it the block
  updates the timers on that page only when it has claimed the last reward.
- A page without contest data sets the timers to about an hour.
