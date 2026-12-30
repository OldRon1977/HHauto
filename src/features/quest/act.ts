// act.ts -- one step of the quests: the way to the quest, the popups over it,
// the button of the step.

import { logHHAuto } from "../../core/log/log";
import { randomInterval } from "../../core/random";
import { afterRandomPause } from "../../core/randomPause";
import { kickAutoLoop } from "../../core/scheduler/autoLoopKick";
import { autoLoopEnabled } from "../../core/scheduler/autoLoopSwitch";
import { setTimer } from "../../core/timers/timers";
import { ConfigHelper } from "../../game/ConfigHelper";
import { HeroHelper, readEnergy } from "../../game/HeroHelper";
import { getPage } from "../../game/PageHelper";
import { gotoPage } from "../../game/PageNavigationService";
import {
    closeMessagePopup, closeNoMoneyPopup, confirmLevelUp, describeButtons, findFirstChoice, findFreeButton, findNoMoneyPopup,
    findPlayRewardButton, findRewardButtons, findStepButtons, isFinishedQuestShown, readButtonPrice, readItemCount, readMissingMoney,
    readOpenPath, readOpenSideQuestUrl, readStepPrice, SIDE_QUESTS_PAGE,
} from "../../game/questPage";
import { questRequirement } from "../../mechanics/questNeeds";
import { goToNextQuestOrHome, lookForNextWorld, readFinishedWorld, readMainQuestUrl } from "./nextQuest";
import { isMainQuestDue, isSideQuestDue, pauseMainQuests, pauseSideQuests } from "./pause";

/** Runs after the game has refused a step for money. */
export const NO_MONEY_TIMER = "nextQuestMoneyAttempt";
/** The money is usually back by then. */
const NO_MONEY_PAUSE_SECS = 1200;

/** The next step, wherever the script is. False when there is nothing to wait for on this page. */
export function takeQuestStep(): boolean {
    const page = getPage();
    const mainQuestUrl = readMainQuestUrl();
    const isMainDue = isMainQuestDue();
    if (!isMainDue && page === SIDE_QUESTS_PAGE && isSideQuestDue()) return openSideQuest();
    if (page !== ConfigHelper.getHHScriptVars("pagesIDQuest") || (isMainDue && readOpenPath() !== mainQuestUrl)) {
        return goToNextQuestOrHome();
    }

    closeMessagePopup();
    confirmLevelUp();
    if (takeRewards()) return true;
    // Before the button of the step: it is grey under this popup and would be waited for.
    if (isRefusedForMoney()) return false;
    // Also before it: the archive arrows are buttons and would count as an
    // unknown step, which switches the quests off (#1773).
    if (isFinishedQuestShown()) return leaveFinishedQuest(isMainDue);
    return takeStep();
}

function openSideQuest(): boolean {
    const url = readOpenSideQuestUrl();
    if (url !== undefined) {
        logHHAuto("Navigating to side quest.");
        return gotoPage(url);
    }
    pauseSideQuests();
    // Not a reload: this page is in no list of the script, and the other
    // blocks would go on working on it (#1672).
    return gotoPage(ConfigHelper.getHHScriptVars("pagesIDHome"));
}

/**
 * The popup with a girl won by the quest lies over the button of the step.
 * Not closeRewardPopupIfAny: this clicks the first blue or purple button, which
 * that one does not (mechanics/rewardPopup.ts).
 */
function takeRewards(): boolean {
    const buttons = findRewardButtons();
    if (buttons.length === 0) return false;
    logHHAuto("Close reward popup blocking the quest.");
    buttons.first().trigger("click");
    return true;
}

/**
 * The step is paid only when the money the page shows is enough, so this popup
 * means that the page was wrong. The timer keeps the script from trusting it
 * again.
 */
