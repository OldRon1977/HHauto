// Registry of all stored variables (settings and temporary state) for HHAuto.
// Defines each variable's storage type (setting vs. temp), default value,
// validation regex, UI label, and type. Used by the settings menu and storage layer.
//
// Every value is declared with defineState (core/state/defineState.ts). The
// JSON checks describe the stored shape as far as this file may know it: it
// imports no Module or Service types, so game data and module objects are only
// checked for being a list or an object.
// spec/config/stateRegistry.spec.ts holds every entry in place.
import { getTextForUI } from "../Helper/LanguageHelper";
// A dependency-free leaf, so this stays within ADR-008 rule 2 ("extract shared
// constants into dependency-free leaf modules") and adds no import cycle --
// unlike the PlaceOfPower edge the note below describes.
import { MYTHIC_LIST_RE } from "../Module/Booster.pure";
import { getAndStoreCollectPreferences } from "../Helper/StorageHelper";
import { clearTimer } from "../Helper/TimerHelper";
import { configureStorage, deleteStoredValue } from "../core/storage/storage";
import { defineState } from "../core/state/defineState";
import { stateRegistry } from "../core/state/stateRegistry";
import { booleanType, jsonType, listType, nullableType, numberType, oneOfType, textType } from "../core/state/stateTypes";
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

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === "object" && value !== null && !Array.isArray(value);
const objectType = jsonType(isRecord);
const listOfUnknownType = jsonType((value): value is unknown[] => Array.isArray(value));
const stringListType = jsonType((value): value is string[] =>
    Array.isArray(value) && value.every((item) => typeof item === "string"));
const stringRecordType = jsonType((value): value is Record<string, string> =>
    isRecord(value) && Object.values(value).every((item) => typeof item === "string"));
const numberRecordType = jsonType((value): value is Record<string, number> =>
    isRecord(value) && Object.values(value).every((item) => typeof item === "number"));
// The reward kinds the player ticked in a collectables popup.
const collectablesType = stringListType;
// The player's own defaults: stored text by full key.
const userDefaultsType = stringRecordType;

// The girls of each troll still to be won. A slot no run has filled is null.
const trollCountsType = jsonType((value): value is (number | null)[] =>
    Array.isArray(value) && value.every((item) => item === null || typeof item === "number"));
const boosterStatusType = jsonType((value): value is { normal: unknown[], mythic: unknown[] } =>
    isRecord(value) && Array.isArray(value.normal) && Array.isArray(value.mythic));
const haremSizeType = jsonType((value): value is { count: number, count_date: number } =>
    isRecord(value) && typeof value.count === "number" && typeof value.count_date === "number");
const lastPageCalledType = jsonType((value): value is { page: string, dateTime: number } =>
    isRecord(value) && typeof value.page === "string" && typeof value.dateTime === "number");
const navTargetType = jsonType((value): value is { page: string, tab: string | null, at: number } =>
    isRecord(value) && typeof value.page === "string" && (value.tab === null || typeof value.tab === "string")
    && typeof value.at === "number");
// A Map, as ParanoiaService's replacer writes it.
const paranoiaSpendingsType = jsonType((value): value is { dataType: "Map", value: unknown[] } =>
    isRecord(value) && value.dataType === "Map" && Array.isArray(value.value));
const editorStuckType = jsonType((value): value is { reloadedAt: number } =>
    isRecord(value) && typeof value.reloadedAt === "number");
const questEndType = jsonType((value): value is { id_quest: number, current_url: string } =>
    isRecord(value) && typeof value.id_quest === "number" && typeof value.current_url === "string");
const blockFocusType = jsonType((value): value is { blockId: string, lastRunAt: number } =>
    isRecord(value) && typeof value.blockId === "string" && typeof value.lastRunAt === "number");

// The registry itself, under the name the readers know. It already holds
// settPerTab, which has to come first (core/state/stateRegistry.ts).
export const HHStoredVars: Record<string, any> = stateRegistry;

