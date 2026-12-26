// teamRun.ts -- the run over the girls of a team, from the team page: "Stuff Team"
// (skills) and "Level-up team" (grades, then levels).

import type { WorkPauseControl } from "../../core/feature/WorkPauseControl";
import { logHHAuto } from "../../core/log/log";
import { randomInterval } from "../../core/random";
import { sleep } from "../../core/sleep";
import { clickTab, openGearInventory, readAvailableScrolls } from "../../game/girlPage";
import { endHaremToolRun, toolTeam } from "../../mechanics/haremToolRun";
import type { TeamData } from "../../mechanics/TeamData";
import { awakenAndWait } from "./awakening";
import { equipBestGear } from "./gear";
import { fillAffection } from "./grades";
import { LAST_LEVEL, raiseAllLevels } from "./levels";
import { estimateSeconds, findPlace, goBackToHarem, goToNextGirl, showMaxingOut, type GirlPlace, type RunStep } from "./runStep";
import { upgradeSkills } from "./skills";
import { openTab } from "./tabs";

const pauseAfterStep = () => sleep(randomInterval(400, 700));

/** False after the last girl: the run has ended. */
export async function continueTeamRun(step: RunStep, workPause: WorkPauseControl): Promise<boolean> {
    const { girl, action } = step;
    const team = toolTeam.read() ?? {} as TeamData;
    const place = findPlace(team.girlIds ?? [], girl.id_girl as number);
    if (place.index === 0) logHHAuto('Main girl from the team');

    if (action === 'levelup' && await levelUp(step, place, team)) return true;
    if (action.includes('equipment')) await putOnBestGear(step, place);
    if (action.includes('skills')) await raiseSkills(step, place);

    if (goToNextGirl(place, 'experience')) return true;
    if (workPause.isActive()) {
        // The work on the team goes on: the pause takes the run back to the
        // team page on its next tick.
        logHHAuto("No more girls, back to the team page");
        workPause.returnToZone();
    } else {
        goBackToHarem(girl);
    }
    endHaremToolRun();
    return false;
}

/**
 * Grades first: each one is a trip to the girl's quest and back to this page,
 * which comes here again. The levels follow once the grades are done, so the
 * gems are paid once per girl. True when the page is about to change.
 */
async function levelUp(step: RunStep, place: GirlPlace, team: TeamData): Promise<boolean> {
    const { girl } = step;
    const label = `Level-up team: ${girl.name} (${girl.id_girl})`;
    const grade = `${girl.graded}/${girl.nb_grades}`;
    const trips = team.levelUpTrips?.[girl.id_girl] ?? 0;
    if (Number(girl.graded) < Number(girl.nb_grades)) {
        if (trips > Number(girl.nb_grades)) {
            const reason = trips === Number.MAX_SAFE_INTEGER
                ? '(her grade quest costs more than the money)' : `after ${trips} trips to her quest`;
            logHHAuto(`${label} stays ${grade} ${reason}, going on with her levels`);
        } else {
            toolTeam.write({ ...team, levelUpTrips: { ...team.levelUpTrips, [girl.id_girl]: trips + 1 } });
            step.showMessage('affection', `${girl.name} ${grade} : ${place.progress}`, estimateSeconds(place));
            if (await fillAffection()) {
                logHHAuto(`${label} on to her next grade`);
                return true;
            }
        }
    }

    step.showMessage('experience', `${girl.name} : ${place.progress}`, estimateSeconds(place));
    // Measured at the cap: "Max reached. Awaken!", and Max Level-up stays
    // disabled with books in the inventory. The awakening loads the page anew.
    if (Number(girl.level) >= Number(girl.level_cap) && Number(girl.level) < LAST_LEVEL) {
        await openTab('experience');
        if (await awakenAndWait(girl)) return true;
    }
    await raiseAllLevels();
    await pauseAfterStep();
    return false;
}

async function putOnBestGear(step: RunStep, place: GirlPlace): Promise<void> {
    clickTab('equipment');
    await pauseAfterStep();
    showMaxingOut(step, 'equipment', place);
    openGearInventory();
    await pauseAfterStep();
    await equipBestGear(step.girl);
}

async function raiseSkills(step: RunStep, place: GirlPlace): Promise<void> {
    await openTab('skills');
    showMaxingOut(step, 'skills', place);
    logHHAuto('Upgrade skills, Scroll available: ' + readAvailableScrolls());
    // Only the main girl gets the fifth tier.
    await upgradeSkills(place.index === 0 ? 5 : 4);
    await pauseAfterStep();
}