function isRefusedForMoney(): boolean {
    const popup = findNoMoneyPopup();
    if (popup.length === 0) return false;
    const missing = readMissingMoney(popup);
    const price = readStepPrice();
    const needed = price > 0 ? price : HeroHelper.getMoney() + missing;
    logHHAuto(`Quest step refused for money: ${missing} missing, need ${needed}.`
        + ` Not trying again for ${NO_MONEY_PAUSE_SECS / 60} minutes.`);
    closeNoMoneyPopup(popup);
    questRequirement.write("$" + needed);
    setTimer(NO_MONEY_TIMER, NO_MONEY_PAUSE_SECS);
    return true;
}

/** While the main quests are due, the finished quest is the one the main adventure is at. */
function leaveFinishedQuest(isMainDue: boolean): boolean {
    if (isMainDue) {
        const world = readFinishedWorld();
        if (world > 0) {
            void lookForNextWorld(world);
            return true;
        }
        pauseMainQuests();
    } else {
        logHHAuto("Quest page shows a finished quest, leaving it.");
    }
    return goToNextQuestOrHome();
}

function findStep(): JQuery<HTMLElement> {
    const buttons = findStepButtons();
    if (buttons.length > 0) return buttons;
    logHHAuto("Search for choice buttons");
    const choice = findFirstChoice();
    return choice.length > 0 ? choice : findFreeButton();
}

function takeStep(): boolean {
    const button = findStep();
    const kind = button.attr("id");
    if (button.length === 0) {
        logHHAuto("Could not find resume button.");
        return true;
    }
    if (button.attr("disabled") && kind !== "end_play") {
        logHHAuto("Button is disabled for animation wait a bit.");
        return true;
    }
    if (isStepReady(kind, button)) clickStep(button);
    return true;
}

/** Whether the button is to be clicked. Notes what the step needs from the other blocks or the player. */
function isStepReady(kind: string | undefined, button: JQuery<HTMLElement>): boolean {
    switch (kind) {
        case "free":
            logHHAuto("Proceeding for free.");
            return true;
        case "pay":
            return canPay(button);
        case "use_item":
            logHHAuto("Proceeding by using X" + readItemCount() + " of the required item.");
            return true;
        case "battle":
            logHHAuto("Quest need battle...");
            questRequirement.write("battle");
            return true;
        case "finish":
            logHHAuto("Reached end of current side quest. Proceeding to next.");
            return true;
        case "end_archive":
            logHHAuto("Reached end of current archive. Proceeding to next archive.");
            return true;
        case "end_play": {
            const reward = findPlayRewardButton();
            if (button.attr("disabled") && reward.length > 0) {
                logHHAuto("Reached end of current archive. Claim reward.");
                reward.trigger("click");
                return false;
            }
            logHHAuto("Reached end of current play. Proceeding to next play.");
            return true;
        }
        case "outfit":
            logHHAuto("Change outfit needed.");
            questRequirement.write("outfit");
            return true;
        default:
            logHHAuto("Could not identify given resume button: " + kind + ", #controls buttons: " + describeButtons());
            questRequirement.write("unknownQuestButton");
            return false;
    }
}

function canPay(button: JQuery<HTMLElement>): boolean {
    const { amount, isEnergy } = readButtonPrice(button);
    const available = isEnergy ? readEnergy("quest") : HeroHelper.getMoney();
    const unit = isEnergy ? "Energy" : "Money";
    if (amount <= available) {
        logHHAuto(`Spending ${amount} ${unit} to proceed.`);
        return true;
    }
    logHHAuto(`${isEnergy ? "Quest requires" : "Need"} ${amount} ${unit} to proceed.`);
    questRequirement.write((isEnergy ? "*" : "$") + amount);
    return false;
}

function clickStep(button: JQuery<HTMLElement>): void {
    autoLoopEnabled.write(false);
    logHHAuto("setting autoloop to false");
    afterRandomPause(() => {
        button.trigger("click");
        autoLoopEnabled.write(true);
        logHHAuto("setting autoloop to true");
        kickAutoLoop(randomInterval(800, 1200));
    }, 500, 800);
}
