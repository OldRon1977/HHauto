// buildMenu.ts -- puts the settings menu on the page, once per page load.
//
//   addMenu          the panel, its button and the storing of its values
//   fillMenu         the dropdowns, then the stored values, then the marks
//   bindMenuTools    the buttons that work on every page
//   bindMenuPopups   the buttons and the layout switches that need the game
//
// Used by: app/start.ts, which does the rest of the start in between

import { savePlayerDefaults } from "../../core/state/storedValues";
import { ConfigHelper } from "../../game/ConfigHelper";
import { findLastTroll, getMainTrollOfWorld, isMainAdventure, mainWorld } from "../../mechanics/trolls";
import { showBlockOrder } from "../blockOrderPopup";
import { showDebugDialog } from "../debugDialog";
import { saveSettingsFile, showSettingsFileLoader } from "../settingsFile";
import { showSurvey } from "../surveyPopup";
import { showTooltips, tooltipsEnabled } from "../tooltips";
import { bindMenuStateUpdates, refreshMenuState } from "./blockMarks";
import { maskInactiveMenus } from "./inactiveMenus";
import { addMenuButton } from "./menuButton";
import { showMenuOrder } from "./menuOrderPopup";
import {
    fillLabyrinthSelects, fillLeagueSelect, fillLeagueSortSelect, fillLoveRaidSelect, fillRaidOrderSelect,
    fillPentaDrillSelects, fillRaidStarsSelect, fillSeasonFocusSelect, fillTrollSelect,
} from "./menuSelects";
import type { LabyrinthChoices, PentaDrillChoices } from "./menuSelects";
import { addEventsOnMenuItems, getMenuValues, setMenuValues } from "./MenuSettings";
import { applyMenuDensity, applyMenuLayout, initMenuTabs } from "./MenuTabs";
import { getMenu } from "./MenuTemplate";
import { compactMenuEnabled } from "./state";

const WIKI_URL = "https://github.com/OldRon1977/HHauto/wiki";
const ISSUES_URL = "https://github.com/OldRon1977/HHauto/issues?q=is%3Aissue+is%3Aopen+sort%3Aupdated-desc";

/**
 * accountPatterns: by the id of the field, what it accepts for this player
 * instead of the pattern of its declaration.
 */
export function addMenu(accountPatterns: Record<string, string>): void {
    $("#contains_all").prepend(getMenu());
    for (const [id, pattern] of Object.entries(accountPatterns)) {
        document.getElementById(id)?.setAttribute("pattern", pattern);
    }
    addMenuButton();
    addEventsOnMenuItems();
    onSwitch("showTooltips", showTooltips);
}

export function fillMenu(labyrinthChoices: LabyrinthChoices, pentaDrillChoices: PentaDrillChoices): void {
    maskInactiveMenus();
    // After masking: an area whose groups are all hidden on this game loses its
    // tab button, so this has to know what maskInactiveMenus() just hid.
    initMenuTabs();

    fillTrollSelect(findLastListedTroll());
    fillLoveRaidSelect();
    fillRaidOrderSelect();
    fillRaidStarsSelect();
    fillSeasonFocusSelect();
    fillLeagueSelect();
    fillLeagueSortSelect();
    fillLabyrinthSelects(labyrinthChoices);
    fillPentaDrillSelects(pentaDrillChoices);

    setMenuValues();
    getMenuValues();
    // Only now do the checkboxes carry their stored state, so this is the
    // earliest point at which the block marks and rail badges can be real.
    refreshMenuState();
    bindMenuStateUpdates();
    applyMenuDensity(compactMenuEnabled.read());
    showTooltips(tooltipsEnabled.read());
}

export function bindMenuTools(): void {
    onClick("git", () => { window.open(WIKI_URL); });
    onClick("ReportBugs", () => { window.open(ISSUES_URL); });
    onClick("loadConfig", showSettingsFileLoader);
    onClick("saveConfig", saveSettingsFile);
    onClick("saveDefaults", () => {
        // What stands in the menu counts, also when it is not stored yet.
        getMenuValues();
        savePlayerDefaults();
    });
    onClick("DebugMenu", showDebugDialog);
}

export function bindMenuPopups(): void {
    onClick("settingsSurvey", showSurvey);
    onClick("menuOrder", showMenuOrder);
    onClick("blockOrder", showBlockOrder);
    // Applied at once: the panes keep their DOM, so nothing has to be rebuilt.
    // addEventsOnMenuItems() stores the values.
    onSwitch("menuCompact", applyMenuDensity);
    onSwitch("menuSingleColumn", applyMenuLayout);
}

/** The last main troll of the menu; the side trolls have their own section. */
function findLastListedTroll(): number {
    if (isMainAdventure()) return findLastTroll();
    // The main trolls follow the main world. Without a stored one every main
    // troll is listed: the game is only being asked which are open, and a menu
    // without the saved choice would lose it. A troll that is not open is not
    // fought (isTrollAvailable).
    const world = mainWorld.read();
    return world > 0 ? getMainTrollOfWorld(world) : ConfigHelper.getHHScriptVars("trollzList").length - 1;
}

function onClick(buttonId: string, act: () => void): void {
    $("#" + buttonId).on("click", () => { act(); });
}

function onSwitch(id: string, apply: (isOn: boolean) => void): void {
    $("#" + id).on("change", function () { apply((this as HTMLInputElement).checked); });
}
