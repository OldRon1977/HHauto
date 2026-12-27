// start.ts -- one place of power: goes to its page, chooses the girls and starts it.

import { debugEnabled } from "../../core/log/debugMode";
import { logHHAuto } from "../../core/log/log";
import { randomInterval } from "../../core/random";
import { sleep } from "../../core/sleep";
import { AJAX_IDLE_SETTLE_MS, AJAX_IDLE_TIMEOUT_MS, waitForAjaxIdle } from "../../game/ajaxTracker";
import { ConfigHelper } from "../../game/ConfigHelper";
import { getPage } from "../../game/PageHelper";
import { gotoPage } from "../../game/PageNavigationService";
import {
    findAssignButton,
    findRewardButton,
    findStartButton,
    findUnselectedGirls,
    hasNoGirlsMessage,
    hasPowerText,
    isStartBlocked,
    readAllPowerText,
    readPowerNeededText,
    readRemainingText,
    readSelectableGirls,
} from "../../game/placeOfPowerPage";
import { chooseGirls, isStayTooLong, parsePowerNeeded, PlaceGirl, scoreTeam } from "./decide";
import {
    allPlacesEnabled,
    forgetStartList,
    precisionEnabled,
    rememberUnableToStart,
    removeFromStartList,
    targetedPlace,
} from "./state";

function openPlace(index: string | number): void {
    // Self-heal for a failed navigation (#1598: a locked place kept the bot in
    // an endless "Navigating to powerplaceN page" loop). The caller passes the
    // index as text and the stored one is a number, so this branch is not reached.
    const storedPopTargetNum = targetedPlace.read() ?? NaN;
    if (!isNaN(storedPopTargetNum) && index === storedPopTargetNum) {
        rememberUnableToStart(index, "Navigation to powerplace" + index + " page failed back to home page.");
        removeFromStartList(index);
        targetedPlace.clear();
        return;
    }
    logHHAuto("Navigating to powerplace" + index + " page.");
    // The query parameter is `pop_id`, not `index` (#1782): with `index` the
    // targeted place does not load, and it is never started.
    gotoPage(ConfigHelper.getHHScriptVars("pagesIDActivities"), { tab: "pop", pop_id: index });
    targetedPlace.write(Number(index));
}

/** Claims a reward the list has left behind. True when the list has to be read anew. */
async function claimLeftoverReward(index: string | number): Promise<boolean> {
    const button = findRewardButton();
    if (button.length === 0) return false;
    button.trigger("click");
    logHHAuto("Claimed powerplace" + index);
    await sleep(randomInterval(200, 500));
    if (allPlacesEnabled.read()) return false;
    forgetStartList();
    gotoPage(ConfigHelper.getHHScriptVars("pagesIDPowerplacemain"));
    return true;
}

function logChosenTeam(powerNeeded: number, team: PlaceGirl[], startTime: number): void {
    logHHAuto("PoP precision: calculating this team took " + (performance.now() - startTime) + "ms");
    let teamPower = 0;
    team.forEach((girl) => {
        teamPower += girl.power;
    });
    logHHAuto("PoP teamPower:" + teamPower);
    logHHAuto("PoP teamScore:" + (team.length > 0 ? scoreTeam(powerNeeded, team) : 0));
    logHHAuto("PoP chosenTeam (" + team.length + " girls):" + JSON.stringify(team));
}

/** Clicks the girls whose power comes closest to the needed one without going over. */
function selectGirlsForPower(): void {
    const powerNeeded = parsePowerNeeded(readPowerNeededText());
    const selectable = readSelectableGirls();
    if (selectable.length === 0) return;
    const girls = selectable.map(({ id, power }) => ({ id, power }));
    girls.sort((a, b) => a.power - b.power);

    // Debug is switched on with sessionStorage "HHAuto_Temp_Debug" = "true" in the browser console
    const debug = debugEnabled.read();
    let startTime = 0;
    if (debug) {
        logHHAuto("PoP debug is enabled");
        logHHAuto("PoP power needed:" + powerNeeded);
        startTime = performance.now();
    }

    const chosenTeam = chooseGirls(powerNeeded, girls);
    if (debug) logChosenTeam(powerNeeded, chosenTeam, startTime);

    selectable.forEach((girl) => {
        chosenTeam.forEach((chosenGirl) => {
            if (girl.id === chosenGirl.id) girl.click();
        });
    });
}

/** Chooses the girls itself. Returns why the place is to be skipped, if it is. */
async function startWithOwnChoice(index: string | number): Promise<string | undefined> {
    if (hasPowerText()) {
        selectGirlsForPower();
        await sleep(randomInterval(200, 500));
    }
    const remainText = readRemainingText();
    if (remainText === undefined) return undefined;
    logHHAuto("PoP remainText: " + remainText);
    if (debugEnabled.read()) logHHAuto("PoP acting-power-text: " + readAllPowerText());
    // The choice does not get the stay below 9.5 hours.
    if (isStayTooLong(remainText)) return "too much time remaining.";

    const startButton = findStartButton();
    if (startButton.length > 0) {
        startButton[0].click();
        logHHAuto("Started powerplace" + index);
        await sleep(randomInterval(1000, 2000));
    }
    return undefined;
}

/** Sends the only girl there is, or has the game choose. */
async function assignGirls(index: string | number): Promise<void> {
    const unselected = findUnselectedGirls();
    if (unselected.length === 1) {
        unselected.trigger("click");
        logHHAuto("Only one girl available for powerplace n°" + index + " assigning her.");
        await sleep(randomInterval(1200, 2000));
        return;
    }
    const assignButton = findAssignButton();
    if (assignButton.length === 0) {
        logHHAuto("No autoassign button for powerplace" + index);
        return;
    }
    assignButton[0].click();
    logHHAuto("Autoassigned powerplace" + index);
    await sleep(randomInterval(1500, 2000));
}

/** Lets the game choose. Returns why the place is to be skipped, if it is. */
async function startWithGameChoice(index: string | number): Promise<string | undefined> {
    await assignGirls(index);
    const startButton = findStartButton();
    if (startButton.length === 0) return isStartBlocked() ? "not enough girls available." : undefined;

    logHHAuto("Starting powerplace" + index);
    // Wait for the ajax channel to go idle, not for a request with a certain
    // signature (#1782): the game can change the signature of the start
    // request, and a wait for it then never resolves and leaves the loop off.
    // This wait is bounded by a timeout.
    startButton.trigger('click');
    if (!await waitForAjaxIdle(AJAX_IDLE_TIMEOUT_MS, AJAX_IDLE_SETTLE_MS)) {
        logHHAuto("PoP: start AJAX still busy after " + AJAX_IDLE_TIMEOUT_MS + "ms for powerplace" + index);
    }
    return undefined;
}

function skipPlace(index: string | number, reason: string): void {
    rememberUnableToStart(index, "Unable to start Pop " + index + " " + reason);
    removeFromStartList(index);
}

/** One step for the place. True: busy, the page changes. */
export async function startPlace(index: string | number): Promise<boolean> {
    if (getPage() !== "powerplace" + index) {
        openPlace(index);
        return true;
    }
    logHHAuto("On powerplace" + index + " page.");
    targetedPlace.clear();
    // The claim on the list may have failed.
    if (await claimLeftoverReward(index)) return true;

    if (hasNoGirlsMessage()) {
        skipPlace(index, "no girls available.");
        return false;
    }
    const skipReason = precisionEnabled.read() ? await startWithOwnChoice(index) : await startWithGameChoice(index);
    if (skipReason !== undefined) skipPlace(index, skipReason);
    else removeFromStartList(index);
    return false;
}
