# Team

What the team selection knows about the girls: the blessings of the week, the
names of their traits, their rating and their skill tiers, the candidate teams
built from them and their scores, and the popup that shows them.

| File | Content |
| --- | --- |
| `state.ts` | the kept blessings answer, `Temp_blessingsCache`; the kept definitions, `Temp_girlDefinitions` |
| `blessingText.ts` | the current blessings out of the answer's display text |
| `blessings.ts` | blessing multiplier and blessings from the fields of the girls |
| `blessingForecast.ts` | the blessings of the coming week, matched to the girls |
| `traits.ts` | the line of traits under a proposed girl |
| `teamGirl.ts` | the girl as the team selection reads her, mapped from the entry on the page |
| `girlRating.ts` | carac sum, eligible pool, Tier-3 trait, leader priority, element coefficient |
| `skillModel.ts` | the skill tiers the team calculation counts |
| `baseStats.ts` | the girls without gear and skills, calculated from their definition |
| `definitions.ts` | the definitions from storage and from the harem list |
| `teamCandidates.ts` | the candidate teams, the strongest pick first |
| `effectivePower.ts` | element synergies and the effective power that ranks the teams |
| `teamModel.ts` | the team stat model fitted on teams the game calculates, and the split of a difference by cause |
| `teamSwaps.ts` | element mixes, single swaps, the swap search and the pairing of replaced girls |
| `leagueScore.ts` | the score of a team against the open league opponents |
| `gearTieBreak.ts` | among equally scored teams, the one Best gear gives the most resonance |
| `rubric.ts` | the six rubrics of the popup, what each asks for, and the steps it reports |
| `calculateRubric.ts` | the best team of a rubric, compared with the hexagons |
| `pageModel.ts` | the team model of this page load, and the player's consent to a large miss |
| `rubricPool.ts` | the girls a rubric evaluates, with the blessings of its week |
| `rubricTeams.ts` | the teams a rubric scores: candidates and swap search |
| `rubricScore.ts` | the score of a team, and two teams compared by cause |
| `rubricText.ts` | the progress and the result of a rubric as shown in the popup |
| `whyNot.ts` | "Why not ...?": what a girl would change on each position of a proposed team |
| `whyNotText.ts` | its name field and its answer |
| `breakdownText.ts` | a change in strength and its causes as text |
| `teamSelection.ts` | the button "Team optimization" |
| `selectionPopup.ts` | the popup behind it: opening it, the tools on the right and the state they act on |
| `selectionLayout.ts` | its frame and style |
| `rubricButtons.ts` | calculating a rubric, asking "Why not ...?" and applying the result |
| `applyTeam.ts` | saving a proposed team and keeping its theme |
| `skillScrolls.ts` | the scrolls a team still needs for its skills |
| `scrollHint.ts` | the hint with them on the team list |
| `stuffTeam.ts` | the popup "Stuff Team" and the start of its run |
| `levelUpTeam.ts` | the start of the run "Level-up team" |
| `unequipAll.ts` | "Unequip All": the gear off every girl |
| `unequipAndUnskill.ts` | the popup "Unequip & Unskill" and its run |
| `act.ts` | asking the game for the blessings |
| `feature.ts` | the manifest |

The requests themselves are in `game/girlBlessings.ts` (blessings),
`game/ownedGirls.ts` (girl list) and `game/teamCaracs.ts` (the stats the game
calculates for a team, the battle type and the harem synergies of the page).
The team pages are read in `game/teamPage.ts`, which also saves a team and
takes the gear off every girl. The gear block of the popup belongs to
`features/gear`; `app/teamSelection.ts` hands it in.

- Opening the popup starts the work pause: the blocks wait until the player
  leaves the team pages or stops.
- Team model, free gear and the consent to a large miss are kept until the next
  page load, not per popup. The definitions stay in `Temp_girlDefinitions`; only
  missing girls are read again.
- One calculation runs at a time, with the auto-loop held. Until it ends,
  another "Calculate" and "Why not ...?" do nothing.
- "Stuff Team" asks first when the hexagons differ from the saved team: it works
  on the hexagons, the league fights the saved team.
- The coming blessings are asked for with a limit of 15 s, for the possibly best
  team of next week twice: its candidates include those of today's girls.
- An applied team is saved and the page reloads, so that the hexagons show the
  saved team. Its theme is kept for the gear tools on the market
  (`mechanics/teamTheme.ts`). A refused team changes neither.
- On the home page the game is asked when the kept answer is 12 hours old or
  there is none. A refused request is not kept and repeated after 10 minutes, or
  after the next page load.
- Nothing reads the content of the kept answer, only its age.
- For the running week `blessing_bonuses` of each girl says by how much she is
  blessed, not the text of the answer. Which trait a blessing is for is worked
  out from the blessed girls. The coming week is read from the text.
- The Role blessing applies in the Love Labyrinth only (`pvp_v4`), the league
  set (`pvp_v3`) does not contain it.
- In the game a colour blessing counts colour 1 or colour 2, and so do the
  running and the coming week here. For the Tier-3 trait and the line of traits
  only colour 1 is read.
- Only mythic girls and 5-star legendary girls are eligible for a team.
- The Tier-3 trait category follows from the element pair: eye colour
  (darkness, fire), hair colour (light, nature), zodiac (stone, psychic),
  position (water, sun).
- The leader pick ranks the Tier-5 skills Shield > Stun > Execute > Reflect.
- On equal stats the stronger element goes first: darkness, then fire and stone,
  nature, water, light, and last psychic and sun.
- The first candidate is the one with the best leader skill among those within
  2 % of the highest carac sum. At most 8 are handed out, none more than 10 %
  below the first.
- Candidates with three or four girls of one element are always built: the
  league domination bonus needs three.
- Every candidate is scored with the skills Stuff Team gives her, or with the
  points she holds if those are more. The measurements behind the formulas are
  in the header of `skillModel.ts`.
- The scrolls a team needs are those for five tiers of the leader and four of
  everybody else, less the points spent. Points a girl holds beyond that lower
  what girls of the same rarity and number of grades need.
- The scroll hint appears for a full team only, "Stuff Team" works on any.
- "Stuff Team" stores team and choice and opens the waifu page when girls are to
  be reset for more scrolls, the harem page otherwise; `features/haremList` and
  `features/girlPage` go on from there.
- "Level-up team" takes the girls in the hexagons that lack a grade or are below
  level 750 and starts on the page of the first one; `features/girlPage` goes on
  from there. Skills unlock by grade and level, so it comes before "Stuff Team".
- "Unequip All" and "Unequip & Unskill" send nothing without a girl on position
  0 of the hexagons. The second one then ends and reloads the page, also when
  the game refuses to take the gear off: no skills are reset. After a refused
  "Unequip All" the page stays, with the game's popup that names the reason.
  Until the reload or a refusal its button is locked.
- "Unequip & Unskill" resets the girls with the most skill points first. A girl
  whose reset would take the money below the limit is passed over, cheaper ones
  after her are still reset. A refused reset, or no answer within 20 s,
  ends the run. The page reloads in every case.
- The definitions of a girl never change and do not expire.
- A definition stored as `null` means not found; it is not searched for again.
- A girl with gear and no definition stays as she is in the calculation.
