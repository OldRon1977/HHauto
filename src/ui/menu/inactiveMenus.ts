// inactiveMenus.ts -- hides the groups of the settings menu whose feature the
// running game does not have. The id of a group is the name of the game
// variable that says so (menuAreas.ts).

import { ConfigHelper } from "../../game/ConfigHelper";

const GROUP_IDS = [
    "isEnabledDailyGoals", "isEnabledPoV", "isEnabledPoG", "isEnabledPentaDrill",
    "isEnabledSeasonalEvent", "isEnabledBossBangEvent", "isEnabledSultryMysteriesEvent",
    "isEnabledDailyRewards", "isEnabledFreeBundles", "isEnabledMission", "isEnabledContest",
    "isEnabledTrollBattle", "isEnabledPowerPlaces", "isEnabledSalary", "isEnabledPachinko",
    "isEnabledQuest", "isEnabledSideQuest", "isEnabledSeason", "isEnabledLeagues",
    "isEnabledAllChamps", "isEnabledChamps", "isEnabledClubChamp", "isEnabledPantheon", "isEnabledShop",
    "isEnabledLabyrinth", "isEnabledEvents", "isEnabledDPEvent", "isEnabledLivelySceneEvent", "isEnabledPoa",
];

export function maskInactiveMenus(): void {
    for (const id of GROUP_IDS) {
        const group = document.getElementById(id);
        if (group === null) continue;
        // null: the variable is unknown, which does not mean the feature is missing.
        const isEnabled = ConfigHelper.getHHScriptVars(id, false);
        if (isEnabled !== null && !isEnabled) group.style.display = "none";
    }
}
