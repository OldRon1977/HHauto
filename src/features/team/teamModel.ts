// teamModel.ts -- The team stat model behind the team selection rubrics of the
// Team optimization popup on the edit-team page: three groups (this week by
// stats, this week against the open league opponents, next week by stats),
// each as the best team now and the possibly best one.
//
// The team stats: the game's own calculation (team_calculate_caracs) is, per
// stat, linear in the sum of the seven girls' caracs, times the element
// synergy of that stat:
//
//   stat = (a + b x sum of carac1..3) x (1 + synergy)     damage also x (1 + Tier 3)
//
// Measured on two games, 200 and 70 teams of girls without gear: within
// 0.06 % and 0.09 %; carac1, carac2 and carac3 count alike, the hero class
// does not enter. a and b belong to the account and its boosters (the hero's
// stats, the boosters active) -- measured, an expiring booster moved ego by
// 18 % -- so they are fitted on teams the game calculates when the popup
// needs them (fitTeamModel), not fixed. Harmony (chance) does not depend on
// the girls (slope 0). Gear does not fit this formula: an item adds ego,
// damage and defense of its own on top of its caracs, with resonance -- the
// calibration teams therefore hold no girl with gear.
//
// With the model the girls can be scored in a state the game cannot
// calculate: without their gear and skills (features/team/baseStats.ts), fully
// developed, or with next week's blessings.
//
// Depends on: features/team/effectivePower.ts (synergies),
//   features/team/girlRating.ts, game/teamCaracs.ts (TeamCaracs)
// Used by: pageModel.ts, rubricScore.ts, rubricTeams.ts, calculateRubric.ts,
//   rubricText.ts, Module/TeamSelectionPopup.ts; PowerBreakdown also by
//   teamSwaps.ts, breakdownText.ts, whyNot.ts

import { computeEffectivePower, ElementCounts, getSynergy } from './effectivePower';
import type { TeamCaracs } from '../../game/teamCaracs';
import { sumCaracs } from './girlRating';
import type { GirlData } from './teamGirl';
import type { ElementType } from '../../game/types/FighterTypes';

/** Element whose team synergy multiplies each stat (game `synergies` payload). */
const STAT_SYNERGY: Record<keyof TeamCaracs, ElementType> = {
    ego: 'nature',
    damage: 'darkness',
    defense: 'light',
    chance: 'psychic',
};

/** Calibration teams the game calculates for the team model. */
const CALIBRATION_TEAMS = 10;

/** Per stat: stat = (a + b x carac sum) x (1 + synergy); harmony has no slope. */
export interface TeamStatModel {
    ego: [number, number];
    damage: [number, number];
    defense: [number, number];
    chance: [number, number];
}

/** What the team model reads of a team: the stat sum, the elements, the Tier-3 bonus. */
export interface TeamInputs {
    sum: number;
    counts: ElementCounts;
    tier3: number;
}

/**
 * How far a team's effective power lies from another's, as fractions
 * (-0.0137 = 1.37 % less), split by the model input that causes it: each part
 * changes that one input and keeps the other two. The effective power is a
 * product of the three, so the parts multiply to the total within rounding
 * (1 + total ~ (1 + stats) x (1 + elements) x (1 + tier3)).
 */
export interface PowerBreakdown {
    total: number;
    stats: number;
    elements: number;
    tier3: number;
}

/** One team the game calculated, reduced to what the model is fitted on. */
export interface CalibrationSample {
    /** Sum of carac1..3 over the seven girls, as the game holds them today. */
    sum: number;
    counts: ElementCounts;
    /** Tier-3 bonus the girls hold today (it sits in the measured damage). */
    tier3: number;
    caracs: TeamCaracs;
}

/** Order-independent identity of a team. */
export function teamKey(ids: number[]): string {
    return [...ids].sort((a, b) => a - b).join(',');
}

/**
 * Teams for the calibration of the team model: from girls without gear
 * (Tier 2 and Tier 3 are fine -- Tier 2 sits in the caracs, Tier 3 is
 * divided out), strongest first. The strongest seven and the weakest
 * seven of the pool spread the carac sums; the rest are shuffled with a
 * fixed seed, so the same harem gives the same teams.
 */
