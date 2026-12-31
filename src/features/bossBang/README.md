# Boss Bang

Plays the Boss Bang event: builds the five teams, fights until the 100 potions
are in or every team is tired, and claims the chests.

| File | Content |
| --- | --- |
| `state.ts` | the switch, the first team, the time the team page was opened |
| `decide.ts` | the next step, the order of the teams |
| `read.ts` | the entry in the event list, the step the open tab asks for, the event to work on |
| `act.ts` | one step on the event tab, the team page or the battle page |
| `feature.ts` | the manifest |

The selectors and the measured markup are in `game/bossBangPage.ts`.

- Every step reads its state from the open page, never from a stored cursor. A
  reload anywhere goes on where the event stands.
- A step returns true while the event goes on. The block then keeps the slot, so
  that nothing navigates away between two fights.
- Chests come first: they are lost with the event. With the switch off they are
  claimed as well, but only on an open event tab; the script does not go there.
- A tired team is never revived: that costs kobans. When every team is tired
  before the 100 potions, the event ends there.
- On the team page the game fills in the strongest girls that are free. Validate
  asks once more, and a team cannot be changed afterwards.
- The team page is only worked on for ten minutes after the script opened it: a
  team the player builds there is left alone.
- A finished event is marked as completed in the event list, or the list would
  keep sending the script back.
- `nextBossBangTime` is the pause after a step that cannot go on: no event known
  or too few girls (30 to 60 minutes), a Bang button that did not take the team
  (10 to 20 minutes). The status panel shows it. A battle page without a result
  goes back to the event after 30 seconds, without a pause.
- Two blocks: `handleBossBangParse` opens the tab and reads the entry
  (`mechanics/eventVisit.ts`), `handleBossBangFight` takes the steps.
