// Holds every registered value in place while its declaration moves into the
// feature that owns it: key, storage, default, validation, menu binding, and
// what the menu callbacks do. A line that changes here is a stored setting
// that changes for every user.
//
// The table is sorted by key, so moving a declaration to another file does not
// touch it. The order that does matter is checked separately below.
//
// Entries are compared by what the readers do with them, not field by field:
// an absent `kobanUsing`, `getMenu` or `setMenu` reads the same as `false`,
// and `valueType` only makes a difference as "Boolean" (menu, settings survey)
// and "Long Integer" (menu).
import "../../src/app/stateSetup";
import { STATE_KEY_PREFIX, stateRegistry } from "../../src/core/state/stateRegistry";
// These declare a value themselves; stateSetup does not import them for it.
import "../../src/app/pageSettings";
import "../../src/app/settingsMigration";
import "../../src/app/workPause";
import "../../src/features/ads/state";
import "../../src/features/boosters/state";
import "../../src/features/bossBang/state";
import "../../src/features/bundles/state";
import "../../src/features/champion/state";
import "../../src/features/clubChampion/state";
import "../../src/features/contest/state";
import "../../src/features/dailyGoals/state";
import "../../src/features/doublePenetration/state";
import "../../src/features/eventMarks/state";
import "../../src/features/gear/state";
import "../../src/features/girlPage/state";
import "../../src/features/haremList/state";
import "../../src/features/heroStats/state";
import "../../src/features/labyrinth/state";
import "../../src/features/league/state";
import "../../src/features/livelyScene/state";
import "../../src/features/market/state";
import "../../src/features/missions/state";
import "../../src/features/pachinko/state";
import "../../src/features/pantheon/state";
import "../../src/features/pathOfAttraction/state";
import "../../src/features/pentaDrill/state";
import "../../src/features/pathOfGlory/state";
import "../../src/features/pathOfValor/state";
import "../../src/features/placeOfPower/state";
import "../../src/features/plusEvent/state";
import "../../src/features/quest/state";
import "../../src/features/salary/state";
import "../../src/features/season/state";
import "../../src/features/seasonal/state";
import "../../src/features/seasonTarget/state";
import "../../src/features/sultryMysteries/state";
import "../../src/features/team/state";
import "../../src/features/troll/state";
import "../../src/game/HeroHelper";
import "../../src/game/PageHelper";
import "../../src/game/PageNavigationService";
import "../../src/ui/infoPanel";
import "../../src/ui/menu/state";
import "../../src/ui/newsPopup";
import "../../src/ui/surveyPopup";
import "../../src/ui/tooltips";
import { setTimers } from "../../src/core/timers/timers";
import { MockHelper } from "../testHelpers/MockHelpers";

interface Entry {
    default?: string;
    storage: string;
    HHType: string;
    survivesReset?: boolean;
    valueType?: string;
    getMenu?: boolean;
    setMenu?: boolean;
    menuType?: string;
    customMenuID?: string;
    kobanUsing?: boolean;
    isValid?: RegExp;
    newValueFunction?: () => void;
    events?: Record<string, (this: { checked: boolean }) => void>;
}

const registry = stateRegistry as Record<string, Entry>;
const SEED = "seed";
const TIMERS_KEY = STATE_KEY_PREFIX + "Temp_Timers";
const PER_TAB_KEY = STATE_KEY_PREFIX + "Setting_settPerTab";

const withoutPrefix = (key: string) => key.slice(STATE_KEY_PREFIX.length);

// Runs a callback against a fully written storage and names what it did.
function effectsOf(run: () => void): string[] {
    const effects: string[] = [];
    document.body.innerHTML = "";
    for (const key of Object.keys(registry)) {
        const store = registry[key].storage === "sessionStorage" ? sessionStorage : localStorage;
        store.setItem(key, key === PER_TAB_KEY ? "false" : SEED);
    }
    setTimers(new Proxy({}, {
        deleteProperty: (_target, name) => {
            effects.push(`clears timer ${String(name)}`);
            return true;
        },
    }));

    run();

    document.getElementById("toggleCollectables")?.click();
    const offered = document.querySelectorAll(".menuCollectablesItem").length;
    const question = document.querySelector(".HHCollectables p")?.textContent;
    if (offered > 0) effects.push(`asks "${question}" with ${offered} rewards`);
    for (const key of Object.keys(registry)) {
        if (key === TIMERS_KEY || key === PER_TAB_KEY) continue;
        const store = registry[key].storage === "sessionStorage" ? sessionStorage : localStorage;
        const value = store.getItem(key);
        if (value === null) effects.push(`deletes ${withoutPrefix(key)}`);
        else if (value !== SEED && key !== STATE_KEY_PREFIX + "Temp_Logging") effects.push(`writes ${withoutPrefix(key)}`);
    }
    return effects;
}

