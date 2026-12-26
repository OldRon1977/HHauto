# Troll

Chooses the troll to fight. The fight itself is in `Module/Troll.ts`, when to
fight in `decideTrollFight` of `Service/Pipeline.config.ts`.

| File | Content |
| --- | --- |
| `state.ts` | the switch, the choice of the troll, the thresholds, the girls left by troll |
| `read.ts` | counts the girls left to win at each troll |
| `target.ts` | which troll to fight |
| `ui.ts` | the status rows |
| `feature.ts` | the manifest |

Which trolls are open is in `mechanics/trolls.ts`, the girl lists of the pages
are in `game/girlLists.ts`, what the quest needs in `mechanics/questNeeds.ts`.

## Which troll

The first of these that applies:

1. the last open troll, when a quest step needs a battle
2. the troll of the mythic event girl
3. a raid whose girl has the wanted number of stars
4. the troll of the event girl
5. the first or last troll with girls left, when the player chose that; without
   one the raid the player chose
6. the raid the player chose
7. the troll the player chose, else the last open one

- Only 5 to 7 look at the player's choices; 5 and 7 need the switch for troll
  battles. All of them ask whether the troll is open.
- A troll that is not open is replaced by the last open one, but only with the
  switch on and without the choice of 5. Otherwise nothing is fought.
- While the game is being asked whether a side troll is open, nothing is
  fought, not even another troll.
- When the event of the girl is over, she is forgotten and the choice starts
  again.
- A troll the script does not know becomes troll 1.

## Girls left

- They are counted on every page with a list of the harem and kept for the
  pages without one. A list shorter than the known harem does not count.
- Without a list and without stored counts the script goes to the waifu page.
  If that has no list either, it stays away for ten minutes.
- The girls of side trolls count only on a side adventure.

The row "Next troll" shows only in debug mode. Looking for it stores nothing and
goes nowhere, except when the event of the girl is over.
