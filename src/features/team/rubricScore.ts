// rubricScore.ts -- scores the teams of one rubric.
//
// The team stats come from the team model, without a request per team. Tier 2
// counts in the caracs of the girls, Tier 3 in the team's damage, Tier 4 and 5
// in the fight simulation.

import { readHaremSynergies, type TeamCaracs } from "../../game/teamCaracs";
import type { SnapshotOpponent } from "../../mechanics/leagueOpponents";
import { computeEffectivePower, countTeamElements } from "./effectivePower";
import { sumTeamCaracs } from "./girlRating";
import { buildHeroFighter, scoreAgainstOpponents } from "./leagueScore";
import type { RubricPool } from "./rubricPool";
import { fightSkillTiers, targetPoints, tier3Bonus, type SkillHorizon } from "./skillModel";
import { indexGirls, pickGirls } from "./teamGirl";
import {
    calculateModelCaracs, calculatePowerBreakdown, type PowerBreakdown, type TeamInputs, type TeamStatModel,
} from "./teamModel";

export interface TeamScore {
    ids: number[];
    caracs: TeamCaracs;
    /** Effective power, or the expected league points. */
    score: number;
    /** Averaged over the open league fights; null without opponents. */
    winChance: number | null;
}

export interface RubricScorer {
    calculatePower: (ids: number[]) => number;
    scoreTeam: (ids: number[]) => Promise<TeamScore>;
    /** `to` measured against `from`, split by cause; on the effective power in every rubric. */
    compareTeams: (from: number[], to: number[]) => PowerBreakdown;
}

/** With `opponents` a team is scored by the points expected from them. */
export function createRubricScorer(
    pool: RubricPool, model: TeamStatModel, horizon: SkillHorizon, opponents: SnapshotOpponent[] | null,
): RubricScorer {
    const harem = readHaremSynergies();
    const evaluatedById = indexGirls(pool.evaluated);
    const baseById = indexGirls(pool.base);

    const readInputs = (ids: number[]): TeamInputs => {
        const girls = pickGirls(evaluatedById, ids);
        return {
            sum: sumTeamCaracs(girls),
            counts: countTeamElements(girls),
            tier3: tier3Bonus(pickGirls(baseById, ids), (girl) => targetPoints(girl, 3, horizon)),
        };
    };
    const calculate = (ids: number[]): { caracs: TeamCaracs; power: number } => {
        const { sum, counts, tier3 } = readInputs(ids);
        const caracs = calculateModelCaracs(model, sum, counts, tier3, harem);
        return { caracs, power: computeEffectivePower(caracs, counts, harem) };
    };
    const scoreTeam = async (ids: number[]): Promise<TeamScore> => {
        const { caracs, power } = calculate(ids);
        if (!opponents) return { ids, caracs, score: power, winChance: null };
        const tiers = fightSkillTiers(pickGirls(baseById, ids), horizon);
        const fighters = pickGirls(evaluatedById, ids).map((girl, index) => ({ ...girl, skill_tiers_info: tiers[index] }));
        const { points, winChance } = await scoreAgainstOpponents(buildHeroFighter(caracs, fighters, harem), opponents);
        return { ids, caracs, score: points, winChance };
    };
    return {
        calculatePower: (ids) => calculate(ids).power,
        scoreTeam,
        compareTeams: (from, to) => calculatePowerBreakdown(model, harem, readInputs(from), readInputs(to)),
    };
}
