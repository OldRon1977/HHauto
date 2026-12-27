// menuAreas.ts
//
// The areas of the settings menu and the groups of rows in each. MenuTabs.ts
// arranges them as tabs or as one list.
//
// Two rules keep a long translation from running into its control:
//   - a row is a two-column grid (label | control, see the #sMenu CSS in
//     build/HHAuto.template.js), so a label may wrap to any length and can
//     never run under its control;
//   - every group carries a visible heading. That is not decoration: 23 label
//     texts are reused across the menu ("Collect" alone appears eleven times),
//     and the heading is what tells them apart.
//
// Element ids are fixed: MenuSettings binds values by id, maskInactiveMenus()
// hides by id, and feature modules look rows up by id.
//
// What a field accepts comes from the caller: config/InputPattern.ts takes some
// of the patterns from the features, which ui/ does not import.

import { MenuPorts } from "./MenuPorts";
import { hhMenuInput, hhMenuInputWithImg, hhMenuSelect, hhMenuSwitch, hhMenuSwitchWithImg } from "./MenuWidgets";

/** The regex each text field is checked against. */
export type InputPatterns = Record<
    'nWith1000sSeparator' | 'mousePauseTimeout' | 'collectAllTimer' | 'safeSecondsForContest'
    | 'autoPowerPlacesIndexFilter' | 'autoQuestThreshold'
    | 'autoTrollThreshold' | 'autoTrollRunThreshold' | 'eventTrollOrder' | 'autoBuyTrollNumber'
    | 'buyCombTimer' | 'buyMythicCombTimer' | 'sandalwoodLimit' | 'minShardsX'
    | 'autoSeasonThreshold' | 'autoSeasonRunThreshold' | 'autoSeasonMaxTierNb'
    | 'autoLeaguesThreshold' | 'autoLeaguesRunThreshold' | 'autoLeaguesSecurityThreshold'
    | 'autoChampsFilter' | 'autoChampsTeamLoop' | 'autoClubChampMax'
    | 'autoPantheonThreshold' | 'autoPantheonRunThreshold'
    | 'autoBuyBoostersFilter' | 'autoEquipBoostersSlots' | 'autoEquipMythicBooster'
    | 'autoPentaDrillThreshold' | 'autoPentaDrillRunThreshold' | 'autoPentaDrillDelay'
    | 'bossBangMinTeam', string>;

const t = (key: string): string => MenuPorts.getTextForUI(key, "elementText");

/**
 * One settings group. `maskId` goes on the group element so the existing
 * maskInactiveMenus() can hide the whole group on games without that feature.
 * `wide` makes the group span the full pane and lay its rows out in columns —
 * used where a row holds a dropdown or a long text field that will not fit
 * beside a label in a single narrow column.
 */
function group(titleKey: string, rows: string, maskId = '', wide = false, state = ''): string {
    return `<div class="menuGroup${wide ? ' wide' : ''}"${maskId ? ` id="${maskId}"` : ''}${state}>`
        + `<div class="menuGroupTitle">${state ? `<span class="menuBlockDot"></span>` : ``}${t(titleKey)}</div>`
        + `<div class="menuGroupRows">${rows}</div>`
        + `</div>`;
}

/**
 * Declares a group to be a *block*: something that is either running or not,
 * so its heading can say so (#1834). The definition is carried on the element
 * as data attributes rather than in a second table beside the markup, so a
 * block and its switches can only ever be edited in one place, and the repaint
 * reads exactly what is on screen -- a group this game hides is skipped
 * because it is not there, not because a list remembered to leave it out.
 *
 * The three lists and why a switch lands in one or the other: see BlockDef in
 * MenuBadge.ts.
 */
function block(masters: readonly string[], requires: readonly string[] = [], options: readonly string[] = []): string {
    return ` data-block="${masters.join(',')}"`
        + (requires.length > 0 ? ` data-requires="${requires.join(',')}"` : ``)
        + (options.length > 0 ? ` data-options="${options.join(',')}"` : ``);
}

