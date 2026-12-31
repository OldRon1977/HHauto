// teamBuild.ts -- which girls the automatic team building puts in place of those
// who gain no experience. Reads and saves nothing; that is teamSaving.ts.

import type { PentaDrillCandidate, PentaDrillTeam } from "../../game/pentaDrillPage";
import { getAwakeningCost, getLevelCap, LAST_LEVEL } from "../../mechanics/girlAwakening";

/** Only one rarity, or an order; the rarity counts before the level. */
export const RARITY_CHOICES = [
    "any", "mythicFirst", "legendaryFirst", "mythicToCommon", "commonToMythic",
    "onlyMythic", "onlyLegendary", "onlyEpic", "onlyRare", "onlyCommon",
] as const;
export type RarityChoice = typeof RARITY_CHOICES[number];

export const LEVEL_CHOICES = ["low", "high", "almostFinished"] as const;
export type LevelChoice = typeof LEVEL_CHOICES[number];

const COMMON = 0;
const RARITY_RANKS: Record<string, number> = { starting: COMMON, common: COMMON, rare: 1, epic: 2, legendary: 3, mythic: 4 };

/** Measured: the experience of a girl who has just reached the last level, by rarity rank. */
const XP_AT_LAST_LEVEL = [358_370, 429_970, 501_555, 573_149, 1_432_338];

const ONLY: Partial<Record<RarityChoice, number>> = {
    onlyCommon: COMMON, onlyRare: 1, onlyEpic: 2, onlyLegendary: 3, onlyMythic: 4,
};

/** Lower comes first. */
const RARITY_ORDER: Partial<Record<RarityChoice, (rank: number) => number>> = {
    mythicFirst: (rank) => rank === 4 ? 0 : 1,
    legendaryFirst: (rank) => rank === 3 ? 0 : 1,
    mythicToCommon: (rank) => -rank,
    commonToMythic: (rank) => rank,
};

const LEVEL_ORDER: Record<LevelChoice, (a: PentaDrillCandidate, b: PentaDrillCandidate) => number> = {
    low: (a, b) => a.level - b.level || a.xp - b.xp,
    high: (a, b) => b.level - a.level || b.xp - a.xp,
    almostFinished: (a, b) => countMissingXp(a) - countMissingXp(b),
};

const readRank = (girl: PentaDrillCandidate) => RARITY_RANKS[girl.rarity] ?? COMMON;
const countMissingXp = (girl: PentaDrillCandidate) => XP_AT_LAST_LEVEL[readRank(girl)] - girl.xp;
const isAtCap = (girl: PentaDrillCandidate) => girl.level >= getLevelCap(girl.awakeningLevel);

export interface BuildWishes {
    rarity: RarityChoice;
    level: LevelChoice;
    /** Whether a girl at her cap may be awakened; false for all of them without "Awaken girls". */
    canBeAwakened: (girl: { id: number; cap: number }) => boolean;
    /** By element; an element that is not named is not known to be short. */
    gems: Readonly<Record<string, number>>;
}

export interface Swap {
    out: PentaDrillCandidate;
    in: PentaDrillCandidate;
}

export interface TeamBuild {
    teams: PentaDrillTeam[];
    swaps: Swap[];
    /** How many girls without experience stay, because nobody is left to replace them. */
    left: number;
}

/** The girls who may take a place, the best one first. */
function sortCandidates(girls: readonly PentaDrillCandidate[], { rarity, level }: BuildWishes): PentaDrillCandidate[] {
    const only = ONLY[rarity];
    const order = RARITY_ORDER[rarity] ?? (() => 0);
    return girls
        .filter((girl) => girl.level < LAST_LEVEL && (only === undefined || readRank(girl) === only))
        .sort((a, b) => order(readRank(a)) - order(readRank(b)) || LEVEL_ORDER[level](a, b) || a.id - b.id);
}

/**
 * Replaces the girls at the last level and those at their cap who cannot be
 * awakened. Everybody else keeps her place, and a new girl takes the place of
 * the one who leaves.
 */
export function buildTeams(
    teams: readonly PentaDrillTeam[], girls: readonly PentaDrillCandidate[], wishes: BuildWishes,
): TeamBuild {
    const canBeAwakened = (girl: PentaDrillCandidate) =>
        wishes.canBeAwakened({ id: girl.id, cap: getLevelCap(girl.awakeningLevel) });
    const isUseful = (girl: PentaDrillCandidate) =>
        girl.level < LAST_LEVEL && (!isAtCap(girl) || canBeAwakened(girl));

    const inTeams = new Set(teams.flatMap((team) => team.girls));
    const byId = new Map(girls.map((girl) => [girl.id, girl]));
    const waiting = sortCandidates(girls.filter((girl) => !inTeams.has(girl.id) && isUseful(girl)), wishes);

    // The gems of an element pay for the girls in turn, not for each of them.
    const gems = { ...wishes.gems };
    const takeNext = (): PentaDrillCandidate | undefined => {
        for (let girl = waiting.shift(); girl; girl = waiting.shift()) {
            if (!isAtCap(girl)) return girl;
            const cost = getAwakeningCost(girl.rarity, girl.awakeningLevel);
            const amount = gems[girl.element] ?? Infinity;
            if (amount < cost) continue;
            gems[girl.element] = amount - cost;
            return girl;
        }
        return undefined;
    };

    const swaps: Swap[] = [];
    let left = 0;
    const built = teams.map((team) => ({
        ...team,
        girls: team.girls.map((id) => {
            const girl = byId.get(id);
            if (!girl || isUseful(girl)) return id;
            const next = takeNext();
            if (!next) {
                left++;
                return id;
            }
            swaps.push({ out: girl, in: next });
            return next.id;
        }),
    }));
    return { teams: built, swaps, left };
}

/** Whether both are the same teams with the same girls in the same places. */
export function areSameTeams(a: readonly PentaDrillTeam[], b: readonly PentaDrillTeam[]): boolean {
    const describe = (teams: readonly PentaDrillTeam[]) => teams.map(({ id, girls }) => `${id}:${girls.join()}`).sort().join("|");
    return describe(a) === describe(b);
}
