// girlRun.ts -- the run for a single girl: books up to the level the player has
// entered, or gifts up to her last grade. An awakening or a grade loads her page
// anew, and the run goes on there.

import type { GetText } from "../../core/feature/GetText";
import { logHHAuto } from "../../core/log/log";
import { afterRandomPause } from "../../core/randomPause";
import { readGirlOnPage } from "../../game/pageData";
import type { KKHaremGirl } from "../../game/types/KKHaremGirl";
import { LAST_LEVEL } from "../../mechanics/girlAwakening";
import { hideToolMessage, showToolMessage } from "../../mechanics/haremToolMessage";
import { endHaremToolRun, markToolAction, toolAction, toolLevelLimit, toolMode } from "../../mechanics/haremToolRun";
import { hasGemsToAwaken } from "./awakening";
import { fillAffection } from "./grades";
import { raiseToNextAwakening } from "./levels";
import { maxOut } from "./maxOut";
import type { RunStep } from "./runStep";
import { openTab } from "./tabs";

/** The levels between two awakenings. */
const LEVELS_PER_AWAKENING = 50;

const levelAfterNextStep = (girl: KKHaremGirl) => Number(girl.level) + LEVELS_PER_AWAKENING;

const describeLevel = (girl: KKHaremGirl, limit: number) => `${girl.name} ${girl.Xp.cur}xp, level ${girl.level}/${limit}`;

/** From the menu of the girl: notes the run and takes its first step. */
export async function startGirlRun(tab: string, enteredLevel: number, getText: GetText): Promise<void> {
    const girl = readGirlOnPage()!;
    await openTab(tab);
    const limit = Math.min(enteredLevel, LAST_LEVEL);
    if (!(levelAfterNextStep(girl) <= limit)) {
        logHHAuto(Number(girl.level) >= limit
            ? "Girl already above target, ignoring action"
            : "Girl and max out will be above target, ignoring action");
        return;
    }

    showToolMessage(getText, tab, describeLevel(girl, limit), 5);
    toolAction.write(tab);
    toolMode.write('girl');
    toolLevelLimit.write(limit);
    markToolAction();
    if (levelAfterNextStep(girl) >= limit) {
        await maxOut(tab, girl);
        hideToolMessage();
        endHaremToolRun();
    } else {
        afterRandomPause(() => raiseToNextAwakening(tab, girl), 500, 1000);
    }
}

/** False when the run has ended without anything to give. */
export async function continueGirlRun(step: RunStep): Promise<boolean> {
    const { girl, action } = step;
    const limit = toolLevelLimit.read();
    if (action === 'experience' && limit && levelAfterNextStep(girl) <= limit) {
        logHHAuto("haremGirlLimit: " + limit);
        await openTab(action);
        step.showMessage(action, describeLevel(girl, limit), 5);
        if (levelAfterNextStep(girl) >= limit) {
            await maxOut(action, girl);
            hideToolMessage();
            endHaremToolRun();
        } else {
            void raiseToNextAwakening(action, girl);
        }
        return true;
    }
    if (action === 'affection' && girl.nb_grades > girl.graded) {
        step.showMessage(action, `${girl.name} ${girl.graded}/${girl.nb_grades}star`, 2);
        if (await fillAffection()) return true;
        logHHAuto("No more quest");
        hideToolMessage();
        endHaremToolRun();
        return false;
    }
    logHHAuto('ERROR, no action found to be executed. ', {
        haremItem: action, graded: girl.graded, nb_grades: girl.nb_grades, canAwakeGirl: hasGemsToAwaken(girl),
    });
    endHaremToolRun();
    return false;
}
