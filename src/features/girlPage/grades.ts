// grades.ts -- fills the affection of the girl on the page and pays for the grade
// on the page of its quest.

import { logHHAuto } from "../../core/log/log";
import { randomInterval } from "../../core/random";
import { afterRandomPause } from "../../core/randomPause";
import { findMaxOutAllButton, isGradeQuestOffered, readGradeQuestUrl } from "../../game/girlPage";
import { HeroHelper } from "../../game/HeroHelper";
import { readGirlIdOnPage, readGirlOnPage } from "../../game/pageData";
import { gotoPage } from "../../game/PageNavigationService";
import { findGradeButton, readGradePrice } from "../../game/questPage";
import type { KKHaremGirl } from "../../game/types/KKHaremGirl";
import {
    endHaremToolRun, markToolAction, toolAction, toolPaysLastGrade, toolTeam, type ToolAction,
} from "../../mechanics/haremToolRun";
import { canMaxOut, maxOut, maxOutAll } from "./maxOut";
import { openTab } from "./tabs";

const LEVEL_UP: ToolAction = "levelup";
const MAX_QUEST_LINK_LOOKS = 3;

/** True when the page is about to change to the quest of the grade. */
export async function fillAffection(): Promise<boolean> {
    const girl = readGirlOnPage()!;
    await openTab('affection');
    const hasOpenGrade = girl.nb_grades > girl.graded;
    if (!hasOpenGrade) {
        logHHAuto("Girl grade is already maxed out");
        return false;
    }

    const isLastPaid = toolPaysLastGrade.read() === true;
    if (isLastPaid && findMaxOutAllButton('affection').length > 0) {
        // Paying takes the game to the girl's quest by itself. Not paid: the
        // gifts in the inventory are still worth giving, one grade at a time.
        if (await maxOutAll('affection', girl)) return true;
    }
    // With a full bar the quest is offered, and "max out" does not answer (measured).
    const isFilled = canMaxOut('affection') && await maxOut('affection', girl);
    if (!isFilled && !isGradeQuestOffered()) {
        logHHAuto(`No affection to give and no grade to pay for girl ${girl.name} (${girl.id_girl})`);
        return false;
    }
    const isLastGrade = girl.nb_grades <= girl.graded + 1;
    if (isLastGrade && !isLastPaid) {
        logHHAuto("Girl grade reach, keep last to buy manually");
        return false;
    }
    afterRandomPause(() => goToGradeQuest(girl), 1500, 2000);
    return true;
}

/** The link can come later than the answer that fills the bar. */
function goToGradeQuest(girl: KKHaremGirl, look = 1): void {
    const url = readGradeQuestUrl();
    if (url?.includes('/quest/')) {
        logHHAuto('Upgrade for girl ' + girl.id_girl + ' quest:' + url);
        gotoPage(url);
        return;
    }
    logHHAuto(`Can't upgrade girl ${girl.id_girl}: grade (${girl.graded}/${girl.nb_grades}), quest :${url}`);
    if (!url && look < MAX_QUEST_LINK_LOOKS) {
        logHHAuto('Can be loading time, retry in 1s');
        afterRandomPause(() => goToGradeQuest(girl, look + 1), 1000, 1500);
    }
}

/** On the page of the quest. False when the run has ended there. */
export function payGradeQuest(): boolean {
    const button = findGradeButton();
    if (button.length === 0) {
        if (toolPaysLastGrade.read() === true) return goBackToGirl('affection');
        return endRun("ERROR No pay button found stopping.");
    }
    const price = readGradePrice(button);
    if (price === null) return endRun("ERROR No price node on grade-complete button, stopping.");

    markToolAction();
    if (price <= HeroHelper.getMoney()) {
        logHHAuto("Spending " + price + " Money to proceed.");
        afterRandomPause(() => button.trigger('click'), 500, 800);
        return true;
    }
    if (toolAction.read() === LEVEL_UP) {
        // This grade waits, her levels and the other girls do not.
        logHHAuto("Need " + price + " Money to proceed.");
        stopQuestTrips(Number(readGirlIdOnPage()));
        return goBackToGirl('experience');
    }
    return endRun("Need " + price + " Money to proceed.");
}

function endRun(reason: string): false {
    logHHAuto(reason);
    endHaremToolRun();
    return false;
}

function goBackToGirl(tab: ToolAction): true {
    gotoPage('/girl/' + readGirlIdOnPage(), { resource: tab }, randomInterval(1500, 2500));
    return true;
}

/** Level-up team: no more trips to this girl's quest. */
function stopQuestTrips(girlId: number): void {
    const team = toolTeam.read();
    if (!team) return;
    toolTeam.write({ ...team, levelUpTrips: { ...team.levelUpTrips, [girlId]: Number.MAX_SAFE_INTEGER } });
}
