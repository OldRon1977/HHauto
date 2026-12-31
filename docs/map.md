# Features

Generated from `src/features/` by `npm run check:map -- --update`. Do not edit by hand.

## ads

Clicks the reward ads of the home page and keeps the other ads out of the way.

Files: `act.ts`, `feature.ts`, `state.ts`, `ui.ts`

| Stored value | Kind |
| --- | --- |
| `Setting_showAdsBack` | setting |
| `Setting_autoAdsClick` | setting |

## blessingSheet

Adds a link to the community's blessing spreadsheet to the blessings popup of the home page.

Files: `feature.ts`, `ui.ts`

Stored values: none

## boosters

Equips owned boosters into the empty slots.

Files: `act.ts`, `conflicts.ts`, `decide.ts`, `feature.ts`, `mythic.ts`, `mythicList.ts`, `state.ts`

| Stored value | Kind |
| --- | --- |
| `Setting_autoEquipBoostersSlots` | setting |
| `Setting_autoEquipMythicBooster` | setting |
| `Temp_mythicEquipConflicts` | persistent |

## bossBang

Plays the Boss Bang event: builds the five teams, fights and claims the chests.

Files: `act.ts`, `decide.ts`, `feature.ts`, `read.ts`, `state.ts`

| Stored value | Kind |
| --- | --- |
| `Setting_bossBangEvent` | setting |
| `Setting_bossBangMinTeam` | setting |
| `Temp_bossBangTeamBuild` | session |

## bundles

Claims the free bundles of the shop.

Files: `act.ts`, `decide.ts`, `feature.ts`, `read.ts`, `state.ts`

| Stored value | Kind |
| --- | --- |
| `Setting_autoFreeBundlesCollect` | setting |

## champion

Fights the champions while there are tickets, and buys tickets with quest energy.

Files: `act.ts`, `decide.ts`, `feature.ts`, `read.ts`, `state.ts`

| Stored value | Kind |
| --- | --- |
| `Setting_autoChampsFilter` | setting |
| `Setting_autoChampsForceStart` | setting |
| `Setting_autoChampsForceStartEventGirl` | setting |
| `Setting_autoChampsUseEne` | setting |

## club

Switches club champions off without a club and tidies the buttons of their tab on the club page.

Files: `act.ts`, `feature.ts`, `read.ts`

Stored values: none

## clubChampion

Fights the club champion up to the number of tickets the player wants to spend.

Files: `act.ts`, `decide.ts`, `feature.ts`, `state.ts`

| Stored value | Kind |
| --- | --- |
| `Setting_autoClubChampMax` | setting |
| `Setting_autoClubForceStart` | setting |

## contest

Claims the rewards of ended contests and keeps the times of the running and the next one.

Files: `act.ts`, `decide.ts`, `feature.ts`, `read.ts`, `state.ts`, `ui.ts`

| Stored value | Kind |
| --- | --- |
| `Setting_autoContest` | setting |
| `Setting_compactEndedContests` | setting |

## cumbackContests

Keeps track of the end of the Cumback Contest and whether its girls are won.

Files: `feature.ts`

Stored values: none

## dailyGoals

Claims the chests of the daily goals and marks an open pantheon goal.

Files: `act.ts`, `decide.ts`, `feature.ts`, `read.ts`, `state.ts`, `ui.ts`

| Stored value | Kind |
| --- | --- |
| `Setting_autoDailyGoalsCollect` | setting |
| `Setting_autoDailyGoalsCollectablesList` | setting |
| `Setting_compactDailyGoals` | setting |

## doublePenetration

Collects the reward tiers of the Double Penetration event.

Files: `act.ts`, `feature.ts`, `read.ts`, `state.ts`, `ui.ts`

| Stored value | Kind |
| --- | --- |
| `Setting_autodpEventCollect` | setting |
| `Setting_autodpEventCollectablesList` | setting |
| `Setting_autodpEventCollectAll` | setting |

## eventMarks

Marks the girls to win on the event page, hides owned ones there and marks completed events on the home page.

Files: `feature.ts`, `state.ts`, `ui.ts`

| Stored value | Kind |
| --- | --- |
| `Setting_hideOwnedGirls` | setting |

## gear

