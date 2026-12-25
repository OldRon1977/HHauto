// act.ts -- one step of the Boss Bang on the page that is open.
//
// Every function returns true while the event goes on: the caller then holds
// the slot, and the next call goes on from what the page shows.

import { nowMs } from "../../core/clock";
import { logHHAuto } from "../../core/log/log";
import { randomInterval } from "../../core/random";
import { setTimer } from "../../core/timers/timers";
import {
    acquirePostMutex, AJAX_IDLE_SETTLE_MS, AJAX_IDLE_TIMEOUT_MS, awaitServerSettleAfterPost, releasePostMutex,
    waitForAjaxIdle,
} from "../../game/ajaxTracker";
import {
    countBuiltTeams, countPlacedGirls, findAddTeamLinks, findAutoFillButton, findBangButton, findChestButtons,
    findConfirmButton, findRewardPopupButton, findSkipButton, findTeamSlot, findValidateButton, isBattlePage,
    isBossBangTabOpen, isTeamPage, readReadyTeams,
} from "../../game/bossBangPage";
import { ConfigHelper } from "../../game/ConfigHelper";
import { addNutakuSession, gotoPage, safeNavigateHref } from "../../game/PageNavigationService";
import { readEventList, storeEventList } from "../../mechanics/eventRegistry";
import { chooseTeam } from "./decide";
import { readStep, readTargetEventId } from "./read";
import { bossBangEnabled, firstTeam, teamPageOpenedAtMs } from "./state";

const TEAM_SIZE = 7;
// A battle page that shows neither the result popup nor the skip button this
// long after loading is stuck; the event page is asked again.
const BATTLE_PAGE_STUCK_MS = 30_000;

/** Takes the next step. dueEventId is an event the home page shows, if any. */
export async function takeStep(dueEventId?: string): Promise<boolean> {
    if (isBattlePage()) return workBattlePage();
    if (isTeamPage()) return workTeamPage();
    if (isBossBangTabOpen()) return workEventTab();
    return goToEvent(readTargetEventId(dueEventId));
}

/** False once the event is finished or the switch forbids the step; claiming does not need the switch. */
async function workEventTab(): Promise<boolean> {
    const step = readStep();
    switch (step) {
        case 'claim':
            return claimNextChest();
        case 'build':
            return bossBangEnabled.read() && openTeamPage();
        case 'fight':
            return bossBangEnabled.read() && startFight();
        default:
            logHHAuto(step === 'blocked'
                ? "Boss bang: this account does not meet the requirements."
                : "Boss bang finished: chests claimed, no team left to fight.");
            markCompleted(readTargetEventId());
            return false;
    }
}

/** Marks the event as finished in the event list, so it is not visited again. */
function markCompleted(eventId: string): void {
    if (!eventId) return;
    const eventList = readEventList();
    eventList[eventId] = { ...(eventList[eventId] ?? { id: eventId, type: 'bossBang' }), isCompleted: true };
    storeEventList(eventList);
}

function goToEvent(eventId: string): boolean {
    if (!eventId) {
        logHHAuto("Boss bang: no boss bang event known, nothing to open.");
        setTimer('nextBossBangTime', randomInterval(30, 60) * 60);
        return false;
    }
    logHHAuto("Boss bang: going to the event page.");
    gotoPage(ConfigHelper.getHHScriptVars("pagesIDEvent"), { tab: eventId });
    return true;
}

/**
 * Clicks a button that sends a request and waits until the server is done.
 * The caller holds the mutex that serialises such requests (#1598,
 * docs/decisions/ADR-003-ajax-post-mutex.md); it is released here.
 */
async function clickAndSettle(button: JQuery<HTMLElement>): Promise<void> {
    const start = nowMs();
    button.trigger('click');
    const isIdle = await waitForAjaxIdle(AJAX_IDLE_TIMEOUT_MS, AJAX_IDLE_SETTLE_MS);
    releasePostMutex();
    if (isIdle) await awaitServerSettleAfterPost(nowMs() - start);
}

/**
 * Claims one chest, or closes the reward popup the previous claim opened.
 * One action per call: the popup covers the next button, and a reload
 * between two claims starts again from what the page shows.
 */
