// calculateRubric.ts -- the best team of one rubric of the team popup.
//
// Every candidate is scored, and in the league rubrics every candidate against
// every opponent with an open fight. The caller shows the progress and the
// outcome.
//
// Where the rubrics by effective power find several teams of exactly the same
// score -- girls the team model cannot tell apart -- they take the one Best
// gear can give the most resonance (gearTieBreak.ts). The league rubrics do
// not: their fight simulation reads the girls' skills, which the tie check does
// not compare.

import { nowMs } from "../../core/clock";
import { logHHAuto } from "../../core/log/log";
import type { GirlGearItem } from "../../game/girlArmor";
import { readEditTeamGirlIds } from "../../game/teamPage";
import { readOpponentSnapshot, type OpponentSnapshot } from "../../mechanics/leagueOpponents";
import {
    countGearMatches, inventoryAfterUnequipAll, swapForGearMatches, type GearWearerRaw, type TieBreakResult,
} from "./gearTieBreak";
import { filterEligible, SAME_SCORE } from "./girlRating";
import { isMissToBeAccepted, loadPageModel } from "./pageModel";
import { chooseHorizon, type OnRubricProgress, type Rubric } from "./rubric";
import { readRawGirls, readRubricPool, type Forecast, type RubricPool } from "./rubricPool";
import { createRubricScorer, type RubricScorer, type TeamScore } from "./rubricScore";
import { buildRubricTeams, dropRepeatedTeams, findLeaders, searchBySwaps } from "./rubricTeams";
import type { GirlData } from "./teamGirl";
import { teamKey, type PowerBreakdown } from "./teamModel";
import { pairReplacements } from "./teamSwaps";

export interface RubricPorts {
    onProgress: OnRubricProgress;
    /** Every girl item not worn by anyone; null when unreadable. */
    readGearInventory: () => Promise<GirlGearItem[] | null>;
}

export interface OpponentSummary {
    openFights: number;
    /** Opponents with an open fight. */
    opponents: number;
    ageMinutes: number;
}

/** The proposal against the hexagons, when they hold other girls. */
export interface HexagonComparison {
    /** The hexagons measured against the proposal. */
    breakdown: PowerBreakdown;
    /** Which hexagon girl each new girl replaces, and what she brings over her. */
    replacements: { inId: number; outId: number; gain: PowerBreakdown }[];
}

export interface RubricResult {
    best: TeamScore;
    /** Null while the hexagons are not full. */
    hexagonScore: TeamScore | null;
    comparison: HexagonComparison | null;
    /** The swaps for more resonance; null without any. */
    tie: TieBreakResult | null;
    candidateCount: number;
    opponents: OpponentSummary | null;
    forecast: Forecast | null;
    /** The girls the rubric weighed, as it scored them. */
    girls: GirlData[];
    eligible: Set<number>;
    /** Girls allowed on position 1. */
    leaders: Set<number>;
    scorer: RubricScorer;
}

export type RubricOutcome =
    | { kind: "noOpponents" | "noModel" | "noBlessings" | "noCandidates" }
    /** The player has to agree first (acceptModelMiss in pageModel.ts). */
    | { kind: "modelMiss"; miss: number }
    | { kind: "calculated"; result: RubricResult };

/** The free girl items, read once per page load. */
let pageInventory: GirlGearItem[] | null = null;

export async function calculateRubric(rubric: Rubric, ports: RubricPorts): Promise<RubricOutcome> {
    const snapshot = rubric.scoring === "opponents" ? readOpponentSnapshot() : null;
    const opponents = snapshot && summarizeOpponents(snapshot);
    if (rubric.scoring === "opponents" && !opponents?.openFights) return { kind: "noOpponents" };

    const pageModel = await loadPageModel(ports.onProgress);
    if (!pageModel) return { kind: "noModel" };
    if (isMissToBeAccepted(pageModel)) return { kind: "modelMiss", miss: pageModel.miss };

    const pool = await readRubricPool(rubric, ports.onProgress);
    if (!pool) return { kind: "noBlessings" };
    const built = await buildCandidates(rubric, pool, ports.onProgress);
    if (built.length === 0) return { kind: "noCandidates" };

    const hexagons = readEditTeamGirlIds();
    const scorer = createRubricScorer(pool, pageModel.model, chooseHorizon(rubric), snapshot?.opponents ?? null);
    const found = await searchBySwaps(rubric.id, built, hexagons, pool.evaluated, scorer.calculatePower);
    const teams = dropRepeatedTeams([...built, ...found]);

    const strongest = await findBest(teams, scorer, (done) => {
        if (snapshot) ports.onProgress({ step: "simulating", done, total: teams.length });
    });
    const hexagonScore = hexagons.length === 7 ? await scorer.scoreTeam(hexagons) : null;
    const { best, tie } = snapshot
        ? { best: strongest, tie: null }
        : await breakTie(rubric, strongest, hexagonScore, pool, scorer, ports);
    logHHAuto(`Team selection ${rubric.id}: ${teams.length} candidates, best ${best.ids.join(",")} score ${best.score}`);

    const eligible = filterEligible(pool.evaluated);
    const leader = pool.evaluated.find((girl) => girl.id_girl === best.ids[0]);
    return { kind: "calculated", result: {
        best, hexagonScore, tie, opponents, scorer,
        comparison: hexagonScore && compareWithHexagons(best.ids, hexagons, scorer),
        candidateCount: teams.length,
        forecast: pool.forecast,
        girls: pool.evaluated,
        eligible: new Set(eligible.map((girl) => girl.id_girl)),
        leaders: new Set(leader ? findLeaders(leader, eligible) : []),
    } };
}