Picks, equips and levels the equipment of the hero and the team girls and marks the mythics worth keeping.

Files: `act.ts`, `bestGear.ts`, `decide.ts`, `describe.ts`, `feature.ts`, `keep.ts`, `keepMarks.ts`, `labels.ts`, `levelItem.ts`, `popup.ts`, `resonance.ts`, `runAlone.ts`, `state.ts`, `teamGearPreview.ts`, `teamGearRun.ts`, `theme.ts`, `ui.ts`, `upgrade.ts`, `upgradePlan.ts`, `upgradeRun.ts`

| Stored value | Kind |
| --- | --- |
| `Temp_gearKeepKeys` | setting |
| `Temp_gearReopenArmorTab` | session |
| `Temp_gearUpgradeQueue` | persistent |
| `Temp_girlGearUpgradeQueue` | persistent |
| `Temp_gearSwapLog` | persistent |

## girlPage

Works on a girl on her own page: raises her levels, grades and skills, for one girl, a list of girls or a team.

Files: `awakening.ts`, `awakeningRun.ts`, `feature.ts`, `girlRun.ts`, `grades.ts`, `levels.ts`, `listRun.ts`, `maxOut.ts`, `run.ts`, `runStep.ts`, `skills.ts`, `state.ts`, `tabs.ts`, `teamRun.ts`, `ui.ts`

| Stored value | Kind |
| --- | --- |
| `Setting_showHaremSkillsButtons` | setting |

## haremList

Starts the harem tools for the filtered girls, links to a girl's page, shows the images of missing girls, exports the girls as CSV and gets scrolls back for a team run.

Files: `act.ts`, `feature.ts`, `girlExport.ts`, `girlImages.ts`, `state.ts`, `teamScrolls.ts`, `ui.ts`

| Stored value | Kind |
| --- | --- |
| `Setting_showHaremAvatarMissingGirls` | setting |

## heroStats

Buys stat points for the hero with the money above the reserve.

Files: `act.ts`, `decide.ts`, `feature.ts`, `state.ts`

| Stored value | Kind |
| --- | --- |
| `Setting_autoStatsSwitch` | setting |
| `Setting_autoStats` | setting |

## kinkyCumpetition

Keeps track of the end of the Kinky Cumpetition and whether its girls are won.

Files: `feature.ts`

Stored values: none

## labyrinth

Walks through the labyrinth and fights there.

Files: `block.ts`, `board.ts`, `decide.ts`, `drawPause.ts`, `draws.ts`, `entrance.ts`, `feature.ts`, `plannedPath.ts`, `relics.ts`, `state.ts`, `teamEditor.ts`, `ui.ts`, `validateTeam.ts`, `walk.ts`

| Stored value | Kind |
| --- | --- |
| `Setting_autoLabyrinth` | setting |
| `Setting_autoLabyPath` | setting |
| `Setting_autoLabyDifficultyIndex` | setting |
| `Setting_autoLabySweep` | setting |
| `Setting_autoLabyCustomTeamBuilder` | setting |
| `Temp_labyrinthDraws` | session |
| `Temp_labyrinthEditorStuck` | session |

## league

Fights in the league, shows the chances against the opponents and sorts and filters their list.

Files: `decide.ts`, `feature.ts`, `fight.ts`, `read.ts`, `state.ts`, `ui.ts`

| Stored value | Kind |
| --- | --- |
| `Setting_autoLeagues` | setting |
| `Setting_autoLeaguesAllowWinCurrent` | setting |
| `Setting_autoLeaguesCollect` | setting |
| `Setting_autoLeaguesBoostedOnly` | setting |
| `Setting_autoLeaguesRunThreshold` | setting |
| `Setting_autoLeaguesSelectedIndex` | setting |
| `Setting_autoLeaguesSortIndex` | setting |
| `Setting_autoLeaguesThreshold` | setting |
| `Setting_autoLeaguesSecurityThreshold` | setting |
| `Temp_LeagueHumanLikeRun` | session |
| `Setting_leagueListDisplayPowerCalc` | setting |
| `Setting_autoLeaguesForceOneFight` | setting |
| `Temp_hideBeatenOppo` | session |
| `Temp_LeagueOpponentList` | cache |

