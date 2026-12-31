# Gear

Picks, equips and levels the hero's equipment on the market, and marks the
mythics worth keeping. On the team page "Best gear" and "Possibly best gear"
equip the team girls, and "Level-up gear" levels their worn mythics.

| File | Content |
| --- | --- |
| `theme.ts` | the team theme the equipment is matched against |
| `resonance.ts` | which bonuses of an item count, today and at the level cap |
| `decide.ts` | the priority tiers, the item for each slot |
| `keep.ts` | which mythics are marked as "keep", and how a mark survives a level-up |
| `keepMarks.ts` | "Mark Keepers": the stars on the market and on the upgrade pages |
| `upgrade.ts` | which worn mythics are levelled, in which order, and when to stop |
| `upgradePlan.ts` | the previews of "Upgrade Gear" and "Level-up gear" and their start |
| `upgradeRun.ts` | an upgrade run: start, the way from item to item, its ends |
| `levelItem.ts` | the work on an upgrade page: Auto Select, Level-up, loading more material |
| `ui.ts` | the button on the market's armor tab, its menu, opening the tab after a reload |
| `bestGear.ts` | "Current Best Gear" and "Possible Best Gear": gather, plan, preview |
| `act.ts` | puts the plan on, one request at a time, then reloads |
| `teamGearPreview.ts` | "Best gear" and "Possibly best gear" of the team: read, plan, preview |
| `teamGearRun.ts` | puts the team's plan on, hands items from girl to girl, then reloads |
| `popup.ts`, `labels.ts`, `describe.ts` | the popup of the hero's tools and of "Level-up gear", the names of slots and tiers, a plan in the log |
| `runAlone.ts` | lets only one gear tool run at a time |
| `state.ts` | the swaps for a rollback, the wish to open the armor tab, the pieces marked to keep, the queues of the two upgrade runs |
| `feature.ts` | the manifest |

The item is parsed in `game/armor.ts`, the worn items, the inventory, its
slots on the market and the equip request are in `game/heroArmor.ts`, the tabs
of My Hero in `game/myHeroTabs.ts`. The upgrade pages (addresses, printed
requirement, material list, buttons) are in `game/gearUpgradePage.ts`, the
stored theme is in `mechanics/teamTheme.ts`. The girls' equipment (inventory,
equip and unequip requests) is in `game/girlArmor.ts`, who of the team gets
which item in `mechanics/teamGearPlan.ts`, because the team selection plans
with it too. The work pause comes from the
caller as `WorkPauseControl`; `app/workPause.ts` reads the two queues
from `state.ts`.

- Items are ranked by tiers, not by a stat score: every stat model tried traded
  mythics for legendaries, which the strong players of the league do not do.
  Only inside the last tier (other rarities, for "Current" also mythics below
  level 20) a mean of the stats decides.
- "Current Best Gear" judges an item as it is, "Possible Best Gear" as it will
  be at level 20. The second may make the hero weaker for now, and it warns of a
  mythic whose stats do not fit the known curve of its level.
- Without a known team theme the hero's tools equip nothing. The upgrade still
  runs, the theme only sharpens its order. The girls' gear needs no theme.
- An inventory that cannot be read as a whole ends the action: a choice from a
  part of it would equip the wrong items. That is an answer without an item list,
  a request that cannot be sent, and a list without an end at the page limit
  (`MAX_INVENTORY_PAGES`, `MAX_PAGES_PER_SLOT`).
- The ids of worn items and of the inventory overlap. An item is only known by
  its id together with where it is.
- Every move gives a girl's item a new id. An item that goes from one girl to
  another is equipped under the id from the answer that freed it.
- An item of a girl outside the team is taken off her only when the team gets
  it.
- One mythic per slot and element is kept, the player's own class first.
- Only worn mythics are levelled, and mythics are never material. What a level
  costs and which material goes in is left to the game.
- An upgrade run hands its queue on before the level that reaches the cap: the
  game leaves the page at that click. The market goes on with the hero's queue,
  the girl page with the girls'.
- Short of material or money, a run goes back where it started, like a finished
  one (ADR-015). After an error it goes home; on a page the player opened it
  only drops the queue.
