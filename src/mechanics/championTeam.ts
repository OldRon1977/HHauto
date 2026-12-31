// championTeam.ts -- the team for a fight against a champion or the club
// champion: the numbers on the girls, the search for a better team through the
// free drafts, and the order of the girls.
//
// Stands here and not in a feature because both champions use the same page
// and share the settings.
//
// Declares those settings and the team built last. app/stateSetup.ts
// loads this file, so that they are registered whoever else imports it.

import { nowMs } from "../core/clock";
import type { GetText } from "../core/feature/defineFeature";
import { logHHAuto } from "../core/log/log";
import { randomInterval } from "../core/random";
import { randomPause } from "../core/randomPause";
import { autoLoopEnabled } from "../core/scheduler/autoLoopSwitch";
import { defineState } from "../core/state/defineState";
import { booleanType, numberType, textType } from "../core/state/stateTypes";
import {
    ChampionGirl, findChangeDraftButton, findConfirmDraftButton, findGirl, findGirlBoxes, findGirlInBox, findGirls,
    findNewDraftButton, findSelectedGirls, findTopBar, onDraftButtonClick, onTeamDrafted, readBattlePath, readGirlId,
    readHeroDamage, readLoadedFreeDrafts, readLoadedTeam, readRequiredPoses, sendTeamOrder,
} from "../game/championPage";
import { acquirePostMutex, awaitServerSettleAfterPost, releasePostMutex } from "../game/ajaxTracker";
import { findById } from "../game/elementById";
import { safeReload } from "../game/PageNavigationService";
import { chooseFightOrder, chooseGirlsToKeep, NO_GIRL, sortWeakestFirst } from "./championTeam.pure";
import { clickAndSettle } from "./settledClick";

const maxDraftLoops = defineState({
    key: "Setting_autoChampsTeamLoop", kind: "setting", type: numberType, default: 10,
    menu: { pattern: "[1-9][0-9]|[1-9]" },
});
const minGirlDamage = defineState({
    key: "Setting_autoChampsGirlThreshold", kind: "setting", type: numberType, default: 0,
    menu: { hasThousandsSeparators: true },
});
const keepSecondLineEnabled = defineState({
    key: "Setting_autoChampsTeamKeepSecondLine", kind: "setting", type: booleanType, default: false, menu: {},
});
const teamBuildEnabled = defineState({
    key: "Setting_autoBuildChampsTeam", kind: "setting", type: booleanType, default: false, menu: {},
});
/** The fight the last team was built for; survives the reload that ends the building. */
const teamBuiltFor = defineState({ key: "Temp_champBuildTeam", kind: "session", type: textType });

const BUILD_BUTTON_ID = "updateChampTeamButton";
const ORDER_BUTTON_ID = "orderTeam";
const PROGRESS_POPUP_ID = "popup_message_champ";
const ORDER_MARK_CLASS = "hhgirlOrder";
const BEST_MARK_CLASS = "best";

// An empty field and 0 count as the usual value.
const readMaxLoops = () => maxDraftLoops.read() || 10;
const readMinDamage = () => minGirlDamage.read() || 50000;

interface Draft {
    girls: ChampionGirl[];
    freeDrafts: number;
}

/** A girl of the team together with her element. */
type ShownGirl = ChampionGirl & { element: JQuery<HTMLElement> };

/**
 * The girls of the draft as the page shows them. One who is not in her place
 * is left out: the page is then between two drafts.
 */
function findShownGirls(girls: ChampionGirl[]): ShownGirl[] {
    const shownGirls: ShownGirl[] = [];
    findGirlBoxes().each((index, box) => {
        const element = findGirlInBox(box);
        const girl = girls[index];
        const shownId = readGirlId(element);
        if (String(girl.id_girl) !== shownId) {
            logHHAuto('Invalid girls ' + girl.id_girl + 'vs' + shownId);
            return;
        }
        shownGirls.push({ ...girl, element });
    });
    return shownGirls;
}