## livelyScene

Collects the rewards of the Lively Scene event.

Files: `act.ts`, `decide.ts`, `feature.ts`, `read.ts`, `state.ts`, `ui.ts`

| Stored value | Kind |
| --- | --- |
| `Setting_autoLivelySceneEventCollect` | setting |
| `Setting_autoLivelySceneEventCollectablesList` | setting |
| `Setting_autoLivelySceneEventCollectAll` | setting |
| `Temp_lseManualCollectAll` | persistent |

## loveRaids

Reads the running love raids for the troll and season fights and plans the next look at them.

Files: `act.ts`, `feature.ts`, `read.ts`

Stored values: none

## market

Visits the market and buys boosters, gifts and books there.

Files: `act.ts`, `buyList.ts`, `decide.ts`, `feature.ts`, `sale.ts`, `sellDialog.ts`, `sellLoading.ts`, `sellLocks.ts`, `sellPresets.ts`, `sellTable.ts`, `setPieces.ts`, `state.ts`, `ui.ts`, `visit.ts`

| Stored value | Kind |
| --- | --- |
| `Setting_updateMarket` | setting |
| `Setting_autoBuyBoosters` | setting |
| `Setting_autoBuyBoostersFilter` | setting |
| `Setting_autoAffW` | setting |
| `Setting_autoAff` | setting |
| `Setting_maxAff` | setting |
| `Setting_autoExpW` | setting |
| `Setting_autoExp` | setting |
| `Setting_maxExp` | setting |
| `Temp_menuSellPrefs` | setting |
| `Temp_haveAff` | cache |
| `Temp_haveExp` | cache |
| `Temp_charLevel` | cache |

## missions

Starts missions, claims their rewards and keeps the time at which to come back.

Files: `act.ts`, `decide.ts`, `feature.ts`, `read.ts`, `state.ts`, `ui.ts`

| Stored value | Kind |
| --- | --- |
| `Setting_autoMission` | setting |
| `Setting_autoMissionCollect` | setting |
| `Setting_autoMissionKFirst` | setting |
| `Setting_invertMissions` | setting |
| `Setting_compactMissions` | setting |

## monthlyCard

Lets the threshold settings go up to the energy caps a monthly card raises.

Files: `decide.ts`, `feature.ts`, `read.ts`

Stored values: none

## mythicEvent

Follows the waves of the mythic event and names its girl for the troll fights.

Files: `feature.ts`, `read.ts`

Stored values: none

## pachinko

Takes the free pulls of the great, mythic and equipment pachinko, and spends orbs when the player starts it.

Files: `act.ts`, `decide.ts`, `feature.ts`, `freePulls.ts`, `orbPopup.ts`, `orbRun.ts`, `state.ts`, `ui.ts`

| Stored value | Kind |
| --- | --- |
| `Setting_autoFreePachinko` | setting |

## pantheon

Fights the temples of the pantheon while there is worship to spend.

Files: `act.ts`, `decide.ts`, `feature.ts`, `read.ts`, `state.ts`, `ui.ts`

| Stored value | Kind |
| --- | --- |
| `Setting_autoPantheon` | setting |
| `Setting_autoPantheonThreshold` | setting |
| `Setting_autoPantheonRunThreshold` | setting |
| `Setting_autoPantheonBoostedOnly` | setting |
| `Temp_PantheonHumanLikeRun` | session |

## pathOfAttraction

Collects the reward tiers of the Path of Attraction event.

Files: `act.ts`, `decide.ts`, `feature.ts`, `read.ts`, `state.ts`, `ui.ts`

| Stored value | Kind |
| --- | --- |
| `Setting_autoPoACollect` | setting |
| `Setting_autoPoACollectablesList` | setting |
| `Setting_autoPoACollectAll` | setting |
| `Temp_poaManualCollectAll` | persistent |
| `Temp_PoAEndDate` | cache |

## pathOfGlory

Collects the rewards of Path of Glory.

Files: `feature.ts`, `state.ts`

| Stored value | Kind |
| --- | --- |
| `Setting_autoPoGCollect` | setting |
| `Setting_autoPoGCollectAll` | setting |
| `Setting_autoPoGCollectablesList` | setting |
| `Temp_PoGEndDate` | cache |

