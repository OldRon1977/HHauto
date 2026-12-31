# Girl page

What the harem tools do on the page of a single girl, and the menu with which
the player starts them there.

| File | Content |
| --- | --- |
| `state.ts` | the setting for the buttons beside the skills |
| `run.ts` | goes on with a stored run, once per load of the page |
| `girlRun.ts` | the run for one girl, also its start from the menu |
| `listRun.ts` | the run over the girls filtered on the harem page |
| `teamRun.ts` | the run over a team |
| `runStep.ts` | a girl's place among the others, the way to the next one |
| `tabs.ts` | opens a tab and waits for its data |
| `maxOut.ts` | gives gifts or books: up to the next grade or awakening, or all of them |
| `levels.ts` | raises her level |
| `awakening.ts` | awakens her at her level cap |
| `awakeningRun.ts` | awakens the girls of a team, one page per girl |
| `grades.ts` | fills her affection, goes to the quest of the grade and pays there |
| `skills.ts` | buys skill levels: all of them, or those of one skill |
| `ui.ts` | the menu of the girl, the question for the level, the button beside each skill |
| `feature.ts` | the manifest |

The selectors are in `game/girlPage.ts` and, for the quest of a grade, in
`game/questPage.ts`; what a run stores is in `mechanics/haremToolRun.ts`, its
message on the page in `mechanics/haremToolMessage.ts`. The awakening of a team is
in `mechanics/girlAwakening.ts`.

## Runs

- The loop is off during a run. Every end of a run switches it on again, an error
  too.
- After the last girl a run goes to her in the harem (`/characters/<id>`). A team run goes back to
  the team page instead while the work pause is on: the pause takes it there.
- The message counts 5 seconds for each girl that is left. Closing it ends the run.
- The run for one girl gives books only if the next 50 levels stay within the level
  the player has entered, 750 at most.

## Awakening a team

Started by the penta drill for girls at their level cap.

- The loop is off on the page of the next girl only. A run that is cut off, or
  has had no step for 2 minutes, holds up nothing.
- The page of any girl has the gems of every element, so girls without enough
  gems are sorted out without a visit.
- The game refuses an awakening until the player has a number of girls at that
  level. That holds for every girl at the same cap, so they are not visited either.
- Awakening costs gems only and leaves the level as it is. The game loads the page
  anew after it.
- Before a girl's page is opened she counts as refused; the page takes that back
  once she is below her cap.

## Menu

- The command for giving books is only in the userscript manager while the gems
  suffice for the next awakening. The button of the menu does not ask for that.
- Enter starts the books like the button, but only while the question for the level
  is on screen.

## Tabs

- The game loads the data of a tab by AJAX. A fixed pause is not enough: read too
  early, the max-out buttons are not enabled yet and the girl is skipped (#1915).
- The game asks for the data on every activation until the first answer is in and
  draws it once per answer. A click on the shown tab while it loads draws the
  star bar twice. So a shown tab is not clicked again.
- The AJAX tracker does not see the first request of the page itself. So the wait
  is for the drawn data, up to 15 seconds.

## Levels and grades

- The game loads the prices of a popup after the click on its button. A fixed
  pause found no pay button, and the run stood still with the popup open (#1915).
- The popup of "max out" stays open after the confirmation: the answer of the game
  is the signal. The popup of all grades closes with it.
- The cash button stays enabled when the money falls short. So the price is
  compared with the money, and the popup closed with "No".
- After the last awakening the button for all levels opens the popup of "max out",
  with books only.
- Paying for all grades takes the game to the girl's quest by itself. After "max
  out" the script goes there; the link can come late and is looked for three times.
- The last grade is only paid for when the player chose that.
- The game can refuse an awakening for want of other girls at the cap: its button
  stays disabled. A run over a team closes the popup and goes on, the run for one
  girl ends.
- In a level-up run of a team a grade the money does not cover is skipped: no more
  trips to this girl's quest, her levels follow.

## Skills

- Order: the skills 2, 5, 4, 8, then the others as the page lists them. Ids above
  10 are the fifth tier, which in a team run only the main girl gets.
  For the others the buying ends as soon as such a skill is the next one.
- The button of a skill stays enabled until the game has answered. The next click
  waits for the answer, or it buys a level the skill does not have left.