/** Numbers the girls: gold for the turn she should fight in, red from the weakest up. */
function markGirls(girls: ChampionGirl[], requiredPoses: (number | string)[], getTooltip: GetText): void {
    findGirls().find("." + ORDER_MARK_CLASS).remove();
    const shownGirls = findShownGirls(girls);
    const mark = (kind: string, labelId: string, left: number, color: string) => (girl: ShownGirl | null, index: number) => {
        const number = index + 1;
        girl?.element.append(`<span class="${ORDER_MARK_CLASS} ${kind}" title="${getTooltip(labelId)} ${number}"`
            + ` style="position: absolute;top: 41px;left: ${left}px;z-index: 10;color:${color};">${number}</span>`);
    };
    chooseFightOrder(shownGirls, requiredPoses).forEach(mark(BEST_MARK_CLASS, "ChampGirlOrder", 3, "gold"));
    sortWeakestFirst(shownGirls).slice(0, 10).forEach(mark("worst", "ChampGirlLowOrder", 47, "red"));
}

/** The girl numbered for this turn. */
function readMarkedGirlId(turn: number): string | undefined {
    return readGirlId(findGirls().filter((_index, girl) =>
        $(girl).find(`.${ORDER_MARK_CLASS}.${BEST_MARK_CLASS}`).text().trim() === String(turn)));
}

function hideProgress(): void {
    findById(PROGRESS_POPUP_ID).remove();
}

function showProgress(done: number | string, loops: number, secondsLeft: number, getText: GetText): void {
    hideProgress();
    findTopBar().prepend(`<div id="${PROGRESS_POPUP_ID}" class="HHpopup_message" name="${PROGRESS_POPUP_ID}" style="margin:0px;width:400px" >`
        + `<a id="${PROGRESS_POPUP_ID}_close" class="close">&times;</a>`
        + `${getText("autoChampsTeamLoop")} : <br>${done}/${loops} (${secondsLeft}sec)</div>`);
    findById(`${PROGRESS_POPUP_ID}_close`).on("click", () => { safeReload(); });
}

function addButton(id: string, top: number, label: string, tooltip: string): JQuery<HTMLElement> {
    findTopBar().append(`<div style="position: absolute;width:90px;z-index:10;left: 330px;top: ${top}px" class="tooltipHH">`
        + `<span class="tooltipHHtext">${tooltip}</span><label class="myButton" id="${id}">${label}</label></div>`);
    return findById(id);
}

function clickLater(girlId: string, girl: JQuery<HTMLElement>, delayMs: number): void {
    setTimeout(() => {
        console.log("click " + girlId, girl);
        girl.trigger("click");
    }, delayMs);
}

/** Selects the girls to keep and unselects the others. True when it clicks at all. */
function selectGirlsToKeep(draft: Draft, requiredPoses: (number | string)[], minDamage: number, keepSecondLine: boolean,
    loopLabel: string): boolean {
    const heroDamage = readHeroDamage();
    const shownGirls = findShownGirls(draft.girls);
    const girlsToKeep = chooseGirlsToKeep(shownGirls, requiredPoses, { minDamage, heroDamage, keepSecondLine });

    const unselected: string[] = [];
    findSelectedGirls().each((_index, element) => {
        const girlId = readGirlId($(element))!;
        if (girlsToKeep.includes(girlId)) return;
        unselected.push(girlId);
        clickLater(girlId, $(element), randomInterval(300, 600));
    });

    const alreadySelected: string[] = [];
    const clicked: string[] = [];
    for (const girlId of girlsToKeep) {
        if (girlId === NO_GIRL) continue;
        const girl = findGirl(girlId);
        if (girl.hasClass("selected")) {
            alreadySelected.push(girlId);
        } else {
            clicked.push(girlId);
            clickLater(girlId, girl, randomInterval(800, 1200));
        }
    }
    // One line per draft. Every id keeps its state, so a click that did not
    // take shows as "click" here and not as "selected" in the next line.
    logHHAuto(`Champion draft ${loopLabel} on ${readBattlePath()}:`
        + ` team=${girlsToKeep.join(',')} selected=${alreadySelected.join(',') || '-'}`
        + ` click=${clicked.join(',') || '-'} unselect=${unselected.join(',') || '-'}`
        + ` offered=${findGirlBoxes().length} minPower=${minDamage} heroDamage=${heroDamage} freeDrafts=${draft.freeDrafts}`);
    return clicked.length + unselected.length > 0;
}