## pathOfValor

Collects the rewards of Path of Valor.

Files: `feature.ts`, `state.ts`

| Stored value | Kind |
| --- | --- |
| `Setting_autoPoVCollect` | setting |
| `Setting_autoPoVCollectAll` | setting |
| `Setting_autoPoVCollectablesList` | setting |
| `Temp_PoVEndDate` | cache |

## pentaDrill

Fights in the penta drill and collects its tier rewards.

Files: `act.ts`, `decide.ts`, `feature.ts`, `read.ts`, `state.ts`, `teamBuild.ts`, `teamSaving.ts`, `ui.ts`

| Stored value | Kind |
| --- | --- |
| `Setting_autoPentaDrill` | setting |
| `Setting_autoPentaDrillCollect` | setting |
| `Setting_autoPentaDrillCollectAll` | setting |
| `Setting_autoPentaDrillCollectablesList` | setting |
| `Setting_autoPentaDrillThreshold` | setting |
| `Setting_autoPentaDrillRunThreshold` | setting |
| `Setting_autoPentaDrillDelay` | setting |
| `Setting_autoPentaDrillBoostedOnly` | setting |
| `Setting_autoPentaDrillXp` | setting |
| `Setting_autoPentaDrillXpAwaken` | setting |
| `Setting_autoPentaDrillXpStop` | setting |
| `Setting_autoPentaDrillXpBuild` | setting |
| `Setting_autoPentaDrillXpRarity` | setting |
| `Setting_autoPentaDrillXpLevel` | setting |
| `Temp_pentaDrillBuildRequestedAt` | session |
| `Temp_pentaDrillLastSwap` | session |
| `Temp_pentaDrillTeamKeeps` | persistent |
| `Temp_pentaDrillTeamXp` | session |
| `Temp_PentaDrillHumanLikeRun` | session |

## placeOfPower

Collects the rewards of the places of power and sends girls to them again.

Files: `act.ts`, `collect.ts`, `decide.ts`, `feature.ts`, `start.ts`, `state.ts`, `ui.ts`

| Stored value | Kind |
| --- | --- |
| `Setting_autoPowerPlaces` | setting |
| `Setting_autoPowerPlacesAll` | setting |
| `Setting_autoPowerPlacesIndexFilter` | setting |
| `Setting_autoPowerPlacesInverted` | setting |
| `Setting_autoPowerPlacesPrecision` | setting |
| `Setting_autoPowerPlacesWaitMax` | setting |
| `Setting_compactPowerPlace` | setting |
| `Temp_PopToStart` | session |
| `Temp_PopTargeted` | session |
| `Temp_PopUnableToStart` | session |
| `Temp_Totalpops` | cache |
| `Temp_currentlyAvailablePops` | cache |

## plusEvent

Names the girls of the regular event for the troll and champion fights and collects its chest.

Files: `act.ts`, `feature.ts`, `read.ts`, `state.ts`

| Stored value | Kind |
| --- | --- |
| `Setting_collectEventChest` | setting |

## quest

Plays the main quests and the side quests.

Files: `act.ts`, `block.ts`, `decide.ts`, `feature.ts`, `nextQuest.ts`, `pause.ts`, `state.ts`

| Stored value | Kind |
| --- | --- |
| `Temp_questEndSeen` | session |
| `Temp_questNextWorld` | cache |

## salary

Collects the salary of the girls.

Files: `act.ts`, `feature.ts`, `state.ts`

| Stored value | Kind |
| --- | --- |
| `Setting_autoSalary` | setting |
| `Setting_autoSalaryMinSalary` | setting |

## season

Fights in the season and collects its tier rewards.

Files: `act.ts`, `decide.ts`, `feature.ts`, `fight.ts`, `read.ts`, `state.ts`, `ui.ts`

