// rubric.ts -- what one rubric of the team popup asks for, and the steps its
// calculation reports while it runs.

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

export type RubricProgress =
    | { step: "measuring" | "simulating"; done: number; total: number }
    | { step: "readingHarem"; page: number }
    | { step: "readingGear" };

export type OnRubricProgress = (progress: RubricProgress) => void;

/** Which skill tiers count as filled: today's unlocks, or full development. */
export function chooseHorizon(rubric: Rubric): SkillHorizon {
    return rubric.possible ? "full" : "now";
}
