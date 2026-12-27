// teamSelection.ts -- the button "Team optimization" on the edit-team page, and
// the actions of the popup behind it.
//
// The popup draws and calculates (Module/TeamSelectionPopup.ts); what its
// buttons do is put together here.

import { randomInterval } from "../../core/random";
import { findById } from "../../game/elementById";
import type { GirlGearItem } from "../../game/girlArmor";
import { safeReload } from "../../game/PageNavigationService";
import {
    addToEditTeamPage, findAvailableGirl, readAvailableGirls, readEditTeamGirlIds, readSavedTeamIds, saveTeam,
} from "../../game/teamPage";
import { fieldedTeamTheme, themeFromElementCounts } from "../../mechanics/teamTheme";
import type { RawGirl } from "./blessingForecast";
import { startLevelUpTeam } from "./levelUpTeam";
import { openStuffTeam, type TeamToolPorts } from "./stuffTeam";
import { toGirlData, type GirlData } from "./teamGirl";
import { unequipAll } from "./unequipAll";
import { openUnequipAndUnskill } from "./unequipAndUnskill";

/** The gear block of the popup; its tools are another feature (features/gear). */
export interface TeamGearActions {
    /** Plan and equip the hexagon girls' gear. */
    bestGear: () => void;
    possibleGear: () => void;
    /** Level the hexagon girls' worn mythics. */
    levelUpGear: () => void;
    /** Every girl item not worn by anyone; null when unreadable. */
    readGearInventory: () => Promise<GirlGearItem[] | null>;
}

export interface TeamSelectionActions extends TeamGearActions {
    /** availableGirls entry -> GirlData. */
    mapGirl: (raw: RawGirl) => GirlData;
    /** Girl ids in the hexagons, leader first. */
    getHexagonIds: () => number[];
    /** Girl ids of the saved team (as loaded with the page). */
    getSavedIds: () => number[];
    /** Save the given team; reports success or the game's message. */
    saveTeam: (ids: number[], onDone: (ok: boolean, message: string) => void) => void;
    unequipAll: () => void;
    /** Info window of "Unequip & Unskill". */
    prepareCalc: () => void;
    /** Grades and levels for the hexagon girls; false when none of them needs any. */
    levelUpTeam: () => boolean;
    stuffTeam: () => void;
}

/** What the caller hands in. */
export interface TeamSelectionPorts extends TeamToolPorts {
    gearActions: TeamGearActions;
    openSelection: (actions: TeamSelectionActions) => void;
}

const BUTTON_ID = "hhTeamSelectionOpen";

const BUTTON_STYLE = '#hhTeamWorkflow{position:absolute;left:60%;top:100px;z-index:10;width:84px;}'
    + '#hhTeamWorkflow .tooltipHH{width:100%;margin:0;padding:0;}'
    + '#hhTeamWorkflow .myButton{display:flex;align-items:center;justify-content:center;'
    + 'box-sizing:border-box;width:100%;height:44px;margin:0;padding:2px 4px;'
    + 'font-size:11px;line-height:13px;text-align:center;overflow:hidden;}';

/** Runs on every tick; adds the button when it is not there. */
export function showSelectionButton(ports: TeamSelectionPorts): void {
    if (findById(BUTTON_ID).length > 0) return;
    GM_addStyle(BUTTON_STYLE);
    addToEditTeamPage('<div id="hhTeamWorkflow"><div class="tooltipHH">'
        + `<span class="tooltipHHtext">${ports.getTooltip("teamSelOpen")}</span>`
        + `<label class="myButton" id="${BUTTON_ID}">${ports.getText("teamSelOpen")}</label>`
        + '</div></div>');
    findById(BUTTON_ID).on("click", () => { openTeamSelection(ports); });
}

function openTeamSelection(ports: TeamSelectionPorts): void {
    // From here on the player works on the team; the blocks wait until they
    // leave or stop.
    ports.workPause.start("team");
    ports.openSelection({
        ...ports.gearActions,
        mapGirl: toGirlData,
        getHexagonIds: readEditTeamGirlIds,
        getSavedIds: readSavedTeamIds,
        saveTeam: applyTeam,
        unequipAll,
        prepareCalc: () => { openUnequipAndUnskill({ ...ports, onBack: () => { openTeamSelection(ports); } }); },
        levelUpTeam: () => startLevelUpTeam(ports.workPause),
        stuffTeam: () => { openStuffTeam(ports); },
    });
}

/**
 * Saves the team and reloads, so that the hexagons show it, and "Stuff Team"
 * and the gear block work on the girls that will actually fight.
 */
function applyTeam(ids: number[], onDone: (ok: boolean, message: string) => void): void {
    saveTeam(ids, (ok, message) => {
        onDone(ok, message);
        if (!ok) return;
        keepTheme(ids);
        safeReload(randomInterval(800, 1200));
    });
}

/**
 * The gear tools on the market page need the theme of the fielded team
 * (docs/reference/equipment-resonance.md, section 5); that page has no team
 * data of its own.
 */
function keepTheme(ids: number[]): void {
    const available = readAvailableGirls() ?? [];
    const counts: Record<string, number> = {};
    for (const id of ids) {
        const girl = findAvailableGirl(available, id);
        const element = (girl?.element_data?.type || girl?.element) as string | undefined;
        if (element) counts[element] = (counts[element] || 0) + 1;
    }
    fieldedTeamTheme.write(themeFromElementCounts(counts));
}
