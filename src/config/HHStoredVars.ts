// Registry of all stored variables (settings and temporary state) for HHAuto.
// Defines each variable's storage type (setting vs. temp), default value,
// validation regex, UI label, and type. Used by the settings menu and storage layer.
//
// Settings are declared with defineState (core/state/defineState.ts). The TK.
// entries are written by hand, the older form of the same thing.
// spec/config/stateRegistry.spec.ts holds every entry in place.
import { getTextForUI } from "../Helper/LanguageHelper";
// A dependency-free leaf, so this stays within ADR-008 rule 2 ("extract shared
// constants into dependency-free leaf modules") and adds no import cycle --
// unlike the PlaceOfPower edge the note below describes.
import { MYTHIC_LIST_RE } from "../Module/Booster.pure";
import { deleteStoredValue, getAndStoreCollectPreferences } from "../Helper/StorageHelper";
import { clearTimer } from "../Helper/TimerHelper";
import { defineState } from "../core/state/defineState";
import { stateRegistry } from "../core/state/stateRegistry";
import { booleanType, jsonType, listType, numberType, oneOfType, textType } from "../core/state/stateTypes";
import { HHStoredVarPrefixKey, SK, TK } from './StorageKeys';

// Local copy of PlaceOfPower.cleanTempPopToStart: deletes the temporary POP
// scheduling state so it is rebuilt after a PoP setting change. Importing
// PlaceOfPower here put a Module import into this config file and routed 253
// of the 348 baseline import cycles through the HHStoredVars -> PlaceOfPower
// edge (ARCH-001). Config must not depend on Modules.
function cleanTempPopToStart() {
    deleteStoredValue(HHStoredVarPrefixKey + TK.PopUnableToStart);
    deleteStoredValue(HHStoredVarPrefixKey + TK.PopToStart);
}

// The reward kinds the player ticked in a collectables popup.
const collectablesType = jsonType((value): value is string[] =>
    Array.isArray(value) && value.every((item) => typeof item === "string"));
// The player's own defaults: stored text by full key.
const userDefaultsType = jsonType((value): value is Record<string, string> =>
    typeof value === "object" && value !== null && !Array.isArray(value)
    && Object.values(value).every((item) => typeof item === "string"));

