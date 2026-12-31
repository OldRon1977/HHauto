// levelUpTeam.ts -- "Level-up team": the start of the run that gives every girl
// in the hexagons all her grades and then all her levels, girl by girl, with the
// game's own "Max Grade-up" (gifts, money for missing gifts, the grade quests)
// and "Max Level-up" (books, gems for the awakenings). The run itself goes over
// the girl pages (features/girlPage) and returns to the team page.
//
// Skills unlock by grade and level, so this comes before "Stuff Team".

import type { WorkPauseControl } from "../../core/feature/WorkPauseControl";
import { logHHAuto } from "../../core/log/log";
import { autoLoopEnabled } from "../../core/scheduler/autoLoopSwitch";
import { HeroHelper } from "../../game/HeroHelper";
import { gotoPage } from "../../game/PageNavigationService";
import { findAvailableGirl, readAvailableGirls, readEditTeamGirlIds } from "../../game/teamPage";
import type { KKTeamGirl } from "../../game/types/KKTeamGirl";
import {
    markToolAction, toolAction, toolMode, toolMoneyAtStart, toolPaysLastGrade, toolTeam,
} from "../../mechanics/haremToolRun";
import { TeamData } from "../../mechanics/TeamData";
import { FULL_LEVEL } from "./skillModel";

interface GirlProgress {
    id: number;
    name: string;
    level: number;
    grade: number;
    gradeCount: number;
}

/** False when nobody in the hexagons lacks a grade or a level, or the page has no list of girls. */
export function startLevelUpTeam(workPause: WorkPauseControl): boolean {
    const girls = readUnfinishedGirls();
    if (girls === null) {
        logHHAuto("Error: availableGirls not found on the edit team page, cancel action");
        return false;
    }
    if (girls.length === 0) {
        logHHAuto("Level-up team: every hexagon girl is fully developed");
        return false;
    }
    logHHAuto("Level-up team: " + girls.map((girl) =>
        `${girl.name} (${girl.id}) level ${girl.level}, grade ${girl.grade}/${girl.gradeCount}`).join(", "));

    const team = new TeamData();
    team.girlIds = girls.map(({ id }) => id);
    team.team = team.girlIds.map((id) => ({ id_girl: id }) as KKTeamGirl);

    toolTeam.write(team);
    toolAction.write("levelup");
    toolMode.write("team");
    // Every grade, the last one included (the harem's "Upgrade max").
    toolPaysLastGrade.write(true);
    toolMoneyAtStart.write(HeroHelper.getMoney());
    markToolAction();
    autoLoopEnabled.write(false);
    workPause.start("team");
    gotoPage(`/girl/${team.girlIds[0]}`, { resource: "affection" });
    return true;
}

/** The hexagon girls that lack a grade or a level; null when the page has no list of girls. */
function readUnfinishedGirls(): GirlProgress[] | null {
    const available = readAvailableGirls();
    if (!available) return null;
    return readEditTeamGirlIds().flatMap((id) => {
        const entry = findAvailableGirl(available, id);
        if (!entry) return [];
        const girl = {
            id,
            name: String(entry.name ?? id),
            level: Number(entry.level),
            grade: Number(entry.graded),
            gradeCount: Number(entry.nb_grades),
        };
        return girl.grade < girl.gradeCount || girl.level < FULL_LEVEL ? [girl] : [];
    });
}
