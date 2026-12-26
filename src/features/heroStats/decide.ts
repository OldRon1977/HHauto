// decide.ts -- which stat points to buy next.

/** Points per purchase, the largest first. */
const STEPS = [60, 30, 10, 1];

export interface StatSituation {
    heroClass: number;
    /** Stats 1, 2 and 3. */
    stats: number[];
    /** Where every stat ends, see statLimit. */
    limit: number;
    money: number;
    /** The money to keep. */
    reserve: number;
}

export interface StatPurchase {
    stat: number;
    points: number;
    price: number;
}

/**
 * The cap is 30 points per level on the stat value (the game's help text; at
 * level 10 the buys to 299 and 300 go through, the next one is refused).
 */
export function statLimit(level: number): number
{
    return level * 30;
}

/**
 * Money for raising a stat from `stat` by `points` points. The game charges
 * each point at the curve value of the level it reaches: measured,
 * 2541 -> 2542 cost 6,173, the curve value of 2542, and the answer then quoted
 * 6,177 (the value of 2543) for the next point.
 */
function statBuyPrice(stat: number, points: number): number
{
    let total = 0;
    for (let k = 1; k <= points; k++)
    {
        const s = stat + k;
        total += 5 + s*2 + Math.max(0,s-2000)*2 + Math.max(0,s-4000)*2 + Math.max(0,s-6000)*2 + Math.max(0,s-8000)*2;
    }
    return total;
}

/**
 * The main stat of the class comes first, then the other two, going backwards
 * round the three. Another stat is bought only when it costs less than half of
 * one point of the main stat, or the main stat has no room left for the step.
 */
export function chooseStatPurchase({ heroClass, stats, limit, money, reserve }: StatSituation): StatPurchase | undefined
{
    const mainStat = stats[heroClass - 1];
    const mainPointPrice = statBuyPrice(mainStat, 1);
    let stat = heroClass;
    for (let turn = 0; turn < 3; turn++)
    {
        const value = stats[stat - 1];
        for (const points of STEPS)
        {
            const price = statBuyPrice(value, points);
            const isWorthIt = stat === heroClass || price < mainPointPrice / 2 || mainStat + points > limit;
            if (value + points <= limit && money - price > reserve && isWorthIt)
            {
                return { stat, points, price };
            }
        }
        stat = (stat + 1) % 3 + 1;
    }
    return undefined;
}