| Stored value | Kind |
| --- | --- |
| `Setting_autoSeason` | setting |
| `Setting_autoSeasonIgnoreNoGirls` | setting |
| `Setting_seasonDisplayPowerCalc` | setting |
| `Setting_autoSeasonThreshold` | setting |
| `Setting_autoSeasonRunThreshold` | setting |
| `Setting_autoSeasonMaxTier` | setting |
| `Setting_autoSeasonMaxTierNb` | setting |
| `Setting_autoSeasonMaxTierHard` | setting |
| `Setting_autoSeasonBoostedOnly` | setting |
| `Setting_autoSeasonSkipLowMojo` | setting |
| `Setting_autoSeasonPreferLowMojo` | setting |
| `Temp_SeasonHumanLikeRun` | session |
| `Temp_SeasonEndDate` | cache |
| `Setting_autoSeasonCollect` | setting |
| `Setting_autoSeasonCollectAll` | setting |
| `Setting_autoSeasonCollectablesList` | setting |

## seasonTarget

Fights in the season until a number of wins or fights is reached.

Files: `act.ts`, `decide.ts`, `feature.ts`, `fight.ts`, `read.ts`, `state.ts`, `ui.ts`

| Stored value | Kind |
| --- | --- |
| `Temp_seasonTarget` | session |

## seasonal

Collects the tier rewards, rank rewards and free card of the seasonal event.

Files: `act.ts`, `feature.ts`, `read.ts`, `state.ts`, `ui.ts`

| Stored value | Kind |
| --- | --- |
| `Setting_autoSeasonalEventCollect` | setting |
| `Setting_autoSeasonalEventCollectAll` | setting |
| `Setting_autoSeasonalEventCollectablesList` | setting |
| `Setting_autoSeasonalBuyFreeCard` | setting |

## sultryMysteries

Opens the grid of the Sultry Mysteries event and watches its shop.

Files: `act.ts`, `decide.ts`, `feature.ts`, `read.ts`, `state.ts`, `ui.ts`

| Stored value | Kind |
| --- | --- |
| `Setting_sultryMysteriesEventRefreshShop` | setting |
| `Setting_sultryMysteriesAutoOpen` | setting |
| `Setting_sultryMysteriesAutoOpenCollectablesList` | setting |
| `Temp_smStaleGridReload` | session |

## team

Keeps the blessings of the week, which the team selection weighs, and gives a team the grades, levels and skills it needs.

Files: `act.ts`, `applyTeam.ts`, `baseStats.ts`, `blessingForecast.ts`, `blessingText.ts`, `blessings.ts`, `breakdownText.ts`, `calculateRubric.ts`, `definitions.ts`, `effectivePower.ts`, `feature.ts`, `gearTieBreak.ts`, `girlRating.ts`, `leagueScore.ts`, `levelUpTeam.ts`, `pageModel.ts`, `rubric.ts`, `rubricButtons.ts`, `rubricPool.ts`, `rubricScore.ts`, `rubricTeams.ts`, `rubricText.ts`, `scrollHint.ts`, `selectionLayout.ts`, `selectionPopup.ts`, `skillModel.ts`, `skillScrolls.ts`, `state.ts`, `stuffTeam.ts`, `teamCandidates.ts`, `teamGirl.ts`, `teamModel.ts`, `teamSelection.ts`, `teamSwaps.ts`, `traits.ts`, `unequipAll.ts`, `unequipAndUnskill.ts`, `whyNot.ts`, `whyNotText.ts`

| Stored value | Kind |
| --- | --- |
| `Temp_blessingsCache` | cache |
| `Temp_girlDefinitions` | cache |

## troll

Chooses the troll to fight, for an event, a love raid, a quest or by the player's choice, and fights it.

Files: `afterFight.ts`, `block.ts`, `decide.ts`, `feature.ts`, `fight.ts`, `read.ts`, `state.ts`, `target.ts`, `ui.ts`

| Stored value | Kind |
| --- | --- |
| `Setting_autoTrollSelectedIndex` | setting |
| `Setting_autoTrollThreshold` | setting |
| `Setting_autoTrollRunThreshold` | setting |
| `Setting_autoTrollLoveRaidByPassThreshold` | setting |
| `Setting_useX10Fights` | setting |
| `Setting_useX10FightsAllowNormalEvent` | setting |
| `Setting_minShardsX10` | setting |
| `Temp_TrollHumanLikeRun` | session |
| `Temp_trollPoints` | session |
| `Temp_battlePowerRequired` | session |
| `Temp_trollWaitForEnergy` | session |
| `Temp_trollWithGirls` | cache |