async function claimNextChest(): Promise<boolean> {
    const popupButton = findRewardPopupButton();
    if (popupButton.length > 0) {
        logHHAuto("Boss bang: closing the chest reward.");
        popupButton.first().trigger('click');
        return true;
    }
    const button = findChestButtons().first();
    if (!acquirePostMutex('bossbang:claim')) {
        logHHAuto('BossBang: another POST in flight, deferring the chest claim');
        return true;
    }
    logHHAuto("Boss bang: claiming chest " + (button.attr('tier') ?? '?') + ".");
    await clickAndSettle(button);
    return true;
}

function openTeamPage(): boolean {
    const href = findAddTeamLinks().first().attr('href');
    if (!href) return false;
    logHHAuto("Boss bang: building team " + (countBuiltTeams() + 1) + ".");
    teamPageOpenedAtMs.write(nowMs());
    safeNavigateHref(addNutakuSession(href));
    return true;
}

/** Selects the team the setting asks for and opens its battle. */
function startFight(): boolean {
    const slotIndex = chooseTeam(firstTeam.read(), readReadyTeams());
    // The game's own slot handler points the Bang button at this team.
    findTeamSlot(slotIndex).trigger('click');
    const button = findBangButton();
    const href = button.attr('href') || '';
    if (button.attr('disabled') === 'disabled' || !new RegExp('bb_team_index=' + slotIndex + '(\\D|$)').test(href)) {
        logHHAuto("Boss bang: the Bang button did not take team " + (slotIndex + 1) + " (" + href + "), trying again later.");
        setTimer('nextBossBangTime', randomInterval(10, 20) * 60);
        return false;
    }
    logHHAuto("Boss bang: fighting with team " + (slotIndex + 1) + ".");
    // safeNavigateHref lets in-flight game AJAX finish before the URL
    // change; a direct location change aborts open XHRs (issue #1598).
    safeNavigateHref(addNutakuSession(href));
    return true;
}

/**
 * Fills the hexagons if the game left them empty, presses Validate, then
 * confirms; after the confirmation the game saves and returns to the event.
 */
async function workTeamPage(): Promise<boolean> {
    const confirmButton = findConfirmButton();
    if (confirmButton.length > 0) {
        if (!acquirePostMutex('bossbang:createTeam')) {
            logHHAuto('BossBang: another POST in flight, deferring the team confirmation');
            return true;
        }
        logHHAuto("Boss bang: confirming the team.");
        teamPageOpenedAtMs.clear();
        await clickAndSettle(confirmButton);
        return true;
    }
    const placedGirls = countPlacedGirls();
    if (placedGirls < TEAM_SIZE) {
        const autoFillButton = findAutoFillButton();
        if (autoFillButton.length > 0 && placedGirls === 0) {
            logHHAuto("Boss bang: filling the team.");
            autoFillButton.trigger('click');
            return true;
        }
        logHHAuto("Boss bang: only " + placedGirls + " girls for the team, trying again later.");
        setTimer('nextBossBangTime', randomInterval(30, 60) * 60);
        return goToEvent(readTargetEventId());
    }
    const validateButton = findValidateButton();
    if (validateButton.length > 0) {
        logHHAuto("Boss bang: validating the team.");
        validateButton.trigger('click');
    }
    // Without an enabled Validate the confirmation is on its way; the
    // next call finds it.
    return true;
}

/**
 * Closes the result with OK, or skips the fight animation. A page that shows
 * neither for too long goes back to the event.
 */
async function workBattlePage(): Promise<boolean> {
    const popupButton = findRewardPopupButton();
    const isFightOver = popupButton.length > 0;
    const button = isFightOver ? popupButton : findSkipButton();
    if (button.length > 0) {
        if (!acquirePostMutex('bossbang:battle')) {
            logHHAuto('BossBang: another POST in flight, deferring the battle page click');
            return true;
        }
        logHHAuto(isFightOver ? "Boss bang: fight over, OK." : "Boss bang: skipping the fight.");
        await clickAndSettle(button.first());
        return true;
    }
    if (performance.now() > BATTLE_PAGE_STUCK_MS) {
        logHHAuto("Boss bang: battle page shows no result, back to the event.");
        return goToEvent(readTargetEventId());
    }
    return true;
}
