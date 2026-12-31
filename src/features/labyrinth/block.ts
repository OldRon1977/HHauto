// block.ts -- when the block of the labyrinth starts, and what a run of it does
// on each page. The rules are in README.md.

import type { FeatureBlock, GetText } from "../../core/feature/defineFeature";
import { debugEnabled } from "../../core/log/debugMode";
import { logHHAuto } from "../../core/log/log";
import { randomInterval } from "../../core/random";
import { autoLoopEnabled } from "../../core/scheduler/autoLoopSwitch";
import { checkTimer, setTimer } from "../../core/timers/timers";
import { ConfigHelper } from "../../game/ConfigHelper";
import { countHaremGirls, countTeamGirls, findFightButton, readOpponentId } from "../../game/labyrinthTeamPage";
import { getPage } from "../../game/PageHelper";
import { gotoPage } from "../../game/PageNavigationService";
import { noteFightLaunched } from "./drawPause";
import { chooseDifficulty, chooseSquad } from "./entrance";
import { labyrinthEnabled } from "./state";
import { fillTeam } from "./teamEditor";
import { validateTeam } from "./validateTeam";
import { StepResult, takeStep } from "./walk";

const TEAM_SIZE = 7;
/** A popup that never closes or a team that never fills up must not keep a run going for good. */
const MAX_STEPS_PER_RUN = 11;

export const block: FeatureBlock = {
    id: "handleLabyrinth",
    minIntervalMs: 5_000,
    name: "Time to check on labyrinth.",
    action: "labyrinth",
    requiresCompetition: true,
    isReady: () => labyrinthEnabled.read()
        && ConfigHelper.getHHScriptVars("isEnabledLabyrinth", false)
        && checkTimer('nextLabyrinthTime'),
    execute: async (_context, getText, getTooltip) => {
        for (let step = 0; step < MAX_STEPS_PER_RUN; step++) {
            const result = await handlePage(getText, getTooltip);
            if (result !== "again") return result;
        }
        logHHAuto('Labyrinth: max steps reached this tick, backing off.');
        setTimer('nextLabyrinthTime', randomInterval(60, 120));
        return false;
    },
};

async function handlePage(getText: GetText, getTooltip: GetText): Promise<StepResult> {
    switch (getPage()) {
        case ConfigHelper.getHHScriptVars("pagesIDLabyrinthEntrance"):
            return chooseDifficulty();
        case ConfigHelper.getHHScriptVars("pagesIDLabyrinthPoolSelect"):
            return chooseSquad();
        case ConfigHelper.getHHScriptVars("pagesIDLabyrinth"):
            return takeStep();
        case ConfigHelper.getHHScriptVars("pagesIDLabyrinthPreBattle"):
            startFight();
            return true;
        case ConfigHelper.getHHScriptVars("pagesIDEditLabyrinthTeam"):
            return editTeam(getText, getTooltip);
        default:
            gotoPage(ConfigHelper.getHHScriptVars("pagesIDLabyrinth"));
            return true;
    }
}

function startFight(): void {
    logHHAuto("On labyrinth-pre-battle page.");
    const girls = countTeamGirls();
    if (girls < TEAM_SIZE) {
        logHHAuto("Not enough girls, Edit team.");
        gotoPage(ConfigHelper.getHHScriptVars("pagesIDEditLabyrinthTeam"));
        return;
    }
    if (girls > TEAM_SIZE) {
        logHHAuto("Error in parsing, disable laby.");
        labyrinthEnabled.write(false);
        return;
    }
    logHHAuto("Go and fight labyrinth :" + readOpponentId());
    const fightButton = findFightButton();
    if (fightButton.length === 0) {
        logHHAuto("Issue to find labyrinth battle button retry in 60secs.");
        setTimer('nextLabyrinthTime', randomInterval(60, 70));
        return;
    }
    autoLoopEnabled.write(false);
    logHHAuto("setting autoloop to false");
    noteFightLaunched();
    fightButton[0].click();
}

async function editTeam(getText: GetText, getTooltip: GetText): Promise<StepResult> {
    logHHAuto("Fill team.");
    const girlsLeft = countHaremGirls();
    logHHAuto(`Number of girls remaining: ${girlsLeft}`);
    if (girlsLeft < TEAM_SIZE) {
        logHHAuto('Not enough girl to continue. Stopping');
        setTimer('nextLabyrinthTime', randomInterval(5 * 60 * 60, 7 * 60 * 60));
        gotoPage(ConfigHelper.getHHScriptVars("pagesIDHome"));
        return true;
    }
    await fillTeam(getText, getTooltip);
    if (countTeamGirls() === TEAM_SIZE) return validateTeam();
    if (debugEnabled.read()) logHHAuto('Not enough girl selected, retry...');
    return "again";
}