function describeEntry(key: string): string {
    const entry = registry[key];
    const parts = [
        withoutPrefix(key),
        entry.HHType,
        entry.storage,
        entry.default === undefined ? "no default" : JSON.stringify(entry.default),
    ];
    const isBoolean = entry.HHType === "Setting" && entry.valueType === "Boolean";
    if (isBoolean || entry.valueType === "Long Integer") parts.push(entry.valueType!);
    if (entry.isValid) parts.push(`valid ${entry.isValid}`);
    if (entry.getMenu || entry.setMenu) {
        const directions = [entry.getMenu ? "get" : "", entry.setMenu ? "set" : ""].join("");
        parts.push(`menu ${directions} ${entry.menuType} #${entry.customMenuID ?? withoutPrefix(key).replace(`${entry.HHType}_`, "")}`);
        // Without a valueType the menu binding skips the entry.
        if (entry.valueType === undefined) parts.push("unbound");
    }
    if (entry.kobanUsing) parts.push("koban");
    if (entry.survivesReset) parts.push("survives reset");
    if (entry.newValueFunction) parts.push(`new value: ${effectsOf(() => entry.newValueFunction!.apply(undefined)).join(", ")}`);
    for (const [event, listener] of Object.entries(entry.events ?? {})) {
        parts.push(`${event} on: ${effectsOf(() => listener.call({ checked: true })).join(", ")}`);
        const off = effectsOf(() => listener.call({ checked: false }));
        if (off.length > 0) parts.push(`${event} off: ${off.join(", ")}`);
    }
    return parts.join(" | ");
}