configureStorage({
    spendingSwitchKey: HHStoredVarPrefixKey + SK.spendKobans0,
    // Usually the largest temp value after the log, and rebuilt on the league page.
    dropWhenFullKeys: [HHStoredVarPrefixKey + TK.LeagueOpponentList],
});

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
defineState({ key: TK.sandalwoodMaxUsages, kind: "session", type: numberType, default: 11 });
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
defineState({ key: TK.mythicEquipConflicts, kind: "persistent", type: stringRecordType });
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
defineState({ key: TK.scriptversion, kind: "persistent", type: textType, default: "0" });
defineState({ key: TK.autoLoop, kind: "session", type: booleanType, default: true });
defineState({ key: TK.battlePowerRequired, kind: "session", type: numberType, default: 0 });
defineState({ key: TK.dailyGoalsList, kind: "cache", type: listOfUnknownType });
defineState({ key: TK.lastActionPerformed, kind: "session", type: textType, default: "none" });
defineState({ key: TK.questRequirement, kind: "session", type: textType, default: "none" });
defineState({ key: TK.autoLoopTimeMili, kind: "session", type: numberType, default: 1000, storage: "Storage()" });
defineState({ key: TK.freshStart, kind: "session", type: textType, default: "no", storage: "Storage()" });
// The log of an older version, one object of lines (logStore.importLegacyLog).
defineState({ key: TK.Logging, kind: "session", type: objectType });
defineState({ key: TK.Debug, kind: "session", type: booleanType, default: false });
defineState({ key: TK.autoTrollBattleSaveQuest, kind: "session", type: booleanType });
defineState({ key: TK.burst, kind: "session", type: booleanType });
defineState({ key: TK.charLevel, kind: "cache", type: numberType });
// localStorage, not sessionStorage: the highest level seen has to survive a
// new tab. Stored with the hero id, so it only counts for that account; for
// one account it only grows.
defineState({ key: TK.heroMaxLevel, kind: "persistent", type: textType });
defineState({ key: TK.filteredGirlsList, kind: "session", type: stringListType });
defineState({ key: TK.haremGirlActions, kind: "session", type: textType });
defineState({ key: TK.haremGirlMode, kind: "session", type: textType });
defineState({ key: TK.haremMoneyOnStart, kind: "session", type: numberType, default: 0 });
defineState({ key: TK.haremGirlPayLast, kind: "session", type: booleanType });
defineState({ key: TK.haremGirlEnd, kind: "session", type: booleanType });
defineState({ key: TK.haremGirlLimit, kind: "session", type: numberType });
defineState({ key: TK.haremTeam, kind: "session", type: objectType });
defineState({ key: TK.haremTeamScrolls, kind: "cache", type: objectType });
defineState({ key: TK.haremTeamSettings, kind: "session", type: objectType });
defineState({
    key: TK.blessingsCache, kind: "cache", type: nullableType(objectType), default: null, storage: "localStorage",
});
// The girls' definition caracs from the harem list. localStorage: they never
// change for a girl, and reading them costs one request per 24 girls.
defineState({
    key: TK.girlDefinitions, kind: "cache", type: nullableType(objectType), default: null, storage: "localStorage",
});
// Collapsed state of the team-selection summary on the edit-team page.
// localStorage: "Unequip All" reloads the page, and the player should not
// have to fold the panel away again on every pass through the workflow.
defineState({ key: TK.teamInfoCollapsed, kind: "persistent", type: booleanType, default: false });
// Written by TeamModule when a team is fielded, read by EquipmentGear on the
// market page. localStorage, not session: team and market are separate visits
// and the theme has to survive the trip.
defineState({ key: TK.teamTheme, kind: "persistent", type: textType, default: "" });
// Set before HH Gear reloads the market; the reloaded page opens My Hero on
// Boosters, so the gear module clicks the armor tab once and clears it.
defineState({ key: TK.gearReopenArmorTab, kind: "session", type: booleanType });
defineState({ key: TK.gearSwapLog, kind: "persistent", type: listOfUnknownType, default: [] });
// Empty unless the player pressed "Upgrade Gear": the automation on the
// upgrade page does nothing at all while this is empty.
defineState({ key: TK.gearUpgradeQueue, kind: "persistent", type: listOfUnknownType, default: [] });
// The same for "Level-up gear" on the team page; its own key so the market
// and the girl page, which hand the two runs on, never take the other's.
defineState({ key: TK.girlGearUpgradeQueue, kind: "persistent", type: listOfUnknownType, default: [] });
// The pieces "Mark Keepers" decided to keep, as level-independent identity
// keys (see EquipmentKeepService.keepKey). localStorage and HHType Setting for
// the same reason as pipelineOrder: it is a user decision, so it has to
// survive "clear temp storage" and belongs in the settings export. It is what
// lets the marks reappear on the upgrade page, which is a different page and
// where the material is actually picked.
defineState({ key: TK.gearKeepKeys, kind: "setting", type: stringListType, default: [], storage: "localStorage" });
// What the sell dialog on the market remembers for the next visit: the
// amount to load, the amount to sell and the locks (Shop.pure.ts,
// SellMenuPrefs). A user decision like gearKeepKeys, hence localStorage and
// HHType Setting: it survives "clear temp storage" and is in the export.
defineState({ key: TK.menuSellPrefs, kind: "setting", type: objectType, default: {}, storage: "localStorage" });
defineState({ key: TK.loveRaids, kind: "cache", type: listOfUnknownType });
defineState({ key: TK.eventsGirlz, kind: "cache", type: listOfUnknownType });
defineState({ key: TK.eventGirl, kind: "cache", type: objectType });
defineState({ key: TK.eventMythicGirl, kind: "cache", type: objectType });
defineState({ key: TK.autoChampsEventGirls, kind: "cache", type: listOfUnknownType });
defineState({ key: TK.raidGirls, kind: "cache", type: listOfUnknownType });
defineState({ key: TK.champBuildTeam, kind: "session", type: textType });
defineState({ key: TK.clubChampLimitReached, kind: "session", type: booleanType, default: false });
defineState({ key: TK.trollWithGirls, kind: "cache", type: trollCountsType });
defineState({ key: TK.haveAff, kind: "cache", type: numberType });
defineState({ key: TK.haveExp, kind: "cache", type: numberType });
defineState({ key: TK.haveBooster, kind: "cache", type: numberRecordType });
defineState({ key: TK.hideBeatenOppo, kind: "session", type: numberType, default: 0, storage: "Storage()" });
defineState({ key: TK.LeagueOpponentList, kind: "cache", type: objectType });
// localStorage: written on the league page, read on the edit-team page -- two
// separate visits, possibly in two tabs.
defineState({
    key: TK.leagueOpponentSnapshot, kind: "cache", type: nullableType(objectType), default: null,
    storage: "localStorage",
});
defineState({ key: TK.paranoiaLeagueBlocked, kind: "session", type: booleanType });
defineState({ key: TK.paranoiaQuestBlocked, kind: "session", type: booleanType });
defineState({ key: TK.paranoiaSpendings, kind: "session", type: paranoiaSpendingsType });
defineState({ key: TK.pinfo, kind: "session", type: textType });
// Which settings tab was open. sessionStorage so it survives the page loads the
// script triggers while automating, without leaking into another browser tab.
defineState({ key: TK.menuTab, kind: "session", type: textType, default: "global" });
defineState({ key: TK.PopTargeted, kind: "session", type: numberType });
defineState({ key: TK.PopToStart, kind: "session", type: listOfUnknownType });
defineState({ key: TK.PopUnableToStart, kind: "session", type: listType });
defineState({ key: TK.storeContents, kind: "cache", type: listOfUnknownType });
defineState({ key: TK.Timers, kind: "session", type: numberRecordType });
defineState({ key: TK.NextSwitch, kind: "session", type: numberType });
defineState({ key: TK.Totalpops, kind: "cache", type: numberType });
defineState({ key: TK.currentlyAvailablePops, kind: "cache", type: listType });
defineState({ key: TK.CheckSpentPoints, kind: "session", type: numberRecordType });
defineState({ key: TK.eventsList, kind: "cache", type: objectType });
defineState({ key: TK.eventsGone, kind: "session", type: numberRecordType });
defineState({ key: TK.lastNavTarget, kind: "session", type: navTargetType });
defineState({ key: TK.bossBangTeamBuild, kind: "session", type: numberType });
defineState({ key: TK.smStaleGridReload, kind: "session", type: numberType });
defineState({ key: TK.boosterStatus, kind: "cache", type: boosterStatusType });
defineState({ key: TK.boosterStatusLastUpdate, kind: "cache", type: numberType });
defineState({ key: TK.boosterIdMap, kind: "cache", type: objectType });
defineState({ key: TK.sandalwoodFailure, kind: "session", type: numberType, default: 0 });
defineState({ key: TK.LeagueHumanLikeRun, kind: "session", type: booleanType });
defineState({ key: TK.TrollHumanLikeRun, kind: "session", type: booleanType });
defineState({ key: TK.TrollInvalid, kind: "session", type: booleanType, default: false });
defineState({ key: TK.MainWorld, kind: "persistent", type: numberType, default: 0 });
defineState({ key: TK.SideAdventureWorldID, kind: "persistent", type: numberType, default: 0 });
defineState({ key: TK.PantheonHumanLikeRun, kind: "session", type: booleanType });
defineState({ key: TK.SeasonHumanLikeRun, kind: "session", type: booleanType });
defineState({ key: TK.PentaDrillHumanLikeRun, kind: "session", type: booleanType });
defineState({
    key: TK.HaremSize, kind: "cache", type: haremSizeType, storage: "localStorage",
    isValid: /{"count":(\d)+,"count_date":(\d)+}/,
});
defineState({ key: TK.LastPageCalled, kind: "session", type: lastPageCalledType });
defineState({ key: TK.PoAEndDate, kind: "cache", type: numberType, storage: "localStorage" });
defineState({ key: TK.PoVEndDate, kind: "cache", type: numberType, storage: "localStorage" });
defineState({ key: TK.PoGEndDate, kind: "cache", type: numberType, storage: "localStorage" });
// The manual collect-all of Path of Attraction and Lively Scene goes on
// after each claim's reload. These two live in localStorage, so a sweep
// started in one tab also carries on in another and after a browser restart;
// they are set to "false" when the sweep ends, not deleted.
defineState({ key: TK.poaManualCollectAll, kind: "persistent", type: booleanType, default: false });
defineState({ key: TK.lseManualCollectAll, kind: "persistent", type: booleanType, default: false });
defineState({ key: TK.unknownPagesList, kind: "session", type: stringRecordType });
defineState({ key: TK.trollPoints, kind: "session", type: numberType });
// Survey
defineState({ key: TK.surveyShown, kind: "persistent", type: textType, default: "0" });
defineState({ key: TK.surveyDismissCount, kind: "persistent", type: numberType, default: 0 });
defineState({ key: TK.surveyLastHash, kind: "persistent", type: textType });
// Feature Popup (What's New)
defineState({ key: TK.featurePopupShown, kind: "persistent", type: textType, default: "0" });
defineState({ key: TK.featurePopupDismissCount, kind: "persistent", type: numberType, default: 0 });
defineState({ key: TK.mouseLastActivity, kind: "session", type: numberType });
// The work pause of the team popup and the HH Gear menu (WorkPause.ts).
// sessionStorage: it has to survive the reloads of Apply, Team gear and the
// gear equip, and belongs to the tab the player works in.
defineState({ key: TK.workPause, kind: "session", type: objectType });
// The season target (SeasonTarget.ts). sessionStorage: it has to survive the
// page loads of every fight, and belongs to the tab it was started in.
defineState({ key: TK.seasonTarget, kind: "session", type: objectType });
// Draws in a row against one labyrinth opponent (LabyrinthAuto.ts).
// sessionStorage, beside the timer it sets (HHAuto_Temp_Timers).
defineState({ key: TK.labyrinthDraws, kind: "session", type: objectType });
// When the labyrinth team editor was reloaded for a disabled Validate
// (LabyrinthAuto.ts). sessionStorage: it has to survive that reload.
defineState({ key: TK.labyrinthEditorStuck, kind: "session", type: editorStuckType });
// The quest id and URL the game reported when the main quests ran out
// (Quest.ts). sessionStorage, beside the pause timer it belongs to.
defineState({ key: TK.questEndSeen, kind: "session", type: questEndType });
// The quest a newly released world starts with, found on its world page
// (Quest.ts); used until the game's own id_quest catches up.
defineState({ key: TK.questNextWorld, kind: "cache", type: numberType });
// Per side troll: whether its pre-battle page offered a fight, and when it
// was asked (Troll.ts).
defineState({ key: TK.sideTrollsOpen, kind: "cache", type: objectType });

