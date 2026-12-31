# Troll

Chooses the troll to fight and fights it.

| File | Content |
| --- | --- |
| `state.ts` | the choice of the troll, the thresholds, x10 fights, the girls left by troll |
| `read.ts` | counts the girls left to win at each troll |
| `block.ts` | when the block starts, its step, what it stores while there is no fight |
| `decide.ts` | whether to fight now |
| `target.ts` | which troll to fight |
| `fight.ts` | the way to the troll and the fight on its page |
| `afterFight.ts` | the way back from the battle page |
| `ui.ts` | the status rows |
| `feature.ts` | the manifest; the quest fights through its `takeFightStep` |

The switch and which trolls are open are in `mechanics/trolls.ts`, the page of a troll in
`game/trollPage.ts`, the girl lists in `game/girlLists.ts`, what the quest needs
in `mechanics/questNeeds.ts`, the x50 settings and the purchase of fights in
`mechanics/fightPurchase.ts`, what follows a fight in `mechanics/trollRewards.ts`.

## When

Any of these is enough. "Spare energy" is energy above the threshold; without a
run going on it has to reach the run threshold as well.

- Troll battles are on, and there is spare energy, or the quest needs a battle.
  Not with less energy than a fight was missing before.
- Troll battles are on, and energy is to be spent before the rest.
- A mythic girl is wanted, and there is any energy.
- An event or raid girl is wanted, and there is spare energy. A setting lets the
  raid girls use all of it.
- A girl is wanted, and fights can be bought for her.

Rules around it:

- The pages after a battle belong to `handleGenericBattle`, which reads the
  reward; that condition is in `app/pipeline.ts`, the block and the
  list of the pages in `app/battlePages.ts` (#1740).
- While the quest saves fight energy, the step switches troll battles off
  instead of fighting for them.
- Without a fight the block does not start. It ends a run and marks whether only
  the energy is missing (`isWaitingForEnergy`), and asks again after 4 seconds.
  Every wanted girl is waited for, one with the wanted stars too when the chosen
  raid is switched off. With every reason to fight switched off the mark goes.

## Which troll

The first of these that applies:

1. the last open troll, when a quest step needs a battle
2. the troll of the mythic event girl
3. a raid whose girl has the wanted number of stars, while she or a wanted skin
   is left to win
4. the troll of the event girl
5. the first or last troll with girls left, when the player chose that; without
   one the raid the player chose
6. the raid the player chose
7. the troll the player chose, else the last open one

- Only 5 to 7 look at the chosen troll and raid; 5 and 7 need the switch for
  troll battles. All of them ask whether the troll is open.
- A raid that is not chosen, or a chosen one that is over, does not keep the
  script from the chosen troll.
- A troll that is not open is replaced by the last open one, but only with the
  switch on and without the choice of 5. Otherwise nothing is fought.
- While the game is being asked whether a side troll is open, nothing is
  fought, not even another troll.
- When the event of the girl is over, she is forgotten and the next reason counts.
- A troll the script does not know becomes troll 1 with the switch on, otherwise
  nothing is fought.

## The fight

On the page of the troll, the first of these that applies:

1. A girl who is no longer in the reward: to her event, or to the raids. With
   the choice of 5 and no girl at all: to the next troll with girls, else home.
2. No energy, and fights may be bought for the girl: buys them and reloads.
3. 50 fights at once, then 10: only for a girl with enough shards missing, with
   the energy for all of them above the threshold (a mythic girl may use all of it, a raid girl
   by a setting) and the kobans above the reserve. Not while the quest needs a
   battle, and only when the page has both buttons.
4. One fight. The same energy as before the last one means that the server is
   slow: the loop stops until the page is loaded again.

- The number of missing shards counts the event girl and the raid girl together.
- An emptied field for the missing shards means no x10 or x50.
- Without a button for the fight the switch for troll battles goes off, and that
  of the quest as well when it needs a battle.

## After the fight

- A fight against the last open troll is the battle the quest was waiting for.
- While an event or mythic girl is wanted, the script waits for the reward and
  goes on from there (`mechanics/trollRewards.ts`).
- With a raid at this troll the reward is read too, but the script goes back to
  the troll after 2 to 4 seconds, whether the reward has shown by then or not.
- After 10 or 50 fights at once it waits for the reward on the page of the troll,
  a minute at most, with the auto-loop off. The game adds the popup there once it
  has the answer, and there is no button to skip the fight. Then back to the
  troll, or to the event or the raids when the girl is won.
- Otherwise it goes back to the troll, or home when the address names none.

## Girls left

- They are counted when 5 is asked on a page with a list of the harem, and kept
  for the pages without one. A list shorter than the known harem does not
  count, except that of the waifu page.
- Without a list and without stored counts the script goes to the waifu page.
  If that has no list either, it stays away for ten minutes.
- The girls of side trolls count only on a side adventure.

The row "Next troll" shows only in debug mode. Looking for it stores nothing and
goes nowhere, with two exceptions. When it is unknown whether a side troll is
open, the game is asked and the answer kept. A chosen raid with nothing left to
win is no longer chosen.
