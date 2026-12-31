# Daily goals

Claims the chests of the daily goals and remembers the open goals.
`mechanics/pantheonDailyGoal.ts` tells from them whether the Pantheon is to be
fought for a goal; its switch and the list stand there.

| File | Content |
| --- | --- |
| `state.ts` | collect switch, reward list, compact list |
| `read.ts` | chests, countdown and potions of the page |
| `decide.ts` | which chests to claim, which goals to remember |
| `act.ts` | claiming, setting the timer, remembering the goals |
| `ui.ts` | compact list, mark on the worship energy |
| `feature.ts` | the manifest |

| `nextDailyGoalsCollectTime` | When |
| --- | --- |
| 30 to 35 min | after claiming, or while the potions are below 100 |
| new goals plus about 1 h | nothing to claim and 100 potions |
| about 1 h | an error during the run; the page stays and the loop goes on |

- A chest is claimed when all its rewards are on the list. Shortly before the
  goals change (`dailyRewardMaxRemainingTime`) every chest is claimed.
- The goals are remembered once per page load, on the tab of the missions, the
  contests or the daily goals: all three have the list, and the game changes
  between them without loading the page anew. A page without the list leaves the
  remembered goals alone, otherwise no pantheon goal would be seen until the
  next visit.
