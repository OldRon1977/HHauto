# Boosters

Equips owned boosters into the empty slots.

| File | Content |
| --- | --- |
| `state.ts` | the slot plan, the mythic priority list, the refused mythics |
| `mythicList.ts` | syntax and parser of the priority list |
| `decide.ts` | missing boosters, standing refusals, the delay to the next check |
| `mythic.ts` | filling the mythic slots |
| `conflicts.ts` | the memory of refusals, the game's conflict popup |
| `act.ts` | the pass over all slots, the timer |
| `feature.ts` | the manifest |

The selector of the conflict popup is in `game/market.ts`. The switch for the
normal slots is in `mechanics/equippedBoosters.ts`.

- The normal and the mythic slots are independent goals: the switch is for the
  normal ones, a priority list that names a booster is on by itself.
- The priority list is an order of preference, not a slot assignment. The five
  mythic slots are filled from it, one booster per kind.
- The slot plan names one to four normal boosters; an empty or unreadable one
  stands for B1;B1;B2;B4.
- Equipped boosters are never replaced, and nothing is bought.
- While the script puts the Sandalwood perfume (MB1) on itself, the list skips
  it and keeps one slot free until it is on.
- A mythic the game refused as conflicting is skipped as long as all mythics
  equipped at that moment still are. A pass ends with the third refusal.
- The block runs whatever the script did last, and counts as the last action
  only when it equipped something or opened the market.
- `nextAutoEquipBoosterTime` runs 15 to 45 minutes past the end of the last
  normal booster; 5 to 8 minutes while a listed mythic could be equipped, 45 to
  60 while one waits on a conflict. It is not set when the market is opened to
  read the boosters.
