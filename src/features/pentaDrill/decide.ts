// decide.ts -- which opponent to fight, and which girls gain experience from it.

import type { KKPentaDrillGirl } from "../../game/types/KKPentaDrillGirl";
import { LAST_LEVEL, type GirlToAwaken } from "../../mechanics/girlAwakening";

/** The girls of the teams by what a fight does for them. */
export interface TeamXp {
    /** How many gain experience. */
    gaining: number;
    /** At their level cap: no experience until they are awakened. */
    atCap: GirlToAwaken[];
    /** The names of those at the last level: no experience any more. */
    finished: string[];
}

export function sortByXp(girls: readonly KKPentaDrillGirl[]): TeamXp {
    const sorted: TeamXp = { gaining: 0, atCap: [], finished: [] };
    for (const member of girls) {
        const { name, element } = member.girl;
        const cap = Number(member.level_cap);
        if (Number(member.level) >= LAST_LEVEL) sorted.finished.push(name);
        else if (Number(member.level) < cap) sorted.gaining++;
        else sorted.atCap.push({ id: Number(member.id_girl), name, element, cap, cost: Number(member.awakening_costs) });
    }
    return sorted;
}

export function countWithoutXp({ atCap, finished }: TeamXp): number {
    return atCap.length + finished.length;
}

/** The weakest one, the first of equals; undefined without any. */
export function chooseWeakestOpponent<T extends { player: { total_power: number } }>(
    opponents: readonly T[],
): T | undefined {
    return [...opponents].sort((a, b) => a.player.total_power - b.player.total_power)[0];
}