async function requestNewDraft(): Promise<void> {
    if (findNewDraftButton().length === 0) return;
    if (!acquirePostMutex('champion:newDraft')) {
        logHHAuto('Champion: another POST in flight, skipping new-draft click this iteration');
        return;
    }
    await clickAndSettle(findNewDraftButton(), 'Champion: new-draft');
}

async function confirmDraft(): Promise<void> {
    if (findConfirmDraftButton().length === 0) return;
    if (!acquirePostMutex('champion:confirmDraft')) {
        logHHAuto('Champion: another POST in flight, falling back to direct confirm click');
        findConfirmDraftButton().trigger('click');
        return;
    }
    await clickAndSettle(findConfirmDraftButton(), 'Champion: confirm');
}

/** Puts the girls in the order of the numbers on them, one swap per request, and reloads. */
async function orderTeam(girls: ChampionGirl[]): Promise<void> {
    findById(ORDER_BUTTON_ID).attr('disabled', 'disabled');
    let order = girls.map((girl) => String(girl.id_girl));
    logHHAuto('Ordering champion team', order);

    const requestOrder = async (newOrder: string[]): Promise<"done" | "refused" | "skipped"> => {
        if (!acquirePostMutex('champion:reorder')) {
            logHHAuto('Champion: another POST in flight, deferring reorder request');
            return "skipped";
        }
        const startedAtMs = nowMs();
        const isDone = await sendTeamOrder(newOrder);
        const durationMs = nowMs() - startedAtMs;
        releasePostMutex();
        await awaitServerSettleAfterPost(durationMs);
        return isDone ? "done" : "refused";
    };

    for (let turn = 1; turn <= 10; turn++) {
        const girlId = readMarkedGirlId(turn);
        if (!girlId) {
            logHHAuto('Could not find girlId for position ' + turn);
            continue;
        }
        const place = turn - 1;
        const replacedId = order[place];
        if (girlId === String(replacedId)) {
            logHHAuto('Girl already in the right position :' + girlId);
            continue;
        }
        findGirl(girlId).addClass('switching');
        findGirl(replacedId).addClass('switching');
        logHHAuto(`Switching girls to reorder team ${girlId} - ${replacedId}`);
        const oldPlace = order.findIndex((id) => String(id) === girlId);
        const newOrder = [...order];
        [newOrder[place], newOrder[oldPlace]] = [newOrder[oldPlace], newOrder[place]];
        logHHAuto('Ordering champion targettedTeam', newOrder);
        const result = await requestOrder(newOrder);
        findGirls().removeClass('switching');
        if (result === "refused") {
            // The team on the page is not the one the game has; the reload shows it.
            logHHAuto('ERROR: Switch refused, the rest stays as it is');
            break;
        }
        if (result === "done") order = newOrder;
        else logHHAuto('ERROR: Switch failed, try to continue');
        await randomPause(800, 1200);
    }

    logHHAuto('Finished ordering champion team');
    findById(ORDER_BUTTON_ID).removeAttr('disabled');
    // safeReload lets the last request finish. A direct reload cancelled it,
    // and the server answered the next call with Forbidden (#1598).
    safeReload();
}

/**
 * Numbers the girls and adds the two buttons, once per page load. The numbers
 * are drawn anew with every draft.
 */
