# Quest

Plays the main quests and, after them, the side quests.

| File | Content |
| --- | --- |
| `state.ts` | what is stored at the end of the main quests |
| `decide.ts` | what to do about what the quest waits for |
| `block.ts` | when the block starts and what a run of it does |
| `act.ts` | one step: the way to the quest, the popups over it, the button of the step |
| `pause.ts` | when the main and the side quests are due, their pause at the end |
| `nextQuest.ts` | the way to the next quest, and into a new world |
| `feature.ts` | the manifest |

The settings and what a quest waits for are in `mechanics/questNeeds.ts`, the
selectors in `game/questPage.ts`.

## While a quest waits

- The block starts only when there is something to do, or on the quest page. It
  asks again after 2 seconds.
- On the quest page it goes home while the quest waits for energy or money.
  Otherwise the page stays open and the other blocks never get their turn.
- A quest that waits for energy, money or fight energy it does not have blocks
  the planned spending of quest energy: the rest starts without it. At the
  energy the player keeps it does not.
- A demanded battle is marked in `isQuestBattleWanted`, and the troll block
  fights it. With the troll battles off that block does not, so the quest takes
  the fight step itself, on every run until the fight has been fought. The step
  belongs to the troll feature; `app/pipeline.ts` hands it to `createBlock`.
- An outfit change and an unknown button need the player: the quests are
  switched off and the page stays open.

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
- `current_url` does not decide which quest is opened: it has named the world
  while a quest was open (#921). The main quest is always opened by its id.
- The game leaves its quest id on the last quest of the old world until the
  player opens the new one (#1921). So the page of the next world is fetched
  first, and the script goes to the highest quest it links. That a fresh world
  links its first quest the same way is not measured.
