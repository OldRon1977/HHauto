# Changelog

All notable changes to HHauto are documented here. Format loosely follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

This file replaces the in-README "Latest Updates" section as of v7.35.52.
Older entries below were migrated 1:1 from `README.md`.

### v8.33.1 - Penta Drill teams without the edit page

- **Penta Drill**: "Build team automatically" no longer opens the edit page of the teams, which stood still for a long time with many girls

### v8.33.0 - Automatic teams in the Penta Drill

- **Penta Drill**: "Build team automatically" replaces the girls of the teams who gain no experience; all others keep their place
- **Penta Drill**: "Rarity" and "Level" say who comes in: one rarity first, an order or only one rarity, and low, high or almost finished girls first
- **Penta Drill**: "Restore my teams" in the arena brings back the teams from before the first replacement

### v8.32.0 - Experience for the girls in the Penta Drill

- **Penta Drill**: new option "XP training": before each fight the script checks which girls of the teams gain experience, and the info panel shows how many do
- **Penta Drill**: "Awaken girls" awakens the girls at their level cap before the fight, for gems; a girl who cannot be awakened is tried again after 6 hours
- **Penta Drill**: "Stop if a girl gains no XP" keeps the drills while a girl at her level cap or at the last level is in the teams

### v8.31.1 - Sort button of the league, old settings removed

- **League**: "Sort by score" stands below "Refresh Opponent list"
- **Internal**: the conversion of "Max Booster" (before 8.11.0) and of the labyrinth's "Hard mode" (before 8.28.0) is removed; after an update from an older version, check "Boosters to buy" and the path of the labyrinth

### v8.31.0 - Rebuilt code base, salary on an open page, fixes

- **Internal**: the source is split into `core`, `game`, `mechanics`, `features` and `ui`/`app`; settings and stored values keep their names
- **Auto-loop**: a refused request, a dropped reload or a failed collection no longer stops the script
- **Auto-loop**: no longer splits into two chains of ticks
- **Salary**: collected on a home page that stays open; before, only the salary due when the page loaded counted
- **League**: a run ends when only the energy to keep is left
- **League**: "One fight" no longer counts beaten opponents as open
- **League**: an expired opponent list and "Refresh Opponent list" simulate the opponents anew
- **League**: "Refresh Opponent list" stands left of "Change team", the info box covered it
- **Season**: the girl focus looks at all three opponents; at equal mojo the gains decide; the home tile shows the time left in a new tab
- **Pantheon**: a missing fight button is a pause of half an hour, the setting stays on
- **Troll battle**: ten fights at once wait for their reward before the page is left
- **Troll battle**: with several reasons to fight, the next one is taken when an event is over or a raid has nothing left to win
- **Troll battle**: missing energy is also waited for with the raid stars alone, and the wait ends when every reason is switched off
- **Troll battle**: the reward of a raid girl is read without any event girl; two raids at one troll are read once
- **Sandalwood**: put on for raids of the wanted stars and for the skin of a raid girl; no market visit for a girl who gets none
- **Penta Drill**: "Boosted only" has the equipped boosters read
- **Boosters**: the saved list of boosters to buy reaches a new tab
- **Place of Power**: a place whose page does not open is left out; the length of a stay is read in every language of the game
- **Champions**: a girl to keep stays selected in a draft; a fight against the club champion without participants no longer ends the block
- **Pachinko**: an orb run takes no extra pull, does not hang on an error and can be started again after every end
- **Labyrinth**: a failed step no longer stops the script
- **Market**: the sale keeps the best legendary piece of each set
- **Market**: buying all gifts keeps the money reserve of the gifts; the sale ends when only kept pieces are left and says so
- **Free bundles**: the question what to collect is gone, it had no effect; every free bundle is claimed as before
- **Daily goals**: the open goals are remembered on every tab of the activities page
- **Events**: "Collect all" stays shut while the end of the event is unknown and claims no tier twice; in Double Penetration a second click claims what a first run left open
- **Path of Attraction, Double Penetration**: switching "Collect" on takes effect at once
- **Lively Scene**: a visit of the event page leaves a running timer alone
- **Team selection**: on equal stats Submissive goes before Voyeur; a colour blessing counts the second colour of a girl
- **Team selection**: a refused request for the blessings is repeated after 10 minutes
- **Gear**: "Auto Select" is asked once more at the end of the material list; a partly read inventory ends the action; "Possible Best Gear" warns of a mythic whose stats are off the known curve
- **Girl page**: the level field takes values up to 750; Enter gives books only while the level is asked for
- **Harem**: "Stuff Team" keeps the money also when it is written with spaces; a comma in a name no longer shifts the columns of the export
- **Paranoia**: the rest begins after ten dropped spending plans; an open menu puts off the change between burst and rest
- **Menu**: "Delete temp storage" leaves the settings alone; the Labyrinth group is hidden in games without a Labyrinth; the block order shows what "Save" stores
- **Translation**: the popup opens on a Japanese page; the saved file is complete
- **Debug log**: can be saved in Chrome and Firefox on iOS; a line names its nearest caller

### v8.30.1 - Sell dialog loads the inventory again

- **Sell dialog**: mythic items no longer count towards the amount of inventory to load.
- **Sell dialog**: the inventory also loads when the market itself does not load further items on scrolling (Hentai Heroes in French).

### v8.30.0 - Missing trolls, side adventures on the Pornstar Harem games

- **Troll battle (Hentai Heroes)**: Assaka Middle Management, the troll of the side adventure FutaPunk (world 28), is in the troll list with her girls.
- **Troll battle (Gay Pornstar Harem)**: Alex Chandler (world 18) is in the troll list; the worlds of trolls 4 to 8 and the girls of trolls 2 to 8 are corrected.
- **Troll battle (Pornstar Harem)**: in world 24 "Latest" is The Hooded Heroine instead of troll 1.
- **Troll battle (Trans Pornstar Harem)**: the girls of Officer Jolie, Ariel in Wonderland and Rex & Kate are known; one girl of CEO Ramona is corrected.
- **Troll battle**: the side adventures of Pornstar, Gay and Trans Pornstar Harem are recognised. Inside one, "Latest" is the last main troll; without a stored main world the script asks the game which main trolls are open.

### v8.29.2 - Mythic waves start on time

- **Mythic event**: when the timer of the next wave runs out, the event page is read again at once and the fights start; before, this waited for the hourly refresh of the event.
- **Debug log**: when the Kobans Bank keeps fights from being bought, the log names the Kobans owned and the Kobans Bank.

### v8.29.1 - Pornstar Harem troll Isabella Pacino

- **Troll battle (Pornstar Harem)**: Isabella Pacino (world 29) is in the troll list; "Latest" and first/last troll with girls know her.

### v8.29.0 - Team optimization explains its picks, gear from the whole harem

- **Team optimization**: every proposed girl the hexagons do not hold shows the girl she replaces and what she brings, split into stats, elements and Tier 3.
- **Team optimization**: when the hexagons hold another team, every rubric splits the gap between them and the proposal the same way.
- **Team optimization**: "Why not?" under every result compares a girl of your choice directly: what she changes on each position of the proposed team, split the same way; the league rubrics add the change in expected points.
- **Team optimization**: girls the team calculation cannot tell apart no longer replace one another; the hexagons stay.
- **Team optimization**: small differences show with four decimals instead of 0.00 %.
- **Team gear**: Best gear and Possibly best gear plan with every item in the harem, including what girls outside the team wear; Unequip All beforehand is no longer needed. The plan names the girl an item comes from, and only what the team gets is taken off her. Among equal items a free one comes first.

#### Internal

- Build tooling: eslint and jest use cross-spawn 7.1.2, which closes a Windows command-injection advisory.

### v8.28.0 - Labyrinth path

- **Labyrinth**: new setting "Path" plans the whole floor from the hero to the boss instead of choosing the next hex only: Treasures first, Most red, Avoid red, XP or Kisses. "Step by step" keeps the previous choice and is the default.
- **Labyrinth**: with a path chosen, the green path on the board is the planned one and starts at the hero.
- **Labyrinth**: the "Hard mode" switch is gone. If it was on, "Path" is set to "Most red" once; "Step by step" now always chooses as Hard mode off did.

### v8.27.1 - Sell dialog loads with locked items

- **Market, sell equipment**: loading also works when the item list cannot be scrolled, e.g. after a sale or with the locked items masked; before, loading stopped without loading anything.
- **Market, sell equipment**: the amount to load counts every item, locked ones included.
- **Market, sell equipment**: if the market answers nothing, loading ends after a few seconds with the items on the page.
- **Market, sell equipment**: stored locks are shown as soon as the equipment tab is open.

### v8.27.0 - Sell dialog remembers its settings

- **Market, sell equipment**: the amount to load, the amount to sell and the locks are kept for the next visit and filled in when the dialog opens.
- **Market, sell equipment**: locks also apply to items the market loads later; the Lock button on a single item is kept as well.
- **Market, sell equipment**: the amount to load is a field in the dialog instead of a browser prompt, translated and in the script's typeface; "all" no longer turns into 1.79e+308 and closing the dialog loads nothing.
- **Market, sell equipment**: the counts of a cell are updated right after it is locked or unlocked.
- **Market, sell equipment**: the Mythic row locks the mythic items.

### v8.26.0 - Troll of MILF Mafia

- **Troll battle**: Cunt City Police (troll 25, world 27 of the side adventure MILF Mafia) is in the troll list under the side adventure and is fought as the latest troll inside world 27.
- **Troll battle**: inside world 27 the script no longer takes the account for being on the main adventure.

### v8.25.3 - Reward popups closed after each claim

- **Seasonal event, Penta Drill, Double Penetration**: each claim waits for the game's answer and closes its reward popup before the next claim; the popup of the last claim no longer stays open after Collect all.
- **Path of Valor, Path of Glory**: the reward popup is closed after each claim as well.

### v8.25.2 - Swap search in the team selection

- **Team optimization**: after the candidates, a swap search goes on from the strongest one and from the hexagons until no single swap improves the team; the leader stays a girl of the same rarity and Tier-5 skill.
- **Team optimization**: a girl without gear but with Tier 2 is calculated from her own stats; the harem list is no longer read for her.
- **Team optimization**: a girl the harem list does not carry is not searched for again after every reload.

### v8.25.1 - Team selection: every element mix

- **Team optimization**: the rubrics also weigh the strongest team of every element mix, e.g. three darkness and three fire girls next to the leader; such a team was missing when stronger girls of another element filled the free positions.

### v8.25.0 - Traits in the team proposal

- **Team optimization**: every girl of a proposed team shows her eye colour, hair colour, zodiac sign and favourite position.
- **Team optimization**: colour and position names come from the game in the page language.

### v8.24.1 - Side trolls from any adventure

- **Troll battles**: a side troll (Stheno, Arthur, Venam Kharney) is fought from any adventure once the game has opened it; the script reads that off the troll's page.
- **Troll battles**: while that answer is pending, no other troll is fought instead.
- **Troll battles**: the log names side trolls.

### v8.24.0 - Stheno

- **Troll battles**: Stheno (troll 23) is fought from Monster Dames & Castles once her world is reached; her girls count for "first/last troll with girls".
- **Troll battles**: on a side adventure only that adventure's trolls and the main trolls up to the main progress are chosen.
- **Troll battles**: "first/last troll with girls" picks the first/last troll the current adventure can fight that still has girls.
- **Love raids**: the raid list leaves out raids on trolls the current adventure cannot fight.

### v8.23.2 - Team selection: better decision between equivalent positions

- **Team optimization**: optimised decision between equivalent positions. Where several girls are exactly equal for the team calculation (same stats, element and Tier-3 trait), the rubrics "by stats and blessings" now pick the one Best gear can give the most resonance; the team score stays the same. A team already in the hexagons is kept unless a swap gives it more resonance.

### v8.23.1 - Upgrade Gear comes back on My Hero's Equipment tab

- **Upgrade Gear**: when the run ends back on the market, My Hero opens on the Equipment tab.
- **Seasonal event rank rewards**: without a top ranking, the next visit follows the event ranking's reset timer.
- **Stat buying**: the highest hero level seen counts per account, not per browser.

#### Internal

- Build tooling: eslint and typescript-eslint use minimatch 11.
- `deps:unused` runs knip; depcheck is removed.

### v8.23.0 - Team calculation without reset

- Team optimization: every girl is scored without the gear and the skills she holds today, calculated from her base stats (read once from the harem list and kept). Nothing has to be reset for it.
- Team optimization is faster: the game calculates ten teams once per page instead of about a hundred candidates per rubric; after the first run, which reads the harem list once, a rubric takes a few seconds. Ten are enough because the team stats follow a fixed formula of the girls' stats, which the game's own calculation matches within 0.1 %; the ten teams only fit its two numbers per stat for the account.
- Team optimization: the Tier-3 trait bonus counts the girl herself (1 % for a full mythic without any match).
- Team optimization: two league blessings with the same percent are both recognised.
- Team optimization: the possibly-best rubrics also score the candidates of the matching best-now rubric, so they never pick a team below its pick.
- Team optimization: when the team formula misses the game's calculation by more than 0.5 %, it is fitted once more; above 5 % the rubric shows a warning (most often an expired booster) with "Understood, calculate anyway".
- Prepare for Calculation is renamed Unequip & Unskill and moved to the right-hand column under Unequip All; its window says that it removes all items and all skills, can cost a lot of money, is optional and does not necessarily give a better team.

### v8.22.1 - Reward tracks with a pass

- Seasonal event: Collect all and the automatic collection claim the rewards again when the Mega Pass is owned.
- Seasonal event, Path of Valor, Path of Glory, Penta Drill, Double Penetration: a tier whose free reward is already claimed is collected by the type of its pass reward.
- Season and Penta Drill: the rewards recap counts the pass rewards when the pass is owned.
- Path of Valor and Path of Glory: the rewards recap leaves out free rewards already claimed.
- Path of Attraction: without the pass, an event with every free reward claimed counts as completed.
- Double Penetration: without the pass, a tier is collected by the type of its free reward alone.
- Prepare for Calculation: a red notice at the top of the window says that all skills are removed, that the reset can cost a large part of the money, and that the step is optional.

#### Internal

- Every reward track reads pass ownership through one function, and every track whose one button claims both rewards picks its tiers through one function.

### v8.22.0 - Prepare for Calculation

- **Prepare for Calculation** (Team optimization popup, above the rubrics):
  resets the skills of every girl and takes off all items. A window shows the
  estimated cost first (5M per skill point); the Stuff Team money limit
  applies, girls whose reset would cross it keep their skills.
- Why: the team calculation is based on the girls' stats, and skills and items
  are part of them. A girl who holds them today was preferred even where
  another girl would be stronger with the same skills and items. This is also
  why the team calculation sometimes did not pick the best team even after
  Unequip All: that took the items off, but the skills stayed on the girls and
  skewed the ranking. After the reset the calculation compares the girls
  themselves.
- Every rubric now scores each candidate as she will be after Stuff Team:
  - Tier 2 (stats): the flat bonus on the two other stats and the percent
    bonus on her class stat are added to her stats.
  - Tier 3 (trait): for every teammate with the same trait value, +1 % team
    damage for a mythic, +0.8 % for a legendary; the bonuses of all girls add
    up.
  - Tier 4 for every girl and Tier 5 for the leader go into the league
    simulation.
  - Girls who still hold their skills get only what they are missing.
- Today's rubrics count the tiers a girl's level and grades unlock today, the
  "possibly best" rubrics every tier.
- This week's rubrics say that the skills are included, instead of the note
  about estimated blessings.

### v8.21.13 - Timed game calls through one function

#### Internal

- Team gear and the team calculation send their game calls through one function.

### v8.21.12 - Restarting the loop through one function

#### Internal

- Six places restart the auto-loop through one function.

### v8.21.11 - Path of Valor and Path of Glory claim through one loop

#### Internal

- Path of Valor and Path of Glory claim their tiers through one shared loop.

### v8.21.10 - The rule for keys that outlive a reload

#### Internal

- The storage key list states when a key that carries work across a reload is
  set and cleared.

### v8.21.9 - Opening a tab through one helper

#### Internal

- The girl page opens its leveler tabs through a shared helper.

### v8.21.8 - Reward popup closer in a file of its own

#### Internal

- Closing the reward popup lives in a file of its own.

### v8.21.7 - One wait for the game's answer

#### Internal

- The girl page waits for the game's answer through the same function as the
  event tracks.

### v8.21.6 - HH Gear comes back on My Hero's Equipment tab

- **HH Gear**: after Current Best Gear or Possible Best Gear the reloaded
  market opens My Hero on the Equipment tab, where the new stats and the HH
  Gear button are. Before, the reload landed on the Boosters tab.

### v8.21.5 - Season focus "event girl" stops at the skin

- **Season focus "event girl"**: once the season raid girl was won, the script
  kept fighting season opponents for her skin. It took the girl as still
  missing because its stored shard count only moved after troll fights, not
  after season fights. The arena page itself says whether the girl is already
  yours, and the script now reads that first; the stored count is only the
  fallback, and it now moves after season fights as well. "Girl + skin" still
  fights for the skin.

### v8.21.4 - HH Gear reloads the market after equipping

- **HH Gear, Current Best Gear and Possible Best Gear**: after the last item is
  put on, the market page reloads by itself so the new stats show, the way
  Best gear does on the team page. Before, the script said "Reload the page to
  see the new stats" and left it to you. When the game refuses an item, the
  page stays as it is so the message can be read. The automation stays paused
  through the reload.

### v8.21.3 - An event that has ended no longer holds the script

- When an event had ended but the script still had it in its list, the block
  that works that event kept opening its page. The game sends a page that no
  longer exists back to home, and the script tried again a few seconds later,
  for hours, with nothing else running. Reported with Sultry Mysteries; Boss
  Bang took the same way. Clearing the Temp storage was the only way out.
- The script now asks the game whether an event is still there. Being sent
  back to home after opening an event ends that event for the script, and on
  the home page every event without its banner is dropped. An event whose end
  time has passed is dropped on any page, whatever else the script is doing.

### v8.21.2 - Level-up gear: back to the team page when the material runs out

- **Level-up gear** went home when the material or the money did not cover
  the next level, and the player had to find the way back to the team. It now
  returns to the team page, as it does when every item is done, so Stuff Team
  can follow. **Upgrade Gear** returns to the market the same way. The
  material is one pool for every slot, so the run does not try the other
  items once it stops.

### v8.21.1 - Main quest: on into a newly released world

- **Auto quest** stopped at the last quest of a world when the game released
  a new one: the game keeps pointing at the finished quest until the player
  opens the new world, so the script paused for a day and then found the same
  finished quest again. At the end of a world the script now looks at the next
  world first and, when it is open, goes to its quest. When it is not open
  yet, the day's pause stays as before.

### v8.21.0 - Boss Bang from start to finish

- **Boss Bang** (Events tab, *Enabled*): the script now runs the whole event
  on its own. It builds the five teams first -- the game fills each team page
  with the strongest girls not yet in a Boss Bang team, and the script
  validates and confirms it --, then fights until the 100 potions are in or
  every team is tired, and claims the chests. A tired team is never revived
  with kobans; when all five are tired before the 100 potions, the event ends
  there and the chests reached so far are claimed.