export function showTeamTools(getText: GetText, getTooltip: GetText): void {
    if (findById(BUILD_BUTTON_ID).length > 0 || findById(ORDER_BUTTON_ID).length > 0) return;

    GM_addStyle('.girl-box__draggable.switching {background-color: #ffb827;}');

    const draft: Draft = { girls: readLoadedTeam(), freeDrafts: readLoadedFreeDrafts() };
    const requiredPoses = readRequiredPoses();
    const minDamage = readMinDamage();
    const buildLabel = (loops: number) => `${getText("updateChampTeamButton")} x${loops}`;
    const buildButton = addButton(BUILD_BUTTON_ID, 10, buildLabel(readMaxLoops()), getTooltip("updateChampTeamButton"));
    if (draft.freeDrafts === 0) buildButton.attr('disabled', 'disabled');
    addButton(ORDER_BUTTON_ID, 30, getText("orderTeam"), getTooltip("orderTeam"))
        .on("click", () => orderTeam(readLoadedTeam()));

    const markDraft = () => markGirls(draft.girls, requiredPoses, getTooltip);
    GM_registerMenuCommand(getText("ChampTeamButton"), markDraft);
    onDraftButtonClick(markDraft);
    onTeamDrafted((girls, freeDrafts) => {
        draft.girls = girls;
        draft.freeDrafts = freeDrafts;
        setTimeout(markDraft, 1000);
    });
    setTimeout(markDraft, randomInterval(800, 1200));

    async function workDraft(loop: number, loops: number, keepSecondLine: boolean): Promise<void> {
        showProgress(loop, loops, (loops - loop + 1) * 5, getText);
        buildButton.text(`Loop ${loop}/${loops}`);

        const hasClicked = selectGirlsToKeep(draft, requiredPoses, minDamage, keepSecondLine, `${loop}/${loops}`);
        setTimeout(requestNewDraft, hasClicked ? randomInterval(1800, 2500) : randomInterval(800, 1500));

        if (draft.freeDrafts > 0 && loop <= loops) {
            // The page moves the new girls in first.
            setTimeout(() => workDraft(loop + 1, loops, keepSecondLine), randomInterval(6000, 9000));
            return;
        }
        hideProgress();
        buildButton.removeAttr('disabled').text(buildLabel(loops));
        await confirmDraft();
        if (teamBuildEnabled.read()) {
            logHHAuto('Auto team ended, sort girls after build');
            await randomPause(800, 1200);
            await orderTeam(draft.girls);
        } else {
            logHHAuto("Auto team ended, refresh page, restarting autoloop");
            // Not a direct reload, see orderTeam.
            safeReload();
        }
    }

    function searchBestTeam(): void {
        autoLoopEnabled.write(false);
        logHHAuto("setting autoloop to false");

        const loops = readMaxLoops();
        const keepSecondLine = keepSecondLineEnabled.read();
        buildButton.attr('disabled', 'disabled').text('Starting soon...');
        showProgress('Starting soon...', loops, loops * 2, getText);
        logHHAuto("keep second line : " + keepSecondLine);

        findChangeDraftButton().trigger("click");
        setTimeout(() => workDraft(1, loops, keepSecondLine), randomInterval(800, 1300));
    }

    if (draft.freeDrafts > 0) {
        buildButton.on("click", searchBestTeam);
        GM_registerMenuCommand(getText("updateChampTeamButton"), searchBestTeam);
    } else {
        logHHAuto("No more free draft available");
    }
}

/**
 * Before the first fight against a champion: starts the search for the best
 * team, when the player wants that. True while the search runs; it ends in a
 * reload, and the next call for the same fight returns false.
 */
export async function buildTeamBeforeFight(fight: string, getText: GetText, getTooltip: GetText): Promise<boolean> {
    if (!teamBuildEnabled.read()) return false;
    if (teamBuiltFor.read() === fight) {
        teamBuiltFor.clear();
        return false;
    }
    logHHAuto("Build team before start");
    if (findById(BUILD_BUTTON_ID).length === 0) {
        showTeamTools(getText, getTooltip);
        await randomPause(200, 500);
    }
    if (findById(BUILD_BUTTON_ID).attr("disabled") === "disabled") {
        logHHAuto('Cannot build team, no free draft available. Starting champion without building team');
        return false;
    }
    findById(BUILD_BUTTON_ID).trigger("click");
    teamBuiltFor.write(fight);
    await randomPause(2000, 5000);
    return true;
}
