// menuSelects.ts -- fills the dropdowns of the settings menu.
//
// Several settings store the index of the chosen entry, not its value, so the
// order of the entries is part of what the player has saved.
//
// The choices of the labyrinth and the penta drill come from the caller, because ui/ does not
// import the features.

import { logHHAuto } from "../../core/log/log";
import { ConfigHelper } from "../../game/ConfigHelper";
import { readTrollRaids } from "../../mechanics/loveRaids";
import { findLastTroll, isTrollAvailable } from "../../mechanics/trolls";
import { getTextForUI } from "../i18n/getTextForUI";

export interface LabyrinthChoices {
    difficulties: { EASY: string, NORMAL: string, HARD: string };
    pathStrategies: readonly string[];
}

export interface PentaDrillChoices {
    rarities: readonly string[];
    levels: readonly string[];
}

const getSelect = (id: string) => document.getElementById(id) as HTMLSelectElement;
const getLabel = (textId: string) => getTextForUI(textId, "elementText");

function createOption(value: string, text: string): HTMLOptionElement {
    const option = document.createElement("option");
    option.value = value;
    option.text = text;
    return option;
}

function createSeparator(text: string): HTMLOptionElement {
    const option = document.createElement("option");
    option.disabled = true;
    option.text = text;
    return option;
}

/** `lastTrollId`: the last main troll to list. */
export function fillTrollSelect(lastTrollId: number): void {
    const select = getSelect("autoTrollSelector");
    try {
        select.add(createSeparator(getLabel("mainAdventure")));
        select.add(createOption("0", getLabel("latestTroll")));
        const trolls = ConfigHelper.getHHScriptVars("trollzList");
        for (let id = 1; id <= lastTrollId; id++) {
            // A troll the script does not know yet, or the place of a side
            // troll in the list of the main ones.
            if (trolls[id] && trolls[id] !== "EMPTY") select.add(createOption(String(id), trolls[id]));
        }
        const sideTrolls = ConfigHelper.getHHScriptVars("sideTrollzList");
        if (Object.keys(sideTrolls).length > 0) {
            select.add(createSeparator(getLabel("sideAdventure")));
            for (const [id, name] of Object.entries(sideTrolls)) {
                if (name && name !== "EMPTY") select.add(createOption(id, name));
            }
        }
    } catch (error) {
        select.add(createSeparator("Error!"));
        logHHAuto(`Error filling trolls: ${error}`);
    }

    select.add(createSeparator(getLabel("otherTrollOption")));
    select.add(createOption("98", getLabel("firstTrollWithGirls")));
    select.add(createOption("99", getLabel("lastTrollWithGirls")));
}

/** The running raids at trolls that are open. */
export function fillLoveRaidSelect(): void {
    const select = getSelect("loveRaidSelector");
    try {
        select.add(createOption("0", getLabel("chooseARaid")));
        select.add(createOption("first", getLabel("firstEndingRaid")));
        select.add(createOption("ordered", getLabel("orderedRaid")));

        const lastTroll = findLastTroll();
        for (const raid of readTrollRaids()) {
            if (!isTrollAvailable(raid.trollId, lastTroll)) continue;
            select.add(createOption(`${raid.trollId}_${raid.id_girl}`, raid.event_name));
        }
    } catch (error) {
        select.add(createSeparator("Error!"));
        logHHAuto(`Error filling love raids: ${error}`);
    }
}

/** The criterion of the "ordered" choice; the values are the ones mechanics/loveRaids.ts reads. */
export function fillRaidOrderSelect(): void {
    const select = getSelect("raidOrderSelector");
    select.add(createOption("endsSoonest", getLabel("raidOrderEndsSoonest")));
    select.add(createOption("fewestShards", getLabel("raidOrderFewestShards")));
    select.add(createOption("mostStars", getLabel("raidOrderMostStars")));
    select.add(createOption("mostAwakenings", getLabel("raidOrderMostAwakenings")));
}

export function fillRaidStarsSelect(): void {
    const select = getSelect("raidStarsSelector");
    select.add(createOption("off", getLabel("raidStarsOff")));
    select.add(createOption("exact3", getLabel("raidStarsExact3")));
    select.add(createOption("min3", getLabel("raidStarsMin3")));
    select.add(createOption("exact5", getLabel("raidStarsExact5")));
}

export function fillSeasonFocusSelect(): void {
    const select = getSelect("seasonFocusSelector");
    select.add(createOption("off", getLabel("seasonFocusAll")));
    select.add(createOption("girl", getLabel("seasonFocusGirl")));
    select.add(createOption("girlAndSkin", getLabel("seasonFocusGirlSkin")));
}

export function fillLeagueSelect(): void {
    const select = getSelect("autoLeaguesSelector");
    try {
        const leagues = ConfigHelper.getHHScriptVars("leaguesList");
        for (const index in leagues) {
            select.add(createOption(String(Number(index) + 1), leagues[index]));
        }
    } catch (error) {
        select.add(createOption("0", "Error!"));
        logHHAuto(`Error filling leagues: ${error}`);
    }
}

/** Stored is the index: the order is that of SORT_MODE in features/league/decide.ts. */
export function fillLeagueSortSelect(): void {
    const select = getSelect("autoLeaguesSortMode");
    select.add(createOption("0", getLabel("autoLeaguesdisplayedOrder")));
    select.add(createOption("1", getLabel("autoLeaguesPower")));
    select.add(createOption("2", getLabel("autoLeaguesPowerCalc")));
}

export function fillLabyrinthSelects({ difficulties, pathStrategies }: LabyrinthChoices): void {
    const difficulty = getSelect("autoLabyDifficulty");
    difficulty.add(createOption(difficulties.EASY, getLabel("autoLabyDifficultyEasy")));
    difficulty.add(createOption(difficulties.NORMAL, getLabel("autoLabyDifficultyNormal")));
    difficulty.add(createOption(difficulties.HARD, getLabel("autoLabyDifficultyHard")));

    fillByName("autoLabyPath", pathStrategies);
}

export function fillPentaDrillSelects({ rarities, levels }: PentaDrillChoices): void {
    fillByName("autoPentaDrillXpRarity", rarities);
    fillByName("autoPentaDrillXpLevel", levels);
}

/** The label of a choice has the id of the dropdown with the choice behind it. */
function fillByName(id: string, choices: readonly string[]): void {
    const select = getSelect(id);
    for (const choice of choices) {
        select.add(createOption(choice, getLabel(id + choice.charAt(0).toUpperCase() + choice.slice(1))));
    }
}
