// teamEditor.ts -- the team tools of the labyrinth team editor and the team
// they build. Validate is in validateTeam.ts.

import type { GetText } from "../../core/feature/defineFeature";
import { logHHAuto } from "../../core/log/log";
import { randomInterval } from "../../core/random";
import { autoLoopEnabled } from "../../core/scheduler/autoLoopSwitch";
import { selectRow } from "../../core/selectRow";
import { sleep } from "../../core/sleep";
import { findById } from "../../game/elementById";
import {
    countSelectedHaremGirls,
    findAutoFillButton,
    findClearTeamButton,
    findHealthyHaremGirls,
    findTeamPanel,
    findTeamPlace,
} from "../../game/labyrinthTeamPage";
import { customTeamBuilderEnabled } from "./state";

const BUILD_BUTTON_CLASS = 'hhAutoLabyTeam';
const BUILD_BUTTON_ID = BUILD_BUTTON_CLASS + 'Team';
const CLASS_SELECT_ID = 'autoLabyrinthBuild';
const CLASS_OPTIONS = '<option value="1">Tank</option><option value="2">Mage</option><option value="3">Attack</option>';

// Girl position
//   1
// 6   2
//   0
// 5   3
//   4
/** The rows in the order they are filled; `wanted` covers the girls earlier rows of the same class took. */
const ROWS = [
    { name: 'Front', positions: [2, 3], wanted: 2 },
    { name: 'Mid', positions: [1, 0, 4], wanted: 5 },
    { name: 'Back', positions: [5, 6], wanted: 7 },
];

/** Set by the page handler: from then on nothing adds the tools again. */
let shownForPage = false;

async function selectGirl(position: number, girlToBeSelected: JQuery<HTMLElement>): Promise<void> {
    const place = findTeamPlace(position);
    if (place.attr('data-girl-id') !== girlToBeSelected.attr('id_girl')) {
        place.trigger('click');
        await sleep(randomInterval(400, 700));
        girlToBeSelected.trigger('click');
        await sleep(randomInterval(400, 700));
    }
}

async function buildTeam(): Promise<void> {
    autoLoopEnabled.write(false);
    logHHAuto("setting autoloop to false");

    findById(BUILD_BUTTON_ID).attr('disabled','disabled');
    // Fill any empty places via the game's auto-fill first, then optimize
    // positions below; class swaps alone cannot guarantee a full team.
    if (countSelectedHaremGirls() < 7) {
        findAutoFillButton().trigger('click');
        await sleep(randomInterval(200, 500));
    }

    // Per filled row: its class and how far into that class's list it got.
    const filled: { girlClass: number, next: number }[] = [];
    for (const { name, positions, wanted } of ROWS) {
        const girlClass = Number(findById(CLASS_SELECT_ID + name).val());
        const girls = findHealthyHaremGirls(girlClass, wanted);
        // Behind the girls of the latest earlier row with the same class.
        let next = [...filled].reverse().find((row) => row.girlClass === girlClass)?.next ?? 0;
        for (const position of positions) {
            if (next < girls.length) await selectGirl(position, girls[next++]);
        }
        filled.push({ girlClass, next });
    }

    findById(BUILD_BUTTON_ID).removeAttr('disabled');

    autoLoopEnabled.write(true);
    logHHAuto("setting autoloop to true");
}

/** A class per row, the button and the entry in the script manager's menu, while the player wants the script's team. */
export function showTeamTools(getText: GetText, getTooltip: GetText): void {
    if (shownForPage) return;
    if (!customTeamBuilderEnabled.read() || findById(BUILD_BUTTON_ID).length > 0) return;

    const tools = $('<div style="position:absolute;left:-55px;top:-310px;width:150%;display:flex;gap:4px;z-index:1"></div>');
    ['Back', 'Mid', 'Front'].forEach((row) => {
        const id = CLASS_SELECT_ID + row;
        tools.append(selectRow(id, getText(id), getTooltip(id), { options: CLASS_OPTIONS }));
    });
    const button = $(`<button id="${BUILD_BUTTON_ID}" class="blue_button_L ${BUILD_BUTTON_CLASS}" style="padding: 5px;flex-grow: 1;"></button>`);
    button.text(getText("autoLabyrinthBuildTeam"));
    button.on('click', buildTeam);
    tools.append(button);

    findTeamPanel().append(tools);
    ['Front', 'Mid', 'Back'].forEach((row, index) => {
        findById(CLASS_SELECT_ID + row).val((index + 1) + '').trigger('change');
    });

    GM_registerMenuCommand(getText("autoLabyrinthBuildTeam"), buildTeam);
}

/** For the page handler, which runs on every tick: once per page load. */
export function showTeamToolsOnce(getText: GetText, getTooltip: GetText): void {
    if (shownForPage) return;
    showTeamTools(getText, getTooltip);
    shownForPage = true;
}

/** Fills the team: the script's own choice, or the game's auto-fill. */
export async function fillTeam(getText: GetText, getTooltip: GetText): Promise<void> {
    if (customTeamBuilderEnabled.read()) {
        showTeamTools(getText, getTooltip);
        await sleep(randomInterval(200, 400));

        await buildTeam();
        await sleep(randomInterval(200, 400));
    } else {
        findClearTeamButton().trigger('click');
        await sleep(randomInterval(200, 400));
        findAutoFillButton().trigger('click');
        await sleep(randomInterval(400, 800));
    }
}