- **First Team** now sets the order the teams fight in: 5 fights with teams
  5, 4, 3, 2, 1, and 1 with teams 1, 2, 3, 4, 5. A tired team is skipped.
- Each step reads where the event stands from the page it is on, so a reload
  of the event page, the team page or the battle page continues the event
  instead of breaking it off. While a Boss Bang runs, no other activity
  navigates away between two fights.
- Fixed: without teams built by hand the script waited for them forever
  ("No eligible team found"), and after one visit it left a running Boss Bang
  alone for an hour. Another event's tab no longer counts as an unfinished
  Boss Bang. An account below the event's requirements skips it.

### v8.20.0 - Level-up team: XP and grades before Stuff Team

- **Team optimization popup**: a new button, *Level-up team XP & grades*, stands
  above Stuff Team. It takes every girl in the hexagons who is not fully
  developed, leader first, and gives her all the grades and levels the
  resources allow, using the harem tools' own steps: Max Grade-up, or the
  gifts in the inventory when the money does not cover it, and every grade
  quest including the last; then awakening at the level cap and Max Level-up.
  It starts without a question -- the tooltip says what it spends -- pays
  with money and gems, never with kobans, and returns to the team page when
  the last girl is done. With every hexagon girl fully developed, a line
  under the button says so. Skills unlock by grade and level, so a girl
  levelled this way can then be skilled with Stuff Team.
- A grade quest the money does not cover, or an awakening the game refuses
  (it asks for a number of girls at the same level first), no longer ends the
  run: the girl keeps what she got and the next one follows.
- **Harem tools, Max Grade-up**: when the price is above the money, the
  script closes the payment popup instead of clicking a payment the game
  cannot take, and gives the gifts the girl can take from the inventory.
  A girl with a full affection bar goes on to her grade quest even when Max
  out finds nothing to confirm.
- **Harem tools, Max Level-up**: a girl past her last awakening is levelled
  again. The button then opens the game's books-only popup, and the script
  waited 15 seconds for the awakening popup instead.

### v8.19.11 - Mythic booster conflict message closes at once

- **Auto-equip mythic boosters**: the message "You cannot equip this booster,
  it conflicts with another mythic booster already equipped" now closes right
  away. Before, the script waited 15 seconds for an answer the game never
  sends on a refusal, and then cleared the message only by reloading the
  page at the end of the equip run.

### v8.19.10 - Waiting for the game on a slow connection

On a slow connection these steps acted before the game had answered. They now
wait for it.

- **Free bundles**: the shop no longer stays open over the page. The script
  waited a fixed moment for the shop and gave up before it had opened, and its
  close click missed the shop's close button even when it was open.
- **Path of Valor and Path of Glory**: every claimable tier is collected. The
  game ignores a claim while the previous one is still being processed, so
  tiers were left open until the next round hours later.
- **Labyrinth sweep**: the sweep is confirmed once its preview has opened,
  instead of the run standing still in front of it.
- **Seasonal event rank rewards**: the next visit follows the ranking timer
  again instead of coming back after seven hours.
- **Stats**: buying stats goes on after each confirmed buy instead of stopping
  after one.

### v8.19.9 - Girl upgrades wait for the game

- **Harem girl tools** (fill or fully upgrade a girl or the filtered girls,
  max out skills): every step now waits until the game has loaded what it
  needs, instead of a fixed pause. On a slow connection this fixes four
  things:
  - the run no longer stops at the payment popup of "max out all" -- it
    pays with cash once the popup has its prices, and reports it when the
    popup does not open;
  - girls are no longer skipped because their gifts had not loaded yet;
  - skills are upgraded one answer at a time, so the "already at max
    level" message no longer piles up, and a girl is no longer skipped
    before her skills have loaded;
  - the star bar is no longer shown twice: the script no longer clicks a
    tab whose gifts are still loading.

### v8.19.8 - Season target counts every fight; rewards recap out of the way

- **Season target**: every fight is counted again. In Firefox most fights
  went uncounted -- in one run 2 of 36 -- and the target kept fighting past
  the number set. The script now counts a fight once it has been on its
  battle page, instead of comparing page load times.
- **Season page**: the unclaimed rewards recap no longer covers **Find
  Opponents** when there are many reward types. It sits below the button,
  shows only its title with the number of reward types, and opens when the
  mouse is over it.

### v8.19.7 - Quests come back when the game releases new ones

- **Main and side quests**: when all released quests are done, the script
  checks again after 24 hours instead of after a week, and main and side
  quests pause apart -- finishing the side quests no longer holds back a
  new main quest. Before, quests released in the meantime were only taken
  up after clearing the temp storage.
- A new main quest ends the pause at once: the script notices on any page
  when the game moves on to a new quest.
- The end of the main quests is read off the quest page (the game's view
  of a finished quest), not off a quest number kept in the script, so it no
  longer has to be updated when the game adds quests. On that page auto
  quest no longer switches itself off.

### v8.19.6 - Path of Attraction: no standstill after a claim

- **Path of Attraction**: after claiming a reward the script no longer
  stands still until the page is reloaded by hand. It looked for the reward
  popup only within the first two seconds after the claim; when the game's
  answer took longer, the popup stayed open and the automation stayed off.
  The script now waits up to 15 seconds for the popup. If none comes, the
  automation carries on; if the page does not reload after the popup closes,
  the script reloads it.
- **Lively Scene** collects through the same path.

### v8.19.5 - Collect all within the collect-all timer

- **Collect all** (Path of Valor, Path of Glory, Season, Seasonal event,
  Penta Drill): the sweep runs on every visit the script makes to the event
  page once the event is inside the window set by **Collect all timer**. Before, a visit
  for the routine collection could arrive shortly before the script's own
  collect-all check was due, skip the sweep and push that check back six
  hours -- on a user log, Path of Valor had 9 h 34 min left with a 12 h
  window and was not collected.
- The script's own collect-all check is no longer scheduled past the
  opening of that window, so it comes back within a few minutes of the
  window opening even when the window is shorter than six hours.
- Inside the window the script sweeps once more 10 to 15 minutes before the
  event ends, so rewards that arrive after the first sweep -- a tier reached
  by league fights in the last hours -- are collected too.

### v8.19.4 - Labyrinth: no endless loop in the team editor

- **Labyrinth**: when the game keeps **Validate** in the team editor
  disabled although the team is full, the script no longer clicks nothing
  every two seconds until someone leaves the page. After 15 seconds it
  reloads the editor once; if Validate is still disabled, the labyrinth
  pauses for 30 minutes and the rest of the automation carries on.
- The game disables Validate while it saves the team and only lets it go
  again when the save succeeds. When the game refuses the save, its answer
  is now written to the debug log, together with the team's slots, so the
  cause can be read from the log.

### v8.19.3 - A debug log that reaches further back

- **Troll battles**: the troll block no longer starts every few seconds only
  to find nothing to fight. It starts when there is a fight to do -- energy
  above the threshold, an event or raid girl, a quest or paranoia need -- and
  reacts as fast as before. In two user logs those idle starts were about
  9,000 in twelve hours and two thirds of the log.
- **Quests**: a quest that waits for energy, money or battle power no longer
  starts the quest block every few seconds only to find it cannot go on. In
  one user log that was 5,411 empty starts in under five hours. The quest
  resumes as soon as what it waits for is there; standing on the quest page
  it still returns home as before.
- **Debug log**: a block that starts and does nothing is noted once
  (`ev=idle`), not with three lines on every attempt. The same line repeated
  straight after itself is stored once, followed by "(same line N more
  times)". `[PIPE]` lines are shorter: no second clock, the block named once.
  The log therefore covers many more hours before the oldest lines drop out.
- **Debug log times**: milliseconds now have three digits (".005" instead of
  ".5"), and the export names the time zone the times are in
  (`HHAuto_timeZone`).
- **Champions**: the automatic team draft writes one line per draft instead
  of seven: the planned team, which girls were already selected, which get
  clicked or unselected, how many girls were offered, the minimum power,
  the hero's damage and the free drafts left, together with the draft
  number and the champion page. Error lines stay separate.

### v8.19.2 - The labyrinth pause in yellow, the script's typeface everywhere

- **Labyrinth** (#1904): while the pause after three draws runs, the
  labyrinth row in the info box is yellow -- the rest of the script carries
  on, unlike the red rows of a blocker.
- **Typeface**: every part of the page the script adds now uses the
  script's own typeface. Before, the market's sell dialog, the win chances
  on the league and season buttons, the place of power numbers, the
  champion order marks, the event marks and timers, the seasonal milestones
  and the buttons the script adds among the game's (collect all, club
  champion, change team, labyrinth team builder) still showed the game's
  font.

### v8.19.1 - Labyrinth pauses after three draws in a row