/** A row the widgets cannot build: a switch with its own number field next to it. */
function switchWithInput(switchId: string, inputId: string, pattern: string, width: string): string {
    return `<div class="labelAndButton">`
        + `<span class="HHMenuItemName">${t(switchId)}</span>`
        + `<div class="tooltipHH menuPair">`
            + `<span class="tooltipHHtext">${MenuPorts.getTextForUI(switchId, "tooltip")}</span>`
            + `<label class="switch"><input id="${switchId}" type="checkbox"><span class="slider round"></span></label>`
            + `<input style="text-align:center; width:${width}" id="${inputId}" required pattern="${pattern}" type="text">`
        + `</div>`
    + `</div>`;
}

/** Rows hidden unless Debug is on — #1533, 0% usage in a 168-response survey. */
function debugOnly(enabled: boolean, rows: string): string {
    return `<div${enabled ? '' : ' style="display:none;"'}>${rows}</div>`;
}

export interface MenuArea {
    id: string;
    icon: string;
    /** Text of the button on the rail. */
    nameKey: string;
    /** Heading of the pane. */
    titleKey: string;
    buildGroups: (P: InputPatterns, debugEnabled: boolean) => string;
}

export const MENU_AREAS: readonly MenuArea[] = [
    {
        id: 'global', icon: '⚙️', nameKey: 'menuTabGlobal', titleKey: 'globalTitle',
        buildGroups: (P) =>
            group('menuSecBasics',
                hhMenuSwitch('paranoia')
                + switchWithInput('mousePause', 'mousePauseTimeout', P.mousePauseTimeout, '40px')
                + hhMenuSwitch('settPerTab')
                + hhMenuSwitch('showTooltips')
                + hhMenuSwitch('menuSingleColumn', '', false, true)
                + hhMenuSwitch('menuCompact', '', false, true))
            + group('menuSecTiming',
                hhMenuInput('collectAllTimer', P.collectAllTimer, 'text-align:center; width:30px')
                + switchWithInput('waitforContest', 'safeSecondsForContest', P.safeSecondsForContest, '40px')
                + hhMenuSwitch('paranoiaSpendsBefore')
                + hhMenuInput('autoPentaDrillDelay', P.autoPentaDrillDelay, 'text-align:center; width:30px')
                + hhMenuSwitch('pipelineDiagnose'))
            + group('menuSecKobans',
                hhMenuSwitchWithImg('spendKobans0', 'design/menu/affil_prog.svg', true)
                + hhMenuInputWithImg('kobanBank', P.nWith1000sSeparator, '', 'pictures/design/ic_hard_currency.png', 'text', 'maxMoneyInputField'))
            + group('menuSecAutoCollect',
                hhMenuSwitch('autoFreeBundlesCollect', 'isEnabledFreeBundles')
                + hhMenuSwitch('collectEventChest'),
                '', false, block(['autoFreeBundlesCollect', 'collectEventChest'])),
    },
    {
        id: 'display', icon: '👁️', nameKey: 'menuTabDisplay', titleKey: 'displayTitle',
        buildGroups: () =>
            group('menuSecInfoPanel',
                hhMenuSwitch('showInfo')
                + hhMenuSwitch('showInfoLeft', '', false, true)
                + hhMenuSwitch('showCalculatePower'))
            + group('menuSecRewards',
                hhMenuSwitch('showRewardsRecap')
                + hhMenuSwitch('AllMaskRewards', '', false, true))
            + group('menuSecAds',
                hhMenuSwitch('showAdsBack', '', false, true)
                + hhMenuSwitch('autoAdsClick'),
                '', false, block(['autoAdsClick'])),
    },
    {
        id: 'daily', icon: '📅', nameKey: 'menuTabDaily', titleKey: 'menuTabDaily',
        buildGroups: (P, debugEnabled) =>
            group('autoActivitiesTitle',
                hhMenuSwitch('autoMission')
                + hhMenuSwitch('autoMissionCollect')
                + hhMenuSwitch('autoMissionKFirst')
                + hhMenuSwitch('compactMissions', '', false, true)
                + hhMenuSwitch('invertMissions', '', false, true),
                'isEnabledMission', false, block(['autoMission', 'autoMissionCollect'], [], ['autoMissionKFirst']))
            + group('menuSecContests',
                hhMenuSwitch('autoContest')
                + hhMenuSwitch('compactEndedContests', '', false, true),
                'isEnabledContest', false, block(['autoContest']))
            + group('dailyGoalsTitle',
                debugOnly(debugEnabled, hhMenuSwitch('autoDailyGoals'))
                + hhMenuSwitch('autoDailyGoalsCollect')
                + hhMenuSwitch('compactDailyGoals', '', false, true),
                'isEnabledDailyGoals', false, block(['autoDailyGoals', 'autoDailyGoalsCollect']))
            + group('menuSecPachinko',
                hhMenuSwitch('autoFreePachinko'),
                'isEnabledPachinko', false, block(['autoFreePachinko']))
            + group('menuSecSalary',
                hhMenuSwitch('autoSalary')
                + hhMenuInput('autoSalaryMinSalary', P.nWith1000sSeparator, '', 'maxMoneyInputField'),
                'isEnabledSalary', false, block(['autoSalary']))
            + group('powerPlacesTitle',
                hhMenuSwitch('autoPowerPlaces')
                + hhMenuInput('autoPowerPlacesIndexFilter', P.autoPowerPlacesIndexFilter, '', 'menuListInput menuListWide')
                + hhMenuSwitch('autoPowerPlacesAll')
                + hhMenuSwitch('autoPowerPlacesPrecision')
                + hhMenuSwitch('autoPowerPlacesInverted')
                + hhMenuSwitch('autoPowerPlacesWaitMax')
                + hhMenuSwitch('compactPowerPlace', '', false, true),
                'isEnabledPowerPlaces', true, block(['autoPowerPlaces'], [],
                    ['autoPowerPlacesAll', 'autoPowerPlacesPrecision', 'autoPowerPlacesInverted', 'autoPowerPlacesWaitMax']))
            + group('menuSecQuests',
                hhMenuSwitch('autoQuest')
                + hhMenuSwitch('autoSideQuest', 'isEnabledSideQuest')
                + hhMenuInputWithImg('autoQuestThreshold', P.autoQuestThreshold, 'text-align:center; width:34px', 'pictures/design/ic_energy_quest.png', 'numeric'),
                'isEnabledQuest', false, block(['autoQuest', 'autoSideQuest']))
            + group('povTitle',
                hhMenuSwitch('autoPoVCollect')
                + hhMenuSwitch('autoPoVCollectAll'),
                'isEnabledPoV', false, block(['autoPoVCollect', 'autoPoVCollectAll']))
            + group('pogTitle',
                hhMenuSwitch('autoPoGCollect')
                + hhMenuSwitch('autoPoGCollectAll'),
                'isEnabledPoG', false, block(['autoPoGCollect', 'autoPoGCollectAll'])),
    },
    {
        // Both names are the game's own area (#1834): the rail and the pane
        // heading say the same thing in every other area, and 'Battle Troll'
        // was the script's word for what it does there, not the game's word
        // for the place. The key itself stays -- Troll.ts still labels the
        // energy bar with it on the adventure page.
        id: 'adventure', icon: '🗺️', nameKey: 'menuTabAdventure', titleKey: 'menuTabAdventure',
        buildGroups: (P, debugEnabled) =>
            group('menuSecStandardTroll',
                hhMenuSwitch('autoTrollBattle')
                + hhMenuSelect('autoTrollSelector', 'max-width:170px;')
                + hhMenuInputWithImg('autoTrollThreshold', P.autoTrollThreshold, 'text-align:center; width:34px', 'pictures/design/ic_energy_fight.png', 'numeric')
                + hhMenuInputWithImg('autoTrollRunThreshold', P.autoTrollRunThreshold, 'text-align:center; width:34px', 'pictures/design/ic_energy_fight.png', 'numeric'),
                'isEnabledTrollBattle', true, block(['autoTrollBattle']))
            + group('menuSecEventTrolls',
                hhMenuSwitch('plusEvent')
                + hhMenuInput('eventTrollOrder', P.eventTrollOrder, 'width:150px')
                + hhMenuSwitch('buyCombat', '', true)
                + hhMenuInput('buyCombTimer', P.buyCombTimer, 'text-align:center; width:44px', '', 'numeric')
                + hhMenuInput('autoBuyTrollNumber', P.autoBuyTrollNumber, 'text-align:center; width:44px')
                + hhMenuSwitch('plusEventSandalWood'),
                '', true, block(['plusEvent'], [], ['buyCombat', 'plusEventSandalWood']))
            + group('menuSecMythicEvent',
                hhMenuSwitch('plusEventMythic')
                + hhMenuSwitch('autoTrollMythicByPassParanoia')
                + hhMenuSwitch('buyMythicCombat', '', true)
                + hhMenuInput('autoBuyMythicTrollNumber', P.autoBuyTrollNumber, 'text-align:center; width:44px')
                + hhMenuInput('buyMythicCombTimer', P.buyMythicCombTimer, 'text-align:center; width:44px', '', 'numeric')
                + hhMenuSwitch('plusEventMythicSandalWood'),
                '', true, block(['plusEventMythic'], [],
                    ['autoTrollMythicByPassParanoia', 'buyMythicCombat', 'plusEventMythicSandalWood']))
            + group('loveRaidTitle',
                hhMenuSwitch('plusLoveRaid')
                + hhMenuSelect('loveRaidSelector', 'max-width:170px;')
                + hhMenuSwitch('autoTrollLoveRaidByPassThreshold')
                + hhMenuSelect('raidStarsSelector', 'max-width:90px;')
                + hhMenuSwitch('buyLoveRaidCombat', '', true)
                + hhMenuInput('autoBuyLoveRaidTrollNumber', P.autoBuyTrollNumber, 'text-align:center; width:44px')
                + hhMenuSwitch('plusEventLoveRaidSandalWood'),
                '', true, block(['plusLoveRaid'], [],
                    ['autoTrollLoveRaidByPassThreshold', 'buyLoveRaidCombat', 'plusEventLoveRaidSandalWood']))
            + group('menuSecShardsSkins',
                hhMenuSwitch('plusGirlSkins')
                + hhMenuSwitch('plusSkinSandalWood')
                + hhMenuInput('sandalwoodMinShardsThreshold', P.sandalwoodLimit, 'text-align:center; width:90px'))
            + debugOnly(debugEnabled, group('menuSecMultiFights',
                hhMenuSwitch('useX10Fights', '', true)
                + hhMenuSwitch('useX10FightsAllowNormalEvent')
                + hhMenuInput('minShardsX10', P.minShardsX, 'text-align:center; width:90px')
                + hhMenuSwitch('useX50Fights', '', true)
                + hhMenuSwitch('useX50FightsAllowNormalEvent')
                + hhMenuInput('minShardsX50', P.minShardsX, 'text-align:center; width:90px'), '', true)),
    },
    {
        id: 'season', icon: '❄️', nameKey: 'menuTabSeason', titleKey: 'autoSeasonTitle',
        buildGroups: (P, debugEnabled) =>
            group('menuSecFightCollect',
                hhMenuSwitch('autoSeason')
                + hhMenuSwitch('autoSeasonCollect')
                + hhMenuSwitch('autoSeasonCollectAll')
                + hhMenuSelect('seasonFocusSelector', 'max-width:130px;'),
                'isEnabledSeason', true, block(['autoSeason', 'autoSeasonCollect', 'autoSeasonCollectAll']))
            + group('menuSecOpponents',
                hhMenuSwitch('autoSeasonBoostedOnly')
                + hhMenuSwitch('autoSeasonPreferLowMojo')
                + hhMenuSwitch('autoSeasonSkipLowMojo', '', false, false, 'autoSeasonPreferLowMojo')
                + switchWithInput('autoSeasonMaxTier', 'autoSeasonMaxTierNb', P.autoSeasonMaxTierNb, '34px')
                + hhMenuSwitch('autoSeasonMaxTierHard')
                + debugOnly(debugEnabled, hhMenuSwitch('autoSeasonPassReds', '', true)))
            + group('menuSecThresholds',
                hhMenuInputWithImg('autoSeasonThreshold', P.autoSeasonThreshold, 'text-align:center; width:34px', 'pictures/design/ic_kiss.png', 'numeric')
                + hhMenuInputWithImg('autoSeasonRunThreshold', P.autoSeasonRunThreshold, 'text-align:center; width:34px', 'pictures/design/ic_kiss.png', 'numeric')
                + hhMenuSwitch('seasonDisplayPowerCalc')),
    },
    {
        id: 'leagues', icon: '🏆', nameKey: 'menuTabLeagues', titleKey: 'autoLeaguesTitle',
        buildGroups: (P) =>
            group('menuSecFightCollect',
                hhMenuSwitch('autoLeagues')
                + hhMenuSwitch('autoLeaguesCollect')
                + hhMenuSelect('autoLeaguesSelector', 'max-width:150px;'),
                'isEnabledLeagues', true, block(['autoLeagues', 'autoLeaguesCollect']))
            + group('menuSecOpponents',
                hhMenuSelect('autoLeaguesSortMode', 'max-width:130px;')
                + hhMenuSwitch('autoLeaguesBoostedOnly')
                + hhMenuSwitch('autoLeaguesAllowWinCurrent')
                + hhMenuSwitch('autoLeaguesForceOneFight')
                + hhMenuSwitch('leagueListDisplayPowerCalc'), '', true)
            + group('menuSecThresholds',
                hhMenuInputWithImg('autoLeaguesThreshold', P.autoLeaguesThreshold, 'text-align:center; width:34px', 'pictures/design/league_points.png', 'numeric')
                + hhMenuInputWithImg('autoLeaguesRunThreshold', P.autoLeaguesRunThreshold, 'text-align:center; width:34px', 'pictures/design/league_points.png', 'numeric')
                + hhMenuInput('autoLeaguesSecurityThreshold', P.autoLeaguesSecurityThreshold, 'text-align:center; width:34px', '', 'numeric')),
    },
    {
        id: 'champions', icon: '🥊', nameKey: 'menuTabChampions', titleKey: 'autoChampsTitle',
        buildGroups: (P) =>
            group('autoChampsTitle',
                hhMenuSwitch('autoChamps')
                + hhMenuSwitch('autoChampsForceStart')
                + hhMenuSwitchWithImg('autoChampsUseEne', 'pictures/design/ic_energy_quest.png')
                + hhMenuInput('autoChampsFilter', P.autoChampsFilter, 'text-align:center; width:70px')
                + hhMenuSwitch('autoChampsForceStartEventGirl'),
                'isEnabledChamps', false, block(['autoChamps'], [],
                    ['autoChampsForceStart', 'autoChampsUseEne', 'autoChampsForceStartEventGirl']))
            + group('menuSecClubChamp',
                hhMenuSwitch('autoClubChamp')
                + hhMenuSwitch('autoClubForceStart')
                + hhMenuInputWithImg('autoClubChampMax', P.autoClubChampMax, 'text-align:center; width:50px', 'pictures/design/champion_ticket.png', 'numeric')
                + hhMenuSwitch('showClubButtonInPoa')
                + hhMenuSwitch('autoChampAlignTimer'),
                'isEnabledClubChamp', false, block(['autoClubChamp'], [], ['autoClubForceStart', 'autoChampAlignTimer']))
            + group('menuSecTeam',
                hhMenuInput('autoChampsTeamLoop', P.autoChampsTeamLoop, 'text-align:center; width:34px', '', 'numeric')
                + hhMenuInput('autoChampsGirlThreshold', P.nWith1000sSeparator, '', 'maxMoneyInputField')
                + hhMenuSwitch('autoChampsTeamKeepSecondLine')
                + hhMenuSwitch('autoBuildChampsTeam'))
            + group('autoPantheonTitle',
                hhMenuSwitch('autoPantheon')
                + hhMenuInputWithImg('autoPantheonThreshold', P.autoPantheonThreshold, 'text-align:center; width:34px', 'pictures/design/ic_worship.svg', 'numeric')
                + hhMenuInputWithImg('autoPantheonRunThreshold', P.autoPantheonRunThreshold, 'text-align:center; width:34px', 'pictures/design/ic_worship.svg', 'numeric')
                + hhMenuSwitch('autoPantheonBoostedOnly'),
                'isEnabledPantheon', false, block(['autoPantheon'], [], ['autoPantheonBoostedOnly'])),
    },
    {
        id: 'labyrinth', icon: '🌀', nameKey: 'menuTabLabyrinth', titleKey: 'autoLabyrinthTitle',
        buildGroups: () =>
            group('autoLabyrinthTitle',
                hhMenuSwitch('autoLabyrinth')
                + hhMenuSelect('autoLabyDifficulty', 'max-width:110px;')
                + hhMenuSelect('autoLabyPath', 'max-width:130px;')
                + hhMenuSwitch('autoLabySweep')
                + hhMenuSwitch('autoLabyCustomTeamBuilder'),
                'isEnabledLabyrinth', true, block(['autoLabyrinth'], [],
                    ['autoLabySweep', 'autoLabyCustomTeamBuilder'])),
    },
    {
        id: 'shop', icon: '🛒', nameKey: 'menuTabShop', titleKey: 'autoBuy',
        buildGroups: (P) =>
            group('menuSecStats',
                hhMenuSwitchWithImg('autoStatsSwitch', 'design/ic_plus.svg')
                + hhMenuInput('autoStats', P.nWith1000sSeparator, '', 'maxMoneyInputField'),
                'isEnabledShop', false, block(['autoStatsSwitch']))
            + group('menuSecBooks',
                hhMenuSwitchWithImg('autoExpW', 'design/ic_books_gray.svg')
                + hhMenuInput('maxExp', P.nWith1000sSeparator, '', 'maxMoneyInputField')
                + hhMenuInput('autoExp', P.nWith1000sSeparator, '', 'maxMoneyInputField'),
                '', false, block(['autoExpW']))
            + group('menuSecGifts',
                hhMenuSwitchWithImg('autoAffW', 'design/ic_gifts_gray.svg')
                + hhMenuInput('maxAff', P.nWith1000sSeparator, '', 'maxMoneyInputField')
                + hhMenuInput('autoAff', P.nWith1000sSeparator, '', 'maxMoneyInputField'),
                '', false, block(['autoAffW']))
            + group('menuSecBoosters',
                hhMenuSwitchWithImg('autoBuyBoosters', 'design/ic_boosters_gray.svg', true)
                + hhMenuInput('autoBuyBoostersFilter', P.autoBuyBoostersFilter, '', 'menuListInput')
                + hhMenuSwitch('autoEquipBoosters')
                + hhMenuInput('autoEquipBoostersSlots', P.autoEquipBoostersSlots, '', 'menuListInput')
                + hhMenuInput('autoEquipMythicBooster', P.autoEquipMythicBooster, '', 'menuListInput'),
                '', true, block(['autoBuyBoosters', 'autoEquipBoosters']))
            + group('menuSecMarketTools',
                hhMenuSwitchWithImg('showMarketTools', 'design/menu/panel.svg')
                + hhMenuSwitch('updateMarket')),
    },
    {
        id: 'events', icon: '🎪', nameKey: 'menuTabEvents', titleKey: 'eventTitle',
        buildGroups: (P) =>
            group('menuSecEventDisplay',
                hhMenuSwitch('hideOwnedGirls', '', false, true), 'isEnabledEvents')
            + group('autoPentaDrillTitle',
                hhMenuSwitch('autoPentaDrill')
                + hhMenuSwitch('autoPentaDrillCollect')
                + hhMenuSwitch('autoPentaDrillCollectAll')
                + hhMenuSwitch('autoPentaDrillBoostedOnly')
                + hhMenuInputWithImg('autoPentaDrillThreshold', P.autoPentaDrillThreshold, 'text-align:center; width:34px', 'images/penta_drill/penta_drill.png', 'numeric')
                + hhMenuInputWithImg('autoPentaDrillRunThreshold', P.autoPentaDrillRunThreshold, 'text-align:center; width:34px', 'images/penta_drill/penta_drill.png', 'numeric'),
                'isEnabledPentaDrill', true, block(['autoPentaDrill', 'autoPentaDrillCollect', 'autoPentaDrillCollectAll'], [],
                    ['autoPentaDrillBoostedOnly']))
            + group('seasonalEventTitle',
                hhMenuSwitch('autoSeasonalEventCollect')
                + hhMenuSwitch('autoSeasonalEventCollectAll')
                + hhMenuSwitch('autoSeasonalBuyFreeCard'),
                'isEnabledSeasonalEvent', false,
                block(['autoSeasonalEventCollect', 'autoSeasonalEventCollectAll', 'autoSeasonalBuyFreeCard']))
            + group('doublePenetrationEventTitle',
                hhMenuSwitch('autodpEventCollect')
                + hhMenuSwitch('autodpEventCollectAll'),
                'isEnabledDPEvent', false, block(['autodpEventCollect', 'autodpEventCollectAll']))
            + group('livelySceneEventTitle',
                hhMenuSwitch('autoLivelySceneEventCollect')
                + hhMenuSwitch('autoLivelySceneEventCollectAll'),
                'isEnabledLivelySceneEvent', false, block(['autoLivelySceneEventCollect', 'autoLivelySceneEventCollectAll']))
            + group('sultryMysteriesEventTitle',
                hhMenuSwitch('sultryMysteriesEventRefreshShop')
                + hhMenuSwitch('sultryMysteriesAutoOpen'),
                'isEnabledSultryMysteriesEvent', false, block(['sultryMysteriesEventRefreshShop', 'sultryMysteriesAutoOpen']))
            + group('bossBangEventTitle',
                hhMenuSwitch('bossBangEvent')
                + hhMenuInput('bossBangMinTeam', P.bossBangMinTeam, 'text-align:center; width:34px', '', 'numeric'),
                'isEnabledBossBangEvent', false, block(['bossBangEvent']))
            + group('poaTitle',
                hhMenuSwitch('autoPoACollect')
                + hhMenuSwitch('autoPoACollectAll'),
                'isEnabledPoa', false, block(['autoPoACollect', 'autoPoACollectAll'])),
    },
    {
        id: 'harem', icon: '💕', nameKey: 'menuTabHarem', titleKey: 'haremTitle',
        buildGroups: () =>
            group('haremTitle',
                hhMenuSwitch('showHaremAvatarMissingGirls', '', false, true)
                + hhMenuSwitchWithImg('showHaremTools', 'design/menu/panel.svg')
                + hhMenuSwitchWithImg('showHaremSkillsButtons', 'design/menu/panel.svg')),
    },
];

/** Ids of every area this build has, in the order the code declares them. */
export function menuAreaIds(): string[] {
    return MENU_AREAS.map(area => area.id);
}
