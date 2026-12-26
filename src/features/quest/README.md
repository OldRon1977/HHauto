# Quest

Plays the main quests and, after them, the side quests.

| File | Content |
| --- | --- |
| `state.ts` | the switch for the side quests, what is stored at the end of the main quests |
| `act.ts` | one step: the way to the quest, the popups over it, the button of the step |
| `pause.ts` | when the main and the side quests are due, their pause at the end |
| `nextQuest.ts` | the way to the next quest, and into a new world |
| `feature.ts` | the manifest |

The switch for the main quests and what a quest waits for are in
`mechanics/questNeeds.ts`, the selectors in `game/questPage.ts`. When a step is
taken, and what happens while a quest waits, is still `handleQuest` in
`Service/Pipeline.config.ts`; it uses `act.ts` and `pause.ts` directly.

## The step

- Popups come first, in this order: a message, a new level, rewards, missing
  money. Under each of them the button of the step is grey or does nothing.
- `#skip-quest` stands beside the button of the step and costs kobans. It is
  never clicked and never taken for the step.
- Missing energy or money is noted in `questRequirement` instead of clicking.
  An unknown button is noted too, and switches the quests off.
- When the game itself refuses a step for money, the money on the page was
  wrong. The quest then rests for 20 minutes, whatever the page shows.
- `Temp_autoLoop` is off from the choice of the button to the click, 500 to
  800 ms later. Then the loop is kicked, because it does not start again on its
  own.

## The end of the released quests

- A finished quest shows the archive arrows and no step button. The end is read
  from that and not from a quest id in the code (#1909).
- Main and side quests pause apart, for a day each. The main pause ends early
  when the game names a higher quest, or a quest in place of the world.
- `current_url` is not trusted on its own: it has named the world while a quest
  was open (#921). The main quest is always opened by its id.
- The game leaves its quest id on the last quest of the old world until the
  player opens the new one (#1921). So the page of the next world is fetched
  first, and the script goes to the highest quest it links. That a fresh world
  links its first quest the same way is not measured.
