// championTeam.pure.ts -- which girls fight a champion, and in which order.
//
// A fight has ten turns and the champion asks for five poses, one per turn,
// twice over. A girl counts most in a turn that asks for her pose.

import type { ChampionGirl } from "../game/championPage";

const TURNS = 10;
const POSES = 5;
/** One girl to keep per pose; the other five places are drafted again. */
const KEPT_GIRLS = POSES;

/** Stands in the chosen team for a pose nobody is good enough for. */
export const NO_GIRL = -1;

/** The girl for each of the ten turns: the strongest left with the pose, null when none is left. */
export function chooseFightOrder<T extends ChampionGirl>(girls: T[], requiredPoses: (number | string)[]): (T | null)[] {
    const strongestFirst = [...girls].sort((a, b) => b.damage - a.damage);
    return Array.from({ length: TURNS }, (_unused, turn) => {
        // The poses are text when they come from the pictures.
        const pose = String(requiredPoses[turn % POSES]);
        const index = strongestFirst.findIndex((girl) => String(girl.figure) === pose);
        return index < 0 ? null : strongestFirst.splice(index, 1)[0];
    });
}

export function sortWeakestFirst<T extends ChampionGirl>(girls: T[]): T[] {
    return [...girls].sort((a, b) => a.damage - b.damage);
}

/**
 * The ids of the girls to keep in a draft. Without `keepSecondLine` there is
 * one entry per pose, NO_GIRL where the best girl is too weak: that place is
 * drafted again. With it, the second girl of a pose may take such a place, and
 * the list can be shorter than five.
 */
export function chooseGirlsToKeep(girls: ChampionGirl[], requiredPoses: (number | string)[],
    options: { minDamage: number; heroDamage: number; keepSecondLine: boolean }): (string | typeof NO_GIRL)[] {
    const isStrongEnough = (girl: ChampionGirl) => girl.damage + options.heroDamage >= options.minDamage;
    const order = chooseFightOrder(girls, requiredPoses);
    if (options.keepSecondLine) {
        return order.filter((girl) => girl !== null).filter(isStrongEnough).slice(0, KEPT_GIRLS).map((girl) => String(girl.id_girl));
    }
    return order.slice(0, KEPT_GIRLS).map((girl) => girl !== null && isStrongEnough(girl) ? String(girl.id_girl) : NO_GIRL);
}
