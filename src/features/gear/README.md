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
| `upgrade.ts` | which worn mythics are levelled, in which order, and when to stop |
| `feature.ts` | the manifest |

The item is parsed in `game/armor.ts`, the addresses of the upgrade pages and
their printed requirement are in `game/gearUpgradePage.ts`, the stored theme is
in `mechanics/teamTheme.ts`. The buttons, the inventory, the equip calls and the
upgrade run are in `Module/EquipmentGear.ts`.

- Items are ranked by tiers, not by a stat score: every stat model tried traded
  mythics for legendaries, which the strong players of the league do not do.
- "Current Best Gear" judges an item as it is, "Possible Best Gear" as it will
  be at level 20. The second may make the hero weaker for now.
- Without a known team theme nothing is equipped. The upgrade still runs, the
  theme only sharpens its order.
- One mythic per slot and element is kept, the player's own class first.
- Only worn mythics are levelled, and mythics are never material. What a level
  costs and which material goes in is left to the game.