describe("registered values", () => {
    beforeEach(() => {
        localStorage.clear();
        sessionStorage.clear();
        MockHelper.mockDomain();
    });

    afterEach(() => {
        setTimers({});
        document.body.innerHTML = "";
    });

    it("keep key, storage, default, validation, menu binding and callbacks", () => {
        const table = Object.keys(registry).sort().map(describeEntry).join("\n");
        expect(table).toMatchInlineSnapshot(`
"Setting_AllMaskRewards | Setting | Storage() | "false" | Boolean | menu getset checked #AllMaskRewards
Setting_autoAdsClick | Setting | Storage() | "false" | Boolean | menu getset checked #autoAdsClick | change on: clears timer nextAdsTime
Setting_autoAff | Setting | Storage() | "500000000" | Long Integer | menu getset value #autoAff
Setting_autoAffW | Setting | Storage() | "false" | Boolean | menu getset checked #autoAffW
Setting_autoBuildChampsTeam | Setting | Storage() | "false" | Boolean | menu getset checked #autoBuildChampsTeam
Setting_autoBuyBoosters | Setting | Storage() | "false" | Boolean | menu getset checked #autoBuyBoosters | koban
Setting_autoBuyBoostersFilter | Setting | Storage() | "B1:10;B2:10;B3:10;B4:10" | menu getset value #autoBuyBoostersFilter
Setting_autoBuyLoveRaidTrollNumber | Setting | Storage() | "20" | menu getset value #autoBuyLoveRaidTrollNumber
Setting_autoBuyMythicTrollNumber | Setting | Storage() | "20" | menu getset value #autoBuyMythicTrollNumber
Setting_autoBuyTrollNumber | Setting | Storage() | "20" | menu getset value #autoBuyTrollNumber
Setting_autoChampAlignTimer | Setting | Storage() | "false" | Boolean | menu getset checked #autoChampAlignTimer
Setting_autoChamps | Setting | Storage() | "false" | Boolean | menu getset checked #autoChamps | new value: clears timer nextChampionTime
Setting_autoChampsFilter | Setting | Storage() | "1;2;3;4;5;6" | menu getset value #autoChampsFilter | new value: clears timer nextChampionTime
Setting_autoChampsForceStart | Setting | Storage() | "false" | Boolean | menu getset checked #autoChampsForceStart | new value: clears timer nextChampionTime
Setting_autoChampsForceStartEventGirl | Setting | Storage() | "false" | Boolean | menu getset checked #autoChampsForceStartEventGirl
Setting_autoChampsGirlThreshold | Setting | Storage() | "0" | Long Integer | menu getset value #autoChampsGirlThreshold
Setting_autoChampsTeamKeepSecondLine | Setting | Storage() | "false" | Boolean | menu getset checked #autoChampsTeamKeepSecondLine
Setting_autoChampsTeamLoop | Setting | Storage() | "10" | menu getset value #autoChampsTeamLoop
Setting_autoChampsUseEne | Setting | Storage() | "false" | Boolean | menu getset checked #autoChampsUseEne
Setting_autoClubChamp | Setting | Storage() | "false" | Boolean | menu getset checked #autoClubChamp | new value: clears timer nextClubChampionTime
Setting_autoClubChampMax | Setting | Storage() | "999" | menu getset value #autoClubChampMax
Setting_autoClubForceStart | Setting | Storage() | "false" | Boolean | menu getset checked #autoClubForceStart | new value: clears timer nextClubChampionTime
Setting_autoContest | Setting | Storage() | "false" | Boolean | menu getset checked #autoContest | new value: clears timer nextContestCollectTime
Setting_autoDailyGoals | Setting | Storage() | "false" | Boolean | menu getset checked #autoDailyGoals
Setting_autoDailyGoalsCollect | Setting | Storage() | "false" | Boolean | menu getset checked #autoDailyGoalsCollect | change on: clears timer nextDailyGoalsCollectTime, asks "Please select the collectables you want to be immediately collected." with 23 rewards, writes Setting_autoDailyGoalsCollectablesList
Setting_autoDailyGoalsCollectablesList | Setting | Storage() | "[]"
Setting_autoEquipBoosters | Setting | Storage() | "false" | Boolean | menu getset checked #autoEquipBoosters
Setting_autoEquipBoostersSlots | Setting | Storage() | "B1;B2;B3;B4" | menu getset value #autoEquipBoostersSlots
Setting_autoEquipMythicBooster | Setting | Storage() | "" | valid /^(?:\\s*MB(?:[1-9]|1[0-2])\\s*(?:;\\s*MB(?:[1-9]|1[0-2])\\s*)*)?$/ | menu getset value #autoEquipMythicBooster
Setting_autoExp | Setting | Storage() | "500000000" | Long Integer | menu getset value #autoExp
Setting_autoExpW | Setting | Storage() | "false" | Boolean | menu getset checked #autoExpW
Setting_autoFreeBundlesCollect | Setting | Storage() | "false" | Boolean | menu getset checked #autoFreeBundlesCollect | change on: clears timer nextFreeBundlesCollectTime
Setting_autoFreePachinko | Setting | Storage() | "false" | Boolean | menu getset checked #autoFreePachinko | new value: clears timer nextPachinkoTime, clears timer nextPachinko2Time, clears timer nextPachinkoEquipTime
Setting_autoLabyCustomTeamBuilder | Setting | Storage() | "false" | Boolean | menu getset checked #autoLabyCustomTeamBuilder
Setting_autoLabyDifficultyIndex | Setting | Storage() | "0" | valid /^[0-9]$/ | menu getset selectedIndex #autoLabyDifficulty
Setting_autoLabyPath | Setting | Storage() | "off" | valid /^(off|treasure|red|safe|xp|kisses)$/ | menu getset value #autoLabyPath
Setting_autoLabySweep | Setting | Storage() | "false" | Boolean | menu getset checked #autoLabySweep
Setting_autoLabyrinth | Setting | Storage() | "false" | Boolean | menu getset checked #autoLabyrinth | new value: clears timer nextLabyrinthTime
Setting_autoLeagues | Setting | Storage() | "false" | Boolean | menu getset checked #autoLeagues | new value: clears timer nextLeaguesTime
Setting_autoLeaguesAllowWinCurrent | Setting | Storage() | "false" | Boolean | menu getset checked #autoLeaguesAllowWinCurrent
Setting_autoLeaguesBoostedOnly | Setting | Storage() | "false" | Boolean | menu getset checked #autoLeaguesBoostedOnly
Setting_autoLeaguesCollect | Setting | Storage() | "false" | Boolean | menu getset checked #autoLeaguesCollect
Setting_autoLeaguesForceOneFight | Setting | Storage() | "false" | Boolean | menu getset checked #autoLeaguesForceOneFight
Setting_autoLeaguesRunThreshold | Setting | Storage() | "0" | menu getset value #autoLeaguesRunThreshold
Setting_autoLeaguesSecurityThreshold | Setting | Storage() | "40" | menu getset value #autoLeaguesSecurityThreshold
Setting_autoLeaguesSelectedIndex | Setting | Storage() | "0" | valid /^[0-9]$/ | menu getset selectedIndex #autoLeaguesSelector
Setting_autoLeaguesSortIndex | Setting | Storage() | "1" | valid /^[0-9]$/ | menu getset selectedIndex #autoLeaguesSortMode | new value: deletes Temp_LeagueOpponentList
Setting_autoLeaguesThreshold | Setting | Storage() | "0" | menu getset value #autoLeaguesThreshold
Setting_autoLivelySceneEventCollect | Setting | Storage() | "false" | Boolean | menu getset checked #autoLivelySceneEventCollect | change on: clears timer nextLivelySceneEventCollectTime, asks "Please select the collectables you want to be automatically collected." with 23 rewards, writes Setting_autoLivelySceneEventCollectablesList
Setting_autoLivelySceneEventCollectAll | Setting | Storage() | "false" | Boolean | menu getset checked #autoLivelySceneEventCollectAll
Setting_autoLivelySceneEventCollectablesList | Setting | Storage() | "[]"
Setting_autoLoveRaidMythicOnly | Setting | Storage() | "off" | valid /^(off|exact3|min3|exact5)$/ | menu getset value #raidStarsSelector
Setting_autoLoveRaidOrder | Setting | Storage() | "endsSoonest" | valid /^(endsSoonest|fewestShards|mostStars|mostAwakenings)$/ | menu getset value #raidOrderSelector
Setting_autoLoveRaidSelectedIndex | Setting | Storage() | "0" | valid /^(0|first|ordered|\\d+_\\d+)$/ | menu getset value #loveRaidSelector
Setting_autoMission | Setting | Storage() | "false" | Boolean | menu getset checked #autoMission | new value: clears timer nextMissionTime
Setting_autoMissionCollect | Setting | Storage() | "false" | Boolean | menu getset checked #autoMissionCollect
Setting_autoMissionKFirst | Setting | Storage() | "false" | Boolean | menu getset checked #autoMissionKFirst
Setting_autoPantheon | Setting | Storage() | "false" | Boolean | menu getset checked #autoPantheon | new value: clears timer nextPantheonTime
Setting_autoPantheonBoostedOnly | Setting | Storage() | "false" | Boolean | menu getset checked #autoPantheonBoostedOnly
Setting_autoPantheonRunThreshold | Setting | Storage() | "0" | menu getset value #autoPantheonRunThreshold
Setting_autoPantheonThreshold | Setting | Storage() | "0" | menu getset value #autoPantheonThreshold
Setting_autoPentaDrill | Setting | Storage() | "false" | Boolean | menu getset checked #autoPentaDrill | new value: clears timer nextPentaDrillTime
Setting_autoPentaDrillBoostedOnly | Setting | Storage() | "false" | Boolean | menu getset checked #autoPentaDrillBoostedOnly
Setting_autoPentaDrillCollect | Setting | Storage() | "false" | Boolean | menu getset checked #autoPentaDrillCollect | change on: clears timer nextPentaDrillCollectTime, asks "Please select the collectables you want to be automatically collected." with 23 rewards, writes Setting_autoPentaDrillCollectablesList
Setting_autoPentaDrillCollectAll | Setting | Storage() | "false" | Boolean | menu getset checked #autoPentaDrillCollectAll
Setting_autoPentaDrillCollectablesList | Setting | Storage() | "[]"
Setting_autoPentaDrillDelay | Setting | Storage() | "6" | valid /^(1[0-9]|20|[3-9])$/ | menu getset value #autoPentaDrillDelay
Setting_autoPentaDrillRunThreshold | Setting | Storage() | "0" | menu getset value #autoPentaDrillRunThreshold
Setting_autoPentaDrillThreshold | Setting | Storage() | "0" | menu getset value #autoPentaDrillThreshold
Setting_autoPentaDrillXp | Setting | Storage() | "false" | Boolean | menu getset checked #autoPentaDrillXp | new value: clears timer nextPentaDrillTime, clears timer nextPentaDrillBuildTime, deletes Temp_pentaDrillLastSwap
Setting_autoPentaDrillXpAwaken | Setting | Storage() | "false" | Boolean | menu getset checked #autoPentaDrillXpAwaken | new value: clears timer nextPentaDrillTime, clears timer nextPentaDrillBuildTime, deletes Temp_pentaDrillLastSwap
Setting_autoPentaDrillXpBuild | Setting | Storage() | "false" | Boolean | menu getset checked #autoPentaDrillXpBuild | new value: clears timer nextPentaDrillTime, clears timer nextPentaDrillBuildTime, deletes Temp_pentaDrillLastSwap
Setting_autoPentaDrillXpLevel | Setting | Storage() | "high" | valid /^(low|high|almostFinished)$/ | menu getset value #autoPentaDrillXpLevel | new value: clears timer nextPentaDrillTime, clears timer nextPentaDrillBuildTime, deletes Temp_pentaDrillLastSwap
Setting_autoPentaDrillXpRarity | Setting | Storage() | "mythicToCommon" | valid /^(any|mythicFirst|legendaryFirst|mythicToCommon|commonToMythic|onlyMythic|onlyLegendary|onlyEpic|onlyRare|onlyCommon)$/ | menu getset value #autoPentaDrillXpRarity | new value: clears timer nextPentaDrillTime, clears timer nextPentaDrillBuildTime, deletes Temp_pentaDrillLastSwap
Setting_autoPentaDrillXpStop | Setting | Storage() | "false" | Boolean | menu getset checked #autoPentaDrillXpStop | new value: clears timer nextPentaDrillTime, clears timer nextPentaDrillBuildTime, deletes Temp_pentaDrillLastSwap
Setting_autoPoACollect | Setting | Storage() | "false" | Boolean | menu getset checked #autoPoACollect | change on: asks "Please select the collectables you want to be automatically collected." with 23 rewards, writes Setting_autoPoACollectablesList
Setting_autoPoACollectAll | Setting | Storage() | "false" | Boolean | menu getset checked #autoPoACollectAll
Setting_autoPoACollectablesList | Setting | Storage() | "[]"
Setting_autoPoGCollect | Setting | Storage() | "false" | Boolean | menu getset checked #autoPoGCollect | change on: clears timer nextPoGCollectTime, asks "Please select the collectables you want to be automatically collected." with 23 rewards, writes Setting_autoPoGCollectablesList
Setting_autoPoGCollectAll | Setting | Storage() | "false" | Boolean | menu getset checked #autoPoGCollectAll
Setting_autoPoGCollectablesList | Setting | Storage() | "[]"
Setting_autoPoVCollect | Setting | Storage() | "false" | Boolean | menu getset checked #autoPoVCollect | change on: clears timer nextPoVCollectTime, asks "Please select the collectables you want to be automatically collected." with 23 rewards, writes Setting_autoPoVCollectablesList
Setting_autoPoVCollectAll | Setting | Storage() | "false" | Boolean | menu getset checked #autoPoVCollectAll
Setting_autoPoVCollectablesList | Setting | Storage() | "[]"
Setting_autoPowerPlaces | Setting | Storage() | "false" | Boolean | menu getset checked #autoPowerPlaces | new value: clears timer minPowerPlacesTime, deletes Temp_PopToStart, deletes Temp_PopUnableToStart
Setting_autoPowerPlacesAll | Setting | Storage() | "false" | Boolean | menu getset checked #autoPowerPlacesAll | new value: clears timer minPowerPlacesTime, deletes Temp_PopToStart, deletes Temp_PopUnableToStart
Setting_autoPowerPlacesIndexFilter | Setting | Storage() | "1;2;3" | menu getset value #autoPowerPlacesIndexFilter | new value: clears timer minPowerPlacesTime, deletes Temp_PopToStart, deletes Temp_PopUnableToStart
Setting_autoPowerPlacesInverted | Setting | Storage() | "false" | Boolean | menu getset checked #autoPowerPlacesInverted
Setting_autoPowerPlacesPrecision | Setting | Storage() | "false" | Boolean | menu getset checked #autoPowerPlacesPrecision
Setting_autoPowerPlacesWaitMax | Setting | Storage() | "false" | Boolean | menu getset checked #autoPowerPlacesWaitMax
Setting_autoQuest | Setting | Storage() | "false" | Boolean | menu getset checked #autoQuest | new value: deletes Temp_questRequirement
Setting_autoQuestThreshold | Setting | Storage() | "0" | menu getset value #autoQuestThreshold
Setting_autoSalary | Setting | Storage() | "false" | Boolean | menu getset checked #autoSalary | new value: clears timer nextSalaryTime
Setting_autoSalaryMinSalary | Setting | Storage() | "20000" | Long Integer | menu getset value #autoSalaryMinSalary | new value: clears timer nextSalaryTime
Setting_autoSeason | Setting | Storage() | "false" | Boolean | menu getset checked #autoSeason | new value: clears timer nextSeasonTime
Setting_autoSeasonBoostedOnly | Setting | Storage() | "false" | Boolean | menu getset checked #autoSeasonBoostedOnly
Setting_autoSeasonCollect | Setting | Storage() | "false" | Boolean | menu getset checked #autoSeasonCollect | change on: clears timer nextSeasonCollectTime, asks "Please select the collectables you want to be automatically collected." with 23 rewards, writes Setting_autoSeasonCollectablesList
Setting_autoSeasonCollectAll | Setting | Storage() | "false" | Boolean | menu getset checked #autoSeasonCollectAll
Setting_autoSeasonCollectablesList | Setting | Storage() | "[]"
Setting_autoSeasonIgnoreNoGirls | Setting | Storage() | "off" | valid /^(off|girl|girlAndSkin)$/ | menu getset value #seasonFocusSelector
Setting_autoSeasonMaxTier | Setting | Storage() | "false" | Boolean | menu getset checked #autoSeasonMaxTier
Setting_autoSeasonMaxTierHard | Setting | Storage() | "false" | Boolean | menu getset checked #autoSeasonMaxTierHard
Setting_autoSeasonMaxTierNb | Setting | Storage() | "63" | menu getset value #autoSeasonMaxTierNb
Setting_autoSeasonPassReds | Setting | Storage() | "false" | Boolean | menu getset checked #autoSeasonPassReds | koban
Setting_autoSeasonPreferLowMojo | Setting | Storage() | "false" | Boolean | menu getset checked #autoSeasonPreferLowMojo
Setting_autoSeasonRunThreshold | Setting | Storage() | "0" | menu getset value #autoSeasonRunThreshold
Setting_autoSeasonSkipLowMojo | Setting | Storage() | "true" | Boolean | menu getset checked #autoSeasonSkipLowMojo
Setting_autoSeasonThreshold | Setting | Storage() | "0" | menu getset value #autoSeasonThreshold
Setting_autoSeasonalBuyFreeCard | Setting | Storage() | "false" | Boolean | menu getset checked #autoSeasonalBuyFreeCard | new value: clears timer nextSeasonalCardCollectTime
Setting_autoSeasonalEventCollect | Setting | Storage() | "false" | Boolean | menu getset checked #autoSeasonalEventCollect | change on: clears timer nextSeasonalEventCollectTime, asks "Please select the collectables you want to be automatically collected." with 23 rewards, writes Setting_autoSeasonalEventCollectablesList
Setting_autoSeasonalEventCollectAll | Setting | Storage() | "false" | Boolean | menu getset checked #autoSeasonalEventCollectAll
Setting_autoSeasonalEventCollectablesList | Setting | Storage() | "[]"
Setting_autoSideQuest | Setting | Storage() | "false" | Boolean | menu getset checked #autoSideQuest
Setting_autoStats | Setting | Storage() | "500000000" | Long Integer | menu getset value #autoStats
Setting_autoStatsSwitch | Setting | Storage() | "false" | Boolean | menu getset checked #autoStatsSwitch
Setting_autoTrollBattle | Setting | Storage() | "false" | Boolean | menu getset checked #autoTrollBattle
Setting_autoTrollLoveRaidByPassThreshold | Setting | Storage() | "false" | Boolean | menu getset checked #autoTrollLoveRaidByPassThreshold
Setting_autoTrollMythicByPassParanoia | Setting | Storage() | "false" | Boolean | menu getset checked #autoTrollMythicByPassParanoia
Setting_autoTrollRunThreshold | Setting | Storage() | "0" | menu getset value #autoTrollRunThreshold
Setting_autoTrollSelectedIndex | Setting | Storage() | "0" | valid /^([0-9]|[1-9][0-9])$/ | menu getset value #autoTrollSelector
Setting_autoTrollThreshold | Setting | Storage() | "0" | menu getset value #autoTrollThreshold
Setting_autodpEventCollect | Setting | Storage() | "false" | Boolean | menu getset checked #autodpEventCollect | change on: clears timer nextDpEventCollectTime, asks "Please select the collectables you want to be automatically collected." with 23 rewards, writes Setting_autodpEventCollectablesList
Setting_autodpEventCollectAll | Setting | Storage() | "false" | Boolean | menu getset checked #autodpEventCollectAll
Setting_autodpEventCollectablesList | Setting | Storage() | "[]"
Setting_bossBangEvent | Setting | Storage() | "false" | Boolean | menu getset checked #bossBangEvent
Setting_bossBangMinTeam | Setting | Storage() | "5" | menu getset value #bossBangMinTeam
Setting_buyCombTimer | Setting | Storage() | "16" | menu getset value #buyCombTimer
Setting_buyCombat | Setting | Storage() | "false" | Boolean | menu getset checked #buyCombat | koban
Setting_buyLoveRaidCombat | Setting | Storage() | "false" | Boolean | menu getset checked #buyLoveRaidCombat | koban
Setting_buyMythicCombTimer | Setting | Storage() | "16" | menu getset value #buyMythicCombTimer
Setting_buyMythicCombat | Setting | Storage() | "false" | Boolean | menu getset checked #buyMythicCombat | koban
Setting_collectAllTimer | Setting | Storage() | "12" | valid /^([1-9][0-9]|[1-9])$/ | menu getset value #collectAllTimer
Setting_collectEventChest | Setting | Storage() | "false" | Boolean | menu getset checked #collectEventChest
Setting_compactDailyGoals | Setting | Storage() | "false" | Boolean | menu getset checked #compactDailyGoals
Setting_compactEndedContests | Setting | Storage() | "false" | Boolean | menu getset checked #compactEndedContests
Setting_compactMissions | Setting | Storage() | "false" | Boolean | menu getset checked #compactMissions
Setting_compactPowerPlace | Setting | Storage() | "false" | Boolean | menu getset checked #compactPowerPlace
Setting_eventTrollOrder | Setting | Storage() | "1;2;3;4;5;6;7;8;9;10;11;12;13;14;15;16;17;18;19;20" | menu getset value #eventTrollOrder
Setting_hideOwnedGirls | Setting | Storage() | "true" | Boolean | menu getset checked #hideOwnedGirls
Setting_invertMissions | Setting | Storage() | "false" | Boolean | menu getset checked #invertMissions
Setting_kobanBank | Setting | Storage() | "1000000" | Long Integer | menu getset value #kobanBank
Setting_leagueListDisplayPowerCalc | Setting | Storage() | "false" | Boolean | menu getset checked #leagueListDisplayPowerCalc | new value: deletes Temp_LeagueOpponentList
Setting_master | Setting | Storage() | "false" | Boolean | menu getset checked #master
Setting_maxAff | Setting | Storage() | "50000" | Long Integer | menu getset value #maxAff
Setting_maxExp | Setting | Storage() | "10000" | Long Integer | menu getset value #maxExp
Setting_menuCompact | Setting | localStorage | "false" | Boolean | menu getset checked #menuCompact
Setting_menuSingleColumn | Setting | localStorage | "false" | Boolean | menu getset checked #menuSingleColumn
Setting_minShardsX10 | Setting | Storage() | "10" | valid /^(\\d)+$/ | menu getset value #minShardsX10
Setting_minShardsX50 | Setting | Storage() | "50" | menu getset value #minShardsX50
Setting_mousePause | Setting | Storage() | "false" | Boolean | menu getset checked #mousePause
Setting_mousePauseTimeout | Setting | Storage() | "5000" | menu getset value #mousePauseTimeout
Setting_paranoia | Setting | Storage() | "true" | Boolean | menu getset checked #paranoia | new value: clears timer paranoiaSwitch
Setting_paranoiaSettings | Setting | Storage() | "140-320/Sleep:28800-30400|Active:250-460|Casual:1500-2700/6:Sleep|8:Casual|10:Active|12:Casual|14:Active|18:Casual|20:Active|22:Casual|24:Sleep"
Setting_paranoiaSpendsBefore | Setting | Storage() | "true" | Boolean | menu getset checked #paranoiaSpendsBefore
Setting_pipelineDiagnose | Setting | localStorage | "false" | Boolean | menu getset checked #pipelineDiagnose
Setting_plusEvent | Setting | Storage() | "false" | Boolean | menu getset checked #plusEvent
Setting_plusEventLoveRaidSandalWood | Setting | Storage() | "false" | Boolean | menu getset checked #plusEventLoveRaidSandalWood
Setting_plusEventMythic | Setting | Storage() | "false" | Boolean | menu getset checked #plusEventMythic
Setting_plusEventMythicSandalWood | Setting | Storage() | "false" | Boolean | menu getset checked #plusEventMythicSandalWood
Setting_plusEventSandalWood | Setting | Storage() | "false" | Boolean | menu getset checked #plusEventSandalWood
Setting_plusGirlSkins | Setting | Storage() | "false" | Boolean | menu getset checked #plusGirlSkins
Setting_plusLoveRaid | Setting | Storage() | "false" | Boolean | menu getset checked #plusLoveRaid | new value: clears timer nextLoveRaidTime, deletes Setting_autoLoveRaidSelectedIndex, deletes Temp_loveRaids
Setting_plusSkinSandalWood | Setting | Storage() | "false" | Boolean | menu getset checked #plusSkinSandalWood
Setting_safeSecondsForContest | Setting | Storage() | "120" | menu getset value #safeSecondsForContest
Setting_sandalwoodMinShardsThreshold | Setting | Storage() | "0" | menu getset value #sandalwoodMinShardsThreshold
Setting_saveDefaults | Setting | localStorage | no default
Setting_seasonDisplayPowerCalc | Setting | Storage() | "true" | Boolean | menu getset checked #seasonDisplayPowerCalc
Setting_settPerTab | Setting | localStorage | "false" | Boolean | menu getset checked #settPerTab
Setting_showAdsBack | Setting | Storage() | "true" | Boolean | menu getset checked #showAdsBack
Setting_showCalculatePower | Setting | Storage() | "true" | Boolean | menu getset checked #showCalculatePower
Setting_showClubButtonInPoa | Setting | Storage() | "true" | Boolean | menu getset checked #showClubButtonInPoa
Setting_showHaremAvatarMissingGirls | Setting | Storage() | "false" | Boolean | menu getset checked #showHaremAvatarMissingGirls
Setting_showHaremSkillsButtons | Setting | Storage() | "true" | Boolean | menu getset checked #showHaremSkillsButtons
Setting_showHaremTools | Setting | Storage() | "true" | Boolean | menu getset checked #showHaremTools
Setting_showInfo | Setting | Storage() | "true" | Boolean | menu getset checked #showInfo
Setting_showInfoLeft | Setting | Storage() | "false" | Boolean | menu getset checked #showInfoLeft
Setting_showMarketTools | Setting | Storage() | "false" | Boolean | menu getset checked #showMarketTools
Setting_showRewardsRecap | Setting | Storage() | "true" | Boolean | menu getset checked #showRewardsRecap
Setting_showTooltips | Setting | Storage() | "true" | Boolean | menu getset checked #showTooltips
Setting_spendKobans0 | Setting | Storage() | "false" | Boolean | menu getset checked #spendKobans0
Setting_sultryMysteriesAutoOpen | Setting | Storage() | "false" | Boolean | menu getset checked #sultryMysteriesAutoOpen | change on: clears timer eventSultryMysteryAutoOpen, asks "Please select the rewards that must be found before a new grid is generated. Selecting nothing means a new grid is generated as soon as 15 squares are open." with 8 rewards, writes Setting_sultryMysteriesAutoOpenCollectablesList
Setting_sultryMysteriesAutoOpenCollectablesList | Setting | Storage() | "[]"
Setting_sultryMysteriesEventRefreshShop | Setting | Storage() | "false" | Boolean | menu getset checked #sultryMysteriesEventRefreshShop
Setting_updateMarket | Setting | Storage() | "true" | Boolean | menu getset checked #updateMarket
Setting_useX10Fights | Setting | Storage() | "false" | Boolean | menu getset checked #useX10Fights | koban
Setting_useX10FightsAllowNormalEvent | Setting | Storage() | "false" | Boolean | menu getset checked #useX10FightsAllowNormalEvent
Setting_useX50Fights | Setting | Storage() | "false" | Boolean | menu getset checked #useX50Fights | koban
Setting_useX50FightsAllowNormalEvent | Setting | Storage() | "false" | Boolean | menu getset checked #useX50FightsAllowNormalEvent
Setting_waitforContest | Setting | Storage() | "true" | Boolean | menu getset checked #waitforContest | new value: clears timer contestRemainingTime, clears timer nextContestTime
Temp_CheckSpentPoints | Temp | sessionStorage | no default
Temp_Debug | Temp | sessionStorage | "false"
Temp_HaremSize | Temp | localStorage | no default | valid /{"count":(\\d)+,"count_date":(\\d)+}/
Temp_LastPageCalled | Temp | sessionStorage | no default
Temp_LeagueHumanLikeRun | Temp | sessionStorage | no default
Temp_LeagueOpponentList | Temp | sessionStorage | no default
Temp_Logging | Temp | sessionStorage | no default
Temp_MainWorld | Temp | localStorage | "0"
Temp_NextSwitch | Temp | sessionStorage | no default
Temp_PantheonHumanLikeRun | Temp | sessionStorage | no default
Temp_PentaDrillHumanLikeRun | Temp | sessionStorage | no default
Temp_PoAEndDate | Temp | localStorage | no default
Temp_PoGEndDate | Temp | localStorage | no default
Temp_PoVEndDate | Temp | localStorage | no default
Temp_PopTargeted | Temp | sessionStorage | no default
Temp_PopToStart | Temp | sessionStorage | no default
Temp_PopUnableToStart | Temp | sessionStorage | no default
Temp_SeasonEndDate | Temp | localStorage | no default
Temp_SeasonHumanLikeRun | Temp | sessionStorage | no default
Temp_SideAdventureWorldID | Temp | localStorage | "0"
Temp_Timers | Temp | sessionStorage | no default
Temp_Totalpops | Temp | sessionStorage | no default
Temp_TrollHumanLikeRun | Temp | sessionStorage | no default
Temp_activeBlockRun | Temp | sessionStorage | no default
Temp_autoChampsEventGirls | Temp | sessionStorage | no default
Temp_autoLoop | Temp | sessionStorage | "true"
Temp_autoLoopTimeMili | Temp | Storage() | "1000"
Temp_autoTrollBattleSaveQuest | Temp | sessionStorage | no default
Temp_awakeningGems | Temp | sessionStorage | no default
Temp_awakeningRefusals | Temp | sessionStorage | no default
Temp_awakeningRun | Temp | sessionStorage | no default
Temp_battlePowerRequired | Temp | sessionStorage | "0"
Temp_blessingsCache | Temp | localStorage | ""
Temp_blockAutoDisabled | Temp | localStorage | no default
Temp_blockCooldownUntil | Temp | sessionStorage | no default
Temp_blockFailureCount | Temp | localStorage | no default
Temp_blockFocus | Temp | sessionStorage | no default
Temp_boosterIdMap | Temp | sessionStorage | no default
Temp_boosterStatus | Temp | sessionStorage | no default
Temp_boosterStatusLastUpdate | Temp | sessionStorage | no default
Temp_bossBangTeamBuild | Temp | sessionStorage | no default
Temp_burst | Temp | sessionStorage | no default
Temp_champBuildTeam | Temp | sessionStorage | no default
Temp_charLevel | Temp | sessionStorage | no default
Temp_clubChampLimitReached | Temp | sessionStorage | "false"
Temp_currentlyAvailablePops | Temp | sessionStorage | no default
Temp_dailyGoalsList | Temp | sessionStorage | no default
Temp_eventGirl | Temp | sessionStorage | no default
Temp_eventMythicGirl | Temp | sessionStorage | no default
Temp_eventsGirlz | Temp | sessionStorage | no default
Temp_eventsGone | Temp | sessionStorage | no default
Temp_eventsList | Temp | sessionStorage | no default
Temp_featurePopupDismissCount | Temp | localStorage | "0"
Temp_featurePopupShown | Temp | localStorage | "0"
Temp_filteredGirlsList | Temp | sessionStorage | no default
Temp_forbiddenCount | Temp | sessionStorage | no default
Temp_forbiddenLastAt | Temp | localStorage | no default
Temp_gearKeepKeys | Setting | localStorage | "[]"
Temp_gearReopenArmorTab | Temp | sessionStorage | no default
Temp_gearSwapLog | Temp | localStorage | "[]"
Temp_gearUpgradeQueue | Temp | localStorage | "[]"
Temp_girlDefinitions | Temp | localStorage | ""
Temp_girlGearUpgradeQueue | Temp | localStorage | "[]"
Temp_haremGirlActions | Temp | sessionStorage | no default
Temp_haremGirlEnd | Temp | sessionStorage | no default
Temp_haremGirlLimit | Temp | sessionStorage | no default
Temp_haremGirlMode | Temp | sessionStorage | no default
Temp_haremGirlPayLast | Temp | sessionStorage | no default
Temp_haremMoneyOnStart | Temp | sessionStorage | "0"
Temp_haremTeam | Temp | sessionStorage | no default
Temp_haremTeamScrolls | Temp | sessionStorage | no default
Temp_haremTeamSettings | Temp | sessionStorage | no default
Temp_haveAff | Temp | sessionStorage | no default
Temp_haveBooster | Temp | sessionStorage | no default
Temp_haveExp | Temp | sessionStorage | no default
Temp_heroMaxLevel | Temp | localStorage | no default
Temp_hideBeatenOppo | Temp | Storage() | "0"
Temp_labyrinthDraws | Temp | sessionStorage | no default
Temp_labyrinthEditorStuck | Temp | sessionStorage | no default
Temp_lastActionPerformed | Temp | sessionStorage | "none"
Temp_lastNavTarget | Temp | sessionStorage | no default
Temp_leagueOpponentSnapshot | Temp | localStorage | ""
Temp_loveRaids | Temp | sessionStorage | no default
Temp_lseManualCollectAll | Temp | localStorage | "false"
Temp_menuOrder | Setting | localStorage | no default
Temp_menuSellPrefs | Setting | localStorage | "{}"
Temp_menuTab | Temp | sessionStorage | "global"
Temp_mouseLastActivity | Temp | sessionStorage | no default
Temp_mythicEquipConflicts | Temp | localStorage | no default
Temp_paranoiaLeagueBlocked | Temp | sessionStorage | no default
Temp_paranoiaPantheonBlocked | Temp | sessionStorage | no default
Temp_paranoiaQuestBlocked | Temp | sessionStorage | no default
Temp_paranoiaSpendings | Temp | sessionStorage | no default
Temp_pentaDrillLastSwap | Temp | sessionStorage | no default
Temp_pentaDrillTeamKeeps | Temp | localStorage | no default | survives reset
Temp_pentaDrillTeamXp | Temp | sessionStorage | no default
Temp_pinfo | Temp | sessionStorage | no default
Temp_pipelineLastRunAt | Temp | sessionStorage | no default
Temp_pipelineLogContext | Temp | localStorage | no default
Temp_pipelineOrder | Setting | localStorage | no default
Temp_poaManualCollectAll | Temp | localStorage | "false"
Temp_questEndSeen | Temp | sessionStorage | no default
Temp_questNextWorld | Temp | sessionStorage | no default
Temp_questRequirement | Temp | sessionStorage | "none"
Temp_sandalwoodFailure | Temp | sessionStorage | "0"
Temp_sandalwoodMaxUsages | Temp | sessionStorage | "11"
Temp_scriptversion | Temp | localStorage | "0"
Temp_seasonTarget | Temp | sessionStorage | no default
Temp_sideTrollsOpen | Temp | sessionStorage | no default
Temp_smStaleGridReload | Temp | sessionStorage | no default
Temp_storeContents | Temp | sessionStorage | no default
Temp_surveyDismissCount | Temp | localStorage | "0"
Temp_surveyLastHash | Temp | localStorage | no default
Temp_surveyShown | Temp | localStorage | "0"
Temp_teamTheme | Temp | localStorage | ""
Temp_trollPoints | Temp | sessionStorage | no default
Temp_trollWaitForEnergy | Temp | sessionStorage | no default
Temp_trollWithGirls | Temp | sessionStorage | no default
Temp_unknownPagesList | Temp | sessionStorage | no default
Temp_workPause | Temp | sessionStorage | no default"
`);
    });

    it("start with settPerTab: it decides which storage every later key uses", () => {
        expect(Object.keys(registry)[0]).toBe("HHAuto_Setting_settPerTab");
    });

    it("bind plusLoveRaid before the raid selection it deletes", () => {
        // getMenuValues walks the registry: switching plusLoveRaid deletes the
        // stored selection, and the selection's own turn writes the menu value
        // back. The other way round the selection would be lost.
        const keys = Object.keys(registry);
        expect(keys.indexOf("HHAuto_Setting_plusLoveRaid"))
            .toBeLessThan(keys.indexOf("HHAuto_Setting_autoLoveRaidSelectedIndex"));
    });
});