defineState({ key: TK.pipelineLastRunAt, kind: "session", type: numberRecordType });
defineState({ key: TK.trollWaitForEnergy, kind: "session", type: booleanType });

// Pipeline-block architecture
defineState({ key: TK.activeBlockRun, kind: "session", type: objectType });
defineState({ key: TK.blockCooldownUntil, kind: "session", type: numberRecordType });
defineState({ key: TK.blockFocus, kind: "session", type: nullableType(blockFocusType) });
// Forbidden backoff (#1598). Registered so the debug export carries them --
// extractHHVars walks HHStoredVars, not the storage, so an unregistered key is
// invisible there no matter which prefix it uses.
defineState({ key: TK.forbiddenCount, kind: "session", type: numberType });
// localStorage on purpose: the streak itself is per session, but "when did this
// last happen" is the part worth having after a tab restart. Behaviour is
// unchanged -- nextStreakCount restarts at 1 whenever the count is missing,
// which it always is after a restart.
defineState({ key: TK.forbiddenLastAt, kind: "persistent", type: numberType });
defineState({ key: TK.blockAutoDisabled, kind: "persistent", type: objectType });
defineState({ key: TK.blockFailureCount, kind: "persistent", type: numberRecordType });
// User-defined order of the settings areas, written by the Menu Order popup.
// Same storage/type choice as pipelineOrder below, for the same two reasons.
// "setting": user choice, survives "delete temp vars" and is exported.
defineState({ key: TK.menuOrder, kind: "setting", type: stringListType, storage: "localStorage" });
// "setting": user choice, survives "delete temp vars".
defineState({ key: TK.pipelineOrder, kind: "setting", type: stringListType, storage: "localStorage" });
defineState({ key: TK.pipelineLogContext, kind: "persistent", type: objectType });
defineState({
    key: SK.pipelineDiagnose, kind: "setting", type: booleanType, default: false, storage: "localStorage", menu: {},
});
