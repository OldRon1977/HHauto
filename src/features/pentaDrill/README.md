# Penta Drill

Fights in the penta drill while there are drills to spend, and collects its
tier rewards.

| File | Content |
| --- | --- |
| `state.ts` | the fourteen settings, whether a run is on, what the teams last looked like, the player's own teams |
| `read.ts` | what the fight depends on, whether it is stopped, the pass, the wait before the return |
| `decide.ts` | which opponent to fight, which girls gain experience |
| `act.ts` | the way to the fight, the claims, the return to the arena |
| `teamBuild.ts` | who replaces a girl without experience |
| `teamSaving.ts` | reading and saving the teams, the way back to the player's own ones |
| `ui.ts` | mark on the chosen opponent, reward recap, status rows, "Restore my teams" |
| `feature.ts` | the manifest |

The selectors are in `game/pentaDrillPage.ts`; when to fight is
`mechanics/energyFight.ts`.

`nextPentaDrillTime` runs until the next drill.

- A fight takes three pages, one per run of the block: the arena, the
  opponent's pre-battle page, and the battle. After it `handleGenericBattle`
  leads back to the arena, after "PD Delay" seconds and up to 3 more.
- The script fights the opponent with the lowest total power.
- With a run threshold the script saves drills up to it and then fights down to
  the threshold.
- Drills that would overflow during the rest are spent whatever the timer, the
  thresholds and the booster say.
- No opponent, no link to the opponent or a disabled fight button: the next
  try is in 30 to 35 minutes.
- A tier is claimed when every reward of its open halves is on the collect
  list. In the final window "Collect all" claims everything, without waiting
  for a contest. While the end is unknown it claims nothing and looks again in
  about 6 hours.
- Claimed tiers are not hidden on the reward page.

## XP training

"XP training" looks at the 35 girls on every pre-battle page. "Awaken girls",
"Build team automatically" and "Stop if a girl gains no XP" work only with it,
and each without the others. Their order is: awaken, replace, stop.

- Measured: a fight gives experience to every girl below her level cap and none
  to a girl at it. `hero_fighter` on the pre-battle page has level and cap; the
  arena has no cap.
- A girl at level 750 is finished: never awakened, never tried again.
- Girls at their cap are awakened on their own pages
  (`features/girlPage/awakeningRun.ts`); the run ends in the arena, and the next
  pre-battle page looks at the teams again. With nobody to awaken no page is
  loaded for it.
- A girl who could not be awakened is left alone for 6 hours, or until her cap
  has changed. So the run cannot start over and over.
- Stopped, the script comes back to the pre-battle page every 30 to 35 minutes.
  Drills that overflow meanwhile are not spent. A change of one of the
  settings of this section ends the wait.
- The status row shows the teams as of the last pre-battle page; its tooltip
  names the girls without experience and the reason.

### Build team automatically

- Replaced are girls at level 750 and girls at their cap who cannot be awakened:
  all of them without "Awaken girls", with it those who were refused. A new girl
  takes the place of the one who leaves; the others stay where they are.
- The rarity counts before the level. "Mythic first" and "Legendary first" put
  that rarity in front and treat all others alike; the level decides among them.
  Starting girls count as common.
- "Almost finished first" goes by the experience missing to level 750. The totals
  per rarity are measured.
- The edit page (`/edit-penta-drill-team`) is fetched in the background, never
  opened: it draws every girl, and with 1800 girls the browser stands still for up
  to 10 seconds, also without the script. Its text comes in half a second.
- The edit page lists every girl with her
  `awakening_level` but without cap and gems. The cap is 250 + 50 per awakening,
  measured on every girl of the teams looked at.
- A girl at her cap comes in only when nothing speaks against her awakening: no
  refusal of her own, none of the game for her cap, and enough gems of her element
  as last seen. She is awakened on the next pre-battle page. When that fails she is
  replaced in turn.
- One request saves all five teams: `edit_multiple_teams`, as the page's own
  button does. The script then goes back to the arena.
- `nextPentaDrillBuildTime` runs for an hour from the start of a swap, and ends
  early only when the save has replaced everybody. So a refused save or a harem
  without candidates costs one attempt an hour. When the edit page cannot be read
  the next attempt comes after ten minutes. A girl who is still in the teams within
  10 minutes of her swap counts as a failed save.
- The teams before the first swap are kept per account
  (`Temp_pentaDrillTeamKeeps`), also over an update of the script. Teams the script
  has not saved itself are the player's own and take their place.
- "Restore my teams" stands in the arena while teams are kept. It saves them and
  switches "Build team automatically" off, otherwise the next fight would replace
  the girls again.