export function calibrationTeams(pool: GirlData[], count: number = CALIBRATION_TEAMS): number[][] {
    if (pool.length < 7) return [];
    const sorted = [...pool].sort((a, b) => sumCaracs(b) - sumCaracs(a)).slice(0, 120);
    const ids = sorted.map(g => g.id_girl);
    const teams: number[][] = [ids.slice(0, 7), ids.slice(-7)];
    let seed = 12345;
    const next = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    for (let tries = 0; teams.length < count && tries < count * 20; tries++) {
        const team = new Set<number>();
        while (team.size < 7) team.add(ids[Math.floor(next() * ids.length)]);
        teams.push([...team]);
    }
    const seen = new Set<string>();
    return teams.filter(t => { const k = teamKey(t); if (seen.has(k)) return false; seen.add(k); return true; });
}

/**
 * Least-squares fit of the team model on teams the game calculated;
 * null when the samples cannot carry a slope (fewer than three, or all
 * with the same carac sum).
 */
export function fitTeamModel(samples: CalibrationSample[], harem: Record<ElementType, number>): TeamStatModel | null {
    if (samples.length < 3) return null;
    const fit = (stat: keyof TeamCaracs): [number, number] | null => {
        const el = STAT_SYNERGY[stat];
        const xs = samples.map(s => s.sum);
        const ys = samples.map(s => s.caracs[stat] / (1 + getSynergy(s.counts, el, harem))
            / (stat === 'damage' ? 1 + s.tier3 : 1));
        const n = xs.length;
        const mx = xs.reduce((a, b) => a + b, 0) / n;
        const my = ys.reduce((a, b) => a + b, 0) / n;
        let sxx = 0;
        let sxy = 0;
        for (let i = 0; i < n; i++) {
            sxx += (xs[i] - mx) * (xs[i] - mx);
            sxy += (xs[i] - mx) * (ys[i] - my);
        }
        if (stat === 'chance') return [my, 0];
        if (sxx <= 1e-9 * n * Math.max(1, mx * mx)) return null;
        const b = sxy / sxx;
        return [my - b * mx, b];
    };
    const ego = fit('ego');
    const damage = fit('damage');
    const defense = fit('defense');
    const chance = fit('chance');
    if (!ego || !damage || !defense || !chance) return null;
    return { ego, damage, defense, chance };
}

/** Largest relative miss of the model on the samples it was fitted on. */
export function calculateModelError(model: TeamStatModel, samples: CalibrationSample[], harem: Record<ElementType, number>): number {
    let worst = 0;
    for (const s of samples) {
        const c = calculateModelCaracs(model, s.sum, s.counts, s.tier3, harem);
        for (const stat of ['ego', 'damage', 'defense'] as const) {
            if (s.caracs[stat] > 0) worst = Math.max(worst, Math.abs(c[stat] / s.caracs[stat] - 1));
        }
    }
    return worst;
}

/** Team stats for a carac sum, the team's elements and its Tier-3 bonus. */
export function calculateModelCaracs(model: TeamStatModel, sum: number, counts: ElementCounts, tier3: number, harem: Record<ElementType, number>): TeamCaracs {
    const stat = (k: keyof TeamCaracs) =>
        (model[k][0] + model[k][1] * sum) * (1 + getSynergy(counts, STAT_SYNERGY[k], harem));
    return { ego: stat('ego'), damage: stat('damage') * (1 + tier3), defense: stat('defense'), chance: stat('chance') };
}

/** Effective power of a team from its model inputs. */
export function calculateModelPower(model: TeamStatModel, inputs: TeamInputs, harem: Record<ElementType, number>): number {
    const caracs = calculateModelCaracs(model, inputs.sum, inputs.counts, inputs.tier3, harem);
    return computeEffectivePower(caracs, inputs.counts, harem);
}

/**
 * `to` measured against `from` (see PowerBreakdown). Answers "why not this
 * girl" and "why not my team": the model input that loses the power is
 * named, rather than only the total.
 */
export function calculatePowerBreakdown(model: TeamStatModel, harem: Record<ElementType, number>, from: TeamInputs, to: TeamInputs): PowerBreakdown {
    const eff = (inputs: TeamInputs) => calculateModelPower(model, inputs, harem);
    const base = eff(from);
    const rel = (value: number) => base > 0 ? value / base - 1 : 0;
    return {
        total: rel(eff(to)),
        stats: rel(eff({ ...from, sum: to.sum })),
        elements: rel(eff({ ...from, counts: to.counts })),
        tier3: rel(eff({ ...from, tier3: to.tier3 })),
    };
}
