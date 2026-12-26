# Gear

Picks, equips and levels the hero's equipment on the market, and marks the
mythics worth keeping. "Level-up gear" on the team page levels the team girls'
worn mythics by the same rules.

| File | Content |
| --- | --- |
| `theme.ts` | the team theme the equipment is matched against |
| `resonance.ts` | which bonuses of an item count, today and at the level cap |
| `decide.ts` | the priority tiers, the item for each slot |
| `keep.ts` | which mythics are marked as "keep", and how a mark survives a level-up |
| `keepMarks.ts` | "Mark Keepers": the stars on the market and on the upgrade pages |
| `upgrade.ts` | which worn mythics are levelled, in which order, and when to stop |
| `ui.ts` | the button on the market's armor tab, its menu, opening the tab after a reload |
| `bestGear.ts` | "Current Best Gear" and "Possible Best Gear": gather, plan, preview |
| `act.ts` | puts the plan on, one request at a time, then reloads |
| `popup.ts`, `labels.ts`, `describe.ts` | the popup, the names of slots and tiers, a plan in the log |
| `runAlone.ts` | lets only one gear tool run at a time |
| `state.ts` | the swaps for a rollback, the wish to open the armor tab, the pieces marked to keep |
| `feature.ts` | the manifest |

The item is parsed in `game/armor.ts`, the worn items, the inventory, its
slots on the market and the equip request are in `game/heroArmor.ts`, the tabs
of My Hero in `game/myHeroTabs.ts`. The addresses of the upgrade pages, their
printed requirement and their material list are in `game/gearUpgradePage.ts`,
the stored theme is in `mechanics/teamTheme.ts`. The upgrade run is in
`Module/EquipmentGear.ts`; the menu gets it as `GearMenuActions`.

- Items are ranked by tiers, not by a stat score: every stat model tried traded
  mythics for legendaries, which the strong players of the league do not do.
- "Current Best Gear" judges an item as it is, "Possible Best Gear" as it will
  be at level 20. The second may make the hero weaker for now.
- Without a known team theme nothing is equipped. The upgrade still runs, the
  theme only sharpens its order.
- An inventory that cannot be read as a whole ends the action: a choice from a
  part of it would equip the wrong items.
- The ids of worn items and of the inventory overlap. An item is only known by
  its id together with where it is.
- One mythic per slot and element is kept, the player's own class first.
- Only worn mythics are levelled, and mythics are never material. What a level
  costs and which material goes in is left to the game.
