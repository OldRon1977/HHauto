# Season

Fights in the season while there are kisses to spend, and collects its tier
rewards.

| File | Content |
| --- | --- |
| `state.ts` | the settings of the fight and the collecting, and whether a run is on |
| `read.ts` | what the fight depends on, the girl reward of an opponent, the pass |
| `decide.ts` | which opponent to fight, what a girl reward is |
| `fight.ts` | the way to the fight, the waits, the return to the arena |
| `act.ts` | the end of the season, the claims |
| `ui.ts` | chances in the arena, status row, hidden claimed tiers, reward recap, time left on the home tile |
| `feature.ts` | the manifest |

The selectors are in `game/seasonArenaPage.ts` and `game/seasonPage.ts`; when
to fight is `mechanics/energyFight.ts`, the arena `mechanics/seasonArena.ts`.

`nextSeasonTime` runs until the next look, about 5 s after a launched fight.

- With a run threshold the script saves kisses up to it and then fights down to
  the threshold. Kisses that would overflow during the rest are spent whatever
  the timer, the thresholds and the booster say.
- The block keeps its slot through the pause between two fights, except on the
  battle page.
- When only the booster is missing and the script equips boosters, it looks
  again after 1 to 2 minutes, otherwise at the next kiss.
- Green beats orange beats red. Green: most mojo, then most gains, then best
  chance; after the last tier the chance comes first. Orange: best chance. Red:
  most mojo, then best chance. "Low points" turns the mojo comparison around.
- "Pass 3 reds" pays kobans for new opponents and reloads the arena. When the
  game refuses or does not answer within 20 s, the season waits half an hour.
- "Skip low mojo" waits half an hour when the chosen opponent is worth less than
  8 mojo, but not after the last tier, not when the kisses are full or
  one short of it and not with "Low points".
- With the girl focus a fight needs a girl reward ("girl": not only her skin):
  the choice is among the opponents that have one. A red one only counts when
  all three are red. The mark in the arena preview does not look at the focus.
  Only with a highest tier set and "MT hard" off this does not apply below that
  tier.
- The claim loop is its own: a click on a reward only selects it, the preview
  then shows it, and the button of the preview claims it. A reward is claimed
  when the preview shows its kind and tier and the kind is on the collect list;
  otherwise the loop goes on with the next one.
- Without the pass only the free rewards are claimed.
- In the final window "Collect all" claims everything, without waiting for a
  contest. A page without that button goes on with the list. While the end is
  unknown it claims nothing and looks again in about 6 hours.
- The end of the season is set anew on every read, whenever the page states a
  remaining time. It is stored too, so that the home tile shows the time left in
  a new tab, where the timers are empty.
- Claimed tiers are hidden while hiding is switched on, once per page load.
