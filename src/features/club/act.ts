// act.ts -- the buttons of the champions tab on the club page.

import {
    findChallengeContainers,
    findChampionCooldownSkipButtons,
    findTeamCooldownSkipButtons,
} from "../../game/clubPage";

/** Hides the team skip, and shows the challenge unless the champion's cool-down can be skipped. */
export function arrangeChampionButtons(): void {
    findTeamCooldownSkipButtons().css("display", "none");
    if (!findChampionCooldownSkipButtons().length) {
        findChallengeContainers().css("display", "block");
    }
}
