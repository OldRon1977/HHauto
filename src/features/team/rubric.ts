// rubric.ts -- the rubrics of the team popup: what each asks for, and the steps
// its calculation reports while it runs.
//
// Six rubrics in three groups, kept visibly apart because they answer
// different questions:
//
//   This week, by stats and blessings -- no opponents. For the hours after
//     the weekly blessing change, when the league has not switched yet.
//   This week, against the league opponents -- the league snapshot, every
//     opponent weighed by the fights still open against him (0-3).
//   Next week, by stats and blessings -- the coming blessings on today's
//     girls.
//
// Each group comes twice: the best team now, and the "possibly best" one --
// every girl projected to full development (level 750, every grade).

import type { SkillHorizon } from "./skillModel";

export interface Rubric {
    id: string;
    /** Whose blessings count: the running week's or the coming one's. */
    week: "this" | "next";
    /** Every girl at full development instead of as she is today. */
    possible: boolean;
    /** By effective power, or by the points expected from the open league opponents. */
    scoring: "effective" | "opponents";
}

export type RubricGroup = "stats" | "league" | "next";

export interface PopupRubric extends Rubric {
    group: RubricGroup;
    titleKey: string;
}

export const RUBRICS: PopupRubric[] = [
    { id: "S1", group: "stats", titleKey: "teamSelThisStats", week: "this", possible: false, scoring: "effective" },
    { id: "S2", group: "stats", titleKey: "teamSelThisStatsPossible", week: "this", possible: true, scoring: "effective" },
    { id: "L1", group: "league", titleKey: "teamSelThisLeague", week: "this", possible: false, scoring: "opponents" },
    { id: "L2", group: "league", titleKey: "teamSelThisLeaguePossible", week: "this", possible: true, scoring: "opponents" },
    { id: "N1", group: "next", titleKey: "teamSelNextStats", week: "next", possible: false, scoring: "effective" },
    { id: "N2", group: "next", titleKey: "teamSelNextStatsPossible", week: "next", possible: true, scoring: "effective" },
];

export type RubricProgress =
    | { step: "measuring" | "simulating"; done: number; total: number }
    | { step: "readingHarem"; page: number }
    | { step: "readingGear" };

export type OnRubricProgress = (progress: RubricProgress) => void;

/** Which skill tiers count as filled: today's unlocks, or full development. */
export function chooseHorizon(rubric: Rubric): SkillHorizon {
    return rubric.possible ? "full" : "now";
}
