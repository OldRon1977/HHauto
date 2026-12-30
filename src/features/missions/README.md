# Missions

Starts missions, claims the rewards of ended ones and keeps the time at which
to come back.

| File | Content |
| --- | --- |
| `state.ts` | the five settings |
| `read.ts` | the missions of the page and their rewards |
| `decide.ts` | which mission to start |
| `act.ts` | starting, claiming, the gift at the end, the timer |
| `ui.ts` | compact list |
| `feature.ts` | the manifest |

`nextMissionTime` runs until the running mission ends or new missions arrive.

- One claim per run. The next run closes the reward popup before anything else.
- The next mission is started before a reward is claimed.
- Starting writes `remaining_time` into the game's data of the mission. The
  next run without a reload tells by it that the mission is running. Whether
  the game writes it too has not been measured.
- A mission that has ended on the page but not in its data makes the page load
  again.
- `app/pipeline.ts` keeps the block off the quest and the side quest page while
  auto quest or the side quests are on.