// The registry itself, under the name the readers know. It already holds
// settPerTab, which has to come first (core/state/stateRegistry.ts).
export const HHStoredVars: Record<string, any> = stateRegistry;
//Settings Vars
// Defined in the leaf module StorageKeys.ts; re-exported so the many
// `from "../config/HHStoredVars"` imports keep working unchanged.
export { HHStoredVarPrefixKey };
defineState({
    key: SK.autoAff, kind: "setting", type: numberType, default: 500000000,
    menu: { hasThousandsSeparators: true },
});
defineState({ key: SK.autoAffW, kind: "setting", type: booleanType, default: false, menu: {} });
defineState({ key: SK.autoBuyBoosters, kind: "setting", type: booleanType, default: false, isSpending: true, menu: {} });
defineState({
    // "code:amount" pairs since 8.10.2 (#1844). The default is the old
    // "B1;B2;B3;B4" filter times the old "Max Booster" default of 10, so a
    // fresh install behaves exactly as it did -- and buys nothing at all
    // until autoBuyBoosters is switched on, which defaults to false.
    key: SK.autoBuyBoostersFilter, kind: "setting", type: listType, default: ["B1:10", "B2:10", "B3:10", "B4:10"],
    menu: {},
});
defineState({ key: SK.autoEquipBoosters, kind: "setting", type: booleanType, default: false, menu: {} });
defineState({
    key: SK.autoEquipBoostersSlots, kind: "setting", type: listType, default: ["B1", "B2", "B3", "B4"], menu: {},
});
defineState({
    key: SK.autoEquipMythicBooster, kind: "setting", type: listType, default: [], isValid: MYTHIC_LIST_RE, menu: {},
});
defineState({
    key: SK.autoChamps, kind: "setting", type: booleanType, default: false,
    menu: { onNewValue: () => clearTimer('nextChampionTime') },
});
defineState({ key: SK.autoChampAlignTimer, kind: "setting", type: booleanType, default: false, menu: {} });
defineState({
    key: SK.autoChampsForceStart, kind: "setting", type: booleanType, default: false,
    menu: { onNewValue: () => clearTimer('nextChampionTime') },
});
defineState({
    key: SK.autoChampsFilter, kind: "setting", type: listType, default: ["1", "2", "3", "4", "5", "6"],
    menu: { onNewValue: () => clearTimer('nextChampionTime') },
});
defineState({ key: SK.autoChampsTeamLoop, kind: "setting", type: numberType, default: 10, menu: {} });
defineState({
    key: SK.autoChampsGirlThreshold, kind: "setting", type: numberType, default: 0,
    menu: { hasThousandsSeparators: true },
});
defineState({ key: SK.autoChampsTeamKeepSecondLine, kind: "setting", type: booleanType, default: false, menu: {} });
defineState({ key: SK.autoChampsUseEne, kind: "setting", type: booleanType, default: false, menu: {} });
defineState({ key: SK.autoBuildChampsTeam, kind: "setting", type: booleanType, default: false, menu: {} });
defineState({ key: SK.showClubButtonInPoa, kind: "setting", type: booleanType, default: true, menu: {} });
defineState({
    key: SK.autoClubChamp, kind: "setting", type: booleanType, default: false,
    menu: { onNewValue: () => clearTimer('nextClubChampionTime') },
});
defineState({ key: SK.autoClubChampMax, kind: "setting", type: numberType, default: 999, menu: {} });
defineState({
    key: SK.autoClubForceStart, kind: "setting", type: booleanType, default: false,
    menu: { onNewValue: () => clearTimer('nextClubChampionTime') },
});
defineState({
    key: SK.autoContest, kind: "setting", type: booleanType, default: false,
    menu: { onNewValue: () => clearTimer('nextContestCollectTime') },
});
defineState({ key: SK.compactEndedContests, kind: "setting", type: booleanType, default: false, menu: {} });
defineState({
    key: SK.autoExp, kind: "setting", type: numberType, default: 500000000,
    menu: { hasThousandsSeparators: true },
});
defineState({ key: SK.autoExpW, kind: "setting", type: booleanType, default: false, menu: {} });
defineState({
    key: SK.autoFreePachinko, kind: "setting", type: booleanType, default: false,
    menu: {
        onNewValue: () => {
            clearTimer('nextPachinkoTime');
            clearTimer('nextPachinko2Time');
            clearTimer('nextPachinkoEquipTime');
        },
    },
});
defineState({
    key: SK.autoLeagues, kind: "setting", type: booleanType, default: false,
    menu: { onNewValue: () => clearTimer('nextLeaguesTime') },
});
defineState({ key: SK.autoLeaguesAllowWinCurrent, kind: "setting", type: booleanType, default: false, menu: {} });
defineState({ key: SK.autoLeaguesCollect, kind: "setting", type: booleanType, default: false, menu: {} });
defineState({ key: SK.autoLeaguesBoostedOnly, kind: "setting", type: booleanType, default: false, menu: {} });
defineState({ key: SK.autoLeaguesRunThreshold, kind: "setting", type: numberType, default: 0, menu: {} });
defineState({ key: SK.autoLeaguesForceOneFight, kind: "setting", type: booleanType, default: false, menu: {} });
defineState({
    key: SK.leagueListDisplayPowerCalc, kind: "setting", type: booleanType, default: false,
    menu: { onNewValue: () => deleteStoredValue(HHStoredVarPrefixKey + TK.LeagueOpponentList) },
});
defineState({
    key: SK.autoLeaguesSelectedIndex, kind: "setting", type: numberType, default: 0, isValid: /^[0-9]$/,
    menu: { control: "selectedIndex", elementId: "autoLeaguesSelector" },
});
defineState({
    key: SK.autoLeaguesSortIndex, kind: "setting", type: numberType, default: 1, isValid: /^[0-9]$/,
    menu: {
        control: "selectedIndex",
        elementId: "autoLeaguesSortMode",
        onNewValue: () => deleteStoredValue(HHStoredVarPrefixKey + TK.LeagueOpponentList),
    },
});
defineState({ key: SK.autoLeaguesThreshold, kind: "setting", type: numberType, default: 0, menu: {} });
defineState({ key: SK.autoLeaguesSecurityThreshold, kind: "setting", type: numberType, default: 40, menu: {} });
defineState({ key: SK.compactMissions, kind: "setting", type: booleanType, default: false, menu: {} });
defineState({
    key: SK.autoMission, kind: "setting", type: booleanType, default: false,
    menu: { onNewValue: () => clearTimer('nextMissionTime') },
});
defineState({ key: SK.autoMissionCollect, kind: "setting", type: booleanType, default: false, menu: {} });
defineState({ key: SK.autoMissionKFirst, kind: "setting", type: booleanType, default: false, menu: {} });
defineState({ key: SK.invertMissions, kind: "setting", type: booleanType, default: false, menu: {} });
defineState({ key: SK.compactPowerPlace, kind: "setting", type: booleanType, default: false, menu: {} });
defineState({
    key: SK.autoPowerPlaces, kind: "setting", type: booleanType, default: false,
    menu: {
        onNewValue: () => {
            clearTimer('minPowerPlacesTime');
            cleanTempPopToStart();
        },
    },
});
defineState({
    key: SK.autoPowerPlacesAll, kind: "setting", type: booleanType, default: false,
    menu: {
        onNewValue: () => {
            clearTimer('minPowerPlacesTime');
            cleanTempPopToStart();
        },
    },
});
defineState({ key: SK.autoPowerPlacesPrecision, kind: "setting", type: booleanType, default: false, menu: {} });
defineState({ key: SK.autoPowerPlacesInverted, kind: "setting", type: booleanType, default: false, menu: {} });
defineState({ key: SK.autoPowerPlacesWaitMax, kind: "setting", type: booleanType, default: false, menu: {} });
defineState({
    key: SK.autoPowerPlacesIndexFilter, kind: "setting", type: listType, default: ["1", "2", "3"],
    menu: {
        onNewValue: () => {
            clearTimer('minPowerPlacesTime');
            cleanTempPopToStart();
        },
    },
});
defineState({
    key: SK.autoQuest, kind: "setting", type: booleanType, default: false,
    menu: { onNewValue: () => deleteStoredValue(HHStoredVarPrefixKey + TK.questRequirement) },
});
defineState({ key: SK.autoSideQuest, kind: "setting", type: booleanType, default: false, menu: {} });
defineState({ key: SK.autoQuestThreshold, kind: "setting", type: numberType, default: 0, menu: {} });
defineState({
    key: SK.autoSalary, kind: "setting", type: booleanType, default: false,
    menu: { onNewValue: () => clearTimer('nextSalaryTime') },
});
defineState({
    key: SK.autoSalaryMinSalary, kind: "setting", type: numberType, default: 20000,
    menu: { hasThousandsSeparators: true, onNewValue: () => clearTimer('nextSalaryTime') },
});
defineState({
    key: SK.autoSeason, kind: "setting", type: booleanType, default: false,
    menu: { onNewValue: () => clearTimer('nextSeasonTime') },
});
defineState({
    key: SK.autoSeasonCollect, kind: "setting", type: booleanType, default: false,
    menu: {
        onSwitchedOn: () => {
            getAndStoreCollectPreferences(HHStoredVarPrefixKey + SK.autoSeasonCollectablesList);
            clearTimer('nextSeasonCollectTime');
        },
    },
});
defineState({ key: SK.autoSeasonCollectAll, kind: "setting", type: booleanType, default: false, menu: {} });
defineState({
    key: SK.autoSeasonFocus, kind: "setting", type: oneOfType("off", "girl", "girlAndSkin"), default: "off",
    menu: { elementId: "seasonFocusSelector" },
});
defineState({ key: SK.seasonDisplayPowerCalc, kind: "setting", type: booleanType, default: true, menu: {} });
defineState({ key: SK.autoSeasonCollectablesList, kind: "setting", type: collectablesType, default: [] });
defineState({ key: SK.autoSeasonPassReds, kind: "setting", type: booleanType, default: false, isSpending: true, menu: {} });
defineState({ key: SK.autoSeasonThreshold, kind: "setting", type: numberType, default: 0, menu: {} });
defineState({ key: SK.autoSeasonRunThreshold, kind: "setting", type: numberType, default: 0, menu: {} });
defineState({ key: SK.autoSeasonMaxTier, kind: "setting", type: booleanType, default: false, menu: {} });
defineState({ key: SK.autoSeasonMaxTierNb, kind: "setting", type: numberType, default: 63, menu: {} });
defineState({ key: SK.autoSeasonMaxTierHard, kind: "setting", type: booleanType, default: false, menu: {} });
defineState({ key: SK.autoSeasonBoostedOnly, kind: "setting", type: booleanType, default: false, menu: {} });
defineState({ key: SK.autoSeasonSkipLowMojo, kind: "setting", type: booleanType, default: true, menu: {} });
defineState({ key: SK.autoSeasonPreferLowMojo, kind: "setting", type: booleanType, default: false, menu: {} });
defineState({
    key: SK.autoPentaDrill, kind: "setting", type: booleanType, default: false,
    menu: { onNewValue: () => clearTimer('nextPentaDrillTime') },
});
defineState({
    key: SK.autoPentaDrillCollect, kind: "setting", type: booleanType, default: false,
    menu: {
        onSwitchedOn: () => {
            getAndStoreCollectPreferences(HHStoredVarPrefixKey + SK.autoPentaDrillCollectablesList);
            clearTimer('nextPentaDrillCollectTime');
        },
    },
});
defineState({ key: SK.autoPentaDrillCollectAll, kind: "setting", type: booleanType, default: false, menu: {} });
defineState({ key: SK.autoPentaDrillCollectablesList, kind: "setting", type: collectablesType, default: [] });
defineState({ key: SK.autoPentaDrillThreshold, kind: "setting", type: numberType, default: 0, menu: {} });
defineState({ key: SK.autoPentaDrillRunThreshold, kind: "setting", type: numberType, default: 0, menu: {} });
defineState({
    key: SK.autoPentaDrillDelay, kind: "setting", type: numberType, default: 6, isValid: /^(1[0-9]|20|[3-9])$/,
    menu: {},
});
defineState({ key: SK.autoPentaDrillBoostedOnly, kind: "setting", type: booleanType, default: false, menu: {} });
defineState({
    key: SK.autoStats, kind: "setting", type: numberType, default: 500000000,
    menu: { hasThousandsSeparators: true },
});
defineState({ key: SK.autoStatsSwitch, kind: "setting", type: booleanType, default: false, menu: {} });
defineState({ key: SK.autoTrollBattle, kind: "setting", type: booleanType, default: false, menu: {} });
defineState({ key: SK.autoTrollMythicByPassParanoia, kind: "setting", type: booleanType, default: false, menu: {} });
defineState({
    key: SK.autoTrollSelectedIndex, kind: "setting", type: numberType, default: 0, isValid: /^([0-9]|[1-9][0-9])$/,
    menu: { elementId: "autoTrollSelector" },
});
defineState({ key: SK.autoTrollThreshold, kind: "setting", type: numberType, default: 0, menu: {} });
defineState({ key: SK.autoTrollRunThreshold, kind: "setting", type: numberType, default: 0, menu: {} });
defineState({ key: SK.autoChampsForceStartEventGirl, kind: "setting", type: booleanType, default: false, menu: {} });
defineState({ key: SK.buyCombat, kind: "setting", type: booleanType, default: false, isSpending: true, menu: {} });
defineState({ key: SK.buyCombTimer, kind: "setting", type: numberType, default: 16, menu: {} });
defineState({ key: SK.buyMythicCombat, kind: "setting", type: booleanType, default: false, isSpending: true, menu: {} });
defineState({ key: SK.buyMythicCombTimer, kind: "setting", type: numberType, default: 16, menu: {} });
defineState({
    key: SK.autoFreeBundlesCollect, kind: "setting", type: booleanType, default: false,
    menu: {
        onSwitchedOn: () => {
            getAndStoreCollectPreferences(HHStoredVarPrefixKey + SK.autoFreeBundlesCollectablesList, getTextForUI("menuDailyCollectableText","elementText"));
            clearTimer('nextFreeBundlesCollectTime');
        },
    },
});
defineState({ key: SK.autoFreeBundlesCollectablesList, kind: "setting", type: collectablesType, default: [] });
defineState({
    key: SK.waitforContest, kind: "setting", type: booleanType, default: true,
    menu: {
        onNewValue: () => {
            clearTimer('contestRemainingTime');
            clearTimer('nextContestTime');
        },
    },
});
defineState({ key: SK.safeSecondsForContest, kind: "setting", type: numberType, default: 120, menu: {} });
defineState({ key: SK.mousePause, kind: "setting", type: booleanType, default: false, menu: {} });
defineState({ key: SK.mousePauseTimeout, kind: "setting", type: numberType, default: 5000, menu: {} });
defineState({
    key: SK.collectAllTimer, kind: "setting", type: numberType, default: 12, isValid: /^([1-9][0-9]|[1-9])$/,
    menu: {},
});
defineState({
    key: SK.eventTrollOrder, kind: "setting", type: listType,
    default: ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12", "13", "14", "15", "16", "17", "18", "19", "20"],
    menu: {},
});
defineState({ key: SK.autoBuyTrollNumber, kind: "setting", type: listType, default: ["20"], menu: {} });
defineState({ key: SK.autoBuyMythicTrollNumber, kind: "setting", type: listType, default: ["20"], menu: {} });
defineState({ key: SK.master, kind: "setting", type: booleanType, default: false, menu: {} });
defineState({
    key: SK.maxAff, kind: "setting", type: numberType, default: 50000,
    menu: { hasThousandsSeparators: true },
});
// Replaced by the amounts in autoBuyBoostersFilter (#1844). The key stays
// registered for one release so the migration in StartService can delete the
// stored value -- deleteStoredValue is a no-op for an unregistered key, so
// removing the entry outright would strand the value. Remove it entirely in
// the release after.
//
// Deliberately WITHOUT a default and without a menu entry. setDefaults
// re-creates every registered key that has a default and is missing, on every
// page load, so leaving the default in place had the migration delete the key
// and setDefaults put it straight back -- once per page load, forever, with a
// log line each time. Seen in a live log. With no default, the "else"
// branch of setDefaults applies: nothing is created, and a forced run removes
// the key instead.
defineState({ key: SK.maxBooster, kind: "setting", type: { ...numberType, valueType: "Long Integer" } });
defineState({
    key: SK.maxExp, kind: "setting", type: numberType, default: 10000,
    menu: { hasThousandsSeparators: true },
});
defineState({ key: SK.minShardsX10, kind: "setting", type: numberType, default: 10, isValid: /^(\d)+$/, menu: {} });
defineState({ key: SK.minShardsX50, kind: "setting", type: numberType, default: 50, menu: {} });
defineState({ key: SK.sandalwoodMinShardsThreshold, kind: "setting", type: numberType, default: 0, menu: {} });
HHStoredVars[HHStoredVarPrefixKey + TK.sandalwoodMaxUsages] =
    {
    default:"11",
    storage:"sessionStorage",
    HHType:"Temp",
    valueType:"Small Integer",
    getMenu:false,
    setMenu:false,
    menuType:"value",
    kobanUsing:false
};
// Mythic boosters the game refused with a "conflicts with another mythic
// booster" popup, keyed by identifier with the equipped-mythic signature at
// refusal time. Survives page navigations (the userscript restarts on every
// page) so a permanently conflicting booster is not re-tried every cycle --
// it is re-tried as soon as the equipped mythic loadout changes.
// localStorage, not session: this is *learned* knowledge. The game gives no
// machine-readable statement of what a mythic booster does -- every stat field
// on a mythic item is 0, unlike the legendary boosters -- so which ones clash
// can only be found out by being refused, and each refusal costs a request, a
// popup and a page reload. Throwing that away when the tab closes meant
// re-discovering the same clashes in every new session. The entry prunes
// itself once the booster it clashed with is no longer equipped, so a stale
// one cannot outlive its reason.
HHStoredVars[HHStoredVarPrefixKey + TK.mythicEquipConflicts] =
    {
    storage:"localStorage",
    HHType:"Temp"
};
defineState({ key: SK.updateMarket, kind: "setting", type: booleanType, default: true, menu: {} });
defineState({
    key: SK.paranoia, kind: "setting", type: booleanType, default: true,
    menu: { onNewValue: () => clearTimer('paranoiaSwitch') },
});
defineState({
    key: SK.paranoiaSettings, kind: "setting", type: textType,
    default: "140-320/Sleep:28800-30400|Active:250-460|Casual:1500-2700/6:Sleep|8:Casual|10:Active|12:Casual|14:Active|18:Casual|20:Active|22:Casual|24:Sleep",
});
defineState({ key: SK.paranoiaSpendsBefore, kind: "setting", type: booleanType, default: true, menu: {} });
defineState({ key: SK.plusGirlSkins, kind: "setting", type: booleanType, default: false, menu: {} });
// Sandalwood during the skin phase (#1843). Off by default: it spends a mythic
// booster, which nobody should get without asking. The three per-path Equip
// Sandalwood switches cover the girl phase; this one covers what comes after.
defineState({ key: SK.plusSkinSandalWood, kind: "setting", type: booleanType, default: false, menu: {} });
defineState({ key: SK.autoTrollLoveRaidByPassThreshold, kind: "setting", type: booleanType, default: false, menu: {} });
defineState({
    key: SK.plusLoveRaidMythic, kind: "setting", type: oneOfType("off", "exact3", "min3", "exact5"), default: "off",
    menu: { elementId: "raidStarsSelector" },
});
defineState({
    key: SK.plusLoveRaid, kind: "setting", type: booleanType, default: false,
    menu: {
        onNewValue: () => {
            clearTimer('nextLoveRaidTime');
            deleteStoredValue(HHStoredVarPrefixKey + TK.loveRaids);
            deleteStoredValue(HHStoredVarPrefixKey + SK.autoLoveRaidSelectedIndex);
        },
    },
});
defineState({
    key: SK.autoLoveRaidSelectedIndex, kind: "setting", type: textType, default: "0", isValid: /^(0|first|\d+_\d+)$/,
    menu: { elementId: "loveRaidSelector" },
});
defineState({ key: SK.buyLoveRaidCombat, kind: "setting", type: booleanType, default: false, isSpending: true, menu: {} });
defineState({ key: SK.autoBuyLoveRaidTrollNumber, kind: "setting", type: listType, default: ["20"], menu: {} });
defineState({ key: SK.plusEventLoveRaidSandalWood, kind: "setting", type: booleanType, default: false, menu: {} });
defineState({ key: SK.plusEvent, kind: "setting", type: booleanType, default: false, menu: {} });
defineState({ key: SK.plusEventMythic, kind: "setting", type: booleanType, default: false, menu: {} });
defineState({ key: SK.plusEventSandalWood, kind: "setting", type: booleanType, default: false, menu: {} });
defineState({ key: SK.plusEventMythicSandalWood, kind: "setting", type: booleanType, default: false, menu: {} });
defineState({
    key: SK.autodpEventCollect, kind: "setting", type: booleanType, default: false,
    menu: {
        onSwitchedOn: () => {
            getAndStoreCollectPreferences(HHStoredVarPrefixKey + SK.autodpEventCollectablesList);
            clearTimer('nextdpEventCollectTime');
        },
    },
});
defineState({ key: SK.autodpEventCollectablesList, kind: "setting", type: collectablesType, default: [] });
defineState({ key: SK.autodpEventCollectAll, kind: "setting", type: booleanType, default: false, menu: {} });
defineState({
    key: SK.autoLivelySceneEventCollect, kind: "setting", type: booleanType, default: false,
    menu: {
        onSwitchedOn: () => {
            getAndStoreCollectPreferences(HHStoredVarPrefixKey + SK.autoLivelySceneEventCollectablesList);
            clearTimer('nextLivelySceneEventCollectTime');
        },
    },
});
defineState({ key: SK.autoLivelySceneEventCollectablesList, kind: "setting", type: collectablesType, default: [] });
defineState({ key: SK.autoLivelySceneEventCollectAll, kind: "setting", type: booleanType, default: false, menu: {} });
defineState({ key: SK.bossBangEvent, kind: "setting", type: booleanType, default: false, menu: {} });
defineState({ key: SK.bossBangMinTeam, kind: "setting", type: numberType, default: 5, menu: {} });
defineState({ key: SK.sultryMysteriesEventRefreshShop, kind: "setting", type: booleanType, default: false, menu: {} });
defineState({
    key: SK.sultryMysteriesAutoOpen, kind: "setting", type: booleanType, default: false,
    menu: {
        onSwitchedOn: () => {
            getAndStoreCollectPreferences(HHStoredVarPrefixKey + SK.sultryMysteriesAutoOpenCollectablesList, getTextForUI("sultryMysteriesAutoOpenCollectableText","elementText"), "sultryMysteriesRewardsList");
            clearTimer('eventSultryMysteryAutoOpen');
        },
    },
});
defineState({ key: SK.sultryMysteriesAutoOpenCollectablesList, kind: "setting", type: collectablesType, default: [] });
defineState({ key: SK.collectEventChest, kind: "setting", type: booleanType, default: false, menu: {} });
defineState({ key: SK.AllMaskRewards, kind: "setting", type: booleanType, default: false, menu: {} });
defineState({
    key: SK.autoSeasonalBuyFreeCard, kind: "setting", type: booleanType, default: false,
    menu: { onNewValue: () => clearTimer('nextSeasonalCardCollectTime') },
});
defineState({ key: SK.showCalculatePower, kind: "setting", type: booleanType, default: true, menu: {} });
defineState({ key: SK.showAdsBack, kind: "setting", type: booleanType, default: true, menu: {} });
defineState({
    key: SK.autoAdsClick, kind: "setting", type: booleanType, default: false,
    menu: {
        onSwitchedOn: () => {
            // Re-check reward ads promptly once the user enables it.
            clearTimer('nextAdsTime');
        },
    },
});
defineState({ key: SK.showRewardsRecap, kind: "setting", type: booleanType, default: true, menu: {} });
defineState({ key: SK.hideOwnedGirls, kind: "setting", type: booleanType, default: true, menu: {} });
defineState({ key: SK.showInfo, kind: "setting", type: booleanType, default: true, menu: {} });
defineState({ key: SK.showInfoLeft, kind: "setting", type: booleanType, default: false, menu: {} });
defineState({ key: SK.showHaremAvatarMissingGirls, kind: "setting", type: booleanType, default: false, menu: {} });
defineState({ key: SK.showHaremTools, kind: "setting", type: booleanType, default: true, menu: {} });
defineState({ key: SK.showHaremSkillsButtons, kind: "setting", type: booleanType, default: true, menu: {} });
defineState({ key: SK.showMarketTools, kind: "setting", type: booleanType, default: false, menu: {} });
// Settings-menu layout: false = tab rail (default), true = every area stacked
// in one scrolling list (#1834). localStorage so the choice does not depend on
// settPerTab -- it describes the menu, not the automation.
defineState({
    key: SK.menuSingleColumn, kind: "setting", type: booleanType, default: false, storage: "localStorage", menu: {},
});
// Denser rows and smaller type in the settings panel (#1834). The panel is a
// fixed 820x540 CSS px inside the game's transformed container, so a bigger
// screen renders it LARGER, not fuller -- more options per screen can only come
// from less space per row. localStorage for the same reason as menuSingleColumn:
// it describes the menu, not the automation.
defineState({
    key: SK.menuCompact, kind: "setting", type: booleanType, default: false, storage: "localStorage", menu: {},
});
defineState({ key: SK.showTooltips, kind: "setting", type: booleanType, default: true, menu: {} });
defineState({ key: SK.spendKobans0, kind: "setting", type: booleanType, default: false, menu: {} });
defineState({
    key: SK.kobanBank, kind: "setting", type: numberType, default: 1000000,
    menu: { hasThousandsSeparators: true },
});
defineState({ key: SK.useX10Fights, kind: "setting", type: booleanType, default: false, isSpending: true, menu: {} });
defineState({ key: SK.useX10FightsAllowNormalEvent, kind: "setting", type: booleanType, default: false, menu: {} });
defineState({ key: SK.useX50Fights, kind: "setting", type: booleanType, default: false, isSpending: true, menu: {} });
defineState({ key: SK.useX50FightsAllowNormalEvent, kind: "setting", type: booleanType, default: false, menu: {} });
defineState({ key: SK.saveDefaults, kind: "setting", type: userDefaultsType, storage: "localStorage" });
defineState({
    key: SK.autoPantheon, kind: "setting", type: booleanType, default: false,
    menu: { onNewValue: () => clearTimer('nextPantheonTime') },
});
defineState({ key: SK.autoPantheonThreshold, kind: "setting", type: numberType, default: 0, menu: {} });
defineState({ key: SK.autoPantheonRunThreshold, kind: "setting", type: numberType, default: 0, menu: {} });
defineState({ key: SK.autoPantheonBoostedOnly, kind: "setting", type: booleanType, default: false, menu: {} });
defineState({
    key: SK.autoLabyrinth, kind: "setting", type: booleanType, default: false,
    menu: { onNewValue: () => clearTimer('nextLabyrinthTime') },
});
defineState({ key: SK.autoLabySweep, kind: "setting", type: booleanType, default: false, menu: {} });
defineState({ key: SK.autoLabyCustomTeamBuilder, kind: "setting", type: booleanType, default: false, menu: {} });
// Retired "Hard mode" switch, replaced by the "Most red" path. Registered
// only so that the migration in StartService can read and delete the stored
// value (getStoredValue and deleteStoredValue ignore unregistered keys).
// Without a default and a menu entry, setDefaults does not recreate it -- the
// same pattern as maxBooster.
defineState({ key: SK.autoLabyHard, kind: "setting", type: booleanType });
defineState({
    key: SK.autoLabyPath, kind: "setting", type: oneOfType("off", "treasure", "red", "safe", "xp", "kisses"),
    default: "off",
    menu: { elementId: "autoLabyPath" },
});
defineState({
    key: SK.autoLabyDifficultyIndex, kind: "setting", type: numberType, default: 0, isValid: /^[0-9]$/,
    menu: { control: "selectedIndex", elementId: "autoLabyDifficulty" },
});
defineState({
    key: SK.autoSeasonalEventCollect, kind: "setting", type: booleanType, default: false,
    menu: {
        onSwitchedOn: () => {
            getAndStoreCollectPreferences(HHStoredVarPrefixKey + SK.autoSeasonalEventCollectablesList);
            clearTimer('nextSeasonalEventCollectTime');
        },
    },
});
defineState({ key: SK.autoSeasonalEventCollectAll, kind: "setting", type: booleanType, default: false, menu: {} });
defineState({ key: SK.autoSeasonalEventCollectablesList, kind: "setting", type: collectablesType, default: [] });
defineState({
    key: SK.autoPoVCollect, kind: "setting", type: booleanType, default: false,
    menu: {
        onSwitchedOn: () => {
            getAndStoreCollectPreferences(HHStoredVarPrefixKey + SK.autoPoVCollectablesList);
            clearTimer('nextPoVCollectTime');
        },
    },
});
defineState({ key: SK.autoPoVCollectAll, kind: "setting", type: booleanType, default: false, menu: {} });
defineState({ key: SK.autoPoVCollectablesList, kind: "setting", type: collectablesType, default: [] });
defineState({
    key: SK.autoPoGCollect, kind: "setting", type: booleanType, default: false,
    menu: {
        onSwitchedOn: () => {
            getAndStoreCollectPreferences(HHStoredVarPrefixKey + SK.autoPoGCollectablesList);
            clearTimer('nextPoGCollectTime');
        },
    },
});
defineState({ key: SK.autoPoGCollectAll, kind: "setting", type: booleanType, default: false, menu: {} });
defineState({ key: SK.autoPoGCollectablesList, kind: "setting", type: collectablesType, default: [] });
defineState({
    key: SK.autoPoACollect, kind: "setting", type: booleanType, default: false,
    menu: {
        onSwitchedOn: () => {
            getAndStoreCollectPreferences(HHStoredVarPrefixKey + SK.autoPoACollectablesList);
            clearTimer('nextPoACollectTime');
        },
    },
});
defineState({ key: SK.autoPoACollectAll, kind: "setting", type: booleanType, default: false, menu: {} });
defineState({ key: SK.autoPoACollectablesList, kind: "setting", type: collectablesType, default: [] });
defineState({ key: SK.autoDailyGoals, kind: "setting", type: booleanType, default: false, menu: {} });
defineState({ key: SK.compactDailyGoals, kind: "setting", type: booleanType, default: false, menu: {} });
defineState({
    key: SK.autoDailyGoalsCollect, kind: "setting", type: booleanType, default: false,
    menu: {
        onSwitchedOn: () => {
            getAndStoreCollectPreferences(HHStoredVarPrefixKey + SK.autoDailyGoalsCollectablesList, getTextForUI("menuDailyCollectableText","elementText"));
            clearTimer('nextDailyGoalsCollectTime');
        },
    },
});
defineState({ key: SK.autoDailyGoalsCollectablesList, kind: "setting", type: collectablesType, default: [] });
// Temp vars
HHStoredVars[HHStoredVarPrefixKey + TK.scriptversion] =
{
    default: "0",
    storage: "localStorage",
    HHType: "Temp"
};
HHStoredVars[HHStoredVarPrefixKey + TK.autoLoop] =
    {
    default:"true",
    storage:"sessionStorage",
    HHType:"Temp"
};
HHStoredVars[HHStoredVarPrefixKey + TK.battlePowerRequired] =
    {
    default:"0",
    storage:"sessionStorage",
    HHType:"Temp"
};
HHStoredVars[HHStoredVarPrefixKey + TK.dailyGoalsList] =
{
    storage: "sessionStorage",
    HHType: "Temp"
};
HHStoredVars[HHStoredVarPrefixKey + TK.lastActionPerformed] =
    {
    default:"none",
    storage:"sessionStorage",
    HHType:"Temp"
};
HHStoredVars[HHStoredVarPrefixKey + TK.questRequirement] =
    {
    default:"none",
    storage:"sessionStorage",
    HHType:"Temp"
};
HHStoredVars[HHStoredVarPrefixKey + TK.autoLoopTimeMili] =
    {
    default:"1000",
    storage:"Storage()",
    HHType:"Temp"
};
HHStoredVars[HHStoredVarPrefixKey + TK.freshStart] =
    {
    default:"no",
    storage:"Storage()",
    HHType:"Temp"
};
HHStoredVars[HHStoredVarPrefixKey + TK.Logging] =
    {
    storage:"sessionStorage",
    HHType:"Temp"
};
HHStoredVars[HHStoredVarPrefixKey + TK.Debug] =
    {
    default: "false",
    storage: "sessionStorage",
    valueType: "Boolean",
    HHType:"Temp"
};
HHStoredVars[HHStoredVarPrefixKey + TK.autoTrollBattleSaveQuest] =
    {
    storage:"sessionStorage",
    HHType:"Temp"
};
HHStoredVars[HHStoredVarPrefixKey + TK.burst] =
    {
    storage:"sessionStorage",
    HHType:"Temp"
};
HHStoredVars[HHStoredVarPrefixKey + TK.charLevel] =
    {
    storage:"sessionStorage",
    HHType:"Temp"
};
// localStorage, not sessionStorage: the highest level seen has to survive a
// new tab. Stored with the hero id, so it only counts for that account; for
// one account it only grows.
HHStoredVars[HHStoredVarPrefixKey + TK.heroMaxLevel] =
    {
    storage:"localStorage",
    HHType:"Temp"
};
HHStoredVars[HHStoredVarPrefixKey + TK.filteredGirlsList] =
    {
    storage:"sessionStorage",
    HHType:"Temp"
};
HHStoredVars[HHStoredVarPrefixKey + TK.haremGirlActions] =
    {
    storage:"sessionStorage",
    HHType:"Temp"
};
HHStoredVars[HHStoredVarPrefixKey + TK.haremGirlMode] =
    {
    storage:"sessionStorage",
    HHType:"Temp"
};
HHStoredVars[HHStoredVarPrefixKey + TK.haremMoneyOnStart] =
{
    default: "0",
    storage: "sessionStorage",
    HHType: "Temp"
};
HHStoredVars[HHStoredVarPrefixKey + TK.haremGirlPayLast] =
    {
    storage:"sessionStorage",
    HHType:"Temp"
};
HHStoredVars[HHStoredVarPrefixKey + TK.haremGirlEnd] =
    {
    storage:"sessionStorage",
    HHType:"Temp"
};
HHStoredVars[HHStoredVarPrefixKey + TK.haremGirlLimit] =
    {
    storage:"sessionStorage",
    HHType:"Temp"
};
HHStoredVars[HHStoredVarPrefixKey + TK.haremTeam] =
    {
    storage:"sessionStorage",
    HHType:"Temp"
};
HHStoredVars[HHStoredVarPrefixKey + TK.haremTeamScrolls] =
    {
    storage:"sessionStorage",
    HHType:"Temp"
};
HHStoredVars[HHStoredVarPrefixKey + TK.haremTeamSettings] =
    {
    storage:"sessionStorage",
    HHType:"Temp"
};
HHStoredVars[HHStoredVarPrefixKey + TK.blessingsCache] =
    {
    default:"",
    storage:"localStorage",
    HHType:"Temp"
};
// The girls' definition caracs from the harem list. localStorage: they never
// change for a girl, and reading them costs one request per 24 girls.
HHStoredVars[HHStoredVarPrefixKey + TK.girlDefinitions] =
    {
    default:"",
    storage:"localStorage",
    HHType:"Temp"
};
// Collapsed state of the team-selection summary on the edit-team page.
// localStorage: "Unequip All" reloads the page, and the player should not
// have to fold the panel away again on every pass through the workflow.
HHStoredVars[HHStoredVarPrefixKey + TK.teamInfoCollapsed] =
    {
    default:"false",
    storage:"localStorage",
    HHType:"Temp"
};
// Written by TeamModule when a team is fielded, read by EquipmentGear on the
// market page. localStorage, not session: team and market are separate visits
// and the theme has to survive the trip.
HHStoredVars[HHStoredVarPrefixKey + TK.teamTheme] =
    {
    default:"",
    storage:"localStorage",
    HHType:"Temp"
};
// Set before HH Gear reloads the market; the reloaded page opens My Hero on
// Boosters, so the gear module clicks the armor tab once and clears it.
HHStoredVars[HHStoredVarPrefixKey + TK.gearReopenArmorTab] =
    {
    storage:"sessionStorage",
    HHType:"Temp"
};
HHStoredVars[HHStoredVarPrefixKey + TK.gearSwapLog] =
    {
    default:"[]",
    storage:"localStorage",
    HHType:"Temp"
};
// Empty unless the player pressed "Upgrade Gear": the automation on the
// upgrade page does nothing at all while this is empty.
HHStoredVars[HHStoredVarPrefixKey + TK.gearUpgradeQueue] =
    {
    default:"[]",
    storage:"localStorage",
    HHType:"Temp"
};
// The same for "Level-up gear" on the team page; its own key so the market
// and the girl page, which hand the two runs on, never take the other's.
HHStoredVars[HHStoredVarPrefixKey + TK.girlGearUpgradeQueue] =
    {
    default:"[]",
    storage:"localStorage",
    HHType:"Temp"
};
// The pieces "Mark Keepers" decided to keep, as level-independent identity
// keys (see EquipmentKeepService.keepKey). localStorage and HHType Setting for
// the same reason as pipelineOrder: it is a user decision, so it has to
// survive "clear temp storage" and belongs in the settings export. It is what
// lets the marks reappear on the upgrade page, which is a different page and
// where the material is actually picked.
HHStoredVars[HHStoredVarPrefixKey + TK.gearKeepKeys] =
    {
    default:"[]",
    storage:"localStorage",
    HHType:"Setting"
};
// What the sell dialog on the market remembers for the next visit: the
// amount to load, the amount to sell and the locks (Shop.pure.ts,
// SellMenuPrefs). A user decision like gearKeepKeys, hence localStorage and
// HHType Setting: it survives "clear temp storage" and is in the export.
HHStoredVars[HHStoredVarPrefixKey + TK.menuSellPrefs] =
    {
    default:"{}",
    storage:"localStorage",
    HHType:"Setting"
};
HHStoredVars[HHStoredVarPrefixKey + TK.loveRaids] =
    {
    storage:"sessionStorage",
    HHType:"Temp"
};
HHStoredVars[HHStoredVarPrefixKey + TK.eventsGirlz] =
    {
    storage:"sessionStorage",
    HHType:"Temp"
};
HHStoredVars[HHStoredVarPrefixKey + TK.eventGirl] =
    {
    storage:"sessionStorage",
    HHType:"Temp"
};
HHStoredVars[HHStoredVarPrefixKey + TK.eventMythicGirl] =
    {
    storage:"sessionStorage",
    HHType:"Temp"
};
HHStoredVars[HHStoredVarPrefixKey + TK.autoChampsEventGirls] =
    {
    storage:"sessionStorage",
    HHType:"Temp"
};
HHStoredVars[HHStoredVarPrefixKey + TK.raidGirls] =
{
    storage: "sessionStorage",
    HHType: "Temp"
};
HHStoredVars[HHStoredVarPrefixKey + TK.champBuildTeam] =
{
    storage: "sessionStorage",
    HHType: "Temp"
};
HHStoredVars[HHStoredVarPrefixKey + TK.clubChampLimitReached] =
{
    default: "false",
    storage:"sessionStorage",
    HHType:"Temp"
};
HHStoredVars[HHStoredVarPrefixKey + TK.trollWithGirls] =
    {
    storage:"sessionStorage",
    HHType:"Temp"
};
HHStoredVars[HHStoredVarPrefixKey + TK.haveAff] =
    {
    storage:"sessionStorage",
    HHType:"Temp"
};
HHStoredVars[HHStoredVarPrefixKey + TK.haveExp] =
    {
    storage:"sessionStorage",
    HHType:"Temp"
};
HHStoredVars[HHStoredVarPrefixKey + TK.haveBooster] =
    {
    storage:"sessionStorage",
    HHType:"Temp"
};
HHStoredVars[HHStoredVarPrefixKey + TK.hideBeatenOppo] =
{
    default:"0",
    storage:"Storage()",
    HHType:"Temp"
};
HHStoredVars[HHStoredVarPrefixKey + TK.LeagueOpponentList] =
    {
    storage:"sessionStorage",
    HHType:"Temp"
};
// localStorage: written on the league page, read on the edit-team page -- two
// separate visits, possibly in two tabs.
HHStoredVars[HHStoredVarPrefixKey + TK.leagueOpponentSnapshot] =
    {
    default:"",
    storage:"localStorage",
    HHType:"Temp"
};
HHStoredVars[HHStoredVarPrefixKey + TK.paranoiaLeagueBlocked] =
    {
    storage:"sessionStorage",
    HHType:"Temp"
};
HHStoredVars[HHStoredVarPrefixKey + TK.paranoiaQuestBlocked] =
    {
    storage:"sessionStorage",
    HHType:"Temp"
};
HHStoredVars[HHStoredVarPrefixKey + TK.paranoiaSpendings] =
    {
    storage:"sessionStorage",
    HHType:"Temp"
};
HHStoredVars[HHStoredVarPrefixKey + TK.pinfo] =
    {
    storage:"sessionStorage",
    HHType:"Temp"
};
// Which settings tab was open. sessionStorage so it survives the page loads the
// script triggers while automating, without leaking into another browser tab.
HHStoredVars[HHStoredVarPrefixKey + TK.menuTab] =
    {
    default:"global",
    storage:"sessionStorage",
    HHType:"Temp"
};
HHStoredVars[HHStoredVarPrefixKey + TK.PopTargeted] =
    {
    storage:"sessionStorage",
    HHType:"Temp"
};
HHStoredVars[HHStoredVarPrefixKey + TK.PopToStart] =
    {
    storage:"sessionStorage",
    HHType:"Temp"
};
HHStoredVars[HHStoredVarPrefixKey + TK.PopUnableToStart] =
    {
    storage:"sessionStorage",
    HHType:"Temp"
};
HHStoredVars[HHStoredVarPrefixKey + TK.storeContents] =
    {
    storage:"sessionStorage",
    HHType:"Temp"
};
HHStoredVars[HHStoredVarPrefixKey + TK.Timers] =
    {
    storage:"sessionStorage",
    HHType:"Temp"
};
HHStoredVars[HHStoredVarPrefixKey + TK.NextSwitch] =
    {
    storage:"sessionStorage",
    HHType:"Temp"
};
HHStoredVars[HHStoredVarPrefixKey + TK.Totalpops] =
    {
    storage:"sessionStorage",
    HHType:"Temp"
};
HHStoredVars[HHStoredVarPrefixKey + TK.currentlyAvailablePops] =
    {
    storage:"sessionStorage",
    HHType:"Temp"
};
HHStoredVars[HHStoredVarPrefixKey + TK.CheckSpentPoints] =
    {
    storage:"sessionStorage",
    HHType:"Temp"
};
HHStoredVars[HHStoredVarPrefixKey + TK.eventsList] =
    {
    storage:"sessionStorage",
    HHType:"Temp"
};
HHStoredVars[HHStoredVarPrefixKey + TK.eventsGone] =
    {
    storage:"sessionStorage",
    HHType:"Temp"
};
HHStoredVars[HHStoredVarPrefixKey + TK.lastNavTarget] =
    {
    storage:"sessionStorage",
    HHType:"Temp"
};
HHStoredVars[HHStoredVarPrefixKey + TK.bossBangTeamBuild] =
    {
    storage:"sessionStorage",
    HHType:"Temp"
};
HHStoredVars[HHStoredVarPrefixKey + TK.smStaleGridReload] =
    {
    storage:"sessionStorage",
    HHType:"Temp"
};
HHStoredVars[HHStoredVarPrefixKey + TK.boosterStatus] =
    {
    storage:"sessionStorage",
    HHType:"Temp"
};
HHStoredVars[HHStoredVarPrefixKey + TK.boosterStatusLastUpdate] =
    {
    storage:"sessionStorage",
    HHType:"Temp"
};
HHStoredVars[HHStoredVarPrefixKey + TK.boosterIdMap] =
    {
    storage:"sessionStorage",
    HHType:"Temp"
};
HHStoredVars[HHStoredVarPrefixKey + TK.sandalwoodFailure] =
{
    default:"0",
    storage:"sessionStorage",
    HHType:"Temp"
};
HHStoredVars[HHStoredVarPrefixKey + TK.LeagueHumanLikeRun] =
    {
    storage:"sessionStorage",
    HHType:"Temp"
};
HHStoredVars[HHStoredVarPrefixKey + TK.TrollHumanLikeRun] =
    {
    storage:"sessionStorage",
    HHType:"Temp"
};
HHStoredVars[HHStoredVarPrefixKey + TK.TrollInvalid] =
    {
    default:"false",
    storage:"sessionStorage",
    HHType:"Temp"
};
HHStoredVars[HHStoredVarPrefixKey + TK.MainWorld] =
    {
    default:"0",
    storage:"localStorage",
    HHType:"Temp"
};
HHStoredVars[HHStoredVarPrefixKey + TK.SideAdventureWorldID] =
    {
    default:"0",
    storage:"localStorage",
    HHType:"Temp"
};
HHStoredVars[HHStoredVarPrefixKey + TK.PantheonHumanLikeRun] =
    {
    storage:"sessionStorage",
    HHType:"Temp"
};
HHStoredVars[HHStoredVarPrefixKey + TK.SeasonHumanLikeRun] =
    {
    storage:"sessionStorage",
    HHType:"Temp"
};
HHStoredVars[HHStoredVarPrefixKey + TK.PentaDrillHumanLikeRun] =
    {
    storage:"sessionStorage",
    HHType:"Temp"
};
HHStoredVars[HHStoredVarPrefixKey + TK.HaremSize] =
    {
    storage:"localStorage",
    HHType:"Temp",
    isValid:/{"count":(\d)+,"count_date":(\d)+}/
};
HHStoredVars[HHStoredVarPrefixKey + TK.LastPageCalled] =
    {
    storage:"sessionStorage",
    HHType:"Temp"
};
HHStoredVars[HHStoredVarPrefixKey + TK.PoAEndDate] =
    {
    storage:"localStorage",
    HHType:"Temp"
};
HHStoredVars[HHStoredVarPrefixKey + TK.PoVEndDate] =
    {
    storage:"localStorage",
    HHType:"Temp"
};
HHStoredVars[HHStoredVarPrefixKey + TK.PoGEndDate] =
    {
    storage:"localStorage",
    HHType:"Temp"
};
// The manual collect-all of Path of Attraction and Lively Scene goes on
// after each claim's reload. These two live in localStorage, so a sweep
// started in one tab also carries on in another and after a browser restart;
// they are set to "false" when the sweep ends, not deleted.
HHStoredVars[HHStoredVarPrefixKey + TK.poaManualCollectAll] =
{
    default: "false",
    storage: "localStorage",
    HHType: "Temp"
};
HHStoredVars[HHStoredVarPrefixKey + TK.lseManualCollectAll] =
{
    default: "false",
    storage: "localStorage",
    HHType: "Temp"
};
HHStoredVars[HHStoredVarPrefixKey + TK.unknownPagesList] =
    {
    storage:"sessionStorage",
    HHType:"Temp"
};
HHStoredVars[HHStoredVarPrefixKey + TK.trollPoints] =
    {
    storage:"sessionStorage",
    HHType:"Temp"
};
// Survey
HHStoredVars[HHStoredVarPrefixKey + TK.surveyShown] =
    {
    default: "0",
    storage: "localStorage",
    HHType: "Temp"
};
HHStoredVars[HHStoredVarPrefixKey + TK.surveyDismissCount] =
    {
    default: "0",
    storage: "localStorage",
    HHType: "Temp"
};
HHStoredVars[HHStoredVarPrefixKey + TK.surveyLastHash] =
    {
    storage: "localStorage",
    HHType: "Temp"
};
// Feature Popup (What's New)
HHStoredVars[HHStoredVarPrefixKey + TK.featurePopupShown] =
    {
    default: "0",
    storage: "localStorage",
    HHType: "Temp"
};
HHStoredVars[HHStoredVarPrefixKey + TK.featurePopupDismissCount] =
    {
    default: "0",
    storage: "localStorage",
    HHType: "Temp"
};
HHStoredVars[HHStoredVarPrefixKey + TK.mouseLastActivity] =
    {
    storage:"sessionStorage",
    HHType:"Temp"
};
// The work pause of the team popup and the HH Gear menu (WorkPause.ts).
// sessionStorage: it has to survive the reloads of Apply, Team gear and the
// gear equip, and belongs to the tab the player works in.
HHStoredVars[HHStoredVarPrefixKey + TK.workPause] =
    {
    storage:"sessionStorage",
    HHType:"Temp"
};
// The season target (SeasonTarget.ts). sessionStorage: it has to survive the
// page loads of every fight, and belongs to the tab it was started in.
HHStoredVars[HHStoredVarPrefixKey + TK.seasonTarget] =
    {
    storage:"sessionStorage",
    HHType:"Temp"
};
// Draws in a row against one labyrinth opponent (LabyrinthAuto.ts).
// sessionStorage, beside the timer it sets (HHAuto_Temp_Timers).
HHStoredVars[HHStoredVarPrefixKey + TK.labyrinthDraws] =
    {
    storage:"sessionStorage",
    HHType:"Temp"
};
// When the labyrinth team editor was reloaded for a disabled Validate
// (LabyrinthAuto.ts). sessionStorage: it has to survive that reload.
HHStoredVars[HHStoredVarPrefixKey + TK.labyrinthEditorStuck] =
    {
    storage:"sessionStorage",
    HHType:"Temp"
};
// The quest id and URL the game reported when the main quests ran out
// (Quest.ts). sessionStorage, beside the pause timer it belongs to.
HHStoredVars[HHStoredVarPrefixKey + TK.questEndSeen] =
    {
    storage:"sessionStorage",
    HHType:"Temp"
};
// The quest a newly released world starts with, found on its world page
// (Quest.ts); used until the game's own id_quest catches up.
HHStoredVars[HHStoredVarPrefixKey + TK.questNextWorld] =
    {
    storage:"sessionStorage",
    HHType:"Temp"
};
// Per side troll: whether its pre-battle page offered a fight, and when it
// was asked (Troll.ts).
HHStoredVars[HHStoredVarPrefixKey + TK.sideTrollsOpen] =
    {
    storage:"sessionStorage",
    HHType:"Temp"
};

