// boosterUses.pure.ts -- how many uses of a mythic booster an action burns.
//
// The counts are kept so that a spent booster leaves the stored list without a
// visit to the market: its slot is then free for the next one at once (#1781).
import type { ShardDrop } from "./girlSkins.pure";

/** A request the game has granted; a number the request does not carry is NaN. */
export interface GameAction {
    action: string | null;
    className: string | null;
    /** Fights at once, against an opponent of the troll, league, season or pantheon. */
    battles: number;
    /** The same for the fights that are requested as "TeamBattle". */
    teamBattles: number;
}

const battlesOf = (...actions: string[]) => ({ action, battles }: GameAction): number =>
    action !== null && actions.includes(action) ? battles : 0;

/**
 * Those that burn one use per fight or start. The perfume (MB1) follows from
 * the shards won, see countSpentDoses. For MB6 and MB10 to MB12 no rule is
 * known: only the market tells what they have left.
 */
const COUNT_USES: Partial<Record<string, (action: GameAction) => number>> = {
    MB2: battlesOf("do_battles_leagues", "do_battles_seasons"),
    MB3: battlesOf("do_battles_pantheon", "do_battles_trolls"),
    MB4: ({ className, teamBattles }) => className === "TeamBattle" ? teamBattles : 0,
    MB5: battlesOf("do_battles_seasons"),
    MB7: ({ action, className }) => action === "start" && className === "TempPlaceOfPower" ? 1 : 0,
    MB8: battlesOf("do_battles_leagues"),
    MB9: battlesOf("do_battles_seasons"),
};

export function countSpentUses(identifier: string, action: GameAction): number {
    const uses = COUNT_USES[identifier]?.(action) ?? 0;
    return uses > 0 ? uses : 0;
}

/**
 * The doses of the perfume that troll fights took, never more than there were.
 *
 * It doubles the shards of a drop and loses a dose for it. In several fights
 * at once the doses are therefore half the shards, and an odd number of shards
 * means that the perfume ran out on the way.
 */
export function countSpentDoses(drops: readonly ShardDrop[], battles: number, dosesLeft: number): number {
    let doses = 0;
    for (const { value, previous_value } of drops) {
        const won = Number(value) - Number(previous_value);
        if (!(battles > 1)) doses += 1;
        else doses += won % 2 === 1 ? dosesLeft : Math.floor(won / 2);
    }
    return Math.min(doses, dosesLeft);
}
