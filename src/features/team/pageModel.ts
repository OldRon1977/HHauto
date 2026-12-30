// pageModel.ts -- the team model of this page load, fitted on teams the game
// calculates (teamModel.ts).
//
// Once per page: boosters and hero stats are the page's. The teams are of girls
// without gear, and without Tier 3 where the harem allows -- the Tier-3 model
// is itself off by up to 0.7 %, and measured live it took the fit from 0.06 %
// to 1.6 %.

import { logHHAuto } from "../../core/log/log";
import { pauseBetweenRequests } from "../../game/requestPause";
import { readBattleType, readHaremSynergies, requestTeamCaracs, type TeamCaracs } from "../../game/teamCaracs";
import { gearPieces, tierPoints } from "./baseStats";
import { countTeamElements } from "./effectivePower";
import { sumTeamCaracs } from "./girlRating";
import type { OnRubricProgress } from "./rubric";
import { readRawGirls } from "./rubricPool";
import { currentPoints, tier3Bonus } from "./skillModel";
import { indexGirls, pickGirls, toGirlData, type GirlData } from "./teamGirl";
import {
    calculateModelError, calibrationTeams, fitTeamModel, type CalibrationSample, type TeamStatModel,
} from "./teamModel";

const MEASURE_DELAY_MS = 350;
const RETRY_DELAY_MS = 2000;
const MAX_RETRIES = 2;
/** Miss of the model on its own calibration teams above which it is fitted once more (normal: under 0.1 %). */
const REFIT_MISS = 0.005;
/**
 * Miss above which the player is asked before the calculation: larger than the
 * gap between the script's pick and a good hand-made team (measured 3.5 %), so
 * the pick could be worse than the team the player has.
 */
const ASK_MISS = 0.05;

export interface PageModel {
    model: TeamStatModel;
    /** Largest miss of the model on its calibration teams, as a fraction. */
    miss: number;
}

let pageModel: PageModel | null = null;
/** The player chose to go on despite a large miss. */
let isMissAccepted = false;

/**
 * The model, null when the game did not calculate the teams. A fit that misses
 * its own teams by more than REFIT_MISS is done once more and the better one
 * kept: a booster that runs out during the calibration moves every stat
 * (measured: ego by 18 %).
 */
export async function loadPageModel(onProgress: OnRubricProgress): Promise<PageModel | null> {
    if (!pageModel) {
        const first = await calibrate(onProgress);
        if (!first) return null;
        const second = first.miss > REFIT_MISS ? await calibrate(onProgress) : null;
        pageModel = second && second.miss < first.miss ? second : first;
    }
    return pageModel;
}

/** True while the player has not agreed to calculate with a miss this large. */
export function isMissToBeAccepted({ miss }: PageModel): boolean {
    return miss > ASK_MISS && !isMissAccepted;
}

/** Holds until the next page load. */
export function acceptModelMiss(): void {
    isMissAccepted = true;
}

async function calibrate(onProgress: OnRubricProgress): Promise<PageModel | null> {
    const girls = readCalibrationGirls();
    const teams = calibrationTeams(girls);
    if (teams.length < 3) return null;
    const girlsById = indexGirls(girls);
    const battleType = readBattleType();
    const harem = readHaremSynergies();
    const samples: CalibrationSample[] = [];
    for (const team of teams) {
        onProgress({ step: "measuring", done: samples.length, total: teams.length });
        const caracs = await measureTeam(team, battleType);
        if (!caracs) {
            logHHAuto("Team selection: the game calculated no stats for a calibration team, stopping.");
            return null;
        }
        const members = pickGirls(girlsById, team);
        samples.push({
            sum: sumTeamCaracs(members),
            counts: countTeamElements(members),
            tier3: tier3Bonus(members, (girl) => currentPoints(girl, 3)),
            caracs,
        });
        await pauseBetweenRequests(MEASURE_DELAY_MS);
    }
    const model = fitTeamModel(samples, harem);
    if (!model) return null;
    const miss = calculateModelError(model, samples, harem);
    logHHAuto(`Team selection: team model from ${samples.length} teams, largest miss ${(miss * 100).toFixed(2)} %`);
    return { model, miss };
}

function readCalibrationGirls(): GirlData[] {
    const noGear = readRawGirls().filter((girl) => gearPieces(girl) === 0);
    const noTier3 = noGear.filter((girl) => tierPoints(girl, 3) === 0);
    return (noTier3.length >= 7 ? noTier3 : noGear).map(toGirlData);
}

async function measureTeam(team: number[], battleType: string): Promise<TeamCaracs | null> {
    let answer = await requestTeamCaracs(team, battleType);
    for (let retry = 0; !answer && retry < MAX_RETRIES; retry++) {
        await pauseBetweenRequests(RETRY_DELAY_MS);
        answer = await requestTeamCaracs(team, battleType);
    }
    return answer?.caracs ?? null;
}
