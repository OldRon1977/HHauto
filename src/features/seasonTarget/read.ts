// read.ts -- what the season target reads from the page: whether it is one of
// the target's pages, the season mojo, the price of a kiss.

import { ConfigHelper } from "../../game/ConfigHelper";
import { getHHVars } from "../../game/gameVars";
import { readArenaHero, readPrices, readSeasonMojo } from "../../game/pageData";

/**
 * The pages the target works on. pvp-arena is not one of them: season fights
 * run on season-battle, and pvp-arena is the Lust Arena hub the season page's
 * close button leads to -- the player leaving.
 */
export function isTargetPage(current: string): boolean {
    return ['pagesIDSeason', 'pagesIDSeasonArena', 'pagesIDSeasonBattle']
        .some(key => current === ConfigHelper.getHHScriptVars(key));
}

/** The season mojo the arena page is served with; NaN when it is missing. */
export function readMojo(): number {
    const fromPage = Number(readSeasonMojo());
    if (Number.isFinite(fromPage)) return fromPage;
    return Number(readArenaHero()?.current_season_mojo);
}

/** What the game itself charges for one kiss in its recharge popup. */
export function readKissPrice(): number {
    const kiss = getHHVars('Hero.energies.kiss') as { seconds_per_point?: number } | null;
    const perMinute = Number(readPrices()?.kiss_cost_per_minute);
    return Math.ceil(Number(kiss?.seconds_per_point) * (perMinute / 60));
}