HHStoredVars[HHStoredVarPrefixKey + TK.pipelineLastRunAt] =
    {
    storage:"sessionStorage",
    HHType:"Temp"
};
HHStoredVars[HHStoredVarPrefixKey + TK.trollWaitForEnergy] =
    {
    storage:"sessionStorage",
    HHType:"Temp"
};

// Pipeline-block architecture
HHStoredVars[HHStoredVarPrefixKey + TK.activeBlockRun] =
    {
    storage:"sessionStorage",
    HHType:"Temp"
};
HHStoredVars[HHStoredVarPrefixKey + TK.blockCooldownUntil] =
    {
    storage:"sessionStorage",
    HHType:"Temp"
};
HHStoredVars[HHStoredVarPrefixKey + TK.blockFocus] =
    {
    storage:"sessionStorage",
    HHType:"Temp"
};
// Forbidden backoff (#1598). Registered so the debug export carries them --
// extractHHVars walks HHStoredVars, not the storage, so an unregistered key is
// invisible there no matter which prefix it uses.
HHStoredVars[HHStoredVarPrefixKey + TK.forbiddenCount] =
    {
    storage:"sessionStorage",
    HHType:"Temp"
};
// localStorage on purpose: the streak itself is per session, but "when did this
// last happen" is the part worth having after a tab restart. Behaviour is
// unchanged -- nextStreakCount restarts at 1 whenever the count is missing,
// which it always is after a restart.
HHStoredVars[HHStoredVarPrefixKey + TK.forbiddenLastAt] =
    {
    storage:"localStorage",
    HHType:"Temp"
};
HHStoredVars[HHStoredVarPrefixKey + TK.blockAutoDisabled] =
    {
    storage:"localStorage",
    HHType:"Temp"
};
HHStoredVars[HHStoredVarPrefixKey + TK.blockFailureCount] =
    {
    storage:"localStorage",
    HHType:"Temp"
};
// User-defined order of the settings areas, written by the Menu Order popup.
// Same storage/type choice as pipelineOrder below, for the same two reasons.
HHStoredVars[HHStoredVarPrefixKey + TK.menuOrder] =
    {
    storage:"localStorage",
    HHType:"Setting"   // user choice: survive "delete temp vars", be exported
};
HHStoredVars[HHStoredVarPrefixKey + TK.pipelineOrder] =
    {
    storage:"localStorage",
    HHType:"Setting"   // user choice: survive "delete temp vars" (was "Temp")
};
HHStoredVars[HHStoredVarPrefixKey + TK.pipelineLogContext] =
    {
    storage:"localStorage",
    HHType:"Temp"
};
defineState({
    key: SK.pipelineDiagnose, kind: "setting", type: booleanType, default: false, storage: "localStorage", menu: {},
});
