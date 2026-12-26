// listRun.ts -- the run over the girls the player has filtered on the harem page.

import { logHHAuto } from "../../core/log/log";
import { randomInterval } from "../../core/random";
import { sleep } from "../../core/sleep";
import { readAvailableScrolls } from "../../game/girlPage";
import { endHaremToolRun, toolGirlIds, toolGoesToEnd } from "../../mechanics/haremToolRun";
import { fillAffection } from "./grades";
import { raiseAllLevels } from "./levels";
import { canMaxOut, maxOut } from "./maxOut";
import { estimateSeconds, findPlace, goBackToHarem, goToNextGirl, showMaxingOut, type GirlPlace, type RunStep } from "./runStep";
import { upgradeSkills } from "./skills";
import { openTab } from "./tabs";

/** False after the last girl: the run has ended. */
export async function continueListRun(step: RunStep): Promise<boolean> {
    const girlIds = toolGirlIds.read() ?? [];
    logHHAuto("filteredGirlsList", girlIds);
    if (girlIds.length === 0) logHHAuto("ERROR: no girls stored");
    const place = findPlace(girlIds, "" + step.girl.id_girl);

    if (await giveToGirl(step, place)) {
        logHHAuto("Going to girl quest");
        return true;
    }
    if (goToNextGirl(place, step.action)) return true;
    goBackToHarem(step.girl);
    endHaremToolRun();
    return false;
}

/** True when the page is about to change to the quest of her grade. */
async function giveToGirl(step: RunStep, place: GirlPlace): Promise<boolean> {
    const { girl, action, getText } = step;
    const goesToEnd = toolGoesToEnd.read() === true;
    const isLast = place.nextGirlId === undefined;
    const lastGirl = '<br />' + getText("giveLastGirl");

    if (goesToEnd && action === 'affection') {
        const hasAllGrades = Number(girl.graded) === Number(girl.nb_grades);
        const progress = isLast && hasAllGrades ? lastGirl : place.progress;
        step.showMessage(action, `${girl.name} ${girl.graded}/${girl.nb_grades}star : Girl ${progress}`, estimateSeconds(place));
        return fillAffection();
    }
    if (goesToEnd && action === 'experience') {
        showMaxingOut(step, action, place);
        await raiseAllLevels();
        return false;
    }
    if (action === 'skills') {
        showMaxingOut(step, action, place);
        await openTab(action);
        logHHAuto('Upgrade skills, Scroll available: ' + readAvailableScrolls());
        await upgradeSkills();
        await sleep(randomInterval(400, 700));
        return false;
    }

    await openTab(action);
    const progress = isLast ? lastGirl : place.progress;
    if (canMaxOut(action)) {
        showMaxingOut(step, action, place, progress);
        await maxOut(action, girl);
    } else {
        logHHAuto("Max out button not clickable or not found");
        step.showMessage(action, `${girl.name} ${getText("giveMaxedOut")} : ${progress}`, estimateSeconds(place));
    }
    return false;
}