- **Labyrinth** (#1904): a fight that changes nothing -- the same opponent
  stays next with the same power, and your squad keeps its health -- counts
  as a draw. After three draws in a row against the same opponent the
  labyrinth pauses for 60 minutes and the rest of the automation runs; then
  it tries three more times. The info box shows the labyrinth timer with
  **paused: draw**. Before, the script fought the same opponent over and over
  and did nothing else while the labyrinth was open.

### v8.19.0 - Season target: fight until a number of wins is reached

- **Season target** (#1801): a new button beside **Find Opponents** on the
  season page. Choose a number of **wins**, or of **fights won or lost**,
  and the script fights in the season until it is reached -- whatever the
  season settings say (thresholds, Max Tier, Season focus, Boosted only,
  Skip low mojo). Nothing else runs in between.
- It picks the opponent with the best chance to win, and among equal
  chances the one worth the most mojo. **Pass 3 reds** still applies when
  it is on, and spends kobans as usual.
- Optionally it **buys kisses** when none are left: one at a time, as long
  as the koban reserve stays untouched. Buying needs **Spend Kobans** on.
  Without that option the target ends with the last kiss.
- A notice at the top shows the count, with a **Cancel target** button,
  and the info box shows it too. The target ends when you leave the season
  pages or start a fight yourself -- noticed once the Mouse Pause your own
  clicks start has run out; come back before that and it carries on, so use
  **Cancel target** to be sure. The first fight, too, waits for the Mouse
  Pause after your click on **Start**. The master switch still applies; a
  paranoia rest that falls due waits until the target ends.
- When the target is reached, or stops for lack of kisses, a green notice
  with the result stays on every page until you press **OK** (at most 30
  minutes); the rest of the automation carries on meanwhile.
- Wins are counted from the season mojo before and after each fight.

### v8.18.0 - The automation waits while you work on your gear

- **HH Gear** on the market (#1888): opening the HH Gear menu now pauses the
  automation the same way Team optimization does. The pause holds on the
  market through the reload after Equip, and through Upgrade Gear on the
  upgrade pages; it ends when you leave the market yourself, press
  **Resume automation**, or after 15 minutes without activity.
- **Upgrade Gear** now ends back on the market, where the gear work goes on.
- The notice names the work it is paused for: Team optimization or HH Gear.
- The 15 minutes count only your own hand: a mouse that really moves, a
  click, a key, the wheel, a touch. Events the page or a script sends by
  itself no longer reset them. When something resets them after a quiet
  minute, the log says what it was.

### v8.17.0 - The automation waits while you work on the team

- **Work pause** (#1888): opening Team optimization on the edit-team page
  pauses the automation until you are done with the team. The pause holds
  through every reload of that work -- Apply, Team gear, Unequip All -- and
  through the runs that leave the page: Stuff Team, Level-up gear, and
  Upgrade Gear on the market. Until now only a running calculation held the
  automation: one second after it ended, a due League fight left the page,
  and an Apply pressed a moment later saved the team while the page was
  already going, so the team fought without gear and skills.
  - A notice at the top of every page shows the pause and the minutes left,
    with a **Resume automation** button.
  - The pause ends when you leave the team page yourself, press Resume, or
    after 15 minutes without activity -- mouse, keys, a running calculation
    or a step of a run all count.
  - Stuff Team and Level-up gear now end on the edit-team page instead of
    the harem or the girl page.
- **Level-up gear** and **Upgrade Gear**: when the material or the money is
  not enough for the next level, the run now goes home and hands the
  automation back, instead of staying on the upgrade page.
- The team popup no longer asks to turn the script off while it calculates.

### v8.16.0 - Team gear

- **Team gear** (Team optimization popup on the edit-team page, a new block
  below Unequip All and Stuff Team) with three buttons for the girls in the
  hexagons:
  - **Best gear**: plans the whole team at once, slot by slot, from the
    inventory and what the team girls wear, by the current stats (the stat
    sum Stuff Team ranked by). The strongest items go down the team in
    order: the first girls get the L10 mythics, as many as there are, and
    when they run out the later girls get legendaries, epics and so on.
    Among items of equal stats the team gets the distribution with the most
    resonance, so the leader no longer takes the mythic a later girl would
    have matched on more axes. Items can move between team girls; items
    worn by girls outside the team are left alone (press Unequip All first
    to use them). The plan is shown slot by slot, now and new, and nothing
    is equipped before you press Equip.
  - **Possibly best gear**: the same, but mythics count with their stats at
    level 10, computed from the item's base stats. Every other rarity counts
    as it is. A low mythic that fits better takes the place of a finished
    one, which goes to a later girl; Level-up gear then levels it. Among
    mythics that fit equally well the higher real level wins.
  - **Level-up gear**: levels the worn mythics to level 10. Girls go in
    team order, the leader first; for each girl the item with the highest
    level goes first. Every item except mythics can be material, picked by
    the game's own Auto Select, lowest value first; the material list is
    scrolled so the pieces beyond the first batch are available too. The
    run stops at the first item the material cannot take one level further
    (that item keeps the levels it got), and before a level whose price
    would take the money below "Money to keep" (500 M by default, as in
    Stuff Team). A preview lists the items before anything is spent.
- **Stuff Team** now does the skills only. Its switches "Give equipment",
  "Give skills" and "Un-equip all before" are gone; the gear is in the Team
  gear block.
- The **Team selection** button on the edit-team page is now called **Team
  optimization**; the popup behind it holds the team rubrics and the Team
  gear block.
- The **team list** (Team Leagues and the other team pages) no longer has the
  Unequip All, Equip Teams and Stuff Team buttons. Everything they did is in
  the Team optimization popup on the edit-team page; Equip Teams, the game's
  own auto-equip per girl, is replaced by Best gear.

### v8.15.0 - Every reward in the recap and the collect lists

- **Unclaimed rewards:** the recap under "Claim All" on path of valor, path
  of glory, season, penta drill, path of attraction, double penetration and
  the seasonal event now counts every reward still to claim, not only
  energies, XP and currencies. Girl shards, gems, orbs, gifts, books,
  boosters, bulbs, equipment, rejuvenation stones, event resources and
  lively scenes are added. Its title is now "Unclaimed rewards". Girl shards
  count what a tier adds; before, the recap read the girl's own count.
- **Reward types:** a mythic booster, book or bulb was taken for mythic
  equipment, because its rarity class reads "mythic". It now counts as the
  booster, book or bulb it is. If you collect by type, check the boosters,
  potions and bulbs boxes: the "Mythic Equipment" box no longer covers them.
- **Three new collect types:** Equipment (random equipment below mythic),
  Event resource and Lively scene. Tiers holding them were never collected
  before, even with every box ticked. The new boxes start unticked.
- **Collect popup:** plain checkboxes instead of switches, the whole label
  clickable, in the script's font. "Toggle All" stays and still inverts
  every box. "All but XP" ticks every box except XP. "Copy to all"
  copies the selection to the collect lists of every other reward path and
  event, the daily goals and the free bundles. Sultry Mysteries picks from
  rewards of its own and keeps its list.
- **Event switches stay on:** the collect switches of Double Penetration,
  Lively Scene and the seasonal event no longer turn themselves off when the
  home page shows no banner for the event, and the Boss Bang switch no
  longer turns off once a boss is beaten. They wait for the next event.
  Without a seasonal event the script looks again after an hour instead of
  a week; it reads the game's own event data for that and loads no page.
- **Timer list:** the info panel lists an event's timer only while the
  event runs. Boss Bang disappears once the boss is beaten or the event is
  over, the seasonal event when the game reports none, and path of valor or
  glory once their end has passed -- instead of showing "Time's up!".

### v8.14.1 - Sandalwood for skins

- **Sandalwood in the skin phase:** "Equip Sandalwood" under Shards & Skins
  now equips a perfume once the girl is won and only her skin is left. Until
  now "SW min shards" blocked it: it counts the shards the girl is missing,
  which is 0 at 100/100, so no value of the threshold let it through. The
  threshold still applies while the girl is not won. This covers the event,
  mythic event and love raid paths alike.

### v8.14.0 - Team selection popup: this week, against the league, next week

The edit-team column now holds one button, **Team selection**. It opens a
popup with six rubrics in three coloured groups, and a second column with
Unequip All and Stuff Team. The former buttons 1 Unequip All, 2a Current
Best, 2b Possible Best, 2c Assign first 7 and 3 Stuff Team are gone: the
rubrics replace 2a/2b, Apply replaces 2c, and the other two sit in the popup.
Applying a team also hands its theme to the gear optimiser on the market
page, as 2a/2b did.

| Group | Rubric | Scored by |
|---|---|---|
| This week - by stats and blessings | best now / possibly best | effective power |
| This week - against League opponents | best now / possibly best | simulated league points |
| Next week - by stats and blessings | best now / possibly best | effective power |

- **Candidates.** The builder's picks plus every single swap of positions 2-7
  against the 15 strongest girls outside the team. `caracs_sum` counts
  carac1, carac2 and carac3 alike and the game does not: measured on one
  account, a girl in 14th place by `caracs_sum` made the best team of 373.
  The game calculates every candidate. About 100 calculations, 40-50 seconds
  with a progress line; later rubrics reuse what earlier ones measured. The
  script's own loop pauses while a rubric calculates, so no other task
  navigates away mid-way, and starts again when it is done. That covers the
  tick that was already due when you clicked, and ticks other modules start
  on their own -- those still ran their actions and cut the calculation off. A calculation
  the game does not answer is tried twice more before the rubric gives up.
- **Against League opponents.** The battle simulator against the opponents
  of your league. Each opponent counts as often as he can still be fought
  (0-3); opponents fought three times are left out. The script keeps the list
  from your last visit to the league page and shows how old it is. Every
  candidate is simulated against every opponent with an open fight, in short
  slices so the page stays responsive. The group asks you to turn the
  script off while it simulates; the "i" next to it says why. It runs on
  request only --
  the league fights already take the opponents with the best chance of full
  points first.
- **Next week.** The coming blessings on today's girls, matched in the page
  language through the game's own tables; a colour blessing counts colour 1
  or colour 2.
- **Possibly best.** Every girl projected to level 750 with every grade, as
  "Possible Best" does.
- Where the girls are not today's (next week, possibly best) the game cannot
  calculate them. The stats are today's plus an estimated change, and the
  result says so.
- Position 1 stays with the builder's leader -- the Mythic with the Tier-5
  Shield -- in every rubric.
- **Apply** works in every rubric and saves into the team slot whose edit
  page is open -- keep next week's team or a development team in a slot of
  its own. The page reloads so the hexagons show the saved team. The column
  shows whether hexagons and saved team match, and Stuff Team asks before
  equipping hexagons that differ from the saved team.
- **One typeface for everything the script shows.** The menu's IBM Plex Sans
  now also covers the popup title, every script button (they hard-coded
  Arial), the tooltips, the gear controls on the market page, the league
  score labels and the small marks on the team and harem pages. The game's
  own elements keep the game's fonts.
- **Unequip All** now also refreshes the girl data. The game took the gear off
  but kept serving the old values -- armor and stats of before, through
  reloads -- so a build right after still ranked the gear. One more request
  for a team girl makes the fresh values appear.

### v8.13.2 - Stat cap back to level x 30, Sultry Mysteries reloads a stale grid, Love Raid stops once the girl is won

- **Stat buying:** the script stops at 30 points per level again. Since 8.13.1
  it bought up to a higher value from the game's answer, so the game refused
  the buy past the cap and showed its "over your maximum" message on every
  page load. Pricing per point and the balance from the game's answer stay as
  in 8.13.1.
- **Sultry Mysteries:** when the game refuses a square ("You can't open this
  square"), the script reloads the event page and reads the grid again instead
  of pausing Auto-Mystery for an hour. The page can carry an older grid and key
  count than the server. Only a second refusal right after the reload pauses it.
- **Love Raid:** the script reads the raid girl's shard count from every troll
  fight. Until now the count moved only when the raid page was read again,
  which with no event running could be hours later. The script kept fighting
  a girl it had already won and collected her skin shards, even with
  "+Girl Skins" off. It now drops the raid as soon as she reaches 100/100.
  With "+Girl Skins" on, it reads the raid page again at that point to see
  whether a skin is still open.

### v8.13.1 - Loose ends from 8.13.0

- **League power calc:** a hit below the defender's defence no longer counts
  as negative damage. The simulation used to grow the target's shield from
  such a hit; now the hit simply does nothing. On a captured league list of
  134 opponents -- 83 of them with such a hit -- not one displayed value
  changed, so this is about correctness and speed: a fight neither side can
  win is now decided in about a millisecond instead of half a second.
- **League power calc:** the opponent list is saved after each opponent
  instead of once at the end, so leaving the league page in the middle of the
  calculation keeps what was already computed. Its two-minute lifetime now
  starts when it is written, not when the calculation began.
- **Gear tools:** the status messages of Current and Possible Best Gear, Mark
  Keepers and Upgrade Gear, and their popup titles, follow the menu language.
  So do the plan previews with their slot and priority names, the progress
  while equipping, the Mark Keepers result and the Upgrade Gear preview; only
  the log stays English.
- **Stat buying:** with the stats option on, a page load bought one step and
  then logged "did not advance ... stopping". The game does not update the
  hero's stat in the page after a buy -- the purchase went through, the number
  on the page stayed. The script now counts a confirmed buy itself, keeps
  buying up to the cap the game reports with each buy (the hero's base stat
  plus 30 per level, where the script used 30 per level), and prices each
  point at the level it reaches, which it had put one step low. It takes the
  money left from the game's answer; before, it kept counting with the balance
  from before the first buy and sent a buy the money no longer covered.
- **Blessings:** an element blessing for Submissive was read as psychic and one
  for Voyeur as light -- the other way round from the game's own element data.
  A Rarity blessing (such as "Rarity Legendary") is now recognised as well.
  Team scoring was not affected: it reads the bonus each girl carries.
- **Market sell tools:** the stat and slot filters of the sell menu matched
  nothing, and the count for stat 1 included the items with stats 10 to 16.
- **Events:** Double Penetration, Lively Scene and Path of Attraction events are
  visited only when one of their collect options is on or a manual *Collect
  all* is waiting. With all of them off the script used to go to the event page
  anyway and do nothing there.
- **Troll battles:** when the waifu page gives no usable girl list, the script no
  longer goes waifu -> home -> waifu every few seconds; it waits ten minutes
  before asking that page again.
- **Love Raids:** the raid page declares its raid list in a way an installed
  userscript cannot see as a page variable, so the script read no raids there
  and chose no Love Raid fights. It now reads the list from the page itself.
- **Log:** a single Place of Power page is no longer reported as an unknown page.
- **Troll battles:** with *First/Last troll with girl*, the script could
  reload the waifu page every few seconds without end. It happened after an
  update, which empties the stored troll list, when the girl list the script
  read was shorter than the harem size it had counted on that same page. With
  stat buying on, every reload also bought stats. On the waifu page the script
  now counts from the page's own list, and it no longer sends itself to the
  page it is already on.

#### Internal

- An unused field removed from the simulator's player model.
- Two unused selector constants removed; four code comments that described the
  game wrongly corrected.
- The documentation is English throughout, and `docs-internal/` is now
  `docs/reference/`: the name said "not for you" while holding what a
  contributor needs. `CONTRIBUTING.md` carries the project's rules and states
  which parts of the tree are committed and which stay local.
- A dead model class and an export nobody imported removed. `webpack` was used
  by the build without being declared and is a devDependency now.
- Dependencies updated: five advisories in build tooling are gone, and jscpd,
  source-map-loader and webpack-cli moved a major version. jest 30 and
  TypeScript 7 were tried and rolled back -- jsdom 26 no longer lets a test
  redefine `window.location`, and ts-loader does not run on the new compiler.

### v8.13.0 - Gates for a young account

Most of this release came from running the script on a fresh account and
reading the log next to the screen. A young account keeps hitting features it
has not unlocked yet, and the script had no gate in front of most of them -- it
walked in, found nothing to do, and came back, every tick. Those gates exist
now, and the numbers they read were fixed along with them, so the script runs
cleanly on an account that is still growing. One change is visible to an
existing player: with only *Collect all* on for Path of Glory, the sweep now
runs in the final window before the event ends instead of continuously -- what
the switch has always said it does, and what Path of Valor already did.

#### A quest step the game refuses for money no longer stalls the run

A quest step that costs money could end with the game's "You lack ... to
complete this action!" popup over a greyed-out button, and the script waiting
on that button indefinitely. The script checks the balance before it clicks,
but it reads the same value the game checks in the browser, and that value can
be stale -- half of all page loads carry an old hero snapshot. When the game
refuses, the script now closes the popup, remembers the full cost of the step,
leaves the quest alone for 20 minutes -- about as long as the money usually
takes to come back -- and goes back home. After that it tries again once the
balance reads high enough.

#### The script's own icons load again

The menu button, the power-calc markers next to opponents in League, Season
and Penta Drill, the Labyrinth choice marker and the market's sell lock all
showed as broken images from one day to the next. None of it was the game: the
five pictures were linked from a free image host, and its TLS certificate ran
out on 10 September at 20:49 UTC. A browser that still had them cached kept
showing them, which is why it looked partial; every fresh load failed with
`ERR_CERT_DATE_INVALID`.

The icons now ship inside the script, so there is no outside server left whose
certificate can lapse. The two large ones are stored at 64 pixels instead of
their original 180 -- they are drawn at 25 to 35, and League puts one in each
opponent row -- which keeps the script 67 KB lighter than embedding the
originals would have.

#### Upgrade Gear says which of three situations you are in

With no mythic gear on, *Upgrade Gear* reported that every mythic you wear is
already at level 20 -- a statement about items that do not exist. It says one
of three things now: that you own no mythic item yet, that you own some but have
none equipped and how many sit in the inventory, or that the ones you wear are
at the maximum level. Each of the three adds that only mythic items can be
levelled, and all of them come in the menu's language -- the old message was
English whatever the menu was set to.

Levelling what you wear instead is not on offer, and that is the game's call:
with a valid id for a worn legendary the upgrade page bounces back to the
market under either query parameter and never loads an item. Only mythic pieces
gain levels; legendary and epic ones carry a fixed value tied to your own level.

#### The league power calc finishes, and says when it cannot

*Display PowerCalc* simulates a fight against every opponent in the league
list, walking each crit/no-crit path of both sides. Two ends of that were
broken.

The tree grows exponentially with the number of exchanges a fight would need.
On a league list of 110 opponents that came to 88.3 seconds of frozen tab, one
single block of 61.5 s, and 37 opponents carrying a value after 85 seconds --
with nothing written to storage, since the list is saved only once the whole
loop finishes.

And a fight that did not resolve within 50 rounds ended the run for good: the
simulation handed back an empty result, the code that reads it indexed into
nothing, and the error surfaced where nobody was listening. Every opponent
after that one stayed blank. It takes one such opponent, which is why the same
switch behaves for years and then stops the day a league rotates.

The recursion now remembers states it has already answered, and it works to a
budget. Measured over a captured list of 120 opponents: all 120 answered in
223 ms together, the slowest 16 ms. On the live page 476 ms, longest single
block 191 ms -- the figure the page also shows with the power calc switched
off. Fights of 12 to 18 exchanges come out bit-identical to before, in 3 to 6
ms instead of 95 ms to 19.9 s.

A fight the simulation genuinely cannot decide -- neither side gets through the
other's defence -- is now reported as **50%** instead of ending the run, and
one opponent it cannot handle no longer costs the rest of the list.

Where the budget does cut a fight short the value is an approximation. It cuts
none of the 120 opponents measured; only pairings the memo cannot help reach
it, and those carry a tier-4 damage or defence bonus, or are a stalemate.

#### Dead ends the run could not leave

- In world 1 no troll is unlocked; the script replaced that answer with a
  hard-wired troll 1 and sat on a page carrying no hero data (#1875).
- Path of Attraction was visited while the account could not enter it -- twelve
  of eighteen samples in one session sat on that page.
- A quest step demanding a battle stopped the account when troll farming was
  off: twelve minutes of empty ticks at 310 quest energy.
- The level-up popup covers the quest UI and was never confirmed; the script
  reached for a `close` element that popup does not have.
- The free-bundle collector ran three times at once, doubling the popup's
  content and drawing six exceptions out of the game's own code.
- A Path of Attraction event whose timer could not be read was written as
  ending *now*, so it was pruned as expired and re-parsed every two seconds --
  43 times in four minutes (#1846, #1738).

#### Numbers that decided something and were wrong

- The ten-girl gate counted girls the player does not own: 24 on the harem
  page against 9 owned.
- A harem that had grown took a day to reach the cache, and the walk to the
  page that fills it waited seven; both now refresh while the count still
  decides something.
- A stale hero page silently switched League, Path of Glory and Path of Valor
  off -- two loads six seconds apart carried level 36 and 17.
- A team of fewer than seven girls counted as unreadable, so *Stuff Team* did
  nothing and *Equip All* greyed itself out without equipping.
- A booster was equipped by the shop's id instead of the owned item's; the
  call never answered.
- Path of Glory and Path of Valor are the same feature twice and decided
  differently; both fired their collect-all sweep on an unknown remaining
  time (#1846).

#### Buttons and selectors

- The free-bundle collector reached four of nine tabs and matched the button's
  colour instead of its class.
- `#skip-quest` was read as a button *type*, which switched autoQuest off --
  and the proceed click pressed it along with the next button, opening a koban
  confirmation over the quest.
- The club champions tab was read 12 ms after the click that loads it. The
  wait is there now; on the test account it did not change the outcome, which
  is decided one condition further along.

#### The debug log

- Place of Power's ten-girl notice ran on every tick -- 692 of 2532 lines in
  one run. It now names the count it saw and repeats only when that changes.
- Path of Attraction stayed silent when it could not read its own timer, which
  looked exactly like an expired event. It says so now.
- A storage-quota error from any writer used to clear the whole log ring. One
  such error in a five-hour session left a log that began at the error. The
  first attempt now gives up only the oldest chunks; the retry is what clears
  the ring.
- The debug dump reported one storage figure that sums both web storages over
  every key, the game's included, under a name reading like this script's own
  footprint -- 9,867 KB where HHAuto's registered keys came to 50 KB. It now
  carries a breakdown beside it.

#### Internal

- One table of unlock conditions replaces eight hand-written ones that had
  drifted apart (ADR-012).
- Import cycles 84 → 50, through one shared seam for the auto-loop restart
  (ADR-008 / ARCH-001).
- 121 unused identifiers removed; the lint ceiling drops 1031 → 907.

### v8.12.4 - Upgrade Gear works through every worn mythic, without needing a team

Three things stood between the button and the items you wear.

It refused to run until a team theme was known and sent you to the team page
first. That was the wrong condition. What it upgrades is what you are wearing,
and the game knows that without a team; the theme only decides which of your
worn mythics is fed first. Without one the order is by class match and slot,
every worn mythic below level 20 is still worked through, and the preview says
the order is the coarser one. The two equip buttons keep the requirement --
those pick items, and picking on a guessed theme puts the wrong item on.

The material list on the upgrade page is paged: the game renders a first batch
and loads the next one only in answer to a scroll -- it never fills itself.
Auto Select picks from what is rendered, so once the first batch no longer
covered a level, the Level-up button stayed dark and the run read that as "the
material is spent". It showed up around level 19 to 20, where the requirement
is largest. A dark button is now only believed after the list has been
scrolled, and the scrolling stops the first time the game lights up Level-up
rather than at the end of the list -- the requirement is usually covered a few
batches in, and walking the rest bought nothing while you watched it scroll. A
level the stock genuinely cannot cover still walks the whole list, because
that is the only way to know it cannot.

The third one hit the successful case. At the cap the game navigates off the
upgrade page by itself, so the code that moved the queue on to the next item
never ran -- the queue sat in storage until it aged out. The remaining queue is
now written before the level that reaches the cap, and the market page opens
whatever is left, so a run walks through every worn mythic below level 20 in
one go.

Material that genuinely runs out still ends the whole run, and one item is
taken to level 20 before the next one starts.

### v8.12.3 - The market scrape no longer files a shop entry as an equipped booster

Fixes Sandalwood never being replaced once it runs out (issue #1874, reported
by fincogneato).

The market page carries two families of elements with the same
`slot ... mythic` classes: the boosters you have on, and the ones in your
inventory below them. They differ in their payload -- an equipped one carries
the id of its equip row and a remaining-uses count, an inventory one carries a
buy price and no count at all. The scrape that records what is equipped went by
the classes alone, and in the reported log it filed an inventory entry for
Sandalwood one and a half seconds after a fresh perfume had been equipped.

From there the script believed the perfume was on and could not be told
otherwise. The check that re-equips at zero doses compares the count against
zero, and a missing count is neither a number nor null, so it passed straight
through. The perfume ran out and nothing replaced it for the rest of the
session.

The scrape now takes only payloads that are actually equipped boosters, a
missing dose count reads as "unknown" instead of "plenty", and an entry that
cannot say how many doses are left is dropped so the perfume is equipped again.
An account already carrying such an entry recovers on the next pass.

### v8.12.2 - A refused Sandalwood equip is no longer recorded as worn

Fixes Sandalwood staying off for the rest of a session (issue #1874, reported
by fincogneato). When the game refused the equip -- all five mythic slots
taken, or the request timing out -- the script wrote the perfume into its
equipped-booster state anyway, to stop it retrying. From that point it believed
Sandalwood was on: it never asked again, and it never reached the third refusal
that would have told the player something was wrong. The retry spam is held off
by the five-minute cooldown that was already there, so the state is now left
alone and the next attempt happens once that cooldown passes.

Two things around it:

- The dose count assumed for a perfume the script could not read was a flat 99,
  about twenty times a real one. The re-equip that triggers at zero doses waited
  that many troll fights. The last count actually seen on an equip is used now.
- Three refused Sandalwood equips switch the +Event / +Mythic / +Raid Sandalwood
  setting off. Every booster counted into that total, so a Mythic Slot entry the
  game rejects as conflicting could switch off an unrelated setting. Only a
  refused Sandalwood counts now.

### v8.12.1 - No more troll fights the main adventure cannot open

Fixes an endless loop on the troll block (issue #1875, reported by ZaryImortal).
With **Last troll with girls** selected, the script could pick Arthur or Venam
Kharney -- trolls that belong to a side adventure. The main adventure cannot
open them: the game answers "Troll not available yet!", the run returns to the
home page and picks the same troll again, every 32 seconds, without ever
fighting.

Side-troll girls now count only while the player is on that side adventure, and
a resolved troll target that belongs to a side adventure is dropped before the
script navigates. A fixed troll selection falls back to the last available
troll instead; **First/Last troll with girls** skips the fight and leaves the
turn to Love Raids. Nothing changes for players on a side adventure.

### v8.12.0 - Season can fight for the fewest points

New season switch **Low points** (issue #1360, asked for by Senyor-K, scope
confirmed by Cirkulis). Off by default; nothing changes for anyone who does
not turn it on.

The script picks its season opponent the same way as before: the flag order
decides first, so it still only takes a fight it can win. What changes is the
tie-break between equally rated opponents. Off, the one worth the most mojo
wins it and the account climbs. On, the one worth the fewest mojo wins it, in
all three branches (green, red, and after the season has ended). Everything
below mojo -- the girl and XP gains, then the win chance -- keeps its order.

The point of it: a high season rank makes event points and shards more
expensive later, so a player who wants many winnable fights rather than a rank
was fighting against the selection until now.

"Skip low mojo" waits for exactly the opponents Low points goes looking for.
The two together would wait out nearly every round, so Skip low mojo has no
effect while Low points is on. Its menu row is greyed out to say so, and the
stored setting is untouched -- switching Low points off brings it back as it
was.

### v8.11.6 - The free pachinko row is called Great Pachinko

8.11.5 named that row "Free Pachinko". All three pachinkos in the panel are
free spins on their own timer, so the name did not separate it from the two
below it. It now carries the name the game and the config flag already use
(`isEnabledGreatPachinko`), and the three rows read as one set: Great Pachinko,
Mythic Pachinko, Equipment Pachinko.

German keeps the English name, the way "Mythic Pachinko" does. The French and
Spanish forms follow their siblings there and have not been checked against the
running game.

### v8.11.5 - The info panel names its rows again

The panel showed one row called "Collect" and three called "Enabled" instead
of Salary, Club champion, Missions and Free Pachinko (issue #1869, reported by
Cirkulis).

The menu gives every group a heading, so a switch inside it can read "Enabled"
or "Collect" and still be unambiguous -- that is the rule from 8.10.42. The
panel has no headings: a row is a label and a time. Eight rows were labelled
with the menu switch's own key, and five of them therefore said "Enabled" or
"Collect" with no area name anywhere. Two of the remaining three were wrong in
the other direction: the gift and book rows count what is in stock, but carried
the label of the buying switch.

All eight rows now have their own keys, the way the thirteen rows that were
already correct do. The gift and book rows say "Gifts owned" / "Books owned".
Nothing in the menu changed, and no automation behaves differently.

A test keeps the two vocabularies apart: no pInfo row may use a key that
MenuTabs passes to a switch.

### v8.11.4 - Pachinko x-times stops when there are no girls left

The *Pachinko ×N* run kept pulling on the Epic pachinko after the last girl was
gone, while it stopped as expected on the Mythic one (issue #1863, reported by
Zary).

The script had no stop of its own. It watched for the game's "no girls"
confirmation popup and stopped on that -- which is what the *Bypass no girls*
switch turns off. The game does not raise that popup on every pachinko, and
where it does not, nothing ended the run.

The script now counts the girls itself, the same number it already prints as
"N girls to win" in the pachinko menu, and stops on its own: before a run
starts, and again whenever it would fire another pull, so a run also ends when
the last girl is won mid-run. *Bypass no girls* still turns the whole thing off,
and the Equipment pachinko is exempt because it never offers girls.

Counting had to be corrected for that: the Mythic pachinko marks its girls
differently from the others, and the old count reported zero for a Mythic pool
that held three girls. A page that does not show its prize list at all is not
counted as "no girls" either -- it is not an answer.

### v8.11.3 - "Last troll with girl" stops locking onto a farmed troll

With *Troll* set to "First/Last troll with girl", the automation kept fighting
a troll whose girls were long finished, and Love Raids never got a turn
(issue #1864, reported by Zary; the same setup as #1780).

The count of unfinished girls per troll is built by looking every troll girl up
in the player's girl list. A girl that is not in the list counts as still to
win -- so a list that is not the whole harem reports the maximum for every
troll, which is exactly what a player who owns nothing would get. The harem
page delivers the whole harem; the home page delivers a much shorter list. In
the reported log the count came out correct on the harem page and was
overwritten 29 seconds later on the home page with the maximum for every troll.
It then stayed that way across three script versions and three months, because
the harem page is visited rarely and the home page constantly.

A girl list shorter than the harem size the script already keeps cached is no
longer treated as an answer: the stored count is kept instead of being
overwritten, and the debug log says so. On a fresh session the count is taken
from the harem page as before.

### v8.11.2 - Mythic Slot keeps a list longer than five codes

The *Mythic Slot* field accepted `MB2;MB3;...;MB12`, but the list was gone the
next time the menu was opened (issue #1865, reported by Zary).

Two regexes described the field, and only one of them had been widened when
the list was allowed to name all twelve boosters. The field's own pattern took
up to twelve codes; the check that runs against the stored value on every page
load still capped at five, found the longer list invalid and reset the setting
to its default. The debug log said so in as many words: `HHStoredVar
HHAuto_Setting_autoEquipMythicBooster is invalid, reseting.`

Both now read the same definition, kept in one place next to the parser that
consumes it. Nothing caps the list: it is a preference order -- "take whichever
of these I happen to own" -- while the game's five mythic slots are a different
number, and the walk down the list stops when no slot is free.

A list that was wiped is not recoverable; it has to be entered once more.

### v8.11.1 - Lively Scene collects more than one reward again

Lively Scene **Collect all** claimed one reward, reloaded the page and stopped
there. The automation had to be restarted for every further reward, and the
manual button had to be pressed again after every reload (issue #1857, reported
by Gargoso).

One reward per loaded page is how the game works: closing the reward popup
reloads the page, and the sweep has to be picked up again afterwards. Nothing
did that. Collecting ran from the event parser, and the event parser reaches
the page only when the automation pipeline visits it or when *Event* automation
is switched on -- off in the reported profile. Collecting now also starts from
the code that draws the *Collect all* button, which runs on every Lively Scene
page load, the same way Path of Attraction resumes its own sweep.

The pipeline stayed away as well: the parser booked the next visit an hour
ahead before the first reward was claimed, and the event had 19 minutes left. A
claim now puts the event back in front of the parser, so the pipeline returns
and finishes the sweep even when another task takes it away in between. Only a
claim that happened does this, so the number of extra visits cannot exceed the
number of rewards. The parser also no longer schedules a visit beyond the end
of the event.

### v8.11.0 - One field for which boosters to buy, and how many

Buying boosters used to need two settings that had to agree with each other:
*Filter* said which boosters, *Max Booster* said how many -- one number for all
of them. Wanting five Sandalwood Perfumes but fifty Cordyceps meant editing that
number back and forth (issue #1844, reported by fincogneato).

Both are now one field, **Boosters to buy**. Each booster carries its own amount:

    MB1:5;B4:50;MB6:2

The amount is how many to keep in the inventory; equipped boosters do not count
towards it. `0` means no limit, exactly as *Max Booster* did. A booster that is
not listed is never bought, and an empty field buys nothing at all.

No spaces anywhere, and each booster may appear only once -- `MB1:5;MB1:2` does
not say whether five or two was meant, so it is refused rather than guessed.

**A red field stops the buying.** Several menu fields turn red on bad input today
without that changing anything; this one does. An unreadable list buys nothing
until it is corrected, rather than falling back to some default and spending
kobans on boosters nobody asked for. Everything else carries on -- equipping
boosters is unaffected. The reason appears in the log once per market run, for
anyone who does not have the menu open.

**Your existing settings are carried over**, including your own saved defaults if
you ever pressed *Save defaults*. The old filter and the old number are combined
on the first start: `B1;B2;B3;B4` with a maximum of 10 becomes
`B1:10;B2:10;B3:10;B4:10`. Nothing changes about what gets bought.

**MB10 can be entered at last.** The Gem Detector was listed in the tooltip but
the field rejected it -- the check behind it had a gap between MB9 and MB11. The
field and the script now read the same definition, so the two cannot drift apart
again.

### v8.10.1 - Reward collection no longer trips over an unset filter

Four bug fixes. The first two come from issue #1846, reported by Gargoso and
reproduced in the browser on `path_event_109`; the other two are about the
reward ads.

**Path of Attraction stopped the script instead of collecting**

A reward filter that had never been set could be stored as the text `null`.
Path of Attraction read it as a list and asked it whether it contained the
reward type -- before checking the two modes that do not need a filter at all.
With *Collect all before event end* on, the run disabled the automation loop,
then threw, and nothing else ran afterwards. The filter is now read through a
check that turns anything but an array into an empty list, and the two
unconditional modes are asked first.

The same read is now used by the other nine reward filters -- Daily Goals,
Penta Drill, Season, Seasonal, Path of Glory, Path of Value, Lively Scene,
Double Penetration, Sultry Mysteries -- and by the reward selection popup
itself, which would otherwise have thrown when you opened it to repair the
setting.

**Where the `null` came from.** Saving your settings writes `null` for every
option you never touched, on purpose, so the file shows what was never set
rather than dropping the line. Loading that file back wrote those nulls into
storage, where they became the text `null`. The importer now skips them, so
the option keeps its default. The *Delete temp vars* debug button did the same
thing and was fixed with it. If a filter in your profile is already in this
state, opening its selection popup and saving once clears it.

**Collect all before event end ran at any distance from the end**

The remaining time was read from a timer that Path of Attraction only set
while *+Event* was on -- off by default. Without it the remaining time came
back as zero, and zero is less than any threshold, so automatic collect-all
started whether the event ended in one hour or in a day. Measured against a
live event with three hours left and a one-hour threshold: the old build
collected, the new one does not. The event page now reads its own timer, and
an unknown remaining time no longer counts as "about to end".

**Reward ads**

- The ad cycle clicked the first *Try it now* button in the page, including
  the one inside a cross-promo popup that is closed but still in the DOM.
  Clicking that one credits no reward and leaves the visible ad untouched, on
  every retry. It now only considers buttons you can see.
- The ad block sat second-to-last in the pipeline, behind blocks that hold
  their slot for minutes at a time. Measured on comixharem: an ad visible at
  13:03 was clicked at 13:12:43. It now runs early, and only claims a slot
  when there is an ad on the page.

### v8.10.0 - A menu that fits every language, and one activity at a time

The settings menu is no longer three fixed-width columns, the script no longer
hops between activities, and the three menu languages are complete. Everything
below is contained in this release; the individual development steps are in the
git history.

**The menu**

- **Areas instead of columns.** One pane per game area, reachable from the rail
  on the left, with the area you had open remembered. A label can be as long as
  its translation needs -- longer German, Spanish and French texts no longer run
  under their switch or off the edge of a box.
- **Single page menu.** A switch under *Global* drops the rail and stacks every
  area in one scrolling list, for anyone who wants the whole configuration in
  one view. A compact density is available as well.
- **Menu Order.** A footer button reorders the areas by drag or arrows. It
  applies to both layouts, is kept locally, and is part of the settings export.
- **Every block says whether it is running.** A coloured dot on each block
  heading and a count per area: green means it runs, amber means it is
  configured while the switch that starts it is off -- the forgotten toggle --
  and red means nothing here is on.
- **One rule for the switch labels.** The switch that starts a block is called
  *Enabled*, the one that gathers rewards *Collect*, everywhere.
- **Its own typeface.** The menu brings IBM Plex Sans with it instead of
  borrowing the game's font. The digits are all the same width, so the number
  fields are readable and a field sized for 17 digits holds 17. The font ships
  inside the script; nothing is fetched from a font server.
- **Number fields hold twelve digits** plus thousands separators, tooltips no
  longer sit half outside the panel or ignore the zoom the game draws the menu
  at, and the Places of Power filter is wider.
- **The status panel** shows eight more timers and is laid out in one column
  with right-aligned times.

**One activity at a time**

- The script used to hop: one troll fight, one season fight, one pantheon
  fight, round and round. It now stays on an activity until that activity is
  done -- out of energy, threshold reached, timer set -- and only then moves on.
- Collecting still cuts in whenever it is due, so nothing expires while a fight
  is running.
- A block that navigates is no longer treated as a stopped script, and a block
  that walks home because it has nothing left to do ends properly instead of
  being cut off.
- Leagues no longer loses its turn mid-session, and Path of Attraction collects
  on its own again.

**Fights, girls and skins**

- **+Girl Skins now covers event villains**, mythic ones included. With the
  switch on, an event girl you already own stays a target while one of her skins
  is still missing.
- **The shard count is read after every fight.** A girl who is finished is
  dropped as a target straight away instead of at the next visit to the event
  page -- the script no longer fights for a girl it has already won.
- **New switch *Equip Sandalwood*** under *Shards & skins*, off by default: it
  decides whether a fresh perfume may be spent once only a skin is left. The
  three Equip Sandalwood switches next to +Event, +Mythic Event and +Raid keep
  their meaning -- they are for winning the girl.
- The event troll list is complete and in the right order, and Boss Bang no
  longer reports "Time's up!" after its event has ended.

**Boosters and gear**

- The mythic conflict popup stops coming back, and a learned conflict is
  remembered across sessions. The Sandalwood slot stays reserved, and the
  Mythic Slot list can hold all five slots.
- The HH Gear tools moved behind one menu button, the popup is readable, gear
  worth keeping can be marked, and the marks survive the walk to the level-up
  page.
- "Change team" goes to the team page again.

**Espanol, Francais, Deutsch**

- All three menu languages have been reworked and are now complete: every
  setting, every tooltip. Spanish and French were about a third translated
  before.
- The translations were produced with the help of online translators and are
  meant as a starting point. Corrections are very welcome -- if a term is wrong
  or reads oddly in your language, open an issue or comment.

**Diagnostics**

- **The debug log holds a night instead of half an hour.** It kept the last
  5000 lines, which in a busy session is about thirty minutes; it now keeps six
  hours and more and uses as much room as the browser allows. Saving it works
  as before and the file looks the same.
- A "Forbidden" from the server leaves a trace in the export, and every
  registered value reaches the export -- an unset one as null, so "this never
  happened" can be told from "this is not in here".

No settings are reset and nothing was removed from the menu.


### v8.9.0 - German, in full

The German menu is complete: every one of the 381 entries the English file
has, none missing, none falling back to English behind your back.

- **310 entries translated**, from the option labels down to the tooltips.
- **9 rewritten** where the English text had moved on and nobody noticed.
  `+Event` and `+Mythic Event` still described how they worked before
  v7.32.1 -- "ignore the selected trolls during an event" -- when they have
  meant "fight event trolls independently of Auto Troll" for months. You
  never saw the wrong text: the version stamp was older than the English
  entry, so the menu quietly showed English instead. Same for Main Quest,
  the booster filter, Max Exp and Max Aff.
- **1 dead key removed** (`autoArenaCheckbox`), which had no English
  counterpart and could never be read.

Game words stay as the game says them -- Koban, Booster, Troll, Season,
Pachinko, Orbs, Skills. Everything around them is German.

**The translation was produced with AI assistance.** It follows the
terminology the existing entries already established and every string was
reviewed before it landed, but a machine does not have a native speaker's ear
for what reads naturally in a game menu. If something sounds stiff, wrong or
simply odd to you, please say so -- open an issue or send a pull request
against `src/i18n/de.ts`. Corrections from native speakers are genuinely
wanted, not merely tolerated.

French is next and will carry the same note; Spanish is untouched for now.

#### Under the hood

- 195 lines of commented-out code deleted. A commented-out selector had
  already produced one false finding in the live checker: nothing about a
  commented block says "this is not a claim the script makes any more".
- Comments that stated something checkable were checked. 23 module headers
  claimed they were used by `Service/index.ts`, a file that does not exist;
  they now name the modules that actually import them. Two spec case counts
  were wrong, and one comment referred to a function that never existed.

### v8.8.0 - Gear for your hero

Three buttons next to the armor inventory on the market page, laid out like
the team workflow so there is one mental model instead of two.

- **Current Best Gear** puts on the best armor you own for each of the six
  hero slots, judged as things stand today.
- **Possible Best Gear** puts on the items worth developing -- the ones that
  will be strongest once levelled to the cap -- and says per slot what that
  costs you right now.
- **Upgrade Gear** levels the mythics you are wearing towards the cap,
  best-matching slot first.

**No mythic is ever used as material.** Upgrade Gear consumes only legendary
and epic items. There is no exception -- not for duplicates, not for spares,
not for a mythic sitting unworn in your inventory, and not for one whose
resonance matches nothing you have. If you own it and it is mythic, this
feature will not spend it.

**How items are ranked.** By priority, not by a computed stat score: a capped
mythic matching your class *and* your team's theme, then class, then theme,
then any capped mythic, and only then everything else. At the cap every
mythic of a slot has identical stats, so the resonance is the whole
difference; two items of the same tier are separated by how much bonus they
carry, and the theme axis pays double on the chance track.

Two stat scores were built first and both wanted to trade mythics away for
legendaries. Reading the equipment of all 99 players in one league settled
it: 582 of 594 worn slots are mythic, 576 of those at the cap, every player
in the top 25 wears six of six, and the four holding legendaries sit at
places 49, 60, 80 and 95. A score cannot be made right here either -- the
theme resonance lands on defense or crit in all 582 cases, and neither is
measurable client-side.

**What each button promises.** Current Best never makes you weaker: an
unlevelled mythic is judged on its real stats, so it cannot displace a
stronger legendary just for being mythic. Possible Best deliberately does the
opposite, exactly as "Best Possible" on the team page fields a level-1 girl,
and prints the gap instead of hiding it. Upgrade Gear leaves the cost curve
to the game -- the upgrade page states the requirement and its "Auto Select"
fills the material slots by the game's own rules, so the run presses that and
stops when the game says the stock is spent.

**Before it touches anything** each button shows the full plan, logs one line
per slot, refuses to act when `hh_ajax` is missing, and records the inventory
id of every item it takes off, so a rollback stays possible -- that id changes
on every unequip and can only come from the equip response.

**The theme comes from your team.** `TeamModule` now stores the theme of the
team it fielded, and the teams page records it too, because the market page
has no team data of its own. Without a theme the buttons do nothing and say
so: gear picked on a guessed theme is six wrong items.

For scale: taking one mythic from level 1 to the cap took 1,206 legendary and
epic items on the test account. The run stops on its own when the material
does, and the upgrade page shows each item's exact requirement.

### v8.7.0 - Team selection ranked by battle power, and a workflow to go with it

**Team selection.** The picker ranked teams by `caracs_sum`, which is exactly
the "Total Power" the game prints -- measured against the live game, that
number is the plain sum of the seven girls' caracs and contains none of the
mechanics that decide a fight. Element synergies scale the whole stat, hero
base included, and run linear from the *first* girl of an element (three is
only the threshold for the team theme and its league domination bonus).

The builder now also produces candidates that stack an element to three or
four girls -- teams a stat-sum ranking can never reach, since constraining a
pool can only lower its sum. All candidates go to the game's own calculation
(`action=team_calculate_caracs`, the request the edit screen fires on every
girl swap) and are ranked by expected damage per hit x survivability. Without
`hh_ajax`, or when any candidate cannot be calculated, the previous
`caracs_sum` pick stands. "Best Possible" is excluded on purpose: the game
calculates today's stats, while that mode ranks girls by their value at level
750 with max grades.

Measured on one account against the 101 real opponents of its league, scored
with the script's own battle simulator: 88.89% -> 92.18% average win chance at
identical Total Power (+6.8% damage, +7.8% ego), better against 26 opponents
and worse against none. Across 135 candidate teams the new metric correlates
0.96 with simulated points and picks the actual best team; `caracs_sum` alone
correlates 0.85 and picks the 9th best.

**Equipment is part of `caracs`.** The internal docs claimed the opposite and
the info panel repeated it. Moving gear between girls moves their `caracs_sum`
with it, and the same six-item set can be worth ~23% more on one girl than on
another (mythic resonance bonus). Building while the sitting team still wears
the gear therefore ranks that team for its items: hit **Unequip All** first.
The panel says so now.

**Edit-team workflow.** The buttons are one numbered column -- 1 Unequip All,
2a Current Best, 2b Possible Best, 2c Assign first 7, 3 Stuff Team. "Stuff
Team" used to exist only on the team-list page, which was reachable only by
leaving the edit page, and "Assign first 7" ended by clicking the game's
Validate button, which saves *and* navigates back -- so the flow was over
before the girls could be stuffed. Assign now sends the same request Validate
sends and stays on the page. The buttons sit in a flex column with identical
boxes so no label length can make them overlap, and the summary panel folds
away with a click on its header (remembered, because step 1 reloads the page).

Enhancement for #1679.

### v8.6.1 - Auto-Mystery is its own pipeline block

Auto-Mystery now appears in **Block Order** and can be prioritised like every
other feature. It used to run as a tail call inside the Sultry Mysteries event
parsing, which had two consequences: it was invisible to the reorder UI, and
every tick that re-parsed the event page started another click chain of its
own -- squares were opened in parallel while an open request was still in
flight, and *Generate new grid* could fire several times in a row.

The new `handleSultryMysteries` block navigates to the event page itself, so
the event no longer has to be marked "due" for the whole time the key-check
timer sits expired. Behaviour of the grid run is unchanged.

The "What's New" popup is active for this release and introduces Auto-Mystery
(off by default, no settings are reset).

### v8.6.0 - Auto-Mystery: automated Sultry Mysteries grid

New **Auto-Mystery** switch next to *Refresh Shop*. Enabling it opens a
reward-selection popup (the same one Path of Valor/Glory use for their
collectables) listing the eight reward types a grid square can hide:
Kobans, Gems, Fists, Kisses, Orbs, Items, Coins and Keys.

The script opens grid squares with the keys it has, in a checkerboard
pattern so the first wave spreads across the whole board:

```
X O X O X O        squares  1  3  5
O X O X O X                 8 10 12
X O X O X O                13 15 17
O X O X O X                20 22 24
X O X O X O                25 27 29
```

That is exactly 15 squares -- the game's threshold for *Generate new grid*.
The remaining squares follow in ascending order when a selected reward is
still hidden, so the grid is regenerated only once **both** conditions
hold: at least 15 squares open, and every selected reward type fully
revealed. Selecting nothing means the grid is regenerated as soon as 15
squares are open.

- Keys won from the grid itself are spent immediately, within the same
  pipeline pass.
- When the keys run out the automation parks for an hour before looking
  again -- keys only drop from the last Daily Goals chest and from
  villains, and the script should not sprint off the moment a single key
  appears. The next check is shown in the info panel as *Auto-Mystery*.
- Keys are never bought with kobans. Clicking a locked square with zero
  keys makes the game open its key purchase popup, so the automation only
  ever clicks with keys in hand.
- Reward counts per type are read from the live grid rather than
  hard-coded, so a regenerated board with a different composition is
  handled correctly.

### v8.5.5 - Selector and gating fixes found by live-testing against the game

Each fix below was reproduced against the running game before and after the
change, not just unit-tested. Two further suspicions were investigated and
dropped as measurement errors -- `optimizeEquipmentSlots` and the `id_girl`
global both work; they had been measured on the wrong page state.

- **Shop:** `isTimeToCheckShop()` only knew about the market's *readers*
  (`updateMarket`, `autoEquipBoosters`), never the *buyer*. With only
  `autoBuyBoosters` enabled the `handleShop` pipeline block never started,
  so the store contents were never cached and no booster was ever bought.
  Buying now triggers the market visit as well, gated on a non-empty
  booster filter so an emptied filter still means "buy nothing".
- **League:** the game dropped `#leagues-tabs` and `#leagues_middle`, so
  the script header (Hide beaten opponents, power-calc controls) and the
  opponent-parsing popup were injected into nothing and never appeared.
  Both are re-anchored to `#leagues .league_content` / `#leagues`. The
  guard against double injection and against the HH-OCD script's own
  button is unchanged.
- **Market:** `doShopping()` reported `Could not parse store content.` on
  every page load until the shop had been visited once -- the check sat
  inside a branch that had already established the value was `undefined`,
  so it always fired. "Not cached yet" is a normal state and is no longer
  logged; the JSON check moved to where a stored value is actually read,
  where a genuinely corrupt value still surfaces as an error.
- **Bundles:** the expiry timer was scraped through `.period_deal`, which
  is a tab and not an ancestor of the timer, so the scrape always failed
  and fell back to `maxCollectionDelay`. It now reads the visible content
  container. Timers longer than 24h are still capped -- that cap is
  intentional so the next free-bundle check is not deferred for days --
  but the cap is no longer reported as a read error.
- **Seasonal:** `goAndCollectFreeCard()` read `mega_event_data.cards`
  before checking which page it was on. Off the Seasonal page that global
  does not exist, so it logged `HH var not found` and skipped the
  "already collected" shortcut, navigating to the event needlessly. The
  page check now runs first.
- **Sultry Mysteries:** the event's remaining time was scraped from a DOM
  timer that only exists on the shop tab, while `parse()` runs with the
  grid tab active. `convertTimeToInt('')` then returned a random 15-17
  minutes, so `seconds_before_end` was wrong on every poll. It now reads
  `sm_event_data.seconds_until_event_end`, falling back to the DOM scrape
  and then to one hour, with the timer and the event list entry fed from
  the same resolved value.
- **Season:** when `autoSeasonBoostedOnly` is on and no booster is
  equipped, the `handleSeason` fallback could not tell that reason apart
  from "not enough energy" and applied its generic 15-17 minute wait.
  Observed in a real run: the fight was deferred by 16m31s while
  auto-equip put four boosters on under two minutes later. That case now
  retries after 60-120s, guarded on `autoEquipBoosters` being enabled so
  the short retry does not become pointless polling when no booster can
  ever arrive.

### v8.5.4 - "First/last troll with girl" no longer sticks on a finished troll

- With the troll target set to "First troll with girl" or "Last troll with
  girl", the bot could keep fighting a troll whose girls you had already
  finished, and Love Raids never got their turn. The list of which trolls still
  have girls was built once and kept for the whole browser session, so girls you
  completed afterwards were not taken into account. That list is now rebuilt from
  your current harem, so a finished troll is dropped and the bot moves on.

### v8.5.3 - Boss Bang runs all fights, collects rewards, and stays off when disabled

- When the bot entered the Boss Bang battle screen, another due timer could
  take over between fights and navigate away, so the battle screen vanished
  and the bot never came back to finish the run. The bot now holds the Boss
  Bang screens for the whole sequence and lets the game return to the event
  page after each fight, ending only once the event is completed.
- Boss Bang no longer starts a fight while the script is disabled. Opening the
  Boss Bang event page kicked off a fight from a page-display handler that did
  not check whether automation was on; that handler was removed, so the fight
  only runs through the normal (gated) automation.
- Boss Bang now collects the tiered milestone rewards from the event's progress
  bar. Boss Bang has three phases -- team build, fight, rewards -- and the
  rewards unlock once the boss is defeated, so reward collection runs as its own
  phase, independent of the fight setting and the fight cooldown. Rewards are
  collected with a plain button click like every other reward, then the bot
  returns home.

### v8.5.2 - Main and side quest no longer switch themselves off at the newest quest

- When you had reached the newest available main quest, the bot could
  navigate onto that final quest screen, fail to find a proceed button,
  and switch both the main-quest and side-quest auto-settings off - even
  right after you re-enabled them. This is the same self-disable that was
  addressed once before; it returned as soon as the game added quests
  beyond the last quest id the script knew about.
- The bot now recognizes when you are at or beyond the newest known quest
  and waits for new content instead of treating that screen as an error,
  so both auto-settings stay on. Other games already behaved this way.

### v8.5.1 - Team builder no longer counts the labyrinth Role blessing as a league blessing

- The game keeps two blessing sets per girl: `pvp_v3` (the two weekly
  league blessings) and `pvp_v4` (the same plus the weekly Role blessing,
  which only applies in the Love Labyrinth). The blessing helpers used to
  prefer `pvp_v4`, so every girl carrying only the Role blessing counted
  as blessed for league team building — inflating the "blessed" leader
  tiebreak, the blessed-girl counts in the info panel / mythic audit, and
  feeding a phantom percent group into the blessing detection.
- `BlessingService` now takes an explicit context: league lookups read
  `pvp_v3` only, labyrinth lookups read `pvp_v4` only, with no fallback
  across the two. The team builder always uses the league context.
- The game flags are mapped to speaking names: `can_be_blessed` →
  `can_be_blessed_league`, `can_be_blessed_pvp4` →
  `can_be_blessed_labyrinth`. An explicit `false` from the game is now
  respected instead of being overridden by the other set's data.
- Verified against anonymized account dumps (fixtures) and a live dump:
  the `pvp_v3`↔`pvp_v4` delta is exactly the weekly Role blessing.
  Detected league blessings and the built teams stay identical in the
  fixture weeks; only the blessed counts and diagnostics become accurate.

### v8.5.0 - Season focus: choose between all fights, event girl only, or girl + skin

- The Season switch "Ignore if no event girls" is now a three-way "Season
  focus" selector (issue #1793): "All fights" (no restriction), "Event girl"
  (only fight while the girl's shards are incomplete) and "Girl + skin"
  (fight while the girl or her skin can still be won).
- "Event girl" is the new mode: opponents whose girl reward is already fully
  owned (i.e. only her skin is left to win) are skipped. Skin detection uses
  the love-raid data parsed from the raids screen; when no raid data is
  available the reward is treated as a girl, so fights never get stuck on
  stale data.
- Existing settings are migrated automatically: enabled becomes "Girl +
  skin" (the previous behaviour), disabled becomes "All fights".
- New "MT hard" switch next to Max Tier: when enabled, Max Tier is a hard
  limit — no season fight past it regardless of the Season focus, and the
  focus filter applies to every fight below it. When disabled (default,
  previous behaviour) fights run unfiltered while climbing below Max Tier
  and a girl focus keeps fighting past Max Tier while wanted girl rewards
  are available.

### v8.4.0 - Penta Drill delay is now user-configurable ("PD Delay")

- New "PD Delay" field in the main menu (left column, under "Show tooltips"):
  the delay in seconds between Penta Drill actions — going to the opponent
  page, starting the fight and returning to the arena after the fight.
- Increase this if you see blank screens in Penta Drill on a slow connection
  (previously the delays were fixed and could only be changed by a release).
- Minimum 3 seconds, maximum 20 seconds, default 6 (matches the previous
  behaviour). The actual wait adds a random variance: a value between X and
  X+3 seconds is used, as before.
- The delay can also end early: as soon as the next page has finished
  loading, the script continues — so on fast connections the effective wait
  is often shorter than the configured value.

### v8.3.0 - Auto-equip mythic boosters into free mythic slots

- New "Mythic Slot" text field under Auto-Equip (issue #1781), styled like the
  normal Slot Config: enter a priority list of up to 5 mythic booster codes
  separated by `;` (e.g. `MB1;MB2;MB5;MB8;MB12`, MB1 Sandalwood … MB12 Shiny
  Aura). The game offers 5 mythic slots with at most one equipped booster per
  kind — every listed booster you own that is not equipped yet is placed into
  a free slot, in list order. Empty field = off (unchanged behaviour).
- Equipped mythic boosters are never replaced and nothing is bought — the
  script only equips what you already own (purchasing stays with the Auto-Buy
  filter).
- The Sandalwood auto-equip (+Event / +Mythic / +Raid Sandalwood) keeps
  control of MB1: while active, MB1 on the list is left to the Sandalwood
  logic and one mythic slot is kept free for it — the other listed boosters
  are still equipped alongside. Sandalwood behaviour is unchanged.
- Free mythic slots are re-checked promptly (within a few minutes) even when
  your normal boosters still have hours to run, so a wanted mythic booster
  gets equipped soon instead of waiting for the normal boosters to expire.
- Some differently named boosters grant the same in-game bonus and cannot be
  equipped together; the game refuses those with a conflict popup. The rest of
  the list is still equipped, the page reloads once to clear the popup (it
  cannot be closed programmatically) and the conflicting booster is remembered
  as blocked until the equipped mythic boosters change -- then it is re-tried
  automatically, without popping the conflict window every few minutes.
- The script now notices in real time when a mythic booster runs out of
  charges: fights burn the tracked counters (league/season/pantheon/troll/
  team-battle/Place-of-Power, matching each booster's kind), so a freed
  mythic slot -- and a booster that was waiting on a bonus conflict -- is
  picked up right away instead of waiting for the next market visit. As a
  safety net, while a booster waits on a conflict the auto-equip check runs
  at least hourly.

### v8.2.0 - Reward-ad auto-clicker, new pvp-arena battle page, pachinko display fix

- New "Auto reward ads" option (issue #1746, off by default). When enabled,
  the script clicks the Home-page reward ads for you: it presses "Try it now",
  closes the advertising tab that opens after a few seconds, confirms the
  reward with the game's OK button and reloads the page so the next ad can
  appear. It works through every available reward ad, one after the other.
- Ad blockers must be disabled for the ads to appear, and the browser should
  allow pop-ups for the game site. The feature never retries in a tight loop:
  if the ad tab cannot open, the confirm button never shows, or no ad is
  present, it simply logs the reason and waits for the next check window.
- **Season fights work again on the game's new battle page.** The game moved
  season/PvP fights to a new `pvp-arena` page, which the script did not
  recognize -- after a fight nothing was skipped or confirmed and the
  automation stalled on the result screen. The new page is now handled exactly
  like the old season battle page: the script takes over the result and
  returns to the Season arena.
- **No more stale pachinko page after a full auto-run** (issue #1799). After
  an auto-pachinko run finished, the pachinko page kept showing games as
  still playable even though the script had already played them (a refresh
  made them disappear -- a display-only desync, no missed play). The
  run-finished step now reloads the pachinko page once, the same way an F5
  would, so the page always matches what was actually played. Orb counting
  is unaffected.

### v8.1.7 - League no longer freezes on the result screen

- **League fights no longer freeze on the result panel.** After a single
  league fight the automation could get stuck on the fight-result screen
  instead of moving on to the next fight. It now hands the result screen
  over correctly and continues the session.

### v8.1.6 - Fights no longer interleave, import-cycle backbone broken

- Fight sessions stay together (issue #1796): the automation no longer hops
  to another activity between two fights of the same session. Previously,
  each single season/league/raid fight released its scheduler slot for one
  tick, and another module could grab it and navigate away (e.g. a full
  league-screen visit between every raid fight). A block now holds its slot
  until its own stop condition is reached -- energy exhausted, target
  rank/tier reached, or its cool-down timer armed.
- Six high-frequency import edges were untangled
  (config no longer imports feature modules, menu selects read shared
  constants from leaf files, cross-layer calls are injected at boot), which
  collapsed the frozen import-cycle baseline from 348 to 86. These cycles
  were the root cause of the historic boot crashes; every stage of this
  cleanup can only shrink the baseline, never grow it (see
  docs-internal/adr-002-import-cycle-reduction.md).

### v8.1.5 - Internal refactoring: typed globals, menu module split

- No functional changes. The game globals the script reads are now properly
  typed (so game API changes surface at compile time instead of at runtime),
  every explicit `any` is tracked by a lint ratchet that may only go down,
  and the 1000-line menu helper was split into seven focused modules without
  adding a single import cycle (baseline actually shrank 349 -> 348).

### v8.1.4 - Fix quest hanging on girl reward, missing survey permissions

- When a quest step awarded a girl, the reward popup stayed open and blocked
  the quest screen: the script kept clicking the proceed button underneath
  without ever advancing — and the stuck quest block starved the whole
  automation pipeline (no league/season/troll runs). Auto-quest now
  claims/closes an open reward popup first, then continues with the quest.
- The userscript header now grants `GM_xmlhttpRequest` and `GM_setClipboard`,
  which the survey feature's share/copy buttons need; without them both
  buttons would fail on the next survey activation. A new CI check keeps the
  grant list in sync with the GM APIs the code actually uses.
- Internal housekeeping: all `npm audit` findings in the build/test toolchain
  resolved and Dependabot enabled, dead Babel configuration removed, all
  ESLint errors fixed and a full blocking lint run added to CI, the bonus
  login script hardened (minimal `@match` list, security warning), and new
  tests for event girls, champions, league opponents and market shopping
  (coverage ratchet raised).

### v8.1.3 - Labyrinth: fill incomplete teams via auto-fill

- The labyrinth custom team builder now triggers the game's auto-fill
  whenever the team has fewer than 7 girls, before optimizing positions.
  Previously auto-fill only ran on a completely empty team, so a
  partially filled team (e.g. after wounded girls dropped out) could
  stay incomplete and the script got stuck retrying the team edit.
- Internal housekeeping: test coverage thresholds are now enforced,
  package metadata was corrected, build loaders moved to devDependencies,
  and dead minifier configuration was removed from the webpack config.

### v8.1.2 - Recover automatically when a page stalls on load
- If a game page opens but its data never finishes loading, the script now reloads that page automatically a few times to recover, instead of staying paused until you reload it by hand. A page that fails to load the scripts entirely still needs a manual reload.

### v8.1.1 - Fix inconsistent license metadata

- `package.json` claimed ISC and the userscript header claimed MIT, while the
  actual `LICENSE` file has been GPL-3.0 since 2020. Both now correctly
  declare GPL-3.0.

### v8.1.0 - Auto-clear temporary data on update

- Whenever the script updates to a new version, it now clears its
  temporary working data **once**, automatically (issue #1784). This is the
  same operation as the manual "Delete Temp Storage" button: your settings and
  preferences are fully preserved — only the internal timing/rotation state and
  caches are reset, so the script rebuilds them fresh on the new version. This
  avoids the post-update rotation loops that some updates could trigger (as seen
  with v8.0.0), without anyone having to press the button by hand.

### v8.0.0 - Major release: stability overhaul and smarter automation

This is the first public release since **v7.29.19**. It bundles a large
internal refactoring together with a long run of feature and stability work.
Everything you already use keeps working: **no settings are reset and no
features were removed** — the focus was making the script far more stable,
with a few areas made noticeably smarter.

#### Highlights since v7.29.19

- **Complete internal refactoring of the script.** Large parts of the codebase
  were rebuilt for long-term stability:
  - Strict **TypeScript** type-checking across the whole codebase (compiles
    with zero type errors)
  - **ESLint** integrated into the dev workflow to catch problems early
  - Automated **test suite** expanded to 1000+ tests, run on every build
  - Old **dependency cycles** (the import-loop tangle behind many crashes)
    broken up
  - **Centralized navigation** and an **AJAX-mutex** to prevent race conditions
  - A new **block-based run pipeline** so each task finishes its turn instead
    of ping-ponging
- **Much more stable.** The refactoring drained whole clusters of bugs: the
  Place of Power / league / quest navigation loops, recurring "Access
  forbidden" errors, and "script got stuck" situations after sleep or a
  backgrounded tab.
- **Smarter team building.** League and Edit Team selection were rebuilt to be
  blessing-, trait-, synergy- and leader-aware ("Current Best" / "Possible
  Best"), instead of just summing raw stats.
- **Better equipment handling.** Optimized slot-by-slot "Stuff Team" selection,
  Auto-Equip for legendary boosters, and Sandalwood proactive re-equip with a
  configurable shard threshold.
- **More control over fights.** Troll, Event and Raid are now three independent
  clusters, plus a "+Raid Stars" grade filter and a "+Girl Skins" option — fight
  only for the girls you actually care about.
- **Quality of life.** Reorderable function blocks (Block Order menu), Season
  Max Tier, a more responsive menu, a longer debug log, and new inspector /
  network-sniffer helper scripts for filing better bug reports.

#### Fixed

- **League "stay in target" cutoff follows the game's new promotion rule.**
  Kinkoid changed promotion (March 2026) so a player is promoted if they finish
  in the **higher** of the top 15% of the bracket **or** the top 20. The script
  hard-coded "top 20", which is correct for the usual ~100-player brackets but
  too cautious in larger ones. The cutoff is now derived from the bracket size,
  so "stay in target" stops at the right rank for any bracket. (Behaviour is
  unchanged for ~100-player brackets, where the rule still resolves to top 20.)

For the full, blow-by-blow history see the **v7.30.0 – v7.37.x** entries below.

### v7.37.12 - Champions no longer auto-disable after the script idles

#### Fixed

- **Champions stop auto-disabling on their own.** A long stretch where the script was not actively running (a backgrounded or frozen browser tab, the computer asleep, or a manual mouse pause) was wrongly counted as the champion run "making no progress". After enough of those false counts the champion handler disabled itself, showing "ERROR - re-activate" with a no-progress-timeout note. The progress check now ignores idle time and only counts time the script was actually working, so healthy runs survive long idle periods. The same fix protects other multi-step handlers (e.g. Places of Power).

### v7.37.11 - Startup no longer hangs on the non-game frame

#### Fixed

- **Startup hang fixed.** The script no longer gets stuck retrying for the game's player data in the page's non-game frame (the bare "/" wrapper), which could look like a freeze. It now skips that frame and runs only where the game actually loads.

#### Changed

- **Startup diagnostics.** The debug log now records the page and wait time while loading, and logs once when the game data has loaded successfully, to help track down startup issues.

### v7.37.10 - Stat upgrades no longer freeze the script

#### Fixed

- **Auto stat upgrades** no longer get stuck in an endless loop (for example after an account level-up) when a stat purchase does not register. The script now stops the retry loop instead of freezing, and logs details to help pin down the cause.

### v7.37.9 - Mouse pause and Pachinko cancel fixes

#### Fixed

- **Mouse pause** is now respected right after you manually open a page. Activity from just before the navigation carries over, and a short pause after each page load stops the bot from immediately navigating away from the page you just opened.
- **Mouse pause** now also writes a debug-log line while it holds automation, so you can confirm it is working.
- **Pachinko** no longer leaves the script frozen after you cancel a multi-orb run. Cancelling now resumes normal automation instead of stopping it until you reload the page.

### v7.37.8 - Main/side quest no longer self-disable at the latest quest

#### Fixed

- **Main and side quest** auto-settings no longer switch themselves off when you reach the newest available main quest. The bot now recognizes the latest quest and waits for new content instead of treating its screen as an error.

### v7.37.7 - Champions stop looping on finished event girls

#### Fixed

- **Champions** no longer get stuck re-opening the champions map every few seconds when a tracked event girl is no longer available on a champion. The bot now schedules the normal cooldown instead of rechecking on a loop.

### v7.37.6 - Labyrinth claims the marked relic

#### Fixed

- **Labyrinth** now claims the relic card it marks with the green arrow. Previously it could claim a different card than the one it highlighted.

### v7.37.5 - Season no longer stops early

#### Fixed

- **Season** could stop after the first few fights and arm a ~30 minute timer even though more fights were still available, so it looked like only one fight ran. The auto-fighter now keeps going through your remaining Season energy as intended.

### v7.37.4 - longer debug log

#### Changed

- The debug log now keeps up to 5000 entries (was 500), so a Save Debug capture covers a much longer run for troubleshooting.

### v7.37.3 - timing tweaks

#### Changed

- **Penta Drill** now waits longer after starting a fight, avoiding the occasional blank screen when the next step was clicked before the server had responded.
- **Stuff Team** paces the equipment clicks more slowly (about half a second between clicks) for steadier, more human-like equipping.
- **Auto-equip boosters** re-check on a tighter randomized schedule (15-45 minutes) instead of up to 2 hours.

### v7.37.2 - Pornstar Harem boss mapping fix

#### Fixed

- **Caty Campbell (Pornstar Harem world 27)** is now recognised by the troll fighter. Her world had no ID mapping and resolved to the wrong opponent.

### v7.37.1 - new Pornstar Harem boss

#### Added

- **New boss "Marie McCray"** added to Pornstar Harem (world 28), including her three reward girls so the troll fighter recognises and tracks them.

### v7.37.0 - block-based pipeline + block reordering

#### Added

- **Block Order menu.** A new "Block Order" button opens a popup where you reorder the script's functions by drag or with up/down arrows. A couple of infrastructure blocks are fixed in place and shown greyed out; "Restore default" puts everything back. Your order is saved and survives reloads and sessions.
- **Pipeline Diagnostics toggle** (menu, off by default) that enables extra per-step logging for bug reports. The basic pipeline trace is always logged.

#### Changed

- **Reworked the run loop into a block-based pipeline with reload-safe run state.** Functions that share a timer (e.g. Season fight/collect, or Place of Power vs Club Champion) no longer ping-pong back and forth without getting work done: a block now holds its turn from start to finish and then hands over.

#### Fixed

- Long-running tasks (a full Place of Power run, a large Champion team build) are no longer cut off partway through.

### v7.36.0 - codebase review & hardening pass (interim milestone)

#### Changed

- **Internal review and hardening across the whole script, with no visible change to day-to-day behaviour.** The action scheduler and the high-risk modules were reviewed and consolidated, and the entire codebase now compiles under strict type-checking. This is an interim checkpoint ahead of the upcoming scheduling rework.

#### Fixed

- The battle-animation auto-skip no longer throws an error when the skip button is not present on the page.

#### Removed

- Dropped an unused, dead test toolchain (no user impact).

### v7.35.62 - pachinko orb over-consumption fix

#### Fixed

- **Auto-pachinko no longer spends more orbs than requested.** On fast runs the on-screen orb counter could lag behind the server, so the routine kept pulling after it had already reached the requested number and used up extra orbs. The stop count now follows the server's reported orb total, so a run of N stops exactly at N.

#### Changed

- The pachinko log now records the start of a run (selected type, target, available) and a clear finish line with the number of orbs spent, making runs easier to review afterwards.

### v7.35.59 - raid girl skin endless-fight fix

#### Fixed

- **An already-won raid girl no longer traps the bot in an endless troll fight.** After a raid girl reached 100 shards, the post-fight reward was not being read on the battle-result page, so the script never noticed she was finished and kept fighting the same raid troll. The reward popup is now parsed again before the next fight, so the raid selector clears as soon as the girl is complete.
### v7.35.58 - loop-module review (Quest, Contest, Daily Goals, Champion, Place of Power)

#### Fixed

- A locked Place of Power no longer traps the bot in an endless "navigating to powerplace" cycle. When a spot cannot be entered, the bot now records it after the second attempt and moves on instead of retrying every tick. This also removes one of the access-forbidden triggers at its root, since the rapid retry loop was part of what provoked the server.
- A quest step that requires an outfit change no longer spins forever on an unrecognised state. Auto-quest now bails out cleanly and asks you to proceed that screen manually, the same way it already handles other quest steps it cannot complete on its own.
- Multi-tier contest finishes collect their rewards across consecutive ticks instead of doing a full page reload after every single reward.
- Daily-goals detection no longer wipes its own cache when the bot passes through the missions or contests pages. Previously the cached goal list was cleared on those pages, so the pantheon daily-goal booster override could report "no active goal" between two daily-goals visits. The override now fires reliably.

#### Changed

- Internal hardening with no visible behaviour change: number-coercion on the champion auto-team configuration values, defensive error handling in the daily-goals collector, and removal of a small amount of dead code.

### v7.35.57 - StorageHelper review, league timer refresh, expired-event loop fix

#### Fixed

- The league info row in the pInfo overlay refreshes its timer even when the bot cannot fight right now (no challenge tokens, no booster equipped). Earlier versions left the row stuck on "No timer" until the next successful league battle wrote a fresh timer.
- The script no longer reload-loops to an event tab the game has already closed. A registry entry whose game-side end is in the past is now dropped from storage before the trigger fires, so a stale entry left over from a long-running browser tab cannot drive the bot into a permanent /event.html reload cycle.
- A few rare crash paths in the storage layer are no longer fatal:
  - setStoredValue tolerates non-Error throws that previously killed an AutoLoop tick.
  - The kobanUsing master-switch lookup no longer recurses, so a registry typo cannot produce a stack overflow inside every storage read.
  - The storage-quota cleanup no longer writes while it cleans, removing the amplifier when a non-log temp value (e.g. a large HaremSize) hits the quota.

#### Changed

- The 33 AutoLoop pipeline handlers now run in a new user-facing priority sequence: salary first, then shop / boosters / harem-size / missions, the resource collectors, daily goals, champion ticket, place of power, club champion / champion / love raid / troll battle, boss bang, league / season / quest, pantheon, penta drill, labyrinth, generic battle, go-home. Pure data move -- handler behaviour itself is unchanged.
- The settings-storage UI helper file was reorganised internally (lint baseline cleared, edge cases tightened around setting defaults and per-tab toggle, prefix-migration kept dormant but documented). No user-visible behaviour change beyond the points above.
- A long-standing typo in the page-detection storage key (`Setting_unkownPagesList` → `Setting_unknownPagesList`) is corrected. The key only carried diagnostic data, so the rename starts the new key fresh on the next reload.

### v7.35.55 - AutoLoop refactor and league/booster hotfixes

#### Fixed

- League auto-fight chains through all available tokens again. A recent game change had caused the bot to idle for the full token-refresh window after spending only part of the available tokens.
- Auto-equip boosters no longer waits on a redundant market visit after a successful equip; the freshness stamp on the booster status is updated as soon as the equip AJAX completes.
- Quest battles triggered from handleQuest are now properly awaited, removing a small race window between the battle AJAX and the next loop tick.

#### Changed

- AutoLoop internal cleanups: dead module-level busy state and unused ctx.eventParsed field removed, scheduler pipeline only runs on truly idle ticks, ESLint baseline on the AutoLoop core files cleared.

### v7.35.54 - PageHelper review and league timer fix

- **The league info popup shows the timer again.** After a league fight, the popup info row reads the actual remaining time instead of "No timer", the debug panel can reset it, and the AutoLoop no longer re-fires every tick when challenge energy is just above the threshold.
- **Transient missing-DOM states no longer disable the script.** A tab redraw or a slow first paint that briefly drops the game root element used to silently set master and autoLoop to false; the script now tolerates the gap and retries on the next tick.
- **Pop-tab detection is hardened against future game updates** that might ship an empty pop list array or 0-based pop indices, both of which would have produced wrong page IDs.
- Internal: PageHelper was refactored across the five review axes -- pure-read semantics, decoupled from the Place-of-Power module, Activities sub-tab resolution moved to a small data table, ~125 circular dependencies removed. No user-facing behaviour change beyond the items above.

### v7.35.53 - More robust page navigation and reload handling

- **Same race protection as the v7.35.48 PoP fix, now applied across the script.** Direct `location.reload()` and direct URL changes scattered across League battles, Penta Drill battles, Champion ticket purchase, Season opponent refresh + fight, Missions gift refresh, Harem girl popup, Team module equip / unequip, the debug-menu reload buttons, the settings-import path, and the Forbidden-detection backoff now all wait for in-flight game requests to finish before changing the page.
- **Practical effect.** Large accounts and slow connections should hit the rare "Access forbidden" page noticeably less often during automated runs, because the same anti-burst protection that already shields PoP and the post-mutex modules now shields the rest of the navigation flow too.
- Internal: the page-navigation service was rewritten to a smaller, more predictable shape (centralised reload/href helpers, no recursive special-cases, decoupled from the quest module). No user-facing behaviour change there beyond the protection above.

### v7.35.52 - Compatibility fixes for game API changes

- **Background.** Kinkoid recently changed the shape of two game API values that the script reads from the page (the homepage event banners and the girl roster object). Without the script update the script logged TypeError exceptions on every AutoLoop tick.
- **Auto Troll girl priority restored.** The "fight the troll that drops a missing girl" priority quietly fell back to a default troll picker because the new girl roster shape made the lookup throw. The lookup is back, troll-with-girls priority works again on the new API.
- **Quieter console.** The event-banner timer redraw on the home page now skips silently when the banner element is not in the DOM, instead of throwing on every tick. The timer was cosmetic only; no functionality changes.

### v7.35.51 - Internal cleanup, no behaviour change

- Removed the v7.35.50 marker scaffolding around the Champion and Troll race-protection changes now that those modules have been confirmed stable in the wild. Boss Bang keeps its scaffolding for the next time the event is active.

### v7.35.50 - PoP claim race protection extended to Boss Bang, Troll, Champion

- **Same race protection as v7.35.48 PoP fix, now applied to Boss Bang, Troll, and Champion.** Each state-changing action in these modules now serialises through a single mutex and waits for the server to commit before triggering the next request. No behaviour change on small accounts; on large accounts these modules should now also avoid the rare "Access forbidden" page during long auto-collect or auto-fight runs. Applied pro-actively along the lines of the same architectural decision behind v7.35.48.

### v7.35.49 - Troll mapping rechecked and fixed

- **Auto Troll mapping rechecked and fixed.** The world-to-troll mapping has been reviewed end to end and aligned with the current in-game adventure layout for world 22 (Arthur, side), world 23 (Venam Kharney, side) and world 24 (Daddy, main). Last quest id raised to the end of world 24.

### v7.35.48 - PoP "Access forbidden" fix during auto-collect

- **Place of Power auto-collect no longer trips into "Access forbidden".** When the script collected several PoP rewards in quick succession, the game's anti-burst protection sometimes blocked the rest of the phase with a Forbidden page. The script now waits for the game to fully finish each claim before moving on, so the auto-collect run completes cleanly.
- **Most visible on large accounts** (2000+ girls), where each game request takes longer and parallel bursts have more time to overlap. Large rosters amplify the problem, but they are not the cause -- the same race could trigger on smaller accounts under unfavourable timing (slow connection, Firefox Private Browsing). Both cases are now covered.
- **Faster reaction on Forbidden.** When the game replies to a request with Forbidden, the script now picks a longer cool-down on the next reload, instead of waiting for an actual Forbidden page to appear.
- The HHAuto menu and the page UI keep updating during the new short waits between claims, so the script stays controllable.
- First applied to Place of Power. Boss Bang, Champion and Troll claim paths follow in a separate update.

### v7.35.47 - League fights continue while troll waits for combativity

- **League runs even when troll energy is empty.** The v7.35.45 fix made everything but two pipeline handlers run during a troll wait, but it kept blocking league as well. League uses a separate energy pool (challenge tokens) that has nothing to do with troll combativity, so blocking it produced the same "league not working" symptom users reported. The wait flag now suppresses only the event-page navigation, which is the actual ping-pong driver.

### v7.35.46 - World 24 Daddy fight typo fix

- **Daddy boss now resolves to the correct troll on world 24.** A typo in the world-to-troll mapping table sent the bot to Arthur (id 20) instead of Daddy (id 22) when fighting on world 24. The mapping is corrected so Auto Troll, the "first/last troll with girl" picker and the troll dropdown resolve world 24 to Daddy again.

### v7.35.45 - Bot keeps moving while waiting for combativity

- **League, Season, Quest, Champion and friends keep running.** When the troll path was waiting for an energy refill (Plus Event / Plus Mythic / Plus Raid Stars / Plus Raid pending with power=0), the bot froze on the troll loop and skipped every other handler. The wait flag now only suppresses the two pipeline navigations that originally caused the ping-pong loop (event page, leagues page) and leaves classic AutoLoop handlers alone.

### v7.35.44 - Path of Valor / Path of Glory toggles stay on

- **PoV and PoG collect settings persist.** Enabling Auto-collect for Path of Valor or Path of Glory no longer flips back off automatically between event waves. The home-page banner check that drove the reset is gone; the collect logic on the actual event page already handles availability on its own.

### v7.35.43 - No more ping-pong loop when combativity is empty

- **Auto Troll waits instead of bouncing.** When a battle path is active (Auto Troll, Plus Event, Plus Mythic, Plus Raid Stars or Plus Raid) and the only thing missing is combativity, the bot now sits on the troll path until energy refills. Before it kept bouncing between event.html and leagues.html every few seconds.
- **League cool-down survives a page reload.** Pipeline cool-downs (60 s for League, etc.) are now persisted; before they were per-tab-session and reset on every navigation, which let League fire repeatedly within seconds.

### v7.35.42 - Daddy boss recognised on world 24

- **Daddy is the correct opponent again.** The bot now picks Daddy on Hentai Heroes world 24 instead of falling back to Dark Lord, Arthur, or Jackson's Crew. The world-to-troll mapping was off by two and dropped into an "unknown troll" branch.
- **First / Last troll with girls now reaches Daddy.** The girls list for Daddy was missing, so the picker stopped at Darth Excitor. Daddy's three reward girls (Viola Physique, Sergent Agatha, Ish) are recognised.
- **Side adventure world 23 maps to Venam Kharney.** Auto Troll selecting Venam now resolves to the right side troll instead of returning the previous boss.

### v7.35.41 - Best of three team candidates

- **Picker compares up to three candidate teams.** Team built from blessing 1 carriers, team built from blessing 2 carriers, and a default team from the full eligible pool are all built in parallel. The candidate with the highest mode-aware caracs_sum across its 7 slots wins. Tie-break order: blessing 1 > blessing 2 > default.
- **Player class no longer biases the leader pick.** The own-class vs cross-class tiebreaker is gone. Leader uses 7 sort keys (Mythic, Tier-5, element-pair match, trait match, blessed, caracs_sum, Element-Coeff).
- **Leader is chosen from the full eligible pool.** A Mythic Shield outside the active blessing pool now wins over a weaker non-Shield Mythic inside it. When no Shield Mythic matches the team trait, a Shield Mythic without trait match still leads ahead of Stun, Execute or Reflect Mythics.
- **Mono-element shortcut removed.** Cluster selection follows the trait hierarchy eyes > hair > zodiac > position uniformly across all pools.
- **Info panel cleaner.** Class line and the redundant "Team Selection Info" header are gone. Pool labels read in plain language ("Best team built from girls carrying blessing 1", "Best team from the full eligible pool", etc).

### v7.35.40 - Best Possible mode now actually uses projected stats

- **Mode 2 sorts by projected stats again.** The Pos 2-7 fill, the leader rule's caracs_sum tiebreaker and the emergency fallback now read from the mode-aware score map (current carac sum in Mode 1, projected to level 750 + max grades in Mode 2) instead of always using raw current stats. Under-developed mythics are picked into the team in Mode 2 where Mode 1 still picks today's strongest girls.
- **No effect when the pool is fully developed.** When all eligible girls are at level 750 with max grades, both modes still produce the same team (same input, same output). The "modes identical" hint stays accurate.

### v7.35.39 - Team builder rewritten around the spec

- **Strict pool layering.** When two blessings are active, the builder tries the bless1+bless2 carriers first. If that pool cannot fill seven slots, it falls through to bless1-only, then to unblessed, then to an emergency fallback. With one active blessing it skips straight to bless1-only. Without active blessings it picks from the eligible pool. No more silent reroutes through legacy trait-cluster heuristics.
- **Spec-driven leader pick.** Position 1 is decided by an eight-key sort: Mythic before Legendary, Tier-5 priority Shield > Stun > Execute > Reflect, element-pair match to the team cluster, trait-value match (still ahead of own-class), blessed before unblessed, own-class before cross-class, then total carac sum, then element strength.
- **Spec-driven Pos 2-7.** Sub-groups are formed using the trait hierarchy eyes > hair > zodiac > position > element > rarity, with a mono-element shortcut when the pool is dominated by one element (stone-bless then keys on zodiac, hair-bless on eye color, etc). Slots 2-7 are filled from the strongest sub-group first, then the next-largest within the same cluster.
- **Fallback.** If the eligible pool drops below seven girls, the builder now ships an unshortened team (sorted by total carac sum) instead of giving up. The remaining slots stay empty.
- **AssignTopTeam button hardened.** The button is rendered before the info panel, in its own try-block, so a render error in the panel never strips the user-facing entry point.
- **Team info panel redesigned.** Shows which pool path was used, the active blessings the picker considered, and the fallback reason when the emergency path fired. EffectivePower, element-synergy multiplier and leader-bonus indicators are gone -- the spec does not score teams that way anymore.
- **Tighter info panel.** Leader sentence reads in plain language ("strongest blessed Mythic with the highest Tier-5 skill available"). The redundant carac-sum sentence under the cluster block is gone.
- **Top excluded only.** The mythic audit shows the three most relevant excluded girls inline instead of a scrollable list. The total counts stay so you can spot when the pool unexpectedly shrinks.

### v7.35.38 - Team builder rebuilt around the active blessings

The team picker now follows the blessings of the week. Same UI, same buttons -- the picks just match what the blessings are pushing. Quick walk-through of how it decides:

1. **Find this week's blessings.** Eye color, hair color, zodiac, favourite position, element, or rarity -- whatever the game has highlighted, the picker spots it from the girl data alone.

2. **Pick the strongest blessing first.** Higher bonus percent wins. If two are tied, the bigger candidate pool wins, with eyes / hair / zodiac / position preferred over element / rarity.

3. **Gather all blessed girls.** They form the team pool. The most common element among them is chosen so the team also stacks element synergy on top of the blessing.

4. **Stack a Tier-3 chain on top.** Inside the pool, girls who also share a secondary trait (for example all stones with the same zodiac) are preferred for the seven slots.

5. **Pool too small?** When fewer than seven blessed girls match, the remaining slots take unblessed girls of the same element so the team still scales with the blessing.

6. **Leader.** A Mythic Shield (light or stone) is preferred. Blessed and own-class girls go first, then the stronger element, then total power. Falls back to Legendary 5-star when no Mythic fits.

7. **No active blessings?** Falls back to the previous trait-based picker so unblessed weeks still produce sensible teams.

### v7.35.36 - Daily-goals/contests and side-quest loops

Two distinct loops on `/activities.html` and `/side-quests.html` are fixed.

- **Activities sub-tab detection no longer flips between tabs.** The four sub-tab branches (Contests, Missions, Daily Goals, PoP) used sequential `if`s without `else`. Stale or transitional `data-tab` markers in the DOM could make a later branch overwrite the correct value derived from the URL, so `?tab=contests` was sometimes reported as `daily_goals`. The block now uses `else if`, and the URL `tab` query param is the authoritative source. The DOM check is only used when `tab` is absent.
- **No more buy-ticket loop on `/side-quests.html`.** When no side quests remained, the script reloaded the same URL. The page id `side-quests` is not registered, so the next AutoLoop pass kept running handlers on the unrecognized page; `handleChampionTicket` would buy a ticket, the nested `buyTicket()` would reload, and the loop burned quest energy on champion tickets. The script now navigates to home instead. The existing 1-week side-quest timer still prevents the path from being re-entered.

### v7.35.35 - Forbidden race fix in PoP, BossBang, Champion

- **PoP claim path now waits up to 15s for the claim POST** before navigating, matching `gotoPage`. The previous 8s cap was too short for slow connections (Firefox Private Browsing has been observed taking 10-12s).
- **Wait result is now respected.** When the AJAX wait times out, the navigation is deferred and AutoLoop retries on the next tick instead of cancelling the open POST.
- **BossBang fight navigation** routed through the same AJAX-idle wait instead of writing `location.href` directly.
- **Champion auto-team-build and reorder reload** routed through the same AJAX-idle wait instead of `location.reload()`.
- **Shared timeout constants** so PageNavigation and individual modules cannot drift apart again.

### v7.35.34 - Trait-match priority and Mode 2 clarity

- **Slot fill prefers Legendary 5* with trait match** over Mythic without trait match in the cluster-first strategy. Empirical: keeping the Tier-3 chain pays off more than forcing Mythic-only fills.
- **Mode 2 info box puts ProjectedSum first.** Mode 2 = "if all girls were fully developed". The ProjectedSum is the relevant number; current MainSum is shown as a secondary line.
- **Mode 2 log line** also puts ProjSum first to match the info-box ordering.
- **Mode 1 unchanged** -- MainSum stays the headline, ProjectedSum is added as informational.

### v7.35.33 - Cross-class pool, blessing-trait priority, leader explanation

- **Cross-class girls now in the pool.** The own-class hard filter is gone; cross-class girls compete on score and synergy. This is a deliberate deviation from the "never build cross-class" advice in the Kinkoid forum's *Your Performance Handbook* and is based on top-50 league analysis.
- **Blessed trait clusters get priority** in the build phase.
- **Leader pick explained.** When position 1 is not a Mythic Shield, the info box and log state which fallback step was taken.
- **Variante C precedence.** Mythic Shield > Mythic Stun > Mythic Execute > Mythic Reflect > Legendary 5*. Within the same tier-5 priority, the higher mainCarac wins.
- **Audit shows cross-class status** instead of silently filtering.

### v7.35.32 - League team builder rebuild

- **EffectivePower formula extended.**
- **Best Possible** now correctly projects every eligible girl to the awakening cap.
- **Pool unchanged** for both modes: Mythic + Legendary 5* of the player's class.
- **Shield-first leader stays absolute.** If the slot fill consumed the only Shield mythic, it is swapped out as leader and the strongest legendary fills the freed slot.
- **Diagnostics in the log:** every team selection now writes a per-slot detail line and a summary with synergy, tier3, leader bonus, and pool snapshot.
- **Audit shows blessings.** The "Excluded mythics" list in the info box now annotates each entry with the active blessing percent.
- **Modes can still produce the same team** when all 7 top picks are at level 750 with max grades; the pool snapshot in the info box shows when that's the case.

### v7.35.31 - Event/league ping-pong loop with stale events

The script could bounce between the leagues page and the current event page every few seconds without making progress when an unfinished event still sat in the list with an expired refresh timestamp.

- **The right event gets refreshed.** The "is a refresh due" check and the actual parse step looked at different events, so a stale entry could keep firing the trigger forever while the script kept reparsing a different, still-fresh event. The parse step now picks the actually stale event, so the timestamp gets written and the trigger stops firing.
- **No more event/league bounce.** Once the stale entry is refreshed the parser stays quiet on its next tick, so the leagues page and the event page no longer alternate while time and energy are spent on navigation only.

### v7.35.30 - "Forbidden" backoff actually escalates now (Private Browsing follow-up)

Follow-up to v7.35.29 based on logs from Firefox Private Browsing where the same Forbidden kept reappearing every minute.

- **Backoff escalates correctly.** Previously the retry counter reset whenever the script briefly recovered between two Forbiddens, so every reload waited only ~60 seconds. The counter now treats Forbiddens within five minutes as the same streak, so the wait actually doubles to two, four, eight, sixteen minutes (cap thirty) until the streak ends.
- **Don't navigate away while AJAX is still busy.** If the in-flight AJAX wait times out, the script no longer changes the page. It releases the navigation lock and tries again on the next loop tick. Cancelling an in-flight game request was the original cause of the Forbidden response in the first place.
- **AJAX wait raised to 15 seconds.** The previous 8s cap was too tight for very slow connections (Firefox Private Browsing has been observed at 10-12s per response).
- **Less log noise.** The "navigation already in flight, ignoring" line is now throttled to at most once every five seconds.

### v7.35.29 - Fewer "Forbidden" errors (Place of Power, slow networks, after hibernation)

Three changes that together address the "Forbidden" reports still seen on top of v7.35.22, especially in Firefox Private Browsing and after the PC was suspended.

- **Place of Power claim:** the script now waits for the claim AJAX to finish before it changes pages. Previously, on slower connections the page change cancelled the open claim request, which the server then answered with Forbidden on the next call.
- **Cold-start delay:** when the script wakes up after a long pause (tab in background, hibernation, slow first paint), the very first navigation is delayed by a few extra seconds. This avoids the first call hitting the server before it has settled.
- **Smarter Forbidden retry:** once Forbidden is detected, each consecutive retry waits longer than the previous one (one minute, two, four, ... up to thirty), with random jitter. The counter resets as soon as the script is back to a healthy state. Manually closing the tab and opening a fresh one always resets it as well.

### v7.35.28 - Penta Drill: delays adjusted further

Delays between Penta Drill actions have been increased again to avoid blank screens caused by clicks landing before the server response.

---

### v7.35.27 - Fix: Bypass reserve now applies to +Raid and +Raid Stars

The Bypass reserve toggle was ignored for +Raid and +Raid Stars fights. Both modes always fought as soon as a raid girl was available, regardless of the energy threshold or the toggle state. The toggle now controls the threshold consistently: when OFF, the troll threshold applies to raid fights too; when ON, raid fights start as soon as energy is above zero.

The +Raid Stars tooltip and the Bypass reserve tooltip were updated to reflect the new behaviour.

### v7.35.26 - Fix: leagues and quest no longer ping-pong

The script no longer ping-pongs between the leagues page and the current quest page. The league module waits for the active task to finish before changing pages, so the loop can no longer form.

---

### v7.35.25 - Mythic coverage, slot order, and richer team info box

Algorithm refinements driven by community feedback.

**Slot order:** Positions 2-7 are now filled before the leader. The leader is picked from whatever is left in the pool, so a strong cluster girl can no longer be consumed by leader selection. Leader hierarchy stays the same: mythic, tier-5 priority Shield > Stun > Execute > Reflect, cluster membership and trait match as tiebreakers.

**Mythic coverage:** The slot fill evaluates two strategies (cluster-priority and mythic-priority) and keeps the variant with the higher Effective Power. Strong cross-cluster mythics now enter the team when including them beats the cluster-only Tier-3 chain. Weak cross-cluster mythics still cannot break a healthy chain. A leader swap step guarantees a mythic leader whenever any mythic exists in the player's class.

**Info box additions:**
- Mythic Audit lists every mythic in the player's class with status (leader, in slots 2-7, or excluded with reason).
- Class line shows the eligible pool size (own-class Mythic + Legendary 5*), the mythic count, and how many cross-class girls were skipped per class. Explains that league math rewards only the main class carac, so cross-class girls cannot win on the metric that counts.
- Main Sum (sum of the main class carac across the 7 picked girls) is shown next to Effective Power, with green/red deltas vs the previous click and vs the other mode.
- Yellow warning when the own-class pool drops below 7 girls (script falls back to the legacy DOM-based team selection without Tier-3 optimization).

**Logging:** The Team v2 log line now starts with the player class, the carac used as main stat (carac1/2/3), and the Main Sum, so the optimization target is directly visible in debug logs.

**Heads-up:** the game UI's Total Power reacts to equipment, the script's Effective Power does not. To compare the two on equal footing, unequip all girls first, then look at both numbers.

### v7.35.24 - Best Possible projects to the awakening cap

Best Possible mode now projects every girl to the level cap of 750 instead of your current player level. The previous behaviour was a leftover from before the awakening system existed and went unnoticed for a long time. Once top girls became awakened beyond the player level, Best Possible silently collapsed to the same picks as Current Best because the projection had no room left to grow. The mode now consistently answers what each girl would be worth at full awakening, independent of your level.

### v7.35.23 - Team leader fix and Best Possible / Current Best clarity

Two related fixes for the team selection.

**Leader pick now respects the tier-5 priority across the whole roster.**
The Shield > Stun > Execute > Reflect order now applies to all your Mythics, not only those whose element matches the chosen cluster. If you own a Shield Mythic and the best cluster is something else (e.g. eye color), the Shield Mythic still goes into slot 1. Slots 2-7 keep filling from the cluster so the Tier-3 trait bonus stays maximised.

The total team power may end up slightly lower than it would be with a higher-stat leader from the cluster. That is intentional: a Shield leader anchors a defensive skill that scales over the entire fight, which is more valuable than the few extra stat points a non-Shield leader would add.

**Info box restructured into two clear blocks.**
"Leader (Position 1)" and "Cluster (Positions 2-7)" are now separate sections, with a note explaining why the leader may be from a different element pair than the rest of the team.

**Best Possible vs Current Best now tells you when both produce the same team.**
If your top 7 girls are already at your level cap with full grades, both buttons mathematically pick the same team. The info box now says so plainly instead of looking like a silent bug.

---

### v7.35.22 - Fix: "Forbidden" errors and event/league loop

Two related fixes that address the wave of "Access forbidden" reports.

**What changed:**
- Page navigation is now serialised. The script no longer fires two page changes within the same tick, which was the actual cause of the Forbidden responses.
- The auto-loop pipeline aborts cleanly as soon as one of its handlers has triggered a navigation, so it doesn't queue up a second one before the first has happened.
- The event parsing handler now respects each event's own refresh window (e.g. Path of Attraction's six-hour refresh). It no longer pulls the script back to the event page on every single tick when there is nothing new to parse, which was producing a ping-pong loop with active leagues.
- The "What's New" popup is deactivated for this version.

---

### v7.35.21 - League team selection rebuilt

The "Current Best" and "Best Possible" buttons now pick teams using a wider community-knowledge base (Kinkoid forum performance and elements topics, HH Wiki, Tom-208 userscript, plus community input).

**Key changes:**
- Selection is driven by your main class stat alone (HC=carac1, Charm=carac2, KH=carac3) instead of the raw stat sum.
- Cross-class girls are filtered out -- they would always lose against own-class top tier in combat.
- Trait clusters are compared by effective power (main_sum * (1 + tier-3 bonus)). The cluster that maximises real combat power wins, not the one with the most matching traits.
- The leader (slot 1) is picked for tier-5 skill priority (Shield > Stun > Execute > Reflect), not for highest stats. A Shield leader anchors a defensive skill the whole team uses.
- The info box now shows readable trait names ("Blue", "Doggy") instead of internal codes ("00F", "2.png"), and tells you which class, which cluster, and which alternative clusters were compared.
- Stats are equipment-free (verified against the game data). The info box reminds you to hit "Stuff Team" after applying.

Two modes: **Current Best** uses today's stats, **Best Possible** projects each girl to your level cap with all grades applied.

---

### v7.35.20 - Team selection rewrite: blessing-aware top-7

The team selection algorithm has been completely rewritten. The previous version tried to find the best "trait group" (eye color, hair color, position, zodiac) and build a team around it. This often selected the wrong girls because it prioritized trait matching over raw power.

**New logic:**

1. Score all Mythic + Legendary (5-star) girls: base stats minus equipment, times blessing multiplier
2. Sort by score descending
3. Take the top 7
4. Tiebreaker at equal stats: prefer girls that form an element cluster (Tier-3 bonus)
5. Leader: highest-score Mythic, preferring the largest element cluster

**What changed:**
- Equipment stats are subtracted before scoring (fair comparison across differently-equipped girls)
- Blessing multiplier is applied from blessing_bonuses.pvp_v3 data on each girl
- No more trait-group matching or element-pair filtering - the 7 strongest girls win regardless of their trait
- Element-cluster optimization only kicks in as tiebreaker when multiple girls have identical scores
- Blessing categories are read from the BlessingService cache (loaded on Home page visit)

---

### v7.35.19 - Repository transfer complete, blessing boost fix

The repository transfer from Roukys/HHauto to OldRon1977/HHauto is complete. The old URL redirects automatically — no action needed. Tampermonkey picks up updates from the new location. Your settings remain untouched.

**Fixes:**
- Team selection: the blessing boost now works correctly. Previously, hex color codes (e.g. "00F") could not match blessing value names (e.g. "golden"), making the boost ineffective. The algorithm now boosts all groups in the blessed category equally.
- Info box: displays hex trait values with a "#" prefix (e.g. "#A55") for clarity when no blessing name is available.

---

### v7.35.18 - Last version before repository transfer

This is the final release before the repository is transferred from `Roukys/HHauto` to `OldRon1977/HHauto`. No functional changes — only the in-app notification has been updated to inform users about the upcoming transfer.

After the transfer, GitHub will redirect all old URLs automatically. Tampermonkey will pick up future updates from the new location. Your settings remain untouched.

---

### v7.35.17 - Multi-team comparison for optimal selection

The team selection algorithm now builds multiple candidate teams (one per trait group) and compares their effective power (total stats multiplied by Tier 3 bonus). The team with the highest effective power wins, regardless of whether it matches the active blessing. The info box now shows the effective power and a comparison of all evaluated trait groups, so you can see exactly why a particular team was chosen - even if it differs from the current blessing.

Additionally fixed: blessing value parsing for "Favorite position" and "Zodiac sign" patterns, and "Best Possible" mode no longer returns lower values than "Current Best" for fully leveled girls.

---

### v7.35.16 - Blessing-aware team selection, Penta Drill fix, auto-buy timer restored

**Team Selection:** The algorithm previously picked girls from random elements regardless of the chosen trait, resulting in teams with no actual Tier 3 bonus. It now correctly fills the team from the matching element pair first. Additionally, the script now automatically loads the active weekly blessings when visiting the Home page and caches them with a 12-hour validity. The team selection uses this data to prefer the blessed trait and value.

**Info Box:** Completely reworked to explain the team choice. Shows the optimized trait with its actual name (e.g. "golden" instead of hex codes), Tier 3 bonus percentage, leader skill, and element distribution using class names (Dominatrix, Submissive, etc.) instead of confusing internal element names (darkness, psychic). Misleading symbols removed. Active blessings are displayed with match status and cache timestamp.

**Equipment on slow connections:** Increased wait times and stability checks when loading inventory items, reducing failures on 4G or other slow connections.

**Penta Drill:** Increased the delay between steps from 2-3 seconds to 4-6 seconds, preventing the blank screen that occurred when the bot clicked before the server responded.

**Auto-buy timer:** The "Hours to buy Event Combs." and "Hours to buy Mythic Combs." timer fields are back. Set a value (e.g. 16) and the script will only buy combat points when the event has fewer than 16 hours remaining and your energy is at 0. Set to 0 for immediate buying when energy is empty. This allows full use of natural regeneration before spending kobans.

**Note:** Visit the Home page at least once after updating so the blessings get loaded into the cache.

---

### v7.35.15 - Troll with girls now falls through to love raids

When `Last troll with girls` or `First troll with girls` was selected and no troll had any girls left, the script would skip fighting entirely and idle in a loop - even when love raids with girls were available. The troll selection now falls through to love raids as a fallback when no troll target is found, so raid girls are still fought as expected.

---

### v7.35.14 - Repository transfer notice

The HHAuto repository will be transferred to a new owner (`OldRon1977/HHauto`) in the coming days. All repository URLs in the script (`@updateURL`, `@downloadURL`, namespace, wiki and issue links) have been switched to the new location ahead of the transfer. A one-time popup informs users about the move; GitHub redirects and Tampermonkey auto-update will handle the rest for users with auto-update enabled.

---

### v7.35.13 - Troll fallback no longer fights unavailable trolls

When "Last troll with girls" or "First troll with girls" was selected and no troll had any girls left to collect, the script would fall back to fighting the first troll in the game - even if that troll had no girls either. This caused an endless loop of pointless fights and could navigate to a troll that was not yet unlocked, showing "This Troll is not available yet!" in the game. The script now correctly stops fighting and waits for Raids or Events when no troll with girls is available. Affects all game variants.

---

### v7.35.12 - "Possible Best" team assignment now works on first click

Clicking "Possible Best" after "Current Best" on the Edit Team page no longer assigns the wrong girls. The correct team is applied on the first attempt.

---

### v7.35.11 - First/Last troll with girls no longer fights trolls without girls

When “Last troll with girls” or “First troll with girls” was selected and the only remaining trolls with girls were beyond the unlocked adventure range, the script would fight the last unlocked troll even though it had no girls left. The script now correctly skips trolls without girls and waits for Raids or Events instead.

---

### v7.35.10 - Equipment optimization: Slot 1 is equipped reliably again

During auto-equip the first equipment slot was often skipped, so the girl ended up wearing a worse item than the one the script had picked. The other slots were updated normally. The first slot is now equipped correctly on every run.

---

### v7.35.9 - Assign first 7 now applies the full team reliably

When using "Assign first 7" on the team edit page, some girls from the previous team could stay assigned instead of being replaced, leaving the team only partially updated. The new team is now applied correctly on the first click.

---

### v7.35.8 - Buy combativity for +Raid Stars raids

When +Raid Stars was the only active raid mode and energy ran out, the script would not spend kobans to refill - even with enough kobans available above the reserve. Energy is now topped up as expected for +Raid Stars raids as well.

---

### v7.35.7 - League promotion threshold updated to top 20

The game now promotes the top 20 players of a league bracket instead of the top 15. The "Target League" / "Allow win" automation has been updated to match, so the script keeps you in the correct league instead of accidentally promoting or blocking fights based on the old cutoff.

---

### v7.35.6 - Booster auto-equip recovers from external changes

If boosters were changed in another browser or tab while the script was paused, auto-equip could get stuck retrying to equip already-occupied slots or repeatedly reload the Market page. The script now recognizes the out-of-sync state, refreshes the booster info from the Market and resumes normal operation.

---

### v7.35.5 - Simpler buy-combat and refined +Raid Stars

**Buy combat controls simplified:**
- Energy is now topped up immediately when empty and the event / mythic / raid girl has not been won yet - no more "last X hours" timing window
- The "Hours to buy Combats" and "Hours to buy Mythic Combats" inputs are removed from the menu
- The amount of energy purchased still comes from the existing "Troll auto buy", "Mythic auto buy" and "Raid auto buy" fields - change those if you want a different batch size

**+Raid Stars refined:**
- New options: Off, =3 ★★★ (exactly 3-star), ≥3 ★★★ (3-star and up), =5 ★★★★★ (exactly 5-star)
- The unused 6-star option has been removed, as no mythic raids exist in-game
- +Raid Stars now picks the first ending raid matching the selected grade on its own, independently from the "Raid selector" dropdown
- Existing settings are migrated automatically - no manual reconfiguration needed

---

### v7.35.4 - Troll menu: Event section separator and restored buy-combat controls

The Event section of the Troll Battle menu is now visually separated like Mythic and Raid, and the Buy Combat controls for Event are visible again.

**What changed:**
- Separator line added above the +Event row, matching Mythic and Raid styling
- "Buy comb. for events" switch and timer input are visible next to +Event again
- The generic "Enable" switch has been renamed to "Standard Troll on/off" to clarify it only controls the standard troll

---

### v7.35.3 - Full-inventory scan for equipment optimization

Follow-up to v7.35.0. The previous version only considered the first ~100 items visible in the inventory panel, which meant better items further down the list were ignored. v7.35.3 now forces the inventory to load all items before scoring, so the optimal item for each slot is found even with very large inventories.

**What changed:**
- The script now scrolls the inventory panel to load every item before evaluating options
- After selecting the best item, the explicit Equip button is clicked to confirm the change
- No new settings - runs automatically as part of "Give equipment"

---

### v7.35.2 - Fix auto-equip boosters loop

Fixed a bug where auto-equip boosters could enter an infinite loop navigating to the shop page repeatedly without caching booster inventory data.

### v7.35.1 - New troll "Rex & Kate" added for Trans Pornstar Harem

### v7.35.0 - Optimized Equipment Selection

The **Stuff Team** equipment selection has been improved. After the game's built-in auto-equip runs, the bot now checks each of the 6 equipment slots and replaces items with better alternatives from your inventory.

**How it works:**
- For each slot, the equipped item is compared against all available inventory items
- Items are ranked by their total combined stats - this naturally reflects both item level and rarity (a Level 9 Mythic can beat a Level 10 Legendary)
- If two items have equal stats, the one with more resonance matches wins
- As a final tiebreaker, the item with higher combat stats is preferred

No new settings required - the optimization runs automatically as part of "Give equipment".

---

### v7.34.16 - Configurable Sandalwood Min Shards Threshold

The hardcoded threshold of 10 remaining shards - which prevented Sandalwood from being equipped near the end of girl farming - has been replaced with a user-configurable setting **"SW min shards"** (visible next to the +Girl Skins switch).

| Setting | Default | Purpose |
|---------|---------|---------|
| SW min shards | 0 | Stop equipping Sandalwood when remaining shards fall to this value or below. 0 = no limit, Sandalwood is used until the girl is complete. |

- Default is 0 = Sandalwood is always equipped
- Users who want the old behavior can set it to 10
- Example: setting it to 1 means Sandalwood is equipped until only 1 shard remains
---

### v7.34 - Smarter Team Selection

The **"Current Best"** and **"Possible Best"** buttons on the Edit Team page now use an advanced team selection algorithm. Instead of simply picking the 16 girls with the highest stat totals, the script builds an optimized 7-girl team that considers Tier-3 trait matching, element synergies, leader skill quality, rarity filtering, and blessing-aware stat comparison.

#### The Problem (before v7.34)

The old algorithm ranked every girl individually by their stat sum (carac1 + carac2 + carac3) and showed the top 16. It had no awareness of:
- **Tier-3 trait matching** - girls sharing a trait value within an element pair gain a team-wide percentage bonus
- **Element synergies** - a team of 7 Fire girls gives +70% crit damage, while a mixed team might give a more balanced but weaker overall bonus
- **Leader position** - the girl in slot 1 determines the Tier-5 skill for the entire team (Execute, Stun, Shield, or Reflect), but the old algorithm just placed the highest-stat girl there regardless of element
- **Rarity filtering** - 3-star legendaries and lower rarities were included despite having no realistic chance of being optimal
- **Blessings vs traits** - a girl with a +40% blessing bonus could be excluded in favor of a weaker girl that matched a trait group

#### How the Algorithm Works

**1. Rarity Filter (both modes)**

Only girls with meaningful stat potential are considered:
- **Mythic** (6 stars max): always included
- **Legendary** (5 stars max): included
- **Legendary** (3 stars max): excluded
- **All other rarities**: excluded

**2. Leader Selection (Mythic only)**

The algorithm selects the best Mythic leader based on Tier-5 skill priority:

| Leader Element | Tier-5 Skill | Priority |
|---|---|---|
| Light / Stone | **Shield** (% of max HP as shield) | Highest |
| Sun / Darkness | **Stun** (enemy loses turns) | High |
| Fire / Water | **Execute** (instant kill below HP threshold) | Medium |
| Psychic / Nature | **Reflect** (returns % damage) | Low |

Among same-priority leaders, the algorithm prefers those matching the team's trait group, then highest stats.

**3. Tier-3 Trait Matching**

Elements are paired, and each pair shares a trait category. Girls within a pair that share the same trait value gain a bonus:

| Element Pair | Trait Category |
|---|---|
| Darkness + Fire | Eye Color |
| Light + Nature | Hair Color |
| Stone + Psychic | Zodiac |
| Water + Sun | Position |

Bonus per matching teammate: **1.0%** (Mythic) / **0.8%** (Legendary). With a full team of 7 matching girls, the bonus can reach up to ~7%.

**4. Smart Slot-Fill (Slots 2–7)**

Each slot is filled by comparing **all** remaining candidates - trait-group girls and non-group girls compete directly. Each candidate is scored by:

- **Stat score** - current blessed stats (Current Best) or projected max stats (Possible Best)
- **Synergy delta** - how much adding this girl's element improves team synergy (5% weight)
- **Tier-3 delta** - the estimated stat-equivalent value of the Tier-3 bonus she would add

This means a girl with a +40% blessing bonus will be selected over a weaker trait-group member when the tier-3 bonus doesn't compensate for the stat gap. But trait-group girls still win when the bonus outweighs the difference.

Element bonuses per girl in the team:

| Element | Bonus per Girl | Effect |
|---|---|---|
| Fire (Eccentric) | **+10%** | Critical Hit Damage |
| Water (Sensual) | +3% | Heal on Hit |
| Nature (Exhibitionist) | +3% | Ego (HP) |
| Stone (Physical) | +2% | Critical Hit Chance |
| Sun (Playful) | +2% | Reduce Enemy Defense |
| Darkness (Dominatrix) | +2% | Damage |
| Psychic (Submissive) | +2% | Defense |
| Light (Voyeur) | +2% | Harmony |

**5. Two Modes**

| Mode | Score | Use Case |
|---|---|---|
| **Current Best** | Current blessed stats | "What's my strongest team right now?" |
| **Possible Best** | Projected stats at max level + full grades | "Which girls should I invest in?" |

Both modes filter to 5-star Legendary + 6-star Mythic only.

**6. Visual Feedback**

After clicking "Current Best" or "Possible Best", the UI shows:
- Element icons on each team member
- The leader's Tier-5 skill name (e.g. "✨ ★ Shield")
- A synergy info panel with trait match count, Tier-3 bonus %, leader skill, and element distribution

#### FAQ

**Q: Why does my leader have fewer points than girl #2?**
A: The leader determines the Tier-5 skill for the entire team. A Shield leader (Light/Stone) with 29,000 points is stronger than a Reflect leader (Psychic/Nature) with 31,000 points.

**Q: Why is a blessed girl selected over a trait-matching girl?**
A: The algorithm compares the tier-3 bonus value against the stat difference. If a blessed girl has +40% higher stats, the ~2-4% tier-3 bonus from the weaker trait girl doesn't compensate. The blessed girl contributes more to team power.

**Q: Why does the algorithm only show 7 girls instead of 16?**
A: The algorithm optimizes a complete 7-girl team composition. The old algorithm showed 16 individual rankings without team optimization. The 7 girls shown are the optimal team - click "Assign first 7" to use them.

**Q: What if the new algorithm doesn't work on my page?**
A: The algorithm requires `availableGirls` data, which is only present on the Edit Team page. If the data is not available, the script automatically falls back to the previous algorithm.

---

### v7.33.1 - Settings Survey

A voluntary, anonymous **Settings Survey** has been added to help us understand which features are actually used. With 163 configurable settings and no telemetry, this is the only way to identify unused features we can safely simplify or remove.

**How it works:**
- After a version upgrade, a one-time popup asks you to share your settings
- You can also trigger it manually via the **"Settings Survey"** button in the menu
- Two options: **Google Form** (one-click automatic submit) or **Copy to clipboard** (full control)
- "Remind me later" (up to 3 times) or "Don't ask again" to permanently dismiss

**What is collected:**
- Script version and site hostname
- For each setting: `ON`, `OFF`, `DEFAULT`, or `CHANGED`
- **No user IDs, no personal data, no gameplay information**

**Note:** Tampermonkey may ask for permission to send data. Temporary or one-time rights are sufficient - no need to grant permanent ones.

---

### v7.33.0 - Sandalwood Proactive Re-equip

A new **Proactive Re-equip** system for the Sandalwood Perfume booster (MB1) that automatically detects when the booster is depleted and re-equips a new one from the market - without waiting for the next scheduled booster check.

#### The Problem (before v7.33.0)

When Sandalwood Perfume expired mid-fight sequence, the script continued fighting without the booster active. This wasted potential shard drops because the game only drops shards when the booster is equipped. Large batch fights (x50/x10) were particularly wasteful - a x50 batch with only 3 doses remaining would consume all doses in the first few fights and run the remaining 47 fights without the booster.

There was also a race condition: the fight logic could proceed before the AJAX response from a batch fight was fully processed, causing dose tracking to be out of sync.

#### How It Works

**1. Dose Tracking**

When Sandalwood is equipped via the market, the script stores the `usages_remaining` value from the server response. After each fight, it tracks how many doses were consumed by analyzing the shard drops:
- Each shard drop costs exactly 1 dose
- An **odd** shard count from a batch fight means Sandalwood definitively expired mid-batch
- An **even** shard count means `shards / 2` doses were consumed (capped at doses available before the fight)

The dose count is stored in sessionStorage and refreshed from the server whenever the market is visited (`collectBoostersFromMarket`).

**2. Proactive Re-equip**

Before each fight, `needSandalWoodEquipped()` checks if the tracked dose count has reached 0. If so, it removes the depleted booster from the internal booster status, which triggers the existing equip logic to visit the market and equip a fresh Sandalwood automatically - no manual intervention needed.

**3. Race-Condition Fix (Flag+Resolver Pattern)**

For batch fights (x50/x10), the script now uses a synchronization mechanism:
- `resetBattleResponseFlag()` is called before clicking the fight button
- `waitForBattleResponse()` pauses until the AJAX response is fully processed (with a 30s timeout)
- This ensures dose tracking is always up-to-date before the next batch decision

#### Debug Logging

This release includes temporary `[SW-DEBUG]` tagged console logging throughout the Sandalwood flow. This logging covers dose tracking, batch-size decisions, re-equip triggers, and AJAX synchronization. It will be removed once the feature has been fully validated in production.

---

### v7.32.3 - Independent Troll Clusters & +Raid Stars Filter

This is a major architectural update that decouples the Troll Battle system into **3 independent clusters**. Previously, all troll-related features (normal trolls, events, raids) were gated behind a single `Auto Troll Battle` switch. Now each cluster operates independently with its own master switch.

#### The Problem (before v7.32.0)

To fight for Mythic Girls in events or raids, you **had** to enable `Auto Troll Battle`. But this also triggered unwanted normal troll fights. There was no way to say "only fight for valuable girls in raids" without also fighting every random troll on the map.

#### The Solution: 3 Independent Clusters

| Cluster | Master Switch | What it controls |
|---|---|---|
| **Auto Troll** | `Auto Troll Battle` | Normal troll fights (selector, threshold, paranoia) |
| **Events** | `+Event` / `+Mythic Event` | Regular and Mythic event fights |
| **Love Raids** | `+Raid` / `+Raid Stars` | Regular and filtered raid fights |

Each cluster works on its own. You can enable `+Mythic Event` and `+Raid Stars` while keeping `Auto Troll Battle` OFF - the script will only fight for event and raid girls, never touching a normal troll.

#### New Feature: +Raid Stars (Grade Filter)

Replaces the initial `+Mythic Raid` toggle (v7.32.0) with a more flexible **grade-based dropdown**:

| Option | Minimum Stars | What gets fought |
|---|---|---|
| Off | - | No independent raid handling |
| ≥3 ★★★ | 3 | Rare, Epic, Legendary, and Mythic girls |
| ≥5 ★★★★★ | 5 | Legendary and Mythic girls |
| 6 ★★★★★★ | 6 | Mythic girls only |

**How it works:**
- Raids where the girl meets or exceeds your selected grade are claimed by `+Raid Stars` and fought **independently** - they bypass the energy threshold, just like Mythic Events
- Remaining raids (below your grade filter) are handled by `+Raid` if enabled, respecting the normal threshold
- If neither `+Raid` nor `+Raid Stars` is set, no raids are fought
- The girl's star count is read from the game's `nb_grades` field for accurate detection

**Fight Priority Chain:**

```
1. Mythic Event       ← +Mythic Event
2. Filtered Raid      ← +Raid Stars (grade filter)
3. Regular Event      ← +Event
4. Troll 98/99        ← Auto Troll Battle
5. Normal Raid        ← +Raid
6. Custom Troll       ← Auto Troll Battle
7. Fallback Troll     ← Auto Troll Battle
```

Filtered raids (from `+Raid Stars`) take priority over regular events and normal raids, ensuring your most valuable targets are fought first.

#### Example Configuration: "Only Mythic Girls"

| Setting | Value | Effect |
|---|---|---|
| Auto Troll Battle | **OFF** | No normal troll fights |
| +Event | **OFF** | No regular event fights |
| +Mythic Event | **ON** | Fight for Mythic Event girls |
| +Raid | **OFF** | No regular raid fights |
| +Raid Stars | **6 ★★★★★★** | Fight only for Mythic raid girls |
| Sandalwood (Mythic Event) | **ON** | Equip Sandalwood for events |
| Sandalwood (Raid) | **ON** | Equip Sandalwood for raids |
| Buy Combat (Mythic) | **ON** | Buy energy for Mythic events |
| Buy Combat (Raid) | **ON** | Buy energy for raids |

With this setup, the script will **never** fight a normal troll or a low-rarity raid girl. It will only spend energy on Mythic girls in events and raids.

#### Additional Changes in v7.32.x

- **v7.32.1**: Fixed `+Mythic Raid` blocking all subsequent auto-loop handlers when no raid target was found. Added Season Max Tier display. Extended timer handling for Champion, ClubChampion, Labyrinth, PentaDrill, and Pantheon.
- **v7.32.2**: Replaced boolean `+Mythic Raid` toggle with `+Raid Stars` grade dropdown. Added migration from old boolean setting to grade index.
- **v7.32.3**: Fixed girl grade detection - now uses `nb_grades` field which returns the correct visible star count (3=rare, 5=legendary, 6=mythic).
- **v7.32.4**: Added reusable `waitForAjaxEnd` function. Fixed reward collection redirect when no rewards found.
- **v7.32.5**: Added `+Girl Skins` toggle to include skin-only trolls in fight targets. Fixed raid selector reset behavior when user-selected girl is filtered by grade or page reloads.
- **v7.32.5 Fixes**: Fixed raids with disabled source being incorrectly skipped during ongoing events. Fixed `+Raid` energy condition to bypass troll threshold for Cluster 3 raids. Prevented fighting locked trolls and filtered them from the raid selector dropdown.

---

### v7.31.1 - League Optimization, Season Max Tier & Place of Power Fix

**League Power Calculation Optimization**
The league power calculation has been optimized for better performance. The algorithm now evaluates team strength more efficiently, reducing unnecessary computation during league fights.

**Season: Max Tier Option**
A new **Max Tier** option has been added to the Season module. This allows you to set the maximum tier for seasonal events. The option is ignored when "Ignore no girl" is checked, giving you full control over which girls to pursue during seasonal events.

**Place of Power: Wait for Start**
The script now correctly waits for a Place of Power event to fully start before navigating to the next page. Previously, the script could navigate away too early, causing missed POP events. Combined with a league fix that ensures proper handling of league state transitions.

---

### v7.30.0 - Auto-Equip Legendary Boosters

A new **Auto-Equip** feature has been added that automatically equips legendary boosters from your inventory when a booster slot is empty or has expired.

**Important: This feature only works with Legendary Boosters (Ginseng, Jujubes, Chlorella, Cordyceps).** It does NOT buy boosters - it only equips what you already have in your inventory.

**How it works:**
- Enable "Auto-Equip" in the Shop menu section
- Configure which booster to assign to each slot using the "Slot Config" input (e.g. `B1;B1;B2;B4`)
  - B1 = Ginseng Root, B2 = Jujubes, B3 = Chlorella, B4 = Cordyceps
- The script checks your active booster slots and equips missing boosters automatically

**Anti-detection timer:**
After equipping boosters, the script does NOT immediately re-check when they expire. Instead, it waits until the longest active booster expires and then adds a **random delay between 5 minutes and 2 hours** before equipping new ones. This randomized timing is designed to make the automation harder to detect by Kinkoid.

**Tested on:**
- HentaiHeroes
- ComixHarem
- PornstarHarem

Other game variants may work but have not been tested yet. If you encounter issues on other sites, please report them.

[//]: # (formatting-cleanup)
