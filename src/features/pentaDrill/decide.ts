// decide.ts -- which opponent to fight.

/** The weakest one, the first of equals; undefined without any. */
export function chooseWeakestOpponent<T extends { player: { total_power: number } }>(
    opponents: readonly T[],
): T | undefined {
    return [...opponents].sort((a, b) => a.player.total_power - b.player.total_power)[0];
}