function summarizeOpponents({ opponents, timestamp }: OpponentSnapshot): OpponentSummary {
    return {
        openFights: opponents.reduce((sum, { openFights }) => sum + openFights, 0),
        opponents: opponents.filter(({ openFights }) => openFights > 0).length,
        ageMinutes: Math.max(0, Math.round((nowMs() - timestamp) / 60_000)),
    };
}

/**
 * The builder picks its candidates from the girls as the rubric sees them;
 * fully developed, other girls look strong, and the pick of "best now" can be
 * missing -- measured, the possibly-best rubric then chose a team its own score
 * put below that pick. Its candidates are added, so the possibly-best team is
 * never below it.
 */
async function buildCandidates(rubric: Rubric, pool: RubricPool, onProgress: OnRubricProgress): Promise<number[][]> {
    const teams = buildRubricTeams(pool.evaluated);
    if (!rubric.possible) return teams;
    const today = await readRubricPool({ ...rubric, possible: false }, onProgress);
    return today ? dropRepeatedTeams([...teams, ...buildRubricTeams(today.evaluated)]) : teams;
}

/** The first of the highest score. */
async function findBest(teams: number[][], scorer: RubricScorer, onTeam: (done: number) => void): Promise<TeamScore> {
    onTeam(0);
    let best = await scorer.scoreTeam(teams[0]);
    for (let done = 1; done < teams.length; done++) {
        onTeam(done);
        const next = await scorer.scoreTeam(teams[done]);
        if (next.score > best.score) best = next;
    }
    return best;
}

const isSameScore = (a: number, b: number): boolean => Math.abs(a - b) <= SAME_SCORE * Math.abs(b);

/**
 * Hexagons as strong as the pick are one of the equal teams: they are the start
 * and the bar. A swap is proposed only for more resonance than they get, and on
 * a tie they stay -- otherwise the best-now and possibly-best rubrics swap the
 * same position back and forth.
 */
async function breakTie(
    rubric: Rubric, strongest: TeamScore, hexagonScore: TeamScore | null, pool: RubricPool,
    scorer: RubricScorer, ports: RubricPorts,
): Promise<{ best: TeamScore; tie: TieBreakResult | null }> {
    const equalHexagons = hexagonScore && isSameScore(hexagonScore.score, strongest.score) ? hexagonScore : null;
    const inventory = await readPageInventory(ports);
    if (!inventory) return { best: strongest, tie: null };
    const tie = swapForMoreResonance((equalHexagons ?? strongest).ids, inventory, pool, rubric);
    if (tie.swaps.length === 0) return { best: equalHexagons ?? strongest, tie: null };

    // The swap partners leave every model input unchanged; the score is compared
    // once more so a drift can never trade strength for resonance.
    const swapped = await scorer.scoreTeam(tie.ids);
    if (!isSameScore(swapped.score, strongest.score)) {
        logHHAuto(`Team selection ${rubric.id}: gear tie-break dropped, score ${strongest.score} -> ${swapped.score}`);
        return { best: strongest, tie: null };
    }
    logHHAuto(`Team selection ${rubric.id}: same score, Best gear resonance ${tie.before.matches} -> ${tie.after.matches} matches`
        + `${equalHexagons ? " (from the hexagons)" : ""}, swapped `
        + tie.swaps.map((swap) => `${swap.position + 1}: ${swap.from} -> ${swap.to}`).join(", "));
    return { best: swapped, tie };
}

async function readPageInventory(ports: RubricPorts): Promise<GirlGearItem[] | null> {
    if (!pageInventory) {
        ports.onProgress({ step: "readingGear" });
        pageInventory = await ports.readGearInventory();
        if (!pageInventory) logHHAuto("Team selection: the girl equipment could not be read, no gear tie-break");
    }
    return pageInventory;
}

/**
 * Every rubric measures with Best gear on today's item levels: what pressing
 * Best gear gives. With "possible" for the possibly-best rubrics the two
 * rubrics of a week proposed opposite swaps on the same position.
 */
function swapForMoreResonance(ids: number[], free: GirlGearItem[], pool: RubricPool, rubric: Rubric): TieBreakResult {
    const raw = readRawGirls() as unknown as GearWearerRaw[];
    const wearers = new Map(raw.map((girl) => [Number(girl.id_girl), girl]));
    const inventory = inventoryAfterUnequipAll(free, raw);
    return swapForGearMatches(ids, pool, chooseHorizon(rubric),
        (team) => countGearMatches(team, wearers, inventory, "best"));
}

/**
 * What the proposal loses when a replaced girl stands in her place again.
 * Measured in the proposal rather than from the hexagons: a girl who pays off
 * only together with the other new ones read negative as a single swap from the
 * hexagons. The girls are paired so that the gains are largest together.
 */
function compareWithHexagons(proposal: number[], hexagons: number[], scorer: RubricScorer): HexagonComparison | null {
    if (teamKey(hexagons) === teamKey(proposal)) return null;
    const calculateGain = (inId: number, outId: number) =>
        scorer.compareTeams(proposal.map((id) => (id === inId ? outId : id)), proposal);
    return {
        breakdown: scorer.compareTeams(proposal, hexagons),
        replacements: pairReplacements(proposal, hexagons, calculateGain),
    };
}
